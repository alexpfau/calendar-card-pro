/**
 * What the forms of a year share whose months stand on a track (`columns-track.ts`): which months are
 * in view and what they are called, where another day is brought to, which years that asks for, and that
 * nothing is drawn anew while somebody scrolls.
 */

import { type MonthRange, Track } from './columns-track';
import type { DayHolds } from './grid-parts';
import { type YearHeading, monthsHeading } from './heading';
import type { Look } from './measure';
import { type YearMonth, firstOf, monthNumber } from './months';
import * as Zone from '../utils/zone';

const YEAR = 12;

/**
 * How near the end of the years loaded the months in view come before the next one is asked for, in
 * months, once somebody scrolled: a whole year, so that one beside those on screen is always here or on
 * its way. At home it is as many as are in view.
 */
const LEAD = 12;

/** How long nothing may have moved before it is at rest. */
export const REST = 200;

/** What a form with a track asks of the card, and of the view it is in. */
export interface TrackFormHost {
  language(): string;
  rightToLeft(): boolean;
  /** How wide the calendar is, or null before the card was measured. */
  widthPx(): number | null;
  /** Whether the view is still on its way in, which a draw of the months further out would hold up. */
  arrives(): boolean;
  requestUpdate(): void;
  /** Other months are in view, and nothing else of the card changes until they come to rest. */
  renamed(): void;
  /** Nothing moves any more: what was scrolled or turned has come to rest. */
  rested(): void;
  /** Somebody scrolls the months, within one longer than the card too. */
  scrolled(): void;
  /** The twelve months of the year that holds today, or of one so many years on. */
  months(turned: number): ReadonlyArray<YearMonth>;
}

/** What each day's list holds in a year, month by month. */
export type DaysHeld = ReadonlyArray<ReadonlyArray<DayHolds>>;

/** What the days of months on a track are named with, for whose eyes. */
export interface NamedBy {
  /** What each day's list holds in a year, month by month; undefined until it is counted. */
  readonly holds: (turned: number) => DaysHeld | undefined;
  /** What the to-dos of a day say of themselves, '' on a card without any. */
  readonly todosOn: (day: Date) => string;
  /** What decides which events a viewer sees and what they are called: another one once that changed. */
  readonly sight: object;
}

/** The years on screen, and those to load ahead, by how many on from today's each is. */
export interface YearsInView {
  readonly shown: ReadonlyArray<number>;
  readonly ahead: ReadonlyArray<number>;
  /** Those the track still scrolls away from, which nothing more is asked for. */
  readonly passing: ReadonlyArray<number>;
}

/** The month a day is in, as a number. */
export const numberOf = (day: Date): number =>
  monthNumber({ year: Zone.year(day), month: Zone.month(day) });

/** A year whose months stand on a track, and `Drawn` what it draws of them. */
export abstract class TrackForm<Host extends TrackFormHost, Drawn> {
  constructor(
    protected readonly _host: Host,
    down = false,
  ) {
    this._track = new Track({
      down,
      rightToLeft: () => this._host.rightToLeft(),
      moved: () => {
        if (this.isHeld) this._host.renamed();
        else this._host.requestUpdate();
      },
      scrolled: () => this._host.scrolled(),
    });
  }

  protected readonly _track: Track;
  private _resting: ReturnType<typeof setTimeout> | undefined;
  /** Whether somebody's scroll is under way, and what was drawn before it, for which size and months. */
  protected _rolls = false;
  private _shown:
    | {
        readonly drawn: Drawn;
        readonly of: string;
        readonly from: number;
        readonly to: number;
        /** What the days of each year were named with, and for whose eyes. */
        readonly holds: ReadonlyMap<number, DaysHeld>;
        readonly sight: object;
      }
    | undefined;

  /** The day that has focus. */
  protected _held: Date | undefined;
  /** That day during a scroll, and what its to-dos said as it was last drawn. */
  private _heldSays: { readonly day: Date; readonly says: string } | undefined;
  /** What was said over the months as they were last drawn. */
  private _said: string | undefined;

  /**
   * Whether a scroll is under way over months that are drawn: each draw is the whole card's, so until it
   * rests its heading alone follows it, and what comes in of its years waits.
   */
  get isHeld(): boolean {
    const { first, count, passing, glides } = this._track;
    const was = this._shown;
    if (!this._rolls || !was || passing !== undefined || glides) return false;
    return first >= was.from && first + count - 1 <= was.to;
  }

  /** The width the calendar had as the year was left, until its months are drawn again. */
  private _leftAt: number | null | undefined;
  private _seenIn: Look | undefined;

  /**
   * What the months were last drawn in, kept while something else is shown: back at the same width they
   * are right in the first draw, rather than guessed and drawn twice.
   */
  protected get _look(): Look | undefined {
    const isOff = this._leftAt !== undefined && this._leftAt !== this._host.widthPx();
    return isOff ? undefined : this._seenIn;
  }

  protected set _look(look: Look | undefined) {
    this._seenIn = look;
  }

  /** Lays the track for the room there is. */
  protected abstract _lay(): unknown;

  /** Which days of a month in view are in sight, first and last; undefined while anything moves. */
  abstract get sight(): readonly [first: number, last: number] | undefined;

  //---------------------------------------------------------------------------
  // THE MONTHS
  //---------------------------------------------------------------------------

  /** How many years on from the one holding today a month's is. */
  protected _yearOf(month: number): number {
    return Math.floor((month - this._startOf(0)) / YEAR);
  }

  /** The first month of the year so many years on. */
  protected _startOf(year: number): number {
    return monthNumber(this._host.months(0)[0]) + year * YEAR;
  }

  protected _month(month: number): YearMonth {
    const year = this._yearOf(month);
    return this._host.months(year)[month - this._startOf(year)];
  }

  private _from(first: number, count: number): YearMonth[] {
    return Array.from({ length: count }, (_, at) => this._month(first + at));
  }

  /** The months in view. */
  get inView(): YearMonth[] {
    this._lay();
    return this._from(this._track.first, this._track.count);
  }

  /** What the months in view are called. */
  get heading(): YearHeading {
    return monthsHeading(this.inView, this._host.language());
  }

  /**
   * What the months are called that a page turned leads to.
   *
   * @param by - -1 for the page before, 1 for the next
   * @returns The months, or undefined at the track's end and as long as they aren't sure
   */
  beside(by: -1 | 1): string | undefined {
    if (!this.isSure) return undefined;
    const first = this._track.pageBeside(by);
    if (first === undefined) return undefined;
    return monthsHeading(this._from(first, this._track.countFrom(first)), this._host.language())
      .range;
  }

  /** The day a date picker opens on, and the year's other forms go on from. */
  get day(): Date {
    const now = new Date();
    const months = this.inView;
    return months.some((each) => monthNumber(each) === numberOf(now)) ? now : firstOf(months[0]);
  }

  /** The day a viewer went to by turning or scrolling the months, or null where nobody did. */
  get dayRead(): Date | null {
    return this._track.isRead ? this.day : null;
  }

  /** Whether other months are in view than at home. */
  get away(): boolean {
    this._lay();
    return this._track.away;
  }

  /** The first month in view, in months since year 0. */
  get first(): number {
    this._lay();
    return this._track.first;
  }

  /** The years the months in view are in, and the next ones as they come near. */
  get years(): YearsInView {
    this._lay();
    const { first, away, count, passing: from } = this._track;
    const last = first + count - 1;
    const [begins, ends] = this._track.ends;
    const yearsOf = (months: ReadonlyArray<number>) => [
      ...new Set(months.map((each) => this._yearOf(each))),
    ];
    const shown = yearsOf([first, last]);
    const lead = away ? LEAD : count;
    const near = [Math.max(begins, first - lead), Math.min(ends, last + lead)];
    const ahead = yearsOf(near).filter((each) => !shown.includes(each));
    const passing =
      from === undefined ? [] : [from, from + count - 1].map((at) => this._yearOf(at));
    return { shown, ahead, passing };
  }

  //---------------------------------------------------------------------------
  // GOING ELSEWHERE
  //---------------------------------------------------------------------------

  /**
   * Turns a page of the months in view.
   *
   * @param by - -1 for back, 1 for on
   * @param glides - Whether it is scrolled to, rather than there at once
   */
  turn(by: -1 | 1, glides = true): void {
    this._lay();
    this._track.turn(by, glides);
  }

  /** Whether that was sure as the ways on were last said, until the months are drawn. */
  protected _saidSure: boolean | undefined;

  /** Whether a page can be turned that way, or may be once it is sure what the months in view are. */
  leadsOn(by: -1 | 1): boolean {
    this._saidSure = this.isSure;
    return this._saidSure ? this._track.pageBeside(by) !== undefined : this._track.mayTurn(by);
  }

  /** Whether what the pages beside the months in view hold is sure: a turn before that waits. */
  get isSure(): boolean {
    this._lay();
    return this._track.isSure;
  }

  /**
   * Brings a day into view, or the name of its month, as the keyboard goes there.
   *
   * @param day - Any moment of the day
   * @param onName - Whether the month's name is what is gone to
   * @returns Whether the track holds it
   */
  reach(day: Date, onName: boolean): boolean {
    this._lay();
    const { first } = this._track;
    const month = numberOf(day);
    if (!this._track.bring(month)) return false;
    // A name in view that is drawn already has nothing to be drawn for.
    const was = this._shown;
    const isDrawn = was !== undefined && month >= was.from && month <= was.to;
    if (!onName || !isDrawn || this._track.first !== first) this._host.requestUpdate();
    return true;
  }

  /** Goes back to the months of today. */
  goHome(): void {
    this._lay();
    this._track.goHome();
    this._host.requestUpdate();
  }

  /**
   * Brings a day into view.
   *
   * @param day - Any moment of it
   */
  show(day: Date): void {
    this._lay();
    this._track.show(numberOf(day));
    this._host.requestUpdate();
  }

  /**
   * Goes on from the day another form of the year was at: home, where that is this month.
   *
   * @param day - The day
   */
  goOn(day: Date): void {
    this._lay();
    const { first, count } = this._track;
    const [month, now] = [numberOf(day), numberOf(new Date())];
    if (month === now && (now < first || now >= first + count)) this.goHome();
    else this.show(day);
  }

  //---------------------------------------------------------------------------
  // AT REST
  //---------------------------------------------------------------------------

  /** Whether it is somewhere on the way to where it rests. */
  protected get _moves(): boolean {
    return this._rolls || this._track.glides;
  }

  /** Has the months further out drawn once what is in view stands. */
  protected _fillSoon(): void {
    if (!this._track.isFilled && this._resting === undefined) this.restSoon();
  }

  /** Says so once nothing has moved for a while, and has the months further out drawn by then. */
  restSoon(): void {
    clearTimeout(this._resting);
    this._resting = setTimeout(() => {
      if (this._host.arrives()) {
        this.restSoon();
        return;
      }
      const isDue = this._rolls || !this._track.isFilled;
      this._resting = undefined;
      this._rolls = false;
      this._heldSays = undefined;
      this._track.isFilled = true;
      if (isDue) this._host.requestUpdate();
      this._host.rested();
    }, REST);
  }

  /**
   * What is said over the months, held while somebody scrolls: anything added there may lay them out
   * anew, which has WebKit go on to the next stop.
   *
   * @param says - What there is to say
   * @returns What to say now
   */
  protected _saysNow(says: string | undefined): string | undefined {
    if (!this._rolls) this._said = says;
    return this._said;
  }

  /**
   * The months, as they were as long as a scroll is under way and brings in none that isn't drawn.
   * WebKit snaps at once where anything in a scroller is laid out anew, contained or not, and its own
   * snapping then goes a month further than the scroll did.
   *
   * What a viewer may see goes first: once that changed, or what a day was named with is good no
   * longer, they are drawn at once.
   *
   * @param of - What they are sized by
   * @param by - What their days are named with
   * @param draw - Draws those of the track from one month to another
   * @returns What was drawn last, or is drawn now
   */
  protected _monthsNow(of: string, by: NamedBy, draw: (range: MonthRange) => Drawn): Drawn {
    // Drawn again, and a measure of another width says nothing any more.
    const seen = this._look;
    this._leftAt = undefined;
    this._look = seen;
    const { first, passing, glides, count } = this._track;
    const last = first + count - 1;
    const was = this._shown;
    const isThere = was?.of === of && first >= was.from && last <= was.to;
    const { shown } = this.years;
    // A year that went out of view is counted no longer, but a day of it may have focus still.
    const day = this._rolls ? this._held : undefined;
    const held = day && { day, says: by.todosOn(day) };
    const before = this._heldSays;
    this._heldSays = held;
    const isSame =
      !held || before?.day.getTime() !== held.day.getTime() || before.says === held.says;
    const isStill = () =>
      was!.sight === by.sight &&
      isSame &&
      shown.every((year) => !was!.holds.has(year) || by.holds(year) === was!.holds.get(year));
    const waits = this._rolls && passing === undefined && !glides;
    if (was && isThere && waits && isStill()) return was.drawn;
    const [from, to] = this._track.reach(was?.of === of ? [was.from, was.to] : undefined);
    const drawn = draw([from, to]);
    const holds = new Map<number, DaysHeld>();
    for (const year of new Set([from, first, last, to].map((at) => this._yearOf(at)))) {
      const held = by.holds(year);
      if (held) holds.set(year, held);
    }
    this._shown = { drawn, of, from, to, holds, sight: by.sight };
    return drawn;
  }

  /** Lets go, as the card shows something else; its place is kept for the way back. */
  leave(): void {
    this._leftAt ??= this._host.widthPx();
    this._track.leave();
    clearTimeout(this._resting);
    this._resting = undefined;
    this._rolls = false;
    this._shown = this._heldSays = undefined;
  }
}
