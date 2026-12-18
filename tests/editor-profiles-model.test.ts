/**
 * The editor's profile model (`rendering/editor/profiles.ts`): the working form it edits the tree
 * in, the round trip back to the YAML, and the operations every write goes through.
 */

import { describe, expect, it } from 'vitest';

import { migrate } from '../src/config/migrate';
import * as AddProfile from '../src/rendering/editor/add-profile';
import * as Colors from '../src/rendering/editor/colors';
import * as Entities from '../src/rendering/editor/entities';
import * as Profiles from '../src/rendering/editor/profiles';

const NESTED = {
  type: 'custom:calendar-card-pro',
  config_version: 7,
  title: 'Home',
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      color: '#e91e63',
      calendars: [
        'calendar.anna',
        { entity: 'calendar.work', color: '#607d8b', event_color: '#111111', private: true },
      ],
      todo_lists: [{ entity: 'todo.anna', text_scale: 1.2 }],
      unknown_key: 'kept',
    },
    { name: 'Anna Work', person: 'person.anna', calendars: ['calendar.anna'], lane: 'anna' },
    { name: 'Family', todo_lists: 'todo.family' },
  ],
};

describe('the working form', () => {
  it('lays the tree out flat, each child naming its profile, a calendar in entry spelling', () => {
    const working = Profiles.toWorking(NESTED);
    expect(working.profiles).toEqual([
      { id: 'anna', name: 'Anna', color: '#e91e63', unknown_key: 'kept' },
      { name: 'Anna Work', person: 'person.anna', lane: 'anna', id: 'anna_work' },
      { name: 'Family', id: 'family' },
    ]);
    expect(working.entities).toEqual([
      { entity: 'calendar.anna', _ownerId: 'anna' },
      {
        entity: 'calendar.work',
        accent_color: '#607d8b',
        color: '#111111',
        private: true,
        _ownerId: 'anna',
      },
      { entity: 'calendar.anna', _ownerId: 'anna_work' },
    ]);
    expect(working.todo_lists).toEqual([
      { entity: 'todo.anna', text_scale: 1.2, _ownerId: 'anna' },
      { entity: 'todo.family', _ownerId: 'family' },
    ]);
  });

  it('nests back every key it read, ids now written, and nothing more', () => {
    const back = Profiles.toNested(Profiles.toWorking(NESTED));
    expect(back).toEqual({
      ...NESTED,
      profiles: [
        NESTED.profiles[0],
        { ...NESTED.profiles[1], id: 'anna_work' },
        { name: 'Family', id: 'family', todo_lists: ['todo.family'] },
      ],
    });
    expect(Object.keys(back)).not.toContain('entities');
    expect(Object.keys(back)).not.toContain('todo_lists');
  });

  it('gives an entry or list naming no profile one of its own rather than dropping it', () => {
    const working = Profiles.toWorking(NESTED);
    const loose = {
      ...working,
      entities: [...(working.entities as unknown[]), { entity: 'calendar.trash', label: '🗑️' }],
    };
    const nested = Profiles.toNested(loose).profiles as Array<Record<string, unknown>>;
    expect(nested[nested.length - 1]).toEqual({
      id: 'trash',
      calendars: [{ entity: 'calendar.trash', label: '🗑️' }],
    });
  });

  it('opens an older card through the same upgrade the card runs, its version as written', () => {
    const v71 = { type: 'custom:calendar-card-pro', entities: ['calendar.anna'] };
    const opened = Profiles.open(v71);
    expect(opened.upgraded).toBe(true);
    expect(opened.working.config_version).toBeUndefined();
    expect(Profiles.toNested({ ...opened.working, config_version: 7 })).toEqual(
      migrate(v71).config,
    );
  });
});

describe('the operations', () => {
  const tree = (): Profiles.Tree => ({ config: Profiles.toWorking(NESTED), keys: [10, 11, 12] });

  it('moves a profile with its entries, the keys with them', () => {
    const moved = Profiles.moveProfile(tree(), 'anna_work', 0);
    expect((moved.config.profiles as Array<{ id: string }>).map((each) => each.id)).toEqual([
      'anna_work',
      'anna',
      'family',
    ]);
    expect(moved.keys).toEqual([12, 10, 11]);
    expect((moved.config.entities as Array<{ _ownerId: string }>)[0]._ownerId).toBe('anna_work');
  });

  it('removes a profile with every entry and list under it', () => {
    const removed = Profiles.removeProfile(tree(), 'anna');
    expect(removed.keys).toEqual([12]);
    expect(removed.config.todo_lists).toEqual([{ entity: 'todo.family', _ownerId: 'family' }]);
  });

  it('adds a calendar after the profile’s own, and moves a list here keeping its settings', () => {
    const added = Profiles.addCalendar(tree(), 'anna', 'calendar.school', 13);
    expect(added.keys).toEqual([10, 11, 13, 12]);
    const moved = Profiles.putList(tree().config, 'family', 'todo.anna');
    expect(moved.todo_lists).toEqual([
      { entity: 'todo.family', _ownerId: 'family' },
      { entity: 'todo.anna', text_scale: 1.2, _ownerId: 'family' },
    ]);
  });

  it('duplicates a profile’s calendars but never its lists', () => {
    let next = 20;
    const { tree: copied, id } = Profiles.duplicateProfile(tree(), 'anna', 'Anna 2', () => next++);
    expect(id).toBe('anna_2');
    expect(Profiles.childrenOf(copied.config, 'anna_2')).toEqual({ entries: [2, 3], lists: [] });
    expect(copied.keys).toEqual([10, 11, 20, 21, 12]);
  });

  it('writes a profile’s own keys and never its id', () => {
    const next = Profiles.setHead(tree().config, 'anna', {
      id: 'other',
      color: undefined,
      avatar: '🦊',
    });
    expect(Profiles.headOf(next, 'anna')).toEqual({
      id: 'anna',
      name: 'Anna',
      unknown_key: 'kept',
      avatar: '🦊',
    });
  });

  it('reads names, unique by case, and a list sits once on a card', () => {
    const config = tree().config;
    expect(Profiles.holderOfName(config, 'anna work')?.id).toBe('anna_work');
    expect(Profiles.holderOfName(config, 'Anna', undefined, 'anna')).toBeUndefined();
    expect(Profiles.holderOfList(config, 'todo.anna')?.id).toBe('anna');
    expect(Profiles.holdersOfCalendar(config, 'calendar.anna').map((each) => each.id)).toEqual([
      'anna',
      'anna_work',
    ]);
    expect(Profiles.privateCalendars(config, 'anna')).toEqual(['calendar.work']);
  });

  it('reads an avatar by its shape, and writes what its choice holds', () => {
    expect(
      ['', 'none', 'person.anna', '/local/a.png', 'mdi:home', '🦊', 'AB'].map(
        Profiles.avatarKindOf,
      ),
    ).toEqual(['automatic', 'none', 'person', 'picture', 'icon', 'emoji', 'letters']);
    expect(Profiles.avatarFor('letters', 'Anna')).toBe('An');
    expect(Profiles.avatarFor('automatic', 'x')).toBeUndefined();
    expect(Profiles.avatarFor('icon', '')).toBeUndefined();
  });

  it('reads and writes a lane choice, keeping a lane named in YAML', () => {
    expect(Profiles.laneChoiceOf(undefined, ['ben'])).toEqual({ mode: 'own' });
    expect(Profiles.laneChoiceOf(false, ['ben'])).toEqual({ mode: 'none' });
    expect(Profiles.laneChoiceOf('ben', ['ben'])).toEqual({ mode: 'share', with: 'ben' });
    expect(Profiles.laneChoiceOf('Kids', ['ben'])).toEqual({ mode: 'named' });
    expect(Profiles.laneFor('named', 'ben', 'Kids')).toBe('Kids');
    expect(Profiles.laneFor('none', 'ben', 'Kids')).toBe(false);
    expect(Profiles.laneFor('own', 'ben', 'Kids')).toBeUndefined();
  });
});

describe('Add', () => {
  const hass = {
    states: {
      'person.anna': { attributes: { friendly_name: 'Anna' } },
      'calendar.anna': { attributes: { friendly_name: 'Anna' } },
      'todo.anna_errands': { attributes: { friendly_name: 'Anna Errands' } },
      'calendar.fabian': { attributes: { friendly_name: 'Fabian' } },
    },
  } as never;
  const empty = Profiles.toWorking({ profiles: [] });

  it('offers what starts a word of the name, never what only contains it', () => {
    const draft = { ...AddProfile.fresh('add'), name: 'An' };
    expect(AddProfile.offersFor(draft, empty, hass).map((offer) => offer.entity)).toEqual([
      'person.anna',
      'calendar.anna',
      'todo.anna_errands',
    ]);
    expect(AddProfile.offersFor({ ...draft, name: 'ab' }, empty, hass)).toEqual([]);
  });

  it('fills a blank name from the first pick, and writes the name only where typed', () => {
    const draft = { ...AddProfile.fresh('add'), sources: ['calendar.anna'] };
    expect(AddProfile.nameOf(draft, hass)).toBe('Anna');
    expect(AddProfile.toNewProfile(draft, () => 1, hass)).toEqual({
      head: { id: 'anna' },
      calendars: [{ entity: 'calendar.anna', key: 1 }],
      lists: [],
    });
  });

  it('writes the color Automatic picks where none was chosen, and a chosen one over it', () => {
    const draft = { ...AddProfile.fresh('add'), name: 'Mia', sources: ['todo.mia'] };
    expect(AddProfile.toNewProfile(draft, () => 1, hass, 'var(--teal-color)').head).toEqual({
      id: 'mia',
      name: 'Mia',
      color: 'var(--teal-color)',
    });
    expect(
      AddProfile.toNewProfile({ ...draft, color: '#123456' }, () => 1, hass, 'var(--teal-color)')
        .head.color,
    ).toBe('#123456');
  });

  it('offers Open Anna for a name the card shows already', () => {
    const config = Profiles.toWorking(NESTED);
    const draft = { ...AddProfile.fresh('add'), name: 'ANNA' };
    expect(AddProfile.nameHolder(draft, config, hass)?.id).toBe('anna');
  });
});

describe('the label and paste of a calendar', () => {
  it('keeps a text part that reads [Work] as text through an unrelated edit, and makes a new one a tag', () => {
    const previous = { entity: 'calendar.work', label: ['💼', '[Work]'] } as never;
    const data = Entities.toEntityFormData(previous);
    expect(
      Entities.fromEntityFormData('calendar.work', { ...data, private: true }, previous),
    ).toMatchObject({
      label: ['💼', '[Work]'],
    });
    // Deleting a line before it leaves it text: a part is matched by what it reads, not by place.
    expect(
      Entities.fromEntityFormData('calendar.work', { ...data, label: ['[Work]'] }, previous),
    ).toMatchObject({ label: ['[Work]'] });
    const tagged = { entity: 'calendar.work', label: ['💼', { tag: 'Work' }] } as never;
    const shown = Entities.toEntityFormData(tagged);
    expect(shown.label).toEqual(['💼', '[Work]']);
    expect(
      Entities.fromEntityFormData(
        'calendar.work',
        { ...shown, label: ['💼', '[Work]', '[Home]'] },
        tagged,
      ),
    ).toMatchObject({ label: ['💼', { tag: 'Work' }, { tag: 'Home' }] });
  });

  it('never moves a calendar to another profile through Paste', () => {
    Entities.clearCopiedSettings();
    const entities = [
      { entity: 'calendar.anna', show_time: false, _ownerId: 'anna' },
      { entity: 'calendar.work', _ownerId: 'work' },
    ] as never[];
    Entities.copySettings(entities[0], 'Anna');
    expect(Entities.pasteSettings(entities, 1)[1]).toEqual({
      entity: 'calendar.work',
      show_time: false,
      _ownerId: 'work',
    });
    Entities.clearCopiedSettings();
  });
});

describe('an operation within one profile', () => {
  it('runs on the entries of the profile alone and puts them back where they stood', () => {
    const state: Profiles.KeyedEntries<Record<string, unknown>> = {
      entities: [
        { entity: 'calendar.a', _ownerId: 'anna' },
        { entity: 'calendar.b', _ownerId: 'anna' },
        { entity: 'calendar.c', _ownerId: 'work' },
        { entity: 'calendar.a', _ownerId: 'work' },
      ],
      keys: [1, 2, 3, 4],
    };
    const next = Profiles.withinProfile(state, 'work', (mine) => ({
      entities: [...mine.entities].reverse(),
      keys: [...mine.keys].reverse(),
    }))!;
    expect(next.keys).toEqual([1, 2, 4, 3]);
    // An entry the operation adds joins the profile.
    const added = Profiles.withinProfile(state, 'anna', (mine) => ({
      entities: [...mine.entities, { entity: 'calendar.d' }],
      keys: [...mine.keys, 9],
    }))!;
    expect(added.keys).toEqual([1, 2, 9, 3, 4]);
    expect(added.entities[2]).toEqual({ entity: 'calendar.d', _ownerId: 'anna' });
    expect(Profiles.withinProfile(state, 'anna', () => undefined)).toBeUndefined();
  });
});

describe('the swatch a new profile’s Automatic picks', () => {
  const ACCENT = 'var(--primary-color, #03a9f4)';

  it('never picks a gray or one of the palest, even where it would be farthest', () => {
    // Over the whole palette, yellow is farthest from light blue and pink; the next is light green.
    expect(Colors.mostDistinctSwatch([ACCENT, 'var(--pink-color)'])).toBe(
      'var(--light-green-color)',
    );
  });

  it('leaves out colors it cannot read', () => {
    expect(Colors.mostDistinctSwatch([ACCENT, 'home-assistant', '{{ states("x") }}'])).toBe(
      'var(--pink-color)',
    );
  });

  // Each color as written, as the card draws it where it is a plain color.
  const plain = (value: unknown) => (typeof value === 'string' ? value : undefined);

  it('counts what each list draws as the card does: its profile’s color, Automatic included', () => {
    // Anna's list draws teal, her profile's; Ben writes no color, so he and his list draw his
    // Automatic one (DESIGN A22), pink, the farthest from the card's accent and teal.
    const drawn = Colors.colorsDrawn(
      {
        profiles: [
          {
            id: 'anna',
            color: 'var(--teal-color)',
            calendars: ['calendar.anna'],
            todo_lists: ['todo.anna'],
          },
          { id: 'ben', todo_lists: ['todo.ben'] },
        ],
      },
      plain,
    );
    expect(new Set(drawn)).toEqual(new Set([ACCENT, 'var(--teal-color)', 'var(--pink-color)']));
    // Worked out by hand in Oklab: farthest from light blue, teal and pink.
    expect(Colors.mostDistinctSwatch(drawn)).toBe('var(--deep-purple-color)');
  });

  it('reads a color that follows Home Assistant through its registry', () => {
    const registry = new Map([['calendar.anna', '#f44336']]);
    const resolve = (value: unknown, entity?: string) =>
      value === 'home-assistant'
        ? entity === undefined
          ? undefined
          : registry.get(entity)
        : plain(value);
    const drawn = Colors.colorsDrawn(
      { accent_color: 'home-assistant', profiles: [{ id: 'anna', calendars: ['calendar.anna'] }] },
      resolve,
    );
    // The calendar's, and its profile's, which follows Home Assistant as the card's accent does.
    expect(drawn).toEqual(['#f44336', '#f44336']);
    expect(Colors.mostDistinctSwatch(drawn)).not.toBe('var(--red-color)');
    // Without a registry color, the calendar draws the card's default accent, as the card does.
    expect(
      Colors.colorsDrawn(
        { accent_color: 'home-assistant', profiles: [{ id: 'ben', calendars: ['calendar.ben'] }] },
        resolve,
      ),
    ).toEqual([ACCENT]);
  });

  it('falls back to the card’s accent, and counts the card’s title color', () => {
    const resolve = (value: unknown) => (value === 'home-assistant' ? undefined : plain(value));
    expect(
      Colors.colorsDrawn(
        {
          accent_color: '#ff0000',
          event_color: 'var(--pink-color)',
          profiles: [
            { id: 'ben', calendars: [{ entity: 'calendar.ben', color: 'home-assistant' }] },
          ],
        },
        resolve,
      ),
    ).toEqual(['#ff0000', '#ff0000', 'var(--pink-color)']);
  });

  it('adds no color for a title in its calendar’s accent', () => {
    expect(
      Colors.colorsDrawn(
        {
          profiles: [
            { id: 'anna', calendars: [{ entity: 'calendar.anna', event_color: 'accent' }] },
          ],
        },
        plain,
      ),
    ).toEqual([ACCENT, ACCENT, ACCENT]);
  });
});
