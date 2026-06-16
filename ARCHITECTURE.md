# Architecture

> **Start here:** [README.md](README.md) · **Dev commands:** [BACKEND_SETUP.md](BACKEND_SETUP.md) · **Live collect:** [COLLECT_SETUP.md](COLLECT_SETUP.md)

Developer reference for the React app: structure, data flow, limitations, and troubleshooting.

---

## Purpose

**Instagram Follow-Back Checker** compares export or live-collected follower/following lists in the browser to find who does not follow you back.

| Mode | How | Status |
|------|-----|--------|
| **Export upload** | Official JSON (`followers_*.json`, `following.json`) | Shipped — recommended |
| **Live collect** | Local Playwright collector | Shipped — dev/desktop only; [COLLECT_SETUP.md](COLLECT_SETUP.md) |
| **Compare exports** | Diff two exports over time | Shipped — manual |

All modes use [`src/lib/analysisPipeline.js`](src/lib/analysisPipeline.js). Export parsing stays client-side (FileReader). Live collect session: `~/.igchecker/session`. Live tab hidden on GitHub Pages (`VITE_ENABLE_LIVE_COLLECT=0`).

---

## Technology stack

**Frontend:** React 19, Vite 8, Vitest, Testing Library, Tailwind CSS v4, `@tanstack/react-virtual`, Radix dropdown, Lucide icons.

**Optional sidecars:**
- **Verify** — `npm run verify-server` (port 3001), profile probes
- **Collect** — `npm run collect-server` (port 3002), Playwright ([COLLECT_SETUP.md](COLLECT_SETUP.md))

Dev proxies `/verify-usernames`, `/health`, `/collect` through Vite ([`vite.config.js`](vite.config.js)).

---

## Code structure (`src/`)

**Entry:** root [`index.html`](index.html) → [`src/main.jsx`](src/main.jsx) (`ErrorBoundary`, `ToastProvider`, `App`).

| Area | Files | Role |
|------|-------|------|
| Shell | `App.jsx`, `AppShell.jsx`, `ModePicker.jsx` | Mode routing, session resume, global state |
| Forms | `ExportAccountForm.jsx`, `LiveCollectForm.jsx`, `CompareExportForm.jsx`, `WorkflowTimeline.jsx` | Per-mode ingest UX |
| Results | `Results.jsx`, `results/ResultsPrimitives.jsx` | Tabs, search, export, reconcile UI, unfollow-since-last-check |
| Pipeline | `hooks/useAnalysisRun.js`, `lib/analysisPipeline.js` | Instant results + background reconcile |
| Data | `lib/igData.js`, `lib/parseExportAsync.js`, `workers/parseExport.worker.js` | Parse, dedupe, diff (O(n) Set-based) |
| Verify | `lib/verifyInactive.js`, `lib/verifyCacheClient.js` | Client verify batches + cache |
| Session | `lib/resultSession.js`, `lib/resultSessionDb.js`, `lib/followerSnapshot.js` | Resume, run context, unfollow snapshots |
| Compare | `lib/compareExports.js`, `lib/usernameDiff.js` | Export-over-time diffs |

---

## Data flow

### Export upload

1. User drops zip/folder or JSON files ([`ExportAccountForm.jsx`](src/components/ExportAccountForm.jsx)).
2. Parse via worker or main thread → `igData` extract/dedupe.
3. [`useAnalysisRun`](src/hooks/useAnalysisRun.js) probes verify health; shows instant results.
4. If auto-reconcile runs: [`reconcileAnalysisResults`](src/lib/analysisPipeline.js) batches username probes, updates adjusted following count.
5. [`enrichWithUnfollowTracking`](src/lib/followerSnapshot.js) diffs vs prior snapshot when tracking enabled.
6. [`Results.jsx`](src/components/Results.jsx) renders lists (virtualized), reconcile progress, export actions.

### Live collect

Collect server returns canonical lists → same pipeline with `sourceMeta.mode: 'live'`. See [COLLECT_SETUP.md](COLLECT_SETUP.md).

### Compare mode

Two export pairs → [`compareExports.js`](src/lib/compareExports.js) for unfollowed-you / newly-followed lists.

---

## Deployment

See [README.md](README.md) and [BACKEND_SETUP.md](BACKEND_SETUP.md) for commands and surfaces.

| Surface | Notes |
|---------|--------|
| GitHub Pages | `npm run build` / `deploy`, base `/InstagramChecker/`; optional [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) |
| Local full stack | `npm run dev:live` |
| Desktop (target) | [DESKTOP_BUILD.md](DESKTOP_BUILD.md) |

Env vars: `VITE_VERIFY_API_URL`, `VITE_ENABLE_LIVE_COLLECT`, `VITE_COLLECT_API_URL` — details in BACKEND_SETUP / COLLECT_SETUP / [server/README.md](server/README.md).

---

## Known limitations

1. Large JSON (>50MB) may slow the browser.
2. Requires modern browser with FileReader.
3. Very large lists (100k+) may hit memory limits.
4. **Auto-reconcile:** 2,500 following cap; multi-pass client + server cache; choose **Export only** to skip.
5. **No scheduled unfollow notifications** — on-demand live collect; compare needs two exports.
6. **Live collect hidden on Pages** — use `dev:live` or future desktop app.

---

## Troubleshooting: export counts vs Instagram

| Symptom | Likely cause | What to do |
|---------|--------------|------------|
| Export followers **lower** than app | Missing `followers_2.json`, etc. | Upload all `followers_*.json` or full zip/folder |
| Export counts **higher** than app | Deactivated accounts in export | `npm run dev:full` or fresh export |
| Small drift | Stale export | Re-download; set export date in form |
| Followers still high after reconcile | Following-only alignment default | Enable **Also verify followers** |
| Export-only counts shown | Verify offline | `npm run dev:full`; check banner |
| Live tab offline | Collect server down | `npm run dev:live` |
| Partial live collect | Scroll timeout | Retry or use export |
| Alignment interrupted | Tab closed mid-reconcile | Resume + **Retry alignment** |
| Rate-limited (429) | Instagram throttling | Wait; **Retry alignment** |

After reconcile, **Instagram-aligned** counts are primary; raw export totals stay in count breakdown. Optional Instagram count fields speed alignment.

---

## Documentation index

| Doc | Purpose |
|-----|---------|
| [README.md](README.md) | Quick start |
| [BACKEND_SETUP.md](BACKEND_SETUP.md) | Verify + dev commands |
| [COLLECT_SETUP.md](COLLECT_SETUP.md) | Live collect |
| [DESKTOP_BUILD.md](DESKTOP_BUILD.md) | Tauri desktop |
| [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) | Hosted verify for Pages |
| [DEPLOY_DOCKER.md](DEPLOY_DOCKER.md) | Docker Compose |
| [server/README.md](server/README.md) | Verify API |
| [server/collect/README.md](server/collect/README.md) | Collect API |
