/**
 * A card asking for its time zone (backlog item 900): its first draw waits for `zone.js` as it
 * waits for its language file, never longer than the one hold, and never for a zone no longer
 * asked for; a failed load ends the wait at once; a card not yet handed Home Assistant moves
 * nothing; and every card draws again when the zone the page shares changes. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as Zone from '../src/utils/zone';
import { SERVER_ZONE, setZoneImporter } from '../src/utils/zone-loader';
import * as ZoneModule from '../src/zone/index';

/** The switch as it ships, which each test leaves it as. */
const SHIPPED = SERVER_ZONE.enabled;

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  hasUpdated: boolean;
};

const ANNA = 'calendar.anna';

/** Home Assistant whose profile asks for the server's zone, Berlin, from this UTC browser. */
function home(time_zone: 'server' | 'local'): Types.Hass {
  return {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } } },
    locale: { language: 'en', time_format: '24', time_zone },
    language: 'en',
    config: { time_zone: 'Europe/Berlin', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

function card(hass?: Types.Hass): Card {
  const element = document.createElement('calendar-card-pro-dev') as Card;
  element.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA] });
  if (hass) element.hass = hass;
  return element;
}

/** `zone.js`, held back until the test lets it in, or turned away. */
function held() {
  let release: () => void = () => {};
  let refuse: () => void = () => {};
  const importer = vi.fn(
    () =>
      new Promise<typeof ZoneModule>((resolve, reject) => {
        release = () => resolve(ZoneModule);
        refuse = () => reject(new Error('offline'));
      }),
  );
  setZoneImporter(importer);
  return { importer, release: () => release(), refuse: () => refuse() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  SERVER_ZONE.enabled = true;
  setZoneImporter(undefined);
});

afterEach(() => {
  document.body.replaceChildren();
  SERVER_ZONE.enabled = SHIPPED;
  setZoneImporter(undefined);
  vi.useRealTimers();
});

describe('a card asking for a zone other than the browser’s', () => {
  it('waits for zone.js, then draws in its zone', async () => {
    const { importer, release } = held();
    const element = card(home('server'));
    document.body.appendChild(element);
    await settle([]);
    expect(element.hasUpdated).toBe(false);
    expect(importer).toHaveBeenCalledOnce();
    release();
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
    expect(Zone.key()).toBe('Europe/Berlin');
  });

  it('draws at once when zone.js fails, fetching it once', async () => {
    const { importer, refuse } = held();
    const element = card(home('server'));
    document.body.appendChild(element);
    await settle([]);
    refuse();
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
    expect(Zone.key()).toBe('');
    element.hass = { ...home('server') };
    await settle([element]);
    expect(importer).toHaveBeenCalledOnce();
  });

  it('waits no longer than the hold', async () => {
    held();
    const element = card(home('server'));
    document.body.appendChild(element);
    await settle([]);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD - 1);
    expect(element.hasUpdated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
  });

  it('stops waiting once the profile asks for the browser’s zone again', async () => {
    held();
    const element = card(home('server'));
    document.body.appendChild(element);
    await settle([]);
    expect(element.hasUpdated).toBe(false);
    element.hass = home('local');
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
    expect(Zone.key()).toBe('');
  });

  it('draws again when the zone arrives after its first draw', async () => {
    const { release } = held();
    const element = card(home('server'));
    document.body.appendChild(element);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FIRST_PAINT_HOLD);
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
    const redraw = vi.spyOn(element as unknown as { requestUpdate(): void }, 'requestUpdate');
    release();
    await settle([element]);
    expect(Zone.key()).toBe('Europe/Berlin');
    expect(redraw).toHaveBeenCalled();
  });

  it('is not moved back by a card not yet handed Home Assistant', async () => {
    const { release } = held();
    const first = card(home('server'));
    document.body.appendChild(first);
    release();
    await settle([first]);
    expect(Zone.key()).toBe('Europe/Berlin');
    const second = card();
    document.body.appendChild(second);
    await settle([second]);
    expect(Zone.key()).toBe('Europe/Berlin');
  });
});

describe('a card whose zone is the browser’s, with the switch on', () => {
  it.each([
    ['the server’s zone, named as the browser names it', 'server', 'UTC'],
    ['the server’s zone, under another name', 'server', 'Etc/UTC'],
    ['the browser’s zone by setting', 'local', 'Europe/Berlin'],
  ] as const)('never asks for zone.js: %s', async (_case, option, server) => {
    const importer = vi.fn(() => Promise.resolve(ZoneModule));
    setZoneImporter(importer);
    const hass = home(option);
    const element = card({ ...hass, config: { ...hass.config, time_zone: server } } as Types.Hass);
    document.body.appendChild(element);
    await settle([element]);
    expect(element.hasUpdated).toBe(true);
    expect(importer).not.toHaveBeenCalled();
    expect(Zone.key()).toBe('');
  });
});
