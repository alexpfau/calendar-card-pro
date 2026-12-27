/**
 * How the heading row shares its width between the date and the mode button: which form each takes,
 * from the widths they were measured at.
 *
 * The date gives way first, to its short month; then the button, which drops what its name can spare
 * and then draws its mode's pictogram, the spacing around it closing up. The year goes last of all,
 * since a month without one names no month, and only from a month too wide for it: every other step
 * is taken by the year's widest month, so paging moves no control, and leaving out a year moves none.
 * A row too narrow for that puts its controls under the date. Without a mode
 * button the date gives way the same, its button counted as nothing.
 */

import type { HeadingForm } from './paging';
import type { ModeForm } from '../rendering/mode-menu';

/** One way to share the row. */
export interface HeadingStep {
  readonly month: HeadingForm;
  readonly mode: ModeForm;
}

/** Every way, from the widest. */
export const HEADING_STEPS: ReadonlyArray<HeadingStep> = [
  { month: 'long', mode: 'full' },
  { month: 'short', mode: 'full' },
  { month: 'short', mode: 'brief' },
  { month: 'short', mode: 'icon' },
  { month: 'bare', mode: 'icon' },
];

/** What the row's parts measured, in CSS pixels. */
export interface HeadingParts {
  /** The widest month of the year, in each form. */
  readonly months: Readonly<Record<HeadingForm, number>>;
  /** The button, in each form. */
  readonly modes: Readonly<Record<ModeForm, number>>;
  /** Everything else the row holds: its padding, the arrows and the gaps. */
  readonly rest: number;
  /** What the gaps give up beside the button's pictogram. */
  readonly tight: number;
}

/**
 * The row's width from which each way fits.
 *
 * @param parts - What the row's parts measured
 * @returns A width per step of {@link HEADING_STEPS}
 */
export function headingFits({ months, modes, rest, tight }: HeadingParts): number[] {
  return HEADING_STEPS.map(
    ({ month, mode }) => months[month] + modes[mode] + rest - (mode === 'icon' ? tight : 0),
  );
}

/**
 * The same for the month a page names, which keeps its year for as long as it fits itself.
 *
 * @param fits - From {@link headingFits}
 * @param spare - How much narrower than the year's widest that month is, in its short form
 * @returns A width per step
 */
export function fitsNaming(fits: ReadonlyArray<number>, spare: number): number[] {
  const last = HEADING_STEPS.length - 2;
  return fits.map((from, step) => (step === last ? from - spare : from));
}

/**
 * The way a row this wide takes.
 *
 * @param widthPx - The row's width
 * @param fits - From {@link headingFits}, or {@link fitsNaming}
 * @returns The step, and whether even the last one is too wide, so the controls stand below
 */
export function headingStep(
  widthPx: number,
  fits: ReadonlyArray<number>,
): HeadingStep & { readonly wraps: boolean } {
  const at = fits.findIndex((from) => widthPx >= from);
  return { ...HEADING_STEPS[at < 0 ? HEADING_STEPS.length - 1 : at], wraps: at < 0 };
}

/** What the row holds while a day or a month is open inside the card, in CSS pixels. */
export interface OpenedRow {
  /** The widest date in each form. */
  readonly months: Readonly<Record<HeadingForm, number>>;
  /** The mode button in full and the gap after it, or 0 without one. */
  readonly mode: number;
  /** Everything else the row holds, as in {@link HeadingParts}. */
  readonly rest: number;
  /** The arrows and the gap before them, which `rest` counts too. */
  readonly nav: number;
  /** All the filter's chips and the gaps around them, which the date's long form gives way to, or 0. */
  readonly chips: number;
  /** What the gaps give up where the row closes up. */
  readonly tight: number;
}

/** The way back, with the gap after it: its words beside a mode button and on their own, its arrow. */
export interface WayBackWidths {
  readonly lined: number;
  readonly words: number;
  readonly arrow: number;
}

/** How a row shares its width with the way back. */
export interface OpenedStep {
  readonly month: HeadingForm;
  /** Whether the way back stands in the mode button's place. */
  readonly alone: boolean;
  /** Whether it is its arrow alone. */
  readonly brief: boolean;
  /** Whether the spacing around it closes up. */
  readonly tight: boolean;
  /** Whether the controls stand under the date. */
  readonly wraps: boolean;
}

/**
 * How a row this wide takes the way back in, always as a button in the line of the arrows. What
 * gives way, in turn: the date's long form, the filter's chips, which are never counted and scroll or
 * fold in what is left, the mode button, the spacing, and last the button's words. What stands beside the date has only what is
 * over (`.day-facts`). Every step is taken by the widest date there is, without the year a day of
 * another one has, so turning from day to day never moves the button or changes it. Where not even the
 * arrow fits, the controls stand under the date, as they do beside a mode button.
 *
 * @param widthPx - The row's width
 * @param row - What it holds
 * @param back - The way back
 * @param day - Whether a day is open, rather than a month, which keeps its year for as long as it can
 * @param lined - Whether it may stand beside the mode button's place, set off by a line
 * @returns The step
 */
export function openedStep(
  widthPx: number,
  row: OpenedRow,
  back: WayBackWidths,
  day: boolean,
  lined: boolean,
): OpenedStep {
  const { months, mode, chips, tight } = row;
  const room = widthPx - row.rest;
  // Beside the chips a month is always named in full.
  const shortest = day ? 'bare' : chips > 0 ? 'long' : 'short';
  const step = (free: number, over: Partial<OpenedStep> = {}): OpenedStep => ({
    month: free >= months.long ? 'long' : free >= months.short ? 'short' : shortest,
    alone: true,
    brief: false,
    tight: false,
    wraps: false,
    ...over,
  });
  const least = months[shortest];
  if (lined && room >= least + mode + back.lined) {
    return step(room - chips - mode - back.lined, { alone: false });
  }
  if (room >= least + back.words) return step(room - chips - back.words);
  if (room >= least + back.words - tight) return step(room - back.words + tight, { tight: true });
  if (room >= least + back.arrow) return step(room - back.arrow, { brief: true });
  const closed = { brief: true, tight: tight > 0 };
  if (room >= least + back.arrow - tight) return step(room - back.arrow + tight, closed);
  if (room >= months.bare + back.arrow - tight) return step(0, { ...closed, month: 'bare' });
  const line = room + row.nav;
  return step(line, {
    wraps: true,
    brief: line < back.words + row.nav,
    ...(line < least && { month: 'bare', tight: tight > 0 }),
  });
}

/**
 * How wide a measured set of dates is. The browser lays them over one another, so a set is as wide
 * as its widest; a day's holds each weekday in one month and each month on one weekday
 * (`Paging.dayHeadings`), and the widest weekday may meet the widest month in none of them.
 *
 * @param probe - The set, laid out
 * @param widthOf - Reads a width in the card's own pixels
 * @param day - Whether it is of days
 * @returns The width of the widest date there can be
 */
export function probeWidth(
  probe: Element,
  widthOf: (part: Element) => number,
  day: boolean,
): number {
  const width = widthOf(probe);
  if (!day) return width;
  const dates = [...probe.children].map(widthOf);
  const widest = Math.max(...dates.slice(0, 7)) + Math.max(...dates.slice(7)) - dates[0];
  return width + Math.max(0, widest - Math.max(...dates) || 0);
}
