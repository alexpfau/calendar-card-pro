/** Where a step stands inside a day taller than the room, as that day is drawn anew (`rendering/step-scroll.ts`). */
import { afterEach, expect, it, vi } from 'vitest';

import { LANDING, MOMENTUM, watchFlings } from '../src/rendering/landing';
import { StepScroll } from '../src/rendering/step-scroll';

afterEach(() => {
  vi.useRealTimers();
});

/** One day of rows as tall as these, in a room of 200px, gone into by two steps. */
async function stepInto(
  rows: number[],
  keyOf: (row: number) => string | undefined = () => undefined,
) {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  let drawn = rows;
  const spans = () => {
    let y = 0;
    return drawn.map((height, row) => ({ key: keyOf(row), from: y, to: (y += height) }));
  };
  const height = () => spans()[drawn.length - 1].to;
  const area = document.createElement('div');
  Object.defineProperties(area, {
    clientHeight: { value: 200 },
    scrollHeight: { get: height },
  });
  const scroll = new StepScroll(
    () => ({ days: [{ key: 'today', from: 0, to: height(), rows: spans }], top: 0 }),
    () => undefined,
    () => undefined,
  );
  scroll.step(area, 1);
  scroll.step(area, 1);
  await Promise.resolve();
  const stands = () => {
    const row = spans().findIndex(({ to }) => to > area.scrollTop + 1);
    const { from, to } = spans()[row];
    return [row, Math.round(((area.scrollTop - from) / (to - from)) * 100) / 100];
  };
  const was = stands();
  return {
    was,
    draw(next: number[]) {
      drawn = next;
      scroll.keep();
      return stands();
    },
  };
}

const each = (count: number, height: number) => Array.from({ length: count }, () => height);

it('stays at the same place of the same row as they wrap anew', async () => {
  const day = await stepInto(each(12, 100));
  expect(day.was[0]).toBeGreaterThan(0);
  expect(day.draw(each(12, 140))).toEqual(day.was);
  expect(day.draw(each(12, 60))).toEqual(day.was);
});

it('shows some of it again rather than pass over a row, as one goes', async () => {
  const day = await stepInto(each(12, 100));
  expect(day.draw(each(11, 100))).toEqual([day.was[0] - 1, day.was[1]]);
  expect(day.draw(each(14, 100))).toEqual(day.was);
});

it('keeps the row it knows as others go, before it or after', async () => {
  let names = Array.from({ length: 12 }, (_row, at) => `event ${at}`);
  const day = await stepInto(each(12, 100), (row) => names[row]);
  const [row, part] = day.was;
  names = names.slice(0, 9);
  expect(day.draw(each(9, 100))).toEqual([row, part]);
  names = names.slice(1);
  expect(day.draw(each(8, 100))).toEqual([row - 1, part]);
});

/** Days of these heights in a room of 200px, scrolled by a hand, with every write the card makes counted. */
function byHand(heights: number[]) {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  let drawn = heights;
  const days = () => {
    let y = 0;
    return drawn.map((height, day) => ({ key: `day ${day}`, from: y, to: (y += height) }));
  };
  let top = 0;
  const writes: number[] = [];
  const area = document.createElement('div');
  Object.defineProperties(area, {
    clientHeight: { value: 200 },
    scrollHeight: { get: () => days()[drawn.length - 1].to },
    scrollTop: {
      get: () => top,
      set: (at: number) => {
        writes.push(at);
        top = at;
      },
    },
  });
  const left = vi.fn();
  const scroll = new StepScroll(
    () => ({ days: days(), top: 0 }),
    left,
    () => undefined,
  );
  scroll.open(area, false);
  writes.length = 0;
  /** Where the top of the room stands: in which day, and how far into it. */
  const stands = () => {
    const day = days().findIndex(({ to }) => to > top);
    return [day, Math.round((top - days()[day].from) * 100) / 100];
  };
  return {
    writes,
    stands,
    left,
    hand: () => area.dispatchEvent(new Event('wheel')),
    /** The toolbar's step forward, there at once. */
    step: () => scroll.step(area, 1),
    /** The browser's momentum carries the list on, as no write of the card's does. */
    goes(to: number) {
      top = to;
      area.dispatchEvent(new Event('scroll'));
    },
    draw(next: number[]) {
      drawn = next;
      scroll.keep();
    },
    /** Drawn anew, with the browser keeping what is in view where it was, before it says it scrolled. */
    anchored(next: number[], by: number) {
      drawn = next;
      top += by;
      scroll.keep();
      area.dispatchEvent(new Event('scroll'));
    },
  };
}

it('keeps the day and the place in it a hand has come to, as a day above it grows on the way', () => {
  const list = byHand(each(12, 100));
  list.hand();
  list.goes(237);
  expect(list.stands()).toEqual([2, 37]);
  list.draw([140, ...each(11, 100)]);
  expect(list.writes).toEqual([277]);
  expect(list.stands()).toEqual([2, 37]);
});

it('writes nothing on the way where nothing above it moved', () => {
  const list = byHand(each(12, 100));
  list.hand();
  list.goes(237);
  list.draw(each(12, 100));
  list.draw([...each(3, 100), 160, ...each(8, 100)]);
  list.goes(251.5);
  list.draw([...each(3, 100), 160, ...each(8, 100)]);
  expect(list.writes).toEqual([]);
  expect(list.stands()).toEqual([2, 51.5]);
});

it("puts it back once a hand's way, and again only on another", () => {
  vi.useFakeTimers();
  const list = byHand(each(12, 100));
  list.hand();
  list.goes(237);
  list.draw([140, ...each(11, 100)]);
  list.goes(300);
  list.draw([180, ...each(11, 100)]);
  expect(list.writes).toEqual([277]);
  vi.advanceTimersByTime(LANDING.quiet);
  list.hand();
  list.goes(310);
  list.draw([220, ...each(11, 100)]);
  expect(list.writes).toEqual([277, 350]);
});

it('writes nothing where the browser kept the place itself, as one that anchors its scrolls does', () => {
  const list = byHand(each(12, 100));
  list.hand();
  list.goes(237);
  list.anchored([140, ...each(11, 100)], 40);
  expect(list.writes).toEqual([]);
  expect(list.stands()).toEqual([2, 37]);
});

it("writes once in a trackpad's gesture, whose wheels keep coming as the list goes", () => {
  vi.useFakeTimers();
  const list = byHand(each(12, 100));
  list.hand();
  list.goes(237);
  list.draw([140, ...each(11, 100)]);
  for (const to of [290, 300, 310]) {
    vi.advanceTimersByTime(16);
    list.hand();
    list.goes(to);
  }
  list.draw([180, ...each(11, 100)]);
  expect(list.writes).toEqual([277]);
  // The same wheels after a quiet are another gesture.
  vi.advanceTimersByTime(LANDING.quiet);
  list.hand();
  list.goes(320);
  list.draw([220, ...each(11, 100)]);
  expect(list.writes).toEqual([277, 360]);
});

it('keeps the dates it reports after a step where the browser kept the place as a day above grew', () => {
  vi.useFakeTimers();
  const list = byHand(each(12, 100));
  list.step();
  vi.runAllTimers();
  list.left.mockClear();
  const [day, into] = list.stands();
  list.anchored([140, ...each(11, 100)], 40);
  vi.runAllTimers();
  expect(list.left).not.toHaveBeenCalled();
  expect(list.stands()).toEqual([day, into]);
});

it('waits no longer for what a browser dropped of a wheel once it lets go of the list', async () => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const area = document.createElement('div');
  Object.defineProperties(area, { clientHeight: { value: 200 }, scrollHeight: { value: 2000 } });
  const days = each(10, 200).map((to, day) => ({
    key: `${day}`,
    from: day * to,
    to: (day + 1) * to,
  }));
  const scroll = new StepScroll(
    () => ({ days, top: 0 }),
    () => undefined,
    () => undefined,
  );
  const wheels = async (leaves: boolean) => {
    scroll.step(area, 1);
    await vi.advanceTimersByTimeAsync(100);
    area.dispatchEvent(new WheelEvent('wheel', { deltaY: 50 }));
    const at = area.scrollTop;
    if (leaves) scroll.leave();
    await vi.advanceTimersByTimeAsync(300);
    return area.scrollTop - at;
  };
  expect(await wheels(false)).toBe(50);
  expect(await wheels(true)).toBe(0);
});

it.each([
  ['drops parts of a pixel, as Safari does', Math.trunc],
  [
    'keeps to the screen’s own pixels at a zoom of 125%',
    (to: number) => Math.round(to * 1.25) / 1.25,
  ],
  ['does so on a screen of twice as many', (to: number) => Math.round(to * 2.5) / 2.5],
])(
  'leads to the same place from a step under way as from its end, where a browser %s',
  async (_name, kept) => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    // Lines as tall as a font makes them, so that now and then one ends within a pixel of where it counts as read.
    let y = 34.59375;
    const days = Array.from({ length: 40 }, (_day, at) => {
      const from = y;
      y += at % 7 === 6 ? 36 : 42.203125;
      return { key: `day ${at}`, from, to: y };
    });
    /** Where three steps end that are so long apart. */
    const ends = async (apart: number, height: number) => {
      let top = 0;
      const area = document.createElement('div');
      Object.defineProperties(area, {
        clientHeight: { value: height },
        scrollHeight: { value: Math.round(y) },
        scrollTop: { get: () => top, set: (to: number) => (top = kept(to)) },
      });
      const scroll = new StepScroll(
        () => ({ days, top: 34.59375, areLines: true }),
        () => undefined,
        () => undefined,
      );
      for (let steps = 0; steps < 3; steps += 1) {
        scroll.step(area, 1);
        await vi.advanceTimersByTimeAsync(apart);
      }
      await vi.advanceTimersByTimeAsync(1000);
      return top;
    };
    for (let height = 300; height < 480; height += 1) {
      expect(await ends(90, height), `${height}px`).toBe(await ends(1000, height));
    }
  },
);

it('ends what a finger left the list with as a step takes it somewhere, and only then', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const area = document.body.appendChild(document.createElement('div'));
  Object.defineProperties(area, { clientHeight: { value: 200 }, scrollHeight: { value: 4000 } });
  const days = each(40, 100).map((height, day) => ({
    key: `${day}`,
    from: day * height,
    to: (day + 1) * height,
    rows: () => [],
  }));
  const stepper = () =>
    new StepScroll(
      () => ({ days, top: 0 }),
      () => undefined,
      () => undefined,
    );
  const scroll = stepper();
  const touch = (type: string) => {
    const ev = new Event(type, { bubbles: true });
    Object.assign(ev, { changedTouches: [{ identifier: 1, target: area }] });
    area.dispatchEvent(ev);
  };
  const run = async (px: number, frames: number) => {
    for (let frame = 0; frame < frames; frame += 1) {
      await vi.advanceTimersByTimeAsync(16);
      area.scrollTop += px;
      area.dispatchEvent(new Event('scroll'));
    }
  };
  /** Whether scrolling was taken from the list since this was last asked. */
  const made: string[] = [];
  new MutationObserver(() => made.push(area.style.overflow)).observe(area, {
    attributeFilter: ['style'],
  });
  scroll.watch(area);
  scroll.step(area, 1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(made).toEqual([]);

  touch('touchstart');
  await run(20, 4);
  touch('touchend');
  await run(5, 10);
  const at = area.scrollTop;
  scroll.step(area, 1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(made.length).toBeGreaterThan(0);
  expect(area.style.overflow).toBe('');
  expect(area.scrollTop).toBeGreaterThan(at);

  // So it does where something else comes in the list, as another page.
  for (const end of [() => scroll.sent(), () => scroll.leave()]) {
    scroll.watch(area);
    touch('touchstart');
    await run(20, 4);
    touch('touchend');
    await run(5, 10);
    made.length = 0;
    end();
    await vi.advanceTimersByTimeAsync(20);
    expect(area.style.overflow).toBe('hidden');
    await vi.advanceTimersByTimeAsync(1000);
    expect(area.style.overflow).toBe('');
    made.length = 0;
    end();
    await vi.advanceTimersByTimeAsync(1000);
    expect(made).toEqual([]);
  }

  // The same list taken up again at once, as with its next page, stays held as long.
  scroll.watch(area);
  touch('touchstart');
  await run(20, 4);
  touch('touchend');
  scroll.leave();
  scroll.leave();
  scroll.watch(area);
  await vi.advanceTimersByTimeAsync(40);
  expect(area.style.overflow).toBe('hidden');
  await vi.advanceTimersByTimeAsync(1000);
  expect(area.style.overflow).toBe('');

  // What a wheel does to it later is no finger's any more.
  touch('touchstart');
  await run(20, 4);
  touch('touchend');
  await vi.advanceTimersByTimeAsync(1000);
  area.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
  await run(20, 4);
  scroll.step(area, 1);
  expect(area.style.overflow).toBe('');
  await vi.advanceTimersByTimeAsync(1000);

  // It ends where a phone's screen has it by now, which is on from where the page last heard of it.
  scroll.watch(area);
  touch('touchstart');
  await run(5, 4);
  touch('touchend');
  await run(5, 12);
  const heard = area.scrollTop;
  scroll.sent();
  expect(area.scrollTop - heard).toBeCloseTo((5 / 16) * MOMENTUM.apple.behind, 0);
  await vi.advanceTimersByTimeAsync(1000);
  // On or back counts from there, never to a day the list is past by then.
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  for (const [way, at] of [
    [1, 1000],
    [-1, 1010],
    // A few pixels past a day's start, where a part of one decides how far back it goes.
    [-1, 1066.5],
  ] as const) {
    area.scrollTop = at - way * 20 * 16;
    await vi.advanceTimersByTimeAsync(1000);
    touch('touchstart');
    touch('touchmove');
    await run(20 * way, 4);
    touch('touchend');
    await run(20 * way, 12);
    scroll.step(area, way);
    const went = [at, area.scrollTop];
    for (let frame = 0; frame < 40; frame += 1) {
      await vi.advanceTimersByTimeAsync(16);
      went.push(area.scrollTop);
    }
    expect((went[1] - at) * way).toBeGreaterThan(0);
    expect([...went].sort((one, other) => (one - other) * way)).toEqual(went);
    // Where the same press leads to from rest there.
    area.scrollTop = went[1];
    const still = stepper();
    still.step(area, way);
    await vi.advanceTimersByTimeAsync(1000);
    expect(went[went.length - 1]).toBe(area.scrollTop);
    still.leave();
  }
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  // Turned back by the finger, it goes on the way it went last: heard of in scrolls, or only as it lifts.
  for (const back of [4, 1]) {
    touch('touchstart');
    await run(20, 6);
    if (back > 1) await run(-20, back);
    else area.scrollTop -= 80;
    touch('touchend');
    if (back > 1) await run(-20, 2);
    const turned = area.scrollTop;
    scroll.sent();
    expect(area.scrollTop).toBeLessThanOrEqual(turned);
    await vi.advanceTimersByTimeAsync(1000);
  }
  // Heard of all at once, as by a busy page, it would seem far too fast: then it ends where it was heard of.
  touch('touchstart');
  touch('touchend');
  for (let scrolls = 0; scrolls < 4; scrolls += 1) {
    area.scrollTop += 30;
    area.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(2);
  }
  const late = area.scrollTop;
  scroll.sent();
  expect(area.scrollTop).toBe(late);
  await vi.advanceTimersByTimeAsync(1000);

  // A page too busy to hear of the finger before it is gone hears of what it left the list with all the same.
  scroll.watch(area);
  touch('touchstart');
  touch('touchend');
  await run(5, 10);
  scroll.step(area, 1);
  expect(area.style.overflow).toBe('hidden');
  await vi.advanceTimersByTimeAsync(1000);

  // A list let go of in the middle of that can be scrolled again, whatever list comes after it.
  touch('touchstart');
  await run(20, 4);
  touch('touchend');
  scroll.leave();
  const next = document.body.appendChild(document.createElement('div'));
  scroll.watch(next);
  await vi.advanceTimersByTimeAsync(1000);
  expect(area.style.overflow).toBe('');
  next.remove();
  area.remove();
});

it.each([
  ['the card puts it back', false],
  ['the browser kept it there', true],
])('reckons a step under a fling by that alone, as a row above grew and %s', async (_by, kept) => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const area = document.body.appendChild(document.createElement('div'));
  Object.defineProperties(area, { clientHeight: { value: 200 }, scrollHeight: { value: 9000 } });
  let grown = 0;
  const scroll = new StepScroll(
    () => ({
      days: each(60, 100).map((height, day) => ({
        key: `${day}`,
        from: day * height + (day > 0 ? grown : 0),
        to: (day + 1) * height + grown,
        rows: () => [],
      })),
      top: 0,
    }),
    () => undefined,
    () => undefined,
  );
  const touch = (type: string) => {
    const ev = new Event(type, { bubbles: true });
    Object.assign(ev, { changedTouches: [{ identifier: 1, target: area }] });
    area.dispatchEvent(ev);
  };
  const run = async (frames: number) => {
    for (let frame = 0; frame < frames; frame += 1) {
      await vi.advanceTimersByTimeAsync(16);
      area.scrollTop += 5;
      area.dispatchEvent(new Event('scroll'));
    }
  };
  /** Where a step leads to, told by the day, whatever grew above. */
  const fling = async (by: number) => {
    grown = 0;
    scroll.watch(area);
    area.scrollTop = 500;
    touch('touchstart');
    touch('touchmove');
    await run(4);
    touch('touchend');
    await run(6);
    grown = by;
    if (kept) area.scrollTop += by;
    scroll.keep();
    // Two draws in one frame are one correction.
    scroll.keep();
    area.dispatchEvent(new Event('scroll'));
    await run(2);
    const was = area.scrollTop;
    scroll.sent();
    const ahead = area.scrollTop - was;
    await vi.advanceTimersByTimeAsync(1000);
    scroll.leave();
    return [was - by, ahead];
  };
  const still = await fling(0);
  expect(still[1]).toBeGreaterThan(0);
  for (const by of [1000, 100, 20, -80]) expect(await fling(by)).toEqual(still);
  area.remove();
});

it('keeps a list it holds as wide as a scrollbar that takes room left it', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const area = document.body.appendChild(document.createElement('div'));
  const bar = () => (area.style.overflow === 'hidden' ? 0 : 16);
  Object.defineProperties(area, {
    clientHeight: { value: 200 },
    clientWidth: { get: () => 200 - bar() },
    scrollHeight: { value: 4000 },
  });
  area.style.paddingInlineEnd = '8px';
  area.style.boxSizing = 'content-box';
  const written = area.getAttribute('style');
  const ends = new AbortController();
  const landing = watchFlings(area, ends.signal);
  for (const type of ['touchstart', 'touchend']) {
    const ev = new Event(type, { bubbles: true });
    area.dispatchEvent(Object.assign(ev, { changedTouches: [{ identifier: 1, target: area }] }));
    area.scrollTop += 20;
    area.dispatchEvent(new Event('scroll'));
  }
  landing.sent();
  expect(area.style.paddingInlineEnd).toContain('16px');
  await vi.advanceTimersByTimeAsync(1000);
  expect(area.getAttribute('style')).toBe(written);
  ends.abort();
  area.remove();
});
