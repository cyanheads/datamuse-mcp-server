/**
 * @fileoverview Normalize bounded lexical inputs and identify Datamuse query echoes.
 * @module services/datamuse/lexical
 */
import type { DatamuseQuery, SearchToolName, WordResult } from './types.js';

type Vocabulary = DatamuseQuery['vocabulary'];

/** Preserve typographic dashes in spelling patterns because ASCII "-" excludes letters. */
export function normalizeLexical(
  value: string,
  vocabulary: Vocabulary,
  field?: 'spelled_like',
): string {
  let text = value
    .trim()
    .normalize('NFC')
    .replace(/[\u00a0\u202f]/gu, ' ');
  if (field !== 'spelled_like') text = text.replace(/[‐‑–]/gu, '-');
  if (vocabulary === 'en') text = text.replace(/[‘’ʼ]/gu, "'");
  return text;
}

/** Match a tagged row against the normalized request without changing the raw result. */
export function isQueryEcho(row: WordResult, target: string, vocabulary: Vocabulary): boolean {
  if (!row.tags?.includes('query')) return false;
  const word = row.word.trim();
  const expected = target.toLowerCase();
  /** Canonical decomposition expands at most fourfold. Rule out impossible matches
   * before NFC can reorder an unbounded run of upstream combining marks. */
  return (
    word.length <= 4 * expected.length &&
    normalizeLexical(word, vocabulary).toLowerCase() === expected
  );
}

/** Offer spelling retries only for a first page with no upstream candidates. */
export function emptySearchNotice(
  query: DatamuseQuery,
  tool: SearchToolName,
  fallback: string,
): string {
  if (query.vocabulary === 'es' && query.means_like) {
    if (/\s/u.test(query.means_like)) {
      return 'No words matched the effective query. Try one word from the Spanish phrase in means_like.';
    }
    if (/^[a-zA-Z]+$/u.test(query.means_like)) {
      return `${fallback} Check for missing accents or ñ, or try spelled_like on its own for spelling suggestions.`;
    }
  }

  const advice: string[] = [];
  const alternatives = new Set<string>();
  for (const { word } of query.relations ?? []) {
    if (/\s/u.test(word)) {
      if (!advice.length) {
        advice.push(
          `Phrase relations may have limited coverage. Try datamuse_find_words with means_like or sounds_like set to the phrase.${tool === 'datamuse_find_rhymes' ? ' For rhymes, explicitly try the final word as the target.' : ''} Inputs are not split or rewritten automatically.`,
        );
      }
      continue;
    }
    const plain = word.normalize('NFD').replace(/\p{M}/gu, '');
    if (plain !== word && /^[A-Za-z]+(?:['-][A-Za-z]+)*$/u.test(plain)) {
      alternatives.add(JSON.stringify(plain));
    }
  }
  if (alternatives.size) {
    advice.push(
      `Try the plain spelling of each accented relation target (${[...alternatives].join(', ')}). The meaning or pronunciation may change.`,
    );
  }
  if (!advice.length) return fallback;
  const opening =
    tool === 'datamuse_find_rhymes' && alternatives.size && (query.means_like || query.spelled_like)
      ? fallback
      : 'No words matched the effective query.';
  return `${opening} ${advice.join(' ')}`;
}
