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
import { reachesFullDay } from '../utils/dates';
import { calendarEntityIds, getCacheDuration, processEvents } from '../utils/events';
import * as Visibility from '../utils/visibility';
import * as Zone from '../utils/zone';

/** How many years stay in memory: the one shown and the one before it. */
const YEARS_KEPT = 2;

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
  private _shown: { readonly ask: YearAsk; readonly load: WideEvents } | undefined;
  /** What of the year shown matches the card's calendars, and what it was matched from. */
  private _matched?: {
    load: WideEvents;
    version: number;
    config: Config;
    events: CalendarEventData[];
  };
  private _timer: ReturnType<typeof setTimeout> | undefined;
  /** Lets the years go once nobody has looked at them for as long as they stay good. */
  private _drop: ReturnType<typeof setTimeout> | undefined;
  /** Whether nobody looks at the year shown, so that nothing is asked for it. */
  private _resting = false;

  /**
   * Shows a year: draws on it from memory while it still describes the calendars, and asks for it
   * anew where it doesn't. Turned to, or looked at again, it also asks the calendars that failed, and
   * those that changed live meanwhile, once each may be asked again. Said again at every draw, it
   * asks for nothing more.
   *
   * @param ask - The year and its calendars
   * @param now - The current moment, in epoch milliseconds
   */
  show(ask: YearAsk, now: number = Date.now()): void {
    clearTimeout(this._drop);
    const key = [ask.window.key, ...calendarEntityIds(ask.config.entities)].join('\u0000');
    const known = this._years.get(key);
    const load = known ?? new WideEvents(() => this._shown?.load === load && this._heard());
    this._years.delete(key);
    this._years.set(key, load);
    for (const old of [...this._years.keys()].slice(0, -YEARS_KEPT)) this._years.delete(old);
    const again = this._resting || this._shown?.load !== load;
    this._resting = false;
    this._shown = { ask, load };
    const drawn = this._drawn(ask);
    if (!known) load.load(ask, now, drawn);
    else if (!load.isCurrent(ask, now, false)) load.refresh(ask, now, drawn);
    else if (again) {
      this.retry(now);
      this.changed([], now);
    }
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
    if (!this._shown) return;
    const { ask, load } = this._shown;
    const failed = [...load.failed].filter((each) => id === undefined || each === id);
    if (failed.length > 0) load.ask(failed, ask, now);
  }

  /**
   * Asks every calendar of the year shown again, with what is drawn staying until they answer.
   *
   * @param now - The current moment, in epoch milliseconds
   */
  refresh(now: number = Date.now()): void {
    this._shown?.load.refresh(this._shown.ask, now, this._drawn(this._shown.ask));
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
    if (!this._shown || this._resting) return;
    const { ask, load } = this._shown;
    const wait = ({ id, at }: { id: string; at: number }) =>
      written.includes(id) ? 0 : Math.max(0, at + LIVE_EVERY - now);
    const stale = load.changed(written).map((each) => ({ id: each.id, wait: wait(each) }));
    const due = stale.filter((each) => each.wait === 0).map(({ id }) => id);
    if (due.length > 0) load.ask(due, ask, now);
    const later = stale.filter((each) => each.wait > 0).map((each) => each.wait);
    if (later.length > 0) this._timer = setTimeout(() => this.changed(), Math.min(...later));
  }

  /** Lets go of the year shown, as the card leaves Year or the page. The years rest ({@link rest}). */
  leave(): void {
    this.rest();
    this._shown = undefined;
  }

  /**
   * Nobody looks at the year now: the card left Year, or the page went to the background. After the
   * card's refresh interval the years go from memory, since from then on they would be asked for
   * again anyway. Showing one before that keeps them.
   */
  rest(): void {
    if (!this._shown) return;
    clearTimeout(this._timer);
    this._timer = undefined;
    this._resting = true;
    clearTimeout(this._drop);
    this._drop = setTimeout(() => {
      this._years.clear();
      this._shown = this._matched = undefined;
      this._dropped();
    }, getCacheDuration(this._shown.ask.config));
  }

  /** Whether a calendar the year draws has still to answer for the first time. */
  get loading(): boolean {
    if (!this._shown) return false;
    const { ask, load } = this._shown;
    return [...this._drawn(ask)].some((id) => load.pending.has(id) && !load.answered.has(id));
  }

  /** The calendars that have still to answer for the first time, those the year doesn't draw too. */
  get waiting(): ReadonlyArray<string> {
    const { load } = this._shown ?? {};
    return load ? [...load.pending.keys()].filter((id) => !load.answered.has(id)) : [];
  }

  /** The calendars that failed, those the year doesn't draw among them, since a day lists them. */
  get failed(): ReadonlyArray<string> {
    return [...(this._shown?.load.failed ?? [])];
  }

  /**
   * Everything the year holds that this viewer sees, matched to the card's calendars: what a day
   * lists.
   *
   * @param viewer - What the viewer sees
   * @returns The events, in the calendars' order
   */
  events({ hidden, visibility }: YearViewer): CalendarEventData[] {
    if (!this._shown) return [];
    const { ask, load } = this._shown;
    const { version } = load;
    const matched = this._matched;
    if (matched?.load !== load || matched.version !== version || matched.config !== ask.config) {
      const raw = calendarEntityIds(ask.config.entities).flatMap(
        (id) => load.answered.get(id) ?? [],
      );
      this._matched = { load, version, config: ask.config, events: processEvents(raw, ask.config) };
    }
    return this._matched!.events.filter(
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
    const sources = this._shown?.ask.sources;
    return events.filter(
      (event) =>
        lastsADay(event) && isSource(event._matchedConfig ?? event._entityId ?? '', sources),
    );
  }
}
