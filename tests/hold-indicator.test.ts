/**
 * The hold indicator is the only visual feedback a user gets while holding the
 * card, and it lives outside the shadow root: `createHoldIndicator` appends a
 * bare div straight to `document.body`. That put it outside the reach of every
 * DOM snapshot and every custom-property test, and a mutation sweep confirmed
 * it — eight separate breakages, including ignoring the configured accent color
 * entirely, all left the full suite green.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import * as Constants from '../src/config/constants';
import { createHoldIndicator, removeHoldIndicator } from '../src/interaction/feedback';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));

function pointer(overrides: Partial<PointerEvent> = {}): PointerEvent {
  // page* and client* intentionally disagree so a regression to page
  // coordinates cannot hide behind equal numbers.
  return {
    clientX: 120,
    clientY: 340,
    pageX: 120 + 400,
    pageY: 340 + 400,
    pointerType: 'mouse',
    ...overrides,
  } as PointerEvent;
}

describe('the hold indicator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('is attached to the document so it can be seen at all', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.parentNode).toBe(document.body);
    expect(document.body.contains(indicator)).toBe(true);
  });

  it('is painted in the configured accent color, not a fixed one', () => {
    const custom = createHoldIndicator(pointer(), buildConfig({ accent_color: '#ff0000' }));
    const other = createHoldIndicator(pointer(), buildConfig({ accent_color: '#00ff00' }));

    expect(custom.style.backgroundColor).toBe('#ff0000');
    expect(other.style.backgroundColor).toBe('#00ff00');
    expect(custom.style.backgroundColor).not.toBe(other.style.backgroundColor);
  });

  it('is translucent rather than a solid disc over the card', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.style.opacity).toBe(String(Constants.UI.HOLD_INDICATOR_OPACITY));
    expect(Number(indicator.style.opacity)).toBeGreaterThan(0);
    expect(Number(indicator.style.opacity)).toBeLessThan(1);
  });

  it('is fixed to the viewport, so a scrolled page still draws under the finger', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.style.position).toBe('fixed');
  });

  it('is drawn at client coordinates, not page coordinates', () => {
    const scrolled = pointer({ clientX: 120, clientY: 340, pageX: 520, pageY: 740 });
    const here = createHoldIndicator(scrolled, buildConfig());
    const there = createHoldIndicator(
      pointer({ clientX: 900, clientY: 15, pageX: 1300, pageY: 415 }),
      buildConfig(),
    );

    expect(here.style.left).toBe('120px');
    expect(here.style.top).toBe('340px');
    expect(there.style.left).toBe('900px');
    expect(there.style.top).toBe('15px');
    // The page values differ by a typical dashboard scroll; using them would
    // place the disc hundreds of pixels off the finger.
    expect(here.style.left).not.toBe(`${scrolled.pageX}px`);
    expect(here.style.top).not.toBe(`${scrolled.pageY}px`);
  });

  it.each([
    ['touch', Constants.UI.HOLD_INDICATOR.TOUCH_SIZE],
    ['mouse', Constants.UI.HOLD_INDICATOR.POINTER_SIZE],
    ['pen', Constants.UI.HOLD_INDICATOR.POINTER_SIZE],
  ])('sizes itself for a %s pointer', (pointerType, expected) => {
    const indicator = createHoldIndicator(pointer({ pointerType }), buildConfig());
    expect(indicator.style.width).toBe(`${expected}px`);
    expect(indicator.style.height).toBe(`${expected}px`);
  });

  it('gives a finger a larger target than a mouse cursor', () => {
    expect(Constants.UI.HOLD_INDICATOR.TOUCH_SIZE).toBeGreaterThan(
      Constants.UI.HOLD_INDICATOR.POINTER_SIZE,
    );
  });

  it('never intercepts the clicks it is drawn on top of', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.style.pointerEvents).toBe('none');
  });

  it('grows into view instead of appearing at full size', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.style.transform).toContain('scale(0)');

    vi.advanceTimersByTime(50);
    expect(indicator.style.transform).toContain('scale(1)');
  });

  it('fades out and is then removed from the document', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(document.body.contains(indicator)).toBe(true);

    removeHoldIndicator(indicator);
    expect(indicator.style.opacity).toBe('0');
    expect(document.body.contains(indicator)).toBe(true);

    vi.advanceTimersByTime(Constants.TIMING.HOLD_INDICATOR_FADEOUT + 10);
    expect(document.body.contains(indicator)).toBe(false);
  });

  it("draws in the card's shipped accent where accent_color is home-assistant", () => {
    const indicator = createHoldIndicator(
      pointer(),
      buildConfig({ accent_color: 'home-assistant' }),
    );
    const shipped = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.style.backgroundColor).not.toBe('');
    expect(indicator.style.backgroundColor).toBe(shipped.style.backgroundColor);
  });

  /**
   * Gives elements popovers as a browser does, as far as the hold circle reads them: showing one
   * opens it, unless `opens` says it does not, as a canceled `beforetoggle` leaves it.
   */
  function withPopovers(opens: boolean, run: (show: ReturnType<typeof vi.fn>) => void): void {
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const matches = Element.prototype.matches;
    const open = new WeakSet<Element>();
    const show = vi.fn(function (this: Element) {
      if (opens) open.add(this);
    });
    Object.defineProperty(proto, 'showPopover', { value: show, configurable: true });
    Element.prototype.matches = function (this: Element, selector: string) {
      return selector === ':popover-open' ? open.has(this) : matches.call(this, selector);
    } as Element['matches'];
    try {
      run(show);
    } finally {
      delete proto.showPopover;
      Element.prototype.matches = matches;
    }
  }

  it('goes on top of the page, a modal included, where the browser has popovers', () => {
    withPopovers(true, (show) => {
      const indicator = createHoldIndicator(pointer(), buildConfig());
      expect(show).toHaveBeenCalledTimes(1);
      expect(indicator.getAttribute('popover')).toBe('manual');
      // The box and inset a popover is given are taken back, so it stays where the press is.
      expect(indicator.style.margin).toBe('0px');
      expect(indicator.style.left).toBe(`${pointer().clientX}px`);
      expect(indicator.style.right).toBe('auto');
    });
  });

  it('is no popover where showing it did not open it, which would draw nothing', () => {
    withPopovers(false, () => {
      const indicator = createHoldIndicator(pointer(), buildConfig());
      expect(indicator.hasAttribute('popover')).toBe(false);
    });
  });

  it('is drawn in the dialog the card is in, where the browser has no popovers', () => {
    const dialog = document.createElement('dialog');
    const host = document.createElement('div');
    const card = document.createElement('ha-card');
    host.attachShadow({ mode: 'open' }).appendChild(card);
    dialog.appendChild(host);
    document.body.appendChild(dialog);
    dialog.setAttribute('open', '');
    try {
      const indicator = createHoldIndicator(pointer(), buildConfig(), card);
      expect(indicator.parentElement).toBe(dialog);
    } finally {
      dialog.remove();
    }
  });

  it("takes the card's accent as the card resolves it, in its own theme", () => {
    const card = document.createElement('ha-card');
    card.style.setProperty('--ha-ripple-hover-color', 'rgb(76, 175, 80)');
    document.body.appendChild(card);
    try {
      const indicator = createHoldIndicator(
        pointer(),
        buildConfig({ accent_color: 'home-assistant' }),
        card,
      );
      expect(indicator.style.backgroundColor).toBe('rgb(76, 175, 80)');
    } finally {
      card.remove();
    }
  });

  it('stays on the page where the browser has no popovers', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    expect(indicator.hasAttribute('popover')).toBe(false);
    expect(indicator.parentElement).toBe(document.body);
  });

  it('appears at full size and goes at once with press_animation off', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig({ press_animation: false }));
    expect(indicator.style.transform).toContain('scale(1)');
    expect(indicator.style.transition).toBe('');

    removeHoldIndicator(indicator);
    expect(document.body.contains(indicator)).toBe(false);
  });

  it('does not throw when asked to remove an indicator that is already gone', () => {
    const indicator = createHoldIndicator(pointer(), buildConfig());
    indicator.remove();

    expect(() => {
      removeHoldIndicator(indicator);
      vi.advanceTimersByTime(Constants.TIMING.HOLD_INDICATOR_FADEOUT + 10);
    }).not.toThrow();
  });
});
