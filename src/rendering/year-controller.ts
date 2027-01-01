/**
 * Year in the card: it fetches Year's file once somebody shows Year, says when Year is on screen,
 * and hands the toolbar what it has of the year. What Year draws is the file's
 * (`src/year/view.ts`), so a card that never shows Year has this and nothing more.
 */

import type { TemplateResult } from 'lit';

import type * as Activation from './activation';
import * as Render from './render';
import type { Arrival } from './swipe-controller';
import type * as Toolbar from './toolbar';
import * as Config from '../config/config';
import type * as Types from '../config/types';
import type { YearOptions } from '../config/v8/runtime';
import * as ViewConfig from '../config/view';
import * as Localize from '../translations/localize';
import type { Wait } from '../utils/after-paint';
import { PANEL_HEIGHT, SCREEN_ROOM, drawnLength, roomHeight } from '../utils/events-room';
import * as Paging from '../utils/paging';
import * as TextDirection from '../utils/text-direction';
import type { EntryVerdicts } from '../utils/visibility';
import { YEAR_FILE, type Year, loadYear, loadedYear } from '../utils/year-loader';
import * as Zone from '../utils/zone';

/** What Year asks of the card. */
export interface YearControllerHost {
  calendarPx(): number;
  /** The card's own width, its lists' among it. */
  cardPx(): number;
  cardRightToLeft(): boolean;
  /** Whether a change of view is still on its way in (`SwipeController.moves`). */
  viewArrives(): boolean;
  atRest(run: () => void): void;
  readonly onceIn: Wait;
  config(): Types.Config;
  effectiveLanguage(): string;
  eventsTappable(): boolean;
  dayAddButtons(): Activation.DayAddButtons | undefined;
  /** What the lists of a run of days hold, and what their to-dos say of themselves. */
  countDays(
    events: ReadonlyArray<Types.CalendarEventData>,
    start: Date,
    days: number,
  ): { events: number; todos: number; name: string; says: string }[];
  daysTodosSay(start: Date, days: number): string;
  /** Whether every to-do list on the card has answered. */
  todosIn(): boolean;
  /** Lists events that had no room in a year, beside what stands for them. */
  openEventsPanel(
    events: () => Types.CalendarEventData[],
    title: string,
    from: Date,
    anchor: HTMLElement,
  ): void;
  /** Goes to a month in Month, or undefined where viewers can't. */
  monthOpener(): ((first: Date, keyboard: boolean, from: HTMLElement) => void) | undefined;
  pressMonthCell(timestamp: number, cell: HTMLElement, keyboard: boolean): void;
  setSpaceArmedOn(target: EventTarget | null): void;
  holdsSectionsSlot(): boolean;
  inPanelView(): boolean;
  /** What the calendar filter hides. */
  hiddenCalendars(): ReadonlySet<string>;
  /** Holds the card's first draw until the file is in. */
  holdForYear(file: Promise<unknown>): void;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  /** Whether the card still waits for a width to say which layout it starts in. */
  startIsOpen(): boolean;
  layoutView(): Types.EffectiveView;
  pageRequested(): string | null;
  panelsDark(): boolean;
  requestUpdate(): void;
  safeHass(): Types.Hass | null;
  setSwipeArrival(value: Arrival | null): void;
  shadowRoot(): ShadowRoot | null;
  showEveryCalendar(): void;
  showsTodos(): boolean;
  visibility(): EntryVerdicts;
  /** Whether the months share a height the card is given or its author wrote. */
  yearFills(): boolean;
  yearOptions(): YearOptions;
}

/** One card's Year. */
export class YearController {
  constructor(private readonly _host: YearControllerHost) {}

  private _view: InstanceType<Year['YearView']> | undefined;
  private _asked: Promise<Year> | undefined;
  private _failed = false;
  private _shown = false;
  /** The day to show once the file is here. */
  private _toDay: Date | undefined;

  /** Whether Year is what the card shows, or stands behind a day opened over it. */
  get yearShown(): boolean {
    return (
      this._host.layoutView() === 'year' && !this._host.showsTodos() && !this._host.startIsOpen()
    );
  }

  /** Fetches the file where Year is on screen, and lets go of its events where it isn't any more. */
  syncYear(): void {
    const shown = this.yearShown && this._host.isConnected();
    if (!shown) {
      if (this._shown) this._view?.leave();
      this._shown = false;
      return;
    }
    this._shown = true;
    if (this._view || this._asked || this._failed) return;
    const here = loadedYear();
    if (here) {
      this._make(here);
      return;
    }
    const asked = (this._asked = loadYear(import.meta.url));
    const settled = (failed: boolean) => {
      this._asked = undefined;
      this._failed = failed;
      if (this._host.isConnected()) this._host.requestUpdate();
    };
    asked.then(
      (year) => {
        this._make(year);
        settled(false);
      },
      () => settled(true),
    );
    this._host.holdForYear(asked);
  }

  private _make({ YearView }: Year): void {
    this._view ??= new YearView({
      config: () => this._host.config(),
      options: () => this._host.yearOptions(),
      hass: () => this._host.safeHass(),
      language: () => this._host.effectiveLanguage(),
      viewer: () => ({ hidden: this._host.hiddenCalendars(), visibility: this._host.visibility() }),
      eventsTappable: () => this._host.eventsTappable(),
      dayButtons: () => this._host.dayAddButtons(),
      connected: () => this._host.isConnected(),
      headed: () => Config.resolveToolbar(this._host.config()).show,
      counts: (events, start, days) => this._host.countDays(events, start, days),
      todosIn: () => this._host.todosIn(),
      todosSay: (start, days) => this._host.daysTodosSay(start, days),
      rightToLeft: () => this._host.cardRightToLeft(),
      arrives: () => this._host.viewArrives(),
      atRest: (run) => this._host.atRest(run),
      onceIn: this._host.onceIn,
      enterDay: (day, cell) => this._host.pressMonthCell(day, cell, true),
      armDay: (cell) => this._host.setSpaceArmedOn(cell),
      listEvents: (events, title, from, anchor) =>
        this._host.openEventsPanel(events, title, from, anchor),
      turnYear: (by, glides) => this.turnYear(by, glides),
      openMonth: () => this._host.monthOpener(),
      showCalendars: () => this._host.showEveryCalendar(),
      // Read off the card, which may be drawn before its observer has said a width.
      widthPx: () => this._host.calendarPx() || null,
      cardPx: () => this._host.cardPx() || null,
      fills: () => this._host.yearFills(),
      dark: () => this._host.panelsDark(),
      root: () => this._host.shadowRoot(),
      requestUpdate: () => this._host.requestUpdate(),
      renamed: () => this._rename(),
    });
    if (this._toDay) this._view.showDay(this._toDay);
    this._toDay = undefined;
  }

  /** What stands in the card's body. */
  drawYear(): TemplateResult {
    const language = this._host.effectiveLanguage();
    const hass = this._host.safeHass();
    if (this._view) return this._view.draw();
    if (!this._failed) return Render.renderCardContent('loading', language, hass);
    const retry = () => {
      this._failed = false;
      this._host.requestUpdate();
    };
    return Render.renderFetchErrorNotice(
      [{ key: 'year', names: [YEAR_FILE], retry }],
      language,
      hass,
    );
  }

  /** Whether the year is a list of dates here. */
  get yearDrawsDates(): boolean {
    return this._view?.drawsDates === true;
  }

  /**
   * The most the card takes by itself while the year scrolls in it, a list of dates or the months of a
   * Planner: the years go on for many screens. Undefined where its height is given or its author's.
   */
  get yearMost(): string | undefined {
    if (!this._view?.scrollsDown || this._host.yearFills()) return undefined;
    const config = this._host.config();
    const size = ViewConfig.resolveCardSize(config, 'year');
    if (size.max !== 'none' || config.max_height !== 'none') return undefined;
    // The Planner takes the height of its twelve months where the screen has it.
    if (!this.yearDrawsDates) return drawnLength(SCREEN_ROOM);
    return drawnLength(roomHeight(size, Config.asksForToolbar(config)));
  }

  /** The card's height where the dashboard's panel gives it the screen, unless its author wrote one. */
  get yearPanelHeight(): string | undefined {
    if (!this._host.inPanelView() || this._host.holdsSectionsSlot()) return undefined;
    const config = this._host.config();
    const { height } = ViewConfig.resolveCardSize(config, 'year');
    return height === 'auto' && config.height === 'auto' ? PANEL_HEIGHT : undefined;
  }

  /** The height a panel view gives the year, the most it takes by itself, and what it would beyond that. */
  get yearSize(): { readonly panel?: string; readonly most?: string; readonly cut: number } {
    return { panel: this.yearPanelHeight, most: this.yearMost, cut: this._view?.cut ?? 0 };
  }

  /** Whether a finger scrolls the year sideways, so that no swipe turns it. */
  get yearScrollsSideways(): boolean {
    return this.yearShown && this._view?.scrollsSideways === true;
  }

  /** Whether the card itself is a narrow one for Year. */
  get yearNarrow(): boolean {
    return this._view?.narrow === true;
  }

  /** Whether the year is drawn as a grid of days, a press on which lists the day. */
  get yearHasDays(): boolean {
    return this.yearShown && this._view !== undefined && !this.yearDrawsDates;
  }

  /**
   * Everything the year holds, for the list of a day.
   *
   * @param filtered - Whether without what the calendar filter hides
   * @returns The events
   */
  yearEvents(filtered = true): Types.CalendarEventData[] {
    return this._view?.everything(filtered) ?? [];
  }

  /**
   * What the year holds of some days, which may not be all there is.
   *
   * @param from - The first day
   * @param until - The day after the last
   * @returns It, before the card reads it
   */
  yearHolds(from: Date, until: Date): Types.CalendarEventData[] {
    return this._view?.heldIn(from, until) ?? [];
  }

  /** The cell of a day in a year drawn as a grid, where focus comes back to. */
  yearCell(day: Date): HTMLElement | undefined {
    return this._view?.cellOf(day);
  }

  /** Focuses the day under a press on a trip or a mark. */
  yearFocusUnder(pressed: Element, at: Pick<MouseEvent, 'clientX' | 'clientY'>): void {
    this._view?.focusUnder(pressed, at);
  }

  /**
   * How many months stand side by side in Month Columns, and how many could.
   *
   * @param months - The number asked for, as `year.month_columns.months` has it
   * @returns Both, or undefined before the file is here
   */
  yearMonths(months: unknown): { readonly count: number; readonly most: number } | undefined {
    return this._view?.monthsSideBySide(months);
  }

  /** After a render: what the year reads of what was drawn. */
  yearDrawn(): void {
    if (this._shown) this._view?.updated();
  }

  /** Whether the year is about to be drawn once more in the size it read, and stands only then. */
  get yearDrawsAgain(): boolean {
    return this._shown && this._view?.drawsAgain === true;
  }

  /** The card is another size. */
  yearResized(): void {
    if (this._shown) this._host.atRest(() => this._view?.resized());
  }

  //---------------------------------------------------------------------------
  // THE TOOLBAR
  //---------------------------------------------------------------------------

  /** The heading's words as they are drawn, and whether in their short form. */
  private readonly _words: Toolbar.HeadingWords = {};
  private _isShort = false;

  /**
   * Names the months a scroll came to, in the heading's words alone: what it is called besides, and what
   * is read out, follow with the draw once it rests.
   */
  private _rename(): void {
    const name = this._view?.heading;
    if (name) this._words.say?.(this._isShort ? name.short : name.full);
  }

  /**
   * The toolbar's heading while Year shows: its months, or its years alone where the row is narrow.
   *
   * @param short - Whether the row has no room for the months
   * @returns The heading
   */
  yearHeading(short: boolean): Toolbar.MonthHeading {
    const language = this._host.effectiveLanguage();
    const now = { text: String(Zone.year(new Date())), month: true };
    const said = this._view?.said;
    const name = this._view?.heading ?? { full: [now], short: [now], range: now.text };
    this._isShort = short;
    return {
      text: short ? name.short : name.full,
      words: this._words,
      ...(short && { spoken: Paging.monthHeadingText(name.full) }),
      reserve: [],
      full: [name.full],
      short,
      shorter: [[name.short], [name.short]],
      range: name.range,
      ...(said && { said: Paging.rangeLabel(said, language, new Date()) }),
      languageMark: TextDirection.languageMark(language, this._host.safeHass()),
    };
  }

  /**
   * ‹ › and home while Year shows, a year at a time. ‹ and › say what they lead to.
   *
   * @param nav - What the page has
   * @returns The same, for Year
   */
  yearNavigation(nav: Toolbar.DateNavigation): Toolbar.DateNavigation {
    const language = this._host.effectiveLanguage();
    const words = Localize.getTranslations(language);
    const mark = TextDirection.languageMark(language, this._host.safeHass());
    const waiting = this._view?.turnsWaiting ?? 0;
    const leadsTo = (word: string, by: -1 | 1) => {
      const count = waiting * by;
      const times = count > 1 ? ` ×${count}` : '';
      const loading = words.loading.replace(/\s*(\.{3}|…)$/, '');
      const to = count > 0 ? loading : this._view?.beside(by);
      return to && TextDirection.inLanguageDirection(`${word}${times}: ${to}`, mark);
    };
    return {
      ...nav,
      previousName: leadsTo(words.datePickerPrevious, -1) ?? nav.previousName,
      nextName: leadsTo(words.datePickerNext, 1) ?? nav.nextName,
      homeName: Paging.todayWord(language),
      homeConfirming: undefined,
      // Before the file is here there is no year to turn.
      inert: nav.inert || !this._view,
      ends: { previous: this._view?.leadsOn(-1) === false, next: this._view?.leadsOn(1) === false },
      waits: { previous: waiting < 0, next: waiting > 0 },
      onPrevious: () => this.turnYear(-1),
      onHome: (keyboard) => {
        if (this._host.isBeingEdited()) return;
        this._slide(() => this._view?.showDay(new Date(), true));
        if (keyboard) this._view?.focusToday();
      },
      onNext: () => this.turnYear(1),
    };
  }

  /** The day the date picker opens on, or undefined before the file is here. */
  get yearDay(): Date | undefined {
    return this._view?.day;
  }

  /** Shows the year that holds a day picked. */
  showYearOf(day: Date): void {
    this._slide(() => this._view?.pickDay(day));
  }

  /**
   * Has the year that holds a day shown, with the day in view, as on the way back from a day. Before
   * the file is here the day is kept for it.
   *
   * @param day - Any moment of the day
   */
  yearToDay(day: Date): void {
    if (this._view) this._view.showDay(day);
    else this._toDay = day;
  }

  /**
   * The same on the way back from a month.
   *
   * @param first - Any day of the month, or undefined where the year stands as it did
   */
  yearFromMonth(first: Date | undefined): void {
    if (this._view) this._view.comesBack(first);
    else if (first) this._toDay = first;
  }

  /** Whether a month's name may still come into the year drawn, which is a list of dates. */
  get yearLoadsDates(): boolean {
    return this._shown && this._view?.loadsDates === true;
  }

  /**
   * The day a viewer went to in the year, by scrolling or turning it, for another layout to go on
   * from; null where nobody did since it was last brought to a day.
   */
  get yearDayRead(): Date | null {
    return this._view?.dayRead ?? null;
  }

  /**
   * A day opens over the year.
   *
   * @param from - What was pressed in it, or undefined where the day opens from elsewhere
   */
  yearOpensDay(from: HTMLElement | undefined): void {
    this._view?.opensDay(from);
  }

  /**
   * What takes focus as the card comes back to the year from a day.
   *
   * @param day - The day
   * @returns The control, or undefined where the year has none of its own for it
   */
  yearControlFor(day: Date): HTMLElement | undefined {
    return this._view?.controlFor(day);
  }

  /** The name of a month in the year drawn, which opens it, or undefined where it draws none. */
  yearNameOf(first: Date): HTMLElement | undefined {
    return this._view?.nameOf(first);
  }

  /**
   * Shows the next year or the one before.
   *
   * @param direction - `-1` for back, `1` for forward
   * @param slides - Whether it slides in; a swipe has a motion of its own
   * @returns Whether there was a year to turn
   */
  turnYear(direction: -1 | 1, slides = true): boolean {
    if (!this._view || this._host.isBeingEdited()) return false;
    if (this._view.turn(direction, slides) && slides) this._arrive(direction);
    return true;
  }

  /** Whether another year is on screen than the one holding today, for the reset button. */
  get yearAway(): boolean {
    return this._shown && this._view?.away === true;
  }

  /**
   * Back to the year holding today, for a reset.
   *
   * @param asked - Whether somebody asked for it, or the card does it by itself (`YearView.goHome`)
   */
  resetYear(asked = true): void {
    this._toDay = undefined;
    this._view?.goHome(asked);
  }

  private _slide(show: () => number | undefined): void {
    if (this._host.isBeingEdited()) return;
    const by = show();
    if (by) this._arrive(by);
  }

  /** Has the year asked for slide in from the side it comes from, as a page does: a list from below or above. */
  private _arrive(by: number): void {
    const down = this.yearDrawsDates;
    this._host.setSwipeArrival({
      page: this._host.pageRequested(),
      from: by > 0 !== (!down && this._host.cardRightToLeft()) ? 1 : -1,
      step: true,
      down,
    });
  }

  //---------------------------------------------------------------------------
  // ITS EVENTS
  //---------------------------------------------------------------------------

  get yearLoads(): boolean {
    return this.yearShown && (this._view?.loading ?? !this._failed);
  }

  /** The calendars the year is missing. */
  get yearFailures(): ReadonlyArray<string> {
    return this._view?.failed ?? [];
  }

  /** What may be said of a day that lists nothing, by its own year's calendars; undefined before the file is here. */
  yearDayAnswers(day: Date): ReturnType<InstanceType<Year['YearView']>['dayAnswers']> | undefined {
    return this._view?.dayAnswers(day);
  }

  retryYear(): void {
    this._view?.retry();
  }

  /** Asks for the year again, for a press on refresh. */
  refreshYear(): void {
    if (this._shown) this._view?.refresh();
  }

  /**
   * A calendar was written to, or changed live.
   *
   * @param written - The calendars a write touched
   */
  yearChanged(written?: ReadonlyArray<string>): void {
    if (this._shown) this._view?.changed(written);
  }

  /** The page went to the background. */
  restYear(): void {
    if (this._shown) this._view?.rest();
  }
}
