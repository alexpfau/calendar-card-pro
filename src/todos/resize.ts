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

const INSPECT_DELAY = 350;
const MOUSE_SLOP = 4;

/**
 * Draws and operates the separator on the sidebar's own edge: a mouse drags after a small move, a finger
 * or a pen after a hold of `HOLD_MS` that travels no more than `TOUCH_SLOP` (the row lift's
 * hold), and the keyboard steps it. Double-click or Enter restores the baseline. The card owns
 * width and persistence.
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
        /** Capture failed, so the window follows the pointer instead. */
        fallback: boolean;
      }
    | undefined;
  /** A finger or pen on the edge until its hold takes, or it moves or lifts first. */
  let press:
    | {
        target: HTMLElement;
        pointer: number;
        x0: number;
        y0: number;
        x: number;
        timer: ReturnType<typeof setTimeout>;
      }
    | undefined;
  let frame: number | undefined;
  let width: Width;
  let mouseClick = false;
  let previousMouseClick = false;
  let inspection: { target: HTMLElement; timer: ReturnType<typeof setTimeout> } | undefined;
  /** Whether the separator took the last press as its own, so its click goes nowhere else. */
  let owned = false;
  let selecting: (ShadowRoot | Document)[] = [];
  let watching = false;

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
  /** Another contact anywhere, a second finger or a mouse, ends the press or the drag. */
  const competing = (event: PointerEvent) => {
    const owner = press?.pointer ?? drag?.pointer;
    if (owner !== undefined && event.pointerId !== owner) cancel();
  };
  const watch = (on: boolean) => {
    if (on === watching) return;
    watching = on;
    if (on) addEventListener('pointerdown', competing, true);
    else removeEventListener('pointerdown', competing, true);
  };
  const settleWatch = () => {
    if (!press && !drag) {
      watch(false);
      releaseSelection();
    }
  };
  const abandonPress = () => {
    const current = press;
    if (!current) return;
    press = undefined;
    clearTimeout(current.timer);
    current.target.classList.remove('holding');
    settleWatch();
  };
  const stopInspecting = () => {
    if (!inspection) return;
    clearTimeout(inspection.timer);
    inspection.target.classList.remove('inspect');
    inspection = undefined;
  };
  const inspect = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !width.custom || press || drag || event.buttons) return;
    stopInspecting();
    const target = (event.currentTarget as HTMLElement).parentElement!;
    inspection = {
      target,
      timer: setTimeout(() => target.classList.add('inspect'), INSPECT_DELAY),
    };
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
    if (current?.fallback) follow(false);
    current?.target.classList.remove('resizing', 'touch');
    if (current?.target.hasPointerCapture?.(current.pointer)) {
      current.target.releasePointerCapture(current.pointer);
    }
    settleWatch();
  };
  const cancel = () => {
    stopInspecting();
    mouseClick = previousMouseClick = false;
    abandonPress();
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
  const movedAt = (current: NonNullable<typeof drag>, x: number) =>
    current.moved || (current.touch ? x !== current.x : Math.abs(x - current.x) >= MOUSE_SLOP);
  const commit = (value: number | undefined, phase: 'pointer' | 'keyboard') => {
    change(value, phase);
    host.announce(label(value ?? width.baseline, value !== undefined));
  };
  const begin = (target: HTMLElement, pointer: number, x: number, touch: boolean) => {
    target.classList.add('pointer-focus');
    target.focus({ preventScroll: true });
    let fallback = false;
    try {
      target.setPointerCapture(pointer);
    } catch {
      fallback = true;
    }
    if (touch) {
      target.classList.add('resizing', 'touch');
      target.style.setProperty('--todo-resize-direction', String(direction(target)));
    }
    drag = {
      target,
      pointer,
      start: width.value,
      x,
      sign: direction(target),
      moved: false,
      touch,
      fallback,
    };
    // Without capture, a release off the strip would never reach it.
    if (fallback) follow(true);
    watch(true);
  };
  /** The hold took: the finger now drags the edge, and the page and the swipes stay still. */
  const take = () => {
    const current = press;
    if (!current) return;
    press = undefined;
    current.target.classList.remove('holding');
    if (!current.target.isConnected) {
      settleWatch();
      return;
    }
    begin(current.target, current.pointer, current.x, true);
    document.getSelection()?.removeAllRanges();
    navigator.vibrate?.(10);
  };
  /**
   * Whether a mouse press is on the edge: a finger's strip may be wider than the mouse's, on a
   * device with both.
   */
  const onEdge = (target: HTMLElement, event: PointerEvent) => {
    const grip = target.querySelector('.todo-resize-grip')?.getBoundingClientRect();
    return !grip?.width || (event.clientX >= grip.left && event.clientX <= grip.right);
  };
  const start = (event: PointerEvent) => {
    stopInspecting();
    previousMouseClick = mouseClick;
    mouseClick = false;
    owned = false;
    const target = event.currentTarget as HTMLElement;
    if (press || drag) return;
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      if (!event.isPrimary || event.button !== 0) return;
      // The edge's own press: the calendar's swipe and hold never arm for it.
      event.stopPropagation();
      owned = true;
      guardSelection(target);
      press = {
        target,
        pointer: event.pointerId,
        x0: event.clientX,
        y0: event.clientY,
        x: event.clientX,
        timer: setTimeout(take, HOLD_MS),
      };
      target.classList.add('holding');
      watch(true);
      return;
    }
    if (event.pointerType !== 'mouse' || event.button !== 0 || !onEdge(target, event)) return;
    event.stopPropagation();
    event.preventDefault();
    owned = true;
    begin(target, event.pointerId, event.clientX, false);
  };
  const move = (event: PointerEvent) => {
    if (press?.pointer === event.pointerId) {
      press.x = event.clientX;
      // A finger that moves before the hold takes scrolls, as it always did.
      if (Math.hypot(event.clientX - press.x0, event.clientY - press.y0) > TOUCH_SLOP) {
        abandonPress();
      }
      return;
    }
    if (drag?.pointer !== event.pointerId) return;
    event.stopPropagation();
    if (!movedAt(drag, event.clientX)) return;
    drag.moved = true;
    drag.target.classList.add('resizing');
    if (frame !== undefined) cancelAnimationFrame(frame);
    const x = event.clientX;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (drag?.target.isConnected) change(preferred(sizeAt(drag, x), 6) ?? null, 'preview');
    });
  };
  const end = (event: PointerEvent) => {
    if (press?.pointer === event.pointerId) {
      event.stopPropagation();
      abandonPress();
      return;
    }
    if (drag?.pointer !== event.pointerId) return;
    event.stopPropagation();
    const value = sizeAt(drag, event.clientX);
    const moved = movedAt(drag, event.clientX);
    const startWidth = drag.start;
    mouseClick = !drag.touch && !moved;
    finish();
    if (moved && value !== startWidth) commit(preferred(value, 6), 'pointer');
    else change(undefined, 'preview');
  };
  const lost = (event: PointerEvent) => {
    // A child's implicit capture handed to the separator is no loss of the drag's own.
    if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return;
    if (press?.pointer === event.pointerId) abandonPress();
    else if (drag?.pointer === event.pointerId) cancel();
  };
  function follow(on: boolean): void {
    const method = on ? addEventListener : removeEventListener;
    method('pointermove', move, true);
    method('pointerup', end, true);
    method('pointercancel', lost, true);
  }
  // Registered with the separator, before any touch starts, so the browser waits for it and a
  // finger that took the edge moves the edge rather than the page.
  const still = {
    handleEvent(event: TouchEvent) {
      if (drag?.touch && event.cancelable) event.preventDefault();
    },
    passive: false,
  };
  /**
   * A wheel over the strip's part inside the sidebar scrolls what is beneath it, the sidebar's
   * rows or the rail, rather than the page.
   */
  const wheel = {
    handleEvent(event: WheelEvent) {
      const target = event.currentTarget as HTMLElement;
      const root = target.getRootNode() as ShadowRoot | Document;
      const below = root
        .elementsFromPoint?.(event.clientX, event.clientY)
        .find((each) => !target.contains(each));
      for (
        let each: Element | null | undefined = below;
        each && each !== target.parentElement;
        each = each.parentElement
      ) {
        if (!/(auto|scroll)/.test(getComputedStyle(each).overflowY)) continue;
        if (each.scrollHeight <= each.clientHeight) continue;
        const before = each.scrollTop;
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? each.clientHeight : 1;
        each.scrollTop += event.deltaY * unit;
        if (each.scrollTop !== before) event.preventDefault();
        return;
      }
    },
    passive: false,
  };
  // A held finger opens no context menu: Android's long press, or a callout.
  const menu = (event: Event) => {
    if (press || drag?.touch) event.preventDefault();
  };
  const click = (event: MouseEvent) => {
    if (owned || event.detail === 0) event.stopPropagation();
  };
  const reset = (event: MouseEvent) => {
    event.stopPropagation();
    // Safari's dblclick is a MouseEvent even when a different pointer triggered it.
    if (
      !previousMouseClick ||
      !mouseClick ||
      ('pointerType' in event && event.pointerType !== 'mouse')
    ) {
      return;
    }
    mouseClick = previousMouseClick = false;
    if (width.custom) commit(undefined, 'pointer');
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
      if (press && !press.target.isConnected) abandonPress();
      if (drag && !drag.target.isConnected) cancel();
      if (inspection && !inspection.target.isConnected) stopInspecting();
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
        @wheel=${wheel}
        @contextmenu=${menu}
        @click=${click}
        @dblclick=${reset}
        @keydown=${key}
        @blur=${blur}
      >
        <span class="todo-resize-label" aria-hidden="true"
          >${label(width.value, width.custom)}${
            width.custom
              ? html`<span class="todo-resize-mouse-hint"> · ${s.widthResetHint}</span
                  ><span class="todo-resize-key-hint"> · ${s.widthEnterHint}</span
                  ><span class="todo-resize-touch-hint">
                    ·
                    <span class="todo-resize-arrow"
                      >${width.value > width.baseline ? '←' : '→'}</span
                    >
                    ${width.configured ? s.widthCardDefault : s.widthAutomatic}</span
                  >`
              : nothing
          }</span
        ><span
          class="todo-resize-grip"
          aria-hidden="true"
          @pointerenter=${inspect}
          @pointerleave=${stopInspecting}
        ></span>
        ${
          width.custom
            ? html`<span hidden id="todo-width-reset">${s.widthEnterHint}</span>`
            : nothing
        }
      </div>`;
    },
  };
}
