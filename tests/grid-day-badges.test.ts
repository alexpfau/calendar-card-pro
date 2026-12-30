/**
 * Grid's Day draws its date without the date's weather and week number (backlog items 1054 and 1057):
 * over lanes they would read as the first lane's, and without lanes, under the week row, they took a
 * row of their own for two small badges. Both the date's own header, where the card turns no days,
 * and the week row's undated place, where it does, leave them out, with lanes and without; Several
 * Days keeps them, and so do a day opened over Day and an event's own weather.
 *
 * The forecasts arrive through the fake `weather/subscribe_forecast` stream, so a badge left out
 * here is one the card had the data for.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Card, ENTITY, RecordingResizeObserver, flush, mount } from './helpers/weather-card';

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

const original = globalThis.ResizeObserver;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  document.body.replaceChildren();
  globalThis.ResizeObserver = original;
  vi.useRealTimers();
});

/** Grid's Day with the date's weather, an event's, and the week number. */
const day = (lanes: boolean, turns: boolean) => ({
  config_version: 8,
  view: 'time_grid',
  entities: [
    { entity: 'calendar.anna', lane: 'Anna' },
    { entity: 'calendar.ben', lane: 'Ben' },
  ],
  weather: { entity: ENTITY, position: 'both' },
  show_week_numbers: 'iso',
  show_current_week_number: true,
  time_grid: { mode: 'day', lanes },
  toolbar: turns ? { show: true, navigation: true } : { show: false },
});

const badges = (card: Card) => {
  const head = card.shadowRoot!.querySelector('.grid-head')!;
  return {
    lanes: card.shadowRoot!.querySelectorAll('.grid-lane-heads .lane-header, .lane-header').length,
    weather: head.querySelectorAll('.weather').length,
    week: head.querySelectorAll('.week-number').length,
    event: card.shadowRoot!.querySelectorAll('.event-weather').length,
  };
};

describe("the date of Grid's Day", () => {
  it.each([
    ['where the card turns its days', true],
    ['where it turns none', false],
  ])('draws no weather or week number, with lanes or without, %s', async (_name, turns) => {
    // The control: Several Days, the same calendars and forecast, draws both over its dates.
    const several = badges(
      (await mount({ ...day(false, turns), time_grid: { mode: 'days', lanes: false } }, 900)).card,
    );
    expect(several.weather).toBeGreaterThan(0);
    expect(several.week).toBeGreaterThan(0);

    const plainCard = (await mount(day(false, turns), 900)).card;
    const plain = badges(plainCard);
    expect(plain.lanes).toBe(0);
    expect(plainCard.shadowRoot!.querySelectorAll('.week-row').length).toBe(turns ? 1 : 0);
    expect(plainCard.shadowRoot!.querySelectorAll('.grid-day-undated').length).toBe(turns ? 1 : 0);
    expect([plain.weather, plain.week]).toEqual([0, 0]);
    expect(plain.event).toBeGreaterThan(0);

    const card = (await mount(day(true, turns), 900)).card;
    const laned = badges(card);
    expect(laned.lanes).toBeGreaterThan(1);
    // Where the days turn, the week row says the date and its place under it is undated.
    expect(card.shadowRoot!.querySelectorAll('.week-row').length).toBe(turns ? 1 : 0);
    expect(card.shadowRoot!.querySelectorAll('.grid-day-undated').length).toBe(turns ? 1 : 0);
    expect([laned.weather, laned.week]).toEqual([0, 0]);
    // An event's own weather is the event's, and stays.
    expect(laned.event).toBe(plain.event);
  });
  it.each([
    ['where the card turns its days', true],
    ['where it turns none', false],
  ])('draws neither over the one lane left in view, %s', async (_name, turns) => {
    const base = day(true, turns);
    const card = (
      await mount(
        {
          ...base,
          entities: [base.entities[0], { ...base.entities[1], hidden_by_default: true }],
          // A toolbar holds the filter that hides by default, with or without its arrows.
          toolbar: { show: true, navigation: turns },
        },
        900,
      )
    ).card;
    const laned = badges(card);
    expect(laned.lanes).toBe(1);
    // Turning, the date stands under the week row; not, in its own header.
    expect(card.shadowRoot!.querySelectorAll('.week-row').length).toBe(turns ? 1 : 0);
    expect([laned.weather, laned.week]).toEqual([0, 0]);
  });

  it.each([
    ['without lanes', false],
    ['over lanes', true],
  ])("keeps them on a day opened over Day, %s, which is the opened day's", async (_name, lanes) => {
    const { card } = await mount(
      { ...day(lanes, false), day_tap_action: { action: 'open-day' } },
      900,
    );
    const opener = card as unknown as {
      _day: { openDay(day: Date): void; dayIsOpen: boolean };
      updateComplete: Promise<unknown>;
    };
    opener._day.openDay(new Date(2026, 5, 18));
    await opener.updateComplete;
    await flush();
    await opener.updateComplete;

    expect(opener._day.dayIsOpen).toBe(true);
    const opened = badges(card);
    expect([opened.weather > 0, opened.week]).toEqual([true, 1]);
  });

  it('keeps them in Several Days over lanes that shows one day, which is not Day', async () => {
    const { card } = await mount(
      {
        ...day(true, true),
        time_grid: { mode: 'days', lanes: true, show_empty_days: false },
      },
      900,
    );
    // One day with events, so Several Days draws a single column.
    card.events = card.events.slice(0, 1);
    (card as unknown as HTMLElement & { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;
    await flush();
    await card.updateComplete;

    expect(card.shadowRoot!.querySelectorAll('.grid-day-header').length).toBe(1);
    const several = badges(card);
    expect(several.lanes).toBeGreaterThan(1);
    expect([several.weather > 0, several.week]).toEqual([true, 1]);
  });
});
