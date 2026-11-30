'use client';

import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { confirmChat, sendChatDemo, type ChatConfirmRequest, type ChatDemoResponse } from '@/lib/ui/api';
import { plural } from '@/lib/ui/format';
import { chatReadBy } from '@/lib/ui/labels';
import { lotToOpen } from '@/lib/ui/links';
import { appendDelta, ensureSession } from '@/lib/ui/session';
import { SourceTag, Term } from '../Marks';
import { ReviewField } from './ReviewField';
import { Added } from './shared';

// Spirit Line · Chat intake (CHAT-R10): a simulated chat message becomes a pending extraction that
// a person reviews, exactly like the fax path. The sample card arrives as a prop from the server
// page, so this client bundle never imports the parser (it pulls node:crypto).

const FIELD_LABEL: Record<string, string> = {
  eventDate: 'Date',
  atLocation: 'At location',
  refDocType: 'Reference type',
  refDocNumber: 'Reference number',
};
const HEADER_ORDER = ['eventDate', 'atLocation', 'refDocType', 'refDocNumber'];
const LOT_KEYS = [
  ['tlc', 'Lot code (TLC)'],
  ['productName', 'Product'],
  ['quantity', 'Quantity'],
  ['uom', 'Unit'],
] as const;
const LOW_LABEL = 'Low confidence — check this field';

type Role = 'input' | 'output';
type Applied = { added: ReturnType<typeof appendDelta>; warnings: string[]; openTlc?: string };

/** The sent message; slides in with a transition only when motion is allowed (CHAT-R10.9). */
function Bubble({ text }: { text: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      data-testid="chat-bubble"
      className={`ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm border border-accent bg-surface p-3 text-sm motion-safe:transition motion-safe:duration-300 ${shown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
    >
      <span className="mono">{text}</span>
    </div>
  );
}

function errorField(details: unknown): string | undefined {
  if (typeof details !== 'object' || details === null || !('field' in details)) return undefined;
  const f = (details as { field: unknown }).field;
  return typeof f === 'string' ? f : undefined;
}

export function ChatIntake({ sampleBatchCard, lowConfidence }: { sampleBatchCard: string; lowConfidence: number }) {
  const [text, setText] = useState(sampleBatchCard);
  const [sent, setSent] = useState<string[]>([]);
  const [pending, setPending] = useState<ChatDemoResponse | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [cteChoice, setCteChoice] = useState<'transform' | 'initial_pack'>('transform');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [result, setResult] = useState<Applied | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError(null);
    setSent((s) => [...s, message]);
    setText('');
    const r = await sendChatDemo(message);
    setBusy(false);
    if (!r.ok) {
      setPending(null);
      setError({ message: r.error.message, field: errorField(r.error.details) });
      return;
    }
    setPending(r.value);
    setEdits({});
    setResult(null);
    setCteChoice('transform');
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  function discard() {
    setPending(null);
    setEdits({});
    setError(null);
    setResult(null);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    const confirmed = (key: string, f: { value: string; confidence: number } | undefined) => ({ value: edits[key] ?? f?.value ?? '', confidence: f?.confidence ?? 0, edited: key in edits });
    const fields: ChatConfirmRequest['fields'] = {};
    for (const [k, f] of Object.entries(pending.fields)) fields[k] = confirmed(k, f);
    const lots: ChatConfirmRequest['lots'] = (['input', 'output'] as const).flatMap((role) =>
      (role === 'input' ? pending.inputLots : pending.outputLots).map((l, i) => {
        const p = `${role}Lots.${i}`;
        return {
          role,
          tlc: confirmed(`${p}.tlc`, l.tlc),
          ...(l.productName || `${p}.productName` in edits ? { productName: confirmed(`${p}.productName`, l.productName) } : {}),
          quantity: confirmed(`${p}.quantity`, l.quantity),
          uom: confirmed(`${p}.uom`, l.uom),
        };
      }),
    );
    const r = await confirmChat({ jobId: pending.jobId, documentType: 'batch_card', cteChoice, fields, lots, session: ensureSession() });
    setBusy(false);
    if (!r.ok) {
      setError({ message: `The batch was not added: ${r.error.message}`, field: errorField(r.error.details) });
      return;
    }
    setResult({ added: appendDelta({ locations: r.value.locations, lots: r.value.lots, events: r.value.events }), warnings: r.value.warnings, openTlc: lotToOpen(r.value.events) });
  }

  // the confirm route counts input lots first, then outputs: map `lots.<i>.<k>` back to a field key
  function fieldError(key: string): string | undefined {
    if (!error?.field || !pending) return undefined;
    const m = /^lots\.(\d+)\.(\w+)$/.exec(error.field);
    if (m) {
      const i = Number(m[1]);
      const nIn = pending.inputLots.length;
      return key === (i < nIn ? `inputLots.${i}.${m[2]}` : `outputLots.${i - nIn}.${m[2]}`) ? error.message : undefined;
    }
    return error.field === key ? error.message : undefined;
  }

  const locked = !!result?.added.ok;
  const lotGroup = (role: Role) => {
    const lots = role === 'input' ? pending?.inputLots : pending?.outputLots;
    const title = role === 'input' ? 'Input lots' : 'Output lots';
    return (
      <div className="mt-4">
        <h4 className="text-sm font-semibold">{title}</h4>
        {(lots ?? []).length === 0 && <p className="text-sm text-muted">None on this card.</p>}
        <div className="mt-2 space-y-3">
          {(lots ?? []).map((lot, i) => {
            const p = `${role}Lots.${i}`;
            return (
              <fieldset key={p} className="rounded-md border border-hairline p-3">
                <legend className="px-1 text-sm">
                  {role === 'input' ? 'Input' : 'Output'} lot {i + 1}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {LOT_KEYS.map(([k, label]) => {
                    const f = lot[k];
                    const key = `${p}.${k}`;
                    if (!f && k === 'productName') return null;
                    return (
                      <ReviewField
                        key={key}
                        id={`chat-${role}-${i}-${k}`}
                        label={`${title.slice(0, -1)} ${i + 1} · ${label}`}
                        value={edits[key] ?? f?.value ?? ''}
                        confidence={f?.confidence ?? 0}
                        edited={key in edits}
                        low={lowConfidence}
                        disabled={locked}
                        checkLabel={LOW_LABEL}
                        flagIcon
                        error={fieldError(key)}
                        onChange={(v) => setEdits((s) => ({ ...s, [key]: v }))}
                      />
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>
    );
  };

  const headerKeys = pending ? [...HEADER_ORDER.filter((k) => pending.fields[k]), ...Object.keys(pending.fields).filter((k) => !HEADER_ORDER.includes(k))] : [];

  return (
    <section aria-labelledby="chat-title" className="panel mt-6 p-4 md:p-5">
      <h2 id="chat-title" className="panel-title">
        <Term themed="Spirit Line" plain="Chat intake" />
      </h2>
      <p className="mt-1 max-w-[66ch] text-sm text-muted">
        A batch card sent as a chat message. This is a simulated message: nothing is stored on the server, and nothing joins the trace until you confirm it.
      </p>

      <div className="mt-3 max-w-[560px] rounded-md border border-control bg-surface-2 p-3">
        <div role="log" className="flex flex-col gap-2" aria-label="Sent messages">
          {sent.length === 0 && <p className="text-sm text-muted">No messages sent yet.</p>}
          {sent.map((m, i) => (
            <Bubble key={`${i}-${m.length}`} text={m} />
          ))}
        </div>
        <form onSubmit={(e) => void send(e)} className="mt-3 flex flex-col gap-2">
          <label htmlFor="chat-message" className="text-sm font-medium">
            Message
          </label>
          <textarea id="chat-message" className="field mono min-h-32" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} aria-describedby="chat-hint" spellCheck={false} maxLength={2000} />
          <span id="chat-hint" className="text-xs text-muted">
            Press Ctrl or ⌘ + Enter to send.
          </span>
          <button type="submit" className="btn btn-secondary max-w-full flex-wrap self-start text-left" disabled={busy || !text.trim()}>
            <Term themed="Send to Spirit Line" plain="Send chat message" />
          </button>
        </form>
      </div>

      {error && !pending && (
        <p role="alert" className="alert mt-3 p-3 text-sm">
          {error.message}
        </p>
      )}

      {pending && (
        <div className="mt-5 border-t border-hairline pt-4" data-testid="chat-review">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">Review before adding</h3>
            <SourceTag text={pending.label} isNew />
            <span className="text-sm text-muted" data-testid="chat-provider">
              {chatReadBy(pending.provider, pending.channel)}
            </span>
          </div>
          {pending.lowConfidence.length > 0 && (
            <p className="mark-warn mt-1 text-sm">
              <span aria-hidden="true">≈ </span>
              {plural(pending.lowConfidence.length, 'field')} below {lowConfidence} confidence. Check {pending.lowConfidence.length === 1 ? 'it' : 'them'} before confirming.
            </p>
          )}
          {pending.lineName && <p className="mt-2 text-sm">Line: {pending.lineName.value}</p>}

          <label className="mt-3 flex max-w-sm flex-col gap-1 text-sm">
            <span className="text-muted">This batch card records</span>
            <select className="field" value={cteChoice} onChange={(e) => setCteChoice(e.target.value === 'initial_pack' ? 'initial_pack' : 'transform')} disabled={locked}>
              <option value="transform">A transformation</option>
              <option value="initial_pack">An initial pack</option>
            </select>
          </label>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {headerKeys.map((k) => {
              const f = pending.fields[k];
              if (!f) return null;
              return (
                <ReviewField
                  key={k}
                  id={`chat-field-${k}`}
                  label={FIELD_LABEL[k] ?? k}
                  value={edits[k] ?? f.value}
                  confidence={f.confidence}
                  edited={k in edits}
                  low={lowConfidence}
                  disabled={locked}
                  checkLabel={LOW_LABEL}
                  flagIcon
                  error={fieldError(k)}
                  onChange={(v) => setEdits((s) => ({ ...s, [k]: v }))}
                />
              );
            })}
          </div>
          {lotGroup('input')}
          {lotGroup('output')}
          {pending.notes && <p className="mt-3 text-sm text-muted">Note from the extraction: {pending.notes}</p>}

          {error && (
            <p role="alert" className="mt-3 alert p-3 text-sm">
              {error.message}
            </p>
          )}
          {!locked && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>
                Confirm batch and add
              </button>
              <button type="button" className="btn btn-secondary" onClick={discard}>
                Discard this message
              </button>
            </div>
          )}
          {result && (result.added.ok ? <Added added={result.added.added} warnings={result.warnings} openTlc={result.openTlc} /> : <p role="alert" className="mt-3 alert p-3 text-sm">{result.added.message}</p>)}
        </div>
      )}
    </section>
  );
}
