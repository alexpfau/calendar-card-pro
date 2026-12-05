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
    const width = element.scrollWidth - element.clientWidth;
    if (width <= 0) continue;
    const { direction, overflowX } = getComputedStyle(element);
    if (overflowX !== 'auto' && overflowX !== 'scroll') continue;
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
      const tolerance = Math.min(1, range / 3);
      const edge = dx > 0 ? min : max;
      const atEdge = (position: number) =>
        position >= min && position <= max && Math.abs(position - edge) <= tolerance;
      return (
        element.isConnected &&
        element.scrollWidth - element.clientWidth === range &&
        atEdge(left) &&
        atEdge(element.scrollLeft)
      );
    })
  );
}
