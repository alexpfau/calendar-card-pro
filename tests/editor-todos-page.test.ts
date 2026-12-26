/**
 * The editor on a card with to-do lists (spec §18.1, §18.3, §18.4): the To-dos page and its three
 * headings, the Layouts block's To-dos row, Card & Header's Sidebar Button, Add Button and the
 * toolbar's calendar controls a card with lists alone withholds, and the lock's reference rows on
 * Taps & Refresh. Read off the mounted editor, as a user meets it. A card without lists meets none
 * of it, which `tests/todo-zero-impact.test.ts` records whole; the controls here say so too.
 *
 * Every name is invented.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  changeField,
  factsOf,
  goOverview,
  goPage,
  lastPages as lastConfig,
  mountEditor,
  pressReset,
  pageReportsOf as reportsOf,
  resultRows,
  searchFor,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { DRAWN_VIEWS, VIEWS } from '../src/config/views';
import { buildFieldIndex, schemaCtx } from '../src/rendering/editor/field-index';
import type { HaFormSchema } from '../src/rendering/editor/ha-form';
import { chassisSchemas } from '../src/rendering/editor/subforms';
import * as Value from '../src/rendering/editor/value';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

afterEach(() => document.body.replaceChildren());

/** A card with Anna's calendar and a chores list, beside the options given. */
function mixed(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    config_version: Config.CURRENT_CONFIG_VERSION,
    entities: ['calendar.anna'],
    todo_lists: ['todo.chores'],
    ...extra,
  };
}

/** A card with the chores list alone, beside the options given. */
function todoOnly(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return mixed({ entities: [], ...extra });
}

/**
 * {@link todoOnly} as the editor writes it back once it has opened it: upgraded into profiles,
 * the list a profile of its own with no lane, its titles drawing no avatar as before.
 */
function todoOnlyWritten(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    config_version: Config.CURRENT_CONFIG_VERSION,
    profiles: [
      {
        id: 'chores',
        lane: false,
        // The palette color the list drew, now its profile's, as every profile has one (A22).
        color: 'var(--purple-color)',
        todo_lists: [{ entity: 'todo.chores', show_avatar: false }],
      },
    ],
    ...extra,
  };
}

/** Presses one of the editor's own controls, by its `data-focus`. */
async function press(editor: Editor, focus: string): Promise<void> {
  const control = editor.shadowRoot!.querySelector<HTMLElement>(
    `[data-focus="${CSS.escape(focus)}"]`,
  );
  if (!control) throw new Error(`No control ${focus}`);
  control.click();
  await editor.updateComplete;
}

/** The open page's headings, by title, in order. */
function headings(editor: Editor): string[] {
  return [...editor.shadowRoot!.querySelectorAll('.page-group > .heading, .page-group h3')].map(
    (heading) => heading.textContent?.trim() ?? '',
  );
}

/** A heading's group on the open page. */
function group(editor: Editor, key: string): HTMLElement | null {
  return editor.shadowRoot!.querySelector<HTMLElement>(`.page-group[data-heading="${key}"]`);
}

/** What a group draws, in order: each setting by id, a reference row as `→ id`. */
function drawn(element: HTMLElement | null): string[] {
  return [
    ...(element?.querySelectorAll<HTMLElement>('[data-setting], [data-reference]') ?? []),
  ].map((each) => each.dataset.setting ?? `→ ${each.dataset.reference}`);
}

/** The toolbar's chips on Card & Header, as `field: label`. */
function controls(editor: Editor): string[] {
  return [
    ...editor.shadowRoot!.querySelectorAll<HTMLElement>(
      '.page-group[data-heading="heading_toolbar"] .chip[data-field]',
    ),
  ].map((chip) => `${chip.dataset.field}: ${chip.querySelector('span')?.textContent?.trim()}`);
}

describe('the To-dos page on a card with a list and a calendar', () => {
  it('opens at the top from the settings button beside the starting-layout radio', async () => {
    const editor = await mountEditor(mixed());
    const root = editor.shadowRoot!;
    const radios = [...root.querySelectorAll<HTMLInputElement>('.layout-block input[type=radio]')];
    expect(radios.map((radio) => radio.value)).toEqual(['list', 'grid', 'month', 'year', 'todos']);
    const links = root.querySelectorAll<HTMLElement>('[data-focus="nav:todos"]');
    expect(links).toHaveLength(1);
    const todoRadio = radios[radios.length - 1];
    const option = todoRadio.closest('.layout-choice')!;
    const settings = option.querySelector<HTMLButtonElement>('button.layout-open');
    expect(settings).toBe(links[0]);
    expect(settings!.getAttribute('aria-label')).toBe('To-do Settings');
    expect(
      root.getElementById(settings!.getAttribute('aria-describedby')!)?.textContent?.trim(),
    ).toBe('Every to-do list, to work through');
    expect(option.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);

    settings!.click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(root.querySelector('.page-title')?.textContent?.trim()).toBe('To-do');
    expect(root.activeElement).toBe(root.querySelector('.page-title'));
    expect(headings(editor)).toEqual([
      'Sidebar',
      'To-do View',
      'Text & Spacing',
      'In the Calendar',
      'Changing To-dos',
    ]);
    // Every setting the page holds, Show and Minimum Rows folded until opened, and the Sidebar
    // Button's row, which says the toolbar is off here (spec §18.3).
    expect(drawn(group(editor, 'heading.todos_sidebar'))).toEqual([
      'card:todos.sidebar',
      'card:todos.sidebar_mode',
      'card:todos.sidebar_list_switcher',
      'card:todos.sidebar_min_rows',
      '→ card:toolbar.todos',
    ]);
    expect(
      [...root.querySelectorAll<HTMLElement>('.setting.open[data-setting^="card:todos."]')].map(
        (each) => each.dataset.setting,
      ),
    ).toEqual(['card:todos.sidebar']);
    expect(drawn(group(editor, 'heading.todos_in_calendar'))).toEqual([
      'card:todos.show_completed',
    ]);
    expect(drawn(group(editor, 'heading.todos_changing'))).toEqual([
      'card:todos.allow_edit',
      'card:todos.allow_delete',
    ]);
  });

  it('names the toolbar’s Sidebar Button under Sidebar, while the toolbar is shown', async () => {
    const editor = await mountEditor(mixed({ toolbar: { show: true } }));
    await goPage(editor, 'todos');
    expect(drawn(group(editor, 'heading.todos_sidebar'))).toEqual([
      'card:todos.sidebar',
      'card:todos.sidebar_mode',
      'card:todos.sidebar_list_switcher',
      'card:todos.sidebar_min_rows',
      '→ card:toolbar.todos',
    ]);
    const row = editor.shadowRoot!.querySelector<HTMLElement>(
      '[data-reference="card:toolbar.todos"]',
    )!;
    expect(row.querySelector('.setting-value')?.textContent?.trim()).toBe('On');
    row.querySelector<HTMLElement>('button')!.click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe(
      'Card & Header',
    );
  });

  it('names the Sidebar Button with the toolbar hidden too, saying the toolbar is off', async () => {
    for (const config of [mixed(), mixed({ toolbar: { show: false } }), todoOnly()]) {
      const editor = await mountEditor(config);
      await goPage(editor, 'todos');
      const row = editor.shadowRoot!.querySelector<HTMLElement>(
        '[data-reference="card:toolbar.todos"]',
      );
      expect(row, JSON.stringify(config)).not.toBeNull();
      expect(row!.querySelector('.setting-value')?.textContent?.trim()).toBe('Toolbar off');
      expect(row!.textContent).toContain('Card & Header');
      row!.querySelector<HTMLElement>('button')!.click();
      await editor.updateComplete;
      expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe(
        'Card & Header',
      );
      editor.remove();
    }
  });

  it('shows each setting at the card’s value and writes it under todos:, reset to its default', async () => {
    const editor = await mountEditor(mixed({ todos: { sidebar_min_rows: 4 } }));
    await goPage(editor, 'todos');
    await unfoldAll(editor);
    expect(valueOf(editor, 'card:todos.sidebar')).toBe('auto');
    expect(valueOf(editor, 'card:todos.sidebar_mode')).toBe('lists');
    expect(valueOf(editor, 'card:todos.sidebar_min_rows')).toBe(4);
    expect(valueOf(editor, 'card:todos.allow_edit')).toBe(true);

    await changeField(editor, 'card:todos.sidebar', 'open');
    expect(lastConfig(editor)?.todos).toEqual({ sidebar_min_rows: 4, sidebar: 'open' });
    await changeField(editor, 'card:todos.allow_edit', false);
    expect(lastConfig(editor)?.todos).toEqual({
      sidebar_min_rows: 4,
      sidebar: 'open',
      allow_edit: false,
    });
    // Back to its default, a member goes, as a toolbar control's does.
    await changeField(editor, 'card:todos.sidebar', 'auto');
    expect(lastConfig(editor)?.todos).toEqual({ sidebar_min_rows: 4, allow_edit: false });
    await pressReset(editor, 'card:todos.allow_edit');
    await pressReset(editor, 'card:todos.sidebar_min_rows');
    expect(lastConfig(editor)).not.toHaveProperty('todos');
    expect(valueOf(editor, 'card:todos.sidebar_min_rows')).toBe(1);
  });

  it('writes the sidebar’s density and text under todos:, folding each one unset to what applies (backlog item 605)', async () => {
    const editor = await mountEditor(mixed());
    await goPage(editor, 'todos');
    const fields = drawn(group(editor, 'heading.todos_text_spacing'));
    expect(fields).toEqual([
      'card:todos.sidebar_width',
      'card:todos.sidebar_density',
      'card:todos.sidebar_list_name_font_size',
      'card:todos.sidebar_list_name_color',
      'card:todos.sidebar_todo_font_size',
      'card:todos.sidebar_todo_color',
      'card:todos.sidebar_secondary_font_size',
      'card:todos.sidebar_secondary_color',
      'card:todos.sidebar_row_height',
    ]);
    // Folded, each names what it uses: the density's sizes, each list's color, the theme's text.
    const folded = (id: string) =>
      editor
        .shadowRoot!.querySelector(`[data-setting="${id}"] .setting-value`)
        ?.textContent?.trim();
    expect(fields.map(folded)).toEqual([
      'Automatic',
      'Default',
      'Depends on Density',
      "Each List's Color",
      'Depends on Density',
      'Primary Text',
      'Depends on Density',
      'Secondary Text',
      'Depends on Density',
    ]);
    await changeField(editor, 'card:todos.sidebar_width', 180);
    expect(lastConfig(editor)?.todos).toEqual({ sidebar_width: 180 });
    await pressReset(editor, 'card:todos.sidebar_width');
    expect(lastConfig(editor)).not.toHaveProperty('todos');
    await changeField(editor, 'card:todos.sidebar_density', 'compact');
    await changeField(editor, 'card:todos.sidebar_list_name_font_size', '1.1em');
    await changeField(editor, 'card:todos.sidebar_todo_color', 'var(--primary-color)');
    await changeField(editor, 'card:todos.sidebar_row_height', '2.25rem');
    expect(lastConfig(editor)?.todos).toEqual({
      sidebar_density: 'compact',
      sidebar_list_name_font_size: '1.1em',
      sidebar_todo_color: 'var(--primary-color)',
      sidebar_row_height: '2.25rem',
    });
    await changeField(editor, 'card:todos.sidebar_density', 'default');
    await pressReset(editor, 'card:todos.sidebar_row_height');
    expect(lastConfig(editor)?.todos).toEqual({
      sidebar_list_name_font_size: '1.1em',
      sidebar_todo_color: 'var(--primary-color)',
    });
  });

  it('keeps the To-do view for the full-size card under To-do View (backlog item 464)', async () => {
    const editor = await mountEditor(mixed());
    await goPage(editor, 'todos');
    await unfoldAll(editor);
    expect(drawn(group(editor, 'heading.todos_view'))).toEqual([
      'card:todos.view_in',
      'card:todos.all_min_rows',
      'card:todos.default_sort',
      'card:todos.show_notes',
    ]);
    expect(valueOf(editor, 'card:todos.view_in')).toBe('card');
    await changeField(editor, 'card:todos.view_in', 'full_size');
    expect(lastConfig(editor)?.todos).toEqual({ view_in: 'full_size' });
    await changeField(editor, 'card:todos.view_in', 'card');
    expect(lastConfig(editor)).not.toHaveProperty('todos');
  });

  it('builds no To-do View on a card of lists alone, whose body is the view', async () => {
    const editor = await mountEditor(todoOnly());
    await goPage(editor, 'todos');
    expect(editor.shadowRoot!.querySelector('[data-setting="card:todos.view_in"]')).toBeNull();
  });

  it('sets and resets the starting list order on a card of lists alone', async () => {
    const editor = await mountEditor(todoOnly());
    await goPage(editor, 'todos');
    await unfoldAll(editor);
    expect(valueOf(editor, 'card:todos.default_sort')).toBe('due_date');
    await changeField(editor, 'card:todos.default_sort', 'alphabetical');
    expect(lastConfig(editor)?.todos).toEqual({ default_sort: 'alphabetical' });
    await pressReset(editor, 'card:todos.default_sort');
    expect(lastConfig(editor)).not.toHaveProperty('todos');
  });
});

describe('Whole Card’s rows on a card with lists', () => {
  for (const [name, config] of [
    ['with a calendar', mixed()],
    ['with lists alone', todoOnly()],
  ] as const) {
    it(`keeps To-dos out of Whole Card, ${name}`, async () => {
      const editor = await mountEditor(config);
      const group = editor
        .shadowRoot!.querySelector('[data-focus="nav:card_header"]')!
        .closest<HTMLElement>('.row-group')!;
      expect(
        [...group.querySelectorAll<HTMLElement>('[data-focus^="nav:"]')].map(
          (row) => row.dataset.focus,
        ),
      ).toEqual(['nav:card_header', 'nav:events_weather_language', 'nav:taps_refresh']);
    });
  }
});

describe('Back from the To-dos page', () => {
  it.each([
    ['a calendar and lists', mixed()],
    ['lists alone', todoOnly()],
  ] as const)('lands on its Layouts row on a card with %s', async (_name, config) => {
    const editor = await mountEditor(config);
    const root = editor.shadowRoot!;
    const rows = root.querySelectorAll<HTMLElement>('[data-focus="nav:todos"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].closest('.layout-block')).not.toBeNull();
    rows[0].click();
    await editor.updateComplete;
    expect(root.querySelector('.page-title')?.textContent?.trim()).toBe('To-do');
    root.querySelector<HTMLElement>('[data-focus="back-top"]')!.click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(root.querySelector('.page')).toBeNull();
    expect(root.activeElement?.getAttribute('data-focus')).toBe('nav:todos');
    expect(root.activeElement?.closest('.layout-block')).not.toBeNull();
  });
});

describe('the To-dos page on a card with lists alone', () => {
  it('is a settings row without a radio under Layouts and draws only the applicable headings', async () => {
    const editor = await mountEditor(todoOnly({ toolbar: { show: true } }));
    const root = editor.shadowRoot!;
    expect(root.querySelector('[data-focus="view:todos"]')).toBeNull();
    const row = root.querySelector<HTMLElement>('.layout-block .nav-row[data-focus="nav:todos"]');
    expect(row?.textContent).toContain('To-do');

    await goPage(editor, 'todos');
    // Sidebar gives way to one line naming it, and In the Calendar to another; To-dos View keeps
    // Show Notes, which the view draws on a card of lists alone too (backlog item 720), and takes
    // the Sidebar Button's row, the next heading drawn, after its settings: here the button shows
    // or hides the view's rail. Text & Spacing keeps what the list rail draws, the sidebar's own
    // three each saying when it appears.
    expect(headings(editor)).toEqual(['To-do View', 'Text & Spacing', 'Changing To-dos']);
    const withheld = [...root.querySelectorAll('.withheld-group')];
    expect(withheld.map((each) => each.textContent?.trim())).toEqual([
      'Appears once the card has a calendar: Sidebar.',
      'Appears once the card has a calendar: In the Calendar.',
    ]);
    expect(
      [
        ...group(editor, 'heading.todos_text_spacing')!.querySelectorAll<HTMLElement>(
          '.setting-gated',
        ),
      ].map((each) => `${each.dataset.field}: ${each.getAttribute('aria-label')}`),
    ).toEqual([
      'card:todos.sidebar_todo_font_size: Appears once the card has a calendar: To-do Font Size, To-do Color.',
      'card:todos.sidebar_row_height: Row Height. Appears once the card has a calendar.',
    ]);
    expect(drawn(group(editor, 'heading.todos_text_spacing'))).toEqual([
      'card:todos.sidebar_width',
      'card:todos.sidebar_density',
      'card:todos.sidebar_list_name_font_size',
      'card:todos.sidebar_list_name_color',
      'card:todos.sidebar_secondary_font_size',
      'card:todos.sidebar_secondary_color',
    ]);
    expect(drawn(group(editor, 'heading.todos_view'))).toEqual([
      'card:todos.all_min_rows',
      'card:todos.default_sort',
      'card:todos.show_notes',
      '→ card:toolbar.todos',
    ]);
    expect(drawn(group(editor, 'heading.todos_changing'))).toEqual([
      'card:todos.allow_edit',
      'card:todos.allow_delete',
    ]);
  });

  it('draws a Sidebar setting stored all the same, with its line and Reset', async () => {
    const editor = await mountEditor(todoOnly({ todos: { sidebar: 'open' } }));
    await goPage(editor, 'todos');
    expect(headings(editor)).toEqual([
      'Sidebar',
      'To-do View',
      'Text & Spacing',
      'Changing To-dos',
    ]);
    const line = group(editor, 'heading.todos_sidebar')!.querySelector('.inactive-line');
    expect(line?.textContent).toContain('Sidebar');
    const writes = reportsOf(editor).length;
    line!.querySelector<HTMLElement>('button')!.click();
    await editor.updateComplete;
    expect(reportsOf(editor)).toHaveLength(writes + 1);
    expect(lastConfig(editor)).not.toHaveProperty('todos');
  });
});

describe('Card Height on a card of lists alone', () => {
  /** What General draws on Card & Header, opened from the overview's own row. */
  async function general(config: Record<string, unknown>): Promise<[Editor, string[]]> {
    const editor = await mountEditor(config);
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="nav:card_header"]')!.click();
    await editor.updateComplete;
    return [editor, drawn(group(editor, 'heading.general'))];
  }

  const card = ['card:title', 'card:title_font_size', 'card:title_color', 'card:background_color'];

  it('is reached from the overview on Card & Header, and sets the height the card reads', async () => {
    // Month's own heights are not this card's: it reads `card_height` at the root.
    const [editor, fields] = await general(todoOnly({ view: 'month' }));
    expect(editor.shadowRoot!.querySelector('[data-focus^="layout:"]')).toBeNull();
    expect(fields).toEqual([...card, 'layout:height_mode']);
    const form = editor.shadowRoot!.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-field="layout:height_mode"] ha-form',
    )!;
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, height_mode: 'maximum' } },
        bubbles: true,
      }),
    );
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual(
      todoOnlyWritten({ view: 'month', card_max_height: '300px' }),
    );
    expect(drawn(group(editor, 'heading.general'))).toEqual([
      ...card,
      'layout:height_mode',
      'layout:maximum_height',
    ]);
  });

  it('is found by search on Card & Header, and edited there, never on a layout’s page', async () => {
    const editor = await mountEditor(todoOnly({ view: 'month', month: { card_height: '500px' } }));
    const root = editor.shadowRoot!;
    const result = (id: string) =>
      root.querySelector<HTMLElement>(`[data-focus="result:${CSS.escape(id)}"]`);
    const place = () =>
      root.querySelector('.page')?.getAttribute('data-layout') ??
      root.querySelector('.page')?.getAttribute('data-page');

    // Card Height opens on Card & Header, whose General draws it, with no layout to name: the
    // card reads the top level whatever its YAML names, Month here, which holds a height of its
    // own that the row does not show.
    await changeField(editor, 'filter:search', 'card height');
    const row = result('layout:height_mode')?.textContent?.replace(/\s+/g, ' ');
    expect(row).toContain('Card & Header');
    expect(row).not.toContain('Size & Spacing');
    expect(row).not.toContain('Month');
    // Its value is the one the card reads, not Month's Fixed height.
    expect(row).toContain('Fit content');
    expect(row).not.toContain('Fixed height');
    result('layout:height_mode')!.click();
    await editor.updateComplete;
    expect(place()).toBe('card_header');
    expect(root.activeElement?.closest('[data-field]')?.getAttribute('data-field')).toBe(
      'layout:height_mode',
    );

    // Maximum Height, which waits on Card Height, opens Card Height there too.
    await press(editor, 'back-top');
    await changeField(editor, 'filter:search', 'maximum height');
    expect(result('layout:maximum_height')?.textContent).toContain('Card & Header');
    result('layout:maximum_height')!.click();
    await editor.updateComplete;
    expect(place()).toBe('card_header');

    // Edited in the results, it writes the height the card reads, at the top level.
    await press(editor, 'back-top');
    await changeField(editor, 'filter:search', 'card height');
    await press(editor, 'edit-here');
    const form = root.querySelector<HTMLElement & { data: Record<string, unknown> }>(
      '[data-result="edit:layout:height_mode"] ha-form',
    )!;
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, height_mode: 'fixed' } },
        bubbles: true,
      }),
    );
    await editor.updateComplete;
    expect(lastConfig(editor)).toEqual(
      todoOnlyWritten({ view: 'month', month: { card_height: '500px' }, card_height: '300px' }),
    );
  });

  it('stays on Size & Spacing on a card with a calendar, with lists or without', async () => {
    for (const config of [
      mixed(),
      { config_version: Config.CURRENT_CONFIG_VERSION, entities: ['calendar.anna'] },
    ]) {
      const [, fields] = await general(config);
      expect(fields, JSON.stringify(config)).toEqual(card);
      document.body.replaceChildren();
    }
  });
});

describe('To-do Text on a card of lists alone', () => {
  const fieldsOf = async (config: Record<string, unknown>): Promise<[Editor, string[]]> => {
    const editor = await mountEditor(config);
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="nav:card_header"]')!.click();
    await editor.updateComplete;
    return [editor, drawn(group(editor, 'heading.todo_text'))];
  };

  it('draws the sizes and hours the To-do view reads, and writes them at the root', async () => {
    const [editor, fields] = await fieldsOf(todoOnly({ view: 'month' }));
    expect(fields).toEqual([
      'events:event_font_size',
      'events:time_font_size',
      'events:time_two_digit_hours',
    ]);
    await unfoldAll(editor);
    for (const [id, patch] of [
      ['events:event_font_size', { event_font_size: '18px' }],
      ['events:time_two_digit_hours', { time_two_digit_hours: true }],
    ] as const) {
      const form = editor.shadowRoot!.querySelector<
        HTMLElement & { data: Record<string, unknown> }
      >(`[data-field="${id}"] ha-form`)!;
      form.dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: { ...form.data, ...patch } },
          bubbles: true,
        }),
      );
      await editor.updateComplete;
    }
    expect(lastConfig(editor)).toEqual(
      todoOnlyWritten({ view: 'month', event_font_size: '18px', time_two_digit_hours: true }),
    );
  });

  it('says nothing of layouts, which that card does not draw', async () => {
    for (const extra of [{}, { list: { event_font_size: '18px' } }]) {
      const [editor] = await fieldsOf(todoOnly(extra));
      await unfoldAll(editor);
      for (const id of ['events:event_font_size', 'events:time_font_size']) {
        expect(factsOf(editor, id).join(' '), `${id} ${JSON.stringify(extra)}`).not.toMatch(
          /Grid|List|Day Cards|Month|Own/,
        );
      }
      document.body.replaceChildren();
    }
  });

  it('draws Time Font Size and Pad Hours with Show Time off, which the to-dos never read', async () => {
    const [, fields] = await fieldsOf(todoOnly({ show_time: false }));
    expect(fields).toEqual([
      'events:event_font_size',
      'events:time_font_size',
      'events:time_two_digit_hours',
    ]);
  });

  it('is drawn on no other card, which reaches them on its layouts’ pages', async () => {
    for (const config of [
      mixed(),
      { config_version: Config.CURRENT_CONFIG_VERSION, entities: ['calendar.anna'] },
    ]) {
      const [editor] = await fieldsOf(config);
      expect(group(editor, 'heading.todo_text'), JSON.stringify(config)).toBeNull();
      document.body.replaceChildren();
    }
  });
});

describe('Card & Header on a card with lists', () => {
  it('leads the controls with the Sidebar Button and names Add Event as Add Button', async () => {
    const editor = await mountEditor(mixed({ toolbar: { show: true } }));
    await goPage(editor, 'card_header');
    expect(controls(editor)).toEqual([
      'card:toolbar.todos: Sidebar Button',
      'card:toolbar.add_event: Add Button',
      'card:toolbar.view_switcher: View Switcher',
      'card:toolbar.mode_button: Mode Button',
      'card:toolbar.legend: Calendar Filter',
      'card:toolbar.reset: Reset',
      'card:toolbar.refresh: Refresh',
      'card:toolbar.search: Search',
      'card:toolbar.overlay: Open Full Size',
      'card:toolbar.navigation: Date Navigation',
    ]);
    const hint = [
      ...editor.shadowRoot!.querySelectorAll('.page-group[data-heading="heading_toolbar"] p.hint'),
    ].map((each) => each.textContent?.trim());
    expect(hint).toContain(
      'Pressed controls show in the toolbar. Search needs Date Navigation. Mode Button, beside the date, lets viewers pick how a layout is drawn, how many days or weeks it shows, and lanes. It is on while View Switcher is, unless you press it. Sidebar Button shows or hides the to-do sidebar and the To-do view’s list rail, together, where the card is wide enough. Add Button adds an event or a to-do, whichever the card can write.',
    );
    // Calendar Filter's forms say it hides lists too.
    expect(
      [
        ...editor.shadowRoot!.querySelectorAll(
          '.qualifier[data-qualifies="card:toolbar.legend"] p.hint',
        ),
      ].map((each) => each.textContent?.trim()),
    ).toEqual([
      'Hides calendars on this device. Chips fall back to the menu where they do not fit. Shown where there are two or more calendars or lists to hide, as chips from two profiles on.',
      'Also hides to-do lists, in the To-do view too, where the filter is always a menu.',
    ]);

    // The button is on by default: off is written, on again is no line.
    const sidebar = editor.shadowRoot!.querySelector<HTMLElement>(
      '.chip[data-field="card:toolbar.todos"]',
    )!;
    expect(sidebar.getAttribute('aria-pressed')).toBe('true');
    sidebar.click();
    await editor.updateComplete;
    expect(lastConfig(editor)?.toolbar).toEqual({ show: true, todos: false });
    editor
      .shadowRoot!.querySelector<HTMLElement>('.chip[data-field="card:toolbar.todos"]')!
      .click();
    await editor.updateComplete;
    expect(lastConfig(editor)?.toolbar).toEqual({ show: true });
  });

  it('withholds the controls that act on calendars where the card has none', async () => {
    const editor = await mountEditor(todoOnly({ toolbar: { show: true } }));
    await goPage(editor, 'card_header');
    // Search stays: the card's magnifier finds its to-dos (backlog items 530 and 608).
    expect(controls(editor)).toEqual([
      'card:toolbar.todos: Sidebar Button',
      'card:toolbar.add_event: Add Button',
      'card:toolbar.legend: Calendar Filter',
      'card:toolbar.reset: Reset',
      'card:toolbar.refresh: Refresh',
      'card:toolbar.search: Search',
      'card:toolbar.overlay: Open Full Size',
    ]);
    expect(
      [
        ...editor.shadowRoot!.querySelectorAll(
          '.page-group[data-heading="heading_toolbar"] .setting-gated',
        ),
      ].map((each) => each.textContent?.trim()),
    ).toEqual([
      'Appears once the card has a calendar: View Switcher, Mode Button, Date Navigation.',
    ]);
    const hint = [
      ...editor.shadowRoot!.querySelectorAll('.page-group[data-heading="heading_toolbar"] p.hint'),
    ].map((each) => each.textContent?.trim());
    expect(hint).toContain(
      'Sidebar Button shows or hides the to-do sidebar and the To-do view’s list rail, together, where the card is wide enough. Add Button adds an event or a to-do, whichever the card can write.',
    );
  });

  it('withholds them on Full Size as well, and draws them there on a card with a calendar', async () => {
    const chips = (editor: Editor) =>
      [
        ...editor.shadowRoot!.querySelectorAll<HTMLElement>(
          '.page-group[data-heading="heading_toolbar"] .chip[data-field]',
        ),
      ].map((chip) => chip.dataset.field);
    const gated = (editor: Editor) =>
      [
        ...editor.shadowRoot!.querySelectorAll(
          '.page-group[data-heading="heading_toolbar"] .setting-gated',
        ),
      ].map((each) => each.textContent?.trim());
    const overlay = { overlay: { toolbar: { show: true } } };

    const alone = await mountEditor(todoOnly(overlay));
    await goPage(alone, 'full_size');
    expect(chips(alone)).toEqual([
      'actions:overlay.toolbar.todos',
      'actions:overlay.toolbar.add_event',
      'actions:overlay.toolbar.legend',
      'actions:overlay.toolbar.reset',
      'actions:overlay.toolbar.refresh',
      'actions:overlay.toolbar.search',
    ]);
    expect(gated(alone)).toEqual([
      'Appears once the card has a calendar: View Switcher, Mode Button, Date Navigation.',
    ]);

    const beside = await mountEditor(mixed(overlay));
    await goPage(beside, 'full_size');
    expect(chips(beside)).toEqual([
      'actions:overlay.toolbar.todos',
      'actions:overlay.toolbar.add_event',
      'actions:overlay.toolbar.view_switcher',
      'actions:overlay.toolbar.mode_button',
      'actions:overlay.toolbar.legend',
      'actions:overlay.toolbar.reset',
      'actions:overlay.toolbar.refresh',
      'actions:overlay.toolbar.search',
      'actions:overlay.toolbar.navigation',
    ]);
    expect(gated(beside)).toEqual([]);
  });

  it('names the to-do lock under Taps, after the events’ own', async () => {
    const editor = await mountEditor(mixed());
    await goPage(editor, 'taps_refresh');
    expect(drawn(group(editor, 'heading.taps')).slice(-7)).toEqual([
      'actions:allow_event_edit',
      'actions:allow_event_delete',
      '→ card:todos.allow_edit',
      '→ card:todos.allow_delete',
      'actions:hover_highlight',
      'actions:press_animation',
      'actions:minute_step',
    ]);
  });

  it('control: a card without lists draws none of it, its labels and lines as before', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
      toolbar: { show: true, todos: true },
      todos: { sidebar: 'open' },
      view: 'todos',
    });
    const root = editor.shadowRoot!;
    expect(root.querySelector('[data-focus="nav:todos"]')).toBeNull();
    expect(root.querySelector('[data-focus="view:todos"]')).toBeNull();
    await goPage(editor, 'card_header');
    expect(controls(editor)[0]).toBe('card:toolbar.add_event: Add Event');
    expect(root.querySelector('[data-field="card:toolbar.todos"]')).toBeNull();
    await goPage(editor, 'taps_refresh');
    expect(root.querySelector('[data-reference^="card:todos."]')).toBeNull();
  });
});

describe('the Layouts block’s To-dos row on a card with lists', () => {
  /** Picks a start in the Layouts block, as a click on its radio does. */
  async function pick(editor: Editor, value: string): Promise<void> {
    await goOverview(editor);
    const radio = editor.shadowRoot!.querySelector<HTMLInputElement>(
      `.layout-block input[value="${value}"]`,
    )!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    await editor.updateComplete;
  }

  it('comes and goes as the card gains and loses its lists, while the editor stays open', async () => {
    const plain = { config_version: Config.CURRENT_CONFIG_VERSION, entities: ['calendar.anna'] };
    const editor = await mountEditor(plain);
    const row = (): Element | null =>
      editor.shadowRoot!.querySelector('.layout-block [data-focus="view:todos"]');
    expect(row()).toBeNull();
    // A list added in the YAML editor arrives as a new configuration, not as a reload.
    editor.setConfig(mixed());
    await editor.updateComplete;
    expect(row()).not.toBeNull();
    editor.setConfig(plain);
    await editor.updateComplete;
    expect(row()).toBeNull();
  });

  it('leaves the To-dos page for the overview when the last list goes while it is open', async () => {
    const plain = { config_version: Config.CURRENT_CONFIG_VERSION, entities: ['calendar.anna'] };
    const editor = await mountEditor(mixed({ toolbar: { show: true } }));
    await goPage(editor, 'todos');
    expect(editor.shadowRoot!.querySelector('[data-page="todos"]')).not.toBeNull();
    // A change made there is a step Undo could reach, until the YAML changes under it.
    await changeField(editor, 'card:todos.allow_edit', false);
    editor.setConfig(plain);
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('[data-page="todos"]')).toBeNull();
    expect(editor.shadowRoot!.querySelector('.overview')).not.toBeNull();
    // The place is gone, not hidden: the list coming back does not reopen it, and Undo has no step
    // to take back there.
    const writes = reportsOf(editor).length;
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="undo"]')?.click();
    await editor.updateComplete;
    expect(reportsOf(editor)).toHaveLength(writes);
    editor.setConfig(mixed());
    await editor.updateComplete;
    expect(editor.shadowRoot!.querySelector('[data-page="todos"]')).toBeNull();
    expect(editor.shadowRoot!.querySelector('.overview')).not.toBeNull();
  });

  it('writes view: todos and nothing more beside a list that leaves To-dos out', async () => {
    const editor = await mountEditor(
      mixed({ toolbar: { show: true, view_switcher_layouts: ['month', 'list'] }, view: 'month' }),
    );
    await pick(editor, 'todos');
    expect(lastConfig(editor)).toMatchObject({
      view: 'todos',
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    });
    expect(
      editor.shadowRoot!.querySelector<HTMLInputElement>('.layout-block input[value="todos"]')
        ?.checked,
    ).toBe(true);
    // One undo step.
    editor.shadowRoot!.querySelector<HTMLElement>('.history-controls [data-focus="undo"]')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).toMatchObject({ view: 'month' });
  });

  it('picks a layout under view: todos and leaves the switcher’s list as written', async () => {
    const editor = await mountEditor(
      mixed({ toolbar: { show: true, view_switcher_layouts: ['month', 'todos'] }, view: 'todos' }),
    );
    // The radio says To-dos, and the layouts start from the first one written.
    expect(
      editor.shadowRoot!.querySelector<HTMLInputElement>('.layout-block input:checked')?.value,
    ).toBe('todos');
    await pick(editor, 'grid');
    expect(lastConfig(editor)).toMatchObject({
      view: 'grid',
      toolbar: { show: true, view_switcher_layouts: ['month', 'todos'] },
    });
  });
});

describe('what each surface offers to start on and to switch to', () => {
  /** A select node's values, as built. */
  const values = (node: HaFormSchema | undefined): unknown[] =>
    node !== undefined && 'selector' in node && 'select' in node.selector
      ? (node.selector.select?.options ?? []).map((option) =>
          typeof option === 'object' ? option.value : option,
        )
      : [];

  /** A built field's node, by id, as `schemaCtx` builds the card in a scope. */
  const nodeOf = (config: Record<string, unknown>, id: string): HaFormSchema | undefined =>
    buildFieldIndex(
      schemaCtx({ ...Config.DEFAULT_CONFIG, ...config } as Types.Config, 'shared', 'en'),
    ).fields.get(id)?.node;

  // Checked per surface, since `check:i18n` reconciles the union of the keys every dropdown asks
  // for, not each control's own (spec §18.1).
  it.each([
    ['without lists', { entities: ['calendar.anna'] }, DRAWN_VIEWS],
    ['with a list and a calendar', mixed(), [...DRAWN_VIEWS, 'todos']],
    ['with lists alone', todoOnly(), DRAWN_VIEWS],
  ] as const)('offers exactly its entries on a card %s', (_name, config, expected) => {
    const merged = { ...Config.DEFAULT_CONFIG, ...config } as Types.Config;
    expect(values(chassisSchemas('en', merged).displayView[0])).toEqual(expected);
    const shown = { ...config, toolbar: { show: true } };
    const switcher = nodeOf(shown, 'card:toolbar.view_switcher_layouts');
    // A card with lists alone has no switcher at all, on the card or full size.
    const alone = (config.entities as unknown[]).length === 0;
    // Every layout the card draws, Year among them.
    const offers = alone ? [] : [...DRAWN_VIEWS, ...expected.filter((each) => each === 'todos')];
    expect(values(switcher)).toEqual(offers);
    expect(values(nodeOf(shown, 'actions:overlay.toolbar.view_switcher_layouts'))).toEqual(offers);
  });

  it('offers the starting list order as Due Date, Alphabetical, Custom Order', () => {
    expect(values(nodeOf(todoOnly(), 'card:todos.default_sort'))).toEqual([
      'due_date',
      'alphabetical',
      'custom',
    ]);
  });

  it('names To-dos as the start in search where the card starts on it, and List without lists', () => {
    const row = (raw: Record<string, unknown>): string | undefined => {
      const config = { ...Config.DEFAULT_CONFIG, ...raw } as Types.Config;
      return searchIndex(config, { raw }).find(
        (entry) => entry.target.kind === 'overview' && entry.target.block === 'starting_layout',
      )?.value;
    };
    expect(row(mixed({ view: 'todos' }))).toBe('To-do');
    expect(row(mixed({ view: 'month' }))).toBe('Month');
    expect(row({ entities: ['calendar.anna'], view: 'todos' })).toBe('List');
  });
});

describe('the Day Line on Event Appearance', () => {
  it('follows Accent Bar Width on a card with lists and a calendar, and on no other', async () => {
    const editor = await mountEditor(mixed());
    await goPage(editor, 'events');
    await unfoldAll(editor);
    const accent = drawn(group(editor, 'heading_accent'));
    expect(accent.slice(accent.indexOf('events:vertical_line_width'), -1)).toEqual([
      'events:vertical_line_width',
      'events:day_line_mode',
    ]);
    expect(valueOf(editor, 'events:day_line_mode')).toBe('auto');
    // Each stores itself in the layout the editor opens on, Agenda, which wins over the top level's.
    const stored = () =>
      (lastConfig(editor)?.agenda as Record<string, unknown> | undefined)?.day_line;
    await changeField(editor, 'events:day_line_mode', 'off');
    expect(stored()).toBe(false);
    await changeField(editor, 'events:day_line_mode', 'on');
    expect(stored()).toBe(true);
    // Automatic is what applies without a line.
    await changeField(editor, 'events:day_line_mode', 'auto');
    expect(stored()).toBeUndefined();
    expect(lastConfig(editor)).not.toHaveProperty('day_line');
    editor.remove();
    // Built in every scope the line applies in, on that card alone.
    const built = (config: Record<string, unknown>) =>
      (['shared', ...VIEWS] as const).filter((workspace) =>
        buildFieldIndex(
          schemaCtx({ ...Config.DEFAULT_CONFIG, ...config } as Types.Config, workspace, 'en'),
        ).fields.has('events:day_line_mode'),
      );
    expect(built(mixed())).toEqual(['shared', 'list', 'column']);
    expect(built({ entities: ['calendar.anna'] })).toEqual([]);
    expect(built(todoOnly())).toEqual([]);
  });
});

describe('what the Day Line brings, in the editor', () => {
  const tinted = (extra: Record<string, unknown> = {}) =>
    mixed({ view: 'column', event_background_opacity: 20, ...extra });

  it('shows the 4px gap and the date on top it brings, and leaves them unwritten', async () => {
    const editor = await mountEditor(tinted());
    await goPage(editor, 'size_spacing');
    await unfoldAll(editor);
    expect(valueOf(editor, 'layout:event_gap')).toBe('4px');
    // An unrelated edit writes neither.
    await changeField(editor, 'layout:day_spacing', '12px');
    const written = lastConfig(editor)!;
    expect(written).not.toHaveProperty('event_gap');
    expect(written).not.toHaveProperty('date_vertical_alignment');
    editor.remove();
    // Without lists, the shipped defaults, as ever.
    const plain = await mountEditor({ ...tinted(), todo_lists: undefined });
    await goPage(plain, 'size_spacing');
    await unfoldAll(plain);
    expect(valueOf(plain, 'layout:event_gap')).toBe('0px');
  });

  it('keeps a value written for them, the shipped default included', () => {
    const raw = tinted({ event_gap: '0px', date_vertical_alignment: 'middle' });
    const config = { ...Config.DEFAULT_CONFIG, ...raw } as Types.Config;
    const stored = Value.toStoredConfig(config, new Set(Object.keys(raw)), raw);
    expect(stored.event_gap).toBe('0px');
    expect(stored.date_vertical_alignment).toBe('middle');
    // The same values unwritten are the line's to bring, and stay unwritten.
    const bare = tinted();
    const brought = { ...Config.DEFAULT_CONFIG, ...bare, event_gap: '4px' } as Types.Config;
    const minimal = Value.toStoredConfig(brought, new Set(Object.keys(bare)), bare);
    expect(minimal).not.toHaveProperty('event_gap');
    // A tint turned off leaves no gap written: the one shown was the line's.
    const untinted = { ...brought, event_background_opacity: 0 } as Types.Config;
    const keys = new Set([...Object.keys(bare), 'event_background_opacity']);
    expect(Value.toStoredConfig(untinted, keys, bare)).not.toHaveProperty('event_gap');
  });
});

describe('Hide The Card When Empty on a card with lists (backlog item 582)', () => {
  const FIELD = '[data-field="content:hide_when_empty"]';
  /** What the page draws for it: its gate row's words, else the setting's own id. */
  const shown = (editor: Editor) => {
    const row = editor.shadowRoot!.querySelector<HTMLElement>(FIELD);
    if (row === null) return null;
    return row.classList.contains('setting-gated')
      ? row.textContent!.replace(/\s+/g, ' ').trim()
      : row.dataset.field;
  };

  it('is withheld, saying why, on every card with a list, and offered on one without', async () => {
    for (const config of [mixed(), todoOnly()]) {
      const editor = await mountEditor(config);
      await goPage(editor, 'events_weather_language');
      await unfoldAll(editor);
      expect(shown(editor)).toBe(
        'Hide The Card When Empty Appears once the card has no to-do lists.',
      );
      editor.remove();
    }
    // Control: without lists it is the switch it always was.
    const plain = await mountEditor(mixed({ todo_lists: undefined }));
    await goPage(plain, 'events_weather_language');
    await unfoldAll(plain);
    expect(shown(plain)).toBe('content:hide_when_empty');
  });

  it('names a value stored for it as not in use, with Reset, and search says what it needs', async () => {
    const editor = await mountEditor(mixed({ hide_when_empty: true }));
    await goPage(editor, 'events_weather_language');
    const line = [...editor.shadowRoot!.querySelectorAll('.inactive-line')].find((each) =>
      each.textContent?.includes('Hide The Card When Empty'),
    );
    expect(line?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Stored but not in use: Hide The Card When Empty (On) Reset',
    );
    expect(line?.parentElement?.textContent).toContain('Appears once the card has no to-do lists.');
    line!.querySelector('button')!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)).not.toHaveProperty('hide_when_empty');
    expect(reportsOf(editor)).toHaveLength(1);

    await goOverview(editor);
    await searchFor(editor, 'hide the card');
    const hit = resultRows(editor).find((row) => row.id === 'content:hide_when_empty');
    expect(hit?.tag).toBe('Needs a card without to-do lists');
  });
});

describe('the card opened full size, and a card with lists alone (backlog item 608)', () => {
  /** Lines saying what a page withholds, in order. */
  function gateLines(editor: Editor): string[] {
    return [...editor.shadowRoot!.querySelectorAll('.setting-gated')].map(
      (each) => each.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
  }

  /** The full-size Sidebar Button chip. */
  function sidebarChip(editor: Editor): HTMLElement | null {
    return editor.shadowRoot!.querySelector<HTMLElement>(
      '.chip[data-field="actions:overlay.toolbar.todos"]',
    );
  }

  it('gives the full-size toolbar a Sidebar Button of its own, the card’s until set there', async () => {
    // The control: a card without lists has no Sidebar Button there either.
    const plain = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: ['calendar.anna'],
    });
    await goPage(plain, 'full_size');
    expect(sidebarChip(plain)).toBeNull();
    plain.remove();

    const editor = await mountEditor(mixed({ overlay: { toolbar: { show: true } } }));
    await goPage(editor, 'full_size');
    expect(controls(editor)[0]).toBe('actions:overlay.toolbar.todos: Sidebar Button');
    const chip = sidebarChip(editor)!;
    expect([chip.getAttribute('aria-pressed'), chip.getAttribute('aria-label')]).toEqual([
      'true',
      'Sidebar Button, From the Card',
    ]);
    chip.click();
    await editor.updateComplete;
    expect(lastConfig(editor)?.overlay).toEqual({ toolbar: { show: true, todos: false } });
    expect(sidebarChip(editor)?.getAttribute('aria-pressed')).toBe('false');
    sidebarChip(editor)!.click();
    await editor.updateComplete;
    expect(lastConfig(editor)?.overlay).toEqual({ toolbar: { show: true } });
    // And the full-size toolbar says what it and Add Button do, and what its filter hides, as the
    // card's own does.
    const group = editor.shadowRoot!.querySelector('.page-group[data-heading="heading_toolbar"]')!;
    const hints = [...group.querySelectorAll('p.hint')].map((each) => each.textContent?.trim());
    expect(hints).toContain(
      'Pressed controls show in the toolbar. Search needs Date Navigation. Mode Button, beside the date, lets viewers pick how a layout is drawn, how many days or weeks it shows, and lanes. It is on while View Switcher is, unless you press it. Sidebar Button shows or hides the to-do sidebar and the To-do view’s list rail, together, where the card is wide enough. Add Button adds an event or a to-do, whichever the card can write.',
    );
    expect(hints).toContain(
      'Also hides to-do lists, in the To-do view too, where the filter is always a menu.',
    );
  });

  it('withholds what acts on events alone on a card with lists alone, saying so', async () => {
    const editor = await mountEditor(todoOnly({ toolbar: { show: true } }));
    await goPage(editor, 'events_weather_language');
    expect(gateLines(editor)).toEqual([
      'Appears once the card has a calendar: Start Date, Event Type.',
      'Hide The Card When Empty Appears once the card has no to-do lists.',
      'Appears once the card has a calendar: Forecast.',
    ]);
    // No line leads into a layout, which the card has none of.
    expect(editor.shadowRoot!.querySelector('[data-focus^="links:"]')).toBeNull();
    // Its format and language stay: its to-dos' dates and times are written in them.
    expect(headings(editor)).toEqual(['Which Events', 'Format & Language']);

    await goPage(editor, 'taps_refresh');
    expect(gateLines(editor)).toEqual([
      'Appears once the card has a calendar: Day Tap Action, Event Tap Action, Event Hold Action, Open Links in Events, Allow Editing Events, Allow Deleting Events.',
      'Appears once Return After is a whole number of minutes, at least 1: What Returns, On Which Devices.',
      'Appears once the card has a calendar: Refresh.',
    ]);
    // How the card answers the pointer stays, its to-dos answering it too, and so does Minute Steps:
    // its to-dos' due times step by it.
    expect(
      [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-setting^="actions:"]')].map(
        (each) => each.dataset.setting,
      ),
    ).toEqual([
      'actions:tap_action',
      'actions:hold_action',
      'actions:hover_highlight',
      'actions:press_animation',
      'actions:minute_step',
      'actions:idle_return.minutes',
    ]);

    await goPage(editor, 'full_size');
    // Size stays, since a card with lists alone opens full size too; what chooses a layout and its days waits.
    expect(gateLines(editor)[0]).toBe(
      'Appears once the card has a calendar: Layout, Opens In, Viewers Can Pick, Days To Show.',
    );
  });

  it('draws them all on a card with a calendar, the control', async () => {
    const editor = await mountEditor(mixed());
    for (const page of ['events_weather_language', 'taps_refresh', 'full_size']) {
      await goPage(editor, page);
      expect(
        gateLines(editor).filter((line) => line.includes('the card has a calendar')),
        page,
      ).toEqual([]);
    }
  });

  it('searches no layout’s settings on a card with lists alone, which reaches none', async () => {
    const crumbs = async (editor: Editor, query: string) => {
      await searchFor(editor, query);
      return resultRows(editor).map((row) => row.crumbs);
    };
    // The control: a card with a calendar finds the layouts' Days To Show.
    const beside = await mountEditor(mixed());
    expect(await crumbs(beside, 'days to show')).toContain('Which Events › Date Range');
    beside.remove();

    const alone = await mountEditor(todoOnly());
    const found = await crumbs(alone, 'days to show');
    expect(found.filter((each) => each.startsWith('Which Events'))).toEqual([]);
    // Card Height is still found where such a card draws it.
    expect(await crumbs(alone, 'card height')).toContain('Card & Header › General');
  });

  it('says which lines of overlay: the card opened full size never reads', async () => {
    const tags = (editor: Editor) =>
      Object.fromEntries(
        [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-full-size]')].map((row) => [
          row.dataset.fullSize,
          row.querySelector('.tag.warning')?.textContent?.trim() ?? null,
        ]),
      );
    // Written in v8's shape by hand: an older card's are left out as it opens, as they draw nothing.
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
      overlay: { title: 'Big Family', card_height: '400px', todos: { sidebar: 'closed' } },
    });
    await goPage(editor, 'full_size');
    expect(tags(editor)).toEqual({
      'overlay.title': null,
      'overlay.card_height': 'Not in Use: full size fills the overlay',
      'overlay.todos': 'Not in Use: to-dos follow the card',
    });
  });
});
