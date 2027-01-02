/**
 * List's columns as they scroll on without an end (`scroll`): which row stands at the top
 * of which column, which columns are drawn, and how the card's page follows the reader.
 *
 * The columns are numbered and stand on a track of many of them, all one width (`month-track.ts`), so
 * the scroll position is written by a move of the card's alone and never under a finger. They are
 * filled outward from one row (`utils/columns-flow.ts`), and those around the reader are drawn. Which
 * days there are comes from `list-days.ts`, and what the page says of itself and of its rows from
 * `list-columns-controller.ts`, which draws them. That alone imports this file, and makes one where the
 * columns first scroll on: no card without them needs it, nor `list-days.ts`, for its first draw.
 */

import {
  type DrawnPart,
  type EdgeNote,
  type ListColumnsDraw,
  type RowPlace,
  dayKey,
  dayRowCount,
  dayRowIdentity,
  dayRowKey,
  rowOf,
} from './list-columns';
import { type KnownDays, ListDays, type ListDaysHost, RUN_LOADS } from './list-days';
import { MonthTrack, type TrackLine } from './month-track';
import type * as Types from '../config/types';
import { afterTask, inTurn } from '../utils/after-paint';
import * as Flow from '../utils/columns-flow';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import * as Columns from '../utils/list-columns';
import { drawnFrom } from '../utils/month-follow';
import type { PageRange } from '../utils/paging';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

/** What the columns on the track ask of the card. */
export interface ListRunHost extends ListDaysHost {
  /** Makes a day the start of the card's page without turning to it (`PagesController.adoptPage`). */
  adoptPage(day: Date): boolean;
  cardRightToLeft(): boolean;
  isInitialLoad(): boolean;
  /** Leaves the dates a scroll came to unsaid. */
  leaveDatesUnsaid(): void;
  pageRequested(): string | null;
  pageShown(): string | null;
  /** Has the dates the card comes to said (`PagesController.sayDates`). */
  sayDates(): void;
}

/** What the track goes by, in numbers. */
const RUN = {
  /** How many columns it holds. */
  track: 8000,
  /** From how few columns before its ends it is laid anew at rest. */
  margin: 500,
  /** How many columns a hand finds past the last one, where the end can't move while it scrolls. */
  beyond: 40,
  /** How few columns may be left drawn on either side of those in view. */
  spare: 1,
  /** How tall a row or a date is taken for until it was measured, in pixels. */
  row: 52,
} as const;

/** A day's heights as last read, and how sure each is. */
export interface ReadDay {
  rows: number[];
  date: number;
  /** Which of the rows, and whether the date, were read rather than taken for some height. */
  readonly read: Set<number>;
  dateRead: boolean;
  /** What it drew when they were. */
  day: Types.EventsByDay;
}

/** The columns' sizes. */
export interface RunSize {
  readonly inView: number;
  readonly width: number;
  readonly room: number;
}

interface Column {
  /** Its parts by the days' dates, and what each day's rows drew as it was filled. */
  readonly parts: ReadonlyArray<{
    readonly key: string;
    readonly from: number;
    readonly to: number;
    readonly rows: string;
  }>;
  readonly full: boolean;
  /** Whether it has been on the page with every height read, after which it stays as it is in view. */
  stood?: boolean;
}

/** The room the note at an end takes with the last days, in pixels. */
const NOTE = 44;

/**
 * Whether a key moves the columns (`ListColumnsController.handleColumnsKeyDown`).
 *
 * @param ev - The key
 * @returns Whether it is one of theirs
 */
export const isColumnKey = (ev: KeyboardEvent): boolean =>
  !(ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) &&
  ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key);

/** How many of the columns seen are remembered, about a hundred turns of three. */
const SEEN = 300;

export class ListRun {
  private readonly _days: ListDays;
  private readonly _track: MonthTrack;

  private _size: RunSize | null = null;
  /** The days known as last asked for, and where each is by its date. */
  private _known: KnownDays | null = null;
  private _at = new Map<string, number>();
  /** Each day's heights at the width the columns have. */
  private _heights = new Map<string, ReadDay>();
  private _gap = 0;
  /** What stands above a day, by what parts it from the day before or from the heading. */
  private _leads = new Map<string, number>();

  /** The row everything is filled from, and the number of its column. */
  private _pin: { readonly number: number; readonly place: RowPlace } | null = null;
  private _columns = new Map<number, Column>();
  private _low = 0;
  private _high = -1;
  /**
   * Where the columns a reader has seen began, by the row the next one began with, the one seen last at the
   * end: once their days were let go of, a reader who turns back finds them cut as they were.
   */
  private readonly _seen = new Map<string, RowPlace>();
  /** Whether every day known on a side is in a column, or fills none by itself. */
  private _done = { low: false, high: false };

  /** The first column in view, and the leftmost of which anything is, by a hand's scroll. */
  private _top: number = RUN.track / 2;
  private _edge: number = RUN.track / 2;
  private _onward: -1 | 1 = 1;
  /** Whether a reader has moved since the card was opened or put somewhere. */
  private _moved = false;
  /** The first column drawn, and whether more than those in view are by now. */
  private _from: number | null = null;
  private _until = 0;
  private _wide = false;
  private _widens?: () => void;
  /** Where the arrows are to go once its days are there. */
  private _owes: number | null = null;
  /** The card's page as last followed, undefined before any, and the day it opened on then. */
  private _page: string | null | undefined;
  private _home = '';
  /** What was drawn last. */
  private _drew: { readonly month: string; readonly from: number } | null = null;

  /**
   * @param _host - The card
   * @param _scrolled - Hears that a hand moved the columns
   */
  constructor(
    private readonly _host: ListRunHost,
    private readonly _scrolled: (rests: boolean) => void,
  ) {
    this._days = new ListDays(_host);
    const across: TrackLine = {
      at: (box) => Math.abs(box.scrollLeft),
      put: (box, px) => (box.scrollLeft = _host.cardRightToLeft() ? -px : px),
      axis: 'scrollLeft',
      shift: (px) => `translateX(${_host.cardRightToLeft() ? -px : px}px)`,
      shifted: ({ m41 }) => (_host.cardRightToLeft() ? -m41 : m41),
      drawn: '.list-columns',
      far: Infinity,
      size: () => undefined,
      turnsBy: isColumnKey,
    };
    this._track = new MonthTrack(
      () => this._area,
      (box) => (box.clientWidth > 0 && this._size ? this._step : 0),
      (at, rests) => this._browsed(at, rests),
      () => undefined,
      () => 0,
      across,
      (top) => this._within(top),
      () => {
        if (this._waits) this._host.requestUpdate();
      },
    );
  }

  private _area: HTMLElement | null = null;

  /** From one column's start to the next one's, in pixels. */
  private get _step(): number {
    return (this._size?.width ?? 0) + Columns.COLUMN_GAP;
  }

  /** Whether the columns stand, so that there is something to draw. */
  get laid(): boolean {
    return this._size !== null;
  }

  get size(): RunSize | null {
    return this._size;
  }

  get gap(): number {
    return this._gap;
  }

  /** How tall a day's date is, as read. */
  dateOf(day: string): number {
    return this._heights.get(day)?.date ?? 0;
  }

  /** The last column there is by now that can stand first in view. */
  get lastKnown(): number {
    return this._ends.last;
  }

  /** The number of the first column in view. */
  get top(): number {
    return this._top;
  }

  /** Whether a hand has them. */
  get held(): boolean {
    return this._track.held;
  }

  /** Whether something waits for a finger that rests on them, which nothing else may draw once it has gone. */
  private _waits = false;

  /** Has the next draw come as the finger on them goes, though it never moved them. */
  waitForLift(): void {
    this._waits = true;
  }

  /** Whether a finger is on them or a hand has them. */
  get grasped(): boolean {
    return this._track.grasped;
  }

  //---------------------------------------------------------------------------
  // WHERE THE READER IS
  //---------------------------------------------------------------------------

  /** The first row of a column, or null where none is filled there. */
  placeAt(number = this._top): RowPlace | null {
    const part = this._columns.get(number)?.parts[0];
    return part ? this._placeOf(part.key, part.from) : null;
  }

  private _placeOf(key: string, row: number): RowPlace {
    const day = this._known?.days[this._at.get(key) ?? -1];
    if (!day) return { day: key, row };
    const its = dayRowKey(day, row);
    const identity = dayRowIdentity(day, row);
    return {
      day: key,
      row,
      ...(its !== undefined && { key: its }),
      ...(identity !== undefined && { identity }),
    };
  }

  /**
   * The first day in view, `YYYY-MM-DD`. With nothing on it, the card's start and a day picked are read
   * as well while the next day that has something stands first.
   */
  get dayRead(): string {
    if (this._top === this._bareStart) return this._begun;
    const place = this.placeAt(Math.min(this._high, Math.max(this._low, this._top)));
    if (!place) return this._pin?.place.day ?? this._home;
    if (place.row > 0) return place.day;
    const first = this._at.get(place.day)!;
    const from = [this._pageDay, this._begun, this._home];
    return from.find((day) => this._startFrom(day) === first) ?? place.day;
  }

  /** The day the reader was put on last. */
  private get _begun(): string {
    return this._days.from ?? this._home;
  }

  /**
   * The column that day stands for while none from there on has anything: the one after every day known,
   * with the note of what is being loaded or was not found. Null where one has.
   */
  private get _bareStart(): number | null {
    const known = this._known;
    const isBare = !known || this._startFrom(this._begun) === known.days.length;
    return isBare && (!known || this._unfilled(1) === 0) ? this._high + 1 : null;
  }

  /** The first day known from a date on, by its place among them, or how many there are. */
  private _firstFrom(date: string): number {
    const days = this._known?.days ?? [];
    let [low, high] = [0, days.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (dayKey(days[middle]) < date) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** The same for a day a List would start with, or -1 where the days known don't reach it. */
  private _startFrom(date: string): number {
    const [first, end] = [this._known!.first, this._known!.end].map(getLocalDateKey);
    const isKnown = date === first || (date > first && date < end);
    return isKnown ? this._firstFrom(date) : -1;
  }

  /** The day the card opens on. */
  private get _homeKey(): string {
    return getLocalDateKey(this._host.homeWindowStart(new Date()));
  }

  /** Whether the card stands where it opens. */
  get atStart(): boolean {
    if (this._top === this._bareStart) return this._begun === this._home;
    return this._columns.size > 0 ? this._startsWith(this._home) : this.dayRead === this._home;
  }

  /** Whether the first column in view starts with the day read for a date. */
  private _startsWith(date: string): boolean {
    const part = this._columns.get(this._top)?.parts[0];
    return part?.from === 0 && this._at.get(part.key) === this._startFrom(date);
  }

  /** The days in view, first to last, or null before any are. */
  get inView(): PageRange | null {
    return this._daysTo(this._top + (this._size?.inView ?? 0));
  }

  /** The days from the first in view to those of a column, which is not counted itself. */
  private _daysTo(until: number): PageRange | null {
    if (!this._size || !this._known) return null;
    const parts = this._numbers(this._top, until).flatMap(
      (number) => this._columns.get(number)?.parts ?? [],
    );
    const start = Paging.pageStart(this.dayRead);
    const last = parts.length > 0 ? Paging.pageStart(parts[parts.length - 1].key) : start;
    return { start, days: Math.max(1, getCalendarDayDiff(start, last) + 1) };
  }

  private _numbers(from: number, until: number): number[] {
    return Array.from({ length: Math.max(0, until - from) }, (_each, at) => from + at);
  }

  //---------------------------------------------------------------------------
  // SIZES
  //---------------------------------------------------------------------------

  /**
   * The row they stood at as they were last given up, none at the card's start, and the card's page
   * then. The track keeps its numbers meanwhile, by which others put it back where it was.
   */
  private _stood: { readonly place: RowPlace | null; readonly page: string | null } | null = null;

  /**
   * Has the columns stand at a size.
   *
   * @param size - The size, or null where they no longer do
   * @param area - The events area
   * @param at - The row to start with where they don't stand yet, or null for the one they stood at last
   *   on the same page, else the page's first day
   * @returns Whether it is another than before
   */
  resize(size: RunSize | null, area: HTMLElement | null, at: RowPlace | null = null): boolean {
    this._area = area;
    const was = this._size;
    if (!size) {
      if (!was) return false;
      const place = this.atStart ? null : this._readNow();
      this._stood = { place, page: this._host.pageShown() };
      this._size = null;
      this.rest();
      return true;
    }
    if (was && was.width === size.width && was.inView === size.inView && was.room === size.room) {
      return false;
    }
    // What is read stays first in view, whatever width it has by then.
    const place = was ? this._readNow() : null;
    this._size = size;
    if (was?.width !== size.width) {
      this._heights.clear();
      this._leads.clear();
      this._seen.clear();
    }
    if (was) {
      if (place) this._fillFrom(this._near, place);
      return true;
    }
    const page = (this._page = this._host.pageShown());
    this._home = this._homeKey;
    const stood = this._stood;
    this._stood = null;
    if (at) this._startAt(at.day, at);
    else if (stood?.page !== page || this._days.from === null) this._startAt(this._pageDay);
    else this._fillFrom(this._top, stood.place ?? { day: this._home, row: 0 });
    return true;
  }

  /** The row that stands first in view now, whether or not a hand has the columns. */
  private _readNow(): RowPlace | null {
    const number = this._near;
    return this.placeAt(number) ?? (number > this._high ? { day: this._begun, row: 0 } : null);
  }

  private get _pageDay(): string {
    return this._host.pageShown() ?? this._home;
  }

  /** Puts a day first, in columns all filled anew from it. */
  private _startAt(day: string, place: RowPlace = { day, row: 0 }): void {
    this._days.startAt(day);
    this._top = this._edge = RUN.track / 2;
    this._from = null;
    this._wide = this._moved = false;
    this._onward = 1;
    this._owes = null;
    this._fillFrom(this._top, place);
    this._track.jump();
  }

  /** Has every column filled anew from one, whose first row stays. */
  private _fillFrom(number: number, place: RowPlace): void {
    this._pin = { number, place };
    this._columns.clear();
    this._low = number;
    this._high = number - 1;
    this._done = { low: false, high: false };
  }

  //---------------------------------------------------------------------------
  // FILLING
  //---------------------------------------------------------------------------

  /** Reads which days are known, and goes by the page and the card's start as they are now. */
  private _look(): void {
    const page = this._host.pageShown();
    const home = this._homeKey;
    // One that stands where the reader was put stays on that day, whatever comes in before or on it.
    const stays =
      !this._track.held && (this._top === this._bareStart || this._startsWith(this._begun));
    const number = this._near;
    const place = stays ? { day: this._begun, row: 0 } : this._readNow();
    const turned = page === this._host.pageRequested() && page !== this._page;
    // Midnight takes a card along that stands at its start, and moves no other.
    const passed = page === null && home !== this._home && (this._home === '' || this.atStart);
    this._home = home;
    if (this._page === undefined || passed || (turned && this.dayRead !== this._pageDay)) {
      this._startAt(this._pageDay);
    }
    if (turned || this._page === undefined) this._page = page;

    this._known = this._days.daysAround(this.dayRead);
    this._at = new Map(this._known.days.map((day, at) => [dayKey(day), at]));
    if (stays && this._top !== this._bareStart && !this._startsWith(this._begun)) {
      this._fillFrom(this._top, { day: this._begun, row: 0 });
    }
    if (this._columns.size === 0) return;
    this._drop();
    if (this._changesFrom(this._low) <= this._high) this._keepInView(number, place);
  }

  /** The filled column nearest to where a hand has the left edge. */
  private get _near(): number {
    if (this._edge === this._bareStart) return this._edge;
    return Math.min(this._high, Math.max(this._low, this._edge));
  }

  /** Forgets the columns of days no longer known, at either end. */
  private _drop(): void {
    const { first, end } = this._known!;
    const [from, until] = [getLocalDateKey(first), getLocalDateKey(end)];
    const isGone = ({ parts }: Column) => parts.some(({ key }) => key < from || key >= until);
    while (this._low < this._edge && isGone(this._columns.get(this._low)!)) {
      this._columns.delete(this._low);
      this._low += 1;
    }
    while (this._high > this._edge && isGone(this._columns.get(this._high)!)) {
      this._columns.delete(this._high);
      this._high -= 1;
    }
  }

  /**
   * The first column from one on that no longer holds the days there are, in their order and with the
   * rows they had, or the one after the last where all do.
   */
  private _changesFrom(first: number): number {
    const { days } = this._known!;
    const start = this._startFrom(this._home);
    let at = -1;
    let row = 0;
    for (let number = first; number <= this._high; number += 1) {
      for (const [index, { key, from, to, rows }] of this._columns.get(number)!.parts.entries()) {
        if (at < 0) [at, row] = [this._at.get(key) ?? -1, from];
        const day = days[at];
        if (!day || dayKey(day) !== key || from !== row || rowsOf(day) !== rows) return number;
        if (at === start && from === 0 && index > 0) return number;
        [at, row] = to < dayRowCount(day) ? [at, to] : [at + 1, 0];
      }
    }
    return this._high + 1;
  }

  /**
   * Has the columns filled anew but for those in view that stood on the page and still hold what there
   * is, so that nothing in view moves for what came or was measured elsewhere. Those right before them stay
   * on the same terms, as cut anew from its end a column would hold other rows than a reader who turns back
   * saw there; any other that comes into view before them is.
   *
   * @param number - The first column of which anything is in view
   * @param place - Its first row
   */
  private _keepInView(number: number, place = this._readNow()): void {
    const end = Math.min(this._high + 1, number + this._size!.inView + 2);
    let first = number;
    while (first < end && !this._columns.get(first)!.stood) first += 1;
    const until = Math.min(this._changesFrom(first), end);
    let next = first;
    while (next < until && this._heightOf(this._columns.get(next)!) <= this._inner + 1) {
      if (!this._columns.get(next)!.stood) break;
      next += 1;
    }
    if (next === first) {
      if (place) this._fillFrom(number, place);
      return;
    }
    const stays = (each: number): boolean => {
      const column = this._columns.get(each);
      return (
        column?.stood === true &&
        this._changesFrom(each) >= next &&
        this._heightOf(column) <= this._inner + 1
      );
    };
    while (stays(first - 1)) first -= 1;
    for (const each of this._columns.keys()) {
      if (each < first || each >= next) this._columns.delete(each);
    }
    [this._low, this._high] = [first, next - 1];
  }

  /** The place a row is at by now: its own day, or the one read next where that is gone. */
  private _spotOf(place: RowPlace): Flow.Spot | null {
    const { days } = this._known!;
    const day = this._firstFrom(place.day);
    if (day >= days.length) return null;
    return { day, row: dayKey(days[day]) === place.day ? rowOf(days[day], place) : 0 };
  }

  /** A day's heights: as read, or about what they will be. */
  private _heightsOf(at: number): Columns.DayHeights {
    const { days } = this._known!;
    const day = days[at];
    const key = dayKey(day);
    const count = dayRowCount(day);
    let read = this._heights.get(key);
    if (!read) {
      read = { rows: [], date: RUN.row, read: new Set(), dateRead: false, day };
      this._heights.set(key, read);
    }
    if (read.rows.length !== count) {
      // A row more or less has the others where they were, as far as anybody can tell before they are drawn.
      read.rows = Array.from({ length: count }, (_row, row) => read.rows[row] ?? RUN.row);
      read.read.clear();
    }
    const parting = this._partingOf(at);
    const top = this._leads.get(`${parting}^`) ?? 0;
    return {
      rows: read.rows,
      gap: this._gap,
      date: read.date,
      again: read.date,
      lead: this._leads.get(parting) ?? top,
      top,
    };
  }

  /** What parts a day from the one before, as a key, or from no day on one a List would start with. */
  private _partingOf(at: number): string {
    const { days } = this._known!;
    const day = days[at];
    const start = this._startDays.get(dayKey(day));
    const before = days[at - 1];
    const from = start ?? (before && new Date(before.timestamp));
    if (!from) return '';
    const date = new Date(day.timestamp);
    return [
      start && 'first',
      !start && day.weekNumber !== before.weekNumber && 'week',
      Zone.month(date) !== Zone.month(from) && 'month',
      Zone.year(date) !== Zone.year(from) && 'year',
    ]
      .filter(Boolean)
      .join();
  }

  /**
   * The first day from the card's start on, and from where the reader was put last, each with the date it
   * is read for, which the heading names.
   */
  private get _startDays(): ReadonlyMap<string, Date> {
    const { days } = this._known!;
    return new Map(
      [this._home, this._begun].flatMap((date) => {
        const day = days[this._startFrom(date)];
        return day ? [[dayKey(day), Paging.pageStart(date)] as const] : [];
      }),
    );
  }

  /** Fills the columns up to two numbers, as far as the days go. */
  private _fill(from: number, until: number): void {
    const pin = this._pin;
    const { days, before } = this._known!;
    if (!pin) return;
    const read = new Map<number, Columns.DayHeights>();
    const flow: Flow.Flow = {
      count: days.length,
      heights: (day) => {
        const its = read.get(day) ?? this._heightsOf(day);
        read.set(day, its);
        return its;
      },
      starts: this._startFrom(this._home),
    };
    const take = (number: number, { parts, full }: Flow.FilledColumn) =>
      this._columns.set(number, {
        parts: parts.map(({ day, from, to }) => ({
          key: dayKey(days[day]),
          from,
          to,
          rows: rowsOf(days[day]),
        })),
        full,
      });

    // One the days ended in may hold more by now; one they begin in ends where it did.
    if (this._high >= pin.number && this._columns.get(this._high)?.full === false) {
      this._columns.delete(this._high);
      this._high -= 1;
    }
    this._done = { low: false, high: false };
    while (this._high < until) {
      const above = this._columns.get(this._high)?.parts;
      const end = above?.[above.length - 1];
      const day = end && this._at.get(end.key)!;
      const at =
        end === undefined || day === undefined
          ? this._spotOf(pin.place)
          : end.to < dayRowCount(days[day])
            ? { day, row: end.to }
            : { day: day + 1, row: 0 };
      const column = at && Flow.fillForward(flow, at, this._inner);
      this._done.high = !column?.full;
      if (!column || column.parts.length === 0) break;
      this._high += 1;
      take(this._high, column);
      if (!column.full) break;
    }
    while (this._low > from) {
      const below = this._columns.get(this._low)?.parts[0];
      const at = below
        ? { day: this._at.get(below.key)!, row: below.from }
        : (this._spotOf(pin.place) ?? { day: days.length, row: 0 });
      const column =
        (below && this._cutAsSeen(flow, below, at)) ?? Flow.fillBackward(flow, at, this._inner);
      this._done.low = !column.full;
      // What isn't full yet may still move, so it is drawn once it is, or where nothing more comes.
      if (column.parts.length === 0 || (!column.full && before.edge === 'more')) break;
      this._low -= 1;
      take(this._low, column);
      if (!column.full) break;
    }
  }

  /** The column a reader saw before one, or undefined where its days no longer fill it right up to that one. */
  private _cutAsSeen(
    flow: Flow.Flow,
    below: Column['parts'][number],
    at: Flow.Spot,
  ): Flow.FilledColumn | undefined {
    const place = this._seen.get(cutKey(below));
    const from = place && this._spotOf(place);
    const column = from && Flow.fillForward(flow, from, this._inner);
    return column?.next.day === at.day && column.next.row === at.row ? column : undefined;
  }

  /** Keeps where a column in view began. */
  private _keepCut(number: number): void {
    const next = this._columns.get(number + 1)?.parts[0];
    const place = this.placeAt(number);
    if (!next || !place) return;
    const key = cutKey(next);
    this._seen.delete(key);
    this._seen.set(key, place);
    if (this._seen.size > SEEN) this._seen.delete(this._seen.keys().next().value!);
  }

  /** The note at one end of the days known, once they are all in columns. */
  private _note(direction: -1 | 1): EdgeNote | undefined {
    const known = this._known!;
    if (!(direction < 0 ? this._done.low : this._done.high)) return undefined;
    const past = direction < 0 ? known.before : known.after;
    const day = direction < 0 ? known.first : addDays(known.end, -1);
    const outer = direction < 0 ? this._low : this._high;
    const column = this._columns.get(outer);
    // With no day at all, one says it for both, and that a calendar failed before anything else.
    if (!column) {
      if (direction < 0) return undefined;
      const failed = [...new Set([...known.before.failed, ...past.failed])];
      return { ...(failed.length > 0 ? { edge: 'failed', failed } : past), column: outer + 1, day };
    }
    // Above a day a List would start with it would move that day down as it comes.
    const [{ key, from }] = column.parts;
    const joins =
      direction < 0
        ? past.edge !== 'more' && !(from === 0 && this._startDays.has(key))
        : !column.full && this._bareStart === null;
    const shared = joins && this._heightOf(column) + NOTE <= this._inner;
    return { ...past, column: shared ? outer : outer + direction, day };
  }

  private get _inner(): number {
    return this._size!.room;
  }

  private _heightOf({ parts }: Column): number {
    return parts.reduce((sum, { key, from, to }, at) => {
      const day = this._heightsOf(this._at.get(key)!);
      return sum + Columns.above(day, from, at === 0) + Columns.bodyHeight(day, from, to);
    }, 0);
  }

  /** The first column that may stand first in view, and the last. */
  private get _ends(): { readonly first: number; readonly last: number } {
    if (!this._size || !this._known) return { first: this._top, last: this._top };
    // Where days wait that are in no column yet, about as far as they go.
    const [before, after] = [this._note(-1), this._note(1)];
    const first = Math.min(
      this._low,
      before?.column ?? Math.max(0, this._low - Math.floor(this._unfilled(-1))),
    );
    const end = Math.max(this._high, after?.column ?? this._high + Math.floor(this._unfilled(1)));
    // The card's start and a day picked stand first however little comes after them.
    const starts = this._startDays;
    const start = [...this._columns].flatMap(([number, { parts }]) =>
      parts[0]?.from === 0 && starts.has(parts[0].key) ? [number] : [],
    );
    const bare = this._bareStart ?? first;
    return { first, last: Math.max(first, bare, end - this._size.inView + 1, ...start) };
  }

  /** The column to rest on where a hand or a key asks for one. */
  private _within(top: number): number {
    const { first, last } = this._ends;
    return Math.min(last, Math.max(first, top));
  }

  /**
   * How far the area may be scrolled, in pixels: as far as there are columns.
   *
   * @param held - Whether that stays while a hand has them, which leaves room for those still to come
   */
  reach(held: boolean): number {
    const room = held && this._known!.after.edge === 'more' ? RUN.beyond : 0;
    return (this._ends.last + room) * this._step;
  }

  //---------------------------------------------------------------------------
  // WHAT IS DRAWN
  //---------------------------------------------------------------------------

  /** What the list draws, once the columns stand at a size. */
  draw(): ListColumnsDraw {
    this._look();
    this._showAsked();
    return this._arrange();
  }

  private _arrange(): ListColumnsDraw {
    const { inView } = this._size!;
    // The columns in view first, and those around them once the browser has painted.
    const beyond = this._wide ? inView + RUN.spare : RUN.spare;
    const spare = this._wide ? RUN.spare : 0;
    const from = drawnFrom(this._from, this._edge, inView + 1, { beyond, spare });
    const until = from + inView + 1 + 2 * beyond;
    this._from = from;
    this._until = until;
    this._fill(from, until - 1);
    const known = this._known!;
    const seen = (note: EdgeNote | undefined) =>
      note && note.column >= from && note.column < until ? note : undefined;
    const [before, after] = [seen(this._note(-1)), seen(this._note(1))];
    const numbers = this._numbers(from, until).filter(
      (number) =>
        this._columns.has(number) || number === before?.column || number === after?.column,
    );
    const parts = numbers.flatMap((number) => this._columns.get(number)?.parts ?? []);
    const first = parts.length > 0 ? this._at.get(parts[0].key)! : 0;
    const last = parts.length > 0 ? this._at.get(parts[parts.length - 1].key)! : -1;
    // The day before tells what parts the first of them from it.
    const start = Math.max(0, first - 1);
    this._drew = { month: this.dayRead.slice(0, 7), from };
    return {
      beside: true,
      scrolls: true,
      columns: numbers.map((number) =>
        (this._columns.get(number)?.parts ?? []).map(({ key, from, to }): DrawnPart => {
          const at = this._at.get(key)!;
          const alone = to === from + 1 && this._heightsOf(at).rows[from] > this._inner;
          return { day: at - start, from, to, ...(alone && { cutPx: this._inner }) };
        }),
      ),
      days: known.days.slice(start, last + 1),
      run: {
        from: numbers[0] ?? from,
        starts: this._startDays,
        ...(before && { before }),
        ...(after && { after }),
      },
    };
  }

  /** What the columns are drawn as now that their rows were read, to compare with what was drawn. */
  again(): ListColumnsDraw {
    return this._arrange();
  }

  //---------------------------------------------------------------------------
  // WHAT WAS READ
  //---------------------------------------------------------------------------

  /** Whether a part of a day has to be read off the page: it never was, or draws something else. */
  isUnread(day: Types.EventsByDay, from: number, to: number): boolean {
    const read = this._heights.get(dayKey(day));
    if (!read || read.day !== day) return true;
    return this._numbers(from, to).some((row) => !read.read.has(row));
  }

  /**
   * Takes what was read of a part of a day.
   *
   * @param day - The day
   * @param from - The part's first row
   * @param rows - Its rows' heights
   * @param date - The date's, where the part has the whole one
   */
  takeRows(day: Types.EventsByDay, from: number, rows: readonly number[], date?: number): void {
    const read = this._heights.get(dayKey(day));
    if (!read) return;
    // Drawn as another by now: the rows not read with this one are taken for what they were.
    if (read.day !== day) read.read.clear();
    read.day = day;
    let other = false;
    rows.forEach((height, at) => {
      other ||= read.rows[from + at] !== height;
      read.rows[from + at] = height;
      read.read.add(from + at);
    });
    if (date !== undefined) {
      other ||= read.date !== date;
      read.date = date;
      read.dateRead = true;
    }
    if (other) this._changed = true;
  }

  /**
   * Takes what stands above a day, which every day has that is parted from the one before by the same.
   *
   * @param date - The day's date
   * @param top - Whether it stands at the top of its column
   * @param height - The height
   */
  takeLead(date: string, top: boolean, height: number): void {
    const parting = this._partingOf(this._at.get(date)!);
    const key = top ? `${parting}^` : parting;
    if (this._leads.get(key) === height) return;
    this._leads.set(key, height);
    this._changed = true;
  }

  /** Takes what stands between two rows of a day. */
  takeGap(gap: number): void {
    if (this._gap === gap) return;
    this._gap = gap;
    this._changed = true;
  }

  private _changed = false;

  /**
   * Fills the columns anew where a height came out other than it was taken for.
   *
   * @returns Whether any did
   */
  settleHeights(): boolean {
    if (!this._changed) return false;
    this._changed = false;
    this._keepInView(this._near);
    return true;
  }

  //---------------------------------------------------------------------------
  // AFTER EVERY UPDATE
  //---------------------------------------------------------------------------

  /**
   * Puts the columns where they stand once what is drawn is settled, holds the days around them, and
   * at rest makes the first day in view the start of the card's page, once its events are at hand.
   */
  sync(): void {
    if (!this._size || !this._known) return;
    for (const number of this._numbers(this._from ?? 0, this._until)) {
      const column = this._columns.get(number);
      if (column) column.stood = true;
      if (number >= this._top && number < this._top + this._size.inView) this._keepCut(number);
    }
    // Laid anew they are scrolled to once drawn there, with as far to go as that takes.
    if (!this._track.grasped) {
      this._waits = false;
      if (this._relay()) return;
    } else if (this._relays !== 0) this._waits = true;
    this._payOwed();
    this._track.syncTrack(this._top);
    if (!this._wide) {
      this._widens ??= inTurn(
        afterTask,
        this._host.onceIn,
      )(() => {
        this._widen();
        this._host.requestUpdate();
      });
    }
    // What is in view is painted before anything beside it is asked for.
    if (!this._wide || this._host.isInitialLoad()) return;
    this._ask();
    this._follow();
  }

  /**
   * Has the next draw take in the columns beside those in view, where that waits: at once where a reader
   * moves on, who would find none there.
   */
  private _widen(): void {
    if (!this._widens) return;
    this._widens();
    this._widens = undefined;
    this._wide = true;
    this._from = null;
  }

  /** Holds the days around those in view, and at rest makes their first the start of the card's page. */
  private _follow(): void {
    const page = this._settles() ? Paging.pageStart(this.dayRead) : null;
    if (this._days.hold(this.dayRead, this._onward, page)) this._host.requestUpdate();
    if (page && this._host.adoptPage(page)) {
      this._page = this._host.pageShown();
      // Other days lie around that page: what is at hand of them is drawn with it, not after it.
      if (this._days.hold(this.dayRead, this._onward, null)) this._host.requestUpdate();
    }
  }

  /** Whether the columns rest on another day than the card's page starts with. */
  private _settles(): boolean {
    if (this._track.held || this._host.pageRequested() !== this._host.pageShown()) return false;
    const stands = this._columns.has(this._top) || this._top === this._bareStart;
    return stands && this.dayRead !== this._pageDay;
  }

  /** By how many numbers it is to be laid anew, or 0. */
  private get _relays(): number {
    const near = this._top < RUN.margin || this._top > RUN.track - RUN.margin;
    const ends = this._known!.before.edge !== 'more' && this._done.low;
    return ends ? this._ends.first : near ? this._top - RUN.track / 2 : 0;
  }

  /**
   * Lays the track anew at rest where its end is near, or where its first column is known.
   *
   * @returns Whether it did, and asked for a draw
   */
  private _relay(): boolean {
    const by = this._relays;
    if (by === 0) return false;
    const columns = [...this._columns].map(([number, column]) => [number - by, column] as const);
    this._columns = new Map(columns);
    this._low -= by;
    this._high -= by;
    this._top -= by;
    this._edge -= by;
    if (this._from !== null) this._from -= by;
    if (this._pin) this._pin = { ...this._pin, number: this._pin.number - by };
    if (this._owes !== null) this._owes -= by;
    this._track.jump();
    this._host.requestUpdate();
    return true;
  }

  /** Asks for more days where too few are left on either side of those in view. */
  private _ask(): void {
    const { inView } = this._size!;
    const back = this._onward > 0 ? -1 : 1;
    for (const direction of [this._onward, back] as const) {
      const hurries = this._moved && direction === this._onward;
      const screens = hurries ? AHEAD.onward : AHEAD.behind;
      const left =
        direction > 0
          ? this._high - (this._top + inView - 1) + this._unfilled(1)
          : this._top - this._low + this._unfilled(-1);
      // On a quiet calendar a screen may be years, of which one is far enough ahead.
      if (left < 0 || (left < screens * inView && this._daysPast(direction) <= RUN_LOADS.quiet)) {
        this._days.extend(direction, this._perDay(direction) / inView, hurries);
      }
    }
    if (this._track.held) return;
    this._days.keep(this._farthest(-1), this._farthest(1));
    // What was read of days let go of goes with them.
    for (const key of this._heights.keys()) if (!this._at.has(key)) this._heights.delete(key);
  }

  /** The farthest day worth keeping on one side: some screens on, and no more days than a search takes. */
  private _farthest(direction: -1 | 1): Date {
    const { days } = this._known!;
    const { start, days: count } = this.inView!;
    const edge = direction > 0 ? addDays(start, count) : start;
    const limit = addDays(edge, direction * (RUN_LOADS.quiet + 1));
    let at = this._firstFrom(getLocalDateKey(edge)) - (direction > 0 ? 0 : 1);
    let screens = 0;
    for (; days[at] && screens < AHEAD.kept; at += direction) {
      screens += this._about([days[at]]) / this._size!.inView;
    }
    const day = days[at] ? Paging.pageStart(dayKey(days[at])) : limit;
    return direction > 0 === day < limit ? day : limit;
  }

  /** How many days are known past those in view on one side. */
  private _daysPast(direction: -1 | 1): number {
    const { first, end } = this._known!;
    const { start, days } = this.inView!;
    return direction > 0
      ? getCalendarDayDiff(addDays(start, days), end)
      : getCalendarDayDiff(first, start);
  }

  /** About how many columns the days known on one side fill beyond those that are. */
  private _unfilled(direction: -1 | 1): number {
    const { days } = this._known!;
    const outer = this._columns.get(direction > 0 ? this._high : this._low)?.parts;
    if (!outer) return 0;
    const at = this._at.get(outer[direction > 0 ? outer.length - 1 : 0].key)!;
    const rest = direction > 0 ? days.slice(at + 1) : days.slice(0, at);
    return this._about(rest);
  }

  /** About how many columns some days fill. */
  private _about(days: ReadonlyArray<Types.EventsByDay>): number {
    const px = days.reduce((sum, day) => {
      const read = this._heights.get(dayKey(day));
      const rows = read?.dateRead ? read.rows.reduce((all, each) => all + each + this._gap, 0) : 0;
      return sum + Math.max(rows || RUN.row * dayRowCount(day), RUN.row);
    }, 0);
    return px / this._inner;
  }

  /** About how much of a column a day takes among the days at one end. */
  private _perDay(direction: -1 | 1): number {
    const { days, first, end } = this._known!;
    const span = Math.min(56, getCalendarDayDiff(first, end));
    if (span <= 0) return 0;
    const near = days.filter(({ timestamp }) => {
      const day = new Date(timestamp);
      return direction > 0
        ? getCalendarDayDiff(day, end) <= span
        : getCalendarDayDiff(first, day) < span;
    });
    return this._about(near) / span;
  }

  //---------------------------------------------------------------------------
  // MOVING
  //---------------------------------------------------------------------------

  private _browsed(at: number, rests: boolean): void {
    this._widen();
    const top = Math.round(at);
    if (top !== this._top) this._onward = top < this._top ? -1 : 1;
    this._top = top;
    this._edge = rests ? top : Math.floor(at + 0.02);
    this._moved = true;
    this._owes = null;
    if (rests) this._host.leaveDatesUnsaid();
    this._scrolled(rests);
    // Before the draw asked for here, which then draws the page with it.
    if (rests && this._wide && !this._host.isInitialLoad()) this._follow();
    if (rests || this._differs) this._host.requestUpdate();
  }

  /** Whether what is drawn is no longer right for where the columns are. */
  private get _differs(): boolean {
    if (!this._size || !this._drew) return false;
    const { inView } = this._size;
    const beyond = this._wide ? inView + RUN.spare : RUN.spare;
    const from = drawnFrom(this._from, this._edge, inView + 1, { beyond, spare: RUN.spare });
    return from !== this._from || this.dayRead.slice(0, 7) !== this._drew.month;
  }

  /**
   * Brings a column first in view.
   *
   * @param number - The column
   * @param animated - Whether it slides there
   */
  goTo(number: number, animated: boolean): void {
    const top = this._within(number);
    if (top === this._top && !this._track.held) return;
    this._onward = top < this._top ? -1 : 1;
    this._top = this._edge = top;
    this._moved = true;
    if (animated) this._track.moveTo(top);
    else this._track.jump();
    this._scrolled(true);
    this._host.requestUpdate();
  }

  /**
   * Brings a day further on into view that isn't drawn, by as few columns as it takes.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @returns Whether that asked for another draw; not for a day there is nothing of
   */
  bringDay(day: string): boolean {
    const was = this._top;
    const first = this._size && this._firstToShow(day);
    if (first) this.goTo(first, false);
    return this._top !== was;
  }

  /**
   * The same with the next draw, which then starts there.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  showDay(day: string): void {
    this._shows = day;
  }

  /** The day the next draw is to have in view. */
  private _shows: string | null = null;

  /** Puts first what has that day in view, before anything is drawn. */
  private _showAsked(): void {
    const first = this._shows && this._firstToShow(this._shows);
    this._shows = null;
    if (!first) return;
    this._top = this._edge = this._within(first);
    this._onward = 1;
    this._moved = true;
    this._from = null;
    this._track.jump();
  }

  /** The first column in view once a day further on is the last, or undefined where that is none of those out of view. */
  private _firstToShow(day: string): number | undefined {
    if (!this._at.has(day) || day < this.dayRead) return undefined;
    for (let number = this._top; ; number += 1) {
      if (number > this._high) this._fill(this._low, number);
      const column = this._columns.get(number);
      if (!column) return undefined;
      if (!column.parts.some(({ key }) => key === day)) continue;
      const first = number - this._size!.inView + 1;
      return first > this._top ? first : undefined;
    }
  }

  /**
   * Turns by the columns in view, as far as there are days, and by what is left once those come.
   *
   * @param direction - `-1` for back, `1` for forward
   */
  turn(direction: -1 | 1): void {
    if (!this._size) return;
    this._widen();
    this._onward = direction;
    this._moved = true;
    const to = (this._owes ?? this._top) + direction * this._size.inView;
    this.goTo(to, true);
    this._owes = to === this._top ? null : to;
    this._host.requestUpdate();
  }

  /** Goes on to where the arrows asked for, as far as days came in since. */
  private _payOwed(): void {
    if (this._owes === null || this._track.held) return;
    const { before, after } = this._known!;
    const to = this._within(this._owes);
    const owed = this._owes;
    const back = owed < this._top;
    if (to !== this._top) {
      this._track.moveTo((this._top = this._edge = to));
      // Asked for as the arrow was pressed, before there was anything to say.
      this._host.sayDates();
      this._host.requestUpdate();
    }
    if (to === owed || (back ? before : after).edge !== 'more') this._owes = null;
  }

  /** Back to where the card opens, its page being the card's own already. */
  toStart(): void {
    if (!this._size) return;
    this._owes = null;
    const start = this._startFrom(this._home);
    const [at] =
      [...this._columns].find(
        ([, { parts }]) => parts[0]?.from === 0 && this._at.get(parts[0].key) === start,
      ) ?? (this._begun === this._home ? [this._bareStart] : []);
    if (typeof at === 'number') this.goTo(at, true);
    else {
      this._startAt(this._home);
      this._host.requestUpdate();
    }
  }

  /**
   * Puts a day first, one picked or come back to.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  toDay(day: string): void {
    // One on a page still to come is put first with it.
    if (!this._size || this._host.pageShown() !== this._host.pageRequested()) return;
    if (this.dayRead !== day || (this.placeAt()?.row ?? 0) > 0) this._startAt(day);
    this._host.requestUpdate();
  }

  /** The events a day was loaded with, where the card's page doesn't hold it. */
  eventsOn(day: Date): ReadonlyArray<Types.CalendarEventData> | undefined {
    return this._days.eventsOn(day);
  }

  /** Every event the days known were made of. */
  get heldEvents(): Types.CalendarEventData[] | undefined {
    return this._days.heldEvents;
  }

  /**
   * The days of which something can be read, first to last.
   *
   * @param isCut - Whether that goes for a column cut at the end as well
   */
  readable(isCut: boolean): PageRange | null {
    return this._daysTo(this._top + (this._size?.inView ?? 0) + (isCut ? 1 : 0));
  }

  /** The calendars that failed for some days. */
  failedIn(days: PageRange | null): ReadonlyArray<string> {
    return days ? this._days.failedIn(days) : [];
  }

  /** Whether some days are asked for again, or still. */
  awaits(days: PageRange | null): boolean {
    return days !== null && this._days.awaits(days);
  }

  /** Whether an event's calendar failed for the days it was loaded with, or undefined where none here was. */
  hasFailed(event: Types.CalendarEventData): boolean | undefined {
    return this._days.hasFailed(event);
  }

  /** Hears that events may have changed. */
  eventsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._days.daysChanged(load, afterWrite);
  }

  /** Lets go of the page as the list is no longer drawn; it stands where it did when it is again. */
  rest(): void {
    this._widens?.();
    this._widens = undefined;
    this._track.leaveTrack();
    this._days.rest();
    this._wide = false;
    this._from = null;
    this._area = null;
    this._shows = null;
  }
}

/**
 * How many screens are held at least past the one being read, the way the reader goes and the other, and
 * from how many on what is there is let go of.
 */
const AHEAD = { onward: 2, behind: 1, kept: 3 } as const;

/** A column by the row it begins with. */
const cutKey = ({ key, from }: Column['parts'][number]): string => `${key} ${from}`;

const drawnRows = new WeakMap<Types.EventsByDay, string>();

/** What a day's rows draw, as a key. */
function rowsOf(day: Types.EventsByDay): string {
  const count = dayRowCount(day);
  const rows =
    drawnRows.get(day) ??
    Array.from({ length: count }, (_row, row) => dayRowKey(day, row) ?? '').join();
  drawnRows.set(day, rows);
  return rows;
}
