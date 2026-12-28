/**
 * Every change of view moves by one rule (backlog item 1017): another entry of the switcher slides in
 * from the side its button is on, another mode of the same layout fades in place, and what moves is what
 * is new, all of it under the toolbar's row or the days alone. Every ordered pair of layouts and modes is
 * pressed and held to that rule in six identical files, `view-motion-walk-<n>.test.ts`, so that no file
 * outlasts a CI job's share (`helpers/view-motion.ts`); this one checks that they take every walk once,
 * and holds the cases of their own.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { $, type Card } from './helpers/dock-month';
import { expectedShardFiles, shardFiles } from './helpers/file-shards';
import {
  ARRIVAL,
  ENTRIES,
  WALKS,
  WALK_PREFIX,
  WALK_SHARDS,
  askForLess,
  card$,
  drawnAs,
  letBegin,
  mounted,
  pickEntry,
  pickMode,
  placeTitle,
  rest,
  shardWalks,
  taken,
  useViewMotion,
} from './helpers/view-motion';
import { settle } from './helpers/zero-impact';
import { TIMING, UI } from '../src/config/constants';
import { fromFirstFrame } from '../src/utils/switch-motion';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useViewMotion();

describe('a change of view', () => {
  it('is walked by files that take every walk once', () => {
    expect(shardFiles(WALK_PREFIX)).toEqual(expectedShardFiles(WALK_PREFIX, WALK_SHARDS));
    const dealt = Array.from({ length: WALK_SHARDS }, (_, at) => shardWalks(at + 1)).flat();
    expect(dealt).toHaveLength(WALKS.length);
    expect(new Set(dealt)).toEqual(new Set(WALKS));
    // One from each of the twelve modes, two for each card with lists, and each card's months out of Year.
    expect(WALKS).toHaveLength(22);
  });

  it.each([['the whole month', 'month', 'full_month']])(
    'fades in what a pick draws that closes the lists: %s',
    async (_name, view, mode) => {
      const card = await mounted('open', 820, { view, views: undefined });
      expect($(card, '.todo-dock')).not.toBeNull();
      taken();
      expect(await pickMode(card, mode)).toBe(true);
      expect($(card, '.todo-dock')).toBeNull();
      expect(taken().filter(({ ms }) => ms === 220)).toMatchObject([
        { part: 'content-container', from: 'in place at 0.25' },
      ]);
    },
  );

  it.each([
    ['Year', 'year', ['dates', 'month_columns', 'planner', 'dates']],
    ['List and its columns', 'agenda', ['column_list', 'list', 'column_list']],
    ['Month', 'month', ['weeks', 'day_list', 'full_month']],
  ])(
    'fades every mode in on a card nobody picked anything on before: %s',
    async (_name, view, modes) => {
      // Picks made before in another layout give the card another configuration, which hid this.
      // The other layouts' modes left out too: what is written for them is resolved again with a pick.
      const only = { agenda: undefined, time_grid: undefined, month: undefined, year: undefined };
      const written = card$('none') as Record<string, unknown>;
      const card = await mounted('none', 1000, {
        ...{ ...only, [view]: written[view] },
        ...{ view, views: undefined },
      });
      for (const mode of modes) {
        const before = drawnAs(card);
        taken();
        expect(await pickMode(card, mode)).toBe(true);
        expect(drawnAs(card)).not.toBe(before);
        expect(taken(), mode).toMatchObject([
          { part: 'content-container', from: 'in place at 0.25', ...ARRIVAL },
        ]);
      }
      // The one drawn already changes nothing.
      await pickMode(card, modes[modes.length - 1]);
      expect(taken()).toEqual([]);
    },
  );

  it('fades the mode in that Reset brings back', async () => {
    const card = await mounted('none', 1000, {
      view: 'year',
      views: undefined,
      toolbar: { show: true, reset: true },
    });
    await pickMode(card, 'dates');
    taken();
    $(card, '.reset-button')!.click();
    await rest(card);
    expect(taken()).toMatchObject([{ part: 'content-container', from: 'in place at 0.25' }]);
  });

  it('plays once: what comes in later and what draws it again move nothing', async () => {
    const card = await mounted('open', 1000);
    taken();
    await pickEntry(card, 'todos');
    await pickEntry(card, 'month');
    expect(taken()).toHaveLength(2);
    card.hass = { ...card.hass! };
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await vi.advanceTimersByTimeAsync(5_000);
    await settle([card]);
    expect(taken()).toEqual([]);
  });

  it('moves nothing for an entry or a mode already on screen, nor where less motion is asked', async () => {
    const card = await mounted('open', 1000);
    taken();
    await pickEntry(card, 'agenda');
    await pickMode(card, 'list');
    expect(taken()).toEqual([]);
    askForLess();
    for (const entry of ENTRIES) await pickEntry(card, entry);
    await pickEntry(card, 'month');
    await pickMode(card, 'weeks');
    expect(taken()).toEqual([]);
  });
});

describe('To-do, as it arrives', () => {
  it('has its panes from its first draw, by the height it has now rather than the one it had', async () => {
    let height = 600;
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
    const card = await mounted('open', 1000);
    const panes = async (px: number) => {
      height = px;
      await pickEntry(card, 'agenda');
      $(card, '.view-switcher-segment[data-view="todos"]')!.click();
      // No frame yet: only what one draw asks for right after itself.
      await card.updateComplete;
      await card.updateComplete;
      return $(card, '.todo-view-surface')!.classList.contains('two-panes');
    };
    expect(await panes(600)).toBe(true);
    // Beside a summary the card was low, and there is no room for the rail.
    expect(await panes(300)).toBe(false);
    expect(await panes(600)).toBe(true);
    // A quarter of a pixel short of the room it takes, which its observer says and `offsetHeight` rounds up.
    const computed = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = computed.call(window, element, pseudo);
      if (!element.matches('.todo-view')) return style;
      return new Proxy(style, {
        get: (of, key) => {
          if (key === 'height') return '359.75px';
          const value = Reflect.get(of, key, of);
          return typeof value === 'function' ? value.bind(of) : value;
        },
      });
    });
    expect(await panes(360)).toBe(false);
  });
});

/** The card's own parts a press can't reach in happy-dom, which lays nothing out. */
interface Inside {
  _sidebarShown: boolean;
  _day: { openDay(day: Date, keyboard?: boolean, from?: HTMLElement): void; leaveDay(): void };
  _visit: { openMonth(first: Date, keyboard: boolean): void; leaveMonth(): void };
  requestUpdate(): void;
}
const inside = (card: Card) => card as unknown as Inside;

describe('where the lists come or go with it', () => {
  it('a day still grows out of its date, and the view settles, the lists in the same block', async () => {
    const card = await mounted('open', 1000);
    taken();
    inside(card)._day.openDay(new Date());
    inside(card)._sidebarShown = false;
    await rest(card);
    expect(taken()).toMatchObject([
      {
        part: 'content-container',
        from: `scale(${UI.STEP_INTO_SCALE}) at 0.25`,
        ms: TIMING.STEP,
        held: true,
      },
    ]);
    inside(card)._day.leaveDay();
    inside(card)._sidebarShown = true;
    await rest(card);
    expect(taken()).toMatchObject([
      {
        part: 'todo-dock',
        from: `scale(${UI.STEP_OUT_SCALE}) at 0.25`,
        ms: TIMING.STEP,
        held: true,
      },
    ]);
  });

  it('the year settles around a month’s name, the lists it came with in the same block', async () => {
    const card = await mounted('open', 1000);
    await pickEntry(card, 'year');
    const today = new Date();
    inside(card)._visit.openMonth(new Date(today.getFullYear(), today.getMonth(), 1), false);
    inside(card)._sidebarShown = false;
    await rest(card);
    taken();
    inside(card)._visit.leaveMonth();
    inside(card)._sidebarShown = true;
    await rest(card);
    expect(taken()).toMatchObject([
      {
        part: 'todo-dock',
        from: `scale(${UI.STEP_OUT_SCALE}) at 0.25`,
        ms: TIMING.STEP,
        held: true,
      },
    ]);
  });
});

describe("the card's title, over the heading", () => {
  const inTodo = (title: Element) => title.closest('.todo-view') !== null;
  /** What played on the way to To-do and back to Month, and whether the title went along. */
  const thereAndBack = async (card: Card) => {
    taken();
    await pickEntry(card, 'todos');
    const there = taken();
    letBegin();
    await pickEntry(card, 'month');
    return [...there, ...taken()].map(({ part, title }) => `${part} ${title}`);
  };

  it.each([
    ['in the same place', { left: 16, width: 180 }, { left: 16, width: 180 }, 'still'],
    ['wrapped otherwise from there', { left: 16, width: 180 }, { left: 16, width: 368 }, 'still'],
    ['somewhere else', { left: 289, width: 100 }, { left: 16, width: 368 }, 'along'],
    ['a line lower', { left: 16, width: 180 }, { left: 16, width: 180, top: 82 }, 'along'],
  ] as const)('%s: moves only where it is new', async (_name, month, todos, title) => {
    const card = await mounted('open', 1000);
    placeTitle((at) => (inTodo(at) ? todos : month));
    expect(await thereAndBack(card)).toEqual([`todo-view ${title}`, `todo-dock ${title}`]);
  });

  it('is told right to left by its right edge', async () => {
    const card = await mounted('open', 1000);
    $(card, 'ha-card')!.style.direction = 'rtl';
    placeTitle((at) => (inTodo(at) ? { left: 16, width: 368 } : { left: 204, width: 180 }));
    expect(await thereAndBack(card)).toEqual(['todo-view still', 'todo-dock still']);
  });

  it('goes by the last draw before the first frame, and by none after it', async () => {
    const card = await mounted('open', 1000);
    let left = 289;
    placeTitle((at) => ({ left: inTodo(at) ? left : 289, width: 100 }));
    const again = async () => {
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await rest(card);
      return taken().map(({ part, title }) => `${part} ${title}`);
    };
    taken();
    await pickEntry(card, 'todos');
    expect(taken()).toMatchObject([{ part: 'todo-view', title: 'still' }]);
    // To-do drops its rail on a card too low for it.
    left = 16;
    expect(await again()).toEqual(['todo-view along']);
    // Its own slide is no other place.
    expect(await again()).toEqual([]);
    left = 289;
    expect(await again()).toEqual(['todo-view still']);
    letBegin();
    left = 16;
    expect(await again()).toEqual([]);
  });
});

describe('the start of a motion', () => {
  /** A motion as a browser keeps one, and the page's clock and frames. */
  function clock() {
    const at = { now: 0 };
    const frames: Array<() => void> = [];
    let cancel = () => {};
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
    Object.defineProperty(document, 'timeline', {
      configurable: true,
      value: {
        get currentTime() {
          return at.now;
        },
      },
    });
    const motion = {
      playState: 'running',
      startTime: 0 as number | null,
      pause: vi.fn(() => {
        motion.playState = 'paused';
        motion.startTime = null;
      }),
      play: vi.fn(() => void (motion.playState = 'running')),
      finish: vi.fn(() => void (motion.playState = 'finished')),
      finished: new Promise<void>((_done, fail) => (cancel = () => fail(new Error('canceled')))),
    };
    /** The browser's next frame, so many milliseconds on. */
    const frame = (after: number) => {
      at.now += after;
      for (const run of frames.splice(0)) run();
    };
    return { motion, at, frame, frames, cancel: () => cancel() };
  }
  afterEach(() => {
    Reflect.deleteProperty(document, 'timeline');
  });

  it('counts from its first painted frame, however long that took', () => {
    const { motion, at, frame } = clock();
    fromFirstFrame(motion as unknown as Animation);
    // The rest of the draw, then its layout and paint, which WebKit counted in.
    frame(130);
    expect(motion.playState).toBe('paused');
    frame(90);
    expect(at.now - motion.startTime!).toBe(TIMING.FRAME);
  });

  it('holds that frame until what it leads to is there, and counts from the first with it', () => {
    const { motion, at, frame } = clock();
    let isThere = false;
    fromFirstFrame(motion as unknown as Animation, () => isThere);
    for (let each = 0; each < 20; each += 1) frame(16);
    expect(motion.playState).toBe('paused');
    isThere = true;
    frame(130);
    expect(motion.playState).toBe('paused');
    frame(90);
    expect(at.now - motion.startTime!).toBe(TIMING.FRAME);
  });

  it('plays over what is there where that takes longer than half a second', () => {
    const { motion, at, frames, frame } = clock();
    fromFirstFrame(motion as unknown as Animation, () => false);
    for (let each = 0; each < 30; each += 1) frame(16);
    vi.advanceTimersByTime(TIMING.FIRST_FRAME_WAIT - 1);
    expect(motion.startTime).toBeNull();
    vi.advanceTimersByTime(1);
    // From its start, which WebKit does only where it is told when that was.
    expect([motion.startTime, motion.play.mock.calls.length]).toEqual([at.now, 0]);
    motion.playState = 'running';
    frame(16);
    expect(frames).toEqual([]);
  });

  it('loses nothing to a fast one, and leaves one canceled meanwhile as it is', () => {
    const { motion, at, frame } = clock();
    fromFirstFrame(motion as unknown as Animation);
    frame(4);
    frame(8);
    expect(at.now - motion.startTime!).toBe(8);

    fromFirstFrame(motion as unknown as Animation);
    motion.playState = 'idle';
    frame(16);
    frame(16);
    expect(motion.startTime).toBeNull();
    expect(motion.play).not.toHaveBeenCalled();
  });

  it('ends at once where less motion was asked for while it waited', () => {
    const { motion, frame } = clock();
    fromFirstFrame(motion as unknown as Animation);
    frame(16);
    askForLess();
    frame(16);
    expect(motion.finish).toHaveBeenCalledTimes(1);
    expect(motion.startTime).toBeNull();
  });

  it('lets go of its timer as it is canceled, and asks for no further frame', async () => {
    const { motion, frames, cancel } = clock();
    const before = vi.getTimerCount();
    fromFirstFrame(motion as unknown as Animation);
    expect(vi.getTimerCount()).toBe(before + 1);
    motion.playState = 'idle';
    cancel();
    await Promise.resolve();
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(before);
    for (const run of frames.splice(0)) run();
    expect(frames).toEqual([]);
  });

  it('plays without a frame where the page gets none, rather than stay half faded', () => {
    const { motion } = clock();
    fromFirstFrame(motion as unknown as Animation);
    vi.advanceTimersByTime(2 * TIMING.FIRST_FRAME_WAIT);
    expect(motion.play).toHaveBeenCalledTimes(1);
  });

  it('waits for a page that was only busy, whose first frame comes after the timer', () => {
    const { motion, at, frame } = clock();
    fromFirstFrame(motion as unknown as Animation);
    vi.advanceTimersByTime(TIMING.FIRST_FRAME_WAIT);
    frame(900);
    expect(motion.play).not.toHaveBeenCalled();
    frame(300);
    expect(at.now - motion.startTime!).toBe(TIMING.FRAME);
  });
});
