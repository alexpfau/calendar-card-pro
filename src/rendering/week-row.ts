/**
 * The week over a single day (backlog item 1040): seven dates above an opened day and above Grid's own
 * one day, each with a capsule of what it holds, as a small month draws it. A press shows that day in
 * the open one's place. The row stands outside the days, so it stays while they turn under it.
 */

import { type TemplateResult, html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { renderDayMarks } from './day-marks';
import * as DayTile from './day-tile';
import * as Leaves from './leaves';
import { type DayWeekdays, type EmptyDays, cellWords, renderWeekdays } from './month';
import type { PageLoad } from './month-controller';
import { LEAST_ROOM } from './opened-day';
import { todoLeaves } from './todo-seam';
import * as Types from '../config/types';
import { monthRowsStart, scaleFontSize } from '../config/view';
import * as Localize from '../translations/localize';
import { computedPx } from '../utils/content-box';
import * as Dates from '../utils/dates';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as MonthDay from '../utils/month-day';
import * as Paging from '../utils/paging';
import { watchSizes } from '../utils/rests';
import * as TextDirection from '../utils/text-direction';
import * as Zone from '../utils/zone';

/** How tall the row is taken to be before it was drawn, in pixels. */
const HEIGHT_UNMEASURED = 60;

/** How large a weekday is beside its number, of the size it has over a month. */
const WEEKDAY_SCALE = 0.8125;

/** What the row asks of the card. */
export interface WeekRowHost {
  cardFirstWeekday(): number;
  cardRightToLeft(): boolean;
  effectiveLanguage(): string;
  emptyDays(): EmptyDays;
  /** The calendars that did not answer the card's own load. */
  failedCalendars(): ReadonlyArray<string>;
  hass(): Types.Hass | undefined;
  /** Whether the card has a height its content doesn't decide, whatever caps it besides. */
  heightGiven(): boolean;
  isConnected(): boolean;
  /** Whether the day under it is drawn in lanes. */
  lanesDrawn(): boolean;
  /** The days the card's events were loaded for, or null before any. */
  loadedDays(): Paging.PageRange | null;
  /** Month's configuration, whose rules say what a day's capsule holds. */
  marksConfig(): Types.Config;
  /** Whether a day can be shown here. */
  offers(day: Date): boolean;
  pageLoad(day: Date, days?: number, alone?: boolean): PageLoad;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
  /** Shows a day in the place of the one shown. */
  showDay(day: Date): void;
  shownEvents(): Types.CalendarEventData[];
  /** Of any events, those the card draws. */
  shownOf(events: Types.CalendarEventData[]): Types.CalendarEventData[];
  todosOn(start: Date, days: number): unknown[] | undefined;
}

/** One card's week. */
export class WeekRowController {
  constructor(private readonly _host: WeekRowHost) {}

  /** Whether the card is too low for the row, which gives way before any hour does. */
  private _low = false;

  /** The row's height with the space under it, as last drawn, and how wide the days were then. */
  private _px = HEIGHT_UNMEASURED;
  private _at = 0;

  /** The day whose button is the row's tab stop while focus is in it, where that is not the open one. */
  private _stop: string | null = null;

  /**
   * The events of a week the card's own load doesn't hold all of, and the calendars that did not answer
   * for it, with any of which a day that holds none is not known to be empty.
   */
  private _week: {
    readonly key: string;
    readonly from: unknown;
    events: Types.CalendarEventData[] | null;
    failed: ReadonlyArray<string>;
  } | null = null;

  /** The days the row stands over, whose every change of size is heard. */
  private _heard: { readonly area: HTMLElement; readonly observer: ResizeObserver } | null = null;

  /** The first day of a day's week. */
  weekOf(day: Date): Date {
    return monthRowsStart(day, this._host.cardFirstWeekday());
  }

  /** Whether two days are of one week. */
  sameWeek(one: Date, other: Date): boolean {
    return this.weekOf(one).getTime() === this.weekOf(other).getTime();
  }

  /** Whether a day can be shown here. */
  offers(day: Date): boolean {
    return this._host.offers(day);
  }

  /** Whether the card holds the events of every day of a week by itself. */
  private _covers(start: Date): boolean {
    const loaded = this._host.loadedDays();
    return (
      loaded !== null &&
      Paging.rangeContains(loaded, start) &&
      Paging.rangeContains(loaded, Dates.addDays(start, 6))
    );
  }

  private _keyOf(start: Date): string {
    return `${FormatUtils.getLocalDateKey(start)} ${Zone.currentRevision()}`;
  }

  /**
   * The row.
   *
   * @param day - The day asked for, whose week it is
   * @param inert - Whether nothing on it answers, as while the card is edited
   * @param weekdays - The weekday band of the Month this day opened from, if any
   * @returns It, or nothing where the card is too low for it
   */
  render(day: Date, inert: boolean, weekdays?: DayWeekdays): TemplateResult | typeof nothing {
    if (this._low) return nothing;
    const host = this._host;
    const language = host.effectiveLanguage();
    const hass = host.hass();
    const config = weekdays?.config ?? host.marksConfig();
    const start = this.weekOf(day);
    const week = this._week?.key === this._keyOf(start) ? this._week : null;
    const listed = (events: Types.CalendarEventData[]) =>
      MonthDay.monthDayLists(events, config, start, 7, language, hass);
    const days = MonthDay.monthRows(start, 1)[0];
    // What the card has loaded itself says each day it holds, and the week's own load the others: and
    // on every day what a calendar that did not answer the card has answered for the week.
    const held = host.loadedDays();
    const holds = days.map((date) => held !== null && Paging.rangeContains(held, date));
    const answers = week?.events ? host.shownOf(week.events) : null;
    const failed = host.failedCalendars();
    const better = answers ? failed.filter((id) => !week!.failed.includes(id)) : [];
    const instead = (event: Types.CalendarEventData) => better.includes(event._entityId ?? '');
    const shown = host.shownEvents();
    const own = listed(
      answers && better.length > 0
        ? [...shown.filter((event) => !instead(event)), ...answers.filter(instead)]
        : shown,
    );
    const others = answers && holds.includes(false) ? listed(answers) : undefined;
    const lists = own.map((list, at) => (holds[at] ? list : (others?.[at] ?? [])));
    const known = (at: number): EmptyDays =>
      holds[at]
        ? failed.length > 0 && better.length === failed.length
          ? 'known'
          : host.emptyDays()
        : others && week?.failed.length === 0
          ? 'known'
          : 'unknown';
    const todos = host.todosOn(start, 7);
    const names = Localize.getTranslations(language).daysOfWeek;
    const mark = TextDirection.languageMark(language, hass);
    const open = Paging.pageKey(day);
    const stop = days.some((date) => Paging.pageKey(date) === this._stop) ? this._stop : open;
    const overLanes = host.lanesDrawn();
    const classes = classMap({
      'week-row': true,
      'over-lanes': overLanes,
      'with-week-band': !!weekdays,
      'with-week-numbers': weekdays?.gutter === true,
    });

    const row = html`<div
      class=${weekdays ? classes : overLanes ? 'week-row over-lanes' : 'week-row'}
      role="group"
      aria-label=${Paging.rangeLabel({ start, days: 7 }, language, new Date())}
      style=${styleMap({
        '--calendar-card-font-size-weekday': scaleFontSize(config.weekday_font_size, WEEKDAY_SCALE),
        '--calendar-card-font-size-day': config.day_font_size,
      })}
      ?inert=${inert}
      @keydown=${(ev: KeyboardEvent) => this._onKey(ev, start)}
      @focusout=${this._onFocusOut}
    >
      ${repeat(days, Paging.pageKey, (date, at) => {
        const key = Paging.pageKey(date);
        const { isToday, isPast } = Leaves.classifyDay(date.getTime());
        const weekend = FormatUtils.isWeekendDate(date, hass);
        const tile = isToday && Leaves.isTileIndicator(config);
        const colors = Leaves.ownDateColors(config, weekend, isToday, tile);
        const { weight, opacity } = Leaves.dateEmphasis(config, isToday, isPast);
        const todo = todoLeaves(todos?.[at])?.narrow(todos?.[at], lists[at]);
        const picked = key === open;
        const offered = host.offers(date);
        return html`<button
          type="button"
          class=${classMap({ 'week-day': true, today: isToday, weekend, 'past-day': isPast })}
          data-day=${key}
          tabindex=${key === stop ? '0' : '-1'}
          aria-label=${cellWords(date, lists[at], known(at), todo, config, language, hass).brief}
          aria-pressed=${String(picked)}
          aria-current=${isToday ? 'date' : nothing}
          aria-disabled=${offered ? nothing : 'true'}
          @click=${() => {
            if (offered && !picked) host.showDay(date);
          }}
        >
          ${
            weekdays
              ? nothing
              : html`<span class="weekday" style=${Leaves.datePartStyle({ color: colors.weekday })}
                  >${TextDirection.inLanguageDirection(names[Zone.day(date)], mark)}</span
                >`
          }<span
            class=${tile ? 'day today-tile' : 'day'}
            style=${Leaves.datePartStyle({
              color: colors.day,
              'font-weight': weight,
              '--calendar-card-date-fade': opacity,
            })}
            ><span class="day-n">${Zone.date(date)}</span
            >${DayTile.dayTile(date, Zone.date(date))}</span
          >${renderDayMarks(lists[at], config, todo?.marks, hass)}
        </button>`;
      })}${
        weekdays && overLanes
          ? html`<div
              class="week-tray"
              aria-hidden="true"
              style=${styleMap({
                'font-size': config.weekday_font_size,
                '--calendar-card-week-band-gap': weekdays.narrow ? '4px' : '7px',
              })}
            ></div>`
          : nothing
      }
    </div>`;
    if (!weekdays) return row;
    const band = renderWeekdays(days, config, language, hass, weekdays.gutter, weekdays.names, {
      narrow: weekdays.narrow,
      overLanes,
    });
    return html`${band}${row}`;
  }

  /** Arrows, Home and End go from day to day; Tab leaves the row. */
  private _onKey(ev: KeyboardEvent, start: Date): void {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') return;
    const row = ev.currentTarget as HTMLElement;
    const from = (ev.target as Element).closest<HTMLElement>('.week-day')?.dataset.day;
    if (!from) return;
    const to = MonthDay.monthGridDay(
      Paging.pageStart(from),
      ev.key,
      this._host.cardFirstWeekday(),
      this._host.cardRightToLeft(),
    );
    if (!to) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!Paging.rangeContains({ start, days: 7 }, to)) return;
    this._stop = Paging.pageKey(to);
    row.querySelector<HTMLElement>(`[data-day="${this._stop}"]`)?.focus();
    this._host.requestUpdate();
  }

  private readonly _onFocusOut = (ev: FocusEvent): void => {
    if (this._stop === null) return;
    const row = ev.currentTarget as HTMLElement;
    if (row.contains(ev.relatedTarget as Node | null)) return;
    this._stop = null;
    this._host.requestUpdate();
  };

  /**
   * After every update: gives the row up where the card is too low for it and a day under it, and
   * asks for what its days hold where the card has not loaded them.
   *
   * @param day - The day whose week is due, or null where the card shows none
   */
  updated(day: Date | null): void {
    const area = this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
    this._hear(day && area);
    if (day === null) {
      this._low = false;
      return;
    }
    this._fit();
    if (!this._low) this._load(this.weekOf(day));
  }

  /** Hears the size of the days change on its own, as a panel's or a height the page's styles set does. */
  private _hear(area: HTMLElement | null): void {
    if (this._heard?.area === area || (!area && !this._heard)) return;
    this._heard?.observer.disconnect();
    this._heard = null;
    if (!area || typeof ResizeObserver === 'undefined') return;
    const observer = watchSizes(() => {
      if (this._host.isConnected()) this._fit();
    });
    observer.observe(area);
    this._heard = { area, observer };
  }

  /**
   * Whether the card, held to a height, has room for the row and the least a day needs.
   *
   * Told from what the row and the days have together, and what the card may still grow under its cap,
   * so giving the row up never leaves it room to come back. A card nothing holds has room for both.
   */
  private _fit(): void {
    const root = this._host.renderRoot();
    const row = root?.querySelector<HTMLElement>('.week-row');
    const area = root?.querySelector<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    if (!area || !card || area.clientHeight <= 0) return;
    if (row && row.offsetHeight > 0) {
      const band = row.previousElementSibling;
      this._px =
        row.offsetHeight +
        computedPx(getComputedStyle(row).marginBottom) +
        (band instanceof HTMLElement && band.classList.contains('week-band')
          ? band.offsetHeight
          : 0);
      this._at = area.clientWidth;
    }
    // At another width it is of another height, so it is drawn once to be measured, and goes again
    // before a frame is painted where it doesn't fit.
    const px = row || this._at === area.clientWidth ? this._px : 0;
    const grows = (): number => {
      if (this._host.heightGiven()) return 0;
      const cap = getComputedStyle(card).maxHeight;
      return /px$/.test(cap) ? Math.max(0, computedPx(cap) - card.offsetHeight) : Infinity;
    };
    const room = area.clientHeight + (row ? this._px : 0) + grows();
    const low = room < LEAST_ROOM + px;
    if (low === this._low) return;
    this._low = low;
    this._host.requestUpdate();
  }

  /**
   * Loads a week the card's own load leaves out some of, which a card that never shows Month may do:
   * its marks come once they are there, and the day itself waits for none of it.
   */
  private _load(start: Date): void {
    const host = this._host;
    const hass = host.hass();
    const from = host.shownEvents();
    if (!hass || !host.isConnected() || !host.loadedDays() || this._covers(start)) return;
    const key = this._keyOf(start);
    // Again with every load of the card's own, which the store answers while it is fresh.
    if (this._week?.key === key && this._week.from === from) return;
    const week = {
      key,
      from,
      events: this._week?.key === key ? this._week.events : null,
      failed: this._week?.key === key ? this._week.failed : [],
    };
    this._week = week;
    // What a calendar that fails held before stays, as the store carries it on.
    const take = ({ events, failedEntities }: Types.EventFetchResult) => {
      week.events = [...events];
      week.failed = failedEntities ?? [];
      host.requestUpdate();
    };
    const load = host.pageLoad(start, 7, true);
    const stored = EventUtils.readEventSnapshot(hass, load.config, load.instanceId, 'page');
    if (stored) {
      take(stored);
      if (!stored.due) return;
    }
    EventUtils.fetchEventData(hass, load.config, load.instanceId, 'network', 0, undefined, 'page')
      .then((result) => {
        if (this._week === week && host.isConnected()) take(result);
      })
      // A week that could not be asked for keeps its dates, without marks.
      .catch(() => undefined);
  }
}
