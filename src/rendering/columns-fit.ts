/**
 * Whether List has room for its days in columns: the one answer the menu's switch, the card's form
 * and the columns themselves go by, whether columns are drawn, switched off or were never asked for.
 *
 * It depends on what no drawing of the card changes, and is asked again as one of these moves:
 * - **the calendar's width**, by the line every wide form keeps (`WideForm`);
 * - **the height the columns would have**: the one the card is given, or its wide form's height and
 *   cap as written, or the most a card takes by itself, less what else stands on the card;
 * - **the configuration, full size, and this viewer's choice.**
 *
 * What stands on the card is read from the card, and one part of it follows from the answer: the
 * switch can be all that a row of the toolbar is there for. So the room is always judged with that
 * row, drawn or not. Where CSS from outside makes the room follow the form after all, a form given
 * up waits as `GivenUp` has it.
 */

import { asksForToolbar } from '../config/config';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { EventsRoom, GivenUp, hasRoom, roomHeight, withoutPadding } from '../utils/events-room';
import { WideForm, isWideAt } from '../utils/wide-line';

/** A panel view's height, for a card that wrote none: the screen's under the dashboard's header. */
export const PANEL_HEIGHT = 'calc(100svh - var(--header-height, 56px))';

/** What the answer asks of the card. */
export interface ColumnsFitHost {
  /** The calendar's width, a docked sidebar already off it. */
  calendarPx(): number;
  config(): Types.Config;
  holdsSectionsSlot(): boolean;
  /** Whether a dashboard's panel gives the card the screen. */
  inPanelView(): boolean;
  isExpanded(): boolean;
  /** What this device switched the columns to, or undefined where it follows the card. */
  listColumnsChoice(): boolean | undefined;
  renderRoot(): HTMLElement | DocumentFragment;
  requestUpdate(): void;
  shadowRoot(): ShadowRoot | null;
}

/** The card's height and cap while it draws columns. */
export function columnsSize(host: ColumnsFitHost): ViewConfig.CardSize {
  const config = host.config();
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
  private readonly _givenUp = new GivenUp();
  private readonly _room = new EventsRoom(
    () => this._host.shadowRoot(),
    () => this._moved(),
  );
  private _fits: boolean | undefined;
  /** What the row of the menu's button takes, as learned where the button came or went alone. */
  private _buttonPx = 0;
  private _read: { button: boolean; aroundPx: number; given: ReadonlyArray<unknown> } | null = null;
  /** The events area while it is watched, which what stands above it leaves lower or higher. */
  private _area: Element | null = null;
  private _watch: ResizeObserver | null = null;
  private _taken: { readonly roomPx: number; readonly fixed: boolean } | null = null;

  /** Whether they fit, as last judged; by the width alone before anything is laid out. */
  get fits(): boolean {
    return this._fits ?? isWideAt(this._host.calendarPx(), false);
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
   * @returns Whether anything is laid out to judge by
   */
  judge(beside: boolean): boolean {
    const root = this._host.renderRoot();
    const area = root.querySelector<HTMLElement>('.content-container');
    const card = area?.closest<HTMLElement>('ha-card');
    const px = this._host.calendarPx();
    if (!area || !card || px <= 0) return false;
    let enough = true;
    this._taken = null;
    // Too narrow, whatever the height: nothing more to read.
    if (!isWideAt(px, false)) this.release();
    else {
      this._taken = this._available(card, area);
      if (!this._taken) return false;
      this._observe(area);
      const given = [this._host.config(), px, this._host.isExpanded()];
      const roomPx = this._withButton(card, area, given);
      enough = this._givenUp.settle(
        hasRoom(roomPx, this._fits === true),
        beside,
        roomPx,
        [...given, this._host.listColumnsChoice()],
        '',
      );
    }
    const was = this.fits;
    this._form.fit(px, undefined, enough);
    this._form.seen(area.querySelector('.day-table'));
    this._fits = !this._form.narrow;
    if (this._fits !== was) this._host.requestUpdate();
    return true;
  }

  /** The room with the row of the menu's button on the card, whether or not it is drawn now. */
  private _withButton(card: HTMLElement, area: HTMLElement, given: ReadonlyArray<unknown>): number {
    const { roomPx } = this._taken!;
    const button = card.querySelector('.mode-button') !== null;
    const aroundPx = card.offsetHeight - withoutPadding(area, area.offsetHeight);
    const last = this._read;
    if (last && last.button !== button && last.given.every((each, at) => each === given[at])) {
      this._buttonPx = Math.max(0, (aroundPx - last.aroundPx) * (button ? 1 : -1));
    }
    this._read = { button, aroundPx, given };
    return button ? roomPx : roomPx - this._buttonPx;
  }

  /** What the events area could take, whatever form the card has now. */
  private _available(card: HTMLElement, area: HTMLElement) {
    const size = columnsSize(this._host);
    const given = this._host.holdsSectionsSlot();
    const panel = this._host.inPanelView() && size.height === 'auto';
    const config = this._host.config();
    let roomPx = this._room.read(
      card,
      area,
      given
        ? null
        : roomHeight(panel ? { ...size, height: PANEL_HEIGHT } : size, asksForToolbar(config)),
    );
    if (roomPx === null) return null;
    // The area's own height and most (`height`, `max_height`), which size its content. A height of
    // the card's sets the first aside.
    const fixed = given || panel || size.height !== 'auto';
    const { height: own = 'auto' } = ViewConfig.resolveEffectiveConfig(config, 'list');
    const drawn = getComputedStyle(area);
    const keeps = !fixed && own !== 'auto';
    if (keeps) roomPx = Math.min(roomPx, computedPx(drawn.height));
    if (drawn.maxHeight.endsWith('px')) roomPx = Math.min(roomPx, computedPx(drawn.maxHeight));
    return { roomPx, fixed: fixed || keeps };
  }

  /** The area alone and none of its rows, which only columns drawn have to know of. */
  private _observe(area: Element): void {
    if (this._area === area || typeof ResizeObserver === 'undefined') return;
    this._watch ??= new ResizeObserver(() => this._moved());
    if (this._area) this._watch.unobserve(this._area);
    this._area = area;
    this._watch.observe(area);
  }

  /** Lets go of what it measures with, as the list or the card goes. */
  release(): void {
    this._room.release();
    this._watch?.disconnect();
    this._watch = this._area = null;
    this._read = null;
  }
}
