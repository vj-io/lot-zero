// One suture (VR-R9.4): a solid 2 px thread and, on the same path, a dashed overlay that reads as stitches.
// Both use design tokens through the .suture / .suture-stitch classes. The draw animation lives in globals.css
// under prefers-reduced-motion: no-preference; with reduced motion the resting CSS is the final state.

export function Suture({ d, delayMs = 0 }: { d: string; delayMs?: number }) {
  const style = { ['--sync-delay' as string]: `${delayMs}ms` };
  return (
    <g data-suture="" style={style}>
      <path className="suture draw" pathLength={1} d={d} />
      <path className="suture-stitch draw" d={d} />
    </g>
  );
}
