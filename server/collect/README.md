# Collect Server

Local Playwright service for **Live collect** mode. See [COLLECT_SETUP.md](../../COLLECT_SETUP.md) for user setup. **Not available on GitHub Pages.** Planned desktop packaging: [DESKTOP_BUILD.md](../../DESKTOP_BUILD.md).

## Endpoints

All routes are prefixed with `/collect`:

- `GET /health` — server status and login state
- `POST /login` — open headful browser for manual Instagram login
- `POST /start` — begin collection job (`{ lists: 'both' | 'followers' | 'following' }`)
- `GET /status/:jobId` — job progress
- `GET /result/:jobId` — `{ followers, following, collectedAt, stats }`
- `DELETE /job/:jobId` — cancel job
- `POST /logout` — clear session directory

## Implementation

- [`parseFriendship.js`](parseFriendship.js) — GraphQL JSON → `{ value, href, timestamp }`
- [`collector.js`](collector.js) — scroll dialogs, intercept network responses
- [`sessionManager.js`](sessionManager.js) — persistent Playwright context
- [`jobStore.js`](jobStore.js) — single active job lock

Tests: `server/collect/parseFriendship.test.js`
