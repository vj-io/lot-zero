import type { ReactNode } from 'react';
import type { CanonicalEvent, EdgeProvenance, MapEdge, SourceFormat } from '@lotzero/core';
import { GLOSSARY, type GlossaryKey } from '@/lib/ui/glossary';

// Small shared marks: themed/plain terms, plate labels, status marks and source tags.

/**
 * Plain term first, the themed term after it as a quiet subtitle (VR-R7). Lights On hides the themed half.
 * `wrap` lets a long plain term (a section heading) break across lines at narrow widths.
 */
export function Term({ themed, plain, wrap = false }: { themed: string; plain: string; wrap?: boolean }) {
  return (
    <>
      <span className={wrap ? undefined : 'whitespace-nowrap'}>{plain}</span>
      {/* the space sits outside the no-wrap span so a line can break between the two terms */}
      <span className="themed-only themed-sub">
        {' '}
        <span className="whitespace-nowrap">· {themed}</span>
      </span>
    </>
  );
}

/** Retired decoration kept for compatibility: no page renders a plate label any more (VR-R5.2). */
export function Plate({ children }: { children: string }) {
  return (
    <p className="plate-label themed-only" aria-hidden="true">
      {children}
    </p>
  );
}

/** A term with its plain-language explanation as a tooltip (BFD-R6 / UI-R3). */
export function Abbr({ term, children }: { term: GlossaryKey; children?: ReactNode }) {
  return <abbr title={GLOSSARY[term]}>{children ?? term}</abbr>;
}

export const DISCLAIMER = 'Demonstration software with synthetic data. Not legal or regulatory advice.';

export function Disclaimer({ className = '' }: { className?: string }) {
  return <p className={`text-sm text-muted ${className}`}>{DISCLAIMER}</p>;
}

/** Affected: colour + icon + word, never colour alone (UI-R2.3). */
export function AffectedMark({ label = 'Affected' }: { label?: string }) {
  return (
    <span className="mark-affected inline-flex items-center gap-1.5">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 12 12" className="shrink-0">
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

/** Source chip for one event behind an edge: "X12 · ASN-…", "FAX · 0.86", "CSV · BOL-…". */
export function provenanceText(p: EdgeProvenance): string {
  const f = FORMAT_LABEL[p.sourceFormat];
  if (p.sourceFormat === 'fax' || p.sourceFormat === 'whatsapp') return `${f} · ${p.confidence.toFixed(2)}`;
  const row = /#row(\d+)/.exec(p.rawRef ?? '')?.[1];
  const ref = p.refDocNumber ?? (row ? `row ${row}` : undefined);
  return ref ? `${f} · ${ref}` : f;
}

export const LOW_CONFIDENCE = 0.8;

export interface EdgeTag {
  text: string;
  uncertain: boolean;
}

/**
 * Source chips for one or more network edges: their provenance events (UI-R2.5), any session tags,
 * then a bare format chip for each format no event chip covers. `uncertain` marks the route when
 * a traced lot on it rests on a record below the confidence threshold.
 */
export function edgeChips(edges: MapEdge[], extra: EdgeTag[] = [], limit = 6): { chips: EdgeTag[]; more: number; uncertain: boolean } {
  const all: EdgeTag[] = [];
  const seen = new Set<string>();
  const push = (t: EdgeTag) => {
    if (seen.has(t.text)) return;
    seen.add(t.text);
    all.push(t);
  };
  for (const e of edges) for (const p of e.provenance ?? []) push({ text: provenanceText(p), uncertain: p.confidence < LOW_CONFIDENCE });
  extra.forEach(push);
  const covered = new Set(all.map((t) => t.text.split(' · ')[0]));
  for (const f of new Set(edges.flatMap((e) => e.sourceFormats))) if (!covered.has(FORMAT_LABEL[f])) push({ text: FORMAT_LABEL[f], uncertain: false });
  const uncertain = extra.some((t) => t.uncertain) || edges.some((e) => (e.provenance ?? []).some((p) => p.confidence < LOW_CONFIDENCE && e.affectedTlcs.includes(p.tlc)));
  return { chips: all.slice(0, limit), more: Math.max(0, all.length - limit), uncertain };
}

export function SourceTag({ text, uncertain = false, isNew = false }: { text: string; uncertain?: boolean; isNew?: boolean }) {
  return (
    <span className={`tag ${uncertain ? 'tag-uncertain' : ''} ${isNew ? 'tag-new' : ''}`}>
      {uncertain && <span aria-hidden="true">≈</span>}
      {text}
      {uncertain && <span className="sr-only"> (low confidence)</span>}
    </span>
  );
}
