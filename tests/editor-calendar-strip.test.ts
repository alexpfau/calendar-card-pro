/**
 * The rows that lead to a calendar and its entries, and their action strips: what each row is
 * called, and what each action in a strip writes. Moved here from the per-calendar panels' tests
 * when the panels and the calendar picker retired, each case re-asked of the list that took over
 * their jobs, and again when the card came to hold its calendars under profiles (backlog item
 * 821): the landing's row is a profile's, named after its first calendar where it has no name of
 * its own, a calendar's entries are listed on its profile's page, an entry's actions are on its
 * page's ⋮, and moving or removing a whole unit is its profile row's.
 *
 * Three separate things are pinned here, and each fails in a way the others cannot see.
 *
 * The **title** is a name resolved out of the configuration and `hass`, so it has several
 * outcomes for one input: the card's own name, Home Assistant's, and the entity id where neither
 * is usable. A test that only ever supplies a populated `hass` proves nothing about a calendar the
 * user has since deleted from Home Assistant, which is the case where a blank title would be
 * worst — the row would name nothing at all, right where the user needs to know which to remove.
 *
 * **Grouping** only shows when a calendar is listed twice, and duplicates are exactly what the
 * default config does not have. Both directions are here: a single listing must not gain a
 * calendar row, and entries of one calendar sit under it even where the stored list has another
 * calendar between them, in first-occurrence order — the only order anything downstream reads.
 *
 * The **actions** write the list directly. Each is checked against what it reports to Home
 * Assistant, and the moves against a calendar listed twice, whose entries must travel together
 * and keep their relative order, which decides whose copy wins under Filter Duplicates.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  entryAction,
  fakeHass,
  goEntry,
  keysOf,
  lastConfig,
  mountEditor,
  openEntryMenu,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import * as Entities from '../src/rendering/editor/entities';
import editorStyles from '../src/rendering/editor/styles';

type Editor = Awaited<ReturnType<typeof mountEditor>>;

/** A calendar Home Assistant knows about, under a name that is not its id. */
const FAMILY_STATE = {
  entity_id: 'calendar.calendar_card_pro_family',
  state: 'on',
  attributes: { friendly_name: 'Calendar card pro - family' },
};

/** A calendar's profile id: its object id, as the upgrade gives each calendar a profile. */
const idOf = (calendar: string) => calendar.slice('calendar.'.length);

/** An entry's calendar. */
const entityOf = (entry: unknown) =>
  typeof entry === 'string' ? entry : (entry as { entity: string }).entity;

/**
 * Entries as profiles: one per calendar, in first-occurrence order, each holding every entry of
 * its calendar in order, its id the calendar's object id.
 *
 * @param entries - Calendar entries
 * @returns The profiles
 */
function byCalendar(entries: ReadonlyArray<unknown>): Array<{ id: string; calendars: unknown[] }> {
  const profiles: Array<{ id: string; calendars: unknown[] }> = [];
  for (const each of entries) {
    const id = idOf(entityOf(each));
    const found = profiles.find((profile) => profile.id === id);
    if (found) found.calendars.push(each);
    else profiles.push({ id, calendars: [each] });
  }
  return profiles;
}

/**
 * Mounts the editor over calendars, each under a profile of its own.
 *
 * @param entities - Calendar entries as they would be stored under their profiles
 * @param states - The entities Home Assistant is holding, keyed by entity id
 * @returns The editor
 */
function mount(entities: ReadonlyArray<unknown>, states: Record<string, unknown> = {}) {
  return mountEditor(
    { config_version: Config.CURRENT_CONFIG_VERSION, profiles: byCalendar(entities) },
    { hass: fakeHass({ states }) },
  );
}

/**
 * What the landing names each profile: its row's title.
 *
 * @param editor - The editor
 * @returns One title per profile, in order
 */
function titles(editor: Editor): Array<string | undefined> {
  return [...editor.shadowRoot!.querySelectorAll('.cal-group')].map(
    (group) => group.querySelector('.cal-title')?.textContent ?? undefined,
  );
}

/**
 * Every calendar entry's row on a profile's page, opened from its row on the landing, as
 * "title / summary".
 *
 * @param editor - The editor
 * @param id - The profile's id
 * @returns One line per row, in order
 */
async function rows(editor: Editor, id: string): Promise<string[]> {
  while (editor.shadowRoot!.querySelector('[data-focus="back-top"]')) {
    await press(editor, 'back-top');
  }
  await press(editor, `profile-row:${id}`);
  return [...editor.shadowRoot!.querySelectorAll('[data-child^="entry:"]')].map(
    (row) =>
      `${row.querySelector('.cal-title')?.textContent?.trim()} / ${
        row.querySelector('.cal-summary')?.textContent?.trim() ?? ''
      }`,
  );
}

/** The profiles the editor last reported. */
const stored = (editor: Editor) => lastConfig(editor)?.profiles;

/**
 * Presses one of the editor's own controls by its `data-focus` key.
 *
 * @param editor - The editor
 * @param focus - The key
 */
async function press(editor: Editor, focus: string): Promise<void> {
  const control = editor.shadowRoot!.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]`);
  if (!control) throw new Error(`no control ${focus}`);
  control.click();
  await editor.updateComplete;
}

/**
 * Opens a strip and presses one of its actions: `profile:<id>` a profile row's on the landing,
 * `entry:<key>` the ⋮ of that entry's row on its profile's page.
 *
 * @param editor - The editor
 * @param row - The strip's row
 * @param action - The action's id
 */
async function act(editor: Editor, row: string, action: string): Promise<void> {
  if (row.startsWith('entry:')) {
    await entryAction(editor, Number(row.slice('entry:'.length)), action);
    return;
  }
  await press(editor, `more:${row}`);
  await press(editor, `strip:${row}:${action}`);
}

/**
 * The labels of the strip open.
 *
 * @param editor - The editor
 * @returns Its actions' labels
 */
function stripLabels(editor: Editor): Array<string | null> {
  return [...editor.shadowRoot!.querySelectorAll('.strip .strip-label')].map(
    (label) => label.textContent,
  );
}

/**
 * States for calendars Home Assistant has, each named by its id, so no row warns it is missing.
 *
 * @param ids - The calendars
 * @returns The states, by entity id
 */
function known(...ids: string[]): Record<string, unknown> {
  return Object.fromEntries(ids.map((id) => [id, { entity_id: id, state: 'off', attributes: {} }]));
}

beforeEach(() => Entities.clearCopiedSettings());
afterEach(() => document.body.replaceChildren());

describe('row titles', () => {
  it('names the calendar the way Home Assistant does, not by its entity id', async () => {
    const editor = await mount([FAMILY_STATE.entity_id], {
      [FAMILY_STATE.entity_id]: FAMILY_STATE,
    });

    expect(titles(editor)).toEqual(['Calendar card pro - family']);
  });

  it('keeps showing the entity id for a calendar Home Assistant no longer has', async () => {
    // The row a user most needs to identify is the one for a calendar they deleted, and
    // it is the one with no name to resolve. Anything but the id here is a blank title.
    const editor = await mount(['calendar.deleted_last_week'], {
      [FAMILY_STATE.entity_id]: FAMILY_STATE,
    });

    expect(titles(editor)).toEqual(['calendar.deleted_last_week']);
    expect(await rows(editor, 'deleted_last_week')).toEqual([
      'calendar.deleted_last_week / calendar.deleted_last_week · Not found in Home Assistant · ' +
        'All events',
    ]);
  });

  it('falls back to the entity id when the state carries no usable name', async () => {
    const editor = await mount(['calendar.unnamed', 'calendar.blank'], {
      'calendar.unnamed': { entity_id: 'calendar.unnamed', state: 'on', attributes: {} },
      'calendar.blank': {
        entity_id: 'calendar.blank',
        state: 'on',
        attributes: { friendly_name: '   ' },
      },
    });

    expect(titles(editor)).toEqual(['calendar.unnamed', 'calendar.blank']);
  });
});

describe('rows of a calendar listed more than once', () => {
  it('lists one row per entry on its profile’s page, and no head row for a calendar', async () => {
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [
          { id: 'home', calendars: ['calendar.a', { entity: 'calendar.b', label: 'Work' }] },
        ],
      },
      { hass: fakeHass({ states: known('calendar.a', 'calendar.b') }) },
    );

    expect(await rows(editor, 'home')).toEqual([
      'calendar.a / calendar.a · All events',
      'calendar.b / calendar.b · All events',
    ]);
    expect(editor.shadowRoot!.querySelectorAll('.cal-row-head')).toHaveLength(0);
  });

  it('lists its entries in the order written, numbered among its calendar’s', async () => {
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [
          {
            id: 'home',
            calendars: [
              { entity: 'calendar.family', event_type: 'all_day' },
              'calendar.other',
              { entity: 'calendar.family', event_type: 'timed' },
            ],
          },
        ],
      },
      { hass: fakeHass({ states: known('calendar.family', 'calendar.other') }) },
    );

    // The two entries of one calendar need not be adjacent in the YAML; the page draws them
    // together, as its handle moves them and every write keeps them, each numbered among its
    // calendar's. Order across calendars is invisible to the card.
    expect(await rows(editor, 'home')).toEqual([
      'calendar.family, entry 1, All-day events / calendar.family · All-day events',
      'calendar.family, entry 2, Events with a time / calendar.family · Events with a time',
      'calendar.other / calendar.other · All events',
    ]);
  });
});

/**
 * The title is the calendar's name on this card, else Home Assistant's, else its id
 * (backlog item 148's decision table, re-asked of the rows that replaced the panels' heading and
 * secondary line). Each case reads "title" per calendar, from the row of the profile that holds
 * it alone and has no name of its own, which takes its first calendar's; a calendar listed twice
 * reads one title, which every entry of it shares.
 */
describe("the calendar's own name on its row", () => {
  const FAMILY = FAMILY_STATE.entity_id;
  const HA = 'Calendar card pro - family';

  it.each<[string, unknown[], string[]]>([
    ['1. no settings', [FAMILY], [HA]],
    ['2. only a color', [{ entity: FAMILY, accent_color: '#e67e22' }], [HA]],
    ['3. a label', [{ entity: FAMILY, label: 'School' }], [HA]],
    ['4. a name', [{ entity: FAMILY, name: 'Kids' }], ['Kids']],
    ['5. a name and a label', [{ entity: FAMILY, name: 'Kids', label: 'School' }], ['Kids']],
    [
      '6. listed twice, a name, different labels',
      [
        { entity: FAMILY, name: 'Kids', label: 'School', event_type: 'timed' },
        { entity: FAMILY, name: 'Kids', label: 'Holidays', event_type: 'all_day' },
      ],
      ['Kids'],
    ],
    [
      '6b. the same, the name on the first entry only',
      [
        { entity: FAMILY, name: 'Kids', label: 'School' },
        { entity: FAMILY, label: 'Holidays' },
      ],
      ['Kids'],
    ],
    ["7. a name equal to Home Assistant's", [{ entity: FAMILY, name: HA }], [HA]],
    [
      '8. a name, the calendar gone from Home Assistant',
      [{ entity: 'calendar.old_school', name: 'Old school' }],
      ['Old school'],
    ],
    [
      '9. a name and an icon label',
      [{ entity: FAMILY, name: 'Kids', label: 'mdi:school' }],
      ['Kids'],
    ],
  ])('%s', async (_case, entities, expected) => {
    const editor = await mount(entities, { [FAMILY]: FAMILY_STATE });

    expect(titles(editor)).toEqual(expected);
  });

  /** Names as written by hand, with spaces around them or none at all. */
  it.each<[string, string, unknown[], string[]]>([
    [
      'a name with spaces around it reads trimmed',
      HA,
      [{ entity: FAMILY, name: '  Kids  ' }],
      ['Kids'],
    ],
    ['a blank name is no name', HA, [{ entity: FAMILY, name: '' }], [HA]],
    ['a name of spaces only is no name', HA, [{ entity: FAMILY, name: '   ' }], [HA]],
    [
      'a name of spaces only on one entry, and a name on the other',
      HA,
      [
        { entity: FAMILY, name: '   ', label: 'School' },
        { entity: FAMILY, name: 'Kids', label: 'Holidays' },
      ],
      ['Kids'],
    ],
    ["Home Assistant's name blank, so the title is the entity id", '', [FAMILY], [FAMILY]],
    [
      "Home Assistant's name of spaces only, so the title is the entity id",
      '   ',
      [FAMILY],
      [FAMILY],
    ],
    ['both of spaces only', '   ', [{ entity: FAMILY, name: '   ' }], [FAMILY]],
  ])('%s', async (_case, friendlyName, entities, expected) => {
    const state = { ...FAMILY_STATE, attributes: { friendly_name: friendlyName } };
    const editor = await mount(entities, { [FAMILY]: state });

    expect(titles(editor)).toEqual(expected);
  });
});

describe('the strip', () => {
  it('offers a calendar’s row on its profile’s page its five actions, and no move or Remove', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'home', calendars: ['calendar.a', 'calendar.b'] }],
    });
    const [key] = keysOf(editor, 'entry');
    await openEntryMenu(editor, key);

    const strip = editor.shadowRoot!.querySelector('.strip')!;
    // Its handle reorders it, and Remove is at the foot of its page (A34).
    expect(stripLabels(editor)).toEqual([
      'Split This Calendar',
      'Show Twice Here',
      'Move To…',
      'Copy Settings',
      'Paste Settings',
    ]);
    // Each action carries an icon of its own beside its label, hidden from assistive technology.
    const icons = [...strip.querySelectorAll('.strip-button')].map((each) =>
      each.querySelector(':scope > svg[aria-hidden="true"] path')?.getAttribute('d'),
    );
    expect(icons.every((path) => path !== undefined && path !== null && path !== '')).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('offers a profile its moves, Duplicate and Remove, Remove last', async () => {
    const editor = await mount(['calendar.a', 'calendar.b']);
    await press(editor, 'more:profile:a');

    const strip = editor.shadowRoot!.querySelector('.strip')!;
    // No Move to Top, no clipboard of a profile's own, and no Move To…, which moves its calendars
    // and lists rather than the profile (A34).
    expect(stripLabels(editor)).toEqual(['Move Up', 'Move Down', 'Duplicate', 'Remove']);
    // Remove is the one that takes something away: last, and in Home Assistant's
    // destructive color. No confirmation; the line it leaves carries Undo.
    expect(strip.lastElementChild!.classList.contains('destructive')).toBe(true);
  });

  it('draws Remove in the destructive color, in the stylesheet', () => {
    const css = editorStyles.cssText;
    expect(css).toMatch(/\.strip-button\.destructive\s*\{[^}]*color:\s*var\(--error-color/);
  });

  it('lists the calendar again, next to the one it came from, with its settings', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [
        {
          id: 'home',
          calendars: [
            { entity: 'calendar.family', event_type: 'all_day', color: '#9e9e9e' },
            'calendar.other',
          ],
        },
      ],
    });

    await act(editor, `entry:${keysOf(editor, 'entry')[0]}`, 'twice');

    expect(stored(editor)).toEqual([
      {
        id: 'home',
        calendars: [
          { entity: 'calendar.family', event_type: 'all_day', color: '#9e9e9e' },
          { entity: 'calendar.family', event_type: 'all_day', color: '#9e9e9e' },
          'calendar.other',
        ],
      },
    ]);
  });

  it('gives the new entry a row of its own, beside its calendar’s, numbered', async () => {
    const editor = await mount([{ entity: 'calendar.family', event_type: 'all_day' }], {
      'calendar.family': {
        entity_id: 'calendar.family',
        state: 'on',
        attributes: { friendly_name: 'Family' },
      },
    });

    await act(editor, `entry:${keysOf(editor, 'entry')[0]}`, 'twice');

    expect(await rows(editor, 'family')).toEqual([
      'Family, entry 1, All-day events / calendar.family · All-day events',
      // The copy keeps the very events the original does, and its row says so.
      'Family, entry 2, All-day events / calendar.family · All-day events · Same events as entry 1',
    ]);
  });

  it('removes one entry without touching the other entry of the same calendar', async () => {
    const editor = await mount([
      { entity: 'calendar.family', event_type: 'all_day' },
      { entity: 'calendar.family', event_type: 'timed' },
    ]);

    await goEntry(editor, keysOf(editor, 'entry')[0]);
    await press(editor, 'entry-remove');

    // An entry of a calendar listed twice offers Remove This Entry, which takes it alone.
    expect(stored(editor)).toEqual([
      { id: 'family', calendars: [{ entity: 'calendar.family', event_type: 'timed' }] },
    ]);
  });

  it('removes a profile with every entry it holds from its row', async () => {
    const editor = await mount([
      { entity: 'calendar.family', event_type: 'all_day' },
      'calendar.other',
      { entity: 'calendar.family', event_type: 'timed' },
    ]);

    await act(editor, 'profile:family', 'remove');

    expect(stored(editor)).toEqual([{ id: 'other', calendars: ['calendar.other'] }]);
  });

  it('removes the last profile, leaving the empty list', async () => {
    const editor = await mount(['calendar.only']);

    await act(editor, 'profile:only', 'remove');

    expect(stored(editor)).toEqual([]);
    expect(editor.shadowRoot!.querySelector('[data-profile]')).toBeNull();
  });

  it('moves a profile with both its entries, in their order, from its row', async () => {
    const editor = await mount([
      { entity: 'calendar.family', event_type: 'all_day' },
      'calendar.other',
      { entity: 'calendar.family', event_type: 'timed' },
    ]);

    await act(editor, 'profile:family', 'down');

    // The first entry keeps its priority under Filter Duplicates: nothing reorders the entries
    // of one calendar.
    expect(stored(editor)).toEqual([
      { id: 'other', calendars: ['calendar.other'] },
      {
        id: 'family',
        calendars: [
          { entity: 'calendar.family', event_type: 'all_day' },
          { entity: 'calendar.family', event_type: 'timed' },
        ],
      },
    ]);
  });

  it('draws no ⋮ on a calendar’s page or a list’s: their actions are on the rows one level up', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'home', calendars: ['calendar.a'], todo_lists: ['todo.chores'] }],
    });
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    expect(editor.shadowRoot!.querySelector('.entry-page')).not.toBeNull();
    expect(editor.shadowRoot!.querySelector('.page .row-more, .page .strip')).toBeNull();

    await press(editor, 'back-top');
    await press(editor, 'child:list:todo.chores');
    expect(editor.shadowRoot!.querySelector('.todo-list-page')).not.toBeNull();
    expect(editor.shadowRoot!.querySelector('.page .row-more, .page .strip')).toBeNull();
  });
});

describe('duplicate list algebra', () => {
  it('copies the settings object rather than sharing it', () => {
    const source = { entity: 'calendar.family', event_type: 'all_day' as const };
    const next = Entities.duplicateEntity([source], 0);

    // Identity, not equality: sharing one object would pass every `toEqual` in this file
    // and then edit both blocks at once the first time either dropdown moved.
    expect(next[0]).not.toBe(next[1]);
    expect(next[0]).toEqual(next[1]);
  });

  it('leaves the list alone for an index that is not in it', () => {
    const entities = ['calendar.a', 'calendar.b'];

    expect(Entities.duplicateEntity(entities, 5)).toEqual(entities);
    expect(Entities.duplicateEntity(entities, -1)).toEqual(entities);
    expect(Entities.removeEntity(entities, 5)).toEqual(entities);
    expect(Entities.removeEntity(entities, -1)).toEqual(entities);
  });

  it('counts a calendar among its own duplicates only', () => {
    const entities = ['calendar.a', 'calendar.b', 'calendar.a', 'calendar.a'];

    expect(Entities.occurrenceOf(entities, 0)).toEqual({ position: 1, total: 3 });
    expect(Entities.occurrenceOf(entities, 1)).toEqual({ position: 1, total: 1 });
    expect(Entities.occurrenceOf(entities, 3)).toEqual({ position: 3, total: 3 });
    expect(Entities.occurrenceOf(entities, 9)).toEqual({ position: 0, total: 0 });
  });
});
