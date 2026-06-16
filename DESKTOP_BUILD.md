# Desktop App (Tauri)

Package the Vite UI with **local sidecar servers** so end users get the full product without terminals — export, live collect, verify alignment, and unfollow notifications.

---

## Current status

| Component | Status |
|-----------|--------|
| Tauri v2 scaffold (`src-tauri/`) | Present |
| Verify sidecar on launch | `main.rs` spawns `server/verify.js` on :3001 |
| Collect sidecar on launch | `main.rs` spawns `server/collect/index.js` on :3002 |
| Health poll before UI | Polls `/health` and `/collect/health` (30s timeout) |
| Live collect in desktop build | `npm run build:desktop` sets `VITE_ENABLE_LIVE_COLLECT=1` |
| Packaged bundle | `bundle.active: true` in `tauri.conf.json` |
| Unfollow watcher (manual) | `WatcherPanel` + `runWatcherCheck` in Live collect |
| Background scheduler + tray | Rust watcher thread + system tray menu |
| OS notifications | `tauri-plugin-notification` |

---

## Prerequisites

- [Rust](https://rustup.rs/)
- [Tauri CLI v2](https://v2.tauri.app/start/prerequisites/) — `npm install` includes `@tauri-apps/cli`
- Node.js 18+ on **PATH** (sidecars run via `node`)
- Playwright Chromium for live collect:

```bash
npx playwright install chromium
```

---

## Development

From repo root:

```bash
npm install
npm run tauri:dev
```

Tauri spawns verify + collect sidecars automatically. Vite dev server runs via `beforeDevCommand`.

---

## Sidecars

On app launch (`src-tauri/src/main.rs`):

1. Resolve project root (cwd or walk up from executable)
2. Spawn `node server/verify.js` — port **3001**
3. Spawn `node server/collect/index.js` — port **3002**
4. Poll health endpoints until ready (warn on timeout)
5. Start background watcher scheduler + system tray

On quit: both child processes are terminated.

---

## Desktop build flags

| Setting | Web (GitHub Pages) | Desktop (Tauri) |
|---------|-------------------|-----------------|
| `base` | `/InstagramChecker/` | `/` |
| `VITE_ENABLE_LIVE_COLLECT` | `0` | `1` |
| Verify URL | Hosted or skipped | `http://localhost:3001/verify-usernames` |
| Collect URL | N/A | `http://127.0.0.1:3002/collect` |

Build command: `npm run build:desktop` (used by `tauri build`).

---

## Build installable

```bash
npm run tauri:build
```

Artifacts: `src-tauri/target/release/bundle/macos/Instagram Checker.app`

DMG creation may fail in some environments (missing `hdiutil` helpers); the `.app` bundle is sufficient for local smoke testing.

```bash
open "src-tauri/target/release/bundle/macos/Instagram Checker.app"
```

---

## Packaging notes

The desktop app currently expects:

- **Node.js** available on the user PATH
- **Playwright Chromium** installed (`npx playwright install chromium`)
- Server scripts at `server/verify.js` and `server/collect/index.js` relative to the working directory

For distribution beyond your machine, bundle `server/`, `node_modules`, and document Chromium install — or add a post-install script. macOS code signing / notarization is required for wide distribution.

---

## Watcher + snapshots

- Follower snapshots: `~/.igchecker/follower-snapshot.json` (shared by JS + Rust)
- Watcher settings: `~/.igchecker/watcher-settings.json`
- Tray menu: Check now, Pause watching, Quit
- Background interval: configurable in Live collect watcher panel (6h / 12h / 24h)

---

## Related docs

- [README.md](README.md)
- [COLLECT_SETUP.md](COLLECT_SETUP.md)
- [BACKEND_SETUP.md](BACKEND_SETUP.md)
