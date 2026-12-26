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
import { listDayLead, renderDay } from './render';
import { todoLeaves } from './todo-seam';
import { stopCardGesture } from './toolbar';
import type * as Types from '../config/types';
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

/** A part of a day, or a whole one, with what stands above it. */
function renderPart(
  { part, top, bottom, opens }: Extract<Item, { readonly part: DrawnPart }>,
  days: Types.EventsByDay[],
  context: ListColumnsContext,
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
  const { days } = draw;
  const items: Item[] = [];
  draw.columns.forEach((parts, column) => {
    if (column > 0) items.push({ key: `break-${column}` });
    parts.forEach((part, at) =>
      items.push({
        key: `${dayKey(days[part.day])}-${part.from}`,
        part,
        top: at === 0,
        bottom: at === parts.length - 1,
        opens: column === 0 && at === 0 && part.from > 0,
      }),
    );
    const last = parts[parts.length - 1];
    if (draw.scrolls && last && draw.columns[column + 1]?.[0]?.day === last.day) {
      items.push({ key: `foot-${column}`, foot: days[last.day], column });
    }
  });
  return html`<div class=${classMap({ 'list-columns': true, beside: draw.beside })}>
    ${repeat(
      items,
      ({ key }) => key,
      (item) =>
        'part' in item
          ? renderPart(item, days, context)
          : 'foot' in item
            ? renderFoot(item.foot, item.column, context)
            : html`<div class="list-break"></div>`,
    )}
  </div>`;
}
