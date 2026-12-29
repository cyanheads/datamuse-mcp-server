/**
 * @fileoverview Shared Datamuse schemas, relation mappings, and query types.
 * @module services/datamuse/types
 */
import { z } from '@cyanheads/mcp-ts-core';

/** Named relations and their upstream parameter suffixes. */
export const RELATION_CODES = {
  exact_rhyme: 'rhy',
  near_rhyme: 'nry',
  synonyms: 'syn',
  antonyms: 'ant',
  broader: 'spc',
  narrower: 'gen',
  parts: 'com',
  wholes: 'par',
  nouns_modified_by: 'jja',
  adjectives_describing: 'jjb',
  followers: 'bga',
  predecessors: 'bgb',
  associated: 'trg',
  homophones: 'hom',
  consonant_match: 'cns',
} as const;

/** Supported named relation. */
export const relationSchema = z.enum(
  Object.keys(RELATION_CODES) as [keyof typeof RELATION_CODES, ...(keyof typeof RELATION_CODES)[]],
);
/** English and Spanish Datamuse vocabularies. */
export const vocabularySchema = z.enum(['en', 'es']);

/** Exact local filters, echoed unchanged and never sent as URL parameters. */
export const searchFilters = {
  syllables: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe(
      'Exact reported syllable count. Accented English spellings can undercount syllables, as when café reports one.',
    ),
  min_frequency: z
    .number()
    .nonnegative()
    .optional()
    .describe(
      'Minimum reported occurrences per million, inclusive. Missing values fail this filter. Hyphenated and accented English spellings often report zero, so a positive minimum can exclude them.',
    ),
  part_of_speech: z
    .enum(['noun', 'verb', 'adjective', 'adverb'])
    .optional()
    .describe('Require this part of speech among the reported tags.'),
};
/** Shared input fields; handlers normalize lexical inputs after schema validation. */
export const searchInputFields = {
  ...searchFilters,
  limit: z
    .number()
    .int()
    .min(1)
    .default(20)
    .describe(
      'Positive safe-integer row limit, default 20; values above 1000 are clamped and disclosed.',
    ),
  offset: z
    .number()
    .int()
    .min(0)
    .max(999)
    .default(0)
    .describe(
      'Starting index among filtered candidates, 0–999. Each page fetches up to 1000 fresh rows, so rankings may change.',
    ),
  include_definitions: z
    .boolean()
    .default(false)
    .describe(
      'Request all available definitions unless max_definitions limits the senses per word.',
    ),
  max_definitions: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'Request definitions and keep the first N per word. For all available senses, use datamuse_get_word_info with include_definitions=true and omit this cap.',
    ),
  include_pronunciation: z
    .boolean()
    .default(false)
    .describe(
      'Request raw pronunciation tags; ARPAbet stress digits are 0 unstressed, 1 primary, 2 secondary. May be guessed or omitted.',
    ),
  include_ipa: z
    .boolean()
    .default(false)
    .describe(
      'Request IPA tags and imply pronunciation; raw ARPAbet and IPA tags may both be returned.',
    ),
};
/** Optional related meaning constraint. */
export const meansLikeSchema = z
  .string()
  .max(500)
  .optional()
  .describe('Related meaning, at most 500 characters; blank means unset.');
/** Optional spelling constraint, interpreted upstream. */
export const spelledLikeSchema = z
  .string()
  .max(200)
  .optional()
  .describe(
    'Spelling pattern up to 200 characters. Use * for any length, ? for one character, @ for an English vowel including y, # for a consonant. Combine requirements with commas (b*,*d,?????). Attach +letters to restrict or -letters to exclude letters (repeats and spaces possible). Try //listen for anagrams including phrases, //we??? for unknown letters, re//teeprsn for a fixed start or //blabrcs//e for a fixed end. Plain text finds similar spellings. Blank means unset.',
  );
/** Required lexical target. */
export const wordSchema = z
  .string()
  .regex(/\S/, { error: 'Supply a nonblank word or phrase.', abort: true })
  .max(200)
  .describe(
    'Nonblank word or phrase up to 200 characters. Requests trim whitespace, normalize to NFC and standardize typographic hyphens, no-break spaces and English apostrophes.',
  );
/** Empty English relations have a spelling retry that does not apply to lookup. */
export const relationWordSchema = wordSchema.describe(
  'English word or phrase up to 200 characters. Phrase coverage varies. If an accented word has no matches, try its plain spelling. Meaning or pronunciation can change.',
);

/** Upstream row preserving absent and additional JSON properties. */
export const wordResultSchema = z
  .object({
    word: z.string().describe('Upstream word or phrase, preserved exactly.'),
    score: z
      .number()
      .finite()
      .optional()
      .describe('Optional upstream ranking score; not confidence or frequency.'),
    numSyllables: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe('Optional upstream syllable count, which may be guessed.'),
    tags: z
      .array(z.string())
      .optional()
      .describe('Optional raw metadata tags, including unknown tags.'),
    defs: z
      .array(z.string())
      .optional()
      .describe('Optional raw definitions; tabs and whitespace are preserved.'),
    defHeadword: z
      .string()
      .optional()
      .describe('Optional upstream headword associated with definitions.'),
  })
  .catchall(z.json());
/** A shortened list retains its upstream length. The raw parser stays open to extra fields. */
export const returnedWordSchema = wordResultSchema.extend({
  definitionCount: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'Total definitions before max_definitions shortened this list. Omitted for uncut lists.',
    ),
});
/** Shared network-tool output. */
export const searchOutputSchema = z.object({
  words: z
    .array(returnedWordSchema.describe('One word result with the requested metadata.'))
    .describe('Matching upstream rows in original order; empty is a successful result.'),
});
/** Dedicated relation searches also request the target's metadata. */
export const relationOutputSchema = searchOutputSchema.extend({
  target: returnedWordSchema
    .optional()
    .describe('Matching query echo, independent of filters and paging. Omitted when unavailable.'),
});
/** One complete upstream row. */
export type WordResult = z.infer<typeof wordResultSchema>;
/** Normalized domain query; arbitrary URL and parameter keys are unavailable. */
export interface DatamuseQuery {
  include_definitions: boolean;
  include_ipa?: boolean;
  include_pronunciation?: boolean;
  left_context?: string;
  limit: number;
  max_definitions?: number;
  means_like?: string;
  min_frequency?: number;
  offset?: number;
  part_of_speech?: NonNullable<z.infer<typeof searchFilters.part_of_speech>>;
  relations?: { relation: keyof typeof RELATION_CODES; word: string }[];
  requestedLimit?: number;
  right_context?: string;
  sounds_like?: string;
  spelled_like?: string;
  syllables?: number;
  topics?: string[];
  vocabulary: z.infer<typeof vocabularySchema>;
}
/** Resolve metadata once for URL construction and the effective query echo. */
export function metadataOptions(
  query: Pick<
    DatamuseQuery,
    'include_definitions' | 'max_definitions' | 'include_pronunciation' | 'include_ipa'
  >,
) {
  const definitions = query.include_definitions || query.max_definitions !== undefined;
  const pronunciation = Boolean(query.include_pronunciation || query.include_ipa);
  return {
    include_definitions: definitions,
    include_pronunciation: pronunciation,
    include_ipa: Boolean(query.include_ipa),
    metadata: `psf${definitions ? 'd' : ''}${pronunciation ? 'r' : ''}`,
    ...(query.include_ipa ? { ipa: 1 as const } : {}),
  };
}
/** Calling tool determines query echo and authored recovery text. */
export type SearchToolName =
  | 'datamuse_get_word_info'
  | 'datamuse_find_rhymes'
  | 'datamuse_find_synonyms'
  | 'datamuse_find_words';

/** Only the dedicated relation tools request the target's own row. */
export function targetRelation(query: DatamuseQuery, tool: SearchToolName) {
  if (tool === 'datamuse_find_rhymes' || tool === 'datamuse_find_synonyms')
    return query.relations?.[0];
  return;
}
