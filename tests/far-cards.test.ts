/**
 * Cards far out of the window (backlog item 1090): their bodies give up the boxes Safari would go through
 * for each step of a scroll, and have them back before anybody sees them or anything measures them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FarCard } from '../src/rendering/far-cards';
import { ANEW, RESTS } from '../src/utils/rests';

const WINDOW = 1000;
const HIGH = 600;

/** A page of cards one under the other, scrolled by `scrollTo`, with no layout of its own. */
let scrolled = 0;
let made: FarCard[] = [];

const settle = (ms = 400) => vi.advanceTimersByTime(ms);

/** By nobody's hand, as a screen reader has what it comes to scrolled into view. */
const comesTo = (top: number) => {
  scrolled = top;
  document.dispatchEvent(new Event('scroll'));
};

const scrollTo = (top: number) => {
  window.dispatchEvent(new Event('wheel'));
  comesTo(top);
};

/** What the page's `IntersectionObserver` was made with, and watches. */
const near = {
  tell: (() => undefined) as (seen: Array<{ isIntersecting: boolean }>) => void,
  margin: undefined as string | undefined,
  watches: new Set<Element>(),
};

interface Made {
  readonly far: FarCard;
  readonly host: HTMLElement;
  readonly frame: HTMLElement;
  readonly area: HTMLElement;
  /** Where it is down the page, and how large. */
  readonly box: { top: number; width: number; height: number };
  keeps: boolean;
  /** How wide it is without its body. */
  bare: number;
}

const card = (top: number): Made => {
  const host = document.createElement('div');
  const frame = document.createElement('div');
  const area = document.createElement('div');
  frame.append(area);
  host.attachShadow({ mode: 'open' }).append(frame);
  document.body.append(host);
  const box = { top, width: 400, height: HIGH };
  host.getBoundingClientRect = () => {
    const width = frame.hasAttribute(RESTS) ? Math.min(one.bare, box.width) : box.width;
    return new DOMRect(0, box.top - scrolled, width, box.height);
  };
  frame.style.height = `${HIGH}px`;
  const one: Made = {
    far: new FarCard({
      card: () => host,
      frame: () => frame,
      keepsBoxes: () => one.keeps,
      name: () => `Card at ${box.top}`,
    }),
    host,
    frame,
    area,
    box,
    keeps: false,
    bare: Infinity,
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
  vi.stubGlobal('CSS', { supports: () => false });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(heard: typeof near.tell, options: { rootMargin?: string }) {
        near.tell = heard;
        near.margin = options.rootMargin;
      }
      observe = (each: Element) => near.watches.add(each);
      unobserve = (each: Element) => near.watches.delete(each);
      disconnect = () => near.watches.clear();
    },
  );
  near.watches.clear();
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
    expect(resting(all)).toBe('#######·');
    settle(60);
    expect(resting(all)).toBe('######··');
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

  /** A scroll that goes on, a step a frame. */
  const goes = (from: number, until: number, step: number, each = () => undefined as void) => {
    const way = Math.sign(until - from);
    for (let top = from; (until - top) * way >= 0; top += way * step) {
      scrollTo(top);
      each();
      settle(16);
    }
  };
  const furthest = (all: ReadonlyArray<Made>) =>
    all.reduce((most, { far }, at) => (far.rests ? most : at), 0);

  it('wakes further ahead the faster a scroll goes', () => {
    const all = cards(30);
    settle(3000);
    // 625 px a second: 375 more, so what begins before the window's end at 1,200, 1,250 and those.
    goes(0, 200, 10);
    expect(furthest(all)).toBe(4);
    // 6,250 px a second: 3,750 more.
    goes(200, 1200, 100);
    expect(furthest(all)).toBe(11);
  });

  it('wakes one card a step in a fling, so early that none is seen without its body', () => {
    const all = cards(30);
    settle(3000);
    let had = all.filter(({ far }) => !far.rests).length;
    goes(0, 12_000, 120, () => {
      const has = all.filter(({ far }) => !far.rests).length;
      expect(has - had).toBeLessThanOrEqual(1);
      had = has;
      for (const { far, box } of all) {
        if (box.top + HIGH > scrolled && box.top < scrolled + WINDOW) expect(far.rests).toBe(false);
      }
    });
    // None of them was put to rest on the way either, as it may well come back.
    expect(resting(all.slice(0, 20))).toBe('#'.repeat(20));
  });

  it('wakes what is in view by the next step at once', () => {
    const all = cards(20);
    settle(3000);
    scrollTo(0);
    settle(200);
    scrollTo(1500);
    const at = (top: number) => all.find(({ box }) => box.top === top)!.far.rests;
    expect([at(2400), at(3000), at(3600), at(4800)]).toEqual([false, false, false, true]);
  });

  it('wakes everything in view at once after a jump', () => {
    const all = cards(20);
    settle(3000);
    scrollTo(7000);
    for (const { far, box } of all) {
      if (box.top + HIGH > scrolled && box.top < scrolled + WINDOW) expect(far.rests).toBe(false);
    }
    settle(6000);
    expect(resting(all)).toBe('·········#######····');
  });

  it('wakes those further on that way in the pause after a scroll, one after the other', () => {
    const all = cards(30);
    settle(3000);
    goes(0, 3000, 20);
    const [first, last] = [
      all.findIndex(({ far }) => !far.rests),
      all.map(({ far }) => far.rests).lastIndexOf(false),
    ];
    settle(200);
    expect(all.map(({ far }) => far.rests).lastIndexOf(false)).toBe(last + 2);
    settle(1000);
    // The window ends at 4,000: three and a half more, and the one that begins before those.
    expect(all.map(({ far }) => far.rests).lastIndexOf(false)).toBe(12);
    expect(all.findIndex(({ far }) => !far.rests)).toBe(first);
    // Nobody went on, so they rest again as well as what is behind.
    settle(6000);
    expect(resting(all)).toBe('··########' + '·'.repeat(20));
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
    window.dispatchEvent(new Event('wheel'));
    scrolled = 9000;
    scroller.dispatchEvent(new Event('scroll'));
    expect(far.far.rests).toBe(false);
  });

  it('wakes one that something else than a scroll brings near, as told by the browser', () => {
    card(0);
    const { far, host, box } = card(9000);
    const next = card(9600);
    settle(1000);
    expect([...near.watches]).toEqual([host, next.host]);
    expect(near.margin).toBe('125% 0px');
    near.tell([{ isIntersecting: false }]);
    expect(far.rests).toBe(true);
    box.top = 1900;
    next.box.top = 2000;
    near.tell([{ isIntersecting: true }]);
    expect([far.rests, next.far.rests]).toEqual([false, false]);
    expect(near.watches.size).toBe(0);
  });

  it('has none rest that a long scroll goes to', () => {
    const all = [card(0), card(4200), card(4800), card(5400)];
    settle(3000);
    expect(resting(all)).toBe('#···');
    for (const { far } of all) far.wake();
    goes(0, 400, 10);
    expect(resting(all)).toBe('####');
    // Back from there, they are what is left behind, the furthest first.
    goes(400, 320, 10);
    expect(resting(all)).toBe('###·');
  });

  it.each([
    ['down', 0, 300],
    ['up', 12_000, 11_700],
  ])('comes to a stand-still after a scroll %s a page of many', (_name, from, until) => {
    // In three columns, which has as many come back in the pause as take longer than the rest waits.
    const all = Array.from({ length: 121 }, (_, at) => card(Math.floor(at / 3) * HIGH));
    scrolled = from;
    settle(20_000);
    const turns = vi.fn();
    for (const { frame } of all) {
      const [sets, takes] = [frame.setAttribute, frame.removeAttribute];
      frame.setAttribute = (name, value) => {
        if (name === RESTS) turns(frame, 'rests');
        sets.call(frame, name, value);
      };
      frame.removeAttribute = (name) => {
        if (name === RESTS) turns(frame, 'wakes');
        takes.call(frame, name);
      };
    }
    goes(from, until, 20);
    // A draw has the page looked over sooner, while cards are still coming back.
    all[0].far.drawn();
    settle(20_000);
    const rested = turns.mock.calls.length;
    expect(rested).toBeGreaterThan(8);
    for (const { frame } of all) {
      const own = turns.mock.calls.filter(([each]) => each === frame).map(([, turn]) => turn);
      expect([[], ['wakes'], ['rests'], ['wakes', 'rests']]).toContainEqual(own);
    }
    settle(60_000);
    expect(turns).toHaveBeenCalledTimes(rested);
    expect(vi.getTimerCount()).toBe(0);
    // And every card more than a window and a half out does rest by then.
    const out = ({ top, bottom }: DOMRect) => Math.max(0, top - WINDOW, -bottom) / WINDOW;
    for (const { far, host } of all) {
      expect(far.rests).toBe(out(host.getBoundingClientRect()) > 1.5);
    }
  });

  it('has cards rest on a page built anew while those of the last one were coming back', () => {
    const before = cards(30);
    settle(3000);
    goes(0, 1000, 20);
    settle(200);
    // The next card is due in a moment, as a view is left.
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    for (const { far } of before) far.leave();
    expect(vi.getTimerCount()).toBe(0);
    scrolled = 0;
    const after = cards(8);
    settle(3000);
    expect(resting(after)).toBe('#####···');
    goes(0, 100, 10);
    settle(10_000);
    expect(resting(after)).toBe('#####···');
  });

  it('has them rest while something else on the page scrolls on and on', () => {
    const all = cards(8);
    for (let at = 0; at < 20; at += 1) {
      settle(100);
      document.dispatchEvent(new Event('scroll'));
    }
    expect(resting(all)).toBe('#####···');
  });

  it('has one left behind rest in a scroll that never stops', () => {
    const all = cards(20);
    settle(3000);
    goes(0, 9000, 20);
    expect(resting(all.slice(0, 10))).toMatch(/^·{6}/);
  });

  it('has none rest before what its last draw asked for has been measured', () => {
    card(0);
    const { far } = card(9000);
    settle(390);
    // The page is about to be looked over for what came before.
    far.draws();
    far.drawn();
    settle(390);
    expect(far.rests).toBe(false);
    settle(500);
    expect(far.rests).toBe(true);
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

describe('what the passing time alone asks for', () => {
  /** A card at rest, 9 windows down a page of two, with a draw put off. */
  const owing = (...tops: number[]) => {
    card(0);
    const all = (tops.length ? tops : [9000]).map((top) => {
      const one = card(top);
      const draw = vi.fn(() => {
        one.far.draws();
        one.far.drawn();
      });
      return Object.assign(one, { draw });
    });
    settle(4000);
    for (const { far, draw } of all) {
      expect(far.putsOff(draw)).toBe(true);
      // Another minute's, before it drew.
      far.putsOff(draw);
    }
    for (const { far, draw } of all) {
      expect(far.rests).toBe(true);
      expect(draw).not.toHaveBeenCalled();
    }
    return all;
  };
  /** Scrolls on to there, a step every 16 ms. */
  const scrollOn = (to: number, step: number) => {
    while (scrolled < to) {
      vi.advanceTimersByTime(16);
      scrollTo(Math.min(to, scrolled + step));
    }
  };

  it('is drawn while nobody scrolls, one card after the other, and each rests again', () => {
    const all = owing(9000, 10_000, 11_000);
    const state = () =>
      all.map(({ far, draw }) => `${far.rests ? '·' : '#'}${draw.mock.calls.length}`).join(' ');
    const seen = [state()];
    let last = 0;
    for (let ms = 10; ms < 8000; ms += 10) {
      settle(10);
      if (state() === seen[seen.length - 1]) continue;
      seen.push(state());
      // Some frames between any two steps.
      expect(ms - last).toBeGreaterThanOrEqual(50);
      last = ms;
    }
    // The nearest first.
    expect(seen).toEqual([
      '·0 ·0 ·0',
      '#0 ·0 ·0',
      '#1 ·0 ·0',
      '·1 ·0 ·0',
      '·1 #0 ·0',
      '·1 #1 ·0',
      '·1 ·1 ·0',
      '·1 ·1 #0',
      '·1 ·1 #1',
      '·1 ·1 ·1',
    ]);
    // And nothing more until the time asks again.
    settle(60_000);
    expect(state()).toBe('·1 ·1 ·1');
    all[1].far.putsOff(all[1].draw);
    settle(3000);
    expect(state()).toBe('·1 ·2 ·1');
  });

  it('waits until the page has stood still, and no finger is on it', () => {
    const [{ draw }] = owing(20_000);
    // Each pause is long enough for what waits for one, and too short for this.
    for (let top = 1; top < 20; top++) {
      scrollTo(top);
      settle(900);
    }
    expect(draw).not.toHaveBeenCalled();
    const touch = (type: string, touches: unknown[]) =>
      window.dispatchEvent(Object.assign(new Event(type), { touches }));
    touch('touchstart', [1]);
    settle(10_000);
    expect(draw).not.toHaveBeenCalled();
    touch('touchend', []);
    settle(3000);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  /** The card in the window. */
  const inView = () => {
    const one = card(300);
    one.area.getBoundingClientRect = () => new DOMRect(0, 300, 400, 300);
    return one;
  };
  const finger = (on: EventTarget, type: string, touches: unknown[]) =>
    on.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true, composed: true }), { touches }),
    );

  it.each<[string, (area: HTMLElement) => void]>([
    [
      'a list in a card, once the finger is off it',
      (area) => area.dispatchEvent(new Event('scroll')),
    ],
    [
      'a card under a wheel',
      (area) => area.dispatchEvent(new Event('wheel', { bubbles: true, composed: true })),
    ],
    ['a list beside the cards', () => comesTo(0)],
  ])('waits for what moves no card: %s', (_what, moves) => {
    const [{ draw }] = owing();
    const { area } = inView();
    finger(area, 'touchstart', [1]);
    finger(area, 'touchend', []);
    for (let ms = 0; ms < 10_000; ms += 100) {
      moves(area);
      settle(100);
    }
    expect(draw).not.toHaveBeenCalled();
    settle(3000);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('measures no list that is scrolled once the cards are gone', () => {
    owing();
    const { area } = inView();
    const measured = vi.spyOn(area, 'getBoundingClientRect');
    finger(area, 'touchstart', [1]);
    area.dispatchEvent(new Event('scroll'));
    expect(measured).toHaveBeenCalledTimes(1);
    for (const far of made) far.leave();
    area.dispatchEvent(new Event('scroll'));
    expect(measured).toHaveBeenCalledTimes(1);
  });

  it('waits for a finger that comes down between the two steps, unless the card is in view', () => {
    for (const isSeen of [false, true]) {
      scrolled = 0;
      const [one] = owing(20_000);
      while (one.far.rests) settle(10);
      finger(window, 'touchstart', [1]);
      if (isSeen) one.box.top = 500;
      settle(5000);
      expect(one.draw).toHaveBeenCalledTimes(isSeen ? 1 : 0);
      // It waits at rest, as any other.
      expect(one.far.rests).toBe(!isSeen);
      finger(window, 'touchend', []);
      settle(3000);
      expect(one.draw).toHaveBeenCalledTimes(1);
    }
  });

  it('is not kept waiting by what goes back to its place in the one that wakes', () => {
    const [{ far, draw, area }] = owing();
    finger(area, 'touchstart', [1]);
    finger(area, 'touchend', []);
    while (far.rests) settle(10);
    area.getBoundingClientRect = () => new DOMRect(0, 9000, 400, 300);
    settle(30);
    area.dispatchEvent(new Event('scroll'));
    settle(40);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('comes round to each, on a page of more cards than a minute is enough for', () => {
    const all = owing(...Array.from({ length: 45 }, (_, at) => 9000 + at * 100));
    let left: typeof all = [];
    for (let minute = 0; minute < 5; minute++) {
      all.forEach(({ draw }) => draw.mockClear());
      settle(60_000);
      // None is left out twice running.
      for (const { draw } of left) expect(draw).toHaveBeenCalled();
      left = all.filter(({ draw }) => draw.mock.calls.length === 0);
      expect(left.length).toBeGreaterThan(0);
      for (const { far, draw } of all) far.putsOff(draw);
    }
  });

  // Begun at either of the two steps a card takes.
  it.each([0, 60])('waits for the many a scroll has woken, begun %i ms later', (later) => {
    const all = owing(...Array.from({ length: 30 }, (_, at) => 2700 + at * 100));
    settle(later);
    scrollTo(20);
    const drawn = () => all.filter(({ draw }) => draw.mock.calls.length > 0).length;
    for (let ms = 0; ms < 5000; ms += 5) {
      settle(5);
      // Never two that are awake and still to draw.
      const waiting = all.filter(({ far, draw }) => !far.rests && !draw.mock.calls.length);
      expect(waiting.length).toBeLessThanOrEqual(1);
    }
    expect(drawn()).toBeGreaterThan(15);
  });

  it('is left alone in a tab nobody sees, and done once the time asks again', () => {
    const [{ far, draw }] = owing();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    settle(60_000);
    expect(draw).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    far.putsOff(draw);
    settle(3000);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('is drawn at once in one that has its boxes', () => {
    card(0);
    const { far } = card(9000);
    expect(far.putsOff(() => undefined)).toBe(false);
  });

  it('is drawn in the step after the one that wakes it, before it comes into view', () => {
    const [{ far, draw }] = owing();
    while (far.rests) scrollOn(scrolled + 20, 20);
    expect(draw).not.toHaveBeenCalled();
    scrollOn(scrolled + 20, 20);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(scrolled).toBeLessThan(7500);
    scrollOn(9000, 20);
    settle(3000);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('is drawn in a fling in no step that wakes a card, and always before it is seen', () => {
    const all = owing(...Array.from({ length: 12 }, (_, at) => 6000 + at * HIGH));
    const had = () => all.filter(({ far }) => !far.rests).length;
    const drawn = () => all.filter(({ draw }) => draw.mock.calls.length > 0).length;
    while (scrolled < 12_000) {
      const [woke, drew] = [had(), drawn()];
      scrollOn(scrolled + 120, 120);
      expect(drawn() - drew).toBeLessThanOrEqual(1);
      expect(Math.min(had() - woke, drawn() - drew)).toBe(0);
      for (const { box, draw } of all) {
        if (box.top + HIGH > scrolled && box.top < scrolled + WINDOW) {
          expect(draw).toHaveBeenCalledTimes(1);
        }
      }
    }
  });

  it('is drawn in the pause after a scroll in the ones it wakes, one after the other', () => {
    const [first, second] = owing(4000, 4600);
    scrollOn(600, 20);
    const done = () => [first, second].map(({ far, draw }) => [far.rests, draw.mock.calls.length]);
    expect(done()).toEqual([
      [true, 0],
      [true, 0],
    ]);
    // One thing at a time: the first wakes, draws, and only then the second wakes.
    const seen = new Set<string>();
    for (let ms = 0; ms < 1000; ms += 10) {
      settle(10);
      seen.add(JSON.stringify(done()));
    }
    expect([...seen]).toEqual(
      ['[[true,0],[true,0]]', '[[false,0],[true,0]]', '[[false,1],[true,0]]'].concat(
        '[[false,1],[false,0]]',
        '[[false,1],[false,1]]',
      ),
    );
    expect([first.far.rests, second.far.rests]).toEqual([false, false]);
    for (const { draw } of [first, second]) expect(draw).toHaveBeenCalledTimes(1);
  });

  it('is drawn with a jump, in the same event', () => {
    const [{ draw }] = owing();
    settle(1000);
    scrollTo(9000);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('is drawn where something else than a scroll brings it near', () => {
    const [one] = owing();
    one.box.top = 1200;
    near.tell([{ isIntersecting: true }]);
    settle(1);
    expect(one.draw).toHaveBeenCalledTimes(1);
  });

  it('is in any other draw, so none follows that', () => {
    const [{ far, draw }] = owing();
    far.wake();
    far.draws();
    far.drawn();
    settle(1000);
    scrollTo(9000);
    settle(1000);
    expect(draw).not.toHaveBeenCalled();
  });

  it('is drawn where it is put back, and as the last of them is left alone', () => {
    const [gone, left] = owing(9000, 10_000);
    gone.far.leave();
    settle(1000);
    expect(gone.draw).not.toHaveBeenCalled();
    gone.far.join();
    expect(gone.draw).toHaveBeenCalledTimes(1);
    for (const far of made) if (far !== left.far) far.leave();
    expect(left.draw).toHaveBeenCalledTimes(1);
  });

  it('is drawn one after the other where Tab wakes them all', () => {
    const all = owing(9000, 10_000, 11_000);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(all.map(({ far }) => far.rests)).toEqual([false, false, false]);
    const drawn = () => all.map(({ draw }) => draw.mock.calls.length).join('');
    settle(1);
    expect(drawn()).toBe('100');
    settle(60);
    expect(drawn()).toBe('110');
    settle(1000);
    expect(drawn()).toBe('111');
  });

  it('is drawn before the page is printed', () => {
    const [{ draw }] = owing();
    window.dispatchEvent(new Event('beforeprint'));
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('keeps no window of another height from having each measured again', () => {
    const all = owing(9000, 10_000, 11_000);
    window.dispatchEvent(new Event('resize'));
    // One every 60 ms, as without.
    settle(700);
    expect(all.map(({ far }) => [far.rests, far.isDated])).toEqual(all.map(() => [true, false]));
  });
});

describe('a card whose text is in another font once it wakes', () => {
  it('says so, as what fits at the same size is another now', () => {
    card(0);
    const { far, frame, area } = card(9000);
    settle();
    far.wake();
    expect(frame.hasAttribute(ANEW)).toBe(false);
    far.drawn();
    settle();
    area.style.letterSpacing = '2px';
    far.wake();
    expect(frame.hasAttribute(ANEW)).toBe(true);
    // And no more of it once it has rested in that.
    far.drawn();
    settle();
    expect([far.rests, frame.hasAttribute(ANEW)]).toEqual([true, false]);
    far.wake();
    expect(frame.hasAttribute(ANEW)).toBe(false);
  });
});

describe('a card that never rests', () => {
  const stays = () => {
    const listens = vi.spyOn(window, 'addEventListener');
    const all = cards(8);
    settle(5000);
    expect(resting(all)).toBe('########');
    expect(listens).not.toHaveBeenCalled();
  };

  it('is one in a browser that cannot tell what else brings it near', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    stays();
  });

  it('is one in Firefox, which has nothing of it', () => {
    vi.stubGlobal('CSS', { supports: (name: string) => name === '-moz-appearance' });
    stays();
  });

  it('is as wide as what is in it, and would be another width without', () => {
    card(0);
    const wide = card(9000);
    wide.bare = 151;
    const rests = vi.spyOn(wide.frame, 'setAttribute');
    settle(2000);
    wide.far.drawn();
    settle(2000);
    expect(rests.mock.calls.filter(([name]) => name === RESTS)).toHaveLength(1);
    expect(wide.far.rests).toBe(false);
    expect(wide.frame.getAttributeNames()).toEqual(['style']);
    // Put into a place that gives it a width, it does.
    wide.far.leave();
    wide.bare = Infinity;
    wide.far.join();
    settle(2000);
    expect(wide.far.rests).toBe(true);
  });
});

describe('a page that is printed', () => {
  it('has every card whole until it is', () => {
    const all = cards(8);
    settle(1000);
    window.dispatchEvent(new Event('beforeprint'));
    expect(resting(all)).toBe('########');
    all[7].far.drawn();
    scrollTo(10);
    settle(5000);
    expect(resting(all)).toBe('########');
    window.dispatchEvent(new Event('afterprint'));
    settle(1000);
    expect(resting(all)).toBe('#####···');
  });
});

describe('a screen reader', () => {
  const ends = (one: Made) => one.host.shadowRoot!.querySelector('span')!;
  /** What it comes to, in order: a card's body where it has boxes, and its end where that has a name. */
  const order = (all: ReadonlyArray<Made>) =>
    all.flatMap((one) => [
      ...(one.far.rests ? [] : [{ one, what: 'body' }]),
      ...(ends(one).hidden ? [] : [{ one, what: 'end' }]),
    ]);

  it.each([
    ['one under the other', 1],
    ['in three columns, one column after the other', 3],
  ])('comes by the body of every card, on and back, %s', (_name, columns) => {
    const count = 24;
    const all = Array.from({ length: count }, (_, at) => card((at % (count / columns)) * HIGH));
    settle(3000);
    expect(resting(all)).toContain('·');
    for (const by of [1, -1]) {
      settle(6 * 60_000);
      scrollTo(by > 0 ? 0 : (count / columns) * HIGH - WINDOW);
      settle(3000);
      const came: number[] = [];
      let at = order(all)[by > 0 ? 0 : order(all).length - 1];
      for (let step = 0; at && step < 200; step += 1) {
        if (at.what === 'body') came.push(all.indexOf(at.one));
        // Out of view, the browser has it in the middle of the window.
        const { top } = at.one.box;
        const y = at.what === 'end' ? top + HIGH : top;
        if (y < scrolled || y > scrolled + WINDOW) comesTo(Math.max(0, y - WINDOW / 2));
        settle(700);
        const now = order(all);
        const here = now.findIndex((each) => each.one === at.one && each.what === at.what);
        expect(here).toBeGreaterThanOrEqual(0);
        at = now[here + by];
      }
      const every = all.map((_, index) => index);
      expect(came).toEqual(by > 0 ? every : every.reverse());
    }
  });

  it('finds the name of a card at rest where it ends, until it goes on from there', () => {
    card(0);
    const one = card(9000);
    expect(ends(one).hidden).toBe(true);
    settle();
    expect([ends(one).hidden, ends(one).shadowRoot!.textContent]).toEqual([false, 'Card at 9000']);
    comesTo(8800);
    settle(2000);
    expect([one.far.rests, ends(one).hidden]).toEqual([false, false]);
    // A scroll of something else on the page, or of nothing.
    comesTo(8800);
    expect(ends(one).hidden).toBe(false);
    comesTo(8700);
    expect(ends(one).hidden).toBe(true);
    one.far.leave();
    expect(one.host.shadowRoot!.querySelector('span')).toBeNull();
  });

  it('hears no name a second time where the card woke for anything else', () => {
    const all = cards(20);
    settle(3000);
    scrollTo(3000);
    all[19].far.wake();
    for (const one of all) expect(ends(one).hidden).toBe(!one.far.rests);
  });

  it('has every card whole until the next scroll by a hand, or for some minutes', () => {
    const all = cards(20);
    const rest = '#####···············';
    settle(3000);
    comesTo(1);
    settle(150);
    expect(resting(all)).toBe('#'.repeat(20));
    settle(4 * 60_000);
    expect(resting(all)).toBe('#'.repeat(20));
    scrollTo(0);
    settle(6000);
    expect(resting(all)).toBe(rest);
    comesTo(1);
    settle(6 * 60_000);
    expect(resting(all)).toBe(rest);
  });

  const touch = (type: string, count: number) =>
    window.dispatchEvent(Object.assign(new Event(type), { touches: Array(count).fill({}) }));
  const pointer = (type: string, buttons: number) =>
    window.dispatchEvent(Object.assign(new Event(type), { buttons }));

  it.each([
    ['a finger', () => touch('touchstart', 1), () => touch('touchend', 0)],
    ['a button', () => pointer('pointerdown', 1), () => pointer('pointerup', 0)],
    [
      'a scroll bar, let go of unheard',
      () => pointer('pointerdown', 1),
      () => pointer('pointermove', 0),
    ],
  ])('is told from %s, held for as long as it may be', (_name, press, lift) => {
    const all = cards(20);
    const woken = () => all.filter(({ far }) => !far.rests).length;
    settle(3000);
    press();
    settle(3000);
    comesTo(100);
    settle(1000);
    expect(woken()).toBeLessThan(10);
    lift();
    // And what momentum goes on with for as long as it does.
    for (let step = 2; step < 30; step += 1) {
      settle(200);
      comesTo(100 + step);
    }
    settle(1000);
    expect(woken()).toBeLessThan(10);
    comesTo(900);
    settle(150);
    expect(woken()).toBe(20);
  });

  it('is told from a scroll bar no press is heard of, by the scrolls that go on', () => {
    const all = cards(20);
    const woken = () => all.filter(({ far }) => !far.rests).length;
    settle(3000);
    for (let step = 1; step < 20; step += 1) {
      comesTo(step * 10);
      settle(50);
    }
    settle(1000);
    expect(woken()).toBeLessThan(10);
  });

  it('has them whole on, however often the page scrolls by itself from there', () => {
    const all = cards(20);
    settle(3000);
    comesTo(1);
    settle(1000);
    for (let step = 1; step < 20; step += 1) {
      comesTo(step * 10);
      settle(50);
    }
    settle(3000);
    expect(resting(all)).toBe('#'.repeat(20));
  });

  it('is not what scrolls something beside the cards', () => {
    const all = cards(8);
    settle(3000);
    document.dispatchEvent(new Event('scroll'));
    settle(200);
    expect(resting(all)).toBe('#####···');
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
    settle(5000);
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
