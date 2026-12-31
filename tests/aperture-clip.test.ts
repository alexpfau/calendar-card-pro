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

/**
 * Captures a piece holding a trip's sticky name inside its run, natively 30px past where it would
 * rest, and 5px more where the run sticks too. Returns the copies of the run and of the name.
 */
function captureTrip(runSticks: boolean) {
  const card = document.createElement('ha-card');
  const sheet = document.createElement('style');
  sheet.textContent = `.year-label { position: sticky } ${runSticks ? '.year-run { position: sticky }' : ''}`;
  card.innerHTML = `<div class="content-container"><div class="holder"><div class="year-bar">
    <div class="year-run"><span class="year-label">Trip</span></div></div></div></div>`;
  document.head.append(sheet);
  document.body.append(card);
  const resting = (element: Element) =>
    (element as HTMLElement).style.getPropertyValue('position') === 'static';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.matches('.year-run'))
      return new DOMRect(resting(this) || !runSticks ? 10 : 40, 10, 100, 20);
    if (this.matches('.year-label')) {
      const run = this.parentElement!;
      const left =
        10 + (runSticks && !resting(run) ? 30 : 0) + (resting(this) ? 0 : runSticks ? 5 : 30);
      return new DOMRect(left, 12, 40, 16);
    }
    if (this.matches('.year-bar, .holder')) return new DOMRect(10, 10, 100, 20);
    return new DOMRect(0, 0, 400, 300);
  });
  const area = card.querySelector<HTMLElement>('.content-container')!;
  const element = card.querySelector<HTMLElement>('.year-bar')!;
  const box = element.getBoundingClientRect();
  const taken = capturePaint(
    card,
    area.getBoundingClientRect(),
    [{ element, box, clip: box }],
    new ApertureCopy(Infinity),
  );
  return {
    run: taken?.ink.querySelector<HTMLElement>('.year-run'),
    label: taken?.ink.querySelector<HTMLElement>('.year-label'),
    native: card.querySelector<HTMLElement>('.year-label')!,
  };
}

describe('the aperture copy holds what sticks where it stands natively', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    document.head.replaceChildren();
  });

  it("pins a trip's name below a piece's own children, and lets the native one go", () => {
    const { label, native } = captureTrip(false);
    expect(label?.style.position).toBe('relative');
    expect(label?.style.left).toBe('30px');
    expect(label?.style.top).toBe('0px');
    expect(native.hasAttribute('style')).toBe(false);
  });

  it('offsets a name sticking inside a run that sticks by what it moved past the run', () => {
    const { run, label } = captureTrip(true);
    expect(run?.style.left).toBe('30px');
    expect(label?.style.left).toBe('5px');
  });
});

describe('what a copy found sticking', () => {
  afterEach(() => document.body.replaceChildren());

  it("is the last copy's alone, and handed over once", () => {
    document.body.innerHTML = `<div class="a"><span class="year-label">Trip</span></div><div class="b"></div>`;
    const budget = new ApertureCopy(Infinity);
    budget.copy(document.querySelector<HTMLElement>('.a')!);
    expect(budget.stuck()).toHaveLength(1);
    expect(budget.stuck()).toHaveLength(0);
    budget.copy(document.querySelector<HTMLElement>('.a')!);
    budget.copy(document.querySelector<HTMLElement>('.b')!);
    expect(budget.stuck()).toHaveLength(0);
  });
});
