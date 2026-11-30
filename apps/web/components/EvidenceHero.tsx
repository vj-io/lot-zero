import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HeroBoard } from './HeroBoard';

// Landing figure (VR-R9): three plain evidence cards from the real sample files, sutured to one toe-tag. This part is
// server-only: the samples are read at build time and the page ships as static HTML. The board itself (HeroBoard) is a
// client component that measures where each underlined lot code sits and draws the sutures from there.

/** Longest X12 excerpt shown, in characters: about four lines of the card at its font size. */
const X12_WINDOW = 200;

function sample(name: string): string {
  return readFileSync(join(process.cwd(), 'public', 'samples', name), 'utf8');
}

/**
 * The last whole segments of the 856 up to and including the first lot-number segment (REF*LT), at most `max`
 * characters: an excerpt of the same file, ending with the lot code the sutures start from.
 */
function x12Excerpt(edi: string, needle: string, max: number): string {
  const wall = edi.replace(/\n/g, '');
  const end = wall.indexOf(needle);
  if (end < 0) return wall.slice(0, max);
  const upTo = wall.slice(0, end + needle.length);
  const segments = upTo.split('~').filter(Boolean).map((s) => `${s}~`);
  let out = '';
  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i] ?? '';
    if (out && seg.length + out.length > max) break;
    out = seg + out;
  }
  return out === upTo ? out : `…${out}`;
}

export function EvidenceHero() {
  const edi = sample('asn_856_synthetic.edi').replace(/\s+$/g, '');
  const asn = /BSN\*00\*([^*]+)\*/.exec(edi)?.[1] ?? '';
  const ediLot = /REF\*LT\*([^~]+)~/.exec(edi)?.[1] ?? '';
  const x12Needle = `REF*LT*${ediLot}~`;
  const fax = sample('fax_coa_synthetic.txt')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '' && !/^-+$/.test(l.trim()));
  const faxTitle = (fax[0] ?? '').trim().replace(/\s+—\s+FAX TRANSMISSION/, '');
  const faxLines = fax.filter((l) => /\.{3,}/.test(l)).map((l) => l.trim()).slice(0, 9);

  return (
    <figure className="@container relative m-0" aria-labelledby="hero-caption">
      <HeroBoard
        x12Text={x12Excerpt(edi, x12Needle, X12_WINDOW)}
        x12Needle={x12Needle}
        asn={asn}
        faxTitle={faxTitle}
        faxLines={faxLines}
        chatLines={{ before: 'Line 2 · 25 Nov 2026', after: 'OUT TLC-CSK-0931 · TLC-GDK-0644 · TLC-SRM-0277' }}
      />
      <figcaption id="hero-caption" className="mt-4 max-w-[60ch] text-sm text-muted md:mt-6">
        An advance ship notice, a faxed cooling record and a batch-card photo, each in its own format, all lead to one romaine lot. Synthetic sample records.
      </figcaption>
    </figure>
  );
}
