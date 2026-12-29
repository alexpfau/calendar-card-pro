/** A day opened out of a month like a gap, and the way back (`gap-motion.ts`, backlog item 1040). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING } from '../src/config/constants';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface Played {
  readonly on: HTMLElement;
  readonly from: Keyframe;
  readonly to: Keyframe;
}

let played: Played[] = [];
let calm = false;
/** The card's own color, and what something around it draws it at. */
let ground = '';
let scale = 1;

/** March's weeks, 100 px each under 20 px of names, in an events area that starts at 100. */
const AREA = 100;
const NAMES = 20;
const WEEK = 100;
const topOf = (element: Element): number | undefined => {
  if (element.localName === 'ha-card') return 0;
  if (element.matches('.month-weekdays, .content-container')) return AREA;
  const week = element.closest('.month-week');
  if (week) {
    const weeks = [...week.parentElement!.querySelectorAll('.month-week')];
    return AREA + NAMES + WEEK * weeks.indexOf(week);
  }
  // The numbers of the week over the day stand 4 px over a week's own.
  return element.closest('.week-row') ? AREA + NAMES - 4 : undefined;
};
const heightOf = (element: Element): number => {
  if (element.localName === 'ha-card') return 800;
  if (element.matches('.content-container')) return NAMES + 6 * WEEK;
  if (element.matches('.month-weekdays')) return NAMES;
  return element.matches('.month-week') ? WEEK : 20;
};

answerNullForFocusElsewhere();
beforeEach(() => {
  startDays();
  played = [];
  calm = false;
  vi.stubGlobal('matchMedia', () => ({
    matches: calm,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(800);
  ground = 'rgb(255, 255, 255)';
  scale = 1;
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const own = styles(element);
    if (element.localName !== 'ha-card') return own;
    return new Proxy(own, {
      get: (all, key) =>
        key === 'backgroundColor'
          ? ground
          : key === 'backgroundImage'
            ? 'none'
            : Reflect.get(all, key),
    });
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = topOf(this);
    return top === undefined
      ? new DOMRect()
      : new DOMRect(0, top, 900 * scale, heightOf(this) * scale);
  });
  const animate = function (this: HTMLElement, [from, to]: Keyframe[]) {
    played.push({ on: this, from, to });
    let end = () => {};
    const motion = {
      playState: 'running',
      currentTime: 0,
      finished: new Promise<void>((resolve) => (end = resolve)),
      cancel: () => void (motion.playState = 'idle'),
    };
    setTimeout(() => end(), TIMING.GAP);
    return motion;
  };
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  stopDays();
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;

const month = (rest: object = {}) => cardWithDays({ view: 'month', ...rest });
const copies = (card: Card) => card.root.querySelector<HTMLElement>('.gap-copies');
const over = () => vi.advanceTimersByTimeAsync(2 * TIMING.GAP);
const press = (card: Card) =>
  card.root.querySelector<HTMLElement>('.month-day[aria-label*="17"]')!.click();
const frame = () => vi.advanceTimersByTimeAsync(2 * TIMING.FRAME);

/** The weeks each move carries, by the first number in them, and how far it goes. */
const moves = () =>
  played
    .filter(({ from }) => /translateY/.test(String(from.transform)))
    .map(({ on, from, to }) => [
      [...on.querySelectorAll('.month-week')].map((week) =>
        parseInt(week.querySelector('.day')!.textContent!.trim(), 10),
      ),
      `${from.transform} > ${to.transform}`,
    ]);

describe('a day opened out of a month', () => {
  it('has the weeks before its own leave upward, those after it downward, and its own take their place', async () => {
    const card = await month();
    played = [];
    press(card);
    // March 16 is the first of the fourth week: three stand over it, two under it.
    expect(moves()).toEqual([
      [[23, 2, 9], 'translateY(0px) > translateY(-300px)'],
      [[23, 30], 'translateY(0px) > translateY(200px)'],
      [[16], 'translateY(0px) > translateY(-300px)'],
    ]);
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    // Onto the numbers of the week over the day, which stand 4 px higher.
    expect(played.map(({ to }) => to.transform)).toContain('translateY(-4px)');
    await over();
    expect(copies(card)).toBeNull();
  });

  it('closes around the week of the day on screen on the way back, turned to since or not', async () => {
    const card = await month();
    press(card);
    await card.settle();
    await over();
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    await over();
    played = [];
    await card.key('Escape');
    expect(card.day()).toBeNull();
    expect(moves()).toEqual([
      [[23, 2, 9], 'translateY(-300px) > translateY(0px)'],
      [[23, 30], 'translateY(200px) > translateY(0px)'],
      [[16], 'translateY(-304px) > translateY(0px)'],
    ]);
    await over();
    expect(copies(card)).toBeNull();
  });

  it('is on its way before the card works out the day, which waits for one frame', async () => {
    const card = await month();
    press(card);
    await Promise.resolve();
    const drawn = () => card.root.querySelector('.grid-day-body') !== null;
    expect([copies(card) !== null, drawn()]).toEqual([true, false]);
    await frame();
    await card.element.updateComplete;
    expect(drawn()).toBe(true);
  });

  it('draws the day though the browser gives no frame', async () => {
    const card = await month();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    press(card);
    await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
    await card.element.updateComplete;
    expect(card.day()).toBe('2026-03-17');
  });

  it('gives up where the card never draws the day, and shows what is there', async () => {
    const card = await month();
    vi.spyOn(card.element, 'performUpdate').mockImplementation(() => {});
    press(card);
    expect(copies(card)).not.toBeNull();
    await vi.advanceTimersByTimeAsync(TIMING.GAP_LOST);
    expect(copies(card)).toBeNull();
  });

  it.each([
    ['at once', 0],
    ['on the way', TIMING.GAP / 2],
  ])('is over with the next step, asked for %s', async (_name, after) => {
    const card = await month();
    press(card);
    if (after) await card.settle();
    await vi.advanceTimersByTimeAsync(after);
    const first = copies(card);
    card.element._day.leaveDay(true);
    expect(first!.isConnected).toBe(false);
    await card.settle();
    expect(card.day()).toBeNull();
    await over();
    expect(copies(card)).toBeNull();
  });

  it('ends with another configuration, and as the card leaves the page', async () => {
    for (const leave of [
      (card: Card) => card.element.setConfig({ ...card.config, title: 'Home' }),
      (card: Card) => card.element.remove(),
    ]) {
      const card = await month();
      press(card);
      leave(card);
      expect(copies(card)).toBeNull();
      await card.settle();
    }
  });

  it('makes no copy for less motion, and none of a view that is no month', async () => {
    const agenda = await cardWithDays({});
    played = [];
    agenda.element._day.openDay(new Date(2026, 2, 17));
    expect(copies(agenda)).toBeNull();
    calm = true;
    const card = await month();
    press(card);
    expect([copies(card), card.element._swipe.gapHeld]).toEqual([null, null]);
  });

  it('leaves a day in sight until the month it goes back to is drawn', async () => {
    const card = await month();
    press(card);
    await card.settle();
    await over();
    played = [];
    card.element._day.leaveDay(true);
    const fades = () => played.filter(({ from }) => from.opacity === 1);
    expect(fades()).toHaveLength(2);
    for (const { to } of fades()) expect(to.opacity).toBeGreaterThan(0.2);
    await card.settle();
    expect(fades().filter(({ to }) => to.opacity === 0)).toHaveLength(2);
  });

  it.each([
    ['a card one sees through', () => (ground = 'rgba(255, 255, 255, 0.4)')],
    ['a card with no ground of its own', () => (ground = 'rgba(0, 0, 0, 0)')],
    ['a card drawn at a scale', () => (scale = 0.8)],
  ])('leaves %s to the step every other view has', async (_name, set) => {
    const card = await month();
    set();
    press(card);
    expect(copies(card)).toBeNull();
    await card.settle();
    expect(card.day()).toBe('2026-03-17');
    expect(played.some(({ from }) => /scale/.test(String(from.transform)))).toBe(true);
  });

  it.each(['rgb(0, 0, 0)', 'rgba(0, 0, 0, 1)', 'color(srgb 0 0 0)'])(
    'opens on a black card, whose color is %s',
    async (black) => {
      const card = await month();
      ground = black;
      press(card);
      expect(copies(card)).not.toBeNull();
    },
  );

  it('copies no id, and what styles the card by its name', async () => {
    const card = await month();
    const style = document.createElement('style');
    style.textContent = 'ha-card .month-week { --ha-card-border-radius: 3px }';
    card.root.append(style);
    expect(card.root.querySelector('.month-week [id]')).not.toBeNull();
    press(card);
    const root = copies(card)!.shadowRoot!;
    expect(root.querySelectorAll('[id]')).toHaveLength(0);
    const [, named] = /^\.(\S+) \.month-week \{ --ha-card-border-radius: 3px \}$/.exec(
      root.querySelector('style')!.textContent!,
    )!;
    expect(root.querySelector(`.${named} .month-week`)).not.toBeNull();
  });

  it('has its copies out of the way of focus, a screen reader and the card itself', async () => {
    const card = await month();
    const weeks = card.root.querySelectorAll('.month-week').length;
    press(card);
    const layer = copies(card)!;
    expect([layer.inert, layer.getAttribute('aria-hidden')]).toEqual([true, 'true']);
    expect(card.root.querySelectorAll('.month-week')).toHaveLength(weeks);
    expect(layer.shadowRoot!.querySelectorAll('.month-week')).toHaveLength(weeks);
  });
});
