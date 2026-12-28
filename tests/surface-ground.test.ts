import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { computesBackground, fakeCanvas } from './helpers/fake-canvas';
import { fadeEdges, measureEdges } from '../src/rendering/edge-fade';
import { cardStyles } from '../src/rendering/styles';
import { cardGround, groundCovers, layWindow } from '../src/rendering/surface';

/**
 * The one opaque color under what stays in place on a see-through card, and under the card opened
 * full size (backlog item 928). Read off what the card paints, so a gradient, an image, a card-mod
 * rule and a browser that cannot register a custom property all come out alike.
 */

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const GRADIENT = 'linear-gradient(90deg, rgba(255, 255, 255, 0.3), rgba(0, 0, 0, 0.3))';
const PAGE = 'rgb(200, 100, 0)';

describe('the color a see-through card is drawn in', () => {
  const box = document.createElement('div');
  const colorOf = (computed: Parameters<typeof computesBackground>[1]) => {
    vi.restoreAllMocks();
    fakeCanvas();
    computesBackground((element) => element === box, computed);
    return cardGround(box);
  };

  it('is what the card paints over the theme’s page color, whatever paints it', () => {
    expect(colorOf(() => ({ background: 'rgba(0, 0, 0, 0.5)', page: PAGE }))).toBe(
      'rgb(100, 50, 0)',
    );
    // No color of its own: the page's, under a gradient or an image that is see-through or not.
    for (const image of [GRADIENT, 'linear-gradient(rgb(1, 1, 1), rgb(9, 9, 9))', 'url("a.png")'])
      expect(
        colorOf(() => ({ background: 'rgba(0, 0, 0, 0)', image, page: PAGE })),
        image,
      ).toBe(PAGE);
    // The page see-through too, or no color: over white under dark text, black under light.
    const clear = { background: 'rgba(0, 0, 0, 0)' };
    expect(colorOf(() => clear)).toBe('rgb(255, 255, 255)');
    expect(colorOf(() => ({ ...clear, page: GRADIENT, ink: 'rgb(240, 240, 240)' }))).toBe(
      'rgb(0, 0, 0)',
    );
    // Full size, the card lies on the window's own color.
    expect(colorOf(() => ({ ...clear, page: PAGE, under: 'rgb(4, 5, 6)' }))).toBe('rgb(4, 5, 6)');
  });

  it('is the card’s own on an opaque one, read off it without a canvas', () => {
    expect(colorOf(() => ({ background: 'rgb(205, 151, 95)', page: PAGE }))).toBe(
      'rgb(205, 151, 95)',
    );
    expect(document.createElement).not.toHaveBeenCalled();
  });
});

describe('what covers rows at rest', () => {
  /** What each is painted, by the card's own stylesheet, on a card and a page of these colors. */
  const painted = (card: string, page: string, ink = 'rgb(0, 0, 0)') => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    const host = document.body.appendChild(document.createElement('div'));
    host.style.setProperty('--card-background-color', card);
    host.style.setProperty('--primary-background-color', page);
    host.style.setProperty('--primary-text-color', ink);
    const root = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(cardStyles.cssText);
    root.adoptedStyleSheets = [sheet];
    render(
      html`<ha-card
        ><button class="month-return"></button><button class="list-show-all"></button>
        <div class="grid-lane-says"><div></div></div
      ></ha-card>`,
      root,
    );
    const box = root.querySelector('ha-card')!;
    const covers = [
      ...box.querySelectorAll('.month-return, .list-show-all, .grid-lane-says > div'),
    ];
    fakeCanvas();
    const real = window.getComputedStyle.bind(window);
    computesBackground(
      (element) => element === box,
      () => ({ background: 'rgb(255, 255, 255)', page }),
    );
    groundCovers(box);
    return { box, host, fills: () => covers.map((cover) => real(cover).backgroundColor) };
  };

  it('is what the card’s color comes to over the page, from the first frame of a theme’s fade on', () => {
    const over = 'rgb(100, 50, 0)';
    expect(painted('rgba(0, 0, 0, 0.5)', PAGE).fills()).toEqual([over, over, over]);
    const own = 'rgb(205, 151, 95)';
    expect(painted(own, PAGE).fills()).toEqual([own, own, own]);
  });

  it('is opaque where the page’s color is see-through as well (backlog item 1015)', () => {
    const [white, black] = ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'];
    expect(painted('rgba(0, 0, 0, 0)', 'transparent').fills()).toEqual([white, white, white]);
    expect(painted('rgba(0, 0, 0, 0)', 'transparent', white).fills()).toEqual([
      black,
      black,
      black,
    ]);
    // Four arguments with commas, whose last is the alpha.
    expect(painted('rgba(0, 0, 0, 0)', 'rgba(200, 100, 0, 0.5)').fills()).toEqual(
      Array(3).fill('rgb(227, 177, 127)'),
    );
  });

  it.each(['transitionrun', 'transitionend', 'transitioncancel'])(
    'follows a card whose colors change without an update, on its %s',
    (fade) => {
      const [white, own] = ['rgb(255, 255, 255)', 'rgb(205, 151, 95)'];
      const { box, host, fills } = painted(own, 'transparent');
      const change = (card: string, target: Element = box) => {
        host.style.setProperty('--card-background-color', card);
        target.dispatchEvent(new Event(fade, { bubbles: true }));
        return fills();
      };
      expect(change('rgba(0, 0, 0, 0)')).toEqual([white, white, white]);
      expect(change(own)).toEqual([own, own, own]);
      // Not for what fades in the card, and no more once nothing covers its rows.
      expect(change('rgba(0, 0, 0, 0)', box.firstElementChild!)).not.toEqual([white, white, white]);
      box.replaceChildren();
      const off = vi.spyOn(box, 'removeEventListener');
      box.dispatchEvent(new Event(fade));
      box.dispatchEvent(new Event(fade));
      expect(off).toHaveBeenCalledTimes(3);
    },
  );
});

describe('the window of a card opened full size', () => {
  it('takes the color itself, and only where the theme is see-through', () => {
    fakeCanvas();
    const frame = document.createElement('div');
    let background = 'rgba(0, 0, 0, 0.5)';
    let image = 'none';
    computesBackground(
      (element) => element === frame,
      () => ({ background, image, page: PAGE }),
    );
    const laid = () => [
      frame.style.backgroundColor,
      frame.style.getPropertyValue('--calendar-card-ground-under'),
    ];
    layWindow(frame);
    expect(laid()).toEqual(['rgb(100, 50, 0)', 'rgb(100, 50, 0)']);
    background = 'rgb(255, 255, 255)';
    layWindow(frame);
    expect(laid()).toEqual(['', '']);
    // A gradient stays as it is painted: over the page's color where it is see-through.
    background = 'rgba(0, 0, 0, 0)';
    image = GRADIENT;
    layWindow(frame);
    expect(laid()).toEqual([PAGE, PAGE]);
    image = 'linear-gradient(rgb(1, 1, 1), rgb(9, 9, 9))';
    layWindow(frame);
    expect(laid()).toEqual(['', '']);
  });
});

describe('the scroller of a card', () => {
  /** A card whose events area scrolls both ways, with what stays in it. */
  const card = () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(
      html`<ha-card
        ><div class="area" ${fadeEdges({ axis: 'both', pins: () => ({ top: 40 }) })}></div
      ></ha-card>`,
      host,
    );
    const area = host.querySelector<HTMLElement>('.area')!;
    for (const [name, value] of Object.entries({
      clientWidth: 300,
      clientHeight: 300,
      scrollWidth: 900,
      scrollHeight: 900,
    }))
      Object.defineProperty(area, name, { value });
    measureEdges(area);
    const scroll = (top: number, left = 0) => {
      area.scrollTop = top;
      area.scrollLeft = left;
      area.dispatchEvent(new Event('scroll'));
    };
    return { box: host.querySelector('ha-card')!, area, scroll };
  };

  it('reads the color as something first scrolls under, and as the card fades into another', () => {
    fakeCanvas();
    let background = 'rgb(205, 151, 95)';
    const { box, area, scroll } = card();
    computesBackground(
      (element) => element === box,
      () => ({ background }),
    );
    const reads = () =>
      vi.mocked(window.getComputedStyle).mock.calls.filter(([element]) => element === box).length;
    const ground = () => area.style.getPropertyValue('--calendar-card-ground');
    expect([ground(), reads()]).toEqual(['', 0]);
    scroll(1);
    expect(ground()).toBe('rgb(205, 151, 95)');
    // Never again while it scrolls on, either way.
    const once = reads();
    scroll(40);
    scroll(200, 80);
    expect(reads()).toBe(once);
    // A theme or a card-mod rule changed under it.
    background = 'rgb(20, 60, 90)';
    box.dispatchEvent(new Event('transitionend', { bubbles: true }));
    expect(ground()).toBe('rgb(20, 60, 90)');
    background = 'rgb(7, 8, 9)';
    measureEdges(area);
    expect(ground()).toBe('rgb(7, 8, 9)');
    // Back at rest it listens no more.
    scroll(0);
    background = 'rgb(1, 1, 1)';
    box.dispatchEvent(new Event('transitionend', { bubbles: true }));
    expect(ground()).toBe('rgb(7, 8, 9)');
  });

  it('writes it around the list under the month, whose buttons stand on it too (backlog item 1015)', async () => {
    fakeCanvas();
    const host = document.body.appendChild(document.createElement('div'));
    computesBackground(
      (element) => element.localName === 'ha-card',
      () => ({ background: 'rgb(205, 151, 95)' }),
    );
    render(
      html`<ha-card
        ><div class="around">
          <button></button>
          <div
            class="area"
            ${fadeEdges({ axis: 'y', pins: () => ({ top: 40 }), ground: (area) => area.closest('.around') })}
          ></div></div
      ></ha-card>`,
      host,
    );
    const area = host.querySelector<HTMLElement>('.area')!;
    Object.defineProperty(area, 'clientHeight', { value: 300 });
    Object.defineProperty(area, 'scrollHeight', { value: 900 });
    measureEdges(area);
    area.scrollTop = 1;
    area.dispatchEvent(new Event('scroll'));
    const written = (element: Element) =>
      (element as HTMLElement).style.getPropertyValue('--calendar-card-ground');
    expect([written(host.querySelector('.around')!), written(area)]).toEqual([
      'rgb(205, 151, 95)',
      '',
    ]);
  });

  it('counts anything scrolled as under, from the first pixel, and no rubber band', () => {
    const { area, scroll } = card();
    const marks = () => ['under', 'beside'].map((at) => area.hasAttribute(`data-scrolled-${at}`));
    const seen = [0, 1, 2, 1, 0, -30].map((at) => {
      scroll(at);
      return marks()[0];
    });
    expect(seen).toEqual([false, true, true, true, false, false]);
    const across = [0, 1, 0, -30].map((at) => {
      scroll(0, at);
      return marks()[1];
    });
    expect(across).toEqual([false, true, false, false]);
    area.style.direction = 'rtl';
    measureEdges(area);
    const mirrored = [0, -1, 0, 30].map((at) => {
      scroll(0, at);
      return marks()[1];
    });
    expect(mirrored).toEqual([false, true, false, false]);
  });
});
