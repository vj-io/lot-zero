'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { CanonicalEvent } from '@lotzero/core';
import { confirmCsv, confirmFax, extractFax, getTrace, ingestX12, previewCsv, type CsvPreviewResponse } from '@/lib/ui/api';
import { formatDay, formatInt, plural } from '@/lib/ui/format';
import { useApi } from '@/lib/ui/hooks';
import { DEMO_EXTRACTION_LABEL, providerLabel } from '@/lib/ui/labels';
import { lotToOpen } from '@/lib/ui/links';
import { refMatchWarning } from '@/lib/ui/refcheck';
import { appendDelta, ensureSession, getSession, hasRows, useSession } from '@/lib/ui/session';
import { Abbr, Plate, SourceTag, Term, UncertainMark } from '../Marks';
import { Ack997Draft } from './Ack997Draft';
import { ChatIntake } from './ChatIntake';
import { ReviewField } from './ReviewField';
import { Added, ErrorBox } from './shared';

// Séance Intake (F1–F3, FAX-4, FAX-8): one drop zone and three samples; each file becomes a review
// card. Nothing joins the browser session until the user confirms it.

const MAX_BYTES = 5 * 1024 * 1024;

type Kind = 'x12' | 'csv' | 'fax';
interface Job {
  id: string;
  kind: Kind;
  file: Blob;
  fileName: string;
  previewUrl?: string;
}

const SAMPLES: { kind: Kind; path: string; label: string; fileName: string }[] = [
  { kind: 'x12', path: '/samples/asn_856_synthetic.edi', label: 'X12 856 advance ship notice', fileName: 'asn_856_synthetic.edi' },
  { kind: 'fax', path: '/samples/fax_coa_synthetic.png', label: 'Faxed cooling record', fileName: 'fax_coa_synthetic.png' },
  { kind: 'csv', path: '/samples/receiving_log_synthetic.csv', label: 'CSV store receiving log', fileName: 'receiving_log_synthetic.csv' },
];

async function detectKind(file: File): Promise<Kind> {
  const name = file.name.toLowerCase();
  if (/\.(png|jpe?g|pdf|tiff?)$/.test(name) || file.type.startsWith('image/') || file.type === 'application/pdf') return 'fax';
  const head = (await file.slice(0, 256).text()).trimStart();
  return head.startsWith('ISA') ? 'x12' : 'csv';
}

const CSV_LABEL: Record<string, string> = {
  tlc: 'Lot code (TLC)',
  productName: 'Product',
  quantity: 'Quantity',
  uom: 'Unit',
  eventDate: 'Date',
  eventTime: 'Time',
  location: 'Location (where it happened)',
  fromLocation: 'From',
  toLocation: 'To',
  refDocType: 'Reference type',
  refDocNumber: 'Reference number',
};
const FAX_LABEL: Record<string, string> = {
  tlc: 'Lot code (TLC)',
  productName: 'Product',
  quantity: 'Quantity',
  uom: 'Unit',
  eventDate: 'Event date',
  harvestDate: 'Harvest date',
  coolingDate: 'Cooling date',
  shipDate: 'Ship date',
  fieldName: 'Field',
  fromLocation: 'From',
  toLocation: 'To',
  atLocation: 'At location',
  refDocType: 'Reference type',
  refDocNumber: 'Reference number',
};
const DOC_LABEL: Record<string, string> = { coa: 'Certificate of analysis', cooling_record: 'Cooling record', bol: 'Bill of lading', packing_slip: 'Packing slip', batch_card: 'Batch card', unknown: 'Unknown document' };

function eventSummary(e: CanonicalEvent): string {
  return `${e.cteType.replace('_', ' ')} · ${formatDay(e.eventTime)}`;
}

function CardShell({ job, title, children, onDiscard }: { job: Job; title: string; children: ReactNode; onDiscard: () => void }) {
  return (
    <section aria-label={`${title}: ${job.fileName}`} className="panel p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="panel-title">{title}</h2>
          <p className="mono text-xs text-muted">{job.fileName}</p>
        </div>
        <button type="button" className="btn btn-quiet text-sm" onClick={onDiscard}>
          Discard
        </button>
      </div>
      {children}
    </section>
  );
}

// ---------- X12 ----------

function X12Card({ job, onDiscard }: { job: Job; onDiscard: () => void }) {
  const res = useApi(job.id, () => ingestX12(job.file, job.fileName, ensureSession()));
  const [added, setAdded] = useState<ReturnType<typeof appendDelta> | null>(null);
  return (
    <CardShell job={job} title="X12 file" onDiscard={onDiscard}>
      {res.status === 'loading' && <p className="mt-3 text-sm text-muted">Parsing segments…</p>}
      {res.status === 'error' && (
        <>
          <ErrorBox message={`The X12 file could not be read: ${res.error.message}`} onDiscard={onDiscard} />
          {res.error.ack997 && <Ack997Draft ack={res.error.ack997} />}
        </>
      )}
      {res.status === 'ok' && (
        <div className="mt-3 text-sm">
          <p>
            {res.data.kind === '856' ? '856 advance ship notice' : '850 purchase order'} · {plural(res.data.events.length, 'event')} · {plural(res.data.lots.length, 'new lot')} ·{' '}
            {plural(res.data.locations.length, 'new location')}
          </p>
          {res.data.duplicate && <p className="mt-1 text-muted">These shipments are already in the records. Adding the file again changes nothing.</p>}
          {res.data.kind === '850' && <p className="mt-1 text-muted">A purchase order records no shipment, so it adds no events. It is kept as a reference document only.</p>}
          {res.data.events.length > 0 && (
            <ul className="mt-2 space-y-1">
              {res.data.events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 border-t border-hairline pt-1">
                  <span>{eventSummary(e)}</span>
                  <span className="mono text-xs">{e.lots.map((l) => `${l.tlc} ${formatInt(l.quantity)} ${l.uom}`).join(' · ')}</span>
                  <SourceTag text={`X12 · ${e.kdes.ref_doc_number ?? 'no reference'}`} />
                </li>
              ))}
            </ul>
          )}
          {res.data.warnings.length > 0 && (
            <>
              <h3 className="mt-3 font-semibold">Warnings</h3>
              <ul className="mt-1 list-disc pl-5 text-muted">
                {res.data.warnings.map((w, i) => (
                  <li key={i}>{typeof w === 'string' ? w : `${w.message}${w.segmentIndex !== undefined ? ` (segment ${w.segmentIndex})` : ''}`}</li>
                ))}
              </ul>
            </>
          )}
          {!added && res.data.events.length > 0 && (
            <button type="button" className="btn btn-primary mt-3" onClick={() => setAdded(appendDelta(res.data))}>
              Add {plural(res.data.events.length, 'event')} to the trace
            </button>
          )}
          {added && (added.ok ? <Added added={added.added} openTlc={lotToOpen(res.data.events)} /> : <ErrorBox message={added.message} onDiscard={onDiscard} />)}
          {res.data.ack997 && <Ack997Draft ack={res.data.ack997} />}
        </div>
      )}
    </CardShell>
  );
}

// ---------- CSV ----------

function CsvCard({ job, fields, required, onDiscard }: { job: Job; fields: string[]; required: Record<'receive' | 'ship', string[]>; onDiscard: () => void }) {
  const [cte, setCte] = useState<'receive' | 'ship'>('receive');
  const [userMapping, setUserMapping] = useState<Record<string, string> | null>(null);
  const [result, setResult] = useState<{ added: ReturnType<typeof appendDelta>; rowErrors: { row: number; message: string }[]; openTlc?: string } | { error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = `${job.id}:${cte}:${JSON.stringify(userMapping)}`;
  const preview = useApi(key, async () =>
    previewCsv({ csv: await job.file.text(), fileName: job.fileName, cte, session: ensureSession(), ...(userMapping ? { mapping: userMapping } : {}) }),
  );
  const data: CsvPreviewResponse | null = preview.status === 'ok' ? preview.data : preview.status === 'loading' ? (preview.last ?? null) : null;
  const mapping = userMapping ?? data?.mapping ?? data?.proposedMapping ?? {};
  const fieldOf = (header: string) => Object.entries(mapping).find(([, h]) => h === header)?.[0] ?? '';

  function setHeader(header: string, field: string) {
    const next: Record<string, string> = {};
    for (const [f, h] of Object.entries(mapping)) if (h !== header && f !== field) next[f] = h;
    if (field) next[field] = header;
    setUserMapping(next);
  }

  async function confirm() {
    setBusy(true);
    const r = await confirmCsv({ csv: await job.file.text(), fileName: job.fileName, cte, mapping, session: ensureSession() });
    setBusy(false);
    if (!r.ok) setResult({ error: r.error.message });
    else setResult({ added: appendDelta({ locations: r.value.locations, lots: r.value.lots, events: r.value.events }), rowErrors: r.value.rowErrors, openTlc: lotToOpen(r.value.events) });
  }

  const missing = data?.missingRequired ?? [];
  return (
    <CardShell job={job} title="CSV file" onDiscard={onDiscard}>
      <div className="mt-3 flex flex-wrap items-end gap-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-muted">The rows record</span>
          <select className="field w-auto" value={cte} onChange={(e) => setCte(e.target.value === 'ship' ? 'ship' : 'receive')} disabled={!!result}>
            <option value="receive">Receipts (receive)</option>
            <option value="ship">Shipments (ship)</option>
          </select>
        </label>
        {data && <p className="text-muted">{plural(data.rowCount, 'data row')}</p>}
      </div>
      {preview.status === 'loading' && !data && <p className="mt-3 text-sm text-muted">Reading the columns…</p>}
      {preview.status === 'error' && <ErrorBox message={`The CSV could not be read: ${preview.error.message}`} onDiscard={onDiscard} />}
      {data && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Column mapping</h3>
          <p className="text-sm text-muted">Each column of the file maps to one field. Required fields: {required[cte].map((f) => CSV_LABEL[f] ?? f).join(', ')}.</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Column in the file
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Field
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.headers.map((h, i) => (
                  <tr key={h} className="border-t border-hairline">
                    <th scope="row" className="mono px-3 py-1 text-left font-normal">
                      <label htmlFor={`${job.id}-col-${i}`}>{h}</label>
                    </th>
                    <td className="px-3 py-1">
                      <select id={`${job.id}-col-${i}`} className="field" value={fieldOf(h)} onChange={(e) => setHeader(h, e.target.value)} disabled={!!result}>
                        <option value="">Ignore this column</option>
                        {fields.map((f) => (
                          <option key={f} value={f}>
                            {CSV_LABEL[f] ?? f}
                            {required[cte].includes(f) ? ' (required)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {missing.length > 0 && (
            <p role="alert" className="mark-warn mt-2 text-sm">
              <span aria-hidden="true">⚠ </span>Map these required fields before confirming: {missing.map((f) => CSV_LABEL[f] ?? f).join(', ')}.
            </p>
          )}

          <h3 className="mt-4 text-sm font-semibold">Preview of the first rows</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {data.preview.map((r) =>
              'event' in r ? (
                <li key={r.row} className="flex flex-wrap items-center gap-2 border-t border-hairline pt-1">
                  <span className="mono text-xs text-muted">row {r.row}</span>
                  <span>{eventSummary(r.event)}</span>
                  <span className="mono text-xs">{r.event.lots.map((l) => `${l.tlc} ${formatInt(l.quantity)} ${l.uom}`).join(' · ')}</span>
                  {r.orphanLots.length > 0 && <UncertainMark label={`new lot, no earlier record: ${r.orphanLots.join(', ')}`} />}
                </li>
              ) : (
                <li key={r.row} className="flex flex-wrap items-center gap-2 border-t border-hairline pt-1">
                  <span className="mono text-xs text-muted">row {r.row}</span>
                  <span className="mark-warn">✕ Row error:</span>
                  <span>{r.error.message}</span>
                </li>
              ),
            )}
          </ul>
          {!result && (
            <button type="button" className="btn btn-primary mt-3" disabled={missing.length > 0 || busy || preview.status === 'loading'} onClick={() => void confirm()}>
              Confirm mapping and add {plural(data.rowCount, 'row')}
            </button>
          )}
        </>
      )}
      {result &&
        ('error' in result ? (
          <ErrorBox message={`The rows were not added: ${result.error}`} onDiscard={onDiscard} />
        ) : result.added.ok ? (
          <Added added={result.added.added} warnings={result.rowErrors.map((e) => `Row ${e.row}: ${e.message}`)} openTlc={result.openTlc} />
        ) : (
          <ErrorBox message={result.added.message} onDiscard={onDiscard} />
        ))}
    </CardShell>
  );
}

// ---------- fax ----------

function FaxCard({ job, order, low, onDiscard }: { job: Job; order: string[]; low: number; onDiscard: () => void }) {
  const ex = useApi(job.id, () => extractFax(job.file, job.fileName));
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [cteChoice, setCteChoice] = useState<'transform' | 'initial_pack'>('transform');
  const [result, setResult] = useState<{ added: ReturnType<typeof appendDelta>; warnings: string[]; openTlc?: string; notice?: string | null } | { error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const data = ex.status === 'ok' ? ex.data : null;
  const keys = data ? order.filter((k) => data.fields[k]) : [];

  async function confirm() {
    if (!data) return;
    setBusy(true);
    const fields: Record<string, { value: string; confidence: number; edited: boolean }> = {};
    for (const k of keys) {
      const f = data.fields[k];
      if (!f) continue;
      // a field the person typed into counts as edited (confidence 1.0, FAX-R2.1), even if the text ends up the same
      fields[k] = { value: edits[k] ?? f.value, confidence: f.confidence, edited: k in edits };
    }
    const r = await confirmFax({ jobId: data.jobId, documentType: data.documentType, ...(data.documentType === 'batch_card' ? { cteChoice } : {}), fields, session: ensureSession() });
    setBusy(false);
    if (!r.ok) setResult({ error: r.error.message });
    else {
      const added = appendDelta({ locations: r.value.locations, lots: r.value.lots, events: r.value.events });
      const openTlc = lotToOpen(r.value.events);
      setResult({ added, warnings: r.value.warnings, openTlc });
      // BFD-R3: does any other record on the lot's routes carry this reference number? (a misread BOL matches none)
      const reference = fields.refDocNumber?.value;
      if (added.ok && openTlc && reference) {
        const t = await getTrace(openTlc, getSession());
        if (t.ok) {
          const notice = refMatchWarning({ reference, lot: openTlc, trace: t.value, ownEventIds: r.value.events.map((e) => e.id) });
          setResult((cur) => (cur && 'added' in cur ? { ...cur, notice } : cur));
        }
      }
    }
  }

  return (
    <CardShell job={job} title="Fax or scan" onDiscard={onDiscard}>
      {ex.status === 'loading' && <p className="mt-3 text-sm text-muted">Reading the document…</p>}
      {ex.status === 'error' && <ErrorBox message={ex.error.message} onDiscard={onDiscard} />}
      {data && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <figure className="m-0 lg:sticky lg:top-4 lg:self-start">
            {job.previewUrl && /^image\//.test(data.mediaType ?? 'image/') ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local object URL of the user's own file; next/image cannot load blob: URLs
              <img src={job.previewUrl} alt={`The uploaded document ${job.fileName}`} className="w-full rounded-md border border-hairline" />
            ) : (
              <p className="rounded-md border border-hairline p-4 text-sm text-muted">No preview for this file type. The extracted fields are on the right.</p>
            )}
            {job.previewUrl && /^image\//.test(data.mediaType ?? 'image/') && (
              <a href={job.previewUrl} target="_blank" rel="noopener noreferrer" className="link mt-2 inline-flex min-h-11 items-center text-sm">
                Open the fax image full size
              </a>
            )}
            <figcaption className="mt-1 text-sm">
              {/* the demo label is a whole sentence; a real provider is named after "Read by:" */}
              {providerLabel(data.providerLabel ?? data.provider) !== DEMO_EXTRACTION_LABEL && <span className="text-muted">Read by: </span>}
              <span data-testid="fax-provider">{providerLabel(data.providerLabel ?? data.provider)}</span>
            </figcaption>
          </figure>
          <div>
            <p className="text-sm">
              <span className="text-muted">Document type: </span>
              {DOC_LABEL[data.documentType] ?? data.documentType}
            </p>
            {data.lowConfidence.length > 0 && (
              <p className="mark-warn mt-1 text-sm">
                <span aria-hidden="true">≈ </span>
              {plural(data.lowConfidence.length, 'field')} below {low} confidence. Check {data.lowConfidence.length === 1 ? 'it' : 'them'} against the image before confirming.
              </p>
            )}
            {data.documentType === 'batch_card' && (
              <label className="mt-3 flex flex-col gap-1 text-sm">
                <span className="text-muted">This batch card records</span>
                <select className="field" value={cteChoice} onChange={(e) => setCteChoice(e.target.value === 'initial_pack' ? 'initial_pack' : 'transform')} disabled={!!result}>
                  <option value="transform">A transformation</option>
                  <option value="initial_pack">An initial pack</option>
                </select>
              </label>
            )}
            <div className="mt-3 space-y-3">
              {keys.map((k) => {
                const f = data.fields[k];
                if (!f) return null;
                return (
                  <ReviewField
                    key={k}
                    id={`${job.id}-${k}`}
                    label={FAX_LABEL[k] ?? k}
                    value={edits[k] ?? f.value}
                    confidence={f.confidence}
                    edited={k in edits}
                    low={low}
                    disabled={!!result}
                    hint={
                      k === 'refDocNumber' ? (
                        <>
                          O and 0 are easy to misread — compare with the <Abbr term="BOL">BOL</Abbr> on the fax
                        </>
                      ) : undefined
                    }
                    onChange={(v) => setEdits((e) => ({ ...e, [k]: v }))}
                  />
                );
              })}
            </div>
            {data.notes && <p className="mt-3 text-sm text-muted">Note from the extraction: {data.notes}</p>}
            {!result && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>
                  Confirm fields and add
                </button>
                <button type="button" className="btn btn-secondary" onClick={onDiscard}>
                  Discard this extraction
                </button>
              </div>
            )}
            {result &&
              ('error' in result ? (
                <ErrorBox message={`The fields were not added: ${result.error}`} onDiscard={onDiscard} />
              ) : result.added.ok ? (
                <Added added={result.added.added} warnings={result.warnings} openTlc={result.openTlc} notice={result.notice} />
              ) : (
                <ErrorBox message={result.added.message} onDiscard={onDiscard} />
              ))}
          </div>
        </div>
      )}
    </CardShell>
  );
}

// ---------- page ----------

export function Intake({
  csvFields,
  requiredFields,
  faxFields,
  lowConfidence,
  sampleBatchCard,
}: {
  csvFields: string[];
  requiredFields: Record<'receive' | 'ship', string[]>;
  faxFields: string[];
  lowConfidence: number;
  sampleBatchCard: string;
}) {
  const session = useSession();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  function addJob(kind: Kind, file: Blob, fileName: string, previewUrl?: string) {
    setNote(null);
    setJobs((js) => [{ id: `j${Date.now().toString(36)}${js.length}`, kind, file, fileName, previewUrl }, ...js]);
  }

  async function onFile(file: File) {
    if (file.size > MAX_BYTES) {
      setNote(`${file.name} is over 5 MB. Files over 5 MB are not accepted.`);
      return;
    }
    if (file.size === 0) {
      setNote(`${file.name} is empty.`);
      return;
    }
    const kind = await detectKind(file);
    addJob(kind, file, file.name, kind === 'fax' && file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined);
  }

  async function trySample(s: (typeof SAMPLES)[number]) {
    try {
      const res = await fetch(s.path);
      if (!res.ok) throw new Error(String(res.status));
      addJob(s.kind, await res.blob(), s.fileName, s.kind === 'fax' ? s.path : undefined);
    } catch {
      setNote(`The sample ${s.fileName} could not be loaded. Retry, or upload your own file.`);
    }
  }

  function discard(id: string) {
    setJobs((js) => {
      const j = js.find((x) => x.id === id);
      if (j?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(j.previewUrl);
      return js.filter((x) => x.id !== id);
    });
  }


  return (
    <main id="main" className="mx-auto max-w-[1100px] px-4 pb-16 pt-6 md:px-6">
      <Plate>Plate III · The Séance Intake</Plate>
      <h1 className="display mt-1 text-3xl font-semibold md:text-4xl">
        <Term themed="Séance Intake" plain="Upload records" />
      </h1>
      <p className="mt-2 max-w-[66ch] text-muted">
        Add an <Abbr term="X12">X12</Abbr> <Abbr term="856">856</Abbr> advance ship notice, a CSV receiving log, a faxed certificate or a chat message with a photo. You review every file before it joins the trace. Confirmed records stay in this browser for 24 hours.
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <section aria-labelledby="add-title" className="panel p-4 md:col-span-2 md:p-5">
          <h2 id="add-title" className="panel-title">
            Add a file
          </h2>
          {/* a transparent native file input covers the zone, so dropping a file onto it works without script */}
          <div
            className={`relative mt-3 flex min-h-36 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed p-6 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${over ? 'border-accent bg-surface-2' : 'border-control'}`}
          >
            <input
              id="intake-file"
              type="file"
              aria-label="Choose a file to upload"
              aria-describedby="intake-file-hint"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              accept=".edi,.x12,.txt,.csv,.png,.jpg,.jpeg,.pdf,.tif,.tiff,text/csv,image/png,image/jpeg,application/pdf"
              onDragEnter={() => setOver(true)}
              onDragLeave={() => setOver(false)}
              onDrop={() => setOver(false)}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
                e.target.value = '';
              }}
            />
            <span aria-hidden="true" className="pointer-events-none font-semibold">
              Drop a file here or <span className="link">choose a file</span>
            </span>
            <span id="intake-file-hint" className="pointer-events-none text-sm text-muted">
              X12 856 or 850 · CSV · fax or scan as PNG, JPEG or PDF · up to 5 MB
            </span>
          </div>
          <h3 className="mt-4 text-sm font-semibold">Or try a sample</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button key={s.path} type="button" className="btn btn-secondary text-sm" onClick={() => void trySample(s)}>
                {s.label}
              </button>
            ))}
          </div>
          {note && (
            <p role="alert" className="alert mt-3 p-3 text-sm">
              {note}
            </p>
          )}
        </section>
        <aside aria-labelledby="session-title" className="panel p-4 text-sm md:p-5">
          <h2 id="session-title" className="panel-title">
            This browser&apos;s records
          </h2>
          {hasRows(session) ? (
            <>
              <p className="mt-2">
                {plural(session.events.length, 'event')}, {plural(session.lots.length, 'lot')} and {plural(session.locations.length, 'location')} from your files, merged over the seed records on every trace.
              </p>
              <Link href="/seance" className="btn btn-primary mt-3 w-full">
                See it on the map
              </Link>
            </>
          ) : (
            <p className="mt-2 text-muted">Nothing added yet. The workspace shows the seed records only.</p>
          )}
        </aside>
      </div>

      {jobs.length > 0 && (
        <div className="mt-6 flex flex-col gap-6">
          {jobs.map((j) =>
            j.kind === 'x12' ? (
              <X12Card key={j.id} job={j} onDiscard={() => discard(j.id)} />
            ) : j.kind === 'csv' ? (
              <CsvCard key={j.id} job={j} fields={csvFields} required={requiredFields} onDiscard={() => discard(j.id)} />
            ) : (
              <FaxCard key={j.id} job={j} order={faxFields} low={lowConfidence} onDiscard={() => discard(j.id)} />
            ),
          )}
        </div>
      )}

      <ChatIntake sampleBatchCard={sampleBatchCard} lowConfidence={lowConfidence} />
    </main>
  );
}
