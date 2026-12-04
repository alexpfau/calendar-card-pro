/**
 * Columns laid out as a browser would, where `todos.js` measures it (`src/todos/column-entry.ts`):
 * happy-dom computes no layout. Each day's header is a set width wide (`setColumnWidth`) from
 * x = 0, a day's date line is its number (40 px), its month (24 px, 6 px after) and, where it draws
 * one, its weather (a set width, 6 px after the month), which gives way, as its track does, to room
 * the date keeps at its end (`padding-inline-end`); the overdue entry is a set width. A header that
 * runs right to left is laid out from its right edge. A day's header is 50 px tall while its entry
 * is on the date's line, and 28 px taller while the entry is under it or not yet placed, as the
 * stylesheet's padding makes it. Where a transform draws the card scaled (`setDrawnScale`), every
 * box is that much smaller, and a day keeps its laid-out `offsetWidth` beside its drawn box. Everything else measures as happy-dom does.
 */

import { vi } from 'vitest';

/** A box as `getBoundingClientRect` returns one. */
const rect = (left: number, top: number, width: number, height: number) =>
  ({
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  }) as DOMRect;

let columnWidth = 200;
let weatherWidth = 0;
let entryWidth = 30;
let lineLead = 0;
let lineEndInset = 0;
let lineDrop = 0;
let drawnScale = 1;

/** Sets how wide each day's header is. */
export function setColumnWidth(width: number): void {
  columnWidth = width;
}

/** Sets how wide a day's weather is on the date's line; 0 has it drawn empty. */
export function setColumnWeatherWidth(width: number): void {
  weatherWidth = width;
}

/** Sets how far into its header a date's line starts, as a laned header's inset does. */
export function setLineLead(lead: number): void {
  lineLead = lead;
}

/** Sets the gap between the end of the date's box and the end of its header. */
export function setLineEndInset(inset: number): void {
  lineEndInset = inset;
}

/** Sets how far a date's box reaches below its line's lowest part. */
export function setLineDrop(drop: number): void {
  lineDrop = drop;
}

/** Sets how much a transform scales the card as drawn, until the stand-in is removed. */
export function setDrawnScale(scale: number): void {
  drawnScale = scale;
}

/** Sets how wide the overdue entry is. */
export function setEntryWidth(width: number): void {
  entryWidth = width;
}

/** The parts of a date's line: where each starts along the line, and how wide it is. */
const DAY_WIDTH = 40;
const MONTH_WIDTH = 24;
const GAP = 6;

/**
 * Lays Columns out as a browser would where the measurement reads it (see the file's docblock).
 *
 * @returns Removes the stand-in
 */
export function layOutColumns(): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const layoutOf = (element: HTMLElement): DOMRect => {
    const header = element.closest<HTMLElement>('.column-day-header');
    const day = element.closest<HTMLElement>('.day-column');
    const column = day
      ? [...(day.parentElement?.children ?? [])]
          .filter((child) => child.matches('.day-column'))
          .indexOf(day)
      : -1;
    const own = element.matches('.todo-entry-date, .day-column') ? day : header;
    if (column < 0 || !own) return real.call(element);
    const left = column * columnWidth;
    const rtl = (header ?? day)!.style.direction === 'rtl';
    // A part's box from its offset along the line, mirrored where the line runs the other way.
    const along = (offset: number, width: number, top: number, height: number) => {
      const start = offset + lineLead;
      return rect(rtl ? left + columnWidth - start - width : left + start, top, width, height);
    };
    if (element.matches('.day-column')) return rect(left, 0, columnWidth, 300);
    if (element.matches('.column-day-header')) {
      const place = day!
        .querySelector(':scope > .todo-entry-date')
        ?.getAttribute('data-todo-place');
      return rect(
        left,
        0,
        columnWidth,
        !day!.querySelector(':scope > .todo-entry-date') || place === 'date' ? 50 : 78,
      );
    }
    if (element.matches('.column-date-content')) {
      return along(0, columnWidth - lineLead - lineEndInset, 20, 25 + lineDrop);
    }
    if (element.matches('.todo-entry-date')) return rect(0, 0, entryWidth, 24);
    if (!header) return real.call(element);
    if (element.matches('.column-date-content > .day')) return along(0, DAY_WIDTH, 20, 25);
    if (element.matches('.column-date-content > .month')) {
      return along(DAY_WIDTH + GAP, MONTH_WIDTH, 25, 12);
    }
    if (element.matches('.column-date-content > .weather')) {
      const start = DAY_WIDTH + GAP + MONTH_WIDTH + GAP;
      const kept = parseFloat(
        element.closest<HTMLElement>('.column-date-content')!.style.paddingInlineEnd,
      );
      // Chromium can round a fractional padding down to a layout unit.
      const padding = Number.isFinite(kept) ? Math.floor(kept * 64) / 64 : 0;
      const room = columnWidth - lineLead - lineEndInset - start - padding;
      // An empty one has no size, as a browser draws an empty grid item.
      return along(start, Math.max(0, Math.min(weatherWidth, room)), 25, weatherWidth > 0 ? 20 : 0);
    }
    return real.call(element);
  };
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const box = layoutOf(this);
    if (drawnScale === 1) return box;
    return rect(
      box.left * drawnScale,
      box.top * drawnScale,
      box.width * drawnScale,
      box.height * drawnScale,
    );
  });
  const laid = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!.get!;
  const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches('.day-column') ? columnWidth : laid.call(this);
  });
  return () => {
    spy.mockRestore();
    width.mockRestore();
    drawnScale = 1;
    lineEndInset = 0;
    lineDrop = 0;
  };
}
