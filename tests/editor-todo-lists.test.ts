/**
 * The editor's to-do lists (spec §18.1, §18.2, §18.5, §18.6), on a card of profiles (backlog item
 * 821): adding one through Add, a list's own page, opened from its profile's and written through its
 * keyed owner, the last list's removal returning the editor to one without lists, and the hints a
 * card with lists can need. Read off the mounted editor, as a user meets it.
 *
 * Every name is invented.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  changeField,
  chooseResult,
  fakeHass,
  goOverview,
  goPage,
  lastPages as lastConfig,
  mountEditor,
  pageReportsOf as reportsOf,
  resultRows,
  searchFor,
  storedEntries,
  storedLists,
} from './helpers/editor-host';
import { serializeDocument } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { DRAWN_VIEWS } from '../src/config/views';
import { editorEntityIds } from '../src/rendering/editor/hass-key';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import * as TodoList from '../src/rendering/editor/todo-list';
import * as PickView from '../src/rendering/editor/views/pick';
import * as Helpers from '../src/utils/helpers';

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

/** A card from before profiles with Anna's calendar, beside the options given, upgraded on open. */
function card(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { config_version: V, entities: ['calendar.anna'], ...extra };
}

/** Anna's profile, holding her calendar. */
const ANNA = { id: 'anna', calendars: ['calendar.anna'] };

/** A profile of its own for a list, named by the list's object id, as the upgrade gives one. */
function listProfile(item: unknown): Record<string, unknown> {
  const entity = typeof item === 'string' ? item : (item as { entity: string }).entity;
  return { id: entity.replace(/^todo\./, ''), todo_lists: [item] };
}

/** A profile with a color, written after its id as Add writes it. */
function colored(profile: Record<string, unknown>, color: string): Record<string, unknown> {
  const { id, ...rest } = profile;
  return { id, color, ...rest };
}

/** A card in the profile shape: Anna's, then a profile for each list given, beside the options. */
function profiled(lists: unknown[] = [], extra: Record<string, unknown> = {}) {
  return { config_version: V, profiles: [ANNA, ...lists.map(listProfile)], ...extra };
}

/** A card of lists alone in the profile shape, a profile for each. */
function listsAlone(lists: unknown[], extra: Record<string, unknown> = {}) {
  return { config_version: V, profiles: lists.map(listProfile), ...extra };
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

/** The overview's blocks, by their `data-heading`, in order. */
function blocks(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll<HTMLElement>('.overview > section[data-heading]')]
    .map((block) => block.dataset.heading!)
    .filter(Boolean);
}

/** The profile a list is under, by the list's entity, as the editor holds it. */
function ownerOfList(editor: Editor, entity: string): string {
  const lists = (editor as unknown as { _config: { todo_lists?: unknown[] } })._config.todo_lists;
  const found = (lists ?? []).find(
    (each) => (each as { entity?: unknown } | undefined)?.entity === entity,
  ) as { _ownerId?: unknown } | undefined;
  if (typeof found?._ownerId !== 'string') throw new Error(`No profile holds ${entity}`);
  return found._ownerId;
}

/** Opens a list's page from its profile's, as a user does: the overview, the profile, the list. */
async function openList(editor: Editor, entity: string): Promise<void> {
  await goOverview(editor);
  await press(editor, `profile-row:${ownerOfList(editor, entity)}`);
  await press(editor, `child:list:${entity}`);
}

/** Picks a list in Add's picker and presses Add. */
async function addList(editor: Editor, entity: string): Promise<void> {
  await press(editor, 'add');
  const form = editor.shadowRoot!.querySelector('[data-focus="add-picker"] ha-form')!;
  form.dispatchEvent(
    new CustomEvent('value-changed', { detail: { value: { pick: entity } }, bubbles: true }),
  );
  await editor.updateComplete;
  await press(editor, 'add-confirm');
}

/** The lists the editor last wrote, across its profiles, in a list entry's spelling. */
function written(editor: Editor): unknown[] {
  return storedLists(lastConfig(editor));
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

/** The settings the open page draws, by id. */
function settings(editor: Editor): Array<string | undefined> {
  return [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting]')].map(
    (each) => each.dataset.setting,
  );
}

describe('adding a to-do list', () => {
  it('is Add’s, one button under Profiles, whose picker finds calendars and lists', async () => {
    const editor = await mountEditor(profiled(), { hass: hass() });
    const button = control(editor, 'add')!;
    expect(button.textContent?.trim()).toBe('Add');
    expect(button.classList.contains('add-action')).toBe(true);
    expect(editor.shadowRoot!.querySelectorAll('.add-action')).toHaveLength(1);
    expect(button.closest('[data-heading="calendars"]')).not.toBeNull();
    await press(editor, 'add');
    expect(editor.shadowRoot!.querySelector('[data-add-dialog]')).not.toBeNull();
    const form = editor.shadowRoot!.querySelector<HTMLElement & { schema: unknown }>(
      '[data-focus="add-picker"] ha-form',
    )!;
    // Nothing is left out: a calendar can be added to another profile, and a list moves here.
    expect(form.schema).toEqual([
      { name: 'pick', selector: { entity: { filter: { domain: ['calendar', 'todo'] } } } },
    ]);
    expect(control(editor, 'add-confirm')?.hasAttribute('disabled')).toBe(true);
    await press(editor, 'add-cancel');
    expect(editor.shadowRoot!.querySelector('[data-add-dialog]')).toBeNull();
    expect(control(editor, 'add')).not.toBeNull();
  });

  it('closes Add on Escape, focus back on its button, and the dialog stays open', async () => {
    const editor = await mountEditor(card(), { hass: hass() });
    await press(editor, 'add');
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
    expect(editor.shadowRoot!.activeElement).toBe(control(editor, 'add'));
  });

  it('writes the first list, the switcher’s To-dos with it, as one step, and opens its profile', async () => {
    const plain = profiled([], {
      toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
    });
    const editor = await mountEditor(plain, { hass: hass() });
    await addList(editor, 'todo.chores');
    expect(reportsOf(editor)).toHaveLength(1);
    expect(written(editor)).toEqual(['todo.chores']);
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month', 'todos'],
    });
    // A profile of its own, after Anna's, whose page opens.
    const profiles = lastConfig(editor)?.profiles as Array<{ id: string }>;
    expect(profiles.map((profile) => profile.id)).toEqual(['anna', 'chores']);
    expect(editor.shadowRoot!.querySelector('[data-page="profile:chores"]')).not.toBeNull();
    await undo(editor);
    expect(lastConfig(editor)).toEqual(plain);
  });

  it('leaves later lists’ switcher alone', async () => {
    const editor = await mountEditor(
      profiled(['todo.chores'], {
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    expect(control(editor, 'add')?.closest('[data-heading="calendars"]')).not.toBeNull();
    await addList(editor, 'todo.groceries');
    expect(written(editor)).toEqual(['todo.chores', 'todo.groceries']);
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month'],
    });
  });

  it('says a list already on the card moves here, and moves it once Add is pressed', async () => {
    const editor = await mountEditor(profiled(['todo.chores']), { hass: hass() });
    await press(editor, 'add');
    const name = editor.shadowRoot!.querySelector('[data-focus="add-name"] ha-form')!;
    name.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { name: 'Ben' } }, bubbles: true }),
    );
    await editor.updateComplete;
    const form = editor.shadowRoot!.querySelector('[data-focus="add-picker"] ha-form')!;
    form.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { pick: 'todo.chores' } } }),
    );
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.add-picked')?.textContent).toContain(
      'Under Chores now. It moves here.',
    );
    expect(control(editor, 'add-confirm')?.hasAttribute('disabled')).toBe(false);
    await press(editor, 'add-confirm');
    // The list is on the card once, under Ben.
    expect(written(editor)).toEqual(['todo.chores']);
    const profiles = lastConfig(editor)?.profiles as Array<{ id: string; todo_lists?: unknown }>;
    expect(profiles.find((profile) => profile.id === 'ben')?.todo_lists).toEqual(['todo.chores']);
    expect(editor.shadowRoot!.querySelector('[data-page="profile:ben"]')).not.toBeNull();
  });
});

describe('lists on the overview and in search', () => {
  it('draws Profiles first on a card of lists alone, and withholds Layouts', async () => {
    const editor = await mountEditor(listsAlone(['todo.chores', 'todo.groceries']), {
      hass: hass(),
    });
    expect(blocks(editor).slice(0, 2)).toEqual(['calendars', 'starting_layout']);
    const calendars = editor.shadowRoot!.querySelector('[data-heading="calendars"]')!;
    expect(
      [...calendars.querySelectorAll<HTMLElement>('[data-profile]')].map(
        (row) => row.dataset.profile,
      ),
    ).toEqual(['chores', 'groceries']);
    expect(calendars.querySelector('.cal-empty')).toBeNull();
    expect(calendars.querySelector('[data-focus="add"]')).not.toBeNull();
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
      profiled(['todo.chores', { entity: 'todo.groceries', label: 'person.anna' }]),
      { hass: hass() },
    );
    await searchFor(editor, 'Show on Calendar Days');
    const rowsFor = (id: string) => resultRows(editor).filter((row) => row.id === id);
    expect(rowsFor('todo_list:show_in_calendar').map((row) => row.crumbs)).toEqual([
      // Each list under a profile named after it, which the trail does not say twice.
      'Profiles › Chores',
      'Profiles › Groceries',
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
      'Profiles › Groceries',
    ]);

    // On a card with lists alone, what needs a calendar is sent to the Profiles block.
    const alone = await mountEditor(listsAlone(['todo.chores']), { hass: hass() });
    await searchFor(alone, 'Show on Calendar Days');
    const wait = resultRows(alone).find((row) => row.id === 'todo_list:show_in_calendar')!;
    expect(wait.tag).toMatch(/calendar/i);
    await chooseResult(alone, wait.key);
    expect(alone.shadowRoot!.activeElement?.closest('[data-heading="calendars"]')).not.toBeNull();
  });

  it('reorders a list’s profile by the keyboard grab, one step, the list’s page keeping its list', async () => {
    const editor = await mountEditor(profiled(['todo.chores', 'todo.groceries', 'todo.inbox']), {
      hass: hass(),
    });
    const handle = control(editor, 'handle:profile:chores')!;
    const key = (code: string) =>
      handle.dispatchEvent(
        new KeyboardEvent('keydown', { key: code, bubbles: true, composed: true }),
      );
    const steps = reportsOf(editor).length;
    key(' ');
    await editor.updateComplete;
    key('ArrowDown');
    await editor.updateComplete;
    key(' ');
    await editor.updateComplete;
    expect(reportsOf(editor)).toHaveLength(steps + 1);
    expect(written(editor)).toEqual(['todo.groceries', 'todo.chores', 'todo.inbox']);
    await undo(editor);
    expect(written(editor)).toEqual(['todo.chores', 'todo.groceries', 'todo.inbox']);
    // Inbox's page, opened from its profile's, is Inbox's after the moves.
    await openList(editor, 'todo.inbox');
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

  it('removes a list from its page, keeping the other lists and an Undo', async () => {
    const editor = await mountEditor(
      profiled(['todo.chores', { entity: 'todo.groceries', name: 'Food' }]),
      { hass: hass() },
    );
    await openList(editor, 'todo.chores');
    expect(control(editor, 'todo-list-remove')?.textContent?.trim()).toBe('Remove Chores');
    await press(editor, 'todo-list-remove');
    expect(written(editor)).toEqual([{ entity: 'todo.groceries', name: 'Food' }]);
    expect(editor.shadowRoot!.querySelector('[data-status-bar]')?.textContent).toContain(
      'Removed Chores',
    );
    await press(editor, 'status-undo');
    expect(written(editor)).toEqual(['todo.chores', { entity: 'todo.groceries', name: 'Food' }]);
  });
});

describe('removing the last list', () => {
  /**
   * The overview's blocks, one node to a line, from Profiles down: what a card draws,
   * without the search row above them, whose Undo names the session's last step. A style a later
   * render set reads with a space after its colon, which its first render does not write; that is
   * Lit's, not the card's.
   */
  const overview = (editor: Editor): string => {
    expect(editor.isConnected).toBe(true);
    const lines = serializeDocument().split('\n');
    return (
      lines
        .slice(
          lines.findIndex((line) => line.includes('data-heading="calendars"')),
          lines.findIndex((line) => line.includes('class="live-region"')),
        )
        // An empty comment is a Lit part's marker, which draws nothing: a part the removal line
        // stood in may leave one behind among the profile rows.
        .filter((line) => line.trim() !== '#comment ""')
        .map((line) =>
          line.replace(
            /style="([^"]*)"/,
            (_, css: string) => `style="${css.replace(/:\s*/g, ': ')}"`,
          ),
        )
        .join('\n')
    );
  };

  it('returns the editor to the one a card without lists draws, in one step', async () => {
    const plain = profiled([], {
      toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
    });
    const before = await mountEditor(plain, { hass: hass() });
    const expected = overview(before);
    before.remove();

    const editor = await mountEditor(plain, { hass: hass() });
    await addList(editor, 'todo.chores');
    // A write after the add, so the removal is not the step right after it.
    await openList(editor, 'todo.chores');
    await changeList(editor, 'name', 'House');
    // The list's own Remove takes the list and the profile Add made for it.
    await press(editor, 'todo-list-remove');
    await goOverview(editor);
    await press(editor, 'profile-row:chores');
    await press(editor, 'profile-remove');
    // Full size goes on offering every layout, as the card's list never narrowed it.
    expect(lastConfig(editor)).toEqual({
      ...plain,
      overlay: { toolbar: { view_switcher_layouts: [...DRAWN_VIEWS] } },
    });
    (editor as unknown as { _closeStatus(): void })._closeStatus();
    await editor.updateComplete;
    await goOverview(editor);
    expect(overview(editor)).toBe(expected);
  });

  it('takes back the switcher’s To-dos the first list brought, within the session that saw it', async () => {
    const editor = await mountEditor(
      profiled([], { toolbar: { show: true, view_switcher_layouts: ['list', 'month'] } }),
      { hass: hass() },
    );
    await addList(editor, 'todo.chores');
    await openList(editor, 'todo.chores');
    await press(editor, 'todo-list-remove');
    expect(written(editor)).toEqual([]);
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month'],
    });
  });

  it('takes the To-dos page and the list’s page out of reach, so Undo’s return opens neither', async () => {
    const editor = await mountEditor(profiled(['todo.chores']), { hass: hass() });
    await openList(editor, 'todo.chores');
    await press(editor, 'todo-list-remove');
    expect(editor.shadowRoot!.querySelector('[data-page^="todo_list"]')).toBeNull();
    await undo(editor);
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe('Chores');
    await press(editor, 'redo');
    expect(editor.shadowRoot!.querySelector('[data-page^="todo_list"]')).toBeNull();
    expect(control(editor, 'nav:todos')).toBeNull();
  });
});

describe('a list’s page', () => {
  /** The open page's headings, by title, in order. */
  const headings = (editor: Editor): string[] =>
    [...editor.shadowRoot!.querySelectorAll('.page-group > .heading')].map(
      (heading) => heading.textContent?.trim() ?? '',
    );

  it('holds Name & Look, Where It Appears and What This List Can Do, then Remove', async () => {
    const editor = await mountEditor(profiled(['todo.chores']), { hass: hass() });
    await openList(editor, 'todo.chores');
    expect(editor.shadowRoot!.querySelector('.page-sub, .page-head')?.textContent).toContain(
      'todo.chores',
    );
    // Who Sees It, the lane and the chip are its profile's now, on the profile's page.
    expect(headings(editor)).toEqual(['Name & Look', 'Where It Appears', 'What This List Can Do']);
    expect(settings(editor)).toEqual([
      'todo_list:name',
      'todo_list:color',
      'todo_list:show_avatar',
      'todo_list:label_type',
      'todo_list:text_scale',
      'todo_list:hide_when_empty',
      'todo_list:show_in_calendar',
    ]);
    expect(control(editor, 'edit-owner')).not.toBeNull();
    // Until one is chosen, its profile's, followed by name (DESIGN A28).
    expect(
      editor.shadowRoot!.querySelector('[data-field="todo_list:color"]')?.textContent,
    ).toContain('Same as Chores');
    expect(
      editor.shadowRoot!.querySelector('[data-todo-facts]')?.textContent?.replace(/\s+/g, ' '),
    ).toContain(
      'Add · Check off · Rename · Delete · Due dates · Times · Notes Set by its integration.',
    );
    expect(control(editor, 'todo-list-remove')?.textContent?.trim()).toBe('Remove Chores');
  });

  it('writes its own entry by key, keeping what the YAML holds unchanged', async () => {
    const editor = await mountEditor(
      profiled(['todo.chores', { entity: 'todo.groceries', show_in_calendar: true }], {
        todos: { allow_edit: true },
      }),
      { hass: hass() },
    );
    await openList(editor, 'todo.groceries');
    await changeList(editor, 'name', 'Shopping');
    expect(lastConfig(editor)).toEqual(
      profiled(
        ['todo.chores', { entity: 'todo.groceries', show_in_calendar: true, name: 'Shopping' }],
        { todos: { allow_edit: true } },
      ),
    );
    // Reset takes the member off, and a bare entry is written as its id.
    await changeList(editor, 'show_in_calendar', false);
    expect(written(editor)[1]).toEqual({
      entity: 'todo.groceries',
      show_in_calendar: false,
      name: 'Shopping',
    });
    await press(editor, 'reset:todo_list:name');
    await press(editor, 'reset:todo_list:show_in_calendar');
    expect(written(editor)).toEqual(['todo.chores', 'todo.groceries']);
  });

  it('writes Hide When Empty on the list’s own entry, and takes it off again (#1365)', async () => {
    const editor = await mountEditor(profiled(['todo.chores', 'todo.groceries']), {
      hass: hass(),
    });
    await openList(editor, 'todo.groceries');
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
      profiled([{ entity: 'todo.chores', name: 42, color: 9, show_in_calendar: true }]),
      { hass: hass() },
    );
    await openList(editor, 'todo.chores');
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

    const words = await mountEditor(profiled([{ entity: 'todo.chores', show_in_calendar: 'no' }]), {
      hass: hass(),
    });
    await openList(words, 'todo.chores');
    await press(words, 'reset:todo_list:show_in_calendar');
    expect(written(words)).toEqual(['todo.chores']);
  });

  it('stays on its list after a removal above it, and a late change reaches it alone', async () => {
    const editor = await mountEditor(profiled(['todo.chores', 'todo.groceries']), {
      hass: hass(),
    });
    await openList(editor, 'todo.groceries');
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
    const editor = await mountEditor(listsAlone(['todo.chores']), { hass: hass() });
    await openList(editor, 'todo.chores');
    // Hide When Empty keeps Where It Appears on a card of lists alone (#1365); Show on Calendar
    // Days, withheld, says why in its place.
    expect(headings(editor)).toEqual(['Name & Look', 'Where It Appears', 'What This List Can Do']);
    const where = [...editor.shadowRoot!.querySelectorAll('.page-group')].find((group) =>
      group.querySelector('.heading')?.textContent?.includes('Where It Appears'),
    );
    expect(where?.querySelector('[data-setting="todo_list:hide_when_empty"]')).not.toBeNull();
    expect(where?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Show on Calendar Days Appears once the card has a calendar.',
    );
  });

  it('says nothing of a lane under Show on Calendar Days where its profile has one', async () => {
    // A list's to-dos take its profile's lane (backlog item 821): Anna's, beside her calendar.
    const editor = await mountEditor(
      {
        config_version: V,
        lanes: true,
        profiles: [{ ...ANNA, todo_lists: ['todo.chores'] }],
      },
      { hass: hass() },
    );
    await openList(editor, 'todo.chores');
    const note = editor.shadowRoot!.querySelector(
      '[data-setting="todo_list:show_in_calendar"]',
    )?.textContent;
    expect(note).toBeDefined();
    expect(note).not.toContain('Needs a lane');
  });

  it('shows each label field’s helper for the value it speaks of, as a calendar’s page does', async () => {
    /** Each label field's helper behind its ⓘ, on the list's page. */
    const helpers = async (label: unknown) => {
      const editor = await mountEditor(profiled([{ entity: 'todo.chores', label }]), {
        hass: hass(),
      });
      await openList(editor, 'todo.chores');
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
    const editor = await mountEditor(profiled(['todo.groceries']), { hass: hass() });
    await openList(editor, 'todo.groceries');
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
  it('offers To-dos for the switcher where it leaves it out, under Profiles and on the To-dos page', async () => {
    const editor = await mountEditor(
      profiled(['todo.chores'], {
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      { hass: hass() },
    );
    const hint = () => editor.shadowRoot!.querySelector('[data-hint="not-in-switcher"]');
    expect(hint()?.textContent).toContain('To-do isn’t in the layout switcher');
    expect(hint()?.previousElementSibling?.getAttribute('data-heading')).toBe('calendars');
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
      profiled(['todo.chores'], {
        view: 'todos',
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
      {
        config_version: V,
        profiles: [ANNA, { id: 'ben', calendars: ['calendar.ben'] }, listProfile('todo.chores')],
      },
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
    await openList(editor, 'todo.chores');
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

  it('moves a to-do list listed among the calendars to its profile’s lists, in one step', async () => {
    const editor = await mountEditor(
      {
        config_version: V,
        profiles: [{ id: 'anna', calendars: ['calendar.anna', 'todo.groceries'] }],
      },
      { hass: hass() },
    );
    await press(editor, 'move-to-lists:todo.groceries');
    expect(reportsOf(editor)).toHaveLength(1);
    expect(storedEntries(lastConfig(editor))).toEqual(['calendar.anna']);
    expect(written(editor)).toEqual(['todo.groceries']);
    await undo(editor);
    expect(storedEntries(lastConfig(editor))).toEqual(['calendar.anna', 'todo.groceries']);
    expect(written(editor)).toEqual([]);
  });

  it.each([
    [
      'Reset on a lock written as neither on nor off',
      profiled(['todo.chores'], { todos: { allow_edit: 'no' } }),
      'todos',
      'lock-reset:allow_edit',
      '[data-field="card:todos.allow_edit"]',
    ],
    [
      'Add To-do to Switcher under Profiles',
      profiled(['todo.chores'], {
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      undefined,
      'add-todos-to-switcher:overview',
      '[data-heading="calendars"] .heading',
    ],
    [
      'Add To-do to Switcher on the To-dos page',
      profiled(['todo.chores'], {
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      }),
      'todos',
      'add-todos-to-switcher:page',
      '.page-title',
    ],
    [
      'Hide From Calendar',
      {
        config_version: V,
        profiles: [ANNA, { id: 'ben', calendars: ['calendar.ben'] }, listProfile('todo.chores')],
      },
      'todo.chores',
      'hide-from-calendar',
      '[data-field="todo_list:show_in_calendar"]',
    ],
    [
      'Move to To-do Lists',
      {
        config_version: V,
        profiles: [
          { id: 'anna', calendars: ['calendar.anna', 'todo.groceries'] },
          listProfile('todo.chores'),
        ],
      },
      undefined,
      'move-to-lists:todo.groceries',
      '[data-heading="calendars"] .heading',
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
      else if (open !== undefined) await openList(editor, open);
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
      profiled(['todo.chores'], { todos: { allow_edit: 'no', allow_delete: 'no' } }),
      'lock-reset:allow_edit',
      'lock-reset:allow_delete',
      '[data-field="card:todos.allow_edit"]',
    ],
    [
      'the first of two Move to To-do Lists',
      {
        config_version: V,
        profiles: [
          { id: 'anna', calendars: ['calendar.anna', 'todo.groceries', 'todo.inbox'] },
          listProfile('todo.chores'),
        ],
      },
      'move-to-lists:todo.groceries',
      'move-to-lists:todo.inbox',
      '[data-focus="move-to-lists:todo.inbox"]',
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
      expect(editor.shadowRoot!.activeElement).not.toBe(control(editor, other));
      expect(editor.shadowRoot!.activeElement).not.toBeNull();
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

  it('says a to-do list is listed among the calendars, under Profiles, and moves it in one step', async () => {
    const editor = await mountEditor(
      {
        config_version: V,
        profiles: [{ id: 'anna', calendars: ['calendar.anna', 'todo.groceries'] }],
        toolbar: { show: true, view_switcher_layouts: ['list', 'month'] },
      },
      { hass: hass() },
    );
    expect(hints(editor)).toEqual([
      'among-calendars:todo.groceries: Groceries is a to-do list among the calendars, where the card can’t read it. Move to To-do Lists',
    ]);
    const hint = editor.shadowRoot!.querySelector('[data-hint="among-calendars:todo.groceries"]');
    expect(hint?.previousElementSibling?.getAttribute('data-heading')).toBe('calendars');

    // The card's first list, so the switcher offers To-dos with it, as Add does.
    await press(editor, 'move-to-lists:todo.groceries');
    expect(reportsOf(editor)).toHaveLength(1);
    expect(storedEntries(lastConfig(editor))).toEqual(['calendar.anna']);
    expect(written(editor)).toEqual(['todo.groceries']);
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month', 'todos'],
    });
    expect(hints(editor)).toEqual([]);
    await undo(editor);
    expect(storedEntries(lastConfig(editor))).toEqual(['calendar.anna', 'todo.groceries']);
    expect(lastConfig(editor)?.toolbar).toEqual({
      show: true,
      view_switcher_layouts: ['list', 'month'],
    });
    expect(written(editor)).toEqual([]);
  });

  it('moves a list that is the only entry, leaving a card of lists alone', async () => {
    const editor = await mountEditor(
      { config_version: V, profiles: [{ id: 'groceries', calendars: ['todo.groceries'] }] },
      { hass: hass() },
    );
    await press(editor, 'move-to-lists:todo.groceries');
    expect(storedEntries(lastConfig(editor))).toEqual([]);
    expect(written(editor)).toEqual(['todo.groceries']);
    const layouts = editor.shadowRoot!.querySelector('[data-heading="starting_layout"]');
    expect(layouts?.querySelector('.hint')?.textContent?.trim()).toBe(
      'Layouts apply once the card has a calendar.',
    );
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

  it('opens the page of the list a row, a block or a My Lists row belongs to, and a chip its profile', async () => {
    const editor = await mountEditor(card({ todo_lists: ['todo.chores', 'todo.groceries'] }), {
      hass: hass(),
    });
    for (const [attributes, page] of [
      [{ class: 'todo-row', 'data-key': 'uid\ntodo.groceries\nm1' }, 'todo_list:1'],
      [{ class: 'todo-rail-row', 'data-at': 'list:todo.chores' }, 'todo_list:0'],
      // A filter chip is a profile's (backlog item 821), which opens the profile's page, a list
      // alone in its profile included; the list's own row in the filter's menu opens the list.
      [
        { class: 'legend-chip todo-list', 'data-calendar': 'profile:groceries' },
        'profile:groceries',
      ],
      [{ class: 'legend-menu-row todo-list', 'data-calendar': 'todo.chores' }, 'todo_list:0'],
      // A part naming a list the card no longer holds opens nothing.
      [{ class: 'todo-group', 'data-group': 'fold:todo.inbox' }, 'overview'],
    ] as const) {
      // Each from the overview: Back from a list's page goes up to its profile's.
      await goOverview(editor);
      await pick(editor, part(attributes));
      expect(open(editor), JSON.stringify(attributes)).toBe(page);
    }
  });

  it('opens the To-dos page for the view, or Profiles on a card without a calendar', async () => {
    const mixed = await mountEditor(profiled(['todo.chores']), { hass: hass() });
    await pick(mixed, part({ class: 'todo-rail' }));
    expect(open(mixed)).toBe('todos');

    const alone = await mountEditor(listsAlone(['todo.chores']), { hass: hass() });
    await pick(alone, part({ class: 'todo-rail' }));
    expect(open(alone)).toBe('overview');
    // happy-dom's `activeElement` throws where focus went nowhere; a browser answers null.
    const focused = () => {
      try {
        return alone.shadowRoot!.activeElement;
      } catch {
        return null;
      }
    };
    expect(focused()?.closest('[data-heading]')?.getAttribute('data-heading')).toBe('calendars');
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
   * A card whose YAML holds what a write must keep: a switcher's list in its author's order, one of
   * full size's own, an authored default, and an opacity the card cannot read, which an edit of another setting
   * drops (`value.ts` › `toStoredConfig`).
   */
  const yaml = (lists: unknown[], extra: Record<string, unknown> = {}) =>
    profiled(lists, {
      title: 'Family',
      days_to_show: 7,
      toolbar: { show: true, view_switcher_layouts: ['month', 'list', 'todos'] },
      past_event_opacity: 'faint',
      overlay: { toolbar: { view_switcher_layouts: [...DRAWN_VIEWS, 'todos'] } },
      ...extra,
    });
  const LISTS = ['todo.chores', { entity: 'todo.groceries', color: 'red' }];

  /** Byte for byte: the same values, every key in the same place. */
  const exactly = (config: unknown) => JSON.stringify(config);

  it('adds and removes a list, and adds To-dos to the switcher, changing nothing else', async () => {
    const add = await mountEditor(yaml(LISTS), { hass: hass() });
    await addList(add, 'todo.inbox');
    const added = yaml([...LISTS, 'todo.inbox']);
    // Add's Automatic color (DESIGN A21): the swatch farthest from the accent, Groceries' red and
    // Chores' palette purple.
    added.profiles[3] = colored(added.profiles[3], 'var(--light-green-color)');
    expect(lastConfig(add)).toEqual(added);
    expect(exactly(lastConfig(add))).toBe(exactly(added));

    const remove = await mountEditor(yaml(LISTS), { hass: hass() });
    await openList(remove, 'todo.groceries');
    await press(remove, 'todo-list-remove');
    // The list's profile stays, holding nothing, for Remove on its page to take.
    const removed = yaml(LISTS);
    removed.profiles[2] = { id: 'groceries' };
    expect(exactly(lastConfig(remove))).toBe(exactly(removed));

    // The switcher's line, which the hint writes To-dos onto, is kept with its other members.
    const switcher = { show: true, view_switcher_layouts: ['month', 'list'] };
    // Neither switcher offers To-do: the card's hint adds it to the card's.
    const overlay = { toolbar: { view_switcher_layouts: [...DRAWN_VIEWS] } };
    const hint = await mountEditor(yaml(LISTS, { toolbar: switcher, overlay }), { hass: hass() });
    await press(hint, 'add-todos-to-switcher:overview');
    expect(exactly(lastConfig(hint))).toBe(
      exactly(
        yaml(LISTS, {
          toolbar: {
            ...switcher,
            view_switcher_layouts: [...switcher.view_switcher_layouts, 'todos'],
          },
          overlay,
        }),
      ),
    );
  });

  // Adding the card's first list, editing it and removing it with its profile gives the YAML back
  // as it was, but for spec §18.5's four exceptions, of which only the first can arise here: a
  // `todos:` block written beforehand goes with the last list. Each step leaves every line it does
  // not change as written.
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
        profiles: [ANNA],
        ...extra,
        title: 'Family',
      } as Record<string, unknown>;
      // The YAML with the list's profile after Anna's, the first list's To-dos on a written
      // switcher list.
      const withList = (item: unknown) => {
        const yaml: Record<string, unknown> = {
          ...structuredClone(original),
          ...(fullSize && { overlay: fullSize([...DRAWN_VIEWS, 'todos']) }),
        };
        const toolbar = yaml.toolbar as Record<string, unknown> | undefined;
        if (Array.isArray(toolbar?.view_switcher_layouts)) {
          toolbar.view_switcher_layouts = [...toolbar.view_switcher_layouts, 'todos'];
        }
        // Add's Automatic color (DESIGN A21): the swatch farthest from the card's accent.
        return { ...yaml, profiles: [ANNA, colored(listProfile(item), 'var(--pink-color)')] };
      };
      // A list of the switcher's never narrowed what full size offers, which the first save says.
      const listed =
        Helpers.isConfigBlock(original.toolbar) &&
        original.toolbar.view_switcher_layouts !== undefined;
      const fullSize =
        listed && ((layouts: string[]) => ({ toolbar: { view_switcher_layouts: layouts } }));
      const editor = await mountEditor(structuredClone(original), { hass: hass() });

      await addList(editor, 'todo.chores');
      expect(exactly(lastConfig(editor))).toBe(exactly(withList('todo.chores')));

      // On the list's page: a new name, a color, then Reset on the name.
      await openList(editor, 'todo.chores');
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

      await press(editor, 'todo-list-remove');
      await goOverview(editor);
      await press(editor, 'profile-row:chores');
      await press(editor, 'profile-remove');
      const back = { ...original, ...(fullSize && { overlay: fullSize([...DRAWN_VIEWS]) }) };
      if (goes !== undefined) delete back[goes];
      expect(exactly(lastConfig(editor))).toBe(exactly(back));
    },
  );
});

describe('a change the YAML makes to the lists from outside', () => {
  /** The open page's list, by its title, and its key. */
  const opened = (editor: Editor) => [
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
    const editor = await mountEditor(profiled(['todo.chores', 'todo.groceries']), {
      hass: hass(),
    });
    await openList(editor, 'todo.groceries');
    expect(opened(editor)).toEqual(['todo_list:1', 'Groceries']);
    const form = nameForm(editor);

    editor.setConfig(profiled(['todo.groceries', 'todo.chores']) as unknown as Types.Config);
    await editor.updateComplete;
    expect(opened(editor)).toEqual(['todo_list:1', 'Groceries']);

    await late(editor, form, 'Food');
    expect(written(editor)).toEqual([{ entity: 'todo.groceries', name: 'Food' }, 'todo.chores']);
    expect(opened(editor)).toEqual(['todo_list:1', 'Food']);
  });

  it('closes a list’s page the YAML removed, and its late change writes nothing', async () => {
    const editor = await mountEditor(profiled(['todo.chores', 'todo.groceries']), {
      hass: hass(),
    });
    await openList(editor, 'todo.groceries');
    const form = nameForm(editor);

    // A new list where Groceries was takes a key of its own, not Groceries'.
    editor.setConfig(profiled(['todo.chores', 'todo.inbox']) as unknown as Types.Config);
    await editor.updateComplete;
    expect(opened(editor)[0]).not.toBe('todo_list:1');

    await late(editor, form, 'Food');
    expect(reportsOf(editor)).toHaveLength(0);
    await openList(editor, 'todo.inbox');
    expect(opened(editor)).toEqual(['todo_list:2', 'Inbox']);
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

  it('offers what the label’s shape calls for, as a calendar’s page does', async () => {
    const editor = await mountEditor(
      profiled([{ entity: 'todo.chores', label: 'home-assistant' }]),
      { hass: labeledHass() },
    );
    await openList(editor, 'todo.chores');
    // Following Home Assistant there is no icon to pick, only its color.
    expect(settings(editor)).toEqual([
      'todo_list:name',
      'todo_list:color',
      'todo_list:show_avatar',
      'todo_list:label_type',
      'todo_list:label_icon_source',
      'todo_list:label_icon_color',
      'todo_list:text_scale',
      'todo_list:hide_when_empty',
      'todo_list:show_in_calendar',
    ]);
    const help = editor.shadowRoot!.querySelector(
      '[data-setting="todo_list:label_icon_source"] .setting-help',
    );
    expect(help?.textContent).toContain('Lists without one keep their dot.');
  });

  it('takes no label from a link_calendar written on it, which the card ignores', async () => {
    // In the profile model a list's `link_calendar` gives it nothing (`config/profiles.ts`), so its
    // page must not show the calendar's icon as the list's own label.
    const editor = await mountEditor(
      {
        config_version: V,
        profiles: [
          {
            id: 'anna',
            calendars: [{ entity: 'calendar.anna', label: 'mdi:star' }],
            todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.anna' }],
          },
        ],
      },
      { hass: labeledHass() },
    );
    await openList(editor, 'todo.chores');
    // No label of its own: no icon source, as a list writing none shows.
    expect(settings(editor)).not.toContain('todo_list:label_icon_source');
    // The control: a list writing the icon itself shows it.
    const own = await mountEditor(
      {
        config_version: V,
        profiles: [{ id: 'anna', todo_lists: [{ entity: 'todo.chores', label: 'mdi:star' }] }],
      },
      { hass: labeledHass() },
    );
    await openList(own, 'todo.chores');
    expect(settings(own)).toContain('todo_list:label_icon_source');
  });

  it('writes a person’s picture, Home Assistant’s icon and a custom one, as a calendar’s', async () => {
    const editor = await mountEditor(profiled(['todo.chores']), { hass: labeledHass() });
    await openList(editor, 'todo.chores');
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
      profiled([{ entity: 'todo.chores', label: 'home-assistant' }]),
      { hass: labeledHass() },
    );
    await openList(editor, 'todo.chores');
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
      profiled([{ entity: 'todo.chores', label: '🧹', name: 'House' }]),
      { hass: labeledHass() },
    );
    await openList(editor, 'todo.chores');
    await press(editor, 'reset:todo_list:label');
    expect(written(editor)).toEqual([{ entity: 'todo.chores', name: 'House' }]);
  });
});
