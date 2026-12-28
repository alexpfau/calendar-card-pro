/**
 * Searching the card's events: the span searched, the words each event is found by, the
 * results in the order and the groups the search panel draws them, and how a picked result is
 * found again on the card.
 *
 * Pure: no Lit, no DOM and no card, so every rule can be tested against a fixed `now`. The card
 * describes each event as its own rows draw it (`interaction/search-session.ts`), and the
 * panel draws what `findRows` answers (`rendering/search-panel.ts`).
 */

import { addDays, getCalendarDayDiff, getLocalDateKey, parseAllDayDate, startOfDay } from './dates';
import * as Grid from './grid';
import { isPrivate } from './private-events';
import * as Zone from './zone';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import type { AvatarData } from '../todos/avatar';

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * The most results the panel draws, however many match. The count announced is the true one.
 *
 * Google Calendar's own search stops at 200 events, and so does this: past that nobody scrolls,
 * they type a letter more, and every row drawn is DOM the browser lays out again on each key.
 * Upcoming results come first, so the cap only ever cuts the past's oldest.
 */
export const SEARCH_RESULT_LIMIT = 200;

/**
 * The accents dropped before matching: the combining diacritical marks Latin, Greek and Cyrillic
 * letters decompose into. Not every combining mark: in Devanagari, Thai or Japanese kana a mark
 * is part of the letter, and dropping it would let が find か. A term without the mark still finds
 * the letter with it, as "e" finds "é": か finds が, whose mark Unicode's collation ranks with
 * the accents. Korean syllables decompose into their letters too, so 하 finds 한 as it is typed.
 */
const ACCENTS = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g;

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** The days searched: whole local calendar days, the last one's end excluded. */
export interface SearchWindow {
  /** Local midnight on this day a year ago. */
  start: Date;
  /** Local midnight after this day a year ahead. */
  end: Date;
  /** Calendar days from `start` to `end`. */
  days: number;
  /** The first day, `YYYY-MM-DD`, which tells one day's window from the next. */
  key: string;
}

/** Text folded for matching, and where each of its UTF-16 units came from in the original. */
export interface FoldedText {
  /** The text with its accents dropped, lower-cased in the card's language. */
  text: string;
  /**
   * For each unit of `text`, where the character it came from starts and ends in the original,
   * any accent written apart after it included. Absent where the two are the same text unit for
   * unit, as for plain ASCII.
   */
  map?: { from: number[]; to: number[] };
}

/** A part of a row's words, from one UTF-16 offset to another, the end excluded. */
export type TextRange = readonly [number, number];

/** What finds a picked event again on the card, whichever page shows it. */
export interface RingTarget {
  /** Its calendar. */
  entityId: string;
  /** Its identity, where Home Assistant gives it one. */
  uid?: string;
  recurrenceId?: string;
  /** When it starts, as an instant in UTC or a date (`startKey`). */
  start: string;
  /**
   * Its title as Home Assistant returned it, or a fingerprint for a private event
   * (`targetSummary`), which tells it apart where it has no uid.
   */
  summary: string;
}

/** One event the search can find, described as the card's own rows draw it. */
export interface SearchRow {
  /** Tells the row from every other one, and is what a pick names. */
  id: string;
  /** Its calendar. */
  entityId: string;
  /** Its title and location as the card draws them. */
  title: string;
  location: string;
  /** Whether its title is a private event's Private, which the panel draws after a lock. */
  privateTitle?: boolean;
  /**
   * Its words folded for matching: the title and the location as drawn, which a match is marked
   * in, and the words found without a mark, which the panel does not draw: the location and the
   * description as the event popover shows them, whatever the rows leave out, and nothing for a
   * private entry's event.
   */
  folded: { title: FoldedText; location: FoldedText; unmarked: string };
  /**
   * When it starts and ends, in epoch milliseconds; an all-day event at local midnights, or on its
   * last day from its calendar's `allday_expires_at` on.
   */
  start: number;
  end: number;
  /** Its own local start day, `YYYY-MM-DD`: the day a pick pages to. */
  day: string;
  /** The month it starts in, `YYYY-MM`, and that month's heading as the card writes it. */
  monthKey: string;
  month: string;
  /** What the row draws after its title: the day, and the time as the card writes it. */
  dayText: string;
  timeText: string;
  /**
   * Its calendar's color, and whose it is for assistive technology: its calendar's name, every
   * one's of a merged row, then its profile's where that differs; or a to-do's list's, then its
   * assignees' or its list's profile's.
   */
  color: string;
  calendar: string;
  /**
   * Who it is for, as its row draws them ahead of its title (backlog item 821): an event's
   * calendar's profile, and each other profile a merge drew it for; a to-do's assignees, or its
   * list's profile while it has none. Absent where its row draws nobody.
   */
  people?: readonly AvatarData[];
  /** How a pick finds it on the card. */
  target: RingTarget;
  /**
   * A to-do's own (backlog item 530): its list and row, which a pick opens, whether it is checked
   * off, past its due or dated, and the word that names a to-do. Its `start` is its due, or for a
   * checked one when it was completed, and its `location` its list's name, which is drawn but
   * never searched.
   */
  todo?: {
    listId: string;
    key: string;
    done: boolean;
    overdue: boolean;
    dated: boolean;
    word: string;
  };
}

/** A row the term was found in, and where in its words, to be marked. */
export interface SearchHit {
  row: SearchRow;
  title?: TextRange;
  location?: TextRange;
}

/** Results in one month, upcoming or past. */
export interface SearchGroup {
  /** The month, `YYYY-MM`, and whether it holds events that have ended. */
  key: string;
  past: boolean;
  /** Its heading, the month and year as the card writes them. */
  label: string;
  hits: SearchHit[];
}

/** What a term finds. */
export interface SearchResults {
  /** The term as typed. */
  term: string;
  /** Every match, however many are drawn. */
  total: number;
  /** The matches drawn, at most `SEARCH_RESULT_LIMIT`: upcoming by month, then past by month. */
  groups: SearchGroup[];
}

//-----------------------------------------------------------------------------
// THE WINDOW
//-----------------------------------------------------------------------------

/**
 * The same month and day a number of years away, the last day of the month where that month is
 * shorter, as February is a year after a February 29.
 *
 * @param day - A day at local midnight
 * @param years - Years to move, negative for earlier
 * @returns That day at local midnight
 */
function sameDayIn(day: Date, years: number): Date {
  const year = Zone.year(day) + years;
  const month = Zone.month(day);
  const last = Zone.date(Zone.at(year, month + 1, 0));
  return Zone.at(year, month, Math.min(Zone.date(day), last));
}

/**
 * The days a search covers: from local midnight today a year ago to local midnight after today a
 * year ahead, half-open, as the card's own windows are. Built from local fields, so both ends are
 * midnights whatever daylight saving time does in between.
 *
 * @param now - The current moment
 * @returns The window
 */
export function searchWindow(now: Date): SearchWindow {
  const today = startOfDay(now);
  const start = sameDayIn(today, -1);
  const end = addDays(sameDayIn(today, 1), 1);
  // The zone is part of the key: the same date names other moments in another zone.
  const zone = Zone.key();
  return {
    start,
    end,
    days: getCalendarDayDiff(start, end),
    key: zone ? `${getLocalDateKey(start)} ${zone}` : getLocalDateKey(start),
  };
}

/**
 * The configuration the card's own grouping (`groupEventsByDay`) describes a search's events
 * with, in the view on screen, since a pick pages the card in that view: the view's own, so
 * duplicates, splitting and the words drawn are the ones the card draws, opening on the
 * window's first day and spanning all of it, with every past event kept, no empty day made
 * up, nothing skipped and the days in time order, whatever `event_order` and
 * `skip_first_events` the list reads. A view's block outranks the shared value, and so does a
 * view's own default (the grid's `show_empty_days`, say), so those values are written into the
 * view's block as well; the rest of the block, the grid's hours among it, stays as configured.
 *
 * @param viewConfig - The configuration as it applies to the view on screen
 * @param window - The days searched
 * @param view - The view on screen
 * @returns The configuration to group with, in that view
 */
export function searchGroupingConfig(
  viewConfig: Types.Config,
  window: SearchWindow,
  view: Types.EffectiveView,
): Types.Config {
  const forced = {
    start_date: window.key,
    days_to_show: window.days,
    show_past_events: true,
    show_empty_days: false,
    show_empty_today: false,
    event_order: 'earliest_first',
    skip_first_events: 0,
  };
  const config: Record<string, unknown> = { ...viewConfig, ...forced };
  const blockKey = ViewConfig.VIEW_BLOCKS[view]?.blockKey;
  if (blockKey) {
    const block = viewConfig[blockKey];
    config[blockKey] = { ...(block && typeof block === 'object' ? block : {}), ...forced };
  }
  return config as unknown as Types.Config;
}

/**
 * The grouping as the view on screen draws it. Grid view draws a timed event's day only where it
 * reaches into the hours it shows (`renderDayBody`), so a day outside them is left out, by the
 * grid's own measure and test of it (`segmentMinutes`, `intersectsBand`), and an event none of
 * whose days reach in is not found. A timed event drawn as a banner (`_gridBanner`) is in the
 * all-day band, whatever its hours, so it is kept, as an all-day event is. Every other view
 * draws each day its grouping holds.
 *
 * @param days - The grouping, as `groupEventsByDay` returns it for the view
 * @param config - The configuration it was grouped with, which holds the grid's hours
 * @param view - The view on screen
 * @returns The days, as the view draws them
 */
export function drawnIn(
  days: Types.EventsByDay[],
  config: Types.Config,
  view: Types.EffectiveView,
): Types.EventsByDay[] {
  if (view !== 'grid') return days;
  const band = Grid.resolveBand(
    ViewConfig.resolveTimeGridOption(config, 'start_time'),
    ViewConfig.resolveTimeGridOption(config, 'end_time'),
  );
  return days.map((day) => ({
    ...day,
    events: day.events.filter((event) => {
      if (!event.start.dateTime || event._gridBanner) return true;
      const extent = Grid.segmentMinutes(event);
      return extent !== null && Grid.intersectsBand(extent.startMin, extent.endMin, band);
    }),
  }));
}

//-----------------------------------------------------------------------------
// OCCURRENCES
//-----------------------------------------------------------------------------

/** One event of a grouping, once, with when it really starts and ends. */
export interface Occurrence {
  /** Its row's display copy: the first day's, where it is split into days. */
  event: Types.CalendarEventData;
  /** The timestamp of the first day this copy is drawn on, even if it starts earlier. */
  drawnDay: number;
  /** When it starts and ends, as Home Assistant wrote them, and as instants. */
  startPoint: Types.CalendarEventData['start'];
  endPoint: Types.CalendarEventData['end'];
  start: Date;
  end: Date;
}

/**
 * Reads an event's start or end as an instant: its time, or local midnight on its date.
 *
 * @param point - The event's start or end
 * @returns The instant, or null where it has neither
 */
function instantOf(point: Types.CalendarEventData['start'] | undefined): Date | null {
  if (point?.dateTime) {
    const date = Zone.parse(point.dateTime);
    return isNaN(date.getTime()) ? null : date;
  }
  return point?.date ? parseAllDayDate(point.date) : null;
}

/**
 * Every event a grouping draws, once each: a multi-day event the view splits into a row a day
 * is one event, found at its first day's row, with the start and end it really has. Once for each
 * way its days are drawn, rather: where duplicates merge (`filter_duplicates`), a per-day filter
 * such as `days_of_week` can change which calendars a day's copy stands for, and so the locations
 * and calendars it draws, while the event stays the same. Each way is found where it is first
 * drawn, so a location one day alone lists is found too, as Grid and Month break a banner there.
 *
 * One event's days are told from another's by the object they were split from, which each day
 * carries: the stamp `processEvents` takes of every event (`_source`), else the grid's own
 * (`_gridSource`). Two events with the same title and times stay two, and so do the copies two
 * blocks of one calendar draw, which the block each matched tells apart. Only a day carrying
 * neither falls back to comparing what it says.
 *
 * @param days - The grouping, as `groupEventsByDay` returns it
 * @returns The events, in the grouping's order
 */
export function occurrencesIn(days: ReadonlyArray<Types.EventsByDay>): Occurrence[] {
  const seen = new WeakMap<object, Map<unknown, Set<string>>>();
  const signatures = new Set<string>();
  const occurrences: Occurrence[] = [];
  for (const day of days) {
    for (const event of day.events) {
      if (event._isEmptyDay) continue;
      const startPoint = event._gridSource?.start ?? event._sourceStart ?? event.start;
      const endPoint = event._gridSource?.end ?? event._sourceEnd ?? event.end;
      const start = instantOf(startPoint);
      const end = instantOf(endPoint);
      if (!start || !end) continue;
      if (event._isMultiDaySegment || event._gridSource) {
        const identity = event._source ?? event._gridSource;
        if (identity) {
          const blocks = seen.get(identity) ?? new Map<unknown, Set<string>>();
          seen.set(identity, blocks);
          const drawn = blocks.get(event._matchedConfig);
          const way = drawnAs(event);
          if (drawn?.has(way)) continue;
          if (drawn) drawn.add(way);
          else blocks.set(event._matchedConfig, new Set([way]));
        } else {
          const signature = JSON.stringify([
            event._entityId,
            start.getTime(),
            end.getTime(),
            event.summary,
            event.location,
            event.description,
            event._mergedFrom?.map((calendar) => calendar.entityId) ?? [],
          ]);
          if (signatures.has(signature)) continue;
          signatures.add(signature);
        }
      }
      occurrences.push({ event, drawnDay: day.timestamp, startPoint, endPoint, start, end });
    }
  }
  return occurrences;
}

/**
 * How a day's copy of an event is drawn, as far as it can differ from another day's: the calendars
 * a merged copy stands for, and the location it lists.
 *
 * @param event - A day's copy
 * @returns A key two copies drawn alike share
 */
export function drawnAs(event: Types.CalendarEventData): string {
  return JSON.stringify([
    event._mergedFrom?.map((calendar) => calendar.entityId) ?? [],
    event.location ?? '',
  ]);
}

//-----------------------------------------------------------------------------
// FINDING
//-----------------------------------------------------------------------------

const lowerCaseLocales = new Map<string, string | undefined>();

/**
 * The locale to lower-case in, or undefined for the default where the language is not one `Intl`
 * accepts.
 *
 * @param language - The card's language
 * @returns A locale for `toLocaleLowerCase`
 */
function lowerCaseLocale(language: string): string | undefined {
  if (!lowerCaseLocales.has(language)) {
    let locale: string | undefined;
    try {
      locale = Intl.getCanonicalLocales(language)[0];
    } catch {
      locale = undefined;
    }
    lowerCaseLocales.set(language, locale);
  }
  return lowerCaseLocales.get(language);
}

/**
 * One character folded: lower-cased in the card's language, then decomposed and its accents
 * dropped, those Lithuanian's lower case adds among them. Lower case comes first because the
 * accent can be the letter's case: Turkish lower-cases İ to i and a bare I to dotless ı, so
 * dropping İ's dot first would leave İstanbul out of a search for "istanbul". On a Turkish card
 * the dotless ı then reads as i too, so "ikea" finds IKEA, which Turkish lower-cases to "ıkea",
 * whichever keyboard typed it. A Greek final sigma reads as any other sigma.
 *
 * @param char - One code point
 * @param locale - The locale to lower-case in
 * @returns What it folds to, possibly nothing, possibly more than one unit
 */
function foldChar(char: string, locale: string | undefined): string {
  return dotlessAsI(char.toLocaleLowerCase(locale), locale)
    .normalize('NFD')
    .replace(ACCENTS, '')
    .replace(/ς/g, 'σ');
}

/**
 * Reads a Turkish dotless ı as i, on a Turkish card only. One unit for one, so a fold that maps
 * unit for unit still does.
 *
 * @param lowered - Text already lower-cased in the card's language
 * @param locale - The locale it was lower-cased in
 * @returns The text, with ı read as i where the card is Turkish
 */
function dotlessAsI(lowered: string, locale: string | undefined): string {
  return locale !== undefined && /^tr\b/i.test(locale) ? lowered.replace(/ı/g, 'i') : lowered;
}

/**
 * Folds text for matching, ignoring case and accents: lower-cased in the card's language, then
 * decomposed with NFD and its combining accents dropped. Kept with where each folded unit came
 * from, so a match can be marked in the words as drawn.
 *
 * @param text - The words
 * @param language - The card's language
 * @returns The folded text
 */
export function foldText(text: string, language: string): FoldedText {
  const locale = lowerCaseLocale(language);
  // Plain ASCII folds unit for unit: lower case alone, in the card's language for a Turkish I.
  if (/^[\t\n\r\x20-\x7e]*$/.test(text)) {
    return { text: dotlessAsI(text.toLocaleLowerCase(locale), locale) };
  }

  let folded = '';
  const from: number[] = [];
  const to: number[] = [];
  for (let at = 0; at < text.length;) {
    const width = (text.codePointAt(at) ?? 0) > 0xffff ? 2 : 1;
    const piece = foldChar(text.slice(at, at + width), locale);
    for (let unit = 0; unit < piece.length; unit += 1) {
      from.push(at);
      to.push(at + width);
    }
    // An accent written apart from its letter folds to nothing and belongs to the letter before
    // it, so a match ending on that letter is marked with its accent and does not strand it.
    for (let unit = to.length - 1; piece === '' && unit >= 0 && to[unit] === at; unit -= 1) {
      to[unit] = at + width;
    }
    folded += piece;
    at += width;
  }
  return { text: folded, map: { from, to } };
}

/**
 * Where a folded term first stands in folded words, as a range of the words as drawn. A term
 * folded to nothing is found nowhere.
 *
 * @param words - The words, folded
 * @param term - The term, folded
 * @returns The range in the original words, or undefined
 */
export function matchIn(words: FoldedText, term: string): TextRange | undefined {
  if (!term) return undefined;
  const at = words.text.indexOf(term);
  if (at < 0) return undefined;
  const last = at + term.length - 1;
  return words.map ? [words.map.from[at], words.map.to[last]] : [at, last + 1];
}

/**
 * What a term finds among the rows: every row whose title, location or description holds it from
 * its first letter on, ignoring case and accents, a location or a description the rows leave out
 * included (`SearchRow.folded`). Upcoming first, every event that has not ended
 * yet and every open dated to-do by when it starts, then the open undated to-dos in their lists'
 * order, then the past, the most recent first, then the checked to-dos, the most recently
 * completed first; each grouped by the month it starts in, but the undated and the checked to-dos,
 * each one group headed by their row's `month`. At most `limit` are drawn, and `total` counts them
 * all. No term finds nothing.
 *
 * @param rows - Every row the search can find
 * @param term - The term as typed
 * @param language - The card's language
 * @param now - The current moment, in epoch milliseconds
 * @param limit - The most rows drawn
 * @returns The results
 */
export function findRows(
  rows: ReadonlyArray<SearchRow>,
  term: string,
  language: string,
  now: number,
  limit: number = SEARCH_RESULT_LIMIT,
): SearchResults {
  const query = foldText(term.trim(), language).text;
  if (!query) return { term, total: 0, groups: [] };

  const upcoming: SearchHit[] = [];
  const undated: SearchHit[] = [];
  const past: SearchHit[] = [];
  const checked: SearchHit[] = [];
  for (const row of rows) {
    const title = matchIn(row.folded.title, query);
    const location = matchIn(row.folded.location, query);
    if (!title && !location && !row.folded.unmarked.includes(query)) continue;
    const hit = { row, title, location };
    const todo = row.todo;
    if (!todo) (row.end > now ? upcoming : past).push(hit);
    else if (todo.done) checked.push(hit);
    else (todo.dated ? upcoming : undated).push(hit);
  }
  upcoming.sort((a, b) => a.row.start - b.row.start || a.row.end - b.row.end);
  past.sort((a, b) => b.row.start - a.row.start || b.row.end - a.row.end);
  checked.sort((a, b) => b.row.start - a.row.start);

  const groups: SearchGroup[] = [];
  let left = Math.max(0, limit);
  const segments: Array<[SearchHit[], boolean, string?]> = [
    [upcoming, false],
    [undated, false, 'undated'],
    [past, true],
    [checked, true, 'checked'],
  ];
  for (const [hits, isPast, own] of segments) {
    for (const hit of hits.slice(0, left)) {
      const key = own ?? hit.row.monthKey;
      const last = groups[groups.length - 1];
      if (last && last.key === key && last.past === isPast) last.hits.push(hit);
      else groups.push({ key, past: isPast, label: hit.row.month, hits: [hit] });
    }
    left -= Math.min(left, hits.length);
  }

  return {
    term,
    total: upcoming.length + undated.length + past.length + checked.length,
    groups,
  };
}

//-----------------------------------------------------------------------------
// FINDING A PICK AGAIN
//-----------------------------------------------------------------------------

/**
 * A start or an end, comparable however it was written: a time as its instant in UTC, so a push
 * and a request spelling one time in two zones agree, and a date as it is.
 *
 * @param point - The start or end
 * @returns The key, or an empty string where there is none
 */
function pointKey(point: Types.CalendarEventData['start'] | null | undefined): string {
  if (point?.dateTime) {
    const instant = Zone.parse(point.dateTime).getTime();
    return isNaN(instant) ? point.dateTime : new Date(instant).toISOString();
  }
  return point?.date ?? '';
}

/**
 * When an event starts, comparable however it was written (`pointKey`).
 *
 * @param event - Any copy of the event
 * @returns The start, or an empty string where it has none
 */
function startKey(event: Types.CalendarEventData): string {
  return pointKey(
    event._source?.start ?? event._gridSource?.start ?? event._sourceStart ?? event.start,
  );
}

/**
 * A short fingerprint of a text (32-bit FNV-1a), which tells two texts apart without holding
 * either.
 *
 * @param text - The text
 * @returns The fingerprint
 */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * What tells an event without a uid apart from another starting with it: its title as Home
 * Assistant returned it, or for a private entry's event, whose own words a search never holds, a
 * fingerprint of its title and its end.
 *
 * @param event - A display copy
 * @returns The title, or the private event's fingerprint
 */
function targetSummary(event: Types.CalendarEventData): string {
  const source = event._source;
  if (!isPrivate(event)) return source?.summary ?? event.summary ?? '';
  const end = source?.end ?? event._gridSource?.end ?? event._sourceEnd ?? event.end;
  return `private:${fingerprint(JSON.stringify([source?.summary ?? '', pointKey(end)]))}`;
}

/**
 * What finds an event again on the card: its calendar and when it starts, with its uid and
 * recurrence id where Home Assistant gives them, else its title or a private event's fingerprint
 * (`targetSummary`).
 *
 * @param event - The event's display copy
 * @returns The target
 */
export function ringTargetOf(event: Types.CalendarEventData): RingTarget {
  const source = event._source;
  return {
    entityId: event._entityId ?? '',
    uid: source?.uid || undefined,
    recurrenceId: source?.recurrence_id || undefined,
    start: startKey(event),
    summary: targetSummary(event),
  };
}

/**
 * Whether one of the card's events is the one a pick names: the same calendar and start, and
 * the same uid and recurrence id where the pick has a uid, else the same title. The start counts
 * with a uid too, since an integration may return every occurrence of a series under one uid and
 * no recurrence id. Every day of a multi-day event the card splits is the event, and so is a row
 * that merges it with another calendar's copy, as one layout may and another not.
 *
 * @param event - One of the card's display copies
 * @param target - The pick
 * @returns True for the event picked
 */
export function isRingTarget(event: Types.CalendarEventData, target: RingTarget): boolean {
  if (event._mergedFrom?.some(({ copy }) => copy && isRingTarget(copy, target))) return true;
  if (event._isEmptyDay || event._entityId !== target.entityId) return false;
  if (startKey(event) !== target.start) return false;
  const source = event._source;
  if (target.uid) {
    return (
      source?.uid === target.uid && (source?.recurrence_id || undefined) === target.recurrenceId
    );
  }
  return !source?.uid && targetSummary(event) === target.summary;
}

/**
 * A day's list with the picked event marked to be rung (`_searchRing`), on a copy of its row, and
 * whether it holds it: for a month day's list, which is drawn from the day model rather than
 * from a grouping. The list itself where it does not.
 *
 * @param events - The day's events
 * @param target - The pick
 * @returns The rows to draw, and whether the pick is among them
 */
export function ringRows(
  events: ReadonlyArray<Types.CalendarEventData>,
  target: RingTarget,
): { rows: ReadonlyArray<Types.CalendarEventData>; found: boolean } {
  if (!events.some((event) => isRingTarget(event, target))) return { rows: events, found: false };
  return {
    rows: events.map((event) =>
      isRingTarget(event, target) ? { ...event, _searchRing: true } : event,
    ),
    found: true,
  };
}

/**
 * A grouping with the picked event marked to be rung (`_searchRing`), on a copy of each of its
 * rows, and whether any was. The grouping itself where nothing is picked, so nothing about a
 * card no search touched changes.
 *
 * @param days - The days the card draws
 * @param target - The pick, or null
 * @returns The days to draw, and whether the pick is among them
 */
export function ringIn(
  days: Types.EventsByDay[],
  target: RingTarget | null,
): { days: Types.EventsByDay[]; found: boolean } {
  if (!target) return { days, found: false };
  let found = false;
  const marked = days.map((day) => {
    if (!day.events.some((event) => isRingTarget(event, target))) return day;
    found = true;
    return {
      ...day,
      events: day.events.map((event) =>
        isRingTarget(event, target) ? { ...event, _searchRing: true } : event,
      ),
    };
  });
  return { days: found ? marked : days, found };
}
