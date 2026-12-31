import { visibleRows } from './visible-rows';

/** A rectangle in viewport coordinates. */
export type PaintBox = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>;

/** A native paint piece, with its full position and the part that can actually show. */
export interface MonthPaintPiece {
  readonly element: HTMLElement;
  readonly box: PaintBox;
  readonly clip: PaintBox;
}

/** Intersects two paint clips, rejecting edge-only contact. */
export function intersectPaint(a: PaintBox, b: PaintBox): PaintBox | undefined {
  const clip = {
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
    top: Math.max(a.top, b.top),
    bottom: Math.min(a.bottom, b.bottom),
  };
  return clip.left < clip.right && clip.top < clip.bottom ? clip : undefined;
}

/** What Month draws under its weeks: the way back, its fold, or the hint. */
export const MONTH_FOOT = '.month-foot, .month-return, .month-hint';

/** The content of a scroll clip, excluding its border and any scrollbar. */
function scrollClip(on: HTMLElement): PaintBox {
  const box = on.getBoundingClientRect();
  const left = box.left + on.clientLeft;
  const top = box.top + on.clientTop;
  return { left, top, right: left + on.clientWidth, bottom: top + on.clientHeight };
}

/** Whether an element's own ink shows: the default for every caller that captures a live view. */
export const paintsVisibly = (element: HTMLElement): boolean =>
  getComputedStyle(element).visibility === 'visible';

/**
 * Enumerates the native Month ink in paint order. The supplied Day List walk must use cached offsets.
 * `shows` decides whether an element's own ink counts; a caller capturing a view it holds hidden
 * passes its own, and every other caller keeps the default.
 */
export function* monthPaintPieces(
  area: HTMLElement,
  port: PaintBox,
  daysIn: (box: HTMLElement, top: number, bottom: number) => Iterable<HTMLElement>,
  shows: (element: HTMLElement) => boolean = paintsVisibly,
): Iterable<MonthPaintPiece> {
  function* part(element: HTMLElement, port: PaintBox, box = element.getBoundingClientRect()) {
    const clip = intersectPaint(port, box);
    if (clip && shows(element)) yield { element, box, clip };
  }

  function* list(element: HTMLElement, port: PaintBox): Iterable<MonthPaintPiece> {
    const names: HTMLElement[] = [];
    for (const child of element.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.matches('.month-day-list-heading, .month-day-list-header')) {
        names.push(child);
        continue;
      }
      if (!child.matches('.month-day-list-rows')) {
        yield* part(child, port);
        continue;
      }
      const clip = intersectPaint(
        port,
        getComputedStyle(child).overflowY === 'visible'
          ? child.getBoundingClientRect()
          : scrollClip(child),
      );
      if (!clip) continue;
      for (const rows of child.children) {
        if (rows instanceof HTMLTableElement) {
          for (const row of visibleRows(rows.rows, clip.top, clip.bottom)) yield* part(row, clip);
        } else if (rows instanceof HTMLElement) yield* part(rows, clip);
      }
    }
    // Sticky headings and their backing paint in front of the rows at their measured positions.
    for (const name of names) yield* part(name, port);
  }

  const grid = area.querySelector<HTMLElement>('.month-container');
  const weeks = grid?.querySelector<HTMLElement>(':scope > .month-track, :scope > .month-weeks');
  const gridClip = weeks ? intersectPaint(port, scrollClip(weeks)) : port;
  const track = weeks?.querySelector<HTMLElement>(':scope > .month-track-weeks') ?? weeks ?? grid;
  if (gridClip && track) {
    for (const week of track.children) {
      if (week instanceof HTMLElement && week.matches('.month-week')) yield* part(week, gridClip);
    }
  }
  const weekdays = grid?.querySelector<HTMLElement>(':scope > .month-weekdays');
  if (weekdays) yield* part(weekdays, port);

  const form = grid?.closest('.month-beside');
  const children = (element: Element | null | undefined, selector: string) =>
    Array.from(element?.children ?? []).find(
      (child): child is HTMLElement => child instanceof HTMLElement && child.matches(selector),
    );
  const side = children(form, '.month-side');
  const days = children(side, '.month-days');
  if (days) {
    const clip = intersectPaint(port, scrollClip(days));
    if (clip) {
      for (const day of daysIn(days, clip.top, clip.bottom)) {
        for (const child of day.children) {
          if (child instanceof HTMLElement && child.matches('.month-day-list'))
            yield* list(child, clip);
        }
      }
    }
  } else {
    const inline = children(side ?? grid?.parentElement, '.month-day-list:not([inert])');
    if (inline) yield* list(inline, port);
  }

  const foot = children(form ?? grid?.parentElement, MONTH_FOOT);
  if (foot) yield* part(foot, port);
}
