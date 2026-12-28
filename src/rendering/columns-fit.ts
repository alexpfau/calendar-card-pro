/**
 * Whether Column List has room for its days in columns: the one answer the menu's row for them, the card's
 * form and the columns themselves go by, whether columns are drawn, left for one or were never asked for.
 *
 * It depends on what no drawing of the card changes, and is asked again as one of these moves:
 * - **the calendar's width with columns in it**, which a sidebar that opens by itself gives way to, by
 *   a line of its own (`COLUMNS_LINE`), held as every wide form's is (`WideForm`);
 * - **the height the columns would have**: the one the card is given, or its wide form's height and
 *   cap as written, or the most a card takes by itself, less what else stands on the card;
 * - **the configuration, full size, and this viewer's choice.**
 *
 * The room is read as `FormRoom` has it, so neither answer feeds the next.
 */

import { FormRoom } from './form-room';
import { asksForToolbar } from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { hasRoom, lengthIn, roomHeight } from '../utils/events-room';
import { COLUMNS_LINE } from '../utils/list-columns';
import { WideForm, isWideAt } from '../utils/wide-line';

/** A panel view's height, for a card that wrote none: the screen's under the dashboard's header. */
export const PANEL_HEIGHT = 'calc(100svh - var(--header-height, 56px))';

/** What the answer asks of the card. */
export interface ColumnsFitHost {
  /** Whether the list is to be Column List, which one without the room draws as List. */
  asksColumnList(): boolean;
  /** The author's configuration, the same object whatever a viewer picks. */
  authoredConfig(): Types.Config;
  /** The calendar's width once List draws columns, a sidebar that stays beside them already off it. */
  columnsPx(): number;
  /** The same with the to-do lists closed. */
  columnsAlonePx(): number;
  config(): Types.Config;
  /** The configuration as Column List would be drawn from it, whatever Agenda draws now. */
  columnListConfig(): Types.Config;
  holdsSectionsSlot(): boolean;
  /** Whether a dashboard's panel gives the card the screen. */
  inPanelView(): boolean;
  isExpanded(): boolean;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  shadowRoot(): ShadowRoot | null;
}

/** The card's height and cap while it draws columns. */
export function columnsSize(
  host: ColumnsFitHost,
  config: Types.Config = host.config(),
): ViewConfig.CardSize {
  return host.isExpanded()
    ? ViewConfig.resolveCardSize(config, 'list')
    : ViewConfig.resolveCompactCardSize(config);
}

/** One card's answer. */
export class ColumnsFit {
  /**
   * @param _host - The card
   * @param _moved - Hears that the height a card may take moved with the screen, or the events area
   *   with what stands above it: a font arriving late, a toolbar that wraps
   */
  constructor(
    private readonly _host: ColumnsFitHost,
    private readonly _moved: () => void,
  ) {}

  private readonly _form = new WideForm();
  private readonly _room = new FormRoom(
    () => this._host.shadowRoot(),
    () => this._moved(),
  );
  private _fits: boolean | undefined;
  private _low = false;
  private _lowAlone = false;
  /**
   * Whether the columns had the height when last judged, drawn or left without the width by open to-do
   * lists alone: a height that holds them goes on holding them as those open and close.
   */
  private _held = false;
  private _taken: { readonly roomPx: number; readonly fixed: boolean } | null = null;

  /** Whether they fit, as last judged; by the width alone before anything is laid out. */
  get fits(): boolean {
    return this._fits ?? isWideAt(this._host.columnsPx(), false, COLUMNS_LINE);
  }

  /** Whether nothing but the height keeps them out, as last judged: open to-do lists would close. */
  get low(): boolean {
    return (this._low || this._lowAlone) && !this.fits;
  }

  /** Whether they would fit with the to-do lists closed, where those leave them no width. */
  get fitsAlone(): boolean {
    if (this.fits) return true;
    // Too low beside the lists is too low without them.
    const low = this._low || this._lowAlone;
    return !low && this._form.wouldBeWide(this._host.columnsAlonePx(), COLUMNS_LINE);
  }

  /**
   * The room of the events area as last read, and whether the card's height is one it is given or
   * wrote; null on a card too narrow, where nothing was read.
   */
  get taken(): { readonly roomPx: number; readonly fixed: boolean } | null {
    return this._taken;
  }

  /**
   * Judges anew, after an update or once a size moved, and has the card drawn where the answer is
   * another than it was drawn with.
   *
   * @param beside - Whether the columns stand side by side now
   * @param elsewhere - Whether Agenda draws Day Cards or its Summary, whose own sizes say nothing of List's
   * @returns Whether anything is laid out to judge by
   */
  judge(beside: boolean, elsewhere = false): boolean {
    const root = this._host.renderRoot();
    const area = root.querySelector<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    const px = this._host.columnsPx();
    if (!area || !card || px <= 0) return false;
    let enough = true;
    this._taken = null;
    // Too narrow, whatever the height: nothing more to read.
    if (!isWideAt(px, false, COLUMNS_LINE)) {
      const alone = this._form.wouldBeWide(this._host.columnsAlonePx(), COLUMNS_LINE)
        ? this._available(card, area, elsewhere)
        : null;
      const low = alone !== null && !hasRoom(alone.roomPx, this._held);
      this._held = alone !== null && !low;
      if (low !== this._lowAlone) this._host.requestUpdate();
      this._lowAlone = low;
      if (!alone) this.release();
    } else {
      this._lowAlone = false;
      this._taken = this._available(card, area, elsewhere);
      if (!this._taken) return false;
      enough = this._room.holds(
        card,
        area,
        this._taken.roomPx,
        {
          held: this._held,
          drawn: beside,
          coming: this._fits === true && !beside && ViewConfig.isColumnList(this._host.config()),
        },
        // Without the picks: the lanes that come back as columns are given up are no other card.
        [this._host.authoredConfig(), px, this._host.isExpanded()],
        this._host.asksColumnList(),
      );
    }
    const was = this.fits;
    this._form.fit(px, COLUMNS_LINE, enough);
    // One taken away for the height alone, as on a phone turned on its side, comes back as soon as that
    // does: the width's band is for the width.
    if (!elsewhere && enough) this._form.seen(area.querySelector('.day-table'));
    this._fits = !this._form.narrow;
    if (this._taken) this._held = this._fits;
    const wasLow = this._low;
    this._low = !enough;
    if (this._fits !== was || this._low !== wasLow) this._host.requestUpdate();
    return true;
  }

  /** What the events area could take, whatever form the card has now. */
  private _available(card: HTMLElement, area: HTMLElement, elsewhere: boolean) {
    const drawnFrom = this._host.config();
    const config =
      ViewConfig.isColumnList(drawnFrom) && !elsewhere ? drawnFrom : this._host.columnListConfig();
    const size = columnsSize(this._host, config);
    const given = this._host.holdsSectionsSlot();
    const panel = this._host.inPanelView() && size.height === 'auto';
    let roomPx = this._room.read(
      card,
      area,
      given
        ? null
        : roomHeight(panel ? { ...size, height: PANEL_HEIGHT } : size, asksForToolbar(config)),
      elsewhere,
    );
    if (roomPx === null) return null;
    // The area's own height and most (`height`, `max_height`), which size its content. A height of
    // the card's sets the first aside.
    const fixed = given || panel || size.height !== 'auto';
    const list = ViewConfig.resolveEffectiveConfig(config, 'list');
    const { height: own = 'auto' } = list;
    // Read as List's area is drawn, or would be while the one on the card is another mode's. A
    // percentage is one of the card's height where that is given, and counts for nothing elsewhere.
    const ownPx = fixed ? null : lengthIn(own, area, null);
    const mostPx = lengthIn(
      list.max_height ?? 'none',
      area,
      fixed ? this._room.aroundPx(area, roomPx) : null,
    );
    // A cap from outside, a theme's or card-mod's, shows only on List's own area, and there only where
    // List has none of its own that Column List has not.
    const { max_height: listMost } = ViewConfig.resolveEffectiveConfig(drawnFrom, 'list');
    const isListsOwn = listMost !== list.max_height;
    const drawn = elsewhere || isListsOwn ? 'none' : getComputedStyle(area).maxHeight;
    const drawnPx = drawn.endsWith('px') ? computedPx(drawn) : null;
    for (const px of [ownPx, mostPx, drawnPx]) {
      if (px !== null) roomPx = Math.min(roomPx, Math.floor(px));
    }
    return { roomPx, fixed: fixed || ownPx !== null };
  }

  /** Goes by the width alone again, until it is judged anew. */
  forget(): void {
    this._fits = undefined;
    this._low = this._lowAlone = this._held = false;
    this.release();
  }

  /** Lets go of what it measures with, as the list or the card goes. */
  release(): void {
    this._room.release();
  }
}
