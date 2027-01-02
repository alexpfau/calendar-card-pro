/**
 * The trace a scroll through days leaves (backlog items 1084, 1118 and 1136): every day it goes past lights
 * up and shrinks again, one after another, the smaller the faster it goes. Compared with a phone's calendar
 * filmed at 60 frames a second.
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
import {
  TILE_GROW,
  TILE_GROWS,
  TILE_REST,
  TILE_SHRINK,
  TILE_SHRINKS,
} from '../src/rendering/day-tile';

/** What an effect is to show, and from when on the screen has that. */
interface Version {
  readonly from: number;
  frames: Keyframe[];
  duration: number;
}
/** An effect on a day's tile, and all it was told. */
interface Played {
  readonly day: string;
  readonly fill: string;
  start: number;
  told?: number;
  readonly versions: Version[];
  canceled: number;
  /** What the browser does once it has played, or something else cancels it. */
  finish(): void;
  lose(): void;
}

let played: Played[] = [];
/** How much later than it is told the screen shows something, where the page is busy. */
let late = () => 0;
/** Which day is the selected one from when on, which the stylesheet has full. */
let marked: Array<readonly [number, string]> = [];
const own = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

beforeEach(() => {
  [played, marked, late] = [[], [], () => 0];
  Element.prototype.animate = function (this: Element, frames: unknown, timing: unknown) {
    const { duration, fill, delay } = timing as Record<string, number> & { fill: string };
    // A waiting effect is one that another may hide.
    expect(delay).toBeUndefined();
    let [finish, lose] = [() => {}, () => {}];
    const finished = new Promise<void>((resolve, reject) => {
      [finish, lose] = [resolve, () => reject(new Error('canceled'))];
    });
    const start = performance.now() + late();
    const one: Played = {
      day: (this as HTMLElement).dataset.day ?? '',
      fill,
      start,
      versions: [{ from: start, frames: frames as Keyframe[], duration }],
      canceled: Infinity,
      finish,
      lose,
    };
    if (this.matches('.day-tile')) {
      const before = played.find(({ day, canceled }) => day === one.day && canceled === Infinity);
      expect(before, `a second effect on ${one.day}`).toBeUndefined();
      played.push(one);
    }
    const change = (told: Partial<Version>) => {
      const from = performance.now() + late();
      one.versions.push({ ...one.versions[one.versions.length - 1], ...told, from });
    };
    return {
      finished,
      cancel: () => (one.canceled = Math.min(one.canceled, performance.now())),
      play() {},
      // Told when it begins, it is where it would be by then, however late the screen shows it.
      set startTime(begins: number) {
        one.start = one.told = begins;
      },
      effect: {
        setKeyframes: (to: Keyframe[]) => change({ frames: to }),
        updateTiming: (to: { duration: number }) => change(to),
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

/** How clear a day's tile is on the screen at a moment, and how large, each of the full. */
function shown(day: string, when: number): { ink: number; size: number } {
  const selected = marked.filter(([from]) => from <= when).pop()?.[1];
  const still = selected === day ? { ink: 1, size: 1 } : { ink: 0, size: TILE_REST };
  const one = played
    .filter((each) => each.day === day && each.versions[0].from <= when && when < each.canceled)
    .pop();
  const version = one?.versions.filter(({ from }) => from <= when).pop();
  if (!one || !version) return still;
  const { frames, duration } = version;
  const share = Math.min(1, Math.max(0, (when - one.start) / duration));
  const next = Math.max(
    1,
    frames.findIndex(({ offset }, index) => index > 0 && offset! >= share),
  );
  const [from, to] = [frames[next - 1], frames[next]];
  const within = (share - from.offset!) / (to.offset! - from.offset! || 1);
  const mix = (of: (frame: Keyframe) => number) => of(from) + (of(to) - of(from)) * within;
  return {
    ink: mix(({ opacity }) => Number(opacity)),
    size: mix(({ transform }) => Number(/scale\(([\d.e-]+)\)/.exec(String(transform))![1])),
  };
}

const FRAME = 1000 / 60;
const sizeOf = (ink: number) => TILE_REST + (1 - TILE_REST) * ink;

describe('a tile', () => {
  it('grows and shrinks as a phone’s does, within 7 points on every frame', () => {
    // Size and opacity in % on each frame of a film, from the first a tile can be measured in.
    const grows = [60, 36, 72, 55, 79, 66, 86, 77, 90, 86, 95, 91, 98, 97, 100, 100];
    const shrinks = [87, 80, 74, 59, 63, 42, 52, 27, 45, 18, 39, 11, 35, 6];
    const off = (film: number[], inks: number[]) =>
      film.map((value, index) => {
        const ink = inks[Math.floor(index / 2)];
        return Math.abs(value - 100 * (index % 2 ? ink : sizeOf(ink)));
      });
    expect(Math.max(...off(grows, TILE_GROWS.slice(1)))).toBeLessThan(7);
    expect(Math.max(...off(shrinks, TILE_SHRINKS))).toBeLessThan(7);
  });

  it('goes the same way where the stylesheet plays it', () => {
    const on = ({ duration, easing }: { duration: number; easing: string }, index: number) =>
      curve(easing, Math.min(1, ((index + 1) * FRAME) / duration));
    TILE_GROWS.forEach((ink, index) => expect(ink).toBeCloseTo(on(TILE_GROW, index), 1));
    TILE_SHRINKS.forEach((ink, index) => expect(1 - ink).toBeCloseTo(on(TILE_SHRINK, index), 1));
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
    marked.push([performance.now() + late(), `2026-11-${day}`]);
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
  /** The days something is played on, in the order they were handed over. */
  const days = () => [...new Set(played.map(({ day }) => day.slice(8)))];
  /** When each of some days first shows, from a moment on; Infinity where it does not. */
  const starts = (of: string[], from: number, until = from + 1200) =>
    of.map((day) => {
      for (let when = from; when < until; when += 2) {
        if (shown(`2026-11-${day}`, when).ink > 0.02) return when;
      }
      return Infinity;
    });
  /** What a day's tile goes through on the screen, a look every few milliseconds. */
  const film = (day: string, from: number, until: number, every = 4) => {
    const looks: Array<ReturnType<typeof shown>> = [];
    for (let when = from; when < until; when += every) looks.push(shown(`2026-11-${day}`, when));
    return looks;
  };
  /** How often a tile lights up in a film, and how much of it is gone at the most from a look to the next. */
  const bumps = (looks: Array<{ ink: number }>) =>
    looks.filter(({ ink }, index) => ink > 0.02 && (looks[index - 1]?.ink ?? 0) <= 0.02).length;
  const drop = (looks: Array<{ ink: number }>) =>
    Math.max(...looks.slice(1).map(({ ink }, index) => looks[index].ink - ink));

  it('lights up every day between two it hears of, in order, and keeps the one come to', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '22');
    const between = ['19', '20', '21', '22'];
    expect(days()).toEqual(['18', ...between]);
    const lit = starts(between, at.now);
    for (let each = 1; each < lit.length; each += 1) {
      expect(lit[each] - lit[each - 1]).toBeGreaterThanOrEqual(16);
    }
    const end = at.now + 900;
    expect(between.map((day) => shown(`2026-11-${day}`, end).ink)).toEqual([0, 0, 0, 1]);
    const selected = card.shadowRoot!.querySelector<HTMLElement>('.month-selected .day-tile');
    expect(selected?.dataset.day).toBe('2026-11-22');
    // Back up, the nearest one first.
    played.forEach(({ finish }) => finish());
    await Promise.resolve();
    at.now = end;
    pass(card, '19');
    const back = starts(['21', '20', '19'], end);
    expect(back).toEqual([...back].sort((one, other) => one - other));
    expect(back[2]).toBeLessThan(Infinity);
  });

  // Largest size on a phone's film, by how long each day is on.
  it.each([
    [150, 96],
    [100, 87],
    [70, 76],
    [40, 62],
    [20, 54],
  ])('turns a day it is on for %i ms at %i percent of its size, within 10', async (each, phone) => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    for (let day = 19; day <= 26; day += 1) {
      pass(card, `${day}`);
      at.now += each;
    }
    for (const day of ['21', '22', '23', '24']) {
      const looks = film(day, from, at.now + 600);
      const most = 100 * Math.max(...looks.map(({ size, ink }) => (ink > 0.02 ? size : 0)));
      expect(Math.abs(most - phone), `${most}`).toBeLessThan(10);
      // However small, it is there in full as it turns, and its size goes slower than that.
      expect(Math.max(...looks.map(({ ink }) => ink))).toBeGreaterThan(0.95);
    }
  });

  it.each([
    ['in time, where the page hears of every frame', 16, () => 0],
    ['in time, where it hears of a scroll every 100 ms', 100, () => 0],
    ['late, by as long as a busy page paints', 70, () => 16],
  ])(
    'lights each day up once and never takes it away at once, with a screen that is %s',
    async (_how, every, by) => {
      const card = await mount();
      const at = clock();
      late = by;
      const from = at.now;
      // Some days left at once, some stayed on a while, some passed between two scrolls.
      const way: Array<[number, number]> = [
        [19, 2],
        [20, 2],
        [22, 1],
        [23, 3],
        [24, 4],
        [25, 2],
        [28, 1],
      ];
      for (const [day, waits] of way) {
        pass(card, `${day}`);
        at.now += waits * every;
      }
      for (const [day] of way) {
        const looks = film(`${day}`, from, at.now + 900);
        expect(bumps(looks), `${day}`).toBe(1);
        // A look is 4 ms: no more than a fade takes away in a frame, and that once for being late.
        if (day < 28) expect(drop(looks), `${day}`).toBeLessThan(0.3);
      }
    },
  );

  it('lights up fewer days, in order, where more go by than the screen has frames', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '19');
    at.now += 50;
    const from = at.now;
    // Nine in 50 ms, which is three frames.
    pass(card, '28');
    const between = ['20', '21', '22', '23', '24', '25', '26', '27', '28'];
    const lit = starts(between, from);
    const seen = lit.filter((when) => when < Infinity);
    expect(seen).toHaveLength(3);
    expect(seen).toEqual([...seen].sort((one, other) => one - other));
    expect(lit[8]).toBe(seen[2]);
    expect(seen[2] - seen[0]).toBeLessThanOrEqual(50);
    expect(seen[2] - from).toBeLessThanOrEqual(100);
  });

  // By the days a second, and the times between two scrolls the page hears of.
  it.each([
    [12, [50], 79],
    [12, [100], 79],
    [25, [50], 62],
    [25, [100], 62],
    [25, [150], 62],
    [25, [30, 90, 50, 140], 62],
    [45, [60], 54],
    [45, [120, 40], 54],
  ])(
    'lets no day grow larger for a page that hears late: %i a second, every %j ms',
    async (speed, waits, phone) => {
      const card = await mount();
      const at = clock();
      const trace = (card._month as unknown as { _trace: { _late: { ms: number } } })._trace;
      late = () => Math.min(...waits) / 2;
      pass(card, '01');
      at.now += 1000;
      const from = at.now;
      let was = 1;
      for (let each = 0; was < 29; each += 1) {
        trace._late.ms = Math.max(FRAME, late());
        const day = Math.min(29, 1 + Math.round(((at.now - from) * speed) / 1000));
        if (day !== was) pass(card, `${day}`.padStart(2, '0'));
        was = day;
        at.now += waits[each % waits.length];
      }
      const sizes: number[] = [];
      for (let day = 4; day < 26; day += 1) {
        const lit = film(`${day}`.padStart(2, '0'), from, at.now + 600).filter(
          ({ ink }) => ink > 0.02,
        );
        if (lit.length > 0) sizes.push(100 * Math.max(...lit.map(({ size }) => size)));
      }
      sizes.sort((one, other) => one - other);
      expect(sizes.length).toBeGreaterThan(10);
      // Nine in ten, as one that a turn or the last scroll leaves on stays longer.
      expect(sizes[Math.floor(sizes.length * 0.9)]).toBeLessThan(phone + 10);
    },
  );

  it.each([
    [2, 35, 0],
    [3, 100, 0],
    [5, 150, 0],
    [3, 100, 60],
  ])(
    'has the day come to there in full in 320 ms, after %i in %i ms and with %i more a frame takes',
    async (count, took, latency) => {
      const card = await mount();
      const at = clock();
      const trace = (card._month as unknown as { _trace: { _late: { ms: number } } })._trace;
      pass(card, '06');
      at.now += took;
      trace._late.ms = Math.max(FRAME, latency);
      const day = `${6 + count}`.padStart(2, '0');
      pass(card, day);
      expect(shown(`2026-11-${day}`, at.now + 322).ink).toBeGreaterThan(0.99);
    },
  );

  it('never falls far behind a scroll that changes days faster than that', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '01');
    at.now += 1000;
    for (let day = 2; day < 30; day += 1) {
      pass(card, `${day}`.padStart(2, '0'));
      at.now += 8;
    }
    expect(shown('2026-11-29', at.now + 365).ink).toBeGreaterThan(0.99);
  });

  it('turns around at once: what has yet to light up does not any more', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '23');
    at.now += 20;
    pass(card, '18');
    // Nothing of what was to come, but the day it turned at.
    expect(starts(['20', '21', '22'], from)).toEqual(Array(3).fill(Infinity));
    expect(bumps(film('23', from, from + 900))).toBe(1);
    expect(shown('2026-11-18', at.now + 300).ink).toBe(1);
  });

  // The days passed by now, and the times between them; then what is not to light up after the last.
  it.each([
    ['that were passed in two goes', ['23', '24', '18'], [10, 10], ['20', '21', '22', '23']],
    ['one of them left before it did', ['20', '21', '18'], [10, 10], ['19', '20']],
    ['on a turn by a day', ['28', '27'], [33], ['21', '22', '23', '24', '25', '26']],
  ])('drops days still to light up %s', async (_how, way, waits, dropped) => {
    const card = await mount();
    const at = clock();
    way.forEach((day, index) => {
      pass(card, day);
      at.now += waits[index] ?? 0;
    });
    // Those that show by then, which could no longer be told, fade as they were to.
    const from = at.now + 2 * FRAME;
    const dark = dropped.filter((day) => shown(`2026-11-${day}`, from).ink === 0);
    expect(dark.length).toBeGreaterThan(0);
    expect(starts(dark, from)).toEqual(dark.map(() => Infinity));
    expect(shown(`2026-11-${way[way.length - 1]}`, at.now + 400).ink).toBe(1);
  });

  it('drops them as a day is pressed, too', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '28');
    at.now += 20;
    const pressed = press(card, '2026-11-30');
    marked.push([at.now, '2026-11-30']);
    expect(starts(['22', '23', '24', '25', '26', '27'], at.now)).toEqual(Array(6).fill(Infinity));
    await pressed;
  });

  it('grows in four frames at the least, where a page needs all that time for one', async () => {
    const card = await mount();
    const at = clock();
    (card._month as unknown as { _trace: { _late: { ms: number } } })._trace._late.ms = 175;
    pass(card, '19');
    const inks = film('19', at.now, at.now + 400, FRAME).map(({ ink }) => ink);
    const steps = inks.slice(1).map((ink, index) => ink - inks[index]);
    expect(Math.max(...steps)).toBeLessThan(0.65);
    expect(inks[inks.length - 1]).toBe(1);
  });

  it('has a day that still shows fade, as it drops what it was to do after that', async () => {
    const card = await mount();
    const at = clock();
    const trace = (card._month as unknown as { _trace: { _late: { ms: number } } })._trace;
    const from = at.now;
    for (const [day, waits] of [
      ['20', 400],
      ['21', 136],
      ['19', 1],
      ['21', 0],
    ] as const) {
      trace._late.ms = 60;
      pass(card, day);
      at.now += waits;
    }
    expect(shown('2026-11-20', at.now).ink).toBeGreaterThan(0.2);
    const looks = film('20', from, at.now + 600);
    expect(drop(looks)).toBeLessThan(0.15);
    expect(bumps(looks)).toBe(1);
  });

  it('never takes away a day that shows, however it goes to and fro', async () => {
    const card = await mount();
    let seed = 1;
    const any = (below: number) => (seed = (seed * 16807) % 2147483647) % below;
    for (let time = 0; time < 30; time += 1) {
      const at = clock();
      at.now = 1_000 + time * 10_000;
      played = [];
      (card._month as unknown as { _trace: { end(): void; _late: { ms: number } } })._trace.end();
      pass(card, '18');
      (card._month as unknown as { _trace: { _late: { ms: number } } })._trace._late.ms =
        17 + any(160);
      const from = at.now;
      for (let each = 0; each < 5; each += 1) {
        at.now += 16 + any(100);
        pass(card, `${13 + any(12)}`);
      }
      for (let day = 13; day < 25; day += 1) {
        expect(drop(film(`${day}`, from, at.now + 900)), `${day}, round ${time}`).toBeLessThan(0.3);
      }
    }
  });

  it('goes on from where a tile is that is passed again while it shrinks', async () => {
    const card = await mount();
    const at = clock();
    const from = at.now;
    pass(card, '19');
    at.now += 150;
    pass(card, '20');
    at.now += 60;
    const was = shown('2026-11-19', at.now).ink;
    expect(was).toBeGreaterThan(0.2);
    expect(was).toBeLessThan(0.9);
    pass(card, '19');
    const looks = film('19', from, at.now + 900);
    expect(bumps(looks)).toBe(1);
    expect(looks[looks.length - 1].ink).toBe(1);
    expect(
      Math.max(...looks.slice(1).map(({ ink }, index) => ink - looks[index].ink)),
    ).toBeLessThan(0.2);
  });

  it('writes what comes next into the effect a tile has, by the clock that has', async () => {
    const card = await mount();
    const at = clock();
    pass(card, '19');
    at.now += 60;
    pass(card, '20');
    const on = played.filter(({ day }) => day === '2026-11-19');
    expect(on).toHaveLength(1);
    expect(on[0].canceled).toBe(Infinity);
    expect(on[0].versions.length).toBeGreaterThan(1);
    expect(on[0].fill).toBe('both');
    // Told when it begins: left to say so itself, Safari on a phone holds an effect and then leaps.
    expect(on[0].told).toBe(1_000);
  });

  describe('once it is over', () => {
    const on = () => played.filter(({ canceled }) => canceled === Infinity);

    it('takes its effects off', async () => {
      const card = await mount();
      pass(card, '19');
      pass(card, '20');
      expect(on()).toHaveLength(3);
      on().forEach(({ finish }) => finish());
      await settle(card, 1);
      expect(on()).toEqual([]);
    });

    it('lets go of one that something else canceled', async () => {
      const card = await mount();
      pass(card, '19');
      await settle(card, 20);
      const [, lost] = on();
      lost.canceled = performance.now();
      lost.lose();
      await settle(card, 1);
      pass(card, '20');
      expect(on().map(({ day }) => day)).toContain('2026-11-19');
    });

    it('takes them off as the page is hidden, where they stand still, and plays none there', async () => {
      const card = await mount();
      pass(card, '19');
      pass(card, '20');
      expect(on()).toHaveLength(3);
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(on()).toEqual([]);
      pass(card, '21');
      expect(on()).toEqual([]);
      const selected = card.shadowRoot!.querySelector<HTMLElement>('.month-selected .day-tile');
      expect(selected?.dataset.day).toBe('2026-11-21');
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      pass(card, '22');
      expect(on()).toHaveLength(2);
    });

    it('takes no frame a hidden page never gets for a slow one', async () => {
      const card = await mount();
      vi.stubGlobal('requestAnimationFrame', () => 0);
      pass(card, '19');
      await settle(card, 20);
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      await settle(card, 1000);
      hidden.mockReturnValue(false);
      const at = performance.now();
      pass(card, '20');
      expect(shown('2026-11-20', at + 210).ink).toBeGreaterThan(0.99);
    });

    it('hears of that only while it plays', async () => {
      const card = await mount();
      const [adds, removes] = [
        vi.spyOn(document, 'addEventListener'),
        vi.spyOn(document, 'removeEventListener'),
      ];
      const heard = (spy: typeof adds | typeof removes) =>
        spy.mock.calls.filter(([type]) => type === 'visibilitychange').map(([, hears]) => hears);
      pass(card, '19');
      expect(heard(adds).length).toBeGreaterThan(0);
      expect(heard(removes)).toEqual([]);
      on().forEach(({ finish }) => finish());
      await settle(card, 1);
      expect(heard(removes)).toEqual([heard(adds)[0]]);
    });

    it('keeps little of a course, however often it goes to and fro between two days', async () => {
      const card = await mount();
      const at = clock();
      const frames = () => on().map(({ versions }) => versions[versions.length - 1].frames.length);
      for (let time = 0; time < 100; time += 1) {
        pass(card, time % 2 ? '18' : '19');
        at.now += 50;
      }
      expect(on()).toHaveLength(2);
      expect(Math.max(...frames())).toBeLessThan(50);
    });
  });

  it('lights nothing up between where a key takes the list to the end of a month', async () => {
    const card = await mount();
    home(card);
    list(card).dispatchEvent(new Event('scroll'));
    expect(days()).toEqual(['18', '01']);
  });

  it.each([
    ['a wheel', () => new WheelEvent('wheel', { deltaY: -100, bubbles: true, composed: true })],
    ['a press', () => new PointerEvent('pointerdown', { bubbles: true, composed: true })],
    [
      'an arrow',
      () => new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }),
    ],
  ])(
    'lights up the days between as %s takes over from a key, before the list is heard of',
    async (_hand, event) => {
      // October 20, past November 1, where the key took it, and November 1 itself.
      for (const day of ['2026-10-20', '2026-11-01']) {
        const card = await mount();
        played = [];
        home(card);
        list(card).dispatchEvent(event());
        scroll(card, day);
        // Three frames and more since the card was drawn: some between, and the one come to.
        const lit = played.map((each) => each.day).slice(1);
        expect(lit.length).toBeGreaterThan(3);
        expect(lit[lit.length - 1]).toBe(day);
        expect(lit.every((each) => each >= day && each < '2026-11-18')).toBe(true);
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

  it('takes as long as the page does for a frame into account, for how soon a tile can turn', async () => {
    const card = await mount();
    let now = 1_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) => frames.push(then));
    marked = [[0, '2026-11-18']];
    const frame = async (took: number) => {
      now += took;
      frames.splice(0).forEach((then) => then(now));
      await settle(card, 1);
    };
    /** How long after a scroll the day left begins to go. */
    const turns = (day: string, left: string) => {
      pass(card, day);
      for (let wait = 0; wait < 400; wait += 1) {
        if (shown(`2026-11-${left}`, now + wait).ink < 0.99) return wait;
      }
      return Infinity;
    };
    expect(turns('19', '18')).toBeLessThan(40);
    await frame(120);
    now += 300;
    expect(turns('20', '19')).toBeGreaterThanOrEqual(120);
    await frame(20);
    now += 300;
    // What it took before counts for a while.
    expect(turns('21', '20')).toBeGreaterThanOrEqual(96);
    // A tile is never kept waiting for long.
    await frame(900);
    now += 300;
    expect(turns('22', '21')).toBeLessThanOrEqual(200);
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
