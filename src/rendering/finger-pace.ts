/**
 * How fast a finger goes, by its own times rather than by when a page heard of it. A page that is busy hears
 * nothing for a while and then where the finger is by now, just as one hears of a finger that stood and then
 * went on. What tells them apart is what the page drew meanwhile: with nothing heard by then, it still stood.
 * That holds for a frame that came when it was due. Just after a late one, all that happened meanwhile is heard.
 */

import { LANDING } from './landing';

/** How long a frame takes, in milliseconds. */
const FRAME = 16;

/** Where a finger was, and when by its own times. */
interface Point {
  readonly time: number;
  readonly x: number;
}

export class FingerPace {
  private _seen: Point[];
  /** Where it was since it was last heard of, where the browser kept that. */
  private _between: Point[] = [];
  /** By when nothing was heard, as the page drew; when it drew last, and how long that one took to come. */
  private _drawn: number[] = [];
  private _drew = performance.now();
  private _took = 0;
  private _frame: number;
  /** What a time by another clock than the page's is off by, as if the finger had been heard at once. */
  private readonly _off: number;

  /**
   * @param ev - That it came down
   * @param x - Where
   */
  constructor(ev: Event, x: number) {
    const now = performance.now();
    this._off = ev.timeStamp > 0 && ev.timeStamp <= now ? 0 : now - ev.timeStamp;
    this._seen = [{ time: this._timeOf(ev), x }];
    const draws = (): void => {
      const time = performance.now();
      this._took = time - this._drew;
      // One that came late knows only of when it was due: what came after may still wait to be heard.
      this._drawn.push(Math.min(time, this._drew + FRAME));
      this._drew = time;
      this._frame = requestAnimationFrame(draws);
    };
    this._frame = requestAnimationFrame(draws);
  }

  /** Where it was heard of last. */
  get x(): number {
    return this._last.x;
  }

  private get _last(): Point {
    return this._seen[this._seen.length - 1];
  }

  /** When something happened to it, which a busy page hears later, however much. */
  private _timeOf({ timeStamp }: Event): number {
    return timeStamp + this._off;
  }

  /**
   * Until when a finger stood that is elsewhere by some time, at the latest a frame before. Where a busy page
   * drew nothing since it was heard of, it went all along: that is the slower reading, and a day too few is
   * better than one too many.
   */
  private _stoodUntil(from: number, time: number): number {
    // One drawn right as it is heard may have come before that in the same frame.
    const drawn = this._drawn.filter((each) => each > from && each < time - FRAME / 2);
    return drawn.length > 0 ? Math.min(drawn[drawn.length - 1], time - FRAME) : from;
  }

  /** Hears from its pointer where it was on the way to where it is, right before its touch says that. */
  hears(ev: PointerEvent): void {
    this._between = (ev.getCoalescedEvents?.() ?? []).map((each) => ({
      time: this._timeOf(each),
      x: each.clientX,
    }));
  }

  /**
   * Hears where it went.
   *
   * @param ev - That it did
   * @param x - Where it is
   * @returns For how long the page was too busy to hear of it, in milliseconds, or 0
   */
  goes(ev: Event, x: number): number {
    const to = { time: this._timeOf(ev), x };
    const since = this._last.time;
    const way = this._between.filter(({ time }) => time > since && time < to.time);
    this._between = [];
    for (const point of [...way, to]) {
      const { time: from, x: was } = this._last;
      if (point.time - from > LANDING.look) {
        this._seen = [{ time: this._stoodUntil(from, point.time), x: was }];
      }
      this._seen.push(point);
    }
    while (this._seen.length > 2 && to.time - this._seen[1].time >= LANDING.look)
      this._seen.shift();

    this._drawn = this._drawn.filter((time) => time > to.time);

    const held = Math.max(this._took, performance.now() - this._drew);
    return held > LANDING.look ? held : 0;
  }

  /**
   * How fast it went by its last moments, in pixels a millisecond, to the left below 0.
   *
   * @param ev - That it lifted: one that stood until then has no speed
   */
  speed(ev: Event): number {
    const [first, next] = this._seen;
    const { _last: last } = this;
    if (this._timeOf(ev) - last.time >= LANDING.look || last.time <= first.time) return 0;
    // From where it was as its last moments began, on the way between two places.
    const time = Math.max(first.time, last.time - LANDING.look);
    const x = first.x + ((next.x - first.x) * (time - first.time)) / (next.time - first.time);
    return (last.x - x) / (last.time - time);
  }

  /** Hears of it no longer. */
  end(): void {
    cancelAnimationFrame(this._frame);
  }
}
