# AGENTS.md

## Project Aims

- Yu-Gi-Oh card name searching as a user types.
- Fast responsive searches upon every keystroke. Target sub 8 millisecond response times.
- A simple cli for manually testing and playing with the search feature.

## Project Structure

- `src/` — Implementation of search, includes tests.
- `perf/` — Performance benchmarks. Only `baseline.csv` is tracked; `latest.csv` is ignored.

## Commands

**Run cli:** `deno run --allow-read search/main.ts` (or `bash scripts/cli.sh`)
**Run tests:** `cd search && deno test --parallel`

Grant deno the minimal permissions a command needs. Never use `--allow-all`. For example, the search and performance tests need only `--allow-read --allow-write` when the card cache exists.

## Prerequisites

- Deno

## Code Style

- Don't run `deno fmt`
- No semicolons unless needed to disambiguate
- Double quotes preferred
- Comment main code blocks.
- Add doc comments to non-obvious functions
- Prefer parentheses around lambda arguments, except when there is a single argument and the body is not a block.
- Prefer undefined over null.
- 2 space indents
- Prefer conjunctions at the start of a line when an expression is broken over multiple lines

## Version Control

* Agents must never push to remote repos or package managers.
