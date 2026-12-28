/**
 * Agenda's Summary as it fills a height it is given and scrolls on through the days without an end
 * (`agenda.summary.scroll`): which days are drawn around the one being read, where ‹, › and Today lead,
 * and how the card's page follows the reader.
 *
 * The days are `list-days.ts`'s, as List's endless columns have them, and what scrolls them, keeping
 * what a reader sees where it is, is the Day List's (`month-days.ts`). A day looks as it does on a page
 * (`summary.ts`), and `summary-controller.ts` lays out those drawn before this places them.
 */

import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type * as Activation from './activation';
import { PANEL_HEIGHT } from './columns-fit';
import type { FadePins } from './edge-fade';
import { dayKey, renderNote } from './list-columns';
import { type KnownDays, ListDays, type ListDaysHost, RUN_LOADS, type RunEdge } from './list-days';
import { MonthDays, READ } from './month-days';
import { gatherPage } from './months-held';
import { listDayLead, renderDay } from './render';
import { type SummaryDays, summaryDates } from './summary';
import { FOCUSABLE, veil } from './veil';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { addDays, getCalendarDayDiff, getLocalDateKey } from '../utils/dates';
import * as Helpers from '../utils/helpers';
import * as Paging from '../utils/paging';

/** What the run asks of the card. */
export interface SummaryRunHost extends ListDaysHost {
  /** Makes a day the start of the card's page without turning to it (`PagesController.adoptPage`). */
  adoptPage(day: Date): boolean;
  config(): Types.Config;
  dayIsOpen(): boolean;
  effectiveView(): Types.EffectiveView;
  /** Whether the filter or a visibility condition keeps all of an entry's events off the card. */
  entryHidden(entry: Types.EntityConfig): boolean;
  focusedInCard(): Element | null;
  holdsSectionsSlot(): boolean;
  inPanelView(): boolean;
  isBeingEdited(): boolean;
  isInitialLoad(): boolean;
  /** Leaves the dates a scroll came to unsaid. */
  leaveDatesUnsaid(): void;
  loadPage(): void;
  pageRequested(): string | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  /** Whether the card has the arrows, so that a reader finds the way back. */
  wantsNavigation(): boolean;
}

/** How much is drawn and held, by how many days are in view. */
const RUN = {
  /** How many times those in view are drawn on either side of them, and how few may be left. */
  beyond: 1.5,
  spare: 0.75,
  /** How many are loaded past them, the way a reader goes and the other, and from where on let go of. */
  onward: 2,
  behind: 1,
  kept: 3,
  /** How many are taken to be in view until they were counted, and the least. */
  first: 16,
  least: 4,
} as const;

/** The least height the days can be scrolled in, in pixels: about one of them. */
const LEAST_PX = 24;

/** Set on the events area while more days come, so that a finger's scroll stays in it at its end. */
const GOES_ON = 'data-goes-on';

/** What is drawn of the run. */
interface Drawn {
  readonly known: KnownDays;
  /** The first day drawn, by its place among those known, and the one after the last. */
  readonly from: number;
  readonly until: number;
  /** The day at the top as the days are drawn: the one read, or the next that has something. */
  readonly stands: string;
}

/** What the days are drawn with. */
export interface SummaryRunContext {
  readonly config: Types.Config;
  readonly language: string;
  readonly hass?: Types.Hass | null;
  readonly eventsTappable: boolean;
  readonly dayAdd?: Activation.DayAddButtons;
  readonly headingMonth?: Date;
  readonly summary: SummaryDays;
  readonly failed: (ids: ReadonlyArray<string>) => { names: string; retry: () => void };
}

const keyOf = (day: Date): string => getLocalDateKey(day);

/** One card's Summary where it scrolls on. */
export class SummaryRun {
  private readonly _days: ListDays;
  private readonly _list = new MonthDays({
    root: () => this._host.renderRoot(),
    parts: {
      box: '.content-container',
      days: ':scope > .summary-run > [data-day]',
      top: ':scope > :is(.week-row-table, .month-separator-labeled, .day-table)',
      name: 32,
    },
    read: (day) => this._readDay(day),
    before: (day, count) => this._daysBefore(day, count),
    settled: () => this._settled(),
    resized: () => this._host.requestUpdate(),
  });

  constructor(private readonly _host: SummaryRunHost) {
    this._days = new ListDays(_host);
  }

  /** The day being read, `YYYY-MM-DD`, which may have nothing on it, and the one ‹ › or Today go to. */
  private _read = '';
  private _going: string | null = null;
  /** Where the card put the reader last, by identity, and whether a scroll has read a day since. */
  private _put: object = {};
  private _byHand = false;
  private _moved = false;
  private _onward: -1 | 1 = 1;
  /** How many turns are still to come once their days are there. */
  private _owes = 0;
  /** The card's page as last followed, undefined before any, and the day it opened on then. */
  private _page: string | null | undefined;
  private _home = '';

  private _drawn: Drawn | null = null;
  /** The first day drawn and the last, by their dates, and how many are in view. */
  private _edges: readonly [string, string] | null = null;
  private _view: number = RUN.first;
  /** Whether more than those in view are drawn by now. */
  private _wide = false;
  private _widens?: ReturnType<typeof setTimeout>;
  /** The dates in view as the heading was last drawn with them. */
  private _said = '';
  /** Whether the days are drawn anew, so that what was read in another layout may still be brought here. */
  private _fresh = true;
  private _area: HTMLElement | null = null;
  /** What had focus among the days as they were about to be drawn. */
  private _focused: Element | null = null;
  /** The configuration whose height turned out to be none, and what hears that there is one. */
  private _boundless: Types.Config | null = null;
  private _hears: ResizeObserver | null = null;
  /** The days Tab goes through while it is among them, by their dates. */
  private _tabs: ReadonlySet<string> | null = null;

  //---------------------------------------------------------------------------
  // WHETHER IT RUNS
  //---------------------------------------------------------------------------

  /** Whether the Summary scrolls on: in a height it is given, unless its limits count from a page's first day. */
  get runs(): boolean {
    const host = this._host;
    const config = host.config();
    return (
      ViewConfig.summaryLines(config) !== undefined &&
      host.effectiveView() === 'list' &&
      !host.dayIsOpen() &&
      ViewConfig.listScroll((config.list as Types.SummaryBlock).summary_scroll) === 'auto' &&
      this._hasHeight(config) &&
      host.wantsNavigation() &&
      !ViewConfig.listCountsFromPage(
        ViewConfig.resolveEffectiveConfig(config, 'list'),
        (entry) => host.entryHidden(entry),
        host.isExpanded(),
      ) &&
      this._boundless !== config
    );
  }

  /** Whether the card or its events area has a height, whatever the days take. */
  private _hasHeight(config: Types.Config): boolean {
    return (
      this._host.holdsSectionsSlot() ||
      this._host.inPanelView() ||
      ViewConfig.resolveCardSize(config, 'list').height !== 'auto' ||
      ViewConfig.resolveEffectiveConfig(config, 'list').height !== 'auto'
    );
  }

  /** The card's height in a dashboard's panel where its author wrote none: the screen's. */
  get ownHeight(): string | undefined {
    const host = this._host;
    if (!host.inPanelView() || host.holdsSectionsSlot() || !this.runs) return undefined;
    const config = host.config();
    const { height } = ViewConfig.resolveEffectiveConfig(config, 'list');
    const isSized =
      height !== 'auto' || ViewConfig.resolveCardSize(config, 'list').height !== 'auto';
    return isSized ? undefined : PANEL_HEIGHT;
  }

  //---------------------------------------------------------------------------
  // WHERE THE READER IS
  //---------------------------------------------------------------------------

  /** The first day known from a date on, by its place among them, or how many there are. */
  private _indexOf(date: string): number {
    const days = this._drawn?.known.days ?? [];
    const at = days.findIndex((day) => dayKey(day) >= date);
    return at < 0 ? days.length : at;
  }

  private get _dayRead(): string {
    return this._going ?? this._read;
  }

  /** Whether the card stands where it opens. */
  get atStart(): boolean {
    return this._indexOf(this._dayRead) === this._indexOf(this._home);
  }

  /** The day a switch to another view carries, or null on the first. */
  scrolledDay(): Date | null {
    return this.atStart ? null : Paging.pageStart(this._dayRead);
  }

  /** The days in view, first to last, or null before any are. */
  get daysInView(): Paging.PageRange | null {
    const last = this._area && this._list.lastInView;
    if (!last) return null;
    // Where the card opens may have nothing, and the first day drawn is a later one.
    const start = Paging.pageStart(this._going ?? this._drawn!.stands);
    return { start, days: Math.max(1, getCalendarDayDiff(start, Paging.pageStart(last)) + 1) };
  }

  /** The days drawn. */
  get daysDrawn(): Types.EventsByDay[] | undefined {
    if (!this._drawn) return undefined;
    const { known, from, until } = this._drawn;
    return known.days.slice(from, until);
  }

  /** Every event the days known were made of. */
  get eventsHeld(): Types.CalendarEventData[] | undefined {
    return this._drawn ? this._days.heldEvents : undefined;
  }

  /** The same while they are still being listed. */
  get eventsKnown(): Types.CalendarEventData[] {
    return this._days.heldEvents ?? [];
  }

  /** The days that list what began before them, as a page's first does. */
  get starts(): ReadonlySet<string> {
    return new Set([this._home, this._days.from ?? this._home]);
  }

  /** The events a day was loaded with, where the card's page doesn't hold it. */
  eventsOn(day: Date): Types.CalendarEventData[] | undefined {
    const events = this._drawn && this._days.eventsOn(day);
    return events ? this._host.shownOf([...events]) : undefined;
  }

  /** A scroll came to a day at the top. */
  private _readDay(day: string): boolean {
    this._byHand = true;
    const { stands } = this._drawn ?? {};
    if (!stands || day === stands) return false;
    this._onward = day < stands ? -1 : 1;
    if (this._going === null) this._owes = 0;
    const month = this._read.slice(0, 7);
    this._read = day;
    this._drawn = { ...this._drawn!, stands: day };
    this._moved = true;
    if (this._area) this._say(this._area);
    if (!this._isEnough(this._indexOf(day)) || day.slice(0, 7) !== month) {
      this._host.requestUpdate();
    }
    return true;
  }

  private _daysBefore(day: string, count: number): { day: string; count: number } {
    const at = this._indexOf(day);
    const to = Math.max(0, at - count);
    const { days } = this._drawn!.known;
    return { day: days[to] ? dayKey(days[to]) : day, count: at - to };
  }

  private _settled(): void {
    const turned = this._going !== null;
    this._going = null;
    if (!turned) this._host.leaveDatesUnsaid();
    this._host.requestUpdate();
  }

  /** Puts a day at the top, everything filled anew around it. */
  private _startAt(day: string): void {
    this._days.startAt(day);
    this._read = day;
    this._going = null;
    this._put = {};
    this._byHand = this._moved = false;
    this._onward = 1;
    this._owes = 0;
    this._edges = null;
  }

  //---------------------------------------------------------------------------
  // WHAT IS DRAWN
  //---------------------------------------------------------------------------

  /** Whether enough days are drawn around one. */
  private _isEnough(at: number): boolean {
    if (!this._drawn) return false;
    const { known, from, until } = this._drawn;
    // A turn that waits takes a whole view more.
    const least = this._owes === 0 ? RUN.spare : RUN.beyond;
    const spare = this._wide ? least * this._view : 0;
    const after = known.days.length - (at + this._view);
    return at - from >= Math.min(spare, at) && until - (at + this._view) >= Math.min(spare, after);
  }

  /** Works out what to draw, by the card's page and the days known. */
  private _look(): Drawn {
    const host = this._host;
    const page = host.pageShown();
    const home = keyOf(host.homeWindowStart(new Date()));
    const turned = page === host.pageRequested() && page !== this._page;
    // Midnight takes a card along that stands at its start, and moves no other.
    const passed = page === null && home !== this._home && this._home !== '' && this.atStart;
    this._home = home;
    const first = page ?? home;
    if (this._page === undefined || passed || (turned && this._dayRead !== first)) {
      this._startAt(first);
      this._fresh = true;
    }
    if (turned || this._page === undefined) this._page = page;

    const known = this._days.daysAround(this._read);
    const { days } = known;
    this._drawn = { known, from: 0, until: 0, stands: this._read };
    const at = this._indexOf(this._read);
    const edges = this._edges?.map((date) => this._indexOf(date));
    if (edges) this._drawn = { ...this._drawn, from: edges[0], until: edges[1] + 1 };
    if (!edges || edges[1] >= days.length || !this._isEnough(at)) {
      const beyond = this._wide ? Math.ceil(RUN.beyond * this._view) : 0;
      this._drawn = {
        ...this._drawn,
        from: Math.max(0, at - beyond),
        until: Math.min(days.length, at + this._view + Math.max(1, beyond)),
      };
    }
    const { from, until } = this._drawn;
    this._edges = until > from ? [dayKey(days[from]), dayKey(days[until - 1])] : null;
    this._drawn = { ...this._drawn, stands: at < days.length ? dayKey(days[at]) : this._read };
    this._list.begins = from === 0 && known.before.edge !== 'more';
    return this._drawn;
  }

  /**
   * The days around the one being read, with what lies past them at either end.
   *
   * @param ring - Rings what a search picked among the days
   * @param context - What they are drawn with
   * @returns The days
   */
  draw(
    ring: (days: Types.EventsByDay[]) => Types.EventsByDay[],
    context: SummaryRunContext,
  ): TemplateResult {
    const { config, language, headingMonth } = context;
    if (this._area) this._list.beforeDraw();
    const held = this._host.focusedInCard();
    this._focused = held && this._area?.contains(held) ? held : null;
    const { known, from, until, stands } = this._look();
    const days = [...known.days];
    const isBare = days.length === 0 || this._indexOf(this._read) === days.length;
    const start = this._indexOf(this._home);
    const dates = summaryDates(days, config, language, headingMonth, start);
    const drawn = ring(days.slice(from, until));
    const note = (edge: RunEdge, day: Date, earlier: boolean) =>
      renderNote({ ...edge, day }, earlier, context);
    // With no day at all one says it for both, and that a calendar failed before anything else.
    const after = days.length === 0 && known.before.edge === 'failed' ? known.before : known.after;
    return html`<div class="summary-run">
      ${from === 0 && days.length > 0 ? note(known.before, known.first, true) : nothing}
      ${repeat(drawn, dayKey, (day, index) =>
        renderPart(
          day,
          days[from + index - 1],
          from + index === start,
          dates[from + index],
          context,
        ),
      )}
      ${
        until < days.length
          ? nothing
          : html`<div class="summary-run-end" data-day=${isBare ? stands : nothing}>
              ${note(after, addDays(known.end, -1), false)}
            </div>`
      }
    </div>`;
  }

  //---------------------------------------------------------------------------
  // AFTER EVERY UPDATE
  //---------------------------------------------------------------------------

  /** Puts the days where they stand, once each is laid out, and holds those around them. */
  sync(): void {
    const host = this._host;
    const area = host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!this._drawn || !area?.querySelector(':scope > .summary-run')) return;
    if (area.clientWidth > 0 && area.clientHeight < LEAST_PX) {
      this._refuse(area);
      return;
    }
    this._bind(area);
    this._fresh = false;
    this._list.sync(this._byHand ? READ : null, this._put, this._drawn.stands);
    this._list.even();
    this._say(area);
    // Under a scroll no fewer, so that a day that comes in doesn't draw them all anew.
    const { holds, scrolls } = this._list;
    this._view = Math.max(scrolls ? this._view : RUN.least, holds);
    if (!this._isEnough(this._indexOf(this._read))) host.requestUpdate();
    this._keepFocus(area);
    if (!this._wide && this._widens === undefined) {
      this._widens = setTimeout(() => {
        this._widens = undefined;
        this._wide = true;
        host.requestUpdate();
      }, 0);
    }
    this._headDates();
    // What is in view is painted before anything beside it is asked for.
    if (!this._wide || host.isInitialLoad()) return;
    this._pay();
    this._ask();
    const page = this._settles() ? Paging.pageStart(this._read) : null;
    if (this._days.hold(this._read, this._onward, page)) host.requestUpdate();
    if (page && host.adoptPage(page)) this._page = host.pageShown();
  }

  /**
   * Keeps pages for a height that is one of nothing, as a percentage in a card that grows, until the card
   * is another size and has room for the days, which is tried without drawing any.
   */
  private _refuse(area: HTMLElement): void {
    const host = this._host;
    const config = (this._boundless = host.config());
    host.requestUpdate();
    const card = area.closest('ha-card');
    this._hears?.disconnect();
    if (!card || typeof ResizeObserver === 'undefined') return;
    this._hears = new ResizeObserver(() => {
      if (this._area) return;
      const { className } = card;
      card.classList.add('summary-runs');
      const { clientHeight } = area;
      card.className = className;
      if (clientHeight < LEAST_PX && this._boundless === config) return;
      this._boundless = null;
      this._hears!.disconnect();
      host.requestUpdate();
    });
    this._hears.observe(card);
  }

  private _bind(area: HTMLElement | null): void {
    if (area === this._area) return;
    this._area?.removeEventListener('scroll', this._list.scrolled);
    this._area?.removeEventListener('focusout', this._left);
    this._area?.removeAttribute(GOES_ON);
    this._area = area;
    area?.addEventListener('scroll', this._list.scrolled, { passive: true });
    area?.addEventListener('focusout', this._left);
  }

  /** Focus went on past the days, which it comes back to where they are in view. */
  private readonly _left = (ev: FocusEvent): void => {
    if (!this._area || this._area.contains(ev.relatedTarget as Node | null)) return;
    this._tabs = null;
    this._say(this._area, null);
  };

  /**
   * Keeps Tab and a screen reader to the days in view, and a finger's scroll in the card where more come.
   * While focus is on one of them, Tab goes through those that were in view as it came: each it
   * brings into view would bring the next, and it would never get past them.
   */
  private _say(area: HTMLElement, focused = this._host.focusedInCard()): void {
    if (!this._list.scrolls) {
      const days = this._list.daysSeen();
      const isHeld = days.some(([day, isIn]) => isIn && day.contains(focused));
      if (!isHeld || !this._tabs) {
        this._tabs = new Set(days.flatMap(([{ dataset }, isIn]) => (isIn ? [dataset.day!] : [])));
      }
      for (const [day] of days)
        veil(day, this._tabs.has(day.dataset.day!) || day.contains(focused));
    }
    const { before, after } = this._drawn!.known;
    area.toggleAttribute(GOES_ON, (area.scrollTop <= 1 ? before : after).edge === 'more');
  }

  /** What the fade over the days goes by: none where a day rests at the top. */
  get pins(): FadePins | undefined {
    return this._area ? { rests: () => this._list.offRest } : undefined;
  }

  /**
   * Has the heading drawn again at rest where it was drawn with other dates than are in view. While the
   * days scroll, a new month draws it (`_readDay`).
   */
  private _headDates(): void {
    if (this._list.scrolls) return;
    const range = this.daysInView;
    const said = range ? `${keyOf(range.start)} ${range.days}` : '';
    if (said === this._said) return;
    this._said = said;
    this._host.requestUpdate();
  }

  /** What had focus and left the page with its day hands it to the days themselves. */
  private _keepFocus(area: HTMLElement): void {
    const focused = this._focused;
    this._focused = null;
    if (!focused || focused.isConnected || this._host.focusedInCard()) return;
    area.focus({ preventScroll: true });
  }

  /** Whether the days rest on another one than the card's page starts with. */
  private _settles(): boolean {
    const page = this._host.pageShown();
    const rests =
      !this._list.scrolls && this._going === null && page === this._host.pageRequested();
    return rests && this._read !== (page ?? this._home);
  }

  /** Asks for more days where too few are left on either side of those in view. */
  private _ask(): void {
    const { known } = this._drawn!;
    const { days, first, end } = known;
    const at = this._indexOf(this._read);
    const read = Paging.pageStart(this._read);
    const perDay = days.length / Math.max(1, getCalendarDayDiff(first, end)) / this._view;
    for (const direction of [this._onward, this._onward > 0 ? -1 : 1] as const) {
      const hurries = this._moved && direction === this._onward;
      const screens = hurries ? RUN.onward : RUN.behind;
      const left = direction > 0 ? days.length - at - this._view : at;
      const past = direction > 0 ? getCalendarDayDiff(read, end) : getCalendarDayDiff(first, read);
      // On a quiet calendar a screen may be years, of which one is far enough ahead, unless a turn waits.
      const isFar = past > RUN_LOADS.quiet && this._owes * direction <= 0;
      if (left < 0 || (left < screens * this._view && !isFar)) {
        this._days.extend(direction, perDay, hurries);
      }
    }
    if (this._list.scrolls) return;
    const kept = Math.ceil(RUN.kept * this._view);
    const farthest = (to: number, limit: Date): Date => {
      const day = days[to] && Paging.pageStart(dayKey(days[to]));
      return day && (to < at ? day > limit : day < limit) ? day : limit;
    };
    this._days.keep(
      farthest(at - kept, addDays(read, -RUN_LOADS.quiet - 1)),
      farthest(
        at + this._view + kept,
        addDays(read, (this.daysInView?.days ?? 0) + RUN_LOADS.quiet + 1),
      ),
    );
  }

  /** Lets go of the page as the Summary is no longer drawn; it stands where it did when it is again. */
  rest(): void {
    if (!this._area && !this._drawn) return;
    clearTimeout(this._widens);
    this._widens = undefined;
    this._tabs = null;
    if (this._area) this._list.clear();
    this._list.leave();
    this._bind(null);
    this._days.rest();
    this._drawn = null;
    this._edges = null;
    this._going = null;
    this._owes = 0;
    this._wide = false;
    this._fresh = true;
  }

  //---------------------------------------------------------------------------
  // MOVING
  //---------------------------------------------------------------------------

  /**
   * Turns by the days in view, once those to go to are there.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether it does; false where no Summary scrolls on
   */
  turnColumns(direction: -1 | 1): boolean {
    if (!this._drawn || !this.runs || this._host.isBeingEdited()) return false;
    this._onward = direction;
    this._moved = true;
    if (this._owes !== 0 || !this._turn(direction)) this._owes += direction;
    this._host.requestUpdate();
    return true;
  }

  private _turn(direction: -1 | 1): boolean {
    const { known, until } = this._drawn!;
    const isLast = until === known.days.length && known.after.edge !== 'more';
    const day = this._list.turnDays(direction, isLast);
    if (day !== null) this._going = day;
    return day !== null;
  }

  /** Goes on by the turns still owed, as far as days came in since. */
  private _pay(): void {
    if (this._owes === 0 || this._list.scrolls) return;
    const direction = this._owes > 0 ? 1 : -1;
    const { before, after } = this._drawn!.known;
    if (this._turn(direction)) this._owes -= direction;
    else if ((direction > 0 ? after : before).edge !== 'more') this._owes = 0;
  }

  /** Back to where the card opens, its page being the card's own already. */
  toStart(): void {
    if (!this._drawn || this._host.pageRequested() !== null) return;
    const { days } = this._drawn.known;
    const home = this._indexOf(this._home);
    this._owes = 0;
    const isNear = Math.abs(home - this._indexOf(this._read)) <= this._view;
    if (isNear && days[home] && this._list.slideTo(dayKey(days[home]))) this._going = this._home;
    else this._startAt(this._home);
    this._host.requestUpdate();
  }

  /**
   * Puts a day at the top, one picked or come back to.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  toDay(day: string): void {
    // One on a page still to come is put there with it.
    if (!this._drawn || this._host.pageShown() !== this._host.pageRequested()) return;
    this._startAt(day);
    this._host.requestUpdate();
  }

  /** What is read at the top, or null where the card stands at its start. */
  firstRow(): Element | null {
    if (this.atStart || !this._area) return null;
    return this._area.querySelector(`[data-day="${this._drawn?.stands}"] > .day-table tr`);
  }

  /**
   * Has the day of what was read in another layout stand at the top, as the days are drawn anew.
   *
   * @param item - What was read, as drawn here, or something in its day
   */
  dayFirst(item: Element | null): void {
    const day = item?.closest<HTMLElement>('.summary-run > [data-day]')?.dataset.day;
    if (!this._fresh || !day || day === this._drawn?.stands) return;
    this._startAt(day);
    this._host.requestUpdate();
  }

  /**
   * Has a page the days are to start with loaded without the days they hold.
   *
   * @param page - The page
   * @returns Whether it is on its way that way
   */
  gathersPage(page: string): boolean {
    return this._drawn !== null && gatherPage(this._host, page);
  }

  /**
   * Hears that events may have changed, for the days held beside the page's own.
   *
   * @param load - `live` for a change Home Assistant pushed, `reload` for a write or a refresh
   * @param afterWrite - The write a `reload` is for
   */
  columnsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._days.daysChanged(load, afterWrite);
  }

  /**
   * To the first day of the month being read, or its last, and from there to the month's before or after,
   * whether or not they are drawn, or loaded.
   */
  private _toMonthEnd(end: boolean): void {
    const { known, stands } = this._drawn!;
    const dates = known.days.map(dayKey);
    const dayOf = (month: string): string => {
      const next = keyOf(addDays(Paging.pageStart(`${month}-28`), 4)).slice(0, 7);
      const last = addDays(Paging.pageStart(`${next}-01`), -1);
      const isKnown = end
        ? known.end > last || known.after.edge !== 'more'
        : keyOf(known.first) <= `${month}-01` || known.before.edge !== 'more';
      const own = dates.filter((date) => date.startsWith(month));
      const day = isKnown ? own[end ? own.length - 1 : 0] : undefined;
      return day ?? (end ? keyOf(last) : `${month}-01`);
    };
    let day = dayOf(stands.slice(0, 7));
    if (day === stands && this._list.isAtTop(day)) {
      const beside = dates[dates.indexOf(stands) + (end ? 1 : -1)] as string | undefined;
      if (beside === undefined) return;
      day = dayOf(beside.slice(0, 7));
    }
    const { from, until } = this._drawn!;
    const at = dates.indexOf(day);
    // One drawn with a view of days under it is scrolled to, as ‹ and › do.
    if (at >= from && at + this._view < until && this._list.slideTo(day)) {
      this._going = day;
      this._host.requestUpdate();
    } else this.toDay(day);
  }

  /**
   * The keys on the days, as on the Day List: Home and End to the first and the last day of the month
   * being read, and on the area itself Enter to the first item in view. The rest scroll it.
   *
   * @param ev - The key
   * @returns Whether it was one of theirs
   */
  handleKeyDown(ev: KeyboardEvent): boolean {
    const area = this._area;
    const target = ev.composedPath()[0];
    if (!area || !(target instanceof Element) || !area.contains(target)) return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return false;
    if (ev.key === 'Enter' && target === area) {
      const seen = this._list.daysSeen().flatMap(([day, isIn]) => (isIn ? [day] : []));
      const items = seen.flatMap((day) => [
        ...day.querySelectorAll<HTMLElement>(`.summary-cell :is(${FOCUSABLE})`),
      ]);
      const first = items.find((item) => Helpers.isShown(item));
      if (!first) return false;
      first.focus({ preventScroll: true });
    } else if (ev.key === 'Home' || ev.key === 'End') {
      this._toMonthEnd(ev.key === 'End');
    } else return false;
    ev.preventDefault();
    ev.stopPropagation();
    return true;
  }
}

/** One day of the run, with the rule that parts it from the day before. */
function renderPart(
  day: Types.EventsByDay,
  before: Types.EventsByDay | undefined,
  isStart: boolean,
  date: ReturnType<typeof summaryDates>[number],
  { config, language, hass, eventsTappable, dayAdd, summary, headingMonth }: SummaryRunContext,
): TemplateResult {
  const parted = listDayLead([before ?? day, day], 1, config, language, hass);
  const { isNewWeek, isNewMonth } = parted.boundaryInfo;
  // Where the card opens, with what a page's first day has, such as its week's number.
  const opens = isStart && !isNewWeek && !isNewMonth;
  const lead = opens ? listDayLead([day], 0, config, language, hass, headingMonth) : parted;
  const prevDay = opens && lead.separator !== nothing ? undefined : before;
  return html`<div class="summary-part" data-day=${dayKey(day)}>
    ${lead.separator}
    ${renderDay(
      day,
      config,
      language,
      prevDay,
      parted.boundaryInfo,
      undefined,
      hass,
      eventsTappable,
      dayAdd,
      summary,
      date,
    )}
  </div>`;
}
