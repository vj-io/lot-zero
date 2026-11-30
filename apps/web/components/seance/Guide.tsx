import { Term } from '../Marks';

// A four-step guide at the top of the workspace (BFD-R6 / UI-R3): what to do next, with links.

const steps = [
  { href: '#lot-form', themed: 'Possess', plain: 'Trace a lot', hint: 'Pick the lot the FDA asked about.' },
  { href: '#clock-title', themed: 'Exorcise', plain: 'Generate the FDA export', hint: 'Six files, made on the server.' },
  { href: '/seance/intake', themed: 'Séance Intake', plain: 'Add the fax', hint: 'Records that came on paper, CSV or chat.' },
  { href: '/seance/radar', themed: 'Recall Radar', plain: 'Check the Radar', hint: 'Public FDA recalls that match your partners.' },
] as const;

export function Guide() {
  return (
    <nav aria-label="Next steps">
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.href} className="rounded-md border border-hairline bg-surface">
            <a href={s.href} className="flex min-h-11 flex-col px-3 py-2 text-sm no-underline hover:bg-surface-2">
              <span className="font-semibold">
                <span className="mono text-muted">{i + 1}. </span>
                <Term themed={s.themed} plain={s.plain} wrap />
              </span>
              <span className="text-xs text-muted">{s.hint}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
