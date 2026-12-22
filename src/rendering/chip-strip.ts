/**
 * The legend's chips as a strip that scrolls sideways, for a heading row too narrow for all of
 * them but wide enough for three (`utils/toolbar-fold.ts` › `chipStripPlan`).
 *
 * The strip is the chips' own box, `.toolbar-legend.scrolls`, so a card that switches between
 * chips that fit and a strip keeps every chip, and its focus. Its last 16px fade out on a side
 * with more chips beyond it, and only there; nothing else marks it, since arrows on it would read
 * as the date arrows beside it. What it adds to the browser's own scrolling, which a trackpad and
 * a finger already have:
 *
 * - the vertical wheel scrolls it sideways while the pointer is over it, and passes on to the page
 *   at either end;
 * - a mouse drag scrolls it, and a press that moved more than a few pixels never toggles a chip;
 * - a chip focused from the keyboard scrolls clear of the fade.
 *
 * Every listener here is bound only while the strip scrolls, so chips that fit, and folded ones,
 * listen for exactly what they always did. Touch is left to the browser: no capture, no
 * `preventDefault`, no drag of ours.
 */

/** How far a mouse moves, in CSS pixels, before a press on the strip becomes a drag. */
const DRAG_SLOP = 5;

/**
 * How far from an end, in CSS pixels, the strip counts as at it. Chromium settles a mirrored strip
 * a pixel short of its range, and exact equality drew a fade with nothing beyond it.
 */
const EDGE_TOLERANCE = 1;

/** A listener Lit binds with options, which it reads off the object. */
interface BoundListener<E extends Event> {
  handleEvent: (event: E) => void;
  passive?: boolean;
  capture?: boolean;
}

/** The strip's geometry in its reading direction, whatever its writing direction. */
interface Reach {
  /** -1 in a mirrored strip, where `scrollLeft` runs from 0 to minus its range. */
  sign: 1 | -1;
  /** How far it scrolls at most. */
  max: number;
  /** How far it is from its start. */
  at: number;
}

/**
 * Read how far a strip scrolls, and how far it has, in its reading direction.
 *
 * @param strip - The strip
 * @returns Its reach
 */
function reach(strip: HTMLElement): Reach {
  const sign = getComputedStyle(strip).direction === 'rtl' ? -1 : 1;
  const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
  const at = Math.max(0, Math.min(max, sign * strip.scrollLeft));
  return { sign, max, at };
}

/**
 * Mark the sides of a strip with more chips beyond them, which its stylesheet fades
 * (`data-left`, `data-right`, physical sides so the fade's gradient needs no mirroring). Clears
 * both from chips that fit, which keep no mark.
 *
 * @param lane - The chips' box
 */
export function syncStripEdges(lane: HTMLElement): void {
  let left = false;
  let right = false;
  if (lane.classList.contains('scrolls')) {
    const { sign, max, at } = reach(lane);
    const before = at > EDGE_TOLERANCE;
    const after = max - at > EDGE_TOLERANCE;
    left = sign === 1 ? before : after;
    right = sign === 1 ? after : before;
  }
  lane.toggleAttribute('data-left', left);
  lane.toggleAttribute('data-right', right);
}

/**
 * The strip's listeners, one set per card. The card hands them to the legend only while its chips
 * scroll (`CalendarLegend.strip`), and the legend binds them to the chips' box.
 */
export class ChipStrip {
  /** The mouse press being followed, until it is released. */
  private _press: {
    id: number;
    x: number;
    y: number;
    origin: number;
    target: Element;
    dragging: boolean;
  } | null = null;

  /** The pointer whose drag just ended, whose click must not toggle a chip. */
  private _blocked: number | null = null;

  /**
   * @param _item - The class of what it scrolls: the legend's chips, or the to-do sidebar's List
   *   Switcher's avatars
   */
  constructor(private readonly _item = 'legend-chip') {}

  /** Keeps the fades in step with the strip's position. */
  readonly scroll: BoundListener<Event> = {
    handleEvent: (event) => syncStripEdges(event.currentTarget as HTMLElement),
    passive: true,
  };

  /**
   * Scrolls the strip sideways for a vertical wheel, in its reading order, until an end, where the
   * page takes the wheel again. Horizontal and diagonal input, a trackpad's, is the browser's, and
   * so is a zoom (`ctrlKey`) or a sideways wheel (`shiftKey`).
   */
  readonly wheel: BoundListener<WheelEvent> = {
    handleEvent: (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.deltaX !== 0 || event.deltaY === 0 || !event.cancelable) return;
      const strip = event.currentTarget as HTMLElement;
      const { sign, max, at } = reach(strip);
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
      const delta = event.deltaY * unit;
      if (delta < 0 ? at <= EDGE_TOLERANCE : max - at <= EDGE_TOLERANCE) return;
      const before = strip.scrollLeft;
      strip.scrollLeft = before + sign * delta;
      if (strip.scrollLeft !== before) event.preventDefault();
    },
    passive: false,
  };

  /**
   * Keeps a press from the card, as the chips' box always does, and starts following a mouse
   * press as a possible drag. Captures the pointer on the chip pressed, or the strip for a press
   * between two, so a press that never moves still clicks the chip.
   *
   * @param event - The press
   */
  readonly pointerdown = (event: PointerEvent): void => {
    event.stopPropagation();
    if (!event.isPrimary || event.button !== 0) return;
    this._blocked = null;
    const strip = event.currentTarget as HTMLElement;
    if (event.pointerType !== 'mouse' || reach(strip).max <= 0) return;
    const target = (event.target as Element).closest(`.${this._item}`) ?? strip;
    this._press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: strip.scrollLeft,
      target,
      dragging: false,
    };
    target.setPointerCapture?.(event.pointerId);
  };

  /**
   * Scrolls the strip with a mouse drag once it moved past the slop, and keeps it a drag until
   * release, even if the pointer comes back.
   *
   * @param event - The move
   */
  readonly pointermove = (event: PointerEvent): void => {
    const press = this._press;
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    if (!press.dragging && Math.hypot(dx, event.clientY - press.y) <= DRAG_SLOP) return;
    const strip = event.currentTarget as HTMLElement;
    if (!press.dragging) {
      press.dragging = true;
      strip.toggleAttribute('data-dragging', true);
    }
    strip.scrollLeft = press.origin - dx;
  };

  /**
   * Ends a press: a drag blocks the click it would otherwise make. A canceled press makes no
   * click, so it blocks nothing.
   *
   * @param event - The release, the cancel, or the capture lost
   */
  readonly pointerend = (event: PointerEvent): void => {
    const press = this._press;
    if (!press || event.pointerId !== press.id) return;
    if (press.dragging && event.type !== 'pointercancel') this._blocked = press.id;
    this._press = null;
    (event.currentTarget as HTMLElement).removeAttribute('data-dragging');
    if (press.target.hasPointerCapture?.(press.id)) {
      press.target.releasePointerCapture(press.id);
    }
  };

  /**
   * Swallows the click a drag ends with, before the chip under it toggles. Never a click from a
   * key or assistive technology (`detail` 0), and never a different pointer's.
   */
  readonly click: BoundListener<MouseEvent> = {
    handleEvent: (event) => {
      const blocked = this._blocked;
      if (blocked === null || event.detail === 0) return;
      const id = (event as PointerEvent).pointerId;
      if (id > 0 && id !== blocked) return;
      this._blocked = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    capture: true,
  };

  /**
   * Scrolls a chip focused from the keyboard fully into the strip, clear of the fade: the strip's
   * scroll padding and the chip's scroll margin keep its ring out of it. At once, never animated.
   *
   * @param event - The focus arriving
   */
  readonly focusin = (event: FocusEvent): void => {
    const chip = event.target as HTMLElement;
    if (!chip.classList?.contains(this._item)) return;
    let visible = true;
    try {
      visible = chip.matches(':focus-visible');
    } catch {
      // An engine without :focus-visible scrolls every focused chip into view.
    }
    if (visible)
      chip.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  };
}
