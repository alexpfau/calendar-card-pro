/**
 * The events of the years a card shows: a load of its own beside the card's ordinary one
 * (`interaction/wide-events.ts`), begun when a year is shown and never before, and never part of
 * what the card stores or subscribes to.
 *
 * **Every calendar of the card is asked, and everything they send is kept.** Year draws the calendars
 * its author chose (`year.sources`) and of those only what lasts a day or longer. But a pressed day
 * lists all it holds, as the Day Panel does, and a day's spoken number counts that list. A number
 * worked out once would not do: the filter, a calendar's conditions and the copies of one event on
 * two calendars all change it later. The calendars Year draws are asked first, and the year waits for
 * no other.
 */

import * as Profiles from '../config/profiles';
import type { CalendarEventData, Config, EntityConfig } from '../config/types';
import { type WideAsk, WideEvents } from '../interaction/wide-events';
import { getLocalDateKey, reachesFullDay } from '../utils/dates';
import { calendarEntityIds, getCacheDuration, processEvents } from '../utils/events';
import * as Visibility from '../utils/visibility';
import * as Zone from '../utils/zone';

/** How many years stay in memory at the least: the one shown, the two beside it and the one before. */
const YEARS_KEPT = 4;

/** How often at most a calendar that keeps changing live is asked for a whole year. */
const LIVE_EVERY = 60_000;

/** What a year is loaded with. */
export interface YearAsk extends WideAsk {
  /** `year.sources`: calendars and profiles, or nothing for every calendar of the card. */
  readonly sources?: ReadonlyArray<string>;
}

/** What this viewer sees of the events. */
export interface YearViewer {
  /** What the calendar filter hides. */
  readonly hidden: ReadonlySet<string>;
  /** What the entries' conditions hide. */
  readonly visibility: Visibility.EntryVerdicts;
}

type Entry = string | EntityConfig;

const unique = (each: ReadonlyArray<ReadonlyArray<string>>): string[] => [...new Set(each.flat())];

/**
 * Whether Year draws an entry's events.
 *
 * @param entry - An entry of the card's calendars
 * @param sources - `year.sources`
 * @returns True for an entry whose calendar or profile it names, and for every one where it names none
 */
export function isSource(entry: Entry, sources: ReadonlyArray<string> | undefined): boolean {
  if (!sources?.length) return true;
  if (typeof entry === 'string') return sources.includes(entry);
  return (
    sources.includes(entry.entity) ||
    (entry._ownerId !== undefined && sources.includes(entry._ownerId))
  );
}

/**
 * Whether an event is long enough for Year: an all-day event, or a timed one of a full day or longer
 * on the wall clock.
 *
 * @param event - An event as the card matched it
 * @returns True where it is
 */
export function lastsADay({ start, end }: CalendarEventData): boolean {
  if (!start.dateTime) return true;
  return (
    end.dateTime !== undefined &&
    reachesFullDay(Zone.parse(start.dateTime), Zone.parse(end.dateTime))
  );
}

/** A year on screen, or one about to be. */
interface Shown {
  readonly ask: YearAsk;
  readonly load: WideEvents;
  /** Whether it is only loaded ahead: it is waited for by nothing yet. */
  readonly ahead: boolean;
}

/** What of a year has been read: another load, or another version of it, holds other events. */
export interface YearRead {
  readonly load: object;
  readonly version: number;
}

/** The day an event begins on, by its calendar's own words. */
const beginsOn = ({ start, _source }: CalendarEventData): string => {
  const { date, dateTime } = _source?.start ?? start;
  return dateTime ? getLocalDateKey(Zone.parse(dateTime)) : (date ?? '');
};

/** The day an event ends on or, all day, the one after it. */
const endsOn = ({ end }: CalendarEventData): string =>
  end.dateTime ? getLocalDateKey(Zone.parse(end.dateTime)) : (end.date ?? '');

/** What the years hold of some days. */
export interface HeldDays {
  readonly raw: ReadonlyArray<CalendarEventData>;
  readonly isWhole: boolean;
}

/** The calendars a year has still to hear from. */
const waitingIn = ({ load }: Shown): string[] =>
  [...load.pending.keys()].filter((id) => !load.answered.has(id));

/** How a year's calendars answered. */
const answersOf = (shown: Shown): YearAnswers => ({
  failed: [...shown.load.failed],
  retried: [...shown.load.retried],
  waiting: waitingIn(shown),
});

/** What a year's calendars say of a day without events. */
export interface YearAnswers {
  /** The calendars that failed and weren't asked again since. */
  readonly failed: ReadonlyArray<string>;
  /** Those asked again since they failed, still to answer. */
  readonly retried: ReadonlyArray<string>;
  /** Those still to answer for the first time. */
  readonly waiting: ReadonlyArray<string>;
}

/** One card's years. */
export class YearEvents {
  /**
   * @param _heard - Hears that more of the year shown is in, or that it failed
   * @param _dropped - Hears that the years have gone from memory
   */
  constructor(
    private readonly _heard: () => void,
    private readonly _dropped: () => void = () => {},
  ) {}

  /** The years loaded, the last shown at the end, by their window and calendars. */
  private readonly _years = new Map<string, WideEvents>();
  /** What is on screen, in order: a year, or two where a page of months goes from one to the next. */
  private _shown: ReadonlyArray<Shown> = [];
  /** What of each matches the card's calendars, and what it was matched from. */
  private _matched = new WeakMap<
    WideEvents,
    { version: number; config: Config; events: CalendarEventData[] }
  >();
  private _timer: ReturnType<typeof setTimeout> | undefined;
  /** Lets the years go once nobody has looked at them for as long as they stay good. */
  private _drop: ReturnType<typeof setTimeout> | undefined;
  /** Whether nobody looks at the year shown, so that nothing is asked for it. */
  private _resting = false;

  /**
   * Shows a year, or several in a row: draws on each from memory while it still describes the
   * calendars, and asks for it anew where it doesn't. Turned to, or looked at again, it also asks
   * the calendars that failed, and those that changed live meanwhile, once each may be asked again.
   * Said again at every draw, it asks for nothing more.
   *
   * @param asks - The years on screen and their calendars, in order
   * @param now - The current moment, in epoch milliseconds
   * @param ahead - Years to have loaded before they are on screen, asked for once those are in
   */
  show(
    asks: ReadonlyArray<YearAsk>,
    now: number = Date.now(),
    ahead: ReadonlyArray<YearAsk> = [],
  ): void {
    clearTimeout(this._drop);
    const last = this._resting ? [] : this._shown;
    const was = last.filter((each) => !each.ahead);
    this._resting = false;
    this._shown = asks.map((ask) => this._show(ask, false, was, now));
    // Later than those on screen, whose requests would share the browser's few with them.
    if (ahead.length > 0 && !this.loading && this.waiting.length === 0) {
      const next = ahead.map((ask) => this._show(ask, true, was, now));
      this._shown = [...this._shown, ...next].sort(
        (a, b) => a.ask.window.start.getTime() - b.ask.window.start.getTime(),
      );
    }
    const isNew = ({ load }: Shown) => !last.some((each) => each.load === load);
    if (this._shown.some(isNew)) this.changed([], now);
    const kept = Math.max(YEARS_KEPT, this._shown.length);
    for (const old of [...this._years.keys()].slice(0, -kept)) this._years.delete(old);
  }

  private _show(ask: YearAsk, ahead: boolean, was: ReadonlyArray<Shown>, now: number): Shown {
    const key = [ask.window.key, ...calendarEntityIds(ask.config.entities)].join('\u0000');
    const known = this._years.get(key);
    const load =
      known ??
      new WideEvents(() => this._shown.some((each) => each.load === load) && this._heard());
    this._years.delete(key);
    this._years.set(key, load);
    const drawn = this._drawn(ask);
    if (!known) load.load(ask, now, drawn);
    else if (!load.isCurrent(ask, now, false)) load.refresh(ask, now, drawn);
    else if (!ahead && !was.some((each) => each.load === load)) {
      const failed = [...load.failed];
      if (failed.length > 0) load.ask(failed, ask, now);
    }
    return { ask, load, ahead };
  }

  /** The calendars a year draws. */
  private _drawn({ config, sources }: YearAsk): ReadonlySet<string> {
    return new Set(calendarEntityIds(config.entities.filter((entry) => isSource(entry, sources))));
  }

  /**
   * Asks the calendars that failed again, or one of them.
   *
   * @param now - The current moment, in epoch milliseconds
   * @param id - The calendar; every failed one where left out
   */
  retry(now: number = Date.now(), id?: string): void {
    for (const { ask, load } of this._shown) {
      const failed = [...load.failed].filter((each) => id === undefined || each === id);
      if (failed.length > 0) load.ask(failed, ask, now);
    }
  }

  /**
   * Asks every calendar of the year shown again, with what is drawn staying until they answer.
   *
   * @param now - The current moment, in epoch milliseconds
   */
  refresh(now: number = Date.now()): void {
    for (const { ask, load } of this._shown) load.refresh(ask, now, this._drawn(ask));
  }

  /**
   * A calendar was written to, or changed live: it alone is asked again, at once after a write, and
   * otherwise at most once a minute.
   *
   * @param written - The calendars a write touched
   * @param now - The current moment, in epoch milliseconds
   */
  changed(written: ReadonlyArray<string> = [], now: number = Date.now()): void {
    clearTimeout(this._timer);
    this._timer = undefined;
    // A year nobody looks at is asked for nothing: shown again, it says itself what is old.
    if (this._resting) return;
    const waits = this._shown.flatMap((each) => this._catchUp(each, written, now) ?? []);
    if (waits.length > 0) this._timer = setTimeout(() => this.changed(), Math.min(...waits));
  }

  /** Asks a year's changed calendars that may be asked again, and says how long the others wait. */
  private _catchUp(
    { ask, load }: Shown,
    written: ReadonlyArray<string>,
    now: number,
  ): number | undefined {
    const wait = ({ id, at }: { id: string; at: number }) =>
      written.includes(id) ? 0 : Math.max(0, at + LIVE_EVERY - now);
    const stale = load.changed(written).map((each) => ({ id: each.id, wait: wait(each) }));
    const due = stale.filter((each) => each.wait === 0).map(({ id }) => id);
    if (due.length > 0) load.ask(due, ask, now);
    const later = stale.filter((each) => each.wait > 0).map((each) => each.wait);
    return later.length > 0 ? Math.min(...later) : undefined;
  }

  /** Lets go of the year shown, as the card leaves Year or the page. The years rest ({@link rest}). */
  leave(): void {
    this.rest();
    this._shown = [];
  }

  /**
   * Nobody looks at the year now: the card left Year, or the page went to the background. After the
   * card's refresh interval the years go from memory, since from then on they would be asked for
   * again anyway. Showing one before that keeps them.
   */
  rest(): void {
    const [first] = this._shown;
    if (!first) return;
    clearTimeout(this._timer);
    this._timer = undefined;
    this._resting = true;
    clearTimeout(this._drop);
    this._drop = setTimeout(() => {
      this._years.clear();
      this._shown = [];
      this._matched = new WeakMap();
      this._dropped();
    }, getCacheDuration(first.ask.config));
  }

  /** Whether a calendar the year draws has still to answer, for the first time or since it failed. */
  get loading(): boolean {
    return this._onScreen.some(({ ask, load }) =>
      [...this._drawn(ask)].some(
        (id) => load.retried.has(id) || (load.pending.has(id) && !load.answered.has(id)),
      ),
    );
  }

  /** How the calendars of each year on screen answered. */
  get answers(): ReadonlyArray<YearAnswers> {
    return this._onScreen.map(answersOf);
  }

  /**
   * The same of one year, loaded ahead or on screen.
   *
   * @param key - Its window's key
   * @returns How they answered, or undefined for a year that isn't there
   */
  answersFor(key: string): YearAnswers | undefined {
    const shown = this._shown.find(({ ask }) => ask.window.key === key);
    return shown && answersOf(shown);
  }

  /** The calendars that have still to answer for the first time, those the year doesn't draw too. */
  get waiting(): ReadonlyArray<string> {
    return unique(this._onScreen.map(waitingIn));
  }

  /**
   * The same of one year, loaded ahead or on screen.
   *
   * @param key - Its window's key
   * @returns The calendars
   */
  waitingFor(key: string): ReadonlyArray<string> {
    return unique(this._shown.filter(({ ask }) => ask.window.key === key).map(waitingIn));
  }

  /**
   * What there is to draw a year from, once every calendar that counts has answered.
   *
   * @param key - Its window's key
   * @param counts - Whether a calendar does
   * @returns It, or undefined while one has still to answer
   */
  readOf(key: string, counts: (id: string) => boolean): YearRead | undefined {
    const shown = this._shown.find(({ ask }) => ask.window.key === key);
    if (!shown || waitingIn(shown).some(counts)) return undefined;
    return { load: shown.load, version: shown.load.version };
  }

  /** The calendars that failed, those the year doesn't draw among them, since a day lists them. */
  get failed(): ReadonlyArray<string> {
    return unique(this._onScreen.map(({ load }) => [...load.failed]));
  }

  /** Whether a year is shown or loaded ahead, by its window's key. */
  has(key: string): boolean {
    return this._shown.some(({ ask }) => ask.window.key === key);
  }

  private get _onScreen(): ReadonlyArray<Shown> {
    return this._shown.filter(({ ahead }) => !ahead);
  }

  /**
   * Everything the years shown hold that this viewer sees, matched to the card's calendars: what a
   * day lists.
   *
   * @param viewer - What the viewer sees
   * @param key - The year by its window's key; all of them where left out
   * @returns The events, in the calendars' order
   */
  events(viewer: YearViewer, key?: string): CalendarEventData[] {
    const those = this._shown.filter(({ ask }) => key === undefined || ask.window.key === key);
    return those.flatMap((shown, at) => {
      const events = this._eventsOf(shown, viewer);
      // What goes on from the year before is one of its events already.
      const before = those[at - 1]?.load.answered;
      const from = getLocalDateKey(shown.ask.window.start);
      return before
        ? events.filter((event) => !before.has(event._entityId ?? '') || beginsOn(event) >= from)
        : events;
    });
  }

  /**
   * What the years shown hold of some days, as Home Assistant sent it, for whoever draws them before
   * their own answer is in.
   *
   * @param from - The first day
   * @param until - The day after the last
   * @returns It, each event once, and whether it is all there is: every calendar answered for every day
   */
  heldIn(from: Date, until: Date): HeldDays {
    const those = this._shown.filter(
      ({ ask: { window } }) => window.start < until && window.end > from,
    );
    const [first, end] = [getLocalDateKey(from), getLocalDateKey(until)];
    const raw = those.flatMap(({ ask, load }, at) => {
      const before = those[at - 1]?.load.answered;
      const start = getLocalDateKey(ask.window.start);
      return [...load.answered].flatMap(([id, events]) =>
        events.filter(
          (event) =>
            beginsOn(event) < end &&
            endsOn(event) >= first &&
            (!before?.has(id) || beginsOn(event) >= start),
        ),
      );
    });
    const isWhole = those.every(
      ({ ask: { config, window }, load }, at) =>
        window.start <= (those[at - 1]?.ask.window.end ?? from) &&
        load.failed.size + load.retried.size === 0 &&
        calendarEntityIds(config.entities).every((id) => load.answered.has(id)),
    );
    const last = those[those.length - 1];
    return { raw, isWhole: isWhole && last !== undefined && last.ask.window.end >= until };
  }

  private _eventsOf({ ask, load }: Shown, { hidden, visibility }: YearViewer): CalendarEventData[] {
    const { version } = load;
    let matched = this._matched.get(load);
    if (matched?.version !== version || matched.config !== ask.config) {
      const raw = calendarEntityIds(ask.config.entities).flatMap(
        (id) => load.answered.get(id) ?? [],
      );
      matched = { version, config: ask.config, events: processEvents(raw, ask.config) };
      this._matched.set(load, matched);
    }
    return matched.events.filter(
      (event) =>
        !Profiles.entryFiltered(event._matchedConfig, hidden, event._entityId) &&
        !Visibility.entryHidden(event, visibility),
    );
  }

  /**
   * What the year draws of them.
   *
   * @param events - What {@link events} gave
   * @returns The events of its calendars that last a day or longer
   */
  drawn(events: ReadonlyArray<CalendarEventData>): CalendarEventData[] {
    const sources = this._shown[0]?.ask.sources;
    return events.filter(
      (event) =>
        lastsADay(event) && isSource(event._matchedConfig ?? event._entityId ?? '', sources),
    );
  }
}
