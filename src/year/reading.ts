/**
 * Where a reader is in the Planner where it scrolls: at a day it was brought to, today as a rule, or
 * wherever they scrolled it. What the year is drawn anew for, another height, another layout and back,
 * a day that ended, finds that place again; who stands at today stays there.
 */

import type { YearMonth } from './months';
import { FADE } from '../rendering/edge-fade';
import * as Zone from '../utils/zone';

/** A month at the top, and how much of it is scrolled away. */
interface Place {
  readonly month: YearMonth;
  readonly share: number;
}

const isIn = (day: Date) => (month: YearMonth) =>
  month.year === Zone.year(day) && month.month === Zone.month(day);

export class Reading {
  /** The day it was brought to, or undefined for today. */
  private _to: Date | undefined;
  /** Where somebody scrolled it since. */
  private _scrolled: Place | undefined;
  /** What it was last placed for, and where that left it. */
  private _drawn = '';
  private _put = 0;
  /** Where the day it was brought to has it, as long as nothing else was drawn since. */
  private _atDay: number | undefined;
  private _months: ReadonlyArray<YearMonth> = [];
  private _area: HTMLElement | undefined;

  /**
   * Brings a day's month into view at the next draw.
   *
   * @param day - Any moment of it; today, whichever day that is by then, where left out
   */
  bring(day?: Date): void {
    this._to = day;
    this._scrolled = undefined;
    this.forget();
  }

  /** Has the next draw find the place again, as after something else was drawn. */
  forget(): void {
    this._drawn = '';
  }

  /** Whether somebody scrolled it since it was brought to a day. */
  get isScrolled(): boolean {
    return this._scrolled !== undefined;
  }

  /** The day read: the one it was brought to, or the month at the top once somebody scrolled it. */
  get day(): Date {
    const now = new Date();
    if (!this._scrolled) return this._to ?? now;
    const { month } = this._scrolled;
    return isIn(now)(month) ? now : Zone.at(month.year, month.month, 1);
  }

  /**
   * Puts the Planner where it is read, if what decides that changed since.
   *
   * @param area - What scrolls
   * @param months - The year's months, as they are drawn
   * @param dates - The height of the dates, which stay at the top
   */
  place(area: HTMLElement, months: ReadonlyArray<YearMonth>, dates: number): void {
    this._watch(area);
    this._months = months;
    const drawn = this._drawing(area);
    if (drawn === this._drawn) return;
    this._drawn = drawn;
    const rows = area.querySelectorAll<HTMLElement>('.year-month');
    let top = 0;
    const at = this._scrolled?.month;
    const row = rows[months.findIndex(at ? (each) => sameMonth(each, at) : isIn(this.day))];
    if (row && at) top = row.offsetTop - dates + this._scrolled!.share * row.offsetHeight;
    // Just far enough to have the day's month whole above the fade, or its start where it is higher
    // than the room; a year without it starts at its top.
    else if (row) {
      const whole = row.offsetTop + row.offsetHeight + FADE - area.clientHeight;
      top = Math.min(whole, row.offsetTop - dates);
    }
    area.scrollTop = Math.max(0, Math.ceil(top));
    this._put = area.scrollTop;
    this._atDay = at ? undefined : this._put;
  }

  /** What the place depends on: the room, the rows, and which month today is in. */
  private _drawing(area: HTMLElement): string {
    const rows = [...area.querySelectorAll<HTMLElement>('.year-month')];
    const today = this._months.findIndex(isIn(new Date()));
    const [first] = this._months;
    return [
      area.clientHeight,
      first?.year,
      first?.month,
      today,
      ...rows.map((row) => row.offsetTop),
    ].join();
  }

  private _watch(area: HTMLElement): void {
    if (this._area === area) return;
    this._area?.removeEventListener('scroll', this._read);
    this._area = area;
    this._drawn = '';
    area.addEventListener('scroll', this._read, { passive: true });
  }

  /** Takes in where somebody scrolled it; not what the browser moved because the layout changed. */
  private readonly _read = (): void => {
    const area = this._area!;
    if (this._drawn === '' || this._drawn !== this._drawing(area)) return;
    const isAt = (put: number | undefined) =>
      put !== undefined && Math.abs(area.scrollTop - put) < 1;
    if (isAt(this._atDay)) this._scrolled = undefined;
    if (isAt(this._put) || isAt(this._atDay)) return;
    const dates = area.querySelector<HTMLElement>('.year-dates')?.offsetHeight ?? 0;
    const top = area.scrollTop + dates;
    const rows = [...area.querySelectorAll<HTMLElement>('.year-month')];
    const at = rows.findIndex((row) => row.offsetTop + row.offsetHeight > top);
    const month = this._months[at];
    if (!month) return;
    const share = Math.max(0, (top - rows[at].offsetTop) / rows[at].offsetHeight);
    this._scrolled = { month, share };
  };
}

const sameMonth = (a: YearMonth, b: YearMonth) => a.year === b.year && a.month === b.month;
