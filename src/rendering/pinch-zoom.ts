/**
 * Where a pinch-zoomed page is in sight, for the panels and menus the card places in fixed
 * position (`popover-shell.ts`, `menu.ts`, `search-panel.ts`).
 *
 * A pinch magnifies the page without laying it out again, so the browser keeps two viewports:
 * the layout viewport, which `position: fixed` and `getBoundingClientRect()` measure from, and
 * the visual viewport, the magnified part on screen (`window.visualViewport`). Both are in the
 * same CSS pixels, the visual viewport's offsets measured from the layout viewport's corner, so a
 * panel is kept in sight by keeping it inside that rectangle. At rest the two are one, and
 * nothing here is read: every placement is the window's, as it always was.
 *
 * The browsers disagree on the window's size while pinched. Chrome reports the layout viewport
 * through `innerWidth` and `innerHeight`; WebKit reports the visual viewport there, the magnified
 * part, so Safari's window looks small. The root's client size is the layout viewport in both, so
 * while pinched the larger of the two is the layout's.
 *
 * Nor need a press's client coordinates, `getBoundingClientRect()` and a pointer's `clientX`,
 * start where `position: fixed` does. WebKit's source measures them from the visible content, the
 * visual viewport, unless a quirk says otherwise; Chrome measures both from the layout viewport.
 * Rather than assume either, the layout viewport's corner is found in client coordinates from
 * what every engine keeps: a client coordinate is a page coordinate less the window's scroll,
 * and the visual viewport's page position less its offset is the layout viewport's
 * (`layoutOrigin`). That corner is subtracted from what a press measured before it is placed.
 */

/**
 * The scale above which a page counts as pinch-zoomed: any zoom a person can see. Below it a
 * placement is off by under a pixel.
 */
export const PINCHED_ABOVE = 1.001;

/** A width and a height, in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

/** A rectangle by its edges, in the layout viewport's CSS pixels. */
export interface Sight {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What a browser's visual viewport says, as far as placing reads it. */
export interface VisualViewportLike {
  offsetLeft?: number;
  offsetTop?: number;
  pageLeft?: number;
  pageTop?: number;
  width?: number;
  height?: number;
  scale?: number;
}

/** A point in CSS pixels. */
export interface Point {
  x: number;
  y: number;
}

/**
 * The layout viewport's size, and while the page is pinch-zoomed, the part of it in sight and
 * where the layout viewport's corner lies in client coordinates.
 */
export interface ViewportReading extends Size {
  /** Undefined at rest. */
  sight?: Sight;
  /** Undefined at rest. */
  origin?: Point;
}

/**
 * Whether the page is pinch-zoomed in.
 *
 * @param visual - The browser's visual viewport, where it has one
 * @returns True while magnified
 */
export function isPinched(visual: VisualViewportLike | null | undefined): boolean {
  return !!visual && typeof visual.scale === 'number' && visual.scale > PINCHED_ABOVE;
}

/**
 * The layout viewport's size: the window's at rest, and while pinched the larger of the window's
 * and the root's, as WebKit then reports the magnified part through the window.
 *
 * @param inner - The window's `innerWidth` and `innerHeight`
 * @param root - The root element's `clientWidth` and `clientHeight`
 * @param pinched - Whether the page is pinch-zoomed
 * @returns The layout viewport's size
 */
export function layoutSize(inner: Size, root: Size, pinched: boolean): Size {
  if (!pinched) return inner;
  return {
    width: Math.max(inner.width, root.width),
    height: Math.max(inner.height, root.height),
  };
}

/**
 * The part of the layout viewport in sight while the page is pinch-zoomed: the visual viewport,
 * kept within the layout viewport, which a page bouncing at its edge can overshoot. Undefined at
 * rest, or where the browser reports no size.
 *
 * @param visual - The browser's visual viewport
 * @param layout - The layout viewport's size
 * @returns The part in sight, or undefined
 */
export function pinchedSight(
  visual: VisualViewportLike | null | undefined,
  layout: Size,
): Sight | undefined {
  if (!visual || !isPinched(visual)) return undefined;
  const { width, height } = visual;
  if (!(typeof width === 'number' && width > 0) || !(typeof height === 'number' && height > 0)) {
    return undefined;
  }
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  const left = clamp(visual.offsetLeft ?? 0, layout.width);
  const top = clamp(visual.offsetTop ?? 0, layout.height);
  return {
    left,
    top,
    right: Math.max(left, clamp((visual.offsetLeft ?? 0) + width, layout.width)),
    bottom: Math.max(top, clamp((visual.offsetTop ?? 0) + height, layout.height)),
  };
}

/**
 * Where the layout viewport's corner lies in client coordinates: the visual viewport's page
 * position, less its offset in the layout viewport, less the window's scroll, from which client
 * coordinates are measured. 0 where client coordinates start at the layout viewport, as in
 * Chrome; the visual viewport's offset, negated, where they start at the visual viewport. A
 * browser without the page position counts as the first.
 *
 * @param visual - The browser's visual viewport
 * @param scroll - The window's `scrollX` and `scrollY`
 * @returns The corner
 */
export function layoutOrigin(visual: VisualViewportLike, scroll: Point): Point {
  const left = visual.offsetLeft ?? 0;
  const top = visual.offsetTop ?? 0;
  return {
    x: typeof visual.pageLeft === 'number' ? visual.pageLeft - left - scroll.x : 0,
    y: typeof visual.pageTop === 'number' ? visual.pageTop - top - scroll.y : 0,
  };
}

/**
 * A box measured in client coordinates, in the layout viewport's, where `position: fixed`
 * places: moved by the layout viewport's corner (`layoutOrigin`). The same box where there is no
 * corner, at rest, or it lies at 0.
 *
 * @param box - The box
 * @param origin - The layout viewport's corner in client coordinates
 * @returns The box in the layout viewport's coordinates
 */
export function inLayout<T extends { left: number; right: number; top: number; bottom: number }>(
  box: T,
  origin: Point | undefined,
): T {
  if (!origin || (origin.x === 0 && origin.y === 0)) return box;
  return {
    ...box,
    left: box.left - origin.x,
    right: box.right - origin.x,
    top: box.top - origin.y,
    bottom: box.bottom - origin.y,
  };
}

/**
 * Reads a window: its layout viewport's size (`layoutSize`), and while it is pinch-zoomed the
 * part in sight (`pinchedSight`) and the layout viewport's corner in client coordinates
 * (`layoutOrigin`). At rest this is `innerWidth` and `innerHeight` alone.
 *
 * @param view - The window
 * @returns What placing reads
 */
export function readViewport(view: Window = window): ViewportReading {
  const visual = view.visualViewport;
  const inner = { width: view.innerWidth, height: view.innerHeight };
  if (!visual || !isPinched(visual)) return inner;
  const root = view.document.documentElement;
  const size = layoutSize(
    inner,
    { width: root?.clientWidth ?? 0, height: root?.clientHeight ?? 0 },
    true,
  );
  const sight = pinchedSight(visual, size);
  if (!sight) return size;
  return {
    ...size,
    sight,
    origin: layoutOrigin(visual, { x: view.scrollX ?? 0, y: view.scrollY ?? 0 }),
  };
}

/**
 * Whether the layout viewport is narrower than a width, as a media query measures it: with its
 * scrollbar, as `innerWidth` is at rest, which a pinch does not change. While the page is pinched
 * WebKit's window is the magnified part's and the root's leaves the scrollbar out, so neither
 * can say. Without media queries, the layout width read.
 *
 * @param view - The window
 * @param px - The width
 * @param reading - The viewport, as read now
 * @returns True where it is narrower
 */
export function layoutNarrowerThan(view: Window, px: number, reading: ViewportReading): boolean {
  if (!reading.sight) return reading.width < px;
  const query = view.matchMedia?.(`(min-width: ${px}px)`);
  return typeof query?.matches === 'boolean' ? !query.matches : reading.width < px;
}
