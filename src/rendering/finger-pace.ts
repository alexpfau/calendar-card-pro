/**
 * How fast a finger goes, by its own times rather than by when a page heard of it. A page that is busy hears
 * nothing for a while and then where the finger is by now, just as one hears of a finger that stood and then
 * went on. Which of the two it was says whether the page drew meanwhile.
 */

import { LANDING } from './landing';

/** How long a frame takes, in milliseconds. */
const FRAME = 16;

/** How old what an event says of its time may be before it is taken for another clock's, in milliseconds. */
const STALE = 1000;

/** Where a finger was, and when. */
export interface FingerPoint {
  readonly time: number;
  readonly x: number;
}

/** When something happened to a finger, which is before a busy page hears it. */
export const timeOf = ({ timeStamp: time }: Event): number => {
  const now = performance.now();
  return time <= now && now - time < STALE ? time : now;
};

/** Where a finger went since a page last heard of it, where the browser kept that. */
export const pointsOf = (ev: PointerEvent): FingerPoint[] =>
  (ev.getCoalescedEvents?.() ?? []).map((each) => ({ time: timeOf(each), x: each.clientX }));

export class FingerPace {
  private _seen: FingerPoint[];
  private _frame = 0;
  /** When the page last drew, and the longest it was without since the finger was heard of. */
  private _drew = performance.now();
  private _held = 0;

  constructor(from: FingerPoint) {
    this._seen = [from];
    const draws = (): void => {
      this._held = Math.max(this._held, this._silence);
      this._drew = performance.now();
      this._frame = requestAnimationFrame(draws);
    };
    this._frame = requestAnimationFrame(draws);
  }

  /** Where it was heard of last. */
  get x(): number {
    return this._last.x;
  }

  private get _last(): FingerPoint {
    return this._seen[this._seen.length - 1];
  }

  private get _silence(): number {
    return performance.now() - this._drew;
  }

  /**
   * Hears where it went.
   *
   * @param to - Where it is
   * @param between - Where it was on the way, where the browser says so
   * @returns For how long the page was too busy to hear of it, in milliseconds, or 0
   */
  goes(to: FingerPoint, between: readonly FingerPoint[] = []): number {
    const held = Math.max(this._held, this._silence);
    const isBusy = held > LANDING.look;
    [this._held, this._drew] = [0, performance.now()];
    const way = between.filter(({ time }) => time > this._last.time && time < to.time);
    for (const point of [...way, to]) {
      // One that stood set off no sooner than a frame before it is elsewhere. Where a busy page can't tell, it
      // went all along: that is the slower of the two, and a day too few is better than one too many.
      const stood = point.time - this._last.time > LANDING.look && (!isBusy || way.length > 0);
      if (stood) this._seen = [{ time: point.time - FRAME, x: this._last.x }];
      this._seen.push(point);
    }
    while (this._seen.length > 2 && to.time - this._seen[1].time > LANDING.look) this._seen.shift();
    return isBusy ? held : 0;
  }

  /**
   * How fast it went by its last moments, in pixels a millisecond, to the left below 0.
   *
   * @param time - When it lifted: one that stood until then has no speed
   */
  speed(time: number): number {
    const [first] = this._seen;
    const { _last: last } = this;
    if (time - last.time >= LANDING.look || last.time <= first.time) return 0;
    return (last.x - first.x) / (last.time - first.time);
  }

  /** Hears of it no longer. */
  end(): void {
    cancelAnimationFrame(this._frame);
  }
}
