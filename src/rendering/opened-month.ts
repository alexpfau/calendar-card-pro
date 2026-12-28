/**
 * A month opened out of Year by its name: Month, visited over the year it was opened from, which
 * waits behind it as a view waits behind an opened day (`opened-day.ts`). It has the same way back,
 * and a day opened in it goes back to it first.
 *
 * A visit is no choice of layout: the device goes on remembering Year, so a reload, another
 * configuration and the start of editing all find the year. It ends with the way back, with Year or
 * another view picked in the switcher, and with a reset.
 */

import type { TemplateResult } from 'lit';

import type { MonthController } from './month-controller';
import { OwedStep, type OwedStepHost } from './owed-step';
import type { PagesController } from './pages-controller';
import type { StepPlace } from './swipe-controller';
import type { SwitcherController } from './switcher-controller';
import {
  type Opened,
  type WayBackForm,
  hearEscape,
  ignoreEscape,
  leaveOnEscape,
  renderWayBack,
} from './way-back';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { type HistoryDay, dayHistory } from '../interaction/day-history';
import * as Logger from '../utils/logger';
import * as Paging from '../utils/paging';
import { focusOn, guardPress } from '../utils/press-focus';

/** What a visited month asks of the card. */
export interface OpenedMonthHost extends OwedStepHost {
  config(): Types.Config;
  /** Closes the day open in the month, going nowhere; the browser's Forward may bring it back. */
  closeOpenedDay(): void;
  /** Draws the page asked for at once, with what the year holds of it, while its events are on their way. */
  drawAhead(): void;
  fitConfig(): Types.Config;
  haString(key: string): string | undefined;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  layoutDrawn(): ViewConfig.ColumnFit;
  layoutView(): Types.EffectiveView;
  measuredWidthPx(): number | null;
  /** A day of the month Month is on. */
  monthShown(): Date;
  reconcileDock(switchingView: boolean): void;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestedView(): Types.EffectiveView;
  requestUpdate(): void;
  setLayoutDrawn(fit: ViewConfig.ColumnFit): void;
  settleShown(): void;
  viewChoice(): Types.EffectiveView | null;
  setViewChoice(choice: Types.EffectiveView | null): void;
  /** Whether the year is drawn once more before it stands where it stays. */
  yearDrawsAgain(): boolean;
  /** What the switcher calls Year. */
  yearName(): string;
  /** The name of a month in the year drawn, which opens it. */
  yearNameOf(first: Date): HTMLElement | undefined;
  yearToDay(day: Date): void;
}

/** One card's visited month. */
export class OpenedMonthController {
  constructor(
    private readonly _host: OpenedMonthHost,
    private readonly _pages: PagesController,
    private readonly _month: MonthController,
    private readonly _switcher: SwitcherController,
  ) {}

  /** What waits behind: this device's layout, the page the other views are on, and Year's place. */
  private _behind: {
    readonly choice: Types.EffectiveView | null;
    readonly page: string | null;
    readonly first: Date;
    readonly top: number;
    readonly left: number;
    /** The page the month opened on. */
    opened: string | null;
  } | null = null;

  /** The month visited last, which the browser's Forward opens again. */
  private _last: Date | null = null;

  /** The step into the month or back out of it, still to be played once that is drawn and measured. */
  private readonly _step = new OwedStep(this._host);

  /** Where the year settled around a month's name last: Forward opens the month from there again. */
  private _cameFrom: StepPlace | null = null;

  /** The month whose name takes focus once the year is drawn, and where the year stood. */
  private _focus: {
    readonly first: Date;
    readonly ring: boolean;
    readonly at?: { readonly top: number; readonly left: number };
  } | null = null;

  /** Ends the guard against what the press that opened or left the month still sends. */
  private _unguard?: () => void;

  /** The address of the page the month was opened on. */
  private _at = '';

  private readonly _opened: Opened = { leave: (keyboard) => this.leaveMonth(keyboard) };

  /** This card's visit, to the browser's history, where it is a level as an opened day is one. */
  private readonly _inHistory: HistoryDay = {
    isConnected: () => this._host.isConnected(),
    showAgain: () => {
      if (!this._behind && this._last && this._host.layoutView() === 'year') {
        this._open(this._last, false, this._cameFrom);
        this._host.drawAhead();
      }
    },
    hide: () => {
      if (!this._behind) return;
      // The browser may have gone back past both.
      this._host.closeOpenedDay();
      if (this._host.isConnected()) this._leave(false);
      else this._putBack();
    },
  };

  /** Whether a month is visited. */
  get monthIsOpen(): boolean {
    return this._behind !== null;
  }

  /**
   * Opens a month of the year drawn.
   *
   * @param first - Its first day
   * @param keyboard - Whether a key opened it
   * @param from - Its name, which was pressed, or undefined where it opens from elsewhere
   */
  openMonth(first: Date, keyboard: boolean, from?: HTMLElement): void {
    if (this._host.isBeingEdited() || this._behind) return;
    this._open(first, keyboard, from ? this._host.stepPlace(from) : null);
    // First, so that Back leads to the year whatever becomes of the drawing.
    void dayHistory.opened(this._inHistory);
    this._host.drawAhead();
  }

  private _open(first: Date, keyboard: boolean, at: StepPlace | null): void {
    const area = this._area;
    this._step.askStep(true, at);
    this._behind = {
      choice: this._host.viewChoice(),
      page: this._pages.pageRequested,
      first,
      top: area?.scrollTop ?? 0,
      left: area?.scrollLeft ?? 0,
      opened: null,
    };
    this._at = location.pathname;
    this._focus = null;
    this._switcher.redraw(
      () => {
        this._host.setViewChoice(this._host.config().view === 'month' ? null : 'month');
        this._host.settleShown();
      },
      { fade: false },
    );
    this._pages.sayDates();
    this._pages.goToDay(first);
    this._behind.opened = this._pages.pageRequested;
    this._month.takeFocusOn(first);
    hearEscape(this._opened);
    this._guard(keyboard);
    Logger.debug(`Opened the month of ${Paging.pageKey(first)} over the year`);
  }

  /** What the press still sends must not act on what came up under it. */
  private _guard(keyboard: boolean): void {
    this._unguard?.();
    this._unguard = keyboard ? undefined : guardPress(this._host.renderRoot());
  }

  /**
   * Goes back to the year: where it stood, or, from another month, to that one.
   *
   * @param keyboard - Whether a key asked for it
   */
  leaveMonth(keyboard = false): void {
    if (this._leave(keyboard)) dayHistory.closed(this._inHistory);
  }

  /** Goes back, drawn first: what the browser's history owes for it is the caller's. */
  private _leave(keyboard: boolean): boolean {
    const behind = this._behind;
    if (!behind) return false;
    const { page, top, left } = behind;
    const shown = this._monthNow(behind);
    const stands = shown === behind.first;
    this._putBack();
    this._pages.sayDates();
    this._pages.goToPage(page === null ? null : Paging.pageStart(page));
    if (!stands) this._host.yearToDay(shown);
    this._focus = { first: shown, ring: keyboard, ...(stands && { at: { top, left } }) };
    this._step.askStep(false, null);
    this._guard(keyboard);
    this._host.requestUpdate();
    return true;
  }

  /** Lets go of the month, with the layout this device had before it, fitted to the card. */
  private _putBack(): void {
    const behind = this._behind;
    if (!behind) return;
    this._letGo();
    this._month.headingSelection = null;
    this._month.monthSelection = null;
    this._month.monthFocusDay = null;
    this._host.setViewChoice(behind.choice);
    this._host.settleShown();
    this._host.setLayoutDrawn(
      ViewConfig.resolveColumnFitIfPicked(
        this._host.requestedView(),
        this._host.fitConfig(),
        this._host.measuredWidthPx(),
        this._host.layoutDrawn(),
      ),
    );
    this._host.reconcileDock(true);
  }

  /** The month on screen: the one opened, unless another was turned to. */
  private _monthNow({ first, opened }: { first: Date; opened: string | null }): Date {
    // The coming weeks are of no month, so there it is the page that says so.
    const stands = this._month.monthStartsAtWeek
      ? this._pages.pageRequested === opened
      : this._month.monthHolds(first);
    return stands ? first : this._host.monthShown();
  }

  private _letGo(): void {
    if (this._behind) this._last = this._monthNow(this._behind);
    this._behind = null;
    this._step.dropStep();
    ignoreEscape(this._opened);
    this._unguard?.();
    this._unguard = undefined;
  }

  /**
   * Ends the visit with the year back behind it, going nowhere: a reset, To-dos and the start of
   * editing say what the card shows.
   */
  dropMonth(): void {
    this._putBack();
    this._isOver();
  }

  /** Ends the visit where something else says which layout the card is in. */
  forgetMonth(): void {
    if (this._behind) this._letGo();
    this._isOver();
  }

  /** One the browser went back from may still be come forward to; it is over now. */
  private _isOver(): void {
    dayHistory.closed(this._inHistory);
    this._last = this._focus = null;
  }

  /**
   * The way back.
   *
   * @param form - How it is drawn (`renderWayBack`)
   * @returns The button, or undefined while no month is visited
   */
  wayBack(form: WayBackForm): TemplateResult | undefined {
    if (!this._behind) return undefined;
    const back = this._host.haString('ui.common.back');
    return renderWayBack(this._opened, this._host.yearName(), form, back);
  }

  /**
   * Escape in the card, once nothing in it took the key.
   *
   * @param ev - A keydown bubbling to `ha-card`
   * @returns Whether it went back
   */
  handleMonthKey(ev: KeyboardEvent): boolean {
    return this._behind !== null && leaveOnEscape(ev, this._opened);
  }

  /** Plays the step owed, once the card has drawn and measured (`OwedStep.playStep`). */
  playStep(): void {
    this._step.playStep();
  }

  /** Puts focus on the month's name once the year is drawn. After every update. */
  monthUpdated(): void {
    if (this._behind) this._step.stepDrawn();
    const focus = this._focus;
    if (!focus || this._host.layoutView() !== 'year') return;
    const area = this._area;
    // The year's file may still be on its way, as after a while on another page.
    if (!area?.querySelector('.year') || this._host.yearDrawsAgain()) return;
    this._focus = null;
    if (focus.at) {
      area.scrollTop = focus.at.top;
      area.scrollLeft = focus.at.left;
    }
    const name = this._host.yearNameOf(focus.first);
    if (name && !focus.at) name.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    // Narrowed meanwhile, the year is a list of dates, whose months are no buttons.
    const root = this._host.renderRoot();
    const instead = [
      '.toolbar-month-button',
      '.view-switcher .selected, .view-switcher-pill',
      'ha-card',
    ]
      .map((each) => root?.querySelector<HTMLElement>(each))
      .find((each) => each);
    focusOn(name ?? instead ?? null, focus.ring);
    this._cameFrom = name ? this._step.settleAround(name) : null;
    this._step.stepDrawn();
  }

  /** Lets go of the page's keys as the card leaves it, as an opened day does. */
  monthDetached(): void {
    const kept = dayHistory.detached(this._inHistory);
    if (this._behind && !kept && location.pathname !== this._at) this.dropMonth();
    ignoreEscape(this._opened);
  }

  /** Hears the page's keys again, for a card put back with its month still open. */
  monthAttached(): void {
    dayHistory.attached(this._inHistory);
    if (this._behind) hearEscape(this._opened);
  }

  private get _area(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
  }
}
