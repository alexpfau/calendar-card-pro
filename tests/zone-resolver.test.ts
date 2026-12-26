/**
 * Which time zone the card draws in (backlog item 900): Home Assistant's resolver, mirrored, and
 * the switch that keeps the server's zone off until the feature is complete.
 *
 * Home Assistant counts a browser's zone as known by looking it up in `@vvo/tzdb`'s list of 418
 * names. The card does not ship the list; it checks the area and 19 legacy names instead
 * (`isKnownTimeZone`). This file holds the two to each other over every name a browser can report
 * as its own zone, and names in code the one kind of name on which they differ.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import tzdb from './fixtures/tzdb-time-zones-names.json';
import type * as Types from '../src/config/types';
import * as Zone from '../src/utils/zone';
import {
  SERVER_ZONE,
  cardZone,
  isKnownTimeZone,
  resolveTimeZone,
  setZoneImporter,
  wantZone,
  zoneModuleUrl,
  zoneReady,
} from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

/** The switch as it ships, which each test leaves it as. */
const SHIPPED = SERVER_ZONE.enabled;

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));

const LIST: ReadonlySet<string> = new Set(tzdb.names);

/** Every zone `Intl` lists; newer than the `lib` this repository compiles against. */
const intlZones = (): string[] =>
  (Intl as unknown as { supportedValuesOf(key: 'timeZone'): string[] }).supportedValuesOf(
    'timeZone',
  );

/** Home Assistant's own check, on the list itself. */
const listKnows = (zone: string): boolean => zone === 'UTC' || zone === 'Etc/UTC' || LIST.has(zone);

/** A browser's report of a zone it runs in: `Intl`'s canonical name, as probed under Node. */
const reportedAs = (zone: string): string => {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } finally {
    process.env.TZ = before;
  }
};

/** In-area aliases: names `Intl` accepts and the list lacks, which no browser reports as its own. */
const IN_AREA_ALIASES = [
  'Australia/ACT',
  'Europe/Belfast',
  'America/Fort_Wayne',
  'Asia/Ujung_Pandang',
];

describe('isKnownTimeZone, against the list Home Assistant checks', () => {
  it('agrees on every zone Intl lists', () => {
    const zones = intlZones();
    expect(zones.length).toBeGreaterThan(400);
    expect(zones.filter((zone) => isKnownTimeZone(zone) !== listKnows(zone))).toEqual([]);
  });

  it('agrees on every name in the list', () => {
    expect([...LIST].filter((zone) => !isKnownTimeZone(zone))).toEqual([]);
  });

  it('agrees on the fixed-offset zones, offsets and names outside the areas', () => {
    const names = [
      ...Array.from({ length: 27 }, (_, i) => `Etc/GMT${i < 14 ? `-${i + 1}` : `+${i - 13}`}`),
      'Etc/GMT',
      'GMT',
      'UTC',
      'Etc/UTC',
      '+00:00',
      '-05:00',
      'US/Eastern',
      'Canada/Eastern',
      'EST5EDT',
      '',
      'Mars/Olympus_Mons',
    ];
    expect(names.filter((zone) => isKnownTimeZone(zone) !== listKnows(zone))).toEqual([]);
  });

  it('agrees on what a browser reports as its own zone, alias or not', () => {
    const set = ['US/Eastern', 'Canada/Eastern', 'GMT', 'Etc/GMT+5', ...IN_AREA_ALIASES];
    const reported = set.map(reportedAs);
    expect(reported.filter((zone) => isKnownTimeZone(zone) !== listKnows(zone))).toEqual([]);
  });

  it('differs only on an in-area alias, which a browser reports by its canonical name', () => {
    for (const alias of IN_AREA_ALIASES) {
      expect(isKnownTimeZone(alias)).toBe(true);
      expect(listKnows(alias)).toBe(false);
      expect(reportedAs(alias)).not.toBe(alias);
    }
  });
});

describe('resolveTimeZone', () => {
  afterEach(() => {
    delete (globalThis as { __haNativeTimeZone?: string }).__haNativeTimeZone;
  });

  it("is the browser's zone on local where the browser's zone is known, else the server's", () => {
    // `unit` runs under UTC, which Home Assistant knows.
    expect(resolveTimeZone('local', 'Europe/Berlin')).toBe('UTC');
    expect(resolveTimeZone('server', 'Europe/Berlin')).toBe('Europe/Berlin');
  });

  it('reads the name taken before Home Assistant polyfilled Intl first', () => {
    (globalThis as { __haNativeTimeZone?: string }).__haNativeTimeZone = 'Asia/Kolkata';
    expect(resolveTimeZone('local', 'Europe/Berlin')).toBe('Asia/Kolkata');
  });

  it('falls back to the server where the browser reports a name Home Assistant does not know', () => {
    const before = process.env.TZ;
    process.env.TZ = 'Asia/Calcutta';
    try {
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Asia/Calcutta');
      expect(resolveTimeZone('local', 'Europe/Berlin')).toBe('Europe/Berlin');
    } finally {
      process.env.TZ = before;
    }
  });
});

const hass = (time_zone: string | undefined, server: string | undefined): Types.Hass =>
  ({ locale: { language: 'en', time_zone }, config: { time_zone: server } }) as Types.Hass;

describe('cardZone', () => {
  beforeEach(() => {
    SERVER_ZONE.enabled = true;
    setZoneImporter(undefined);
  });
  afterEach(() => {
    SERVER_ZONE.enabled = SHIPPED;
    setZoneImporter(undefined);
  });

  it("reads nothing and asks for the browser's zone while switched off", () => {
    SERVER_ZONE.enabled = false;
    setZoneImporter(undefined);
    const read: string[] = [];
    const watched = new Proxy(hass('server', 'Europe/Berlin'), {
      get: (target, key) => {
        read.push(String(key));
        return Reflect.get(target, key);
      },
    });
    expect(cardZone(watched)).toBeUndefined();
    expect(read).toEqual([]);
  });

  it("asks for the server's zone only where it is not the browser's", () => {
    expect(cardZone(hass('server', 'Europe/Berlin'))).toBe('Europe/Berlin');
    expect(cardZone(hass('server', 'Etc/UTC'))).toBeUndefined();
    expect(cardZone(hass('local', 'Europe/Berlin'))).toBeUndefined();
    expect(cardZone(hass(undefined, 'Europe/Berlin'))).toBeUndefined();
  });

  it('has no answer without a zone of Home Assistant’s, so it moves nothing', () => {
    expect(cardZone(hass('server', undefined))).toBeNull();
    expect(cardZone(undefined)).toBeNull();
  });

  it('takes the name read before the polyfill as the zone the browser runs in', () => {
    // A polyfill that could not learn the device's zone reports its own default, this UTC; the
    // browser's `Date` runs in the zone Home Assistant read before it loaded.
    const native = globalThis as { __haNativeTimeZone?: string };
    try {
      expect(cardZone(hass('local', 'Europe/Berlin'))).toBeUndefined();
      expect(cardZone(hass('server', 'UTC'))).toBeUndefined();
      native.__haNativeTimeZone = 'America/New_York';
      expect(cardZone(hass('local', 'Europe/Berlin'))).toBeUndefined();
      expect(cardZone(hass('server', 'UTC'))).toBe('UTC');
      expect(cardZone(hass('server', 'America/New_York'))).toBeUndefined();
    } finally {
      delete native.__haNativeTimeZone;
    }
  });

  it('builds no formatter for a hass whose zone settings are unchanged', () => {
    expect(cardZone(hass('local', 'Europe/Berlin'))).toBeUndefined();
    const built = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      for (let update = 0; update < 5; update++) {
        expect(cardZone(hass('local', 'Europe/Berlin'))).toBeUndefined();
      }
      expect(built).not.toHaveBeenCalled();
    } finally {
      built.mockRestore();
    }
  });

  it("takes UTC's names as one zone, which some engines report apart", () => {
    const format = Intl.DateTimeFormat;
    // JavaScriptCore reports `Etc/UTC` as given, where V8 reports `UTC`.
    const keepsNames = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (
      locales?: string | string[],
      options?: Intl.DateTimeFormatOptions,
    ) {
      const real = new format(locales, options);
      const given = options?.timeZone;
      return Object.assign(Object.create(real) as Intl.DateTimeFormat, {
        resolvedOptions: () => ({
          ...real.resolvedOptions(),
          ...(given ? { timeZone: given } : {}),
        }),
      });
    } as unknown as typeof Intl.DateTimeFormat);
    try {
      expect(cardZone(hass('server', 'Etc/UTC'))).toBeUndefined();
      expect(cardZone(hass('server', 'Etc/Universal'))).toBeUndefined();
      expect(cardZone(hass('server', 'Europe/Berlin'))).toBe('Europe/Berlin');
    } finally {
      keepsNames.mockRestore();
    }
  });

  it('compares canonical names, so an alias of the browser zone takes the browser path', () => {
    const before = process.env.TZ;
    process.env.TZ = 'Asia/Kathmandu';
    try {
      expect(cardZone(hass('server', 'Asia/Katmandu'))).toBeUndefined();
      expect(cardZone(hass('server', 'Asia/Kathmandu'))).toBeUndefined();
    } finally {
      process.env.TZ = before;
    }
  });

  it("draws in the browser's zone where Intl does not know the server's", () => {
    expect(cardZone(hass('server', 'Mars/Olympus_Mons'))).toBeUndefined();
  });
});

describe('wantZone', () => {
  const cardUrl = 'https://ha.local/hacsfiles/calendar-card-pro/calendar-card-pro-dev.js?hacstag=7';

  beforeEach(() => setZoneImporter(undefined));
  afterEach(() => setZoneImporter(undefined));

  it('loads zone.js beside the card, with its query, and draws in the zone', async () => {
    const asked: string[] = [];
    setZoneImporter((href) => {
      asked.push(href);
      return Promise.resolve(ZoneModule);
    });
    await wantZone('Asia/Kathmandu', cardUrl);
    expect(asked).toEqual(['https://ha.local/hacsfiles/calendar-card-pro/zone-dev.js?hacstag=7']);
    expect(zoneModuleUrl(cardUrl)).toBe(asked[0]);
    expect(Zone.key()).toBe(
      new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kathmandu' }).resolvedOptions().timeZone,
    );
    await wantZone(undefined, cardUrl);
    expect(Zone.key()).toBe('');
  });

  it('drops a load that settles after a later ask', async () => {
    let release: (module: typeof ZoneModule) => void = () => {};
    setZoneImporter(() => new Promise((resolve) => (release = resolve)));
    const first = wantZone('Asia/Kathmandu', cardUrl);
    await wantZone(undefined, cardUrl);
    release(ZoneModule);
    await first;
    expect(Zone.key()).toBe('');
  });

  it('settles a failed load, without fetching again for the same zone, and retries for another', async () => {
    const asked: string[] = [];
    setZoneImporter((href) => {
      asked.push(href);
      return Promise.reject(new Error('offline'));
    });
    await wantZone('Asia/Kathmandu', cardUrl);
    expect(zoneReady()).toBe(true);
    expect(Zone.key()).toBe('');
    await wantZone('Asia/Kathmandu', cardUrl);
    expect(asked).toHaveLength(1);
    await wantZone('Europe/Berlin', cardUrl);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('zone_retry=1');
  });

  it('is not ready while the load for the last ask is under way', async () => {
    let release: (module: typeof ZoneModule) => void = () => {};
    setZoneImporter(() => new Promise((resolve) => (release = resolve)));
    const load = wantZone('Asia/Kathmandu', cardUrl);
    expect(zoneReady()).toBe(false);
    release(ZoneModule);
    await load;
    expect(zoneReady()).toBe(true);
  });

  it("refuses a zone.js without its engine and stays on the browser's zone, never rejecting", async () => {
    setZoneImporter(() =>
      Promise.resolve({ VERSION: ZoneModule.VERSION } as unknown as typeof ZoneModule),
    );
    await expect(wantZone('Asia/Kathmandu', cardUrl)).resolves.toBeUndefined();
    expect(Zone.key()).toBe('');
    expect(zoneReady()).toBe(true);
  });

  it("refuses a zone.js of another version, stays on the browser's zone, and retries afresh", async () => {
    const asked: string[] = [];
    setZoneImporter((href) => {
      asked.push(href);
      return Promise.resolve({ ...ZoneModule, VERSION: 'v0.0.0' });
    });
    await wantZone('Asia/Kathmandu', cardUrl);
    expect(Zone.key()).toBe('');
    await wantZone(undefined, cardUrl);
    await wantZone('Asia/Kathmandu', cardUrl);
    expect(asked[1]).toContain('zone_retry=1');
  });
});
