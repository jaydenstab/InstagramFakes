# Docker Compose Deployment

Run a **local** stack: static UI + verify API on one origin (nginx proxies verify routes).

**Scope:** Web + verify only. **No collect service** — live collect and unfollow watching need Playwright locally or a future desktop build. See [COLLECT_SETUP.md](COLLECT_SETUP.md).

---

## Quick start

```bash
docker compose up --build
```

Open **http://localhost:5173** — the browser calls `/verify-usernames` on the same host (no mixed content).

Verify health: **http://localhost:3001/health** (direct verify port mapping).

---

## Services

| Service | Image | Port |
|---------|-------|------|
| `web` | `Dockerfile.web` (nginx + Vite build) | 5173 → 80 |
| `verify` | `Dockerfile.verify` | 3001 → 8080 |

Production web image sets `VITE_ENABLE_LIVE_COLLECT=0` (live tab hidden).

---

## Mock mode (no Instagram fetch)

```bash
VERIFY_MOCK=1 docker compose up --build
```

Uses golden fixture ghosts from `test/golden/ghost-following.json`.

---

## Persistence

Verify cache is stored in the `verify-cache` Docker volume at `server/.cache/`.

---

## When to use this vs other setups

| Setup | Use when |
|-------|----------|
| **Docker Compose** (this doc) | Local demo of web + verify without `npm run dev:full` |
| **`npm run dev:live`** | Live collect + verify + Vite for development |
| **Tauri desktop** (planned) | End-user app with collect + notifications — [DESKTOP_BUILD.md](DESKTOP_BUILD.md) |
| **GitHub Pages + hosted verify** | Public export demo with alignment — [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md) |

---

## Production note

This setup is intended for **personal / small-team** use. For public multi-tenant hosting, tighten rate limits and monitor egress before exposing verify on the internet.

---

## Related docs

- [BACKEND_SETUP.md](BACKEND_SETUP.md)  
- [DEPLOY_VERIFY.md](DEPLOY_VERIFY.md)  
