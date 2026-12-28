/**
 * An all-day event counts as over from its calendar's `allday_expires_at` on its last day where past
 * events are shown too (backlog item 1035): dimmed in every layout as yesterday's are, and in Grid's
 * all-day band folded into "+N more" where that saves a row, for good. Hiding it is
 * `allday-expiry.test.ts`'s, and the card's clock in other zones `allday-over.zone.test.ts`'s.
 *
 * Most cases draw a real card and let the clock run past the time with no `hass` traffic, so what
 * they see is what the card's own timer brought. Every name is invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { answerNullForFocusElsewhere } from './helpers/active-element';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { SearchSession } from '../src/interaction/search-session';
import { loadPageAnew } from '../src/rendering/idle-return-controller';
import * as Presentation from '../src/rendering/presentation';
import { SEARCH_PANEL_TAG } from '../src/rendering/search-panel';
import * as EventUtils from '../src/utils/events';
import * as MonthDay from '../src/utils/month-day';
import { noteDialog } from '../src/utils/open-dialogs';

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

const BINS = 'calendar.bins';
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

/** Wednesday, June 17, 2026, 09:00, an hour before the bins are over. */
const NOW = new Date('2026-06-17T09:00:00Z');

type Events = Readonly<Record<string, ReadonlyArray<Types.CalendarEventData>>>;

const allDay = (summary: string, from: number, days = 1): Types.CalendarEventData => ({
  uid: summary,
  summary,
  start: { date: `2026-06-${from}` },
  end: { date: `2026-06-${from + days}` },
});

const timed = (summary: string, start: string, end: string): Types.CalendarEventData => ({
  uid: summary,
  summary,
  start: { dateTime: `2026-06-${start}:00Z` },
  end: { dateTime: `2026-06-${end}:00Z` },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;

const TEN = { entity: BINS, allday_expires_at: '10:00' };

const hassFor = (events: Events): Types.Hass =>
  ({
    states: Object.fromEntries(
      Object.keys(events).map((id) => [id, { entity_id: id, state: 'off', attributes: {} }]),
    ),
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    callApi: vi.fn(
      async (_method: string, path: string) =>
        Object.entries(events).find(([id]) => path.includes(id))?.[1] ?? [],
    ),
    callService: vi.fn(),
  }) as unknown as Types.Hass;

async function mount(config: Record<string, unknown>, events: Events): Promise<Card> {
  EventUtils.clearPageStore();
  localStorage.clear();
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    ...(config.profiles ? {} : { entities: [TEN, ANNA] }),
    start_date: '2026-06-16',
    days_to_show: 3,
    show_past_events: true,
    refresh_interval: 120,
    ...config,
  });
  card.hass = hassFor(events);
  document.body.append(card);
  await card.updateEvents(true);
  await card.updateComplete;
  return card;
}

const passMinutes = async (card: Card, minutes: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(minutes * 60_000);
  await card.updateComplete;
};

/** Moves the clock on to an hour of a day, and lets the card notice. */
const goTo = async (card: Card, day: number, time: string): Promise<void> => {
  vi.setSystemTime(new Date(`2026-06-${day}T${time}:00Z`));
  card.requestUpdate();
  await passMinutes(card, 0);
};

const all = (card: Card, selector: string): HTMLElement[] => [
  ...(card.shadowRoot as ShadowRoot).querySelectorAll<HTMLElement>(selector),
];

/** Those of the titles drawn as past. */
const dimmed = (card: Card, titles: readonly string[]): string[] =>
  titles.filter((title) =>
    all(card, '.past-event').some((each) => each.textContent?.includes(title)),
  );

const titleOf = (banner: HTMLElement): string =>
  banner.querySelector('.grid-banner-title')!.textContent!.trim();

/** The band as it is drawn: each banner after its row, from the first, then each "+N more". */
const band = (card: Card): string[] => [
  ...all(card, '.grid-banner')
    .map((each) => `${each.style.gridRow} ${titleOf(each)}`)
    .sort(),
  ...all(card, '.grid-more').map((each) => each.textContent!.replace(/\s+/g, ' ').trim()),
];

const GRID = { view: 'grid', time_grid: { allday_band_max_rows: 3 } };

const bins = (...titles: string[]) => titles.map((title) => allDay(title, 17));

/** Four bins, and two events still on that a band of three rows has no room for. */
const FULL: Events = {
  [BINS]: bins('Glass', 'Metal', 'Paper', 'Plastic'),
  [ANNA]: bins('School trip', 'Visitors'),
};

answerNullForFocusElsewhere();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('dimmed at its time', () => {
  const V8 = { config_version: 8, view: 'agenda', entities: undefined };
  const LAYOUTS: Array<[string, Record<string, unknown>]> = [
    ['List', { view: 'list' }],
    ['Column List', { ...V8, agenda: { mode: 'column_list' } }],
    ['Summary', { ...V8, agenda: { mode: 'summary' } }],
    ['Day Cards', { view: 'column' }],
    ['Grid', { view: 'grid' }],
    ['Grid without its now line', { view: 'grid', time_grid: { show_now_line: false } }],
    ['Month', { view: 'month' }],
  ];
  const EVENTS: Events = {
    [BINS]: [allDay('Compost', 16), allDay('Glass', 17), allDay('Paper', 18)],
    [ANNA]: [allDay('Visitors', 17)],
  };
  const TITLES = ['Compost', 'Glass', 'Paper', 'Visitors'];
  const holding = (view: Record<string, unknown>, own: unknown) =>
    view.config_version
      ? { ...view, profiles: [{ calendars: [own, ANNA] }] }
      : { ...view, entities: [own, ANNA] };

  it.each(LAYOUTS)(
    '%s dims it as yesterday’s, with no update from outside',
    async (_name, view) => {
      const card = await mount(holding(view, TEN), EVENTS);
      expect(dimmed(card, TITLES)).toEqual(['Compost']);

      await passMinutes(card, 59);
      expect(dimmed(card, TITLES)).toEqual(['Compost']);

      await passMinutes(card, 2);
      expect(dimmed(card, TITLES)).toEqual(['Compost', 'Glass']);
      // It stays where it is, and stays dimmed.
      await goTo(card, 17, '23:50');
      expect(dimmed(card, TITLES)).toEqual(['Compost', 'Glass']);
    },
  );

  it.each(LAYOUTS)('%s dims nothing without a set time', async (_name, view) => {
    const card = await mount(holding(view, BINS), EVENTS);
    await goTo(card, 17, '23:50');
    expect(dimmed(card, TITLES)).toEqual(['Compost']);
  });

  it('wakes no card whose calendars set no time', async () => {
    const card = await mount({ view: 'month', entities: [BINS, ANNA] }, EVENTS);
    expect(card._nowBoundaryTimerId).toBeNull();
  });
});

describe('an event over several days', () => {
  const WORKS: Events = { [BINS]: [allDay('Street works', 16, 3)], [ANNA]: [] };

  it.each(['grid', 'month'])('is over on its last day alone in %s', async (view) => {
    const card = await mount({ view }, WORKS);
    await goTo(card, 17, '23:50');
    expect(dimmed(card, ['Street works'])).toEqual([]);

    await goTo(card, 18, '09:59');
    expect(dimmed(card, ['Street works'])).toEqual([]);
    await passMinutes(card, 2);
    expect(dimmed(card, ['Street works'])).toEqual(['Street works']);
  });

  it('is over on its last day alone in the lists of its days', () => {
    const config = buildConfig({ entities: [TEN] as never, show_past_events: true });
    const month = ViewConfig.resolveEffectiveConfig(config, 'month');
    const event = {
      ...WORKS[BINS][0],
      _entityId: BINS,
      _matchedConfig: config.entities[0] as Types.EntityConfig,
    };
    const days = MonthDay.monthDayLists([event], month, new Date(2026, 5, 16), 3, 'en').flat();
    const pastAt = (now: string) => {
      vi.setSystemTime(new Date(now));
      return days.map((day) => Presentation.isEventPast(day, month));
    };
    // A day that has gone is drawn past, as it was; today's is not, at any hour, before the last.
    expect(pastAt('2026-06-17T11:00:00Z')).toEqual([true, false, false]);
    expect(pastAt('2026-06-18T09:00:00Z')).toEqual([true, true, false]);
    expect(pastAt('2026-06-18T11:00:00Z')).toEqual([true, true, true]);
  });

  it('is over a day at a time where List draws each day as an event of its own', async () => {
    const card = await mount({ view: 'list', split_multiday_events: true }, WORKS);
    expect(all(card, '.past-event')).toHaveLength(1);
    await passMinutes(card, 61);
    expect(all(card, '.past-event')).toHaveLength(2);
  });

  it('leaves the days of a timed event alone', async () => {
    const card = await mount(
      { view: 'list', split_multiday_events: true },
      { [BINS]: [timed('Conference', '16T09:00', '18T17:00')], [ANNA]: [] },
    );
    await goTo(card, 17, '23:50');
    expect(all(card, '.past-event')).toHaveLength(1);
  });
});

describe('an event two calendars hold', () => {
  const NOON = { entity: ANNA, allday_expires_at: '12:00' };
  const TWICE = [TEN, { ...TEN, allday_expires_at: '12:00' }];

  it.each([
    ['at the later of two times', [TEN, NOON], '10:01', false],
    ['at the later of two times', [TEN, NOON], '12:01', true],
    ['at the later one, listed first', [NOON, TEN], '10:01', false],
    ['never that day where one sets no time', [TEN, ANNA], '23:50', false],
    ['at the later time of a calendar listed twice', TWICE, '10:01', false],
    ['at the later time of a calendar listed twice', TWICE, '12:01', true],
  ])('is over %s: %j at %s', async (_name, entities, time, over) => {
    const card = await mount(
      { view: 'grid', filter_duplicates: true, entities },
      { [BINS]: bins('Glass'), [ANNA]: bins('Glass') },
    );
    expect(all(card, '.grid-banner')).toHaveLength(1);
    await goTo(card, 17, time);
    expect(dimmed(card, ['Glass'])).toEqual(over ? ['Glass'] : []);
  });
});

describe('a calendar listed twice, once for some of the week', () => {
  // Saturday, June 20. The event runs from Friday to Saturday.
  const BRIDGE = { [BINS]: [allDay('Bridge', 19, 2)] };
  const entitiesFor = (days_of_week: 'weekdays' | 'weekends') => [
    TEN,
    { entity: BINS, allday_expires_at: '12:00', days_of_week },
  ];
  const at = (time: string) => vi.setSystemTime(new Date(`2026-06-20T${time}:00Z`));

  describe.each([
    ['weekends', '11:59', '12:01'],
    // Its copy holds on the Friday alone.
    ['weekdays', '09:59', '10:01'],
  ] as const)('for %s', (days_of_week, before, after) => {
    it.each([
      ['grid', '2026-06-19', 3],
      ['grid', '2026-06-20', 3],
      ['grid', '2026-06-19', 1],
      ['month', '2026-06-01', 30],
      ['list', '2026-06-19', 3],
    ])('is over on its last day’s word in %s from %s', async (view, start_date, days) => {
      const config = {
        view,
        start_date,
        days_to_show: days,
        filter_duplicates: true,
        entities: entitiesFor(days_of_week),
      };
      at(before);
      expect(dimmed(await mount(config, BRIDGE), ['Bridge'])).toEqual([]);
      at(after);
      expect(dimmed(await mount(config, BRIDGE), ['Bridge'])).toEqual(['Bridge']);
    });
  });

  it('leaves a card that hides past events a copy at a time, as before', async () => {
    const drawn = (time: string) => {
      at(time);
      const config = ViewConfig.resolveEffectiveConfig(
        buildConfig({
          view: 'grid',
          start_date: '2026-06-19',
          days_to_show: 2,
          time_grid: { show_past_events: false },
          filter_duplicates: true,
          entities: entitiesFor('weekends'),
        }),
        'grid',
      );
      const events = EventUtils.processEvents(
        BRIDGE[BINS].map((event) => ({ ...event, _entityId: BINS })),
        config,
      );
      return EventUtils.groupEventsByDay(events, config, true, 'en', 'grid').map(
        ({ events: day }) =>
          day.filter(({ _isEmptyDay }) => !_isEmptyDay).map(({ summary }) => summary),
      );
    };
    expect(drawn('09:59')).toEqual([['Bridge'], ['Bridge']]);
    expect(drawn('10:01')).toEqual([[], ['Bridge']]);
    expect(drawn('12:01')).toEqual([[], []]);
  });

  it.each([
    ['grid', { time_grid: { show_past_events: false } }],
    ['month', { month: { show_past_events: false } }],
    ['list', {}],
  ])('draws the copy that is left as on, where %s hides past events', async (view, more) => {
    at('10:30');
    const config = {
      view,
      start_date: view === 'month' ? '2026-06-01' : '2026-06-19',
      days_to_show: view === 'month' ? 30 : 2,
      show_past_events: false,
      filter_duplicates: true,
      entities: entitiesFor('weekdays'),
      ...more,
    };
    const card = await mount(config, BRIDGE);
    expect(card.shadowRoot.textContent).toContain('Bridge');
    expect(dimmed(card, ['Bridge'])).toEqual([]);
  });
});

describe('Grid’s all-day band', () => {
  /** How many rows the band has. */
  const height = (card: Card) =>
    Number(/repeat\((\d+)/.exec(all(card, '.grid-allday-band')[0].style.gridTemplateRows)![1]);
  const rowOfMore = (card: Card) => all(card, '.grid-more').map((each) => each.style.gridRow);

  it('folds several that are over into one line, though nothing else wants their rows', async () => {
    const card = await mount(GRID, { ...FULL, [ANNA]: [] });
    expect([band(card), height(card)]).toEqual([['1 Glass', '2 Metal', '+2 more'], 3]);
    await passMinutes(card, 61);
    expect([band(card), height(card), rowOfMore(card)]).toEqual([['+4 more'], 1, ['1']]);
  });

  it('has the card be no button around the count that then stands there', async () => {
    const none = { action: 'none' };
    const card = await mount(
      {
        ...GRID,
        tap_action: { action: 'more-info' },
        event_tap_action: none,
        day_tap_action: none,
      },
      { [BINS]: bins('Glass', 'Metal'), [ANNA]: [] },
    );
    const role = () => all(card, 'ha-card')[0].getAttribute('role');
    expect(role()).toBe('button');
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['+2 more']);
    expect(role()).not.toBe('button');
  });

  it('puts what is still on before them', async () => {
    const card = await mount(GRID, FULL);
    expect(band(card)).toEqual(['1 Glass', '2 Metal', '+4 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 School trip', '2 Visitors', '+4 more']);
  });

  it('folds two where all had a row, since that saves one', async () => {
    const card = await mount(GRID, { [BINS]: bins('Glass', 'Metal'), [ANNA]: bins('Visitors') });
    expect(band(card)).toEqual(['1 Glass', '2 Metal', '3 Visitors']);
    await passMinutes(card, 61);
    expect([band(card), height(card)]).toEqual([['1 Visitors', '+2 more'], 2]);
  });

  it.each([
    ['alone', []],
    ['beside one still on', ['Visitors']],
    ['on a day whose rows are just enough', ['School trip', 'Visitors']],
  ])('keeps a single one in its row, %s', async (_name, others) => {
    const card = await mount(GRID, { [BINS]: bins('Glass'), [ANNA]: bins(...others) });
    const before = band(card);
    expect(before[0]).toBe('1 Glass');
    await passMinutes(card, 61);
    expect(band(card)).toEqual(before);
    expect(dimmed(card, ['Glass'])).toEqual(['Glass']);
  });

  it('folds a single one that would keep one still on out', async () => {
    const card = await mount(GRID, {
      [BINS]: bins('Glass'),
      [ANNA]: bins('Course', 'School trip', 'Visitors'),
    });
    expect(band(card)).toEqual(['1 Glass', '2 Course', '+2 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 Course', '2 School trip', '+2 more']);
  });

  it('changes nothing without a set time', async () => {
    const card = await mount({ ...GRID, entities: [BINS, ANNA] }, FULL);
    const before = band(card);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(before);
    await goTo(card, 18, '10:30');
    expect(band(card)).toEqual(before);
  });

  it('keeps them folded after midnight, and wherever their day is drawn again', async () => {
    const events = { ...FULL, [ANNA]: [] };
    const card = await mount(GRID, events);
    await passMinutes(card, 61);
    await goTo(card, 17, '23:59');
    await passMinutes(card, 3);
    expect(band(card)).toEqual(['+4 more']);
    // As on a page turned back to it, or a card loaded later in the week.
    expect(band(await mount(GRID, events))).toEqual(['+4 more']);
  });

  it('folds on a day that has gone only those with a set time', async () => {
    const yesterday = (...titles: string[]) => titles.map((title) => allDay(title, 16));
    const card = await mount(GRID, {
      [BINS]: yesterday('Glass', 'Metal'),
      [ANNA]: yesterday('Course', 'Fair'),
    });
    expect(band(card)).toEqual(['1 Course', '2 Fair', '+2 more']);
  });

  it('is as tall as its fullest day', async () => {
    const tomorrow = ['Cans', 'Food', 'Wood'].map((title) => allDay(title, 18));
    const card = await mount(GRID, { [BINS]: [...FULL[BINS], ...tomorrow], [ANNA]: [] });
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 Cans', '2 Food', '3 Wood', '+4 more']);
    expect([height(card), rowOfMore(card)]).toEqual([3, ['1']]);
    await goTo(card, 18, '10:01');
    expect([band(card), height(card)]).toEqual([['+4 more', '+3 more'], 1]);
  });

  it.each([
    ['among several days', { start_date: '2026-06-15' }],
    ['on one day alone', { start_date: '2026-06-17', days_to_show: 1 }],
  ])('keeps an event over several days in its row on its last day, %s', async (_name, days) => {
    const card = await mount(
      { ...GRID, ...days },
      {
        [BINS]: [allDay('Alley works', 15, 3), ...bins('Glass', 'Metal')],
        [ANNA]: bins('School trip', 'Visitors'),
      },
    );
    expect(band(card)).toEqual(['1 Alley works', '2 Glass', '+3 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 Alley works', '2 School trip', '+3 more']);
    expect(dimmed(card, ['Alley works'])).toEqual(['Alley works']);
  });

  it('leaves the row an event over several days needs, and counts under it', async () => {
    const card = await mount(GRID, {
      [BINS]: bins('Glass', 'Metal'),
      [ANNA]: [allDay('Course', 16, 3), allDay('Fair', 17, 2), allDay('Visit', 17, 2)],
    });
    await passMinutes(card, 61);
    // The day is full, so its last row counts: the two that are over, and one there is no row for.
    expect(band(card).slice(0, 2)).toEqual(['1 Course', '2 Fair']);
    expect(band(card)[2]).toBe('+3 more');
    expect(rowOfMore(card)[0]).toBe('3');
  });

  describe('under an event the day before has pushed down a row', () => {
    const from15 = { ...GRID, start_date: '2026-06-15' };
    const CAMP_AND_TRIP = {
      [BINS]: bins('Glass', 'Paper'),
      [ANNA]: [allDay('Camp', 15, 2), allDay('Trip', 16, 2)],
    };

    it('counts under it, not in the row left free over it', async () => {
      const card = await mount(from15, CAMP_AND_TRIP);
      await passMinutes(card, 61);
      expect(band(card)).toEqual(['1 Camp', '2 Trip', '+2 more']);
      expect(rowOfMore(card)).toEqual(['3']);
    });

    it('takes the free row where there is none under it, and keeps the event', async () => {
      const card = await mount(
        { ...from15, time_grid: { allday_band_max_rows: 2 } },
        CAMP_AND_TRIP,
      );
      await passMinutes(card, 61);
      expect(band(card)).toEqual(['1 Camp', '2 Trip', '+2 more']);
      expect(rowOfMore(card)).toEqual(['1']);
    });
  });

  describe('of one day in lanes', () => {
    /** Each lane's banners, one across several in each of them. */
    const lanes = (card: Card) =>
      [1, 2].map((lane) =>
        all(card, '.grid-banner')
          .filter((each) => {
            const [, from, span] = /^(\d+) \/ span (\d+)$/.exec(each.style.gridColumn)!;
            return lane >= Number(from) && lane < Number(from) + Number(span);
          })
          .map((each) => `${each.style.gridRow} ${titleOf(each)}`)
          .sort(),
      );
    /** Each lane's "+N more", by its column: its row and its count. */
    const counts = (card: Card) =>
      all(card, '.grid-more').map(
        (each) =>
          `${each.style.gridColumn}/${each.style.gridRow} ${each.textContent!.match(/\d+/)![0]}`,
      );
    const inLanes = (rows: number, profiles: unknown[]) => ({
      config_version: 8,
      view: 'time_grid',
      start_date: '2026-06-17',
      lanes: true,
      time_grid: { mode: 'day', allday_band_max_rows: rows },
      profiles,
    });
    const BEN_TOO = { entity: BEN, allday_expires_at: '10:00' };

    it('has each fold its own alone', async () => {
      const card = await mount(
        inLanes(3, [
          { id: 'anna', name: 'Anna', calendars: [TEN, ANNA] },
          { id: 'ben', name: 'Ben', calendars: [BEN_TOO] },
        ]),
        { [BINS]: bins('Glass', 'Metal'), [ANNA]: bins('Visitors'), [BEN]: bins('Tins') },
      );
      expect(lanes(card)).toEqual([['1 Glass', '2 Metal', '3 Visitors'], ['1 Tins']]);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual([['1 Visitors'], ['1 Tins']]);
      expect(counts(card)).toEqual(['1/2 2']);
    });

    const EVERYONES = [
      { id: 'anna', name: 'Anna', calendars: [ANNA] },
      { id: 'ben', name: 'Ben', calendars: [BEN_TOO] },
      { id: 'home', name: 'Home', avatar: 'none', lane: false, calendars: [TEN] },
    ];

    it('folds those across them all, counted in each', async () => {
      const card = await mount(inLanes(3, EVERYONES), {
        [BINS]: bins('Glass', 'Metal'),
        [ANNA]: bins('Visitors'),
        [BEN]: [],
      });
      expect(lanes(card)[1]).toEqual(['1 Glass', '2 Metal']);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual([['1 Visitors'], []]);
      expect(counts(card)).toEqual(['1/2 2', '2/1 2']);
    });

    it('keeps one across them all that is the only one in a lane', async () => {
      const card = await mount(inLanes(3, EVERYONES), {
        [BINS]: bins('Glass'),
        [ANNA]: bins('Visitors'),
        [BEN]: bins('Tins'),
      });
      const before = lanes(card);
      expect(before).toEqual([
        ['1 Glass', '2 Visitors'],
        ['1 Glass', '2 Tins'],
      ]);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual(before);
      expect(dimmed(card, ['Glass', 'Tins'])).toEqual(['Glass', 'Tins']);
    });

    it('folds one across them all that would keep one still on out of a lane', async () => {
      const card = await mount(inLanes(3, EVERYONES), {
        [BINS]: bins('Glass'),
        [ANNA]: bins('Course', 'School trip', 'Visitors'),
        [BEN]: [],
      });
      expect(lanes(card)).toEqual([['1 Glass', '2 Course'], ['1 Glass']]);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual([['1 Course', '2 School trip'], []]);
      expect(counts(card)).toEqual(['1/3 2', '2/1 1']);
    });
  });

  describe('while somebody is at the card', () => {
    const at = { bubbles: true, composed: true, cancelable: true };
    const mouse = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
    const lined = (show_now_line: boolean) => ({
      ...GRID,
      time_grid: { allday_band_max_rows: 3, show_now_line },
    });
    const BEFORE = ['1 Glass', '2 Metal', '+4 more'];
    const AFTER = ['1 School trip', '2 Visitors', '+4 more'];

    beforeEach(() => {
      loadPageAnew();
      // happy-dom's own never end, and a card on the move is somebody's.
      vi.spyOn(Element.prototype, 'animate').mockReturnValue({
        playState: 'finished',
        finished: Promise.resolve(),
        cancel: () => {},
      } as unknown as Animation);
    });

    it.each([true, false])('waits as long as a press holds, now line %s', async (line) => {
      const card = await mount(lined(line), FULL);
      await passMinutes(card, 59);
      const banner = all(card, '.grid-banner')[1];
      banner.dispatchEvent(new PointerEvent('pointerdown', mouse));
      await passMinutes(card, 5);
      expect(band(card)).toEqual(BEFORE);
      // Only the dimming comes at once.
      expect(dimmed(card, ['Glass', 'Metal'])).toEqual(['Glass', 'Metal']);

      banner.dispatchEvent(new PointerEvent('pointercancel', mouse));
      await vi.advanceTimersByTimeAsync(59_000);
      expect(band(card)).toEqual(BEFORE);
      await passMinutes(card, 2);
      expect(band(card)).toEqual(AFTER);
    });

    it('waits until nobody has touched it for a minute', async () => {
      const card = await mount(lined(false), FULL);
      await passMinutes(card, 59);
      for (const each of ['wheel', 'touchmove', 'pointermove']) {
        await vi.advanceTimersByTimeAsync(50_000);
        all(card, '.grid-container')[0].dispatchEvent(new Event(each, at));
        await vi.advanceTimersByTimeAsync(0);
        await card.updateComplete;
        expect(band(card)).toEqual(BEFORE);
      }
      await passMinutes(card, 1.1);
      expect(band(card)).toEqual(AFTER);
    });

    it.each([true, false])('waits under a window it opened, now line %s', async (line) => {
      const card = await mount(lined(line), FULL);
      const element = document.createElement('div');
      document.body.append(element);
      const forget = noteDialog({
        element,
        opener: card,
        isOpen: () => true,
        close: () => true,
        holdsInput: () => false,
      });
      await passMinutes(card, 65);
      expect(band(card)).toEqual(BEFORE);
      forget();
      await passMinutes(card, 1.1);
      expect(band(card)).toEqual(AFTER);
    });

    it('waits while the keyboard is on something of it', async () => {
      const card = await mount(lined(true), FULL);
      const banner = all(card, '.grid-banner')[1];
      banner.focus();
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
        return selector === ':focus-visible' ? this === banner : matches.call(this, selector);
      });
      banner.dispatchEvent(new KeyboardEvent('keydown', { ...at, key: 'Tab' }));
      await passMinutes(card, 62);
      expect(band(card)).toEqual(BEFORE);
      banner.blur();
      await passMinutes(card, 1.1);
      expect(band(card)).toEqual(AFTER);
    });

    it('folds at once on a Grid that comes back after the time, whoever pressed for it', async () => {
      const card = await mount(lined(true), FULL);
      const show = async (view: Record<string, unknown>) => {
        card.setConfig({
          start_date: '2026-06-16',
          days_to_show: 3,
          entities: [TEN, ANNA],
          ...view,
        });
        await card.updateEvents(true);
        await passMinutes(card, 0);
      };
      await show({ view: 'month' });
      await passMinutes(card, 61);
      all(card, 'ha-card')[0].dispatchEvent(new PointerEvent('pointerdown', mouse));
      await show(lined(true));
      expect(band(card)).toEqual(AFTER);
    });

    it('hears of somebody only where a calendar sets a time', async () => {
      expect((await mount(GRID, FULL))._idleReturn._listens).toBe(true);
      const without = await mount({ ...GRID, entities: [BINS, ANNA] }, FULL);
      expect(without._idleReturn._listens).toBe(false);
    });
  });
});

it('is counted among those that have ended behind a wide month’s "+N more"', async () => {
  const many = bins('Glass', 'Metal', 'Paper', 'Plastic', 'Textiles', 'Wood', 'Cardboard', 'Food');
  const card = await mount({ view: 'month' }, { [BINS]: many, [ANNA]: [] });
  const said = () => all(card, '.month-more')[0].getAttribute('aria-label')!;
  expect(said()).not.toMatch(/ended/);
  await passMinutes(card, 61);
  expect(said()).toMatch(/ended/);
});

it('is found in search among what is past', async () => {
  const card = await mount({ view: 'grid' }, { [BINS]: bins('Glass'), [ANNA]: bins('Glass jars') });
  const session = new SearchSession(() => card._searchHost(), {
    picked: () => undefined,
    gone: () => undefined,
  });
  const found = () =>
    session
      .find('Glass')
      .groups.flatMap(({ past, hits }) => hits.map(({ row }) => [row.title, past]));
  expect(found()).toEqual([
    ['Glass', false],
    ['Glass jars', false],
  ]);
  await passMinutes(card, 61);
  expect(found()).toEqual([
    ['Glass jars', false],
    ['Glass', true],
  ]);
});

it('moves in a search left open, with nothing asked for and the result picked kept', async () => {
  const card = await mount({ view: 'grid' }, { [BINS]: bins('Glass'), [ANNA]: bins('Glass jars') });
  const session = new SearchSession(() => card._searchHost(), {
    picked: () => undefined,
    gone: () => undefined,
  });
  const panel = document.createElement(SEARCH_PANEL_TAG) as Card;
  panel.hass = card.hass;
  panel.showDialog({
    source: session,
    anchor: { left: 900, top: 100, right: 930, bottom: 130, width: 30, height: 30 },
    hang: 'left',
    dark: false,
    language: 'en',
    pastOpacity: 0.6,
  });
  document.body.append(panel);
  await panel.updateComplete;
  const field = panel.shadowRoot.querySelector('input') as HTMLInputElement;
  field.value = 'Glass';
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await panel.updateComplete;
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  await panel.updateComplete;
  const found = () =>
    [...panel.shadowRoot.querySelectorAll('[role="option"]')].map((option: Element) => [
      option.textContent!.includes('Glass jars') ? 'Glass jars' : 'Glass',
      option.closest('.past') !== null,
      option.getAttribute('aria-selected') === 'true',
    ]);
  // A list with room for one result, 40 px tall, the page's scroll left alone.
  const list = panel.shadowRoot.querySelector('.results') as HTMLElement;
  const rect = (top: number, height: number) => ({ top, height, bottom: top + height }) as DOMRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this === list) return rect(100, 40);
    const at = [...list.querySelectorAll('[role="option"]')].indexOf(this);
    return at < 0 ? rect(0, 0) : rect(100 + at * 40 - list.scrollTop, 40);
  });
  const page = vi.spyOn(Element.prototype, 'scrollIntoView');
  const asked = card.hass.callApi.mock.calls.length;
  expect(found()).toEqual([
    ['Glass', false, true],
    ['Glass jars', false, false],
  ]);
  await passMinutes(card, 59);
  expect(found()[0]).toEqual(['Glass', false, true]);
  await passMinutes(card, 1);
  await panel.updateComplete;
  expect(found()).toEqual([
    ['Glass jars', false, false],
    ['Glass', true, true],
  ]);
  expect(card.hass.callApi.mock.calls).toHaveLength(asked);
  // The one picked went under the other, and is in view again.
  expect(list.scrollTop).toBeGreaterThanOrEqual(40);
  expect(page).not.toHaveBeenCalled();

  // Closed, it waits for nothing: the clocks left are the card's own.
  const waiting = vi.getTimerCount();
  panel.closeDialog();
  await passMinutes(card, 0.05);
  expect(vi.getTimerCount()).toBeLessThan(waiting);
});
