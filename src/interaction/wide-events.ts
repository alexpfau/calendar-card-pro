/**
 * Whole calendars over a long window: what a search finds among, a year back and a year ahead, and
 * what Year draws.
 *
 * It asks every calendar once through the card's own `fetchEvents`, without its live subscriptions:
 * plain REST, one request per calendar, each bounded by the same 30 seconds, so no subscription is
 * leased or disturbed. What comes back is kept as Home Assistant sent it, in memory and for this
 * card alone, never in `localStorage` or the page store. It stays good until a calendar is written
 * to (the write generation), one of its calendars' events really change live
 * (`LiveCalendars.eventChanges`, which a new subscription's first push does not count), the card's
 * refresh interval passes or the window is another. Who holds it decides when to look.
 */

import * as Types from '../config/types';
import * as EventUtils from '../utils/events';
import * as LiveCalendars from '../utils/live-calendars';
import * as Logger from '../utils/logger';

/** The days asked for, half-open and at local midnights. */
export interface WideWindow {
  readonly start: Date;
  readonly end: Date;
  readonly days: number;
  /** Names it: two windows with one key are the same days. */
  readonly key: string;
}

/** What is asked, and of whom. */
export interface WideAsk {
  readonly hass: Types.Hass;
  readonly config: Types.Config;
  readonly window: WideWindow;
}

/** What a calendar's events were like when they were asked for. */
interface Stamp {
  /** The write generation, and the calendar's real live changes. */
  readonly writes: number;
  readonly live: number;
  /** Which request counts: an answer to an earlier one is dropped. */
  readonly request: number;
  /** When it was asked, in epoch milliseconds. */
  readonly at: number;
}

/** One card's load of whole calendars, the last one it asked for. */
export class WideEvents {
  /**
   * @param _heard - Hears each calendar's answer, once it is in
   */
  constructor(private readonly _heard: () => void) {}

  private _window: WideWindow | undefined;
  private _startedAt = 0;
  private _requests = 0;
  private _version = 0;
  /** The calendars asked, each once, in the order configured. */
  private _ids: ReadonlyArray<string> = [];
  private readonly _stamps = new Map<string, Stamp>();
  private readonly _answered = new Map<string, Types.CalendarEventData[]>();
  private readonly _failed = new Set<string>();
  private readonly _retried = new Set<string>();
  private readonly _pending = new Set<string>();

  /** The days loaded, or undefined before the first load. */
  get window(): WideWindow | undefined {
    return this._window;
  }

  /** Changes with every load begun and every answer. */
  get version(): number {
    return this._version;
  }

  /** Each calendar that answered, with its events as Home Assistant returned them. */
  get answered(): ReadonlyMap<string, Types.CalendarEventData[]> {
    return this._answered;
  }

  /**
   * Each calendar whose events are still as it sent them, as far as the card knows: none that was written
   * to or changed live since, and none asked again that has still to answer.
   */
  get current(): ReadonlyMap<string, Types.CalendarEventData[]> {
    const writes = EventUtils.currentWriteGeneration();
    return new Map(
      [...this._answered].filter(([id]) => {
        const stamp = this._stamps.get(id);
        return (
          !this._pending.has(id) &&
          !this._failed.has(id) &&
          stamp?.writes === writes &&
          stamp.live === LiveCalendars.eventChanges([id])
        );
      }),
    );
  }

  /** The calendars whose last request failed, in the order configured. */
  get failed(): ReadonlySet<string> {
    return new Set(this._ids.filter((id) => this._failed.has(id)));
  }

  /**
   * The calendars asked again since their last request failed, until they answer: nothing is known of
   * them now, whatever they answered before that.
   */
  get retried(): ReadonlySet<string> {
    return this._retried;
  }

  /** The calendars still to answer. */
  get pending(): ReadonlySet<string> {
    return this._pending;
  }

  /**
   * Whether the load still describes these calendars over this window.
   *
   * @param ask - What would be asked
   * @param now - The current moment, in epoch milliseconds
   * @param live - Whether a live change outdates it: not where {@link changed} answers for those
   * @returns True while it can be trusted
   */
  isCurrent(
    { config, window }: Pick<WideAsk, 'config' | 'window'>,
    now: number,
    live = true,
  ): boolean {
    const ids = EventUtils.calendarEntityIds(config.entities);
    return (
      this._window?.key === window.key &&
      this._ids.join('\u0000') === ids.join('\u0000') &&
      now - this._startedAt < EventUtils.getCacheDuration(config) &&
      this._ids.every((id) => {
        const stamp = this._stamps.get(id);
        return (
          stamp?.writes === EventUtils.currentWriteGeneration() &&
          (!live || stamp.live === LiveCalendars.eventChanges([id]))
        );
      })
    );
  }

  /**
   * Asks every calendar anew, in place of any load before it, whose answers are dropped.
   *
   * @param ask - What to ask
   * @param now - The current moment, in epoch milliseconds
   * @param first - Calendars to ask ahead of the others, since a browser sends a few at a time
   */
  load(ask: WideAsk, now: number, first?: ReadonlySet<string>): void {
    this._window = ask.window;
    this._ids = EventUtils.calendarEntityIds(ask.config.entities);
    this._version += 1;
    for (const kept of [this._stamps, this._answered, this._failed, this._retried, this._pending])
      kept.clear();
    this.refresh(ask, now, first);
  }

  /**
   * Asks every calendar of the load again. What they answered before stays until they answer.
   *
   * @param ask - What to ask, for the load's window and calendars
   * @param now - The current moment, in epoch milliseconds
   * @param first - Calendars to ask ahead of the others
   */
  refresh(ask: WideAsk, now: number, first?: ReadonlySet<string>): void {
    this._startedAt = now;
    const ahead = this._ids.filter((id) => first?.has(id));
    this.ask([...ahead, ...this._ids.filter((id) => !ahead.includes(id))], ask, now);
  }

  /**
   * The calendars whose events changed since they were asked: those a write touched, which counts
   * for none from here on, and those that changed live.
   *
   * @param written - The calendars a write touched
   * @returns Each, and when it was asked last
   */
  changed(written: ReadonlyArray<string>): Array<{ readonly id: string; readonly at: number }> {
    const stale = this._ids.filter((id) => {
      const stamp = this._stamps.get(id);
      return written.includes(id) || stamp?.live !== LiveCalendars.eventChanges([id]);
    });
    const writes = EventUtils.currentWriteGeneration();
    for (const [id, stamp] of this._stamps) this._stamps.set(id, { ...stamp, writes });
    return stale.map((id) => ({ id, at: this._stamps.get(id)?.at ?? 0 }));
  }

  /**
   * Asks some of the load's calendars again, for the same window. What they answered before stays
   * until they answer.
   *
   * @param ids - The calendars, in the order to ask them
   * @param ask - What to ask; its window is the load's
   * @param now - The current moment, in epoch milliseconds
   */
  ask(ids: ReadonlyArray<string>, { hass, window }: WideAsk, now: number): void {
    const request = ++this._requests;
    const writes = EventUtils.currentWriteGeneration();
    for (const id of ids) {
      this._pending.add(id);
      if (this._failed.delete(id)) this._retried.add(id);
      this._stamps.set(id, { writes, live: LiveCalendars.eventChanges([id]), request, at: now });
    }
    const entities = ids.map((entity) => ({ entity }));
    Logger.debug(`Loading ${ids.length} calendar(s) from ${window.key} for ${window.days} days`);
    // No `live`: plain requests, which neither lease nor disturb a live subscription.
    void EventUtils.fetchEvents(hass, entities, window, (entityId, events) => {
      if (this._stamps.get(entityId)?.request !== request) return;
      this._pending.delete(entityId);
      this._retried.delete(entityId);
      if (events) this._answered.set(entityId, events);
      else this._failed.add(entityId);
      this._version += 1;
      this._heard();
    });
  }
}
