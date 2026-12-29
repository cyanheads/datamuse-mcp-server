/**
 * @fileoverview Network tool contracts through real Datamuse service and fake HTTP.
 * @module tests/tools/search-tools.test
 */
import { JsonRpcErrorCode, McpError } from '@cyanheads/mcp-ts-core/errors';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findRhymesTool } from '@/mcp-server/tools/definitions/find-rhymes.tool.js';
import { findSynonymsTool } from '@/mcp-server/tools/definitions/find-synonyms.tool.js';
import { findWordsTool } from '@/mcp-server/tools/definitions/find-words.tool.js';
import {
  disposeDatamuseService,
  initDatamuseService,
} from '@/services/datamuse/datamuse-service.js';

const tools = [
  { tool: findRhymesTool, input: { word: ' tea ' } },
  { tool: findSynonymsTool, input: { word: ' tea ' } },
  { tool: findWordsTool, input: { means_like: ' tea ' } },
] as const;
type Result = Awaited<ReturnType<typeof runToolContract>>;
const dataOf = (result: Result) => result.structuredContent as Record<string, unknown>;
const textOf = (result: Result) =>
  result.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');
const fences = (result: Result): unknown[] =>
  [...textOf(result).matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]!));
function fakeJson(value: unknown) {
  const fetch = vi.fn(async (_input: Parameters<typeof globalThis.fetch>[0], _init?: RequestInit) =>
    Response.json(value),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
function assertFailure(result: Result, code: number, reason?: string, hint?: string) {
  expect(result.isError).toBe(true);
  expect(result.structuredContent).toMatchObject({
    error: { code, ...(reason ? { data: { reason } } : {}) },
  });
  if (hint) {
    expect(result.structuredContent).toMatchObject({ error: { data: { recovery: { hint } } } });
    expect(textOf(result)).toContain(hint);
  }
}
beforeEach(() => initDatamuseService());
afterEach(() => {
  disposeDatamuseService();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

for (const { tool, input } of tools) {
  describe(tool.name, () => {
    it.each([
      { count: 0, limit: 20 },
      { count: 2, limit: 20 },
      { count: 1, limit: 1 },
      { count: 1000, limit: 1000 },
    ])(
      'validates complete enrichment for $count rows at limit $limit',
      async ({ count, limit }) => {
        const words = Array.from({ length: count }, (_, index) => ({ word: `word-${index}` }));
        const fetch = fakeJson(words);
        const result = await runToolContract(tool, { ...input, limit });
        expect(result.isError).not.toBe(true);
        expect(result.structuredContent).toMatchObject({
          words,
          scannedCount: count,
          matchedCount: count,
          returnedCount: count,
          limitReached: count === limit,
          effectiveQuery: { limit, include_definitions: false, vocabulary: 'en', metadata: 'psf' },
        });
        expect(dataOf(result)).not.toHaveProperty('truncated');
        expect(textOf(result)).not.toContain('truncated:');
        expect(fences(result)).toContainEqual({ words });
        expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
        const notice = dataOf(result).notice;
        expect(dataOf(result)).not.toHaveProperty('nextOffset');
        expect(textOf(result).replaceAll('**', '')).toContain(`scannedCount: ${count}`);
        expect(textOf(result).replaceAll('**', '')).toContain(`matchedCount: ${count}`);
        expect(textOf(result).replaceAll('**', '')).toContain(`returnedCount: ${count}`);
        expect(textOf(result).replaceAll('**', '')).toContain(`limitReached: ${count === limit}`);
        if (count === 0) expect(notice).toEqual(expect.stringContaining('No '));
        else if (count === 1000) {
          expect(notice).toEqual(expect.stringContaining('no continuation'));
          expect(notice).not.toEqual(expect.stringContaining('larger limit'));
        } else expect(notice).toBeUndefined();
        if (notice) expect(textOf(result)).toContain(notice);
        expect(fetch).toHaveBeenCalledTimes(1);
      },
    );

    it('caps only longer definition lists and combines the cap with IPA and offset', async () => {
      const fetch = fakeJson([
        { word: 'skipped' },
        { word: 'read', defs: ['v\tfirst  ', 'n\tsecond'], defHeadword: 'read', future: 1 },
        { word: 'short', defs: ['only'] },
        { word: 'empty', defs: [] },
        { word: 'missing' },
      ]);
      const result = await runToolContract(tool, {
        ...input,
        offset: 1,
        max_definitions: 1,
        include_definitions: false,
        include_ipa: true,
      });
      const words = [
        { word: 'read', defs: ['v\tfirst  '], definitionCount: 2, defHeadword: 'read', future: 1 },
        { word: 'short', defs: ['only'] },
        { word: 'empty', defs: [] },
        { word: 'missing' },
      ];
      expect(dataOf(result)).toMatchObject({
        words,
        returnedCount: 4,
        effectiveQuery: { max_definitions: 1, include_definitions: true, metadata: 'psfdr' },
      });
      expect(fences(result)).toContainEqual({ words });
      expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
      expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('md')).toBe('psfdr');
    });

    it.each([0, -1, 1.5])('rejects max_definitions=%s before fetching', async (max_definitions) => {
      const fetch = fakeJson([]);
      const result = await runToolContract(tool, { ...input, max_definitions });
      assertFailure(result, JsonRpcErrorCode.InvalidParams, 'invalid_arguments');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('preserves sparse rows and deep unknown data including adversarial Markdown on both surfaces', async () => {
      const words = [
        {
          word: '```\n</script>![x](https://example.test)\r\n',
          score: 1,
          tags: ['prop', 'f:0.01', 'unknown'],
          defs: ['n\tfirst\nsecond  '],
          defHeadword: 'head',
          future: { nested: [{ text: '<img src=x> ``` `', value: null, flags: [true, 2] }] },
        },
        { word: 'sparse' },
        { word: 'empty', tags: [], defs: [] },
      ];
      fakeJson(words);
      const result = await runToolContract(tool, { ...input, include_definitions: true });
      expect(result.isError).not.toBe(true);
      expect(dataOf(result).words).toEqual(words);
      expect(fences(result)).toContainEqual({ words });
      expect(dataOf(result).effectiveQuery).toMatchObject({ metadata: 'psfd' });
      expect(textOf(result)).not.toContain('<img');
      expect(textOf(result)).not.toContain('</script>');
    });

    it.each(
      Array.from({ length: 8 }, (_, flags) => ({
        include_definitions: Boolean(flags & 1),
        include_pronunciation: Boolean(flags & 2),
        include_ipa: Boolean(flags & 4),
      })),
    )('forwards all metadata options %j without changing raw tags', async (options) => {
      const words = [
        { word: 'flower', tags: ['pron: F L AW1 ER0  ', 'ipa_pron:fɫˈaʊɝ\t', 'future: unknown'] },
        { word: 'absent' },
      ];
      const fetch = fakeJson(words);
      const result = await runToolContract(tool, { ...input, ...options });
      expect(result.isError).not.toBe(true);
      const metadata = `psf${options.include_definitions ? 'd' : ''}${options.include_pronunciation || options.include_ipa ? 'r' : ''}`;
      const params = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
      expect(params.get('md')).toBe(metadata);
      expect(params.get('ipa')).toBe(options.include_ipa ? '1' : null);
      expect(dataOf(result)).toMatchObject({
        words,
        effectiveQuery: {
          ...options,
          include_pronunciation: options.include_pronunciation || options.include_ipa,
          metadata,
        },
      });
      expect(fences(result)).toContainEqual({ words });
      expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
    });

    it('slices offset pages without inventing exhaustion and stops navigation at index 999', async () => {
      vi.useFakeTimers();
      const words = Array.from({ length: 1000 }, (_, index) => ({ word: String(index) }));
      fakeJson(words);
      const last = await runToolContract(tool, { ...input, limit: 1000, offset: 999 });
      expect(dataOf(last)).toMatchObject({
        words: [words[999]],
        returnedCount: 1,
      });
      expect(dataOf(last)).not.toHaveProperty('truncated');
      expect(dataOf(last).nextOffset).toBeUndefined();
      expect(dataOf(last).notice).toEqual(expect.stringContaining('API result ceiling'));
      fakeJson(words.slice(0, 5));
      const pending = runToolContract(tool, { ...input, offset: 5 });
      await vi.runAllTimersAsync();
      const past = await pending;
      expect(dataOf(past)).toMatchObject({ words: [], returnedCount: 0 });
      expect(dataOf(past)).not.toHaveProperty('truncated');
      expect(dataOf(past).nextOffset).toBeUndefined();
      expect(JSON.stringify(past)).not.toMatch(/exhausted|totalCount/);
    });

    it.each([-1, 1000, 0.5])('rejects invalid offset %s before I/O', async (offset) => {
      const fetch = fakeJson([]);
      assertFailure(
        await runToolContract(tool, { ...input, offset }),
        JsonRpcErrorCode.InvalidParams,
      );
      expect(fetch).not.toHaveBeenCalled();
    });

    it('returns a single row larger than 64,000 bytes intact without truncation or spurious nextOffset', async () => {
      vi.useFakeTimers();
      const row = {
        word: 'huge',
        defs: [`n\t${'<`😀'.repeat(20000)}`],
        future: { nested: [null, true] },
      };
      fakeJson([row]);
      const underCap = await runToolContract(tool, input);
      expect(underCap.isError).not.toBe(true);
      expect(Buffer.byteLength(JSON.stringify(underCap.structuredContent))).toBeGreaterThan(64000);
      expect(Buffer.byteLength(JSON.stringify(underCap.content))).toBeGreaterThan(64000);
      expect(dataOf(underCap)).toMatchObject({
        words: [row],
        returnedCount: 1,
        limitReached: false,
      });
      expect(dataOf(underCap)).not.toHaveProperty('truncated');
      expect(dataOf(underCap).nextOffset).toBeUndefined();
      expect(dataOf(underCap).notice).toBeUndefined();
      expect(fences(underCap)).toContainEqual({ words: [row] });

      const pending = runToolContract(tool, { ...input, limit: 1 });
      await vi.runAllTimersAsync();
      const atCap = await pending;
      expect(atCap.isError).not.toBe(true);
      expect(dataOf(atCap)).toMatchObject({
        words: [row],
        returnedCount: 1,
        limitReached: true,
      });
      expect(dataOf(atCap)).not.toHaveProperty('nextOffset');
      expect(dataOf(atCap)).not.toHaveProperty('truncated');
      expect(dataOf(atCap).notice).not.toEqual(expect.stringContaining('oversized'));
      expect(fences(atCap)).toContainEqual({ words: [row] });
    });

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
      'rejects invalid limit %s before I/O',
      async (limit) => {
        const fetch = fakeJson([]);
        assertFailure(
          await runToolContract(tool, { ...input, limit }),
          JsonRpcErrorCode.InvalidParams,
        );
        expect(fetch).not.toHaveBeenCalled();
      },
    );

    it.each([400, 401, 403, 404, 409, 422, 429, 302, 418])(
      'renders declared HTTP %s classification and recovery',
      async (status) => {
        vi.useFakeTimers();
        const fetch = vi.fn(
          async () =>
            new Response('private upstream secret https://example.test/?query=secret', {
              status,
              headers: { 'Retry-After': '1' },
            }),
        );
        vi.stubGlobal('fetch', fetch);
        const pending = runToolContract(tool, input);
        await vi.runAllTimersAsync();
        const result = await pending;
        const reasons: Record<number, string> = {
          400: 'upstream_rejected',
          401: 'upstream_unauthorized',
          403: 'upstream_forbidden',
          404: 'upstream_not_found',
          409: 'upstream_conflict',
          422: 'upstream_validation',
          429: 'upstream_rate_limited',
          302: 'upstream_unexpected_status',
          418: 'upstream_unexpected_status',
        };
        const contract = tool.errors!.find((entry) => entry.reason === reasons[status])!;
        assertFailure(result, contract.code, contract.reason, contract.recovery);
        expect(JSON.stringify(result)).not.toContain('private upstream secret');
        expect(JSON.stringify(result)).not.toContain('query=secret');
        expect(fetch.mock.calls.length).toBe(status === 429 ? 2 : 1);
      },
    );

    it.each([
      [undefined, undefined],
      ['1', 1],
      // The same HTTP date on the second response has elapsed during cooldown.
      ['Mon, 19 Oct 2026 12:00:03 GMT', 0],
    ] as const)('reports sanitized HTTP 429 with Retry-After %s', async (retryAfter, seconds) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-19T12:00:00Z'));
      const headers = new Headers({ 'X-Upstream': 'private-header' });
      if (retryAfter !== undefined) headers.set('Retry-After', retryAfter);
      const fetch = vi.fn(
        async () =>
          new Response('private-body https://example.test/private', {
            status: 429,
            statusText: 'private-status',
            headers,
          }),
      );
      vi.stubGlobal('fetch', fetch);
      const pending = runToolContract(tool, input);
      await vi.runAllTimersAsync();
      const result = await pending;
      const contract = tool.errors!.find((entry) => entry.reason === 'upstream_rate_limited')!;
      assertFailure(
        result,
        JsonRpcErrorCode.RateLimited,
        'upstream_rate_limited',
        contract.recovery,
      );
      expect(result.structuredContent).toMatchObject({
        error: {
          message: 'Datamuse request could not be completed.',
          data: { status: 429, retryAttempts: 2, retryable: true },
        },
      });
      if (seconds === undefined) {
        expect(result.structuredContent).not.toHaveProperty('error.data.retryAfter');
        expect(textOf(result)).not.toContain('retry after ');
      } else {
        expect(result.structuredContent).toHaveProperty('error.data.retryAfter', seconds);
        expect(textOf(result)).toContain(`retry after ${seconds} s`);
      }
      expect(JSON.stringify(result)).not.toMatch(
        /private-(?:body|header|status)|example\.test|api\.datamuse/,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('scrubs a transport error carrying pacer-like metadata', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(
          new McpError(JsonRpcErrorCode.RateLimited, 'Private transport message', {
            reason: 'pacer_shed',
            shedKind: 'wait_projected',
            retryAfter: 2,
          }),
        ),
      );
      const result = await runToolContract(tool, input);
      assertFailure(result, JsonRpcErrorCode.RateLimited, 'pacer_shed');
      expect(result.structuredContent).toHaveProperty(
        'error.message',
        'Datamuse request could not be completed.',
      );
      expect(result.structuredContent).not.toHaveProperty('error.data.shedKind');
      expect(textOf(result)).not.toContain('Private transport message');
    });

    it.each(['not json', '{}', '[{"word":42}]', '[{"word":"valid"},{"word":"bad","tags":null}]'])(
      'rejects malformed payload atomically: %s',
      async (body) => {
        const fetch = vi.fn(async () => new Response(body));
        vi.stubGlobal('fetch', fetch);
        const contract = tool.errors!.find(
          (entry) => entry.reason === 'invalid_upstream_response',
        )!;
        assertFailure(
          await runToolContract(tool, input),
          contract.code,
          contract.reason,
          contract.recovery,
        );
        expect(fetch).toHaveBeenCalledTimes(1);
      },
    );

    it('explains a projected wait-budget shed and exposes the delay on both surfaces', async () => {
      vi.useFakeTimers();
      const controller = new AbortController();
      const fetch = vi.fn(
        (_input: Parameters<typeof globalThis.fetch>[0], init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
              once: true,
            });
          }),
      );
      vi.stubGlobal('fetch', fetch);
      const calls = Array.from({ length: 6 }, () =>
        runToolContract(tool, input, { context: { signal: controller.signal } }),
      );
      await vi.advanceTimersByTimeAsync(0);
      const result = await runToolContract(tool, input);
      controller.abort();
      await Promise.all(calls);
      const contract = tool.errors!.find((entry) => entry.reason === 'pacer_shed')!;
      assertFailure(result, JsonRpcErrorCode.RateLimited, 'pacer_shed', contract.recovery);
      const message = "No datamuse request slot available within the caller's wait budget.";
      expect(result.structuredContent).toMatchObject({
        error: { message, data: { retryAfter: 6 } },
      });
      expect(textOf(result)).toContain(message);
      expect(textOf(result)).toContain('retry after 6 s');
      expect(result.structuredContent).not.toHaveProperty('error.data.retryable');
      expect(result.structuredContent).not.toHaveProperty('error.data.shedKind');
      expect(contract).not.toHaveProperty('retryable');
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([500, 503])(
      'bounds retries and preserves availability recovery for HTTP %s',
      async (status) => {
        vi.useFakeTimers();
        const fetch = vi.fn(async () => new Response('secret', { status }));
        vi.stubGlobal('fetch', fetch);
        const pending = runToolContract(tool, input);
        await vi.runAllTimersAsync();
        const result = await pending;
        assertFailure(
          result,
          JsonRpcErrorCode.ServiceUnavailable,
          undefined,
          `Retry ${tool.name} later; call datamuse_list_reference with topic='limitations' for availability and quota guidance.`,
        );
        expect(fetch).toHaveBeenCalledTimes(2);
      },
    );

    it('returns timeout recovery when the network never responds', async () => {
      vi.useFakeTimers();
      const fetch = vi.fn(
        (_input: Parameters<typeof globalThis.fetch>[0], init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
              once: true,
            });
          }),
      );
      vi.stubGlobal('fetch', fetch);
      const pending = runToolContract(tool, input);
      await vi.runAllTimersAsync();
      assertFailure(
        await pending,
        JsonRpcErrorCode.Timeout,
        undefined,
        `Retry ${tool.name} later; call datamuse_list_reference with topic='limitations' for availability and quota guidance.`,
      );
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('settles caller cancellation without suggesting retry', async () => {
      const controller = new AbortController();
      const fetch = vi.fn(
        (_input: Parameters<typeof globalThis.fetch>[0], init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
              once: true,
            });
            controller.abort();
          }),
      );
      vi.stubGlobal('fetch', fetch);
      const result = await runToolContract(tool, input, { context: { signal: controller.signal } });
      assertFailure(result, JsonRpcErrorCode.RequestCancelled);
      expect(textOf(result)).toMatch(/cancel/i);
      expect(textOf(result)).not.toMatch(/retry/i);
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
}

describe('search query semantics', () => {
  it.each(tools)(
    'filters before paging in $tool.name without forwarding filters',
    async ({ tool, input }) => {
      vi.useFakeTimers();
      const filters = { syllables: 2, min_frequency: 10.25, part_of_speech: 'noun' as const };
      const fetch = fakeJson([
        { word: 'missing' },
        { word: 'wrong meter', tags: ['n', 'f:20'], numSyllables: 1 },
        { word: 'verb', tags: ['v', 'f:20'], numSyllables: 2 },
        { word: 'writer', tags: ['v', 'n', 'f:10.25'], numSyllables: 2 },
        { word: 'rare', tags: ['n', 'f:10.24'], numSyllables: 2 },
        { word: 'reader', tags: ['n', 'f:20'], numSyllables: 2 },
      ]);
      for (const [offset, limit, expected] of [
        [0, 1, ['writer']],
        [1, 1, ['reader']],
        [0, 2, ['writer', 'reader']],
        [2, 1, []],
      ] as const) {
        const call = runToolContract(tool, { ...input, ...filters, limit, offset });
        await vi.runAllTimersAsync();
        const result = await call;
        expect(dataOf(result)).toMatchObject({
          scannedCount: 6,
          matchedCount: 2,
          returnedCount: expected.length,
          effectiveQuery: filters,
          words: expected.map((word) => ({ word })),
        });
        expect(fences(result)).toContainEqual({ words: dataOf(result).words });
        expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
        expect(dataOf(result).nextOffset).toBe(offset === 0 && limit === 1 ? 1 : undefined);
        if (offset === 2) expect(textOf(result)).toContain('offset=0');
        expect(textOf(result)).not.toContain('spelled_like');
      }
      expect(fetch).toHaveBeenCalledTimes(4);
      for (const [url] of fetch.mock.calls) {
        const params = new URL(String(url)).searchParams;
        expect(params.get('max')).toBe('1000');
        for (const name of Object.keys(filters)) expect(params.has(name)).toBe(false);
      }
    },
  );
  it.each([
    ['noun', 'n'],
    ['verb', 'v'],
    ['adjective', 'adj'],
    ['adverb', 'adv'],
  ] as const)(
    'matches %s tags and distinguishes reported zero from sparse or malformed frequency',
    async (part_of_speech, tag) => {
      fakeJson([
        { word: 'café', tags: [tag, 'f:0.000000'], numSyllables: 0 },
        ...['', '1x', '1e3', '-1', 'Infinity', 'NaN', ' 1', '0x10', '1.2.3'].map((value) => ({
          word: 'bad',
          tags: [tag, `f:${value}`],
          numSyllables: 0,
        })),
        { word: 'missing frequency', tags: [tag], numSyllables: 0 },
        { word: 'missing count', tags: [tag, 'f:10'] },
        { word: 'missing POS', tags: ['f:10'], numSyllables: 0 },
      ]);
      const result = await runToolContract(findWordsTool, {
        spelled_like: 'c*',
        vocabulary: 'es',
        syllables: 0,
        min_frequency: 0,
        part_of_speech,
      });
      expect(dataOf(result).words).toEqual([
        { word: 'café', tags: [tag, 'f:0.000000'], numSyllables: 0 },
      ]);
      expect(fences(result)).toContainEqual({ words: dataOf(result).words });
    },
  );
  it.each([{ syllables: -1 }, { syllables: 1.5 }, { min_frequency: -0.1 }])(
    'rejects invalid filters %j before I/O',
    async (filters) => {
      const fetch = fakeJson([]);
      assertFailure(
        await runToolContract(findWordsTool, { spelled_like: '*', ...filters }),
        JsonRpcErrorCode.InvalidParams,
        'invalid_arguments',
      );
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it('rejects unsupported parts of speech', () => {
    expect(
      findWordsTool.input.safeParse({ spelled_like: '*', part_of_speech: 'pronoun' }).success,
    ).toBe(false);
  });
  it.each([
    [979, 'two words', false],
    [980, 'two words', true],
    [999, 'two words', true],
    [999, 'word', false],
    [1000, 'two words', false],
  ] as const)(
    'distinguishes a possible ceiling for %i rows and %s',
    async (count, means_like, possible) => {
      fakeJson(Array.from({ length: count }, () => ({ word: 'row' })));
      const result = await runToolContract(findWordsTool, {
        means_like,
        syllables: 2,
        limit: 1001,
      });
      expect(dataOf(result)).toMatchObject({
        words: [],
        scannedCount: count,
        matchedCount: 0,
        returnedCount: 0,
      });
      expect(textOf(result)).toContain('filters');
      expect(textOf(result)).toContain('clamped');
      expect(textOf(result).includes('may have reached')).toBe(possible);
      expect(textOf(result).includes('Local filters cover only')).toBe(possible || count === 1000);
      expect(textOf(result).includes('API result ceiling of 1000 was reached')).toBe(
        count === 1000,
      );
    },
  );
  it('preserves a capped target across filtered pages, including beyond the end', async () => {
    vi.useFakeTimers();
    const target = { word: 'TEA', tags: ['query', 'ipa_pron:ti'], defs: ['a'], definitionCount: 2 };
    fakeJson([
      { word: 'sea', tags: ['n'] },
      { word: 'TEA', tags: ['query', 'ipa_pron:ti'], defs: ['a', 'b'] },
      ...Array.from({ length: 998 }, () => ({ word: 'sparse' })),
    ]);
    for (const offset of [0, 1]) {
      const pending = runToolContract(findRhymesTool, {
        word: ' tea ',
        include_ipa: true,
        max_definitions: 1,
        offset,
        part_of_speech: 'noun',
      });
      await vi.runAllTimersAsync();
      const result = await pending;
      const words = offset ? [] : [{ word: 'sea', tags: ['n'] }];
      expect(dataOf(result)).toMatchObject({
        words,
        target,
        scannedCount: 999,
        matchedCount: 1,
        returnedCount: words.length,
      });
      expect(fences(result)).toContainEqual({ words, target });
      expect(textOf(result)).toContain('datamuse_find_words');
      expect(textOf(result)).toContain('exact_rhyme');
      expect(textOf(result)).toContain('999 candidates');
      expect(textOf(result)).not.toContain('spelled_like');
    }
  });
  it('discards mismatched tagged rows without replacing a target with a spelling suggestion', async () => {
    fakeJson([{ word: 'typo', tags: ['query', 'spellcor:tea'] }, { word: 'tea' }]);
    const result = await runToolContract(findSynonymsTool, { word: 'tea' });
    expect(dataOf(result)).not.toHaveProperty('target');
    expect(dataOf(result)).toMatchObject({ words: [{ word: 'tea' }], scannedCount: 1 });
    expect(fences(result)).toContainEqual({ words: [{ word: 'tea' }] });
  });
  it.each([['query'], ['query', 'n'], ['query', 'f:0.001'], ['query', 'f:0.000000']])(
    'calibrates spelling guidance for target tags %s %s',
    async (...tags) => {
      fakeJson([{ word: 'résumés', tags, defs: ['definition'] }]);
      const result = await runToolContract(findSynonymsTool, {
        word: 'résumés',
        include_definitions: true,
      });
      expect(dataOf(result)).toMatchObject({
        words: [],
        target: { word: 'résumés', tags },
        scannedCount: 0,
        matchedCount: 0,
      });
      expect(fences(result)).toContainEqual({
        words: [],
        target: { word: 'résumés', tags, defs: ['definition'] },
      });
      expect(textOf(result).includes('spelled_like')).toBe(
        tags.length === 1 || tags.includes('f:0.000000'),
      );
    },
  );

  it('keeps ordinary first results even when their spelling matches the target', async () => {
    fakeJson([{ word: 'tea', tags: ['n'] }, { word: 'sea' }]);
    const result = await runToolContract(findRhymesTool, { word: 'tea' });
    expect(dataOf(result).words).toEqual([{ word: 'tea', tags: ['n'] }, { word: 'sea' }]);
    expect(dataOf(result)).not.toHaveProperty('target');
    expect(fences(result)).toContainEqual({
      words: [{ word: 'tea', tags: ['n'] }, { word: 'sea' }],
    });
  });

  it('returns all rows up to limit even when serialized surfaces exceed 64,000 bytes', async () => {
    const words = Array.from({ length: 100 }, (_, index) => ({
      word: String(index),
      tags: ['pron: F L AW1 ER0 ', 'ipa_pron:fɫˈaʊɝ'],
      defs: [`n\t${'large'.repeat(1000)}`],
    }));
    const fetch = fakeJson(words);
    const result = await runToolContract(findRhymesTool, {
      word: 'day',
      limit: 100,
      include_definitions: true,
      include_pronunciation: true,
      include_ipa: true,
    });
    expect(result.isError).not.toBe(true);
    expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeGreaterThan(64000);
    expect(Buffer.byteLength(JSON.stringify(result.content))).toBeGreaterThan(64000);
    expect(dataOf(result)).toMatchObject({
      words,
      returnedCount: 100,
      limitReached: true,
    });
    expect(dataOf(result)).not.toHaveProperty('nextOffset');
    expect(dataOf(result)).not.toHaveProperty('truncated');
    expect(fences(result)).toContainEqual({ words });
    expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns a 959-row response under limit 1000 intact without byte truncation', async () => {
    const words = Array.from({ length: 959 }, (_, index) => ({
      word: `rhyme-${index}`,
      score: 1000 - index,
      numSyllables: 1,
      tags: ['n', `f:${index}.5`],
      defs: [`n\tdefinition-${index}-${'<`😀'.repeat(20)}`],
    }));
    const fetch = fakeJson(words);
    const result = await runToolContract(findRhymesTool, {
      word: 'day',
      limit: 1000,
      include_definitions: true,
    });
    expect(result.isError).not.toBe(true);
    expect(Buffer.byteLength(JSON.stringify(result.structuredContent))).toBeGreaterThan(64000);
    expect(Buffer.byteLength(JSON.stringify(result.content))).toBeGreaterThan(64000);
    expect(dataOf(result)).toMatchObject({
      words,
      returnedCount: 959,
      limitReached: false,
    });
    expect(dataOf(result)).not.toHaveProperty('truncated');
    expect(dataOf(result).nextOffset).toBeUndefined();
    expect(dataOf(result).notice).toBeUndefined();
    expect(fences(result)).toContainEqual({ words });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('walks offset pages by limit without byte cutting and reflects changed upstream rankings', async () => {
    vi.useFakeTimers();
    const words = Array.from({ length: 5 }, (_, index) => ({
      word: String(index),
      defs: [`n\t${'<`😀'.repeat(2500)}`],
    }));
    let upstream = words;
    const fetch = vi.fn(async (_input: Parameters<typeof globalThis.fetch>[0]) =>
      Response.json(upstream),
    );
    vi.stubGlobal('fetch', fetch);
    const call = async (offset: number) => {
      const pending = runToolContract(findWordsTool, { spelled_like: '*', offset, limit: 2 });
      await vi.runAllTimersAsync();
      return pending;
    };
    const first = await call(0);
    expect(Buffer.byteLength(JSON.stringify(first.content))).toBeGreaterThan(20000);
    expect(dataOf(first)).toMatchObject({
      words: words.slice(0, 2),
      returnedCount: 2,
      limitReached: true,
      nextOffset: 2,
    });
    expect(dataOf(first)).not.toHaveProperty('truncated');
    expect(dataOf(first).notice).toEqual(expect.stringContaining('Rankings may change'));
    upstream = [words[0]!, words[1]!, words[3]!, words[2]!, words[4]!];
    const second = await call(2);
    expect(dataOf(second)).toMatchObject({
      words: [words[3], words[2]],
      returnedCount: 2,
      limitReached: true,
      nextOffset: 4,
    });
    expect(dataOf(second)).not.toHaveProperty('truncated');
    expect(new URL(String(fetch.mock.calls[1]?.[0])).searchParams.get('max')).toBe('1000');
    const last = await call(4);
    expect(dataOf(last)).toMatchObject({
      words: [words[4]],
      returnedCount: 1,
      limitReached: false,
    });
    expect(dataOf(last)).not.toHaveProperty('truncated');
    expect(dataOf(last).nextOffset).toBeUndefined();
    const past = await call(5);
    expect(dataOf(past)).toMatchObject({ words: [], returnedCount: 0, limitReached: false });
    expect(dataOf(past)).not.toHaveProperty('truncated');
    expect(dataOf(past).nextOffset).toBeUndefined();
    expect(dataOf(past).notice).toEqual(
      expect.stringContaining('No rows were returned at this offset'),
    );
  });

  it.each([
    { tool: findRhymesTool, input: { word: 'ice cream', rhyme_type: 'exact' as const } },
    { tool: findRhymesTool, input: { word: 'ice cream', rhyme_type: 'near' as const } },
    { tool: findSynonymsTool, input: { word: 'look after' } },
    {
      tool: findWordsTool,
      input: { relations: [{ relation: 'synonyms' as const, word: 'look after' }] },
    },
  ])('explains empty phrase relations in $tool.name', async ({ tool, input }) => {
    fakeJson([]);
    const result = await runToolContract(tool, input);
    expect(result.isError).not.toBe(true);
    expect(dataOf(result).notice).toEqual(
      expect.stringContaining('Phrase relations may have limited coverage'),
    );
    expect(dataOf(result).notice).toEqual(expect.stringContaining('means_like'));
    expect(textOf(result)).toContain(String(dataOf(result).notice));
    if (tool === findRhymesTool)
      expect(dataOf(result).notice).toEqual(expect.stringContaining('final word'));
  });

  describe('spelling-only queries with context hints', () => {
    // Live response captured 2026-12-23 from https://api.datamuse.com/words?sp=w????&lc=drink&max=20&md=psf
    const liveDrinkMatches = [
      { word: 'water', score: 9976, numSyllables: 2, tags: ['n', 'v', 'f:278.163521'] },
      { word: 'which', score: 3116, numSyllables: 1, tags: ['N', 'f:1900.917390'] },
      { word: 'while', score: 3094, numSyllables: 1, tags: ['n', 'v', 'f:50.449541'] },
      { word: 'would', score: 2211, numSyllables: 1, tags: ['v', 'n', 'f:18.132686'] },
    ];

    it.each([
      { label: 'right_context', input: { spelled_like: 's?????', right_context: 'cream' } },
      { label: 'left_context', input: { spelled_like: 'w????', left_context: 'drink' } },
      {
        label: 'both context hints',
        input: { spelled_like: 's?????', left_context: 'ice', right_context: 'cream' },
      },
      {
        label: 'Spanish broad pattern',
        input: { spelled_like: 'c*', left_context: 'la', vocabulary: 'es' as const },
      },
      {
        label: 'blank optional constraints',
        input: {
          spelled_like: 's?????',
          right_context: 'cream',
          means_like: ' ',
          sounds_like: '\t',
          relations: [],
        },
      },
    ])(
      'replaces the empty-result notice for spelling-only + $label at offset 0',
      async ({ input }) => {
        const fetch = fakeJson([]);
        const result = await runToolContract(findWordsTool, input);
        expect(result.isError).not.toBe(true);
        expect(fetch).toHaveBeenCalledTimes(1);
        const notice = String(dataOf(result).notice);
        expect(notice).toContain('may filter broad spelling-only queries');
        expect(notice).toContain('at least 1000');
        expect(notice).toContain('observed');
        expect(notice).toContain('without context hints');
        expect(notice).toContain("topic='combinations'");
        expect(notice).not.toContain('fewer hard constraints');
        expect(notice.match(/may filter broad spelling-only queries/g)).toHaveLength(1);
        expect(textOf(result)).toContain(notice);
      },
    );

    it('emits the calibrated context-hint notice on non-empty spelling-only results', async () => {
      const fetch = fakeJson(liveDrinkMatches);
      const result = await runToolContract(findWordsTool, {
        spelled_like: 'w????',
        left_context: 'drink',
      });
      expect(result.isError).not.toBe(true);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(dataOf(result)).toMatchObject({
        words: liveDrinkMatches,
        returnedCount: 4,
        limitReached: false,
      });
      const notice = String(dataOf(result).notice);
      expect(notice).toContain('may filter broad spelling-only queries');
      expect(notice).toContain('at least 1000');
      expect(notice).toContain('without context hints');
      expect(fences(result)).toContainEqual({ words: liveDrinkMatches });
      expect(textOf(result)).toContain(notice);
    });

    it('composes the context-hint caveat with cap, offset, and ceiling notices without duplication', async () => {
      vi.useFakeTimers();
      const fetch = fakeJson(liveDrinkMatches);
      const atCap = await runToolContract(findWordsTool, {
        spelled_like: 'w????',
        left_context: 'drink',
        limit: 2,
      });
      expect(dataOf(atCap)).toMatchObject({ returnedCount: 2, limitReached: true, nextOffset: 2 });
      const atCapNotice = String(dataOf(atCap).notice);
      expect(atCapNotice).toContain('requested result limit was reached');
      expect(atCapNotice).toContain('nextOffset');
      expect(atCapNotice.match(/may filter broad spelling-only queries/g)).toHaveLength(1);

      const emptyOffsetPending = runToolContract(findWordsTool, {
        spelled_like: 'w????',
        left_context: 'drink',
        offset: 10,
      });
      await vi.runAllTimersAsync();
      const emptyOffset = await emptyOffsetPending;
      const emptyOffsetNotice = String(dataOf(emptyOffset).notice);
      expect(emptyOffsetNotice).toContain('No rows were returned at this offset.');
      expect(emptyOffsetNotice.match(/may filter broad spelling-only queries/g)).toHaveLength(1);
      expect(fetch).toHaveBeenCalledTimes(2);

      const ceilingRows = Array.from({ length: 1000 }, (_, index) => ({ word: `w${index}` }));
      const ceilingFetch = fakeJson(ceilingRows);
      const ceilingPending = runToolContract(findWordsTool, {
        spelled_like: 'c*',
        left_context: 'la',
        vocabulary: 'es',
        limit: 1500,
      });
      await vi.runAllTimersAsync();
      const ceiling = await ceilingPending;
      const ceilingNotice = String(dataOf(ceiling).notice);
      expect(ceilingNotice).toContain('API result ceiling of 1000');
      expect(ceilingNotice).toContain('clamped to an effective limit of 1000');
      expect(ceilingNotice.match(/may filter broad spelling-only queries/g)).toHaveLength(1);
      expect(ceilingFetch).toHaveBeenCalledTimes(1);
    });

    it.each([
      { label: 'topics only', input: { spelled_like: 's?????', topics: ['food'] } },
      {
        label: 'blank context hints',
        input: { spelled_like: 's?????', left_context: ' ', right_context: '' },
      },
      {
        label: 'spelled_like + means_like + right_context',
        input: { spelled_like: 's?????', means_like: 'cold', right_context: 'cream' },
      },
      {
        label: 'spelled_like + sounds_like + left_context',
        input: { spelled_like: 'w????', sounds_like: 'water', left_context: 'drink' },
      },
      {
        label: 'spelled_like + relations + left_context',
        input: {
          spelled_like: 'w????',
          relations: [{ relation: 'exact_rhyme' as const, word: 'daughter' }],
          left_context: 'drink',
        },
      },
      { label: 'means_like + left_context', input: { means_like: 'ocean', left_context: 'deep' } },
      {
        label: 'sounds_like + right_context',
        input: { sounds_like: 'water', right_context: 'cold' },
      },
      {
        label: 'relations + left_context',
        input: {
          relations: [{ relation: 'synonyms' as const, word: 'cold' }],
          left_context: 'very',
        },
      },
    ])(
      'omits the context-hint filtering notice for $label (empty and non-empty)',
      async ({ input }) => {
        vi.useFakeTimers();
        fakeJson([]);
        const empty = await runToolContract(findWordsTool, input);
        expect(String(dataOf(empty).notice ?? '')).not.toContain('broad spelling-only');

        fakeJson([{ word: 'water' }]);
        const nonemptyPending = runToolContract(findWordsTool, input);
        await vi.runAllTimersAsync();
        const nonempty = await nonemptyPending;
        expect(dataOf(nonempty).notice).toBeUndefined();
      },
    );
  });

  it.each(tools)(
    'clamps limits and forwards resolved metadata in $tool.name',
    async ({ tool, input }) => {
      const fetch = fakeJson([]);
      const result = await runToolContract(tool, {
        ...input,
        limit: Number.MAX_SAFE_INTEGER,
        offset: 999,
        include_ipa: true,
      });
      expect(result.isError).not.toBe(true);
      expect(dataOf(result).effectiveQuery).toMatchObject({
        limit: 1000,
        requestedLimit: Number.MAX_SAFE_INTEGER,
        offset: 999,
        include_pronunciation: true,
        include_ipa: true,
        metadata: 'psfr',
        ipa: 1,
      });
      expect(
        Object.fromEntries(new URL(String(fetch.mock.calls[0]?.[0])).searchParams),
      ).toMatchObject({ max: '1000', md: 'psfr', ipa: '1' });
      expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
    },
  );
  it('preserves accepted nonempty phrase relations without rewriting targets', async () => {
    const words = [{ word: 'phrase match', tags: ['unknown'], future: { nested: [1, null] } }];
    const fetch = fakeJson(words);
    const result = await runToolContract(findRhymesTool, { word: ' ice cream ' });
    expect(dataOf(result).words).toEqual(words);
    expect(dataOf(result).effectiveQuery).toMatchObject({ word: 'ice cream' });
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('rel_rhy')).toBe('ice cream');
    expect(dataOf(result).notice).toBeUndefined();
    expect(fences(result)).toContainEqual({ words });
  });
  it.each([
    ['exact_rhyme', 'rhy'],
    ['near_rhyme', 'nry'],
    ['synonyms', 'syn'],
    ['antonyms', 'ant'],
    ['broader', 'spc'],
    ['narrower', 'gen'],
    ['parts', 'com'],
    ['wholes', 'par'],
    ['nouns_modified_by', 'jja'],
    ['adjectives_describing', 'jjb'],
    ['followers', 'bga'],
    ['predecessors', 'bgb'],
    ['associated', 'trg'],
    ['homophones', 'hom'],
    ['consonant_match', 'cns'],
  ] as const)('maps the named %s relation to rel_%s', async (relation, code) => {
    const fetch = fakeJson([]);
    const result = await runToolContract(findWordsTool, {
      relations: [{ relation, word: ' Target ' }],
    });
    expect(result.isError).not.toBe(true);
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get(`rel_${code}`)).toBe(
      'Target',
    );
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.has('qe')).toBe(false);
    expect(dataOf(result).effectiveQuery).toMatchObject({
      relations: [{ relation, word: 'Target' }],
    });
  });

  it('roundtrips adversarial query echo without turning it into Markdown', async () => {
    fakeJson([]);
    const means_like = '```\n<img src=x>\r\n[link](https://example.test)';
    const result = await runToolContract(findWordsTool, { means_like });
    expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
    expect(dataOf(result).effectiveQuery).toMatchObject({ means_like });
    expect(textOf(result)).not.toContain('<img');
  });

  it('omits blank rhyme constraints and gives near rhymes a distinct empty route', async () => {
    const fetch = fakeJson([]);
    const result = await runToolContract(findRhymesTool, {
      word: 'tea',
      rhyme_type: 'near',
      means_like: ' ',
      spelled_like: '',
    });
    const params = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
    expect(params.has('ml')).toBe(false);
    expect(params.has('sp')).toBe(false);
    expect(dataOf(result).notice).not.toEqual(expect.stringContaining('fewer means_like'));
    expect(dataOf(result).notice).not.toEqual(expect.stringContaining("rhyme_type='near'"));
    expect(dataOf(result).notice).toEqual(expect.stringContaining('sounds_like'));
  });

  it.each([findRhymesTool, findSynonymsTool])(
    'enforces nonblank word and 200-character bounds for $name',
    async (tool) => {
      const fetch = fakeJson([]);
      for (const word of ['', ' ', 'x'.repeat(201)])
        assertFailure(await runToolContract(tool, { word }), JsonRpcErrorCode.InvalidParams);
      expect(fetch).not.toHaveBeenCalled();
      expect((await runToolContract(tool, { word: 'x'.repeat(200) })).isError).not.toBe(true);
    },
  );

  it('enforces lexical string limits at the wire before network I/O', async () => {
    const fetch = fakeJson([]);
    for (const input of [
      { means_like: 'x'.repeat(501) },
      { spelled_like: 'x'.repeat(201) },
      { sounds_like: 'x'.repeat(201) },
    ])
      assertFailure(await runToolContract(findWordsTool, input), JsonRpcErrorCode.InvalidParams);
    expect(fetch).not.toHaveBeenCalled();
    expect(
      (
        await runToolContract(findWordsTool, {
          means_like: 'x'.repeat(500),
          spelled_like: 'x'.repeat(200),
          sounds_like: 'x'.repeat(200),
        })
      ).isError,
    ).not.toBe(true);
  });

  it('accepts 14 relation constraints and rejects 15 without dropping repeats', async () => {
    const fetch = fakeJson([]);
    const relations = Array.from({ length: 14 }, (_, index) => ({
      relation: 'associated' as const,
      word: String(index),
    }));
    expect((await runToolContract(findWordsTool, { relations })).isError).not.toBe(true);
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.getAll('rel_trg')).toHaveLength(
      14,
    );
    assertFailure(
      await runToolContract(findWordsTool, {
        relations: [...relations, { relation: 'associated', word: 'extra' }],
      }),
      JsonRpcErrorCode.InvalidParams,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each(['exact', 'near'] as const)(
    'maps %s rhymes with combined trimmed constraints',
    async (rhyme_type) => {
      const fetch = fakeJson([]);
      const result = await runToolContract(findRhymesTool, {
        word: ' Thé ',
        rhyme_type,
        means_like: ' deep blue ',
        spelled_like: ' t?* ',
      });
      const url = new URL(String(fetch.mock.calls[0]?.[0]));
      expect(url.origin + url.pathname).toBe('https://api.datamuse.com/words');
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        [rhyme_type === 'exact' ? 'rel_rhy' : 'rel_nry']: 'Thé',
        ml: 'deep blue',
        sp: 't?*',
        md: 'psf',
        max: '1000',
        qe: rhyme_type === 'exact' ? 'rel_rhy' : 'rel_nry',
      });
      expect(dataOf(result).notice).toEqual(
        expect.stringContaining('fewer means_like or spelled_like'),
      );
      expect(String(dataOf(result).notice).includes("rhyme_type='near'")).toBe(
        rhyme_type === 'exact',
      );
    },
  );

  it.each([
    ['synonyms', 'syn'],
    ['antonyms', 'ant'],
    ['broader', 'spc'],
    ['narrower', 'gen'],
  ] as const)('maps %s in the documented direction', async (relation, suffix) => {
    const fetch = fakeJson([]);
    await runToolContract(findSynonymsTool, { word: ' Tree ', relation });
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get(`rel_${suffix}`)).toBe(
      'Tree',
    );
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('qe')).toBe(`rel_${suffix}`);
  });

  it('preserves repeated relations and all constraints without rewriting punctuation or accents', async () => {
    const fetch = fakeJson([]);
    const result = await runToolContract(findWordsTool, {
      means_like: ' sea & sky ',
      sounds_like: ' Jiráf ',
      spelled_like: ' w?* ',
      relations: [
        { relation: 'parts', word: ' tree ' },
        { relation: 'parts', word: ' machine ' },
        { relation: 'wholes', word: ' leaf ' },
      ],
      left_context: ' drink ',
      right_context: ' now ',
      topics: [' ', ' ocean ', '', ' blue '],
    });
    const params = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
    expect(params.getAll('rel_com')).toEqual(['tree', 'machine']);
    expect(params.get('rel_par')).toBe('leaf');
    expect(Object.fromEntries(params)).toMatchObject({
      ml: 'sea & sky',
      sl: 'Jiráf',
      sp: 'w?*',
      lc: 'drink',
      rc: 'now',
      topics: 'ocean,blue',
    });
    expect(fences(result)).toContainEqual(dataOf(result).effectiveQuery);
  });

  it('omits all blank optional fields and empty arrays while retaining the hard constraint', async () => {
    const fetch = fakeJson([]);
    const result = await runToolContract(findWordsTool, {
      means_like: ' word ',
      sounds_like: ' ',
      spelled_like: '\t',
      relations: [],
      topics: ['', ' '],
      left_context: '',
      right_context: ' ',
    });
    expect([...new URL(String(fetch.mock.calls[0]?.[0])).searchParams.keys()]).toEqual([
      'ml',
      'max',
      'md',
    ]);
    expect(dataOf(result).effectiveQuery).toEqual({
      means_like: 'word',
      limit: 20,
      offset: 0,
      include_definitions: false,
      include_pronunciation: false,
      include_ipa: false,
      vocabulary: 'en',
      metadata: 'psf',
    });
  });

  it('counts topic bounds after dropping blank entries and supports Spanish searches', async () => {
    const fetch = fakeJson([]);
    const result = await runToolContract(findWordsTool, {
      means_like: ' mar ',
      vocabulary: 'es',
      topics: ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', ' '],
    });
    expect(result.isError).not.toBe(true);
    expect(new URL(String(fetch.mock.calls[0]?.[0])).searchParams.get('v')).toBe('es');
  });

  it.each([
    { input: { topics: ['one'] }, reason: 'missing_constraint' },
    {
      input: { syllables: 1, min_frequency: 0, part_of_speech: 'noun' },
      reason: 'missing_constraint',
    },
    {
      input: { means_like: ' ', relations: [], sounds_like: '', spelled_like: '\t' },
      reason: 'missing_constraint',
    },
    {
      input: {
        means_like: 'sea',
        vocabulary: 'es',
        relations: [{ relation: 'synonyms', word: 'mar' }],
      },
      reason: 'unsupported_vocabulary_relation',
    },
    { input: { means_like: 'sea', topics: ['two words'] }, reason: 'invalid_context_hint' },
    { input: { means_like: 'sea', left_context: 'a,b' }, reason: 'invalid_context_hint' },
    { input: { means_like: 'sea', right_context: 'two\twords' }, reason: 'invalid_context_hint' },
  ])('rejects $reason before I/O', async ({ input, reason }) => {
    const fetch = fakeJson([]);
    const contract = findWordsTool.errors!.find((entry) => entry.reason === reason)!;
    const result = await runToolContract(
      findWordsTool,
      input as Parameters<typeof findWordsTool.input.parse>[0] & { means_like: string },
    );
    assertFailure(result, contract.code, reason, contract.recovery);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects six nonblank topics and unknown keys', async () => {
    const fetch = fakeJson([]);
    for (const input of [
      { means_like: 'sea', topics: ['a', 'b', 'c', 'd', 'e', 'f'] },
      { means_like: 'sea', unknown: 2 },
    ]) {
      assertFailure(await runToolContract(findWordsTool, input), JsonRpcErrorCode.InvalidParams);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
