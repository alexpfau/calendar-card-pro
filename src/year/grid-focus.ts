/**
 * Where the keyboard is in the Planner: its one tab stop, and focus moving between its days, the
 * names of its months and the years. What Enter and Space run is the card's.
 */

import { gridMove, yearsOn } from './grid-keys';
import type { YearMonth } from './months';
import { monthCellOn } from '../rendering/activation';
import * as Zone from '../utils/zone';

/** What it asks of the view and the card. */
export interface GridFocusHost {
  area(): HTMLElement | null;
  /** The year's months, as they are drawn. */
  months(): ReadonlyArray<YearMonth>;
  rightToLeft(): boolean;
  /** Runs what Enter runs on a day. */
  enter(day: number, cell: HTMLElement): void;
  /** Has Space list the day once it is let go. */
  arm(cell: HTMLElement): void;
  /** Turns to the year of a day, a year on or back. */
  turn(by: -1 | 1, to: Date): boolean;
}

/** The name of a month, with the month it opens. */
interface MonthNameElement extends Element {
  calendarCardYearMonth?: number;
}

/** The first and last day in its month that something drawn over the days is on. */
export type DaysPressed = readonly [from: number, to: number];

interface OverDays extends Element {
  calendarCardYearDays?: DaysPressed;
}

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

  /** The day Tab goes to: the last one, else today, else the year's first. */
  get stop(): number {
    const months = this._host.months();
    const now = new Date();
    const [{ year, month }] = months;
    const day = [this._day, now].find((each) => each && isIn(months, each));
    return day ? midnight(day) : Zone.at(year, month, 1).getTime();
  }

  /** A day took focus, on a press too: Tab comes back to it. */
  readonly taken = (ev: FocusEvent): void => {
    const cell = ev.target as HTMLElement;
    const day = monthCellOn(cell);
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
    const move = gridMove(ev.key, new Date(at), name !== undefined, this._host.rightToLeft());
    if (!move) return;
    take(ev);
    if ('turn' in move) {
      const to = yearsOn(new Date(at), move.turn);
      if (!this._host.turn(move.turn, to)) return;
      this._day = to;
      this._pending = true;
    } else if ('name' in move) {
      this.name(move.name)?.focus();
    } else {
      this.cell(move.to)?.focus();
    }
  };

  /** Focuses the day asked for, once the year that holds it is drawn. */
  settle(): void {
    if (!this._pending || !this._day) return;
    const cell = this.cell(this._day);
    if (!cell) return;
    this._pending = false;
    cell.focus();
  }

  /**
   * Focuses the day under a point of what is drawn over a month's days, one of its own: where a title
   * runs on past them, the nearest.
   *
   * @param pressed - What was pressed
   * @param x - Where, from the screen's left
   */
  under(pressed: Element, x: number): void {
    const cells = [
      ...(pressed.closest('.year-month')?.querySelectorAll<HTMLElement>('.year-day') ?? []),
    ];
    const [from, to] = (pressed as OverDays).calendarCardYearDays ?? [1, cells.length];
    let [near, apart] = [undefined as HTMLElement | undefined, Infinity];
    for (const cell of cells.slice(from - 1, to)) {
      const { left, right } = cell.getBoundingClientRect();
      const away = Math.max(left - x, x - right, 0);
      if (away < apart) [near, apart] = [cell, away];
    }
    near?.focus({ preventScroll: true });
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
    return [...(this._host.area()?.querySelectorAll<HTMLElement>('.year-day') ?? [])];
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
