// Two-line button label (VR-R6.3 to VR-R6.6): the plain words first, the themed word below at 13 px. Lights On hides the
// themed line (`.themed-only`). No aria-label: the accessible name is the text in DOM order, "Plain Themed" or "Plain".
// Put `two-line-btn` on the button or link itself so its height is the same in both themes.

export function TwoLineButton({ plain, themed, className = '' }: { plain: string; themed?: string; className?: string }) {
  return (
    <span className={`flex flex-col items-start leading-tight ${className}`}>
      <span className={themed ? 'two-line-main' : undefined}>{plain}</span>
      {themed && <small className="themed-only">{themed}</small>}
    </span>
  );
}
