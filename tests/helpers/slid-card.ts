/**
 * A Grid whose days slide sideways (backlog item 1051), and what a finger does with them. Every day has an
 * event named after it, so what is read is the day as drawn.
 */
import { afterEach, beforeEach, vi } from 'vitest';

import { withMotions } from './motions';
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

/** A Grid that shows one day. */
export const ONE = { time_grid: { mode: 'day', days: { min_days_to_show: 1 } } };

/** How long a frame takes, in milliseconds. */
export const FRAME = 16;

/** How far a finger goes before the days follow it, in pixels. */
export const SLOP = 8;

/** A finger does something at a place in the window. */
export const touch = (
  area: HTMLElement,
  type: string,
  [clientX, clientY]: readonly [x: number, y: number] = [200, 300],
  identifier = 1,
): void => {
  const each = { identifier, target: area, clientX, clientY };
  const isOn = type === 'touchstart' || type === 'touchmove';
  area.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true }), {
      touches: isOn ? [each] : [],
      changedTouches: [each],
    }),
  );
};

/** A finger on the days, which takes them along. */
export class Finger {
  private _x = 0;
  private _y = 0;
  private _isOff = true;

  constructor(
    private readonly _card: Mounted,
    private readonly _start: readonly [x: number, y: number] = [200, 300],
  ) {
    touch(_card.area(), 'touchstart', _start);
  }

  private get _at(): readonly [number, number] {
    return [this._start[0] + this._x, this._start[1] + this._y];
  }

  /**
   * Goes on across the days, so that they come along by so many pixels, over so many frames.
   *
   * @param by - How far: onward above 0
   * @param frames - How many frames it takes
   * @param down - How far down the page it goes as well
   */
  async goes(by: number, frames = 10, down = 0): Promise<void> {
    const { card } = this._card;
    const sign = card.style.direction === 'rtl' ? 1 : -1;
    // What tells which way it goes moves nothing yet.
    if (this._isOff && by !== 0) this._x += sign * Math.sign(by) * SLOP;
    this._isOff = false;
    for (let frame = 0; frame < frames; frame += 1) {
      await this._card.settle(FRAME);
      this._x += (sign * by) / frames;
      this._y += down / frames;
      touch(this._card.area(), 'touchmove', this._at);
    }
  }

  lifts(type: 'touchend' | 'touchcancel' = 'touchend'): void {
    touch(this._card.area(), type, this._at);
  }
}

/** A finger takes the days so many pixels on, and lifts once they stand. */
export const drag = async (card: Mounted, by: number, lifts = true): Promise<Finger> => {
  const finger = new Finger(card);
  await finger.goes(by);
  await card.settle(200);
  if (!lifts) return finger;
  finger.lifts();
  await card.settle(DONE);
  return finger;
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
  withMotions();
  beforeEach(() => {
    // Begun there rather than set to it: frames come every 16 ms from the clock's start, and by the real time
    // they would fall elsewhere in each run.
    vi.useFakeTimers({ now: on(0, 12) });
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
