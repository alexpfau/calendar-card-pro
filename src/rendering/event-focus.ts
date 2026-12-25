/**
 * Focus on an event whose view is drawn another way: Day Cards and the list that stands in for them,
 * one row of days and two. The new form draws every event afresh, so the element that held focus
 * goes, and focus with it.
 */

import { tapTargetOn } from './activation';
import type * as Types from '../config/types';

/** What carries an event in every view (`tapTargetOn`). */
const EVENT = '.event-interactive';

/** What it asks of the card. */
export interface EventFocusHost {
  focusedInCard(): Element | null;
  renderRoot(): HTMLElement | DocumentFragment;
}

/** One card's keeper. */
export class EventFocus {
  constructor(private readonly _host: EventFocusHost) {}

  /** The event that held focus as its form was taken away. */
  private _from: { readonly was: Element; readonly event: Types.CalendarEventData } | null = null;

  /** Notes the event that has focus, before another form is drawn. */
  hold(): void {
    const was = this._host.focusedInCard()?.closest(EVENT);
    const event = tapTargetOn(was)?.event;
    if (was && event) this._from = { was, event };
  }

  /** Gives focus to the same event once the new form is drawn, or to the first one there. */
  give(): void {
    const from = this._from;
    if (!from || from.was.isConnected) return;
    this._from = null;
    if (this._host.focusedInCard()) return;
    const events = [
      ...this._host.renderRoot().querySelectorAll<HTMLElement>(`.content-container ${EVENT}`),
    ].filter((each) => tapTargetOn(each));
    const same = events.filter((each) => {
      const { event } = tapTargetOn(each)!;
      return event._source === from.event._source && event._entityId === from.event._entityId;
    });
    const day = JSON.stringify(from.event.start);
    const there = same.find((each) => JSON.stringify(tapTargetOn(each)!.event.start) === day);
    (there ?? same[0] ?? events[0])?.focus();
  }
}
