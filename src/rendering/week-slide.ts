/**
 * The week over a single day turning with it (backlog item 1050): where another day is of another week,
 * the row goes with the days, under a finger, back again, and in from the same side. Within a week it
 * stands, and only its mark moves.
 *
 * It says what moves and when. The motion is the swipe's (`SwipeController`), one for both.
 */

import * as Dates from '../utils/dates';

/** What the turning week asks of the card. */
export interface WeekSlideHost {
  /** The day asked for that the row stands over, or null without one. */
  day(): Date | null;
  /** Whether a day is one of those the pages of its week show, as a working week's leave some out. */
  onPages(day: Date): boolean;
  /** Whether the finger is on the row, which turns a whole week. */
  overWeek(): boolean;
  row(): HTMLElement | null;
  weekOf(day: Date): Date;
}

/** One card's turning week. */
export class WeekSlide {
  constructor(private readonly _host: WeekSlideHost) {}

  /** The first day of the week last drawn, and the row it was drawn in. */
  private _drawn: { readonly start: number; readonly row: HTMLElement } | null = null;

  /** The row where the draw just made shows another week in it. */
  private _turned: HTMLElement | null = null;

  /**
   * Notes the week just drawn. After every draw of the row.
   *
   * @param day - The day it was drawn for, or null where it was not
   */
  weekDrawn(day: Date | null): void {
    const row = day && this._host.row();
    const was = this._drawn;
    this._drawn = row ? { start: this._host.weekOf(day).getTime(), row } : null;
    this._turned = row && was?.row === row && was.start !== this._drawn!.start ? row : null;
  }

  /** What comes in with the days just drawn: the row, where it shows another week with them. */
  get arrivesToo(): HTMLElement[] {
    return this._turned ? [this._turned] : [];
  }

  /**
   * What goes with the days under a finger. They turn from the day asked for, while another week may
   * still be the one drawn.
   *
   * @param direction - Which way they would turn: `-1` back, `1` forward
   * @returns The row, where that leads to another week than it shows
   */
  turnsToo(direction: -1 | 1): HTMLElement | null {
    const { _host: host, _drawn: drawn } = this;
    const day = host.day();
    if (!day || !drawn) return null;
    const next = Dates.addDays(day, direction * (host.overWeek() ? 7 : 1));
    const stays = host.weekOf(next).getTime() === drawn.start && host.onPages(next);
    return stays ? null : drawn.row;
  }
}
