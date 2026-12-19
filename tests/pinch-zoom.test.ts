/**
 * Placing inside the part of a pinch-zoomed page in sight (`pinch-zoom.ts`, and the placing in
 * `popover-shell.ts`, `menu.ts` and `search-panel.ts` that reads it).
 *
 * The numbers are a 1280 × 800 window magnified 2.5 times, 512 × 320 of it in sight from (355,
 * 274), where a pinch near the middle of a dashboard leaves it. The panels and menus opened on it
 * are drawn in the panel and menu tests; these pin the arithmetic, and that a page at rest is
 * placed exactly as before.
 */

import { describe, expect, it } from 'vitest';

import { placeMenu } from '../src/rendering/menu';
import {
  PINCHED_ABOVE,
  inLayout,
  isPinched,
  layoutNarrowerThan,
  layoutOrigin,
  layoutSize,
  pinchedSight,
  readViewport,
} from '../src/rendering/pinch-zoom';
import {
  type Placement,
  type Room,
  frameOf,
  hangBelow,
  keepAcross,
  placeAt,
} from '../src/rendering/popover-shell';
import { hangFrom, hangIn } from '../src/rendering/search-panel';

const LAYOUT = { width: 1280, height: 800 };
const ZOOMED = { offsetLeft: 355, offsetTop: 274, width: 512, height: 320, scale: 2.5 };
const SIGHT = { left: 355, top: 274, right: 867, bottom: 594 };
const ROOM: Room = { top: 274, bottom: 594, left: 355, right: 867 };

describe('whether a page is pinch-zoomed', () => {
  it('is only above a scale a browser can report at rest', () => {
    expect(isPinched(undefined)).toBe(false);
    expect(isPinched(null)).toBe(false);
    // The keyboard's visual viewport carries no scale; a browser at rest reports 1 or a hair over.
    expect(isPinched({ height: 500 })).toBe(false);
    expect(isPinched({ scale: 1 })).toBe(false);
    expect(isPinched({ scale: PINCHED_ABOVE })).toBe(false);
    expect(isPinched({ scale: 0.5 })).toBe(false);
    expect(isPinched({ scale: 1.25 })).toBe(true);
    // A pinch a person can barely see already counts: in Safari the window shrinks with it.
    expect(isPinched({ scale: 1.005 })).toBe(true);
  });
});

describe('the layout viewport', () => {
  it("is the window's at rest, the root's included or not", () => {
    expect(layoutSize({ width: 1280, height: 800 }, { width: 1265, height: 800 }, false)).toEqual({
      width: 1280,
      height: 800,
    });
  });

  it("is the window's in Chrome while pinched, a scrollbar's width and all", () => {
    expect(layoutSize({ width: 1280, height: 800 }, { width: 1265, height: 800 }, true)).toEqual({
      width: 1280,
      height: 800,
    });
  });

  it("is the root's in WebKit while pinched, whose window reports the magnified part", () => {
    expect(layoutSize({ width: 512, height: 320 }, { width: 1280, height: 800 }, true)).toEqual({
      width: 1280,
      height: 800,
    });
  });
});

describe('the part in sight', () => {
  it('is the visual viewport while pinched, and nothing at rest', () => {
    expect(pinchedSight(ZOOMED, LAYOUT)).toEqual(SIGHT);
    expect(pinchedSight({ ...ZOOMED, scale: 1 }, LAYOUT)).toBeUndefined();
    expect(pinchedSight({ ...ZOOMED, width: 0 }, LAYOUT)).toBeUndefined();
  });

  it('stays within the layout viewport where a page bounces past its edge', () => {
    expect(pinchedSight({ ...ZOOMED, offsetLeft: -20, offsetTop: 600 }, LAYOUT)).toEqual({
      left: 0,
      top: 600,
      right: 492,
      bottom: 800,
    });
  });

  it("reads the window alone at rest, and the root's size and the visual viewport while pinched", () => {
    const page = (visual: object, inner: { width: number; height: number }, scroll = 0) =>
      ({
        visualViewport: visual,
        innerWidth: inner.width,
        innerHeight: inner.height,
        scrollX: scroll,
        scrollY: scroll,
        document: { documentElement: { clientWidth: 1265, clientHeight: 800 } },
      }) as unknown as Window;
    const placed = { ...ZOOMED, pageLeft: 355, pageTop: 274 };
    expect(readViewport(page({ ...placed, scale: 1 }, LAYOUT))).toEqual(LAYOUT);
    // As Chrome reports it: the layout viewport, and client coordinates measured from it.
    expect(readViewport(page(placed, LAYOUT))).toEqual({
      ...LAYOUT,
      sight: SIGHT,
      origin: { x: 0, y: 0 },
    });
    // As WebKit's source reports it: the magnified part, and client coordinates measured from it.
    const webkit = readViewport({
      ...page(placed, { width: 512, height: 320 }),
      scrollX: 355,
      scrollY: 274,
    } as unknown as Window);
    expect(webkit).toEqual({
      width: 1265,
      height: 800,
      sight: SIGHT,
      origin: { x: -355, y: -274 },
    });
  });
});

describe('client coordinates', () => {
  it('start at the layout viewport where the window scrolls with it, and at the visual one where not', () => {
    expect(layoutOrigin({ ...ZOOMED, pageLeft: 1355, pageTop: 274 }, { x: 1000, y: 0 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(layoutOrigin({ ...ZOOMED, pageLeft: 1355, pageTop: 274 }, { x: 1355, y: 274 })).toEqual({
      x: -355,
      y: -274,
    });
    // A browser without the page position is taken to measure from the layout viewport.
    expect(layoutOrigin(ZOOMED, { x: 40, y: 40 })).toEqual({ x: 0, y: 0 });
  });

  it('move a box into the layout viewport, and leave it as it is where the two start together', () => {
    const box = { left: 45, right: 85, top: 26, bottom: 50, extra: 1 };
    expect(inLayout(box, { x: -355, y: -274 })).toEqual({
      left: 400,
      right: 440,
      top: 300,
      bottom: 324,
      extra: 1,
    });
    expect(inLayout(box, { x: 0, y: 0 })).toBe(box);
    expect(inLayout(box, undefined)).toBe(box);
  });
});

describe('whether the layout is narrow', () => {
  const media = (width: number) =>
    ({
      matchMedia: (query: string) => ({ matches: query === '(min-width: 600px)' && width >= 600 }),
    }) as unknown as Window;

  it("reads the window's width at rest, as it always did", () => {
    expect(layoutNarrowerThan(media(900), 600, { width: 599, height: 800 })).toBe(true);
    expect(layoutNarrowerThan(media(500), 600, { width: 600, height: 800 })).toBe(false);
  });

  it("asks a media query while pinched, which counts the scrollbar the root's width leaves out", () => {
    // Safari with a scrollbar that takes room: 610 wide, 595 without it, 305 magnified.
    const pinched = { width: 595, height: 800, sight: SIGHT };
    expect(layoutNarrowerThan(media(610), 600, pinched)).toBe(false);
    expect(layoutNarrowerThan(media(590), 600, { ...pinched, width: 900 })).toBe(true);
    expect(layoutNarrowerThan({} as Window, 600, pinched)).toBe(true);
  });
});

describe('placing in the part in sight', () => {
  it('is the viewport down to the room at rest, and the room itself while pinched', () => {
    expect(frameOf({ top: 0, bottom: 500 }, 1280)).toEqual({ width: 1280, height: 500 });
    expect(frameOf(ROOM, 1280)).toEqual({ left: 355, top: 274, width: 512, height: 320 });
  });

  it('opens beside a press where the part in sight has room for it', () => {
    expect(placeAt({ x: 400, y: 300 }, 296, frameOf(ROOM, 1280), 340)).toEqual({
      left: 410,
      top: 286,
      arrow: { side: 'left', at: 24 },
    });
    // Its left is out of sight: the right, then.
    expect(placeAt({ x: 820, y: 400 }, 200, frameOf(ROOM, 1280), 340)).toEqual({
      left: 470,
      top: 300,
      arrow: { side: 'right', at: 100 },
    });
  });

  it('opens in the middle of the part in sight where neither side has room', () => {
    const wide = { x: 611, y: 292, rect: { left: 380, right: 700, top: 280, bottom: 304 } };
    expect(placeAt(wide, 296, frameOf(ROOM, 1280), 340)).toEqual({ left: 441, top: 286 });
    expect(placeAt(undefined, 200, frameOf(ROOM, 1280), 340)).toEqual({ left: 441, top: 334 });
  });

  it('hangs below a button within the part in sight', () => {
    const button = { left: 380, right: 416, top: 290, bottom: 326 };
    expect(hangBelow(button, 340, 512, 'left', 355)).toEqual({ left: 367, at: 31 });
    expect(
      placeAt({ x: 398, y: 308, rect: button, below: true }, 200, frameOf(ROOM, 1280), 340),
    ).toEqual({ left: 367, top: 336, arrow: { side: 'top', at: 31 } });
  });

  it('opens a menu within the part in sight, above its button where there is no room below', () => {
    const sight = { left: 355, top: 274, width: 512, height: 320 };
    // At rest the window's right edge holds it; zoomed, the edge of what is in sight.
    const button = { left: 840, right: 880, top: 300, bottom: 336 };
    expect(placeMenu(button, { width: 200, height: 120 }, LAYOUT, false).left).toBe(840);
    expect(placeMenu(button, { width: 200, height: 120 }, sight, false)).toEqual({
      left: 659,
      top: 340,
      maxHeight: undefined,
    });
    const low = { left: 400, right: 440, top: 520, bottom: 556 };
    expect(placeMenu(low, { width: 200, height: 120 }, sight, false)).toEqual({
      left: 400,
      top: 396,
      maxHeight: undefined,
    });
  });

  it('keeps a menu in sight once a pan has taken its button out of it', () => {
    const sight = { left: 355, top: 274, width: 512, height: 320 };
    // The button now above what is in sight: the menu stays at its top, its height as it was.
    const above = { left: 400, right: 440, top: 200, bottom: 236 };
    expect(placeMenu(above, { width: 200, height: 120 }, sight, false)).toEqual({
      left: 400,
      top: 282,
      maxHeight: 120,
    });
    // A menu taller than what is in sight scrolls in all of it.
    expect(placeMenu(above, { width: 200, height: 500 }, sight, false)).toEqual({
      left: 400,
      top: 282,
      maxHeight: 304,
    });
    // Zoomed so far that neither side of the button has room for a row: all of what is in sight.
    const band = { left: 355, top: 274, width: 512, height: 80 };
    const middle = { left: 400, right: 440, top: 294, bottom: 334 };
    expect(placeMenu(middle, { width: 200, height: 120 }, band, false)).toEqual({
      left: 400,
      top: 282,
      maxHeight: 64,
    });
    // At rest a button off screen takes its menu with it, as it always did.
    expect(
      placeMenu(above, { width: 200, height: 120 }, { width: 1280, height: 800 }, false).top,
    ).toBe(240);
  });

  it('stands the search panel free where neither side of its magnifier has room', () => {
    const band: Room = { top: 100, bottom: 240, left: 355, right: 867 };
    const magnifier = { x: 722, y: 170, rect: { left: 700, right: 744, top: 152, bottom: 188 } };
    const hung = hangFrom(magnifier, 'left', 1280, band);
    expect(hung.opened).toEqual({ left: 367, top: 112 });
    expect(hangIn(hung, band, 800)).toEqual({ place: { left: 367, top: 112 }, maxHeight: 116 });
  });

  it('hangs the search panel from its magnifier within the part in sight', () => {
    const magnifier = { x: 722, y: 300, rect: { left: 700, right: 744, top: 278, bottom: 322 } };
    expect(hangFrom(magnifier, 'left', 1280, ROOM).opened).toEqual({
      left: 367,
      top: 332,
      arrow: { side: 'top', at: 355 },
    });
  });
});

describe('keeping across the part in sight', () => {
  const beside: Placement = { left: 410, top: 286, arrow: { side: 'left', at: 24 } };
  const below: Placement = { left: 400, top: 336, arrow: { side: 'top', at: 40 } };

  it('leaves a page at rest as it is', () => {
    expect(keepAcross({ ...beside, left: 5000 }, 340, { top: 0, bottom: 800 })).toEqual({
      ...beside,
      left: 5000,
    });
  });

  it('stays where it was placed while it fits', () => {
    expect(keepAcross(beside, 340, ROOM)).toBe(beside);
  });

  it('moves only as far as it must, and lets go of a press it moved off', () => {
    const panned = { ...ROOM, left: 555, right: 1067 };
    expect(keepAcross(beside, 340, panned)).toEqual({ left: 567, top: 286 });
    // An arrow along its top goes on pointing at its button, until it would reach a corner.
    expect(keepAcross(below, 340, { ...ROOM, left: 300, right: 700 })).toEqual({
      left: 348,
      top: 336,
      arrow: { side: 'top', at: 92 },
    });
    expect(keepAcross(below, 340, { ...ROOM, left: 700, right: 1100 })).toEqual({
      left: 712,
      top: 336,
    });
  });

  it("starts at the room's left edge where it is wider than the room", () => {
    expect(keepAcross(beside, 340, { ...ROOM, left: 500, right: 800 })).toEqual({
      left: 512,
      top: 286,
    });
  });
});
