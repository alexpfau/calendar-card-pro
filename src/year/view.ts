/**
 * One card's Year: which year it shows, what it draws of it, and what it asks for. The card says
 * when it is on screen (`rendering/year-controller.ts`); nothing here is asked for before that.
 */

import { type TemplateResult, html } from 'lit';

import { YearDates } from './dates';
import { YearEvents, type YearViewer, isSource } from './events';
import { type YearHeading, yearHeading } from './heading';
import { type PlannerHeights, plannerHeights } from './heights';
import { type YearMonth, yearMonths } from './months';
import { renderPlanner } from './planner';
import { yearStyles } from './styles';
import { fittingForm, weekdayForms } from './weekdays';
import { entryFiltered } from '../config/profiles';
import type { Config, Hass } from '../config/types';
import type { YearOptions } from '../config/v8/runtime';
import type { DayAddButtons } from '../rendering/activation';
import { FADE } from '../rendering/edge-fade';
import { renderCalendarsHidden } from '../rendering/render';
import { getTranslations } from '../translations/localize';
import { getLocalDateKey } from '../utils/dates';
import { withoutPadding } from '../utils/events-room';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import { inLanguageDirection, languageMark } from '../utils/text-direction';
import { configEntryHidden } from '../utils/visibility';
import { getFirstDayOfWeek, getWeekendDays } from '../utils/week';
import { WideForm } from '../utils/wide-line';
import * as Zone from '../utils/zone';

/** What Year asks of the card. */
export interface YearHost {
  config(): Config;
  options(): YearOptions;
  hass(): Hass | null | undefined;
  language(): string;
  viewer(): YearViewer;
  /** Whether a press on an event does anything. */
  eventsTappable(): boolean;
  /** How a day is drawn as a button, or undefined where a press on one does nothing of its own. */
  dayButtons(): DayAddButtons | undefined;
  /** Shows every calendar the filter hides. */
  showCalendars(): void;
  /** The width the calendar has, in pixels, or null before it is measured. */
  widthPx(): number | null;
  /** Whether the card has a height the months share, rather than one that follows them. */
  fills(): boolean;
  dark(): boolean;
  root(): ShadowRoot | null;
  requestUpdate(): void;
}

/** What a drawn Planner measures of the card, which the next draw goes by. */
interface Look {
  /** Its width, and the text's size over the card's own. */
  readonly width: number;
  readonly scale: number;
  readonly family: string;
  /** What the events area leaves it, and whether it may take less. */
  readonly room: number | null;
  readonly most: boolean;
}

/** The card's own text size, which every size in Year is one at. */
const TEXT = 14;

/** The month names' column, at that size. */
const NAMES = 52;

/** The room a date and a weekday keep on each side. */
const SIDES = 4;

/** The dates' largest size, and their smallest at any. */
const DATE_SIZE = { most: 13, least: 11 } as const;

/** What a text takes where nothing can measure it, over its size. */
const WIDTH_UNMEASURED = 0.6;

let pen: CanvasRenderingContext2D | null | undefined;

/** Measures texts as the browser would draw them on one line. */
function widthsIn(font: string, size: number): (text: string) => number {
  pen ??= document.createElement('canvas').getContext?.('2d') ?? null;
  if (!pen) return (text) => text.length * size * WIDTH_UNMEASURED;
  pen.font = `${size}px ${font}`;
  return (text) => pen!.measureText(text).width;
}

const firstOf = ({ year, month }: YearMonth) => Zone.at(year, month, 1);

/** One card's Year. */
export class YearView {
  constructor(private readonly _host: YearHost) {
    this._dates = new YearDates(_host);
  }

  private readonly _events = new YearEvents(() => this._host.requestUpdate());
  private readonly _dates: YearDates;
  private readonly _form = new WideForm();
  /** Whether the year was last drawn as Dates. */
  private _asDates: boolean | undefined;
  /** The configuration as it applies to Year, and what it was made from. */
  private _own: { from: Config; lines: string; config: Config } | undefined;
  /** How many years on from the one holding today. */
  private _turned = 0;
  private _look: Look | undefined;
  private _heights: PlannerHeights | undefined;
  /** The day whose month has still to be brought into view, as on opening and on home. */
  private _toDay: Date | undefined;
  /** The day last brought into view, and where that left the Planner. */
  private _broughtTo: Date | undefined;
  private _put = 0;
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
    return yearHeading(this._months(), this._host.language());
  }

  /** The day a date picker opens on: today, else the year's first. */
  get day(): Date {
    return this._turned === 0 ? new Date() : firstOf(this._months()[0]);
  }

  /**
   * Shows the year a number of years on, or before.
   *
   * @param by - How many, less than 0 for back
   */
  turn(by: number): void {
    this._go(this._turned + by);
  }

  /** Shows the year that holds today, with its month in view. */
  goHome(): void {
    this._go(0);
  }

  /** Whether another year is shown than the one holding today. */
  get away(): boolean {
    return this._turned !== 0;
  }

  /**
   * Shows the year that holds a day.
   *
   * @param day - Any moment of it
   * @returns How many years on that is
   */
  showDay(day: Date): number {
    const [{ year, month }] = this._months(0);
    const apart = (Zone.year(day) - year) * 12 + Zone.month(day) - month;
    const by = Math.floor(apart / 12) - this._turned;
    this._go(this._turned + by, day);
    return by;
  }

  private _go(turned: number, day?: Date): void {
    if (turned !== this._turned) this._dates.fold();
    this._turned = turned;
    this._bring(day ?? this.day);
    this._host.requestUpdate();
  }

  private _bring(day: Date): void {
    this._toDay = this._broughtTo = day;
    this._dates.show(day);
  }

  /**
   * Whether the year is a list of dates here: where that is its mode, and wherever the card has no
   * width for twelve rows of days.
   */
  get drawsDates(): boolean {
    const width = this._host.widthPx();
    if (width !== null) this._form.fit(width);
    return this._form.narrow || this._host.options().mode === 'dates';
  }

  /** Whether the card is too narrow for twelve rows of days. */
  get narrow(): boolean {
    return this._form.narrow;
  }

  /** The day read in the form drawn, or undefined where nobody has scrolled it from its start. */
  private get _dayInView(): Date | undefined {
    if (this._asDates) return this._dates.dayInView();
    const area = this._area;
    if (!area) return undefined;
    // Where nobody has scrolled it, it is still read at the day it was brought to.
    if (Math.abs(area.scrollTop - this._put) < 1) return this._broughtTo;
    const top = area.scrollTop + (this._heights?.dates ?? 0) - 1;
    const rows = [...area.querySelectorAll<HTMLElement>('.year-month')];
    const at = rows.findIndex(({ offsetTop }) => offsetTop >= top);
    const now = new Date();
    if (at === this._monthOf(now)) return now;
    const month = this._months()[at];
    return month && firstOf(month);
  }

  /** The place of a day's month in the year shown, or -1. */
  private _monthOf(day: Date): number {
    return this._months().findIndex(
      ({ year, month }) => year === Zone.year(day) && month === Zone.month(day),
    );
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

  /** The calendars that failed, that this viewer may know of. */
  get failed(): ReadonlyArray<string> {
    const { calendars } = this._host.viewer().visibility;
    return this._events.failed.filter((id) => !calendars.has(id));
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
    this._dates.leave();
    this._asDates = undefined;
    this._area?.style.removeProperty(PINNED_HEAD_HEIGHT_PROPERTY);
  }

  private _ask(months: ReadonlyArray<YearMonth>): boolean {
    const hass = this._host.hass();
    if (!hass) return false;
    // A draw in the background, for a state that changed, is nobody looking again.
    if (this._resting && document.visibilityState === 'hidden') return true;
    this._resting = false;
    const last = months[months.length - 1];
    const start = firstOf(months[0]);
    const zone = Zone.key();
    const day = getLocalDateKey(start);
    this._events.show({
      hass,
      config: this._host.config(),
      sources: this._host.options().sources,
      window: {
        start,
        end: Zone.at(last.year, last.month + 1, 1),
        days: months.reduce((sum, { days }) => sum + days, 0),
        key: zone ? `${day} ${zone}` : day,
      },
    });
    return true;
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
    const language = this._host.language();
    const words = getTranslations(language);
    const hass = this._host.hass();
    const says = (text: string) => inLanguageDirection(text, languageMark(language, hass));
    const width = this._host.widthPx();
    const asDates = this.drawsDates;
    if (asDates !== this._asDates) {
      // The other form goes on where this one was read.
      this._bring(this._dayInView ?? this.day);
      this._asDates = asDates;
    }
    if (this._filtered) {
      return renderCalendarsHidden(language, hass, () => this._host.showCalendars());
    }

    const months = this._months();
    const asked = this._ask(months);
    const { loading } = this;
    const failed = this._events.failed.length > 0;
    const events = this._events.events(this._host.viewer());
    const drawn = this._events.drawn(events);
    const empty = asked && !loading && drawn.length === 0;
    const none = empty ? says(failed ? words.noEventsLoaded : words.yearEmpty) : undefined;
    const name = this.heading.range;
    if (asDates) {
      return html`<div class=${this._host.dark() ? 'year dark' : 'year'}>
        ${this._dates.draw({ months, events: drawn, config: this._config, name, loading, failed, says: none })}
      </div>`;
    }
    const look = this._look ?? this._guess(width);
    this._heights = plannerHeights({
      ...look,
      rows: months.map(() => 1),
      maxRows: this._host.options().maxRows,
    });
    const day = (look.width - NAMES * look.scale) / 31;
    const small = this._heights.size.weekday <= 12 * look.scale ? 10 : 11;
    const weekdaySize = small * look.scale;
    const figures = widthsIn(look.family, 100)('00') / 100;
    const dateSize = Math.max(
      DATE_SIZE.least,
      Math.min(DATE_SIZE.most * look.scale, (day - SIDES) / figures),
    );
    return html`<div
      class=${this._host.dark() ? 'year dark' : 'year'}
      style=${`--year-scale:${look.scale};--year-weekday-size:${weekdaySize}px;--year-date-size:${dateSize.toFixed(1)}px`}
    >
      ${renderPlanner({
        months,
        heights: this._heights,
        weekdays: fittingForm(
          weekdayForms(words.daysOfWeek, language),
          day - SIDES,
          widthsIn(look.family, weekdaySize),
        ),
        firstDay: getFirstDayOfWeek(this._host.config().first_day_of_week, hass?.locale),
        weekend: getWeekendDays(hass),
        today: new Date(),
        language,
        name,
        loading,
        says: none,
      })}
    </div>`;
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
    const width = this._host.widthPx();
    if (width !== null && this._form.fit(width)) this._host.requestUpdate();
    else {
      this._dates.resized();
      this.updated();
    }
  }

  /** Reads what the year was drawn in, and draws it again where that says otherwise. */
  updated(): void {
    const area = this._area;
    this._form.seen(area?.querySelector('.year-list') ?? null);
    if (area && this._asDates) {
      this._dates.updated();
      this._pinned(area, this._dates.pinned);
      return;
    }
    const planner = area?.querySelector<HTMLElement>('.year-planner');
    if (!area || !planner || planner.offsetWidth <= 0) return;
    const look = this._measure(area, planner);
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this._host.requestUpdate();
      return;
    }
    const { dates, scrolls } = this._heights!;
    this._pinned(area, scrolls ? dates : 0);
    const day = this._toDay;
    if (!day) return;
    this._toDay = undefined;
    const month = planner.querySelectorAll<HTMLElement>('.year-month')[this._monthOf(day)];
    // Just far enough to have the day's month whole above the fade.
    const under = month ? month.offsetTop + month.offsetHeight + FADE - area.clientHeight : 0;
    area.scrollTop = Math.max(0, Math.ceil(under));
    this._put = area.scrollTop;
  }

  /** Says how much of the events area what stays at its top takes. */
  private _pinned(area: HTMLElement, px: number): void {
    if (px > 0) area.style.setProperty(PINNED_HEAD_HEIGHT_PROPERTY, `${px}px`);
    else area.style.removeProperty(PINNED_HEAD_HEIGHT_PROPERTY);
  }

  private _measure(area: HTMLElement, planner: HTMLElement): Look {
    const { fontSize, fontFamily } = getComputedStyle(planner);
    const inner = Math.floor(withoutPadding(area, area.clientHeight));
    const look = {
      width: planner.offsetWidth,
      scale: Math.round(((parseFloat(fontSize) || TEXT) / TEXT) * 100) / 100,
      family: fontFamily || 'sans-serif',
    };
    if (this._host.fills()) return { ...look, room: inner, most: false };
    // The most the author lets the card or its events area take, less all that isn't the year.
    const card = area.closest<HTMLElement>('ha-card');
    const caps = [area, ...(card ? [card] : [])].flatMap((box) => {
      const { maxHeight } = getComputedStyle(box);
      const px = maxHeight.endsWith('px') ? parseFloat(maxHeight) : NaN;
      return Number.isFinite(px) ? [Math.floor(px - (box.offsetHeight - inner))] : [];
    });
    return { ...look, room: caps.length > 0 ? Math.min(...caps) : null, most: caps.length > 0 };
  }
}
