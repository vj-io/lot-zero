import type { CanonicalEvent, SourceFormat } from '@lotzero/core';

// Small shared marks: themed/plain terms, plate labels, status marks and source tags.

/** Themed term beside its plain term (UI-R6.3). Lights On hides the themed half. */
export function Term({ themed, plain }: { themed: string; plain: string }) {
  return (
    <>
      {/* the space sits outside the no-wrap span so a line can break between the two terms */}
      <span className="themed-only">
        <span className="whitespace-nowrap">{themed} ·</span>{' '}
      </span>
      <span className="whitespace-nowrap">{plain}</span>
    </>
  );
}

/** Copperplate plate label, haunted theme only (decorative: hidden from assistive tech). */
export function Plate({ children }: { children: string }) {
  return (
    <p className="plate-label themed-only" aria-hidden="true">
      {children}
    </p>
  );
}

export const DISCLAIMER = 'Demonstration software with synthetic data. Not legal or regulatory advice.';

export function Disclaimer({ className = '' }: { className?: string }) {
  return <p className={`text-sm text-muted ${className}`}>{DISCLAIMER}</p>;
}

/** Affected: colour + icon + word, never colour alone (UI-R2.3). */
export function AffectedMark({ label = 'Affected' }: { label?: string }) {
  return (
    <span className="mark-affected inline-flex items-center gap-1">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
        <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="6" cy="6" r="2" fill="currentColor" />
      </svg>
      {label}
    </span>
  );
}

export function SourceMark() {
  return (
    <span className="mark-source inline-flex items-center gap-1">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
        <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2" />
      </svg>
      Source candidate
    </span>
  );
}

export function UncertainMark({ label = 'inferred' }: { label?: string }) {
  return (
    <span className="mark-uncertain inline-flex items-center gap-1">
      <span aria-hidden="true">≈</span>
      {label}
    </span>
  );
}

export const FORMAT_LABEL: Record<SourceFormat, string> = { x12: 'X12', csv: 'CSV', fax: 'FAX', whatsapp: 'CHAT', manual: 'MANUAL', seed: 'SEED' };

/** "X12 · ASN-HC-20261126-07", "FAX · 0.71", "CSV · row 4" (UI-R2.5). */
export function tagText(e: Pick<CanonicalEvent, 'sourceFormat' | 'kdes' | 'confidence' | 'rawRef'>): string {
  const f = FORMAT_LABEL[e.sourceFormat];
  if (e.sourceFormat === 'fax' || e.sourceFormat === 'whatsapp') return `${f} · ${e.confidence.toFixed(2)}`;
  const row = /#row(\d+)/.exec(e.rawRef ?? '')?.[1];
  if (e.sourceFormat === 'csv' && row) return `${f} · row ${row}`;
  const doc = e.kdes.ref_doc_number;
  return doc ? `${f} · ${doc}` : f;
}

export const LOW_CONFIDENCE = 0.8;

export function SourceTag({ text, uncertain = false, isNew = false }: { text: string; uncertain?: boolean; isNew?: boolean }) {
  return (
    <span className={`tag ${uncertain ? 'tag-uncertain' : ''} ${isNew ? 'tag-new' : ''}`}>
      {uncertain && <span aria-hidden="true">≈</span>}
      {text}
      {uncertain && <span className="sr-only"> (low confidence)</span>}
    </span>
  );
}
