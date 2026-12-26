/**
 * Quick Setup's step "Who Uses This Card?" as it is pressed (backlog item 791). What it writes is
 * pinned in `quick-setup-people.test.ts`. Names are invented.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { changeField, fakeHass, mountEditor } from './helpers/editor-host';
import { CURRENT_CONFIG_VERSION } from '../src/config/config';
import * as Profiles from '../src/rendering/editor/profiles';

type Raw = Record<string, unknown>;
type EditorHost = Awaited<ReturnType<typeof mountEditor>>;

const named = (name: string) => ({ attributes: { friendly_name: name } });
const HOME = {
  'person.anna': named('Anna Berg'),
  'person.ben': named('Ben'),
  'calendar.anna': named('Anna'),
  'calendar.anna_work': named('Anna Work'),
  'calendar.shifts': named('Shifts'),
  'todo.ben': named('Ben'),
};

const root = (editor: EditorHost): ShadowRoot => editor.shadowRoot!;
const click = async (editor: EditorHost, selector: string): Promise<void> => {
  root(editor).querySelector<HTMLElement>(selector)!.click();
  await editor.updateComplete;
};
const words = (element: Element): string => element.textContent!.replace(/\s+/g, ' ').trim();
const all = (editor: EditorHost, selector: string): string[] =>
  [...root(editor).querySelectorAll(selector)].map(words);
const rows = (editor: EditorHost) => all(editor, '.member-row .story-text');
const offers = (editor: EditorHost) => all(editor, '.quick-setup .member-offers .text-button');
const canGoOn = (editor: EditorHost): boolean =>
  !root(editor).querySelector<HTMLButtonElement>('[data-quick-setup-next]')!.disabled;

/** Answers one of the open row's fields, as Home Assistant's form reports it. */
const tell = async (editor: EditorHost, field: string, value: unknown): Promise<void> => {
  const form = [...root(editor).querySelectorAll<HTMLElement>('.member-body ha-form')].find(
    (each) => (each as unknown as { schema: Array<{ name: string }> }).schema[0].name === field,
  )!;
  form.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { [field]: value } } }));
  await editor.updateComplete;
};

const start = async (
  story: string,
  config: Raw = { config_version: CURRENT_CONFIG_VERSION, profiles: [] },
  states: Raw = HOME,
): Promise<EditorHost> => {
  const editor = await mountEditor(
    { type: 'custom:calendar-card-pro', ...config },
    { hass: fakeHass({ states }) },
  );
  await click(editor, '[data-quick-setup-open]');
  await click(editor, `[data-story="${story}"]`);
  await click(editor, '[data-quick-setup-next]');
  return editor;
};
const profilesOf = (editor: EditorHost): unknown =>
  Profiles.toNested(
    (editor as unknown as { _quickSetup: { builtCard: Raw } })._quickSetup.builtCard,
  ).profiles;

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('Quick Setup asks who uses the card', () => {
  it('adds each of Home Assistant’s people with one press, and a shared space', async () => {
    const editor = await start('family_hub');
    expect(rows(editor)).toEqual([]);
    expect(offers(editor)).toEqual([
      'Add Anna Berg',
      'Add Ben',
      'Add Someone Else',
      'Add Household',
    ]);
    expect(canGoOn(editor)).toBe(false);

    await click(editor, '[data-focus="quick-setup-person:person.anna"]');
    // Hers by name alone: Anna Work is not put on a card others see without being asked for.
    expect(rows(editor)).toEqual(['Anna Berg Anna']);
    expect(canGoOn(editor)).toBe(true);
    // Its button is gone, and focus is on the row it added.
    await vi.waitFor(() =>
      expect(root(editor).activeElement?.getAttribute('data-focus')).toBe('quick-setup-member:0'),
    );
    await click(editor, '[data-focus="quick-setup-person:person.ben"]');
    await click(editor, '[data-focus="quick-setup-space"]');
    expect(rows(editor)).toEqual(['Anna Berg Anna', 'Ben Ben', 'Household No calendars or lists']);
    // Nobody is left to offer, so Someone is not Someone Else.
    expect(offers(editor).filter((each) => each.startsWith('Add'))).toEqual(['Add Someone']);
  });

  it('says right above Next what is still missing', async () => {
    const editor = await start('family_hub');
    const missing = () => all(editor, '.quick-setup-missing');
    expect(canGoOn(editor)).toBe(false);
    expect(missing()).toEqual(['Add someone with a calendar to go on.']);
    await click(editor, '[data-focus="quick-setup-person:person.ben"]');
    expect(missing()).toEqual(['Choose at least one calendar to go on.']);
    await click(editor, '[data-focus="quick-setup-person:person.anna"]');
    expect(missing()).toEqual([]);
    expect(canGoOn(editor)).toBe(true);
  });

  it('keeps who was told when an example without the step is picked after', async () => {
    const editor = await start('family_hub', undefined, {
      ...HOME,
      'calendar.ben': named('Ben'),
    });
    const kept = () => all(editor, '.quick-setup-kept');
    await click(editor, '[data-focus="quick-setup-person:person.anna"]');
    await click(editor, '[data-focus="quick-setup-person:person.ben"]');
    await click(editor, '[data-focus="quick-setup-member:0"]');
    await tell(editor, 'name', 'Anya');
    await click(editor, '[data-quick-setup-back]');
    await click(editor, '[data-story="simple_agenda"]');
    await click(editor, '[data-quick-setup-next]');
    expect(kept()).toEqual([
      'Still on this card: Anya and Ben. This example only asks which calendars it shows.',
    ]);
    const told = [
      { id: 'anya', name: 'Anya', person: 'person.anna', calendars: ['calendar.anna'] },
      { person: 'person.ben', calendars: ['calendar.ben'], todo_lists: ['todo.ben'] },
    ];
    expect(profilesOf(editor)).toMatchObject(told);
    // One with a list stays without a calendar; one with nothing left goes, and the line says so.
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.anna']);
    expect(kept()[0]).toContain('Anya and Ben');
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.ben']);
    expect(kept()).toEqual([
      'Still on this card: Ben. This example only asks which calendars it shows.',
    ]);
    await changeField(editor, 'quick_setup:card_calendars', ['calendar.ben', 'calendar.anna']);
    expect(profilesOf(editor)).toMatchObject(told);
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(all(editor, '.quick-setup-review .quick-setup-swatches li')).toEqual([
      'Anya: Anna',
      'Ben: Ben and Ben',
    ]);
  });

  it('says that a card’s own profiles stay, where the example asks for calendars alone', async () => {
    const profiles = [
      { id: 'anna', name: 'Anna Berg', color: '#123456', calendars: ['calendar.anna'] },
      { id: 'ben', person: 'person.ben', color: '#654321', todo_lists: ['todo.ben'] },
    ];
    const editor = await start('simple_agenda', {
      config_version: CURRENT_CONFIG_VERSION,
      profiles,
    });
    expect(all(editor, '.quick-setup-kept')).toEqual([
      'Still on this card: Anna Berg and Ben. This example only asks which calendars it shows.',
    ]);
    expect(profilesOf(editor)).toEqual(profiles);
  });

  it('needs a name for everybody, and says whose lane is shared', async () => {
    const editor = await start('family_hub', undefined, { 'calendar.anna': named('Anna') });
    expect(offers(editor)).toEqual(['Add Someone', 'Add Household']);
    await click(editor, '[data-focus="quick-setup-other"]');
    await tell(editor, 'pick', 'calendar.anna');
    expect(rows(editor)).toEqual(['Anna Anna']);
    await click(editor, '[data-focus="quick-setup-other"]');
    expect(rows(editor)).toEqual(['Anna Anna', 'New No calendars or lists']);
    expect(canGoOn(editor)).toBe(false);
    expect(all(editor, '.quick-setup-note')).toEqual([
      'Give everyone a name to go on, or remove them.',
    ]);
    await tell(editor, 'name', 'Leo');
    expect(canGoOn(editor)).toBe(true);
    await tell(editor, 'lane_with', '0');
    expect(rows(editor)[1]).toBe('Leo No calendars or lists Lane with Anna');
    expect(profilesOf(editor)).toMatchObject([{ id: 'anna' }, { id: 'leo', lane: 'anna' }]);

    // Taking Anna off gives Leo a lane again, and leaves the card without a calendar.
    await click(editor, '[data-focus="quick-setup-member:0"]');
    await click(editor, '[data-focus="quick-setup-remove:0"]');
    expect(rows(editor)).toEqual(['Leo No calendars or lists']);
    expect(canGoOn(editor)).toBe(false);
  });

  it('says who shows the same letters, but for one with a picture or without a name yet', async () => {
    const states = {
      ...HOME,
      'person.ben': { attributes: { friendly_name: 'Ben', entity_picture: '/ben.png' } },
    };
    const editor = await start('family_hub', undefined, states);
    const hint = () => all(editor, '.quick-setup-note').filter((each) => /same letters/.test(each));
    const add = async (name: string) => {
      await click(editor, '[data-focus="quick-setup-other"]');
      if (name !== '') await tell(editor, 'name', name);
    };
    // Ben's picture tells him from Bea, and two new rows are nobody yet.
    await click(editor, '[data-focus="quick-setup-person:person.ben"]');
    for (const name of ['Bea', '', '']) await add(name);
    expect(hint()).toEqual([]);
    expect(all(editor, '.member-row .ccp-avatar').slice(2)).toEqual(['N', 'N']);
    await add('Bo');
    expect(hint()).toEqual([
      'Bea and Bo show the same letters. A picture or an icon tells them apart: after Apply, open each under Profiles.',
    ]);
  });

  it('says what a press brought along, and whom a second place of a calendar is like', async () => {
    const only = [{ condition: 'user', users: ['u1'] }];
    const profiles = [
      {
        id: 'anna_kept',
        name: 'Anna',
        person: 'person.anna',
        color: '#123456',
        visibility: only,
        calendars: [{ entity: 'calendar.shifts', private: true, allowlist: '^Opening' }],
      },
      { id: 'leo', name: 'Leo', color: '#654321', lane: 'anna_kept' },
    ];
    const editor = await start('team_and_todos', {
      config_version: CURRENT_CONFIG_VERSION,
      profiles,
    });
    await click(editor, '[data-focus="quick-setup-person:person.ben"]');
    expect(all(editor, '.member-brought')).toEqual(['Added Ben with the list Ben.']);
    await click(editor, '[data-focus="quick-setup-member:2"]');
    await tell(editor, 'pick', 'calendar.shifts');
    expect(all(editor, '.member-brought')).toEqual([]);
    const like = 'Shifts (private and filtered, as under Anna)';
    const wider = 'Not everyone sees Anna. Under Ben, Shifts shows to everyone who sees Ben.';
    expect(rows(editor)[2]).toContain(like);
    expect(all(editor, '.quick-setup-note')).toEqual([wider]);
    expect(root(editor).querySelector('[data-shared-calendar]')).toBeNull();
    expect((profilesOf(editor) as Raw[])[2].calendars).toEqual([
      { entity: 'calendar.shifts', private: true, allowlist: '^Opening' },
    ]);

    // Off and on again before Apply, Anna is who she was, and Leo shares her lane.
    await click(editor, '[data-focus="quick-setup-remove:2"]');
    await click(editor, '[data-focus="quick-setup-member:0"]');
    await click(editor, '[data-focus="quick-setup-remove:0"]');
    expect(rows(editor)).toEqual(['Leo No calendars or lists']);
    await click(editor, '[data-focus="quick-setup-person:person.anna"]');
    expect(profilesOf(editor)).toEqual(profiles);

    await click(editor, '[data-focus="quick-setup-other"]');
    await tell(editor, 'name', 'Mia');
    await tell(editor, 'pick', 'calendar.shifts');
    while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
      await click(editor, '[data-quick-setup-next]');
    }
    expect(all(editor, '.quick-setup-review .quick-setup-swatches li')[2]).toBe(`Mia: ${like}`);
    expect(all(editor, '.quick-setup-note')).toContain(
      'Not everyone sees Anna. Under Mia, Shifts shows to everyone who sees Mia.',
    );
  });

  it('brings somebody back as the step had them, but for a lane chosen since', async () => {
    const editor = await start('family_hub', {
      config_version: CURRENT_CONFIG_VERSION,
      profiles: [
        { id: 'anna', name: 'Anna', color: '#123456', calendars: ['calendar.anna'] },
        { id: 'leo', name: 'Leo', color: '#654321', lane: 'anna' },
        { id: 'mia', name: 'Mia', color: '#0000ff', lane: 'anna' },
      ],
    });
    await click(editor, '[data-focus="quick-setup-member:0"]');
    await tell(editor, 'name', 'Anya');
    await click(editor, '[data-focus="quick-setup-remove:0"]');
    await click(editor, '[data-focus="quick-setup-member:1"]');
    await tell(editor, 'lane_with', '2');
    await tell(editor, 'lane_with', 'own');
    expect(offers(editor)).toContain('Add Anya');
    await click(editor, '[data-focus="quick-setup-return:0"]');
    expect(rows(editor)).toEqual([
      'Anya Anna',
      'Leo No calendars or lists',
      'Mia No calendars or lists Lane with Anya',
    ]);
    expect(offers(editor)).not.toContain('Add Anya');
    expect(profilesOf(editor)).toMatchObject([
      { id: 'anna', name: 'Anya' },
      { id: 'leo' },
      { id: 'mia', lane: 'anna' },
    ]);
  });

  it('says where two go by the same name in a calendar they share', async () => {
    const editor = await start('team_and_todos');
    for (const name of ['Ann', 'Ann']) {
      await click(editor, '[data-focus="quick-setup-other"]');
      await tell(editor, 'name', name);
      await tell(editor, 'pick', 'calendar.shifts');
    }
    expect(all(editor, '[data-shared-calendar] .quick-setup-note')[0]).toContain(
      'Ann and Ann go by the same name here, “Ann”',
    );
    await changeField(editor, 'quick_setup:only_named', false);
    expect(all(editor, '[data-shared-calendar] .quick-setup-note')).toEqual([]);
  });

  it('asks once about a calendar two share, and the review says the answer', async () => {
    const editor = await start('team_and_todos');
    for (const name of ['Sami', 'Kofi']) {
      await click(editor, '[data-focus="quick-setup-other"]');
      await tell(editor, 'name', name);
      expect(root(editor).querySelector('[data-shared-calendar]')).toBeNull();
      await tell(editor, 'pick', 'calendar.shifts');
    }
    expect(all(editor, '[data-shared-calendar] .hint')).toEqual(['Shifts is under Sami and Kofi.']);
    const review = async () => {
      while (root(editor).querySelector('[data-quick-setup-next]') !== null) {
        await click(editor, '[data-quick-setup-next]');
      }
      return all(editor, '.quick-setup-review .quick-setup-swatches li');
    };
    expect(await review()).toEqual([
      'Sami: Shifts (only events with “Sami”)',
      'Kofi: Shifts (only events with “Kofi”)',
    ]);
    for (let i = 0; i < 5; i++) await click(editor, '[data-quick-setup-back]');
    await changeField(editor, 'quick_setup:only_named', false);
    expect(await review()).toEqual(['Sami: Shifts', 'Kofi: Shifts']);
  });

  it('shows a card’s own profiles as they are, and leaves them so', async () => {
    const profiles = [
      { id: 'anna', name: 'Anna Berg', color: '#123456', calendars: ['calendar.anna'] },
      { id: 'ben', person: 'person.ben', color: '#654321', lane: 'anna', todo_lists: ['todo.ben'] },
    ];
    const editor = await start('family_hub', { config_version: CURRENT_CONFIG_VERSION, profiles });
    expect(rows(editor)).toEqual(['Anna Berg Anna', 'Ben Ben Lane with Anna Berg']);
    // Anna is here by name, Ben by his link: neither is offered again.
    expect(offers(editor)).toEqual(['Add Someone', 'Add Household']);
    expect(profilesOf(editor)).toEqual(profiles);
  });
});
