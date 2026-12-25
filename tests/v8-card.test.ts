/**
 * The card itself, reading v8's configuration (`config/v8/`): that `setConfig` and Full Size take the
 * steps the comparison with v7.3 judged (`tests/v8-oracle.test.ts` runs them through
 * `tests/helpers/v8-candidate.ts`), that a card draws the same before and after it is saved in v8's
 * shape, and what a device keeps on the way there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import {
  CHOICES_KEY,
  VIEW_CHOICE_BEFORE_V8,
  choiceKey,
  readHidden,
  readView,
  storedChoices,
  writeRaw,
} from './helpers/device-choice';
import { configure, migrate } from './helpers/v8-candidate';
import type { Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';
import type * as Types from '../src/config/types';
import { composeFullSize } from '../src/config/v8/overlay';
import { readStarts } from '../src/config/v8/resolve';
import { toRuntime } from '../src/config/v8/runtime';
import { shapeOf } from '../src/config/v8/shape';
import type { OverlayFrame, OverlayParams } from '../src/rendering/overlay';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface CardUnderTest extends HTMLElement {
  setConfig(config: Raw): void;
  hass: Types.Hass;
  preview: boolean;
  overlayFrame?: OverlayFrame;
  readonly config: Types.Config;
  readonly updateComplete: Promise<boolean>;
  readonly effectiveView: Types.EffectiveView;
  fitToWidth(width: number): void;
  updateEvents(force?: boolean): Promise<void>;
  _openOverlay(): void;
  _resetToConfiguration(): void;
  readonly _switcher: { chooseLayout(view: string): void };
}

const create = () => document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
/** What one configuration resolves to, as text: its own objects aside. */
const text = (value: unknown) => JSON.stringify(value);
/** The configuration as a card has read it, before what its mode menu adds. */
const readBy = (card: CardUnderTest) =>
  (card as unknown as { _modes: { _card: Types.Config } })._modes._card;

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.useRealTimers();
});

describe('the card reads what the comparison with v7.3 judged', () => {
  const CARDS = [
    ...(readCorpus() as Card[]).filter((_, at) => at % 9 === 0),
    ...(generatedCards({ every: 400 }) as Card[]),
  ].filter(({ card }) => shapeOf(card) !== 'future');

  it('on the dashboard and full size', { timeout: 120_000 }, () => {
    expect(CARDS.length).toBeGreaterThan(700);
    for (const { card: raw } of CARDS) {
      const upgraded = migrate(raw);
      const judged = configure(toRuntime(upgraded));
      const card = create();
      card.setConfig(raw);
      expect([raw, text(readBy(card))]).toEqual([raw, text(judged.merged)]);

      let params: OverlayParams | undefined;
      card.addEventListener('show-dialog', (event) => {
        params = (event as CustomEvent<{ dialogParams: OverlayParams }>).detail.dialogParams;
      });
      card._openOverlay();
      const composed = composeFullSize(upgraded);
      expect([raw, text(params!.config)]).toEqual([raw, text(composed)]);
      const { kind } = judged.todos;
      expect(params!.todos?.setup.reachable ?? false).toBe(
        readStarts(composed, kind).offered.includes('todos'),
      );
      const full = create();
      full.overlayFrame = { ...params!, close: () => {} } as unknown as OverlayFrame;
      full.setConfig(params!.config as Raw);
      const frame = params!.todos ? { todos: params!.todos } : {};
      const wanted = configure(toRuntime(composed), frame as never);
      expect([raw, text(readBy(full))]).toEqual([raw, text(wanted.merged)]);
    }
  });
});

//-------------------------------------------------------------------------------------------------
// ON A DASHBOARD
//-------------------------------------------------------------------------------------------------

const EVENTS = [
  {
    summary: 'Standup',
    start: { dateTime: '2026-11-18T08:00:00Z' },
    end: { dateTime: '2026-11-18T08:15:00Z' },
    location: 'Office, Berlin',
  },
  { summary: 'Trip', start: { date: '2026-11-19' }, end: { date: '2026-11-22' } },
  {
    summary: 'Dentist',
    start: { dateTime: '2026-11-20T14:00:00Z' },
    end: { dateTime: '2026-11-20T15:00:00Z' },
  },
];

/** Everything a card asked Home Assistant for by a message or a service. */
let asked: string[] = [];

function hass(): Types.Hass {
  const heard = (message: { type?: string }) => void asked.push(String(message?.type));
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { friendly_name: 'Anna' },
      },
      'calendar.ben': {
        entity_id: 'calendar.ben',
        state: 'off',
        attributes: { friendly_name: 'Ben' },
      },
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    localize: (key: string) => key,
    connection: {
      subscribeMessage: vi.fn((_: unknown, message: { type: string }) => {
        heard(message);
        return Promise.reject({ code: 'unknown_command' });
      }),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
      sendMessagePromise: vi.fn((message: { type: string }) => {
        heard(message);
        return Promise.resolve({});
      }),
    },
    callWS: vi.fn((message: { type: string }) => {
      heard(message);
      return Promise.resolve({});
    }),
    callService: vi.fn((domain: string) => void asked.push(domain)),
    callApi: vi.fn((_: string, path: string) =>
      Promise.resolve(path.includes('calendar.anna') ? structuredClone(EVENTS) : []),
    ),
  } as unknown as Types.Hass;
}

async function mount(config: Raw, preview = false): Promise<CardUnderTest> {
  const card = create();
  card.setConfig(config);
  card.hass = hass();
  if (preview) card.preview = true;
  document.body.appendChild(card);
  for (let round = 0; round < 5; round += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await card.updateComplete;
  }
  card.fitToWidth(1000);
  await card.updateComplete;
  return card;
}

const CARDS: [string, Raw][] = [
  ['List', { days_to_show: 5, list: { event_gap: '6px' }, weather_entity: 'weather.home' }],
  ['Columns, against a line for the whole card', { view: 'column', show_empty_days: false }],
  [
    'Grid, against a font for the whole card',
    { view: 'grid', event_font_size: '15px', days_to_show: 5 },
  ],
  ['one day of Grid', { view: 'grid', days_to_show: 1, time_grid: { min_day_width: 90 } }],
  ['Month from a week', { view: 'month', month: { start: 'week', weeks: 3 } }],
  [
    'a written switcher',
    { view: 'column', toolbar: { show: true, view_switcher_layouts: ['column', 'grid'] } },
  ],
];

describe('an older card on a dashboard', () => {
  beforeEach(() => {
    asked = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  });

  /** The card's document; happy-dom writes a style anew with spaces once a render changes it. */
  const drawn = (card: CardUnderTest) =>
    card
      .shadowRoot!.innerHTML.replace(/<!--[^>]*-->/g, '')
      .replace(/style="[^"]*"/g, (style) => style.replace(/([:;]) +/g, '$1'));

  it.each(CARDS)('draws the same once it is saved in v8’s shape: %s', async (_name, config) => {
    const raw = { entities: ['calendar.anna', 'calendar.ben'], ...config };
    const before = drawn(await mount(raw));
    expect(before).toMatch(/Dentist|Standup/);
    document.body.replaceChildren();
    const saved = JSON.parse(text(migrate(raw))) as Raw;
    expect(saved.config_version).toBe(8);
    expect(drawn(await mount(saved))).toBe(before);
  });

  it('is never saved by the card, whatever is pressed', async () => {
    const heard: string[] = [];
    for (const type of ['config-changed', 'll-rebuild', 'll-update']) {
      document.body.addEventListener(type, () => heard.push(type));
    }
    const raw = Object.freeze({
      entities: Object.freeze(['calendar.anna']),
      list: Object.freeze({ event_gap: '6px' }),
      toolbar: Object.freeze({ show: true, view_switcher: true }),
    }) as Raw;
    const card = await mount(raw);
    for (const button of card.shadowRoot!.querySelectorAll<HTMLElement>('.toolbar button')) {
      button.click();
      await card.updateComplete;
    }
    card._resetToConfiguration();
    card.remove();
    expect(heard).toEqual([]);
    expect(asked.filter((type) => /lovelace|config/.test(type))).toEqual([]);
    expect(raw).not.toHaveProperty('config_version');
  });
});

describe('what a device keeps for an older card', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  });

  const RAW: Raw = {
    entities: ['calendar.anna', 'calendar.ben'],
    toolbar: { show: true, view_switcher: true, legend: 'chips' },
  };
  const ANNA = v7.migrate(RAW).config.profiles[0].id as string;
  const CHOICE = { view: 'grid', hidden: [`profile:${ANNA}`] };
  const store = () => v7.store(v7.fingerprint(v7.migrate(RAW).config), CHOICE, localStorage);
  const records = (name: string): Raw =>
    (JSON.parse(localStorage.getItem(name) ?? '{"choices":{}}') as Raw).choices;

  /** Written down once the card has drawn, a second later. */
  const written = () =>
    vi.waitFor(() => expect(records(VIEW_CHOICE_BEFORE_V8)).toEqual({}), { timeout: 3000 });

  it('shows from the first draw on, and is found by every later one, saved or not', async () => {
    store();
    const card = await mount(RAW);
    expect(card.effectiveView).toBe('grid');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    await written();
    expect([readView(choiceKey(RAW)), readHidden(choiceKey(RAW))]).toEqual(['grid', CHOICE.hidden]);
    card.remove();
    const saved = JSON.parse(text(migrate(RAW))) as Raw;
    expect((await mount(saved)).effectiveView).toBe('grid');
  });

  it('is left alone by the editor’s preview, which draws the card as written', async () => {
    store();
    const card = await mount(RAW, true);
    expect(card.effectiveView).toBe('list');
    expect(Object.values(records(VIEW_CHOICE_BEFORE_V8))).toHaveLength(1);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    // As a keystroke configures it again, on the page by now.
    card.setConfig({ ...RAW });
    await card.updateComplete;
    expect(card.effectiveView).toBe('list');
    expect(Object.values(records(VIEW_CHOICE_BEFORE_V8))).toHaveLength(1);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    card.preview = false;
    await card.updateComplete;
    card.fitToWidth(1000);
    expect(card.effectiveView).toBe('grid');
    await written();
  });

  it('is only read by a card on the page that is told a moment later that it is a preview', async () => {
    store();
    const card = create();
    document.body.appendChild(card);
    const writes = vi.fn();
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => real.getItem(name),
      setItem: writes,
      removeItem: writes,
    });
    card.setConfig(RAW);
    card.preview = true;
    card.hass = hass();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(writes.mock.calls.filter(([name]) => !String(name).startsWith('cache_data'))).toEqual(
      [],
    );
    expect(card.effectiveView).toBe('list');
  });

  it('stays where it was while the storage has no room, until a Reset forgets it', async () => {
    store();
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => real.getItem(name),
      removeItem: (name: string) => real.removeItem(name),
      setItem(name: string, value: string) {
        if (name === CHOICES_KEY) throw new Error('full');
        real.setItem(name, value);
      },
    });
    const card = await mount(RAW);
    // It shows all the same.
    expect(card.effectiveView).toBe('grid');
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(Object.values(records(VIEW_CHOICE_BEFORE_V8))).toHaveLength(1);
    card.remove();
    vi.unstubAllGlobals();
    const later = await mount(RAW);
    expect(later.effectiveView).toBe('grid');
    later._resetToConfiguration();
    await later.updateComplete;
    expect(later.effectiveView).toBe('list');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    expect(localStorage.getItem(VIEW_CHOICE_BEFORE_V8)).toBeNull();
  });

  it('is gone for good after a Reset, on a storage with no room too', async () => {
    store();
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => real.getItem(name),
      removeItem: (name: string) => real.removeItem(name),
      setItem() {
        throw new Error('full');
      },
    });
    const card = await mount(RAW);
    card._resetToConfiguration();
    await card.updateComplete;
    expect(card.effectiveView).toBe('list');
    expect(real.getItem(VIEW_CHOICE_BEFORE_V8)).toBeNull();
    card.remove();
    expect((await mount(RAW)).effectiveView).toBe('list');
  });

  it('goes with the viewer’s next choice, made before it was written down', async () => {
    store();
    const card = await mount(RAW);
    card._switcher.chooseLayout('month');
    expect([readView(choiceKey(RAW)), readHidden(choiceKey(RAW))]).toEqual([
      'month',
      CHOICE.hidden,
    ]);
    expect(records(VIEW_CHOICE_BEFORE_V8)).toEqual({});
  });

  it('counts where this version has only nonsense about the card', async () => {
    store();
    writeRaw(choiceKey(RAW), 'view', 'notAChoice');
    const card = await mount(RAW);
    expect(card.effectiveView).toBe('grid');
    await written();
    expect(readView(choiceKey(RAW))).toBe('grid');
  });

  it('is read once for a configuration, however often Home Assistant hands it over', async () => {
    store();
    const card = await mount(RAW);
    await written();
    const read = vi.fn();
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem(name: string) {
        read(name);
        return real.getItem(name);
      },
      setItem: (name: string, value: string) => real.setItem(name, value),
      removeItem: (name: string) => real.removeItem(name),
    });
    const choices = () =>
      read.mock.calls.filter(([name]) => !String(name).startsWith('cache_data'));
    card.setConfig(RAW);
    card.setConfig(structuredClone(RAW));
    await card.updateComplete;
    expect(choices()).toEqual([]);
    // The control: another configuration does read them.
    card.setConfig({ ...RAW, title: 'Hall' });
    expect(choices()).not.toEqual([]);
  });

  it('keeps a record’s good members where another is broken', async () => {
    const key = v7.fingerprint(v7.migrate(RAW).config);
    const hidden = [`profile:${v7.migrate(RAW).config.profiles[1].id as string}`];
    const broken = { hidden, view: { toString: null }, only: ['x'], at: { valueOf: null } };
    localStorage.setItem(
      VIEW_CHOICE_BEFORE_V8,
      JSON.stringify({ version: 1, choices: { [key]: broken } }),
    );
    const card = await mount(RAW);
    expect(card.shadowRoot!.textContent).toMatch(/Dentist|Standup/);
    await written();
    expect(storedChoices()).toEqual([{ hidden }]);
  });

  it(
    'never keeps the card from drawing, whatever the storage holds',
    { timeout: 60_000 },
    async () => {
      const raw = {
        ...RAW,
        todo_lists: ['todo.home'],
        toolbar: { ...(RAW.toolbar as Raw), show: true },
      };
      const reads = new Set<string>();
      const real = localStorage;
      vi.stubGlobal('localStorage', {
        getItem: (name: string) => (reads.add(name), real.getItem(name)),
        removeItem: (name: string) => real.removeItem(name),
        setItem: (name: string, value: string) => real.setItem(name, value),
        key: (index: number) => real.key(index),
        get length() {
          return real.length;
        },
      });
      document.body.replaceChildren();
      await mount(raw);
      // This version’s store and v7’s among them.
      expect([...reads]).toEqual(expect.arrayContaining([CHOICES_KEY, VIEW_CHOICE_BEFORE_V8]));
      const { config } = v7.migrate(raw);
      const keys = [choiceKey(raw), v7.fingerprint(config), v7.fingerprint(raw)];
      const path = location.pathname;
      const places = keys.flatMap((key) => [key, JSON.stringify([path, key])]);
      const junk: unknown[] = [
        null,
        'text',
        3,
        [],
        { toString: null },
        { view: { toString: null }, mode: {}, at: { valueOf: null } },
        {
          view: 'constructor',
          only: 'constructor',
          hidden: ['constructor', null, { a: 1 }],
          at: 1,
        },
        { hidden: {}, hiddenLists: 'todo.home', surface: [], sidebarOpen: {}, at: 'soon' },
        {
          hiddenLists: [{ toString: null }],
          listSorts: [],
          sidebarWidth: {},
          destination: 4,
          at: 2,
        },
      ];
      const texts = [
        '',
        '{',
        'null',
        '[]',
        '7',
        '{"version":1}',
        '{"version":1,"choices":[null]}',
        ...junk.map((entry) =>
          JSON.stringify({
            version: 1,
            choices: { ...Object.fromEntries(places.map((key) => [key, entry])), other: entry },
          }),
        ),
      ];
      for (const name of reads) {
        for (const stored of texts) {
          document.body.replaceChildren();
          real.clear();
          real.setItem(name, stored);
          const card = await mount(raw);
          expect(card.shadowRoot!.textContent, `${name}: ${stored}`).toMatch(/Dentist|Standup/);
          // Nor from storing the next choice.
          card.shadowRoot!.querySelector<HTMLElement>('.legend-chips [data-calendar]')!.click();
          await card.updateComplete;
          card._resetToConfiguration();
          await card.updateComplete;
        }
      }
    },
  );

  it('is never read or written for a card that asks for none of it', async () => {
    store();
    const before = { ...localStorage };
    await mount({ ...RAW, toolbar: { show: false } });
    const after = Object.fromEntries(
      Object.entries({ ...localStorage }).filter(([name]) => !name.startsWith('cache_data')),
    );
    expect(after).toEqual(before);
    expect(after).not.toHaveProperty(CHOICES_KEY);
  });
});

describe('nothing a storage holds keeps a card from drawing', () => {
  const RAW: Raw = {
    entities: ['calendar.anna', 'calendar.ben'],
    todo_lists: ['todo.anna'],
    toolbar: { show: true, view_switcher: true, legend: 'chips' },
  };
  const TITLES = ['Trip', 'Dentist'];
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-11-18T10:00:00Z'), toFake: ['Date'] });
  });
  /** Throws for whoever makes text or a number of it. */
  const HOSTILE = { toString: null, valueOf: null };
  const NAMES = [
    'view',
    'constructor',
    'mode.agenda',
    'surface',
    'filter.profile:anna',
    'only',
    'sidebarOpen',
  ];
  const TODO_NAMES = [
    'sidebarMode',
    'width./',
    'listSorts.todo.anna',
    'sidebarList',
    'destination',
  ];

  const all = (names: string[], value: unknown) =>
    Object.fromEntries(names.map((name) => [name, value]));

  const draws = async () => {
    const card = await mount(RAW);
    // The first one waits for `todos.js`.
    await vi.waitFor(() => {
      const drawn = card.shadowRoot!.textContent!;
      expect(TITLES.filter((title) => drawn.includes(title))).toEqual(TITLES);
    });
    card._switcher.chooseLayout('month');
    card._resetToConfiguration();
    await card.updateComplete;
    card.remove();
  };

  it('and none does without one', async () => {
    await draws();
  });

  it('whatever a choice, a card’s record, a dashboard or the whole entry is', async () => {
    const key = choiceKey(RAW);
    const entry = (cards: unknown, dashboards: unknown = {}) =>
      JSON.stringify({ version: 1, at: 1, cards, dashboards });
    for (const value of [HOSTILE, null, 'constructor', []]) {
      const choices = all([...NAMES, ...TODO_NAMES], { value });
      for (const text of [
        entry({ [key]: { seen: 1, choices } }),
        entry({ [key]: { seen: 1, choices: all(NAMES, value) } }),
        entry({ [key]: { seen: 1, choices: all(NAMES, { value: 'month', against: value }) } }),
        entry({ [key]: { seen: value, choices: value, outline: value, earlier: value } }),
        entry({ [key]: value }, { home: value }),
        entry(value, value),
        JSON.stringify(value),
        '{"version":',
      ]) {
        localStorage.setItem(CHOICES_KEY, text);
        await draws();
      }
    }
  }, 30_000);
});
