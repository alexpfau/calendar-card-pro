/**
 * Whether a row's controls fit on one line of it, as the action row asks before it folds any, and
 * how wide a row's parts are, as the heading row and the filter's chips do: read
 * as drawn, and as laid out while the full-size window around the card still grows. happy-dom lays
 * nothing out, so each element is given its boxes.
 */

import { describe, expect, it } from 'vitest';

import { overflowsLine, widthsIn } from '../src/utils/row-fit';

type Laid = [left: number, top: number, width: number, height: number];

/** An element laid out in its parent, drawn at a scale from the window's corner. */
function place(element: HTMLElement, laid: Laid, scale: number): HTMLElement {
  const [left, top, width, height] = laid;
  const set = (name: string, value: unknown) =>
    Object.defineProperty(element, name, { configurable: true, get: () => value });
  set('offsetLeft', left);
  set('offsetTop', top);
  set('offsetWidth', Math.round(width));
  set('offsetHeight', Math.round(height));
  set('offsetParent', element.parentElement);
  element.getBoundingClientRect = () => new DOMRect(...(laid.map((n) => n * scale) as Laid));
  return element;
}

/**
 * A row 358px wide at 16px in its card, and its controls.
 *
 * @param controls - Where each is laid out, from the card's corner
 * @param rowScale - The scale the row is read at
 * @param controlScale - The scale its controls are, read a moment later
 */
function fits(controls: Laid[], rowScale = 1, controlScale = rowScale): boolean {
  const card = document.createElement('div');
  const row = card.appendChild(document.createElement('div'));
  place(row, [16, 0, 358, 36], rowScale);
  const drawn = controls.map((laid) => {
    const control = place(row.appendChild(document.createElement('button')), laid, controlScale);
    // Its offsets are from the card, as in a row that is not positioned.
    Object.defineProperty(control, 'offsetParent', { get: () => card });
    return control;
  });
  return !overflowsLine(row, drawn);
}

const FIRST: Laid = [16, 0, 36, 36];
const LAST: Laid = [338, 0, 36, 36];

describe('a row at the size it was laid out at', () => {
  it('fits up to half a pixel past its edge, on one line', () => {
    expect(fits([FIRST, LAST])).toBe(true);
    expect(fits([FIRST, [338.4, 0, 36, 36]])).toBe(true);
    expect(fits([FIRST, [339, 0, 36, 36]])).toBe(false);
    expect(fits([[15, 0, 36, 36], LAST])).toBe(false);
    expect(fits([FIRST, [16, 44, 36, 36]])).toBe(false);
  });

  it('is no answer where nothing is laid out', () => {
    expect(fits([])).toBe(true);
    expect(fits([[0, 0, 0, 0]])).toBe(true);
    expect(fits([FIRST, [900, 0, 36, 36]], 0)).toBe(true);
  });
});

describe('a row in a window still growing', () => {
  it('is read as laid out, though its controls are read a step further on', () => {
    // At 0.6 the row ends at 224.4; at 0.62 its last control does at 231.9.
    expect(fits([FIRST, LAST], 0.6, 0.62)).toBe(true);
    expect(fits([FIRST, LAST], 0.1, 0.5)).toBe(true);
  });

  it('still does not fit where it was laid out too wide, or on two lines', () => {
    expect(fits([FIRST, [342, 0, 36, 36]], 0.6, 0.58)).toBe(false);
    expect(fits([FIRST, [16, 44, 36, 36]], 0.1)).toBe(false);
  });
});

describe('the widths in a row', () => {
  /** A part 100.5px wide, 10px of it padding, read at a scale of its own a moment after its row. */
  function width(rowScale: number, partScale: number, style: string): number {
    const row = document.body.appendChild(document.createElement('div'));
    place(row, [0, 0, 358, 36], rowScale);
    const part = place(
      row.appendChild(document.createElement('div')),
      [0, 0, 100.5, 36],
      partScale,
    );
    part.style.cssText = style;
    const read = widthsIn(row)(part);
    row.remove();
    return read;
  }

  it('are as drawn at the size it was laid out at', () => {
    expect(width(1, 1, 'width: 7px')).toBe(100.5);
  });

  it('are as laid out while it grows, whatever a part is drawn at by then', () => {
    expect(width(0.6, 0.62, 'box-sizing: border-box; width: 100.5px; padding: 0 5px')).toBe(100.5);
    expect(width(0.6, 0.62, 'box-sizing: content-box; width: 90.5px; padding: 0 5px')).toBe(100.5);
  });

  it('are the ones drawn, scaled back, where a part has no width of its own to read', () => {
    expect(width(0.5, 0.5, 'width: auto')).toBeCloseTo(100.5, 5);
  });
});
