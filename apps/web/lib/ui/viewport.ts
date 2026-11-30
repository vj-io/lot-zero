// BFS-R5: when a location is selected, its detail heading is brought into view unless it already sits in the upper half
// of the viewport. Pure: the caller reads the rectangle and calls scrollIntoView.

/** true when the heading's top is above the viewport or below its upper half */
export function detailNeedsScroll(headingTop: number, viewportHeight: number): boolean {
  return headingTop < 0 || headingTop > viewportHeight / 2;
}

/** No smooth scrolling with prefers-reduced-motion. */
export function scrollBehavior(reducedMotion: boolean): ScrollBehavior {
  return reducedMotion ? 'auto' : 'smooth';
}
