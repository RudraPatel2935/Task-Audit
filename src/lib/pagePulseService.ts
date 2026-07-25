export type AuditErrorCode = 'INVALID_REQUEST' | 'INVALID_URL' | 'RATE_LIMITED' | 'TIMEOUT' | 'FETCH_FAILED';

export interface AuditRequest {
  url: string;
  clientId: string;
  requestId?: string;
}

export interface AuditMetrics {
  performance: number;
  accessibility: number;
  seo: number;
  bestPractices: number;
}

export interface AuditSuccess {
  ok: true;
  status: 'success';
  requestId: string;
  url: string;
  normalizedUrl: string;
  fromCache: boolean;
  durationMs: number;
  score: number;
  metrics: AuditMetrics;
  cachedAt?: string;
}

export interface AuditError {
  ok: false;
  status: 'error';
  error: {
    code: AuditErrorCode;
    message: string;
    requestId: string;
    details?: Record<string, string | number | boolean | null>;
  };
}

export type AuditResponse = AuditSuccess | AuditError;

export interface AuditSnapshot {
  score: number;
  metrics: AuditMetrics;
}

export interface AuditRunContext {
  requestId: string;
  normalizedUrl: string;
  signal: AbortSignal;
  startedAt: number;
}

export interface AuditLogEvent {
  requestId: string;
  clientId: string;
  url: string;
  normalizedUrl?: string;
  durationMs: number;
  cacheHit: boolean;
  outcome: 'success' | 'error' | 'cache_hit' | 'rate_limited';
  errorCode?: AuditErrorCode;
}

export interface PagePulseServiceOptions {
  cacheWindowMs?: number;
  concurrencyLimit?: number;
  requestTimeoutMs?: number;
  rateLimit?: {
    maxRequests: number;
    windowMs: number;
  };
  clock?: () => number;
  logger?: (event: AuditLogEvent) => void;
  runAudit?: (context: AuditRunContext) => Promise<AuditSnapshot>;
}

interface CacheEntry {
  expiresAt: number;
  response: AuditSuccess;
}

interface RateBucket {
  windowStart: number;
  count: number;
}

const DEFAULT_CACHE_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_REQUEST_TIMEOUT_MS = 2500;
const DEFAULT_CONCURRENCY_LIMIT = 3;
const DEFAULT_RATE_LIMIT = {
  maxRequests: 10,
  windowMs: 60 * 1000,
};

export class PagePulseService {
  private readonly cacheWindowMs: number;

  private readonly concurrencyLimit: number;

  private readonly requestTimeoutMs: number;

  private readonly rateLimit: { maxRequests: number; windowMs: number };

  private readonly clock: () => number;

  private readonly logger?: (event: AuditLogEvent) => void;

  private readonly runAudit: (context: AuditRunContext) => Promise<AuditSnapshot>;

  private readonly cache = new Map<string, CacheEntry>();

  private readonly rateBuckets = new Map<string, RateBucket>();

  private activeCount = 0;

  private readonly queue: Array<() => void> = [];

  constructor(options: PagePulseServiceOptions = {}) {
    this.cacheWindowMs = options.cacheWindowMs ?? DEFAULT_CACHE_WINDOW_MS;
    this.concurrencyLimit = Math.max(1, options.concurrencyLimit ?? DEFAULT_CONCURRENCY_LIMIT);
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.rateLimit = options.rateLimit ?? DEFAULT_RATE_LIMIT;
    this.clock = options.clock ?? (() => Date.now());
    this.logger = options.logger;
    this.runAudit = options.runAudit ?? createDeterministicRunner(this.clock);
  }

  async audit(request: AuditRequest): Promise<AuditResponse> {
    const requestId = createRequestId(request.requestId);
    const startedAt = this.clock();
    const validation = this.validate(request.url, request.clientId, requestId);

    if (!validation.ok) {
      this.log({
        requestId,
        clientId: request.clientId.trim(),
        url: request.url,
        durationMs: 0,
        cacheHit: false,
        outcome: 'error',
        errorCode: validation.error.code,
      });
      return validation;
    }

    const { normalizedUrl, clientId } = validation.value;
    const rateLimit = this.consumeRateLimit(clientId, startedAt);

    if (!rateLimit.allowed) {
      const response = this.errorResponse('RATE_LIMITED', 'Too many requests from this client.', requestId, {
        retryAfterMs: rateLimit.retryAfterMs,
      });

      this.log({
        requestId,
        clientId,
        url: request.url,
        normalizedUrl,
        durationMs: 0,
        cacheHit: false,
        outcome: 'rate_limited',
        errorCode: 'RATE_LIMITED',
      });

      return response;
    }

    const cacheHit = this.getFreshCache(normalizedUrl, startedAt);
    if (cacheHit) {
      const cachedResponse = this.cloneSuccess(cacheHit.response, true, cacheHit.response.durationMs);
      this.log({
        requestId,
        clientId,
        url: request.url,
        normalizedUrl,
        durationMs: 0,
        cacheHit: true,
        outcome: 'cache_hit',
      });
      return cachedResponse;
    }

    return this.enqueue(async () => {
      const queuedStart = this.clock();
      const freshCache = this.getFreshCache(normalizedUrl, queuedStart);
      if (freshCache) {
        const cachedResponse = this.cloneSuccess(freshCache.response, true, freshCache.response.durationMs);
        this.log({
          requestId,
          clientId,
          url: request.url,
          normalizedUrl,
          durationMs: this.clock() - startedAt,
          cacheHit: true,
          outcome: 'cache_hit',
        });
        return cachedResponse;
      }

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => {
        controller.abort();
      }, this.requestTimeoutMs);

      try {
        const snapshot = await this.runAudit({
          requestId,
          normalizedUrl,
          signal: controller.signal,
          startedAt: queuedStart,
        });

        const completedAt = this.clock();
        const response = this.buildSuccess({
          requestId,
          url: request.url,
          normalizedUrl,
          fromCache: false,
          startedAt,
          completedAt,
          snapshot,
        });

        this.cache.set(normalizedUrl, {
          expiresAt: completedAt + this.cacheWindowMs,
          response,
        });

        this.log({
          requestId,
          clientId,
          url: request.url,
          normalizedUrl,
          durationMs: completedAt - startedAt,
          cacheHit: false,
          outcome: 'success',
        });

        return response;
      } catch (error) {
        const mapped = this.mapError(error, requestId, request.url, normalizedUrl, startedAt, clientId);

        this.log({
          requestId,
          clientId,
          url: request.url,
          normalizedUrl,
          durationMs: this.clock() - startedAt,
          cacheHit: false,
          outcome: 'error',
          errorCode: mapped.error.code,
        });

        return mapped;
      } finally {
        clearTimeout(timeoutHandle);
      }
    });
  }

  private validate(url: string, clientId: string, requestId: string): { ok: true; value: { normalizedUrl: string; clientId: string } } | AuditError {
    const trimmedUrl = url.trim();
    const trimmedClientId = clientId.trim();

    if (!trimmedUrl || !trimmedClientId) {
      return this.errorResponse('INVALID_REQUEST', 'Both url and clientId are required.', requestId);
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmedUrl);
    } catch {
      return this.errorResponse('INVALID_URL', 'Provide a valid absolute URL.', requestId, {
        received: trimmedUrl,
      });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return this.errorResponse('INVALID_URL', 'Only http and https URLs are supported.', requestId, {
        received: trimmedUrl,
      });
    }

    return {
      ok: true,
      value: {
        normalizedUrl: parsed.toString(),
        clientId: trimmedClientId,
      },
    };
  }

  private consumeRateLimit(clientId: string, now: number): { allowed: boolean; retryAfterMs: number } {
    const bucket = this.rateBuckets.get(clientId);

    if (!bucket || now - bucket.windowStart >= this.rateLimit.windowMs) {
      this.rateBuckets.set(clientId, {
        windowStart: now,
        count: 1,
      });
      return { allowed: true, retryAfterMs: 0 };
    }

    if (bucket.count >= this.rateLimit.maxRequests) {
      return {
        allowed: false,
        retryAfterMs: Math.max(0, this.rateLimit.windowMs - (now - bucket.windowStart)),
      };
    }

    bucket.count += 1;
    return { allowed: true, retryAfterMs: 0 };
  }

  private getFreshCache(normalizedUrl: string, now: number): CacheEntry | undefined {
    const entry = this.cache.get(normalizedUrl);
    if (!entry) {
      return undefined;
    }

    if (entry.expiresAt <= now) {
      this.cache.delete(normalizedUrl);
      return undefined;
    }

    return entry;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const runTask = () => {
        this.activeCount += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.activeCount -= 1;
            this.flushQueue();
          });
      };

      if (this.activeCount < this.concurrencyLimit) {
        runTask();
        return;
      }

      this.queue.push(runTask);
    });
  }

  private flushQueue(): void {
    if (this.activeCount >= this.concurrencyLimit) {
      return;
    }

    const next = this.queue.shift();
    if (next) {
      next();
    }
  }

  private buildSuccess(input: {
    requestId: string;
    url: string;
    normalizedUrl: string;
    fromCache: boolean;
    startedAt: number;
    completedAt: number;
    snapshot: AuditSnapshot;
  }): AuditSuccess {
    return {
      ok: true,
      status: 'success',
      requestId: input.requestId,
      url: input.url,
      normalizedUrl: input.normalizedUrl,
      fromCache: input.fromCache,
      durationMs: input.completedAt - input.startedAt,
      score: input.snapshot.score,
      metrics: input.snapshot.metrics,
      cachedAt: new Date(input.completedAt).toISOString(),
    };
  }

  private errorResponse(
    code: AuditErrorCode,
    message: string,
    requestId: string,
    details?: Record<string, string | number | boolean | null>,
  ): AuditError {
    return {
      ok: false,
      status: 'error',
      error: {
        code,
        message,
        requestId,
        details,
      },
    };
  }

  private mapError(
    error: unknown,
    requestId: string,
    url: string,
    normalizedUrl: string,
    startedAt: number,
    clientId: string,
  ): AuditError {
    if (error instanceof Error && (error.name === 'AbortError' || error.message === 'AbortError')) {
      return this.errorResponse('TIMEOUT', 'The audit did not finish before the request timeout.', requestId, {
        url,
        normalizedUrl,
      });
    }

    const response = this.errorResponse('FETCH_FAILED', 'The audit worker failed while fetching the URL.', requestId, {
      url,
      normalizedUrl,
    });

    void startedAt;
    void clientId;

    return response;
  }

  private cloneSuccess(response: AuditSuccess, fromCache: boolean, durationMs: number): AuditSuccess {
    return {
      ...response,
      fromCache,
      durationMs,
    };
  }

  private log(event: AuditLogEvent): void {
    this.logger?.(event);
  }
}

export function createPagePulseService(options: PagePulseServiceOptions = {}): PagePulseService {
  return new PagePulseService(options);
}

export function createDeterministicRunner(clock: () => number): (context: AuditRunContext) => Promise<AuditSnapshot> {
  return async ({ normalizedUrl, signal }) => {
    const hash = hashString(normalizedUrl);
    const delayMs = 180 + (hash % 160);
    await wait(delayMs, signal);

    const performance = clamp(70 + (hash % 25), 0, 100);
    const accessibility = clamp(75 + (hash % 20), 0, 100);
    const seo = clamp(72 + (hash % 18), 0, 100);
    const bestPractices = clamp(74 + (hash % 22), 0, 100);
    const score = Math.round((performance + accessibility + seo + bestPractices) / 4);

    void clock;

    return {
      score,
      metrics: {
        performance,
        accessibility,
        seo,
        bestPractices,
      },
    };
  };
}

function createRequestId(requestId?: string): string {
  if (requestId && requestId.trim()) {
    return requestId.trim();
  }

  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `req_${Math.random().toString(36).slice(2, 10)}`;
}

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError());
      return;
    }

    const timeoutId = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = (): void => {
      clearTimeout(timeoutId);
      reject(createAbortError());
    };

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function createAbortError(): Error {
  const error = new Error('The request timed out.');
  error.name = 'AbortError';
  return error;
}
