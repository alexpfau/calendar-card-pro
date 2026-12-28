/**
 * An all-day event counts as over from its calendar's `allday_expires_at` on its last day where past
 * events are shown too (backlog item 1035): dimmed in every layout as yesterday's are, and in Grid's
 * all-day band the first to go into "+N more" where the day is full. Hiding it is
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
import * as Presentation from '../src/rendering/presentation';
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

describe('Grid’s all-day band', () => {
  it('gives the rows of those that are over to those still on, on a full day', async () => {
    const card = await mount(GRID, FULL);
    expect(band(card)).toEqual(['1 Glass', '2 Metal', '+4 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 School trip', '2 Visitors', '+4 more']);
  });

  it('gives no more of them than those still on need, from the last one up', async () => {
    const card = await mount(GRID, { ...FULL, [ANNA]: bins('Visitors') });
    expect(band(card)).toEqual(['1 Glass', '2 Metal', '+3 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 Glass', '2 Visitors', '+3 more']);
  });

  it('moves nothing where everything fits', async () => {
    const card = await mount({ ...GRID, time_grid: { allday_band_max_rows: 6 } }, FULL);
    const before = band(card);
    expect(before).toHaveLength(6);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(before);
    expect(dimmed(card, ['Glass', 'Metal', 'Paper', 'Plastic', 'Visitors'])).toHaveLength(4);
  });

  it('changes nothing on a full day without a set time', async () => {
    const card = await mount({ ...GRID, entities: [BINS, ANNA] }, FULL);
    const before = band(card);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(before);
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

  it('leaves a day that has gone as it was', async () => {
    const card = await mount(
      { ...GRID, time_grid: { allday_band_max_rows: 2 } },
      {
        [BINS]: ['Glass', 'Metal', 'Paper'].map((title) => allDay(title, 16)),
        [ANNA]: [allDay('Course', 16), allDay('Visitors', 17)],
      },
    );
    expect(band(card)).toEqual(['1 Glass', '1 Visitors', '+3 more']);
    await passMinutes(card, 61);
    expect(band(card)).toEqual(['1 Glass', '1 Visitors', '+3 more']);
  });

  describe('of one day in lanes', () => {
    const BINS_LAST = { entity: BINS, allday_expires_at: '10:00' };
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
    const inLanes = (rows: number, profiles: unknown[]) => ({
      config_version: 8,
      view: 'time_grid',
      start_date: '2026-06-17',
      lanes: true,
      time_grid: { mode: 'day', allday_band_max_rows: rows },
      profiles,
    });

    it('has each give up its own rows, for itself alone', async () => {
      const card = await mount(
        inLanes(2, [
          { id: 'anna', name: 'Anna', calendars: [BINS_LAST, ANNA] },
          { id: 'ben', name: 'Ben', calendars: [BEN] },
        ]),
        {
          [BINS]: bins('Glass', 'Metal'),
          [ANNA]: bins('Visitors'),
          [BEN]: bins('Cards', 'Course', 'Trip'),
        },
      );
      expect(lanes(card)).toEqual([['1 Glass'], ['1 Cards']]);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual([['1 Visitors'], ['1 Cards']]);
    });

    const EVERYONES = [
      { id: 'anna', name: 'Anna', calendars: [ANNA] },
      { id: 'ben', name: 'Ben', calendars: [{ entity: BEN, allday_expires_at: '10:00' }] },
      { id: 'home', name: 'Home', avatar: 'none', lane: false, calendars: [BINS_LAST] },
    ];

    it('gives up one across them all where each of them is full', async () => {
      const card = await mount(inLanes(2, EVERYONES), {
        [BINS]: bins('Glass', 'Metal'),
        [ANNA]: bins('Visitors'),
        [BEN]: bins('Tins'),
      });
      expect(lanes(card)).toEqual([['1 Glass'], ['1 Glass']]);
      await passMinutes(card, 61);
      // The room that makes in Ben's goes to his own, though it is over as well.
      expect(lanes(card)).toEqual([['1 Visitors'], ['1 Tins']]);
      expect(all(card, '.grid-more').map((each) => each.textContent!.match(/\d+/)![0])).toEqual([
        '2',
        '2',
      ]);
    });

    it('keeps one that lies across a lane with room for it', async () => {
      const card = await mount(inLanes(3, EVERYONES), {
        [BINS]: bins('Glass'),
        [ANNA]: bins('Course', 'School trip', 'Visitors'),
        [BEN]: [],
      });
      const before = lanes(card);
      expect(before[1]).toEqual(['1 Glass']);
      await passMinutes(card, 61);
      expect(lanes(card)).toEqual(before);
      expect(dimmed(card, ['Glass'])).toEqual(['Glass']);
    });
  });

  describe('while somebody has the card in hand', () => {
    const PRESS = {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: 'touch',
    };
    const lined = (show_now_line: boolean) => ({
      ...GRID,
      time_grid: { allday_band_max_rows: 3, show_now_line },
      tap_action: { action: 'more-info' },
    });
    const BEFORE = ['1 Glass', '2 Metal', '+4 more'];
    const AFTER = ['1 School trip', '2 Visitors', '+4 more'];

    it.each([true, false])('keeps its rows under a finger, now line %s', async (line) => {
      const card = await mount(lined(line), FULL);
      await passMinutes(card, 59);
      all(card, '.grid-banner')[1].dispatchEvent(new PointerEvent('pointerdown', PRESS));
      await passMinutes(card, 3);
      expect(band(card)).toEqual(BEFORE);
      expect(dimmed(card, ['Glass', 'Metal'])).toEqual(['Glass', 'Metal']);

      all(card, 'ha-card')[0].dispatchEvent(new PointerEvent('pointercancel', PRESS));
      await passMinutes(card, 1);
      expect(band(card)).toEqual(AFTER);
    });

    it.each([true, false])('keeps them under a dialog it opened, now line %s', async (line) => {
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
      await passMinutes(card, 1);
      expect(band(card)).toEqual(AFTER);
    });

    it('keeps them while the keyboard is on one of them', async () => {
      const card = await mount(lined(true), FULL);
      const banner = all(card, '.grid-banner')[1];
      banner.focus();
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
        return selector === ':focus-visible' ? this === banner : matches.call(this, selector);
      });
      await passMinutes(card, 62);
      expect(band(card)).toEqual(BEFORE);
      banner.blur();
      await passMinutes(card, 1);
      expect(band(card)).toEqual(AFTER);
    });

    it('has a dialog say it is open only where a calendar sets a time', async () => {
      const opened: unknown[] = [];
      const onDialog = (ev: Event) => opened.push((ev as CustomEvent).detail.dialogParams.opener);
      document.addEventListener('show-dialog', onDialog);
      const withTime = await mount(GRID, FULL);
      all(withTime, '.grid-more')[0].click();
      const without = await mount({ ...GRID, entities: [BINS, ANNA] }, FULL);
      all(without, '.grid-more')[0].click();
      document.removeEventListener('show-dialog', onDialog);
      expect(opened).toHaveLength(2);
      expect(opened[0]).toBe(withTime);
      expect(opened[1]).toBeUndefined();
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
