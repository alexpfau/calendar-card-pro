/**
 * The track the months stand on where they are side by side: four years of them, a year before the one
 * holding today to two after it, scrolled sideways and resting on whole months. It says which month is
 * the first in view, and brings another one there.
 *
 * Months are counted in months since year 0, so that a page is a sum.
 */

import type { YearMonth } from './months';

const YEAR = 12;

/**
 * How many months on each side have their days before a scroll begins, since none is drawn on its way
 * (`YearColumns._monthsNow`): more than a turn of a mouse's wheel or a flick brings. A whole year goes
 * on to all of the next.
 */
const BESIDE = 8;

/** How many of them come with the first picture and with a page turned: what one flick brings. */
const NEAR = 4;

/** How long a scroll begun here may stand still before it is taken to have ended somewhere else. */
const STILL = 160;

/**
 * A month as a number.
 *
 * @param month - The month
 * @returns The months since year 0
 */
export const monthNumber = ({ year, month }: Pick<YearMonth, 'year' | 'month'>): number =>
  year * YEAR + month;

/** What the track is laid out by. */
export interface TrackLayout {
  /** The first month of the year that holds today, and today's. */
  readonly start: number;
  readonly now: number;
  /** The months side by side, and the width of one. */
  readonly count: number;
  readonly month: number;
}

/** What it asks of the view. */
export interface TrackHost {
  rightToLeft(): boolean;
  /** Another month is the first in view. */
  moved(): void;
}

export class Track {
  constructor(private readonly _host: TrackHost) {}

  /** The first month in view, or undefined at home. */
  private _first: number | undefined;
  /** Whether somebody turned or scrolled it since a month was last brought into view. */
  private _isRead = false;
  /** Whether the months further out are drawn too, once what is in view stands ({@link BESIDE}). */
  isFilled = false;
  /** How many years on the track's own four begin, for a day that lies past them. */
  private _around = 0;
  private _layout: TrackLayout | undefined;
  private _element: HTMLElement | undefined;
  /** What the element was last placed for, and on which month. */
  private _placed = '';
  private _at: number | undefined;
  /** Whether the next place is scrolled to, rather than stood on. */
  private _glides = false;
  /** Where a scroll begun here leads, and what ends it where it doesn't arrive. */
  private _leads: number | undefined;
  private _still: ReturnType<typeof setTimeout> | undefined;
  /** The month that was first before, while the track scrolls from it. */
  private _from: number | undefined;

  /**
   * Takes what the months are drawn with.
   *
   * @param layout - Their number and width, and where today is
   */
  lay(layout: TrackLayout): void {
    this._layout = layout;
  }

  private get _laid(): TrackLayout {
    return this._layout!;
  }

  /** The first and the last month of the track. */
  get ends(): readonly [first: number, last: number] {
    const first = this._laid.start + (this._around - 1) * YEAR;
    return [first, first + 4 * YEAR - 1];
  }

  /**
   * The month home begins with, in the year that holds today: the year's first while today's is in view
   * beside it, else today's, or an earlier one so that the year's last ends the page.
   */
  get home(): number {
    const { count, start, now } = this._laid;
    return now < start + count ? start : Math.min(now, start + YEAR - count);
  }

  /** The first month in view. */
  get first(): number {
    return this._aligned(this._first ?? this.home);
  }

  /**
   * The months to draw days for: those in view, those a scroll passes, and those one may bring. Until
   * nothing moves that is the nearest of these alone, and what is drawn of the others stays.
   *
   * @param drawn - The first and the last month drawn before, where they were as wide
   * @returns The first and the last
   */
  reach(drawn?: readonly [first: number, last: number]): readonly [first: number, last: number] {
    const { count } = this._laid;
    const [from, to] = [this.first, this._from ?? this.first].sort((a, b) => a - b);
    const last = to + count - 1;
    const most = count === YEAR ? YEAR : BESIDE;
    if (this.isFilled) return [from - most, last + most];
    const near = [from - NEAR, last + NEAR] as const;
    if (!drawn || drawn[0] > near[1] || drawn[1] < near[0]) return near;
    return [
      Math.min(near[0], Math.max(drawn[0], from - most)),
      Math.max(near[1], Math.min(drawn[1], last + most)),
    ];
  }

  /** Whether a scroll begun here is still on its way. */
  get glides(): boolean {
    return this._leads !== undefined;
  }

  /** The month that was first before, while the track scrolls from it. */
  get passing(): number | undefined {
    return this._from;
  }

  /** Whether somebody turned or scrolled it since a month was last brought into view. */
  get isRead(): boolean {
    return this._isRead;
  }

  /** Whether other months are in view than at home. */
  get away(): boolean {
    return this._layout !== undefined && this.first !== this._aligned(this.home);
  }

  /** A whole year in view begins where years do, and no page leaves the track. */
  private _aligned(month: number): number {
    const { count, start } = this._laid;
    const at = count === YEAR ? start + Math.floor((month - start) / YEAR) * YEAR : month;
    const [first, last] = this.ends;
    return Math.min(last - count + 1, Math.max(first, at));
  }

  /**
   * Turns pages of the months in view.
   *
   * @param by - How many, less than 0 for back
   * @returns Whether there was one to turn to
   */
  turn(by: number): boolean {
    const before = this.first;
    this._go(before + by * this._laid.count);
    this._isRead ||= this.first !== before;
    return this.first !== before;
  }

  /** The first month of the page that way, or undefined where there is none. */
  pageBeside(by: -1 | 1): number | undefined {
    const first = this._aligned(this.first + by * this._laid.count);
    return first === this.first ? undefined : first;
  }

  /** Goes back to the months of today, the track with it. */
  goHome(): void {
    const before = this.first;
    this._around = 0;
    this._isRead = false;
    this._go(undefined, before);
  }

  /**
   * Brings a month into view: as the first one, unless it is in view already.
   *
   * @param month - The month
   */
  show(month: number): void {
    const { start, count } = this._laid;
    const before = this.first;
    this._isRead = false;
    const [first, last] = this.ends;
    if (month < first || month > last) this._around = Math.floor((month - start) / YEAR);
    if (month < before || month >= before + count) this._go(month, before);
  }

  /**
   * Brings a month into view with as few others turned as it takes, for a reader who goes there.
   *
   * @param month - The month
   * @returns Whether the track holds it
   */
  bring(month: number): boolean {
    const { count } = this._laid;
    const [first, last] = this.ends;
    if (month < first || month > last) return false;
    const before = this.first;
    if (month >= before && month < before + count) return true;
    this._isRead = true;
    // A whole year is turned to; of fewer months it comes in from its side.
    this._go(month < before || count === YEAR ? month : month - count + 1, before);
    return true;
  }

  /** The month to keep as the first: none where that is home, which goes on with the days. */
  private _asFirst(month: number): number | undefined {
    const { home } = this;
    const [first, last] = this.ends;
    const isHome = home >= first && home <= last && this._aligned(month) === this._aligned(home);
    return isHome ? undefined : month;
  }

  private _go(month: number | undefined, before = this.first): void {
    this._first = month === undefined ? undefined : this._asFirst(month);
    if (this.first === before) return;
    this._from = before;
    this._glides = true;
    this.isFilled = false;
    this._host.moved();
  }

  /**
   * Has the track stand where it should, once the months are drawn.
   *
   * @param element - What scrolls
   * @param top - Where its days should stand, or undefined to leave them
   */
  place(element: HTMLElement, top?: number): void {
    if (element !== this._element) {
      this._element?.removeEventListener('scroll', this._scrolled);
      element.addEventListener('scroll', this._scrolled, { passive: true });
      this._element = element;
      this._placed = '';
    }
    const { month } = this._laid;
    const [begins] = this.ends;
    const laid = `${element.clientWidth} ${month} ${begins}`;
    const left = this._way * (this.first - begins) * month;
    const stays = laid === this._placed && this.first === this._at;
    const glides = this._glides && laid === this._placed;
    this._glides = false;
    // Both ways in one: a scroller asked for its days alone would stop on its way to a month.
    if (glides || (stays && top !== undefined && this._leads !== undefined)) {
      this._leads = left;
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollTo({ left, top, behavior: calm ? 'auto' : 'smooth' });
      this._waitStill();
    } else {
      if (!stays) {
        this._end();
        element.scrollLeft = left;
      }
      if (top !== undefined) element.scrollTop = top;
    }
    this._placed = laid;
    this._at = this.first;
  }

  /** Lets go of what scrolls, as the card shows something else. */
  leave(): void {
    this._element?.removeEventListener('scroll', this._scrolled);
    this._element = undefined;
    this._placed = '';
    this._from = undefined;
    this.isFilled = false;
    this._end();
  }

  /** Which way the months run: a scroller counts back from 0 where they run to the left. */
  private get _way(): 1 | -1 {
    return this._host.rightToLeft() ? -1 : 1;
  }

  /** A scroll is over: the months it passed are drawn no longer. */
  private _end(): void {
    clearTimeout(this._still);
    this._leads = undefined;
    if (this._from === undefined) return;
    this._from = undefined;
    this._host.moved();
  }

  private _waitStill(): void {
    clearTimeout(this._still);
    this._still = setTimeout(() => {
      this._end();
      this._read();
    }, STILL);
  }

  private readonly _scrolled = (): void => {
    if (this._leads === undefined) {
      this._read();
      return;
    }
    // The month it leads to is said to be first already.
    if (Math.abs(this._element!.scrollLeft - this._leads) >= 1) this._waitStill();
    else this._end();
  };

  /** Takes in where somebody scrolled it. */
  private _read(): void {
    const element = this._element;
    const { month, count, start } = this._laid;
    const [begins] = this.ends;
    // What a browser moves while the months take another width says nothing of a reader.
    if (!element || this._placed !== `${element.clientWidth} ${month} ${begins}`) return;
    const at = begins + Math.round(Math.abs(element.scrollLeft) / month);
    const near = count === YEAR ? start + Math.round((at - start) / YEAR) * YEAR : at;
    const first = this._aligned(near);
    if (first === this.first) return;
    this._first = this._asFirst(first);
    this._at = first;
    this._isRead = true;
    this._host.moved();
  }
}
