/**
 * The day line (backlog item 493): a neutral line through each List and Columns day's items, on a
 * card with to-do lists, which the to-do stylesheet draws as segments beside to-do rows and across
 * the gaps between items, never over an event's accent bar.
 *
 * `day_line` is read from the configuration as written, a layout's own value before the top
 * level's, as `lanes` is; a value that is none of `auto`, `true` and `false` counts as unwritten.
 * A card without lists never draws the line, whatever it says, so its configuration is never
 * touched here and draws exactly what it drew.
 *
 * While the line is drawn it brings two defaults and one gap, each only where the author wrote
 * nothing, read from the configuration as written rather than merged: List's date at the top of
 * its cell, the today indicator's vertical position measured within the date, and, on a card
 * whose events are tinted, a 4px `event_gap`. It overrides nothing written.
 */

import { type TodoSetup, resolveTodoSetup } from './todo-config';
import type * as Types from './types';
import { isConfigBlock } from '../utils/helpers';

/** The layouts that draw the line; Grid and Month ignore `day_line` (`VIEW_SCOPE`). */
const LINE_VIEWS: ReadonlySet<Types.EffectiveView> = new Set<Types.EffectiveView>([
  'list',
  'column',
]);

/** The gap a tinted card's events take while the line is drawn and `event_gap` is unwritten. */
export const TINTED_LINE_GAP = '4px';

/**
 * The class the line takes its stem form under, beside `day-line` (backlog items 539, 553): it
 * stays out of the events and joins only the to-dos, ring to ring. List and Columns take it while
 * their events are tinted; a Month day's rows always do.
 */
export const DAY_STEMS_CLASS = 'day-stems';

/**
 * The class a card takes while its lists put to-dos on its days (backlog item 619): a to-do's
 * ring in a lane is wider than an event's accent bar, and every lane and every day of a layout
 * drawing lanes starts later by what it reaches past, which the to-do stylesheet sets under it,
 * so the ring keeps from the line before it the room an event keeps.
 */
export const TODO_DAYS_CLASS = 'todo-days';

/**
 * The class a card takes beside {@link TODO_DAYS_CLASS} while its layout's events are tinted
 * (backlog item 864): an untinted event's washes start where a to-do's do, before its accent bar,
 * and a tinted one keeps its tint's box, which holds its bar, so the to-do stylesheet tells the two
 * apart by it.
 */
export const TINTED_DAYS_CLASS = 'todo-days-tinted';

/**
 * The class a Month day's rows take while the card's lists put to-dos on its days, the Day
 * Panel's and a narrow month's Day List's (backlog item 553): their bars and rings stand on one
 * axis of their own, every title past it, whether the line is drawn or not. The Day Panel's element
 * is shared by every card on a dashboard, and keeps the to-do stylesheet once a card with lists has
 * attached it, so its rows take the axis by this class rather than by being the panel's.
 */
export const DAY_AXIS_CLASS = 'day-axis';

/**
 * The classes a Month day's rows take, the Day Panel's and a narrow month's Day List's, its staged
 * copy too: none off the axis, as on a card without lists; else {@link DAY_AXIS_CLASS}, and where
 * the line is drawn its stem form whether tinted or not, since one day's rows need no line to say
 * which day they are, with `events-tinted` beside it while the rows' events are tinted, as on the
 * card.
 *
 * @param axis - Whether the rows stand on the to-do axis
 * @param line - Whether the line is drawn (`drawsDayLine` for List)
 * @param tinted - Whether the rows' events are tinted
 * @returns The classes, space-separated, or an empty string
 */
export function dayRowsClasses(axis: boolean, line: boolean, tinted: boolean): string {
  if (!axis) return '';
  if (!line) return DAY_AXIS_CLASS;
  const stems = `${DAY_AXIS_CLASS} day-line ${DAY_STEMS_CLASS}`;
  return tinted ? `${stems} events-tinted` : stems;
}

/**
 * The custom property the rows on the to-do axis take their event font size by as a length
 * ({@link eventSizeLength}).
 */
export const DAY_AXIS_EVENT_SIZE = '--todo-day-event-size';

/**
 * The custom property a lane takes the largest scale a to-do's ring is drawn at by, where a linked
 * calendar's `text_scale` is not 1 (`calendarDayScale`).
 */
export const DAY_AXIS_RING_SCALE = '--todo-day-ring-scale';

/**
 * The event font size as each keyword computes in a browser whose default size is 16px, which
 * `rem` follows; the relative steps as the ratio browsers take off their size table; the rest as
 * the parent's size, which a CSS-wide keyword and `math` keep for an event's title.
 */
const KEYWORD_LENGTHS: Readonly<Record<string, string>> = {
  'xx-small': '0.5625rem',
  'x-small': '0.625rem',
  small: '0.8125rem',
  medium: '1rem',
  large: '1.125rem',
  'x-large': '1.5rem',
  'xx-large': '2rem',
  'xxx-large': '3rem',
  larger: '1.2em',
  smaller: 'calc(1em / 1.2)',
  initial: '1rem',
  inherit: '1em',
  unset: '1em',
  revert: '1em',
  'revert-layer': '1em',
  math: '1em',
};

/**
 * An event font size as a length in the rows' own font (backlog item 553), which the Day Panel's
 * and the Day List's rows scale their to-do axis by where a box is not set in the event font: an
 * event's cell, a to-do's row. There a percentage is a share of a width and a keyword no length,
 * so `event_font_size: 150%` once took most of a row for its start padding. A percentage is the
 * same share of the rows' font, in em; a keyword the size it computes to; a length or a size
 * function as written, a percentage in it in em.
 *
 * @param size - The event font size, as the card writes it (`Config.toValidFontSize`)
 * @returns The length
 */
export function eventSizeLength(size: string): string {
  const value = size.replace(/\s*!important$/i, '').trim();
  return (
    KEYWORD_LENGTHS[value.toLowerCase()] ??
    value.replace(
      /(\d*\.?\d+(?:e[+-]?\d+)?)%/gi,
      (_, share: string) => `${+(Number(share) / 100).toPrecision(12)}em`,
    )
  );
}

/**
 * A `day_line` value, or undefined for one the card does not read.
 *
 * @param value - The value as written
 * @returns `auto`, `true` or `false`, or undefined
 */
export function dayLineValue(value: unknown): Types.DayLine | undefined {
  return value === 'auto' || value === true || value === false ? value : undefined;
}

/**
 * A layout's block as written: `list:` for List, `column:` for Columns.
 *
 * @param raw - The configuration as written
 * @param view - The layout
 * @returns The block, or undefined
 */
function blockOf(
  raw: Readonly<Record<string, unknown>>,
  view: Types.EffectiveView,
): Readonly<Record<string, unknown>> | undefined {
  const block = raw[view];
  return isConfigBlock(block) ? (block as Readonly<Record<string, unknown>>) : undefined;
}

/**
 * Whether the author wrote an option for a layout: in its block or at the top level.
 *
 * @param raw - The configuration as written
 * @param view - The layout
 * @param key - The option
 * @returns `true` where a value other than null stands for it
 */
function written(
  raw: Readonly<Record<string, unknown>>,
  view: Types.EffectiveView,
  key: string,
): boolean {
  const own = blockOf(raw, view)?.[key];
  return (own !== undefined && own !== null) || (raw[key] !== undefined && raw[key] !== null);
}

/**
 * `day_line` as a layout reads it: its block's value, else the top level's, else `auto`.
 *
 * @param raw - The configuration as written
 * @param view - The layout
 * @returns The value
 */
export function writtenDayLine(
  raw: Readonly<Record<string, unknown>>,
  view: Types.EffectiveView,
): Types.DayLine {
  return dayLineValue(blockOf(raw, view)?.day_line) ?? dayLineValue(raw.day_line) ?? 'auto';
}

/**
 * Whether a layout draws the day line on a card: List or Columns, on a card with lists, where
 * `day_line` is `true`, or `auto` and a list shows on calendar days. Decided per card, never per
 * day, so a day of events alone on such a card draws it too.
 *
 * @param raw - The configuration as written
 * @param view - The layout
 * @param setup - The card's to-do setup
 * @returns Whether it draws the line
 */
export function drawsDayLine(
  raw: Readonly<Record<string, unknown>>,
  view: Types.EffectiveView,
  setup: TodoSetup,
): boolean {
  if (!LINE_VIEWS.has(view) || setup.kind === 'none') return false;
  const value = writtenDayLine(raw, view);
  return value === 'auto' ? setup.onCalendarDays : value;
}

/**
 * The configuration a layout drawing the line draws with: the mark the renderers read
 * (`_dayLine`), anchoring the today indicator within the date where its position is unwritten, in
 * the layout's block or at the top level. A new object; the one handed in is never changed. The
 * values the line brings are laid over the top level before any layout resolves
 * ({@link rootDefaults}).
 *
 * @param config - The configuration resolved for the layout
 * @param raw - The configuration as written
 * @param view - The layout, List or Columns
 * @returns The configuration with the mark
 */
export function withDayLine(
  config: Types.Config,
  raw: Readonly<Record<string, unknown>>,
  view: Types.EffectiveView,
): Types.Config {
  const list = view === 'list';
  return {
    ...config,
    _dayLine: { anchorToday: list && !written(raw, view, 'today_indicator_position') },
  };
}

/** The options the line brings a value for where they are unwritten, at the top level. */
export const LINE_DEFAULT_KEYS = [
  'date_vertical_alignment',
  'event_gap',
  'today_indicator_position',
] as const;

/**
 * What the line brings, as top-level values where the top level writes nothing, which the card
 * lays over its configuration before any layout resolves and the editor shows as it shows any
 * top-level value; a layout's block resolves over them as over any other. List's date on top where
 * List draws the line, and on a card whose top level tints its events, a 4px gap where List or
 * Columns draws it.
 *
 * @param raw - The configuration as written
 * @param merged - The configuration merged over the defaults
 * @param setup - The card's to-do setup, its overlay frame's on the full-size card
 * @returns The values, none on a card that draws no line
 */
export function rootDefaults(
  raw: Readonly<Record<string, unknown>>,
  merged: Readonly<Types.Config>,
  setup: TodoSetup = resolveTodoSetup(raw, merged),
): Partial<Pick<Types.Config, 'date_vertical_alignment' | 'event_gap'>> {
  if (setup.kind === 'none') return {};
  const unwritten = (key: string) => raw[key] === undefined || raw[key] === null;
  const list = drawsDayLine(raw, 'list', setup);
  return {
    ...(list && unwritten('date_vertical_alignment') ? { date_vertical_alignment: 'top' } : {}),
    ...((list || drawsDayLine(raw, 'column', setup)) &&
    Number(merged.event_background_opacity) > 0 &&
    unwritten('event_gap')
      ? { event_gap: TINTED_LINE_GAP }
      : {}),
  };
}
