/**
 * What a reader is at as the days are drawn another way: another view or mode, the sidebar beside
 * them or not, To-do in their place and back, more columns or fewer. The element that held focus goes
 * or stands for another day from then on, the events area is a new one or still scrolled for the view
 * before, and a page of a few days has other days on it than the list a reader scrolled through.
 *
 * The row read is one for the whole card. It stays that row through views that show it without being
 * scrolled, until somebody scrolls, turns the page or selects a day: so the way there and back ends
 * where it began, and nothing has to say when it ends.
 */

import { dayControlOn, daySlotOn, tapTargetOn } from './activation';
import type * as Types from '../config/types';
import { computedPx } from '../utils/content-box';
import { getLocalDateKey } from '../utils/dates';
import { eventKey } from '../utils/event-key';
import * as Zone from '../utils/zone';

/** An event a press opens (`tapTargetOn`). */
const EVENT = '.event-interactive';
/** An event as drawn, or a to-do among them by its list and uid. */
const ITEMS = `${EVENT}, [data-todo-day][data-key]`;
/** A date a press opens (`dayControlOn`): one button, or the date beside one that adds an event. */
const DATES = ['.day-add-button', '.day-opens-apart'];
/** A day as each form draws it, with its slot on it (`daySlotOn`). */
const DAY = '.day-table, .lane-day, .day-column, .grid-day-header';
/** The list that runs on beside a month's weeks, a scroller of its own. */
const LIST = '.month-days';
/** What a hand does as it scrolls. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
/** The menu the form is picked in, and a row of it. */
const MENU = 'dialog.mode-menu';
const MENU_ROW = '[role^="menuitem"]';

/** What it asks of the card. */
export interface ReadingPlaceHost {
  /** What decides that a place is still where the card left it: the page, and what is selected. */
  anchors(): readonly unknown[];
  /** Has an item's column stand first, where List's days stand side by side; whether they do. */
  columnFirst(item: Element | null): boolean;
  /**
   * The row that stands first there, null where that is the page's own first, and undefined where the
   * days don't stand side by side. A page may be drawn from a later day on, with nothing scrolled.
   */
  columnRow(): Element | null | undefined;
  /**
   * Has a view that scrolls by itself show an item, as the hours of one day in Grid and the list
   * beside a month's weeks do.
   */
  bringItem(item: Element): void;
  focusedInCard(): Element | null;
  /** The view drawn, and which of the modes that draw alike. */
  form(): string;
  /**
   * Where Grid places the hours of one day itself: whether somebody scrolled them, and whether they
   * stand at what was read, by that or by `bringItem`. Null anywhere else.
   */
  hours(): { readonly scrolled: boolean; readonly read: boolean } | null;
  /** Whether the page asked for is the one drawn, its events in. */
  pageDrawn(): boolean;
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
  /** The page it was read on, which another view keeps where it holds the day. */
  readonly page: string | null;
}

/** Where the card itself left the events area. */
interface Left {
  readonly area: Element;
  readonly top: number;
  readonly across: number;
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
  /** What Grid's hours stand at, which it keeps by itself through other views. */
  private _hoursAt: ReadingRow | null = null;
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
      this._place = { ...this._place, row: null, stood: null, anchors: undefined };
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
    this._row = opened ? { day: getLocalDateKey(opened), page } : this._read(area);
    const hours = this._host.hours();
    if (hours?.scrolled) this._hoursAt = this._row;
    const row = opened ? this._row : (ringed ?? event ?? (day ? { day, page } : this._row));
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
      across: area.scrollLeft,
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
  }

  /** Nothing is read any more, as the card goes back to its start. */
  forget(): void {
    this._row = this._place = this._hoursAt = null;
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
    const wins = !place || (place.anchors && !same(place.anchors, anchors));
    // Another page of Agenda starts at its top, where the one before was scrolled away.
    const turned = page !== this._page && this._page !== undefined && AGENDA.test(form);
    if (area && wins && turned && !this._host.ringedDay()) area.scrollTop = 0;
    this._page = page;
    // A day or a page somebody asked for is where they are, whatever they had scrolled to before.
    const chose = this._anchors !== undefined && !same(this._anchors, anchors);
    this._anchors = anchors;
    if (!place) {
      if (chose) this._mark(area, null);
      return;
    }
    this._place = null;
    const root = this._host.renderRoot();
    root.removeEventListener('focusin', this._moved);
    for (const type of HANDS) root.removeEventListener(type, this._handled);
    const { waits } = place;
    const scrolled =
      place.handled &&
      area !== null &&
      waits?.area === area &&
      !this._isAt(area, waits.top, waits.across);
    if (scrolled) {
      // Somebody reads on in the days that waited, and is where they are.
      this._row = this._left = null;
    } else if (wins) {
      if (area && form !== place.form && !form.startsWith('year')) this._toTop(area);
      this._mark(area, null);
    } else {
      if (area) this._restore(area, place, form);
      this._mark(area, this._row);
    }
    this._giveFocus(place, !scrolled);
  }

  /** Notes where the card leaves the area, and what is read there. */
  private _mark(area: HTMLElement | null, row: ReadingRow | null): void {
    this._row = row;
    this._left = area && {
      area,
      top: area.scrollTop,
      across: area.scrollLeft,
      first: this._first(),
      anchors: this._host.anchors(),
    };
  }

  /** Whether an area is where it was, or only as far from it as days grown shorter leave it. */
  private _isAt(area: Element, top: number, across: number): boolean {
    return (
      (Math.abs(top - area.scrollTop) <= 1 || (area.scrollTop < top && atFoot(area))) &&
      Math.abs(across - area.scrollLeft) <= 1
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

  /** Takes back what the view before had scrolled, but for the hours, which Grid has placed by now. */
  private _toTop(area: HTMLElement): void {
    area.scrollLeft = 0;
    if (!this._host.hours()) area.scrollTop = 0;
  }

  /** Scrolls the events area to where the row stood, or where another form draws it, to have it first. */
  private _restore(area: HTMLElement, { under, share, across, ...was }: Place, form: string) {
    // The year finds its own place, and knows nothing of this one.
    if (form.startsWith('year')) return;
    const hours = this._host.hours();
    const again = form === was.form && !!hours === was.hours;
    const grid = form.startsWith('grid');
    const row = again ? was.stood : was.row;
    const at = row && (this._find(row) ?? this._dayOf(row.day));
    // Left scrolled for the view before, which was of other days there.
    if (!again) this._toTop(area);
    if (this._host.columnFirst(at)) return;
    if (again && grid) {
      // Its hours stand where they stood, whatever is on them.
      if (!hours) area.scrollTop = share * area.scrollHeight;
      area.scrollLeft = across;
      return;
    }
    if (!at) return;
    if (hours) {
      const stands = this._hoursAt;
      if (hours.read && stands?.day === row.day && stands.key === row.key) return;
      this._hoursAt = row;
    }
    if (hours || at.closest(LIST)) {
      if (!again) this._host.bringItem(at);
      return;
    }
    if (grid || form.startsWith('month')) {
      this._reveal(at);
      return;
    }
    // The page's first day with what stands above it, such as its week's number.
    if (!again && !row.key && at === this._days()[0]) return;
    const clear = again ? under : computedPx(getComputedStyle(area).scrollPaddingTop);
    area.scrollTop += this._from(area, at) - clear;
    if (!again) this._reveal(at);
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
        : all(`.content-container ${EVENT}`).find((each) => tapTargetOn(each));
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
    const went = this._host.wentTo();
    if (went) {
      const key = went.item ? this._rowOf(went.item)?.key : undefined;
      return { day: getLocalDateKey(went.day), key, page: this._host.pageRequested() };
    }
    // Asked for since the last draw, which the days on screen don't show yet.
    if (this._anchors && !same(this._anchors, this._host.anchors())) return null;
    const left = this._left;
    const unmoved = left !== null && same(left.anchors, this._host.anchors());
    // The hours open further down by themselves, and go on with the time.
    if (this._host.hours()?.scrolled === false) return unmoved ? this._row : null;
    const stays =
      unmoved &&
      (this._host.form().startsWith('year') ||
        (left.area === area &&
          this._isAt(area, left.top, left.across) &&
          left.first === this._first()));
    return stays ? this._row : this._top(area);
  }

  /** What stands first in the events area where it is scrolled, or null. */
  private _top(area: HTMLElement): ReadingRow | null {
    if (/^(month|year)/.test(this._host.form())) return null;
    const row = this._host.columnRow();
    if (row !== undefined) return row && this._rowIn(row);
    if (area.scrollTop <= 1 && Math.abs(area.scrollLeft) <= 1) return null;
    const view = this._clear(area);
    const whole = ({ top, bottom, left: start, right, height }: DOMRect) =>
      height > 0 &&
      top >= view.top - 1 &&
      bottom <= view.bottom + 1 &&
      start >= view.left - 1 &&
      right <= view.right + 1;
    // What stands in Grid's band stays there, wherever the hours are.
    const first = this._items().find(
      (each) => !each.closest('.grid-allday-row') && whole(each.getBoundingClientRect()),
    );
    if (first) return this._rowOf(first);
    const shows = ({ top, bottom, left: start, right }: DOMRect) =>
      bottom > view.top + 1 && top < view.bottom && right > view.left + 1 && start < view.right - 1;
    const day = this._keyOf(
      this._days().find((each) => shows(each.getBoundingClientRect())) ?? null,
    );
    return day === null ? null : { day, page: this._host.pageRequested() };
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
    return day ? { day, key, page: this._host.pageRequested() } : null;
  }

  /** An item as drawn now: on its day, else where an event of several days is drawn first. */
  private _find({ day, key }: ReadingRow): HTMLElement | null {
    if (key === undefined) return null;
    const drawn = this._items().filter((each) => {
      const event = tapTargetOn(each)?.event;
      return key === (event ? eventKey(event) : each.dataset.key);
    });
    return drawn.find((each) => this._rowOf(each)?.day === day) ?? drawn[0] ?? null;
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
      top: top + px(clear.scrollPaddingTop),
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

  /** Brings something into view in the events area, and moves nothing around it. */
  private _reveal(target: HTMLElement): void {
    const area = target.closest('.content-container');
    const [across, down] = this._past(target) ?? [0, 0];
    if (area && across) area.scrollLeft += across;
    if (area && down) area.scrollTop += down;
  }

  private _dateOn(control: Element): string | undefined {
    const day = dayControlOn(control);
    return day === undefined ? undefined : getLocalDateKey(new Date(day));
  }

  private _days(): HTMLElement[] {
    return [
      ...this._host.renderRoot().querySelectorAll<HTMLElement>(`.content-container :is(${DAY})`),
    ].filter((each) => daySlotOn(each)?.kind === 'day');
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

/** At its end, where days that turned out shorter have the browser move an area up, and no hand. */
const atFoot = ({ scrollTop, clientHeight, scrollHeight }: Element) =>
  scrollTop + clientHeight >= scrollHeight - 1;

/** The forms that list a page's days one after another. */
const AGENDA = /^(list|column)/;

/** The day an event starts on, `YYYY-MM-DD`. */
const startDay = ({ start }: Types.CalendarEventData): string =>
  start.date ?? getLocalDateKey(Zone.parse(start.dateTime!));
