/**
 * `src/config/todo-config.ts`: which lists a configuration names, what its `todos:` block
 * resolves to, and the setup every to-do reader takes them from (spec §2.2, §8.1).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import {
  NO_TODOS,
  filterableIds,
  resolveTodoSetup,
  sidebarWidthLimit,
  todoListIds,
} from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import {
  TODO_DEFAULTS,
  TODO_SORT_ORDERS,
  normalizeTodoLists,
  resolveTodos,
} from '../src/todos/config';
import * as Logger from '../src/utils/logger';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** Where the lazy module's warnings go here. */
const warn = vi.fn();

afterEach(() => {
  vi.mocked(Logger.warn).mockClear();
  warn.mockClear();
});

/** A configuration as `setConfig` merges it. */
function merged(raw: Record<string, unknown>): Types.Config {
  return Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
    raw,
  ) as unknown as Types.Config;
}

const setupOf = (raw: Record<string, unknown>) => resolveTodoSetup(raw, merged(raw));

describe('normalizeTodoLists', () => {
  it.each([
    ['absent', undefined],
    ['null', null],
    ['empty', []],
    ['a calendar id', ['calendar.family']],
    ['an entry naming nothing', [{ name: 'x' }]],
    ['an id with capitals', ['todo.Chores']],
    ['a number', [7]],
  ])('reads %s as no list', (_name, value) => {
    expect(normalizeTodoLists(value, warn)).toEqual([]);
  });

  it('reads a single string as one list, and the object form as written', () => {
    expect(normalizeTodoLists('todo.chores')).toEqual([
      { entity: 'todo.chores', name: undefined, color: undefined, show_in_calendar: true },
    ]);
    expect(
      normalizeTodoLists([
        { entity: 'todo.groceries', name: 'Groceries', color: 'teal', show_in_calendar: false },
      ]),
    ).toEqual([
      { entity: 'todo.groceries', name: 'Groceries', color: 'teal', show_in_calendar: false },
    ]);
  });

  it('reads visibility as a calendar entry’s: a list, one condition a list of one, empty none (671)', () => {
    const user = { condition: 'user', users: ['u-ben'] };
    expect(
      normalizeTodoLists([
        { entity: 'todo.a', visibility: [user] },
        { entity: 'todo.b', visibility: user },
        { entity: 'todo.c', visibility: [] },
      ]).map((list) => list.visibility),
    ).toEqual([[user], [user], undefined]);
  });

  it('keeps the first of a repeated list and the order written', () => {
    expect(
      normalizeTodoLists(['todo.ben', { entity: 'todo.anna', name: 'Anna' }, 'todo.ben']).map(
        (list) => list.entity,
      ),
    ).toEqual(['todo.ben', 'todo.anna']);
  });

  it('reads a member of the wrong type as its default, with a warning', () => {
    expect(
      normalizeTodoLists(
        [{ entity: 'todo.anna', name: '  ', color: 3, show_in_calendar: 'no' }],
        warn,
      ),
    ).toEqual([{ entity: 'todo.anna', name: undefined, color: undefined, show_in_calendar: true }]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('reads hide_when_empty as true alone, anything but a boolean with a warning (#1365)', () => {
    const read = normalizeTodoLists(
      [
        { entity: 'todo.a', hide_when_empty: true },
        { entity: 'todo.b', hide_when_empty: false },
        { entity: 'todo.c', hide_when_empty: 'yes' },
        'todo.d',
      ],
      warn,
    );
    expect(read.map((list) => list.hide_when_empty)).toEqual([
      true,
      undefined,
      undefined,
      undefined,
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('warns about an entry it drops, or a value that is no list, and is silent when asked', () => {
    normalizeTodoLists(['calendar.family', { entity: 'todo.anna' }], warn);
    normalizeTodoLists({ entity: 'todo.anna' }, warn);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(normalizeTodoLists(['calendar.family', { name: 'x', color: 1 }])).toEqual([]);
  });
});

describe('TODO_SORT_ORDERS', () => {
  it('lists the orders as due date, alphabetical, then custom', () => {
    expect([...TODO_SORT_ORDERS]).toEqual(['due_date', 'alphabetical', 'custom']);
  });
});

describe('resolveTodos', () => {
  it('reads an absent block as the defaults, silently', () => {
    expect(resolveTodos(undefined, warn)).toEqual({
      show_completed: true,
      default_sort: 'due_date',
      show_notes: true,
      all_min_rows: 5,
      sidebar: 'auto',
      sidebar_mode: 'lists',
      sidebar_list_switcher: false,
      sidebar_min_rows: 1,
      sidebar_width: undefined,
      sidebar_density: 'default',
      sidebar_list_name_font_size: undefined,
      sidebar_list_name_color: undefined,
      sidebar_todo_font_size: undefined,
      sidebar_todo_color: undefined,
      sidebar_secondary_font_size: undefined,
      sidebar_secondary_color: undefined,
      sidebar_row_height: undefined,
      allow_edit: true,
      allow_delete: true,
      view_in: 'card',
      assignees: true,
      // Unset, priority follows assigning (todos/model.ts).
      priority: undefined,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps what is written where it is valid, silently', () => {
    const written = {
      show_completed: false,
      default_sort: 'custom',
      show_notes: false,
      all_min_rows: 3,
      sidebar: 'closed',
      sidebar_mode: 'today',
      sidebar_list_switcher: true,
      sidebar_min_rows: 5,
      sidebar_width: 340,
      sidebar_density: 'compact',
      sidebar_list_name_font_size: '1.1em',
      sidebar_list_name_color: 'var(--primary-color)',
      sidebar_todo_font_size: '0.95rem',
      sidebar_todo_color: '#336699',
      sidebar_secondary_font_size: '11px',
      sidebar_secondary_color: 'rgb(90, 90, 90)',
      sidebar_row_height: '2.25em',
      allow_edit: false,
      allow_delete: false,
      view_in: 'full_size',
      assignees: false,
      priority: true,
    };
    expect(resolveTodos(written, warn)).toEqual(written);
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads a length written as a bare number as pixels, silently, as the card reads its own', () => {
    const read = resolveTodos(
      { sidebar_todo_font_size: 13, sidebar_row_height: '30', sidebar_list_name_font_size: ' 15 ' },
      warn,
    );
    expect([
      read.sidebar_todo_font_size,
      read.sidebar_row_height,
      read.sidebar_list_name_font_size,
    ]).toEqual(['13px', '30px', '15px']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads a style that is no one CSS value, or an unknown density, as unset, with a warning', () => {
    const read = resolveTodos(
      {
        sidebar_density: 'tight',
        sidebar_todo_color: 3,
        sidebar_secondary_color: '',
        sidebar_row_height: Number.NaN,
        sidebar_list_name_color: ['red'],
        sidebar_todo_font_size: '1em; display: none',
      },
      warn,
    );
    expect(read.sidebar_density).toBe('default');
    expect(read.sidebar_todo_color).toBeUndefined();
    expect(read.sidebar_secondary_color).toBeUndefined();
    expect(read.sidebar_row_height).toBeUndefined();
    expect(read.sidebar_list_name_color).toBeUndefined();
    expect(read.sidebar_todo_font_size).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(6);
  });

  it.each([
    [7.9, 7],
    [0, 1],
    [14, 10],
    [-3, 1],
    ['3', 1],
    [Number.NaN, 1],
  ])('reads sidebar_min_rows %s as %s, with a warning where it changes', (value, read) => {
    expect(resolveTodos({ sidebar_min_rows: value }, warn).sidebar_min_rows).toBe(read);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [3.7, 3],
    [0, 1],
    [14, 10],
    ['3', 5],
    [Number.NaN, 5],
  ])('reads all_min_rows %s as %s, with a warning where it changes (#1352)', (value, read) => {
    expect(resolveTodos({ all_min_rows: value }, warn).all_min_rows).toBe(read);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [350.9, 350],
    [179, 180],
    [500, 440],
    ['350px', undefined],
    [Number.NaN, undefined],
  ])('normalizes sidebar_width %s the same on both sides of the lazy boundary', (value, read) => {
    const todos = { sidebar_width: value };
    expect(resolveTodos(todos, warn).sidebar_width).toBe(read);
    expect(
      setupOf({ entities: ['calendar.anna'], todo_lists: ['todo.chores'], todos }).sidebarWidth,
    ).toBe(read);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('accepts a hand-set width below the Automatic range without warning', () => {
    const todos = { sidebar_width: 180 };
    expect(resolveTodos(todos, warn).sidebar_width).toBe(180);
    expect(
      setupOf({ entities: ['calendar.anna'], todo_lists: ['todo.chores'], todos }).sidebarWidth,
    ).toBe(180);
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads a malformed lock as on, with a warning, so a wall card never looks locked', () => {
    const read = resolveTodos({ allow_edit: 'no', allow_delete: 0 }, warn);
    expect([read.allow_edit, read.allow_delete]).toEqual([true, true]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('reads an unknown sidebar or mode as its default, with a warning', () => {
    const read = resolveTodos({ sidebar: 'wide', sidebar_mode: 'week', show_completed: 1 }, warn);
    expect([read.sidebar, read.sidebar_mode, read.show_completed]).toEqual(['auto', 'lists', true]);
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('ignores a block that is no block', () => {
    expect(resolveTodos(['open'])).toEqual(TODO_DEFAULTS.todos);
  });
});

describe('resolveTodoSetup', () => {
  it.each([
    ['no key', {}],
    ['todo_lists: []', { todo_lists: [] }],
    ['todo_lists: null', { todo_lists: null }],
    ['a calendar id', { todo_lists: ['calendar.family'] }],
    ['a nameless entry', { todo_lists: [{ name: 'x' }] }],
    ['a todos: block', { todos: { sidebar: 'open', sidebar_mode: 'today', allow_edit: false } }],
    ['a sidebar width', { todos: { sidebar_width: 340 } }],
    ['toolbar.todos', { toolbar: { show: true, todos: true } }],
    ['the overlay’s lists', { overlay: { todo_lists: ['todo.chores'] } }],
    ['view: todos', { view: 'todos' }],
    ['a switcher naming todos', { toolbar: { view_switcher_layouts: ['list', 'todos'] } }],
  ])('gives a card without lists the frozen no-list setup, silently: %s', (_name, raw) => {
    const setup = setupOf({ entities: ['calendar.anna'], ...raw });
    expect(setup).toBe(NO_TODOS);
    expect(Object.isFrozen(setup)).toBe(true);
    expect(Logger.warn).not.toHaveBeenCalled();
  });

  describe('the sidebar width limits without day columns', () => {
    it('preserves each pane’s physical minimum before applying the percentage and absolute caps', () => {
      expect(sidebarWidthLimit(720, 'list')).toBe(280);
      expect(sidebarWidthLimit(720, 'month')).toBe(312);
      expect(sidebarWidthLimit(720, 'todos')).toBe(312);
      expect(sidebarWidthLimit(760, 'todos')).toBe(342);
      expect(sidebarWidthLimit(1040, 'month')).toBe(440);
    });
  });

  /** What authors write in `todo_lists`, valid and not. */
  const LIST_VALUES: ReadonlyArray<unknown> = [
    undefined,
    null,
    [],
    'todo.chores',
    'calendar.family',
    { entity: 'todo.chores' },
    7,
    ['todo.ben', { entity: 'todo.anna', name: 'Anna' }, 'todo.ben', 'todo.Chores'],
    [{ name: 'x' }, { entity: 'todo.anna', color: 3, show_in_calendar: 'no' }, 'calendar.x'],
    [null, ['todo.nested'], { entity: ['todo.array'] }, 'todo.a_b_9'],
  ];

  it.each(LIST_VALUES.map((value) => [JSON.stringify(value), value]))(
    'finds the same lists before todos.js as the full normalizer after it: %s',
    (_name, value) => {
      expect(todoListIds(value)).toEqual(normalizeTodoLists(value).map((list) => list.entity));
    },
  );

  it('reads how the sidebar starts, and its mode, reading a typo as the default', () => {
    const lists = { entities: ['calendar.anna'], todo_lists: ['todo.chores'] };
    expect(setupOf(lists)).toMatchObject({ sidebar: 'auto', sidebarMode: 'lists' });
    expect(setupOf({ ...lists, todos: { sidebar: 'open', sidebar_mode: 'today' } })).toMatchObject({
      sidebar: 'open',
      sidebarMode: 'today',
    });
    expect(setupOf({ ...lists, todos: { sidebar: 'closed' } }).sidebar).toBe('closed');
    expect(setupOf({ ...lists, todos: { sidebar: 'wide', sidebar_mode: 'week' } })).toMatchObject({
      sidebar: 'auto',
      sidebarMode: 'lists',
    });
    expect(Logger.warn).not.toHaveBeenCalled();
  });

  it('tells a mixed card from a to-do-only one by its calendars alone', () => {
    expect(setupOf({ entities: ['calendar.anna'], todo_lists: ['todo.chores'] }).kind).toBe(
      'mixed',
    );
    expect(setupOf({ todo_lists: ['todo.chores'] }).kind).toBe('todo-only');
    expect(setupOf({ entities: [], todo_lists: ['todo.chores'] }).kind).toBe('todo-only');
  });

  /** Spec §8.1's table, on a mixed card. */
  it.each([
    ['no list written', {}, { reachable: true, startsOnTodos: false, returnLayout: 'list' }],
    [
      'a list naming todos',
      { toolbar: { view_switcher_layouts: ['list', 'todos'] } },
      { reachable: true, startsOnTodos: false, returnLayout: 'list' },
    ],
    [
      'a list without todos: calendar-only',
      { view: 'month', toolbar: { view_switcher_layouts: ['list', 'grid', 'month'] } },
      { reachable: false, startsOnTodos: false, returnLayout: 'month' },
    ],
    [
      'view: todos beside a list without todos, Month written first',
      { view: 'todos', toolbar: { view_switcher_layouts: ['month', 'list'] } },
      { reachable: true, startsOnTodos: true, returnLayout: 'month' },
    ],
    [
      'view: todos beside a list naming no layout',
      { view: 'todos', toolbar: { view_switcher_layouts: ['todos', 'agenda'] } },
      { reachable: true, startsOnTodos: true, returnLayout: 'list' },
    ],
    [
      'an empty list: authored, calendar-only',
      { toolbar: { view_switcher_layouts: [] } },
      { reachable: false, startsOnTodos: false, returnLayout: 'list' },
    ],
    [
      'a list of the wrong kind reads as not written',
      { toolbar: { view_switcher_layouts: 'list' } },
      { reachable: true, startsOnTodos: false, returnLayout: 'list' },
    ],
  ])('%s', (_name, raw, expected) => {
    const setup = setupOf({ entities: ['calendar.anna'], todo_lists: ['todo.chores'], ...raw });
    expect({
      reachable: setup.reachable,
      startsOnTodos: setup.startsOnTodos,
      returnLayout: setup.returnLayout,
    }).toEqual(expected);
  });

  it('lists the ids, in the order written, each once', () => {
    expect(
      setupOf({ todo_lists: ['todo.ben', { entity: 'todo.anna' }, 'todo.ben', 'calendar.x'] })
        .lists,
    ).toEqual(['todo.ben', 'todo.anna']);
  });

  it('keeps the written list as written, members it cannot draw and order included', () => {
    const setup = setupOf({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
      toolbar: { view_switcher_layouts: ['month', 'agenda', 'todos'] },
    });
    expect(setup.rawSwitcher).toEqual(['month', 'agenda', 'todos']);
    expect(setupOf({ todo_lists: ['todo.chores'] }).rawSwitcher).toBeUndefined();
  });

  it('reaches the To-dos view on a to-do-only card whatever its switcher says', () => {
    const setup = setupOf({
      todo_lists: ['todo.chores'],
      toolbar: { view_switcher_layouts: ['list'] },
    });
    expect(setup.reachable).toBe(true);
    expect(setup.startsOnTodos).toBe(false);
  });

  it('gives the overlay’s card its opener’s setup, and none without one', () => {
    const opener = setupOf({ entities: ['calendar.anna'], todo_lists: ['todo.chores'] });
    const raw = { entities: ['calendar.anna'], todo_lists: ['todo.ben'] };
    expect(resolveTodoSetup(raw, merged(raw), {})).toBe(NO_TODOS);
    expect(
      resolveTodoSetup(raw, merged(raw), {
        todos: {
          setup: opener,
          openerCardId: 'card-1',
          surface: 'calendar',
          destination: 'all',
          sidebarOpen: false,
          sidebarMode: 'lists',
          addMode: 'event',
          hiddenLists: [],
        },
      }),
    ).toBe(opener);
  });
});

describe('filterableIds', () => {
  it('lists the calendars, then every configured list', () => {
    const setup = setupOf({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores', { entity: 'todo.groceries', show_in_calendar: false }],
    });
    expect(filterableIds(['calendar.anna', 'calendar.ben'], setup)).toEqual([
      'calendar.anna',
      'calendar.ben',
      'todo.chores',
      'todo.groceries',
    ]);
    expect(filterableIds(['calendar.anna'], NO_TODOS)).toEqual(['calendar.anna']);
  });

  it('offers a list also named among the calendars once, as a list', () => {
    const setup = setupOf({
      entities: ['calendar.anna', 'todo.chores'],
      todo_lists: ['todo.chores'],
    });
    expect(filterableIds(['calendar.anna', 'todo.chores'], setup)).toEqual([
      'calendar.anna',
      'todo.chores',
    ]);
    // Without lists, a `todo.*` among the calendars stays a calendar of the filter's.
    expect(filterableIds(['calendar.anna', 'todo.chores'], NO_TODOS)).toEqual([
      'calendar.anna',
      'todo.chores',
    ]);
  });
});

describe('the defaults', () => {
  it('stay out of DEFAULT_CONFIG, so a card without lists merges what it always did', () => {
    expect(Object.keys(Config.DEFAULT_CONFIG)).not.toContain('todo_lists');
    expect(Object.keys(Config.DEFAULT_CONFIG)).not.toContain('todos');
    expect(Object.keys(Config.DEFAULT_CONFIG.toolbar ?? {})).not.toContain('todos');
  });

  it('read the toolbar’s sidebar button as on, unless written off', () => {
    expect(TODO_DEFAULTS.toolbar.todos).toBe(true);
    expect(Config.resolveToolbar({ toolbar: {} }).todos).toBe(true);
    expect(Config.resolveToolbar({ toolbar: { todos: false } }).todos).toBe(false);
    expect(Config.resolveToolbar({ toolbar: { todos: 'no' as never } }).todos).toBe(true);
  });
});

describe('the card reading its to-do lists', () => {
  interface Card extends HTMLElement {
    setConfig(config: Record<string, unknown>): void;
    readonly config: Types.Config;
    readonly requestedView: Types.EffectiveView;
  }

  const card = (config: Record<string, unknown>): Card => {
    const element = document.createElement('calendar-card-pro-dev') as Card;
    element.setConfig({ type: 'custom:calendar-card-pro', ...config });
    return element;
  };

  it('starts view: todos on a card with lists over the first layout its switcher names', async () => {
    await import('../src/calendar-card-pro');
    const element = card({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
      view: 'todos',
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    });
    expect(element.config.view).toBe('month');
    expect(element.requestedView).toBe('month');
  });

  it('reads view: todos on a card without lists as any unknown layout, with the same warning', async () => {
    await import('../src/calendar-card-pro');
    const element = card({ entities: ['calendar.anna'], view: 'todos' });
    expect(element.requestedView).toBe('list');
  });

  it('reports todos in the switcher list only on a card without lists, as it always did', async () => {
    await import('../src/calendar-card-pro');
    const toolbar = { show: true, view_switcher_layouts: ['list', 'todos', 'agenda'] };
    const { reportConfig } = await import('../src/config/v8/report');
    const Card = customElements.get('calendar-card-pro-dev') as unknown as {
      loadEditorFile(): Promise<object>;
    };
    vi.spyOn(Card, 'loadEditorFile').mockResolvedValue({
      EDITOR_VERSION: Constants.VERSION.CURRENT,
      reportConfig,
    });
    // As once the card has drawn, for somebody who asked for warnings.
    const drawn = async (config: Record<string, unknown>) => {
      (card(config) as unknown as { _report?: () => void })._report!();
      await new Promise((done) => setTimeout(done));
    };
    await drawn({ entities: ['calendar.anna'], todo_lists: ['todo.chores'], toolbar });
    const withLists = vi.mocked(Logger.warn).mock.calls.map(([message]) => message);
    expect(withLists.some((message) => /todos/.test(message))).toBe(false);
    expect(withLists.some((message) => /"agenda"/.test(message))).toBe(true);

    vi.mocked(Logger.warn).mockClear();
    await drawn({ entities: ['calendar.anna'], toolbar });
    const without = vi.mocked(Logger.warn).mock.calls.map(([message]) => message);
    expect(without.filter((message) => /names none: "todos"/.test(message))).toHaveLength(1);

    // The same for v8's own list, which names To-dos on any card.
    vi.mocked(Logger.warn).mockClear();
    await drawn({ entities: undefined, profiles: [], views: ['agenda', 'todos', 'list'] });
    const inV8 = vi.mocked(Logger.warn).mock.calls.map(([message]) => message);
    expect(inV8.filter((message) => /left out of views/.test(message))).toHaveLength(1);
    expect(inV8.some((message) => /names none: "list"/.test(message))).toBe(true);
  });
});
