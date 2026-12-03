/**
 * A sheet, the form a panel takes on a narrow screen, closes when its grabber or head is dragged
 * down far enough (`_onSheetDown` in `src/rendering/popover-shell.ts`), and snaps back when it is
 * let go short of that. Only the grabber and a head marked `data-sheet-drag` drag, so the content
 * keeps scrolling as it did. Driven with pointer events through the search panel, one of the
 * three panels that share the shell; happy-dom lays nothing out, so the panel's height is given.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Types from '../src/config/types';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import * as Search from '../src/utils/search';

type Panel = HTMLElement & {
  hass?: Types.Hass;
  showDialog(params: SearchPanelParams): void;
  closeDialog(): boolean;
  readonly updateComplete: Promise<boolean>;
};

const originalWidth = window.innerWidth;

function viewport(width: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
}

/** Opens the search panel, a sheet below 600px wide, with a panel 400px tall. */
async function open(width = 390) {
  viewport(width);
  const closed = vi.fn();
  const el = document.createElement(SEARCH_PANEL_TAG) as Panel;
  el.hass = { localize: () => '' } as unknown as Types.Hass;
  el.addEventListener('dialog-closed', closed);
  el.showDialog({
    source: {
      rows: [],
      loading: false,
      failed: [],
      find: () => Search.findRows([], '', 'en', 0),
      attach: () => () => undefined,
      pick: () => undefined,
    },
    anchor: undefined,
    hang: 'left',
    dark: false,
    language: 'en',
    pastOpacity: 0.6,
  } as unknown as SearchPanelParams);
  document.body.appendChild(el);
  await el.updateComplete;
  await el.updateComplete;
  const root = el.shadowRoot!;
  const panel = root.querySelector<HTMLElement>('.panel')!;
  panel.getBoundingClientRect = () => ({ height: 400, width: 390 }) as DOMRect;
  return { el, root, panel, closed };
}

/** A pointer event of the touch the test drives, as the browser sends it. */
function pointer(type: string, target: EventTarget, y: number, init: PointerEventInit = {}) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: 100,
      clientY: y,
      ...init,
    }),
  );
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  viewport(originalWidth);
});

describe('dragging a sheet down', () => {
  it('closes it when the grabber is let go far enough down', async () => {
    const { root, panel, closed } = await open();
    const grabber = root.querySelector('.grabber')!;

    pointer('pointerdown', grabber, 100);
    pointer('pointermove', window, 160);
    expect(panel.style.transform).toBe('translateY(60px)');
    expect(closed).not.toHaveBeenCalled();
    pointer('pointermove', window, 230);
    pointer('pointerup', window, 230);

    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('snaps back when it is let go short of that, and stays open', async () => {
    const { root, panel, closed } = await open();
    const dialog = root.querySelector('dialog')!;

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    pointer('pointermove', window, 140);
    pointer('pointerup', window, 140);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it('closes from a short way when the finger flicks', async () => {
    const { root, closed } = await open();

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    vi.advanceTimersByTime(20);
    pointer('pointermove', window, 140);
    pointer('pointerup', window, 140);

    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('snaps back when the browser takes the gesture over', async () => {
    const { root, panel, closed } = await open();

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    pointer('pointermove', window, 300);
    pointer('pointercancel', window, 300);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
  });

  it('never moves up, and treats a small movement as a press', async () => {
    const { root, panel, closed } = await open();
    const grabber = root.querySelector('.grabber')!;

    pointer('pointerdown', grabber, 100);
    pointer('pointermove', window, 70);
    expect(panel.style.transform).toBe('translateY(0px)');
    pointer('pointerup', window, 70);
    pointer('pointerdown', grabber, 100);
    pointer('pointermove', window, 103);
    pointer('pointerup', window, 103);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
  });

  it('leaves the content to scroll: a drag that starts in it moves nothing', async () => {
    const { root, panel, closed } = await open();

    pointer('pointerdown', root.querySelector('.results')!, 100);
    pointer('pointermove', window, 400);
    pointer('pointerup', window, 400);
    pointer('pointerdown', root.querySelector('input')!, 100);
    pointer('pointermove', window, 400);
    pointer('pointerup', window, 400);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
  });

  it('is only a sheet’s: a popover on a wide screen has no grabber to drag', async () => {
    const { root, closed } = await open(1024);

    expect(root.querySelector('.grabber')).toBeNull();
    pointer('pointerdown', root.querySelector('.panel')!, 100);
    pointer('pointermove', window, 400);
    pointer('pointerup', window, 400);

    expect(closed).not.toHaveBeenCalled();
  });

  it('gives the gesture to the drag in a sheet only, not to the browser’s scrolling', async () => {
    // happy-dom applies no stylesheet, so the rules are read from the shell's own. A popover has
    // no handle, and its head keeps the browser's pinch-zoom.
    const { shellStyles } = await import('../src/rendering/popover-shell');
    const selectors = [
      ...shellStyles.cssText.matchAll(/([^{}]+)\{[^{}]*touch-action:\s*none/g),
    ].flatMap((match) => match[1].split(',').map((selector) => selector.trim()));
    expect(selectors).toEqual(['.sheet .grabber', '.sheet [data-sheet-drag]']);
  });

  it('ends a drag when the sheet starts closing, so the finger moves nothing opened next', async () => {
    const { el, root, panel, closed } = await open();

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    pointer('pointermove', window, 160);
    el.closeDialog();
    expect(closed).toHaveBeenCalledTimes(1);
    pointer('pointermove', window, 400);
    pointer('pointerup', window, 400);

    expect(panel.style.transform).toBe('');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('ends a drag when the finger loses its capture', async () => {
    const { root, panel, closed } = await open();

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    pointer('pointermove', window, 160);
    pointer('lostpointercapture', window, 160);
    pointer('pointermove', window, 400);
    pointer('pointerup', window, 400);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
  });

  it('counts a flick by its speed at the end: held still, a short pull is only a pull', async () => {
    const { root, panel, closed } = await open();

    pointer('pointerdown', root.querySelector('.grabber')!, 100);
    vi.advanceTimersByTime(20);
    pointer('pointermove', window, 140);
    vi.advanceTimersByTime(600);
    pointer('pointerup', window, 140);

    expect(panel.style.transform).toBe('');
    expect(closed).not.toHaveBeenCalled();
  });
});
