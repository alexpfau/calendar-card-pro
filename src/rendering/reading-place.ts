/**
 * What a reader is at as the days are drawn another way: another view or mode, the sidebar beside
 * them or not, To-do in their place and back, more columns or fewer. The element that held focus goes
 * or stands for another day from then on, the events area is a new one or still scrolled for the view
 * before, and a page of a few days has other days on it than the list a reader scrolled through.
 *
 * Two rules. **The way back is exact:** every layout and mode keeps where it stood last, its page,
 * what was selected and how far it was scrolled, until somebody scrolls, turns the page or selects a
 * day anywhere. **The way on goes by the row read,** one for the whole card, which another layout
 * shows where it can be read, and which is also what a layout goes by that has another size or other
 * content by the time somebody comes back to it.
 */

import { type DrawnEventElement, dayControlOn, daySlotOn, tapTargetOn } from './activation';
import { offRest } from './edge-fade';
import type * as Types from '../config/types';
import { computedPx } from '../utils/content-box';
import { getLocalDateKey } from '../utils/dates';
import { eventIdentity, eventKey } from '../utils/event-key';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import type { MonthSelection } from '../utils/month-day';
import * as Zone from '../utils/zone';

/** An event a press opens (`tapTargetOn`). */
const EVENT = '.event-interactive';
/** An event as drawn, or a to-do among them by its list and uid. */
export const ITEMS = `${EVENT}, [data-todo-day][data-key]`;

/**
 * What a row draws, however its day's others come and go, and whether or not a press opens it.
 *
 * @param row - The row, or the item itself
 * @returns Its event's key or its to-do's, or undefined where it draws neither
 */
export function rowKey(row: Element): string | undefined {
  const item = row.matches(ITEMS) ? (row as HTMLElement) : row.querySelector<HTMLElement>(ITEMS);
  const drawn: DrawnEventElement | null = row.matches('.event') ? row : row.querySelector('.event');
  const event = tapTargetOn(item)?.event ?? drawn?.calendarCardEvent;
  return event ? eventKey(event) : item?.dataset.key;
}
/** A date a press opens (`dayControlOn`): one button, or the date beside one that adds an event. */
const DATES = ['.day-add-button', '.day-opens-apart'];
/** A day as each form draws it, with its slot on it (`daySlotOn`). */
const DAY = '.day-table, .lane-day, .day-column, .grid-day-header';
/** The list that runs on beside a month's weeks, a scroller of its own. */
const LIST = '.month-days';
/** What a hand does as it scrolls. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
/** How long after one a scroll is still its own, which every scroll of it renews, in milliseconds. */
const HAND_MS = 2000;
/** How long after the days changed the browser may still move the area for it. */
const SETTLES_MS = 500;
/** How long a place given back is kept from the browser's own idea of it: the sidebar slides meanwhile. */
const RESTS_MS = 1000;
/** Where a layout stood without the to-do lists beside it, and with them (`standAsLists`). */
const LISTS = ['alone', 'beside'] as const;
/** The menu the form is picked in, and a row of it. */
const MENU = 'dialog.mode-menu';
const MENU_ROW = '[role^="menuitem"]';

/** What it asks of the card. */
export interface ReadingPlaceHost {
  /** What decides that a place is still where the card left it: the page, and what is selected. */
  anchors(): readonly unknown[];
  /** Has an item's column stand first, where List's days stand side by side; whether they do. */
  columnFirst(item: Element | null): boolean;
  /** Whether days that scroll on by themselves are drawn, beside each other or one under another. */
  columnsRun(): boolean;
  /** Whether Grid's days slide. */
  gridSlides(): boolean;
  /** Hears that the area may have been scrolled once more, with no draw after it. */
  placedLate(): void;
  /** The day those days are on their way to, which nothing in view may say. */
  gridDayAhead(): Date | null;
  /**
   * The row that stands first there, null where that is the page's own first, and undefined where the
   * days don't stand side by side. A page may be drawn from a later day on, with nothing scrolled.
   */
  columnRow(): Element | null | undefined;
  /**
   * Has a view that scrolls by itself show an item, as the hours of one day in Grid and the list
   * beside a month's weeks do.
   *
   * @param item - The item
   * @param under - How far under that list's top it stood, where it stays if it stands there
   */
  bringItem(item: Element, under?: number): void;
  focusedInCard(): Element | null;
  /** The view drawn, and which of the modes that draw alike. */
  form(): string;
  /** Where Grid places its hours itself, whether somebody scrolled them; else null. */
  hours(): { readonly scrolled: boolean } | null;
  /** The layout and the mode shown, each of which keeps where it stood last. */
  layoutShown(): string;
  /**
   * Opens the page a layout was on, with what was selected there.
   *
   * @param on - The page
   * @param day - The day being read, `YYYY-MM-DD`, or undefined where none is
   * @returns Whether it still is that page, and holds the day
   */
  openStand(on: PageStand, day: string | undefined): boolean;
  /** Whether the page asked for is the one drawn, its events in. */
  pageDrawn(): boolean;
  /** Whether a page a layout was on may begin with another day by now. */
  pageMoved(on: PageStand): boolean;
  pageStand(): PageStand;
  /** Whether those are Summary's, one under another. */
  daysRunOn(): boolean;
  pageRequested(): string | null;
  renderRoot(): HTMLElement | DocumentFragment;
  /** The day of the search result ringed now, `YYYY-MM-DD`, or null. */
  ringedDay(): string | null;
  /**
   * The day somebody went to in a view with a place of its own, a month or a year, and the first item
   * in view of it; else null.
   */
  wentTo(): { readonly day: Date; readonly item?: Element | null } | null;
}

/** What is read: an item, or where none is wholly in view, a day. */
export interface ReadingRow {
  /** The day, `YYYY-MM-DD`. */
  readonly day: string;
  readonly key?: string;
  /** Which event it is, whatever its title says by then; none for a to-do, or without an id. */
  readonly id?: string;
  /** The page it was read on, which another view keeps where it holds the day. */
  readonly page: string | null;
}

/** The page a layout is on, and what is selected on it, by identity. */
export interface PageStand {
  readonly page: string | null;
  readonly carried: string | null;
  readonly selected: MonthSelection | null;
  readonly picked: MonthSelection | null;
  /** When it was there: a page counted from today moves on at midnight. */
  readonly seen: Date;
}

/** Something drawn, and how far into the days it is, or under the top of a list that scrolls by itself. */
interface Mark {
  readonly row: ReadingRow;
  readonly listed: boolean;
  readonly down: number;
  readonly along: number;
}

/** Where a layout stood as another took its place. */
interface Stand {
  readonly on: PageStand;
  readonly top: number;
  readonly across: number;
  readonly size: string;
  /** What stood there: what was at the top, and the row being read. */
  readonly marks: readonly Mark[];
}

/** Where the card itself left the events area. */
interface Left {
  readonly area: HTMLElement;
  top: number;
  across: number;
  size: string;
  /** When the days last changed under it. */
  changed: number;
  /** Whether somebody has scrolled it since. */
  moved: boolean;
  /** The day a view with a place of its own was gone to by then. */
  readonly went: string | null;
  /** What stood first in List's columns. */
  readonly first: string;
  readonly anchors: readonly unknown[];
}

interface Place {
  /** What another form is to show first. */
  readonly row: ReadingRow | null;
  /** What stood at the top, read or not, which the same form has where it stood. */
  readonly stood: ReadingRow | null;
  /** The form it was read in, and whether Grid placed the hours there. */
  readonly form: string;
  readonly hours: boolean;
  /** How far under the area's top it stood, and how much of the days was scrolled away. */
  readonly under: number;
  readonly share: number;
  readonly across: number;
  /** The page and the selection it is given back on; another one asked for since wins. */
  anchors?: readonly unknown[];
  /** Where the layout asked for stood last, if nobody has gone anywhere since. */
  back?: Stand;
  /** Where the area was as the days began to wait for their page, and whether a hand was there since. */
  waits?: { readonly area: Element; readonly top: number; readonly across: number };
  handled?: boolean;
  /** What had focus, and what it stood for. */
  readonly was: Element | null;
  readonly event?: ReadingRow;
  readonly date?: string;
  /** Whether what had focus was in view, which it then stays. */
  readonly seen: boolean;
  /** The button the date was on. */
  readonly on?: string;
  readonly menu?: Element | null;
}

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.every((each, at) => each === b[at]);

/** One card's. */
export class ReadingPlace {
  constructor(private readonly _host: ReadingPlaceHost) {}

  private _place: Place | null = null;
  /** What was read last, and where the card left it. */
  private _row: ReadingRow | null = null;
  private _left: Left | null = null;
  /** Where each layout and mode stood last, for as long as nobody goes anywhere. */
  private readonly _stands = new Map<string, Stand>();
  /** The layout and mode last drawn. */
  private _shown: string | undefined;
  /** The place given back last, and how much of the area was covered then: more may be, a moment later. */
  private _given: {
    readonly place: Place;
    readonly covered: number;
    readonly at: number;
    /** Whether it was given back to the pixel, with the days as they were. */
    readonly exact: boolean;
  } | null = null;
  /** What the keyboard is on in the days, an event or a date, and which of the page's days it is in. */
  private _keyed: { readonly on: Element; readonly day: string; readonly at: number } | null = null;
  /** The day of the search result ringed as last drawn. */
  private _ring: string | null = null;
  /** When a hand was last on the events area. */
  private _handAt = -Infinity;
  /** What stands around the days, as last drawn, and the page. */
  private _around: string | undefined;
  private _page: string | null | undefined;
  /** The page and what was selected, as last drawn. */
  private _anchors: readonly unknown[] | undefined;

  /**
   * Somebody has put focus elsewhere in the card since, which is theirs to keep: not on a day that
   * is only drawn until the page is in, whose place another takes.
   */
  private readonly _moved = (ev: Event): void => {
    const to = ev.target as Element;
    if (!this._place || to === this._place.was) return;
    if (!this._host.pageDrawn() && to.closest('.content-container')) return;
    this._place = { ...this._place, was: null };
  };

  private readonly _handled = (): void => {
    if (this._place) this._place.handled = true;
  };

  private readonly _hand = (): void => {
    this._handAt = performance.now();
  };

  /**
   * Tells a reader's scroll from what the browser moves because the days changed, as when the calendar
   * filter takes some away. A scroll no hand made is a reader's too, as a screen reader's is, but not in
   * a view that also scrolls by itself.
   */
  private readonly _scrolled = (): void => {
    const left = this._left;
    if (!left || left.moved || !left.area.isConnected) return;
    const { area } = left;
    const size = sizeOf(area);
    const now = performance.now();
    if (size !== left.size) Object.assign(left, { size, changed: now });
    else if (isExact(area, left)) return;
    // What the days' change moved, a hand from before it included.
    else if (now - left.changed >= SETTLES_MS || this._handAt >= left.changed) {
      const theirs = now - this._handAt < HAND_MS;
      if (theirs) this._handAt = now;
      left.moved = theirs || !(OWN.test(this._host.form()) || this._host.hours());
      if (left.moved) return;
    }
    left.top = area.scrollTop;
    left.across = area.scrollLeft;
  };

  /**
   * Notes the place, before the days are drawn another way.
   *
   * @param opened - A day open over the view, which goes before what is read behind it
   * @returns What is read: a search result's day, what has focus, or the first item in view of an
   *   area somebody scrolled; null where none is
   */
  hold(opened?: Date): ReadingRow | null {
    const area = this._area;
    // Another page or day was asked for before the place was given back: that is where the card goes.
    if (this._place?.anchors && !same(this._place.anchors, this._host.anchors())) {
      this._row = null;
      this._stands.clear();
      this._place = { ...this._place, row: null, stood: null, anchors: undefined, back: undefined };
      return null;
    }
    // To-do stands in the days' place, where the row waits for them.
    if (!area) return this._place?.row ?? null;
    const active = this._host.focusedInCard();
    // A width that moves again before the page is in: what is drawn is no longer what was read.
    const owed = this._place;
    const waits = !this._host.pageDrawn() && !!active?.closest('.content-container');
    if (owed && (!active || active === owed.was || waits)) {
      owed.anchors = undefined;
      return owed.row;
    }
    const target = active?.closest(EVENT);
    const event = (target && tapTargetOn(target) && this._rowOf(target)) || undefined;
    const on = DATES.find((each) => active?.closest(each));
    const date = on && this._dateOn(active!.closest(on)!);
    const at = active && this._days().find((each) => each.contains(active));
    const ringed = this._ringed();
    const day = at ? this._keyOf(at) : null;
    const page = this._host.pageRequested();
    // Days still on their way stand nowhere to come back to, and leave what was read before behind.
    const isAhead = this._host.gridDayAhead() !== null;
    if (opened || isAhead || !this._stays(area)) this._stands.clear();
    this._row = opened ? { day: getLocalDateKey(opened), page } : this._read(area);
    if (!opened && !isAhead) {
      this._stands.set(this._shown ?? this._host.layoutShown(), {
        on: this._host.pageStand(),
        top: area.scrollTop,
        across: this._across(area),
        size: sizeOf(area),
        marks: this._marks(area),
      });
    }
    const hours = this._host.hours();
    const known = ringed ?? event ?? (day ? { day, page } : this._row);
    // Where the days go on to goes before what was found or has focus on those they leave.
    const row = opened || isAhead ? this._row : known;
    const stood = this._row ?? this._top(area);
    const item = stood && (this._find(stood) ?? this._dayOf(stood.day));
    const menu = active?.closest(MENU);
    const seen = !!active && this._shows(active);
    this._place = {
      row,
      stood,
      form: this._host.form(),
      hours: hours !== null,
      under: item ? this._from(area, item) : 0,
      share: area.scrollTop / area.scrollHeight,
      across: this._across(area),
      was: active,
      event,
      date,
      on,
      menu,
      seen,
    };
    const root = this._host.renderRoot();
    if (active) root.addEventListener('focusin', this._moved);
    for (const type of HANDS) root.addEventListener(type, this._handled, { passive: true });
    return row;
  }

  /** What is read now, or was before To-do took the days' place. */
  get row(): ReadingRow | null {
    const area = this._area;
    return area ? this._read(area) : (this._place?.row ?? null);
  }

  /**
   * Takes over what is read on another card, for the first draw of this one: the overlay's.
   *
   * @param row - What is read there
   */
  arrive(row: ReadingRow): void {
    this._row = row;
    this._place = {
      row,
      stood: null,
      form: '',
      hours: false,
      under: 0,
      share: 0,
      across: 0,
      was: null,
      seen: false,
    };
  }

  /**
   * Has the layout now asked for stand where it stood last, on its page, where nobody has gone anywhere
   * since; called between `hold` and `aim`.
   *
   * @returns Whether another layout or mode stands on its page again
   */
  standAgain(): boolean {
    const shown = this._host.layoutShown();
    const back = this._stands.get(shown);
    if (!this._place) return false;
    this._place.back = back;
    if (!back || shown === this._shown) return false;
    if (this._host.openStand(back.on, this._row?.day)) return true;
    this._place.back = undefined;
    return false;
  }

  /**
   * The same as the to-do lists open or close beside the days, which may turn the page to keep what is read
   * in view: the days stand again where they stood without the lists, or beside them.
   *
   * @param opened - Whether the lists opened
   * @returns Whether the days are on that page again
   */
  standAsLists(opened: boolean): boolean {
    const layout = this._shown ?? this._host.layoutShown();
    const left = this._stands.get(layout);
    const back = this._stands.get(`${layout} ${LISTS[opened ? 1 : 0]}`);
    if (!this._place || !left) return false;
    this._stands.set(`${layout} ${LISTS[opened ? 0 : 1]}`, left);
    if (!back || !this._host.openStand(back.on, this._row?.day)) return false;
    this._place.back = back;
    return true;
  }

  /** Nothing is gone back to any more, as the card has another configuration. */
  forgetStands(): void {
    this._stands.clear();
  }

  /** What was asked for with the place is all there is: a page or a day asked for from here on wins. */
  aim(): void {
    if (this._place) this._place.anchors ??= this._host.anchors();
  }

  /**
   * Before every draw: notes the place where what stands around the days changes, since that builds
   * the events area anew.
   *
   * @param around - What stands there, as a key
   */
  beforeDraw(around: string): void {
    if (this._around !== undefined && around !== this._around && !this._place) this.hold();
    this._around = around;
    this.aim();
    this._noteKeyed();
  }

  /** The card scrolled the days on for somebody, who reads on where that leads. */
  stepped(): void {
    if (this._left) this._left.moved = true;
  }

  /** The page is another only because a reader scrolled on into it: nobody turned to it. */
  follow(): void {
    this._page = this._host.pageRequested();
    this._anchors = this._host.anchors();
    this._stands.clear();
    this._mark(this._area, null);
  }

  /** Nothing is read any more, as the card goes back to its start. */
  forget(): void {
    this._row = this._place = this._given = null;
    this._stands.clear();
  }

  /**
   * Gives focus back once the days are drawn, and brings the row into view. What still has focus
   * keeps it only where it stands for what it did; focus outside the card is never taken.
   */
  give(): void {
    const place = this._place;
    const area = this._area;
    if (!this._host.pageDrawn()) {
      if (place && area && !place.waits) {
        place.waits = { area, top: area.scrollTop, across: area.scrollLeft };
        place.handled = false;
      }
      return;
    }
    const page = this._host.pageRequested();
    const form = this._host.form();
    const anchors = this._host.anchors();
    this._shown = this._host.layoutShown();
    const wins = !place || (place.anchors && !same(place.anchors, anchors));
    // Another page of Agenda starts at its top, where the one before was scrolled away.
    const turned = page !== this._page && this._page !== undefined && AGENDA.test(form);
    if (area && wins && turned && !this._host.ringedDay()) this._put(area, 0);
    if (!place && page !== this._page) this._passOn(form);
    this._keyed = null;
    this._page = page;
    // A day or a page somebody asked for is where they are, whatever they had scrolled to before.
    const chose = this._anchors !== undefined && !same(this._anchors, anchors);
    this._anchors = anchors;
    if (chose && wins) this._stands.clear();
    // Picked in a search, which goes there by itself; one that came along was gone to before.
    const ring = this._host.ringedDay();
    if (ring !== null && ring !== this._ring && !place && this._left) this._left.moved = true;
    this._ring = ring;
    if (!place) {
      if (chose && this._host.wentTo()) this._left = null;
      else if (chose) this._mark(area, null);
      else {
        this._scrolled();
        this.settle();
      }
      return;
    }
    this._place = this._given = null;
    const root = this._host.renderRoot();
    root.removeEventListener('focusin', this._moved);
    for (const type of HANDS) root.removeEventListener(type, this._handled);
    const { waits } = place;
    const scrolled =
      place.handled &&
      area !== null &&
      waits?.area === area &&
      !isAt(area, waits.top, waits.across);
    if (scrolled) {
      // Somebody reads on in the days that waited, and is where they are.
      this._row = this._left = null;
      this._stands.clear();
    } else if (wins) {
      if (area && form !== place.form && !form.startsWith('year')) this._toTop(area);
      this._mark(area, null);
    } else {
      const exact = area !== null && this._restore(area, place, form);
      if (area) this._holdStill(area);
      this._mark(area, this._row);
      if (area) this._given = { place, covered: covered(area), at: performance.now(), exact };
      if (place.back) requestAnimationFrame(() => this.settleLate());
    }
    this._giveFocus(place, !scrolled);
  }

  /**
   * Gives a place back once more where the days came to rest only after they were first drawn: once the
   * rows that stay at the top are measured, which cover more of the area then, once the area has the
   * size it had, and once newer events than the card had at hand are in. Not where somebody has gone on
   * since.
   */
  settle(): void {
    const area = this._area;
    const given = this._given;
    if (!area || !given || this._place || !this._host.pageDrawn()) return;
    const { back } = given.place;
    const isBack = back !== undefined && this._isUnchanged(area, back);
    // Later on the browser keeps what is read where it is, as it is let again by then (`_holdStill`).
    const changed = given.exact && !isBack && performance.now() - given.at < RESTS_MS;
    if (
      isBack ? isExact(area, back, this._across(area)) : !changed && covered(area) === given.covered
    )
      return;
    // The list beside a month's weeks has its item under a name, whatever stays over the weeks.
    if (!isBack && area.querySelector(LIST)) return;
    if (!this._stays(area)) {
      this._given = null;
      return;
    }
    const exact = this._restore(area, given.place, this._host.form());
    this._mark(area, this._row);
    this._given = { ...given, covered: covered(area), exact };
  }

  /** The same between two draws, which nothing else tells of. */
  settleLate(): void {
    this.settle();
    this._host.placedLate();
  }

  /**
   * Keeps the browser from moving an area placed here for as long as its days come to rest. Rows that
   * begin to stay at the top cover what was under them, and WebKit moves the area on by their height.
   */
  private _holdStill(area: HTMLElement): void {
    // One day's hours are kept from it by Grid itself.
    if (this._host.hours() || area.style.getPropertyValue('overflow-anchor')) return;
    if (area.scrollTop <= 0 && area.scrollLeft === 0) return;
    area.style.setProperty('overflow-anchor', 'none');
    setTimeout(() => {
      if (!this._host.hours()) area.style.removeProperty('overflow-anchor');
    }, RESTS_MS);
  }

  /** Notes where the card leaves the area, and what is read there. */
  private _mark(area: HTMLElement | null, row: ReadingRow | null): void {
    const was = this._left?.area;
    this._row = row;
    this._left = area && {
      area,
      top: area.scrollTop,
      across: area.scrollLeft,
      size: sizeOf(area),
      changed: performance.now(),
      moved: false,
      went: this._went(),
      first: this._first(),
      anchors: this._host.anchors(),
    };
    this._handAt = -Infinity;
    if (was === area) return;
    was?.removeEventListener('scroll', this._scrolled);
    for (const type of HANDS) was?.removeEventListener(type, this._hand);
    area?.addEventListener('scroll', this._scrolled, { passive: true });
    for (const type of HANDS) area?.addEventListener(type, this._hand, { passive: true });
  }

  /** The day somebody went to in a view with a place of its own, `YYYY-MM-DD`, or null. */
  private _went(): string | null {
    const day = this._host.wentTo()?.day;
    return day ? getLocalDateKey(day) : null;
  }

  /** Whether nobody has gone anywhere since the card itself put the days where they are. */
  private _stays(area: HTMLElement): boolean {
    this._scrolled();
    const left = this._left;
    return (
      left?.area === area &&
      !left.moved &&
      same(left.anchors, this._host.anchors()) &&
      left.went === this._went() &&
      left.first === this._first()
    );
  }

  /** The search result ringed now, or its day where it isn't drawn as something to press. */
  private _ringed(): ReadingRow | null {
    const day = this._host.ringedDay();
    if (day === null) return null;
    const ring = this._area?.querySelector('.search-ring');
    const item = ring?.closest(ITEMS) ?? ring?.querySelector(ITEMS);
    return (item && this._rowOf(item)) || { day, page: this._host.pageRequested() };
  }

  /**
   * Scrolls the events area, the only thing here that does. Days that scroll on by themselves have a place
   * of their own, which nothing writes but they (`list-run.ts`, `days-run.ts`, `grid-run.ts`): what is
   * written over it would read as a hand's.
   *
   * @param area - The area
   * @param top - How far down, or null for as it is
   * @param across - How far sideways, alike
   */
  private _put(area: Element, top: number | null, across: number | null = null): void {
    if (top !== null && !this._host.daysRunOn()) area.scrollTop = top;
    if (across === null || this._host.columnsRun() || this._host.gridSlides()) return;
    area.scrollLeft = across;
  }

  /** Takes back what the view before had scrolled, but for the hours, which Grid has placed by now. */
  private _toTop(area: HTMLElement): void {
    this._put(area, this._host.hours() ? null : 0, 0);
  }

  /**
   * Scrolls the events area to where the row stood, or where another form draws it, to have it first.
   *
   * @returns Whether it stands to the pixel where that layout did, with the days as they were
   */
  private _restore(
    area: HTMLElement,
    { under, share, across, back, ...was }: Place,
    form: string,
  ): boolean {
    const hours = this._host.hours();
    const year = form.startsWith('year');
    if (back && !year) this._host.columnFirst((was.row && this._find(was.row)) || null);
    if (back && this._isUnchanged(area, back)) {
      for (const { listed, row, down } of back.marks) {
        const item = listed && this._find(row);
        if (item) this._host.bringItem(item, down);
      }
      // Grid has put its hours back by itself.
      this._put(area, hours ? null : back.top, back.across);
      return true;
    }
    // The year finds its own place where it is new, and knows nothing of this one.
    if (year) return false;
    const again = form === was.form && !!hours === was.hours;
    const grid = form.startsWith('grid');
    const row = again ? was.stood : (was.row ?? back?.marks[0]?.row ?? null);
    const at = row && (this._find(row) ?? this._dayOf(row.day));
    // Left scrolled for the view before, which was of other days there.
    if (!again) this._toTop(area);
    if (this._host.columnFirst(at)) return false;
    if (again && grid) {
      // Its hours stand where they stood, whatever is on them.
      this._put(area, hours ? null : share * area.scrollHeight, across);
      return false;
    }
    if (!at) return false;
    if (hours || at.closest(LIST)) {
      if (!again) this._host.bringItem(at);
      // Several days may have to be scrolled along to it as well.
      if (!again && hours) this._reveal(at, false);
      return false;
    }
    if (grid || form.startsWith('month')) {
      this._reveal(at);
      return false;
    }
    // The page's first day with what stands above it, such as its week's number.
    if (!again && !row.key && at === this._days()[0]) return false;
    // Where it stood here itself, if it did, and clear of what stays at the top.
    const stood = back?.marks.find((mark) => mark.row === row && row.key)?.down;
    const clear = again ? under : Math.max(covered(area), (stood ?? 0) - (back?.top ?? 0));
    this._put(area, area.scrollTop + this._from(area, at) - clear);
    if (!again) this._reveal(at);
    return false;
  }

  /** Marks what stands in the days. The hours of one day open by themselves, so there only what is read. */
  private _marks(area: HTMLElement): Mark[] {
    const top = this._host.hours() ? null : this._top(area);
    return [top, this._row].flatMap((row) => (row && this._markOf(area, row)) || []);
  }

  private _markOf(area: HTMLElement, row: ReadingRow): Mark | null {
    const item = this._find(row);
    const at = item ?? this._dayOf(row.day);
    if (!at) return null;
    const list = at.closest<HTMLElement>(LIST);
    const [from, box] = [(list ?? area).getBoundingClientRect(), at.getBoundingClientRect()];
    const scale = drawnAt(area);
    return {
      row: item ? row : { ...row, key: undefined },
      listed: list !== null,
      down: (box.top - from.top) / scale + (list ? 0 : area.scrollTop),
      along: (box.left - from.left) / scale + (list ? 0 : area.scrollLeft),
    };
  }

  /**
   * Whether the days a layout stood at are as they were, so that its scroll says the same again. Of as
   * many days as high as before, others may be there by now: midnight moved the page on, an event went
   * from before the row to after it, or a filter took one for another.
   */
  private _isUnchanged(area: HTMLElement, { size, on, marks, across }: Stand): boolean {
    const form = this._host.form();
    if (!this._host.hours() && size !== sizeOf(area)) return false;
    if (OWN.test(form) && this._host.pageMoved(on)) return false;
    return marks.every((was) => {
      // The list beside a month's weeks is placed later, and told how far down the item was.
      if (was.listed) return true;
      const now = this._markOf(area, was.row);
      // In Grid it is the hours that stand there, whatever is on them; its dates never scroll.
      if (form.startsWith('grid') && !(was.row.key && now?.row.key)) return true;
      return (
        now !== null &&
        Math.abs(now.down - was.down) <= 2 &&
        (across === 0 || Math.abs(now.along - was.along) <= 2)
      );
    });
  }

  /**
   * Notes what the keyboard is on, which stays noted while the page asked for has it nowhere, and with
   * the day it had: a page may come in parts, and the first may draw it again for another day.
   */
  private _noteKeyed(): void {
    const on = this._host.focusedInCard();
    if (!on) {
      if (!isFocusLost()) this._keyed = null;
      return;
    }
    if (this._keyed?.on === on) return;
    const day =
      DAYS.test(this._host.form()) &&
      on.matches(`.content-container :is(${[EVENT, ...DATES].join()})`) &&
      on.matches(':focus-visible')
        ? this._rowOf(on)?.day
        : undefined;
    const at = day === undefined ? -1 : this._days().findIndex((each) => this._keyOf(each) === day);
    this._keyed = day === undefined || at < 0 ? null : { on, day, at };
  }

  /**
   * Whether a page turned to takes the keyboard's place on something, which nothing else is to give
   * away then (`_passOn`).
   *
   * @param part - What had focus
   * @returns Whether it does
   */
  passesOn(part: Element): boolean {
    return this._keyed?.on === part && this._host.pageRequested() !== this._page;
  }

  /**
   * Has the keyboard go on in a page turned to, where what it was on left with the page before: on the
   * date in the same place where the days stand side by side, else on the first, as the page starts at
   * its top. Where dates can't be pressed, on the first event of that day, or of the page, and on the
   * title where it has none. What was drawn again for another day keeps it, in view, but in a list,
   * where it may stand anywhere down the page.
   */
  private _passOn(form: string): void {
    const keyed = this._keyed;
    const now = this._host.focusedInCard();
    if (!keyed || (now ? now !== keyed.on : keyed.on.isConnected)) return;
    // Days that scroll on have some drawn before those in view, and take the keyboard themselves.
    if (this._host.daysRunOn()) return;
    const listed = form.startsWith('list');
    if (now && (!listed || this._rowOf(now)?.day === keyed.day)) {
      this._reveal(now as HTMLElement, !DATES.some((on) => now.matches(on)));
      return;
    }
    const days = this._days();
    const day = this._keyOf(days[listed ? 0 : keyed.at] ?? days[0] ?? null);
    const root = this._host.renderRoot();
    const all = (selector: string) => [
      ...root.querySelectorAll<HTMLElement>(`.content-container ${selector}`),
    ];
    const events = all(EVENT).filter((each) => tapTargetOn(each));
    const date = DATES.flatMap(all).find((each) => this._dateOn(each) === day);
    const to =
      date ??
      events.find((each) => this._rowOf(each)?.day === day) ??
      events[0] ??
      root.querySelector<HTMLElement>('.toolbar-month-button');
    to?.focus({ preventScroll: true });
    // A date stands at the top, or stays there over the hours, which are not moved for it.
    if (to) this._reveal(to, to !== date);
  }

  private _giveFocus(place: Place, reveals: boolean): void {
    const { was } = place;
    const root = this._host.renderRoot();
    if (!was) return;
    const now = this._host.focusedInCard() as HTMLElement | null;
    const elsewhere = document.activeElement;
    if (now ? !!place.menu : elsewhere && elsewhere !== document.body) return;
    const go = (to: HTMLElement | null | undefined) => {
      if (to !== now) to?.focus({ preventScroll: true });
      if (to && place.seen && reveals) this._reveal(to);
    };
    const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
    if (place.menu) {
      const rows = place.menu.isConnected
        ? [...place.menu.querySelectorAll<HTMLElement>(MENU_ROW)]
        : [];
      const checked = rows.find((row) => row.getAttribute('aria-checked') === 'true');
      (checked ?? rows[0] ?? root.querySelector<HTMLElement>('button.mode-button'))?.focus();
    } else if (place.event) {
      // A month or a year that draws it no more has a place of its own for focus.
      const listed = /^(month|year)/.test(this._host.form())
        ? undefined
        : all(`.content-container ${EVENT}`).find(
            (each) => tapTargetOn(each) && (!this._host.daysRunOn() || this._shows(each)),
          );
      go(this._find(place.event) ?? now ?? listed);
    } else if (place.date !== undefined) {
      go(
        [place.on!, ...DATES]
          .flatMap((on) => all(`.content-container ${on}`))
          .find((each) => this._dateOn(each) === place.date),
      );
    }
  }

  /** What is read in the events area: the row before, unless somebody has scrolled or gone on since. */
  private _read(area: HTMLElement): ReadingRow | null {
    // They go on to another day, and so does whatever is drawn next.
    if (this._host.gridDayAhead()) return null;
    if (this._stays(area)) return this._row;
    const went = this._host.wentTo();
    if (went) {
      const key = went.item ? this._rowOf(went.item)?.key : undefined;
      return { day: getLocalDateKey(went.day), key, page: this._host.pageRequested() };
    }
    // Asked for since the last draw, which the days on screen don't show yet.
    if (this._anchors && !same(this._anchors, this._host.anchors())) return null;
    // The hours open further down by themselves, and go on with the time.
    const isOpened = this._host.hours()?.scrolled === false && Math.abs(this._across(area)) <= 1;
    return isOpened ? null : this._top(area);
  }

  /**
   * What stands uppermost in the events area where it is scrolled, or null; where several do side by
   * side, the earliest day's.
   */
  private _top(area: HTMLElement): ReadingRow | null {
    if (/^(month|year)/.test(this._host.form())) return null;
    const row = this._host.columnRow();
    if (row !== undefined) return row && this._rowIn(row);
    if (area.scrollTop <= 1 && Math.abs(this._across(area)) <= 1) return null;
    const clear = this._clear(area);
    // A day that rests at the top has no fade over it.
    const rests = offRest.get(area)?.() === 0 ? fadeOf(area) * drawnAt(area) : 0;
    const view = { ...clear, top: clear.top - rests };
    const whole = ({ top, bottom, left: start, right, height }: DOMRect) =>
      height > 0 &&
      top >= view.top - 1 &&
      bottom <= view.bottom + 1 &&
      start >= view.left - 1 &&
      right <= view.right + 1;
    // What stands in Grid's band stays there, wherever the hours are.
    let first: HTMLElement | undefined;
    let least = Infinity;
    for (const each of this._items()) {
      const box = each.getBoundingClientRect();
      if (each.closest('.grid-allday-row') || !whole(box) || box.top > least - 1) continue;
      first = each;
      least = box.top;
    }
    if (first) return this._rowOf(first);
    const shows = ({ top, bottom, left: start, right }: DOMRect) =>
      bottom > view.top + 1 && top < view.bottom && right > view.left + 1 && start < view.right - 1;
    const day = this._keyOf(
      this._days().find((each) => shows(each.getBoundingClientRect())) ?? null,
    );
    return day === null ? null : { day, page: this._host.pageRequested() };
  }

  /**
   * How far sideways somebody scrolled the area. Days that slide stand years along it, and rest with the
   * page's first at its start: their page says it all, and whatever is drawn next starts at its own.
   */
  private _across(area: HTMLElement): number {
    return this._host.gridSlides() ? 0 : area.scrollLeft;
  }

  private _first(): string {
    const at = this._host.columnRow();
    return at ? JSON.stringify(this._rowIn(at)) : '';
  }

  /** What a row of the list draws, or its day. */
  private _rowIn(row: Element): ReadingRow | null {
    return this._rowOf(row.querySelector(ITEMS) ?? row);
  }

  private _rowOf(item: Element): ReadingRow | null {
    const event = tapTargetOn(item)?.event;
    const todo = (item as HTMLElement).dataset;
    let day = todo.todoDay;
    for (let at: Element | null = item; at && !day; at = at.parentElement) {
      day = this._keyOf(at) ?? undefined;
    }
    day ??= event && startDay(event);
    const key = event ? eventKey(event) : todo.key;
    const id = event && eventIdentity(event);
    return day ? { day, key, id, page: this._host.pageRequested() } : null;
  }

  /**
   * An item as drawn now: on its day, else where an event of several days is drawn first. One whose
   * title was edited meanwhile is found by its id where only one has it, on its day before anything
   * elsewhere: a calendar may give a whole series one id, and its days the same title.
   */
  private _find({ day, key, id }: ReadingRow): HTMLElement | null {
    if (key === undefined) return null;
    const items = this._items();
    const onDay = (each: HTMLElement) => this._rowOf(each)?.day === day;
    const only = (some: HTMLElement[]) => (some.length === 1 ? some[0] : undefined);
    const exact = items.filter((each) => {
      const event = tapTargetOn(each)?.event;
      return key === (event ? eventKey(event) : each.dataset.key);
    });
    const byId = items.filter((each) => {
      const event = tapTargetOn(each)?.event;
      return id !== undefined && event && eventIdentity(event) === id;
    });
    return exact.find(onDay) ?? only(byId.filter(onDay)) ?? exact[0] ?? only(byId) ?? null;
  }

  private _dayOf(day: string): HTMLElement | null {
    return this._days().find((each) => this._keyOf(each) === day) ?? null;
  }

  private get _area(): HTMLElement | null {
    // Not there before the first draw.
    const root = this._host.renderRoot() as ParentNode | undefined;
    return root?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  private _items(): HTMLElement[] {
    const root = this._host.renderRoot();
    return [...root.querySelectorAll<HTMLElement>(`.content-container :is(${ITEMS})`)];
  }

  /** The events area without what the fades and what stays in place cover of it. */
  private _clear(area: HTMLElement) {
    const { top, bottom, left, right } = area.getBoundingClientRect();
    const clear = getComputedStyle(area);
    const px = (value: string) => computedPx(value) * drawnAt(area);
    return {
      top: top + covered(area) * drawnAt(area),
      bottom: bottom - px(clear.scrollPaddingBottom),
      left: left + px(clear.scrollPaddingLeft),
      right: right - px(clear.scrollPaddingRight),
    };
  }

  /**
   * How far under the events area's top something stands, in the area's own pixels: full size places
   * its card's row while the dialog is still growing.
   */
  private _from(area: HTMLElement, at: Element): number {
    const by = at.getBoundingClientRect().top - area.getBoundingClientRect().top;
    return by / drawnAt(area);
  }

  /**
   * How far the events area would have to scroll for something in it to be in view, clear of what
   * stays in place there and of the fades.
   *
   * @returns Sideways and down, or null outside the area
   */
  private _past(target: Element): [number, number] | null {
    const area = target.closest<HTMLElement>('.content-container');
    // The list beside a month's weeks scrolls by itself.
    if (!area || target.closest(LIST)) return null;
    const [at, view] = [target.getBoundingClientRect(), this._clear(area)];
    const scale = drawnAt(area);
    const past = (from: number, to: number, start: number, end: number) =>
      (from < start ? from - start : Math.max(0, Math.min(to - end, from - start))) / scale;
    const down = area.scrollHeight - area.clientHeight > 1;
    // Sideways only where a hand could: Grid hides what of its last day hangs over.
    const across =
      area.scrollWidth - area.clientWidth > 1 && getComputedStyle(area).overflowX !== 'hidden';
    return [
      across ? past(at.left, at.right, view.left, view.right) : 0,
      down ? past(at.top, at.bottom, view.top, view.bottom) : 0,
    ];
  }

  /** Whether any of something in the events area is in view. */
  private _shows(target: Element): boolean {
    const view = target.closest('.content-container')?.getBoundingClientRect();
    const at = target.getBoundingClientRect();
    return (
      !!view &&
      at.bottom > view.top &&
      at.top < view.bottom &&
      at.right > view.left &&
      at.left < view.right
    );
  }

  /** Brings something into view in the events area, sideways alone if asked, and moves nothing around it. */
  private _reveal(target: HTMLElement, downToo = true): void {
    const area = target.closest('.content-container');
    const [across, down] = this._past(target) ?? [0, 0];
    if (!area) return;
    this._put(
      area,
      down && downToo ? area.scrollTop + down : null,
      across ? area.scrollLeft + across : null,
    );
  }

  private _dateOn(control: Element): string | undefined {
    const day = dayControlOn(control);
    return day === undefined ? undefined : getLocalDateKey(new Date(day));
  }

  private _days(): HTMLElement[] {
    return [
      ...this._host.renderRoot().querySelectorAll<HTMLElement>(`.content-container :is(${DAY})`),
    ].filter(
      (each) =>
        daySlotOn(each)?.kind === 'day' &&
        // Days that slide are drawn beside those in view too.
        !(this._host.gridSlides() && each.hasAttribute('aria-hidden')),
    );
  }

  private _keyOf(day: Element | null): string | null {
    const slot = daySlotOn(day);
    return slot?.kind === 'day' ? getLocalDateKey(new Date(slot.timestamp)) : null;
  }
}

/**
 * How much of its size the events area is drawn at: less than 1 while full size, whose card is placed
 * then, is still growing. A size is whole pixels, so what differs by less is none.
 */
function drawnAt(area: HTMLElement): number {
  const scale = area.getBoundingClientRect().height / area.offsetHeight;
  return scale > 0 && isFinite(scale) && Math.abs(scale - 1) > 0.01 ? scale : 1;
}

/** How much of the area's top is covered: by the rows pinned there, as measured, and the fade under them. */
const covered = (area: HTMLElement): number =>
  computedPx(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY)) + fadeOf(area);

const fadeOf = (area: HTMLElement): number => computedPx(getComputedStyle(area).scrollPaddingTop);

/** What decides where a scroll stands: the room, and how much there is to scroll through. */
const sizeOf = ({ clientWidth, clientHeight, scrollWidth, scrollHeight }: Element): string =>
  [clientWidth, clientHeight, scrollWidth, scrollHeight].join();

/** Whether an area is where it was; how far sideways, for one whose days slide, is given. */
const isExact = (
  area: Element,
  { top, across }: { top: number; across: number },
  isAcross = area.scrollLeft,
): boolean => Math.abs(top - area.scrollTop) <= 1 && Math.abs(across - isAcross) <= 1;

/** Whether an area is where it was, or only as far from it as days grown shorter leave it. */
const isAt = (area: Element, top: number, across: number): boolean =>
  (Math.abs(top - area.scrollTop) <= 1 || (area.scrollTop < top && atFoot(area))) &&
  Math.abs(across - area.scrollLeft) <= 1;

/** At its end, where days that turned out shorter have the browser move an area up, and no hand. */
const atFoot = ({ scrollTop, clientHeight, scrollHeight }: Element) =>
  scrollTop + clientHeight >= scrollHeight - 1;

/** The forms that scroll by themselves as well. */
const OWN = /^(month|year)/;

/** The forms that list a page's days one after another. */
const AGENDA = /^(list|column)/;

/** The forms that leave the focus of a page turned to the browser; a month and a year have their own. */
const DAYS = /^(list|column|grid)/;

/** Whether nothing on the page has focus. */
const isFocusLost = (): boolean =>
  !document.activeElement || document.activeElement === document.body;

/** The day an event starts on, `YYYY-MM-DD`. */
const startDay = ({ start }: Types.CalendarEventData): string =>
  start.date ?? getLocalDateKey(Zone.parse(start.dateTime!));
