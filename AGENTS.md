# AGENTS.md

## Project Aims

- Yu-Gi-Oh card name searching as a user types.
- Fast responsive searches upon every keystroke.
- A simple reactive frontend ui.
- Searches are performed by the client for speed.
- A simple backend that serves files and does caching for performance.
- A simple cli for manually testing and playing with the search feature.

## Project Structure

- `backend/` — Deno server (port 8000). Serves `/api/index` and static files from `./dist`.
- `frontend/` — Vite app (TypeScript). Proxies `/api` to backend. Builds to `frontend/src/out/`.
- `search/` — Deno search library (trie, BK-tree, n-grams). Shared via `"yugioh-search"` import alias in backend and npm workspace in frontend.
- `scripts/` — Shell scripts to start each component.
- `perf/` — Performance benchmarks. Only `baseline.csv` is tracked; `latest.csv` is ignored.

## Commands

**Run backend:** `deno run --allow-all backend/main.ts` (or `bash scripts/backend.sh`)
**Run frontend dev server:** `cd frontend && npm run dev` (or `bash scripts/frontend.sh`)
**Run search CLI:** `deno run --allow-read search/main.ts` (or `bash scripts/cli.sh`)
**Run search tests:** `cd search && deno test --parallel`
**Run backend tests:** `cd backend && deno test --parallel`
**Build frontend:** `cd frontend && npm run build`

## Prerequisites

- Deno required (backend + search)
- Node/npm required (frontend)
- Backend needs card/index cached at `/tmp/ytdb-cache/` — otherwise `/api/index` returns 500
- Server port and cache paths are defined in `search/backend-config.ts`

## Code Style

- No semicolons unless needed to disambiguate (enforced by Deno fmt config in both `deno.json` files)
- Double quotes preferred
- Comment main code blocks and non-obvious functions
- Prefer parentheses around lambda arguments, except when there is a single argument and the body is not a block.
- Prefer undefined over null.
