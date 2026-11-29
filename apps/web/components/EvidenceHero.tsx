import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Landing figure (brief grammar 3, "Sources meet"): three plain evidence cards drawn with CSS/SVG
// from the real sample files, whose red sync lines converge on one lot code. Server-only: the
// samples are read at build time and the page ships as static HTML.

const ROOT_TLC = 'TLC-ROM-0412';

function sample(name: string): string {
  return readFileSync(join(process.cwd(), 'public', 'samples', name), 'utf8');
}

/** Wraps every occurrence of `needle` in a highlighted mark. */
function Hit({ text, needle }: { text: string; needle: string }) {
  const parts = text.split(needle);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && <mark className="evidence-hit bg-transparent">{needle}</mark>}
        </span>
      ))}
    </>
  );
}

export function EvidenceHero() {
  const edi = sample('asn_856_synthetic.edi').replace(/\s+$/g, '');
  const asn = /BSN\*00\*([^*]+)\*/.exec(edi)?.[1] ?? '';
  const ediLot = /REF\*LT\*([^~]+)~/.exec(edi)?.[1] ?? '';
  const fax = sample('fax_coa_synthetic.txt')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '' && !/^-+$/.test(l.trim()));
  const faxHead = fax.slice(0, 2).map((l) => l.trim());
  const faxBody = fax.filter((l) => /\.{3,}/.test(l)).map((l) => l.trim());

  return (
    <figure className="@container relative m-0" aria-labelledby="hero-caption">
      {/* under 768 px the cards stack and one red rail runs from each down to the lot */}
      <div className="relative flex flex-col gap-4 border-l-2 border-danger pl-4 md:block md:aspect-[10/8] md:border-0 md:pl-0">
        {/* X12 856: a wall of segments */}
        <div className="evidence relative overflow-hidden p-3 md:absolute md:left-0 md:top-0 md:h-[36%] md:w-[60%] md:p-[2cqw]">
          <p className="mb-2 flex items-center gap-2 font-sans text-xs font-semibold md:mb-[1cqw] md:text-[1.7cqw]">
            <span className="whitespace-nowrap rounded-sm border border-current px-1">X12 856</span>
            <span>Advance ship notice {asn}</span>
          </p>
          <p className="max-h-[7.5em] overflow-hidden break-all text-[11px] leading-[1.45] [mask-image:linear-gradient(to_bottom,black_70%,transparent)] md:max-h-[calc(100%-2.5em)] md:text-[1.5cqw]">
            <Hit text={edi.replace(/\n/g, '')} needle={`REF*LT*${ediLot}~`} />
          </p>
        </div>

        {/* Fax: a skewed certificate */}
        <div className="evidence evidence-fax relative overflow-hidden p-3 md:absolute md:left-[4%] md:top-[38%] md:h-[36%] md:w-[56%] md:-rotate-2 md:p-[2cqw]">
          <p className="mb-2 flex items-center gap-2 font-sans text-xs font-semibold md:mb-[1cqw] md:text-[1.7cqw]">
            <span className="whitespace-nowrap rounded-sm border border-current px-1">FAX</span>
            <span>{faxHead[0]?.replace(/\s+—\s+FAX TRANSMISSION/, '')}</span>
          </p>
          <pre className="m-0 whitespace-pre-wrap font-mono text-[12px] leading-[1.45] md:text-[1.55cqw]">
            {faxBody.slice(0, 9).map((l) => (
              <span key={l} className="block">
                <Hit text={l} needle={ROOT_TLC} />
              </span>
            ))}
          </pre>
        </div>

        {/* Chat: a batch card sent from the plant floor */}
        <div className="relative md:absolute md:left-0 md:top-[79%] md:w-[58%]">
          <div className="evidence max-w-[22rem] rounded-md p-3 md:max-w-none md:p-[1.8cqw]">
            <p className="mb-2 flex items-center gap-2 font-sans text-xs font-semibold md:mb-[0.8cqw] md:text-[1.7cqw]">
              <span className="whitespace-nowrap rounded-sm border border-current px-1">CHAT</span>
              <span>Plant 1 line lead · batch card photo</span>
            </p>
            <p className="m-0 font-mono text-[12px] leading-[1.5] md:text-[1.6cqw]">
              <span className="block">Line 2 · 25 Nov 2026</span>
              <span className="block">
                IN <mark className="evidence-hit bg-transparent">{ROOT_TLC}</mark> romaine
              </span>
              <span className="block">OUT TLC-CSK-0931 · TLC-GDK-0644 · TLC-SRM-0277</span>
            </p>
          </div>
        </div>

        {/* sync lines (desktop composition): viewBox matches the 10:8 box, so scaling is uniform */}
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full md:block" viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true">
          {[
            { d: 'M60 14 C 66 14, 64 38.2, 70 38.2', delay: 0, x: 60, y: 14 },
            { d: 'M59.6 45 C 64 45, 65 40.6, 70 40.6', delay: 150, x: 59.6, y: 45 },
            { d: 'M58 70 C 65 70, 64 43, 70 43', delay: 300, x: 58, y: 70 },
          ].map((l) => (
            <g key={l.d}>
              <path className="sync-line draw" pathLength={1} style={{ ['--sync-delay' as string]: `${l.delay}ms` }} d={l.d} />
              <circle className="sync-dot" cx={l.x} cy={l.y} r={0.6} />
            </g>
          ))}
        </svg>

        {/* the one lot they all name */}
        <div className="converge draw relative self-start rounded-md p-3 md:absolute md:left-[70%] md:top-[42%] md:w-[30%] md:p-[1.6cqw]">
          <p className="m-0 font-mono text-xl font-semibold tracking-tight md:text-[3.1cqw]">{ROOT_TLC}</p>
          <p className="m-0 mt-1 text-sm text-muted md:text-[1.8cqw]">Romaine, whole head</p>
          <p className="m-0 mt-1 text-sm md:text-[1.8cqw]">
            <span className="mark-affected">Patient Zero</span>
          </p>
        </div>
      </div>
      <figcaption id="hero-caption" className="mt-4 max-w-[60ch] text-sm text-muted md:mt-6">
        An advance ship notice, a faxed cooling record and a batch-card photo, each in its own format, all lead to one romaine lot. Synthetic sample records.
      </figcaption>
    </figure>
  );
}
