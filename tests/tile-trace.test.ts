/**
 * The trace a scroll through days leaves (backlog item 1084): every day it goes past plays its tile's
 * whole course, those between two scrolls the page heard of included, several at once. Compared with a
 * phone's calendar filmed at 60 frames a second, whose days turn at 90 to 98% of their size.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type CardUnderTest,
  cellOf,
  cells,
  dayOf,
  list,
  mount,
  press,
  scroll,
  setUpLab,
  settle,
} from './helpers/month-run-lab';
import { TILE_GROW, TILE_REST, TILE_SHRINK } from '../src/rendering/day-tile';
import { TURN } from '../src/rendering/tile-trace';

interface Played {
  readonly day: string;
  readonly frames: Keyframe[];
  readonly delay: number;
  readonly duration: number;
  canceled: boolean;
  /** How long it has gone on. */
  at: number;
  end(): void;
}

let played: Played[] = [];
/** How far each day's tile is grown as painted now. */
let painted: Record<string, number> = {};
const own = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

beforeEach(() => {
  played = [];
  painted = {};
  Element.prototype.animate = function (this: Element, frames: unknown, timing: unknown) {
    const { delay = 0, duration } = timing as { delay?: number; duration: number };
    let end = () => {};
    const finished = new Promise<void>((resolve) => (end = resolve));
    const { day = '' } = (this as HTMLElement).dataset;
    const one: Played = {
      day,
      frames: frames as Keyframe[],
      delay,
      duration,
      canceled: false,
      at: 0,
      end,
    };
    if (this.matches('.day-tile')) played.push(one);
    return {
      finished,
      cancel: () => (one.canceled = true),
      play() {},
      get currentTime() {
        return one.at;
      },
    } as unknown as Animation;
  };
});

afterEach(() => {
  if (own) Object.defineProperty(Element.prototype, 'animate', own);
  else Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The value a cubic Bézier curve gives at a share of its time. */
function curve(easing: string, time: number): number {
  const [x1, y1, x2, y2] = easing.match(/[\d.]+/g)!.map(Number);
  let [low, high, at] = [0, 1, 0];
  for (let step = 0; step < 50; step += 1) {
    at = (low + high) / 2;
    const x = 3 * (1 - at) ** 2 * at * x1 + 3 * (1 - at) * at ** 2 * x2 + at ** 3;
    if (x < time) low = at;
    else high = at;
  }
  return 3 * (1 - at) ** 2 * at * y1 + 3 * (1 - at) * at ** 2 * y2 + at ** 3;
}

describe('a tile', () => {
  const size = (grown: number) => 100 * (TILE_REST + (1 - TILE_REST) * grown);
  const FRAME = 1000 / 60;

  it('grows and shrinks as a phone’s does, within 6 points on every frame', () => {
    // Size and opacity in % on each frame of the film.
    const grows = [30, 17, 60, 36, 72, 55, 81, 67, 88, 78, 93, 87, 95, 93, 98, 97, 100, 100];
    const shrinks = [88, 78, 77, 61, 65, 42, 53, 30, 44, 20, 30, 14];
    const off = (film: number[], at: (time: number) => number, duration: number) =>
      film.map((value, index) => {
        const grown = at(Math.min(1, ((Math.floor(index / 2) + 1) * FRAME) / duration));
        return Math.abs(value - (index % 2 ? 100 * grown : size(grown)));
      });
    const grown = (time: number) => curve(TILE_GROW.easing, time);
    const shrunk = (time: number) => 1 - curve(TILE_SHRINK.easing, time);
    expect(Math.max(...off(grows, grown, TILE_GROW.duration))).toBeLessThan(6);
    expect(Math.max(...off(shrinks, shrunk, TILE_SHRINK.duration))).toBeLessThan(6);
  });

  it('turns, where it is only passed, on the very curve it would have grown by', () => {
    for (const share of [0.1, 0.3, 0.5, 0.8, 1]) {
      const whole = curve(TILE_GROW.easing, (share * TURN.at) / TILE_GROW.duration);
      expect(TURN.grown * curve(TURN.easing, share)).toBeCloseTo(whole, 2);
    }
    expect(size(TURN.grown)).toBeGreaterThan(90);
  });
});

describe('a scroll through days', () => {
  setUpLab();
  beforeEach(() => {
    // Its tile as painted: as far as the test says, else at rest.
    const style = window.getComputedStyle;
    window.getComputedStyle = (element) => {
      if (!element.matches('.day-tile')) return style(element);
      const opacity = painted[(element as HTMLElement).dataset.day!] ?? 0;
      return { opacity: String(opacity), transform: `at ${opacity}` } as CSSStyleDeclaration;
    };
  });
  const to = async (card: CardUnderTest, day: string, after = 16) => {
    scroll(card, `2026-11-${day}`);
    await settle(card, after);
  };
  /** Home, which takes the list to November 1 at once; the browser says so a moment later. */
  const home = (card: CardUnderTest) => {
    Object.defineProperty(list(card), 'scrollHeight', { value: 1e6, configurable: true });
    list(card).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-01').offsetTop);
  };
  const days = () => played.map(({ day }) => day.slice(8));
  /** Those passed, which play their whole course, and what is played of the ones left and come to. */
  const courses = () =>
    played.filter(({ frames }) => frames.length === 3 && frames[0].opacity === 0);

  it('plays every day between two it hears of, in order and apart, and the one come to by itself', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    await to(card, '23', 100);
    expect(days()).toEqual(['18', '19', '20', '21', '22', '23']);
    expect(courses().map(({ day }) => day.slice(8))).toEqual(['19', '20', '21', '22']);
    const delays = courses().map(({ delay }) => delay);
    // The one left sets out as soon as they do.
    expect(delays[0]).toBe(played[0].delay);
    for (let each = 1; each < delays.length; each += 1) {
      expect(delays[each] - delays[each - 1]).toBeGreaterThanOrEqual(12);
    }
    // Whole, both ways, handed over at once.
    for (const { frames, duration } of courses()) {
      expect(frames.map(({ opacity }) => opacity)).toEqual([0, TURN.grown, 0]);
      expect(duration).toBe(TURN.at + TILE_SHRINK.duration);
    }
    const selected = card.shadowRoot!.querySelector<HTMLElement>('.month-selected .day-tile');
    expect(selected?.dataset.day).toBe('2026-11-23');
    // Back up, the nearest one first.
    played.forEach(({ end }) => end());
    await settle(card, 300);
    played = [];
    painted = { '2026-11-23': 1 };
    await to(card, '19');
    expect(courses().map(({ day }) => day.slice(8))).toEqual(['22', '21', '20']);
  });

  it('has one left before it had grown go on from where it is, by what is painted', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    await to(card, '19', 400);
    // The one left shrinks from its size, the one come to grows.
    expect(played.map(({ frames }) => frames.map(({ opacity }) => opacity))).toEqual([
      ['1', 0],
      ['0', 1],
    ]);
    played = [];
    // Long ago by the clock, but the page was busy and it has hardly set out.
    painted = { '2026-11-19': 0.1 };
    await to(card, '20');
    expect(days()).toEqual(['19', '20']);
    expect(played[0].frames.map(({ opacity }) => opacity)).toEqual(['0.1', TURN.grown, 0]);
    expect(played[0].duration).toBeLessThan(TURN.at + TILE_SHRINK.duration);
    // One that has grown only shrinks.
    painted = { '2026-11-20': 1 };
    await to(card, '21');
    expect(played[2].frames.map(({ opacity }) => opacity)).toEqual(['1', 0]);
  });

  it('grows a day come to again from where its tile is', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    await to(card, '20');
    const [course] = courses();
    painted = { '2026-11-19': 0.6, '2026-11-20': 1 };
    played = [];
    await to(card, '19');
    expect(days()).toEqual(['20', '19']);
    expect(course.canceled).toBe(true);
    expect(played[1].frames.map(({ opacity }) => opacity)).toEqual(['0.6', 1]);
  });

  it('leaves no day dark however fast it goes, and keeps the last ones close behind it', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    scroll(card, '2026-12-25');
    const passed = courses();
    const drawn = cells(card)
      .map((cell) => cell.querySelector<HTMLElement>('.day-tile')!.dataset.day!)
      .filter((day) => day > '2026-11-18' && day < '2026-12-25');
    expect(drawn.length).toBeGreaterThan(30);
    expect(passed.map(({ day }) => day)).toEqual(drawn);
    expect(passed[passed.length - 1].delay - passed[0].delay).toBeLessThanOrEqual(160);
    // Straight back over them: those that have yet to turn light their day up already.
    played = [];
    painted = { '2026-12-25': 1 };
    scroll(card, '2026-11-19');
    expect(played.map(({ day }) => day)).toEqual(['2026-12-25', '2026-11-19']);
  });

  it('grows a day again that is on its way back as it is passed once more', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    await to(card, '21');
    const [first] = courses();
    expect(first.day).toBe('2026-11-19');
    first.at = first.delay + TURN.at + 60;
    painted = { '2026-11-19': 0.4, '2026-11-21': 1 };
    played = [];
    await to(card, '18');
    const again = played.find(({ day }) => day === '2026-11-19')!;
    expect(again.frames.map(({ opacity }) => opacity)).toEqual(['0.4', TURN.grown, 0]);
    expect(played.some(({ day }) => day === '2026-11-20')).toBe(false);
  });

  it('plays the last few alone where a key takes the list to the end of a month', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    list(card).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    list(card).dispatchEvent(new Event('scroll'));
    expect(courses().map(({ day }) => day.slice(8))).toEqual([
      '11',
      '10',
      '09',
      '08',
      '07',
      '06',
      '05',
      '04',
      '03',
      '02',
    ]);
  });

  it.each([
    ['a wheel', () => new WheelEvent('wheel', { deltaY: -100, bubbles: true, composed: true })],
    ['a press', () => new PointerEvent('pointerdown', { bubbles: true, composed: true })],
    [
      'an arrow',
      () => new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }),
    ],
  ])(
    'leaves no day dark as %s takes over from a key, before the list is heard of',
    async (_hand, event) => {
      // October 20, past November 1, where the key took it, and November 1 itself.
      for (const [day, first] of [
        ['2026-10-20', '2026-10-21'],
        ['2026-11-01', '2026-11-02'],
      ]) {
        const card = await mount();
        painted = { '2026-11-18': 1 };
        played = [];
        home(card);
        list(card).dispatchEvent(event());
        scroll(card, day);
        const drawn = cells(card)
          .map((cell) => cell.querySelector<HTMLElement>('.day-tile')!.dataset.day!)
          .filter((each) => each >= first && each < '2026-11-18');
        expect(courses().map((each) => each.day)).toEqual(drawn.reverse());
        card.remove();
      }
    },
  );

  it('forgets where a key took the list as the card leaves the page', async () => {
    const card = await mount();
    const days = (card._month as unknown as { _days: { leaps: boolean } })._days;
    home(card);
    expect(days.leaps).toBe(true);
    card.remove();
    document.body.append(card);
    await settle(card, 600);
    // Not even where the list comes to the same place again.
    list(card).scrollTop = dayOf(card, '2026-11-01').offsetTop;
    expect(days.leaps).toBe(false);
  });

  it('waits out the frame a tile sets out in, which Safari counts but doesn’t show', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    let now = 1_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) => frames.push(then));
    const frame = async (took: number) => {
      const began = now;
      now += took;
      frames.splice(0).forEach((then) => then(began));
      await settle(card, 1);
    };
    const delays = () => [...new Set(played.splice(0).map(({ delay }) => delay))];
    // Until one has set out, by a scroll that stays on its day: such a frame takes more than twice as long.
    scroll(card, '2026-11-18', 10);
    await frame(40);
    scroll(card, '2026-11-19');
    expect(delays()).toEqual([2.5 * 40 + 16]);
    // From then on by the last one, and what it took before counts for a while.
    await frame(120);
    scroll(card, '2026-11-20');
    expect(delays()).toEqual([120 + 16]);
    await frame(20);
    scroll(card, '2026-11-21');
    expect(delays()).toEqual([0.8 * 120 + 16]);
    // A tile is never kept waiting for long.
    await frame(900);
    scroll(card, '2026-11-22');
    expect(delays()).toEqual([180]);
  });

  it('sets out to a day pressed before the card draws, and marks it at once', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    const order: string[] = [];
    const draw = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    const pressed = press(card, '2026-11-26');
    order.push(...days(), `draws ${draw.mock.calls.length}`);
    const selected = card.shadowRoot!.querySelector<HTMLElement>('.month-selected .day-tile');
    order.push(selected!.dataset.day!);
    expect(order).toEqual(['18', '26', 'draws 0', '2026-11-26']);
    // Safari shows nothing of it where a draw comes before it has taken the motion over.
    const frames: number[] = [];
    const count = () => {
      if (draw.mock.calls.length > 0) return;
      frames.push(1);
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    // Nothing in between: only a scroll passes days.
    await pressed;
    expect(frames.length).toBeGreaterThanOrEqual(4);
    expect(days()).toEqual(['18', '26']);
    expect(draw).toHaveBeenCalled();
  });

  it('keeps a day pressed that a scroll is heard after, before the list has gone to it', async () => {
    const card = await mount();
    const pressed = press(card, '2026-11-26');
    // The last of a scroll that was under way, or a notch of a wheel.
    scroll(card, '2026-11-19');
    await pressed;
    await settle(card, 600);
    const selected = () =>
      cells(card, '.month-selected').map((cell) =>
        cell.getAttribute('aria-label')?.split(',', 2).join(),
      );
    expect(selected()).toEqual(['Thursday, November 26']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-26').offsetTop);
    // And days are read again from there on.
    await to(card, '27');
    expect(selected()).toEqual(['Friday, November 27']);
  });

  it('goes by the last of two days pressed, for its draw as for a scroll in between', async () => {
    const card = await mount();
    const draw = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    const waiting: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) => waiting.push(then));
    const frame = async () => {
      waiting.splice(0).forEach((then) => then(performance.now()));
      await settle(card, 1);
    };
    const tap = (day: string) => {
      cellOf(card, day)!.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }),
      );
    };
    tap('2026-11-26');
    for (let each = 0; each < 3; each += 1) await frame();
    tap('2026-11-27');
    // The first would have been drawn by now, and have let the next scroll through.
    for (let each = 0; each < 2; each += 1) await frame();
    expect(draw).not.toHaveBeenCalled();
    scroll(card, '2026-11-19');
    for (let each = 0; each < 3; each += 1) await frame();
    expect(draw).toHaveBeenCalled();
    vi.unstubAllGlobals();
    await settle(card, 600);
    expect(
      cells(card, '.month-selected').map((cell) => cell.getAttribute('aria-label')),
    ).toMatchObject([expect.stringContaining('Friday, November 27')]);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-27').offsetTop);
  });

  it('ends with the card: a press is forgotten, and no tile goes on', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    void press(card, '2026-11-26');
    expect(played.some(({ canceled }) => !canceled)).toBe(true);
    const asks = vi.spyOn(card as unknown as { requestUpdate(): void }, 'requestUpdate');
    card.remove();
    expect(played.every(({ canceled }) => canceled)).toBe(true);
    asks.mockClear();
    await vi.advanceTimersByTimeAsync(600);
    expect(asks).not.toHaveBeenCalled();
  });

  it('plays nothing where less motion is asked for, and draws at once', async () => {
    const card = await mount();
    painted = { '2026-11-18': 1 };
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }));
    await to(card, '22');
    await press(card, '2026-11-26');
    expect(played).toEqual([]);
  });
});
