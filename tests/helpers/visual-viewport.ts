import { onTestFinished, vi } from 'vitest';

/**
 * A phone's visual viewport, which its on-screen keyboard shrinks, for the panels that stand
 * above the keyboard (`popover-shell.ts`).
 *
 * Most mobile browsers shrink only the visual viewport for the keyboard, so the window keeps its
 * height while `visualViewport.height` drops by the keyboard's, and `offsetTop` grows where the
 * browser pans the page to keep a field in view. happy-dom has no visual viewport, so this one is
 * installed on the window for the test and removed once it finishes. Install it before the panel
 * opens: the panel takes hold of the visual viewport as it opens.
 *
 * @returns The viewport, with `keyboard` to set the band of the window in sight, `pan` to move
 *   that band down as a browser pans, and `listening` to count the listeners left on it
 */
export function fakeViewport() {
  const listeners = new Map<string, Set<() => void>>();
  const viewport = {
    offsetTop: 0,
    height: window.innerHeight,
    addEventListener: (type: string, listener: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener: (type: string, listener: () => void) =>
      listeners.get(type)?.delete(listener),
    listening: () => [...listeners.values()].reduce((count, set) => count + set.size, 0),
    /**
     * Sets the band of the window in sight: `px` out of sight at its foot, under the keyboard,
     * and `offsetTop` out of sight at its top. 0 and 0 lower the keyboard.
     *
     * @param px - How much of the window's foot is out of sight
     * @param offsetTop - How much of its top is out of sight
     */
    keyboard(px: number, offsetTop = 0) {
      viewport.offsetTop = offsetTop;
      viewport.height = window.innerHeight - px - offsetTop;
      listeners.get('resize')?.forEach((listener) => listener());
    },
    /**
     * Pans the band in sight down the window, as a browser does to keep a field in view above the
     * keyboard: the band keeps its height, and the visual viewport says so with a scroll.
     *
     * @param offsetTop - How far down the window the band now starts
     */
    pan(offsetTop: number) {
      viewport.offsetTop = offsetTop;
      listeners.get('scroll')?.forEach((listener) => listener());
    },
  };
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  onTestFinished(() => {
    delete (window as { visualViewport?: unknown }).visualViewport;
  });
  return viewport;
}

/**
 * A page pinch-zoomed in, for the panels and menus placed inside the part in sight
 * (`pinch-zoom.ts`).
 *
 * The layout viewport keeps its size, which the root's client size reports, and the visual
 * viewport is the magnified part of it: the layout's size over the scale, from `offsetLeft` and
 * `offsetTop`. Chrome goes on reporting the layout viewport through the window's size; WebKit
 * reports the visual viewport there (`webkit`). Chrome measures client coordinates from the layout
 * viewport; WebKit's source measures them from the visual viewport (`visualClient`, WebKit's by
 * default), which the window's scroll and the visual viewport's page position say. The page
 * starts unscrolled (`scrollPage` scrolls it). Media queries measure the layout viewport with its
 * scrollbar, as the specification asks, or at `media` where a test says otherwise. Installed for
 * the test and removed once it finishes, with the window's and the root's sizes put back.
 *
 * @param pinch - The layout viewport's size, the scale, where the part in sight starts, and
 *   how the browser reports it
 * @returns The viewport, with `pan` and `zoom` to move it as a pinch does, which send the events
 *   a browser sends
 */
export function fakePinch(pinch: {
  width: number;
  height: number;
  scale: number;
  left: number;
  top: number;
  webkit?: boolean;
  /** Whether client coordinates start at the visual viewport; WebKit's by default. */
  visualClient?: boolean;
  /** The root's width short of the window's, for a scrollbar that takes room. */
  scrollbar?: number;
  /** The width media queries measure, the window's by default. */
  media?: number;
}) {
  const visualClient = pinch.visualClient ?? !!pinch.webkit;
  const listeners = new Map<string, Set<() => void>>();
  const send = (type: string) => listeners.get(type)?.forEach((listener) => listener());
  /** How far the page is scrolled: the layout viewport's place on it. */
  const scroll = { x: 0, y: 0 };
  // A browser that moves the window's scroll with the part in sight says so first, as WebKit
  // sends the document's scroll before the visual viewport's.
  const scrollWindow = () => document.dispatchEvent(new Event('scroll'));
  const viewport = {
    offsetLeft: pinch.left,
    offsetTop: pinch.top,
    scale: pinch.scale,
    get width() {
      return pinch.width / viewport.scale;
    },
    get height() {
      return pinch.height / viewport.scale;
    },
    get pageLeft() {
      return scroll.x + viewport.offsetLeft;
    },
    get pageTop() {
      return scroll.y + viewport.offsetTop;
    },
    addEventListener: (type: string, listener: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener: (type: string, listener: () => void) =>
      listeners.get(type)?.delete(listener),
    /** Moves the part in sight across the page, as a two-finger pan does. */
    pan(left: number, top: number) {
      viewport.offsetLeft = left;
      viewport.offsetTop = top;
      if (visualClient) scrollWindow();
      send('scroll');
    },
    /** Magnifies to a new scale about a new corner, as a pinch does. */
    zoom(scale: number, left: number, top: number) {
      viewport.scale = scale;
      viewport.offsetLeft = left;
      viewport.offsetTop = top;
      if (pinch.webkit) window.dispatchEvent(new Event('resize'));
      if (visualClient) scrollWindow();
      send('resize');
      send('scroll');
    },
    /** Scrolls the page under the part in sight, which keeps its place on the screen. */
    scrollPage(x: number, y: number) {
      scroll.x = x;
      scroll.y = y;
      scrollWindow();
      send('scroll');
    },
  };
  const root = document.documentElement;
  const saved = { width: window.innerWidth, height: window.innerHeight };
  const pinched = () => viewport.scale > 1;
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    get: () => (pinch.webkit && pinched() ? viewport.width : pinch.width),
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    get: () => (pinch.webkit && pinched() ? viewport.height : pinch.height),
  });
  Object.defineProperty(root, 'clientWidth', {
    configurable: true,
    get: () => pinch.width - (pinch.scrollbar ?? 0),
  });
  Object.defineProperty(root, 'clientHeight', { configurable: true, get: () => pinch.height });
  const scrolls = ['scrollX', 'scrollY'].map(
    (key) => [key, Object.getOwnPropertyDescriptor(window, key)] as const,
  );
  Object.defineProperty(window, 'scrollX', {
    configurable: true,
    get: () => (visualClient && pinched() ? viewport.pageLeft : scroll.x),
  });
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => (visualClient && pinched() ? viewport.pageTop : scroll.y),
  });
  const prior = window.matchMedia?.bind(window);
  vi.stubGlobal('matchMedia', (query: string) => {
    const width = /^\((min|max)-width:\s*([\d.]+)px\)$/.exec(query);
    if (!width) return prior ? prior(query) : ({ matches: false } as MediaQueryList);
    const px = Number(width[2]);
    const at = pinch.media ?? pinch.width;
    return { matches: width[1] === 'min' ? at >= px : at <= px } as MediaQueryList;
  });
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  onTestFinished(() => {
    delete (window as { visualViewport?: unknown }).visualViewport;
    delete (root as { clientWidth?: unknown }).clientWidth;
    delete (root as { clientHeight?: unknown }).clientHeight;
    for (const [key, descriptor] of scrolls) {
      if (descriptor) Object.defineProperty(window, key, descriptor);
      else delete (window as unknown as Record<string, unknown>)[key];
    }
    vi.unstubAllGlobals();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: saved.width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: saved.height });
  });
  return viewport;
}
