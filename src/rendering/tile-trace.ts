/**
 * The trace a scroll through days leaves on the weeks (backlog items 1084 and 1118): each day it goes past
 * lights up, its tile growing to the full, and shrinks again, whether the scroll stayed on it, left it before
 * its tile had grown or passed it between two scrolls the page heard of. Several are on their way at once.
 *
 * Every step is handed to the browser whole, with what it waits for, so a page too busy to hear of the next
 * scroll for a third of a second still shows each day in between. And none is taken back once it may be seen:
 * a busy page can't know how far a tile has got on the screen. A tile's growth ends in being full, and goes on
 * being that; what follows is another effect over it, which shows nothing of itself until the one under it is
 * through. Should it begin late, as on a busy page, the tile is full a little longer.
 *
 * The stylesheet grows and shrinks a tile as its day is selected or not (`styles/month.ts`), which is all
 * there is for a draw; what is played here goes over that, and ends where it does.
 */

import { TILE_GROW, TILE_REST, TILE_SHRINK } from './day-tile';
import { staysStill } from '../utils/switch-motion';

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

/**
 * How long a tile goes on being full, or gone, once it is, in milliseconds: more than any page is busy. An
 * effect that is over Safari drops on a busy page, and shows what is under it.
 */
const STAYS = 3000;

/** A way a tile goes, how long it takes, and being there from then on. */
interface Way {
  readonly frames: Keyframe[];
  readonly takes: number;
}
function wayOf(
  from: number,
  to: number,
  { duration, easing }: { readonly duration: number; readonly easing: string },
): Way {
  const there = { ...pose(to), offset: duration / (duration + STAYS) };
  return { frames: [{ ...pose(from), easing }, there, pose(to)], takes: duration };
}
const GROWS = wayOf(0, 1, TILE_GROW);
const SHRINKS = wayOf(1, 0, TILE_SHRINK);
/** What a day that stood selected is before it shrinks, whatever the stylesheet does by then. */
const STANDS: Way = { frames: [pose(1), pose(1)], takes: 0 };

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

/** A way handed over, and how long it waits from its start. */
interface Step {
  readonly motion: Animation;
  readonly waits: number;
  readonly takes: number;
}

/** A tile on its way: all that plays on it, the last that lights it up, and what has it shrink after that. */
interface Course {
  all: Animation[];
  lights: Step;
  dims: Step | null;
  /** What takes it all off again once it is through. */
  ends?: ReturnType<typeof setTimeout>;
}

/**
 * When a step begins, by the page's clock, or would if it set out now. On the screen it is never sooner, and
 * on a busy page later.
 */
const beginsAt = ({ motion, waits }: Step): number =>
  (typeof motion.startTime === 'number' ? motion.startTime : performance.now()) + waits;
const endsAt = (step: Step): number => beginsAt(step) + step.takes;

/**
 * How far a step has really come, in milliseconds after it began, or before that where negative. An effect's
 * own time stands still while the page is busy, whatever the clock says.
 */
const playedOf = ({ motion, waits }: Step): number => Number(motion.currentTime ?? 0) - waits;

export class TileTrace {
  /** When a scroll last came to another day. */
  private _at = -Infinity;
  private readonly _live = new Map<Element, Course>();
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
    for (const tile of [...this._live.keys()]) this._end(tile);
    this._at = -Infinity;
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
    const passed = tiles.slice(1, -1).filter((tile) => tile !== null);
    const played = isLeap ? passed.slice(-LEAPS_OVER) : passed;
    // Turned around: what has yet to light up does so in the order it is passed now.
    for (const tile of to ? [...played, to] : played) if (this._isToCome(tile)) this._end(tile);
    const soonest = now + this._expects();
    if (left) this._dim(left);
    // A hand's scroll lights them up in that order, the one come to last. A leap and a press wait for none.
    const before = left && !isLeap ? this._live.get(left) : undefined;
    const after = before ? beginsAt(before.lights) + APART.least : 0;
    const count = played.length;
    const each = Math.min(APART.most, Math.max(APART.least, since / (count + 1)));
    // Those that wait for one before them are closer together instead, so that the last is no later for it.
    const spread = Math.min(each * count, APART.inAll);
    const waited = Math.min(after + APART.least * count, soonest + APART.inAll);
    const last = Math.max(soonest + spread, waited);
    const first = Math.min(Math.max(soonest, after), last);
    const apart = count > 0 ? (last - first) / count : 0;
    // Nor before the one ahead of it, which may have a shrink to wait for.
    let ahead = 0;
    played.forEach((tile, index) => {
      ahead = Math.max(ahead, this._light(tile, Math.max(ahead, first + index * apart)));
      this._dim(tile);
    });
    if (to) this._light(to, isLeap ? soonest : Math.max(ahead, last), true);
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
    this.pass(tiles, true);
    mark();
    this._draws = afterFrame(() => {
      this._draws = undefined;
      draw();
    }, TAKES_OVER);
  }

  /** Whether a tile is to light up, and nothing of that can be on the screen yet. */
  private _isToCome(tile: HTMLElement): boolean {
    const live = this._live.get(tile);
    if (!live || live.all[0] !== live.lights.motion) return false;
    return performance.now() < beginsAt(live.lights);
  }

  /**
   * Lights a day up, or leaves it lit.
   *
   * @param tile - Its tile
   * @param at - When, at the soonest
   * @param stays - Whether the scroll stays on it
   * @returns When it does
   */
  private _light(tile: HTMLElement, at: number, stays = false): number {
    let live = this._live.get(tile);
    if (!live) {
      const lights = this._play(tile, GROWS, at, 'both');
      live = { all: [lights.motion], lights, dims: null };
      this._live.set(tile, live);
    } else if (live.dims && performance.now() >= beginsAt(live.dims)) {
      // Out of the shrink it is in, which shows until then, and lies over all before it once it has begun.
      const { motion } = live.dims;
      const under = playedOf(live.dims) > 0 ? live.all.filter((each) => each !== motion) : [];
      under.forEach((each) => each.cancel());
      live.all = live.all.filter((each) => !under.includes(each));
      live.lights = this._play(tile, GROWS, Math.max(at, endsAt(live.dims)));
      live.all.push(live.lights.motion);
      live.dims = null;
    } else if (stays && live.dims) {
      // Nothing is seen of its shrinking yet: it stays full.
      live.all.pop()?.cancel();
      live.dims = null;
    }
    if (stays) this._endsAfter(tile, live.lights);
    return beginsAt(live.lights);
  }

  /**
   * Has a day shrink once it has lit up, or as soon as that shows where it stood selected.
   *
   * @param tile - Its tile
   */
  private _dim(tile: HTMLElement): void {
    let live = this._live.get(tile);
    if (!live) {
      const lights = this._play(tile, STANDS, 0, 'both');
      live = { all: [lights.motion], lights, dims: null };
      this._live.set(tile, live);
    }
    if (live.dims) return;
    const shows = performance.now() + this._expects();
    live.dims = this._play(tile, SHRINKS, Math.max(shows, endsAt(live.lights)));
    live.all.push(live.dims.motion);
    this._endsAfter(tile, live.dims);
  }

  /** Plays a way over what the tile shows, which goes on until that begins. */
  private _play(
    tile: HTMLElement,
    { frames, takes }: Way,
    at: number,
    fill: FillMode = 'forwards',
  ): Step {
    const delay = Math.max(0, at - performance.now());
    const motion = tile.animate(frames, { duration: takes + STAYS, delay, fill });
    motion.finished?.catch(() => undefined);
    return { motion, waits: delay, takes };
  }

  /**
   * Takes a tile's course off once its last step is through and the stylesheet has the tile where that leaves
   * it. Both by what has played rather than by the clock: taken off sooner, a tile would jump. One canceled
   * from elsewhere has no time any more and a hidden page's stands still, so neither is waited for.
   */
  private _endsAfter(tile: HTMLElement, step: Step): void {
    const live = this._live.get(tile)!;
    clearTimeout(live.ends);
    const left = Math.max(0, step.takes - playedOf(step));
    live.ends = setTimeout(() => {
      const isLost = document.hidden || step.motion.currentTime === null;
      const isOn = () =>
        playedOf(step) < step.takes ||
        tile.getAnimations?.().some((each) => !live.all.includes(each));
      if (!isLost && isOn()) this._endsAfter(tile, step);
      else this._end(tile);
    }, left + REACHES);
  }

  private _end(tile: Element): void {
    const live = this._live.get(tile);
    clearTimeout(live?.ends);
    live?.all.forEach((motion) => motion.cancel());
    this._live.delete(tile);
  }
}
