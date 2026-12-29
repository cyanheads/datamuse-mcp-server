/**
 * @fileoverview Lexical inputs, query echoes and recovery through the complete tool contract.
 * @module tests/tools/lexical.test
 */
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { findRhymesTool } from '@/mcp-server/tools/definitions/find-rhymes.tool.js';
import { findSynonymsTool } from '@/mcp-server/tools/definitions/find-synonyms.tool.js';
import { findWordsTool } from '@/mcp-server/tools/definitions/find-words.tool.js';
import { getWordInfoTool } from '@/mcp-server/tools/definitions/get-word-info.tool.js';
import {
  disposeDatamuseService,
  initDatamuseService,
} from '@/services/datamuse/datamuse-service.js';

beforeEach(() => initDatamuseService());
afterEach(() => {
  disposeDatamuseService();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function respond(rows: unknown[]) {
  const fetch = vi.fn(async (_url: URL) => Response.json(rows));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

type Result = Awaited<ReturnType<typeof runToolContract>>;
const dataOf = (result: Result) => result.structuredContent as Record<string, unknown>;
const textOf = (result: Result) =>
  result.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n');

function expectFenced(result: Result, value: unknown) {
  const blocks = [...textOf(result).matchAll(/```json\n([^\n]+)\n```/g)];
  expect(blocks.map((match) => JSON.parse(match[1]!))).toContainEqual(value);
}

it('keeps Spanish apostrophes, pattern punctuation and repeated spaces', async () => {
  const fetch = respond([]);
  const result = await runToolContract(findWordsTool, {
    vocabulary: 'es',
    means_like: ' trompe-l’œil  — él ',
    spelled_like: ' x‑ray*?+abc-e ',
  });
  const params = fetch.mock.calls[0]![0].searchParams;
  expect(params.get('ml')).toBe('trompe-l’œil  — él');
  expect(params.get('sp')).toBe('x‑ray*?+abc-e');
  expect(result.structuredContent).toMatchObject({
    words: [],
    effectiveQuery: {
      means_like: 'trompe-l’œil  — él',
      spelled_like: 'x‑ray*?+abc-e',
    },
  });
  expectFenced(result, dataOf(result).effectiveQuery);
});

it.each([
  ['en', 'Don’t‑Cafe\u0301', "Don't-Café", "don't–cafe\u0301"],
  ['es', 'Corazo\u0301n\u00a0d’oro', 'Corazón d’oro', 'corazón\u202fd’oro'],
] as const)(
  'sends normalized %s lookup text and preserves input and raw echo',
  async (vocabulary, input, sent, word) => {
    const row = { word, tags: ['query'], future: ['untouched'] };
    const fetch = respond([{ word: sent }, { word: 'suggestion', tags: ['query'] }, row]);
    const result = await runToolContract(getWordInfoTool, { vocabulary, words: [` ${input} `] });
    expect(fetch.mock.calls[0]![0].searchParams.get('sp')).toBe(sent);
    expect(result.structuredContent).toEqual({
      vocabulary,
      outcomes: [{ index: 0, input, status: 'success', row }],
    });
    expectFenced(result, result.structuredContent);
  },
);

it('normalizes all lexical constraints together and echoes the exact sent spellings', async () => {
  const fetch = respond([]);
  const result = await runToolContract(findWordsTool, {
    means_like: ' won’t\u00a0work ',
    sounds_like: ' Cafe\u0301 ',
    spelled_like: ' x–yʼ*? ',
    relations: [{ relation: 'associated', word: ' A‑B ' }],
    topics: ['  ', 'rock‘nʼroll', 'co‐op'],
    left_context: 'O’clock',
    right_context: 'de\u0301jà',
  });
  const params = fetch.mock.calls[0]![0].searchParams;
  expect(Object.fromEntries(params)).toMatchObject({
    ml: "won't work",
    sl: 'Café',
    sp: "x–y'*?",
    rel_trg: 'A-B',
    topics: "rock'n'roll,co-op",
    lc: "O'clock",
    rc: 'déjà',
  });
  expect(result.structuredContent).toMatchObject({
    effectiveQuery: {
      means_like: "won't work",
      sounds_like: 'Café',
      spelled_like: "x–y'*?",
      relations: [{ relation: 'associated', word: 'A-B' }],
      topics: ["rock'n'roll", 'co-op'],
      left_context: "O'clock",
      right_context: 'déjà',
    },
  });
  expectFenced(result, dataOf(result).effectiveQuery);
});

it.each([
  {
    tool: findRhymesTool,
    input: {
      word: ' cliche\u0301 ',
      rhyme_type: 'exact' as const,
      means_like: 'it’s',
      spelled_like: 'x‑e\u0301*',
    },
    key: 'rel_rhy',
    sent: 'cliché',
    plain: 'cliche',
  },
  {
    tool: findRhymesTool,
    input: { word: 'rose\u0301', rhyme_type: 'near' as const },
    key: 'rel_nry',
    sent: 'rosé',
    plain: 'rose',
  },
  {
    tool: findSynonymsTool,
    input: { word: ' fac\u0327ade ' },
    key: 'rel_syn',
    sent: 'façade',
    plain: 'facade',
  },
  {
    tool: findWordsTool,
    input: { relations: [{ relation: 'synonyms' as const, word: 're\u0301sume\u0301' }] },
    key: 'rel_syn',
    sent: 'résumé',
    plain: 'resume',
  },
])(
  'offers an English spelling retry for $sent on $tool.name',
  async ({ tool, input, key, sent, plain }) => {
    const fetch = respond([]);
    const result = await runToolContract(tool, input);
    expect(fetch).toHaveBeenCalledTimes(1);
    const params = fetch.mock.calls[0]![0].searchParams;
    expect(params.get(key)).toBe(sent);
    const query = dataOf(result).effectiveQuery;
    expect(query).toMatchObject({
      relations: [{ word: sent }],
      ...(tool === findWordsTool ? {} : { word: sent }),
    });
    if (key === 'rel_rhy') {
      expect(params.get('ml')).toBe("it's");
      expect(params.get('sp')).toBe('x‑é*');
      expect(query).toMatchObject({ means_like: "it's", spelled_like: 'x‑é*' });
    }
    expectFenced(result, query);
    const notice = dataOf(result).notice;
    expect(notice).toEqual(expect.stringContaining(`"${plain}"`));
    expect(notice).toEqual(expect.stringContaining('meaning or pronunciation'));
    expect(textOf(result)).toContain(notice);
  },
);

it.each([
  ['fin de semana', 'one word'],
  ['cancion', 'accents or ñ'],
])('offers Spanish meaning advice for %s', async (means_like, hint) => {
  const fetch = respond([]);
  const result = await runToolContract(findWordsTool, { vocabulary: 'es', means_like });
  expect(fetch.mock.calls[0]![0].searchParams.get('ml')).toBe(means_like);
  expect(result.structuredContent).toMatchObject({
    words: [],
    notice: expect.stringContaining(hint),
  });
  expect(textOf(result)).toContain(dataOf(result).notice);
  if (means_like === 'cancion') expect(textOf(result)).toContain('spelled_like');
});

it.each([
  { tool: findRhymesTool, input: { word: '' }, path: ['word'] },
  { tool: findSynonymsTool, input: { word: '  ' }, path: ['word'] },
  {
    tool: findWordsTool,
    input: { relations: [{ relation: 'synonyms' as const, word: '\t' }] },
    path: ['relations', 0, 'word'],
  },
  { tool: getWordInfoTool, input: { words: ['ok', ''] }, path: ['words', 1] },
])('gives one actionable blank diagnostic on $tool.name', async ({ tool, input, path }) => {
  const fetch = respond([]);
  const result = await runToolContract(tool, input);
  const message = 'Supply a nonblank word or phrase.';
  expect(result.structuredContent).toMatchObject({
    error: { data: { reason: 'invalid_arguments', issues: [{ path, message }] } },
  });
  expect(textOf(result).split(message)).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
});

it('identifies all invalid hints by original path and quoted value before HTTP', async () => {
  const fetch = respond([]);
  const result = await runToolContract(findWordsTool, {
    spelled_like: 'w*',
    left_context: 'the deep',
    right_context: 'a,b',
    topics: ['', 'ok', 'two\twords', ' ', '"hi"\n`<x>'],
  });
  for (const detail of [
    'left_context="the deep"',
    'right_context="a,b"',
    'topics[2]="two\\twords"',
    'topics[4]="\\"hi\\"\\n`<x>"',
  ]) {
    expect(result.structuredContent).toMatchObject({
      error: { message: expect.stringContaining(detail), data: { reason: 'invalid_context_hint' } },
    });
    expect(textOf(result)).toContain(detail);
  }
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['c*t', 'guess who?', '//listen', 'm*a*s*h'])(
  'explains a successful query echo for %s',
  async (word) => {
    const row = { word, tags: ['query'], defs: ['literal'] };
    respond([row]);
    const result = await runToolContract(getWordInfoTool, { words: [word] });
    expect(result.structuredContent).toMatchObject({
      outcomes: [
        {
          status: 'success',
          row,
          notice: expect.stringMatching(/query echo.*datamuse_find_words\.spelled_like/i),
        },
      ],
    });
    expectFenced(result, result.structuredContent);
  },
);

it('keeps phrase advice alongside distinct plain spellings for other relation targets', async () => {
  respond([]);
  const result = await runToolContract(findWordsTool, {
    relations: ['ice cream', 'cliché', 'rosé', 'rosé'].map((word) => ({
      relation: 'synonyms' as const,
      word,
    })),
  });
  const notice = dataOf(result).notice;
  expect(notice).toEqual(expect.stringContaining('Phrase relations'));
  expect(notice).toEqual(expect.stringContaining('"cliche"'));
  expect(notice).toEqual(expect.stringContaining('"rose"'));
  expect(textOf(result)).toContain(notice);
});

it.each([false, true])(
  'counts candidates separately from normalized target echoes (filter miss %s)',
  async (miss) => {
    const target = { word: 'CAFE\u0301', tags: ['query', 'n'], defs: ['first', 'second'] };
    respond(miss ? [target, { word: 'candidate', numSyllables: 2 }] : [target]);
    const result = await runToolContract(findRhymesTool, {
      word: ' Café ',
      syllables: 1,
      max_definitions: 1,
    });
    const capped = { ...target, defs: ['first'], definitionCount: 2 };
    expect(result.structuredContent).toMatchObject({
      words: [],
      target: capped,
      scannedCount: miss ? 1 : 0,
      matchedCount: 0,
      notice: expect.stringContaining(miss ? 'local filters' : '"Cafe"'),
    });
    expectFenced(result, { words: [], target: capped });
    expect(textOf(result)).toContain(dataOf(result).notice);
    if (miss) expect(textOf(result)).not.toContain('plain spelling');
  },
);

it.each([0, 2])(
  'keeps cap and past-end guidance separate from spelling retries at offset %i',
  async (offset) => {
    respond([{ word: 'garden' }, { word: 'vineyard' }]);
    const result = await runToolContract(findSynonymsTool, { word: 'rosé', offset, limit: 1 });
    expect(result.structuredContent).toMatchObject({
      words: offset ? [] : [{ word: 'garden' }],
      limitReached: !offset,
      notice: expect.stringContaining(offset ? 'at this offset' : 'limit'),
    });
    expect(textOf(result)).toContain(dataOf(result).notice);
    expect(textOf(result)).not.toContain('plain spelling');
  },
);

it('leaves literal punctuation, failed lookups and unprocessed patterns free of notices', async () => {
  vi.useFakeTimers();
  const literals = ['c#', 'x-ray', '@', '+', 'abc//', 'x–ray', 'a+b', 'a@b', 'word'];
  const fetch = respond(literals.map((word) => ({ word, tags: ['query'] })));
  const pending = runToolContract(getWordInfoTool, { words: [...literals, 'c*t', '//listen'] });
  await vi.advanceTimersByTimeAsync(10000);
  const result = await pending;
  expect(fetch).toHaveBeenCalledTimes(10);
  expect(result.structuredContent).toMatchObject({
    outcomes: [
      ...literals.map((input) => ({ input, status: 'success' })),
      { input: 'c*t', status: 'failure', reason: 'missing_query_echo' },
      { input: '//listen', status: 'unprocessed', reason: 'processing_cap' },
    ],
  });
  expectFenced(result, result.structuredContent);
  expect(textOf(result)).not.toContain('"notice"');
});
