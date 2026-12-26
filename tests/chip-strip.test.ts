/**
 * The strip the legend's chips scroll in (`rendering/chip-strip.ts`): its fades, the vertical
 * wheel, a mouse drag that toggles nothing, and keyboard focus kept clear of the fade.
 *
 * happy-dom lays nothing out and never scrolls, so each strip here reports the geometry a browser
 * would through stubbed `scrollWidth` and `clientWidth`, and keeps `scrollLeft` within its range
 * as a browser clamps it. How the card draws the strip and binds these is in `legend.test.ts`;
 * the strip itself was checked in Chromium and WebKit.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChipStrip, syncStripEdges } from '../src/rendering/chip-strip';

afterEach(() => {
  document.body.innerHTML = '';
});

/** A strip of ten chips, 300px wide, whose chips run 600px: it scrolls 300px. */
function strip(direction: 'ltr' | 'rtl' = 'ltr'): HTMLElement {
  const lane = document.createElement('div');
  lane.className = 'toolbar-legend scrolls';
  lane.dir = direction;
  lane.style.direction = direction;
  lane.innerHTML = `<div class="legend-chips">${Array.from(
    { length: 10 },
    (_unused, index) => `<button class="legend-chip" data-calendar="calendar.c${index}"></button>`,
  ).join('')}</div>`;
  let position = 0;
  Object.defineProperties(lane, {
    scrollWidth: { get: () => 600 },
    clientWidth: { get: () => 300 },
    scrollLeft: {
      get: () => position,
      // Browsers clamp to the range: 0 to 300, or 0 to -300 mirrored.
      set: (value: number) => {
        position =
          direction === 'rtl'
            ? Math.min(0, Math.max(-300, value))
            : Math.min(300, Math.max(0, value));
      },
    },
  });
  document.body.append(lane);
  return lane;
}

/** Bind a strip's listeners as the legend's template does. */
function bind(lane: HTMLElement, chips = new ChipStrip()): ChipStrip {
  lane.addEventListener('pointerdown', chips.pointerdown);
  lane.addEventListener('pointermove', chips.pointermove);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    lane.addEventListener(type, chips.pointerend as EventListener);
  }
  lane.addEventListener('wheel', chips.wheel.handleEvent as EventListener, { passive: false });
  lane.addEventListener('scroll', chips.scroll.handleEvent, { passive: true });
  lane.addEventListener('focusin', chips.focusin);
  lane
    .querySelector('.legend-chips')!
    .addEventListener('click', chips.click.handleEvent as EventListener, { capture: true });
  return chips;
}

function edges(lane: HTMLElement): string {
  return `${lane.hasAttribute('data-left') ? 'left' : '-'} ${lane.hasAttribute('data-right') ? 'right' : '-'}`;
}

function wheel(target: Element, init: WheelEventInit): WheelEvent {
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
  // happy-dom's WheelEvent takes no modifier keys from its init.
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey'] as const) {
    Object.defineProperty(event, key, { value: init[key] === true });
  }
  target.dispatchEvent(event);
  return event;
}

function pointer(
  target: Element,
  type: string,
  clientX: number,
  init: Record<string, unknown> = {},
) {
  const event = new Event(type, { bubbles: true, composed: true, cancelable: true });
  Object.defineProperties(event, {
    pointerId: { value: 7 },
    button: { value: 0 },
    isPrimary: { value: true },
    pointerType: { value: 'mouse' },
    clientX: { value: clientX },
    clientY: { value: 10 },
    ...Object.fromEntries(Object.entries(init).map(([key, value]) => [key, { value }])),
  });
  target.dispatchEvent(event);
}

function click(target: HTMLElement, detail: number, pointerId = 7): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  target.dispatchEvent(event);
  return event;
}

describe('the strip marks a side with more chips beyond it', () => {
  it('fades the end at the start, both in the middle, the start at the end', () => {
    const lane = strip();
    const seen = [0, 150, 300].map((at) => {
      lane.scrollLeft = at;
      syncStripEdges(lane);
      return edges(lane);
    });
    expect(seen).toEqual(['- right', 'left right', 'left -']);
  });

  it('allows a pixel at either end, where Chromium settles a mirrored strip', () => {
    const lane = strip();
    lane.scrollLeft = 299;
    syncStripEdges(lane);
    expect(edges(lane)).toBe('left -');
    lane.scrollLeft = 1;
    syncStripEdges(lane);
    expect(edges(lane)).toBe('- right');
  });

  it('mirrors in a right-to-left strip', () => {
    const lane = strip('rtl');
    const seen = [0, -150, -299].map((at) => {
      lane.scrollLeft = at;
      syncStripEdges(lane);
      return edges(lane);
    });
    expect(seen).toEqual(['left -', 'left right', '- right']);
  });

  it('clears both from chips that fit', () => {
    const lane = strip();
    lane.scrollLeft = 150;
    syncStripEdges(lane);
    lane.classList.remove('scrolls');
    syncStripEdges(lane);
    expect(lane.hasAttribute('data-left') || lane.hasAttribute('data-right')).toBe(false);
  });

  it('follows the strip as it scrolls', () => {
    const lane = strip();
    bind(lane);
    lane.scrollLeft = 300;
    lane.dispatchEvent(new Event('scroll'));
    expect(edges(lane)).toBe('left -');
  });
});

describe('the vertical wheel', () => {
  it('scrolls the strip sideways in reading order, and keeps the page still', () => {
    const lane = strip();
    bind(lane);
    const event = wheel(lane.querySelector('.legend-chip')!, { deltaY: 100 });
    expect(lane.scrollLeft).toBe(100);
    expect(event.defaultPrevented).toBe(true);
    // Lines and pages, as a mouse wheel may report them.
    wheel(lane, { deltaY: -2, deltaMode: 1 });
    expect(lane.scrollLeft).toBe(68);
  });

  it('scrolls a mirrored strip toward its end', () => {
    const lane = strip('rtl');
    bind(lane);
    wheel(lane, { deltaY: 100 });
    expect(lane.scrollLeft).toBe(-100);
  });

  it('passes to the page at either end', () => {
    const lane = strip();
    bind(lane);
    expect(wheel(lane, { deltaY: -100 }).defaultPrevented).toBe(false);
    lane.scrollLeft = 300;
    expect(wheel(lane, { deltaY: 100 }).defaultPrevented).toBe(false);
    expect(wheel(lane, { deltaY: -100 }).defaultPrevented).toBe(true);
  });

  it("leaves a trackpad's sideways input, a zoom and a shifted wheel to the browser", () => {
    const lane = strip();
    bind(lane);
    for (const init of [
      { deltaX: 40, deltaY: 10 },
      { deltaY: 100, ctrlKey: true },
      { deltaY: 100, metaKey: true },
      { deltaY: 100, shiftKey: true },
    ]) {
      expect(wheel(lane, init).defaultPrevented, JSON.stringify(init)).toBe(false);
    }
    expect(lane.scrollLeft).toBe(0);
  });
});

describe('a mouse drag', () => {
  it('scrolls the strip, and the click it ends with toggles nothing', () => {
    const lane = strip();
    bind(lane);
    const chip = lane.querySelectorAll<HTMLElement>('.legend-chip')[3];
    const toggled = vi.fn();
    chip.addEventListener('click', toggled);
    chip.setPointerCapture = vi.fn();
    chip.hasPointerCapture = vi.fn(() => true);
    chip.releasePointerCapture = vi.fn();

    pointer(chip, 'pointerdown', 200);
    expect(chip.setPointerCapture).toHaveBeenCalledWith(7);
    pointer(chip, 'pointermove', 196);
    // Within the slop: still a press.
    expect(lane.scrollLeft).toBe(0);
    expect(lane.hasAttribute('data-dragging')).toBe(false);
    pointer(chip, 'pointermove', 80);
    expect(lane.scrollLeft).toBe(120);
    expect(lane.hasAttribute('data-dragging')).toBe(true);
    // Back near where it began, it stays a drag.
    pointer(chip, 'pointermove', 198);
    expect(lane.scrollLeft).toBe(2);
    pointer(chip, 'pointerup', 198);
    expect(lane.hasAttribute('data-dragging')).toBe(false);
    expect(chip.releasePointerCapture).toHaveBeenCalledWith(7);

    expect(click(chip, 1).defaultPrevented).toBe(true);
    expect(toggled).not.toHaveBeenCalled();
    // The next click is a click.
    click(chip, 1);
    expect(toggled).toHaveBeenCalledTimes(1);
  });

  it('never swallows a click from a key, nor a press that never moved', () => {
    const lane = strip();
    bind(lane);
    const chip = lane.querySelector<HTMLElement>('.legend-chip')!;
    const toggled = vi.fn();
    chip.addEventListener('click', toggled);

    pointer(chip, 'pointerdown', 100);
    pointer(chip, 'pointermove', 20);
    pointer(chip, 'pointerup', 20);
    // A key's click, detail 0, arrives first: it goes through, and the drag's is still swallowed.
    click(chip, 0);
    expect(toggled).toHaveBeenCalledTimes(1);
    click(chip, 1);
    expect(toggled).toHaveBeenCalledTimes(1);

    pointer(chip, 'pointerdown', 100);
    pointer(chip, 'pointerup', 100);
    click(chip, 1);
    expect(toggled).toHaveBeenCalledTimes(2);
  });

  it('blocks nothing after a canceled drag, which makes no click', () => {
    const lane = strip();
    bind(lane);
    const chip = lane.querySelector<HTMLElement>('.legend-chip')!;
    const toggled = vi.fn();
    chip.addEventListener('click', toggled);
    pointer(chip, 'pointerdown', 100);
    pointer(chip, 'pointermove', 20);
    pointer(chip, 'pointercancel', 20);
    click(chip, 1);
    expect(toggled).toHaveBeenCalledTimes(1);
  });

  it('leaves touch and pen to the browser, and keeps every press from the card', () => {
    const lane = strip();
    bind(lane);
    const card = vi.fn();
    document.body.addEventListener('pointerdown', card);
    const chip = lane.querySelector<HTMLElement>('.legend-chip')!;
    for (const pointerType of ['touch', 'pen']) {
      pointer(chip, 'pointerdown', 100, { pointerType });
      pointer(chip, 'pointermove', 20, { pointerType });
      expect(lane.scrollLeft, pointerType).toBe(0);
    }
    pointer(chip, 'pointerdown', 100);
    expect(card).not.toHaveBeenCalled();
  });
});

describe('keyboard focus', () => {
  it('scrolls a chip focused from the keyboard clear of the fade, at once', () => {
    const lane = strip();
    bind(lane);
    const chip = lane.querySelectorAll<HTMLElement>('.legend-chip')[8];
    chip.scrollIntoView = vi.fn();
    vi.spyOn(chip, 'matches').mockImplementation((selector) => selector === ':focus-visible');
    chip.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(chip.scrollIntoView).toHaveBeenCalledWith({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    });
  });

  it('leaves a chip a pointer focused where it is', () => {
    const lane = strip();
    bind(lane);
    const chip = lane.querySelectorAll<HTMLElement>('.legend-chip')[8];
    chip.scrollIntoView = vi.fn();
    vi.spyOn(chip, 'matches').mockReturnValue(false);
    chip.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(chip.scrollIntoView).not.toHaveBeenCalled();
  });
});
