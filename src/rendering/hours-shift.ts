/**
 * The hours under Grid's days as the room over them changes: a day that slides in with all-day events needs
 * rows the one before had none of, or the other way round. What is over the hours is laid out at once, in
 * the draw the days come with, and everything then moves from where it stood to where it stands, in the time
 * the days still take. The browser plays that by itself, as it plays the days.
 *
 * It is the grid as a whole that moves, and what stays over the hours moves against it: every piece of a day
 * is on its way to the side already, and a browser doesn't reliably play two motions on one element.
 */

import { drawnScale } from './edge-fade';
import { movedBy } from './grid-room';
import { type Leg, framesOf, placeAt, speedAt } from './slide-path';
import { prefersReducedMotion } from '../utils/media';

/** How long the hours take at least, in milliseconds: a draw may come late in the days' own way. */
const LEAST = 160;

/**
 * How long a draw takes to reach the screen, in milliseconds: set off at once, most of the way would be behind
 * them before any of it is seen.
 */
const SEEN = 40;

/** How high the rows were that leave, for what covers them beside the hours. */
const LEAVES_PROPERTY = '--calendar-card-grid-leaves';

/** Where things stood before a draw. */
interface Stood {
  /** On the screen, where a card may be drawn larger or smaller than it is laid out. */
  readonly top: number;
  readonly height: number;
  /** The way they were on, which goes on until the draw is there. */
  readonly way: Shift | null;
  /** How high the all-day rows were, and whether they stay while the hours scroll. */
  readonly rows: number;
  readonly isPinned: boolean;
}

/** The way the hours go, where they only go up or down, and when that began. */
interface Shift {
  readonly legs: readonly Leg[];
  readonly began: number;
}

export class HoursShift {
  private _motions: Animation[] = [];
  private _frame = 0;
  /** What moves. */
  private _moved: HTMLElement[] = [];
  private _stood: Stood | null = null;
  /** What they were last set off for: by how much, at what share of their height, under which rows. */
  private _by = '';
  private _way: Shift | null = null;

  /**
   * Reads where everything stands, before the draw that may change it.
   *
   * @param area - The events area
   */
  before(area: HTMLElement | null): void {
    const axis = area?.querySelector<HTMLElement>('.grid-axis');
    if (!area || !axis) return;
    const row = area.querySelector<HTMLElement>('.grid-allday-row');
    delete row?.dataset.left;
    // Without what moves them, which the page has as of its last frame: the browser has gone on since.
    const moved = this._way ? movedBy(axis, area) * drawnScale(area) : 0;
    this._stood = {
      top: axis.getBoundingClientRect().top - moved,
      height: axis.offsetHeight,
      way: this._way,
      rows: area.querySelector<HTMLElement>('.grid-allday-band')?.offsetHeight ?? 0,
      isPinned: area.querySelector('.grid-allday-row[data-pinned]') !== null,
    };
  }

  /** Whether a draw under way may have moved them, so that all over them is to be measured with it. */
  get isDue(): boolean {
    return this._stood !== null;
  }

  /**
   * After that draw: has everything go on from there. Again where something changed once more before any of
   * it is seen.
   *
   * @param area - The events area
   * @param ms - How long the days are still on their way
   */
  after(area: HTMLElement, ms: number): void {
    const was = this._stood;
    if (!was) return;
    const grid = area.querySelector<HTMLElement>('.slides');
    const head = grid?.querySelector<HTMLElement>('.grid-head');
    const row = grid?.querySelector<HTMLElement>('.grid-allday-row');
    const axis = grid?.querySelector<HTMLElement>('.grid-axis');
    if (!grid || !axis || prefersReducedMotion() || typeof grid.animate !== 'function') {
      this.end();
      if (row?.querySelector('.leaves')) row.dataset.left = '';
      return;
    }
    // Reads first: a read after a write lays the card out again.
    const drawn = drawnScale(area);
    const top = axis.getBoundingClientRect().top - movedBy(axis, area) * drawn;
    const height = axis.offsetHeight;
    const rows = area.querySelector<HTMLElement>('.grid-allday-band')?.offsetHeight ?? 0;
    const moved = (was.top - top) / drawn;
    // Where the hours fill a height they were given, they are shorter under more rows.
    const share = height > 0 ? was.height / height : 1;
    const scale = Math.abs(share - 1) > 0.003 ? share : 1;
    const key = [moved.toFixed(1), scale, rows].join();
    if (this._motions.length > 0 && key === this._by) return;
    this._cancel();
    this._by = key;
    // On their way already, they go on from where they are by the clock, as fast as they went.
    const now = performance.now();
    const { way } = was;
    const time = way ? Math.max(0, now - way.began) : 0;
    const by = moved + (way ? placeAt(way.legs, time) : 0);
    const over = [head, row].filter((each): each is HTMLElement => !!each);
    const from =
      scale === 1
        ? []
        : [grid, ...over].map((each) => (top - each.getBoundingClientRect().top) / drawn);
    // The first of the rows comes in from over the hours, whether those make room for it or not.
    const into = was.rows === 0 ? rows : 0;
    // The last one goes back there with what is in it.
    const out = rows === 0 && row?.querySelector('.leaves') ? was.rows : 0;
    const isPlain = scale === 1 && into === 0 && out === 0;
    const ahead = {
      from: by,
      to: 0,
      sets: isPlain && way ? speedAt(way.legs, time) : 0,
      ends: 0,
    };
    const legs: readonly Leg[] = [{ at: 0, ms: Math.max(LEAST, ms), ...ahead }];
    const { frames, duration } = framesOf(legs, String);
    const timing = { duration, easing: frames[0].easing as string, fill: 'backwards' as const };
    const began = way ? now : now + SEEN;
    const move = (element: HTMLElement, px: number, high: number, to = 0): void => {
      const from = `translateY(${px}px)${high === 1 ? '' : ` scaleY(${high})`}`;
      const until = to === 0 ? 'none' : `translateY(${to}px)`;
      const motion = element.animate({ transform: [from, until] }, timing);
      motion.finished?.catch(() => undefined);
      // Without a time of its own Safari on a phone has it stand for a frame of the page's.
      motion.startTime = began;
      this._motions.push(motion);
    };
    this._moved = [grid, ...over];
    const moves = Math.abs(by) > 0.5 || scale !== 1;
    if (out > 0) {
      row!.dataset.leaves = was.isPinned ? 'pinned' : '';
      row!.style.setProperty(LEAVES_PROPERTY, `${was.rows}px`);
    }
    if (moves) {
      if (scale !== 1) {
        [grid, ...over].forEach((each, at) => (each.style.transformOrigin = `0 ${from[at]}px`));
      }
      move(grid, by, scale);
      if (scale === 1) this._way = { legs, began };
    }
    for (const each of over) {
      const isRow = each === row;
      const px = (moves ? -by / scale : 0) - (isRow ? into : 0);
      const to = isRow ? -out : 0;
      if (Math.abs(px) > 0.5 || to !== 0 || scale !== 1) move(each, px, 1 / scale, to);
    }
    const last = this._motions[this._motions.length - 1];
    if (last) last.onfinish = () => this._cancel();
    if (head && (into > 0 || out > 0)) head.dataset.covers = '';
    // What is over them may be measured once more in the frame that first shows it.
    cancelAnimationFrame(this._frame);
    this._frame = requestAnimationFrame(() => {
      this._frame = requestAnimationFrame(() => (this._stood = null));
    });
  }

  /** Ends it where everything stands. */
  end(): void {
    if (!this._stood && this._moved.length === 0) return;
    cancelAnimationFrame(this._frame);
    this._stood = null;
    this._cancel();
  }

  private _cancel(): void {
    for (const motion of this._motions) motion.cancel();
    this._motions = [];
    this._way = null;
    for (const each of this._moved) {
      each.style.removeProperty('transform-origin');
      each.style.removeProperty(LEAVES_PROPERTY);
      // What is left in it has gone with its day.
      if ('leaves' in each.dataset) each.dataset.left = '';
      delete each.dataset.leaves;
      delete each.dataset.covers;
    }
    this._moved = [];
  }
}
