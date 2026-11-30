import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Suture } from './Suture';
import { TagToe } from './TagToe';
import { ROOT_TLC } from './root-tlc';

// Landing figure (VR-R9): three plain evidence cards drawn with CSS/SVG from the real sample files; three sutures run
// from their lot codes into one toe-tag. Server-only: the samples are read at build time and the page ships as static
// HTML. The board is a 660 x 580 box that scales as one piece from 768 px; below that the cards stack.

const SUTURES = [
  // each starts just right of its card's underlined lot code, in blank space, and clears the other cards
  { d: 'M250 142 C 460 142, 440 300, 474 311', delay: 0 },
  { d: 'M302 265 C 400 265, 420 311, 474 311', delay: 150 },
  { d: 'M190 505 C380 505 410 330 474 311', delay: 300 },
] as const;

function sample(name: string): string {
  return readFileSync(join(process.cwd(), 'public', 'samples', name), 'utf8');
}

/** Wraps every occurrence of `needle` in a highlighted mark; `lineBreak` ends the line right after it. */
function Hit({ text, needle, lineBreak = false }: { text: string; needle: string; lineBreak?: boolean }) {
  const parts = text.split(needle);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && (
            <>
              <mark className="evidence-hit bg-transparent">{needle}</mark>
              {lineBreak && <br />}
            </>
          )}
        </span>
      ))}
    </>
  );
}

const KIND = 'mb-1.5 flex items-center gap-2 font-sans text-[13px] font-bold md:mb-[0.9cqw] md:text-[2cqw]';
const KIND_CHIP = 'whitespace-nowrap rounded-[3px] border-[1.5px] border-current px-1.5 font-mono font-normal md:px-[0.8cqw]';

export function EvidenceHero() {
  const edi = sample('asn_856_synthetic.edi').replace(/\s+$/g, '');
  const asn = /BSN\*00\*([^*]+)\*/.exec(edi)?.[1] ?? '';
  const ediLot = /REF\*LT\*([^~]+)~/.exec(edi)?.[1] ?? '';
  // the excerpt starts at the transaction set, where the lot codes are, not at the ISA/GS envelope
  const wall = edi.replace(/\n/g, '');
  const wallFrom = wall.indexOf('ST*856');
  const x12Text = wallFrom >= 0 ? wall.slice(wallFrom) : wall;
  const fax = sample('fax_coa_synthetic.txt')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '' && !/^-+$/.test(l.trim()));
  const faxHead = fax.slice(0, 2).map((l) => l.trim());
  const faxBody = fax.filter((l) => /\.{3,}/.test(l)).map((l) => l.trim());

  return (
    <figure className="@container relative m-0" aria-labelledby="hero-caption">
      {/* under 768 px the cards stack and one red rail runs from each down to the lot */}
      <div className="relative flex flex-col gap-4 border-l-2 border-danger pl-4 md:block md:aspect-[660/580] md:border-0 md:pl-0">
        {/* X12 856: a wall of segments */}
        <div className="evidence relative overflow-hidden p-3 md:absolute md:left-0 md:top-0 md:h-[29%] md:w-[57.6%] md:p-[1.9cqw]">
          <p className={KIND}>
            <span className={KIND_CHIP}>X12 856</span>
            <span>Advance ship notice {asn}</span>
          </p>
          <p className="max-h-[10em] overflow-hidden break-all text-[11px] leading-[1.45] text-ink md:max-h-none md:text-[1.9cqw]">
            <Hit text={x12Text} needle={`REF*LT*${ediLot}~`} lineBreak />
          </p>
        </div>

        {/* Fax: a certificate with its fields */}
        <div className="evidence evidence-fax relative overflow-hidden p-3 md:absolute md:left-[3.6%] md:top-[33.8%] md:w-[56.4%] md:p-[1.9cqw]">
          <p className={KIND}>
            <span className={KIND_CHIP}>FAX</span>
            <span>{faxHead[0]?.replace(/\s+—\s+FAX TRANSMISSION/, '')}</span>
          </p>
          <pre className="m-0 whitespace-pre-wrap font-mono text-[12px] leading-[1.45] md:text-[1.9cqw]">
            {faxBody.slice(0, 9).map((l) => (
              <span key={l} className="block">
                <Hit text={l} needle={ROOT_TLC} />
              </span>
            ))}
          </pre>
        </div>

        {/* Chat: a batch card sent from the plant floor */}
        <div className="evidence relative max-w-[22rem] p-3 md:absolute md:left-0 md:top-[77.9%] md:w-[57.6%] md:max-w-none md:p-[1.9cqw]">
          <p className={KIND}>
            <span className={KIND_CHIP}>CHAT</span>
            <span>Plant 1 line lead · batch card photo</span>
          </p>
          <p className="m-0 font-mono text-[12px] leading-[1.5] md:text-[1.9cqw]">
            <span className="block">Line 2 · 25 Nov 2026</span>
            <span className="block">
              IN <mark className="evidence-hit bg-transparent">{ROOT_TLC}</mark> romaine
            </span>
            <span className="block">OUT TLC-CSK-0931 · TLC-GDK-0644 · TLC-SRM-0277</span>
          </p>
        </div>

        {/* three sutures (desktop composition): the viewBox matches the board, so scaling is uniform */}
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible md:block" viewBox="0 0 660 580" aria-hidden="true" data-testid="sutures">
          {SUTURES.map((s) => (
            <Suture key={s.d} d={s.d} delayMs={s.delay} />
          ))}
        </svg>

        {/* the one lot they all name */}
        <TagToe className="w-[212px] self-start p-[20px_18px_16px_52px] md:absolute md:left-[67.9%] md:top-[36.9%] md:aspect-[212/196] md:w-[32.1%] md:p-[3cqw_2.7cqw_2.4cqw_7.9cqw]" />
      </div>
      <figcaption id="hero-caption" className="mt-4 max-w-[60ch] text-sm text-muted md:mt-6">
        An advance ship notice, a faxed cooling record and a batch-card photo, each in its own format, all lead to one romaine lot. Synthetic sample records.
      </figcaption>
    </figure>
  );
}
