import { useMemo, useState, type ReactElement } from 'react';
import { AuditForm } from './components/AuditForm';
import { AuditResult } from './components/AuditResult';
import { Panel } from './components/Panel';
import { createPagePulseService, type AuditResponse } from './lib/pagePulseService';

const auditService = createPagePulseService({
  cacheWindowMs: 3 * 60 * 1000,
  concurrencyLimit: 2,
  requestTimeoutMs: 2200,
  rateLimit: {
    maxRequests: 4,
    windowMs: 60 * 1000,
  },
  logger: (event) => {
    console.info('page-pulse', event);
  },
});

const featureCards = [
  {
    title: 'Validated requests',
    body: 'Invalid URLs and missing client IDs are rejected before any work starts.',
  },
  {
    title: 'Shared caching',
    body: 'Repeat audits of the same URL return a cached response inside a configurable window.',
  },
  {
    title: 'Bounded concurrency',
    body: 'The audit engine queues excess work instead of letting burst traffic create unbounded load.',
  },
  {
    title: 'Structured telemetry',
    body: 'Each request can be tied back to a request ID, client ID, and response class.',
  },
];

const deliverableCards = [
  'Architecture document with diagram',
  'Technology decision record',
  'Failure mode analysis',
  'Observability and rollback plan',
  'API contract',
];

export default function App(): ReactElement {
  const [url, setUrl] = useState('https://example.com');
  const [clientId, setClientId] = useState('client-001');
  const [result, setResult] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const summary = useMemo(
    () => [
      { label: 'Cache window', value: '3 minutes' },
      { label: 'Timeout', value: '2.2 seconds' },
      { label: 'Concurrency', value: '2 in flight' },
      { label: 'Rate limit', value: '4 requests / minute' },
    ],
    [],
  );

  async function handleSubmit(): Promise<void> {
    setLoading(true);
    try {
      const response = await auditService.audit({
        url,
        clientId,
      });
      setResult(response);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <main className="app">
        <section className="hero panel">
          <p className="panel__eyebrow">Page Pulse</p>
          <div className="hero__copy">
            <h1>Production-shaped URL audits, structured for scale.</h1>
            <p>
              This React workspace models the audit flow, error handling, caching, and
              observability patterns expected from a production service.
            </p>
          </div>

          <div className="summary-grid">
            {summary.map((item) => (
              <div key={item.label} className="summary-grid__item">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid--two">
          <Panel
            eyebrow="Live demo"
            title="Audit a URL"
            description="The demo service validates input, rate-limits by client, and returns structured JSON."
          >
            <AuditForm
              url={url}
              clientId={clientId}
              pending={loading}
              onUrlChange={setUrl}
              onClientIdChange={setClientId}
              onSubmit={handleSubmit}
            />
            <AuditResult result={result} loading={loading} />
          </Panel>

          <Panel
            eyebrow="Why it matters"
            title="What this challenge exercises"
            description="The app ships the service contract and the supporting documents needed to reason about production readiness."
          >
            <div className="card-list">
              {featureCards.map((card) => (
                <article key={card.title} className="mini-card">
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                </article>
              ))}
            </div>
          </Panel>
        </section>

        <Panel
          eyebrow="Deliverables"
          title="Included documentation"
          description="The repo includes the decision-making and operational docs required for the scaling task."
        >
          <div className="deliverable-list">
            {deliverableCards.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </Panel>
      </main>
    </div>
  );
}
