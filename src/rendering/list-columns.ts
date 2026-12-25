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
 * How many rows a list day draws: its events and its to-dos, and one for a day of neither, whose
 * date stands beside it.
 *
 * @param day - The day
 * @returns The rows
 */
export function dayRowCount(day: Types.EventsByDay): number {
  return Math.max(1, day.events.length + (todoLeaves(day.todos)?.count(day.todos) ?? 0));
}

/**
 * The event one of a list day's rows draws.
 *
 * @param day - The day
 * @param row - The row, counted from the day's first
 * @returns The event, or undefined for a to-do or a row the day has not
 */
export function dayEventAt(
  day: Types.EventsByDay,
  row: number,
): Types.CalendarEventData | undefined {
  const leaves = todoLeaves(day.todos);
  return day.events[leaves ? (leaves.eventAt(day.todos, day.events, row) ?? -1) : row];
}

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
  const event = part.cutPx === undefined ? undefined : dayEventAt(day, part.from);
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
 * @param days - The days drawn, in order
 * @param draw - Which part of which day stands in which column
 * @param context - What the days are drawn with
 * @returns The list
 */
export function renderListColumns(
  days: Types.EventsByDay[],
  draw: ListColumnsDraw,
  context: ListColumnsContext,
): TemplateResult {
  const items: Item[] = [];
  draw.columns.forEach((parts, column) => {
    if (column > 0) items.push({ key: `break-${column}` });
    parts.forEach((part, at) =>
      items.push({
        key: `${days[part.day].timestamp}-${part.from}`,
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
