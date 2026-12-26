/**
 * What fits side by side in a day column: how wide the `+N` strip is drawn, and what an event and the
 * count need to be read.
 *
 * `layoutLanes` and `layoutCascade` in `grid.ts` take the strip's width as a percentage of
 * the day column and know nothing else about it, because that module deliberately knows no
 * pixels. But what the strip has to hold is a count such as `+3` in the label's font, and
 * that is a length in pixels: a share fixed in advance is too narrow for the count in a week
 * of narrow columns, and far wider than it in a card showing one day. So the host measures
 * the column and the fonts after a render, and this module turns the measurement into the
 * share — the arrangement `grid-cascade-threshold.ts` uses for the cascade's threshold.
 *
 * 🚨 Nothing here may be read off the events drawn. Which of them are drawn is decided with it, so
 * one hidden for want of room would change what the next draw is decided by, and the card could hide
 * and show it without end. The column, its height and the fonts are the same whatever it holds, and
 * all else comes from the events' own data, those that end up hidden included.
 */

import { type Probe, SCALE_PROBE_CLASS } from './grid-cascade-threshold';

/** The strip at the default 12px label: room for a two-digit count, its border and gaps. */
export const OVERFLOW_STRIP_PX = 28;

/** The label size {@link OVERFLOW_STRIP_PX} was chosen at: the default `time_font_size`. */
const BASE_LABEL_FONT_PX = 12;

/** What the host measures of a day column; see {@link measureOverlapScale}. */
export interface OverlapScale {
  /** Width of one day column, in CSS pixels. */
  readonly dayPx: number;

  /** Height of one minute. */
  readonly minutePx: number;

  /** The event titles' font size, before a calendar's `text_scale`. */
  readonly titlePx: number;

  /** The `+N` label's font size. */
  readonly labelPx: number;

  /** The width of its plus sign, and of a digit. */
  readonly signPx: number;
  readonly digitPx: number;
}

/**
 * Convert a measured scale into the strip's preferred width, as a percentage of the day
 * column.
 *
 * The strip widens with a label drawn larger than the default, and never narrows below
 * {@link OVERFLOW_STRIP_PX}. `overflowStripWidth` in `grid.ts` then bounds it by the region
 * it sits in, so this is a preference rather than a promise.
 *
 * @param scale - The measured scale
 * @returns The share to lay out with
 */
export function overflowStripPct(scale: Pick<OverlapScale, 'dayPx' | 'labelPx'>): number {
  const stripPx = OVERFLOW_STRIP_PX * Math.max(1, scale.labelPx / BASE_LABEL_FONT_PX);

  return (stripPx / scale.dayPx) * 100;
}

/** What the sign and a digit are of the font size, where a page without layout measures neither. */
const GLYPH_EM = 0.6;

/**
 * Measure what overlapping events are shared out by.
 *
 * A hidden probe in one day column, taken out again before returning: one column stands for all of
 * them, because the day tracks share the width equally. Layout pixels (`clientWidth`, computed
 * styles), never `getBoundingClientRect`, so a transformed card compares like with like.
 *
 * @param root - The card's render root
 * @param minutes - How many minutes a column shows
 * @returns The scale, or `null` where no grid is laid out
 */
export function measureOverlapScale(root: ParentNode, minutes: number): OverlapScale | null {
  const probe = overlapProbe(root, minutes);
  try {
    return probe?.read() ?? null;
  } finally {
    probe?.remove();
  }
}

/**
 * {@link measureOverlapScale}, in two steps, so another probe can share its layout.
 *
 * @param root - What the grid is drawn in
 * @param minutes - The minutes a day column covers
 * @returns The probe, in place, or null where there is no grid
 */
export function overlapProbe(root: ParentNode, minutes: number): Probe<OverlapScale | null> | null {
  const body = root.querySelector<HTMLElement>('.grid-day-body');
  if (!body || !(minutes > 0)) return null;

  const probe = document.createElement('div');
  probe.className = SCALE_PROBE_CLASS;
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:absolute;visibility:hidden;pointer-events:none;inset-inline-start:0;top:0;' +
    'width:max-content;white-space:nowrap;font-size:var(--calendar-card-font-size-event);';
  // Eight digits, so that a rounded width is right to an eighth of a pixel.
  const [sign, digits] = ['+', '+88888888'].map((text) => {
    const label = document.createElement('div');
    label.style.cssText = 'width:max-content;font-size:var(--calendar-card-font-size-time);';
    label.textContent = text;
    probe.appendChild(label);
    return label;
  });
  body.appendChild(probe);

  const read = (): OverlapScale | null => {
    if (body.clientWidth <= 0) return null;
    const fontOf = (part: Element) => Number.parseFloat(getComputedStyle(part).fontSize);
    const titlePx = fontOf(probe);
    const labelPx = fontOf(sign);
    if (!(titlePx > 0) || !(labelPx > 0)) return null;
    return {
      dayPx: body.clientWidth,
      minutePx: body.clientHeight / minutes,
      titlePx,
      labelPx,
      signPx: sign.offsetWidth || GLYPH_EM * labelPx,
      digitPx: (digits.offsetWidth - sign.offsetWidth) / 8 || GLYPH_EM * labelPx,
    };
  };
  return { read, remove: () => probe.remove() };
}

/** What a strip has beside its count: its border, and a pixel of air. */
const COUNT_AROUND_PX = 4;

/**
 * The width a strip needs to hold its whole count.
 *
 * @param scale - The measured scale
 * @param count - How many events it stands for
 * @returns The width, in pixels
 */
export function countWidthPx(scale: OverlapScale, count: number): number {
  return Math.ceil(scale.signPx + String(count).length * scale.digitPx) + COUNT_AROUND_PX;
}

/** The least a block is drawn at, and what of it is no text: the gaps, and its padding. */
const LEAST_BLOCK_PX = 14;
const BLOCK_AROUND_PX = 7;

/** A line of a title, in its font size, and the smallest size one is reduced to. */
const LINE_EM = 1.2;
const LEAST_FONT_PX = 10;

/**
 * What a title takes across, in its font size: a letter and an ellipsis, beside what a block of one
 * line keeps free, or in one with a line of its own, where the letters may break.
 */
const TITLE_EM = { beside: 1.9, alone: 2.3 } as const;
const BESIDE_AROUND_PX = 12;

/** What a title drawn smaller asks for beyond that, as its size is a whole step below. */
const REDUCED_PX = 5;

/**
 * The narrowest block that shows any of its title: as `grid-title-fit.ts` fits one, in a block of one
 * line beside the avatar or the label, smaller where the block is lower than a line, else under them.
 *
 * @param font - The title's font size
 * @param heightPx - How tall the event is
 * @param leadEm - How much stands before the title on its line, in its font size
 * @returns The width, in pixels
 */
export function titleWidthPx(font: number, heightPx: number, leadEm: number): number {
  const room = Math.max(LEAST_BLOCK_PX, heightPx) - BLOCK_AROUND_PX;
  if (room >= 2 * LINE_EM * font) return TITLE_EM.alone * font;
  const drawn = Math.min(font, Math.max(LEAST_FONT_PX, room / LINE_EM));
  const around = BESIDE_AROUND_PX + (drawn < font ? REDUCED_PX : 0);
  return around + (TITLE_EM.beside + leadEm) * drawn;
}
