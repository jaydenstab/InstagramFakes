# Backend & verification (optional)

The React app compares Instagram exports **entirely in the browser**. **Profile verification** (optional checkbox) calls a local Node server that fetches public profile HTML with **retries**, **UA rotation**, and a **disk-backed cache**. If the server is off, verification is unchecked, the following list exceeds **2,500** accounts, or requests fail, the app still finishes using **export-only** counts.

## Quick start

1. **Install** (from repo root): `npm install`
2. **Verification server**: `npm run verify-server` (default [http://localhost:3001](http://localhost:3001))
3. **Frontend env** (optional): `VITE_VERIFY_API_URL` if the API is not `http://localhost:3001/verify-usernames`.

### Server tuning (optional)

| Env var | Default | Purpose |
|---------|---------|---------|
| `VERIFY_CACHE_PATH` | `server/.cache/verify-cache.json` | Where cached probe results are stored |
| `VERIFY_TTL_ACTIVE_MS` | 7 days | How long to trust `active` cache entries |
| `VERIFY_TTL_UNAVAILABLE_MS` | 30 days | How long to trust `unavailable` entries |
| `VERIFY_TTL_UNKNOWN_MS` | 6 hours | How long to trust `unknown` entries |
| `VERIFY_CONCURRENCY` | `4` | Parallel Instagram fetches per batch |
| `VERIFY_MAX_ATTEMPTS` | `3` | Retries per username (429/5xx/retryable HTML) |

The browser client runs up to **3 verification passes** and re-submits only usernames still marked `unknown` after each pass.

## More detail

- **API contract, limits, cache, health check**: [server/README.md](server/README.md)
- **Full app architecture & UX**: [APPLICATION_DOCUMENTATION.md](APPLICATION_DOCUMENTATION.md)
- **Sample pipeline on `test/*.json`**: `npm run analyze:test-files` (use `SKIP_VERIFY=1` to skip HTTP checks)
