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

interface Played {
  readonly day: string;
  readonly frames: Keyframe[];
  readonly delay: number;
  readonly duration: number;
  readonly fill: string;
  /** When a browser shows it from, which is later than it was handed over where the page is busy. */
  readonly start: number;
  canceled: number;
}

let played: Played[] = [];
/** How much later. */
let late = () => 0;
/** Which day is the selected one from when on, which the stylesheet has full. */
let marked: Array<readonly [number, string]> = [];
/** How far what has begun is behind the clock, on a page that stood still since. */
let behind = 0;
/** Whether the stylesheet still has a tile on its way. */
let moves = () => false;
/** How often a tile was asked what is on it, or a motion how far it has come. */
let asked = 0;
const own = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

beforeEach(() => {
  [played, marked, late, behind, moves] = [[], [], () => 0, 0, () => false];
  Element.prototype.getAnimations = () => {
    asked += 1;
    return moves() ? [{} as Animation] : [];
  };
  Element.prototype.animate = function (this: Element, frames: unknown, timing: unknown) {
    const {
      delay = 0,
      duration,
      fill = 'none',
    } = timing as { delay?: number; duration: number; fill?: string };
    const one: Played = {
      day: (this as HTMLElement).dataset.day ?? '',
      frames: frames as Keyframe[],
      delay,
      duration,
      fill,
      start: performance.now() + late(),
      canceled: Infinity,
    };
    if (this.matches('.day-tile')) played.push(one);
    return {
      finished: new Promise(() => {}),
      cancel: () => (one.canceled = Math.min(one.canceled, performance.now())),
      play() {},
      // Which the page knows only once that is so.
      get startTime() {
        return performance.now() >= one.start ? one.start : null;
      },
      get currentTime() {
        asked += 1;
        return one.canceled < Infinity ? null : Math.max(0, performance.now() - one.start - behind);
      },
    } as unknown as Animation;
  };
});

afterEach(() => {
  if (own) Object.defineProperty(Element.prototype, 'animate', own);
  else Reflect.deleteProperty(Element.prototype, 'animate');
  Reflect.deleteProperty(Element.prototype, 'getAnimations');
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

/** How far a day's tile is grown on the screen at a moment: by the last effect over it that shows by then. */
function shown(day: string, when: number): number {
  const selected = marked.filter(([from]) => from <= when).pop()?.[1];
  let grown = selected === day ? 1 : 0;
  for (const { frames, delay, duration, fill, start, canceled, day: on } of played) {
    const time = (when - start - delay) / duration;
    const waits = time < 0 && !/both|backwards/.test(fill);
    if (on !== day || when >= canceled || waits || (time > 1 && fill === 'none')) continue;
    const share = Math.min(1, Math.max(0, time));
    const at = (index: number) => frames[index].offset ?? index / (frames.length - 1);
    const next = Math.max(
      1,
      frames.findIndex((_frame, index) => index > 0 && at(index) >= share),
    );
    const within = (share - at(next - 1)) / (at(next) - at(next - 1));
    const easing = (frames[next - 1].easing ?? 'linear') as string;
    const [from, to] = [frames[next - 1], frames[next]].map(({ opacity }) => Number(opacity));
    grown = from + (to - from) * (easing === 'linear' ? within : curve(easing, within));
  }
  return grown;
}

/** When a day lights up between two moments, once for each time it does. */
function lights(day: string, from: number, until: number): number[] {
  const times: number[] = [];
  let was = shown(day, from);
  for (let when = from; when < until; when += 2) {
    const grown = shown(day, when);
    if (grown > 0.5 && was <= 0.5) times.push(when);
    was = grown;
  }
  return times;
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
});

describe('a scroll through days', () => {
  setUpLab();
  const to = async (card: CardUnderTest, day: string, after = 16) => {
    scroll(card, `2026-11-${day}`);
    await settle(card, after);
  };
  /** Goes by a clock of its own, for a page that hears of a scroll whenever the test says. */
  const clock = () => {
    const at = { now: 1_000 };
    vi.spyOn(performance, 'now').mockImplementation(() => at.now);
    vi.stubGlobal('requestAnimationFrame', () => 0);
    marked = [[0, '2026-11-18']];
    return at;
  };
  /** A scroll to a day, which the card marks at once. */
  const pass = (card: CardUnderTest, day: string) => {
    scroll(card, `2026-11-${day}`);
    marked.push([performance.now(), `2026-11-${day}`]);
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
  /** The days something is played on, and those of them that light up, in the order they were handed over. */
  const days = () => [...new Set(played.map(({ day }) => day.slice(8)))];
  const grow = () => played.filter(({ frames }) => frames[0].opacity === 0);

  it('lights up every day between two it hears of, in order, and keeps the one come to', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '23');
    const between = ['19', '20', '21', '22', '23'];
    expect(days()).toEqual(['18', ...between]);
    const lit = between.map((day) => lights(`2026-11-${day}`, at.now, at.now + 900));
    expect(lit.map(({ length }) => length)).toEqual([1, 1, 1, 1, 1]);
    for (let each = 1; each < lit.length; each += 1) {
      expect(lit[each][0] - lit[each - 1][0]).toBeGreaterThanOrEqual(10);
    }
    const end = at.now + 900;
    expect(between.map((day) => shown(`2026-11-${day}`, end))).toEqual([0, 0, 0, 0, 1]);
    const selected = card.shadowRoot!.querySelector<HTMLElement>('.month-selected .day-tile');
    expect(selected?.dataset.day).toBe('2026-11-23');
    // Back up, the nearest one first.
    at.now = end;
    pass(card, '19');
    const back = ['22', '21', '20', '19'].map((day) => lights(`2026-11-${day}`, end, end + 900)[0]);
    expect(back).toEqual([...back].sort((one, other) => one - other));
  });

  it.each([
    ['in time, where the page hears of every frame', 16, () => 0],
    ['in time, where it hears of a scroll every 100 ms', 100, () => 0],
    ['late, by as long as a busy page paints', 70, () => 50],
    ['late, by now more and now less', 100, () => [10, 120, 60][played.length % 3]],
  ])(
    'lights each day up once, never darker until it is full, with effects that begin %s',
    async (_how, every, by) => {
      const card = await mount();
      const at = clock();
      late = by;
      const from = at.now;
      const last = 28;
      // Some days left at once, some stayed on a while, some passed between two scrolls.
      const way: Array<[number, number]> = [
        [19, 1],
        [20, 2],
        [22, 1],
        [23, 1],
        [24, 4],
        [25, 1],
        [last, 1],
      ];
      for (const [day, waits] of way) {
        pass(card, `${day}`);
        at.now += waits * every;
      }
      for (let day = 19; day <= last; day += 1) {
        const date = `2026-11-${day}`;
        expect(lights(date, from, at.now + 1200), date).toHaveLength(1);
        let [peak, full] = [0, false];
        for (let when = from; when < at.now + 1200; when += 4) {
          const grown = shown(date, when);
          peak = Math.max(peak, grown);
          full ||= grown > 0.99;
          if (!full) expect(grown, `${date} at ${when - from}`).toBeGreaterThanOrEqual(peak - 1e-6);
        }
        expect(full, date).toBe(true);
      }
    },
  );

  it('lights days up in the order it passes them, also where a frame is expected to take less time', async () => {
    const card = await mount();
    const at = clock();
    const trace = (card._month as unknown as { _trace: { _setsOut: number } })._trace;
    const from = at.now;
    trace._setsOut = 150;
    pass(card, '19');
    trace._setsOut = 20;
    at.now += 40;
    pass(card, '21');
    const lit = ['19', '20', '21'].map((day) => lights(`2026-11-${day}`, from, from + 900)[0]);
    expect(lit).toEqual([...lit].sort((one, other) => one - other));
  });

  it('has days that wait for those before them light up closer together, rather than all later', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '23');
    at.now += 100;
    pass(card, '27');
    const lit = [23, 24, 25, 26, 27].map((day) => lights(`2026-11-${day}`, from, from + 900)[0]);
    expect(lit).toEqual([...lit].sort((one, other) => one - other));
    // A quarter of the 100 ms apart each if they waited for none.
    expect(lit[4] - lit[0]).toBeLessThanOrEqual(4 * 12 + 2);
    expect(lit[1] - lit[0]).toBeGreaterThanOrEqual(10);
  });

  it('never takes back a day that may be seen growing, but has its shrink wait until it is full', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '19');
    const [grows] = grow();
    at.now += grows.delay + 30;
    pass(card, '20');
    expect(grows.canceled).toBe(Infinity);
    const shrinks = played.filter(({ day }) => day === '2026-11-19').pop()!;
    // It shows nothing of itself until then, should that come later than the page reckons.
    expect(shrinks.frames[0].opacity).toBe(1);
    expect(shrinks.fill).toBe('forwards');
    expect(shrinks.start + shrinks.delay).toBe(grows.start + grows.delay + TILE_GROW.duration);
  });

  it('turns around at once: what has yet to light up does so the other way', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '23');
    at.now += 5;
    pass(card, '19');
    const lit = ['22', '21', '20', '19'].map((day) => lights(`2026-11-${day}`, from, from + 900));
    expect(lit.map(({ length }) => length)).toEqual([1, 1, 1, 1]);
    const first = lit.map(([when]) => when);
    expect(first).toEqual([...first].sort((one, other) => one - other));
    // The one it turned at lights up as well, and goes again.
    expect(lights('2026-11-23', from, from + 900)).toHaveLength(1);
    expect(shown('2026-11-23', from + 900)).toBe(0);
  });

  it('lights a day up again that is passed once more while it shrinks, after that', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '21');
    const shrinks = played.find(
      ({ day, frames }) => day === '2026-11-19' && frames[0].opacity === 1,
    )!;
    at.now = shrinks.start + shrinks.delay + 40;
    pass(card, '18');
    expect(shrinks.canceled).toBe(Infinity);
    const again = grow().filter(({ day }) => day === '2026-11-19')[1];
    const gone = shrinks.start + shrinks.delay + TILE_SHRINK.duration;
    expect(again.start + again.delay).toBeGreaterThanOrEqual(gone);
    expect(lights('2026-11-19', from, at.now + 900)).toHaveLength(2);
    expect(shown('2026-11-19', at.now + 900)).toBe(0);
  });

  it.each([
    ['has begun', 0, true],
    ['would have on a page that did not stand still', 60, false],
  ])(
    'takes off what lies under a shrink once that %s, as the day lights up again',
    async (_when, by, isOff) => {
      const card = await mount();
      const at = clock();
      pass(card, '21');
      const [grows, shrinks] = played.filter(({ day }) => day === '2026-11-19');
      at.now = shrinks.start + shrinks.delay + 40;
      behind = by;
      pass(card, '18');
      expect(grows.canceled < Infinity).toBe(isOff);
      expect(shrinks.canceled).toBe(Infinity);
    },
  );

  it('keeps a day lit that it comes back to before that shrinks', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '19');
    at.now += 200;
    pass(card, '20');
    at.now += 5;
    pass(card, '19');
    expect(lights('2026-11-19', from, at.now + 900)).toHaveLength(1);
    expect(shown('2026-11-19', at.now + 900)).toBe(1);
  });

  it('lights days up again in order that it goes back over while they shrink', async () => {
    const card = await mount();
    const at = clock();
    // The one farther on left later, so that its shrink is over later.
    for (const day of ['19', '20', '21', '22']) {
      pass(card, day);
      at.now += day === '21' ? 150 : 20;
    }
    at.now += 60;
    const from = at.now;
    pass(card, '18');
    const lit = ['21', '20', '19'].map((day) => lights(`2026-11-${day}`, from, from + 900).pop()!);
    expect(lit).toEqual([...lit].sort((one, other) => one - other));
  });

  describe('once it is over', () => {
    const on = () => played.filter(({ canceled }) => canceled === Infinity);
    /** How far a day's tile jumps at most from one moment to the next. */
    const jump = (day: string, from: number, until: number) => {
      let most = 0;
      for (let when = from; when < until; when += 2) {
        most = Math.max(most, Math.abs(shown(day, when + 2) - shown(day, when)));
      }
      return most;
    };

    it.each([0, 120, 300])(
      'takes its motions off where a tile has come to, also with a page that stands still for %d ms',
      async (stall) => {
        const card = await mount();
        marked = [[0, '2026-11-18']];
        const from = performance.now();
        pass(card, '19');
        await vi.advanceTimersByTimeAsync(20);
        // Nothing handed over from here on begins before the page goes on.
        const goesOn = performance.now() + stall;
        late = () => Math.max(0, goesOn - performance.now());
        pass(card, '20');
        pass(card, '21');
        await vi.advanceTimersByTimeAsync(stall + 700);
        expect(on()).toEqual([]);
        for (const day of ['2026-11-20', '2026-11-21']) {
          expect(lights(day, from, performance.now()), day).toHaveLength(1);
          expect(jump(day, from, performance.now()), day).toBeLessThan(0.1);
        }
        expect(shown('2026-11-20', performance.now())).toBe(0);
      },
    );

    it('waits for the stylesheet to have the tile there', async () => {
      const card = await mount();
      moves = () => true;
      pass(card, '19');
      await vi.advanceTimersByTimeAsync(1500);
      expect(on().length).toBeGreaterThan(0);
      moves = () => false;
      await vi.advanceTimersByTimeAsync(100);
      expect(on()).toEqual([]);
    });

    it('ends where something else canceled the shrink it waits for', async () => {
      const card = await mount();
      pass(card, '19');
      await vi.advanceTimersByTimeAsync(20);
      pass(card, '20');
      on()
        .filter(({ day, frames }) => day === '2026-11-19' && frames[0].opacity === 1)
        .forEach((shrinks) => (shrinks.canceled = performance.now()));
      await vi.advanceTimersByTimeAsync(700);
      expect(on()).toEqual([]);
      expect(shown('2026-11-19', performance.now())).toBe(0);
    });

    it('waits for motions that are yet to begin on a page in sight, and for none once it is hidden', async () => {
      const card = await mount();
      late = () => 1e6;
      pass(card, '19');
      pass(card, '20');
      await vi.advanceTimersByTimeAsync(3000);
      expect(new Set(on().map(({ day }) => day)).size).toBe(3);
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      await vi.advanceTimersByTimeAsync(1000);
      expect(on()).toEqual([]);
      asked = 0;
      await vi.advanceTimersByTimeAsync(1000);
      expect(asked).toBe(0);
    });

    it('asks no more once the card has left', async () => {
      const card = await mount();
      moves = () => true;
      pass(card, '19');
      await vi.advanceTimersByTimeAsync(700);
      expect(asked).toBeGreaterThan(0);
      card.remove();
      expect(on()).toEqual([]);
      asked = 0;
      await vi.advanceTimersByTimeAsync(1000);
      expect(asked).toBe(0);
    });

    it('holds few of them, however often it goes to and fro between two days', async () => {
      const card = await mount();
      for (let time = 0; time < 40; time += 1) {
        pass(card, time % 2 ? '18' : '19');
        await vi.advanceTimersByTimeAsync(50);
      }
      expect(on().length).toBeLessThanOrEqual(10);
      await vi.advanceTimersByTimeAsync(1500);
      expect(on()).toEqual([]);
    });
  });

  it('leaves no day dark however fast it goes, and keeps the last ones close behind it', async () => {
    const card = await mount();
    scroll(card, '2026-12-25');
    const drawn = cells(card)
      .map((cell) => cell.querySelector<HTMLElement>('.day-tile')!.dataset.day!)
      .filter((day) => day > '2026-11-18' && day <= '2026-12-25');
    expect(drawn.length).toBeGreaterThan(30);
    const lit = grow();
    expect(lit.map(({ day }) => day)).toEqual(drawn);
    expect(lit[lit.length - 1].delay - lit[0].delay).toBeLessThanOrEqual(160.1);
  });

  it('plays the last few alone where a key takes the list to the end of a month, and waits for none', async () => {
    const card = await mount();
    list(card).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    list(card).dispatchEvent(new Event('scroll'));
    expect(grow().map(({ day }) => day.slice(8))).toEqual([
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
      '01',
    ]);
    const [first] = grow();
    expect(grow().pop()!.delay).toBeLessThanOrEqual(first.delay);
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
        played = [];
        home(card);
        list(card).dispatchEvent(event());
        scroll(card, day);
        const drawn = cells(card)
          .map((cell) => cell.querySelector<HTMLElement>('.day-tile')!.dataset.day!)
          .filter((each) => each >= first && each < '2026-11-18');
        expect(grow().map((each) => each.day)).toEqual([...drawn.reverse(), day]);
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
    const delays = () =>
      played
        .splice(0)
        .filter(({ frames }) => frames[0].opacity === 0)
        .map(({ delay }) => delay);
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
    // And by 12 ms after the day before at the least.
    expect(delays()).toEqual([136 - 20 + 12]);
    // A tile is never kept waiting for long.
    await frame(900);
    scroll(card, '2026-11-22');
    expect(delays()).toEqual([180]);
  });

  it('sets out to a day pressed before the card draws, and marks it at once', async () => {
    const card = await mount();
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
    void press(card, '2026-11-26');
    expect(played.some(({ canceled }) => canceled === Infinity)).toBe(true);
    const asks = vi.spyOn(card as unknown as { requestUpdate(): void }, 'requestUpdate');
    card.remove();
    expect(played.every(({ canceled }) => canceled < Infinity)).toBe(true);
    asks.mockClear();
    await vi.advanceTimersByTimeAsync(600);
    expect(asks).not.toHaveBeenCalled();
  });

  it('plays nothing where less motion is asked for, and draws at once', async () => {
    const card = await mount();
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
