/**
 * Where a box's text lays out along the inline axis (`src/utils/content-box.ts`).
 *
 * The boxes that cut their text at their inline edges keep room there, padding given back by a
 * negative margin ("Marks above and below the line" in styles.ts), so their border box is wider
 * than the space their text has. The fitters read these instead; this pins what they read.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { inlineContentBox, inlineContentWidth, ownSize } from '../src/utils/content-box';

afterEach(() => document.body.replaceChildren());

function box(style: string, rect: DOMRect): HTMLElement {
  const element = document.createElement('div');
  element.style.cssText = style;
  element.getBoundingClientRect = () => rect;
  document.body.append(element);
  return element;
}

describe('inlineContentBox', () => {
  it('returns a box with no inline padding or border as it was read', () => {
    const rect = new DOMRect(10, 20, 100, 16);
    expect(inlineContentBox(box('', rect))).toBe(rect);
  });

  it('brings both inline sides in by the padding and the border, and keeps the block axis', () => {
    const element = box(
      'width: 100px; padding: 3px 2px 5px 1.75px; border-left: 1px solid; border-right: 0',
      new DOMRect(8.25, 20, 104.75, 16),
    );
    const content = inlineContentBox(element);
    expect([content.left, content.right, content.top, content.height]).toEqual([11, 111, 20, 16]);
  });

  it("reads a scaled card in the page's pixels", () => {
    // 100px of content and 2px either side drawn at twice the size, as a scaled ancestor does.
    const element = box('width: 100px; padding: 0 2px', new DOMRect(0, 0, 208, 32));
    const content = inlineContentBox(element);
    expect([content.left, content.width]).toEqual([4, 200]);
  });

  it('takes the rectangle a caller has read already', () => {
    const element = box('width: 100px; padding: 0 2px', new DOMRect(0, 0, 1, 1));
    expect(inlineContentBox(element, new DOMRect(50, 0, 104, 10)).left).toBe(52);
  });
});

describe('inlineContentWidth', () => {
  it('is clientWidth less the inline padding, as the fits were tuned to read it', () => {
    // Whole pixels on purpose: 100.4px of content with a 2px room either side reports 104, and
    // 100 is what clientWidth read for the same box with no room. Read to the fraction, a fit
    // whose threshold lies inside that rounding decides differently.
    const element = box('width: 100.4px; padding: 0 2px', new DOMRect());
    Object.defineProperty(element, 'clientWidth', { value: 104 });
    expect(inlineContentWidth(element)).toBe(100);
  });

  it('takes off the padding at each side, whatever the box-sizing, and no border', () => {
    // clientWidth already leaves the border out.
    const element = box(
      'box-sizing: border-box; width: 106px; padding: 0 1px 0 2px; border: 0 solid; border-left-width: 1px',
      new DOMRect(),
    );
    Object.defineProperty(element, 'clientWidth', { value: 105 });
    expect(inlineContentWidth(element)).toBe(102);
  });
});

describe('ownSize', () => {
  it('keeps the fractions, in the box’s own pixels', () => {
    const style = 'box-sizing: border-box; width: 300.5px';
    expect(ownSize(box(style, new DOMRect(0, 0, 300.5, 34.59)))).toEqual({
      width: 300.5,
      height: 34.59,
    });
    // At half its size, as while the full-size card grows.
    expect(ownSize(box(style, new DOMRect(0, 0, 150.25, 17.295))).height).toBeCloseTo(34.59);
    expect(ownSize(null)).toEqual({ width: 0, height: 0 });
  });
});
