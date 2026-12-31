/**
 * What the dates in the heading of a List, a Summary and a Column List that scroll on tell a screen
 * reader, for each way there is to other days: the whole of it, in order. Somebody who asks for other
 * days hears where that led once, and once only; a finger's scroll, and the page that follows it, say
 * nothing (`PagesController.sayDates`, `leaveUnsaid`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { swipeAcross } from './helpers/arrivals';
import * as Columns from './helpers/columns-layout';
import { watchDraws } from './helpers/draws';
import { pickHeadingDay } from './helpers/heading-date-picker';
import * as Days from './helpers/summary-run-layout';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

// Two columns on a card 960px wide, whatever the default.
vi.mock('../src/config/view', async (load) => ({
  ...(await load<typeof import('../src/config/view')>()),
  columnListWidth: () => Columns.size.column,
}));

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

interface Card extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  readonly updateComplete: Promise<boolean>;
}

/** Wednesday, June 17, 2026. */
const NOW = new Date(2026, 5, 17, 6, 0);
/** A turn's scroll, its landing and what follows. */
const LANDED = 700;
/** How long a slow runner may take for either. */
const WAIT = { timeout: 5000, interval: 20 };

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  [day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join('-');

/** What answers for days past the first page wait for. */
let late: Promise<void> | null = null;
let restore = () => {};

const hass = () => ({
  states: {
    'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} },
  },
  connection: {
    connected: true,
    subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    subscribeEvents: async () => () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
  locale: { language: 'en' },
  translationMetadata: { translations: { en: { isRTL: false } } },
  language: 'en',
  user: { id: 'me' },
  // Four events a day, each with its date in its title.
  callApi: async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    const [day, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    if (late && keyOf(day) !== '2026-06-17') await late;
    const events: unknown[] = [];
    for (; day < to; day.setDate(day.getDate() + 1)) {
      for (let at = 0; at < 4; at += 1) {
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8 + at);
        events.push({
          summary: ['Item', keyOf(day), at].join(' '),
          uid: [keyOf(day), at].join(' '),
          start: { dateTime: start.toISOString() },
          end: { dateTime: new Date(+start + 3_600_000).toISOString() },
        });
      }
    }
    return events;
  },
  localize: (key: string) => key,
});

async function settle(card: Card, ms = 0): Promise<void> {
  for (let round = 0; round < 12; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
  if (ms === 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle(card);
}

const root = (card: Card) => card.shadowRoot!;
const area = (card: Card) => root(card).querySelector<HTMLElement>('.content-container')!;

type Mode = 'list' | 'summary' | 'column_list';
const MODES: ReadonlyArray<Mode> = ['list', 'summary', 'column_list'];

/** A card in a mode of Agenda, with the days around those in view there unless they are kept back. */
async function open(mode: Mode): Promise<Card> {
  restore = (mode === 'column_list' ? Columns : Days).layOut();
  Object.assign(Days.size, mode === 'summary' ? { line: 30 } : { row: 50 });
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro-dev',
    config_version: 8,
    profiles: [{ calendars: ['calendar.anna'] }],
    view: 'agenda',
    days_to_show: 4,
    event_gap: 0,
    card_height: mode === 'column_list' ? 'auto' : '500px',
    toolbar: { show: true, view_switcher: false },
    agenda: { mode, summary: { lines: 0 } },
  });
  card.hass = hass();
  document.body.append(card);
  await settle(card, 5);
  root(card).querySelector('ha-card')!.dispatchEvent(new Event('pointerenter'));
  await settle(card, 60);
  return card;
}

/** Presses ‹ (0), Today (1) or › (2). */
const press = (card: Card, segment: 0 | 1 | 2) =>
  root(card).querySelectorAll<HTMLElement>('.date-navigation-segment')[segment].click();

/** Opens search and picks the first event of a day. */
async function find(card: Card, day: string): Promise<void> {
  let source: SearchPanelParams['source'] | undefined;
  const receive = (ev: Event) => {
    const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
    if (dialogTag === SEARCH_PANEL_TAG) ({ source } = dialogParams as SearchPanelParams);
  };
  card.addEventListener('show-dialog', receive);
  root(card).querySelector<HTMLElement>('.search-button')!.click();
  await settle(card, 20);
  card.removeEventListener('show-dialog', receive);
  const [row] = source!
    .find(['Item', day, 0].join(' '))
    .groups.flatMap(({ hits }) => hits.map((hit) => hit.row));
  source!.pick(row.id);
}

/** A column of a Column List with the gap after it, on a card of two. */
const COLUMN = 452;

/**
 * Scrolls by a hand. In a Column List a whole column at a time: a runner slow enough for the scroll to
 * settle in between would have it go back to the column it had not left yet.
 */
async function drag(card: Card, mode: Mode): Promise<void> {
  const box = area(card);
  for (let step = 0; step < (mode === 'column_list' ? 2 : 8); step += 1) {
    box.dispatchEvent(new Event('wheel'));
    if (mode === 'column_list') box.scrollLeft += COLUMN;
    else box.scrollTop += 60;
    box.dispatchEvent(new Event('scroll'));
    await settle(card);
  }
}

/** Waits for what was said to be this, then for as long again as a turn takes, for anything more. */
async function hears(
  card: Card,
  heard: () => ReadonlyArray<string>,
  said: ReadonlyArray<unknown>,
): Promise<void> {
  await vi.waitFor(() => expect(heard()).toEqual(said), WAIT);
  await settle(card, LANDED);
  expect(heard()).toEqual(said);
}

type Way = (card: Card, mode: Mode) => Promise<void> | void;

/** Each way there is to other days, by what a person does. */
const WAYS: Record<string, Way> = {
  'an arrow': (card) => press(card, 2),
  'two quick turns': (card) => {
    press(card, 2);
    press(card, 2);
  },
  'a turn during another': async (card) => {
    press(card, 2);
    await settle(card, 60);
    press(card, 2);
  },
  'a turn and one back': async (card) => {
    press(card, 2);
    await settle(card, LANDED);
    press(card, 0);
  },
  'a turn and Today': async (card) => {
    press(card, 2);
    await settle(card, LANDED);
    press(card, 1);
  },
  'a swipe': (card) => swipeAcross(area(card), 500, 330),
  'a day picked': (card) => pickHeadingDay(card, '2026-07-08'),
  'a day picked near by': (card) => pickHeadingDay(card, '2026-06-19'),
  'an event found': (card) => find(card, '2026-07-08'),
  'an event found near by': (card) => find(card, '2026-06-19'),
};

/** What is said of each, in order. A Column List's days are swiped as a scroll of the browser's own. */
const SAID: Record<Mode, Record<string, ReadonlyArray<string>>> = {
  list: {
    'an arrow': ['Thu, Jun 18'],
    'two quick turns': ['Fri, Jun 19'],
    'a turn during another': ['Thu, Jun 18', 'Fri, Jun 19'],
    'a turn and one back': ['Thu, Jun 18', 'Wed, Jun 17'],
    'a turn and Today': ['Thu, Jun 18', 'Wed, Jun 17'],
    'a swipe': ['Thu, Jun 18'],
    'a day picked': ['Wed, Jul 8'],
    'a day picked near by': ['Fri, Jun 19'],
    'an event found': ['Wed, Jul 8'],
    'an event found near by': ['Fri, Jun 19'],
  },
  summary: {
    'an arrow': ['Jun 20 – 22'],
    'two quick turns': ['Jun 23 – 25'],
    'a turn during another': ['Jun 20 – 22', 'Jun 23 – 25'],
    'a turn and one back': ['Jun 20 – 22', 'Jun 17 – 19'],
    'a turn and Today': ['Jun 20 – 22', 'Jun 17 – 19'],
    'a swipe': ['Jun 20 – 22'],
    'a day picked': ['Jul 8 – 10'],
    'a day picked near by': ['Jun 19 – 21'],
    'an event found': ['Jul 8 – 10'],
    'an event found near by': ['Jun 19 – 21'],
  },
  column_list: {
    'an arrow': ['Jun 21 – 24'],
    'two quick turns': ['Jun 25 – 28'],
    'a turn during another': ['Jun 21 – 24', 'Jun 25 – 28'],
    'a turn and one back': ['Jun 21 – 24', 'Jun 17 – 20'],
    'a turn and Today': ['Jun 21 – 24', 'Jun 17 – 20'],
    'a day picked': ['Jul 8 – 11'],
    'a day picked near by': ['Jun 19 – 22'],
    'an event found': ['Jul 8 – 11'],
    'an event found near by': ['Jun 19 – 22'],
  },
};

/** The same where the days are still to come: one turn, and two. A List of two days in view has the next. */
const LATE: Record<Mode, readonly [ReadonlyArray<string>, ReadonlyArray<string>]> = {
  list: [['Thu, Jun 18'], ['Fri, Jun 19']],
  summary: [['Jun 20 – 22'], ['Jun 20 – 22', 'Jun 23 – 25']],
  column_list: [['Jun 21 – 24'], ['Jun 25 – 28']],
};

const toldAs = (said: ReadonlyArray<string>) => said.map((dates) => [dates, 'said'].join(': '));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  Columns.resetSize();
  Days.resetSize();
  localStorage.clear();
  EventUtils.clearPageStore();
  late = null;
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  restore();
  vi.useRealTimers();
});

describe.each(MODES)('the dates of a %s', (mode) => {
  it.each(Object.entries(SAID[mode]))('are said once each for %s', async (way, said) => {
    const card = await open(mode);
    const { heard } = watchDraws(card);
    await WAYS[way](card, mode);
    await hears(card, heard, toldAs(said));
  });

  it.each([1, 2] as const)('are said once each for days still to come: %i', async (turns) => {
    let arrive = () => {};
    late = new Promise((resolve) => (arrive = resolve));
    const card = await open(mode);
    const { heard } = watchDraws(card);
    for (let turn = 0; turn < turns; turn += 1) press(card, 2);
    await settle(card, 50);
    arrive();
    await hears(card, heard, toldAs(LATE[mode][turns - 1]));
  });

  it('are never said for a hand that scrolls, and heard again after', async () => {
    const card = await open(mode);
    const { heard, mode: region } = watchDraws(card);
    await drag(card, mode);
    await vi.waitFor(() => expect(heard().length).toBeGreaterThan(0), WAIT);
    await vi.waitFor(() => expect(region()).toBe('polite'), WAIT);
    // Silent as each of them changed, and none is said once the region is heard again.
    for (const dates of heard()) expect(dates).toMatch(/: unsaid$/);
    const before = heard().slice();
    press(card, 2);
    await hears(card, heard, [...before, expect.stringMatching(/: said$/)]);
  });
});

describe('a region whose words change', () => {
  it.each([
    ['polite', 'polite', 'said'],
    ['off', 'off', 'unsaid'],
    ['polite', 'off', 'torn'],
    ['off', 'polite', 'torn'],
    ['', '', 'torn'],
    [null, null, 'torn'],
  ])('is %j, then %j: %s', async (at, then, told) => {
    const card = Object.assign(document.createElement('div'), { updated: () => {} });
    card.attachShadow({ mode: 'open' }).innerHTML = '<span class="toolbar-range-text">June</span>';
    document.body.append(card);
    const region = card.shadowRoot!.firstElementChild!;
    const be = (mode: string | null) =>
      mode === null ? region.removeAttribute('aria-live') : region.setAttribute('aria-live', mode);
    const { heard } = watchDraws(card);
    be(at);
    (region.firstChild as Text).data = 'July';
    be(then);
    await vi.waitFor(() => expect(heard()).toEqual([['July', told].join(': ')]), WAIT);
  });
});
