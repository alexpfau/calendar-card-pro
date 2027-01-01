/** What a year is drawn in: the card's text and the room it has, and what words take of that. */

import { withoutPadding } from '../utils/events-room';

/** What a drawn year measures of the card, which the next draw goes by. */
export interface Look {
  /** Its width, and the text's size over the card's own. */
  readonly width: number;
  readonly scale: number;
  readonly family: string;
  /** What the events area leaves it, or null for as much as it needs, and whether it may take less. */
  readonly room: number | null;
  readonly most: boolean;
}

/** The card's own text size, which every size in Year is one at. */
const TEXT = 14;

/** What a text takes where nothing can measure it, over its size. */
const WIDTH_UNMEASURED = 0.6;

let pen: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;

/**
 * Something to measure text with, off the page where the browser has that: given a font, a canvas in the
 * page has WebKit work out the styles of the whole of it first, in the middle of a draw.
 */
function newPen() {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(1, 1).getContext('2d');
  return document.createElement('canvas').getContext?.('2d') ?? null;
}

/** Measures texts as the browser would draw them on one line, each once. */
export function widthsIn(font: string, size: number, weight = 400): (text: string) => number {
  pen ??= newPen();
  const known = new Map<string, number>();
  return (text) => {
    let width = known.get(text);
    if (width === undefined) {
      if (pen) pen.font = `${weight} ${size}px ${font}`;
      // Up, so a title given just its own width is never cut.
      width = pen ? Math.ceil(pen.measureText(text).width) : text.length * size * WIDTH_UNMEASURED;
      known.set(text, width);
    }
    return width;
  };
}

/**
 * Reads what a year was drawn in.
 *
 * @param area - The card's events area
 * @param drawn - What was drawn in it
 * @param fills - Whether the card has a height the year shares, rather than one that follows it
 * @returns What the next draw goes by
 */
export function measure(area: HTMLElement, drawn: HTMLElement, fills: boolean): Look {
  const { fontSize, fontFamily } = getComputedStyle(drawn);
  const inner = Math.floor(withoutPadding(area, area.clientHeight));
  const look = {
    width: drawn.offsetWidth,
    scale: Math.round(((parseFloat(fontSize) || TEXT) / TEXT) * 100) / 100,
    family: fontFamily || 'sans-serif',
  };
  if (fills) return { ...look, room: inner, most: false };
  // The most the author lets the card or its events area take, less all that isn't the year.
  const card = area.closest<HTMLElement>('ha-card');
  const caps = [area, ...(card ? [card] : [])].flatMap((box) => {
    const { maxHeight } = getComputedStyle(box);
    const px = maxHeight.endsWith('px') ? parseFloat(maxHeight) : NaN;
    return Number.isFinite(px) ? [Math.floor(px - (box.offsetHeight - inner))] : [];
  });
  return { ...look, room: caps.length > 0 ? Math.min(...caps) : null, most: caps.length > 0 };
}
