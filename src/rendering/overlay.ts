/**
 * The overlay: the card opened full size over the dashboard, by the `overlay` action.
 *
 * Opened through Home Assistant's dialog manager (`show-dialog` with this element's tag), which
 * hands it `hass`, gives it Back to close, and stacks it with whatever opens above it: a popover,
 * the Day Panel or the search panel opened inside it close before it does. Drawn as a native modal
 * `<dialog>` in the top layer, the whole screen below `SHEET_BELOW_PX` wide or below 500 px tall,
 * or wherever `overlay: { size: screen }` asks for it (`OverlayParams.screen`), and otherwise 92% of
 * it, no wider than `MAX_WIDTH` and no narrower than the sidebar's floor. It opens and closes as a popover does,
 * growing out of the press that opened it and fading in, and shrinking back toward it as it fades
 * out. The popover shell gives it the contract, the guard on the page behind, Escape, the press
 * on the backdrop and focus coming back; it places nothing.
 *
 * What it holds is a second card, built from the card's own configuration
 * (`config/overlay.ts`). It shares the page's events and live subscriptions with every card on
 * it, so a window the dashboard already loaded draws at once. The card that opened it hands over
 * the date in view and the calendars its legend hides, and takes nothing back: the overlay's card
 * stores no choice on the device (`OverlayFrame`). Its toolbar carries the Close button
 * (`Toolbar.CloseButton`), and `back` inside it closes the overlay.
 */

import { PropertyValues, TemplateResult, css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';

import { OVERLAY_TAG } from './dialog-names';
import * as Shell from './popover-shell';
import type { ReadingRow } from './reading-place';
import { layWindow } from './surface';
import { CLOSE_BUTTON_CLASS } from './toolbar';
import { DOCK_MIN_WIDTH, type OverlayTodos } from '../config/todo-config';
import type * as Types from '../config/types';
import { type HistoryDay, dayHistory } from '../interaction/day-history';
import type * as Model from '../interaction/popover-model';
import type { ChoosingCard } from '../utils/device-choices';

export { IN_OVERLAY_ATTRIBUTE, OVERLAY_TAG } from './dialog-names';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** Shows a message in Home Assistant's notification, with a button beside it where given. */
export type Tell = (message: string, action?: { text: string; action: () => void }) => void;

/**
 * What the overlay's card is told about the overlay it is in. Its presence is what makes a card
 * the overlay's: it fills the overlay, draws Close, closes it for `back`, and stores no choice.
 */
export interface OverlayFrame {
  /** Closes the overlay. */
  close(): void;
  /** Where full size keeps what is chosen in it on this device (`OverlayParams.choices`). */
  readonly choices?: OverlayParams['choices'];
  /** The calendars the card that opened it hides with its legend, which it starts with hidden. */
  readonly hidden: ReadonlyArray<string>;
  /** What the opener's Only shows, which it starts with (backlog item 823); absent for everyone. */
  readonly only?: string;
  /** The opener's to-do state, set only by a card with lists; without it the card has none. */
  readonly todos?: OverlayTodos;
  /** Has the card that opened it say something, once its own card has left the page. */
  readonly tell?: Tell;
}

/** The card the overlay holds, as the overlay reaches it. */
export interface OverlayCard extends HTMLElement {
  hass?: Types.Hass;
  overlayFrame?: OverlayFrame;
  setConfig(config: Partial<Types.Config>): void;
  /** Opens the card on a day, as a layout switch carries one; null for its own home. */
  openOn(day: Date | null, headingDay?: Date, opened?: boolean, read?: ReadingRow): void;
  /** Goes back from a day opened in the card, and says whether one was open. */
  leaveOpenedDay?(): boolean;
  /** Its opened day, to the browser's history (`day-history.ts`). */
  readonly dayInHistory?: HistoryDay;
  /** Fits the card to its width at once, rather than once its width has settled. */
  fitToWidth(widthPx: number): void;
  readonly updateComplete: Promise<boolean>;
}

/** What the card hands the overlay, through Home Assistant's `show-dialog`. */
export interface OverlayParams {
  /** The card that opens it (`utils/open-dialogs.ts`). */
  opener?: Element;
  /** The card's element name, which the overlay builds its card as. */
  cardTag: string;
  /** The language that card is drawn in, which its name is in. */
  language: string;
  /** The overlay card's configuration, as written (`overlayConfig`). */
  config: Record<string, unknown>;
  /** The date in view on the card, which the overlay's card opens on; null for its home. */
  day: Date | null;
  /** The heading pick, which Month can keep without changing the page it opens on. */
  headingDay?: Date;
  /** What somebody scrolled to on the card, which the overlay's card shows first. */
  read?: ReadingRow;
  /**
   * The card full size's own layout, modes and numbers are remembered with, and whether it opens in
   * them: not where a pressed day opened it, which it always does as it is set up.
   */
  choices?: { readonly card: ChoosingCard; readonly read: boolean };
  /** Whether that day was open on the card, so the overlay's card opens it as well. */
  opened?: boolean;
  /** The calendars the card's legend hides. */
  hidden: ReadonlyArray<string>;
  /** What the card's Only shows; absent for everyone. */
  only?: string;
  /** What a write begun in full size came to, said by the opener once it closed. */
  tell?: Tell;
  /** The opener's to-do state, from a card with lists alone (`OverlayFrame.todos`). */
  todos?: OverlayTodos;
  /**
   * The opener's own width in CSS pixels, where it drew a docked sidebar: the overlay then keeps at
   * least that width, so the layouts that need more than the sidebar's floor to dock it still do.
   */
  dockWidth?: number;
  /**
   * Whether it fills the whole screen edge to edge on any screen, as it does on a phone anyway:
   * `overlay: { size: screen }` (`config/overlay.ts` › `overlaySize`). Absent for the panel.
   */
  screen?: boolean;
  /** The overlay's accessible name: the card's title, or its first calendar's name. */
  label: string;
  /**
   * Where it grows out of and shrinks back to, in viewport pixels: the press that opened it, or
   * the middle of what a key pressed. Its middle where there is none.
   */
  from?: { readonly x: number; readonly y: number };
  /**
   * Whether a pointer opened it. Focus then starts on the overlay itself, which shows no ring;
   * a key starts it on Close, ringed, so the keyboard sees where it is.
   */
  pointer?: boolean;
  /**
   * Whether a finger or a pen opened it as it lifted, which a browser may follow with mouse events
   * and a click aimed where it lifted, on the overlay's card now: a finger always, a pen where the
   * browser treats it as one (`Shell.PopoverShell._ghostGuard`). Not for a click that opened it,
   * which leaves nothing to follow.
   */
  lifted?: boolean;
  /** Called once the overlay has closed, however it closed. Returns nothing. */
  closed?: () => undefined;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** The widest the overlay grows on a large screen, in CSS pixels. */
export const MAX_WIDTH = 1600;

/**
 * The overlay edge to edge, on a phone and wherever the card asks for it (`OverlayParams.screen`):
 * the dialog's size, and its frame's, whose padding takes the device's safe areas at the top and
 * the sides and hands the one at the foot to the card (`IN_OVERLAY_ATTRIBUTE`).
 */
const EDGE_TO_EDGE = {
  dialog: css`
    width: 100vw;
    height: 100vh;
    height: 100dvh;
  `,
  frame: css`
    padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
    --overlay-band: block;
    position: relative;
    isolation: isolate;
    --calendar-card-safe-area-bottom: env(safe-area-inset-bottom);
    border-radius: 0;
    box-shadow: none;
    --ha-card-border-radius: 0;
    --ha-card-border-width: 0;
  `,
};

//-----------------------------------------------------------------------------
// ELEMENT
//-----------------------------------------------------------------------------

/**
 * The overlay. Home Assistant's dialog manager creates it, hands it `hass`, calls `showDialog`
 * before attaching it, and calls `closeDialog` for Back.
 */
export class CardOverlay extends Shell.PopoverShell {
  @state() private _params?: OverlayParams;
  /** The card it holds while open. */
  @state() private _card?: OverlayCard;
  /** Whether it is still to play its way in, which it does once it is open (`_position`). */
  private _entering = false;

  protected readonly _logName = 'Overlay';

  protected override get _spokenLanguage(): string {
    return this._params?.language ?? '';
  }

  protected readonly _panelWidth = MAX_WIDTH;

  protected readonly _pagingKeysFirst = false;

  protected get _opener(): Element | undefined {
    return this._params?.opener;
  }

  protected get _anchor(): Model.PopoverAnchor | undefined {
    return undefined;
  }

  /** Lets go of the card, which leaves the page with it, its subscriptions released. */
  protected _clear(): void {
    this._params = undefined;
    this._card = undefined;
  }

  //---------------------------------------------------------------------------
  // HOME ASSISTANT'S DIALOG CONTRACT
  //---------------------------------------------------------------------------

  /**
   * Opens the overlay on a new card, built and configured before it is attached, so its first
   * load is the page it opens on. Called before the element is attached, so the modal opens once
   * it is (`updated`).
   *
   * @param params - What the card handed over
   */
  public showDialog(params: OverlayParams): void {
    // Opened again while still playing its way out: gone at once, so it opens afresh.
    if (this._closing) this._closeNow();
    const card = document.createElement(params.cardTag) as OverlayCard;
    card.overlayFrame = {
      close: () => this._close(),
      hidden: params.hidden,
      ...(params.choices && { choices: params.choices }),
      ...(params.only !== undefined && { only: params.only }),
      ...(params.todos && { todos: params.todos }),
      ...(params.tell && { tell: params.tell }),
    };
    card.hass = this.hass;
    card.setConfig(params.config as Partial<Types.Config>);
    card.openOn(params.day, params.headingDay, params.opened, params.read);
    this._params = params;
    this._card = card;
    this._onClosed = params.closed;
    this._ghostPossible = params.lifted === true;
    this._entering = true;
    this._wantOpen = true;
    this._at = location.pathname;
    window.addEventListener('location-changed', this._onPageChanged);
    this.requestUpdate();
  }

  /**
   * Closes the overlay for Home Assistant's Back, or as it navigates. A day opened in it is a level
   * of its own, which Back closes alone from Home Assistant 2027.1 on.
   *
   * @param state - The entry the browser arrived on, where that is one of the dialog's levels
   * @returns Whether it closes
   */
  protected override _answerBack(state?: unknown): boolean {
    const day = this._card?.dayInHistory;
    if (day && !this._closing && dayHistory.frameKeepsOpen(day, state)) return false;
    this._close();
    return true;
  }

  /** One of the card's own, such as its calendar filter's. */
  protected override get _openMenu(): HTMLDialogElement | null | undefined {
    return this._card?.shadowRoot?.querySelector<HTMLDialogElement>('dialog[open]');
  }

  /** Closes the overlay, once, playing its way out. */
  private _close(): void {
    if (this._closing || !this._params) return;
    const day = this._card?.dayInHistory;
    if (day) dayHistory.frameCloses(day);
    this._finish();
  }

  /** Closed for a card that returns to its start: a day opened in it takes its entry along. */
  protected override _dismiss(): boolean {
    this._close();
    return true;
  }

  public override disconnectedCallback(): void {
    window.removeEventListener('location-changed', this._onPageChanged);
    super.disconnectedCallback();
  }

  /** The address it was opened at. */
  private _at = '';

  /**
   * Closes it over a page navigated to from inside it. Home Assistant does so itself but over a day
   * opened in it, whose entry it reads as the dialog's own.
   */
  private readonly _onPageChanged = (): void => {
    if (location.pathname !== this._at) this._close();
  };

  //---------------------------------------------------------------------------
  // THE SHELL'S HOOKS
  //---------------------------------------------------------------------------

  /** The frame holding the card, drawn while it is open. */
  private get _frame(): HTMLElement | null {
    return this._dialog?.querySelector<HTMLElement>('.frame') ?? null;
  }

  /**
   * Sized by its stylesheet, never placed: called once it is open, before it is first drawn, to
   * fit its card and play its way in. The card is handed its width before its own first render,
   * which its stylesheet has fixed by now, so its first frame draws the days that fit
   * (`OverlayCard.fitToWidth`). Read before anything scales the frame, and in the frame's own
   * pixels all the same. It grows out of where it was opened from (`OverlayParams.from`), or its
   * middle, which is where it shrinks back to as it leaves (`_leave`). Nothing plays where the
   * system asks for less motion, or where the browser cannot animate.
   */
  protected _position(): void {
    if (!this._entering) return;
    this._entering = false;
    const frame = this._frame;
    if (!frame) return;
    layWindow(frame);
    const card = this._card;
    if (card?.isConnected) {
      const rect = card.getBoundingClientRect();
      const laid = card.offsetWidth;
      card.fitToWidth(laid > 0 && Math.abs(rect.width - laid) >= 1 ? laid : rect.width);
    }
    const from = this._params?.from;
    const box = frame.getBoundingClientRect();
    frame.style.transformOrigin = from ? `${from.x - box.left}px ${from.y - box.top}px` : 'center';
    if (typeof frame.animate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    frame.animate([{ transform: `scale(${Shell.GROW_FROM})` }, { transform: 'scale(1)' }], {
      duration: Shell.GROW_MS,
      easing: Shell.GROW_EASING,
    });
    frame.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: Shell.FADE_IN_MS,
      easing: Shell.FADE_IN_EASING,
    });
  }

  /**
   * Puts focus where it starts: on the overlay itself after a pointer's press, which a browser
   * would otherwise ring on Close as though a key had moved it there; on Close after a key, once
   * the card has drawn it, and on the frame where it has not, so focus is in the overlay either
   * way.
   */
  protected _focusStart(): void {
    const card = this._card;
    if (!card || !this._dialog?.open) return;
    if (this._params?.pointer) {
      this._frame?.focus({ preventScroll: true });
      return;
    }
    void card.updateComplete.then(() => {
      if (this._card !== card || !this._dialog?.open) return;
      const close = card.shadowRoot?.querySelector<HTMLElement>(`.${CLOSE_BUTTON_CLASS}`);
      (close ?? this._frame)?.focus({ preventScroll: true });
    });
  }

  /**
   * Shrinks back toward where it grew out of and fades out, as a popover leaves, and its backdrop
   * fades with it where the browser animates one. Closed while still opening, it leaves from
   * where it had got to: played after the way in, the way out overrides it until it ends. Nothing
   * where the system asks for less motion.
   *
   * @returns The animations, or none
   */
  protected _leave(): Animation[] {
    const dialog = this._dialog;
    const frame = this._frame;
    if (!dialog?.open || !frame || typeof frame.animate !== 'function') return [];
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return [];

    const now = getComputedStyle(frame);
    const scale = now.transform && now.transform !== 'none' ? now.transform : 'scale(1)';
    const opacity = now.opacity || '1';
    const timing = (easing: string): KeyframeAnimationOptions => ({
      duration: Shell.LEAVE_MS,
      easing,
      fill: 'forwards',
    });
    const animations = [
      frame.animate(
        [{ transform: scale }, { transform: `scale(${Shell.LEAVE_SCALE})` }],
        timing(Shell.LEAVE_SHRINK),
      ),
      frame.animate([{ opacity }, { opacity: 0 }], timing('ease')),
    ];
    try {
      animations.push(
        dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
          ...timing('ease'),
          pseudoElement: '::backdrop',
        }),
      );
    } catch {
      // A browser that cannot animate a backdrop drops it as the overlay closes.
    }
    return animations;
  }

  //---------------------------------------------------------------------------
  // HASS
  //---------------------------------------------------------------------------

  /**
   * Hands every `hass` to the card, which decides for itself whether to draw again
   * (`hass-relevance.ts`); the overlay draws nothing for it.
   *
   * @param changed - What changed
   * @returns Whether the overlay draws
   */
  protected shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has('hass') && this._card) {
      this._card.hass = this.hass;
      // Another theme's colors are on the page by the next frame.
      const was = changed.get('hass') as Types.Hass | undefined;
      if (was && was.themes !== this.hass?.themes) {
        requestAnimationFrame(() => this._frame && layWindow(this._frame));
      }
    }
    return !(changed.size === 1 && changed.has('hass'));
  }

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  protected render(): TemplateResult {
    const params = this._params;
    if (!params) return html`<dialog></dialog>`;

    return html`
      <dialog
        class="overlay"
        data-docks=${params.todos ? '' : nothing}
        data-screen=${params.screen ? '' : nothing}
        style=${
          params.dockWidth && params.dockWidth > 0
            ? `--overlay-dock-width: ${Math.ceil(params.dockWidth)}px`
            : nothing
        }
        aria-label=${params.label || nothing}
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @mousedown=${this._ghostGuard}
        @mouseup=${this._ghostGuard}
        @keydown=${this._onKeyDown}
      >
        <div class="frame" tabindex="-1" ?inert=${this._closing}>${this._card ?? nothing}</div>
      </dialog>
    `;
  }

  //---------------------------------------------------------------------------
  // INPUT
  //---------------------------------------------------------------------------

  /**
   * Escape closes it, once nothing inside it took the key: a day opened in the card first, whose
   * key the card does not hear with focus on the frame around it.
   */
  private readonly _onCancel = (ev: Event): void => {
    ev.preventDefault();
    if (!this._card?.leaveOpenedDay?.()) this._close();
  };

  /** Where a press begins: on the backdrop, it may close the overlay (`_onClick`). */
  private readonly _onPointerDown = (ev: PointerEvent): void => {
    this._backdropDown = ev.target === this._dialog;
  };

  /**
   * A click: the derived one of the press that opened it, swallowed (`_ghostGuard`), or one that
   * starts and ends on the backdrop, which closes it. In the capture phase, so the guard runs
   * before the card's own click.
   */
  private readonly _onClick = {
    handleEvent: (ev: MouseEvent): void => {
      this._ghostGuard.handleEvent(ev);
      if (ev.defaultPrevented) return;
      if (this._isBackdropPress(ev)) this._close();
    },
    capture: true,
  };

  /**
   * Keeps the letters typed in the card from Home Assistant's shortcuts (`_keepKeys`), after the
   * card has had them. Space goes on, to the guard on the page behind, which hears it last.
   */
  private readonly _onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== ' ') this._keepKeys(ev);
  };

  /*
   * The whole screen on a phone, upright or turned, where 92% of it would leave a frame of nothing
   * worth seeing, and on any screen where the card asks for it (data-screen, EDGE_TO_EDGE); the
   * card's corners and border go there, and its padding takes the device's safe
   * areas at the top and the sides. The one at the foot, the home indicator's, goes to the card as
   * a property, which keeps clear of it itself (IN_OVERLAY_ATTRIBUTE): the larger of its own foot
   * room and the indicator's, and a narrow month's list scrolls under it. Otherwise 92% of the
   * screen, centered, as wide as MAX_WIDTH at most, and never narrower than the sidebar's floor
   * (DOCK_MIN_WIDTH) where the screen is as wide as that, so a card that showed the sidebar does
   * not lose it to the overlay's margins.
   */
  static styles = css`
    /* No tap highlight, as on the card and the shell's panels: the backdrop's press closes the
       overlay, and the card inside answers its own. */
    :host {
      -webkit-tap-highlight-color: transparent;
    }
    dialog {
      box-sizing: border-box;
      width: min(92vw, ${MAX_WIDTH}px);
      height: 92vh;
      height: 92dvh;
      max-width: none;
      max-height: none;
      margin: auto;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      overflow: visible;
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.32);
    }
    .frame {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      overflow: hidden;
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--ha-card-background, var(--card-background-color, #fff));
      box-shadow: 0 18px 50px rgba(0, 0, 0, 0.35);
      outline: none;
    }
    /* The band beside the card where the window keeps clear of a notch. On a see-through theme the
       card paints its background once more over the window's solid color (layWindow), so the band
       does too, cut to itself. */
    .frame::after {
      content: '';
      display: var(--overlay-band, none);
      position: absolute;
      z-index: -1;
      inset: 0;
      pointer-events: none;
      background: var(--ha-card-background, var(--card-background-color, #fff));
      clip-path: polygon(
        evenodd,
        0 0,
        100% 0,
        100% 100%,
        0 100%,
        0 0,
        env(safe-area-inset-left) env(safe-area-inset-top),
        calc(100% - env(safe-area-inset-right)) env(safe-area-inset-top),
        calc(100% - env(safe-area-inset-right)) 100%,
        env(safe-area-inset-left) 100%,
        env(safe-area-inset-left) env(safe-area-inset-top)
      );
    }
    /* An opener with lists keeps its sidebar: never narrower than the width it docks on, where the
       screen is as wide as that, which 92% of it is not in a band just above. One that drew the
       sidebar docked is never narrower than itself either, capped at the screen, since a layout
       may need more than the floor to dock it. A card without lists draws as it always did. */
    @media (min-width: 600px) and (min-height: 500px) {
      dialog[data-docks] {
        width: min(
          max(92vw, ${DOCK_MIN_WIDTH}px, var(--overlay-dock-width, 0px)),
          100vw,
          max(${MAX_WIDTH}px, var(--overlay-dock-width, 0px))
        );
      }
    }
    @media (max-width: 599.98px), (max-height: 499.98px) {
      dialog {
        ${EDGE_TO_EDGE.dialog}
      }
      .frame {
        ${EDGE_TO_EDGE.frame}
      }
    }
    /* After the rule for an opener with lists, which it overrides: the whole screen is wider than
       any width that rule asks for. */
    dialog[data-screen] {
      ${EDGE_TO_EDGE.dialog}
    }
    dialog[data-screen] .frame {
      ${EDGE_TO_EDGE.frame}
    }
    /* The frame grows in from script (_position), from the press that opened it; the backdrop
       fades in with it here. */
    dialog[open]::backdrop {
      animation: backdrop-in ${Shell.FADE_IN_MS}ms ease;
    }
    @keyframes backdrop-in {
      from {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      dialog[open]::backdrop {
        animation: none;
      }
    }
  `;
}

if (!customElements.get(OVERLAY_TAG)) {
  customElements.define(OVERLAY_TAG, CardOverlay);
}
