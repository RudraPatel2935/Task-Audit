import type { ReactElement } from 'react';

interface AuditFormProps {
  url: string;
  clientId: string;
  pending: boolean;
  onUrlChange: (value: string) => void;
  onClientIdChange: (value: string) => void;
  onSubmit: () => void;
}

export function AuditForm({
  url,
  clientId,
  pending,
  onUrlChange,
  onClientIdChange,
  onSubmit,
}: AuditFormProps): ReactElement {
  return (
    <form
      className="audit-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label>
        <span>URL</span>
        <input
          value={url}
          onChange={(event) => onUrlChange(event.target.value)}
          type="url"
          placeholder="https://example.com"
          autoComplete="off"
          inputMode="url"
          aria-label="URL"
        />
      </label>

      <label>
        <span>Client ID</span>
        <input
          value={clientId}
          onChange={(event) => onClientIdChange(event.target.value)}
          placeholder="client-001"
          autoComplete="off"
          aria-label="Client ID"
        />
      </label>

      <button type="submit" disabled={pending}>
        {pending ? 'Auditing...' : 'Run audit'}
      </button>
    </form>
  );
}
