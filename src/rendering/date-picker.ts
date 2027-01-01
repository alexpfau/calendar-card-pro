import { mdiChevronLeft, mdiChevronRight, mdiMenuDown } from '@mdi/js';
import { css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { DATE_PICKER_TAG } from './dialog-names';
import { fadeEdges, measureEdges } from './edge-fade';
import { weekdayName } from './month';
import { todayTileFill, todayTileInk, todayTileWhite } from './month-marks';
import { type PickerParams, PickerShell } from './picker-shell';
import { monthRowsStart } from '../config/view';
import { intlLocales } from '../translations/intl-locales';
import { languageDirection } from '../translations/language-codes';
import { type CardTranslations, getTranslations } from '../translations/localize';
import { getCalendarDayDiff, getLocalDateKey, startOfDay } from '../utils/dates';
import { dayInMonth, daysInMonth, monthGridDay, monthRows } from '../utils/month-day';
import * as Paging from '../utils/paging';
import * as Zone from '../utils/zone';

export { DATE_PICKER_TAG } from './dialog-names';

type Level = 'days' | 'months' | 'years';
const MONTHS = 12;
const MIN_YEAR = 1000;
const MAX_YEAR = 9999;
const WIDTH = 420;

/** The calendar conventions shared by the heading and form pickers. */
export interface DatePickerCalendar {
  firstDay: number;
  todayColor: string;
  tints: Record<string, string>;
  isWeekend: (day: Date) => boolean;
  weekNumber?: (start: Date, row: number) => number | null;
}

/** The date in view and the card's date conventions, captured when the picker opens. */
export interface DatePickerParams extends PickerParams, DatePickerCalendar {
  date: Date;
  /** Focus the opening date without presenting it as picked in an empty field. */
  unselected?: boolean;
  pick: (day: Date) => void;
}

/** The card's calendar picker, with one day tab stop and a direct choice of month or year. */
export class DatePicker extends PickerShell<DatePickerParams> {
  @state() private _day = new Date();
  @state() private _level: Level = 'days';
  @state() private _firstYear = 0;
  protected readonly _logName = 'Date picker';
  protected readonly _panelWidth = WIDTH;

  protected _begin(params: DatePickerParams): void {
    // Older event dates can be stored outside the picker's range. Open on a usable day without
    // changing the stored date unless another day is chosen.
    this._day = this._inRange(params.date) ? params.date : startOfDay(new Date());
    this._level = 'days';
  }

  private _format(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat(intlLocales(this._params?.language ?? 'en'), Zone.intl(options));
  }

  private _setLevel(level: Level): void {
    this._level = this._level === level ? 'days' : level;
    if (this._level === 'years') {
      this._firstYear = Math.min(
        MAX_YEAR - MONTHS + 1,
        Math.max(MIN_YEAR, Zone.year(this._day) - 3),
      );
    }
    this._focusGrid();
  }

  /**
   * Starts on the selected day, scrolled into the picker's own view for a keyboard: at high zoom or
   * on a short screen the day stands below what the sheet shows, or under its foot. A press leaves
   * the picker at its top, as it opens; what has focus can't tell the two apart, since in WebKit a
   * control in a dialog matches `:focus-visible` after a press as well.
   */
  protected override _focusStart(): void {
    super._focusStart();
    if (!this._params?.keyboard) return;
    // Measured first, so the scroll keeps clear of the foot and the fades from the first draw on.
    measureEdges(this._panelBody);
    this.renderRoot
      .querySelector<HTMLElement>('.day[tabindex="0"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  private _focusGrid(): void {
    // Let a keyboard's focus scroll the target into view when the sheet has short headroom.
    void this.updateComplete.then(() => {
      if (!this._closing && this._dialog?.open) {
        this._panel
          ?.querySelector<HTMLElement>('.day[tabindex="0"], .choice[data-current]')
          ?.focus();
      }
    });
  }

  private _movePeriod(direction: -1 | 1): void {
    if (this._level === 'years') {
      this._firstYear = Math.min(
        MAX_YEAR - MONTHS + 1,
        Math.max(MIN_YEAR, this._firstYear + direction * MONTHS),
      );
      return;
    }
    const date = this._day;
    const next =
      this._level === 'months'
        ? dayInMonth(date, Zone.year(date) + direction, Zone.month(date))
        : dayInMonth(date, Zone.year(date), Zone.month(date) + direction);
    if (this._inRange(next)) this._day = next;
  }

  private _inRange(day: Date): boolean {
    const year = Zone.year(day);
    return year >= MIN_YEAR && year <= MAX_YEAR;
  }

  private _pick(day: Date, event: MouseEvent): void {
    if (!this._params || this._closing || this._isRepeatPress(event)) return;
    this._guardRepeatPress(event, true);
    this._params.pick(day);
    this._finish();
  }

  protected _key(event: KeyboardEvent): void {
    this._keepKeys(event);
    const params = this._params;
    if (
      !params ||
      !this._takesKey(event) ||
      !(event.target instanceof HTMLElement) ||
      !event.target.matches('.day')
    )
      return;

    const date = this._day;
    const { key } = event;
    const page = key === 'PageUp' || key === 'PageDown';
    const step = key === 'PageUp' ? -1 : 1;
    const next = page
      ? dayInMonth(
          date,
          Zone.year(date) + (event.shiftKey ? step : 0),
          Zone.month(date) + (event.shiftKey ? 0 : step),
        )
      : monthGridDay(date, key, params.firstDay, languageDirection(params.language) === 'rtl');
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    if (!this._inRange(next)) return;
    this._day = next;
    this._focusGrid();
  }

  protected override get _spokenLanguage(): string {
    return this._params?.language ?? '';
  }

  private _renderDays(params: DatePickerParams, words: CardTranslations) {
    const year = Zone.year(this._day);
    const month = Zone.month(this._day);
    const monthStart = Zone.at(year, month, 1);
    const first = monthRowsStart(monthStart, params.firstDay);
    const offset = getCalendarDayDiff(first, monthStart);
    const weeks = monthRows(first, Math.ceil((offset + daysInMonth(year, month)) / 7));
    const today = getLocalDateKey(new Date());
    const selected = params.unselected ? '' : getLocalDateKey(params.date);
    const focus = getLocalDateKey(this._day);
    const full = this._format({ dateStyle: 'full' });
    const number = new Intl.NumberFormat(intlLocales(params.language), { useGrouping: false });
    return html` <div
      id="choices"
      class="picker-grid"
      ?data-weeks=${!!params.weekNumber}
      role="grid"
      aria-labelledby="period-status"
      ${fadeEdges({ axis: 'x' })}
    >
      <div class="week weekdays" role="row">
        ${params.weekNumber ? html`<span class="week-tag" role="columnheader" aria-label=${words.datePickerWeek}>#</span>` : nothing}
        ${weeks[0].map((date) => {
          return html`<span role="columnheader" aria-label=${weekdayName(date, params.language)}
            >${words.daysOfWeek[Zone.day(date)]}</span
          >`;
        })}
      </div>
      ${weeks.map((dates, row) => {
        const week = params.weekNumber?.(dates[0], row);
        return html` <div class="week" role="row">
          ${
            params.weekNumber
              ? html`<span
                  class="week-tag"
                  role="rowheader"
                  aria-label=${week == null ? nothing : `${words.datePickerWeek} ${number.format(week)}`}
                  >${week == null ? nothing : number.format(week)}</span
                >`
              : nothing
          }
          ${dates.map((date) => {
            const key = getLocalDateKey(date);
            return html` <button
              type="button"
              role="gridcell"
              class="pick day"
              ?data-weekend=${params.isWeekend(date)}
              aria-selected=${key === selected ? 'true' : 'false'}
              data-key=${key}
              ?data-outside=${Zone.month(date) !== month}
              ?disabled=${!this._inRange(date)}
              aria-label=${full.format(date)}
              aria-current=${key === today ? 'date' : nothing}
              tabindex=${key === focus ? '0' : '-1'}
              ?autofocus=${key === focus}
              @click=${(event: MouseEvent) => this._pick(date, event)}
            >
              <span>${number.format(Zone.date(date))}</span>
            </button>`;
          })}
        </div>`;
      })}
    </div>`;
  }

  private _renderChoices(years: boolean, language: string, words: CardTranslations) {
    const date = this._day;
    const year = Zone.year(date);
    const month = Zone.month(date);
    return html` <div
      id="choices"
      class="choice-grid"
      role="group"
      aria-label=${years ? words.datePickerYear : words.datePickerMonth}
    >
      ${Array.from({ length: MONTHS }, (_, index) => {
        const current = years ? this._firstYear + index === year : index === month;
        const target = years
          ? dayInMonth(date, this._firstYear + index, month)
          : dayInMonth(date, year, index);
        const label = years
          ? Paging.monthHeadingYear(target, language)
          : Paging.monthChoiceLabel(target, language);
        return html` <button
          type="button"
          class="cell choice"
          ?data-current=${current}
          aria-current=${current ? 'true' : nothing}
          aria-label=${years ? label : Paging.monthHeadingMonth(target, language)}
          @click=${() => {
            this._day = target;
            this._level = 'days';
            this._focusGrid();
          }}
        >
          ${label}
        </button>`;
      })}
    </div>`;
  }

  protected render() {
    const params = this._params;
    if (!params) return html`<dialog></dialog>`;
    const words = getTranslations(params.language);
    const month = Paging.monthHeadingMonth(this._day, params.language);
    const yearName = (date: Date) => Paging.monthHeadingYear(date, params.language);
    const year = yearName(this._day);
    const years = this._level === 'years';
    const days = this._level === 'days';
    const period = years
      ? `${yearName(Zone.at(this._firstYear, 0, 1))}–${yearName(Zone.at(this._firstYear + MONTHS - 1, 0, 1))}`
      : days
        ? Paging.monthHeading(this._day, params.language)
        : year;
    const jump = (level: 'months' | 'years', text: string, label: string) =>
      html` <button
        type="button"
        class="cell period ${level}"
        data-level=${level}
        aria-controls="choices"
        aria-expanded=${String(this._level === level)}
        aria-label=${`${label}: ${text}`}
        @click=${() => this._setLevel(level)}
      >
        <span>${text}</span
        ><svg viewBox="0 0 24 24" aria-hidden="true"><path d=${mdiMenuDown}></path></svg>
      </button>`;
    const arrow = (direction: -1 | 1, label: string, path: string) =>
      html` <button
        type="button"
        class="step"
        aria-label=${label}
        title=${label}
        @click=${() => this._movePeriod(direction)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d=${path}></path></svg>
      </button>`;
    return this._renderFrame(
      params,
      html`<h2 id="picker-title" data-sheet-drag>${words.datePickerTitle}</h2>
        <div class="controls">
          ${arrow(-1, words.datePickerPrevious, mdiChevronLeft)}
          <div class="periods">
            ${jump('months', month, words.datePickerMonth)}${jump('years', year, words.datePickerYear)}
          </div>
          ${arrow(1, words.datePickerNext, mdiChevronRight)}
        </div>
        <div id="period-status" class=${years ? 'year-range' : 'visually-hidden'} role="status">
          ${period}
        </div>
        <div
          class="picker-choices"
          style=${styleMap({
            ...params.tints,
            '--calendar-card-today-indicator-color': params.todayColor,
          })}
        >
          ${days ? this._renderDays(params, words) : this._renderChoices(years, params.language, words)}
        </div>
        <div class="foot">
          <button
            type="button"
            class="btn words finish today"
            @click=${(event: MouseEvent) => this._pick(startOfDay(new Date()), event)}
          >
            ${Paging.todayWord(params.language)}
          </button>
          <button type="button" class="btn end words cancel" @click=${this._cancel}>
            ${words.datePickerCancel}
          </button>
        </div>`,
    );
  }

  static styles = [
    ...PickerShell.styles,
    css`
      .panel {
        width: ${WIDTH}px;
      }
      .controls {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 44px;
        gap: 8px;
        align-items: center;
      }
      .periods {
        display: flex;
        justify-content: center;
        gap: 6px;
      }
      [dir='rtl'] .step svg {
        transform: scaleX(-1);
      }
      .cell.period {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 4px 8px;
        font-weight: 650;
        width: auto;
        white-space: nowrap;
      }
      .period.months {
        min-width: 44px;
        flex: 1 1 auto;
      }
      .period svg {
        width: 14px;
        height: 14px;
        flex: none;
        fill: var(--dim-text);
      }
      .period[aria-expanded='true'],
      .choice[data-current] {
        box-shadow: inset 0 0 0 1px var(--accent-ink);
      }
      .week {
        display: grid;
        grid-template-columns: repeat(7, minmax(44px, 1fr));
        align-items: center;
        text-align: center;
      }
      [data-weeks] .week {
        grid-template-columns: 24px repeat(7, minmax(44px, 1fr));
      }
      .week + .week {
        border-top: 1px solid var(--pop-outline);
      }
      .weekdays {
        min-height: 26px;
        color: var(--dim-text);
        font-size: 12px;
      }
      .weekdays > span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .week-tag {
        color: var(--dim-text);
        font-size: 11px;
      }
      .day[data-weekend] {
        background: var(--calendar-card-month-weekend, transparent);
      }
      .day[data-outside] {
        color: var(--dim-text);
      }
      .day[aria-current='date'] span {
        background: var(--calendar-card-today-indicator-color);
        color: ${todayTileInk};
        font-weight: 700;
      }
      @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
        (width: round(1px, 1px)) {
        .day[aria-current='date'] span {
          background: ${todayTileFill};
          color: ${todayTileWhite};
        }
      }
      .choice-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(44px, 1fr));
        gap: 6px;
      }
      .choice {
        text-align: center;
        padding: 6px 2px;
        overflow-wrap: anywhere;
      }
      .year-range {
        color: var(--dim-text);
        text-align: center;
        font-size: 13px;
      }
      @media (max-width: 374px) {
        .controls {
          gap: 5px;
        }
        .cell.period {
          gap: 2px;
          padding-inline: 3px;
          font-size: 14px;
        }
        .period svg {
          width: 12px;
          height: 12px;
        }
        .picker-grid {
          margin-inline: -8px;
        }
        [data-weeks] .week {
          grid-template-columns: repeat(7, minmax(44px, 1fr));
        }
        [data-weeks] .week-tag {
          grid-column: 1 / -1;
          text-align: start;
          padding-inline: 6px;
        }
        .weekdays .week-tag {
          position: absolute;
          clip-path: inset(50%);
        }
      }
      @media (max-width: 319px) {
        .period svg {
          display: none;
        }
        .picker-grid {
          overflow-x: auto;
        }
        .week {
          min-width: 308px;
        }
      }
      @media (hover: none), (pointer: coarse) {
        .picker-grid {
          scrollbar-width: none;
        }
        .picker-grid::-webkit-scrollbar {
          display: none;
        }
      }
      @media (forced-colors: active) {
        [data-weekend] {
          border-block: 1px dotted GrayText;
          margin-block: -1px;
        }
        .day[aria-current='date'] span {
          border: 2px solid LinkText;
        }
        .period[aria-expanded='true'],
        .choice[data-current] {
          border: 1px solid Highlight;
        }
      }
    `,
  ];
}

if (!customElements.get(DATE_PICKER_TAG)) {
  customElements.define(DATE_PICKER_TAG, DatePicker);
}
