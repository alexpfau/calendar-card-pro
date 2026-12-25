/**
 * What a viewer chose on a card stays when somebody edits it: the card itself, on a dashboard.
 *
 * Which card is which is `card-pairing.test.ts`, what is kept `card-memory.test.ts`, and which
 * setting each choice answers to `device-choices.test.ts`. Here is what a person sees: a card is
 * put on a dashboard, someone chooses with its own controls, Home Assistant builds the dashboard
 * anew from another configuration, and the card is there again.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as v7 from './fixtures/v7-oracle/reader.mjs';
import { storeBeforeV8 } from './helpers/device-choice';
import { memoryStorage } from './memory-storage';
import { migrate as intoProfiles } from '../src/config/migrate';
import type * as Types from '../src/config/types';
import { migrate } from '../src/config/v8/migrate';
import { CARD_MEMORY_STORAGE_KEY } from '../src/utils/card-memory';
import { DASHBOARD_NOTE_KEY, reduced } from '../src/utils/dashboard-note';
import * as DeviceChoices from '../src/utils/device-choices';
import '../src/calendar-card-pro';

type Config = Record<string, unknown>;

interface Card extends HTMLElement {
  setConfig(config: Config): void;
  hass: unknown;
  preview: boolean;
  readonly updateComplete: Promise<boolean>;
  readonly effectiveView: Types.EffectiveView;
  readonly requestedView: Types.EffectiveView;
  readonly _calendarFilter: {
    readonly activeHiddenCalendars: ReadonlySet<string>;
    _hideCalendars(next: ReadonlySet<string>, message: string): void;
    toggleCalendar(key: string): void;
  };
  readonly _switcher: { chooseLayout(view: string): void };
  _resetToConfiguration(): void;
}

const TYPE = 'custom:calendar-card-pro-dev';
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

/** Every element a dashboard is made of, as Home Assistant makes them anew for each save. */
function open(
  configs: Config[],
  { path = 'home', editing = false, elsewhere = [] as Config[] } = {},
): Card[] {
  document.body.replaceChildren();
  const view = document.createElement('div') as unknown as HTMLElement & { lovelace: unknown };
  const dashboard = { views: [{ cards: configs }, { cards: elsewhere }] };
  view.lovelace = { config: dashboard, editMode: editing, urlPath: path };
  const cards = configs.map((config) => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig(config);
    card.hass = hass();
    return card;
  });
  document.body.append(view);
  view.attachShadow({ mode: 'open' }).append(...cards);
  return cards;
}

const CARD: Config = {
  type: TYPE,
  title: 'Home',
  view: 'list',
  days_to_show: 5,
  profiles: [
    { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
    { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
  ],
  toolbar: { show: true, view_switcher: true, legend: 'chips' },
};
const BEN = 'profile:ben';
const hides = (card: Card) => [...card._calendarFilter.activeHiddenCalendars];
const choose = (card: Card) => {
  card._switcher.chooseLayout('month');
  card._calendarFilter._hideCalendars(new Set([BEN]), '');
};
const shows = (card: Card) => [card.requestedView, hides(card)];
const settle = () => vi.advanceTimersByTimeAsync(2000);

/** The device's storage, which can refuse, and counts the writes of the store of choices. */
class Device {
  refuses: 'nothing' | 'writing' | 'everything' = 'nothing';
  writes = 0;
  private readonly _items = memoryStorage();

  getItem(key: string): string | null {
    if (this.refuses === 'everything') throw new DOMException('denied', 'SecurityError');
    return this._items.getItem(key);
  }
  setItem(key: string, text: string): void {
    if (this.refuses !== 'nothing') throw new DOMException('full', 'QuotaExceededError');
    if (key === CARD_MEMORY_STORAGE_KEY) this.writes += 1;
    this._items.setItem(key, text);
  }
  removeItem(key: string): void {
    if (this.refuses !== 'nothing') throw new DOMException('denied', 'SecurityError');
    this._items.removeItem(key);
  }
  get length(): number {
    return this._items.length;
  }
  clear(): void {
    this._items.clear();
  }
  key(at: number): string | null {
    return this._items.key(at);
  }
}
let device: Device;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T09:00:00Z') });
  device = new Device();
  vi.stubGlobal('localStorage', device);
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A dashboard this device has seen, with a card somebody chose on. */
async function chosen(beside: Config[] = []) {
  const [card] = open([CARD, ...beside]);
  await settle();
  choose(card);
}

describe('a device nobody chose anything on', () => {
  it('stores nothing, however often it shows the dashboard', async () => {
    open([CARD, { ...CARD, title: 'Kitchen' }]);
    await settle();
    const [card] = open([CARD]);
    await settle();
    // A press and a press back leave the card as its author has it.
    card._switcher.chooseLayout('list');
    expect([device.writes, device.getItem(CARD_MEMORY_STORAGE_KEY)]).toEqual([0, null]);
  });

  it('knows the card from its first choice on, however soon it is edited', async () => {
    const [card] = open([CARD, { ...CARD, title: 'Kitchen' }]);
    await settle();
    card._switcher.chooseLayout('month');
    const [edited, other] = open([
      { ...CARD, title: 'Hall' },
      { ...CARD, title: 'Kitchen' },
    ]);
    expect([edited.requestedView, other.requestedView]).toEqual(['month', 'list']);
  });
});

describe('an edit of the card', () => {
  it('of a title keeps everything, from the first draw on', async () => {
    await chosen();
    const [card] = open([{ ...CARD, title: 'Hall' }]);
    expect(shows(card)).toEqual(['month', [BEN]]);
  });

  it('is written down once the card has drawn, and shows before', async () => {
    await chosen();
    device.writes = 0;
    const [card] = open([{ ...CARD, title: 'Hall' }]);
    await card.updateComplete;
    expect([shows(card), device.writes]).toEqual([['month', [BEN]], 0]);
    await settle();
    expect([shows(card), device.writes]).toEqual([['month', [BEN]], 1]);
  });

  it('is written by nobody who is told a moment later that it is a preview', async () => {
    await chosen();
    device.writes = 0;
    const [card] = open([{ ...CARD, title: 'Hall' }]);
    card.preview = true;
    await settle();
    expect(device.writes).toBe(0);
    card.preview = false;
    await settle();
    expect([shows(card), device.writes]).toEqual([['month', [BEN]], 1]);
  });

  it('is not written for a preview by a press on a card that stands elsewhere', async () => {
    await chosen();
    const before = device.getItem(CARD_MEMORY_STORAGE_KEY);
    const [preview] = open([{ ...CARD, title: 'Hall' }]);
    preview.preview = true;
    await settle();
    // Another card, with no dashboard around it, such as one in a pop-up.
    const other = document.createElement('calendar-card-pro-dev') as unknown as Card;
    const config = { ...CARD, title: 'Pop-up', days_to_show: 2 };
    other.setConfig(config);
    other.hass = hass();
    document.body.append(other);
    other._switcher.chooseLayout('grid');
    await settle();
    expect(device.getItem(CARD_MEMORY_STORAGE_KEY)).not.toBe(before);
    const again = document.createElement('calendar-card-pro-dev') as unknown as Card;
    again.setConfig(CARD);
    again.hass = hass();
    document.body.append(again);
    expect(shows(again)).toEqual(['month', [BEN]]);
  });

  it.each([
    ['turned out to be a preview', (card: Card) => (card.preview = true)],
    ['left the page', (card: Card) => card.remove()],
  ])('is let go of by a card that %s', async (_what, go) => {
    await chosen();
    const before = device.getItem(CARD_MEMORY_STORAGE_KEY);
    const [card] = open([{ ...CARD, title: 'Hall' }]);
    go(card);
    await card.updateComplete;
    // What a press on it came to, if there were one.
    const { _choosing: choosing } = card as unknown as { _choosing: DeviceChoices.ChoosingCard };
    DeviceChoices.resetChoices(choosing, '/home');
    expect(device.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(before);
  });

  it('is written with a press on the card itself, and not once the card has left', async () => {
    await chosen();
    const [card] = open([{ ...CARD, title: 'Hall' }]);
    device.writes = 0;
    const around = card.getRootNode() as ShadowRoot;
    card.remove();
    await settle();
    expect(device.writes).toBe(0);
    around.append(card);
    card._switcher.chooseLayout('grid');
    expect(device.writes).toBe(2);
    const [next] = open([{ ...CARD, title: 'Hall' }]);
    expect(shows(next)).toEqual(['grid', [BEN]]);
  });

  it('shows on a storage that takes nothing, on every load', async () => {
    await chosen();
    device.refuses = 'writing';
    for (let load = 0; load < 2; load += 1) {
      const [card] = open([{ ...CARD, title: 'Hall' }]);
      await settle();
      expect(shows(card)).toEqual(['month', [BEN]]);
    }
  });

  it('that moves a calendar hidden by itself leaves it hidden', async () => {
    const [anna, ben] = CARD.profiles as Config[];
    const two = { ...ben, calendars: ['calendar.ben', 'calendar.school'] };
    const before = { ...CARD, profiles: [anna, two] };
    const [card] = open([before]);
    await settle();
    card._calendarFilter._hideCalendars(new Set(['source:ben/calendar.school']), '');
    const joined = { ...anna, calendars: ['calendar.anna', 'calendar.school'] };
    const [edited] = open([{ ...before, profiles: [joined, ben] }]);
    expect(hides(edited)).toEqual(['source:anna/calendar.school']);
    // To somebody new, who holds nothing else: hidden as a whole.
    await settle();
    const zoe = { id: 'zoe', name: 'Zoe', calendars: ['calendar.school'] };
    const [last] = open([{ ...before, profiles: [anna, ben, zoe] }]);
    expect(hides(last)).toEqual(['profile:zoe']);
  });

  describe('that moves a calendar on, one edit after the other,', () => {
    const profile = (id: string, ...calendars: string[]) => ({
      id,
      name: id,
      calendars: calendars.map((name) => `calendar.${name}`),
    });
    const holding = (...profiles: Config[]): Config => ({ ...CARD, profiles });
    /** The calendars hidden, whatever the filter calls them, once the card is on the page. */
    const load = async (config: Config) => {
      const [card] = open([config]);
      const first = hides(card);
      await settle();
      expect(hides(card)).toEqual(first);
      return card;
    };
    const press = (card: Card, key: string) => card._calendarFilter.toggleCalendar(key);
    const TWO = holding(profile('anna', 'anna'), profile('ben', 'ben', 'work'));

    it('leaves it hidden where it was its profile’s only one while someone pressed another', async () => {
      press(await load(TWO), 'source:ben/calendar.ben');
      const alone = holding(profile('anna', 'anna'), profile('ben', 'work'), profile('ivy', 'ben'));
      const card = await load(alone);
      expect(hides(card)).toEqual(['profile:ivy']);
      press(card, 'profile:anna');
      expect(hides(card)).toEqual(['profile:ivy', 'profile:anna']);
      press(card, 'profile:anna');
      const back = await load(
        holding(profile('anna', 'anna', 'ben'), profile('ben', 'work'), profile('ivy', 'home')),
      );
      expect(hides(back)).toEqual(['source:anna/calendar.ben']);
    });

    it('leaves both hidden that were hidden one by one, till their profile’s chip was gray', async () => {
      const card = await load(TWO);
      press(card, 'source:ben/calendar.ben');
      press(card, 'source:ben/calendar.work');
      expect(hides(card)).toEqual([BEN]);
      press(card, 'profile:anna');
      press(card, 'profile:anna');
      const moved = holding(profile('anna', 'anna', 'work'), profile('ben', 'ben', 'home'));
      expect(hides(await load(moved))).toEqual([
        'source:ben/calendar.ben',
        'source:anna/calendar.work',
      ]);
    });

    /** The control a viewer presses, as the card draws it. */
    const click = async (card: Card, selector: string) => {
      card.shadowRoot!.querySelector<HTMLElement>(selector)!.click();
      await card.updateComplete;
    };
    const MOVED = holding(profile('anna', 'anna', 'work'), profile('ben', 'ben'));
    const inMenu = (config: Config) => ({ ...config, toolbar: { show: true, legend: 'menu' } });
    const HEAD = '.legend-menu-row[data-person="profile:ben"] input';
    const ROW = '.legend-menu-row[data-calendar="source:ben/calendar.work"] input';

    it('shows one that was hidden with its whole profile, by the profile’s chip', async () => {
      await click(await load(TWO), '.toolbar-legend [data-calendar="profile:ben"]');
      expect(hides(await load(MOVED))).toEqual([BEN]);
    });

    it('and by the profile’s checkbox in the menu', async () => {
      const card = await load(inMenu(TWO));
      await click(card, HEAD);
      expect(hides(card)).toEqual([BEN]);
      expect(hides(await load(inMenu(MOVED)))).toEqual([BEN]);
    });

    it('but not one that was hidden by its own row there', async () => {
      const card = await load(inMenu(TWO));
      await click(card, '.legend-menu-disclose');
      await click(card, ROW);
      expect(hides(card)).toEqual(['source:ben/calendar.work']);
      expect(hides(await load(inMenu(MOVED)))).toEqual(['source:anna/calendar.work']);
    });

    it('shows one somebody showed again', async () => {
      press(await load(TWO), 'source:ben/calendar.ben');
      const alone = holding(profile('anna', 'anna'), profile('ben', 'work'), profile('ivy', 'ben'));
      const card = await load(alone);
      press(card, 'profile:ivy');
      expect(hides(card)).toEqual([]);
      expect(hides(await load({ ...alone, title: 'Hall' }))).toEqual([]);
    });
  });

  it('of the layout takes the layout alone', async () => {
    await chosen();
    const [card] = open([{ ...CARD, view: 'grid' }]);
    expect(shows(card)).toEqual(['grid', [BEN]]);
  });

  it('of who starts hidden takes the choice about him alone', async () => {
    await chosen();
    const [anna, ben] = CARD.profiles as Config[];
    const profiles = [{ ...anna, hidden_by_default: true }, ben];
    const [card] = open([{ ...CARD, profiles }]);
    expect(card.requestedView).toBe('month');
    expect(hides(card).sort()).toEqual(['profile:anna', BEN]);
  });

  it('undone brings everything back', async () => {
    await chosen();
    open([{ ...CARD, view: 'grid' }]);
    const [card] = open([CARD]);
    expect(shows(card)).toEqual(['month', [BEN]]);
  });

  it('keeps each card’s own, whichever comes first', async () => {
    const other = { ...CARD, title: 'Work', view: 'grid', height: '300px' };
    for (const order of [(cards: Config[]) => cards, (cards: Config[]) => cards.reverse()]) {
      localStorage.clear();
      await chosen([other]);
      const now = order([
        { ...CARD, title: 'x' },
        { ...other, title: 'y' },
      ]);
      const cards = open(now);
      const mine = cards[now.findIndex(({ title }) => title === 'x')];
      const theirs = cards[now.findIndex(({ title }) => title === 'y')];
      expect(shows(mine)).toEqual(['month', [BEN]]);
      expect(shows(theirs)).toEqual(['grid', []]);
    }
  });

  it('on a view that is not open is taken up as well', async () => {
    await chosen();
    const edited = { ...CARD, title: 'x' };
    const other = {
      ...CARD,
      title: 'Other',
      profiles: [{ id: 'leo', calendars: ['calendar.leo'] }],
    };
    open([other], { elsewhere: [edited] });
    await settle();
    const [card] = open([{ ...edited, title: 'y' }]);
    expect(shows(card)).toEqual(['month', [BEN]]);
  });
});

describe('what the menu beside the date chose', () => {
  /** The heading's words for how the card is drawn, and its columns. */
  const drawn = (card: Card) => [
    card.shadowRoot!.querySelector('.mode-button')?.getAttribute('aria-label'),
    (card as unknown as { _columnCount: number })._columnCount,
  ];
  const press = async (card: Card, selector: string) => {
    card.shadowRoot!.querySelector<HTMLElement>(selector)!.click();
    await card.updateComplete;
  };
  const measured = async (card: Card, px: number) => {
    (card as unknown as { fitToWidth(px: number): void }).fitToWidth(px);
    await card.updateComplete;
    return card;
  };
  const GRID: Config = {
    ...CARD,
    config_version: 8,
    view: 'time_grid',
    days_to_show: undefined,
    time_grid: { days: { days_to_show: 5 } },
    toolbar: { show: true },
  };

  it('stays through an edit, but for the setting that was changed', async () => {
    let card = await measured(open([GRID])[0], 1400);
    await settle();
    await press(card, '.mode-step[aria-label="Fewer days"]');
    await press(card, '.mode-switch');
    expect(drawn(card)).toEqual(['Mode: Several Days, 4 Days, Lanes', 4]);

    card = await measured(open([{ ...GRID, title: 'Hall' }])[0], 1400);
    await settle();
    expect(drawn(card)).toEqual(['Mode: Several Days, 4 Days, Lanes', 4]);

    const days = { ...GRID, title: 'Hall', time_grid: { days: { days_to_show: 6 } } };
    card = await measured(open([days])[0], 1400);
    await settle();
    expect(drawn(card)).toEqual(['Mode: Several Days, 6 Days, Lanes', 6]);
  });

  it('of Agenda stays its Summary, which the List draws as well', async () => {
    let card = await measured(open([{ ...GRID, view: 'agenda' }])[0], 1400);
    await settle();
    await press(card, '.mode-menu [data-mode="summary"]');
    expect(drawn(card)[0]).toBe('Mode: Summary');
    card = await measured(open([{ ...GRID, view: 'agenda', title: 'Hall' }])[0], 1400);
    await settle();
    expect(drawn(card)[0]).toBe('Mode: Summary');
    const cards = { ...GRID, view: 'agenda', title: 'Hall', agenda: { mode: 'day_cards' } };
    card = await measured(open([cards])[0], 1400);
    await settle();
    expect(drawn(card)[0]).toBe('Mode: Day Cards');
  });

  it('answers to the start the card had where it is narrow', async () => {
    const phone = { ...GRID, narrow: { view: 'month', below: 700 } };
    let card = await measured(open([phone])[0], 500);
    await settle();
    expect(card.requestedView).toBe('month');
    await press(card, '.view-switcher-pill, .view-switcher-segment[data-view="agenda"]');
    if (card.requestedView === 'month') await press(card, '.layout-menu-row[data-view="agenda"]');
    expect(card.requestedView).toBe('list');

    const wall = { ...phone, view: 'month' };
    card = await measured(open([wall])[0], 500);
    await settle();
    expect(card.requestedView).toBe('list');

    // The next pick answers to that start too, though this load never drew it.
    card._switcher.chooseLayout('grid');
    card = await measured(open([{ ...wall, view: 'agenda' }])[0], 500);
    await settle();
    expect(card.requestedView).toBe('grid');

    card = await measured(open([{ ...wall, narrow: { view: 'agenda', below: 700 } }])[0], 500);
    await settle();
    expect(card.requestedView).toBe('list');
  });

  it('answers to it for To-dos as well, and is not started over by it', async () => {
    const lists = { id: 'house', todo_lists: ['todo.house'] };
    const phone = {
      ...GRID,
      profiles: [...(CARD.profiles as Config[]), lists],
      narrow: { view: 'todos', below: 700 },
    };
    const shown = (card: Card) => (card as unknown as { _todosShown: boolean })._todosShown;
    let card = await measured(open([phone])[0], 500);
    await settle();
    expect(shown(card)).toBe(true);
    card._switcher.chooseLayout('grid');
    expect(shown(card)).toBe(false);
    for (const edit of [{}, { view: 'todos' }]) {
      card = await measured(open([{ ...phone, ...edit }])[0], 500);
      await settle();
      expect([edit, shown(card)]).toEqual([edit, false]);
    }
  });
});

describe('a card turned narrow since', () => {
  it('stays on the To-dos view somebody chose, whatever its narrow start says', async () => {
    const lists = { id: 'house', todo_lists: ['todo.house'] };
    const tablet = {
      ...CARD,
      profiles: [...(CARD.profiles as Config[]), lists],
      narrow: { view: 'month', below: 700 },
    };
    type Todos = Card & { _todosShown: boolean; fitToWidth(px: number): void };
    const load = async (px: number) => {
      const card = open([tablet])[0] as Todos;
      card.fitToWidth(px);
      await card.updateComplete;
      await settle();
      return card;
    };
    (await load(1000))._switcher.chooseLayout('todos');
    expect((await load(500))._todosShown).toBe(true);
  });
});

describe('while somebody edits', () => {
  it('nothing is written on a dashboard in edit mode', async () => {
    await chosen();
    device.writes = 0;
    const before = localStorage.getItem(CARD_MEMORY_STORAGE_KEY);
    // A card in a stack is put on the page before it is told, so it looks at the dashboard first.
    const [card] = open([{ ...CARD, title: 'x' }], { editing: true });
    card.preview = true;
    card._switcher.chooseLayout('grid');
    await settle();
    expect(device.writes).toBe(0);
    expect(localStorage.getItem(CARD_MEMORY_STORAGE_KEY)).toBe(before);
  });

  it('nothing is written by the preview in the editor, which stands on no dashboard', async () => {
    await chosen();
    device.writes = 0;
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig({ ...CARD, title: 'x' });
    card.preview = true;
    card.hass = hass();
    document.body.append(card);
    card._calendarFilter._hideCalendars(new Set(['profile:anna']), '');
    await settle();
    expect(device.writes).toBe(0);
  });

  it('the choices are back once editing ends', async () => {
    await chosen();
    const [card] = open([{ ...CARD, title: 'x' }], { editing: true });
    card.preview = true;
    await settle();
    (
      card.getRootNode() as ShadowRoot & { host: { lovelace: { editMode: boolean } } }
    ).host.lovelace.editMode = false;
    card.preview = false;
    await settle();
    expect(shows(card)).toEqual(['month', [BEN]]);
  });
});

describe('a choice always shows at once', () => {
  it('where the storage takes nothing', async () => {
    const [card] = open([CARD]);
    await settle();
    device.refuses = 'writing';
    choose(card);
    expect(shows(card)).toEqual(['month', [BEN]]);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(shows(card)).toEqual(['month', [BEN]]);
    card._resetToConfiguration();
    expect(shows(card)).toEqual(['list', []]);
  });

  it('and stays, whatever is settled before the card comes back to the page', async () => {
    const [card] = open([CARD]);
    await settle();
    const place = card.parentNode as ShadowRoot;
    device.refuses = 'writing';
    choose(card);
    device.refuses = 'nothing';
    open([{ ...CARD, title: 'Work' }], { path: 'work' });
    await settle();
    document.body.append(place.host);
    await settle();
    expect(shows(card)).toEqual(['month', [BEN]]);
  });

  it('in one write for all the filter changes', async () => {
    const [card] = open([CARD]);
    await settle();
    // Past the device's first choice, which brings the dashboard's cards along.
    card._switcher.chooseLayout('month');
    device.writes = 0;
    card._calendarFilter._hideCalendars(new Set([BEN, 'profile:anna']), '');
    expect(device.writes).toBe(1);
  });

  it('where the storage cannot even be read', async () => {
    device.refuses = 'everything';
    const [card] = open([CARD]);
    await settle();
    choose(card);
    expect(shows(card)).toEqual(['month', [BEN]]);
    card._resetToConfiguration();
    expect(shows(card)).toEqual(['list', []]);
  });

  it('in a tab that still shows the card as it was, which changes nothing for the others', async () => {
    const [old] = open([CARD]);
    await settle();
    choose(old);
    const stale = old.parentNode as ShadowRoot;
    vi.advanceTimersByTime(60_000);
    const edited = { ...CARD, title: 'Hall' };
    const [card] = open([edited]);
    expect(shows(card)).toEqual(['month', [BEN]]);
    await settle();
    document.body.append(stale.host);
    old._switcher.chooseLayout('grid');
    old._calendarFilter._hideCalendars(new Set(), '');
    await settle();
    expect(shows(old)).toEqual(['grid', []]);
    expect(shows(open([edited])[0])).toEqual(['month', [BEN]]);
    document.body.append(stale.host);
    old._resetToConfiguration();
    expect(shows(old)).toEqual(['list', []]);
    expect(shows(open([edited])[0])).toEqual(['list', []]);
  });
});

describe('a tab that still shows the card as it was', () => {
  it('keeps showing it so when another settles the edit, and when it comes back', async () => {
    const [old] = open([CARD]);
    await settle();
    choose(old);
    const stale = old.parentNode as ShadowRoot;
    const oldValue = device.getItem(CARD_MEMORY_STORAGE_KEY);
    vi.advanceTimersByTime(60_000);
    open([{ ...CARD, title: 'Hall' }]);
    await settle();
    document.body.append(stale.host);
    const event = new StorageEvent('storage', {
      key: CARD_MEMORY_STORAGE_KEY,
      oldValue,
      newValue: device.getItem(CARD_MEMORY_STORAGE_KEY),
    });
    Object.defineProperty(event, 'storageArea', { value: device });
    window.dispatchEvent(event);
    expect(shows(old)).toEqual(['month', [BEN]]);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(shows(old)).toEqual(['month', [BEN]]);
  });
});

describe('looking at the dashboard', () => {
  it('finds the choices of a card configured after another worked them out', async () => {
    const hall = { ...CARD, title: 'Hall', days_to_show: 9, height: '300px', event_spacing: '9px' };
    const [, card] = open([hall, CARD]);
    await settle();
    choose(card);
    // On a slow device Home Assistant puts the first card on the page before it makes the next.
    const edited = { ...CARD, title: 'Den' };
    const [first, second] = open([{ ...hall, title: 'Attic' }, edited]);
    const place = first.parentNode as ShadowRoot;
    second.remove();
    const late = document.createElement('calendar-card-pro-dev') as unknown as Card;
    late.setConfig(edited);
    late.hass = hass();
    place.append(late);
    expect(shows(late)).toEqual(['month', [BEN]]);
  });

  it('waits until the card has drawn where this device has not seen the dashboard', async () => {
    await chosen();
    device.writes = 0;
    const [card] = open([CARD], { path: 'wall' });
    await card.updateComplete;
    expect(device.writes).toBe(0);
    await settle();
    expect(localStorage.getItem(CARD_MEMORY_STORAGE_KEY)).toContain('wall');
  });

  it('happens once for all of its cards', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...CARD, title: `${i}` }));
    await chosen();
    device.writes = 0;
    open(many);
    await settle();
    expect(device.writes).toBe(1);
    open(many.map((config) => ({ ...config, height: '300px' })));
    await settle();
    expect(device.writes).toBe(2);
    open(many.map((config) => ({ ...config, height: '300px' })));
    await settle();
    expect(device.writes).toBe(2);
  });
});

describe('the first save in v8, before this device came back', () => {
  const V7: Config = {
    type: TYPE,
    config_version: 7,
    view: 'list',
    days_to_show: 5,
    profiles: CARD.profiles,
    tap_action: { action: 'url', url_path: '/a?token=1' },
    toolbar: { show: true, view_switcher: true, legend: 'chips' },
  };
  const PEOPLE = CARD.profiles as Config[];
  const SAVED: Config = { ...migrate(V7), title: 'Hall' };
  const CHOICE = { view: 'month', hidden: [BEN] };
  /** What v7.3 leaves on a device that saw these cards. */
  const note = (cards: Config[], path = 'home') => {
    const noted = cards.map((written) => {
      const { config, receipt } = intoProfiles(written);
      const [key, was] = [v7.fingerprint(config), v7.fingerprint(written)];
      const older = was !== key && { was: [was, receipt.successors] };
      return { key, config: reduced(config), ...older };
    });
    localStorage.setItem(
      DASHBOARD_NOTE_KEY,
      JSON.stringify({ version: 1, dashboards: [[path, TYPE, noted]] }),
    );
  };

  it('starts over without a note', () => {
    storeBeforeV8(V7, CHOICE);
    expect(shows(open([SAVED])[0])).toEqual(['list', []]);
  });

  it('keeps everything with one, from the first draw on, and lets go of the note', async () => {
    storeBeforeV8(V7, CHOICE);
    note([V7]);
    const [card] = open([SAVED]);
    expect(shows(card)).toEqual(['month', [BEN]]);
    await settle();
    expect(localStorage.getItem(DASHBOARD_NOTE_KEY)).toBeNull();
    expect(shows(open([{ ...SAVED, title: 'Den' }])[0])).toEqual(['month', [BEN]]);
  });

  it('drops the choice whose setting that save changed', () => {
    storeBeforeV8(V7, CHOICE);
    note([V7]);
    expect(shows(open([{ ...SAVED, view: 'time_grid' }])[0])).toEqual(['grid', [BEN]]);
  });

  it('knows a card written before profiles, whose choices are kept under its YAML', () => {
    const old = { type: TYPE, entities: ['calendar.anna', 'calendar.ben'], toolbar: V7.toolbar };
    storeBeforeV8(old, { view: 'month', hidden: ['calendar.ben'] });
    note([old]);
    expect(shows(open([{ ...migrate(old), title: 'Hall' }])[0])).toEqual(['month', [BEN]]);
  });

  it('tells two alike apart, one edited', () => {
    const other = { ...V7, days_to_show: 7 };
    storeBeforeV8(V7, CHOICE);
    note([V7, other]);
    const cards = open([{ ...migrate(other), title: 'Den' }, V7]);
    expect(cards.map(shows)).toEqual([
      ['list', []],
      ['month', [BEN]],
    ]);
  });

  it('knows a card that took an id with that save, or an id alone', () => {
    for (const saved of [
      { ...SAVED, card_id: 'k3f9x2ab' },
      { ...V7, card_id: 'k3f9x2ab' },
    ]) {
      localStorage.clear();
      storeBeforeV8(V7, CHOICE);
      note([V7]);
      expect(shows(open([saved])[0])).toEqual(['month', [BEN]]);
    }
  });

  it('tells apart by an id alone what the note says the same of', () => {
    // It leaves out where a tap leads.
    const other = { ...V7, tap_action: { action: 'url', url_path: '/b' } };
    storeBeforeV8(V7, CHOICE);
    note([other, V7]);
    const cards = open([
      { ...other, card_id: 'a1' },
      { ...V7, card_id: 'b2' },
    ]);
    expect(cards.map(shows)).toEqual([
      ['list', []],
      ['month', [BEN]],
    ]);
  });

  describe('keeps the rest of the note', () => {
    const KITCHEN = { ...V7, title: 'Kitchen', days_to_show: 9 };
    const noted = () =>
      JSON.parse(localStorage.getItem(DASHBOARD_NOTE_KEY) ?? '{"dashboards":[]}').dashboards.map(
        ([path]: [string]) => path,
      );
    const openEdited = async (card: Config, path: string) => {
      const [edited] = open([{ ...migrate(card), title: 'Den' }], { path });
      const shown = shows(edited);
      await settle();
      return shown;
    };
    beforeEach(() => {
      storeBeforeV8(V7, CHOICE);
      note([KITCHEN], 'kitchen');
      const { dashboards } = JSON.parse(localStorage.getItem(DASHBOARD_NOTE_KEY)!);
      note([V7], 'hall');
      const both = JSON.parse(localStorage.getItem(DASHBOARD_NOTE_KEY)!);
      both.dashboards.push(...dashboards);
      localStorage.setItem(DASHBOARD_NOTE_KEY, JSON.stringify(both));
    });

    it('for a dashboard not opened yet', async () => {
      storeBeforeV8(KITCHEN, { view: 'grid', hidden: [] });
      expect(await openEdited(V7, 'hall')).toEqual(['month', [BEN]]);
      expect(noted()).toEqual(['kitchen']);
      expect(await openEdited(KITCHEN, 'kitchen')).toEqual(['grid', []]);
      expect(noted()).toEqual([]);
    });

    it('but not once v7’s choices are all found', async () => {
      await openEdited(V7, 'hall');
      expect(noted()).toEqual([]);
    });
  });

  describe('two cards the note says the same of', () => {
    // It leaves out where a tap leads, and both start with Ben hidden.
    const at = (url_path: string): Config => ({
      ...V7,
      tap_action: { action: 'url', url_path },
      profiles: [PEOPLE[0], { ...PEOPLE[1], hidden_by_default: true }],
    });
    const [KITCHEN, GUEST] = [at('/kitchen'), at('/guest')];
    const orders = [
      ['first', [KITCHEN, GUEST]],
      ['last', [GUEST, KITCHEN]],
    ] as const;

    it.each(orders)('give nobody the other’s, the one that is gone %s', async (_name, were) => {
      storeBeforeV8(KITCHEN, { view: 'month', hidden: [] });
      note([...were]);
      const edited = { ...migrate(GUEST), title: 'Den' };
      expect(shows(open([edited])[0])).toEqual(['list', [BEN]]);
      await settle();
      expect(shows(open([edited])[0])).toEqual(['list', [BEN]]);
      // The other's stays where v7 kept it, for its deletion to be undone.
      expect(shows(open([KITCHEN])[0])).toEqual(['month', []]);
    });

    it.each(orders)('keep each its own, the one with a choice %s and not edited', (_name, were) => {
      storeBeforeV8(KITCHEN, { view: 'month', hidden: [] });
      note([...were]);
      const edited = { ...migrate(GUEST), title: 'Den' };
      expect(open([KITCHEN, edited]).map(shows)).toEqual([
        ['month', []],
        ['list', [BEN]],
      ]);
    });
  });

  it('forgets nothing v7 kept while the storage takes nothing new', async () => {
    const edited = { ...V7, title: 'Hall' };
    storeBeforeV8(V7, { view: 'month', hidden: [] });
    storeBeforeV8(edited, { view: 'grid', hidden: [BEN] });
    note([V7]);
    const full = vi.spyOn(device, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(shows(open([edited])[0])).toEqual(['grid', [BEN]]);
    await settle();
    expect(localStorage.getItem(DASHBOARD_NOTE_KEY)).not.toBeNull();
    full.mockRestore();
    for (let load = 0; load < 2; load++) {
      expect(shows(open([edited])[0])).toEqual(['grid', [BEN]]);
      await settle();
    }
    expect(localStorage.getItem(DASHBOARD_NOTE_KEY)).toBeNull();
  });

  it('reads past what is damaged in it, one card at a time', async () => {
    const attic = { ...V7, title: 'Attic', days_to_show: 9 };
    storeBeforeV8(V7, CHOICE);
    storeBeforeV8(attic, { hidden: [BEN] });
    note([V7, attic, { ...attic, title: 'Porch' }]);
    const written = JSON.parse(localStorage.getItem(DASHBOARD_NOTE_KEY)!);
    const [, second, third] = written.dashboards[0][2];
    // What a card before profiles became, with a number where a list belongs.
    Object.assign(second, { key: 'x', was: [second.key, { [BEN]: 17 }] });
    third.config = 17;
    localStorage.setItem(DASHBOARD_NOTE_KEY, JSON.stringify(written));
    const cards = open([SAVED, { ...migrate(attic), title: 'Den' }]);
    expect(cards.map(shows)).toEqual([
      ['month', [BEN]],
      ['list', []],
    ]);
  });

  it.each([
    ['nobody chose anything', undefined],
    ['v7’s choices were all found', CHOICE],
  ])('leaves one of a later version alone where %s', async (_name, choice) => {
    if (choice) storeBeforeV8(V7, choice);
    note([V7]);
    const later = JSON.stringify({
      ...JSON.parse(localStorage.getItem(DASHBOARD_NOTE_KEY)!),
      version: 9,
    });
    localStorage.setItem(DASHBOARD_NOTE_KEY, later);
    expect(shows(open([V7])[0])).toEqual(choice ? ['month', [BEN]] : ['list', []]);
    await settle();
    expect(localStorage.getItem(DASHBOARD_NOTE_KEY)).toBe(later);
  });

  it('asks once for all cards whether there is anything to start from', () => {
    const cards = (count: number) =>
      Array.from({ length: count }, (_, at) => ({ ...V7, title: `Card ${at}` }));
    const reads = (count: number) => {
      const read = vi.spyOn(device, 'getItem');
      open(cards(count));
      const asked = read.mock.calls.filter(([key]) => /choice|memory|dashboards/.test(key)).length;
      read.mockRestore();
      return asked;
    };
    const one = reads(1);
    // Fewer than the six for each card there were before the note.
    expect(reads(11) - one).toBe(10 * 4);
  });

  it('leaves no note, and reads none, where nobody ever chose anything', async () => {
    note([V7]);
    const read = vi.spyOn(JSON, 'parse');
    expect(shows(open([SAVED])[0])).toEqual(['list', []]);
    expect(read.mock.calls.filter(([text]) => text.includes('dashboards'))).toEqual([]);
    read.mockRestore();
    await settle();
    const left = [DASHBOARD_NOTE_KEY, CARD_MEMORY_STORAGE_KEY].map((key) =>
      localStorage.getItem(key),
    );
    expect(left).toEqual([null, null]);
  });

  it('goes by what this version knows, on a device that was back on v7.3 for a while', async () => {
    storeBeforeV8(V7, CHOICE);
    open([V7]);
    await settle();
    // Back there, somebody picks another layout, and v7.3 notes the dashboard again.
    storeBeforeV8(V7, { view: 'grid', hidden: [] });
    note([{ ...V7, title: 'Older' }]);
    expect(shows(open([V7])[0])).toEqual(['month', [BEN]]);
    await settle();
    expect(localStorage.getItem(DASHBOARD_NOTE_KEY)).toBeNull();
    // Edited there, too: known by the record of the last visit here.
    expect(shows(open([{ ...V7, title: 'Hall' }])[0])).toEqual(['month', [BEN]]);
  });

  it('takes what v7 kept for the card as it is now over an older note', () => {
    const edited = { ...V7, title: 'Hall' };
    storeBeforeV8(V7, CHOICE);
    note([V7]);
    storeBeforeV8(edited, { view: 'grid', hidden: [] });
    expect(shows(open([edited])[0])).toEqual(['grid', []]);
  });
});
