/**
 * The week over a single day as it slides to another (backlog item 1138): this week's dates go out to the
 * side and the next one's come in right behind them, under a finger and by themselves. It is the days'
 * own slide (`grid-track.ts`), on a track on which a week's place is its number.
 *
 * One of the two leads, whichever a hand or an arrow moved last. A finger or a wheel on the week takes the
 * week alone; where it is left for another one, the day goes on by a page to the same weekday. Days that go
 * over the week's edge take the week along.
 *
 * The weeks that pass are drawn from the touch until they rest (`week-row.ts` › `WeekPage`), over the row,
 * which has its own dates again then.
 */

import { GridTrack } from './grid-track';
import { swipeTo } from './swipe';
import * as Constants from '../config/constants';
import * as Dates from '../utils/dates';
import * as Paging from '../utils/paging';

/** How long a week takes to where a finger left it for, in milliseconds. */
const WEEK_MS = 300;

/** How long a finger that has yet to move anything may be about to, in milliseconds: a busy page hears it late. */
const RESTS = 150;

/** A week drawn to slide past. */
export interface WeekPage {
  /** Its number, and how many weeks after the one in view at rest it stands. */
  readonly number: number;
  readonly at: number;
  readonly start: Date;
  /** Its day that is open, or was or would be as it is the week in view, by its key; empty where it has none. */
  readonly marked: string;
}

/** What the week asks of the card. */
export interface WeekSlideHost {
  cardRightToLeft(): boolean;
  /** Whether a finger turns the card's days at all. */
  canSwipeDates(): boolean;
  /** The day the row is drawn for, or null without one. */
  day(): Date | null;
  /** The day asked for, which the row may still have to come to. */
  dayAsked(): Date | null;
  /** Whether nothing moves the day under it. */
  dayStands(): boolean;
  row(): HTMLElement | null;
  weekOf(day: Date): Date;
  /** Draws the row alone. */
  drawWeek(): void;
  /** Hears that a finger is on the week, so that those beside it may be asked for. */
  weekTouched(day: Date): void;
  /**
   * Shows the same weekday of another week in the day's place.
   *
   * @param day - The day
   * @param by - Which way, back below 0
   */
  turnWeeks(day: Date, by: number): void;
}

/** One card's week. */
export class WeekSlide {
  constructor(private readonly _host: WeekSlideHost) {}

  /** The first day of the week numbered 0. */
  private readonly _origin = new Paging.KeptDay();
  /** How wide a week is. */
  private _step = 0;
  /** Whether the weeks that pass are drawn. */
  private _isOn = false;
  /** The day open once they rest, by its key. */
  private _open = '';
  /** The day marked in each of them that was or is the open day's week, by its number. */
  private readonly _marked = new Map<number, string>();
  /** Whether a hand took them, which goes to the same weekday of another. */
  private _isTaken = false;
  /** Whether the day under them has them along. */
  private _isLed = false;
  /** Whether they stand at a week the row has yet to be drawn for. */
  private _waits = false;
  /** The week they stood at or were on their way to as a hand took them. */
  private _from: number | null = null;
  /** The week they set off to just now, which ends the slide before it first. */
  private _setsOffTo: number | null = null;
  /** The week before the one the last draw turned to, told once (`arrives`). */
  private _was: number | null = null;
  /** Whether a finger is on it, and until when a click is one's that moved the week, or stopped it. */
  private _isTouched = false;
  /** From when on that finger is taken to rest. */
  private _rests = 0;
  private _refuses = 0;
  /** The row they slide in. */
  private _row: HTMLElement | null = null;
  private _listens = new AbortController();

  private readonly _track: GridTrack = new GridTrack({
    parts: (row) => [...row.querySelectorAll<HTMLElement>('.week-page')],
    touches: () => {
      this._isTouched = true;
      this._rests = performance.now() + RESTS;
    },
    wheels: () => {
      const isAnew = this._from === null;
      this._from ??= this._track.lands;
      this._takes(isAnew);
    },
    // The next ones are drawn as a hand goes on (`_follow`).
    reach: () => [-Infinity, Infinity],
    // At rest the row's own dates stand.
    stands: () => undefined,
    // One week gives way to the other as far as it is out of view.
    fades: (page, at) => Math.max(0, 1 - Math.abs(Number(page.dataset.week) - at)),
    startOf: () => 0,
    pressHeld: () => false,
    comes: () => undefined,
    rests: () => this._rested(),
    moved: () => this._moved(),
    held: (isHeld) => {
      if (isHeld) this._touched();
      else this._lifted();
    },
    swiped: (from, down, at, speed, way) =>
      swipeTo({ from, down, at, speed, way, step: this._step, count: 1 }, (week, by) => week + by),
    slide: (week, _ms, speed) => this._left(week, speed),
  });

  /** Whether a finger pulls it, or may be about to: one that only rests on it does not. */
  get isPulled(): boolean {
    return this._isTouched && performance.now() < this._rests;
  }

  /** Whether the week moves, or a hand is on it. */
  get moves(): boolean {
    return this._isOn;
  }

  /** The day that is open once all is at rest, which the row may not say yet. */
  private get _goesTo(): Date | null {
    return this._host.dayAsked() ?? this._host.day();
  }

  private _numberOf(day: Date): number {
    const week = this._host.weekOf(day);
    const origin = this._origin.day ?? (this._origin.day = week);
    return Math.round(Dates.getCalendarDayDiff(origin, week) / 7);
  }

  /** The weeks to draw over the row: those in view, the one they go to, and one to either side of it. */
  get pages(): WeekPage[] {
    const origin = this._origin.day;
    // The card's weeks may start on another day since.
    if (!this._isOn || !origin || +this._host.weekOf(origin) !== +origin) return [];
    const { span, lands, base } = this._track;
    // While they wait the one they came to stands alone: those beside it reach into the card's padding.
    const beside = this._waits ? 0 : 1;
    const first = Math.min(Math.floor(span[0]), lands - beside);
    const last = Math.max(Math.ceil(span[1]), lands + beside);
    return Array.from({ length: last - first + 1 }, (_week, nth) => ({
      number: first + nth,
      at: first + nth - base,
      start: Dates.addDays(origin, 7 * (first + nth)),
      marked: this._markOf(first + nth),
    }));
  }

  /**
   * The day marked in a week. Under a hand each has its own from the start: moved from one to the other as the
   * hand leaves them, two tiles would be drawn in the very picture that is to start the slide.
   */
  private _markOf(week: number): string {
    const own = this._marked.get(week);
    if (own !== undefined || !this._isTaken) return own ?? '';
    const open = Paging.pageStart(this._open);
    return Paging.pageKey(Dates.addDays(open, 7 * (week - this._numberOf(open))));
  }

  //---------------------------------------------------------------------------
  // A HAND ON THE WEEK
  //---------------------------------------------------------------------------

  private _touched(): void {
    this._from ??= this._track.lands;
    // What it stops takes its click, too.
    this._refuses = this._isOn ? Infinity : 0;
    this._takes(true);
    const day = this._host.day();
    if (day) this._host.weekTouched(day);
  }

  /**
   * A hand has them: each says which day it would open.
   *
   * @param isAnew - Whether it only just took them, so that it goes on from the day asked for last
   */
  private _takes(isAnew = false): void {
    const marks = (): string => this.pages.map(({ marked }) => marked).join();
    const day = this._goesTo;
    const were = marks();
    this._isTaken = true;
    if (isAnew && this._isOn && day) {
      this._marked.clear();
      this._opens(day);
    }
    if (!this._isOn || this._waits) this._begin(day);
    else if (marks() !== were) this._host.drawWeek();
  }

  /**
   * Draws the weeks there are to see, still under the row's own dates, where they are not there yet.
   *
   * @param day - The day that is open
   */
  private _begin(day = this._host.day()): void {
    if (!day || (this._isOn && !this._waits)) return;
    if (!this._isOn) {
      this._marked.clear();
      this._opens(day);
    }
    this._isOn = true;
    this._waits = false;
    this._host.drawWeek();
  }

  /** Has them seen in the place of the row's own dates, or those again. */
  private _shows(areSeen: boolean): void {
    this._host.row()?.toggleAttribute('data-slides', areSeen);
  }

  private _moved(): void {
    this._isLed = false;
    this._rests = Infinity;
    if (this._isTouched) this._refuses = Infinity;
    // A slide that was over may have been heard of only as the hand moved them.
    this._takes();
    this._shows(true);
    this._follow();
  }

  /** Draws the next ones where some that are in view, or come by, are not there yet. */
  private _follow(): void {
    const [from, to] = this._track.span;
    const row = this._host.row();
    const has = (week: number): boolean => !!row?.querySelector(`[data-week='${week}']`);
    if (!has(Math.floor(from)) || !has(Math.ceil(to))) this._host.drawWeek();
  }

  private _lifted(): void {
    this._isTouched = false;
    this._from = null;
    if (this._refuses > 0) {
      this._refuses = performance.now() + Constants.TIMING.DERIVED_CLICK_WINDOW;
    }
    if (!this._track.glides) this._rested();
  }

  /**
   * A hand left them for a week, which the day under them goes to as well where it is another: so many weeks
   * on from the day asked for last, which an arrow may have moved since the week was turned.
   */
  private _left(week: number, speed: number): void {
    const by = week - (this._from ?? week);
    this._from = null;
    const day = Dates.addDays(this._goesTo ?? Paging.pageStart(this._open), 7 * by);
    if (by !== 0) this._host.turnWeeks(day, by);
    this._goes(this._numberOf(day), day, WEEK_MS, speed);
  }

  //---------------------------------------------------------------------------
  // THE DAY TAKES IT ALONG
  //---------------------------------------------------------------------------

  /**
   * The day under it is between two (`GridRunHost.dayBetween`): so is the week, where they are of two.
   *
   * @param one - The day before the other
   * @param other - The day after it
   * @param part - How much of the first is out of view
   */
  dayBetween(one: Date, other: Date, part: number): void {
    if (this._step === 0) return;
    const [from, to] = [this._numberOf(one), this._numberOf(other)];
    if (from === to && !this._isOn) return;
    // Two of other weeks are beside each other as a week was turned, which went its own way.
    if (![0, 1].includes(Dates.getCalendarDayDiff(one, other))) return;
    const at = from + (to - from) * part;
    this._track.lead(at);
    // After it, as that may be when a slide which was over is heard of.
    this._begin();
    this._isLed = true;
    this._isTaken = false;
    this._shows(true);
    this._follow();
  }

  /**
   * The day under it begins to slide to another (`GridRunHost.dayGoes`): so does the week, as long, as fast
   * in parts of its width, where that day is of another one, or a hand has the week between two.
   *
   * @param day - That day
   * @param ms - How long it takes
   * @param share - How fast it sets off, in parts of its width a millisecond
   */
  dayGoes(day: Date, ms?: number, share?: number): void {
    if (this._step === 0) return;
    const week = this._numberOf(day);
    const { goal } = this._track;
    if (week === goal && !this._isLed) {
      this._marks(day);
      return;
    }
    // From farther away it comes in right after the one before it.
    if (Math.abs(week - goal) > 1 && !this._isOn) this._track.put(week - Math.sign(week - goal));
    this._begin();
    this._isLed = false;
    this._goes(week, day, ms, share === undefined ? undefined : share * this._step);
  }

  /** The days just drawn come in from the side, by no slide of theirs: so does a week that came with them. */
  arrives(): void {
    const { _was: was } = this;
    const day = this._host.day();
    this._was = null;
    if (was === null || !day || this._isOn || this._step === 0) return;
    const week = this._numberOf(day);
    this._track.put(week - Math.sign(week - was));
    this._begin();
    this._goes(week, day);
  }

  private _goes(week: number, day: Date, ms?: number, speed?: number): void {
    this._waits = false;
    if (this._from !== null) this._from = week;
    // All of it before they set off, so that the picture which starts them has nothing else to lay out.
    this._marks(day);
    this._setsOffTo = week;
    this._track.goTo(week, ms, speed);
    this._setsOffTo = null;
    if (this._isOn) this._follow();
    if (this._isOn) this._shows(true);
  }

  private _opens(day: Date): void {
    this._open = Paging.pageKey(day);
    this._marked.set(this._numberOf(day), this._open);
  }

  /** Has the weeks that pass say which day is open once they rest. */
  private _marks(day: Date): void {
    const was = this._markOf(this._numberOf(day));
    this._opens(day);
    // As a hand leaves them there is nothing to draw: each write of a style would put off the slide's start.
    if (this._isOn && was !== this._open) this._host.drawWeek();
  }

  //---------------------------------------------------------------------------
  // AT REST
  //---------------------------------------------------------------------------

  /** They stand: the row has its dates again as soon as those are of this week. */
  private _rested(): void {
    // A finger that comes down as they arrive has them as they are.
    if (!this._isOn || this._track.held || this._isTouched) return;
    if (this._setsOffTo !== null && this._setsOffTo !== this._track.goal) return;
    const day = this._host.day();
    const asked = this._host.dayAsked();
    const isThere = (each: Date | null): boolean =>
      each === null || this._numberOf(each) === this._track.goal;
    if (isThere(day) || !isThere(asked)) this._ends();
    else if (!this._waits) {
      this._waits = true;
      // From where they stand now.
      this._host.drawWeek();
    }
  }

  private _ends(): void {
    if (!this._isOn) return;
    this._isOn = this._isLed = this._isTaken = this._waits = false;
    this._shows(false);
    this._host.drawWeek();
  }

  /**
   * After every draw of the row.
   *
   * @param day - The day it was drawn for, or null where it was not
   */
  drawn(day: Date | null): void {
    const row = day && this._host.row();
    if (!row || !this._host.canSwipeDates()) {
      this.leave();
      return;
    }
    // A week that starts on another day is another one, whatever its number.
    const { day: origin } = this._origin;
    if (origin && Dates.getCalendarDayDiff(origin, this._host.weekOf(day)) % 7 !== 0) this.leave();
    const week = this._numberOf(day);
    const isNew = this._row !== row;
    if (!this._isOn) {
      this._was = !isNew && week !== this._track.goal ? this._track.goal : null;
      if (isNew || week !== this._track.goal) this._track.put(week);
    }
    if (isNew) {
      this._listens.abort();
      this._listens = new AbortController();
      const listens = { capture: true, signal: this._listens.signal };
      row.addEventListener('click', this._clicked, listens);
      // A press of its own has a click of its own.
      const isNews = (): void => {
        if (!this._isTouched) this._refuses = 0;
      };
      row.addEventListener('pointerdown', isNews, listens);
      this._row = row;
    }
    // Nothing is read of it at rest, where that would lay the card out once more.
    if (!isNew && !this._isOn) return;
    // Of no width where the card is hidden, which it slides in all the same.
    this._step = row.querySelector<HTMLElement>('.week-page')?.offsetWidth || this._step || 1;
    this._track.lay(row, this._step, this._host.cardRightToLeft());
    if (this._waits && !this._track.glides) this._rested();
    // Nor does the day say where to where it was put somewhere under the hand that had it.
    if (this._isLed && this._host.dayStands()) {
      this._track.put(week);
      this._ends();
    }
  }

  /** The click of a finger that moved the week, or stopped it, opens no date. */
  private readonly _clicked = (ev: MouseEvent): void => {
    if (ev.detail === 0 || performance.now() >= this._refuses) return;
    this._refuses = 0;
    ev.preventDefault();
    ev.stopPropagation();
  };

  /** Lets go of the row, as it is no longer drawn or the card leaves the page. */
  leave(): void {
    if (!this._row) return;
    this._isOn = this._isLed = this._isTaken = this._waits = false;
    this._was = this._from = null;
    this._step = 0;
    this._refuses = 0;
    this._isTouched = false;
    this._origin.day = null;
    this._listens.abort();
    this._row.removeAttribute('data-slides');
    this._row = null;
    this._track.leave();
  }
}
