/**
 * The trace a scroll through days leaves on the weeks (backlog item 1084): each day it goes past grows its
 * tile as far as `TURN` and shrinks it from there, whether the scroll stayed on it, left it before its
 * tile had grown or passed it between two scrolls the page heard of. Several are on their way at once.
 *
 * Every course is handed to the browser whole, with what it waits for, so a page too busy to hear of the
 * next scroll for a third of a second still shows each day in between. The stylesheet grows and shrinks a
 * tile as its day is selected or not (`styles/month.ts`), which is all there is for a draw; what is played
 * here goes over that, and ends where it does.
 *
 * A course is changed on its way, as a day is left before its tile has grown, by what the clock says of it
 * and never by what the page reads: that is as of the page's last frame, while Safari has gone on showing
 * it since. Begun anew from there, a day lit up went dark and lit up again (backlog item 1118).
 */

import { TILE_GROW, TILE_REST, TILE_SHRINK } from './day-tile';
import { staysStill } from '../utils/switch-motion';

/** Where a passed day's tile turns: how long it has grown by then, and how far, as a share. */
export const TURN = {
  at: 107,
  grown: 0.893,
  /** The part of `TILE_GROW`'s curve up to there, by itself. */
  easing: 'cubic-bezier(0.245, 0, 0.134, 0.683)',
} as const;

/**
 * How far apart days passed at once set out, in milliseconds: spread over the time they took, and closer
 * together the more they are, so that the last one is never far behind the scroll.
 */
const APART = { least: 12, most: 45, inAll: 160 } as const;

/** How many of the days a leap goes over are played, those nearest the one come to. */
const LEAPS_OVER = 10;

const pose = (grown: number): Keyframe => ({
  transform: `translate(-50%, -50%) scale(${TILE_REST + (1 - TILE_REST) * grown})`,
  opacity: grown,
});

/** A passed day's course: to where it turns and back. */
const COURSE = TURN.at + TILE_SHRINK.duration;
const KEYFRAMES: Keyframe[] = [
  { ...pose(0), easing: TURN.easing },
  { ...pose(TURN.grown), offset: TURN.at / COURSE, easing: TILE_SHRINK.easing },
  pose(0),
];

/** How far apart the poses of a course changed on its way are written out, in milliseconds. */
const STEP = 12;

/** The value a `cubic-bezier()` gives at a share of its time. */
function curveOf(easing: string): (time: number) => number {
  const [x1, y1, x2, y2] = easing.match(/[\d.]+/g)!.map(Number);
  const on = (at: number, one: number, two: number) =>
    3 * (1 - at) ** 2 * at * one + 3 * (1 - at) * at ** 2 * two + at ** 3;
  return (time) => {
    if (time <= 0 || time >= 1) return time <= 0 ? 0 : 1;
    let [low, high] = [0, 1];
    for (let step = 0; step < 16; step += 1) {
      const at = (low + high) / 2;
      if (on(at, x1, x2) < time) low = at;
      else high = at;
    }
    return on(low, y1, y2);
  };
}
const grows = curveOf(TILE_GROW.easing);
const shrinks = curveOf(TILE_SHRINK.easing);

/** The most a course waits for the page's own work, and a draw for a frame, in milliseconds. */
const WAITS_MOST = 180;

/** How many scrolled frames the first one takes in which a tile sets out, as none has been timed yet. */
const FIRST = 2.5;

/** What passes from a frame done to its being on screen. */
const REACHES = 16;

/** How many frames Safari needs to take a motion over from the page: a draw sooner holds it up until it is over. */
const TAKES_OVER = 4;

/**
 * Runs something once the next frame is on its way to the screen, with all a page does for it done.
 *
 * @param then - What to run, told how long the page took for the last of the frames
 * @param frames - How many frames to let go by
 * @returns What calls it off
 */
function afterFrame(then: (took: number) => void, frames = 1): () => void {
  let isDone = false;
  const cancel = (): void => {
    isDone = true;
    clearTimeout(late);
  };
  const done = (took: number): void => {
    if (isDone) return;
    cancel();
    then(Math.max(0, took));
  };
  // A page out of sight gets no frame.
  const late = setTimeout(() => done(0), WAITS_MOST);
  const next = (left: number): void => {
    requestAnimationFrame((began) => {
      if (isDone) return;
      setTimeout(() => (left > 1 ? next(left - 1) : done(performance.now() - began)));
    });
  };
  next(frames);
  return cancel;
}

/** How far a tile is grown, 0 to 1, by how long its motion has gone on, in milliseconds. */
type Grown = (passed: number) => number;

/** A tile on its way. It grows by one curve, and shrinks from wherever that has it as it turns. */
interface Course {
  readonly motion: Animation;
  readonly up: Grown;
  /** When it sets out and when it turns, `Infinity` for a day that is stayed on, both as `up` counts. */
  readonly sets: number;
  readonly turns: number;
}

const grownBy =
  ({ up, turns }: Pick<Course, 'up' | 'turns'>): Grown =>
  (passed) =>
    passed < turns
      ? up(passed)
      : up(turns) * (1 - shrinks((passed - turns) / TILE_SHRINK.duration));

/** Growing from some size, from some moment on. */
const growing =
  (from: number, sets: number): Grown =>
  (passed) =>
    from + (1 - from) * grows((passed - sets) / TILE_GROW.duration);

export class TileTrace {
  /** When a scroll last came to another day. */
  private _at = -Infinity;
  private readonly _live = new Map<Element, Course>();
  /** When the last day to light up sets out, which no later one does before. */
  private _last = -Infinity;
  /**
   * How long the page took for its last frame while it scrolled, and for the last one in which a tile set
   * out, which is up to three times as long. Safari counts a motion from the start of a frame and shows it
   * once that is done, a tenth of a second later on a phone, when a tile would have all but grown.
   */
  private _scrolls = 0;
  private _setsOut?: number;
  /** What calls off each frame waited for: of a scroll, of tiles setting out, and of a press. */
  private _timesScroll?: () => void;
  private _timesTiles?: () => void;
  private _draws?: () => void;

  /** Whether a day was pressed that the card has yet to draw. */
  get presses(): boolean {
    return this._draws !== undefined;
  }

  /** Hears of a scroll, whether or not it comes to another day: the page's next frame is timed. */
  heard(): void {
    this._timesScroll ??= afterFrame((took) => {
      this._timesScroll = undefined;
      this._scrolls = took;
    });
  }

  /** Ends it all, as the weeks leave the card: a press is forgotten, and no tile goes on. */
  end(): void {
    this._timesScroll?.();
    this._timesTiles?.();
    this._draws?.();
    this._timesScroll = this._timesTiles = this._draws = undefined;
    for (const { motion } of this._live.values()) motion.cancel();
    this._live.clear();
    this._at = this._last = -Infinity;
  }

  /** How long the frame about to be drawn is expected to take, by the last one like it. */
  private _expects(): number {
    const takes = this._setsOut ?? this._scrolls * FIRST;
    return Math.min(WAITS_MOST, takes + REACHES);
  }

  /**
   * Plays what a scroll went past, as it selects another day and before the weeks mark that.
   *
   * @param tiles - The tiles of the days from the one left to the one come to, both included, in that
   *   order; null for a day that isn't drawn
   * @param isLeap - Whether the card or a key took the list there at once, rather than a hand's scroll,
   *   which leaves no day it passed dark
   */
  pass(tiles: ReadonlyArray<HTMLElement | null>, isLeap = false): void {
    const now = performance.now();
    const since = now - this._at;
    this._at = now;
    const left = tiles[0];
    const to = tiles[tiles.length - 1];
    const some = to ?? left;
    if (!some || staysStill(some)) return;
    if (left) this._leave(left);
    const passed = tiles.slice(1, -1).filter((tile) => tile !== null);
    const played = isLeap ? passed.slice(-LEAPS_OVER) : passed;
    // In the order the scroll passes them, the one come to last, over the time those passed are spread over.
    const each = Math.min(APART.most, Math.max(APART.least, since / (played.length + 1)));
    const over = Math.max(APART.least, each * (played.length - 1));
    const soonest = now + this._expects();
    const latest = Math.max(this._last, soonest + APART.inAll);
    const first = Math.min(latest, Math.max(soonest, this._last + APART.least));
    const apart = Math.min(over, latest - first) / Math.max(1, played.length);
    played.forEach((tile, index) => this._light(tile, first - now + index * apart, false));
    this._last = first + (played.length > 0 && to ? played.length * apart : 0);
    if (to) this._light(to, this._last - now, true);
    this._timesTiles?.();
    this._timesTiles = afterFrame((took) => {
      this._timesTiles = undefined;
      // One short frame says little of the next: setting out late shows more of a tile than setting out early.
      this._setsOut = Math.max(took, (this._setsOut ?? 0) * 0.8);
    });
  }

  /**
   * Moves the tile to a day pressed, and has the card draw once that has set out: a draw first would leave
   * nothing of it to see. A day pressed before that takes the one before it over, its draw too.
   *
   * @param tiles - The tile of the day selected so far and that of the one pressed
   * @param mark - Marks the day pressed as the selected one, which the stylesheet goes by
   * @param draw - Draws the card
   */
  press(tiles: ReadonlyArray<HTMLElement | null>, mark: () => void, draw: () => void): void {
    this._draws?.();
    this._draws = undefined;
    const some = tiles.find((tile) => tile !== null);
    if (!some || staysStill(some)) {
      draw();
      return;
    }
    this.pass(tiles);
    mark();
    this._draws = afterFrame(() => {
      this._draws = undefined;
      draw();
    }, TAKES_OVER);
  }

  /**
   * Has a day left shrink: once it has lit up, where it is still to, and else as soon as that shows.
   *
   * @param tile - Its tile
   */
  private _leave(tile: HTMLElement): void {
    const live = this._live.get(tile);
    const waits = this._expects();
    if (live) {
      // One passed shrinks by itself.
      if (live.turns < Infinity) return;
      const soonest = this._passed(live) + waits;
      this._goOn(tile, live, { ...live, turns: Math.max(soonest, live.sets + TURN.at) });
      return;
    }
    const from = this._painted(tile);
    if (from >= TURN.grown) this._play(tile, [pose(from), pose(0)], TILE_SHRINK, waits);
    else {
      const up = growing(from, waits);
      this._goOn(tile, null, { up, sets: waits, turns: waits + TURN.at });
    }
  }

  /**
   * Lights a day up, which one on its way up does already: it then only goes on growing where the scroll stays.
   *
   * @param tile - Its tile
   * @param after - How long from now it sets out
   * @param stays - Whether the scroll stays on it
   */
  private _light(tile: HTMLElement, after: number, stays: boolean): void {
    const live = this._live.get(tile);
    if (!live) {
      const from = stays ? this._painted(tile) : 0;
      if (stays) this._play(tile, [pose(from), pose(1)], TILE_GROW, after, from);
      else this._play(tile, KEYFRAMES, { duration: COURSE }, after, 0, TURN.at);
      return;
    }
    const passed = this._passed(live);
    if (!stays && passed < live.turns) return;
    if (passed + this._expects() < live.turns) {
      this._goOn(tile, live, { ...live, turns: Infinity });
      return;
    }
    // On its way back: from where it is by then.
    const sets = passed + after;
    const was = grownBy(live);
    const again = growing(was(sets), sets);
    const up: Grown = (passed) => (passed < sets ? was(passed) : again(passed));
    this._goOn(tile, live, { up, sets, turns: stays ? Infinity : sets + TURN.at });
  }

  /** How long a motion has gone on as it is shown, whatever the page knows of that. */
  private _passed({ motion }: Course): number {
    return typeof motion.startTime === 'number' ? performance.now() - motion.startTime : 0;
  }

  /** How far a tile that plays nothing here is grown, as the page has it. */
  private _painted(tile: HTMLElement): number {
    return Number(getComputedStyle(tile).opacity);
  }

  /**
   * Has a tile go on by another course from where the one it is on has it on screen, so that nothing is seen
   * of the change: that course's own poses, written out, up to where the other parts from it.
   */
  private _goOn(
    tile: HTMLElement,
    live: Course | null,
    { up, sets, turns }: Omit<Course, 'motion'>,
  ): void {
    const passed = live ? this._passed(live) : 0;
    const grown = grownBy({ up, turns });
    const ends = turns === Infinity ? sets + TILE_GROW.duration : turns + TILE_SHRINK.duration;
    const duration = Math.max(STEP, ends - passed);
    const steps = Math.ceil(duration / STEP);
    const frames = Array.from({ length: steps + 1 }, (_, step) =>
      pose(grown(step === steps ? ends : passed + (step / steps) * duration)),
    );
    this._start(tile, tile.animate(frames, { duration, fill: 'backwards' }), {
      up: (since) => up(since + passed),
      sets: sets - passed,
      turns: turns - passed,
    });
  }

  /**
   * Plays a whole course.
   *
   * @param tile - The tile
   * @param frames - Its poses
   * @param timing - How long it takes
   * @param delay - How long it waits at the first pose, over what the stylesheet does by then
   * @param from - How far it is grown there
   * @param turns - How long after that it turns
   */
  private _play(
    tile: HTMLElement,
    frames: Keyframe[],
    timing: KeyframeAnimationOptions,
    delay: number,
    from = 1,
    turns = from === 1 ? 0 : Infinity,
  ): void {
    const motion = tile.animate(frames, { ...timing, delay, fill: 'backwards' });
    this._start(tile, motion, { up: growing(from, delay), sets: delay, turns: delay + turns });
  }

  private _start(tile: HTMLElement, motion: Animation, course: Omit<Course, 'motion'>): void {
    this._live.get(tile)?.motion.cancel();
    this._live.set(tile, { motion, ...course });
    const over = (): void => {
      if (this._live.get(tile)?.motion === motion) this._live.delete(tile);
    };
    motion.finished?.then(over, over);
  }
}
