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
import type { PagesController } from './pages-controller';
import type { SwitcherController } from './switcher-controller';
import type { VisitIntent } from './visit-fence';
import {
  type Opened,
  type WayBackForm,
  hearEscape,
  ignoreEscape,
  leaveOnEscape,
  renderWayBack,
} from './way-back';
import type { NativeYearRoute, YearRoute } from './year-aperture';
import type { YearController } from './year-controller';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { type HistoryDay, type HistoryVisit, dayHistory } from '../interaction/day-history';
import { SCREEN_ROOM, drawnLength } from '../utils/events-room';
import { deepActiveElement } from '../utils/focus';
import * as Logger from '../utils/logger';
import { scrollBehind } from '../utils/page-scroll';
import * as Paging from '../utils/paging';
import { focusOn, guardPress } from '../utils/press-focus';

/**
 * The least a visited month is tall, in pixels, though its year be lower, as on a low screen: what a month
 * without a toolbar has by itself (`UI.MONTH_CARD_HEIGHT`), whose days show three events.
 */
const LEAST_HEIGHT = 632;
const PREPARE_FOR = 120;

/** What says that somebody goes on. */
const GOES_ON = ['pointerdown', 'touchmove', 'wheel', 'keydown'];

/** Whether the middle of an element is on the screen. */
function isOnScreen(element: Element): boolean {
  const { top, bottom } = element.getBoundingClientRect();
  const middle = (top + bottom) / 2;
  return middle >= 0 && middle <= window.innerHeight;
}

/** How far an element reaches out of a box that scrolls, up or down. */
function outside(box: Element, element: Element): number {
  const [port, own] = [box.getBoundingClientRect(), element.getBoundingClientRect()];
  if (own.top < port.top) return own.top - port.top;
  return Math.max(0, Math.min(own.bottom - port.bottom, own.top - port.top));
}

/**
 * Scrolls what an element is in, as far as the events area and never the page, until it shows.
 *
 * @param area - The events area
 * @param element - The element
 */
function bringInto(area: Element, element: Element): void {
  for (let box = element.parentElement; box; box = box === area ? null : box.parentElement) {
    if (getComputedStyle(box).overflowY === 'visible') continue;
    box.scrollTop += outside(box, element);
    const [port, own] = [box.getBoundingClientRect(), element.getBoundingClientRect()];
    if (own.left < port.left) box.scrollLeft += own.left - port.left;
    else if (own.right > port.right) box.scrollLeft += own.right - port.right;
  }
}

/** What a visited month asks of the card. */
export interface OpenedMonthHost {
  config(): Types.Config;
  /** Closes the day open in the month, going nowhere; the browser's Forward may bring it back. */
  closeOpenedDay(): void;
  dayIsOpen(): boolean;
  openedDayHistory(): HistoryDay;
  stageHistoryVisit(visit: HistoryVisit, run: VisitIntent): void;
  requestYearRoute(route: YearRoute, eligible: boolean): void;
  /** Draws the page asked for at once, with what the year holds of it, while its events are on their way. */
  drawAhead(): void;
  effectiveLanguage(): string;
  fitConfig(): Types.Config;
  /** Lets go of the year route the month was opened by (`YearAperture`). */
  forgetGap(): void;
  haString(key: string): string | undefined;
  holdsSectionsSlot(): boolean;
  yearSize(): YearController['yearSize'];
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
  /** Whether the year is a list of dates, which goes back to its place by itself. */
  yearDrawsDates(): boolean;
  /** Whether a month's name may still come into the year, a list of dates that waits for a calendar. */
  yearLoadsDates(): boolean;
  /** The name of a month in the year drawn, which opens it. */
  yearNameOf(first: Date): HTMLElement | undefined;
  /** Has the year shown with a month in view, or as it stood where none is given. */
  yearFromMonth(first: Date | undefined): void;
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
    /** How tall the year is by itself, or null where the card's height is not its content's. */
    readonly height: number | null;
    /** The page the month opened on. */
    opened: string | null;
  } | null = null;

  /** The month visited last, which the browser's Forward opens again. */
  private _last: Date | null = null;

  private _route = {};

  /** The month whose name takes focus once the year is drawn, and where the year stood. */
  private _focus: {
    readonly first: Date;
    readonly ring: boolean;
    readonly at?: { readonly top: number; readonly left: number };
    /** Where the card stood on the page. */
    readonly cardTop?: number;
    /** What has it until the name is drawn, which a list of dates may only be once a calendar answers. */
    readonly meanwhile?: HTMLElement | null;
  } | null = null;

  /** Stops hearing whether somebody goes on while the name is still to come. */
  private _unheard?: () => void;

  /** Ends the guard against what the press that opened or left the month still sends. */
  private _unguard?: () => void;

  /** The address of the page the month was opened on. */
  private _at = '';

  private readonly _opened: Opened = { leave: (keyboard) => this.leaveMonth(keyboard) };

  /** This card's visit, to the browser's history, where it is a level as an opened day is one. */
  readonly inHistory: HistoryDay = {
    isConnected: () => this._host.isConnected(),
    showAgain: (visit) => {
      const show = (visit?: HistoryVisit) => {
        if (!this._behind && this._last && this._host.layoutView() === 'year') {
          const settles =
            !visit || (!!visit.after && !visit.after.includes(this._host.openedDayHistory()));
          this._open(this._last, false, settles, visit?.began);
          this._host.drawAhead();
        }
      };
      if (visit) this._host.stageHistoryVisit(visit, show);
      else show();
    },
    hide: (_asked, visit) => {
      const hide = (visit?: HistoryVisit) => {
        if (!this._behind) return;
        const skips =
          this._host.dayIsOpen() || visit?.before.includes(this._host.openedDayHistory());
        if (this._host.isConnected())
          this._leave(false, !skips && (!visit || !!visit.after), visit?.began, true);
        else {
          this._host.closeOpenedDay();
          this._putBack();
        }
      };
      if (visit) this._host.stageHistoryVisit(visit, hide);
      else hide();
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
    this._route = {};
    this._open(first, keyboard, true, performance.now(), from);
    // First, so that Back leads to the year whatever becomes of the drawing.
    void dayHistory.opened(this.inHistory);
    this._host.drawAhead();
  }

  private _open(
    first: Date,
    keyboard: boolean,
    settles: boolean,
    began = performance.now(),
    name?: HTMLElement,
  ): void {
    const area = this._area;
    this._host.requestYearRoute(
      { into: true, date: first, visit: this._route, deadline: began + PREPARE_FOR, name },
      settles,
    );
    this._behind = {
      choice: this._host.viewChoice(),
      page: this._pages.pageRequested,
      first,
      top: area?.scrollTop ?? 0,
      left: area?.scrollLeft ?? 0,
      height: this._heightNow,
      opened: null,
    };
    this._at = location.pathname;
    this._forgetFocus();
    this._switcher.redraw(
      () => {
        this._host.setViewChoice(this._host.config().view === 'month' ? null : 'month');
        this._host.settleShown();
      },
      { fade: false },
    );
    this._pages.sayDates();
    // Its first week on top among weeks too, where a day picked opens the page in step with home.
    this._pages.goToPage(first);
    this._behind.opened = this._pages.pageRequested;
    if (settles) this._month.takeFocusOn(first);
    hearEscape(this._opened);
    this._guard(keyboard);
    Logger.debug(`Opened the month of ${Paging.pageKey(first)} over the year`);
  }

  /**
   * The year's height without the screen's cap, where nothing but what the card draws says how tall it is
   * in either view. The cap goes by the window, which may be turned while the month is open.
   */
  private get _heightNow(): number | null {
    const host = this._host;
    const config = host.config();
    const isOwn = [
      ViewConfig.resolveCardSize(config, 'year'),
      ViewConfig.resolveCardSize(config, 'month', 'wide'),
      ViewConfig.resolveCardSize(config, 'month', 'narrow'),
    ].every(({ height, max }) => height === 'auto' && max === 'none');
    const card = this._card;
    if (!card?.offsetHeight || !isOwn || host.holdsSectionsSlot()) return null;
    return card.offsetHeight + host.yearSize().cut;
  }

  /**
   * What sizes the card of the visited month: its year's height in the window as it is now, as an opened
   * day has its view's, so a press never moves the dashboard. Undefined where the card's height is given,
   * which holds in both.
   *
   * @param onScreen - Whether the month scrolls inside the card, which then stays on the screen
   * @returns The declarations
   */
  monthSize(onScreen: boolean): Record<string, string> | undefined {
    const height = this._behind?.height;
    if (!height) return undefined;
    const { panel, most } = this._host.yearSize();
    if (panel !== undefined) return { height: panel };
    const px = `${Math.max(height, LEAST_HEIGHT)}px`;
    if (onScreen) return { height: px, 'max-height': most ?? drawnLength(SCREEN_ROOM) };
    return { height: px, ...(most && { 'max-height': most, 'min-height': `${LEAST_HEIGHT}px` }) };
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
    if (this._leave(keyboard)) dayHistory.closed(this.inHistory);
  }

  /** Goes back, drawn first: what the browser's history owes for it is the caller's. */
  private _leave(
    keyboard: boolean,
    moves = true,
    began = performance.now(),
    closeDay = false,
  ): boolean {
    const behind = this._behind;
    if (!behind) return false;
    const { page, top, left } = behind;
    const shown = this._monthNow(behind);
    const stands = shown === behind.first;
    const cardTop = this._card?.getBoundingClientRect().top;
    this._host.requestYearRoute(
      { into: false, date: shown, visit: this._route, deadline: began + PREPARE_FOR },
      moves && !this._host.dayIsOpen(),
    );
    if (closeDay) this._host.closeOpenedDay();
    this._putBack();
    this._pages.sayDates();
    this._pages.goToPage(page === null ? null : Paging.pageStart(page));
    this._host.yearFromMonth(stands ? undefined : shown);
    this._focus = { first: shown, ring: keyboard, cardTop, ...(stands && { at: { top, left } }) };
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
    this._host.forgetGap();
    dayHistory.closed(this.inHistory);
    this._last = null;
    this._forgetFocus();
  }

  /**
   * The way back, named after the year of the month it leads to.
   *
   * @param form - How it is drawn (`renderWayBack`)
   * @returns The button, or undefined while no month is visited
   */
  wayBack(form: WayBackForm): TemplateResult | undefined {
    if (!this._behind) return undefined;
    const back = this._host.haString('ui.common.back');
    const year = Paging.monthHeadingYear(
      this._monthNow(this._behind),
      this._host.effectiveLanguage(),
    );
    return renderWayBack(this._opened, year, form, back);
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

  /** The native endpoint the motion may use, after scroll restoration and fit. */
  yearRouteEndpoint(settled: boolean): NativeYearRoute | undefined {
    const view = this._host.layoutView();
    if (view === 'year') {
      const ready =
        settled &&
        !this._focus &&
        !this._host.yearDrawsAgain() &&
        !!this._area?.querySelector('.year');
      return { into: false, date: this._last ?? new Date(), visit: this._route, ready };
    }
    if (view === 'month' && this._behind && !this._host.dayIsOpen()) {
      const ready = settled && !!this._area?.querySelector('.month-container');
      return { into: true, date: this._monthNow(this._behind), visit: this._route, ready };
    }
    return undefined;
  }

  /**
   * Puts focus on the month's name once the year is drawn. After every update. Where the name may still
   * come, something else has it until then, or for good once somebody goes on from there.
   */
  monthUpdated(): void {
    const focus = this._focus;
    if (!focus) return;
    const { meanwhile, at } = focus;
    const goesOn = meanwhile?.isConnected && deepActiveElement() !== meanwhile;
    if (this._host.layoutView() !== 'year' || goesOn) {
      if (meanwhile !== undefined) this._forgetFocus();
      return;
    }
    const area = this._area;
    // The year's file may still be on its way, as after a while on another page.
    if (!area?.querySelector('.year')) {
      this._focus = { ...focus, cardTop: undefined };
      return;
    }
    if (this._host.yearDrawsAgain()) return;
    if (meanwhile === undefined) this._keepPage(focus.cardTop);
    const name = this._host.yearNameOf(focus.first);
    if (!name && this._host.yearLoadsDates()) {
      if (meanwhile === undefined) {
        this._focus = { ...focus, meanwhile: this._instead };
        focusOn(this._instead, focus.ring);
        this._hearOn();
      }
      return;
    }
    this._forgetFocus();
    // A list of dates went back by its rows, which may stand elsewhere by now.
    const isPlaced = this._host.yearDrawsDates();
    if (at && !isPlaced) {
      area.scrollTop = at.top;
      area.scrollLeft = at.left;
    }
    // The page moves as the step back is taken and never for an answer that comes later.
    if (name && meanwhile !== undefined) area.scrollTop += outside(area, name);
    else if (name && (!at || isPlaced)) {
      bringInto(area, name);
    }
    // A key's focus has to be seen, and the page does not move for it.
    const target = name && focus.ring && !isOnScreen(name) ? this._shownInstead(name) : name;
    focusOn(target ?? this._instead, focus.ring);
  }

  /**
   * Puts the card back where it stood on the page. Chromium lays the page out as the month's focused
   * control goes, before the year is in: a card as tall as its content is empty then, and a page too
   * short to stay scrolled goes up.
   */
  private _keepPage(cardTop: number | undefined): void {
    const card = this._card;
    if (!card || cardTop === undefined) return;
    const by = card.getBoundingClientRect().top - cardTop;
    if (Math.abs(by) >= 1) scrollBehind(card, by);
  }

  /** What takes a key's focus where a name is off the screen: the first of the others that is on it. */
  private _shownInstead(name: HTMLElement): HTMLElement {
    return this._others.find(isOnScreen) ?? name;
  }

  /** What takes focus where the year has no name for it: it may be a list of dates with nothing in it. */
  private get _instead(): HTMLElement | null {
    return this._others[0] ?? null;
  }

  private get _others(): HTMLElement[] {
    const root = this._host.renderRoot();
    const those = [
      '.toolbar-month-button',
      '.view-switcher .selected, .view-switcher-pill',
      'ha-card',
    ].map((each) => root?.querySelector<HTMLElement>(each));
    return those.filter((each): each is HTMLElement => !!each);
  }

  /** Lets the name go without focus once somebody presses, scrolls or types, on the card or beside it. */
  private _hearOn(): void {
    const goOn = () => this._forgetFocus();
    const options = { capture: true, passive: true };
    for (const each of GOES_ON) window.addEventListener(each, goOn, options);
    // By the scroll bar too, but not as the page gives way to a year still empty, which it does first.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => document.addEventListener('scroll', goOn, options));
    });
    this._unheard = () => {
      cancelAnimationFrame(frame);
      for (const each of GOES_ON) window.removeEventListener(each, goOn, options);
      document.removeEventListener('scroll', goOn, options);
    };
  }

  private _forgetFocus(): void {
    this._focus = null;
    this._unheard?.();
    this._unheard = undefined;
  }

  /** Lets go of the page's keys as the card leaves it, as an opened day does. */
  monthDetached(): void {
    const kept = dayHistory.detached(this.inHistory);
    if (this._behind && !kept && location.pathname !== this._at) this.dropMonth();
    if (this._focus?.meanwhile !== undefined) this._forgetFocus();
    ignoreEscape(this._opened);
  }

  /** Hears the page's keys again, for a card put back with its month still open. */
  monthAttached(): void {
    dayHistory.attached(this.inHistory);
    if (this._behind) hearEscape(this._opened);
  }

  private get _area(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  private get _card(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('ha-card') ?? null;
  }
}
