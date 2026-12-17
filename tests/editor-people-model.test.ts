/**
 * People and shared spaces as the editor reads and writes them (backlog item 821,
 * `src/rendering/editor/people.ts`): what Add writes, putting a calendar or a list under someone
 * and taking it out, removing an identity, rule T's Unlink It, and what the overview and the pages
 * read. Every write is pure, so each is read off the YAML it returns.
 *
 * Every name is invented.
 */

import { describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { paletteColor } from '../src/rendering/editor/legacy-identities';
import * as People from '../src/rendering/editor/people';

const ANNA = 'calendar.anna';
const WORK = 'calendar.work';
const SCHOOL = 'calendar.school';

describe('the id Add writes', () => {
  it('is made from the name once, folded to letters, digits and underscores', () => {
    expect(People.mintId('Anna', 'person', [])).toBe('anna');
    expect(People.mintId('Anna · Work', 'person', [])).toBe('anna_work');
    expect(People.mintId('Café', 'shared', [])).toBe('cafe');
    expect(People.mintId('2nd Floor', 'shared', [])).toBe('nd_floor');
  });

  it('never repeats one taken, and falls back to the kind for a name with nothing to keep', () => {
    expect(People.mintId('Anna', 'person', ['anna'])).toBe('anna_2');
    expect(People.mintId('Anna', 'person', ['anna', 'anna_2'])).toBe('anna_3');
    expect(People.mintId('🎂', 'shared', [])).toBe('shared');
    expect(People.mintId('', 'person', ['person'])).toBe('person_2');
  });
});

describe('Add', () => {
  const draft = (patch: Partial<People.Draft>): People.Draft => ({
    kind: 'shared',
    name: '',
    sources: [],
    ...patch,
  });

  it('writes a shared space with one source and nothing of its own as that source alone', () => {
    expect(People.isPlain(draft({ sources: [ANNA] }))).toBe(true);
    expect(People.applyDraft({ entities: [WORK] }, draft({ sources: [ANNA] }))).toEqual({
      raw: { entities: [WORK, ANNA] },
    });
    // A list joins as the card's first list joins, To-dos added to a switcher the YAML writes.
    expect(
      People.applyDraft(
        { entities: [ANNA], toolbar: { view_switcher_layouts: ['list'] } },
        draft({ sources: ['todo.chores'] }),
      ).raw,
    ).toEqual({
      entities: [ANNA],
      todo_lists: ['todo.chores'],
      toolbar: { view_switcher_layouts: ['list', 'todos'] },
    });
    // A name, a color or an icon makes it a shared space.
    for (const patch of [{ name: 'Holidays' }, { color: 'red' }, { label: 'mdi:home' }]) {
      expect(People.isPlain(draft({ sources: [ANNA], ...patch }))).toBe(false);
    }
  });

  it('writes a person with a palette color their id fixes, and their sources under them', () => {
    const result = People.applyDraft(
      { entities: [WORK, { entity: SCHOOL, allowlist: 'Leo' }] },
      draft({ kind: 'person', name: 'Anna', person: 'person.anna', sources: [ANNA, WORK] }),
    );
    expect(result).toEqual({
      id: 'anna',
      raw: {
        identities: [
          {
            id: 'anna',
            kind: 'person',
            name: 'Anna',
            person: 'person.anna',
            color: paletteColor('anna'),
          },
        ],
        // Work moved where it was, Anna's calendar joined at the end, School untouched.
        entities: [
          { entity: WORK, belongs_to: 'anna' },
          { entity: SCHOOL, allowlist: 'Leo' },
          { entity: ANNA, belongs_to: 'anna' },
        ],
      },
    });
  });

  it('writes a person with no sources, and a shared space with a name and none', () => {
    expect(People.applyDraft({}, draft({ kind: 'person', name: 'Maya' })).raw).toEqual({
      identities: [{ id: 'maya', kind: 'person', name: 'Maya', color: paletteColor('maya') }],
    });
    expect(People.applyDraft({}, draft({ name: 'Bins' })).raw).toEqual({
      identities: [{ id: 'bins', kind: 'shared', name: 'Bins' }],
    });
  });

  it('ignores a Home Assistant person chosen before switching to Shared', () => {
    const result = People.applyDraft(
      {},
      draft({ kind: 'shared', name: 'Home', person: 'person.anna', color: 'red' }),
    );
    expect(result.raw).toEqual({
      identities: [{ id: 'home', kind: 'shared', name: 'Home', color: 'red' }],
    });
  });

  it('never replaces an identities line that is not a list', () => {
    const raw = { identities: { anna: { kind: 'person' } }, entities: [ANNA] };
    expect(People.identitiesWritable(raw)).toBe(false);
    expect(People.applyDraft(raw, draft({ kind: 'person', name: 'Ben' }))).toEqual({ raw });
  });

  it('needs a name for a person and for a shared space without exactly one source', () => {
    expect(People.canAdd(draft({ kind: 'person' }))).toBe(false);
    expect(People.canAdd(draft({ kind: 'person', person: 'person.anna' }))).toBe(true);
    expect(People.canAdd(draft({}))).toBe(false);
    expect(People.canAdd(draft({ sources: [ANNA] }))).toBe(true);
    expect(People.canAdd(draft({ sources: [ANNA, WORK] }))).toBe(false);
    expect(People.canAdd(draft({ name: 'Bins', sources: [ANNA, WORK] }))).toBe(true);
  });

  it('moves a calendar on the card with one entry, and leaves one with several where it is', () => {
    const raw = { entities: [SCHOOL, { entity: SCHOOL, allowlist: 'Leo' }, ANNA] };
    expect(People.attachable(raw, ANNA)).toBe(true);
    expect(People.attachable(raw, SCHOOL)).toBe(false);
    expect(People.attachSource(raw, SCHOOL, 'leo')).toBe(raw);
    expect(People.attachSource(raw, ANNA, 'anna')).toEqual({
      entities: [
        SCHOOL,
        { entity: SCHOOL, allowlist: 'Leo' },
        { entity: ANNA, belongs_to: 'anna' },
      ],
    });
  });

  it('puts a list on the card under someone in every entry naming it, and adds one not on it', () => {
    const raw = { entities: [ANNA], todo_lists: ['todo.chores', { entity: 'todo.chores' }] };
    expect(People.attachSource(raw, 'todo.chores', 'home').todo_lists).toEqual([
      { entity: 'todo.chores', belongs_to: 'home' },
      { entity: 'todo.chores', belongs_to: 'home' },
    ]);
    expect(People.attachSource(raw, 'todo.shop', 'shop').todo_lists).toEqual([
      'todo.chores',
      { entity: 'todo.chores' },
      { entity: 'todo.shop', belongs_to: 'shop' },
    ]);
  });
});

describe('taking a source out, and removing someone', () => {
  it('takes belongs_to away and leaves every other key, its resting look among them', () => {
    const raw = {
      entities: [{ entity: ANNA, belongs_to: 'anna', accent_color: 'red' }, WORK],
    };
    expect(People.setEntryOwner(raw, 0, undefined)).toEqual({
      entities: [{ entity: ANNA, accent_color: 'red' }, WORK],
    });
    // A bare id becomes an object to hold the owner; taking it out leaves the object.
    expect(People.setEntryOwner(raw, 1, 'anna').entities).toEqual([
      raw.entities[0],
      { entity: WORK, belongs_to: 'anna' },
    ]);
  });

  it('removes an identity and every belongs_to naming it, its sources staying on the card', () => {
    const raw = {
      identities: [
        { id: 'anna', kind: 'person' },
        { id: 'home', kind: 'shared', name: 'Home' },
      ],
      entities: [
        { entity: ANNA, belongs_to: 'anna' },
        { entity: WORK, belongs_to: 'home' },
      ],
      todo_lists: [{ entity: 'todo.anna', belongs_to: 'anna' }],
    };
    expect(People.removeIdentity(raw, 'anna')).toEqual({
      identities: [{ id: 'home', kind: 'shared', name: 'Home' }],
      entities: [{ entity: ANNA }, { entity: WORK, belongs_to: 'home' }],
      todo_lists: [{ entity: 'todo.anna' }],
    });
    // The last one takes the identities line with it.
    expect(People.removeIdentity(People.removeIdentity(raw, 'anna'), 'home')).toEqual({
      entities: [{ entity: ANNA }, { entity: WORK }],
      todo_lists: [{ entity: 'todo.anna' }],
    });
  });

  it('changes an identity’s keys and never its id', () => {
    const raw = { identities: [{ id: 'anna', kind: 'person', name: 'Anna' }] };
    expect(
      People.setIdentity(raw, 'anna', {
        id: 'ben',
        name: 'Annie',
        color: undefined,
        kind: 'shared',
      }),
    ).toEqual({ identities: [{ id: 'anna', kind: 'shared', name: 'Annie' }] });
    expect(People.setIdentity(raw, 'ben', { name: 'Ben' })).toBe(raw);
  });
});

describe('rule T', () => {
  const raw = {
    identities: [
      { id: 'anna', kind: 'person', name: 'Anna' },
      { id: 'home', kind: 'shared', name: 'Home' },
    ],
    entities: [
      {
        entity: ANNA,
        belongs_to: 'anna',
        accent_color: 'red',
        label: 'mdi:star',
        text_scale: 1.2,
        visibility: [{ condition: 'user', users: ['x'] }],
      },
    ],
    todo_lists: [
      { entity: 'todo.anna', link_calendar: ANNA },
      { entity: 'todo.home', link_calendar: ANNA, belongs_to: 'home' },
      { entity: 'todo.own', link_calendar: ANNA, color: 'blue' },
    ],
  };

  it('reads a linked list without belongs_to of its own as its calendar’s owner’s', () => {
    expect(People.sourcesOf(raw, 'anna')).toEqual({
      entries: [0],
      lists: ['todo.anna', 'todo.own'],
      following: ['todo.anna', 'todo.own'],
    });
    expect(People.ownerOfList(raw, 'todo.home')).toMatchObject({
      identity: { id: 'home' },
      following: false,
    });
    expect(People.linkedLists(raw, ANNA)).toEqual(['todo.anna', 'todo.own']);
  });

  it('Unlink It writes the look the link gave, where the list has none, and says what goes', () => {
    expect(People.unlinkLoses(raw, 'todo.anna')).toEqual({ conditions: true, scale: true });
    const next = People.unlinkList(raw, 'todo.anna');
    expect(next.todo_lists).toEqual([
      { entity: 'todo.anna', color: 'red', label: 'mdi:star' },
      raw.todo_lists[1],
      raw.todo_lists[2],
    ]);
    expect(People.unlinkList(raw, 'todo.own').todo_lists).toContainEqual({
      entity: 'todo.own',
      color: 'blue',
      label: 'mdi:star',
    });
    expect(People.sourcesOf(next, 'anna').lists).toEqual(['todo.own']);
  });
});

describe('what the editor reads', () => {
  const hass = {
    states: {
      'person.anna': { attributes: { friendly_name: 'Anna B', entity_picture: '/anna.jpg' } },
    },
    entities: {
      'calendar.birthdays': { platform: 'google', translation_key: 'birthdays' },
      'calendar.other': { platform: 'google' },
      'calendar.local': { platform: 'local_calendar', translation_key: 'birthdays' },
    },
  } as unknown as Types.Hass;

  it('draws a person’s picture, else their initial, an icon where one is written', () => {
    expect(People.faceOf({ id: 'anna', kind: 'person', person: 'person.anna' }, hass)).toEqual({
      type: 'image',
      value: '/anna.jpg',
      color: paletteColor('anna'),
    });
    expect(People.faceOf({ id: 'leo', kind: 'person', name: 'Leo', color: 'green' }, hass)).toEqual(
      { type: 'initial', value: 'L', color: 'green' },
    );
    expect(People.faceOf({ id: 'home', kind: 'shared', label: 'mdi:home' }, hass)).toMatchObject({
      type: 'icon',
      value: 'mdi:home',
    });
    expect(People.faceOf({ id: 'bins', kind: 'shared' }, hass).type).toBe('none');
    expect(People.nameOf({ id: 'anna', kind: 'person', person: 'person.anna' }, hass)).toBe(
      'Anna B',
    );
  });

  it('names the first identity linking the same person on the second’s page alone', () => {
    const identities: Types.Identity[] = [
      { id: 'anna', kind: 'person', person: 'person.anna' },
      { id: 'anna_work', kind: 'person', person: 'person.anna' },
      { id: 'ben', kind: 'person' },
    ];
    expect(People.firstLinking(identities, 'anna_work')?.id).toBe('anna');
    expect(People.firstLinking(identities, 'anna')).toBeUndefined();
    expect(People.firstLinking(identities, 'ben')).toBeUndefined();
  });

  it('suggests Google’s Birthdays calendars, by platform and translation key together', () => {
    expect(People.birthdayCalendars(hass)).toEqual(['calendar.birthdays']);
    expect(People.birthdayCalendars(undefined)).toEqual([]);
  });

  it('says where a source is on the card, and whose', () => {
    const raw = {
      identities: [{ id: 'anna', kind: 'person' }],
      entities: [{ entity: ANNA, belongs_to: 'anna' }, WORK, WORK],
      todo_lists: ['todo.chores'],
    };
    expect(People.placeOf(raw, ANNA)).toMatchObject({ entries: [0], owner: { id: 'anna' } });
    expect(People.placeOf(raw, WORK)).toEqual({
      kind: 'calendar',
      entries: [1, 2],
      owner: undefined,
    });
    expect(People.placeOf(raw, 'todo.chores')).toEqual({
      kind: 'todo_list',
      entries: [],
      owner: undefined,
    });
    expect(People.placeOf(raw, SCHOOL)).toBeUndefined();
  });
});
