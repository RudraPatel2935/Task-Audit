# Observability and Rollback Plan

## What to monitor

- Request rate by client and by endpoint.
- Cache hit rate.
- Rate-limit rejections.
- Queue depth and worker utilization.
- p50, p95, and p99 request latency.
- Timeout rate and downstream fetch failure rate.
- Error codes grouped by class.
- Structured log volume and request ID coverage.

## Alerts

- p95 latency above the SLA threshold for a sustained window.
- Timeout rate above baseline.
- Queue depth rising faster than workers can drain it.
- Cache hit rate dropping sharply for stable traffic.
- Rate-limit errors unexpectedly spiking.
- Any deploy that raises 5xx responses beyond tolerance.

## Rollback plan

- Deploy behind a versioned release artifact.
- Promote a release only after health checks and smoke tests pass.
- Keep the previous release warm and ready for instant rollback.
- Roll back by switching traffic back to the last known good version.
- Clear or version cache keys if a release changes the response contract.
- Use request IDs and structured logs to verify the rollback actually fixed the regression.