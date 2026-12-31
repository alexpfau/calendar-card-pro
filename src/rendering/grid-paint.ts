import type { ApertureCopy } from './aperture-copy';
import { intersectPaint, type MonthPaintPiece, type PaintBox, paintsVisibly } from './month-paint';

const BRANCH = [
  '.grid-head',
  '.grid-allday-row',
  '.grid-allday-band',
  '.grid-axis',
  '.grid-day-body',
  '.grid-day-plane',
].join(', ');
const MEASUREMENT = '.grid-axis-sizer, .visually-hidden, [data-probe]';

interface GridPaint {
  readonly hours: ReadonlyArray<MonthPaintPiece>;
  readonly allDay: ReadonlyArray<MonthPaintPiece>;
}

function innerClip(
  element: HTMLElement,
  box: PaintBox,
  port: PaintBox,
  style: CSSStyleDeclaration,
): PaintBox | undefined {
  const contained = /\b(?:paint|strict|content)\b/.test(style.contain);
  const clips = (value: string) => contained || (!!value && value !== 'visible');
  const x = clips(style.overflowX);
  const y = clips(style.overflowY);
  if (!x && !y) return port;
  const left = box.left + element.clientLeft;
  const top = box.top + element.clientTop;
  return intersectPaint(port, {
    left: x ? left : port.left,
    right: x ? left + element.clientWidth : port.right,
    top: y ? top : port.top,
    bottom: y ? top + element.clientHeight : port.bottom,
  });
}

/** Measures visible Day ink in native order, leaving the all-day band on its own layer. */
export function gridPaintPieces(
  grid: HTMLElement,
  port: PaintBox,
  budget: ApertureCopy,
): GridPaint | undefined {
  if (!budget.visit()) return undefined;
  const clip = innerClip(grid, grid.getBoundingClientRect(), port, getComputedStyle(grid));
  const hours: MonthPaintPiece[] = [];
  const allDay: MonthPaintPiece[] = [];
  if (!clip) return { hours, allDay };

  const measure = (
    element: HTMLElement,
    port: PaintBox,
    pieces: MonthPaintPiece[],
    held: boolean,
  ): void => {
    if (!budget.visit() || element.matches(MEASUREMENT)) return;
    const box = element.getBoundingClientRect();
    const inShot = held || element.hasAttribute('data-gap-held');
    if (!element.matches(BRANCH)) {
      const clip = intersectPaint(port, box);
      if (clip && (inShot || paintsVisibly(element))) pieces.push({ element, box, clip });
      return;
    }
    const style = getComputedStyle(element);
    if (style.display === 'none') return;
    const clip = innerClip(element, box, port, style);
    if (!clip) return;
    for (const child of element.children) {
      if (child instanceof HTMLElement) measure(child, clip, pieces, inShot);
      if (!budget.allowed) break;
    }
  };

  const held = grid.hasAttribute('data-gap-held');
  for (const child of grid.children) {
    if (child instanceof HTMLElement) {
      measure(child, clip, child.matches('.grid-allday-row') ? allDay : hours, held);
    }
    if (!budget.allowed) return undefined;
  }
  return { hours, allDay };
}
