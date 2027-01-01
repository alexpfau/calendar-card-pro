/**
 * Cards far out of the window (backlog item 1090): their bodies give up the boxes Safari would go through
 * for each step of a scroll, and have them back before anybody sees them or anything measures them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FarCard } from '../src/rendering/far-cards';
import { RESTS } from '../src/utils/rests';

const WINDOW = 1000;
const HIGH = 600;

/** A page of cards one under the other, scrolled by `scrollTo`, with no layout of its own. */
let scrolled = 0;
let made: FarCard[] = [];

const settle = (ms = 400) => vi.advanceTimersByTime(ms);

const scrollTo = (top: number) => {
  scrolled = top;
  document.dispatchEvent(new Event('scroll'));
};

interface Made {
  readonly far: FarCard;
  readonly host: HTMLElement;
  readonly frame: HTMLElement;
  readonly area: HTMLElement;
  /** Where it is down the page, and how large. */
  readonly box: { top: number; width: number; height: number };
  keeps: boolean;
}

const card = (top: number): Made => {
  const host = document.createElement('div');
  const frame = document.createElement('div');
  const area = document.createElement('div');
  frame.append(area);
  host.attachShadow({ mode: 'open' }).append(frame);
  document.body.append(host);
  const box = { top, width: 400, height: HIGH };
  host.getBoundingClientRect = () => new DOMRect(0, box.top - scrolled, box.width, box.height);
  frame.style.height = `${HIGH}px`;
  const one: Made = {
    far: new FarCard({ card: () => host, frame: () => frame, keepsBoxes: () => one.keeps }),
    host,
    frame,
    area,
    box,
    keeps: false,
  };
  one.far.join();
  made.push(one.far);
  return one;
};

/** As many, each below the last. */
const cards = (count: number) => Array.from({ length: count }, (_, at) => card(at * HIGH));

const resting = (all: ReadonlyArray<Made>) =>
  all.map(({ far }) => (far.rests ? '·' : '#')).join('');

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('innerHeight', WINDOW);
  scrolled = 0;
});

afterEach(() => {
  for (const far of made) far.leave();
  made = [];
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a page with one card', () => {
  it('has nothing listen, and the card keep its boxes wherever it is', () => {
    const listens = [window, document, Element.prototype].map((on) =>
      vi.spyOn(on as EventTarget, 'addEventListener'),
    );
    const one = card(9000);
    one.far.drawn();
    expect(vi.getTimerCount()).toBe(0);
    settle(5000);
    expect(one.far.rests).toBe(false);
    for (const heard of listens) expect(heard).not.toHaveBeenCalled();
  });

  it('is one again as the others leave, with its boxes', () => {
    const [near, far] = [card(0), card(9000)];
    settle();
    expect(far.far.rests).toBe(true);
    near.far.leave();
    expect(far.far.rests).toBe(false);
    scrollTo(10);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a page with several', () => {
  it('has those rest that are more than a window and a half out, one after the other', () => {
    const all = cards(8);
    expect(resting(all)).toBe('########');
    settle();
    expect(resting(all)).toBe('#####·##');
    settle(60);
    expect(resting(all)).toBe('#####··#');
    settle(60);
    expect(resting(all)).toBe('#####···');
  });

  it('keeps the height of one at rest', () => {
    const { frame, far } = (card(0), card(9000));
    settle();
    expect(frame.hasAttribute(RESTS)).toBe(true);
    expect(frame.style.getPropertyValue('--calendar-card-rest-height')).toBe(
      'calc(600px + 0.005px)',
    );
    far.wake();
    expect(frame.hasAttribute(RESTS)).toBe(false);
    expect(frame.style.getPropertyValue('--calendar-card-rest-height')).toBe('');
  });

  it('wakes what a scroll leads to in the same event, more than a window before it is seen', () => {
    const all = cards(12);
    settle(1000);
    expect(resting(all)).toBe('#####·······');
    // The sixth begins at 3,000: a window and a quarter below the window's end at 750.
    scrollTo(740);
    scrollTo(749);
    expect(all[5].far.rests).toBe(false);
  });

  it('wakes further ahead the faster a scroll goes', () => {
    const all = cards(14);
    settle(1000);
    scrollTo(0);
    scrollTo(200);
    // Six such steps on, the window ends at 2,400: what begins before 3,650 is near by then.
    const wakes = () => all.map(({ far }) => !far.rests).lastIndexOf(true);
    scrollTo(400);
    expect(wakes()).toBe(6);
    // Slowly, it is what begins before 2,650.
    const slow = cards(14);
    for (const each of all) each.far.leave();
    scrollTo(0);
    settle(2000);
    scrollTo(400);
    scrollTo(401);
    expect(slow.map(({ far }) => !far.rests).lastIndexOf(true)).toBeLessThan(6);
  });

  it('wakes everything in view at once after a jump', () => {
    const all = cards(20);
    settle(3000);
    scrollTo(7000);
    for (const { far, box } of all) {
      if (box.top + HIGH > scrolled && box.top < scrolled + WINDOW) expect(far.rests).toBe(false);
    }
    settle(3000);
    expect(resting(all)).toBe('·········#######····');
  });

  it('hears a scroll of what is in a shadow root around it', () => {
    const around = document.createElement('div');
    const scroller = document.createElement('div');
    around.attachShadow({ mode: 'open' }).append(scroller);
    document.body.append(around);
    card(0);
    const far = card(9000);
    far.far.leave();
    scroller.append(far.host);
    far.far.join();
    settle();
    expect(far.far.rests).toBe(true);
    scrolled = 9000;
    scroller.dispatchEvent(new Event('scroll'));
    expect(far.far.rests).toBe(false);
  });

  it('wakes one that something else than a scroll brings near, as told by the browser', () => {
    let nears: (seen: Array<{ isIntersecting: boolean }>) => void = () => undefined;
    const watches = new Set<Element>();
    let margin: string | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(heard: typeof nears, options: { rootMargin?: string }) {
          nears = heard;
          margin = options.rootMargin;
        }
        observe = (each: Element) => watches.add(each);
        unobserve = (each: Element) => watches.delete(each);
        disconnect = () => watches.clear();
      },
    );
    card(0);
    const { far, host, box } = card(9000);
    const next = card(9600);
    settle(1000);
    expect([...watches]).toEqual([host, next.host]);
    expect(margin).toBe('125% 0px');
    nears([{ isIntersecting: false }]);
    expect(far.rests).toBe(true);
    box.top = 1900;
    next.box.top = 2000;
    nears([{ isIntersecting: true }]);
    expect([far.rests, next.far.rests]).toEqual([false, true]);
    // The other, a window away as well, once the page has settled.
    settle();
    expect(next.far.rests).toBe(false);
    expect(watches.size).toBe(0);
  });

  it('has one left behind rest in a scroll that never stops', () => {
    const all = cards(20);
    settle(3000);
    for (let top = 0; top <= 9000; top += 100) {
      scrollTo(top);
      vi.advanceTimersByTime(16);
    }
    expect(resting(all.slice(0, 10))).toMatch(/^·{6}/);
  });

  it('leaves the boxes to one that needs them', () => {
    card(0);
    const edited = card(9000);
    edited.keeps = true;
    settle(2000);
    expect(edited.far.rests).toBe(false);
  });

  it('has what was scrolled where it was, where a browser has it back short of that', () => {
    card(0);
    const { far, area } = card(9000);
    area.scrollTop = 223;
    area.scrollLeft = 40;
    settle();
    expect(far.rests).toBe(true);
    area.scrollTop = 183;
    area.scrollLeft = 0;
    far.wake();
    expect([area.scrollTop, area.scrollLeft]).toEqual([223, 40]);
  });
});

describe('the height of one at rest', () => {
  it('is measured again as the card is given another size, and not for rounding', () => {
    card(0);
    const { far, box } = card(9000);
    settle();
    box.height += 0.3;
    expect(far.sized()).toBe(true);
    box.width = 380;
    expect(far.sized()).toBe(false);
    expect(far.rests).toBe(false);
    settle();
    box.height = 700;
    expect(far.sized()).toBe(false);
  });

  it('is measured again after the window has another, by which it may go', () => {
    card(0);
    const all = [card(9000), card(9600)];
    settle(1000);
    for (const { frame } of all) frame.style.height = '500px';
    window.dispatchEvent(new Event('resize'));
    settle(1000);
    for (const { far, frame } of all) {
      expect(far.rests).toBe(true);
      expect(frame.style.getPropertyValue('--calendar-card-rest-height')).toContain('500px');
    }
  });

  it('is measured again as a font has loaded, with every card awake to measure its text', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    card(0);
    const { far } = card(9000);
    settle();
    fonts.dispatchEvent(new Event('loadingdone'));
    expect(far.rests).toBe(false);
    settle();
    expect(far.rests).toBe(true);
    delete (document as { fonts?: unknown }).fonts;
  });
});

describe('somebody who goes through the page', () => {
  const press = (key: string, held: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key, ...held }));

  it.each([
    ['Tab', {}],
    ['F3', {}],
    ['f', { metaKey: true }],
    ['f', { ctrlKey: true }],
    ['g', { metaKey: true }],
  ])('by %s %o finds every card whole for a while', (key, held) => {
    const all = cards(8);
    settle(1000);
    press(key, held);
    expect(resting(all)).toBe('########');
    settle(4 * 60_000);
    scrollTo(10);
    settle(1000);
    expect(resting(all)).toBe('########');
    settle(2 * 60_000);
    expect(resting(all)).toBe('#####···');
  });

  it('by another key does not', () => {
    const all = cards(8);
    settle(1000);
    press('f');
    press('ArrowDown');
    expect(resting(all)).toBe('#####···');
  });
});
