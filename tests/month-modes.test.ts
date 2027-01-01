/**
 * Month's three modes (backlog item 775): which one a card draws, at its width and in the height it
 * is given; the Day List's words for a day the filter emptied; the small weeks alone where a card is
 * too low for a list; and the month a page of weeks is headed by.
 *
 * happy-dom lays nothing out, so the boxes the card judges by are given here, by class.
 *
 * Wednesday, November 18, 2026, 10:00 UTC; Mondays first. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { drawnText as text } from './helpers/drawn-text';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import * as CardSize from '../src/rendering/card-size';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { cardStyles } from '../src/rendering/styles';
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

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  layout?: string;
  updateEvents(force?: boolean): Promise<void>;
  requestUpdate(): void;
  updateComplete: Promise<boolean>;
  setPreviewFullSize(full: boolean): void;
  readonly given: { readonly config: Record<string, unknown> };
  readonly _month: {
    readonly drawnMode: string;
    modeFits(mode: string): true | string;
  };
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];
  readonly targets = new Set<Element>();
  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.add(target);
  }
  unobserve(target: Element): void {
    this.targets.delete(target);
  }
  disconnect(): void {
    this.targets.clear();
  }
}

const EVENTS = [
  { calendar: 'calendar.anna', summary: 'Swim', day: '2026-11-18', from: '12:00', to: '13:00' },
  { calendar: 'calendar.ben', summary: 'Piano', day: '2026-11-20', from: '16:00', to: '17:00' },
];

const hass = (): Types.Hass =>
  ({
    states: Object.fromEntries(
      ['Anna', 'Ben'].map((name) => [
        `calendar.${name.toLowerCase()}`,
        {
          entity_id: `calendar.${name.toLowerCase()}`,
          state: 'off',
          attributes: { friendly_name: name },
        },
      ]),
    ),
    language: 'en',
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: {},
    themes: { darkMode: false },
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: (_method: string, path: string) =>
      Promise.resolve(
        EVENTS.filter((event) => path.startsWith(`calendars/${event.calendar}?`)).map((event) => ({
          summary: event.summary,
          start: { dateTime: `${event.day}T${event.from}:00Z` },
          end: { dateTime: `${event.day}T${event.to}:00Z` },
        })),
      ),
  }) as unknown as Types.Hass;

/** The heights the card reads, by the first selector an element matches. */
let heights: Array<[selector: string, px: number]> = [];
const heightOf = (element: Element) =>
  heights.find(([selector]) => element.matches(selector))?.[1] ?? 0;

/** A small month's boxes in an events area this tall: weekday names of 26 px, weeks of 51. */
const small = (area: number): typeof heights => [
  ['ha-card', area + 140],
  ['.content-container', area],
  ['.month-weekdays', 26],
  ['.month-week', 51],
  ['.month-container', 26 + 6 * 51],
  ['.month-day-list', 90],
  ['.month-day-list-rows', 50],
  ['.month-day-list-more', 28],
  ['.month-day-list-empty', 28],
];

let dialogs: string[] = [];
const record = (event: Event) => dialogs.push((event as CustomEvent).detail.dialogTag);
const originals = ['offsetHeight', 'offsetWidth', 'offsetTop', 'clientHeight'].map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

const define = (name: string, get: (this: HTMLElement) => number) =>
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
  RecordingResizeObserver.instances = [];
  heights = [];
  dialogs = [];
  document.addEventListener('show-dialog', record);
  define('offsetHeight', function () {
    return heightOf(this);
  });
  define('clientHeight', function () {
    return heightOf(this);
  });
  define('offsetWidth', function () {
    return heightOf(this) > 0 ? 300 : 0;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const height = heightOf(this);
    const top = this.matches('.month-day-list-rows') ? 40 : 0;
    return { top, bottom: top + height, height, width: height > 0 ? 300 : 0, left: 0 } as DOMRect;
  });
});

afterEach(() => {
  document.removeEventListener('show-dialog', record);
  document.body.replaceChildren();
  vi.restoreAllMocks();
  for (const [name, original] of originals) {
    if (original) Object.defineProperty(HTMLElement.prototype, name, original);
    else Reflect.deleteProperty(HTMLElement.prototype, name);
  }
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const settle = async (card: CardUnderTest) => {
  await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  await card.updateComplete;
};

let widthNow = 0;

async function setWidth(card: CardUnderTest, width: number): Promise<void> {
  widthNow = width;
  for (const observer of RecordingResizeObserver.instances) {
    observer.callback([{ contentRect: { width } }]);
  }
  await settle(card);
}

/**
 * The events area this tall, which the card hears as a browser tells it: from what it watches, at
 * the width it had. Nothing asks it to update.
 */
async function setArea(
  card: CardUnderTest,
  area: number,
  more: typeof heights = [],
): Promise<void> {
  heights = [...more, ...small(area)];
  for (const { targets, callback } of RecordingResizeObserver.instances) {
    if (targets.has(card)) callback([{ contentRect: { width: widthNow } }]);
  }
  await settle(card);
}

async function mount(
  month: Record<string, unknown> | undefined,
  width: number,
  rest: Record<string, unknown> = {},
  layout?: string,
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (layout) card.layout = layout;
  card.setConfig({
    config_version: 8,
    view: 'month',
    first_day_of_week: 'monday',
    // Told to take the height a month needs, as every card from before v8 is.
    card_height: 'auto',
    profiles: [
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
    ],
    ...(month && { month }),
    ...rest,
  });
  card.hass = hass();
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  await setWidth(card, width);
  return card;
}

const find = (card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(selector);
const count = (card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelectorAll(selector).length;

/** A day of the small weeks, by its date in November; more are drawn than are in view. */
const cellOf = (card: CardUnderTest, date: number) =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-day')].find(
    (cell) =>
      (cell as unknown as { calendarCardMonthCell: number }).calendarCardMonthCell ===
      new Date(2026, 10, date).getTime(),
  )!;

/** Taps a day of the small weeks, by its date in November. */
async function press(card: CardUnderTest, date: number): Promise<void> {
  const day = cellOf(card, date);
  const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
  const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
  day.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  day.dispatchEvent(new PointerEvent('pointerup', pointer));
  day.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  // A month that opens a day has its next draw wait for a frame (`Relay.held`).
  await vi.advanceTimersByTimeAsync(50);
  await settle(card);
}

/** What a card draws of its month: its mode, the weeks, and whether a list stands with them. */
const drawn = (card: CardUnderTest) =>
  `${card._month.drawnMode}: ${find(card, '.month-track') ? 'following' : count(card, '.month-week')} ${
    find(card, '.month-narrow') ? 'small' : 'titled'
  } weeks${find(card, '.month-day-list') ? ', a list' : ''}`;

describe('the mode a card draws', () => {
  it('is the one asked for from the wide line on, and the Day List below it', async () => {
    const drawnAt = async (month: Record<string, unknown> | undefined) => {
      const card = await mount(month, 900);
      const wide = drawn(card);
      await setWidth(card, 400);
      return [wide, drawn(card)];
    };
    expect(await drawnAt(undefined)).toEqual([
      'full_month: 6 titled weeks',
      'day_list: 6 small weeks, a list',
    ]);
    expect(await drawnAt({ mode: 'day_list' })).toEqual([
      'day_list: following small weeks, a list',
      'day_list: 6 small weeks, a list',
    ]);
    // A card set to Weeks keeps them over the list; four where nobody wrote a count.
    expect(await drawnAt({ mode: 'weeks' })).toEqual([
      'weeks: 4 titled weeks',
      'weeks: 4 small weeks, a list',
    ]);
  });

  it('says of each mode what it needs more of', async () => {
    const card = await mount(undefined, 900);
    const fits = () => ['full_month', 'weeks', 'day_list'].map((m) => card._month.modeFits(m));
    expect(fits()).toEqual([true, true, true]);
    await setWidth(card, 400);
    expect(fits()).toEqual(['width', 'width', true]);
  });

  it('is the Day List where a height it is given is too low for Full Month', async () => {
    const slot = { grid_options: { rows: 8 } };
    heights = small(500);
    const card = await mount(undefined, 900, slot, 'grid');
    const modes: string[] = [];
    // 420 px to come in, 404 to stay, under the area's own 1 px of padding.
    for (const area of [500, 404, 403, 419, 420]) {
      await setArea(card, area + 1);
      modes.push(`${area}: ${card._month.drawnMode}, ${card._month.modeFits('full_month')}`);
    }
    expect(modes).toEqual([
      '500: full_month, true',
      '404: full_month, true',
      '403: day_list, height',
      '419: day_list, height',
      '420: full_month, true',
    ]);

    // A first draw needs what a return does.
    heights = small(410);
    expect((await mount(undefined, 900, slot, 'grid'))._month.drawnMode).toBe('day_list');
    // Weeks draws on the width alone, and so does Full Month at a height of the card's own.
    expect((await mount({ mode: 'weeks' }, 900, slot, 'grid'))._month.drawnMode).toBe('weeks');
    expect((await mount(undefined, 900))._month.drawnMode).toBe('full_month');
  });
});

/** The window of a phone, where a month never goes on inside its card (`utils/media.ts` › `isPhone`). */
const onPhone = () => vi.stubGlobal('innerWidth', 390);
/** The same on its side, as wide as a small tablet. */
const onItsSide = () => {
  vi.stubGlobal('innerWidth', 844);
  vi.stubGlobal('outerWidth', 844);
  vi.stubGlobal('outerHeight', 390);
  vi.stubGlobal('screen', { width: 844, height: 390 });
};

describe('a card too low for the day’s list', () => {
  const slot = { grid_options: { rows: 5 } };
  beforeEach(onPhone);

  it('draws the weeks alone, says what a press does, and opens the day in the Day Panel', async () => {
    heights = small(250);
    const card = await mount(undefined, 400, slot, 'grid');
    expect(find(card, '.month-day-list')).toBeNull();
    expect(count(card, '.month-weeks > .month-week')).toBe(6);
    expect(text(find(card, '.month-hint'))).toBe('Tap a date to see its events');
    expect(find(card, '.month-container')!.getAttribute('aria-description')).toBe(
      'Tap a date to see its events',
    );
    // Four whole weeks in the 223 px under the names, and 16 px of the one before.
    expect(find(card, '.month-weeks')!.style.maxHeight).toBe('220px');

    await press(card, 20);
    expect(find(card, '.month-selected')!.getAttribute('aria-label')).toContain('November 20');
    expect(dialogs).toEqual([DAY_PANEL_TAG]);
  });

  /** Presses a key on a day of the small weeks, by its date in November. */
  const key = async (card: CardUnderTest, date: number, name: string) => {
    const day = card.shadowRoot!.querySelectorAll<HTMLElement>('.month-day')[date + 5];
    day.focus();
    day.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }));
    day.dispatchEvent(new KeyboardEvent('keyup', { key: name, bubbles: true, composed: true }));
    await settle(card);
  };
  const alone = async (rest: Record<string, unknown>) => {
    heights = small(250);
    return mount(undefined, 400, { ...slot, ...rest }, 'grid');
  };
  const selected = (card: CardUnderTest) =>
    find(card, '.month-selected')!.getAttribute('aria-label');

  it.each(['open-day', 'day-panel', 'add-event'])(
    'lists the day in the Day Panel by a tap and by the keys: %s',
    async (action) => {
      const card = await alone({ day_tap_action: { action } });
      expect(find(card, '.month-hint')).not.toBeNull();
      await press(card, 19);
      expect(selected(card)).toContain('November 19');
      await key(card, 20, 'Enter');
      await key(card, 21, ' ');
      expect(selected(card)).toContain('November 21');
      expect(dialogs).toEqual([DAY_PANEL_TAG, DAY_PANEL_TAG, DAY_PANEL_TAG]);
    },
  );

  it('does nothing by a tap where the author says so, nor promises to, and lists by the keys', async () => {
    const card = await alone({ day_tap_action: { action: 'none' } });
    expect(find(card, '.month-hint')).toBeNull();
    expect(find(card, '.month-container')!.hasAttribute('aria-description')).toBe(false);
    expect(count(card, '.month-weeks > .month-week')).toBe(6);
    await press(card, 19);
    expect(selected(card)).toContain('November 18');
    expect(dialogs).toEqual([]);
    await key(card, 20, 'Enter');
    await key(card, 21, ' ');
    expect(dialogs).toEqual([DAY_PANEL_TAG, DAY_PANEL_TAG]);
  });

  it('runs the author’s own tap instead, and says nothing of a list', async () => {
    const actions: unknown[] = [];
    const heard = (event: Event) => actions.push((event as CustomEvent).detail);
    document.addEventListener('hass-action', heard);
    try {
      const tap = { action: 'navigate', navigation_path: '/there' };
      const card = await alone({ tap_action: tap });
      expect(find(card, '.month-hint')).toBeNull();
      await press(card, 19);
      expect([actions.length, dialogs]).toEqual([1, []]);
    } finally {
      document.removeEventListener('hass-action', heard);
    }
  });

  it('keeps the week numbers’ gutter in the weeks that scroll', async () => {
    heights = small(250);
    const card = await mount(undefined, 400, { ...slot, show_week_numbers: 'iso' }, 'grid');
    const week = find(card, '.month-weeks > .month-week')!;
    const gutters = declarations(cardStyles.cssText).filter(
      ({ property, value }) =>
        property === 'grid-template-columns' && value.includes('--calendar-card-month-week-gutter'),
    );
    expect(gutters.some(({ selectors }) => selectors.some((each) => week.matches(each)))).toBe(
      true,
    );
  });

  it('lists the day again once there is room, and at a height of the card’s own always', async () => {
    heights = small(250);
    const card = await mount(undefined, 400, slot, 'grid');
    await setArea(card, 500);
    expect(find(card, '.month-day-list')).not.toBeNull();
    expect(find(card, '.month-weeks')).toBeNull();
    await press(card, 20);
    expect(dialogs).toEqual([]);

    heights = small(250);
    expect(find(await mount(undefined, 400), '.month-day-list')).not.toBeNull();
  });
});

describe('a card whose height alone changes', () => {
  it('leaves its month and comes back to it, and lists the day again', async () => {
    const at = async (width: number, areas: number[]) => {
      heights = small(areas[0]);
      const card = await mount(undefined, width, { grid_options: { rows: 8 } }, 'grid');
      const seen = [drawn(card)];
      for (const area of areas.slice(1)) {
        await setArea(card, area);
        seen.push(drawn(card));
      }
      return seen;
    };
    const month = 'full_month: 6 titled weeks';
    const list = 'day_list: 6 small weeks, a list';
    const alone = 'day_list: 6 small weeks';
    const beside = 'day_list: following small weeks, a list';
    expect(await at(900, [570, 404, 420, 421])).toEqual([month, beside, beside, month]);
    // Too low for the list beside them as well, which asks for 128 px in a height the card was given.
    expect(await at(900, [570, 120, 570])).toEqual([month, alone, month]);
    onPhone();
    expect(await at(400, [500, 250, 500])).toEqual([list, alone, list]);
  });

  it('brings the selected week into view whenever its box is a new one', async () => {
    onPhone();
    // The third week, 102 px down, in a box of 100.
    define('offsetTop', function () {
      const week = this.closest('.month-week');
      return week ? 51 * [...week.parentElement!.querySelectorAll('.month-week')].indexOf(week) : 0;
    });
    heights = [['.month-weeks', 100], ...small(250)];
    const card = await mount(undefined, 400, { grid_options: { rows: 5 } }, 'grid');
    await press(card, 27);
    const box = find(card, '.month-weeks')!;
    const top = box.scrollTop;
    expect(top).toBeGreaterThan(0);

    await setArea(card, 570);
    expect(find(card, '.month-weeks')).toBeNull();
    await setArea(card, 250, [['.month-weeks', 100]]);
    expect(find(card, '.month-weeks')).not.toBe(box);
    expect(find(card, '.month-weeks')!.scrollTop).toBe(top);
  });

  it('keeps the week a reader scrolled to, part of it and all, as the weeks are drawn another size', async () => {
    onPhone();
    let pitch = 51;
    define('offsetTop', function () {
      const week = this.closest('.month-week');
      return week
        ? pitch * [...week.parentElement!.querySelectorAll('.month-week')].indexOf(week)
        : 0;
    });
    const at = (weeks: number) =>
      [
        ['.month-weeks', 100],
        ['.month-week', weeks],
      ] as typeof heights;
    heights = [...at(51), ...small(250)];
    const card = await mount(undefined, 400, { grid_options: { rows: 5 } }, 'grid');
    const box = find(card, '.month-weeks')!;
    let top = 0;
    const writes: number[] = [];
    Object.defineProperty(box, 'scrollTop', {
      get: () => top,
      set: (to: number) => {
        writes.push(to);
        top = to;
      },
    });
    // A reader's scroll, which the browser makes: 37% into the second week.
    top = 51 + 0.37 * 51;
    box.dispatchEvent(new Event('scroll'));

    // Drawn again as it was, and at another height of the card that moves no week: nothing is written.
    await setArea(card, 250, at(51));
    await setArea(card, 260, at(51));
    expect(writes).toEqual([]);
    // Weeks of another pitch in a box of the same height: the same place of the same week.
    pitch = 60;
    await setArea(card, 260, at(60));
    expect(writes.map((to) => Math.round(to * 100) / 100)).toEqual([82.2]);
    expect(find(card, '.month-weeks')).toBe(box);
  });

  it('puts the weeks back once while a reader’s scroll carries on', async () => {
    onPhone();
    let pitch = 51;
    define('offsetTop', function () {
      const week = this.closest('.month-week');
      return week
        ? pitch * [...week.parentElement!.querySelectorAll('.month-week')].indexOf(week)
        : 0;
    });
    const at = (weeks: number) =>
      [
        ['.month-weeks', 100],
        ['.month-week', weeks],
      ] as typeof heights;
    heights = [...at(51), ...small(250)];
    const card = await mount(undefined, 400, { grid_options: { rows: 5 } }, 'grid');
    const box = find(card, '.month-weeks')!;
    let top = 0;
    const writes: number[] = [];
    Object.defineProperty(box, 'scrollTop', {
      get: () => top,
      set: (to: number) => {
        writes.push(to);
        top = to;
      },
    });
    box.dispatchEvent(new Event('wheel'));
    top = 51;
    box.dispatchEvent(new Event('scroll'));
    pitch = 60;
    await setArea(card, 250, at(60));
    top += 5;
    box.dispatchEvent(new Event('scroll'));
    pitch = 70;
    await setArea(card, 250, at(70));
    expect(writes).toEqual([60]);
    // Not twice: the place is where the weeks have it then, 65 px into the first of 70. At rest, it is
    // put back again.
    await vi.advanceTimersByTimeAsync(200);
    pitch = 80;
    await setArea(card, 250, at(80));
    expect(writes.map((to) => Math.round(to * 100) / 100)).toEqual([60, 74.29]);
  });

  it('puts the weeks back once in a trackpad’s gesture, whose wheels keep coming', async () => {
    onPhone();
    let pitch = 51;
    define('offsetTop', function () {
      const week = this.closest('.month-week');
      return week
        ? pitch * [...week.parentElement!.querySelectorAll('.month-week')].indexOf(week)
        : 0;
    });
    const at = (weeks: number) =>
      [
        ['.month-weeks', 100],
        ['.month-week', weeks],
      ] as typeof heights;
    heights = [...at(51), ...small(250)];
    const card = await mount(undefined, 400, { grid_options: { rows: 5 } }, 'grid');
    const box = find(card, '.month-weeks')!;
    let top = 0;
    const writes: number[] = [];
    Object.defineProperty(box, 'scrollTop', {
      get: () => top,
      set: (to: number) => {
        writes.push(to);
        top = to;
      },
    });
    box.dispatchEvent(new Event('wheel'));
    top = 51;
    box.dispatchEvent(new Event('scroll'));
    pitch = 60;
    await setArea(card, 250, at(60));
    for (let n = 0; n < 3; n++) {
      await vi.advanceTimersByTimeAsync(16);
      box.dispatchEvent(new Event('wheel'));
      top += 2;
      box.dispatchEvent(new Event('scroll'));
    }
    pitch = 70;
    await setArea(card, 250, at(70));
    expect(writes).toEqual([60]);
  });

  it('brings today’s week back by a press on home, though its month is in the card already', async () => {
    onPhone();
    heights = [['.month-weeks', 100], ...small(250)];
    const rest = { grid_options: { rows: 5 }, toolbar: { show: true } };
    const card = await mount(undefined, 400, rest, 'grid');
    const box = () => find(card, '.month-weeks')!;
    const home = box().scrollTop;
    box().scrollTop = home + 80;
    find(card, '.date-navigation')!.querySelectorAll('button')[1].click();
    await settle(card);
    expect(box().scrollTop).toBe(home);
  });

  it('reads what the Day List says of itself where the month falls back to it', async () => {
    const names = (card: CardUnderTest) => count(card, '.month-narrow .month-first-over');
    expect(names(await mount(undefined, 400))).toBe(2);
    expect(names(await mount({ day_list: { show_month: false } }, 400))).toBe(0);
    // Heard as the form changes, too, and not by the month it leaves.
    const card = await mount({ day_list: { show_month: false } }, 900);
    expect(text(find(card, '.month-container'))).toContain('Dec');
    await setWidth(card, 400);
    expect(text(find(card, '.month-container'))).not.toContain('Dec');
  });
});

describe('the Day List', () => {
  it('says that the filter emptied a day, with the way back', async () => {
    const card = await mount({ mode: 'day_list' }, 400, {
      profiles: [
        { id: 'anna', name: 'Anna', calendars: ['calendar.anna'], hidden_by_default: true },
        { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
      ],
      toolbar: { show: true, legend: 'menu' },
    });
    const list = find(card, '.month-day-list-rows')!;
    expect(text(list)).not.toContain('No events');
    const show = list.querySelector<HTMLElement>('.calendars-hidden-show')!;
    expect(text(show)).toBe('Show all');

    show.click();
    await settle(card);
    expect(find(card, '.calendars-hidden-show')).toBeNull();

    // The 19th holds nothing for the filter to take.
    await press(card, 19);
    expect(text(find(card, '.month-day-list-rows'))).toBe('No events');
  });

  describe('names a 1st', () => {
    /** Two 1sts as a narrow month draws them, ten pixels a character, and what they come to. */
    const firsts = async (...names: string[]) => {
      vi.resetModules();
      const { fitNarrowFirsts } = await import('../src/utils/month-line-fit');
      const month = document.createElement('div');
      month.className = 'month-narrow';
      month.innerHTML = names
        .map(
          (name) =>
            `<div class="month-day"><span class="day month-first"><span class="month-first-over" data-month="${name}"></span>${name} 1</span></div>`,
        )
        .join('');
      document.body.replaceChildren(month);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        font: '',
        measureText: (drawn: string) => ({ width: 10 * Array.from(drawn).length }),
      } as unknown as CanvasRenderingContext2D);
      return (day: number) => {
        define('offsetWidth', function () {
          return this.className === 'month-day' ? day : 0;
        });
        fitNarrowFirsts(document.body);
        return [...month.querySelectorAll<HTMLElement>('.month-first')].map((first) =>
          first.hasAttribute('data-stacked')
            ? `over: ${first.querySelector<HTMLElement>('.month-first-over')!.dataset.drawn}`
            : 'beside',
        );
      };
    };

    it('beside its number where both have room, and over it where one has not', async () => {
      const at = await firsts('Nov', 'Dec');
      expect(at(52)).toEqual(['beside', 'beside']);
      expect(at(51)).toEqual(['over: Nov', 'over: Dec']);
      expect(at(60)).toEqual(['beside', 'beside']);
      expect(at(0)).toEqual(['beside', 'beside']);
      expect((await firsts('Marras', 'Joulu'))(75)).toEqual(['over: Marras', 'over: Joulu']);
    });

    it('with what fits of it, and without a month where hardly a letter does', async () => {
      const at = await firsts('Marras', 'Joulu');
      expect(at(52)).toEqual(['over: Marra', 'over: Joulu']);
      expect(at(37)).toEqual(['over: Mar', 'over: Jou']);
      expect(at(22)).toEqual(['over: Ma', 'over: Jo']);
      expect(at(21)).toEqual(['over: ', 'over: ']);
    });

    it('once, and touches nothing while its text, font and day stay', async () => {
      const at = await firsts('Marras', 'Joulu');
      at(37);
      const watcher = new MutationObserver(() => {});
      watcher.observe(document.body, { attributes: true, childList: true, subtree: true });
      for (let render = 0; render < 12; render++) at(37);
      expect(watcher.takeRecords()).toEqual([]);
      at(60);
      expect(watcher.takeRecords().length).toBeGreaterThan(0);
      watcher.disconnect();
    });
  });
});

describe('the heading of Weeks', () => {
  it('names the month of its first row’s last day', async () => {
    const heading = async (start_date: string) => {
      const card = await mount({ mode: 'weeks' }, 900, { start_date, toolbar: { show: true } });
      return text(find(card, '.toolbar-month'));
    };
    // Monday, November 30 to Sunday, December 6 holds December's 1st; the week before doesn't.
    expect(await heading('2026-11-30')).toContain('December');
    expect(await heading('2026-11-23')).toContain('November');
  });
});

describe('the Day List beside the weeks', () => {
  /** A day's place in the list, counted from October 26, the first of November's weeks. */
  const placeOf = (day: HTMLElement) =>
    Math.round((Date.parse(day.dataset.day!) - Date.parse('2026-10-26')) / 86_400_000);
  /** How tall each day of the list is, by its place; what `offsetTop` adds up. */
  let dayPx: (index: number) => number = () => 100;

  beforeEach(() => {
    dayPx = () => 100;
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        if (!this.matches('.month-days-day')) return 0;
        const box = this.closest<HTMLElement>('.month-days')!;
        const days = [...box.querySelectorAll<HTMLElement>('.month-days-day')];
        return days
          .slice(0, days.indexOf(this))
          .reduce(
            (top, day) => top + dayPx(placeOf(day)),
            parseFloat(box.style.getPropertyValue('--calendar-card-month-days-lead')) || 0,
          );
      },
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetTop');
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollHeight');
  });

  /** The boxes of a card beside whose weeks the list has this much height. */
  const beside = (area: number): typeof heights => [
    ...small(area),
    ['.month-tall > .month-weeks', area - 27],
    ['.month-days', area],
    ['.month-days-day', 100],
    ['.month-day-list-heading', 40],
    ['[data-length]', area + 140],
  ];
  const DAY_LIST = { mode: 'day_list' };
  /** The list beside the weeks, and not the one that runs on under them. */
  const BESIDE = '.month-beside:not(.month-under)';
  const NAVIGATION = { toolbar: { show: true } };
  const slot = { grid_options: { rows: 8 } };
  const active = (card: CardUnderTest) => card.shadowRoot!.activeElement as HTMLElement;
  const focused = (card: CardUnderTest) =>
    /November \d+|December \d+/.exec(active(card)?.getAttribute('aria-label') ?? '')?.[0];
  /** A key on what has focus; whether the browser still acts on it. */
  const key = (card: CardUnderTest, name: string, shiftKey = false) =>
    active(card).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        shiftKey,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  /** Where the list is scrolled to, counted from a day: October 26, or another. */
  const place = (card: CardUnderTest, from = '2026-10-26') =>
    list(card).scrollTop - find(card, `.month-days-day[data-day="${from}"]`)!.offsetTop;
  /** The day at the list's top, by the place it was scrolled to. */
  const listed = (card: CardUnderTest) =>
    [...list(card).querySelectorAll<HTMLElement>('[data-day]')]
      .reverse()
      .find((day) => day.offsetTop <= list(card).scrollTop)!.dataset.day;
  const list = (card: CardUnderTest) => find(card, '.month-days')!;
  const selected = (card: CardUnderTest) =>
    [...card.shadowRoot!.querySelectorAll('.month-day.month-selected')].map(
      (day) =>
        /(?:October|November|December|January) \d+/.exec(day.getAttribute('aria-label')!)![0],
    );
  /** A reader's scroll, counted from a day, which the card hears as one of its own is not. */
  const scroll = (card: CardUnderTest, top: number, from = '2026-10-26') => {
    list(card).scrollTop = find(card, `.month-days-day[data-day="${from}"]`)!.offsetTop + top;
    list(card).dispatchEvent(new Event('scroll'));
  };

  it('marks the one day whose name stays over its own rows, for the ground under it', async () => {
    const card = await mount({ ...DAY_LIST, ...slot }, 900);
    await setArea(card, 400, beside(400));
    const pinned = () =>
      [...list(card).querySelectorAll<HTMLElement>('[data-day][data-pinned]')].map(
        (day) => day.dataset.day,
      );
    // Brought to a day, whose name stands in its own place, over nothing.
    expect(pinned()).toEqual([]);
    scroll(card, 830);
    expect(pinned()).toEqual(['2026-11-03']);
    // To its end, though the next day is the one read by then.
    scroll(card, 890);
    expect(pinned()).toEqual(['2026-11-03']);
    scroll(card, 900);
    expect(pinned()).toEqual([]);
    scroll(card, 901);
    expect(pinned()).toEqual(['2026-11-04']);
  });

  it('stands there from the one wide line on, and comes back past its band', async () => {
    const card = await mount(DAY_LIST, 900);
    const forms: string[] = [];
    for (const width of [594, 593, 621, 622]) {
      await setWidth(card, width);
      forms.push(`${width}: ${find(card, BESIDE) ? 'beside' : 'under'}`);
    }
    expect(forms).toEqual(['594: beside', '593: under', '621: under', '622: beside']);
    // Below Month's own line, which its author raised, Full Month keeps its list under the weeks.
    const raised = await mount({ min_day_width: 120 }, 700);
    expect(raised._month.drawnMode).toBe('day_list');
    expect([find(raised, BESIDE), find(raised, '.month-under') !== null]).toEqual([null, true]);
  });

  it('needs 320 px of height to come in and 304 to stay, less where the card was given it', async () => {
    const at = async (card: CardUnderTest, areas: number[]) => {
      const forms: string[] = [];
      for (const area of areas) {
        // Under the area's own 1 px of padding.
        await setArea(card, area + 1, beside(area + 1));
        forms.push(`${area}: ${find(card, BESIDE) ? 'beside' : 'under'}`);
      }
      return forms;
    };
    heights = beside(400);
    // Of a height the card was given, less will do.
    const given = await mount(DAY_LIST, 900, slot, 'grid');
    expect(await at(given, [128, 127, 143, 144])).toEqual([
      '128: beside',
      '127: under',
      '143: under',
      '144: beside',
    ]);
    given.remove();
    // Of one the card has by itself it takes a page's worth.
    heights = beside(400);
    expect(await at(await mount(DAY_LIST, 900), [304, 303, 319, 320])).toEqual([
      '304: beside',
      '303: under',
      '319: under',
      '320: beside',
    ]);
    // A Full Month in a slot too low for it takes the same form.
    heights = beside(400);
    const low = await mount(undefined, 900, slot, 'grid');
    expect([low._month.drawnMode, Boolean(find(low, BESIDE))]).toEqual(['day_list', true]);
  });

  it.each([['on'], [true], ['always'], [null]])(
    'goes by its height all the same where `scroll` says %s, on the card or for Month',
    async (value) => {
      const drawn = async (month: object, rest: object, hold = {}, layout?: string) => {
        const card = await mount({ ...DAY_LIST, ...month }, 900, { ...rest, ...hold }, layout);
        await setArea(card, 201, beside(201));
        const form = [BESIDE, '.month-days'].map((part) => find(card, part) !== null);
        card.remove();
        return form;
      };
      for (const [hold, layout, form] of [
        [{}, undefined, [false, false]],
        [slot, 'grid', [true, true]],
      ] as const) {
        heights = beside(201);
        expect(await drawn({}, {}, hold, layout)).toEqual(form);
        expect(await drawn({ scroll: value }, {}, hold, layout)).toEqual(form);
        expect(await drawn({}, { scroll: value }, hold, layout)).toEqual(form);
      }
    },
  );

  it('is never taller than the screen, on a dashboard that gives the card no height', async () => {
    const written = vi.spyOn(CardSize, 'cardSizeStyle');
    const height = async (width: number, rest = {}) => {
      await mount(DAY_LIST, width, rest);
      return written.mock.results[written.mock.results.length - 1].value.height;
    };
    expect(await height(900)).toBe('min(632px, 100svh - var(--calendar-card-screen-chrome, 72px))');
    expect(await height(900, { card_height: '500px' })).toBe('500px');
    // Below the line it is the month's own height again.
    expect(await height(400)).toBe('632px');
  });

  it('goes under the weeks on a phone on its side, a day at a time, but at full size', async () => {
    onItsSide();
    heights = beside(600);
    const forms = async (rest: object, preview = false) => {
      const card = await mount(DAY_LIST, 820, { card_height: '650px', ...rest });
      if (preview) card.setPreviewFullSize(true);
      await setArea(card, 600, beside(600));
      const form = [BESIDE, '.month-under', '.month-days'].map((part) => find(card, part) !== null);
      const days = count(card, '.month-day-list');
      card.remove();
      return [...form, days];
    };
    expect(await forms({})).toEqual([false, false, false, 1]);
    // As the editor's preview draws full size, which has no overlay to tell it.
    expect((await forms({}, true)).slice(0, 3)).toEqual([true, false, true]);
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
    vi.stubGlobal('localStorage', memoryStorage());
    expect((await forms({})).slice(0, 3)).toEqual([true, false, true]);
  });

  it('stands beside them on a folding phone unfolded, which names its outer screen, and not on that', async () => {
    const window_ = (width: number, height: number) => {
      for (const name of ['innerWidth', 'outerWidth']) vi.stubGlobal(name, width);
      for (const name of ['innerHeight', 'outerHeight']) vi.stubGlobal(name, height);
      vi.stubGlobal('screen', { width: 466, height: 678 });
      window.dispatchEvent(new Event('resize'));
    };
    window_(951, 669);
    heights = beside(500);
    const card = await mount(DAY_LIST, 746);
    await setArea(card, 500, beside(500));
    expect(find(card, BESIDE)).not.toBeNull();
    // Folded, and unfolded again.
    window_(466, 678);
    await setWidth(card, 450);
    expect([find(card, BESIDE), find(card, '.month-days')]).toEqual([null, null]);
    window_(951, 669);
    await setWidth(card, 746);
    expect(find(card, BESIDE)).not.toBeNull();
  });

  it('hears the window cross a phone’s width while the card keeps its own, for as long as it is there', async () => {
    const window_ = (width: number) => {
      vi.stubGlobal('innerWidth', width);
      window.dispatchEvent(new Event('resize'));
    };
    window_(601);
    heights = small(600);
    const card = await mount(DAY_LIST, 490, { card_height: '650px' });
    const runs = async (width: number) => {
      window_(width);
      await settle(card);
      return find(card, '.month-days') !== null;
    };
    expect([await runs(602), await runs(599), await runs(601)]).toEqual([true, false, true]);
    // Off the page nothing is heard; put back on what is a phone by then, it draws as one.
    const updates = vi.spyOn(card, 'requestUpdate');
    const parent = card.parentElement!;
    card.remove();
    updates.mockClear();
    window_(599);
    expect(updates).not.toHaveBeenCalled();
    parent.append(card);
    await settle(card);
    await setWidth(card, 490);
    expect(find(card, '.month-days')).toBeNull();
    // Told to stop there, it goes by no phone.
    const removed = vi.spyOn(window, 'removeEventListener');
    card.setConfig({ ...card.given.config, scroll: 'off' });
    await settle(card);
    expect(removed.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);
  });

  it('leaves 16 px more of the screen on a Sections dashboard, which starts lower', async () => {
    const kept = (card: CardUnderTest) =>
      card.style.getPropertyValue('--calendar-card-screen-chrome');
    const card = await mount(DAY_LIST, 900, { grid_options: { rows: 'auto' } }, 'grid');
    expect(kept(card)).toBe('88px');
    expect(kept(await mount(DAY_LIST, 900))).toBe('');
    card.layout = undefined;
    await card.updateComplete;
    expect(kept(card)).toBe('');
    // In a stack there, which tells its cards nothing: the wrapper around the stack knows.
    const wrapper = Object.assign(document.createElement('div'), { layout: 'grid' });
    const stack = document.createElement('div');
    stack.attachShadow({ mode: 'open' }).append(document.createElement('div'));
    wrapper.append(stack);
    document.body.append(wrapper);
    stack.shadowRoot!.firstElementChild!.append(card);
    expect(kept(card)).toBe('88px');
    // Its height is its own there all the same, no slot's.
    expect(card.layout).toBeUndefined();
    document.body.append(card);
    expect(kept(card)).toBe('');
  });

  it('lists the month and those on either side of it, each day under its name, today at the top', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    expect(days.map((day) => day.dataset.day)).toHaveLength(92);
    expect([days[0].dataset.day, days[91].dataset.day]).toEqual(['2026-10-01', '2026-12-31']);
    const today = days[48];
    expect(text(today.querySelector('.month-day-list-name'))).toBe('Wednesday, November 18, 2026');
    expect(text(today.querySelector('.month-day-list-rows'))).toContain('Swim');
    expect(text(days[49].querySelector('.month-day-list-rows'))).toBe('No events');
    expect(place(card, '2026-11-18')).toBe(0);
    expect(selected(card)).toEqual(['November 18']);
  });

  it('marks the day being read, which a press on a day replaces at once', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    const updates = vi.spyOn(card, 'requestUpdate');
    scroll(card, 2510);
    expect(selected(card)).toEqual(['November 20']);
    const cell = cellOf(card, 20);
    expect([cell.getAttribute('aria-selected'), cell.getAttribute('tabindex')]).toEqual([
      'true',
      '0',
    ]);
    expect(count(card, '.month-day[tabindex="0"]')).toBe(1);
    expect(updates).not.toHaveBeenCalled();

    // What was marked on the cells is what the card then draws, and the reader's place stays.
    await vi.advanceTimersByTimeAsync(300);
    await settle(card);
    expect(selected(card)).toEqual(['November 20']);
    expect(place(card)).toBe(2510);

    await press(card, 5);
    expect(selected(card)).toEqual(['November 5']);
    expect(place(card)).toBe(1000);
  });

  it('goes to the day being read by a press on it, and opens it with the next', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    scroll(card, 2550);
    expect(selected(card)).toEqual(['November 20']);
    await press(card, 20);
    expect([place(card), find(card, '.day-way-back')]).toEqual([2500, null]);
    await vi.advanceTimersByTimeAsync(600);
    await press(card, 20);
    expect(find(card, '.day-way-back')).not.toBeNull();
  });

  it('opens the day it stands on with one press', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    await press(card, 18);
    expect(find(card, '.day-way-back')).not.toBeNull();
  });

  it('opens another month’s gray day with a second press', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    await press(card, 34);
    expect([selected(card), find(card, '.day-way-back')]).toEqual([['December 4'], null]);
    // Its month is the card's page by now.
    await vi.advanceTimersByTimeAsync(600);
    await settle(card);
    await press(card, 34);
    expect(find(card, '.day-way-back')).not.toBeNull();
    expect(text(find(card, '.toolbar-month'))).toContain('December 4');
  });

  it('keeps the reader’s place as the days above it change', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    scroll(card, 2530);
    const top = list(card).scrollTop;
    dayPx = (index) => (index === 3 ? 180 : 100);
    card.requestUpdate();
    await settle(card);
    // The days moved under the reader: nothing was scrolled, which would end a finger's momentum.
    expect([list(card).scrollTop, place(card, '2026-11-20')]).toEqual([top, 30]);
    expect(selected(card)).toEqual(['November 20']);
  });

  it('holds one day at a time where scrolling through them is off', async () => {
    heights = beside(400);
    const card = await mount({ ...DAY_LIST, scroll: 'off' }, 900);
    expect(find(card, '.month-days')).toBeNull();
    expect(count(card, '.month-beside .month-day-list')).toBe(1);
    await press(card, 20);
    expect(text(find(card, '.month-day-list-name'))).toBe('Friday, November 20, 2026');
    expect(text(find(card, '.month-day-list-rows.scrolls'))).toContain('Piano');
  });

  it('takes the keyboard to the day read, and back to its cell', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { event_tap_action: { action: 'more-info' } });
    // Tab in the weeks goes to the button that passes the list, and from there into it.
    find(card, '.month-skip')!.focus();
    key(card, 'Tab');
    expect(active(card).closest<HTMLElement>('[data-day]')!.dataset.day).toBe('2026-11-18');
    active(card).closest('[data-day]')!.querySelector<HTMLElement>('.month-days-back')!.click();
    expect(active(card).getAttribute('aria-label')).toContain('November 18');

    // Escape from another day goes back to the one selected; from that one it is the card's.
    key(card, 'ArrowRight');
    await settle(card);
    expect(active(card).getAttribute('aria-label')).toContain('November 19');
    key(card, 'Escape');
    expect(active(card).getAttribute('aria-label')).toContain('November 18');
    expect(key(card, 'Escape')).toBe(true);
  });

  it('reads a day from the moment its name has pushed the one before halfway out', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    // November 20 begins at 2500, and a name is 40 px tall.
    scroll(card, 2479);
    expect(selected(card)).toEqual(['November 19']);
    scroll(card, 2480);
    expect(selected(card)).toEqual(['November 20']);
  });

  it('reads no layout while it scrolls, and is watched as one', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    const from = list(card).scrollTop;
    const read = vi.fn();
    for (const name of ['offsetTop', 'offsetHeight', 'clientHeight', 'scrollHeight']) {
      const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name);
      define(name, function () {
        read(name);
        return was?.get?.call(this) ?? 0;
      });
    }
    const box = list(card);
    for (let top = from; top <= from + 600; top += 100) {
      box.scrollTop = top;
      box.dispatchEvent(new Event('scroll'));
    }
    expect(selected(card)).toEqual(['November 24']);
    expect(read).not.toHaveBeenCalled();
    const watched = RecordingResizeObserver.instances.flatMap(({ targets }) => [...targets]);
    expect(watched.some((target) => target.matches('.month-days-run'))).toBe(true);
    expect(watched.filter((target) => target.closest('.month-days-day'))).toEqual([]);
  });

  it('stands there only where all six weeks do, which never scroll', async () => {
    // Six weeks need 270 px under the 26 px of their names.
    define('scrollHeight', function () {
      return this.matches('.month-week') ? 45 : 0;
    });
    heights = beside(200);
    const card = await mount(DAY_LIST, 900, slot, 'grid');
    const forms: string[] = [];
    for (const area of [200, 312, 313, 297, 296]) {
      await setArea(card, area, beside(area));
      const under = find(card, '.month-under') ? 'under' : 'one day';
      forms.push(`${area}: ${find(card, BESIDE) ? 'beside' : under}`);
    }
    // Under them the list has the week being read over it, which leaves it room.
    expect(forms).toEqual(['200: under', '312: under', '313: beside', '297: beside', '296: under']);
    const rules = declarations(cardStyles.cssText).filter(({ selectors }) =>
      selectors.includes('.month-tall > .month-weeks'),
    );
    expect(rules.find(({ property }) => property === 'overflow')?.value).toBe('hidden');
  });

  it('forgets how much its weeks lacked once their width or font is another', async () => {
    // Weeks that need 500 px in a large font, or at 700 px, and 200 px otherwise.
    let size = '16px';
    let width = 900;
    define('scrollHeight', function () {
      return this.matches('.month-week') ? (size === '44px' || width === 700 ? 84 : 33) : 0;
    });
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.matches('.day')
        ? ({ fontSize: size, lineHeight: 'normal', fontFamily: 'Roboto' } as CSSStyleDeclaration)
        : computed(element, pseudo),
    );
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, slot, 'grid');
    const form = async (change: () => void) => {
      change();
      await setWidth(card, width);
      await setArea(card, 400, beside(400));
      return find(card, BESIDE) !== null;
    };
    expect(await form(() => {})).toBe(true);
    expect(await form(() => (size = '44px'))).toBe(false);
    expect(await form(() => (size = '16px'))).toBe(true);
    expect(await form(() => (width = 700))).toBe(false);
    expect(await form(() => (width = 720))).toBe(true);
  });

  describe('under CSS from outside that has each form read itself', () => {
    /** Mounts a card and says what it settled on, stopping one that would draw for ever. */
    const settled = async (month: Record<string, unknown> | undefined) => {
      const { prototype } = customElements.get('calendar-card-pro-dev')!;
      const updated = Reflect.get(prototype, 'updated') as (changed: unknown) => void;
      let draws = 0;
      const drawn = vi.spyOn(prototype as { updated: typeof updated }, 'updated');
      drawn.mockImplementation(function (this: unknown, changed) {
        draws += 1;
        if (draws <= 40) updated.call(this, changed);
      });
      const card = await mount(month, 900, slot, 'grid');
      // Another update for its own reasons finds nothing to change either.
      const before = draws;
      card.requestUpdate();
      await settle(card);
      return { card, draws, again: draws - before };
    };
    const FORMS = [
      ['the list beside the weeks', DAY_LIST, '.month-tall'],
      ['Full Month', undefined, '.month-container:not(.month-narrow)'],
    ] as const;

    it.each(FORMS)('settles where the card no longer fills: %s', async (_, month, form) => {
      // As `display: block` on the card leaves it: the events area is as tall as what it holds.
      const area = function (this: HTMLElement) {
        if (!this.matches('.content-container')) return heightOf(this);
        return this.querySelector(form) ? 1 : 450;
      };
      heights = beside(450);
      define('offsetHeight', area);
      define('clientHeight', area);
      const { card, draws, again } = await settled(month);
      // Beside the weeks, under them, and one day under them, each tried once.
      expect(draws).toBeLessThan(16);
      expect(again).toBe(1);
      expect(find(card, form)).toBeNull();
      expect(find(card, '.month-narrow')).not.toBeNull();
    });

    it('settles where the dates of one form alone have another font', async () => {
      define('scrollHeight', function () {
        return this.matches('.month-week') ? 84 : 0;
      });
      const computed = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
        element.matches('.day')
          ? ({
              fontSize: element.closest('.month-tall') ? '22px' : '16px',
              lineHeight: 'normal',
              fontFamily: 'Roboto',
            } as CSSStyleDeclaration)
          : computed(element, pseudo),
      );
      heights = beside(400);
      const { card, draws, again } = await settled(DAY_LIST);
      expect(draws).toBeLessThan(12);
      expect(again).toBe(1);
      expect(find(card, BESIDE)).toBeNull();
    });
  });

  it('comes back at the width it had once a low height is over', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, slot, 'grid');
    await setWidth(card, 610);
    await setArea(card, 120, beside(120));
    expect(find(card, BESIDE)).toBeNull();
    await setArea(card, 160, beside(160));
    expect(find(card, BESIDE)).not.toBeNull();
  });

  it('takes the Day List’s own lines where a low Full Month draws it', async () => {
    heights = beside(400);
    const low = await mount({ scroll: 'off' }, 900, slot, 'grid');
    expect(low._month.drawnMode).toBe('day_list');
    expect(count(low, '.month-beside')).toBe(1);
    expect(find(low, '.month-days')).toBeNull();
    // And the sidebar opens by itself later, as three columns need it.
    const from = (card: CardUnderTest) =>
      (card as unknown as { _monthOpensSidebarFrom: number })._monthOpensSidebarFrom;
    expect(from(low)).toBe(1200);
    await setArea(low, 500, beside(500));
    expect([low._month.drawnMode, from(low)]).toEqual(['full_month', 1000]);
  });

  it('keeps the reader in the day whose events go', async () => {
    heights = beside(400);
    dayPx = (index) => (index === 25 ? 300 : 100);
    const card = await mount(DAY_LIST, 900);
    scroll(card, 2690);
    expect(selected(card)).toEqual(['November 20']);
    const shrink = async (to: number) => {
      dayPx = (index) => (index === 25 ? to : 100);
      card.requestUpdate();
      await settle(card);
      return [place(card), ...selected(card)];
    };
    // 190 px into it is still in a day of 250, past one of 200, and past one of a name alone.
    expect(await shrink(250)).toEqual([2690, 'November 20']);
    expect(await shrink(200)).toEqual([2620, 'November 20']);
    expect(await shrink(60)).toEqual([2500, 'November 20']);
  });

  it('is where the reader left it once a day opened in its place is closed', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { day_tap_action: { action: 'open-day' } });
    const opened = card as unknown as {
      _day: { openDay(day: Date): void; leaveDay(): void };
    };
    scroll(card, 2530);
    const was = list(card);
    // The month parts and closes around the day, which its next draw waits a frame for.
    const frame = () => vi.advanceTimersByTimeAsync(50);
    opened._day.openDay(new Date('2026-11-20T12:00:00Z'));
    await frame();
    await settle(card);
    expect(find(card, '.month-days')).toBeNull();
    // The list taken away is scrolled to its top by the browser.
    was.scrollTop = 0;
    was.dispatchEvent(new Event('scroll'));
    opened._day.leaveDay();
    await frame();
    await settle(card);
    expect(list(card)).not.toBe(was);
    // Only the days in sight at first, and the rest once the month is in, with the reader where they were.
    const drawn = () => list(card).querySelectorAll('.month-days-day').length;
    const near = drawn();
    await vi.advanceTimersByTimeAsync(4000);
    await settle(card);
    expect(drawn()).toBeGreaterThan(near);
    expect([place(card), ...selected(card)]).toEqual([2530, 'November 20']);
  });

  it('selects, lists and focuses one day as Page Down and Page Up turn the month', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, NAVIGATION);
    cellOf(card, 25).focus();
    expect(focused(card)).toBe('November 25');
    const turned = async (name: string) => {
      expect(key(card, name)).toBe(false);
      await vi.advanceTimersByTimeAsync(500);
      await settle(card);
      return [focused(card), ...selected(card), listed(card)];
    };
    expect(await turned('PageDown')).toEqual(['December 1', 'December 1', '2026-12-01']);
    expect(await turned('PageUp')).toEqual(['November 18', 'November 18', '2026-11-18']);
  });

  it('leads Shift+Tab back to the weeks from where Tab came in, and nowhere else', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { event_tap_action: { action: 'more-info' } });
    // Tab in the weeks goes to the button that passes the list, and from there into it.
    const skip = find(card, '.month-skip')!;
    skip.focus();
    key(card, 'Tab');
    const first = active(card);
    // From what stands by the day's name to the name, and from the name out.
    first.closest('[data-day]')!.querySelector<HTMLElement>('.month-days-back')!.focus();
    expect(key(card, 'Tab', true)).toBe(false);
    expect(active(card)).toBe(first);
    expect(key(card, 'Tab', true)).toBe(false);
    expect(active(card)).toBe(skip);
  });

  it('hands focus on where its form goes', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, NAVIGATION);
    // On a day the reader has scrolled away from: the day read is what the next form lists.
    find(card, '[data-day="2026-11-18"] .month-days-back')!.focus();
    scroll(card, 2570);
    expect(selected(card)).toEqual(['November 20']);
    await setWidth(card, 500);
    expect(find(card, BESIDE)).toBeNull();
    expect([focused(card), ...selected(card)]).toEqual(['November 20', 'November 20']);
  });

  it('heads each day by its name, and leaves one pressed or read to its cell', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, {
      day_tap_action: { action: 'open-day' },
      toolbar: { show: true },
    });
    expect(list(card).getAttribute('aria-label')).toBe('Days');
    const headings = [...list(card).querySelectorAll('[role="heading"][aria-level="3"]')];
    expect(headings).toHaveLength(92);
    expect(headings[25].getAttribute('aria-label')).toBe('Monday, October 26, 2026');
    expect(headings[0].querySelector('[role="button"]')).not.toBeNull();

    const said = () => find(card, '.month-days-status[role="status"]')!.textContent;
    await press(card, 20);
    expect(said()).toBe('');
    scroll(card, 1000);
    await vi.advanceTimersByTimeAsync(300);
    await settle(card);
    expect(said()).toBe('');
  });

  it('says the day somebody turned to, once its page is there', async () => {
    EventUtils.clearPageStore();
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    const said = () => find(card, '.month-days-status')!.textContent;
    const dates = () => find(card, '.toolbar-range-text')!.textContent!.trim();
    const turn = async (to: number) => {
      find(card, `.date-navigation-segment:nth-of-type(${to})`)!.click();
      await vi.advanceTimersByTimeAsync(300);
      await settle(card);
    };
    const home = dates();
    await press(card, 20);
    let arrive = () => {};
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    const host = card as unknown as { hass: { callApi: (...args: unknown[]) => unknown } };
    const { callApi } = host.hass;
    host.hass.callApi = async (...args) => arrived.then(() => callApi(...args));
    await turn(3);
    expect([dates() === home, said()]).toEqual([false, '']);
    arrive();
    await vi.advanceTimersByTimeAsync(300);
    await settle(card);
    expect(said()).toMatch(/^Tuesday, December 1, 2026/);
    await turn(2);
    expect([dates(), said()]).toEqual([home, expect.stringMatching(/^Wednesday, November 18/)]);
    // Read on in the same weeks, Home says the day it goes back to.
    scroll(card, 10, '2026-11-20');
    await vi.advanceTimersByTimeAsync(300);
    await settle(card);
    expect(said()).toBe('');
    await turn(2);
    expect([dates(), said()]).toEqual([home, expect.stringMatching(/^Wednesday, November 18/)]);
  });

  it('dims another month’s selected day as an unselected one, its tile over it whole', async () => {
    heights = beside(400);
    // Nothing undoes the dim for a selected day, beside a list or not: the tile is drawn whole on
    // its own, outside what is dimmed (backlog item 1077).
    const restored = (card: CardUnderTest) => {
      const date = find(card, '.month-day.other-month.month-selected > .month-date')!;
      expect(date.querySelector('.day-tile')).not.toBeNull();
      return declarations(cardStyles.cssText).some(
        ({ property, value, selectors }) =>
          (property === 'opacity' || property === '--calendar-card-date-dim') &&
          value === '1' &&
          selectors.some((each) => each.startsWith('.') && date.matches(each)),
      );
    };
    const card = await mount({ ...DAY_LIST, scroll: 'off' }, 900);
    await press(card, -5);
    expect(restored(card)).toBe(false);
    await setWidth(card, 500);
    expect(restored(card)).toBe(false);
  });
});
