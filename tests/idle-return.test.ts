/**
 * A card nobody touches goes back to its start, on the devices its author names (`idle_return`).
 *
 * What a person sees: a card on a dashboard is left on another layout, another page and with
 * somebody hidden, and some minutes later, after a night asleep or after a reload, it stands as it
 * was set up, while everything else the device keeps stays. What each choice is belongs to
 * `device-choices.test.ts`, and what Reset undoes to `reset.test.ts`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { memoryStorage } from './memory-storage';
import { TIMING } from '../src/config/constants';
import { readIdleReturn } from '../src/config/idle-return';
import { loadPageAnew } from '../src/rendering/idle-return-controller';
import { CARD_MEMORY_STORAGE_KEY, choose, readChoices } from '../src/utils/card-memory';
import { dashboardAround } from '../src/utils/dashboard-around';
import { choosingCard } from '../src/utils/device-choices';
import { noteDialog } from '../src/utils/open-dialogs';
import * as Paging from '../src/utils/paging';
import '../src/calendar-card-pro';

vi.mock('../src/utils/dashboard-around', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/utils/dashboard-around')>();
  return { ...real, dashboardAround: vi.fn(real.dashboardAround) };
});

type Config = Record<string, unknown>;

interface Card extends HTMLElement {
  setConfig(config: Config): void;
  hass: unknown;
  preview: boolean;
  isExpanded: boolean;
  readonly updateComplete: Promise<boolean>;
  readonly requestedView: string;
  readonly _calendarFilter: {
    readonly activeHiddenCalendars: ReadonlySet<string>;
    _hideCalendars(next: ReadonlySet<string>, message: string): void;
  };
  readonly _switcher: { chooseLayout(view: string): void };
  readonly _pages: { readonly pageRequested: string | null; turnPage(direction: 1): void };
}

const TYPE = 'custom:calendar-card-pro-dev';
const BEN = 'profile:ben';
const MINUTE = 60_000;

let motion: AnimationPlayState;
let asked: Array<{ answer(result: unknown): void }>;
const hass = (user = 'wall') => ({
  states: {},
  locale: { language: 'en', time_format: '24' },
  config: { time_zone: 'UTC' },
  user: { id: user },
  callApi: () => Promise.resolve([]),
  callWS: () => Promise.reject(new Error('unknown')),
  connection: {
    subscribeMessage: (tell: (push: unknown) => void, { type }: { type: string }) => {
      if (type !== 'subscribe_condition') {
        return Promise.reject(Object.assign(new Error(), { code: 'unknown_command' }));
      }
      asked.push({ answer: (result) => tell({ result }) });
      return Promise.resolve(() => {});
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  },
});

const CARD: Config = {
  type: TYPE,
  config_version: 8,
  view: 'agenda',
  profiles: [
    { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
    { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
  ],
  toolbar: { show: true, view_switcher: true, navigation: true, legend: 'chips' },
};
const returning = (idle: Config, change: Config = {}): Config => ({
  ...CARD,
  ...change,
  idle_return: { minutes: 5, devices: 'all', ...idle },
});

/** A dashboard made of these cards, as Home Assistant makes every element anew for each. */
function open(
  configs: Config[],
  { user = 'wall', editing = false, dashboard = true } = {},
): Card[] {
  document.body.replaceChildren();
  const view = document.createElement('div') as unknown as HTMLElement & { lovelace: unknown };
  const config = { views: [{ cards: configs }] };
  if (dashboard) view.lovelace = { config, editMode: editing, urlPath: 'home' };
  const cards = configs.map((config) => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig(config);
    card.hass = hass(user);
    return card;
  });
  document.body.append(view);
  view.attachShadow({ mode: 'open' }).append(...cards);
  return cards;
}
/** The same with the page loaded anew. */
const reload = (configs: Config[], options = {}) => {
  loadPageAnew();
  return open(configs, options);
};

const chooseAll = (card: Card) => {
  card._switcher.chooseLayout('month');
  card._calendarFilter._hideCalendars(new Set([BEN]), '');
  card._pages.turnPage(1);
};
const shows = (card: Card) => [
  card.requestedView,
  [...card._calendarFilter.activeHiddenCalendars],
  card._pages.pageRequested === null ? 'home' : 'away',
];
const START = ['list', [], 'home'];
const AWAY = ['month', [BEN], 'away'];
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const minutes = (n: number) => pass(n * MINUTE);
const touch = (on: Element, type = 'pointermove', init: Config = {}) =>
  on.dispatchEvent(Object.assign(new Event(type, { bubbles: true, composed: true }), init));
/** A card left as somebody chose it, long enough for the page to have settled. */
async function left(config: Config, options = {}): Promise<Card> {
  const [card] = open([config], options);
  await pass(2000);
  chooseAll(card);
  touch(card);
  expect(shows(card)).toEqual(AWAY);
  return card;
}
const stored = (config: Config) =>
  Object.keys(readChoices(choosingCard(config).key, localStorage)).sort();

answerNullForFocusElsewhere();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T09:00:00Z') });
  vi.stubGlobal('localStorage', memoryStorage());
  loadPageAnew();
  asked = [];
  // One that never ends here, where no frame is ever drawn.
  motion = 'finished';
  vi.spyOn(Element.prototype, 'animate').mockImplementation(
    () =>
      ({
        get playState() {
          return motion;
        },
        cancel: () => {},
        finished: Promise.resolve(),
      }) as unknown as Animation,
  );
});
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('idle_return as written', () => {
  const read = (written: unknown) => {
    const setup = readIdleReturn(written);
    return typeof setup === 'object'
      ? [setup.minutes, [...setup.parts], setup.devices]
      : (setup ?? 'none');
  };
  const all = ['view', 'today', 'calendars'];
  const user = { condition: 'user', users: ['wall'] };

  it.each([
    [{ minutes: 5, devices: 'all' }, [5, all, 'all']],
    [{ minutes: '5', to: 'today', devices: [user] }, [5, ['today'], [user]]],
    [
      { minutes: 1, to: ['calendars', 'moon', 'view'], devices: user },
      [1, ['view', 'calendars'], [user]],
    ],
    [undefined, 'none'],
    [{ devices: 'all' }, 'none'],
    [5, 'none'],
    [{ minutes: 0, devices: 'all' }, 'minutes'],
    [{ minutes: 2.5, devices: 'all' }, 'minutes'],
    [{ minutes: 'soon', devices: 'all' }, 'minutes'],
    [{ minutes: 5, to: [], devices: 'all' }, 'to'],
    [{ minutes: 5 }, 'devices'],
    [{ minutes: 5, devices: [] }, 'devices'],
    [{ minutes: 5, devices: 'wall' }, 'devices'],
    [{ minutes: 5, devices: true }, 'devices'],
  ])('%j', (written, expected) => {
    expect(read(written)).toEqual(expected);
  });
});

describe('a card that opened as a narrow one and is wide since', () => {
  it('goes back to the start of the width it has, though only its page was changed', async () => {
    const narrow = returning({}, { narrow: { view: 'time_grid', mode: 'day', below: 800 } });
    const [card] = open([narrow]) as Array<Card & { fitToWidth(px: number): void }>;
    card.fitToWidth(690);
    await pass(2000);
    card.fitToWidth(1050);
    await pass(2000);
    expect(shows(card)).toEqual(['grid', [], 'home']);
    card._pages.turnPage(1);
    touch(card);
    await minutes(6);
    expect(shows(card)).toEqual(START);
  });
});

describe('a line that names nothing', () => {
  it('is told once for a card, in a released build’s log too', () => {
    const warns = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const told = () =>
      warns.mock.calls.filter(([text]) => String(text).includes('idle_return: ')).length;
    const config = returning({ devices: undefined }, { card_id: 'wall' });
    const [card] = open([config]);
    card.setConfig({ ...config, title: 'Edited' });
    open([{ ...config, title: 'Again' }]);
    expect(told()).toBe(1);
    open([returning({ devices: undefined }, { card_id: 'phone' })]);
    expect(told()).toBe(2);
    open([returning({}), CARD]);
    expect(told()).toBe(2);
  });
});

describe('a card nobody touches', () => {
  it('goes back to its start once the minutes have passed, and not before', async () => {
    const card = await left(returning({}));
    await pass(5 * MINUTE - 1);
    expect(shows(card)).toEqual(AWAY);
    await pass(1);
    expect(shows(card)).toEqual(START);
  });

  it.each([
    ['view', ['list', [BEN], 'away']],
    ['today', ['month', [BEN], 'home']],
    ['calendars', ['month', [], 'away']],
  ])('takes back its %s alone where only that is named', async (to, expected) => {
    const card = await left(returning({ to }));
    await minutes(5);
    expect(shows(card)).toEqual(expected);
  });

  it('forgets what went back, nothing else of the card and nothing of another', async () => {
    const [anna, ben] = CARD.profiles as Config[];
    const profiles = [{ ...anna, todo_lists: ['todo.anna'] }, ben];
    const config = returning({}, { profiles, title: 'Wall' });
    const other = { ...CARD, title: 'Phone' };
    const [card, beside] = open([config, other]);
    await pass(2000);
    const card8 = choosingCard(config);
    const values: Array<[string, unknown]> = [
      ['view', 'month'],
      ['mode.month', 'weeks'],
      ['count.weeks', 3],
      ['lanes', true],
      ['surface', 'todos'],
      ['sidebarOpen', true],
      ['sidebarMode', 'today'],
      ['sidebarList', 'list:todo.anna'],
      ['destination', 'all'],
      ['full.view', 'month'],
      [`filter.${BEN}`, 'hidden'],
      ['only', 'profile:anna'],
      ['width./wall/home', 320],
      ['listSorts.todo.anna', 'due'],
      ['add', 'event'],
    ];
    const choices = Object.fromEntries(values.map(([name, value]) => [name, { value }]));
    choose(card8.key, choices, localStorage);
    chooseAll(beside);
    const kept = () => JSON.parse(localStorage.getItem(CARD_MEMORY_STORAGE_KEY)!);
    // Its choices alone: what it looks like is noted a while after it has drawn, on a slow machine
    // only by now.
    const others = () => kept().cards[choosingCard(other).key].choices;
    const before = others();
    expect(before).not.toEqual({});
    touch(card);
    await minutes(5);
    expect(stored(config)).toEqual(['add', 'listSorts.todo.anna', 'width./wall/home']);
    expect(others()).toEqual(before);
    expect(shows(beside)).toEqual(AWAY);
  });

  it('scrolls back to where it starts, and folds what was unfolded', async () => {
    // Days that scroll on go back by themselves (`DaysRun.toStart`).
    const card = await left(returning({}, { card_height: 'auto' }));
    const area = card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
    area.scrollTop = 300;
    card.isExpanded = true;
    await minutes(5);
    const now = card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
    expect([now.scrollTop, card.isExpanded]).toEqual([0, false]);
  });

  it('is scrolled back before its height is judged, which opens Day Cards on the day in view', async () => {
    const card = await left(returning({}, { card_height: 'auto' }));
    const area = () => card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
    area().scrollTop = 300;
    const { _dayCards } = card as unknown as { _dayCards: { judge(): void } };
    const judged: number[] = [];
    vi.spyOn(_dayCards, 'judge').mockImplementation(() => void judged.push(area().scrollTop));
    await minutes(5);
    expect(judged.length).toBeGreaterThan(0);
    expect(new Set(judged)).toEqual(new Set([0]));
  });

  it('starts its time over with every touch, key and turn of a wheel', async () => {
    const card = await left(returning({}));
    for (const type of ['pointermove', 'keydown', 'wheel', 'touchmove']) {
      await minutes(4);
      touch(card.shadowRoot!.querySelector('ha-card')!, type, { touches: [] });
    }
    await minutes(4);
    expect(shows(card)).toEqual(AWAY);
    // Elsewhere on the page is nobody at the card.
    touch(document.body);
    await minutes(1);
    expect(shows(card)).toEqual(START);
  });

  it('goes back once for each time somebody was there', async () => {
    const card = await left(returning({}));
    // With the draw a second later that has its dates heard again.
    await pass(5 * MINUTE + TIMING.DATES_UNSAID);
    const updates = vi.spyOn(card as unknown as { requestUpdate(): void }, 'requestUpdate');
    await minutes(3);
    expect(shows(card)).toEqual(START);
    expect(updates.mock.calls.length).toBe(0);
    chooseAll(card);
    touch(card);
    await minutes(5);
    expect(shows(card)).toEqual(START);
  });

  it('goes back beside an equal card, each at its own time', async () => {
    const config = returning({});
    const [first, second] = open([config, config]);
    await pass(2000);
    for (const card of [first, second]) {
      chooseAll(card);
      touch(card);
      await minutes(2);
    }
    await minutes(1);
    // What equal cards remember, they share, and the filter shows at once on both.
    expect([shows(first), shows(second)]).toEqual([START, ['month', [], 'away']]);
    await minutes(2);
    expect(shows(second)).toEqual(START);
    // Their view opened again: neither starts over, and both go on.
    chooseAll(second);
    touch(second);
    await minutes(3);
    const again = open([config, config]);
    await pass(2000);
    expect(again.map((card) => card.requestedView)).toEqual(['month', 'month']);
    await minutes(2);
    expect(shows(again[1])).toEqual(START);
  });

  it('listens to nothing where it returns nowhere', async () => {
    const listens = vi.spyOn(window, 'addEventListener');
    open([CARD, returning({ devices: [] })]);
    await pass(2000);
    const types = listens.mock.calls.map(([type]) => type);
    expect(types).not.toContain('wheel');
    expect(types).not.toContain('pageshow');
  });
});

describe('a card that only asks whether somebody is there', () => {
  const expiring = (id: string) => ({
    id,
    calendars: [{ entity: `calendar.${id}`, allday_expires_at: '10:00' }],
  });
  const quiet = { ...CARD, profiles: [expiring('anna'), expiring('ben')] };

  it.each([
    ['all-day events that are over', quiet],
    ['the next day', { ...CARD, view: 'time_grid', time_grid: { next_day_at: '20:00' } }],
  ])('looks for no dashboard at full size, which has none: %s', async (_for, config) => {
    vi.mocked(dashboardAround).mockClear();
    const full = document.createElement('calendar-card-pro-dev') as unknown as Card;
    Object.assign(full, { overlayFrame: { close: () => {}, hidden: [] } });
    full.setConfig(config);
    full.hass = hass();
    document.body.append(full);
    await pass(2000);
    expect(dashboardAround).not.toHaveBeenCalled();
  });

  it('is not taken for a reloaded one as its return is switched on', async () => {
    await left(quiet);
    const [card] = open([returning({}, { profiles: quiet.profiles })]);
    await pass(2000);
    expect(shows(card)).toEqual(['month', [BEN], 'home']);
  });
});

describe('never under somebody', () => {
  it('while a finger or a button is down, wherever it is let go', async () => {
    for (const [down, up] of [
      ['pointerdown', 'pointerup'],
      ['touchstart', 'touchend'],
    ]) {
      loadPageAnew();
      const card = await left(returning({}));
      touch(card, down, { pointerType: 'mouse', touches: [{}] });
      await minutes(60);
      expect(shows(card)).toEqual(AWAY);
      touch(document.body, up, { pointerType: 'mouse', touches: [] });
      await minutes(4);
      expect(shows(card)).toEqual(AWAY);
      await minutes(1);
      expect(shows(card)).toEqual(START);
    }
  });

  const focusOn = (card: Card, make: () => HTMLElement) => {
    const element = card.shadowRoot!.appendChild(make());
    element.focus();
    return element;
  };

  it('while the keyboard is in the card, and after a tap’s leftover focus it does', async () => {
    let visible = true;
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
      return query === ':focus-visible' ? visible : matches.call(this, query);
    });
    const card = await left(returning({}));
    const button = focusOn(card, () => document.createElement('button'));
    touch(button, 'keydown');
    await minutes(60);
    expect(shows(card)).toEqual(AWAY);
    visible = false;
    await minutes(5);
    expect(shows(card)).toEqual(START);
  });

  it('not for focus Safari shows after a tap, as a script put it there', async () => {
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
      return query === ':focus-visible' || matches.call(this, query);
    });
    for (const press of ['pointerdown', 'touchstart']) {
      loadPageAnew();
      const card = await left(returning({}));
      touch(card, 'keydown');
      touch(card, press, { pointerType: 'touch', touches: [] });
      focusOn(card, () => document.createElement('button'));
      await minutes(5);
      expect(shows(card)).toEqual(START);
    }
  });

  it('while the keyboard is in something the card opened, for as long as it is there', async () => {
    let visible = true;
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
      return query === ':focus-visible' ? visible : matches.call(this, query);
    });
    const card = await left(returning({}));
    const element = document.body.appendChild(document.createElement('div'));
    const button = element
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('button'));
    const close = vi.fn(() => true);
    noteDialog({ element, opener: card, isOpen: () => true, close, holdsInput: () => false });
    button.focus();
    touch(button, 'keydown');
    await minutes(60);
    expect([shows(card), close.mock.calls.length]).toEqual([AWAY, 0]);
    visible = false;
    await minutes(5);
    expect([shows(card), close.mock.calls.length]).toEqual([START, 1]);
  });

  it('while words somebody typed stand in it, but not for a field left empty', async () => {
    const card = await left(returning({}));
    const field = focusOn(card, () => document.createElement('textarea')) as HTMLTextAreaElement;
    // What the card puts there itself is nobody's.
    field.value = '09:00';
    await minutes(14);
    expect(shows(card)).toEqual(AWAY);
    await minutes(1);
    expect(shows(card)).toEqual(START);
    expect(card.shadowRoot!.activeElement).toBeNull();

    chooseAll(card);
    field.value = 'Buy bread';
    touch(field, 'input');
    await minutes(120);
    expect(shows(card)).toEqual(AWAY);
  });

  it('while a page is on its way in', async () => {
    const card = await left(returning({}));
    motion = 'running';
    await minutes(5);
    expect(shows(card)).toEqual(AWAY);
    motion = 'finished';
    await pass(1000);
    expect(shows(card)).toEqual(START);
  });

  it('while the dashboard is being edited, and the whole time over after it', async () => {
    const card = await left(returning({}));
    card.preview = true;
    await minutes(30);
    card.preview = false;
    await card.updateComplete;
    await minutes(4);
    // Editing itself brings a card back to its days.
    expect(shows(card)).toEqual(['month', [BEN], 'home']);
    await minutes(1);
    expect(shows(card)).toEqual(START);
  });
});

describe('something left open above the card', () => {
  const dialog = (opener: Element, { typed = false, stays = false } = {}) => {
    const element = document.body.appendChild(document.createElement('div'));
    let isOpen = true;
    const close = vi.fn(() => {
      if (!stays) isOpen = false;
      return !stays;
    });
    noteDialog({ element, opener, isOpen: () => isOpen, close, holdsInput: () => typed });
    return { element, close };
  };

  it.each([
    [5, 15],
    [10, 30],
  ])('is closed after a longer time: %i minutes, %i', async (short, long) => {
    const card = await left(returning({ minutes: short }));
    const { close } = dialog(card);
    await pass(long * MINUTE - 1);
    expect([shows(card), close.mock.calls.length]).toEqual([AWAY, 0]);
    await pass(1);
    expect([shows(card), close.mock.calls.length]).toEqual([START, 1]);
  });

  it('counts as the card while somebody is in it, a card inside it too', async () => {
    const card = await left(returning({}));
    const full = dialog(card);
    const inner = full.element
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('i'));
    const details = dialog(inner);
    await minutes(14);
    touch(details.element);
    await minutes(14);
    expect(shows(card)).toEqual(AWAY);
    await minutes(1);
    expect(shows(card)).toEqual(START);
    expect([details, full].map(({ close }) => close.mock.invocationCallOrder[0])).toEqual(
      [details, full].map(({ close }) => close.mock.invocationCallOrder[0]).sort((a, b) => a - b),
    );
  });

  it.each([
    ['holds what somebody typed', { typed: true }, 0],
    ['will not close', { stays: true }, 1],
  ])('keeps the card as it is where it %s', async (_what, how, tries) => {
    const card = await left(returning({}));
    const { close } = dialog(card, how);
    await minutes(16);
    expect([shows(card), close.mock.calls.length]).toEqual([AWAY, tries]);
  });

  it.each([
    ['before', true],
    ['after', false],
  ])(
    'is still the card’s once its element is made anew, put in %s the old one goes',
    async (_when, first) => {
      // As Home Assistant does with a dashboard once it is connected again.
      const config = returning({});
      const card = await left(config);
      const { close, element } = dialog(card);
      const again = document.createElement('calendar-card-pro-dev') as unknown as Card;
      again.setConfig(config);
      again.hass = hass('wall');
      const place = card.parentNode as ShadowRoot;
      (place.host as unknown as { lovelace: unknown }).lovelace = {
        config: { views: [{ cards: [config] }] },
        editMode: false,
        urlPath: 'home',
      };
      if (first) place.append(again);
      card.remove();
      if (!first) place.append(again);
      await pass(2000);
      await minutes(12);
      const kept = shows(again);
      expect([kept[0], close.mock.calls.length]).toEqual(['month', 0]);
      // Somebody reads on in it.
      touch(element);
      await minutes(14);
      expect([shows(again), close.mock.calls.length]).toEqual([kept, 0]);
      await minutes(1);
      expect([shows(again), close.mock.calls.length]).toEqual([START, 1]);
    },
  );

  it('is left alone where another card opened it', async () => {
    const card = await left(returning({}));
    const { close } = dialog(document.createElement('div'));
    await minutes(5);
    expect([shows(card), close.mock.calls.length]).toEqual([START, 0]);
  });
});

describe('the devices', () => {
  const wall = { condition: 'user', users: ['wall'] };

  it('named by a user return, and a phone with the same card never', async () => {
    const config = returning({ devices: [wall] });
    const phone = await left(config, { user: 'phone' });
    await minutes(600);
    expect(shows(phone)).toEqual(AWAY);
    const [again] = reload([config], { user: 'phone' });
    await pass(2000);
    expect(shows(again)).toEqual(['month', [BEN], 'home']);
    const [card] = reload([config]);
    await pass(2000);
    expect(shows(card)).toEqual(START);
  });

  it('are judged when it is due, not when the card was opened', async () => {
    const hours = { condition: 'time', after: '20:00', before: '23:00' };
    const card = await left(returning({ devices: [hours] }));
    await minutes(10 * 60);
    expect(shows(card)).toEqual(AWAY);
    await minutes(65);
    expect(shows(card)).toEqual(START);
  });

  it('only Home Assistant can judge wait for its yes', async () => {
    const template = { condition: 'template', value_template: '{{ true }}' };
    const card = await left(returning({ devices: [wall, template] }));
    await minutes(30);
    expect(shows(card)).toEqual(AWAY);
    asked[0].answer(true);
    await minutes(5);
    expect(shows(card)).toEqual(START);
  });
});

describe('a page that slept', () => {
  const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

  it.each(['visibilitychange', 'pageshow'])(
    'returns as it wakes, before anything is drawn (%s)',
    async (type) => {
      const card = await left(returning({}));
      sleep(8 * 60 * MINUTE);
      expect(shows(card)).toEqual(AWAY);
      (type === 'pageshow' ? window : document).dispatchEvent(new Event(type));
      // At once: no timer has run.
      expect(shows(card)).toEqual(START);
    },
  );

  it('stays as it was after a short nap', async () => {
    const card = await left(returning({}));
    sleep(4 * MINUTE);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(shows(card)).toEqual(AWAY);
    await minutes(1);
    expect(shows(card)).toEqual(START);
  });
});

describe('a reload', () => {
  const config = returning({}, { title: 'Reloaded' });
  /** What a card draws first. */
  const firstDrawn = async (card: Card) => {
    await card.updateComplete;
    return card.shadowRoot!.querySelector('.month-weeks') ? 'month' : 'list';
  };

  it('draws the start at once, and forgets a moment later', async () => {
    await left(config);
    const [card] = reload([config]);
    expect(await firstDrawn(card)).toBe('list');
    expect(shows(card)).toEqual(START);
    expect(stored(config)).toEqual([`filter.${BEN}`, 'view']);
    await pass(2000);
    expect(stored(config)).toEqual([]);
    expect(shows(card)).toEqual(START);
  });

  it('needs no Home Assistant for every device, and draws nobody hidden before it is there', async () => {
    await left(config);
    loadPageAnew();
    document.body.replaceChildren();
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig(config);
    const view = document.createElement('div') as unknown as HTMLElement & { lovelace: unknown };
    view.lovelace = { config: { views: [{ cards: [config] }] }, editMode: false, urlPath: 'home' };
    view.append(card);
    document.body.append(view);
    await card.updateComplete;
    expect(shows(card)).toEqual(START);
    card.hass = hass();
    expect(await firstDrawn(card)).toBe('list');
    await pass(2000);
    expect([shows(card), stored(config)]).toEqual([START, []]);
  });

  it('takes back the parts named', async () => {
    const only = returning({ to: 'calendars' }, { title: 'Only' });
    await left(only);
    const [card] = reload([only]);
    await pass(2000);
    expect(shows(card)).toEqual(['month', [], 'home']);
    expect(stored(only)).toEqual(['view']);
  });

  it('leaves everything on a device with minutes alone', async () => {
    const minutesAlone = returning({ devices: undefined }, { title: 'Alone' });
    await left(minutesAlone);
    const [card] = reload([minutesAlone]);
    await pass(2000);
    expect(shows(card)).toEqual(['month', [BEN], 'home']);
  });

  it('forgets nothing for a preview, which may be told so only after its first draw', async () => {
    await left(config);
    const [card] = reload([config]);
    await card.updateComplete;
    card.preview = true;
    await minutes(10);
    expect(stored(config)).toEqual([`filter.${BEN}`, 'view']);
  });

  it('forgets nothing for a card on no dashboard, however long it doesn’t say so', async () => {
    const off = { dashboard: false };
    await left(config, off);
    const all = stored(config);
    const [card] = reload([config], off);
    await pass(60_000);
    expect([shows(card), stored(config)]).toEqual([START, all]);
    // The dashboard's own card beside it shows what it remembers all the same.
    const beside = document.createElement('calendar-card-pro-dev') as unknown as Card;
    beside.setConfig({ ...config });
    beside.hass = hass();
    document.body.append(beside);
    await pass(2000);
    expect(shows(beside).slice(0, 2)).toEqual(['month', [BEN]]);
    // Opened again it still does without them, until somebody chooses.
    document.body.replaceChildren();
    const [again] = open([config], off);
    await pass(2000);
    expect(shows(again)).toEqual(START);
    again._switcher.chooseLayout('grid');
    expect(stored(config)).toEqual(['view']);
    const [last] = open([config], off);
    await pass(2000);
    expect(shows(last)).toEqual(['grid', [], 'home']);
  });

  it('keeps what somebody chooses right after it, and nothing from before', async () => {
    await left(config);
    const [card] = reload([config]);
    await card.updateComplete;
    card._switcher.chooseLayout('grid');
    expect(stored(config)).toEqual(['view']);
    await pass(2000);
    expect(shows(card)).toEqual(['grid', [], 'home']);
    const [again] = open([config]);
    await pass(2000);
    expect(shows(again)).toEqual(['grid', [], 'home']);
  });

  it('is none where the card is only made anew: edited, or its view opened again', async () => {
    await left(config);
    await minutes(4);
    const edited = { ...config, title: 'Edited' };
    const [card] = open([edited]);
    await pass(2000);
    expect(shows(card)).toEqual(['month', [BEN], 'home']);
    const [back] = open([edited]);
    await pass(2000);
    expect(shows(back)).toEqual(['month', [BEN], 'home']);
  });

  it('is none after the card was edited in its place', async () => {
    // As in a pop-up, where no dashboard says that it was edited.
    const alone = { dashboard: false };
    const card = await left(config, alone);
    const edited = { ...config, title: 'In place' };
    card.setConfig(edited);
    chooseAll(card);
    touch(card);
    await pass(2000);
    const [again] = open([edited], alone);
    await pass(2000);
    expect(shows(again)).toEqual(['month', [BEN], 'home']);
  });

  it('goes on with its clock where its view is opened again', async () => {
    await left(config);
    document.body.replaceChildren();
    await minutes(5);
    const [card] = open([config]);
    expect(shows(card)).toEqual(START);
  });

  it('waits for the next idle where Home Assistant answers after the first draw', async () => {
    const template = { condition: 'template', value_template: '{{ true }}' };
    const late = returning({ devices: [template] }, { title: 'Late' });
    await left(late);
    const [card] = reload([late]);
    await pass(2000);
    asked[asked.length - 1].answer(true);
    await minutes(4);
    expect(shows(card)).toEqual(['month', [BEN], 'home']);
    await minutes(1);
    expect(shows(card)).toEqual(START);
  });
});

it('a page after home is another page', () => {
  // The oracle of `shows`: a page asked for is a date, and home is none.
  expect(Paging.pageStart('2026-12-31').getTime()).toBeGreaterThan(Date.now());
});
