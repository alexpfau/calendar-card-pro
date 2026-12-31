import { dayControlOn } from './activation';
import type { DayEffectPart } from './month-day-effects';
import type { PaintBox } from './month-paint';
import { getLocalDateKey } from '../utils/format';

type Surface = 'month' | 'day';

interface Numeral {
  readonly box: PaintBox;
  readonly element: HTMLElement;
  readonly origin: string;
  readonly ink: string;
  readonly opacity: number;
  /** An inline glyph takes no transform, so its copy is laid out as an inline block. */
  readonly inline: boolean;
}

export type NumeralPaint = ReadonlyMap<string, Numeral>;

const center = (box: PaintBox) => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

/** Finds the base numeral, never the month name or a tile's second copy of the number. */
export function numeralOf(date: HTMLElement | null | undefined): HTMLElement | undefined {
  return (
    date?.querySelector<HTMLElement>('.day-n') ??
    date?.querySelector<HTMLElement>('.month-first-day') ??
    date ??
    undefined
  );
}

function cellsOf(row: HTMLElement, surface: Surface) {
  return Array.from(
    row.querySelectorAll<HTMLElement>(
      surface === 'month' ? ':scope > .month-day' : ':scope > .week-day',
    ),
  );
}

/**
 * A day's date: inside its cell on the Narrow Month and on Day, and on the Wide Month in the
 * `.month-date` drawn right after the cell.
 */
export function dateOf(cell: HTMLElement): HTMLElement | undefined {
  const own = cell.querySelector<HTMLElement>('.day');
  if (own) return own;
  const next = cell.nextElementSibling;
  return next instanceof HTMLElement && next.matches('.month-date')
    ? (next.querySelector<HTMLElement>('.day') ?? undefined)
    : undefined;
}

function datesOf(cells: HTMLElement[]) {
  return cells.map((cell) => numeralOf(dateOf(cell)));
}

function glyphBox(element: HTMLElement): PaintBox {
  if (typeof Range.prototype.getBoundingClientRect === 'function') {
    const text = document.createRange();
    text.selectNodeContents(element);
    const box = text.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return box;
  }
  return element.getBoundingClientRect();
}

/** Pairs the at most seven source numerals by date, optionally using an existing row copy. */
export function readNumerals(
  row: HTMLElement | undefined,
  surface: Surface,
  clip: PaintBox,
  copy?: HTMLElement,
): NumeralPaint {
  const result = new Map<string, Numeral>();
  if (!row) return result;
  const cells = cellsOf(row, surface);
  const dates = datesOf(cells);
  const copies = copy && datesOf(cellsOf(copy, surface));
  for (const [index, cell] of cells.entries()) {
    const glyph = dates[index];
    const element = copies ? copies[index] : glyph;
    if (!glyph || !element) continue;
    const stamp = surface === 'month' ? dayControlOn(cell) : undefined;
    const day =
      surface === 'day'
        ? cell.dataset.day
        : stamp === undefined
          ? undefined
          : getLocalDateKey(new Date(stamp));
    if (!day) continue;
    const box = glyphBox(glyph);
    const { x, y } = center(box);
    if (
      box.right <= box.left ||
      box.bottom <= box.top ||
      x < clip.left ||
      x > clip.right ||
      y < clip.top ||
      y > clip.bottom
    )
      continue;
    const bounds = glyph.getBoundingClientRect();
    const style = getComputedStyle(glyph);
    result.set(day, {
      element,
      box,
      origin: `${x - bounds.left}px ${y - bounds.top}px`,
      ink: JSON.stringify([
        glyph.textContent.trim(),
        style.color,
        style.fontFamily,
        style.fontWeight,
        style.fontStyle,
        style.fontVariantNumeric,
      ]),
      opacity: style.opacity ? Number(style.opacity) : 1,
      inline: style.display === 'inline',
    });
  }
  return result;
}

/** Adds only the date offsets that the rigid week translation cannot supply. */
export function numeralParts(
  from: NumeralPaint,
  to: NumeralPaint,
  weekY: number,
  tile?: string,
): DayEffectPart[] {
  const parts: DayEffectPart[] = [];
  for (const [key, source] of from) {
    const target = to.get(key);
    if (!target || key === tile) continue;
    const before = center(source.box);
    const after = center(target.box);
    const x = after.x - before.x;
    const y = after.y - before.y - weekY;
    const k = (target.box.bottom - target.box.top) / (source.box.bottom - source.box.top);
    const blend = source.ink !== target.ink || source.opacity !== target.opacity;
    const frames: Keyframe[] = [
      { transform: 'translate(0px, 0px) scale(1)', transformOrigin: source.origin },
      { transform: `translate(${x}px, ${y}px) scale(${k})`, transformOrigin: source.origin },
    ];
    if (blend) {
      frames[0].opacity = source.opacity;
      frames[1].opacity = 0;
      frames.splice(1, 0, { opacity: source.opacity, offset: 0.85 });
      parts.push({
        element: target.element,
        live: true,
        frames: [
          { opacity: 0, visibility: 'visible' },
          { opacity: 0, visibility: 'visible', offset: 0.85 },
          { opacity: target.opacity, visibility: 'visible' },
        ],
      });
    } else if (Math.abs(x) < 0.1 && Math.abs(y) < 0.1 && Math.abs(k - 1) < 0.001) {
      continue;
    }
    if (source.inline) source.element.style.display = 'inline-block';
    parts.push({ element: source.element, frames });
  }
  return parts;
}
