/**
 * The weeks of a small month as a track: a box over many years of weeks, all one height, of which a
 * few are drawn. A week's place is its number times that height, so nothing drawn is ever measured;
 * a move sets the box's scroll position once, on a whole week, and slides the weeks there.
 */

import { prefersReducedMotion } from '../utils/media';
import { FOLLOW } from '../utils/month-follow';

/** The height of a week in the track, which the card writes on the box. */
const WEEK = '--calendar-card-month-week';

export class MonthTrack {
  private _box: HTMLElement | null = null;
  private _week = 0;
  /** The first week in view, or null before one was. */
  private _top: number | null = null;
  private _slide: Animation | null = null;
  private _movedAt = 0;
  private _later?: ReturnType<typeof setTimeout>;
  private _watch: ResizeObserver | null = null;

  /**
   * @param _find - The box, where one is drawn
   * @param _weeks - How many weeks are in view
   */
  constructor(
    private readonly _find: () => HTMLElement | null,
    private readonly _weeks: number,
  ) {}

  /**
   * Puts a week first in view after an update: at once in a box just drawn, else sliding there.
   *
   * @param top - The week, by its number in the track
   */
  syncTrack(top: number): void {
    const box = this._find();
    if (box !== this._box) {
      this.leaveTrack();
      this._box = box;
      if (box && typeof ResizeObserver !== 'undefined') {
        this._watch ??= new ResizeObserver(() => this._measure());
        this._watch.observe(box);
      }
    }
    if (!box) return;
    if (this._measure() || this._top === null) this._put(top);
    else this.moveTo(top);
  }

  /** Reads how tall a week is; whether that changed, which puts the weeks where they stood. */
  private _measure(): boolean {
    const box = this._box;
    // Whole pixels, so a week's place is the same number to the card and to the browser.
    const week = Math.floor((box?.clientHeight ?? 0) / this._weeks);
    if (!box || week === this._week) return false;
    // None while hidden, after which the browser may have the box at its start.
    this._week = week;
    if (week === 0) return false;
    box.style.setProperty(WEEK, `${week}px`);
    if (this._top !== null) this._put(this._top);
    return true;
  }

  /**
   * Moves the weeks on: sliding, one move taking over from another where it stands. For a viewer who
   * asked for less motion they change at once, and not more often than an eye follows.
   *
   * @param top - The week to put first in view
   */
  moveTo(top: number): void {
    if (top === this._top || !this._box) return;
    clearTimeout(this._later);
    const still = prefersReducedMotion();
    const wait = still ? FOLLOW.still - (performance.now() - this._movedAt) : 0;
    if (wait > 0) {
      this._later = setTimeout(() => this.moveTo(top), wait);
      return;
    }
    const from = this._box.scrollTop - this._offset();
    this._put(top);
    this._movedAt = performance.now();
    if (still) return;
    let by = this._box.scrollTop - from;
    if (Math.abs(by) > FOLLOW.far * this._week) by = Math.sign(by) * this._week;
    const weeks = this._box.querySelector<HTMLElement>('.month-track-weeks');
    if (Math.abs(by) < 1 || typeof weeks?.animate !== 'function') return;
    this._slide = weeks.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
      duration: FOLLOW.glide,
      easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)',
    });
    this._slide.finished?.catch(() => undefined);
  }

  private _put(top: number): void {
    this._slide?.cancel();
    this._slide = null;
    this._top = top;
    if (this._box && this._week > 0) this._box.scrollTop = top * this._week;
  }

  /** How far the weeks still are from where they come to rest. */
  private _offset(): number {
    const target = (this._slide?.effect as KeyframeEffect | undefined)?.target;
    if (this._slide?.playState !== 'running' || !target) return 0;
    const at = getComputedStyle(target).transform;
    return at === 'none' ? 0 : new DOMMatrixReadOnly(at).m42;
  }

  /** Lets go of the box, as the card draws none or leaves the page. */
  leaveTrack(): void {
    clearTimeout(this._later);
    this._slide?.cancel();
    this._slide = null;
    this._watch?.disconnect();
    this._box = null;
    this._week = 0;
    this._top = null;
  }
}
