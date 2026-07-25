import type { ReactElement } from 'react';
import type { ReactNode } from 'react';

interface PanelProps {
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
}

export function Panel({ eyebrow, title, description, children }: PanelProps): ReactElement {
  return (
    <section className="panel">
      {eyebrow ? <p className="panel__eyebrow">{eyebrow}</p> : null}
      <div className="panel__header">
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
