---
name: datamuse-guide
description: Use datamuse_* tools to solve a word puzzle, find a rhyme under meaning or spelling constraints, or verify a shortlist. Recover from an empty search or partial lookup while preserving the user's requirements.
license: Apache-2.0
metadata:
  author: "cyanheads"
  version: "1.2"
---

## Scope

Use Datamuse for English rhyme and lexical discovery, English or Spanish meaning, sound, and spelling searches, and metadata for candidate spellings. It uses keyless access. For an authoritative definition or pronunciation, check a dictionary for the intended sense or dialect.

## Gates

- Separate required clues from preferences before searching. After an empty search, relax one preference at a time and keep the required clues. Present looser suggestions separately if the task allows them.
- Check the effective query and page notice before reporting that the search found no matches. A short page, a missing continuation, or a failed lookup cannot establish that the word or relation is absent from the language.
- Compare scores only within one response. Follow `nextOffset` with the same query, using it as `offset`. A full page alone is no reason to continue. Each call fetches fresh data.

## Core chain

Search for candidates, then check the shortlist. Use `max_definitions: 1` for a quick sense check. When a row has `definitionCount`, request all available senses with `datamuse_get_word_info` and `include_definitions: true`, omitting the cap. Echoed metadata can be guessed or depend on the sense. Look up spelling suggestions separately. For tag meanings and missing values, call `datamuse_list_reference` with `topic: "metadata"`.

Use `scannedCount` and `matchedCount` to locate a miss. If filters removed every candidate, relax an optional filter. A missing value cannot pass a filter. If the source returned no candidates, check the spelling and constraints. For an empty Spanish meaning search, try one word and check accents and ñ with `spelled_like`.

## Workflows

- **Constrained word or phrase.** Combine required meaning, sound, spelling and relation clues in `datamuse_find_words`. Check direction with `datamuse_list_reference` and `topic: "relations"` before choosing a predecessor or follower. For pattern syntax use `topic: "combinations"`. Topics influence ranking. With spelling alone, context hints can discard candidates when the pattern has at least 1,000 matches. Drop the hints to broaden that search. With other hard constraints they affect ranking. Read each resulting pair in context.
- **Puzzle.** Use commas for clues that must all hold (`b*,*d,?????`). To require c, r and a but exclude e and o, use `?????,*c*,*r*,*a*-eo`. Attach the plus or minus modifier directly to the pattern. Use ASCII minus for exclusion because spelling patterns preserve typographic dashes. Try `//we???` for two known letters and three unknowns, `re//teeprsn` for a fixed start, or `//blabrcs//e` for a fixed end. Check multiword matches against the puzzle rules. Plain text can return similar spellings.
- **Rhyme for a line.** Start with the requested rhyme type. For a phrase, retry its final word if that is where the rhyme should land. Keep other required clues. Try near rhymes only if allowed and label sound-alikes separately. Check stress and pronunciation against the `target` when available. For a sound-alike, use `datamuse_find_words` with `sounds_like`. A target uses one result slot. For up to 1,000 candidates use the equivalent relation in `datamuse_find_words`.
- **Compare alternatives.** English accented and hyphenated spellings often report zero frequency. Accented words can also undercount syllables. Compare spaced, closed or plain spellings separately, especially after an empty English relation search. A replacement can still report zero or change the sense (`résumé` and `resume`). Spanish accents can carry nonzero frequency. Google Books Ngrams counts a spelling across senses. Part-of-speech tags run most common first and may be absent or unreliable on function words.
- **Partial shortlist lookup.** Preserve successful rows, even when another input fails. Resubmit the `unprocessed` inputs in groups of at most ten, keeping the original vocabulary and requested metadata. Map each new batch's zero-based indices to the original positions so repeated spellings stay distinct. Follow the individual recovery guidance for a failed input if you still need it.
