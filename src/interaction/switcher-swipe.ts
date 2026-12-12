import { UI } from '../config/constants';
import type { SwitchSide } from '../utils/switch-motion';

/** Keep the click synthesized by a swipe release from pressing a segment or opening the pill. */
function swallowSwipeClick(surface: HTMLElement): void {
  const document = surface.ownerDocument;
  const clear = () => {
    surface.removeEventListener('click', click, true);
    document.removeEventListener('pointerdown', clear, true);
    clearTimeout(timeout);
  };
  const click = (ev: MouseEvent) => {
    if (ev.detail === 0) return; // Keyboard and assistive activation.
    ev.preventDefault();
    ev.stopPropagation();
    clear();
  };
  const timeout = setTimeout(clear, 400);
  surface.addEventListener('click', click, true);
  document.addEventListener('pointerdown', clear, true);
}

/**
 * Follow a touch or pen press on the switcher. Its surface leaves vertical pans and pinches
 * native; a native pan, a second contact, or a steep move past tap slop ends our tracking.
 * The destination sits opposite the finger's travel, as in the date pager and sidebar tabs.
 */
export function startSwitcherSwipe(
  ev: PointerEvent,
  surface: HTMLElement,
  choose: (side: SwitchSide) => void,
): void {
  const document = surface.ownerDocument;
  const window = document.defaultView;
  const width = window?.innerWidth ?? 0;
  const { clientX: x, clientY: y, pointerId } = ev;
  if (
    !window ||
    (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') ||
    !ev.isPrimary ||
    ev.button !== 0 ||
    x < UI.SWIPE_EDGE_GUARD ||
    (width > 0 && x > width - UI.SWIPE_EDGE_GUARD)
  ) {
    return;
  }

  const tracking = new AbortController();
  const capture = { capture: true, signal: tracking.signal };
  const stop = () => tracking.abort();
  document.addEventListener('pointerdown', stop, capture);
  window.addEventListener('blur', stop, capture);
  document.addEventListener(
    'pointermove',
    (move) => {
      if (move.pointerId !== pointerId) return;
      const dx = Math.abs(move.clientX - x);
      const dy = Math.abs(move.clientY - y);
      if (Math.hypot(dx, dy) > UI.POINTER_MOVE_TOLERANCE && dx < UI.SWIPE_MIN_SLOPE_RATIO * dy)
        stop();
    },
    capture,
  );
  document.addEventListener(
    'pointercancel',
    (cancel) => {
      if (cancel.pointerId === pointerId) stop();
    },
    capture,
  );
  document.addEventListener(
    'pointerup',
    (up) => {
      if (up.pointerId !== pointerId) return;
      stop();
      const dx = up.clientX - x;
      if (
        !surface.isConnected ||
        Math.abs(dx) < UI.SWIPE_MIN_DISTANCE ||
        Math.abs(dx) < UI.SWIPE_MIN_SLOPE_RATIO * Math.abs(up.clientY - y)
      ) {
        return;
      }
      swallowSwipeClick(surface); // A flick at either end is still not a tap.
      choose(dx < 0 ? 1 : -1);
    },
    capture,
  );
}
