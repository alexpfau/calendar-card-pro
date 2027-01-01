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

/** Month and Day keep their year at every width. */
export const TITLE_STEPS = [
  { month: 'long', mode: 'full' },
  { month: 'short', mode: 'full' },
  { month: 'short', mode: 'brief' },
  { month: 'short', mode: 'icon' },
] as const satisfies ReadonlyArray<HeadingStep>;

/** Fit a shared title independently of the controls only one endpoint draws. */
export function titleStep(
  row: number,
  months: Readonly<Record<'long' | 'short', number>>,
  modes: Readonly<Record<ModeForm, number>>,
  fixed: number,
): (typeof TITLE_STEPS)[number] & { readonly budget: number } {
  const step =
    TITLE_STEPS.find(({ month, mode }) => months[month] + modes[mode] + fixed <= row) ??
    TITLE_STEPS[3];
  return { ...step, budget: Math.max(0, row - modes[step.mode] - fixed) };
}

/**
 * The same for a day by its name, which is a date without its year too: that goes before the button
 * gives up anything, so turning from day to day, into another year too, never changes the button.
 */
export const DAY_STEPS: ReadonlyArray<HeadingStep> = [
  { month: 'long', mode: 'full' },
  { month: 'short', mode: 'full' },
  { month: 'bare', mode: 'full' },
  { month: 'bare', mode: 'brief' },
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
  /** The ways to share the row, {@link HEADING_STEPS} unless given. */
  readonly steps?: ReadonlyArray<HeadingStep>;
}

/**
 * The row's width from which each way fits.
 *
 * @param parts - What the row's parts measured
 * @returns A width per step
 */
export function headingFits({
  months,
  modes,
  rest,
  tight,
  steps = HEADING_STEPS,
}: HeadingParts): number[] {
  return steps.map(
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
 * @param steps - The ways they are of
 * @returns The step, and whether even the last one is too wide, so the controls stand below
 */
export function headingStep(
  widthPx: number,
  fits: ReadonlyArray<number>,
  steps = HEADING_STEPS,
): HeadingStep & { readonly wraps: boolean } {
  const at = fits.findIndex((from) => widthPx >= from);
  return { ...steps[at < 0 ? steps.length - 1 : at], wraps: at < 0 };
}

/** What the row holds while a day or a month is open inside the card, in CSS pixels. */
export interface OpenedRow {
  /** The widest date in each form. */
  readonly months: Readonly<Record<HeadingForm, number>>;
  /** The mode button in each form and the gap after it, or 0 without one. */
  readonly modes: Readonly<Record<ModeForm, number>>;
  /** Everything else the row holds, as in {@link HeadingParts}. */
  readonly rest: number;
  /** The arrows and the gap before them, which `rest` counts too. */
  readonly nav: number;
  /** What a day says beside its date, or 0. */
  readonly facts: number;
  /** All the filter's chips and the gaps around them, drawn or folded, or 0 where it has none. */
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

/**
 * The form an opened day's mode button takes beside that title, which is planned for every mode's button
 * and not for what else the row holds: the first from the planned one on that lets the way back stand in
 * the row too, which is worth its words but not its name, or else the first that leaves the month whole.
 *
 * @param planned - The form the title is planned with
 * @param spareBeside - What the row leaves beside the title and the button in a form
 * @param arrow - What the way back takes at the least
 * @returns The form
 */
export function dayMode(
  planned: ModeForm,
  spareBeside: (mode: ModeForm) => number,
  arrow: number,
): ModeForm {
  const forms = (['full', 'brief', 'icon'] as const).slice({ full: 0, brief: 1, icon: 2 }[planned]);
  return (
    forms.find((mode) => mode !== 'icon' && spareBeside(mode) >= arrow) ??
    forms.find((mode) => spareBeside(mode) >= 0) ??
    'icon'
  );
}

/** How the way back stands beside the title Month and Day share. */
export interface BesideTitle {
  /** Whether it names its month short. */
  readonly short: boolean;
  /** Whether it is its arrow alone. */
  readonly brief: boolean;
  /** Whether it gives up the line that sets it off from the mode button. */
  readonly unlined: boolean;
  /** Whether it stands under the title, in a row of its own. */
  readonly wraps: boolean;
  /** What is left for what stands beside the month. */
  readonly over: number;
}

/**
 * Takes the way back into the row of the title, whose form it never changes: in words, in a short
 * month's, as its arrow, without the line after it, and last under the title.
 *
 * @param spare - What the title and the other controls leave
 * @param back - The way back
 * @param line - What the line takes that its arrow's width leaves out, or 0 where it has none
 * @param short - The same with a short month, where it names one
 * @returns How it stands
 */
export function besideTitle(
  spare: number,
  back: WayBackWidths,
  line: number,
  short?: WayBackWidths,
): BesideTitle {
  const says = { short: false, brief: false, unlined: false, wraps: false };
  if (spare >= back.lined) return { ...says, over: spare - back.lined };
  if (short && spare >= short.lined) {
    return { ...says, short: true, over: spare - short.lined };
  }
  const over = spare - back.arrow;
  if (over >= line) return { ...says, brief: true, over: over - line };
  if (over >= 0) return { ...says, brief: true, unlined: true, over };
  return { ...says, brief: true, wraps: true, over: 0 };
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
  /** Whether the widest day takes two lines over them, which every day then keeps. */
  readonly doubled?: boolean;
  /**
   * What the shortest date, the mode button and the way back leave over, below 0 where they don't fit.
   * What stands beside the date has it first, and the chips have what that leaves.
   */
  readonly over: number;
}

/**
 * How much of a row gave way to the way back, for one of its names to be weighed against a shorter one.
 *
 * @param step - How the row takes it in
 * @returns The more, the higher
 */
export function givesUp({ month, alone, brief, tight, wraps }: OpenedStep): number {
  const date = { long: 0, short: 1, bare: 2 }[month];
  // An arrow says less than any word.
  return date + [alone, brief, brief, tight, wraps].filter(Boolean).length;
}

/**
 * How a row this wide takes the way back in, always as a button in the line of the arrows. What
 * gives way, in turn: the date's long form, the filter's chips, which scroll and then fold, what a day
 * says beside its date, the mode button, the spacing, and last the button's words. All of it is taken
 * from the one room `over`, whatever is drawn, so nothing that gave way comes back in a narrower row.
 * Every step is taken by the widest date there is, without the year a day of another one has, so turning
 * from day to day never moves the button or changes it. Where not even the arrow fits, the controls
 * stand under the date, which has a line to itself then, and the button its words. A day too wide for
 * that line goes on in a second, and every day keeps two, so turning never moves the controls up either.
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
  const { months, tight } = row;
  const room = widthPx - row.rest;
  const shortest = day ? 'bare' : 'short';
  const least = months[shortest];
  const over = room - least - row.modes.full - back.lined;
  const holds = (month: HeadingForm) => over >= months[month] - least + row.facts + row.chips;
  const step = (more: Partial<OpenedStep> = {}): OpenedStep => ({
    month: holds('long') ? 'long' : holds('short') ? 'short' : shortest,
    alone: true,
    brief: false,
    tight: false,
    wraps: false,
    over,
    ...more,
  });
  if (lined && over >= 0) return step({ alone: false });
  if (room >= least + back.words) return step();
  if (room >= least + back.words - tight) return step({ tight: true });
  if (room >= least + back.arrow) return step({ brief: true });
  const closed = { brief: true, tight: tight > 0 };
  if (room >= least + back.arrow - tight) return step(closed);
  if (room >= months.bare + back.arrow - tight) return step({ ...closed, month: 'bare' });
  const line = room + row.nav;
  return step({
    wraps: true,
    brief: line < back.words + row.nav,
    ...(line < least && { month: 'bare', tight: tight > 0, doubled: day }),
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
