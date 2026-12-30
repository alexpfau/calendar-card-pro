/**
 * A Grid whose days slide sideways (backlog item 1051), and what a finger does with them. Every day has an
 * event named after it, so what is read is the day as drawn.
 */
import { afterEach, beforeEach, vi } from 'vitest';

import { type HourEvent, wholeDayCard } from './whole-day-card';
import { clearPageStore } from '../../src/utils/events';
import * as Zone from '../../src/utils/zone';
import { setZoneImporter } from '../../src/utils/zone-loader';

/** A Tuesday, and the days from it on. */
export const on = (day: number, hour = 0, minute = 0) => new Date(2026, 5, 16 + day, hour, minute);
export const name = (day: number) => `On ${on(day).getMonth() + 1}/${on(day).getDate()}`;
export const EACH_DAY: HourEvent[] = Array.from({ length: 160 }, (_, at) => at - 80).map((day) => ({
  summary: name(day),
  start: on(day, 9),
  end: on(day, 10),
}));

/** How long the card draws day after day once the days rest, and moves them. */
export const DONE = 1200;

export type Mounted = Awaited<ReturnType<typeof wholeDayCard>>;

/** The days in view by what is drawn in each, in their order across the card, and how wide the hour axis is after them. */
export const seen = ({ card }: Mounted, end = 0): string[] =>
  [...card.shadowRoot.querySelectorAll('.grid-day-body')]
    .map((body: Element) => ({
      left: body.getBoundingClientRect().left,
      says: body.querySelector('.grid-event .event-title')?.textContent?.trim() ?? 'nothing',
    }))
    .filter(({ left }) => left >= 50 - end && left < 350 - end)
    .sort((one, other) => one.left - other.left)
    .map(({ says }) => says);
export const days = (first: number, count = 3) =>
  Array.from({ length: count }, (_, at) => name(first + at));
export const drawn = ({ card }: Mounted): number =>
  card.shadowRoot.querySelectorAll('.grid-day-body').length;

export const touch = (area: HTMLElement, type: string): void => {
  const each = { identifier: 1, target: area };
  area.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { changedTouches: [each] }));
};

/** A finger takes the days so many pixels on, and lifts once they stand. */
export const drag = async (card: Mounted, by: number, lifts = true): Promise<void> => {
  const area = card.area();
  touch(area, 'touchstart');
  for (let step = 0; step < 10; step += 1) {
    area.scrollLeft += by / 10;
    await card.settle(16);
  }
  await card.settle(200);
  if (!lifts) return;
  touch(area, 'touchend');
  await card.settle(DONE);
};

/** Holds back what the card asks for from here on, until told to let it all in. */
export const heldBack = (card: Mounted) => {
  const { hass } = card.card;
  const load = hass.callApi;
  const waits: Array<() => void> = [];
  hass.callApi = async (...args: unknown[]) => {
    await new Promise<void>((then) => waits.push(then));
    return load(...args);
  };
  return {
    end: async () => {
      while (waits.length > 0) {
        for (const then of waits.splice(0)) then();
        await card.settle(DONE);
      }
    },
  };
};

/** A card whose days have begun to slide. */
export const slid = async (config: object = {}, events: ReadonlyArray<HourEvent> = EACH_DAY) => {
  const card = await wholeDayCard(events, config);
  await card.settle(DONE);
  return card;
};

/** Has each test begin at noon of that Tuesday, and leave nothing behind. */
export function slidCards(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(on(0, 12));
  });

  afterEach(() => {
    // A card in another time zone leaves the page's behind.
    Zone.use(undefined);
    setZoneImporter(undefined);
    document.body.replaceChildren();
    localStorage.clear();
    clearPageStore();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
}
