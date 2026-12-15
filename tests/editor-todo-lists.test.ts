/**
 * The editor's to-do lists (spec §18.1, §18.2, §18.5, §18.6): Add To-do List beside Add Calendar,
 * the To-do Lists block with its rows, drag and ⋮, a list's own page written through its keyed
 * owner, the last list's removal returning the editor to one without lists, and the hints a card
 * with lists can need. Read off the mounted editor, as a user meets it.
 *
 * Every name is invented.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  changeField,
  chooseResult,
  fakeHass,
  goOverview,
  goPage,
  lastConfig,
  mountEditor,
  reportsOf,
  resultRows,
  searchFor,
} from './helpers/editor-host';
import { serializeDocument } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { editorEntityIds } from '../src/rendering/editor/hass-key';
import { walkSchema } from '../src/rendering/editor/panels';
import { buildTodoListSchema, todoListConfigKeys } from '../src/rendering/editor/schemas/todo-list';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import * as TodoList from '../src/rendering/editor/todo-list';
import * as PickView from '../src/rendering/editor/views/pick';
import { listLabel, normalizeTodoLists, resolveLinks } from '../src/todos/config';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

afterEach(() => document.body.replaceChildren());

const V = Config.CURRENT_CONFIG_VERSION;

/** A list's state as Home Assistant reports it. */
function list(name: string, features: number, state = '2'): Record<string, unknown> {
  return { state, attributes: { friendly_name: name, supported_features: features } };
}

/** Home Assistant with Anna's and Ben's calendars and three lists. */
function hass(extra: Record<string, unknown> = {}): Types.Hass {
  return fakeHass({
    states: {
      'calendar.anna': { state: 'off', attributes: { friendly_name: 'Anna' } },
      'calendar.ben': { state: 'off', attributes: { friendly_name: 'Ben' } },
      'todo.chores': list('Chores', 1 | 2 | 4 | 16 | 32 | 64),
      'todo.groceries': list('Groceries', 1 | 2 | 4),
      'todo.inbox': list('Inbox', 1),
    },
    ...extra,
  });
}

/** A card with Anna's calendar, beside the options given. */
function card(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { config_version: V, entities: ['calendar.anna'], ...extra };
}

/** One of the editor's own controls, by its `data-focus`. */
function control(editor: Editor, focus: string): HTMLElement | null {
  return editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focus)}"]`);
}

/** Presses a control by its `data-focus`. */
async function press(editor: Editor, focus: string): Promise<void> {
  const element = control(editor, focus);
  if (!element) throw new Error(`No control ${focus}`);
  element.click();
  await editor.updateComplete;
}

/** The To-do Lists block's rows, as `title | summary`. */
function rows(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-todo-row]')].map((row) => {
    const title = row.querySelector('.cal-title')?.textContent?.trim() ?? '';
    const summary = row.querySelector('.cal-summary')?.textContent?.trim();
    return summary ? `${title} | ${summary}` : title;
  });
}

/** The overview's blocks, by their `data-heading`, in order. */
function blocks(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll<HTMLElement>('.overview > section[data-heading]')]
    .map((block) => block.dataset.heading!)
    .filter(Boolean);
}

/** Picks a list in Add To-do List's picker and presses Add. */
async function addList(editor: Editor, entity: string): Promise<void> {
  await press(editor, 'add-todo-list');
  const form = editor.shadowRoot!.querySelector('[data-focus="add-picker"] ha-form')!;
  form.dispatchEvent(
    new CustomEvent('value-changed', { detail: { value: { pick: entity } }, bubbles: true }),
  );
  await editor.updateComplete;
  await press(editor, 'add-confirm');
}

/** The written `todo_lists`. */
function written(editor: Editor): unknown {
  return lastConfig(editor)?.todo_lists;
}

/** Sends a list field's form a change, as Home Assistant's form does. */
async function changeList(editor: Editor, field: string, value: unknown): Promise<void> {
  // A color is the editor's own control, which the harness drives as a user would.
  const wrapper = editor.shadowRoot!.querySelector(`[data-field="todo_list:${field}"]`);
  if (wrapper?.classList.contains('color-field')) {
    await changeField(editor, `todo_list:${field}`, value);
    return;
  }
  const form = editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
    `[data-field="todo_list:${field}"] ha-form`,
  )!;
  form.dispatchEvent(
    new CustomEvent('value-changed', {
      detail: { value: { ...form.data, [field]: value } },
      bubbles: true,
    }),
  );
  await editor.updateComplete;
}

/** Undo, from the open place's head. */
async function undo(editor: Editor): Promise<void> {
  await press(editor, 'undo');
}

describe('Add To-do List', () => {
  it('sits beside Add Calendar on a card without lists, and opens Add with its picker of calendars and lists', async () => {
    const editor = await mountEditor(card(), { hass: hass() });
    const button = control(editor, 'add-todo-list')!;
    expect(button.textContent?.trim()).toBe('Add To-do List');
    expect(button.classList.contains('add-action')).toBe(true);
    expect(button.previousElementSibling?.getAttribute('data-focus')).toBe('add-calendar');
    expect(button.closest('[data-heading="calendars"]')).not.toBeNull();
    await press(editor, 'add-todo-list');
    const form = editor.shadowRoot!.querySelector<HTMLElement & { schema: unknown }>(
      '[data-focus="add-picker"] ha-form',
    )!;
    expect(form.schema).toEqual([
      {
        name: 'pick',
        selector: { entity: { filter: { domain: ['calendar', 'todo'] }, exclude_entities: [] } },
      },
    ]);
    expect(control(editor, 'add-confirm')?.hasAttribute('disabled')).toBe(true);
    await press(editor, 'add-cancel');
    expect(control(editor, 'add-todo-list')).not.toBeNull();
  });

  it('closes Add To-do List on Escape, focus back on its button, and the dialog stays open', async () => {
    const editor = await mountEditor(card(), { hass: hass() });
    await press(editor, 'add-todo-list');
    const picker = control(editor, 'add-picker')!;
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    // Home Assistant's dialog listens beyond the editor: an Escape the editor takes stops here.
    let reached = false;
    const beyond = () => (reached = true);
    document.addEventListener('keydown', beyond);
    picker.dispatchEvent(escape);
    document.removeEventListener('keydown', beyond);
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    await editor.updateComplete;
    expect([reached, escape.defaultPrevented, control(editor, 'add-picker')]).toEqual([
      false,
      true,
      null,
    ]);
    expect(editor.shadowRoot!.activeElement).toBe(control(editor, 'add-todo-list'));
  });

  it('writes the first list, the switcher’s To-dos with it, as one step, and opens its page', async () => {
    const editor = await mountEditor(
      card({ toolbar: { show: true, view_switcher_layouts: ['list', 'month'] } }),
      { hass: hass() },
    );
    await addList(editor, 'todo.chores');
    expect(lastConfig(editor)).toMatchObject({
      todo_lists: ['todo.chores'],
      toolbar: { show: true, view_switcher_layouts: ['list', 'month', 'todos'] },
    });
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe('Chores');
    await undo(editor);
    expect(lastConfig(editor)).toEqual(
      card({ toolbar: { show: true, view_switcher_layouts: ['list', 'month'] } }),
    );
  });

  it('moves to the foot of the To-do Lists block once a list exists, and leaves later lists’ switcher alone', async () => {
    const editor = await mountEditor(
      card({
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    const calendars = editor.shadowRoot!.querySelector('[data-heading="calendars"]')!;
    expect(calendars.querySelector('[data-focus="add-todo-list"]')).toBeNull();
    const block = editor.shadowRoot!.querySelector('[data-heading="todo_lists"]')!;
    expect(block.lastElementChild?.getAttribute('data-focus')).toBe('add-todo-list');
    await addList(editor, 'todo.groceries');
    expect(lastConfig(editor)).toMatchObject({
      todo_lists: ['todo.chores', 'todo.groceries'],
      toolbar: { view_switcher_layouts: ['list', 'month'] },
    });
    // The picker keeps offering the lists already on the card, which Add can put under someone;
    // it leaves out only what Add holds.
    await press(editor, 'back-top');
    await press(editor, 'add-todo-list');
    const form = editor.shadowRoot!.querySelector<HTMLElement & { schema: unknown }>(
      '[data-focus="add-picker"] ha-form',
    )!;
    expect(JSON.stringify(form.schema)).toContain('"exclude_entities":[]');
  });

  it('says a list already on the card is there, and opens it, where the picker offers it', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(editor, 'add-todo-list');
    const form = editor.shadowRoot!.querySelector('[data-focus="add-picker"] ha-form')!;
    form.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { pick: 'todo.chores' } } }),
    );
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.add-calendar .page-line')?.textContent).toContain(
      'Chores is already on the card.',
    );
    expect(control(editor, 'add-confirm')?.hasAttribute('disabled')).toBe(true);
    await press(editor, 'add-open');
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe('Chores');
  });
});

describe('the To-do Lists block', () => {
  it('lists each list under Calendars, saying whether it shows on calendar days', async () => {
    const editor = await mountEditor(
      card({
        todo_lists: ['todo.chores', { entity: 'todo.groceries', show_in_calendar: false }],
      }),
      { hass: hass() },
    );
    expect(blocks(editor).slice(0, 2)).toEqual(['calendars', 'todo_lists']);
    expect(rows(editor)).toEqual(['Chores | On calendar days', 'Groceries | Not on calendar days']);
    // Each row has the calendar rows' parts: a handle, a dot, a chevron and ⋮.
    const row = editor.shadowRoot!.querySelector('[data-todo-row]')!;
    expect(row.querySelector('.drag-handle')?.getAttribute('data-focus')).toBe(
      'handle:todo:todo.chores',
    );
    expect(row.querySelector('.cal-dot')?.getAttribute('style')).toContain('--purple-color');
    expect(row.querySelector('.row-more')).not.toBeNull();
  });

  it('says a list Home Assistant has lost or cannot reach, as a calendar row does', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.gone'] }), {
      hass: hass({
        states: {
          'calendar.anna': { state: 'off', attributes: {} },
          'todo.chores': list('Chores', 7, 'unavailable'),
        },
      }),
    });
    expect(rows(editor)).toEqual([
      'Chores | Unavailable in Home Assistant',
      'todo.gone | Not found in Home Assistant',
    ]);
  });

  it('draws the lists first on a card without a calendar, and withholds Layouts', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores', 'todo.groceries'] },
      { hass: hass() },
    );
    expect(blocks(editor).slice(0, 3)).toEqual(['todo_lists', 'calendars', 'starting_layout']);
    // No line under the rows: there are no calendar days.
    expect(rows(editor)).toEqual(['Chores', 'Groceries']);
    const calendars = editor.shadowRoot!.querySelector('[data-heading="calendars"]')!;
    expect(calendars.querySelector('.cal-empty')).toBeNull();
    expect(calendars.querySelector('[data-focus="add-calendar"]')).not.toBeNull();
    const layouts = editor.shadowRoot!.querySelector('[data-heading="starting_layout"]')!;
    expect(layouts.querySelector('.hint')?.textContent?.trim()).toBe(
      'Layouts apply once the card has a calendar.',
    );
    expect(control(editor, 'nav:todos')?.closest('.layout-block')).toBe(layouts);
  });

  it('sends a search for what needs a calendar to the Calendars block, Starting Layout included', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores'] },
      { hass: hass() },
    );
    for (const [query, key, label] of [
      ['Show Completed To-dos', 'result:card:todos.show_completed', 'Show Completed To-dos'],
      ['Starting Layout', 'result:overview:starting_layout', 'Starting Layout'],
    ]) {
      await searchFor(editor, query);
      const found = resultRows(editor).find((row) => row.key === key);
      expect(found?.label, query).toBe(label);
      expect(found?.tag, query).toMatch(/calendar/i);
      await chooseResult(editor, key);
      // The overview's Calendars block, where Add Calendar is, not To-do Lists or a page.
      const at = editor.shadowRoot!.activeElement;
      expect(at?.closest('[data-heading="calendars"]'), query).not.toBeNull();
      expect(editor.shadowRoot!.querySelector('.page'), query).toBeNull();
      await searchFor(editor, '');
    }
  });

  it('finds a list’s own settings by name, opens them on its page, and sends a withheld one to what it waits on', async () => {
    const editor = await mountEditor(
      card({
        todo_lists: ['todo.chores', { entity: 'todo.groceries', label: 'person.anna' }],
      }),
      { hass: hass() },
    );
    await searchFor(editor, 'Show on Calendar Days');
    const rowsFor = (id: string) => resultRows(editor).filter((row) => row.id === id);
    expect(rowsFor('todo_list:show_in_calendar').map((row) => row.crumbs)).toEqual([
      'To-do Lists › Chores',
      'To-do Lists › Groceries',
    ]);
    await chooseResult(editor, 'result:todo_list:show_in_calendar:1');
    expect(editor.shadowRoot!.querySelector('[data-page="todo_list:1"]')).not.toBeNull();
    expect(
      editor.shadowRoot!.querySelector('.jump [data-field="todo_list:show_in_calendar"]'),
    ).not.toBeNull();

    // A list's picture is found as its own, beside any calendar's.
    await goOverview(editor);
    await searchFor(editor, 'picture');
    expect(rowsFor('todo_list:label_image_source').map((row) => row.crumbs)).toEqual([
      'To-do Lists › Groceries',
    ]);

    // A lane it stores waits on a layout drawing lanes, as its page says, and opens at its line.
    const laned = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', lane: 'Kids' }] }),
      { hass: hass() },
    );
    await searchFor(laned, 'Lane Name');
    const lane = resultRows(laned).find((row) => row.id === 'todo_list:lane')!;
    expect(lane.tag).toMatch(/^Not in Use/);
    await chooseResult(laned, lane.key);
    expect(laned.shadowRoot!.querySelector('[data-page="todo_list:0"]')).not.toBeNull();
    expect(laned.shadowRoot!.activeElement?.getAttribute('data-focus')).toBe(
      'reset:todo_list:lane',
    );

    // On a card with lists alone, what needs a calendar is sent to the Calendars block.
    const alone = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores'] },
      { hass: hass() },
    );
    await searchFor(alone, 'Show on Calendar Days');
    const wait = resultRows(alone).find((row) => row.id === 'todo_list:show_in_calendar')!;
    expect(wait.tag).toMatch(/calendar/i);
    await chooseResult(alone, wait.key);
    expect(alone.shadowRoot!.activeElement?.closest('[data-heading="calendars"]')).not.toBeNull();
  });

  it('keeps Belongs To gated in search on a card of lists alone, whatever the entry stores', async () => {
    for (const stored of [{ lane: 'Kids' }, { link_calendar: 'calendar.anna' }]) {
      const editor = await mountEditor(
        { config_version: V, entities: [], todo_lists: [{ entity: 'todo.chores', ...stored }] },
        { hass: hass() },
      );
      await searchFor(editor, 'Belongs To');
      const row = resultRows(editor).find((each) => each.id === 'todo_list:lane_mode')!;
      expect(row.tag, JSON.stringify(stored)).not.toMatch(/Not in Use/);
      expect(row.tag).toMatch(/calendar/i);
      await chooseResult(editor, row.key);
      expect(
        editor.shadowRoot!.activeElement?.closest('[data-heading="calendars"]'),
        JSON.stringify(stored),
      ).not.toBeNull();
    }
  });

  it('reorders by the keyboard grab and by Alt+Arrow, each one step, the page keeping its list', async () => {
    const editor = await mountEditor(
      card({ todo_lists: ['todo.chores', 'todo.groceries', 'todo.inbox'] }),
      { hass: hass() },
    );
    const handle = control(editor, 'handle:todo:todo.chores')!;
    const key = (code: string, extra: KeyboardEventInit = {}) =>
      handle.dispatchEvent(
        new KeyboardEvent('keydown', { key: code, bubbles: true, composed: true, ...extra }),
      );
    key(' ');
    await editor.updateComplete;
    key('ArrowDown');
    await editor.updateComplete;
    key(' ');
    await editor.updateComplete;
    expect(written(editor)).toEqual(['todo.groceries', 'todo.chores', 'todo.inbox']);
    // Alt+Arrow from the row moves it at once.
    control(editor, 'todo-row:2')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, composed: true }),
    );
    await editor.updateComplete;
    expect(written(editor)).toEqual(['todo.groceries', 'todo.inbox', 'todo.chores']);
    await undo(editor);
    expect(written(editor)).toEqual(['todo.groceries', 'todo.chores', 'todo.inbox']);
    // Inbox's page, opened from its row, is Inbox's after the moves.
    await press(editor, 'todo-row:2');
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe('Inbox');
  });

  it('moves a list named twice with its first entry, and keeps what names no list in place', () => {
    const state = {
      todo_lists: ['todo.chores', 7, 'todo.groceries', { entity: 'todo.chores', name: 'Old' }],
      keys: [10, 11, 12, 13],
    };
    expect(TodoList.moveList(state, 'todo.chores', 1)).toEqual({
      todo_lists: ['todo.groceries', 7, 'todo.chores', { entity: 'todo.chores', name: 'Old' }],
      keys: [12, 11, 10, 13],
    });
  });

  it('removes all entries for a list from its ⋮, keeping other entries and an Undo', async () => {
    const stored = ['todo.chores', 7, 'todo.groceries', { entity: 'todo.chores', name: 'Old' }];
    const editor = await mountEditor(card({ todo_lists: stored }), { hass: hass() });
    await press(editor, 'more:todo:0');
    await press(editor, 'strip:todo:0:remove');
    expect(written(editor)).toEqual([7, 'todo.groceries']);
    const bar = editor.shadowRoot!.querySelector('[data-heading="todo_lists"] [data-status-bar]');
    expect(bar?.textContent).toContain('Removed Chores');
    await press(editor, 'status-undo');
    expect(written(editor)).toEqual(stored);
  });
});

describe('removing the last list', () => {
  /**
   * The overview's blocks, one node to a line, from Calendars down: what a card draws, without the
   * search row above them, whose Undo names the session's last step. A style a later render set
   * reads with a space after its colon, which its first render does not write; that is Lit's, not
   * the card's.
   */
  const overview = (editor: Editor): string => {
    expect(editor.isConnected).toBe(true);
    const lines = serializeDocument().split('\n');
    return lines
      .slice(
        lines.findIndex((line) => line.includes('data-heading="calendars"')),
        lines.findIndex((line) => line.includes('class="live-region"')),
      )
      .map((line) =>
        line.replace(
          /style="([^"]*)"/,
          (_, css: string) => `style="${css.replace(/:\s*/g, ': ')}"`,
        ),
      )
      .join('\n');
  };

  it('returns the editor to the one a card without lists draws, in one step', async () => {
    const plain = card({ toolbar: { show: true, view_switcher_layouts: ['list', 'month'] } });
    const before = await mountEditor(plain, { hass: hass() });
    const expected = overview(before);
    before.remove();

    const editor = await mountEditor(plain, { hass: hass() });
    await addList(editor, 'todo.chores');
    await press(editor, 'back-top');
    await changeAfterAdd(editor);
    await press(editor, 'more:todo:0');
    await press(editor, 'strip:todo:0:remove');
    expect(lastConfig(editor)).toEqual(plain);
    // The line Undo stands on is the one thing drawn beyond the record; closed, nothing is.
    expect(
      editor.shadowRoot!.querySelector('[data-heading="calendars"] [data-status-bar]'),
    ).not.toBeNull();
    (editor as unknown as { _closeStatus(): void })._closeStatus();
    await editor.updateComplete;
    expect(overview(editor)).toBe(expected);
    await undo(editor);
    expect(written(editor)).toEqual([{ entity: 'todo.chores', name: 'House' }]);
  });

  it('puts back what todo_lists held before the first list, within the session that saw it', async () => {
    for (const held of [[], null, [{ name: 'x' }], 'calendar.family']) {
      const editor = await mountEditor(card({ todo_lists: held }), { hass: hass() });
      await addList(editor, 'todo.chores');
      await press(editor, 'todo-list-remove');
      expect(lastConfig(editor), JSON.stringify(held)).toEqual(card({ todo_lists: held }));
      editor.remove();
    }
    // A session that opened on the list never saw it, so the line goes.
    const later = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(later, 'todo-row:0');
    await press(later, 'todo-list-remove');
    expect(lastConfig(later)).toEqual(card());
  });

  it('takes the To-dos page and the list’s page out of reach, so Undo’s return opens neither', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(editor, 'todo-row:0');
    await press(editor, 'todo-list-remove');
    expect(editor.shadowRoot!.querySelector('.overview')).not.toBeNull();
    await undo(editor);
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe('Chores');
    await press(editor, 'redo');
    expect(editor.shadowRoot!.querySelector('.overview')).not.toBeNull();
    expect(editor.shadowRoot!.querySelector('[data-page^="todo_list"]')).toBeNull();
  });
});

/** A write after the first list was added, so its removal is not the step right after the add. */
async function changeAfterAdd(editor: Editor): Promise<void> {
  await press(editor, 'todo-row:0');
  await changeList(editor, 'name', 'House');
  await press(editor, 'back-top');
}

describe('a list’s page', () => {
  /** The open page's headings, by title, in order. */
  const headings = (editor: Editor): string[] =>
    [...editor.shadowRoot!.querySelectorAll('.page-group > .heading')].map(
      (heading) => heading.textContent?.trim() ?? '',
    );

  it('holds Name & Look, Who Sees It, Where It Appears and What This List Can Do, then Remove', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(editor.shadowRoot!.querySelector('.page-sub, .page-head')?.textContent).toContain(
      'todo.chores',
    );
    expect(headings(editor)).toEqual([
      'Name & Look',
      'Who Sees It',
      'Where It Appears',
      'What This List Can Do',
    ]);
    const settings = [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
      (each) => each.dataset.setting,
    );
    expect(settings).toEqual([
      'todo_list:name',
      'todo_list:lane_mode',
      'todo_list:color',
      'todo_list:label_type',
      'todo_list:visibility',
      'todo_list:hide_when_empty',
      'todo_list:show_in_calendar',
    ]);
    // The color the card picks, named until one is chosen.
    expect(
      editor.shadowRoot!.querySelector('[data-field="todo_list:color"]')?.textContent,
    ).toContain('Automatic · Purple');
    expect(
      editor.shadowRoot!.querySelector('[data-todo-facts]')?.textContent?.replace(/\s+/g, ' '),
    ).toContain(
      'Add · Check off · Rename · Delete · Due dates · Times · Notes Set by its integration.',
    );
    expect(control(editor, 'todo-list-remove')?.textContent?.trim()).toBe('Remove Chores');
  });

  it('names Calendar once, in its heading, and its picker by the group around it', async () => {
    // Home Assistant's entity picker draws its label on a line of its own above the field, under
    // the setting's head row, which already says Calendar.
    const editor = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.anna' }] }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    const wrapper = editor.shadowRoot!.querySelector<HTMLElement>(
      '[data-field="todo_list:link_calendar"]',
    )!;
    const form = wrapper.querySelector('ha-form') as HTMLElement & {
      schema: Array<{ name: string }>;
      computeLabel: (node: { name: string }, data?: unknown) => string;
    };
    const node = form.schema.find((each) => each.name === 'link_calendar')!;
    expect(form.computeLabel(node)).toBe('');
    expect(
      editor.shadowRoot!.querySelector('[data-setting="todo_list:link_calendar"] .setting-label')
        ?.textContent,
    ).toBe('Calendar');
    expect(wrapper.getAttribute('role')).toBe('group');
    expect(wrapper.getAttribute('aria-label')).toMatch(/^Calendar\b/);
  });

  it('writes its own entry by key, keeping what the YAML holds unchanged', async () => {
    const editor = await mountEditor(
      card({
        todo_lists: [7, 'todo.chores', { entity: 'todo.groceries', show_in_calendar: true }],
        todos: { allow_edit: true },
      }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:2');
    await changeList(editor, 'name', 'Shopping');
    expect(lastConfig(editor)).toEqual(
      card({
        todo_lists: [
          7,
          'todo.chores',
          { entity: 'todo.groceries', show_in_calendar: true, name: 'Shopping' },
        ],
        todos: { allow_edit: true },
      }),
    );
    // Reset takes the member off, and a bare entry is written as its id.
    await changeList(editor, 'show_in_calendar', false);
    expect((written(editor) as unknown[])[2]).toEqual({
      entity: 'todo.groceries',
      show_in_calendar: false,
      name: 'Shopping',
    });
    await press(editor, 'reset:todo_list:name');
    await press(editor, 'reset:todo_list:show_in_calendar');
    expect(written(editor)).toEqual([7, 'todo.chores', 'todo.groceries']);
  });

  it('writes Hide When Empty on the list’s own entry, and takes it off again (#1365)', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    await press(editor, 'todo-row:1');
    // A switch, drawn in its head row as the page's other switches are.
    await changeList(editor, 'hide_when_empty', true);
    expect(written(editor)).toEqual([
      'todo.chores',
      { entity: 'todo.groceries', hide_when_empty: true },
    ]);
    await changeList(editor, 'hide_when_empty', false);
    expect(written(editor)).toEqual(['todo.chores', 'todo.groceries']);
  });

  it('resets a member whatever the entry holds, each Reset one undo step', async () => {
    // Values no list reads, and Show on Calendar Days written as its default: a write of the
    // default would change none of them.
    const editor = await mountEditor(
      card({
        todo_lists: [{ entity: 'todo.chores', name: 42, color: 9, show_in_calendar: true }],
      }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    for (const [member, left] of [
      ['name', { entity: 'todo.chores', color: 9, show_in_calendar: true }],
      ['color', { entity: 'todo.chores', show_in_calendar: true }],
      ['show_in_calendar', 'todo.chores'],
    ] as const) {
      const steps = reportsOf(editor).length;
      await press(editor, `reset:todo_list:${member}`);
      expect(written(editor), member).toEqual([left]);
      expect(reportsOf(editor), member).toHaveLength(steps + 1);
    }
    await undo(editor);
    expect(written(editor)).toEqual([{ entity: 'todo.chores', show_in_calendar: true }]);

    const words = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', show_in_calendar: 'no' }] }),
      { hass: hass() },
    );
    await press(words, 'todo-row:0');
    await press(words, 'reset:todo_list:show_in_calendar');
    expect(written(words)).toEqual(['todo.chores']);
  });

  it('stays on its list after a move and a removal above it, and a late change reaches it alone', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    await press(editor, 'todo-row:1');
    const form = editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-field="todo_list:name"] ha-form',
    )!;
    // Chores goes from under it while its page is open.
    const state = editor as unknown as { _removeTodoList(key: number): void };
    state._removeTodoList(0);
    await editor.updateComplete;
    form.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { ...form.data, name: 'Food' } } }),
    );
    await editor.updateComplete;
    expect(written(editor)).toEqual([{ entity: 'todo.groceries', name: 'Food' }]);
  });

  it('withholds Show on Calendar Days on a card without a calendar, saying why', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores'] },
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    // Hide When Empty keeps Where It Appears on a card of lists alone (#1365); Show on Calendar
    // Days, withheld, says why in its place.
    expect(headings(editor)).toEqual([
      'Name & Look',
      'Who Sees It',
      'Where It Appears',
      'What This List Can Do',
    ]);
    const where = [...editor.shadowRoot!.querySelectorAll('.page-group')].find((group) =>
      group.querySelector('.heading')?.textContent?.includes('Where It Appears'),
    );
    expect(where?.querySelector('[data-setting="todo_list:hide_when_empty"]')).not.toBeNull();
    expect(where?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Show on Calendar Days Appears once the card has a calendar.',
    );
  });

  it('offers a lane of its own once a layout draws lanes, and writes it to the list’s own entry', async () => {
    const plain = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(plain, 'todo-row:0');
    await changeList(plain, 'lane_mode', 'own');
    expect(plain.shadowRoot!.textContent?.replace(/\s+/g, ' ')).toContain(
      'Appears once a layout draws Calendar Lanes.',
    );
    const laned = await mountEditor(card({ lanes: true, todo_lists: ['todo.chores'] }), {
      hass: hass(),
    });
    await press(laned, 'todo-row:0');
    const settings = () =>
      [...laned.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
        (each) => each.dataset.setting,
      );
    // The choice alone writes nothing: there is no name yet.
    const steps = reportsOf(laned).length;
    await changeList(laned, 'lane_mode', 'own');
    expect(reportsOf(laned)).toHaveLength(steps);
    expect(settings()).toEqual([
      'todo_list:name',
      'todo_list:lane_mode',
      'todo_list:lane',
      'todo_list:color',
      'todo_list:label_type',
      'todo_list:visibility',
      'todo_list:hide_when_empty',
      'todo_list:show_in_calendar',
    ]);
    await changeList(laned, 'lane', 'Household');
    expect(written(laned)).toEqual([{ entity: 'todo.chores', lane: 'Household' }]);
    // Reset empties the name and leaves the choice, so the field stays to type in.
    await press(laned, 'reset:todo_list:lane');
    expect(written(laned)).toEqual(['todo.chores']);
    expect(settings()).toContain('todo_list:lane');
  });

  it('draws a lane the entry stores as not in use, with its Reset, where no layout places it', async () => {
    const stored = { entity: 'todo.chores', lane: 'Household' };
    for (const raw of [
      card({ todo_lists: [stored] }),
      card({ view: 'list', todo_lists: [stored] }),
    ]) {
      const editor = await mountEditor(raw, { hass: hass() });
      await press(editor, 'todo-row:0');
      expect(editor.shadowRoot!.textContent?.replace(/\s+/g, ' ')).toContain(
        'Stored but not in use: Lane Name (Household)',
      );
      await press(editor, 'reset:todo_list:lane');
      expect(written(editor)).toEqual(['todo.chores']);
    }
  });

  it('reads Belongs To from the YAML again once a change from outside takes its lane away', async () => {
    const editor = await mountEditor(
      card({ lanes: true, todo_lists: [{ entity: 'todo.chores', lane: 'Household' }] }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    const mode = () =>
      editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
        '[data-field="todo_list:lane_mode"] ha-form',
      )?.data.lane_mode;
    // Any edit on the page holds its Belongs To for the session.
    await changeList(editor, 'name', 'Chores');
    expect(mode()).toBe('own');
    // The YAML edited elsewhere: no lane any more, so it belongs to nobody.
    editor.setConfig({
      ...lastConfig(editor),
      todo_lists: [{ entity: 'todo.chores', name: 'Chores' }],
    } as Types.Config);
    await editor.updateComplete;
    expect(mode()).toBe('none');
  });

  it('shows each label field’s helper for the value it speaks of, as a calendar’s page does', async () => {
    /** Each label field's helper behind its ⓘ, on the list's page. */
    const helpers = async (label: unknown) => {
      const editor = await mountEditor(card({ todo_lists: [{ entity: 'todo.chores', label }] }), {
        hass: hass(),
      });
      await press(editor, 'todo-row:0');
      const found = Object.fromEntries(
        [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-field^="todo_list:label"]')]
          .map((field) => [
            field.dataset.field!.slice('todo_list:'.length),
            field.closest('.setting')?.querySelector(':scope > .setting-help')?.textContent?.trim(),
          ])
          .filter(([, helper]) => helper),
      );
      editor.remove();
      return found;
    };
    const strings = EDITOR_STRINGS as Record<string, string>;
    expect(await helpers('/local/chores.png')).toEqual({
      label_type: strings['entity.label_type.helper'],
    });
    expect(await helpers('mdi:broom')).toEqual({
      label_icon_color: strings['entity.label_icon_color.helper'],
    });
    expect(await helpers('home-assistant')).toEqual({
      label_icon_color: strings['entity.label_icon_color.helper'],
      label_icon_source: strings['todo_list.label_icon_source.helper'],
    });
    // A person's picture is an image label, so Label Type's note on image paths shows as well.
    expect(await helpers('person.anna')).toEqual({
      label_type: strings['entity.label_type.helper'],
      label_image_source: strings['entity.label_image_source.helper'],
    });
    expect(Object.keys(await helpers(['mdi:broom', 'CH']))).toContain('label');
  });

  it('says a list that cannot take due dates still shows the dates its integration sends', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.groceries'] }), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(
      editor.shadowRoot!.querySelector('[data-setting="todo_list:show_in_calendar"]')?.textContent,
    ).toContain(
      'Groceries can’t set due dates here. Dates its integration sends still appear on calendar days.',
    );
  });

  it('names what each list can do from its mask, Move only beside another list that adds', () => {
    const states = hass().states;
    const h = { states } as Types.Hass;
    expect(TodoList.factKeys('todo.inbox', ['todo.inbox'], h)).toEqual(['todo_list.fact.add_only']);
    const groceries = [
      'todo_list.fact.add',
      'todo_list.fact.check_off',
      'todo_list.fact.rename',
      'todo_list.fact.delete',
    ];
    expect(TodoList.factKeys('todo.groceries', ['todo.groceries'], h)).toEqual(groceries);
    // The card moves a to-do (spec §18.2): a list that can delete says so beside one that adds.
    const beside = ['todo.groceries', 'todo.inbox'];
    expect(TodoList.factKeys('todo.groceries', beside, h)).toEqual([
      ...groceries,
      'todo_list.fact.move',
    ]);
    const none = { states: { 'todo.x': list('X', 0) } } as unknown as Types.Hass;
    expect(TodoList.factKeys('todo.x', ['todo.x'], none)).toEqual(['todo_list.fact.read_only']);
    expect(TodoList.factKeys('todo.gone', ['todo.gone'], none)).toEqual([]);
  });
});

describe('the hints a card with lists can need', () => {
  it('offers To-dos for the switcher where it leaves it out, under the block and on the To-dos page', async () => {
    const editor = await mountEditor(
      card({
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    const hint = () => editor.shadowRoot!.querySelector('[data-hint="not-in-switcher"]');
    expect(hint()?.textContent).toContain('To-dos isn’t in the layout switcher');
    expect(hint()?.previousElementSibling?.getAttribute('data-heading')).toBe('todo_lists');
    await goPage(editor, 'todos');
    expect(hint()).not.toBeNull();
    await press(editor, 'add-todos-to-switcher:page');
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month', 'todos'],
    });
    expect(hint()).toBeNull();
    // Reachable through view: todos, the hint has nothing to say.
    const starts = await mountEditor(
      card({
        view: 'todos',
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    expect(starts.shadowRoot!.querySelector('[data-hint="not-in-switcher"]')).toBeNull();
  });

  it('says a lock written as neither on nor off reads as on, with Reset', async () => {
    const editor = await mountEditor(
      card({ todo_lists: ['todo.chores'], todos: { allow_edit: 'no', sidebar: 'open' } }),
      { hass: hass() },
    );
    await goPage(editor, 'todos');
    const hint = editor.shadowRoot!.querySelector('[data-hint="lock:allow_edit"]');
    expect(hint?.textContent).toContain(
      'Allow Editing To-dos is written as "no", which isn’t on or off, so it reads as on.',
    );
    await press(editor, 'lock-reset:allow_edit');
    expect(lastConfig(editor)?.todos).toEqual({ sidebar: 'open' });
  });

  it('names a calendar from the same integration, with Hide From Calendar', async () => {
    const editor = await mountEditor(
      card({ entities: ['calendar.anna', 'calendar.ben'], todo_lists: ['todo.chores'] }),
      {
        hass: hass({
          entities: {
            'todo.chores': { entity_id: 'todo.chores', platform: 'todoist' },
            'calendar.ben': { entity_id: 'calendar.ben', platform: 'todoist' },
            'calendar.anna': { entity_id: 'calendar.anna', platform: 'local_calendar' },
          },
        }),
      },
    );
    await press(editor, 'todo-row:0');
    const hint = editor.shadowRoot!.querySelector('[data-hint="overlap"]');
    expect(hint?.textContent).toContain(
      'Dated to-dos from Chores may also appear on calendar days through Ben',
    );
    await press(editor, 'hide-from-calendar');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', show_in_calendar: false }]);
    expect(editor.shadowRoot!.querySelector('[data-hint="overlap"]')).toBeNull();
    // A shared integration that puts nothing on calendars says nothing.
    expect(
      TodoList.overlappingCalendars(
        'todo.chores',
        { entities: ['calendar.ben'] } as Types.Config,
        {
          entities: {
            'todo.chores': { entity_id: 'todo.chores', platform: 'caldav' },
            'calendar.ben': { entity_id: 'calendar.ben', platform: 'caldav' },
          },
        } as unknown as Types.Hass,
      ),
    ).toEqual([]);
  });

  it('says what Home Assistant’s version holds back', async () => {
    for (const [version, says] of [
      ['2023.12.4', 'shown read-only'],
      ['2023.11.0', 'until then the card doesn’t show them'],
      ['2024.1.0', undefined],
      [undefined, undefined],
    ] as const) {
      const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), {
        hass: hass(version === undefined ? {} : { config: { version } }),
      });
      const hint = editor.shadowRoot!.querySelector('[data-hint="version"]');
      if (says === undefined) expect(hint, String(version)).toBeNull();
      else expect(hint?.textContent, version).toContain(says);
      editor.remove();
    }
  });

  it('redraws for a new core configuration on a card with lists', async () => {
    // The editor renders only for a hass that moves what it draws; on a card with lists that is
    // Home Assistant's configuration too, whose version the hint reads (spec §18.10).
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), {
      hass: hass({ config: { version: '2024.6.0' } }),
    });
    expect(editor.shadowRoot!.querySelector('[data-hint="version"]')).toBeNull();
    editor.hass = { ...editor.hass!, config: { version: '2023.12.4' } } as Types.Hass;
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('[data-hint="version"]')?.textContent).toContain(
      'shown read-only',
    );
  });

  it('names lists written twice and entries naming no list, rewriting neither', async () => {
    const lists = ['todo.chores', 'calendar.family', { name: 'x' }, 'todo.chores'];
    const editor = await mountEditor(card({ todo_lists: lists }), { hass: hass() });
    expect(
      editor.shadowRoot!.querySelector('[data-hint="repeated:todo.chores"]')?.textContent,
    ).toContain('Chores is listed more than once; the card reads its first entry.');
    expect(editor.shadowRoot!.querySelector('[data-hint="invalid"]')?.textContent).toContain(
      'Entries naming no to-do list: 2.',
    );
    expect(rows(editor)).toEqual(['Chores | On calendar days']);
    // An unrelated write keeps them all.
    await goPage(editor, 'todos');
    const form = editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-field="card:todos.allow_delete"] ha-form',
    )!;
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: {
          value: { ...form.data, todos: { ...(form.data.todos as object), allow_delete: false } },
        },
      }),
    );
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual(card({ todo_lists: lists, todos: { allow_delete: false } }));
  });

  it('moves a to-do list listed among the calendars to To-do Lists, in one step', async () => {
    const editor = await mountEditor(
      card({ entities: ['calendar.anna', 'todo.groceries'], todo_lists: ['todo.chores'] }),
      { hass: hass() },
    );
    await press(editor, 'move-to-lists:todo.groceries');
    expect(lastConfig(editor)).toMatchObject({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores', 'todo.groceries'],
    });
    expect(reportsOf(editor)).toHaveLength(1);
    await undo(editor);
    expect(lastConfig(editor)).toMatchObject({
      entities: ['calendar.anna', 'todo.groceries'],
      todo_lists: ['todo.chores'],
    });
  });

  it.each([
    [
      'Reset on a lock written as neither on nor off',
      card({ todo_lists: ['todo.chores'], todos: { allow_edit: 'no' } }),
      'todos',
      'lock-reset:allow_edit',
      '[data-field="card:todos.allow_edit"]',
    ],
    [
      'Add To-dos to Switcher under the To-do Lists block',
      card({
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      undefined,
      'add-todos-to-switcher:overview',
      '[data-heading="todo_lists"] > .heading',
    ],
    [
      'Add To-dos to Switcher on the To-dos page',
      card({
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      'todos',
      'add-todos-to-switcher:page',
      '.page-title',
    ],
    [
      'Add To-dos to Full-Size Switcher',
      card({
        todo_lists: ['todo.chores'],
        todos: { view_in: 'full_size' },
        tap_action: { action: 'overlay' },
        overlay: { toolbar: { view_switcher_layouts: ['list', 'month'] } },
      }),
      undefined,
      'add-todos-to-full-size-switcher:overview',
      '[data-heading="todo_lists"] > .heading',
    ],
    [
      'Hide From Calendar',
      card({ entities: ['calendar.anna', 'calendar.ben'], todo_lists: ['todo.chores'] }),
      'todo-row:0',
      'hide-from-calendar',
      '[data-field="todo_list:show_in_calendar"]',
    ],
    [
      'Move to To-do Lists',
      card({ entities: ['calendar.anna', 'todo.groceries'], todo_lists: ['todo.chores'] }),
      undefined,
      'move-to-lists:todo.groceries',
      '[data-focus="todo-row:1"]',
    ],
  ] as const)(
    'keeps focus in the editor after %s takes its hint away',
    async (_name, config, open, focus, lands) => {
      const editor = await mountEditor(config, {
        hass: hass({
          entities: {
            'todo.chores': { entity_id: 'todo.chores', platform: 'todoist' },
            'calendar.ben': { entity_id: 'calendar.ben', platform: 'todoist' },
          },
        }),
      });
      if (open === 'todos') await goPage(editor, 'todos');
      else if (open !== undefined) await press(editor, open);
      const button = control(editor, focus)!;
      button.focus();
      await press(editor, focus);
      await editor.updateComplete;
      expect(control(editor, focus)).toBeNull();
      expect(editor.shadowRoot!.querySelector(lands)).not.toBeNull();
      expect(editor.shadowRoot!.activeElement).toBe(editor.shadowRoot!.querySelector(lands));
    },
  );

  it.each([
    [
      'the first of two lock Resets',
      card({ todo_lists: ['todo.chores'], todos: { allow_edit: 'no', allow_delete: 'no' } }),
      'lock-reset:allow_edit',
      'lock-reset:allow_delete',
      '[data-field="card:todos.allow_edit"]',
    ],
    [
      'the first of two Move to To-do Lists',
      card({
        entities: ['calendar.anna', 'todo.groceries', 'todo.inbox'],
        todo_lists: ['todo.chores'],
      }),
      'move-to-lists:todo.groceries',
      'move-to-lists:todo.inbox',
      '[data-focus="todo-row:1"]',
    ],
  ] as const)(
    'moves focus off %s rather than onto the hint drawn in its place',
    async (_name, config, focus, other, lands) => {
      const editor = await mountEditor(config, { hass: hass() });
      if (focus.startsWith('lock-reset')) await goPage(editor, 'todos');
      control(editor, focus)!.focus();
      await press(editor, focus);
      await editor.updateComplete;
      expect(control(editor, focus)).toBeNull();
      expect(control(editor, other)).not.toBeNull();
      expect(editor.shadowRoot!.querySelector(lands)).not.toBeNull();
      expect(editor.shadowRoot!.activeElement).toBe(editor.shadowRoot!.querySelector(lands));
    },
  );

  it('leaves focus where it is after a hint pressed without focus', async () => {
    const outside = document.body.appendChild(document.createElement('button'));
    const editor = await mountEditor(
      card({
        todo_lists: ['todo.chores'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    outside.focus();
    await press(editor, 'add-todos-to-switcher:overview');
    await editor.updateComplete;
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month', 'todos'],
    });
    expect(document.activeElement).toBe(outside);
    // Focus on one hint's button while another is pressed by a mouse that does not move focus: it
    // stays on the first, drawn again under its key.
    const two = await mountEditor(
      card({ entities: ['calendar.anna', 'todo.groceries', 'todo.inbox'] }),
      { hass: hass() },
    );
    control(two, 'move-to-lists:todo.groceries')!.focus();
    await press(two, 'move-to-lists:todo.inbox');
    await two.updateComplete;
    expect(control(two, 'move-to-lists:todo.inbox')).toBeNull();
    expect(control(two, 'move-to-lists:todo.groceries')).not.toBeNull();
    expect(two.shadowRoot!.activeElement).toBe(control(two, 'move-to-lists:todo.groceries'));
  });
});

describe('the hints a card needs before it has a list (backlog item 583)', () => {
  /** Each hint drawn, as `key: words`. */
  const hints = (editor: Editor) =>
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-hint]')].map(
      (hint) => `${hint.dataset.hint}: ${hint.textContent?.replace(/\s+/g, ' ').trim()}`,
    );

  it('says a to-do list is listed among the calendars, under Calendars, and moves it in one step', async () => {
    const editor = await mountEditor(
      card({
        entities: ['calendar.anna', 'todo.groceries'],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    expect(blocks(editor)).not.toContain('todo_lists');
    expect(hints(editor)).toEqual([
      'among-calendars:todo.groceries: Groceries is a to-do list among the calendars, where the card can’t read it. Move to To-do Lists',
    ]);
    const hint = editor.shadowRoot!.querySelector('[data-hint="among-calendars:todo.groceries"]');
    expect(hint?.previousElementSibling?.getAttribute('data-heading')).toBe('calendars');

    // The card's first list, so the switcher offers To-dos with it, as Add To-do List does.
    await press(editor, 'move-to-lists:todo.groceries');
    expect(lastConfig(editor)).toMatchObject({
      entities: ['calendar.anna'],
      todo_lists: ['todo.groceries'],
      toolbar: { view_switcher_layouts: ['list', 'month', 'todos'] },
    });
    expect(reportsOf(editor)).toHaveLength(1);
    expect(rows(editor)).toEqual(['Groceries | On calendar days']);
    expect(hints(editor)).toEqual([]);
    await undo(editor);
    expect(lastConfig(editor)).toMatchObject({
      entities: ['calendar.anna', 'todo.groceries'],
      toolbar: { view_switcher_layouts: ['list', 'month'] },
    });
    expect(lastConfig(editor)).not.toHaveProperty('todo_lists');
  });

  it('moves a list that is the only entry, leaving a card of lists alone', async () => {
    const editor = await mountEditor(card({ entities: ['todo.groceries'] }), { hass: hass() });
    await press(editor, 'move-to-lists:todo.groceries');
    expect(lastConfig(editor)).toMatchObject({ entities: [], todo_lists: ['todo.groceries'] });
    expect(blocks(editor)[0]).toBe('todo_lists');
  });

  it('says a todo_lists that is no list, and leaves entries naming no list to the To-do Lists block', async () => {
    const cases: ReadonlyArray<readonly [unknown, string[]]> = [
      [
        { entity: 'todo.chores' },
        ['not-list: To-do Lists isn’t written as a list, so the card reads no list from it.'],
      ],
      [42, ['not-list: To-do Lists isn’t written as a list, so the card reads no list from it.']],
      // A card whose entries name no list draws what a card without lists draws (spec §21), as
      // `tests/todo-zero-impact.test.ts` records; the block names them once a list is there.
      [['calendar.family', { name: 'x' }], []],
      ['calendar.family', []],
      [undefined, []],
      [[], []],
      [null, []],
    ];
    for (const [lists, expected] of cases) {
      const editor = await mountEditor(card({ todo_lists: lists }), { hass: hass() });
      expect(hints(editor), JSON.stringify(lists)).toEqual(expected);
      if (expected.length > 0) {
        const hint = editor.shadowRoot!.querySelector('[data-hint]');
        expect(hint?.previousElementSibling?.getAttribute('data-heading')).toBe('calendars');
      }
      editor.remove();
    }
  });

  it('says both at once, the value first', async () => {
    const editor = await mountEditor(
      card({
        entities: ['calendar.anna', 'todo.groceries'],
        todo_lists: { entity: 'todo.chores' },
      }),
      { hass: hass() },
    );
    expect(hints(editor).map((hint) => hint.split(':')[0])).toEqual([
      'not-list',
      'among-calendars',
    ]);
  });
});

describe('a to-do part picked in the preview', () => {
  /** The editor's own handling of a pick, handed a part as the picker finds it. */
  type Picks = { _pickPart(part: PickView.PickedPart): void };

  /** Picks an element of the preview, decided by the picker's own map (`partOn`). */
  async function pick(editor: Editor, element: Element): Promise<void> {
    const part = PickView.partOn([element]);
    expect(part, element.outerHTML).toBeDefined();
    (editor as unknown as Picks)._pickPart(part!);
    await editor.updateComplete;
    await editor.updateComplete;
  }

  /** A part of the preview carrying the class and what `todos.js` names it by. */
  function part(attributes: Record<string, string>): HTMLElement {
    const element = document.createElement('div');
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  const open = (editor: Editor) =>
    editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page') ?? 'overview';

  it('opens the page of the list a row, a block, a My Lists row or a filter chip belongs to', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    for (const [attributes, page] of [
      [{ class: 'todo-row', 'data-key': 'uid\ntodo.groceries\nm1' }, 'todo_list:1'],
      [{ class: 'todo-rail-row', 'data-at': 'list:todo.chores' }, 'todo_list:0'],
      [{ class: 'legend-chip todo-list', 'data-calendar': 'todo.groceries' }, 'todo_list:1'],
      [{ class: 'legend-menu-row todo-list', 'data-calendar': 'todo.chores' }, 'todo_list:0'],
      // A part naming a list the card no longer holds opens nothing.
      [{ class: 'todo-group', 'data-group': 'fold:todo.inbox' }, 'overview'],
    ] as const) {
      await pick(editor, part(attributes));
      expect(open(editor), JSON.stringify(attributes)).toBe(page);
      if (page !== 'overview') await press(editor, 'back-top');
    }
  });

  it('opens the To-dos page for the view, or the lists on a card without a calendar', async () => {
    const mixed = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await pick(mixed, part({ class: 'todo-rail' }));
    expect(open(mixed)).toBe('todos');

    const alone = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores'] },
      { hass: hass() },
    );
    await pick(alone, part({ class: 'todo-rail' }));
    expect(open(alone)).toBe('overview');
    expect(
      alone.shadowRoot!.activeElement?.closest('[data-heading]')?.getAttribute('data-heading'),
    ).toBe('todo_lists');
  });
});

describe('search on a card with lists', () => {
  it('finds a list’s page by its name, and opens it', async () => {
    const editor = await mountEditor(
      card({ todo_lists: ['todo.chores', { entity: 'todo.groceries', name: 'Shopping' }] }),
      { hass: hass() },
    );
    await changeField(editor, 'filter:search', 'shopping');
    const result = control(editor, 'result:todo-list:1');
    expect(result?.textContent).toContain('Shopping');
    expect(result?.textContent).toContain('To-do Lists');
    result!.click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page')).toBe(
      'todo_list:1',
    );
  });

  it('finds no list’s page on a card without lists', async () => {
    const editor = await mountEditor(card(), { hass: hass() });
    await changeField(editor, 'filter:search', 'chores');
    expect(editor.shadowRoot!.querySelector('[data-focus^="result:todo-list:"]')).toBeNull();
  });
});

describe('a list action leaves the rest of the YAML as written', () => {
  /**
   * A card whose YAML holds what a write must keep: a malformed list entry and a value that is no
   * list, a switcher array with a member no card draws, an authored default, and an opacity the
   * card cannot read, which an edit of another setting drops (`value.ts` › `toStoredConfig`).
   */
  const yaml = (extra: Record<string, unknown> = {}) =>
    card({
      title: 'Family',
      days_to_show: 7,
      toolbar: { show: true, view_switcher_layouts: ['month', 'agenda', 'list', 'todos'] },
      todo_lists: [
        'todo.chores',
        { name: 'Loose' },
        42,
        { entity: 'todo.groceries', color: 'red' },
      ],
      past_event_opacity: 'faint',
      ...extra,
    });

  /** The YAML with its lists replaced where they stand, every other line as written. */
  const kept = (todoLists: unknown, extra: Record<string, unknown> = {}) => ({
    ...yaml(extra),
    todo_lists: todoLists,
  });

  /** Byte for byte: the same values, every key in the same place. */
  const exactly = (config: unknown) => JSON.stringify(config);

  it('adds, moves and removes a list, and adds To-dos to the switcher, changing nothing else', async () => {
    const lists = yaml().todo_lists as unknown[];
    const [chores, loose, odd, groceries] = lists;
    const add = await mountEditor(yaml(), { hass: hass() });
    await addList(add, 'todo.inbox');
    expect(exactly(lastConfig(add))).toBe(exactly(kept([...lists, 'todo.inbox'])));

    const move = await mountEditor(yaml(), { hass: hass() });
    await press(move, 'more:todo:0');
    await press(move, 'strip:todo:0:down');
    expect(exactly(lastConfig(move))).toBe(exactly(kept([groceries, loose, odd, chores])));

    const remove = await mountEditor(yaml(), { hass: hass() });
    await press(remove, 'more:todo:3');
    await press(remove, 'strip:todo:3:remove');
    expect(exactly(lastConfig(remove))).toBe(exactly(kept([chores, loose, odd])));

    // The switcher's line, which the hint writes To-dos onto, is kept with its other members.
    const switcher = { show: true, view_switcher_layouts: ['month', 'agenda', 'list'] };
    const hint = await mountEditor(yaml({ toolbar: switcher }), { hass: hass() });
    await press(hint, 'add-todos-to-switcher:overview');
    expect(exactly(lastConfig(hint))).toBe(
      exactly(
        kept(lists, {
          toolbar: {
            ...switcher,
            view_switcher_layouts: [...switcher.view_switcher_layouts, 'todos'],
          },
        }),
      ),
    );
  });

  it('writes the lines it changes as every edit writes them, through the same serializer', async () => {
    // Move to To-do Lists rewrites `entities`, which goes through `toStoredConfig` as a calendar's
    // Add does: an option v3 removed, which the card ignores, is dropped from the entries it
    // rewrites. The lines it leaves alone, the toolbar written as false among them, stay.
    const original = card({
      entities: [{ entity: 'calendar.anna', max_events_to_show: 3 }, 'todo.groceries'],
      toolbar: false,
      todo_lists: ['todo.chores'],
      title: 'Family',
    });
    const editor = await mountEditor(structuredClone(original), { hass: hass() });
    await press(editor, 'move-to-lists:todo.groceries');
    expect(exactly(lastConfig(editor))).toBe(
      exactly({
        ...original,
        entities: [{ entity: 'calendar.anna' }],
        todo_lists: ['todo.chores', 'todo.groceries'],
      }),
    );

    // As Add Calendar writes the same entry.
    const calendar = await mountEditor(
      card({ entities: [{ entity: 'calendar.anna', max_events_to_show: 3 }] }),
      { hass: hass() },
    );
    await press(calendar, 'add-calendar');
    calendar.shadowRoot!.querySelector('ha-form.add-calendar-form')!.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { pick: 'calendar.ben' } },
        bubbles: true,
      }),
    );
    await calendar.updateComplete;
    await press(calendar, 'add-confirm');
    expect((lastConfig(calendar)!.entities as unknown[])[0]).toEqual({ entity: 'calendar.anna' });
  });

  // Adding the card's first list, editing it and removing it gives the YAML back as it was, but for
  // spec §18.5's four exceptions, of which only the first can arise here: a `todos:` block written
  // beforehand goes with the last list. Each step leaves every line it does not change as written.
  it.each([
    ['an empty toolbar and an empty full-size block', { toolbar: {}, overlay: {} }, undefined],
    ['a toolbar written as false', { toolbar: false }, undefined],
    ['a toolbar that is no block', { toolbar: 7 }, undefined],
    ['a toolbar at its default', { toolbar: { show: false } }, undefined],
    [
      'a switcher list written before the title',
      { toolbar: { show: true, view_switcher_layouts: ['list', 'month'] } },
      undefined,
    ],
    ['an opacity the card cannot read', { past_event_opacity: 'faint' }, undefined],
    ['a key the card does not know', { mystery: { a: [1, { b: null }] } }, undefined],
    ['a todos: block that is no block', { todos: 'yes' }, 'todos'],
  ] as const)(
    'adds a first list, edits it and removes it, giving back %s',
    async (_name, extra, goes) => {
      const original = {
        config_version: V,
        entities: ['calendar.anna'],
        ...extra,
        title: 'Family',
      } as Record<string, unknown>;
      // The YAML with the list as written, the first list's To-dos on a written switcher list.
      const withList = (list: unknown) => {
        const yaml = structuredClone(original);
        const toolbar = yaml.toolbar as Record<string, unknown> | undefined;
        if (Array.isArray(toolbar?.view_switcher_layouts)) {
          toolbar.view_switcher_layouts = [...toolbar.view_switcher_layouts, 'todos'];
        }
        return { ...yaml, todo_lists: [list] };
      };
      const editor = await mountEditor(structuredClone(original), { hass: hass() });

      await addList(editor, 'todo.chores');
      expect(exactly(lastConfig(editor))).toBe(exactly(withList('todo.chores')));

      // On the list's page: a new name, a color, then Reset on the name.
      await changeList(editor, 'name', 'House');
      expect(exactly(lastConfig(editor))).toBe(
        exactly(withList({ entity: 'todo.chores', name: 'House' })),
      );
      await press(editor, 'color:todo_list:0|todo_list:color');
      const pink = editor.shadowRoot!.querySelector<HTMLInputElement>(
        '[data-field="todo_list:color"] [data-swatch="pink"] input',
      )!;
      pink.checked = true;
      pink.dispatchEvent(new Event('change', { bubbles: true }));
      await editor.updateComplete;
      expect(exactly(lastConfig(editor))).toBe(
        exactly(withList({ entity: 'todo.chores', name: 'House', color: 'var(--pink-color)' })),
      );
      await press(editor, 'reset:todo_list:name');
      expect(exactly(lastConfig(editor))).toBe(
        exactly(withList({ entity: 'todo.chores', color: 'var(--pink-color)' })),
      );

      await press(editor, 'back-top');
      await press(editor, 'more:todo:0');
      await press(editor, 'strip:todo:0:remove');
      const back = { ...original };
      if (goes !== undefined) delete back[goes];
      expect(exactly(lastConfig(editor))).toBe(exactly(back));
    },
  );
});

describe('a change the YAML makes to the lists from outside', () => {
  /** The open page's list, by its title, and its key. */
  const openList = (editor: Editor) => [
    editor.shadowRoot!.querySelector('.page')?.getAttribute('data-page') ?? 'overview',
    editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim(),
  ];

  /** A list page's Name form, as Home Assistant's form holds it. */
  const nameForm = (editor: Editor) =>
    editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-field="todo_list:name"] ha-form',
    )!;

  /** Sends a form held from before a change its late value, as a slow form does. */
  const late = async (editor: Editor, form: ReturnType<typeof nameForm>, name: string) => {
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, name } },
        bubbles: true,
      }),
    );
    await editor.updateComplete;
  };

  it('keeps each list’s page and forms on that list when the YAML reorders them', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    await press(editor, 'todo-row:1');
    expect(openList(editor)).toEqual(['todo_list:1', 'Groceries']);
    const form = nameForm(editor);

    editor.setConfig(
      card({ todo_lists: ['todo.groceries', 'todo.chores'] }) as unknown as Types.Config,
    );
    await editor.updateComplete;
    expect(openList(editor)).toEqual(['todo_list:1', 'Groceries']);

    await late(editor, form, 'Food');
    expect(written(editor)).toEqual([{ entity: 'todo.groceries', name: 'Food' }, 'todo.chores']);
    expect(openList(editor)).toEqual(['todo_list:1', 'Food']);
  });

  it('closes a list’s page the YAML removed, and its late change writes nothing', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    await press(editor, 'todo-row:1');
    const form = nameForm(editor);

    // A new list where Groceries was takes a key of its own, not Groceries'.
    editor.setConfig(
      card({ todo_lists: ['todo.chores', 'todo.inbox'] }) as unknown as Types.Config,
    );
    await editor.updateComplete;
    expect(openList(editor)[0]).toBe('overview');

    await late(editor, form, 'Food');
    expect(reportsOf(editor)).toHaveLength(0);
    await press(editor, 'todo-row:2');
    expect(openList(editor)).toEqual(['todo_list:2', 'Inbox']);
  });
});

describe('a list’s label (backlog item 481)', () => {
  /** Home Assistant with a person, and Chores holding an icon of its own. */
  const labeledHass = () =>
    hass({
      states: {
        'calendar.anna': { state: 'off', attributes: { friendly_name: 'Anna' } },
        'todo.chores': {
          state: '2',
          attributes: { friendly_name: 'Chores', supported_features: 127, icon: 'mdi:broom' },
        },
        'todo.groceries': list('Groceries', 1 | 2 | 4),
        'person.anna': {
          state: 'home',
          attributes: { friendly_name: 'Anna', entity_picture: '/api/image/anna' },
        },
      },
    });

  /** The settings a list's page draws, by id. */
  const settings = (editor: Editor) =>
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
      (each) => each.dataset.setting,
    );

  it('offers what the label’s shape calls for, as a calendar’s page does', async () => {
    const editor = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', label: 'home-assistant' }] }),
      { hass: labeledHass() },
    );
    await press(editor, 'todo-row:0');
    // Following Home Assistant there is no icon to pick, only its color.
    expect(settings(editor)).toEqual([
      'todo_list:name',
      'todo_list:lane_mode',
      'todo_list:color',
      'todo_list:label_type',
      'todo_list:label_icon_source',
      'todo_list:label_icon_color',
      'todo_list:visibility',
      'todo_list:hide_when_empty',
      'todo_list:show_in_calendar',
    ]);
    const help = editor.shadowRoot!.querySelector(
      '[data-setting="todo_list:label_icon_source"] .setting-help',
    );
    expect(help?.textContent).toContain('Lists without one keep their dot.');
  });

  it('writes a person’s picture, Home Assistant’s icon and a custom one, as a calendar’s', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), {
      hass: labeledHass(),
    });
    await press(editor, 'todo-row:0');
    await changeList(editor, 'label_type', 'image');
    await changeList(editor, 'label_image_source', 'person');
    // The person picked first, as a calendar's picture starts from the first person there is.
    expect(written(editor)).toEqual([{ entity: 'todo.chores', label: 'person.anna' }]);

    // An icon starts empty, as a calendar's does where the picture cannot be one.
    await changeList(editor, 'label_type', 'icon');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', label_type: 'icon' }]);
    await changeList(editor, 'label_icon_source', 'home_assistant');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', label: 'home-assistant' }]);
    await changeList(editor, 'label_icon_source', 'custom');
    // Custom starts from the icon that was on screen: the list's own.
    expect(written(editor)).toEqual([{ entity: 'todo.chores', label: 'mdi:broom' }]);
    await changeList(editor, 'label_icon_color', '#ff0000');
    expect(written(editor)).toEqual([
      { entity: 'todo.chores', label: 'mdi:broom', label_icon_color: '#ff0000' },
    ]);
    // None takes the label off, as a calendar's moving to None does.
    await changeList(editor, 'label_type', 'none');
    expect(written(editor)).toEqual(['todo.chores']);
  });

  it('says a label following Home Assistant is set on its shape and source, with Reset', async () => {
    const editor = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', label: 'home-assistant' }] }),
      { hass: labeledHass() },
    );
    await press(editor, 'todo-row:0');
    for (const field of ['label_type', 'label_icon_source']) {
      expect(control(editor, `reset:todo_list:${field}`)?.dataset.resetKeys).toBe(
        'label_type label',
      );
    }
    await press(editor, 'reset:todo_list:label_icon_source');
    expect(written(editor)).toEqual(['todo.chores']);
  });

  it('draws again for a new picture of the person a list’s label names', () => {
    const ids = editorEntityIds({
      entities: [],
      todo_lists: [{ entity: 'todo.chores', label: ['person.anna', 'mdi:broom'] }],
    } as unknown as Types.Config);
    expect([...ids]).toEqual(['todo.chores', 'person.anna']);
  });

  it('resets the label', async () => {
    const editor = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', label: '🧹', name: 'House' }] }),
      { hass: labeledHass() },
    );
    await press(editor, 'todo-row:0');
    await press(editor, 'reset:todo_list:label');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', name: 'House' }]);
  });

  it('draws the label in its overview row, in a slot every row keeps', async () => {
    const editor = await mountEditor(
      card({ todo_lists: [{ entity: 'todo.chores', label: 'person.anna' }, 'todo.groceries'] }),
      { hass: labeledHass() },
    );
    const slots = [...editor.shadowRoot!.querySelectorAll('[data-todo-row] .cal-badge')];
    expect(slots).toHaveLength(2);
    expect(slots[0].querySelector('img')?.getAttribute('src')).toBe('/api/image/anna');
    expect(slots[1].childElementCount).toBe(0);
  });
});

describe('a list linked to a calendar (backlog item 481)', () => {
  /** The settings a list's page draws, by id. */
  const settings = (editor: Editor) =>
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
      (each) => each.dataset.setting,
    );

  it('offers the calendar under Belongs To, after the name, and writes it to the list’s own entry', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(settings(editor).slice(0, 3)).toEqual([
      'todo_list:name',
      'todo_list:lane_mode',
      'todo_list:color',
    ]);
    await changeList(editor, 'lane_mode', 'calendar');
    expect(settings(editor).slice(0, 4)).toEqual([
      'todo_list:name',
      'todo_list:lane_mode',
      'todo_list:link_calendar',
      'todo_list:color',
    ]);
    await changeList(editor, 'link_calendar', 'calendar.anna');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', link_calendar: 'calendar.anna' }]);
    await press(editor, 'reset:todo_list:link_calendar');
    expect(written(editor)).toEqual(['todo.chores']);
    // The choice stays, the calendar empty, until another is picked.
    expect(settings(editor)).toContain('todo_list:link_calendar');
  });

  it('withholds Belongs To on a card of lists alone, which has no calendar to link', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: [], todo_lists: ['todo.chores'] },
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    expect(settings(editor)).not.toContain('todo_list:lane_mode');
    expect(settings(editor)).not.toContain('todo_list:link_calendar');
  });

  it('draws the calendar’s label and color on the list’s row, and its color in the control', async () => {
    const editor = await mountEditor(
      card({
        entities: [{ entity: 'calendar.anna', label: '🧹', accent_color: '#e91e63' }],
        todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.anna' }, 'todo.groceries'],
      }),
      { hass: hass() },
    );
    const row = editor.shadowRoot!.querySelector('[data-todo-row="0"]')!;
    expect(row.querySelector('.cal-badge')?.textContent?.trim()).toBe('🧹');
    expect((row.querySelector('.cal-dot') as HTMLElement).style.getPropertyValue('--cal-dot')).toBe(
      '#e91e63',
    );
    await press(editor, 'todo-row:0');
    const control = editor.shadowRoot!.querySelector('[data-field="todo_list:color"]');
    expect(control?.textContent).toContain('Automatic');
    expect(control?.innerHTML).toContain('#e91e63');
  });

  it('shows the calendar’s label as the list’s, keeps following it, and writes None as none', async () => {
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const editor = await mountEditor(
      card({
        entities: [{ entity: 'calendar.anna', label: 'mdi:broom', label_icon_color: '#00ff00' }],
        todo_lists: [linked],
      }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    const data = (field = 'label_type') =>
      editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
        `[data-field="todo_list:${field}"] ha-form`,
      )?.data;
    // What the list draws, not None.
    expect(data()?.label_type).toBe('icon');
    expect(data('label')?.label).toBe('mdi:broom');

    // A change elsewhere leaves the label to the calendar.
    await changeList(editor, 'name', 'Chores');
    expect(written(editor)).toEqual([{ ...linked, name: 'Chores' }]);
    await press(editor, 'reset:todo_list:name');

    // Its own icon color, and the calendar's label still.
    await changeList(editor, 'label_icon_color', '#ff0000');
    expect(written(editor)).toEqual([{ ...linked, label_icon_color: '#ff0000' }]);
    await press(editor, 'reset:todo_list:label_icon_color');
    expect(written(editor)).toEqual([linked]);

    // None is the one way to draw none, so it is written.
    await changeList(editor, 'label_type', 'none');
    expect(written(editor)).toEqual([{ ...linked, label_type: 'none' }]);
    expect(data()?.label_type).toBe('none');
    await press(editor, 'reset:todo_list:label_type');
    expect(written(editor)).toEqual([linked]);

    // An icon of its own keeps the icon color it was shown in.
    await changeList(editor, 'label', 'mdi:pot-steam');
    expect(written(editor)).toEqual([
      { ...linked, label: 'mdi:pot-steam', label_icon_color: '#00ff00' },
    ]);
    await press(editor, 'reset:todo_list:label_type');
    await press(editor, 'reset:todo_list:label_icon_color');
    expect(written(editor)).toEqual([linked]);

    // A label of its own taken to None stays none, rather than showing the calendar's again.
    await changeList(editor, 'label_type', 'text');
    await changeList(editor, 'label', '🧹');
    expect(written(editor)).toEqual([{ ...linked, label: '🧹' }]);
    await changeList(editor, 'label_type', 'none');
    expect(written(editor)).toEqual([{ ...linked, label_type: 'none' }]);
  });

  it('draws no label for a new shape it has no value for, as the page shows', async () => {
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const entities = [{ entity: 'calendar.anna', label: 'AA' }];
    const editor = await mountEditor(card({ entities, todo_lists: [linked] }), { hass: hass() });
    await press(editor, 'todo-row:0');
    await changeList(editor, 'label_type', 'icon');
    expect(written(editor)).toEqual([{ ...linked, label_type: 'icon' }]);
    const [list] = resolveLinks(normalizeTodoLists(written(editor) as unknown[]), entities);
    expect(listLabel(list)).toBeUndefined();
  });

  it('names the calendar’s icon color as the default only while the list takes the calendar’s label', async () => {
    const entities = [{ entity: 'calendar.anna', label: 'mdi:broom', label_icon_color: '#00ff00' }];
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const colorText = async (entry: Record<string, unknown>) => {
      const editor = await mountEditor(card({ entities, todo_lists: [entry] }), { hass: hass() });
      await press(editor, 'todo-row:0');
      const field = editor.shadowRoot!.querySelector('[data-field="todo_list:label_icon_color"]')!;
      return field.innerHTML;
    };
    expect(await colorText(linked)).toContain('#00ff00');
    expect(await colorText({ ...linked, label: 'mdi:pot-steam' })).not.toContain('#00ff00');
    expect(await colorText({ ...linked, label_type: 'icon' })).not.toContain('#00ff00');
  });

  it('keeps following a calendar that writes its label’s shape, and starts Custom from its icon', async () => {
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const states = hass().states;
    const anna = states['calendar.anna'];
    const editor = await mountEditor(
      card({
        entities: [{ entity: 'calendar.anna', label: 'home-assistant', label_type: 'icon' }],
        todo_lists: [linked],
      }),
      {
        hass: hass({
          states: {
            ...states,
            'calendar.anna': { ...anna, attributes: { ...anna.attributes, icon: 'mdi:briefcase' } },
          },
        }),
      },
    );
    await press(editor, 'todo-row:0');
    // A shape written out, where it says what the label already is, is the calendar's label still.
    await changeList(editor, 'label_icon_color', '#ff0000');
    expect(written(editor)).toEqual([{ ...linked, label_icon_color: '#ff0000' }]);
    await press(editor, 'reset:todo_list:label_icon_color');
    expect(written(editor)).toEqual([linked]);
    // Custom starts from the icon on screen, the calendar's rather than the list's.
    await changeList(editor, 'label_icon_source', 'custom');
    expect(written(editor)).toEqual([{ ...linked, label: 'mdi:briefcase' }]);
  });
});

describe('Calendar offers the card’s own calendars (backlog item 548)', () => {
  /** The calendars Calendar's picker is handed, and the domain it filters by. */
  const picker = (editor: Editor) => {
    const form = editor.shadowRoot!.querySelector<
      HTMLElement & { schema: ReadonlyArray<{ selector?: { entity?: Record<string, unknown> } }> }
    >('[data-field="todo_list:link_calendar"] ha-form');
    const entity = form?.schema[0]?.selector?.entity;
    return { include: entity?.include_entities, filter: entity?.filter };
  };

  /** Calendar's setting text, whitespace folded. */
  const calendar = (editor: Editor) =>
    editor
      .shadowRoot!.querySelector('[data-setting="todo_list:link_calendar"]')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';

  /** Home Assistant with Anna's, Ben's and a Work calendar, Work on no card here. */
  const withWork = () =>
    hass({
      states: {
        ...hass().states,
        'calendar.work': { state: 'off', attributes: { friendly_name: 'Work' } },
      },
    });

  /** A card showing Anna's calendar twice and Ben's, with one list. */
  const twice = (list: unknown) =>
    card({
      entities: ['calendar.anna', { entity: 'calendar.ben', lane: 'Kids' }, 'calendar.anna'],
      todo_lists: [list],
    });

  it('hands the picker the card’s calendars, each once, and one written that the card does not show', async () => {
    const editor = await mountEditor(
      twice({ entity: 'todo.chores', link_calendar: 'calendar.anna' }),
      { hass: withWork() },
    );
    await press(editor, 'todo-row:0');
    expect(picker(editor)).toEqual({
      include: ['calendar.anna', 'calendar.ben'],
      filter: { domain: 'calendar' },
    });
    expect(calendar(editor)).not.toContain('on the card');

    const off = await mountEditor(
      twice({ entity: 'todo.chores', link_calendar: 'calendar.work' }),
      {
        hass: withWork(),
      },
    );
    await press(off, 'todo-row:0');
    expect(picker(off).include).toEqual(['calendar.anna', 'calendar.ben', 'calendar.work']);
    expect(calendar(off)).toContain('Work isn’t on the card, so the list takes nothing from it.');
    // Picking one of the card's takes the other out of the choices, and the note with it.
    await changeList(off, 'link_calendar', 'calendar.ben');
    expect(written(off)).toEqual([{ entity: 'todo.chores', link_calendar: 'calendar.ben' }]);
    expect(picker(off).include).toEqual(['calendar.anna', 'calendar.ben']);
    expect(calendar(off)).not.toContain('on the card');
  });

  it('says a link the card reads as none links nothing, by Home Assistant’s name or as written', async () => {
    const cases: Array<[string, string | undefined]> = [
      ['calendar.work', 'Work'],
      ['calendar.ghost', 'calendar.ghost'],
      ['Household', 'Household'],
      ['calendar.ben', undefined],
      // The card trims a link before it reads it, so this one is Ben's.
      [' calendar.ben ', undefined],
    ];
    for (const [link, name] of cases) {
      const editor = await mountEditor(twice({ entity: 'todo.chores', link_calendar: link }), {
        hass: withWork(),
      });
      await press(editor, 'todo-row:0');
      if (name === undefined) expect(calendar(editor), link).not.toContain('on the card');
      else {
        expect(calendar(editor), link).toContain(
          `${name} isn’t on the card, so the list takes nothing from it.`,
        );
      }
    }
    // Its Reset takes the link off, and the note with it; the choice stays for another pick.
    const editor = await mountEditor(
      twice({ entity: 'todo.chores', link_calendar: 'calendar.ghost' }),
      { hass: withWork() },
    );
    await press(editor, 'todo-row:0');
    await press(editor, 'reset:todo_list:link_calendar');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(calendar(editor)).not.toContain('on the card');
    expect(picker(editor).include).toEqual(['calendar.anna', 'calendar.ben']);
  });

  it('offers a calendar exactly where the card would link it', () => {
    const config = card({
      entities: [
        'calendar.anna',
        { entity: 'calendar.ben', lane: 'Kids' },
        'calendar.anna',
        { entity: 123 },
        { label: 'no entity' },
        ' calendar.spaced',
        'calendar.Upper',
        'todo.groceries',
      ],
    }) as unknown as Types.Config;
    const offered = TodoList.linkChoices('todo.chores', config);
    expect(offered).toEqual(['calendar.anna', 'calendar.ben']);
    // Every value the card's calendars name, offered where a list linking it links it, else not.
    const named = (config.entities ?? []).flatMap((each) => {
      const id = typeof each === 'object' && each !== null ? each.entity : each;
      return typeof id === 'string' ? [id] : [];
    });
    expect(named.length).toBeGreaterThan(offered.length);
    for (const id of named) {
      const links =
        TodoList.offCardLink({ entity: 'todo.chores', link_calendar: id }, config) === undefined;
      expect(offered.includes(id), id).toBe(links);
    }
  });

  it('redraws for a new name of a calendar a list links', () => {
    const ids = editorEntityIds({
      entities: ['calendar.anna'],
      todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.work' }, 'todo.inbox'],
    } as unknown as Types.Config);
    expect([...ids]).toEqual(['calendar.anna', 'todo.chores', 'todo.inbox', 'calendar.work']);
  });

  it('draws a list’s icon color as the shared color control, naming the calendar’s as its default', async () => {
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const editor = await mountEditor(
      card({
        entities: [{ entity: 'calendar.anna', label: 'mdi:broom', label_icon_color: '#00ff00' }],
        todo_lists: [linked],
      }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    const field = editor.shadowRoot!.querySelector('[data-field="todo_list:label_icon_color"]')!;
    expect(field.classList.contains('color-field')).toBe(true);
    expect(field.querySelector('ha-form')).toBeNull();
    expect(field.innerHTML).toContain('#00ff00');
    await press(editor, 'color:todo_list:0|todo_list:label_icon_color');
    const pink = field.querySelector<HTMLInputElement>('[data-swatch="pink"] input')!;
    pink.checked = true;
    pink.dispatchEvent(new Event('change', { bubbles: true }));
    await editor.updateComplete;
    expect(written(editor)).toEqual([{ ...linked, label_icon_color: 'var(--pink-color)' }]);
    await press(editor, 'reset:todo_list:label_icon_color');
    expect(written(editor)).toEqual([linked]);
  });
});

describe('Belongs To: a calendar, a lane of its own, or neither (backlog item 504)', () => {
  /** The settings a list's page draws, by id. */
  const settings = (editor: Editor) =>
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
      (each) => each.dataset.setting,
    );

  /** What Belongs To shows. */
  const mode = (editor: Editor) =>
    editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-field="todo_list:lane_mode"] ha-form',
    )?.data.lane_mode;

  /** A setting's text, whitespace folded. */
  const setting = (editor: Editor, id: string) =>
    editor
      .shadowRoot!.querySelector(`[data-setting="todo_list:${id}"]`)
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();

  /** A card drawing lanes, with Anna's calendar and Ben's in a lane named Kids. */
  const laned = (list: unknown) =>
    card({
      lanes: true,
      entities: ['calendar.anna', { entity: 'calendar.ben', lane: 'Kids' }],
      todo_lists: [list],
    });

  it('writes only what each choice needs, each change one undo step', async () => {
    const editor = await mountEditor(
      laned({ entity: 'todo.chores', link_calendar: 'calendar.anna' }),
      { hass: hass() },
    );
    await press(editor, 'todo-row:0');
    expect(mode(editor)).toBe('calendar');
    const steps = reportsOf(editor).length;

    // A lane of its own takes the calendar off, and asks for the lane's name.
    await changeList(editor, 'lane_mode', 'own');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(reportsOf(editor)).toHaveLength(steps + 1);
    expect(mode(editor)).toBe('own');
    expect(settings(editor)).toContain('todo_list:lane');
    expect(settings(editor)).not.toContain('todo_list:link_calendar');
    await changeList(editor, 'lane', 'Household');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', lane: 'Household' }]);

    // A calendar takes the lane off, and asks for the calendar.
    await changeList(editor, 'lane_mode', 'calendar');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(settings(editor)).toContain('todo_list:link_calendar');
    expect(settings(editor)).not.toContain('todo_list:lane');
    await changeList(editor, 'link_calendar', 'calendar.ben');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', link_calendar: 'calendar.ben' }]);

    // Neither takes both off, and draws neither field.
    await changeList(editor, 'lane_mode', 'none');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(mode(editor)).toBe('none');
    expect(settings(editor)).not.toContain('todo_list:link_calendar');
    expect(settings(editor)).not.toContain('todo_list:lane');

    await undo(editor);
    expect(written(editor)).toEqual([{ entity: 'todo.chores', link_calendar: 'calendar.ben' }]);
    expect(mode(editor)).toBe('calendar');
  });

  it('keeps the lane’s name on the page while it is emptied to type anew', async () => {
    const editor = await mountEditor(laned({ entity: 'todo.chores', lane: 'Household' }), {
      hass: hass(),
    });
    await press(editor, 'todo-row:0');
    expect(mode(editor)).toBe('own');
    await changeList(editor, 'lane', '');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(mode(editor)).toBe('own');
    expect(settings(editor)).toContain('todo_list:lane');
    await changeList(editor, 'lane', 'Home');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', lane: 'Home' }]);
  });

  it('keeps a lane written beside a calendar on the page while it is emptied or reset', async () => {
    const both = { entity: 'todo.chores', link_calendar: 'calendar.anna', lane: 'Household' };
    const linked = { entity: 'todo.chores', link_calendar: 'calendar.anna' };
    const editor = await mountEditor(laned(both), { hass: hass() });
    await press(editor, 'todo-row:0');
    await changeList(editor, 'lane', '');
    expect(written(editor)).toEqual([linked]);
    expect(mode(editor)).toBe('calendar');
    expect(settings(editor)).toContain('todo_list:lane');
    await changeList(editor, 'lane', 'Kids');
    expect(written(editor)).toEqual([{ ...linked, lane: 'Kids' }]);
    await press(editor, 'reset:todo_list:lane');
    expect(written(editor)).toEqual([linked]);
    expect(settings(editor)).toContain('todo_list:lane');
    // Picking the calendar again draws what that choice asks for, the calendar alone.
    await changeList(editor, 'lane_mode', 'own');
    await changeList(editor, 'lane_mode', 'calendar');
    expect(settings(editor)).not.toContain('todo_list:lane');
  });

  it('takes off both members when its dropdown is cleared, as its Reset does', async () => {
    const both = { entity: 'todo.chores', link_calendar: 'calendar.anna', lane: 'Household' };
    const editor = await mountEditor(laned(both), { hass: hass() });
    await press(editor, 'todo-row:0');
    const steps = reportsOf(editor).length;
    await changeList(editor, 'lane_mode', undefined);
    expect(written(editor)).toEqual(['todo.chores']);
    expect(reportsOf(editor)).toHaveLength(steps + 1);
    expect(mode(editor)).toBe('none');
    expect(settings(editor)).not.toContain('todo_list:link_calendar');
  });

  it('forgets a choice with nothing written once its page is left', async () => {
    const editor = await mountEditor(laned('todo.chores'), { hass: hass() });
    await press(editor, 'todo-row:0');
    await changeList(editor, 'lane_mode', 'calendar');
    expect(mode(editor)).toBe('calendar');
    await press(editor, 'back-top');
    await press(editor, 'todo-row:0');
    expect(mode(editor)).toBe('none');
    expect(written(editor)).toBeUndefined();
  });

  it('resets to neither, taking off both members it decides', async () => {
    const both = { entity: 'todo.chores', link_calendar: 'calendar.anna', lane: 'Household' };
    const editor = await mountEditor(laned(both), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(control(editor, 'reset:todo_list:lane_mode')?.dataset.resetKeys).toBe(
      'link_calendar lane',
    );
    await press(editor, 'reset:todo_list:lane_mode');
    expect(written(editor)).toEqual(['todo.chores']);
    expect(mode(editor)).toBe('none');
    expect(settings(editor)).not.toContain('todo_list:link_calendar');
    expect(settings(editor)).not.toContain('todo_list:lane');
  });

  it('shows a lane written beside a calendar, which takes the place of the calendar’s', async () => {
    const both = { entity: 'todo.chores', link_calendar: 'calendar.anna', lane: 'Household' };
    const editor = await mountEditor(laned(both), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(mode(editor)).toBe('calendar');
    expect(settings(editor).slice(1, 4)).toEqual([
      'todo_list:lane_mode',
      'todo_list:link_calendar',
      'todo_list:lane',
    ]);
    expect(setting(editor, 'lane')).toContain(
      'The list goes in this lane rather than the one it would take from Anna.',
    );
    // A lane of its own keeps the lane the YAML already names, and takes the calendar off.
    await changeList(editor, 'lane_mode', 'own');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', lane: 'Household' }]);
    expect(setting(editor, 'lane')).not.toContain('rather than');
  });

  it('says a lane written beside a calendar takes its place only where it is another lane', async () => {
    // [link_calendar, lane, what the note says]: the lane the list takes from the calendar, by the
    // lane's name or the calendar's id, is where it goes without one; another lane is not.
    const takes = (name: string) =>
      `This is the lane the list takes from ${name} anyway, so the name`;
    const rather = (name: string) =>
      `The list goes in this lane rather than the one it would take from ${name}.`;
    const cases: Array<[string, string, string]> = [
      ['calendar.anna', 'calendar.anna', takes('Anna')],
      ['calendar.ben', 'Kids', takes('Ben')],
      ['calendar.ben', 'calendar.ben', takes('Ben')],
      ['calendar.anna', 'Kids', rather('Anna')],
      ['calendar.anna', 'calendar.ben', rather('Anna')],
      ['calendar.ben', 'calendar.anna', rather('Ben')],
      ['calendar.anna', 'Household', rather('Anna')],
    ];
    for (const [link, lane, note] of cases) {
      const editor = await mountEditor(
        laned({ entity: 'todo.chores', link_calendar: link, lane }),
        { hass: hass() },
      );
      await press(editor, 'todo-row:0');
      expect(mode(editor), `${link} ${lane}`).toBe('calendar');
      const text = setting(editor, 'lane');
      expect(text, `${link} ${lane}`).toContain(note);
      if (note.startsWith('This is')) expect(text, `${link} ${lane}`).not.toContain('rather than');
    }
  });

  it('reads a lane beside a calendar as the card does, in the cases a YAML can tangle', async () => {
    const noteOf = async (entities: unknown[], list: Record<string, unknown>) => {
      const editor = await mountEditor(
        card({ lanes: true, entities, todo_lists: [{ entity: 'todo.chores', ...list }] }),
        { hass: hass() },
      );
      await press(editor, 'todo-row:0');
      return setting(editor, 'lane') ?? '';
    };
    /** Any of the three notes. */
    const NOTE = /rather than|anyway|joins it/;
    const takes = (name: string) => `This is the lane the list takes from ${name} anyway`;
    const rather = (name: string) =>
      `The list goes in this lane rather than the one it would take from ${name}.`;
    const anna = 'calendar.anna';
    const ben = 'calendar.ben';
    const laned = ['calendar.anna', { entity: ben, lane: 'Kids' }];
    // A calendar the card does not show links nothing, so its lane joins whoever's it is, and a
    // link that is no calendar's id is no link at all.
    expect(
      await noteOf([{ entity: anna, lane: 'calendar.ghost' }], {
        link_calendar: 'calendar.ghost',
        lane: 'calendar.ghost',
      }),
    ).toContain('This is Anna’s lane, so the list joins it.');
    expect(await noteOf(laned, { link_calendar: 'Household', lane: 'Household' })).not.toMatch(
      NOTE,
    );
    // A lane for a calendar the card does not show puts the list in none, so it claims none.
    expect(await noteOf(laned, { link_calendar: anna, lane: 'calendar.ghost' })).not.toMatch(NOTE);
    // Ben's id written as Anna's lane: Ben's link takes the list there, so that lane is the one it
    // takes from Ben, and Ben's own lane takes its place.
    const crossed = [
      { entity: anna, lane: ben },
      { entity: ben, lane: 'Kids' },
    ];
    expect(await noteOf(crossed, { link_calendar: ben, lane: ben })).toContain(takes('Ben'));
    expect(await noteOf(crossed, { link_calendar: ben, lane: 'Kids' })).toContain(rather('Ben'));
    // A lane only an entry naming no calendar names is drawn nowhere, so no note claims it, as the
    // written lane or as the one the list would otherwise take.
    for (const lane of [ben, 'calendar.ghost']) {
      expect(
        await noteOf([{ entity: 123, lane }, ...crossed.slice(1)], { link_calendar: ben, lane }),
        lane,
      ).not.toMatch(NOTE);
    }
    expect(
      await noteOf([{ entity: 123, lane: ben }, ...crossed.slice(1)], {
        link_calendar: ben,
        lane: 'Kids',
      }),
    ).not.toMatch(NOTE);
    // A calendar in two lanes gives a list its first; the second is another lane, though Anna's.
    const twice = [
      { entity: anna, lane: 'Work' },
      { entity: anna, lane: 'School' },
    ];
    for (const lane of ['Work', anna]) {
      expect(await noteOf(twice, { link_calendar: anna, lane }), lane).toContain(takes('Anna'));
    }
    expect(await noteOf(twice, { link_calendar: anna, lane: 'School' })).toContain(rather('Anna'));
    expect(
      await noteOf([...crossed.slice(0, 1), { entity: anna, lane: 'School' }, crossed[1]], {
        link_calendar: ben,
        lane: 'School',
      }),
    ).toContain(rather('Ben'));
  });

  it('says whose lane a lane written as a calendar’s is', async () => {
    for (const [lane, name] of [
      ['calendar.anna', 'Anna'],
      ['calendar.ben', 'Ben'],
      ['Kids', 'Ben'],
    ]) {
      const editor = await mountEditor(laned({ entity: 'todo.chores', lane }), {
        hass: hass(),
      });
      await press(editor, 'todo-row:0');
      expect(mode(editor), lane).toBe('own');
      expect(setting(editor, 'lane'), lane).toContain(
        `This is ${name}’s lane, so the list joins it.`,
      );
    }
    // A name no calendar's lane uses is the list's own, and says nothing.
    const own = await mountEditor(laned({ entity: 'todo.chores', lane: 'Household' }), {
      hass: hass(),
    });
    await press(own, 'todo-row:0');
    expect(setting(own, 'lane')).not.toContain('lane, so');
  });

  it('maps every control that is no member of a list’s entry to the members it decides', () => {
    const source = readFileSync(join(process.cwd(), 'src/config/types.ts'), 'utf-8');
    const block = source.match(/export interface TodoListEntry\s*\{([\s\S]*?)\n\}/);
    if (!block) throw new Error('TodoListEntry not found in types.ts — fix this scan');
    const members = [...block[1].matchAll(/^ {2}([a-z0-9_]+)\??:/gm)].map((match) => match[1]);
    expect(members).toContain('link_calendar');
    const derived: Array<[string, ReadonlyArray<string>]> = [];
    for (const { node } of walkSchema(buildTodoListSchema('en'))) {
      if (!('selector' in node)) continue;
      const keys = todoListConfigKeys(node.name);
      for (const key of keys) expect(members, `${node.name} → ${key}`).toContain(key);
      if (!members.includes(node.name)) derived.push([node.name, keys]);
    }
    expect(derived).toEqual([
      ['lane_mode', ['link_calendar', 'lane']],
      ['label_icon_source', ['label_type', 'label']],
      ['label_image_source', ['label_type', 'label']],
    ]);
  });
});

describe('a list on calendar days in a layout that draws lanes', () => {
  const laned = (extra: Record<string, unknown> = {}) =>
    ({
      ...Config.DEFAULT_CONFIG,
      entities: [{ entity: 'calendar.anna' }, { entity: 'calendar.ben', lane: 'Kids' }],
      lanes: true,
      ...extra,
    }) as unknown as Types.Config;
  const needs = (entry: unknown, config = laned()) => TodoList.layoutsNeedingLane(entry, config);

  it('needs a lane in each layout that draws them, from its own or its calendar', () => {
    expect(needs('todo.chores')).toEqual(['list', 'column', 'grid']);
    expect(needs('todo.chores', laned({ lanes: false, time_grid: { lanes: true } }))).toEqual([
      'grid',
    ]);
    expect(needs({ entity: 'todo.chores', lane: 'Household' })).toEqual([]);
    expect(needs({ entity: 'todo.chores', lane: 'calendar.anna' })).toEqual([]);
    expect(needs({ entity: 'todo.chores', link_calendar: 'calendar.ben' })).toEqual([]);
    // A calendar the card does not show gives no lane, and a lane named as a calendar's no one's.
    expect(needs({ entity: 'todo.chores', link_calendar: 'calendar.nobody' })).toEqual([
      'list',
      'column',
      'grid',
    ]);
  });

  it('judges each layout’s lanes: Grid leaves out a calendar that keeps only all-day events', () => {
    const config = laned({
      entities: [{ entity: 'calendar.anna', event_type: 'all_day' }, { entity: 'calendar.ben' }],
    });
    // Anna has a lane in List and Columns, and none in Grid.
    expect(needs({ entity: 'todo.chores', link_calendar: 'calendar.anna' }, config)).toEqual([
      'grid',
    ]);
    expect(needs({ entity: 'todo.chores', link_calendar: 'calendar.ben' }, config)).toEqual([]);
  });

  it('says nothing where no layout draws lanes, or the list is off the days', () => {
    expect(needs('todo.chores', laned({ lanes: false }))).toEqual([]);
    expect(needs({ entity: 'todo.chores', show_in_calendar: false })).toEqual([]);
    expect(needs('todo.chores', laned({ entities: [] }))).toEqual([]);
  });

  it('is told under Show on Calendar Days, naming the layouts, and only then', async () => {
    const note = (editor: Editor) =>
      editor.shadowRoot!.querySelector('[data-setting="todo_list:show_in_calendar"]')?.textContent;
    const config = (extra: Record<string, unknown>) =>
      card({ lanes: true, todo_lists: [{ entity: 'todo.chores', ...extra }] });
    const editor = await mountEditor(config({}), { hass: hass() });
    await press(editor, 'todo-row:0');
    expect(note(editor)).toContain('Needs a lane to show in List, Columns, and Grid');
    const joined = await mountEditor(config({ lane: 'Household' }), { hass: hass() });
    await press(joined, 'todo-row:0');
    expect(note(joined)).not.toContain('Needs a lane');
    const plain = await mountEditor(card({ todo_lists: ['todo.chores'] }), { hass: hass() });
    await press(plain, 'todo-row:0');
    expect(note(plain)).not.toContain('Needs a lane');
  });
});

describe('removing the last list beside entries naming none', () => {
  it('keeps the entries the author still has to correct', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores', 7, { entity: 'calendar.family' }],
      todos: { show_notes: false },
      toolbar: { show: true, view_switcher_layouts: ['list', 'todos'] },
    });
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="more:todo:0"]')!.click();
    await editor.updateComplete;
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="strip:todo:0:remove"]')!.click();
    await editor.updateComplete;
    // What the list brought goes; the two entries are still the YAML the author wrote.
    expect(lastConfig(editor)).toEqual({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      todo_lists: [7, { entity: 'calendar.family' }],
      toolbar: { show: true, view_switcher_layouts: ['list'] },
    });
  });
});
