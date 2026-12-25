/**
 * What a reader is at where the days are drawn another way: Day Cards and the list that stands in
 * for them. The new form draws every day afresh, so the element that held focus goes, and a page of a
 * few days has other days on it than the list a reader scrolled through.
 */

import { dayControlOn, daySlotOn, tapTargetOn } from './activation';
import type * as Types from '../config/types';
import { getLocalDateKey } from '../utils/dates';

/** An event a press opens (`tapTargetOn`). */
const EVENT = '.event-interactive';
/** A date a press opens (`dayControlOn`). */
const DATE = '.day-add-button';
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
  /** The day, `YYYY-MM-DD`, or null where no day is drawn. */
  readonly day: string | null;
  /** What had focus, and what it stood for. */
  readonly was: Element | null;
  readonly event?: Types.CalendarEventData;
  readonly date?: number;
  readonly menu?: Element | null;
}

/** One card's. */
export class ReadingPlace {
  constructor(private readonly _host: ReadingPlaceHost) {}

  private _place: Place | null = null;

  /**
   * Notes the place, before another form is drawn.
   *
   * @param form - Whether it is: false where the menu alone changes, and nothing is to be scrolled
   * @returns The day being read: a search result's, what has focus's, or the first in view; null
   *   where that is the first drawn
   */
  hold(form = true): string | null {
    const active = this._host.focusedInCard();
    const event = tapTargetOn(active?.closest(EVENT))?.event;
    const date = dayControlOn(active?.closest(DATE));
    const days = this._days();
    const at = active && days.find((each) => each.contains(active));
    const day =
      this._host.ringedDay() ?? this._keyOf(at ?? null) ?? this._keyOf(this._firstInView(days));
    this._place = { day: form ? day : null, was: active, event, date, menu: active?.closest(MENU) };
    return day === this._keyOf(days[0] ?? null) ? null : day;
  }

  /** Gives focus back once the other form is drawn, and brings the day into view. */
  give(): void {
    const place = this._place;
    if (!place || !this._host.pageDrawn()) return;
    this._place = null;
    const { was } = place;
    const root = this._host.renderRoot();
    this._show(place.day);
    if (!was || this._host.focusedInCard()) return;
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
      (there ?? same[0] ?? events[0])?.focus();
    } else if (place.date !== undefined) {
      const key = getLocalDateKey(new Date(place.date));
      all(`.content-container ${DATE}`)
        .find((each) => getLocalDateKey(new Date(dayControlOn(each) ?? 0)) === key)
        ?.focus();
    }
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
