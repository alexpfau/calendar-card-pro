/** Where a step stands inside a day taller than the room, as that day is drawn anew (`rendering/step-scroll.ts`). */
import { expect, it, vi } from 'vitest';

import { StepScroll } from '../src/rendering/step-scroll';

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
