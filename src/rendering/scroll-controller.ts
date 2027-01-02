/**
 * The events area's scrolling, as the card element runs it: days wider than the card that scroll
 * sideways, where they start, the rows that stay in place over a scrolling body, and whether the area
 * is a tab stop of its own.
 */

import { FADE, type FadePins, drawnScale, groundFor, measureEdges } from './edge-fade';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { boxesIn, computedPx, ownSize } from '../utils/content-box';
import { deepActiveElement } from '../utils/focus';
import * as HeadPin from '../utils/head-pin';
import * as Helpers from '../utils/helpers';
import * as Lanes from '../utils/lanes';
import { watchSizes } from '../utils/rests';

/**
 * What Tab reaches in the events area (`holdsFocusable`): an element with a tabindex of its own, as
 * an event, a day's add button and a month's cell have, and a button or a form field. Not a link:
 * Safari's Tab passes over links unless an option of its own is on, even with the Mac's keyboard
 * navigation on, which its Tab needs to reach a button at all.
 */
const FOCUSABLE =
  '[tabindex]:not([tabindex^="-"]), ' +
  ':is(button, input:not([type="hidden"]), select, textarea)' +
  // Grid's counts are there while they count nothing, two to a lane.
  ':not(:disabled, [hidden], [tabindex^="-"])';

/**
 * Whether anything drawn in `area` takes focus from Tab (`FOCUSABLE`). One inside an inert subtree,
 * or not drawn, does not count.
 *
 * @param area - The events area
 * @returns True where it holds such an element
 */
function holdsFocusable(area: Element): boolean {
  for (const element of area.querySelectorAll(FOCUSABLE)) {
    if (!element.closest('[inert]') && Helpers.isShown(element)) return true;
  }
  return false;
}

/**
 * The rows `syncHeadPin` may pin, what holds them and the scrolling events area. `head` is what
 * the card marks: a grid's head, a column view's grid, whose day headers stick, a wide month's
 * weekday names, or the row naming a list's lanes; `band` is the box holding a grid's all-day
 * band.
 */
interface HeadPinParts {
  readonly kind: 'grid' | 'column' | 'month' | 'lanes';
  readonly head: HTMLElement;
  readonly band?: HTMLElement;
  readonly grid: HTMLElement;
  readonly area: HTMLElement;
  /**
   * A grid's hour axis, where the browser has no subgrids and the boxes take its track as the card
   * measures it (`_readAxisTrack`): a late font widens it without resizing anything else watched.
   */
  readonly axis?: HTMLElement;
}

/** What a grid is given of its own layout (`_readFallback`). */
interface FallbackReading {
  readonly axis: string | null;
  readonly gap: string | null;
}

/** A grid's axis track in pixels, written only where the browser has no subgrids (`_readAxisTrack`). */
const AXIS_TRACK_PROPERTY = '--calendar-card-grid-axis-px';

/** A grid's gutter as written, set only where the card resolves it (`_readGutter`). */
export const GUTTER_PROPERTY = '--calendar-card-grid-gutter';

/** A grid's gutter in pixels, written only where the card resolves it (`_readGutter`). */
const GUTTER_PX_PROPERTY = '--calendar-card-grid-gap-px';

/**
 * A grid's gutter as written, where the card resolves it.
 *
 * @param grid - The grid
 * @returns The gutter, or an empty text where the grid takes it as it is
 */
const gutterAsWritten = (grid: HTMLElement): string =>
  grid.style.getPropertyValue(GUTTER_PROPERTY).trim();

/**
 * How far down a grid's band stays pinned under its head, written only where the browser has no
 * subgrids (`_writeHeadPin`).
 */
const BAND_TOP_PROPERTY = '--calendar-card-grid-band-top';

/** How long the fade is under the dates of hours that scroll through the whole day. */
const UNDER_DATES = 4;

/** The same at their foot, where a count of what comes later stands. */
const OVER_FOOT = 12;

/** The rule under a wide month's pinned weekday names, in CSS pixels. */
const MONTH_RULE = 1;

/** The room List's lanes leave before their dates and their band, in CSS pixels. */
const LANE_START = 8;

/** What the scrolling body asks of the card. */
export interface ScrollHost {
  /** Runs what measures with a day's motion held where it ends. */
  atRest(run: () => void): void;
  /** Settles once what was asked to be drawn is. */
  cardDrawn(): Promise<unknown>;
  dayIsOpen(): boolean;
  effectiveConfig(): Types.Config;
  effectiveView(): Types.EffectiveView;
  fitConfig(): Types.Config;
  focusedInCard(): Element | null;
  /** The rows over Grid's hours were pinned, or their size or the hours' changed. */
  gridPinned(): void;
  /** What stays over the events area was measured, and the fade under it. */
  headPinned(): void;
  isConnected(): boolean;
  isInitialLoad(): boolean;
  /** Where List's dates end in the area while its lanes scroll under them, else null. */
  laneDatesEnd(area: HTMLElement): number | null;
  /** How many lanes the layout on screen draws. */
  lanesDrawn(): ReadonlyArray<unknown>;
  listLanesScroll(): boolean;
  /** Whether List's columns are more than are in view, and what they keep clear while drawn. */
  listColumnsScroll(): boolean;
  listColumnsPins(): FadePins | undefined;
  /** Whether they scroll on without an end. */
  columnsRun(): boolean;
  /** Whether Grid's days slide through the area on a track of their own (`grid-run.ts`). */
  gridSlides(): boolean;
  measuredWidthPx(): number | null;
  pageShown(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  /** The layout on screen. */
  shownFit(): ViewConfig.ColumnFit;
}

/** Where one day's part of the area starts while its lanes scroll, and its width (`_holdDayHead`). */
const DAY_START_PROPERTY = '--calendar-card-grid-day-start';
const DAY_ROOM_PROPERTY = '--calendar-card-grid-day-room';

/**
 * One card's events area as it scrolls, in every view. The card asks it which way the body scrolls,
 * and tells it when it has rendered, when a width was measured and when it leaves the page.
 */
export class ScrollController {
  constructor(private readonly _host: ScrollHost) {}

  /**
   * The layout and page the card last drew, so another of either starts a crammed area at its
   * first day, and a list's scrolling lanes at their first lane (`syncDaysScrollStart`), while a
   * redraw of the same keeps the user's own scroll.
   */
  private _daysScrollDrawn: { view: string; page: string } | null = null;

  /** Whether the events area scrolled sideways as it was last drawn (`syncDaysScrollStart`). */
  private _scrolledSideways = false;

  /**
   * Whether the events area scrolls up and down and holds nothing that takes focus, which gives it
   * a tab stop of its own (`syncAreaScrollStop`, backlog item 759).
   */
  areaScrollsAlone = false;

  /**
   * The events area while it has focus, which keeps it a tab stop for as long, whatever is drawn
   * meanwhile: a skip's destination (backlog item 784), or an area whose last events went.
   */
  private _held: HTMLElement | null = null;

  /** Whether focus is being sent to the area, which the draw before it makes a stop. */
  private _sending = false;

  /** Whether the area takes a tab stop beside those its sideways scrolling gives it. */
  get areaStops(): boolean {
    return this.areaScrollsAlone || this._sending || this._held !== null;
  }

  /** What `_watchArea` observes: the events area and the elements it draws directly. */
  private _areaWatch: ResizeObserver | null = null;
  private _areaWatched: Element[] = [];

  /** Watches the rows pinned over a scrolling events area, and the area (`syncHeadPin`). */
  private _headPinObserver: ResizeObserver | null = null;
  private _headPinWatched: HeadPinParts | null = null;
  private _gutterProbe: { room: HTMLElement; rest: HTMLElement; gutter: string } | null = null;

  /** The day headers a column view's pin also watches, while a day draws an overdue entry. */
  private _headPinHeaders = new Set<Element>();

  /**
   * Whether the names of Grid's lanes scroll out of view with their head, which is too tall to stay:
   * the events then say themselves whose they are. Nothing an event draws changes the head's height
   * or the hours', so what this turns on never turns it off.
   */
  headScrollsAway = false;

  get scrollsSideways(): boolean {
    return (
      this._host.listLanesScroll() ||
      this._host.listColumnsScroll() ||
      this._host.gridSlides() ||
      this.daysScroll
    );
  }

  /**
   * Whether Columns' or Grid's days are wider than the card and scroll sideways in the events area
   * (`daysScrollPx`, `days-scroll` on the card), so the rows it pins stay pinned.
   */
  get daysScroll(): boolean {
    return this.daysScrollPx > 0;
  }

  /**
   * Whether it is Grid's lanes that scroll: one day whose lanes need more room than the card has
   * (backlog item 773). Its date stays in view with the hours, and a swipe over the lanes stops at
   * the last one rather than turning the day.
   */
  get dayLanesScroll(): boolean {
    return (
      this._host.effectiveView() === 'grid' &&
      (this._host.dayIsOpen() || !this._crams('grid')) &&
      this.daysScroll
    );
  }

  /** Whether a view's days are held below `min_day_width`, by the author or an open to-do sidebar. */
  private _crams(view: Types.EffectiveView): boolean {
    return ViewConfig.holdsDays(this._host.fitConfig(), view);
  }

  /**
   * The width each day keeps while they scroll sideways, `0` while they fit: `min_day_width` where
   * `min_days_fallback: cramp` holds more days than have it (`columnFitCrams`, backlog item 663),
   * and room for every lane where one day of Grid draws more than fit (`dayLanesScrollPx`, backlog
   * item 773), an opened day among them. Read from the configuration the card is fitted with, as
   * the fit is, so a lane a visibility condition hides widens no day, and of the fit drawn, which
   * in the editor's preview is the preview's own rather than the dashboard's. A layout that
   * preview holds without the room for it keeps its days readable (`heldDayWidth`).
   */
  get daysScrollPx(): number {
    const view = this._host.effectiveView();
    const width = this._host.measuredWidthPx();
    if (view !== 'grid' && view !== 'column') return 0;
    if (this._host.dayIsOpen()) {
      const lanes = this._host.lanesDrawn().length;
      return ViewConfig.dayLanesScrollPx(this._host.effectiveConfig(), width, lanes, true);
    }
    const config = this._host.fitConfig();
    const fit = this._host.shownFit();
    if (fit.held) return ViewConfig.heldDayWidth(view, config, width, fit);
    if (this._crams(view)) return ViewConfig.crammedDayWidth(view, config, width, fit);
    if (view !== 'grid' || fit.columns !== 1) return 0;
    return ViewConfig.dayLanesScrollPx(config, width, ViewConfig.laneFit(config, view)?.count ?? 0);
  }

  /**
   * The rows of the current layout that may stay at the top of the events area while it scrolls:
   * a grid's head and the box holding its all-day band, a column view's grid of day headers, or a
   * wide month's weekday names. A narrow month and a list pin nothing. Crammed days pin as any do:
   * they scroll sideways in the area too (`days-scroll`, backlog item 663).
   *
   * @returns The parts, or `null` where nothing pins
   */
  private _headPinParts(): HeadPinParts | null {
    if (!this._host.isConnected()) return null;
    const root = this._host.renderRoot();
    let parts: Omit<HeadPinParts, 'area'> | null = null;
    switch (this._host.effectiveView()) {
      case 'grid': {
        const head = root.querySelector<HTMLElement>('.grid-head');
        const band = head?.parentElement?.querySelector<HTMLElement>(':scope > .grid-allday-row');
        if (head && band) {
          const grid = head.parentElement!;
          // Read only without subgrids, and only where the boxes take the track as measured.
          const axis =
            Lanes.supportsSubgrid() || !head.style.gridTemplateColumns.includes(AXIS_TRACK_PROPERTY)
              ? undefined
              : (grid.querySelector<HTMLElement>(':scope > .grid-axis') ?? undefined);
          parts = { kind: 'grid', head, band, grid, axis };
        }
        break;
      }
      case 'column': {
        const grid = root.querySelector<HTMLElement>('.column-grid');
        if (grid) parts = { kind: 'column', head: grid, grid };
        break;
      }
      case 'month': {
        const head = root.querySelector<HTMLElement>(
          '.month-container:not(.month-narrow) > .month-weekdays',
        );
        if (head) parts = { kind: 'month', head, grid: head.parentElement! };
        break;
      }
      case 'list': {
        const head = root.querySelector<HTMLElement>('.lane-matrix > .lane-heads');
        if (head) parts = { kind: 'lanes', head, grid: head.parentElement! };
        break;
      }
    }
    const area = parts?.grid.closest<HTMLElement>('.content-container');
    return parts && area ? { ...parts, area } : null;
  }

  /**
   * Keeps the rows above what scrolls pinned to the top of the events area while the area
   * scrolls and they leave it room (`HeadPin.headPin`), and lets them scroll with the rest
   * otherwise, by `data-pinned`, which the stylesheet makes sticky: on a grid's head, and on the
   * box holding its all-day band while the band stays with it (the head is then marked `alone`
   * where it stays without the band), on a column view's grid, whose day headers then stick (with
   * lanes, its whole band, the week numbers and the corner included), and on a wide month's
   * weekday names.
   *
   * While anything is pinned its height is written on the area as
   * `--calendar-card-pinned-head-height`, which the stylesheet gives what scrolls under it as a
   * scroll margin, so an event or a day that takes focus, or that a search rings, is scrolled into
   * view below the pinned rows rather than under them. A column view drawing lanes also writes
   * its week numbers' row height there (`--calendar-card-pinned-week-row-height`), which sets its
   * day headers under the week numbers. The area carries no style binding of its own, so nothing
   * else writes either property.
   *
   * Read by a resize observer on the rows, what holds them and the area rather than once per
   * render: a header grows with weather and fonts that arrive after it is drawn, the grid with
   * its hours, and the area with the card. Bound again only when one of them is replaced, which
   * the observer then reads at once. Pinning moves nothing in the layout, so a reading cannot
   * change the sizes it was taken from.
   *
   * @param unlaid - The area's height where the hours under the rows are yet to be laid out, which
   *   they then overflow
   */
  syncHeadPin(unlaid?: number): void {
    if (this.dayLanesScroll) this._holdDayHead();
    const parts = typeof ResizeObserver === 'undefined' ? null : this._headPinParts();
    if (!parts) {
      this.stopHeadPinObserver();
      this.headScrollsAway = false;
      return;
    }
    const watched = this._headPinWatched;
    if (
      watched?.kind === parts.kind &&
      watched.head === parts.head &&
      watched.band === parts.band &&
      watched.grid === parts.grid &&
      watched.area === parts.area &&
      watched.axis === parts.axis
    ) {
      this._watchEntryHeaders(parts);
      // New axis labels, or a new gutter, can leave every size the observer watches as it was.
      this._writeFallback(parts, this._readFallback(parts));
      return;
    }

    this.stopHeadPinObserver();
    this._headPinWatched = parts;
    this._headPinObserver = watchSizes(() => {
      const current = this._headPinWatched;
      if (!current) return;
      this._host.atRest(() => {
        if (this._headPinWatched !== current) return;
        // Read before anything is written, so neither write lays the card out again for a read.
        const fallback = this._readFallback(current);
        this._applyHeadPin(current);
        this._writeFallback(current, fallback);
      });
    });
    for (const target of new Set([parts.head, parts.band, parts.grid, parts.area, parts.axis])) {
      if (target) this._headPinObserver.observe(target);
    }
    this._watchEntryHeaders(parts);
    const fallback = this._readFallback(parts);
    // A grid's at once: every event on it goes by this height, and told of it by the observer, between
    // the layout and the first paint, the browser would style them all once more.
    if (parts.kind === 'grid') this._writeHeadPin(parts, true, unlaid);
    this._writeFallback(parts, fallback);
  }

  /**
   * Reads now what of Grid's rows stays at the top, rather than as the observer tells, for what measures
   * where they stand in the draw: rows drawn on from one day may stay there over several, or no more.
   */
  pinNow(): void {
    const parts = this._headPinWatched;
    if (parts?.kind === 'grid') this._writeHeadPin(parts);
  }

  /**
   * Says how much of the events area is left beside the hour axis while a day's lanes scroll, and
   * where it starts, which keeps the day's date and its all-day events in view over them
   * (`.lanes-across` in the stylesheet). Neither moves as the area scrolls.
   */
  private _holdDayHead(): void {
    const grid = this._host.renderRoot().querySelector<HTMLElement>('.grid-container');
    const area = grid?.closest<HTMLElement>('.content-container');
    if (!grid || !area) return;
    // Read off the day rather than the axis, whose track an author may give a width without labels.
    const day = grid.querySelector('.grid-day-body')?.getBoundingClientRect();
    if (!day) return;
    const box = grid.getBoundingClientRect();
    const rtl = getComputedStyle(grid).direction === 'rtl';
    const start = (rtl ? box.right - day.right : day.left - box.left) / drawnScale(area);
    grid.style.setProperty(DAY_START_PROPERTY, `${start}px`);
    grid.style.setProperty(DAY_ROOM_PROPERTY, `${area.clientWidth - start}px`);
  }

  /**
   * Watches a column view's day headers while a day draws an overdue entry. The entry takes a
   * second line under its date, or goes back up to it, by the padding its header keeps, which
   * changes the header's border box and no content box a resize observer reports by default, and
   * which the grid's own size need not follow where another day is taller. A card without an
   * entry watches none, so it observes what it always did.
   *
   * @param parts - The rows and the area
   */
  private _watchEntryHeaders(parts: HeadPinParts): void {
    const observer = this._headPinObserver;
    if (!observer) return;
    const wanted =
      parts.kind === 'column' && parts.grid.querySelector(':scope > .day-column > .todo-entry-date')
        ? new Set(parts.grid.querySelectorAll(':scope > .day-column .column-day-header'))
        : new Set<Element>();
    for (const header of this._headPinHeaders) {
      if (wanted.has(header)) continue;
      observer.unobserve(header);
      this._headPinHeaders.delete(header);
    }
    for (const header of wanted) {
      if (this._headPinHeaders.has(header)) continue;
      observer.observe(header, { box: 'border-box' });
      this._headPinHeaders.add(header);
    }
  }

  /**
   * What a grid takes of its own layout: its axis track where the browser has no subgrids
   * (`_readAxisTrack`), and its gutter there and wherever it isn't written in plain pixels
   * (`_readGutter`). With subgrids and a gutter in pixels nothing is laid out, read or written.
   *
   * @param parts - The rows and the area
   * @returns The readings, or `null` where there is nothing to read or to take back
   */
  private _readFallback(parts: HeadPinParts): FallbackReading | null {
    if (parts.kind !== 'grid') {
      this._dropGutterProbe();
      return null;
    }
    if (Lanes.supportsSubgrid() && !this._gutterProbe && !gutterAsWritten(parts.grid)) return null;
    return { axis: this._readAxisTrack(parts), gap: this._readGutter(parts) };
  }

  /**
   * Writes the readings (`_readFallback`) on the grid, each only where it changed. A new gutter
   * changes the step of days that slide, which the strip reads from the grid's gap as it is drawn
   * (`GridRun`), so it asks for another update.
   *
   * @param parts - The rows and the area
   * @param reading - The readings, or `null` for nothing to write
   */
  private _writeFallback(parts: HeadPinParts, reading: FallbackReading | null): void {
    if (!reading) return;
    const { style } = parts.grid;
    const write = (property: string, value: string | null): boolean => {
      if (style.getPropertyValue(property) === (value ?? '')) return false;
      if (value === null) style.removeProperty(property);
      else style.setProperty(property, value);
      return true;
    };
    write(AXIS_TRACK_PROPERTY, reading.axis);
    if (write(GUTTER_PX_PROPERTY, reading.gap) && parts.grid.classList.contains('slides')) {
      this._host.requestUpdate();
    }
  }

  /**
   * The width of a grid's axis track, in pixels, where the browser has no subgrids. There the head,
   * the band's box and the band repeat the grid's columns (`renderGridGroupedEvents` in
   * rendering/grid.ts), and an axis track sized to its content, as `max-content` is, would size to
   * nothing in them: only the grid holds the axis labels. So the grid's track is read as the browser
   * resolved it, in layout pixels whatever scales the card, and they take that. Only where the boxes
   * ask for it (`HeadPinParts.axis`): a width in pixels, and a strip's, which the card knows, are
   * written on them as they are.
   *
   * @param parts - The rows and the area
   * @returns The width, or `null` where there is nothing to read, where the boxes take the axis width
   *   as written
   */
  private _readAxisTrack(parts: HeadPinParts): string | null {
    if (!parts.axis) return null;
    const [axis] = getComputedStyle(parts.grid).gridTemplateColumns.split(' ');
    return /^\d+(\.\d+)?px$/.test(axis) ? axis : null;
  }

  /**
   * A grid's gutter in pixels, where the browser has no subgrids or the gutter isn't written in
   * plain pixels. Without subgrids the head, the band's box and the band are grids of their own,
   * and a gutter as written, a percentage above all and one reached through a variable or a
   * `calc()` too, resolves against each one's own width: the head and the boxes span every track,
   * which in a crammed grid runs past the grid's width. With subgrids WebKit hands a percentage on
   * to them as no gutter at all. And in any browser days that slide lay the grid out as wide as all
   * of them. So it is resolved once, against the width the days are shown in, the events area's
   * content box, and the grid, the boxes, the day rules and the strip's step all take that one
   * value (`renderGridGroupedEvents` in rendering/grid.ts).
   *
   * A gutter in pixels as written is that value already. Any other is laid out as the `column-gap`
   * of a grid of no height in the area, two columns of which the first is empty, and read off the
   * second, which is the area's width less the gutter, in layout pixels whatever scales the card. So
   * it resolves as a gutter does: one the browser cannot compute, as a variable nothing defines,
   * falls back to `normal`, which is no gutter, and a negative one is clamped to 0. The area's width
   * is the most it reads: a wider gutter, read through a variable, comes out as that. Keep watching
   * the second track: a theme can resize it without resizing any of the visible boxes.
   *
   * @param parts - The rows and the area
   * @returns The gutter, or `null` where it cannot be resolved: with the area collapsed, or a gutter
   *   no `column-gap` accepts, where everything takes it as written
   */
  private _readGutter(parts: HeadPinParts): string | null {
    const gutter = gutterAsWritten(parts.grid);
    if (!gutter || ViewConfig.isPlainPx(gutter)) {
      this._dropGutterProbe();
      return gutter || null;
    }
    if (this._gutterProbe?.gutter !== gutter) {
      this._dropGutterProbe();
      const document = parts.area.ownerDocument;
      const room = document.createElement('div');
      room.style.cssText =
        'display: grid; grid-template-columns: 0px 1fr; height: 0; overflow: hidden; ' +
        'visibility: hidden; margin: 0; padding: 0; border: 0;';
      room.style.columnGap = gutter;
      if (!room.style.columnGap) return null;
      const rest = room.appendChild(document.createElement('div'));
      rest.style.cssText = 'grid-column: 2; min-width: 0;';
      parts.area.append(room);
      this._gutterProbe = { room, rest, gutter };
      this._headPinObserver?.observe(rest);
    }
    if (parts.area.clientWidth === 0) return null;
    const { room, rest } = this._gutterProbe;
    const whole = getComputedStyle(room).width;
    const left = getComputedStyle(rest).width;
    if (!whole.endsWith('px') || !left.endsWith('px')) return null;
    // To a thousandth of a pixel, below anything drawn: the difference of two widths is not exact.
    const gap = Math.round(Math.max(0, computedPx(whole) - computedPx(left)) * 1000) / 1000;
    return `${gap}px`;
  }

  private _dropGutterProbe(): void {
    if (!this._gutterProbe) return;
    this._headPinObserver?.unobserve(this._gutterProbe.rest);
    this._gutterProbe.room.remove();
    this._gutterProbe = null;
  }

  /**
   * Reads the pinned rows and the area once and marks what stays (`syncHeadPin`).
   *
   * @param parts - The rows and the area
   */
  private _applyHeadPin(parts: HeadPinParts): void {
    const { area } = parts;
    this._writeHeadPin(parts);
    // Before the fade is measured: this may scroll the area.
    if (parts.kind === 'grid') this._host.gridPinned();
    // What stays at the top never fades, so the fade starts under it.
    measureEdges(area);
    this._host.headPinned();
  }

  /**
   * The first half of it: marks what stays and says how high that is.
   *
   * @param parts - The rows and the area
   * @param isFirst - Whether nothing of it is on screen yet, so its ground is laid along
   * @param unlaid - As {@link syncHeadPin} takes it
   */
  private _writeHeadPin(parts: HeadPinParts, isFirst = false, unlaid?: number): void {
    const { area } = parts;
    // In layout pixels, whatever draws the card scaled: the full-size card is first measured while
    // it grows, and nothing tells of it once it has grown.
    const height = (element: Element) => ownSize(element).height;
    let headPx: number;
    let bandPx = 0;
    let weekRowPx: number | null = null;
    if (parts.kind === 'grid') {
      headPx = height(parts.head);
      // The band's box spans the head's rows too. Without banners it holds only the rule under
      // the headers, which stays with them. Without subgrids it stands under the head instead
      // (`@supports not (grid-template-columns: subgrid)` in rendering/styles/grid.ts).
      const boxPx = height(parts.band!);
      if (!Lanes.supportsSubgrid()) bandPx = boxPx;
      else if (parts.band!.querySelector(':scope > .grid-allday-band')) bandPx = boxPx - headPx;
      else headPx = boxPx;
    } else if (parts.kind === 'column') {
      // With lanes the whole band stays, the week numbers' row and the corner included, as List's
      // row naming the lanes does, and the headers stay under the week numbers, by that row's
      // height: the grid's first track, which no sticky offset moves.
      const laneBand = parts.grid.querySelector(':scope > .lane-band');
      if (laneBand) {
        headPx = height(laneBand);
        weekRowPx = computedPx(getComputedStyle(parts.grid).gridTemplateRows);
      } else {
        const headers = parts.grid.querySelectorAll(':scope > .day-column .column-day-header');
        headPx = Math.max(0, ...Array.from(headers, height));
      }
    } else {
      headPx = height(parts.head);
    }

    const pin =
      unlaid === undefined
        ? HeadPin.headPin(headPx, bandPx, area.clientHeight, area.scrollHeight)
        : HeadPin.headPin(headPx, bandPx, unlaid, Infinity);
    const layGround = isFirst && pin !== 'none' ? groundFor(area) : undefined;
    const away =
      pin === 'none' &&
      area.scrollHeight > area.clientHeight &&
      parts.head.querySelector('.grid-lane-heads') !== null;
    if (away !== this.headScrollsAway) {
      this.headScrollsAway = away;
      this._host.requestUpdate();
    }
    if (parts.kind === 'grid') {
      // Without subgrids the band's box no longer spans the head's rows, so it grounds only its own,
      // and the head lays its own ground as it does alone, with the band pinned the head's height down.
      const apart = !Lanes.supportsSubgrid();
      if (pin === 'none') parts.head.removeAttribute('data-pinned');
      else parts.head.setAttribute('data-pinned', pin === 'head' || apart ? 'alone' : '');
      parts.band!.toggleAttribute('data-pinned', pin === 'all');
      if (apart && pin === 'all') {
        parts.grid.style.setProperty(BAND_TOP_PROPERTY, `${Number(headPx.toFixed(2))}px`);
      } else if (apart) parts.grid.style.removeProperty(BAND_TOP_PROPERTY);
    } else {
      parts.head.toggleAttribute('data-pinned', pin !== 'none');
    }

    if (pin === 'none') area.style.removeProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY);
    else {
      // To a hundredth: a height that is read a hair apart twice would have everything styled anew.
      const pinnedPx = Number((pin === 'all' ? headPx + bandPx : headPx).toFixed(2));
      layGround?.();
      area.style.setProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY, `${pinnedPx}px`);
    }
    if (pin === 'none' || weekRowPx === null) {
      area.style.removeProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY);
    } else {
      area.style.setProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY, `${weekRowPx}px`);
    }
  }

  /**
   * Whether the grid on screen is one whose rows are yet to be read.
   *
   * @param grid - The grid
   * @returns True for a new one
   */
  isNew(grid: Element): boolean {
    return this._headPinWatched?.grid !== grid;
  }

  stopHeadPinObserver(): void {
    this._headPinObserver?.disconnect();
    this._headPinObserver = null;
    this._dropGutterProbe();
    this._headPinHeaders.clear();
    this._headPinWatched?.area.style.removeProperty(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY);
    this._headPinWatched?.area.style.removeProperty(HeadPin.PINNED_WEEK_ROW_HEIGHT_PROPERTY);
    this._headPinWatched = null;
  }

  /**
   * Starts crammed days at their first day whenever the card draws another page or another
   * layout (backlog item 725): an edge swipe, the arrows, the date picker, home and a switch
   * between two crammed layouts alike, and with or without motion. The days scroll sideways in
   * the events area (`daysScroll`, backlog item 663), which outlives both, so without this the
   * new page would open as far along as the last was scrolled. A redraw of the same page and
   * layout keeps the user's own scroll, and a search's pick is scrolled into view after this,
   * once its page is drawn (`_syncSearchRing`).
   *
   * A list whose lanes scroll sideways (`LanesController.listLanesScroll`) scrolls in the same area, and starts
   * at its first lane on the same terms (backlog item 728): every page it turns to, and a switch
   * to it from another layout, as it opens on a fresh load. Grid's scrolling lanes start there
   * from another layout alone (backlog item 773): the next day keeps the people in view.
   *
   * Zero is inline start in both directions. The sticky strip and its scroll padding already
   * leave the first day or lane clear there; no child needs to be scrolled into view, but a date the
   * keyboard is on (backlog item 946): the next page draws another day in its place, which would be
   * out of view with the focus ring wherever the last page was scrolled along.
   */
  syncDaysScrollStart(): void {
    // Once everything fits, the area no longer scrolls that way, yet keeps the few pixels its
    // content reaches past it, which would cut off the hours.
    const sideways = this.scrollsSideways && !this._host.gridSlides();
    if (this._scrolledSideways && !sideways) this._toStart();
    this._scrolledSideways = sideways;
    if (this._host.isInitialLoad()) return;
    const view = this._host.effectiveView();
    const page = this._host.pageShown() ?? '';
    const last = this._daysScrollDrawn;
    if (last?.view === view && last.page === page) return;
    this._daysScrollDrawn = { view, page };
    // Columns that scroll on have the page follow them, and are put where another one starts.
    if (this._host.columnsRun() || this._host.gridSlides()) return;
    if (!this.scrollsSideways || (last?.view === view && this.dayLanesScroll)) return;
    this._toStart();
    const focused = this._host.focusedInCard();
    if (this.daysScroll && focused?.matches(':focus-visible')) {
      this.bringAcross(focused as HTMLElement);
    }
  }

  /**
   * Scrolls the events area sideways, and nothing else, until something in it is in view, clear of
   * what stays at the area's ends and of its fades: a day's date the keyboard moved to, say. Left
   * where it is while it is; what is wider than the room starts at its start.
   *
   * @param element - What to bring into view; anything outside the area is left alone
   */
  bringAcross(element: HTMLElement): void {
    const area = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (!area || element === area || !area.contains(element) || this._host.gridSlides()) return;
    const scale = drawnScale(area);
    const item = element.getBoundingClientRect();
    const { direction, scrollPaddingLeft, scrollPaddingRight } = getComputedStyle(area);
    const left = computedPx(scrollPaddingLeft);
    const room = area.clientWidth - left - computedPx(scrollPaddingRight);
    const width = item.width / scale;
    const start = (item.left - area.getBoundingClientRect().left) / scale - left;
    if (width > room) {
      area.scrollLeft += direction === 'rtl' ? start + width - room : start;
      return;
    }
    const clear = Math.min(FADE, (room - width) / 2);
    area.scrollLeft += Math.min(0, start - clear) || Math.max(0, start + width + clear - room);
  }

  /** Puts the events area at its inline start. */
  private _toStart(): void {
    const area = this._host.renderRoot().querySelector<HTMLElement>('.content-container');
    if (area && area.scrollLeft !== 0) area.scrollLeft = 0;
  }

  /**
   * Gives the events area a tab stop of its own where it scrolls up and down and holds nothing that
   * takes focus (backlog item 759), as a list or a grid at a height of its own whose events run no
   * action does. Chromium makes such a scroller a stop by itself and WebKit does not, so in Safari
   * a keyboard could neither reach the area nor scroll it. Where anything in it takes focus, Tab
   * reaches that, and the arrows and Page Down scroll the area from there, so it takes no stop.
   *
   * Read after every update, which covers what the area draws and its events gaining or losing a
   * tap, as the card resizes, and, while the area holds nothing to focus, as it or anything it draws
   * changes size without either, as a font arriving late does (`_watchArea`). Only a change redraws,
   * and the stop moves nothing the reading depends on. A stop that holds focus stays until focus
   * leaves it (`_holdArea`), so a keyboard scrolling the area is never dropped to the page.
   */
  syncAreaScrollStop(): void {
    const area = this._host.isConnected()
      ? this._host.renderRoot().querySelector<HTMLElement>('.content-container')
      : null;
    // The loading and error notices are a line each and never scroll, so a card still loading
    // watches nothing. A Summary that scrolls on is a stop anyway, and has days to look through.
    const candidate =
      area !== null &&
      !area.querySelector(':scope > :is(.calendar-card, .days-run)') &&
      !holdsFocusable(area);
    this._watchArea(candidate ? area : null);
    const alone = candidate && area.scrollHeight - area.clientHeight > 1;
    if (alone === this.areaScrollsAlone) return;
    this.areaScrollsAlone = alone;
    this._host.requestUpdate();
  }

  /**
   * Sends focus to the events area, which is a tab stop for as long as it stays there. Not where focus
   * went elsewhere while the area was drawn as one.
   */
  async focusArea(): Promise<void> {
    const from = deepActiveElement();
    this._sending = true;
    this._host.requestUpdate();
    await this._host.cardDrawn();
    const now = deepActiveElement();
    if (now === from || now === null || now === document.body) this._area()?.focus();
    this._sending = false;
    this._holdArea();
    this._host.requestUpdate();
  }

  private _area(): HTMLElement | null {
    return this._host.renderRoot().querySelector<HTMLElement>('.content-container');
  }

  /** Whether the card is being drawn, when Chromium blurs what a draw takes away, still in place. */
  private _drawing = false;

  /** Before a draw: keeps the area a tab stop while it has focus. */
  beforeDraw(): void {
    this._drawing = true;
    this._holdArea();
  }

  private _holdArea(): void {
    const focus = this._host.focusedInCard();
    const area = focus?.matches('.content-container') ? (focus as HTMLElement) : null;
    if (!area || area === this._held) return;
    this._held = area;
    area.addEventListener('blur', this._onAreaBlur, { once: true });
  }

  /** After a draw: takes focus on to the area that came in the place of the one that had it. */
  afterDraw(): void {
    this._drawing = false;
    const held = this._held;
    const focus = this._host.focusedInCard();
    if (!held || focus === held) return;
    held.removeEventListener('blur', this._onAreaBlur);
    this._held = null;
    if (!held.isConnected && !focus) this._area()?.focus({ preventScroll: true });
    this._holdArea();
    if (!this._held) this._host.requestUpdate();
  }

  /** Draws the area without the stop it kept, once focus leaves it. */
  private readonly _onAreaBlur = (): void => {
    if (this._drawing) return;
    this._held = null;
    this._host.requestUpdate();
  };

  /**
   * Watches the events area and each element it draws directly, while it holds nothing to focus,
   * so a change of size that no update or resize of the card brings is read too. Bound again only
   * when what it draws is replaced; a card whose events take focus watches nothing.
   *
   * @param area - The area to watch, or null to watch nothing
   */
  private _watchArea(area: HTMLElement | null): void {
    const targets = area ? [area, ...boxesIn(area)] : [];
    const watched = this._areaWatched;
    if (targets.length === watched.length && targets.every((each, at) => each === watched[at])) {
      return;
    }
    this._areaWatch?.disconnect();
    this._areaWatched = [];
    if (targets.length === 0 || typeof ResizeObserver === 'undefined') return;
    this._areaWatch ??= watchSizes(() => this._host.atRest(() => this.syncAreaScrollStop()));
    for (const target of targets) this._areaWatch.observe(target);
    this._areaWatched = targets;
  }

  /** Stops watching the events area (`_watchArea`). */
  stopAreaWatch(): void {
    this._areaWatch?.disconnect();
    this._areaWatch = null;
    this._areaWatched = [];
  }

  /**
   * What stays in place over the events area while it scrolls, which its fade leaves alone
   * (`edge-fade.ts`): the rows pinned at its top (`syncHeadPin`), and at its start List's dates
   * beside scrolling lanes, or beside crammed days Grid's hour axis or Columns' lane names
   * (backlog item 663). What scrolls keeps clear of the rows by a scroll margin of its own, and of
   * the rest by the area's scroll padding, so an event that takes focus, or that a search rings,
   * stops beside it rather than under it. Measured, since the axis is `max-content` by default.
   *
   * @param area - The events area
   * @returns What stays
   */
  readonly areaPins = (area: HTMLElement): FadePins => {
    const columns = this._host.listColumnsPins();
    if (columns) return columns;
    const pinned = computedPx(area.style.getPropertyValue(HeadPin.PINNED_HEAD_HEIGHT_PROPERTY));
    // A month draws the rule under its weekdays past their row (styles/month.ts), and it stays too.
    const top = pinned > 0 && this._headPinWatched?.kind === 'month' ? pinned + MONTH_RULE : pinned;
    const dates = this._host.laneDatesEnd(area);
    // The room before the dates and the band draws nothing once the lanes have scrolled, so a
    // day's rule under the dates never shows before the band's rounded start.
    if (dates !== null) return { top, clearTop: 0, start: dates, cut: LANE_START };
    const slides = this._host.gridSlides();
    const strip =
      this.daysScroll || slides
        ? area.querySelector<HTMLElement>(
            '.grid-container.axis-pinned > .grid-axis, .column-grid.with-lanes:not(.names-over) > .lane-header',
          )
        : null;
    // The card's room at its sides, which the area takes in for what is drawn past its first and last
    // day. No day shows in it as it is scrolled along.
    const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(area);
    const [cut, cutEnd] = this.daysScroll
      ? [paddingInlineStart, paddingInlineEnd].map(computedPx)
      : [];
    // Layout pixels, as the fade is, whatever transform draws the card scaled.
    const start = (cut ?? 0) + ownSize(strip).width;
    // Hours that go on up to midnight are whole right under the dates, where an event's title stays.
    const whole = area.querySelector('.grid-container.whole-day') !== null;
    const pins = {
      top,
      clearTop: 0,
      start,
      cut,
      cutEnd,
      // Days that rest whole have no fade at either side of them, and pass under the axis unfaded.
      ...(slides && {
        start: computedPx(paddingInlineStart) + start,
        lead: 0,
        trail: 0,
        beside: true,
      }),
      ...(whole && { under: UNDER_DATES, over: OVER_FOOT }),
    };
    if (!this.dayLanesScroll) return pins;
    // A day's date stays in place over its lanes (`_holdDayHead`), and so do its all-day events where
    // the lanes share one band: as much of them as is pinned where the hours scroll too, else all.
    const down = area.scrollHeight - area.clientHeight > 1;
    const row = area.querySelector<HTMLElement>('.grid-allday-row');
    const names = row?.querySelector('.grid-band-lanes')
      ? area.querySelector('.grid-lane-heads')
      : null;
    const head =
      row && names
        ? (names.getBoundingClientRect().top - row.getBoundingClientRect().top) / drawnScale(area)
        : ownSize(row).height;
    return { ...pins, still: down ? Math.min(top, head) : head };
  };

  /**
   * Reads what stays in place over the events area again, before something is scrolled into view
   * in it, which keeps clear of it and of the fade.
   */
  measureArea(): void {
    measureEdges(this._host.renderRoot().querySelector('.content-container'));
  }
}
