/**
 * The trace a scroll through days leaves on the weeks (backlog item 1084): each day it goes past grows its
 * tile as far as `TURN` and shrinks it from there, whether the scroll stayed on it, left it before its
 * tile had grown or passed it between two scrolls the page heard of. Several are on their way at once.
 *
 * Every course is handed to the browser whole, with what it waits for, so a page too busy to hear of the
 * next scroll for a third of a second still shows each day in between. The stylesheet grows and shrinks a
 * tile as its day is selected or not (`styles/month.ts`), which is all there is for a draw; what is played
 * here goes over that, and ends where it does.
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

/** How a tile left on its way goes on to where it turns. */
const GO_ON = 'cubic-bezier(0.2, 0.6, 0.4, 1)';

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

/** A tile on its way, and until when, by its own clock, it has yet to turn. */
interface Course {
  readonly motion: Animation;
  readonly grows: number;
}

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
    for (const { motion } of this._live.values()) motion.cancel();
    this._live.clear();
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
    if (left) this._leave(left);
    const passed = tiles.slice(1, -1).filter((tile) => tile !== null);
    const played = isLeap ? passed.slice(-LEAPS_OVER) : passed;
    const each = Math.min(APART.most, Math.max(APART.least, since / (played.length + 1)));
    const apart = Math.min(each, APART.inAll / played.length);
    played.forEach((tile, index) => {
      const live = this._live.get(tile);
      if (!live) this._play(tile, KEYFRAMES, { duration: COURSE }, TURN.at, index * apart);
      // One that has yet to turn lights the day up already, and one on its way back grows again.
      else if (Number(live.motion.currentTime ?? 0) >= live.grows) this._leave(tile);
    });
    // From where it is, where it was come by a moment ago.
    if (to) this._play(to, [this._poseOf(to), pose(1)], TILE_GROW, TILE_GROW.duration);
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
   * One left before it had grown goes on from where it is to where it turns. By what is painted rather
   * than by the clock: on a page that was busy meanwhile it may not have set out yet.
   */
  private _leave(tile: HTMLElement): void {
    const from = this._poseOf(tile);
    const left = 1 - Number(from.opacity) / TURN.grown;
    if (left > 0) {
      const grows = TURN.at * left;
      const duration = grows + TILE_SHRINK.duration;
      const turn = { ...pose(TURN.grown), offset: grows / duration, easing: TILE_SHRINK.easing };
      this._play(tile, [{ ...from, easing: GO_ON }, turn, pose(0)], { duration }, grows);
    } else this._play(tile, [from, pose(0)], TILE_SHRINK, 0);
  }

  /** Where a tile is painted now. */
  private _poseOf(tile: HTMLElement): Keyframe {
    const { transform, opacity } = getComputedStyle(tile);
    return { transform, opacity };
  }

  /**
   * Plays a course, over the one the tile is on.
   *
   * @param tile - The tile
   * @param frames - Its poses
   * @param timing - How long it takes
   * @param grows - How long of that it grows
   * @param after - How long after the others it sets out
   */
  private _play(
    tile: HTMLElement,
    frames: Keyframe[],
    timing: KeyframeAnimationOptions,
    grows: number,
    after = 0,
  ): void {
    // It waits at its first pose, over what the stylesheet does by then.
    const delay = this._expects() + after;
    const motion = tile.animate(frames, { ...timing, delay, fill: 'backwards' });
    this._live.get(tile)?.motion.cancel();
    this._live.set(tile, { motion, grows: delay + grows });
    const over = (): void => {
      if (this._live.get(tile)?.motion === motion) this._live.delete(tile);
    };
    motion.finished?.then(over, over);
  }
}
