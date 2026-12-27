/**
 * Where the keyboard is in the Planner or among months side by side: the one tab stop, and focus
 * moving between days, the names of months and pages. What Enter and Space run is the card's.
 */

import { gridMove } from './grid-keys';
import type { YearMonth } from './months';
import { monthCellOn } from '../rendering/activation';
import * as Zone from '../utils/zone';

/** What it asks of the view and the card. */
export interface GridFocusHost {
  area(): HTMLElement | null;
  /** The months in view, as they are drawn. */
  months(): ReadonlyArray<YearMonth>;
  /** Whether months stand side by side, their days one under another. */
  readonly upright: boolean;
  rightToLeft(): boolean;
  /** Runs what Enter runs on a day. */
  enter(day: number, cell: HTMLElement): void;
  /** Has Space list the day once it is let go. */
  arm(cell: HTMLElement): void;
  /** Turns a page on or back, and gives the day there that a day leads to. */
  turn(by: -1 | 1, from: Date): Date | undefined;
  /** Brings a day or a month's name into view, where focus doesn't by itself; false for none there. */
  reach?(day: Date, onName: boolean): boolean;
  /** Which days of a month in view are in sight, first and last; undefined while anything moves. */
  sight?(): readonly [first: number, last: number] | undefined;
  /** Focus came: once nothing moves any more, {@link GridFocus.keep} is to be called. */
  came?(): void;
}

/** What has focus: a day, or the first of the month whose name has it. */
export interface Held {
  readonly at: number;
  readonly onName: boolean;
}

/** The name of a month, with the month it opens. */
interface MonthNameElement extends Element {
  calendarCardYearMonth?: number;
}

/** The first and last day in its month that something drawn over the days is on. */
export type DaysPressed = readonly [from: number, to: number];

/** Where on the screen a press was. */
export type PressedAt = Pick<MouseEvent, 'clientX' | 'clientY'>;

interface OverDays extends Element {
  calendarCardYearDays?: DaysPressed;
}

/** The days of a year drawn as a grid, and the months that hold them. */
const DAYS = '.year-day, .columns-day';
const MONTHS = '.year-month, .columns-month';

/** A day's first moment, which its cell is known by. */
const midnight = (day: Date) => Zone.at(Zone.year(day), Zone.month(day), Zone.date(day)).getTime();

const isIn = (months: ReadonlyArray<YearMonth>, day: Date) =>
  months.some(({ year, month }) => year === Zone.year(day) && month === Zone.month(day));

export class GridFocus {
  constructor(private readonly _host: GridFocusHost) {}

  /** The day focus was on last, or undefined before the first one. */
  private _day: Date | undefined;
  /** Whether it takes focus once the year it is in is drawn. */
  private _pending = false;
  /** Whether it goes to the name of the day's month then. */
  private _toName = false;

  /** The day Tab goes to: the last one, else today, else the year's first. */
  get stop(): number {
    const months = this._host.months();
    const now = new Date();
    const [{ year, month }] = months;
    const day = [this._day, now].find((each) => each && isIn(months, each));
    return day ? midnight(day) : Zone.at(year, month, 1).getTime();
  }

  /** Where focus was last, a month's name too: it stays drawn for what opened from it to come back to. */
  private _last: number | undefined;
  get last(): Date | undefined {
    return this._last === undefined ? undefined : new Date(this._last);
  }

  /** The day that has focus now, or the first of the month whose name has it. */
  get held(): Held | undefined {
    const root = this._host.area()?.getRootNode();
    const active = root instanceof ShadowRoot ? root.activeElement : null;
    if (!active) return undefined;
    const day = monthCellOn(active);
    if (day !== undefined) return { at: day, onName: false };
    const name = (active as MonthNameElement).calendarCardYearMonth;
    return name === undefined ? undefined : { at: name, onName: true };
  }

  /**
   * Has focus stay on what is in sight, since the next key is meant for what is seen: from a day out of
   * sight it goes to the nearest one there is, in its own month where that is in view. Nothing is
   * scrolled for it, and focus elsewhere is left alone.
   */
  keep(): void {
    const { held } = this;
    if (!held || this._pending) return;
    const sight = this._host.sight?.();
    if (!sight) return;
    const [first, last] = sight;
    const day = new Date(held.at);
    const months = this._host.months();
    const isHere = isIn(months, day);
    const date = Zone.date(day);
    if (isHere && (held.onName || (first <= date && date <= last))) return;
    // Where dates are columns, the same one is in sight in every month.
    const isBefore = day < Zone.at(months[0].year, months[0].month, 1);
    const wanted = isHere || !this._host.upright ? date : isBefore ? first : last;
    const apart = ({ year, month }: YearMonth) =>
      Math.abs((year - Zone.year(day)) * 12 + month - Zone.month(day));
    for (const { year, month, days } of [...months].sort((a, b) => apart(a) - apart(b))) {
      const start = Zone.at(year, month, 1);
      const name = held.onName ? this.name(start) : undefined;
      // A short month may end above what is in sight.
      const to = Math.min(days, Math.max(first, Math.min(last, wanted)));
      const next = name ?? (to >= first ? this.cell(Zone.at(year, month, to)) : undefined);
      if (!next) continue;
      next.focus({ preventScroll: true });
      return;
    }
  }

  /** A day took focus, on a press too: Tab comes back to it. */
  readonly taken = (ev: FocusEvent): void => {
    const cell = ev.target as HTMLElement;
    // What opened from it gives focus back, wherever it is by then.
    this._host.came?.();
    const day = monthCellOn(cell);
    this._last = day ?? (cell as MonthNameElement).calendarCardYearMonth ?? this._last;
    if (day === undefined) return;
    for (const other of this._cells)
      if (other !== cell && other.tabIndex === 0) other.tabIndex = -1;
    cell.tabIndex = 0;
    this._day = new Date(day);
  };

  /** Takes a key on a day or on a month's name. */
  readonly key = (ev: KeyboardEvent): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return;
    const target = ev.target as HTMLElement;
    const day = monthCellOn(target);
    const name = (target as MonthNameElement).calendarCardYearMonth;
    const at = day ?? name;
    if (at === undefined) return;
    if (day !== undefined && (ev.key === 'Enter' || ev.key === ' ')) {
      take(ev);
      if (ev.repeat) return;
      if (ev.key === ' ') this._host.arm(target);
      else this._host.enter(day, target);
      return;
    }
    const move = gridMove(
      ev.key,
      new Date(at),
      name !== undefined,
      this._host.rightToLeft(),
      this._host.upright,
    );
    if (!move) return;
    take(ev);
    if ('turn' in move) {
      const to = this._host.turn(move.turn, new Date(at));
      if (to) this.go(to);
    } else {
      const onName = 'name' in move;
      const to = onName ? move.name : move.to;
      if (this._host.reach?.(to, onName) === false) return;
      if (onName) this._focus(this.name(to));
      else if (this.cell(to)) this._focus(this.cell(to));
      else if (this._host.reach) this.go(to);
    }
  };

  /**
   * Takes focus to a day, once it is drawn.
   *
   * @param day - Any moment of the day
   * @param onName - Whether to the name of its month instead
   */
  go(day: Date, onName = false): void {
    this._day = day;
    this._pending = true;
    this._toName = onName;
  }

  /** What is to have focus once it is drawn. */
  get awaited(): Held | undefined {
    if (!this._pending || !this._day) return undefined;
    return { at: this._day.getTime(), onName: this._toName };
  }

  /** Focuses the day asked for, once the year that holds it is drawn. */
  settle(): void {
    if (!this._pending || !this._day) return;
    const cell = (this._toName && this.name(this._day)) || this.cell(this._day);
    if (!cell) return;
    this._pending = this._toName = false;
    this._focus(cell);
  }

  /** Focuses it; what was brought into view already isn't scrolled to again. */
  private _focus(target: HTMLElement | undefined): void {
    target?.focus({ preventScroll: this._host.reach !== undefined });
  }

  /** Focuses the day under a point ({@link dayUnder}). */
  under(pressed: Element, at: PressedAt): void {
    this._cellUnder(pressed, at)?.focus({ preventScroll: true });
  }

  /**
   * The day under a point of what is drawn over a month's days, one of its own: where a title runs on
   * past them, the nearest.
   *
   * @param pressed - What was pressed
   * @param at - Where, on the screen
   * @returns The day, or undefined where nothing was pressed in a month
   */
  dayUnder(pressed: Element, at: PressedAt): Date | undefined {
    const cell = this._cellUnder(pressed, at);
    const day = cell && monthCellOn(cell);
    return day === undefined ? undefined : new Date(day);
  }

  private _cellUnder(pressed: Element, at: PressedAt): HTMLElement | undefined {
    const { upright } = this._host;
    const cells = [...(pressed.closest(MONTHS)?.querySelectorAll<HTMLElement>(DAYS) ?? [])];
    const [from, to] = (pressed as OverDays).calendarCardYearDays ?? [1, cells.length];
    let [near, apart] = [undefined as HTMLElement | undefined, Infinity];
    for (const cell of cells.slice(from - 1, to)) {
      const { left, right, top, bottom } = cell.getBoundingClientRect();
      const away = upright
        ? Math.max(top - at.clientY, at.clientY - bottom, 0)
        : Math.max(left - at.clientX, at.clientX - right, 0);
      if (away < apart) [near, apart] = [cell, away];
    }
    return near;
  }

  /**
   * A day's cell, where the year drawn holds it.
   *
   * @param day - Any moment of the day
   * @returns The cell, or undefined
   */
  cell(day: Date): HTMLElement | undefined {
    const start = midnight(day);
    return this._cells.find((each) => monthCellOn(each) === start);
  }

  /**
   * The name of the month a day is in, where the year drawn holds it.
   *
   * @param day - Any moment of the month
   * @returns The name, or undefined
   */
  name(day: Date): HTMLElement | undefined {
    return this._names.find((each) => isMonth(each, day));
  }

  private get _cells(): HTMLElement[] {
    return [...(this._host.area()?.querySelectorAll<HTMLElement>(DAYS) ?? [])];
  }

  private get _names(): HTMLElement[] {
    return [...(this._host.area()?.querySelectorAll<HTMLElement>('.year-month-name') ?? [])];
  }
}

const isMonth = (name: MonthNameElement, day: Date) =>
  name.calendarCardYearMonth === Zone.at(Zone.year(day), Zone.month(day), 1).getTime();

/** Takes a key, which goes no further. */
function take(ev: KeyboardEvent): void {
  ev.preventDefault();
  ev.stopPropagation();
}
