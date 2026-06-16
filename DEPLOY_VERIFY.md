# Deploy Verify API (Hosted)

Host the verify server so **GitHub Pages** users get HTTPS count alignment without running a local server.

**Scope:** This enables **export auto-reconcile** on the public site. It does **not** enable live collect or unfollow notifications — those require local/desktop infrastructure.

---

## Architecture

- **Static UI**: GitHub Pages at `https://jaydenstab.github.io/InstagramChecker/`
- **Verify API**: Cloud Run / Fly.io container running `server/verify.js`
- **Build-time URL**: `VITE_VERIFY_API_URL=https://your-api.example.com/verify-usernames`

Live collect and the unfollow watcher are **out of scope** for this deploy path.

---

## GitHub Pages deploy

The [Deploy GitHub Pages](.github/workflows/deploy-pages.yml) workflow builds on push to `main` and deploys `build/`.

Set repository secret (optional, enables count alignment on HTTPS Pages):

```
VITE_VERIFY_API_URL=https://your-verify-service.run.app/verify-usernames
```

Without this secret, Pages users see export-only counts when verify is unreachable.

After deploying the verify API (below), add the secret and re-run the Pages workflow.

---

## Cloud Run deploy (verify API)

Use workflow dispatch on [Deploy Verify API](.github/workflows/deploy-verify.yml) with **deploy=true** after configuring secrets:

| Secret | Purpose |
|--------|---------|
| `GCP_SA_KEY` | Google Cloud service account JSON |
| `GCP_REGION` | Optional, default `us-central1` |

Or deploy manually:

```bash
gcloud run deploy igchecker-verify \
  --source . \
  --dockerfile Dockerfile.verify \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars CORS_ORIGINS=https://jaydenstab.github.io,VERIFY_RATE_LIMIT_DAILY=2000
```

Then set `VITE_VERIFY_API_URL` to `https://<service-url>/verify-usernames` in repository secrets for Pages builds.

---

## Build and run locally

```bash
docker build -f Dockerfile.verify -t igchecker-verify .
docker run -p 8080:8080 -e CORS_ORIGINS=https://jaydenstab.github.io igchecker-verify
curl http://localhost:8080/health
```

---

## Cloud Run (example)

```bash
gcloud run deploy igchecker-verify \
  --source . \
  --dockerfile Dockerfile.verify \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars CORS_ORIGINS=https://jaydenstab.github.io,VERIFY_RATE_LIMIT_DAILY=2000
```

Note the service URL (e.g. `https://igchecker-verify-xxx.run.app`).

---

## GitHub Pages deploy

Set repository secret or Actions variable:

```
VITE_VERIFY_API_URL=https://igchecker-verify-xxx.run.app/verify-usernames
```

The deploy workflow passes this at build time so the SPA calls HTTPS verify (no mixed-content block).

Without this variable, Pages users see **export-only counts** (alignment skipped when verify is unreachable).

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` / `8080` in Docker | Listen port |
| `CORS_ORIGINS` | GitHub Pages + localhost | Comma-separated allowed origins |
| `VERIFY_RATE_LIMIT_DAILY` | `2000` | Max username probes per IP per day |
| `VERIFY_CONCURRENCY` | `4` | Parallel Instagram probes |
| `VERIFY_MOCK` | `0` | Set `1` for fixture mode (CI only) |

---

## Cost estimate

- ~7 ghost probes per typical reconcile + cache hits on repeat  
- With 7-day active / 30-day unavailable cache, steady-state cost is low for personal use  
- Cap `VERIFY_RATE_LIMIT_DAILY` to prevent abuse  

---

## Privacy

Only **usernames** are sent to the API — not full export JSON. Results are cached on the server with TTL; no Instagram account login required.

---

## Related docs

- [BACKEND_SETUP.md](BACKEND_SETUP.md)  
- [DEPLOY_DOCKER.md](DEPLOY_DOCKER.md)  
- [server/README.md](server/README.md)  
