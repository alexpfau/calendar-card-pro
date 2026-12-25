/**
 * The calendar filter's hidden calendars, kept in step across the tabs of one browser.
 *
 * Every tab shares the one `localStorage` entry, but a tab holds its hidden set in memory and
 * writes the whole set on every press. So a tab that missed a reset made in another wrote the
 * reset-away calendars straight back the next time someone pressed a chip in it, and the reset
 * tab came back from a reload with them hidden again. A card now takes up another tab's write
 * as it happens (`storage`), and reads the entry again whenever it may have missed one: when it
 * is attached again, and when its tab comes back.
 *
 * happy-dom delivers a dispatched `StorageEvent` but, like a browser, fires none for a write in
 * its own window, so the other tab is played here by writing the entry and dispatching the event
 * a browser would deliver.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import {
  CHOICES_KEY,
  choiceKey,
  forgetAll,
  readHidden,
  writeHidden,
  writeView,
} from './helpers/device-choice';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const NOW = new Date(Date.UTC(2026, 5, 17, 10, 0));

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

/** The filter's key for each calendar's profile, named for the calendar's object id. */
const ANNA_KEY = 'profile:anna';
const BEN_KEY = 'profile:ben';

const HELD: Record<string, Types.CalendarEventData[]> = {
  [ANNA]: [
    {
      summary: 'Dentist',
      uid: 'dentist',
      start: { dateTime: '2026-06-17T15:00:00.000Z' },
      end: { dateTime: '2026-06-17T16:00:00.000Z' },
    },
  ],
  [BEN]: [
    {
      summary: 'Football',
      uid: 'football',
      start: { dateTime: '2026-06-17T18:00:00.000Z' },
      end: { dateTime: '2026-06-17T19:00:00.000Z' },
    },
  ],
};

const CONFIG = buildConfig({
  entities: [ANNA, BEN],
  days_to_show: 3,
  toolbar: {
    show: true,
    legend: 'chips',
    navigation: false,
    reset: false,
    view_switcher: false,
    add_event: false,
    refresh: false,
  },
});

/** What the card keys its device's choices by: its configuration in v8's shape. */
const FINGERPRINT = choiceKey(CONFIG);

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  readonly updateComplete: Promise<boolean>;
}

class NoResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const originalResizeObserver = globalThis.ResizeObserver;

const callApi = vi.fn(async (_method: string, path: string) => {
  return HELD[path.split('?')[0].replace('calendars/', '')] ?? [];
});

const HASS = {
  states: Object.fromEntries(
    [ANNA, BEN].map((id) => [
      id,
      { entity_id: id, state: 'off', attributes: { supported_features: 7 } },
    ]),
  ),
  locale: { language: 'en' },
  callApi,
  localize: (key: string) => key,
};

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(CONFIG);
  card.hass = HASS;
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/** The calendars a card draws as hidden, by the chips' pressed state. */
function hiddenOn(card: CardUnderTest): string[] {
  return Array.from(card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.legend-chip'))
    .filter((chip) => chip.getAttribute('aria-pressed') === 'false')
    .map((chip) => chip.dataset.calendar!);
}

function titles(card: CardUnderTest): string[] {
  return Array.from(card.shadowRoot!.querySelectorAll('.content-container .event-title')).map(
    (title) => title.textContent!.trim(),
  );
}

async function press(card: CardUnderTest, id: string): Promise<void> {
  card.shadowRoot!.querySelector<HTMLButtonElement>(`.legend-chip[data-calendar="${id}"]`)!.click();
  await settle(card);
}

/** Makes a write as another tab would, and delivers the event a browser sends this one. */
function inAnotherTab(write: () => void): void {
  const oldValue = localStorage.getItem(CHOICES_KEY);
  write();
  const newValue = localStorage.getItem(CHOICES_KEY);
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: CHOICES_KEY,
      oldValue,
      newValue,
      storageArea: localStorage,
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(NOW);
  callApi.mockClear();
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
  globalThis.ResizeObserver = NoResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
});

describe('a card and the same card in another tab', () => {
  /** The reported case: the other tab's reset, then a press here. */
  it('keeps a reset made in another tab when a calendar is hidden here next', async () => {
    writeHidden(FINGERPRINT, [ANNA_KEY]);
    const card = await mount();
    expect(hiddenOn(card)).toEqual([ANNA_KEY]);

    inAnotherTab(() => forgetAll(FINGERPRINT));
    await settle(card);
    expect(hiddenOn(card)).toEqual([]);
    expect(titles(card)).toContain('Dentist');

    await press(card, BEN_KEY);
    expect(readHidden(FINGERPRINT)).toEqual([BEN_KEY]);
    expect(callApi).toHaveBeenCalledTimes(2);
  });

  it('hides a calendar another tab hides, and shows it when that tab does', async () => {
    const card = await mount();

    inAnotherTab(() => writeHidden(FINGERPRINT, [BEN_KEY]));
    await settle(card);
    expect(hiddenOn(card)).toEqual([BEN_KEY]);
    expect(titles(card)).not.toContain('Football');

    inAnotherTab(() => writeHidden(FINGERPRINT, []));
    await settle(card);
    expect(hiddenOn(card)).toEqual([]);
  });

  it('ignores a write for another configuration, the view alone, or another storage', async () => {
    writeHidden(FINGERPRINT, [ANNA_KEY]);
    const card = await mount();

    inAnotherTab(() => writeHidden('another-card', [ANNA_KEY, BEN_KEY]));
    inAnotherTab(() => writeView(FINGERPRINT, 'column'));
    localStorage.removeItem(CHOICES_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: sessionStorage }));
    await settle(card);

    expect(hiddenOn(card)).toEqual([ANNA_KEY]);
  });

  it('shows every calendar when another tab clears the storage', async () => {
    writeHidden(FINGERPRINT, [ANNA_KEY]);
    const card = await mount();

    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }));
    await settle(card);

    expect(hiddenOn(card)).toEqual([]);
  });

  it('catches up when attached again, having heard nothing while detached', async () => {
    writeHidden(FINGERPRINT, [ANNA_KEY]);
    const card = await mount();
    card.remove();

    inAnotherTab(() => forgetAll(FINGERPRINT));
    document.body.appendChild(card);
    await settle(card);
    expect(hiddenOn(card)).toEqual([]);

    await press(card, BEN_KEY);
    expect(readHidden(FINGERPRINT)).toEqual([BEN_KEY]);
  });

  it('catches up when its tab comes back, for a write no event reached', async () => {
    writeHidden(FINGERPRINT, [ANNA_KEY]);
    const card = await mount();

    forgetAll(FINGERPRINT);
    await settle(card);
    expect(hiddenOn(card)).toEqual([ANNA_KEY]);

    document.dispatchEvent(new Event('visibilitychange'));
    await settle(card);
    expect(hiddenOn(card)).toEqual([]);
  });

  /** A same-page card takes up whether the set was stored along with the set itself. */
  it('keeps a refused set on a second card of the same configuration too', async () => {
    const first = await mount();
    const second = await mount();
    const real = localStorage;
    const refusing = {
      getItem: (key: string) => real.getItem(key),
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    vi.stubGlobal('localStorage', refusing);

    await press(first, ANNA_KEY);
    expect(hiddenOn(second)).toEqual([ANNA_KEY]);

    second.remove();
    document.body.appendChild(second);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle(second);
    expect(hiddenOn(second)).toEqual([ANNA_KEY]);

    // Once the storage takes a press again, both catch up with it again.
    vi.stubGlobal('localStorage', real);
    await press(first, BEN_KEY);
    expect(readHidden(FINGERPRINT)).toEqual([ANNA_KEY, BEN_KEY]);
    second.remove();
    inAnotherTab(() => forgetAll(FINGERPRINT));
    document.body.appendChild(second);
    await settle(second);
    expect(hiddenOn(second)).toEqual([]);
  });

  it('keeps a set the storage refused, through a reattach and a return', async () => {
    const card = await mount();
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => real.getItem(key),
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    });

    await press(card, ANNA_KEY);
    expect(hiddenOn(card)).toEqual([ANNA_KEY]);
    expect(readHidden(FINGERPRINT)).toEqual([]);

    card.remove();
    document.body.appendChild(card);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle(card);
    expect(hiddenOn(card)).toEqual([ANNA_KEY]);
  });
});
