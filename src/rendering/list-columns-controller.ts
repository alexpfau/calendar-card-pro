/**
 * List's columns, as the card element runs them: whether the days run in columns, what they are
 * measured at, which day stands in which column, how the columns scroll, and what ‹ and › turn to.
 *
 * They scroll on without an end where nothing keeps them to a page (`list-run.ts`), which then says
 * which columns there are and where they stand. All that is said of pages here is for the others:
 * `scroll: off`, and a card whose limits count from a page's first day.
 *
 * What the list draws is `list-columns.ts`'s, and where a day goes is decided on heights alone, in
 * `utils/list-columns.ts`. This reads those heights from the rows on the page, which are as tall in
 * any column as in another, so the days are drawn once, measured where they stand, and drawn again
 * only where that puts a day in another place. All of it happens before the browser paints.
 *
 * They are Agenda's Column List, one of three modes the list draws. In List, a card whose menu could
 * offer it asks no more than whether the columns would fit (`columns-fit.ts`); any other card makes no
 * controller.
 */

import { dayControlOn } from './activation';
import { ColumnsFit, type ColumnsFitHost, columnsSize } from './columns-fit';
import type { FadePins } from './edge-fade';
import { drawnScale, inSizeRound, measureEdges } from './edge-fade';
import {
  type DrawnPart,
  type ListColumnsDraw,
  type RowPlace,
  dayKey,
  dayRowCount,
  dayRowIdentity,
  dayRowKey,
  rowOf,
} from './list-columns';
import { ListRun, type ListRunHost } from './list-run';
import { gatherPage } from './months-held';
import { sayOnce } from './said-once';
import { slideMonth } from './toolbar';
import { FOCUSABLE, veil } from './veil';
import { asksForToolbar } from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { PANEL_HEIGHT, drawnLength, roomHeight } from '../utils/events-room';
import * as FormatUtils from '../utils/format';
import { reserveScrollingLabelWidths } from '../utils/grid-title-fit';
import * as Helpers from '../utils/helpers';
import * as Columns from '../utils/list-columns';
import { prefersReducedMotion } from '../utils/media';
import { scrollBehind, verticalScrollerOf } from '../utils/page-scroll';
import * as Paging from '../utils/paging';
import { focusOn, guardPress } from '../utils/press-focus';
import { watchSizes } from '../utils/rests';
import { textLengthIn } from '../utils/text-zoom';

/**
 * What the events area takes in of the card's room at its start, in CSS pixels, which the columns run into
 * there. At its end it stops where that room begins, as everything else on the card does.
 */
const START = 8;

/** How much of a column cut at the end has to be in view to be read: its dates, and where titles begin. */
const READABLE_PX = 96;

/** How much less than the calendar's the width is that the columns count for (`_write`). */
const LESS = 48;

/** How often a drawing may be measured and drawn again before it stays as it is. */
const MOST_PASSES = 5;

/** The same where the columns scroll on, each of which may bring days that were never measured. */
const MOST_RUN_PASSES = 16;

const NEAREST = { block: 'nearest' } as const;

/** What List's columns ask of the card. */
export interface ListColumnsHost extends ColumnsFitHost, ListRunHost {
  /** The calendar's width, a docked sidebar already off it. */
  calendarPx(): number;
  dayIsOpen(): boolean;
  /** Whether the filter or a visibility condition keeps all of an entry's events off the card. */
  entryHidden(entry: Types.EntityConfig): boolean;
  effectiveView(): Types.EffectiveView;
  focusedInCard(): Element | null;
  goToPage(start: Date | null): void;
  /** Closes the menu beside the date, where it is open, and says whether it was. */
  closeModeMenu(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  modeMenuOpen(): boolean;
  /** Whether the menu has Column List, or says what it waits for. */
  offersColumnList(): boolean;
  listLaneMode(): ViewConfig.ListLaneMode | null;
  /** Whether the page shown is drawn before its own events are in. */
  pageAhead(): boolean;
  /** Whether a calendar of the page shown has still to answer. */
  pagePartial(): boolean;
  pageRange(page: string | null, now?: Date): Paging.PageRange;
  /** Turns the page as a view without columns does. */
  turnWholePage(direction: -1 | 1): void;
  /** Whether the card has the arrows, so that a reader finds the way back. */
  wantsNavigation(): boolean;
  /** Goes home as a press on its button does. */
  turnHome(): void;
  /** Whether the days scroll on one under another (`days-run.ts`), in the place of the list here. */
  daysRunOn(): boolean;
  loadPage(): void;
}

export type { RowPlace };

/** Where to bring a row once the days stand where they go. */
interface Arrival extends RowPlace {
  /**
   * How far down the screen it stood before the list took its other form, to have it there again;
   * or `card` to have the whole card in view, whose list was scrolled past.
   */
  readonly down?: number | 'card';
}

/** The columns as last worked out. */
interface Layout {
  readonly plan: Columns.ColumnsPlan;
  /** Each day by its date, and how many rows it had. */
  readonly days: ReadonlyArray<{ readonly key: string; readonly rows: number }>;
  readonly heights: readonly Columns.DayHeights[];
  /** How many columns are in view, and how wide each is. */
  readonly inView: number;
  readonly width: number;
  /** The most a cut item may take. */
  readonly tallest: number;
}

/** Where a page was read, to come back to. */
interface PageRead {
  readonly page: string | null;
  /** The row it opened at, where it left out what was read before it. */
  readonly opening: RowPlace | null;
  readonly at: RowPlace | null;
}

/**
 * One card's columns of days. The card asks for what to draw (`draw`), tells it when it has rendered
 * (`sync`) and when its width or a row's height moved (`refit`).
 */
export class ListColumnsController {
  constructor(private readonly _host: ListColumnsHost) {}

  private readonly _fitting = new ColumnsFit(this._host, () => this._resized());
  private _layout: Layout | null = null;
  /** The columns on their track, where they scroll on. */
  private _run: ListRun | null = null;
  /** The month those in view began in as last drawn, `YYYY-MM`. */
  private _monthRead = '';
  private _stood = false;
  /** What `draw` last handed the list. */
  private _drawn: ListColumnsDraw | null = null;
  /** What stands above a day, by what parts it from the day before, as last measured. */
  private _leads = new Map<string, number>();
  private _leadsOf: Types.Config | null = null;
  private _gap = 0;
  /** Each day's date, whole and going on. */
  private _dates: number[] = [];
  private _againDates: number[] = [];
  /** The width written on the parts, or null for none. */
  private _width: number | null = null;
  /** The room the layout was worked out for, as a key. */
  private _workedFor = '';

  /** Whether the update under way is one this asked for, and how many in a row were. */
  private _again = false;
  private _passes = 0;

  /**
   * The page the reader is on, the row it is read from, whatever comes before it left out, and the
   * pages turned forward from.
   */
  private _page: string | null = null;
  private _opening: RowPlace | null = null;
  /** The row the page on screen is read from, which stays until the one asked for replaces it. */
  private _shownFrom: RowPlace | null = null;
  private _before: PageRead[] = [];
  /** The days of the page left out before the row it is read from. */
  private _leftOut: readonly string[] = [];
  private _pagesOf: Types.Config | null = null;
  /** The page whose days stand where they go, all of them loaded; undefined for none. */
  private _settledOn: string | null | undefined;
  /** What was pressed while it was on its way: one press, whatever came after it. */
  private _pressed: -1 | 0 | 1 = 0;
  /** What to bring to the first column once the days stand where they go. */
  private _arrive: Arrival | 'start' | 'end' | null = null;
  /** The row the columns had first as they became one, and how far down the screen it stood. */
  private _left: (RowPlace & { readonly down: number }) | null = null;
  /**
   * What the columns had been read by as they became one: the page's opening and the way back, for
   * as long as the page stays; and whether a viewer switched them off, rather than the size.
   */
  private _kept: { opening: RowPlace | null; before: PageRead[]; off: boolean } | null = null;
  /** The day the reader asked for last, as long as nothing was turned since. */
  private _picked: string | null = null;
  /** What had focus as the days were about to move, and whether it was in view. */
  private _focus: (RowPlace & { readonly nth: number; readonly seen: boolean }) | null = null;

  /** The first column in view, and the one a scroll under way ends at. */
  private _firstOfPage = 0;
  private _going: number | null = null;
  /** How far that scroll had to go when last heard of. */
  private _toGo = Infinity;
  private _area: HTMLElement | null = null;
  /** The area's width the columns were last laid out in. */
  private _wide = 0;
  private _watch: ResizeObserver | null = null;
  /** Ends the guard against what a press on the switch still sends (`guardPress`). */
  private _unguard?: () => void;
  /** Whether they were on since the card was configured. */
  private _switchedOn = false;
  private _watched = new Set<Element>();
  /** The days' boxes that changed size since they were read. */
  private readonly _stale = new Set<Element>();

  //---------------------------------------------------------------------------
  // WHETHER THERE ARE COLUMNS
  //---------------------------------------------------------------------------

  /** Whether the list is drawn from Column List's lines, which it is where that has the room. */
  private get _asked(): boolean {
    return ViewConfig.isColumnList(this._host.config());
  }

  /** Whether the list drawn could have columns: without lanes, and not as Agenda's Summary. */
  private get _possible(): boolean {
    if (this._elsewhere) return false;
    const lanes = this._host.listLaneMode();
    return lanes === null || lanes === 'list';
  }

  /**
   * Whether the list may run in columns where it is wide enough. One a viewer left for List again
   * stays, in one column, so that what they read stays where it is.
   */
  get active(): boolean {
    return this._possible && (this._asked || this._switchedOn);
  }

  /**
   * Whether the list is drawn here: its columns stand, or have the room to. Days that scroll on one under
   * another are another's (`days-run.ts`), and never both's.
   */
  get columnsStand(): boolean {
    return this.active && (this.beside || (this._asked && this.fits));
  }

  /** Whether two columns have the room, drawn or not (`ColumnsFit`). */
  get fits(): boolean {
    return this._fitting.fits;
  }

  /** Whether they would with the to-do lists closed. */
  get fitsAlone(): boolean {
    return this._fitting.fitsAlone;
  }

  /** Whether nothing but the height keeps them out. */
  get low(): boolean {
    return this._fitting.low;
  }

  /**
   * Whether they would fit, while List's lanes or another mode keep them out. In lanes the menu's button may be
   * there for the answer; another of Agenda's modes needs it no sooner than the menu is open.
   */
  look(open = this._host.modeMenuOpen()): void {
    const elsewhere = this._elsewhere;
    if (this._possible || !this._host.isConnected() || !this._host.offersColumnList()) return;
    if (elsewhere && !open) this._fitting.forget();
    else this._fitting.judge(false, elsewhere);
  }

  /** Whether Agenda draws Day Cards or its Summary. */
  private get _elsewhere(): boolean {
    return (
      this._host.effectiveView() !== 'list' ||
      ViewConfig.summaryLines(this._host.config()) !== undefined
    );
  }

  /** Whether the columns are to scroll on without an end, room for them aside. */
  private get _runsOn(): boolean {
    return (
      this.active &&
      this._asked &&
      ViewConfig.scrollsOn(this._host.config(), 'list') &&
      this._host.wantsNavigation() &&
      !this._limits
    );
  }

  /** The track while the columns stand on it. */
  private get _onTrack(): ListRun | null {
    return this._run?.laid && this.active ? this._run : null;
  }

  /** Whether the columns scroll on without an end now. */
  get runs(): boolean {
    return this._onTrack !== null;
  }

  /** The days in view where they do, whatever the card's page is by then. */
  get daysInView(): Paging.PageRange | null {
    return this._onTrack?.inView ?? null;
  }

  /** Whether the columns stand side by side now. */
  get beside(): boolean {
    return this.active && (this._layout !== null || this.runs);
  }

  /** Whether they do, or did when another view was laid over the list (`opened-day.ts`). */
  get stands(): boolean {
    if (this.active) return this.beside;
    return this._stood && this._asked && this._host.dayIsOpen();
  }

  /** Whether what is on the page is about to be drawn again, so that nothing is placed on it yet. */
  get unsettled(): boolean {
    return this._again;
  }

  /** Whether more columns wait than are in view, so that they scroll sideways. */
  get scrolls(): boolean {
    if (this.runs) return true;
    return this.beside && this._layout!.plan.scrolls && this._mostScrolled > 0;
  }

  //---------------------------------------------------------------------------
  // WHAT THE CARD DRAWS
  //---------------------------------------------------------------------------

  /**
   * What the list draws of its days, or undefined where it draws them as it always has.
   *
   * @param every - The days, in the order drawn
   * @returns The columns, or one run of whole days while there are none
   */
  draw(every: Types.EventsByDay[]): ListColumnsDraw | undefined {
    if (!this.active) {
      this._drawn = null;
      return undefined;
    }
    const run = this._onTrack;
    if (run) {
      const list = this._list;
      if (list) this._hold(list);
      return (this._drawn = run.draw());
    }
    this._turnedElsewhere();
    // A day whose every event a limit left out draws nothing in one column either.
    const held = every.filter((day) => dayRowCount(day) > 0);
    if (this._host.pageShown() === this._host.pageRequested()) this._shownFrom = this._opening;
    const from = this._shownFrom;
    // From the row the page is read from on, cut from the days as limited, so that no limit counts
    // twice; or from the day read next, where that one is gone, as at midnight.
    const at = from ? Math.max(0, nextDay(held, from.day)) : 0;
    this._leftOut = held.slice(0, at).map(dayKey);
    const days = held.slice(at);
    const opens = from && days[0] && dayKey(days[0]) === from.day;
    return (this._drawn = this._arrange(days, opens ? rowOf(days[0], from) : 0));
  }

  private get _list(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.list-columns');
  }

  /** The days drawn, where the columns scroll on: more than the card's page. */
  get daysDrawn(): Types.EventsByDay[] | undefined {
    return this.runs ? this._drawn?.days : undefined;
  }

  /** The last layout, on these days: as it is where they are the same, else each day whole. */
  private _arrange(days: Types.EventsByDay[], opensAt: number): ListColumnsDraw {
    const whole = (day: number): DrawnPart => ({
      day,
      from: day === 0 ? opensAt : 0,
      to: dayRowCount(days[day]),
    });
    const layout = this._layout;
    if (!layout) {
      const columns = [days.map((_day, at) => whole(at))];
      return { columns, beside: false, scrolls: false, days };
    }
    const { plan } = layout;
    const { scrolls } = plan;
    const same =
      layout.days.length === days.length &&
      layout.days.every(
        ({ key, rows }, at) =>
          key === dayKey(days[at]) && rows === dayRowCount(days[at]) - (at === 0 ? opensAt : 0),
      );
    if (same) {
      // As many rows, but other ones: what has focus may go to another run.
      const list = this._host.renderRoot().querySelector<HTMLElement>('.list-columns');
      if (list && this._drawn?.days.some((day, at) => drawsOthers(day, days[at]))) this._hold(list);
      const columns = plan.columns.map((parts) =>
        parts.map(({ day, from, to }): DrawnPart => {
          const shift = day === 0 ? opensAt : 0;
          const alone = to === from + 1 && layout.heights[day].rows[from] > layout.tallest;
          return {
            day,
            from: from + shift,
            to: to + shift,
            ...(alone && { cutPx: layout.tallest }),
          };
        }),
      );
      return { columns, beside: true, scrolls, days };
    }
    // Other days, or other rows: every day whole, where it stood, until they are measured. That
    // takes away the runs that go on, so what is read and has focus is noted before.
    const list = this._drawn && this._host.renderRoot().querySelector<HTMLElement>('.list-columns');
    if (list) this._hold(list);
    const starts = new Set(plan.columns.map((parts) => layout.days[parts[0]?.day]?.key));
    const columns: DrawnPart[][] = [];
    days.forEach((day, at) => {
      if (at === 0 || starts.has(dayKey(day))) columns.push([]);
      columns[columns.length - 1].push(whole(at));
    });
    return { columns, beside: true, scrolls, days };
  }

  /**
   * The card's height where its author wrote none: the screen's in a dashboard's panel, and where the
   * columns scroll on the one a month has, which holds a sidebar beside them to it as well.
   */
  get ownHeight(): string | undefined {
    if (!this.stands || this._host.holdsSectionsSlot()) return undefined;
    const config = this._host.config();
    const size = columnsSize(this._host);
    if (size.height !== 'auto') return undefined;
    if (this._host.inPanelView()) return PANEL_HEIGHT;
    // One written for the events area goes before it.
    const { height, max_height: most } = ViewConfig.resolveEffectiveConfig(config, 'list');
    if (!this._runsOn || height !== 'auto' || most !== 'none') return undefined;
    return drawnLength(roomHeight(size, asksForToolbar(config)));
  }

  /** What the events area keeps clear at its edges while the columns scroll. */
  get pins(): FadePins | undefined {
    if (!this.beside) return undefined;
    const { width, inView } = this._onTrack?.size ?? this._layout!;
    const step = width + Columns.COLUMN_GAP;
    const after = (this._area?.clientWidth ?? 0) - START - inView * step + Columns.COLUMN_GAP;
    return { lead: START, trailFocused: Math.max(0, after) };
  }

  //---------------------------------------------------------------------------
  // AFTER EVERY UPDATE
  //---------------------------------------------------------------------------

  /** Measures what was just drawn, and has the days drawn anew where they belong elsewhere. */
  sync(): void {
    this._passes = this._again ? this._passes + 1 : 0;
    this._again = false;
    if (!this._possible || !this._host.isConnected()) {
      this.release(this._host.isConnected() && this._host.offersColumnList());
      this.look();
      return;
    }
    // Never switched on, all there is to know is whether they would fit.
    if (!this.active) {
      this._fitting.judge(false);
      return;
    }
    this._switchedOn ||= this._asked;
    if (this._host.daysRunOn()) {
      this._yield();
      return;
    }
    if (!this._fit()) this._settleAll();
    this._stood = this.beside;
    this._pressAgain();
  }

  /** Fits the days again after something changed size without an update: the card, a font, a row. */
  refit(): void {
    this.look();
    if (!this._possible || !this._host.isConnected()) return;
    if (!this.active || this._host.daysRunOn()) {
      this._fitting.judge(false);
      return;
    }
    if (!this._drawn) return;
    this._passes = 0;
    if (!this._fit()) this._settleAll();
  }

  /** Lets go of the list while its days are drawn one under another, and hears when columns would fit. */
  private _yield(): void {
    if (this._drawn) this.rest(true);
    this._drawn = this._left = this._kept = this._arrive = this._focus = null;
    this._stood = false;
    this._fitting.judge(false);
  }

  /** Heard from a resize observer. */
  private _resized(): void {
    inSizeRound();
    this.refit();
  }

  private _settleAll(): void {
    if (this._onTrack) this._settleRun(this._onTrack);
    else this._settle();
  }

  /**
   * Lets go of what it watches while the to-dos stand in the list's place, which it keeps.
   *
   * @param fitting - Whether it goes on asking if they fit
   */
  rest(fitting = false): void {
    if (!fitting) this._fitting.release();
    this._watch?.disconnect();
    this._watch = null;
    this._watched.clear();
    this._bind(null);
    this._run?.rest();
    this._monthRead = '';
  }

  /** The same with everything it holds, as the list or the card goes. */
  release(fitting = false): void {
    // What is drawn there next starts at its start.
    if ((this._layout || this._run?.laid) && this._area) this._area.scrollLeft = 0;
    // Under a day opened over them they keep their size and heights, and are drawn once as it closes.
    if (!this._host.dayIsOpen()) {
      this._run?.resize(null, null);
      this._layout = null;
    }
    this.rest(fitting);
    this._unguard?.();
    this._unguard = undefined;
    this._left = this._kept = null;
    this._settledOn = undefined;
    this._pressed = 0;
    this._drawn = null;
    this._width = null;
    this._arrive = this._focus = null;
    this._firstOfPage = 0;
  }

  /**
   * Works out where the days go at the size the card has.
   *
   * @returns Whether that asked for another draw
   */
  private _fit(): boolean {
    const root = this._host.renderRoot();
    const list = root.querySelector<HTMLElement>('.list-columns');
    const area = list?.closest<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    if (!list || !area || !card || !this._drawn) return false;
    this._observe(list);
    // Where the reader is, before anything below changes a size. An area drawn anew, as beside a
    // sidebar, stands at its start and says nothing of it, nor does one just made wider or narrower,
    // which WebKit has scrolled to a column of its choosing.
    const run = this._onTrack;
    if (run) {
      // The track knows where it stands.
    } else if (this._area === area && area.clientWidth === this._wide) this._read(area);
    else if (this._layout) this._arrive ??= this._here();

    const beside = list.classList.contains('beside');
    if (!this._fitting.judge(beside)) return false;
    if (!this._fitting.fits || !this._asked) {
      const standing = run ?? this._layout;
      const left = standing && this._down(list);
      if (this._width !== null) {
        for (const property of ['width', 'height', 'margin-inline-start', 'margin-inline-end']) {
          list.style.removeProperty(property);
        }
        this._setWidth(list, null);
      }
      if (!standing) return false;
      // In one column a page of the author's days starts with the day read.
      if (run) {
        const day = Paging.pageStart(run.dayRead);
        const stays = this._host.pageRequested() !== this._host.pageShown();
        run.resize(null, null);
        if (!stays) this._host.goToPage(day);
      }
      this._left = left;
      const { _arrive: to } = this;
      // Unless the reader is on the way elsewhere, the row they had first goes where it stood.
      if (left && (to === null || (typeof to === 'object' && to.day === left.day))) {
        this._arrive = left;
      }
      this._hold(list);
      this._kept = {
        opening: this._opening,
        before: this._before,
        off: !this._host.asksColumnList(),
      };
      this._layout = this._opening = null;
      this._before = [];
      return this._redraw();
    }

    const { roomPx: room, fixed: fills } = this._fitting.taken!;
    if (this._runsOn) return this._fitRun(list, area, room);
    if (this._run?.laid) this._run.resize(null, null);
    if (!this._layout) {
      const to = (this._arrive ??= this._comesBack(list, area));
      const kept = this._kept;
      this._kept = null;
      // Back where they were read, on the page as it was opened there.
      if (kept && (to === null || to === this._left)) {
        this._before = kept.before;
        this._opening = kept.opening;
        if (kept.opening) return this._redraw();
      }
    }
    const wide = beside ? area.clientWidth : area.clientWidth + START;
    const box = { width: wide, start: START };
    const worked = this._work(list, box, this._columnPx(area, box), room, fills);
    // Rows that read a little differently in every place would have the days move for ever: they
    // stay as they are drawn.
    const stays = this._passes >= MOST_PASSES && !this._same(worked) && this._layout;
    const layout = stays && this._same(stays) ? stays : worked;
    const height = fills ? room : Math.min(room, Math.ceil(layout.plan.height) + 1);
    this._write(list, layout, wide, height);
    this._wide = area.clientWidth;
    if (this._same(layout)) {
      this._layout = layout;
      return false;
    }
    this._hold(list);
    this._layout = layout;
    return this._redraw();
  }

  /** The same for columns that scroll on, whose heights are read where they were not yet. */
  private _fitRun(list: HTMLElement, area: HTMLElement, room: number): boolean {
    const run = (this._run ??= new ListRun(this._host, () => this._veilOthers()));
    const wasLaid = run.laid;
    const beside = list.classList.contains('beside');
    const wide = beside ? area.clientWidth : area.clientWidth + START;
    const box = { width: wide, start: START };
    const width = this._columnPx(area, box);
    const count = Columns.columnsIn(box, width);
    const to = wasLaid ? null : (this._arrive ?? this._comesBack(list, area));
    this._layout = this._opening = this._kept = null;
    this._wide = area.clientWidth;
    const place = to !== null && typeof to === 'object' ? to : null;
    if (run.resize({ inView: count, width, room }, area, place)) {
      this._arrive = null;
      this._hold(list);
      return this._redraw(MOST_RUN_PASSES);
    }
    this._setWidth(list, width);
    fitTitles(list);
    this._readRun(list, run);
    if (run.settleHeights()) {
      const now = run.again();
      if (!sameColumns(now, this._drawn!)) {
        this._hold(list);
        if (this._redraw(MOST_RUN_PASSES)) return true;
      }
    }
    this._writeRun(list, run, wide);
    return false;
  }

  /** Reads what of the days drawn was never read, or was as something else. */
  private _readRun(list: HTMLElement, run: ListRun): void {
    const { columns, days } = this._drawn!;
    const boxes = list.querySelectorAll<HTMLElement>(':scope > .list-part');
    const scale = drawnScale(list);
    let index = 0;
    for (const parts of columns) {
      for (const [at, part] of parts.entries()) {
        const box = boxes[index];
        index += 1;
        const day = days[part.day];
        if (!box || !(this._stale.has(box) || run.isUnread(day, part.from, part.to))) continue;
        const read = readPart(box, scale, run.gap);
        if (!read) continue;
        run.takeGap(read.gap);
        run.takeRows(day, part.from, read.rows, part.from === 0 ? read.date : undefined);
        if (part.from > 0) continue;
        const margin = at === 0 ? 0 : computedPx(getComputedStyle(box).marginTop);
        run.takeLead(dayKey(day), at === 0, Math.max(0, read.lead + margin));
      }
    }
    this._stale.clear();
  }

  /** How far the track goes while a hand has it from right to left, and the sizes that was for. */
  private _end: { readonly px: number; readonly of: string } | null = null;

  /**
   * How far the area scrolls. From right to left Chromium scrolls from the other end while a hand does:
   * an end moved then, for days that came in, takes the reader along by as much. So it moves once the
   * columns rest.
   */
  private _endOf(run: ListRun, step: number, wide: number): number {
    const of = `${step} ${wide}`;
    const stays = this._host.cardRightToLeft();
    const held = stays && run.grasped && this._end?.of === of && this._end;
    // One short of where the reader was put since is none to hold on to.
    const px = run.reach(stays) + wide;
    if (held && run.top * step + wide <= held.px) {
      if (held.px !== px) run.waitForLift();
      return held.px;
    }
    this._end = { px, of };
    return px;
  }

  /** Writes where the columns drawn stand on their track, and how far that goes. */
  private _writeRun(list: HTMLElement, run: ListRun, wide: number): void {
    const { width, room } = run.size!;
    const step = width + Columns.COLUMN_GAP;
    const { columns, days, run: drawn } = this._drawn!;
    const before = drawn!.from * step;
    const drawnPx = START + columns.length * step;
    const end = this._endOf(run, step, wide);
    // Drawn past an end that is held, they add nothing to it.
    const own = Math.min(drawnPx, end - before);
    put(list, 'overflow-x', own < drawnPx ? 'clip' : '');
    // Of one width to whatever lays the card out, as in `_write`. Read before anything is written: laid
    // out with half of it, the track would end before where the reader is, and take them back there.
    const counted = this._host.calendarPx() - LESS;
    const reach = list.parentElement?.querySelector<HTMLElement>(':scope > .list-reach');
    if (reach) put(reach, 'inset-inline-start', `${end - 1}px`);
    put(list, 'width', `${own}px`);
    put(list, 'margin-inline-start', `${before}px`);
    put(list, 'margin-inline-end', `${counted - before - own}px`);
    put(list, 'height', `${room}px`);
    const today = days.findIndex((day) => dayKey(day) === todayKey());
    if (today >= 0) this._writeToday(list, today, run.dateOf(todayKey()));
  }

  /** Keeps Tab and a screen reader to the columns in view, once others are than before. */
  private _veilOthers(): void {
    const run = this._onTrack;
    if (run && this._list && this._veiled !== run.top) this._veil(this._list, run);
  }

  /** The first column in view as those around it were last kept from Tab. */
  private _veiled: number | null = null;

  /**
   * Keeps Tab to the columns in view, and those out of it from a screen reader. The next one may show an
   * edge, which can still be pressed, and keeps the focus a date there has.
   */
  private _veil(list: HTMLElement, run: ListRun): void {
    const end = run.top + run.size!.inView;
    const focused = this._host.focusedInCard();
    let column = this._drawn!.run!.from;
    let isLater = false;
    for (const box of list.children) {
      if (box.matches('.list-break')) column += 1;
      sayOnce(box, isLater);
      isLater ||= column >= run.top && box.matches('.list-part');
      const isIn =
        (column >= run.top && column < end) ||
        ((run.held || column === end) && box.contains(focused));
      veil(box, isIn, isIn || column === end);
    }
    this._veiled = run.top;
  }

  /** Once columns that scroll on stand where they go: the area is bound, and what had focus has it. */
  private _settleRun(run: ListRun): void {
    const list = this._list;
    const area = list?.closest<HTMLElement>('.content-container');
    if (!list || !area || !this._drawn) return;
    this._bind(area);
    this._arrive = null;
    run.sync();
    this._veiled = null;
    this._veilOthers();
    const month = run.dayRead.slice(0, 7);
    if (this._monthRead && month !== this._monthRead) {
      slideMonth(this._host.renderRoot(), month > this._monthRead);
    }
    this._monthRead = month;
    const focus = this._focus;
    if (!run.held) this._focus = null;
    if (focus && this._host.focusedInCard() === null) {
      const found = this._find(list, focus);
      const target = found && (focusables(found.row)[focus.nth] ?? focusables(found.row)[0]);
      // Its column has left the page: what is in view now has it.
      const next = target ?? (run.held ? null : (this._itemFrom(list, run.top) ?? area));
      (next as HTMLElement | null)?.focus({ preventScroll: true });
    }
    const focused = this._host.focusedInCard();
    const column = focused && !run.held ? this._columnOf(list, focused) : null;
    if (column !== null && (column < run.top || column > run.top + run.size!.inView)) {
      (this._itemFrom(list, run.top) ?? area).focus({ preventScroll: true });
    }
    measureEdges(area);
  }

  private _redraw(most = MOST_PASSES): boolean {
    if (this._passes >= most) return false;
    this._again = true;
    this._host.requestUpdate();
    return true;
  }

  /**
   * How wide a column is: as the author says, in step with the text, never so narrow that a date and
   * its events have no room beside each other, and never wider than its box.
   */
  private _columnPx(area: HTMLElement, box: Columns.ColumnsBox): number {
    const px =
      textLengthIn(ViewConfig.columnListWidth(this._host.config()), area) ||
      textLengthIn(ViewConfig.COLUMN_LIST_WIDTH, area)!;
    const least = textLengthIn(ViewConfig.COLUMN_LIST_LEAST_WIDTH, area)!;
    return Math.min(Math.round(Math.max(px, least)), box.width - box.start);
  }

  /** Measures the days at the width they have, and puts each where it goes. */
  private _work(
    list: HTMLElement,
    box: Columns.ColumnsBox,
    columnPx: number,
    room: number,
    fills: boolean,
  ): Layout {
    const width = this._saysNothing ? box.width - box.start : columnPx;
    const heights = this._measure(list, width);
    // The same rows in the same room, which most updates are, are left alone.
    const now = [box.width, width, room, fills].join();
    const last = this._layout;
    const isSame = last && this._workedFor === now && this._same(last);
    if (isSame && JSON.stringify(heights) === JSON.stringify(last.heights)) return last;
    this._workedFor = now;
    const { days } = this._drawn!;
    const opensAt = this._drawn!.columns[0]?.[0]?.from ?? 0;
    const known = days.map((day, at) => ({
      key: dayKey(day),
      rows: dayRowCount(day) - (at === 0 ? opensAt : 0),
    }));
    const inView = Columns.columnsIn(box, width);
    const plan = Columns.planInView(heights, inView, room, fills);
    return {
      plan: plan ?? Columns.planScrolling(heights, room),
      days: known,
      heights,
      inView,
      width,
      tallest: room,
    };
  }

  /** Whether all there is to draw is one line saying there is nothing, which spans the card. */
  private get _saysNothing(): boolean {
    const { days } = this._drawn!;
    return days.length === 1 && !days[0].todos && days[0].events.every((each) => each._isEmptyDay);
  }

  /** Whether the days drawn stand where a layout puts them. */
  private _same({ plan, heights, tallest }: Layout): boolean {
    const draw = this._drawn!;
    const shift = draw.columns[0]?.[0]?.from ?? 0;
    return (
      draw.beside &&
      draw.scrolls === plan.scrolls &&
      draw.columns.length === plan.columns.length &&
      draw.columns.every(
        (parts, column) =>
          parts.length === plan.columns[column].length &&
          parts.every((part, at) => {
            const { day, from, to } = plan.columns[column][at];
            const by = day === 0 ? shift : 0;
            const cut = to === from + 1 && heights[day].rows[from] > tallest ? tallest : undefined;
            return (
              part.day === day &&
              part.from === from + by &&
              part.to === to + by &&
              part.cutPx === cut
            );
          }),
      )
    );
  }

  /** Writes the sizes the stylesheet draws the columns with, which no render binds. */
  private _write(list: HTMLElement, layout: Layout, wide: number, height: number): void {
    const { width, inView, plan } = layout;
    const beyond = Math.max(0, plan.columns.length - inView);
    const scrolled = plan.scrolls ? beyond * (width + Columns.COLUMN_GAP) : 0;
    const today = this._drawn!.days.findIndex((day) => dayKey(day) === todayKey());
    put(list, 'margin-inline-start', '');
    this._setWidth(list, width);
    put(list, 'width', `${wide + scrolled}px`);
    // Of one width to whatever lays the card out, however many columns there are: where CSS from
    // outside puts the header beside the days, the area would else take its width from here. A little
    // less than the card's, so that it reaches no further than the area and adds nothing to scroll.
    const counted = this._host.calendarPx() - LESS;
    put(list, 'margin-inline-end', `${counted - wide - scrolled}px`);
    put(list, 'height', `${height}px`);
    if (today >= 0) this._writeToday(list, today, layout.heights[today].date);
  }

  /** Says how tall today's date is, which its dot is placed in. */
  private _writeToday(list: HTMLElement, today: number, height: number): void {
    const parts = this._drawn!.columns.flat();
    const boxes = list.querySelectorAll(':scope > .list-part');
    const cell =
      boxes[parts.findIndex(({ day }) => day === today)]?.querySelector<HTMLElement>(
        '.date-column',
      );
    if (cell) put(cell, '--today-date-height', `${height}px`);
  }

  /** Writes a column's width on everything that takes one, and what cuts an item taller than it. */
  private _setWidth(list: HTMLElement, width: number | null): void {
    this._width = width;
    const value = width === null ? '' : `${width}px`;
    const parts = this._drawn!.columns.flat();
    list.querySelectorAll<HTMLElement>(':scope > .list-part').forEach((box, at) => {
      const cut = parts[at]?.cutPx;
      put(box, 'width', value);
      put(box, 'max-height', cut === undefined ? '' : `${cut}px`);
    });
    for (const each of list.querySelectorAll<HTMLElement>(':scope > .list-note')) {
      put(each, 'width', value);
    }
  }

  //---------------------------------------------------------------------------
  // MEASURING
  //---------------------------------------------------------------------------

  /** Each day's heights at a width. */
  private _measure(list: HTMLElement, width: number): Columns.DayHeights[] {
    const draw = this._drawn!;
    const { days } = draw;
    this._setWidth(list, width);
    fitTitles(list);
    const rows = this._readRows(list);
    const { _dates: dates, _againDates: again } = this;
    const opens = (draw.columns[0]?.[0]?.from ?? 0) > 0;
    return days.map((_day, at): Columns.DayHeights => {
      const parting = partingOf(days, at);
      const lead = this._leads.get(parting);
      const top = this._leads.get(`${parting}^`);
      return {
        rows: rows[at],
        gap: this._gap,
        date: dates[at],
        again: again[at] || dates[at],
        lead: lead ?? top ?? 0,
        top: top ?? (at === 0 || parting === '' ? 0 : (lead ?? 0)),
        ...(at === 0 && opens && { goesOn: true }),
      };
    });
  }

  /**
   * Reads each day's rows off the page, and with them the dates, the gaps and what parts the days.
   *
   * A row is as tall in any column as in another, so where the days stand now makes no difference.
   * Only a day lower than its date stretches its rows, and those are read by what they hold.
   */
  private _readRows(list: HTMLElement): number[][] {
    const draw = this._drawn!;
    const { days } = draw;
    const config = this._host.config();
    if (this._leadsOf !== config) {
      this._leadsOf = config;
      this._leads.clear();
      this._gap = 0;
    }
    const scale = drawnScale(list);
    const boxes = [...list.querySelectorAll<HTMLElement>(':scope > .list-part')];
    const rows: number[][] = days.map(() => []);
    const dates = (this._dates = days.map(() => 0));
    const again = (this._againDates = days.map(() => 0));
    const parting = days.map((_day, at) => partingOf(days, at));
    let index = 0;
    for (const parts of draw.columns) {
      let above: DOMRect | null = null;
      for (const part of parts) {
        const box = boxes[index];
        index += 1;
        const read = box ? readPart(box, scale, this._gap) : null;
        if (!read) continue;
        const { frame } = read;
        this._gap = read.gap;
        if (part.from > 0) again[part.day] = read.date;
        else dates[part.day] = read.date;
        rows[part.day].push(...read.rows);
        if (part.from === 0) {
          // Beside each other the boxes' margins don't collapse, and a day drawn before it was
          // measured may stand in the wrong column, so nothing is read against the day above.
          const lead =
            above === null
              ? read.lead
              : draw.beside
                ? read.lead + computedPx(getComputedStyle(box).marginTop)
                : (frame.top - above.bottom) / scale;
          this._leads.set(`${parting[part.day]}${above === null ? '^' : ''}`, Math.max(0, lead));
        }
        above = frame;
      }
    }
    return rows;
  }

  /**
   * Hears of anything drawn that changes size by itself, a font or a picture arriving late. The
   * area's own size `ColumnsFit` hears of.
   */
  private _observe(list: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    const watch = (this._watch ??= watchSizes((boxes) => {
      for (const { target } of boxes) this._stale.add(target);
      this._resized();
    }));
    const now = new Set<Element>(list.querySelectorAll(':scope > .list-part'));
    for (const each of this._watched) if (!now.has(each)) watch.unobserve(each);
    for (const each of now) if (!this._watched.has(each)) watch.observe(each);
    this._watched = now;
  }

  //---------------------------------------------------------------------------
  // KEEPING THE READER'S PLACE
  //---------------------------------------------------------------------------

  /** Notes what is being read and what has focus, before the days move. */
  private _hold(list: HTMLElement): void {
    const focused = this._host.focusedInCard();
    const row = focused?.closest('tr');
    const at = row && list.contains(row) ? this._placeOf(list, row) : null;
    if (at && focused) {
      const { column } = this._find(list, at)!;
      const inView = this._inView;
      const seen =
        inView === 0 || (column >= this._firstOfPage && column < this._firstOfPage + inView);
      this._focus = { ...at, nth: focusables(row!).indexOf(focused), seen };
    }
    if (this._onTrack) return;
    this._arrive ??= this._layout ? this._here() : 'start';
  }

  /** The first row in view of columns that become one, and how far down the screen it stands. */
  private _down(list: HTMLElement): (RowPlace & { readonly down: number }) | null {
    const here = this._here();
    const found = here !== 'start' && this._find(list, here);
    return found ? { ...here, down: found.row.getBoundingClientRect().top } : null;
  }

  /**
   * The row read in one column that is to be columns again: the one they had first, as long as it is
   * still on screen, else the topmost, where the list was scrolled past its start.
   */
  private _comesBack(list: HTMLElement, area: HTMLElement): Arrival | null {
    const { top: from, bottom: to } = area.getBoundingClientRect();
    const [top, bottom] = [Math.max(0, from), Math.min(window.innerHeight, to)];
    const left = this._left;
    const at = left && this._find(list, left)?.row.getBoundingClientRect();
    if (at && at.bottom > top && at.top < bottom) return left;
    // Scrolled back to the toolbar, as it takes to switch them on again.
    if (list.getBoundingClientRect().top >= top) return this._kept?.off ? left : null;
    for (const row of list.querySelectorAll('.day-table tr:not(.event-gap-row)')) {
      if (row.getBoundingClientRect().top < top) continue;
      const place = this._placeOf(list, row);
      return place && { ...place, down: 'card' };
    }
    return null;
  }

  /**
   * Where the columns are scrolled to. Said even for the first one: as the columns are laid out,
   * WebKit follows a snap point of its own choosing unless told where to stand.
   */
  private _here(): RowPlace | 'start' {
    const run = this._onTrack;
    if (run) return (!run.atStart && run.placeAt()) || 'start';
    return ((this._firstOfPage > 0 || this._opening) && this._firstRow()) || 'start';
  }

  /** The first row of a column, the first in view where none is named. */
  private _firstRow(column = this._firstOfPage): RowPlace | null {
    const part = this._drawn?.columns[column]?.[0];
    return part ? this._place(part.day, part.from) : null;
  }

  private _place(day: number, row: number): RowPlace {
    const drawn = this._drawn!.days[day];
    const key = dayRowKey(drawn, row);
    const identity = dayRowIdentity(drawn, row);
    return {
      day: dayKey(drawn),
      row,
      ...(key !== undefined && { key }),
      ...(identity !== undefined && { identity }),
    };
  }

  private _placeOf(list: HTMLElement, row: Element): RowPlace | null {
    const box = row.closest('.list-part');
    const boxes = [...list.querySelectorAll(':scope > .list-part')];
    const part = this._drawn?.columns.flat()[box ? boxes.indexOf(box) : -1];
    if (!part) return null;
    const rows = [...box!.querySelectorAll('.day-table tr:not(.event-gap-row)')];
    return this._place(part.day, part.from + Math.max(0, rows.indexOf(row)));
  }

  /**
   * The row a place names, as drawn now, and the column it stands in; of a day no longer drawn, the
   * first of the day read next, or of the last.
   */
  private _find(list: HTMLElement, place: RowPlace): { row: Element; column: number } | null {
    const draw = this._drawn!;
    const { days } = draw;
    const next = nextDay(days, place.day);
    const of = days[next < 0 ? days.length - 1 : next];
    if (!of) return null;
    const at = dayKey(of) === place.day ? rowOf(of, place) : 0;
    const boxes = list.querySelectorAll(':scope > .list-part');
    const first = draw.run?.from ?? 0;
    let index = 0;
    for (const [each, parts] of draw.columns.entries()) {
      const column = first + each;
      for (const { day, from, to } of parts) {
        const box = boxes[index];
        index += 1;
        if (days[day] !== of || at >= to) continue;
        const rows = box.querySelectorAll('.day-table tr:not(.event-gap-row)');
        const row = rows[Math.max(0, at - from)];
        return row ? { row, column } : null;
      }
    }
    return null;
  }

  /** Once the days stand where they go: binds the area, and brings back place and focus. */
  private _settle(): void {
    const list = this._host.renderRoot().querySelector<HTMLElement>('.list-columns');
    const area = list?.closest<HTMLElement>('.content-container');
    if (!list || !area || !this._drawn) return;
    this._bind(area);
    const here = this._host.pageShown() === this._host.pageRequested();
    const whole = here && !this._host.pagePartial();
    const arrive = here ? this._arrive : null;
    // A calendar still to answer may move the place looked for, never the page's start.
    if (whole || arrive === 'start') this._arrive = null;
    if (whole) this._settledOn = this._host.pageShown();
    if (arrive === 'end') this._scrollTo(this._mostScrolled, false);
    else if (arrive === 'start') this._scrollTo(0, false);
    else if (arrive) {
      const found = this._find(list, arrive);
      if (this._layout) this._scrollTo(found?.column ?? 0, false);
      if (found && typeof arrive.down === 'number') {
        this._scrollPage(found.row, found.row.getBoundingClientRect().top - arrive.down);
      } else if (arrive.down === 'card') area.closest('ha-card')?.scrollIntoView?.(NEAREST);
      else if (found && !this._layout) found.row.scrollIntoView?.(NEAREST);
    }

    const focus = this._focus;
    this._focus = null;
    if (focus && this._host.focusedInCard() === null) {
      const found = this._find(list, focus);
      const target = found && (focusables(found.row)[focus.nth] ?? focusables(found.row)[0]);
      (target as HTMLElement | null)?.focus({ preventScroll: true });
    }
    if (focus?.seen) this._show(list, focus);
    this._read(area);
    measureEdges(area);
  }

  /**
   * Scrolls what the list scrolls with to have a row where it stood. Where that is the page, a menu
   * open on the card would go along and leave a page nobody can press, so it closes first, and focus
   * goes to what is being read.
   */
  private _scrollPage(row: Element, by: number): void {
    if (Math.abs(by) < 1) return;
    const closed = verticalScrollerOf(row) !== this._area && this._host.closeModeMenu();
    scrollBehind(row, by);
    if (!closed) return;
    // A second tap meant for the menu would land on whatever came up under it.
    this._unguard?.();
    this._unguard = guardPress(this._host.renderRoot());
    // The row itself where nothing in it can be pressed.
    focusOn((focusables(row)[0] ?? row) as HTMLElement);
  }

  /** Listens to the events area drawn now, or to none. */
  private _bind(area: HTMLElement | null): void {
    if (this._area === area) return;
    this._area?.removeEventListener('scroll', this._onScroll);
    this._area?.removeEventListener('focusin', this._onFocus);
    this._area?.removeEventListener('mousedown', this._onPress);
    this._area = area;
    area?.addEventListener('scroll', this._onScroll, { passive: true });
    area?.addEventListener('focusin', this._onFocus);
    area?.addEventListener('mousedown', this._onPress, { passive: true });
  }

  //---------------------------------------------------------------------------
  // SCROLLING
  //---------------------------------------------------------------------------

  /** How many columns are in view, or 0 while there are none. */
  private get _inView(): number {
    return this._onTrack?.size!.inView ?? this._layout?.inView ?? 0;
  }

  /** The first column in view at the end of the range. */
  private get _mostScrolled(): number {
    const layout = this._layout;
    return layout ? Math.max(0, layout.plan.columns.length - layout.inView) : 0;
  }

  private readonly _onScroll = (ev: Event): void => {
    if (this._onTrack) return;
    if (ev.target === this._area && this._area!.clientWidth === this._wide) this._read(this._area!);
  };

  /** Reads which column is first in view. */
  private _read(area: HTMLElement): void {
    if (this._onTrack) return;
    const layout = this._layout;
    if (!layout) {
      this._firstOfPage = 0;
      return;
    }
    const step = layout.width + Columns.COLUMN_GAP;
    if (this._going !== null) {
      // There, or turned around by the reader's own hand.
      const toGo = Math.abs(Math.abs(area.scrollLeft) - this._going * step);
      if (toGo < 2 || toGo > this._toGo + 2) this._going = null;
      this._toGo = toGo;
    }
    this._firstOfPage = Math.min(this._mostScrolled, Math.round(Math.abs(area.scrollLeft) / step));
  }

  private _scrollTo(column: number, animated = true): void {
    const run = this._onTrack;
    if (run) {
      run.goTo(column, animated);
      return;
    }
    const layout = this._layout;
    const area = this._area;
    if (!layout || !area) return;
    const to = Math.max(0, Math.min(this._mostScrolled, column));
    const left = to * (layout.width + Columns.COLUMN_GAP);
    this._going = animated ? to : null;
    this._toGo = Infinity;
    area.scrollTo?.({
      left: this._host.cardRightToLeft() ? -left : left,
      behavior: animated && !prefersReducedMotion() ? 'smooth' : 'instant',
    });
  }

  /** The first column in view once a scroll under way has ended. */
  private get _reading(): number {
    if (this._onTrack) return this._onTrack.top;
    return Math.min(this._mostScrolled, this._going ?? this._firstOfPage);
  }

  /** The date a press is about to focus, and nothing else is. */
  private _pressedDate: EventTarget | undefined;

  /** A press focuses right after this, before any other task, a finger's as well, once it has lifted. */
  private readonly _onPress = (ev: Event): void => {
    this._pressedDate = ev.composedPath().find((each) => dayControlOn(each) !== undefined);
    if (this._pressedDate) setTimeout(() => (this._pressedDate = undefined));
  };

  /** Whether focus leaves the columns where they stand, as it is given (`stay`). */
  private _stays = false;

  /**
   * Gives focus without bringing its column into view: back from a day, they stand as they were left.
   *
   * @param focus - Gives it
   */
  stay(focus: () => void): void {
    const area = this._area;
    const left = area?.scrollLeft;
    this._stays = true;
    focus();
    this._stays = false;
    // The edge keeps a ring clear of itself (`edge-fade.ts`).
    if (area && area.scrollLeft !== left) area.scrollLeft = left!;
  }

  /** Brings a focused item's column wholly into view. */
  private readonly _onFocus = (ev: FocusEvent): void => {
    // A date pressed opens its day from where it is, in a column cut off as well.
    if (this._stays || ev.target === this._pressedDate) return;
    const area = this._area;
    const list = area?.querySelector<HTMLElement>('.list-columns');
    const column = list && this._inView > 0 && this._columnOf(list, ev.target as Element);
    if (typeof column !== 'number') return;
    // Focus may come right after a scroll nothing has told of yet.
    this._read(area!);
    // At once for a key on fixed pages: the area's edge brings what is focused clear itself
    // (`edge-fade.ts`), which stops a scroll on its way. A press keeps its item under the finger.
    const key = !this._onTrack && (ev.target as Element).matches(':focus-visible');
    this._showColumn(column, !key);
  };

  /** The column something drawn stands in, or null for none. */
  private _columnOf(list: HTMLElement, element: Element): number | null {
    const box = element.closest('.list-part');
    const at = box ? [...list.querySelectorAll(':scope > .list-part')].indexOf(box) : -1;
    const columns = this._drawn?.columns.flatMap((parts, column) => parts.map(() => column));
    const drawn = columns?.[at];
    return drawn === undefined ? null : drawn + (this._drawn!.run?.from ?? 0);
  }

  /** Scrolls no further than it takes to have a row in view. */
  private _show(list: HTMLElement, place: RowPlace): void {
    const found = this._find(list, place);
    if (!found) return;
    if (this._inView === 0) {
      found.row.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    this._showColumn(found.column, false);
  }

  private _showColumn(column: number, animated: boolean): void {
    const inView = this._inView;
    if (column < this._reading) this._scrollTo(column, animated);
    else if (column >= this._reading + inView) this._scrollTo(column - inView + 1, animated);
  }

  /**
   * Brings an item into view, as one a search picked.
   *
   * @param item - The item, or something in it
   */
  showItem(item: Element): void {
    const list = item.closest<HTMLElement>('.list-columns');
    const row = item.closest('tr');
    const place = list && row && this._drawn && this._placeOf(list, row);
    if (place && this._inView > 0) this._show(list, place);
  }

  /**
   * Has an item's column stand first in view, where the days stand side by side: what a reader was
   * at before the events area was built anew or drawn another view.
   *
   * @param item - The item, or something in its day; null for none, which leaves them as they are
   * @returns Whether the days stand side by side
   */
  columnFirst(item: Element | null): boolean {
    if (!this.beside) return false;
    const list = item?.closest<HTMLElement>('.list-columns');
    const column = list && this._columnOf(list, item!);
    if (typeof column === 'number') this._scrollTo(column, false);
    return true;
  }

  /** The row that stands first in view; null on the page's first, undefined where there are no columns. */
  firstRow(): Element | null | undefined {
    if (!this.beside) return undefined;
    const list = this._area?.querySelector<HTMLElement>('.list-columns');
    const run = this._onTrack;
    const place = run
      ? run.atStart
        ? null
        : run.placeAt()
      : this.scrolledDay() && this._firstRow();
    return (list && place && this._find(list, place)?.row) ?? null;
  }

  /** The first item that takes focus in the columns in view from one on. */
  private _itemFrom(list: HTMLElement, first: number): HTMLElement | undefined {
    const boxes = [...list.querySelectorAll(':scope > .list-part')];
    const from = this._drawn!.run?.from ?? 0;
    const columns = this._drawn!.columns.flatMap((parts, column) => parts.map(() => from + column));
    const seen = boxes.filter(
      (_box, at) => columns[at] >= first && columns[at] < first + this._inView,
    );
    const cells = seen.flatMap((box) => [...box.querySelectorAll('td:not(.date-column)')]);
    return cells.flatMap(focusables)[0] as HTMLElement | undefined;
  }

  /**
   * The keys on the columns: ← and → a column, Home and End to the page's ends, and on the area
   * itself Enter to the first item in view. Focus on an item they scroll away goes to the first one
   * in view then, or to the area.
   *
   * @param ev - The key
   * @returns Whether it was one of theirs
   */
  handleColumnsKeyDown(ev: KeyboardEvent): boolean {
    const area = this._area;
    const list = area?.querySelector<HTMLElement>('.list-columns');
    if (!this.scrolls || !area || !list || !ev.composedPath().includes(area)) return false;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false;
    const target = ev.composedPath()[0] as Element;
    if (ev.key === 'Enter') {
      const item = target === area ? this._itemFrom(list, this._reading) : undefined;
      if (!item) return false;
      ev.preventDefault();
      item.focus({ preventScroll: true });
      return true;
    }
    const run = this._onTrack;
    if (run && ev.key === 'Home') {
      ev.preventDefault();
      this._host.turnHome();
      area.focus({ preventScroll: true });
      return true;
    }
    const forward = this._host.cardRightToLeft() ? 'ArrowLeft' : 'ArrowRight';
    const to =
      ev.key === 'Home'
        ? 0
        : ev.key === 'End'
          ? (run?.lastKnown ?? this._mostScrolled)
          : ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'
            ? this._reading + (ev.key === forward ? 1 : -1)
            : null;
    if (to === null) return false;
    ev.preventDefault();
    this._scrollTo(to);
    const column = this._columnOf(list, target) ?? this._reading;
    if (column < this._reading || column >= this._reading + this._inView) {
      (this._itemFrom(list, this._reading) ?? area).focus({ preventScroll: true });
    }
    return true;
  }

  /** Back to the page's first column, as Home shows it. */
  toStart(): void {
    if (this._onTrack) {
      if (this._host.pageRequested() === null) this._onTrack.toStart();
      return;
    }
    if (!this.beside) return;
    this._before = [];
    this._pressed = 0;
    this._picked = null;
    if (this._opening) {
      this._opening = null;
      this._host.requestUpdate();
    }
    this._scrollTo(0);
  }

  /**
   * The day the reader has scrolled to, which a switch to another view carries.
   *
   * @returns The day asked for last while it is in view, else the first in view, or null on the
   *   page's first
   */
  scrolledDay(): Date | null {
    const run = this._onTrack;
    if (run) return run.atStart ? null : Paging.pageStart(run.dayRead);
    if (this.beside && this._picked !== null && this._drawn) {
      const { columns, days } = this._drawn;
      const at = columns.findIndex((parts) =>
        parts.some(({ day }) => dayKey(days[day]) === this._picked),
      );
      if (at >= this._firstOfPage && at < this._firstOfPage + this._layout!.inView) {
        return Paging.pageStart(this._picked);
      }
    }
    if (!this.beside || (this._firstOfPage === 0 && this._leftOut.length === 0)) return null;
    const place = this._firstRow();
    return place ? Paging.pageStart(place.day) : null;
  }

  /**
   * Puts a day's column first, once its page is drawn: one picked, on whichever page it is. The way
   * back from there is not the one that led here.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  toDay(day: string): void {
    if (this._onTrack) this._onTrack.toDay(day);
    if (!this.active || this._onTrack) return;
    this._turnedElsewhere();
    this._before = [];
    this._pressed = 0;
    this._opening = this._kept = null;
    this._picked = day;
    this._arrive = { day, row: 0 };
    this._host.requestUpdate();
  }

  /**
   * Has a day in view that the page holds, as one the reader comes back to: one it may have left out as
   * read, or further on than the columns in view.
   *
   * @param day - The day, `YYYY-MM-DD`
   */
  bringBack(day: string): void {
    if (this._onTrack) this._onTrack.showDay(day);
    else if (this._leftOut.includes(day)) this.toDay(day);
  }

  /** The day the page asked for opens inside of, after rows of it the page before listed; else null. */
  get opensInside(): Date | null {
    const top = this._onTrack?.placeAt();
    if (top) return top.row > 0 ? Paging.pageStart(top.day) : null;
    const at = this.active && this._opening;
    return at && at.row > 0 ? Paging.pageStart(at.day) : null;
  }

  /**
   * The part of a day something pressed stands in, where the day goes on there from another column.
   *
   * @param pressed - What was pressed
   * @returns Its first row, to be found again (`partControl`), or null for any other part
   */
  partGoingOn(pressed: Element): RowPlace | null {
    const list = this._area?.querySelector<HTMLElement>('.list-columns');
    const row = pressed.closest('.list-part')?.querySelector('.day-table tr');
    const place = this._inView > 0 && list && row ? this._placeOf(list, row) : null;
    return place && place.row > 0 ? place : null;
  }

  /**
   * Has a day drawn that the columns are to show, where they scroll on and it is further than what they
   * draw, as in a narrower card.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @returns Whether what is drawn will do; if not, another draw was asked for
   */
  reaches(day: string): boolean {
    const { columns, days } = this._drawn ?? { columns: [], days: [] };
    const isDrawn = columns.some((parts) => parts.some((part) => dayKey(days[part.day]) === day));
    return isDrawn || !this._onTrack?.bringDay(day);
  }

  /**
   * Where a day stands, to tell later whether it still does: another width, another text size or other
   * events may have put it in another column, or the columns elsewhere.
   *
   * @param day - The day, `YYYY-MM-DD`
   * @param part - The part of it, where it goes on from another column
   * @returns The same for as long as nothing of it changed, or null while there are no columns
   */
  standsAt(day: string, part: RowPlace | null): string | null {
    const list = this._area?.querySelector<HTMLElement>('.list-columns');
    if (this._inView === 0 || !list || !this._drawn) return null;
    const width = this._onTrack?.size!.width ?? this._layout?.width;
    const column = this._find(list, part ?? { day, row: 0 })?.column;
    return [column, this._onTrack?.top, this._inView, width].join();
  }

  /**
   * What takes focus on the way back to such a part, where the day's own date is out of view: a date
   * that goes on is for the eye alone, so it is the first item under it.
   *
   * @param part - The part, by its first row
   * @returns The control, or undefined where the date is in view or nothing there can be pressed
   */
  partControl(part: RowPlace): HTMLElement | undefined {
    const list = this._area?.querySelector<HTMLElement>('.list-columns');
    if (this._inView === 0 || !list) return undefined;
    // It may just have been scrolled to where it stood, which nothing has told of yet.
    this._read(this._area!);
    const date = this._find(list, { day: part.day, row: 0 });
    const found = this._find(list, part);
    if (!date || !found || date.column >= this._reading) return undefined;
    return focusables(found.row)[0] as HTMLElement | undefined;
  }

  /** The day the page is read from, `YYYY-MM-DD`, where that is not its first; else null. */
  get readFrom(): string | null {
    const first = this._leftOut.length > 0 && !this.runs ? this._drawn?.days[0] : undefined;
    return first ? dayKey(first) : null;
  }

  //---------------------------------------------------------------------------
  // PAGES
  //---------------------------------------------------------------------------

  /** Forgets the way back once another page was asked for than one turned to here, or another card. */
  private _turnedElsewhere(): void {
    const page = this._host.pageRequested();
    // The card as its author has it: picked List or Column List, it is no other.
    const config = this._host.authoredConfig();
    if (page === this._page && config === this._pagesOf) return;
    this._page = page;
    this._pagesOf = config;
    this._opening = this._left = this._picked = this._kept = null;
    this._before = [];
    this._pressed = 0;
    this._arrive = 'start';
  }

  /** Whether the list drawn turns whole windows, which no page may start inside. */
  get readsWholeWindows(): boolean {
    return this.active && this._readsWholeWindows;
  }

  /** Whether the author limits the days at all, unfolded or not, which keeps them to pages. */
  private get _limits(): boolean {
    return ViewConfig.listKeepsPages(
      ViewConfig.resolveEffectiveConfig(this._host.config(), 'list'),
      (entry) => this._host.entryHidden(entry),
    );
  }

  /**
   * Whether what a page draws depends on the day it starts with, so that one started inside the
   * window would leave out other events than one column does: a limit and a skip count from its
   * first day, and one that lists the latest day first reads back in time while › goes on in it. A
   * calendar the card shows nothing of limits nothing.
   */
  private get _readsWholeWindows(): boolean {
    return ViewConfig.listCountsFromPage(
      ViewConfig.resolveEffectiveConfig(this._host.config(), 'list'),
      (entry) => this._host.entryHidden(entry),
      this._host.isExpanded(),
    );
  }

  /**
   * Turns the page where the days run in columns. › goes on with the first day not wholly in view,
   * whole, so nothing is skipped and nothing is cut at its start; only a day too tall for a page
   * goes on where it was left. That day starts the next page, whose days are its own, or where they
   * can't be (`_readsWholeWindows`) the same page is drawn from there on, down to its last column,
   * and then the next one. ‹ goes back to what › came from, as it was read, and where there is none
   * through the columns, then to the days just before. While a page is on its way one press waits
   * for it, which the opposite one takes back.
   *
   * @param direction - `-1` for back, `1` for forward
   * @returns Whether it turned it; false for a view without columns
   */
  turnColumns(direction: -1 | 1): boolean {
    if (!this.beside || !this._drawn || this._host.isBeingEdited()) return false;
    if (this._onTrack) {
      this._onTrack.turn(direction);
      return true;
    }
    // A width the browser has not told of yet, which decides what was in view.
    if (this._area && this._area.clientWidth !== this._wide) this.refit();
    this._turnedElsewhere();
    this._picked = null;
    if (this._pressed) {
      if (this._pressed !== direction) this._pressed = 0;
      return true;
    }
    const back = direction < 0 ? this._before.pop() : undefined;
    if (back) {
      this._open(back.page === null ? null : Paging.pageStart(back.page), back.opening, back.at);
      this._page = this._host.pageRequested();
      return true;
    }
    if (this._pending) {
      this._pressed = direction;
      return true;
    }
    const layout = this._layout!;
    const first = this._reading;
    if (direction < 0) {
      if (first > 0) {
        this._scrollTo(first - layout.inView);
        return true;
      }
      this._host.turnWholePage(-1);
      this._page = this._host.pageRequested();
      this._opening = null;
      this._arrive = 'end';
      return true;
    }
    const at = first > 0 ? this._firstRow(first) : null;
    const before = [...this._before, { page: this._page, opening: this._opening, at }];
    const next = Columns.nextPageStart(layout.plan, first, layout.inView);
    if (next) {
      // The plan counts the first day from the row the page is read from.
      const row = next.row + (next.day === 0 ? this._drawn.columns[0][0].from : 0);
      const start = this._place(next.day, next.row > 0 ? row : 0);
      if (this._readsWholeWindows) {
        this._open(this._page === null ? null : Paging.pageStart(this._page), start, null);
      } else this._open(Paging.pageStart(start.day), next.row > 0 ? start : null, null);
    } else {
      this._host.turnWholePage(1);
      this._opening = null;
      this._arrive = 'start';
    }
    this._page = this._host.pageRequested();
    this._before = before;
    return true;
  }

  /** The events a day in view was loaded with, where that is not on the card's page. */
  eventsOn(day: Date): Types.CalendarEventData[] | undefined {
    const events = this._onTrack?.eventsOn(day);
    return events && this._host.shownOf([...events]);
  }

  /** Every event the days drawn were made of, where they are more than the card's page. */
  get eventsHeld(): Types.CalendarEventData[] | undefined {
    return this._onTrack?.heldEvents;
  }

  /** The calendars that failed for some of the days in view, which may be past the card's page. */
  get failedInView(): ReadonlyArray<string> {
    return this._onTrack?.failedIn(this._readable) ?? [];
  }

  /** Whether some of the days in view are asked for again, or still. */
  get awaitsInView(): boolean {
    return this._onTrack?.awaits(this._readable) ?? false;
  }

  /** Whether an event's calendar failed for the days it was loaded with, or undefined where none here was. */
  hasFailed(event: Types.CalendarEventData): boolean | undefined {
    return this._onTrack?.hasFailed(event);
  }

  /** The days in view, those of a column cut at the end as well where its titles can be read. */
  private get _readable(): Paging.PageRange | null {
    const run = this._onTrack;
    if (!run?.size) return null;
    const { width, inView } = run.size;
    const past = (this._area?.clientWidth ?? 0) - START - inView * (width + Columns.COLUMN_GAP);
    return run.readable(past >= READABLE_PX);
  }

  /**
   * Has a page the columns are to start with loaded without the days they hold.
   *
   * @param page - The page
   * @returns Whether it is on its way that way
   */
  gathersPage(page: string): boolean {
    return this.runs && gatherPage(this._host, page);
  }

  /**
   * Hears that events may have changed, for the days held beside the page's own.
   *
   * @param load - `live` for a change Home Assistant pushed, `reload` for a write or a refresh
   * @param afterWrite - The write a `reload` is for
   */
  columnsChanged(load: 'live' | 'reload', afterWrite?: number): void {
    this._run?.eventsChanged(load, afterWrite);
  }

  /** Whether the page asked for is not drawn yet with all its days where they go. */
  private get _pending(): boolean {
    return (
      this._again || this._settledOn !== this._host.pageRequested() || this._host.pagePartial()
    );
  }

  /** Turns on once where that was pressed while the page was on its way, whatever draws it now. */
  private _pressAgain(): void {
    const direction = this._pressed;
    if (direction === 0 || this._pending) return;
    this._pressed = 0;
    if (!this.turnColumns(direction)) this._host.turnWholePage(direction);
  }

  /** Opens a page, read from a row on, scrolled to a place on it. */
  private _open(day: Date | null, opening: RowPlace | null, at: RowPlace | null): void {
    this._host.goToPage(day);
    this._opening = opening;
    this._arrive = at ?? 'start';
    // The same page from another row loads nothing, so it is asked to draw here.
    if (this._host.pageRequested() === this._page) {
      this._layout = this._layout && { ...this._layout, days: [] };
      this._settledOn = undefined;
      if (at === null) this._scrollTo(0, false);
      this._host.requestUpdate();
    }
  }
}

/**
 * Fits the labels before the titles that scroll at the width their rows have now, as the card does a
 * frame later (`_measureTitleScroll`). A title that goes below its label makes its row taller: read
 * before, the rows would move the breaks, and the rows drawn anew for that would start unfitted.
 */
function fitTitles(list: HTMLElement): void {
  reserveScrollingLabelWidths(list.querySelectorAll<HTMLElement>('.event-title.title-scrollable'));
}

/** Writes a declaration only where it changes something, so that nothing is styled anew for it. */
function put(element: HTMLElement, property: string, value: string): void {
  if (element.style.getPropertyValue(property) === value) return;
  if (value) element.style.setProperty(property, value);
  else element.style.removeProperty(property);
}

/** The day itself, or the one read next where it is not among them; -1 for none. */
function nextDay(days: readonly Types.EventsByDay[], day: string): number {
  const keys = days.map(dayKey);
  const onward = keys[0] <= keys[keys.length - 1];
  return keys.findIndex((key) => (onward ? key >= day : key <= day));
}

/** Whether two days of as many rows draw anything else, or in another order. */
function drawsOthers(before: Types.EventsByDay, now: Types.EventsByDay): boolean {
  if (before.events === now.events && before.todos === now.todos) return false;
  for (let row = 0; row < dayRowCount(now); row += 1) {
    if (dayRowKey(before, row) !== dayRowKey(now, row)) return true;
  }
  return false;
}

/** Whether two drawings have the same rows in the same columns, and say the same at their ends. */
function sameColumns(one: ListColumnsDraw, other: ListColumnsDraw): boolean {
  const said = ({ columns, days, run }: ListColumnsDraw) =>
    JSON.stringify([
      columns.map((parts) =>
        parts.map(({ day, from, to, cutPx }) => [dayKey(days[day]), from, to, cutPx]),
      ),
      run?.from,
      [run?.before, run?.after].map(
        (note) => note && [note.edge, note.failed, note.column, +note.day],
      ),
    ]);
  return other.run !== undefined && said(one) === said(other);
}

/**
 * Reads a part of a day off the page: its rows, its date, the gap between two rows and what stands
 * above it in its box.
 *
 * A row is as tall in any column as in another. Only a day lower than its date stretches its rows, and
 * those are read by what they hold.
 */
function readPart(box: HTMLElement, scale: number, gapWas: number) {
  const table = box.querySelector<HTMLTableElement>(':scope > .day-table');
  if (!table) return null;
  const drawn = [...table.rows].filter((row) => !row.classList.contains('event-gap-row'));
  const between = table.querySelector('.event-gap-row');
  const gap = between ? between.getBoundingClientRect().height / scale : gapWas;
  const frame = table.getBoundingClientRect();
  const cell = table.querySelector<HTMLElement>('.date-column');
  const date = cell ? contentHeight(cell, scale) / scale : 0;
  const heights = drawn.map((row) => row.getBoundingClientRect().height / scale);
  const sum = heights.reduce((all, each) => all + each, 0) + gap * (drawn.length - 1);
  const rows =
    date + 1 >= sum ? drawn.map((row, at) => naturalHeight(row, scale) ?? heights[at]) : heights;
  return { gap, date, rows, frame, lead: (frame.top - box.getBoundingClientRect().top) / scale };
}

const todayKey = (): string => FormatUtils.getLocalDateKey(new Date());

/** What parts a day from the one before, as a key: a new week, a new month, or neither. */
function partingOf(days: Types.EventsByDay[], at: number): string {
  if (at === 0) return 'first';
  const [before, day] = [days[at - 1], days[at]];
  const week = day.weekNumber !== before.weekNumber ? 'week' : '';
  return `${week}${day.monthNumber !== before.monthNumber ? 'month' : ''}`;
}

const focusables = (within: Element): Element[] =>
  [...within.querySelectorAll(FOCUSABLE)].filter(
    (each) => !each.closest('[aria-hidden="true"]') && Helpers.isShown(each),
  );

/** How tall a date cell's content is: the date, the room over it, and the forecast and the entry under it. */
function contentHeight(cell: HTMLElement, scale: number): number {
  let top = Infinity;
  let bottom = -Infinity;
  let over = 0;
  for (const each of cell.children) {
    if (each.matches('.today-indicator-container, .label-name')) continue;
    const box = each.getBoundingClientRect();
    if (each.matches('.date-level')) {
      // The cell's own room over it, the event's beside it, which the box takes back (`.date-level`).
      const beside = cell.nextElementSibling;
      const kept = beside ? computedPx(getComputedStyle(beside).paddingTop) : 0;
      over = box.height + (kept + computedPx(getComputedStyle(each).marginTop)) * scale;
      continue;
    }
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  return Math.max(0, bottom - top) + over;
}

/** A row's own height, whatever its day's date stretches it to, or undefined where unreadable. */
function naturalHeight(row: HTMLTableRowElement, scale: number): number | undefined {
  const cell = [...row.cells].find((each) => !each.classList.contains('date-column'));
  if (!cell) return undefined;
  let top = Infinity;
  let bottom = -Infinity;
  for (const each of cell.children) {
    if (each.classList.contains('event-accent-bar')) continue;
    const box = each.getBoundingClientRect();
    if (box.height <= 0) continue;
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  if (bottom < top) return undefined;
  const { paddingTop, paddingBottom } = getComputedStyle(cell);
  return (bottom - top) / scale + computedPx(paddingTop) + computedPx(paddingBottom);
}
