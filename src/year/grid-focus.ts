/**
 * Where the keyboard is in the Planner or among months side by side: the one tab stop, and focus
 * moving between days, the names of months and pages. What Enter and Space run is the card's.
 */

import { gridMove, monthsOn } from './grid-keys';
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

/** The days of a year drawn as a grid. */
const DAYS = '[role="gridcell"]';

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

  /** The day focus was on last, which stays drawn for what opened from it to come back to. */
  get last(): Date | undefined {
    return this._day;
  }

  /** The day that has focus now, or the first of the month whose name has it. */
  get held(): Date | undefined {
    const at = this._holding?.at;
    return at === undefined ? undefined : new Date(at);
  }

  private get _holding(): { readonly at: number; readonly onName: boolean } | undefined {
    const root = this._host.area()?.getRootNode();
    const active = root instanceof ShadowRoot ? root.activeElement : null;
    if (!active) return undefined;
    const day = monthCellOn(active);
    if (day !== undefined) return { at: day, onName: false };
    const name = (active as MonthNameElement).calendarCardYearMonth;
    return name === undefined ? undefined : { at: name, onName: true };
  }

  /**
   * Has focus stay on what is in sight: from a day whose month has gone out of view it moves to today,
   * else to the same date of the nearest month there. A key pressed next is meant for what is seen.
   */
  keep(): void {
    const { reach } = this._host;
    const held = this._holding;
    if (!reach || !held || this._pending) return;
    const months = this._host.months();
    const day = new Date(held.at);
    if (isIn(months, day)) return;
    const now = new Date();
    const [first, last] = [months[0], months[months.length - 1]].map(({ year, month }) =>
      Zone.at(year, month, 1),
    );
    const near = day < first ? first : last;
    const apart = (Zone.year(near) - Zone.year(day)) * 12 + Zone.month(near) - Zone.month(day);
    const to = isIn(months, now) ? now : monthsOn(day, apart);
    reach(to, held.onName);
    this._focus(held.onName ? this.name(to) : this.cell(to));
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
    // What opened from it gives focus back, whatever the size of the card is by then.
    if (!isIn(this._host.months(), this._day)) this._host.reach?.(this._day, false);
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
      if (!to) return;
      this._day = to;
      this._pending = true;
    } else {
      const onName = 'name' in move;
      const to = onName ? move.name : move.to;
      if (this._host.reach?.(to, onName) === false) return;
      if (onName) this._focus(this.name(to));
      else if (this.cell(to)) this._focus(this.cell(to));
      else if (this._host.reach) {
        this._day = to;
        this._pending = true;
      }
    }
  };

  /** Focuses the day asked for, once the year that holds it is drawn. */
  settle(): void {
    if (!this._pending || !this._day) return;
    const cell = this.cell(this._day);
    if (!cell) return;
    this._pending = false;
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
    const cells = [...(pressed.closest('[role="row"]')?.querySelectorAll<HTMLElement>(DAYS) ?? [])];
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
