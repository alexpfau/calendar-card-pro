/**
 * The note of how a dashboard's cards are written (`dashboard-note.ts`): what stands in it, when it
 * is taken, and each case in which nothing may be taken, shown or said.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import { DASHBOARD_NOTE_KEY, MAX_NOTE_LENGTH, reduced } from '../src/utils/dashboard-note';
import { VIEW_CHOICE_STORAGE_KEY } from '../src/utils/view-choice';
import '../src/calendar-card-pro';

type Config = Record<string, unknown>;

interface Card extends HTMLElement {
  setConfig(config: Config): void;
  hass: unknown;
  preview: boolean;
  editMode: boolean;
  overlayFrame: unknown;
  readonly updateComplete: Promise<boolean>;
}

const TYPE = 'custom:calendar-card-pro-dev';
const CARD: Config = {
  type: TYPE,
  config_version: 7,
  days_to_show: 3,
  profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
  toolbar: { show: true, view_switcher: true },
};

const hass = () => ({
  states: {},
  locale: { language: 'en', time_format: '24' },
  config: { time_zone: 'UTC' },
  user: { id: 'u' },
  callApi: () => Promise.resolve([]),
  callWS: () => Promise.reject(new Error('unknown')),
  connection: {
    subscribeMessage: () => Promise.reject(Object.assign(new Error(), { code: 'unknown_command' })),
    addEventListener: () => {},
    removeEventListener: () => {},
  },
});

/** Puts cards on a dashboard as Home Assistant does, and draws them. */
async function open(
  configs: Config[],
  { path = 'home', editing = false, noted = configs, as = {} as Partial<Card> } = {},
): Promise<Card[]> {
  document.body.replaceChildren();
  const view = document.createElement('div') as unknown as HTMLElement & { lovelace: unknown };
  view.lovelace = { config: { views: [{ cards: noted }] }, editMode: editing, urlPath: path };
  const cards = configs.map((config) => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    Object.assign(card, as);
    card.setConfig(config);
    card.hass = hass();
    return card;
  });
  document.body.append(view);
  view.attachShadow({ mode: 'open' }).append(...cards);
  await Promise.all(cards.map((card) => card.updateComplete));
  return cards;
}

const settle = () => vi.advanceTimersByTimeAsync(2500);
const text = () => localStorage.getItem(DASHBOARD_NOTE_KEY);
const note = () =>
  JSON.parse(text() ?? '{"dashboards":[]}').dashboards as Array<
    [path: string, type: string, cards: Array<{ key: string; config: Config; was?: unknown }>]
  >;
const paths = () => note().map(([path]) => path);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T09:00:00Z') });
  vi.stubGlobal('localStorage', memoryStorage());
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('when a dashboard is noted', () => {
  it('two seconds after the first draw, once for all its cards', async () => {
    const get = vi.spyOn(localStorage, 'getItem');
    const set = vi.spyOn(localStorage, 'setItem');
    const calls = (one: typeof get | typeof set) =>
      one.mock.calls.filter(([key]) => key === DASHBOARD_NOTE_KEY).length;
    const other = { ...CARD, title: 'Kitchen' };
    await open([CARD, other]);
    await vi.advanceTimersByTimeAsync(1900);
    expect(calls(get)).toBe(0);
    await settle();
    expect(calls(set)).toBe(1);
    expect(note()).toEqual([
      ['home', TYPE, [expect.objectContaining({ config: reduced(CARD) }), expect.anything()]],
    ]);
  });

  it('again once it changed, and not written where it is the same', async () => {
    await open([CARD]);
    await settle();
    const set = vi.spyOn(localStorage, 'setItem');
    const written = () => set.mock.calls.filter(([key]) => key === DASHBOARD_NOTE_KEY).length;
    await open([structuredClone(CARD)]);
    await settle();
    expect(written()).toBe(0);
    await open([{ ...CARD, days_to_show: 5 }]);
    await settle();
    expect(written()).toBe(1);
    expect(note()[0][2][0].config.days_to_show).toBe(5);
  });

  it('with the next update after another card on it changed, of which this one is not told', async () => {
    const [card] = await open([CARD]);
    await settle();
    const view = (card.parentNode as ShadowRoot).host as unknown as { lovelace: Config };
    const elsewhere = { ...CARD, title: 'Kitchen' };
    view.lovelace = { ...view.lovelace, config: { views: [{ cards: [CARD, elsewhere] }] } };
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;
    await settle();
    expect(note()[0][2]).toHaveLength(2);
  });

  it('first again once this page goes back to it', async () => {
    const [card] = await open([CARD], { path: 'one' });
    const one = (card.parentNode as ShadowRoot).host;
    await settle();
    await open([CARD], { path: 'two' });
    await settle();
    expect(paths()).toEqual(['two', 'one']);
    document.body.replaceChildren(one);
    await settle();
    expect(paths()).toEqual(['one', 'two']);
  });

  it('not by a card that left the page first, and by one put back', async () => {
    const [card] = await open([CARD]);
    const home = card.parentNode!;
    card.remove();
    await settle();
    expect(text()).toBeNull();
    home.append(card);
    await settle();
    expect(paths()).toEqual(['home']);
  });

  it.each([
    ['a preview', { as: { preview: true } }],
    ['a card told that it is being edited', { as: { editMode: true } }],
    ['a dashboard being edited', { editing: true }],
    ['a card at full size', { as: { overlayFrame: { hidden: [] } } }],
    ['a card its dashboard does not hold', { noted: [{ type: 'markdown' }] }],
  ])('never from %s', async (_name, how) => {
    await open([CARD], how);
    await settle();
    expect(text()).toBeNull();
  });

  it('once editing has ended', async () => {
    const [card] = await open([CARD], { as: { editMode: true } });
    await settle();
    card.editMode = false;
    await card.updateComplete;
    await settle();
    expect(paths()).toEqual(['home']);
  });

  it('not over the last note once a newer version saved a card there', async () => {
    await open([CARD]);
    await settle();
    const before = text();
    await open([{ ...CARD, days_to_show: 5 }], {
      noted: [
        { ...CARD, days_to_show: 5 },
        { ...CARD, config_version: 8 },
      ],
    });
    await settle();
    expect(text()).toBe(before);
  });
});

describe('what stood there before', () => {
  const put = (value: unknown) => localStorage.setItem(DASHBOARD_NOTE_KEY, JSON.stringify(value));

  it('stays as it is where a newer version wrote it', async () => {
    put({ version: 2, dashboards: { home: 'another shape' } });
    const before = text();
    await open([CARD]);
    await settle();
    expect(text()).toBe(before);
  });

  it('goes where nobody could read it, and only that', async () => {
    const good = ['attic', TYPE, [{ key: '1', config: {} }]];
    put({ version: 1, dashboards: [[null], ['two', TYPE, 'cards'], ['six', TYPE, [null]], good] });
    await open([CARD]);
    await settle();
    expect(paths()).toEqual(['home', 'attic']);
    localStorage.setItem(DASHBOARD_NOTE_KEY, '{"version":');
    await open([structuredClone(CARD)]);
    await settle();
    expect(paths()).toEqual(['home']);
  });

  it('is written again after it was refused, and after someone erased it', async () => {
    const set = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('no', 'QuotaExceededError');
    });
    const [card] = await open([CARD]);
    const place = card.parentNode as ShadowRoot;
    const again = async () => {
      card.remove();
      place.append(card);
      await settle();
    };
    await settle();
    set.mockRestore();
    expect(text()).toBeNull();
    await again();
    expect(paths()).toEqual(['home']);
    localStorage.removeItem(DASHBOARD_NOTE_KEY);
    await again();
    expect(paths()).toEqual(['home']);
  });
});

describe('a storage that takes nothing', () => {
  const refuse = () => {
    throw new DOMException('no', 'QuotaExceededError');
  };
  it.each([
    ['is full', () => vi.spyOn(localStorage, 'setItem').mockImplementation(refuse)],
    [
      'is refused',
      () => vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(refuse as () => Storage),
    ],
  ])('leaves the card as it is where it %s, without a word', async (_name, stop) => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: (
        (storage) => () =>
          storage
      )(memoryStorage()),
    });
    stop();
    const [card] = await open([CARD]);
    // Its events' cache says so once, as ever, well before.
    await vi.advanceTimersByTimeAsync(1900);
    const drawn = card.shadowRoot!.innerHTML;
    const said = (['error', 'warn', 'info', 'log'] as const).map((name) => vi.spyOn(console, name));
    await settle();
    expect(drawn).toContain('<ha-card');
    expect(said.flatMap((one) => one.mock.calls)).toEqual([]);
    expect(card.shadowRoot!.innerHTML).toBe(drawn);
  });
});

describe('what stands in it', () => {
  it('holds nothing an action carries, and no text that could be a secret', () => {
    const secret = {
      title: "{{ states('input_text.code') }}",
      tap_action: { action: 'url', url_path: 'https://home.example/?token=s3cret' },
      double_tap_action: { action: 'script.open_door', data: { code: 4711 } },
      toolbar: {
        buttons: [
          {
            name: 'Door',
            entity: 'lock.front',
            tap_action: {
              action: 'perform-action',
              perform_action: 'lock.unlock',
              target: { entity_id: 'lock.front' },
              data: { code: '4711' },
              confirmation: { text: 'Open?' },
            },
          },
        ],
      },
      profiles: [
        {
          name: 'Code 4711',
          calendars: [{ entity: 'calendar.b', lane: 'k3y=1' }],
          visibility: [{ condition: 'state', entity: 'input_text.code', state: '471' }],
        },
        {
          id: 'anna_2',
          name: 'alice',
          avatar: 'calendar.jpg?token=s3cret',
          calendars: ['calendar.a', 'calendar.a?token=s3cret'],
          rules: [{ words: 'therapy', match: 'start', label: ['private'] }],
        },
      ],
      card_mod: { style: { 'a[href*="key=k3y"]': 'ha-card { color: red }' } },
    };
    const kept = reduced(secret) as typeof secret;
    const fingerprint = expect.stringMatching(/^~[0-9a-z]+$/);
    expect(kept).toEqual({
      title: fingerprint,
      tap_action: { action: 'url' },
      double_tap_action: {},
      toolbar: {
        buttons: [
          { name: fingerprint, entity: 'lock.front', tap_action: { action: 'perform-action' } },
        ],
      },
      profiles: [
        {
          id: 'code_4711',
          name: fingerprint,
          calendars: [{ entity: 'calendar.b', lane: fingerprint }],
        },
        {
          id: 'anna_2',
          name: fingerprint,
          avatar: fingerprint,
          calendars: ['calendar.a', fingerprint],
          rules: [{ words: fingerprint, match: 'start', label: [fingerprint] }],
        },
      ],
      card_mod: { style: expect.anything() },
    });
    expect(Object.entries(kept.card_mod.style)).toEqual([[fingerprint, fingerprint]]);
    expect((reduced({ title: 'Hall' }) as Config).title).not.toBe(kept.title);
  });

  it('names what a device keeps its choices for the card under', async () => {
    const [card] = await open([{ ...CARD, tap_action: { action: 'url', url_path: '/a' } }]);
    card.shadowRoot!.querySelector<HTMLElement>('[data-view="month"]')!.click();
    await settle();
    const { choices } = JSON.parse(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)!);
    expect(note()[0][2].map(({ key }) => key)).toEqual(Object.keys(choices));
  });

  it('reads an older card as profiles, and says what it was', async () => {
    await open([{ type: TYPE, entities: ['calendar.anna'] }]);
    await settle();
    const [{ config, was }] = note()[0][2];
    expect(config).toMatchObject({ config_version: 7, profiles: [{ id: 'anna' }] });
    expect(was).toEqual([expect.any(String), { 'calendar.anna': ['profile:anna'] }]);
  });

  it('finds the cards of a dashboard that holds itself', async () => {
    const loop: Config = { type: 'vertical-stack', cards: [CARD] };
    loop.parent = loop;
    await open([CARD], { noted: [loop] });
    await settle();
    expect(paths()).toEqual(['home']);
  });

  it('reads no more cards of a dashboard once it is too long', async () => {
    let read = 0;
    const long = Array.from({ length: 40 }, (_, at) => ({
      type: TYPE,
      config_version: 7,
      get profiles() {
        read = Math.max(read, at + 1);
        return [{ id: 'anna', calendars: [`calendar.${'a'.repeat(20_000)}`] }];
      },
    }));
    await open([CARD], { noted: long });
    await settle();
    expect(read).toBe(10);
    expect(paths()).toEqual([]);
  });

  it('lets the dashboards not opened for longest go past its size', async () => {
    const large = (title: string) =>
      Array.from({ length: 50 }, (_, at) => ({
        ...CARD,
        profiles: [{ id: 'anna', calendars: [`calendar.${title}${at}${'a'.repeat(1000)}`] }],
      }));
    for (const path of ['one', 'two', 'three', 'one', 'four']) {
      await open([CARD], { path, noted: large(path) });
      await settle();
    }
    expect(paths()).toEqual(['four', 'one', 'three']);
    expect(text()!.length).toBeLessThanOrEqual(MAX_NOTE_LENGTH);
    // One too long by itself is left out, and takes no other with it.
    await open([CARD], { path: 'four', noted: [0, 1, 2, 3].flatMap(() => large('four')) });
    await settle();
    expect(paths()).toEqual(['one', 'three']);
  });
});
