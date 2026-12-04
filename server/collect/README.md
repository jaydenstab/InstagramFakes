# Collect Server

Local service for **Live collect** mode. See [COLLECT_SETUP.md](../../COLLECT_SETUP.md) for user setup. **Not available on GitHub Pages.** Desktop packaging: [DESKTOP_BUILD.md](../../DESKTOP_BUILD.md).

## Endpoints

All routes are prefixed with `/collect`:

- `GET /health` — server status and login state (reads `storage-state.json` first; no visible browser)
- `POST /login` — open headful Chromium for manual Instagram login
- `POST /sync-session` — persist cookies from open login browser to `storage-state.json`
- `POST /start` — begin collection job (`{ lists: 'both' | 'followers' | 'following' }`)
- `GET /status/:jobId` — job progress
- `GET /result/:jobId` — `{ followers, following, collectedAt, stats }`
- `DELETE /job/:jobId` — cancel job
- `POST /logout` — clear session directory and storage state

## Implementation

| Module | Role |
|--------|------|
| [`cookieStore.js`](cookieStore.js) | Load/save `storage-state.json`; build `Cookie` header + CSRF |
| [`igApiClient.js`](igApiClient.js) | Instagram web API v1 friendship pagination (default collect path) |
| [`parseFriendship.js`](parseFriendship.js) | GraphQL / API JSON → `{ value, href, timestamp }` |
| [`collector.js`](collector.js) | API-first `runCollectJob`; Playwright scroll fallback |
| [`sessionManager.js`](sessionManager.js) | Persistent Playwright context (login + fallback only) |
| [`jobStore.js`](jobStore.js) | Single active job lock |

## Collect strategy

1. **Login once** — Playwright opens a visible browser; cookies saved to `storage-state.json`.
2. **Routine collects** — `igApiClient` paginates `/api/v1/friendships/{userId}/followers|following/`.
3. **Fallback** — On session expiry or API errors, `collector.js` scrolls dialogs via Playwright (unless `COLLECT_PLAYWRIGHT_ONLY=1` forces scroll-only).

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `COLLECT_API_FIRST` | `1` | Try HTTP API before Playwright |
| `COLLECT_PLAYWRIGHT_ONLY` | `0` | Force scroll-based collect |
| `STORAGE_STATE_PATH` | `{session}/storage-state.json` | Cookie jar for API |
| `COLLECT_DOM_FALLBACK` | `0` | DOM scrape if GraphQL parse fails (Playwright path) |

## Tests

- `server/collect/parseFriendship.test.js`
- `server/collect/cookieStore.test.js`
- `server/collect/igApiClient.test.js`
- `server/collect/sessionManager.test.js`
