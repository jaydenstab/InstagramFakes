# Instagram Follow-Back Checker

Find who doesn't follow you back on Instagram — privately, in your browser. Upload an official export, use **live collect** locally, or compare two exports over time.

**Product direction:** The full experience (live collect + unfollow alerts) targets a **desktop app** (Tauri). GitHub Pages is an export-only demo.

---

## Quick start

```bash
npm install
npx playwright install chromium   # only for live collect
```

| Goal | Command | Open |
|------|---------|------|
| Export upload + UI | `npm run dev` | http://localhost:5173 |
| Export + Instagram-aligned counts | `npm run dev:full` | http://localhost:5173 |
| Live collect + export + verify | `npm run dev:live` | http://localhost:5173 → **Live collect** |

Add `-- --open` to `dev:full` or `dev:live` to open the browser automatically.

**Tests:** `npm test` · **Lint:** `npm run lint` · **Production build:** `npm run build`

---

## Modes

| Mode | What it does | Where it runs |
|------|----------------|---------------|
| **Export upload** | Parse `followers_*.json` + `following.json` | Browser only (recommended) |
| **Live collect** | Playwright fetches current lists | Local collect server + browser |
| **Compare exports** | Diff two exports — who unfollowed / newly followed | Browser only |

**Not built yet:** scheduled unfollow notifications (planned for the desktop app).

---

## Documentation

| Doc | Contents |
|-----|----------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Architecture, data flow, troubleshooting |
| [BACKEND_SETUP.md](BACKEND_SETUP.md) | Verify server, dev command matrix |
| [COLLECT_SETUP.md](COLLECT_SETUP.md) | Live collect setup |
| [DESKTOP_BUILD.md](DESKTOP_BUILD.md) | Tauri desktop app (target platform) |
| [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) | Hosted verify API for GitHub Pages |
| [DEPLOY_DOCKER.md](DEPLOY_DOCKER.md) | Docker Compose (web + verify) |
| [server/README.md](server/README.md) | Verify API contract |
| [server/collect/README.md](server/collect/README.md) | Collect API contract |

---

## Deploy

- **GitHub Pages (demo):** `npm run deploy` — export mode; live collect tab hidden in production builds
- **Local / desktop:** `npm run dev:live` or future Tauri build — full features
- **Optional hosted verify:** [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) — alignment on HTTPS Pages without local server

---

## Privacy

Export files are parsed in the browser and are not uploaded to this project's servers. Live collect runs on **your machine** (`127.0.0.1`); Instagram session data stays in `~/.igchecker/session`.
