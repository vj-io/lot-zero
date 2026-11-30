'use client';

import { useEffect, useState } from 'react';
import { exportFile, type ExportFile, type ExportKind } from '@/lib/ui/api';
import { elapsedMs, formatDuration, formatRemaining, freezeClock, resetClock, startClock, useClock } from '@/lib/ui/clock';
import { formatBytes, formatInt } from '@/lib/ui/format';
import { getSession } from '@/lib/ui/session';
import { Disclaimer, Term } from '../Marks';

// Doom Clock + Exorcise (UI-R4, UI-7, FXT-R9): the six exports run in parallel; counts and generation
// times come from the X- headers; the clock freezes when all six have arrived. Downloads are
// links the user clicks, never automatic.

const KINDS: { kind: ExportKind; title: string; unit: string }[] = [
  { kind: 'csv', title: 'FDA sortable spreadsheet · CSV', unit: 'row' },
  { kind: 'xlsx', title: 'FDA sortable spreadsheet · XLSX', unit: 'row' },
  { kind: 'fda-template', title: 'FDA template · one tab per CTE (XLSX)', unit: 'row' },
  { kind: 'epcis', title: 'EPCIS 2.0 · JSON-LD', unit: 'event' },
];

// The hold lists card is one card backed by two files (RA-R7).
const HOLD_KINDS: ExportKind[] = ['holds-csv', 'holds-html'];
const HOLD_TITLE = 'Hold lists · per store (CSV + printable)';
const ALL_KINDS: ExportKind[] = [...KINDS.map((k) => k.kind), ...HOLD_KINDS];
const FAILURE_TITLE: Partial<Record<ExportKind, string>> = { 'holds-csv': `${HOLD_TITLE} (CSV)`, 'holds-html': `${HOLD_TITLE} (printable)` };

/** Distinct link names, so the two XLSX downloads are told apart by screen readers too. */
const DOWNLOAD_LABEL: Record<ExportKind, string> = { csv: 'CSV', xlsx: 'XLSX', 'fda-template': 'FDA template XLSX', epcis: 'JSON-LD', 'holds-csv': 'hold lists CSV', 'holds-html': 'printable hold lists' };

type Run =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'done'; files: { file: ExportFile; url: string }[] }
  | { status: 'error'; failures: string[] };

export function ExorcisePanel({ tlc, ready }: { tlc: string; ready: boolean }) {
  const clock = useClock();
  const [run, setRun] = useState<Run>({ status: 'idle' });

  useEffect(() => {
    if (run.status !== 'done') return;
    return () => run.files.forEach((f) => URL.revokeObjectURL(f.url));
  }, [run]);

  async function exorcise() {
    setRun({ status: 'busy' });
    const session = getSession();
    const results = await Promise.all(ALL_KINDS.map((kind) => exportFile(kind, tlc, session)));
    const failures = results.flatMap((r, i) => (r.ok ? [] : [`${FAILURE_TITLE[ALL_KINDS[i] as ExportKind] ?? KINDS.find((k) => k.kind === ALL_KINDS[i])?.title ?? ''}: ${r.error.message}`]));
    const files = results.flatMap((r) => (r.ok ? [r.value] : []));
    if (failures.length) {
      setRun({ status: 'error', failures });
      return;
    }
    const reported = files.map((f) => f.generationMs).filter((n): n is number => n !== undefined);
    freezeClock(reported.length ? Math.max(...reported) : undefined);
    setRun({ status: 'done', files: files.map((file) => ({ file, url: URL.createObjectURL(file.blob) })) });
  }

  function newRequest() {
    resetClock();
    startClock();
    setRun({ status: 'idle' });
  }

  const frozen = clock.phase === 'frozen';
  return (
    <section aria-labelledby="clock-title" className="panel p-4 md:p-5">
      <h2 id="clock-title" className="text-sm font-medium text-muted">
        <Term themed="Doom Clock" plain="FDA 24-hour deadline" />
      </h2>
      <p className="clock mt-2 text-[2.75rem] md:text-[3.25rem]" data-phase={clock.phase} role="timer" aria-label={`Time left on the 24-hour FDA request: ${formatRemaining(clock)}`}>
        {formatRemaining(clock)}
      </p>
      <div className="mt-2 min-h-12 text-sm" aria-live="polite">
        {clock.phase === 'idle' && <p className="text-muted">The countdown starts when the FDA request arrives.</p>}
        {clock.phase === 'running' && (
          <p className="text-muted">
            FDA request received. Records for <span className="mono text-text">{tlc}</span> are due before this reaches zero.
          </p>
        )}
        {frozen && (
          <>
            <p className="text-base">
              <Term themed="Exorcised" plain="Exported" /> in <span className="mono font-semibold">{formatDuration(elapsedMs(clock))}</span>
            </p>
            <p className="text-muted">
              {clock.serverMs !== undefined ? (
                <>
                  Measured in this browser from request to the last file. Server generation: <span className="mono">{formatDuration(clock.serverMs)}</span> for the slowest file.
                </>
              ) : (
                'Measured in this browser from request to the last file. The server did not report its generation time.'
              )}
            </p>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {!frozen && (
          <button type="button" className="btn btn-primary w-full text-base" onClick={() => void exorcise()} disabled={!ready || run.status === 'busy'}>
            <Term themed="Exorcise" plain="Generate FDA export" />
          </button>
        )}
        {run.status === 'busy' && <p className="text-sm text-muted">Generating the CSV, XLSX, FDA template, EPCIS and hold list files…</p>}
        {!ready && run.status === 'idle' && <p className="text-sm text-muted">Available once the trace has loaded.</p>}
        {run.status === 'error' && (
          <div role="alert" className="alert p-3 text-sm">
            <p className="font-semibold">The export did not finish.</p>
            <ul className="mt-1 list-disc pl-5">
              {run.failures.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <button type="button" className="btn btn-secondary mt-2" onClick={() => void exorcise()}>
              Try the export again
            </button>
          </div>
        )}
        {run.status === 'done' && (
          <ul className="flex flex-col gap-2" aria-label="Export files">
            {run.files.filter(({ file }) => !HOLD_KINDS.includes(file.kind)).map(({ file, url }, idx) => {
              const k = KINDS.find((x) => x.kind === file.kind);
              return (
                <li key={file.kind} className="rounded-md border border-hairline bg-surface-2 p-3">
                  <p className="font-semibold">{k?.title}</p>
                  <p className="mono mt-0.5 text-xs text-muted">
                    {file.count !== undefined ? `${formatInt(file.count)} ${file.count === 1 ? k?.unit : `${k?.unit}s`}` : 'count not reported'}
                    {' · '}
                    {file.generationMs !== undefined ? `generated in ${formatDuration(file.generationMs)}` : 'time not reported'}
                    {' · '}
                    {formatBytes(file.blob.size)}
                  </p>
                  <p className="mono mt-0.5 text-xs">
                    {file.fileName.split('_').map((part, i) => (
                      <span key={i}>
                        {i > 0 && (
                          <>
                            _<wbr />
                          </>
                        )}
                        {part}
                      </span>
                    ))}
                  </p>
                  <a className={`btn ${idx === 0 ? 'btn-primary' : 'btn-secondary'} mt-2 w-full`} href={url} download={file.fileName} data-export={file.kind}>
                    Download {DOWNLOAD_LABEL[file.kind]}
                  </a>
                </li>
              );
            })}
            <HoldCard files={run.files.filter(({ file }) => HOLD_KINDS.includes(file.kind))} />
          </ul>
        )}
        {frozen && (
          <button type="button" className="btn btn-quiet self-start px-0" onClick={newRequest}>
            Start a new FDA request
          </button>
        )}
      </div>
      <Disclaimer className="mt-4" />
    </section>
  );
}

function HoldCard({ files }: { files: { file: ExportFile; url: string }[] }) {
  const csv = files.find((f) => f.file.kind === 'holds-csv');
  const html = files.find((f) => f.file.kind === 'holds-html');
  const count = csv?.file.count ?? html?.file.count;
  const times = files.map((f) => f.file.generationMs).filter((n): n is number => n !== undefined);
  return (
    <li className="rounded-md border border-hairline bg-surface-2 p-3">
      <p className="font-semibold">{HOLD_TITLE}</p>
      <p className="mono mt-0.5 text-xs text-muted">
        {count !== undefined ? `${formatInt(count)} ${count === 1 ? 'location' : 'locations'}` : 'count not reported'}
        {' · '}
        {times.length ? `generated in ${formatDuration(Math.max(...times))}` : 'time not reported'}
      </p>
      {[csv, html].map(
        (f) =>
          f && (
            <a key={f.file.kind} className="btn btn-secondary mt-2 w-full" href={f.url} download={f.file.fileName} data-export={f.file.kind}>
              Download {DOWNLOAD_LABEL[f.file.kind]}
            </a>
          ),
      )}
    </li>
  );
}
