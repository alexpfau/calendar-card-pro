/**
 * One card's Year: which year it shows, what it draws of it, and what it asks for. The card says
 * when it is on screen (`rendering/year-controller.ts`); nothing here is asked for before that.
 */

import { type TemplateResult, html } from 'lit';
import { guard } from 'lit/directives/guard.js';

import { YearColumns } from './columns';
import { YearDates } from './dates';
import { YearEvents, type YearViewer, isSource } from './events';
import { GridFocus } from './grid-focus';
import { type YearHeading, yearHeading } from './heading';
import { type PlannerHeights, plannerHeights } from './heights';
import { type CountDays, YearHolds } from './holds';
import { showIcons } from './icons';
import { Last } from './last';
import { YearLooks } from './looks';
import { type Look, measure, widthsIn } from './measure';
import { type YearMonth, yearMonths } from './months';
import { type IconsAt, type PlaceSizes, type PlacedMonth, placeMonth, rowsOf } from './place';
import { type MonthPlan, planYear } from './plan';
import { renderPlanner } from './planner';
import { Reading } from './reading';
import { yearStyles } from './styles';
import { fittingForm, weekdayForms } from './weekdays';
import { entryFiltered } from '../config/profiles';
import type { CalendarEventData, Config, Hass } from '../config/types';
import type { YearOptions } from '../config/v8/runtime';
import type { DayAddButtons } from '../rendering/activation';
import { renderCalendarsHidden } from '../rendering/render';
import { getTranslations } from '../translations/localize';
import { getLocalDateKey } from '../utils/dates';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import { rangeLabel } from '../utils/paging';
import { isRingTarget, ringTargetOf } from '../utils/search';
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
  turnYear(by: -1 | 1): boolean;
  /** Opens a month in Month, or undefined where viewers can't go there. */
  openMonth(): ((first: Date) => void) | undefined;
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

/** The month names' column, at that size. */
const NAMES = 52;

/** The room a date and a weekday keep on each side. */
const SIDES = 4;

/** The dates' largest size, and their smallest at any. */
const DATE_SIZE = { most: 13, least: 11 } as const;

/** From which width of a day the icon of what repeats stands beside its weekday, at any size. */
const DAY_FOR_ICON = 34;

/** The same with the weekday in fewer letters, where no line is left under it. */
const DAY_FOR_LETTER = 22;

/** That icon's size. */
const ICON = 12;

/** What a year is drawn as. */
type YearForm = 'planner' | 'dates' | 'columns';

/** The one year of the Planner and of a list of dates. */
const HERE = { shown: [0], ahead: [], passing: [] } as const;

/** Whether a month has nothing to draw. */
const isEmpty = ({ runs, tints, days }: MonthPlan): boolean =>
  !runs.length &&
  !tints.length &&
  days.every(({ once, repeats }) => !once.length && !repeats.length);

const firstOf = ({ year, month }: YearMonth) => Zone.at(year, month, 1);

/** When an event ends, as its calendar has it. */
const endOf = ({ end, _source }: CalendarEventData): string | undefined => {
  const own = _source?.end ?? end;
  return own.dateTime ?? own.date;
};

/** One card's Year. */
export class YearView {
  constructor(private readonly _host: YearHost) {
    this._dates = new YearDates(_host);
    this._columns = new YearColumns({
      config: () => _host.config(),
      language: () => _host.language(),
      hass: () => _host.hass() ?? null,
      options: () => _host.options(),
      widthPx: () => _host.widthPx(),
      fills: () => _host.fills(),
      rightToLeft: () => _host.rightToLeft(),
      root: () => _host.root(),
      requestUpdate: () => _host.requestUpdate(),
      months: (turned) => this._months(turned),
      plan: (turned) => this._planOf(turned),
    });
  }

  private readonly _events = new YearEvents(
    () => this._host.requestUpdate(),
    // What was worked out from the years goes with them.
    () => {
      this._plan.forget();
      this._placed.forget();
      this._holds.forget();
      this._dates.forget();
      this._columns.forget();
      this._plans.clear();
    },
  );
  private readonly _dates: YearDates;
  private readonly _columns: YearColumns;
  /** What of each year the months side by side draw, by how many on from today's it is. */
  private readonly _plans = new Map<number, Last<ReadonlyArray<MonthPlan>>>();
  private readonly _form = new WideForm();
  private readonly _plan = new Last<{ plan: MonthPlan[]; rows: number[]; repeats: boolean }>();
  private readonly _placed = new Last<PlacedMonth[]>();
  private readonly _holds = new YearHolds(
    (events, start, days) => this._host.counts(events, start, days),
    () => this._host.requestUpdate(),
  );
  private readonly _focus = new GridFocus({
    area: () => this._area,
    months: () => this._months(),
    rightToLeft: () => this._host.rightToLeft(),
    enter: (day, cell) => this._host.enterDay(day, cell),
    arm: (cell) => this._host.armDay(cell),
    turn: (by, to) => {
      const turned = this._host.turnYear(by);
      if (turned) this._reading.bring(to);
      return turned;
    },
  });
  /** What the year was last drawn as. */
  private _drawnAs: YearForm | undefined;
  /** The configuration as it applies to Year, and what it was made from. */
  private _own: { from: Config; lines: string; config: Config } | undefined;
  /** How many years on from the one holding today, and whether that was turned to. */
  private _turned = 0;
  private _isTurned = false;
  private _look: Look | undefined;
  private _heights: PlannerHeights | undefined;
  private readonly _reading = new Reading();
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
    if (this._as === 'columns') return this._columns.heading;
    return yearHeading(this._months(), this._host.language());
  }

  /** The day a date picker opens on: today, else the year's first. */
  get day(): Date {
    if (this._as === 'columns') return this._columns.day;
    return this._turned === 0 ? new Date() : firstOf(this._months()[0]);
  }

  /**
   * Shows the year a number of years on, or before. Months side by side turn by those in view.
   *
   * @param by - How many, less than 0 for back
   * @returns Whether what comes slides in: a track is scrolled to it
   */
  turn(by: number): boolean {
    if (this._as === 'columns') {
      this._columns.turn(by);
      return false;
    }
    this._go(this._turned + by);
    this._isTurned = true;
    return true;
  }

  /**
   * Shows the year that holds today, with its month in view.
   *
   * @param asked - Whether somebody asked for it. A card that goes home by itself folds what is over
   *   again, and leaves the page where it is
   */
  goHome(asked = true): void {
    if (this._as === 'columns') {
      this._columns.goHome();
      return;
    }
    this._go(0);
    if (asked) return;
    this._dates.fold();
    this._dates.show(this.day, false);
  }

  /** Whether another year is shown than the one holding today. */
  get away(): boolean {
    return this._as === 'columns' ? this._columns.away : this._turned !== 0;
  }

  /**
   * The day a viewer went to in the year, by scrolling or turning it: another layout goes on there.
   * Null where nobody did since the year was brought to a day, home among them.
   */
  get dayRead(): Date | null {
    if (this._as === 'columns') return this._columns.dayRead;
    const scrolled = this.drawsDates
      ? this._dates.dayRead
      : this._reading.isScrolled
        ? this._reading.day
        : undefined;
    return scrolled ?? (this._isTurned ? this.day : null);
  }

  /**
   * Shows the year that holds a day.
   *
   * @param day - Any moment of it
   * @returns How many years on that is, or 0 where a track is scrolled to it
   */
  showDay(day: Date): number {
    if (this._as === 'columns') {
      if (getLocalDateKey(day) === getLocalDateKey(new Date())) this._columns.goHome();
      else this._columns.show(day);
      return 0;
    }
    const [{ year, month }] = this._months(0);
    const apart = (Zone.year(day) - year) * 12 + Zone.month(day) - month;
    const by = Math.floor(apart / 12) - this._turned;
    this._go(this._turned + by, day);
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

  private _go(turned: number, day?: Date): void {
    this._isTurned = false;
    if (turned !== this._turned) this._dates.fold();
    this._turned = turned;
    this._dates.show(day ?? this.day);
    const isToday = day !== undefined && getLocalDateKey(day) === getLocalDateKey(new Date());
    this._reading.bring(isToday ? undefined : day);
    this._host.requestUpdate();
  }

  /**
   * Whether the year is a list of dates here: where that is its mode, and wherever the card has no
   * width for twelve rows of days.
   */
  get drawsDates(): boolean {
    return this._as === 'dates';
  }

  /**
   * What the year is drawn as here. Months side by side fit any width, as fewer of them; the Planner
   * gives way to a list of dates.
   */
  private get _as(): YearForm {
    const width = this._host.widthPx();
    if (width !== null) this._form.fit(width);
    const { mode } = this._host.options();
    if (mode === 'month_columns') return 'columns';
    return this._form.narrow || mode === 'dates' ? 'dates' : 'planner';
  }

  /** Whether the year is a track of months, which a finger scrolls sideways. */
  get scrollsSideways(): boolean {
    return this._as === 'columns';
  }

  /** Whether the card is too narrow for twelve rows of days. */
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
    if (as === 'columns') {
      const at = was === 'dates' ? this._dates.day : day;
      this._columns.goOn(at ?? (this._turned === 0 ? new Date() : firstOf(this._months()[0])));
      return;
    }
    if (was === 'columns') {
      this._columns.leave();
      this._plans.clear();
      const [{ year, month }] = this._months(0);
      const apart = day ? (Zone.year(day) - year) * 12 + Zone.month(day) - month : 0;
      this._turned = Math.floor(apart / 12);
    }
    if (as === 'planner') this._reading.bring(day);
    else this._dates.show(day ?? this.day);
  }

  /** The day a form was read at, or undefined where nobody moved it. */
  private _dayRead(was: YearForm): Date | undefined {
    if (was === 'dates') return this._dates.dayInView();
    if (was === 'columns') return this._columns.day;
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
   * Everything the year holds, for the list of a day.
   *
   * @param filtered - Whether without what the calendar filter hides
   * @returns The events, in the calendars' order
   */
  everything(filtered = true): CalendarEventData[] {
    const viewer = this._host.viewer();
    return this._events.events(filtered ? viewer : { ...viewer, hidden: new Set() });
  }

  /** A day's cell in the Planner, where focus comes back to. */
  cellOf(day: Date): HTMLElement | undefined {
    return this._focus.cell(day);
  }

  /** Focuses the day of the Planner under a press on something drawn over it. */
  focusUnder(pressed: Element, x: number): void {
    this._focus.under(pressed, x);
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
    this._reading.forget();
    this._dates.leave();
    this._columns.leave();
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

  /** What of a year the months side by side draw, or nothing where it isn't asked for. */
  private _planOf(turned: number): ReadonlyArray<MonthPlan> {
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
    const language = this._host.language();
    const words = getTranslations(language);
    const hass = this._host.hass();
    const says = (text: string) => inLanguageDirection(text, languageMark(language, hass));
    const width = this._host.widthPx();
    const as = this._as;
    this._changeForm(as);
    if (this._filtered) {
      // What isn't drawn is neither asked for nor said to have failed.
      this.leave();
      return renderCalendarsHidden(language, hass, () => this._host.showCalendars());
    }

    const months = this._months();
    const { shown, ahead, passing } = as === 'columns' ? this._columns.years : HERE;
    const ofYear = (by: number) => (as === 'columns' ? this._months(by) : months);
    const asked = this._ask(shown.map(ofYear), ahead.map(ofYear));
    // A year's plan goes with its events, but for one the track still scrolls away from.
    const kept = [...shown, ...ahead, ...passing];
    for (const by of [...this._plans.keys()]) if (!kept.includes(by)) this._plans.delete(by);
    const { loading } = this;
    const all = this._events.events(this._host.viewer());
    const events = this._events.drawn(all);
    const name = this.heading.range;
    const said = (empty: boolean) => this._says(loading, asked && !loading && empty, words, says);
    if (as === 'columns') {
      const empty = shown.every((by) => this._planOf(by).every(isEmpty));
      return html`<div class=${this._host.dark() ? 'year dark' : 'year'}>
        ${this._columns.draw(loading || !asked, said(empty))}
      </div>`;
    }
    if (as === 'dates') {
      const failed = this.failed.length > 0;
      const config = this._config;
      return html`<div class=${this._host.dark() ? 'year dark' : 'year'}>
        ${this._dates.draw({
          months,
          events,
          config,
          name,
          loading: loading || !asked,
          failed,
          says: said(false),
          empty: says(failed ? words.noEventsLoaded : words.yearEmpty),
        })}
      </div>`;
    }
    const { plan, rows, repeats } = this._planned(months, events);
    // `days_of_week` may leave nothing of them.
    const note = said(plan.every(isEmpty));
    const look = this._look ?? this._guess(width);
    const { scale } = look;
    const day = (look.width - NAMES * scale) / 31;
    const beside = day >= DAY_FOR_ICON * scale;
    const heights = (this._heights = plannerHeights({
      ...look,
      rows,
      maxRows: this._host.options().maxRows,
      iconLine: repeats && !beside,
      tinted: plan.some(({ tints }) => tints.length > 0),
    }));
    const { size } = heights;
    const under = size.icons > 0;
    const icons: IconsAt =
      beside || !repeats
        ? 'beside'
        : under
          ? 'below'
          : day >= DAY_FOR_LETTER * scale
            ? 'beside'
            : 'line';
    const weekdaySize = size.text;
    const figures = widthsIn(look.family, 100)('00') / 100;
    const dateSize = Math.max(
      DATE_SIZE.least,
      Math.min(DATE_SIZE.most * scale, (day - SIDES) / figures),
    );
    const taken = !beside && repeats && icons === 'beside' ? ICON * scale : 0;
    const weekdayWidth = widthsIn(look.family, weekdaySize);
    const weekdays = fittingForm(
      weekdayForms(words.daysOfWeek, language),
      // Beside an icon in a narrow day only the margins are left.
      taken > 0 ? day - taken - 2 : day - SIDES,
      day - taken - 1,
      weekdayWidth,
    );
    const looks = new YearLooks(this._host.config(), language, hass);
    for (const event of events) looks.of(event);
    const more = (count: number) => words.moreEvents.replace('{count}', () => String(count));
    // Nothing round is wider than its day, whatever the text's size: what stands on touching days
    // stays apart.
    const within = (px: number, less = 1) => Math.max(1, Math.min(px, Math.floor(day - less)));
    const sizes: PlaceSizes = {
      day,
      scale,
      face: within(size.face),
      barFace: within(size.barFace, 3),
      icon: within(ICON * scale),
      icons,
    };
    const placed = this._place(plan, heights, looks, {
      ...sizes,
      family: look.family,
      weekdays: weekdays.names.map(weekdayWidth),
      more,
    });
    const { stop } = this._focus;
    const tappable = this._host.eventsTappable();
    const month = this._host.openMonth();
    const counted = this._holds.of(months);
    const holds = this.complete ? counted : undefined;
    const sure = this.failed.length === 0;
    const config = this._host.config();
    const today = new Date();
    const firstDay = getFirstDayOfWeek(this._host.config().first_day_of_week, hass?.locale);
    const weekend = getWeekendDays(hass);
    return html`<div
      class=${this._host.dark() ? 'year dark' : 'year'}
      style=${`--year-scale:${look.scale};--year-weekday-size:${weekdaySize}px;--year-date-size:${dateSize.toFixed(1)}px`}
    >
      ${guard(
        // A state that changes elsewhere draws no day again.
        [
          placed,
          looks.said,
          getLocalDateKey(today),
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
        ],
        () =>
          renderPlanner({
            plan,
            placed,
            looks,
            heights,
            sizes,
            weekdays,
            firstDay,
            weekend,
            today,
            language,
            name,
            separator: words.separator,
            more,
            loading,
            says: note,
            config,
            holds,
            sure,
            stop,
            tappable,
            press: {
              key: this._focus.key,
              focus: this._focus.taken,
              ...(month && { month }),
              more: (events, from, days, pill) =>
                this._host.listEvents(
                  () => this._asPlanned(events, from),
                  says(rangeLabel({ start: from, days }, language, today)),
                  from,
                  pill,
                ),
            },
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
    const plan = this._plan.last?.plan.find(
      ({ month }) => month.year === Zone.year(on) && month.month === Zone.month(on),
    );
    const now = plan ? [...plan.runs, ...plan.tints].map(({ event }) => event) : [];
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

  private _place(
    plan: ReadonlyArray<MonthPlan>,
    { size, months, rows }: PlannerHeights,
    looks: YearLooks,
    {
      family,
      weekdays,
      more,
      ...sizes
    }: PlaceSizes & {
      family: string;
      weekdays: ReadonlyArray<number>;
      more: (count: number) => string;
    },
  ): PlacedMonth[] {
    const said = looks.said;
    return this._placed.of(
      [
        plan,
        said,
        rows,
        family,
        more(0),
        ...months,
        ...weekdays,
        ...Object.values(size),
        ...Object.values(sizes),
      ],
      () => {
        const words = {
          title: widthsIn(family, size.text, 500),
          name: widthsIn(family, size.text),
          weekday: (weekday: number) => weekdays[weekday],
          faces: (event: CalendarEventData) => looks.of(event).faces.length,
          more,
        };
        return plan.map((month) => placeMonth(month, rows, sizes, words));
      },
    );
  }

  /** What the year says over its days: that it is empty, or which one is on its way. */
  private _says(
    loading: boolean,
    empty: boolean,
    words: ReturnType<typeof getTranslations>,
    says: (text: string) => string,
  ): string | undefined {
    if (empty) return says(this.failed.length > 0 ? words.noEventsLoaded : words.yearEmpty);
    if (!loading || this._host.headed()) return undefined;
    return says(`${this.heading.range} · ${words.loading}`);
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
    if (area && this._drawnAs === 'columns') {
      this._pinned(area, 0);
      this._columns.updated(area);
      return;
    }
    if (area && this._drawnAs === 'dates') {
      this._dates.updated();
      this._pinned(area, this._dates.pinned);
      return;
    }
    // A row that had focus as the Planner came gives it to the heading.
    this._dates.keepFocus();
    const planner = area?.querySelector<HTMLElement>('.year-planner');
    if (!area || !planner || planner.offsetWidth <= 0) return;
    showIcons(planner);
    const look = measure(area, planner, this._host.fills());
    const was = this._look;
    if (!was || (Object.keys(look) as Array<keyof Look>).some((key) => look[key] !== was[key])) {
      this._look = look;
      this._host.requestUpdate();
      return;
    }
    const { dates, scrolls } = this._heights!;
    this._pinned(area, scrolls ? dates : 0);
    this._reading.place(area, this._months(), dates);
    this._focus.settle();
    if (!this.complete) return;
    const months = this._months();
    const days = months.reduce((sum, each) => sum + each.days, 0);
    this._holds.read(months, this._events.events(this._host.viewer()), [
      this._host.config(),
      this._host.language(),
      this._host.hass()?.locale,
      this._host.todosSay(firstOf(months[0]), days),
    ]);
  }

  /** Says how much of the events area what stays at its top takes. */
  private _pinned(area: HTMLElement, px: number): void {
    if (px > 0) area.style.setProperty(PINNED_HEAD_HEIGHT_PROPERTY, `${px}px`);
    else area.style.removeProperty(PINNED_HEAD_HEIGHT_PROPERTY);
  }
}
