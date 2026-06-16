# Desktop App (Tauri)

Package the Vite UI with **local sidecar servers** so end users get the full product without terminals — export, live collect, verify alignment, and (planned) unfollow notifications.

---

## Current status

| Component | Status |
|-----------|--------|
| Tauri v2 scaffold (`src-tauri/`) | ✅ Present |
| Verify sidecar on launch | ✅ `main.rs` spawns `server/verify.js` |
| Collect sidecar on launch | ❌ Not wired yet |
| Live collect enabled in desktop build | ❌ Planned |
| Unfollow watcher scheduler | ❌ Planned |

---

## Prerequisites

- [Rust](https://rustup.rs/)
- [Tauri CLI v2](https://v2.tauri.app/start/prerequisites/)
- Node.js 18+ (sidecars run via `node`)
- Playwright Chromium for live collect: `npx playwright install chromium`

```bash
cargo install tauri-cli --version "^2.0"
```

---

## Development

```bash
npm install
npm run tauri dev    # after scaffold is complete
```

The `src-tauri/` directory contains a minimal Tauri v2 scaffold. If needed:

```bash
npm run tauri init   # only if not already initialized
```

---

## Verify sidecar (implemented)

On app launch:

1. Spawn `node server/verify.js` on `127.0.0.1:3001` (or `PORT` env)  
2. Poll `GET /health` until ready  
3. Point webview at verify API (`VITE_VERIFY_API_URL=http://127.0.0.1:3001/verify-usernames`)

On quit: terminate the verify child process.

See [`src-tauri/src/main.rs`](src-tauri/src/main.rs).

---

## Collect sidecar (planned)

Mirror the verify pattern for live collect:

1. Spawn `node server/collect/index.js` on `127.0.0.1:3002`  
2. Poll `GET /collect/health` until ready  
3. Build with `VITE_ENABLE_LIVE_COLLECT=1` and `VITE_COLLECT_API_URL` pointing at localhost  
4. Bundle or document Playwright Chromium install for end users  

On quit: terminate collect child and call collect shutdown if needed.

Reference: [COLLECT_SETUP.md](COLLECT_SETUP.md), [server/collect/README.md](server/collect/README.md).

---

## Desktop build flags (planned)

| Setting | Web (GitHub Pages) | Desktop (Tauri) |
|---------|-------------------|-----------------|
| `base` | `/InstagramChecker/` | `/` |
| `VITE_ENABLE_LIVE_COLLECT` | `0` | `1` |
| Verify URL | Hosted or skipped | `http://127.0.0.1:3001/verify-usernames` |
| Collect URL | N/A | `http://127.0.0.1:3002/collect` |

---

## Build installable

```bash
npm run tauri build
```

Artifacts appear under `src-tauri/target/release/bundle/`.

---

## macOS code signing

For distribution outside your machine, follow [Apple notarization](https://developer.apple.com/documentation/security/notarizing_macos_software_before_distribution) — not required for local dev builds.

---

## Offline behavior

- Export parse always works offline  
- Instagram profile probes require network (verify server fetches Instagram HTML)  
- Live collect requires network + valid Instagram session  

---

## Related docs

- [README.md](README.md)  
- [ARCHITECTURE.md](ARCHITECTURE.md)  
- [COLLECT_SETUP.md](COLLECT_SETUP.md)  
- [BACKEND_SETUP.md](BACKEND_SETUP.md)  
