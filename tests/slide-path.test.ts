/** A way that is bent while it is played (`slide-path.ts`): no seam where it bends, and what a browser is given of it. */
import { describe, expect, it } from 'vitest';

import { type Leg, bent, framesOf, lasts, placeAt, speedAt } from '../src/rendering/slide-path';

const way = (from: number, to: number, ms: number, sets = 0): Leg[] => [
  { at: 0, ms, from, to, sets, ends: 0 },
];

describe('bending it', () => {
  it.each([
    ['farther on', { to: 900, ms: 250, sets: 2.1 }],
    ['back', { to: 0, ms: 250, sets: 2.1 }],
  ])('goes on from where it is, as fast as it was told to: %s', (_name, next) => {
    const legs = way(0, 400, 240, 4);
    const at = 90;
    const on = bent(legs, at, next);
    // What is behind it is as it was: a screen that lags shows it still.
    for (const time of [10, 50, 89]) expect(placeAt(on, time)).toBeCloseTo(placeAt(legs, time), 6);
    expect(placeAt(on, at)).toBeCloseTo(placeAt(legs, at), 6);
    expect(speedAt(on, at)).toBeCloseTo(next.sets, 6);
    expect((placeAt(on, at + 0.01) - placeAt(on, at)) / 0.01).toBeCloseTo(next.sets, 2);
    expect([lasts(on), placeAt(on, 999), speedAt(on, 999)]).toEqual([at + 250, next.to, 0]);
  });

  it('takes all of it along by as much as a hand has it off its way', () => {
    const legs = way(0, 400, 240);
    const on = bent(legs, 100, { to: 800, ms: 200, sets: 1 }, 50);
    for (const time of [20, 100]) {
      expect(placeAt(on, time)).toBeCloseTo(placeAt(legs, time) + 50, 6);
    }
  });

  it('stands where it was over before it goes on, rather than take longer to get there', () => {
    const on = bent(way(0, 400, 240), 300, { to: 900, ms: 200, sets: 1 });
    const { frames, duration } = framesOf(on, String);
    expect(frames.map(({ offset, transform }) => [offset! * duration, transform])).toEqual([
      [0, '0'],
      [240, '400'],
      [300, '400'],
      [500, '900'],
    ]);
    expect([240, 270, 300].map((time) => placeAt(on, time))).toEqual([400, 400, 400]);
  });

  it('may turn back to right where it began, by curves a browser has', () => {
    const legs = bent(way(0, 400, 240, 4), 60, { to: 0, ms: 200, sets: 2 });
    const back = placeAt(legs, 60);
    const on = bent(legs, 60, { to: back, ms: 200, sets: 2 });
    expect(placeAt(on, 120)).toBeGreaterThan(back + 20);
    expect([placeAt(on, 260), lasts(on)]).toEqual([back, 260]);
    const { frames } = framesOf(on, String);
    // One curve to where it turned, and one back.
    expect(frames).toHaveLength(4);
    expect(Number(frames[2].transform)).toBeCloseTo(placeAt(on, 60 + 200 / 3), 6);
    for (const { easing } of frames.slice(0, 3)) expect(easing).not.toMatch(/NaN|Infinity/);
  });

  it('forgets what is long behind it, and is played by its own time all the same', () => {
    let legs = way(0, 300, 240);
    for (let turn = 1; turn < 9; turn += 1) {
      legs = bent(legs, turn * 150, { to: 300 * (turn + 1), ms: 240, sets: 1 });
    }
    expect(legs.length).toBeLessThan(5);
    const { frames, duration } = framesOf(legs, String);
    expect(duration).toBe(8 * 150 + 240);
    expect(frames[0]).toMatchObject({ offset: 0, transform: String(legs[0].from) });
    const offsets = frames.map(({ offset }) => Number(offset));
    expect(offsets).toEqual([...offsets].sort((one, two) => one - two));
    expect(frames[frames.length - 1]).toMatchObject({ offset: 1, transform: '2700' });
  });
});

describe('what fades on the way', () => {
  /** Full at 200, and gone 100 to either side. */
  const seen = (px: number): number => Math.max(0, 1 - Math.abs(px - 200) / 100);
  const fades = { seen, step: 100 };

  it.each([
    ['on', 40, 360],
    ['back', 360, 40],
  ])('is whole as it stands in the middle, however it came there: %s', (_name, from, to) => {
    const legs = way(from, to, 240, (to - from) / 100);
    const { frames } = framesOf(legs, String, fades);
    expect(frames.map(({ opacity }) => Number(Number(opacity).toFixed(2)))).toEqual([
      0, 0, 1, 0, 0,
    ]);
    for (const { offset, transform } of frames) {
      expect(placeAt(legs, Number(offset) * 240)).toBeCloseTo(Number(transform), 0);
    }
  });

  it('has no part of no length where it passes one right at its end', () => {
    const { frames } = framesOf([{ ...way(0, 100.51, 120)[0], ends: 9 }], String, fades);
    expect(new Set(frames.map(({ offset }) => offset)).size).toBe(frames.length);
  });
});
