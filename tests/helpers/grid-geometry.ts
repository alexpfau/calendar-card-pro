/**
 * Grid laid out as a browser would, where `todos.js` measures it (`src/todos/grid.ts` › `measure`):
 * happy-dom computes no layout. Day bodies are 150 px wide from x = 60 and 900 px tall from
 * y = 100 (`setPlaneHeight`), a pixel a minute over the default hours of 07:00 to 22:00; each event block sits where
 * its own style puts it; day headers are 150 px wide and 50 tall, their date's line a set width
 * (`setDateWidth`); a day's mark is 30 px a part. Everything else measures as happy-dom does.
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

/** A percentage a style writes for a property, as `calc(12% + …)` or `12%`. */
const percent = (style: string, property: string) => {
  const match = new RegExp(`${property}:\\s*(?:calc\\()?(-?[\\d.]+)%`).exec(style);
  return match ? Number(match[1]) : undefined;
};

/** How wide a date's room is beside its numeral: wide enough for the marks unless told not. */
let dateWidth = 60;

/** Sets how wide a date's line is in its header, which leaves its marks room or none. */
export function setDateWidth(width: number): void {
  dateWidth = width;
}

/** How tall a day's plane is: 900 px, a pixel a minute, unless told otherwise. */
let planeHeight = 900;

/** Sets how tall a day's plane is, as a card height or a resize changes it. */
export function setPlaneHeight(height: number): void {
  planeHeight = height;
}

/**
 * Lays Grid out as a browser would where the measurement reads it (see the file's docblock).
 *
 * @returns Removes the stand-in
 */
export function layOutGrid(): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = (element: Element, selector: string) =>
      [...(element.parentElement?.children ?? [])]
        .filter((child) => child.matches(selector))
        .indexOf(element);
    if (this.matches('.grid-day-body'))
      return rect(60 + index(this, '.grid-day-body') * 150, 100, 150, planeHeight);
    if (this.matches('.grid-day-header')) {
      return rect(60 + index(this, '.grid-day-header') * 150, 0, 150, 50);
    }
    const header = this.closest('.grid-day-header');
    if (header && this.matches('.day, .month, .column-date-content, .column-day-header')) {
      const cell = header.getBoundingClientRect();
      return this.matches('.column-day-header')
        ? rect(cell.left, 0, 150, 50)
        : rect(cell.left, 20, dateWidth, 25);
    }
    if (this.matches('.todo-grid-mark')) return rect(0, 0, this.childElementCount * 30, 24);
    const body = this.closest('.grid-day-body');
    if (body && this.matches('.event')) {
      const frame = body.getBoundingClientRect();
      const style = this.getAttribute('style') ?? '';
      const top = percent(style, '--calendar-card-grid-block-top') ?? 0;
      const height = percent(style, '--calendar-card-grid-block-height') ?? 0;
      const start = percent(style, 'inset-inline-start') ?? 0;
      const width = percent(style, 'width') ?? 100;
      return rect(
        frame.left + (frame.width * start) / 100,
        frame.top + (frame.height * top) / 100,
        (frame.width * width) / 100,
        (frame.height * height) / 100,
      );
    }
    return real.call(this);
  });
  return () => spy.mockRestore();
}
