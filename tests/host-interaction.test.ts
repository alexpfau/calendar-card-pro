/**
 * The host's own pointer and keyboard handlers.
 *
 * `src/interaction/` is well covered, but that module only ever sees a call that the
 * host has already decided to make. Deciding *whether* to make it -- arming the hold
 * timer, matching the pointer that started the gesture, recognizing the two activation
 * keys, and labeling an action as tap or hold -- lives in `calendar-card-pro.ts` and
 * was measured to be unguarded: a mutation sweep of that file left five separate
 * interaction mutations alive with the whole suite green.
 *
 * Each of the five is user-visible. Inverting the `hold_action: none` guard arms a hold
 * timer precisely when the user asked for no hold action; inverting the pointer-id
 * comparison lets a second finger's release fire the first finger's action; dropping
 * either key from the keydown handler removes half of the card's keyboard
 * accessibility; and swapping the label in `handleAction` runs the tap action when a
 * caller asked for hold.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import * as Constants from '../src/config/constants';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const handleAction = vi.hoisted(() => vi.fn());
vi.mock('../src/interaction/actions', () => ({ handleAction }));

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  isInitialLoad: boolean;
  handleAction(actionConfig: unknown): void;
  _handlePointerDown(ev: PointerEvent): void;
  _handleWidthMeasured(widthPx: number): void;
  _handlePointerMove(ev: PointerEvent): void;
  _handlePointerUp(ev: PointerEvent): void;
  _handlePointerCancel(ev: PointerEvent): void;
  _handlePointerLeave(ev: PointerEvent): void;
  _handleLostPointerCapture(ev: PointerEvent): void;
  _handleKeyDown(ev: KeyboardEvent): void;
  _holdTriggered: boolean;
  _holdIndicator: HTMLElement | null;
  _activePointerId: number | null;
  _releasingPointerCapture: boolean;
  readonly updateComplete: Promise<boolean>;
}

/** A minimal stand-in for a real PointerEvent, which happy-dom does not construct. */
function pointer(
  pointerId: number,
  clientX = 0,
  clientY = 0,
  extras: { button?: number; isPrimary?: boolean } = {},
): PointerEvent {
  return { pointerId, clientX, clientY, ...extras } as PointerEvent;
}

/** Dispatch a bubbling pointer event with the fields the host reads. */
function dispatchPointer(
  target: EventTarget,
  type: string,
  pointerId: number,
  clientX: number,
  clientY: number,
): void {
  const event = new Event(type, { bubbles: true });
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  target.dispatchEvent(event);
}

async function mount(overrides: Record<string, unknown> = {}): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(buildConfig(overrides));
  card.hass = { states: {}, locale: { language: 'en' } };
  card.isInitialLoad = false;
  document.body.appendChild(card);
  await card.updateComplete;
  return card;
}

describe('host pointer handling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    handleAction.mockClear();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not arm a hold when the user configured no hold action', async () => {
    const card = await mount({ hold_action: { action: 'none' } });

    card._handlePointerDown(pointer(1));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);

    expect(card._holdTriggered).toBe(false);
  });

  it('arms a hold when a hold action is configured', async () => {
    // The positive control for the case above: without it, a handler that never armed
    // anything at all would satisfy that assertion.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);

    expect(card._holdTriggered).toBe(true);
  });

  it('ignores a non-primary mouse button so right-click does not arm hold', async () => {
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1, 0, 0, { button: 2 }));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);

    expect(card._holdTriggered).toBe(false);
    card._handlePointerUp(pointer(1, 0, 0, { button: 2 }));
    expect(handleAction).not.toHaveBeenCalled();
  });

  it('still arms hold for an explicit primary button 0', async () => {
    // Without this, a handler that rejected every numeric `button` would pass the
    // right-click case while breaking every real mouse and touch contact.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1, 0, 0, { button: 0 }));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);

    expect(card._holdTriggered).toBe(true);
  });

  it('does not let a right-click interrupt an in-flight primary gesture', async () => {
    // Before the button guard, a context-menu click restarted the hold timer mid-press.
    // Advance just shy of the threshold, inject a right-click, then finish the remainder:
    // if the timer was reset the remaining window is too short and hold never fires.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });
    const threshold = Constants.TIMING.HOLD_THRESHOLD;

    card._handlePointerDown(pointer(7, 0, 0, { button: 0 }));
    vi.advanceTimersByTime(threshold - 50);
    card._handlePointerDown(pointer(8, 0, 0, { button: 2 }));
    vi.advanceTimersByTime(100);
    card._handlePointerUp(pointer(7, 0, 0, { button: 0 }));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('does not end a primary hold when a secondary button releases on the same pointerId', async () => {
    // Mice reuse one pointerId across buttons. Left-down arms the gesture; a
    // right-button pointerup with the same id used to run hold/tap and clear
    // state while the left button was still down.
    const card = await mount({
      hold_action: { action: 'expand' },
      compact_events_to_show: 9,
      tap_action: { action: 'none' },
    });

    card._handlePointerDown(pointer(1, 0, 0, { button: 0 }));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);

    card._handlePointerUp(pointer(1, 0, 0, { button: 2 }));
    expect(handleAction).not.toHaveBeenCalled();
    expect(card._holdTriggered).toBe(true);

    card._handlePointerUp(pointer(1, 0, 0, { button: 0 }));
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('does not fire a tap when a secondary button releases before the hold threshold', async () => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1, 0, 0, { button: 0 }));
    vi.advanceTimersByTime(50);
    card._handlePointerUp(pointer(1, 0, 0, { button: 2 }));
    expect(handleAction).not.toHaveBeenCalled();

    card._handlePointerUp(pointer(1, 0, 0, { button: 0 }));
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it('does not let a second touch steal the active gesture', async () => {
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1, 0, 0, { isPrimary: true }));
    card._handlePointerDown(pointer(2, 0, 0, { isPrimary: false }));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);

    expect(card._holdTriggered).toBe(true);
    expect(card._activePointerId).toBe(1);

    handleAction.mockClear();
    card._handlePointerUp(pointer(1));
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('keeps the original hold indicator when a second finger lands', async () => {
    // Only the primary touch owns the gesture. Transferring ownership to a second
    // finger used to require replacing the first body-level indicator and made the
    // second contact capable of firing an action the user began with the first.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(11, 0, 0, { isPrimary: true }));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    const first = card._holdIndicator;
    expect(first).toBeTruthy();
    expect(first!.parentNode).toBe(document.body);

    card._handlePointerDown(pointer(12, 0, 0, { isPrimary: false }));
    expect(card._activePointerId).toBe(11);
    expect(card._holdIndicator).toBe(first);

    card._handlePointerUp(pointer(12));
    expect(handleAction).not.toHaveBeenCalled();
    expect(card._holdIndicator).toBe(first);

    card._handlePointerUp(pointer(11));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_INDICATOR_FADEOUT + 10);
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(first!.parentNode).toBeNull();
  });

  it('does not cancel the active pointer when a different finger is canceled', async () => {
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(1, 0, 0, { isPrimary: true }));
    card._handlePointerDown(pointer(2, 0, 0, { isPrimary: false }));
    card._handlePointerCancel(pointer(2));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    card._handlePointerUp(pointer(1));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('runs the hold action when the active pointer is released after a hold', async () => {
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(3));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    card._handlePointerUp(pointer(3));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('runs the tap action when the pointer is released before the hold threshold', async () => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(4));
    vi.advanceTimersByTime(50);
    card._handlePointerUp(pointer(4));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it('does not fire a tap when tap_action is none', async () => {
    // Defaults and the documented disable form. Host must not call into handleAction at
    // all for a no-op tap — the interaction module also guards, but this path is what
    // pointerup owns before that.
    const card = await mount({
      tap_action: { action: 'none' },
      hold_action: { action: 'none' },
    });

    card._handlePointerDown(pointer(4));
    vi.advanceTimersByTime(50);
    card._handlePointerUp(pointer(4));

    expect(handleAction).not.toHaveBeenCalled();
  });

  it('does not capture or track a pointer when both actions are none', async () => {
    const card = await mount({
      tap_action: { action: 'none' },
      hold_action: { action: 'none' },
    });
    const haCard = card.shadowRoot?.querySelector('ha-card') as HTMLElement & {
      setPointerCapture(id: number): void;
    };
    const capture = vi.fn();
    haCard.setPointerCapture = capture;

    dispatchPointer(haCard, 'pointerdown', 41, 20, 20);

    expect(capture).not.toHaveBeenCalled();
    expect(card._activePointerId).toBeNull();
  });

  it('keeps a small pointer wobble as a tap', async () => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(5, 100, 100));
    card._handlePointerMove(pointer(5, 104, 103));
    card._handlePointerUp(pointer(5, 104, 103));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it('does not turn a scroll or drag into a tap action', async () => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(6, 100, 100));
    card._handlePointerMove(pointer(6, 109, 100));
    card._handlePointerUp(pointer(6, 109, 100));

    expect(handleAction).not.toHaveBeenCalled();
  });

  it('listens for pointer movement on the rendered card host', async () => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });
    const haCard = card.shadowRoot?.querySelector('ha-card');
    expect(haCard).toBeTruthy();

    dispatchPointer(haCard!, 'pointerdown', 7, 100, 100);
    dispatchPointer(haCard!, 'pointermove', 7, 109, 100);
    dispatchPointer(haCard!, 'pointerup', 7, 109, 100);

    expect(handleAction).not.toHaveBeenCalled();
  });

  it('does not turn a moved long press into a hold action', async () => {
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(8, 100, 100));
    card._handlePointerMove(pointer(8, 100, 109));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    card._handlePointerUp(pointer(8, 100, 109));

    expect(card._holdTriggered).toBe(false);
    expect(handleAction).not.toHaveBeenCalled();
  });

  it('keeps a hold that already fired when the finger slips on release', async () => {
    // Hold runs on pointerup, not at the threshold. Movement after the
    // indicator appears used to set _pointerMoved and clear _holdTriggered,
    // so a normal touch lift after a successful long-press ran neither hold
    // nor tap — the user saw the disc and got nothing.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(9, 100, 100));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);
    expect(card._holdIndicator).toBeTruthy();

    card._handlePointerMove(pointer(9, 100, 120));
    card._handlePointerUp(pointer(9, 100, 120));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it('keeps a post-threshold hold when the pointer leaves under capture', async () => {
    // pointerleave is geometric: the hit-test left the card while the finger is
    // still down. Treating it like cancel after the hold indicator appeared used
    // to wipe the gesture, and without capture the matching outside pointerup
    // never arrived — same "saw the disc, got nothing" failure as a lift-slip.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });
    const haCard = card.shadowRoot?.querySelector('ha-card') as HTMLElement & {
      setPointerCapture(id: number): void;
      hasPointerCapture(id: number): boolean;
      releasePointerCapture(id: number): void;
    };
    expect(haCard).toBeTruthy();

    const captured = new Set<number>();
    haCard.setPointerCapture = (id: number) => {
      captured.add(id);
    };
    haCard.hasPointerCapture = (id: number) => captured.has(id);
    haCard.releasePointerCapture = (id: number) => {
      captured.delete(id);
    };

    dispatchPointer(haCard, 'pointerdown', 10, 100, 100);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);
    expect(captured.has(10)).toBe(true);

    dispatchPointer(haCard, 'pointerleave', 10, 100, 100);
    expect(card._holdTriggered).toBe(true);

    dispatchPointer(haCard, 'pointerup', 10, 100, 140);
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
    expect(captured.has(10)).toBe(false);
  });

  it('still cancels on leave when the pointer was never captured', async () => {
    // Positive control for the capture path above: without capture, leave is the
    // only cleanup when contact leaves the card, and must still abort the gesture.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handlePointerDown(pointer(13, 100, 100));
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);

    card._handlePointerLeave(pointer(13, 100, 100));
    expect(card._holdTriggered).toBe(false);

    card._handlePointerUp(pointer(13, 100, 100));
    expect(handleAction).not.toHaveBeenCalled();
  });

  it('cancels a gesture when pointer capture is lost externally', async () => {
    // Leave under capture is ignored so a hold can finish outside the box. That
    // only works while capture lasts. If the browser or another element strips
    // capture without up/cancel — and leave already fired while capture held —
    // nothing else cleaned the gesture: the hold disc stuck on document.body and
    // _activePointerId stayed set until an unrelated later down.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });
    const haCard = card.shadowRoot?.querySelector('ha-card') as HTMLElement & {
      setPointerCapture(id: number): void;
      hasPointerCapture(id: number): boolean;
      releasePointerCapture(id: number): void;
    };
    expect(haCard).toBeTruthy();

    const captured = new Set<number>();
    haCard.setPointerCapture = (id: number) => {
      captured.add(id);
    };
    haCard.hasPointerCapture = (id: number) => captured.has(id);
    haCard.releasePointerCapture = (id: number) => {
      captured.delete(id);
    };

    dispatchPointer(haCard, 'pointerdown', 14, 100, 100);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);
    expect(card._holdIndicator).toBeTruthy();
    expect(captured.has(14)).toBe(true);

    // Geometric leave while capture still holds must not abort (covered above).
    dispatchPointer(haCard, 'pointerleave', 14, 100, 140);
    expect(card._holdTriggered).toBe(true);

    // Capture is stripped without a matching up — the stuck-state defect.
    captured.delete(14);
    dispatchPointer(haCard, 'lostpointercapture', 14, 100, 140);

    expect(card._holdTriggered).toBe(false);
    expect(card._holdIndicator).toBeNull();
    expect(card._activePointerId).toBeNull();

    dispatchPointer(haCard, 'pointerup', 14, 100, 140);
    expect(handleAction).not.toHaveBeenCalled();
  });

  it('still runs hold when our own release fires lostpointercapture on up', async () => {
    // releasePointerCapture fires lostpointercapture synchronously mid-up. The
    // action currently runs before release, so a blind cancel-on-lost would not
    // eat the hold today — but the path must stay green as a regression control
    // for the external-loss case above. The next test pins the self-release guard.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });
    const haCard = card.shadowRoot?.querySelector('ha-card') as HTMLElement & {
      setPointerCapture(id: number): void;
      hasPointerCapture(id: number): boolean;
      releasePointerCapture(id: number): void;
    };
    expect(haCard).toBeTruthy();

    const captured = new Set<number>();
    haCard.setPointerCapture = (id: number) => {
      captured.add(id);
    };
    haCard.hasPointerCapture = (id: number) => captured.has(id);
    haCard.releasePointerCapture = (id: number) => {
      captured.delete(id);
      // Mirror the browser: lost fires from release, while up is still running.
      dispatchPointer(haCard, 'lostpointercapture', id, 100, 100);
    };

    dispatchPointer(haCard, 'pointerdown', 15, 100, 100);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);

    dispatchPointer(haCard, 'pointerup', 15, 100, 100);

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('hold');
    expect(card._activePointerId).toBeNull();
  });

  it('ignores lostpointercapture while releasing our own capture', async () => {
    // Without _releasingPointerCapture, the browser's synchronous lost event from
    // our releasePointerCapture is indistinguishable from an external strip and
    // would cancel mid-cleanup. Pin the flag window directly: external lost is
    // the sibling case above.
    const card = await mount({ hold_action: { action: 'expand' }, compact_events_to_show: 9 });
    const haCard = card.shadowRoot?.querySelector('ha-card') as HTMLElement & {
      setPointerCapture(id: number): void;
      hasPointerCapture(id: number): boolean;
      releasePointerCapture(id: number): void;
    };
    expect(haCard).toBeTruthy();

    const captured = new Set<number>();
    haCard.setPointerCapture = (id: number) => {
      captured.add(id);
    };
    haCard.hasPointerCapture = (id: number) => captured.has(id);
    haCard.releasePointerCapture = (id: number) => {
      captured.delete(id);
    };

    dispatchPointer(haCard, 'pointerdown', 16, 100, 100);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
    expect(card._holdTriggered).toBe(true);
    expect(card._holdIndicator).toBeTruthy();

    card._releasingPointerCapture = true;
    dispatchPointer(haCard, 'lostpointercapture', 16, 100, 100);

    expect(card._holdTriggered).toBe(true);
    expect(card._holdIndicator).toBeTruthy();
    expect(card._activePointerId).toBe(16);

    card._releasingPointerCapture = false;
  });
});

describe('host keyboard handling', () => {
  beforeEach(() => {
    handleAction.mockClear();
    document.body.innerHTML = '';
  });

  it.each(['Enter', ' '])('activates the card on %j', async (key) => {
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handleKeyDown({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent);

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it.each(['Enter', ' '])('does not activate on %j when tap_action is none', async (key) => {
    const card = await mount({ tap_action: { action: 'none' } });
    const preventDefault = vi.fn();

    card._handleKeyDown({ key, preventDefault } as unknown as KeyboardEvent);

    expect(handleAction).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('ignores other keys', async () => {
    // The negative control. Without it, a handler that fired on every keystroke would
    // pass both cases above.
    const card = await mount({ tap_action: { action: 'expand' }, compact_events_to_show: 9 });

    card._handleKeyDown({ key: 'a', preventDefault: vi.fn() } as unknown as KeyboardEvent);

    expect(handleAction).not.toHaveBeenCalled();
  });

  // The three cases below dispatch a real bubbling event rather than calling the handler,
  // because the thing under test is which element the keystroke started from — and the
  // direct-call cases above pass a synthetic object with neither target nor currentTarget,
  // so they are blind to it by construction.
  it('leaves Space to the scroll region it was aimed at', async () => {
    // The listener sits on <ha-card> and keydown bubbles, so before the guard this ran the
    // card's tap action instead of paging the scroller — the one affordance the tab stop
    // exists to provide.
    const card = await mount({
      view: 'grid',
      days_to_show: 7,
      tap_action: { action: 'more-info' },
      time_grid: { min_days_to_show: 7, min_days_fallback: 'cramp' },
    });
    // Too narrow for seven days at min_day_width, so the events area scrolls them sideways.
    card._handleWidthMeasured(300);
    await card.updateComplete;

    const region = card.shadowRoot?.querySelector<HTMLElement>('.content-container');
    expect(region).toBeTruthy();
    expect(region?.tabIndex).toBe(0);

    region?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(handleAction).not.toHaveBeenCalled();
  });

  it('still activates on Space aimed at the card itself', async () => {
    // The positive control for the case above: a guard that swallowed everything would
    // pass it while breaking the card's own keyboard activation.
    const card = await mount({
      view: 'grid',
      days_to_show: 7,
      tap_action: { action: 'more-info' },
      time_grid: { min_days_to_show: 7, min_days_fallback: 'cramp' },
    });

    const haCard = card.shadowRoot?.querySelector<HTMLElement>('ha-card');
    expect(haCard).toBeTruthy();

    haCard?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });
});

describe("the events area's own tab stop (backlog item 759)", () => {
  /**
   * Records the observers the card asks for, so a resize can be delivered by hand, but the one
   * fade's (`edge-fade.ts`), which watches the area whatever takes focus.
   */
  class RecordingResizeObserver {
    static instances: RecordingResizeObserver[] = [];
    readonly observed: Element[] = [];
    constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
      if (!/edge-fade/.test(new Error().stack ?? '')) RecordingResizeObserver.instances.push(this);
    }
    observe(target: Element): void {
      this.observed.push(target);
    }
    unobserve(): void {}
    disconnect(): void {
      this.observed.length = 0;
    }
  }
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    document.body.innerHTML = '';
    // Each case answers its own events, so none may come from an earlier case's cache.
    localStorage.clear();
    EventUtils.clearPageStore();
    RecordingResizeObserver.instances = [];
    globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    globalThis.ResizeObserver = originalResizeObserver;
  });

  /** A list card answering one event tomorrow, drawn and settled. */
  async function mountList(
    overrides: Record<string, unknown> = {},
    event: Record<string, unknown> = {},
  ): Promise<CardUnderTest> {
    const day = new Date();
    const at = (hour: number) =>
      new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, hour).toISOString();
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.setConfig(
      buildConfig({
        entities: ['calendar.anna'],
        view: 'list',
        // Days that are no buttons, or the area would never be without something to focus.
        day_tap_action: { action: 'none' },
        ...overrides,
      }),
    );
    card.hass = {
      states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
      locale: { language: 'en' },
      callApi: async () => [
        { summary: 'Dentist', start: { dateTime: at(9) }, end: { dateTime: at(10) }, ...event },
      ],
    };
    document.body.appendChild(card);
    await settle(card);
    expect(area(card).textContent).toContain('Dentist');
    return card;
  }

  async function settle(card: CardUnderTest): Promise<void> {
    for (let round = 0; round < 4; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      await card.updateComplete;
    }
  }

  const area = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;

  /** Lays the area out `content` px tall in `room` px, as a browser would report it. */
  function layOut(card: CardUnderTest, content: number, room: number): void {
    Object.defineProperties(area(card), {
      scrollHeight: { value: content, configurable: true },
      clientHeight: { value: room, configurable: true },
    });
  }

  const stop = (card: CardUnderTest) => {
    const element = area(card);
    return [
      element.getAttribute('tabindex'),
      element.getAttribute('role'),
      element.getAttribute('aria-label'),
    ];
  };

  const redraw = async (card: CardUnderTest) => {
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card);
  };

  it('gives an area that scrolls with nothing in it to focus a stop, named', async () => {
    // WebKit gives such a scroller no stop, so a keyboard could neither reach it nor scroll it.
    const card = await mountList({ event_tap_action: { action: 'none' } });
    expect(stop(card)).toEqual([null, 'region', 'List']);

    layOut(card, 600, 200);
    await redraw(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);

    // Named for the card's title where it has one.
    card.setConfig(
      buildConfig({
        entities: ['calendar.anna'],
        view: 'list',
        title: 'Family',
        event_tap_action: { action: 'none' },
        day_tap_action: { action: 'none' },
      }),
    );
    await settle(card);
    expect(stop(card)).toEqual(['0', 'region', 'Family']);

    // And gives it up once the area fits.
    layOut(card, 200, 200);
    await redraw(card);
    expect(stop(card)).toEqual([null, 'region', 'Family']);
  });

  it('takes no stop where the events take focus, and one once their tap is gone', async () => {
    // Each event is a stop of its own, and the arrows scroll the area from there, so the area
    // taking one too would be a stop that does nothing.
    const card = await mountList();
    layOut(card, 600, 200);
    await redraw(card);
    expect(area(card).querySelector('.event-button[tabindex="0"]')).not.toBeNull();
    expect(stop(card)).toEqual([null, 'region', 'List']);

    card.setConfig(
      buildConfig({
        entities: ['calendar.anna'],
        view: 'list',
        event_tap_action: { action: 'none' },
        day_tap_action: { action: 'none' },
      }),
    );
    await settle(card);
    expect(area(card).querySelector('[tabindex="0"]')).toBeNull();
    expect(stop(card)).toEqual(['0', 'region', 'List']);
  });

  it("moves the card's tap to a control of its own once the area takes a stop", async () => {
    // A focusable group inside a card that is itself a button is a control inside a control.
    const card = await mountList({
      event_tap_action: { action: 'none' },
      tap_action: { action: 'more-info' },
    });
    const haCard = () => card.shadowRoot!.querySelector('ha-card')!;
    expect(haCard().getAttribute('role')).toBe('button');

    layOut(card, 600, 200);
    await redraw(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);
    expect(haCard().hasAttribute('role')).toBe(false);
    expect(card.shadowRoot!.querySelector('.card-tap-control')).not.toBeNull();
  });

  it('keeps a stop that holds focus until focus leaves it', async () => {
    // Taken away under the keyboard, the stop would drop focus to the page mid-scroll.
    const card = await mountList({ event_tap_action: { action: 'none' } });
    layOut(card, 600, 200);
    await redraw(card);
    area(card).focus();
    expect(card.shadowRoot!.activeElement).toBe(area(card));

    layOut(card, 200, 200);
    await redraw(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);
    expect(card.shadowRoot!.activeElement).toBe(area(card));

    area(card).blur();
    await settle(card);
    expect(stop(card)).toEqual([null, 'region', 'List']);
  });

  it('takes a stop where the area holds only links, which Safari tabs past', async () => {
    const card = await mountList(
      { event_tap_action: { action: 'none' }, show_description: true, open_links: true },
      { description: 'Directions: https://example.com/clinic' },
    );
    expect(area(card).querySelector('a[href]')).not.toBeNull();
    layOut(card, 600, 200);
    await redraw(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);
  });

  it('reads the area again as the card resizes, with nothing else redrawing it', async () => {
    const card = await mountList({ event_tap_action: { action: 'none' } });
    const observer = RecordingResizeObserver.instances.find(({ observed }) =>
      observed.includes(card),
    )!;

    layOut(card, 600, 200);
    observer.callback([{ contentRect: { width: 400 } }]);
    await settle(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);

    layOut(card, 200, 200);
    observer.callback([{ contentRect: { width: 400 } }]);
    await settle(card);
    expect(stop(card)).toEqual([null, 'region', 'List']);
  });

  it('reads the area again as what it draws grows, as a late font makes it', async () => {
    // No update and no resize of the card: only the area's own observer sees this.
    const card = await mountList({ event_tap_action: { action: 'none' } });
    const watch = RecordingResizeObserver.instances.find(({ observed }) =>
      observed.includes(area(card)),
    )!;
    expect(watch.observed.slice(1)).toEqual([...area(card).children]);

    layOut(card, 600, 200);
    watch.callback([]);
    await settle(card);
    expect(stop(card)).toEqual(['0', 'region', 'List']);
  });

  it('watches nothing where the events take focus', async () => {
    const card = await mountList();
    expect(
      RecordingResizeObserver.instances.some(({ observed }) => observed.includes(area(card))),
    ).toBe(false);
  });
});

describe('host handleAction labeling', () => {
  beforeEach(() => {
    handleAction.mockClear();
    document.body.innerHTML = '';
  });

  it('labels the configured hold action as a hold and the tap action as a tap', async () => {
    const card = await mount({
      tap_action: { action: 'expand' },
      hold_action: { action: 'more-info' },
    });

    card.handleAction((card as unknown as { config: { hold_action: unknown } }).config.hold_action);
    expect(handleAction.mock.calls[0][2]).toBe('hold');

    card.handleAction((card as unknown as { config: { tap_action: unknown } }).config.tap_action);
    expect(handleAction.mock.calls[1][2]).toBe('tap');
  });
});
