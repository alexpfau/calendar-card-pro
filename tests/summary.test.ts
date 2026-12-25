/**
 * Agenda's Summary on the real card (backlog item 769): what its days say in short lines, what "+N"
 * counts and opens, and what the card leaves to List. The widths are `helpers/summary-geometry.ts`'s,
 * and how a line shares its room is `summary-fit.test.ts`'s. Every name is invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { type SummaryLayout, layOutSummary } from './helpers/summary-geometry';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG, type DayPanelParams } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import type { SearchPanelParams } from '../src/rendering/search-panel';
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
  it('say each day in one line of snippets and count the rest', async () => {
    const card = await mount();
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
    const card = await mount();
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
    const shown = all(card, '.summary-day').map((table) => {
      const day = words(table.querySelector('.day')!);
      return [day, ...drawn(card, Number(day))].join(' ');
    });
    expect(shown).toEqual(days);
  });

  it('have a trip on every day it covers, whatever the card or its calendar says of List', async () => {
    const trip: Entry = [BEN, 'Ski trip', '2026-12-10', '2026-12-13'];
    const days = ['Day 1 of 3', 'Day 2 of 3', 'Day 3 of 3'].map((day) => [`B Ski trip ${day}`]);
    const shown = (card: Card) => [10, 11, 12].map((day) => drawn(card, day));
    expect(shown(await mount({ split_multiday_events: false }, [trip]))).toEqual(days);
    const profiles = [ANNA_ONLY, benWith({ split_multiday_events: false })];
    expect(shown(await mount({ profiles }, [trip]))).toEqual(days);
    // Day Cards beside it still go by the option.
    const cards = await mount(
      {
        agenda: { mode: 'day_cards', modes: ['day_cards', 'summary'] },
        split_multiday_events: false,
      },
      [trip],
    );
    deliverWidth(cards, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([cards]);
    expect(cards.effectiveView).toBe('column');
    const holding = (cards.groupedEvents as Types.EventsByDay[]).filter(({ events }) =>
      events.some(({ summary }) => summary === 'Ski trip'),
    );
    expect(holding).toHaveLength(1);
  });

  it('name a month on its first day, and the first day’s unless a heading does', async () => {
    vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
    const days: Entry[] = [
      [ANNA, 'Gym', '2026-12-30T18:00', '2026-12-30T19:00'],
      [ANNA, 'Dinner', '2026-12-31T18:00', '2026-12-31T19:00'],
      [ANNA, 'Brunch', '2027-01-02T11:00', '2027-01-02T12:00'],
      [ANNA, 'Piano', '2027-01-03T11:00', '2027-01-03T12:00'],
    ];
    const named = (card: Card) =>
      all(card, '.summary-date.names-month').map((date) => words(date).toUpperCase());
    expect(named(await mount({}, days))).toEqual(['WED 30 DEC', 'SAT 2 JAN']);
    const headed = await mount({ toolbar: { show: true, navigation: true } }, days);
    expect(named(headed)).toEqual(['SAT 2 JAN']);
    // Said with every date, drawn or not.
    expect(all(headed, '.summary-date').map((date) => words(date).toUpperCase())).toEqual([
      'WED 30 DEC',
      'THU 31 DEC',
      'SAT 2 JAN',
      'SUN 3 JAN',
    ]);
    const without = await mount({ show_month: false }, days);
    expect(all(without, '.summary-date .month')).toEqual([]);
  });

  it('name no month where the card shows none', async () => {
    const card = await mount({ show_month: false });
    expect(all(card, '.names-month, .summary-date .month')).toEqual([]);
    expect(all(card, '.summary-date')[0].dataset.months).toBe('');
  });

  it('keep room before every number for what marks today', async () => {
    const kept = (card: Card) => all(card, '.summary-date.keeps-indicator').length;
    const dotted = await mount({ today_indicator: 'dot' });
    expect(kept(dotted)).toBe(7);
    expect(all(dotted, '.today-indicator-container')).toHaveLength(1);
    // The tile is drawn on the number, and without an indicator there is nothing to keep room for.
    expect(kept(await mount({ today_indicator: 'tile' }))).toBe(0);
    expect(kept(await mount({ today_indicator: false }))).toBe(0);
  });

  it('put the date above its items on a narrow card, and give up times before titles', async () => {
    const card = await mount();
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

  it('is the card’s width where nothing changed, and each line’s at another', async () => {
    const card = await mount({}, DAYS, [
      pushed('p1', 'Renew passport', { due: '2026-12-10' }),
      pushed('p2', 'Water the plants', { due: '2026-12-10' }),
    ]);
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
    expect(await onlyOne([camp, PIANO])).toBe('A 16:00 Piano');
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
    const card = await mount({}, entries);
    await resize(card, 180);
    expect(drawn(card, day)[0]).toBe(first);
    expect(drawn(card, day)).toHaveLength(entries.length);
  });

  it('put school holidays behind the rest of the day, and cut nothing else for them', async () => {
    const card = await mount(
      {},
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
    const card = await mount({}, DAYS, [pushed('p1', 'חידוש דרכון', { due: '2026-12-10' })]);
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
    const card = await mount();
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
