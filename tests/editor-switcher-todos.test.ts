/**
 * The editor's switcher line on a card without a to-do list, as it is before to-dos: what the
 * form shows (`toolbarFormBlock`), what a write keeps (`stripToolbarDefaults`), and what the
 * Layouts in Switcher chips offer and write (`layoutChips`, `pressLayout`, `layoutsKeptOnStart`).
 *
 * A characterization, pinned on the tree before any to-do code, over YAML as authors write it:
 * the list absent, `null`, a scalar, empty, unsorted, holding a member the card cannot draw,
 * naming `todos`, and beside each starting layout. Adding a To-dos entry to the switcher must
 * change none of these answers for a card without lists (spec §18.5, §21). The rules the To-dos
 * checkbox follows on a card with lists are stated below as the ones slice 3 implements.
 */

import { describe, expect, it } from 'vitest';

import {
  changeField,
  goOverview,
  goPage,
  lastPages as lastConfig,
  mountEditor,
  pageReportsOf as reportsOf,
  storedLists,
} from './helpers/editor-host';
import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import { resolveTodoSetup } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { DRAWN_VIEWS } from '../src/config/views';
import {
  FULL_SIZE_LAYOUTS_FIELD,
  SWITCHER_LAYOUTS_FIELD,
  type SwitcherChoice,
  type SwitcherState,
  cardSwitcher,
  entriesKeptOnStart,
  entryChips,
  fullSizeSwitcher,
  layoutChips,
  layoutsKeptOnStart,
  pressEntry,
  pressLayout,
} from '../src/rendering/editor/chips';
import { startingView } from '../src/rendering/editor/routing';
import { addTodoList, removeTodoList, withSwitcher } from '../src/rendering/editor/todo-yaml';
import { todoSetupOf } from '../src/rendering/editor/todos';
import * as Value from '../src/rendering/editor/value';
import { AGENDA_VIEWS, SWITCHER_LAYOUTS } from '../src/rendering/editor/workspace';

it.each([
  ['card includes To-dos', ['month', 'todos'], {}, SWITCHER_LAYOUTS_FIELD, true],
  ['card omits To-dos', ['month'], {}, SWITCHER_LAYOUTS_FIELD, false],
  [
    'card offers To-dos only full size',
    ['month', 'todos'],
    { view_in: 'full_size' },
    SWITCHER_LAYOUTS_FIELD,
    false,
  ],
  [
    'full size includes To-dos',
    ['month', 'todos'],
    { view_in: 'full_size' },
    FULL_SIZE_LAYOUTS_FIELD,
    true,
  ],
] as const)('words Layouts in Switcher in search: %s', (_name, layouts, todos, field, offered) => {
  const raw = mixed({
    toolbar: { view_switcher: true, view_switcher_layouts: layouts },
    tap_action: { action: 'expand' },
    overlay: { toolbar: { view_switcher: true, view_switcher_layouts: layouts } },
    todos,
  });
  const config = held(raw);
  const result = searchIndex(config, { raw }).find(
    (entry) => entry.target.kind === 'field' && entry.target.id === field,
  );
  expect(result?.value).toContain('Month');
  expect(result?.value?.includes('To-do')).toBe(offered);
});

/** A configuration the way `setConfig` merges it, defaults applied. */
function merged(raw: Record<string, unknown>): Types.Config {
  const config = Config.mergeConfig(Config.DEFAULT_CONFIG as unknown as Record<string, unknown>, {
    entities: ['calendar.anna'],
    ...raw,
  }) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  return config;
}

/** JSON that keeps a member set to `undefined`, since a key held differs from one left out. */
function show(value: unknown): string {
  return JSON.stringify(value, (_key, member: unknown) =>
    member === undefined ? '«undefined»' : member,
  );
}

const LISTS: ReadonlyArray<readonly [string, unknown]> = [
  ['absent', undefined],
  ['null', null],
  ['a scalar', 'list'],
  ['empty', []],
  ['the default, written', ['list', 'column', 'grid', 'month', 'year']],
  ['unsorted', ['month', 'list']],
  ['one layout', ['grid']],
  ['an invalid member', ['list', 'agenda']],
  ['naming todos', ['list', 'todos']],
  ['naming todos first', ['todos', 'month', 'list']],
];

const STARTS: ReadonlyArray<unknown> = [undefined, 'list', 'month', 'todos'];

const TOOLBARS: ReadonlyArray<readonly [string, Record<string, unknown> | undefined]> = [
  ['no toolbar block', undefined],
  ['shown', { show: true }],
  ['hidden, controls chosen', { show: false, reset: true, legend: 'chips' }],
  ['shown, switcher off', { show: true, view_switcher: false }],
  ['shown, defaults written', { show: true, navigation: true, view_switcher: true, todos: true }],
];

/** Every combination, each answered by every function the switcher's line reads. */
function characterize(): string {
  const lines: string[] = [];
  for (const [toolbarName, toolbar] of TOOLBARS) {
    for (const [listName, list] of LISTS) {
      for (const view of STARTS) {
        const block =
          toolbar === undefined && list === undefined
            ? undefined
            : {
                ...(toolbar ?? {}),
                ...(list === undefined ? {} : { view_switcher_layouts: list }),
              };
        const raw: Record<string, unknown> = {
          ...(view === undefined ? {} : { view }),
          ...(block === undefined ? {} : { toolbar: block }),
        };
        const config = merged(raw);
        const starting = (DRAWN_VIEWS as ReadonlyArray<unknown>).includes(config.view)
          ? (config.view as Types.EffectiveView)
          : 'list';
        const offered = Value.toolbarFormBlock(config).view_switcher_layouts as unknown[];
        lines.push(
          `## ${toolbarName} · list ${listName} · view ${String(view)}`,
          `raw ${show(raw)}`,
          `form ${show(Value.toolbarFormBlock(config))}`,
          `strip ${show(Value.stripToolbarDefaults(config, raw.toolbar))}`,
          `strip, nothing authored ${show(Value.stripToolbarDefaults(config))}`,
          `chips ${show(layoutChips(offered, starting))}`,
          ...SWITCHER_LAYOUTS.map(
            (pressed) =>
              `press ${pressed} ${show(pressLayout(offered, starting, pressed, AGENDA_VIEWS))}`,
          ),
          ...DRAWN_VIEWS.map(
            (to) =>
              `start ${to} keeps ${show(layoutsKeptOnStart(config, starting, to, AGENDA_VIEWS))}`,
          ),
        );
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

describe('the switcher line on a card without a to-do list', () => {
  it('answers as it did before to-dos, for every list, starting layout and toolbar', async () => {
    await expect(characterize()).toMatchFileSnapshot(
      './__snapshots__/editor-switcher-todos/no-list.txt',
    );
  });
});

/** The editor's merged configuration of a YAML, as `element.ts` › `_adopt` makes it. */
function held(raw: Record<string, unknown>): Types.Config {
  const config = { ...Config.DEFAULT_CONFIG, ...structuredClone(raw) } as Types.Config;
  if (!Array.isArray(config.entities)) config.entities = [];
  return config;
}

/** A card with one calendar and one list, the toolbar shown, beside the YAML given. */
function mixed(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const toolbar = { show: true, ...((extra.toolbar as object | undefined) ?? {}) };
  return { entities: ['calendar.anna'], todo_lists: ['todo.chores'], ...extra, toolbar };
}

/** The card's own switcher for a YAML, read as the editor reads it, with its YAML. */
function switcher(raw: Record<string, unknown>): SwitcherState {
  const config = held(raw);
  return cardSwitcher(config, todoSetupOf(config, raw));
}

/** The checkboxes as `entry:pressed:kept`, one string each, for a short comparison. */
function boxes(state: SwitcherState): string[] {
  return entryChips(state).map(
    ({ entry, pressed, kept }) => `${entry}:${pressed ? 'on' : 'off'}${kept ? `:${kept}` : ''}`,
  );
}

/** The YAML after a press, through the write the editor makes of it. */
function press(raw: Record<string, unknown>, entry: SwitcherChoice): Record<string, unknown> {
  const write = pressEntry(switcher(raw), entry);
  if (write === undefined) throw new Error(`${entry} is kept`);
  return withSwitcher(raw, write);
}

/** The YAML a write through the minimizing serializer stores, after an edit of one value. */
function stored(
  raw: Record<string, unknown>,
  edit: (config: Types.Config) => Types.Config = (config) => config,
): Record<string, unknown> {
  return Value.toStoredConfig(edit(held(raw)), new Set(Object.keys(raw)), raw);
}

/**
 * The rules the switcher's To-dos checkbox follows on a card with lists (spec §18.5). None of them
 * changes an answer of the characterization above, which the first test proves for its own shape.
 */
describe('the switcher line on a card with a to-do list', () => {
  it('the form leaves out toolbar.todos on a card without lists, keeping today’s shape', () => {
    const without = held({ entities: ['calendar.anna'], toolbar: { show: true, todos: false } });
    expect(Object.keys(Value.toolbarFormBlock(without))).toEqual(
      Object.keys(Config.DEFAULT_CONFIG.toolbar!),
    );
    const listed = held(mixed({ toolbar: { todos: false } }));
    expect(Value.toolbarFormBlock(listed)).toMatchObject({ todos: false });
    expect(Value.toolbarFormBlock(held(mixed())).todos).toBe(true);
    // The layouts alone, as without lists: To-dos is the line's own checkbox, read from the YAML.
    expect(Value.toolbarFormBlock(held(mixed())).view_switcher_layouts).toEqual(DRAWN_VIEWS);
  });

  it('shows To-dos checked while the YAML writes no view_switcher_layouts (8.1 rule 3)', () => {
    expect(boxes(switcher(mixed()))).toEqual([
      'agenda:on:starting',
      'grid:on',
      'month:on',
      'year:on',
      'todos:on',
    ]);
    // A toolbar block that writes no list, and the card's whole toolbar left to the defaults.
    expect(boxes(switcher(mixed({ toolbar: { reset: true } })))).toContain('todos:on');
    const bare = { entities: ['calendar.anna'], todo_lists: ['todo.chores'] };
    expect(boxes(switcher(bare))).toContain('todos:on');
    // Read from the merged configuration alone, as the form data is, the shipped list the
    // spread filled in reads as unwritten too.
    expect(cardSwitcher(held(bare), todoSetupOf(held(bare))).todos).toBe(true);
  });

  it('shows To-dos checked while the written list names todos (8.1 rule 4)', () => {
    expect(
      boxes(switcher(mixed({ toolbar: { view_switcher_layouts: ['list', 'todos'] } }))),
    ).toEqual(['agenda:on:starting', 'grid:off', 'month:off', 'year:off', 'todos:on']);
    expect(
      boxes(switcher(mixed({ toolbar: { view_switcher_layouts: ['list', 'month'] } }))),
    ).toEqual(['agenda:on:starting', 'grid:off', 'month:on:second', 'year:off', 'todos:off']);
  });

  it('shows To-dos checked and kept while view: todos holds (8.1 rule 2)', () => {
    const raw = mixed({ view: 'todos', toolbar: { view_switcher_layouts: ['month', 'list'] } });
    // The layouts start from the first one written, which a calendar choice returns to.
    expect(boxes(switcher(raw))).toEqual([
      'agenda:on',
      'grid:off',
      'month:on',
      'year:off',
      'todos:on:starting',
    ]);
    expect(pressEntry(switcher(raw), 'todos')).toBeUndefined();
    // With one layout beside it, that layout is kept, as the second of two.
    const one = mixed({ view: 'todos', toolbar: { view_switcher_layouts: ['month'] } });
    expect(boxes(switcher(one))).toEqual([
      'agenda:off',
      'grid:off',
      'month:on:second',
      'year:off',
      'todos:on:starting',
    ]);
  });

  it('edits an authored list in place: a checked entry appended, an unchecked one removed', () => {
    const raw = mixed({
      view: 'month',
      toolbar: { view_switcher_layouts: ['month', 'list', 'todos'] },
    });
    const unchecked = press(raw, 'agenda');
    expect((unchecked.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'month',
      'todos',
    ]);
    const checked = press(unchecked, 'grid');
    expect((checked.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'month',
      'todos',
      'grid',
    ]);
    // Every other line of the YAML is the one it was.
    expect({ ...checked, toolbar: { show: true } }).toEqual({ ...raw, toolbar: { show: true } });
  });

  it('writes the layouts’ order with todos last where the YAML had no list', () => {
    expect(press(mixed(), 'month').toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'grid', 'year', 'todos'],
    });
    expect(press(mixed({ view: 'grid' }), 'agenda').toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['grid', 'month', 'year', 'todos'],
    });
  });

  it('keeps invalid members of an authored list through every write', () => {
    const raw = mixed({
      toolbar: { view_switcher_layouts: ['agenda', 'list', 'month', 7, 'todos'] },
    });
    const removed = press(raw, 'month');
    expect((removed.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'agenda',
      'list',
      7,
      'todos',
    ]);
    let all = removed;
    for (const entry of ['month', 'grid', 'year'] as const) all = press(all, entry);
    // Every entry checked, the members the card cannot draw kept, so the line stays as written.
    expect((all.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'agenda',
      'list',
      7,
      'todos',
      'month',
      'grid',
      'year',
    ]);
    // An unrelated write keeps them too.
    expect(stored(all, (config) => ({ ...config, title: 'Family' })).toolbar).toEqual(all.toolbar);
  });

  it('unchecking To-dos where the YAML had no list writes the checked layouts explicitly', () => {
    const unchecked = press(mixed(), 'todos');
    expect(unchecked.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
    });
    expect(boxes(switcher(unchecked))).toContain('todos:off');
    // And a write after it keeps that list, every layout though it is.
    expect(stored(unchecked, (config) => ({ ...config, title: 'Family' })).toolbar).toEqual(
      unchecked.toolbar,
    );
  });

  it('never minimizes away a list without todos on a card with lists, empty or default', () => {
    for (const list of [['list', 'column', 'grid', 'month', 'year'], [], ['month', 'list']]) {
      const raw = mixed({ toolbar: { view_switcher_layouts: list } });
      expect(Value.stripToolbarDefaults(held(raw), raw.toolbar), JSON.stringify(list)).toEqual(
        raw.toolbar,
      );
      // Moved to every layout by a write, it still says no To-dos, and stays.
      const moved = held(raw);
      moved.toolbar = {
        ...moved.toolbar,
        view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
      };
      expect(Value.stripToolbarDefaults(moved, raw.toolbar)).toEqual({
        show: true,
        view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
      });
    }
    // Control: without lists every layout is the default, and go.
    const plain = { entities: ['calendar.anna'], toolbar: { show: true } };
    const every = held(plain);
    every.toolbar = {
      ...every.toolbar,
      view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
    };
    expect(Value.stripToolbarDefaults(every, plain.toolbar)).toEqual({ show: true });
    // And with lists, where the YAML writes no list, the shipped one the merge holds goes.
    const unwritten = mixed();
    expect(stored(unwritten).toolbar).toEqual({ show: true });
    expect(stored({ entities: ['calendar.anna'], todo_lists: ['todo.chores'] }).toolbar).toBe(
      undefined,
    );
  });

  it('may leave a single layout when unchecking To-dos, except while view: todos holds', () => {
    const raw = mixed({ toolbar: { view_switcher_layouts: ['list', 'todos'] } });
    expect(boxes(switcher(raw))).toContain('todos:on');
    expect(press(raw, 'todos').toolbar).toEqual({ show: true, view_switcher_layouts: ['list'] });
    expect(
      pressEntry(switcher({ ...raw, view: 'todos' }), 'todos'),
      'kept as the starting entry',
    ).toBeUndefined();
  });

  it('checking every entry deletes the line only when that keeps the return layout', () => {
    const every = mixed({
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'] },
    });
    expect(press(every, 'todos').toolbar).toEqual({ show: true });
    // Under view: todos the first layout written is the one a calendar choice returns to.
    const fromList = mixed({
      view: 'todos',
      toolbar: { view_switcher_layouts: ['list', 'month', 'todos'] },
    });
    const rest = (raw: Record<string, unknown>) => press(press(raw, 'grid'), 'year');
    expect(rest(fromList).toolbar).toEqual({ show: true });
    const fromMonth = mixed({
      view: 'todos',
      toolbar: { view_switcher_layouts: ['month', 'list', 'todos'] },
    });
    expect(rest(fromMonth).toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['month', 'list', 'todos', 'grid', 'year'],
    });
    // A list that would leave the toolbar block empty takes the block with it.
    const bare = {
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'] },
    };
    expect(press(bare, 'todos')).toEqual({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
    });
  });

  it('deletes the line only on the press that checked the last entry', () => {
    const all = mixed({
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year', 'todos'] },
    });
    // Written by the author, every entry named: an unrelated write keeps it.
    expect(stored(all, (config) => ({ ...config, title: 'Family' })).toolbar).toEqual(all.toolbar);
    // Unchecking and checking again is two presses, and the second, which checks the last entry,
    // drops the line.
    const unchecked = press(all, 'grid');
    expect((unchecked.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'list',
      'column',
      'month',
      'year',
      'todos',
    ]);
    expect(press(unchecked, 'grid').toolbar).toEqual({ show: true });
  });

  it('counts the starting entry the list leaves out as checked when the last box is checked', () => {
    // The layout the card opens in is offered whether the list names it or not: checking Grid
    // checks the last box, so the line goes.
    const month = mixed({
      view: 'month',
      toolbar: { view_switcher_layouts: ['list', 'column', 'year', 'todos'] },
    });
    expect(boxes(switcher(month)).filter((box) => box.includes(':off'))).toEqual(['grid:off']);
    expect(press(month, 'grid').toolbar).toEqual({ show: true });
    // Under view: todos, To-dos is the starting entry; with List first written, dropping the line
    // keeps List as the layout a calendar choice returns to.
    const todos = mixed({
      view: 'todos',
      toolbar: { view_switcher_layouts: ['list', 'month', 'column', 'year'] },
    });
    expect(press(todos, 'grid').toolbar).toEqual({ show: true });
    // Month written first returns to Month, which no line does: the line stays.
    const fromMonth = mixed({
      view: 'todos',
      toolbar: { view_switcher_layouts: ['month', 'list', 'column', 'year'] },
    });
    expect((press(fromMonth, 'grid').toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual(
      ['month', 'list', 'column', 'year', 'grid'],
    );
    // A member the card cannot draw keeps the line, every box checked though.
    const agenda = mixed({
      view: 'month',
      toolbar: { view_switcher_layouts: ['agenda', 'list', 'column', 'year', 'todos'] },
    });
    expect((press(agenda, 'grid').toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'agenda',
      'list',
      'column',
      'year',
      'todos',
      'grid',
    ]);
  });

  it('minimizes todos: member by member against its authored block', () => {
    const raw = mixed({ todos: { allow_edit: true } });
    expect(
      stored(raw, (config) => ({ ...config, todos: { ...config.todos, sidebar: 'open' } })).todos,
    ).toEqual({ allow_edit: true, sidebar: 'open' });
    // A member written at its default by this write goes, as a toolbar control's does.
    expect(
      stored(raw, (config) => ({ ...config, todos: { ...config.todos, sidebar: 'auto' } })).todos,
    ).toEqual({ allow_edit: true });
    // One moved back to its default by this write goes too.
    const open = mixed({ todos: { sidebar: 'open' } });
    expect(
      stored(open, (config) => ({ ...config, todos: { sidebar: 'auto' } })).todos,
    ).toBeUndefined();
    // A member the card does not know, and a value of the wrong kind, stay as written.
    expect(stored(mixed({ todos: { panel: 'wide', allow_delete: 'no' } })).todos).toEqual({
      panel: 'wide',
      allow_delete: 'no',
    });
    // Without lists the block is not the card's to minimize: it stays exactly as written.
    const none = { entities: ['calendar.anna'], todos: { sidebar: 'auto', allow_edit: true } };
    expect(stored(none, (config) => ({ ...config, title: 'Family' })).todos).toEqual(none.todos);
  });

  it('the To-dos radio writes view: todos and nothing more beside an authored list', () => {
    const raw = mixed({ toolbar: { view_switcher_layouts: ['list', 'month'] } });
    const state = switcher(raw);
    expect(state.todos).toBe(false);
    expect(entriesKeptOnStart(held(raw), state, 'todos')).toBeUndefined();
    // Once it starts there, To-dos is offered by view: todos alone.
    expect(boxes(switcher({ ...raw, view: 'todos' }))).toContain('todos:on:starting');
  });

  it('picking a layout radio while view: todos holds writes that layout only', () => {
    const raw = mixed({ view: 'todos', toolbar: { view_switcher_layouts: ['month'] } });
    for (const view of DRAWN_VIEWS) {
      expect(entriesKeptOnStart(held(raw), switcher(raw), view), view).toBeUndefined();
    }
    // Between two layouts of a calendar-only list, the layout left joins the list where the
    // switcher would otherwise offer one, appended to it as written.
    const calendarOnly = mixed({ view: 'list', toolbar: { view_switcher_layouts: ['month'] } });
    expect(entriesKeptOnStart(held(calendarOnly), switcher(calendarOnly), 'month')).toEqual({
      list: ['month', 'list', 'column'],
    });
    // While To-dos is offered beside the layout, the switcher offers two whatever the start.
    const offered = mixed({ view: 'list', toolbar: { view_switcher_layouts: ['month', 'todos'] } });
    expect(entriesKeptOnStart(held(offered), switcher(offered), 'month')).toBeUndefined();
  });

  it('Add To-do List appends todos to an authored list for the first list only', () => {
    const raw = {
      entities: ['calendar.anna'],
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    };
    const first = addTodoList(raw, 'todo.chores');
    expect(first.raw).toEqual({
      entities: ['calendar.anna'],
      toolbar: { show: true, view_switcher_layouts: ['month', 'list', 'todos'] },
      todo_lists: ['todo.chores'],
    });
    expect(first.before).toEqual({ had: false });
    // The author takes To-dos out again; a second list leaves that alone.
    const out = withSwitcher(first.raw, { list: ['month', 'list'] });
    const second = addTodoList(out, 'todo.groceries');
    expect(second.raw.toolbar).toEqual({ show: true, view_switcher_layouts: ['month', 'list'] });
    expect(second.raw.todo_lists).toEqual(['todo.chores', 'todo.groceries']);
    expect(second.before).toBeUndefined();
    // No written list, nothing to append to: To-dos is offered by rule 3.
    expect(addTodoList({ entities: ['calendar.anna'] }, 'todo.chores').raw).toEqual({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
    });
  });

  it('removing the last list undoes the first list’s additions, with §18.5’s four exceptions', () => {
    // Exact for YAML that held none of the four.
    const plain = {
      entities: ['calendar.anna'],
      view: 'month',
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    };
    const { raw: added, before } = addTodoList(plain, 'todo.chores');
    const edited = {
      ...added,
      todos: { sidebar: 'open' },
      toolbar: { ...(added.toolbar as object), todos: false },
    };
    expect(removeTodoList(edited, 'todo.chores', before)).toEqual(plain);
    // A list that is not the last leaves everything else as it is.
    const two = addTodoList(edited, 'todo.groceries').raw;
    expect(removeTodoList(two, 'todo.chores', before)).toEqual({
      ...edited,
      todo_lists: ['todo.groceries'],
    });

    // 1. A `todos:` block, `toolbar.todos` or `todos` switcher entry written beforehand goes too.
    const authoredBits = {
      entities: ['calendar.anna'],
      todos: { allow_edit: false },
      toolbar: { show: true, todos: true, view_switcher_layouts: ['list', 'todos'] },
    };
    const one = addTodoList(authoredBits, 'todo.chores');
    expect(removeTodoList(one.raw, 'todo.chores', one.before)).toEqual({
      entities: ['calendar.anna'],
      toolbar: { show: true, view_switcher_layouts: ['list'] },
    });
    // 2. A `view: todos` written beforehand goes, and view becomes the first remaining layout.
    const startsThere = {
      entities: ['calendar.anna'],
      view: 'todos',
      toolbar: { view_switcher_layouts: ['grid', 'list'] },
    };
    const two2 = addTodoList(startsThere, 'todo.chores');
    expect(removeTodoList(two2.raw, 'todo.chores', two2.before)).toEqual({
      entities: ['calendar.anna'],
      view: 'grid',
      toolbar: { view_switcher_layouts: ['grid', 'list'] },
    });
    // ... and where that layout is List, or no list is written, `view` goes: List is no line.
    const unlisted = addTodoList({ entities: ['calendar.anna'], view: 'todos' }, 'todo.chores');
    expect(removeTodoList(unlisted.raw, 'todo.chores', unlisted.before)).toEqual({
      entities: ['calendar.anna'],
    });
    // 3. A list of every layout written by unchecking To-dos stays.
    const fresh = addTodoList(
      { entities: ['calendar.anna'], toolbar: { show: true } },
      'todo.chores',
    );
    const unchecked = press(fresh.raw, 'todos');
    expect(removeTodoList(unchecked, 'todo.chores', fresh.before)).toEqual({
      entities: ['calendar.anna'],
      toolbar: { show: true, view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'] },
    });
    // 4. A prior `todo_lists` holding no valid list returns exactly within the session that saw
    // it, and is left absent across sessions.
    for (const prior of [[], null, 'calendar.family', [{ name: 'x' }]]) {
      const start = { entities: ['calendar.anna'], todo_lists: prior };
      const session = addTodoList(start, 'todo.chores');
      expect(session.before, JSON.stringify(prior)).toEqual({ had: true, value: prior });
      expect(removeTodoList(session.raw, 'todo.chores', session.before)).toEqual(start);
      expect(removeTodoList(session.raw, 'todo.chores')).toEqual({ entities: ['calendar.anna'] });
    }
    // Entries naming no list, written beside the last one, stay for the author to correct, in a
    // session that saw the card without lists or not; the rest of the round trip goes as before.
    const invalid = [7, { entity: 'calendar.family' }];
    const beside = {
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores', invalid[0], 'todo.chores', invalid[1]],
      todos: { show_notes: false },
      toolbar: { show: true, view_switcher_layouts: ['list', 'todos'] },
    };
    const keptOnly = {
      entities: ['calendar.anna'],
      todo_lists: invalid,
      toolbar: { show: true, view_switcher_layouts: ['list'] },
    };
    expect(removeTodoList(beside, 'todo.chores')).toEqual(keptOnly);
    expect(removeTodoList(beside, 'todo.chores', { had: false })).toEqual(keptOnly);
    expect(removeTodoList(beside, 'todo.chores', { had: true, value: [] })).toEqual(keptOnly);
  });

  it('every change is one undo step, malformed data kept on unrelated writes', async () => {
    // A press, an add and a removal each hand back one whole YAML, the editor's one undo step.
    const raw = mixed({
      todo_lists: ['todo.chores', { name: 'no entity' }, 'calendar.family'],
      todos: { allow_edit: true, sidebar: 'sideways' },
      toolbar: { view_switcher_layouts: ['list', 'agenda'] },
    });
    // An unrelated write keeps every malformed entry and every authored default.
    const after = stored(raw, (config) => ({ ...config, title: 'Family' }));
    expect(after.todo_lists).toEqual(raw.todo_lists);
    expect(after.todos).toEqual(raw.todos);
    expect(after.toolbar).toEqual(raw.toolbar);
    // The full-size card's switcher writes its own list the same way, under `overlay.toolbar`.
    const overlay = { ...mixed(), overlay: { view: 'month' } };
    const state = fullSizeSwitcher(held(overlay), todoSetupOf(held(overlay), overlay));
    expect(entryChips(state).map(({ entry, pressed }) => `${entry}:${pressed}`)).toEqual([
      'agenda:true',
      'grid:true',
      'month:true',
      'year:true',
      'todos:true',
    ]);
    const write = pressEntry(state, 'todos')!;
    expect(withSwitcher(overlay, write, true).overlay).toEqual({
      view: 'month',
      toolbar: { view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'] },
    });

    // In the editor, a press is one step of its history: Undo puts back the YAML as it was, its
    // malformed entries included, though the press wrote the card upgraded into profiles.
    const editor = await mountEditor({ config_version: Config.CURRENT_CONFIG_VERSION, ...raw });
    await goPage(editor, 'start');
    const before = reportsOf(editor).length;
    editor
      .shadowRoot!.querySelector<HTMLInputElement>(
        `[data-field="${SWITCHER_LAYOUTS_FIELD}"] input[data-value="month"]`,
      )!
      .click();
    await editor.updateComplete;
    expect(reportsOf(editor)).toHaveLength(before + 1);
    expect((lastConfig(editor)?.toolbar as Types.ToolbarConfig).view_switcher_layouts).toEqual([
      'list',
      'month',
    ]);
    // The upgrade carries the lists' order and leaves out the entries that drew nothing.
    expect(storedLists(lastConfig(editor))).toEqual(['todo.chores']);
    expect(lastConfig(editor)?.todo_lists).toBeUndefined();
    editor.shadowRoot!.querySelector<HTMLElement>('.history-controls [data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual({ config_version: Config.CURRENT_CONFIG_VERSION, ...raw });
    editor.remove();
  });
});

describe('the switcher line with the To-do view kept full size (backlog item 464)', () => {
  it('leaves the card’s To-do unchecked, and offers the full-size card To-do', () => {
    const raw = mixed({
      todos: { view_in: 'full_size' },
      toolbar: { view_switcher_layouts: ['list', 'month', 'todos'] },
    });
    const config = held(raw);
    const setup = todoSetupOf(config, raw);
    // The card's own line leaves To-do unchecked, whatever its list writes (backlog item 608).
    const card = entryChips(cardSwitcher(config, setup));
    expect(card.map(({ entry }) => entry)).toEqual([...SWITCHER_LAYOUTS, 'todos']);
    expect(card.find(({ entry }) => entry === 'todos')).toEqual({
      entry: 'todos',
      pressed: false,
    });
    // The full-size card's offers it, checked, where its own block writes no list.
    const full = entryChips(fullSizeSwitcher(config, setup));
    expect(full.find(({ entry }) => entry === 'todos')).toEqual({ entry: 'todos', pressed: true });
    // The control: without the option the card's line offers it, checked.
    const plain = mixed({ toolbar: { view_switcher_layouts: ['list', 'month', 'todos'] } });
    expect(
      entryChips(cardSwitcher(held(plain), todoSetupOf(held(plain), plain))).find(
        ({ entry }) => entry === 'todos',
      ),
    ).toEqual({ entry: 'todos', pressed: true });
  });

  it('says nothing about a To-do view missing from the card’s switcher', async () => {
    const hint = '[data-focus="add-todos-to-switcher:page"]';
    const list = { toolbar: { view_switcher_layouts: ['list', 'month'] } };
    // The control: a list written without To-dos leaves the card none, which the page says.
    const plain = await mountEditor(mixed(list));
    await goPage(plain, 'todos');
    expect(plain.shadowRoot!.querySelector(hint)).not.toBeNull();
    plain.remove();
    const kept = await mountEditor(mixed({ ...list, todos: { view_in: 'full_size' } }));
    await goPage(kept, 'todos');
    expect(kept.shadowRoot!.querySelector(hint)).toBeNull();
    kept.remove();
  });

  it('reads view: todos as the layout the card opens in instead', () => {
    const raw = mixed({
      view: 'todos',
      todos: { view_in: 'full_size' },
      toolbar: { view_switcher_layouts: ['month'] },
    });
    const config = held(raw);
    const setup = todoSetupOf(config, raw);
    // The card writes `view` over with the setup's layout (`calendar-card-pro.ts` › `setConfig`).
    const card = resolveTodoSetup(raw, config).returnLayout;
    expect([card, startingView(config)]).toEqual(['month', 'month']);
    const state = cardSwitcher(config, setup);
    expect([state.layouts, state.starting, state.returnsToFirst]).toEqual([
      ['month'],
      'month',
      true,
    ]);
    // Month alone is pressed, and kept as the layout the card opens in.
    expect(
      layoutChips(state.layouts, startingView(config))
        .filter(({ pressed }) => pressed)
        .map(({ layout, kept }) => `${layout}:${kept}`),
    ).toEqual(['month:starting']);
    // Search's Starting Layout names it too.
    const row = searchIndex(config, { raw }).find(
      (entry) => entry.target.kind === 'field' && entry.target.id === 'card:starting_layout',
    );
    expect(row?.value).toBe('Month');
  });

  it('offers To-dos no start, its row saying why and still opening its page', async () => {
    const radio = '[data-field="card:starting_layout"] input[value="todos"]';
    const plain = await mountEditor(mixed());
    await goPage(plain, 'start');
    // The control: To-dos is a start the card can open in.
    expect(plain.shadowRoot!.querySelector<HTMLInputElement>(radio)!.disabled).toBe(false);
    plain.remove();
    const kept = await mountEditor(mixed({ todos: { view_in: 'full_size' } }));
    await goPage(kept, 'start');
    const input = kept.shadowRoot!.querySelector<HTMLInputElement>(radio)!;
    expect(input.disabled).toBe(true);
    const reason = kept.shadowRoot!.getElementById(input.getAttribute('aria-describedby')!)!;
    const why = 'Offered full size only, so the card cannot open in it';
    expect(reason.textContent!.trim()).toBe(why);
    await goOverview(kept);
    expect(kept.shadowRoot!.querySelector('[data-focus="nav:todos"]')!.textContent).toContain(why);
    kept.shadowRoot!.querySelector<HTMLElement>('[data-focus="nav:todos"]')!.click();
    await kept.updateComplete;
    expect(
      kept.shadowRoot!.querySelector('.page-group[data-heading="heading.todos_view"]'),
    ).not.toBeNull();
    kept.remove();
  });
});

describe('Offered On beside the switchers it decides (backlog item 608)', () => {
  type Editor = Awaited<ReturnType<typeof mountEditor>>;
  const fullSizeOnly = { todos: { view_in: 'full_size' } };
  const tap = { tap_action: { action: 'overlay' } };

  /** The To-dos checkbox of a switcher's layouts. */
  function todosBox(editor: Editor, field: string): HTMLInputElement | null {
    return editor.shadowRoot!.querySelector<HTMLInputElement>(
      `.qualifier[data-field="${field}"] input[value="todos"]`,
    );
  }

  /** A hint line by its key. */
  function hint(editor: Editor, key: string): HTMLElement | null {
    return editor.shadowRoot!.querySelector<HTMLElement>(`[data-hint="${key}"]`);
  }

  /** Presses one of the editor's own controls by its `data-focus`, and waits for the move. */
  async function press(editor: Editor, focus: string): Promise<void> {
    const control = editor.shadowRoot!.querySelector<HTMLElement>(
      `[data-focus="${CSS.escape(focus)}"]`,
    );
    if (control === null) throw new Error(`No control ${focus}`);
    control.click();
    await editor.updateComplete;
    await editor.updateComplete;
  }

  /** The open page's title. */
  function title(editor: Editor): string | undefined {
    return editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim();
  }

  it('shows the card’s To-do checkbox unchecked, and checking it offers the view on the card too', async () => {
    const switcherOn = { toolbar: { view_switcher: true } };
    // The control: offered on the card, it is a checkbox like any other.
    const plain = await mountEditor(mixed(switcherOn));
    await goPage(plain, 'start');
    expect(todosBox(plain, SWITCHER_LAYOUTS_FIELD)?.getAttribute('aria-disabled')).toBeNull();
    plain.remove();

    const editor = await mountEditor(mixed({ ...switcherOn, ...fullSizeOnly }));
    await goPage(editor, 'start');
    const box = todosBox(editor, SWITCHER_LAYOUTS_FIELD)!;
    expect([
      box.checked,
      box.getAttribute('aria-disabled'),
      box.getAttribute('aria-label'),
    ]).toEqual([false, null, null]);
    box.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).not.toHaveProperty('todos.view_in');
    expect(todosBox(editor, SWITCHER_LAYOUTS_FIELD)!.checked).toBe(true);
    // Unchecking it leaves full size alone, which then alone offers the view.
    todosBox(editor, SWITCHER_LAYOUTS_FIELD)!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).toMatchObject({ todos: { view_in: 'full_size' } });
    editor.remove();
  });

  it('draws Offered On on Full-Size Settings as To-do View, opening it at home', async () => {
    const row = (editor: Editor) =>
      editor.shadowRoot!.querySelector<HTMLElement>(
        '.page-group[data-heading="heading_toolbar"] [data-reference="card:todos.view_in"]',
      );
    const editor = await mountEditor(mixed({ ...fullSizeOnly, ...tap }));
    await goPage(editor, 'full_size');
    const reference = row(editor)!;
    expect(reference.textContent?.replace(/\s+/g, ' ')).toContain('To-do View');
    expect(reference.textContent).toContain('Full Size Only');
    expect(reference.textContent).toContain('Whole Card · To-do');
    (reference.querySelector<HTMLElement>('button') ?? reference).click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(title(editor)).toBe('To-do');
    editor.remove();

    // A card with lists alone is its To-dos view, so the setting is not offered there at all.
    const alone = await mountEditor({ entities: [], todo_lists: ['todo.chores'], ...tap });
    await goPage(alone, 'full_size');
    expect(row(alone)).toBeNull();
    alone.remove();
  });

  it('leads from To-do View to Full-Size Settings while full size alone offers the view', async () => {
    const link = '[data-focus="xlink:full_size:todos"]';
    // The controls: offered on the card too, and offered full size by a card nothing opens.
    for (const raw of [mixed(tap), mixed(fullSizeOnly)]) {
      const control = await mountEditor(raw);
      await goPage(control, 'todos');
      expect(control.shadowRoot!.querySelector(link)).toBeNull();
      control.remove();
    }
    const editor = await mountEditor(mixed({ ...fullSizeOnly, ...tap }));
    await goPage(editor, 'todos');
    expect(
      editor.shadowRoot!.querySelector(link)?.closest('.page-group')?.getAttribute('data-heading'),
    ).toBe('heading.todos_view');
    await press(editor, 'xlink:full_size:todos');
    expect(title(editor)).toBe('Full-Size Settings');
    editor.remove();
  });

  it('says so where nothing opens the card full size, with the settings that would', async () => {
    // The control: a tap that opens it leaves the view offered there.
    const opened = await mountEditor(mixed({ ...fullSizeOnly, ...tap }));
    expect(hint(opened, 'full-size-unopened')).toBeNull();
    opened.remove();

    const editor = await mountEditor(mixed(fullSizeOnly));
    // Under the To-do Lists block, and on the To-dos page.
    expect(hint(editor, 'full-size-unopened')?.textContent).toContain('nothing opens the card');
    expect(
      [...hint(editor, 'full-size-unopened')!.querySelectorAll('button')].map((each) =>
        each.textContent?.trim(),
      ),
    ).toEqual(['Card Tap Action', 'Open Full Size Button']);
    await goPage(editor, 'todos');
    expect(hint(editor, 'full-size-unopened')).not.toBeNull();
    await press(editor, 'full-size-opener:actions:tap_action:page');
    expect(title(editor)).toBe('Taps & Refresh');
    editor.remove();

    // With the toolbar hidden, the card's tap is the one way left.
    const hidden = await mountEditor(mixed({ ...fullSizeOnly, toolbar: { show: false } }));
    expect(
      [...hint(hidden, 'full-size-unopened')!.querySelectorAll('button')].map((each) =>
        each.textContent?.trim(),
      ),
    ).toEqual(['Card Tap Action']);
    hidden.remove();
  });

  it('says the view is offered nowhere where the full-size switcher leaves it out too', async () => {
    const overlay = (list: string[]) => ({ overlay: { toolbar: { view_switcher_layouts: list } } });
    // The control: a full-size list naming To-dos offers the view there.
    const offered = await mountEditor(
      mixed({ ...fullSizeOnly, ...tap, ...overlay(['grid', 'todos']) }),
    );
    expect(hint(offered, 'not-in-switcher')).toBeNull();
    offered.remove();

    const raw = mixed({ ...fullSizeOnly, ...tap, ...overlay(['grid', 'month']) });
    const editor = await mountEditor(raw);
    await goPage(editor, 'todos');
    expect(hint(editor, 'not-in-switcher')?.textContent).toContain(
      'To-do isn’t in the layout switcher',
    );
    // Offered On for full size alone puts it into that switcher's list.
    await changeField(editor, 'card:todos.view_in', 'full_size');
    expect(lastConfig(editor)?.overlay).toEqual({
      toolbar: { view_switcher_layouts: ['grid', 'month', 'todos'] },
    });
    expect(hint(editor, 'not-in-switcher')).toBeNull();
    // One step: Undo takes it back whole.
    await press(editor, 'undo');
    expect(lastConfig(editor)?.overlay).toEqual(raw.overlay);
    editor.remove();
  });
});
