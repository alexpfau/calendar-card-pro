/**
 * Converting an existing card in the editor (backlog item 822): the line under Calendars while
 * calendars show a person's picture, the review it opens, Apply, Not Now, and the one-press
 * shortcuts on a calendar's and a shared space's page. Read off the mounted editor, as a user
 * meets it; `tests/editor-conversion-card.test.ts` holds what a conversion changes on the card.
 *
 * Every name is invented.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, goEntry, keysOf, lastConfig, mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { DECLINED_KEY } from '../src/rendering/editor/conversion';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

const V = Config.CURRENT_CONFIG_VERSION;

/** Home Assistant with Anna's, Ben's and Leo's calendars, and pictures for Anna and Ben. */
function hass(): Types.Hass {
  const person = (name: string, picture: boolean) => ({
    state: 'home',
    attributes: {
      friendly_name: name,
      ...(picture && { entity_picture: `/api/image/person.${name.toLowerCase()}.png` }),
    },
  });
  return fakeHass({
    states: {
      'calendar.anna': { state: 'off', attributes: { friendly_name: 'Anna' } },
      'calendar.anna_work': { state: 'off', attributes: { friendly_name: 'Work' } },
      'calendar.ben': { state: 'off', attributes: { friendly_name: 'Ben' } },
      'calendar.leo': { state: 'off', attributes: { friendly_name: 'Leo' } },
      'calendar.family': { state: 'off', attributes: { friendly_name: 'Family' } },
      'todo.chores': { state: '2', attributes: { friendly_name: 'Chores', supported_features: 7 } },
      'person.anna': person('Anna', true),
      'person.ben': person('Ben', true),
      'person.leo': person('Leo', false),
    },
  } as never);
}

/** A family: Ben clean with his list, Anna on two calendars, Leo without a picture. */
const FAMILY = {
  config_version: V,
  entities: [
    { entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63' },
    { entity: 'calendar.anna_work', label: 'person.anna', accent_color: '#757575' },
    { entity: 'calendar.ben', label: 'person.ben', accent_color: '#3f51b5' },
    { entity: 'calendar.leo', label: 'person.leo' },
    'calendar.family',
  ],
  todo_lists: [{ entity: 'todo.chores', link_calendar: 'calendar.ben' }],
};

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
  await editor.updateComplete;
}

/** Turns a checkbox or a radio by its `data-focus`. */
async function choose(editor: Editor, focus: string, checked = true): Promise<void> {
  const input = control(editor, focus) as HTMLInputElement | null;
  if (!input) throw new Error(`No input ${focus}`);
  input.checked = checked;
  input.dispatchEvent(new Event('change'));
  await editor.updateComplete;
}

/** The landing's line, as read. */
function line(editor: Editor): string | undefined {
  return editor
    .shadowRoot!.querySelector('[data-conversion-line] span')
    ?.textContent?.replace(/\s+/g, ' ')
    .trim();
}

/** Each candidate the review shows, by key, and whether it is picked. */
function picked(editor: Editor): Record<string, boolean | null> {
  return Object.fromEntries(
    [...editor.shadowRoot!.querySelectorAll<HTMLElement>('[data-candidate]')].map((each) => [
      each.dataset.candidate,
      each.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked ?? null,
    ]),
  );
}

describe('the landing line', () => {
  it('counts the calendars that look like people, under Calendars', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    expect(line(editor)).toBe('3 calendars look like people');
    const block = editor.shadowRoot!.querySelector('[data-heading="calendars"]')!;
    expect(block.querySelector('[data-conversion-line]')).not.toBeNull();
  });

  it('is not drawn where no calendar shows a picture Home Assistant has', async () => {
    const editor = await mountEditor(
      { config_version: V, entities: [{ entity: 'calendar.leo', label: 'person.leo' }] },
      { hass: hass() },
    );
    expect(line(editor)).toBeUndefined();
    const plain = await mountEditor({ config_version: V, entities: ['calendar.anna'] });
    expect(line(plain)).toBeUndefined();
  });

  it('stays declined in this browser until another calendar looks like someone', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'conversion-decline');
    expect(line(editor)).toBeUndefined();
    expect(localStorage.getItem(DECLINED_KEY)).not.toBeNull();
    // Nothing written to the card, and the review stays a row away under More.
    expect(lastConfig(editor)).toBeUndefined();
    expect(control(editor, 'conversion-review')?.classList.contains('nav-row')).toBe(true);
    document.body.replaceChildren();
    const again = await mountEditor(FAMILY, { hass: hass() });
    expect(line(again)).toBeUndefined();
    const more = await mountEditor(
      {
        ...FAMILY,
        entities: [...FAMILY.entities, { entity: 'calendar.family', label: 'person.leo' }],
      },
      {
        hass: fakeHass({
          states: {
            ...hass().states,
            'person.leo': { state: 'home', attributes: { entity_picture: '/leo.png' } },
          },
        }),
      },
    );
    expect(line(more)).not.toBeUndefined();
  });
});

describe('the review', () => {
  it('picks the clean, offers the rest, groups a shared picture and says what is not offered', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'conversion-review');
    expect(editor.shadowRoot!.querySelector('.page-title')?.textContent?.trim()).toBe(
      'People on This Card',
    );
    expect(picked(editor)).toEqual({ 'calendar.ben': true });
    // Anna's picture is on two calendars: left as it is until a choice is made.
    const shared = editor.shadowRoot!.querySelector('[data-shared]')!;
    expect(shared.querySelector('legend')?.textContent?.trim()).toBe(
      'Anna’s picture is on Anna and Work.',
    );
    await choose(editor, 'conversion-shared-anna:one');
    expect(Object.keys(picked(editor))).toEqual(['calendar.ben', 'merge:person.anna']);
    // Leo is listed with why, and never offered.
    expect(editor.shadowRoot!.textContent).toContain(
      'Leo: Home Assistant has no picture for person.leo',
    );
    // Each shows its before and after, and Ben's list comes with him.
    const ben = editor.shadowRoot!.querySelector('[data-candidate="calendar.ben"]')!;
    expect(
      [...ben.querySelectorAll('tbody tr')].map((row) =>
        row.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Chip Ben Ben', 'Lane Ben Ben', 'Color #3f51b5 #3f51b5']);
    expect(ben.querySelector('tbody td:last-child .face')).not.toBeNull();
    expect(ben.textContent).toContain('Chores comes with it. Every to-do on it will be Ben’s.');
    // What the card's first person brings, said once.
    expect(editor.shadowRoot!.querySelector('.conversion-page')!.textContent).toContain(
      'its calendar filter offers Only, to show one person at a time, and to-dos on shared lists',
    );
  });

  it('writes the people and belongs_to as one undo step, and lands on them', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'conversion-review');
    await choose(editor, 'conversion-shared-anna:one');
    await press(editor, 'conversion-apply');
    const config = lastConfig(editor)!;
    expect(config.identities).toEqual([
      { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: '#e91e63' },
      { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben', color: '#3f51b5' },
    ]);
    expect(
      (config.entities as unknown[]).map((each) => (each as { belongs_to?: string }).belongs_to),
    ).toEqual(['anna', 'anna', 'ben', undefined, undefined]);
    // Every other key is as it was.
    expect((config.entities as Array<Record<string, unknown>>)[1].accent_color).toBe('#757575');
    expect(config.todo_lists).toEqual([
      { entity: 'todo.chores', link_calendar: 'calendar.ben', belongs_to: 'ben' },
    ]);
    expect(config).not.toHaveProperty('config_version', 7);
    expect(editor.shadowRoot!.querySelector('[data-heading="people"]')).not.toBeNull();
    expect(line(editor)).toBeUndefined();
    await press(editor, 'undo');
    expect(lastConfig(editor)).toEqual(FAMILY);
  });

  it('applies nothing with nothing picked', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await press(editor, 'conversion-review');
    await choose(editor, 'conversion:calendar.ben', false);
    expect((control(editor, 'conversion-apply') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the shortcuts', () => {
  it('makes a calendar with a picture its person in one press', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await goEntry(editor, keysOf(editor, 'entry')[2]);
    const block = editor.shadowRoot!.querySelector('[data-conversion-shortcut]')!;
    expect(block.textContent).toContain('This calendar shows Ben’s picture.');
    await press(editor, 'conversion-make');
    const config = lastConfig(editor)!;
    expect(config.identities).toEqual([
      { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben', color: '#3f51b5' },
    ]);
    expect(editor.shadowRoot!.querySelector('[data-conversion-shortcut]')).toBeNull();
  });

  it('is not offered on a calendar whose picture Home Assistant lacks', async () => {
    const editor = await mountEditor(FAMILY, { hass: hass() });
    await goEntry(editor, keysOf(editor, 'entry')[3]);
    expect(editor.shadowRoot!.querySelector('[data-conversion-shortcut]')).toBeNull();
  });

  it('keeps the name a shared space without one shows', async () => {
    const editor = await mountEditor(
      {
        config_version: V,
        identities: [{ id: 'kids', kind: 'shared' }],
        entities: [
          { entity: 'calendar.ben', label: 'person.ben', belongs_to: 'kids' },
          { entity: 'calendar.leo', label: 'person.ben', belongs_to: 'kids' },
        ],
      },
      { hass: hass() },
    );
    await press(editor, 'identity-row:kids');
    await press(editor, 'conversion-make');
    expect(lastConfig(editor)!.identities).toEqual([
      {
        id: 'kids',
        kind: 'person',
        name: 'kids',
        person: 'person.ben',
        color: 'var(--primary-color, #03a9f4)',
      },
    ]);
  });

  it('makes a shared space without a look its calendars’ person', async () => {
    const editor = await mountEditor(
      {
        config_version: V,
        identities: [{ id: 'anna', kind: 'shared', name: 'Anna' }],
        entities: [
          {
            entity: 'calendar.anna',
            label: 'person.anna',
            accent_color: '#e91e63',
            belongs_to: 'anna',
          },
          { entity: 'calendar.anna_work', label: 'person.anna', belongs_to: 'anna' },
          'calendar.family',
        ],
      },
      { hass: hass() },
    );
    await press(editor, 'identity-row:anna');
    expect(editor.shadowRoot!.querySelector('[data-conversion-shortcut]')?.textContent).toContain(
      'Every calendar here shows Anna’s picture.',
    );
    await press(editor, 'conversion-make');
    expect(lastConfig(editor)!.identities).toEqual([
      { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: '#e91e63' },
    ]);
  });
});
