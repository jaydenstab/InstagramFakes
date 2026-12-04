# Backend & verification (optional)

The React app compares Instagram exports **entirely in the browser**. By default, after you upload an export it **automatically aligns counts with Instagram** in the background when the verification server is reachable. If the server is off, you chose export-only mode, the following list exceeds **2,500** accounts, or requests fail, the app still shows instant export results.

**Product direction:** Full live-collect + unfollow-alert experience targets a **desktop app** (Tauri). GitHub Pages is export-demo only.

---

## Quick start (recommended)

1. **Install** (from repo root): `npm install`
2. **One command** (verify server + UI): `npm run dev:full`
3. Open [http://localhost:5173](http://localhost:5173), upload your export, and run analysis — results appear instantly, then counts align with Instagram when verification completes.

### Dev command matrix

| Command | Starts | Use when |
|---------|--------|----------|
| `npm run dev` | Vite only | UI work, export parse without alignment |
| `npm run dev:full` | verify + Vite | Export + Instagram-aligned counts (recommended) |
| `npm run dev:live` | verify + collect + Vite | All modes including **Live collect** |

Add `-- --open` to `dev:full` or `dev:live` to open the browser automatically.

### Manual (two terminals)

1. `npm run verify-server` (default [http://localhost:3001](http://localhost:3001))
2. `npm run dev` — Vite proxies `/verify-usernames` and `/health` to port **3001**

3. **Override** (optional): `VITE_VERIFY_API_URL` if the API is not proxied / not on localhost.

---

## Deployment surfaces

| Surface | Verify | Collect | Unfollow alerts |
|---------|--------|---------|-----------------|
| `npm run dev:full` | Local | — | — |
| `npm run dev:live` | Local | Local | — (manual compare only) |
| [Docker Compose](DEPLOY_DOCKER.md) | Container | — | — |
| [GitHub Pages](DEPLOY_VERIFY.md) | Optional hosted | — | — |
| [Tauri desktop](DESKTOP_BUILD.md) | Sidecar | Sidecar (HTTP API after login) | Watcher |

**Collect note:** Health checks and routine collects use saved session cookies (`storage-state.json`); Chromium opens only for initial login (or Playwright fallback). Desktop watcher collects do not flash a browser on each poll.

### Production (GitHub Pages + hosted verify)

For HTTPS alignment on the public site, deploy the verify server and set at build time:

```
VITE_VERIFY_API_URL=https://your-verify-api.example.com/verify-usernames
```

See [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) for Cloud Run / Fly.io steps.

**GitHub Pages alone** (no hosted verify): alignment is skipped — export counts only. Live collect tab is hidden in production builds.

### Server tuning (optional)

| Env var | Default | Purpose |
|---------|---------|---------|
| `VERIFY_CACHE_PATH` | `server/.cache/verify-cache.json` | Where cached probe results are stored |
| `VERIFY_TTL_ACTIVE_MS` | 7 days | How long to trust `active` cache entries |
| `VERIFY_TTL_UNAVAILABLE_MS` | 30 days | How long to trust `unavailable` entries |
| `VERIFY_TTL_UNKNOWN_MS` | 6 hours | How long to trust `unknown` entries |
| `VERIFY_CONCURRENCY` | `4` | Parallel Instagram fetches per batch |
| `VERIFY_MAX_ATTEMPTS` | `3` | Retries per username (429/5xx/retryable HTML) |

The browser client runs up to **3 verification passes** and re-submits only usernames still marked `unknown` after each pass. Enter your Instagram following count in advanced options to speed up alignment when export totals differ from the app.

---

## Live collect (optional)

Fetches followers/following via local Playwright — see [COLLECT_SETUP.md](COLLECT_SETUP.md). Run **`npm run dev:live`** for the easiest setup. **Not available on GitHub Pages** production builds.

Planned: unfollow notifications via desktop watcher (not built yet).

---

## More detail

- **API contract, limits, cache, health check**: [server/README.md](server/README.md)
- **Full app architecture & UX**: [ARCHITECTURE.md](ARCHITECTURE.md)
- **Sample pipeline on `test/*.json`**: `npm run analyze:test-files` (use `SKIP_VERIFY=1` to skip HTTP checks)

---

## Count accuracy

Export JSON totals often differ from Instagram's profile counts. See **Troubleshooting: Why export counts differ from Instagram** in [ARCHITECTURE.md](ARCHITECTURE.md). Auto-reconcile removes confirmed-dead accounts from adjusted totals; export raw counts remain visible in the count breakdown.
