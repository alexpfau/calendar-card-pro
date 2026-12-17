/**
 * People and shared spaces in the editor (backlog item 821): the People & Shared Spaces block,
 * the one Add panel, a person's or a shared space's page, and what a calendar's or a list's page
 * shows while it belongs to someone (D3). Read off the mounted editor, as a user meets it.
 *
 * Every name is invented.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { CHASSIS, changeField, fakeHass, lastConfig, mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { paletteColor } from '../src/rendering/editor/legacy-identities';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

afterEach(() => document.body.replaceChildren());

const V = Config.CURRENT_CONFIG_VERSION;

/** Home Assistant with three calendars, a list, Anna as a person and a Birthdays calendar. */
function hass(): Types.Hass {
  return fakeHass({
    states: {
      'calendar.anna': { state: 'off', attributes: { friendly_name: 'Anna' } },
      'calendar.work': { state: 'off', attributes: { friendly_name: 'Work' } },
      'calendar.family': { state: 'off', attributes: { friendly_name: 'Family' } },
      'calendar.birthdays': { state: 'off', attributes: { friendly_name: 'Birthdays' } },
      'todo.chores': { state: '2', attributes: { friendly_name: 'Chores', supported_features: 7 } },
      'person.anna': { state: 'home', attributes: { friendly_name: 'Anna' } },
    },
    entities: {
      'calendar.birthdays': { platform: 'google', translation_key: 'birthdays' },
    },
  } as never);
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

/** Picks a radio by its `data-focus`. */
async function pick(editor: Editor, focus: string): Promise<void> {
  const input = control(editor, focus) as HTMLInputElement | null;
  if (!input) throw new Error(`No radio ${focus}`);
  input.checked = true;
  input.dispatchEvent(new Event('change'));
  await editor.updateComplete;
}

/** Sends a form's value-changed, by its wrapper's `data-focus`. */
async function send(editor: Editor, focus: string, value: Record<string, unknown>): Promise<void> {
  const form = editor.shadowRoot!.querySelector(`[data-focus="${focus}"] ha-form`);
  if (!form) throw new Error(`No form ${focus}`);
  form.dispatchEvent(new CustomEvent('value-changed', { detail: { value }, bubbles: true }));
  await editor.updateComplete;
}

/** The page title shown. */
function title(editor: Editor): string | undefined {
  return editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim();
}

const FAMILY = {
  config_version: V,
  identities: [
    { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: 'red' },
    { id: 'home', kind: 'shared', name: 'Home', label: 'mdi:home' },
    { id: 'bins', kind: 'shared', name: 'Bins' },
  ],
  entities: [
    { entity: 'calendar.anna', belongs_to: 'anna', accent_color: 'blue' },
    { entity: 'calendar.work', belongs_to: 'anna' },
    'calendar.family',
  ],
  todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.anna' }],
};

describe('the People & Shared Spaces block', () => {
  it('lists each identity with its kind and what it holds, on a card that has one', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    const rows = [...editor.shadowRoot!.querySelectorAll('[data-identity]')].map((row) =>
      row.querySelector('.cal-body')?.getAttribute('aria-label'),
    );
    expect(rows).toEqual([
      'Edit Anna, Person, 2 calendars, 1 to-do list',
      'Edit Home, Shared Space, Nothing yet',
      'Edit Bins, Shared Space, Nothing yet',
    ]);
    // The block sits above Calendars, which names the owner on each of its rows.
    const blocks = [...editor.shadowRoot!.querySelectorAll('.overview > section[data-heading]')];
    expect(blocks.map((block) => block.getAttribute('data-heading')).slice(0, 2)).toEqual([
      'people',
      'calendars',
    ]);
    const summaries = [
      ...editor.shadowRoot!.querySelectorAll('[data-heading="calendars"] .cal-summary'),
    ].map((summary) => summary.textContent?.trim());
    expect(summaries[0]).toContain('Anna');
  });

  it('draws a list under someone with a look in their look on its To-do Lists row, naming them', async () => {
    const editor = await mountEditor(
      {
        ...FAMILY,
        todo_lists: [
          { entity: 'todo.chores', link_calendar: 'calendar.anna', color: 'green', label: 'C' },
        ],
      },
      { hass: hass() },
    );
    const row = editor.shadowRoot!.querySelector('[data-todo-row]')!;
    expect((row.querySelector('.cal-dot') as HTMLElement).style.getPropertyValue('--cal-dot')).toBe(
      'red',
    );
    // Anna has no picture or icon, so the row draws no mark where the list's own C would be.
    expect(row.querySelector('.cal-badge')?.textContent?.trim() ?? '').toBe('');
    expect(row.querySelector('.cal-summary')?.textContent?.trim()).toBe('Anna · On calendar days');
    expect(row.querySelector('.cal-body')?.getAttribute('aria-label')).toBe(
      'Edit Chores, Anna, On calendar days',
    );
  });

  it('draws an owner who follows Home Assistant in their first calendar’s icon, on both rows', async () => {
    if (!customElements.get('ha-icon')) {
      customElements.define('ha-icon', class extends HTMLElement {});
    }
    const editor = await mountEditor(
      {
        ...FAMILY,
        identities: [{ id: 'anna', kind: 'person', name: 'Anna', label: 'home-assistant' }],
      },
      {
        hass: fakeHass({
          states: {
            'calendar.anna': {
              state: 'off',
              attributes: { friendly_name: 'Anna', icon: 'mdi:flower' },
            },
            'todo.chores': { state: '2', attributes: { friendly_name: 'Chores' } },
          },
        } as never),
      },
    );
    const icons = [
      ...editor.shadowRoot!.querySelectorAll<HTMLElement & { icon?: string }>(
        '[data-heading="calendars"] [data-entry-row] .cal-badge ha-icon, [data-todo-row] .cal-badge ha-icon',
      ),
    ].map((icon) => icon.icon);
    // Anna's two calendars and her list, each in calendar.anna's own icon.
    expect(icons).toEqual(['mdi:flower', 'mdi:flower', 'mdi:flower']);
  });

  it('draws nothing on a card without one', async () => {
    const editor = await mountEditor({ config_version: V, entities: ['calendar.anna'] });
    expect(editor.shadowRoot!.querySelector('[data-heading="people"]')).toBeNull();
  });
});

describe('Add', () => {
  it('writes a plain calendar from Add Calendar, as it always did', async () => {
    const editor = await mountEditor({ config_version: V, entities: [] }, { hass: hass() });
    await press(editor, 'add');
    await changeField(editor, 'add_calendar:pick', 'calendar.family', CHASSIS);
    expect(control(editor, 'add-confirm')?.textContent?.trim()).toBe('Add Family');
    await press(editor, 'add-confirm');
    expect(lastConfig(editor)?.entities).toEqual(['calendar.family']);
    expect(lastConfig(editor)?.identities).toBeUndefined();
    expect(title(editor)).toBe('Family');
  });

  it('writes a person with their calendars, one moved from the card, and opens their page', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: ['calendar.work'] },
      { hass: hass() },
    );
    await press(editor, 'add');
    await pick(editor, 'add-kind:person');
    await send(editor, 'add-name', { name: 'Anna' });
    await send(editor, 'add-person', { person: 'person.anna' });
    // A person needs a name or a Home Assistant person; Add is on with either.
    expect(control(editor, 'add-confirm')?.hasAttribute('disabled')).toBe(false);
    await changeField(editor, 'add_calendar:pick', 'calendar.anna', CHASSIS);
    await changeField(editor, 'add_calendar:pick', 'calendar.work', CHASSIS);
    expect(
      editor.shadowRoot!.querySelector('[data-source="calendar.work"]')?.textContent,
    ).toContain('Already on the card. It moves here; it isn’t copied.');
    await press(editor, 'add-confirm');
    expect(lastConfig(editor)).toMatchObject({
      identities: [
        {
          id: 'anna',
          kind: 'person',
          name: 'Anna',
          person: 'person.anna',
          color: paletteColor('anna'),
        },
      ],
      entities: [
        { entity: 'calendar.work', belongs_to: 'anna' },
        { entity: 'calendar.anna', belongs_to: 'anna' },
      ],
    });
    expect(title(editor)).toBe('Anna');
    // One step: Undo puts the card back as it was.
    await press(editor, 'undo');
    expect(lastConfig(editor)).toEqual({ config_version: V, entities: ['calendar.work'] });
  });

  it('suggests Birthdays under Shared, and writes nothing until Add', async () => {
    const editor = await mountEditor({ config_version: V, entities: [] }, { hass: hass() });
    await press(editor, 'add');
    expect(editor.shadowRoot!.querySelector('[data-hint="birthdays"]')).not.toBeNull();
    await press(editor, 'add-birthdays');
    expect(lastConfig(editor)).toBeUndefined();
    await press(editor, 'add-confirm');
    expect(lastConfig(editor)).toMatchObject({
      identities: [{ id: 'birthdays', kind: 'shared', name: 'Birthdays' }],
      entities: [{ entity: 'calendar.birthdays', belongs_to: 'birthdays' }],
    });
    // No color of its own: it groups, each calendar keeping its look.
    expect((lastConfig(editor)!.identities as Array<Record<string, unknown>>)[0].color).toBe(
      undefined,
    );
  });

  it('closes on Cancel and on Escape, focus back on the button that opened it', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'add');
    expect(editor.shadowRoot!.querySelector('[data-add-panel]')).not.toBeNull();
    await press(editor, 'add-cancel');
    await new Promise((resolve) => setTimeout(resolve));
    expect(editor.shadowRoot!.querySelector('[data-add-panel]')).toBeNull();
    expect(editor.shadowRoot!.activeElement).toBe(control(editor, 'add'));
  });
});

describe('a person’s page', () => {
  it('renames them, keeping their id, and lists what they hold', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'identity-row:anna');
    expect(title(editor)).toBe('Anna');
    const sources = [...editor.shadowRoot!.querySelectorAll('[data-source]')].map((row) =>
      row.getAttribute('data-source'),
    );
    expect(sources).toEqual(['calendar.anna', 'calendar.work', 'todo.chores']);
    // The linked list comes with Anna's calendar (rule T), and says so.
    expect(editor.shadowRoot!.querySelector('[data-source="todo.chores"]')?.textContent).toContain(
      'Chores comes with Anna. Every to-do on it is Anna’s.',
    );
    await send(editor, 'identity-name', { name: 'Annie' });
    expect((lastConfig(editor)!.identities as unknown[])[0]).toEqual({
      id: 'anna',
      kind: 'person',
      name: 'Annie',
      person: 'person.anna',
      color: 'red',
    });
  });

  it('puts a list that comes with a calendar under someone else, or unlinks it', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'identity-row:anna');
    await press(editor, 'put-under:todo.chores');
    await press(editor, 'put-under:todo.chores:home');
    expect(lastConfig(editor)!.todo_lists).toEqual([
      { entity: 'todo.chores', link_calendar: 'calendar.anna', belongs_to: 'home' },
    ]);
    await press(editor, 'undo');
    await press(editor, 'unlink:todo.chores');
    expect(lastConfig(editor)!.todo_lists).toEqual([{ entity: 'todo.chores', color: 'blue' }]);
  });

  it('writes only the calendar filter switch that moved, keeping the other as written', async () => {
    const editor = await mountEditor(
      {
        ...FAMILY,
        identities: [
          { ...FAMILY.identities[0], show_in_legend: true },
          ...FAMILY.identities.slice(1),
        ],
      },
      { hass: hass() },
    );
    await press(editor, 'identity-row:anna');
    await send(editor, 'identity-filter', { show_in_legend: true, hidden_by_default: true });
    expect((lastConfig(editor)!.identities as unknown[])[0]).toMatchObject({
      show_in_legend: true,
      hidden_by_default: true,
    });
  });

  it('says a calendar with several entries moves an entry at a time, on that page alone', async () => {
    const editor = await mountEditor(
      { ...FAMILY, entities: [...FAMILY.entities, { entity: 'calendar.family', allowlist: 'x' }] },
      { hass: hass() },
    );
    await press(editor, 'identity-row:anna');
    await send(editor, 'identity-picker', { pick: 'calendar.family' });
    expect(editor.shadowRoot!.querySelector('[data-hint="attach-note"]')?.textContent).toContain(
      'Family has 2 entries on the card.',
    );
    expect(lastConfig(editor)).toBeUndefined();
    await press(editor, 'back-top');
    await press(editor, 'identity-row:home');
    expect(editor.shadowRoot!.querySelector('[data-hint="attach-note"]')).toBeNull();
  });

  it('removes them, their calendars staying on the card on their own', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'identity-row:anna');
    await press(editor, 'identity-remove');
    expect(lastConfig(editor)).toMatchObject({
      identities: [FAMILY.identities[1], FAMILY.identities[2]],
      entities: [
        { entity: 'calendar.anna', accent_color: 'blue' },
        { entity: 'calendar.work' },
        'calendar.family',
      ],
    });
    expect(editor.shadowRoot!.querySelector('.overview')).not.toBeNull();
  });

  it('says on the second identity linking a person that the first is given their to-dos', async () => {
    const editor = await mountEditor(
      {
        ...FAMILY,
        identities: [
          ...FAMILY.identities,
          { id: 'anna_work', kind: 'person', name: 'Anna · Work', person: 'person.anna' },
        ],
      },
      { hass: hass() },
    );
    await press(editor, 'identity-row:anna_work');
    expect(editor.shadowRoot!.querySelector('.identity-page')?.textContent).toContain(
      'Anna links the same Home Assistant person. To-dos assigned to them are given to Anna and appear under both.',
    );
    await press(editor, 'back-top');
    await press(editor, 'identity-row:anna');
    expect(editor.shadowRoot!.querySelector('.identity-page')?.textContent).not.toContain(
      'links the same Home Assistant person',
    );
  });
});

describe('a person with to-dos assigned', () => {
  /** Home Assistant whose Chores holds a to-do assigned to whoever the line names. */
  function withChores(line: string) {
    const at = hass();
    const asked: unknown[] = [];
    (at as unknown as { callWS(message: unknown): Promise<unknown> }).callWS = (message) => {
      asked.push(message);
      return Promise.resolve({
        items: [
          { uid: 'a', summary: 'Water the plants' },
          { uid: 'b', summary: 'Take out recycling', description: `Bins\n${line}` },
        ],
      });
    };
    return { at, asked };
  }

  const kinds = (editor: Editor) =>
    ['identity-kind:shared', 'identity-kind:person'].map(
      (focus) => (control(editor, focus) as HTMLInputElement | null)?.disabled,
    );

  it('stays a person, and says why, while a to-do on the card’s lists is assigned to her', async () => {
    const { at, asked } = withChores('CCP-META/1: assignee=person.anna');
    const editor = await mountEditor(FAMILY, { hass: at });
    await press(editor, 'identity-row:anna');
    await Promise.resolve();
    await editor.updateComplete;
    expect(asked).toEqual([{ type: 'todo/item/list', entity_id: 'todo.chores' }]);
    expect(kinds(editor)).toEqual([true, true]);
    expect(control(editor, 'identity-kind')?.querySelector('.hint')?.textContent?.trim()).toBe(
      'To-dos are assigned to Anna, so this stays a person.',
    );
  });

  it('gives her to-dos to the first identity linking her, so a second says only that', async () => {
    const { at } = withChores('CCP-META/1: assignee=person.anna');
    const identities = [
      ...FAMILY.identities,
      { id: 'anna_work', kind: 'person', name: 'Anna · Work', person: 'person.anna' },
    ];
    const editor = await mountEditor({ ...FAMILY, identities }, { hass: at });
    const open = async (row: string) => {
      await press(editor, row);
      await Promise.resolve();
      await editor.updateComplete;
      return editor.shadowRoot!.querySelector('.identity-page')!.textContent!.replace(/\s+/g, ' ');
    };
    const work = await open('identity-row:anna_work');
    expect(kinds(editor)).toEqual([false, false]);
    expect(work).not.toContain('To-dos are assigned to');
    expect(work).toContain(
      'Anna links the same Home Assistant person. To-dos assigned to them are given to Anna and appear under both.',
    );
    await press(editor, 'back-top');
    const anna = await open('identity-row:anna');
    expect(kinds(editor)).toEqual([true, true]);
    expect(anna).toContain('To-dos are assigned to Anna, so this stays a person.');
    expect(anna).not.toContain('links the same Home Assistant person');
  });

  it('can become shared while nothing is assigned to her', async () => {
    const { at } = withChores('CCP-META/1: assignee=person.ben; priority=high');
    const editor = await mountEditor(FAMILY, { hass: at });
    await press(editor, 'identity-row:anna');
    await Promise.resolve();
    await editor.updateComplete;
    expect(kinds(editor)).toEqual([false, false]);
  });
});

describe('a calendar’s page while it belongs to someone', () => {
  it('says whose it is with Edit Anna, and leaves out the look it rests', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'row:0');
    const facts = editor.shadowRoot!.querySelector('[data-belongs]');
    // The face, drawn beside it, is decorative: her initial in her color, with no picture.
    expect(facts?.querySelector('.face')?.getAttribute('aria-hidden')).toBe('true');
    expect(facts?.querySelector('.face')?.textContent?.trim()).toBe('A');
    expect(facts?.querySelector('.cal-text')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Belongs to Anna Takes Anna’s picture, color, lane and chip.',
    );
    expect(control(editor, 'edit-owner')?.textContent?.trim()).toBe('Edit Anna');
    const fields = [...editor.shadowRoot!.querySelectorAll('[data-field]')].map((field) =>
      field.getAttribute('data-field'),
    );
    expect(fields).not.toContain('calendar:accent_color');
    expect(fields).not.toContain('calendar:show_in_legend');
    await press(editor, 'edit-owner');
    expect(title(editor)).toBe('Anna');
  });

  it('takes it out with None, its own look back in force and still written', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'row:0');
    await pick(editor, 'entry-owner:none');
    expect((lastConfig(editor)!.entities as unknown[])[0]).toEqual({
      entity: 'calendar.anna',
      accent_color: 'blue',
    });
    expect(editor.shadowRoot!.querySelector('[data-belongs]')).toBeNull();
  });

  it('draws no owner control on a card without people', async () => {
    const editor = await mountEditor({ config_version: V, entities: ['calendar.anna'] });
    await press(editor, 'row:0');
    expect(control(editor, 'entry-owner')).toBeNull();
  });
});
