/**
 * Column view rendering for Calendar Card Pro.
 *
 * The list and column views share leaves and event presentation. This file owns only
 * the column-view axis: day columns, header rows, and vertical separators.
 *
 * @see renderGroupedEvents in `render.ts` for the list-view counterpart
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import {
  type DayBoundary,
  type DaySeparator,
  computeDayBoundaries,
  resolveSeparator,
  weekDates,
} from './day-separators';
import { type GridStrip, stripStart } from './grid';
import * as LaneRender from './lanes';
import * as Leaves from './leaves';
import * as Presentation from './presentation';
import * as TextScale from './text-scale';
import { type EventRun, todoLeaves } from './todo-seam';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as ColorMix from '../utils/color-mix';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as TextDirection from '../utils/text-direction';

//-----------------------------------------------------------------------------
// SEPARATORS
//-----------------------------------------------------------------------------

/**
 * The widest line a lane's start can stand beside, as a CSS length (`ViewConfig.columnRuleWidths`).
 *
 * @param config - Card configuration, already resolved for the column view
 * @returns The length
 */
function columnRuleWidth(config: Types.Config): string {
  const widths = [...new Set(ViewConfig.columnRuleWidths(config))];
  return widths.length === 1 ? widths[0] : `max(${widths.join(', ')})`;
}

/**
 * The room a day's washes have before the line ahead of them, where a gutter or a line may be a
 * percentage, is not a length the card can read, or holds a variable that could be either or be
 * undefined (backlog items 864 and 879). The stylesheet would read a percentage against a different
 * box than the grid does, and an invalid or undefined length makes the room unknown, so the day
 * keeps no room: its events wash from their edge and its to-dos as on a tinted card, one ring on
 * the details button, never across the line.
 */
const NO_RULE_ROOM = '-100px';

/** The units a length the card writes into the room may carry. */
const ROOM_UNITS = new Set([
  'px',
  'em',
  'rem',
  'ex',
  'rex',
  'ch',
  'rch',
  'cap',
  'rcap',
  'ic',
  'ric',
  'lh',
  'rlh',
  'vw',
  'vh',
  'vi',
  'vb',
  'vmin',
  'vmax',
  'svw',
  'svh',
  'svi',
  'svb',
  'svmin',
  'svmax',
  'lvw',
  'lvh',
  'lvi',
  'lvb',
  'lvmin',
  'lvmax',
  'dvw',
  'dvh',
  'dvi',
  'dvb',
  'dvmin',
  'dvmax',
  'cqw',
  'cqh',
  'cqi',
  'cqb',
  'cqmin',
  'cqmax',
  'cm',
  'mm',
  'q',
  'in',
  'pt',
  'pc',
]);

/** A number as CSS writes one: a sign, digits with a decimal point only before more digits, an exponent. */
const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?`;

/** A whole value that is a number alone, or a number with a unit. */
const PLAIN = new RegExp(String.raw`^(${NUMBER})([a-z]*)$`, 'i');

/**
 * One token of a math function, after any whitespace, which is kept to tell a sign from an operator:
 * CSS's own, never a no-break or other space JavaScript's \s would take.
 */
const MATH_TOKEN = new RegExp(
  String.raw`([ \t\n\r\f]*)(?:(calc|min|max|clamp)\(|([(),*/])|(${NUMBER})([a-z]*)|([+-]))`,
  'iy',
);

/** A token of a math function, and whether whitespace stood before it. */
interface MathToken {
  readonly kind: 'fn' | 'open' | 'close' | 'comma' | 'mul' | 'div' | 'add' | 'value';
  readonly spaced: boolean;
  readonly name?: string;
  readonly type?: 'length' | 'number';
}

/**
 * A math function's tokens, or undefined where something in it is no token a length is made of.
 *
 * @param text - The value
 * @returns Its tokens
 */
function mathTokens(text: string): MathToken[] | undefined {
  const tokens: MathToken[] = [];
  MATH_TOKEN.lastIndex = 0;
  while (MATH_TOKEN.lastIndex < text.length) {
    const start = MATH_TOKEN.lastIndex;
    const match = MATH_TOKEN.exec(text);
    if (!match) return /^[ \t\n\r\f]*$/.test(text.slice(start)) ? tokens : undefined;
    const [, space, fn, punct, number, unit, sign] = match;
    const spaced = space !== '' || start === 0;
    if (fn !== undefined) tokens.push({ kind: 'fn', spaced, name: fn.toLowerCase() });
    else if (punct !== undefined) {
      const kinds = { '(': 'open', ')': 'close', ',': 'comma', '*': 'mul', '/': 'div' } as const;
      tokens.push({ kind: kinds[punct as keyof typeof kinds], spaced });
    } else if (number !== undefined) {
      if (unit !== '' && !ROOM_UNITS.has(unit.toLowerCase())) return undefined;
      // A sign written against a number after an operand is an operator, which needs whitespace.
      const previous = tokens[tokens.length - 1];
      if (/^[+-]/.test(number) && previous && ['value', 'close'].includes(previous.kind)) {
        return undefined;
      }
      tokens.push({ kind: 'value', spaced, type: unit === '' ? 'number' : 'length' });
    } else if (sign !== undefined) tokens.push({ kind: 'add', spaced });
  }
  return tokens;
}

/**
 * The type of a math function's tokens, read as CSS reads `calc()`, `min()`, `max()` and `clamp()`:
 * a sum needs whitespace either side of its operator and operands of one type, a product at most
 * one length and a number to divide by, and each function its arguments. Undefined where CSS would
 * not read it.
 *
 * @param tokens - The tokens, from a function's name on
 * @returns The value's type, or undefined
 */
function mathType(tokens: MathToken[]): 'length' | 'number' | undefined {
  let at = 0;
  const peek = () => tokens[at];
  const sum = (): 'length' | 'number' | undefined => {
    let type = product();
    while (type !== undefined && peek()?.kind === 'add') {
      const operator = tokens[at];
      at += 1;
      const next = tokens[at];
      if (!operator.spaced || next === undefined || !next.spaced) return undefined;
      const right = product();
      if (right !== type) return undefined;
    }
    return type;
  };
  const product = (): 'length' | 'number' | undefined => {
    let type = value();
    while (type !== undefined && (peek()?.kind === 'mul' || peek()?.kind === 'div')) {
      const divides = tokens[at].kind === 'div';
      at += 1;
      const right = value();
      if (right === undefined) return undefined;
      if (divides) {
        if (right !== 'number') return undefined;
      } else if (type === 'length' && right === 'length') return undefined;
      else if (right === 'length') type = 'length';
    }
    return type;
  };
  const args = (name: string): 'length' | 'number' | undefined => {
    const types = [sum()];
    while (peek()?.kind === 'comma') {
      at += 1;
      types.push(sum());
    }
    if (peek()?.kind !== 'close') return undefined;
    at += 1;
    if (types.some((type) => type === undefined) || new Set(types).size !== 1) return undefined;
    if (name === 'calc' ? types.length !== 1 : name === 'clamp' ? types.length !== 3 : false) {
      return undefined;
    }
    return types[0];
  };
  const value = (): 'length' | 'number' | undefined => {
    const token = tokens[at];
    if (token === undefined) return undefined;
    at += 1;
    if (token.kind === 'value') return token.type;
    if (token.kind === 'fn') return args(token.name!);
    if (token.kind === 'open') return args('calc');
    return undefined;
  };
  const type = value();
  return at === tokens.length && tokens[0]?.kind === 'fn' ? type : undefined;
}

/**
 * A gutter or a line's width as the room before a line can use it in `calc()`: as written where it
 * is a length, or `calc()`, `min()`, `max()` or `clamp()` that CSS reads as one; `0px` for a
 * unitless zero, which `calc()` cannot add to a length (backlog item 879).
 *
 * @param length - The length as configured
 * @returns The length, or undefined where it may be a percentage, invalid or unresolved
 */
export function roomLength(length: string): string | undefined {
  const text = length.trim();
  const plain = PLAIN.exec(text);
  if (plain) {
    const [, number, unit] = plain;
    if (unit === '') return Number(number) === 0 ? '0px' : undefined;
    return ROOM_UNITS.has(unit.toLowerCase()) ? text : undefined;
  }
  const tokens = mathTokens(text);
  return tokens && mathType(tokens) === 'length' ? text : undefined;
}

/**
 * A gutter as `calc()` can use it: a unitless zero as `0px`, everything else as given (backlog item
 * 879). The grid takes either; a sum it stands in does not.
 *
 * @param gutter - The gutter as configured
 * @returns The gutter
 */
export function gutterLength(gutter: string): string {
  return roomLength(gutter) === '0px' && !/px$/i.test(gutter.trim()) ? '0px' : gutter;
}

/**
 * The room before the rule a day without lanes follows, as its washes keep 4px from it.
 *
 * @param gap - The gutter the rule stands in the middle of
 * @param width - The rule's width
 * @returns The room, or {@link NO_RULE_ROOM}
 */
function ruleRoom(gap: string, width: string): string {
  const gapLength = roomLength(gap);
  const widthLength = roomLength(width);
  return gapLength === undefined || widthLength === undefined
    ? NO_RULE_ROOM
    : `calc((${gapLength} - ${widthLength}) / 2 - 4px)`;
}

/**
 * The room before a lane's line, where the stylesheet cannot reckon it from the gutter and the
 * lines as written (backlog items 878 and 879): none, and the to-dos told so, so a to-do takes the
 * wash its lane draws on base, where a length may be a percentage, invalid or unresolved; the
 * stylesheet's own room, from the lengths with a unitless zero read as `0px`, where one is such a
 * zero; and nothing to write otherwise.
 *
 * @param gutter - The gutter between days
 * @param widths - The lines a lane's start can stand beside (`ViewConfig.columnRuleWidths`)
 * @returns The properties to write on the grid
 */
function laneRoom(gutter: string, widths: ReadonlyArray<string>): Record<string, string> {
  const lengths = [gutter, ...widths].map(roomLength);
  if (lengths.some((length) => length === undefined)) {
    return { '--todo-day-rule-room': NO_RULE_ROOM, '--todo-day-room-unknown': '1' };
  }
  if (lengths.every((length, index) => length === [gutter, ...widths][index].trim())) return {};
  const [gap, ...rules] = lengths as string[];
  const distinct = [...new Set(rules)];
  const rule = distinct.length === 1 ? distinct[0] : `max(${distinct.join(', ')})`;
  return {
    '--todo-day-rule-room': `calc(max((${gap} - ${rule}) / 2, 8px - (${rule} - 1px) / 2) + var(--calendar-card-lane-start-room, 0px) - 4px)`,
  };
}

/**
 * Render one vertical rule, centered in the gutter to the inline-start of a column.
 *
 * The separator overlays the column's grid cell and is pulled into the gutter, so
 * enabling a rule paints the boundary without moving any columns.
 *
 * A day rule is confined to the day row, so it stops below the week-number band
 * rather than slicing through a week-number pill that belongs to the whole week.
 * Week and month rules span both rows, because separating the weeks is exactly
 * what they mean and the pill is part of what they separate. With week numbers
 * off the band row collapses to zero and all three kinds are the same length.
 *
 * With lanes, every rule runs down the lanes' rows only, under the band behind the day headers and
 * the week numbers, which no rule crosses (`.lane-band`): the band names the days and the weeks,
 * and a week's number marks where its week starts.
 *
 * @param separator - The resolved rule for this gutter
 * @param columnIndex - Zero-based index of the column this rule precedes
 * @param gap - The grid's column gap, i.e. the resolved `day_spacing`
 * @param lanes - Whether the grid draws a row per lane
 * @returns Rendered separator
 */
function renderDaySeparator(
  separator: DaySeparator,
  columnIndex: number,
  gap: string,
  lanes = false,
  laneRow?: number,
): TemplateResult {
  return html`
    <div
      class="column-separator column-separator-${separator.kind}"
      style=${styleMap({
        gridColumn: String(columnIndex + 1),
        gridRow: lanes ? String(laneRow ?? '3 / -1') : separator.kind === 'day' ? '2' : '1 / -1',
        width: separator.width,
        backgroundColor: ColorMix.floorColor(separator.color),
        color: separator.ink,
        marginInlineStart: `calc(-0.5 * (${gap} + ${separator.width}))`,
      })}
    ></div>
  `;
}

//-----------------------------------------------------------------------------
// EVENT RENDERING
//-----------------------------------------------------------------------------

/**
 * Render a single event inside a day column.
 *
 * @param event - Event to render
 * @param day - Day that contains this event
 * @param index - Event index within the day
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance, for locale-aware formatting
 * @param eventsTappable - Whether the event is a tap target of its own
 * @param dayLabelId - The id of the day's header, which describes a tappable event; in a lane,
 *   the lane's name's id too
 * @param countdownRepeated - Whether the countdown repeats the one above it and is left out
 * @param laneLabel - In a lane, the label its header shows alone, and how, which the event
 *   leaves out where it would draw the same
 * @param rows - The day's rows, its to-dos' included where it holds any
 * @param run - Where it starts or ends a run of events inside a day holding to-dos
 * @returns Rendered event
 */
function renderColumnEvent(
  event: Types.CalendarEventData,
  day: Types.EventsByDay,
  index: number,
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  countdownRepeated = false,
  laneOf?: LaneRender.LaneOfEvent,
  rows = day.events.length,
  run?: EventRun,
): TemplateResult {
  const built = Presentation.buildEventPresentation(event, config, language, hass);
  const presented = Presentation.withoutLaneLabel(
    built,
    laneOf?.label,
    event._matchedConfig?.label_type,
    laneOf?.avatarProfile,
    event._matchedConfig?._ownerId,
    laneOf && event,
  );
  const presentation = countdownRepeated ? Presentation.withoutCountdown(presented) : presented;
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);

  // The header names the lane for an event whose own name does not say it already.
  const describedBy = [
    dayLabelId,
    laneOf && !Presentation.ownedBy(presentation, laneOf.name) ? laneOf.id : undefined,
  ]
    .filter(Boolean)
    .join(' ');

  const isFirst = index === 0;
  const isLast = index === rows - 1;

  const eventClasses = {
    event: true,
    'event-first': isFirst,
    'event-middle': !isFirst && !isLast,
    'event-last': isLast,
    'event-run-start': run?.start === true,
    'event-run-end': run?.end === true,
    'past-event': presentation.isPastEvent,
    'event-interactive': tap !== undefined,
    'event-now': presentation.isNow,
    'search-ring': event._searchRing === true,
    [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
  };

  // Column view places two of these differently from list view: the countdown rides the
  // time row, and the progress bar takes a row of its own. Documented for users at
  // docs/features/column-view.md § Progress Bar & Countdown.
  return html`
    <div
      class=${classMap(eventClasses)}
      style="--calendar-card-event-accent-bar-color: ${presentation.entityAccentColor}; background-color: ${presentation.entityAccentBackgroundColor};${Helpers.styleDeclarations(
        { ...presentation.accentTextProperties, ...presentation.textScaleProperties },
      )}"
      role=${tap ? 'button' : nothing}
      tabindex=${tap ? '0' : nothing}
      aria-describedby=${tap && describedBy ? describedBy : nothing}
      .calendarCardEventTap=${tap}
      .calendarCardDaySlot=${event._isEmptyDay ? undefined : Activation.COVERED}
    >
      ${Leaves.renderAccentBar()}
      ${Leaves.renderEventContent(event, config, presentation.contentParts, {
        weatherForecasts,
        weatherPlacement: 'row',
        progressPlacement: 'row',
        countdownPlacement: 'text',
        keepCountdownTogether: true,
        hass,
        links: Presentation.rowLinksOn(config),
        timePosition: Helpers.resolveTimePosition(config.time_position),
      })}
    </div>
  `;
}

//-----------------------------------------------------------------------------
// LANES
//-----------------------------------------------------------------------------

/**
 * The row of the grid a lane's cells stand in, after the week numbers and the day headers: one
 * each beside the track naming them, or the second of two where the names stand over them.
 *
 * @param index - The lane's place among those drawn, from 0
 * @param namesOver - Whether each lane's name stands in a row of its own over its cells
 * @param shared - Whether a row over the lanes holds what belongs to none
 * @returns The row
 */
function laneRow(index: number, namesOver: boolean, shared: boolean): number {
  return (namesOver ? 2 * index + 4 : index + 3) + Number(shared);
}

/**
 * One day's events in a column drawing lanes, divided among the lanes: a cell per lane, each
 * holding that lane's events as the column draws them, in the lane's row of the day's column
 * (`.column-lanes`). A cell with nothing on keeps its row, and a press there adds an event in the
 * lane's calendar. What belongs to no lane runs across them: the day's "No events" notice down every
 * lane's row over the empty cells, the to-dos of a list without one in a row over the lanes.
 *
 * @param day - The day
 * @param heads - The lanes drawn, in order
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayLabelId - The id of the day's header, which describes a tappable event
 * @param before - The lane headers drawn before this row of days' own
 * @param namesOver - Whether each lane's name stands in a row of its own over its cells
 * @param shared - Whether the days have a row over the lanes
 * @returns The cells
 */
function renderColumnLaneCells(
  day: Types.EventsByDay,
  heads: ReadonlyArray<LaneRender.LaneHead>,
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayLabelId?: string,
  before = 0,
  namesOver = false,
  shared = false,
): TemplateResult {
  const { lanes, rest } = LaneRender.eventsByLane(day.events, heads, config);
  const eventsClass = ViewConfig.hasEventGap(config)
    ? 'column-events with-event-gap'
    : 'column-events';
  const keys = heads.map((head) => head.key);
  const leaves = todoLeaves(day.todos);
  const across = LaneRender.holdsShared(day, rest, keys);

  // Each lane's cell is placed outright, in its lane's row, so the notice laid down the lanes
  // over the empty cells cannot move one out of its place.
  const cell = (
    events: ReadonlyArray<Types.CalendarEventData>,
    lane?: { head: LaneRender.LaneHead; index: number },
  ) => {
    const laneDay: Types.EventsByDay = { ...day, events: [...events] };
    const repeated = Presentation.repeatedCountdowns(laneDay.events, config, language);
    const ofEvent = lane ? LaneRender.laneOfEvent(lane.head, before + lane.index) : undefined;
    // The to-dos of the lists drawn in this lane, among its events (spec §5).
    const todos = leaves?.inLane(day.todos, lane?.head.key ?? '', keys) ? leaves : undefined;
    // A lane's cell holding events or to-dos is a group named by its header, as a list's is.
    const grouped = ofEvent !== undefined && (events.length > 0 || todos !== undefined);
    const event = (index: number, at = index, rows?: number, run?: EventRun) =>
      renderColumnEvent(
        laneDay.events[index],
        laneDay,
        at,
        config,
        language,
        weatherForecasts,
        hass,
        eventsTappable,
        dayLabelId,
        repeated.has(index),
        ofEvent,
        rows,
        run,
      );
    return html`<div
      class=${
        lane
          ? LaneRender.laneCellClass(lane.head, events)
          : across
            ? 'lane-cell lane-across lane-shared'
            : 'lane-cell lane-across'
      }
      data-lane=${lane?.head.key ?? nothing}
      role=${grouped ? 'group' : nothing}
      aria-labelledby=${grouped ? ofEvent.id : nothing}
      style=${styleMap({
        gridArea: lane ? `${laneRow(lane.index, namesOver, shared) - 1} / 1` : undefined,
      })}
      .calendarCardDaySlot=${lane ? Activation.daySlot(day.timestamp, lane.head.key) : undefined}
    >
      <div class=${eventsClass}>
        ${
          todos
            ? todos.rows('column', day.todos, {
                events,
                showLabels: config.show_labels !== false,
                scrolls: Boolean(config.scroll_long_titles),
                scaled: TextScale.scalerFor(config),
                event,
                lane: lane?.head.key ?? '',
                lanes: keys,
                laneLabel: ofEvent?.label,
              })
            : repeat(
                laneDay.events,
                (each, index) => `${each._entityId}-${each.summary}-${index}`,
                (_each, index) => event(index),
              )
        }
      </div>
    </div>`;
  };

  return html`${heads.map((head, index) => cell(lanes[index], { head, index }))}${
    rest.length > 0 || across ? cell(rest) : nothing
  }`;
}

//-----------------------------------------------------------------------------
// DAY COLUMN
//-----------------------------------------------------------------------------

/**
 * Render one day as a column: header, optional rule, then the day's events.
 *
 * @param day - Day data containing events
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param columnIndex - Zero-based track this column occupies
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance, for locale-aware formatting
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayAdd - How to draw the header as the day's add button, or undefined for none
 * @param heads - The lanes drawn, a row each, or none for a single stack of events
 * @param ruleWidth - The width of the rule drawn before this day, whose room its washes keep to, or
 *   undefined
 * @param before - The lane headers drawn before this row of days' own
 * @param namesOver - Whether each lane's name stands in a row of its own over its cells
 * @param shared - Whether the days have a row over the lanes
 * @returns Rendered day column
 */
function renderDayColumn(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  columnIndex: number,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
  heads: ReadonlyArray<LaneRender.LaneHead> = [],
  ruleWidth?: string,
  before = 0,
  namesOver = false,
  shared = false,
): TemplateResult {
  const dayDate = new Date(day.timestamp);
  const { isToday, isTomorrow, isPast } = Leaves.classifyDay(day.timestamp);
  const isWeekendDay = FormatUtils.isWeekendDate(dayDate, hass);

  const weatherContent = Leaves.renderDateWeather(dayDate, config, weatherForecasts);
  const dayLabelId = eventsTappable || dayAdd ? Activation.dayLabelId(day.timestamp) : undefined;

  const separatorWidth = ViewConfig.resolveColumnOption(config, 'day_header_separator_width');
  const separatorColor = ViewConfig.resolveColumnOption(config, 'day_header_separator_color');
  const headerSeparator = ViewConfig.isZeroLength(separatorWidth)
    ? null
    : { width: separatorWidth, color: separatorColor };
  const repeatedCountdowns = Presentation.repeatedCountdowns(day.events, config, language);
  const leaves = todoLeaves(day.todos);
  // With lanes the day's events box gives its place in the day's column to a cell per lane
  // (display: contents), each in that lane's row; without, it is the stack of events it always was.
  const lanes = heads.length > 0;
  const eventsClass = lanes
    ? 'column-events column-lanes'
    : ViewConfig.hasEventGap(config)
      ? 'column-events with-event-gap'
      : 'column-events';

  return html`
    <div
      class=${classMap({
        'day-column': true,
        today: isToday,
        tomorrow: isTomorrow,
        'future-day': !isToday,
        'past-day': isPast,
        weekend: isWeekendDay,
      })}
      style=${styleMap({
        gridColumn: String(columnIndex + 1),
        gridRow: lanes
          ? `2 / span ${heads.length * (namesOver ? 2 : 1) + 1 + Number(shared)}`
          : '2',
        ...(ruleWidth !== undefined && {
          '--todo-day-rule-room': ruleRoom(
            gutterLength(ViewConfig.sanitizeGutter(config.day_spacing)),
            ruleWidth,
          ),
        }),
      })}
      .calendarCardDaySlot=${Activation.daySlot(day.timestamp)}
    >
      ${Leaves.renderSharedDayHeader(
        dayDate,
        config,
        language,
        isToday,
        weatherContent,
        headerSeparator,
        hass,
        dayLabelId,
        dayAdd && { ...dayAdd, timestamp: day.timestamp },
        leaves?.dated(day.todos) ?? nothing,
        Leaves.dayTitle(dayDate, language, dayAdd !== undefined),
      )}
      <div class=${eventsClass}>
        ${
          lanes
            ? renderColumnLaneCells(
                day,
                heads,
                config,
                language,
                weatherForecasts,
                hass,
                eventsTappable,
                dayLabelId,
                before,
                namesOver,
                shared,
              )
            : leaves
              ? leaves.rows('column', day.todos, {
                  events: day.events,
                  showLabels: config.show_labels !== false,
                  scrolls: Boolean(config.scroll_long_titles),
                  scaled: TextScale.scalerFor(config),
                  event: (index, at, rows, run) =>
                    renderColumnEvent(
                      day.events[index],
                      day,
                      at,
                      config,
                      language,
                      weatherForecasts,
                      hass,
                      eventsTappable,
                      dayLabelId,
                      repeatedCountdowns.has(index),
                      undefined,
                      rows,
                      run,
                    ),
                })
              : repeat(
                  day.events,
                  (event, index) => `${event._entityId}-${event.summary}-${index}`,
                  (event, index) =>
                    renderColumnEvent(
                      event,
                      day,
                      index,
                      config,
                      language,
                      weatherForecasts,
                      hass,
                      eventsTappable,
                      dayLabelId,
                      repeatedCountdowns.has(index),
                    ),
                )
        }
      </div>
    </div>
  `;
}

//-----------------------------------------------------------------------------
// WEEK NUMBERS
//-----------------------------------------------------------------------------

/**
 * Render one column's week-number cell.
 *
 * The cell is a top-level grid item on the band row, not a child of its day column,
 * so the outer grid carries a real row boundary for day separators to stop at.
 *
 * @param weekNumber - Week number for this day, or null when unavailable
 * @param visible - Whether this column is the one that shows the number
 * @param columnIndex - Zero-based track this cell occupies
 * @returns Rendered week-number cell
 */
function renderColumnWeekNumber(
  weekNumber: number | null | undefined,
  visible: boolean,
  columnIndex: number,
): TemplateResult {
  return Leaves.renderDayWeekNumber(weekNumber, visible, columnIndex + 1);
}

/**
 * A week's dates over the days it has in the row, after its number where one is drawn.
 *
 * @param dates - The dates
 * @param weekNumber - The number, or null for none
 * @param columnIndex - Zero-based track of the week's first day
 * @param days - How many days of it the row draws
 * @param language - Card language
 * @param hass - Home Assistant instance, whose language decides the dashboard's direction
 * @returns The cell
 */
function renderColumnWeekDates(
  dates: string,
  weekNumber: number | null | undefined,
  columnIndex: number,
  days: number,
  language: string,
  hass?: Types.Hass | null,
): TemplateResult {
  const drawn = TextDirection.inLanguageDirection(
    dates,
    TextDirection.languageMark(language, hass),
  );
  return html`<div
    class="column-week-number column-week-dates"
    style=${styleMap({ gridColumn: `${columnIndex + 1} / span ${days}`, gridRow: '1' })}
  >
    ${weekNumber === null ? nothing : html`<div class="week-number">${weekNumber}</div>`}
    <span class="month-separator-label week-dates" lang=${language}>${drawn}</span>
  </div>`;
}

/**
 * Build the week-number row for every column, or `nothing` for all of them.
 *
 * @param days - Days to render, already grouped and sorted
 * @param boundaries - Day boundaries already computed for this render pass
 * @param config - Card configuration, already resolved for the column view
 * @param offset - Tracks before the first day's, the lane track's where the grid draws lanes
 * @param opens - Whether the first of them is the first day the card draws
 * @param before - The day before the first of them, where a row above draws it
 * @param first - Which of them is the first in view
 * @returns One cell per day, or one `nothing` per day when no row is warranted
 */
function buildWeekRows(
  days: Types.EventsByDay[],
  boundaries: DayBoundary[],
  config: Types.Config,
  language: string,
  hass: Types.Hass | null | undefined,
  offset = 0,
  opens = true,
  before?: Types.EventsByDay,
  first = 0,
): Array<TemplateResult | typeof nothing> {
  // Where a day stands before the first in view, whether a week starts with it is not known.
  const begins = boundaries.map(({ isNewWeek }, index) =>
    index === first ? opens || isNewWeek : index > 0 && isNewWeek,
  );
  const visible = begins.map(
    (isBegun, index) => isBegun && !(opens && index === first && !config.show_current_week_number),
  );

  if (ViewConfig.namesWeeks(config, 'column')) {
    return days.map((day, index) => {
      if (!begins[index]) return nothing;
      const next = begins.indexOf(true, index + 1);
      return renderColumnWeekDates(
        weekDates(day, index > 0 ? days[index - 1] : before, config, language, hass),
        config.show_week_numbers !== null && visible[index] ? day.weekNumber : null,
        index + offset,
        (next < 0 ? days.length : next) - index,
        language,
        hass,
      );
    });
  }

  if (config.show_week_numbers === null || !visible.some(Boolean)) {
    return days.map(() => nothing);
  }

  return days.map((day, index) =>
    renderColumnWeekNumber(day.weekNumber, visible[index], index + offset),
  );
}

//-----------------------------------------------------------------------------
// GRID CONTAINER
//-----------------------------------------------------------------------------
/**
 * Render grouped events as side-by-side day columns.
 *
 * Tracks use `minmax(0, 1fr)` so long titles wrap instead of forcing the grid wider
 * than the card, except while the card holds its days below `min_day_width` under `cramp`:
 * each then keeps that width and the events area scrolls sideways (`days-scroll` on the card,
 * backlog item 663). Every item is placed explicitly because auto-placement would move
 * day columns when separator overlays claim the same grid row.
 *
 * @param days - Days to render, already grouped and sorted
 * @param config - Card configuration
 * @param language - Language code for translations
 * @param weatherForecasts - Fetched forecasts, if any
 * @param hass - Home Assistant instance, for locale-aware formatting
 * @param eventsTappable - Whether each event is a tap target of its own
 * @param dayAdd - How to draw each day's header as its add button, or undefined while a tap
 *   on a day adds nothing
 * @param heads - The lanes drawn (`lanes`): a track at the start naming each, and a row per lane
 *   across the days; none for the plain columns
 * @param scrollDayPx - The width each day keeps while the days scroll sideways, `0` while they
 *   fit
 * @param across - The days side by side where the rest may stand in a second row, `0` where there
 *   is never one. The first row's elements are the same with a second and without
 * @param namesOver - Whether each lane's name stands in a row over its days, where a track at the
 *   start would leave no room for two of them
 * @param strip - Where the days stand among others they slide through (`grid-run.ts`), or undefined
 * @param goesOn - Whether they slide once they are on the screen, so that the first and the last of them
 *   keep the room every other day has
 * @returns Rendered column grid
 */
export function renderColumnGroupedEvents(
  days: Types.EventsByDay[],
  config: Types.Config,
  language: string,
  weatherForecasts?: Types.WeatherForecasts,
  hass?: Types.Hass | null,
  eventsTappable = false,
  dayAdd?: Activation.DayAddButtons,
  heads: ReadonlyArray<LaneRender.LaneHead> = [],
  scrollDayPx = 0,
  across = 0,
  namesOver = false,
  strip?: GridStrip,
  goesOn = false,
): TemplateResult {
  // Over all the days at once, so a week that goes on past the break starts once.
  const boundaries = computeDayBoundaries(days);
  const row = (from: number, to: number, tracks: number): TemplateResult =>
    renderDayRow(
      days.slice(from, to),
      boundaries.slice(from, to),
      config,
      language,
      weatherForecasts,
      hass,
      eventsTappable,
      dayAdd,
      heads,
      scrollDayPx,
      tracks,
      from > 0 ? days[from - 1] : undefined,
      namesOver,
      strip,
      goesOn,
    );
  const all = days.length;
  if (across === 0) return row(0, all, all);
  return html`<div class="day-rows">
    ${all > across ? row(0, across, across) : row(0, all, all)}${
      all > across ? row(across, all, across) : nothing
    }
  </div>`;
}

/**
 * One row of days, all there are where one row holds them.
 *
 * @param tracks - The day tracks of the row, more than its days where the row above has more
 * @param dayBefore - The last day of the row above, where this is the second of two
 * @returns Rendered column grid
 */
function renderDayRow(
  days: Types.EventsByDay[],
  boundaries: DayBoundary[],
  config: Types.Config,
  language: string,
  weatherForecasts: Types.WeatherForecasts | undefined,
  hass: Types.Hass | null | undefined,
  eventsTappable: boolean,
  dayAdd: Activation.DayAddButtons | undefined,
  heads: ReadonlyArray<LaneRender.LaneHead>,
  scrollDayPx: number,
  tracks: number,
  dayBefore: Types.EventsByDay | undefined,
  namesOver: boolean,
  strip?: GridStrip,
  goesOn = false,
): TemplateResult {
  const second = dayBefore !== undefined;
  // The lane headers drawn before the row's own, so no two share an id.
  const before = second ? heads.length : 0;
  const headerGap = ViewConfig.resolveColumnOption(config, 'day_header_gap');
  const dayTrack = scrollDayPx > 0 ? `minmax(${scrollDayPx}px, 1fr)` : 'minmax(0, 1fr)';
  // While the days scroll under the lane names, the corner over the band at the names' start,
  // which a press on must not reach the day it covers, as a press on a name must not (backlog
  // item 663).
  // Drawn among the day rules, in their binding, so a card whose days fit has the DOM it had.
  const corners =
    (strip || scrollDayPx > 0) && heads.length > 0 && !namesOver
      ? (['week', 'head'] as const).map(
          (row) =>
            html`<span
              class="lane-corner lane-corner-${row}"
              aria-hidden="true"
              .calendarCardDaySlot=${Activation.OFF_DAYS}
            ></span>`,
        )
      : [];
  // A share of the grid's width would be one of all the days it has columns for.
  const gutter = strip
    ? `${strip.gapPx}px`
    : gutterLength(ViewConfig.sanitizeGutter(config.day_spacing));
  const lanes = heads.length > 0;
  const keys = heads.map(({ key }) => key);
  const shared =
    lanes &&
    days.some((day) =>
      LaneRender.holdsShared(day, LaneRender.eventsByLane(day.events, heads, config).rest, keys),
    );
  // The lane track comes first, so every day moves one track along.
  const beside = lanes && !namesOver ? 1 : 0;
  const offset = beside + (strip?.from ?? 0);
  const weekRows = buildWeekRows(
    days,
    boundaries,
    config,
    language,
    hass,
    offset,
    !second,
    dayBefore,
    strip?.first,
  );
  // A week or a month that starts with the second row has its rule on the line between the two.
  const over = second ? resolveSeparator(boundaries[0], config, lanes) : null;

  const drawn = boundaries
    .map((boundary, index) => ({ separator: resolveSeparator(boundary, config, lanes), index }))
    .filter(
      (entry): entry is { separator: DaySeparator; index: number } =>
        entry.separator !== null && entry.index > 0 && entry.index !== strip?.first,
    );
  // Names over the days run across them, so each rule is drawn anew in every lane's own row.
  const separators = drawn.flatMap(({ separator, index }) =>
    namesOver
      ? [...(shared ? [3] : []), ...heads.map((_, lane) => laneRow(lane, namesOver, shared))].map(
          (row) => renderDaySeparator(separator, index, gutter, lanes, row),
        )
      : renderDaySeparator(separator, index + offset, gutter, lanes),
  );
  // Without lanes, a day's washes keep clear of the rule drawn before it, which stands in the
  // middle of the gutter, where they start before the events' edge: on an untinted card, and on
  // any card with to-dos on its days (backlog items 864 and 870).
  const ruleBefore = new Map(drawn.map(({ separator, index }) => [index, separator.width]));

  const dayTracks = strip
    ? `repeat(${strip.columns}, ${strip.dayPx}px)`
    : `repeat(${tracks}, ${dayTrack})`;
  const drawDay = (day: Types.EventsByDay, index: number): TemplateResult =>
    renderDayColumn(
      day,
      config,
      language,
      index + offset,
      weatherForecasts,
      hass,
      eventsTappable,
      dayAdd,
      heads,
      lanes || (!config._todoDays && config.event_background_opacity > 0)
        ? undefined
        : ruleBefore.get(index),
      before,
      namesOver,
      shared,
    );
  // A day that slides is left alone as others come and go beside it.
  const daySays = (day: Types.EventsByDay, index: number): unknown[] => [
    strip!.says[index],
    // Put together anew with every draw, so a day with to-dos is drawn with each.
    day.todos,
    index + offset,
    config,
    language,
    Math.floor(Date.now() / 60_000),
    Leaves.classifyDay(day.timestamp).isToday,
    weatherForecasts,
    hass,
    eventsTappable,
    dayAdd !== undefined,
    JSON.stringify(heads.map(({ key, failed }) => [key, failed !== undefined])),
    ruleBefore.get(index),
    namesOver,
    shared,
  ];

  return html`
    <div
      class=${`column-grid${lanes ? ' with-lanes' : ''}${lanes && namesOver ? ' names-over' : ''}${lanes && goesOn ? ' goes-on' : ''}${strip ? ' slides' : ''}${strip?.isRtl ? ' from-right' : ''}`}
      style=${styleMap({
        gridTemplateColumns:
          lanes && !namesOver ? `${Constants.UI.LANE_TRACK}px ${dayTracks}` : dayTracks,
        ...(strip && {
          width: 'max-content',
          'margin-inline-start': stripStart(strip.startPx),
          '--calendar-card-slides-width': `${strip.widthPx}px`,
        }),
        gridTemplateRows: lanes
          ? `auto auto repeat(${heads.length * (namesOver ? 2 : 1) + Number(shared)}, auto)`
          : undefined,
        columnGap: gutter,
        ...(over &&
          over.kind !== 'day' && {
            '--calendar-card-day-rows-rule': `max(2px, ${over.width}) solid ${ColorMix.floorColor(over.color)}`,
          }),
        '--calendar-card-column-header-gap': headerGap,
        ...(lanes
          ? {
              '--calendar-card-column-gap': gutter,
              ...LaneRender.laneRuleProperties(config),
              // The widest line a lane's start can stand beside, which the to-do stylesheet keeps
              // a ring clear of (`ViewConfig.columnRuleWidths`).
              ...(config._todoDays && { '--todo-day-rule-width': columnRuleWidth(config) }),
              // The stylesheet reckons the room before a lane's line from these, where it can.
              ...((config._todoDays || config.event_background_opacity <= 0) &&
                laneRoom(gutter, ViewConfig.columnRuleWidths(config))),
            }
          : {}),
      })}
      .calendarCardDaySlot=${Activation.COLUMNS_AMONG_CHILDREN}
    >
      ${
        lanes
          ? html`<span class="lane-band" aria-hidden="true"></span>${LaneRender.renderLaneRules(
                heads.length,
                config,
                // The rail stands in the gutter before the first day, and each lane's line at the
                // top of its row, across the lane track and every day; names over the days
                // have no rail.
                (index) =>
                  index === 0
                    ? namesOver
                      ? null
                      : { gridColumn: '2', gridRow: '3 / -1' }
                    : {
                        gridColumn: '1 / -1',
                        gridRow: String(laneRow(index, namesOver, shared) - +namesOver),
                      },
                shared
                  ? {
                      gridColumn: '1 / -1',
                      gridRow: String(laneRow(0, namesOver, shared) - +namesOver),
                    }
                  : undefined,
              )}`
          : nothing
      }
      ${weekRows}
      ${repeat(
        days,
        (_day, index) => strip?.keys[index] ?? String(index),
        (day, index) =>
          strip ? guard(daySays(day, index), () => drawDay(day, index)) : drawDay(day, index),
      )}
      ${[...corners, ...separators]}${heads.map((head, index) =>
        LaneRender.renderLaneHeader(
          head,
          before + index,
          laneRow(index, namesOver, shared) - +namesOver,
          Activation.OFF_DAYS,
          second,
        ),
      )}
    </div>
  `;
}
