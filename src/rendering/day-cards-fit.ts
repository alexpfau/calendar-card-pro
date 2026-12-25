/**
 * Whether Day Cards have the height for their days: the one answer the view drawn, the mode menu, the
 * switcher and the count go by, through the mark it leaves on the configuration a layout is fitted
 * against (`_shown.low`, read by `ViewConfig.resolveColumnFit`).
 *
 * Only a height a host sets can be too low: a Sections slot, full size, or a panel view for a card
 * with a height of its own. A card that grows with its days, or whose author gave it a height
 * elsewhere, keeps Day Cards at any. Below the line they say less than List does, which stands in
 * for them. Three days or more side by side say more, and have a lower one.
 *
 * It is judged by the room as `FormRoom` reads it, the same whichever of the two is drawn, and never
 * by the width, which only picks the line: when the days are too narrow is `resolveColumnFit`'s to say, and what docks beside
 * them goes by that alone.
 */

import { tapTargetOn } from './activation';
import { FormRoom } from './form-room';
import { asksForToolbar } from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { DAY_CARDS_ROOM_LINE, DAY_CARDS_WIDE_ROOM_LINE, roomHeight } from '../utils/events-room';

/** What carries an event in Day Cards and in List (`tapTargetOn`). */
const EVENT = '.event-interactive';

/** What the answer asks of the card. */
export interface DayCardsFitHost {
  config(): Types.Config;
  /** The width the layout is fitted to. */
  measuredWidthPx(): number | null;
  /** How many days stand side by side, or would by the width. */
  dayCardsAcross(): number;
  /** Whether Day Cards can be drawn or offered here, on screen or in the menu. */
  dayCardsReachable(): boolean;
  effectiveView(): Types.EffectiveView;
  focusedInCard(): Element | null;
  holdsSectionsSlot(): boolean;
  inPanelView(): boolean;
  isBeingEdited(): boolean;
  isConnected(): boolean;
  isExpanded(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  shadowRoot(): ShadowRoot | null;
}

/** One card's answer. */
export class DayCardsFit {
  /**
   * @param _host - The card
   * @param _changed - Fits the layout anew, as the answer became another
   */
  constructor(
    private readonly _host: DayCardsFitHost,
    private readonly _changed: () => void,
  ) {}

  private _low = false;
  /** Whether anything was judged yet: the first time takes the line to enter. */
  private _judged = false;
  /** The event that held focus as its form was taken away. */
  private _focus: { readonly was: Element; readonly event: Types.CalendarEventData } | null = null;
  private readonly _room = new FormRoom(
    () => this._host.shadowRoot(),
    () => this.judge(),
  );

  /** Whether the height is too low for them, as last judged. */
  get low(): boolean {
    return this._low;
  }

  /** Judges anew, after an update or once a size moved. */
  judge(): void {
    const host = this._host;
    if (!host.isConnected()) return;
    this._giveFocus();
    const view = host.effectiveView();
    const config = host.config();
    const size = ViewConfig.resolveCardSize(config, 'column');
    const given = host.holdsSectionsSlot();
    const set = given || (host.inPanelView() && size.height !== 'auto');
    if (!set || host.isBeingEdited() || !host.dayCardsReachable()) {
      this._settle(false);
      this.release();
      return;
    }
    // Grid and Month have chrome of their own: the answer waits for one of Agenda's modes, and is
    // given before the browser paints it.
    if (view !== 'column' && view !== 'list') return;
    // Nor before the card is measured, as how many days stand side by side picks the line.
    if (host.measuredWidthPx() === null) return;
    const area = host.renderRoot().querySelector<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    if (!area || !card) return;
    const roomPx = this._room.read(
      card,
      area,
      given ? null : roomHeight(size, asksForToolbar(config)),
    );
    if (roomPx === null) return;
    const held = this._judged && !this._low;
    this._judged = true;
    this._settle(
      !this._room.holds(
        card,
        area,
        roomPx,
        { held, drawn: view === 'column' },
        [config, host.measuredWidthPx(), host.isExpanded()],
        undefined,
        host.dayCardsAcross() > 2 ? DAY_CARDS_WIDE_ROOM_LINE : DAY_CARDS_ROOM_LINE,
      ),
    );
  }

  private _settle(low: boolean): void {
    if (low === this._low) return;
    this._low = low;
    const was = this._host.focusedInCard()?.closest(EVENT);
    const event = tapTargetOn(was)?.event;
    this._focus = was && event ? { was, event } : null;
    this._changed();
  }

  /** Focus goes on to the same event once the other form is drawn, or to the first one there. */
  private _giveFocus(): void {
    const from = this._focus;
    if (!from || from.was.isConnected) return;
    this._focus = null;
    if (this._host.focusedInCard()) return;
    const events = [
      ...this._host.renderRoot().querySelectorAll<HTMLElement>(`.content-container :is(${EVENT})`),
    ].filter((each) => tapTargetOn(each));
    const same = events.filter((each) => {
      const { event } = tapTargetOn(each)!;
      return event._source === from.event._source && event._entityId === from.event._entityId;
    });
    const day = JSON.stringify(from.event.start);
    const there = same.find((each) => JSON.stringify(tapTargetOn(each)!.event.start) === day);
    (there ?? same[0] ?? events[0])?.focus();
  }

  /** Lets go of what it measures with, as the card goes. */
  release(): void {
    this._judged = false;
    this._room.release();
  }
}
