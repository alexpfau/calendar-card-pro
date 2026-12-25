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

/** `[calendar, title, start, end]`, all-day where a start has no time. */
type Entry = readonly [string, string, string, string];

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
          .map(([, summary, start, end], index) => ({
            uid: `e${index}`,
            summary,
            start: at(start),
            end: at(end),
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
        profiles: [
          { id: 'anna', name: 'Anna', calendars: [ANNA] },
          { id: 'ben', name: 'Ben', calendars: [{ entity: BEN, private: true }] },
        ],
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
    expect(drawn(card, 10)).toEqual(['B Food waste', 'ARenew passport', '+3']);
    expect(spoken(more(card, 10))).toBe('+3 more, 1 event, 2 to-dos, Thursday, December 10');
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
    expect(drawn(card, 10)).toEqual(['B Food waste', '+1']);
    more(card, 10).focus();
    expect(card.shadowRoot.activeElement).toBe(more(card, 10));
    await resize(card, 400);
    expect(words(card.shadowRoot.activeElement)).toBe('A 16:00 Piano');
  });
});

describe('a Summary’s snippets', () => {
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
      profiles: [{ id: 'anna', name: 'Anna', calendars: [ANNA] }],
      agenda: { mode: 'list' },
    });
    await settle([card]);
    expect(all(card, '.summary-line')).toEqual([]);
    expect(all(card, '.event-title').length).toBeGreaterThan(2);
  });
});
