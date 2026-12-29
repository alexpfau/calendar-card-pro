/**
 * Month view rendering for Calendar Card Pro: six week rows of seven days, the reference being
 * macOS Calendar's month, or under `month → start: week` the coming `weeks` from the week holding
 * the start date, with no day dimmed as another month's.
 *
 * The other views share leaves and event presentation, and so does this one. A day's all-day
 * and multi-day events are Grid's banners, drawn across their days as bars (`renderBanner`),
 * and its timed events are one line each, a column row trimmed to its accent bar, its title and
 * its start time. Which line each takes, and which a day has no room for, is decided in
 * `utils/month-layout.ts`, from the number of lines that fit under a date: the card measures
 * that after a render (`MONTH_LINE_CAPACITY_DEFAULT` until it has) and hands it in, and a day
 * past it shows "+N more" on its last line.
 *
 * A row's height never depends on what is in it. The card is one height, a Sections dashboard's
 * slot or what the `month:` block asks for (`monthCardStyle`), and the six weeks share what the
 * weekday names leave of it, each at least as tall as a date and one line (`measureMonthFloors`).
 * So the capacity cannot feed back into the size it is measured from, and the card's height does
 * not change from page to page.
 *
 * Below `month → min_day_width` a day the card draws the narrow form instead, as a phone's
 * calendar draws its month: each day its number and one capsule, a segment per event in its
 * calendar's color, and under the six weeks the selected day's events as List's rows, as many as
 * fit the room the card leaves the list, and "+N more" for the rest (`renderMonthDayList`). The
 * same rows are what "+N more" opens, in a panel of its own (`day-panel.ts`), so a day reads the
 * same wherever it is listed.
 *
 * @see renderGridGroupedEvents in `grid.ts`, whose banner the bars are
 * @see renderColumnGroupedEvents in `column.ts`, whose row the lines trim
 * @see utils/month-day.ts, which lists a day and decides the narrow form and the selected day
 */

import { mdiChevronRight } from '@mdi/js';
import { TemplateResult, html, nothing, render } from 'lit';
import { Directive, type ElementPart, directive } from 'lit/directive.js';
import { classMap } from 'lit/directives/class-map.js';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { fadeEdges } from './edge-fade';
import { renderBanner } from './grid';
import * as Leaves from './leaves';
import type { RunDay, RunView } from './month-run';
import type { MonthLists } from './months-held';
import * as Presentation from './presentation';
import * as PrivateLock from './private-lock';
import { generateCustomPropertiesObject } from './styles';
import * as TextScale from './text-scale';
import { type TodoNarrowMark, todoLeaves } from './todo-seam';
import { stopCardGesture } from './toolbar';
import type { WeeksView } from './weeks-run';
import { DEFAULT_CONFIG, asksForToolbar } from '../config/config';
import * as Constants from '../config/constants';
import { DAY_AXIS_EVENT_SIZE, dayRowsClasses, eventSizeLength } from '../config/day-line';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import {
  intlCache,
  intlLocales,
  intlSpeaks,
  pluralCategory,
  utcCalendarDay,
} from '../translations/intl-locales';
import { languageDirection } from '../translations/language-codes';
import * as Localize from '../translations/localize';
import * as ColorMix from '../utils/color-mix';
import { ownSize } from '../utils/content-box';
import * as Dates from '../utils/dates';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import { drawnLength, roomHeight } from '../utils/events-room';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as LabelNames from '../utils/label-names';
import * as MonthDay from '../utils/month-day';
import * as MonthLayout from '../utils/month-layout';
import * as MonthListFit from '../utils/month-list-fit';
import * as MonthTints from '../utils/month-tints';
import * as Paging from '../utils/paging';
import * as Secondary from '../utils/secondary-date';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/**
 * Lines a month day is laid out for before the card has measured how many fit under its date:
 * as many as a week holds at the default card height and text sizes.
 */
export const MONTH_LINE_CAPACITY_DEFAULT = 4;

/**
 * The class of the three empty boxes the card reads the date line and the line pitch from, told
 * apart by `data-probe`: `date`, as tall as the tallest date line, a 1st's with its month, or
 * without it where no 1st draws one (`data-month="none"`), and `title` and `time`, each as tall as
 * a line set in its font. See `measureMonthCapacity`.
 */
export const MONTH_PROBE_CLASS = 'month-probe';

/**
 * What may be said of a day without events: that it has none (`known`), that the calendars that
 * loaded have none (`partial`), where one shown failed, or nothing (`unknown`), where none loaded.
 */
export type EmptyDays = 'known' | 'partial' | 'unknown';

/** What the card hands a month beyond its days, for what it opens and how narrow it is. */
export interface MonthOptions {
  /**
   * Opens a day's panel from its "+N more", given the day and the button it opens beside.
   */
  readonly more?: (day: Date, button: HTMLElement) => void;
  /** Draws the narrow form, with the selected day's list under the weeks. */
  readonly narrow?: MonthNarrow;
  /**
   * The day whose cell is the month's one tab stop (`tabindex="0"`), every other cell `-1`: the
   * keyboard's day, else the day selected, else today or the header month's 1st, as the card
   * decides (`MonthController.monthTabStop`). The header month's 1st where none is handed.
   */
  readonly focusDay?: Date;
  /** An explicit selection to mark in the wide form. */
  readonly selectedDay?: Date | null;
  /**
   * The lines an event set at each `text_scale` takes, as the card measured them
   * (`measureMonthScaleLines`); a scale not measured yet is estimated (`monthLinesOf`).
   */
  readonly scaleLines?: MonthScaleLines;
  /** How many lines the date's row is high, as the card measured it (`measureMonthDateLines`). */
  readonly dateLines?: number;
  /** What may be said of a day without events; all of it unless a calendar shown failed. */
  readonly emptyDays?: EmptyDays;
  /** What a press on a wide month's day does; absent where it is the card's own. */
  readonly press?: MonthDayPress;
  /** Draws weeks that scroll in place of the page's own (`weeks-run.ts`). */
  readonly scrolls?: WeeksView;
}

/** What a press on a wide month's day does, as its cell shows it (backlog item 772). */
export interface MonthDayPress {
  /** Whether it opens the day inside the card, rather than a dialog. */
  readonly opens: boolean;
  /** Whether the number alone opens it, the rest of the day adding an event. */
  readonly apart: boolean;
}

/** The lines an event set at a `text_scale` other than 1 takes, by scale. */
export type MonthScaleLines = ReadonlyMap<number, number>;

/**
 * How many lines a month's event takes under its date: 1, or for one set larger by its
 * calendar's `text_scale`, as many as it is tall, as the card measured that scale
 * (`measureMonthScaleLines`). Until it has, the scale rounded up, which is never too few: a
 * line's text grows with the scale and its margins do not, so a line `scale` times as tall as
 * the pitch at least holds it, and on a touch screen, whose lines are taller than their text
 * needs, more so. Smaller text keeps one line.
 *
 * @param config - Card configuration, resolved for month
 * @param scaleLines - The lines each scale takes, as measured
 * @returns Each event's lines
 */
export function monthLinesOf(
  config: Types.Config,
  scaleLines?: MonthScaleLines,
): (event: Types.CalendarEventData) => number {
  const linesAt = monthLinesAt(scaleLines);
  return (event) => linesAt(TextScale.textScaleOf(event, config));
}

/**
 * How many lines a month's line set at a scale takes, as {@link monthLinesOf} counts an event's: a
 * list's to-dos, at their linked calendar's scale, take what its events take (backlog item 680).
 *
 * @param scaleLines - The lines each scale takes, as measured
 * @returns Each scale's lines
 */
export function monthLinesAt(scaleLines?: MonthScaleLines): (scale: number) => number {
  return (scale) => (scale <= 1 ? 1 : (scaleLines?.get(scale) ?? Math.ceil(scale - 0.01)));
}

/** What a narrow month draws besides its weeks. */
/** The Day List that stands beside a small month's weeks, or runs on under them. */
export interface MonthBeside {
  /** Set where it runs on under them. */
  readonly under?: {
    /** Whether one week stands over it, the one being read. */
    readonly folded: boolean;
    /** Shows the whole month, or one week again; undefined where there is room for the one alone. */
    readonly toggle?: () => void;
  };
  /** The weeks and the days it runs on through; else it lists the selected day alone. */
  readonly run?: RunView;
  /** The first day of the weeks the month opens on, whose number the card may leave out. */
  readonly opens: Date;
  /** Hears that a reader scrolled it. */
  readonly scrolled: (ev: Event) => void;
  /** What a day the calendar filter emptied says, with the way back. */
  readonly emptied: (
    day: Date,
    loaded?: ReadonlyArray<Types.CalendarEventData>,
  ) => TemplateResult | undefined;
  /** The to-dos of a run of days, on a card with lists. */
  readonly todosOn: (first: Date, count: number) => ReadonlyArray<unknown> | undefined;
  /** Goes back from the list to the selected day among the weeks. */
  readonly back: () => void;
  /** Goes past the list, to the way back behind it. */
  readonly past: () => void;
}

export interface MonthNarrow {
  /** The day selected, at local midnight, whose list is drawn under the weeks. */
  readonly selected: Date;
  /** Each of the page's days' events, as the day model lists them (`monthDayLists`). */
  readonly dayLists: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>;
  /** Each day's to-dos, as `dayLists` holds its events; on a card with lists alone. */
  readonly dayTodos?: ReadonlyArray<unknown>;
  /** Forecasts for the list's rows, as a list row shows them. */
  readonly weatherForecasts?: Types.WeatherForecasts;
  /** The list's header as a button that adds on its day, while a tap on a day adds. */
  readonly dayAdd?: Activation.DayAddButtons;
  /**
   * How many of the selected day's events the list draws, as the card fitted them to its room
   * (`MonthListFit.fitMonthList`), "+N more" standing for the rest; every one at or past the
   * day's count. Until the card has fitted this day, none, and "+N more" alone.
   */
  readonly shown?: number;
  /**
   * Whether the list lists every event and scrolls them in its room, with nothing staged to fit
   * from: in the overlay, where the card is all the screen shows.
   */
  readonly scroll?: boolean;
  /** Opens the day's panel from the list's "+N more", given the day and the button. */
  readonly more?: (day: Date, button: HTMLElement) => void;
  /**
   * How the list's rows stand on the to-do axis, as the Day Panel's do (`MonthDayRows`): while the
   * card's lists put to-dos on its days; none otherwise.
   */
  readonly todoRows?: MonthDayRows;
  /** The weekdays in fewer letters, Sunday first, where the short names have no room. */
  readonly weekdays?: ReadonlyArray<string>;
  /** What the list says of a day the calendar filter emptied, with the way back. */
  readonly emptied?: TemplateResult;
  /**
   * Whether the card is too low for a list: the weeks stand alone and scroll, a day opens in the Day
   * Panel, and a line under them says so.
   */
  readonly short?: boolean;
  /** The list beside the weeks or running on under them, or undefined while one day is listed there. */
  readonly beside?: MonthBeside;
  /** Whether a tap on a day of those weeks lists it in the Day Panel, which a line then says. */
  readonly tapLists?: boolean;
}

/**
 * How a Month day's rows stand while the card's lists put to-dos on its days (backlog item 553):
 * on the to-do axis, and with the day line's stems where `line` says it is drawn
 * (`DayLine.dayRowsClasses`).
 */
export interface MonthDayRows {
  /** Whether the day line is drawn, as List would draw it. */
  readonly line: boolean;
}

/** How much of the week before the first one in view a low card's weeks keep, at rest, in pixels. */
export const MONTH_WEEK_BEFORE = 16;

/** The class a narrow month's list's rows' box carries while it scrolls them. */
export const MONTH_LIST_SCROLLS_CLASS = 'scrolls';

/**
 * The classes a Day List's rows take on the to-do axis, and its staged copy's, which the fit
 * measures: the to-do axis's, and the line's stem form, tinted as Month's events are, where it is
 * drawn (`DayLine.dayRowsClasses`). Each leads with a space, so it follows the list's own class.
 *
 * @param config - Card configuration, resolved for month
 * @param todoRows - How the rows stand, on the to-do axis
 * @returns The classes, or an empty string
 */
function dayListClasses(config: Types.Config, todoRows: MonthDayRows | undefined): string {
  if (!todoRows) return '';
  return ` ${dayRowsClasses(true, todoRows.line, Number(config.event_background_opacity) > 0)}`;
}

/**
 * A Day List's style, and its staged copy's: its rows' own properties (`oneLineListStyle`), and on
 * the to-do axis the event font size as a length, which the axis is scaled by
 * (`DayLine.eventSizeLength`).
 *
 * @param config - Card configuration, resolved for month
 * @param todoRows - How the rows stand, on the to-do axis
 * @returns The style
 */
function dayListStyle(
  config: Types.Config,
  todoRows: MonthDayRows | undefined,
): Readonly<Record<string, string>> {
  const style = oneLineListStyle(config);
  return todoRows
    ? { ...style, [DAY_AXIS_EVENT_SIZE]: eventSizeLength(config.event_font_size) }
    : style;
}

/**
 * The rows' box of each Day List `besideHeader` has drawn into: Lit's `render` keeps its part on
 * the node it draws before, so every later draw has to name the same one.
 */
const besideAnchors = new WeakMap<Element, Element>();

/**
 * Draws what a card with lists puts beside a Day List's header, today's overdue entry, after the
 * header and before the rows' box: in a part Lit's `render` keeps there, not one of the list's
 * template. A part there would be a node in every card's list, lists or none, and drawing the
 * header inside a box around it while there was an entry replaced the header each time the entry
 * came or went, a focused add button with it (backlog item 507). Until there is something to
 * draw, it adds nothing to the list.
 *
 * The rows' box is found as the first element child that is not the header: on a first render it
 * is the list's only one, its bound class not yet written and the header not drawn yet; on a later
 * one the header comes first and the rows' box next, as nothing is drawn beside the header until
 * this draws it.
 */
const besideHeader = directive(
  class extends Directive {
    render(_value: unknown): typeof nothing {
      return nothing;
    }

    update(part: ElementPart, [value]: [unknown]): typeof nothing {
      const list = part.element as HTMLElement;
      let rows = besideAnchors.get(list);
      if (!rows) {
        if (value === nothing) return nothing;
        rows = [...list.children].find(
          (child) => !child.matches('.month-day-list-header, .month-day-list-heading'),
        );
        if (!rows) return nothing;
        besideAnchors.set(list, rows);
      }
      render(value, list, { host: part.options?.host, renderBefore: rows });
      return nothing;
    }
  },
);

/**
 * The class of the hidden copy of the selected day's list the card fits the list from
 * (`renderListStaging`), drawn beside the list and outside it, so nothing that reads the list's
 * rows finds it.
 */
export const MONTH_LIST_PROBE_CLASS = MonthListFit.MONTH_LIST_STAGING_CLASS;

/**
 * The custom property the card writes on a narrow month's list for the least it may be: its
 * header, its padding, and the taller of "+N more" and "No events", in the card's own pixels
 * (`MonthListFit.measureMonthListMin`). Below it the card's content scrolls the weeks and the list
 * as one.
 */
export const MONTH_LIST_MIN_PROPERTY = '--calendar-card-month-list-min';

//-----------------------------------------------------------------------------
// ROWS
//-----------------------------------------------------------------------------

/** One week row: its days and where its events go. */
interface MonthWeek {
  /** Local midnights of its seven days. */
  readonly starts: readonly Date[];
  /** Each day's grouped events, or none. */
  readonly days: ReadonlyArray<Types.EventsByDay | undefined>;
  readonly layout: MonthLayout.MonthWeekLayout;
  /** Where a to-do takes the first timed line, its track by column. */
  readonly promoted?: ReadonlyMap<number, number>;
  /** The ranges its calendars tint. */
  readonly tints: ReadonlyArray<MonthTints.MonthTint>;
  /** The placements among its layout's that are a range's name, which has no fill. */
  readonly names: ReadonlyMap<MonthLayout.MonthPlacement, MonthTints.MonthTint>;
  /** The names that stand beside a date, by column. */
  readonly dateNames: ReadonlyMap<number, MonthTints.MonthTint>;
  /**
   * The ranges whose name found no room, by the column of the first "+N" among their days, which
   * counts them. Apart from what the layout hides, since a short grid draws the first of that on its
   * last line and these have their days' color already.
   */
  readonly unnamed: ReadonlyMap<number, ReadonlyArray<Types.CalendarEventData>>;
}

/** Free the first timed track for an earlier to-do, without moving bars or continuations. */
function promoteMonthTodos(
  layout: MonthLayout.MonthWeekLayout,
  grouped: MonthWeek['days'],
  capacity: number,
  linesAt: (scale: number) => number,
): Pick<MonthWeek, 'layout' | 'promoted'> {
  let placements: MonthLayout.MonthPlacement[] | undefined;
  let days: MonthLayout.MonthDayLayout[] | undefined;
  let promoted: Map<number, number> | undefined;
  for (const [column, group] of grouped.entries()) {
    const todos = group?.todos;
    const leaves = todoLeaves(todos);
    const day = layout.days[column];
    if (!leaves || !day.more) continue;

    const timed = layout.placements
      .flatMap((placement, index) =>
        placement.visible &&
        placement.item.kind === 'line' &&
        placement.item.placement.columnIndex === column
          ? [{ placement, index }]
          : [],
      )
      .sort((a, b) => a.placement.line - b.placement.line);
    const first = timed[0]?.placement;
    const start = first?.item.event.start.dateTime;
    if (
      !first ||
      !start ||
      !timed.every(
        ({ placement }, offset) =>
          placement.lines === 1 &&
          placement.line === first.line + offset &&
          !placement.item.placement.continuesBefore &&
          !placement.item.placement.continuesAfter,
      ) ||
      !leaves.monthPromotes(
        todos,
        { column, capacity, layout, linesAt },
        Zone.parse(start).getTime(),
      )
    )
      continue;

    placements ??= [...layout.placements];
    days ??= [...layout.days];
    promoted ??= new Map();
    promoted.set(column, first.line);
    const last = timed[timed.length - 1];
    for (const { placement, index } of timed) {
      placements[index] =
        index === last.index
          ? { ...placement, visible: false }
          : { ...placement, line: placement.line + 1 };
    }
    const hidden = new Set(day.hidden).add(last.placement.item);
    days[column] = {
      ...day,
      hidden: layout.placements.flatMap(({ item }) => (hidden.has(item) ? [item] : [])),
    };
  }
  return placements && days ? { layout: { placements, days }, promoted } : { layout };
}

/**
 * The week rows of a month page, each laid out at a capacity.
 *
 * @param days - Grouped days, which hold only days with events
 * @param rowsStart - The first row's first day
 * @param capacity - Lines that fit under a date
 * @param linesOf - How many lines each event takes (`monthLinesOf`)
 * @param rows - The rows drawn (`ViewConfig.monthWeekRows`)
 * @param linesAt - How many lines a to-do set at a scale takes (`monthLinesAt`)
 * @param config - Card configuration, resolved for month, whose calendars may tint their days
 * @param dateLines - How many lines the date's row is high (`measureMonthDateLines`)
 * @returns The rows, first first
 */
export function monthWeeks(
  days: ReadonlyArray<Types.EventsByDay>,
  rowsStart: Date,
  capacity: number,
  linesOf?: (event: Types.CalendarEventData) => number,
  rows: number = ViewConfig.MONTH_ROWS,
  linesAt: (scale: number) => number = monthLinesAt(),
  config?: Types.Config,
  dateLines = 1,
): MonthWeek[] {
  const byDate = new Map(
    days.map((day) => [FormatUtils.getLocalDateKey(new Date(day.timestamp)), day]),
  );
  const tinting = config !== undefined && MonthTints.tintsDays(config);
  return MonthDay.monthRows(rowsStart, rows).map((starts) => {
    const grouped = starts.map((start) => byDate.get(FormatUtils.getLocalDateKey(start)));
    const all = grouped.map((day) => day?.events ?? []);
    const events = tinting ? all.map((day) => day.filter((e) => !MonthTints.isTint(e))) : all;
    const layout = MonthLayout.layoutMonthWeek(events, starts, capacity, linesOf);
    // A day whose to-dos have no line left and nothing yet to count them keeps its last line for
    // "+N more", which counts them with the event it took that line from. Keeping a line only
    // frees others' or gives them a "+N more" too, so one round settles every day.
    const lines = Math.max(0, capacity);
    const keep = new Set(
      grouped.flatMap((day, column) =>
        todoLeaves(day?.todos)?.monthKeeps(day!.todos, {
          column,
          capacity: lines,
          layout,
          linesAt,
        })
          ? [column]
          : [],
      ),
    );
    const settled =
      keep.size > 0 ? MonthLayout.layoutMonthWeek(events, starts, capacity, linesOf, keep) : layout;
    const week = { starts, days: grouped, ...promoteMonthTodos(settled, grouped, lines, linesAt) };
    return tinting
      ? withTints(week, all, lines, config, linesOf ?? monthLinesOf(config), linesAt, dateLines)
      : { ...week, tints: [], names: new Map(), dateNames: new Map(), unnamed: new Map() };
  });
}

/**
 * A week with the ranges its calendars tint, whose names take lines its events and to-dos leave, or
 * a place beside a date.
 *
 * @param week - The week, laid out
 * @param events - Each day's events, those that tint among them
 * @param capacity - Lines that fit under a date
 * @param config - Card configuration, resolved for month
 * @param linesOf - How many lines each event takes (`monthLinesOf`)
 * @param linesAt - How many lines a to-do set at a scale takes (`monthLinesAt`)
 * @param dateLines - How many lines the date's row is high
 * @returns The week, a name on a line among its placements
 */
function withTints(
  week: Omit<MonthWeek, 'tints' | 'names' | 'dateNames' | 'unnamed'>,
  events: ReadonlyArray<ReadonlyArray<Types.CalendarEventData>>,
  capacity: number,
  config: Types.Config,
  linesOf: (event: Types.CalendarEventData) => number,
  linesAt: (scale: number) => number,
  dateLines: number,
): MonthWeek {
  const tints = MonthTints.weekTints(events, week.starts, MonthLayout.compareBars);
  const holds = week.days.map((day, column) =>
    todoLeaves(day?.todos)?.monthHolds(day!.todos, {
      column,
      capacity,
      layout: week.layout,
      linesAt,
      promotedTrack: week.promoted?.get(column),
    }),
  );
  const second = Secondary.secondaryCalendarOf(config) !== null;
  const places = MonthTints.tintNames(tints, week.layout, {
    capacity,
    todos: holds.map((hold) => hold?.tracks ?? new Set()),
    linesOf: ({ event }) => linesOf(event),
    dateLines,
    // The corner a week number, a second date, a 1st's month and the overdue mark stand in.
    dateFree: week.starts.map(
      (start, column) =>
        !second &&
        !(column === 0 && config.show_week_numbers !== null) &&
        !(Zone.date(start) === 1 && config.show_month) &&
        !holds[column]?.mark,
    ),
  });
  const names = new Map<MonthLayout.MonthPlacement, MonthTints.MonthTint>();
  const dateNames = new Map<number, MonthTints.MonthTint>();
  const unnamed = new Map<number, Types.CalendarEventData[]>();
  places.forEach((place, index) => {
    const tint = tints[index];
    const { event, placement } = tint;
    if (place?.on === 'date') {
      dateNames.set(place.column, tint);
    } else if (place) {
      const item = { kind: 'bar', event, placement: nameAt(place.column, place.span) } as const;
      names.set({ item, line: place.line, lines: place.lines, visible: true }, tint);
    } else {
      const { columnIndex: from, span } = placement;
      const column = week.layout.days.findIndex(
        (day, at) => at >= from && at < from + span && (day.more || holds[at]?.more === true),
      );
      if (column !== -1) unnamed.set(column, [...(unnamed.get(column) ?? []), event]);
    }
  });
  const layout = { ...week.layout, placements: [...names.keys(), ...week.layout.placements] };
  return { ...week, layout, tints, names, dateNames, unnamed };
}

/** Where a name stands, as a bar's place: it says a whole name, wherever its range goes on. */
const nameAt = (columnIndex: number, span: number) => ({
  columnIndex,
  span,
  continuesBefore: false,
  continuesAfter: false,
});

/**
 * Whether a wide month page draws an event a search rang (`_searchRing`) as a bar or a line of
 * its own, rather than only counting it in a "+N more": what decides whether the ring is drawn
 * in the weeks or in the day's panel.
 *
 * @param days - Grouped days, the rung event's copies marked
 * @param rowsStart - The first row's first day
 * @param capacity - Lines that fit under a date
 * @param linesOf - How many lines each event takes (`monthLinesOf`)
 * @param rows - The rows drawn (`ViewConfig.monthWeekRows`)
 * @param linesAt - How many lines a to-do set at a scale takes (`monthLinesAt`)
 * @param config - Card configuration, resolved for month
 * @param dateLines - How many lines the date's row is high (`measureMonthDateLines`)
 * @returns True where a rung event is drawn
 */
export function monthDrawsRing(
  days: ReadonlyArray<Types.EventsByDay>,
  rowsStart: Date,
  capacity: number,
  linesOf?: (event: Types.CalendarEventData) => number,
  rows: number = ViewConfig.MONTH_ROWS,
  linesAt?: (scale: number) => number,
  config?: Types.Config,
  dateLines?: number,
): boolean {
  return monthWeeks(days, rowsStart, capacity, linesOf, rows, linesAt, config, dateLines).some(
    ({ layout, dateNames }) =>
      [...dateNames.values()].some(({ event }) => event._searchRing === true) ||
      layout.placements.some(
        (placement) => placement.visible && placement.item.event._searchRing === true,
      ) ||
      (MonthLayout.isShortGrid(capacity) &&
        MonthLayout.monthLastLines(layout).some(({ item }) => item?.event._searchRing === true)),
  );
}

//-----------------------------------------------------------------------------
// WORDS
//-----------------------------------------------------------------------------

// Every date format here reads its day in UTC, from `utcCalendarDay`, so a format made before the
// device's zone changed names the same day after it.
const firstOfMonthFormats = intlCache<string, Intl.DateTimeFormat | null>();
const fullDateFormats = intlCache<string, Intl.DateTimeFormat>();
const shorterTitleFormats = intlCache<string, ReadonlyArray<Intl.DateTimeFormat>>();
const backTitleFormats = intlCache<string, Intl.DateTimeFormat>();
const weekdayFormats = intlCache<string, Intl.DateTimeFormat | null>();

/**
 * A weekday named in full, as a column's header is named for assistive technology: "Tuesday".
 * From `Intl`, since the card's own full names are written for the middle of a sentence; its
 * short name where the browser has no data for the language.
 *
 * @param date - A day of the column
 * @param language - Card language
 * @returns The name
 */
export function weekdayName(date: Date, language: string): string {
  let format = weekdayFormats.get(language);
  if (format === undefined) {
    try {
      format = intlSpeaks(Intl.DateTimeFormat, language)
        ? new Intl.DateTimeFormat(intlLocales(language), { weekday: 'long', timeZone: 'UTC' })
        : null;
    } catch {
      format = null;
    }
    weekdayFormats.set(language, format);
  }
  return format
    ? format.format(utcCalendarDay(date))
    : Localize.getTranslations(language).daysOfWeek[Zone.day(date)];
}

/**
 * The parts of a month's first day as a cell names it, in the language's order: its number and
 * its short month, "Dec 1", "1 Dec", "1. Dez.". The number is marked, so today's tile can sit
 * behind it alone. From the card's own month names where the browser has no data for the
 * language.
 *
 * @param date - The 1st of a month
 * @param language - Card language
 * @param translations - Its strings
 * @returns The parts, in order
 */
function firstOfMonthParts(
  date: Date,
  language: string,
  translations: Types.Translations,
): Array<{ day: boolean; text: string }> {
  let format = firstOfMonthFormats.get(language);
  if (format === undefined) {
    try {
      format = intlSpeaks(Intl.DateTimeFormat, language)
        ? new Intl.DateTimeFormat(intlLocales(language), {
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          })
        : null;
    } catch {
      format = null;
    }
    firstOfMonthFormats.set(language, format);
  }
  if (!format) {
    return [
      { day: true, text: String(Zone.date(date)) },
      { day: false, text: ` ${translations.months[Zone.month(date)]}` },
    ];
  }
  // The month and the literals around it are one part, so a space or a dot stays with its word.
  const parts: Array<{ day: boolean; text: string }> = [];
  for (const part of format.formatToParts(utcCalendarDay(date))) {
    const day = part.type === 'day';
    const previous = parts[parts.length - 1];
    if (!day && previous && !previous.day) previous.text += part.value;
    else parts.push({ day, text: part.value });
  }
  return parts.filter((part) => part.text !== '');
}

/**
 * How many events a day holds, in words: "5 events", "1 event", or the card's "No events".
 *
 * The language's own plural rules choose between the two forms, `eventCountOne` for the numbers
 * its "one" covers (1 in English, also 21 in Russian) and `eventCount` for the rest, so a
 * language whose other numbers need more forms than one writes a form that reads for all of
 * them. Where the browser has no rules for the language, "one" is 1 alone.
 *
 * @param count - Events the day holds
 * @param language - Card language
 * @returns The words
 */
export function eventCountText(count: number, language: string): string {
  const translations = Localize.getTranslations(language);
  if (count === 0) return translations.noEvents;
  const one = pluralCategory(count, language) === 'one';
  return (one ? translations.eventCountOne : translations.eventCount).replace('{count}', () =>
    String(count),
  );
}

/**
 * A month day's cell as assistive technology names it: the day in full and what it holds,
 * "Tuesday, November 10, 2026, 5 events". Today is said by `aria-current`, and a narrow form's
 * selection by `aria-selected`, so neither is in the name. A card that sets `secondary_calendar`
 * says the day in that calendar after it, in full: "…, 3 Tevet 5787, 5 events".
 *
 * @param date - The day
 * @param count - Events it holds, or undefined when an empty count is not known
 * @param language - Card language
 * @param config - Card configuration, for its second calendar
 * @returns The name
 */
export function monthCellName(
  date: Date,
  count: number | undefined,
  language: string,
  config?: Pick<Types.Config, 'secondary_calendar'>,
): string {
  const separator = Localize.getTranslations(language).separator;
  const secondary = config ? monthDaySecondary(date, language, config) : null;
  const alternate = secondary ? `${separator}${secondary.spoken ?? secondary.text}` : '';
  const events = count === undefined ? '' : `${separator}${eventCountText(count, language)}`;
  return `${monthDayTitle(date, language)}${alternate}${events}`;
}

/** What a month day's cell says of itself. */
interface CellWords {
  /** The day and how much it holds. */
  readonly brief: string;
  /** And what that is, each owner's after their name (backlog item 784). */
  readonly full: string;
}

/**
 * A month day's cell in words.
 *
 * @param date - The day
 * @param events - Its events
 * @param emptyDays - What may be said of a day without any
 * @param todo - Its to-dos, as `TodoLeaves.narrow` has them
 * @param config - Card configuration
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @returns Them
 */
function cellWords(
  date: Date,
  events: ReadonlyArray<Types.CalendarEventData>,
  emptyDays: EmptyDays | undefined,
  todo: { readonly name: string; readonly items: ReadonlyArray<LabelNames.HeldItem> } | undefined,
  config: Types.Config,
  language: string,
  hass: Types.Hass | null | undefined,
): CellWords {
  const { separator } = Localize.getTranslations(language);
  const count = events.length || (emptyDays === 'known' ? 0 : undefined);
  const brief = monthCellName(date, count, language, config) + (todo?.name ?? '');
  const held = events.map((event) => ({
    ...LabelNames.heldBy(event, config, hass, separator),
    title: event.summary ?? '',
  }));
  const says = LabelNames.sayHeld([...held, ...(todo?.items ?? [])], separator);
  return { brief, full: says ? `${brief}${separator}${says}` : brief };
}

/**
 * A day in a card's second calendar, in full, as a day's title shows it under its own line and
 * its cell's name says it; `null` for a card that sets no `secondary_calendar`.
 *
 * @param date - The day
 * @param language - Card language
 * @param config - Card configuration
 * @returns The date, or `null`
 */
export function monthDaySecondary(
  date: Date,
  language: string,
  config: Pick<Types.Config, 'secondary_calendar'>,
): Secondary.SecondaryText | null {
  const calendar = Secondary.secondaryCalendarOf(config);
  return calendar === null ? null : Secondary.secondaryDate(date, calendar, language, 'full');
}

/**
 * The id a wide month gives a bar, a line or a "+N more" drawn on a day, so the day's cell can
 * own it (`aria-owns`): by the day it starts on and its line, which no two items of a row share,
 * or `more` for the day's "+N more". Unique within the card's shadow root, where an `aria-owns`
 * reference resolves.
 *
 * @param date - The day it starts on
 * @param line - Its line under the date, from 0, `more`, or `tint` for a range's name beside the date
 * @returns The id
 */
export function monthItemId(date: Date, line: number | 'more' | 'tint'): string {
  return `month-item-${FormatUtils.getLocalDateKey(date)}-${line}`;
}

/**
 * The day a wide month's line or "+N more" is drawn on, read back from its id (`monthItemId`).
 *
 * @param id - An element's id
 * @returns The day, `YYYY-MM-DD`, or null where the id is no month item's
 */
export function monthItemDay(id: string): string | null {
  return /^month-item-(\d{4}-\d{2}-\d{2})-/.exec(id)?.[1] ?? null;
}

/**
 * A day named in full with its year, as a day's list is titled: "Wednesday, November 18, 2026".
 *
 * @param date - The day
 * @param language - Card language
 * @returns Its name
 */
export function monthDayTitle(date: Date, language: string): string {
  let format = fullDateFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(intlLocales(language), {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    fullDateFormats.set(language, format);
  }
  return format.format(utcCalendarDay(date));
}

/**
 * A day's name in the Narrow Month's Day List, under it its second date on a line of its own for a
 * card that sets `secondary_calendar`. For any other card it is the name it was handed, the very
 * value the binding had before the option existed. Its styles are its own.
 *
 * @param name - The day's name
 * @param date - The day
 * @param config - Card configuration
 * @param language - Card language
 * @param mark - The card language's direction mark
 * @returns What the header draws
 */
export function withSecondaryLine(
  name: TemplateResult,
  date: Date,
  config: Types.Config,
  language: string,
  mark: TextDirection.LanguageMark,
): TemplateResult {
  const secondary = monthDaySecondary(date, language, config);
  return secondary === null
    ? name
    : html`${name}
        <div
          class="secondary-date"
          style=${styleMap({
            'margin-top': '2px',
            'font-size': '0.8em',
            'font-weight': '400',
            'line-height': '1.2',
            color: 'var(--secondary-text-color)',
          })}
        >
          ${Leaves.secondaryDateText(secondary, mark)}
        </div>`;
}

/**
 * A day as the Day Panel's back button names it, from a page turned over its day (backlog item
 * 602): its weekday, month and number, short, "Wed, Dec 2".
 *
 * @param date - The day
 * @param language - Card language
 * @returns The title
 */
export function monthDayBackTitle(date: Date, language: string): string {
  let format = backTitleFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(intlLocales(language), {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    backTitleFormats.set(language, format);
  }
  return format.format(utcCalendarDay(date));
}

/**
 * The shorter forms of a day's list title, longest first: the weekday shortened, then the month,
 * then the year left out, which the month above names, then the weekday as well, and last the
 * day's number alone. Every form keeps the number, and all but the last its month, so a day of a
 * month beside the one shown is not mistaken for a day of it while there is room to say so.
 */
const SHORTER_DAY_TITLES: ReadonlyArray<Intl.DateTimeFormatOptions> = [
  { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' },
  { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' },
  { weekday: 'short', month: 'short', day: 'numeric' },
  { month: 'short', day: 'numeric' },
  { day: 'numeric' },
];

/**
 * A day's list title in every form it can take on its line, longest first: in full
 * (`monthDayTitle`), then each of `SHORTER_DAY_TITLES`, leaving out a form that reads as the one
 * before it in the language.
 *
 * @param date - The day
 * @param language - Card language
 * @returns Its titles
 */
export function monthDayTitles(date: Date, language: string): string[] {
  let formats = shorterTitleFormats.get(language);
  if (!formats) {
    formats = SHORTER_DAY_TITLES.map(
      (options) => new Intl.DateTimeFormat(intlLocales(language), { ...options, timeZone: 'UTC' }),
    );
    shorterTitleFormats.set(language, formats);
  }
  const titles = [monthDayTitle(date, language)];
  for (const format of formats) {
    const title = format.format(utcCalendarDay(date));
    if (title !== titles[titles.length - 1]) titles.push(title);
  }
  return titles;
}

//-----------------------------------------------------------------------------
// DAYS
//-----------------------------------------------------------------------------

/**
 * Whether a day is drawn as one of another month's, dimmed: a day outside the month the header
 * names. None is under `month → start: week`, whose page is the coming weeks rather than a month.
 *
 * @param date - The day
 * @param headerMonth - The 1st of the month the header names, or null under `start: week`
 * @returns True to dim it
 */
function isOtherMonth(date: Date, headerMonth: Date | null): boolean {
  return (
    headerMonth !== null &&
    (Zone.month(date) !== Zone.month(headerMonth) || Zone.year(date) !== Zone.year(headerMonth))
  );
}

/**
 * One day's cell, the box behind its events, and its date at the top inline end.
 *
 * Two items of the row's grid rather than one inside the other: the cell spans every line of
 * its column, and the date sits on the row's first line, which it is the one thing to size. The
 * cell is the day's own target (`DaySlot`), so a press on its empty space adds an event there or
 * runs `day_tap_action`; the date lets a press through to it, and the bars, lines and "+N" drawn
 * over it cover it.
 *
 * The cell is also the month's grid cell for the keyboard and assistive technology: named for its
 * day and how many events it holds, the month's tab stop where it is `focused`, and the owner of
 * the bars, lines and "+N more" starting on it (`aria-owns`), which are drawn beside it rather
 * than in it. The date it names is hidden, so the row holds cells alone. Enter on it does what a
 * press does, which it says where that opens a dialog (`aria-haspopup`), and Space opens the day's
 * panel; a narrow cell selects its day instead.
 *
 * @param date - The day's local midnight
 * @param column - Its column, from 0
 * @param headerMonth - The 1st of the month the header names; other months' days are dimmed. Null
 *   under `month → start: week`, which dims no day
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param cell - Its events counted, whether it is the tab stop, and the ids of what it owns
 * @param isWeekendDay - Whether it is a weekend day, which the week asks once (`renderWeek`)
 * @param hass - Home Assistant instance
 * @param dayLabelId - The date's id, given while the day's events are tap targets
 * @returns The cell and the date
 */
function renderDay(
  date: Date,
  column: number,
  headerMonth: Date | null,
  config: Types.Config,
  language: string,
  cell: {
    words: CellWords;
    focused: boolean;
    selected: boolean;
    foot?: TintFoot;
    owns: readonly string[];
    /** Whether it is the page's first day, which names its second calendar's month. */
    first?: boolean;
    press?: MonthDayPress;
  },
  isWeekendDay: boolean,
  hass?: Types.Hass | null,
  dayLabelId?: string,
): TemplateResult {
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(date.getTime());
  const todayTile = isToday && Leaves.isTileIndicator(config);
  const own = Leaves.ownDateColors(config, isWeekendDay, isToday, todayTile);
  const { weight, opacity } = Leaves.dateEmphasis(config, isToday, isPast);
  const otherMonth = isOtherMonth(date, headerMonth);
  const translations = Localize.getTranslations(language);
  const showsMonth = Zone.date(date) === 1 && config.show_month;
  const dashboardDirection = TextDirection.dashboardDirection(hass);
  const direction = languageDirection(language);
  // When the text runs the other way, the date's flex-start is the dashboard's inline end.
  const dateDir =
    showsMonth && dashboardDirection && direction !== dashboardDirection ? direction : undefined;
  const gridColumn = String(column + 1);

  // The date is a flex row, so the whitespace between its parts draws nothing; a literal space
  // in a part, as between "Dec" and "1", is part of the text and stays.
  // A past day's fade goes on the parts rather than the date, so it composes with the fade of a
  // day outside the header's month instead of replacing it. A part's color is written only where
  // the day has one of its own (`Leaves.ownDateColors`); the card's reaches it through the
  // stylesheet's custom property.
  const ink = (color: string | undefined) =>
    Leaves.datePartStyle({ color, 'font-weight': weight, opacity });
  const apart = cell.press?.apart === true;
  // A button of its own holds the whole date, the month a 1st names too.
  const alone = apart && !showsMonth;
  const number = html`<span
    class=${`${todayTile ? 'day today-tile' : cell.selected ? 'day month-picked' : 'day'}${alone ? ' day-opens-apart' : ''}`}
    style=${cell.selected && !todayTile ? nothing : ink(own.day ?? Leaves.inlineCardValue(config.day_color))}
    .calendarCardDaySlot=${alone ? Activation.daySlot(date.getTime()) : undefined}
    .calendarCardDayAdd=${alone ? date.getTime() : undefined}
    >${Zone.date(date)}</span
  >`;
  const named = showsMonth
    ? firstOfMonthParts(date, language, translations).map((part) =>
        part.day
          ? number
          : html`<span
              class="month-date-month"
              style=${ink(own.month ?? Leaves.inlineCardValue(config.month_color))}
              >${part.text}</span
            >`,
      )
    : [number];
  const parts =
    apart && showsMonth
      ? [
          html`<span
            class="month-date day-opens-apart"
            .calendarCardDaySlot=${Activation.daySlot(date.getTime())}
            .calendarCardDayAdd=${date.getTime()}
            >${named}</span
          >`,
        ]
      : named;
  const secondary = cellSecondary(date, config, language, cell.first === true);

  return html`
    <div
      aria-haspopup=${cell.press?.opens ? nothing : 'dialog'}
      class=${classMap({
        'month-day': true,
        today: isToday,
        tomorrow: isTomorrow,
        'past-day': isPast,
        'other-month': otherMonth,
        weekend: isWeekendDay,
        ...cell.foot?.classes,
      })}
      style=${styleMap({ gridColumn, ...cell.foot?.style })}
      role="gridcell"
      tabindex=${cell.focused ? '0' : '-1'}
      aria-label=${cell.words.full}
      aria-owns=${cell.owns.length > 0 ? cell.owns.join(' ') : nothing}
      aria-current=${isToday ? 'date' : nothing}
      aria-selected=${cell.selected ? 'true' : nothing}
      .calendarCardDaySlot=${Activation.daySlot(date.getTime())}
      .calendarCardMonthCell=${date.getTime()}
    ></div>
    <div
      class="month-date"
      dir=${dateDir ?? nothing}
      id=${secondary === null ? (dayLabelId ?? nothing) : nothing}
      style=${styleMap(dateDir ? { gridColumn, justifyContent: 'flex-start' } : { gridColumn })}
      aria-hidden="true"
    >
      ${withCellSecondary(parts, secondary, opacity, dayLabelId, () => dayLabelText(date, showsMonth, language, translations, config))}
    </div>
  `;
}

/**
 * A Wide Month day's second date, as its cell draws it: the day alone, its month named on the
 * calendar's 1st and on the page's first day. `null` for a card that sets no `secondary_calendar`,
 * or a calendar the browser cannot write.
 *
 * @param date - The day
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param first - Whether it is the page's first day
 * @returns The date, or `null`
 */
export function cellSecondary(
  date: Date,
  config: Types.Config,
  language: string,
  first: boolean,
): Secondary.SecondaryText | null {
  const calendar = Secondary.secondaryCalendarOf(config);
  return calendar === null
    ? null
    : Secondary.secondaryDate(date, calendar, language, 'cell', first);
}

/**
 * What a tappable event's description says of its Wide Month day while the card draws a second
 * date: the date as drawn, then the second date in full and as it is read, "13, 3 Tevet 5787".
 *
 * @param date - The day
 * @param showsMonth - Whether the date names its month, as a 1st does
 * @param language - Card language
 * @param translations - The card language's strings
 * @param config - Card configuration
 * @returns The description
 */
function dayLabelText(
  date: Date,
  showsMonth: boolean,
  language: string,
  translations: Types.Translations,
  config: Types.Config,
): string {
  const drawn = showsMonth
    ? firstOfMonthParts(date, language, translations)
        .map((part) => part.text)
        .join('')
    : String(Zone.date(date));
  const secondary = monthDaySecondary(date, language, config);
  return secondary === null
    ? drawn
    : `${drawn}${translations.separator}${secondary.spoken ?? secondary.text}`;
}

/**
 * A Wide Month day's date parts, before them its second date, in the corner its number leaves
 * free. For a card that draws none (`second` is `null`) they are the parts it was handed, the
 * very value the binding had before the option existed, so the cell's markup is the same node for
 * node. Its styles are its own, so the card's stylesheet is the same with the option set or not,
 * and it gives way to the number rather than push it: it draws the widest of its forms that fits
 * ({@link firstThatFits}), and where even its day does not fit, nothing, never a cut-off digit.
 *
 * A tappable event names its day's date as its description, by the id the date carries. With a
 * second date drawn, that id moves from the date to a hidden label after the parts, which says
 * both dates as they are read: the date itself would add its drawn second date to the number,
 * "313", or Hebrew letters a screen reader may not read.
 *
 * @param parts - The date's parts: its number, and on a 1st its month
 * @param second - The second date, from {@link cellSecondary}
 * @param opacity - A past day's fade, which its number takes too
 * @param labelId - The id a tappable event's description names, where events are tappable
 * @param labelText - What that description says
 * @returns The parts to draw
 */
export function withCellSecondary(
  parts: TemplateResult[],
  second: Secondary.SecondaryText | null,
  opacity: string | undefined,
  labelId: string | undefined,
  labelText: () => string,
): TemplateResult[] {
  if (second === null) return parts;
  const forms = [second.text, ...(second.narrower ?? []), ''];
  const alternate = html`<span
    class="secondary-date"
    style=${styleMap({
      'margin-inline-end': 'auto',
      'padding-inline-end': '4px',
      'min-width': '0',
      ...FIT_LINE,
      'font-size': '0.8em',
      'font-weight': '400',
      color: 'var(--secondary-text-color)',
      opacity,
    })}
    >${firstThatFits(forms)}</span
  >`;
  const label =
    labelId === undefined
      ? []
      : [html`<span class="label-name" id=${labelId}>${labelText()}</span>`];
  return [alternate, ...parts, ...label];
}

/**
 * A line one text high that keeps its first line and hides the rest: a wrapping flex line whose
 * overflow is clipped below the first. The lines it hides start a line further down, so a tall
 * mark on one of them (Thai's, above its letters) cannot reach into the line drawn. Clipped
 * without scrolling where the browser can, so finding a hidden form in the page cannot scroll it
 * into view and leave it there.
 */
const FIT_LINE = {
  display: 'flex',
  'flex-wrap': 'wrap',
  'align-content': 'flex-start',
  'row-gap': '1em',
  height: '1em',
  overflow: typeof CSS !== 'undefined' && CSS.supports?.('overflow', 'clip') ? 'clip' : 'hidden',
} as const;

/**
 * Forms of one date, widest first, drawn so that only the first that fits its line shows: a
 * Wide Month cell's named date, then its month shortened, then its day alone, then nothing.
 * Done in layout, so nothing is measured and nothing is redrawn as the card's width changes.
 *
 * Each level is a {@link FIT_LINE} holding the narrower forms first, at no width of their own,
 * then the widest form. Where the widest fits, it shares the first line and takes all of its
 * space, so the narrower forms before it get none and are clipped away. Where it does not, it
 * wraps to the hidden second line, and the narrower forms take the whole first line and choose
 * among themselves the same way.
 *
 * @param forms - The forms, widest first, at least two, the last one empty
 * @returns The levels to draw
 */
function firstThatFits(forms: string[]): TemplateResult[] {
  const [widest, ...narrower] = forms;
  const rest =
    narrower.length > 1
      ? html`<span style=${styleMap({ ...FIT_LINE, flex: '1 1 0', 'min-width': '0' })}
          >${firstThatFits(narrower)}</span
        >`
      : html`<span style=${styleMap({ flex: '1 1 0', 'min-width': '0' })}>${narrower[0]}</span>`;
  return [rest, html`<span style=${styleMap({ flex: '1000000 0 auto' })}>${widest}</span>`];
}

//-----------------------------------------------------------------------------
// EVENTS
//-----------------------------------------------------------------------------

/**
 * The configuration a bar is drawn with: Grid's banner, filled with its calendar's color and
 * written in its ink.
 *
 * A bar is a filled shape, so where the card leaves `event_background_opacity` at its shipped 0
 * it takes Grid's tint, and where it leaves the title's and the times' colors at theirs, they
 * take the calendar's ink, as Grid's banner does. A value the card or the `month:` block sets
 * reaches the bars as it reaches the lines.
 *
 * @param config - Card configuration, resolved for month
 * @returns The configuration for its bars
 */
function barConfig(config: Types.Config): Types.Config {
  const ink = (value: string | undefined, shipped: string | undefined) =>
    value === shipped ? EntityColors.ACCENT_TEXT_SENTINEL : value;
  return {
    ...config,
    event_background_opacity:
      config.event_background_opacity > 0
        ? config.event_background_opacity
        : (ViewConfig.TIME_GRID_DEFAULT_OVERRIDES.event_background_opacity ??
          config.event_background_opacity),
    event_color: ink(config.event_color, DEFAULT_CONFIG.event_color) ?? config.event_color,
    time_color: ink(config.time_color, DEFAULT_CONFIG.time_color) ?? config.time_color,
  };
}

/**
 * What a line says at its inline end: its start time, or on a later day of an overnight event
 * "until" its end, or nothing on a day the event fills whole. A time at a day's first moment is
 * the day's edge, as on Grid's banner, and draws none.
 *
 * @param item - The line
 * @param config - Card configuration, resolved for month
 * @param language - Card language code, for its strings and a 12-hour day period
 * @param hass - Home Assistant, for the time format
 * @returns The text, or null
 */
function lineTime(
  item: MonthLayout.MonthItem,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): string | null {
  const { event, placement } = item;
  if (!event.start.dateTime || !event.end.dateTime) return null;
  const use24h = FormatUtils.resolveTimeFormat24h(config, hass);
  const reading = (date: Date) =>
    FormatUtils.isolateClockReadings(
      FormatUtils.formatTime(date, use24h, config.time_two_digit_hours, language),
    );
  if (!placement.continuesBefore) return reading(Zone.parse(event.start.dateTime));
  const end = Zone.parse(event.end.dateTime);
  return end.getTime() === Dates.startOfDay(end).getTime()
    ? null
    : Localize.getTranslations(language).untilTime.replace('{time}', () => reading(end));
}

/**
 * One timed event on one day: Column's row trimmed to a line, its accent bar, its title cut to
 * the line, and its start time at the line's end in the time's size and color.
 *
 * A tappable line is a button for a pointer and for assistive technology, which finds it in its
 * day's cell, but no tab stop: the day's panel is the keyboard's way to it, so a busy month adds
 * no stops of its own.
 *
 * @param item - The line
 * @param line - The line it takes under the date, from 0
 * @param lines - How many lines it takes from there, more than one where its text is set larger
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param id - Its id, which its day's cell owns it by
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether the line is a tap target of its own
 * @param dayLabelId - The id of its day's date, which describes a tappable line
 * @param onTint - Whether its day is tinted, today's or the weekend's (`tintedDays`)
 * @returns The line
 */
function renderLine(
  item: MonthLayout.MonthItem,
  line: number,
  lines: number,
  config: Types.Config,
  language: string,
  id: string,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  onTint = false,
): TemplateResult {
  const { event, placement } = item;
  const presentation = Presentation.buildEventPresentation(event, config, language, hass);
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const parts = presentation.contentParts;
  const time = parts.shouldShowTime ? lineTime(item, config, language, hass) : null;
  const names = Presentation.lineNames(event, presentation);
  const label = Leaves.renderLabelRun(parts, event._matchedConfig, hass, names !== undefined);
  // A calendar's own title color, as a row's title takes it (`Leaves.renderEventTitle`); the
  // card's reaches the title through its custom property.
  const ownColor = event._matchedConfig?.color;
  const titleColor =
    ownColor && !EntityColors.isAccentTextSentinel(ownColor) ? { color: ownColor } : undefined;
  // A private event's Private follows a lock, last in the label run, in the title's color.
  const lock = event._privateTitle
    ? PrivateLock.renderRowLock(titleColor?.color ?? 'var(--calendar-card-color-event)')
    : nothing;
  const labels = lock === nothing ? label : label === nothing ? lock : [label, lock];

  return html`
    <div
      class=${classMap({
        event: true,
        'month-line': true,
        'past-event': presentation.isPastEvent,
        // Only where they change something, a past line's time: on a tinted day, and in a color
        // the card sets.
        'on-tint': onTint && presentation.isPastEvent,
        'own-time-color': presentation.isPastEvent && ownTimeColor(config),
        'event-now': presentation.isNow,
        'event-interactive': tap !== undefined,
        'search-ring': event._searchRing === true,
        [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
      })}
      style=${styleMap({
        gridColumn: String(placement.columnIndex + 1),
        // A line set larger takes its lines from the top, at its own height, rather than
        // stretching over them.
        ...(lines > 1
          ? { gridRow: `${line + 2} / span ${lines}`, alignSelf: 'start' }
          : { gridRow: String(line + 2) }),
        '--calendar-card-event-accent-bar-color': presentation.entityAccentColor,
        ...(presentation.entityAccentBackgroundColor
          ? { backgroundColor: presentation.entityAccentBackgroundColor }
          : {}),
        ...presentation.accentTextProperties,
        ...presentation.textScaleProperties,
      })}
      id=${id}
      role=${tap ? 'button' : nothing}
      tabindex=${tap ? '-1' : nothing}
      aria-describedby=${tap && dayLabelId ? dayLabelId : nothing}
      data-gives-way=${Leaves.givesWay(parts, event._matchedConfig) ? '' : nothing}
      .calendarCardEventTap=${tap}
      .calendarCardDaySlot=${Activation.COVERED}
    >
      ${Leaves.renderAccentBar()}
      ${Leaves.withHiddenLabelNames(
        names,
        labels === nothing ? nothing : html`<span class="month-line-label">${labels}</span>`,
      )}
      <span
        class="month-line-title"
        dir=${presentation.titleDir ?? nothing}
        style=${titleColor ? styleMap(titleColor) : nothing}
        >${event.summary ?? ''}</span
      >
      ${time === null ? nothing : html`<span class="month-line-time">${time}</span>`}
    </div>
  `;
}

/**
 * A day's "+N more", on its last line: the events it has no room for, counted. In a short grid it
 * is "+N" at the end of the day's last item instead (`monthLastLines`), under the same name.
 *
 * A button named for its day and its count, which keeps its press from becoming a press on the
 * card or on the day beneath it, and opens the day's panel. Out of the Tab order, as the lines
 * are: Enter on its day's cell opens the same panel.
 *
 * @param column - The day's column, from 0
 * @param date - The day
 * @param count - Events it hides
 * @param capacity - Lines under the date; this takes the last
 * @param language - Card language
 * @param hass - Home Assistant, which says which way the dashboard runs
 * @param more - Opens the day's panel, if the card opens one
 * @param parts - What its count holds, where it counts to-dos too: ", 2 events, 6 to-dos"
 * @param short - Whether it ends the day's last item, as "+N"
 * @returns The button
 */
function renderMore(
  column: number,
  date: Date,
  count: number,
  capacity: number,
  language: string,
  hass?: Types.Hass | null,
  more?: MonthOptions['more'],
  parts = '',
  short: 'ends' | 'alone' | undefined = undefined,
  ended = 0,
): TemplateResult {
  const text = TextDirection.inLanguageDirection(
    Localize.getTranslations(language).moreEvents.replace('{count}', () => String(count)),
    TextDirection.languageMark(language, hass),
  );
  const drawn = `+${count}`;
  const over =
    ended > 0
      ? `${Localize.getTranslations(language).separator}${Localize.getTranslations(
          language,
        ).endedCount.replace('{count}', () => String(ended))}`
      : '';
  return html`<button
    class="month-more"
    ?data-ends=${short === 'ends'}
    type="button"
    id=${monthItemId(date, 'more')}
    tabindex="-1"
    style=${short === 'ends' ? nothing : styleMap({ gridColumn: String(column + 1), gridRow: String(capacity + 1) })}
    aria-label=${`${short && !text.includes(drawn) ? `${drawn} ` : ''}${text}${parts}, ${Leaves.dayName(date, language)}${over}`}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      more?.(date, ev.currentTarget as HTMLElement);
    }}
    .calendarCardDaySlot=${Activation.COVERED}
  >
    ${short ? html`<bdi dir="ltr">${drawn}</bdi>` : text}
  </button>`;
}

//-----------------------------------------------------------------------------
// MONTH
//-----------------------------------------------------------------------------

/** What a tinted month keeps free at a week's foot for its lines, in pixels, as its date probe does. */
const TINT_LINE_ROOM = 5;

/** How strongly a calendar tints its days, in percent of its color: under a bar's 20. */
const TINT_OPACITY = 13;

/** The same for the third wash on a day, so a name and a line keep their contrast over all three. */
const THIRD_TINT_OPACITY = 6;

/** The accent of a tinted range, and its wash in each place on a day, as its bar would take them. */
function tintColors(
  { event }: MonthTints.MonthTint,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
) {
  const at = (event_background_opacity: number) =>
    Presentation.buildEventPresentation(
      event,
      { ...config, event_background_opacity },
      language,
      hass,
    );
  const { entityAccentColor: line, entityAccentBackgroundColor: wash } = at(TINT_OPACITY);
  const third = at(THIRD_TINT_OPACITY).entityAccentBackgroundColor;
  return { line, washes: [wash, wash, third] };
}

/**
 * A tinted range's washes behind its days: one, or one for each stretch with a place of its own.
 *
 * Laid over the week's grid rather than on its cells, and behind them: a weekend's shade, a pressed
 * day's wash, today's tile and the focus ring all paint over it as they do over the card. For the
 * eye alone, since the range's name and each day's list say it.
 *
 * @param tint - The range
 * @param colors - Its colors
 * @param firstColumn - The grid line its first day starts at, from 1
 * @returns The washes, none where a day draws its most already (`MonthTints.TINT_WASHES`)
 */
function renderTint(
  { stretches }: MonthTints.MonthTint,
  colors: ReturnType<typeof tintColors>,
  firstColumn = 1,
): TemplateResult[] {
  // Stretches of one strength are one wash, so no seam shows between them.
  const washes: Array<{ from: number; to: number; color: string }> = [];
  for (const { from, to, place } of stretches) {
    const color = colors.washes[place];
    if (place >= MonthTints.TINT_WASHES) continue;
    const last = washes[washes.length - 1];
    if (last?.color === color && last.to === from - 1) last.to = to;
    else washes.push({ from, to, color });
  }
  return washes.map(
    ({ from, to, color }) =>
      html`<div
        class="month-tint"
        style=${styleMap({
          gridColumn: `${from + firstColumn} / span ${to - from + 1}`,
          backgroundColor: color,
        })}
        aria-hidden="true"
      ></div>`,
  );
}

/** The lines at the foot of a day's cell, as its classes and custom properties. */
interface TintFoot {
  readonly classes: Readonly<Record<string, boolean>>;
  readonly style: Readonly<Record<string, string>>;
}

/**
 * The lines its tinted ranges draw at the foot of a day's cell.
 *
 * On the cell rather than on the range, so they stand over whatever color the day has, an opaque
 * weekend's too, and under what is drawn in it and its focus ring. A line stops short of the day's
 * edge where its range begins or ends, and covers the day's rule where it comes from the day
 * before.
 *
 * @param tints - The week's ranges
 * @param colors - Their colors, in the same order
 * @param column - The day's column
 * @returns The cell's classes and properties, none where no range has a line there
 */
function tintFoot(
  tints: ReadonlyArray<MonthTints.MonthTint>,
  colors: ReadonlyArray<ReturnType<typeof tintColors>>,
  column: number,
): TintFoot {
  const classes: Record<string, boolean> = {};
  const style: Record<string, string> = {};
  tints.forEach(({ placement, stretches, shared }, index) => {
    const { columnIndex: from, span, continuesBefore, continuesAfter } = placement;
    const place = stretches.find((each) => each.from <= column && column <= each.to)?.place;
    if (place === undefined || place >= MonthTints.TINT_LINES) return;
    const name = place === 0 ? 'first' : 'second';
    const start = column > from ? '-1px' : continuesBefore ? '0px' : '3px';
    const end = column < from + span - 1 || continuesAfter ? '0px' : '3px';
    classes[`tint-${name}`] = true;
    classes['tint-thin'] = tints.some((each) => each.shared);
    style[`--calendar-card-month-foot-${name}`] = colors[index].line;
    style[`--calendar-card-month-foot-${name}-ends`] = `${start} ${end}`;
    // Under other washes a line takes more of the text's color, for its contrast.
    if (shared) style[`--calendar-card-month-foot-${name}-share`] = '30%';
  });
  return { classes, style };
}

/**
 * One week row: its seven cells, its week number in the first cell's corner, then its bars,
 * lines and "+N", each placed on its line.
 *
 * @param week - The row
 * @param index - Its place among the rows, from 0
 * @param headerMonth - The 1st of the month the header names, or null under `month → start: week`
 * @param config - Card configuration, resolved for month, in the cells' sizes ({@link cellConfig})
 * @param language - Card language
 * @param capacity - Lines under a date
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether events are tap targets of their own
 * @param focusKey - The date of the month's tab stop, `YYYY-MM-DD`
 * @param more - Opens a day's panel from its "+N more"
 * @param linesAt - How many lines a to-do set at a scale takes (`monthLinesAt`)
 * @param selectedKey - The explicitly picked day, `YYYY-MM-DD`
 * @param emptyDays - What may be said of a day without events, which only a whole load may count;
 *   nothing while its events are still to come, which it says itself
 * @param press - What a press on a day does
 * @returns The row
 */
function renderWeek(
  week: MonthWeek,
  index: number,
  headerMonth: Date | null,
  config: Types.Config,
  language: string,
  capacity: number,
  hass?: Types.Hass | null,
  eventsTappable = false,
  focusKey = '',
  more?: MonthOptions['more'],
  linesAt: (scale: number) => number = monthLinesAt(),
  selectedKey?: string,
  emptyDays?: EmptyDays,
  press?: MonthDayPress,
): TemplateResult {
  const lines = Math.max(0, capacity);
  const short = MonthLayout.isShortGrid(lines);
  const dayLabelIds = week.starts.map((start) =>
    eventsTappable ? Activation.dayLabelId(start.getTime()) : undefined,
  );
  const bars = barConfig(config);
  // Each day's weekend asked once, for its cell and for the tint its past lines' times sit on.
  const weekend = week.starts.map((start) => FormatUtils.isWeekendDate(start, hass));
  const tinted = tintedDays(week.starts, weekend, config).map(
    (shaded, column) =>
      shaded ||
      week.tints.some(
        ({ placement: { columnIndex, span } }) =>
          column >= columnIndex && column < columnIndex + span,
      ),
  );
  const weekNumber = MonthDay.monthWeekNumber(week.starts[0], index, config);
  const visible = week.layout.placements.filter((placement) => placement.visible);
  // A day's to-dos, on the tracks its events leave free or yield to its first open timed to-do.
  const todos = week.starts.map((date, column) => {
    const day = week.days[column]?.todos;
    return todoLeaves(day)?.month(day, {
      column,
      date,
      capacity: lines,
      layout: week.layout,
      promotedTrack: week.promoted?.get(column),
      showLabels: config.show_labels !== false,
      scaled: TextScale.scalerFor(config),
      linesAt,
      weekNumber,
      short,
      unnamed: week.unnamed.get(column)?.length,
      monthText:
        Zone.date(date) === 1 && config.show_month
          ? firstOfMonthParts(date, language, Localize.getTranslations(language))
              .filter((part) => !part.day)
              .map((part) => part.text)
              .join('')
          : '',
      more,
    });
  });
  // A short grid's busy days end in their next item and "+N", which counts the to-dos the day could
  // not draw too.
  const lastLines = short
    ? MonthLayout.monthLastLines(
        week.layout,
        (column) => (todos[column]?.onMore ?? 0) + (week.unnamed.get(column)?.length ?? 0),
      )
    : [];
  const countsMore = (column: number) =>
    short
      ? lastLines.some((last) => last.column === column && last.count > 0)
      : week.layout.days[column].more;
  // A promoted to-do is read where it sits: after any bars and before the first timed event.
  const owns = week.starts.map((start, column) => {
    const todoIds = todos[column]?.owns ?? [];
    const at = week.promoted?.get(column);
    const ids = visible
      .filter(({ item }) => item.placement.columnIndex === column)
      .map(({ line }) => monthItemId(start, line));
    const [promoted, ...otherTodoIds] = at === undefined ? [] : todoIds;
    if (promoted !== undefined && at !== undefined) {
      const before = ids.indexOf(monthItemId(start, at + 1));
      ids.splice(before === -1 ? ids.length : before, 0, promoted);
    }
    if (week.dateNames.has(column)) ids.unshift(monthItemId(start, 'tint'));
    for (const last of lastLines) {
      if (last.item?.placement.columnIndex === column) ids.push(monthItemId(start, lines - 1));
    }
    if (countsMore(column)) ids.push(monthItemId(start, 'more'));
    ids.push(...(promoted === undefined ? todoIds : otherTodoIds));
    return ids;
  });

  const colors = week.tints.map((tint) => tintColors(tint, bars, language, hass));
  // A tinted range's name: the bar its event would be, without the fill its days have.
  const unfilled = { ...bars, event_background_opacity: 0 };
  const renderName = (
    { event, shared }: MonthTints.MonthTint,
    placement: MonthLayout.MonthItem['placement'],
    line: number | 'tint',
    span = 1,
  ) => {
    // On the last line it stands at the week's foot, on its own line there.
    const toEnd = line !== 'tint' && line + span === lines;
    return renderBanner(
      event,
      placement,
      line === 'tint' ? 1 : line + 2,
      unfilled,
      language,
      hass,
      eventsTappable,
      dayLabelIds[placement.columnIndex],
      {
        firstColumn: 1,
        className: line === 'tint' ? 'month-tint-beside' : 'month-tint-name',
        id: monthItemId(week.starts[placement.columnIndex], line),
        tabIndex: '-1',
        rows: span,
        toEnd,
        overTints: shared,
        labelAtStart: true,
      },
    );
  };
  const renderItem = (item: MonthLayout.MonthItem, line: number, span: number) => {
    const { columnIndex } = item.placement;
    const id = monthItemId(week.starts[columnIndex], line);
    return item.kind === 'bar'
      ? renderBanner(
          item.event,
          item.placement,
          line + 2,
          bars,
          language,
          hass,
          eventsTappable,
          dayLabelIds[columnIndex],
          {
            firstColumn: 1,
            className: 'month-bar',
            id,
            tabIndex: '-1',
            rows: span,
            labelAtStart: true,
          },
        )
      : renderLine(
          item,
          line,
          span,
          config,
          language,
          id,
          hass,
          eventsTappable,
          dayLabelIds[columnIndex],
          tinted[columnIndex],
        );
  };
  const renderDayMore = (
    column: number,
    count: number,
    hidden: readonly MonthLayout.MonthItem[],
    ends?: 'ends' | 'alone',
  ) => {
    const todo = week.days[column]?.todos;
    const onMore = todos[column]?.onMore ?? 0;
    const counted = [...hidden.map(({ event }) => event), ...(week.unnamed.get(column) ?? [])];
    return renderMore(
      column,
      week.starts[column],
      count,
      lines,
      language,
      hass,
      more,
      todoLeaves(todo)?.more(todo, count - onMore, onMore),
      ends,
      counted.filter((event) => Presentation.isEventPast(event, config)).length,
    );
  };

  return html`
    <div
      class="month-week"
      role="row"
      style=${styleMap({
        gridTemplateRows: `auto${lines > 0 ? ` repeat(${lines}, auto)` : ''} minmax(0, 1fr)`,
      })}
    >
      ${week.starts.map((start, column) => {
        const own = week.days[column];
        const events = (own?.events ?? []).filter((event) => !event._isEmptyDay);
        const todo = todoLeaves(own?.todos)?.narrow(own?.todos, events);
        const day = renderDay(
          start,
          column,
          headerMonth,
          config,
          language,
          {
            words: cellWords(start, events, emptyDays, todo, config, language, hass),
            focused: FormatUtils.getLocalDateKey(start) === focusKey,
            selected: FormatUtils.getLocalDateKey(start) === selectedKey,
            owns: owns[column],
            first: index === 0 && column === 0,
            press,
            foot: tintFoot(week.tints, colors, column),
          },
          weekend[column],
          hass,
          dayLabelIds[column],
        );
        return day;
      })}
      ${
        weekNumber === null
          ? nothing
          : html`<div class="month-week-number" aria-hidden="true">${weekNumber}</div>`
      }
      ${[
        ...visible.map((placement) => {
          const { item, line, lines: span } = placement;
          const tint = week.names.get(placement);
          return tint ? renderName(tint, item.placement, line, span) : renderItem(item, line, span);
        }),
        ...week.tints.flatMap((tint, at) => renderTint(tint, colors[at])),
        ...[...week.dateNames].map(([column, tint]) => renderName(tint, nameAt(column, 1), 'tint')),
      ]}
      ${[
        ...week.layout.days.map((_, column) => {
          if (short) {
            const last = lastLines.find((each) => each.column === column);
            if (!last) return nothing;
            const more =
              last.count > 0
                ? renderDayMore(column, last.count, last.hidden, last.item ? 'ends' : 'alone')
                : nothing;
            const from = last.item?.placement;
            // The line gives the count its room, whatever its digits, so the two share a box.
            return last.item === null
              ? more
              : html`<div
                  class="month-last"
                  style=${styleMap({
                    gridColumn: `${from!.columnIndex + 1} / span ${from!.span}`,
                    gridRow: String(lines + 1),
                  })}
                >
                  ${renderItem(last.item, lines - 1, 1)}${more}
                </div>`;
          }
          const day = week.layout.days[column];
          // Where an event is hidden, its "+N more" counts the to-dos the day could not draw too.
          return day.more
            ? renderDayMore(
                column,
                day.hidden.length +
                  (todos[column]?.onMore ?? 0) +
                  (week.unnamed.get(column)?.length ?? 0),
                day.hidden,
              )
            : nothing;
        }),
        // A week's to-do lines, one place per day after the disclosures, each placed on its own
        // track: never in a day cell's place, so the cell is never drawn anew as its to-dos come
        // and go, which would take focus and the Day Panel's anchor with it.
        ...(todos.some(Boolean)
          ? week.starts.map((_, column) => todos[column]?.items ?? nothing)
          : []),
        ...(emptyDays === undefined && lines > 0
          ? week.starts.map(
              (_, column) =>
                html`<div
                  class="month-waits"
                  style=${`grid-column:${column + 1}`}
                  aria-hidden="true"
                >
                  …
                </div>`,
            )
          : []),
      ]}
    </div>
  `;
}

/**
 * A weekday name's own color: a weekend's in the weekend's weekday color where the card sets
 * one, else none, which the stylesheet's applies.
 *
 * @param day - A day of its column
 * @param config - Card configuration, resolved for month
 * @param hass - Home Assistant, whose country or language decides the weekend
 * @returns An inline style, or nothing
 */
function weekdayStyle(day: Date, config: Types.Config, hass?: Types.Hass | null) {
  const color = FormatUtils.isWeekendDate(day, hass) ? config.weekend_weekday_color : undefined;
  return color ? styleMap({ color }) : nothing;
}

/**
 * The weekday names, the month grid's header row: each a column header named in full for
 * assistive technology. In the narrow form over a gutter where week numbers are drawn, which,
 * as the numbers, is hidden from it, so every row holds seven cells.
 *
 * @param starts - The first row's days
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param hass - Home Assistant, whose country or language decides the weekend
 * @param gutter - Whether a gutter for week numbers comes first
 * @param names - The names to draw, Sunday first; the language's short ones without
 * @returns The names
 */
function renderWeekdays(
  starts: readonly Date[],
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  gutter = false,
  names: ReadonlyArray<string> = Localize.getTranslations(language).daysOfWeek,
): TemplateResult {
  const mark = TextDirection.languageMark(language, hass);
  return html`<div class="month-weekdays" role="row">
    ${gutter ? html`<div class="month-weekday-gutter" aria-hidden="true"></div>` : nothing}
    ${starts.map(
      (start) =>
        html`<div
          class=${classMap({
            'month-weekday': true,
            weekend: FormatUtils.isWeekendDate(start, hass),
          })}
          style=${weekdayStyle(start, config, hass)}
          role="columnheader"
          aria-label=${weekdayName(start, language)}
        >
          ${TextDirection.inLanguageDirection(names[Zone.day(start)], mark)}
        </div>`,
    )}
  </div>`;
}

/** The configuration each configuration's cells are drawn with, so a render builds each once. */
const cellConfigs = new WeakMap<Types.Config, Types.Config>();

/**
 * The configuration the wide month's lines and bars are drawn with: the card's, its event and time
 * sizes replaced by the month's cell sizes (`cell_event_font_size`, `cell_time_font_size`). Drawn
 * from it, an event's presentation and its `text_scale` start from the size its line is set in, so
 * a line at 1.5 is one and a half times the cell's size rather than the list's.
 *
 * @param config - Card configuration, resolved for month
 * @returns The configuration for the wide month's days
 */
export function cellConfig(config: Types.Config): Types.Config {
  const known = cellConfigs.get(config);
  if (known) return known;
  const cells: Types.Config = {
    ...config,
    event_font_size: ViewConfig.resolveMonthOption(config, 'cell_event_font_size'),
    time_font_size: ViewConfig.resolveMonthOption(config, 'cell_time_font_size'),
  };
  cellConfigs.set(config, cells);
  return cells;
}

/** What each configuration's wide month writes on itself for its cells' sizes. */
const cellStyles = new WeakMap<Types.Config, Readonly<Record<string, string>>>();

/**
 * The custom properties the wide month writes on itself over the card's: each the card writes
 * differently for the cells' configuration ({@link cellConfig}), so every rule inside the weeks
 * that reads the event or time size, and the room derived from them, takes the cell's, while the
 * day's list and the panel, outside the month, keep the card's.
 *
 * @param config - Card configuration, resolved for month
 * @returns The properties, by name
 */
function cellStyle(config: Types.Config): Readonly<Record<string, string>> {
  const known = cellStyles.get(config);
  if (known) return known;
  const card = generateCustomPropertiesObject(config);
  const cells = generateCustomPropertiesObject(cellConfig(config));
  const style = Object.fromEntries(
    Object.entries(cells).filter(([property, value]) => card[property] !== value),
  );
  cellStyles.set(config, style);
  return style;
}

/**
 * Which of a week's days a tint shades, today's or the weekend's, each only where it paints, as
 * the stylesheet shades them (`tintProperties`). A past line's time on one fades less, so it holds
 * its contrast over the tint (".month-line-time").
 *
 * @param starts - The week's days
 * @param weekend - Whether each is a weekend day, by column
 * @param config - Card configuration, resolved for month
 * @returns Whether each day is tinted, by column
 */
export function tintedDays(
  starts: readonly Date[],
  weekend: readonly boolean[],
  config: Types.Config,
): boolean[] {
  const weekendTint = ColorMix.paintsSomething(
    ViewConfig.resolveMonthOption(config, 'weekend_background_color'),
  );
  const todayTint = ColorMix.paintsSomething(
    ViewConfig.resolveMonthOption(config, 'today_background_color'),
  );
  return starts.map(
    (start, column) =>
      (todayTint && Leaves.classifyDay(start.getTime()).isToday) ||
      (weekendTint && weekend[column] === true),
  );
}

/**
 * Whether the card sets the times' own color, so a past line's time fades as its title does
 * rather than less (".month-line-time"). Marked on the line, so the rule reads the fade on the
 * time itself, where a rule on a line or its time can set it.
 *
 * @param config - Card configuration, resolved for month
 * @returns Whether the times take a color of the card's
 */
export function ownTimeColor(config: Types.Config): boolean {
  return config.time_color !== DEFAULT_CONFIG.time_color;
}

/**
 * The weekend's and today's tints as the month's custom properties, which a day's cell reads in
 * either form. Each is written only where it paints, so the stylesheet's transparent fallback is
 * the off state, as Grid's are, and the shipped mix takes its floor where the browser has no
 * color-mix() (`ColorMix.floorColor`).
 *
 * @param config - Card configuration, resolved for month
 * @returns The properties to write on the month
 */
export function monthTintProperties(config: Types.Config): Record<string, string> {
  const weekend = ViewConfig.resolveMonthOption(config, 'weekend_background_color');
  const today = ViewConfig.resolveMonthOption(config, 'today_background_color');
  return {
    ...(ColorMix.paintsSomething(weekend)
      ? { '--calendar-card-month-weekend': ColorMix.floorColor(weekend) }
      : {}),
    ...(ColorMix.paintsSomething(today)
      ? { '--calendar-card-month-today': ColorMix.floorColor(today) }
      : {}),
  };
}

/**
 * The custom property a month page writes on itself for the week rows it draws, where they are
 * not six: under `month → start: week` with fewer `weeks`. The stylesheet reads six without it.
 */
export const MONTH_ROWS_PROPERTY = '--calendar-card-month-rows';

/** How many of a small month's weeks are in view over a list that runs on, for the stylesheet. */
const MONTH_SHOWN_PROPERTY = '--calendar-card-month-shown';

/** What a month page draws, beyond its days, from its first day and the configuration. */
interface MonthPage {
  /** The week rows (`ViewConfig.monthWeekRows`). */
  readonly rows: number;
  /** The 1st of the month the header names, which other months' days are dimmed against. */
  readonly headerMonth: Date;
  /** `headerMonth`, or null under `month → start: week`, which dims no day. */
  readonly dimAgainst: Date | null;
  /**
   * The grid's name for assistive technology: the month the header names, or under
   * `start: week`, which shows no one month, the dates it spans ("Nov 23 – Dec 20").
   */
  readonly name: string;
  /** The rows, for the stylesheet, where they are not six ({@link MONTH_ROWS_PROPERTY}). */
  readonly style: Readonly<Record<string, string>>;
}

/**
 * What a month page draws beyond its days.
 *
 * @param rowsStart - The first row's first day
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @returns The page
 */
function monthPage(rowsStart: Date, config: Types.Config, language: string): MonthPage {
  const rows = ViewConfig.monthWeekRows(config);
  const range = { start: rowsStart, days: rows * 7 };
  const headerMonth = Paging.majorityMonth(range);
  const rolling = ViewConfig.monthStartsAtWeek(config);
  return {
    rows,
    headerMonth,
    dimAgainst: rolling ? null : headerMonth,
    name: rolling
      ? Paging.rangeLabel(range, language, new Date())
      : Paging.monthHeading(headerMonth, language),
    style: rows === ViewConfig.MONTH_ROWS ? {} : { [MONTH_ROWS_PROPERTY]: String(rows) },
  };
}

/**
 * Render a month page: the weekday names, then its week rows of seven days, six or under
 * `month → start: week` its `weeks`, or the narrow form where the card hands one
 * (`MonthOptions.narrow`).
 *
 * @param days - Grouped days of the page, which hold only days with events
 * @param rowsStart - The first row's first day, which is the first weekday
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param capacity - Lines that fit under a date, as the card last measured them
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each bar, line and row is a tap target of its own
 * @param options - What "+N more" opens, the narrow form's selected day and lists, and the day
 *   the keyboard's tab stop is on
 * @returns The month
 */
export function renderMonthGroupedEvents(
  days: ReadonlyArray<Types.EventsByDay>,
  rowsStart: Date,
  config: Types.Config,
  language: string,
  capacity: number = MONTH_LINE_CAPACITY_DEFAULT,
  hass?: Types.Hass | null,
  eventsTappable = false,
  options: MonthOptions = {},
): TemplateResult {
  const page = monthPage(rowsStart, config, language);
  const focusKey = FormatUtils.getLocalDateKey(
    options.focusDay ?? (page.dimAgainst === null ? rowsStart : page.headerMonth),
  );
  if (options.narrow) {
    return renderNarrowMonth(
      rowsStart,
      config,
      language,
      options.narrow,
      focusKey,
      hass,
      eventsTappable,
      options.emptyDays,
    );
  }
  const run = options.scrolls;
  const weeks = monthWeeks(
    run?.days ?? days,
    run?.start ?? rowsStart,
    capacity,
    monthLinesOf(config, options.scaleLines),
    run?.count ?? page.rows,
    monthLinesAt(options.scaleLines),
    config,
    options.dateLines,
  );
  const cells = cellConfig(config);
  const selectedKey = options.selectedDay ? Dates.getLocalDateKey(options.selectedDay) : undefined;

  const rows = weeks.map((week, index) =>
    renderWeek(
      week,
      // The first is where the card opens, whichever scroll before it.
      run ? Number(week.starts[0].getTime() !== run.opens.getTime()) : index,
      page.dimAgainst,
      cells,
      language,
      capacity,
      hass,
      eventsTappable,
      focusKey,
      options.more,
      monthLinesAt(options.scaleLines),
      selectedKey,
      run ? run.emptyDays[index] : (options.emptyDays ?? 'known'),
      options.press,
    ),
  );

  // The weeks share the card's height, which the stylesheet hands them: the card writes no
  // height here, and the floors it measures go onto this element's style beside the tints and the
  // cells' sizes (`MONTH_FLOOR_PROPERTIES`), where no render binds them.
  return html`
    <div
      class="month-container"
      role="grid"
      ?data-opens=${options.press !== undefined}
      ?data-scrolls=${run !== undefined}
      ?data-tints=${MonthTints.tintsDays(config)}
      lang=${language}
      aria-label=${run ? Paging.rangeLabel(run.shown, language, new Date()) : page.name}
      style=${styleMap({ ...monthTintProperties(config), ...cellStyle(config), ...page.style })}
    >
      ${renderWeekdays(weeks[0].starts, config, language, hass)}
      ${
        run
          ? html`<div
              class="month-track month-browses"
              role="rowgroup"
              ${fadeEdges({ axis: 'y', before: run.before, after: run.after })}
            >
              <div class="month-track-weeks" style=${`--calendar-card-month-from:${run.from}`}>
                ${repeat(
                  rows,
                  (_row, index) => run.from + index,
                  (row) => row,
                )}
              </div>
            </div>`
          : rows
      }
      <div
        class=${MONTH_PROBE_CLASS}
        data-probe="date"
        data-month=${config.show_month ? nothing : 'none'}
        aria-hidden="true"
      ></div>
      <div class=${MONTH_PROBE_CLASS} data-probe="title" aria-hidden="true"></div>
      <div class=${MONTH_PROBE_CLASS} data-probe="time" aria-hidden="true"></div>
      ${TextScale.textScalesIn(config)
        .filter((scale) => scale > 1)
        .map((scale) => {
          const style = styleMap(TextScale.textScaleProperties(cells, scale));
          return html`<div
              class=${MONTH_PROBE_CLASS}
              data-probe="scaled-title"
              data-scale=${scale}
              style=${style}
              aria-hidden="true"
            ></div>
            <div
              class=${MONTH_PROBE_CLASS}
              data-probe="scaled-time"
              data-scale=${scale}
              style=${style}
              aria-hidden="true"
            ></div>`;
        })}
    </div>
  `;
}

//-----------------------------------------------------------------------------
// THE NARROW FORM
//-----------------------------------------------------------------------------

/**
 * The color an event's segment of a capsule takes: its calendar's accent, or the duplicate
 * accent on a row two calendars share, as its row's accent bar is drawn.
 *
 * @param event - The event, as the day model lists it
 * @param config - Card configuration, resolved for month
 * @param hass - Connection whose template values are drawn
 * @returns A CSS color
 */
function markColor(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): string {
  const merged =
    event._mergedFrom && event._mergedFrom.length > 1 ? config.duplicate_accent_color : undefined;
  return (
    merged ||
    EventUtils.getEntityAccentColorWithOpacity(
      event._entityId,
      config,
      undefined,
      event,
      EntityColors.entityColors(),
      hass,
    )
  );
}

/**
 * A narrow day's capsule: one equal segment per event, in its calendar's color, in the day's
 * order, and on a card with lists, one per to-do too, in its list's color, in its Day List's
 * order (`TodoLeaves.narrow`). A single event is a dot. The capsule grows a segment's width per
 * event up to six; from the seventh it keeps that width and its segments narrow, which the
 * stylesheet does, so nothing here depends on layout. Past `MONTH_NARROW_MARKS` a segment would be
 * narrower than a pixel, so the later events and to-dos draw none. A day without either keeps an
 * empty capsule, so every day is as tall as one with events. Hidden from assistive technology, as the
 * capsule is: the day's cell is named with its full count (`monthCellName`).
 *
 * @param events - The day's events, as the day model lists them
 * @param config - Card configuration, resolved for month
 * @param marks - The day's events and to-dos in order, where it holds to-dos
 * @param hass - Connection whose template values are drawn
 * @returns The capsule
 */
function renderMarks(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  marks?: ReadonlyArray<TodoNarrowMark>,
  hass?: Types.Hass | null,
): TemplateResult {
  // What tints its days is their wash and line, and no segment.
  const drawn = marks?.filter((mark) => 'color' in mark || !MonthTints.isTint(events[mark.event]));
  const colors = drawn
    ? drawn
        .slice(0, Constants.UI.MONTH_NARROW_MARKS)
        .map((mark) => ('color' in mark ? mark.color : markColor(events[mark.event], config, hass)))
    : events
        .filter((event) => !MonthTints.isTint(event))
        .slice(0, Constants.UI.MONTH_NARROW_MARKS)
        .map((event) => markColor(event, config, hass));
  return html`<span class="month-narrow-marks" aria-hidden="true"
    >${colors.map(
      (color) =>
        html`<span class="month-narrow-mark" style=${styleMap({ backgroundColor: color })}></span>`,
    )}</span
  >`;
}

/**
 * How a narrow month's 1st sizes the month over its number where the two do not fit side by side
 * (`fitNarrowFirsts`): from `month_font_size`, by the share that gives Month's 16px the 10px that
 * fits over the number's 14px (`.month-first` in the stylesheet sets the number to 0.875em of
 * `day_font_size`), and never more than the box leaves it beside the number, 0.75em of
 * `day_font_size`.
 */
const NARROW_FIRST_MONTH_SCALE = 0.625;
const NARROW_FIRST_MONTH_CAP = '0.75em';

/**
 * One narrow day: its number and its capsule. The selected day's number sits on a neutral
 * mark, today's on the today tile, and both at once on the tile filled. Where today_indicator
 * draws no tile, today is drawn as any other day, selected or not. A tap selects the day
 * (`calendarCardMonthPick`), and never adds on it or runs `day_tap_action`: adding is the
 * toolbar's add, dated on the selected day, and `day_tap_action` the list's.
 *
 * The day is the month's grid cell for the keyboard and assistive technology too, named for its
 * day and its events' count, the month's tab stop where it is `focused`, and selected or not
 * (`aria-selected`), which Enter and Space change as a tap does.
 *
 * @param date - The day's local midnight
 * @param headerMonth - The 1st of the month the header names; other months' days are dimmed. Null
 *   under `month → start: week`, which dims no day
 * @param selected - Whether it is the day selected
 * @param focused - Whether it is the month's tab stop
 * @param events - Its events, as the day model lists them
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param hass - Home Assistant, whose country or language decides the weekend
 * @param todo - The day's to-dos: its capsule's segments, and its name's to-dos
 * @param emptyDays - What may be said of a day without events, which only a whole load may count
 * @returns The day
 */
function renderNarrowDay(
  date: Date,
  headerMonth: Date | null,
  selected: boolean,
  focused: boolean,
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  todo?: ReturnType<NonNullable<ReturnType<typeof todoLeaves>>['narrow']>,
  emptyDays: EmptyDays = 'known',
  foot?: TintFoot,
): TemplateResult {
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(date.getTime());
  const isWeekendDay = FormatUtils.isWeekendDate(date, hass);
  const todayTile = isToday && Leaves.isTileIndicator(config);
  const own = Leaves.ownDateColors(config, isWeekendDay, isToday, todayTile);
  const { weight, opacity } = Leaves.dateEmphasis(config, isToday, isPast);
  const words = cellWords(date, events, emptyDays, todo, config, language, hass);
  const otherMonth = isOtherMonth(date, headerMonth);
  // Today's tile takes its own ink, a named day color winning over it (`Leaves.ownDateColors`),
  // whether or not it is selected; the fill redefines the ink. Any other selected day's mark
  // sets its own. Off the tile, today is drawn as any other day, in today_day_color where one is
  // named: Month marks today with the tile or not at all. A weekend's number takes the color the
  // card names for it, else reads as any other day's: its column's wash marks it, and what steps
  // back is another month's day. Any other number takes the card's day color from the stylesheet
  // (`Leaves.inlineCardValue`).
  const ink = todayTile
    ? own.day
    : selected
      ? undefined
      : (isToday && config.today_day_color) ||
        (isWeekendDay && config.weekend_day_color) ||
        Leaves.inlineCardValue(config.day_color);
  // A 1st names its month, as every 1st does on the wide form: beside its number, in the language's
  // order, or where that is wider than the day, the card's short month over the number
  // (`fitNarrowFirsts`), sized from month_font_size (NARROW_FIRST_MONTH_SCALE). On a mark it takes
  // the mark's ink, as the number does; elsewhere the month's color.
  const translations = Localize.getTranslations(language);
  const first = Zone.date(date) === 1 && config.show_month;
  const dashboard = first ? TextDirection.dashboardDirection(hass) : undefined;
  const direction = languageDirection(language);
  const firstDir = dashboard && direction !== dashboard ? direction : undefined;
  const monthInk =
    todayTile || selected ? 'inherit' : own.month || Leaves.inlineCardValue(config.month_color);
  const tileClass = todayTile ? 'day today-tile' : 'day';
  const dayClass = first ? `${tileClass} month-first` : tileClass;
  const number = first
    ? html`<span
          class="month-first-over"
          data-month=${translations.months[Zone.month(date)]}
          style=${Leaves.datePartStyle({ color: monthInk })}
        ></span
        >${firstOfMonthParts(date, language, translations).map((part) =>
          part.day
            ? html`<span class="month-first-day">${part.text}</span>`
            : html`<span class="month-date-month" style=${Leaves.datePartStyle({ color: monthInk })}
                >${part.text}</span
              >`,
        )}`
    : Zone.date(date);

  return html`<div
    class=${classMap({
      'month-day': true,
      today: isToday,
      tomorrow: isTomorrow,
      'past-day': isPast,
      'other-month': otherMonth,
      weekend: isWeekendDay,
      'month-selected': selected,
      ...foot?.classes,
    })}
    style=${foot ? styleMap(foot.style) : nothing}
    role="gridcell"
    tabindex=${focused ? '0' : '-1'}
    aria-label=${words.full}
    .calendarCardCellBrief=${words.brief}
    aria-selected=${selected ? 'true' : 'false'}
    aria-current=${isToday ? 'date' : nothing}
    .calendarCardMonthPick=${date.getTime()}
    .calendarCardMonthCell=${date.getTime()}
  >
    <span class="month-date"
      ><span
        class=${dayClass}
        dir=${firstDir ?? nothing}
        style=${Leaves.datePartStyle({
          color: ink,
          'font-weight': weight,
          opacity,
          ...(first
            ? {
                '--calendar-card-month-first-size': `min(${ViewConfig.scaleFontSize(config.month_font_size, NARROW_FIRST_MONTH_SCALE)}, ${NARROW_FIRST_MONTH_CAP})`,
              }
            : {}),
        })}
        >${number}</span
      ></span
    >
    ${renderMarks(events, config, todo?.marks, hass)}
  </div>`;
}

/**
 * The narrow form: the weekday names, the page's weeks of days drawn as a number and a capsule,
 * the week numbers in a narrow gutter with the current week's emphasized, and under them the
 * selected day's list. The rows take their content's height. A card too low for a list draws the
 * weeks alone, which scroll under their names (`MonthNarrow.short`).
 *
 * @param rowsStart - The first row's first day
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param narrow - The selected day, every day's events and what the list draws with
 * @param focusKey - The date of the month's tab stop, `YYYY-MM-DD`
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each of the list's rows is a tap target of its own
 * @param emptyDays - What may be said of a day without events
 * @returns The month and its list
 */
function renderNarrowMonth(
  rowsStart: Date,
  config: Types.Config,
  language: string,
  narrow: MonthNarrow,
  focusKey: string,
  hass?: Types.Hass | null,
  eventsTappable = false,
  emptyDays: EmptyDays = 'known',
): TemplateResult {
  const page = monthPage(rowsStart, config, language);
  const weekNumbers = config.show_week_numbers !== null;
  const selectedKey = FormatUtils.getLocalDateKey(narrow.selected);
  const today = Dates.startOfDay(new Date());
  const beside = narrow.beside;
  const run = beside?.run;
  const under = beside?.under;
  const weeks = run
    ? run.weeks.map((week) => week.map((day) => day.date))
    : MonthDay.monthRows(rowsStart, page.rows);
  // A run draws days its page doesn't hold, and asks for the to-dos of them all.
  const runTodos = run?.spans.map(({ start, count }) => beside!.todosOn(start, count));
  const todosOf = (date: Date): unknown => {
    const at = run?.spans.findIndex(({ start, count }) => {
      const day = FormatUtils.getCalendarDayDiff(start, date);
      return day >= 0 && day < count;
    });
    if (at === undefined || at < 0) return undefined;
    return runTodos![at]?.[FormatUtils.getCalendarDayDiff(run!.spans[at].start, date)];
  };
  const selectedIndex = FormatUtils.getCalendarDayDiff(rowsStart, narrow.selected);
  const selectedEvents = narrow.dayLists[selectedIndex] ?? [];
  const selectedTodos = narrow.dayTodos?.[selectedIndex];
  const tinting = MonthTints.tintsDays(config);
  const hint = narrow.tapLists
    ? TextDirection.inLanguageDirection(
        Localize.getTranslations(language).tapDate,
        TextDirection.languageMark(language, hass),
      )
    : undefined;
  const list = () =>
    html`${renderMonthDayList(
      narrow.selected,
      selectedEvents,
      config,
      language,
      hass,
      eventsTappable,
      narrow.weatherForecasts,
      narrow.dayAdd,
      narrow.shown,
      narrow.more,
      narrow.scroll,
      selectedTodos,
      narrow.todoRows,
      emptyDays,
      narrow.emptied,
    )}
    ${
      (selectedEvents.length > 0 || todoLeaves(selectedTodos)?.count(selectedTodos)) &&
      !narrow.scroll
        ? renderListStaging(
            selectedEvents,
            config,
            language,
            hass,
            narrow.weatherForecasts,
            selectedTodos,
            narrow.todoRows,
          )
        : nothing
    }`;

  const drawWeek = (starts: Date[], row: number, number: number | null): TemplateResult => {
    const current = starts[0] <= today && today < Dates.addDays(starts[0], 7);
    const lists = starts.map(
      (_start, column) => run?.weeks[row][column].events ?? narrow.dayLists[row * 7 + column] ?? [],
    );
    const tints = tinting ? MonthTints.narrowTints(lists, starts) : [];
    const colors = tints.map((tint) => tintColors(tint, config, language, hass));
    return html`<div class="month-week" role="row">
      ${
        weekNumbers
          ? html`<div class=${classMap({ 'month-week-number': true, current })} aria-hidden="true">
              ${number ?? ''}
            </div>`
          : nothing
      }
      ${[
        ...starts.map((start, column) => {
          const own = run?.weeks[row][column];
          const todos = own ? todosOf(start) : narrow.dayTodos?.[row * 7 + column];
          return renderNarrowDay(
            start,
            run ? run.dims : page.dimAgainst,
            FormatUtils.getLocalDateKey(start) === selectedKey,
            FormatUtils.getLocalDateKey(start) === focusKey,
            lists[column],
            config,
            language,
            hass,
            todoLeaves(todos)?.narrow(todos, lists[column]),
            own?.emptyDays ?? emptyDays,
            tints.length > 0 ? tintFoot(tints, colors, column) : undefined,
          );
        }),
        // After the days, so a day's cell keeps its place, and focus, as the ranges change.
        ...tints.flatMap((tint, at) => renderTint(tint, colors[at], weekNumbers ? 2 : 1)),
      ]}
    </div>`;
  };

  const rows = weeks.map((starts, row) => {
    // The first row's exception is the week the month opens on, wherever a run has it.
    const place = run ? Number(starts[0].getTime() !== beside!.opens.getTime()) : row;
    const number = weekNumbers ? MonthDay.monthWeekNumber(starts[0], place, config) : null;
    if (!run) return drawWeek(starts, row, number);
    // A held month's week is drawn again only where something of it changed; any other each time, in
    // the same elements, so focus stays where it is as a week goes from one to the other.
    const days = run.weeks[row];
    const keys = starts.map(FormatUtils.getLocalDateKey);
    return html`${guard(
      days.every((day) => day.held) && narrow.todoRows === undefined
        ? [
            ...days.map((day) => day.events),
            ...days.map((day) => day.emptyDays),
            keys.indexOf(selectedKey),
            keys.indexOf(focusKey),
            run.dims?.getTime(),
            number,
            today.getTime(),
            config,
            language,
            hass,
          ]
        : [{}],
      () => drawWeek(starts, row, number),
    )}`;
  });

  const grid = html`
    <div
      class=${classMap({
        'month-container': true,
        'month-narrow': true,
        'month-short': narrow.short === true,
        'month-tall': beside !== undefined,
        'with-week-numbers': weekNumbers,
      })}
      role="grid"
      ?data-tints=${tinting}
      lang=${language}
      aria-label=${run ? Paging.monthHeading(run.named, language) : page.name}
      aria-description=${hint ?? nothing}
      style=${styleMap({
        ...monthTintProperties(config),
        ...page.style,
        ...(under && run ? { [MONTH_SHOWN_PROPERTY]: String(run.shown) } : {}),
      })}
    >
      ${renderWeekdays(weeks[0], config, language, hass, weekNumbers, narrow.weekdays)}
      ${
        beside !== undefined
          ? run
            ? html`<div
                class=${classMap({
                  'month-weeks': true,
                  'month-track': true,
                  'month-browses': run.scrolls,
                })}
                role="rowgroup"
              >
                <div class="month-track-weeks" style=${`--calendar-card-month-from:${run.from}`}>
                  ${repeat(
                    rows,
                    (_row, index) => run.from + index,
                    (row) => row,
                  )}
                </div>
              </div>`
            : html`<div class="month-weeks" role="rowgroup">${rows}</div>`
          : !narrow.short
            ? rows
            : html`<div
                class="month-weeks"
                role="rowgroup"
                ${fadeEdges({ axis: 'y', before: MONTH_WEEK_BEFORE })}
              >
                ${rows}
              </div>`
      }
    </div>
  `;
  if (beside) {
    const translations = Localize.getTranslations(language);
    const wayBack = run?.back
      ? html`<button
          class="month-return"
          type="button"
          @pointerdown=${stopCardGesture}
          @click=${(ev: Event) => {
            stopCardGesture(ev);
            beside.back();
          }}
        >
          <span aria-hidden="true">${run.back}</span>
          <span class="label-name">${translations.backToMonth}</span>
          ${monthDayBackTitle(narrow.selected, language)}
        </button>`
      : nothing;
    // Both names stand in the one button, so it is as wide either way and the day's name beside it
    // never changes its form for a press.
    const whole = ViewConfig.monthStartsAtWeek(config) ? 'showWeeks' : 'showMonth';
    const names = [translations[whole], translations.showWeek];
    const fold = under?.toggle
      ? html`<button
          class="mode-control month-fold"
          type="button"
          aria-expanded=${under.folded ? 'false' : 'true'}
          aria-label=${names[under.folded ? 0 : 1]}
          @pointerdown=${stopCardGesture}
          @click=${(ev: Event) => {
            stopCardGesture(ev);
            under.toggle!();
          }}
        >
          ${names.map(
            (name, at) => html`<span ?data-shown=${(at === 0) === under.folded}>${name}</span>`,
          )}
        </button>`
      : nothing;
    return html`<div class=${under ? 'month-beside month-under' : 'month-beside'}>
      ${grid}
      ${
        under
          ? html`<div class=${run?.back ? 'month-foot away' : 'month-foot'}>${wayBack}${fold}</div>`
          : wayBack
      }
      ${run ? Leaves.renderKeyControl({ label: translations.skipDays, activate: beside.past }, 'month-skip') : nothing}
      <div class="month-side">
        ${
          run
            ? renderMonthDays(run, config, language, narrow, beside, todosOf, hass, eventsTappable)
            : list()
        }
      </div>
      ${run ? Leaves.renderKeyControl({ label: translations.backToMonth, activate: beside.back }, 'month-days-end') : nothing}
      <div class="month-days-status" role="status"></div>
    </div>`;
  }
  return html`${grid}${
    !narrow.short
      ? html`${list()}
          <div class="month-days-status" role="status"></div>`
      : hint === undefined
        ? nothing
        : html`<div class="month-hint" aria-hidden="true"><span>${hint}</span></div>`
  }`;
}

/** What a held month's rows depend on beside its lists: how many of its events began or ended by now. */
function passedIn(lists: MonthLists, now: number, config: Types.Config): number {
  let passed = 0;
  for (const day of lists.days) {
    for (const event of day) {
      const { start, end } = event;
      if (end.date && EventUtils.allDayOverAt(event, config).getTime() <= now) passed += 1;
      for (const at of [start.dateTime, end.dateTime]) {
        if (at !== undefined && Zone.parse(at).getTime() <= now) passed += 1;
      }
    }
  }
  return passed;
}

/**
 * The Day List beside a small month: day after day, each under its name, which stays at the top until
 * the next day's takes its place. The month being read and those on either side of it are drawn, each a
 * part of its own that is made again only where something of it changed.
 *
 * @param run - The months, as the card holds them
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param narrow - What the small month draws besides its weeks
 * @param beside - The list's own part of that
 * @param todosOf - A day's to-dos
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether an event is a target
 * @returns The list
 */
function renderMonthDays(
  run: RunView,
  config: Types.Config,
  language: string,
  narrow: MonthNarrow,
  beside: MonthBeside,
  todosOf: (date: Date) => unknown,
  hass?: Types.Hass | null,
  eventsTappable = false,
): TemplateResult {
  const now = Date.now();
  const today = Dates.startOfDay(new Date()).getTime();
  const { dayAdd, weatherForecasts } = narrow;
  const translations = Localize.getTranslations(language);
  // Under the weeks the way back stands over the name of the day being read.
  const covered = beside.under && run.back ? narrow.selected.getTime() : undefined;
  const renderDay = ({ date, events, emptyDays, waits, loaded }: RunDay): TemplateResult => {
    const todos = todosOf(date);
    const empty = events.length === 0 && !todoLeaves(todos)?.count(todos);
    return html`<div
      class=${date.getTime() === covered ? 'month-days-day month-days-covered' : 'month-days-day'}
      data-day=${FormatUtils.getLocalDateKey(date)}
      ?data-waits=${waits}
    >
      ${renderMonthDayList(
        date,
        events,
        config,
        language,
        hass,
        eventsTappable,
        weatherForecasts,
        dayAdd,
        Infinity,
        undefined,
        false,
        todos,
        narrow.todoRows,
        emptyDays,
        !empty
          ? undefined
          : waits
            ? html`<div class="month-day-list-empty">
                <span aria-hidden="true">…</span
                ><span class="label-name">${translations.loading}</span>
              </div>`
            : beside.emptied(date, loaded),
        // The overdue to-dos are today's, and today has its own place here.
        date.getTime() === today,
        Leaves.renderKeyControl(
          { label: translations.backToMonth, activate: beside.back },
          'month-days-back',
        ),
      )}
    </div>`;
  };
  return html`<div
    class="month-days"
    role="region"
    aria-label=${translations.dayList}
    lang=${language}
    tabindex=${eventsTappable || dayAdd ? nothing : '0'}
    @scroll=${beside.scrolled}
    ${fadeEdges({ axis: 'y', pins: dayNamePin, ground: besideMonth, before: 0 })}
  >
    <div class="month-days-run">
      ${repeat(
        run.months,
        ({ first }) => first.getTime(),
        ({ days, lists }) =>
          html`<div class="month-days-month">
            ${guard(
              // To-dos and the page's own days are listed anew with every draw.
              lists && narrow.todoRows === undefined
                ? [
                    lists,
                    passedIn(lists, now, config),
                    today,
                    config,
                    language,
                    hass,
                    eventsTappable,
                    weatherForecasts,
                    dayAdd !== undefined,
                    dayAdd?.label,
                    dayAdd?.apart,
                    days.some(({ date }) => date.getTime() === covered),
                  ]
                : [{}],
              () => days.map(renderDay),
            )}
          </div>`,
      )}
    </div>
  </div>`;
}

/**
 * What stays at the top of the days' list: the name of the day being read, whose rule is the edge
 * there. No fade under it, as a day chosen rests with its first row right under its name.
 */
const dayNamePin = (region: HTMLElement) => ({
  top: ownSize(region.querySelector('.month-day-list-heading')).height,
});

/** What holds the days' list and the foot over it, which stand on one ground. */
const besideMonth = (region: HTMLElement) => region.closest<HTMLElement>('.month-beside');

//-----------------------------------------------------------------------------
// THE DAY LIST
//-----------------------------------------------------------------------------

/**
 * One event of a day's list: List's row, its accent bar and its content, without the date
 * column, drawn with Month's presentation options and its time beside its title. Inside the
 * button that makes it a tap target where it is one, as List draws it.
 *
 * @param event - The event, as the day model lists it
 * @param index - Its place in the day
 * @param count - How many the day lists
 * @param config - The rows' configuration (`MonthDay.monthRowsConfig`)
 * @param language - Card language
 * @param weatherForecasts - Forecasts for its weather, as a list row shows them
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether it is a tap target of its own
 * @param dayLabelId - The id of what names its day, which describes it as a tap target
 * @returns The row
 */
function renderDayRow(
  event: Types.CalendarEventData,
  index: number,
  count: number,
  config: Types.Config,
  language: string,
  weatherForecasts: Types.WeatherForecasts | undefined,
  hass: Types.Hass | null | undefined,
  eventsTappable: boolean,
  dayLabelId: string | undefined,
): TemplateResult {
  // Month draws no countdown and no time left (`MONTH_PINNED`), and a calendar's own
  // `show_countdown` or `show_time_left` does not bring one back, as its own `show_description`
  // brings no description (`groupEventsByDay`). The pin keeps the card's options off; this keeps
  // the calendars' off, since `countdownSettings` reads them over the pinned values.
  const presentation = Presentation.withoutCountdown(
    Presentation.buildEventPresentation(event, config, language, hass),
  );
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const first = index === 0;
  const last = index === count - 1;
  const content = Leaves.renderEventContent(event, config, presentation.contentParts, {
    weatherForecasts,
    links: Presentation.rowLinksOn(config),
    timePosition: Helpers.resolveTimePosition(config.time_position),
  });

  return html`<tr>
    <td
      class=${classMap({
        event: true,
        'event-first': first,
        'event-middle': !first && !last,
        'event-last': last,
        'past-event': presentation.isPastEvent,
        'event-tappable': tap !== undefined,
        'event-now': presentation.isNow,
        'search-ring': event._searchRing === true,
        [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
      })}
      .calendarCardDaySlot=${Activation.COVERED}
      style=${styleMap({
        '--calendar-card-event-accent-bar-color': presentation.entityAccentColor,
        ...(presentation.entityAccentBackgroundColor
          ? { backgroundColor: presentation.entityAccentBackgroundColor }
          : {}),
        ...presentation.accentTextProperties,
        ...presentation.textScaleProperties,
      })}
    >
      ${Leaves.renderAccentBar()}
      ${
        tap
          ? html`<div
              class="event-button event-interactive"
              role="button"
              tabindex="0"
              aria-describedby=${dayLabelId ?? nothing}
              .calendarCardEventTap=${tap}
            >
              ${content}
            </div>`
          : content
      }
    </td>
  </tr>`;
}

/**
 * A day's events as List's rows, in Month's presentation and without a date column: what the
 * day panel lists and what a narrow month lists under its weeks. Each row's time is beside its
 * title, whatever `time_position` says (`MonthDay.monthRowsConfig`), and `event_gap` sets each
 * event apart as List's does, with the same row between two. Nothing for a day without events.
 *
 * @param events - The day's events, as the day model lists them
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each row is a tap target of its own
 * @param weatherForecasts - Forecasts for the rows' weather, as a list row shows them
 * @param dayLabelId - The id of what names the day, which describes each row as a tap target
 * @param oneLine - Whether each part of a row keeps to a line, as under a narrow month's weeks
 * @param todos - The day's to-dos, where it holds any: the Day Panel's every one, a Day List's
 *   after its events by time; today's overdue entry is either's header's
 * @param todoRows - How many to-do rows a fitted Day List draws, the rest its "+N more"'s
 * @param staged - Whether these are a Day List's staged rows, events first then to-dos
 * @returns The rows, or nothing
 */
export function renderMonthDayRows(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  eventsTappable = false,
  weatherForecasts?: Types.WeatherForecasts,
  dayLabelId?: string,
  oneLine = false,
  todos?: unknown,
  todoRows?: number,
  staged = false,
): TemplateResult | typeof nothing {
  // The Day List's and the Day Panel's rows, the day's to-dos among them through the leaves.
  const leaves = todoLeaves(todos);
  if (events.length === 0 && !leaves) return nothing;
  const rows = MonthDay.monthRowsConfig(config, oneLine);
  const gap = ViewConfig.hasEventGap(rows);
  const eventRow = (index: number, at = index, count = events.length) => {
    const row = renderDayRow(
      events[index],
      at,
      count,
      rows,
      language,
      weatherForecasts,
      hass,
      eventsTappable,
      dayLabelId,
    );
    return gap && at > 0 ? html`${Leaves.renderEventGapRow()}${row}` : row;
  };
  return html`<table class=${gap ? 'month-day-table with-event-gap' : 'month-day-table'}>
    ${
      leaves
        ? leaves.rows('day-rows', todos, {
            events,
            showLabels: rows.show_labels !== false,
            scrolls: Boolean(rows.scroll_long_titles),
            scaled: TextScale.scalerFor(rows),
            event: eventRow,
            gap,
            todos: todoRows,
            staged,
            panel: !oneLine,
            time: {
              show: rows.show_time !== false,
              beside: Helpers.resolveTimePosition(rows.time_position) === 'title',
              twoDigitHours: Boolean(rows.time_two_digit_hours),
            },
          })
        : // On a card with lists, keyed as the leaves key them, so a row is kept as the day's
          // to-dos come and go; a card without lists keeps its rows by their place, as it did.
          config.todo_lists?.length
          ? repeat(
              events,
              (event, index) => `${event._entityId}-${event.summary}-${index}`,
              (_event, index) => eventRow(index),
            )
          : events.map((_event, index) => eventRow(index))
    }
  </table>`;
}

/** What a narrow month's list writes on itself for each part's one line, per configuration. */
const oneLineStyles = new WeakMap<Types.Config, Readonly<Record<string, string>>>();

/**
 * The custom properties a narrow month's list writes on itself, and its staged copy beside it,
 * over the card's: each the card writes differently for the one-line rows' configuration
 * (`MonthDay.monthRowsConfig`), so every line limit the stylesheet reads takes one line there and
 * nowhere else, as `text_scale` scales one event's sizes.
 *
 * @param config - Card configuration, resolved for month
 * @returns The properties, by name
 */
function oneLineListStyle(config: Types.Config): Readonly<Record<string, string>> {
  const known = oneLineStyles.get(config);
  if (known) return known;
  const card = generateCustomPropertiesObject(config);
  const rows = generateCustomPropertiesObject(MonthDay.monthRowsConfig(config, true));
  const style = Object.fromEntries(
    Object.entries(rows).filter(([property, value]) => card[property] !== value),
  );
  oneLineStyles.set(config, style);
  return style;
}

/**
 * The words of a list's "+N more" for a count, in the card's language and its direction.
 *
 * @param count - The events it stands for
 * @param language - Card language
 * @param hass - Home Assistant, which says which way the dashboard runs
 * @returns The words
 */
function listMoreText(count: number, language: string, hass?: Types.Hass | null): string {
  return TextDirection.inLanguageDirection(
    Localize.getTranslations(language).moreEvents.replace('{count}', () => String(count)),
    TextDirection.languageMark(language, hass),
  );
}

/**
 * The list's "+N more", after the rows that fit its room: the events past the ones it lists,
 * counted, as a button in the Tab order named for its count and its day. It opens the day's
 * panel beside itself, and focus comes back to it when the panel closes. Its press is its own,
 * never the card's nor the day's beneath it.
 *
 * @param day - The day, at local midnight
 * @param count - The events it stands for
 * @param language - Card language
 * @param hass - Home Assistant, which says which way the dashboard runs
 * @param more - Opens the day's panel, if the card opens one
 * @param parts - What its count holds, where it counts to-dos too: ", 2 events, 6 to-dos"
 * @returns The button
 */
function renderListMore(
  day: Date,
  count: number,
  language: string,
  hass?: Types.Hass | null,
  more?: MonthNarrow['more'],
  parts = '',
): TemplateResult {
  const text = listMoreText(count, language, hass);
  return html`<button
    class="month-day-list-more"
    type="button"
    aria-label=${`${text}${parts}, ${Leaves.dayName(day, language)}`}
    @pointerdown=${stopCardGesture}
    @click=${(ev: MouseEvent) => {
      stopCardGesture(ev);
      more?.(day, ev.currentTarget as HTMLElement);
    }}
    .calendarCardDaySlot=${Activation.COVERED}
  >
    ${text}
  </button>`;
}

/**
 * The selected day's list as the card measures it, beside the list and out of sight, the tab order
 * and assistive technology: every one of the day's rows, drawn as the list draws them and as wide,
 * and its "+N more" at the day's count, the most digits it can show. It takes no room. The card
 * reads where each row ends, the button's height and the gap before it, and fits the list to its
 * room from them (`MonthListFit.measureMonthList`). No ids, no tab stops and nothing to press,
 * and drawn only for a day with events, so nothing else that reads the card's rows finds an empty
 * copy.
 *
 * A row a search rings is staged without its ring, which draws over the row and moves nothing.
 *
 * @param events - The day's events, as the day model lists them, at least one
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @param weatherForecasts - Forecasts for the rows' weather, as the list shows them
 * @param todos - The day's to-dos, where it holds any, staged after its events
 * @param todoRows - How the list's rows stand, on the to-do axis, which the copy's take too
 * @returns The staged copy
 */
function renderListStaging(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  language: string,
  hass: Types.Hass | null | undefined,
  weatherForecasts: Types.WeatherForecasts | undefined,
  todos?: unknown,
  todoRows?: MonthDayRows,
): TemplateResult {
  const table = renderMonthDayRows(
    events.map((event) => (event._searchRing ? { ...event, _searchRing: undefined } : event)),
    config,
    language,
    hass,
    false,
    weatherForecasts,
    undefined,
    true,
    todos,
    undefined,
    true,
  );
  return html`<div
    class=${todoRows ? `${MONTH_LIST_PROBE_CLASS}${dayListClasses(config, todoRows)}` : MONTH_LIST_PROBE_CLASS}
    style=${styleMap(dayListStyle(config, todoRows))}
    aria-hidden="true"
    inert
  >
    ${table}<button class="month-day-list-more" type="button">
      ${listMoreText(events.length + (todoLeaves(todos)?.count(todos) ?? 0), language, hass)}
    </button>
  </div>`;
}

/** The arrow after a day's name that opens the day, beside the button's own name, which says it. */
const OPENS_MARK = html`<svg class="day-opens-mark" viewBox="0 0 24 24" focusable="false">
  <path d=${mdiChevronRight}></path>
</svg>`;

/**
 * What a box of a day's list title holds, the box being one line tall and wrapping: a box for
 * the shorter forms, then the form. The form shows where it fits on the line beside that box, and
 * wraps out of sight where it does not, which leaves the box the line to itself. Of two on a line,
 * the form takes all the room the line has to spare (see the stylesheet), so the shorter forms
 * show only where it has wrapped. The last form's box is empty, so no form is ever drawn wider
 * than its box: where not even the last fits, the line is empty.
 *
 * A form that is a button `alone` is as wide as its words: a third box takes the spare room after it,
 * in the form's place, so a press there is not the date's.
 *
 * One that opens its day ends in a small arrow, which says so before anything is touched, as somebody at a
 * wall decides. It is part of each form, so it follows the one shown and has its room.
 *
 * @param titles - The title's forms, longest first, at least one
 * @param mark - The card language's direction mark, if the page reads the other way
 * @param alone - Whether the form alone is the button
 * @param opens - Whether it opens the day
 * @returns The box's contents
 */
function renderDayTitleFit(
  titles: ReadonlyArray<string>,
  mark: TextDirection.LanguageMark,
  alone = false,
  opens = false,
): TemplateResult {
  const [title, ...shorter] = titles;
  const words = TextDirection.inLanguageDirection(title, mark);
  // Without the arrow where the shortest has no room for it.
  const next = shorter.length > 0 ? shorter : opens ? [title] : [];
  const line = html`<span class="month-day-list-rest"
      >${
        next.length > 0
          ? html`<span class="month-day-list-fit"
              >${renderDayTitleFit(next, mark, alone, opens && shorter.length > 0)}</span
            >`
          : nothing
      }</span
    ><span class="month-day-list-form">${opens ? html`${words}${OPENS_MARK}` : words}</span>`;
  return alone ? html`${line}<span class="month-day-list-room"></span>` : line;
}

/**
 * The selected day's list, under a narrow month's weeks: the day named on one line, in full
 * where that fits and in a shorter form where it does not, then its rows, or the card's "no
 * events" where it has none. Its own space is the day's: a press on its name, or on the list of a
 * day with nothing to list, runs `day_tap_action`, and where that runs something its name is a
 * button that runs it on the day, as List's dates are. Where that adds an event, the date alone
 * opens the day, and the line beside it adds. Among its rows, there, a press is a row's
 * or nothing, between them and under them alike.
 *
 * The rows sit in a box that takes the room the card leaves the list (`.month-day-list-rows`), on
 * every day alike, so a tap from day to day never moves the card. The card fits the day's rows to
 * that room from a copy staged beside the list (`renderListStaging`) and hands in how many fit,
 * `shown`: the list draws those, in order, and "+N more" for the rest, which opens the day's panel.
 * Until the card has fitted the day, as on its first render or while it is not on screen, the list
 * draws "+N more" alone. Each part of a row keeps to one line (`MonthDay.monthRowsConfig`), so a
 * row is as tall here as where it was measured. Nothing scrolls inside the list on a dashboard: a
 * card too short for it scrolls the weeks and the list as one.
 *
 * In the overlay the list `scroll`s instead: it lists every row, and its box scrolls them under
 * weeks that stay where they are, fading where more waits (`edge-fade.ts`). Where no row takes
 * focus, the box does, so the keyboard can scroll it in every browser.
 *
 * @param day - The day, at local midnight
 * @param events - Its events, as the day model lists them
 * @param config - Card configuration, resolved for month
 * @param language - Card language
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each row is a tap target of its own
 * @param weatherForecasts - Forecasts for the rows' weather
 * @param dayAdd - The name as a button that runs `day_tap_action` on the day, while a tap on a
 *   day runs something
 * @param shown - How many rows fit its room, as the card measured them, or undefined until it has
 * @param more - Opens the day's panel from "+N more"
 * @param scroll - Whether it lists every row and scrolls them
 * @param todos - The day's to-dos, where it holds any: listed after its events by one fit, the
 *   overdue entry beside its title (`besideHeader`)
 * @param todoRows - How its rows stand, on the to-do axis (`MonthNarrow.todoRows`)
 * @param emptyDays - What may be said of a day without events
 * @param emptied - What is said in its place where the calendar filter emptied the day
 * @param overdue - Whether today's overdue entry stands with it
 * @param after - What stands by the day's name where that is a heading, as in a list of several days
 * @returns The list
 */
export function renderMonthDayList(
  day: Date,
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
  eventsTappable = false,
  weatherForecasts?: Types.WeatherForecasts,
  dayAdd?: Activation.DayAddButtons,
  shown?: number,
  more?: MonthNarrow['more'],
  scroll = false,
  todos?: unknown,
  todoRows?: MonthDayRows,
  emptyDays: EmptyDays = 'known',
  emptied?: TemplateResult,
  overdue = true,
  after?: TemplateResult,
): TemplateResult {
  const timestamp = day.getTime();
  const labelId = eventsTappable || dayAdd ? Activation.dayLabelId(timestamp) : undefined;
  const mark = TextDirection.languageMark(language, hass);
  const titles = monthDayTitles(day, language);
  const name = html`<span class="month-day-list-date" id=${labelId ?? nothing} lang=${language}
    ><span class="month-day-list-name">${TextDirection.inLanguageDirection(titles[0], mark)}</span
    ><span class="month-day-list-fit" aria-hidden="true"
      >${renderDayTitleFit(titles, mark, dayAdd?.apart, dayAdd?.name !== undefined)}</span
    ></span
  >`;
  // Every row the day lists, its to-dos after its events: one fit runs over them all, so the day
  // has one "+N more", and a to-do never takes an event's place (spec §4.6).
  const leaves = todoLeaves(todos);
  const total = events.length + (leaves?.count(todos) ?? 0);
  const listed = scroll ? total : Math.min(Math.max(shown ?? 0, 0), total);
  const listedEvents = Math.min(listed, events.length);
  // A box that scrolls rows the keyboard cannot reach takes focus itself, named for its day.
  const focusable = scroll && !eventsTappable && total > 0;
  const rows =
    total > 0
      ? html`${
          listed > 0
            ? renderMonthDayRows(
                events.slice(0, listedEvents),
                config,
                language,
                hass,
                eventsTappable,
                weatherForecasts,
                labelId,
                true,
                todos,
                listed - listedEvents,
              )
            : nothing
        }${
          listed < total
            ? renderListMore(
                day,
                total - listed,
                language,
                hass,
                more,
                leaves?.more(
                  todos,
                  events.length - listedEvents,
                  total - listed - (events.length - listedEvents),
                ),
              )
            : nothing
        }`
      : emptied !== undefined
        ? emptied
        : emptyDays === 'unknown'
          ? nothing
          : html`<div class="month-day-list-empty">
              ${TextDirection.inLanguageDirection(
                Localize.getTranslations(language)[
                  emptyDays === 'partial' ? 'noEventsLoaded' : 'noEvents'
                ],
                mark,
              )}
            </div>`;

  const alternate = withSecondaryLine(name, day, config, language, mark);
  const label = dayAdd ? (Activation.dayButtonName(dayAdd, timestamp) ?? nothing) : nothing;
  // Where the rest of the day adds an event, the date alone is the button, as in every view.
  const date = dayAdd?.apart
    ? html`<div
        class="day-opens-apart"
        role="button"
        tabindex="0"
        aria-label=${label}
        .calendarCardDayAdd=${timestamp}
      >
        ${alternate}
      </div>`
    : alternate;
  const whole = dayAdd?.apart ? undefined : dayAdd;
  const named = whole
    ? html`<div
        class="month-day-list-header day-add-button"
        role="button"
        tabindex="0"
        aria-label=${label}
        aria-describedby=${whole.label ? (labelId ?? nothing) : nothing}
        .calendarCardDayAdd=${timestamp}
      >
        ${alternate}
      </div>`
    : html`<div class="month-day-list-header">${date}</div>`;
  const header = after
    ? html`<div
        class="month-day-list-heading"
        role="heading"
        aria-level="3"
        aria-label=${titles[0]}
      >
        ${named}${after}
      </div>`
    : named;
  // Today's overdue entry sits beside the day's title, outside its add button (spec §4.6).
  const beside = besideHeader(leaves && overdue ? leaves.beside(todos) : nothing);
  const rowsClasses = dayListClasses(config, todoRows);
  // Among a day's rows a press is a row's or nothing: the gaps between them, and the room under
  // them, where a finger that just missed a row lands, never run the day's tap, nor the card's in
  // its place (backlog item 603, `Activation.ROWS`). The day's name runs it, and so does the list
  // of a day with nothing to list.
  const rowsSlot = total > 0 ? Activation.ROWS : undefined;

  if (scroll) {
    return html`<div
      class="month-day-list${rowsClasses}"
      style=${styleMap(dayListStyle(config, todoRows))}
      .calendarCardDaySlot=${Activation.daySlot(timestamp)}
      ${beside}
    >
      ${header}
      <div
        class="month-day-list-rows ${MONTH_LIST_SCROLLS_CLASS}"
        lang=${language}
        tabindex=${focusable ? '0' : nothing}
        .calendarCardDaySlot=${rowsSlot}
        ${fadeEdges({ axis: 'y', name: titles[0], group: focusable })}
      >
        ${rows}
      </div>
    </div>`;
  }

  return html`<div
    class=${rowsClasses ? `month-day-list${rowsClasses}` : 'month-day-list'}
    style=${styleMap(dayListStyle(config, todoRows))}
    .calendarCardDaySlot=${Activation.daySlot(timestamp)}
    ${beside}
  >
    ${header}
    <div class="month-day-list-rows" lang=${language} .calendarCardDaySlot=${rowsSlot}>${rows}</div>
  </div>`;
}

/** The height the weeks of a run are drawn at (`styles/month.ts`). */
const MONTH_WEEK_PX = '--calendar-card-month-week-px';

/**
 * How much height a small month's weeks lack in their box, beside a list: in a run, whose weeks all
 * take one height, by the week that needs the most.
 *
 * @param box - The weeks' box
 * @returns The pixels
 */
export function weeksLack(box: HTMLElement): number {
  if (!box.matches('.month-track')) return box.scrollHeight - box.clientHeight;
  const weeks = [...box.querySelectorAll<HTMLElement>('.month-week')];
  const lacks = () =>
    Math.max(0, ...weeks.map((week) => week.scrollHeight + week.offsetHeight - week.clientHeight)) *
      ViewConfig.MONTH_ROWS -
    box.clientHeight;
  // A week is at least as tall as it was made last, for a box that may have been taller by then.
  if (lacks() <= 0) return 0;
  const { style } = weeks[0].parentElement!;
  style.setProperty(MONTH_WEEK_PX, '0px');
  const least = lacks();
  style.removeProperty(MONTH_WEEK_PX);
  return least;
}

/**
 * How many lines fit under a date in a rendered month, or null where it is not laid out.
 *
 * Read from the first week row: the room under its rule, less its date line, in line pitches.
 * The probes (`MONTH_PROBE_CLASS`) are each as tall as what they stand for, set in the stylesheet
 * in its font: the date line, a 1st's with its month in every week so that one capacity holds for
 * all six, its month left out where `show_month` draws none, and a line set in the title's font
 * and in the time's, the taller of which is the pitch, so a time set larger than its title still
 * fits. The room runs from the top of the week's first cell, which starts under the rule, to the
 * bottom of the week.
 *
 * Every box is read with `getBoundingClientRect`, so a scale an ancestor draws the card at, by a
 * transform or a zoom, scales them all alike and cancels in the quotient. A layout height such as
 * `clientHeight` would not scale, and beside scaled boxes it read the capacity high.
 *
 * A row's height depends on the card's and on the floors, never on what is in it
 * (`measureMonthFloors`), so a capacity read here holds for the render it causes, and an empty
 * week reads the same as a full one.
 *
 * @param root - The card's render root
 * @returns The lines, from 0, or null
 */
export function measureMonthCapacity(root: ParentNode): number | null {
  const week = root.querySelector<HTMLElement>('.month-week');
  const cell = week?.querySelector<HTMLElement>('.month-day');
  const height = (probe: 'date' | 'title' | 'time') =>
    root
      .querySelector<HTMLElement>(`.${MONTH_PROBE_CLASS}[data-probe="${probe}"]`)
      ?.getBoundingClientRect().height;
  const dateLine = height('date');
  const title = height('title');
  const time = height('time');
  if (!week || !cell || dateLine === undefined || title === undefined || time === undefined) {
    return null;
  }
  const pitch = Math.max(title, time);
  const room = week.getBoundingClientRect().bottom - cell.getBoundingClientRect().top;
  if (!(pitch > 0) || !(room > 0)) return null;
  // A hundredth of a line of give, so a row sized for exactly four lines holds four whatever
  // the rounding of fractional pixels.
  return Math.max(0, Math.floor((room - dateLine) / pitch + 0.01));
}

/**
 * How many lines high the date's row is in a rendered month, for a name beside a date
 * (`day_tint`), or null where no calendar tints or the month is not laid out. The date's probe
 * holds the room of a tinted week's lines too, which is no part of the row.
 *
 * @param root - The card's render root
 * @returns The lines, from 0, or null
 */
export function measureMonthDateLines(root: ParentNode): number | null {
  const probe = (name: 'date' | 'title' | 'time') =>
    root.querySelector<HTMLElement>(`[data-tints] > .${MONTH_PROBE_CLASS}[data-probe="${name}"]`);
  const date = probe('date');
  if (!date) return null;
  const { height } = date.getBoundingClientRect();
  const title = probe('title')?.getBoundingClientRect().height ?? 0;
  const pitch = Math.max(title, probe('time')?.getBoundingClientRect().height ?? 0);
  if (!(pitch > 0)) return null;
  // A scale an ancestor draws the card at scales the boxes, and not what the styles declare.
  const scale = date.offsetHeight > 0 ? height / date.offsetHeight : 1;
  return Math.max(0, Math.floor((height - TINT_LINE_ROOM * scale) / pitch + 0.01));
}

/**
 * How many lines an event set at each `text_scale` above 1 takes in a rendered month, or null
 * where it is not laid out: the taller of the scale's two probes, a line set in the title's font
 * and in the time's at that scale's sizes, in line pitches (`measureMonthCapacity`), rounded up,
 * so a larger line takes the room it is drawn in and the week never holds more than it fits.
 *
 * @param root - The card's render root
 * @returns Each scale's lines, or null
 */
export function measureMonthScaleLines(root: ParentNode): Map<number, number> | null {
  const height = (probe: string) =>
    root
      .querySelector<HTMLElement>(`.${MONTH_PROBE_CLASS}[data-probe="${probe}"]`)
      ?.getBoundingClientRect().height;
  const title = height('title');
  const time = height('time');
  if (title === undefined || time === undefined) return null;
  const pitch = Math.max(title, time);
  if (!(pitch > 0)) return null;
  const scaled = new Map<number, number[]>();
  for (const probe of root.querySelectorAll<HTMLElement>(
    `.${MONTH_PROBE_CLASS}[data-probe^="scaled-"]`,
  )) {
    const scale = Number(probe.dataset.scale);
    if (!(scale > 1)) continue;
    scaled.set(scale, [...(scaled.get(scale) ?? []), probe.getBoundingClientRect().height]);
  }
  return new Map(
    [...scaled].map(([scale, heights]) => [
      scale,
      // A hundredth of a line of give, as for the capacity.
      Math.max(1, Math.ceil(Math.max(...heights) / pitch - 0.01)),
    ]),
  );
}

//-----------------------------------------------------------------------------
// THE CARD'S HEIGHT
//-----------------------------------------------------------------------------

/**
 * Whether a narrow month's list grows with its day, up to a cap, rather than taking a fixed room:
 * where the narrow form's height is `auto` and a cap applies to it, through its own key or the
 * wide one it follows (`ViewConfig.resolveCardSize`). A Sections slot, which the card fills,
 * is decided elsewhere and wins over this.
 *
 * @param config - Card configuration
 * @returns `true` while the list grows under a cap
 */
export function monthNarrowGrows(config: Types.Config): boolean {
  const { height, max } = ViewConfig.resolveCardSize(config, 'month', 'narrow');
  return height === 'auto' && max !== 'none';
}

/**
 * What a month that scrolls inside its card keeps the card to: nothing, the height the screen leaves, or
 * Full Month's own, whatever the screen.
 */
export type KeptHeight = false | 'screen' | 'month';

/**
 * The height and the cap a month writes on its card where no Sections slot sizes it, from its
 * configuration in the form drawn (`ViewConfig.resolveCardSize`). `auto` is the month's own
 * default, one height in both forms and a taller one where the configuration asks for a toolbar
 * (`UI.MONTH_CARD_HEIGHT`, `Config.asksForToolbar`); a length is handed to CSS as written, so
 * `rem`, `dvh` and a `calc()` with a `var()` survive.
 *
 * The whole card's, its title, toolbar and notices included, so the weeks share what those leave
 * and never take their height from their events. The one exception is a narrow month whose
 * height is `auto` under a cap (`monthNarrowGrows`): its card is as tall as its weeks and the
 * day's list, up to the cap, and the list lists as many rows as that leaves room for. The two
 * properties written then let the content and the list take their own height rather than share a
 * fixed one, which in a card of no fixed height would leave them none.
 *
 * @param config - Card configuration
 * @param form - The form drawn
 * @param kept - What it keeps the card to, where it scrolls inside it
 * @returns The declarations to write on `ha-card`
 */
export function monthCardStyle(
  config: Types.Config,
  form: ViewConfig.MonthCardForm,
  kept: KeptHeight = false,
): Record<string, string> {
  const { height, max } = ViewConfig.resolveCardSize(config, 'month', form);
  const own = Constants.UI.MONTH_CARD_HEIGHT[asksForToolbar(config) ? 'toolbar' : 'plain'];
  // A list that scrolls inside the card never makes it taller than the screen, whose height it was
  // judged by (`MonthController.syncMonthRoom`), but where Full Month comes back as tall as it was.
  if (kept) {
    const size = { height: kept === 'month' && height === 'auto' ? own : height, max };
    return { height: drawnLength(roomHeight(size, asksForToolbar(config))) };
  }
  if (form === 'narrow' && monthNarrowGrows(config)) {
    return {
      height: 'auto',
      'max-height': max,
      '--calendar-card-month-content-flex': '0 1 auto',
      '--calendar-card-month-list-flex': 'none',
    };
  }
  return {
    height: height === 'auto' ? own : height,
    'max-height': max,
  };
}

/**
 * The custom properties the card writes on a wide month for its floors, in the card's own
 * pixels: the least a week may be, a date and one line under its rule, and the least the month
 * may be, the weekday names and six such weeks.
 */
export const MONTH_FLOOR_PROPERTIES = {
  week: '--calendar-card-month-week-min',
  month: '--calendar-card-month-min',
} as const;

/** A wide month's floors, in the card's own pixels (`MONTH_FLOOR_PROPERTIES`). */
export interface MonthFloors {
  readonly week: number;
  readonly month: number;
}

/**
 * The least a wide month's week and the whole month may be, or null where it is not laid out.
 *
 * A week holds its date line and one line, the taller of a title and a time, under its rule, so
 * a day the card is too short for still shows its date and "+N more"; the month holds the weekday
 * names, the weeks it draws at that and a closing rule where one is drawn. Below them the card's
 * content scrolls rather than any text shrinking.
 *
 * Read from what fonts alone decide: the three probes (`measureMonthCapacity`), the weekday row
 * and the rules. Never from a week's height, so writing them cannot move what they were read
 * from. Boxes come in the page's pixels and the floors are written in the card's own, so each box
 * is divided by the scale an ancestor draws the card at down the page, the month's box against
 * its used height to the fraction (`MonthListFit.verticalScale`), since a transform may scale one
 * way alone and every length here is a height. The month's height follows its floors, and that
 * quotient does not; one against a height rounded to a whole pixel did. The closing rule is read
 * in the card's own pixels already. Rounded up to whole pixels, so a week at its floor is never a
 * fraction short of its line, except for the hundredth of a pixel a scale's division leaves over a
 * whole one, which would otherwise cost a pixel more.
 *
 * @param container - The wide month (`.month-container`)
 * @returns The floors, or null
 */
export function measureMonthFloors(container: HTMLElement): MonthFloors | null {
  const weeks = container.querySelectorAll<HTMLElement>('.month-week');
  const cell = weeks[0]?.querySelector<HTMLElement>('.month-day');
  const probe = (name: 'date' | 'title' | 'time') =>
    container
      .querySelector<HTMLElement>(`:scope > .${MONTH_PROBE_CLASS}[data-probe="${name}"]`)
      ?.getBoundingClientRect().height;
  const date = probe('date');
  const title = probe('title');
  const time = probe('time');
  if (!cell || date === undefined || title === undefined || time === undefined) return null;

  const box = container.getBoundingClientRect();
  const pitch = Math.max(title, time);
  if (!(box.width > 0) || !(date > 0) || !(pitch > 0)) return null;
  const scale = MonthListFit.verticalScale(container, box);
  const first = weeks[0].getBoundingClientRect();
  const rule = Math.max(0, cell.getBoundingClientRect().top - first.top);
  const names = Math.max(0, first.top - box.top);
  // The closing rule, as a border, in layout pixels: the month sets no overflow, so no scroll bar
  // stands between its border box and its padding box.
  const closing = Math.max(0, container.offsetHeight - container.clientHeight);
  // A hundredth of a pixel of give before rounding up, so a scale that leaves 43.00000001 of a
  // 43px week does not floor it at 44.
  const up = (pixels: number) => Math.ceil(pixels - 0.01);
  const week = up((date + pitch + rule) / scale);
  // Weeks that scroll take the height there is.
  if (container.matches('[data-scrolls]')) return { week, month: 0 };
  return { week, month: up(names / scale + weeks.length * week + closing) };
}
