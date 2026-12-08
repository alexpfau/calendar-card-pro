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

/** Draws and operates the mouse and keyboard separator; the card owns width and persistence. */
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
      }
    | undefined;
  let frame: number | undefined;
  let width: Width;
  let lastPressWasMouse = false;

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
    current?.target.classList.remove('resizing');
    if (current?.target.hasPointerCapture?.(current.pointer)) {
      current.target.releasePointerCapture(current.pointer);
    }
  };
  const cancel = () => {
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
  const start = (event: PointerEvent) => {
    lastPressWasMouse = event.pointerType === 'mouse' && event.button === 0;
    if (!lastPressWasMouse || drag) return;
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    target.classList.add('pointer-focus');
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    target.classList.add('resizing');
    drag = {
      target,
      pointer: event.pointerId,
      start: width.value,
      x: event.clientX,
      sign: direction(target),
      moved: false,
    };
  };
  const move = (event: PointerEvent) => {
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
  const end = (event: PointerEvent) => {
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
    if (drag?.pointer === event.pointerId) cancel();
  };
  const click = (event: MouseEvent) => {
    if ('pointerType' in event && event.pointerType !== 'mouse' && event.detail !== 0) return;
    event.stopPropagation();
  };
  const reset = (event: MouseEvent) => {
    // Safari's dblclick is a MouseEvent even when a different pointer triggered it.
    if (!lastPressWasMouse || ('pointerType' in event && event.pointerType !== 'mouse')) return;
    event.stopPropagation();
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
        @click=${click}
        @dblclick=${reset}
        @keydown=${key}
        @blur=${blur}
      >
        <span class="todo-resize-label" aria-hidden="true"
          >${label(width.value, width.custom)}${
            width.custom ? html` · ${s.widthResetHint}` : nothing
          }</span
        >
        ${width.custom ? html`<span hidden id="todo-width-reset">${s.widthResetHint}</span>` : nothing}
      </div>`;
    },
  };
}
