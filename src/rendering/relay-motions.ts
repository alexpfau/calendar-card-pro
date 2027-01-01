/** The effects a relay plays (`relay.ts`), each on one property of one element, all on one clock. */

export type Property = 'transform' | 'opacity';

/** How long a move takes that waits for nothing, in milliseconds. */
export const LASTS = 500;
/** Where it begins where it has to wait, or the first of it would be too little to see. */
const HEAD_START = 0.09;
/** How long it takes from the pace of waiting to its own. */
const SPEEDS_UP = 80;

/** A step in the effects, in milliseconds: short enough that a straight line from one to the next looks round. */
const STEP = 24;

/** When a move began, how long it takes, and how much of its time is over when. */
export interface Clock {
  /**
   * On the page's own timeline, or null where the browser says so, with the frame that first shows it. What
   * the page is busy right after has to begin so: WebKit takes over an effect as it ticks the page's
   * animations, which it skips in a frame right after another, but never for one that is still pending, and
   * one that is told when it began is not.
   */
  readonly start: number | null;
  readonly lasts: number;
  /** From how long it has gone on to its time, 0 to 1. */
  timeAt(passed: number): number;
}

/**
 * The clock of a move: at its own pace, but where the view that comes is only there later, slow until then.
 * The whole of it is known as it begins, so nothing of it is changed while the page is busy.
 *
 * @param start - When it begins, if that is known
 * @param drawn - How long it takes until that view is there
 * @param by - How much of its time may be over by then
 */
export function clockFor(start: number | null, drawn: number, by: number): Clock {
  if (drawn <= by * LASTS) return paced(start, LASTS);
  const slow = (by - HEAD_START) / drawn;
  const fast = 1 / LASTS - slow;
  // What is still to go once it has sped up goes at its own pace.
  const rest = (1 - by + (fast * SPEEDS_UP) / 2) * LASTS;
  const timeAt = (passed: number): number => {
    const since = passed - drawn;
    const gains =
      since <= 0 ? 0 : since < SPEEDS_UP ? since ** 2 / (2 * SPEEDS_UP) : since - SPEEDS_UP / 2;
    return Math.min(1, HEAD_START + slow * passed + fast * gains);
  };
  return { start, lasts: drawn + rest, timeAt };
}

/** A clock at one pace. */
export const paced = (start: number | null, lasts: number): Clock => ({
  start,
  lasts,
  timeAt: (passed) => passed / lasts,
});

/** How far something is on its way at a time, from rest to rest: `cubic-bezier(0.44, 0, 0.19, 1)`. */
export function progress(time: number): number {
  // Exactly at its place at either end, whatever is left of the reckoning.
  if (time <= 0 || time >= 1) return time <= 0 ? 0 : 1;
  let [low, high, at] = [0, 1, time];
  for (let i = 0; i < 20; i++) {
    const x = 3 * (1 - at) ** 2 * at * 0.44 + 3 * (1 - at) * at ** 2 * 0.19 + at ** 3;
    if (x < time) low = at;
    else high = at;
    at = (low + high) / 2;
  }
  return 3 * (1 - at) * at ** 2 + at ** 3;
}

/** The way of one property. */
export interface Way {
  /** What it is at how much of its way, 0 to 1. */
  at(gone: number): string;
  /** The part of the move's time it goes in. */
  readonly starts?: number;
  readonly ends?: number;
  /** Whether it goes evenly rather than from rest to rest. */
  readonly isEven?: boolean;
}

/** From one strength to another. */
export const fades = (from: number, to: number, within: Omit<Way, 'at'> = {}): Way => ({
  at: (gone) => String(Math.round(1e3 * (from + (to - from) * gone)) / 1e3),
  ...within,
});

/** What moves together, by what it moves. */
export class Motions {
  private readonly _effects = new Map<HTMLElement, Partial<Record<Property, Animation>>>();

  /**
   * Plays one property of an element, its value written out at every step: WebKit hands over no effect it
   * has to look a value up for. One effect a property, so each goes by itself. From the moment the clock
   * began, whenever it is made, so it is in step with all that plays.
   */
  play(el: HTMLElement, property: Property, way: Way, { start, lasts, timeAt }: Clock): void {
    const { starts = 0, ends = 1, isEven } = way;
    const steps = Math.ceil(lasts / STEP);
    const frames = Array.from({ length: steps + 1 }, (_, step): Keyframe => {
      const offset = step / steps;
      const time = Math.min(Math.max((timeAt(offset * lasts) - starts) / (ends - starts), 0), 1);
      return { [property]: way.at(isEven ? time : progress(time)), offset, easing: 'linear' };
    });
    const animation = el.animate(frames, { duration: lasts, fill: 'both' });
    animation.finished?.catch(() => undefined);
    if (start !== null) animation.startTime = start;
    const own = this._effects.get(el) ?? {};
    own[property]?.cancel();
    this._effects.set(el, { ...own, [property]: animation });
  }

  /** Every effect there is. */
  get all(): Animation[] {
    return [...this._effects.values()].flatMap(({ transform, opacity }) =>
      [transform, opacity].filter((each) => each !== undefined),
    );
  }

  /** Every effect on where something is. */
  get ways(): Animation[] {
    return [...this._effects.values()].flatMap(({ transform }) => transform ?? []);
  }

  has(el: HTMLElement, property: Property): boolean {
    return this._effects.get(el)?.[property] !== undefined;
  }

  /** Tells what the browser has not begun yet when it did. */
  begin(start: number): void {
    for (const animation of this.all) animation.startTime ??= start;
  }

  /** Ends what plays on an element. */
  drop(el: HTMLElement): void {
    const { transform, opacity } = this._effects.get(el) ?? {};
    transform?.cancel();
    opacity?.cancel();
    this._effects.delete(el);
  }

  cancel(): void {
    for (const animation of this.all) animation.cancel();
    this._effects.clear();
  }
}
