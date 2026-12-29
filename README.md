<div align="center">
  <h1>@cyanheads/datamuse-mcp-server</h1>
  <p><b>Find rhymes, synonyms, sound-alikes, spelling matches, and word associations with Datamuse via MCP. STDIO or Streamable HTTP.</b>
  <div>5 Tools</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.5.0-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/datamuse-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.6.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/datamuse-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/datamuse-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.5.0-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/datamuse-mcp-server/releases/latest/download/datamuse-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22datamuse-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fdatamuse-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

<div align="center">

**Public Hosted Server:** [https://datamuse.caseyjhand.com/mcp](https://datamuse.caseyjhand.com/mcp)

</div>

---

## Overview

Word finding for writing, editing, puzzles, and naming, powered by the [Datamuse API](https://www.datamuse.com/api/). Find a rhyme with a particular meaning, explore lexical alternatives, or combine meaning, sound, spelling, and relation constraints. Runs as a stdio process, a local Streamable HTTP server, or the public hosted endpoint above.

### Tools

| Tool | Description |
|:---|:---|
| `datamuse_find_rhymes` | Find exact or near rhymes, optionally constrained by meaning and spelling |
| `datamuse_find_synonyms` | Find synonyms, antonyms, broader categories, or narrower kinds |
| `datamuse_find_words` | Combine meaning, sound, spelling, and named lexical relations, with context and topic hints |
| `datamuse_list_reference` | Read offline guidance on relations, metadata, combinations, and service limitations |
| `datamuse_get_word_info` | Look up raw metadata for supplied spellings, with indexed partial outcomes |

The [Datamuse guide](./skills/datamuse-guide/SKILL.md) covers constrained searches, rhyme fallbacks, and partial lookups. Plugin installs and the MCPB bundle include it. MCP clients can discover it through the Skills extension or `resources/list`.

## Capability reference

All three searches return candidates in Datamuse order. For example, to find common two-syllable nouns beginning with **wr**, call `datamuse_find_words` with

```json
{"spelled_like":"wr*", "syllables":2, "min_frequency":10, "part_of_speech":"noun", "max_definitions":1}
```

`syllables` matches an exact count. `min_frequency` is inclusive, in occurrences per million words. `part_of_speech` matches any corresponding tag for `noun`, `verb`, `adjective` or `adverb`. All active filters apply before paging. A row needs a reported value for each filter, so even a minimum of zero excludes missing frequencies.

Set `max_definitions` to a positive integer to request up to that many senses per word, including any target. Shortened rows give the original total in `definitionCount`. For every available definition, use `include_definitions: true` without a cap.

### `datamuse_find_rhymes` <sub>tool</sub>

- Required `word`; `rhyme_type` is `exact` (default) or `near`, never blended; optional `means_like` and `spelled_like` narrow the same search. English only
- Rhymes and synonyms can return the input word’s own metadata as `target`, even on an empty page. Filters and offsets apply only to `words`. The echo takes one of 1,000 upstream slots. For up to 1,000 candidates, use the equivalent relation in `datamuse_find_words`.
- For an empty accented English relation search, try the unaccented spelling separately. Check the meaning and sound before using it.

---

### `datamuse_find_synonyms` <sub>tool</sub>

- Required `word`; `relation` is `synonyms` (default), `antonyms`, `broader` (direct hypernyms), or `narrower` (direct hyponyms). English only
- Same shared search controls as rhymes; statistical associations are the `associated` relation of `datamuse_find_words`

---

### `datamuse_find_words` <sub>tool</sub>

- Combine at least one of `means_like`, `sounds_like`, `spelled_like` or up to 14 `relations: [{ relation, word }]`. Every constraint applies. Repeated relations are kept.
- Up to five single-word `topics` affect ordering only. Single-word `left_context` and `right_context` can restrict spelling-only searches to observed neighbors when the pattern alone matches at least 1,000 entries. Drop the hint to widen the search. Changing the page size cannot recover these rows. With other hard constraints, context affects ranking.
- Choose from `exact_rhyme`, `near_rhyme`, `synonyms`, `antonyms`, `broader`, `narrower`, `parts`, `wholes`, `nouns_modified_by`, `adjectives_describing`, `followers`, `predecessors`, `associated`, `homophones` and `consonant_match`. See `datamuse_list_reference` for directions.
- `vocabulary` defaults to `en`. Spanish (`es`) supports meaning, sound and spelling. Relations require English. If a Spanish meaning search comes up empty, try a single word, check accents and ñ, or use `spelled_like` to find candidate spellings.
- Typed rejections include `missing_constraint`, `unsupported_vocabulary_relation` and `invalid_context_hint`. Invalid hints identify the fields and values to change.

Spelling patterns are interpreted by Datamuse using supported [OneLook syntax](https://onelook.com/thesaurus/#patterns):

| Pattern | Meaning |
|:--|:--|
| `*`, `?` | Any length, or one character |
| `//listen` | Anagrams, including phrases such as `lets in` |
| `c@t`, `s#@p` | `@` matches one English vowel including y; `#` one consonant |
| `*+abc` | Restrict letters to a, b, c; repetitions and spaces can occur |
| `b????-e` | Five-character pattern excluding e |
| `hipopatamus` | Similar spellings without wildcard syntax |
| `b*,*d,?????` | Match every comma-separated pattern, as in `brood` |
| `?????,*c*,*r*,*a*-eo` | Require c, r and a and exclude e and o, as in `crack` |
| `//we???` | Rearrange w, e and three unknowns, as in `power` |
| `re//teeprsn` | Keep a fixed prefix, as in `represent` |
| `//blabrcs//e` | Keep a fixed suffix, as in `scrabble` |

Attach `+letters` or `-letters` to a pattern (`?????-eo`). A comma before the modifier starts a separate pattern. Neither modifier requires every listed letter.

All four network tools trim lexical inputs, compose accents to NFC and convert no-break spaces to spaces. English curly apostrophes become straight. Spanish apostrophes stay intact. Typographic hyphens and en dashes become `-` except in `spelled_like`, where a minus can exclude letters.

---

### `datamuse_get_word_info` <sub>tool</sub>

Supply 1–100 nonblank `words`, each at most 200 characters. The first ten are processed sequentially through the shared request budget; later entries return `processing_cap`. One 20-second deadline includes all requests, retries and pacing. Completed results survive item failures; pending entries return `deadline_exceeded`. Caller cancellation stops the call.

Set `vocabulary` to `en` (default) or `es` for the whole batch. The response includes the resolved vocabulary and one indexed outcome per input, including duplicates. Each outcome keeps the trimmed caller `input` alongside a `row`, a failure with recovery guidance, or a reason it went unprocessed. The same `include_definitions`, `max_definitions`, `include_pronunciation` and `include_ipa` controls apply. Lookup results need no paging.

A successful row requires the `query` tag and a normalized match under Unicode lowercase. The raw spelling can differ (`Ice Cream` → `ice cream`). Metadata may be guessed or absent. Missing fields stay absent. Suggestions in `spellcor:` can be unrelated and are never substituted. Lookups with `*`, `?` or leading `//` return the spelling’s echo when available. To search a pattern, use `datamuse_find_words` with `spelled_like`.

Google Books Ngrams frequency (`f:`) covers the spelling across senses. Missing frequency is unknown. Hyphenated and accented English spellings often report `f:0.000000`, and accented forms can undercount syllables (`café` can report one). Compare spaced, closed or plain alternatives separately. They can also report zero or have a different meaning (`rosé` and `rose`). Accented Spanish spellings such as `corazón` can have nonzero frequencies. Part-of-speech tags run most common first, can be absent and may misclassify function words such as `of`.

### `datamuse_list_reference` <sub>tool</sub>

- `topic` is `all` (default), `relations`, `metadata`, `combinations`, or `limitations`
- Returns static `sections: [{ topic, text }]` without a network request

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

Datamuse-specific:

- Live queries to Datamuse's fixed HTTPS `/words` endpoint, with no local mirror or stored queries
- One request budget shared by every tool and tenant: one start per second, one request in flight, a bounded queue, and one retry. It is process-local, so it does not account for other processes or other users of the same egress address
- Results are corpus-derived suggestions with sense-dependent, sometimes guessed metadata (parts of speech, syllables, `f:` frequency per million words). They do not establish dictionary completeness or poetic suitability

Agent-friendly output:

- `effectiveQuery` shows normalized inputs and metadata flags. Each search requests `max=1000` so page size cannot change the upstream ranking window. `scannedCount` excludes target echoes, `matchedCount` counts candidates after filtering and `returnedCount` counts this page. The counts describe the fetched window only. A multiword `means_like` search can approach the ceiling even with fewer than 1,000 rows.
- `limit` defaults to 20 and is the only page boundary. Positive safe integers above 1,000 are clamped with `requestedLimit` disclosed. `offset` defaults to 0 and accepts 0–999. Invalid integers fail before the request. A full page sets `limitReached`. Continue with `offset=nextOffset` only when supplied. Each page runs a fresh query.
- Phrase targets stay intact. If an English relation search returns no candidates, try `means_like` or `sounds_like` with the phrase. For rhymes, consider its final word.
- Optional pronunciation: `include_pronunciation` appends `r` to `md`; `include_ipa` implies pronunciation and adds `ipa=1`. Raw `pron:` and `ipa_pron:` tags may both occur. ARPAbet stress digits mean 0 unstressed, 1 primary, 2 secondary; pronunciations may be guessed, sense-dependent, or absent
- Both `structuredContent` and fenced JSON preserve the selected rows in order, including raw `tags`, `defHeadword`, definition text and extra fields. Only an explicit `max_definitions` shortens `defs`. A `score` ranks results within one query.
- Typed failures: declared reasons for access errors, rate limits (`upstream_rate_limited` and `pacer_shed`, with `retryAfter` in whole seconds when available), malformed upstream data, and invalid input, each with a recovery hint

### Access, privacy, and attribution

Datamuse currently documents keyless access up to **100,000 requests per day** and asks customer-facing applications to contact it. It has announced that manually issued API keys will be required starting **February 1, 2027**. No key format is documented yet, so this server uses the keyless API, and access may be interrupted at the switch.

Queries are sent to Datamuse, which keeps a temporary log until the end of the following day. Invalid context hints and topics are quoted in the error returned to the caller. Debug logs can include these rejected values. Check payload logging and telemetry settings before sending sensitive text.

Word results and lexical metadata come from [Datamuse](https://www.datamuse.com/api/); see its documentation for data sources and attribution requirements. The Apache-2.0 license covers this server's code, not the upstream data.

## Getting started

Connect to the hosted instance, no install:

```sh
claude mcp add --transport http datamuse-mcp-server https://datamuse.caseyjhand.com/mcp
```

Or run it locally:

```sh
claude mcp add datamuse-mcp-server -- npx -y @cyanheads/datamuse-mcp-server
```

For other clients, add this to the MCP config file:

```json
{
  "mcpServers": {
    "datamuse-mcp-server": {
      "command": "npx",
      "args": ["-y", "@cyanheads/datamuse-mcp-server"]
    }
  }
}
```

The npm package requires Node.js 24 or later. For Docker or a source build, see [Running the server](#running-the-server).

## Configuration

| Variable | Description | Default |
|:---|:---|:---|
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_HOST` | HTTP bind address. | `127.0.0.1` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
| `MCP_SESSION_MODE` | HTTP session mode: `stateless`, `stateful`, or `auto`. | `stateless` |
| `MCP_AUTH_MODE` | Authentication: `none`, `jwt`, or `oauth`. | `none` |
| `MCP_LOG_LEVEL` | Log level (`debug`, `info`, `warning`, `error`, etc.). | `info` |
| `LOGS_DIR` | Directory for log files (Node.js only). | `<app-root>/logs` |
| `STORAGE_PROVIDER_TYPE` | Storage backend: `in-memory`, `filesystem`, `supabase`, `cloudflare-kv/r2/d1`. | `in-memory` |
| `OTEL_ENABLED` | Enable [OpenTelemetry](https://github.com/cyanheads/mcp-ts-core/tree/main/docs/telemetry). | `false` |
| `MCP_USAGE_REPORTING` | **Off unless set to `true`.** Opt in to a daily summary of tool-call counts, failure types, and latency, sent to the server's author. Never includes argument values, results, or error messages. Respects `DO_NOT_TRACK`. See [Usage reports](#usage-reports). | unset (off) |

See [`.env.example`](./.env.example) for every server setting and the common framework overrides.

### Usage reports

Usage reports (telemetry) are **off by default**. Nothing is sent unless you set `MCP_USAGE_REPORTING=true`, and `DO_NOT_TRACK` is respected: any value other than `0`, `false`, `no`, or `off` keeps reports off.

When on, the server sends a summary to `https://telemetry.cyanheads.com/v1/reports` once a day and at shutdown: tool-call counts, failure types, latency, the server and runtime versions, OS, and CPU architecture. It identifies the install only by a keyed hash of a random ID and never includes argument values, results, error messages, environment values, or hostnames. Set `MCP_USAGE_REPORTING_ENDPOINT` to use your own receiver. [Full report format](https://github.com/cyanheads/mcp-ts-core/blob/main/framework-skills/api-telemetry/SKILL.md#usage-reports).

## Running the server

### Local development

- **Clone and install** with [Bun 1.5.0](https://bun.sh/) or later and Node.js 24 or later:

  ```sh
  git clone https://github.com/cyanheads/datamuse-mcp-server.git
  cd datamuse-mcp-server
  bun install
  cp .env.example .env
  ```

- **Build and run the production version**:

  ```sh
  # One-time build
  bun run rebuild

  # Run the built server
  bun run start:http
  # or
  bun run start:stdio
  ```

- **Run checks and tests**:
  ```sh
  bun run devcheck  # Lints, formats, type-checks, and more
  bun run test      # Runs the test suite
  ```

### Docker

```sh
docker run --rm -p 3010:3010 ghcr.io/cyanheads/datamuse-mcp-server:latest
```

The image serves Streamable HTTP at `http://localhost:3010/mcp`. For a stdio client, set `"command": "docker"` and `"args": ["run", "-i", "--rm", "-e", "MCP_TRANSPORT_TYPE=stdio", "ghcr.io/cyanheads/datamuse-mcp-server:latest"]`. To build the image locally, run `docker build -t datamuse-mcp-server .`. Use `--build-arg OTEL_ENABLED=false` to omit the OpenTelemetry dependencies.

## Project structure

| Directory | Purpose |
|:---|:---|
| `src/mcp-server/tools/definitions` | Five tool definitions and shared search enrichment. |
| `src/services/datamuse` | Fixed-endpoint client, shared pacing, upstream schemas, and JSON rendering. |
| `tests/` | Service, tool, and serialization tests. |
| `docs/` | Surface design and generated directory tree. |

## Development guide

See [`CLAUDE.md`](./CLAUDE.md) for development guidelines and architectural rules. The short version:

- Handlers throw, framework catches — no `try/catch` in tool logic
- Use `ctx.log` for logging, `ctx.state` for storage
- Register new tools and resources in the `createApp()` arrays in `src/index.ts`
- Wrap external API calls: validate raw → normalize to domain type → return output schema; never fabricate missing fields

## Contributing

Issues are welcome. Run checks and tests before submitting:

```sh
bun run devcheck
bun run test
```

## License

This project is licensed under the Apache 2.0 License. See the [LICENSE](./LICENSE) file for details.
