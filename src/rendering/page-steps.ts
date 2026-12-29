/**
 * ‹ and › on a page of List or Summary that is higher than the room it scrolls in: they show the rest of
 * the page before they turn it, so that no day of it is passed over, and coming back shows its end first
 * (`step-scroll.ts`). It holds wherever such a list ends: with lanes or without, at full size, folded,
 * and where its limits count from a page's first day. Days that scroll on turn by themselves
 * (`days-run.ts`, `list-run.ts`), and a card as tall as its days turns as it always has.
 */

import { daySlotOn } from './activation';
import { rowKey } from './reading-place';
import { type StepDays, StepScroll, type Stepped, spansIn } from './step-scroll';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import * as Paging from '../utils/paging';

/** What the pages' steps ask of the card. */
export interface PageStepsHost {
  config(): Types.Config;
  dayIsOpen(): boolean;
  effectiveView(): Types.EffectiveView;
  holdsSectionsSlot(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  /** Whether a calendar of the page shown has still to answer. */
  pagePartial(): boolean;
  pageRequested(): string | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  /** Turns the page as an arrow does, and has it slide in. */
  slidePage(turn: () => void): void;
  /** The days were scrolled as by a hand, which what is read goes by. */
  stepRead(): void;
  turnWholePage(direction: -1 | 1): void;
}

/** A day of the list, in either of its forms: never one inside a lane. */
const DAYS = ':is(.content-container, .lane-matrix) > :is(.day-table, .lane-day)';

/** What of a day's rules is shown with it; the rest parts it from the day before. */
const LEADS = '.week-row-table, .month-separator-labeled';

/** What parts two days with a line. */
const RULES = '.separator, .week-separator, .month-separator';

/** Where what stands above a day ends. */
const PARTS = '.day-table, .lane-day, .lane-heads, .lane-week-number';

/** One card's pages, as ‹ and › go through them. */
export class PageSteps {
  constructor(private readonly _host: PageStepsHost) {}

  private readonly _scroll = new StepScroll(
    (area) => this._measure(area),
    () => this._forgetSaid(),
    (stepped) => {
      if (this._said && this._say(stepped)) this._host.requestUpdate();
    },
  );
  /** How many presses wait for the page asked for, less than 0 for those back. */
  private _owed = 0;
  /** Whether the last of those scrolls there, as an arrow's does and a swipe's doesn't. */
  private _slides = true;
  /** Whether the last turn put the list further on in the page at once, until asked (`takePut`). */
  private _wasPut = false;
  /** The page as last drawn or asked for, whose days a step holds. */
  private _page: string | null = null;
  /** The page turned to, and whether it is to open at its end. */
  private _turned: { readonly page: string | null; readonly atEnd: boolean } | null = null;
  /** The days a press brought into view, and on which page. */
  private _said: { readonly page: string | null; readonly days: Paging.PageRange } | null = null;

  /** Whether the list drawn may be higher than its room: something other than its days sets its height. */
  private get _isBound(): boolean {
    const host = this._host;
    if (host.effectiveView() !== 'list' || host.dayIsOpen()) return false;
    if (host.holdsSectionsSlot()) return true;
    const config = host.config();
    const own = ViewConfig.resolveEffectiveConfig(config, 'list');
    return [ViewConfig.resolveCardSize(config, 'list'), ViewConfig.resolveCompactCardSize(config)]
      .concat({ height: own.height, max: own.max_height })
      .some(({ height, max }) => height !== 'auto' || max !== 'none');
  }

  private get _area(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  /** Whether the page is scrolled through by the arrows, so that what follows it lies under it. */
  get scrolls(): boolean {
    return this._isBound;
  }

  /** The days a press brought into view, for what is said of the page; none where it shows them all. */
  get said(): Paging.PageRange | null {
    return this._said?.page === this._host.pageRequested() ? this._said.days : null;
  }

  /**
   * Shows more of the page, or turns it at its end. Presses made while a page is on its way wait for it,
   * and one the other way takes the last of them back: what it holds is not known before.
   *
   * @param direction - `-1` for back, `1` for forward
   * @param slides - Whether the page is scrolled there, rather than being there at once
   * @returns Whether it does; false for a card that shows all of its page
   */
  turn(direction: -1 | 1, slides = true): boolean {
    this._wasPut = false;
    this._slides = slides;
    if (!this._isBound || this._host.isBeingEdited()) return false;
    if (this._owed !== 0 || this._isAway || this._turned) {
      this._owed += direction;
      return true;
    }
    const stepped = this._scroll.step(this._area, direction, slides);
    if (stepped) {
      this._wasPut = !slides;
      this._say(stepped);
      this._host.stepRead();
      this._host.requestUpdate();
      return true;
    }
    // What a calendar still to answer adds to the page would be passed over.
    if (this._host.pagePartial()) {
      this._owed = direction;
      return true;
    }
    this._said = null;
    this._scroll.leave();
    const was = this._host.pageRequested();
    this._host.turnWholePage(direction);
    const page = this._host.pageRequested();
    // One at hand is the card's at once, and drawn only with the next update.
    if (page !== was) this._turned = { page, atEnd: direction < 0 };
    return true;
  }

  /** Whether the list was put further on in its page since this was last asked, rather than scrolled there. */
  takePut(): boolean {
    const wasPut = this._wasPut;
    this._wasPut = false;
    return wasPut;
  }

  /** After every update, once the page's days stand where they go. */
  sync(): void {
    if (!this._isBound) {
      this.forget();
      return;
    }
    const page = this._host.pageRequested();
    // Another page's days are not looked for in this one, whoever asked for it.
    if (page !== this._page) this._scroll.letGo();
    this._page = page;
    const turned = this._turned;
    if (turned && turned.page !== page) {
      this._turned = null;
      this._owed = 0;
    }
    const area = this._area;
    if (area && this._host.isConnected()) this._scroll.watch(area);
    if (this._isAway || !this._host.isConnected()) return;
    this._scroll.keep();
    if (this._turned && area) {
      // Until every calendar has answered its end moves on.
      if (!this._host.pagePartial()) this._turned = null;
      const seen = this._scroll.open(area, turned!.atEnd);
      if (seen && turned!.atEnd) this._host.stepRead();
      if (seen && this._say(seen)) this._host.requestUpdate();
    }
    if (this._owed === 0 || this._host.pagePartial()) return;
    const direction = this._owed > 0 ? 1 : -1;
    const left = this._owed - direction;
    this._owed = 0;
    this._host.slidePage(() => this.turn(direction, this._slides));
    this._owed += left;
    if (left !== 0) this._host.requestUpdate();
  }

  /**
   * Scrolls the page back to its first day, as an arrow would: one pressed meanwhile goes on from there.
   *
   * @returns Whether it does; false for a card that shows all of its page
   */
  toStart(): boolean {
    return this._isBound && this._scroll.toStart(this._area);
  }

  /** Forgets every press: the card goes somewhere else, or draws something else. */
  forget(): void {
    this._owed = 0;
    this._turned = null;
    this._scroll.leave();
    this._forgetSaid();
  }

  /** Whether the page asked for is still to come. */
  private get _isAway(): boolean {
    return this._host.pageRequested() !== this._host.pageShown();
  }

  /** The list was scrolled on by hand, so what was said is no longer what is in view. */
  private _forgetSaid(): void {
    if (!this._said) return;
    this._said = null;
    this._host.requestUpdate();
  }

  /** Notes what is in view, and says whether that is anything else than before. */
  private _say({ first, last }: Stepped): boolean {
    const page = this._host.pageRequested();
    const dates = this._days(this._area!).map(dateOf);
    // A list may have its latest day first.
    const [start, end] = [dates[first], dates[last]].sort((one, other) => +one - +other);
    const days = getCalendarDayDiff(start, end) + 1;
    const was = this.said;
    this._said = { page, days: { start, days } };
    return +start !== +(was?.start ?? NaN) || days !== was?.days;
  }

  private _days(area: HTMLElement): HTMLElement[] {
    return [...area.querySelectorAll<HTMLElement>(DAYS)];
  }

  private _measure(area: HTMLElement): StepDays {
    const span = spansIn(area);
    const days = this._days(area).map((day) => {
      let { from } = span(day);
      const above = day.previousElementSibling;
      // Under a lane's rule a day keeps the room it has under the lanes' names.
      if (day.matches('.lane-day') && above?.matches(RULES)) from = span(above).to;
      for (let lead = above; lead && !lead.matches(PARTS); lead = lead.previousElementSibling) {
        if (lead.matches(LEADS)) ({ from } = span(lead));
      }
      return {
        key: getLocalDateKey(dateOf(day)),
        from,
        to: span(day).to,
        rows: () =>
          day instanceof HTMLTableElement
            ? [...day.rows]
                .filter((row) => !row.matches('.event-gap-row'))
                .map((row) => ({ ...span(row), key: rowKey(row) }))
            : [],
      };
    });
    return {
      days,
      top: computedPx(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY)),
      bySteps: ViewConfig.summaryLines(this._host.config()) !== undefined,
    };
  }
}

const dateOf = (day: Element): Date => {
  const slot = daySlotOn(day);
  return new Date(slot?.kind === 'day' ? slot.timestamp : NaN);
};
