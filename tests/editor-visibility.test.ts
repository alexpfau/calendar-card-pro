/**
 * Visibility conditions in the visual editor: a profile's, which hold for every calendar and list
 * under it, its chip and its lane (DESIGN §1, §8).
 *
 * Under a heading of their own, Who Sees It, on the profile's page after its Calendar Filter & Lane;
 * a calendar's page and a list's draw none. Edited in Home Assistant's own Visibility editor
 * (`ha-card-conditions-editor`, the element under a card's Visibility tab) wherever Home Assistant
 * defines it with the two properties the editor sets, and as YAML in Home Assistant's own code
 * editor (the `object` selector) wherever it does not.
 *
 * Pinned here: the calendar field's words and its form data; that conditions reach the stored
 * profile as written and come back unchanged; that a cleared editor stores nothing, since an empty
 * object would read as one condition the card cannot judge and hide the profile; and which editor
 * shows when. Home Assistant's element cannot be unregistered once defined, so the tests without it
 * come first.
 */

import { LitElement } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import {
  type FormElement,
  fakeHass,
  goEntry,
  goOverview,
  keysOf,
  mountEditor,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Entities from '../src/rendering/editor/entities';
import { lookup } from '../src/rendering/editor/localize';
import { ENTRY_GROUPS } from '../src/rendering/editor/pages';
import { buildEntitySchema } from '../src/rendering/editor/schemas/entity';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { EDITOR_LANGUAGE_STRINGS } from '../src/rendering/editor/translations';

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

const CONDITIONS = [
  { condition: 'user', users: ['8a1c'] },
  {
    condition: 'or',
    conditions: [{ condition: 'state', entity: 'input_boolean.guest', state: 'on' }],
  },
];

describe('the visibility field', () => {
  it('is a code editor under a heading of its own', () => {
    const schema = buildEntitySchema({ view: 'list', config: buildConfig(), language: 'en' });
    const at = schema.findIndex((node) => node.name === 'visibility');

    expect(schema[at]).toEqual({ name: 'visibility', selector: { object: {} } });
    expect(
      ENTRY_GROUPS.filter((group) => group.fields.some(([id]) => id === 'calendar:visibility')).map(
        (group) => [group.key, group.fields.map(([id]) => id)],
      ),
    ).toEqual([['heading.who_sees_it', ['calendar:visibility', 'calendar:private']]]);
  });

  it("is named in Home Assistant's words, and explained", () => {
    expect({
      heading: lookup('en', 'heading.who_sees_it'),
      label: lookup('en', 'entity.visibility'),
      helper: EDITOR_STRINGS['entity.visibility.helper'],
    }).toEqual({
      heading: 'Who Sees It',
      label: 'Conditions',
      helper:
        'Shows this calendar\u2019s events only while all of these conditions hold. Not ' +
        'applied while you edit the card.',
    });
  });

  it('is translated in every language that translates the name', () => {
    const missing = Object.entries(EDITOR_LANGUAGE_STRINGS)
      .filter(([, strings]) => strings['entity.name'] !== undefined)
      .filter(
        ([, strings]) => !strings['entity.visibility'] || !strings['entity.visibility.helper'],
      )
      .map(([language]) => language);

    expect(Object.keys(EDITOR_LANGUAGE_STRINGS).length).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });
});

describe('writing visibility conditions', () => {
  it('stores them as written, and shows them again as written', () => {
    const entry = Entities.fromEntityFormData(ANNA, { visibility: CONDITIONS });

    expect(entry).toEqual({ entity: ANNA, visibility: CONDITIONS });
    expect(Entities.toEntityFormData(entry).visibility).toEqual(CONDITIONS);
  });

  it('stores nothing for a cleared editor, whatever it hands back', () => {
    for (const cleared of [undefined, null, '', [], {}]) {
      expect(Entities.fromEntityFormData(ANNA, { visibility: cleared })).toBe(ANNA);
    }
  });

  it('keeps them through an edit to anything else', () => {
    const before = { entity: ANNA, label: 'A', visibility: CONDITIONS };
    const after = Entities.fromEntityFormData(
      ANNA,
      { ...Entities.toEntityFormData(before), label: 'B' },
      before,
    );

    expect(after).toEqual({ entity: ANNA, label: 'B', visibility: CONDITIONS });
  });
});

describe("which editor a profile's page shows", () => {
  interface ConditionsEditor extends HTMLElement {
    hass: unknown;
    conditions: unknown;
  }

  // With its own localize, which the forms get wrapped and Home Assistant's editor must not.
  const HASS = fakeHass({ localize: (key: string) => key });

  async function render(profiles: ReadonlyArray<unknown>) {
    const element = await mountEditor(
      { config_version: Config.CURRENT_CONFIG_VERSION, profiles },
      { hass: HASS },
    );
    const emitted: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      emitted.push((event as CustomEvent).detail.config as Record<string, unknown>);
    });
    const root = element.shadowRoot!;
    /** Opens one profile's page from its row on the landing, unless it is open. */
    const open = async (id: string) => {
      if (root.querySelector(`[data-page="profile:${id}"]`) !== null) return;
      await goOverview(element);
      const row = root.querySelector<HTMLElement>(`[data-focus="profile-row:${id}"]`);
      if (row === null) throw new Error(`the landing draws no row for the profile ${id}`);
      row.click();
      await element.updateComplete;
    };
    /** Who Sees It's section on a profile's page, opening the page first. */
    const section = async (id: string) => {
      await open(id);
      const found = root.querySelector<HTMLElement>(
        `[data-page="profile:${id}"] [data-heading="profile-visibility"]`,
      );
      if (found === null) throw new Error(`the page of ${id} draws no Who Sees It`);
      return found;
    };
    return {
      element,
      emitted,
      open,
      section,
      /** Home Assistant's editor on a profile's page, opening it first; null where it has none. */
      editorOn: async (id: string) =>
        (await section(id)).querySelector<ConditionsEditor>('ha-card-conditions-editor'),
      /** The YAML box's form on a profile's page, opening it first; null where it has none. */
      yamlOn: async (id: string) =>
        (await section(id)).querySelector<FormElement & { data: Record<string, unknown> }>(
          '[data-focus="profile-visibility"] ha-form',
        ),
    };
  }

  /** Home Assistant's editor, where a page draws one, failing where it draws none. */
  const drawn = (editor: ConditionsEditor | null): ConditionsEditor => {
    if (editor === null) throw new Error("the page draws no Home Assistant's Visibility editor");
    return editor;
  };

  /** What the profiles last written hold, the profile's own keys and its calendars. */
  const written = (emitted: ReadonlyArray<Record<string, unknown>>) =>
    emitted[emitted.length - 1]?.profiles;

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the YAML box where Home Assistant's Visibility editor is not defined", async () => {
    const editor = await render([{ id: 'anna', visibility: CONDITIONS, calendars: [ANNA] }]);

    expect(await editor.editorOn('anna')).toBeNull();
    const form = await editor.yamlOn('anna');
    expect(form?.schema).toEqual([{ name: 'visibility', selector: { object: {} } }]);
    expect(form?.data).toEqual({ visibility: CONDITIONS });
    // Named after its heading, the group a screen reader announces.
    expect(
      (await editor.section('anna'))
        .querySelector('[data-focus="profile-visibility"]')
        ?.getAttribute('aria-label'),
    ).toBe('Who Sees It');
  });

  it("draws no conditions on a calendar's page or a list's page: they are the profile's", async () => {
    const element = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [
          {
            id: 'anna',
            visibility: CONDITIONS,
            calendars: [ANNA],
            todo_lists: [{ entity: 'todo.chores' }],
          },
        ],
      },
      { hass: HASS },
    );
    const root = element.shadowRoot!;
    await goEntry(element, keysOf(element, 'entry')[0]);
    const page = root.querySelector('.entry-page');
    // The denominator: the calendar's page is drawn, Who Sees It holding Private alone.
    expect(page).not.toBeNull();
    expect(
      [
        ...page!.querySelectorAll(
          '.page-group[data-heading="heading.who_sees_it"] .setting[data-setting]',
        ),
      ].map((setting) => setting.getAttribute('data-setting')),
    ).toEqual(['calendar:private']);
    expect(page!.querySelector('[data-field="calendar:visibility"]')).toBeNull();
    expect(page!.querySelector('ha-card-conditions-editor')).toBeNull();

    await goOverview(element);
    root.querySelector<HTMLElement>('[data-focus="profile-row:anna"]')!.click();
    await element.updateComplete;
    root.querySelector<HTMLElement>('[data-focus="child:list:todo.chores"]')!.click();
    await element.updateComplete;
    const list = root.querySelector('.todo-list-page');
    expect(list).not.toBeNull();
    expect(list!.querySelector('[data-field="todo_list:visibility"]')).toBeNull();
    expect(list!.querySelector('ha-card-conditions-editor')).toBeNull();
  });

  it('shows the YAML box where an element of that name lacks the conditions property', async () => {
    const get = customElements.get.bind(customElements);
    vi.spyOn(customElements, 'get').mockImplementation((name) =>
      name === 'ha-card-conditions-editor'
        ? ({ elementProperties: new Map([['hass', {}]]) } as unknown as CustomElementConstructor)
        : get(name),
    );
    const editor = await render([{ id: 'anna', calendars: [ANNA] }]);

    expect(await editor.editorOn('anna')).toBeNull();
    expect((await editor.yamlOn('anna'))?.data).toEqual({});
  });

  it('takes over from the YAML box once Home Assistant defines it, with the stored conditions', async () => {
    // An editor closed before then is let go of, never redrawn, even one the code editor renders
    // after it was removed: Home Assistant hands its hidden visual editor each edit.
    const closed = await render([{ id: 'anna', calendars: [ANNA] }]);
    expect(await closed.editorOn('anna')).toBeNull();
    closed.element.remove();
    (closed.element as unknown as { setConfig(config: unknown): void }).setConfig({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: [ANNA] }],
      title: 'Family',
    });
    await closed.element.updateComplete;
    // The denominator: the removed editor drew Anna's page again, with its YAML box.
    expect(
      closed.element.shadowRoot!.querySelector(
        '[data-page="profile:anna"] [data-focus="profile-visibility"] ha-form',
      ),
    ).not.toBeNull();
    const redrawn = vi.spyOn(closed.element as unknown as LitElement, 'requestUpdate');

    const editor = await render([
      { id: 'anna', visibility: CONDITIONS, calendars: [ANNA] },
      { id: 'ben', calendars: [BEN] },
    ]);
    expect(await editor.editorOn('ben')).toBeNull();
    // Anna's page open, so it is the page already drawn that takes Home Assistant's editor up.
    expect(await editor.editorOn('anna')).toBeNull();

    class ConditionsEditorStub extends LitElement {
      static override properties = {
        hass: { attribute: false },
        conditions: { attribute: false },
      };
    }
    customElements.define('ha-card-conditions-editor', ConditionsEditorStub);
    await customElements.whenDefined('ha-card-conditions-editor');
    await editor.element.updateComplete;

    // Read off the page left open, before anything navigates and draws it again.
    const anna = drawn(
      editor.element.shadowRoot!.querySelector<ConditionsEditor>(
        '[data-page="profile:anna"] ha-card-conditions-editor',
      ),
    );
    expect(anna.conditions).toEqual(CONDITIONS);
    // The editor's own Home Assistant, not the wrapped one its forms get.
    expect(anna.hass).toBe(HASS);
    expect(await editor.yamlOn('anna')).toBeNull();
    const ben = drawn(await editor.editorOn('ben'));
    expect(ben.conditions).toEqual([]);
    expect(await editor.yamlOn('ben')).toBeNull();
    expect(redrawn).not.toHaveBeenCalled();
  });

  it('draws Who Sees It after the Calendar Filter & Lane, last before Remove, with its note', async () => {
    const editor = await render([{ id: 'anna', calendars: [ANNA] }]);
    const conditions = drawn(await editor.editorOn('anna'));
    const container = conditions.parentElement!;
    const section = container.closest('.page-group')!;
    const sections = (at: Element | null) =>
      at?.getAttribute('data-heading') ?? at?.classList.item(0) ?? null;

    // The conditions are the field itself, in place of its YAML form.
    expect(container.getAttribute('data-focus')).toBe('profile-visibility');
    expect(container.getAttribute('aria-label')).toBe('Who Sees It');
    expect(container.querySelector('ha-form')).toBeNull();
    expect(conditions).toBe(container.firstElementChild);
    expect(section.getAttribute('data-heading')).toBe('profile-visibility');
    expect(section.querySelector('h3')?.textContent?.trim()).toBe('Who Sees It');
    expect(section.querySelector('.hint')?.textContent?.trim()).toBe(
      EDITOR_STRINGS['profiles.visibility_note'],
    );
    expect([
      sections(section.previousElementSibling),
      sections(section.nextElementSibling),
    ]).toEqual(['profile-filter', 'page-foot']);
  });

  it('reads one condition written without a list as a list of one', async () => {
    const editor = await render([{ id: 'anna', visibility: CONDITIONS[0], calendars: [ANNA] }]);

    expect(drawn(await editor.editorOn('anna')).conditions).toEqual([CONDITIONS[0]]);
  });

  it('keeps the YAML box for a list holding something that is not a condition, at any depth', async () => {
    const editor = await render([
      { id: 'anna', visibility: [CONDITIONS[0], null], calendars: [ANNA] },
      {
        id: 'anna_2',
        visibility: [{ condition: 'and', conditions: [CONDITIONS[0], null] }],
        calendars: [ANNA],
      },
      { id: 'anna_3', visibility: [{ condition: 'not', conditions: 'user' }], calendars: [ANNA] },
      {
        id: 'ben',
        visibility: [{ condition: 'or', conditions: CONDITIONS[0] }],
        calendars: [BEN],
      },
    ]);

    // Ben's page has Home Assistant's editor; Anna's keep the box that shows what is written.
    const has: boolean[] = [];
    const yaml: boolean[] = [];
    for (const id of ['anna', 'anna_2', 'anna_3', 'ben']) {
      has.push((await editor.editorOn(id)) !== null);
      yaml.push((await editor.yamlOn(id)) !== null);
    }
    expect(has).toEqual([false, false, false, true]);
    expect(yaml).toEqual([true, true, true, false]);
  });

  it('tells it the calendar it edits against where the profile holds one, and nothing otherwise', async () => {
    const editor = await render([
      { id: 'anna', calendars: [ANNA, BEN] },
      { id: 'ben', calendars: [BEN] },
      { id: 'chores', todo_lists: [{ entity: 'todo.chores' }] },
    ]);
    const outside = vi.fn();
    editor.element.shadowRoot!.addEventListener('context-request', outside);
    const ask = async (id: string, context = 'conditions-entity-context') => {
      const callback = vi.fn();
      const request = Object.assign(
        new Event('context-request', { bubbles: true, composed: true }),
        { context, callback, subscribe: true },
      );
      drawn(await editor.editorOn(id)).dispatchEvent(request);
      return callback;
    };

    expect((await ask('ben')).mock.calls[0][0]).toEqual({ mode: 'current', entityId: BEN });
    expect(outside).not.toHaveBeenCalled();
    // A profile holding only a list edits against that list.
    expect((await ask('chores')).mock.calls[0][0]).toEqual({
      mode: 'current',
      entityId: 'todo.chores',
    });
    expect(outside).not.toHaveBeenCalled();
    // Two calendars: no one of them is the current entity, and the request goes on up.
    expect(await ask('anna')).not.toHaveBeenCalled();
    expect(outside).toHaveBeenCalledTimes(1);
    // Any other context goes on up, unanswered.
    expect(await ask('ben', 'something-else')).not.toHaveBeenCalled();
    expect(outside).toHaveBeenCalledTimes(2);
  });

  it('draws a fresh editor once another calendar takes the entry, so it asks again', async () => {
    const editor = await render([{ id: 'anna', calendars: [ANNA] }]);
    const before = drawn(await editor.editorOn('anna'));
    const [key] = keysOf(editor.element, 'entry');

    // The entry's page re-points it, as its Calendar picker does.
    await goEntry(editor.element, key);
    editor.element
      .shadowRoot!.querySelector('.entry-page .entry-calendar-form')!
      .dispatchEvent(new CustomEvent('value-changed', { detail: { value: { calendar: BEN } } }));
    await editor.element.updateComplete;
    expect(written(editor.emitted)).toEqual([{ id: 'anna', calendars: [BEN] }]);

    const after = drawn(await editor.editorOn('anna'));
    expect(after).not.toBe(before);
    const callback = vi.fn();
    after.dispatchEvent(
      Object.assign(new Event('context-request', { bubbles: true, composed: true }), {
        context: 'conditions-entity-context',
        callback,
        subscribe: true,
      }),
    );
    expect(callback.mock.calls[0][0]).toEqual({ mode: 'current', entityId: BEN });
  });

  it('writes what it sends to that profile alone, and nothing more', async () => {
    const editor = await render([
      { id: 'anna', name: 'Anna', calendars: [{ entity: ANNA, label: 'A' }] },
      { id: 'ben', calendars: [BEN] },
    ]);
    const outside = vi.fn();
    editor.element.addEventListener('value-changed', outside);

    drawn(await editor.editorOn('ben')).dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: CONDITIONS },
        bubbles: true,
        composed: true,
      }),
    );

    expect(written(editor.emitted)).toEqual([
      { id: 'anna', name: 'Anna', calendars: [{ entity: ANNA, label: 'A' }] },
      { id: 'ben', visibility: CONDITIONS, calendars: [BEN] },
    ]);
    expect(outside).not.toHaveBeenCalled();
  });

  it('hands back the very list it sent, so it keeps each condition open, through the echo', async () => {
    const editor = await render([
      { id: 'anna', visibility: CONDITIONS, calendars: [ANNA] },
      { id: 'ben', calendars: [BEN] },
    ]);
    // As Home Assistant's editor sends a change: a new list, the changed condition a new object.
    const sent = [{ ...CONDITIONS[0], users: ['8a1c', 'b2d4'] }, CONDITIONS[1]];

    drawn(await editor.editorOn('anna')).dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: sent } }),
    );
    await editor.element.updateComplete;
    expect(drawn(await editor.editorOn('anna')).conditions).toBe(sent);

    // Home Assistant answers the write with the configuration it was sent, which the card has
    // stored as a copy.
    editor.element.setConfig(editor.emitted[editor.emitted.length - 1]);
    await editor.element.updateComplete;
    expect(drawn(await editor.editorOn('anna')).conditions).toBe(sent);
    expect(drawn(await editor.editorOn('ben')).conditions).toEqual([]);
  });

  it('hands over the stored list once it says something else, or another profile takes the place', async () => {
    const editor = await render([{ id: 'anna', visibility: CONDITIONS, calendars: [ANNA] }]);
    const sent = [CONDITIONS[0]];
    drawn(await editor.editorOn('anna')).dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: sent } }),
    );
    await editor.element.updateComplete;

    // The YAML changed under it.
    const changed = [{ condition: 'user', users: ['c3e5'] }];
    editor.element.setConfig({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', visibility: changed, calendars: [ANNA] }],
    });
    await editor.element.updateComplete;
    // What is stored, as a copy of it or itself, never what was sent before.
    expect(drawn(await editor.editorOn('anna')).conditions).toEqual(changed);

    // The same conditions, now on another profile in that place.
    drawn(await editor.editorOn('anna')).dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: sent } }),
    );
    await editor.element.updateComplete;
    const moved = [{ condition: 'user', users: ['8a1c'] }];
    editor.element.setConfig({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'ben', visibility: moved, calendars: [BEN] }],
    });
    await editor.element.updateComplete;
    expect(drawn(await editor.editorOn('ben')).conditions).toEqual(moved);
  });

  it('stores nothing once the last condition is removed', async () => {
    const editor = await render([
      {
        id: 'anna',
        name: 'Anna',
        visibility: CONDITIONS,
        calendars: [{ entity: ANNA, label: 'A' }],
      },
    ]);

    drawn(await editor.editorOn('anna')).dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: [] } }),
    );

    expect(written(editor.emitted)).toEqual([
      { id: 'anna', name: 'Anna', calendars: [{ entity: ANNA, label: 'A' }] },
    ]);
  });

  it('ignores a value-changed that carries no list', async () => {
    const editor = await render([{ id: 'anna', visibility: CONDITIONS, calendars: [ANNA] }]);

    drawn(await editor.editorOn('anna')).dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: CONDITIONS[0] } }),
    );

    expect(editor.emitted).toEqual([]);
  });
});

describe('the line under Who Sees It', () => {
  it('points to Days of the Week, which it adds and focuses as a search result does, writing nothing', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      entities: [ANNA],
    });
    let reported = 0;
    editor.addEventListener('config-changed', () => (reported += 1));
    const [key] = keysOf(editor, 'entry');
    await goEntry(editor, key);
    const root = editor.shadowRoot!;
    const group = root.querySelector('.page-group[data-heading="heading.who_sees_it"]')!;
    const line = group.querySelector('.page-line')!;
    expect(line.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Which days its events show: Which Events › Days of the Week',
    );
    // Days of the Week is folded to its head until something is stored.
    expect(root.querySelector('.field[data-field="calendar:days_of_week"]')).toBeNull();

    line.querySelector<HTMLElement>('button.link')!.click();
    await editor.updateComplete;
    await editor.updateComplete;
    const field = root.querySelector('.field[data-field="calendar:days_of_week"]');
    expect(field).not.toBeNull();
    expect(root.activeElement).toBe(field);
    expect(reported).toBe(0);
  });
});
