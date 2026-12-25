/**
 * What a reader is at where the days are drawn another way: Day Cards in one row, in two or fewer of
 * them, and the list that stands in for them. The element that held focus goes, or stands for another
 * day from then on, and a page of a few days has other days on it than the list a reader scrolled
 * through.
 */

import { dayControlOn, daySlotOn, tapTargetOn } from './activation';
import type * as Types from '../config/types';
import { computedPx } from '../utils/content-box';
import { getLocalDateKey } from '../utils/dates';

/** An event a press opens (`tapTargetOn`). */
const EVENT = '.event-interactive';
/** A date a press opens (`dayControlOn`): one button, or the date beside one that adds an event. */
const DATES = ['.day-add-button', '.day-opens-apart'];
/** A day as each form draws it, with its slot on it (`daySlotOn`). */
const DAY = '.day-table, .lane-day, .day-column';
/** The menu the form is picked in, and a row of it. */
const MENU = 'dialog.mode-menu';
const MENU_ROW = '[role^="menuitem"]';

/** What it asks of the card. */
export interface ReadingPlaceHost {
  focusedInCard(): Element | null;
  /** Whether the page asked for is the one drawn, its events in. */
  pageDrawn(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  /** The day of the search result ringed now, `YYYY-MM-DD`, or null. */
  ringedDay(): string | null;
}

interface Place {
  /** The day, `YYYY-MM-DD`, or null where none is read. */
  readonly day: string | null;
  /** Whether the day is to be scrolled to. */
  readonly scrolls: boolean;
  /** What had focus, and what it stood for. */
  readonly was: Element | null;
  readonly event?: Types.CalendarEventData;
  readonly date?: string;
  /** Whether what had focus was in view, which it then stays. */
  readonly seen: boolean;
  /** The button the date was on. */
  readonly on?: string;
  readonly menu?: Element | null;
}

/** One card's. */
export class ReadingPlace {
  constructor(private readonly _host: ReadingPlaceHost) {}

  private _place: Place | null = null;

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

  /**
   * Notes the place, before the days are drawn another way.
   *
   * @param scrolls - Whether the new form scrolls otherwise, so the first day in view counts too
   * @returns The day being read: a search result's, what has focus's, or the first in view; null
   *   where that is the first drawn, or none is read
   */
  hold(scrolls: boolean): string | null {
    const active = this._host.focusedInCard();
    const days = this._days();
    const first = this._keyOf(days[0] ?? null);
    // A width that moves again before the page is in: what is drawn is no longer what was read.
    const owed = this._place;
    const waits = !this._host.pageDrawn() && !!active?.closest('.content-container');
    if (owed && (!active || active === owed.was || waits)) {
      this._place = { ...owed, scrolls: owed.scrolls || scrolls };
      return owed.day === first ? null : owed.day;
    }
    const event = tapTargetOn(active?.closest(EVENT))?.event;
    const on = DATES.find((each) => active?.closest(each));
    const date = on && this._dateOn(active!.closest(on)!);
    const at = active && days.find((each) => each.contains(active));
    const day =
      this._host.ringedDay() ??
      this._keyOf(at ?? null) ??
      (scrolls ? this._keyOf(this._firstInView(days)) : null);
    const menu = active?.closest(MENU);
    const seen = !!active && this._shows(active);
    this._place = { day, scrolls, was: active, event, date, on, menu, seen };
    if (active) this._host.renderRoot().addEventListener('focusin', this._moved);
    return day === first ? null : day;
  }

  /**
   * Gives focus back once the days are drawn, and brings the day into view. What still has focus
   * keeps it only where it stands for what it did; focus outside the card is never taken.
   */
  give(): void {
    const place = this._place;
    if (!place || !this._host.pageDrawn()) return;
    this._place = null;
    const { was } = place;
    const root = this._host.renderRoot();
    root.removeEventListener('focusin', this._moved);
    if (place.scrolls) this._show(place.day);
    if (!was) return;
    const now = this._host.focusedInCard() as HTMLElement | null;
    const elsewhere = document.activeElement;
    if (now ? !!place.menu : elsewhere && elsewhere !== document.body) return;
    const go = (to: HTMLElement | null | undefined) => {
      if (to !== now) to?.focus();
      if (to && place.seen) this._reveal(to);
    };
    const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
    if (place.menu) {
      const rows = place.menu.isConnected
        ? [...place.menu.querySelectorAll<HTMLElement>(MENU_ROW)]
        : [];
      const checked = rows.find((row) => row.getAttribute('aria-checked') === 'true');
      (checked ?? rows[0] ?? root.querySelector<HTMLElement>('button.mode-button'))?.focus();
    } else if (place.event) {
      // By what they say, since a page loaded anew has events of its own.
      const said = ({ _source, _entityId }: Types.CalendarEventData) =>
        JSON.stringify([_source, _entityId]);
      const events = all(`.content-container ${EVENT}`).filter((each) => tapTargetOn(each));
      const whose = said(place.event);
      const same = events.filter((each) => said(tapTargetOn(each)!.event) === whose);
      const start = JSON.stringify(place.event.start);
      const there = same.find((each) => JSON.stringify(tapTargetOn(each)!.event.start) === start);
      go(there ?? same[0] ?? now ?? events[0]);
    } else if (place.date !== undefined) {
      go(
        [place.on!, ...DATES]
          .flatMap((on) => all(`.content-container ${on}`))
          .find((each) => this._dateOn(each) === place.date),
      );
    }
  }

  /**
   * How far the events area would have to scroll for something in it to be in view, clear of what
   * stays in place there and of the fades.
   *
   * @returns Sideways and down, or null outside the area
   */
  private _past(target: Element): [number, number] | null {
    const area = target.closest<HTMLElement>('.content-container');
    if (!area) return null;
    const clear = getComputedStyle(area);
    const [at, view] = [target.getBoundingClientRect(), area.getBoundingClientRect()];
    const past = (from: number, to: number, start: number, end: number) =>
      from < start ? from - start : Math.max(0, Math.min(to - end, from - start));
    const down = area.scrollHeight - area.clientHeight > 1;
    const across = area.scrollWidth - area.clientWidth > 1;
    return [
      across
        ? past(
            at.left,
            at.right,
            view.left + computedPx(clear.scrollPaddingLeft),
            view.right - computedPx(clear.scrollPaddingRight),
          )
        : 0,
      down
        ? past(
            at.top,
            at.bottom,
            view.top + computedPx(clear.scrollPaddingTop),
            view.bottom - computedPx(clear.scrollPaddingBottom),
          )
        : 0,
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

  /** The first day with an event that starts in view, else the first with any of it there. */
  private _firstInView(days: ReadonlyArray<HTMLElement>): HTMLElement | null {
    const area = days[0]?.closest('.content-container')?.getBoundingClientRect();
    if (!area) return null;
    const across = ({ left, right }: DOMRect) => right > area.left + 1 && left < area.right - 1;
    const starts = (each: Element) => {
      const box = each.getBoundingClientRect();
      return box.top >= area.top - 1 && box.top < area.bottom && across(box);
    };
    const shows = (each: Element) => {
      const box = each.getBoundingClientRect();
      return box.bottom > area.top + 1 && across(box);
    };
    return (
      days.find((each) => [...each.querySelectorAll('.event')].some(starts)) ??
      days.find(shows) ??
      null
    );
  }

  /** Scrolls the events area, and nothing around it, to a day drawn further down. */
  private _show(day: string | null): void {
    const days = day === null ? [] : this._days();
    const at = days.findIndex((each) => this._keyOf(each) === day);
    const area = days[at]?.closest('.content-container');
    if (!area) return;
    const by = days[at].getBoundingClientRect().top - area.getBoundingClientRect().top;
    // The first one with what stands above it, such as its week's number.
    area.scrollTop = at === 0 ? 0 : area.scrollTop + Math.max(0, by);
  }
}
