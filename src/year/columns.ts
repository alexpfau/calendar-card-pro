/**
 * Year as months side by side: columns of days on a track that is scrolled sideways, with trips upright
 * at each month's far edge. It draws from the same years, plans and looks as the Planner. Its own are
 * how many months there are (`columns-fit.ts`), where they stand (`columns-track.ts`) and where events
 * stand in them (`columns-place.ts`).
 */

import { type TemplateResult, html, nothing } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { type ColumnsFit, INSET, NAMED, askedMonths, fitColumns } from './columns-fit';
import {
  type ColumnBar,
  type ColumnTitle,
  EDGE,
  type PlacedColumn,
  placeColumn,
} from './columns-place';
import { Track, monthNumber } from './columns-track';
import type { DaysPressed } from './grid-focus';
import {
  type DayHolds,
  type GridPress,
  type GridWords,
  type MonthName,
  dayName,
  eachOnce,
  markPress,
  monthName,
  renderMonthName,
  renderUnnamed,
} from './grid-parts';
import { type YearHeading, monthsHeading } from './heading';
import { showIcons } from './icons';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure, widthsIn } from './measure';
import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import { weekdayForms } from './weekdays';
import type { CalendarEventData, Config, Hass } from '../config/types';
import { COVERED, daySlot, eventTapTarget } from '../rendering/activation';
import { drawAvatar } from '../rendering/avatar';
import { FADE, type FadePins, fadeEdges } from '../rendering/edge-fade';
import { stopCardGesture } from '../rendering/toolbar';
import { getTranslations } from '../translations/localize';
import { getLocalDateKey } from '../utils/dates';
import {
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingYear,
} from '../utils/paging';
import { getFirstDayOfWeek, getWeekendDays } from '../utils/week';
import * as Zone from '../utils/zone';

const YEAR = 12;

/** The dates of the longest month, each a row of the grid under the months' names. */
const DATES = 31;

/** How near the end of the years loaded the months in view come before the next one is asked for. */
const LEAD = 3;

/** The size of a month's name, and what stands beside it and its "+1" besides their words. */
const HEAD_TEXT = 14;
const HEAD_SIDES = 14;
const BADGE_SIDES = 10;

/** The size of a day's number (`columns-styles.ts`), and the most that rows grow for larger ink. */
const DATE_TEXT = 12;
const INK_MOST = 3;

/** How long nothing may have moved before it is at rest. */
const REST = 200;

/** What it asks of the view. */
export interface ColumnsHost {
  config(): Config;
  language(): string;
  hass(): Hass | null;
  /** `year.month_columns.months` as written, and `year.max_rows`. */
  options(): { readonly months: unknown; readonly maxRows: number };
  widthPx(): number | null;
  /** The text and the room as another form of the year was last drawn in them. */
  look(): Omit<Look, 'width'>;
  /** Whether the card has a height the months share, rather than one that follows them. */
  fills(): boolean;
  rightToLeft(): boolean;
  requestUpdate(): void;
  /** Nothing moves any more: what was scrolled or turned has come to rest. */
  rested(): void;
  /** The twelve months of the year that holds today, or of one so many years on. */
  months(turned: number): ReadonlyArray<YearMonth>;
  /** What of a year is drawn, planned: nothing before the year is asked for. */
  plan(turned: number): ReadonlyArray<MonthPlan>;
}

/** The scripts whose signs stand upright under one another; any other line is turned whole. */
const UPRIGHT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** A joined emoji comes apart in an upright line, so a title with one is turned whole. */
const isUpright = (text: string) => UPRIGHT.test(text) && !text.includes('\u200d');

/** What a draw goes by besides. */
export interface ColumnsDraw {
  /** Whether a calendar of a year in view has still to answer. */
  readonly loading: boolean;
  /** What stands over the days, or undefined. */
  readonly says: string | undefined;
  readonly more: GridWords['more'];
  readonly separator: string;
  /** What a day says of itself until its list is counted. */
  readonly waits: string;
  readonly sure: boolean;
  /** What each day's list holds in a year, month by month; undefined until it is counted. */
  readonly holds: (turned: number) => DaysHeld | undefined;
  /** What the to-dos of a day say of themselves, '' on a card without any. */
  readonly todosOn: (day: Date) => string;
  /** What decides which events a viewer sees and what they are called: another one once that changed. */
  readonly sight: object;
  /** The day Tab goes to, by its first moment. */
  readonly stop: number;
  /** Whether a press on an event does anything. */
  readonly tappable: boolean;
  readonly press: GridPress;
  /** The day focus was on last, whose month stays drawn wherever the track is. */
  readonly last: Date | undefined;
}

/** What each day's list holds in a year, month by month. */
type DaysHeld = ReadonlyArray<ReadonlyArray<DayHolds>>;

/** The months as they are drawn, and the rows that read them. */
interface DrawnMonths {
  readonly months: unknown;
  readonly rows: ReadonlyArray<TemplateResult>;
}

/** The years on screen, and those to load ahead, by how many on from today's each is. */
export interface YearsInView {
  readonly shown: ReadonlyArray<number>;
  readonly ahead: ReadonlyArray<number>;
  /** Those the track still scrolls away from, which nothing more is asked for. */
  readonly passing: ReadonlyArray<number>;
}

const firstOf = ({ year, month }: YearMonth): Date => Zone.at(year, month, 1);
const numberOf = (day: Date) => monthNumber({ year: Zone.year(day), month: Zone.month(day) });
/** What a month's name goes by in the grid's first row, and a date of it in the date's row. */
const idOf = (month: number, date = 0) => (date ? `year-${month}-${date}` : `year-${month}`);
/** How much larger a day's number came out than it was asked for. */
const inkOf = (date: Element | null, scale: number): number => {
  const size = date ? parseFloat(getComputedStyle(date).fontSize) : NaN;
  const ink = Math.round((size / (DATE_TEXT * scale)) * 100) / 100;
  return ink > 1 ? Math.min(INK_MOST, ink) : 1;
};
const px = (value: number) => `${Math.round(value * 100) / 100}px`;
const classesOf = (name: string, more: Readonly<Record<string, boolean>>) =>
  [name, ...Object.keys(more).filter((each) => more[each])].join(' ');

const eventsOf = ({ runs, tints, days }: MonthPlan): CalendarEventData[] => [
  ...[...runs, ...tints].map(({ event }) => event),
  ...days.flatMap(({ once, repeats }) => [...once, ...repeats]),
];

/** One card's months side by side. */
export class YearColumns {
  constructor(private readonly _host: ColumnsHost) {}

  private _resting: ReturnType<typeof setTimeout> | undefined;
  /** Whether somebody's scroll is under way, and what was drawn before it, for which size and months. */
  private _rolls = false;
  private _shown:
    | {
        readonly drawn: DrawnMonths;
        readonly of: string;
        readonly from: number;
        readonly to: number;
        /** What the days of each year were named with, and for whose eyes. */
        readonly holds: ReadonlyMap<number, DaysHeld>;
        readonly sight: object;
      }
    | undefined;
  /** What the to-dos of that day said of themselves as a scroll began. */
  private _heldSays: string | undefined;
  /** What was said over the months as they were last drawn. */
  private _said: ColumnsDraw['says'];
  /** The day that has focus, and how many months stood side by side as it was last drawn. */
  private _held: Date | undefined;
  private _count: number | undefined;
  private readonly _track = new Track({
    rightToLeft: () => this._host.rightToLeft(),
    moved: () => this._host.requestUpdate(),
  });
  private _look: Look | undefined;
  /** How much larger its text comes out than it is asked for, as a browser that enlarges text alone has it. */
  private _ink = 1;
  /** Where each month's events stand, and what that was worked out from. */
  private readonly _placed = new Map<number, Last<PlacedColumn>>();
  /** The day whose row is still to be brought into view. */
  private _reveal: Date | undefined = new Date();
  /** The day it was last drawn on: as another one begins, today's row comes into view at home. */
  private _drawnOn = getLocalDateKey(this._reveal!);
  /** The day last brought into view, until somebody scrolls the days: another height keeps it there. */
  private _kept: Date | undefined;
  /** How far the days are scrolled, how far they were put, and for which height that was. */
  private _top = 0;
  private _left = 0;
  private _put = 0;
  private _putFor = '';

  //---------------------------------------------------------------------------
  // WHERE IT STANDS
  //---------------------------------------------------------------------------

  /**
   * Has the day that has focus stay in view as another number of months fits.
   *
   * @param held - The day, or the 1st of a month whose name has it; undefined where focus is elsewhere
   */
  hold(held: { readonly at: number; readonly onName: boolean } | undefined): void {
    const { count } = this._lay();
    const day = held && new Date(held.at);
    if (day && this._count !== undefined && count !== this._count) this._track.bring(numberOf(day));
    // A name is always in sight, wherever the days are scrolled.
    this._held = held?.onName ? undefined : day;
    this._count = count;
  }

  /** How long the days fade at most, above and below. */
  private _fade(track: HTMLElement): number {
    return Math.min(FADE, Math.max(0, (track.clientHeight - this._lay().head) / 3));
  }

  /** What stays in place over the months, and how much of the next ones shows beside them. */
  private readonly _pins = (): FadePins => ({
    top: this._lay().head,
    // A day keeps clear of the names by a margin of its own.
    clearTop: 0,
    lead: INSET,
    trail: INSET,
  });

  /** Which days of a month are in sight, between the fades under its name and at the foot; undefined while anything moves. */
  get sight(): readonly [first: number, last: number] | undefined {
    const track = this._seen;
    const { sizes, head, scrolls } = this._lay();
    if (!track || this._rolls || this._track.glides || this._reveal) return undefined;
    if (!scrolls) return [1, DATES];
    const { scrollTop } = track;
    const fade = this._fade(track);
    const first = Math.ceil((scrollTop + Math.min(scrollTop, fade) - 1) / sizes.row) + 1;
    const room = scrollTop + track.clientHeight - head - fade;
    return [first, Math.max(first, Math.floor((room + 1) / sizes.row))];
  }

  /** Says so once nothing has moved for a while, and has the months further out drawn by then. */
  restSoon(): void {
    clearTimeout(this._resting);
    this._resting = setTimeout(() => {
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
   * The months, as they were as long as a scroll is under way and brings in none that isn't drawn.
   * WebKit snaps at once where anything in a scroller is laid out anew, contained or not, and its own
   * snapping then goes a month further than the scroll did.
   *
   * What a viewer may see goes first: once that changed, or what a day was named with is good no
   * longer, they are drawn at once.
   */
  private _monthsNow(fit: ColumnsFit, by: ColumnsDraw): DrawnMonths {
    const { first, passing, glides } = this._track;
    const of = [...Object.values(fit.sizes), fit.count, fit.month, this._track.ends[0]].join();
    const was = this._shown;
    const isThere = was?.of === of && first >= was.from && first + fit.count - 1 <= was.to;
    const { shown } = this.years;
    // A year that went out of view is counted no longer, but a day of it may have focus still.
    const held = this._rolls && this._held ? by.todosOn(this._held) : undefined;
    this._heldSays ??= held;
    const isStill = () =>
      was!.sight === by.sight &&
      this._heldSays === held &&
      shown.every((year) => !was!.holds.has(year) || by.holds(year) === was!.holds.get(year));
    const waits = this._rolls && passing === undefined && !glides;
    if (was && isThere && waits && isStill()) return was.drawn;
    const [from, to] = this._track.drawn;
    const drawn = this._drawMonths(fit, by);
    const holds = new Map<number, DaysHeld>();
    for (const year of new Set(
      [from, first, first + fit.count - 1, to].map((at) => this._yearOf(at)),
    )) {
      const held = by.holds(year);
      if (held) holds.set(year, held);
    }
    this._shown = { drawn, of, from, to, holds, sight: by.sight };
    return drawn;
  }

  /** Fits them to the room, all of it as large as the text comes out. */
  private _fitted(months: unknown): ColumnsFit {
    const look = this._look ?? this._guess();
    return fitColumns({ ...look, scale: look.scale * this._ink, asked: askedMonths(months) });
  }

  /** How many months there are and how wide, with the track laid for them. */
  private _lay(): ColumnsFit {
    const { months } = this._host.options();
    const fit = this._fitted(months);
    this._track.lay({
      start: monthNumber(this._host.months(0)[0]),
      now: numberOf(new Date()),
      count: fit.count,
      month: fit.month,
    });
    return fit;
  }

  /** How many years on from the one holding today a month's is. */
  private _yearOf(month: number): number {
    return Math.floor((month - this._startOf(0)) / YEAR);
  }

  /** The first month of the year so many years on. */
  private _startOf(year: number): number {
    return monthNumber(this._host.months(0)[0]) + year * YEAR;
  }

  private _month(month: number): YearMonth {
    const year = this._yearOf(month);
    return this._host.months(year)[month - this._startOf(year)];
  }

  /** The months in view. */
  get inView(): YearMonth[] {
    const { count } = this._lay();
    const { first } = this._track;
    return Array.from({ length: count }, (_, at) => this._month(first + at));
  }

  /** What the months in view are called. */
  get heading(): YearHeading {
    return monthsHeading(this.inView, this._host.language());
  }

  /**
   * What the months are called that a page turned leads to.
   *
   * @param by - -1 for the page before, 1 for the next
   * @returns The months, or undefined at the track's end
   */
  beside(by: -1 | 1): string | undefined {
    const { count } = this._lay();
    const first = this._track.pageBeside(by);
    if (first === undefined) return undefined;
    const months = Array.from({ length: count }, (_, at) => this._month(first + at));
    return monthsHeading(months, this._host.language()).range;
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

  /**
   * Turns pages of the months in view.
   *
   * @param by - How many, less than 0 for back
   */
  turn(by: number): void {
    this._lay();
    this._track.turn(by);
  }

  /** Whether a page can be turned that way. */
  leadsOn(by: -1 | 1): boolean {
    this._lay();
    return this._track.pageBeside(by) !== undefined;
  }

  /** The first month in view, in months since year 0. */
  get first(): number {
    this._lay();
    return this._track.first;
  }

  /**
   * How many months stand side by side, and how many could.
   *
   * @param months - The number asked for, as `year.month_columns.months` has it
   * @returns Both
   */
  fit(months: unknown): Pick<ColumnsFit, 'count' | 'most'> {
    return this._fitted(months);
  }

  /**
   * Brings a day into view, or the name of its month, as the keyboard goes there.
   *
   * @param day - Any moment of the day
   * @param onName - Whether the month's name is what is gone to, which is always in sight
   * @returns Whether the track holds it
   */
  reach(day: Date, onName: boolean): boolean {
    this._lay();
    if (!this._track.bring(numberOf(day))) return false;
    if (!onName) this._reveal = day;
    this._host.requestUpdate();
    return true;
  }

  /** Goes back to the months of today, with today's row in view. */
  goHome(): void {
    this._lay();
    this._reveal = new Date();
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
    this._reveal = day;
    this._track.show(numberOf(day));
    this._host.requestUpdate();
  }

  /**
   * Goes on from the day another form of the year was at: home, where that is this month.
   *
   * @param day - The day
   */
  goOn(day: Date): void {
    const { count } = this._lay();
    const { first } = this._track;
    const [month, now] = [numberOf(day), numberOf(new Date())];
    if (month === now && (now < first || now >= first + count)) this.goHome();
    else this.show(day);
  }

  /** The years the months in view are in, and the next ones as they come near. */
  get years(): YearsInView {
    const { count } = this._lay();
    const { first, away } = this._track;
    const last = first + count - 1;
    const [begins, ends] = this._track.ends;
    const shown = [...new Set([first, last].map((each) => this._yearOf(each)))];
    // At home the year before begins right beside the first month, and is asked for by who goes there.
    const near = [...(away ? [Math.max(begins, first - LEAD)] : []), Math.min(ends, last + LEAD)];
    const ahead = [...new Set(near.map((each) => this._yearOf(each)))];
    const from = this._track.passing;
    const passing =
      from === undefined ? [] : [from, from + count - 1].map((at) => this._yearOf(at));
    return { shown, ahead: ahead.filter((each) => !shown.includes(each)), passing };
  }

  /** Lets go, as the card shows something else; its place is kept for the way back. */
  leave(): void {
    this._track.leave();
    clearTimeout(this._resting);
    this._resting = undefined;
    this._rolls = false;
    this._shown = this._heldSays = undefined;
    this._seen = this._look = this._count = undefined;
  }

  /** The years leave memory, and what was worked out from them with them. */
  forget(): void {
    this._placed.clear();
  }

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /**
   * Draws the months.
   *
   * @param by - What it goes by
   * @returns What the card shows in place of its days
   */
  draw(by: ColumnsDraw): TemplateResult {
    const { loading, press } = by;
    // Anything added over the months lays them out anew, which has WebKit go on to the next stop.
    const says = this._rolls ? this._said : by.says;
    this._said = says;
    const fit = this._lay();
    const { sizes } = fit;
    const [begins, ends] = this._track.ends;
    const today = getLocalDateKey(new Date());
    if (today !== this._drawnOn && !this._track.away) this._reveal = new Date();
    this._drawnOn = today;
    const { months, rows } = this._monthsNow(fit, by);
    return html`<div
      class=${classesOf('year-columns', { stacked: sizes.stacked, scrolls: fit.scrolls })}
      style=${styleMap({
        '--columns-month': px(fit.month),
        '--columns-row': px(sizes.row),
        '--columns-head': px(fit.head),
        '--columns-date': px(sizes.date),
        '--columns-mark': px(sizes.mark),
        '--columns-face': px(sizes.face),
        '--columns-bar': px(sizes.bar),
        '--columns-icon': px(sizes.icon),
        '--columns-text': px(fit.title / this._ink),
        '--columns-room': String(sizes.scale),
        '--year-scale': String(sizes.scale / this._ink),
        height: px(fit.height),
      })}
    >
      <div
        class="columns-grid"
        role="grid"
        aria-label=${this.heading.range}
        aria-busy=${loading}
        aria-rowcount=${1 + DATES}
        aria-colcount=${ends - begins + 1}
      >
        <div
          class="columns-track"
          role="presentation"
          @scroll=${this._scrolled}
          @keydown=${press.key}
          @focusin=${press.focus}
          ${fadeEdges({ axis: 'both', pins: this._pins, says: '.columns-grid', follows: true, snaps: true })}
        >
          ${months}
        </div>
        ${rows}
      </div>
      ${
        says === undefined
          ? nothing
          : html`<div class="columns-says"><span role="status">${says}</span></div>`
      }
    </div>`;
  }

  /**
   * The months, and the grid's rows, which take the dates and the names out of them (`aria-owns`):
   * assistive technology reads a month down a column, as it is drawn, though each is an element of
   * its own that sticks, snaps and is drawn by itself. The rows stand outside what scrolls.
   */
  private _drawMonths(fit: ColumnsFit, by: ColumnsDraw): DrawnMonths {
    const { count, sizes } = fit;
    const language = this._host.language();
    const hass = this._host.hass();
    const config = this._host.config();
    const { maxRows } = this._host.options();
    const { family } = this._look ?? this._guess();
    const [begins, ends] = this._track.ends;
    const [from, to] = this._track.drawn;
    const { first, home } = this._track;
    const today = new Date();
    const now = numberOf(today);

    const looks = new YearLooks(config, language, hass);
    const plans = new Map<number, MonthPlan>();
    const last = by.last && numberOf(by.last);
    const isDrawn = (at: number) => (at >= from && at <= to) || at === last;
    for (let at = begins; at <= ends; at++) {
      if (!isDrawn(at)) continue;
      const plan = this._host.plan(this._yearOf(at)).find((each) => monthNumber(each.month) === at);
      if (!plan) continue;
      plans.set(at, plan);
      for (const event of eventsOf(plan)) looks.of(event);
    }
    for (const at of [...this._placed.keys()]) if (!plans.has(at)) this._placed.delete(at);
    const words = {
      title: widthsIn(family, fit.title, 500),
      name: widthsIn(family, fit.title),
      list: (titles: ReadonlyArray<string>) => titles.join(by.separator),
    };
    const forms = weekdayForms(getTranslations(language).daysOfWeek, language);
    const letters = forms[forms.length - 1].names;
    const weekend = getWeekendDays(hass);
    const firstDay = getFirstDayOfWeek(config.first_day_of_week, hass?.locale);
    const headWidth = widthsIn(family, HEAD_TEXT * sizes.scale, 700);
    /** A month's name and its year, as much of both as fits beside a "+1". */
    const headOf = (first: Date, hasYear: boolean, badge: string) => {
      const full = monthHeadingMonth(first, language);
      const short = monthChoiceLabel(first, language);
      const year = hasYear ? monthHeadingYear(first, language) : '';
      const long = sizes.width >= NAMED * sizes.scale;
      const room = sizes.width - (HEAD_SIDES + (badge ? BADGE_SIDES : 0)) * sizes.scale;
      const ways = [...(long ? [[full, year]] : []), [short, year], ...(long ? [[full, '']] : [])];
      const [text, beside] = ways.find(
        (way) => headWidth([...way, badge].filter(Boolean).join(' ')) <= room,
      ) ?? [short, ''];
      return { text, year: beside };
    };
    const { more, separator, sure, waits, stop, tappable, press } = by;
    const read = { looks, language, separator, more, config, sure, loading: waits };

    const drawMonth = (at: number) => {
      const own = this._month(at);
      const day = at === now ? Zone.date(today) : null;
      // The days that are over: all of an earlier month, and none of a later one.
      const over = at < now ? own.days : day === null ? 0 : day - 1;
      const plan = plans.get(at);
      const placed =
        plan &&
        this._placedOf(at).of(
          [plan, maxRows, family, separator, fit.title, ...Object.values(sizes)],
          () => placeColumn(plan, maxRows, sizes, words),
        );
      const holds = by.holds(this._yearOf(at))?.[at - this._startOf(this._yearOf(at))];
      const midnight = (date: number) => Zone.at(own.year, own.month, date).getTime();
      const stops = stop >= midnight(1) && stop < midnight(own.days + 1) ? stop : undefined;
      const named = plan ?? { month: own, runs: [], tints: [], days: [] };
      const column = at - begins + 1;
      const draws = () => [
        ...Array.from({ length: own.days }, (_, index) => {
          const weekday = (own.startsOn + index) % 7;
          const is = {
            weekend: weekend.includes(weekday),
            week: weekday === firstDay && index > 0,
            today: index + 1 === day,
            over: index < over,
          };
          const start = midnight(index + 1);
          return html`<div
            class=${classesOf('columns-day', is)}
            role="gridcell"
            id=${idOf(at, index + 1)}
            aria-colindex=${column}
            tabindex=${start === stops ? '0' : '-1'}
            aria-current=${is.today ? 'date' : nothing}
            aria-label=${dayName(read, named, holds, index + 1)}
            .calendarCardDaySlot=${daySlot(start)}
            .calendarCardMonthCell=${start}
          >
            <b>${index + 1}</b><i>${letters[weekday]}</i>
          </div>`;
        }),
        // A date the month doesn't have is an empty cell: what reads a grid counts a row's cells, and
        // without one a later month's 31st would be said to be this month's.
        ...Array.from(
          { length: DATES - own.days },
          (_, index) =>
            html`<div
              class="columns-none"
              role="gridcell"
              id=${idOf(at, own.days + index + 1)}
              aria-colindex=${column}
              style=${`--columns-at:${own.days + index}`}
            ></div>`,
        ),
        placed ? renderEvents(placed, { looks, fit, over, midnight, tappable, press }) : nothing,
      ];
      const is = { rests: count < YEAR || (at - home) % YEAR === 0, current: day !== null };
      const hasYear = at === begins || own.month === 0 || at === first;
      const { unnamed } = monthName(own, '', placed);
      const badge = unnamed.length ? `+${unnamed.length}` : '';
      const { text, year } = headOf(firstOf(own), hasYear, badge);
      const name: MonthName = monthName(own, text, placed);
      const hasDays = isDrawn(at);
      // A month out of sight has no cells and so no column, until its name or a day of it has focus.
      return html`<section class=${classesOf('columns-month', is)}>
        <div
          class="columns-name"
          role=${hasDays ? 'columnheader' : nothing}
          id=${idOf(at)}
          aria-colindex=${hasDays ? column : nothing}
          aria-label=${hasDays ? monthHeading(firstOf(own), language) : nothing}
          aria-hidden=${hasDays ? nothing : 'true'}
        >
          ${renderMonthName({ press, language, separator, more }, name)}${
            year ? html` <span>${year}</span>` : nothing
          }${renderUnnamed(by, name)}
        </div>
        <div class="columns-days" role="presentation" style=${`height:${px(own.days * sizes.row)}`}>
          ${
            !hasDays
              ? nothing
              : guard(
                  [
                    placed,
                    looks.said,
                    column,
                    waits,
                    letters.join(),
                    weekend.join(),
                    firstDay,
                    day,
                    over,
                    language,
                    config,
                    holds,
                    sure,
                    stops,
                    tappable,
                  ],
                  draws,
                )
          }
        </div>
      </section>`;
    };
    const track = Array.from({ length: ends - begins + 1 }, (_, at) => begins + at);
    const columns = track.filter(isDrawn);
    // Drawn here, not as they are rendered: held during a scroll, they stay what they were.
    const drawn = track.map(drawMonth);
    return {
      months: repeat(
        track,
        (at) => at,
        (_, index) => drawn[index],
      ),
      rows: Array.from(
        { length: 1 + DATES },
        (_, date) =>
          html`<div
            role="row"
            aria-rowindex=${date + 1}
            aria-owns=${columns.map((at) => idOf(at, date)).join(' ')}
          ></div>`,
      ),
    };
  }

  private _placedOf(month: number): Last<PlacedColumn> {
    let placed = this._placed.get(month);
    if (!placed) this._placed.set(month, (placed = new Last()));
    return placed;
  }

  /** What a first draw goes by, before anything of it can be measured. */
  private _guess(): Look {
    return { ...this._host.look(), width: this._host.widthPx() ?? 0 };
  }

  //---------------------------------------------------------------------------
  // AFTER IT IS DRAWN
  //---------------------------------------------------------------------------

  private readonly _scrolled = ({ currentTarget }: Event): void => {
    const track = currentTarget as HTMLElement;
    if (Math.abs(track.scrollLeft - this._left) >= 1 && !this._track.glides) this._rolls = true;
    this._left = track.scrollLeft;
    this._top = track.scrollTop;
    this.restSoon();
    // Not what a browser moves because the height changed, nor what is on its way to where it was put.
    const isOwn = this._track.glides || this._heights(track) !== this._putFor;
    if (!isOwn && Math.abs(this._top - this._put) >= 1) this._kept = undefined;
  };

  /** What decides which days are in sight. */
  private _heights(track: HTMLElement): string {
    const { head, sizes } = this._lay();
    return [track.clientHeight, head, sizes.row].join();
  }

  /**
   * Reads what the months were drawn in, and has the track stand where it should.
   *
   * @param area - The card's events area
   * @returns Whether it stands there: not where it is drawn once more, in another size
   */
  updated(area: HTMLElement): boolean {
    const whole = area.querySelector<HTMLElement>('.year-columns');
    const track = whole?.querySelector<HTMLElement>('.columns-track');
    if (!whole || !track || whole.offsetWidth <= 0) return true;
    showIcons(whole, ['.columns-on.repeats', '.columns-aside']);
    const look = measure(area, whole, this._host.fills());
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this._host.requestUpdate();
      return false;
    }
    const ink = inkOf(track.querySelector('.columns-day > b'), look.scale);
    if (ink !== this._ink) {
      this._ink = ink;
      this._host.requestUpdate();
      return false;
    }
    const isNew = track !== this._seen;
    this._seen = track;
    const { sizes, head, scrolls } = this._lay();
    let top = isNew ? this._top : undefined;
    const heights = this._heights(track);
    if (heights !== this._putFor) this._reveal ??= this._held ?? this._kept;
    if (this._reveal) {
      // Whole between the fades, with the row under it, which says that there is more.
      const day = Zone.date(this._reveal);
      const fade = this._fade(track);
      const least = head + (day + 1) * sizes.row + fade - track.clientHeight;
      const most = (day - 1) * sizes.row - fade;
      top = Math.max(0, least, Math.min(top ?? track.scrollTop, most));
    }
    this._track.place(track, scrolls ? top : undefined);
    // Where it was put is nobody's scroll.
    if (!this._track.glides) this._left = track.scrollLeft;
    if (!this._track.isFilled && this._resting === undefined) this.restSoon();
    this._putFor = heights;
    this._put = this._track.glides && top !== undefined ? top : track.scrollTop;
    if (!scrolls) {
      // The day waits for a height at which the days scroll, and all of them are in sight until then.
      this._kept = this._reveal ?? this._kept;
      this._reveal = undefined;
      return true;
    }
    this._kept = this._reveal ?? this._kept;
    this._reveal = undefined;
    return true;
  }

  /** The track as last seen, which is another one after anything else was drawn in its place. */
  private _seen: HTMLElement | undefined;
}

const renderTitle = ({ text, second, width }: ColumnTitle) =>
  html`<span class="columns-title" dir="auto" style=${`max-width:${px(width)}`}
    >${text}${second === undefined ? nothing : html`<br />${second}`}</span
  >`;

/** What a month's events are drawn with. */
interface MonthDraw {
  readonly looks: YearLooks;
  readonly fit: ColumnsFit;
  /** The last day that is over. */
  readonly over: number;
  /** A day's first moment. */
  readonly midnight: (day: number) => number;
  readonly tappable: boolean;
  readonly press: GridPress;
}

/** What stands on a month's days: shades behind them, what is on one of them, and trips. */
function renderEvents(
  { bars, pills, marks, tints }: PlacedColumn,
  { looks, fit, over, midnight, tappable, press }: MonthDraw,
) {
  const {
    sizes: { row, pitch, scale },
  } = fit;
  const colored = (event: CalendarEventData) => ({ '--year-color': looks.of(event).color });
  const top = (day: number) => ({ top: px((day - 1) * row) });
  const across = ({ from, to }: { from: number; to: number }) => ({
    ...top(from),
    height: px((to - from + 1) * row),
  });
  const fromEdge = (lane: number) => ({ 'inset-inline-end': px(EDGE * scale + lane * pitch) });
  const face = (event: CalendarEventData) => drawAvatar(looks.of(event).faces[0]);
  const icon = (event: CalendarEventData) => drawAvatar(looks.of(event).icon);
  const tapOf = (event: CalendarEventData) =>
    eventTapTarget(event, looks.of(event).color, tappable);
  const onDays = ({ from, to }: { from: number; to: number }): DaysPressed => [from, to];

  const renderTint = ({ tint, name }: PlacedColumn['tints'][number]) => {
    const is = { over: tint.to <= over };
    const { event, before, after } = tint;
    // The shade is the days' own ground, so a press on it is one on the day.
    return html`<i
        class=${classesOf('columns-shade', { ...is, before, after })}
        style=${styleMap({ ...colored(event), ...across(tint) })}
      ></i
      >${
        name
          ? html`<span
              class=${classesOf('columns-shade-name', { ...is, two: name.second !== undefined })}
              style=${styleMap({
                ...colored(event),
                ...top(name.day),
                ...(name.start && { 'margin-inline-start': px(name.start) }),
              })}
              .calendarCardEventTap=${tapOf(event)}
              .calendarCardSource=${event._entityId}
              .calendarCardDaySlot=${COVERED}
              .calendarCardYearDays=${onDays(tint)}
              >${renderTitle(name)}</span
            >`
          : nothing
      }`;
  };

  const renderMark = (mark: PlacedColumn['marks'][number]) => {
    const { day, events, repeats, aside, title, size, taken, press: reach } = mark;
    const [event] = events;
    // Beside the name of a shade, what repeats has its icon alone, at the end of the row.
    const alone = aside === event;
    const is = { over: day <= over, repeats, alone };
    // What repeats is its day's, as its icon is beside something else.
    const own = repeats ? undefined : markPress({ looks, tappable, press }, events, midnight(day));
    const opens = own !== undefined && (own.several || own.tap !== undefined);
    return html`<span
      class=${classesOf('columns-on', { ...is, opens })}
      style=${styleMap({
        ...colored(event),
        ...top(day),
        ...(size !== undefined && { '--ccp-avatar-size': px(size) }),
        ...(alone && fromEdge(taken)),
        ...(reach && { '--columns-before': px(-reach.before), '--columns-after': px(reach.after) }),
      })}
      .calendarCardEventTap=${own?.tap}
      .calendarCardSource=${own?.source}
      .calendarCardDaySlot=${opens ? COVERED : daySlot(midnight(day))}
      .calendarCardYearDays=${onDays({ from: day, to: day })}
      @pointerdown=${own?.down}
      @click=${own?.click}
      >${
        alone
          ? nothing
          : repeats
            ? icon(event)
            : own?.several
              ? html`<b class="year-count">${events.length}</b>`
              : face(event)
      }${title ? renderTitle(title) : nothing}${
        aside ? html`<span class="columns-aside">${icon(aside)}</span>` : nothing
      }</span
    >`;
  };

  const renderBar = ({ run, lane, title, face: hasFace }: ColumnBar) => {
    const { event, before, after } = run;
    const tap = tapOf(event);
    const is = { over: run.to <= over, before, after, opens: tap !== undefined };
    return html`<span
      class=${classesOf('columns-bar', is)}
      style=${styleMap({ ...colored(event), ...across(run), ...fromEdge(lane) })}
      .calendarCardEventTap=${tap}
      .calendarCardSource=${event._entityId}
      .calendarCardDaySlot=${COVERED}
      .calendarCardYearDays=${onDays(run)}
      ><span class="columns-label"
        >${hasFace ? face(event) : nothing}${
          title
            ? html`<span
                class=${classesOf('columns-title', { upright: isUpright(title.text) })}
                dir="auto"
                style=${`max-height:${px(title.width)}`}
                >${title.text}</span
              >`
            : nothing
        }</span
      ></span
    >`;
  };

  const renderPill = (pill: PlacedColumn['pills'][number]) => {
    // An event its calendar leaves out days of is there in pieces.
    const events = eachOnce(pill.events);
    const list = (ev: MouseEvent) => {
      stopCardGesture(ev);
      const from = new Date(midnight(pill.from));
      press.more(events, from, pill.to - pill.from + 1, ev.currentTarget as HTMLElement, ev);
    };
    // Two figures don't fit across it, and with the plus not along a single day either.
    const long = events.length > 9;
    const short = long && pill.from === pill.to;
    return html`<span
      class=${classesOf('columns-pill', { over: pill.to <= over, long: long && !short })}
      style=${styleMap({ ...across(pill), ...fromEdge(pill.lane) })}
      .calendarCardYearDays=${onDays(pill)}
      @pointerdown=${stopCardGesture}
      @click=${list}
      ><span>${short ? '' : '+'}${events.length}</span></span
    >`;
  };

  return html`<div class="columns-items" aria-hidden="true">
    ${tints.map(renderTint)}${marks.map(renderMark)}${bars.map(renderBar)}${pills.map(renderPill)}
  </div>`;
}
