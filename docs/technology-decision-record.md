# Technology Decision Record

## React + Vite for the UI

Chosen because it produces a fast local development loop, a small production bundle, and a simple deployment target. It is a better fit here than Next.js because the deliverable is a focused app shell plus documentation rather than server-rendered pages.

Rejected alternative: Next.js. It is stronger when the app needs server rendering or route-level data fetching, but it adds more moving parts than this workspace needs.

## TypeScript

Chosen to keep the audit contract explicit and to make the structured error responses harder to get wrong.

Rejected alternative: plain JavaScript. It would be faster to start, but it would weaken the contract and make the service behavior easier to drift.

## In-memory demo service for the repo

Chosen so the project runs locally without extra infrastructure while still modeling validation, rate limiting, caching, timeouts, and concurrency control.

Rejected alternative: a live backend dependency. It would make the repo harder to run and test in isolation.

## GitHub Actions for CI

Chosen because it is the simplest path to run tests and builds on every push and pull request.

Rejected alternative: custom CI tooling. It adds operational overhead without improving the deliverable.

## Shared-state store in production

Chosen recommendation: Redis for cache, rate limiting, and queue coordination.

Rejected alternative: local process memory. It does not survive horizontal scaling or process restarts.