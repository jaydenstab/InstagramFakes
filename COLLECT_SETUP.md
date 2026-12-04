# Live Collect Setup

Live collect fetches your Instagram followers and following lists using your **saved Instagram session**. A Chromium window opens **once for login**; routine collects and health checks use **HTTP API calls** (no visible browser). Lists are returned to the React app; **comparison still runs in your browser**.

Export upload remains the recommended default (official data, lowest ToS risk).

**Availability:** Live collect works in **local development** (`npm run dev:live`) and the **Tauri desktop app**. It is **hidden on GitHub Pages** production builds (`VITE_ENABLE_LIVE_COLLECT=0`).

**Unfollow notifications** (desktop watcher) trigger follower-only collects via the same HTTP API when a session is saved.

## Prerequisites

- Node.js 18+
- `npm install` from repo root
- Install Chromium for Playwright (one time):

```bash
npx playwright install chromium
```

## Start services

### Recommended: one command

```bash
npm run dev:live
```

Starts verify (3001), collect (3002), and Vite (5173). Open [http://localhost:5173](http://localhost:5173) → **Live collect** tab.

### Dev command matrix

| Command | Starts | Use when |
|---------|--------|----------|
| `npm run dev` | Vite only | UI only — live collect will show offline banner |
| `npm run dev:full` | verify + Vite | Export with alignment; no collect |
| `npm run dev:live` | verify + collect + Vite | **Live collect** + export + optional verify |

### Manual (separate terminals)

**Terminal 1 — frontend:**

```bash
npm run dev
```

**Terminal 2 — collect server (port 3002):**

```bash
npm run collect-server
```

Optional **Terminal 3 — verify server (port 3001)** if you enable profile verification in advanced options:

```bash
npm run verify-server
```

In development, Vite proxies `/collect/*` to port 3002 (see [vite.config.js](vite.config.js)).

## Usage

1. Open the app → **Live collect** tab
2. Confirm the automation disclaimer
3. Click **Log in to Instagram** — a Chromium window opens; sign in manually (login is detected automatically; **Refresh status** is a fallback)
4. After login, cookies are saved to `storage-state.json` — you can close the browser window
5. Click **Collect & analyze** — collection runs in the background via Instagram's web API (no new browser window)
6. Wait for collection + analysis; results match the export flow

**Desktop watcher:** After login once, **Check unfollows now** and scheduled checks also use the HTTP API (no Chromium flash on health polls).

## Security and privacy

- Bound to **127.0.0.1** only
- Instagram session stored in `~/.igchecker/session` (override: `COLLECT_SESSION_DIR`)
- Session cookies exported to `storage-state.json` in the same folder (for API collects)
- Passwords are **never** sent to the React app or collect API
- Optional: set `COLLECT_API_TOKEN` and `VITE_COLLECT_API_TOKEN` to require a header

## Logout / cleanup

- Use **Log out of Instagram** in the Live collect workflow, or API: `POST http://127.0.0.1:3002/collect/logout`
- Or delete the session folder: `rm -rf ~/.igchecker/session`

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `COLLECT_PORT` | 3002 | Collect server port |
| `COLLECT_HOST` | 127.0.0.1 | Bind address |
| `COLLECT_SESSION_DIR` | `~/.igchecker/session` | Playwright profile + `storage-state.json` |
| `COLLECT_API_FIRST` | `1` | Try HTTP friendship API before Playwright scroll |
| `COLLECT_PLAYWRIGHT_ONLY` | `0` | Set to `1` to force scroll-based collect (debug) |
| `STORAGE_STATE_PATH` | `{session}/storage-state.json` | Cookie jar for API collects |
| `COLLECT_SCROLL_DELAY_MS` | 1000 | Scroll throttle (Playwright fallback only) |
| `COLLECT_MAX_RUNTIME_MS` | 1200000 | Max job duration (20 min) |
| `COLLECT_DOM_FALLBACK` | 0 | Set to `1` to scrape dialog links if API parse fails |
| `COLLECT_API_TOKEN` | — | Optional localhost auth token |
| `VITE_COLLECT_API_URL` | `/collect` in dev | Override collect API base |
| `VITE_ENABLE_LIVE_COLLECT` | enabled in dev | Set to `0` to hide Live tab in production builds |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Cannot reach collect server | Run `npm run dev:live` or `npm run collect-server` with `npm run dev` |
| Playwright / Chromium missing | `npx playwright install chromium` (needed for **login** and Playwright fallback) |
| Chromium flashes every few seconds | Fixed: health reads `storage-state.json` first; login poll is 5s — restart collect-server if on old code |
| Login browser closes during sign-in | Complete sign-in in Chromium; health checks no longer tear down the login window |
| Login timed out (3 min) | Finish sign-in in the Chromium window, then click **Refresh status** |
| Not logged in | Complete login in the Playwright window; app polls automatically — or click Refresh status |
| Session expired | Log in again; API collects fall back to Playwright scroll if `COLLECT_API_FIRST=1` |
| Collection returns 0 users | Instagram may have changed API shape — use Export mode; set `COLLECT_DOM_FALLBACK=1` or `COLLECT_PLAYWRIGHT_ONLY=1` |
| Job busy (409) | Wait for the current job to finish or restart collect-server |
| Partial results | Collection timed out or scroll limit reached — re-run collect or use export mode |
| 401 Unauthorized | Set `VITE_COLLECT_API_TOKEN` to match `COLLECT_API_TOKEN` on the collect server |

## Terms of use disclaimer

Live collect uses browser automation and may violate Instagram's Terms of Use. Use at your own risk. Prefer **Export upload** for a fully official, privacy-first workflow.

---

## Related docs

- [DESKTOP_BUILD.md](DESKTOP_BUILD.md) — packaging for end users  
- [BACKEND_SETUP.md](BACKEND_SETUP.md) — dev command matrix  
