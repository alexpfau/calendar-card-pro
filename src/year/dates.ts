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

import { type DatesList, type DatesMonth, type DatesRow, listYear } from './dates-rows';
import { yearFaces } from './faces';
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
import { getTranslations } from '../translations/localize';
import { addDays, getCalendarDayDiff, getLocalDateKey, startOfDay } from '../utils/dates';
import { isAccentTextSentinel } from '../utils/entity-colors';
import { deepActiveElement } from '../utils/focus';
import { formatLasts } from '../utils/format';
import { verticalScrollerOf } from '../utils/page-scroll';
import { monthHeading, rangeLabel, todayWord } from '../utils/paging';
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
  /** What the year says in place of its rows, where it holds nothing. */
  readonly says?: unknown;
}

/** The rows as worked out, and what from. */
interface Worked {
  readonly draw: DatesDraw;
  readonly today: string;
  readonly language: string;
  readonly hass: Hass | null | undefined;
  readonly list: DatesList;
}

/** The row a reader is at, among those drawn, and how far below the top of what scrolls it. */
interface Place {
  readonly rows: ReadonlyArray<string>;
  readonly at: number;
  readonly top: number;
  /** What scrolled it, and where on the screen that began. */
  readonly scroller: Element | Window | undefined;
  readonly port: number;
}

/** What Home Assistant's own bar covers of the page's top, with room to spare. */
const PAGE_TOP = 64;

/** How many faces one row holds. */
const FACES = 2;

/** How often a countdown in hours or minutes is read again. */
const CLOCK_TICK = 60_000;

const ROW = '.year-item';

const icon = (path: string, name: string): TemplateResult =>
  html`<svg class=${name} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d=${path}></path>
  </svg>`;

const monthKey = ({ year, month }: YearMonth): string => `${year}-${month + 1}`;

/** Words that stay on one line: a length or a countdown under a long range. */
const unbroken = (words: string | null): string | undefined => words?.replace(/ /g, '\u00a0');

/** The day a row opens: today where it is on, else its first in the month. */
const dayOf = ({ month: { year, month } }: DatesMonth, { today, from }: DatesRow): Date =>
  today ? startOfDay(new Date()) : Zone.at(year, month, from);

/** One card's year as a list. */
export class YearDates {
  constructor(private readonly _host: DatesHost) {}

  private _worked: Worked | undefined;
  /** Whether what is over is unfolded. */
  private _open = false;
  /** The day still to be brought into view. */
  private _reveal: Date | undefined;
  private _place: Place | undefined;
  /** Whether a calendar has still to answer. */
  private _loading = false;
  /** Where the list was last scrolled to from here, which is no reading. */
  private _put = 0;
  /** The list's width when its place was read. */
  private _width = 0;
  /** Whether the next draw keeps the place. */
  private _keeps = false;
  /** Whether something else was drawn since. */
  private _back = false;
  private _scroller: Element | Window | undefined;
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
   */
  show(day: Date): void {
    this._reveal = day;
  }

  /**
   * The day being read, for the year's other forms to go on from.
   *
   * @returns The day of the first row in view, or undefined where nobody has scrolled the list
   */
  dayInView(): Date | undefined {
    // As last read, since a card that takes another form is another width already.
    const place = this._place;
    const key = place?.rows[place.at];
    for (const month of this._worked?.list.months ?? []) {
      const row = month.rows.find((each) => this._keyOf(month, each) === key);
      if (row) return dayOf(month, row);
    }
    return undefined;
  }

  /** What a month's name takes of the events area's top while the area scrolls, in pixels. */
  get pinned(): number {
    const name = this._list?.querySelector<HTMLElement>('.year-dates-name');
    return this._area ? (name?.offsetHeight ?? 0) : 0;
  }

  /** Folds what is over again, as another year is shown. */
  fold(): void {
    this._open = false;
  }

  /** Lets go, as the card shows something else; the place is kept for the way back. */
  leave(): void {
    clearTimeout(this._tick);
    this._watch(undefined);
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
      return draw.says === undefined
        ? renderCardContent('loading', language, hass)
        : html`<p class="year-dates-says" role="status">${draw.says}</p>`;
    }
    const reveal = this._reveal && this._rowFor(list, this._reveal);
    if (list.current && reveal?.row.over) this._open = true;
    const folded = list.earlier > 0 && !this._open;
    const months = folded
      ? list.months.flatMap((each) => {
          const rows = each.rows.filter(({ over }) => !over);
          return rows.length > 0 ? [{ ...each, rows }] : [];
        })
      : list.months;
    const words = getTranslations(language);
    const says = (text: string) => inLanguageDirection(text, languageMark(language, hass));

    return html`<div
      class="year-list"
      role="group"
      aria-label=${draw.name}
      aria-busy=${draw.loading ? 'true' : 'false'}
    >
      ${
        list.earlier > 0
          ? html`<button
              type="button"
              class="year-earlier"
              aria-expanded=${folded ? 'false' : 'true'}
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
          ? html`<p class="year-dates-says">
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
    this._host.requestUpdate();
  };

  /** The rows, worked out anew only where something they come from is another. */
  private _work(draw: DatesDraw, language: string, hass: Hass | null | undefined): Worked {
    const today = getLocalDateKey(new Date());
    const was = this._worked;
    const same =
      was !== undefined &&
      was.today === today &&
      was.language === language &&
      was.draw.config === draw.config &&
      was.hass?.locale === hass?.locale &&
      was.hass?.config === hass?.config &&
      monthKey(was.draw.months[0]) === monthKey(draw.months[0]) &&
      was.draw.events.length === draw.events.length &&
      was.draw.events.every((event, at) => event === draw.events[at]);
    if (same) return was;
    this._keeps = was !== undefined && monthKey(was.draw.months[0]) === monthKey(draw.months[0]);
    if (this._keeps) this._place = this._read();
    const plan = planYear(draw.months, draw.events, { config: draw.config, language, hass });
    this._worked = { draw, today, language, hass, list: listYear(plan, new Date()) };
    return this._worked;
  }

  private _keyOf({ month }: DatesMonth, { key }: DatesRow): string {
    return `${monthKey(month)}\u0000${key}`;
  }

  private _renderMonth(
    of: DatesMonth,
    { config }: DatesDraw,
    language: string,
    hass: Hass | null | undefined,
  ): TemplateResult {
    const id = `year-dates-${monthKey(of.month)}`;
    const name = monthHeading(Zone.at(of.month.year, of.month.month, 1), language);
    // A day's rows under one another may say one countdown once, as a day's events do anywhere.
    const once = new Set<DatesRow>();
    for (let from = 0, to = 0; from < of.rows.length; from = to) {
      while (to < of.rows.length && of.rows[to].from === of.rows[from].from) to += 1;
      const day = of.rows.slice(from, to);
      const events = day.map(({ event }) => event);
      for (const at of repeatedCountdowns(events, config, language)) once.add(day[at]);
    }
    return html`<section class="year-dates-month" aria-labelledby=${id}>
      <h3 class="year-dates-name" id=${id}>
        ${inLanguageDirection(name, languageMark(language, hass))}
      </h3>
      <div class="year-items" role="list">
        ${repeat(
          of.rows,
          ({ key }) => key,
          (row) => this._renderRow(of, row, config, language, hass, once.has(row)),
        )}
      </div>
    </section>`;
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
      class=${`year-item${tap ? ' event-tappable' : ''}${row.over ? ' over' : ''}`}
      role="listitem"
      data-row=${this._keyOf(month, row)}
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
    const name = buttons.name?.(at) ?? (buttons.label ? `${buttons.label}, ${title}` : title);
    return html`<div
      class="year-item-day"
      role="button"
      tabindex="0"
      aria-label=${name}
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
    const list = this._list;
    if (!list) return;
    this._watch(verticalScrollerOf(list) ?? window);
    const reveal = this._reveal;
    if (reveal) {
      // Until every row is in, the day is brought back as others come in, unless somebody scrolls.
      const settled = !this._loading;
      this._bring(list, reveal, settled);
      this._put = this._position;
      if (settled) this._reveal = undefined;
    } else if (this._back) {
      // The other layout left the events area where it was read; a page stays where it is.
      if (this._area && !this._place) this._area.scrollTop = 0;
      else if (this._area) this._restore();
    } else if (this._keeps) this._restore();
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

  /**
   * Scrolls a day's row to the top: with its month's name where it is the month's first, and the
   * list's own top where it is the first of all.
   */
  private _bring(list: HTMLElement, day: Date, settled: boolean): void {
    const found = this._worked && this._rowFor(this._worked.list, day);
    if (!found) return;
    const key = this._keyOf(found.month, found.row);
    const row = this._rows(list).find((each) => each.dataset.row === key);
    if (!row) return;
    const area = this._area;
    const name = row.closest('.year-dates-month')?.querySelector<HTMLElement>('.year-dates-name');
    const first = row === row.parentElement?.firstElementChild;
    if (row === this._rows(list)[0]) {
      if (area) area.scrollTop = 0;
      // A page is left where it is for a list that begins with what was asked for.
      return;
    }
    if (!area) {
      const { top, bottom } = row.getBoundingClientRect();
      // Nor for a row that is in sight already.
      if (!settled || (top >= PAGE_TOP && bottom <= window.innerHeight)) return;
    }
    const top = (first && name ? name : row).getBoundingClientRect().top;
    const clear = first || !name ? 0 : name.offsetHeight;
    this._scrollBy(top - this._portTop() - clear);
  }

  private _rows(list: HTMLElement | null = this._list): HTMLElement[] {
    return list ? [...list.querySelectorAll<HTMLElement>(ROW)] : [];
  }

  /** The card's own events area, where that is what scrolls the list. */
  private get _area(): Element | null {
    const area = this._list?.closest('.content-container') ?? null;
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
  }

  /** The row being read: the one with focus where it is in view, else the first wholly in view. */
  private _read(): Place | undefined {
    const list = this._list;
    const rows = this._rows(list);
    const line = this._portTop() + this.pinned;
    // At its top the list stays there, whatever comes in above its first row.
    if (!list || rows.length === 0 || list.getBoundingClientRect().top >= this._portTop())
      return undefined;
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
      rows: rows.map((row) => row.dataset.row ?? ''),
      at,
      top: topOf(at) - port,
      scroller: this._scroller,
      port,
    };
  }

  private _remember(): void {
    this._place = this._read();
    this._width = this._list?.offsetWidth ?? 0;
  }

  /** Puts the row that was being read back where it stood, or the nearest one that is left. */
  private _restore(): void {
    const place = this._place;
    if (!place) return;
    const rows = new Map(this._rows().map((row) => [row.dataset.row, row]));
    const left =
      place.rows.slice(place.at).find((key) => rows.has(key)) ??
      place.rows
        .slice(0, place.at)
        .reverse()
        .find((key) => rows.has(key));
    const row = left === undefined ? undefined : rows.get(left);
    // A list that grew past the card's height scrolls in it from here on, and no more on the page.
    const port = place.scroller === this._scroller ? this._portTop() : place.port;
    if (row) this._scrollBy(row.getBoundingClientRect().top - port - place.top);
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
      if (Math.abs(this._position - this._put) >= 1) this._reveal = undefined;
      this._remember();
    });
  };
}
