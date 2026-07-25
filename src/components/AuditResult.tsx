import type { ReactElement } from 'react';

import type { AuditResponse } from '../lib/pagePulseService';

interface AuditResultProps {
  result: AuditResponse | null;
  loading: boolean;
}

export function AuditResult({ result, loading }: AuditResultProps): ReactElement {
  if (loading) {
    return (
      <div className="result-card result-card--loading" role="status" aria-live="polite">
        Running audit with timeout, cache, and rate limit checks...
      </div>
    );
  }

  if (!result) {
    return (
      <div className="result-card result-card--empty" aria-live="polite">
        Submit a URL to see a structured audit response.
      </div>
    );
  }

  return (
    <div className={`result-card ${result.ok ? 'result-card--success' : 'result-card--error'}`}>
      <pre>{JSON.stringify(result, null, 2)}</pre>
    </div>
  );
}
