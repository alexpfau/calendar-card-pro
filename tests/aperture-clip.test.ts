import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApertureCopy, capturePaint } from '../src/rendering/aperture-copy';

/**
 * Captures one piece inside a clipping ancestor styled `holder`, and returns the shell that stands
 * for that ancestor in the copy, beside the copy of each piece in the order they were laid in.
 */
function capture(holder: string, pieces: string[] = ['.piece']) {
  const card = document.createElement('ha-card');
  // From a stylesheet, as the card's own CSS styles it: a shell is a shallow clone, so it would
  // keep an inline style whether or not the clip was carried.
  const sheet = document.createElement('style');
  sheet.textContent = `.holder { ${holder} }`;
  card.innerHTML = `<div class="content-container"><div class="holder">
    <div class="piece one">One</div><div class="piece two">Two</div></div></div>`;
  document.head.append(sheet);
  document.body.append(card);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.matches('.one')) return new DOMRect(10, 10, 100, 20);
    if (this.matches('.two')) return new DOMRect(10, 30, 100, 20);
    if (this.matches('.holder')) return new DOMRect(10, 10, 100, 40);
    return new DOMRect(0, 0, 400, 300);
  });
  const area = card.querySelector<HTMLElement>('.content-container')!;
  const port = area.getBoundingClientRect();
  const taken = capturePaint(
    card,
    port,
    pieces.map((selector) => {
      const element = card.querySelector<HTMLElement>(selector)!;
      const box = element.getBoundingClientRect();
      return { element, box, clip: box };
    }),
    new ApertureCopy(Infinity),
  );
  const shell = taken?.ink.querySelector<HTMLElement>('.holder');
  return { shell, order: [...(shell?.children ?? [])].map((child) => child.className) };
}

describe('the aperture copy keeps the clip of a native ancestor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
  });

  it('clips to an ancestor with hidden overflow, with its rounded corners', () => {
    // Longhands, since happy-dom computes none from the overflow shorthand where a browser does.
    const { shell } = capture('overflow-x: hidden; overflow-y: auto; border-radius: 12px');
    expect(shell?.style.overflowX).toBe('clip');
    expect(shell?.style.overflowY).toBe('clip');
    expect(shell?.style.borderTopLeftRadius).toBe('12px');
    expect(shell?.style.borderBottomRightRadius).toBe('12px');
  });

  it('clips to an ancestor that contains its paint', () => {
    const { shell } = capture('contain: paint');
    expect(shell?.style.overflowX).toBe('clip');
    expect(shell?.style.overflowY).toBe('clip');
  });

  it('leaves an ancestor that does not clip unclipped', () => {
    const { shell } = capture('border-radius: 12px');
    expect(shell?.style.overflowX).toBe('visible');
    expect(shell?.style.clipPath).toBe('none');
  });

  it('carries the clip-path of an ancestor', () => {
    const { shell } = capture('clip-path: inset(4px 0px 0px)');
    expect(shell?.style.clipPath).toBe('inset(4px 0px 0px)');
  });

  it("carries the mask of an ancestor, the shape of Year's edge fades", () => {
    const fade = 'linear-gradient(to right, transparent 0px, rgb(0, 0, 0) 16px)';
    const { shell } = capture(
      `-webkit-mask-image: ${fade}; mask-image: ${fade}; mask-size: 100% 100%; mask-repeat: no-repeat`,
    );
    expect(shell?.style.getPropertyValue('mask-image')).toBe(fade);
    expect(shell?.style.getPropertyValue('mask-size')).toBe('100% 100%');
    expect(shell?.style.getPropertyValue('mask-repeat')).toBe('no-repeat');
  });

  it('draws the borders of an ancestor, and places what it holds inside them', () => {
    const { shell } = capture('border-top: 2px solid rgb(1, 2, 3)');
    expect(shell?.style.borderTopWidth).toBe('2px');
    expect(shell?.style.borderTopStyle).toBe('solid');
    expect(shell?.style.borderTopColor).toBe('rgb(1, 2, 3)');
    // The piece stands at the holder's top edge natively, so 2px above its padding box.
    expect((shell?.firstElementChild as HTMLElement).style.top).toBe('-2px');
  });

  it('lays copies in the native order whatever order the pieces come in', () => {
    expect(capture('', ['.two', '.one']).order).toEqual(['piece one', 'piece two']);
  });
});
