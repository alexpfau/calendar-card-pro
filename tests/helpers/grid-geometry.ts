/**
 * Grid laid out as a browser would, where `todos.js` measures it (`src/todos/grid.ts` › `measure`):
 * happy-dom computes no layout. Day bodies are 150 px wide from x = 60 and 900 px tall from
 * y = 100 (`setPlaneHeight`), a pixel a minute over the default hours of 07:00 to 22:00, and a
 * day's to-do layer is its body's box; each event block, and each element placed as one (a
 * to-do's marker), sits where its own style puts it, its clearances composed as
 * `.grid-event` composes them: the block gap is 1 px and the rule
 * `--calendar-card-grid-rule-width`, as the container writes it;
 * day headers are 150 px wide and 50 tall, their date's line a set width (`setDateWidth`), and a
 * day's weather, where it draws one, 6 px after it and a set width (`setWeatherWidth`), giving way,
 * as its track does, to room the date keeps at its end (`padding-inline-end`); a day's mark is a
 * set width a part (`setMarkPartWidth`) on the date's line, and on a second line, where its column
 * wraps it, as wide as one part. Everything else measures as happy-dom does.
 *
 * Where a transform draws the card scaled (`setDrawnScale`), as the full-size overlay's grow does,
 * every box above is that much smaller about the page's origin, and `.grid-container` keeps its
 * laid-out `offsetWidth` beside its drawn box, as a browser reports them.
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
  const match = new RegExp(`(?:^|;)\\s*${property}:\\s*(?:calc\\()?(-?[\\d.]+)%`).exec(style);
  return match ? Number(match[1]) : undefined;
};

/** `--calendar-card-grid-event-gap`, which the stylesheet declares on the container. */
const EVENT_GAP = 1;

/** The clearance a block's style asks for above it, as the stylesheet resolves it. */
const gapAbove = (style: string, rule: number) => {
  const value = /--calendar-card-grid-block-gap-above:\s*([^;]+)/.exec(style)?.[1].trim();
  if (value === '0px') return 0;
  if (value === 'var(--calendar-card-grid-event-gap)') return EVENT_GAP;
  if (value?.startsWith('max(')) return Math.max(rule, EVENT_GAP);
  // Unwritten, the stylesheet's default; written out, as a to-do's marker writes it.
  if (value === undefined || value.startsWith('calc(')) return EVENT_GAP + rule;
  throw new Error(`unknown clearance ${value}`);
};

/** The clearance below, as `gapAbove`. */
const gapBelow = (style: string) =>
  /--calendar-card-grid-block-gap-below:\s*0px/.test(style) ? 0 : EVENT_GAP;

/** The px of a length an inline style adds to or takes from a percentage: the block gap's. */
const gaps = (style: string, property: string) => {
  const value = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(style)?.[1] ?? '';
  if (!value.includes('--calendar-card-grid-event-gap')) return 0;
  return value.includes('* 2') ? -2 * EVENT_GAP : EVENT_GAP;
};

/** How wide a date's room is beside its numeral: wide enough for the marks unless told not. */
let dateWidth = 60;

/** Sets how wide a date's line is in its header, which leaves its marks room or none. */
export function setDateWidth(width: number): void {
  dateWidth = width;
}

/** How wide a day's weather is in its header: none unless told. */
let weatherWidth = 0;

/** Sets how wide a day's weather is, after its date on the date's line; 0 has it drawn empty. */
export function setWeatherWidth(width: number): void {
  weatherWidth = width;
}

/** How wide each part of a day's mark is: 30 px unless told. */
let markPartWidth = 30;

/** Sets the extra row height while a mark is below, stretching the outer day headers. */
let fallbackHeight = 0;

/** Sets the extra row height a fallback mark contributes. */
export function setFallbackHeight(height: number): void {
  fallbackHeight = height;
}

/** Sets how wide each part of a day's mark is, as a font or a theme changes it. */
export function setMarkPartWidth(width: number): void {
  markPartWidth = width;
}

/** How much a transform scales the card as drawn: 1, none, unless told. */
let drawnScale = 1;

/**
 * Sets how much a transform scales the card as drawn, as the full-size overlay's grow does, until
 * the stand-in is removed.
 */
export function setDrawnScale(scale: number): void {
  drawnScale = scale;
}

/** The grid's laid-out width, where a drawn scale gives it one to compare its drawn box with. */
const CONTAINER_WIDTH = 1110;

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
  /** An element's box as laid out, before any transform scales it. */
  const layoutOf = (element: HTMLElement): DOMRect => {
    const index = (node: Element, selector: string) =>
      [...(node.parentElement?.children ?? [])]
        .filter((child) => child.matches(selector))
        .indexOf(node);
    if (element.matches('.grid-day-body'))
      return rect(60 + index(element, '.grid-day-body') * 150, 100, 150, planeHeight);
    if (element.matches('.grid-day-header')) {
      const hasFallback = element.parentElement?.querySelector('.todo-grid-mark.below');
      return rect(
        60 + index(element, '.grid-day-header') * 150,
        0,
        150,
        50 + (hasFallback ? fallbackHeight : 0),
      );
    }
    const header = element.closest('.grid-day-header');
    if (header && element.matches('.day, .month, .column-date-content, .column-day-header')) {
      const cell = layoutOf(header as HTMLElement);
      if (element.matches('.column-day-header')) return rect(cell.left, 0, 150, 50);
      if (element.matches('.month')) return rect(cell.left + dateWidth + 6, 32, 24, 12);
      if (element.matches('.column-date-content')) return rect(cell.left, 0, 150, 45);
      return rect(cell.left, 20, dateWidth, 25);
    }
    if (header && element.matches('.weather')) {
      const cell = layoutOf(header as HTMLElement);
      const width = Math.max(0, Math.min(weatherWidth, cell.width - dateWidth - 36));
      // An empty one has no size, at its area's start, as a browser draws an empty grid item.
      return rect(cell.left + dateWidth + 36, 31, width, weatherWidth > 0 ? 14 : 0);
    }
    if (element.matches('.todo-grid-mark')) {
      const parts = element.classList.contains('below') ? 1 : element.childElementCount;
      return rect(0, 0, parts * markPartWidth, 24);
    }
    if (element.parentElement?.matches('.todo-grid-mark')) return rect(0, 0, markPartWidth, 24);
    if (element.matches('.todo-grid-day')) {
      const container = element.closest('.grid-container');
      const column = String(Number(element.dataset.column) + 2);
      const body = [...(container?.children ?? [])].find(
        (child) =>
          child.matches('.grid-day-body') && (child as HTMLElement).style.gridColumn === column,
      );
      return body ? layoutOf(body as HTMLElement) : real.call(element);
    }
    const ruleOf = () =>
      parseFloat(
        (element.closest('.grid-container') as HTMLElement | null)?.style.getPropertyValue(
          '--calendar-card-grid-rule-width',
        ) ?? '',
      ) || 0;
    if (element.matches('.todo-grid-probe-rule')) return rect(0, 0, 150, ruleOf());
    // A marker fills the place its wrapper is given, a probe's box its day; one drawn at its
    // list's scale writes its own event size, from the card's 14px, and is that much taller.
    if (element.matches('.todo-grid-marker, .todo-grid-probe-box') && element.parentElement) {
      const place = element.matches('.todo-grid-probe-box')
        ? rect(0, 0, 150, 22)
        : layoutOf(element.parentElement);
      const own = parseFloat(element.style.getPropertyValue('--calendar-card-font-size-event'));
      return Number.isFinite(own)
        ? rect(place.left, place.top, place.width, (place.height * own) / 14)
        : place;
    }
    const plane = element.closest('.grid-day-body, .todo-grid-day');
    if (plane && element.matches('.event, .todo-grid-at')) {
      const frame = layoutOf(plane as HTMLElement);
      const style = element.getAttribute('style') ?? '';
      const above = gapAbove(style, ruleOf());
      // A to-do's marker writes its height, which holds it above the plane's end.
      const least = /--calendar-card-grid-block-min-height:\s*([\d.]+)px/.exec(style)?.[1];
      const lowest = least === undefined ? Infinity : frame.height - Number(least);
      const top = ((percent(style, '--calendar-card-grid-block-top') ?? 0) * frame.height) / 100;
      const height = !element.matches('.event')
        ? 22
        : ((percent(style, '--calendar-card-grid-block-height') ?? 0) * frame.height) / 100 -
          above -
          gapBelow(style);
      const start =
        ((percent(style, 'inset-inline-start') ?? 0) * frame.width) / 100 +
        gaps(style, 'inset-inline-start');
      const width = ((percent(style, 'width') ?? 100) * frame.width) / 100 + gaps(style, 'width');
      return rect(
        frame.left + start,
        frame.top + Math.max(0, Math.min(top + above, lowest)),
        width,
        height,
      );
    }
    if (drawnScale !== 1 && element.matches('.grid-container')) {
      return rect(0, 0, CONTAINER_WIDTH, 1000);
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
    return drawnScale !== 1 && this.matches('.grid-container') ? CONTAINER_WIDTH : laid.call(this);
  });
  return () => {
    spy.mockRestore();
    width.mockRestore();
    drawnScale = 1;
    fallbackHeight = 0;
  };
}
