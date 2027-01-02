/**
 * Where a finger that swipes Grid's days sideways leaves them, decided as it lifts (backlog item 1061).
 * Whatever the browser would carry the movement on by is not waited for: a slow swipe over a long way
 * would otherwise run on for seconds and come to rest days later. So a swipe is one of three gestures,
 * each with a slide of its own that is over in a moment:
 *
 * - lifted from standing still, the days go to the nearest, leaning the way they went;
 * - a short or slow swipe goes on past the day it left them in, by one more where it is quicker;
 * - a fast swipe, or one across half the days, turns a page as › and ‹ do, from where it set off.
 *
 * A single day moves by one day for any swipe at all, however long.
 */

import { LANDING, type Way, landsOn } from './landing';

export const SWIPE = {
  /** The speed under which a finger lifts from standing still, in pixels a millisecond. */
  still: 0.3,
  /** The speed from which a short swipe goes on by a day more. */
  further: 0.7,
  /** The speed from which a swipe turns a page. */
  page: 1.2,
  /** What part of the days a finger has to cross for a swipe to turn a page. */
  pageShare: 0.5,
  /** What part of a single day it has to cross for a swipe to move it on, standing still at the end. */
  dayShare: 0.15,
  /** How long a slide takes for no way at all, and how much more for each day's root, in milliseconds. */
  base: 220,
  perDay: 40,
} as const;

/** What is known of a swipe as the finger lifts. */
export interface Swipe {
  /** The day first in view as it set off, or that they were on their way to then. */
  readonly from: number;
  /**
   * Where they were as the finger came down, by the number of the first in view: what it moved them is
   * counted from there, not from a day they were still on their way to.
   */
  readonly down: number;
  /** Where they are now, by the number of the day first in view and the part of it out of view. */
  readonly at: number;
  /**
   * How far the day they were on their way to was from where they came down, in days, where the rest of the way
   * was still to be drawn: a swipe goes on from that day, as it would from there.
   */
  readonly ahead?: number;
  /** How fast it moved, in pixels a millisecond, onward above 0; 0 where it stood. */
  readonly speed: number;
  /** Which way it went last. */
  readonly way: Way;
  /** How wide a day is, with the room before it, in pixels. */
  readonly step: number;
  /** How many days are in view. */
  readonly count: number;
}

/**
 * The day first in view once a swipe has come to rest.
 *
 * @param swipe - What is known of it
 * @param page - Where a page turned from a day goes, which way
 * @returns Its number
 */
export function swipeTo(
  { from, down, at, ahead = 0, speed, way, step, count }: Swipe,
  page: (from: number, direction: -1 | 1) => number,
): number {
  const drag = (at - down) * step;
  const moves = Math.abs(speed) >= SWIPE.still;
  if (count <= 1) {
    const onward = (moves ? Math.sign(speed) : Math.sign(drag)) as -1 | 0 | 1;
    // A flick back against where the finger took it puts it back.
    if (onward === 0 || (moves && drag !== 0 && Math.sign(drag) !== onward)) return from;
    return moves || Math.abs(drag) >= SWIPE.dayShare * step ? from + onward : from;
  }
  if (!moves) {
    const near = Math.floor(at);
    return near + landsOn(at - near, at - near, way, true);
  }
  const onward = Math.sign(speed) as -1 | 1;
  const turned = page(from, onward);
  const isFar = Math.sign(drag) === onward && Math.abs(drag) >= SWIPE.pageShare * count * step;
  if (Math.abs(speed) >= SWIPE.page || isFar) return turned;
  let day = onward > 0 ? Math.floor(at + ahead) + 1 : Math.ceil(at + ahead) - 1;
  if (Math.abs(speed) >= SWIPE.further) day += onward;
  return onward > 0 ? Math.min(day, turned) : Math.max(day, turned);
}

/**
 * How long the slide to where a swipe rests takes: a moment, a little longer for a longer way.
 *
 * @param days - How far that is, in days
 * @returns Milliseconds
 */
export const swipeMs = (days: number): number =>
  Math.min(LANDING.most, SWIPE.base + SWIPE.perDay * Math.sqrt(Math.abs(days)));
