/**
 * Dates: a year as one column, a row for each event under the name of its month. It is what a narrow
 * card shows of a year, and a form of its own at any width.
 *
 * It opens at today. What is over folds away behind a line at the top, in the year that holds today
 * alone; another year is listed whole. Which rows there are is `dates-rows.ts`'s; this draws them,
 * and keeps the reader's place while rows come and go above it.
 */

import { mdiCalendarTodayOutline, mdiChevronRight } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { type DatesList, type DatesMonth, type DatesRow, listYear, monthKey } from './dates-rows';
import { yearFaces } from './faces';
import { type GridPress, opensMonth } from './grid-parts';
import { YearLooks, isOver } from './looks';
import type { YearMonth } from './months';
import { planYear } from './plan';
import type { CalendarEventData, Config, Hass } from '../config/types';
import * as Activation from '../rendering/activation';
import { drawAvatar } from '../rendering/avatar';
import { renderHiddenLabelNames, renderLabelRun } from '../rendering/leaves';
import { monthDayTitle } from '../rendering/month';
import {
  buildEventPresentation,
  eventCountdown,
  lineNames,
  repeatedCountdowns,
} from '../rendering/presentation';
import { renderRowLock } from '../rendering/private-lock';
import { renderCardContent } from '../rendering/render';
import { type StepDays, StepScroll, type Stepped, spansIn } from '../rendering/step-scroll';
import { stopCardGesture } from '../rendering/toolbar';
import { getTranslations } from '../translations/localize';
import { ownSize } from '../utils/content-box';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import { isAccentTextSentinel } from '../utils/entity-colors';
import { entryOf } from '../utils/events';
import { deepActiveElement } from '../utils/focus';
import { formatLasts } from '../utils/format';
import { sayHeld } from '../utils/label-names';
import { verticalScrollerOf } from '../utils/page-scroll';
import { type PageRange, monthHeading, rangeLabel, todayWord } from '../utils/paging';
import { focusOn } from '../utils/press-focus';
import { inLanguageDirection, languageMark } from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** What Dates asks of the card. */
export interface DatesHost {
  hass(): Hass | null | undefined;
  language(): string;
  /** Whether a press on an event does anything. */
  eventsTappable(): boolean;
  /** How a day is drawn as a button, or undefined where a press on one does nothing of its own. */
  dayButtons(): Activation.DayAddButtons | undefined;
  root(): ShadowRoot | null;
  /** Runs what measures with everything in its place, however far it is on its way in. */
  atRest(run: () => void): void;
  /** Runs something at once, or once a view on its way has come in. */
  onceIn(run: () => void): void;
  requestUpdate(): void;
}

/** What it is drawn from. */
export interface DatesDraw {
  readonly months: ReadonlyArray<YearMonth>;
  /** What the year draws, in the calendars' order. */
  readonly events: ReadonlyArray<CalendarEventData>;
  /** The configuration as it applies to Dates. */
  readonly config: Config;
  /** What the year is called. */
  readonly name: string;
  /** Whether a calendar has still to answer. */
  readonly loading: boolean;
  /** Whether a calendar failed, so that no month may be called empty. */
  readonly failed: boolean;
  /** What stands in place of the rows while the first are on their way, or undefined for the card's own. */
  readonly says?: string;
  /**
   * What stands there once every calendar has answered, and none has a day to list; undefined where
   * none loaded, which the card's notice says.
   */
  readonly empty: string | undefined;
  /** Opens a month in Month from its name, or undefined where that isn't offered. */
  readonly openMonth: GridPress['month'];
}

/** The rows as worked out, and what from. */
interface Worked {
  readonly draw: DatesDraw;
  readonly today: string;
  readonly language: string;
  readonly hass: Hass | null | undefined;
  readonly unfolded: string;
  readonly list: DatesList;
}

/** The row a reader is at, among those drawn, and how far below the top of what scrolls it. */
interface Place {
  readonly rows: ReadonlyArray<string>;
  readonly at: number;
  readonly top: number;
  /** The month that stood there instead, where the list had no row. */
  readonly month?: string;
  /** What scrolled it, and where on the screen that began. */
  readonly scroller: Element | Window | undefined;
  readonly port: number;
}

/** A row as drawn, with its key: never in the page's markup, since it holds what is private. */
type RowElement = HTMLElement & { calendarCardYearRow?: string; calendarCardYearOften?: string };

/** The line of what repeats in a month, with that month. */
type OftenElement = HTMLElement & { calendarCardYearOften?: string };

/** The row that has focus, or that a dialog is to give it back to. */
interface Held {
  readonly rows: ReadonlyArray<string>;
  /** Its place among them, that of the row before a month's line, or -1 for what unfolds what is over. */
  readonly at: number;
  readonly control: string;
  /** Where a month's line has it: the month, and the dates the line stands for. */
  readonly often?: { readonly month: string; readonly keys: ReadonlyArray<string> };
  /** Where a month's name has it, which goes by the month and by no row. */
  readonly name?: string;
}

/** The row whose day is open, and that day. */
interface Pressed extends Pick<Held, 'rows' | 'at'> {
  readonly day: Date;
}

/** What Home Assistant's own bar covers of the page's top, with room to spare. */
const PAGE_TOP = 64;

/** The most dates a month's line names of one thing: a weekly one's. More are counted. */
const DATES_NAMED = 5;

/** How many faces one row holds. */
const FACES = 2;

/** How often a countdown in hours or minutes is read again. */
const CLOCK_TICK = 60_000;

/** How long a row's details may take to open and hold focus, once it has left the row. */
const DIALOG_OPENS = 500;

const ROW = '.year-item';

/** A month of the list, with what tells it from the others. */
type MonthElement = HTMLElement & { calendarCardYearMonth?: string };
const MONTH = '.year-dates-month';
/** Its name as a button. */
const NAME = '.year-dates-open';

const monthOf = (day: Date): string => monthKey({ year: Zone.year(day), month: Zone.month(day) });

/** The first day of a month, from what tells it from the others. */
const firstOf = (month: string): Date => {
  const [year, at] = month.split('-').map(Number);
  return Zone.at(year, at - 1, 1);
};

/** Where a month comes among the others, from what tells it from them. */
const orderOf = (month: string): number => {
  const [year, at] = month.split('-').map(Number);
  return year * 12 + at;
};

/** What a row's keys and presses reach. */
const DAY = '.year-item-day';
const FOLD = '.year-earlier';
const OFTEN = '.year-often';
const CONTROLS = ['.event-button', DAY];
/** Where focus is still the list's, or a dialog's that gives it back. */
const HOLDS = `dialog, ${ROW}, ${OFTEN}, ${NAME}, ${FOLD}`;

const keyOf = (row: HTMLElement): string => (row as RowElement).calendarCardYearRow ?? '';

/** The nearest of some rows that is left: the one itself, else the next, else the one before. */
function nearest(
  { rows, at }: { readonly rows: ReadonlyArray<string>; readonly at: number },
  left: ReadonlyMap<string, HTMLElement>,
): HTMLElement | undefined {
  const key =
    rows.slice(at).find((each) => left.has(each)) ??
    rows
      .slice(0, at)
      .reverse()
      .find((each) => left.has(each));
  return key === undefined ? undefined : left.get(key);
}

const icon = (path: string, name: string): TemplateResult =>
  html`<svg class=${name} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d=${path}></path>
  </svg>`;

/** Words that stay on one line: a length or a countdown under a long range. */
const unbroken = (words: string | null): string | undefined => words?.replace(/ /g, '\u00a0');

/** The day a row opens. */
const dayOf = ({ month: { year, month } }: DatesMonth, { opens }: DatesRow): Date =>
  Zone.at(year, month, opens);

/** One card's year as a list. */
export class YearDates {
  constructor(private readonly _host: DatesHost) {}

  private _worked: Worked | undefined;
  /** Whether what is over is unfolded. */
  private _open = false;
  /** The months whose repeats are unfolded. */
  private readonly _unfolded = new Set<string>();
  /** The day still to be brought into view. */
  private _reveal: Date | undefined;
  /** The day last brought into view. */
  private _to: Date | undefined;
  /** Whether it is its month that was asked for, whose name leads whatever is under it. */
  private _byMonth = false;
  /**
   * The way back from a month: `step` until it is first drawn, which may move the page, then `late` until
   * every calendar has answered. The page stays then: its reader may be somewhere else on it.
   */
  private _comes: 'step' | 'late' | undefined;
  /** Whether the day asked for is slid to, once the list it is in is drawn. */
  private _slides = false;
  /** Whether that may scroll the page, where nothing in the card scrolls the list. */
  private _movesPage = true;
  private _place: Place | undefined;
  private _held: Held | undefined;
  private _blur: ReturnType<typeof setTimeout> | undefined;
  private _pressed: Pressed | undefined;
  /** The list as last seen, which is another one after anything else was drawn in its place. */
  private _seen: HTMLElement | undefined;
  /** Whether a calendar has still to answer. */
  private _loading = false;
  /** Where the list was last scrolled to from here, which is no reading. */
  private _put = 0;
  /** Whether somebody scrolled it since a day was last brought into view. */
  private _isRead = false;
  /** The list's width when its place was read. */
  private _width = 0;
  /** Whether the next draw keeps the place. */
  private _keeps = false;
  /** Whether something else was drawn since. */
  private _back = false;
  /** The line just pressed, and where on the screen it stood: its rows open and close under it. */
  private _pin: { readonly line: HTMLElement; readonly top: number } | undefined;
  private _scroller: Element | Window | undefined;
  private readonly _steps = new StepScroll(
    (area) => {
      // Rows on their way in stand elsewhere than they will.
      let read!: StepDays;
      this._host.atRest(() => (read = this._measureSteps(area)));
      return read;
    },
    () => this._leftSteps(),
    (stepped) => {
      const was = this._said;
      if (!was) return;
      this._sayRows(stepped);
      const { start, days } = this._said ?? {};
      if (+(start ?? 0) !== +was.start || days !== was.days) this._host.requestUpdate();
    },
  );
  private _said: PageRange | undefined;
  /** The way the year asked for was turned to, until it has opened. */
  private _opens: -1 | 1 | undefined;
  /** Whether a year was asked for that is still to be drawn. */
  private _asked = false;
  private _frame = 0;
  /** Draws again while a countdown reads in hours or minutes. */
  private _tick: ReturnType<typeof setTimeout> | undefined;

  //---------------------------------------------------------------------------
  // WHERE IT STANDS
  //---------------------------------------------------------------------------

  /**
   * Has the next draw bring a day into view, unfolding what is over where the day's row is among it.
   *
   * @param day - Any moment of the day
   * @param movesPage - Whether the page may be scrolled to it, where the list grows with the page
   * @param slides - Whether the card's own events area slides there
   */
  show(day: Date, movesPage = true, slides = false): void {
    this._slides = slides;
    this._reveal = this._to = day;
    this._byMonth = false;
    this._isRead = false;
    this._movesPage = movesPage;
    this._said = undefined;
    this._steps.leave();
    this._opens = undefined;
    this._asked = true;
  }

  /** Has the year asked for last open with a month in view, or the next one that has something in it. */
  showMonth(): void {
    this._byMonth = true;
  }

  /** Somebody comes back from a month. */
  comesBack(): void {
    this._comes = 'step';
  }

  /**
   * The day being read, for the year's other forms to go on from.
   *
   * @returns The day of the first row in view, or undefined where nobody has scrolled the list
   */
  dayInView(): Date | undefined {
    // As last read, since a card that takes another form is another width already.
    const place = this._place;
    if (place?.month !== undefined) return firstOf(place.month);
    const key = place?.rows[place.at];
    for (const month of this._worked?.list.months ?? []) {
      const row = month.rows.find((each) => this._keyOf(month, each) === key);
      if (row) return dayOf(month, row);
    }
    return undefined;
  }

  /** The day somebody scrolled to, or undefined where nobody did since one was brought into view. */
  get dayRead(): Date | undefined {
    return this._isRead ? this.dayInView() : undefined;
  }

  /** The day the list is at: where somebody scrolled it to, else the one it was brought to. */
  get day(): Date | undefined {
    return this.dayRead ?? this._to;
  }

  /**
   * A day is about to open.
   *
   * @param from - What of the list was pressed, or undefined where it opens from elsewhere
   */
  opens(from: HTMLElement | undefined): void {
    const row = from?.closest<HTMLElement>(ROW);
    const rows = this._rows();
    const day = row && this._dayRows().find(({ key }) => key === keyOf(row))?.day;
    this._pressed = row && day ? { rows: rows.map(keyOf), at: rows.indexOf(row), day } : undefined;
  }

  /**
   * Where focus goes on the way back from a day: to the button that opened it or, where its row is
   * gone, the nearest one; for another day to one that opens it, the row that begins on it first.
   *
   * @param day - The day
   * @returns The button, or undefined where none is drawn
   */
  buttonFor(day: Date): HTMLElement | undefined {
    const { list } = this._worked ?? {};
    if (!list) return undefined;
    const rows = this._byKey();
    const is = (other: Date) => getCalendarDayDiff(day, other) === 0;
    const pressed = this._pressed && is(this._pressed.day) && nearest(this._pressed, rows);
    const those = this._dayRows().filter(({ key, day: opens }) => rows.has(key) && is(opens));
    const found = those.find(({ first }) => is(first)) ?? those[0] ?? this._rowFor(list, day);
    const row = pressed || (found && rows.get(this._keyOf(found.month, found.row)));
    return row?.querySelector<HTMLElement>(DAY) ?? undefined;
  }

  /**
   * Where focus goes on the way back from a month: to its name or, where the list has nothing of that
   * month, to that of the next one it has something of, else of the last.
   *
   * @param first - The month's first day
   * @returns The name, or undefined where none is a button, or while the month's own may still come
   */
  nameOf(first: Date): HTMLElement | undefined {
    const month = monthOf(first);
    const at = this._monthNear(month);
    if (this._loading && at?.calendarCardYearMonth !== month) return undefined;
    return at?.querySelector<HTMLElement>(NAME) ?? undefined;
  }

  /** A month as drawn: itself, else the next one, else the last. */
  private _monthNear(month: string): MonthElement | undefined {
    const those = [...(this._list?.querySelectorAll<MonthElement>(MONTH) ?? [])];
    const from = orderOf(month);
    return (
      those.find((each) => orderOf(each.calendarCardYearMonth!) >= from) ?? those[those.length - 1]
    );
  }

  /** Whether a calendar has still to answer. */
  get loads(): boolean {
    return this._loading;
  }

  /** The day the list was brought to last. */
  get asked(): Date | undefined {
    return this._to;
  }

  /** Whether the row of that day is in sight, so that nobody has gone on from it. */
  get showsAsked(): boolean {
    const rows = this._byKey();
    const row = this._byMonth ? this._nameAsked(this._to) : this._rowAsked(this._to);
    // Nor is there anything to go on in before the first row.
    if (!row) return rows.size === 0;
    const { top, bottom } = row.getBoundingClientRect();
    const end = this._area?.getBoundingClientRect().bottom ?? window.innerHeight;
    return bottom > this._portTop() + this.pinned && top < Math.min(end, window.innerHeight);
  }

  private _rowAsked(day: Date | undefined): HTMLElement | undefined {
    const found = day && this._worked && this._rowFor(this._worked.list, day);
    return found && this._byKey().get(this._keyOf(found.month, found.row));
  }

  private _nameAsked(day: Date | undefined): HTMLElement | undefined {
    const month = day && this._monthNear(monthOf(day));
    return month?.querySelector<HTMLElement>('.year-dates-name') ?? undefined;
  }

  /** The day of the row that has focus, or the first of the month whose name has it. */
  get heldDay(): Date | undefined {
    const name = this._held?.name;
    if (name !== undefined) return firstOf(name);
    const key = this._held?.rows[this._held.at];
    return key === undefined ? undefined : this._dayRows().find((each) => each.key === key)?.day;
  }

  /**
   * Has a day's row take focus from a form whose day had it, unless something else has it by now. Until
   * there are rows the card's heading has it for them.
   *
   * @param day - The day
   * @param before - What took it for the row before
   * @returns What took it: the row or what stands in for one, the heading meanwhile, or nothing
   */
  focusDay(day: Date, before?: Element | null): 'row' | 'meanwhile' | 'nothing' {
    const now = deepActiveElement();
    if (now && now !== document.body && now !== before) return 'nothing';
    if (this._byKey().size === 0 && this._loading) {
      if (now !== before || !now || now === document.body) focusOn(this._heading);
      return 'meanwhile';
    }
    const list = this._list;
    focusOn(
      this.buttonFor(day) ??
        list?.querySelector<HTMLElement>(CONTROLS.join()) ??
        list?.querySelector<HTMLElement>(FOLD) ??
        this._heading,
    );
    return 'row';
  }

  /** Every row of the year with its key, the day it begins on in its month and the one it opens. */
  private _dayRows() {
    return (this._worked?.list.months ?? []).flatMap((month) =>
      month.rows.map((row) => ({
        month,
        row,
        key: this._keyOf(month, row),
        first: Zone.at(month.month.year, month.month.month, row.from),
        day: dayOf(month, row),
      })),
    );
  }

  /** What a month's name takes of the events area's top while the area scrolls, in pixels. */
  get pinned(): number {
    return this._area ? ownSize(this._list?.querySelector('.year-dates-name')).height : 0;
  }

  /** Folds what is over again, as another year is shown. */
  fold(): void {
    this._open = false;
    this._unfolded.clear();
  }

  /** Lets go, as the card shows something else; the place is kept for the way back. */
  leave(): void {
    clearTimeout(this._tick);
    this._endBlur();
    this._watch(undefined);
    this._steps.leave();
    this._said = undefined;
    this._held = undefined;
    this.forget();
    this._comes = undefined;
  }

  /** The year's events leave memory, and what was worked out from them with them. */
  forget(): void {
    this._worked = undefined;
    this._back = true;
  }

  //---------------------------------------------------------------------------
  // DRAWING
  //---------------------------------------------------------------------------

  /**
   * Draws the list.
   *
   * @param draw - What from
   * @returns What the card shows in place of its days
   */
  draw(draw: DatesDraw): TemplateResult {
    const language = this._host.language();
    const hass = this._host.hass();
    const { list } = this._work(draw, language, hass);
    this._loading = draw.loading;
    if (list.months.length === 0) {
      const { loading, empty } = draw;
      const says = loading ? draw.says : empty;
      // What the text's size is read from, as from the list where there is one.
      return html`<i class="year-size" hidden></i>${
          says !== undefined
            ? html`<p class="year-dates-says" role="status">${says}</p>`
            : loading
              ? renderCardContent('loading', language, hass)
              : nothing
        }`;
    }
    if (list.current && this._revealsOver(list)) this._open = true;
    const folded = list.earlier > 0 && !this._open;
    const months = folded
      ? list.months.flatMap((each) => {
          const rows = each.rows.filter(({ over }) => !over);
          const often = each.often.filter(({ over }) => !over);
          return rows.length > 0 || often.length > 0 ? [{ ...each, rows, often }] : [];
        })
      : list.months;
    const words = getTranslations(language);
    const says = (text: string) => inLanguageDirection(text, languageMark(language, hass));

    return html`<div
      class="year-list"
      role="group"
      aria-label=${draw.name}
      aria-busy=${draw.loading ? 'true' : 'false'}
      @focusin=${this._focused}
      @focusout=${this._blurred}
    >
      ${
        list.earlier > 0
          ? html`<button
              type="button"
              class="year-earlier"
              aria-expanded=${folded ? 'false' : 'true'}
              @pointerdown=${stopCardGesture}
              @click=${this._toggle}
            >
              ${icon(mdiChevronRight, 'year-earlier-mark')}<span
                >${says(words.yearEarlier.replace('{count}', () => String(list.earlier)))}</span
              >
            </button>`
          : nothing
      }
      ${
        months.length === 0
          ? draw.empty === undefined
            ? nothing
            : html`<p class="year-dates-says">
                ${says(draw.failed ? words.noEventsLoaded : words.noEvents)}
              </p>`
          : repeat(
              months,
              ({ month }) => monthKey(month),
              (month) => this._renderMonth(month, draw, language, hass),
            )
      }
    </div>`;
  }

  private readonly _toggle = (): void => {
    this._open = !this._open;
    this._keeps = false;
    this._letStepsGo();
    this._host.requestUpdate();
  };

  /** Unfolds what repeats in a month into rows of their own, or folds them again. */
  private _toggleOften({ month }: DatesMonth, line: HTMLElement): void {
    const key = monthKey(month);
    this._pin = { line, top: line.getBoundingClientRect().top };
    this._letStepsGo();
    // Whoever reads here isn't taken back to a day as other calendars come in.
    this._reveal = undefined;
    if (!this._unfolded.delete(key)) this._unfolded.add(key);
    this._host.requestUpdate();
  }

  /** The rows, worked out anew only where something they come from is another. */
  private _work(draw: DatesDraw, language: string, hass: Hass | null | undefined): Worked {
    const today = getLocalDateKey(new Date());
    const was = this._worked;
    const same =
      was !== undefined &&
      was.today === today &&
      was.language === language &&
      was.unfolded === [...this._unfolded].join() &&
      was.draw.config === draw.config &&
      was.hass?.locale === hass?.locale &&
      was.hass?.config === hass?.config &&
      monthKey(was.draw.months[0]) === monthKey(draw.months[0]) &&
      was.draw.events.length === draw.events.length &&
      was.draw.events.every((event, at) => event === draw.events[at]);
    if (same) return was;
    this._keeps = was !== undefined && monthKey(was.draw.months[0]) === monthKey(draw.months[0]);
    // While nothing is drawn, or rows have wrapped anew, the place is the one read before.
    if (this._keeps && this._list?.offsetWidth === this._width) this._place = this._read();
    const plan = planYear(draw.months, draw.events, { config: draw.config, language, hass });
    this._worked = {
      draw,
      today,
      language,
      hass,
      unfolded: [...this._unfolded].join(),
      list: listYear(plan, new Date(), {
        config: draw.config,
        hass,
        unfolded: this._unfolded,
      }),
    };
    return this._worked;
  }

  private _keyOf({ month }: DatesMonth, { key }: DatesRow): string {
    return `${monthKey(month)}\u0000${key}`;
  }

  private _renderMonth(
    of: DatesMonth,
    { config, openMonth }: DatesDraw,
    language: string,
    hass: Hass | null | undefined,
  ): TemplateResult {
    const id = `year-dates-${monthKey(of.month)}`;
    const first = Zone.at(of.month.year, of.month.month, 1);
    const now = new Date();
    const isNow = Zone.year(now) === of.month.year && Zone.month(now) === of.month.month;
    const current = isNow ? 'date' : nothing;
    const name = inLanguageDirection(monthHeading(first, language), languageMark(language, hass));
    const word = html`<span class=${isNow ? 'year-dates-word year-dates-now' : 'year-dates-word'}
      >${name}</span
    >`;
    // A day's rows under one another may say one countdown once, as a day's events do anywhere.
    const once = new Set<DatesRow>();
    for (let from = 0, to = 0; from < of.rows.length; from = to) {
      while (to < of.rows.length && of.rows[to].from === of.rows[from].from) to += 1;
      const day = of.rows.slice(from, to);
      const events = day.map(({ event }) => event);
      for (const at of repeatedCountdowns(events, config, language)) once.add(day[at]);
    }
    const rowsOf = (rows: ReadonlyArray<DatesRow>) =>
      rows.length === 0
        ? nothing
        : html`<div class="year-rows" role="list">
            ${repeat(
              rows,
              ({ key }) => key,
              (row) => this._renderRow(of, row, config, language, hass, once.has(row)),
            )}
          </div>`;
    return html`<section
      class="year-dates-month"
      aria-labelledby=${id}
      .calendarCardYearMonth=${monthKey(of.month)}
    >
      <h3 class="year-dates-name" id=${id} aria-current=${openMonth ? nothing : current}>
        ${
          openMonth
            ? html`<button
                class="year-dates-open"
                type="button"
                aria-current=${current}
                @pointerdown=${stopCardGesture}
                @click=${opensMonth(openMonth, first)}
              >
                ${word}
              </button>`
            : word
        }
      </h3>
      ${rowsOf(of.rows.filter(({ often }) => !often))}${
        of.often.length > 0 ? this._renderOften(of, config, language, hass) : nothing
      }${rowsOf(of.rows.filter(({ often }) => often))}
    </section>`;
  }

  /**
   * What repeats in a month, in one line at its end: each with its icon and its dates, or how many
   * they are. A press gives every date a row of its own under it.
   */
  private _renderOften(
    of: DatesMonth,
    config: Config,
    language: string,
    hass: Hass | null | undefined,
  ): TemplateResult {
    const looks = new YearLooks(config, language, hass);
    const { separator } = getTranslations(language);
    const things = new Map<string, DatesRow[]>();
    for (const row of of.often) {
      const { _entityId, _matchedConfig, summary } = row.event;
      const entry = _matchedConfig ? config.entities.indexOf(entryOf(_matchedConfig)) : _entityId;
      const key = `${entry}\u0000${summary}`;
      things.set(key, [...(things.get(key) ?? []), row]);
    }
    const lines = [...things.values()].map((rows) => {
      const [{ event }] = rows;
      const dates = rows.map(({ from }) => from).join(separator);
      const says = rows.length > DATES_NAMED ? `${rows.length}×` : dates;
      return { event, says, look: looks.of(event) };
    });
    // Read as a day in the year's grids is: each owner once, with what is theirs.
    const spoken = lines.map(({ event, says, look }) => ({
      ...look.by,
      title: `${event.summary} ${says}`,
    }));
    return html`<button
      type="button"
      class="year-often"
      .calendarCardYearOften=${monthKey(of.month)}
      aria-label=${sayHeld(spoken, separator)}
      aria-expanded=${this._unfolded.has(monthKey(of.month)) ? 'true' : 'false'}
      @pointerdown=${stopCardGesture}
      @click=${(ev: MouseEvent) => this._toggleOften(of, ev.currentTarget as HTMLElement)}
    >
      ${icon(mdiChevronRight, 'year-often-mark')}<span class="year-often-things"
        >${lines.map(
          ({ event, says, look }) =>
            html`<span class="year-often-thing" .calendarCardSource=${event._entityId}
              >${drawAvatar(look.icon)}<span dir="auto">${event.summary}</span>${' '}<b
                >${says}</b
              ></span
            > `,
        )}</span
      >
    </button>`;
  }

  private _renderRow(
    month: DatesMonth,
    row: DatesRow,
    config: Config,
    language: string,
    hass: Hass | null | undefined,
    counted: boolean,
  ): TemplateResult {
    const { event } = row;
    const presentation = buildEventPresentation(event, config, language, hass);
    const color = presentation.entityAccentColor;
    const tap = Activation.eventTapTarget(event, color, this._host.eventsTappable());
    const names = lineNames(event, presentation);
    // The face stands in the row's circle, and what else its calendar draws ahead of a title there.
    const labels = renderLabelRun(
      { ...presentation.contentParts, avatar: undefined, moreAvatars: undefined },
      event._matchedConfig,
      hass,
      names !== undefined,
    );
    const ink = event._matchedConfig?.color;
    const mark = languageMark(language, hass);
    const when = [
      this._when(row, language),
      counted || row.since ? undefined : unbroken(eventCountdown(event, config, language)),
    ]
      .filter((part) => part)
      .join(' · ');
    const content = html`${this._renderFaces(event, color, config, language, hass)}
      <span class="year-item-lines">
        <span
          class="year-item-title"
          dir=${presentation.titleDir ?? nothing}
          style=${ink && !isAccentTextSentinel(ink) ? `color:${ink}` : nothing}
          >${renderHiddenLabelNames(names)}${labels}${event._privateTitle ? renderRowLock() : nothing}${event.summary}</span
        >
        <span class="year-item-when"
          >${
            row.today
              ? html`<b class="year-item-today"
                  >${inLanguageDirection(todayWord(language), mark)}</b
                > `
              : nothing
          }${inLanguageDirection(when, mark)}</span
        >
      </span>`;
    return html`<div
      class=${`year-item${tap ? ' event-tappable' : ''}${row.over || isOver(event, config) ? ' is-over' : ''}`}
      role="listitem"
      .calendarCardYearRow=${this._keyOf(month, row)}
      .calendarCardSource=${event._entityId}
      style=${styleMap({
        '--calendar-card-event-accent-bar-color': color,
        ...presentation.accentTextProperties,
      })}
      .calendarCardDaySlot=${Activation.COVERED}
    >
      ${
        tap
          ? html`<div
              class="year-item-press event-button event-interactive"
              role="button"
              tabindex="0"
              .calendarCardEventTap=${tap}
            >
              ${content}
            </div>`
          : html`<div class="year-item-press">${content}</div>`
      }${this._renderDay(dayOf(month, row), language)}
    </div>`;
  }

  /** The days of a row in words: its date, its range and length, or since when and until when. */
  private _when({ first, days, since }: DatesRow, language: string): string {
    const day = (at: Date) => rangeLabel({ start: at, days: 1 }, language, at);
    if (days === 1) return day(first);
    if (since) {
      return getTranslations(language)
        .sinceUntil.replace('{start}', () => day(first))
        .replace('{end}', () => day(addDays(first, days - 1)));
    }
    // Read from its own start: the month above names the year, and an end far beyond it its own.
    const range = rangeLabel({ start: first, days }, language, first, true);
    return [range, unbroken(formatLasts(days, language))].filter((part) => part).join(' · ');
  }

  private _renderFaces(
    event: CalendarEventData,
    color: string,
    config: Config,
    language: string,
    hass: Hass | null | undefined,
  ): TemplateResult {
    const faces = yearFaces(event, color, config, language, hass);
    const rest = faces.length - FACES + 1;
    const shown =
      faces.length > FACES
        ? [
            ...faces.slice(0, FACES - 1),
            { shape: { kind: 'initials' as const, letters: `+${rest}` }, name: `+${rest}` },
          ]
        : faces;
    return html`<span class=${shown.length > 1 ? 'year-item-faces several' : 'year-item-faces'}
      >${shown.map((face) => drawAvatar(face))}</span
    >`;
  }

  /** The button that opens a row's day, wherever a day's date is one. */
  private _renderDay(day: Date, language: string): TemplateResult | typeof nothing {
    const buttons = this._host.dayButtons();
    if (!buttons) return nothing;
    const at = day.getTime();
    const title = monthDayTitle(day, language);
    // The tooltip is the button's name: beside a label with the same words it would be read twice.
    const name = buttons.name?.(at) ?? (buttons.label ? `${buttons.label}, ${title}` : title);
    return html`<div
      class="year-item-day"
      role="button"
      tabindex="0"
      title=${name}
      .calendarCardDaySlot=${Activation.daySlot(at)}
      .calendarCardDayAdd=${at}
    >
      ${icon(mdiCalendarTodayOutline, 'year-item-day-mark')}
    </div>`;
  }

  //---------------------------------------------------------------------------
  // AFTER IT IS DRAWN
  //---------------------------------------------------------------------------

  private get _list(): HTMLElement | null {
    return this._host.root()?.querySelector<HTMLElement>('.year-list') ?? null;
  }

  /** Brings the day asked for into view, or keeps the reader's place among rows that changed. */
  updated(): void {
    this._asked = false;
    const list = this._list;
    if (list) this._settle(list);
    this._steps.keep();
    this._nameSteps();
    this.keepFocus();
    if (this._comes) this._comes = this._loading ? 'late' : undefined;
  }

  private _settle(list: HTMLElement): void {
    this._watch(verticalScrollerOf(list) ?? window);
    if (this._area) this._steps.watch(this._area);
    const isBack = this._back || list !== this._seen;
    this._seen = list;
    const reveal = this._reveal;
    const pin = this._pin;
    this._pin = undefined;
    if (pin && list.contains(pin.line)) {
      this._scrollBy(pin.line.getBoundingClientRect().top - pin.top);
    } else if (reveal) {
      // Until every row is in, the day is brought back as others come in, unless somebody scrolls.
      const settled = !this._loading;
      const opens = this._opens;
      const was = this._position;
      const stepped = opens && this._area && this._steps.open(this._area, opens < 0);
      if (!stepped) this._bring(list, reveal, settled);
      else if (settled) {
        this._isRead = opens < 0;
        this._sayRows(stepped);
        this._host.requestUpdate();
      }
      if (settled) this._opens = undefined;
      this._put = this._position;
      if (this._slides && settled && this._area) this._steps.slideFrom(this._area, was);
      this._slides = false;
      if (settled) this._reveal = undefined;
    } else if (isBack && this._area) {
      // Another layout, or a day opened over the year, left the events area where it was read.
      if (this._place) this._restore();
      else this._area.scrollTop = 0;
    } else if (isBack && this._comes === 'late') {
      // On the page the place is one from before.
    } else if (this._keeps || list.offsetWidth !== this._width) this._restore();
    this._keeps = this._back = false;
    this._remember();
    clearTimeout(this._tick);
    if (this._countsHours) {
      this._tick = setTimeout(() => this._host.requestUpdate(), CLOCK_TICK);
    }
  }

  /** Whether a row counts down to a start later today, which it does by the clock. */
  private get _countsHours(): boolean {
    if (!this._worked) return false;
    const { list, draw, language } = this._worked;
    const now = new Date();
    return list.months.some(({ rows }) =>
      rows.some(
        ({ event, today }) =>
          today &&
          event.start.dateTime !== undefined &&
          Zone.parse(event.start.dateTime) > now &&
          eventCountdown(event, draw.config, language) !== null,
      ),
    );
  }

  /** The card is another size: where its rows wrap anew, the reader's stays where it was. */
  resized(): void {
    const width = this._list?.offsetWidth ?? 0;
    if (width === 0) return;
    if (width !== this._width) this._restore();
    this._steps.keep();
    this._remember();
  }

  /**
   * The row for a day: its own, else the next one after it, else the last. What is over is no row for
   * today or a day to come, so it stays folded where nothing follows it.
   */
  private _rowFor(list: DatesList, day: Date): { month: DatesMonth; row: DatesRow } | undefined {
    const ahead = getCalendarDayDiff(new Date(), day);
    const today = list.current && ahead === 0;
    let last: { month: DatesMonth; row: DatesRow } | undefined;
    for (const month of list.months) {
      for (const row of month.rows) {
        if (list.current && ahead >= 0 && row.over) continue;
        last = { month, row };
        const at = Zone.at(month.month.year, month.month.month, row.from);
        if (today || getCalendarDayDiff(day, at) >= 0) return last;
      }
    }
    return last;
  }

  /** Whether what is asked for is over, and folded away with the rest that is. */
  private _revealsOver(list: DatesList): boolean {
    const day = this._reveal;
    if (!day) return false;
    if (!this._byMonth) return this._rowFor(list, day)?.row.over === true;
    const from = orderOf(monthOf(day));
    if (from >= orderOf(monthOf(new Date()))) return false;
    const month = list.months.find((each) => orderOf(monthKey(each.month)) >= from);
    return month !== undefined && [...month.rows, ...month.often].every(({ over }) => over);
  }

  /**
   * Scrolls a day's row to the top: with its month's name where it is the month's first, and the
   * list's own top where it is the first of all. A month asked for is led by its name, whatever is in it.
   */
  private _bring(list: HTMLElement, day: Date, settled: boolean): void {
    const row = this._byMonth ? this._nameAsked(day) : this._rowAsked(day);
    if (!row) return;
    const area = this._area;
    const month = row.closest(MONTH);
    const name = month?.querySelector<HTMLElement>('.year-dates-name');
    const first = row === name || row === row.parentElement?.firstElementChild;
    const isTop = row === name ? month === list.querySelector(MONTH) : row === this._rows(list)[0];
    if (isTop) {
      if (area) area.scrollTop = 0;
      // A page is left where it is for a list that begins with what was asked for.
      return;
    }
    if (!area) {
      if (!this._movesPage || this._comes === 'late') return;
      const { top, bottom } = row.getBoundingClientRect();
      // Nor for a row that is in sight already.
      if (!settled || (top >= PAGE_TOP && bottom <= window.innerHeight)) return;
    }
    const top = (first && name ? name : row).getBoundingClientRect().top;
    const clear = first ? 0 : ownSize(name).height;
    this._scrollBy(top - this._portTop() - clear);
  }

  /**
   * Goes on or back in the list where it is higher than the card's own events area, to the first row not
   * wholly in view.
   *
   * @param by - -1 for back, 1 for on
   * @param glides - Whether the list is scrolled there, rather than being there at once
   * @returns Whether there was more of it that way
   */
  step(by: -1 | 1, glides = true): boolean {
    const stepped = this._steps.step(this._area, by, glides);
    if (!stepped) return false;
    this._reveal = undefined;
    this._isRead = true;
    this._sayRows(stepped);
    this._host.requestUpdate();
    return true;
  }

  /**
   * Has the year asked for last open where the one it was turned from ends: at its top, or on the way
   * back at its end.
   *
   * @param by - -1 for back, 1 for on
   */
  turned(by: -1 | 1): void {
    this._steps.leave();
    this._opens = by;
  }

  /** Whether there is more of the list that way in the card's own events area. */
  leadsOn(by: -1 | 1): boolean {
    return this._steps.leadsOn(this._area, by);
  }

  /** What ‹ and › were last named by: whether there was more of the list each way. */
  private _named = '';

  /** Has ‹ and › named anew as an end of the list is reached or left, and at no other scroll. */
  private _nameSteps(): void {
    const named = `${this.leadsOn(-1)} ${this.leadsOn(1)}`;
    if (named === this._named) return;
    this._named = named;
    this._host.requestUpdate();
  }

  /** Rows are about to open or close under the reader: neither where a step stood nor what it brought holds. */
  private _letStepsGo(): void {
    this._steps.letGo();
    this._said = undefined;
  }

  /** Somebody scrolled on from there: ‹ and › may lead elsewhere now. */
  private _leftSteps(): void {
    this._said = undefined;
    this._host.onceIn(() => this._host.requestUpdate());
  }

  /** Whether all of the year asked for is drawn. */
  get isSure(): boolean {
    return !this._asked && !this._loading;
  }

  /** The days `step` brought into view. */
  get said(): PageRange | undefined {
    return this._said;
  }

  private _sayRows({ first, last }: Stepped): void {
    const drawn = this._dayRows();
    const rows = this._stops().slice(first, last + 1);
    const seen = rows.flatMap((row) => drawn.find(({ key }) => key === keyOf(row)) ?? []);
    const [start, end] = [seen[0], seen[seen.length - 1]];
    this._said = start &&
      end && {
        start: start.first,
        days: getCalendarDayDiff(start.first, end.first) + 1,
      };
  }

  /** What the list is stepped through by: its rows, and the line of what repeats in a month. */
  private _stops(): HTMLElement[] {
    return [...(this._list?.querySelectorAll<HTMLElement>(`${ROW}, ${OFTEN}`) ?? [])];
  }

  /** The rows as they are laid out under the name that stays over them, each month's first with its own. */
  private _measureSteps(area: HTMLElement): StepDays {
    const span = spansIn(area);
    const name = this.pinned;
    const days = this._stops().map((row, at, rows) => {
      const month = row.closest('.year-dates-month')!;
      const isFirst = !month.contains(rows[at - 1] ?? null);
      const { from, to } = span(row);
      return {
        key: keyOf(row) || String((row as RowElement).calendarCardYearOften),
        from: isFirst ? span(month).from + name : from,
        to,
      };
    });
    // A month may be longer than what is in view, and is where a scroll comes to rest.
    const months = [...area.querySelectorAll('.year-dates-month')];
    const rests = months.map((month) => span(month).from + name);
    return { days, top: name, rests, areLines: true };
  }

  private _rows(list: HTMLElement | null = this._list): HTMLElement[] {
    return list ? [...list.querySelectorAll<HTMLElement>(ROW)] : [];
  }

  private _byKey(list: HTMLElement | null = this._list): Map<string, HTMLElement> {
    return new Map(this._rows(list).map((row) => [keyOf(row), row]));
  }

  /** The card's own events area, where that is what scrolls the list. */
  private get _area(): HTMLElement | null {
    const area = this._list?.closest<HTMLElement>('.content-container') ?? null;
    return area === this._scroller ? area : null;
  }

  /** Where on the screen what scrolls the list begins to show it, under the page's own bar. */
  private _portTop(): number {
    const top = this._scroller instanceof Element ? this._scroller.getBoundingClientRect().top : 0;
    return this._area ? top : Math.max(top, PAGE_TOP);
  }

  private get _position(): number {
    return this._scroller instanceof Element ? this._scroller.scrollTop : window.scrollY;
  }

  private _scrollBy(by: number): void {
    if (Math.abs(by) < 1) return;
    const scroller = this._scroller;
    if (scroller instanceof Element) scroller.scrollTop += by;
    else window.scrollBy({ top: by, behavior: 'instant' });
    if (!this._isRead) this._put = this._position;
  }

  /**
   * The row being read: the one with focus where it is in view, else the first wholly in view. Where all
   * the list has is what repeats, the month being read.
   */
  private _read(): Place | undefined {
    const list = this._list;
    const rows = this._rows(list);
    const line = this._portTop() + this.pinned;
    // At its top the list stays there, whatever comes in above its first row.
    if (!list || list.getBoundingClientRect().top >= this._portTop()) return undefined;
    if (rows.length === 0) return this._readMonth(list);
    const topOf = (at: number) => rows[at].getBoundingClientRect().top;
    let at = rows.length - 1;
    for (let from = 0, to = at; from <= to;) {
      const middle = (from + to) >> 1;
      if (topOf(middle) >= line) {
        at = middle;
        to = middle - 1;
      } else from = middle + 1;
    }
    const held = deepActiveElement()?.closest(ROW);
    const focused = held ? rows.indexOf(held as HTMLElement) : -1;
    if (focused > at && topOf(focused) < window.innerHeight) at = focused;
    const port = this._portTop();
    return {
      rows: rows.map(keyOf),
      at,
      top: topOf(at) - port,
      scroller: this._scroller,
      port,
    };
  }

  /** The first month that begins in view, else the last one that began before. */
  private _readMonth(list: HTMLElement): Place | undefined {
    const port = this._portTop();
    // Of the month and not of its name, which stays at the top while the rest passes under it.
    const those = [...list.querySelectorAll<MonthElement>(MONTH)].map((each) => ({
      month: each.calendarCardYearMonth!,
      top: each.getBoundingClientRect().top - port,
    }));
    const read = those.find(({ top }) => top >= -1) ?? those[those.length - 1];
    return read && { rows: [], at: 0, ...read, scroller: this._scroller, port };
  }

  private _remember(): void {
    this._place = this._read();
    this._width = this._list?.offsetWidth ?? 0;
  }

  /** Puts the row, or the month, that was being read back where it stood, or the nearest one that is left. */
  private _restore(): void {
    const place = this._place;
    if (!place) return;
    const row =
      place.month === undefined ? nearest(place, this._byKey()) : this._monthNear(place.month);
    // A list that grew past the card's height scrolls in it from here on, and no more on the page.
    const port = place.scroller === this._scroller ? this._portTop() : place.port;
    if (row) this._scrollBy(row.getBoundingClientRect().top - port - place.top);
  }

  /** The dates a month's line stands for, as rows. */
  private _oftenIn(month: string): string[] {
    const of = this._worked?.list.months.find((each) => monthKey(each.month) === month);
    return of ? of.often.map((row) => this._keyOf(of, row)) : [];
  }

  /** The line of a month as drawn. */
  private _lineOf(month: string | undefined): HTMLElement | undefined {
    const lines = this._list?.querySelectorAll<OftenElement>(OFTEN) ?? [];
    return [...lines].find((each) => each.calendarCardYearOften === month);
  }

  /** Holds on to a row's control, to a month's line, or to the fold's, while focus is on it. */
  private readonly _focused = ({ target }: Event): void => {
    this._endBlur();
    const at = target as Element;
    const control = at.closest<HTMLElement>(CONTROLS.join());
    const row = control?.closest<HTMLElement>(ROW);
    const rows = this._rows();
    const month = at.closest<OftenElement>(OFTEN)?.calendarCardYearOften;
    if (month !== undefined) {
      const line = this._lineOf(month)!;
      const before = rows.filter(
        (each) => each.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      this._held = {
        rows: rows.map(keyOf),
        at: Math.max(0, before.length - 1),
        control: OFTEN,
        often: { month, keys: this._oftenIn(month) },
      };
    } else if (at.closest(NAME)) {
      const name = at.closest<MonthElement>(MONTH)!.calendarCardYearMonth;
      this._held = { rows: [], at: 0, control: NAME, name };
    } else if (control && row) {
      const own = CONTROLS[+control.matches(DAY)];
      this._held = { rows: rows.map(keyOf), at: rows.indexOf(row), control: own };
    } else this._held = at.closest(FOLD) ? { rows: [], at: -1, control: FOLD } : undefined;
  };

  /** Lets go of it once focus is somewhere else, but in a dialog, which gives it back. */
  private readonly _blurred = (): void => {
    this._endBlur();
    this._blur = setTimeout(() => {
      this._blur = undefined;
      if (!deepActiveElement()?.closest(HOLDS)) this._held = undefined;
    }, DIALOG_OPENS);
  };

  private _endBlur(): void {
    clearTimeout(this._blur);
    this._blur = undefined;
  }

  /**
   * Has focus go on where its row went: to the same control of the nearest one left, else of the
   * first, to what unfolds it, or to the card's heading where the list itself is gone. A month's line
   * and the rows it stands for take it from each other. A month's name gives it to the next month's,
   * else to the last one's. Never away from anything else that has taken it since, nor once somebody has
   * let go of it.
   */
  keepFocus(): void {
    const held = this._held;
    if (!held || this._loading) return;
    const now = deepActiveElement();
    const isLost = !now || now === document.body;
    const list = this._list;
    const rows = this._byKey(list);
    const fold = list?.querySelector<HTMLElement>(FOLD);
    const { often, name } = held;
    const own = held.rows[held.at];
    const month = name === undefined ? undefined : this._monthNear(name);
    const stays = name
      ? month?.calendarCardYearMonth === name
      : often
        ? !!this._lineOf(often.month)
        : held.at < 0
          ? !!fold
          : rows.has(own);
    if (stays || !isLost) {
      if (isLost ? !this._blur : !now.closest(HOLDS)) this._held = undefined;
      else if (stays && often) {
        this._held = { ...held, often: { ...often, keys: this._oftenIn(often.month) } };
      } else if (stays && !name && held.at >= 0) {
        const keys = [...rows.keys()];
        this._held = { ...held, rows: keys, at: keys.indexOf(own) };
      }
      return;
    }
    const next = month?.querySelector<HTMLElement>(NAME);
    if (next) {
      this._held = undefined;
      focusOn(next);
      this._inSight(next);
      return;
    }
    const [first] = rows.values();
    let to: HTMLElement | undefined;
    if (often) {
      const date = often.keys.find((key) => rows.has(key));
      to = date === undefined ? nearest(held, rows) : rows.get(date);
    } else if (held.at >= 0) {
      // A date that repeats by now stands in its month's line.
      const month = this._worked?.list.months.find((of) =>
        of.often.some((each) => this._keyOf(of, each) === own),
      );
      to = (month && this._lineOf(monthKey(month.month))) ?? nearest(held, rows);
    }
    const isFolded = !often && this._dayRows().some(({ key, row }) => row.over && key === own);
    const row = isFolded ? undefined : (to ?? first);
    this._held = undefined;
    focusOn(
      (row?.matches(OFTEN) ? row : undefined) ??
        row?.querySelector<HTMLElement>(held.control) ??
        row?.querySelector<HTMLElement>(CONTROLS.join()) ??
        fold ??
        this._heading,
    );
  }

  /** Scrolls a name that took focus into what shows the list, unless it is there. */
  private _inSight(name: HTMLElement): void {
    const area = this._area;
    if (!area) return;
    const { top, bottom } = name.getBoundingClientRect();
    const port = area.getBoundingClientRect();
    if (top < port.top - 1 || bottom > port.bottom) this._scrollBy(top - this._portTop());
  }

  /** What takes focus where the list has nothing that could: the card's heading, else what it says. */
  private get _heading(): HTMLElement | null {
    const root = this._host.root();
    return (
      root?.querySelector<HTMLElement>('.toolbar-month-button') ??
      root?.querySelector<HTMLElement>('.year-dates-says') ??
      null
    );
  }

  private _watch(scroller: Element | Window | undefined): void {
    if (scroller === this._scroller) return;
    this._scroller?.removeEventListener('scroll', this._scrolled);
    cancelAnimationFrame(this._frame);
    this._frame = 0;
    this._scroller = scroller;
    scroller?.addEventListener('scroll', this._scrolled, { passive: true });
  }

  private readonly _scrolled = (): void => {
    this._frame ||= requestAnimationFrame(() => {
      this._frame = 0;
      // Rows that wrap anew move what is in view: the place is the one read before (`resized`).
      if (this._list?.offsetWidth !== this._width) return;
      if (!this._steps.slides && Math.abs(this._position - this._put) >= 1) {
        this._reveal = undefined;
        this._isRead = true;
      }
      this._host.atRest(() => {
        this._nameSteps();
        this._remember();
      });
    });
  };
}
