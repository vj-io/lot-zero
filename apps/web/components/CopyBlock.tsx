'use client';

import { useState } from 'react';
import { copyLabel } from '@/lib/ui/format';

/** A command or snippet as selectable text with a Copy button; the result is announced politely. */
export function CopyBlock({ text, label, testId, primary = false }: { text: string; label: string; testId?: string; primary?: boolean }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied.');
    } catch {
      setStatus('Copy failed: select the text and copy it by hand.');
    }
  }
  return (
    <figure className="mt-3" data-testid={testId}>
      <figcaption className="text-sm text-muted">
        {label}
      </figcaption>
      <pre className="mono mt-1 whitespace-pre-wrap break-all rounded-md border border-control bg-surface p-3 text-sm text-text">
        <code>{text}</code>
      </pre>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" className={`btn ${primary ? 'btn-primary' : 'btn-secondary'}`} aria-label={copyLabel(label)} onClick={() => void copy()}>
          Copy
        </button>
        <span className="text-sm text-muted" role="status" aria-live="polite">
          {status}
        </span>
      </div>
    </figure>
  );
}
