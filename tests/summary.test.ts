/**
 * Agenda's Summary on the real card (backlog item 769): what its days say in short lines, what "+N"
 * counts and opens, and what the card leaves to List. The widths are `helpers/summary-geometry.ts`'s,
 * and how a line shares its room is `summary-fit.test.ts`'s. Every name is invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { type SummaryLayout, layOutSummary } from './helpers/summary-geometry';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG, type DayPanelParams } from '../src/rendering/day-panel';
import * as Editor from '../src/rendering/editor/profiles';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import type { SearchPanelParams } from '../src/rendering/search-panel';
import { cardStyles } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';
import * as SummaryFit from '../src/utils/summary-fit';
import * as Loader from '../src/utils/todos-loader';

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

vi.mock('../src/utils/summary-fit', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/summary-fit')>();
  return { ...original, planDay: vi.fn(original.planDay) };
});

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';

/** `[calendar, title, start, end]`, all-day where a start has no time, and what else it says. */
type Entry = readonly [string, string, string, string, Readonly<Record<string, string>>?];

const at = (value: string) =>
  value.includes('T') ? { dateTime: `${value}:00Z` } : { date: value };

/** Wednesday, December 9, 2026, 10:00. */
const NOW = new Date('2026-12-09T10:00:00Z');

const DAYS: ReadonlyArray<Entry> = [
  [ANNA, 'Early run', '2026-12-09T06:00', '2026-12-09T07:00'],
  [ANNA, 'Team standup', '2026-12-09T09:45', '2026-12-09T10:15'],
  [BEN, 'Dentist', '2026-12-09T14:00', '2026-12-09T15:00'],
  [ANNA, 'Book club', '2026-12-09T19:00', '2026-12-09T21:00'],
  [BEN, 'Food waste', '2026-12-10', '2026-12-11'],
  [ANNA, 'Piano', '2026-12-10T16:00', '2026-12-10T17:00'],
  [BEN, 'Weekend at the lake', '2026-12-11T16:00', '2026-12-13T17:00'],
  [BEN, 'Late shift', '2026-12-14T22:00', '2026-12-15T06:00'],
];

const ANNA_ONLY = { id: 'anna', name: 'Anna', calendars: [ANNA] };
const benWith = (options: Record<string, unknown>) => ({
  id: 'ben',
  name: 'Ben',
  calendars: [{ entity: BEN, ...options }],
});

const annaWith = (options: Record<string, unknown>) => ({
  ...ANNA_ONLY,
  calendars: [{ entity: ANNA, ...options }],
});
/** An event over several days on each of them, which is a card's own choice. */
const EVERY = { split_multiday_events: true };

const LUNCH = ['2026-12-10T12:00', '2026-12-10T13:00'] as const;

let layout: SummaryLayout;
let recorder: Recorder;
let dialogs: Array<{ dialogTag: string; dialogParams: unknown }>;

beforeEach(() => {
  dialogs = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  recorder.install();
  EventUtils.clearPageStore();
  layout = layOutSummary(400);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  layout.restore();
  vi.useRealTimers();
  recorder.uninstall();
});

const calendar = (entity_id: string, friendly_name: string) => ({
  entity_id,
  state: 'off',
  attributes: { friendly_name, supported_features: 7 },
});

/** A card in its Summary, over the days above or those given. */
async function mount(
  config: Record<string, unknown> = {},
  entries = DAYS,
  todos: ReadonlyArray<ReturnType<typeof pushed>> = [],
): Promise<Card> {
  EventUtils.clearPageStore();
  localStorage.clear();
  const lists = todos.length > 0;
  const chores = { supported_features: 127, friendly_name: 'Chores' };
  const fake = fakeTodoHass({
    lists: lists ? { [CHORES]: { state: '1', attributes: chores } } : {},
  });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: calendar(ANNA, 'Anna'),
      [BEN]: calendar(BEN, 'Ben'),
    },
    locale: { language: 'en', time_format: '24', first_weekday: 'monday' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.12.0' },
    entities: {},
    localize: () => '',
    callApi: (_method: string, path: string) =>
      Promise.resolve(
        entries
          .filter(([entity]) => path.startsWith(`calendars/${entity}`))
          .map(([, summary, start, end, rest], index) => ({
            uid: `e${index}`,
            summary,
            start: at(start),
            end: at(end),
            ...rest,
          })),
      ),
    callService: () => {},
  } as unknown as Types.Hass;
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    // As tall as its days, so a list turns its pages rather than scrolling on.
    card_height: 'auto',
    profiles: [
      { id: 'anna', name: 'Anna', calendars: [ANNA], ...(lists && { todo_lists: [CHORES] }) },
      { id: 'ben', name: 'Ben', calendars: [BEN] },
    ],
    days_to_show: 7,
    agenda: { mode: 'summary' },
    ...config,
  });
  card.hass = hass;
  card.addEventListener('show-dialog', (ev: CustomEvent) => dialogs.push(ev.detail));
  document.body.append(card);
  await settle([card]);
  deliverWidth(card, 480);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  if (lists) {
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map(({ value }) => value));
    await settle([card]);
    fake.push(CHORES, [...todos]);
    await settle([card]);
  }
  return card;
}

const all = (card: Card, selector: string): HTMLElement[] => [
  ...card.shadowRoot.querySelectorAll(selector),
];

function lineOf(card: Card, day: number): HTMLElement {
  const found = all(card, '.summary-day').find((table) =>
    table.querySelector('.day')?.textContent?.trim().startsWith(String(day)),
  );
  if (!found) throw new Error(`no December ${day}`);
  return found.querySelector<HTMLElement>('.summary-line')!;
}

const MARKS = /[\u2066-\u2069\u200e\u200f]/g;
const words = (element: Element) =>
  (element.textContent ?? '').replace(MARKS, '').replace(/\s+/g, ' ').trim();

/** What a day draws: each snippet that shows, whose it is first, and "+N". */
const drawn = (card: Card, day: number) =>
  [...lineOf(card, day).children].filter((element) => !(element as HTMLElement).hidden).map(words);

const more = (card: Card, day: number) =>
  lineOf(card, day).querySelector<HTMLElement>('.summary-more')!;

const spoken = (element: Element | null) =>
  (element?.getAttribute('aria-label') ?? '').replace(MARKS, '');

/** Gives the lines another length, as a resized dashboard does. */
async function resize(card: Card, line: number): Promise<void> {
  layout.line = line;
  deliverWidth(all(card, '.summary-line')[0], line);
  vi.advanceTimersToNextFrame();
  await settle([card]);
}

describe('a Summary’s days', () => {
  /** Each day drawn, by its number, with what its line shows. */
  const page = (card: Card) =>
    all(card, '.summary-day').map((table) => {
      const day = words(table.querySelector('.day')!);
      return [day, ...drawn(card, Number(day))].join(' ');
    });

  it('say each day in one line of snippets and count the rest', async () => {
    const card = await mount(EVERY);
    expect(drawn(card, 9)).toEqual(['A Now9:45 Team standup', 'B 14:00 Dentist', '+2']);
    expect(drawn(card, 10)).toEqual(['B Food waste', 'A 16:00 Piano']);
    expect(all(card, '.summary-day').map((day) => words(day.querySelector('.day')!))).toEqual([
      '9',
      '10',
      '11',
      '12',
      '13',
      '14',
      '15',
    ]);
    expect(all(card, '.event-content, .description, .location, .progress-bar')).toEqual([]);
  });

  it('take as many lines as the card allows', async () => {
    const lines = (count: unknown) =>
      mount({ agenda: { mode: 'summary', summary: { lines: count } } });
    const today = ['A Now9:45 Team standup', 'B 14:00 Dentist', 'A 19:00 Book club'];
    expect(drawn(await lines(2), 9)).toEqual([...today, '+1']);
    // All of them leave nothing to count: a press on the day shows what has ended.
    expect(drawn(await lines(0), 9)).toEqual(today);
    expect(drawn(await lines('many'), 9)).toEqual(drawn(await mount(), 9));
  });

  it('say which day of a trip each one is, and when it ends', async () => {
    const card = await mount(EVERY);
    expect(drawn(card, 11)).toEqual(['B 16:00 Weekend at the lake Day 1 of 3']);
    expect(drawn(card, 12)).toEqual(['B Weekend at the lake Day 2 of 3']);
    expect(drawn(card, 13)).toEqual(['B until 17:00 Weekend at the lake Day 3 of 3']);
    // A night's work under a full day long is no trip, and stands on both its days.
    expect([...drawn(card, 14), ...drawn(card, 15)]).toEqual([
      'B 22:00 Late shift',
      'B until 6:00 Late shift',
    ]);
  });

  it('cut the long title of two, and keep its text whole for who reads it otherwise', async () => {
    const long = 'Quarterly planning for the year ahead';
    const card = await mount({}, [
      [ANNA, long, '2026-12-10T08:00', '2026-12-10T09:00'],
      [BEN, 'Gym', '2026-12-10T12:00', '2026-12-10T13:00'],
    ]);
    const titles = lineOf(card, 10).querySelectorAll<HTMLElement>('.month-line-title');
    // 399.5 less 12 between them, 80 beside each title and 24 for "Gym".
    expect([...titles].map(({ style }) => style.maxWidth)).toEqual(['203px', '']);
    expect(words(titles[0])).toBe(long);
  });

  it('start each line of the plan on a line of its own', async () => {
    const card = await mount({ agenda: { mode: 'summary', summary: { lines: 2 } } }, [
      [ANNA, 'A fairly long appointment', '2026-12-10T08:00', '2026-12-10T09:00'],
      [BEN, 'Another long one after', '2026-12-10T12:00', '2026-12-10T13:00'],
    ]);
    // What the first leaves of its line, 280px of 399.5, follows it, so the second wraps.
    expect(
      [...lineOf(card, 10).querySelectorAll<HTMLElement>('.summary-snippet')].map(
        ({ style }) => style.marginInlineEnd,
      ),
    ).toEqual(['119.5px', '']);
  });

  it('read a private event as the card says it', async () => {
    const card = await mount(
      {
        profiles: [ANNA_ONLY, benWith({ private: true })],
      },
      [[BEN, 'Interview', ...LUNCH]],
    );
    expect(drawn(card, 10)).toHaveLength(1);
    expect(drawn(card, 10)[0]).toMatch(/^B 12:00 (?!Interview).+/);
    expect(lineOf(card, 10).outerHTML).not.toContain('Interview');
  });

  it('draw an event two calendars hold once, with whose it is', async () => {
    const card = await mount({ filter_duplicates: true }, [
      [ANNA, 'Lunch', ...LUNCH],
      [BEN, 'Lunch', ...LUNCH],
    ]);
    expect(drawn(card, 10)).toEqual(['AB 12:00 Lunch']);
    expect(more(card, 10).hidden).toBe(true);
    expect(spoken(lineOf(card, 10).querySelector('.event'))).toBe('12:00, Lunch, Anna, Ben');
  });

  it('say that a day is free, and that all of today is over', async () => {
    const breakfast: Entry = [BEN, 'Breakfast', '2026-12-09T07:00', '2026-12-09T08:00'];
    const card = await mount({ show_empty_days: true }, [DAYS[0], breakfast]);
    expect(drawn(card, 9)).toEqual(['2 ended']);
    expect(spoken(more(card, 9))).toBe('2 ended, Wednesday, December 9');
    expect(drawn(card, 10)).toEqual(['No events']);
  });

  it.each<readonly [string, Record<string, unknown>, ReadonlyArray<Entry>, string[]]>([
    [
      'today, once its last event has ended',
      {},
      [DAYS[0], [ANNA, 'Lunch', ...LUNCH]],
      ['9 1 ended', '10 A 12:00 Lunch'],
    ],
    // `allday_expires_at` ends an all-day event during its day, as the card's other layouts have it.
    [
      'today, once its all-day event has',
      { profiles: [ANNA_ONLY, benWith({ allday_expires_at: '08:00' })] },
      [
        [BEN, 'Food waste', '2026-12-09', '2026-12-10'],
        [ANNA, 'Lunch', ...LUNCH],
      ],
      ['9 1 ended', '10 A 12:00 Lunch'],
    ],
    [
      'each past day of the card, in its order',
      { start_date: 'today-2', event_order: 'latest_first' },
      [[ANNA, 'Gym', '2026-12-07T18:00', '2026-12-07T19:00'], DAYS[0], [ANNA, 'Lunch', ...LUNCH]],
      ['10 A 12:00 Lunch', '9 1 ended', '7 1 ended'],
    ],
    // In place of the notice that the card's first day is free.
    ['a past day of a card with nothing left', { start_date: 'today-2' }, [DAYS[0]], ['9 1 ended']],
    // What a calendar's own limit leaves out is not over: its first event alone is drawn.
    [
      'no day a calendar’s own limit empties',
      { profiles: [ANNA_ONLY, benWith({ compact_events_to_show: 1 })] },
      [
        [BEN, 'Breakfast', '2026-12-09T07:00', '2026-12-09T08:00'],
        [BEN, 'Lunch', ...LUNCH],
        [BEN, 'Gym', '2026-12-11T12:00', '2026-12-11T13:00'],
      ],
      ['9 1 ended', '10 B 12:00 Lunch'],
    ],
    // The card it continues draws that day.
    [
      'no day before the one a card continues from',
      { skip_first_events: 1 },
      [DAYS[0], [ANNA, 'Lunch', ...LUNCH], [BEN, 'Gym', '2026-12-11T12:00', '2026-12-11T13:00']],
      ['11 B 12:00 Gym'],
    ],
  ])('say what is over of %s', async (_what, config, entries, days) => {
    const card = await mount(config, entries);
    expect(page(card)).toEqual(days);
  });

  /** Twelve days, from the Monday before to the Friday after next. */
  const HOLIDAYS: Entry = [ANNA, 'Holidays', '2026-12-07', '2026-12-19'];
  const SKI: Entry = [BEN, 'Ski trip', '2026-12-10', '2026-12-13'];
  const LUNCH_ON_FRIDAY: Entry = [BEN, 'Lunch', '2026-12-11T12:00', '2026-12-11T13:00'];

  it('have an event over several days once, on its first day in view, with its end', async () => {
    const card = await mount({}, [HOLIDAYS, SKI, LUNCH_ON_FRIDAY]);
    // No row for a day with nothing else, and no "+1" on one with something.
    expect(page(card)).toEqual([
      '9 A Holidays until Fri, Dec 18',
      '10 B Ski trip until Sat, Dec 12',
      '11 B 12:00 Lunch',
    ]);
    const visible = all(card, '.summary-snippet').filter((element) => !element.hidden);
    expect(visible.map(spoken)).toEqual([
      'Holidays, until Fri, Dec 18, Anna',
      'Ski trip, until Sat, Dec 12, Ben',
      '12:00, Lunch, Ben',
    ]);
  });

  it.each<readonly [string, Record<string, unknown>, ReadonlyArray<Entry>, string[]]>([
    ['a card that hides times', { show_time: false }, [SKI], ['10 B Ski trip until Sat, Dec 12']],
    [
      'days that are free',
      { days_to_show: 4, show_empty_days: true },
      [SKI],
      ['9 No events', '10 B Ski trip until Sat, Dec 12', '11 No events', '12 No events'],
    ],
    // As List has it: from the card's first day, over or not.
    [
      'a page that begins before today',
      { start_date: 'today-2' },
      [HOLIDAYS],
      ['7 A Holidays until Fri, Dec 18'],
    ],
    [
      'the days run backward',
      { event_order: 'latest_first' },
      [SKI, LUNCH_ON_FRIDAY],
      ['11 B 12:00 Lunch', '10 B Ski trip until Sat, Dec 12'],
    ],
    [
      'someone leaves at a time of day',
      {},
      [[ANNA, 'Lake', '2026-12-11T16:00', '2026-12-13T17:00']],
      ['11 A 16:00 Lake until Sun, Dec 13'],
    ],
    [
      'it began before today',
      {},
      [[ANNA, 'Lake', '2026-12-08T16:00', '2026-12-10T17:00']],
      ['9 A Lake ends tomorrow'],
    ],
    [
      'it ends today at a time of day',
      {},
      [[ANNA, 'Lake', '2026-12-07T16:00', '2026-12-09T17:00']],
      ['9 A until 17:00 Lake'],
    ],
    // A night says no more than its evening does, nor the morning after more than when it ends.
    [
      'a night',
      {},
      [
        [ANNA, 'Night train', '2026-12-08T22:00', '2026-12-09T11:00'],
        [BEN, 'Late shift', '2026-12-10T22:00', '2026-12-11T06:00'],
      ],
      ['9 A Nowuntil 11:00 Night train', '10 B 22:00 Late shift'],
    ],
    // Over since 8:00, on the day it was left on.
    [
      'it is over',
      {},
      [
        [ANNA, 'Night train', '2026-12-08T22:00', '2026-12-09T08:00'],
        [BEN, 'Lunch', ...LUNCH],
      ],
      ['9 1 ended', '10 B 12:00 Lunch'],
    ],
  ])('have it so where %s', async (_what, config, entries, days) => {
    expect(page(await mount(config, entries))).toEqual(days);
  });

  it('have it once on each page', async () => {
    const card = await mount({ days_to_show: 7 }, [HOLIDAYS]);
    card._pages.turnPage(1);
    await settle([card]);
    expect(page(card)).toEqual(['16 A Holidays until Fri, Dec 18']);
  });

  it('have it on every day where the Summary, the agenda, the card or its calendar says so', async () => {
    const every = [
      '10 B Ski trip Day 1 of 3',
      '11 B Ski trip Day 2 of 3',
      '12 B Ski trip Day 3 of 3',
    ];
    const own = { profiles: [annaWith({}), benWith(EVERY)] };
    for (const config of [
      { agenda: { mode: 'summary', summary: EVERY } },
      { agenda: { mode: 'summary', ...EVERY } },
      EVERY,
      own,
    ]) {
      expect(page(await mount(config, [SKI]))).toEqual(every);
    }
    const once = ['10 B Ski trip until Sat, Dec 12'];
    // List's own line is List's, and a calendar's stands over the card's.
    expect(page(await mount({ agenda: { mode: 'summary', list: EVERY } }, [SKI]))).toEqual(once);
    const not = { profiles: [annaWith({}), benWith({ split_multiday_events: false })] };
    expect(page(await mount({ ...EVERY, ...not }, [SKI]))).toEqual(once);
  });

  it('have what List has on the same card', async () => {
    const entries = [HOLIDAYS, SKI, LUNCH_ON_FRIDAY, ...DAYS];
    const titles = (card: Card) =>
      (card.groupedEvents as Types.EventsByDay[]).map(({ day, events }) => [
        day,
        ...events.map(({ summary }) => summary).sort(),
      ]);
    for (const config of [{}, EVERY, { show_empty_days: true }, { start_date: 'today-3' }]) {
      const summary = await mount(
        { ...config, agenda: { mode: 'summary', summary: { lines: 0 } } },
        entries,
      );
      const list = await mount({ ...config, agenda: { mode: 'list' } }, entries);
      const drawnDays = all(summary, '.summary-day').map((table) => [
        Number(words(table.querySelector('.day')!)),
        ...[...table.querySelectorAll<HTMLElement>('.summary-snippet:not([hidden])')]
          .map((element) => words(element.querySelector('.month-line-title')!))
          .sort(),
      ]);
      const free = (day: Array<string | number | undefined>) =>
        day.filter((title) => title !== 'No events');
      const listed = titles(list).map(free);
      // Days everything on is over are the Summary's own.
      expect(
        drawnDays.filter(([day, ...rest]) => rest.length > 0 || listed.some(([on]) => on === day)),
      ).toEqual(listed);
    }
  });

  const FULL: ReadonlyArray<Entry> = [
    [BEN, 'Quarterly planning', '2026-12-09T14:00', '2026-12-09T15:00'],
    [BEN, 'Parents’ evening', '2026-12-09T18:00', '2026-12-09T19:00'],
    [BEN, 'Annual checkup', '2026-12-10T08:00', '2026-12-10T09:00'],
    [BEN, 'Choir rehearsal', '2026-12-10T18:00', '2026-12-10T19:00'],
    [BEN, 'Gym', '2026-12-13T12:00', '2026-12-13T13:00'],
  ];
  const SCHOOL: Entry = [ANNA, 'School', '2026-12-04', '2026-12-16'];
  /** The days that have something of Anna's, with what they show of it. */
  const annas = (card: Card) =>
    all(card, '.summary-day').flatMap((table) => {
      const day = words(table.querySelector('.day')!);
      return drawn(card, Number(day))
        .filter((each) => each.startsWith('A '))
        .map((each) => `${day} ${each}`);
    });

  it('have it on the first day with room for it, a free one among them, and since when', async () => {
    // Today and tomorrow are full, and Friday is free.
    const card = await mount({}, [HOLIDAYS, ...FULL]);
    expect(annas(card)).toEqual(['11 A Holidays Dec 7 – 18']);
    expect(all(card, '.day').map(words)).toEqual(['9', '10', '11', '13']);
    expect(more(card, 9).hidden).toBe(true);
    // It comes back once there is room, and leaves again without.
    await resize(card, 900);
    expect(annas(card)).toEqual(['9 A Holidays until Fri, Dec 18']);
    await resize(card, 400);
    expect(annas(card)).toEqual(['11 A Holidays Dec 7 – 18']);
    const lighter = [HOLIDAYS, ...FULL.slice(1)];
    expect(annas(await mount({}, lighter))).toEqual(['9 A Holidays until Fri, Dec 18']);
    // A trip as well, on the days it is on.
    const trip: Entry = [ANNA, 'Trip', '2026-12-10', '2026-12-12'];
    expect(annas(await mount({}, [trip, ...FULL]))).toEqual(['10 A Trip until Fri, Dec 11']);
  });

  it('keep an evening someone leaves, and give up the bins for a trip’s first day', async () => {
    const lake: Entry = [ANNA, 'Lake', '2026-12-11T16:00', '2026-12-13T17:00'];
    const card = await mount({}, [lake, [BEN, 'Bins', '2026-12-11', '2026-12-12']]);
    await resize(card, 180);
    expect(page(card)).toEqual(['11 A 16:00 Lake until Sun, Dec 13 +1']);
    // On a full day as well, with Saturday free, and counted where someone leaves.
    const full = FULL.slice(0, 2).map(([calendar, title, start, end]): Entry => {
      const friday = (at: string) => at.replace('12-09', '12-11');
      return [calendar, title, friday(start), friday(end)];
    });
    const busy = await mount({}, [lake, ...full]);
    await resize(busy, 230);
    expect(page(busy)).toEqual(['11 B 14:00 Quarterly planning +2']);
    // Once under way it goes where there is room, as any other does.
    const away: Entry = [ANNA, 'Lake', '2026-12-08T16:00', '2026-12-12T17:00'];
    expect(annas(await mount({}, [away, ...FULL]))).toEqual(['11 A Lake Dec 8 – 12']);
  });

  it('go only to days its calendar shows and that are not over', async () => {
    const profiles = [annaWith({ days_of_week: 'weekdays' }), benWith({})];
    const friday: Entry = [
      BEN,
      'A very long birthday lunch',
      '2026-12-11T12:00',
      '2026-12-11T13:00',
    ];
    const card = await mount({ profiles }, [SCHOOL, ...FULL, friday]);
    await resize(card, 230);
    // Past Saturday and Sunday.
    expect(annas(card)).toEqual(['14 A School Dec 4 – 15']);
    const past = await mount({ start_date: 'today-1' }, [
      HOLIDAYS,
      [BEN, 'Quarterly planning', '2026-12-08T14:00', '2026-12-08T15:00'],
      ...FULL,
    ]);
    expect(annas(past)).toEqual(['8 A Holidays until Fri, Dec 18']);
  });

  it.each<readonly [string, string, string]>([
    // Of one calendar, one title and one start, neither with an id.
    ['that end on other days', '2026-12-12', '2026-12-13'],
    ['alike in everything', '2026-12-13', '2026-12-13'],
  ])('have two trips %s on a day each', async (_what, one, other) => {
    const trip = (end: string): Entry => [ANNA, 'Trip', '2026-12-09', end, { uid: '' }];
    const card = await mount({}, [trip(one), trip(other), ...FULL.slice(0, 2)]);
    await resize(card, 230);
    const until = (end: string) => Number(end.slice(-2)) - 1;
    expect(annas(card)).toEqual([
      `10 A Trip Dec 9 – ${until(one)}`,
      `11 A Trip Dec 9 – ${until(other)}`,
    ]);
    expect(words(more(card, 9))).toBe('+1');
    expect(more(card, 10).hidden && more(card, 11).hidden).toBe(true);
  });

  it('have two of them on two days where one line has no room for both', async () => {
    const card = await mount({}, [HOLIDAYS, SCHOOL]);
    await resize(card, 230);
    expect(annas(card)).toEqual(['9 A School until Tue, Dec 15', '10 A Holidays Dec 7 – 18']);
  });

  it('stand behind what is on the day they went to, one after another', async () => {
    const trip: Entry = [ANNA, 'Trip', '2026-12-09', '2026-12-12'];
    const long: Entry = [ANNA, 'Ski trip with the whole family', '2026-12-10', '2026-12-12'];
    const gym: Entry = [BEN, 'Gym', '2026-12-10T08:00', '2026-12-10T09:00'];
    const card = await mount({}, [trip, ...FULL.slice(0, 2), gym]);
    await resize(card, 260);
    expect(page(card)[1]).toBe('10 B 8:00 Gym A Trip Dec 9 – 11');
    // Behind a to-do as well, which stands behind the day's all-day events.
    const due = [pushed('p1', 'Bins', { due: '2026-12-10' })];
    const chore = await mount({}, [trip, ...FULL.slice(0, 2)], due);
    await resize(chore, 260);
    expect(page(chore)[1]).toBe('10 ABins A Trip Dec 9 – 11');
    // Friday has room for one of the two, so the other goes on to Saturday.
    const both = await mount({}, [HOLIDAYS, SCHOOL, ...FULL]);
    await resize(both, 230);
    expect(annas(both)).toEqual(['11 A School Dec 4 – 15', '12 A Holidays Dec 7 – 18']);
    // Where one leaves its first day, another may have the room.
    const three = await mount({}, [trip, long, ...FULL.slice(0, 2), gym]);
    await resize(three, 290);
    expect(annas(three)).toEqual([
      '10 A Trip Dec 9 – 11',
      '11 A Ski trip with the whole family Dec 10 – 11',
    ]);
  });

  it('go to no day that is over, and keep a night on its evening', async () => {
    const card = await mount({ start_date: 'today-2' }, [HOLIDAYS, SCHOOL, DAYS[0]]);
    await resize(card, 230);
    expect(page(card)).toEqual(['7 A School until Tue, Dec 15', '9 A Holidays Dec 7 – 18 +1']);
    // Drawn on a day that is over, and not over themselves.
    expect(all(card, '.past-event')).toEqual([]);
    const shift: Entry = [ANNA, 'Late shift', '2026-12-09T22:00', '2026-12-10T06:00'];
    const night = await mount({}, [shift, ...FULL.slice(0, 2)]);
    expect(page(night)).toHaveLength(1);
    expect(words(more(night, 9))).toBe('+2');
  });

  it('go to no day further on that was full when it was last drawn', async () => {
    const trip: Entry = [ANNA, 'Trip', '2026-12-09', '2026-12-11'];
    const card = await mount({}, [trip, ...FULL]);
    await resize(card, 230);
    expect([annas(card), words(more(card, 9))]).toEqual([[], '+2']);
    // Days that scroll on are drawn around what is in view alone, here the first.
    const { _summary } = card as unknown as {
      _summary: {
        _drawn(): unknown[];
        _host: { daysRunOn(): boolean };
        places: ReadonlyMap<string, string>;
      };
    };
    vi.spyOn(_summary._host, 'daysRunOn').mockReturnValue(true);
    const lines = _summary._drawn.bind(_summary);
    vi.spyOn(_summary, '_drawn').mockImplementation(() => lines().slice(0, 1));
    await resize(card, 220);
    await resize(card, 230);
    expect([..._summary.places]).toEqual([]);
    expect(words(more(card, 9))).toBe('+2');
  });

  it.each([
    ['pages', false, FULL],
    ['pages, the last of them', false, FULL.slice(0, 4)],
    ['days that scroll on', true, FULL],
  ])(
    'go to a day that was full once nothing is on it any more, in %s',
    async (_how, runs, full) => {
      const entries: Entry[] = [[ANNA, 'Trip', '2026-12-09', '2026-12-11'], ...full];
      const card = await mount({}, entries);
      const { _summary } = card as unknown as {
        _summary: { _host: { daysRunOn(): boolean } };
      };
      vi.spyOn(_summary._host, 'daysRunOn').mockReturnValue(runs);
      await resize(card, 230);
      expect(annas(card)).toEqual([]);
      const left = entries.filter(([, , start]) => !start.startsWith('2026-12-10'));
      entries.splice(0, entries.length, ...left);
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle([card]);
      // The days left are laid out anew with the next width, where none of them changed.
      await resize(card, 231);
      expect(annas(card)).toEqual(['10 A Trip Dec 9 – 10']);
    },
  );

  it('take the place of the word that a day is free', async () => {
    const card = await mount({ show_empty_days: true, days_to_show: 4 }, [HOLIDAYS, ...FULL]);
    expect(page(card).slice(2)).toEqual(['11 A Holidays Dec 7 – 18', '12 No events']);
  });

  it('is ringed where it stands', async () => {
    const config = { toolbar: { show: true, search: true } };
    const card = await mount(config, [[ANNA, 'Holidays', '2026-12-09', '2026-12-21'], ...FULL]);
    all(card, '.search-button')[0].click();
    await settle([card]);
    const { source } = dialogs[0].dialogParams as SearchPanelParams;
    const gone = source.attach({ changed: () => {}, close: () => {} });
    source.pick(source.find('holidays').groups[0].hits[0].row.id);
    gone();
    for (let frame = 0; frame < 4; frame += 1) {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
      await settle([card]);
    }
    expect(all(card, '.search-ring').map(words)).toEqual(['A Holidays Dec 9 – 20']);
    expect(dialogs).toHaveLength(1);
  });

  it('keep it where it has the focus, whatever else has room by then', async () => {
    const card = await mount({}, [HOLIDAYS, ...FULL]);
    lineOf(card, 11).querySelector<HTMLElement>('.summary-snippet')!.focus();
    await resize(card, 900);
    expect(annas(card)).toEqual(['11 A Holidays Dec 7 – 18']);
    expect(words(card.shadowRoot.activeElement)).toBe('A Holidays Dec 7 – 18');
  });

  it('have it behind "+N" on its first day where no day has room', async () => {
    const card = await mount({ days_to_show: 2 }, [HOLIDAYS, ...FULL]);
    expect(annas(card)).toEqual([]);
    expect(page(card).map((day) => day.match(/\+\d+/)?.[0])).toEqual(['+1', undefined]);
  });

  it('settle on their days in one more draw, whatever the width, and draw no more after that', async () => {
    const draws = vi.spyOn(
      customElements.get('calendar-card-pro-dev')!.prototype as Card,
      'render',
    );
    await mount({}, FULL);
    const without = draws.mock.calls.length;
    draws.mockClear();
    const card = await mount({}, [HOLIDAYS, SCHOOL, SKI, ...FULL]);
    expect(draws.mock.calls.length).toBe(without + 1);
    // None of them in the 8px past the threshold at which the dates go above their lines, where a
    // card that grew keeps them there on purpose (`STACK_HYSTERESIS`).
    const places = new Set<string>();
    for (const line of [900, 620, 480, 400, 300, 230, 175, 300, 620]) {
      draws.mockClear();
      await resize(card, line);
      expect(draws.mock.calls.length, `${line}`).toBeLessThanOrEqual(1);
      places.add(page(card).join());
      draws.mockClear();
      card.requestUpdate();
      await settle([card]);
      expect(draws, `${line}`).toHaveBeenCalledTimes(1);
    }
    expect(places.size).toBeGreaterThan(2);
    draws.mockRestore();
  });

  it('count it once under its calendar’s own limit', async () => {
    const profiles = [annaWith({ compact_events_to_show: 2 }), benWith({})];
    const card = await mount({ profiles, agenda: { mode: 'summary', summary: { lines: 0 } } }, [
      HOLIDAYS,
      [ANNA, 'Dentist', '2026-12-12T09:00', '2026-12-12T10:00'],
      [ANNA, 'Recital', '2026-12-14T17:00', '2026-12-14T18:00'],
    ]);
    expect(page(card)).toEqual(['9 A Holidays until Fri, Dec 18', '12 A 9:00 Dentist']);
  });

  it('count nothing in "+N" that a limit or another card has', async () => {
    const recital: Entry = [ANNA, 'Recital', '2026-12-10T17:00', '2026-12-10T18:00'];
    const lunch: Entry = [BEN, 'Lunch', ...LUNCH];
    // Anna's one event is the break. Friday isn't free, and List draws nothing for it.
    const profiles = [annaWith({ compact_events_to_show: 1 }), benWith({})];
    const capped = await mount({ profiles, show_empty_days: true, days_to_show: 3 }, [
      HOLIDAYS,
      recital,
      [ANNA, 'Dentist', '2026-12-11T09:00', '2026-12-11T10:00'],
      lunch,
    ]);
    expect(page(capped)).toEqual(['9 A Holidays until Fri, Dec 18', '10 B 12:00 Lunch']);
    const second = await mount({ skip_first_events: 1 }, [HOLIDAYS, DAYS[2], lunch]);
    expect(page(second)).toEqual(['9 B 14:00 Dentist', '10 B 12:00 Lunch']);
    // What has ended still counts, and what has no room.
    const ended = await mount({ profiles }, [HOLIDAYS, DAYS[0], ...FULL.slice(0, 2)]);
    await resize(ended, 230);
    expect(page(ended)[0]).toBe('9 B 14:00 Quarterly planning +2');
  });

  /** Wednesday, December 30, to Sunday, January 3, nothing on the 1st. */
  const NEW_YEAR: ReadonlyArray<Entry> = [
    [ANNA, 'Gym', '2026-12-30T18:00', '2026-12-30T19:00'],
    [ANNA, 'Dinner', '2026-12-31T18:00', '2026-12-31T19:00'],
    [ANNA, 'Brunch', '2027-01-02T11:00', '2027-01-02T12:00'],
    [ANNA, 'Piano', '2027-01-03T11:00', '2027-01-03T12:00'],
  ];
  const labels = (card: Card) => all(card, '.month-separator-label').map(words);
  const named = (card: Card) =>
    all(card, '.summary-date.names-month').map((date) => words(date).toUpperCase());

  it.each([
    ['a Summary', { mode: 'summary' }],
    ['a List', { mode: 'list' }],
    ['Column List', { mode: 'column_list' }],
    ['Day Cards', { mode: 'day_cards' }],
  ])('have a background behind a weekend’s dates where %s asks for one', async (_, agenda) => {
    const ON_CARD = 'weekend-dates';
    const COLOR = '--calendar-card-weekend-date-background';
    const drawn = async (more: Record<string, unknown>, card: Record<string, unknown> = {}) => {
      const mounted = await mount({ ...EVERY, ...card, agenda: { ...agenda, ...more } });
      const box = all(mounted, 'ha-card')[0];
      expect(all(mounted, '.weekend').length).toBeGreaterThan(0);
      return [box.classList.contains(ON_CARD), box.style.getPropertyValue(COLOR)];
    };
    expect(await drawn({ weekend_background_color: 'gray' })).toEqual([true, 'gray']);
    expect(await drawn({})).toEqual([false, '']);
    expect(await drawn({ weekend_background_color: '' })).toEqual([false, '']);
    // Grid's and Month's own is behind their days alone.
    const theirs = { time_grid: { weekend_background_color: 'red' } };
    expect(await drawn({}, theirs)).toEqual([false, '']);
  });

  it('name a month where it begins, in gray with a hairline', async () => {
    vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
    const card = await mount({}, NEW_YEAR);
    expect(labels(card)).toEqual(['Jan 2027']);
    expect(all(card, '.summary-date').map(words)).toEqual(['Wed 30', 'Thu 31', 'Sat 2', 'Sun 3']);
    expect(all(card, '.month-separator-line')).toHaveLength(1);
    expect(all(card, '.month-separator-label')[0].style.color).toBe('var(--secondary-text-color)');
    expect(all(card, '.month-separator')[0].nextElementSibling!.textContent).toContain('Brunch');
  });

  it('begin with the first of the next five at the very top, on a card without a toolbar', async () => {
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    const five = [14, 15, 16, 17, 18].map((day): Entry => [
      ANNA,
      'Gym',
      `2026-12-${day}T18:00`,
      `2026-12-${day}T19:00`,
    ]);
    const card = await mount({ days_to_show: 5 }, five);
    const days = all(card, '.summary-day');
    expect(days).toHaveLength(5);
    expect(labels(card)).toEqual([]);
    expect(all(card, '.month-separator, .week-separator, .separator')).toEqual([]);
    // Nothing is drawn over it.
    for (let each: Element = days[0]; !each.matches('.content-container');) {
      expect(each.previousElementSibling).toBeNull();
      each = each.parentElement!;
    }
  });

  it.each(['list', 'column_list', 'summary'])(
    'leave the current month unnamed over the first one, whatever the card is like: %s',
    async (mode) => {
      vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
      const over = async (config: Record<string, unknown>, days = NEW_YEAR) =>
        labels(await mount({ show_month: false, agenda: { mode }, ...config }, days));
      const toolbar = { show: true, navigation: true };
      for (const config of [
        {},
        { card_height: '600px', scroll: 'off' },
        { card_height: undefined, scroll: 'off' },
        { height: '520px' },
        { card_max_height: '900px' },
        { month_separator_width: '2px' },
        { show_month: true },
        { toolbar },
      ]) {
        expect(await over(config), JSON.stringify(config)).toEqual(['Jan 2027']);
      }
      // With nothing left of December the first is January's, which is not the current month.
      const later = NEW_YEAR.slice(2);
      expect(await over({}, later)).toEqual(['Jan 2027']);
      expect(await over({ start_date: '2027-01-02' })).toEqual(['Jan 2027']);
      // Unless its date says so.
      expect(await over({ show_month: true, agenda: { mode, show_month: true } }, later)).toEqual(
        [],
      );
    },
  );

  it.each(['list', 'column_list', 'summary'])(
    'have a week’s line beside the month’s name where both begin, and the month’s hairline elsewhere: %s',
    async (mode) => {
      vi.setSystemTime(new Date('2027-01-30T06:00:00Z'));
      // February begins with a week, March on its Monday too, and April on a Thursday.
      const days: Entry[] = ['01-30', '02-01', '02-08', '03-30', '04-01'].map((day) => [
        ANNA,
        'Yoga',
        `2027-${day}T09:00`,
        `2027-${day}T10:00`,
      ]);
      const rules = async (config: Record<string, unknown>) => {
        const card = await mount(
          {
            days_to_show: 70,
            first_day_of_week: 'monday',
            toolbar: { show: true, navigation: true },
            agenda: { mode },
            ...config,
          },
          days,
        );
        return all(card, '.month-separator, .week-separator').map((rule) => [
          words(rule),
          rule.style.getPropertyValue('--separator-border-color') || rule.style.borderTopColor,
        ]);
      };
      const HAIRLINE = 'var(--divider-color)';
      expect(await rules({})).toEqual([
        ['Feb 2027', HAIRLINE],
        ['Mar 2027', HAIRLINE],
        ['Apr 2027', HAIRLINE],
      ]);
      const week = { week_separator_width: '3px', week_separator_color: 'red' };
      expect(await rules(week)).toEqual([
        ['Feb 2027', 'red'],
        ['', 'red'],
        ['Mar 2027', 'red'],
        ['Apr 2027', HAIRLINE],
      ]);
      // A month's line that somebody wrote goes before a week's, as ever.
      const named = { month_separator_width: '2px', month_separator_color: 'blue' };
      expect(await rules({ ...week, ...named, month_separator_label: true })).toContainEqual([
        'Feb 2027',
        'blue',
      ]);
      expect(await rules({ ...week, month_separator_label: false })).toHaveLength(3);
    },
  );

  it('leave a small List of before v8 as tall as it was, once it was saved in the editor too', async () => {
    vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
    const old = {
      type: 'custom:calendar-card-pro',
      view: 'list',
      entities: [ANNA],
      days_to_show: 7,
      show_month: false,
    };
    const saved = Editor.toNested(Editor.open(old).working);
    expect(saved).toMatchObject({ config_version: 8, card_height: 'auto' });
    expect(JSON.stringify(saved)).not.toContain('month_separator');
    const bare = { card_height: undefined, agenda: undefined, profiles: undefined };
    for (const config of [old, saved]) {
      expect(labels(await mount({ ...bare, ...config }, NEW_YEAR))).toEqual(['Jan 2027']);
    }
  });

  it.each<[string, (lines: object) => Record<string, unknown>]>([
    ['the Summary', (lines) => ({ agenda: { mode: 'summary', summary: lines } })],
    ['Agenda', (lines) => ({ agenda: { mode: 'summary', ...lines } })],
    ['the whole card', (lines) => lines as Record<string, unknown>],
  ])('take what is written of a month for %s', async (_, card) => {
    vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
    const dated = await mount(card({ show_month: true }), NEW_YEAR);
    expect(named(dated)).toEqual(['WED 30 DEC', 'SAT 2 JAN']);
    // Said with every date, drawn or not.
    expect(all(dated, '.summary-date .month')).toHaveLength(4);
    // The first day's date says December by then.
    expect(labels(dated)).toEqual(['Jan 2027']);
    const nameless = await mount(card({ month_separator_label: false }), NEW_YEAR);
    expect(all(nameless, '.month-separator')).toEqual([]);
    const ruled = { month_separator_label: false, month_separator_width: '1px' };
    const bare = await mount(card(ruled), NEW_YEAR);
    expect(labels(bare)).toEqual([]);
    expect(all(bare, '.month-separator')).toHaveLength(1);
    // The rule's color is not the name's, which has one of its own.
    const lineColors = (drawn: Card) => [
      all(drawn, '.month-separator')[0].style.getPropertyValue('--separator-border-color'),
      all(drawn, '.month-separator-label')[0].style.color,
    ];
    const red = await mount(
      card({ month_separator_width: '1px', month_separator_color: 'red' }),
      NEW_YEAR,
    );
    expect(lineColors(red)).toEqual(['red', 'var(--secondary-text-color)']);
    const label = {
      month_separator_width: '1px',
      month_separator_color: 'red',
      month_separator_label_color: 'blue',
    };
    expect(lineColors(await mount(card(label), NEW_YEAR))).toEqual(['red', 'blue']);
  });

  it('put a month’s rule in the place of the week’s and the day’s, in the row of the week’s number', async () => {
    // Monday, February 1, 2027.
    vi.setSystemTime(new Date('2027-01-31T10:00:00Z'));
    const days: Entry[] = [
      [ANNA, 'Brunch', '2027-01-31T11:00', '2027-01-31T12:00'],
      [ANNA, 'Gym', '2027-02-01T18:00', '2027-02-01T19:00'],
    ];
    const rules = { week_separator_width: '2px', day_separator_width: '1px' };
    const toolbar = { show: true, navigation: true };
    const between = (card: Card) => {
      const found: string[] = [];
      for (let each = all(card, '.summary-day')[0].nextElementSibling; each;) {
        if (each.matches('.summary-day')) break;
        found.push(`${each.className.split(' ')[0]} ${words(each)}`);
        each = each.nextElementSibling;
      }
      return found;
    };
    const plain = await mount({ ...rules, toolbar }, days);
    expect(between(plain)).toEqual(['month-separator Feb 2027']);
    const numbered = await mount({ ...rules, toolbar, show_week_numbers: 'iso' }, days);
    expect(between(numbered)).toEqual(['week-row-table 5 Feb 2027']);
  });

  it.each<[string, Record<string, unknown>, string[]]>([
    ['', {}, ['Jan 2027']],
    ['latest first', { event_order: 'latest_first' }, ['Jan 2027', 'Jan 2026']],
    ['page by page in a set height', { summary: { scroll: 'off' } }, ['Jan 2027']],
  ])('name the same month of the next year %s', async (_, agenda, expected) => {
    vi.setSystemTime(new Date('2026-01-30T08:00:00Z'));
    const days: Entry[] = [
      [ANNA, 'Piano', '2026-01-30', '2026-01-31'],
      [ANNA, 'Pool', '2027-01-01', '2027-01-02'],
    ];
    const card = await mount(
      {
        days_to_show: 340,
        ...(agenda.summary !== undefined && { card_height: '450px' }),
        agenda: { mode: 'summary', ...agenda },
      },
      days,
    );
    expect(all(card, '.summary-day')).toHaveLength(2);
    expect(labels(card)).toEqual(expected);
    // List goes by the month alone, as it always did.
    const list = await mount(
      {
        days_to_show: 340,
        month_separator_width: '1px',
        agenda: { mode: 'list', month_separator_label: true },
      },
      days,
    );
    expect(labels(list)).toEqual([]);
  });

  it('keep room before every number for what marks today', async () => {
    const kept = (card: Card) => all(card, '.summary-date.keeps-indicator').length;
    const dotted = await mount({ today_indicator: 'dot', ...EVERY });
    expect(kept(dotted)).toBe(7);
    expect(all(dotted, '.today-indicator-container')).toHaveLength(1);
    // The tile is drawn on the number, and without an indicator there is nothing to keep room for.
    expect(kept(await mount({ today_indicator: 'tile' }))).toBe(0);
    expect(kept(await mount({ today_indicator: false }))).toBe(0);
  });

  it('put the date above its items on a narrow card, and give up times before titles', async () => {
    const card = await mount(EVERY);
    const stacked = () => all(card, '.summary-day[data-stacked]').length;
    expect(stacked()).toBe(0);
    await resize(card, 160);
    expect(stacked()).toBe(7);
    // "+N" stands on the date's line there, so all of theirs is the snippets'.
    expect(drawn(card, 9)).toEqual(['A Now9:45 Team standup', '+3']);
    // 12em are 168px, and the date comes back beside its line only 8px past that.
    await resize(card, 172);
    expect(stacked()).toBe(7);
    await resize(card, 177);
    expect(stacked()).toBe(0);
    // At 160px "until 17:00", the day of the trip and a title don't fit: the day goes, not the time.
    await resize(card, 100);
    expect(lineOf(card, 13).getAttribute('data-bare')).toBe('days');
    expect(lineOf(card, 9).hasAttribute('data-bare')).toBe(false);
    // At 121px a title of 42px and what stands beside it don't fit with the time.
    await resize(card, 61);
    expect(lineOf(card, 9).getAttribute('data-bare')).toBe('times');
    expect(drawn(card, 9)).toHaveLength(2);
    await resize(card, 400);
    expect(all(card, '[data-bare], [data-stacked]')).toEqual([]);
  });

  it.each([
    ['rules', {}, ['.separator', '.month-separator']],
    ['rules and a week’s number', { show_week_numbers: 'iso' }, ['.separator', '.week-row-table']],
  ])('begin where their %s do, with the date above their items', async (_, weeks, lines) => {
    // From another month, so that the first day has its month's name.
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    const from = { start_date: '2026-12-09', day_separator_width: '1px' };
    const card = await mount({ ...EVERY, ...from, ...weeks });
    const START = /^(?:margin|padding)-inline(?:-start)?$/;
    const insets = declarations(cardStyles.cssText).filter(({ property }) => START.test(property));
    await resize(card, 160);
    expect(all(card, '.summary-day[data-stacked]')).toHaveLength(7);
    // A copy, as happy-dom goes on answering for a drawn cell as before its date moved.
    const days = all(card, '.content-container')[0].cloneNode(true) as HTMLElement;
    /** Where the last rule that reaches each of them has it start, a day's those of this form alone. */
    const starts = (selector: string) => [
      ...new Set(
        [...days.querySelectorAll(selector)].map((element) => {
          const isDay = element.matches('td');
          const reaches = (rule: string) =>
            element.matches(rule) && (!isDay || rule.includes('[data-stacked]'));
          const own = insets.filter(({ selectors }) => selectors.some(reaches));
          return own.pop()?.value.split(' ')[0];
        }),
      ),
    ];
    for (const each of [...lines, '.summary-day .date-column', '.summary-day .summary-cell']) {
      expect(starts(each), each).toEqual(['8px']);
    }
  });
});

describe('what a Summary measures', () => {
  /** The boxes read while something happens, those of the days' snippets apart. */
  async function reads(act: () => Promise<void>): Promise<{ snippets: number; all: number }> {
    const counted = { snippets: 0, all: 0 };
    const read = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.closest('.summary-day')) counted.all += 1;
      if (this.closest('.summary-snippet, .summary-more')) counted.snippets += 1;
      return read.call(this);
    };
    try {
      await act();
    } finally {
      Element.prototype.getBoundingClientRect = read;
    }
    return counted;
  }

  it.each([
    ['on every day of it', EVERY],
    ['once', {}],
  ])('is the card’s width where nothing changed, a trip %s', async (_what, config) => {
    const card = await mount(
      config,
      [...DAYS, [ANNA, 'Trip', '2026-12-09', '2026-12-12']],
      [
        pushed('p1', 'Renew passport', { due: '2026-12-10' }),
        pushed('p2', 'Water the plants', { due: '2026-12-10' }),
      ],
    );
    const again = async () => {
      card.requestUpdate();
      await settle([card]);
    };
    const before = lineOf(card, 10).outerHTML;
    vi.mocked(SummaryFit.planDay).mockClear();
    expect(await reads(again)).toEqual({ snippets: 0, all: 1 });
    expect(SummaryFit.planDay).not.toHaveBeenCalled();
    // Seven days' lines, and the card's width.
    const { snippets, all: boxes } = await reads(() => resize(card, 300));
    expect(snippets).toBe(0);
    expect(boxes).toBeLessThanOrEqual(8);
    expect(lineOf(card, 10).outerHTML).not.toBe(before);
  });

  it('is no snippet again where another width ends a line after another one', async () => {
    const card = await mount({ agenda: { mode: 'summary', summary: { lines: 2 } } }, [
      [ANNA, 'A fairly long appointment', '2026-12-10T08:00', '2026-12-10T09:00'],
      [BEN, 'Another long one after', '2026-12-10T12:00', '2026-12-10T13:00'],
      [ANNA, 'Piano', '2026-12-10T16:00', '2026-12-10T17:00'],
    ]);
    const ends = () =>
      [...lineOf(card, 10).querySelectorAll<HTMLElement>('.summary-snippet')].map(
        ({ style }) => style.marginInlineEnd !== '',
      );
    expect(ends()).toEqual([true, false, false]);
    for (const [line, after] of [
      [620, [false, true, false]],
      [400, [true, false, false]],
    ] as const) {
      await resize(card, line);
      expect(ends()).toEqual(after);
      const repaint = await reads(async () => {
        card.requestUpdate();
        await settle([card]);
      });
      expect(repaint).toEqual({ snippets: 0, all: 1 });
    }
  });

  it('is only what is new on the days, and everything in another configuration', async () => {
    const card = await mount();
    const starts = await reads(async () => {
      vi.setSystemTime(new Date('2026-12-09T14:30:00Z'));
      card.requestUpdate();
      await settle([card]);
    });
    expect(drawn(card, 9)[0]).toBe('B Now14:00 Dentist');
    // Its box and its title's.
    expect(starts.snippets).toBe(2);
    // A wider stripe takes room of every one, and changes no font.
    const count = all(card, '.summary-snippet').length;
    const whole = await reads(async () => {
      card.setConfig({
        type: 'custom:calendar-card-pro',
        profiles: [ANNA_ONLY, benWith({})],
        days_to_show: 7,
        agenda: { mode: 'summary' },
        vertical_line_width: '12px',
      });
      await settle([card]);
    });
    expect(all(card, '.summary-snippet')).toHaveLength(count);
    expect(whole.snippets).toBeGreaterThanOrEqual(2 * count);
  });
});

describe('a Summary’s "+N"', () => {
  /** The Day Panel the card asked for last, drawn as Home Assistant draws it. */
  async function panel(card: Card): Promise<ShadowRoot> {
    const { dialogTag, dialogParams } = dialogs[dialogs.length - 1];
    expect(dialogTag).toBe(DAY_PANEL_TAG);
    const element = document.createElement(DAY_PANEL_TAG) as Card;
    element.hass = card.hass;
    element.showDialog(dialogParams as DayPanelParams);
    document.body.append(element);
    for (let frame = 0; frame < 4; frame += 1) {
      vi.advanceTimersToNextFrame();
      await settle([card]);
    }
    return element.shadowRoot;
  }

  it('names what it counts, and opens the whole day, what has ended with it', async () => {
    const card = await mount();
    expect(spoken(more(card, 9))).toBe('+2 more, Wednesday, December 9, 1 of them ended');
    more(card, 9).click();
    await settle([card]);
    const titles = (await panel(card)).querySelectorAll('.event-title');
    expect([...titles].map(words)).toEqual(['Early run', 'Team standup', 'Dentist', 'Book club']);
  });

  it('counts events and to-dos apart', async () => {
    const card = await mount({}, DAYS, [
      pushed('p1', 'Renew passport', { due: '2026-12-10' }),
      pushed('p2', 'Order printer paper', { due: '2026-12-10' }),
      pushed('p3', 'Water the plants', { due: '2026-12-10' }),
    ]);
    expect(drawn(card, 10)).toEqual(['B Food waste', 'A 16:00 Piano', '+3']);
    expect(spoken(more(card, 10))).toBe('+3 more, 3 to-dos, Thursday, December 10');
  });

  it('leaves out what stands once on another day, which its panel lists', async () => {
    const holidays: Entry = [ANNA, 'Holidays', '2026-12-07', '2026-12-19'];
    const card = await mount({}, [holidays, ...DAYS]);
    expect(drawn(card, 10)).toEqual(['B Food waste', 'A 16:00 Piano']);
    expect(words(more(card, 9))).toBe('+2');
    await resize(card, 175);
    expect(words(more(card, 10))).toBe('+1');
    more(card, 10).click();
    expect((await panel(card)).textContent).toContain('Holidays');
  });

  it('is left alone by the card’s own tap', async () => {
    const card = await mount({ tap_action: { action: 'expand' } });
    more(card, 9).click();
    await settle([card]);
    expect(dialogs.map(({ dialogTag }) => dialogTag)).toEqual([DAY_PANEL_TAG]);
  });

  it.each([
    ['an event', 'book', '.search-ring', 'Book club'],
    ['a to-do', 'plants', '.todo-search-ring', 'Water the plants'],
  ])(
    'opens for %s a search picks that the line has no room for',
    async (_what, term, ring, title) => {
      // With no To-dos view and no sidebar, a picked to-do is shown on its day.
      const calendars = {
        views: ['agenda'],
        toolbar: { show: true, search: true, todos: false },
        todos: { sidebar: 'closed' },
      };
      const card = await mount(calendars, DAYS, [
        pushed('p1', 'Renew passport', { due: '2026-12-10' }),
        pushed('p2', 'Order printer paper', { due: '2026-12-10' }),
        pushed('p3', 'Water the plants', { due: '2026-12-10' }),
      ]);
      all(card, '.search-button')[0].click();
      await settle([card]);
      const { source } = dialogs[0].dialogParams as SearchPanelParams;
      const gone = source.attach({ changed: () => {}, close: () => {} });
      source.pick(source.find(term).groups[0].hits[0].row.id);
      gone();
      for (let frame = 0; frame < 4; frame += 1) {
        vi.advanceTimersToNextFrame();
        vi.advanceTimersByTime(1);
        await settle([card]);
      }
      const root = await panel(card);
      expect(words(root.querySelector(ring)!)).toContain(title);
      expect(root.activeElement?.closest(ring)).not.toBeNull();
      expect(all(card, ring).filter((each) => !each.hidden)).toEqual([]);
    },
  );

  it('gives its focus to the last snippet once the line has room for all', async () => {
    const card = await mount({}, DAYS.slice(4, 6));
    await resize(card, 230);
    expect(drawn(card, 10)).toEqual(['A 16:00 Piano', '+1']);
    more(card, 10).focus();
    expect(card.shadowRoot.activeElement).toBe(more(card, 10));
    await resize(card, 400);
    expect(words(card.shadowRoot.activeElement)).toBe('A 16:00 Piano');
  });
});

describe('today’s overdue mark', () => {
  const overdue = (count: number) =>
    Array.from({ length: count }, (_, at) =>
      pushed(`o${at}`, `Chore ${at}`, { due: '2026-12-07' }),
    );
  const EVENING = DAYS.slice(2, 4);
  const mark = (card: Card) => all(card, '.todo-entry-date')[0];

  it('stands on the day’s line before "+N", and not on its date', async () => {
    layout.line = 250;
    const card = await mount({}, EVENING, overdue(3));
    expect(all(card, '.todo-entry-date')).toHaveLength(1);
    expect(mark(card).closest('.date-column')).toBeNull();
    // The Tab stops' order as well.
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', '3 overdue3', '+1']);
    expect(spoken(mark(card))).toBe('3 overdue');
    expect(mark(card).nextElementSibling).toBe(more(card, 9));
  });

  it('has the events give way to it, and gives its room back once nothing is overdue', async () => {
    // 136 + 12 + 152 = 300, and the mark takes 48 more.
    layout.line = 330;
    const without = await mount({}, EVENING, [pushed('later', 'Later', { due: '2027-01-20' })]);
    expect(drawn(without, 9)).toEqual(['B 14:00 Dentist', 'A 19:00 Book club']);
    const card = await mount({}, EVENING, overdue(3));
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', '3 overdue3', '+1']);
    await resize(card, 349);
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', 'A 19:00 Book club', '3 overdue3']);
  });

  it('ends the last line where no "+N" is drawn, after the day’s last event, and is measured once', async () => {
    layout.line = 250;
    const lines = (count: number) => ({ agenda: { mode: 'summary', summary: { lines: count } } });
    const card = await mount(lines(2), EVENING, overdue(3));
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', 'A 19:00 Book club', '3 overdue3']);
    const marginsOf = (of: Card) =>
      [...lineOf(of, 9).querySelectorAll<HTMLElement>('.summary-snippet')].map(
        ({ style }) => Number.parseFloat(style.marginInlineEnd) || 0,
      );
    // The first line is filled up behind its event, 250 less half a pixel and the event's 136.
    expect(marginsOf(card)).toEqual([113.5, 0]);
    vi.mocked(SummaryFit.planDay).mockClear();
    card.requestUpdate();
    await settle([card]);
    expect(SummaryFit.planDay).not.toHaveBeenCalled();
    // On as many lines as it takes, one without room behind its event, 152 wide, is filled as well.
    const free = await mount(lines(0), EVENING, overdue(3));
    await resize(free, 190);
    expect(marginsOf(free)).toEqual([53.5, 37.5]);
  });

  it('follows what says that the day is over, which begins the line', async () => {
    const card = await mount({}, DAYS.slice(0, 1), overdue(2));
    expect(drawn(card, 9)).toEqual(['1 ended', '2 overdue2']);
  });

  it('stands before "+N" beside a date above its items, and under it without room there', async () => {
    layout.line = 110;
    const card = await mount({}, EVENING, overdue(3));
    expect(all(card, '[data-stacked]').length).toBeGreaterThan(0);
    // 50 + 6 + 36 + 12 + 36 = 140 of 170: beside "+N", 4px closer than the gap.
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', '3 overdue3', '+1']);
    expect(mark(card).style.insetInlineEnd).toBe('44px');
    expect(mark(card).hasAttribute('data-on-line')).toBe(false);
    await resize(card, 79);
    expect(mark(card).hasAttribute('data-on-line')).toBe(true);
    expect(mark(card).style.insetInlineEnd).toBe('');
    await resize(card, 400);
    expect(mark(card).hasAttribute('data-on-line')).toBe(false);
  });

  it('keeps the date’s row as tall as what stands beside the date', async () => {
    layout.line = 110;
    const card = await mount({ event_font_size: '44px' }, EVENING, overdue(3));
    const css = [...card.shadowRoot.adoptedStyleSheets]
      .flatMap((sheet: CSSStyleSheet) => [...sheet.cssRules])
      .map(({ cssText }) => cssText.replace(/\s+/g, ' '));
    const rule = (selector: string) => css.find((text) => text.startsWith(`${selector} {`)) ?? '';
    const today = '.summary-day[data-stacked]:has(.todo-entry-date)';
    // Both are out of the flow, so a strut of their height stands in the row, and the items below it.
    expect(rule(`${today} tr::before`)).toMatch(
      /float: left;.*block-size: calc\(2px \+ max\(24px, 1\.8em\)\)/,
    );
    expect(rule(`${today} .summary-cell`)).toContain('clear: both');
  });

  it('has "+N" follow it 4px closer than the gap on a line, as beside a date', async () => {
    const card = await mount({}, EVENING, overdue(3));
    const css = [...card.shadowRoot.adoptedStyleSheets]
      .flatMap((sheet: CSSStyleSheet) => [...sheet.cssRules])
      .map(({ cssText }) => cssText.replace(/\s+/g, ' '));
    const mores = css.filter((text) => text.startsWith('.summary-line > .todo-entry-date + '));
    expect(mores.map((text) => /margin-inline-start: ([^;]*);/.exec(text)?.[1])).toEqual([
      '-4px',
      // What stands before it instead begins the line.
      '0',
    ]);
  });

  it('opens the overdue to-dos, not the day', async () => {
    layout.line = 250;
    const card = await mount({}, EVENING, overdue(3));
    mark(card).click();
    await settle([card]);
    const [{ dialogTag, dialogParams }] = dialogs;
    expect(dialogTag).toBe(DAY_PANEL_TAG);
    expect((dialogParams as DayPanelParams).title).toBe('Overdue');
    expect(dialogs).toHaveLength(1);
  });
});

describe('a Summary’s snippets', () => {
  /** Thursday's one place between these, on a line too short for two. */
  async function onlyOne(entries: ReadonlyArray<Entry>, config = {}, day = 10): Promise<string> {
    const card = await mount(config, entries);
    await resize(card, 175);
    expect(drawn(card, day)).toHaveLength(2);
    return drawn(card, day)[0];
  }

  const HOLIDAYS: Entry = [ANNA, 'Holidays', '2026-12-07', '2026-12-18'];
  const WEEK_AWAY: Entry = [ANNA, 'Camp', '2026-12-08', '2026-12-15'];
  const WEEK = (more: number): Entry => [
    ANNA,
    'Week',
    '2026-12-09T12:00',
    `2026-12-16T12:0${more}`,
  ];
  const LAKE: Entry = [BEN, 'Lake', '2026-12-11T16:00', '2026-12-13T17:00'];
  const AWAY: Entry = [ANNA, 'Away', '2026-12-11T16:00', '2026-12-25T17:00'];
  const CALL: Entry = [ANNA, 'Call', '2026-12-13T15:00', '2026-12-13T16:00'];
  const LATE: Entry = [ANNA, 'Party', '2026-12-10T23:00', '2026-12-10T23:30'];
  const FRIDAY_BINS: Entry = [ANNA, 'Bins', '2026-12-11', '2026-12-12'];
  const SUNDAY_BINS: Entry = [BEN, 'Bins', '2026-12-13', '2026-12-14'];
  const PIANO: Entry = [ANNA, 'Piano', '2026-12-10T16:00', '2026-12-10T17:00'];
  const allDay = (title: string, rest?: Entry[4], calendar = BEN): Entry => [
    calendar,
    title,
    '2026-12-10',
    '2026-12-11',
    rest,
  ];

  it.each<readonly [string, Entry[4], boolean]>([
    ['whose year its description gives', { description: 'YEAR=1986' }, true],
    ['that repeats every year', { rrule: 'FREQ=YEARLY;INTERVAL=1' }, true],
    ['that says so as a calendar file does', { rrule: 'RRULE:FREQ=YEARLY;INTERVAL=1' }, true],
    ['that repeats every week, as the bins do', { rrule: 'FREQ=WEEKLY;BYDAY=TH' }, false],
    ['that says nothing of itself', {}, false],
  ])('keep the only place for an all-day event %s, or not', async (_what, rest, birthday) => {
    const entries = [allDay('Bins'), allDay('Mia', rest), PIANO];
    expect(await onlyOne(entries)).toMatch(birthday ? /^B Mia/ : /^A 16:00 Piano$/);
  });

  it.each<readonly [string, Record<string, unknown>]>([
    ['its calendar is private', { private: true }],
    ['its calendar replaces its title', { replace_with: 'Busy' }],
  ])('keep nothing for a birthday where %s', async (_what, options) => {
    const config = { profiles: [annaWith({}), benWith(options)] };
    const google = { [BEN]: { entity_id: BEN, platform: 'google', translation_key: 'birthdays' } };
    for (const [rest, entities] of [
      [{ rrule: 'FREQ=YEARLY' }, {}],
      [{ description: 'YEAR=1986' }, {}],
      [{}, google],
    ] as const) {
      const card = await mount(config, [allDay('Mia', rest), PIANO]);
      card.hass = { ...card.hass, entities };
      await resize(card, 175);
      expect(drawn(card, 10)[0]).toBe('A 16:00 Piano');
    }
  });

  it('keep it for what Google calls a birthday, never for a yearly trip', async () => {
    const mia = [allDay('Bins', {}, ANNA), allDay('Mia'), PIANO];
    const card = await mount({}, mia);
    await resize(card, 175);
    expect(drawn(card, 10)[0]).toBe('A 16:00 Piano');
    const birthdays = { entity_id: BEN, platform: 'google', translation_key: 'birthdays' };
    card.hass = { ...card.hass, entities: { [BEN]: birthdays } };
    await settle([card]);
    expect(drawn(card, 10)[0]).toBe('B Mia');

    const camp: Entry = [BEN, 'Camp', '2026-12-10', '2026-12-13', { rrule: 'FREQ=YEARLY' }];
    expect(await onlyOne([camp, PIANO], EVERY)).toBe('A 16:00 Piano');
    const once = await mount({}, [camp, PIANO]);
    await resize(once, 175);
    expect(drawn(once, 10)).toEqual(['A 16:00 Piano']);
  });

  it('keep it for the appointment that is on or comes next, whichever way the days run', async () => {
    const bins: Entry = [BEN, 'Bins', '2026-12-09', '2026-12-10'];
    const today = [bins, ...DAYS.slice(0, 4)];
    for (const event_order of ['earliest_first', 'latest_first']) {
      const config = { event_order, show_past_events: true };
      // The run is over at 10:00, and the standup too at 10:20.
      expect(await onlyOne(today, config, 9)).toBe('A Now9:45 Team standup');
      vi.setSystemTime(new Date('2026-12-09T10:20:00Z'));
      expect(await onlyOne(today, config, 9)).toBe('B 14:00 Dentist');
      vi.setSystemTime(NOW);
    }
  });

  it.each<readonly [string, ReadonlyArray<Entry>, number, string]>([
    // Eleven days, and seven.
    ['the bins before school holidays', [HOLIDAYS, allDay('Bins')], 10, 'B Bins'],
    ['a week away before the bins', [WEEK_AWAY, allDay('Bins')], 10, 'A Camp Day 3 of 7'],
    ['an evening after the bins and before school holidays', [HOLIDAYS, LATE], 10, 'A 23:00 Party'],
    ['school holidays where there is nothing else', [HOLIDAYS], 11, 'A Holidays Day 5 of 11'],
    // On Sunday the weekend is only still on; on Friday someone leaves.
    ['the call before the end of a weekend away', [LAKE, CALL], 13, 'A 15:00 Call'],
    ['a weekend’s start before the bins', [LAKE, FRIDAY_BINS], 11, 'B 16:00 Lake Day 1 of 3'],
    ['the bins before the start of two weeks away', [AWAY, FRIDAY_BINS], 11, 'A Bins'],
    // A week to the minute, over eight dates, and a minute more.
    [
      'a week away before the bins, from noon to noon',
      [WEEK(0), allDay('Bins')],
      10,
      'A Week Day 2 of 8',
    ],
    ['the bins before a minute more than a week', [WEEK(1), allDay('Bins')], 10, 'B Bins'],
    ['the bins before two weeks away', [AWAY, SUNDAY_BINS], 13, 'B Bins'],
  ])('keep the only place for %s', async (_what, entries, day, first) => {
    const card = await mount(EVERY, entries);
    await resize(card, 180);
    expect(drawn(card, day)[0]).toBe(first);
    expect(drawn(card, day)).toHaveLength(entries.length);
  });

  it('put school holidays behind the rest of the day, and cut nothing else for them', async () => {
    const card = await mount(
      EVERY,
      [HOLIDAYS, PIANO],
      [pushed('p1', 'Water the plants', { due: '2026-12-10' })],
    );
    await resize(card, 600);
    const day = ['AWater the plants', 'A 16:00 Piano', 'A Holidays Day 4 of 11'];
    expect(drawn(card, 10)).toEqual(day);
    // The two take 348px with "+N", and all three 484.
    await resize(card, 470);
    expect(drawn(card, 10)).toEqual([...day.slice(0, 2), '+1']);
    const titles = [...lineOf(card, 10).querySelectorAll<HTMLElement>('.month-line-title')];
    expect(titles.map(({ style }) => style.maxWidth)).toEqual(['', '', '']);
  });

  it('keep the day’s order whoever gets a place first', async () => {
    const lines = { agenda: { mode: 'summary', summary: { lines: 2 } } };
    const card = await mount(lines, [
      allDay('Bins'),
      allDay('Paper'),
      allDay('Mia', { rrule: 'FREQ=YEARLY' }),
      PIANO,
      [ANNA, 'Yoga', '2026-12-10T19:00', '2026-12-10T20:00'],
    ]);
    await resize(card, 175);
    // The birthday and the piano lesson are sure of theirs, and each stands where List has it.
    expect(drawn(card, 10)).toEqual(['B Bins', 'B Mia', 'A 16:00 Piano', '+2']);
  });

  it('keep a place for what is on now, ahead of what the day begins with', async () => {
    const card = await mount({}, [DAYS[1], [BEN, 'Food waste', '2026-12-09', '2026-12-10']]);
    expect(drawn(card, 9)).toEqual(['B Food waste', 'A Now9:45 Team standup']);
    await resize(card, 230);
    expect(drawn(card, 9)).toEqual(['A Now9:45 Team standup', '+1']);
  });

  it('are Tab stops in the order they are drawn, "+N" the last', async () => {
    const card = await mount({}, DAYS, [
      pushed('p1', 'Renew passport', { due: '2026-12-10' }),
      pushed('p2', 'Water the plants', { due: '2026-12-10' }),
    ]);
    const stops = [...lineOf(card, 10).querySelectorAll<HTMLElement>('*')].filter(
      (element) => !element.closest('[hidden]') && element.tabIndex >= 0,
    );
    expect(stops.map(words)).toEqual(['B Food waste', 'A 16:00 Piano', '+2']);
  });

  it('leave each title its own direction', async () => {
    const card = await mount(EVERY, DAYS, [pushed('p1', 'חידוש דרכון', { due: '2026-12-10' })]);
    const titles = all(card, '.month-line-title');
    expect(titles.length).toBeGreaterThan(8);
    expect(titles.map((title) => title.getAttribute('dir'))).toEqual(titles.map(() => 'auto'));
  });

  it('say a to-do’s time before its title, as they draw it', async () => {
    const todo = pushed('p1', 'Call the bank', { due: '2026-12-10T09:00:00+00:00' });
    const card = await mount({}, [], [todo]);
    const line = lineOf(card, 10).querySelector('.todo-line');
    expect(words(line!)).toBe('A9:00Call the bank');
    expect(spoken(line)).toMatch(/^To-do, 9:00, Call the bank/);
  });

  it('hand their focus to "+N" where a line has room for none of them', async () => {
    const card = await mount();
    const standup = lineOf(card, 9).querySelector<HTMLElement>('.summary-snippet')!;
    standup.focus();
    // Too short for the least of a title and what stands beside it.
    await resize(card, 10);
    expect(drawn(card, 9)).toEqual(['4 items']);
    expect(card.shadowRoot.activeElement).toBe(more(card, 9));
  });

  it('open what they stand for, and keep their place while they have the focus', async () => {
    const card = await mount();
    const dentist = lineOf(card, 9).querySelectorAll<HTMLElement>('.summary-snippet')[1];
    dentist.focus();
    // Room for one: what has the focus, before what is on now.
    await resize(card, 250);
    expect(drawn(card, 9)).toEqual(['B 14:00 Dentist', '+3']);
    expect(card.shadowRoot.activeElement).toBe(dentist);

    const enter = { key: 'Enter', bubbles: true, composed: true, cancelable: true };
    dentist.dispatchEvent(new KeyboardEvent('keydown', enter));
    dentist.dispatchEvent(new KeyboardEvent('keyup', enter));
    await vi.advanceTimersByTimeAsync(350);
    expect(dialogs.map(({ dialogTag }) => dialogTag)).toEqual([EVENT_POPOVER_TAG]);
  });

  it('say in full what a pill draws without words', async () => {
    const card = await mount(EVERY);
    const name = (day: number) => spoken(lineOf(card, day).querySelector('.allday-title-pill'));
    expect(name(10)).toBe('All day, Food waste, Ben');
    expect(name(12)).toBe('Weekend at the lake, Day 2 of 3, Ben');
  });
});

describe('what a Summary leaves to List', () => {
  it('draws its day numbers at 20px where nobody says a size', async () => {
    const size = async (config: Record<string, unknown>) =>
      (await mount(config)).effectiveConfig.day_font_size;
    expect(await size({})).toBe('20px');
    expect(await size({ day_font_size: '2em' })).toBe('2em');
    expect(await size({ agenda: { mode: 'summary', summary: { day_font_size: '30px' } } })).toBe(
      '30px',
    );
    expect(await size({ agenda: { mode: 'list' } })).toBe('26px');
  });

  it('reads no forecast, no lanes, no day line, no countdown and no compact limits', async () => {
    const card = await mount({
      weather_entity: 'weather.home',
      lanes: true,
      day_line: true,
      compact_events_to_show: 1,
      compact_card_height: '100px',
      show_countdown: true,
      agenda: { mode: 'summary', weather: { position: 'both' } },
    });
    const { effectiveConfig } = card;
    expect(['lanes', 'day_line', 'show_countdown'].map((key) => effectiveConfig[key])).toEqual([
      false,
      false,
      false,
    ]);
    expect(effectiveConfig.compact_events_to_show ?? null).toBeNull();
    expect(effectiveConfig.weather.position).toBe('none');
    expect(all(card, '.weather, .lane-matrix, .time-countdown')).toEqual([]);
    expect(drawn(card, 10)).toHaveLength(2);
  });

  it('draws a List again once the card says so', async () => {
    const card = await mount();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      profiles: [ANNA_ONLY],
      agenda: { mode: 'list' },
    });
    await settle([card]);
    expect(all(card, '.summary-line')).toEqual([]);
    expect(all(card, '.event-title').length).toBeGreaterThan(2);
  });
});
