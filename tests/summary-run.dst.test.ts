/**
 * A Summary that scrolls on through the days, across a change of the clocks: each day is there once and
 * none is left out, forward and back, in loads that begin or end on the day the clocks change as well.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, resetSize, size, topOf } from './helpers/summary-run-layout';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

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

interface Card extends HTMLElement {
  setConfig(config: unknown): void;
  hass: unknown;
  readonly updateComplete: Promise<boolean>;
}

const pad = (part: number) => String(part).padStart(2, '0');
const keyOf = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/** The dates between two, told by the calendar alone. */
function datesFrom(first: string, count: number): string[] {
  const start = Date.parse(`${first}T00:00Z`);
  return Array.from({ length: count }, (_, at) =>
    new Date(start + at * 86_400_000).toISOString().slice(0, 10),
  );
}

/** The days of 2026 the clocks change on. */
const CHANGES = datesFrom('2026-01-01', 365).filter((date) => {
  const [year, month, day] = date.split('-').map(Number);
  const offset = (on: number) => new Date(year, month - 1, on).getTimezoneOffset();
  return offset(day) !== offset(day + 1);
});

const hass = () => ({
  states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
  connection: {
    connected: true,
    subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    subscribeEvents: async () => () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
  locale: { language: 'en' },
  language: 'en',
  callApi: async (_method: string, path: string) => {
    const query = new URLSearchParams(path.split('?')[1]);
    const [from, to] = [new Date(query.get('start')!), new Date(query.get('end')!)];
    // One event an hour before midnight on every day, which a day counted as 24 hours puts on another.
    return datesFrom(keyOf(from), 1 + Math.ceil((+to - +from) / 86_400_000)).flatMap((date) => {
      const [year, month, day] = date.split('-').map(Number);
      const start = new Date(year, month - 1, day, 22, 30);
      const end = new Date(year, month - 1, day, 23, 15);
      if (end <= from || start >= to) return [];
      const [dateTime, until] = [start.toISOString(), end.toISOString()];
      return [{ summary: date, uid: date, start: { dateTime }, end: { dateTime: until } }];
    });
  },
  localize: (key: string) => key,
});

async function settle(card: Card, ms = 0): Promise<void> {
  for (let round = 0; round < 12; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
  if (ms === 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle(card);
}

const area = (card: Card) => card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;

/** The days drawn that are in view, each with the titles it has. */
const inView = (card: Card): Array<readonly [string, string]> =>
  [...area(card).querySelectorAll<HTMLElement>('.days-part')].flatMap((part) => {
    const top = topOf(part) - area(card).scrollTop;
    const titles = [...part.querySelectorAll('.summary-snippet')].map(
      (each) => /\d{4}-\d{2}-\d{2}/.exec(each.textContent!)?.[0],
    );
    return top > -1 && top < size.area - 1 ? [[part.dataset.day!, titles.join()] as const] : [];
  });

let restore = () => {};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  resetSize();
  localStorage.clear();
  EventUtils.clearPageStore();
  restore = layOut();
});

afterEach(() => {
  document.body.replaceChildren();
  restore();
  vi.useRealTimers();
});

describe('a Summary scrolled across a change of the clocks', () => {
  it('has two of them to go across', () => {
    expect(CHANGES).toHaveLength(2);
    const offsets = [0, 6].map((month) => new Date(2026, month, 15).getTimezoneOffset());
    expect(offsets[0]).not.toBe(offsets[1]);
  });

  it.each([
    ['on, over the first', 1, 0],
    ['on, over the second', 1, 1],
    ['back, over the first', -1, 0],
    ['back, over the second', -1, 1],
  ] as const)('has each day once, %s', async (_name, direction, nth) => {
    const change = CHANGES[nth];
    const [year, month, day] = change.split('-').map(Number);
    vi.setSystemTime(new Date(year, month - 1, day - 3 * direction, 6));
    const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro-dev',
      config_version: 8,
      profiles: [{ calendars: ['calendar.anna'] }],
      view: 'agenda',
      agenda: { mode: 'summary' },
      // A page that ends or begins with the day of the change.
      days_to_show: 4,
      card_height: '500px',
      toolbar: { show: true },
    });
    card.hass = hass();
    document.body.append(card);
    await settle(card, 5);
    // The days beside those in view are asked for as somebody comes.
    card.shadowRoot!.querySelector('ha-card')!.dispatchEvent(new Event('pointerenter'));
    await settle(card, 60);
    const seen = new Set(inView(card).map(([date]) => date));
    for (let round = 0; round < 4; round += 1) {
      area(card).scrollTop += direction * 8 * size.day;
      area(card).dispatchEvent(new Event('scroll'));
      await settle(card, 220);
      for (const [date, titles] of inView(card)) {
        expect(titles).toBe(date);
        seen.add(date);
      }
    }
    const dates = [...seen].sort();
    expect(dates).toEqual(datesFrom(dates[0], dates.length));
    expect(dates.length).toBeGreaterThan(30);
    expect(dates).toContain(change);
  });
});
