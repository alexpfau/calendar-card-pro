/**
 * A day of Grid whose columns and fonts are given their sizes, as `grid-overflow-strip.test.ts` and
 * its sweep's files, `grid-overflow-strip-sweep-<n>.test.ts`, draw it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { shardIndices, shardOf } from './file-shards';
import type * as Types from '../../src/config/types';
import { FROZEN_NOW } from '../fixtures';
import '../../src/calendar-card-pro';

/** The card, as far as these tests drive it. */
export interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
  requestUpdate(): void;
}

/** An event on June 18, by its times. */
export const event = (summary: string, start: string, end: string): Types.CalendarEventData => ({
  summary,
  start: { dateTime: `2026-06-18T${start}:00Z` },
  end: { dateTime: `2026-06-18T${end}:00Z` },
});

/** Freezes the clock before each test, and takes every card and stub away after it. */
export function useOverflowDay(): void {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
}

/** How large a day column is, an hour in it, and a title's font. */
export interface Sizes {
  day: number;
  hour: number;
  title: number;
}

/** Gives every day column its size and every font its own, as the page would. */
export const layOut = (sizes: Sizes, timeFont = () => 12) => {
  const own = (name: 'clientWidth' | 'clientHeight', of: () => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('grid-day-body') ? of() : 0;
    });
  own('clientWidth', () => sizes.day);
  own('clientHeight', () => 24 * sizes.hour);
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = computed(element, pseudo);
    const font = element.matches('.grid-scale-probe, .event-title') ? sizes.title : timeFont();
    return new Proxy(style, {
      get: (of, key) =>
        key === 'fontSize' ? `${font}px` : Reflect.get(of, key, of as unknown as object),
    });
  });
};

const PEOPLE = ['anna', 'ben', 'clara'];

/** A day of Grid whose people have an avatar or none, and how often it draws. */
export const mountDay = async (
  events: Record<string, Types.CalendarEventData[]>,
  avatars: string,
  time_grid: Record<string, unknown> = {},
  options: Record<string, unknown> = {},
) => {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    view: 'grid',
    start_date: '2026-06-18',
    days_to_show: 1,
    profiles: PEOPLE.map((name, index) => ({
      name,
      avatar: avatars[index] === 'A' ? 'A' : 'none',
      calendars: [`calendar.${name}`],
    })),
    time_grid,
    ...options,
  });
  card.hass = {
    states: {},
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn((_: string, path: string) =>
      Promise.resolve(events[/calendar\.(\w+)/.exec(path)![1]] ?? []),
    ),
    callService: vi.fn(),
  } as unknown as Types.Hass;
  const render = vi.spyOn(card as unknown as { render(): unknown }, 'render');
  document.body.appendChild(card);
  const inner = card as unknown as {
    _grid: { syncScales(): void };
    updateEvents(mode: string): Promise<void>;
  };
  /** Draws until nothing asks for another, and says how often that was; -1 for without end. */
  const settle = async () => {
    const from = render.mock.calls.length;
    for (let round = 0; round < 12; round++) {
      const before = render.mock.calls.length;
      await vi.advanceTimersByTimeAsync(20);
      await card.updateComplete;
      if (render.mock.calls.length === before) return before - from;
    }
    return -1;
  };
  const root = () => card.shadowRoot!;
  const shown = () => ({
    titles: [...root().querySelectorAll('.grid-event .event-title')].map((title) =>
      title.textContent!.trim(),
    ),
    counts: [...root().querySelectorAll('.grid-event-overflow-label')].map((label) =>
      label.textContent!.trim(),
    ),
  });
  await settle();
  return { card, root, settle, shown, inner };
};

/** The sweep's files: `grid-overflow-strip-sweep-<n>.test.ts`. */
export const SWEEP_PREFIX = 'grid-overflow-strip-sweep';

/** How many files the sweep takes. */
export const SWEEP_SHARDS = 4;

/** Every card the sweep draws: who of the three has an avatar, and the titles' size in pixels. */
export const SWEEP_CARDS: ReadonlyArray<{ readonly avatars: string; readonly title: number }> = [
  'AAA',
  'A--',
  '-A-',
  '---',
].flatMap((avatars) => [14, 22].map((title) => ({ avatars, title })));

/**
 * Every width of a day the sweep gives each card, in order: 40 to 200 px and back. No shard leaves
 * one out, since each is reached from the one before it.
 */
export const SWEEP_WIDTHS: readonly number[] = [...Array(18).keys()].map(
  (step) => 40 + (step < 9 ? step : 17 - step) * 20,
);

/**
 * The cards a shard of the sweep draws: every fourth, from its own.
 *
 * @param shard - The shard, from 1
 * @returns Its cards
 */
export const sweepShardCards = (shard: number) =>
  shardIndices(SWEEP_CARDS.length, shard, SWEEP_SHARDS).map((at) => SWEEP_CARDS[at]);

/**
 * The sweep for the cards this file's name gives: each is given every width, and at each settles at
 * once and draws what a card new at that width does. Called once by each
 * `grid-overflow-strip-sweep-<n>.test.ts`; `grid-overflow-strip.test.ts` checks that each has its
 * file and that together they draw every card once.
 *
 * The space a title needs was once read off the events the last draw left, so one hidden for want
 * of it changed the answer, and the card hid and showed it without end.
 *
 * @param url - The calling file's `import.meta.url`
 */
export function sweepShard(url: string): void {
  const cards = sweepShardCards(shardOf(url, SWEEP_PREFIX, SWEEP_SHARDS));

  describe('the card', () => {
    useOverflowDay();

    it.each(['cascade', 'columns'])(
      `settles in two draws at every width, and draws the same however it came there (%s, ${cards
        .map(({ avatars, title }) => `${avatars} ${title}px`)
        .join(' and ')})`,
      async (overlap_layout) => {
        const sizes = { day: 200, hour: 24, title: 14 };
        layOut(sizes);
        for (const { avatars, title } of cards) {
          let counted = 0;
          const events: Record<string, Types.CalendarEventData[]> = {
            anna: [event('Swimming', '09:00', '10:00')],
          };
          Object.assign(sizes, { day: 200, title });
          const time_grid = { overlap_layout };
          const day = await mountDay(events, avatars, time_grid);
          const arrives = async (name: string, end: string) => {
            events[name] = [event(name, '09:00', end)];
            await day.inner.updateEvents('reload');
            expect(await day.settle(), `${avatars} ${title}`).toBeGreaterThanOrEqual(0);
          };
          await arrives('ben', '09:45');
          await arrives('clara', '10:30');
          for (const to of SWEEP_WIDTHS) {
            const where = `${avatars} ${title}px at ${to}px`;
            sizes.day = to;
            day.inner._grid.syncScales();
            const draws = await day.settle();
            expect(draws, where).toBeGreaterThanOrEqual(0);
            expect(draws, where).toBeLessThanOrEqual(1);
            const resized = day.shown();
            if (resized.counts.length > 0) counted++;
            if (to % 60 === 0) {
              const fresh = await mountDay(events, avatars, time_grid);
              expect(fresh.shown(), where).toEqual(resized);
              fresh.card.remove();
            }
          }
          day.card.remove();
          // Proves the widths hid events of this card at some of them, and not at all of them.
          expect(counted, `${avatars} ${title}px`).toBeGreaterThan(3);
          expect(counted, `${avatars} ${title}px`).toBeLessThan(SWEEP_WIDTHS.length);
        }
      },
      60_000,
    );
  });
}
