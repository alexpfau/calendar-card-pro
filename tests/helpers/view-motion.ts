/**
 * The harness of `view-motion.test.ts` and of its walks, `view-motion-walk-<n>.test.ts`: a card whose
 * changes of view are noted as they play, and the walk that presses its way from view to view and holds
 * each press to the rule, which is written out here rather than read from the card. Each file using it
 * mocks the logger and `utils/todos-loader` itself, as `vi.mock` applies to the file that calls it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { aroundTitle } from './around-title';
import { $, ANNA, CHORES, type Card, home, mount, useDockMonthHarness, widen } from './dock-month';
import { shardIndices, shardOf } from './file-shards';
import { settle } from './zero-impact';
import { TIMING, UI } from '../../src/config/constants';
import { setYearImporter } from '../../src/utils/year-loader';
import * as YearFile from '../../src/year/index';

/** What a motion on the body played. */
export interface Played {
  /** Which part of the card moved. */
  readonly part: string;
  /** Whether the card's title moved with it, or stood still, all else in the part moving. */
  readonly title: 'along' | 'still';
  /** From where, and how visible. */
  readonly from: string;
  readonly ms: number;
  readonly easing: string;
  /** Whether it waits for its first painted frame (`fromFirstFrame`). */
  held: boolean;
  readonly over: string;
}

let played: Group[] = [];
let calm = false;
/** What plays, or waits to, and on what. */
let live: Array<{ on: Element; motion: Pick<Animation, 'playState' | 'currentTime'> }> = [];

/**
 * Puts the card's title somewhere, as a layout would: where it starts, and, while a motion that carries
 * it is at its start, as far off as a slide begins.
 *
 * @param place - Where it is laid out, in from the card's left and top edges, 400 px wide
 */
export function placeTitle(
  place: (title: Element) => { left: number; width: number; top?: number },
): void {
  const read = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.localName === 'ha-card') return new DOMRect(0, 0, 400, 300);
    if (!this.classList.contains('card-header')) return read.call(this);
    const { left, width, top = 65 } = place(this);
    const slides = live.some(
      ({ on, motion }) =>
        on.contains(this) && motion.playState === 'paused' && motion.currentTime === 0,
    );
    return new DOMRect(left + (slides ? 20 : 0), top, width, 17);
  });
}

/** Has every motion that waits for its first frame begin. */
export const letBegin = (): void => {
  for (const { motion } of live) {
    if (motion.playState === 'paused') Object.assign(motion, { playState: 'running' });
  }
};

/** Asks for less motion from here on, to the end of the test. */
export const askForLess = (): void => void (calm = true);

const PARTS = ['todo-view', 'todo-dock', 'content-container'];

/** What moved as one so far, with the pieces it moved in. */
interface Group extends Omit<Played, 'title'> {
  readonly body: Element;
  readonly pieces: Element[];
}

/**
 * Notes what plays on a part of the card's body, or on the pieces of one around the title; what plays on
 * anything else is no change of view.
 */
function animate(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation {
  const body = this.closest('ha-card > :is(.todo-view, .todo-dock, .content-container)');
  const title = body?.querySelector('.card-header');
  const whole =
    PARTS.some((name) => this.classList.contains(name)) && !this.closest('.todo-calendar');
  let entry: Group | undefined;
  if (body && (whole || (title && aroundTitle(body).includes(this)))) {
    const from = `${frames[0].transform ?? 'in place'} at ${frames[0].opacity}`;
    const last = played[played.length - 1];
    if (last?.body === body && last.from === from && !last.pieces.includes(this)) entry = last;
    else {
      entry = {
        body,
        pieces: [],
        part: PARTS.find((name) => body.classList.contains(name))!,
        from,
        ms: options.duration as number,
        easing: options.easing!,
        held: false,
        over: layoutOf((this.getRootNode() as ShadowRoot).host as Card),
      };
      played.push(entry);
    }
    entry.pieces.push(this);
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
  live.push({ on: this, motion: motion as (typeof live)[number]['motion'] });
  return motion as unknown as Animation;
}

/** Registers what every file here runs under: the dock harness, the page's motions noted, and Year's file. */
export function useViewMotion(): void {
  useDockMonthHarness();
  beforeEach(() => {
    played = [];
    calm = false;
    live = [];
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
}

export const ENTRIES = ['agenda', 'time_grid', 'month', 'year', 'todos'] as const;
export type Entry = (typeof ENTRIES)[number];

const MODES: Readonly<Record<Entry, ReadonlyArray<string>>> = {
  agenda: ['list', 'column_list', 'day_cards', 'summary'],
  time_grid: ['day', 'days'],
  month: ['full_month', 'weeks', 'day_list'],
  year: ['planner', 'month_columns', 'dates'],
  todos: ['todos'],
};

export const card$ = (lists: 'open' | 'closed' | 'none', extra: Record<string, unknown> = {}) => ({
  entities: undefined,
  config_version: 8,
  title: 'Family',
  profiles: [
    { name: 'Anna', calendars: [ANNA], ...(lists !== 'none' && { todo_lists: [CHORES] }) },
  ],
  view: 'agenda',
  views: ENTRIES.filter((entry) => lists !== 'none' || entry !== 'todos'),
  ...Object.fromEntries(
    Object.entries(MODES)
      .filter(([layout]) => layout !== 'todos')
      .map(([layout, modes]) => [layout, { mode: modes[0], modes }]),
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
export const rest = async (card: Card) => {
  await vi.advanceTimersByTimeAsync(0);
  await settle([card], 2);
};
export const pickEntry = async (card: Card, entry: string) => {
  $(card, `.view-switcher-segment[data-view="${entry}"]`)!.click();
  await rest(card);
};
export const pickMode = async (card: Card, mode: string) => {
  $(card, '.mode-button')?.click();
  const row = $(card, `dialog [data-mode="${mode}"]`);
  row?.click();
  await rest(card);
  return row !== null;
};
export const taken = (): Played[] =>
  played.splice(0).map(({ body, pieces, part, ...rest }) => {
    const title = body.querySelector('.card-header');
    const still = !title || !pieces.some((piece) => piece.contains(title));
    // The days alone, beside lists that stand.
    const alone = pieces.length === 1 && pieces[0].classList.contains('content-container');
    // Around the title, all of the part has to move.
    if (title && still && !alone) {
      expect(new Set(pieces)).toEqual(new Set(aroundTitle(body)));
    }
    return {
      part: alone ? 'content-container' : part,
      title: still ? 'still' : 'along',
      ...rest,
    };
  });

/**
 * What stands in the card's body, by what it is drawn of, and the mode the menu marks beside it: List
 * and its columns are drawn of the same parts where nothing is laid out.
 */
export const drawnAs = (card: Card): string => {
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

export const slide = (px: number) => `translateX(${px}px) at 0.25`;
export const ARRIVAL = { ms: 220, easing: 'ease-out', held: true };

export async function mounted(
  lists: 'open' | 'closed' | 'none',
  width: number,
  extra: Record<string, unknown> = {},
): Promise<Card> {
  // List's columns go by what the card and its calendar are laid out at.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  // A year as a list of dates names a month only over something in it, and a walk comes by several.
  const fairs = [2025, 2026, 2027].map((year) => ({
    uid: `fair-${year}`,
    summary: 'Fair',
    start: { date: `${year}-11-21` },
    end: { date: `${year}-11-22` },
  }));
  const callApi = () => Promise.resolve(fairs);
  const hass = { ...home(), callApi } as unknown as Parameters<typeof mount>[1];
  const card = await mount(card$(lists, extra), hass);
  await widen([card], width);
  await rest(card);
  return card;
}

type State = readonly [Entry, string];

/** The modes the menu lists for the layout on screen, in its order, and the one it marks. */
const listed = (card: Card) => {
  const rows = [...card.shadowRoot!.querySelectorAll<HTMLElement>('dialog [data-mode]')];
  const marked = rows.find((row) => row.getAttribute('aria-checked') === 'true')?.dataset.mode;
  return { modes: rows.map((row) => row.dataset.mode!), marked };
};

/** Whether a pair of what a card offers is walked. */
type Pairs = (from: State, to: State, isFirst: (state: State) => boolean) => boolean;

/**
 * Presses its way through ordered pairs of what a card offers at its width, holding each press to the
 * rule. An entry opens in the mode last picked in it, so a pair that starts there may take a press or two
 * to come by; those are held to it as well.
 *
 * @param card - The card
 * @param offered - The modes it offers
 * @param pairs - Which pairs
 * @returns The presses that moved otherwise, or drew something else than was picked
 */
async function walk(card: Card, offered: ReadonlyArray<string>, pairs: Pairs): Promise<string[]> {
  const wrong: string[] = [];
  const last: Partial<Record<Entry, string>> = {};
  const states: State[] = [];
  for (const entry of ENTRIES) {
    if (!$(card, `.view-switcher-segment[data-view="${entry}"]`)) continue;
    await pickEntry(card, entry);
    const { modes, marked } = listed(card);
    // Without a menu there is the one mode, as To-do has none.
    const all = entry === 'todos' || modes.length === 0 ? [MODES[entry][0]] : modes;
    for (const mode of all) states.push([entry, mode]);
    last[entry] = entry === 'todos' ? 'todos' : (marked ?? all[0]);
  }
  // A mode the width has no room for is no pair, and one missing by mistake is a failure.
  expect(states.map(([, mode]) => mode)).toEqual(offered);

  const named = (from: State, to: State) => `${from.join('.')} > ${to.join('.')}`;
  const isFirst = (state: State) => states.find(([entry]) => entry === state[0]) === state;
  const left = new Map<string, readonly [State, State]>();
  for (const from of states) {
    for (const to of states) {
      if (from !== to && pairs(from, to, isFirst)) left.set(named(from, to), [from, to]);
    }
  }
  expect(left.size).toBeGreaterThan(8);

  /** What each mode was drawn as first, which it is each time, and no other is. */
  const looks = new Map<string, string>();
  const [lastEntry] = states[states.length - 1];
  let at: State = [lastEntry, last[lastEntry]!];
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
      title: 'still',
      from: side === 0 ? 'in place at 0.25' : slide(side * 20),
      ...ARRIVAL,
      over: at[0],
    };
    const was = JSON.stringify(taken());
    if (was !== JSON.stringify([rule])) wrong.push(`${named(from, at)}: ${was}`);
    const drawn = drawnAs(card);
    const marked = at[0] === 'todos' ? undefined : listed(card).marked;
    if (!looks.has(at[1])) looks.set(at[1], drawn);
    if (drawn !== looks.get(at[1]) || (marked !== undefined && marked !== at[1])) {
      wrong.push(`${named(from, at)} drew ${drawn}`);
    }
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
  expect(new Set(looks.values()).size, JSON.stringify([...looks])).toBe(looks.size);
  return wrong;
}

/** The modes of Year whose months have a name that opens them. */
const NAMED = ['planner', 'month_columns', 'dates'];

/**
 * Opens a month out of Year in each of Month's modes, from each of Year's that names its months, and goes
 * back, holding both to the rule: a step into the card grows, and one back out of it settles.
 *
 * @param card - The card
 * @param offered - The modes it offers
 * @returns The steps that moved otherwise
 */
async function visit(card: Card, offered: ReadonlyArray<string>): Promise<string[]> {
  const wrong: string[] = [];
  const press = async (selector: string, step: string, scale: number, over: Entry) => {
    const docked = $(card, '.todo-dock') !== null;
    taken();
    $(card, selector)!.click();
    await rest(card);
    const dock = $(card, '.todo-dock') !== null;
    const rule: Played = {
      part: dock !== docked && dock ? 'todo-dock' : 'content-container',
      title: 'still',
      from: `scale(${scale}) at 0.25`,
      ms: TIMING.STEP,
      easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
      held: true,
      over,
    };
    const was = JSON.stringify(taken());
    if (was !== JSON.stringify([rule])) wrong.push(`${step}: ${was}`);
  };
  const months = MODES.month.filter((mode) => offered.includes(mode));
  expect(months.length).toBeGreaterThan(0);
  for (const month of months) {
    await pickEntry(card, 'month');
    if (months.length > 1) expect(await pickMode(card, month)).toBe(true);
    await pickEntry(card, 'year');
    for (const year of NAMED) {
      expect(await pickMode(card, year)).toBe(true);
      const pair = `year.${year} into month.${month}`;
      await press('.year-month-name, .year-dates-open', pair, UI.STEP_INTO_SCALE, 'month');
      await press('.day-way-back', `${pair}, and back`, UI.STEP_OUT_SCALE, 'year');
    }
  }
  return wrong;
}

/** What a card offers that has the room for all of it, in the menus' order. */
const WIDE = [...MODES.agenda, ...MODES.time_grid, ...MODES.month, ...MODES.year];
/** What a phone offers, too narrow for more than one of Month's modes. */
const NARROW = [...MODES.agenda, ...MODES.time_grid, 'full_month', ...MODES.year, 'todos'];

interface Walk {
  readonly name: string;
  readonly lists: 'open' | 'closed' | 'none';
  readonly width: number;
  readonly offered: ReadonlyArray<string>;
  /** The pairs it walks, or nothing for the months opened out of Year. */
  readonly pairs?: Pairs;
}

const within: Pairs = ([from], [to]) => from === to;
const between: Pairs = (from, to, isFirst) => from[0] !== to[0] && isFirst(from) && isFirst(to);

/**
 * Every pair there is on a card without lists, a walk for each mode it starts from; and with lists, wide
 * and on a phone, the modes of each layout among each other, and one mode of it to the others'. Each of
 * these cards also opens months out of Year.
 */
export const WALKS: ReadonlyArray<Walk> = [
  ...WIDE.map((mode): Walk => ({
    name: `from ${mode} to everything else`,
    lists: 'none',
    width: 1000,
    offered: WIDE,
    pairs: ([, from]) => from === mode,
  })),
  ...(
    [
      ['with its lists open beside it', 'open', 1000, [...WIDE, 'todos']],
      ['with its lists closed', 'closed', 1000, [...WIDE, 'todos']],
      ['on a phone', 'open', 390, NARROW],
    ] as const
  ).flatMap(([name, lists, width, offered]): Walk[] => [
    { name: `from mode to mode, ${name}`, lists, width, offered, pairs: within },
    { name: `from layout to layout, ${name}`, lists, width, offered, pairs: between },
    { name: `out of Year into a month, ${name}`, lists, width, offered },
  ]),
  { name: 'out of Year into a month', lists: 'none', width: 1000, offered: WIDE },
];

/** The walks' files, `view-motion-walk-<n>.test.ts`. */
export const WALK_PREFIX = 'view-motion-walk';
export const WALK_SHARDS = 6;

/** The walks a shard takes. */
export const shardWalks = (shard: number): Walk[] =>
  shardIndices(WALKS.length, shard, WALK_SHARDS).map((at) => WALKS[at]);

/**
 * Registers the walks a file's name gives.
 *
 * @param url - The file's `import.meta.url`
 */
export function walkShard(url: string): void {
  useViewMotion();
  const walks = shardWalks(shardOf(url, WALK_PREFIX, WALK_SHARDS));
  describe('a change of view moves what is new, once, by one rule', () => {
    it.each(walks.map((each) => [each.name, each] as const))(
      '%s',
      async (_name, { lists, width, offered, pairs }) => {
        const card = await mounted(lists, width);
        expect(await (pairs ? walk(card, offered, pairs) : visit(card, offered))).toEqual([]);
      },
      60_000,
    );
  });
}
