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
