import { HOLD_MS, TOUCH_SLOP } from './drag';
import { intlLocales } from './intl-locales';
import type { TodoHost, TodoKit } from './kit';
import { SIDEBAR_MIN_WIDTH } from './sidebar-width';
import { todoStrings } from './strings';

interface Width {
  readonly value: number;
  readonly baseline: number;
  readonly max: number;
  readonly configured: boolean;
  readonly custom: boolean;
}

/** One separator controller shared across the card's two left panes. */
export interface SidebarResize {
  render(id: 'todo-sidebar' | 'todo-rail', width: Width): ReturnType<TodoKit['lit']['html']>;
  /** `null` previews the baseline, `undefined` clears the drag or the committed width. */
  change(width: number | null | undefined, phase: 'preview' | 'pointer' | 'keyboard'): void;
  cancel(): void;
  updated(): void;
}

/** How long two taps on the tick may be apart to reset it, in ms. */
export const DOUBLE_TAP_MS = 350;

/**
 * Whether a press landed on the tick a width set by hand draws, its own target beside the edge.
 *
 * @param event - The press
 * @returns Whether it did
 */
const onTick = (event: Event) => !!(event.target as Element | null)?.closest?.('.todo-resize-tick');

/**
 * Draws and operates the separator on the sidebar's own edge: a mouse drags it at once, a finger
 * or a pen after a hold of `HOLD_MS` that travels no more than `TOUCH_SLOP` (the row lift's
 * hold), and the keyboard steps it. The tick a width set by hand draws resets it on a double-click
 * or a double-tap. The card owns width and persistence.
 */
export function createSidebarResize(
  { lit: { html, nothing, styleMap } }: TodoKit,
  host: TodoHost,
  change: SidebarResize['change'],
): SidebarResize {
  let drag:
    | {
        target: HTMLElement;
        pointer: number;
        start: number;
        x: number;
        sign: number;
        moved: boolean;
        touch: boolean;
      }
    | undefined;
  /** A finger or pen pressed on the edge, until its hold takes or it moves or lifts first. */
  let hold:
    | {
        target: HTMLElement;
        pointer: number;
        x0: number;
        y0: number;
        x: number;
        tick: boolean;
        timer: ReturnType<typeof setTimeout>;
      }
    | undefined;
  /** When a finger last tapped the tick, for a second tap to reset it. */
  let lastTap: { time: number; x: number; y: number } | undefined;
  let frame: number | undefined;
  let width: Width;
  let lastPressWasMouse = false;
  /** Whether the last press landed on the tick: capture retargets its click to the separator. */
  let lastPressOnTick = false;
  let selecting: (ShadowRoot | Document)[] = [];

  /** A selection a held finger would start, refused while it holds or drags the edge. */
  const unselectable = (event: Event) => event.preventDefault();
  const guardSelection = (target: HTMLElement) => {
    if (selecting.length) return;
    selecting = [target.getRootNode() as ShadowRoot | Document, document];
    for (const each of selecting) each.addEventListener('selectstart', unselectable, true);
  };
  const releaseSelection = () => {
    for (const each of selecting) each.removeEventListener('selectstart', unselectable, true);
    selecting = [];
  };
  const abandonHold = () => {
    const current = hold;
    if (!current) return;
    hold = undefined;
    clearTimeout(current.timer);
    current.target.classList.remove('holding');
    if (!drag) releaseSelection();
  };

  const label = (value: number, custom: boolean) => {
    const language = host.language();
    const s = todoStrings(language);
    const size = `${new Intl.NumberFormat(intlLocales(language)).format(value)} px`;
    return custom ? size : `${width.configured ? s.widthCardDefault : s.widthAutomatic} · ${size}`;
  };
  const finish = () => {
    const current = drag;
    drag = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    current?.target.classList.remove('resizing', 'touch');
    if (current?.target.hasPointerCapture?.(current.pointer)) {
      current.target.releasePointerCapture(current.pointer);
    }
    releaseSelection();
  };
  const cancel = () => {
    abandonHold();
    if (!drag) return;
    finish();
    change(undefined, 'preview');
  };
  const bounded = (value: number) =>
    Math.max(SIDEBAR_MIN_WIDTH, Math.min(width.max, Math.round(value)));
  const preferred = (value: number, detent: number) =>
    Math.abs(value - width.baseline) <= detent ? undefined : value;
  const direction = (target: HTMLElement) =>
    getComputedStyle(target).direction === 'rtl' ? -1 : 1;
  const sizeAt = (current: NonNullable<typeof drag>, x: number) =>
    bounded(current.start + current.sign * (x - current.x));
  const commit = (value: number | undefined, phase: 'pointer' | 'keyboard') => {
    change(value, phase);
    host.announce(label(value ?? width.baseline, value !== undefined));
  };
  const begin = (target: HTMLElement, pointer: number, x: number, touch: boolean) => {
    target.classList.add('pointer-focus');
    target.focus({ preventScroll: true });
    try {
      target.setPointerCapture(pointer);
    } catch {
      // A pointer the browser no longer tracks: the drag follows it anyway while it can.
    }
    target.classList.add('resizing');
    target.classList.toggle('touch', touch);
    drag = { target, pointer, start: width.value, x, sign: direction(target), moved: false, touch };
  };
  /** The hold took: the finger now drags the edge, and the page and the swipes stay still. */
  const take = () => {
    const current = hold;
    if (!current) return;
    hold = undefined;
    current.target.classList.remove('holding');
    if (!current.target.isConnected) {
      releaseSelection();
      return;
    }
    begin(current.target, current.pointer, current.x, true);
    document.getSelection()?.removeAllRanges();
    navigator.vibrate?.(10);
  };
  const start = (event: PointerEvent) => {
    lastPressWasMouse = event.pointerType === 'mouse' && event.button === 0;
    lastPressOnTick = onTick(event);
    const target = event.currentTarget as HTMLElement;
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      if (!event.isPrimary || event.button !== 0 || drag || hold) return;
      // The edge's own press: the calendar's swipe and hold never arm for it.
      event.stopPropagation();
      guardSelection(target);
      hold = {
        target,
        pointer: event.pointerId,
        x0: event.clientX,
        y0: event.clientY,
        x: event.clientX,
        tick: lastPressOnTick,
        timer: setTimeout(take, HOLD_MS),
      };
      target.classList.add('holding');
      return;
    }
    if (!lastPressWasMouse || drag) return;
    event.stopPropagation();
    event.preventDefault();
    begin(target, event.pointerId, event.clientX, false);
  };
  const move = (event: PointerEvent) => {
    if (hold?.pointer === event.pointerId) {
      hold.x = event.clientX;
      // A finger that moves before the hold takes scrolls, as it always did.
      if (Math.hypot(event.clientX - hold.x0, event.clientY - hold.y0) > TOUCH_SLOP) abandonHold();
      return;
    }
    if (drag?.pointer !== event.pointerId) return;
    event.stopPropagation();
    if (event.clientX !== drag.x) drag.moved = true;
    if (!drag.moved) return;
    if (frame !== undefined) cancelAnimationFrame(frame);
    const x = event.clientX;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (drag?.target.isConnected) change(preferred(sizeAt(drag, x), 6) ?? null, 'preview');
    });
  };
  /** A finger lifted before its hold took: a tap, and a second one on the tick resets. */
  const tap = (event: PointerEvent) => {
    const current = hold!;
    abandonHold();
    if (!current.tick || !width.custom) return;
    const now = Date.now();
    const previous = lastTap;
    lastTap = { time: now, x: event.clientX, y: event.clientY };
    if (
      previous &&
      now - previous.time <= DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= TOUCH_SLOP * 3
    ) {
      lastTap = undefined;
      commit(undefined, 'pointer');
    }
  };
  const end = (event: PointerEvent) => {
    if (hold?.pointer === event.pointerId) {
      event.stopPropagation();
      tap(event);
      return;
    }
    if (drag?.pointer !== event.pointerId) return;
    event.stopPropagation();
    const value = sizeAt(drag, event.clientX);
    const moved = drag.moved || event.clientX !== drag.x;
    const startWidth = drag.start;
    finish();
    if (moved && value !== startWidth) commit(preferred(value, 6), 'pointer');
    else change(undefined, 'preview');
  };
  const lost = (event: PointerEvent) => {
    if (hold?.pointer === event.pointerId) abandonHold();
    else if (drag?.pointer === event.pointerId) cancel();
  };
  // Registered with the separator, before any touch starts, so the browser waits for it and a
  // finger that took the edge moves the edge rather than the page.
  const still = {
    handleEvent(event: TouchEvent) {
      if (drag?.touch && event.cancelable) event.preventDefault();
    },
    passive: false,
  };
  // A held finger opens no context menu: Android's long press, or a callout.
  const menu = (event: Event) => {
    if (hold || drag?.touch) event.preventDefault();
  };
  const click = (event: MouseEvent) => {
    event.stopPropagation();
  };
  const reset = (event: MouseEvent) => {
    event.stopPropagation();
    // Safari's dblclick is a MouseEvent even when a different pointer triggered it.
    if (!lastPressWasMouse || ('pointerType' in event && event.pointerType !== 'mouse')) return;
    if (width.custom && lastPressOnTick) commit(undefined, 'pointer');
  };
  const blur = (event: FocusEvent) => {
    (event.currentTarget as HTMLElement).classList.remove('pointer-focus');
  };
  const key = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.currentTarget as HTMLElement;
    if (!drag) target.classList.remove('pointer-focus');
    const step = event.shiftKey ? 48 : 16;
    let value: number | undefined;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        value = bounded(
          width.value + step * direction(target) * (event.key === 'ArrowLeft' ? -1 : 1),
        );
        if (
          width.baseline <= width.max &&
          (width.value - width.baseline) * (value - width.baseline) <= 0 &&
          width.value !== width.baseline
        ) {
          value = width.baseline;
        }
        break;
      }
      case 'Home':
        value = SIDEBAR_MIN_WIDTH;
        break;
      case 'End':
        value = width.max;
        break;
      case 'Enter':
        break;
      case 'Escape':
        if (!drag) return;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (drag) cancel();
    else if (value === undefined ? width.custom : value !== width.value) {
      commit(value === undefined ? undefined : preferred(value, 0), 'keyboard');
    }
  };
  return {
    change,
    cancel,
    updated() {
      if (hold && !hold.target.isConnected) abandonHold();
      if (drag && !drag.target.isConnected) cancel();
    },
    render(id, state) {
      width = state;
      const s = todoStrings(host.language());
      return html`<div
        class="todo-resize"
        data-own-press
        ?data-custom=${width.custom}
        role="separator"
        tabindex="0"
        aria-label=${s.resizeSidebar}
        aria-orientation="vertical"
        aria-controls=${id}
        aria-valuemin=${SIDEBAR_MIN_WIDTH}
        aria-valuemax=${Math.max(width.baseline, width.max)}
        aria-valuenow=${width.value}
        aria-valuetext=${label(width.value, width.custom)}
        aria-keyshortcuts="Enter"
        aria-describedby=${width.custom ? 'todo-width-reset' : nothing}
        style=${styleMap({ '--todo-separator-offset': `${width.value}px` })}
        @pointerdown=${start}
        @pointermove=${move}
        @pointerup=${end}
        @pointercancel=${lost}
        @lostpointercapture=${lost}
        @touchmove=${still}
        @contextmenu=${menu}
        @click=${click}
        @dblclick=${reset}
        @keydown=${key}
        @blur=${blur}
      >
        <span class="todo-resize-label" aria-hidden="true"
          >${label(width.value, width.custom)}${
            width.custom
              ? html`<span class="todo-resize-hint"> · ${s.widthResetHint}</span>`
              : nothing
          }</span
        >
        ${
          width.custom
            ? html`<span class="todo-resize-tick" aria-hidden="true"></span
                ><span hidden id="todo-width-reset">${s.widthResetHint}</span>`
            : nothing
        }
      </div>`;
    },
  };
}
