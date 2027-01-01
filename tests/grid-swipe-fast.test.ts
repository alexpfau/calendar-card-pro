/**
 * Days moved on faster than the card draws them, as on a slow tablet: none of them is missing in view, and
 * the hours stay beside them (`grid-run.ts`, `grid-track.ts`).
 */
import { describe, expect, it, vi } from 'vitest';

import { DONE, Finger, type Mounted, ONE, slid, slidCards } from './helpers/slid-card';

vi.hoisted(() => {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

slidCards();

const WORKING_WEEK = {
  start_date: 'start_of_week',
  first_day_of_week: 'monday',
  days_to_show: 5,
  time_grid: { mode: 'days', days: { min_days_to_show: 5, min_days_fallback: 'cramp' } },
};

describe('faster than the card draws', () => {
  /** A card whose every draw takes that long, as on a slow tablet. */
  const slow = async (config: object, ms: number) => {
    const card = await slid(config);
    const own = card.card.scheduleUpdate.bind(card.card);
    card.card.scheduleUpdate = async () => {
      await new Promise((then) => setTimeout(then, ms));
      return own();
    };
    // By the clock alone: a draw waits for it.
    return Object.assign(card, { settle: (time: number) => vi.advanceTimersByTimeAsync(time) });
  };
  /** Where the days drawn leave a gap in view now, by what is on the page. */
  const gapIn = ({ card }: Mounted, [left, right]: readonly [number, number]): string => {
    const places = [...card.shadowRoot.querySelectorAll('.grid-day-body')]
      .map((body) => body.getBoundingClientRect())
      .filter((each) => each.right > left && each.left < right)
      .sort((one, other) => one.left - other.left);
    let until = left;
    for (const place of places) {
      if (place.left > until + 12) break;
      until = Math.max(until, place.right);
    }
    return until >= right - 1 ? '' : `from ${Math.round(until)}`;
  };
  const LANES = {
    todo_lists: ['todo.a'],
    time_grid: { mode: 'days', days_to_show: 2, lanes: true, min_day_width: '20px' },
  };
  const swipes = async (finger: () => Finger, run: (ms: number) => Promise<void>, way: number) => {
    const own = finger();
    for (let frame = 0; frame < 4; frame += 1) {
      await own.goes(way * 30, 1);
      await run(0);
    }
    own.lifts();
    await run(40);
  };

  it.each([
    ['one day', ONE, 300],
    ['two days', { days_to_show: 2 }, 300],
    ['three days', {}, 60],
    ['three days', {}, 300],
    ['a working week', WORKING_WEEK, 300],
    ['two days over lanes', LANES, 60],
    ['two days over lanes', LANES, 300],
  ] as const)(
    'shows no empty place and ends on a day, whatever moves them: %s, %#',
    async (_, config, ms) => {
      {
        const card = await slow(config, ms);
        const inView = [
          ...card.card.shadowRoot.querySelectorAll('.grid-day-body:not([aria-hidden])'),
        ].map((body) => (body as HTMLElement).getBoundingClientRect());
        const view = [
          Math.min(...inView.map(({ left }) => left)),
          Math.max(...inView.map(({ right }) => right)),
        ] as const;
        const gaps: string[] = [];
        const run = async (time: number, what: string) => {
          const note = () => {
            const gap = gapIn(card, view);
            const at = `${what} at ${ms} ms a draw: `;
            if (gap) gaps.push(at + gap);
            // The axis stays at the area's start only where the strip begins before that.
            const strip = card.card.shadowRoot.querySelector('.slides').getAttribute('style');
            const starts = Number(/margin-inline-start: calc\((-?[\d.]+)px/.exec(strip)![1]);
            if (starts > 0) gaps.push(`${at}the strip begins at ${starts}`);
          };
          note();
          for (let after = 0; after < time; after += 4) {
            await card.settle(4);
            note();
          }
        };
        const { _gridRun: grid } = card.card;
        for (const way of [1, 1, 1, 1, -1, -1]) {
          await swipes(
            () => new Finger(card),
            (time) => run(time, 'swipes'),
            way,
          );
        }
        await run(DONE, 'after the swipes');
        for (let times = 0; times < 9; times += 1) {
          grid.turn(1);
          await run(32, 'a key held');
        }
        await run(DONE + 4 * ms, 'after the key');
        for (let times = 0; times < 12; times += 1) {
          card.area().dispatchEvent(new WheelEvent('wheel', { deltaX: -90, cancelable: true }));
          await run(16, 'a wheel');
        }
        await run(DONE + 4 * ms, 'after the wheel');
        expect([...new Set(gaps)]).toEqual([]);
        expect([grid._track._slide, grid._track._px, grid._due]).toEqual([null, 0, null]);
        document.body.replaceChildren();
      }
    },
  );
});
