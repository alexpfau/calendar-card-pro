/**
 * Which time zone the card draws in, and loading `zone.js` when it is not the browser's own
 * (backlog item 900, #1496).
 *
 * Home Assistant's profile has a time zone setting: `local` (the default) draws in the browser's
 * zone, `server` in Home Assistant's own. {@link resolveTimeZone} decides between them exactly as
 * Home Assistant's frontend does, so the card's days and times agree with every other card and
 * panel. Where the answer is the zone the browser already runs in, the card needs nothing: `zone.ts`
 * calls the browser's own `Date` methods. Only for another zone is `zone.js` fetched, beside the
 * card and busted with it, as the language files are.
 *
 * {@link SERVER_ZONE} can switch all of that off: while it is off, the card draws in the browser's
 * zone whatever the profile says, and never asks for `zone.js`.
 */

import * as Logger from './logger';
import * as Zone from './zone';
import * as Constants from '../config/constants';
import type * as Types from '../config/types';
import { siblingFileUrl } from '../translations/language-file';
import type { ZoneEngine, ZoneModule } from '../zone/types';

/**
 * Whether the card honors Home Assistant's server-zone setting at all. On since every part of the
 * card reads its days through `zone.ts` (`ZONE_PENDING` is empty, which `tests/zone-lint.test.ts`
 * requires while it is on); tests turn it off to reach the browser-only path. Nothing else writes
 * it.
 */
export const SERVER_ZONE = { enabled: true };

//-----------------------------------------------------------------------------
// RESOLVING
//-----------------------------------------------------------------------------

/**
 * The legacy names ICU reports for zones whose modern names Home Assistant's list holds: the list
 * is exactly ICU's zones with these 19 renamed, so a browser reporting one of them counts as
 * unresolved there.
 */
const LEGACY_ZONE_NAMES: ReadonlySet<string> = new Set([
  'Africa/Asmera',
  'America/Buenos_Aires',
  'America/Catamarca',
  'America/Coral_Harbour',
  'America/Cordoba',
  'America/Godthab',
  'America/Indianapolis',
  'America/Jujuy',
  'America/Louisville',
  'America/Mendoza',
  'Asia/Calcutta',
  'Asia/Katmandu',
  'Asia/Rangoon',
  'Asia/Saigon',
  'Atlantic/Faeroe',
  'Europe/Kiev',
  'Pacific/Enderbury',
  'Pacific/Ponape',
  'Pacific/Truk',
]);

/** The areas of every name in Home Assistant's list. */
const ZONE_AREAS: ReadonlySet<string> = new Set([
  'Africa',
  'America',
  'Antarctica',
  'Arctic',
  'Asia',
  'Atlantic',
  'Australia',
  'Europe',
  'Indian',
  'Pacific',
]);

/**
 * The zone's name as `Intl` resolves it, or undefined for one it does not know.
 *
 * @param zone - A zone name
 * @returns The canonical name
 */
function canonical(zone: string | undefined): string | undefined {
  if (!zone) return undefined;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/**
 * Home Assistant's `isKnownTimeZone`: `UTC`, `Etc/UTC`, or a name in `@vvo/tzdb`'s list. The list
 * itself is not shipped. A browser reports its own zone by `Intl`'s canonical name, never an
 * alias, and those names match the list exactly where they lie in its areas and are not one of
 * the 19 legacy names. `tests/zone-resolver.test.ts` holds this to the list, and names the one
 * kind of input on which the two differ, an alias a browser never reports as its own zone.
 *
 * @param zone - A browser's reported zone
 * @returns Whether Home Assistant counts it as resolved
 */
export function isKnownTimeZone(zone: string | undefined): zone is string {
  if (!zone) return false;
  if (zone === 'UTC' || zone === 'Etc/UTC') return true;
  const area = zone.slice(0, zone.indexOf('/'));
  return ZONE_AREAS.has(area) && !LEGACY_ZONE_NAMES.has(zone) && canonical(zone) !== undefined;
}

/**
 * The browser's own zone as Home Assistant resolves it: the name read before Home Assistant's
 * `Intl` polyfill loaded, else `Intl`'s, whichever it knows first; undefined where it knows neither.
 *
 * @returns The zone
 */
export function resolvedBrowserZone(): string | undefined {
  const native = (globalThis as { __haNativeTimeZone?: string }).__haNativeTimeZone;
  let reported: string | undefined;
  try {
    reported = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    reported = undefined;
  }
  return [native, reported].find(isKnownTimeZone);
}

/**
 * Home Assistant's `resolveTimeZone`, line for line: the browser's zone where the profile says
 * `local` and the browser's zone is known, else the server's. Mirrored from
 * `home-assistant/frontend` `src/common/datetime/resolve-time-zone.ts` at `44cdb2d3`
 * (#55139, 2026-10-21), with `@vvo/tzdb` 6.212.0.
 *
 * @param option - The profile's setting, `local` or `server`
 * @param serverTimeZone - Home Assistant's own zone
 * @returns The zone to draw in
 */
export function resolveTimeZone(option: string, serverTimeZone: string): string {
  const browser = resolvedBrowserZone();
  return option === 'local' && browser ? browser : serverTimeZone;
}

/** The last answer of {@link cardZone}, by everything it read. */
let last: { key: string; zone: string | undefined } | undefined;

/** Zones already reported as unknown to `Intl`, so each is reported once. */
const refused = new Set<string>();

/**
 * The zone the card must draw in, when it is not the browser's own.
 *
 * Undefined while {@link SERVER_ZONE} is off, and wherever the zone resolves to the one the
 * browser runs in (compared by `Intl`'s canonical names, so `Asia/Kathmandu` and ICU's
 * `Asia/Katmandu` agree). Also undefined, with one console line, where `Intl` does not know the
 * resolved zone: Home Assistant would fail to draw it too, and the browser's zone is the card's
 * draw of last resort.
 *
 * Null where it cannot tell yet, with no `hass` or no zone of Home Assistant's in it: a card that
 * has not been handed Home Assistant must not move the zone every card on the page shares.
 *
 * @param hass - Home Assistant
 * @returns A zone name, undefined for the browser's own, or null for no answer yet
 */
export function cardZone(hass: Types.Hass | null | undefined): string | undefined | null {
  if (!SERVER_ZONE.enabled) return undefined;
  const server = hass?.config?.time_zone;
  if (!server) return null;
  const option = hass?.locale?.time_zone ?? 'local';
  const browser = reportedZone();
  const native = (globalThis as { __haNativeTimeZone?: string }).__haNativeTimeZone ?? '';
  const key = [option, server, browser, native].join('\n');
  if (last?.key === key) return last.zone;
  const resolved = resolveTimeZone(option, server);
  const zone = canonical(resolved);
  let answer: string | undefined;
  if (zone === undefined) {
    if (!refused.has(resolved)) {
      refused.add(resolved);
      Logger.error(
        `Home Assistant's time zone '${resolved}' is unknown to this browser, ` +
          "so the card shows the device's time zone.",
      );
    }
    answer = undefined;
  } else {
    // The zone the browser's own `Date` methods run in: the one read before Home Assistant's
    // `Intl` polyfill loaded, where it did, since the polyfill may report a default of its own.
    answer = sameZone(zone, canonical(native || browser)) ? undefined : resolved;
  }
  last = { key, zone: answer };
  return answer;
}

/** The names of UTC, which some engines report as given rather than as one canonical name. */
const UTC_NAMES: ReadonlySet<string> = new Set([
  'UTC',
  'Etc/UTC',
  'UCT',
  'Etc/UCT',
  'Universal',
  'Etc/Universal',
  'Zulu',
  'Etc/Zulu',
  'GMT',
  'Etc/GMT',
  'GMT0',
  'Etc/GMT0',
  'GMT+0',
  'Etc/GMT+0',
  'GMT-0',
  'Etc/GMT-0',
  'Greenwich',
  'Etc/Greenwich',
  '+00:00',
]);

/**
 * Whether two canonical names are one zone. `Intl` gives each zone one name, except that
 * JavaScriptCore keeps UTC's names apart, `UTC` and `Etc/UTC` among them.
 *
 * @param a - A canonical name
 * @param b - Another
 * @returns Whether they are the same zone
 */
function sameZone(a: string, b: string | undefined): boolean {
  return a === b || (b !== undefined && UTC_NAMES.has(a) && UTC_NAMES.has(b));
}

/** The browser's reported zone, by the clock offset and the minute it was read at. */
let reported: { at: string; zone: string } | undefined;

/**
 * The zone `Intl` reports the browser in, read again only when the clock's offset or the minute
 * changes: building a formatter on every `hass` a card is handed costs more than all the rest of
 * {@link cardZone}, and a device changing zone changes its offset, or at worst waits a minute.
 *
 * @returns The zone's name, empty where `Intl` reports none
 */
function reportedZone(): string {
  // The device's own offset, which moves when the device changes zone.
  const at = `${new Date().getTimezoneOffset()}|${Math.floor(Date.now() / 60_000)}`;
  if (reported?.at !== at) {
    let zone: string;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      zone = '';
    }
    reported = { at, zone };
  }
  return reported.zone;
}

//-----------------------------------------------------------------------------
// LOADING
//-----------------------------------------------------------------------------

/**
 * The URL of `zone.js` beside the card, with the card's query. The build rewrites `zone-dev.js` to
 * the production name, as it rewrites the editor's and the to-do file's.
 *
 * @param cardUrl - The card module's own URL (`import.meta.url`)
 * @returns The URL
 */
export function zoneModuleUrl(cardUrl: string): string {
  return siblingFileUrl('./zone-dev.js', cardUrl);
}

/** How `zone.js` is imported; tests pass their own. */
type Importer = (href: string) => Promise<ZoneModule>;

const defaultImporter: Importer = (href) => import(/* @vite-ignore */ href) as Promise<ZoneModule>;

let importer: Importer = defaultImporter;

/**
 * Sets how `zone.js` is imported, and forgets every load. For tests.
 *
 * @param next - The importer, or undefined for the real one
 */
export function setZoneImporter(next: Importer | undefined): void {
  importer = next ?? defaultImporter;
  modules.clear();
  failures.clear();
  engines.clear();
  wanted = undefined;
  pending = Promise.resolve();
  loading = false;
  last = undefined;
  refused.clear();
  generation += 1;
  Zone.use(undefined);
}

const modules = new Map<string, Promise<ZoneModule>>();
/** How many loads of each URL have failed, which a retry's URL counts. */
const failures = new Map<string, number>();
/** One engine per zone, so asking for a zone again keeps the card's days as they are. */
const engines = new Map<string, ZoneEngine>();

/**
 * `zone.js`, loaded once per URL. A failed or refused load is forgotten, so the next ask tries
 * again under a URL of its own (`zone_retry=N`): WebKit, and older Chromium, keep a failed module
 * fetch for the page's life.
 */
function loadModule(cardUrl: string): Promise<ZoneModule> {
  const url = zoneModuleUrl(cardUrl);
  let module = modules.get(url);
  if (!module) {
    const tries = failures.get(url) ?? 0;
    const href = tries ? `${url}${url.includes('?') ? '&' : '?'}zone_retry=${tries}` : url;
    module = importer(href).then((loaded) => {
      if (loaded.VERSION !== Constants.VERSION.CURRENT) {
        throw new Error(`zone.js ${loaded.VERSION} refused`);
      }
      if (typeof loaded.createZoneEngine !== 'function') {
        throw new Error('zone.js has no engine');
      }
      return loaded;
    });
    module.catch(() => {
      modules.delete(url);
      failures.set(url, tries + 1);
    });
    modules.set(url, module);
  }
  return module;
}

/** The zone last asked for; undefined for the browser's own. */
let wanted: string | undefined;
/** Bumped on every new ask, so a load that settles after a later ask is dropped. */
let generation = 0;
/** Settles once the last ask has been dealt with. */
let pending: Promise<void> = Promise.resolve();
/** Whether `zone.js` is loading for the last ask. */
let loading = false;

/**
 * Asks for the card to draw in a zone: the browser's own at once, another once `zone.js` has
 * loaded. Only the last ask counts, so `local → server (loading) → local` ends on local. A load
 * that fails leaves the card in the browser's zone, with one console line naming the file, and is
 * tried again when another zone is asked for, or the page is loaded again: asking for the same
 * one on every `hass` must not fetch the file on every `hass`.
 *
 * @param zone - From {@link cardZone}
 * @param cardUrl - The card module's own URL
 * @returns Settles once this ask has been dealt with; never rejects
 */
export function wantZone(
  zone: string | undefined,
  cardUrl: string = import.meta.url,
): Promise<void> {
  if (zone === wanted) return pending;
  wanted = zone;
  const ask = ++generation;
  loading = false;
  if (zone === undefined) {
    Zone.use(undefined);
    pending = Promise.resolve();
    return pending;
  }
  const kept = engines.get(zone);
  if (kept) {
    Zone.use(kept);
    pending = Promise.resolve();
    return pending;
  }
  loading = true;
  pending = loadModule(cardUrl)
    .then((module) => {
      if (ask !== generation) return;
      const engine = module.createZoneEngine(zone);
      if (!engine) throw new Error(`zone.js does not know '${zone}'`);
      engines.set(zone, engine);
      Zone.use(engine);
    })
    .catch((error: unknown) => {
      if (ask !== generation) return;
      Zone.use(undefined);
      const detail = error instanceof Error ? error.message : String(error);
      Logger.error(
        `The card could not load its time zone file (${detail}), so it shows the device's ` +
          `time zone. Reinstalling the card in HACS restores ${zoneModuleUrl(cardUrl).split('?')[0]}`,
      );
    })
    .finally(() => {
      if (ask === generation) loading = false;
    });
  return pending;
}

/**
 * Whether the zone last asked for is dealt with: in use, or refused and the browser's used instead.
 *
 * @returns False only while `zone.js` is still loading for it
 */
export function zoneReady(): boolean {
  return !loading;
}

/**
 * The zone last asked for, which a first draw's wait compares with the one it waits for.
 *
 * @returns A zone name, or undefined for the browser's own
 */
export function zoneWanted(): string | undefined {
  return wanted;
}
