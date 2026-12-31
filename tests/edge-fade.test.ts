/**
 * The one fade (`rendering/edge-fade.ts`): how long it is at each edge, what stays in place over a
 * region, the line in its place, what a screen reader hears, and what a scroll writes.
 *
 * happy-dom lays nothing out, so each region reports the sizes a browser would, and its resize
 * observer is stood in for by asking for the measurement itself. How each region looks was checked
 * in Chromium and WebKit.
 */

import { html, render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type FadeOptions,
  fadeEdges,
  holdEdges,
  inSizeRound,
  measureEdges,
  speakEdges,
} from '../src/rendering/edge-fade';

/** What `LINES` answers, and who listens for a change of it. */
const lines = vi.hoisted(() => ({ on: false, changed: new Set<() => void>() }));

beforeEach(() => {
  vi.useFakeTimers();
  lines.on = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('forced-colors') && lines.on;
    },
    addEventListener: (_type: string, listener: () => void) => lines.changed.add(listener),
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

interface Sizes {
  client?: [width: number, height: number];
  scroll?: [width: number, height: number];
  offset?: [width: number, height: number];
  rtl?: boolean;
}

/** A region of 300 × 300 whose content is 300 × 900, as a browser would lay it out. */
function region(options: FadeOptions, sizes: Sizes = {}): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  render(
    html`<section>
      <div class="region" ${fadeEdges(options)}><button>one</button></div>
    </section>`,
    host,
  );
  const element = host.querySelector<HTMLElement>('.region')!;
  if (sizes.rtl) element.style.direction = 'rtl';
  const [clientWidth, clientHeight] = sizes.client ?? [300, 300];
  const [scrollWidth, scrollHeight] = sizes.scroll ?? [300, 900];
  const [offsetWidth, offsetHeight] = sizes.offset ?? [clientWidth, clientHeight];
  const values = {
    clientWidth,
    clientHeight,
    scrollWidth,
    scrollHeight,
    offsetWidth,
    offsetHeight,
  };
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(element, name, { value, configurable: true });
  }
  measureEdges(element);
  return element;
}

function scrollTo(element: HTMLElement, top: number, left = 0): void {
  element.scrollTop = top;
  element.scrollLeft = left;
  element.dispatchEvent(new Event('scroll'));
}

/** The mask's gradients without the parts that are clear anyway. */
const mask = (element: HTMLElement) => element.style.getPropertyValue('mask-image');

const DOWN = { axis: 'y' } as const;

describe('how long the fade is', () => {
  it('fades 32px at the edge more waits past, both in the middle, and none at an end', () => {
    const element = region(DOWN);
    expect(mask(element)).toBe(
      'linear-gradient(to bottom, #000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
    scrollTo(element, 300);
    expect(mask(element)).toBe(
      'linear-gradient(to bottom, #000 0px, #0000 0px, #000 32px, ' +
        '#000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
    scrollTo(element, 600);
    expect(mask(element)).toBe('linear-gradient(to bottom, #000 0px, #0000 0px, #000 32px)');
  });

  it('shortens as an end nears, and allows a pixel at it', () => {
    const element = region(DOWN);
    scrollTo(element, 10);
    expect(mask(element)).toContain('#000 0px, #0000 0px, #000 10px');
    scrollTo(element, 588);
    expect(mask(element)).toContain('#000 calc(100% - 12px)');
    scrollTo(element, 599.4);
    expect(mask(element)).not.toContain('calc');
  });

  it('follows a jump to the end of content that grew while it was at the end', () => {
    const element = region(DOWN);
    scrollTo(element, 600);
    Object.defineProperty(element, 'scrollHeight', { value: 1200, configurable: true });
    measureEdges(element);
    expect(mask(element)).toContain('calc');
    scrollTo(element, 900);
    expect(mask(element)).toBe('linear-gradient(to bottom, #000 0px, #0000 0px, #000 32px)');
  });

  it('says that something has scrolled past the top, for a line over it, and not at rest', () => {
    const element = region(DOWN);
    const under = () => element.hasAttribute('data-scrolled-under');
    expect(under()).toBe(false);
    scrollTo(element, 40);
    expect(under()).toBe(true);
    scrollTo(element, 600);
    expect(under()).toBe(true);
    scrollTo(element, 0);
    expect(under()).toBe(false);
    // Nor once what it holds fits again.
    scrollTo(element, 40);
    Object.defineProperty(element, 'scrollHeight', { value: 300, configurable: true });
    measureEdges(element);
    expect(under()).toBe(false);
  });

  it('says that something has scrolled past the start, whichever side that is', () => {
    const wide = { client: [300, 300], scroll: [900, 300] } as Sizes;
    const beside = (element: HTMLElement) => element.hasAttribute('data-scrolled-beside');
    const element = region({ axis: 'both' }, wide);
    expect(beside(element)).toBe(false);
    scrollTo(element, 0, 40);
    expect([beside(element), element.hasAttribute('data-scrolled-under')]).toEqual([true, false]);
    scrollTo(element, 0, 0);
    expect(beside(element)).toBe(false);
    // Right to left the start is on the right, and the area scrolls to negative offsets.
    const rtl = region({ axis: 'both' }, wide);
    rtl.style.direction = 'rtl';
    measureEdges(rtl);
    expect(beside(rtl)).toBe(false);
    scrollTo(rtl, 0, -40);
    expect(beside(rtl)).toBe(true);
  });

  it('is 24px on a row of small controls, and never over a third of a region', () => {
    const row = { client: [300, 40], scroll: [600, 40] } as Sizes;
    expect(mask(region({ axis: 'x', small: true }, row))).toContain('calc(100% - 24px)');
    expect(mask(region(DOWN, { client: [300, 60], scroll: [300, 900] }))).toContain(
      'calc(100% - 20px)',
    );
    // Of what what stays in place leaves of it.
    expect(mask(region({ ...DOWN, pins: () => ({ top: 240 }) }, { client: [300, 300] }))).toContain(
      'calc(100% - 20px)',
    );
  });

  it('fades nothing that fits, nor a region told it does not scroll', () => {
    expect(mask(region(DOWN, { scroll: [300, 301] }))).toBe('');
    const off = region({ axis: 'x', off: true }, { scroll: [900, 300] });
    expect(mask(off)).toBe('');
    expect(off.style.getPropertyValue('scroll-padding')).toBe('');
  });

  it('mirrors in a right-to-left region, where a scroll runs from 0 down', () => {
    const element = region({ axis: 'x' }, { scroll: [900, 300], rtl: true });
    expect(mask(element)).toBe('linear-gradient(to right, #000 0px, #0000 0px, #000 32px)');
    scrollTo(element, 0, -600);
    expect(mask(element)).toBe(
      'linear-gradient(to right, #000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
  });
});

describe('what a fade leaves alone', () => {
  it('fades nothing past Day hours that fit once they rest, while they still rise', () => {
    const element = region(DOWN, { scroll: [300, 500] });
    const hours = document.createElement('div');
    hours.className = 'grid-container';
    hours.innerHTML = '<div class="grid-day-body"></div>';
    element.append(hours);
    // 200 px below where they rest, which the area's 500 takes in: 300 at rest, as tall as the area.
    const style = window.getComputedStyle.bind(window);
    const rising = vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
      const real = style(target, pseudo);
      if (target !== hours) return real;
      return new Proxy(real, {
        get: (from, key) => {
          if (key === 'transform') return 'matrix(1, 0, 0, 1, 0, 200)';
          const value = Reflect.get(from, key, from) as unknown;
          return typeof value === 'function' ? value.bind(from) : value;
        },
      });
    });
    measureEdges(element);
    expect(mask(element)).toBe('');
    rising.mockRestore();
  });

  it('starts under what stays at the top, ends over what stays at the foot, beside what stays at the start', () => {
    const element = region(
      { axis: 'both', pins: () => ({ top: 50, bottom: 20, start: 70, cut: 8, clearTop: 0 }) },
      { scroll: [900, 900] },
    );
    scrollTo(element, 200, 200);
    const [down, across] = mask(element).split(/, (?=linear)/);
    expect(down).toBe(
      'linear-gradient(to bottom, #000 50px, #0000 50px, #000 82px, ' +
        '#000 calc(100% - 52px), #0000 calc(100% - 20px), #000 calc(100% - 20px))',
    );
    expect(across).toBe(
      'linear-gradient(to right, #0000 8px, #000 8px, #000 70px, #0000 70px, #000 102px, ' +
        '#000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
    // A cell fades by both, so each pales only toward its own edges.
    expect(element.style.getPropertyValue('mask-composite')).toBe('intersect, add');
    // What is scrolled into view keeps clear of all of it, by the fade and a focus ring's 4px.
    expect(element.style.getPropertyValue('scroll-padding')).toBe('36px 36px 56px 106px');
  });

  it('ends before the room a region takes in at its end, where nothing shows but at rest there', () => {
    const options = { axis: 'x', pins: () => ({ cutEnd: 16 }) } as const;
    const sizes = { scroll: [900, 300] } as Sizes;
    const element = region(options, sizes);
    const ends = '#000 calc(100% - 48px), #0000 calc(100% - 16px), #000 calc(100% - 16px)';
    const cut = '#000 calc(100% - 16px), #0000 calc(100% - 16px))';
    expect(mask(element)).toBe(`linear-gradient(to right, ${ends}, ${cut}`);
    expect(element.style.getPropertyValue('scroll-padding')).toBe('0px 52px 0px 36px');
    scrollTo(element, 0, 600);
    expect(mask(element)).toBe('linear-gradient(to right, #000 0px, #0000 0px, #000 32px)');

    // That end is the left one from right to left.
    const rtl = region(options, { ...sizes, rtl: true });
    expect(mask(rtl)).toBe(
      'linear-gradient(to right, #0000 16px, #000 16px, #000 16px, #0000 16px, #000 48px)',
    );

    // A line in the fade's place stands there too, and nothing shows past it either.
    lines.on = true;
    for (const changed of lines.changed) changed();
    const drawn = region(options, sizes);
    expect(mask(drawn)).toBe(`linear-gradient(to right, ${cut}`);
    expect(drawn.nextElementSibling!.getAttribute('style')).toContain('width: 284px');
  });

  describe('what it cuts at its sides', () => {
    // 300 px wide with a scroll bar of 12 px beside its content and one of 10 px under it.
    const sizes = (rtl: boolean): Sizes => ({
      client: [288, 290],
      offset: [300, 300],
      scroll: [900, 290],
      rtl,
    });
    const cuts = { axis: 'x', pins: () => ({ start: 8, cut: 8, cutEnd: 16 }) } as const;

    /** Whether a point of the region takes a press, by the shape it is clipped to. */
    function takes(element: HTMLElement, x: number, y: number): boolean {
      const shape = element.style.getPropertyValue('clip-path');
      if (!shape) return true;
      const size = [300, 300];
      const corners = shape
        .slice('polygon('.length, -1)
        .split(', ')
        .map((corner) =>
          [...corner.matchAll(/calc\(100% - ([\d.]+)px\)|100%|([\d.]+)px/g)].map((at, axis) =>
            at[2] === undefined ? size[axis] - Number(at[1] ?? 0) : Number(at[2]),
          ),
        );
      let inside = false;
      corners.forEach(([x1, y1], at) => {
        const [x2, y2] = corners[(at + 1) % corners.length];
        if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
      });
      return inside;
    }

    it.each([
      ['left to right', false],
      ['right to left', true],
    ])('takes no press where nothing is drawn, and does right beside it: %s', (_way, rtl) => {
      const element = region(cuts, sizes(rtl));
      /** A point by how far it is from the content's inline start, or from its inline end. */
      const start = (px: number) => (rtl ? 300 - px : px);
      const end = (px: number) => (rtl ? 12 + px : 288 - px);
      const press = (x: number, y = 100) => takes(element, x, y);
      const scroll = (px: number) => scrollTo(element, 0, rtl ? -px : px);

      // At the start only the end is cut.
      expect([start(4), end(15), end(8), end(1), end(17)].map((x) => press(x))).toEqual([
        true,
        false,
        false,
        false,
        true,
      ]);
      scroll(300);
      expect([start(4), start(7), start(9), end(8), end(17)].map((x) => press(x))).toEqual([
        false,
        false,
        true,
        false,
        true,
      ]);
      // The scroll bars take theirs all along, under and beside the strips.
      const bar = rtl ? 6 : 294;
      expect([press(bar), press(bar, 296), press(start(4), 296), press(end(8), 296)]).toEqual([
        true,
        true,
        true,
        true,
      ]);
      scroll(612);
      expect([start(4), end(8), end(1)].map((x) => press(x))).toEqual([false, true, true]);
      // As far under a line in the fade's place.
      lines.on = true;
      for (const changed of lines.changed) changed();
      scroll(300);
      expect([start(4), start(9), end(8), end(17)].map((x) => press(x))).toEqual([
        false,
        true,
        false,
        true,
      ]);
    });

    it('cuts the side it scrolled to beside something focused that is wider than its room', () => {
      const element = region(cuts, sizes(false));
      const button = element.querySelector('button')!;
      Object.defineProperty(button, 'offsetWidth', { value: 460 });
      vi.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible');
      button.dispatchEvent(new Event('focusin', { bubbles: true }));
      const cut = () => [4, 284].map((x) => !takes(element, x, 100));
      // No fade is drawn anywhere here, so only the cut tells one place from another.
      scrollTo(element, 0, 0);
      expect(cut()).toEqual([false, true]);
      scrollTo(element, 0, 300);
      expect(cut()).toEqual([true, true]);
      scrollTo(element, 0, 612);
      expect(cut()).toEqual([true, false]);
    });
  });

  it('fades no further at its end than after its last column while a key has something focused', () => {
    const element = region(
      { axis: 'x', pins: () => ({ trailFocused: 6 }) },
      { scroll: [900, 300] },
    );
    expect(mask(element)).toContain('#000 calc(100% - 32px)');
    const button = element.querySelector('button')!;
    vi.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible');
    button.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(mask(element)).toContain('#000 calc(100% - 2px)');
    button.dispatchEvent(new Event('focusout', { bubbles: true }));
    expect(mask(element)).toContain('#000 calc(100% - 32px)');
  });

  it('keeps what takes focus clear by the fade as it is then, so a column at rest stays put', () => {
    // A browser scrolls by this before the region hears of the focus.
    const padding = (room: number, rtl = false) =>
      region(
        { axis: 'x', pins: () => ({ lead: 8, trailFocused: room }) },
        { scroll: [900, 300], rtl },
      ).style.getPropertyValue('scroll-padding');
    expect(padding(20)).toBe('0px 20px 0px 8px');
    expect(padding(20, true)).toBe('0px 8px 0px 20px');
    // Less than the ring takes, and more than a fade.
    expect(padding(3)).toBe('0px 3px 0px 8px');
    expect(padding(160)).toBe('0px 36px 0px 8px');
  });

  it('moves nothing itself for what stands in a whole column', () => {
    const at = (left: number) => {
      const element = region(
        { axis: 'x', pins: () => ({ lead: 8, trailFocused: 4 }) },
        { scroll: [900, 300] },
      );
      scrollTo(element, 0, 300);
      const button = element.querySelector('button')!;
      vi.spyOn(button, 'matches').mockReturnValue(true);
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 300));
      vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(left, 0, 100, 20));
      Object.defineProperty(button, 'offsetWidth', { value: 100 });
      button.dispatchEvent(new Event('focusin', { bubbles: true }));
      return element.scrollLeft - 300;
    };
    expect([at(8), at(196), at(200)]).toEqual([0, 0, 4]);
  });

  it('leaves what stays at the top whole sideways, and fades it downward as ever', () => {
    const element = region(
      { axis: 'both', pins: () => ({ top: 50, still: 40, start: 70 }) },
      { scroll: [900, 900] },
    );
    scrollTo(element, 200, 200);
    const [down, still, across] = mask(element).split(/, (?=linear)/);
    expect(down).toContain('to bottom');
    expect(still).toBe('linear-gradient(#000 0 0)');
    expect(across).toContain('to right');
    expect(element.style.getPropertyValue('mask-size')).toBe('100% 100%, 100% 40px, 100% 100%');
    // Down cuts both; the still part adds to the sideways fade alone.
    expect(element.style.getPropertyValue('mask-composite')).toBe('intersect, add, add');
  });

  it('is no longer at the start than the room before whole columns', () => {
    const columns = { axis: 'x', pins: () => ({ lead: 8 }) } as const;
    const across = { scroll: [900, 300] } as Sizes;
    const element = region(columns, across);
    scrollTo(element, 0, 300);
    expect(mask(element)).toBe(
      'linear-gradient(to right, #000 0px, #0000 0px, #000 8px, ' +
        '#000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
    // A column scrolled to stands right behind it.
    expect(element.style.getPropertyValue('scroll-padding')).toBe('0px 36px 0px 8px');
    const rtl = region(columns, { ...across, rtl: true });
    scrollTo(rtl, 0, -300);
    expect(mask(rtl)).toContain('#0000 0px, #000 32px, #000 calc(100% - 8px)');
    expect(rtl.style.getPropertyValue('scroll-padding')).toBe('0px 8px 0px 36px');
  });

  it('is no longer at the end than the room after whole columns either', () => {
    const columns = { axis: 'x', pins: () => ({ lead: 16, trail: 16 }) } as const;
    const across = { scroll: [900, 300] } as Sizes;
    const element = region(columns, across);
    scrollTo(element, 0, 300);
    expect(mask(element)).toContain('#0000 0px, #000 16px, #000 calc(100% - 16px)');
    expect(element.style.getPropertyValue('scroll-padding')).toBe('0px 16px 0px 16px');
    const rtl = region({ axis: 'x', pins: () => ({ trail: 16 }) }, { ...across, rtl: true });
    scrollTo(rtl, 0, -300);
    expect(mask(rtl)).toContain('#0000 0px, #000 16px, #000 calc(100% - 32px)');
    expect(rtl.style.getPropertyValue('scroll-padding')).toBe('0px 36px 0px 16px');
  });

  it('scrolls nothing for a key where what draws it does', () => {
    for (const follows of [true, false]) {
      const element = region({ axis: 'x', follows }, { scroll: [900, 300] });
      scrollTo(element, 0, 300);
      const button = element.querySelector('button')!;
      vi.spyOn(button, 'matches').mockReturnValue(true);
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 300));
      vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 0, 50, 20));
      Object.defineProperty(button, 'offsetWidth', { value: 50 });
      button.dispatchEvent(new Event('focusin', { bubbles: true }));
      expect(element.scrollLeft, String(follows)).toBe(follows ? 300 : 586);
    }
  });

  it('never covers a scroll bar', () => {
    const element = region(DOWN, { offset: [312, 300] });
    expect(mask(element)).toMatch(/^linear-gradient\(#000 0 0\), linear-gradient\(to bottom/);
    expect(element.style.getPropertyValue('mask-size')).toBe('12px 100%, 100% 100%');
    expect(element.style.getPropertyValue('mask-position')).toBe('100% 0, 0 0');
  });

  it('shortens to what an item too tall for the room between both fades leaves, while a key has it', () => {
    const element = region(DOWN);
    scrollTo(element, 300);
    const button = element.querySelector('button')!;
    Object.defineProperty(button, 'offsetHeight', { value: 260 });
    const matches = vi.spyOn(button, 'matches').mockReturnValue(true);
    button.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(matches).toHaveBeenCalledWith(':focus-visible');
    expect(mask(element)).toContain('#000 16px');
    button.dispatchEvent(new Event('focusout', { bubbles: true }));
    expect(mask(element)).toContain('#000 32px');
    // A press leaves them as they are.
    matches.mockReturnValue(false);
    button.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(mask(element)).toContain('#000 32px');
  });
  it('brings that item between the fades itself, with the room beside them shortened alike', () => {
    // A Day List 66px high: a 39px row, focused 3px over its foot.
    const element = region(DOWN, { client: [300, 66], scroll: [300, 400] });
    const padding = () => element.style.getPropertyValue('scroll-padding');
    scrollTo(element, 100);
    expect(padding()).toBe('26px 0px 26px 0px');
    const button = element.querySelector('button')!;
    Object.defineProperty(button, 'offsetHeight', { value: 39 });
    vi.spyOn(button, 'matches').mockReturnValue(true);
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 500, 300, 66));
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 524, 300, 39));
    button.dispatchEvent(new Event('focusin', { bubbles: true }));
    expect(padding()).toBe('13.5px 0px 13.5px 0px');
    // From 24px under the top to 13.5: as far as the fade there and the ring's room.
    expect(element.scrollTop).toBe(110.5);
    button.dispatchEvent(new Event('focusout', { bubbles: true }));
    expect(padding()).toBe('26px 0px 26px 0px');
  });

  it('scrolls nothing down for what stays at the top, as a grid’s dates do (946)', () => {
    const element = region({ axis: 'y', pins: () => ({ top: 60 }) }, { client: [300, 160] });
    scrollTo(element, 100);
    const button = element.querySelector('button')!;
    Object.defineProperty(button, 'offsetHeight', { value: 40 });
    vi.spyOn(button, 'matches').mockReturnValue(true);
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 500, 300, 160));
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 510, 300, 40));
    const focus = () => button.dispatchEvent(new Event('focusin', { bubbles: true }));
    button.style.position = 'sticky';
    button.style.top = '0px';
    focus();
    expect(element.scrollTop).toBe(100);
    // Anything else there is under it.
    button.style.position = '';
    focus();
    expect(element.scrollTop).toBeLessThan(100);
  });

  it('brings what a side edge cuts into view, which Chromium leaves there', () => {
    const element = region(
      { axis: 'x', pins: () => ({ start: 40 }) },
      { client: [300, 300], scroll: [900, 300] },
    );
    scrollTo(element, 0, 100);
    const button = element.querySelector('button')!;
    Object.defineProperty(button, 'offsetWidth', { value: 60 });
    vi.spyOn(button, 'matches').mockReturnValue(true);
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 300));
    const drawnAt = vi.spyOn(button, 'getBoundingClientRect');
    const focusAt = (left: number) => {
      drawnAt.mockReturnValue(new DOMRect(left, 0, 60, 30));
      button.dispatchEvent(new Event('focusin', { bubbles: true }));
      return element.scrollLeft;
    };
    // Its end at 330 comes to 264, clear of the fade and a focus ring's 4px.
    expect(focusAt(270)).toBe(166);
    // Under what stays at the start: from 30 to 76, the fade and the ring beside those 40px.
    expect(focusAt(30)).toBe(120);
    expect(focusAt(120)).toBe(120);
  });

  it('writes nothing to a region that snaps until a scroll sideways has come to rest', () => {
    const element = region({ axis: 'both', snaps: true }, { scroll: [900, 900] });
    const written = () => element.getAttributeNames().map((name) => element.getAttribute(name));
    const before = written();
    const to = (left: number, top = 0) => {
      element.scrollLeft = left;
      element.scrollTop = top;
      element.dispatchEvent(new Event('scroll'));
    };
    // Past the fade's length nothing of it changes any more, and the scroll goes on.
    for (const left of [4, 12, 60, 160, 280, 420, 600]) {
      to(left);
      measureEdges(element);
      vi.advanceTimersByTime(120);
      expect(written(), String(left)).toEqual(before);
    }
    vi.advanceTimersByTime(200);
    const atEnd = written();
    expect(atEnd).not.toEqual(before);
    // Up and down it is drawn at once.
    to(600, 200);
    expect(written()).not.toEqual(atEnd);
  });

  it('is read at once where a size observer had the card draw, which hears of nothing further out', async () => {
    const watched: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = (element: Element) => void watched.push(element);
        unobserve = () => undefined;
        disconnect = () => undefined;
      },
    );
    const redraw = async () => {
      watched.length = 0;
      const host = document.createElement('div');
      document.body.append(host);
      render(html`<section ${fadeEdges(DOWN)}></section>`, host);
      const drawn = host.querySelector<HTMLElement>('section')!;
      Object.defineProperty(drawn, 'clientHeight', { value: 300 });
      Object.defineProperty(drawn, 'scrollHeight', { value: 900 });
      await Promise.resolve();
      return [watched.includes(drawn), mask(drawn) !== ''];
    };
    expect(await redraw()).toEqual([true, false]);
    inSizeRound();
    expect(await redraw()).toEqual([false, true]);
    // Its own size is watched from then on, as that of one drawn at any other time.
    vi.runAllTimers();
    expect(watched).toHaveLength(1);
    // One gone by then is left alone.
    inSizeRound();
    await redraw();
    render(html``, document.body.lastElementChild as HTMLElement);
    vi.runAllTimers();
    expect(watched).toHaveLength(0);
    expect(await redraw()).toEqual([true, false]);
  });

  it('is not drawn while something held over the region follows a pointer', () => {
    const element = region(DOWN);
    scrollTo(element, 300);
    holdEdges(element, true);
    expect(mask(element)).toBe('');
    scrollTo(element, 310);
    measureEdges(element);
    expect(mask(element)).toBe('');
    expect(element.getAttribute('aria-description')).toBe('More above, More below');
    holdEdges(element, false);
    expect(mask(element)).toContain('#000 32px');
  });
});

describe('a scroll', () => {
  it('reads no size, and writes nothing between the ends', () => {
    const element = region(DOWN);
    scrollTo(element, 100);
    const read = vi.fn(() => 900);
    for (const name of ['scrollHeight', 'clientHeight', 'offsetHeight', 'scrollWidth']) {
      Object.defineProperty(element, name, { get: read });
    }
    const write = vi.spyOn(element.style, 'setProperty');
    for (const top of [150, 200, 400, 560]) scrollTo(element, top);
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe('the line in the fade’s place', () => {
  const line = () => document.querySelector<HTMLElement>('.edge-line');

  it('runs along the same edges, over the region, and follows the setting', () => {
    const element = region({ ...DOWN, pins: () => ({ top: 50 }) });
    scrollTo(element, 300);
    expect(line()).toBeNull();
    lines.on = true;
    for (const changed of lines.changed) changed();
    expect(mask(element)).toBe('');
    expect(line()!.previousElementSibling).toBe(element);
    expect(line()!.getAttribute('aria-hidden')).toBe('true');
    expect(line()!.style.borderWidth).toBe('2px 0px');
    expect(line()!.style.borderStyle).toBe('dashed');
    expect(line()!.style.top).toBe('50px');
    scrollTo(element, 600);
    expect(line()!.style.borderWidth).toBe('2px 0px 0px');
    lines.on = false;
    for (const changed of lines.changed) changed();
    expect(line()).toBeNull();
    expect(mask(element)).toContain('linear-gradient');
  });

  it('draws none at a foot that already says more waits', () => {
    lines.on = true;
    region({ ...DOWN, pins: () => ({ bottom: 28, footSays: true }) });
    expect(line()!.style.borderWidth).toBe('0px');
  });
});

describe('what a screen reader hears', () => {
  const said = (element: Element) => element.getAttribute('aria-description');

  it('says where more waits, at once as it is measured and once a scroll has settled', () => {
    const element = region({ axis: 'both' }, { scroll: [900, 900] });
    expect(said(element)).toBe('More below, More to the right');
    scrollTo(element, 200, 200);
    expect(said(element)).toBe('More below, More to the right');
    vi.advanceTimersByTime(150);
    scrollTo(element, 600, 200);
    vi.advanceTimersByTime(150);
    // Still moving when the wait ran out, it waits once more.
    expect(said(element)).toBe('More below, More to the right');
    vi.advanceTimersByTime(150);
    expect(said(element)).toBe('More above, More to the left, More to the right');
  });

  it('says it on the named element around it, or makes the region a group of a name', () => {
    const element = region({ ...DOWN, says: 'section' });
    expect(said(element)).toBeNull();
    expect(said(element.parentElement!)).toBe('More below');

    const named = region({ ...DOWN, name: 'Family' });
    expect([named.getAttribute('role'), named.getAttribute('aria-label')]).toEqual([
      'group',
      'Family',
    ]);
    Object.defineProperty(named, 'scrollHeight', { value: 300, configurable: true });
    measureEdges(named);
    expect([named.getAttribute('role'), said(named)]).toEqual([null, null]);
  });

  it('says it once for a region inside another, and no longer for one that is gone', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const draw = (isBoth: boolean) =>
      render(
        html`<section>
          <div class="across" ${fadeEdges({ axis: 'x', says: 'section' })}>
            ${isBoth ? html`<div class="down" ${fadeEdges({ axis: 'y', says: 'section' })}></div>` : ''}
          </div>
        </section>`,
        host,
      );
    draw(true);
    const of = (name: string) => host.querySelector<HTMLElement>(name)!;
    const [across, down] = [of('.across'), of('.down')];
    for (const [each, width, height] of [
      [across, 900, 300],
      [down, 300, 900],
    ] as const) {
      for (const [name, value] of Object.entries({
        clientWidth: 300,
        clientHeight: 300,
        scrollWidth: width,
        scrollHeight: height,
      })) {
        Object.defineProperty(each, name, { value, configurable: true });
      }
      measureEdges(each);
    }
    const all = () => said(of('section'));
    expect([all(), said(across), said(down)]).toEqual([
      'More below, More to the right',
      null,
      null,
    ]);
    const to = (each: HTMLElement, key: 'scrollTop' | 'scrollLeft', px: number) => {
      each[key] = px;
      each.dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(500);
    };
    to(down, 'scrollTop', 600);
    expect(all()).toBe('More above, More to the right');
    to(across, 'scrollLeft', 200);
    expect(all()).toBe('More above, More to the left, More to the right');
    // One that goes takes its words with it at once, though the other has nothing new to say.
    draw(false);
    expect(all()).toBe('More to the left, More to the right');
  });

  it('speaks its root’s language, and English where that has none', () => {
    speakEdges(document, () => 'de');
    expect(said(region(DOWN))).toBe('Weiter unten mehr');
    speakEdges(document, () => 'xx');
    expect(said(region(DOWN))).toBe('More below');
  });
});
