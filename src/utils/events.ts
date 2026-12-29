/**
 * Event utilities for Calendar Card Pro
 * Functions for fetching, processing, caching, and organizing calendar events
 */

import * as Dates from './dates';
import * as EntityColors from './entity-colors';
import * as EntityIcons from './entity-icons';
import * as EventAge from './event-age';
import * as FormatUtils from './format';
import * as Grid from './grid';
import * as Helpers from './helpers';
import * as Lanes from './lanes';
import * as LiveCalendars from './live-calendars';
import * as Logger from './logger';
import * as PersonPictures from './person-pictures';
import * as PrivateEvents from './private-events';
import { getTimeWindow, startDateFollowsToday } from './start-date';
import * as StartWindow from './start-window';
import * as TemplateValues from './template-values';
import * as TextReplace from './text-replace';
import { wordPattern } from './word-match';
import * as Zone from './zone';
import * as Config from '../config/config';
import * as Constants from '../config/constants';
import { NO_LANE } from '../config/profiles';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';

//-----------------------------------------------------------------------------
// HIGH-LEVEL API FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * How a caller wants the network used.
 *
 * - `cache` — serve a fresh cache entry; otherwise fetch, joining a matching request
 *   already in flight.
 * - `network` — skip the cache and fetch, still joining a matching request in flight.
 * - `reload` — skip the cache and do not join a request that may have started before a
 *   calendar changed, because it may already be carrying the old answer. Meant for the
 *   moment after a write. Named for one write (see `advanceWriteGeneration`), it joins a
 *   request started since that write, so every card refreshing for it shares one request
 *   per signature; named for none, it always starts its own. It asks REST for every calendar,
 *   never a subscription that may still hold the answer from before (`LiveCalendars`).
 * - `live` — as `network`, for a card a subscription told of a change: calendars without a live
 *   subscription are asked for only once due, by their own last answer and backoff, and
 *   otherwise kept as they are. A calendar that changes often must not retry a failing one
 *   early.
 *
 * Every load but `reload` takes a calendar from its live subscription where it has one, in
 * place of a REST request.
 */
export type EventLoad = 'cache' | 'network' | 'reload' | 'live';

/**
 * Where a window's cache entry lives.
 *
 * - `persistent` — `localStorage`, for the window a card opens with, so the next visit draws
 *   on its first frame.
 * - `page` — memory only, for a window reached by paging. Every page a card visits is a
 *   window of its own, and a wall tablet paging for a week would otherwise leave hundreds of
 *   entries in a store shared with Home Assistant that nothing ever reads again. The paged
 *   position is never kept across a reload either, so nothing is lost.
 */
export type CacheStore = 'persistent' | 'page';

/** Entries the page store holds before it drops the one used longest ago. */
const PAGE_STORE_LIMIT = 16;

/**
 * Cache entries for paged windows, least recently used first, each with the write
 * generation its request started at.
 *
 * Module state, so every card on the page shares it, as they share `localStorage`.
 */
const pageStore = new Map<
  string,
  { entry: Types.CacheEntry; writeGeneration: number; joined: boolean; reading: number }
>();

/** How often somebody had each calendar read anew (`readAnew`), by entity id. */
const refreshes = new Map<string, number>();

/** The `readingOf` each window a card opens with was asked for at, by its cache key. */
const homeReadings = new Map<string, number>();

/** The same of `refreshesOf`. One never asked for here was asked for at none. */
const homeRefreshes = new Map<string, number>();

/** How often calendars were refreshed. */
const refreshesOf = (entityIds: readonly string[]): number =>
  entityIds.reduce((sum, id) => sum + (refreshes.get(id) ?? 0), 0);

/**
 * How often calendars were refreshed, or said themselves that their events changed. An answer asked
 * for at an earlier count may hold what has changed since.
 */
function readingOf(entityIds: readonly string[]): number {
  return LiveCalendars.eventChanges(entityIds) + refreshesOf(entityIds);
}

/**
 * Has every window held for some calendars asked for again before it is relied on, as somebody
 * refreshes the card.
 *
 * @param entityIds The calendars
 */
export function readAnew(entityIds: readonly string[]): void {
  for (const id of entityIds) refreshes.set(id, (refreshes.get(id) ?? 0) + 1);
}

/**
 * Forget every window kept in memory: paged windows, and those storage refused
 * (`heldEntries`). For tests; a calendar write retires entries on its own.
 */
export function clearPageStore(): void {
  pageStore.clear();
  heldEntries.clear();
  homeReadings.clear();
  homeRefreshes.clear();
  refreshes.clear();
}

/**
 * Entries `localStorage` refused that memory holds before it drops the one used longest ago: as
 * many as the page store, since a dashboard has a handful of windows and a dropped one only costs
 * a request.
 */
const HELD_ENTRY_LIMIT = PAGE_STORE_LIMIT;

/**
 * Cache entries for the window a card opens with that `localStorage` refused to keep, least
 * recently used first, each with the write generation its request started at.
 *
 * A browser can refuse every write: storage full, blocked in its settings, or a private window
 * that allows none. Without these, nothing settled was shared at all, between cards or across
 * time, and only a request still in flight could be joined. Two cards on one key whose loads
 * landed more than a round trip apart each fetched, at midnight when their timers fired apart
 * and at every refresh from then on, and a card coming back, its tab coming back or a
 * per-calendar edit fetched what storage would have answered. Held here, an entry is read as the
 * stored one would have been, by the same rules (`isEntryDue`, `MAX_STALE_HOURS`).
 *
 * One whose request started before the latest calendar write is read as expired, as
 * `expireStoredCalendars` marks a stored one, but whatever calendars the write touched: the
 * generation says that a write happened, not where. It is still drawn first while it is fetched
 * again. The write generation lives on `globalThis`, so this holds for writes made through
 * another copy of the card as well.
 *
 * Module state, like `pageStore`, so every card on the page shares it and a reload forgets it.
 * Another copy of the card on the page, a development build beside a release, holds its own.
 */
const heldEntries = new Map<string, { entry: Types.CacheEntry; writeGeneration: number }>();

/**
 * Hold an entry `localStorage` refused, dropping the one used longest ago past the limit.
 *
 * @param key Cache key
 * @param entry Entry to hold
 * @param writeGeneration The write generation its request started at
 */
function holdEntry(key: string, entry: Types.CacheEntry, writeGeneration: number): void {
  heldEntries.delete(key);
  heldEntries.set(key, { entry, writeGeneration });
  while (heldEntries.size > HELD_ENTRY_LIMIT) {
    heldEntries.delete(heldEntries.keys().next().value as string);
  }
}

/**
 * Read an entry held in memory: dropped once it is too old to draw, as `readCacheEntry` drops a
 * stored one, and expired once a calendar write has been made since its request started.
 *
 * @param key Cache key
 * @returns The entry, or null
 */
function readHeldEntry(key: string): Types.CacheEntry | null {
  const held = heldEntries.get(key);
  if (!held) return null;

  heldEntries.delete(key);
  if (Date.now() - held.entry.timestamp >= Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000) {
    return null;
  }
  // Most recently used last, so the oldest is the first to go.
  heldEntries.set(key, held);
  return held.writeGeneration === currentWriteGeneration() || held.entry.expired
    ? held.entry
    : { ...held.entry, expired: true };
}

/**
 * Read a cache entry from either store.
 *
 * A paged entry older than a calendar write made since its request started is dropped
 * rather than drawn: the write may have touched it, and unlike the window a card opens with,
 * no card on the page refreshes it. The write generation lives on `globalThis`, so this holds
 * for writes made through another copy of the card as well. One from before a refresh or a pushed
 * change (`readingOf`) reads as expired: it is drawn while it is asked for again.
 *
 * The window a card opens with is read from `localStorage`, or from memory where storage
 * refused it (`heldEntries`), whichever is newer: a write refused for want of space leaves the
 * entry before it in storage. One from before a refresh reads as expired as well, in every time zone
 * and for every number of days it is kept for.
 *
 * @param store Where the entry lives
 * @param key Cache key
 * @returns The entry, or null
 */
function readStoredEntry(store: CacheStore, key: string): Types.CacheEntry | null {
  if (store === 'persistent') {
    const stored = readCacheEntry(key);
    const held = readHeldEntry(key);
    const entry = held && (!stored || held.timestamp > stored.timestamp) ? held : stored;
    return entry && (homeRefreshes.get(key) ?? 0) < refreshesOf(entryCalendars(entry))
      ? { ...entry, expired: true }
      : entry;
  }

  const held = pageStore.get(key);
  if (!held) return null;

  const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;
  if (
    held.writeGeneration !== currentWriteGeneration() ||
    Date.now() - held.entry.timestamp >= maxStaleMs
  ) {
    pageStore.delete(key);
    return null;
  }

  // Most recently used last, so the oldest is the first to go.
  pageStore.delete(key);
  pageStore.set(key, held);
  return held.reading === readingOf(entryCalendars(held.entry))
    ? held.entry
    : { ...held.entry, expired: true };
}

/**
 * Write a cache entry to either store.
 *
 * @param store Where the entry lives
 * @param key Cache key
 * @param entry Entry to store
 * @param writeGeneration The write generation its request started at
 * @param reading `readingOf` its calendars as its request started
 * @param joined Whether it is made of other entries (`joinHeldDays`)
 */
function writeStoredEntry(
  store: CacheStore,
  key: string,
  entry: Types.CacheEntry,
  writeGeneration: number,
  reading: number,
  joined = false,
): void {
  if (store === 'persistent') {
    homeReadings.set(key, reading);
    if (writeCacheEntry(key, entry)) heldEntries.delete(key);
    else holdEntry(key, entry, writeGeneration);
    return;
  }

  pageStore.delete(key);
  pageStore.set(key, { entry, writeGeneration, joined, reading });
  while (pageStore.size > PAGE_STORE_LIMIT) {
    // One made of others first, since it can be made of them again.
    const [oldest] = pageStore.keys();
    const made = [...pageStore].find(([other, { joined }]) => joined && other !== key);
    pageStore.delete(made ? made[0] : oldest);
  }
}

/** A load, as its events are asked for and kept. */
export interface StoredLoad {
  readonly config: Types.Config;
  readonly instanceId: string;
}

/**
 * The entries in memory, and the one a card opens with, that hold days for the same calendars, whole and
 * as current as an answer is trusted to be, first days first.
 */
function wholeEntries(
  hass: Types.Hass,
  config: Types.Config,
  home: StoredLoad,
): Array<{ entry: Types.CacheEntry; start: number; end: number }> {
  const ids = calendarEntityIds(config.entities);
  const now = Date.now();
  const { cacheKey } = resolveRequest(hass, home.config, home.instanceId, 'persistent');
  const read = readingOf(calendarEntityIds(home.config.entities));
  const opens = (homeReadings.get(cacheKey) ?? 0) === read;
  const entries = [...pageStore.keys()].map((key) => readStoredEntry('page', key));
  return [opens ? readStoredEntry('persistent', cacheKey) : null, ...entries]
    .flatMap((entry) => {
      const whole =
        entry?.window &&
        !(entry.failedEntities?.length ?? 0) &&
        !isEntryDue(entry, config, undefined, now) &&
        ids.every((id) => lastSuccessOf(entry, id) !== undefined);
      if (!whole) return [];
      return {
        entry,
        start: Zone.parse(entry.window!.start).getTime(),
        end: Zone.parse(entry.window!.end).getTime(),
      };
    })
    .sort((one, other) => one.start - other.start);
}

/**
 * Which of a load's days no other load holds.
 *
 * @param hass Home Assistant instance
 * @param config The load's configuration
 * @param home The load the card opens with
 * @param coming Loads on their way, whose days count as held
 * @returns The first of them and how many there are up to the last, or null where every day is held
 */
export function missingDays(
  hass: Types.Hass,
  config: Types.Config,
  home: StoredLoad,
  coming: ReadonlyArray<{ start: number; end: number }> = [],
): { first: Date; days: number } | null {
  const { window } = resolveRequest(hass, config, '', 'page');
  const end = window.end.getTime();
  let held = window.start.getTime();
  let first: number | null = null;
  let last = held;
  const others = [...wholeEntries(hass, config, home), ...coming, { start: end, end }];
  for (const each of others.sort((one, other) => one.start - other.start)) {
    if (each.start > held && held < end) {
      first ??= held;
      last = Math.min(each.start, end);
    }
    held = Math.max(held, each.end);
  }
  if (first === null) return null;
  const from = new Date(first);
  return { first: from, days: FormatUtils.getCalendarDayDiff(from, new Date(last)) };
}

/**
 * Makes a load of the days other loads hold, as an answer to its own request would be kept. Only of
 * loads that say the same of every event two of them should hold: where one was renamed, moved or
 * deleted between them, or anything else differs, nobody can tell which other events did too.
 *
 * @param hass Home Assistant instance
 * @param load The load
 * @param home The load the card opens with
 * @returns Whether every day of it was held, by loads that agree
 */
export function joinHeldDays(hass: Types.Hass, load: StoredLoad, home: StoredLoad): boolean {
  if (missingDays(hass, load.config, home)) return false;
  const { window, cacheKey } = resolveRequest(hass, load.config, load.instanceId, 'page');
  // The latest first, and of the older ones only those with days it lacks.
  let lacking = [{ start: window.start.getTime(), end: window.end.getTime() }];
  const whole = wholeEntries(hass, load.config, home);
  const parts = [...whole]
    .sort((one, other) => other.entry.timestamp - one.entry.timestamp)
    .filter(({ start, end }) => {
      if (!lacking.some((gap) => start < gap.end && end > gap.start)) return false;
      lacking = lacking
        .flatMap((gap) => [
          { start: gap.start, end: Math.min(gap.end, start) },
          { start: Math.max(gap.start, end), end: gap.end },
        ])
        .filter((gap) => gap.start < gap.end);
      return true;
    });
  const ids = calendarEntityIds(load.config.entities);
  const shared = (one: (typeof parts)[number], other: (typeof parts)[number]) =>
    ids.map((id) =>
      LiveCalendars.fingerprintEvents(
        one.entry.events.filter(
          (event) => event._entityId === id && fallsIn(event, one) && fallsIn(event, other),
        ),
      ),
    );
  const agree = parts.every((one, at) =>
    parts.slice(at + 1).every((other) => {
      const said = shared(other, one);
      return shared(one, other).every((events, index) => events === said[index]);
    }),
  );
  const from = { start: window.start.getTime(), end: window.end.getTime() };
  if (!agree || doubted(parts, whole, from)) return false;

  const lastSuccess: Record<string, number> = {};
  for (const id of ids) {
    lastSuccess[id] = Math.min(...parts.map(({ entry }) => lastSuccessOf(entry, id)!));
  }
  writeStoredEntry(
    'page',
    cacheKey,
    {
      // Each from the first load that has it, twice where that answer has it twice.
      events: parts.flatMap((part, at) =>
        part.entry.events.filter(
          (event) =>
            ids.includes(event._entityId!) &&
            fallsIn(event, from) &&
            fallsIn(event, part) &&
            !parts.slice(0, at).some((earlier) => fallsIn(event, earlier)),
        ),
      ),
      timestamp: Math.min(...parts.map(({ entry }) => entry.timestamp)),
      window: isoWindow(window),
      lastSuccess,
    },
    currentWriteGeneration(),
    readingOf(ids),
    true,
  );
  return true;
}

/** The occurrence an event is, in whichever calendar, by what Home Assistant tells it by. */
const occurrenceOf = ({ uid, recurrence_id: id, rrule }: Types.CalendarEventData): string | null =>
  uid && (id || !rrule) ? JSON.stringify([uid, id ?? '']) : null;

/**
 * Whether a page made of loads would show an occurrence as an older one of them has it where a newer one
 * has it otherwise, as where it was moved from the days of one to those of another. The newer one's own is
 * right as it stands, so a page asked for once, the newest load by then, is not doubted for it again.
 *
 * A uid alone that a load holds twice is a series', whose occurrences the calendar doesn't tell apart, and
 * says nothing. One that repeats less often looks like a moved event, and has a page asked for once for it.
 *
 * What no identity gives away stays unseen until its load is due: an event without a uid moved
 * that way, or one deleted that a single load holds.
 *
 * @param parts The loads the page would be made of, the newest first
 * @param held Every load held, which may show that a uid is a series'
 * @param window The page's days
 */
function doubted(
  parts: ReadonlyArray<{ entry: Types.CacheEntry }>,
  held: ReadonlyArray<{ entry: Types.CacheEntry }>,
  window: { start: number; end: number },
): boolean {
  if (parts.length < 2) return false;
  const series = new Set<string>();
  for (const { entry } of held) {
    const seen = new Set<string>();
    for (const event of entry.events) {
      const key = event.recurrence_id ? null : occurrenceOf(event);
      if (key !== null && seen.has(key)) series.add(key);
      if (key !== null) seen.add(key);
    }
  }
  const told = new Map<string, Set<string>>();
  return parts.some(({ entry }) => {
    const own: Array<readonly [string, string]> = [];
    for (const event of entry.events) {
      const key = occurrenceOf(event);
      if (key === null || series.has(key)) continue;
      const said = LiveCalendars.fingerprintEvents([event]);
      if (told.get(key)?.has(said) === false && fallsIn(event, window)) return true;
      own.push([key, said]);
    }
    for (const [key, said] of own) told.set(key, (told.get(key) ?? new Set()).add(said));
    return false;
  });
}

/**
 * Whether some of an event is in a window, as Home Assistant is asked for it.
 *
 * @param event The event
 * @param window The window, in epoch milliseconds
 * @returns Whether it is
 */
export function fallsIn(
  { start, end }: Types.CalendarEventData,
  window: { start: number; end: number },
): boolean {
  const at = (edge: { dateTime?: string; date?: string }) =>
    edge.dateTime ? Zone.parse(edge.dateTime) : FormatUtils.parseAllDayDate(edge.date ?? '');
  const from = at(start).getTime();
  const until = Math.max(at(end).getTime(), from + 1);
  return from < window.end && until > window.start;
}

/**
 * One raw request that has started but not yet settled.
 *
 * It resolves to the cache entry it built rather than to a finished result, because what
 * a result says about the next attempt depends on the config of each card that joined
 * the request, not only on the one that started it.
 */
interface InFlightRequest {
  promise: Promise<Types.CacheEntry>;
  /** The write generation when the request started: it carries every write up to that one. */
  writeGeneration: number;
  /** Where its answer is stored. */
  store: CacheStore;
  /** The calendars it asks for. */
  calendars: ReadonlyArray<string>;
  /**
   * The calendars it asks Home Assistant for: all of them, less those a `live` load keeps as they
   * are because they are not yet due (`notYetDue`). Those it waits for, until each has answered.
   */
  asked: ReadonlyArray<string>;
  /**
   * Set by a write that may have touched one of its calendars after it started, so its answer
   * is stored already due; see `expireStoredCalendars`.
   */
  expired: boolean;
  /**
   * Each calendar's answer as it arrives, before the request settles: its raw events, or null
   * for a calendar that failed. Kept so a caller joining late sees what came before it.
   */
  settled: Map<string, Types.CalendarEventData[] | null>;
  /** When each that answered did. */
  answeredAt: Map<string, number>;
  /** Callers to tell each time a calendar answers (`fetchEventData`'s `onPartial`). */
  watchers: Set<() => void>;
  /** The load that started it. */
  load: EventLoad;
  /** `LiveCalendars.changeCount()` when it started: it may hold events from before any later. */
  liveChanges: number;
  /** `readingOf` its calendars when it started. */
  reading: number;
  /** `refreshesOf` them. */
  refreshed: number;
}

/**
 * Where the page keeps its write generation: a counter of the calendar writes made through
 * Home Assistant's dialogs, which `reload` compares requests against.
 *
 * On `globalThis` rather than in this module, because a development build and an installed
 * release on one dashboard each carry their own copy of this module while hearing each
 * other's announcements (see `CALENDARS_CHANGED_EVENT`). Two counters would make one copy's
 * generation meaningless against the other copy's requests, and a card could join a request
 * started before the write it is refreshing for. A registered symbol is the same in both.
 */
const WRITE_GENERATION_KEY = Symbol.for('calendar-card-pro.write-generation');

/**
 * The page's current write generation.
 *
 * @returns Writes recorded so far, 0 before the first
 */
export function currentWriteGeneration(): number {
  return (globalThis as unknown as Record<symbol, number | undefined>)[WRITE_GENERATION_KEY] ?? 0;
}

/**
 * Record that a dialog wrote to a calendar, and return the write's generation.
 *
 * Called once per write, by the card whose dialog saved it, which hands the number to every
 * card it tells. A `reload` naming it then joins a request started since the write, and only
 * such a request: the first card to ask for a signature starts one, every other card asking
 * for that signature joins it, and a later write supersedes it by advancing the generation.
 *
 * @returns The new generation
 */
export function advanceWriteGeneration(): number {
  const generation = currentWriteGeneration() + 1;
  (globalThis as unknown as Record<symbol, number>)[WRITE_GENERATION_KEY] = generation;
  return generation;
}

/**
 * Raw fetches that have been started but not yet settled, keyed by request signature:
 * the cache key plus the resolved window.
 *
 * Several paths can start a load at once — a card appearing, a second card sharing its
 * calendars, the editor's two live previews, which share a cache key by design — and
 * none of them can see the others' requests until one has written the cache. Without
 * this map each paid its own round-trip.
 *
 * The window is part of the key because the cache key is not: `today` resolves to a new
 * date at midnight while the key stays the same, and a request for the new day must not
 * join one still carrying yesterday's.
 *
 * Only the raw payload is shared. Each caller still processes it against its own live
 * config, so joining a request never leaks another caller's display options.
 */
const inFlightRawFetches = new Map<string, InFlightRequest>();

/**
 * Sequence number of the newest request started for each cache key.
 *
 * Two requests for one key can overlap once a `reload` refuses to join an older one, and
 * whichever settles last would otherwise win the cache. Only the newest may write it.
 */
const latestRequestSeq = new Map<string, number>();
let requestSeq = 0;

/** Everything that identifies one request for the current config. */
interface ResolvedRequest {
  cacheKey: string;
  firstDayOfWeek: number;
  window: { start: Date; end: Date };
  signature: string;
  store: CacheStore;
}

/** A window as an entry records it. */
const isoWindow = ({ start, end }: { start: Date; end: Date }): { start: string; end: string } => ({
  start: start.toISOString(),
  end: end.toISOString(),
});

/**
 * Resolve the cache key, first weekday and window a config asks for right now.
 *
 * The store is part of the signature: a paged window and a card configured to open on that
 * same window share a cache key, but one is kept in memory and the other on disk, and a
 * request started for one must not decide what the other keeps.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param instanceId Component instance ID for caching
 * @param store Where the window's cache entry lives
 * @returns The request identity
 */
function resolveRequest(
  hass: Types.Hass,
  config: Types.Config,
  instanceId: string,
  store: CacheStore = 'persistent',
): ResolvedRequest {
  // Resolved before the key is built, not after. `first_day_of_week: 'system'` is a
  // single config string that resolves to a different weekday per user profile, so
  // keying on the raw value gave a Sunday-start and a Monday-start week one shared
  // cache entry whenever `start_date` was week-relative.
  const firstDayOfWeek = FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass.locale);

  // Named by the load's identity, which for home's load where month is reachable is the window
  // as configured rather than the concrete window asked for below (`loadIdentity`).
  const identity = ViewConfig.loadIdentity(config);
  const cacheKey = getBaseCacheKey(
    instanceId,
    config.entities,
    identity.days,
    identity.startDate,
    firstDayOfWeek,
    identity.variant,
  );

  const window = getTimeWindow(config.days_to_show, config.start_date, firstDayOfWeek);

  return {
    cacheKey,
    firstDayOfWeek,
    window,
    signature: `${store}|${cacheKey}|${window.start.toISOString()}|${window.end.toISOString()}`,
    store,
  };
}

/**
 * Read the cached events for a config, processed and ready to draw, without touching the
 * network.
 *
 * Synchronous on purpose: a card that has data on disk can draw it on its very first
 * render instead of flashing its loading state for one frame.
 *
 * Returns data up to `MAX_STALE_HOURS` old. Whether it is current enough to stop there is
 * a separate question, answered by `due`.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param instanceId Component instance ID for caching
 * @param store Where the window's cache entry lives
 * @returns The snapshot, or null when nothing paintable is cached
 */
export function readEventSnapshot(
  hass: Types.Hass,
  config: Types.Config,
  instanceId: string,
  store: CacheStore = 'persistent',
): Types.EventSnapshot | null {
  if (store === 'persistent') sweepStoredEvents();
  const request = resolveRequest(hass, config, instanceId, store);
  const entry = readStoredEntry(store, request.cacheKey);
  if (!entry) return null;

  const now = Date.now();

  return {
    ...resultFromEntry(entry, paintableEvents(entry, now), config, request.firstDayOfWeek),
    due: isEntryDue(entry, config, request.window, now),
    outdated: entry.expired === true,
    inFlight: inFlightRawFetches.has(request.signature),
  };
}

/**
 * Fetch calendar event data with caching support
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param instanceId Component instance ID for caching
 * @param load How to use the cache and requests already in flight
 * @param failureCountHint Consecutive failures the caller has seen for this query, used
 *   when no cache entry records them (nothing stored or held in memory)
 * @param afterWrite For a `reload`, the generation of the write it refreshes for; see
 *   `advanceWriteGeneration`. Ignored by every other load
 * @param store Where the window's cache entry lives
 * @param onPartial Told, while the request is still out, each time another calendar has
 *   answered: the events of every calendar that has, processed for this caller. Never told
 *   about a request that ends at the cache, nor before some calendar has answered with events;
 *   whether those events put anything on screen is the caller's to judge
 * @param onPending Told the calendars the request is still waiting for: once as the caller
 *   starts or joins it, and again each time one answers or fails. Never told about a request
 *   that ends at the cache
 * @returns Promise resolving to calendar event data array
 */
export async function fetchEventData(
  hass: Types.Hass,
  config: Types.Config,
  instanceId: string,
  load: EventLoad = 'cache',
  failureCountHint = 0,
  afterWrite?: number,
  store: CacheStore = 'persistent',
  onPartial?: (partial: Types.EventFetchResult) => void,
  onPending?: (pending: ReadonlyArray<string>) => void,
): Promise<Types.EventFetchResult> {
  if (store === 'persistent') sweepStoredEvents();
  const request = resolveRequest(hass, config, instanceId, store);

  if (load === 'cache') {
    const entry = readStoredEntry(store, request.cacheKey);
    const now = Date.now();
    if (entry && !isEntryDue(entry, config, request.window, now)) {
      Logger.info(`Using ${entry.events.length} events from cache`);
      return resultFromEntry(entry, paintableEvents(entry, now), config, request.firstDayOfWeek);
    }
  }

  let rawFetch = inFlightRawFetches.get(request.signature);
  if (rawFetch && !isJoinable(rawFetch, load, afterWrite)) rawFetch = undefined;
  if (rawFetch) {
    Logger.info('Joining an in-flight request for the same calendars and window');
  } else {
    rawFetch = startRawFetch(hass, config, request, failureCountHint, load);
  }

  const inFlight = rawFetch;
  const watcher = onPartial
    ? () => {
        const raw = [...inFlight.settled.values()].flatMap((events) => events ?? []);
        if (raw.length === 0) return;
        const now = Date.now();
        onPartial({
          raw,
          events: processRawEvents(raw, config, request.firstDayOfWeek),
          failedEntities: [],
          lastSuccess: Object.fromEntries(inFlight.answeredAt),
          fetchedAt: now,
          loadedAt: now,
          nextAttemptAt: now + getCacheDuration(config),
          window: isoWindow(request.window),
        });
      }
    : undefined;
  if (watcher) {
    inFlight.watchers.add(watcher);
    if (inFlight.settled.size > 0) watcher();
  }
  const pending = onPending
    ? () => onPending(inFlight.asked.filter((entityId) => !inFlight.settled.has(entityId)))
    : undefined;
  if (pending) {
    inFlight.watchers.add(pending);
    pending();
  }

  try {
    const entry = await inFlight.promise;
    return {
      ...resultFromEntry(entry, entry.events, config, request.firstDayOfWeek),
      writeGeneration: inFlight.writeGeneration,
      answeredCalendars: [...inFlight.settled]
        .filter(([, events]) => events !== null)
        .map(([id]) => id),
    };
  } finally {
    if (watcher) inFlight.watchers.delete(watcher);
    if (pending) inFlight.watchers.delete(pending);
  }
}

/**
 * Whether a load may join a request already in flight rather than start its own.
 *
 * Nor, for a `live` load, one started before the latest pushed change.
 *
 * Never one from before a refresh, nor one a write may have overtaken, whatever the load: a persistent request a write
 * expired (`expireStoredCalendars`), or a paged one started before the latest write, whose
 * entry the page store would drop on read anyway. Joining either would hand the caller the
 * answer from before the write, as fresh. A `reload` joins only a request started since the
 * write it refreshes for, and none when it names no write.
 *
 * @param request - The request in flight
 * @param load - The load asking
 * @param afterWrite - For a `reload`, the generation of the write it refreshes for
 * @returns True when the load may share the request
 */
function isJoinable(request: InFlightRequest, load: EventLoad, afterWrite?: number): boolean {
  if (request.expired || request.refreshed < refreshesOf(request.calendars)) return false;
  if (request.store === 'page' && request.writeGeneration !== currentWriteGeneration()) {
    return false;
  }
  if (load === 'reload') return afterWrite !== undefined && request.writeGeneration >= afterWrite;
  // A load for a pushed change must not take an answer that may have read the events before it.
  if (load === 'live') return request.liveChanges >= LiveCalendars.changeCount();
  return true;
}

/**
 * Turn a cache entry into a result for one caller.
 *
 * Everything that depends on the caller's config is worked out here, per caller: two cards
 * sharing a request can still have different refresh intervals, and each must keep its own.
 *
 * @param entry Cache entry, freshly written or read back
 * @param rawEvents The entry's events that may be drawn
 * @param config The caller's configuration
 * @param firstDayOfWeek Resolved first day of the week
 * @returns The caller's result
 */
function resultFromEntry(
  entry: Types.CacheEntry,
  rawEvents: Types.CalendarEventData[],
  config: Types.Config,
  firstDayOfWeek: number,
): Types.EventFetchResult {
  return {
    raw: rawEvents,
    events: processRawEvents(rawEvents, config, firstDayOfWeek),
    failedEntities: [...(entry.failedEntities ?? [])],
    // By the cache's own record, so a failing calendar whose last answer held no events is
    // named, though `rawEvents` holds nothing of it.
    lastSuccess: Object.fromEntries(
      calendarEntityIds(config.entities).flatMap((entityId) => {
        const loadedAt = lastSuccessOf(entry, entityId);
        return loadedAt === undefined ? [] : [[entityId, loadedAt]];
      }),
    ),
    fetchedAt: entry.timestamp,
    loadedAt: oldestLoad(entry, rawEvents),
    nextAttemptAt: nextAttemptAt(entry, config),
    window: entry.window,
  };
}

/**
 * A result with raw events of calendars it knows nothing of added, processed together with
 * its own as the events the cache carries forward for a failing calendar are
 * (`fetchRawEvents`). Processing orders events by calendar as the configuration lists them,
 * which is the order events starting at the same moment are drawn in, so the added events
 * fall where they would had the calendar answered. For the events a card drew of a failing
 * calendar the cache could not carry. Each added calendar is recorded in `lastSuccess` with when
 * its events loaded, so a calendar added again on a later failure is bounded by its own load.
 *
 * @param hass Home Assistant instance
 * @param config The configuration the result was loaded for
 * @param result The result to add to
 * @param added Raw events of calendars the result does not speak for (`lastSuccess`)
 * @param addedLoadedAt When each calendar of the added events last loaded successfully
 * @returns The result with the added events and their calendars' load times, its `loadedAt`
 *   the oldest of all
 */
export function withAddedEvents(
  hass: Types.Hass,
  config: Types.Config,
  result: Types.EventFetchResult,
  added: readonly Types.CalendarEventData[],
  addedLoadedAt: Readonly<Record<string, number>>,
): Types.EventFetchResult {
  const raw = [...(result.raw ?? []), ...added];
  const firstDayOfWeek = FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass.locale);
  const lastSuccess = { ...result.lastSuccess };
  let loadedAt = result.loadedAt ?? result.fetchedAt ?? Date.now();
  for (const event of added) {
    const addedAt = event._entityId ? addedLoadedAt[event._entityId] : undefined;
    if (!event._entityId || addedAt === undefined) continue;
    lastSuccess[event._entityId] = addedAt;
    loadedAt = Math.min(loadedAt, addedAt);
  }
  return {
    ...result,
    raw,
    events: processRawEvents(raw, config, firstDayOfWeek),
    lastSuccess,
    loadedAt,
  };
}

/**
 * When the longest-unrefreshed calendar among some events last loaded successfully.
 *
 * Kept events of a failing calendar are as old as that calendar's last success, not as
 * the attempt that carried them forward, and the 24-hour bound is measured from there.
 *
 * @param entry Cache entry the events come from
 * @param rawEvents Events to date
 * @returns Epoch milliseconds
 */
function oldestLoad(entry: Types.CacheEntry, rawEvents: Types.CalendarEventData[]): number {
  let oldest = entry.timestamp;
  for (const entityId of new Set(rawEvents.map((event) => event._entityId))) {
    if (!entityId) continue;
    const loadedAt = lastSuccessOf(entry, entityId);
    if (loadedAt !== undefined && loadedAt < oldest) oldest = loadedAt;
  }
  return oldest;
}

/**
 * Register and start one raw request.
 *
 * The map entry is the request's own object, so `finally` removes it only while it is
 * still the registered one: a `reload` that replaced it must not be unregistered by the
 * request it replaced settling first.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param request Resolved request identity
 * @param failureCountHint Consecutive failures the caller has seen for this query
 * @param load The load that starts it
 * @returns The registered request
 */
function startRawFetch(
  hass: Types.Hass,
  config: Types.Config,
  request: ResolvedRequest,
  failureCountHint: number,
  load: EventLoad,
): InFlightRequest {
  const seq = ++requestSeq;
  const sequenceKey = `${request.store}|${request.cacheKey}`;
  latestRequestSeq.set(sequenceKey, seq);

  const inFlight = {
    writeGeneration: currentWriteGeneration(),
    store: request.store,
    calendars: calendarEntityIds(config.entities) as ReadonlyArray<string>,
    asked: calendarEntityIds(config.entities) as ReadonlyArray<string>,
    expired: false,
    settled: new Map(),
    answeredAt: new Map(),
    watchers: new Set(),
    load,
    liveChanges: LiveCalendars.changeCount(),
    reading: readingOf(calendarEntityIds(config.entities)),
    refreshed: refreshesOf(calendarEntityIds(config.entities)),
  } as unknown as InFlightRequest;
  inFlight.promise = fetchRawEvents(hass, config, request, seq, failureCountHint, inFlight).finally(
    () => {
      if (inFlightRawFetches.get(request.signature) === inFlight) {
        inFlightRawFetches.delete(request.signature);
      }
      if (latestRequestSeq.get(sequenceKey) === seq) latestRequestSeq.delete(sequenceKey);
    },
  );
  inFlightRawFetches.set(request.signature, inFlight);

  return inFlight;
}

/**
 * Perform one API round-trip and cache its raw payload.
 *
 * Returns the events exactly as the API supplied them, plus the kept events of any
 * calendar that failed; callers apply their own config.
 *
 * Success is judged per calendar, never by event count: a calendar that answered with no
 * events succeeded, and one that failed beside it makes this a partial failure even though
 * nothing at all came back.
 *
 * Any failure is written to the cache, a total one included. Leaving the previous entry in
 * place would let every other card sharing the key read it as healthy and stay silent.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param request Resolved request identity
 * @param seq This request's sequence number
 * @param failureCountHint Consecutive failures the caller has seen for this query, used only
 *   when no cache entry records them
 * @param inFlight The registered request: the write generation it started at, and whether a
 *   write since has expired its answer
 * @returns Promise resolving to the cache entry built from the response
 */
async function fetchRawEvents(
  hass: Types.Hass,
  config: Types.Config,
  request: ResolvedRequest,
  seq: number,
  failureCountHint: number,
  inFlight: InFlightRequest,
): Promise<Types.CacheEntry> {
  Logger.info('Fetching events from API');
  const entityIds = calendarEntityIds(config.entities);
  const carried =
    inFlight.load === 'live'
      ? notYetDue(hass, config, request, entityIds, Date.now())
      : new Set<string>();
  inFlight.asked = entityIds.filter((id) => !carried.has(id));
  const entities = config.entities
    .map((e) => (typeof e === 'string' ? { entity: e, color: 'var(--primary-text-color)' } : e))
    .filter((e) => !carried.has(e.entity));

  const { events: fetchedEvents, failedEntities } = await fetchEvents(
    hass,
    entities,
    request.window,
    (entityId, events) => {
      inFlight.settled.set(entityId, events);
      if (events) inFlight.answeredAt.set(entityId, Date.now());
      for (const watcher of [...inFlight.watchers]) watcher();
    },
    inFlight.load !== 'reload',
  );

  const now = Date.now();
  const previous = readStoredEntry(request.store, request.cacheKey);
  const failed = new Set(failedEntities);
  // Calendars kept as they were, without being asked: still failing counts, as no attempt.
  const stillFailing = new Set([...carried].filter((id) => previous?.failedEntities?.includes(id)));
  const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;

  const lastSuccess: Record<string, number> = {};
  const events = [...fetchedEvents];

  for (const entityId of entityIds) {
    if (carried.has(entityId)) {
      const lastLoaded = previous ? lastSuccessOf(previous, entityId) : undefined;
      if (lastLoaded === undefined || now - lastLoaded >= maxStaleMs) continue;
      lastSuccess[entityId] = lastLoaded;
      events.push(...previous!.events.filter((event) => event._entityId === entityId));
      continue;
    }
    if (!failed.has(entityId)) {
      // Its own answer's moment, which the calendars still awaited then make no later: where two loads hold
      // a day, the one that heard from it last counts.
      lastSuccess[entityId] = inFlight.answeredAt.get(entityId) ?? now;
      continue;
    }

    const lastLoaded = previous ? lastSuccessOf(previous, entityId) : undefined;
    if (lastLoaded === undefined || now - lastLoaded >= maxStaleMs) continue;

    lastSuccess[entityId] = lastLoaded;
    events.push(...previous!.events.filter((event) => event._entityId === entityId));
  }

  const entry: Types.CacheEntry = {
    events,
    timestamp: now,
    window: isoWindow(request.window),
    lastSuccess,
  };

  if (failed.size === 0 && stillFailing.size > 0) {
    // Nothing failed that was asked: the failing calendars wait for their own deadline.
    entry.failedEntities = entityIds.filter((id) => stillFailing.has(id));
    entry.failureCount = previous?.failureCount ?? 1;
    entry.retryAt = previous?.retryAt;
  } else if (failed.size > 0) {
    for (const id of stillFailing) failed.add(id);
    // The entry is the shared record. The caller's own count is only a stand-in for when
    // there is no entry at all, stored or held, and must never outvote one: a card
    // that saw an outage, then only ever drew another card's healthy entry, still carries
    // the old count, and letting it win would start the next outage at a 30-minute wait.
    const previousCount = previous
      ? previous.failedEntities?.length
        ? (previous.failureCount ?? 1)
        : 0
      : failureCountHint;
    const failureCount = previousCount + 1;
    entry.failedEntities = entityIds.filter((id) => failed.has(id));
    entry.failureCount = failureCount;
    entry.retryAt = now + retryDelayMs(failureCount, config);

    const kept = events.length - fetchedEvents.length;
    Logger.warn(
      `${failed.size} of ${entityIds.length} calendar(s) failed to load (attempt ${failureCount}); ` +
        `keeping ${kept} previously loaded event(s), retrying in ${Math.round((entry.retryAt - now) / 1000)}s`,
    );
  } else if (events.length === 0) {
    entry.ttlMs = Constants.CACHE.EMPTY_RESULTS_CACHE_DURATION_SECONDS * 1000;
    Logger.info(
      `No events returned; caching empty result briefly (${Constants.CACHE.EMPTY_RESULTS_CACHE_DURATION_SECONDS}s)`,
    );
  }

  // Started before a write that may have touched one of its calendars, so it may carry the
  // answer from before it, and nothing else may refresh this window: see
  // `expireStoredCalendars`.
  if (inFlight.expired) entry.expired = true;

  if (latestRequestSeq.get(`${request.store}|${request.cacheKey}`) === seq) {
    if (request.store === 'persistent') homeRefreshes.set(request.cacheKey, inFlight.refreshed);
    writeStoredEntry(
      request.store,
      request.cacheKey,
      entry,
      inFlight.writeGeneration,
      inFlight.reading,
    );
  } else {
    Logger.info('A newer request for the same calendars has started; not caching this response');
  }

  return entry;
}

/**
 * The calendars a `live` load keeps as they are: those a live subscription does not answer that
 * are not due by their own clock, a failing one before its retry, any other within the refresh
 * interval of its last answer. None where the entry was loaded for another window, as the day
 * before is after midnight: its events are not the window's.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param request Resolved request identity
 * @param entityIds The request's calendars
 * @param now Current time in epoch milliseconds
 * @returns Their entity ids
 */
function notYetDue(
  hass: Types.Hass,
  config: Types.Config,
  request: ResolvedRequest,
  entityIds: readonly string[],
  now: number,
): Set<string> {
  const kept = new Set<string>();
  const previous = readStoredEntry(request.store, request.cacheKey);
  if (!previous || previous.expired || !loadedFor(previous, request.window)) return kept;
  for (const entityId of entityIds) {
    const live = LiveCalendars.peek(hass, entityId, request.window);
    if (live?.state === 'live' && !live.reconnecting) continue;
    if (now < calendarAttemptAt(previous, entityId, getCacheDuration(config))) kept.add(entityId);
  }
  return kept;
}

/**
 * The window and calendars a configuration asks for now, for the subscriptions that follow
 * them (`LiveCalendars`).
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @returns The request's window and its calendars, each once
 */
export function liveScope(
  hass: Types.Hass,
  config: Types.Config,
): { window: { start: Date; end: Date }; entityIds: string[] } {
  return {
    window: resolveRequest(hass, config, '').window,
    entityIds: calendarEntityIds(config.entities),
  };
}

/**
 * The calendars whose live subscription holds other events than a card drew, or that the card
 * drew as failed while their subscription answers: the card loads again, and the load takes them
 * from the subscription.
 *
 * Judged against what the card drew, not the cache entry: another card can write the entry with
 * a subscription's events while this card commits a load that read them before they changed, and
 * the entry can be gone, after 24 hours, a write, or from a full store. A refresh on another card
 * sharing the calendars closes their subscriptions (`LiveCalendars.invalidate`), and the first
 * push of the new ones shows this card any difference.
 *
 * A subscription waiting for its push after a reconnect is skipped: its events may be older than
 * those drawn.
 *
 * @param hass Home Assistant instance
 * @param config Calendar card configuration
 * @param drawn The events the card drew, as loaded (`EventFetchResult.raw`)
 * @param failed The calendars the card drew as failed
 * @returns Each such calendar with the page-wide number of its subscription's last change
 */
export function liveDrift(
  hass: Types.Hass,
  config: Types.Config,
  drawn: readonly Types.CalendarEventData[],
  failed: readonly string[],
): string[] {
  const { window } = resolveRequest(hass, config, '');
  const drift: string[] = [];
  for (const entityId of calendarEntityIds(config.entities)) {
    const live = LiveCalendars.peek(hass, entityId, window);
    if (live?.state !== 'live' || live.reconnecting) continue;
    const held = drawn.filter((event) => event._entityId === entityId);
    if (failed.includes(entityId) || LiveCalendars.fingerprintEvents(held) !== live.fingerprint) {
      drift.push(`${entityId}@${live.version}`);
    }
  }
  return drift;
}

/** Entities listed that are no calendars, each said once a page (`calendarEntityIds`). */
const notCalendars = new Set<string>();

/**
 * Configured calendar ids, each once, in the order they first appear: the calendars a load asks
 * for and subscribes to, and so the ones anything waiting on a load's answers must wait for, as
 * search does (`search-session.ts`).
 *
 * Calendars only: an entity of another domain listed among them, such as a to-do list, is
 * refused by Home Assistant's calendar API and by a live subscription alike, and was retried as a
 * failing calendar for as long as the card was open. It is left out of every load and
 * subscription, and said once in the console.
 *
 * @param entities Configured calendars
 * @returns Unique entity ids
 */
export function calendarEntityIds(entities: Array<string | Types.EntityConfig>): string[] {
  const ids = [...new Set(entities.map((e) => (typeof e === 'string' ? e : e.entity)))];
  return ids.filter((id) => {
    if (typeof id !== 'string' || id.startsWith('calendar.')) return true;
    if (!notCalendars.has(id)) {
      notCalendars.add(id);
      Logger.error(`${id} is not a calendar entity, so the card skips it`);
    }
    return false;
  });
}

/**
 * When a calendar last loaded successfully, according to a cache entry.
 *
 * @param entry Cache entry
 * @param entityId Calendar entity id
 * @returns Epoch milliseconds, or undefined when the entry never held it
 */
function lastSuccessOf(entry: Types.CacheEntry, entityId: string): number | undefined {
  const recorded = entry.lastSuccess?.[entityId];
  if (typeof recorded === 'number') return recorded;
  if (entry.lastSuccess) return undefined;
  // Written without per-calendar bookkeeping: everything in it loaded at `timestamp`.
  return entry.failedEntities?.includes(entityId) ? undefined : entry.timestamp;
}

/**
 * Delay before the next attempt after `failureCount` consecutive failed attempts.
 *
 * @param failureCount Consecutive failed attempts, 1 for the first
 * @param config Card configuration, for the refresh interval that caps the delay
 * @returns Delay in milliseconds
 */
function retryDelayMs(failureCount: number, config: Types.Config): number {
  const initial = Constants.CACHE.RETRY_INITIAL_SECONDS * 1000;
  const exponent = Math.min(Math.max(failureCount - 1, 0), 20);
  return Math.min(initial * 2 ** exponent, getCacheDuration(config));
}

/**
 * When the card should next ask Home Assistant for the payload in an entry.
 *
 * A healthy calendar is due one refresh interval after it last answered. Its own shorter TTL
 * (an empty result) is deliberately ignored here: that TTL decides whether a card that
 * appears refetches, but polling an empty calendar every 15 seconds would cost far more
 * than it could ever catch.
 *
 * @param entry Cache entry
 * @param config Card configuration
 * @returns Epoch milliseconds
 */
function nextAttemptAt(entry: Types.CacheEntry, config: Types.Config | undefined): number {
  const interval = getCacheDuration(config);
  let deadline = entry.timestamp + interval;
  for (const entityId of entry.failedEntities ?? []) {
    deadline = Math.min(deadline, calendarAttemptAt(entry, entityId, interval));
  }
  for (const entityId of Object.keys(entry.lastSuccess ?? {})) {
    deadline = Math.min(deadline, calendarAttemptAt(entry, entityId, interval));
  }
  return deadline;
}

/** When this calendar, whether healthy or in backoff, is next due. */
function calendarAttemptAt(entry: Types.CacheEntry, entityId: string, interval: number): number {
  if (entry.failedEntities?.includes(entityId)) {
    // The shared retry deadline, capped by this caller's own refresh interval.
    return typeof entry.retryAt === 'number'
      ? Math.min(entry.retryAt, entry.timestamp + interval)
      : entry.timestamp;
  }
  return (lastSuccessOf(entry, entityId) ?? -Infinity) + interval;
}

/**
 * Whether a cache entry was loaded for a window: the window it records is this one.
 *
 * @param entry Cache entry
 * @param window The window asked for
 * @returns False where it records another window, or none
 */
function loadedFor(entry: Types.CacheEntry, window: { start: Date; end: Date }): boolean {
  return (
    entry.window?.start === window.start.toISOString() &&
    entry.window.end === window.end.toISOString()
  );
}

/**
 * Whether a cache entry is worth a network attempt now.
 *
 * @param entry Cache entry
 * @param config Card configuration
 * @param window Window the config asks for now
 * @param now Current time in epoch milliseconds
 * @returns True when the entry should be refetched
 */
function isEntryDue(
  entry: Types.CacheEntry,
  config: Types.Config | undefined,
  window: { start: Date; end: Date } | undefined,
  now: number,
): boolean {
  // An entry that records no window is taken at its word, as entries were before they did.
  if (window && entry.window && !loadedFor(entry, window)) return true;

  if (entry.expired) return true;

  return (
    now >= nextAttemptAt(entry, config) ||
    (typeof entry.ttlMs === 'number' && entry.ttlMs > 0 && now - entry.timestamp >= entry.ttlMs)
  );
}

/**
 * The events of an entry that may still be drawn: those of calendars that loaded
 * successfully within `MAX_STALE_HOURS`.
 *
 * @param entry Cache entry
 * @param now Current time in epoch milliseconds
 * @returns Raw events
 */
function paintableEvents(entry: Types.CacheEntry, now: number): Types.CalendarEventData[] {
  const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;
  return entry.events.filter((event) => {
    if (!event._entityId) return true;
    const loadedAt = lastSuccessOf(entry, event._entityId) ?? entry.timestamp;
    return now - loadedAt < maxStaleMs;
  });
}

function processRawEvents(
  rawEvents: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  firstDayOfWeek: number,
): Types.CalendarEventData[] {
  const processedEvents = processEvents(rawEvents, config);

  const referenceDate = getStartDateReference(config, firstDayOfWeek);
  const limitDate = Dates.addDays(referenceDate, config.days_to_show);

  return processedEvents.filter((event) => {
    if (!event.start) return false;

    let eventDate: Date;
    if (event.start.dateTime) {
      eventDate = Zone.parse(event.start.dateTime);
    } else if (event.start.date) {
      eventDate = FormatUtils.parseAllDayDate(event.start.date);
    } else {
      return false;
    }

    return eventDate < limitDate;
  });
}

/**
 * The fields of a fetched event that Home Assistant's event dialogs read, as fetched.
 *
 * Taken at the last point before the event is reshaped: `keepWellFormedEvents` stamps it on
 * an event whose end it repairs, and `processEvents` on every other one, before splitting
 * rewrites the interval and grouping rewrites the text. A missing or `null` end is kept
 * absent.
 *
 * @param event - Event as returned by Home Assistant
 * @returns Its untouched dialog fields
 */
function sourceEvent(event: Types.CalendarEventData): Types.SourceEvent {
  return {
    start: event.start,
    end: Helpers.isConfigBlock(event.end) ? event.end : undefined,
    summary: event.summary,
    location: event.location,
    description: event.description,
    uid: event.uid,
    recurrence_id: event.recurrence_id,
    rrule: event.rrule,
    status: event.status,
  };
}

/**
 * Drop events with unusable dates or text before they reach the shared pipeline, and turn a
 * timed event with a missing or backwards end into an instant.
 *
 * Everything downstream — deduplication, grouping, multi-day splitting, sorting — reads
 * `start` and `end` without checking they are there, because Home Assistant's calendar API
 * is supposed to supply both. Whichever integration backs the entity actually produces the
 * payload, though, so a malformed event does reach us in practice, and an exception thrown
 * while grouping does not cost that one event a row: it costs the whole card, taking every
 * other calendar's events down with it.
 *
 * A timed event whose end is missing, `null`, empty, or an instant before its start still
 * says when it happens, so it is kept as an instant at its start: List shows the start time
 * alone and Grid draws the reminder marker (#625). Before this the views disagreed — List
 * printed "12:00 - 11:00" for a backwards event and Grid dropped it, and a missing end was
 * dropped by both with a warning only the development build logs. The comparison is of
 * parsed instants, so a DST fall-back event whose wall clock only looks backwards
 * (`01:30+02:00` to `01:15+01:00`) is untouched. Returned as a copy: the original is also
 * the cache's, and other cards read it. The copy carries `_source`, stamped from the event
 * before its end was rewritten.
 *
 * An all-day event has no instant to fall back on, so one whose end is missing or not after
 * its start is dropped. That used to depend on the view and on `show_past_events`: Grid
 * dropped it, List and Column could keep it.
 *
 * Applied at both entry points, because they are reachable independently: grouping must
 * also reject malformed input before deriving daily occurrences or comparing duplicates.
 *
 * @param events Events to check
 * @returns Events with matching, parseable endpoints and string-valued text
 */
export function keepWellFormedEvents(
  events: ReadonlyArray<Types.CalendarEventData>,
): Types.CalendarEventData[] {
  let repaired = 0;
  const valid = events.flatMap((event): Types.CalendarEventData[] => {
    if (!event || !Helpers.isConfigBlock(event.start)) return [];
    // Absent or `null` is a missing end; anything else that is not an object is malformed.
    if (event.end != null && !Helpers.isConfigBlock(event.end)) return [];

    const end = Helpers.isConfigBlock(event.end) ? event.end : undefined;
    const fields = [
      event.start.date,
      event.start.dateTime,
      end?.date,
      end?.dateTime,
      event.summary,
      event.location,
      event.description,
    ];
    if (fields.some((value) => value != null && typeof value !== 'string')) return [];

    if (event.start.dateTime) {
      const startMs = Zone.parse(event.start.dateTime).getTime();
      if (event.start.date || end?.date || !Number.isFinite(startMs)) return [];

      // An end that is there but cannot be read is malformed, not missing.
      if (end?.dateTime) {
        const endMs = Zone.parse(end.dateTime).getTime();
        if (!Number.isFinite(endMs)) return [];
        if (endMs >= startMs) return [event];
      }

      repaired++;
      // Stamped here, before the end is rewritten, because this is the last point that
      // still knows what Home Assistant sent. Stamped afterwards, the event-detail
      // dialog's Edit would write the synthesized end back into the calendar.
      return [
        {
          ...event,
          end: { dateTime: event.start.dateTime },
          _source: event._source ?? sourceEvent(event),
        },
      ];
    }

    if (!end || end.dateTime) return [];
    const days = [event.start.date, end.date];
    if (
      !days.every(
        (value) =>
          typeof value === 'string' &&
          FormatUtils.getLocalDateKey(FormatUtils.parseAllDayDate(value)) === value,
      )
    ) {
      return [];
    }

    return end.date! > event.start.date! ? [event] : [];
  });

  const malformedCount = events.length - valid.length;
  if (malformedCount > 0) {
    Logger.warn(
      `Ignoring ${malformedCount} malformed calendar event(s): expected matching, parseable start/end values and string text fields`,
    );
  }
  if (repaired > 0) {
    Logger.warn(
      `Showing ${repaired} timed event(s) whose end is missing or before their start at their start time`,
    );
  }

  return valid;
}

/**
 * Collapse copies of one event down to the first-listed entry's, and record which
 * calendars held it. Under `merge_locations` the copy kept also lists every copy's location.
 *
 * The two jobs are one pass because only this function ever sees the copies it drops.
 * Everything downstream receives the survivor alone, so a row that came from three
 * calendars is indistinguishable from one that came from a single calendar unless the
 * answer is written down here.
 *
 * 🚨 Stamps a **copy** and never mutates. `filter_duplicates` is a `COLUMN_OVERRIDE_KEYS`
 * member, so list view and column view deduplicate the *same* underlying event objects
 * differently within one render, and a stamp written onto a shared object would leak one
 * view's answer into the other.
 *
 * @param events Events to deduplicate
 * @param config Card configuration, already resolved for the view being rendered
 * @param enabled Whether `filter_duplicates` is on for this view
 * @param signatureFor Original event identity and the eligible display occurrence to compare
 * @param alsoOf The copies an event stands for that were left out before
 * @returns The surviving events, with merged rows carrying `_mergedFrom` and, under
 *   `merge_locations`, `_mergedLocations`
 */
function deduplicateEvents(
  events: Types.CalendarEventData[],
  config: Types.Config,
  enabled: boolean,
  signatureFor: (event: Types.CalendarEventData) => string = generateEventSignature,
  alsoOf?: (event: Types.CalendarEventData) => Types.MergedCalendar[] | undefined,
): Types.CalendarEventData[] {
  if (!enabled || (events.length < 2 && !alsoOf)) {
    return events;
  }

  const seen = new Set<string>();
  const keep = new Set<Types.CalendarEventData>();
  const contributors = new Map<string, Types.MergedCalendar[]>();
  const mergeLocations = config.filter_duplicates === Constants.DUPLICATES_MERGE_LOCATIONS;
  const locations = new Map<string, Types.MergedLocation[]>();
  // The earliest arrival among each calendar's copies, which the kept copy is drawn at.
  const arrived = new Map<string, number>();

  for (const entityConfig of config.entities) {
    const entityId = typeof entityConfig === 'string' ? entityConfig : entityConfig.entity;

    for (const event of events) {
      if (event._entityId !== entityId) continue;

      const signature = signatureFor(event);
      const own = `${signature}\n${entityId}`;
      arrived.set(own, Math.min(arrived.get(own) ?? Infinity, event._arrival ?? Infinity));

      // Recorded *before* the duplicate test below, because a copy about to be dropped is
      // precisely what this has to remember. One entry per distinct calendar, taken from
      // the block that produced the first copy that calendar contributed — which is the
      // same "first listed wins" rule the survivor's own styling already follows.
      // Each calendar's own copy rides along, so the merged row's details can open it alone.
      const contributing = contributors.get(signature);
      if (!contributing) {
        contributors.set(signature, [{ entityId, config: event._matchedConfig, copy: event }]);
      } else if (!contributing.some((calendar) => calendar.entityId === entityId)) {
        contributing.push({ entityId, config: event._matchedConfig, copy: event });
      }

      // Every copy's location, the dropped ones included, for the same reason as the calendars
      // above: one entry per calendar and location, from the block whose copy carried it first,
      // as `_mergedFrom` takes one per calendar. Two calendars sharing a location each keep
      // theirs, since each draws it by its own options. Compared trimmed, and kept as the
      // calendar wrote it, since its replacement pattern is written against that text.
      const location = event.location ?? '';
      const key = location.trim();
      if (mergeLocations && key) {
        const part = { entityId, config: event._matchedConfig, location };
        const listed = locations.get(signature);
        if (!listed) locations.set(signature, [part]);
        else if (
          !listed.some((known) => known.entityId === entityId && known.location.trim() === key)
        )
          listed.push(part);
      }

      if (seen.has(signature)) continue;

      seen.add(signature);
      keep.add(event);
    }
  }

  // In the order of the entries that matched them. The loop above takes every block of a
  // calendar at its first entry, so a block listed after another calendar's would otherwise
  // jump ahead of it. A stable sort, so a block's own locations keep their order.
  for (const listed of locations.values()) {
    if (listed.length < 2) continue;
    const at = new Map(listed.map((part) => [part, entryPosition(part, config)]));
    listed.sort((a, b) => at.get(a)! - at.get(b)!);
  }

  const survivors: Types.CalendarEventData[] = [];

  for (const event of events) {
    const signature = signatureFor(event);

    // The same test the previous `filter` made, negated: drop a copy only when some other
    // copy of its signature was kept. An event whose calendar is not in `entities` reaches
    // neither set and survives untouched.
    if (!keep.has(event) && seen.has(signature)) continue;

    const held = contributors.get(signature);
    const mergedFrom = held && [...held, ...(alsoOf?.(event) ?? [])];
    const merged = mergedFrom && mergedFrom.length > 1 ? { _mergedFrom: mergedFrom } : undefined;
    // Stamped only where the list says more than the copy kept already does: two or more
    // locations, or one the kept copy itself lacks. Not gated on `_mergedFrom`, so two events
    // of one calendar, one per room, list both rooms too.
    const listed = locations.get(signature);
    const listsMore =
      listed !== undefined &&
      (listed.length > 1 || listed[0].location.trim() !== (event.location ?? '').trim());
    const places = listsMore ? { _mergedLocations: listed } : undefined;
    // A later copy kept over an earlier one of its own calendar, as a calendar listed twice can
    // keep, is drawn where the earlier one arrived (`groupEventsByDay`).
    const first = arrived.get(`${signature}\n${event._entityId}`) ?? Infinity;
    const earlier = first < (event._arrival ?? Infinity) ? { _arrival: first } : undefined;
    survivors.push(
      merged || places || earlier ? { ...event, ...merged, ...places, ...earlier } : event,
    );
  }

  return survivors;
}

/**
 * Where the entry a merged location came from sits in `entities`: the block it matched, found by
 * reference, else by value, since a card-level edit can rebuild the entries without reprocessing
 * the events, else its calendar's first entry.
 *
 * @param part A location `deduplicateEvents` collected
 * @param config Card configuration
 * @returns The entry's index
 */
function entryPosition(part: Types.MergedLocation, config: Types.Config): number {
  const entry = part.config && entryOf(part.config);
  const byReference = entry ? config.entities.indexOf(entry) : -1;
  if (byReference !== -1) return byReference;
  const written = entry && JSON.stringify(entry);
  const byValue = written
    ? config.entities.findIndex(
        (entry) => typeof entry === 'object' && JSON.stringify(entry) === written,
      )
    : -1;
  return byValue !== -1 ? byValue : getEntityIndex(part.entityId, config);
}

//-----------------------------------------------------------------------------
// RENDER-TIME PER-CALENDAR FILTERS
//-----------------------------------------------------------------------------
//
// Both of the filters below are read from the `_matchedConfig` stamp while events are
// **grouped**, not while they are processed, which is what keeps them out of
// `PROCESSING_TIME_KEYS`: nothing about them is baked into `this.events`, so an edit
// reaches the screen on the next render. They are also per-calendar only, so the entity
// list changes whenever either does and `serializeEntities` already forces a reprocess —
// belt and braces, but the render-time read is the load-bearing half.
//
// They run after daily coverage is resolved: List/Column use `processMultiDayEvents`,
// while Grid uses `splitGridEventByDay` to keep every timed segment timed. Event-class
// filtering runs earlier, before the List splitter can reshape a timed middle day.

/**
 * Which day a grouped event is drawn on.
 *
 * Extracted so the weekday filter and the grouping pass cannot disagree about it. The
 * distinction matters most for an event already in progress when the window opens: it is
 * clamped to the window's first day, so its row lands on a day its own `start` never
 * names. Filtering on the start date would then hide — or fail to hide — the wrong row.
 *
 * The second and third tests are reached only when `startDate < referenceStart`, since the
 * first returned otherwise; the original inline form repeated that as an explicit conjunct.
 *
 * @param startDate Event start, as the caller resolved it for its all-day-ness
 * @param endDate Event end, likewise, with the all-day exclusive day already removed
 * @param referenceStart Local midnight on the window's first day
 * @returns The day the event's row belongs to
 */
function resolveDisplayDate(startDate: Date, endDate: Date, referenceStart: Date): Date {
  if (startDate >= referenceStart) return startDate;
  if (Zone.sameDay(endDate, referenceStart)) return referenceStart;
  if (endDate > referenceStart) return referenceStart;

  return startDate;
}

/** Values already reported as unparseable, so one typo warns once rather than per event. */
const reportedExpiryValues = new Set<string>();

/**
 * Say once that a configured `allday_expires_at` is not a time.
 *
 * A number is said apart, because it is what a YAML-mode dashboard makes of an unquoted time:
 * Home Assistant reads that YAML as YAML 1.1, where `14:30` is a number in base 60, 870. It is
 * refused rather than read back, as `starts_after` and `starts_before` refuse one
 * (`start-window.ts` › `readBound`), and the warning names the time it was written as where the
 * number can only have been one, so the fix is a pair of quotes.
 *
 * @param configured The calendar's `allday_expires_at`, which `parseTimeOfDay` refused
 */
function reportUnreadExpiry(configured: unknown): void {
  if (typeof configured === 'number') {
    const key = `number:${configured}`;
    if (reportedExpiryValues.has(key)) return;
    reportedExpiryValues.add(key);
    Logger.warn(
      `allday_expires_at is the number ${configured}, not a time. Write the time in quotes, as ` +
        `allday_expires_at: '${unquotedTimeOf(configured) ?? '10:00'}'. All-day events last ` +
        'until midnight.',
    );
    return;
  }

  if (typeof configured !== 'string' || configured.trim() === '') return;
  const value = configured.trim();
  if (reportedExpiryValues.has(value)) return;
  reportedExpiryValues.add(value);
  Logger.warn(`Invalid allday_expires_at value "${value}" — expected a time such as 10:00`);
}

/**
 * The time an unquoted `H:MM` or `H:MM:SS` was written as, from the number YAML 1.1 made of it.
 * Its hour has no leading zero there (`09:30` stays a string), so `H:MM` is 60 to 1439 minutes
 * and `H:MM:SS` is 3600 to 86399 seconds, and no number is both.
 *
 * @param value The configured number
 * @returns The time, or `null` where no unquoted time becomes this number
 */
function unquotedTimeOf(value: number): string | null {
  const pad = (part: number): string => String(part).padStart(2, '0');
  if (!Number.isInteger(value)) return null;
  if (value >= 60 && value < 1440) return `${Math.floor(value / 60)}:${pad(value % 60)}`;
  if (value >= 3600 && value < 86400) {
    return `${Math.floor(value / 3600)}:${pad(Math.floor(value / 60) % 60)}:${pad(value % 60)}`;
  }
  return null;
}

/**
 * Read a wall-clock time of day out of a configured string: `HH:MM` or `HH:MM:SS`, a single-digit
 * hour accepted, 24 and above not (`StartWindow.TIME_OF_DAY_PATTERN`).
 *
 * @param value Configured value, from a calendar's `allday_expires_at`
 * @returns The time, or `null` when the value is absent or not a time
 */
function parseTimeOfDay(
  value: unknown,
): { hours: number; minutes: number; seconds: number } | null {
  if (typeof value !== 'string') return null;

  const match = StartWindow.TIME_OF_DAY_PATTERN.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  if (hours > 23) return null;

  return { hours, minutes: Number(match[2]), seconds: match[3] ? Number(match[3]) : 0 };
}

/**
 * The instant an all-day event stops counting as upcoming.
 *
 * 🚨 The **default matters as much as the option**, and supplying it is what closes the
 * older defect this function also fixes. An all-day event has no end instant — its end is a
 * date — so the timed test beside this one could not be applied to it: `endDate` is local
 * midnight *at the start* of the last day, so from 00:00:01 onward every all-day event
 * happening **today** would have read as past. The card therefore exempted all-day events
 * from expiry altogether, which is right for today and wrong for every day before it. With
 * `show_past_events: false` and a window reaching backwards — `start_date: 'today-7'`, or
 * `start_of_week` mid-week — a finished all-day event kept its row while every timed event
 * beside it was correctly hidden.
 *
 * Supplying the missing instant fixes both at once. An all-day event is past at **midnight
 * after its last day**, so today's survives the whole day and last Saturday's does not, and
 * `allday_expires_at` moves that instant earlier *within* the final day. The option and the
 * default are then one rule at two settings rather than two mechanisms.
 *
 * The last day is the event's own, not today's, so a Monday-to-Wednesday holiday retires on
 * Wednesday night rather than on Monday's.
 *
 * An unparseable value falls back to midnight rather than to never, on the same principle
 * as `resolveEventType`: a typo should leave the card behaving as though the option were
 * absent. It is reported once per distinct value, because this runs per event and a silent
 * typo is a support question nobody can answer.
 *
 * Where the configured time retires an event, `nextEventBoundary` schedules a repaint at the
 * returned instant; midnight is repainted for on every card. Past either, an event retires on
 * the first render after its moment.
 *
 * @param endDate Last day the event covers, at local midnight
 * @param configured The calendar's `allday_expires_at`, unvalidated
 * @returns The local instant from which the event counts as past
 */
function allDayExpiryInstant(endDate: Date, configured: unknown): Date {
  const time = parseTimeOfDay(configured);

  if (!time) {
    reportUnreadExpiry(configured);

    // Midnight after the last day, built by adding a calendar day rather than by naming
    // 24:00, so a DST transition on that night shifts it correctly.
    const midnight = new Date(endDate);
    Zone.setDate(midnight, Zone.date(midnight) + 1);
    Zone.setHours(midnight, 0, 0, 0, 0);

    return midnight;
  }

  const expiresAt = new Date(endDate);
  Zone.setHours(expiresAt, time.hours, time.minutes, time.seconds, 0);

  return expiresAt;
}

/**
 * Whether any calendar on the card retires its all-day events during the day (`allday_expires_at`).
 *
 * @param config Card configuration
 * @returns True where one does
 */
export function retiresAllDay(config: Types.Config): boolean {
  return config.entities.some(
    (entry) => typeof entry === 'object' && Boolean(entry.allday_expires_at),
  );
}

/**
 * The instant from which an all-day row counts as past: gone where past events are hidden, drawn as
 * one where they are shown (`Presentation.isEventPast`).
 *
 * Its calendar's `allday_expires_at` on its last day, midnight after that without one. The last day
 * is the whole event's where the row is a day of something drawn across its days, as in Grid's band
 * and Month's bars and the lists of their days, and the row's own where List splits an event, whose
 * days end one at a time.
 *
 * A row `filter_duplicates` merged is past once every copy of it is, since that is when the last of
 * them leaves a card that hides past events. Only the copies that hold on that last day count, all of
 * them where none does, and days in view have no say in it (`expiriesOf`).
 *
 * 🚨 A segment split out of a **timed** event reads as all-day — splitting rewrites the middle days
 * as `start: { date }` — so it reaches this too, and the configured time must not be applied to it.
 * `allday_expires_at` is a statement about all-day events; a conference running Monday to Wednesday
 * is not one, and retiring its Tuesday at 10:00 deleted a day out of the middle of an event still in
 * progress. Midnight after the segment's own day is the right answer for it, not none: a window
 * reaching back would otherwise keep the middle days of last week's meetings.
 *
 * @param event An all-day row, or the whole of an all-day event
 * @param config Card configuration, for the entry of an event that carries none
 * @returns The instant
 */
export function allDayOverAt(event: Types.CalendarEventData, config: Types.Config): Date {
  const whole = event._pastAsWhole ? event._sourceEnd?.date : undefined;
  const end = event._gridSource?.end.date ?? whole ?? event.end.date ?? '';
  const lastDay = Dates.addDays(FormatUtils.parseAllDayDate(end), -1);
  const copies = event._expiresAt ?? [];
  const holding = copies.filter(({ on }) => !on || on.includes(Zone.day(lastDay)));
  const times = event._splitFromTimedEvent
    ? [undefined]
    : copies.length > 0
      ? (holding.length > 0 ? holding : copies).map(({ time }) => time)
      : [getEntitySetting(event._entityId, 'allday_expires_at', config, event)];
  const [first, ...others] = times.map((time) => allDayExpiryInstant(lastDay, time));
  return others.reduce((latest, at) => (at > latest ? at : latest), first);
}

/**
 * When each copy of an all-day event is over, for the events whose copies disagree
 * (`CalendarEventData._expiresAt`).
 *
 * Read from the whole events before any day is left out. A day's own copies can't say it: with one
 * entry of a calendar for weekends, an event from Friday to Saturday would be over at one time on a
 * page that begins on Friday, and at another on one that begins on Saturday.
 *
 * Where past events are hidden each copy goes at its own time, so whichever still stands is on.
 *
 * @param events Every event the view reads
 * @param config Configuration resolved for the view
 * @param mergedBy What an event is merged by, and after it what else is merged into its row
 * @param hass Home Assistant, whose country and language decide which days are the weekend
 * @returns What says it for an event, undefined where its own calendar does
 */
function expiriesOf(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
  mergedBy: (event: Types.CalendarEventData) => ReadonlyArray<string>,
  hass?: FormatUtils.WeekendSource | null,
): (event: Types.CalendarEventData) => ReadonlyArray<Types.CopyExpiry> | undefined {
  if (!config.filter_duplicates || !config.show_past_events || !retiresAllDay(config)) {
    return () => undefined;
  }
  const weekend = FormatUtils.getWeekendDays(hass);
  const holdsOn = (filter: Types.DaysOfWeekFilter) =>
    [0, 1, 2, 3, 4, 5, 6].filter((day) => weekend.includes(day) === (filter === 'weekends'));
  const copies = new Map<string, Types.CopyExpiry[]>();
  for (const event of events) {
    if (event.start.dateTime) continue;
    const filter = resolveDaysOfWeek(event._matchedConfig);
    const copy = {
      time: event._matchedConfig?.allday_expires_at,
      ...(filter && { on: holdsOn(filter) }),
    };
    const [row] = mergedBy(event);
    copies.set(row, [...(copies.get(row) ?? []), copy]);
  }
  return (event) => {
    if (event.start.dateTime) return undefined;
    const all = mergedBy(event).flatMap((row) => copies.get(row) ?? []);
    return all.some(({ time }) => time !== all[0].time) ? all : undefined;
  };
}

/**
 * Which days of the week one calendar may put a row on.
 *
 * Per-calendar only, and deliberately so. The request behind it (#225) is a school-holidays
 * calendar whose entries run through the weekend, on a card that must keep showing every
 * *other* calendar's weekend events — so a card-wide value would answer a question nobody
 * asked, and narrowing the card's date window cannot express it at all.
 *
 * An unrecognized value filters nothing, so a typo shows too much rather than too little —
 * the same principle `resolveEventType` follows, and the reason this returns `undefined`
 * rather than throwing on a value the union does not name.
 *
 * @param entityConfig The calendar's own settings, where it has any
 * @returns The days that calendar's events may land on, or `undefined` for every day
 */
export function resolveDaysOfWeek(
  entityConfig: Types.EntityConfig | undefined,
): Types.DaysOfWeekFilter | undefined {
  const configured = entityConfig?.days_of_week;

  return configured === 'weekdays' || configured === 'weekends' ? configured : undefined;
}

/**
 * Whether a day satisfies one calendar's `days_of_week`.
 *
 * Which days are the weekend is resolved from the country set in Home Assistant, or its
 * language when no country is set, not fixed at Saturday and Sunday — see
 * {@link FormatUtils.isWeekendDate}, which the weekend colors and shading read too so the
 * filter and the styling cannot disagree about a Friday.
 *
 * @param displayDate The day the row would land on
 * @param filter The calendar's resolved filter
 * @param hass Home Assistant, whose country and language decide which days are the weekend
 * @returns True when the row may stay
 */
export function dayPassesWeekFilter(
  displayDate: Date,
  filter: Types.DaysOfWeekFilter,
  hass?: FormatUtils.WeekendSource | null,
): boolean {
  return FormatUtils.isWeekendDate(displayDate, hass) === (filter === 'weekends');
}

/**
 * The members of `CalendarEventData` that `groupEventsByDay`'s display copy leaves out, on
 * purpose. Every other member has to be named in the copy, or `tsc` fails.
 *
 * - `uid`, `recurrence_id`, `rrule` and `status` are Home Assistant's own fields. The copy
 *   carries them inside `_source`, which `processEvents` stamps on every event and which is
 *   where every reader takes them from.
 * - `_searchRing` is stamped after grouping, on a copy of the row the search panel picked
 *   (`Search.ringIn`), so no event reaching the copy carries one.
 */
type LeftOffDisplayCopy = 'uid' | 'recurrence_id' | 'rrule' | 'status' | '_searchRing';

/**
 * The location a row `filter_duplicates: merge_locations` merged draws: each listed location as
 * its own calendar would draw it on a row of its own, in `entities` order, joined by
 * `MERGED_LOCATION_SEPARATOR`.
 *
 * Each part answers to the block whose copy carried it, as a merged row's labels do
 * (`resolveMergedLabels`): its `show_location` decides whether it is listed, and its location
 * replacement rewrites it. So a calendar that hides or masks its locations keeps them hidden or
 * masked on another calendar's row. The country strip runs on each part, because it reads the
 * end of a location and on the joined text would reach the last one alone. Parts that come out
 * the same are listed once, and empty ones not at all.
 *
 * @param event Row being copied for display
 * @param parts Its `_mergedLocations`
 * @param config Card configuration, already resolved for the view
 * @returns The location text to draw
 */
function mergedLocationText(
  event: Types.CalendarEventData,
  parts: ReadonlyArray<Types.MergedLocation>,
  config: Types.Config,
): string {
  const drawn = new Set<string>();
  for (const part of parts) {
    const asPart = { ...event, _entityId: part.entityId, _matchedConfig: part.config };
    const shown =
      getEntitySetting(part.entityId, 'show_location', config, asPart) ?? config.show_location;
    if (!shown) continue;
    const replacement = TextReplace.resolveTextReplacement(
      getEntitySetting(part.entityId, 'replace_field', config, asPart),
      getEntitySetting(part.entityId, 'replace_pattern', config, asPart),
      getEntitySetting(part.entityId, 'replace_with', config, asPart),
    );
    const text = TextReplace.applyTextReplacement(
      FormatUtils.formatLocation(part.location, config.remove_location_country),
      replacement,
      'location',
    ).text.trim();
    if (text) drawn.add(text);
  }
  return [...drawn].join(Constants.MERGED_LOCATION_SEPARATOR);
}

/**
 * Whether grid view draws this one event as a banner in its all-day band: a timed event a full
 * day or longer (`FormatUtils.fullDaySpan`) whose calendar resolves `multiday_banners` on, per
 * calendar over the card. Duplicates are `resolveGridBanners`'s to settle.
 *
 * @param event A source event, matched to its calendar entry
 * @param config Configuration resolved for grid view
 * @returns True where it is drawn as a banner
 */
export function drawsAsGridBanner(event: Types.CalendarEventData, config: Types.Config): boolean {
  return (
    event.start.dateTime !== undefined &&
    (getEntitySetting(event._entityId, 'multiday_banners', config, event) ??
      config.multiday_banners) === true &&
    FormatUtils.fullDaySpan(event.start, event.end) !== null
  );
}

/**
 * Which events grid view draws as one banner in its all-day band rather than as a block per
 * day: timed events a full day or longer (`FormatUtils.fullDaySpan`) from a calendar whose
 * `multiday_banners` resolves on, per calendar over the card.
 *
 * Decided once per event, before any day is filtered, and with `filter_duplicates` by the
 * first-listed calendar holding it, for every copy. Grid keeps or drops a duplicate day by
 * day, so letting each copy decide for itself could draw one event as a banner early in the
 * week and as blocks later on: with the first calendar's copy as blocks and the second's as a
 * banner, a banner keeps its past days and a block does not, so Monday would be the second
 * calendar's banner and Wednesday the first's block. The first-listed copy is the one
 * `deduplicateEvents` keeps where both survive, so its answer is the one shown anyway.
 *
 * @param events Well-formed source events, as `processEvents` decorated them
 * @param config Configuration resolved for grid view
 * @returns The source events to draw as banners
 */
export function resolveGridBanners(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
): ReadonlySet<Types.CalendarEventData> {
  const wantsBanner = (event: Types.CalendarEventData) => drawsAsGridBanner(event, config);

  if (!config.filter_duplicates) return new Set(events.filter(wantsBanner));

  const ignoreLocation = ignoresLocation(config.filter_duplicates);
  const signatures = new Map<Types.CalendarEventData, string>();
  const presenting = new Map<string, Types.CalendarEventData>();
  for (const event of events) {
    const signature = generateEventSignature(event, ignoreLocation);
    signatures.set(event, signature);
    const first = presenting.get(signature);
    if (
      !first ||
      getEntityIndex(event._entityId, config) < getEntityIndex(first._entityId, config)
    ) {
      presenting.set(signature, event);
    }
  }
  return new Set(events.filter((event) => wantsBanner(presenting.get(signatures.get(event)!)!)));
}

/**
 * Whether a layout drawing lanes draws an occurrence in its lane rather than in a place every
 * lane shares. In Grid, a timed block is drawn in its lane, and an all-day event or a banner in
 * the all-day band above them all.
 *
 * @param occurrence One day's occurrence, as grouping splits it
 * @param view The layout drawn
 * @returns True where it is drawn in its lane
 */
export function drawsInLane(
  occurrence: Types.CalendarEventData,
  view: Types.EffectiveView,
): boolean {
  return view !== 'grid' || (occurrence.start.dateTime !== undefined && !occurrence._gridBanner);
}

/**
 * Group events by display day.
 *
 * @param rawEvents Calendar events to group
 * @param rawConfig Card configuration, with or without the `column:` block applied
 * @param isExpanded Whether the card is in expanded mode
 * @param language Language code for date calculations
 * @param effectiveView View currently being rendered
 * @param hass Home Assistant, whose locale lets `first_day_of_week: system` follow it and
 *   whose country and language tell `days_of_week` which days are the weekend
 * @param namesDays How a day of a split event says which one it is (`stampDayRows`): as the view
 *   draws its days, List's first row of an event speaking for the others, or each for itself, as in
 *   a month's day lists, which are grouped as List's are and each show a day alone
 * @returns Day buckets containing the matching events
 */
export function groupEventsByDay(
  rawEvents: Types.CalendarEventData[],
  rawConfig: Types.Config,
  isExpanded: boolean,
  language: string,
  effectiveView: Types.EffectiveView = 'list',
  hass?: Pick<Types.Hass, 'config' | 'locale'> | null,
  namesDays: 'asDrawn' | 'eachDay' = 'asDrawn',
): Types.EventsByDay[] {
  // Resolved once, at the boundary, so every read below is view-aware without each
  // one having to remember to ask for itself. Roughly a dozen override-capable
  // options are read in this function and its helpers; when only some of them went
  // through a resolver, the rest silently ignored the `column:` block for any caller
  // that had not already applied it. Callers in `calendar-card-pro.ts` do pass the
  // effective config, and this is a no-op on one — the resolver re-reads the same
  // block and reaches the same answer — so this is here to make the function correct
  // on its own terms rather than to fix a live defect.
  const config = ViewConfig.resolveEffectiveConfig(rawConfig, effectiveView);

  const events = keepWellFormedEvents(rawEvents);

  const showEmptyDays = config.show_empty_days;

  // Expand only shapes list view. compactLimitsApply already required that, but the
  // empty-day filter and the empty-day synthesis arm keyed on bare `isExpanded`, so a
  // leftover true after list → column/grid still widened an empty calendar from one day
  // to the full window when `show_empty_days` was false — the same layout change A3-D
  // forbade from the expand gesture itself. Scope every expand branch the same way.
  const expandApplies = isExpanded && ViewConfig.viewAppliesCompactLimits(effectiveView);
  const compactLimitsApply = !expandApplies && ViewConfig.viewAppliesCompactLimits(effectiveView);

  // `latest_first` is the earliest-first list read from the bottom up, ties included. Every
  // step below that keeps a prefix of the days or of a day's events (the day limit, each
  // calendar's cap, the card's event limit, the empty-day fill and the final cut) then keeps
  // from the top, so the event limit keeps the most recent events. Gated on the view, because
  // a top-level value reaches column and grid view's configuration too.
  const latestFirst = ViewConfig.listsLatestFirst(config, effectiveView);
  const byDay = (a: Types.EventsByDay, b: Types.EventsByDay): number =>
    latestFirst ? b.timestamp - a.timestamp : a.timestamp - b.timestamp;

  // Grid and month take Grid's daily coverage in place of the List splitter
  // (`multidaySplitPolicy`).
  const splitsForGrid = ViewConfig.multidaySplitPolicy(effectiveView) === 'never';

  // Which day of its event a row stands for while the progress bar is on, whose form the counter
  // is on an event a day or more long. A day of a split event says it with the bar off as well,
  // once it is settled which rows are drawn (`stampDayRows`). Not in grid or month, whose all-day
  // banners and bars already span their days and whose later blocks of a timed event draw a title
  // alone; the gate decides nothing there today, since their splitter hands this function one-day
  // segments, which never count. It is here so that stays a decision.
  const stampsDayOfEvent = Boolean(config.show_progress_bar) && !splitsForGrid;

  const referenceDate = getStartDateReference(
    config,
    FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass?.locale),
  );
  const referenceStart = new Date(referenceDate);
  const referenceEnd = new Date(referenceStart);
  Zone.setHours(referenceEnd, 23, 59, 59, 999);

  // Upper bound of the window this view draws. Multi-day events become per-day segments
  // below, and a segment can land past the window when an event starts inside it but runs
  // beyond; and the load can be longer than this view, because it spans the longest view
  // the card can show. See the bound applied in the filter below.
  const windowEnd = Dates.addDays(referenceStart, config.days_to_show);

  // Grid needs occupied dates before any per-day filter or empty-day omission.
  // Its splitter keeps timed middle days timed and all-day banner identity intact.
  const sourceSignatures = new Map<Types.CalendarEventData, string>();
  const displayDays = new Map<Types.CalendarEventData, string>();
  const ignoreLocation = ignoresLocation(config.filter_duplicates);
  const gridBanners = splitsForGrid ? resolveGridBanners(events, config) : undefined;
  // While the view draws lanes, a copy of an event merges only with copies in its own lane, so a
  // dinner on Anna's and Ben's calendars is drawn in both of their lanes, each from its own
  // calendar. What every lane shares, Grid's all-day band, merges as it always has.
  const lanesOn = Lanes.lanesOn(config, effectiveView);
  // Grid's hours are the lanes' while it draws them, so an event without one goes in the band over
  // them all, its time with it (backlog item 970).
  const overLanes = (event: Types.CalendarEventData) =>
    lanesOn && effectiveView === 'grid' && Lanes.eventLaneKey(event, config) === NO_LANE;
  const expiries = expiriesOf(
    events,
    config,
    (event) => {
      const signature = generateEventSignature(event, ignoreLocation);
      if (!lanesOn || !drawsInLane(event, effectiveView)) return [signature];
      const inLane = (lane: string) => `${signature}\u0000${lane}`;
      // A copy without a lane stands in the others' (`lanelessCopies`).
      return [...new Set([Lanes.eventLaneKey(event, config), NO_LANE])].map(inLane);
    },
    hass,
  );
  const splitEvents = events.flatMap((source) => {
    const expiry = expiries(source);
    const event = expiry ? { ...source, _expiresAt: expiry } : source;
    const split = splitsForGrid
      ? Grid.splitGridEventByDay(event, referenceStart, windowEnd)
      : processMultiDayEvents([event], config);
    const occurrences =
      gridBanners?.has(event) || overLanes(event)
        ? split.map((occurrence) => ({ ...occurrence, _gridBanner: true }))
        : split;
    if (config.filter_duplicates) {
      const signature = generateEventSignature(event, ignoreLocation);
      occurrences.forEach((occurrence) =>
        sourceSignatures.set(
          occurrence,
          lanesOn && drawsInLane(occurrence, effectiveView)
            ? `${signature}\u0000${Lanes.eventLaneKey(occurrence, config)}`
            : signature,
        ),
      );
    }
    return occurrences;
  });

  const now = new Date();

  const upcomingEvents = splitEvents.filter((event) => {
    if (!event?.start || !event?.end) return false;

    const isAllDayEvent = !event.start.dateTime;

    let startDate: Date | null;
    let endDate: Date | null;

    if (isAllDayEvent) {
      startDate = event.start.date ? FormatUtils.parseAllDayDate(event.start.date) : null;
      endDate = event.end.date ? FormatUtils.parseAllDayDate(event.end.date) : null;

      if (endDate) {
        const adjustedEndDate = new Date(endDate);
        Zone.setDate(adjustedEndDate, Zone.date(adjustedEndDate) - 1);
        endDate = adjustedEndDate;
      }
    } else {
      startDate = event.start.dateTime ? Zone.parse(event.start.dateTime) : null;
      endDate = event.end.dateTime ? Zone.parse(event.end.dateTime) : null;
    }

    if (!startDate || !endDate) return false;

    // Upper window bound, for every occurrence. Segments are created here rather than at
    // fetch time, so `processRawEvents` never saw them: an event starting inside the window
    // but running past it yields segments beyond the window. And since v5 a whole event can
    // lie past it too, because the card loads the longest `days_to_show` among its views and
    // this one may draw fewer. Either way `days_to_show` is a `.slice()` over days that have
    // events rather than a date range, so an occurrence past the window would push real days
    // out of the card — or, with empty days hidden, fill a seven-day view from days eight to
    // fourteen. Where the view draws every loaded day this is the fetch-side trim again, at
    // the same boundary, so it removes nothing that reached this far.
    if (startDate >= windowEnd) return false;

    // The first two terms keep events starting in the window or after it. They differ from
    // the third for an event whose end precedes its start (`keepWellFormedEvents` checks that
    // `start` and `end` are present but not that they are ordered, so a malformed feed can
    // still produce one) and for a timed event of no length at the window's first moment,
    // which ends where the window opens and is still an instant of its first day.
    //
    // 🚨 A timed end is exclusive, so an event ending exactly at the window's first moment
    // is over before the window opens: it belongs to the day before. An all-day `endDate` is
    // already the last day it covers, so it touches the window when it is that day. Home
    // Assistant never returns an event ending where a request starts, but a page now draws a
    // prefix of a wider load (Month's starts at its grid's first row), which holds one.
    const isEventOnOrAfterReference = startDate >= referenceStart && startDate <= referenceEnd;
    const isFutureEvent = startDate > referenceEnd;
    const isOngoingEvent = isAllDayEvent ? endDate >= referenceStart : endDate > referenceStart;

    if (!(isEventOnOrAfterReference || isFutureEvent || isOngoingEvent)) {
      return false;
    }

    // A day a month's day model lists of an event the month draws as a bar: past only once the
    // whole event is, as the bar's days are (`_pastAsWhole`). A timed event's whole end is an
    // instant, whichever shape the split gave this day; an all-day event's is its last day,
    // taken through the all-day expiry below.
    const whole = event._pastAsWhole ? event._sourceEnd : undefined;

    if (!config.show_past_events && whole?.dateTime) {
      if (Zone.parse(whole.dateTime) < now) return false;
    } else if (!config.show_past_events) {
      // A day of a banner is past only once the whole event is, as an all-day banner's is:
      // the banner stands for the event, so on Wednesday it still starts on Monday.
      const pastAt =
        event._gridBanner && event._gridSource?.end.dateTime
          ? Zone.parse(event._gridSource.end.dateTime)
          : endDate;
      if (!isAllDayEvent && pastAt < now) {
        return false;
      }

      // The all-day half of the same rule, and the half that needs an instant computed for
      // it. `show_past_events` decides *whether* past events are shown; the expiry decides
      // *when* an all-day event becomes past. Where past events are shown, the same instant
      // is when it is drawn as one (`Presentation.isEventPast`).
      if (isAllDayEvent && now >= allDayOverAt(event, config)) return false;
    }

    const daysOfWeek = resolveDaysOfWeek(event._matchedConfig);

    if (
      daysOfWeek &&
      !dayPassesWeekFilter(resolveDisplayDate(startDate, endDate, referenceStart), daysOfWeek, hass)
    ) {
      return false;
    }

    if (config.filter_duplicates) {
      displayDays.set(
        event,
        FormatUtils.getLocalDateKey(resolveDisplayDate(startDate, endDate, referenceStart)),
      );
    }
    return true;
  });

  // Copies of one event, where one's calendar has a lane and another's has none: it stands in the
  // lane, as the other's too, never across them all beside it (backlog item 970).
  const lanelessCopies = new Map<string, Types.MergedCalendar[]>();
  const copyOf = (event: Types.CalendarEventData) =>
    `${sourceSignatures.get(event)!.split('\u0000')[0]}\n${displayDays.get(event)}`;
  const standing = (() => {
    const across = (event: Types.CalendarEventData) =>
      Lanes.eventLaneKey(event, config) === NO_LANE;
    if (!config.filter_duplicates || !lanesOn || !upcomingEvents.some(across)) {
      return upcomingEvents;
    }
    const laned = new Set(upcomingEvents.filter((event) => !across(event)).map(copyOf));
    return upcomingEvents.filter((event) => {
      const key = copyOf(event);
      if (!across(event) || !laned.has(key)) return true;
      const copies = lanelessCopies.get(key) ?? [];
      copies.push({ entityId: event._entityId!, config: event._matchedConfig, copy: event });
      lanelessCopies.set(key, copies);
      return false;
    });
  })();

  // Eligibility must precede choosing a duplicate's winner. Otherwise a filtered first
  // calendar also discards the eligible copy behind it. Compare original intervals, not
  // sliced endpoints: distinct multi-day events can share an identical middle day.
  // Not under Grid's coverage, whose daily segments are never `_isMultiDaySegment`: an unsplit
  // winner there would key every day of an event alike and keep one of them.
  const firstEligible = new Map<string, Types.CalendarEventData>();
  if (config.filter_duplicates && !splitsForGrid) {
    for (const event of standing) {
      const signature = sourceSignatures.get(event)!;
      const previous = firstEligible.get(signature);
      if (
        !previous ||
        getEntityIndex(event._entityId, config) < getEntityIndex(previous._entityId, config)
      ) {
        firstEligible.set(signature, event);
      }
    }
  }
  const visibleEvents = deduplicateEvents(
    standing,
    config,
    Boolean(config.filter_duplicates),
    (event) => {
      const signature = sourceSignatures.get(event)!;
      const first = firstEligible.get(signature);
      // An eligible unsplit winner represents the whole event. A lower-priority calendar
      // opting into splitting must not add its own rows beside that winner.
      const wholeEvent = first !== undefined && !first._isMultiDaySegment;
      return JSON.stringify([signature, wholeEvent ? null : displayDays.get(event)]);
    },
    lanelessCopies.size > 0 ? (event) => lanelessCopies.get(copyOf(event)) : undefined,
  );

  const eventsByDay: Record<string, Types.EventsByDay> = {};

  if (visibleEvents.length > 0) {
    visibleEvents.forEach((event) => {
      const isAllDayEvent = !event.start.dateTime;

      let startDate: Date | null;
      let endDate: Date | null;

      if (isAllDayEvent) {
        startDate = event.start.date ? FormatUtils.parseAllDayDate(event.start.date) : null;
        endDate = event.end.date ? FormatUtils.parseAllDayDate(event.end.date) : null;

        if (endDate) {
          const adjustedEndDate = new Date(endDate);
          Zone.setDate(adjustedEndDate, Zone.date(adjustedEndDate) - 1);
          endDate = adjustedEndDate;
        }
      } else {
        startDate = event.start.dateTime ? Zone.parse(event.start.dateTime) : null;
        endDate = event.end.dateTime ? Zone.parse(event.end.dateTime) : null;
      }

      if (!startDate || !endDate) return;

      const displayDate = resolveDisplayDate(startDate, endDate, referenceStart);

      const eventDateKey = FormatUtils.getLocalDateKey(displayDate);
      const translations = Localize.getTranslations(language);

      if (!eventsByDay[eventDateKey]) {
        eventsByDay[eventDateKey] = {
          weekday: translations.daysOfWeek[Zone.day(displayDate)],
          day: Zone.date(displayDate),
          month: translations.months[Zone.month(displayDate)],
          timestamp: displayDate.getTime(),
          events: [],
        };
      }

      // A view that pins `show_description` draws no description, so a calendar's own `true`
      // cannot bring one back, and search, which matches what is drawn, finds none either.
      const showDescription = ViewConfig.isPinned(effectiveView, 'show_description')
        ? config.show_description
        : (getEntitySetting(event._entityId, 'show_description', config, event) ??
          config.show_description);

      // 🚨 Read the marker off the **raw** event and write the result into the display
      // copy. The `description` a few lines down is `''` whenever `show_description` is
      // off — which is the default — so scanning the display copy would leave the feature
      // doing nothing for the very people who asked for it: someone who hides
      // descriptions is exactly the person who does not want a bare `YEAR=1976` on their
      // card. Reading raw and writing display is the correct asymmetry.
      //
      // Stripping HTML *before* matching is not the same thing as reading the display
      // copy, and it is required: Google Calendar's description editor emits `&nbsp;`, so
      // `Born&nbsp;YEAR=1996` has no ordinary space in front of the marker until
      // entities are decoded. `splitNotes` does it, the one reading of a marker the event's
      // details show and edit by as well. The prefilter keeps that off the hot path — almost no
      // description mentions "year" at all, and one regex test is cheaper than building a
      // detached textarea per event per render.
      const rawDescription = event.description || '';
      const summary = event.summary || '';
      const mayCarryMarker = EventAge.mayCarryAgeMarker(rawDescription);
      const yearPattern = getEntitySetting(event._entityId, 'year_pattern', config, event);
      const hasYearPattern = typeof yearPattern === 'string' && yearPattern.length > 0;
      const yearField = EventAge.resolveYearField(
        getEntitySetting(event._entityId, 'year_field', config, event),
      );

      const plainDescription =
        showDescription || (hasYearPattern && yearField === 'description')
          ? FormatUtils.stripHtmlTags(rawDescription)
          : '';

      // Read `year_pattern` before `TextReplace` so a title-based calendar (e.g. Nextcloud's
      // `Anna (1976)`) can both extract the birth year from the raw title and strip `(1976)`
      // with `replace_pattern` before `appendAgeCount` adds `(50)`. The marker is still read on its
      // own, so an explicit `YEAR=` token is left out of the displayed description even when
      // `year_pattern` matched; a year the pattern finds is authoritative, and does not fall
      // through to the marker's even if `resolveAgeCount` suppresses it.
      const marked = mayCarryMarker ? EventAge.splitNotes(rawDescription) : null;
      const birthYear = EventAge.countedFrom(event, () => plainDescription, {
        year_pattern: yearPattern,
        year_field: yearField,
      });

      // The occurrence's own year, not the day the row lands on. With
      // `split_multiday_events: false` an ongoing event's display date is clamped to the
      // window start, which moves every day — so reading the display date would make the
      // count change from one day to the next while the card just sits there.
      const sourceStart = event._gridSource?.start ?? event._sourceStart;
      const occurrenceStart = sourceStart?.dateTime
        ? Zone.parse(sourceStart.dateTime)
        : sourceStart?.date
          ? FormatUtils.parseAllDayDate(sourceStart.date)
          : startDate;
      const ageCount =
        birthYear === null ? null : EventAge.resolveAgeCount(Zone.year(occurrenceStart), birthYear);

      // Per-calendar text replacement (#153, #212). Read once per event and applied to
      // whichever single field it names — one field per block, because two blocks of one
      // calendar both match the same events and each pushes its own copy rather than
      // partitioning them the way two `blocklist`/`allowlist` blocks do.
      //
      // 🚨 **Ordering, which is decided here and not by accident.** Every rewrite runs on
      // the text the card has already finished formatting, so the user's pattern sees what
      // they see:
      //
      // 1. **After `formatLocation`** on a location. The country strip is end-anchored and
      //    does its own trailing-comma cleanup, so running it second would leave it
      //    matching against text a rewrite had already moved the end of.
      // 2. **After `stripHtmlTags` and the age-marker strip** on a description. A pattern
      //    should be written against the words the user typed, not against Google
      //    Calendar's `&nbsp;` and `<br>` or against card syntax the row never shows.
      // 3. **Before `appendAgeCount`** on a title, which `event-age.ts` asked for by issue
      //    number before this existed: a replacement pattern must see the calendar's own
      //    title rather than one the card has already decorated, or an end-anchored pattern
      //    has to tolerate a suffix its author never wrote.
      //
      // Written into the display copy only. Mutating `event` would bake the rewrite into
      // `this.events`, compound it on every render, and change the text the filters read.
      const replacement = TextReplace.resolveTextReplacement(
        getEntitySetting(event._entityId, 'replace_field', config, event),
        getEntitySetting(event._entityId, 'replace_pattern', config, event),
        getEntitySetting(event._entityId, 'replace_with', config, event),
      );

      const replacedSummary = TextReplace.applyTextReplacement(summary, replacement, 'title');

      // #124's count is suppressed on a title the user replaced outright, and on one their
      // pattern emptied. Both say the same thing — this event's own title is not to be
      // shown — and appending to either is the leak #212 asked to be spared: `Busy (50)`
      // announces that the hidden event is a birthday, and a bare `(50)` announces it
      // louder. A title merely *edited* keeps its count, which is the case #153 ex.1 wants:
      // stripping `Birthday of ` off a birthday should still say how old they are.
      //
      // 🚨 **Both sides are trimmed, and each side is trimmed for its own reason.** The
      // right-hand test has to ask the same question `appendAgeCount` asks — it draws a
      // bare count when `summary.trim()` is empty — because any disagreement between the
      // two is a leak by construction, and testing `text === ''` disagreed on precisely
      // the blank-but-not-empty titles an ordinary pattern produces: `Bin Day`
      // minus `[A-Za-z]+` is whitespace, not an empty string, so it suppressed nothing and rendered `(50)`.
      // The left-hand side is trimmed so a title that was *already* only whitespace is not
      // read as a deletion — nothing was taken away from it, so it keeps the bare count an
      // untitled event has always drawn.
      const titleWithheld = EventAge.withholdsCount(summary, replacedSummary);

      // A private entry's events show none of their words (`private-events.ts`): the title is the
      // placeholder, or a whole-field replacement, and no location or description is drawn, a
      // replacement for one included, which the popover shows instead: a row's location and
      // description find their links in the event's own text (`Links.rowLinks`). No age either,
      // which would say it is a birthday.
      const privateText = PrivateEvents.isPrivate(event)
        ? PrivateEvents.privateText(event, event._matchedConfig, language)
        : null;
      const showLocation =
        getEntitySetting(event._entityId, 'show_location', config, event) ?? config.show_location;

      eventsByDay[eventDateKey].events.push({
        summary: privateText
          ? privateText.title
          : ageCount === null || titleWithheld
            ? replacedSummary.text
            : EventAge.appendAgeCount(replacedSummary.text, ageCount),
        location: privateText
          ? ''
          : event._mergedLocations
            ? mergedLocationText(event, event._mergedLocations, config)
            : !showLocation
              ? ''
              : TextReplace.applyTextReplacement(
                  FormatUtils.formatLocation(event.location || '', config.remove_location_country),
                  replacement,
                  'location',
                ).text,
        description:
          !showDescription || privateText
            ? ''
            : TextReplace.applyTextReplacement(
                !marked || marked.year === null
                  ? plainDescription
                  : EventAge.stripAgeMarker(FormatUtils.stripHtmlTags(marked.body)),
                replacement,
                'description',
              ).text,
        start: event.start,
        end: event.end,
        _entityId: event._entityId,
        _entityLabel: getEntityLabel(event._entityId, config, event),
        _matchedConfig: event._matchedConfig,
        // 🚨 This projection is a hand-written field list, and every row passes through it,
        // split segments included, so a stamp omitted here would be dropped between grouping
        // and rendering with nothing to show it went. `satisfies` below makes an omission a
        // `tsc` error; a member left out on purpose goes in `LeftOffDisplayCopy`, with its
        // reason.
        _mergedFrom: event._mergedFrom,
        // Drawn into `location` above for the row; carried on for what the row does not draw,
        // which the popover shows (`EventDetails.displayText`) and a search finds.
        _mergedLocations: event._mergedLocations,
        _source: event._source,
        _isEmptyDay: event._isEmptyDay,
        _isCustomEmptyText: event._isCustomEmptyText,
        _isMultiDaySegment: event._isMultiDaySegment,
        _sourceStart: event._sourceStart,
        _sourceEnd: event._sourceEnd,
        _splitFromTimedEvent: event._splitFromTimedEvent,
        _pastAsWhole: event._pastAsWhole,
        _expiresAt: event._expiresAt,
        _arrival: event._arrival,
        _dayOfEvent: stampsDayOfEvent
          ? (resolveDayOfEvent(event, displayDate) ?? undefined)
          : undefined,
        _gridSegmentStartsEvent: event._gridSegmentStartsEvent,
        _gridSource: event._gridSource,
        _gridBanner: event._gridBanner,
        _privateTitle: privateText?.locked.title || undefined,
        _yearKnown: birthYear !== null || undefined,
        _standsOnce: event._standsOnce,
        _titleWithheld: Boolean(privateText) || titleWithheld || undefined,
      } satisfies Types.EveryMember<Types.CalendarEventData, LeftOffDisplayCopy>);
    });
  }

  const firstDayOfWeek = FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass?.locale);

  Object.values(eventsByDay).forEach((day) => {
    const dayDate = new Date(day.timestamp);

    day.weekNumber = calculateWeekNumberWithMajorityRule(dayDate, config, firstDayOfWeek);

    day.monthNumber = Zone.month(dayDate);
  });

  // A calendar listed more than once has its events in this day put back in the order it sent
  // them, in the places they hold, so the sort below draws events sharing a start as the
  // calendar listed once would, whichever entry kept them, and a card-wide event limit or Skip
  // First Events keeps the same ones after Split This Calendar. A calendar listed once is left
  // exactly as it arrives.
  const entityIds = config.entities.map((entry) =>
    typeof entry === 'string' ? entry : entry.entity,
  );
  const listedTwice = new Set(entityIds.filter((id, at) => entityIds.indexOf(id) !== at));

  Object.values(eventsByDay).forEach((day) => {
    listedTwice.forEach((entityId) => {
      const places = day.events.flatMap((event, at) => (event._entityId === entityId ? [at] : []));
      const own = places
        .map((place) => day.events[place])
        .sort((a, b) => (a._arrival ?? 0) - (b._arrival ?? 0));
      places.forEach((place, at) => (day.events[place] = own[at]));
    });
    day.events.sort((a, b) => {
      const aIsAllDay = !a.start.dateTime;
      const bIsAllDay = !b.start.dateTime;

      if (aIsAllDay && !bIsAllDay) return -1;
      if (!aIsAllDay && bIsAllDay) return 1;

      let aStart, bStart;

      if (aIsAllDay && a.start.date) {
        aStart = FormatUtils.parseAllDayDate(a.start.date).getTime();
      } else {
        aStart = a.start.dateTime ? Zone.parse(a.start.dateTime).getTime() : 0;
      }

      if (bIsAllDay && b.start.date) {
        bStart = FormatUtils.parseAllDayDate(b.start.date).getTime();
      } else {
        bStart = b.start.dateTime ? Zone.parse(b.start.dateTime).getTime() : 0;
      }

      if (aIsAllDay && bIsAllDay && aStart === bStart) {
        const aEntityIndex = getEntityIndex(a._entityId, config);
        const bEntityIndex = getEntityIndex(b._entityId, config);

        if (aEntityIndex !== bEntityIndex) {
          return aEntityIndex - bEntityIndex;
        }

        return (a.summary || '').localeCompare(b.summary || '', undefined, { sensitivity: 'base' });
      }

      return aStart - bStart;
    });
    if (latestFirst) day.events.reverse();
  });

  const effectiveDaysToShow = compactLimitsApply
    ? Math.min(config.compact_days_to_show || config.days_to_show, config.days_to_show)
    : config.days_to_show;

  // Every day with events, in the list's order. Each calendar's cap and then the skip run over
  // all of them, before the day limit, so the skip counts the rows the card would otherwise
  // draw and the day limit counts from the first day left. A cap counts from the top and the
  // day limit keeps a prefix, so capping first keeps exactly what capping the kept days did.
  let days = Object.values(eventsByDay).sort(byDay);

  if (compactLimitsApply) {
    // Counted per entry, by the entry each event was stamped with. `processEvents` stamps every
    // event of one entry with the same object, so the entries of a calendar listed twice count
    // apart. Never looked up in `config.entities`: a new configuration that changes no entry,
    // such as a new title, rebuilds the entries without processing the events again, and the
    // events then hold the entries they were processed with.
    const countsByEntry = new Map<Types.EntityConfig, number>();

    for (const day of days) {
      const filteredEvents: Types.CalendarEventData[] = [];
      for (const event of day.events) {
        const entry = event._matchedConfig;
        const entryMaxEvents = entry?.compact_events_to_show;
        if (
          event._isEmptyDay ||
          !entry ||
          typeof entryMaxEvents !== 'number' ||
          !Number.isFinite(entryMaxEvents)
        ) {
          filteredEvents.push(event);
          continue;
        }
        // A rule's copy counts with the entry it was made from: one cap per entry, whatever look
        // its events took.
        const counted = entryOf(entry);
        const currentCount = countsByEntry.get(counted) ?? 0;
        if (currentCount < entryMaxEvents) {
          filteredEvents.push(event);
          countsByEntry.set(counted, currentCount + 1);
        }
      }
      day.events = filteredEvents;
    }
  }

  // `skip_first_events` leaves out the first rows the card would draw, so a second card
  // continues where a first one with the matching event limit stopped. It stays in force
  // expanded: expanding the second card must not bring the first card's events back. A day
  // the skip empties leaves the card and takes no day slot, and `continueFrom` is the day the
  // list now starts from, before which no empty day is drawn: the day the skip stopped in, or
  // the next date when it stopped at the end of a day.
  let continueFrom: Date | undefined;
  const skip = ViewConfig.appliesToView('skip_first_events', effectiveView)
    ? Math.floor(config.skip_first_events ?? 0)
    : 0;
  if (skip > 0) {
    let left = skip;
    let stoppedIn: Types.EventsByDay | undefined;
    days = days.filter((day) => {
      if (left === 0) return true;
      if (day.events.length > left) {
        day.events = day.events.slice(left);
        left = 0;
        stoppedIn = day;
        return true;
      }
      left -= day.events.length;
      if (day.events.length > 0) stoppedIn = day;
      day.events = [];
      return false;
    });
    if (stoppedIn) {
      const date = new Date(stoppedIn.timestamp);
      const next = stoppedIn.events.length > 0 ? 0 : latestFirst ? -1 : 1;
      continueFrom = Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) + next);
    }
  }

  days = days.slice(0, effectiveDaysToShow || 3);

  if (!expandApplies && !showEmptyDays) {
    days = days.filter(
      (day) => day.events.length > 0 && !(day.events.length === 1 && day.events[0]._isEmptyDay),
    );
  }

  // The `_isEmptyDay` guards below — and the matching term in the filter just above —
  // are inert for every input this function can receive. Empty-day placeholders are
  // synthesized further down, after compaction, so no day reaching this point carries
  // one: both callers pass raw calendar events, never a previous grouping result.
  // Replacing any of these conditions with a thrower leaves the whole suite green.
  //
  // They are kept because the two branches disagree about what should happen if that
  // ordering ever changes: the complete-days branch drops empty days, since they never
  // enter `daysStarted`, while the branch below keeps them and exempts them from the
  // event budget. Deleting them would erase that divergence rather than settle it, so
  // moving placeholder creation ahead of this block stays a deliberate decision with a
  // chosen answer instead of a silent change in what the card renders.
  if (compactLimitsApply) {
    const maxEvents = config.compact_events_to_show;

    if (typeof maxEvents === 'number' && Number.isFinite(maxEvents)) {
      let filteredDays: Types.EventsByDay[] = [];
      let totalEventsShown = 0;

      if (config.compact_events_complete_days) {
        const daysStarted = new Set<string>();

        for (const day of days) {
          if (day.events.length === 1 && day.events[0]._isEmptyDay) {
            continue;
          }

          if (totalEventsShown < maxEvents && day.events.length > 0) {
            const eventsToShow = Math.min(day.events.length, maxEvents - totalEventsShown);

            if (eventsToShow > 0) {
              daysStarted.add(FormatUtils.getLocalDateKey(new Date(day.timestamp)));
              totalEventsShown += eventsToShow;
            }
          }
        }

        filteredDays = days.filter((day) => {
          const dayKey = FormatUtils.getLocalDateKey(new Date(day.timestamp));
          return daysStarted.has(dayKey);
        });
      } else {
        filteredDays = [];

        // The comparisons in this block are early exits, not decisions, and mutating
        // them is unobservable — `totalEventsShown` is incremented by
        // `slice(0, remainingEvents)`, so it reaches `maxEvents` and never exceeds it,
        // which makes `>` false exactly where `>=` is true. Flipping one only stops the
        // loop breaking early; the remaining days then compute `remainingEvents === 0`,
        // push nothing, and the output is byte-identical. `totalEventsShown < maxEvents`
        // above, `eventsToShow > 0`, `remainingEvents > 0` and the break's empty-day
        // exemption are all equivalent for the same reason. Measured over a 1,279-row
        // differential — 5 event layouts x 8 budgets x `show_empty_days` x
        // `compact_events_complete_days` x 4 `compact_days_to_show` x `isExpanded` — at
        // 0 differing rows, against 281 and 42 for two controls in the same block.
        // Worth keeping as a real early exit; **no test can close them, so do not write
        // one.** The `_isEmptyDay` operands are a separate matter: placeholders are
        // created after this block, so that operand is dead today, and the tests in
        // `compact-single-event-days.test.ts` pin the property that outlives the
        // ordering rather than the ordering itself.
        for (const day of days) {
          if (
            totalEventsShown >= maxEvents &&
            !(day.events.length === 1 && day.events[0]._isEmptyDay)
          ) {
            break;
          }

          if (day.events.length === 1 && day.events[0]._isEmptyDay) {
            filteredDays.push(day);
            continue;
          }

          const remainingEvents = maxEvents - totalEventsShown;

          if (remainingEvents > 0 && day.events.length > 0) {
            const limitedDay: Types.EventsByDay = {
              ...day,
              events: day.events.slice(0, remainingEvents),
            };

            filteredDays.push(limitedDay);
            totalEventsShown += limitedDay.events.length;
          }
        }
      }

      days = filteredDays;
    }
  }

  if (!splitsForGrid) stampDayRows(days, effectiveView, config, namesDays === 'eachDay');

  // Today, and only today, when empty days are otherwise hidden and today sits in
  // the window. Absent means the fill below runs exactly as it always has.
  //
  // The window is `days_to_show` from the start date, not `effectiveDaysToShow`: a compact
  // day limit counts days that have events rather than marking out a range of dates, so it
  // says nothing about whether today is one the card covers.
  //
  // Empty means empty before the compact limits ran. They can drop today's events from a
  // collapsed card whose window starts before today, and the fill must not then report a
  // day as free that expanding the card shows is not.
  //
  // Nor is today kept on a day a skip passed over: its events, if it had any, are on the card
  // the skip continues from.
  let emptyToday: Date | undefined;
  if (config.show_empty_today && !showEmptyDays) {
    const today = Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
    const offset = FormatUtils.getCalendarDayDiff(referenceStart, today);
    const hasEvents = Boolean(eventsByDay[FormatUtils.getLocalDateKey(today)]);
    const skippedOver =
      continueFrom !== undefined && (latestFirst ? today > continueFrom : today < continueFrom);
    if (offset >= 0 && offset < config.days_to_show && !hasEvents && !skippedOver) {
      emptyToday = today;
    }
  }

  const eventDayCount = days.length;

  if (showEmptyDays || days.length === 0 || emptyToday) {
    const translations = Localize.getTranslations(language);

    const customEmptyText = config.empty_day_text;
    const hasCustomEmptyText = Boolean(customEmptyText);
    const emptyDayText = customEmptyText || translations.noEvents;

    // Every range starts where the list starts and runs its way: from the window's first day,
    // from its last for a list read latest first, or from the day a skip stopped in
    // (`continueFrom`), held inside the window. Built from local date fields, so a range across
    // a daylight-saving change is still whole days.
    const dayOf = (date: Date, offset = 0) =>
      Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) + offset);
    const windowFirstDay = dayOf(referenceDate);
    const windowLastDay = dayOf(referenceDate, config.days_to_show - 1);
    const listStart = continueFrom
      ? new Date(
          Math.min(
            Math.max(continueFrom.getTime(), windowFirstDay.getTime()),
            windowLastDay.getTime(),
          ),
        )
      : latestFirst
        ? windowLastDay
        : windowFirstDay;

    // How many dates from there the fill covers.
    let span: number;

    if (expandApplies) {
      span = effectiveDaysToShow;
    } else if (days.length === 0) {
      // A card with nothing to show gives one notice, on the day its list starts from.
      span = showEmptyDays ? effectiveDaysToShow : 1;
    } else if (compactLimitsApply && config.compact_events_to_show) {
      // As far as the farthest day the event limit reached.
      const shown = days.map((d) => d.timestamp);
      const farthest = new Date(latestFirst ? Math.min(...shown) : Math.max(...shown));
      span = Math.abs(FormatUtils.getCalendarDayDiff(listStart, farthest)) + 1;
    } else {
      // Everything else pads to the full window, including a compact day limit with no
      // event limit: `effectiveDaysToShow` has already been narrowed to that limit above,
      // so that case needs no branch of its own. It used to have one, whose body was a
      // byte-for-byte copy of this block, which read as a special case while doing nothing
      // a reader could distinguish from the default.
      span = effectiveDaysToShow;
    }

    const farEnd = dayOf(listStart, (latestFirst ? -1 : 1) * (span - 1));
    let startDateForEmptyDays = latestFirst ? farEnd : listStart;
    let endDateForEmptyDays = latestFirst ? listStart : farEnd;
    if (startDateForEmptyDays < windowFirstDay) startDateForEmptyDays = windowFirstDay;
    if (endDateForEmptyDays > windowLastDay) endDateForEmptyDays = windowLastDay;

    // Collapse the range the loop already walks, rather than filling it and then
    // throwing the other days away. A blank card's single start-date row becomes
    // today the same way, when today is the day in range.
    if (emptyToday) {
      startDateForEmptyDays = new Date(emptyToday);
      endDateForEmptyDays = new Date(emptyToday);
    }

    const existingDayKeys = new Set(
      days.map((day) => FormatUtils.getLocalDateKey(new Date(day.timestamp))),
    );

    const allDays: Types.EventsByDay[] = [...days];

    const dayDiff = FormatUtils.getCalendarDayDiff(startDateForEmptyDays, endDateForEmptyDays);

    for (let i = 0; i <= dayDiff; i++) {
      const currentDate = new Date(startDateForEmptyDays);
      Zone.setDate(currentDate, Zone.date(startDateForEmptyDays) + i);

      const dateKey = FormatUtils.getLocalDateKey(currentDate);

      if (!existingDayKeys.has(dateKey)) {
        const weekNumber = calculateWeekNumberWithMajorityRule(currentDate, config, firstDayOfWeek);

        const dayObj: Types.EventsByDay = {
          weekday: translations.daysOfWeek[Zone.day(currentDate)],
          day: Zone.date(currentDate),
          month: translations.months[Zone.month(currentDate)],
          timestamp: currentDate.getTime(),
          events: [
            {
              summary: emptyDayText,
              start: { date: dateKey },
              end: { date: dateKey },
              _entityId: '_empty_day_',
              _isEmptyDay: true,
              _isCustomEmptyText: hasCustomEmptyText,
              location: '',
            },
          ],
          weekNumber,
          monthNumber: Zone.month(currentDate),
        };

        allDays.push(dayObj);
      }
    }

    allDays.sort(byDay);
    days = allDays;
  }

  // The extra day is the empty today just inserted. It does not spend a
  // `days_to_show` slot, so an event day the cap already kept stays kept.
  const addedToday = emptyToday && days.length > eventDayCount ? 1 : 0;
  return days.slice(0, effectiveDaysToShow + addedToday);
}

/**
 * A day holding no event, as grouping makes the days it fills in, for a day the card draws only
 * for its to-dos (spec §4.1).
 *
 * @param date - The day's local midnight
 * @param config - Card configuration, resolved for the view
 * @param language - Card language
 * @param hass - Home Assistant, whose locale decides the week's first day
 * @returns The day
 */
export function emptyDay(
  date: Date,
  config: Types.Config,
  language: string,
  hass?: Pick<Types.Hass, 'locale'> | null,
): Types.EventsByDay {
  const translations = Localize.getTranslations(language);
  return {
    weekday: translations.daysOfWeek[Zone.day(date)],
    day: Zone.date(date),
    month: translations.months[Zone.month(date)],
    timestamp: date.getTime(),
    events: [],
    weekNumber: calculateWeekNumberWithMajorityRule(
      date,
      config,
      FormatUtils.getFirstDayOfWeek(config.first_day_of_week, hass?.locale),
    ),
    monthNumber: Zone.month(date),
  };
}

function getEntityIndex(entityId: string | undefined, config: Types.Config): number {
  if (!entityId) return Number.MAX_SAFE_INTEGER;

  const index = config.entities.findIndex((e) =>
    typeof e === 'string' ? e === entityId : e.entity === entityId,
  );

  return index !== -1 ? index : Number.MAX_SAFE_INTEGER;
}

//-----------------------------------------------------------------------------
// EVENT PROCESSING & FILTERING
//-----------------------------------------------------------------------------

/**
 * Matches fetched events to the card's calendars: each calendar's entries in turn, through
 * their filters, stamped with the entry they matched (`_matchedConfig`) and its label. An
 * event no entry admits is dropped. The card's new event goes through it too, so it is drawn
 * with the entry the saved event will match.
 *
 * @param events - Events as Home Assistant returned them, tagged with their calendar
 * @param config - Card configuration
 * @returns The events the card shows, once per entry that admits each
 */
export function processEvents(
  events: ReadonlyArray<Types.CalendarEventData>,
  config: Types.Config,
): Types.CalendarEventData[] {
  const processedEvents: Types.CalendarEventData[] = [];

  const wellFormed = keepWellFormedEvents(events);
  const arrival = new Map(wellFormed.map((event, at) => [event, at]));

  config.entities.forEach((entityConfig) => {
    const entityId = typeof entityConfig === 'string' ? entityConfig : entityConfig.entity;
    const entityEvents = wellFormed.filter((event) => event._entityId === entityId);
    if (entityEvents.length === 0) return;

    const matchedEvents = filterEventsForEntity(entityEvents, entityConfig, config);

    const decoratedEvents = matchedEvents.map((event) => {
      const decorated: Types.CalendarEventData = {
        ...event,
        // A repaired event already carries the stamp, taken before its end was rewritten.
        _source: event._source ?? sourceEvent(event),
        // The entry as the first rule its title matches leaves it, the entry itself for none.
        _matchedConfig:
          typeof entityConfig === 'object' ? entryForTitle(entityConfig, event.summary) : undefined,
        _arrival: arrival.get(event),
      };
      decorated._entityLabel = getEntityLabel(entityId, config, decorated);
      return decorated;
    });

    processedEvents.push(...decoratedEvents);
  });

  // Multi-day splitting deliberately does NOT happen here. This runs against the
  // raw card config, before the effective view is known, so splitting at this
  // point bakes the top-level `split_multiday_events` into `this.events` and a
  // view-scoped override can never undo it — `column: { split_multiday_events:
  // false }` was silently defeated whenever the top-level value was `true`.
  // `groupEventsByDay` resolves the option per view and splits there instead,
  // which also avoids materializing segments that fall outside the window.
  Logger.debug(`Processed ${processedEvents.length} events after filtering`);
  return processedEvents;
}

//-----------------------------------------------------------------------------
// TITLE RULES
//-----------------------------------------------------------------------------

/**
 * Each rule's expression by its `match` and `words`, compiled once for the page whatever the number
 * of entries, events or repaints; `null` for one that does not compile, reported once.
 */
const ruleExpressions = new Map<string, RegExp | null>();

/** Each entry's copies, one per rule that gives its events a look of their own. */
const ruleCopies = new WeakMap<Types.EntityConfig, Map<Types.TitleRule, Types.EntityConfig>>();

/**
 * The expression a rule's `words` are tested with, built as `allowlist` is (`wordPattern`), or
 * `null` where it does not compile: such a rule is skipped, the rules after it still run, and one
 * console line says so.
 *
 * @param rule - The rule
 * @param entityId - Its calendar, which the console line names
 * @returns The expression, or `null`
 */
function ruleExpression(rule: Types.TitleRule, entityId: string): RegExp | null {
  const key = `${rule.match ?? 'anywhere'}\n${rule.words}`;
  const known = ruleExpressions.get(key);
  if (known !== undefined) return known;
  let compiled: RegExp | null;
  try {
    compiled = wordPattern(rule.words, rule.match);
  } catch (error) {
    compiled = null;
    Logger.warn(
      `${entityId}: the rule for "${rule.words}" is not a pattern the card can read, so it is ` +
        'skipped.',
      error,
    );
  }
  ruleExpressions.set(key, compiled);
  return compiled;
}

/**
 * The entry an event of this title is drawn with: the entry itself, or, where one of its `rules`
 * matches the title, a copy carrying that rule's label and the rule (`_matchedRule`), whose color
 * `resolveAccentColor` reads over the entry's. The first rule that matches decides, whole; what it
 * leaves unset stays the entry's, so a rule that sets nothing keeps the entry's look and stops the
 * rules after it. A private entry's rules do nothing, since a look chosen by the title would say
 * what a private event is about.
 *
 * The same copy for the same entry and rule on every call, so an event keeps one stamp across
 * processing runs and repaints. Every reader of `_matchedConfig` sees the rule's look this way,
 * the merged rows' calendars included; {@link entryOf} leads back to the entry.
 *
 * @param entry - The entry that admitted the event
 * @param title - The event's title as Home Assistant sent it, which `allowlist` reads too
 * @returns The entry to stamp the event with
 */
export function entryForTitle(
  entry: Types.EntityConfig,
  title: string | null | undefined,
): Types.EntityConfig {
  const rules = entry.rules;
  if (!rules || rules.length === 0 || entry.private === true || !title) return entry;
  const rule = rules.find((each) => ruleExpression(each, entry.entity)?.test(title));
  if (!rule || (rule.label === undefined && rule.color === undefined)) return entry;
  let copies = ruleCopies.get(entry);
  if (!copies) {
    copies = new Map();
    ruleCopies.set(entry, copies);
  }
  let copy = copies.get(rule);
  if (!copy) {
    copy = {
      ...entry,
      // The rule's label is read by its shape: the entry's `label_type` would read `mdi:swim` as
      // text on a calendar labeled by text, so it goes with the label it was written for.
      ...(rule.label !== undefined && { label: rule.label, label_type: undefined }),
      _matchedRule: rule,
      _baseEntry: entry,
    };
    copies.set(rule, copy);
  }
  return copy;
}

/**
 * The entry a rule's copy was made from, or the entry itself: what counts an entry's events and
 * places its merged locations.
 *
 * @param entry - An event's matched entry
 * @returns The entry as configured
 */
export function entryOf(entry: Types.EntityConfig): Types.EntityConfig {
  return entry._baseEntry ?? entry;
}

/**
 * Every part an entry's labels can draw: its own label's and each rule's. For the scans that
 * watch the people a label names, since a rule can name one the entry does not.
 *
 * @param entry - An entry under `entities`
 * @returns The parts' values
 */
export function labelsOf(entry: string | Types.EntityConfig): string[] {
  if (typeof entry === 'string') return [];
  return [
    ...Helpers.labelParts(entry.label),
    ...(entry.rules ?? []).flatMap((rule) => Helpers.labelParts(rule.label)),
  ];
}

function processMultiDayEvents(
  events: Types.CalendarEventData[],
  config: Types.Config,
): Types.CalendarEventData[] {
  const result: Types.CalendarEventData[] = [];

  for (const event of events) {
    if (!shouldSplitEvent(event, config)) {
      result.push(event);
      continue;
    }

    if (!isMultiDayEvent(event)) {
      result.push(event);
      continue;
    }

    const segments = splitMultiDayEvent(event);
    result.push(...segments);
  }

  return result;
}

function isMultiDayEvent(event: Types.CalendarEventData): boolean {
  if (!event.start || !event.end) return false;

  if (event.start.date && event.end.date) {
    const startDate = FormatUtils.parseAllDayDate(event.start.date);
    const endDate = FormatUtils.parseAllDayDate(event.end.date);
    Zone.setDate(endDate, Zone.date(endDate) - 1);

    return !Zone.sameDay(startDate, endDate);
  }

  if (event.start.dateTime && event.end.dateTime) {
    const startDate = Zone.parse(event.start.dateTime);
    const endDate = Zone.parse(event.end.dateTime);

    return !Zone.sameDay(startDate, endDate);
  }

  return false;
}

function shouldSplitEvent(event: Types.CalendarEventData, config: Types.Config): boolean {
  if (
    event._entityId &&
    event._matchedConfig &&
    typeof event._matchedConfig.split_multiday_events !== 'undefined'
  ) {
    return event._matchedConfig.split_multiday_events;
  }

  return config.split_multiday_events;
}

/** The local date a row starts on. */
function startDateKey({ start }: Types.CalendarEventData): string {
  return start.dateTime
    ? FormatUtils.getLocalDateKey(Zone.parse(start.dateTime))
    : (start.date ?? '');
}

/** Whether a row's event begins on a date, whichever of its days the row is. */
export const beginsOn = (event: Types.CalendarEventData, date: string): boolean =>
  startDateKey({ ...event, start: event._sourceStart ?? event.start }) === date;

/**
 * Whether an event is drawn on one of its several days alone, as List draws it unless
 * `split_multiday_events` says otherwise.
 *
 * @param event - A source event
 * @param config - Card configuration, resolved for List
 * @returns True for one that stands once
 */
export function standsOnce(event: Types.CalendarEventData, config: Types.Config): boolean {
  return isMultiDayEvent(event) && !shouldSplitEvent(event, config);
}

/**
 * An event that stands once, as a day of it: whole on the day it begins, a day of a split event on a
 * later one, and the dates after that one it may stand on, those its calendar shows.
 *
 * @param event - A row that is no segment
 * @param date - The date it is drawn on
 * @param until - The first date past the page
 * @param hass - Home Assistant, whose country decides the weekend
 * @returns The row and the later dates, or undefined for an event of one day or a segment
 */
export function onceFrom(
  event: Types.CalendarEventData,
  date: string,
  until: string,
  hass?: FormatUtils.WeekendSource | null,
): { row: Types.CalendarEventData; days: string[] } | undefined {
  if (event._isMultiDaySegment || event._isEmptyDay || !isMultiDayEvent(event)) return undefined;
  const segments = splitMultiDayEvent(event);
  const filter = resolveDaysOfWeek(event._matchedConfig);
  const row = segments.find((each) => startDateKey(each) === date);
  return {
    row: startDateKey(event) === date || !row ? event : row,
    days: segments
      .map(startDateKey)
      .filter(
        (day) =>
          day > date &&
          day < until &&
          (!filter || dayPassesWeekFilter(FormatUtils.parseAllDayDate(day), filter, hass)),
      ),
  };
}

function splitMultiDayEvent(event: Types.CalendarEventData): Types.CalendarEventData[] {
  const segments: Types.CalendarEventData[] = [];
  const sourceStart = event._sourceStart ?? event.start;
  const sourceEnd = event._sourceEnd ?? event.end;

  if (event.start.date && event.end.date) {
    const startDate = FormatUtils.parseAllDayDate(event.start.date);
    const endDate = FormatUtils.parseAllDayDate(event.end.date);
    Zone.setDate(endDate, Zone.date(endDate) - 1); // Adjust end date (exclusive in iCal)
    // Compared as dates, not instants. Where the clocks change at midnight, a day whose 00:00
    // does not exist starts at 01:00, and `setDate` keeps that hour on every later day, so an
    // instant comparison against the last day's 00:00 stopped one day short.
    const lastDateStr = FormatUtils.getLocalDateKey(endDate);

    for (
      let date = new Date(startDate);
      FormatUtils.getLocalDateKey(date) <= lastDateStr;
      Zone.setDate(date, Zone.date(date) + 1)
    ) {
      const currentDateStr = FormatUtils.getLocalDateKey(date);

      const nextDate = new Date(date);
      Zone.setDate(nextDate, Zone.date(nextDate) + 1);
      const nextDateStr = FormatUtils.getLocalDateKey(nextDate);

      const segment: Types.CalendarEventData = {
        ...event,
        start: { date: currentDateStr },
        end: { date: nextDateStr },
        _isMultiDaySegment: true,
        _sourceStart: sourceStart,
        _sourceEnd: sourceEnd,
      };

      segments.push(segment);
    }
  } else if (event.start.dateTime && event.end.dateTime) {
    const startDateTime = Zone.parse(event.start.dateTime);
    const endDateTime = Zone.parse(event.end.dateTime);

    // Midnight opens the next date but occupies no time there. Keep a one-day event
    // whole. A day with a repeated 23:xx hour ends after its second pass through it.
    const nextDayStart = Dates.addDays(startDateTime, 1);

    if (nextDayStart < endDateTime) {
      const firstDaySegment: Types.CalendarEventData = {
        ...event,
        start: { dateTime: startDateTime.toISOString() },
        end: { dateTime: new Date(nextDayStart.getTime() - 1).toISOString() },
        _isMultiDaySegment: true,
        _sourceStart: sourceStart,
        _sourceEnd: sourceEnd,
        _splitFromTimedEvent: true,
      };
      segments.push(firstDaySegment);

      const lastDayStart = Dates.startOfDay(endDateTime);

      for (let date = nextDayStart; date < lastDayStart; date = Dates.addDays(date, 1)) {
        const currentDateStr = FormatUtils.getLocalDateKey(date);
        const nextDate = Dates.addDays(date, 1);
        const nextDateStr = FormatUtils.getLocalDateKey(nextDate);

        const middleDaySegment: Types.CalendarEventData = {
          ...event,
          start: { date: currentDateStr },
          end: { date: nextDateStr },
          _isMultiDaySegment: true,
          _sourceStart: sourceStart,
          _sourceEnd: sourceEnd,
          _splitFromTimedEvent: true,
        };

        segments.push(middleDaySegment);
      }

      if (endDateTime > lastDayStart) {
        const lastDaySegment: Types.CalendarEventData = {
          ...event,
          start: { dateTime: lastDayStart.toISOString() },
          end: { dateTime: endDateTime.toISOString() },
          _isMultiDaySegment: true,
          _sourceStart: sourceStart,
          _sourceEnd: sourceEnd,
          _splitFromTimedEvent: true,
        };
        segments.push(lastDaySegment);
      }
    } else {
      segments.push({ ...event });
    }
  }

  return segments;
}

/**
 * Which class of event one calendar contributes.
 *
 * Per-entity first, card-level second — the same precedence `shouldSplitEvent` gives
 * `split_multiday_events`. An unrecognized value resolves to `all` rather than hiding
 * events: a typo should show too much, never too little.
 *
 * 🚨 This is the card's only *processing-time* top-level config read. Every other
 * per-calendar-capable option is applied at render time from the `_matchedConfig` stamp,
 * which is why they need no cache invalidation and this one does. Anything added here
 * must be registered in `PROCESSING_TIME_KEYS` in `config.ts`, or a card-level change to
 * it will render stale until the next refresh.
 *
 * @param entityConfig - The calendar's own settings, where it has any
 * @param config - Current card configuration
 * @returns The event class to keep for that calendar
 */
function resolveEventType(
  entityConfig: Types.EntityConfig | undefined,
  config: Types.Config,
): Types.EventType {
  const configured = entityConfig?.event_type ?? config.event_type;

  return configured === 'timed' || configured === 'all_day' ? configured : 'all';
}

/**
 * Keeps only the requested class of event.
 *
 * All-day-ness is read the way the rest of the card reads it — an event with no
 * `start.dateTime` is all-day — so this agrees with what the row will render rather
 * than with a second opinion about the same event.
 *
 * `timed` and `all_day` are exact complements, which is the property the two-block
 * pattern depends on: the same calendar listed twice, once each way, yields every event
 * exactly once.
 *
 * 🚨 Runs before `processMultiDayEvents`, and must. Splitting rewrites the middle days of
 * a *timed* multi-day event as `start: { date }` segments, which read as all-day — so a
 * filter applied after the split would keep the middle of a three-day meeting under
 * `all_day`.
 *
 * @param events - The calendar's events
 * @param type - Class to keep
 * @returns The surviving events, always a new array
 */
function filterEventsByType(
  events: ReadonlyArray<Types.CalendarEventData>,
  type: Types.EventType,
): Types.CalendarEventData[] {
  if (type === 'all') return [...events];

  const wantAllDay = type === 'all_day';

  return events.filter((event) => !event.start.dateTime === wantAllDay);
}

/**
 * The text one calendar's `blocklist` and `allowlist` are matched against.
 *
 * 🚨 Reads the event as the calendar delivered it, not as the card will draw it. The
 * display copies are made later, in `groupEventsByDay`, where `formatLocation` strips a
 * trailing country name and `stripHtmlTags` flattens the description — and where
 * `show_location: false` blanks the location outright. Filtering the drawn text would let
 * a *display* switch decide which events exist: turning descriptions off would empty the
 * subject of every `description` filter, and an allowlist would silently match nothing.
 *
 * Absent and empty behave alike, and identically to how the title filter has always
 * treated an event with no summary: an allowlist drops it, a blocklist keeps it. That is
 * what makes the two-block pattern an exact partition on any field — every event lands in
 * precisely one of the two blocks, whether or not it carries the field at all.
 *
 * @param event - Event being judged
 * @param field - Field this calendar filters on; unset means the title
 * @returns The text to match, or undefined when the event carries no such field
 */
function filterSubject(
  event: Types.CalendarEventData,
  field: Types.FilterField | undefined,
): string | undefined {
  if (field === 'location') return event.location;
  if (field === 'description') return event.description;

  return event.summary;
}

/** Problems with a calendar's start hours already reported, so one typo warns once. */
const reportedStartWindowProblems = new Set<string>();

/**
 * The hours one calendar's timed events have to start in (`starts_after`, `starts_before`;
 * `utils/start-window.ts` holds the rule), or `undefined` where it keeps them all.
 *
 * A value the card cannot read leaves the calendar unnarrowed, and is reported once per calendar
 * and value: a console line is all a hand-written YAML typo gets, as for `allday_expires_at`, since
 * the editor's time field cannot write one.
 *
 * @param entityConfig - The calendar's own settings
 * @returns The window, or `undefined`
 */
function resolveStartWindow(entityConfig: Types.EntityConfig): StartWindow.StartWindow | undefined {
  const reading = StartWindow.readStartWindow(
    entityConfig.starts_after,
    entityConfig.starts_before,
  );

  for (const problem of reading.problems) {
    const shown =
      problem.kind === 'equal'
        ? problem.value
        : typeof problem.value === 'string'
          ? `"${problem.value}"`
          : String(problem.value);
    const id = `${entityConfig.entity}|${problem.kind}|${problem.kind === 'invalid' ? problem.key : ''}|${shown}`;
    if (reportedStartWindowProblems.has(id)) continue;
    reportedStartWindowProblems.add(id);

    if (problem.kind === 'equal') {
      Logger.warn(
        `${entityConfig.entity}: starts_after and starts_before are both ${shown}, which leaves ` +
          'no hours out. Set two different times to narrow the calendar.',
      );
    } else if (typeof problem.value === 'number') {
      Logger.warn(
        `${entityConfig.entity}: ${problem.key} is the number ${shown}, not a time. Write the time ` +
          `in quotes, as ${problem.key}: '16:00'. The calendar's hours are not narrowed.`,
      );
    } else {
      Logger.warn(
        `${entityConfig.entity}: invalid ${problem.key} value ${shown}, expected a time such as ` +
          `16:00${problem.key === 'starts_before' ? ' or 24:00' : ''}. The calendar's hours are not narrowed.`,
      );
    }
  }

  return reading.window;
}

function filterEventsForEntity(
  events: Types.CalendarEventData[],
  entityConfig: string | Types.EntityConfig,
  config: Types.Config,
): Types.CalendarEventData[] {
  // Defensive rather than reachable: config normalization rewrites every bare entity id
  // into an object long before events are processed, so nothing arrives here as a string.
  // It still filters, so this cannot become the one path that ignores the card.
  if (typeof entityConfig === 'string') {
    return filterEventsByType(events, resolveEventType(undefined, config));
  }

  // Before the pattern filters, and unconditionally — a calendar that carries no settings
  // of its own still has to follow the card-level value.
  let matchedEvents = filterEventsByType(events, resolveEventType(entityConfig, config));

  // The hours the calendar's timed events have to start in (#346). After the event type, since it
  // speaks about timed events alone and an all-day one always passes; and here, before any
  // multi-day splitting, so each event is judged once by its real start. A split middle day reads
  // as all-day, and a split last day as starting at midnight.
  const startWindow = resolveStartWindow(entityConfig);
  if (startWindow) {
    matchedEvents = matchedEvents.filter(
      (event) =>
        !event.start.dateTime ||
        StartWindow.startsInWindow(Zone.parse(event.start.dateTime), startWindow),
    );
  }

  const field = entityConfig.filter_field;
  const match = entityConfig.filter_match;

  // Both run, in this order, and the blocklist judges what the allowlist left. Until v4.2
  // the second test was an `else if`, so naming an allowlist silently retired the
  // blocklist — the combination a user reaches for to say "these, except those" quietly
  // dropped the "except". Two independent passes also stop a half-typed allowlist from
  // disabling a working blocklist, since a pattern that will not compile no longer skips
  // the other list on its way out.
  //
  // Order is immaterial to the result — both are pure predicates over the same set, so
  // `allow AND NOT block` commutes — but it is worth keeping the allowlist first because
  // that is the way the pair reads.
  if (entityConfig.allowlist) {
    try {
      const allowPattern = wordPattern(entityConfig.allowlist, match);
      matchedEvents = matchedEvents.filter((event) => {
        const subject = filterSubject(event, field);
        return Boolean(subject && allowPattern.test(subject));
      });
    } catch (error) {
      Logger.warn(`Invalid allowlist pattern: ${entityConfig.allowlist}`, error);
    }
  }

  if (entityConfig.blocklist) {
    try {
      const blockPattern = wordPattern(entityConfig.blocklist, match);
      matchedEvents = matchedEvents.filter((event) => {
        const subject = filterSubject(event, field);
        return !(subject && blockPattern.test(subject));
      });
    } catch (error) {
      Logger.warn(`Invalid blocklist pattern: ${entityConfig.blocklist}`, error);
    }
  }

  return matchedEvents;
}

/**
 * Whether a `filter_duplicates` value leaves the location out of the signature: both
 * `ignore_location` and `merge_locations` do, and differ only in what the row kept shows.
 *
 * @param value Configured `filter_duplicates`, resolved for the view
 * @returns True where copies match on title, start and end alone
 */
function ignoresLocation(value: Types.Config['filter_duplicates'] | undefined): boolean {
  return (
    value === Constants.DUPLICATES_IGNORE_LOCATION || value === Constants.DUPLICATES_MERGE_LOCATIONS
  );
}

/**
 * The identity `filter_duplicates` compares copies by: the original title, start and end, the
 * location too unless the option is `ignore_location` or `merge_locations`, and whether the copy
 * is private.
 *
 * A private entry's copy (`EntityConfig.private`) is the same event only to another private
 * entry's. Merged with a copy that is not private, a row would put the private calendar's label
 * beside the other calendar's title; and since every step that picks one copy of an event reads
 * this identity (the banner choice, the first eligible copy, the merge), apart they each follow
 * their own calendar's options.
 *
 * @param event Event to identify
 * @param ignoreLocation Whether to leave the location out of the comparison
 * @returns The event's signature
 */
function generateEventSignature(event: Types.CalendarEventData, ignoreLocation = false): string {
  const summary = event.summary || '';
  // Under `ignore_location` every copy reads as having none, so a copy with a location
  // matches one without as readily as one somewhere else.
  const location = ignoreLocation ? '' : event.location || '';

  let timeSignature = '';

  if (event.start.dateTime) {
    const startTime = Zone.parse(event.start.dateTime).getTime();
    const endTime = event.end.dateTime ? Zone.parse(event.end.dateTime).getTime() : 0;
    timeSignature = `${startTime}|${endTime}`;
  } else {
    timeSignature = `${event.start.date || ''}|${event.end.date || ''}`;
  }

  // A tuple, so no title or location can read as another field or as the privacy flag.
  return JSON.stringify([summary, timeSignature, location, PrivateEvents.isPrivate(event)]);
}

//-----------------------------------------------------------------------------
// DATA ACCESS FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Get entity accent color with applied opacity
 *
 * The sentinel adds one step above the existing chain rather than restructuring it: a
 * calendar deferring to Home Assistant uses the color the registry holds, and falls through
 * to whatever it would have rendered anyway when the registry holds none. That fall-through
 * is the common path, not the edge case — Google Calendar is the only integration in core
 * that populates a color, so most calendars have none until someone sets one by hand.
 *
 * @param entityId - The entity ID to find color for
 * @param config - Current card configuration
 * @param opacity - Opacity value (0-100), if omitted returns solid color
 * @param event - Optional event data containing matched configuration
 * @param registryColors - Colors Home Assistant holds, keyed by entity ID
 * @param hass - Connection whose template values are drawn
 * @returns Color string ready for use in CSS with opacity applied if requested
 */
export function getEntityAccentColorWithOpacity(
  entityId: string | undefined,
  config: Types.Config,
  opacity?: number,
  event?: Types.CalendarEventData,
  registryColors?: ReadonlyMap<string, string>,
  hass?: Types.Hass | null,
): string {
  if (!entityId) return 'var(--calendar-card-line-color-vertical)';

  let entityConfig;
  if (event && event._matchedConfig) {
    entityConfig = event._matchedConfig;
  } else {
    entityConfig = config.entities.find(
      (e) =>
        (typeof e === 'string' && e === entityId) ||
        (typeof e === 'object' && e.entity === entityId),
    );
  }

  const baseColor = resolveAccentColor(entityId, config, entityConfig, registryColors, hass);

  if (opacity === undefined || opacity === 0 || isNaN(opacity)) {
    return baseColor;
  }

  return Helpers.convertToRGBA(baseColor, opacity);
}

/**
 * The accent color of one entry of the configuration, resolved from that entry rather than from
 * the first one written for its calendar: a chip that stands for an identity takes one of its
 * entries' colors.
 *
 * @param entry - An entry under `entities`
 * @param config - Current card configuration
 * @param registryColors - Colors Home Assistant holds, keyed by entity ID
 * @param hass - Connection whose template values are drawn
 * @returns The solid color to draw
 */
export function getEntryAccentColor(
  entry: string | Types.EntityConfig,
  config: Types.Config,
  registryColors?: ReadonlyMap<string, string>,
  hass?: Types.Hass | null,
): string {
  const entityId = typeof entry === 'string' ? entry : entry.entity;
  return resolveAccentColor(entityId, config, entry, registryColors, hass);
}

/**
 * Walk the accent-color chain for one calendar.
 *
 * @param entityId - Calendar the event came from
 * @param config - Current card configuration
 * @param entityConfig - That calendar's own settings, where it has any
 * @param registryColors - Colors Home Assistant holds, keyed by entity ID
 * @param hass - Connection whose template values are drawn
 * @returns The color to draw, before any opacity is applied
 */
function resolveAccentColor(
  entityId: string,
  config: Types.Config,
  entityConfig: string | Types.EntityConfig | undefined,
  registryColors?: ReadonlyMap<string, string>,
  hass?: Types.Hass | null,
): string {
  // Under an identity's look, `home-assistant` reads the identity's first source.
  const fromHomeAssistant = registryColors?.get(
    (typeof entityConfig === 'object' ? entityConfig._lookFrom : undefined) ?? entityId,
  );

  // A rule's color, over the calendar's: read as the calendar's own is, and where it draws nothing
  // yet (a template still waiting, Home Assistant holding no color) the calendar's applies.
  const byRule = TemplateValues.colorOf(
    typeof entityConfig === 'object' ? entityConfig._matchedRule?.color : undefined,
    hass,
  );
  if (EntityColors.isEntityColorSentinel(byRule)) {
    if (fromHomeAssistant) return fromHomeAssistant;
  } else if (byRule) {
    return byRule;
  }

  const perCalendar = TemplateValues.colorOf(
    typeof entityConfig === 'string' ? undefined : entityConfig?.accent_color,
    hass,
  );

  if (EntityColors.isEntityColorSentinel(perCalendar)) {
    if (fromHomeAssistant) return fromHomeAssistant;
  } else if (perCalendar) {
    return perCalendar;
  }

  if (EntityColors.isEntityColorSentinel(config.accent_color)) {
    // Nothing to fall back to at this level: the sentinel is occupying the slot the
    // card-wide literal would have held, so the shipped default is the floor.
    return fromHomeAssistant ?? Config.DEFAULT_CONFIG.accent_color;
  }

  // The visual editor can clear a card-wide color to `null`. List and column normally
  // leave event backgrounds transparent, so that malformed value stayed dormant there;
  // grid's non-zero background opacity sends it through `convertToRGBA`, where a null
  // color cannot be parsed. Treat an empty color like the missing per-calendar value
  // above and fall back to the shipped accent.
  return config.accent_color || Config.DEFAULT_CONFIG.accent_color;
}

/**
 * Get entity label from configuration based on entity ID
 *
 * @param entityId - The entity ID to find label for
 * @param config - Current card configuration
 * @param event - Optional event data containing matched configuration
 * @returns The label as written, a single value or a list of parts, or undefined if not set
 */
export function getEntityLabel(
  entityId: string | undefined,
  config: Types.Config,
  event?: Types.CalendarEventData,
): Types.EntityConfig['label'] {
  // The entry an event carries answers first, with or without an entity: a person who holds no
  // calendar or list has a look of her own and no entity to find it under (backlog item 821).
  if (event && event._matchedConfig) {
    return event._matchedConfig.label;
  }

  if (!entityId) return undefined;

  const entityConfig = config.entities.find(
    (e) =>
      (typeof e === 'string' && e === entityId) || (typeof e === 'object' && e.entity === entityId),
  );

  if (!entityConfig || typeof entityConfig === 'string') return undefined;

  return entityConfig.label;
}

/**
 * The label to draw for one calendar, with what Home Assistant holds substituted for the
 * value that stands in for it — its icon for the `home-assistant` sentinel, a person's
 * picture for a `person.…` entity id.
 *
 * 🚨 Render time, deliberately, and this is the one thing about the feature that cannot
 * move. `processEvents` bakes `_entityLabel` into the cached event, so resolving there would
 * freeze whatever icon Home Assistant held at fetch time and leave it frozen until the next
 * refresh — which is precisely the drift #188 was opened about, reintroduced by the fix for
 * it. Resolved here, changing the icon in Home Assistant repaints on its next state update.
 * A person's picture inherits the same property for free: change the photo and the card
 * follows it.
 *
 * A calendar whose icon Home Assistant does not hold falls through to `undefined`, so
 * `renderLabel` draws nothing at all. That is the same nothing an unlabeled calendar draws,
 * rather than an `ha-icon` with no icon in it — which is a sized, empty box that indents the
 * title as though a label were there. It mirrors the colors' own fall-through, where a
 * calendar the registry has no color for renders the color it would have had anyway. A
 * person with no picture, or a `person.…` id naming nobody, falls the same way.
 *
 * Answers for a label that draws one part: a single value, or a list of which one part draws. A
 * list drawing two or more goes through {@link resolveMergedLabels}, which resolves each part as
 * this resolves one, so this returns `undefined` for it, as for no label at all.
 *
 * @param entityId - Calendar the event came from
 * @param config - Current card configuration
 * @param event - Event data carrying the matched per-calendar configuration
 * @param hass - Home Assistant instance, which carries both stand-ins in its state attributes
 * @returns The label to draw, or `undefined` when there is none
 */
export function resolveEntityLabel(
  entityId: string | undefined,
  config: Types.Config,
  event?: Types.CalendarEventData,
  hass?: Types.Hass | null,
): string | undefined {
  const parts = Helpers.labelPartsOf(
    getEntityLabel(entityId, config, event),
    getEntitySetting(entityId, 'label_type', config, event),
  );
  if (parts.length === 1 && !parts[0].tag) {
    return resolveLabelPart(parts[0].value, entityId, config, event, hass);
  }
  const drawn = resolveLabelParts(entityId, config, event, hass);
  return drawn.length === 1 ? drawn[0].value : undefined;
}

/**
 * One part of a calendar's label, resolved as {@link resolveEntityLabel} describes.
 *
 * @param label - The part as written
 * @param entityId - Calendar the event came from
 * @param config - Current card configuration
 * @param event - Event data carrying the matched per-calendar configuration
 * @param hass - Home Assistant instance
 * @returns The part to draw, or `undefined` when Home Assistant holds nothing for it
 */
function resolveLabelPart(
  label: string,
  entityId: string | undefined,
  config: Types.Config,
  event?: Types.CalendarEventData,
  hass?: Types.Hass | null,
): string | undefined {
  const followsIcon = EntityIcons.isEntityIconSentinel(label);
  const followsPerson = PersonPictures.isPersonEntityId(label);

  if (!followsIcon && !followsPerson) return label;

  // An explicit shape outranks either stand-in, so `label_type: text` still renders the words.
  // `getLabelType` reads each as the shape it resolves *to* — the sentinel as an icon, a
  // person as an image — precisely so this is the only way to say otherwise; honoring it
  // here as well is what keeps the two halves telling one story.
  const declared = getEntitySetting(entityId, 'label_type', config, event);
  if (Helpers.isLabelType(declared) && declared !== (followsIcon ? 'icon' : 'image')) {
    return label;
  }

  // 🚨 `label` here, `entityId` one line down, and the two are different entities. The icon
  // belongs to the calendar being labeled, so it is looked up by the calendar's own id; the
  // picture belongs to the *person the label names*, which is a different entity that the
  // calendar knows nothing about. Passing `entityId` to both reads as tidy and finds nothing,
  // because a calendar carries no `entity_picture` — so the failure looks like the option
  // doing nothing rather than like a mix-up.
  return followsPerson
    ? PersonPictures.personPicture(label, hass)
    : EntityIcons.entityIcon(
        getEntitySetting(entityId, '_lookFrom', config, event) ?? entityId,
        hass,
      );
}

/**
 * The text alternative for a calendar's label picture.
 *
 * A picture taken from `label: person.anna` shows whose event it is, which nothing else in
 * the row says, so it is named after that person as Home Assistant holds them. Any other
 * picture is a configured image whose meaning only its author knows, and an empty `alt`
 * marks it as decorative, the way the icon and emoji labels already read: a screen reader
 * then skips it rather than announcing a file name. A missing `alt` was axe's only critical
 * finding on the card.
 *
 * Render time, like `resolveEntityLabel`, so renaming the person in Home Assistant renames
 * the picture with it. For a label that draws one part, as `resolveEntityLabel` answers; each part
 * of a longer list carries its own in {@link resolveLabelParts}.
 *
 * @param entityId - Calendar the event came from
 * @param config - Current card configuration
 * @param event - Event data carrying the matched per-calendar configuration
 * @param hass - Home Assistant instance, which holds the person's name
 * @returns The person's name, or `''`
 */
export function resolveLabelAlt(
  entityId: string | undefined,
  config: Types.Config,
  event?: Types.CalendarEventData,
  hass?: Types.Hass | null,
): string {
  const parts = Helpers.labelParts(getEntityLabel(entityId, config, event));
  if (parts.length === 1) return labelPartAlt(parts[0], hass);
  const drawn = resolveLabelParts(entityId, config, event, hass);
  return drawn.length === 1 ? (drawn[0].alt ?? '') : '';
}

/**
 * The text alternative for one part of a label, as {@link resolveLabelAlt} describes.
 *
 * @param label - The part as written
 * @param hass - Home Assistant instance, which holds the person's name
 * @returns The person's name, or `''`
 */
function labelPartAlt(label: string, hass?: Types.Hass | null): string {
  if (!PersonPictures.isPersonEntityId(label)) return '';
  const name = hass?.states?.[label]?.attributes?.friendly_name;
  return typeof name === 'string' ? name.trim() : '';
}

/**
 * Every part of one calendar's label, each resolved as {@link resolveEntityLabel} resolves a
 * single value and carrying what drawing it needs. A part Home Assistant holds nothing for is
 * left out, as a single value is.
 *
 * @param entityId - Calendar the event came from
 * @param config - Current card configuration
 * @param event - Event data carrying the matched per-calendar configuration
 * @param hass - Home Assistant instance
 * @returns The parts, in the order they are written
 */
export function resolveLabelParts(
  entityId: string | undefined,
  config: Types.Config,
  event?: Types.CalendarEventData,
  hass?: Types.Hass | null,
): Types.ResolvedLabel[] {
  const type = getEntitySetting(entityId, 'label_type', config, event);
  const parts = Helpers.labelPartsOf(getEntityLabel(entityId, config, event), type);
  if (parts.length === 0) return [];

  const iconColor = TemplateValues.colorOf(
    getEntitySetting(entityId, 'label_icon_color', config, event),
    hass,
  );

  return parts.flatMap((part): Types.ResolvedLabel[] => {
    // A tag is words and only ever words: no sentinel or person id inside one is looked up.
    // `label_type: none` draws none, a tag part included.
    if (part.tag) {
      return type === 'none' ? [] : [{ value: part.value, type: 'tag', alt: '', entityId }];
    }
    const value = resolveLabelPart(part.value, entityId, config, event, hass);
    if (!value) return [];
    return [
      {
        value,
        iconColor,
        type,
        alt: labelPartAlt(part.value, hass),
        entityId,
        person: PersonPictures.isPersonEntityId(part.value) ? part.value : undefined,
      },
    ];
  });
}

/**
 * The labels an event's row draws when there are two or more of them: one run of every part of
 * every calendar that contributed a copy of a merged duplicate, or, on any other row, each part
 * of a label written as a list.
 *
 * Returns `undefined` for a row with one label or none, which draws through `resolveEntityLabel`
 * as it always has. That includes a merged row with fewer than two labels to draw, deliberately:
 * a merge involving an unlabeled calendar looks exactly as it would unmerged rather than showing
 * the label of a calendar that did not win.
 *
 * @param event Event to describe, carrying `_mergedFrom` if it is a merged row
 * @param config Card configuration
 * @param hass Home Assistant instance, needed for person pictures and entity icons
 * @returns The labels in drawing order, or `undefined` for a row with fewer than two
 */
export function resolveMergedLabels(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): Types.ResolvedLabel[] | undefined {
  const mergedFrom = event._mergedFrom;
  if (mergedFrom && mergedFrom.length >= 2) {
    const labels: Types.ResolvedLabel[] = [];
    const drawn = new Set<string>();

    for (const calendar of mergedFrom) {
      // Every reader below prefers `_matchedConfig` to walking `entities`, so each calendar is
      // asked through a shim carrying the block that produced *its* copy. Handing them the
      // merged event itself would answer every question with the winning block's values and
      // draw one calendar's label as many times as there are calendars.
      const asContributor: Types.CalendarEventData = {
        ...event,
        _entityId: calendar.entityId,
        _matchedConfig: calendar.config,
      };

      for (const label of resolveLabelParts(calendar.entityId, config, asContributor, hass)) {
        // Deduplicated on the **resolved** value rather than the configured one. Two calendars
        // both set to `home-assistant` are the same config string and may still resolve to two
        // different icons, or to `mdi:calendar` twice — and what the reader sees is the only
        // comparison that answers whether it is the same label.
        if (drawn.has(label.value)) continue;
        drawn.add(label.value);
        labels.push(label);
      }
    }

    if (labels.length > 1) return labels;
  }

  // A tag inside a list carries its shape only on its part, so a row with one draws through the
  // parts as a longer list does.
  const own = resolveLabelParts(event._entityId, config, event, hass);
  return own.length > 1 || own.some((label) => label.type === 'tag') ? own : undefined;
}

/**
 * Get entity-specific setting or fall back to global setting
 *
 * @param entityId - The entity ID to check settings for
 * @param settingName - Name of the setting to retrieve
 * @param config - Current card configuration
 * @param event - Optional event data containing matched configuration
 * @returns The entity-specific setting if available, or undefined if not set
 */
export function getEntitySetting<K extends keyof Types.EntityConfig>(
  entityId: string | undefined,
  settingName: K,
  config: Types.Config,
  event?: Types.CalendarEventData,
): Types.EntityConfig[K] | undefined {
  // As in `getEntityLabel`: the entry an event carries answers, with or without an entity.
  if (event && event._matchedConfig) {
    return event._matchedConfig[settingName];
  }

  if (!entityId) return undefined;

  const entityConfig = config.entities.find(
    (e) =>
      (typeof e === 'string' && e === entityId) || (typeof e === 'object' && e.entity === entityId),
  );

  if (!entityConfig || typeof entityConfig === 'string') return undefined;

  return entityConfig[settingName];
}

/**
 * Check if an event is currently running (started but not yet ended)
 *
 * @param event Calendar event to check
 * @returns True if the event is currently running
 */
export function isEventCurrentlyRunning(event: Types.CalendarEventData): boolean {
  if (!event || event._isEmptyDay) return false;

  const now = new Date();
  const isAllDayEvent = !event.start.dateTime;

  if (isAllDayEvent) return false;

  const startDateTime = event.start.dateTime ? Zone.parse(event.start.dateTime) : null;
  const endDateTime = event.end.dateTime ? Zone.parse(event.end.dateTime) : null;

  if (!startDateTime || !endDateTime) return false;

  return now >= startDateTime && now < endDateTime;
}

/**
 * The next instant at which a timed event starts or ends, after `now`.
 *
 * Those are the instants at which list and column view change with no new data: an event
 * becomes "now", stops being it, or turns past (dimmed, or gone under
 * `show_past_events: false`). So is the next local midnight while a timed event runs through
 * it, where a split event's segments hand over.
 *
 * An all-day event has a boundary of its own only where `allday_expires_at` retires it: gone
 * where past events are hidden, drawn as one where they are shown. Under
 * `split_multiday_events` each day's row retires at that time on its own day, so the next such
 * moment still ahead counts, today's or tomorrow's, not only the last day's. Where the event is
 * drawn unsplit the earlier ones cost a repaint that changes nothing. Its other boundaries are
 * local midnights, which the card repaints for anyway.
 *
 * @param events Events the card holds
 * @param now Instant to measure from, in milliseconds
 * @param config The configuration the events are drawn with, for `allday_expires_at`; without
 *   it all-day events are left out
 * @returns The next boundary in milliseconds, or `null` when no event has one ahead
 */
export function nextEventBoundary(
  events: ReadonlyArray<Types.CalendarEventData>,
  now: number,
  config?: Types.Config,
): number | null {
  let next: number | null = null;
  const today = new Date(now);
  const midnight = Zone.at(Zone.year(today), Zone.month(today), Zone.date(today) + 1).getTime();
  const consider = (at: number): void => {
    if (at > now && (next === null || at < next)) next = at;
  };

  for (const event of events) {
    if (event._isEmptyDay) continue;

    if (config && event.start?.date && event.end?.date) {
      const configured = getEntitySetting(event._entityId, 'allday_expires_at', config, event);
      if (parseTimeOfDay(configured)) {
        const lastDay = FormatUtils.parseAllDayDate(event.end.date);
        Zone.setDate(lastDay, Zone.date(lastDay) - 1);
        const day = FormatUtils.parseAllDayDate(event.start.date);
        const startOfToday = Zone.at(Zone.year(today), Zone.month(today), Zone.date(today));
        if (day < startOfToday) day.setTime(startOfToday.getTime());
        // Today's and tomorrow's: one of them is the next ahead, whatever the hour.
        for (let i = 0; i < 2 && day <= lastDay; i++, Zone.setDate(day, Zone.date(day) + 1)) {
          consider(allDayExpiryInstant(day, configured).getTime());
        }
      }
      continue;
    }

    if (!event.start?.dateTime || !event.end?.dateTime) continue;

    const start = Zone.parse(event.start.dateTime).getTime();
    const end = Zone.parse(event.end.dateTime).getTime();
    // An event running through midnight changes there too when split_multiday_events splits
    // it: one day's segment ends and the next day's begins, though the event does neither.
    const crossings = start < midnight && end > midnight ? [start, end, midnight] : [start, end];
    crossings.forEach(consider);
  }

  return next;
}

/**
 * The stretch of time one rendered row stands for, or `null` when it stands for none.
 *
 * Usually the event's own start and end. A middle day of a timed event split across
 * several is the exception: splitting rewrites it as all-day for the day it occupies, so
 * its slice is that local day.
 */
function progressSlice(event: Types.CalendarEventData): [Date, Date] | null {
  if (event._isEmptyDay) return null;
  if (event.start.dateTime && event.end.dateTime) {
    return [Zone.parse(event.start.dateTime), Zone.parse(event.end.dateTime)];
  }
  if (event._splitFromTimedEvent && event.start.date && event.end.date) {
    return [
      FormatUtils.parseAllDayDate(event.start.date),
      FormatUtils.parseAllDayDate(event.end.date),
    ];
  }
  return null;
}

/**
 * The whole event a row is one day of, when it is a day of a timed event.
 *
 * List and column stamp a split segment with its source start and end; grid keeps its own
 * provenance on `_gridSource`. Anything else, an all-day source included, has no wider span
 * than the row itself.
 */
function progressSource(event: Types.CalendarEventData): [Date, Date] | null {
  const source =
    event._gridSource ??
    (event._splitFromTimedEvent ? { start: event._sourceStart, end: event._sourceEnd } : null);
  const start = source?.start?.dateTime;
  const end = source?.end?.dateTime;
  return start && end ? [Zone.parse(start), Zone.parse(end)] : null;
}

/**
 * Calculate progress percentage for a running event
 *
 * A row shows progress while the part of the event it stands for is under way, and fills
 * over the whole event. So an event split across days draws one bar, on today's row, that
 * only ever grows: the middle day of a three-day event is as far along as the event is,
 * not 0% at midnight, and it shows a bar at all, which it did not while it read as all-day.
 * Rows for the other days of a running event draw none, as before.
 *
 * Deliberately not `isEventCurrentlyRunning`, which also decides the "Now" label: a middle
 * day still reads "All day", and an all-day row is never marked "Now".
 *
 * @param event Calendar event to calculate progress for
 * @returns Progress percentage (0-100) or null if event is not running
 */
export function calculateEventProgress(event: Types.CalendarEventData): number | null {
  const slice = progressSlice(event);
  if (!slice) return null;

  const now = new Date();
  // Written positively: an unparseable date compares false both ways, and must not pass.
  if (!(now >= slice[0] && now < slice[1])) return null;

  const source = progressSource(event);
  const [startDateTime, endDateTime] =
    source && source[1].getTime() > source[0].getTime() ? source : slice;

  const totalDuration = endDateTime.getTime() - startDateTime.getTime();
  const elapsedTime = now.getTime() - startDateTime.getTime();

  const progressPercentage = Math.min(
    100,
    Math.max(0, Math.floor((elapsedTime / totalDuration) * 100)),
  );

  return progressPercentage;
}

/**
 * When the event a row stands for ends, while that row is under way: the whole event's end, as
 * the progress bar fills over the whole event, on the row `calculateEventProgress` fills. Null
 * for any other row. What `show_time_left` counts to.
 *
 * @param event A whole event or one day of one
 * @param now The instant to read it at
 * @returns The end, or null
 */
export function runningEventEnd(
  event: Types.CalendarEventData,
  now: Date = new Date(),
): Date | null {
  const slice = progressSlice(event);
  // Written positively: an unparseable date compares false both ways, and must not pass.
  if (!slice || !(now >= slice[0] && now < slice[1])) return null;
  const source = progressSource(event);
  return source && source[1].getTime() > source[0].getTime() ? source[1] : slice[1];
}

/**
 * Whether the day counter counts this event's days: whether it is a day or more long, as
 * `FormatUtils.fullDaySpan` measures it. Under `show_progress_bar`, a row of such an event
 * draws the counter rather than a bar, which is what the clock repaint asks this for, and no
 * row of one is marked "Now" (`buildEventPresentation`).
 *
 * @param event A whole event or one day of one, as list and column split it
 * @returns True for an event a day or more long
 */
export function countsDays(event: Types.CalendarEventData): boolean {
  return (
    FormatUtils.fullDaySpan(event._sourceStart ?? event.start, event._sourceEnd ?? event.end) !==
    null
  );
}

/**
 * Which of its event's days a list or column row stands for, "Day 2 of 3".
 *
 * A row names the date it is drawn under, so a day of an event split across several names its
 * own, and a row standing for a whole event names the day it is drawn on: its first, or the
 * window's first day for an event that began earlier. A row under a date the event takes up no
 * time on names no day, but is still a row of a counted event, so it draws no progress bar
 * either: the bar's rule, and the clock repaint's, is the event's, not the row's. Grouping draws
 * no such row, since an event ending at a window's first midnight belongs to the day before; the
 * guard stays so a row never reads "Day 4 of 3", which counting from the start would give it.
 *
 * @param event A whole event or one day of one, as list and column split it
 * @param displayDate The date the row is drawn under
 * @returns The day, null where the row names none, and the number of days; or null for an
 *   event shorter than a day
 */
export function resolveDayOfEvent(
  event: Types.CalendarEventData,
  displayDate: Date,
): Types.DayOfEvent | null {
  const span = FormatUtils.fullDaySpan(
    event._sourceStart ?? event.start,
    event._sourceEnd ?? event.end,
  );
  if (!span) return null;

  const day = FormatUtils.getCalendarDayDiff(span.first, displayDate) + 1;

  return { day: day >= 1 && day <= span.days ? day : null, days: span.days };
}

/**
 * Stamp each day of a split event a day or more long with which day it is and what its row says of
 * the event (`Types.DayRow`).
 *
 * Runs once the limits and the skip have settled which rows are drawn, because List's first row of
 * an event is the one that names its end and keeps its details: on a second card that skips the
 * first card's rows, that is the first row the second one draws. First by date, also where the
 * list runs latest first.
 *
 * @param days The days about to be drawn, whose rows are display copies made for this grouping
 * @param view The view drawing them: list or column
 * @param config The configuration they are drawn with
 * @param alone Whether each day is listed by itself, so that none speaks for another
 */
function stampDayRows(
  days: ReadonlyArray<Types.EventsByDay>,
  view: Types.EffectiveView,
  config: Types.Config,
  alone = false,
): void {
  // An event by what its days share and another's do not: the start they were split with, and the
  // entry that drew it, since two entries of one calendar each draw the event whole. Where copies
  // merge, by what they merge by, because a filter such as `days_of_week` can let one calendar's
  // copy stand for one day of a trip and another's for the next.
  const drawn = new Map<unknown, Set<unknown>>();
  const isFirstRow = (event: Types.CalendarEventData): boolean => {
    let source: unknown = event._sourceStart;
    let within: unknown = event._matchedConfig;
    if (config.filter_duplicates) {
      const { summary, location } = event._source ?? event;
      const whole = {
        ...event,
        summary,
        location,
        start: event._sourceStart ?? event.start,
        end: event._sourceEnd ?? event.end,
      };
      source = generateEventSignature(whole, ignoresLocation(config.filter_duplicates));
      within = Lanes.lanesOn(config, view) ? Lanes.eventLaneKey(event, config) : null;
    }
    const seen = drawn.get(source) ?? new Set();
    drawn.set(source, seen);
    if (seen.has(within)) return false;
    seen.add(within);
    return true;
  };

  for (const day of [...days].sort((a, b) => a.timestamp - b.timestamp)) {
    for (const event of day.events) {
      if (!event._isMultiDaySegment) continue;
      const counted = resolveDayOfEvent(event, new Date(day.timestamp));
      if (!counted) continue;
      const row: Types.DayRow =
        view === 'column' || alone
          ? 'column'
          : !isFirstRow(event)
            ? 'later'
            : counted.day === 1
              ? 'start'
              : 'running';
      event._dayOfEvent = { ...counted, row };
    }
  }
}

/**
 * Whether the event a row belongs to has begun: a day of a split event asks about the event,
 * not about its own day, so the third day of a trip under way has begun although its own
 * midnight is still ahead.
 *
 * @param event A whole event or one day of one, as list and column split it
 * @param now The instant to measure against
 * @returns True once the event's start has passed
 */
export function eventHasStarted(event: Types.CalendarEventData, now: Date): boolean {
  const start = event._sourceStart ?? event.start;
  const instant = start?.dateTime
    ? Zone.parse(start.dateTime)
    : start?.date
      ? FormatUtils.parseAllDayDate(start.date)
      : null;

  return instant !== null && instant <= now;
}

//-----------------------------------------------------------------------------
// DATA FETCHING & API FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Fetch calendar events from Home Assistant API
 *
 * All calendars are requested at once, so a load takes as long as the slowest calendar
 * rather than the sum of all of them, and one slow calendar no longer holds back the
 * request of every calendar listed after it. Results are still assembled in config order,
 * so nothing downstream sees a difference.
 *
 * Each calendar is bounded by `CALENDAR_FETCH_TIMEOUT`, its wait for a live subscription's
 * first push and the REST request after it together; REST is always left at least
 * `CALENDAR_REST_RESERVE`. A calendar that does not answer in time counts as failed; its late
 * response, if one ever arrives, is ignored.
 *
 * @param hass Home Assistant instance
 * @param entities Configured calendars; a calendar listed more than once is fetched once
 * @param timeWindow Window to request
 * @param onSettled Told as each calendar answers, before the others have: its events, or
 *   null when it failed
 * @param live Whether a calendar's live subscription may answer in place of a request; the
 *   subscriptions are held until every calendar has answered (`LiveCalendars.lease`)
 * @param stop Ends the wait at once, every calendar still asked counting as failed
 * @returns The events of every calendar that answered, and the ids of those that did not
 */
export async function fetchEvents(
  hass: Types.Hass,
  entities: Array<Types.EntityConfig>,
  timeWindow: { start: Date; end: Date },
  onSettled?: (entityId: string, events: Types.CalendarEventData[] | null) => void,
  live = false,
  stop?: AbortSignal,
): Promise<Pick<Types.EventFetchResult, 'events' | 'failedEntities'>> {
  const entityIds = calendarEntityIds(entities);
  const query = `start=${timeWindow.start.toISOString()}&end=${timeWindow.end.toISOString()}`;
  const release = live ? LiveCalendars.lease(hass, entityIds, timeWindow) : null;

  const outcomes = await Promise.all(
    entityIds
      .map(async (entityId) => {
        const path = `calendars/${entityId}?${query}`;

        const deadline = Date.now() + Constants.TIMING.CALENDAR_FETCH_TIMEOUT;
        try {
          const pushed = release ? await LiveCalendars.load(hass, entityId, timeWindow) : undefined;
          if (pushed) Logger.info(`Using live events for ${entityId}`);
          else Logger.info(`Fetching calendar events with path: ${path}`);
          const events =
            pushed ??
            (await withTimeout(
              hass.callApi('GET', path),
              Math.max(Constants.TIMING.CALENDAR_REST_RESERVE, deadline - Date.now()),
              `${entityId} did not answer within ${Constants.TIMING.CALENDAR_FETCH_TIMEOUT / 1000}s`,
              stop,
            ));

          if (!events || !Array.isArray(events)) {
            Logger.warn(`Invalid response for ${entityId}`);
            return { entityId, events: null };
          }
          if (!pushed) LiveCalendars.announceArrival(entityId, { window: timeWindow, events });

          return {
            entityId,
            events: (events as Types.CalendarEventData[]).map((event) => ({
              ...event,
              _entityId: entityId,
            })),
          };
        } catch (error) {
          if (!stop?.aborted) Logger.error(`Failed to fetch events for ${entityId}:`, error);
          return { entityId, events: null };
        }
      })
      .map((pending) =>
        pending.then((outcome) => {
          onSettled?.(outcome.entityId, outcome.events);
          return outcome;
        }),
      ),
  ).finally(() => release?.(LiveCalendars.REQUEST_LINGER));

  const allEvents: Types.CalendarEventData[] = [];
  const failedEntities: string[] = [];

  for (const outcome of outcomes) {
    if (outcome.events) {
      allEvents.push(...outcome.events);
    } else {
      failedEntities.push(outcome.entityId);
    }
  }

  return { events: allEvents, failedEntities };
}

/**
 * Reject a promise that has not settled within `ms`, or by the time it is no longer wanted.
 *
 * @param promise Promise to bound
 * @param ms Timeout in milliseconds
 * @param message Error message on timeout
 * @param stop Ends the wait at once
 * @returns The promise's own outcome, or a rejection after `ms`
 */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string,
  stop?: AbortSignal,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
    stop?.addEventListener('abort', () => reject(new Error('No longer wanted')), { once: true });
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The window a `start_date` opens, and whether it follows today. Both live in `start-date.ts`,
// which `config/view.ts` can import without this module, and stay reachable here for every
// caller that always read them here.
export { getTimeWindow, startDateFollowsToday };

//-----------------------------------------------------------------------------
// CACHE MANAGEMENT FUNCTIONS
//-----------------------------------------------------------------------------

/**
 * Write a complete cache entry to localStorage.
 *
 * Confirmed by what is read back, not by whether anything is: storage that drops a write
 * without throwing leaves the entry before it readable, and taking that for this one lost
 * the newer entry, so a calendar that had answered empty and then failed was refilled
 * from the older one.
 *
 * @param key Cache key
 * @param entry Entry to store
 * @returns True when this entry, and not an older one, can be read back
 */
function writeCacheEntry(key: string, entry: Types.CacheEntry): boolean {
  try {
    Logger.info(`Caching ${entry.events.length} events`);
    const serialized = JSON.stringify(entry);
    localStorage.setItem(key, serialized);

    return localStorage.getItem(key) === serialized && readCacheEntry(key) !== null;
  } catch (e) {
    Logger.error('Failed to cache calendar events:', e);
    return false;
  }
}

const sweptStores = new WeakSet<Storage>();

/** Take a snapshot of the key list before a reader removes entries from it. */
function eventCacheKeys(storage: Storage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(Constants.CACHE.EVENT_CACHE_KEY_PREFIX)) keys.push(key);
  }
  return keys;
}

/** Sweep once per page, including orphaned entries no current configuration reads. */
function sweepStoredEvents(): void {
  try {
    const storage = localStorage;
    if (sweptStores.has(storage)) return;
    for (const key of eventCacheKeys(storage)) readCacheEntry(key);
    sweptStores.add(storage);
  } catch (error) {
    Logger.warn('Could not sweep cached events:', error);
  }
}

/**
 * Mark every stored window holding a calendar a write may have touched as due, so the next
 * card to draw one fetches it again.
 *
 * Every card on the page refreshes the window it draws after a write, but nothing refreshes a
 * window stored for anything else: home, while the writing card is paged away, or the window
 * of a card on another view or dashboard. Under `refresh_on_navigate: false` a card trusts a
 * fresh entry, so it drew the events from before the write until `refresh_interval` passed.
 * An expired entry is still drawn first, as any stored entry is, while the fetch runs.
 *
 * A request for such a window that is still in flight is marked too: it started before the
 * write, may carry the answer from before it, and would otherwise store that answer as fresh,
 * or hand it to a load that joined it (`isJoinable`). Requests started afterwards, the
 * refreshes for this write among them, are not. Only this copy of the card's requests can be
 * reached: another tab, or a development build beside a release, keeps its own.
 *
 * Paged windows need nothing here, because this tab's page store drops every entry older
 * than a write. Only this version's entries are read, since no other version reads them.
 *
 * @param concerns - Whether the write may have touched any of these calendars
 */
export function expireStoredCalendars(
  concerns: (calendarIds: ReadonlyArray<string>) => boolean,
): void {
  for (const request of inFlightRawFetches.values()) {
    if (request.store === 'persistent' && concerns(request.calendars)) request.expired = true;
  }

  let keys: string[];
  try {
    keys = eventCacheKeys(localStorage).filter((key) => key.endsWith(Constants.VERSION.CURRENT));
  } catch (error) {
    Logger.warn('Could not list cached events:', error);
    return;
  }

  for (const key of keys) {
    const entry = readCacheEntry(key);
    if (!entry || entry.expired || !concerns(entryCalendars(entry))) continue;
    try {
      localStorage.setItem(key, JSON.stringify({ ...entry, expired: true }));
    } catch (error) {
      // An entry that cannot be marked must not stay trusted.
      Logger.warn('Could not expire cached events, removing them:', error);
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }
}

/**
 * The calendars a stored window was fetched for: every one that answered, failed or has
 * events in it. A request records each calendar it asked for in one of the first two.
 *
 * @param entry - Cache entry
 * @returns Calendar entity ids
 */
function entryCalendars(entry: Types.CacheEntry): string[] {
  return [
    ...new Set([
      ...Object.keys(entry.lastSuccess ?? {}),
      ...(entry.failedEntities ?? []),
      ...entry.events.flatMap((event) => (event._entityId ? [event._entityId] : [])),
    ]),
  ];
}

/**
 * Generate a base cache key from configuration
 * The key includes only API payload inputs; presentation and filtering options are
 * reapplied after every cache read.
 *
 * @param instanceId - Component instance ID for uniqueness
 * @param entities - Calendar entities
 * @param daysToShow - Number of days to display
 * @param startDate - Optional start date in YYYY-MM-DD format, ISO format, or the
 *   relative grammar (`start_of_week`, `monday+1w`, …)
 * @param firstDayOfWeek - Resolved numeric first day of week (0 = Sunday), which moves
 *   the window whenever `startDate` uses a week-relative expression. Numeric, not the
 *   raw `first_day_of_week` string: `'system'` resolves to a different weekday per user
 *   profile, so keying on the raw value gave two different windows one cache entry.
 * @param variant Anything else that shapes the window, appended as it is
 *   (`ViewConfig.loadIdentity`); empty where the rest says everything
 * @returns Base cache key
 */
export function getBaseCacheKey(
  instanceId: string,
  entities: Array<string | Types.EntityConfig>,
  daysToShow: number,
  startDate?: string,
  firstDayOfWeek?: number,
  variant = '',
): string {
  const entityIds = entities
    .map((e) => (typeof e === 'string' ? e : e.entity))
    .sort()
    .join('_');

  const normalizedStartDate = Helpers.startDateKeyPart(startDate);

  const startDatePart = normalizedStartDate ? `_${normalizedStartDate}` : '';

  // One rule with the card's query identity, which this key begins with: see the helper.
  const firstDayPart = Helpers.firstDayKeyPart(normalizedStartDate, firstDayOfWeek);

  // The days a window covers depend on the zone; the browser's own adds nothing, as before.
  const zonePart = Zone.key() ? `_${Zone.key()}` : '';

  return `${Constants.CACHE.EVENT_CACHE_KEY_PREFIX}${instanceId}_${entityIds}_${daysToShow}${startDatePart}${firstDayPart}${variant}${zonePart}${Constants.VERSION.CURRENT}`;
}

/**
 * Verify that a parsed cache payload has the shape the render path assumes.
 *
 * @param value Value parsed from localStorage
 * @returns True when the value is a usable cache entry
 */
function isCacheEntryShape(value: unknown): value is Types.CacheEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;

  const candidate = value as Partial<Types.CacheEntry>;

  if (typeof candidate.timestamp !== 'number' || !Number.isFinite(candidate.timestamp))
    return false;
  if (!Array.isArray(candidate.events)) return false;

  return candidate.events.every(
    (event) => typeof event === 'object' && event !== null && !Array.isArray(event),
  );
}

/**
 * Parse and validate a cache entry, however old, as long as it may still be drawn.
 *
 * An entry past its lifetime is kept, because a card that appears draws it while the
 * refetch runs. Only an entry older than `MAX_STALE_HOURS`, or one that is malformed, is
 * removed.
 *
 * @param key Cache key
 * @returns The entry, or null when missing, malformed or too old to draw
 */
export function readCacheEntry(key: string): Types.CacheEntry | null {
  try {
    const item = localStorage.getItem(key);
    if (item === null) return null;

    const parsed: unknown = JSON.parse(item);

    // The cast alone trusted whatever the key held. Anything that survived
    // JSON.parse was treated as an entry, so a stale shape from an older
    // version — or a value written by something else — reached the render path.
    // A string `events` was the worst of them: iterating it yields characters,
    // so the card rendered garbage *and* counted the entry as a hit, which
    // suppressed the refetch that would have repaired it. Reject the entry so
    // the normal miss path refetches instead.
    if (!isCacheEntryShape(parsed)) {
      localStorage.removeItem(key);
      Logger.warn(`Malformed cache entry removed for ${key}`);
      return null;
    }

    const maxStaleMs = Constants.CACHE.MAX_STALE_HOURS * 60 * 60 * 1000;
    if (Date.now() - parsed.timestamp >= maxStaleMs) {
      localStorage.removeItem(key);
      Logger.info(`Cache older than ${Constants.CACHE.MAX_STALE_HOURS}h removed for ${key}`);
      return null;
    }

    return parsed;
  } catch (e) {
    Logger.warn('Cache error:', e);
    try {
      localStorage.removeItem(key);
    } catch {}
    return null;
  }
}

/**
 * Parse and validate a cache entry that is still fresh: within its lifetime, and with no
 * calendar failing past its retry deadline.
 *
 * @param key Cache key
 * @param config Card configuration
 * @returns Valid cache entry, or null when missing, malformed or due for a refetch
 */
export function getValidCacheEntry(key: string, config?: Types.Config): Types.CacheEntry | null {
  const entry = readCacheEntry(key);
  if (!entry) return null;

  if (isEntryDue(entry, config, undefined, Date.now())) {
    Logger.info(`Cache due for a refresh for ${key}`);
    return null;
  }

  return entry;
}

/**
 * Resolve the configured cache duration.
 *
 * @param config Card configuration
 * @returns Cache duration in milliseconds
 */
export function getCacheDuration(config?: Types.Config): number {
  return (config?.refresh_interval || Constants.CACHE.DEFAULT_DATA_REFRESH_MINUTES) * 60 * 1000;
}

//-----------------------------------------------------------------------------
// DATE HANDLING HELPERS
//-----------------------------------------------------------------------------

function getStartDateReference(config: Types.Config, firstDayOfWeek: number): Date {
  if (config.start_date && String(config.start_date).trim() !== '') {
    const timeWindow = getTimeWindow(config.days_to_show, config.start_date, firstDayOfWeek);
    return timeWindow.start;
  }

  const now = new Date();
  return Zone.at(Zone.year(now), Zone.month(now), Zone.date(now));
}

/**
 * Calculate the week number using the majority-day rule.
 *
 * ISO weeks run Monday to Sunday, so a week starting on any other day straddles two of them,
 * and a plain ISO number per day changes on Monday, in the middle of the configured week. Every
 * day of the configured week is therefore given the ISO number of its fourth day, the start
 * plus three: that ISO week holds at least four of the seven days, the majority of them,
 * whichever weekday the week starts on. On a Monday start it is the ISO week itself; on a
 * Sunday start it is the following Monday's; on a Saturday start a week starting Saturday
 * 2 January 2027 is week 1, as five of its days are, where the day's own ISO number said 53.
 *
 * The method is resolved through {@link FormatUtils.resolveWeekNumberMethod} rather than
 * read off the config, because `show_week_numbers: null` hides the number while still
 * computing one, and it computes it as ISO. Branching on the raw value skipped the
 * correction for exactly that case — the one where the rule is the only thing marking the
 * week, so nothing on screen contradicted it (#621).
 *
 * @param date Date to calculate from
 * @param config Card configuration
 * @param firstDayOfWeek First day of the week, where 0 is Sunday
 * @returns Week number adjusted for majority ownership
 */
export function calculateWeekNumberWithMajorityRule(
  date: Date,
  config: Types.Config,
  firstDayOfWeek: number,
): number | null {
  if (FormatUtils.resolveWeekNumberMethod(config.show_week_numbers) === 'iso') {
    const intoWeek = (Zone.day(date) - firstDayOfWeek + 7) % 7;
    // Built from the date's fields, so the step is in calendar days whatever the offset does.
    return FormatUtils.getISOWeekNumber(
      Zone.at(Zone.year(date), Zone.month(date), Zone.date(date) - intoWeek + 3, 12),
    );
  }

  return FormatUtils.getWeekNumber(date, config.show_week_numbers, firstDayOfWeek);
}
