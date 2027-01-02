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
