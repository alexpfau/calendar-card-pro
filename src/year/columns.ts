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
import { type MonthRange, evenly } from './columns-track';
import type { YearRead } from './events';
import type { DaysPressed } from './grid-focus';
import {
  type GridPress,
  type GridWords,
  type MonthName,
  dayName,
  eachOnce,
  isNameButton,
  markPress,
  monthName,
  renderMonthName,
  renderUnnamed,
} from './grid-parts';
import { showIcons } from './icons';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure, widthsIn } from './measure';
import { firstOf, monthNumber } from './months';
import { RUNS_ON } from './place';
import { type MonthPlan, eventsOf } from './plan';
import { Still } from './still';
import { type NamedBy, TrackForm, type TrackFormHost, numberOf } from './track-form';
import type { CalendarEventData, Config, Hass } from '../config/types';
import { COVERED, daySlot, eventTapTarget } from '../rendering/activation';
import { drawAvatar } from '../rendering/avatar';
import { FADE, type FadePins, fadeEdges } from '../rendering/edge-fade';
import { keepsMouse, stopCardGesture } from '../rendering/toolbar';
import { getTranslations } from '../translations/localize';
import { getLocalDateKey } from '../utils/dates';
import {
  monthChoiceLabel,
  monthHeading,
  monthHeadingMonth,
  monthHeadingYear,
} from '../utils/paging';
import { getFirstDayOfWeek, getWeekendDays } from '../utils/week';
import { weekdayForms } from '../utils/weekday-forms';
import * as Zone from '../utils/zone';

const YEAR = 12;

/** The dates of the longest month, each a row of the grid under the months' names. */
const DATES = 31;

/** The size of a month's name, and what stands beside it and its "+1" besides their words. */
const HEAD_TEXT = 14;
const HEAD_SIDES = 14;
const BADGE_SIDES = 10;

/** The size of a day's number (`columns-styles.ts`), and the most that rows grow for larger ink. */
const DATE_TEXT = 12;
const INK_MOST = 3;

/** What it asks of the view. */
export interface ColumnsHost extends TrackFormHost {
  config(): Config;
  hass(): Hass | null;
  /** `year.month_columns.months` as written, and `year.max_rows`. */
  options(): { readonly months: unknown; readonly maxRows: number };
  widthPx(): number | null;
  /** The text and the room as another form of the year was last drawn in them. */
  look(): Omit<Look, 'width'>;
  /** Whether the card has a height the months share, rather than one that follows them. */
  fills(): boolean;
  /** What of a year is drawn, planned: nothing before the year is asked for. */
  plan(turned: number): ReadonlyArray<MonthPlan>;
  /** What there is of a year to draw, once every calendar drawn in it has answered. */
  read(turned: number): YearRead | undefined;
}

/** The scripts whose signs stand upright under one another; any other line is turned whole. */
const UPRIGHT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** A joined emoji comes apart in an upright line, so a title with one is turned whole. */
const isUpright = (text: string) => UPRIGHT.test(text) && !text.includes('\u200d');

/** What a draw goes by besides. */
export interface ColumnsDraw extends NamedBy {
  /** Whether a calendar of a year in view has still to answer. */
  readonly loading: boolean;
  /** What stands over the days, or undefined. */
  readonly says: string | undefined;
  readonly more: GridWords['more'];
  readonly separator: string;
  /** What a day says of itself until its list is counted. */
  readonly waits: string;
  /** Whether a year is asked for, or here: a day of one further out says nothing of waiting. */
  readonly asks: (turned: number) => boolean;
  readonly sure: boolean;
  /** The day Tab goes to, by its first moment. */
  readonly stop: number;
  /** Whether a press on an event does anything. */
  readonly tappable: boolean;
  readonly press: GridPress;
  /** The day focus was on last, whose month stays drawn wherever the track is. */
  readonly last: Date | undefined;
}

/** The months as they are drawn, and the rows that read them. */
interface DrawnMonths {
  /** Where the track rests, month by month. */
  readonly stops: ReadonlyArray<TemplateResult>;
  readonly months: unknown;
  readonly rows: ReadonlyArray<TemplateResult>;
}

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

/** One card's months side by side. */
export class YearColumns extends TrackForm<ColumnsHost, DrawnMonths> {
  /** How many months stood side by side as they were last drawn. */
  private _count: number | undefined;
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
  /** Where the days are on their way to, as somebody asked for one, and what ends it anywhere else. */
  private _sinksTo: number | undefined;
  private readonly _still = new Still(
    () => (this._sinksTo === undefined ? undefined : this._seen?.scrollTop),
    () => this._land(),
  );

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
  private _fade(days: HTMLElement): number {
    return Math.min(FADE, Math.max(0, (days.clientHeight - this._lay().head) / 3));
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
    const days = this._seen;
    const { sizes, head, scrolls } = this._lay();
    // A day asked for is in sight once both the months and their days have come to rest.
    if (!days || this._moves || this._reveal || this._sinksTo !== undefined) return undefined;
    if (!scrolls) return [1, DATES];
    const { scrollTop } = days;
    const fade = this._fade(days);
    const first = Math.ceil((scrollTop + Math.min(scrollTop, fade) - 1) / sizes.row) + 1;
    const room = scrollTop + days.clientHeight - head - fade;
    return [first, Math.max(first, Math.floor((room + 1) / sizes.row))];
  }

  /** Fits them to the room, all of it as large as the text comes out. */
  private _fitted(months: unknown): ColumnsFit {
    const look = this._look ?? this._guess();
    return fitColumns({ ...look, scale: look.scale * this._ink, asked: askedMonths(months) });
  }

  /** How many months there are and how wide, with the track laid for them. */
  protected _lay(): ColumnsFit {
    const { months } = this._host.options();
    const fit = this._fitted(months);
    const { count, month } = fit;
    const [start, now] = [this._startOf(0), numberOf(new Date())];
    this._track.lay(evenly({ start, now, count, month }));
    return fit;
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

  /** @inheritDoc */
  override reach(day: Date, onName: boolean): boolean {
    if (!super.reach(day, onName)) return false;
    // A name is in sight however far the days are scrolled.
    if (!onName) this._reveal = day;
    return true;
  }

  /** Goes back to the months of today, with today's row in view. */
  override goHome(): void {
    this._reveal = new Date();
    super.goHome();
  }

  /** @inheritDoc */
  override show(day: Date): void {
    this._reveal = day;
    super.show(day);
  }

  /** @inheritDoc */
  override leave(): void {
    super.leave();
    this._still.end();
    this._seen = this._count = this._sinksTo = undefined;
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
    const says = this._saysNow(by.says);
    const fit = this._lay();
    const { sizes } = fit;
    const [begins, ends] = this._track.ends;
    const today = getLocalDateKey(new Date());
    if (today !== this._drawnOn && !this._track.away) this._reveal = new Date();
    this._drawnOn = today;
    const { stops, months, rows } = this._monthsNow(
      [...Object.values(sizes), fit.count, fit.month, begins].join(),
      by,
      (range) => this._drawMonths(fit, by, range),
    );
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
          @scroll=${this._turned}
          @keydown=${press.key}
          @focusin=${press.focus}
          ${fadeEdges({ axis: 'x', pins: this._pins, says: '.columns-grid', follows: true, snaps: true })}
        >
          <div class="columns-room" role="presentation">
            <div class="columns-stops" role="presentation">${stops}</div>
            <div
              class="columns-down"
              role="presentation"
              @scroll=${this._scrolled}
              ${fadeEdges({ axis: 'y', pins: this._pins, says: '.columns-grid', follows: true })}
            >
              ${months}
            </div>
          </div>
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
  private _drawMonths(fit: ColumnsFit, by: ColumnsDraw, [from, to]: MonthRange): DrawnMonths {
    const { count, sizes } = fit;
    const language = this._host.language();
    const hass = this._host.hass();
    const config = this._host.config();
    const { maxRows } = this._host.options();
    const { family } = this._look ?? this._guess();
    const [begins, ends] = this._track.ends;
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
    const readOf = (loading: string) =>
      ({ looks, language, separator, more, config, sure, loading }) as const;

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
      const loading = by.asks(this._yearOf(at)) ? waits : '';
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
            aria-label=${dayName(readOf(loading), named, holds, index + 1)}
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
      const hasYear = at === begins || own.month === 0 || at === first;
      const { unnamed } = monthName(own, '', placed);
      const badge = unnamed.length ? `+${unnamed.length}` : '';
      const { text, year } = headOf(firstOf(own), hasYear, badge);
      const name: MonthName = monthName(own, text, placed);
      const hasDays = isDrawn(at);
      const isCurrent = day !== null;
      // A month out of sight has no cells and so no column, until its name or a day of it has focus.
      return html`<section class=${classesOf('columns-month', { current: isCurrent })}>
        <div
          class="columns-name"
          role=${hasDays ? 'columnheader' : nothing}
          id=${idOf(at)}
          aria-colindex=${hasDays ? column : nothing}
          aria-label=${hasDays ? monthHeading(firstOf(own), language) : nothing}
          aria-current=${isCurrent && !isNameButton(by, name) ? 'date' : nothing}
          aria-hidden=${hasDays ? nothing : 'true'}
        >
          ${renderMonthName({ press, language, separator, more }, name, isCurrent)}${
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
                    loading,
                    letters.join(),
                    weekend.join(),
                    firstDay,
                    day,
                    over,
                    plan && at === now ? looks.countOver(eventsOf(plan)) : 0,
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
      stops: track.map((at) => {
        const rests = count < YEAR || (at - home) % YEAR === 0;
        return html`<i class=${rests ? 'rests' : nothing}></i>`;
      }),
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

  /** The months were scrolled. */
  private readonly _turned = ({ currentTarget }: Event): void => {
    const { scrollLeft } = currentTarget as HTMLElement;
    if (Math.abs(scrollLeft - this._left) >= 1 && !this._track.glides) this._rolls = true;
    this._left = scrollLeft;
    this.restSoon();
  };

  /** Their days were. */
  private readonly _scrolled = ({ currentTarget }: Event): void => {
    const days = currentTarget as HTMLElement;
    this._top = days.scrollTop;
    this._handOn(days);
    this.restSoon();
    if (this._sinksTo !== undefined) {
      if (Math.abs(this._top - this._sinksTo) >= 1) this._still.wait();
      else this._land();
      return;
    }
    this._readDays(days);
  };

  /** The days have come to rest, where they were asked to or where somebody stopped them. */
  private _land(): void {
    this._still.end();
    this._sinksTo = undefined;
    if (this._seen) this._readDays(this._seen);
    this.restSoon();
  }

  /** Takes in that somebody scrolled the days away from where they were put. */
  private _readDays(days: HTMLElement): void {
    // Not what a browser moves because the height changed, nor what is on its way to where it was put.
    const isOwn = this._track.glides || this._heights(days) !== this._putFor;
    if (!isOwn && Math.abs(days.scrollTop - this._put) >= 1) this._kept = undefined;
  }

  /**
   * Has the page take over from a finger that is past the first or the last day. iOS asks no scroller
   * but the next one up, and hands on from there only where that has come to its own end: so the track
   * has a pixel to scroll down, which nothing is seen of, and stands at the same end of it as the days.
   */
  private _handOn(days: HTMLElement): void {
    const track = days.closest('.columns-track')!;
    const end = days.scrollTop > 0 ? 1 : 0;
    // A scroller asked for that alone would stop on its way to a month.
    if (!this._track.glides && Math.round(track.scrollTop) !== end) track.scrollTop = end;
  }

  /** What decides which days are in sight. */
  private _heights(days: HTMLElement): string {
    const { head, sizes } = this._lay();
    return [days.clientHeight, head, sizes.row].join();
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
    const days = track?.querySelector<HTMLElement>('.columns-down');
    if (!whole || !track || !days || whole.offsetWidth <= 0) return true;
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
    const isNew = days !== this._seen;
    this._seen = days;
    const { sizes, head, scrolls } = this._lay();
    let top = isNew ? this._top : undefined;
    const heights = this._heights(days);
    if (heights !== this._putFor) this._reveal ??= this._held ?? this._kept;
    if (this._reveal) {
      // Whole between the fades, with the row under it, which says that there is more.
      const day = Zone.date(this._reveal);
      const fade = this._fade(days);
      const least = head + (day + 1) * sizes.row + fade - days.clientHeight;
      const most = (day - 1) * sizes.row - fade;
      top = Math.max(0, least, Math.min(top ?? days.scrollTop, most));
    }
    this._track.place(track);
    const { glides } = this._track;
    // Where it was put is nobody's scroll.
    if (!glides) this._left = track.scrollLeft;
    if (scrolls && top !== undefined) {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this._still.end();
      this._sinksTo = undefined;
      if (glides && !calm && Math.abs(days.scrollTop - top) >= 1) {
        this._sinksTo = top;
        this._still.wait();
        days.scrollTo({ top, behavior: 'smooth' });
      } else days.scrollTop = top;
    }
    if (scrolls) this._handOn(days);
    this._fillSoon();
    this._putFor = heights;
    if (this._sinksTo === undefined) this._put = days.scrollTop;
    else if (top !== undefined) this._put = top;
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

  /** What scrolls the days as last seen, which is another one after anything else was drawn in its place. */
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
  // Logical beside the logical inline insets, as a Planner's are (`bottom` in `renderItems`).
  const top = (day: number) => ({ 'inset-block-start': px((day - 1) * row) });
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
    const { event, before, after } = tint;
    const is = { over: tint.to <= over || looks.areOver([event]) };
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
    const all = aside ? [...events, aside] : events;
    const is = { over: day <= over || looks.areOver(all), repeats, alone };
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
      .calendarCardDaySlot=${own ? COVERED : daySlot(midnight(day))}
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

  const renderBar = ({ run, lane, title, face: hasFace, past: runsOn }: ColumnBar) => {
    const { event, before, after } = run;
    const tap = tapOf(event);
    const past = run.to <= over || looks.areOver([event]);
    const along = fit.scrolls && runsOn > RUNS_ON * row;
    const is = { over: past, before, after, opens: tap !== undefined, along };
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
    const past = pill.to <= over || looks.areOver(events);
    return html`<span
      class=${classesOf('columns-pill', { over: past, long: long && !short })}
      style=${styleMap({ ...across(pill), ...fromEdge(pill.lane) })}
      .calendarCardYearDays=${onDays(pill)}
      @pointerdown=${keepsMouse}
      @click=${list}
      ><span>${short ? '' : '+'}${events.length}</span></span
    >`;
  };

  return html`<div class="columns-items" aria-hidden="true">
    ${tints.map(renderTint)}${marks.map(renderMark)}${bars.map(renderBar)}${pills.map(renderPill)}
  </div>`;
}
