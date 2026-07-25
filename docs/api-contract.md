# API Contract

This repository documents the production service contract for Page Pulse. The React app provides the interface and a deterministic local service model for testing, while the production backend would implement the API below.

## POST /audits

Request body:

```json
{
  "url": "https://example.com",
  "clientId": "client-123",
  "requestId": "optional-request-id"
}
```

Rules:

- `url` must be a valid absolute `http` or `https` URL.
- `clientId` identifies the caller for rate limiting.
- `requestId` is optional and should be echoed back when present.

Success response:

```json
{
  "ok": true,
  "status": "success",
  "requestId": "req-123",
  "url": "https://example.com",
  "normalizedUrl": "https://example.com/",
  "fromCache": false,
  "durationMs": 185,
  "score": 91,
  "metrics": {
    "performance": 92,
    "accessibility": 94,
    "seo": 89,
    "bestPractices": 90
  }
}
```

Error response:

```json
{
  "ok": false,
  "status": "error",
  "error": {
    "code": "INVALID_URL",
    "message": "Provide a valid absolute URL.",
    "requestId": "req-123"
  }
}
```

## Behavior requirements

- Validate input before any network work starts.
- Enforce request timeouts and concurrency limits.
- Cache successful audits for a configurable window.
- Apply per-client rate limiting.
- Emit structured logs with request IDs on every request.
- Return a single, consistent error envelope for all failures.