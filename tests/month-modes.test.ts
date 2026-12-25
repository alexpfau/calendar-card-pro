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
import { fitNarrowFirsts } from '../src/utils/month-line-fit';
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
  readonly _month: {
    readonly drawnMode: string;
    modeFits(mode: string): true | string;
  };
}

class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];
  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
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
const originals = ['offsetHeight', 'offsetWidth', 'clientHeight'].map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
  RecordingResizeObserver.instances = [];
  heights = [];
  dialogs = [];
  document.addEventListener('show-dialog', record);
  const define = (name: string, get: (this: HTMLElement) => number) =>
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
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

async function setWidth(card: CardUnderTest, width: number): Promise<void> {
  for (const observer of RecordingResizeObserver.instances) {
    observer.callback([{ contentRect: { width } }]);
  }
  await settle(card);
}

/** The card again, its events area this tall. */
async function setArea(card: CardUnderTest, area: number): Promise<void> {
  heights = small(area);
  card.requestUpdate();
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

/** Presses a day of the small weeks, by its date in November; October 26 is their first. */
async function press(card: CardUnderTest, date: number): Promise<void> {
  const day = card.shadowRoot!.querySelectorAll('.month-day')[date + 5];
  day.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  await settle(card);
}

/** What a card draws of its month: its mode, the weeks, and whether a list stands with them. */
const drawn = (card: CardUnderTest) =>
  `${card._month.drawnMode}: ${count(card, '.month-week')} ${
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
      'day_list: 6 small weeks, a list',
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

describe('a card too low for the day’s list', () => {
  const slot = { grid_options: { rows: 5 } };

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

  it('stacks a 1st’s month over its number only where its day is narrower than both', () => {
    const month = document.createElement('div');
    month.className = 'month-narrow';
    month.innerHTML = '<div class="month-day"><span class="day month-first"></span></div>';
    document.body.append(month);
    const first = month.querySelector('.month-first')!;
    const stacked = (day: number, both: number) => {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        configurable: true,
        get(this: HTMLElement) {
          return this.className === 'month-day' ? day : both;
        },
      });
      fitNarrowFirsts(document.body);
      return first.hasAttribute('data-stacked');
    };
    expect([stacked(48, 46), stacked(48, 47), stacked(60, 47), stacked(0, 0)]).toEqual([
      false,
      true,
      false,
      false,
    ]);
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
  /** How tall each day of the list is, by its place; what `offsetTop` adds up. */
  let dayPx: (index: number) => number = () => 100;

  beforeEach(() => {
    dayPx = () => 100;
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        const at = this.matches('.month-days-day')
          ? [...this.parentElement!.children].indexOf(this)
          : 0;
        return Array.from({ length: at }, (_day, index) => dayPx(index)).reduce((a, b) => a + b, 0);
      },
    });
  });
  afterEach(() => Reflect.deleteProperty(HTMLElement.prototype, 'offsetTop'));

  /** The boxes of a card beside whose weeks the list has this much height. */
  const beside = (area: number): typeof heights => [
    ...small(area),
    ['.month-days', area],
    ['[data-length]', area + 140],
  ];
  const DAY_LIST = { mode: 'day_list' };
  const slot = { grid_options: { rows: 8 } };
  const list = (card: CardUnderTest) => find(card, '.month-days')!;
  const selected = (card: CardUnderTest) =>
    [...card.shadowRoot!.querySelectorAll('.month-day.month-selected')].map(
      (day) => /November \d+|October \d+|December \d+/.exec(day.getAttribute('aria-label')!)![0],
    );
  /** A reader's scroll, which the card hears as one of its own is not. */
  const scroll = (card: CardUnderTest, top: number) => {
    list(card).scrollTop = top;
    list(card).dispatchEvent(new Event('scroll'));
  };

  it('stands there from the one wide line on, and comes back past its band', async () => {
    const card = await mount(DAY_LIST, 900);
    const forms: string[] = [];
    for (const width of [594, 593, 621, 622]) {
      await setWidth(card, width);
      forms.push(`${width}: ${find(card, '.month-beside') ? 'beside' : 'under'}`);
    }
    expect(forms).toEqual(['594: beside', '593: under', '621: under', '622: beside']);
    // Below Month's own line, which its author raised, Full Month keeps its list under the weeks.
    const raised = await mount({ min_day_width: 120 }, 700);
    expect(raised._month.drawnMode).toBe('day_list');
    expect(find(raised, '.month-beside')).toBeNull();
  });

  it('needs 320 px of height to come in and 304 to stay, less where it is asked to scroll', async () => {
    const at = async (card: CardUnderTest, areas: number[]) => {
      const forms: string[] = [];
      for (const area of areas) {
        // Under the area's own 1 px of padding.
        heights = beside(area + 1);
        card.requestUpdate();
        await settle(card);
        forms.push(`${area}: ${find(card, '.month-beside') ? 'beside' : 'under'}`);
      }
      return forms;
    };
    heights = beside(400);
    expect(await at(await mount(DAY_LIST, 900, slot, 'grid'), [304, 303, 319, 320])).toEqual([
      '304: beside',
      '303: under',
      '319: under',
      '320: beside',
    ]);
    const on = await mount({ ...DAY_LIST, scroll: 'on' }, 900, slot, 'grid');
    expect(await at(on, [303, 127])).toEqual(['303: beside', '127: under']);
    // A Full Month in a slot too low for it takes the same form.
    heights = beside(400);
    const low = await mount(undefined, 900, slot, 'grid');
    expect([low._month.drawnMode, Boolean(find(low, '.month-beside'))]).toEqual(['day_list', true]);
  });

  it('is never taller than the screen, on a dashboard that gives the card no height', async () => {
    const written = vi.spyOn(CardSize, 'cardSizeStyle');
    const height = async (width: number, rest = {}) => {
      await mount(DAY_LIST, width, rest);
      return written.mock.results[written.mock.results.length - 1].value.height;
    };
    expect(await height(900)).toBe('min(632px, 100svh - 72px)');
    expect(await height(900, { card_height: '500px' })).toBe('500px');
    // Below the line it is the month's own height again.
    expect(await height(400)).toBe('632px');
  });

  it('lists every day of the weeks under its name, today at the top', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    expect(days.map((day) => day.dataset.day)).toHaveLength(42);
    expect([days[0].dataset.day, days[41].dataset.day]).toEqual(['2026-10-26', '2026-12-06']);
    expect(text(days[23].querySelector('.month-day-list-name'))).toBe(
      'Wednesday, November 18, 2026',
    );
    expect(text(days[23].querySelector('.month-day-list-rows'))).toContain('Swim');
    expect(text(days[24].querySelector('.month-day-list-rows'))).toBe('No events');
    expect(list(card).scrollTop).toBe(2300);
    expect(selected(card)).toEqual(['November 18']);
  });

  it('marks the day being read, which a press on a day replaces at once', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    const updates = vi.spyOn(card, 'requestUpdate');
    scroll(card, 2510);
    expect(selected(card)).toEqual(['November 20']);
    const cell = card.shadowRoot!.querySelectorAll('.month-day')[25];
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
    expect(list(card).scrollTop).toBe(2510);

    await press(card, 5);
    expect(selected(card)).toEqual(['November 5']);
    expect(list(card).scrollTop).toBe(1000);
  });

  it('keeps the reader’s place as the days above it change', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900);
    scroll(card, 2530);
    dayPx = (index) => (index === 3 ? 180 : 100);
    card.requestUpdate();
    await settle(card);
    expect(list(card).scrollTop).toBe(2610);
    expect(selected(card)).toEqual(['November 20']);
  });

  it('goes on past its last day on the page that holds the next', async () => {
    heights = beside(400);
    const card = await mount(DAY_LIST, 900, { toolbar: { show: true } });
    const next = find(card, '.month-days-next')!;
    expect(text(next)).toBe('Next: Monday, December 7›');
    next.click();
    await vi.advanceTimersByTimeAsync(500);
    await settle(card);
    expect(find(card, '.month-container')!.getAttribute('aria-label')).toBe('December 2026');
    expect(selected(card)).toEqual(['December 7']);
    // The weeks of December begin on November 30.
    expect(list(card).scrollTop).toBe(700);

    // A card that turns no pages has no page to go on with.
    const still = await mount(DAY_LIST, 900, { toolbar: { show: true, navigation: false } });
    expect(find(still, '.month-days-next')).toBeNull();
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
    const active = () => card.shadowRoot!.activeElement as HTMLElement;
    const key = (name: string) =>
      active().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: name,
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      );
    find(card, '.month-day[tabindex="0"]')!.focus();
    key('Tab');
    expect(active().closest<HTMLElement>('[data-day]')!.dataset.day).toBe('2026-11-18');
    active().closest('[data-day]')!.querySelector<HTMLElement>('.month-days-back')!.click();
    expect(active().getAttribute('aria-label')).toContain('November 18');

    // Escape from another day goes back to the one selected; from that one it is the card's.
    key('ArrowRight');
    await settle(card);
    expect(active().getAttribute('aria-label')).toContain('November 19');
    key('Escape');
    expect(active().getAttribute('aria-label')).toContain('November 18');
    expect(key('Escape')).toBe(true);
  });
});
