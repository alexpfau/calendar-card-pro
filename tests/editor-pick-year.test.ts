/**
 * Pick From Preview over Year (backlog item 777), whose file the card fetches: what Year draws is
 * mapped part by part (`src/rendering/editor/pick.ts`), as `editor-pick-map.test.ts` holds the other
 * layouts to it, in each of its modes.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import { PAGES } from '../src/rendering/editor/pages';
import { PICK_CATCH_ALLS, PICK_PARTS } from '../src/rendering/editor/pick';
import { partOn, sourceOf } from '../src/rendering/editor/views/pick';
import * as EventUtils from '../src/utils/events';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';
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

const WIDTH = 1100;
const day = (summary: string, start: string, end: string) => ({
  summary,
  start: { date: start },
  end: { date: end },
});
const office = (at: number) => {
  const on = (more: number) =>
    new Date(Date.UTC(2027, 7, 3 + at * 5 + more)).toISOString().slice(0, 10);
  return day('Office', on(0), on(1));
};
const EVENTS: Record<string, unknown[]> = {
  'calendar.anna': [
    day('Trip', '2027-01-15', '2027-01-29'),
    day('Coast', '2027-01-16', '2027-01-27'),
    day('Lake', '2027-01-17', '2027-01-28'),
    day('Hills', '2027-01-18', '2027-01-26'),
    day('City', '2027-01-19', '2027-01-25'),
    day('Birthday', '2027-03-02', '2027-03-03'),
  ],
  'calendar.break': [day('Winter Break', '2027-02-01', '2027-02-13')],
  'calendar.ben': [
    // More often than once a month, so it repeats: its icon stands for it, and its name where alone.
    ...Array.from({ length: 14 }, (_, at) => office(at)),

    day('Camp', '2027-06-07', '2027-06-12'),
    day('Fair', '2027-03-02', '2027-03-03'),
  ],
};
const observers: Array<(entries: unknown[]) => void> = [];
class Observer {
  constructor(callback: (entries: unknown[]) => void) {
    observers.push(callback);
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
const originalObserver = globalThis.ResizeObserver;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 10) });
  vi.stubGlobal('localStorage', memoryStorage());
  globalThis.ResizeObserver = Observer as unknown as typeof ResizeObserver;
  EventUtils.clearPageStore();
  setYearImporter((async () => ({
    STAMP: 'YEAR_STAMP',
    install: () => YearFile,
  })) as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(() => {
  document.body.replaceChildren();
  observers.length = 0;
  globalThis.ResizeObserver = originalObserver;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** The card in one of Year's modes, wide enough for each. */
async function mount(mode: string): Promise<HTMLElement> {
  const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
    setConfig(config: unknown): void;
    hass: Types.Hass;
    hasUpdated: boolean;
    updateComplete: Promise<boolean>;
  };
  Object.defineProperty(card, 'offsetWidth', { get: () => WIDTH });
  card.setConfig({
    config_version: 8,
    profiles: [
      { id: 'anna', color: '#1e88e5', calendars: ['calendar.anna'] },
      { id: 'ben', color: '#43a047', avatar: '🎒', calendars: ['calendar.ben'] },
      { id: 'break', calendars: [{ entity: 'calendar.break', day_tint: true }] },
    ],
    view: 'year',
    year: { mode, max_rows: 2, months: 4, show_countdown: true, show_countdown_allday: true },
    toolbar: { show: false },
  });
  card.hass = {
    states: {},
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: {},
    themes: { darkMode: false },
    entities: {},
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    localize: (key: string) => key,
    callApi: (_: string, path: string) =>
      Promise.resolve(EVENTS[/calendars\/([^?]*)/.exec(path)![1]]),
  } as unknown as Types.Hass;
  document.body.append(card);
  const settle = async () => {
    for (let at = 0; at < 4; at++) {
      await vi.advanceTimersByTimeAsync(20);
      if (card.hasUpdated) await card.updateComplete;
    }
  };
  await settle();
  for (const observer of [...observers]) observer([{ contentRect: { width: WIDTH } }]);
  await vi.advanceTimersByTimeAsync(500);
  await settle();
  return card;
}

const pathOf = (element: Element): Element[] => {
  const path: Element[] = [];
  for (let node: Node | null = element; node instanceof Element; node = node.parentNode) {
    path.push(node);
  }
  return path;
};
const OF_YEAR = PICK_PARTS.filter(
  ([, target]) => 'source' in target || ('page' in target && target.page === 'year'),
);

it('leads from every part of Year to its page, or to the calendar an event is from', async () => {
  const matched = new Set<string>();
  const stray: string[] = [];
  const from: Record<string, Set<string | undefined>> = {};
  for (const mode of ['planner', 'month_columns', 'dates']) {
    const card = await mount(mode);
    const root = card.shadowRoot!;
    for (const [selectors] of OF_YEAR) {
      for (const each of selectors.split(', ')) if (root.querySelector(each)) matched.add(each);
    }
    from[mode] = new Set();
    for (const element of root.querySelectorAll('.year-planner *, .year-columns *, .year-list *')) {
      if (element.children.length > 0 || element.closest('svg, style')) continue;
      const part = partOn(pathOf(element), card);
      const name = `${mode}: ${[element.localName, ...element.classList].join('.')}`;
      const isYears = part && OF_YEAR.some(([, target]) => target === part.target);
      if (!isYears || PICK_CATCH_ALLS.has(part.element.className)) stray.push(name);
      else if ('source' in part.target) from[mode].add(sourceOf(part.element));
    }
    card.remove();
  }
  expect(stray).toEqual([]);
  const all = OF_YEAR.flatMap(([selectors]) => selectors.split(', '));
  expect(all.filter((each) => !matched.has(each))).toEqual([]);
  for (const mode of Object.keys(from)) {
    expect([...from[mode]], mode).toEqual(
      expect.arrayContaining(['calendar.anna', 'calendar.ben']),
    );
  }
});

it('names headings and settings Year’s page has', () => {
  const page = PAGES.find(({ id }) => id === 'year')!;
  for (const [selector, target] of OF_YEAR) {
    if (!('page' in target)) continue;
    const heading = page.headings.find(({ key }) => key === target.heading);
    expect(heading, selector).toBeDefined();
    if (target.field) expect(heading!.fields.map(([id]) => id)).toContain(target.field);
  }
});
