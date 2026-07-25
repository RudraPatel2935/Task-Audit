import { describe, expect, it } from 'vitest';
import { createPagePulseService } from './pagePulseService';

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('PagePulseService', () => {
  it('rejects invalid URLs with a structured error', async () => {
    const service = createPagePulseService();

    const response = await service.audit({
      url: 'not-a-url',
      clientId: 'client-a',
      requestId: 'req-1',
    });

    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.error.code).toBe('INVALID_URL');
      expect(response.error.requestId).toBe('req-1');
    }
  });

  it('serves a cached response on repeat audits of the same URL', async () => {
    let calls = 0;
    const service = createPagePulseService({
      cacheWindowMs: 60_000,
      runAudit: async () => {
        calls += 1;
        return {
          score: 90,
          metrics: {
            performance: 91,
            accessibility: 92,
            seo: 89,
            bestPractices: 90,
          },
        };
      },
    });

    const first = await service.audit({
      url: 'https://example.com',
      clientId: 'client-a',
    });

    const second = await service.audit({
      url: 'https://example.com',
      clientId: 'client-a',
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.fromCache).toBe(false);
      expect(second.fromCache).toBe(true);
    }
    expect(calls).toBe(1);
  });

  it('enforces per-client rate limits', async () => {
    const service = createPagePulseService({
      rateLimit: {
        maxRequests: 1,
        windowMs: 60_000,
      },
      runAudit: async () => ({
        score: 88,
        metrics: {
          performance: 88,
          accessibility: 88,
          seo: 88,
          bestPractices: 88,
        },
      }),
    });

    const first = await service.audit({
      url: 'https://one.example',
      clientId: 'client-a',
    });

    const second = await service.audit({
      url: 'https://two.example',
      clientId: 'client-a',
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error.code).toBe('RATE_LIMITED');
    }
  });

  it('returns TIMEOUT when the audit exceeds the request timeout', async () => {
    const service = createPagePulseService({
      requestTimeoutMs: 10,
      runAudit: async ({ signal }) => {
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(resolve, 50);
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timeout);
              reject(new Error('AbortError'));
            },
            { once: true },
          );
        });

        return {
          score: 80,
          metrics: {
            performance: 80,
            accessibility: 80,
            seo: 80,
            bestPractices: 80,
          },
        };
      },
    });

    const response = await service.audit({
      url: 'https://timeout.example',
      clientId: 'client-a',
    });

    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.error.code).toBe('TIMEOUT');
    }
  });

  it('queues requests when concurrency is limited', async () => {
    const first = createDeferred<{ score: number; metrics: { performance: number; accessibility: number; seo: number; bestPractices: number } }>();
    const second = createDeferred<{ score: number; metrics: { performance: number; accessibility: number; seo: number; bestPractices: number } }>();
    const started: string[] = [];
    const service = createPagePulseService({
      concurrencyLimit: 1,
      requestTimeoutMs: 1_000,
      runAudit: async ({ normalizedUrl }) => {
        started.push(normalizedUrl);
        if (started.length === 1) {
          return first.promise;
        }
        return second.promise;
      },
    });

    const firstRequest = service.audit({
      url: 'https://alpha.example',
      clientId: 'client-a',
    });

    const secondRequest = service.audit({
      url: 'https://beta.example',
      clientId: 'client-b',
    });

    await Promise.resolve();

    expect(started).toHaveLength(1);

    first.resolve({
      score: 90,
      metrics: {
        performance: 90,
        accessibility: 90,
        seo: 90,
        bestPractices: 90,
      },
    });

    await firstRequest;
    await Promise.resolve();
    expect(started).toHaveLength(2);

    second.resolve({
      score: 91,
      metrics: {
        performance: 91,
        accessibility: 91,
        seo: 91,
        bestPractices: 91,
      },
    });

    const secondResponse = await secondRequest;
    expect(secondResponse.ok).toBe(true);
  });
});
