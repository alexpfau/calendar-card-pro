/**
 * The to-do surfaces' motion (backlog item 459), with the real `todos.js` behind the card's own
 * loader and only Home Assistant, the layout and the animation API faked: a row that leaves stays
 * in its place, out of every query, and closes its room, so what follows it moves with it; a row
 * that arrives opens its room; a press on a row that moves is ignored until it stops; the sidebar
 * and the rail slide with what stands beside them while the date navigation stays where it is; a
 * new body fades in. None of it delays a write, focus or what is announced, and none of it plays
 * where the system asks for less motion.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { aroundTitle } from './helpers/around-title';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import { TODO_GRACE_MS } from '../src/todos/checkoff';
import { HOLD_MS } from '../src/todos/drag';
import {
  GLIDE_DELAY_MS,
  GLIDE_EASING,
  GLIDE_MS,
  LATE_MS,
  LEAVE_MS,
  MOUNT_QUIET_MS,
  createRowMotion,
} from '../src/todos/motion';
import { CLOSE_EASING, CLOSE_MS, OPEN_EASING, OPEN_MS } from '../src/todos/slide';
import { todoStyles } from '../src/todos/styles';
import { FOLD_IDLE_MS } from '../src/todos/view';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

const LISTS = {
  [CHORES]: { state: '4', attributes: { supported_features: 127, friendly_name: 'Chores' } },
};
const ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-19' }),
  pushed('b1', 'Bins out', { due: '2026-11-20' }),
  pushed('v1', 'Vacuum', { due: '2026-11-24' }),
  pushed('m1', 'Mop the floor', { due: '2026-11-26' }),
  pushed('d1', 'Dust the shelves'),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];

function home(lists: Record<string, unknown> = LISTS, events: unknown[] = []) {
  const fake = fakeTodoHass({ lists: lists as typeof LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve(events),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

const CARD = {
  todo_lists: [CHORES],
  view: 'month',
  toolbar: { show: true },
  title: 'Family',
};

/** What the animation API was asked to play. */
interface Played {
  readonly target: Element;
  readonly keyframes: Keyframe[];
  readonly options: KeyframeAnimationOptions;
  canceled: boolean;
  finish(): void;
}

let recorder: Recorder;
let played: Played[];
let reduce: boolean;

/**
 * Where the fake layout paints an element: the calendar column, its title and the pane beside the
 * left column where one is drawn, at the card's start where not; the date navigation's arrows at
 * the row's end whatever happens; anything else a 300 × 44 box.
 */
function rectOf(element: Element): DOMRect {
  const docked = !!element.closest('.todo-dock') || !!element.closest('.two-panes');
  if (element.matches('ha-card')) return new DOMRect(0, 0, 860, 560);
  if (element.matches('.toolbar-heading')) return new DOMRect(40, 60, docked ? 350 : 790, 40);
  if (element.matches('.toolbar-month-probe')) return new DOMRect(40, 60, 150, 40);
  // The arrows' group grows beside the chips where its row is wider, its arrows at its end.
  if (element.matches('.toolbar-heading-end')) {
    return docked ? new DOMRect(700, 60, 148, 40) : new DOMRect(600, 60, 248, 40);
  }
  if (element.matches('.toolbar-identity, .toolbar-identity > .card-header')) {
    return new DOMRect(docked ? 312 : 40, 60, 200, 40);
  }
  if (element.matches('.content-container, .todo-pane')) {
    return new DOMRect(docked ? 304 : 32, 110, 520, 420);
  }
  if (element.matches('.todo-sidebar, .todo-rail')) return new DOMRect(40, 110, 256, 420);
  return new DOMRect(0, 0, 300, 44);
}

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
  played = [];
  reduce = false;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    let finish!: () => void;
    let abort!: (reason: unknown) => void;
    const finished = new Promise((resolve, reject) => {
      finish = () => resolve(undefined);
      abort = reject;
    });
    // As in a browser, a canceled animation's promise rejects.
    finished.catch(() => undefined);
    const record: Played = {
      target: this,
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      canceled: false,
      finish,
    };
    played.push(record);
    return {
      finished,
      cancel: () => {
        record.canceled = true;
        abort(new DOMException('canceled', 'AbortError'));
      },
    } as unknown as Animation;
  });
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      (query.includes('prefers-reduced-motion: reduce')
        ? { matches: reduce, media: query }
        : matchMedia(query)) as MediaQueryList,
  );
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  recorder.uninstall();
});

async function loaded(card: Card): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
}

async function mount(at: Home, config: Record<string, unknown> = {}): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...CARD, ...config });
  card.hass = at.hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await loaded(card);
  at.fake.push(CHORES, ITEMS);
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);

/** What played: one arrival, on one element or, in step, on the pieces it is made of. */
function expectArrival(target: Element | Element[] | null, offset = 0, axis = 'X') {
  expect(target).not.toBeNull();
  const targets = [target!].flat();
  expect(new Set(played.map((each) => each.target))).toEqual(new Set(targets));
  expect(played).toHaveLength(targets.length);
  for (const { keyframes, options } of played) {
    expect(keyframes).toEqual(
      offset
        ? [
            { opacity: 0.25, transform: `translate${axis}(${offset}px)` },
            { opacity: 1, transform: `translate${axis}(0)` },
          ]
        : [{ opacity: 0.25 }, { opacity: 1 }],
    );
    expect(options).toEqual({ duration: 220, easing: 'ease-out', fill: 'backwards' });
  }
}

/** The card's body around its title, which stands where it stood. */
const around = (card: Card) =>
  aroundTitle($(card, 'ha-card > :is(.todo-view, .todo-dock, .content-container)')!);

/**
 * Presses as the keyboard and assistive technology do: Space or Enter on the focused control
 * clicks it with a `detail` of 0, as `click()` does.
 */
async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** A pointer's click, which counts its presses in `detail`. */
const pointer = () =>
  new PointerEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 });

/** The keyboard's click, which counts none. */
const keyboard = () => new PointerEvent('click', { detail: 0 });

function contact(
  target: Element,
  type: string,
  x: number,
  y: number,
  options: PointerEventInit = {},
): boolean {
  return target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerType: 'touch',
      isPrimary: true,
      pointerId: 7,
      clientX: x,
      clientY: y,
      ...options,
    }),
  );
}

/** Presses with a pointer: a finger, a pen or a mouse. */
async function tap(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.dispatchEvent(pointer());
  await settle([card]);
}

/** Every request the card makes from now on to show a dialog, a to-do's details among them. */
function dialogs(card: Card): Event[] {
  const seen: Event[] = [];
  card.addEventListener('show-dialog', (ev) => seen.push(ev));
  return seen;
}

/** Presses, and lets the next animation frame come, where the slide and the fade play. */
async function pressFrame(card: Card, selector: string): Promise<void> {
  await press(card, selector);
  vi.advanceTimersToNextFrame();
  await settle([card]);
}

const key = (uid: string) => `uid\n${CHORES}\n${uid}`;
const row = (card: Card, uid: string) => $(card, `[data-key="${CSS.escape(key(uid))}"]`);

/** Opens the To-dos view on a destination, then lets the pane's quiet start pass. */
async function opened(card: Card, at: string): Promise<void> {
  await press(card, '[data-view="todos"]');
  await press(card, `.todo-rail [data-at="${CSS.escape(at)}"]`);
  await vi.advanceTimersByTimeAsync(1_000);
  await settle([card]);
  played.length = 0;
}

/** Checks a row off, has Home Assistant take it, and lets the pane fold it. */
async function folded(card: Card, at: Home, uid: string): Promise<void> {
  await press(card, `[data-key="${CSS.escape(key(uid))}"] input`);
  await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
  last(at.fake.calls).resolve();
  at.fake.push(
    CHORES,
    ITEMS.map((item) => (item.uid === uid ? { ...item, status: 'completed' } : item)),
  );
  await settle([card]);
  played.length = 0;
  // The pane folds 5 s after the press, the last thing done in it.
  await vi.advanceTimersByTimeAsync(FOLD_IDLE_MS - TODO_GRACE_MS);
  await settle([card]);
}

/** The last of a list. */
const last = <T>(list: readonly T[]): T => list[list.length - 1];

/** What played on an element, by the motion's own animations. */
const on = (element: Element | null) => played.filter((each) => each.target === element);

describe('rows leave and arrive in place (backlog item 459)', () => {
  it('folds a checked row in place: its copy closes its room, and the Completed fold follows', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    await folded(card, at, 'd1');

    // What the pane says changed at once.
    expect(row(card, 'd1')).toBeNull();
    expect($(card, '.todo-fold')?.getAttribute('aria-label')).toBe('Completed, 2');
    // Its copy stands where it was, in the flow, out of every query and out of reach.
    const ghost = $(card, '.todo-pane-body [data-motion="leave"]')!;
    expect(ghost).not.toBeNull();
    expect(ghost.parentElement?.dataset.group).toBe(`list:${CHORES}`);
    expect(ghost.inert).toBe(true);
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(ghost.style.position).not.toBe('absolute');
    expect(ghost.querySelector('[id], [data-key]')).toBeNull();
    expect(ghost.hasAttribute('data-key')).toBe(false);
    // It fades, then closes its room; the fold after it moves by layout, with nothing of its own.
    const fold = $(card, '.todo-fold-row')!;
    expect(ghost.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const [fade, close] = on(ghost);
    expect(last(fade.keyframes)).toMatchObject({ opacity: 0 });
    expect(fade.options).toMatchObject({ duration: LEAVE_MS });
    expect(last(close.keyframes)).toMatchObject({ height: '0px', minHeight: '0px' });
    expect(close.options).toMatchObject({
      duration: GLIDE_MS,
      delay: GLIDE_DELAY_MS,
      easing: GLIDE_EASING,
    });
    expect(played.filter((each) => each.target.closest('.todo-group'))).toEqual([]);

    close.finish();
    await settle([card]);
    expect(ghost.isConnected).toBe(false);
  });

  it('takes a whole section that went with its row, and leaves the next one’s rows alone', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, 'scheduled');
    expect($(card, '[data-group="scheduled:day:2026-11-24"]')).not.toBeNull();
    await folded(card, at, 'v1');

    const ghost = $(card, '.todo-pane-body [data-motion="leave"]')!;
    expect(ghost.matches('section.todo-group')).toBe(true);
    expect($(card, '[data-group="scheduled:day:2026-11-24"]')).toBeNull();
    expect(played.filter((each) => each.target.matches('[data-key]'))).toEqual([]);
  });

  it('hands focus on at once from a "+N more" that plays its way out', async () => {
    const at = home();
    const card = await mount(at);
    const items = Array.from({ length: 31 }, (_, n) => pushed(`p${n}`, `Item ${n + 1}`));
    at.fake.push(CHORES, items);
    await settle([card]);
    await opened(card, `list:${CHORES}`);
    const more = $(card, '.todo-more')!;
    expect(more.textContent?.trim()).toBe('+1 more');
    more.focus();
    at.fake.push(CHORES, items.slice(1));
    await settle([card]);
    // Its copy is still playing, and focus has gone to the pane's title already.
    expect($(card, '.todo-pane-body [data-motion="leave"]')).not.toBeNull();
    expect($(card, '.todo-pane-body .todo-more:not([data-motion] *, [data-motion])')).toBeNull();
    const title = $(card, '.todo-title-menu') ?? $(card, '#todo-pane-title[tabindex]');
    expect(title).not.toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(title);
  });

  it('opens room for a row that arrives, and fades it in', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    at.fake.push(CHORES, [...ITEMS, pushed('a1', 'Air the beds')]);
    await settle([card]);

    const [open, fade] = on(row(card, 'a1'));
    expect(open.keyframes[0]).toMatchObject({ height: '0px', minHeight: '0px' });
    expect(open.options).toMatchObject({ duration: GLIDE_MS, fill: 'backwards' });
    expect(fade.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(fade.options).toMatchObject({ fill: 'backwards' });
    // Only the row itself plays; the rest move by layout.
    expect(played.map((each) => each.target)).toEqual([row(card, 'a1'), row(card, 'a1')]);
  });

  it('ignores a pointer’s press on a row the closing room moves, and takes one once it has closed', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, 'scheduled');
    await folded(card, at, 'v1');
    expect($(card, '.todo-pane-body [data-motion="leave"]')).not.toBeNull();

    // Mop the floor keeps its place in its own section, so only the motion tells it moved.
    const box = `[data-key="${CSS.escape(key('m1'))}"] input`;
    await tap(card, box);
    expect($<HTMLInputElement>(card, box)?.checked).toBe(false);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'v1', status: 'completed' },
    ]);

    await tap(card, box);
    expect($<HTMLInputElement>(card, box)?.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(last(at.fake.calls)?.message.service_data).toEqual({ item: 'm1', status: 'completed' });
  });

  it('takes the keyboard’s press on a row the closing room moves, on its details and its checkbox', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, 'scheduled');
    await folded(card, at, 'v1');
    expect($(card, '.todo-pane-body [data-motion="leave"]')).not.toBeNull();
    const shown = dialogs(card);

    // Space or Enter lands on the focused control wherever it is drawn; a pointer may have missed.
    // A row there opens in place for editing (backlog item 755), and Escape closes it again.
    const mop = `[data-key="${CSS.escape(key('m1'))}"]`;
    await tap(card, `${mop} .todo-body`);
    expect($(card, '.todo-edit-row')).toBeNull();
    await press(card, `${mop} .todo-body`);
    expect($(card, `.todo-edit-row${mop}`)).not.toBeNull();
    expect(shown).toEqual([]);
    $(card, `${mop} .todo-add-field`)!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect($(card, '.todo-edit-row')).toBeNull();

    await tap(card, `${mop} input`);
    expect($<HTMLInputElement>(card, `${mop} input`)?.checked).toBe(false);
    await press(card, `${mop} input`);
    expect($<HTMLInputElement>(card, `${mop} input`)?.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'v1', status: 'completed' },
      { item: 'm1', status: 'completed' },
    ]);
  });

  it('takes the keyboard’s press on a sidebar row the closing room moves, where a pointer’s waits', async () => {
    const GROCERIES = 'todo.groceries';
    const at = home({
      ...LISTS,
      [GROCERIES]: {
        state: '2',
        attributes: { supported_features: 127, friendly_name: 'Groceries' },
      },
    });
    const card = await mount(at, { todo_lists: [CHORES, GROCERIES] });
    // Chores shows its two rows whole, and Groceries its own under them.
    at.fake.push(CHORES, ITEMS.slice(0, 2));
    at.fake.push(GROCERIES, [pushed('g1', 'Butter'), pushed('g2', 'Eggs')]);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(MOUNT_QUIET_MS);
    await settle([card]);
    // Bins out goes elsewhere: its copy closes its room, and Butter follows in its own block.
    at.fake.push(CHORES, ITEMS.slice(0, 1));
    await settle([card]);
    expect($(card, '.todo-sb [data-motion="leave"]')).not.toBeNull();
    const shown = dialogs(card);

    const butter = `.todo-sb [data-key="${CSS.escape(`uid\n${GROCERIES}\ng1`)}"]`;
    await tap(card, `${butter} .todo-body`);
    expect(shown).toEqual([]);
    await press(card, `${butter} .todo-body`);
    expect(shown).toHaveLength(1);

    const box = $<HTMLInputElement>(card, `${butter} input`)!;
    await tap(card, `${butter} input`);
    expect(box.checked).toBe(false);
    await press(card, `${butter} input`);
    expect(box.checked).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'g1', status: 'completed' },
    ]);
  });

  it('delays no write, focus or announced state while it plays', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    // Focus on the row about to fold.
    $(card, `[data-key="${CSS.escape(key('d1'))}"] .todo-body`)!.focus();
    await folded(card, at, 'd1');
    expect($(card, '.todo-pane-body [data-motion="leave"]')).not.toBeNull();

    // Focus went to its neighbor at once, the copy still on screen.
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-key="${CSS.escape(key('m1'))}"] .todo-body`),
    );
    // A row above the copy takes its press, and its write goes after the window as ever.
    await press(card, `[data-key="${CSS.escape(key('w1'))}"] input`);
    expect($<HTMLInputElement>(card, `[data-key="${CSS.escape(key('w1'))}"] input`)?.checked).toBe(
      true,
    );
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(last(at.fake.calls)?.message.service_data).toEqual({ item: 'w1', status: 'completed' });
  });

  it('moves no individual row across a change of destination; the whole pane fades once', async () => {
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    await press(card, '.todo-rail [data-at="today"]');
    expect($(card, '[data-motion]')).toBeNull();
    expectArrival($(card, '.todo-pane'));

    // The same destination again draws nothing new, and fades nothing.
    played.length = 0;
    await press(card, '.todo-rail [data-at="today"]');
    expect(played).toEqual([]);
  });

  it('follows rail tile and list positions, preferring the row over the column', async () => {
    const GROCERIES = 'todo.groceries';
    const card = await mount(home({ ...LISTS, [GROCERIES]: 'Groceries' }), {
      todo_lists: [CHORES, GROCERIES],
    });
    await opened(card, 'today');
    const rail = $(card, '.todo-rail')!;
    const mark = (at: string, left: number, top: number) => {
      const node = rail.querySelector(`[data-at="${at}"]`)!;
      Object.defineProperty(node, 'getBoundingClientRect', {
        configurable: true,
        value: () => new DOMRect(left, top, 80, 40),
      });
    };
    mark('today', 0, 0);
    mark('scheduled', 100, 0);
    mark('all', 0, 60);
    mark(`list:${CHORES}`, 0, 120);
    mark(`list:${GROCERIES}`, 0, 160);
    await press(card, '.todo-rail [data-at="scheduled"]');
    expectArrival($(card, '.todo-pane'), 20);
    for (const [at, offset] of [
      ['all', 20],
      [`list:${CHORES}`, 20],
      [`list:${GROCERIES}`, 20],
      [`list:${CHORES}`, -20],
      ['today', -20],
    ] as const) {
      played.length = 0;
      await press(card, `.todo-rail [data-at="${at}"]`);
      expectArrival($(card, '.todo-pane'), offset, 'Y');
    }

    played.length = 0;
    rail.style.direction = 'rtl';
    await press(card, '.todo-rail [data-at="scheduled"]');
    expectArrival($(card, '.todo-pane'), -20);
    played.length = 0;
    reduce = true;
    await press(card, '.todo-rail [data-at="all"]');
    expect(played).toEqual([]);
    expect(rail.querySelector('[data-at="all"][aria-current="true"]')).not.toBeNull();
  });

  it.each([
    {
      direction: 'ltr',
      from: 'all',
      to: `list:${CHORES}`,
      fromLeft: 10,
      toLeft: 10,
      toTop: 120,
      offset: 20,
      axis: 'Y',
    },
    {
      direction: 'rtl',
      from: 'today',
      to: 'scheduled',
      fromLeft: 110,
      toLeft: 10,
      toTop: 40,
      offset: -20,
      axis: 'X',
    },
  ] as const)(
    'measures the $direction title menu before closing and returns focus to the title',
    async ({ direction, from, to, fromLeft, toLeft, toTop, offset, axis }) => {
      const card = await mount(home());
      await opened(card, from);
      await pressFrame(card, '[aria-controls="todo-rail"]');
      await pressFrame(card, '.todo-title-menu');
      const menu = $<HTMLDialogElement>(card, '.todo-menu')!;
      expect(menu.open).toBe(true);
      const current = menu.querySelector<HTMLElement>(`[data-at="${from}"]`)!;
      const next = menu.querySelector<HTMLElement>(`[data-at="${to}"]`)!;
      current.parentElement!.style.direction = direction;
      for (const [node, left, top] of [
        [current, fromLeft, 40],
        [next, toLeft, toTop],
      ] as const) {
        Object.defineProperty(node, 'getBoundingClientRect', {
          value: () => (menu.open ? new DOMRect(left, top, 80, 35) : new DOMRect()),
        });
      }
      played.length = 0;
      await press(card, `.todo-menu [data-at="${to}"]`);
      expectArrival($(card, '.todo-pane'), offset, axis);
      expect(menu.open).toBe(false);
      expect(card.shadowRoot!.activeElement).toBe($(card, '.todo-title-menu'));
    },
  );

  it('folds Today’s Overdue at once, with no leaving rows, its button kept in view (595)', async () => {
    const at = home();
    const card = await mount(at);
    at.fake.push(CHORES, [
      ...[11, 12, 13, 14, 15, 16, 17, 18].map((day) =>
        pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
      ),
      pushed('b1', 'Bins out', { due: '2026-11-20' }),
    ]);
    await settle([card]);
    await opened(card, 'today');
    await press(card, '.todo-overdue-toggle');
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect($(card, '.todo-overdue-toggle')!.getAttribute('aria-expanded')).toBe('true');
    played.length = 0;
    const scrolled: Element[] = [];
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
    ) {
      scrolled.push(this);
    });
    await press(card, '.todo-overdue-toggle');
    vi.advanceTimersToNextFrame();
    await settle([card]);
    expect($(card, '[data-motion]')).toBeNull();
    expect(played).toEqual([]);
    expect(scrolled).toEqual([$(card, '.todo-overdue-toggle')]);
    scroll.mockRestore();
  });

  it('slides the sidebar scroller as one block in both directions and mirrors in RTL', async () => {
    const card = await mount(home(), {
      todo_lists: [{ entity: CHORES, label: '/local/anna.png' }],
      todos: { sidebar: 'open' },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    played.length = 0;
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expectArrival($(card, '.todo-sb-scroll'), -20);
    expect($(card, '[data-motion], [data-switch-exit]')).toBeNull();
    const prior = played[0];

    // Reverse while the first transition is playing.
    played.length = 0;
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(prior.canceled).toBe(true);
    expectArrival($(card, '.todo-sb-scroll'), 20);
    expect($(card, '.todo-sb-scroll .todo-sb-head img')?.getAttribute('decoding')).toBe('sync');

    // The same mode again fades nothing, nor does a mode chosen where less motion is asked for.
    played.length = 0;
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(played).toEqual([]);
    $(card, '.todo-sb-mode')!.style.direction = 'rtl';
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expectArrival($(card, '.todo-sb-scroll'), 20);
    played.length = 0;
    reduce = true;
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(played).toEqual([]);
    expect($(card, '.todo-sb-segment[data-mode="lists"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('switches sidebar modes by touch without turning the calendar or deriving a row click', async () => {
    const card = await mount(home(), {
      toolbar: { show: true, navigation: true },
      todos: { sidebar: 'open' },
    });
    const day = () => $(card, '.toolbar-heading')?.textContent;
    const before = day();
    const opened = dialogs(card);
    const source = $(card, '.todo-sb .todo-body')!;
    played.length = 0;
    contact(source, 'pointerdown', 100, 100);
    contact(source, 'pointermove', 120, 103);
    contact(source, 'pointerup', 171, 106);
    expect(contact(source, 'click', 171, 106, { detail: 1 })).toBe(false);
    await settle([card]);
    expectArrival($(card, '.todo-sb-scroll'), -20);
    expect(day()).toBe(before);
    expect(opened).toEqual([]);

    $(card, '.todo-sb-mode')!.style.direction = 'rtl';
    const today = $(card, '.todo-sb-scroll')!;
    played.length = 0;
    contact(today, 'pointerdown', 100, 100);
    contact(today, 'pointermove', 120, 102);
    contact(today, 'pointerup', 170, 106);
    await settle([card]);
    expectArrival($(card, '.todo-sb-scroll'), -20);
    expect($(card, '.todo-sb-segment[data-mode="lists"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('does not turn a vertical, reversed, canceled, or multi-touch gesture into a mode switch', async () => {
    const card = await mount(home(), { todos: { sidebar: 'open' } });
    const surface = $(card, '.todo-sb-scroll')!;
    played.length = 0;
    for (const [x, y] of [
      [103, 125],
      [85, 100],
    ]) {
      contact(surface, 'pointerdown', 100, 100);
      expect(contact(surface, 'pointermove', x, y)).toBe(true);
      contact(surface, 'pointerup', 170, 105);
    }
    contact(surface, 'pointerdown', 100, 100);
    contact(surface, 'pointermove', 120, 103);
    contact(surface, 'pointercancel', 170, 105);

    contact(surface, 'pointerdown', 100, 100);
    contact(surface, 'pointermove', 120, 103);
    contact(surface, 'pointerdown', 150, 100, { pointerId: 8, isPrimary: false });
    contact(surface, 'pointerup', 150, 100, { pointerId: 8, isPrimary: false });
    contact(surface, 'pointerup', 170, 105);
    await settle([card]);
    expect(played).toEqual([]);
    expect($(card, '.todo-sb-segment[data-mode="lists"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('accepts a new primary swipe after a release was lost', async () => {
    const card = await mount(home(), { todos: { sidebar: 'open' } });
    const surface = $(card, '.todo-sb-scroll')!;
    contact(surface, 'pointerdown', 100, 100);
    contact(surface, 'pointerdown', 105, 100, { pointerId: 8 });
    contact(surface, 'pointermove', 135, 101, { pointerId: 8 });
    contact(surface, 'pointerup', 170, 102, { pointerId: 8 });
    await settle([card]);
    expect($(card, '.todo-sb-segment[data-mode="today"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('gives a lifted sidebar row priority over a swipe in the same direction', async () => {
    const at = home();
    const card = await mount(at, { todos: { sidebar: 'open', sidebar_min_rows: 3 } });
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants', { due: '2026-11-19' }),
      pushed('d1', 'Dust the shelves'),
      pushed('d2', 'Sweep the hall'),
    ]);
    await settle([card]);
    const source = row(card, 'd1')!.querySelector('.todo-body')!;
    const surface = $(card, '.todo-sb')!;
    contact(source, 'pointerdown', 100, 100);
    await vi.advanceTimersByTimeAsync(HOLD_MS);
    expect(surface.hasAttribute('data-drag')).toBe(true);
    contact(source, 'pointermove', 120, 102);
    contact(source, 'pointerup', 170, 105);
    await settle([card]);
    expect(surface.hasAttribute('data-drag')).toBe(false);
    expect($(card, '.todo-sb-segment[data-mode="lists"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('fades nothing in where a search’s pick turns the sidebar from Today to Lists (674)', async () => {
    const card = await mount(home(), {
      toolbar: { show: true, search: true, view_switcher_layouts: ['list', 'month'] },
      todos: { sidebar: 'open', sidebar_mode: 'today' },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect($(card, '.todo-sb-segment[data-mode="today"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    const requests: Array<{ dialogTag: string; dialogParams: unknown }> = [];
    card.addEventListener('show-dialog', (ev) =>
      requests.push((ev as CustomEvent<(typeof requests)[number]>).detail),
    );
    await press(card, '.search-button');
    const request = requests.find((each) => each.dialogTag === SEARCH_PANEL_TAG)!;
    const { source } = request.dialogParams as SearchPanelParams;
    const gone = source.attach({ changed: () => {}, close: () => {} });
    played.length = 0;
    source.pick(source.find('dust').groups[0].hits[0].row.id);
    gone();
    for (let frame = 0; frame < 4; frame += 1) {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
      await settle([card]);
    }
    expect($(card, '.todo-sb-segment[data-mode="lists"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    const ring = $(card, '.todo-sb .todo-search-ring')!;
    expect(ring.querySelector('.todo-title')?.textContent).toBe('Dust the shelves');
    // The ringed row, which takes focus, arrives still: nothing above it fades in.
    expect(played.filter((each) => each.target.contains(ring))).toEqual([]);
  });

  it('moves the list pictures and headings with the whole pane without an exit copy', async () => {
    const at = home();
    const card = await mount(at, { todo_lists: [{ entity: CHORES, label: '/local/anna.png' }] });
    await opened(card, `list:${CHORES}`);
    await press(card, '.todo-rail [data-at="all"]');
    const header = $(card, '.todo-board-card .todo-card-head')!;
    expect(header.querySelector('img.label-image, img.ccp-avatar-img')).not.toBeNull();
    expectArrival($(card, '.todo-pane'));
    expect(played[0].target.contains(header)).toBe(true);
    expect($(card, '[data-motion], [data-switch-exit]')).toBeNull();

    played.length = 0;
    await press(card, '.todo-board-card .todo-route');
    expect(
      $(
        card,
        '.todo-pane-title img.label-image, .todo-pane-title img.ccp-avatar-img',
      )?.getAttribute('decoding'),
    ).toBe('sync');
    expectArrival($(card, '.todo-pane'));
    played.length = 0;
    await press(card, '.todo-rail [data-at="completed"]');
    expect($(card, '.todo-group-head .todo-clear')).not.toBeNull();
    expectArrival($(card, '.todo-pane'));
  });

  it('plays nothing where the system asks for less motion', async () => {
    reduce = true;
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    await folded(card, at, 'd1');
    expect(row(card, 'd1')).toBeNull();
    expect($(card, '[data-motion]')).toBeNull();
    at.fake.push(CHORES, [...ITEMS, pushed('a1', 'Air the beds')]);
    await settle([card]);
    expect(played).toEqual([]);
  });
});

describe('the add row’s room (backlog items 459 and 543)', () => {
  /** Paints the add row one line tall closed and its form's height open, and the rest as before. */
  function addRowHeights(): void {
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.matches('.todo-add-row')) {
        return new DOMRect(32, 160, 520, this.classList.contains('open') ? 117 : 44);
      }
      return rectOf(this);
    });
  }

  async function focusTitle(card: Card): Promise<HTMLTextAreaElement> {
    const field = $<HTMLTextAreaElement>(card, '.todo-add-field')!;
    field.focus();
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await settle([card]);
    return field;
  }

  it('glides open and closed, laid out as it ends, and plays nothing while it stays either', async () => {
    addRowHeights();
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    const field = await focusTitle(card);
    const addRow = $(card, '.todo-add-row')!;
    const [open] = on(addRow);
    expect(open.keyframes.map((frame) => frame.height)).toEqual(['44px', '117px']);
    for (const frame of open.keyframes) {
      expect(frame).toMatchObject({
        minHeight: '0px',
        overflow: 'hidden',
        gridAutoRows: 'max-content',
        alignContent: 'start',
      });
    }
    expect(open.options).toMatchObject({ duration: GLIDE_MS, easing: GLIDE_EASING });

    played.length = 0;
    field.value = 'Mop';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    expect(on(addRow)).toEqual([]);

    const cancel = $(card, '.todo-add-cancel')!;
    cancel.focus();
    cancel.click();
    await settle([card]);
    expect(addRow.classList.contains('open')).toBe(false);
    expect(on(addRow).map((each) => each.keyframes.map((frame) => frame.height))).toEqual([
      ['117px', '44px'],
    ]);
  });

  it('glides closed as Add sends, as Cancel does (backlog item 562)', async () => {
    addRowHeights();
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    const field = await focusTitle(card);
    field.value = 'Mop';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    const addRow = $(card, '.todo-add-row')!;
    played.length = 0;
    $(card, '.todo-add-send')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }),
    );
    await settle([card]);
    expect(addRow.classList.contains('open')).toBe(false);
    expect(on(addRow).map((each) => each.keyframes.map((frame) => frame.height))).toEqual([
      ['117px', '44px'],
    ]);
  });

  it('plays nothing where the system asks for less motion', async () => {
    reduce = true;
    addRowHeights();
    const at = home();
    const card = await mount(at);
    await opened(card, `list:${CHORES}`);
    await focusTitle(card);
    expect($(card, '.todo-add-row.open')).not.toBeNull();
    expect(played).toEqual([]);
  });
});

describe('a surface’s rows side by side (backlog item 459)', () => {
  /**
   * Two list cards in a grid, three rows each, under a root: the board's shape. Side by side, the
   * second card stands 320 px to the right; stacked, as a narrow board draws them, below the
   * first. Every row is 300 × 44, a card's rows one under another.
   */
  function board(stacked = false) {
    const root = document.createElement('div');
    root.innerHTML = `<div class="board" style="display:grid">${['a', 'b']
      .map(
        (card) =>
          `<section class="card" style="display:flex;flex-direction:column"><div class="rows" style="display:flex;flex-direction:column">${[
            1, 2, 3,
          ]
            .map(
              (n) =>
                `<div class="todo-row" data-key="${card}${n}"><span class="todo-title">${card}${n}</span></div>`,
            )
            .join('')}</div></section>`,
      )
      .join('')}</div>`;
    document.body.append(root);
    const rows = (card: string) =>
      root.querySelector(`.card:nth-child(${card === 'a' ? 1 : 2}) .rows`)!;
    const place = (element: Element): DOMRect => {
      const card = element.closest('.card');
      if (!card) return new DOMRect(0, 0, 640, 300);
      const second = card !== root.querySelector('.card');
      const [left, top] = second ? (stacked ? [0, 144] : [320, 0]) : [0, 0];
      const row = element.closest('[data-key]');
      if (!row) return new DOMRect(left, top, 300, 132);
      const index = [...row.parentElement!.children].indexOf(row);
      return new DOMRect(left, top + index * 44, 300, 44);
    };
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return place(this);
    });
    const row = (key: string) => root.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    return { root, rows, row };
  }

  /** A motion over the root, past its first quiet. */
  function motionOver(root: Element) {
    const motion = createRowMotion();
    motion.before(root);
    motion.after(root);
    vi.advanceTimersByTime(MOUNT_QUIET_MS);
    return motion;
  }

  it('ignores presses only where a closing room moves things: after it in its own card', () => {
    const { root, rows, row } = board();
    const motion = motionOver(root);
    const [a1, a2, a3, b3] = [row('a1'), row('a2'), row('a3'), row('b3')];
    motion.before(root);
    a2.remove();
    motion.after(root);
    expect(rows('a').querySelector('[data-motion="leave"]')).not.toBeNull();
    expect(motion.moving(a3, pointer())).toBe(true);
    expect(motion.moving(a1, pointer())).toBe(false);
    // The card beside it stands still.
    expect(motion.moving(b3, pointer())).toBe(false);
    // The keyboard presses the focused control wherever it is drawn.
    expect(motion.moving(a3, keyboard())).toBe(false);
  });

  it('ignores presses on the cards a closing room moves down, where the board stacks them', () => {
    const { root, row } = board(true);
    const motion = motionOver(root);
    const b3 = row('b3');
    motion.before(root);
    row('a2').remove();
    motion.after(root);
    expect(motion.moving(b3, pointer())).toBe(true);
  });

  it('lets a lower card be pressed where a taller card beside the changing one holds their row', () => {
    const { root, row } = board();
    const third = document.createElement('section');
    third.className = 'card third';
    third.innerHTML = '<div class="rows"><div class="todo-row" data-key="c1"></div></div>';
    root.querySelector('.board')!.append(third);
    // The first card holds two rows but is stretched to the second's height; the third is below.
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.closest('.third')) return new DOMRect(0, 276, 300, 44);
      const card = this.closest('.card');
      if (!card) return new DOMRect(0, 0, 640, 400);
      const first = card === root.querySelector('.card');
      if (this === card) return new DOMRect(first ? 0 : 320, 0, 300, 264);
      if (this.matches('.rows')) return new DOMRect(first ? 0 : 320, 0, 300, first ? 88 : 264);
      const each = this.closest('.todo-row')!;
      const index = [...each.parentElement!.children].indexOf(each);
      return new DOMRect(first ? 0 : 320, index * 44, 300, 44);
    });
    const motion = motionOver(root);
    motion.before(root);
    row('a2').remove();
    motion.after(root);
    expect(motion.moving(row('c1'), pointer())).toBe(false);
  });

  it('lets a real row open the rest of the room its pending row was opening, where it stood', () => {
    const { root, rows, row } = board();
    const motion = motionOver(root);
    const pending = document.createElement('div');
    pending.className = 'todo-row todo-pending-row';
    pending.innerHTML = '<span class="todo-title">Butter</span>';
    motion.before(root);
    rows('a').insertBefore(pending, row('a2'));
    motion.after(root);
    // Home Assistant answers while it is still 20 px tall: the real row comes in its place.
    const real = document.createElement('div');
    real.className = 'todo-row';
    real.dataset.key = 'butter';
    real.innerHTML = '<span class="todo-title">Butter</span>';
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.closest('[data-motion]')) return new DOMRect(0, 44, 300, 20);
      if (this.closest('[data-key="butter"]')) return new DOMRect(0, 64, 300, 44);
      return new DOMRect(0, 0, 640, 300);
    });
    motion.before(root);
    pending.remove();
    rows('a').insertBefore(real, row('a2'));
    played.length = 0;
    motion.after(root);
    expect(root.querySelector('[data-motion]')).toBeNull();
    const [open] = on(real);
    expect(open.keyframes[0].height).toBe('20px');
    expect(last(open.keyframes).height).toBe('44px');
  });

  it('keeps holding what follows a row that left before its room had opened', async () => {
    const { root, rows, row } = board();
    const motion = motionOver(root);
    motion.before(root);
    const added = document.createElement('div');
    added.className = 'todo-row';
    added.dataset.key = 'a2b';
    rows('a').insertBefore(added, row('a3'));
    motion.after(root);
    // It goes again at once, as a pending row does when Home Assistant answers quickly.
    motion.before(root);
    added.remove();
    motion.after(root);
    await Promise.resolve();
    await Promise.resolve();
    expect(motion.moving(row('a3'), pointer())).toBe(true);
  });

  it('takes no row in the card beside one that left for its replacement', () => {
    const { root, rows, row } = board();
    const motion = motionOver(root);
    motion.before(root);
    row('a2').remove();
    const added = document.createElement('div');
    added.className = 'todo-row';
    added.dataset.key = 'b4';
    added.innerHTML = '<span class="todo-title">b4</span>';
    rows('b').append(added);
    // Where the fake layout draws it: in the second card, level with where a2 was.
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.closest('[data-key="b4"]')) return new DOMRect(320, 88, 300, 44);
      if (this.closest('[data-motion]')) return new DOMRect(0, 44, 300, 44);
      return new DOMRect(0, 0, 640, 200);
    });
    motion.after(root);
    const ghost = rows('a').querySelector('[data-motion="leave"]')!;
    // Each plays on its own: the copy closes its room, the new row opens its own.
    expect(on(ghost).some((each) => last(each.keyframes).height === '0px')).toBe(true);
    expect(on(added).some((each) => each.keyframes[0].height === '0px')).toBe(true);
  });

  it('lets go of a row that arrived once its room has opened', async () => {
    const { root, rows } = board();
    const motion = motionOver(root);
    motion.before(root);
    const added = document.createElement('div');
    added.className = 'todo-row';
    added.dataset.key = 'a4';
    rows('a').append(added);
    motion.after(root);
    expect(motion.moving(added, pointer())).toBe(true);
    for (const each of on(added)) each.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(motion.moving(added, pointer())).toBe(false);
  });
});

describe('the left column slides, the body fades (backlog item 459)', () => {
  /** The horizontal offset an animation starts or ends at. */
  const shift = (frame: Keyframe | undefined) =>
    Number(/translateX\((-?[\d.]+)px\)/.exec(String(frame?.transform))?.[1]);

  it('slides the sidebar with the calendar and its title, and leaves the date navigation be', async () => {
    const card = await mount(home());
    expect($(card, '.todo-sidebar')).not.toBeNull();
    played.length = 0;

    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    const ghost = $(card, 'ha-card > .todo-sidebar[data-motion="leave"]')!;
    expect(ghost).not.toBeNull();
    expect(ghost.inert).toBe(true);
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(ghost.style.position).toBe('absolute');
    expect(ghost.id).toBe('');
    const [out] = on(ghost);
    expect([shift(out.keyframes[0]), shift(out.keyframes[1])]).toEqual([0, -272]);
    expect(out.keyframes.map((frame) => frame.opacity)).toEqual([1, 0]);
    expect(out.options).toMatchObject({ duration: CLOSE_MS, easing: CLOSE_EASING });
    for (const part of ['.content-container', '.toolbar-identity']) {
      const [moved] = on($(card, part));
      expect([shift(moved.keyframes[0]), shift(moved.keyframes[1])], part).toEqual([272, 0]);
    }
    expect(on($(card, '.toolbar-heading-end'))).toEqual([]);

    played.length = 0;
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    // The copy still sliding out goes as the sidebar comes back.
    expect(ghost.isConnected).toBe(false);
    const [slide] = on($(card, '.todo-sidebar'));
    expect([shift(slide.keyframes[0]), shift(slide.keyframes[1])]).toEqual([-272, 0]);
    expect(slide.keyframes.map((frame) => frame.opacity)).toEqual([0, 1]);
    expect(slide.options).toMatchObject({ duration: OPEN_MS, easing: OPEN_EASING });
    expect(on($(card, '.toolbar-heading-end'))).toEqual([]);
  });

  it('ends what slides as the card goes, and waits for nothing after it', async () => {
    const card = await mount(home());
    played.length = 0;
    const set = vi.spyOn(globalThis, 'setTimeout');
    const cleared = vi.spyOn(globalThis, 'clearTimeout');
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    // What takes the sidebar away should its slide never end.
    const late = set.mock.results.filter((_, at) => set.mock.calls[at][1] === CLOSE_MS + LATE_MS);
    expect(late).toHaveLength(1);
    const slid = [$(card, 'ha-card > .todo-sidebar[data-motion="leave"]')!].concat(
      ['.content-container', '.toolbar-identity'].map((part) => $(card, part)!),
    );
    expect(slid.map((each) => on(each).map(({ canceled }) => canceled))).toEqual([
      [false],
      [false],
      [false],
    ]);
    card.remove();
    await settle([card]);
    expect(slid.map((each) => on(each).map(({ canceled }) => canceled))).toEqual([
      [true],
      [true],
      [true],
    ]);
    expect(cleared.mock.calls.flat()).toContain(late[0].value);
  });

  it('slides an opening sidebar once, and plays nothing on one drawn again', async () => {
    const card = await mount(home());
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    played.length = 0;
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    expect(on($(card, '.todo-sidebar'))).toHaveLength(1);

    // Docked again after the card narrowed: the same sidebar, drawn again, plays nothing.
    vi.advanceTimersToNextFrame();
    await settle([card]);
    played.length = 0;
    deliverWidth(card, 600);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todo-sidebar')).toBeNull();
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    vi.advanceTimersToNextFrame();
    await settle([card]);
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expect(played).toEqual([]);

    // Back from the To-dos view, only the switcher's motion plays, not a second sidebar opening.
    await pressFrame(card, '[data-view="todos"]');
    played.length = 0;
    await pressFrame(card, '[data-view="month"]');
    expectArrival(around(card), -20);
    expect(on($(card, '.todo-sidebar'))).toHaveLength(1);
  });

  it('slides the rail with the pane, its title inside it, in the To-dos view', async () => {
    const card = await mount(home());
    await pressFrame(card, '[data-view="todos"]');
    played.length = 0;

    await pressFrame(card, '[aria-controls="todo-rail"]');
    // Back in its surface, which its colors come from, and out of reach.
    const ghost = $(card, '.todo-view-surface > .todo-rail[data-motion="leave"]')!;
    expect(ghost).not.toBeNull();
    expect(ghost.inert).toBe(true);
    expect(ghost.style.position).toBe('absolute');
    expect(ghost.querySelector('[data-at], [id]')).toBeNull();
    const [moved] = on($(card, '.todo-pane'));
    expect([shift(moved.keyframes[0]), shift(moved.keyframes[1])]).toEqual([272, 0]);
    // The title rides in the pane.
    expect(on($(card, '.todo-pane .toolbar-identity'))).toEqual([]);
  });

  it('fades chips with the sidebar push but not when a chip is toggled', async () => {
    // Only's control, which a card of two or more profiles draws before the chips, the width of
    // its word and chevron, and the three chips beside it, which fit the room it leaves them.
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.matches('.legend-only-control')) return new DOMRect(240, 64, 64, 32);
      if (this.matches('.legend-chips')) return new DOMRect(312, 64, 260, 32);
      // Month's button and the arrows, at the row's end.
      if (this.matches('.mode-button')) return new DOMRect(620, 64, 110, 24);
      if (this.matches('.date-navigation')) return new DOMRect(738, 64, 92, 24);
      return rectOf(this);
    });
    const card = await mount(home(), {
      entities: [ANNA, 'calendar.ben'],
      toolbar: { show: true, legend: 'chips' },
      todos: { sidebar: 'closed' },
    });
    expect($(card, '.toolbar-legend .legend-chip')).not.toBeNull();
    played.length = 0;
    await pressFrame(card, '.legend-chip[data-calendar="profile:ben"]');
    expect(played).toEqual([]);
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    const leaving = played.find((each) => each.target.matches('.toolbar-legend[data-motion]'));
    expect(leaving?.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    played.length = 0;
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    const entering = played.find((each) =>
      each.target.matches('.toolbar-legend:not([data-motion])'),
    );
    expect(entering?.keyframes.map(({ opacity }) => opacity)).toEqual([0.25, 1]);
  });

  it('slides between visible layouts and To-dos, mirroring the switcher in RTL', async () => {
    const card = await mount(home());
    played.length = 0;
    await pressFrame(card, '[data-view="todos"]');
    expectArrival(around(card), 20);

    // A layout other than the one left, picked from To-dos: the body moves once, to the left.
    played.length = 0;
    await pressFrame(card, '[data-view="agenda"]');
    expectArrival(around(card), -20);

    // Between two calendar layouts, only the days move. The list is on Month's right in RTL.
    $(card, '.view-switcher')!.style.direction = 'rtl';
    played.length = 0;
    await pressFrame(card, '[data-view="month"]');
    expectArrival($(card, '.content-container'), -20);
    expect($(card, '[data-switch-exit]')).toBeNull();
    card.remove();
    expect(played[0].canceled).toBe(true);
  });

  it('slides the two visible phone segments, and a layout in the menu from where its own would be', async () => {
    const card = await mount(home());
    deliverWidth(card, 300);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    played.length = 0;
    await pressFrame(card, '.view-switcher.split > [data-view="todos"]');
    expectArrival(around(card), 20);

    played.length = 0;
    await pressFrame(card, '.view-switcher-pill');
    expectArrival($(card, '.content-container'), -20);
    expect($(card, '.todo-view')).toBeNull();

    await pressFrame(card, '.view-switcher-pill');
    played.length = 0;
    await pressFrame(card, '.layout-menu-row[data-view="agenda"]');
    expectArrival($(card, '.content-container'), -20);
  });

  it('slides visible calendar layouts without loading the to-do module', async () => {
    const loads = vi.mocked(Loader.loadTodos).mock.calls.length;
    const card = await mount(home(), { todo_lists: [] });
    played.length = 0;
    await pressFrame(card, '.view-switcher-segment[data-view="agenda"]');
    expect(played.some((each) => shift(each.keyframes[0]) < 0)).toBe(true);
    expect(vi.mocked(Loader.loadTodos).mock.calls).toHaveLength(loads);
  });

  it('includes the sidebar in a layout arrival when it docks', async () => {
    const card = await mount(home(), { todos: { sidebar: 'auto' } });
    deliverWidth(card, 900);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todo-sidebar')).toBeNull();
    played.length = 0;
    await pressFrame(card, '[data-view="agenda"]');
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expectArrival($(card, 'ha-card > .todo-dock'), -20);
  });

  it('includes lane and board headers in the one arrival, using the shared picture renderer', async () => {
    const picture = '/local/anna.png';
    const card = await mount(
      home(LISTS, [
        {
          summary: 'Library pickup',
          start: { dateTime: '2026-11-20T13:00:00Z' },
          end: { dateTime: '2026-11-20T14:00:00Z' },
        },
      ]),
      {
        entities: [{ entity: ANNA, label: picture }, 'calendar.ben'],
        todo_lists: [{ entity: CHORES, label: picture, lane: ANNA }],
        view: 'list',
        lanes: true,
      },
    );
    played.length = 0;
    await pressFrame(card, '[data-mode="day_cards"]');
    expectArrival($(card, '.content-container'));
    expect($(card, '.lane-header img')?.getAttribute('decoding')).toBe('sync');
    expect(played[0].target.contains($(card, '.lane-header'))).toBe(true);

    played.length = 0;
    await pressFrame(card, '[data-view="todos"]');
    expectArrival(around(card), 20);
    expect($(card, '.todo-card-head img')?.getAttribute('decoding')).toBe('sync');
  });

  it.each([
    { direction: 'ltr', offset: 20 },
    { direction: 'rtl', offset: -20 },
  ])(
    'brings in the body from To-dos’ side on a $direction sidebar headline link',
    async ({ direction, offset }) => {
      const card = await mount(home(), { todos: { sidebar: 'open' } });
      // The To-dos view once, on a list, and back: the view stands ready, and the handoff to Today
      // changes where it looks.
      await pressFrame(card, '[data-view="todos"]');
      await pressFrame(card, `.todo-rail [data-at="${CSS.escape(`list:${CHORES}`)}"]`);
      await pressFrame(card, '[data-view="month"]');
      $(card, 'ha-card')!.style.direction = direction;
      await vi.advanceTimersByTimeAsync(1_000);
      await settle([card]);
      played.length = 0;
      await pressFrame(card, '.todo-sb-segment[data-mode="today"]');
      played.length = 0;
      await pressFrame(card, '[data-block-key="today"] h3 .todo-route');
      expect($(card, 'ha-card > .todo-view')).not.toBeNull();
      expect($(card, '.todo-rail [aria-current="true"]')?.dataset.at).toBe('today');
      expect(on($(card, '.todo-pane'))).toEqual([]);
      expectArrival(around(card), offset);
    },
  );

  it('fades in once the body Reset brings back, either way', async () => {
    const toolbar = { show: true, reset: true };
    const calendar = await mount(home(), { toolbar });
    await pressFrame(calendar, '[data-view="todos"]');
    played.length = 0;
    await pressFrame(calendar, '.reset-button');
    expect($(calendar, 'ha-card > .todo-view')).toBeNull();
    expectArrival(around(calendar));
    calendar.remove();

    const todos = await mount(home(), { toolbar, view: 'todos' });
    await pressFrame(todos, '[data-view="month"]');
    played.length = 0;
    await pressFrame(todos, '.reset-button');
    const body = $(todos, 'ha-card > .todo-view');
    expect(body).not.toBeNull();
    expectArrival(around(todos));
  });

  it('fades in the form Month takes as ◧ opens and closes the sidebar beside it (backlog item 607)', async () => {
    const card = await mount(home(), { todos: { sidebar: 'closed' } });
    // 800 px: a wide month across the card, too wide for its column beside the sidebar.
    deliverWidth(card, 800);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    const form = () => ($(card, '.month-container.month-narrow') ? 'narrow' : 'wide');
    /** The calendar's animations: its slide, and its fade where its form changed. */
    const calendar = () =>
      on($(card, '.content-container')).map((each) =>
        each.keyframes.some((frame) => 'transform' in frame)
          ? { slide: [shift(each.keyframes[0]), shift(each.keyframes[1])] }
          : { fade: each.keyframes, duration: each.options.duration, easing: each.options.easing },
      );
    const fade = {
      fade: [{ opacity: Constants.UI.ARRIVAL_OPACITY }, { opacity: 1 }],
      duration: 220,
      easing: 'ease-out',
    };
    expect(form()).toBe('wide');

    played.length = 0;
    await pressFrame(card, '.todos-button');
    expect(form()).toBe('narrow');
    expect(calendar()).toEqual([fade, { slide: [-272, 0] }]);

    played.length = 0;
    await pressFrame(card, '.todos-button');
    expect(form()).toBe('wide');
    expect(calendar()).toEqual([fade, { slide: [272, 0] }]);

    // Where its form holds, it slides alone.
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    played.length = 0;
    await pressFrame(card, '.todos-button');
    expect(form()).toBe('wide');
    expect(calendar()).toEqual([{ slide: [-272, 0] }]);
  });

  it('plays nothing where the system asks for less motion', async () => {
    reduce = true;
    const card = await mount(home());
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    // Month changing its form beside the sidebar, both ways.
    deliverWidth(card, 800);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    expect($(card, '.month-container.month-narrow')).not.toBeNull();
    await pressFrame(card, '[aria-controls="todo-sidebar"]');
    expect($(card, '.month-container.month-narrow')).toBeNull();
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await pressFrame(card, '[data-view="todos"]');
    await pressFrame(card, '[aria-controls="todo-rail"]');
    await pressFrame(card, '.todo-rail [data-at="today"]');
    expect($(card, '[data-motion]')).toBeNull();
    expect(played).toEqual([]);
  });
});

describe('the to-do stylesheet under reduced motion (backlog item 459)', () => {
  it('stops every transition and animation that moves or fades something', () => {
    const all = declarations(todoStyles(css).cssText);
    const reduced = (each: { at: readonly string[] }) =>
      each.at.some((at) => at.includes('prefers-reduced-motion: reduce'));
    // Color washes change no place and no opacity, and none moves nothing; everything else moves
    // or fades.
    const moves = (value: string) =>
      value !== 'none' && !/^(background-color|color) \d/.test(value);
    const playing = all.filter(
      (each) =>
        !reduced(each) &&
        ((each.property === 'transition' && moves(each.value)) ||
          (each.property === 'animation' && !/^none( !important)?$/.test(each.value))),
    );
    expect(playing.length).toBeGreaterThan(5);
    const stopped = new Set(
      all
        .filter((each) => reduced(each) && /^(transition|animation)$/.test(each.property))
        .filter((each) => each.value === 'none')
        .flatMap((each) => each.selectors),
    );
    const stopsColor = all.some(
      (each) => reduced(each) && each.selectors.includes('.todo-row .todo-title'),
    );
    expect(stopsColor).toBe(true);
    expect(playing.flatMap((each) => each.selectors).filter((each) => !stopped.has(each))).toEqual(
      [],
    );
    // The press on a ring gives nothing either.
    expect(
      all.some(
        (each) =>
          reduced(each) &&
          each.selectors.includes('input.todo-ring:active') &&
          each.property === 'transform' &&
          each.value === 'none',
      ),
    ).toBe(true);
  });
});

describe('rows on calendar days (backlog item 556)', () => {
  /** Today's day holds two to-dos, so the one drawn first carries the day's date cell. */
  const TWO_TODAY = [...ITEMS, pushed('k1', 'Kettle descale', { due: '2026-11-20' })];
  const inDays = (card: Card, uid: string) =>
    $(card, `.content-container td[data-key="${CSS.escape(key(uid))}"]`);
  /** A to-do's cell on its day in any layout, never in a copy drawn to be measured. */
  const cellOf = (card: Card, uid: string) =>
    [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>(
        `.content-container .todo-cell[data-key="${CSS.escape(key(uid))}"]`,
      ),
    ].find((each) => !each.closest('[inert]')) ?? null;

  /** A List card hiding completed to-dos, today holding two, settled past the quiet start. */
  async function listCard(at: Home, more: Record<string, unknown> = {}): Promise<Card> {
    const card = await mount(at, {
      view: 'list',
      days_to_show: 7,
      todos: { show_completed: false, sidebar: 'closed' },
      ...more,
    });
    at.fake.push(CHORES, TWO_TODAY);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    played.length = 0;
    return card;
  }

  /** Checks a calendar row off and has Home Assistant take it, which takes it off its day. */
  async function checkedOff(card: Card, at: Home, uid: string): Promise<void> {
    inDays(card, uid)!.querySelector('input')!.click();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    last(at.fake.calls).resolve();
    at.fake.push(
      CHORES,
      TWO_TODAY.map((item) => (item.uid === uid ? { ...item, status: 'completed' } : item)),
    );
    await settle([card]);
  }

  it('closes a List row that left through its cells, its day keeping one date', async () => {
    const at = home();
    const card = await listCard(at);
    const first = inDays(card, 'b1')!.closest('tr')!;
    expect(first.querySelector('td.date-column')).not.toBeNull();

    await checkedOff(card, at, 'b1');
    const table = inDays(card, 'k1')!.closest('table')!;
    const ghost = table.querySelector<HTMLTableRowElement>('tr[data-motion]')!;
    expect(ghost).not.toBeNull();
    expect(ghost.inert).toBe(true);
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    // Out of every query: no key, no id.
    expect(ghost.querySelector('[data-key], [id]')).toBeNull();
    // The day's date stands in the copy, spanning it and the row left; the live one waits hidden.
    const [shown, live] = [...table.querySelectorAll<HTMLTableCellElement>('td.date-column')];
    expect(shown.closest('[data-motion]')).toBe(ghost);
    expect(shown.style.display).toBe('');
    expect(shown.rowSpan).toBe(table.rows.length);
    expect(live.style.display).toBe('none');

    // The row's cell fades, then closes with what it holds; the date cell plays nothing.
    const cell = ghost.querySelector<HTMLTableCellElement>('td.todo-cell')!;
    const [fade, close] = on(cell);
    expect(fade.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(fade.options.duration).toBe(LEAVE_MS);
    expect(close.keyframes[1]).toMatchObject({ height: '0px', paddingTop: '0px' });
    expect(close.options).toMatchObject({ duration: GLIDE_MS, delay: GLIDE_DELAY_MS });
    const [held] = on(cell.querySelector('.todo-row'));
    expect(held.keyframes[1]).toMatchObject({ height: '0px', clipPath: 'inset(0px)' });
    expect(on(shown)).toEqual([]);

    // Once it has closed, the copy goes and the date is Lit's again.
    for (const each of played) each.finish();
    await settle([card]);
    expect(table.querySelector('[data-motion]')).toBeNull();
    expect(live.style.display).toBe('');
    expect(live.rowSpan).toBe(1);
  });

  it("spans the day's date over a row that left below it, and gives Lit its span back", async () => {
    const at = home();
    const card = await listCard(at);
    await checkedOff(card, at, 'k1');
    const table = inDays(card, 'b1')!.closest('table')!;
    expect(table.querySelector('tr[data-motion]')).not.toBeNull();
    const [date] = [...table.querySelectorAll<HTMLTableCellElement>('td.date-column')];
    expect(date.closest('[data-motion]')).toBeNull();
    expect(date.rowSpan).toBe(2);

    for (const each of played) each.finish();
    await settle([card]);
    expect(table.querySelector('[data-motion]')).toBeNull();
    expect(date.rowSpan).toBe(1);
  });

  it('takes the gap a row that left kept from the next with it', async () => {
    const at = home();
    const card = await listCard(at, { event_gap: '6px' });
    const table = inDays(card, 'b1')!.closest('table')!;
    expect(table.querySelectorAll('tr.event-gap-row')).toHaveLength(1);

    await checkedOff(card, at, 'b1');
    // The row and its gap leave together; the day keeps no gap for a row it no longer has.
    const ghosts = [...table.querySelectorAll<HTMLTableRowElement>('tr[data-motion]')];
    expect(ghosts).toHaveLength(2);
    expect(ghosts[0].querySelector('td.todo-cell')).not.toBeNull();
    expect(ghosts[1].classList.contains('event-gap-row')).toBe(true);
    expect(table.querySelectorAll('tr.event-gap-row:not([data-motion])')).toHaveLength(0);
    expect(on(ghosts[1].querySelector('td'))[1].keyframes[1]).toMatchObject({ height: '0px' });

    for (const each of played) each.finish();
    await settle([card]);
    expect(table.querySelector('[data-motion]')).toBeNull();
  });

  it("draws a list's first to-dos at once, however late they come", async () => {
    const GROCERIES = 'todo.groceries';
    const PANTRY = 'todo.pantry';
    const list = (name: string) => ({
      state: '1',
      attributes: { supported_features: 127, friendly_name: name },
    });
    const at = home({ ...LISTS, [GROCERIES]: list('Groceries'), [PANTRY]: list('Pantry') });
    const card = await listCard(at, { todo_lists: [CHORES, GROCERIES, PANTRY] });
    const cell = (entity: string, uid: string) =>
      $(card, `.content-container td[data-key="${CSS.escape(`uid\n${entity}\n${uid}`)}"]`);

    // One list's to-dos come while another's are still loading, then the last list's.
    at.fake.push(GROCERIES, [pushed('g1', 'Buy milk', { due: '2026-11-20' })]);
    await settle([card]);
    expect(cell(GROCERIES, 'g1')).not.toBeNull();
    at.fake.push(PANTRY, [pushed('p1', 'Sort the pantry', { due: '2026-11-21' })]);
    await settle([card]);
    expect(cell(PANTRY, 'p1')).not.toBeNull();
    expect(played.filter((each) => each.target.closest('.content-container'))).toEqual([]);
  });

  it("plays nothing as a narrow month's Day List lists another day", async () => {
    const at = home();
    const card = await mount(at, { todos: { show_completed: false, sidebar: 'closed' } });
    deliverWidth(card, 375);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect(inDays(card, 'b1')?.closest('.month-day-list')).toBeTruthy();
    played.length = 0;

    const days = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-narrow .month-day')];
    days.find((each) => each.getAttribute('aria-label')?.includes('November 24'))!.click();
    await settle([card]);
    expect(inDays(card, 'v1')?.closest('.month-day-list')).toBeTruthy();
    expect(inDays(card, 'b1')).toBeNull();
    expect($(card, '.content-container [data-motion]')).toBeNull();
    expect(played.filter((each) => each.target.closest('.content-container'))).toEqual([]);
  });

  it('moves nothing for a row of the same title in place of one that left, in a table', () => {
    // As when another list takes a to-do over: its key changes, its day and title do not.
    const row = (key: string, title: string) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td class="date-column">20</td><td class="todo-cell" data-key="${key}"><div class="todo-row"><span class="todo-title">${title}</span></div></td>`;
      return tr;
    };
    const root = document.createElement('div');
    root.innerHTML = '<table><tbody></tbody></table>';
    const body = root.querySelector('tbody')!;
    body.append(row('x1', 'Bins out'), row('x2', 'Kettle descale'));
    body.children[1].querySelector('.date-column')!.remove();
    body.querySelector<HTMLTableCellElement>('.date-column')!.rowSpan = 2;
    document.body.append(root);
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      const tr = this.closest('tr');
      return tr
        ? new DOMRect(0, [...tr.parentElement!.children].indexOf(tr) * 44, 300, 44)
        : new DOMRect(0, 0, 300, 88);
    });
    const motion = createRowMotion(() => false, '.todo-cell');
    motion.before(root);
    motion.after(root);
    vi.advanceTimersByTime(MOUNT_QUIET_MS);

    motion.before(root);
    const moved = row('y1', 'Bins out');
    moved.querySelector<HTMLTableCellElement>('.date-column')!.rowSpan = 2;
    body.replaceChild(moved, body.children[0]);
    motion.after(root);
    expect(root.querySelector('[data-motion]')).toBeNull();
    expect(played).toEqual([]);

    // Of another title, one closes and the other opens, by their cells: rows cannot cross-fade.
    motion.before(root);
    const other = row('z1', 'Buy milk');
    other.querySelector<HTMLTableCellElement>('.date-column')!.rowSpan = 2;
    body.replaceChild(other, body.children[0]);
    motion.after(root);
    const ghost = root.querySelector<HTMLTableRowElement>('tr[data-motion]')!;
    expect(ghost).not.toBeNull();
    expect(on(ghost)).toEqual([]);
    expect(on(ghost.querySelector('.todo-cell'))[0].keyframes).toEqual([
      { opacity: 1 },
      { opacity: 0 },
    ]);
    expect(on(other.querySelector('.todo-cell'))[0].keyframes[0]).toMatchObject({ height: '0px' });
    motion.dispose();
    root.remove();
  });

  /** The element focus is on in the card, through its shadow roots. */
  const focusOf = (card: Card) => {
    let active = card.shadowRoot!.activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement)
      active = active.shadowRoot.activeElement as HTMLElement;
    return active;
  };

  it.each([
    ['List', { view: 'list', days_to_show: 7 }, 1200],
    ['Columns', { view: 'column', days_to_show: 3 }, 1200],
    // Never to the day's cell, which the card gives focus a row of its list took (backlog item 565).
    ['a narrow month’s Day List', { view: 'month' }, 375],
  ])(
    'hands focus to the next to-do in %s before a focused one that left plays its way out',
    async (_name, layout, width) => {
      const at = home();
      const card = await mount(at, {
        ...layout,
        todos: { show_completed: false, sidebar: 'closed' },
      });
      deliverWidth(card, width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      at.fake.push(CHORES, TWO_TODAY);
      await settle([card]);
      await vi.advanceTimersByTimeAsync(1_000);
      await settle([card]);
      played.length = 0;

      // Done on another device while its details hold focus.
      cellOf(card, 'b1')!.querySelector<HTMLElement>('.todo-body')!.focus();
      at.fake.push(
        CHORES,
        TWO_TODAY.map((item) => (item.uid === 'b1' ? { ...item, status: 'completed' } : item)),
      );
      await settle([card]);
      // The row plays its way out, and focus is on the next to-do's details, never on the copy.
      expect($(card, '.content-container [data-motion]')).not.toBeNull();
      const now = focusOf(card);
      expect(now).toBe(cellOf(card, 'k1')!.querySelector('.todo-body'));
      expect(now!.closest('[data-motion]')).toBeNull();
    },
  );

  it.each([
    ['first', 'b1', 'k1'],
    ['second', 'k1', 'b1'],
  ])(
    "draws a List day's rows at once where focus goes to its date from its %s to-do, which a copy would hide",
    async (_which, focused, first) => {
      // Today's two to-dos and an event, nothing overdue: once both have gone, the next stop on
      // the day is its add button, in the date cell Lit draws in the event's row.
      const today = [
        pushed('b1', 'Bins out', { due: '2026-11-20' }),
        pushed('k1', 'Kettle descale', { due: '2026-11-20' }),
      ];
      const event = {
        summary: 'Dentist',
        start: { dateTime: '2026-11-20T14:00:00Z' },
        end: { dateTime: '2026-11-20T15:00:00Z' },
      };
      const at = home(LISTS, [event]);
      const card = await mount(at, {
        view: 'list',
        days_to_show: 7,
        day_tap_action: { action: 'add-event' },
        todos: { show_completed: false, sidebar: 'closed' },
      });
      at.fake.push(CHORES, today);
      await settle([card]);
      await vi.advanceTimersByTimeAsync(1_000);
      await settle([card]);
      cellOf(card, focused)!.querySelector<HTMLElement>('.todo-body')!.focus();

      // Done on another device, one after the other: the first one's copy still stands, the day's
      // date in it where it was the day's first row.
      at.fake.push(
        CHORES,
        today.filter((item) => item.uid !== first),
      );
      await settle([card]);
      expect($(card, '.content-container [data-motion]')).not.toBeNull();
      at.fake.push(CHORES, []);
      await settle([card]);

      const now = focusOf(card)!;
      expect(now.classList.contains('day-opens-apart')).toBe(true);
      expect(now.isConnected).toBe(true);
      expect(now.closest<HTMLElement>('td.date-column')!.style.display).toBe('');
      expect($(card, '.content-container [data-motion]')).toBeNull();
    },
  );

  it('plays nothing in the copy a narrow month measures its Day List by', async () => {
    const at = home();
    const card = await mount(at, { todos: { show_completed: false, sidebar: 'closed' } });
    deliverWidth(card, 375);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    at.fake.push(CHORES, TWO_TODAY);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    const staged = $(card, '.month-day-list-probe');
    expect(staged?.querySelector('td.todo-cell')).not.toBeNull();
    played.length = 0;

    await checkedOff(card, at, 'b1');
    expect($(card, '.month-day-list [data-motion]')).not.toBeNull();
    expect(staged!.querySelector('[data-motion]')).toBeNull();
    expect(played.filter((each) => staged!.contains(each.target))).toEqual([]);
  });

  it('opens the room of a row that arrived on a day, through its cells', async () => {
    const at = home();
    const card = await listCard(at);
    at.fake.push(CHORES, [...TWO_TODAY, pushed('a1', 'Air the beds', { due: '2026-11-24' })]);
    await settle([card]);
    const cell = inDays(card, 'a1')!;
    const [open, fade] = on(cell);
    expect(open.keyframes[0]).toMatchObject({ height: '0px', paddingTop: '0px' });
    expect(open.options).toMatchObject({ duration: GLIDE_MS, fill: 'backwards' });
    expect(fade.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(on(cell.querySelector('.todo-row'))[0].keyframes[0]).toMatchObject({ height: '0px' });
  });

  it('ignores a pointer on a row that moves, never the keyboard', async () => {
    const at = home();
    const card = await listCard(at);
    await checkedOff(card, at, 'b1');
    const calls = at.fake.calls.length;
    const ring = inDays(card, 'k1')!.querySelector('input')!;
    ring.dispatchEvent(pointer());
    await settle([card]);
    expect(ring.checked).toBe(false);
    expect(at.fake.calls).toHaveLength(calls);
    ring.dispatchEvent(keyboard());
    await settle([card]);
    expect(ring.checked).toBe(true);

    // Its details too: a pointer's press opens nothing, the keyboard's opens them.
    const shown = dialogs(card);
    const body = inDays(card, 'k1')!.querySelector('.todo-body')!;
    body.dispatchEvent(pointer());
    await settle([card]);
    expect(shown).toEqual([]);
    body.dispatchEvent(keyboard());
    await settle([card]);
    expect(shown).toHaveLength(1);
  });

  it('plays nothing on its days for a page turned, and nothing under reduced motion', async () => {
    const at = home();
    const card = await listCard(at);
    await press(card, '.date-navigation-segment[aria-label="Next"]');
    await press(card, '.date-navigation-segment[aria-label="Today"]');
    expect($(card, '.content-container [data-motion]')).toBeNull();
    expect(played.every((each) => each.target === $(card, '.content-container'))).toBe(true);

    reduce = true;
    played.length = 0;
    await checkedOff(card, at, 'b1');
    expect(inDays(card, 'b1')).toBeNull();
    expect($(card, '.content-container [data-motion]')).toBeNull();
    expect(played).toEqual([]);
  });
});
