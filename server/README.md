# Backend Verification Server

This server provides a backend probe service to classify Instagram profile HTML responses. The frontend uses results conservatively: only high-confidence **unavailable** (e.g. HTTP 404) reduces displayed following counts; **unknown** stays in the total.

**Docs:** [BACKEND_SETUP.md](../BACKEND_SETUP.md) · [DEPLOY_VERIFY.md](../DEPLOY_VERIFY.md)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the verification server:
```bash
npm run verify-server
```

The server will run on `http://localhost:3001` by default (configurable via `PORT` environment variable).

### POST /verify-usernames

Verifies Instagram profile availability for a batch of usernames.

**Request:**
```json
{
  "usernames": ["username1", "username2", ...]
}
```

**Response:**
```json
{
  "username1": { "status": "active" },
  "username2": { "status": "unavailable", "reason": "404" },
  "username3": { "status": "unknown", "reason": "login_wall" }
}
```

**Status Codes:**
- `200`: Success
- `400`: Invalid request (missing usernames array or too many usernames)
- `500`: Internal server error

**Limits:**
- Maximum 20 usernames per request
- 5-minute cache TTL for verified results
- In-memory cache keeps at most **5,000** entries (oldest keys evicted when full)

### GET /health

Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "cacheSize": 42,
  "maxCacheEntries": 5000
}
```

## Configuration

Set environment variables:
- `PORT`: Server port (default: 3001)
- `VITE_VERIFY_API_URL`: Frontend API URL when using Vite (default: http://localhost:3001/verify-usernames)

## How It Works

1. The server fetches `https://www.instagram.com/<username>/` for each username (logged-out).
2. `classify.js` maps the response: **404** → `unavailable`; login walls / ambiguous HTML → `unknown`; username in `<title>` → `active`; otherwise → `unknown` (`no_confident_signal`).
3. Returns `{ status, reason? }` per username.
4. Caches results for 5 minutes to avoid redundant requests (with a max entry count; see above).

## Notes

- The server staggers requests within a batch to reduce rate limiting.
- Results are cached in memory (cleared on server restart); eviction prevents unbounded growth.
- Fetch **timeouts** map to `unknown` with `reason: "timeout"`; other fetch failures use `reason: "fetch_error"`. Neither is treated as confirmed `unavailable`.

