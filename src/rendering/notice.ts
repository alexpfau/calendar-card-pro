/**
 * The card's messages (backlog item 993): where an event went once it was dragged, with Undo beside
 * it, why something wasn't saved, or what opening the lists changed. A small panel in the popovers'
 * look, at the foot of the card it speaks for.
 *
 * It is drawn in the card's own shadow root, in the browser's top layer (`popover`), and is no
 * dialog. So it is out of nothing's reach where the card is opened full size: a modal dialog leaves
 * everything outside it inert, Home Assistant's own notification included, whose Undo was seen there
 * and couldn't be pressed. And it has no part in the browser's history, so a Back never meets it.
 *
 * One stands at a time on the page, whichever card it is from. The card hands a message over and
 * takes it back where nothing can be drawn, or once it has left the page itself, for Home Assistant's
 * notification to say (`CalendarCardPro._notify`), so none is ever lost.
 */

import { mdiAlertCircleOutline } from '@mdi/js';
import { LitElement, css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';

import { IN_OVERLAY_ATTRIBUTE, NOTICE_TAG } from './dialog-names';
import { inLayout, readViewport } from './pinch-zoom';
import { shellStyles } from './popover-shell';
import { languageDirection } from '../translations/language-codes';
import { computedPx } from '../utils/content-box';
import { deepActiveElement } from '../utils/focus';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** What the card says. */
export interface Notice {
  readonly text: string;
  /** Whether something didn't work, which a mark says beside the words. */
  readonly failed?: boolean;
  /** A button beside the words. */
  readonly action?: { readonly text: string; readonly run: () => void };
  /** The event it is about, named above the words. */
  readonly event?: { readonly title: string; readonly color: string };
  /** What it is about, for a later message on the same thing to replace it for good. */
  readonly about?: string;
  /** Where the event it is about is drawn, which it never covers; undefined while out of sight. */
  readonly box?: () => Box | undefined;
}

/** The card that says it. */
export interface NoticeHost {
  readonly card: HTMLElement;
  readonly dark: boolean;
  readonly language: string;
  /** Says it again for what is left of its time, by whatever still can. */
  readonly tell: (notice: Notice, left: number) => void;
  /** Gives focus a place in the card, where the button that held it is gone. */
  readonly takeFocus: () => void;
}

/** A box in the layout viewport. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** How long a message that waited, or was held, stands at least once it runs on, in milliseconds. */
const AT_LEAST = 2000;

/** How long an Undo stands at least once the line that took its place has gone. */
const BACK_FOR = 4000;

/** The widest it grows, and the least it is wide beside a pointer, in CSS pixels. */
const MAX_WIDTH = 440;
const MIN_WIDTH = 260;

/** The part of a card in sight it needs, to stand in it. Smaller, it goes to the screen's foot. */
const CARD_MIN = { width: 260, height: 200 };

/** Its distance from the edge of a card, of a narrow one, and of the screen. */
const PAD = 12;
const PAD_NARROW = 8;

/** Below these widths it is as wide as what it stands in: a card, and the screen. */
const NARROW_CARD = 480;
const NARROW_SCREEN = 600;

/** How far it keeps from the event it is about. */
const CLEAR = 10;

/** How often what may cover it, and where that event is, are read while nothing else moves. */
const LOOK_EVERY = 100;

const LEAVE_MS = 180;

//-----------------------------------------------------------------------------
// WHERE IT STANDS
//-----------------------------------------------------------------------------

/** What it is placed by, each in the layout viewport. */
export interface Ground {
  /** The part of the screen in sight, its device's home indicator and Home Assistant's header left out. */
  readonly screen: Box;
  readonly card: Box;
  /** The event it is about, as far as it is in sight. */
  readonly event?: Box;
}

const widthOf = (box: Box): number => box.right - box.left;
const heightOf = (box: Box): number => box.bottom - box.top;

const covers = (spot: { left: number; top: number }, size: Size, event: Box | undefined): boolean =>
  event !== undefined &&
  spot.left < event.right + CLEAR / 2 &&
  spot.left + size.width > event.left - CLEAR / 2 &&
  spot.top < event.bottom + CLEAR / 2 &&
  spot.top + size.height > event.top - CLEAR / 2;

const cut = (box: Box, by: Box): Box => ({
  left: Math.max(box.left, by.left),
  top: Math.max(box.top, by.top),
  right: Math.min(box.right, by.right),
  bottom: Math.min(box.bottom, by.bottom),
});

/**
 * Finds a message its place: at the foot of what is in sight of its card, in the middle, or beside
 * the event it is about where it would cover that. Where neither side of the event has room for it,
 * and where too little of the card is in sight, at the foot of the screen, in line with the card, or
 * right above the event where that is there too.
 *
 * @param ground - What it is placed by
 * @param measure - Its size in a room of a width, which it fills where the room is narrow
 * @returns Its left and top in the layout viewport
 */
export function placeNotice(
  { screen, card, event }: Ground,
  measure: (room: number, narrow: boolean) => Size,
): { left: number; top: number } {
  const seen = cut(card, screen);
  const middle = (seen.left + seen.right) / 2;
  const width = widthOf(seen);
  if (width >= CARD_MIN.width && heightOf(seen) >= CARD_MIN.height) {
    const narrow = width < NARROW_CARD;
    const pad = narrow ? PAD_NARROW : PAD;
    const size = measure(width - 2 * pad, narrow);
    const top = seen.bottom - pad - size.height;
    const at = { left: middle - size.width / 2, top };
    if (!covers(at, size, event)) return at;
    const sides = [event!.left - CLEAR - size.width, event!.right + CLEAR]
      .filter((left) => left >= seen.left + pad && left + size.width <= seen.right - pad)
      .sort((a, b) => Math.abs(a - at.left) - Math.abs(b - at.left));
    if (sides.length > 0) return { left: sides[0], top };
  }
  const size = measure(widthOf(screen) - 2 * PAD, widthOf(screen) < NARROW_SCREEN);
  const around = width > 0 ? middle : (screen.left + screen.right) / 2;
  const left = Math.max(
    screen.left + PAD,
    Math.min(screen.right - PAD - size.width, around - size.width / 2),
  );
  const at = { left, top: screen.bottom - PAD - size.height };
  if (!covers(at, size, event)) return at;
  return { left, top: Math.max(screen.top + PAD_NARROW, event!.top - CLEAR - size.height) };
}

//-----------------------------------------------------------------------------
// ONE AT A TIME
//-----------------------------------------------------------------------------

/** The message that stands. */
let standing: CardNotice | undefined;

/** An Undo a mere line took the place of, for once that line has gone. */
let kept: { readonly host: NoticeHost; readonly notice: Notice; readonly left: number } | undefined;

/**
 * Says something in the card.
 *
 * What stands makes way. An Undo comes back once a line without a button has gone, unless the line is
 * about the same event, whose Undo is void by then (`event-moves.ts`).
 *
 * @param host - The card
 * @param notice - What it says
 * @param stands - For how long, in milliseconds
 * @param again - Whether it was said before, and only goes on
 * @returns False where the browser can't lift it over the page, as Safari before 17
 */
export function showNotice(
  host: NoticeHost,
  notice: Notice,
  stands: number,
  again = false,
): boolean {
  const root = host.card.shadowRoot;
  if (!root || typeof HTMLElement.prototype.showPopover !== 'function') return false;
  const before = standing?.leave();
  if (notice.action || (kept && kept.notice.about === notice.about)) kept = undefined;
  if (before?.notice.action && !notice.action && before.notice.about !== notice.about) {
    kept = before;
  }
  // Left in the card for its next message: a screen reader hears a region that was there before its
  // words were, and what watches the card's elements sees one added once.
  const element =
    root.querySelector<CardNotice>(NOTICE_TAG) ??
    root.appendChild(document.createElement(NOTICE_TAG) as CardNotice);
  standing = element;
  element.stand(host, notice, stands, again);
  return true;
}

/** Lets an Undo that made way go on, once nothing stands. */
function goOn(): void {
  standing = undefined;
  const next = kept;
  kept = undefined;
  next?.host.tell(next.notice, Math.max(BACK_FOR, next.left));
}

//-----------------------------------------------------------------------------
// THE ELEMENT
//-----------------------------------------------------------------------------

/** What keeps a message from running out. */
type Hold = 'pointer' | 'focus' | 'covered';

/** A card's message. One element for a card, empty while it has nothing to say. */
export class CardNotice extends LitElement {
  @state() private _notice?: Notice;
  /** What a screen reader is told, once for a message. */
  @state() private _said = '';
  private _host?: NoticeHost;
  private _left = 0;
  /** When its time last ran on; undefined while it is held. */
  private _since: number | undefined;
  private _timer: ReturnType<typeof setTimeout> | undefined;
  private _sayTimer: ReturnType<typeof setTimeout> | undefined;
  private _frame = 0;
  private readonly _holds = new Set<Hold>();
  private _lastLook = -Infinity;
  private _ground = '';
  /** Where focus was before Tab took it to the button; undefined until it did. */
  private _focusFrom: HTMLElement | null | undefined;

  /**
   * Draws a message and lets its time run.
   *
   * @param host - The card
   * @param notice - What it says
   * @param stands - For how long
   * @param again - Whether it was said before
   */
  stand(host: NoticeHost, notice: Notice, stands: number, again: boolean): void {
    this.removeAttribute('leaving');
    this.removeAttribute('aside');
    this._host = host;
    this._notice = notice;
    this._left = stands;
    this._since = undefined;
    this._holds.clear();
    this._focusFrom = undefined;
    this._ground = '';
    clearTimeout(this._sayTimer);
    this._said = '';
    // Said once the region has been seen empty, so the same words are heard again too.
    if (!again) this._sayTimer = setTimeout(() => (this._said = this._words(notice)), 50);
    window.addEventListener('keydown', this._onKey, true);
    this.performUpdate();
    const panel = this._panel;
    if (!panel) return;
    if (!panel.matches(':popover-open')) panel.showPopover();
    this._look();
    if (panel.matches(':hover')) this._holds.add('pointer');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.animate?.([{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none' }], {
        duration: 220,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
      });
    }
    this._run();
    cancelAnimationFrame(this._frame);
    this._frame = requestAnimationFrame(this._follow);
  }

  /**
   * Takes the message away, for another or once its time is over.
   *
   * @returns What it said, with what was left of its time
   */
  leave(): { host: NoticeHost; notice: Notice; left: number } | undefined {
    const { _host: host, _notice: notice } = this;
    if (!host || !notice) return undefined;
    const left = this._timeLeft();
    const focused = deepActiveElement();
    const held = focused?.getRootNode() === this.shadowRoot;
    this._host = undefined;
    clearTimeout(this._timer);
    clearTimeout(this._sayTimer);
    cancelAnimationFrame(this._frame);
    window.removeEventListener('keydown', this._onKey, true);
    this._said = '';
    // A press with a pointer leaves focus as it is anywhere else.
    if (held && (this._focusFrom !== undefined || focused?.matches(':focus-visible'))) {
      const from = this._focusFrom;
      if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
      else host.takeFocus();
    }
    const gone = () => {
      if (this._host) return;
      this.removeAttribute('leaving');
      this._notice = undefined;
      const panel = this._panel;
      if (panel?.matches(':popover-open')) panel.hidePopover();
    };
    if (!this.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) gone();
    else {
      this.setAttribute('leaving', '');
      // By a timer, which a page nobody looks at runs as well.
      setTimeout(gone, LEAVE_MS);
    }
    return { host, notice, left };
  }

  /** Its card left the page, or was moved in it, which a dashboard does in one go. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (!this._host) return;
    setTimeout(() => {
      if (this.isConnected) {
        const panel = this._panel;
        if (this._host && panel && !panel.matches(':popover-open')) panel.showPopover();
        return;
      }
      const last = this.leave();
      if (!last) return;
      standing = undefined;
      last.host.tell(last.notice, last.left);
      // Another card may say it now; else Home Assistant does, beside an Undo that waits.
      if (!standing) goOn();
    });
  }

  private get _panel(): HTMLElement | null {
    return this.shadowRoot?.querySelector<HTMLElement>('.panel') ?? null;
  }

  private _words({ event, text, action }: Notice): string {
    return [event?.title, text, action?.text]
      .filter((part) => part)
      .map((part) => part!.replace(/[.。।]$/, ''))
      .join('. ');
  }

  //---------------------------------------------------------------------------
  // ITS TIME
  //---------------------------------------------------------------------------

  private _timeLeft(): number {
    return this._since === undefined ? this._left : this._left - (performance.now() - this._since);
  }

  /** Lets its time run, or holds it, as what holds it says. */
  private _run(): void {
    if (!this._host) return;
    const runs = this._since !== undefined;
    if (this._holds.size > 0) {
      if (runs) {
        this._left = Math.max(AT_LEAST, this._timeLeft());
        this._since = undefined;
        clearTimeout(this._timer);
      }
      return;
    }
    if (runs) return;
    this._since = performance.now();
    clearTimeout(this._timer);
    this._timer = setTimeout(this._end, this._left);
  }

  private _hold(by: Hold, on: boolean): void {
    if (on) this._holds.add(by);
    else this._holds.delete(by);
    this._run();
  }

  private readonly _end = (): void => {
    this.leave();
    goOn();
  };

  //---------------------------------------------------------------------------
  // KEYS AND THE POINTER
  //---------------------------------------------------------------------------

  /**
   * The first Tab goes to the button, from the card or from nowhere, as after a drag: at the card's
   * end, it would be out of reach in the time it stands. Shift+Tab, or Tab, goes on from where the
   * focus came from. Escape puts the message away, and nothing else, full size least of all.
   */
  private readonly _onKey = (ev: KeyboardEvent): void => {
    const button = this.shadowRoot?.querySelector<HTMLButtonElement>('button');
    if (!button || ev.defaultPrevented) return;
    const active = deepActiveElement() as HTMLElement | null;
    const inside = active === button;
    if (ev.key === 'Escape' && inside) {
      ev.preventDefault();
      ev.stopPropagation();
      this._end();
      return;
    }
    if (ev.key !== 'Tab' || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const from = this._focusFrom;
    if (inside) {
      if (!from?.isConnected || from === document.body) return;
      from.focus({ preventScroll: true });
      if (ev.shiftKey) ev.preventDefault();
      return;
    }
    if (from !== undefined || ev.shiftKey || this._holds.has('covered')) return;
    if (active && !this._isAround(active)) return;
    this._focusFrom = active;
    ev.preventDefault();
    button.focus({ preventScroll: true });
  };

  /** Whether focus is in the card, or on something the card is in, the page itself included. */
  private _isAround(active: Element): boolean {
    const card = this._host?.card;
    const above = (from: Node | undefined, to: Node): boolean => {
      for (let at: Node | null | undefined = from; at;) {
        if (at === to) return true;
        at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null);
      }
      return false;
    };
    return card !== undefined && (above(card, active) || above(active, card));
  }

  private readonly _press = (): void => {
    // Pressed twice, or as it goes.
    if (!this._host) return;
    const run = this._notice?.action?.run;
    this._end();
    run?.();
  };

  /** Nothing that happens on the message is the card's or the dashboard's. */
  private readonly _keep = (ev: Event): void => ev.stopPropagation();

  //---------------------------------------------------------------------------
  // ITS PLACE
  //---------------------------------------------------------------------------

  private readonly _follow = (now: number): void => {
    if (!this._host) return;
    this._frame = requestAnimationFrame(this._follow);
    if (now - this._lastLook < LOOK_EVERY && this._ground === this._groundNow().key) return;
    this._lastLook = now;
    this._look();
  };

  /** Puts it in its place, and out of the way of what opened over it. */
  private _look(): void {
    if (!this.isConnected) return;
    this._place();
    const covered = this._isCovered();
    if (covered === this._holds.has('covered')) return;
    this.toggleAttribute('aside', covered);
    this._hold('covered', covered);
  }

  /**
   * Whether something is over it, a menu or a dialog, or keeps it from being pressed, as a modal
   * dialog does all that is outside it. Asked of the browser, which knows every one of them, Home
   * Assistant's and other cards' included. It stays where it is meanwhile, unseen, to ask again.
   */
  private _isCovered(): boolean {
    const box = this._panel?.getBoundingClientRect();
    if (!box || typeof document.elementFromPoint !== 'function') return false;
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    let hit = document.elementFromPoint(x, y);
    if (!hit) return false;
    while (hit !== this && hit.shadowRoot) {
      const inner: Element | null = hit.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === hit) break;
      hit = inner;
    }
    return hit !== this;
  }

  /** What the page is like, read cheaply enough for every frame. */
  private _groundNow(): { key: string; screen: Box; card: Box } {
    const { width, height, sight, origin } = readViewport();
    const sees = sight ?? { left: 0, top: 0, right: width, bottom: height };
    // What Home Assistant's header and the device cover, which only a stylesheet can add up.
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(this);
    const inFull = this._host!.card.hasAttribute(IN_OVERLAY_ATTRIBUTE);
    const screen = {
      left: sees.left,
      right: sees.right,
      top: Math.max(sees.top, inFull ? 0 : computedPx(scrollMarginTop)),
      bottom: Math.min(sees.bottom, height - computedPx(scrollMarginBottom)),
    };
    const drawn = (
      this._host!.card.shadowRoot?.querySelector('ha-card') ?? this._host!.card
    ).getBoundingClientRect();
    const own = { left: drawn.left, top: drawn.top, right: drawn.right, bottom: drawn.bottom };
    const card = origin ? inLayout(own, origin) : own;
    return { key: [screen, card].map((box) => Object.values(box).join()).join(), screen, card };
  }

  private _place(): void {
    const panel = this._panel;
    if (!panel || !this._host) return;
    const { key, screen, card } = this._groundNow();
    this._ground = key;
    const { origin } = readViewport();
    const box = this._notice?.box?.();
    const event = box && origin ? inLayout({ ...box }, origin) : box;
    const at = placeNotice({ screen, card, event }, (room, narrow) => {
      const widest = Math.min(MAX_WIDTH, room);
      panel.style.width = narrow ? `${widest}px` : 'max-content';
      panel.style.minWidth = narrow ? '' : `${Math.min(MIN_WIDTH, widest)}px`;
      panel.style.maxWidth = `${widest}px`;
      return { width: panel.offsetWidth, height: panel.offsetHeight };
    });
    panel.style.left = `${at.left}px`;
    panel.style.top = `${at.top}px`;
  }

  //---------------------------------------------------------------------------
  // WHAT IS DRAWN
  //---------------------------------------------------------------------------

  /**
   * The words are drawn for the eye and said by the region beside them, so they are in the page once
   * for a screen reader. They describe the button too, for whoever comes to it later.
   */
  protected override render() {
    const notice = this._notice;
    const language = this._host?.language ?? '';
    const own = (text: string) =>
      html`<bdi lang=${language} dir=${languageDirection(language)}>${text}</bdi>`;
    return html`<span class="visually-hidden" role="status">${this._said}</span>
      <div
        class=${`panel ${this._host?.dark ? 'dark' : 'light'}`}
        popover="manual"
        @pointerenter=${() => this._hold('pointer', true)}
        @pointerleave=${() => this._hold('pointer', false)}
        @focusin=${() => this._hold('focus', true)}
        @focusout=${() => this._hold('focus', false)}
        @pointerdown=${this._keep}
        @click=${this._keep}
      >
        ${
          notice?.event
            ? html`<span class="bar" style=${`background: ${notice.event.color}`}></span>`
            : nothing
        }
        ${
          notice?.failed
            ? html`<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d=${mdiAlertCircleOutline}></path>
              </svg>`
            : nothing
        }
        <span id="words" aria-hidden="true">
          ${notice?.event ? html`<b><bdi>${notice.event.title}</bdi></b>` : nothing}
          <span>${notice ? own(notice.text) : nothing}</span>
        </span>
        ${
          notice?.action
            ? html`<button
                type="button"
                lang=${language}
                aria-describedby="words"
                @click=${this._press}
              >
                ${notice.action.text}
              </button>`
            : nothing
        }
      </div>`;
  }

  static override readonly styles = [
    shellStyles,
    css`
      /* What Home Assistant's header and the device cover of the screen, for _groundNow to read off:
         a margin nothing scrolls by. */
      :host {
        scroll-margin-top: calc(
          var(--header-height, 56px) + var(--safe-area-inset-top, env(safe-area-inset-top, 0px))
        );
        scroll-margin-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px));
      }
      .panel {
        position: fixed;
        inset: auto;
        margin: 0;
        border: 0;
        display: none;
        flex-flow: row wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 8px 12px;
        width: max-content;
        height: auto;
        min-height: 56px;
        max-height: none;
        overflow: visible;
        padding: 10px 14px;
        border-radius: 18px;
        color: var(--text);
        /* Solid, not the popovers' glass: laid over events, their words shone through its own. */
        background: var(--pop-solid);
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
        box-shadow:
          inset 0 0 0 0.5px var(--pop-outline),
          0 8px 24px rgba(0, 0, 0, 0.24);
      }
      /* A white card gives it little to stand out from: a whole hairline, and a deeper shadow. */
      .panel.light {
        box-shadow:
          0 0 0 1px rgba(0, 0, 0, 0.16),
          0 1px 4px rgba(0, 0, 0, 0.14),
          0 10px 30px rgba(0, 0, 0, 0.3);
      }
      .panel:popover-open {
        display: flex;
      }
      :host([aside]) .panel {
        opacity: 0;
      }
      :host([leaving]) .panel {
        opacity: 0;
        pointer-events: none;
        transition: opacity ${LEAVE_MS}ms ease;
      }
      .bar {
        flex: none;
        align-self: stretch;
        width: 5px;
        border-radius: 3px;
      }
      .mark {
        flex: none;
        width: 20px;
        height: 20px;
        fill: var(--danger);
      }
      /* As wide as its longest word at least: the button goes under the words only where the two
         don't fit in a line, as at a large text size. */
      #words {
        flex: 1 1 min-content;
        overflow-wrap: break-word;
      }
      #words > * {
        display: block;
      }
      /* The event's name is cut, and never makes the message wider. */
      b {
        width: 0;
        min-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
      }
      b + span {
        color: var(--dim-text);
      }
      button {
        flex: none;
        min-height: 36px;
        margin: 0;
        padding: 0 16px;
        border: 0;
        border-radius: 18px;
        background-color: var(--button);
        color: var(--accent-ink);
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
      @media (hover: hover) {
        button:hover {
          background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
        }
      }
      button:active {
        background-image: linear-gradient(var(--press-wash), var(--press-wash));
      }
      button:focus-visible {
        outline: 2px solid var(--accent-ink);
      }
      @media (pointer: coarse) {
        button {
          min-height: 44px;
          border-radius: 22px;
        }
      }
    `,
  ];
}

if (!customElements.get(NOTICE_TAG)) {
  customElements.define(NOTICE_TAG, CardNotice);
}
