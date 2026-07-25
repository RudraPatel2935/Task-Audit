# Architecture

## Overview

Page Pulse is split into a thin React UI, a stateless audit API, a cache layer, a queue for concurrency control, and an observability pipeline. The UI submits audits, the API validates requests, the worker performs the URL inspection, and the response is cached for repeat requests inside a configurable window.

## Diagram

```mermaid
flowchart LR
  User[Client Browser] --> UI[React UI]
  UI --> API[Audit API]
  API --> RL[Rate Limiter]
  RL --> VAL[Input Validation]
  VAL --> CACHE[Audit Cache]
  CACHE -->|miss| QUEUE[Concurrency Queue]
  QUEUE --> WORKER[Audit Worker]
  WORKER --> FETCH[External URL Fetch]
  WORKER --> CACHE
  WORKER --> LOGS[Structured Logs]
  API --> OBS[Metrics and Alerts]
  API --> RESP[Structured JSON Response]
  RESP --> UI
```

## Components

- React UI: collects URLs, shows audit status, and renders the result payload.
- Audit API: exposes the request contract, request IDs, structured errors, and cache lookup.
- Rate limiter: enforces per-client request quotas before work is queued.
- Concurrency queue: keeps in-flight audits below the configured ceiling.
- Cache: stores successful audits for the configured TTL window.
- Worker: fetches and scores the target URL and returns the normalized result.
- Observability: captures request counts, error codes, latency, cache hit rate, and queue depth.

## Data flow

1. The client sends `POST /audits` with a URL and client ID.
2. The API validates the payload and assigns or echoes a request ID.
3. The rate limiter checks the client quota.
4. The cache is checked for a fresh audit result.
5. On a miss, the request is enqueued to respect concurrency limits.
6. The worker fetches the target URL, computes the metrics, and stores the success result in cache.
7. The API returns a structured JSON response with a consistent error envelope on failure.

## State placement

- Client state: current form inputs, loading state, and the most recent response.
- API state: rate-limit counters and request IDs.
- Cache state: successful audit payloads with TTL metadata.
- Queue state: pending jobs waiting for worker capacity.
- Observability state: logs, metrics, traces, and alert history.

## Queueing strategy

A bounded FIFO queue absorbs bursts while preserving response fairness. If the queue is full, the API fails fast with a structured `TOO_MANY_REQUESTS` or `SERVICE_UNAVAILABLE` response rather than allowing unbounded memory growth.

## Production notes

For the target scale, cache and rate-limit state should live in Redis or another shared low-latency store, while the worker pool should scale horizontally behind the API layer.