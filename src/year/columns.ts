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

import { type ColumnsFit, NAMED, askedMonths, fitColumns } from './columns-fit';
import {
  type ColumnBar,
  type ColumnTitle,
  EDGE,
  type PlacedColumn,
  placeColumn,
} from './columns-place';
import { Track, monthNumber } from './columns-track';
import { type YearHeading, monthsHeading } from './heading';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure, widthsIn } from './measure';
import type { YearMonth } from './months';
import type { MonthPlan } from './plan';
import { weekdayForms } from './weekdays';
import type { CalendarEventData, Config, Hass } from '../config/types';
import { drawAvatar } from '../rendering/avatar';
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

/** How near the end of the years loaded the months in view come before the next one is asked for. */
const LEAD = 3;

/** What of the days stays clear below the day brought into view: the fade. */
const FADES = 32;

/** What it asks of the view. */
export interface ColumnsHost {
  config(): Config;
  language(): string;
  hass(): Hass | null;
  /** `year.month_columns.months` as written, and `year.max_rows`. */
  options(): { readonly months: unknown; readonly maxRows: number };
  widthPx(): number | null;
  /** Whether the card has a height the months share, rather than one that follows them. */
  fills(): boolean;
  rightToLeft(): boolean;
  root(): ShadowRoot | null;
  requestUpdate(): void;
  /** The twelve months of the year that holds today, or of one so many years on. */
  months(turned: number): ReadonlyArray<YearMonth>;
  /** What of a year is drawn, planned: nothing before the year is asked for. */
  plan(turned: number): ReadonlyArray<MonthPlan>;
}

/** The scripts whose signs stand upright under one another; any other line is turned whole. */
const UPRIGHT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** The years on screen, and those to load ahead, by how many on from today's each is. */
export interface YearsInView {
  readonly shown: ReadonlyArray<number>;
  readonly ahead: ReadonlyArray<number>;
  /** Those the track still scrolls away from, which nothing more is asked for. */
  readonly passing: ReadonlyArray<number>;
}

const firstOf = ({ year, month }: YearMonth): Date => Zone.at(year, month, 1);
const numberOf = (day: Date) => monthNumber({ year: Zone.year(day), month: Zone.month(day) });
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

  private readonly _track = new Track({
    rightToLeft: () => this._host.rightToLeft(),
    moved: () => this._host.requestUpdate(),
  });
  private _look: Look | undefined;
  /** Where each month's events stand, and what that was worked out from. */
  private readonly _placed = new Map<number, Last<PlacedColumn>>();
  /** The day whose row is still to be brought into view. */
  private _reveal: Date | undefined = new Date();
  /** The day it was last drawn on: as another one begins, today's row comes into view at home. */
  private _drawnOn = getLocalDateKey(this._reveal!);
  /** How far the days are scrolled, for the way back to them. */
  private _top = 0;

  //---------------------------------------------------------------------------
  // WHERE IT STANDS
  //---------------------------------------------------------------------------

  /** How many months there are and how wide, with the track laid for them. */
  private _lay(): ColumnsFit {
    const { months } = this._host.options();
    const fit = fitColumns({ ...(this._look ?? this._guess()), asked: askedMonths(months) });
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
    return Math.floor((month - monthNumber(this._host.months(0)[0])) / YEAR);
  }

  private _month(month: number): YearMonth {
    const months = this._host.months(this._yearOf(month));
    return months[month - monthNumber(months[0])];
  }

  /** The months in view. */
  private get _inView(): YearMonth[] {
    const { count } = this._lay();
    const { first } = this._track;
    return Array.from({ length: count }, (_, at) => this._month(first + at));
  }

  /** What the months in view are called. */
  get heading(): YearHeading {
    return monthsHeading(this._inView, this._host.language());
  }

  /** The day a date picker opens on, and the year's other forms go on from. */
  get day(): Date {
    const now = new Date();
    const months = this._inView;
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
    this._seen = undefined;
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
   * @param loading - Whether a calendar of a year in view has still to answer
   * @param says - What stands over the days, or undefined
   * @returns What the card shows in place of its days
   */
  draw(loading: boolean, says: string | undefined): TemplateResult {
    const fit = this._lay();
    const { count, sizes } = fit;
    const [begins, ends] = this._track.ends;
    const { first } = this._track;
    const today = getLocalDateKey(new Date());
    if (today !== this._drawnOn && !this._track.away) this._reveal = new Date();
    this._drawnOn = today;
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
        '--columns-text': px(fit.title),
        '--year-scale': String(sizes.scale),
        height: px(fit.height),
      })}
    >
      <div class="columns-track" aria-busy=${loading} @scroll=${this._scrolled}>
        ${this._drawMonths(fit)}
      </div>
      ${first > begins ? html`<i class="columns-fade before"></i>` : nothing}${
        first + count <= ends ? html`<i class="columns-fade after"></i>` : nothing
      }${fit.scrolls ? html`<i class="columns-fade below"></i>` : nothing}${
        says === undefined
          ? nothing
          : html`<div class="columns-says"><span role="status">${says}</span></div>`
      }
    </div>`;
  }

  private _drawMonths(fit: ColumnsFit) {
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
    for (let at = Math.max(begins, from); at <= Math.min(ends, to); at++) {
      const plan = this._host.plan(this._yearOf(at)).find((each) => monthNumber(each.month) === at);
      if (!plan) continue;
      plans.set(at, plan);
      for (const event of eventsOf(plan)) looks.of(event);
    }
    for (const at of [...this._placed.keys()]) if (!plans.has(at)) this._placed.delete(at);
    const words = { title: widthsIn(family, fit.title, 500), name: widthsIn(family, fit.title) };
    const forms = weekdayForms(getTranslations(language).daysOfWeek, language);
    const letters = forms[forms.length - 1].names;
    const weekend = getWeekendDays(hass);
    const firstDay = getFirstDayOfWeek(config.first_day_of_week, hass?.locale);
    const nameOf = sizes.width >= NAMED * sizes.scale ? monthHeadingMonth : monthChoiceLabel;

    const drawMonth = (at: number) => {
      const own = this._month(at);
      const day = at === now ? Zone.date(today) : null;
      // The days that are over: all of an earlier month, and none of a later one.
      const over = at < now ? own.days : day === null ? 0 : day - 1;
      const plan = plans.get(at);
      const placed =
        plan &&
        this._placedOf(at).of([plan, maxRows, family, fit.title, ...Object.values(sizes)], () =>
          placeColumn(plan, maxRows, sizes, words),
        );
      const draws = () => [
        ...Array.from({ length: own.days }, (_, index) => {
          const weekday = (own.startsOn + index) % 7;
          const is = {
            weekend: weekend.includes(weekday),
            week: weekday === firstDay && index > 0,
            today: index + 1 === day,
            over: index < over,
          };
          return html`<div class=${classesOf('columns-day', is)}>
            <b>${index + 1}</b><i>${letters[weekday]}</i>
          </div>`;
        }),
        placed ? renderEvents(placed, looks, fit, over) : nothing,
      ];
      const is = { rests: count < YEAR || (at - home) % YEAR === 0, current: day !== null };
      const hasYear = at === begins || own.month === 0 || at === first;
      return html`<section
        class=${classesOf('columns-month', is)}
        aria-label=${monthHeading(firstOf(own), language)}
      >
        <div class="columns-name">
          <b>${nameOf(firstOf(own), language)}</b>${
            hasYear ? html` <span>${monthHeadingYear(firstOf(own), language)}</span>` : nothing
          }
        </div>
        <div class="columns-days" style=${`height:${px(own.days * sizes.row)}`}>
          ${
            at < from || at > to
              ? nothing
              : guard(
                  [placed, looks.said, letters.join(), weekend.join(), firstDay, day, over],
                  draws,
                )
          }
        </div>
      </section>`;
    };
    return repeat(
      Array.from({ length: ends - begins + 1 }, (_, at) => begins + at),
      (at) => at,
      drawMonth,
    );
  }

  private _placedOf(month: number): Last<PlacedColumn> {
    let placed = this._placed.get(month);
    if (!placed) this._placed.set(month, (placed = new Last()));
    return placed;
  }

  /** What a first draw goes by, before anything of it can be measured. */
  private _guess(): Look {
    const host = this._host.root()?.host;
    return {
      width: this._host.widthPx() ?? 0,
      room: null,
      most: false,
      scale: 1,
      family: (host && getComputedStyle(host).fontFamily) || 'sans-serif',
    };
  }

  //---------------------------------------------------------------------------
  // AFTER IT IS DRAWN
  //---------------------------------------------------------------------------

  private readonly _scrolled = ({ currentTarget }: Event): void => {
    this._top = (currentTarget as HTMLElement).scrollTop;
  };

  /**
   * Reads what the months were drawn in, and has the track stand where it should.
   *
   * @param area - The card's events area
   */
  updated(area: HTMLElement): void {
    const whole = area.querySelector<HTMLElement>('.year-columns');
    const track = whole?.querySelector<HTMLElement>('.columns-track');
    if (!whole || !track || whole.offsetWidth <= 0) return;
    const look = measure(area, whole, this._host.fills());
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this._host.requestUpdate();
      return;
    }
    const isNew = track !== this._seen;
    this._seen = track;
    const { sizes, head, scrolls } = this._lay();
    let top = isNew ? this._top : undefined;
    if (this._reveal) {
      // Whole above the fade, with the row under it, which says that there is more.
      const day = Zone.date(this._reveal);
      const least = head + (day + 1) * sizes.row + FADES - track.clientHeight;
      top = Math.max(0, least, Math.min(top ?? track.scrollTop, (day - 1) * sizes.row));
    }
    this._track.place(track, scrolls ? top : undefined);
    if (scrolls) this._reveal = undefined;
  }

  /** The track as last seen, which is another one after anything else was drawn in its place. */
  private _seen: HTMLElement | undefined;
}

const renderTitle = ({ text, second, width }: ColumnTitle) =>
  html`<span class="columns-title" dir="auto" style=${`max-width:${px(width)}`}
    >${text}${second === undefined ? nothing : html`<br />${second}`}</span
  >`;

/** What stands on a month's days: shades behind them, what is on one of them, and trips. */
function renderEvents(
  { bars, pills, marks, tints }: PlacedColumn,
  looks: YearLooks,
  { sizes: { row, pitch, scale } }: ColumnsFit,
  over: number,
) {
  const colored = (event: CalendarEventData) => ({ '--year-color': looks.of(event).color });
  const top = (day: number) => ({ top: px((day - 1) * row) });
  const across = ({ from, to }: { from: number; to: number }) => ({
    ...top(from),
    height: px((to - from + 1) * row),
  });
  const fromEdge = (lane: number) => ({ 'inset-inline-end': px(EDGE * scale + lane * pitch) });
  const face = (event: CalendarEventData) => drawAvatar(looks.of(event).faces[0]);
  const icon = (event: CalendarEventData) => drawAvatar(looks.of(event).icon);

  const renderBar = ({ run, lane, title, face: hasFace }: ColumnBar) => {
    const { event, before, after } = run;
    const is = { over: run.to <= over };
    return html`<span
      class=${classesOf('columns-bar', { ...is, before, after })}
      style=${styleMap({ ...colored(event), ...across(run), ...fromEdge(lane) })}
      ><span class="columns-label"
        >${hasFace ? face(event) : nothing}${
          title
            ? html`<span
                class=${classesOf('columns-title', { upright: UPRIGHT.test(title.text) })}
                dir="auto"
                style=${`max-height:${px(title.width)}`}
                >${title.text}</span
              >`
            : nothing
        }</span
      ></span
    >`;
  };

  return html`${tints.map(({ tint, name }) => {
    const is = { over: tint.to <= over };
    return html`<i
        class=${classesOf('columns-shade', { ...is, before: tint.before, after: tint.after })}
        style=${styleMap({ ...colored(tint.event), ...across(tint) })}
      ></i
      >${
        name
          ? html`<span
              class=${classesOf('columns-shade-name', { ...is, two: name.second !== undefined })}
              style=${styleMap({ ...colored(tint.event), ...top(name.day) })}
              >${renderTitle(name)}</span
            >`
          : nothing
      }`;
  })}${marks.map(({ day, event, repeats, aside, title, size, taken }) => {
    // Beside the name of a shade, what repeats has its icon alone, at the end of the row.
    const alone = aside === event;
    return html`<span
      class=${classesOf('columns-on', { over: day <= over, repeats, alone })}
      style=${styleMap({
        ...colored(event),
        ...top(day),
        ...(size !== undefined && { '--ccp-avatar-size': px(size) }),
        ...(alone && fromEdge(taken)),
      })}
      >${alone ? nothing : repeats ? icon(event) : face(event)}${title ? renderTitle(title) : nothing}${
        aside ? html`<span class="columns-aside">${icon(aside)}</span>` : nothing
      }</span
    >`;
  })}${bars.map(renderBar)}${pills.map(
    (pill) =>
      html`<span
        class=${classesOf('columns-pill', { over: pill.to <= over, long: pill.events.length > 9 })}
        style=${styleMap({ ...across(pill), ...fromEdge(pill.lane) })}
        ><span>+${pill.events.length}</span></span
      >`,
  )}`;
}
