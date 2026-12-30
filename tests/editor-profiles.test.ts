/**
 * The editor on profiles (backlog item 821, DESIGN §8): an older card opens upgraded in memory,
 * the landing draws a row per profile, a profile's page writes its own keys, Add puts a profile on
 * the card with what it holds, and every write is the nested shape at the current version.
 */

import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakeHass, lastConfig, mountEditor } from './helpers/editor-host';
import type { EditorElement } from './helpers/editor-host';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Profiles from '../src/rendering/editor/profiles';
import { rowLabel } from '../src/rendering/editor/views/calendars';
import { heldPictures, holdPicture } from '../src/rendering/picture';
import { laneUniverse } from '../src/utils/lanes';
import '../src/calendar-card-pro';

const roots: HTMLElement[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) root.remove();
});

const hass = fakeHass({
  states: {
    'calendar.anna': {
      entity_id: 'calendar.anna',
      state: 'off',
      attributes: { friendly_name: 'Anna' },
    },
    'calendar.work': {
      entity_id: 'calendar.work',
      state: 'off',
      attributes: { friendly_name: 'Work' },
    },
    'person.ben': { entity_id: 'person.ben', state: 'home', attributes: { friendly_name: 'Ben' } },
  },
} as never);

async function mount(config: unknown): Promise<EditorElement & HTMLElement> {
  const editor = (await mountEditor(config, { hass })) as unknown as EditorElement & HTMLElement;
  roots.push(editor);
  return editor;
}

const root = (editor: EditorElement) => (editor as HTMLElement).shadowRoot!;
const rows = (editor: EditorElement) =>
  [...root(editor).querySelectorAll<HTMLElement>('[data-profile]')].map((row) =>
    row.querySelector('.cal-title')?.textContent?.trim(),
  );

describe('opening an older card', () => {
  it('reads v7.1 calendars as profiles, writing nothing and saying nothing', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna', { entity: 'calendar.work', private: true }],
      // An entry naming no list drew nothing, and goes with the first save.
      todo_lists: ['calendar.family'],
    });
    expect(rows(editor)).toEqual(['Anna', 'Work']);
    expect(root(editor).textContent).not.toMatch(/older format|leaves out/);
    expect(lastConfig(editor)).toBeUndefined();
    // The lock marks the private calendar in its profile's second line.
    const work = root(editor).querySelector('[data-profile="work"]')!;
    expect(work.querySelector('.profile-lock')).not.toBeNull();
  });
});

describe('writing', () => {
  it('writes the nested shape at the current version, every id written, on the first change', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna', 'calendar.work'],
    });
    const more = root(editor).querySelector<HTMLButtonElement>('[data-focus="more:profile:work"]')!;
    more.click();
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    root(editor).querySelector<HTMLButtonElement>('[data-focus="strip:profile:work:up"]')!.click();
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(lastConfig(editor)).toEqual({
      type: 'custom:calendar-card-pro',
      config_version: 8,
      card_height: 'auto',
      // The upgrade keeps titles as they drew: no avatar before them yet.
      // Each takes a color (DESIGN A22): the first the card's accent, the next the most distinct.
      profiles: [
        {
          id: 'work',
          color: 'var(--red-color)',
          calendars: [{ entity: 'calendar.work', show_avatar: false }],
        },
        {
          id: 'anna',
          color: 'var(--primary-color, #03a9f4)',
          calendars: [{ entity: 'calendar.anna', show_avatar: false }],
        },
      ],
    });
    expect(rows(editor)).toEqual(['Work', 'Anna']);
  });

  it('sends the nested shape again on Undo, never the flat form it edits in', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna', { entity: 'calendar.work', accent_color: 'red' }],
    });
    const press = async (focus: string) => {
      root(editor).querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`)!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    };
    // One edit first, so the Undo lands on a state the editor wrote rather than the opening YAML,
    // which an Undo back to it sends as it was.
    await press('more:profile:work');
    await press('strip:profile:work:up');
    // The strip stays open on the moved profile.
    await press('strip:profile:work:remove');
    const removed = lastConfig(editor);
    expect((removed?.profiles as unknown[]).length).toBe(1);
    const undo = [...root(editor).querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      /Undo/.test(button.textContent ?? ''),
    )!;
    undo.click();
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const restored = lastConfig(editor)!;
    expect(Object.keys(restored)).not.toContain('entities');
    expect(JSON.stringify(restored)).not.toContain('_ownerId');
    expect(restored.profiles).toEqual([
      { id: 'work', color: 'red', calendars: [{ entity: 'calendar.work', show_avatar: false }] },
      {
        id: 'anna',
        color: 'var(--primary-color, #03a9f4)',
        calendars: [{ entity: 'calendar.anna', show_avatar: false }],
      },
    ]);
  });

  it('adds a profile through Add, its name typed and a calendar picked', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    });
    const element = editor as unknown as {
      _openAdd(opener: string, sources?: string[]): void;
      _adding?: { name: string };
      _confirmAdd(): void;
      updateComplete: Promise<unknown>;
    };
    element._openAdd('add', ['calendar.work']);
    await element.updateComplete;
    expect(root(editor).querySelector('[data-add-dialog]')).not.toBeNull();
    element._adding = { ...element._adding!, name: 'Anna' };
    await element.updateComplete;
    // A name the card already shows offers Open Anna, and Add stays off.
    expect(root(editor).querySelector('[data-add-holder]')).not.toBeNull();
    expect(
      root(editor).querySelector<HTMLButtonElement>('[data-focus="add-confirm"]')!.disabled,
    ).toBe(true);
    element._adding = { ...element._adding!, name: 'Anna Work' };
    await element.updateComplete;
    element._confirmAdd();
    await element.updateComplete;
    expect(lastConfig(editor)?.profiles).toEqual([
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
      // Automatic: Anna draws the card's accent, so the swatch farthest from it, outside the lists'
      // palette (DESIGN A22).
      {
        id: 'anna_work',
        name: 'Anna Work',
        color: 'var(--red-color)',
        calendars: ['calendar.work'],
      },
    ]);
    expect(root(editor).querySelector('[data-page="profile:anna_work"]')).not.toBeNull();
  });

  it('holds an Avatar choice until its value is given, then writes the value', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    });
    const element = editor as unknown as { updateComplete: Promise<unknown> };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await element.updateComplete;
    const form = (focus: string) =>
      root(editor).querySelector<HTMLElement>(`[data-focus="${focus}"] ha-form`);
    const send = async (focus: string, value: Record<string, unknown>) => {
      form(focus)!.dispatchEvent(
        new CustomEvent('value-changed', { detail: { value }, bubbles: true, composed: true }),
      );
      await element.updateComplete;
    };
    expect(form('profile-avatar')).toBeNull();
    await send('profile-avatar-kind', { avatar_kind: 'icon' });
    // Nothing to write yet, and the icon's field is drawn.
    expect(lastConfig(editor)).toBeUndefined();
    expect(form('profile-avatar')).not.toBeNull();
    await send('profile-avatar', { avatar: 'mdi:star' });
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].avatar).toBe(
      'mdi:star',
    );
  });

  it('draws Picture Size for a picture and a person, and not for an icon or none', async () => {
    const open = async (avatar?: string) => {
      const editor = await mount({
        type: 'custom:calendar-card-pro',
        config_version: 7,
        profiles: [
          {
            id: 'anna',
            name: 'Anna',
            ...(avatar === undefined ? {} : { avatar }),
            calendars: ['calendar.anna'],
          },
        ],
      });
      root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      return root(editor).querySelector('[data-focus="profile-avatar-size"]');
    };
    expect(await open('/local/anna.png')).not.toBeNull();
    expect(await open('person.ben')).not.toBeNull();
    expect(await open('mdi:account')).toBeNull();
    expect(await open()).toBeNull();
  });

  it('keeps the key of each list on that list when a profile moves', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'p', name: 'P', todo_lists: ['todo.p'] },
        { id: 'q', name: 'Q', todo_lists: ['todo.q'] },
      ],
    });
    const element = editor as unknown as {
      _todoListKeys: number[];
      _config: { todo_lists: Array<{ entity: string }> };
      updateComplete: Promise<unknown>;
    };
    const keyOf = (entity: string) =>
      element._todoListKeys[element._config.todo_lists.findIndex((each) => each.entity === entity)];
    const before = { p: keyOf('todo.p'), q: keyOf('todo.q') };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="more:profile:q"]')!.click();
    await element.updateComplete;
    root(editor).querySelector<HTMLButtonElement>('[data-focus="strip:profile:q:up"]')!.click();
    await element.updateComplete;
    expect(element._config.todo_lists.map((each) => each.entity)).toEqual(['todo.q', 'todo.p']);
    expect({ p: keyOf('todo.p'), q: keyOf('todo.q') }).toEqual(before);
  });

  it('closes the page of a profile whose id the YAML does not write once it changes from outside', async () => {
    const card = {
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { name: 'Work', calendars: ['calendar.anna'] },
        { name: 'Work', calendars: ['calendar.work'] },
      ],
    };
    const editor = await mount(card);
    const element = editor as unknown as {
      setConfig(config: unknown): void;
      updateComplete: Promise<unknown>;
    };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:work"]')!.click();
    await element.updateComplete;
    expect(root(editor).querySelector('[data-page="profile:work"]')).not.toBeNull();
    const form = root(editor).querySelector<HTMLElement>('[data-focus="profile-name"] ha-form');
    expect(form).not.toBeNull();
    // Reversed in YAML: `work` is now the other profile's id.
    element.setConfig({ ...card, profiles: [card.profiles[1], card.profiles[0]] });
    await element.updateComplete;
    expect(root(editor).querySelector('[data-page^="profile:"]')).toBeNull();
    // A change the page's form sends late reaches neither profile.
    const sent = lastConfig(editor);
    form?.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { name: 'Late' } }, bubbles: true }),
    );
    await element.updateComplete;
    expect(lastConfig(editor)).toBe(sent);
  });

  it('sends the YAML exactly as it opened on an Undo back to it', async () => {
    const opened = {
      type: 'custom:calendar-card-pro',
      config_version: 6,
      entities: ['calendar.anna', 'calendar.work'],
    };
    const editor = await mount(opened);
    const element = editor as unknown as { updateComplete: Promise<unknown> };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="more:profile:work"]')!.click();
    await element.updateComplete;
    root(editor).querySelector<HTMLButtonElement>('[data-focus="strip:profile:work:up"]')!.click();
    await element.updateComplete;
    expect(lastConfig(editor)?.config_version).toBe(8);
    const undo = [...root(editor).querySelectorAll<HTMLButtonElement>('[data-focus^="history"]')]
      .concat([...root(editor).querySelectorAll<HTMLButtonElement>('button')])
      .find((button) =>
        /^Undo/.test(button.getAttribute('aria-label') ?? button.textContent ?? ''),
      );
    undo!.click();
    await element.updateComplete;
    expect(lastConfig(editor)).toEqual(opened);
  });

  it('writes one condition typed in the YAML box as a list of one, never as none', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    });
    const element = editor as unknown as { updateComplete: Promise<unknown> };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await element.updateComplete;
    const form = root(editor).querySelector<HTMLElement>(
      '[data-focus="profile-visibility"] ha-form',
    );
    const condition = { condition: 'user', users: ['abc'] };
    form!.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { visibility: condition } },
        bubbles: true,
        composed: true,
      }),
    );
    await element.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].visibility).toEqual([
      condition,
    ]);
  });

  it('edits one profile without moving a calendar another profile holds too', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: ['calendar.a', 'calendar.b'] },
        { id: 'work', name: 'Work', calendars: ['calendar.c', 'calendar.a'] },
      ],
    });
    const element = editor as unknown as {
      _entryKeys: number[];
      _removeEntry(key: number): void;
      _duplicateEntry(key: number): void;
      updateComplete: Promise<unknown>;
    };
    const work = () =>
      ((lastConfig(editor)?.profiles as Array<Record<string, unknown>>) ?? [])[1]?.calendars;
    element._duplicateEntry(element._entryKeys[1]);
    await element.updateComplete;
    expect(work()).toEqual(['calendar.c', 'calendar.a']);
    element._removeEntry(element._entryKeys[1]);
    await element.updateComplete;
    expect(work()).toEqual(['calendar.c', 'calendar.a']);
  });

  it('hands a shared calendar’s name to its entry in another profile when the named one goes', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          calendars: [{ entity: 'calendar.a', name: 'Shared' }, 'calendar.b'],
        },
        { id: 'work', name: 'Work', calendars: ['calendar.c', 'calendar.a'] },
      ],
    });
    const element = editor as unknown as {
      _entryKeys: number[];
      _removeEntry(key: number): void;
      updateComplete: Promise<unknown>;
    };
    element._removeEntry(element._entryKeys[0]);
    await element.updateComplete;
    expect(lastConfig(editor)?.profiles).toEqual([
      { id: 'anna', name: 'Anna', calendars: ['calendar.b'] },
      {
        id: 'work',
        name: 'Work',
        calendars: ['calendar.c', { entity: 'calendar.a', name: 'Shared' }],
      },
    ]);
  });

  it('keeps a list moved out of the calendars with the profile that held it', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna', 'todo.shopping'] }],
    });
    const element = editor as unknown as {
      _moveToLists(entity: string): void;
      updateComplete: Promise<unknown>;
    };
    element._moveToLists('todo.shopping');
    await element.updateComplete;
    expect(lastConfig(editor)?.profiles).toEqual([
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna'], todo_lists: ['todo.shopping'] },
    ]);
  });

  it('moves a list among the lists of its own profile only', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'anna', name: 'Anna', todo_lists: ['todo.a'] },
        { id: 'ben', name: 'Ben', todo_lists: ['todo.b', 'todo.c'] },
      ],
    });
    const element = editor as unknown as {
      _moveTodoList(entity: string, to: number): void;
      updateComplete: Promise<unknown>;
    };
    // Ben's page draws a handle for each of his lists, and none for Anna's.
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:ben"]')!.click();
    await element.updateComplete;
    expect(
      [...root(editor).querySelectorAll('[data-focus^="handle:todo:"]')].map((handle) =>
        handle.getAttribute('data-focus'),
      ),
    ).toEqual(['handle:todo:todo.b', 'handle:todo:todo.c']);
    element._moveTodoList('todo.c', 0);
    await element.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[1].todo_lists).toEqual([
      'todo.c',
      'todo.b',
    ]);
  });
});

describe('a new profile’s Automatic color (DESIGN A21)', () => {
  // Anna is teal; Ben writes no color, so he and his list draw his Automatic one (DESIGN A22),
  // pink, the farthest from the card's accent and teal. A new profile holding a calendar takes
  // what the card would give it as Automatic: the card's accent, which no calendar's profile holds.
  const CARD = {
    type: 'custom:calendar-card-pro',
    config_version: 7,
    profiles: [
      { id: 'anna', name: 'Anna', color: 'var(--teal-color)', calendars: ['calendar.anna'] },
      { id: 'ben', name: 'Ben', todo_lists: ['todo.ben'] },
    ],
  };
  type Adding = {
    _openAdd(opener: string, sources?: string[]): void;
    _adding?: { name: string };
    _confirmAdd(): void;
    updateComplete: Promise<unknown>;
  };

  async function pickCustom(editor: EditorElement, palette: string) {
    const section = root(editor).querySelector(`[data-focus="${palette}"]`)!;
    expect(section.querySelector('.color-custom ha-form')).toBeNull();
    section.querySelector<HTMLInputElement>('[data-color-row="custom"] input')!.click();
    await editor.updateComplete;
    return {
      section,
      type: async (color: string) => {
        const form = section.querySelector('.color-custom ha-form')!;
        sendColor(form, color);
        await editor.updateComplete;
      },
    };
  }

  function sendColor(form: Element, color: string) {
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        bubbles: true,
        composed: true,
        detail: { value: { color } },
      }),
    );
  }

  function escape(target: Element) {
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  }

  function escapeColor(section: Element) {
    escape(section.querySelector('.color-custom ha-form')!);
  }

  it.each(['title', 'calendar menu'] as const)(
    'lets Escape reach the %s on a profile with an open stored color',
    async (from) => {
      const editor = await mount({
        ...CARD,
        profiles: [{ ...CARD.profiles[0], color: '#64b5f6' }, CARD.profiles[1]],
      });
      root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
      await editor.updateComplete;
      const page = root(editor).querySelector('[data-page="profile:anna"]')!;
      expect(page.querySelector('.color-custom ha-form')).not.toBeNull();
      if (from === 'title') {
        escape(page.querySelector('.page-title')!);
        await editor.updateComplete;
        expect(root(editor).querySelector('[data-page="profile:anna"]')).toBeNull();
      } else {
        const more = page.querySelector<HTMLButtonElement>('[data-focus^="more:child:entry:"]')!;
        more.click();
        await editor.updateComplete;
        expect(more.getAttribute('aria-expanded')).toBe('true');
        escape(page.querySelector('[data-focus^="strip:child:entry:"]')!);
        await editor.updateComplete;
        expect(more.getAttribute('aria-expanded')).toBe('false');
        expect(page.querySelector('.color-custom ha-form')).not.toBeNull();
      }
    },
  );

  it('keeps an unfinished profile color when Escape closes its field', async () => {
    const editor = await mount(CARD);
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await editor.updateComplete;
    const { section, type } = await pickCustom(editor, 'profile-color');
    await type('accent');
    escapeColor(section);
    await editor.updateComplete;
    const reopened = await pickCustom(editor, 'profile-color');
    expect(reopened.section.querySelector('.color-custom ha-form')).toHaveProperty('data', {
      color: 'accent',
    });
    expect(reopened.section.querySelector('.color-invalid')).not.toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('uses the same Custom draft and Undo on a profile without rewriting its prior color', async () => {
    const editor = await mount(CARD);
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await editor.updateComplete;
    const { section, type } = await pickCustom(editor, 'profile-color');
    await type('accent');
    expect(section.querySelector('.color-invalid')?.textContent).toContain('Not a color');
    expect(lastConfig(editor)).toBeUndefined();
    const template = '{{ states("sensor.accent") }}';
    await type(template);
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].color).toBe(
      template,
    );
    await type('home-assistant');
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].color).toBe(
      'home-assistant',
    );
    (editor as unknown as { _undo(): void })._undo();
    await editor.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].color).toBe(
      'var(--teal-color)',
    );
    expect(section.querySelector('[data-color-row="custom"] input')).toHaveProperty(
      'checked',
      false,
    );
    expect(section.querySelector('[data-swatch="var(--teal-color)"] input')).toHaveProperty(
      'checked',
      true,
    );
    expect(section.querySelector('.color-custom')).toBeNull();
  });

  it('updates Custom selection when YAML changes without writing back over it', async () => {
    const config = {
      ...CARD,
      profiles: [{ ...CARD.profiles[0], color: '#64b5f6' }, CARD.profiles[1]],
    };
    const editor = (await mount(config)) as EditorElement & { setConfig(config: unknown): void };
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await editor.updateComplete;
    const section = root(editor).querySelector('[data-focus="profile-color"]')!;
    expect(section.querySelector('[data-color-row="custom"] input')).toHaveProperty(
      'checked',
      true,
    );
    expect(section.querySelector('.color-custom ha-form')).toHaveProperty('data', {
      color: '#64b5f6',
    });
    expect(section.querySelector('[data-swatch="custom"] .color-dot svg')).not.toBeNull();
    editor.setConfig(CARD);
    await editor.updateComplete;
    expect(section.querySelector('[data-color-row="custom"] input')).toHaveProperty(
      'checked',
      false,
    );
    expect(section.querySelector('[data-swatch="var(--teal-color)"] input')).toHaveProperty(
      'checked',
      true,
    );
    expect(section.querySelector('.color-custom')).toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('keeps Add’s Custom color in its draft until the profile is added', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as Adding;
    element._openAdd('add', ['calendar.work']);
    await editor.updateComplete;
    element._adding = { ...element._adding!, name: 'Mia' };
    await editor.updateComplete;
    const { type, section } = await pickCustom(editor, 'add-color');
    await type('accent');
    expect(section.querySelector('.color-kept')?.textContent).toContain('The current color stays');
    expect(root(editor).querySelector('[data-focus="add-confirm"]')).toHaveProperty(
      'disabled',
      true,
    );
    element._confirmAdd();
    expect(lastConfig(editor)).toBeUndefined();
    await type(' var(--training-color) ');
    expect(root(editor).querySelector('[data-focus="add-confirm"]')).toHaveProperty(
      'disabled',
      false,
    );
    element._confirmAdd();
    await editor.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[2].color).toBe(
      'var(--training-color)',
    );
  });

  it('closes only Add’s Custom field on Escape and refuses a late write from a canceled Add', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as Adding;
    element._openAdd('add', ['calendar.work']);
    await editor.updateComplete;
    const first = await pickCustom(editor, 'add-color');
    escapeColor(first.section);
    await editor.updateComplete;
    expect(root(editor).querySelector('[data-add-dialog]')).not.toBeNull();
    expect(first.section.querySelector('.color-custom')).toBeNull();
    const reopened = await pickCustom(editor, 'add-color');
    await reopened.type('#246813');
    const old = first.section.querySelector('.color-custom ha-form')!;
    escape(root(editor).querySelector('[data-focus="add-close"]')!);
    await editor.updateComplete;
    expect(root(editor).querySelector('[data-add-dialog]')).toBeNull();
    element._openAdd('add', ['calendar.work']);
    element._adding = { ...element._adding!, name: 'Mia' };
    await editor.updateComplete;
    sendColor(old, '#123456');
    await editor.updateComplete;
    element._confirmAdd();
    await editor.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[2].color).toBe(
      'var(--primary-color, #03a9f4)',
    );
  });

  it('refuses a late color from a canceled Move & Copy run', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as {
      _openMoveCopy(options: {
        opener: string;
        from: string;
        action: 'move';
        step: 'target';
      }): void;
    };
    async function openNewTarget() {
      element._openMoveCopy({ opener: 'add', from: 'anna', action: 'move', step: 'target' });
      await editor.updateComplete;
      root(editor).querySelector<HTMLInputElement>('[data-focus="move-target::new"]')!.click();
      await editor.updateComplete;
    }

    await openNewTarget();
    const first = await pickCustom(editor, 'move-new-color');
    await first.type('#246813');
    const old = first.section.querySelector('.color-custom ha-form')!;
    escape(root(editor).querySelector('[data-focus="move-close"]')!);
    await editor.updateComplete;
    expect(root(editor).querySelector('[data-move-dialog]')).toBeNull();
    await openNewTarget();
    const palette = root(editor).querySelector('[data-focus="move-new-color"]')!;
    expect(palette.querySelector('.color-custom')).toBeNull();
    sendColor(old, '#123456');
    await editor.updateComplete;
    expect(palette.querySelector('.color-custom')).toBeNull();
    expect(palette.querySelector('[data-color-row="automatic"] input')).toHaveProperty(
      'checked',
      true,
    );
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('names the swatch it picks in Add, and writes it with what it adds bare', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as Adding;
    element._openAdd('add', ['calendar.work', 'todo.mia']);
    await element.updateComplete;
    const automatic = root(editor).querySelector('[data-add-dialog] [data-color-row="automatic"]')!;
    expect(automatic.querySelector('.color-row-label')?.textContent).toBe(
      "Automatic · Home Assistant's primary color",
    );
    expect(automatic.querySelector('input')?.checked).toBe(true);
    element._adding = { ...element._adding!, name: 'Mia' };
    await element.updateComplete;
    element._confirmAdd();
    await element.updateComplete;
    // The calendar and the list write no color of their own, so they draw in Mia's.
    expect((lastConfig(editor)?.profiles as unknown[])[2]).toEqual({
      id: 'mia',
      name: 'Mia',
      color: 'var(--primary-color, #03a9f4)',
      calendars: ['calendar.work'],
      todo_lists: ['todo.mia'],
    });
  });

  it('shows the color Add wrote as Automatic on the new profile’s page', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as Adding;
    element._openAdd('add', ['calendar.work']);
    element._adding = { ...element._adding!, name: 'Mia' };
    await element.updateComplete;
    element._confirmAdd();
    await element.updateComplete;
    const color = root(editor).querySelector(
      '[data-page="profile:mia"] [data-focus="profile-color"]',
    )!;
    expect(
      color.querySelector<HTMLInputElement>('[data-color-row="automatic"] input')!.checked,
    ).toBe(true);
    expect(color.querySelector('[data-swatch="custom"]')!.classList).toContain('add');
  });

  it('shows the colors the upgrade chose in order as Automatic on each page', async () => {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.a', 'calendar.b', 'calendar.c'],
    });
    for (const id of ['a', 'b', 'c']) {
      root(editor).querySelector<HTMLButtonElement>(`[data-focus="profile-row:${id}"]`)!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const automatic = root(editor).querySelector<HTMLInputElement>(
        '[data-focus="profile-color"] [data-color-row="automatic"] input',
      )!;
      expect(automatic.checked, id).toBe(true);
      root(editor).querySelector<HTMLButtonElement>('[data-focus="back-top"]')!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    }
  });

  it('names the color Move & Copy gives a new profile as the card would read it after the move', async () => {
    // The upgrade gives Anna the card's accent; once her one calendar moves, Mia holds it first.
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna', 'calendar.ben'],
    });
    const element = editor as unknown as {
      _moveCopy?: unknown;
      _applyMoveCopy(): void;
      updateComplete: Promise<unknown>;
    };
    element._moveCopy = {
      opener: 'x',
      step: 'review',
      action: 'move',
      picked: [{ kind: 'entry', key: 0 }],
      target: ':new',
      fresh: { name: 'Mia' },
      copyTo: [],
      query: '',
      only: 'all',
      acknowledged: false,
    };
    element._applyMoveCopy();
    await element.updateComplete;
    const mia = (lastConfig(editor)?.profiles as Array<Record<string, unknown>>).find(
      (profile) => profile.id === 'mia',
    );
    expect(mia?.color).toBe('var(--primary-color, #03a9f4)');
  });

  it('writes a swatch picked in Add over Automatic', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as Adding;
    element._openAdd('add', ['calendar.work']);
    await element.updateComplete;
    root(editor)
      .querySelector<HTMLInputElement>('[data-focus="add-color:var(--indigo-color)"]')!
      .click();
    element._adding = { ...element._adding!, name: 'Mia' };
    await element.updateComplete;
    element._confirmAdd();
    await element.updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[2].color).toBe(
      'var(--indigo-color)',
    );
  });

  it('gives a profile Move & Copy makes on the way the same color', async () => {
    const editor = await mount(CARD);
    const element = editor as unknown as {
      _moveCopy?: unknown;
      _applyMoveCopy(): void;
      updateComplete: Promise<unknown>;
    };
    element._moveCopy = {
      opener: 'x',
      step: 'target',
      action: 'move',
      picked: [{ kind: 'entry', key: 0 }],
      target: ':new',
      fresh: { name: 'Mia' },
      copyTo: [],
      query: '',
      only: 'all',
      acknowledged: false,
    };
    await element.updateComplete;
    const { type, section } = await pickCustom(editor, 'move-new-color');
    await type('accent');
    expect(root(editor).querySelector('[data-focus="move-next"]')).toHaveProperty('disabled', true);
    expect(section.querySelector('.color-kept')).not.toBeNull();
    await type('#123987');
    expect(root(editor).querySelector('[data-focus="move-next"]')).toHaveProperty(
      'disabled',
      false,
    );
    escapeColor(section);
    await element.updateComplete;
    expect(root(editor).querySelector('[data-move-dialog]')).not.toBeNull();
    expect(section.querySelector('.color-custom')).toBeNull();
    const choice = section.querySelector('[data-color-row="custom"] input')!;
    expect(choice).toHaveProperty('checked', true);
    choice.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
    );
    await element.updateComplete;
    expect(section.querySelector('.color-custom ha-form')).toHaveProperty('data', {
      color: '#123987',
    });
    expect(lastConfig(editor)).toBeUndefined();
    element._moveCopy = { ...(element._moveCopy as object), step: 'review' };
    element._applyMoveCopy();
    await element.updateComplete;
    expect((lastConfig(editor)?.profiles as unknown[])[2]).toEqual({
      id: 'mia',
      name: 'Mia',
      color: '#123987',
      calendars: ['calendar.anna'],
    });
  });

  it('names the color a profile’s unset color draws on its page: Automatic, never None (A22)', async () => {
    const editor = await mount(CARD);
    const open = async (id: string) => {
      root(editor).querySelector<HTMLButtonElement>(`[data-focus="profile-row:${id}"]`)!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    };
    await open('ben');
    const unset = root(editor).querySelector('[data-focus="profile-color"] [data-color-row]')!;
    // A profile of lists alone without a color draws the swatch farthest from the card's.
    expect(unset.querySelector('.color-row-label')?.textContent).toBe('Automatic · Pink');
    expect(unset.querySelector('input')?.checked).toBe(true);
    expect(unset.querySelector('.color-dot.crossed')).toBeNull();
    expect(root(editor).textContent).not.toContain('None');
  });

  it('shows a hex a swatch draws as that swatch, and a color of its own as a swatch of its own (A28)', async () => {
    const page = async (color: string) => {
      const editor = await mount({
        ...CARD,
        profiles: [{ ...CARD.profiles[0], color }, CARD.profiles[1]],
      });
      root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
      await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      return root(editor).querySelector('[data-focus="profile-color"]')!;
    };
    const pink = await page('#E91E63');
    expect(
      pink.querySelector<HTMLInputElement>('[data-swatch="var(--pink-color)"] input')!.checked,
    ).toBe(true);
    expect(pink.querySelector('[data-swatch="custom"]')!.classList).toContain('add');
    const own = await page('#123456');
    expect(own.querySelector('[data-color-row="custom"] input')).toHaveProperty('checked', true);
    const swatch = own.querySelector<HTMLElement>('[data-swatch="custom"]')!;
    expect(swatch.classList).not.toContain('add');
    expect(swatch.getAttribute('style')).toBe('--dot: #123456');
    const picker = swatch.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(picker.value).toBe('#123456');
  });

  it('writes the color the browser’s picker gives from the swatch of its own (A28)', async () => {
    const editor = await mount(CARD);
    root(editor).querySelector<HTMLButtonElement>('[data-focus="profile-row:anna"]')!.click();
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const picker = root(editor).querySelector<HTMLInputElement>(
      '[data-focus="profile-color"] [data-swatch="custom"] input[type="color"]',
    )!;
    picker.value = '#abcdef';
    picker.dispatchEvent(new Event('change'));
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect((lastConfig(editor)?.profiles as Array<Record<string, unknown>>)[0].color).toBe(
      '#abcdef',
    );
    const section = root(editor).querySelector('[data-focus="profile-color"]')!;
    expect(section.querySelector('[data-color-row="custom"] input')).toHaveProperty(
      'checked',
      true,
    );
    expect(section.querySelector('.color-custom ha-form')).toHaveProperty('data', {
      color: '#abcdef',
    });
  });
});

describe('avatars on a dark theme', () => {
  it('lightens initials on a dark editor as the card does, and leaves a light one’s host as it was', async () => {
    // The letters read --calendar-card-avatar-dark (todos/avatar.ts); the editor drew them in the
    // light card's ink on a dark disc until it said whether it was dark.
    const config = {
      type: 'custom:calendar-card-pro',
      config_version: 7,
      profiles: [
        { id: 'gw', name: 'Grandparents Weekend', color: '#ff9800', calendars: ['calendar.anna'] },
      ],
    };
    const dark = (await mountEditor(config, {
      hass: { ...hass, themes: { darkMode: true } } as never,
    })) as unknown as HTMLElement;
    roots.push(dark);
    expect(dark.style.getPropertyValue('--calendar-card-avatar-dark')).toBe('1');
    const light = (await mountEditor(config, {
      hass: { ...hass, themes: { darkMode: false } } as never,
    })) as unknown as HTMLElement;
    roots.push(light);
    expect(light.getAttribute('style')).toBeNull();
  });
});

describe('avatar pictures', () => {
  const picture = '/api/image/serve/editor-anna/256x256';
  const config = {
    type: 'custom:calendar-card-pro',
    config_version: 7,
    profiles: [{ id: 'anna', name: 'Anna', person: 'person.anna', calendars: ['calendar.anna'] }],
  };
  const withPicture = fakeHass({
    states: {
      ...hass.states,
      'person.anna': {
        entity_id: 'person.anna',
        state: 'home',
        attributes: { friendly_name: 'Anna', entity_picture: picture },
      },
    },
  } as never);

  it('holds them with the holder the card hands it, and with its own where none was handed', async () => {
    // Backlog item 850: one holder for the page, the card's; an editor no card handed one, as one
    // a card of another release made, still holds what it draws.
    const spy = vi.spyOn(globalThis, 'Image').mockImplementation(function () {
      return { decoding: '', src: '', decode: () => Promise.resolve() };
    } as unknown as typeof Image);
    try {
      const editor = (await mountEditor(config, {
        hass: withPicture,
      })) as unknown as HTMLElement & {
        holdPicture?: typeof holdPicture;
        requestUpdate(): void;
        updateComplete: Promise<boolean>;
      };
      roots.push(editor);
      expect(
        editor.shadowRoot!.querySelector(`.profile-avatar img[src="${picture}"]`),
      ).not.toBeNull();
      expect(heldPictures()).toContain(picture);

      const handed = vi.fn();
      editor.holdPicture = handed;
      editor.requestUpdate();
      await editor.updateComplete;
      expect(handed).toHaveBeenCalledWith(picture, 'person.anna');
    } finally {
      spy.mockRestore();
    }
  });

  it('holds a calendar’s picture label with the holder it is handed, as the person’s', () => {
    // Backlog item 850: a calendar row's picture label is held as the card holds its own.
    const handed = vi.fn();
    const host = document.createElement('div');
    render(rowLabel({ type: 'image', value: picture, person: 'person.anna' }, false, handed), host);
    expect(host.querySelector('img')?.getAttribute('src')).toBe(picture);
    expect(handed).toHaveBeenCalledWith(picture, 'person.anna');
    render(rowLabel({ type: 'text', value: 'W' }, false, handed), host);
    expect(handed).toHaveBeenCalledTimes(1);
  });

  it('is handed the card’s holder by getConfigElement', async () => {
    if (!customElements.get('calendar-card-pro-dev-editor')) {
      customElements.define('calendar-card-pro-dev-editor', class extends HTMLElement {});
    }
    const Card = customElements.get('calendar-card-pro-dev') as unknown as {
      getConfigElement(): Promise<HTMLElement & { holdPicture?: unknown }>;
    };
    const element = await Card.getConfigElement();
    expect(element.holdPicture).toBe(holdPicture);
  });
});

describe('The Lane control reads a lane as the card does', () => {
  /**
   * The Lane control's choice and its line under it, on a profile's page.
   *
   * @param profiles - The card's profiles
   * @param id - The profile whose page is open
   * @returns The choice and the line
   */
  async function laneOn(
    profiles: ReadonlyArray<Record<string, unknown>>,
    id: string,
  ): Promise<{ mode: unknown; helper: string }> {
    const editor = await mount({
      type: 'custom:calendar-card-pro',
      config_version: 8,
      profiles,
      time_grid: { lanes: true },
      view: 'time_grid',
    });
    root(editor).querySelector<HTMLElement>(`[data-focus="profile-row:${id}"]`)!.click();
    await editor.updateComplete;
    const form = root(editor).querySelector('[data-focus="profile-lane"] ha-form') as unknown as {
      data: Record<string, unknown>;
      schema: ReadonlyArray<{ name: string }>;
      computeHelper(schema: { name: string }): string;
    };
    return {
      mode: form.data.lane_mode,
      helper: form.computeHelper(form.schema.find(({ name }) => name === 'lane_mode')!),
    };
  }

  it('reads a lane naming its own profile as its own lane, never a lane named in YAML', async () => {
    const { mode, helper } = await laneOn(
      [
        { id: 'demo_leo', name: 'Leo', lane: 'demo_leo', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
      ],
      'demo_leo',
    );
    expect(mode).toBe('own');
    expect(helper).not.toContain('demo_leo');
  });

  it('reads `others` on a profile whose id is `others` as its own lane, not In Others', async () => {
    const { mode, helper } = await laneOn(
      [
        { id: 'others', name: 'Others', lane: 'others', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
      ],
      'others',
    );
    expect(mode).toBe('own');
    expect(helper).not.toMatch(/^Shares one lane, Others/);
  });

  it('names a lane named in YAML as the card reads it, without its spaces', async () => {
    const { mode, helper } = await laneOn(
      [{ id: 'anna', lane: '  Kids  ', calendars: ['calendar.anna'] }],
      'anna',
    );
    expect(mode).toBe('named');
    expect(helper).toContain('the lane Kids, named');
  });
});

describe('No Lane, and In Others', () => {
  it('say what the card does with them, and write their line', async () => {
    const config = {
      type: 'custom:calendar-card-pro',
      config_version: 8,
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'bins', name: 'Bins', lane: false, calendars: ['calendar.work'] },
      ],
      time_grid: { lanes: true },
      view: 'time_grid',
    };
    const card = document.createElement('calendar-card-pro-dev') as unknown as {
      setConfig(config: unknown): void;
      config: Types.Config;
    };
    card.setConfig(config);
    const lanes = laneUniverse(ViewConfig.resolveEffectiveConfig(card.config, 'grid'), 'grid');
    expect(lanes.map(({ key }) => key)).toEqual(['profile:anna']);
    const editor = await mount(config);
    root(editor).querySelector<HTMLElement>('[data-focus="profile-row:bins"]')!.click();
    await editor.updateComplete;
    const form = root(editor).querySelector('[data-focus="profile-lane"] ha-form') as unknown as {
      schema: ReadonlyArray<{ name: string }>;
      computeHelper(schema: { name: string }): string;
    };
    const helper = () => form.computeHelper(form.schema.find(({ name }) => name === 'lane_mode')!);
    expect(helper()).toMatch(/^It takes no lane: its events and to-dos run across all of them\./);
    expect(Profiles.laneChoiceOf('others', ['anna'], 'leo')).toEqual({ mode: 'others' });
    expect(Profiles.laneChoiceOf('others', ['others'], 'leo')).toEqual({
      mode: 'share',
      with: 'others',
    });
    expect(Profiles.laneFor('others', undefined, false)).toBe('others');
  });
});
