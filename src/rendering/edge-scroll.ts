/**
 * Scrolls Grid's hours while an event is held at their edge (backlog item 1051), so that one drawn or
 * moved reaches an hour out of view. Where the pointer is past an edge it goes at full speed, just
 * inside it slowly, and it stops at midnight. Held at the side edge of days that slide, it moves them
 * on a day at a time (backlog item 1061), so that it reaches a day out of view.
 */

import { drawnScale } from './edge-fade';
import { computedPx } from '../utils/content-box';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';

/** How far inside an edge the hours begin to move, in pixels, and what share of them that is at most. */
const ZONE = 32;
const ZONE_SHARE = 1 / 6;

/** How fast they move at most, in pixels a second. */
const FASTEST = 480;

/** How long the pointer has to be there first, in milliseconds: an event on its way across the edge. */
const WAIT = 250;

/** The longest a frame counts for, in milliseconds, so a card that stalls doesn't jump. */
const FRAME = 50;

/**
 * What is seen of the hours on screen: under what is pinned over them, down to the area's end.
 *
 * @param area - The events area
 * @returns Where it begins and ends
 */
export function hoursSeen(area: Element): { readonly top: number; readonly bottom: number } {
  const { top, bottom } = area.getBoundingClientRect();
  const pinned = computedPx(
    (area as HTMLElement).style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY),
  );
  return { top: top + pinned * drawnScale(area as HTMLElement), bottom };
}

/**
 * How fast the hours move for a pointer.
 *
 * @param y - Where it is
 * @param seen - What is seen of the hours
 * @returns Pixels a second, up below 0, or 0 where it is not at an edge
 */
export function edgeSpeed(
  y: number,
  seen: { readonly top: number; readonly bottom: number },
): number {
  const zone = Math.min(ZONE, (seen.bottom - seen.top) * ZONE_SHARE);
  if (!(zone > 0)) return 0;
  const past = y < seen.top + zone ? y - seen.top - zone : Math.max(0, y - seen.bottom + zone);
  return Math.max(-1, Math.min(1, past / zone)) * FASTEST;
}

/** One card's. */
export class EdgeScroll {
  private _frame: number | null = null;
  private _goes = false;
  private _last = 0;
  private _since = 0;

  /**
   * @param _speed - Says how fast the hours should move now, 0 for not at all
   * @param _moves - Told before each step
   * @param _moved - Told after it, in the same frame: a scroll is heard only in the next one, and what is
   *   held would be let go a quarter hour from where it is shown
   */
  constructor(
    private readonly _speed: () => number,
    private readonly _moves: () => void,
    private readonly _moved: () => void,
  ) {}

  /**
   * Follows the pointer: begins where it is at an edge.
   *
   * @param area - The events area
   */
  follow(area: Element | null): void {
    if (this._goes || !area || this._speed() === 0) return;
    this._goes = true;
    this._since = this._last = performance.now();
    let rest = 0;
    const step = (now: number): void => {
      const speed = this._speed();
      if (speed === 0) return this.stop();
      const passed = Math.min(FRAME, Math.max(0, now - this._last));
      this._last = now;
      if (now - this._since >= WAIT) {
        // A browser may hold a scroll to whole pixels, which a slow one never reaches in a frame.
        rest += (speed * passed) / 1000;
        const by = Math.trunc(rest);
        rest -= by;
        if (by !== 0) {
          this._moves();
          const was = area.scrollTop;
          area.scrollTop += by;
          if (area.scrollTop === was) return this.stop();
          this._moved();
        }
      }
      if (this._goes) this._frame = requestAnimationFrame(step);
    };
    this._frame = requestAnimationFrame(step);
  }

  /** Stops, as the press ends or nothing is left to go to. */
  stop(): void {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
    this._goes = false;
  }
}

/** How far inside the days' side edge they move on, in pixels, and what share of them that is at most. */
const SIDE_ZONE = 32;
const SIDE_SHARE = 1 / 6;

/**
 * How long an event is held at the side edge before the days move on by a day, and how long after one
 * day the next comes, in milliseconds: long enough that one carried across the edge on its way, or to
 * the last day in view, stays where it is.
 */
export const SIDE_FIRST = 500;
export const SIDE_NEXT = 700;

/** How soon to ask again where the days could not move on yet, as while the day they came to loads. */
const SIDE_AGAIN = 100;

/**
 * Which side edge of the days a pointer is at, in the card's reading order.
 *
 * @param x - Where it is across
 * @param area - The events area, whose hour axis the days begin after
 * @param isRtl - Whether the card reads from the right
 * @returns `1` at or past the edge the days go on toward, `-1` at or past the one they came from, else 0
 */
export function sideOf(x: number, area: Element, isRtl: boolean): -1 | 0 | 1 {
  const box = area.getBoundingClientRect();
  let [left, right] = [box.left, box.right];
  const axis = area.querySelector('.grid-axis')?.getBoundingClientRect();
  const middle = (left + right) / 2;
  if (axis && axis.width > 0) {
    if (axis.right <= middle) left = Math.max(left, axis.right);
    else if (axis.left >= middle) right = Math.min(right, axis.left);
  }
  const zone = Math.min(SIDE_ZONE, (right - left) * SIDE_SHARE);
  if (!(zone > 0)) return 0;
  const way = x < left + zone ? -1 : x > right - zone ? 1 : 0;
  return way === 0 ? 0 : isRtl ? (-way as -1 | 1) : way;
}

/** Moves one card's days on, a day at a time, while an event is held at their side edge. */
export class SideStep {
  private _timer: ReturnType<typeof setTimeout> | null = null;
  private _way: -1 | 0 | 1 = 0;

  /**
   * @param _side - Says which side edge the pointer is at now (`sideOf`), 0 for none
   * @param _step - Moves the days on by a day that way, and says whether they do
   */
  constructor(
    private readonly _side: () => -1 | 0 | 1,
    private readonly _step: (way: -1 | 1) => boolean,
  ) {}

  /** Follows the pointer: begins to wait where it comes to a side edge, and stops where it leaves it. */
  follow(): void {
    const way = this._side();
    if (way === this._way) return;
    this.stop();
    this._way = way;
    if (way !== 0) this._wait(SIDE_FIRST);
  }

  private _wait(ms: number): void {
    this._timer = setTimeout(() => {
      this._timer = null;
      const way = this._side();
      if (way !== this._way || way === 0) {
        this._way = 0;
        this.follow();
        return;
      }
      this._wait(this._step(way) ? SIDE_NEXT : SIDE_AGAIN);
    }, ms);
  }

  /** Stops, as the press ends. */
  stop(): void {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
    this._way = 0;
  }
}
