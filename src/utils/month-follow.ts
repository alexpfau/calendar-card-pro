/**
 * How a small month follows the list beside it, in numbers alone: which of its weeks stand still
 * while a day is read, and how far it moves once the reader leaves them. Everything about the rule
 * that may be tuned is here.
 */

/** The rule's numbers. */
export const FOLLOW = {
  /**
   * How many weeks at either end take the month along once a day in them is read, by how many weeks
   * it shows: two of six, so the third and the fourth stand still, one of three to five.
   */
  edge: (weeks: number): number => (weeks >= 6 ? 2 : weeks >= 3 ? 1 : 0),
  /**
   * How many weeks the month moves at most for each week read on, until the week read is back among
   * those that stand still. One would never bring it back against the direction it was left in.
   */
  step: 2,
  /** How long the weeks slide to where they come to rest, in milliseconds. */
  glide: 240,
  /** From how many weeks away the weeks arrive over the last one alone. */
  far: 3,
  /** The least time between two moves for a viewer who asked for less motion, in milliseconds. */
  still: 250,
  /**
   * How many weeks are drawn before and after those in view, and how few may be left there. A month
   * read through takes at most five, so with these the weeks drawn change with the month alone.
   */
  beyond: 7,
  spare: 2,
  /** How long after a hand's last scroll the weeks come to rest on whole ones, in milliseconds. */
  rest: 140,
  /** From how many days before a month's end the next one is loaded. */
  ahead: 14,
} as const;

/** The same for weeks that scroll with their events in them, each as tall as several small ones. */
export const WEEKS_DRAWN = {
  beyond: 4,
  spare: 2,
  /** How many times the weeks in view are loaded past them, the way a reader goes and the other. */
  onward: 2,
  behind: 1,
  /** How many one request asks for at least. */
  load: 8,
  /**
   * How much of the weeks around those in view is seen, in pixels: all of it under the last one where
   * the card opens, and once scrolled from there, some over the first. The fades lie on that alone, so
   * nothing of a week at rest pales.
   */
  peek: 32,
  before: 8,
} as const;

/** How many weeks the month's track holds, half before and half after where it was laid. */
export const TRACK_WEEKS = 1200;

/**
 * The first week in view once another week is read. Only onward and only as the week read changes,
 * so the first scroll after a page is turned, which stands with its 1st on top, moves nothing yet.
 *
 * @param top - The first week in view, counted from any week
 * @param week - The week now read, counted alike
 * @param was - The week read before
 * @param weeks - How many weeks are in view
 * @returns The first week in view from now on
 */
export function followWeek(top: number, week: number, was: number, weeks: number): number {
  const first = top + FOLLOW.edge(weeks);
  const last = top + weeks - 1 - FOLLOW.edge(weeks);
  const step = (week - was) * FOLLOW.step;
  let next = top;
  if (step > 0 && week > last) next = Math.min(top + step, top + week - last);
  if (step < 0 && week < first) next = Math.max(top + step, top + week - first);
  // A week still out of view, as after the month waited for the keyboard, is brought in at once.
  if (week >= next && week < next + weeks) return next;
  return week > last ? top + week - last : top + week - first;
}

/**
 * The first week drawn, for the weeks in view: the one drawn from before while enough are left on
 * either side, else as many before them as after.
 *
 * @param from - The first week drawn so far, or null
 * @param top - The first week in view
 * @param weeks - How many are in view
 * @param drawn - How many are drawn around them, and how few may be left
 * @returns The first week to draw
 */
export function drawnFrom(
  from: number | null,
  top: number,
  weeks: number,
  { beyond, spare }: { readonly beyond: number; readonly spare: number } = FOLLOW,
): number {
  const until = (from ?? 0) + weeks + 2 * beyond;
  const enough = from !== null && top - from >= spare && until - (top + weeks) >= spare;
  return enough ? from : top - beyond;
}
