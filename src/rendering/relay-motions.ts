/** The effects a relay plays (`relay.ts`), each on one property of one element, all on one clock. */

import { dropAnchors, giveAnchors } from '../utils/moving';

export type Property = 'transform' | 'opacity';

/** How long a move takes that waits for nothing, in milliseconds. */
export const LASTS = 500;
/** Where it begins, or the first of it would be too little to see. */
const HEAD_START = 0.09;
/** How much slower a view that waits for the next one goes once that should be there. */
const SLOWS = 4;
/** Longer than any draw that is waited for, in milliseconds. */
const STAYS = 10_000;
/** How long it takes from the pace of waiting to its own. */
const SPEEDS_UP = 80;

/** A step in the effects, in milliseconds: short enough that a straight line from one to the next looks round. */
const STEP = 24;

/**
 * How long a move takes, and how much of its time is over when. It begins with the frame that first shows it,
 * which the browser alone knows: no effect is told when it began. WebKit takes over an effect as it ticks the
 * page's animations, which it skips in a frame right after another, but never for one that is still pending.
 */
export interface Clock {
  readonly lasts: number;
  /** How long it then stays there, for what is not to be over by itself. */
  readonly stays?: number;
  /** From how long it has gone on to its time, 0 to 1. */
  timeAt(passed: number): number;
}

/** A clock at one pace. */
export const paced = (lasts: number): Clock => ({ lasts, timeAt: (passed) => passed / lasts });

/**
 * The clock of a view that leaves while the one that comes is still to be drawn. It slows down all along and
 * never comes to more than a third past what it may by then, however long that takes: what it uncovers has
 * nothing on it yet. Nothing of it is changed meanwhile, as the page is busy.
 *
 * @param drawn - How long the draw takes, as far as anybody can tell
 * @param by - How much of the move's time may be over by then
 */
export function waiting(drawn: number, by: number): Clock {
  const most = (by - HEAD_START) / (1 - 1 / SLOWS);
  // No faster than a move that waits for nothing.
  const takes = Math.max(drawn, most * Math.log(SLOWS) * LASTS);
  return {
    lasts: SLOWS * takes,
    stays: STAYS,
    timeAt: (passed) => HEAD_START + most * (1 - SLOWS ** (-passed / takes)),
  };
}

/**
 * The clock from where another stands, at a move's own pace, which it takes up from that one's.
 *
 * @param clock - The other
 * @param passed - How long that has gone on
 */
export function goingOn(clock: Clock, passed: number): Clock {
  const from = clock.timeAt(passed);
  const slow = Math.min(clock.timeAt(passed + 1) - from, 1 / LASTS);
  const fast = 1 / LASTS - slow;
  return {
    lasts: (1 - from + (fast * SPEEDS_UP) / 2) * LASTS,
    timeAt: (since) => {
      const gains = since < SPEEDS_UP ? since ** 2 / (2 * SPEEDS_UP) : since - SPEEDS_UP / 2;
      return Math.min(1, from + slow * since + fast * gains);
    },
  };
}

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
  /** Whether it begins only as the next view is drawn, whenever that is. */
  readonly waits?: boolean;
}

/** From one strength to another. */
export const fades = (from: number, to: number, within: Omit<Way, 'at'> = {}): Way => ({
  at: (gone) => String(Math.round(1e3 * (from + (to - from) * gone)) / 1e3),
  ...within,
});

/** What moves together, by what it moves. */
export class Motions {
  private readonly _effects = new Map<HTMLElement, Partial<Record<Property, Animation>>>();
  private readonly _ways = new WeakMap<Animation, Way>();

  /**
   * Plays one property of an element, its value written out at every step: WebKit hands over no effect it
   * has to look a value up for. One effect a property, so each goes by itself.
   */
  play(el: HTMLElement, property: Property, way: Way, { lasts, stays = 0, timeAt }: Clock): void {
    const { starts = 0, ends = 1, isEven } = way;
    const steps = Math.ceil(lasts / STEP);
    const frames = Array.from({ length: steps + 1 }, (_, step): Keyframe => {
      const passed = (step / steps) * lasts;
      const time = Math.min(Math.max((timeAt(passed) - starts) / (ends - starts), 0), 1);
      const offset = passed / (lasts + stays);
      return { [property]: way.at(isEven ? time : progress(time)), offset, easing: 'linear' };
    });
    if (stays > 0) frames.push({ ...frames[steps], offset: 1 });
    const animation = el.animate(frames, { duration: lasts + stays, fill: 'both' });
    animation.finished?.catch(() => undefined);
    const own = this._effects.get(el) ?? {};
    if (!this._effects.has(el)) dropAnchors(el);
    own[property]?.cancel();
    this._ways.set(animation, way);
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

  /**
   * Has all of it go on by another clock, from where that stands.
   *
   * @param clock - The clock
   * @param drawnBy - What of the move's time was over as the next view was drawn
   */
  goOn(clock: Clock, drawnBy: number): void {
    for (const [el, own] of [...this._effects]) {
      for (const property of ['transform', 'opacity'] as const) {
        const way = own[property] && this._ways.get(own[property]);
        if (way) this.play(el, property, way.waits ? { ...way, starts: drawnBy } : way, clock);
      }
    }
  }

  /** Ends what plays on an element. */
  drop(el: HTMLElement): void {
    const { transform, opacity } = this._effects.get(el) ?? {};
    transform?.cancel();
    opacity?.cancel();
    if (this._effects.delete(el)) giveAnchors(el);
  }

  cancel(): void {
    for (const animation of this.all) animation.cancel();
    for (const el of this._effects.keys()) giveAnchors(el);
    this._effects.clear();
  }
}
