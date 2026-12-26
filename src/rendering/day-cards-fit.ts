/**
 * Whether Day Cards have the height for their days: the one answer the view drawn, the mode menu, the
 * switcher and the count go by, through the mark it leaves on the configuration a layout is fitted
 * against (`_shown.low`, read by `ViewConfig.resolveColumnFit`).
 *
 * Only a height a host sets can be too low: a Sections slot, full size, or a panel view for a card
 * with a height of its own. A card that grows with its days, or whose author gave it a height
 * elsewhere, keeps Day Cards at any. Below the line they say less than List does, which stands in
 * for them. A width with room for three days has a lower one, since three side by side say more: by
 * its room and not by how many are asked for, so no press of − can take the mode away.
 *
 * It is judged by the room as `FormRoom` reads it, the same whichever of the two is drawn, without a
 * cap either puts on its events area (`max_height`), and never
 * by the width, which only picks the line: when the days are too narrow is `resolveColumnFit`'s to say, and what docks beside
 * them goes by that alone.
 */

import { FormRoom } from './form-room';
import { asksForToolbar } from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { DAY_CARDS_ROOM_LINE, DAY_CARDS_WIDE_ROOM_LINE, roomHeight } from '../utils/events-room';

/** What the answer asks of the card. */
export interface DayCardsFitHost {
  config(): Types.Config;
  /** The width the layout is fitted to. */
  measuredWidthPx(): number | null;
  /** Whether the width has room for three days side by side, however many are asked for. */
  roomForThreeDays(held: boolean): boolean;
  /** Whether Day Cards can be drawn or offered here, on screen or in the menu. */
  dayCardsReachable(): boolean;
  effectiveView(): Types.EffectiveView;
  holdsSectionsSlot(): boolean;
  inPanelView(): boolean;
  /** Whether the card is the editor's preview, which draws the layout edited at any height. */
  inPreview(): boolean;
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
  private _wide = false;
  /** Whether anything was judged yet: the first time takes the line to enter. */
  private _judged = false;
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
    const view = host.effectiveView();
    const config = host.config();
    const size = ViewConfig.resolveCardSize(config, 'column');
    const given = host.holdsSectionsSlot();
    const set = given || (host.inPanelView() && size.height !== 'auto');
    if (!set || host.inPreview() || !host.dayCardsReachable()) {
      this._settle(false);
      this.release();
      return;
    }
    // Grid and Month have chrome of their own: the answer waits for one of Agenda's modes, and is
    // given before the browser paints it.
    if (view !== 'column' && view !== 'list') return;
    // Nor before the card is measured, as how many days stand side by side picks the line.
    if (host.measuredWidthPx() === null) return;
    this._wide = host.roomForThreeDays(this._wide);
    const area = host.renderRoot().querySelector<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    if (!area || !card) return;
    const roomPx = this._room.read(
      card,
      area,
      given ? null : roomHeight(size, asksForToolbar(config)),
      true,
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
        this._wide ? DAY_CARDS_WIDE_ROOM_LINE : DAY_CARDS_ROOM_LINE,
      ),
    );
  }

  private _settle(low: boolean): void {
    if (low === this._low) return;
    this._low = low;
    this._changed();
  }

  /** Lets go of what it measures with, as the card goes. */
  release(): void {
    this._judged = false;
    this._room.release();
  }
}
