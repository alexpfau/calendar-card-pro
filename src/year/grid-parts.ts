/**
 * What the Planner and the months side by side have in common as grids of days: what a day is read
 * with, a month's name with what it opens and lists, and what a month had no room to name.
 */

import { html, nothing } from 'lit';

import type { PressedAt } from './grid-focus';
import type { YearLooks } from './looks';
import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import type { CalendarEventData, Config } from '../config/types';
import { type EventTapTarget, eventTapTarget } from '../rendering/activation';
import { monthCellName } from '../rendering/month';
import { keepsMouse, stopCardGesture } from '../rendering/toolbar';
import { sayHeld } from '../utils/label-names';
import { monthHeading } from '../utils/paging';
import * as Zone from '../utils/zone';

/** What a day's list holds. */
export interface DayHolds {
  readonly events: number;
  readonly todos: number;
  /** Its to-dos as the day's name says them: ", 2 to-dos". */
  readonly name: string;
  /** All of it in words, each owner's after their name (`sayHeld`). */
  readonly says: string;
}

/** What a grid's own parts run. */
export interface GridPress {
  key(ev: KeyboardEvent): void;
  focus(ev: FocusEvent): void;
  /** Opens a month in Month from its name, or undefined where that isn't offered. */
  month?(first: Date, keyboard: boolean, from: HTMLElement): void;
  /** Lists what had no row, or what one mark stands for; `at` is where a press on it was, whose day focus comes back to. */
  more(
    events: ReadonlyArray<CalendarEventData>,
    from: Date,
    days: number,
    pill: HTMLElement,
    at?: PressedAt,
  ): void;
}

/** What a grid is read with. */
export interface GridWords {
  readonly looks: YearLooks;
  readonly language: string;
  /** What stands between two things a day is read with. */
  readonly separator: string;
  /** What a pill says of so many events. */
  readonly more: (count: number) => string;
  /** The configuration its days are named with. */
  readonly config: Config;
  /** Whether no calendar failed, so that a day without events has none. */
  readonly sure: boolean;
  /** What a day says of itself until its list is counted. */
  readonly loading: string;
}

/** What a press on a mark is, in either grid. */
interface MarkPress {
  /** Whether it stands for several events, which a press lists. */
  readonly several: boolean;
  /** The event it opens, or undefined for several and where a press on an event does nothing. */
  readonly tap: EventTapTarget | undefined;
  /** The calendar it is from, where it is one event. */
  readonly source: string | undefined;
  readonly down: (ev: PointerEvent) => void;
  readonly click: (ev: MouseEvent) => void;
}

/**
 * What a press on a mark does in either grid, whatever else its day holds: it opens its event, or
 * lists all it stands for. Anywhere else on a day, on the icon of what repeats too, is a press on the
 * day.
 *
 * @param grid - The looks, and what a press runs
 * @param events - What happens once that day
 * @param day - The day's first moment
 * @returns It
 */
export function markPress(
  {
    looks,
    tappable,
    press,
  }: { readonly looks: YearLooks; readonly tappable: boolean; readonly press: GridPress },
  events: ReadonlyArray<CalendarEventData>,
  day: number,
): MarkPress {
  const several = events.length > 1;
  const [event] = events;
  return {
    several,
    tap: several ? undefined : eventTapTarget(event, looks.of(event).color, tappable),
    source: several ? undefined : event._entityId,
    down: (ev) => several && stopCardGesture(ev),
    click: (ev) => {
      if (!several) return;
      stopCardGesture(ev);
      press.more(events, new Date(day), 1, ev.currentTarget as HTMLElement, ev);
    },
  };
}

/** What found no room in a month, or is shaded there. */
interface Placed {
  readonly pills: ReadonlyArray<{ readonly events: ReadonlyArray<CalendarEventData> }>;
  readonly tints: ReadonlyArray<{
    readonly tint: { readonly event: CalendarEventData };
    readonly name?: unknown;
  }>;
}

/** A month's name. */
export interface MonthName {
  readonly first: Date;
  readonly days: number;
  /** The name as it stands there. */
  readonly text: string;
  /** Shaded days without a name, and with them the events behind its "+N more". */
  readonly unnamed: ReadonlyArray<CalendarEventData>;
  readonly hidden: ReadonlyArray<CalendarEventData>;
}

/** What the pieces of one event share: an event with the same words and days is still another. */
const sourceOf = (event: CalendarEventData): object => event._source ?? event;

/** Each event once, in whatever pieces its calendar's days leave it. */
export const eachOnce = (events: ReadonlyArray<CalendarEventData>): CalendarEventData[] =>
  [...new Map([...events].reverse().map((event) => [sourceOf(event), event])).values()].reverse();

/**
 * What a month's name says and lists.
 *
 * @param month - The month
 * @param text - Its name as it is drawn
 * @param placed - What stands on its days; undefined before anything does
 * @returns It
 */
export function monthName(
  { year, month, days }: YearMonth,
  text: string,
  placed: Placed | undefined,
): MonthName {
  const { pills, tints } = placed ?? { pills: [], tints: [] };
  const named = new Set(tints.flatMap(({ tint, name }) => (name ? [sourceOf(tint.event)] : [])));
  // They have their name on none of their days, as where weekends are left out.
  const unnamed = eachOnce(tints.map(({ tint }) => tint.event)).filter(
    (event) => !named.has(sourceOf(event)),
  );
  return {
    first: Zone.at(year, month, 1),
    days,
    text,
    unnamed,
    hidden: eachOnce([...pills.flatMap(({ events }) => events), ...unnamed]),
  };
}

/**
 * Whether a month's name is a button, which says the month's year too.
 *
 * @param grid - What a press runs
 * @param name - The name
 * @returns False where there is nothing to open or list
 */
export const isNameButton = (
  { press }: { readonly press: GridPress },
  { hidden }: Pick<MonthName, 'hidden'>,
): boolean => press.month !== undefined || hidden.length > 0;

/**
 * What a press on a month's name runs, wherever it stands.
 *
 * @param open - Opens a month in Month
 * @param first - The month's first day
 * @returns What hears the click
 */
export const opensMonth =
  (open: NonNullable<GridPress['month']>, first: Date) =>
  (ev: MouseEvent): void => {
    stopCardGesture(ev);
    open(first, ev.detail === 0, ev.currentTarget as HTMLElement);
  };

/** The names Space went down on. */
const spaceOn = new WeakSet<EventTarget>();

/**
 * A month's name, which opens the month where viewers can go to Month. Space on it lists what had no
 * row in the month, as each "+N more" does for its own days, which no key reaches.
 *
 * @param grid - The words, and what a press runs
 * @param name - The name
 * @param isCurrent - Whether the button says that it is today's month
 * @returns A button, or the name alone where there is nothing to open or list
 */
export function renderMonthName(
  {
    press,
    language,
    separator,
    more,
  }: Pick<GridWords, 'language' | 'separator' | 'more'> & { readonly press: GridPress },
  { first, days, text, hidden }: MonthName,
  isCurrent = false,
) {
  if (!isNameButton({ press }, { hidden })) return html`<b>${text}</b>`;
  const list = (from: HTMLElement) => press.more(hidden, first, days, from);
  const space = (ev: KeyboardEvent, run: (on: HTMLElement) => void) => {
    if (ev.key !== ' ' || !hidden.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    run(ev.currentTarget as HTMLElement);
  };
  return html`<button
    class="year-month-name"
    type="button"
    tabindex="-1"
    aria-current=${isCurrent ? 'date' : nothing}
    aria-label=${[monthHeading(first, language), hidden.length ? more(hidden.length) : '']
      .filter(Boolean)
      .join(separator)}
    .calendarCardYearMonth=${first.getTime()}
    @pointerdown=${keepsMouse}
    @keydown=${(ev: KeyboardEvent) => space(ev, (on) => spaceOn.add(on))}
    @keyup=${(ev: KeyboardEvent) => space(ev, (on) => spaceOn.delete(on) && list(on))}
    @click=${
      press.month
        ? opensMonth(press.month, first)
        : (ev: MouseEvent) => {
            stopCardGesture(ev);
            list(ev.currentTarget as HTMLElement);
          }
    }
  >
    <b>${text}</b>
  </button>`;
}

/**
 * "+1" by a month's name, for shaded days whose name found no room. A key lists them too.
 *
 * @param grid - What a press runs
 * @param name - The month's name
 * @returns It, or nothing where each has its name
 */
export function renderUnnamed(
  { press }: { readonly press: GridPress },
  { first, days, unnamed }: MonthName,
) {
  if (!unnamed.length) return nothing;
  return html`<span
    class="year-unnamed"
    aria-hidden="true"
    @pointerdown=${keepsMouse}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      // The month's name lists them for a key, so focus comes back there.
      const badge = ev.currentTarget as HTMLElement;
      const name = badge.closest('.year-name, .columns-name')?.querySelector<HTMLElement>('button');
      press.more(unnamed, first, days, name ?? badge);
    }}
    >+${unnamed.length}</span
  >`;
}

/**
 * What a day is read with: its date, how much its list holds and what that is, each owner's after
 * their name. Until the list is counted it says so, and what the year draws of the day.
 *
 * @param words - What it is read with
 * @param plan - Its month
 * @param holds - What the lists of the month's days hold; undefined until they are counted
 * @param day - The day of the month
 * @returns The name
 */
export function dayName(
  { language, separator, config, sure, loading, looks }: GridWords,
  { month, runs, tints, days }: MonthPlan,
  holds: ReadonlyArray<DayHolds> | undefined,
  day: number,
): string {
  const listed = holds?.[day - 1];
  const date = Zone.at(month.year, month.month, day);
  // That nothing is on a day can be said only where every calendar answered.
  const count = listed && (listed.events > 0 || sure) ? listed.events : undefined;
  const name = monthCellName(date, count, language, config);
  if (listed) return [name + listed.name, listed.says].filter(Boolean).join(separator);
  const { once, repeats } = days[day - 1] ?? { once: [], repeats: [] };
  const drawn = [
    ...[...tints, ...runs]
      .filter(({ from, to }) => from <= day && day <= to)
      .map(({ event }) => event),
    ...once,
    ...repeats,
  ].map((event) => ({ ...looks.of(event).by, title: event.summary ?? '' }));
  return [name, loading, sayHeld(drawn, separator)].filter(Boolean).join(separator);
}
