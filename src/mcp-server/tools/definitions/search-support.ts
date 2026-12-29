/**
 * @fileoverview Shared search enrichment and normalization.
 * @module mcp-server/tools/definitions/search-support
 */
import { z } from '@cyanheads/mcp-ts-core';
import {
  emptySearchNotice,
  isQueryEcho,
  normalizeLexical,
} from '../../../services/datamuse/lexical.js';
import { renderJson } from '../../../services/datamuse/serialization.js';
import {
  type DatamuseQuery,
  metadataOptions,
  type SearchToolName,
  searchFilters,
  type searchInputFields,
  targetRelation,
  type WordResult,
} from '../../../services/datamuse/types.js';

/** Omit blank constraints after applying the vocabulary's spelling rules. */
export function optionalText(
  value: string | undefined,
  vocabulary: DatamuseQuery['vocabulary'],
  field?: 'spelled_like',
): string | undefined {
  return value ? normalizeLexical(value, vocabulary, field) || undefined : undefined;
}

/** Shared success context, populated for every successful search. */
export const searchEnrichment = {
  effectiveQuery: z
    .object({
      ...searchFilters,
      limit: z.number().describe('Resolved result cap.'),
      requestedLimit: z
        .number()
        .int()
        .optional()
        .describe('Original positive safe-integer limit when clamped above 1000.'),
      offset: z.number().int().min(0).max(999).describe('Best-effort starting row index.'),
      include_definitions: z.boolean().describe('Whether definitions were requested.'),
      max_definitions: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Requested maximum definitions per word.'),
      include_pronunciation: z
        .boolean()
        .describe('Whether pronunciation was requested, including when implied by IPA.'),
      include_ipa: z.boolean().describe('Whether IPA notation was requested.'),
      ipa: z.literal(1).optional().describe('Resolved upstream IPA selector when enabled.'),
      vocabulary: z.enum(['en', 'es']).describe('Resolved vocabulary.'),
      metadata: z.string().describe('Requested upstream metadata flags.'),
    })
    .catchall(z.json())
    .describe('Normalized search inputs, relations, defaults, and metadata flags.'),
  scannedCount: z
    .number()
    .int()
    .nonnegative()
    .describe('Candidates in this response before local filtering, excluding query echoes.'),
  matchedCount: z
    .number()
    .int()
    .nonnegative()
    .describe('Candidates matching all filters before paging, limited to this response.'),
  returnedCount: z
    .number()
    .int()
    .nonnegative()
    .describe('Number of returned words, not a total-match estimate.'),
  limitReached: z
    .boolean()
    .describe(
      'Whether the returned count equals the effective limit, including on a full final page.',
    ),
  nextOffset: z
    .number()
    .int()
    .min(0)
    .max(999)
    .optional()
    .describe(
      'Next filtered index when this response contains more matches. Each call fetches fresh results.',
    ),
  notice: z
    .string()
    .optional()
    .describe('Server-authored empty-result, result-cap, or context-hint guidance.'),
};

/** Lossless structured-query rendering on the text surface. */
export const searchEnrichmentTrailer = {
  effectiveQuery: { render: (value: unknown) => renderJson(value, 'Datamuse effective query') },
};

/** Normalize bounded search controls before arithmetic or network construction. */
export function searchControls(input: z.infer<z.ZodObject<typeof searchInputFields>>) {
  return {
    ...(input.syllables !== undefined ? { syllables: input.syllables } : {}),
    ...(input.min_frequency !== undefined ? { min_frequency: input.min_frequency } : {}),
    ...(input.part_of_speech ? { part_of_speech: input.part_of_speech } : {}),
    limit: Math.min(1000, input.limit),
    ...(input.limit > 1000 ? { requestedLimit: input.limit } : {}),
    offset: input.offset,
    include_definitions: input.include_definitions,
    ...(input.max_definitions !== undefined ? { max_definitions: input.max_definitions } : {}),
    include_pronunciation: input.include_pronunciation,
    include_ipa: input.include_ipa,
  };
}

/** Render the domain block identically for formatting and wire parity. */
export function searchContent(result: { words: WordResult[] }) {
  return [{ type: 'text' as const, text: renderJson(result, 'Datamuse upstream word data') }];
}

const posTags = { noun: 'n', verb: 'v', adjective: 'adj', adverb: 'adv' } as const;
const recognizedTags = new Set<string>(Object.values(posTags));

function frequency(row: WordResult): number | undefined {
  const tag = row.tags?.find((value) => /^f:\d+(?:\.\d+)?$/u.test(value));
  if (!tag) return undefined;
  const value = Number(tag.slice(2));
  return Number.isFinite(value) ? value : undefined;
}

/** Select one complete page within the upstream ceiling and build search enrichment. */
export function selectSearchPage(
  query: DatamuseQuery,
  upstream: WordResult[],
  tool: SearchToolName,
  emptyNotice: string,
  selected: Record<string, string> = {},
  extraNotice?: string,
) {
  const offset = query.offset ?? 0;
  const limit = Math.min(1000, query.limit);
  const relation = targetRelation(query, tool);
  let target: WordResult | undefined;
  let scannedCount = 0;
  const matches = upstream.filter((row) => {
    if (relation && row.tags?.includes('query')) {
      if (!target && isQueryEcho(row, relation.word, query.vocabulary)) target = row;
      return false;
    }
    scannedCount++;
    if (query.syllables !== undefined && row.numSyllables !== query.syllables) return false;
    if (query.part_of_speech && !row.tags?.includes(posTags[query.part_of_speech])) return false;
    if (query.min_frequency === undefined) return true;
    const reported = frequency(row);
    return reported !== undefined && reported >= query.min_frequency;
  });
  const matchedCount = matches.length;
  const words = matches.slice(offset, offset + limit);
  const count = words.length;
  const effectiveQuery = {
    ...query,
    offset,
    ...selected,
    ...metadataOptions(query),
  };
  const limitReached = count === limit;
  const notices: string[] = [];
  if (scannedCount > 0 && matchedCount === 0) {
    notices.push(
      `None of the ${scannedCount} candidates matched all local filters. Relax or remove filters and start at offset=0.`,
    );
  } else if (count === 0 && offset > 0) {
    notices.push(
      'No rows were returned at this offset. Re-run with offset=0 or refine constraints; a short page does not establish exhaustion.',
    );
  } else if (count === 0) {
    notices.push(emptySearchNotice(query, tool, emptyNotice));
    if (target && !target.tags?.some((tag) => recognizedTags.has(tag)) && !frequency(target)) {
      notices.push(
        'If you want to check the spelling, try datamuse_find_words with spelled_like for similar spellings.',
      );
    }
  }
  const atCeiling = upstream.length >= 1000;
  const nearPhraseCeiling =
    upstream.length >= 980 && query.means_like && /\s/u.test(query.means_like);
  if (atCeiling) {
    notices.push(
      'The API result ceiling of 1000 was reached. More matches may exist, with no continuation beyond index 999. Refine constraints with datamuse_find_words.',
    );
    if (relation && scannedCount < upstream.length) {
      notices.push(
        `The query echo occupies a slot, leaving up to 999 candidates. For up to 1000 candidates use datamuse_find_words with relations set to the same word and relation '${relation.relation}'.`,
      );
    }
  } else if (nearPhraseCeiling) {
    notices.push(
      'This multiword means_like search may have reached the API ceiling. More matches may exist.',
    );
  }
  if (
    (atCeiling || nearPhraseCeiling) &&
    (query.syllables !== undefined || query.part_of_speech || query.min_frequency !== undefined)
  ) {
    notices.push('Local filters cover only the candidates in this response.');
  }
  if (query.requestedLimit !== undefined) {
    notices.push('The requested limit was clamped to an effective limit of 1000.');
  }
  const next = offset + count;
  const nextOffset = next < matchedCount ? next : undefined;
  if (nextOffset !== undefined) {
    notices.push(
      `The requested result limit was reached. Re-run ${tool} with nextOffset as offset for the next page. Rankings may change between requests.`,
    );
  }
  if (extraNotice) {
    notices.push(extraNotice);
  }
  return {
    result: { words, ...(target ? { target } : {}) },
    enrichment: {
      effectiveQuery,
      scannedCount,
      matchedCount,
      returnedCount: count,
      limitReached,
      ...(nextOffset === undefined ? {} : { nextOffset }),
      ...(notices.length ? { notice: notices.join(' ') } : {}),
    },
  };
}
