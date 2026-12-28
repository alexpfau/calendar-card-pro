/**
 * List's days side by side in columns: List's own rows, as List draws them, in one flat run in
 * reading order, which a flex box wraps into columns at the breaks between them.
 *
 * Flat, so the days stay the elements they are when a column's worth of them moves on, and a card
 * that goes back to one column keeps every one. Only a day that is divided differently draws some of
 * its rows anew. The breaks fill a whole line of the box each, so where a column starts is decided
 * here and never by what fits (`list-columns-controller.ts` says where).
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';

import type * as Activation from './activation';
import type { RunEdge } from './list-days';
import { type ListDayLead, listDayLead, renderDay } from './render';
import { todoLeaves } from './todo-seam';
import { stopCardGesture } from './toolbar';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import { eventIdentity, eventKey } from '../utils/event-key';
import * as FormatUtils from '../utils/format';
import * as Paging from '../utils/paging';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** A run of one day's rows in a column, and whether its one item is taller than the column. */
export interface DrawnPart {
  /** The day, by its place among those drawn. */
  readonly day: number;
  readonly from: number;
  readonly to: number;
  /** The most the part may take, where its one item is cut to it. */
  readonly cutPx?: number;
}

/** What lies past the days drawn at one end, where they scroll on: a line in a column of theirs. */
export interface EdgeNote extends RunEdge {
  /** The column it stands in, by its number. */
  readonly column: number;
  /** The outermost day looked at. */
  readonly day: Date;
}

/** What the list draws of its columns. */
export interface ListColumnsDraw {
  /** The columns; one run of every day where there are none, or none yet. */
  readonly columns: ReadonlyArray<readonly DrawnPart[]>;
  /** Whether they stand side by side. */
  readonly beside: boolean;
  /** Whether they scroll sideways. */
  readonly scrolls: boolean;
  /** The days they stand for, in order: those that draw a row. */
  readonly days: Types.EventsByDay[];
  /** Where they scroll on without an end (`list-run.ts`). */
  readonly run?: {
    /** The number of the first column. */
    readonly from: number;
    /** The days a List would start with, by their dates, and the one it would name above each. */
    readonly starts: ReadonlyMap<string, Date>;
    readonly before?: EdgeNote;
    readonly after?: EdgeNote;
  };
}

/** What each of the days takes from the card. */
export interface ListColumnsContext {
  readonly config: Types.Config;
  readonly language: string;
  readonly weatherForecasts?: Types.WeatherForecasts;
  readonly hass?: Types.Hass | null;
  readonly eventsTappable: boolean;
  readonly dayAdd?: Activation.DayAddButtons;
  /** A day in the month the toolbar's heading names right above the list. */
  readonly headingMonth?: Date;
  /** Opens an item's details, for one drawn cut. */
  readonly openEvent: (event: Types.CalendarEventData, button: HTMLElement) => void;
  /** What to say of calendars that failed next to the days drawn, and asking for them again. */
  readonly failed?: (ids: ReadonlyArray<string>) => {
    readonly names: string;
    readonly retry: () => void;
  };
}

/**
 * How many rows a list day draws: its events and its to-dos, and one beside the date of a day held
 * for what its date says of the to-dos alone. A day whose events a limit has all left out draws none,
 * and no date either.
 *
 * @param day - The day
 * @returns The rows
 */
export function dayRowCount(day: Types.EventsByDay): number {
  const leaves = todoLeaves(day.todos);
  const events = day.events.length;
  return leaves ? Math.max(1, events + leaves.count(day.todos)) : events;
}

/** What one of a list day's rows draws: an event, a to-do by its key, or neither. */
function dayRowAt(
  day: Types.EventsByDay,
  row: number,
): Types.CalendarEventData | string | undefined {
  const leaves = todoLeaves(day.todos);
  const at = leaves ? leaves.rowAt(day.todos, day.events, row) : row;
  return typeof at === 'number' ? day.events[at] : at;
}

/**
 * What one of a list day's rows draws, as a key that holds while others come and go around it.
 *
 * @param day - The day
 * @param row - The row, counted from the day's first
 * @returns The key, or undefined where the row draws neither an event nor a to-do
 */
export function dayRowKey(day: Types.EventsByDay, row: number): string | undefined {
  const drawn = dayRowAt(day, row);
  return typeof drawn === 'object' ? eventKey(drawn) : drawn;
}

/**
 * Which event one of a list day's rows draws, whatever its title says now.
 *
 * @param day - The day
 * @param row - The row, counted from the day's first
 * @returns Its identity, or undefined for a to-do and for an event without an id
 */
export function dayRowIdentity(day: Types.EventsByDay, row: number): string | undefined {
  const drawn = dayRowAt(day, row);
  return typeof drawn === 'object' ? eventIdentity(drawn) : undefined;
}

/** A row by the day it belongs to and its place there, which another arrangement still holds. */
export interface RowPlace {
  /** The day's date, `YYYY-MM-DD`. */
  readonly day: string;
  readonly row: number;
  /** What it draws, which it follows as others come in before it (`dayRowKey`). */
  readonly key?: string;
  /** Which event that is, which it follows where its title was edited (`dayRowIdentity`). */
  readonly identity?: string;
}

/**
 * The row of a day that a place names: the one drawing what it did, else the one event of the day that
 * is the same under another title, else the one at its place.
 */
export function rowOf(day: Types.EventsByDay, { row, key, identity }: RowPlace): number {
  const count = dayRowCount(day);
  const last = count - 1;
  if (key === undefined || dayRowKey(day, row) === key) return Math.min(row, last);
  for (let at = 0; at <= last; at += 1) if (dayRowKey(day, at) === key) return at;
  const same =
    identity === undefined
      ? []
      : Array.from({ length: count }, (_, at) => at).filter(
          (at) => dayRowIdentity(day, at) === identity,
        );
  return same.length === 1 ? same[0] : Math.min(row, last);
}

/**
 * A list day's date, which stays the day's own whatever comes first on it: `timestamp` is its first
 * event's moment.
 *
 * @param day - The day
 * @returns Its date, `YYYY-MM-DD`
 */
export const dayKey = (day: Types.EventsByDay): string =>
  FormatUtils.getLocalDateKey(new Date(day.timestamp));

/** One of the run's items, with the key it keeps from one draw to the next. */
type Item =
  | {
      readonly key: string;
      readonly part: DrawnPart;
      /** Whether it starts or ends a column, and whether the page opens inside its day. */
      readonly top: boolean;
      readonly bottom: boolean;
      readonly opens: boolean;
    }
  | { readonly key: string; readonly foot: Types.EventsByDay; readonly column: number }
  | { readonly key: string; readonly note: EdgeNote; readonly earlier: boolean }
  | { readonly key: string };

/** The line under a column that says its last day goes on in the next, read with the whole date. */
function renderFoot(
  day: Types.EventsByDay,
  column: number,
  { language, hass }: ListColumnsContext,
): TemplateResult {
  const strings = Localize.getTranslations(language);
  const date = new Date(day.timestamp);
  const says = (name: string) =>
    TextDirection.inLanguageDirection(
      strings.dayContinues.replace('{day}', name),
      TextDirection.languageMark(language, hass),
    );
  return html`<div class="list-foot" data-column=${column}>
    <span class="label-name">${says(Paging.longDayName(date, language))}</span>
    <span aria-hidden="true">${says(strings.daysOfWeek[Zone.day(date)])} ›</span>
  </div>`;
}

/**
 * What lies past the days at one end: that more are on their way, that none came for a long time, as
 * far as was looked and no further, or which calendars failed.
 *
 * @param note - What lies there, and the outermost day looked at
 * @param earlier - Whether that is before the days
 * @param context - The card's language, and what to say of calendars that failed
 * @returns The line
 */
export function renderNote(
  { edge, failed: ids, day }: RunEdge & Pick<EdgeNote, 'day'>,
  earlier: boolean,
  { language, hass, failed }: Pick<ListColumnsContext, 'language' | 'hass' | 'failed'>,
): TemplateResult {
  const strings = Localize.getTranslations(language);
  const says = (text: string) =>
    TextDirection.inLanguageDirection(text, TextDirection.languageMark(language, hass));
  const failure = edge === 'failed' ? failed?.(ids) : undefined;
  if (failure) {
    return html`<div class="list-note">
      <span>${says(`${strings.loadFailed} ${failure.names}`)}</span>
      <button
        type="button"
        class="list-retry"
        @pointerdown=${stopCardGesture}
        @click=${(ev: MouseEvent) => {
          ev.stopPropagation();
          failure.retry();
        }}
      >
        ${strings.retry}
      </button>
    </div>`;
  }
  const month = Paging.monthHeading(day, language);
  const ended = (earlier ? strings.noEventsSince : strings.noEventsUntil).replace('{month}', month);
  return html`<div class="list-note">${says(edge === 'ended' ? ended : strings.loading)}</div>`;
}

/**
 * What stands above a day where the days scroll on. One a List would start with has what a List's first
 * day has, whichever days come in before it. A month is named by itself and its year, which no date
 * says: the first of another year than the day before it, or than the heading names, and on a card whose
 * dates don't name their month every other one too, since the next day may be months away.
 */
function runDayLead(
  days: Types.EventsByDay[],
  at: number,
  starts: ReadonlyMap<string, Date>,
  top: boolean,
  { config, language, hass }: ListColumnsContext,
): ListDayLead {
  const day = days[at];
  const date = new Date(day.timestamp);
  const start = starts.get(dayKey(day));
  const before = days[at - 1] as Types.EventsByDay | undefined;
  const from = start ?? (before && new Date(before.timestamp));
  if (!from) return listDayLead([day, day], 1, config, language, hass, undefined, false, true);
  const isNewYear = Zone.year(date) !== Zone.year(from);
  const says = isNewYear || (!config.show_month && Zone.month(date) !== Zone.month(from));
  const drawn = says
    ? {
        ...config,
        month_separator_label: true,
        // Where the author draws no rule there, one as quiet as those between the columns.
        ...(ViewConfig.isZeroLength(config.month_separator_width) && {
          month_separator_width: '1px',
          month_separator_color: 'var(--divider-color)',
          month_separator_label_color: 'var(--secondary-text-color)',
        }),
      }
    : config;
  if (start) return listDayLead([day], 0, drawn, language, hass, says ? undefined : start);
  // By its number alone the same month of another year would be no other.
  const other = isNewYear ? { ...before!, monthNumber: NaN } : before!;
  return listDayLead([other, day], 1, drawn, language, hass, undefined, false, top);
}

/** A part of a day, or a whole one, with what stands above it. */
function renderPart(
  { part, top, bottom, opens }: Extract<Item, { readonly part: DrawnPart }>,
  days: Types.EventsByDay[],
  context: ListColumnsContext,
  starts?: ReadonlyMap<string, Date>,
): TemplateResult {
  const { config, language, hass, weatherForecasts, eventsTappable, dayAdd } = context;
  const day = days[part.day];
  const whole = part.from === 0 && part.to >= dayRowCount(day);
  const run = whole
    ? day
    : {
        ...day,
        _part: {
          from: part.from,
          to: part.to,
          ...(part.from > 0 && { date: opens ? ('opens' as const) : ('again' as const) }),
        },
      };
  const lead =
    part.from > 0
      ? undefined
      : starts
        ? runDayLead(days, part.day, starts, top, context)
        : listDayLead(
            days,
            part.day,
            config,
            language,
            hass,
            context.headingMonth,
            false,
            top && part.day > 0,
          );
  const cut = part.cutPx === undefined ? undefined : dayRowAt(day, part.from);
  const event = typeof cut === 'object' ? cut : undefined;
  return html`<div
    class=${classMap({
      'list-part': true,
      'starts-column': top,
      'ends-column': bottom,
      'under-rule': lead?.rules === true,
      cut: part.cutPx !== undefined,
    })}
  >
    ${lead?.separator ?? nothing}
    ${renderDay(
      run,
      config,
      language,
      lead?.prevDay,
      lead?.boundaryInfo,
      weatherForecasts,
      hass,
      eventsTappable,
      dayAdd,
    )}
    ${
      event
        ? html`<button
            type="button"
            class="list-show-all"
            @pointerdown=${stopCardGesture}
            @click=${(ev: MouseEvent) => {
              ev.stopPropagation();
              context.openEvent(event, ev.currentTarget as HTMLElement);
            }}
          >
            ${Localize.getTranslations(language).showAll}
          </button>`
        : nothing
    }
  </div>`;
}

/**
 * The list with its days in columns, or in one run of whole days, which is what List draws.
 *
 * @param draw - The days, and which part of which stands in which column
 * @param context - What the days are drawn with
 * @returns The list
 */
export function renderListColumns(
  draw: ListColumnsDraw,
  context: ListColumnsContext,
): TemplateResult {
  const { days, run } = draw;
  const items: Item[] = [];
  const first = run?.from ?? 0;
  draw.columns.forEach((parts, at) => {
    const column = first + at;
    if (at > 0) items.push({ key: `break-${column}` });
    if (run?.before?.column === column) {
      items.push({ key: 'before', note: run.before, earlier: true });
    }
    parts.forEach((part, at) =>
      items.push({
        key: `${dayKey(days[part.day])}-${part.from}`,
        part,
        top: at === 0,
        bottom: at === parts.length - 1,
        opens: !run && column === 0 && at === 0 && part.from > 0,
      }),
    );
    const last = parts[parts.length - 1];
    if (draw.scrolls && last && draw.columns[at + 1]?.[0]?.day === last.day) {
      items.push({ key: `foot-${column}`, foot: days[last.day], column });
    }
    if (run?.after?.column === column) {
      items.push({ key: 'after', note: run.after, earlier: false });
    }
  });
  return html`<div class=${classMap({ 'list-columns': true, beside: draw.beside })}>
      ${repeat(
        items,
        ({ key }) => key,
        (item) =>
          'part' in item
            ? renderPart(item, days, context, run?.starts)
            : 'foot' in item
              ? renderFoot(item.foot, item.column, context)
              : 'note' in item
                ? renderNote(item.note, item.earlier, context)
                : html`<div class="list-break"></div>`,
      )}
    </div>
    ${run ? html`<div class="list-reach"></div>` : nothing}`;
}
