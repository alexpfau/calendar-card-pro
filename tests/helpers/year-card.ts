/**
 * A card drawing Year with a year of events, in any of its modes, for tests of what stands in it.
 */
import { afterEach, beforeEach, vi } from 'vitest';

import type * as Types from '../../src/config/types';
import * as EventUtils from '../../src/utils/events';
import { setYearImporter } from '../../src/utils/year-loader';
import * as YearFile from '../../src/year/index';
import { memoryStorage } from '../memory-storage';
import '../../src/calendar-card-pro';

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

/** Fakes what the card needs around it, for every test of the file. */
export function withYearCards(): void {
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
}

interface YearOptions {
  /** Whether Home Assistant shows the card as a preview, where no event can be pressed. */
  readonly preview?: boolean;
  /** Options of Anna's calendar. */
  readonly calendar?: Readonly<Record<string, unknown>>;
  /** What each calendar holds, in place of {@link EVENTS}. */
  readonly events?: Readonly<Record<string, ReadonlyArray<unknown>>>;
  /** More of the card's `year` options. */
  readonly year?: Readonly<Record<string, unknown>>;
}

/** The card in one of Year's modes, wide enough for each. */
export async function mountYear(
  mode: string,
  { preview = false, calendar = {}, events = EVENTS, year = {} }: YearOptions = {},
): Promise<HTMLElement> {
  const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
    preview?: boolean;
    setConfig(config: unknown): void;
    hass: Types.Hass;
    hasUpdated: boolean;
    updateComplete: Promise<boolean>;
  };
  Object.defineProperty(card, 'offsetWidth', { get: () => WIDTH });
  card.preview = preview;
  card.setConfig({
    config_version: 8,
    profiles: [
      { id: 'anna', color: '#1e88e5', calendars: [{ entity: 'calendar.anna', ...calendar }] },
      { id: 'ben', color: '#43a047', avatar: '🎒', calendars: ['calendar.ben'] },
      { id: 'break', calendars: [{ entity: 'calendar.break', day_tint: true }] },
    ],
    view: 'year',
    year: {
      mode,
      max_rows: 2,
      months: 4,
      show_countdown: true,
      show_countdown_allday: true,
      ...year,
    },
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
      Promise.resolve(events[/calendars\/([^?]*)/.exec(path)![1]] ?? []),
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
