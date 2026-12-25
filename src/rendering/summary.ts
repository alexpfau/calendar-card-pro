/**
 * A day of Agenda's Summary (backlog item 769): what List's date stands beside in place of its rows,
 * one short snippet per event and to-do on as few lines as the card allows, then "+N". List draws the
 * day around it, so its date, its separators, its order and its paging are List's.
 *
 * Every snippet of the day is drawn. `summary-controller.ts` measures them once per width and hides
 * those the lines have no room for, before anything is painted.
 */

import { TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import * as Activation from './activation';
import { eventNames } from './grid-accessibility';
import * as Leaves from './leaves';
import * as Presentation from './presentation';
import * as PrivateLock from './private-lock';
import * as TextScale from './text-scale';
import { todoLeaves } from './todo-seam';
import { stopCardGesture } from './toolbar';
import * as Types from '../config/types';
import * as Localize from '../translations/localize';
import * as Dates from '../utils/dates';
import * as EntityColors from '../utils/entity-colors';
import * as FormatUtils from '../utils/format';
import * as Helpers from '../utils/helpers';
import * as Paging from '../utils/paging';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** What a day lists beyond its snippets: the events that have ended and any other left out. */
export interface SummaryBeyond {
  readonly count: number;
  /** How many of them have ended. */
  readonly ended: number;
}

/** A day of the Summary as the card hands it to the renderer. */
export interface SummaryDays {
  /** What the day's panel lists that its snippets don't stand for. */
  beyond(day: Types.EventsByDay): SummaryBeyond;
  /** Opens the day's panel from its "+N". */
  more(date: Date, button: HTMLElement): void;
}

/** How a Summary writes one day's date: on one line, its month under the weekday where it is named. */
export interface SummaryDate {
  readonly namesMonth: boolean;
  /** Every weekday, and every month the page names, so all the dates are as wide as the widest. */
  readonly weekdays: string;
  readonly months: string;
  /** Whether today's date carries an indicator, which stands in a gap every date keeps for it. */
  readonly indicator: boolean;
}

/** What "+N" says, by what it stands for. */
export interface SummaryWords {
  /** The day, as grouping stamps it: a moment of it, not its midnight. */
  readonly day: number;
  /** The day's items in all. */
  readonly items: number;
  readonly order: SummaryOrder;
  readonly beyond: SummaryBeyond;
  /** The number it shows: "+3", or "3 ended" and "5 items" where no snippet stands before it. */
  text(count: number, as: 'more' | 'ended' | 'items'): string;
  /** Its name: what it counts, the day, and how many of them have ended. */
  name(count: number, as: 'more' | 'ended' | 'items', ended: number, todos: number): string;
}

/** A day's line, with what the controller needs to fill in its "+N". */
export interface SummaryLineElement extends HTMLElement {
  calendarCardSummary?: SummaryWords;
}

/** How an event that may go to a later day reads there, unseen and measured with its day. */
export interface LaterElement extends HTMLElement {
  calendarCardOnce?: Types.StandsOnce;
}

/** Marks a to-do's snippet, whose template is `todos.js`'s, among the day's. */
export const SNIPPET_CLASS = 'summary-snippet';

/**
 * The configuration a day's snippets are described with: an all-day event is a pill, in the style
 * the card's all-day pills have (`allday_badge_style`).
 */
const snippetConfig = Helpers.memoizeByIdentity(
  (config: Types.Config, allday_badge: 'title'): Types.Config => ({ ...config, allday_badge }),
);

/**
 * What a snippet says of its event's time: its start, "until" its end on the last day of one that
 * began earlier, and nothing on a day it fills.
 */
function snippetTime(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass?: Types.Hass | null,
): string | null {
  if (!event.start.dateTime || !event.end.dateTime) return null;
  const reading = (date: Date) =>
    FormatUtils.isolateClockReadings(
      FormatUtils.formatTime(
        date,
        FormatUtils.resolveTimeFormat24h(config, hass),
        config.time_two_digit_hours,
        language,
      ),
    );
  const split = FormatUtils.splitTimedRow(event);
  if (split?.row !== 'last') return reading(Zone.parse(event.start.dateTime));
  return Localize.getTranslations(language).untilTime.replace('{time}', () => reading(split.end));
}

/** An event that stands once with its own start and end, whichever of its days a row is. */
const wholeOf = (event: Types.CalendarEventData): Types.CalendarEventData => ({
  ...event,
  start: event._sourceStart ?? event.start,
  end: event._sourceEnd ?? event.end,
});

/** Whether a row is the day its event begins on at a time of day, or a day of its own. */
function beginsHere(event: Types.CalendarEventData): boolean {
  const at = ({ dateTime }: Types.CalendarEventData['start']) =>
    dateTime && Zone.parse(dateTime).getTime();
  return at(event.start) === at(event._sourceStart ?? event.start);
}

/**
 * How long an event that stands once goes on: "until Fri, Jan 8" on its first day in view, and on a
 * later one when it began as well, "Dec 24 – Jan 8". Nothing for less than a full day, a night from
 * 22:00 to 6:00, nor where the time before the title is its end.
 */
function onceWords(
  event: Types.CalendarEventData,
  saysEnd: boolean,
  language: string,
): string | null {
  const { start, end } = wholeOf(event);
  const span = saysEnd ? null : FormatUtils.fullDaySpan(start, end);
  if (!span) return null;
  return event._standsOnce?.at === 'later' || event._standsOnce?.at === 'came'
    ? Paging.rangeLabel({ start: span.first, days: span.days }, language, new Date())
    : FormatUtils.formatLastDay(end, language);
}

/** One event of a day, on a line with others. */
function renderSnippet(
  event: Types.CalendarEventData,
  config: Types.Config,
  language: string,
  hass: Types.Hass | null | undefined,
  eventsTappable: boolean,
  dayLabelId: string,
): TemplateResult {
  const presentation = Presentation.buildEventPresentation(
    event,
    snippetConfig(config, 'title'),
    language,
    hass,
  );
  const parts = presentation.contentParts;
  if (presentation.isEmptyDay) {
    return html`<span class="summary-empty empty-day-title">${event.summary}</span>`;
  }
  const tap = Activation.eventTapTarget(event, presentation.entityAccentColor, eventsTappable);
  const pill = parts.titlePill;
  const shown = parts.shouldShowTime;
  const time = shown ? snippetTime(event, config, language, hass) : null;
  const { day, days } = event._dayOfEvent ?? {};
  const once = event._standsOnce;
  const counter = once
    ? onceWords(event, time !== null && !beginsHere(event), language)
    : shown && event._isMultiDaySegment && day != null && days !== undefined
      ? FormatUtils.formatDayOfEvent(day, days, language)
      : null;
  // What stands once is over when the whole of it is, on whichever of its days it stands.
  const unseen = once?.at === 'away' || once?.at === 'later';
  const isPast = once ? Presentation.isEventPast(wholeOf(event)) : presentation.isPastEvent;
  const names = Presentation.lineNames(event, presentation);
  const label = Leaves.renderLabelRun(
    parts,
    event._matchedConfig,
    hass,
    names !== undefined || tap !== undefined,
  );
  // As a Month line's: a calendar's own title color, and a private event's lock last in its labels.
  const ownColor = event._matchedConfig?.color;
  const titleColor =
    !pill && ownColor && !EntityColors.isAccentTextSentinel(ownColor)
      ? { color: ownColor }
      : undefined;
  const lock = event._privateTitle
    ? PrivateLock.renderRowLock(titleColor?.color ?? (pill ? undefined : EVENT_INK))
    : nothing;
  const labels = lock === nothing ? label : label === nothing ? lock : [label, lock];
  const said = tap && {
    all:
      pill && !counter ? FormatUtils.capitalizeLine(Localize.getTranslations(language).allDay) : '',
    owners: eventNames(event, parts, config, hass),
  };

  return html`<div
    class=${classMap({
      event: true,
      [SNIPPET_CLASS]: true,
      'allday-title-pill': pill !== undefined,
      [`allday-pill-${pill?.mode}`]: pill !== undefined,
      'allday-source-text': pill?.inheritsText === true,
      'past-event': isPast,
      'event-now': presentation.isNow,
      'event-interactive': tap !== undefined,
      'search-ring': event._searchRing === true && !unseen,
      [TextScale.TEXT_SCALED_CLASS]: presentation.textScaled,
    })}
    style=${styleMap({
      '--calendar-card-event-accent-bar-color': presentation.entityAccentColor,
      ...(pill && { '--calendar-card-event-accent': pill.accent }),
      ...(pill?.inheritsText && { '--badge-source': EVENT_INK }),
      ...(!pill &&
        presentation.entityAccentBackgroundColor && {
          backgroundColor: presentation.entityAccentBackgroundColor,
        }),
      ...presentation.accentTextProperties,
      ...presentation.textScaleProperties,
    })}
    role=${tap ? 'button' : nothing}
    tabindex=${tap ? '0' : nothing}
    aria-label=${
      said
        ? spoken([said.all, parts.nowLabel, time, event.summary, counter, ...said.owners], language)
        : nothing
    }
    aria-describedby=${tap ? dayLabelId : nothing}
    data-once=${once?.at ?? nothing}
    ?hidden=${unseen}
    .calendarCardOnce=${once}
    .calendarCardEventTap=${tap}
    .calendarCardDaySlot=${Activation.COVERED}
  >
    ${pill ? nothing : Leaves.renderAccentBar()}
    ${Leaves.withHiddenLabelNames(
      tap ? undefined : names,
      labels === nothing ? nothing : html`<span class="month-line-label">${labels}</span>`,
    )}
    ${
      time === null && !parts.nowLabel
        ? nothing
        : html`<span class="month-line-time"
            >${
              parts.nowLabel ? html`<span class="now-indicator">${parts.nowLabel}</span>` : nothing
            }${time === null ? nothing : html`<span class="summary-clock">${time}</span>`}</span
          >`
    }
    <span class="month-line-title" dir="auto" style=${titleColor ? styleMap(titleColor) : nothing}
      >${event.summary ?? ''}</span
    >
    ${counter === null ? nothing : html`<span class="summary-day-of">${counter}</span>`}
  </div>`;
}

const EVENT_INK = 'var(--calendar-card-color-event)';

/**
 * How each day of a page writes its date. A month is named on its first day drawn, the page's first
 * day among them unless the card's heading names that month already, as List's month separators do.
 *
 * @param days - The days, in the order they are drawn
 * @param config - Card configuration, resolved for List
 * @param language - Card language
 * @param heading - The month the heading names, if it names one
 * @returns A date for each day
 */
export function summaryDates(
  days: ReadonlyArray<Types.EventsByDay>,
  config: Types.Config,
  language: string,
  heading?: Date,
): SummaryDate[] {
  const { daysOfWeek, months } = Localize.getTranslations(language);
  const monthOf = (at: Date) => Zone.year(at) * 12 + Zone.month(at);
  let before = heading && monthOf(heading);
  const dates = days.map(({ timestamp }) => new Date(timestamp));
  const named = dates.map((date) => {
    const month = monthOf(date);
    const opens = config.show_month && month !== before;
    before = month;
    return opens;
  });
  const all = {
    indicator: dates.some(
      (date) =>
        Leaves.classifyDay(date.getTime()).isToday &&
        Leaves.renderTodayIndicator(config, true) !== nothing,
    ),
    weekdays: daysOfWeek.join('\n'),
    months: dates.flatMap((date, at) => (named[at] ? [months[Zone.month(date)]] : [])).join('\n'),
  };
  return named.map((namesMonth) => ({ namesMonth, ...all }));
}

/**
 * A day's date on one line, around List's own parts.
 *
 * @param parts - The weekday, the day and the month, and what follows them
 * @param date - How the day writes them
 * @returns The date
 */
export function renderSummaryDate(parts: unknown, date: SummaryDate): TemplateResult {
  return html`<div
    class=${classMap({
      'summary-date': true,
      'names-month': date.namesMonth,
      'keeps-indicator': date.indicator,
    })}
    data-weekdays=${date.weekdays}
    data-months=${date.months}
  >
    ${parts}
  </div>`;
}

/** A rule that repeats every so many years, with or without the `RRULE:` a calendar file writes. */
const YEARLY = /(?:^|[:;])\s*FREQ=YEARLY\b/i;

/**
 * Whether an event is a birthday, as far as the card can tell without reading its title, which
 * would take a word for it in every language: an all-day event of one day whose year the card
 * knows, that repeats every year, or that is on Google's Birthdays calendar. An anniversary and a
 * yearly holiday count as well. An event that keeps its title to itself never does, since its place
 * would say what it is.
 *
 * `rrule` comes with the events of Google's calendars, Local Calendar and calendars subscribed to by
 * their address, without `RRULE:`, and never with CalDAV's, whose birthdays need their year.
 */
function isBirthday(event: Types.CalendarEventData, hass?: Types.Hass | null): boolean {
  const { start, _isMultiDaySegment: part, _standsOnce: once } = event;
  if (start.dateTime || part || once || event._titleWithheld) {
    return false;
  }
  const entity = event._entityId === undefined ? undefined : hass?.entities?.[event._entityId];
  return (
    event._yearKnown === true ||
    YEARLY.test(event._source?.rrule ?? '') ||
    (entity?.platform === 'google' && entity.translation_key === 'birthdays')
  );
}

/** Whether an event only takes room the day's others leave: a long one, and one from another day. */
const standsLast = (event: Types.CalendarEventData) =>
  runsLong(event) || event._standsOnce?.at === 'came';

/** Which of a day's events get a place before the rest, and which only what the rest leaves. */
export interface SummaryOrder {
  /** Their places among the day's events, the one that keeps the only place there is first. */
  readonly first: ReadonlyArray<number>;
  readonly last: ReadonlyArray<number>;
}

/** Whether an event runs for more than a week, on each of its days: the one it leaves on too. */
const runsLong = (event: Types.CalendarEventData) =>
  Dates.runsLong(event._sourceStart ?? event.start, event._sourceEnd ?? event.end);

/**
 * Whether a day is an appointment: timed, and no day of an event a full day or longer but the one it
 * begins on, when someone leaves. What runs for more than a week is none, even then.
 */
function isAppointment(event: Types.CalendarEventData): boolean {
  if (!event.start.dateTime || runsLong(event)) return false;
  const { start, end } = wholeOf(event);
  return beginsHere(event) || FormatUtils.fullDaySpan(start, end) === null;
}

/**
 * Who gets a place where a day's lines can't hold everything: a birthday, then the appointment that
 * is on or comes next, then the day's other events and to-dos in their order, which begins with its
 * trips and the bins. What runs for more than a week takes room those leave.
 *
 * @param events - The day's events as they are drawn, those of more than a week last
 * @param hass - Home Assistant, whose registry names Google's Birthdays calendar
 * @returns The order
 */
export function placesOf(
  events: ReadonlyArray<Types.CalendarEventData>,
  hass?: Types.Hass | null,
): SummaryOrder {
  let next = -1;
  let starts = Infinity;
  events.forEach((event, at) => {
    if (!isAppointment(event) || Presentation.isEventPast(event)) return;
    const start = Zone.parse(event.start.dateTime!).getTime();
    if (start < starts) [next, starts] = [at, start];
  });
  const birthday = events.findIndex((event) => isBirthday(event, hass));
  return {
    first: [birthday, next].filter((at) => at >= 0),
    last: events.flatMap((event, at) => (standsLast(event) ? [at] : [])),
  };
}

/** What a snippet's name says, in the order it shows it, each part isolated for direction. */
function spoken(words: ReadonlyArray<string | null | undefined>, language: string): string {
  return words
    .filter((word): word is string => typeof word === 'string' && word.trim() !== '')
    .map((word) => `\u2068${word.trim()}\u2069`)
    .join(Localize.getTranslations(language).separator);
}

/** What a day's "+N" says, in the card's language. */
function wordsOf(
  day: Types.EventsByDay,
  items: number,
  events: ReadonlyArray<Types.CalendarEventData>,
  beyond: SummaryBeyond,
  language: string,
  hass?: Types.Hass | null,
): SummaryWords {
  const strings = Localize.getTranslations(language);
  const mark = TextDirection.languageMark(language, hass);
  const said = (key: 'moreEvents' | 'dayEnded' | 'itemCount' | 'endedCount', count: number) =>
    TextDirection.inLanguageDirection(
      strings[key].replace('{count}', () => String(count)),
      mark,
    );
  const KEYS = { more: 'moreEvents', ended: 'dayEnded', items: 'itemCount' } as const;
  const leaves = todoLeaves(day.todos);
  return {
    day: day.timestamp,
    items,
    order: placesOf(events, hass),
    beyond,
    // Left to right in either direction, so "+3" never reads "3+".
    text: (count, as) => (as === 'more' ? `\u2066+${count}\u2069` : said(KEYS[as], count)),
    name: (count, as, ended, todos) =>
      [
        `${said(KEYS[as], count)}${as === 'more' && leaves ? leaves.more(day.todos, count - todos, todos) : ''}`,
        Leaves.dayName(new Date(day.timestamp), language),
        as !== 'ended' && ended > 0 ? said('endedCount', ended) : '',
      ]
        .filter(Boolean)
        .join(strings.separator),
  };
}

/**
 * A day's cell: its snippets in the day's order, its to-dos among its events, and "+N".
 *
 * @param day - The day
 * @param config - Card configuration, resolved for List
 * @param language - Card language
 * @param summary - What the card says of the day's other items, and what "+N" does
 * @param keyOf - The key of each event's snippet, asked in their order, as List's rows are keyed
 * @param hass - Home Assistant instance
 * @param eventsTappable - Whether each event is a tap target of its own
 * @returns The cell
 */
export function renderSummaryCell(
  day: Types.EventsByDay,
  config: Types.Config,
  language: string,
  summary: SummaryDays,
  keyOf: (event: Types.CalendarEventData) => string,
  hass?: Types.Hass | null,
  eventsTappable = false,
): TemplateResult {
  const beyond = summary.beyond(day);
  // A day whose events have all ended says so in place of "No events".
  const own = beyond.count > 0 ? day.events.filter((event) => !event._isEmptyDay) : day.events;
  // School holidays behind what is only on this day, its to-dos included.
  const short = own.filter((event) => !standsLast(event));
  const long = own.filter(standsLast);
  const events = [...short, ...long];
  const leaves = todoLeaves(day.todos);
  const dayLabelId = Activation.dayLabelId(day.timestamp);
  const draw = (event: Types.CalendarEventData) =>
    renderSnippet(event, config, language, hass, eventsTappable, dayLabelId);
  const snippet = (index: number) => {
    const later = events[index]._standsOnce?.later;
    return later ? html`${draw(events[index])}${draw(later)}` : draw(events[index]);
  };
  const count =
    events.filter((event) => !event._isEmptyDay).length +
    beyond.count +
    (leaves?.count(day.todos) ?? 0);
  return html`<td class="summary-cell">
    <div
      class="summary-line"
      role="group"
      aria-labelledby=${dayLabelId}
      .calendarCardSummary=${wordsOf(day, count, events, beyond, language, hass)}
    >
      ${
        leaves
          ? leaves.summary(day.todos, {
              events: short,
              showLabels: config.show_labels !== false,
              scaled: TextScale.scalerFor(config),
              event: snippet,
            })
          : repeat(short, keyOf, (_event, index) => snippet(index))
      }${repeat(long, keyOf, (_event, index) => snippet(short.length + index))}<button
        class="summary-more"
        type="button"
        hidden
        @pointerdown=${stopCardGesture}
        @click=${(ev: MouseEvent) => {
          stopCardGesture(ev);
          summary.more(new Date(day.timestamp), ev.currentTarget as HTMLElement);
        }}
        .calendarCardDaySlot=${Activation.COVERED}
      ></button>
    </div>
  </td>`;
}
