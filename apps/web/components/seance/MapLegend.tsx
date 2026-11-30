// Map legend (VR-R13.11): an affected link is a red line with stitches, a link the lot did not reach is a quiet grey line.
// The stitches are not colour alone; they are the second cue. Lights On keeps them.

export function MapLegend() {
  return (
    <ul className="m-0 flex list-none gap-5 p-0 text-[13px] text-muted" aria-label="Map legend">
      <li className="flex items-center gap-1.5">
        <svg width="34" height="12" aria-hidden="true">
          <path d="M1 6 H33" className="edge-affected" />
          <path d="M1 6 H33" className="suture-stitch" strokeDasharray="2 9" />
        </svg>
        Affected
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="34" height="12" aria-hidden="true">
          <path d="M1 6 H33" className="edge-flow" />
        </svg>
        Not reached
      </li>
    </ul>
  );
}
