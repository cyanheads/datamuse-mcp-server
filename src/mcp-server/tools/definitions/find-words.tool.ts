/**
 * @fileoverview Find words by combined meaning, sound, spelling, and named lexical relations.
 * @module mcp-server/tools/definitions/find-words.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { getDatamuseService } from '../../../services/datamuse/datamuse-service.js';
import { normalizeLexical } from '../../../services/datamuse/lexical.js';
import {
  type DatamuseQuery,
  meansLikeSchema,
  relationSchema,
  relationWordSchema,
  searchInputFields,
  searchOutputSchema,
  spelledLikeSchema,
  vocabularySchema,
} from '../../../services/datamuse/types.js';
import {
  optionalText,
  searchContent,
  searchControls,
  searchEnrichment,
  searchEnrichmentTrailer,
  selectSearchPage,
} from './search-support.js';

/** Find words by combined meaning, sound, spelling, and named lexical relations. */
export const findWordsTool = tool('datamuse_find_words', {
  description:
    'Find words by meaning, sound, spelling, or English lexical relations. Supply at least one hard constraint. All apply together, including repeated relations. Topics only affect ranking. Context hints may filter spelling-only searches when the pattern alone matches at least 1000 entries. Spanish supports meaning, sound, and spelling. Local filters apply before paging. Empty results succeed. Offsets fetch fresh rankings without a snapshot or corpus total.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z
    .object({
      ...searchInputFields,
      means_like: meansLikeSchema.describe(
        'Related meaning, at most 500 characters. Blank means unset. If a Spanish phrase has no matches, try one word.',
      ),
      spelled_like: spelledLikeSchema,
      sounds_like: z
        .string()
        .max(200)
        .optional()
        .describe(
          'Sound similarity, at most 200 characters; pronunciation may be guessed; blank means unset.',
        ),
      relations: z
        .array(
          z
            .object({
              relation: relationSchema.describe(
                'Named relation; use datamuse_list_reference topic=relations for direction.',
              ),
              word: relationWordSchema,
            })
            .strict()
            .describe('One relation constraint, conjoined with every other constraint.'),
        )
        .max(14)
        .optional()
        .describe('At most 14 relation entries; repeats preserved; empty means unset.'),
      topics: z
        .array(z.string().max(200).describe('Single topic word; blank entries are omitted.'))
        .refine(
          (entries) => entries.filter((entry) => entry.trim()).length <= 5,
          'Supply at most five nonblank topic words.',
        )
        .optional()
        .describe('At most five nonblank single-word topic biases, without whitespace or commas.'),
      left_context: z
        .string()
        .max(200)
        .optional()
        .describe(
          'Preceding word. Reranks results and may restrict spelling-only searches to observed neighbors when the pattern alone matches at least 1000 entries. Blank means unset.',
        ),
      right_context: z
        .string()
        .max(200)
        .optional()
        .describe(
          'Following word. Reranks results and may restrict spelling-only searches to observed neighbors when the pattern alone matches at least 1000 entries. Blank means unset.',
        ),
      vocabulary: vocabularySchema
        .default('en')
        .describe(
          'English or Spanish. All relations require English. For Spanish, check accents and ñ or use spelled_like for suggestions.',
        ),
    })
    .strict(),
  output: searchOutputSchema,
  enrichment: searchEnrichment,
  enrichmentTrailer: searchEnrichmentTrailer,
  errors: [
    {
      reason: 'upstream_rejected',
      code: JsonRpcErrorCode.InvalidParams,
      when: 'HTTP 400',
      recovery:
        "Call datamuse_list_reference with topic='combinations', then re-run datamuse_find_words with supported constraints; if the same supported query fails, report the request ID.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_validation',
      code: JsonRpcErrorCode.ValidationError,
      when: 'HTTP 422',
      recovery:
        "Call datamuse_list_reference with topic='combinations', then re-run datamuse_find_words with supported constraints; if the same supported query fails, report the request ID.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_unauthorized',
      code: JsonRpcErrorCode.Unauthorized,
      when: 'HTTP 401',
      recovery:
        "Call datamuse_list_reference with topic='limitations' for the access transition; retry datamuse_find_words only after the operator confirms Datamuse access is available.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_forbidden',
      code: JsonRpcErrorCode.Forbidden,
      when: 'HTTP 403',
      recovery:
        "Call datamuse_list_reference with topic='limitations' for the access transition; retry datamuse_find_words only after the operator confirms Datamuse access is available.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_not_found',
      code: JsonRpcErrorCode.NotFound,
      when: 'HTTP 404 on the fixed endpoint',
      recovery:
        "Call datamuse_list_reference with topic='limitations' and report the request ID; retry datamuse_find_words after the service endpoint is restored.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_conflict',
      code: JsonRpcErrorCode.Conflict,
      when: 'HTTP 409',
      recovery:
        "Call datamuse_list_reference with topic='limitations' and report the request ID; retry datamuse_find_words after the upstream conflict is resolved.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_rate_limited',
      code: JsonRpcErrorCode.RateLimited,
      when: 'HTTP 429',
      recovery:
        "Wait for retryAfter when supplied, then re-run datamuse_find_words; call datamuse_list_reference with topic='limitations' for quota guidance.",
      retryable: true,
      thrownBy: 'service',
    },
    {
      reason: 'pacer_shed',
      code: JsonRpcErrorCode.RateLimited,
      when: 'Shared queue full or wait budget exhausted',
      recovery:
        "Wait for retryAfter, then re-run datamuse_find_words; use datamuse_list_reference with topic='limitations' for the shared request budget.",
      thrownBy: 'service',
    },
    {
      reason: 'invalid_upstream_response',
      code: JsonRpcErrorCode.SerializationError,
      when: 'Invalid JSON or malformed response shape',
      recovery:
        "Retry datamuse_find_words once later; if the same failure persists, report the request ID and use datamuse_list_reference with topic='limitations'.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_unexpected_status',
      code: JsonRpcErrorCode.InvalidRequest,
      when: 'Unexpected redirect or other non-success status',
      recovery:
        "Call datamuse_list_reference with topic='limitations' and report the request ID; retry datamuse_find_words after the upstream request failure is resolved.",
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'missing_constraint',
      code: JsonRpcErrorCode.ValidationError,
      when: 'No nonblank hard constraint.',
      recovery:
        "Call datamuse_list_reference with topic='combinations', then re-run datamuse_find_words with means_like, sounds_like, spelled_like, or a relation.",
    },
    {
      reason: 'unsupported_vocabulary_relation',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Spanish vocabulary with relations.',
      recovery:
        "Re-run datamuse_find_words with vocabulary='en' for relations, or vocabulary='es' using meaning, sound, and spelling constraints only.",
    },
    {
      reason: 'invalid_context_hint',
      code: JsonRpcErrorCode.ValidationError,
      // The diagnostic quotes caller input. Keep it out of default server logs.
      severity: 'debug',
      when: 'A context hint or topic is not a single word.',
      recovery:
        "Call datamuse_list_reference with topic='combinations', then re-run datamuse_find_words with single-word context hints and topic entries.",
    },
  ],
  async handler(input, ctx) {
    const { vocabulary } = input;
    const invalid: string[] = [];
    function hint(path: string, value: string | undefined) {
      const word = optionalText(value, vocabulary);
      if (word && /[\s,]/u.test(word)) invalid.push(`${path}=${JSON.stringify(value)}`);
      return word;
    }
    const left_context = hint('left_context', input.left_context);
    const right_context = hint('right_context', input.right_context);
    const topics: string[] = [];
    for (const [index, entry] of (input.topics ?? []).entries()) {
      const topic = hint(`topics[${index}]`, entry);
      if (topic) topics.push(topic);
    }
    if (invalid.length) {
      throw ctx.fail(
        'invalid_context_hint',
        `Use a single word without commas for each hint. Invalid entries: ${invalid.join(', ')}.`,
        undefined,
        { literals: invalid },
      );
    }
    const means_like = optionalText(input.means_like, vocabulary);
    const sounds_like = optionalText(input.sounds_like, vocabulary);
    const spelled_like = optionalText(input.spelled_like, vocabulary, 'spelled_like');
    const query: DatamuseQuery = {
      ...searchControls(input),
      vocabulary,
      ...(means_like ? { means_like } : {}),
      ...(sounds_like ? { sounds_like } : {}),
      ...(spelled_like ? { spelled_like } : {}),
      ...(left_context ? { left_context } : {}),
      ...(right_context ? { right_context } : {}),
      ...(topics.length ? { topics } : {}),
      ...(input.relations?.length
        ? {
            relations: input.relations.map(({ relation, word }) => ({
              relation,
              word: normalizeLexical(word, vocabulary),
            })),
          }
        : {}),
    };
    if (!query.means_like && !query.sounds_like && !query.spelled_like && !query.relations?.length)
      throw ctx.fail('missing_constraint');
    if (query.vocabulary === 'es' && query.relations?.length)
      throw ctx.fail('unsupported_vocabulary_relation');
    const result = await getDatamuseService().search(query, ctx, 'datamuse_find_words');
    const spellingOnlyWithContext = Boolean(
      query.spelled_like &&
        !query.means_like &&
        !query.sounds_like &&
        !query.relations?.length &&
        (query.left_context || query.right_context),
    );
    const emptyNotice = spellingOnlyWithContext
      ? "No words matched the effective query. Try adjusting spelled_like or consult datamuse_list_reference with topic='combinations'."
      : "No words matched the effective query. Re-run datamuse_find_words with fewer hard constraints or a broader spelled_like pattern; datamuse_list_reference with topic='combinations' explains alternatives.";
    const contextNotice = spellingOnlyWithContext
      ? 'Datamuse may filter broad spelling-only queries to observed neighbors of left_context or right_context if the pattern alone matches at least 1000 entries. Re-run datamuse_find_words without context hints to recover possible matches. Changing the page size cannot recover them.'
      : undefined;
    const page = selectSearchPage(
      query,
      result.words,
      'datamuse_find_words',
      emptyNotice,
      {},
      contextNotice,
    );
    ctx.enrich(page.enrichment);
    return page.result;
  },
  format: searchContent,
});
