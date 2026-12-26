/**
 * Pick From Preview's to-do parts against the card that draws them (`pick.ts` ›
 * `TODO_PICK_PARTS`, spec §18.9), with the real `todos.js` behind the card's own loader.
 *
 * `editor-pick-map.test.ts` holds the card's own parts on cards without lists, which draw none of
 * these. This file renders a mixed card with its sidebar in each mode, the same card on the To-dos
 * view, and a card with lists alone, and holds the to-do parts as that file holds the card's: every
 * selector matches somewhere, every element the to-do surfaces draw reaches a part of its own rather
 * than a catch-all, and what each part takes in from inside it is pinned by value. A part that
 * belongs to one list names that list, and every target names a page, heading and setting the
 * registry has. The same renders hold the class-names page's To-do Classes, which a card without lists,
 * all `day-container-classes.test.ts` draws, never reaches. Friday, November 20, 2026, 10:00 UTC.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { goOverview, mountEditor } from './helpers/editor-host';
import { layOutGrid } from './helpers/grid-geometry';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { PAGES } from '../src/rendering/editor/pages';
import {
  PICK_CATCH_ALLS,
  PICK_ORDER,
  TODO_PICK_PARTS,
  fullSizeTarget,
} from '../src/rendering/editor/pick';
import { SIDEBAR_BUTTON } from '../src/rendering/editor/todos';
import { type PickedPart, partOn, todoListOf } from '../src/rendering/editor/views/pick';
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
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** What a part says, read as a viewer and a screen reader read it: its name and its text. */
const words = (element: Element): string =>
  `${element.getAttribute('aria-label') ?? ''} ${element.textContent ?? ''}`
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The list a part belongs to as a viewer reads it, the oracle the picks are held to: the one list
 * whose name or one of whose to-dos the part shows. Read off the drawn words, never off the
 * attributes the editor reads, so a pick that opens the other list cannot agree with it.
 *
 * @param element - The part
 * @returns The list, or undefined where the part names neither or both
 */
function listShown(element: Element): string | undefined {
  const said = words(element);
  const names: Record<string, ReadonlyArray<string>> = {
    [CHORES]: [
      'Chores',
      ...[...CHORE_ITEMS, ...SATURDAY_ERRANDS, ...GRID_ERRANDS].map((item) => item.summary),
    ],
    [SHOPPING]: ['Shopping', ...SHOPPING_ITEMS.map((item) => item.summary)],
  };
  const lists = Object.keys(names).filter((list) =>
    names[list].some((name) => said.includes(name)),
  );
  return lists.length === 1 ? lists[0] : undefined;
}

/** The editor's own handling of a pick, handed a part as the picker finds it. */
type Picks = { _pickPart(part: PickedPart): void };

/** Chores keeps dates, times and notes; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '4', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '2', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

const CHORE_ITEMS = [
  pushed('w1', 'Water the plants', { due: '2026-11-19' }),
  pushed('b1', 'Bins out', { due: '2026-11-20' }),
  pushed('v1', 'Vacuum', { due: '2026-11-24' }),
  pushed('d1', 'Dust the shelves', { description: 'Top shelf first' }),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];
const SHOPPING_ITEMS = [pushed('m1', 'Milk'), pushed('e1', 'Eggs')];
/** Nine more of Chores' to-dos on Saturday, for a day's "+N more" in each layout. */
const SATURDAY_ERRANDS = Array.from({ length: 9 }, (_, at) =>
  pushed(`r${at}`, `Errand ${at + 1}`, { due: '2026-11-21' }),
);
/** Grid's timed ones: two close enough on Friday to share one marker, and one on Saturday. */
const GRID_ERRANDS = [
  pushed('k1', 'Feed the cat', { due: '2026-11-20T10:30:00Z' }),
  pushed('k2', 'Water the ferns', { due: '2026-11-20T10:40:00Z' }),
  pushed('k3', 'Pick up the parcel', { due: '2026-11-21T14:00:00Z' }),
];

/** Home Assistant with two lists and one calendar. */
function home() {
  const fake = fakeTodoHass({ lists: LISTS });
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
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

/** Answers the card's resize observers with the widths a test reports. */
let recorder: Recorder;
const frames = {
  request: window.requestAnimationFrame,
  cancel: window.cancelAnimationFrame,
};

/** Takes away Grid's laid-out sizes, where a render put them in place. */
let unlayOut: () => void = () => {};

/** The to-do surfaces this build turns on, which every test here starts from and goes back to. */

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  // A frame on the fake clock: happy-dom's runs on the real one, whenever Node gets to it.
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  recorder.install();
});

afterEach(() => {
  unlayOut();
  unlayOut = () => {};
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
});

/** Mounts a card at a width, measured, `todos.js` in, both lists delivered. */
async function mount(
  config: Record<string, unknown>,
  at: Home,
  width = 1200,
  extra: unknown[] = [],
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = at.hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, [...CHORE_ITEMS, ...extra]);
  at.fake.push(SHOPPING, SHOPPING_ITEMS);
  await settle([card]);
  // The sidebar's probes and scroller, measured as a browser would lay them out.
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of card.shadowRoot!.querySelectorAll(selector)) {
      deliverWidth(element as HTMLElement, inline, block);
    }
  };
  tell('.todo-sb', 320, 500);
  tell('.todo-sb-scroll', 304, 400);
  tell('[data-measure="head"]', 304, 45);
  tell('[data-measure="row"]', 304, 44);
  tell('[data-measure="row2"]', 304, 60);
  tell('[data-measure="status"]', 304, 44);
  tell('[data-measure="more"]', 304, 28);
  tell('[data-measure="room"]', 200, 20);
  tell('.todo-sb-due', 50, 18);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
  return card;
}

/** Presses something in the card and lets it draw. */
async function press(card: Card, selector: string): Promise<void> {
  const target = card.shadowRoot!.querySelector<HTMLElement>(selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** The element and its ancestors up to the card's shadow root, innermost first. */
function pathOf(element: Element): Element[] {
  const path: Element[] = [];
  for (let node: Node | null = element; node instanceof Element; node = node.parentNode) {
    path.push(node);
  }
  return path;
}

/** Every element the card draws that holds no other, an `svg` counted whole. */
function leaves(root: ShadowRoot): Element[] {
  return [...root.querySelectorAll('*')].filter(
    (each) =>
      each.localName !== 'style' &&
      (each.localName === 'svg' || (each.closest('svg') === null && each.children.length === 0)),
  );
}

/** The to-do surfaces: what `todos.js` draws, the toolbar's two ways in, and a list's filter. */
const TODO_SURFACES =
  '.todo-sidebar, .todo-view, .view-switcher[data-minimal], .todo-status, .todos-button, .todos-entry, ' +
  '.legend-chip.todo-list, .legend-menu-row.todo-list, ' +
  '.todo-cell, .todo-line, .todo-month-mark, .todo-dl-after .todo-entry, .todo-entry-date, ' +
  '.month-more.todo-cal, .todo-grid-pill, .todo-grid-mark, .todo-grid-day';

/** The entry of `PICK_ORDER` a part was decided by, and the one selector of it the part matches. */
function entryOf(element: Element): { group: string; selector: string } | undefined {
  const group = PICK_ORDER.find(([selectors]) => element.matches(selectors))?.[0];
  if (group === undefined) return undefined;
  return { group, selector: group.split(', ').find((each) => element.matches(each))! };
}

/**
 * The renders: a mixed card's sidebar in each mode, its To-dos view, and a card of lists alone. One
 * at a time, each taken off the page before the next is drawn: they share their lists, so every card
 * left there would draw again with each one after it.
 */
async function* renders(at: Home): AsyncGenerator<{ name: string; card: Card }> {
  const mixed = { todo_lists: [CHORES, SHOPPING], view: 'month', toolbar: { show: true } };
  const lists = await mount({ ...mixed, todos: { sidebar: 'open' } }, at);
  yield { name: 'sidebar, Lists', card: lists };
  lists.remove();
  const alone = await mount(
    { ...mixed, todos: { sidebar: 'open', sidebar_list_switcher: true } },
    at,
  );
  await press(alone, `[data-choice="list:${CHORES}"]`);
  yield { name: 'sidebar, one list', card: alone };
  alone.remove();
  const today = await mount({ ...mixed, todos: { sidebar: 'open', sidebar_mode: 'today' } }, at);
  yield { name: 'sidebar, Today', card: today };
  today.remove();
  const view = await mount(mixed, at);
  await press(view, '[data-view="todos"]');
  yield { name: 'To-do view, All', card: view };
  view.remove();
  // Chores' pane, whose done to-do folds under its open ones.
  const pane = await mount(mixed, at);
  await press(pane, '[data-view="todos"]');
  await press(pane, `[data-group="board:${CHORES}"] .todo-route`);
  yield { name: 'To-do view, a list', card: pane };
  pane.remove();
  const completed = await mount(mixed, at);
  await press(completed, '[data-view="todos"]');
  await press(completed, '.todo-tile[data-at="completed"]');
  yield { name: 'To-do view, Completed', card: completed };
  completed.remove();
  // Without a switcher, the minimal one takes its slot; without a toolbar, the title row's end.
  const minimal = await mount({ ...mixed, toolbar: { show: true, view_switcher: false } }, at);
  yield { name: 'the minimal switcher', card: minimal };
  minimal.remove();
  const titleRow = await mount({ ...mixed, toolbar: { show: false } }, at);
  await press(titleRow, '[data-view="todos"]');
  yield { name: 'the title row', card: titleRow };
  titleRow.remove();
  // Calendar Filter as chips, a chip for each list's own profile beside the calendar's; its menu
  // is drawn above.
  const chips = await mount({ ...mixed, toolbar: { show: true, legend: 'chips' } }, at);
  yield { name: 'the filter’s chips', card: chips };
  chips.remove();
  // Calendar Filter's menu with Anna's split open: her calendar's row and a row for each list
  // under her, which v7.1's link_calendar puts there.
  const split = await mount(
    {
      ...mixed,
      entities: [ANNA, 'calendar.ben'],
      todo_lists: [
        { entity: CHORES, link_calendar: ANNA },
        { entity: SHOPPING, link_calendar: ANNA },
      ],
      toolbar: { show: true, legend: 'menu' },
    },
    at,
  );
  await press(split, '.legend-menu-disclose');
  yield { name: 'the filter’s menu, a split open', card: split };
  split.remove();
  const listsAlone = await mount({ entities: [], todo_lists: [CHORES, SHOPPING] }, at);
  yield { name: 'lists alone', card: listsAlone };
  listsAlone.remove();
  // The calendar's days: List's rows, its overdue entry and "+N more"; a wide month's lines, its
  // entry on a free track, a "+N more" of to-dos and the date-row mark; a narrow month's Day List
  // and its entry. On lists of their own, so the errands reach no render above. List's events are
  // tinted, so its day line takes the stem form the class-names page names (.day-stems), beside
  // .events-tinted.
  const busy = home();
  const closed = { ...mixed, todos: { sidebar: 'closed' } };
  const list = await mount(
    { ...closed, view: 'list', days_to_show: 3, event_background_opacity: 20 },
    busy,
    1200,
    SATURDAY_ERRANDS,
  );
  yield { name: 'List’s days', card: list };
  list.remove();
  const month = await mount(closed, busy, 1200, SATURDAY_ERRANDS);
  yield { name: 'a wide month’s days', card: month };
  month.remove();
  const narrow = await mount(closed, busy, 375, SATURDAY_ERRANDS);
  yield { name: 'a narrow month’s days', card: narrow };
  narrow.remove();
  // Grid's band pills and overdue entry, its markers, one standing for two, and, with one band
  // row its "+N more" takes, the overdue entry after today's date, laid out as a browser would;
  // last, and on lists of its own, so nothing above is laid out so.
  unlayOut = layOutGrid();
  const grid = await mount({ ...closed, view: 'grid', days_to_show: 3 }, home(), 1200, [
    ...SATURDAY_ERRANDS,
    ...GRID_ERRANDS,
  ]);
  yield { name: 'Grid’s days', card: grid };
  grid.remove();
  // A list nobody can check off, whose circles are locks.
  const readOnly = home();
  const chores = readOnly.hass.states[CHORES];
  readOnly.hass.states[CHORES] = {
    ...chores,
    attributes: { ...chores.attributes, supported_features: 0 },
  };
  const locks = await mount({ ...closed, view: 'list', days_to_show: 3 }, readOnly);
  yield { name: 'List’s days, a list read only', card: locks };
  locks.remove();
  const oneRow = await mount(
    { ...closed, view: 'grid', days_to_show: 3, time_grid: { allday_band_max_rows: 1 } },
    home(),
    1200,
    [...SATURDAY_ERRANDS, ...GRID_ERRANDS],
  );
  yield { name: 'Grid’s days, one band row', card: oneRow };
  oneRow.remove();
}

/**
 * Every class the class-names page's To-do Classes section names, dotted in a table cell or prose, each
 * class of a compound selector apart.
 *
 * @returns The class names, sorted
 */
function documentedTodoClasses(): string[] {
  const page = readFileSync(join(process.cwd(), 'docs/features/class-names.md'), 'utf8');
  const section = /^## \S+ To-do Classes\n([\s\S]*?)(?=^#{2,3} )/m.exec(page)?.[1] ?? '';
  const found = new Set<string>();
  for (const span of section.matchAll(/`(\.[a-z0-9.-]+)`/g)) {
    for (const each of span[1].split('.').filter(Boolean)) found.add(each);
  }
  return [...found].sort();
}

/**
 * Sixteen cards drawn, several pressed into place: seconds on a loaded machine, so the two tests
 * that draw them all get longer than the default.
 */
const RENDERS_TIMEOUT = 30_000;

describe('Pick From Preview’s to-do parts', () => {
  it(
    'match every selector, leave no drawn to-do part to a catch-all, and draw every class the class-names page names',
    { timeout: RENDERS_TIMEOUT },
    async () => {
      const at = home();
      const classes = new Set<string>();
      const matched = new Set<string>();
      const unmapped: string[] = [];
      const absorbed = new Set<string>();
      let elements = 0;
      for await (const { name, card } of renders(at)) {
        const root = card.shadowRoot!;
        for (const element of root.querySelectorAll('*')) {
          for (const each of element.classList) classes.add(each);
        }
        for (const [selectors] of TODO_PICK_PARTS) {
          for (const selector of selectors.split(', ')) {
            if (root.querySelector(selector)) matched.add(selector);
          }
        }
        for (const element of leaves(root)) {
          // The live resize control is omitted from the editor preview.
          if (element.closest('.todo-resize') !== null) continue;
          if (element.closest(TODO_SURFACES) === null) continue;
          elements++;
          const part = partOn(pathOf(element), card);
          const entry = part && entryOf(part.element);
          const label = [element.localName, ...element.classList].join('.');
          if (entry === undefined || PICK_CATCH_ALLS.has(entry.group)) {
            unmapped.push(`${name}: ${label}`);
          } else if (part!.element !== element) {
            absorbed.add(`${entry.selector} ⊃ ${label}`);
          }
        }
      }
      // The denominator: fourteen renders drew to-do surfaces worth checking.
      expect(elements).toBeGreaterThan(100);
      expect(
        TODO_PICK_PARTS.flatMap(([selectors]) => selectors.split(', ')).filter(
          (each) => !matched.has(each),
        ),
      ).toEqual([]);
      expect([...new Set(unmapped)]).toEqual([]);
      // A card-mod hook the docs name for to-dos is one these renders draw; the denominator first.
      const documented = documentedTodoClasses();
      expect(documented.length).toBeGreaterThan(15);
      expect(documented.filter((each) => !classes.has(each))).toEqual([]);
      // What each to-do part takes in from inside it, pinned whole, as the card's own are.
      expect([...absorbed].sort()).toEqual([
        // A Grid marker's unseen probe, which its box is read off and no pointer meets: the grid.
        '.grid-container ⊃ span.todo-grid-probe-box',
        '.grid-container ⊃ span.todo-grid-probe-gap',
        // A list's chip is its profile's (backlog item 821), its face's letter included.
        '.legend-chip[data-calendar^="profile:"] ⊃ span.legend-chip-label',
        '.legend-chip[data-calendar^="profile:"] ⊃ svg.ccp-avatar-letters',
        // A list's row in a profile's split in the filter's menu: that list.
        '.legend-menu-row.todo-list ⊃ input.legend-menu-check',
        '.legend-menu-row.todo-list ⊃ span.legend-menu-label.legend-menu-member',
        '.legend-menu-row.todo-list ⊃ span.legend-menu-label.legend-menu-name',
        // What leads a row (A40): a list's icon inside a split, a sole list's profile's avatar.
        '.legend-menu-row.todo-list ⊃ svg',
        '.legend-menu-row.todo-list ⊃ svg.ccp-avatar-letters',
        // A tile's add row, its draft's sent copies included, is its list's (backlog item 848).
        '.todo-board-card ⊃ div.todo-pending',
        '.todo-board-card ⊃ span.todo-badge',
        '.todo-board-card ⊃ span.todo-count',
        '.todo-board-card ⊃ span.todo-count-sep',
        '.todo-board-card ⊃ span.todo-dot',
        '.todo-board-card ⊃ span.todo-list-name.todo-list-heading',
        '.todo-board-card ⊃ span.todo-ring.dotted',
        '.todo-board-card ⊃ span.todo-visually-hidden',
        '.todo-board-card ⊃ svg.todo-icon.todo-chevron.todo-list-heading',
        '.todo-board-card ⊃ textarea.todo-add-field',
        // A day's to-do cell: the hidden "Edit item" its details buttons are described by, once a
        // day, which no pointer meets.
        '.todo-cell[data-key] ⊃ span',
        // The overdue entry, on a List day's date and beside a Day List's header, its line on a
        // wide month's free track, and its part of the date-row mark: the To-dos page, as "+N more"
        // of to-dos is.
        '.todo-entry ⊃ span.todo-entry-count',
        '.todo-entry ⊃ span.todo-entry-words',
        '.todo-entry ⊃ svg.todo-entry-glyph',
        '.todo-entry-line ⊃ svg.todo-entry-glyph',
        // Grid's overdue entry in the band or after its date, and a marker standing for several:
        // the To-dos page; a pill or a marker of one to-do: its list.
        '.todo-grid-entry ⊃ span.todo-grid-title',
        '.todo-grid-entry ⊃ svg.todo-entry-glyph',
        '.todo-grid-group ⊃ span.todo-grid-extra',
        '.todo-grid-group ⊃ span.todo-grid-title',
        '.todo-grid-group ⊃ span.todo-line-ring.group',
        '.todo-grid-mark ⊃ span',
        '.todo-grid-mark ⊃ svg.todo-entry-glyph',
        '.todo-grid-marker[data-key] ⊃ span.todo-grid-title',
        '.todo-grid-marker[data-key] ⊃ span.todo-line-ring',
        '.todo-grid-pill[data-key] ⊃ span.todo-grid-title',
        '.todo-grid-pill[data-key] ⊃ span.todo-line-ring',
        '.todo-group[data-group^="completed:"] ⊃ button.todo-clear',
        '.todo-group[data-group^="completed:"] ⊃ span.todo-dot',
        '.todo-group[data-group^="fold:"] ⊃ button.todo-clear',
        '.todo-group[data-group^="fold:"] ⊃ span',
        '.todo-group[data-group^="fold:"] ⊃ span.todo-count',
        '.todo-group[data-group^="fold:"] ⊃ svg.todo-icon.todo-chevron',
        // A to-do's line on a wide month: its list.
        '.todo-line[data-key] ⊃ span.todo-line-ring',
        '.todo-month-mark ⊃ span.todo-mark-overdue-n',
        '.todo-month-mark ⊃ span.todo-mark-room-day',
        '.todo-month-mark ⊃ svg.todo-entry-glyph',
        // A list's counts at its title row's end, and what its heading says of them (DESIGN A30).
        '.todo-pane-title ⊃ span.todo-badge',
        '.todo-pane-title ⊃ span.todo-count',
        '.todo-pane-title ⊃ span.todo-count-sep',
        '.todo-pane-title ⊃ span.todo-dot',
        '.todo-pane-title ⊃ span.todo-pane-name',
        '.todo-pane-title ⊃ span.todo-pane-name.todo-list-heading',
        '.todo-pane-title ⊃ span.todo-visually-hidden',
        '.todo-rail ⊃ h3.todo-rail-heading',
        '.todo-rail-row[data-at^="list:"] ⊃ span.todo-badge',
        '.todo-rail-row[data-at^="list:"] ⊃ span.todo-count',
        '.todo-rail-row[data-at^="list:"] ⊃ span.todo-count-sep',
        '.todo-rail-row[data-at^="list:"] ⊃ span.todo-dot',
        '.todo-rail-row[data-at^="list:"] ⊃ span.todo-list-name.todo-list-heading',
        '.todo-row[data-key] ⊃ bdi',
        '.todo-row[data-key] ⊃ bdi.todo-overdue-word',
        // The list a row of several lists names after its title (backlog item 821): the row.
        '.todo-row[data-key] ⊃ bdi.todo-source-name.todo-source-keep',
        '.todo-row[data-key] ⊃ input.todo-ring',
        '.todo-row[data-key] ⊃ span',
        // The dot between its due and its source, on the line under its title: the row.
        '.todo-row[data-key] ⊃ span.todo-meta-dot',
        // On All's list cards, its notes' first lines, and the notes whole for a screen reader
        // (backlog item 755).
        '.todo-row[data-key] ⊃ span.todo-note-line',
        // Its notes (backlog item 720), the row's part as its title is.
        '.todo-row[data-key] ⊃ span.todo-notes',
        '.todo-row[data-key] ⊃ span.todo-ring.thin.locked',
        '.todo-row[data-key] ⊃ span.todo-title',
        '.todo-row[data-key] ⊃ span.todo-visually-hidden',
        // A row's (i), which a pointer meets only on the row it opens (backlog item 502).
        '.todo-row[data-key] ⊃ svg.todo-icon',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ button.todo-route',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ span.todo-count',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ span.todo-list-name.todo-sb-section-coming',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ span.todo-list-name.todo-sb-section-overdue',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ span.todo-list-name.todo-sb-section-today.todo-list-heading',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ svg.todo-icon.todo-chevron',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ svg.todo-icon.todo-chevron.todo-list-heading',
        '.todo-sb-block:not([data-block-key^="list:"]) .todo-sb-head ⊃ svg.todo-icon.todo-chevron.todo-sb-section-overdue',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ span.todo-badge',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ span.todo-count',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ span.todo-count-sep',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ span.todo-dot',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ span.todo-list-name.todo-list-heading',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ svg.todo-icon',
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head ⊃ svg.todo-icon.todo-chevron.todo-list-heading',
        '.todo-sb-mode ⊃ button.todo-sb-segment',
        '.todo-sb-mode ⊃ span.todo-count',
        // The List Switcher: its own setting.
        '.todo-sb-switcher ⊃ span.todo-sb-choice-count',
        '.todo-sb-switcher ⊃ span.todo-sb-choice-name',
        '.todo-sb-switcher ⊃ span.todo-sb-choice-overdue',
        '.todo-sb-switcher ⊃ svg.ccp-avatar-letters',
        '.todo-sb-switcher ⊃ svg.todo-icon',
        // The sidebar's status line, and the probes it measures its rows by, which no pointer meets.
        '.todo-sidebar ⊃ button.todo-sb-more',
        '.todo-sidebar ⊃ div.todo-sb-status',
        // What a list shown alone keeps unseen, its heading and the probe it is measured by; and its +
        // beside the tabs and its way into its own page, below.
        '.todo-sidebar ⊃ h3.todo-visually-hidden',
        '.todo-sidebar ⊃ section.todo-sb-block',
        '.todo-sidebar ⊃ span',
        '.todo-sidebar ⊃ span.todo-check',
        '.todo-sidebar ⊃ span.todo-meta',
        '.todo-sidebar ⊃ span.todo-meta.todo-sb-due',
        '.todo-sidebar ⊃ span.todo-meta.todo-sb-due-long',
        '.todo-sidebar ⊃ span.todo-sb-open-words',
        // The probe a tile's title is measured by; the preview always draws All, so no tile is there.
        '.todo-sidebar ⊃ span.todo-sb-tile-name',
        '.todo-sidebar ⊃ span.todo-title',
        '.todo-sidebar ⊃ svg.todo-icon',
        '.todo-sidebar ⊃ svg.todo-icon.todo-chevron',
        '.todo-sort ⊃ span',
        '.todo-sort ⊃ svg.todo-icon',
        '.todo-sort-menu ⊃ span.layout-menu-label',
        '.todo-sort-menu ⊃ span.layout-menu-page',
        '.todo-sort-menu ⊃ span.layout-menu-surface',
        '.todo-sort-menu ⊃ svg.todo-icon.view-switcher-check',
        '.todo-tiles ⊃ span.todo-tile-count',
        '.todo-tiles ⊃ span.todo-tile-dot',
        '.todo-tiles ⊃ span.todo-tile-name',
        '.todo-tiles ⊃ svg.todo-icon',
        // A list's add row and a pending add, which name no list `todos.js` marks: the view. With
        // them the All board's probes (backlog item 545): a tile's header, rows of one to three
        // lines, "+N more" and a state line, which no pointer meets.
        '.todo-view ⊃ div.todo-pending',
        '.todo-view ⊃ input.todo-ring',
        '.todo-view ⊃ p.todo-empty',
        '.todo-view ⊃ span',
        '.todo-view ⊃ span.todo-line-status',
        '.todo-view ⊃ span.todo-list-name',
        '.todo-view ⊃ span.todo-meta',
        '.todo-view ⊃ span.todo-note-line',
        '.todo-view ⊃ span.todo-ring.dotted',
        '.todo-view ⊃ span.todo-title',
        '.todo-view ⊃ span.todo-visually-hidden',
        '.todo-view ⊃ svg.todo-icon.todo-chevron',
        // Its title wraps, so it is a text area (backlog item 543).
        '.todo-view ⊃ textarea.todo-add-field',
        '.todos-button ⊃ svg.toolbar-button-icon',
        '.todos-entry ⊃ span.toolbar-button-label',
        '.todos-entry ⊃ span.view-switcher-probe',
        '.todos-entry ⊃ span.view-switcher-probe.view-switcher-page',
        // A narrow card's switcher draws its icon.
        '.todos-entry ⊃ svg.view-switcher-icon',
        '.view-switcher[data-minimal] > button ⊃ span.toolbar-button-label',
        '.view-switcher[data-minimal] > button ⊃ span.view-switcher-probe',
        '.view-switcher[data-minimal] > button ⊃ span.view-switcher-probe.view-switcher-page',
        '.view-switcher[data-minimal] > button ⊃ svg.view-switcher-icon',
      ]);
    },
  );

  it(
    'opens the page of the list a part belongs to, picked in the editor',
    { timeout: RENDERS_TIMEOUT },
    async () => {
      const at = home();
      const editor = await mountEditor(
        { entities: [ANNA], todo_lists: [CHORES, SHOPPING], toolbar: { show: true } },
        { hass: at.hass },
      );
      const keys = [CHORES, SHOPPING];
      /** The page a pick of a part opens, as the list it is, else by its own name. */
      const opens = async (part: PickedPart) => {
        // Each from the overview, so a pick that opens nothing reads as the overview, never as the
        // page an earlier pick left open.
        await goOverview(editor);
        (editor as unknown as Picks)._pickPart(part);
        await editor.updateComplete;
        const page =
          editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page') ?? 'overview';
        return keys[Number(/^todo_list:(\d+)$/.exec(page)?.[1] ?? NaN)] ?? `(${page})`;
      };
      // Every part of one list the renders draw, as the picker finds it under the pointer, and
      // every chip whose profile is a list's alone, which opens that list. The editor finds the page
      // by the list a part names (`todoListOf`), so each part is held to the list a viewer reads off
      // it, and one of each kind and list is picked there.
      const opened = new Map<string, Map<string | undefined, string>>();
      const mismatched: string[] = [];
      let parts = 0;
      for await (const { card } of renders(at)) {
        const seen = new Set<Element>();
        for (const element of card.shadowRoot!.querySelectorAll('*')) {
          const part = partOn(pathOf(element), card);
          if (part === undefined || seen.has(part.element)) continue;
          const chip = 'calendar' in part.target && listShown(part.element) !== undefined;
          if (!('todoList' in part.target) && !chip) continue;
          seen.add(part.element);
          parts++;
          const selector = entryOf(part.element)!.selector;
          // A list's folded done to-dos say only how many: they are the list whose pane holds them.
          const pane = part.element.closest('.todo-view')?.querySelector('.todo-pane-title');
          const shown = listShown(part.element) ?? (pane ? listShown(pane) : undefined);
          const named = todoListOf(part.element);
          const pages = opened.get(selector) ?? new Map<string | undefined, string>();
          opened.set(selector, pages);
          if (!pages.has(named)) pages.set(named, await opens(part));
          const list = pages.get(named);
          if (shown !== list) {
            mismatched.push(`${selector} "${words(part.element)}": ${list}, not ${shown}`);
          }
        }
      }
      expect(parts).toBeGreaterThan(100);
      expect(mismatched).toEqual([]);
      expect(
        Object.fromEntries(
          [...opened].map(([selector, pages]) => [selector, [...pages.values()].sort()]),
        ),
      ).toEqual({
        // Calendar Filter's chips and profile rows are profiles' (backlog item 821), opened as
        // profiles; a list's row in a profile's split is the list's.
        '.legend-menu-row.todo-list': [CHORES, SHOPPING],
        '.todo-row[data-key]': [CHORES, SHOPPING],
        '.todo-sb-block[data-block-key^="list:"] .todo-sb-head': [CHORES, SHOPPING],
        '.todo-board-card': [CHORES, SHOPPING],
        '.todo-group[data-group^="completed:"]': [CHORES],
        '.todo-group[data-group^="fold:"]': [CHORES],
        '.todo-rail-row[data-at^="list:"]': [CHORES, SHOPPING],
        // A day's to-dos, in List and a month's Day List, on a wide month's lines and in Grid.
        '.todo-cell[data-key]': [CHORES],
        '.todo-line[data-key]': [CHORES],
        '.todo-grid-pill[data-key]': [CHORES],
        '.todo-grid-marker[data-key]': [CHORES],
      });
    },
  );

  it('takes a to-do entity among the calendars for its profile, in the filter’s menu and its chips', async () => {
    const at = home();
    const filter = {
      page: 'card_header',
      heading: 'heading_toolbar',
      field: 'card:toolbar.legend',
    };
    const pageOf = async (config: Record<string, unknown>, part: PickedPart) => {
      const editor = await mountEditor(config, { hass: at.hass });
      (editor as unknown as Picks)._pickPart(part);
      await editor.updateComplete;
      const page = editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page');
      editor.remove();
      return page ?? 'overview';
    };
    // A filter part names its profile, `profile:<id>` from its first source's object id, which opens
    // the profile's page (backlog item 821); a list's row in a profile's split names the list.
    const rows = (card: Card, key: string) => [
      ...card.shadowRoot!.querySelectorAll(`.legend-menu-row[data-calendar="${key}"]`),
    ];

    // A card without lists that names a to-do list among its calendars: Chores is a calendar, whose
    // profile's row and chip open that profile.
    const calendars = { entities: [CHORES, ANNA], toolbar: { show: true, legend: 'menu' } };
    const plain = await mount(calendars, at);
    expect(rows(plain, 'profile:chores')).toHaveLength(1);
    expect(rows(plain, 'profile:chores')[0].classList.contains('todo-list')).toBe(false);
    const row = partOn(pathOf(rows(plain, 'profile:chores')[0]), plain)!;
    expect(row.target).toEqual({ profile: true });
    expect(await pageOf(calendars, row)).toBe('profile:chores');
    const asChips = { ...calendars, toolbar: { show: true, legend: 'chips' } };
    const chips = await mount(asChips, at);
    const chip = chips.shadowRoot!.querySelector('.legend-chip[data-calendar="profile:chores"]')!;
    expect(partOn(pathOf(chip), chips)!.target).toEqual({ profile: true });
    expect(await pageOf(asChips, partOn(pathOf(chip), chips)!)).toBe('profile:chores');
    // Control: the filter's own setting is still the one its button opens.
    const button = plain.shadowRoot!.querySelector('.legend-button')!;
    expect(partOn(pathOf(button), plain)!.target).toEqual(filter);

    // A card with lists that also names a to-do list among its calendars: that one's row is a
    // calendar's profile's, and a list's row in its profile's split is the list's.
    const ERRANDS = 'todo.errands';
    const beside = {
      entities: [ANNA, ERRANDS],
      todo_lists: [CHORES, SHOPPING],
      toolbar: { show: true, legend: 'menu' },
    };
    const mixed = await mount(beside, at);
    const [errands] = rows(mixed, 'profile:errands');
    expect(errands.classList.contains('todo-list')).toBe(false);
    expect(partOn(pathOf(errands), mixed)!.target).toEqual({ profile: true });
    expect(await pageOf(beside, partOn(pathOf(errands), mixed)!)).toBe('profile:errands');
    // A profile holding one list alone is drawn as that list's row, which opens the list.
    const [chores] = rows(mixed, CHORES);
    expect(chores.classList.contains('todo-list')).toBe(true);
    expect(await pageOf(beside, partOn(pathOf(chores), mixed)!)).toBe('todo_list:0');

    // Named in both places, Chores is a list, as the card reads it: the upgrade drops its
    // calendar entry, and the filter offers it once, its profile holding that list alone drawn as
    // the list, whose row opens the list.
    const both = { ...beside, entities: [ANNA, CHORES] };
    const twice = await mount(both, at);
    const named = [...twice.shadowRoot!.querySelectorAll('.legend-menu-row')].filter(
      (each) => each.querySelector('.legend-menu-label')?.textContent?.trim() === 'Chores',
    );
    expect(named).toHaveLength(1);
    expect(named[0].getAttribute('data-calendar')).toBe(CHORES);
    expect(await pageOf(both, partOn(pathOf(named[0]), twice)!)).toBe('todo_list:0');

    // A profile holding a calendar and a list has a split, whose heading row is the profile's, as
    // its chip is, and whose list's row is the list's.
    const split = {
      config_version: 7,
      profiles: [
        { id: 'anna', calendars: [ANNA] },
        { id: 'home', name: 'Home', calendars: [ERRANDS], todo_lists: [CHORES] },
      ],
      toolbar: { show: true, legend: 'menu' },
    };
    const grouped = await mount(split, at);
    const head = grouped.shadowRoot!.querySelector('.legend-menu-row[data-person="profile:home"]')!;
    expect(head).not.toBeNull();
    expect(partOn(pathOf(head), grouped)!.target).toEqual({ profile: true });
    expect(await pageOf(split, partOn(pathOf(head), grouped)!)).toBe('profile:home');
    await press(grouped, '[data-person="profile:home"] ~ .legend-menu-disclose');
    const [inSplit] = rows(grouped, CHORES);
    expect(inSplit.classList.contains('todo-list')).toBe(true);
    expect(await pageOf(split, partOn(pathOf(inSplit), grouped)!)).toBe('todo_list:0');
  });

  it('opens no layout’s page on a card of lists alone, its frame on the heading with Card Height', async () => {
    const at = home();
    // A card of lists alone draws no layout, whatever its YAML names: Month here, which holds a
    // height of its own that the card never reads. It draws no events area either, so nothing
    // reaches the catch-all that opens Size & Spacing's Card Size on a card with calendars.
    const config = {
      entities: [],
      todo_lists: [CHORES, SHOPPING],
      view: 'month',
      month: { card_height: '500px' },
      toolbar: { show: true },
    };
    const card = await mount(config, at);
    // One part of each selector the card draws, as the picker finds it under the pointer.
    const parts = new Map<string, PickedPart>();
    for (const element of card.shadowRoot!.querySelectorAll('*')) {
      const part = partOn(pathOf(element), card);
      const selector = part && entryOf(part.element)?.selector;
      if (selector !== undefined && !parts.has(selector)) parts.set(selector, part!);
    }

    const editor = await mountEditor(config, { hass: at.hass });
    const root = editor.shadowRoot!;
    const opened: Record<string, string> = {};
    for (const [selector, part] of parts) {
      await goOverview(editor);
      (editor as unknown as Picks)._pickPart(part);
      await editor.updateComplete;
      const route = (editor as unknown as { _nav: { route: Record<string, string> } })._nav.route;
      const heading = root.activeElement?.closest('[data-heading]')?.getAttribute('data-heading');
      opened[selector] = [route.kind, route.page, route.scope, heading].filter(Boolean).join(' › ');
      if (selector === 'ha-card') {
        // The heading the frame opens holds Card Height on this card.
        const general = root.querySelector('.page-group[data-heading="heading.general"]');
        expect(general?.querySelector('[data-field="layout:height_mode"]')).not.toBeNull();
        expect(root.querySelector('.layout-page')).toBeNull();
      }
    }
    // Pinned by value: no part opens a page under a layout, whose values this card does not read.
    expect(opened).toEqual({
      'ha-card': 'page › card_header › heading.general',
      '.header-container': 'page › card_header › heading.general',
      '.card-toolbar': 'page › card_header › heading_toolbar',
      // Two lists are two things to hide, so the toolbar draws its Calendar Filter.
      '.legend-button': 'page › card_header › heading_toolbar',
      '.legend-menu': 'page › card_header › heading_toolbar',
      '.legend-menu-row.todo-list': 'todo_list › heading.name_and_look',
      '.todos-button': 'page › card_header › heading_toolbar',
      '.todo-view': 'overview › calendars',
      '.todo-rail': 'overview › calendars',
      '.todo-tiles': 'overview › calendars',
      '.todo-rail-row[data-at^="list:"]': 'todo_list › heading.name_and_look',
      '.todo-pane-title': 'overview › calendars',
      '.todo-board': 'overview › calendars',
      '.todo-board-card': 'todo_list › heading.name_and_look',
      '.todo-row[data-key]': 'todo_list › heading.name_and_look',
      '.todo-status': 'overview › calendars',
    });
  });

  it('reads a list off a filter part only where the legend marks it as a list', () => {
    const element = (className: string) => {
      const each = document.createElement('label');
      each.className = className;
      each.dataset.calendar = CHORES;
      return each;
    };
    expect(todoListOf(element('legend-menu-row todo-list'))).toBe(CHORES);
    expect(todoListOf(element('legend-menu-row'))).toBeUndefined();
  });

  it('opens the card’s own pages from the full-size card, but for its toolbar’s parts', () => {
    // The overlay takes its to-dos from its opener (spec §8.6), so those parts open the card's;
    // the switcher's segment, the sidebar's button and Only beside the chips are its own toolbar's
    // (backlog item 608).
    const own = new Set(['.todos-entry', '.todos-button', '.legend-only-control']);
    expect(
      TODO_PICK_PARTS.map(([selector, target]) => [selector, fullSizeTarget(target) === target]),
    ).toEqual(TODO_PICK_PARTS.map(([selector]) => [selector, !own.has(selector)]));
    const entry = TODO_PICK_PARTS.find(([selector]) => selector === '.todos-entry')![1];
    expect(fullSizeTarget(entry)).toEqual({
      page: 'full_size',
      heading: 'heading_toolbar',
      field: 'actions:overlay.toolbar.view_switcher_layouts',
    });
    const button = TODO_PICK_PARTS.find(([selector]) => selector === '.todos-button')![1];
    expect(button).toMatchObject({ field: SIDEBAR_BUTTON });
    expect(fullSizeTarget(button)).toEqual({
      page: 'full_size',
      heading: 'heading_toolbar',
      field: 'actions:overlay.toolbar.todos',
    });
  });

  it('opens a page, heading and setting the registry has', () => {
    for (const [selector, target] of TODO_PICK_PARTS) {
      if (!('page' in target)) continue;
      const page = PAGES.find((each) => each.id === target.page);
      expect(page, selector).toBeDefined();
      const heading = page!.headings.find((each) => each.key === target.heading);
      expect(heading, `${selector} → ${target.page} › ${target.heading}`).toBeDefined();
      if (target.field !== undefined) {
        expect(
          heading!.fields.map(([id]) => id),
          `${selector} → ${target.field}`,
        ).toContain(target.field);
      }
    }
  });
});
