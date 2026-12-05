interface ScrollEdge {
  readonly element: HTMLElement;
  readonly left: number;
  readonly min: number;
  readonly max: number;
}

/** Snapshot the horizontal scroll owners below the card at the start of the press. */
export function scrollEdges(event: PointerEvent): readonly ScrollEdge[] {
  const edges: ScrollEdge[] = [];
  for (const element of event.composedPath()) {
    if (element === event.currentTarget) break;
    if (!(element instanceof HTMLElement)) continue;
    const { direction, overflowX } = getComputedStyle(element);
    if (overflowX !== 'auto' && overflowX !== 'scroll') continue;
    const width = element.scrollWidth - element.clientWidth;
    edges.push({
      element,
      left: element.scrollLeft,
      min: direction === 'rtl' ? -width : 0,
      max: direction === 'rtl' ? 0 : width,
    });
  }
  return edges;
}

/** Whether every owner started and is still at the edge this finger is pulling past. */
export function pullsPastEdge(edges: readonly ScrollEdge[], dx: number): boolean {
  return (
    edges.length > 0 &&
    edges.every(({ element, left, min, max }) => {
      const range = max - min;
      if (!element.isConnected || element.scrollWidth - element.clientWidth !== range) return false;
      // When the days fit, an outward swipe can start in either direction.
      if (range === 0) return true;
      const tolerance = Math.min(1, range / 3);
      const edge = dx > 0 ? min : max;
      // The integer range can round inward from a fractional resting offset.
      return Math.abs(left - edge) <= tolerance && Math.abs(element.scrollLeft - edge) <= tolerance;
    })
  );
}
