/**
 * One card's Year: which year it shows, what it draws of it, and what it asks for. The card says
 * when it is on screen (`rendering/year-controller.ts`); nothing here is asked for before that.
 */

import { type TemplateResult, html } from 'lit';
import { guard } from 'lit/directives/guard.js';

import { type ColumnsHost, YearColumns } from './columns';
import { YearDates } from './dates';
import { YearEvents, type YearRead, type YearViewer, isSource } from './events';
import { GridFocus, type Held } from './grid-focus';
import { yearsOn } from './grid-keys';
import type { GridPress } from './grid-parts';
import { type YearHeading, yearHeading } from './heading';
import { type PlannerHeights, plannerHeights } from './heights';
import { type CountDays, YearHolds } from './holds';
import { showIcons } from './icons';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure } from './measure';
import { type YearMonth, firstOf, yearMonths } from './months';
import { type PlacedMonth, placeMonth, rowsOf } from './place';
import { type MonthPlan, eventsOf, planYear } from './plan';
import { renderPlanner } from './planner';
import { type Across, fitPlanner, wantsIconLine } from './planner-fit';
import { Reading } from './reading';
import { YearRows } from './rows';
import { Sideways } from './sideways';
import { yearStyles } from './styles';
import { REST } from './track-form';
import { entryFiltered } from '../config/profiles';
import type { CalendarEventData, Config, Hass } from '../config/types';
import type { YearOptions } from '../config/v8/runtime';
import type { DayAddButtons } from '../rendering/activation';
import { renderCalendarsHidden } from '../rendering/render';
import { getTranslations } from '../translations/localize';
import { addDays, getLocalDateKey } from '../utils/dates';
import { deepActiveElement } from '../utils/focus';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import { heldBy } from '../utils/label-names';
import { type PageRange, rangeLabel } from '../utils/paging';
import { isRingTarget, ringTargetOf } from '../utils/search';
import { inLanguageDirection, languageMark } from '../utils/text-direction';
import { configEntryHidden } from '../utils/visibility';
import { getFirstDayOfWeek, getWeekendDays } from '../utils/week';
import { WideForm } from '../utils/wide-line';
import * as Zone from '../utils/zone';

/** What the days of a year are counted from: its events, and what else their lists go by. */
interface CountedFrom {
  readonly events: ReadonlyArray<CalendarEventData>;
  readonly by: ReadonlyArray<unknown>;
}

/** What Year asks of the card. */
export interface YearHost {
  config(): Config;
  options(): YearOptions;
  hass(): Hass | null | undefined;
  language(): string;
  viewer(): YearViewer;
  /** Whether the card is on a page. */
  connected(): boolean;
  /** Whether a heading over the year names it. */
  headed(): boolean;
  /** Whether a press on an event does anything. */
  eventsTappable(): boolean;
  /** How a day is drawn as a button, or undefined where a press on one does nothing of its own. */
  dayButtons(): DayAddButtons | undefined;
  /** Counts what the lists of a run of days hold. */
  counts: CountDays;
  /** Whether every to-do list has said what it holds; true on a card without any. */
  todosIn(): boolean;
  /** What the to-dos of a run of days say of themselves, '' on a card without any. */
  todosSay(start: Date, days: number): string;
  rightToLeft(): boolean;
  /** Whether a change of view is still on its way in. */
  arrives(): boolean;
  /** Runs what Enter runs on a day of a grid. */
  enterDay(day: number, cell: HTMLElement): void;
  /** Has Space list a day once it is let go. */
  armDay(cell: HTMLElement): void;
  /** Lists events beside what stands for them. */
  listEvents(
    events: () => CalendarEventData[],
    title: string,
    from: Date,
    anchor: HTMLElement,
  ): void;
  /** Turns a year, as ‹ and › do. */
  turnYear(by: -1 | 1, glides?: boolean): boolean;
  /** Opens a month in Month, or undefined where viewers can't go there. */
  openMonth(): ((first: Date, keyboard: boolean, from: HTMLElement) => void) | undefined;
  /** Shows every calendar the filter hides. */
  showCalendars(): void;
  /** The width the calendar has, in pixels, or null before it is measured. */
  widthPx(): number | null;
  /** The card's own, its lists' among it. */
  cardPx(): number | null;
  /** Whether the card has a height the months share, rather than one that follows them. */
  fills(): boolean;
  dark(): boolean;
  root(): ShadowRoot | null;
  requestUpdate(): void;
  /** The months in view are others, and nothing else of the card changes until they come to rest. */
  renamed(): void;
}

/** What a year is drawn as. */
type YearForm = 'planner' | 'rows' | 'dates' | 'columns';

/** The one year of the Planner and of a list of dates. */
const HERE = { shown: [0], ahead: [], passing: [] } as const;

/** A turn that waits until it is sure what the months in view are. */
interface Turn {
  readonly by: -1 | 1;
  readonly run: () => void;
}

/** Whether a month has nothing to draw. */
const isEmpty = ({ runs, tints, days }: MonthPlan): boolean =>
  !runs.length &&
  !tints.length &&
  days.every(({ once, repeats }) => !once.length && !repeats.length);

const isIn = (day: Date) => (month: YearMonth) =>
  month.year === Zone.year(day) && month.month === Zone.month(day);

/** When an event ends, as its calendar has it. */
const endOf = ({ end, _source }: CalendarEventData): string | undefined => {
  const own = _source?.end ?? end;
  return own.dateTime ?? own.date;
};

/** Whether nothing has focus. */
const isNowhere = (): boolean => {
  const now = deepActiveElement();
  return now === null || now === document.body;
};

/** One card's Year. */
export class YearView {
  constructor(private readonly _host: YearHost) {
    this._dates = new YearDates(_host);
    this._sideways = new Sideways(_host, () => this._keepSoon(), false);
    const track: ColumnsHost = {
      config: () => _host.config(),
      language: () => _host.language(),
      hass: () => _host.hass() ?? null,
      options: () => _host.options(),
      widthPx: () => _host.widthPx(),
      fills: () => _host.fills(),
      rightToLeft: () => _host.rightToLeft(),
      arrives: () => _host.arrives(),
      rested: () => {
        if (this._tracked) this._focus.keep();
      },
      look: () => this._measured ?? this._guess(null),
      requestUpdate: () => _host.requestUpdate(),
      renamed: () => {
        const { shown, ahead } = this._tracked?.years ?? HERE;
        const months = (turned: number) => this._months(turned);
        this._ask(shown.map(months), ahead.map(months));
        _host.renamed();
      },
      months: (turned) => this._months(turned),
      plan: (turned) => this._planOf(turned),
      read: (turned) => this._readOf(turned),
      scrolled: () => this._forgetTurns(),
    };
    this._columns = new YearColumns(track);
    this._rows = new YearRows(track);
  }

  private readonly _events = new YearEvents(
    () => this._cameIn(),
    // What was worked out from the years goes with them.
    () => {
      this._plan.forget();
      this._placed.forget();
      this._holds.forget();
      this._dates.forget();
      this._columns.forget();
      this._rows.forget();
      this._plans.clear();
      this._forgetHolds();
    },
  );
  private readonly _dates: YearDates;
  private readonly _columns: YearColumns;
  private readonly _rows: YearRows;
  /** What had focus in the grid as it was last drawn, until it is there again. */
  private _had: Held | undefined;
  /** What of each year the months of a track draw, by how many on from today's it is. */
  private readonly _plans = new Map<number, Last<ReadonlyArray<MonthPlan>>>();
  /** The same during a draw, whose months all ask for it: reading a full year's events takes a while. */
  private _plansNow: Map<number, ReadonlyArray<MonthPlan>> | undefined;
  /** What each day's list holds in those years, a year counted at a time. */
  private readonly _yearHolds = new Map<number, YearHolds>();
  private readonly _form = new WideForm();
  private readonly _plan = new Last<{ plan: MonthPlan[]; rows: number[]; repeats: boolean }>();
  private readonly _placed = new Last<PlacedMonth[]>();
  private readonly _newHolds = () =>
    new YearHolds(
      (events, start, days) => this._host.counts(events, start, days),
      () => this._cameIn(),
    );
  private readonly _holds = this._newHolds();
  private readonly _sight = new Last<object>();
  /** What the days of each year are counted from now, from a draw until what it drew is read. */
  private readonly _countedBy = new Map<string, CountedFrom>();
  private readonly _plannerFocus = new GridFocus({
    upright: false,
    area: () => this._area,
    months: () => this._months(),
    rightToLeft: () => this._host.rightToLeft(),
    enter: (day, cell) => this._host.enterDay(day, cell),
    arm: (cell) => this._host.armDay(cell),
    turn: (by, from) => {
      if (!this._host.turnYear(by)) return undefined;
      const to = yearsOn(from, by);
      this._reading.bring(to);
      this._sideways.bring(to);
      return to;
    },
    sight: () => this._sideways.sight,
    came: () => this._keepSoon(),
  });
  /** What a year alone waits for before focus goes to a day in sight: that nothing scrolls its days. */
  private _keeps: ReturnType<typeof setTimeout> | undefined;
  private readonly _columnsFocus = this._focusOn(() => this._columns, true);
  private readonly _rowsFocus = this._focusOn(() => this._rows, false);
  /**
   * The turns asked for while a month in view may still take another height, in order. Counted from
   * there a page would leave months out, so each is made once the one before it stands and is sure.
   */
  private _turns: Turn[] = [];
  /** The keyboard on months that stand on a track. */
  private _focusOn(track: () => YearColumns | YearRows, upright: boolean): GridFocus {
    return new GridFocus({
      upright,
      area: () => this._area,
      months: () => track().inView,
      rightToLeft: () => this._host.rightToLeft(),
      enter: (day, cell) => this._host.enterDay(day, cell),
      arm: (cell) => this._host.armDay(cell),
      turn: (by, from) => {
        const turn = (from: Date) => {
          const { first, inView } = track();
          const at = inView.findIndex(isIn(from));
          if (!this._host.turnYear(by) || track().first === first) return undefined;
          // The same row or column of the page turned to, which may have fewer.
          const months = track().inView;
          const { year, month, days } = months[Math.min(Math.max(at, 0), months.length - 1)];
          const to = Zone.at(year, month, Math.min(Zone.date(from), days));
          track().reach(to, false);
          return to;
        };
        const later = () => {
          const { held } = this._focus;
          const to = turn(held ? new Date(held.at) : from);
          // Focus goes along, unless it went elsewhere meanwhile.
          if (to && held) this._focus.go(to);
        };
        return this._waits(by, later) ? undefined : turn(from);
      },
      reach: (day, onName) => {
        this._forgetTurns();
        return track().reach(day, onName);
      },
      sight: () => track().sight,
      came: () => track().restSoon(),
    });
  }
  /** The form a list of dates took over from, and the day it was brought to for that. */
  private _left: { readonly as: YearForm; readonly day: Date } | undefined;
  /** What had focus in it, until its row has. */
  private _toFocus: Held | undefined;
  /** What had focus in it, and the row or the control that took it: to give it back while that has it. */
  private _gave:
    | { readonly from: Held; readonly to: number | undefined; readonly on: Element | null }
    | undefined;
  /** What the year was last drawn as. */
  private _drawnAs: YearForm | undefined;
  /** The configuration as it applies to Year, and what it was made from. */
  private _own: { from: Config; lines: string; config: Config } | undefined;
  /** How many years on from the one holding today, and whether that was turned to. */
  private _turned = 0;
  private _isTurned = false;
  /** The day somebody picked, until the year is brought anywhere else. */
  private _picked: Date | undefined;
  private _look: Look | undefined;
  /** The text and the room as last measured, in whichever form that was. */
  private _measured: Look | undefined;
  private _heights: PlannerHeights | undefined;
  private readonly _reading = new Reading();
  /** Where the days of a year alone are, on a card too narrow for all 31, and what they are measured by. */
  private readonly _sideways: Sideways;
  private _across: Across | undefined;
  private _styled: ShadowRoot | undefined;
  /** Whether the page went to the background since the year was last looked at. */
  private _resting = false;

  //---------------------------------------------------------------------------
  // THE YEAR SHOWN
  //---------------------------------------------------------------------------

  private _months(turned = this._turned): YearMonth[] {
    return yearMonths(this._host.options().startMonth, new Date(), turned);
  }

  /** What the year shown is called. */
  get heading(): YearHeading {
    if (this._tracked) return this._tracked.heading;
    return yearHeading(this._months(), this._host.language());
  }

  /** The days ‹ or › brought into view in a year's dates, which are said in place of its name. */
  get said(): PageRange | undefined {
    return this.drawsDates ? this._dates.said : undefined;
  }

  /**
   * What ‹ or › leads to.
   *
   * @param by - -1 for ‹, 1 for ›
   * @returns The months there in words, or undefined where there is no page that way
   */
  beside(by: -1 | 1): string | undefined {
    if (this._tracked) return this._tracked.beside(by);
    // More of the same year, which has no name of its own.
    if (this.drawsDates && this._dates.leadsOn(by)) return undefined;
    return yearHeading(this._months(this._turned + by), this._host.language()).range;
  }

  /** The day a date picker opens on: today, else the year's first. */
  get day(): Date {
    if (this._tracked) return this._tracked.day;
    return this._turned === 0 ? new Date() : firstOf(this._months()[0]);
  }

  /**
   * Shows the next year or the one before. Months on a track turn by those in view.
   *
   * @param by - -1 for back, 1 for on
   * @param glides - Whether a track or the dates are scrolled there, rather than being there at once
   * @returns Whether what comes slides in: a track is scrolled to it
   */
  turn(by: -1 | 1, glides = true): boolean {
    this._picked = undefined;
    if (this._tracked) {
      if (!this._waits(by, () => this.turn(by, glides))) this._tracked.turn(by, glides);
      return false;
    }
    const isList = this.drawsDates;
    if (isList && this._waits(by, () => void this._host.turnYear(by, glides))) return false;
    if (isList && this._dates.step(by, glides)) return false;
    // Back to the year before where it goes over into this one.
    const [first] = this._months();
    this._go(this._turned + by, isList && by < 0 ? addDays(firstOf(first), -1) : undefined);
    this._dates.turned(by);
    this._isTurned = true;
    return true;
  }

  /**
   * Has a turn wait where it isn't sure yet what is in view. One the other way takes back
   * the last of those that wait.
   *
   * @param by - -1 for back, 1 for on
   * @param run - Turns
   * @returns Whether it waits
   */
  private _waits(by: -1 | 1, run: () => void): boolean {
    if (this._turns.length === 0 && this._isSure) return false;
    if (this._turns[this._turns.length - 1]?.by === -by) this._turns.pop();
    else this._turns.push({ by, run });
    this._host.requestUpdate();
    return true;
  }

  /** Whether what a turn goes on from is drawn: the months on a track, or a year's dates. */
  private get _isSure(): boolean {
    return this._tracked ? this._tracked.isSure : !this.drawsDates || this._dates.isSure;
  }

  private _forgetTurns(): void {
    this._turns = [];
  }

  /** How many turns wait: less than 0 for those back, more for those on. */
  get turnsWaiting(): number {
    return this._turns.reduce((sum, { by }) => sum + by, 0);
  }

  /** The same in a year's dates, which the next year's come after. */
  private _turnDates(): void {
    if (this._turns.length === 0 || !this._dates.isSure) return;
    const [{ run }, ...later] = this._turns;
    this._forgetTurns();
    run();
    this._turns = later;
    if (later.length > 0) this._host.requestUpdate();
  }

  /** Makes the next of the turns that wait, once it is sure where it leads. */
  private _turnOn(track: YearColumns | YearRows): void {
    if (this._turns.length === 0 || !track.isSure) return;
    const [{ run }, ...later] = this._turns;
    const { first } = track;
    this._forgetTurns();
    run();
    // At the track's end there is nothing to go on to.
    if (track.first !== first) this._turns = later;
  }

  /**
   * Shows the year that holds today, with its month in view.
   *
   * @param asked - Whether somebody asked for it. A card that goes home by itself folds what is over
   *   again, and leaves the page where it is
   */
  goHome(asked = true): void {
    this._picked = undefined;
    this._forgetTurns();
    if (this._tracked) {
      this._tracked.goHome();
      return;
    }
    this._go(0);
    if (asked) return;
    this._dates.fold();
    this._dates.show(this.day, false);
  }

  /** Has today take focus in a year drawn as a grid, for a key that went back to it. */
  focusToday(): void {
    if (this._as === 'dates' || !this._area?.querySelector('[role="grid"]')) return;
    this._focus.go(new Date());
    this._host.requestUpdate();
  }

  /** Whether another year is shown than the one holding today. */
  get away(): boolean {
    return this._tracked ? this._tracked.away : this._turned !== 0;
  }

  /**
   * The day a viewer went to in the year, by scrolling, turning or picking: another layout goes on there.
   * Null where nobody did since the year was brought to a day, home among them.
   */
  get dayRead(): Date | null {
    if (this._tracked) return this._tracked.dayRead ?? this._picked ?? null;
    const scrolled = this.drawsDates
      ? this._dates.dayRead
      : this._reading.isScrolled
        ? this._reading.day
        : undefined;
    return scrolled ?? this._picked ?? (this._isTurned ? this.day : null);
  }

  /**
   * Shows the year that holds a day.
   *
   * @param day - Any moment of it
   * @param slides - Whether a list of dates is scrolled to it within its year, as after a press
   * @returns How many years on that is, or 0 where a track is scrolled to it
   */
  showDay(day: Date, slides = false): number {
    this._picked = undefined;
    this._forgetTurns();
    if (this._tracked) {
      if (getLocalDateKey(day) === getLocalDateKey(new Date())) this._tracked.goHome();
      else this._tracked.show(day);
      return 0;
    }
    const by = this._yearsTo(day) - this._turned;
    this._go(this._turned + by, day, slides && by === 0);
    return by;
  }

  /**
   * On the way back from a month: a list of dates opens at its name, or at the next month that has something
   * in it, unless the year is to stand as it did.
   *
   * @param first - Any day of the month, or undefined where the year stands as it did
   */
  comesBack(first: Date | undefined): void {
    if (first) {
      this.showDay(first);
      this._dates.showMonth();
    }
    this._dates.comesBack();
  }

  /** Whether a list of dates is still to hear from a calendar, so that a month may be missing from it. */
  get loadsDates(): boolean {
    return this.drawsDates && this._dates.loads;
  }

  /**
   * Shows the year that holds a day somebody picked, which another layout goes on from.
   *
   * @param day - Any moment of it
   * @returns As {@link showDay}
   */
  pickDay(day: Date): number {
    const by = this.showDay(day, true);
    const isToday = getLocalDateKey(day) === getLocalDateKey(new Date());
    this._picked = isToday ? undefined : day;
    return by;
  }

  /**
   * A day is about to open over the year.
   *
   * @param from - What of the year was pressed, or undefined where it opens from elsewhere
   */
  opensDay(from: HTMLElement | undefined): void {
    if (this._as === 'dates') this._dates.opens(from);
  }

  /**
   * What takes focus on the way back from a day.
   *
   * @param day - The day
   * @returns The control, or undefined where the year has none of its own for it
   */
  controlFor(day: Date): HTMLElement | undefined {
    return this._as === 'dates' ? this._dates.buttonFor(day) : this.cellOf(day);
  }

  /** The name of a month, as a control of its own, where the year drawn has one. */
  nameOf(first: Date): HTMLElement | undefined {
    if (this._as === 'dates') return this._dates.nameOf(first);
    // On a track it may be out of sight, and what asks for it is about to focus it.
    this._tracked?.reach(first, true);
    return this._focus.name(first);
  }

  private _go(turned: number, day?: Date, slides = false): void {
    this._isTurned = false;
    if (turned !== this._turned) this._dates.fold();
    this._turned = turned;
    this._dates.show(day ?? this.day, true, slides);
    const isToday = day !== undefined && getLocalDateKey(day) === getLocalDateKey(new Date());
    this._reading.bring(isToday ? undefined : day);
    this._sideways.bring(day ?? this.day);
    this._host.requestUpdate();
  }

  /** Whether the year is a list of dates here. */
  get drawsDates(): boolean {
    return this._as === 'dates';
  }

  /**
   * What the year is drawn as here. Its mode goes by the card's own width where nobody chose one,
   * which is why that is taken in first.
   */
  private get _as(): YearForm {
    const width = this._host.cardPx();
    if (width !== null) this._form.fit(width);
    const { mode, scrolls } = this._host.options();
    if (mode === 'month_columns') return 'columns';
    if (mode === 'dates') return 'dates';
    return scrolls ? 'rows' : 'planner';
  }

  /** What is drawn on a track of months, or undefined for a year alone and for a list of dates. */
  private get _tracked(): YearColumns | YearRows | undefined {
    const as = this._as;
    return as === 'columns' ? this._columns : as === 'rows' ? this._rows : undefined;
  }

  /** The grid of days on screen, for the keyboard. */
  private get _focus(): GridFocus {
    return this._focusOf(this._as);
  }

  private _focusOf(as: YearForm): GridFocus {
    if (as === 'columns') return this._columnsFocus;
    return as === 'rows' ? this._rowsFocus : this._plannerFocus;
  }

  /**
   * How many months stand side by side in Month Columns, drawn now or not, and how many could.
   *
   * @param months - The number asked for, as `year.month_columns.months` has it
   * @returns Both
   */
  monthsSideBySide(months: unknown): { readonly count: number; readonly most: number } {
    return this._columns.fit(months);
  }

  /** Whether there is a page that way: the track of months ends, while the other forms turn on. */
  leadsOn(by: -1 | 1): boolean {
    return this._turns.length > 0 || (this._tracked?.leadsOn(by) ?? true);
  }

  /** Whether a finger scrolls the year sideways: a track of months, and days with no room for all 31. */
  get scrollsSideways(): boolean {
    const as = this._as;
    if (as === 'rows') return this._rows.scrollsSideways;
    return as === 'columns' || (as === 'planner' && this._across !== undefined);
  }

  /**
   * How densely the year is drawn, as a key: its form, whether its days scroll sideways and, in the
   * Planner, how many rows of bars its months draw and how tall each is. What a copy of the year
   * costs moves with these, and an update that adds no row of bars leaves the key as it was.
   */
  get density(): string {
    const heights = this._drawnAs === 'planner' ? this._heights : undefined;
    const planner = heights ? `${heights.rows}|${heights.months.join(',')}` : '';
    return `${this._drawnAs ?? ''}|${this.scrollsSideways}|${planner}`;
  }

  /** Whether the year is one a finger scrolls up and down in the card, however long it is. */
  get scrollsDown(): boolean {
    return this._as === 'dates' || this._as === 'rows';
  }

  /**
   * How much taller the card would be if it could, in pixels, where the year scrolls in it: by what twelve
   * months take beyond its room, or by the rest of the list.
   */
  get cut(): number {
    if (this._as === 'rows') return this._rows.cut;
    const area = this._area;
    return this.scrollsDown && area ? area.scrollHeight - area.clientHeight : 0;
  }

  /** Whether the card itself is a narrow one, which draws Dates unless somebody asks for another mode. */
  get narrow(): boolean {
    return this._form.narrow;
  }

  /** Has the form drawn now go on where the other one was read. */
  private _changeForm(as: YearForm): void {
    const was = this._drawnAs;
    if (as === was) return;
    this._drawnAs = as;
    if (was === undefined) return;
    const day = this._dayRead(was);
    const held = was === 'dates' ? this._heldInDates() : this._heldInGrid(was);
    const left = this._left;
    this._left = this._toFocus = this._gave = undefined;
    this._forgetTurns();
    const before = was === 'columns' ? this._columns : was === 'rows' ? this._rows : undefined;
    before?.leave();
    // A card that was narrow for a while finds its months as they were, unless somebody went on in the list.
    const isBack = left?.as === as && left.day === this._dates.asked && this._dates.showsAsked;
    if (this._tracked) {
      if (!isBack) {
        const read = was === 'dates' ? this._dates.day : day;
        this._tracked.goOn(read ?? (this._turned === 0 ? new Date() : firstOf(this._months()[0])));
      }
      const months = this._tracked.inView;
      const to = held && new Date(held.at);
      if (to && months.some(isIn(to))) this._focus.go(to, held.onName);
      else if (to) this._focus.go(firstOf(months[0]));
      return;
    }
    // The list is brought to the day with focus, which may be in another year than the first month.
    const to = as === 'dates' && held ? new Date(held.at) : day;
    if (before) {
      this._plans.clear();
      this._forgetHolds();
      this._turned = to ? this._yearsTo(to) : 0;
    }
    if (as === 'planner') {
      if (!isBack) {
        this._reading.bring(day);
        this._sideways.bring(day ?? new Date());
      }
      if (held) this._focus.go(new Date(held.at), held.onName);
      return;
    }
    const shown = to ?? this.day;
    this._dates.show(shown);
    this._left = { as: was, day: shown };
    this._toFocus = held;
  }

  /** What has focus in a grid, or is to have it once it is drawn. */
  private _heldInGrid(was: YearForm): Held | undefined {
    const focus = this._focusOf(was);
    return focus.held ?? (isNowhere() ? focus.awaited : undefined);
  }

  /** What a grid gave focus to a row for, while that row has it still, else the day of the one that has. */
  private _heldInDates(): Held | undefined {
    const at = this._dates.heldDay?.getTime();
    const gave = this._gave;
    if (gave && (at === undefined ? gave.on === deepActiveElement() : at === gave.to)) {
      return gave.from;
    }
    return at === undefined ? undefined : { at, onName: false };
  }

  /** The day a form was read at, or undefined where nobody moved it. */
  private _dayRead(was: YearForm): Date | undefined {
    if (was === 'dates') return this._dates.dayInView();
    if (was === 'columns') return this._columns.day;
    if (was === 'rows') return this._rows.day;
    const { day } = this._reading;
    const isShown = this._months().some(
      ({ year, month }) => year === Zone.year(day) && month === Zone.month(day),
    );
    return isShown ? day : firstOf(this._months()[0]);
  }

  /** The card's configuration with Year's own lines over it. */
  private get _config(): Config {
    const from = this._host.config();
    const { countdowns } = this._host.options();
    const lines = JSON.stringify(countdowns);
    if (this._own?.from !== from || this._own.lines !== lines) {
      this._own = { from, lines, config: lines === '{}' ? from : { ...from, ...countdowns } };
    }
    return this._own.config;
  }

  //---------------------------------------------------------------------------
  // ITS EVENTS
  //---------------------------------------------------------------------------

  /** Whether a calendar the year draws has still to answer. */
  get loading(): boolean {
    return this._events.loading;
  }

  /**
   * Whether everything a day's list can hold is in, those calendars among it that the year doesn't
   * draw. A failed one has answered.
   */
  get complete(): boolean {
    const { calendars } = this._host.viewer().visibility;
    return this._events.waiting.every((id) => calendars.has(id)) && this._host.todosIn();
  }

  /** The calendars that failed, that this viewer may know of. */
  get failed(): ReadonlyArray<string> {
    const { calendars } = this._host.viewer().visibility;
    return this._events.failed.filter((id) => !calendars.has(id));
  }

  /**
   * The calendars this viewer is shown.
   *
   * @param drawn - Whether only those the year draws, where a day's list holds them all
   */
  private _calendars(drawn: boolean): string[] {
    const { hidden, visibility } = this._host.viewer();
    const { sources } = this._host.options();
    const shown = this._host.config().entities.flatMap((entry) => {
      const id = typeof entry === 'string' ? entry : entry.entity;
      const isShown =
        (!drawn || isSource(entry, sources)) &&
        !configEntryHidden(entry, visibility) &&
        !entryFiltered(entry, hidden, id);
      return isShown ? [id] : [];
    });
    return [...new Set(shown)];
  }

  /**
   * What may be said of a day that lists nothing, by the calendars of its own year: another year on
   * screen may have loaded where this one failed.
   *
   * @param day - The day
   * @returns Whether an answer is still out, which calendars it lists failed, and whether all did
   */
  dayAnswers(day: Date): { awaited: boolean; failed: ReadonlyArray<string>; none: boolean } {
    const { key } = this._windowOf(this._months(this._yearsTo(day)));
    const answers = this._events.answersFor(key);
    const { calendars } = this._host.viewer().visibility;
    const listed = this._calendars(false);
    const failed = listed.filter((id) => answers?.failed.includes(id));
    return {
      awaited:
        answers === undefined ||
        [...answers.waiting, ...answers.retried].some((id) => !calendars.has(id)) ||
        !this._host.todosIn(),
      failed,
      none: listed.length > 0 && failed.length === listed.length,
    };
  }

  /**
   * Whether no calendar this viewer may know of failed the last time it answered, so that a day
   * without events is free.
   */
  private get _sure(): boolean {
    const { calendars } = this._host.viewer().visibility;
    return !this._events.answers.some(({ failed, retried }) =>
      [...failed, ...retried].some((id) => !calendars.has(id)),
    );
  }

  /**
   * Everything the year holds, for the list of a day.
   *
   * @param filtered - Whether without what the calendar filter hides
   * @returns The events, in the calendars' order
   */
  everything(filtered = true): CalendarEventData[] {
    const viewer = this._host.viewer();
    return this._events.events(filtered ? viewer : { ...viewer, hidden: new Set() });
  }

  /**
   * What the years shown hold of some days ({@link YearEvents.heldIn}).
   *
   * @param from - The first day
   * @param until - The day after the last
   * @returns It
   */
  heldIn(from: Date, until: Date): CalendarEventData[] {
    return this._events.heldIn(from, until);
  }

  /** A day's cell in a year drawn as a grid, where focus comes back to. */
  cellOf(day: Date): HTMLElement | undefined {
    return this._focus.cell(day);
  }

  /** Focuses the day under a press on something drawn over it. */
  focusUnder(pressed: Element, at: { readonly clientX: number; readonly clientY: number }): void {
    this._focus.under(pressed, at);
  }

  /** Asks the calendars that failed again. */
  retry(): void {
    this._events.retry();
    this._host.requestUpdate();
  }

  /** Asks every calendar of the year again. */
  refresh(): void {
    this._events.refresh();
  }

  /**
   * A calendar was written to, or changed live.
   *
   * @param written - The calendars a write touched
   */
  changed(written?: ReadonlyArray<string>): void {
    this._events.changed(written);
  }

  /** The page went to the background: what is in memory goes after a while. */
  rest(): void {
    this._resting = true;
    this._events.rest();
  }

  /** Lets go, as the card shows something else or leaves the page. */
  leave(): void {
    this._events.leave();
    this._forgetTurns();
    this._reading.forget();
    this._sideways.leave();
    clearTimeout(this._keeps);
    this._dates.leave();
    this._columns.leave();
    this._rows.leave();
    this._area?.style.removeProperty(PINNED_HEAD_HEIGHT_PROPERTY);
  }

  /** Has some years loaded, and others ahead of being shown. */
  private _ask(
    years: ReadonlyArray<ReadonlyArray<YearMonth>>,
    ahead: ReadonlyArray<ReadonlyArray<YearMonth>> = [],
  ): boolean {
    const hass = this._host.hass();
    // A card off the page is drawn once more as it goes, and asks for nothing.
    if (!hass || !this._host.connected()) return false;
    // A draw in the background, for a state that changed, is nobody looking again.
    if (this._resting && document.visibilityState === 'hidden') return true;
    this._resting = false;
    const askFor = (months: ReadonlyArray<YearMonth>) => ({
      hass,
      config: this._host.config(),
      sources: this._host.options().sources,
      window: this._windowOf(months),
    });
    this._events.show(years.map(askFor), Date.now(), ahead.map(askFor));
    return true;
  }

  /** Draws what was loaded or counted, once a scroll over months that are drawn rests: it does so then. */
  private _cameIn(): void {
    if (!this._tracked?.isHeld) this._host.requestUpdate();
  }

  private _windowOf(months: ReadonlyArray<YearMonth>) {
    const last = months[months.length - 1];
    const start = firstOf(months[0]);
    const zone = Zone.key();
    const day = getLocalDateKey(start);
    return {
      start,
      end: Zone.at(last.year, last.month + 1, 1),
      days: months.reduce((sum, { days }) => sum + days, 0),
      key: zone ? `${day} ${zone}` : day,
    };
  }

  /** How many years on from the one holding today a day's is. */
  private _yearsTo(day: Date): number {
    const [{ year, month }] = this._months(0);
    return Math.floor(((Zone.year(day) - year) * 12 + Zone.month(day) - month) / 12);
  }

  private _forgetHolds(): void {
    for (const holds of this._yearHolds.values()) holds.forget();
    this._yearHolds.clear();
  }

  /** What the lists of a year's days hold where months stand side by side, once it is counted. */
  private _holdsOf(turned: number) {
    const holds = this._yearHolds.get(turned);
    return holds && this._isIn(turned) ? this._counted(holds, this._months(turned)) : undefined;
  }

  /**
   * What decides which events this viewer sees and what they are called: the same object for as long
   * as nothing of it changed.
   */
  private _sightNow(): object {
    const config = this._host.config();
    const hass = this._host.hass();
    const language = this._host.language();
    const { hidden, visibility } = this._host.viewer();
    const { separator } = getTranslations(language);
    const names = config.entities.map((entry) =>
      typeof entry === 'string'
        ? heldBy({ _entityId: entry } as CalendarEventData, config, hass, separator)
        : heldBy(
            { _entityId: entry.entity, _matchedConfig: entry } as CalendarEventData,
            config,
            hass,
            separator,
          ),
    );
    const seen = [hidden, visibility.hidden, visibility.calendars, visibility.lists].map((ids) =>
      [...ids].sort(),
    );
    const said = JSON.stringify([seen, names, this._host.options().sources]);
    return this._sight.of([config, language, hass?.locale, said], () => ({}));
  }

  /** What the days of a year are counted from now. */
  private _countFrom(months: ReadonlyArray<YearMonth>): CountedFrom {
    const { start, days, key } = this._windowOf(months);
    let from = this._countedBy.get(key);
    if (!from) {
      const events = this._events.events(this._host.viewer(), key);
      from = { events, by: [this._sightNow(), this._host.todosSay(start, days)] };
      this._countedBy.set(key, from);
    }
    return from;
  }

  /** What was counted of a year, unless anything it was counted from is another by now. */
  private _counted(holds: YearHolds, months: ReadonlyArray<YearMonth>) {
    const { events, by } = this._countFrom(months);
    return holds.of(months, events, by);
  }

  /** Whether everything the lists of a year's days can hold is in ({@link complete}). */
  private _isIn(turned: number): boolean {
    return this._hasAnswers(turned) && this._host.todosIn();
  }

  /** Whether every calendar this viewer may know of has answered for a year. */
  private _hasAnswers(turned: number): boolean {
    const { calendars } = this._host.viewer().visibility;
    const { key } = this._windowOf(this._months(turned));
    return this._events.has(key) && !this._events.waitingFor(key).some((id) => !calendars.has(id));
  }

  /**
   * What there is of a year to draw, once each calendar drawn in it for this viewer has answered. What
   * its days list may still wait for others.
   */
  private _readOf(turned: number): YearRead | undefined {
    const { key } = this._windowOf(this._months(turned));
    const drawn = this._calendars(true);
    return this._events.readOf(key, (id) => drawn.includes(id));
  }

  /** Counts what each day of a year holds, unless that is known. */
  private _count(holds: YearHolds, months: YearMonth[]): void {
    const { events, by } = this._countFrom(months);
    holds.read(months, events, by);
  }

  /** What of a year the months of a track draw, or nothing where it isn't asked for. */
  private _planOf(turned: number): ReadonlyArray<MonthPlan> {
    const plan = this._plansNow?.get(turned) ?? this._readPlan(turned);
    this._plansNow?.set(turned, plan);
    return plan;
  }

  private _readPlan(turned: number): ReadonlyArray<MonthPlan> {
    const months = this._months(turned);
    const { key } = this._windowOf(months);
    if (!this._events.has(key)) return this._plans.get(turned)?.last ?? [];
    const events = this._events.drawn(this._events.events(this._host.viewer(), key));
    const { config, language, hass } = {
      config: this._host.config(),
      language: this._host.language(),
      hass: this._host.hass(),
    };
    let plan = this._plans.get(turned);
    if (!plan) this._plans.set(turned, (plan = new Last()));
    return plan.of([key, config, language, hass?.config, hass?.locale, ...events], () =>
      planYear(months, events, { config, language, hass, shades: true }),
    );
  }

  /** Whether the filter hides every calendar the year draws, of those this viewer has. */
  private get _filtered(): boolean {
    const { hidden, visibility } = this._host.viewer();
    const { sources } = this._host.options();
    const shown = this._host
      .config()
      .entities.filter(
        (entry) => isSource(entry, sources) && !configEntryHidden(entry, visibility),
      );
    return shown.length > 0 && shown.every((entry) => entryFiltered(entry, hidden));
  }

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /**
   * Draws the year, and has its events loaded.
   *
   * @returns What the card shows in place of its days
   */
  draw(): TemplateResult {
    this._attachStyles();
    this._countedBy.clear();
    this._plansNow = new Map();
    const drawn = this._draw();
    this._plansNow = undefined;
    return drawn;
  }

  private _draw(): TemplateResult {
    const language = this._host.language();
    const words = getTranslations(language);
    const hass = this._host.hass();
    const says = (text: string) => inLanguageDirection(text, languageMark(language, hass));
    const width = this._host.widthPx();
    const as = this._as;
    this._changeForm(as);
    this._had =
      as === 'dates' ? undefined : (this._focus.held ?? (isNowhere() ? this._had : undefined));
    if (this._filtered) {
      // What isn't drawn is neither asked for nor said to have failed.
      this.leave();
      return renderCalendarsHidden(language, hass, () => this._host.showCalendars());
    }

    const months = this._months();
    this._tracked?.hold(this._had);
    const track = this._tracked;
    const { shown, ahead, passing } = track?.years ?? HERE;
    const ofYear = (by: number) => (track ? this._months(by) : months);
    const asked = this._ask(shown.map(ofYear), ahead.map(ofYear));
    // A year's plan goes with its events, but for one the track still scrolls away from.
    const kept = [...shown, ...ahead, ...passing];
    for (const by of [...this._plans.keys()]) {
      // One under the other, the months of every year in memory have a height of their own.
      const isHere = as === 'rows' && this._events.has(this._windowOf(this._months(by)).key);
      if (!kept.includes(by) && !isHere) this._plans.delete(by);
    }
    const { loading } = this;
    const all = this._events.events(this._host.viewer());
    const events = this._events.drawn(all);
    const name = this.heading.range;
    const more = (count: number) => words.moreEvents.replace('{count}', () => String(count));
    const month = this._host.openMonth();
    const tappable = this._host.eventsTappable();
    const sure = this._sure;
    const { stop } = this._focus;
    const press: GridPress = {
      key: this._focus.key,
      focus: this._focus.taken,
      ...(month && { month }),
      more: (listed, from, days, pill, at) =>
        this._host.listEvents(
          () => this._asPlanned(listed, from),
          says(rangeLabel({ start: from, days }, language, new Date())),
          (at && this._focus.dayUnder(pill, at)) ?? from,
          pill,
        ),
    };
    const said = (empty: boolean) => this._says(loading, asked && !loading && empty, words, says);
    // As one thing among those a day is named with, it trails off into nothing.
    const waits = words.loading.replace(/\s*(\.{3}|…)$/, '');
    /** Said once as days of the year on screen begin to wait, by their names and by this. */
    const status = (waiting: boolean, note: string | undefined) =>
      html`<span class="label-name" role="status"
        >${waiting && note === undefined ? says(words.loading) : ''}</span
      >`;
    const names = this._host.dark() ? 'year dark' : 'year';
    if (track) {
      const empty = shown.every((by) => this._planOf(by).every(isEmpty));
      const note = said(empty);
      const draw = {
        loading: loading || !asked,
        says: note,
        more,
        separator: words.separator,
        waits,
        asks: (turned: number) => shown.includes(turned),
        sure,
        holds: (turned: number) => this._holdsOf(turned),
        todosOn: (day: Date) => this._host.todosSay(day, 1),
        sight: this._sightNow(),
        stop,
        tappable,
        press,
        last: this._focus.last,
        pending: (turned: number) => !this._isIn(turned),
      };
      return html`<div class=${names} lang=${language}>
        ${status(!shown.every((by) => this._isIn(by)), note)}${
          as === 'rows' ? this._rows.draw(draw) : this._columns.draw(draw)
        }
      </div>`;
    }
    if (as === 'dates') {
      const config = this._config;
      return html`<div class=${names} lang=${language}>
        ${this._dates.draw({
          months,
          events,
          config,
          name,
          loading: loading || !asked,
          failed: !sure,
          says: said(false),
          empty: this._emptyWords(words, says),
          openMonth: month,
        })}
      </div>`;
    }
    const { plan, rows, repeats } = this._planned(months, events);
    // `days_of_week` may leave nothing of them.
    const note = said(plan.every(isEmpty));
    const look = this._look ?? this._guess(width);
    const heights = (this._heights = plannerHeights({
      ...look,
      rows,
      maxRows: this._host.options().maxRows,
      iconLine: repeats && wantsIconLine(look),
      tinted: plan.some(({ tints }) => tints.length > 0),
    }));
    const fit = fitPlanner(look, heights, repeats, language, more);
    this._across = fit.sideways;
    const looks = new YearLooks(this._host.config(), language, hass);
    for (const event of events) looks.of(event);
    const placed = this._placed.of(
      [plan, looks.said, heights.rows, ...heights.months, ...fit.by],
      () => {
        const words = fit.words(looks);
        return plan.map((each) => placeMonth(each, heights.rows, fit.sizes, words));
      },
    );
    const holds = this.complete ? this._counted(this._holds, months) : undefined;
    const config = this._host.config();
    const today = new Date();
    const firstDay = getFirstDayOfWeek(this._host.config().first_day_of_week, hass?.locale);
    const weekend = getWeekendDays(hass);
    return html`<div class=${names} lang=${language} style=${fit.style}>
      ${status(!this.complete, note)}${guard(
        // A state that changes elsewhere draws no day again.
        [
          placed,
          looks.said,
          getLocalDateKey(today),
          looks.countOver(plan.flatMap(eventsOf)),
          language,
          name,
          firstDay,
          weekend.join(),
          loading,
          note,
          holds,
          sure,
          stop,
          tappable,
          month !== undefined,
          config,
          fit.sideways !== undefined,
        ],
        () =>
          renderPlanner({
            plan,
            placed,
            looks,
            heights,
            sizes: fit.sizes,
            isSideways: fit.sideways !== undefined,
            weekdays: fit.weekdays,
            firstDay,
            weekend,
            today,
            language,
            name,
            separator: words.separator,
            more,
            busy: loading,
            loading: waits,
            says: note,
            config,
            holds,
            sure,
            stop,
            tappable,
            press,
            sideways: this._sideways,
          }),
      )}
    </div>`;
  }

  /** What of the year is drawn where, worked out again only where its events or their words changed. */
  private _planned(months: ReadonlyArray<YearMonth>, events: ReadonlyArray<CalendarEventData>) {
    const config = this._host.config();
    const language = this._host.language();
    const hass = this._host.hass();
    const [{ year, month }] = months;
    return this._plan.of(
      [Zone.key(), year, month, config, language, hass?.config, hass?.locale, ...events],
      () => {
        const plan = planYear(months, events, { config, language, hass, shades: true });
        return {
          plan,
          rows: plan.map(({ runs }) => rowsOf(runs)),
          repeats: plan.some(({ days }) => days.some((day) => day.repeats.length > 0)),
        };
      },
    );
  }

  /**
   * Events of a month as the year holds them by now: one may be changed or gone since they were
   * listed.
   */
  private _asPlanned(events: ReadonlyArray<CalendarEventData>, on: Date): CalendarEventData[] {
    const all = this._tracked ? this._planOf(this._yearsTo(on)) : (this._plan.last?.plan ?? []);
    const plan = all.find(
      ({ month }) => month.year === Zone.year(on) && month.month === Zone.month(on),
    );
    const now = plan
      ? [
          ...[...plan.runs, ...plan.tints].map(({ event }) => event),
          ...plan.days.flatMap(({ once }) => once),
        ]
      : [];
    if (events.every((event) => now.includes(event))) return [...events];
    // Each is found once: without ids of their own, two may differ in their end alone.
    return events.flatMap((event) => {
      const target = ringTargetOf(event);
      const at = now.findIndex(
        (each) => isRingTarget(each, target) && (target.uid || endOf(each) === endOf(event)),
      );
      return at < 0 ? [] : now.splice(at, 1);
    });
  }

  /** What the year says over its days: that it is empty, or which one is on its way. */
  private _says(
    loading: boolean,
    empty: boolean,
    words: ReturnType<typeof getTranslations>,
    says: (text: string) => string,
  ): string | undefined {
    if (empty) return this._emptyWords(words, says);
    if (!loading || this._host.headed()) return undefined;
    return says(`${this.heading.range} · ${words.loading}`);
  }

  /**
   * What the years on screen say without events, or undefined where no calendar loaded in any of them:
   * the card's notice says what couldn't be loaded.
   */
  private _emptyWords(
    words: ReturnType<typeof getTranslations>,
    says: (text: string) => string,
  ): string | undefined {
    const drawn = this._calendars(true);
    const { answers } = this._events;
    const noneLoaded = answers.every(({ failed }) => drawn.every((id) => failed.includes(id)));
    if (noneLoaded && drawn.length > 0 && answers.length > 0) return undefined;
    return says(this._sure ? words.yearEmpty : words.noEventsLoaded);
  }

  /** What a first draw goes by, before anything of it can be measured. */
  private _guess(width: number | null): Look {
    const host = this._host.root()?.host;
    return {
      width: Math.max(0, (width ?? 0) - 32),
      scale: 1,
      family: (host && getComputedStyle(host).fontFamily) || 'sans-serif',
      room: null,
      most: false,
    };
  }

  private _attachStyles(): void {
    const root = this._host.root();
    if (!root || this._styled === root) return;
    this._styled = root;
    const sheet = yearStyles.styleSheet;
    if (sheet) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    }
    const style = document.createElement('style');
    style.textContent = yearStyles.cssText;
    root.append(style);
  }

  //---------------------------------------------------------------------------
  // AFTER IT IS DRAWN
  //---------------------------------------------------------------------------

  private get _area(): HTMLElement | null {
    return this._host.root()?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  /** The card is another size: the year is drawn again where that changes it. */
  resized(): void {
    const width = this._host.cardPx();
    if (width !== null && this._form.fit(width)) this._host.requestUpdate();
    else {
      this._dates.resized();
      this.updated();
    }
  }

  /** Whether it is about to be drawn once more in the size it just read, and stands only then. */
  drawsAgain = false;

  /** Reads what the year was drawn in, and draws it again where that says otherwise. */
  updated(): void {
    this.drawsAgain = false;
    this._readDrawn();
    this._countedBy.clear();
  }

  private _readDrawn(): void {
    const area = this._area;
    this._form.seen(area?.querySelector('.year-list') ?? null);
    const track = this._tracked;
    if (area && track) {
      this._pinned(area, 0);
      if (track.updated(area)) {
        this._giveBack();
        this._focus.settle();
        this._focus.keep();
        this._turnOn(track);
      } else this.drawsAgain = true;
      if (this._drawnAs === 'rows') this._measured = this._rows.look ?? this._measured;
      const { shown } = track.years;
      for (const [turned, holds] of this._yearHolds) {
        if (shown.includes(turned)) continue;
        holds.forget();
        this._yearHolds.delete(turned);
      }
      for (const turned of shown) {
        if (!this._isIn(turned)) continue;
        let holds = this._yearHolds.get(turned);
        if (!holds) this._yearHolds.set(turned, (holds = this._newHolds()));
        const months = this._months(turned);
        this._count(holds, months);
      }
      return;
    }
    if (area && this._drawnAs === 'dates') {
      this._dates.updated();
      this._turnDates();
      const from = this._toFocus;
      if (from) {
        const took = this._dates.focusDay(new Date(from.at), this._gave?.on);
        const to = this._dates.heldDay?.getTime();
        this._gave = took === 'nothing' ? undefined : { from, to, on: deepActiveElement() };
        if (took !== 'meanwhile') this._toFocus = undefined;
      }
      this._pinned(area, this._dates.pinned);
      const list = area.querySelector<HTMLElement>('.year-list, .year-size');
      const was = this._measured;
      if (list) this._measured = measure(area, list, this._host.fills());
      // The menu says how many months would fit here.
      if (was?.scale !== this._measured?.scale) this._host.requestUpdate();
      return;
    }
    // A row that had focus as the Planner came gives it to the heading.
    this._dates.keepFocus();
    const planner = area?.querySelector<HTMLElement>('.year-planner');
    if (!area || !planner || planner.offsetWidth <= 0) {
      this._had = undefined;
      return;
    }
    showIcons(planner);
    const look = (this._measured = measure(area, planner, this._host.fills()));
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this.drawsAgain = true;
      this._host.requestUpdate();
      return;
    }
    const { dates, scrolls } = this._heights!;
    this._pinned(area, scrolls ? dates : 0);
    this._reading.place(area, this._months(), dates);
    const held = this._had;
    this._giveBack();
    this._sideways.place(
      planner,
      this._across,
      held && !held.onName ? new Date(held.at) : undefined,
    );
    this._focus.settle();
    if (this.complete) this._count(this._holds, this._months());
  }

  /**
   * Gives focus back to a day or a month's name that was drawn anew under it, as its row is where the
   * days begin to scroll sideways or cease to, unless it went elsewhere.
   */
  private _giveBack(): void {
    const had = this._had;
    this._had = undefined;
    if (had && !this._focus.awaited && isNowhere()) this._focus.go(new Date(had.at), had.onName);
  }

  /** Has focus stay on what is in sight of a year alone once its days have come to rest. */
  private _keepSoon(): void {
    clearTimeout(this._keeps);
    this._keeps = setTimeout(() => {
      if (this._drawnAs === 'planner') this._focus.keep();
    }, REST);
  }

  /** Says how much of the events area what stays at its top takes. */
  private _pinned(area: HTMLElement, px: number): void {
    if (px > 0) area.style.setProperty(PINNED_HEAD_HEIGHT_PROPERTY, `${px}px`);
    else area.style.removeProperty(PINNED_HEAD_HEIGHT_PROPERTY);
  }
}
