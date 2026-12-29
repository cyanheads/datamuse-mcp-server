/**
 * @fileoverview Datamuse spelling equivalences and boundaries for retry advice.
 * @module tests/services/lexical.test
 */
import { expect, it } from 'vitest';
import { emptySearchNotice, isQueryEcho, normalizeLexical } from '@/services/datamuse/lexical.js';
import type { DatamuseQuery } from '@/services/datamuse/types.js';

it.each([
  ['en', "A-B-C-D 'x'y'z  Café—//?#@*+"],
  ['es', 'A-B-C-D ‘x’yʼz  Café—//?#@*+'],
] as const)('maps only supported pasted characters in %s', (language, expected) => {
  expect(normalizeLexical('  A‐B‑C–D\u00a0‘x’yʼz\u202f Cafe\u0301—//?#@*+  ', language)).toBe(
    expected,
  );
  expect(normalizeLexical('A‐B‑C–D-e', language, 'spelled_like')).toBe('A‐B‑C–D-e');
});

it('requires tagged, case-insensitive equivalence without compatibility or accent folding', () => {
  const tags = ['query'];
  expect(isQueryEcho({ word: 'É' }, 'é', 'en')).toBe(false);
  expect(isQueryEcho({ word: 'É', tags }, 'e', 'en')).toBe(false);
  expect(isQueryEcho({ word: 'Ｅ', tags }, 'e', 'en')).toBe(false);
  expect(isQueryEcho({ word: 'd’oro', tags }, "d'oro", 'es')).toBe(false);
  expect(isQueryEcho({ word: 'd’oro', tags }, "d'oro", 'en')).toBe(true);
  expect(isQueryEcho({ word: 'a  b', tags }, 'a b', 'en')).toBe(false);
  expect(
    isQueryEcho({ word: 'α\u0313\u0300\u0345'.repeat(200), tags }, 'ᾂ'.repeat(200), 'en'),
  ).toBe(true);
  expect(isQueryEcho({ word: '\u0315\u0300'.repeat(40000), tags }, 'a', 'en')).toBe(false);
});

const query = { limit: 20, include_definitions: false, vocabulary: 'en' } as const;
it.each<Partial<DatamuseQuery>>([
  { means_like: 'cliché' },
  { sounds_like: 'cancion', vocabulary: 'es' },
  { spelled_like: 'cancion', vocabulary: 'es' },
  { means_like: 'canción', vocabulary: 'es' },
  { means_like: 'niño', vocabulary: 'es' },
  { relations: [{ relation: 'associated', word: '[é](x)' }] },
  { relations: [{ relation: 'associated', word: '東京' }] },
  { relations: [{ relation: 'associated', word: 'cliche' }] },
])('keeps ordinary recovery for %j', (fields) => {
  expect(emptySearchNotice({ ...query, ...fields }, 'datamuse_find_words', 'original')).toBe(
    'original',
  );
});
