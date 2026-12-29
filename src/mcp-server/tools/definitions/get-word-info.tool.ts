/**
 * @fileoverview Metadata lookup for supplied spellings using Datamuse query echo.
 * @module mcp-server/tools/definitions/get-word-info.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { getDatamuseService } from '../../../services/datamuse/datamuse-service.js';
import { renderJson } from '../../../services/datamuse/serialization.js';
import {
  returnedWordSchema,
  searchInputFields,
  vocabularySchema,
  wordSchema,
} from '../../../services/datamuse/types.js';

/** Retrieve raw metadata for supplied words without substituting spelling corrections. */
export const getWordInfoTool = tool('datamuse_get_word_info', {
  description:
    'Look up syllables, frequency, optional definitions and pronunciation for English or Spanish words or phrases. Returns indexed outcomes for 1–100 inputs, processing the first ten sequentially within 20 seconds. The query tag marks the supplied form. Metadata may be guessed and spellcor: suggestions can be unrelated. Hyphenated and accented English spellings often report f:0.000000, and accented ones can undercount syllables. See datamuse_list_reference topic=metadata before comparing spellings.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z
    .object({
      words: z
        .array(wordSchema)
        .min(1)
        .max(100)
        .describe(
          'Words or phrases in caller order; first ten are processed and the rest explicitly unprocessed.',
        ),
      include_definitions: searchInputFields.include_definitions,
      max_definitions: searchInputFields.max_definitions,
      include_pronunciation: searchInputFields.include_pronunciation,
      include_ipa: searchInputFields.include_ipa,
      vocabulary: vocabularySchema.default('en').describe('Vocabulary for the whole lookup batch.'),
    })
    .strict(),
  output: z.object({
    vocabulary: vocabularySchema.describe('Resolved vocabulary for the lookup batch.'),
    outcomes: z
      .array(
        z
          .discriminatedUnion('status', [
            z
              .object({
                index: z.number().int().describe('Zero-based input index.'),
                input: z.string().describe('Trimmed caller spelling.'),
                status: z.literal('success').describe('A matching query echo was returned.'),
                notice: z
                  .string()
                  .optional()
                  .describe(
                    'Pattern search guidance when the supplied text contains * or ? or starts with //.',
                  ),
                row: returnedWordSchema.describe(
                  'Query-echo row with upstream spelling preserved and any requested definition cap applied.',
                ),
              })
              .describe('Successful query-echo lookup.'),
            z
              .object({
                index: z.number().int().describe('Zero-based input index.'),
                input: z.string().describe('Trimmed caller spelling.'),
                status: z
                  .literal('failure')
                  .describe('This input failed; other inputs may succeed.'),
                reason: z
                  .string()
                  .describe(
                    'missing_query_echo, invalid_upstream_response, an upstream or pacer reason, or upstream_failure.',
                  ),
                recovery: z.string().describe('Action to recover this input.'),
              })
              .describe('Failed lookup with a recovery action.'),
            z
              .object({
                index: z.number().int().describe('Zero-based input index.'),
                input: z.string().describe('Trimmed caller spelling.'),
                status: z.literal('unprocessed').describe('This input did not complete.'),
                reason: z
                  .enum(['processing_cap', 'deadline_exceeded'])
                  .describe('Ten-input processing cap or whole-call deadline.'),
                recovery: z.string().describe('Action to retrieve this input.'),
              })
              .describe('Input left unprocessed by a bound.'),
          ])
          .describe('Indexed outcome for one input.'),
      )
      .describe(
        'One indexed outcome per input. Only max_definitions shortens a returned list of senses.',
      ),
  }),
  async handler(input, ctx) {
    const { words, max_definitions, ...options } = input;
    const result = await getDatamuseService().lookup(
      words,
      max_definitions === undefined ? options : { ...options, max_definitions },
      ctx,
    );
    return { vocabulary: options.vocabulary, ...result };
  },
  format: (result) => [{ type: 'text', text: renderJson(result, 'Datamuse word information') }],
});
