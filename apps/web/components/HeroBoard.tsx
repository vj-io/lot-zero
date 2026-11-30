'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Suture } from './Suture';
import { TagToe } from './TagToe';
import { ROOT_TLC } from './root-tlc';

// The landing board (VR-R9): three evidence cards and the toe-tag. The sutures are not drawn from fixed numbers: after
// layout, and again whenever the board, a lot code or the tag changes size (resize, font load), each suture's start is
// read from the underlined lot code on its card, so it follows the text whatever the font metrics. Every path leaves to
// the right of its code along a line that holds no more text, runs in the gap right of the cards, and ends at the tag's
// eyelet, so it crosses no card text. Under 768 px the cards stack and the sutures are not drawn (a red rail instead).
// With reduced motion the resting CSS is the final state (see .suture.draw in globals.css).

export interface HeroBoardProps {
  /** a window of the 856 that ends with the underlined `needle` */
  x12Text: string;
  x12Needle: string;
  asn: string;
  faxTitle: string;
  faxLines: string[];
  chatLines: { before: string; after: string };
}

const KIND = 'mb-1.5 flex items-center gap-2 font-sans text-[13px] font-bold md:mb-[0.9cqw] md:text-[2cqw]';
const KIND_CHIP = 'whitespace-nowrap rounded-[3px] border-[1.5px] border-current px-1.5 font-mono font-normal md:px-[0.8cqw]';

/** Marks the first occurrence of `needle`; `anchor` tags that element so the board can find and measure it. */
function Hit({ text, needle, anchor }: { text: string; needle: string; anchor?: number }) {
  const parts = text.split(needle);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && (
            <mark data-anchor={i === 0 ? anchor : undefined} className="evidence-hit bg-transparent">
              {needle}
            </mark>
          )}
        </span>
      ))}
    </>
  );
}

interface Pt {
  x: number;
  y: number;
}
interface Layout {
  w: number;
  h: number;
  paths: string[];
}

const SUTURE_DELAYS = [0, 150, 300];
/** Drawn off-screen until the board is measured (and under 768 px, where the svg is hidden). */
const PLACEHOLDER_PATHS = ['M0 0 L0 0', 'M0 0 L0 0', 'M0 0 L0 0'];
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The right end of the last line box of an element, relative to the board: just past the end of its text. */
function lineEnd(el: HTMLElement | null, board: DOMRect): Pt | null {
  if (!el) return null;
  const rects = el.getClientRects();
  const last = rects[rects.length - 1];
  if (!last || last.width === 0) return null;
  return { x: last.right - board.left + 6, y: last.top + last.height / 2 - board.top };
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function HeroBoard({ x12Text, x12Needle, asn, faxTitle, faxLines, chatLines }: HeroBoardProps) {
  const board = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  const measure = useCallback(() => {
    const b = board.current;
    const t = tag.current;
    if (!b || !t) return;
    const bb = b.getBoundingClientRect();
    const tb = t.getBoundingClientRect();
    // stacked layout (under 768 px): the tag is not beside the cards, so no sutures
    const stacked = bb.width < 1 || tb.left - bb.left < bb.width * 0.5;
    if (stacked) {
      setLayout(null);
      return;
    }
    const rights = [...b.querySelectorAll<HTMLElement>('[data-card]')].map((c) => c.getBoundingClientRect().right - bb.left);
    const maxRight = Math.max(...rights);
    const tagLeft = tb.left - bb.left;
    // the channel: a vertical lane in the gap between the cards and the tag
    const x1 = maxRight + Math.max(6, (tagLeft - maxRight) * 0.4);
    const tx = tagLeft + tb.width * (26 / 212);
    const ty = tb.top - bb.top + tb.height * (97 / 196);
    const dx = Math.max(10, tx - x1);
    const paths: string[] = [];
    for (const i of [0, 1, 2]) {
      const s = lineEnd(b.querySelector<HTMLElement>(`[data-anchor="${i}"]`), bb);
      if (!s) {
        setLayout(null);
        return;
      }
      paths.push(`M${r1(s.x)} ${r1(s.y)} H${r1(x1)} C${r1(x1 + dx * 0.5)} ${r1(s.y)} ${r1(x1 + dx * 0.5)} ${r1(ty)} ${r1(tx)} ${r1(ty)}`);
    }
    setLayout((prev) => (prev && prev.w === r1(bb.width) && prev.h === r1(bb.height) && prev.paths.join('|') === paths.join('|') ? prev : { w: r1(bb.width), h: r1(bb.height), paths }));
  }, []);

  useIsoLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    const watch = [board.current, tag.current, ...(board.current?.querySelectorAll('[data-card], [data-anchor]') ?? [])];
    for (const el of watch) if (el) ro.observe(el);
    // web fonts change the width of the text, and so where the lot codes end
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  return (
    // under 768 px the cards stack and one red rail runs from each down to the lot
    <div ref={board} className="relative flex flex-col gap-4 border-l-2 border-danger pl-4 md:block md:aspect-[660/580] md:border-0 md:pl-0">
      {/* X12 856: a wall of segments, ending with the segment that carries the lot code */}
      <div data-card="" className="evidence relative overflow-hidden p-3 md:absolute md:left-0 md:top-0 md:w-[57.6%] md:p-[1.9cqw]">
        <p className={KIND}>
          <span className={KIND_CHIP}>X12 856</span>
          <span>Advance ship notice {asn}</span>
        </p>
        <p className="m-0 break-all text-[11px] leading-[1.45] text-ink md:text-[1.9cqw]">
          <Hit text={x12Text} needle={x12Needle} anchor={0} />
        </p>
      </div>

      {/* Fax: a certificate with its fields */}
      <div data-card="" className="evidence evidence-fax relative overflow-hidden p-3 md:absolute md:left-[3.6%] md:top-[30%] md:w-[56.4%] md:p-[1.9cqw]">
        <p className={KIND}>
          <span className={KIND_CHIP}>FAX</span>
          <span>{faxTitle}</span>
        </p>
        <pre className="m-0 whitespace-pre-wrap font-mono text-[12px] leading-[1.45] md:text-[1.9cqw]">
          {faxLines.map((l) => (
            <span key={l} className="block">
              <Hit text={l} needle={ROOT_TLC} anchor={l.includes(ROOT_TLC) ? 1 : undefined} />
            </span>
          ))}
        </pre>
      </div>

      {/* Chat: a batch card sent from the plant floor */}
      <div data-card="" className="evidence relative max-w-[22rem] p-3 md:absolute md:left-0 md:top-[77.9%] md:w-[57.6%] md:max-w-none md:p-[1.9cqw]">
        <p className={KIND}>
          <span className={KIND_CHIP}>CHAT</span>
          <span>Plant 1 line lead · batch card photo</span>
        </p>
        <p className="m-0 font-mono text-[12px] leading-[1.5] md:text-[1.9cqw]">
          <span className="block">{chatLines.before}</span>
          <span className="block">
            <span data-anchor="2">
              IN <mark className="evidence-hit bg-transparent">{ROOT_TLC}</mark> romaine
            </span>
          </span>
          <span className="block">{chatLines.after}</span>
        </p>
      </div>

      {/* three sutures (md and up): a pixel viewBox the size of the board, so a stitch is the same size at every width */}
      <svg
        className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible md:block"
        viewBox={layout ? `0 0 ${layout.w} ${layout.h}` : '0 0 1 1'}
        aria-hidden="true"
        data-testid="sutures"
      >
        {(layout?.paths ?? PLACEHOLDER_PATHS).map((d, i) => <Suture key={i} d={d} delayMs={SUTURE_DELAYS[i] ?? 0} />)}
      </svg>

      {/* the one lot they all name */}
      <TagToe ref={tag} className="w-[212px] self-start p-[20px_18px_16px_52px] md:absolute md:left-[67.9%] md:top-[36.9%] md:aspect-[212/196] md:w-[32.1%] md:p-[3cqw_2.7cqw_2.4cqw_7.9cqw]" />
    </div>
  );
}
