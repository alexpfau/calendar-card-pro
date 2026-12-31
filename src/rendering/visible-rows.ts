/** A table's rows intersecting a vertical paint clip, without walking its offscreen rows. */
export function* visibleRows<T extends Element>(
  rows: ArrayLike<T>,
  top: number,
  bottom: number,
  measure: (row: T) => Pick<DOMRectReadOnly, 'top' | 'bottom'> = (row) =>
    row.getBoundingClientRect(),
): Iterable<T> {
  if (top >= bottom) return;
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (measure(rows[mid]).bottom <= top) lo = mid + 1;
    else hi = mid;
  }
  for (; lo < rows.length; lo += 1) {
    const row = rows[lo];
    const rect = measure(row);
    if (rect.top >= bottom) return;
    if (rect.bottom > Math.max(rect.top, top)) yield row;
  }
}
