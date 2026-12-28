/**
 * Every change of view moves by one rule (backlog item 1017): another entry of the switcher slides in
 * from the side its button is on, another mode of the same layout fades in place, and what moves is what
 * is new, all of it under the toolbar's row or the days alone. Every ordered pair of layouts and modes is
 * pressed here and held to that rule, which is written out below rather than read from the card.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  $,
  ANNA,
  CHORES,
  type Card,
  home,
  mount,
  useDockMonthHarness,
  widen,
} from './helpers/dock-month';
import { settle } from './helpers/zero-impact';
import { TIMING, UI } from '../src/config/constants';
import { fromFirstFrame } from '../src/utils/switch-motion';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';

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

/** What a motion on the body played. */
interface Played {
  /** Which part of the card moved. */
  readonly part: string;
  /** From where, and how visible. */
  readonly from: string;
  readonly ms: number;
  readonly easing: string;
  /** Whether it waits for its first painted frame (`fromFirstFrame`). */
  held: boolean;
  readonly over: string;
}

let played: Played[] = [];
let calm = false;

const PARTS = ['todo-view', 'todo-dock', 'content-container'];

/** Notes what plays on a part of the card's body; what plays on anything else is no change of view. */
function animate(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation {
  const part = PARTS.find((name) => this.classList.contains(name));
  let entry: Played | undefined;
  if (part) {
    entry = {
      part,
      from: `${frames[0].transform ?? 'in place'} at ${frames[0].opacity}`,
      ms: options.duration as number,
      easing: options.easing!,
      held: false,
      over: layoutOf((this.getRootNode() as ShadowRoot).host as Card),
    };
    played.push(entry);
  }
  const motion = {
    playState: 'running',
    currentTime: 0,
    cancel: () => void (motion.playState = 'idle'),
    pause: () => {
      if (entry) entry.held = true;
      motion.playState = 'paused';
    },
    play: () => void (motion.playState = 'running'),
    finished: new Promise(() => {}),
  };
  return motion as unknown as Animation;
}

useDockMonthHarness();
beforeEach(() => {
  played = [];
  calm = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: calm && query.includes('prefers-reduced-motion: reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  const file = { STAMP: 'YEAR_STAMP', install: () => YearFile };
  setYearImporter((async () => file) as unknown as Parameters<typeof setYearImporter>[0]);
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
});

const ENTRIES = ['agenda', 'time_grid', 'month', 'year', 'todos'] as const;
type Entry = (typeof ENTRIES)[number];

/** List in Columns, as the menu names its row. */
const COLUMNS = 'list_columns';

const MODES: Readonly<Record<Entry, ReadonlyArray<string>>> = {
  agenda: ['list', COLUMNS, 'day_cards', 'summary'],
  time_grid: ['day', 'days'],
  month: ['full_month', 'weeks', 'day_list'],
  year: ['planner', 'month_columns', 'dates'],
  todos: ['todos'],
};

const card$ = (lists: 'open' | 'closed' | 'none', extra: Record<string, unknown> = {}) => ({
  entities: undefined,
  config_version: 8,
  profiles: [
    { name: 'Anna', calendars: [ANNA], ...(lists !== 'none' && { todo_lists: [CHORES] }) },
  ],
  view: 'agenda',
  views: ENTRIES.filter((entry) => lists !== 'none' || entry !== 'todos'),
  ...Object.fromEntries(
    Object.entries(MODES)
      .filter(([layout]) => layout !== 'todos')
      .map(([layout, modes]) => [
        layout,
        { mode: modes[0], modes: modes.filter((mode) => mode !== COLUMNS) },
      ]),
  ),
  ...(lists !== 'none' && { todos: { sidebar: lists } }),
  toolbar: { show: true, view_switcher: true },
  ...extra,
});

const layoutOf = (card: Card): string => {
  const at = $(card, '.view-switcher [aria-pressed="true"]');
  return at?.getAttribute('data-view') ?? '';
};
/** Draws what a press asked for, and what that asks for at once: no frame, whose draws tell nothing here. */
const rest = async (card: Card) => {
  await vi.advanceTimersByTimeAsync(0);
  await settle([card], 2);
};
const pickEntry = async (card: Card, entry: string) => {
  $(card, `.view-switcher-segment[data-view="${entry}"]`)!.click();
  await rest(card);
};
const pickMode = async (card: Card, mode: string) => {
  $(card, '.mode-button')?.click();
  const row = $(card, `dialog [data-mode="${mode}"]`);
  row?.click();
  await rest(card);
  return row !== null;
};
const taken = () => played.splice(0);

/**
 * What stands in the card's body, by what it is drawn of, and the mode the menu marks beside it: List
 * and its columns are drawn of the same parts where nothing is laid out.
 */
const drawnAs = (card: Card): string => {
  if ($(card, '.todo-view')) return 'to-do';
  const area = $(card, '.content-container')!;
  const list = area.querySelector('.day-table');
  return [
    (list ?? area.firstElementChild)!.className.trim(),
    ['.columns-month', '.year-date'].filter((part) => area.querySelector(part)).join(' '),
    area.querySelectorAll('.grid-day-header').length,
    area.querySelectorAll('.month-week').length,
    $(card, 'dialog [data-mode][aria-checked="true"]')?.dataset.mode ?? '',
  ].join('|');
};

const slide = (px: number) => `translateX(${px}px) at 0.25`;
const ARRIVAL = { ms: 220, easing: 'ease-out', held: true };

async function mounted(
  lists: 'open' | 'closed' | 'none',
  width: number,
  extra: Record<string, unknown> = {},
): Promise<Card> {
  // List's columns go by what the card and its calendar are laid out at.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  const card = await mount(card$(lists, extra), home());
  await widen([card], width);
  await rest(card);
  return card;
}

type State = readonly [Entry, string];

/**
 * Presses its way through every ordered pair of what a card offers at its width, holding each press to
 * the rule. An entry opens in the mode last picked in it, so a pair that starts there may take a press or
 * two to come by; those are held to it as well.
 *
 * @param card - The card
 * @param offered - The modes it offers
 * @param only - The layout every pair is walked from; without one, each layout's modes among each
 *   other and one mode of it to the others'
 * @returns The presses that moved otherwise, or drew something else than was picked
 */
async function walk(card: Card, offered: ReadonlyArray<string>, only?: Entry): Promise<string[]> {
  const wrong: string[] = [];
  const last: Partial<Record<Entry, string>> = {};
  const states: State[] = [];
  const looks = new Map<string, string>();
  for (const entry of ENTRIES) {
    if (!$(card, `.view-switcher-segment[data-view="${entry}"]`)) continue;
    await pickEntry(card, entry);
    let picked = false;
    for (const mode of MODES[entry]) {
      if (entry === 'todos' || !(await pickMode(card, mode))) continue;
      states.push([entry, (last[entry] = mode)]);
      looks.set(mode, drawnAs(card));
      picked = true;
    }
    if (!picked) {
      states.push([entry, (last[entry] = MODES[entry][0])]);
      looks.set(MODES[entry][0], drawnAs(card));
    }
  }
  const named = (from: State, to: State) => `${from.join('.')} > ${to.join('.')}`;
  const isFirst = (state: State) => states.find(([entry]) => entry === state[0]) === state;
  const left = new Map<string, readonly [State, State]>();
  for (const from of states)
    for (const to of states) {
      const taken = only ? from[0] === only : from[0] === to[0] || (isFirst(from) && isFirst(to));
      if (from === to || !taken) continue;
      left.set(named(from, to), [from, to]);
    }
  // A mode the width has no room for is no pair, and one missing by mistake is a failure.
  expect(states.map(([, mode]) => mode)).toEqual(offered);
  expect(new Set(looks.values()).size, JSON.stringify([...looks])).toBe(states.length);

  let at: State = states[states.length - 1];
  const press = async (to: State) => {
    const from = at;
    const docked = $(card, '.todo-dock') !== null;
    taken();
    if (to[0] === from[0]) await pickMode(card, to[1]);
    else await pickEntry(card, to[0]);
    at = [to[0], to[0] === from[0] ? to[1] : last[to[0]]!];
    last[at[0]] = at[1];

    const dock = $(card, '.todo-dock') !== null;
    const whole = at[0] === 'todos' || from[0] === 'todos' || dock !== docked;
    const now = at[0] === 'todos' ? 'todo-view' : dock ? 'todo-dock' : 'content-container';
    const side = Math.sign(ENTRIES.indexOf(at[0]) - ENTRIES.indexOf(from[0]));
    const rule: Played = {
      part: whole ? now : 'content-container',
      from: side === 0 ? 'in place at 0.25' : slide(side * 20),
      ...ARRIVAL,
      over: at[0],
    };
    const was = JSON.stringify(taken());
    if (was !== JSON.stringify([rule])) wrong.push(`${named(from, at)}: ${was}`);
    if (drawnAs(card) !== looks.get(at[1])) wrong.push(`${named(from, at)} drew ${drawnAs(card)}`);
    left.delete(named(from, at));
  };
  const isOne = (a: State, b: State) => a[0] === b[0] && a[1] === b[1];
  const goTo = async (to: State) => {
    if (at[0] !== to[0]) await press(to);
    if (at[1] !== to[1]) await press(to);
  };
  while (left.size > 0) {
    const here = [...left.values()].filter(([from]) => isOne(from, at));
    const next = here.find(([, to]) => to[0] === at[0] || last[to[0]] === to[1]);
    if (next) await press(next[1]);
    else if (here.length > 0) {
      const [from, to] = here[0];
      await goTo(to);
      await goTo(from);
    } else await goTo([...left.values()][0][0]);
  }
  return wrong;
}

describe('a change of view', () => {
  const YEAR = ['planner', 'month_columns', 'dates'];
  const WIDE = [
    ...['list', COLUMNS, 'day_cards', 'summary', 'day', 'days', 'full_month', 'weeks', 'day_list'],
    ...YEAR,
  ];
  // A phone is too narrow for List's columns, and for more than one of Month's modes.
  const NARROW = ['list', 'day_cards', 'summary', 'day', 'days', 'full_month', ...YEAR, 'todos'];

  it.each(['agenda', 'time_grid', 'month', 'year'] as const)(
    'moves what is new, once, by one rule, from every mode of a layout to every other there is: %s',
    async (entry) => {
      expect(await walk(await mounted('none', 1000), WIDE, entry)).toEqual([]);
    },
    60_000,
  );

  it.each([
    ['with its lists open beside it', 'open', 1000, [...WIDE, 'todos']],
    ['with its lists closed', 'closed', 1000, [...WIDE, 'todos']],
    ['on a phone', 'open', 390, NARROW],
  ] as const)(
    'moves by it from layout to layout and mode to mode: %s',
    async (_name, lists, width, offered) => {
      expect(await walk(await mounted(lists, width), offered)).toEqual([]);
    },
    60_000,
  );

  it.each([
    ['the days in columns', 'agenda', COLUMNS],
    ['the whole month', 'month', 'full_month'],
  ])('fades in what a pick draws that closes the lists: %s', async (_name, view, mode) => {
    const card = await mounted('open', 820, { view, views: undefined });
    expect($(card, '.todo-dock')).not.toBeNull();
    taken();
    expect(await pickMode(card, mode)).toBe(true);
    expect($(card, '.todo-dock')).toBeNull();
    expect(taken().filter(({ ms }) => ms === 220)).toMatchObject([
      { part: 'content-container', from: 'in place at 0.25' },
    ]);
  });

  it.each([
    ['Year', 'year', ['dates', 'month_columns', 'planner', 'dates']],
    ['List and its columns', 'agenda', [COLUMNS, 'list', COLUMNS]],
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
    calm = true;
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

  it('the way back from a month to its year fades them in as well, where nothing played', async () => {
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
    expect(taken()).toMatchObject([{ part: 'todo-dock', from: 'in place at 0.25', ms: 220 }]);
  });
});

describe('the start of a motion', () => {
  /** A motion as a browser keeps one, and the page's clock and frames. */
  function clock() {
    const at = { now: 0 };
    const frames: Array<() => void> = [];
    let cancel = () => {};
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => void (frames[handle - 1] = () => {}));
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
    calm = true;
    frame(16);
    expect(motion.finish).toHaveBeenCalledTimes(1);
    expect(motion.startTime).toBeNull();
  });

  it('lets go of its timer and its frame as it is canceled', async () => {
    const { motion, frames, cancel } = clock();
    const before = vi.getTimerCount();
    fromFirstFrame(motion as unknown as Animation);
    expect(vi.getTimerCount()).toBe(before + 1);
    motion.playState = 'idle';
    cancel();
    await Promise.resolve();
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(before);
    // The frame it waited for does nothing, and asks for no other.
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
