# Failure Mode Analysis

## 1. Cache stampede on a popular URL

Impact: many identical audits miss the cache at once and overload the worker pool.

Mitigation: use a shared cache with request coalescing, short-lived locks, and stale-while-revalidate behavior.

## 2. Burst traffic overwhelms concurrency limits

Impact: requests queue up, latency rises, and the API can become unresponsive.

Mitigation: enforce a bounded queue, return fast-fail errors when the queue is full, and autoscale workers based on queue depth and p95 latency.

## 3. External site fetches time out or fail intermittently

Impact: audit results become slow or incomplete, and clients see a poor SLA.

Mitigation: use request timeouts, retries only for safe failure classes, circuit breaking on repeated downstream failure, and clear structured timeout errors.