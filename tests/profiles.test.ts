/**
 * The profiles the card reads (backlog item 821, `config/profiles.ts`): one id allocator, the
 * projection that flattens the tree into the entries and lists the card's runtime reads, the
 * filter units and lanes it keys by profile, the roster, and the card's device memory carried
 * across the upgrade. The upgrade itself is `profiles-migration.test.ts`'s.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { choiceKey, storeBeforeV8 } from './helpers/device-choice';
import { FIXTURES, mount, visible } from './helpers/identity-cards';
import * as Config from '../src/config/config';
import { migrate, overlayProfiles } from '../src/config/migrate';
import { overlayConfig } from '../src/config/overlay';
import { DEFAULT_ACCENT_COLOR, mostDistinctSwatch } from '../src/config/profile-colors';
import * as Profiles from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { canonicalToken, knownToken } from '../src/todos/assignees';
import { PALETTE } from '../src/todos/colors';
import type { TodoRoster } from '../src/todos/kit';
import { carryChoices } from '../src/utils/choice-carry';
import { buildLanes } from '../src/utils/lanes';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';
import {
  VIEW_CHOICE_STORAGE_KEY,
  configFingerprint,
  readOnlyChoice,
  readStoredHiddenCalendars,
} from '../src/utils/view-choice';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Raw = Record<string, unknown>;

/**
 * A configuration as the card reads it.
 *
 * @param raw - As written
 * @returns As read
 */
function read(raw: Raw): Types.Config {
  const reading = Config.readProfileConfig(raw);
  const config = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Raw,
    reading.config,
  ) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  Config.applyProfiles(config, reading.profiles);
  return config;
}

describe('profileIds', () => {
  it('uses the same list id for the single-list shorthand and the expanded form', () => {
    const profiles = Profiles.readProfiles([
      { todo_lists: ' todo.shopping ' },
      { todo_lists: ['todo.chores'] },
      { id: 'shopping' },
    ]);
    expect(profiles.map(({ profile }) => profile.id)).toEqual(['shopping_2', 'chores', 'shopping']);
  });

  it('reserves written ids first, then slugs names, then object ids, numbering clashes', () => {
    expect(
      Profiles.profileIds([
        { name: 'Anna' },
        { id: 'anna' },
        { name: 'Zoë Ånström' },
        { calendars: ['calendar.demo_ben'] },
        { todo_lists: [{ entity: 'todo.ben' }] },
        { id: 'anna' },
        {},
        { name: '王芳' },
        { name: '2nd floor' },
        'not a profile',
      ]),
    ).toEqual([
      'anna_2',
      'anna',
      'zoe_anstrom',
      'demo_ben',
      'ben',
      // A repeated written id is derived again, as one never written (A7): nothing else here.
      'profile',
      'profile_2',
      'profile_3',
      'profile_2nd_floor',
      undefined,
    ]);
  });

  it('keeps clear of ids reserved elsewhere', () => {
    expect(Profiles.profileIds([{ name: 'Anna' }], ['anna'])).toEqual(['anna_2']);
  });

  it('marks which ids were written', () => {
    const [written, derived] = Profiles.readProfiles([{ id: 'anna' }, { name: 'Ben' }]);
    expect(written.profile).toMatchObject({ id: 'anna', idWritten: true });
    expect(derived.profile).toMatchObject({ id: 'ben', idWritten: false });
  });
});

describe('reading profiles', () => {
  it('reads each member defensively and keeps a list under the first profile naming it', () => {
    const [anna, ben] = Profiles.readProfiles([
      {
        id: 'anna',
        name: '  Anna ',
        person: 'person.anna',
        color: 42,
        lane: false,
        visibility: { condition: 'user', users: ['a'] },
        show_in_legend: 'no',
        calendars: ['calendar.anna', { entity: 'calendar.anna', allowlist: 'x' }, { name: 'x' }],
        todo_lists: 'todo.anna',
      },
      { id: 'ben', person: 'not.a.person', todo_lists: ['todo.anna', 'todo.ben'] },
    ]);
    expect(anna.profile).toEqual({
      id: 'anna',
      idWritten: true,
      name: 'Anna',
      person: 'person.anna',
      lane: false,
      visibility: [{ condition: 'user', users: ['a'] }],
      calendars: ['calendar.anna'],
      lists: ['todo.anna'],
    });
    expect(anna.calendars).toHaveLength(2);
    expect(ben.profile.person).toBeUndefined();
    expect(ben.profile.lists).toEqual(['todo.ben']);
  });

  it('names a profile as written, else its person, else its first calendar, list or id', () => {
    const hass = {
      states: {
        'person.anna': { attributes: { friendly_name: 'Anna Person' } },
        'calendar.ben': { attributes: { friendly_name: 'Ben HA' } },
      },
    } as unknown as Types.Hass;
    const profiles = Profiles.readProfiles([
      { id: 'a', name: 'Written', person: 'person.anna' },
      { id: 'b', person: 'person.anna' },
      { id: 'c', calendars: ['calendar.ben'] },
      { id: 'd', calendars: ['calendar.nobody'] },
      { id: 'e' },
    ]).map(({ profile }) => Profiles.profileName(profile, hass));
    expect(profiles).toEqual(['Written', 'Anna Person', 'Ben HA', 'calendar.nobody', 'e']);
  });
});

describe('the projection', () => {
  const config = read({
    lanes: true,
    profiles: [
      {
        id: 'anna',
        color: '#e91e63',
        avatar: '/local/anna.png',
        avatar_size: '28px',
        visibility: [{ condition: 'user', users: ['anna-uid'] }],
        calendars: [
          'calendar.anna',
          { entity: 'calendar.work', color: '#607d8b', private: true, show_avatar: false },
        ],
        todo_lists: [{ entity: 'todo.anna', text_scale: 1.3, label: 'mdi:cart' }],
      },
      {
        id: 'anna_work',
        lane: 'anna',
        calendars: [{ entity: 'calendar.desk', event_color: 'red' }],
      },
      { id: 'cafe', lane: false, todo_lists: ['todo.cafe'] },
      { id: 'home', lane: 'Home', calendars: ['calendar.home'], todo_lists: ['todo.home'] },
    ],
  });
  const entry = (entity: string) =>
    (config.entities as Types.EntityConfig[]).find((each) => each.entity === entity)!;

  it('gives each calendar its profile’s color under its own, its lane, Who Sees It and stamp', () => {
    expect(entry('calendar.anna')).toMatchObject({
      accent_color: '#e91e63',
      lane: 'profile:anna',
      visibility: [{ condition: 'user', users: ['anna-uid'] }],
      _ownerId: 'anna',
    });
    // The avatar is drawn by the avatar renderer, not as a label part (rendering/avatar.ts).
    expect(entry('calendar.anna').label).toBeUndefined();
    expect(entry('calendar.work')).toMatchObject({
      accent_color: '#607d8b',
      private: true,
      show_avatar: false,
    });
  });

  it('reads `color` as a calendar’s accent and `event_color` as its title color', () => {
    // Its profile writes no color: the first such one draws the card's accent (DESIGN A22), which
    // a calendar writing none draws already, so none is written on it.
    expect(entry('calendar.desk')).toMatchObject({ color: 'red', accent_color: undefined });
    expect(config._profiles?.profiles[1].color).toBe('var(--primary-color, #03a9f4)');
  });

  it('gives every profile written without a color an Automatic one, in profile order (A22)', () => {
    const colors = Object.fromEntries(
      (config._profiles?.profiles ?? []).map((profile) => [profile.id, profile.color]),
    );
    // anna writes hers; anna_work is the first without, so it takes the card's accent; the rest
    // take the swatch most distinct from every color before them.
    expect(colors).toEqual({
      anna: '#e91e63',
      anna_work: 'var(--primary-color, #03a9f4)',
      cafe: expect.stringMatching(/^var\(--[a-z-]+-color\)$/),
      home: expect.stringMatching(/^var\(--[a-z-]+-color\)$/),
    });
    expect(new Set(Object.values(colors)).size).toBe(4);
    // Its calendars and lists draw in it unless they write their own.
    expect(entry('calendar.home').accent_color).toBe(colors.home);
    expect(config._profiles?.lists['todo.cafe'].look.accent_color).toBe(colors.cafe);
  });

  it('shares a lane by another profile’s id or by text, and keeps lists out of a `false` one', () => {
    expect(entry('calendar.desk').lane).toBe('profile:anna');
    expect(entry('calendar.home').lane).toBe('Home');
    const lists = config.todo_lists as Types.TodoListEntry[];
    expect(lists.find((list) => list.entity === 'todo.cafe')?.lane).toBeUndefined();
    expect(lists.find((list) => list.entity === 'todo.home')?.lane).toBe('Home');
  });

  it('gives each list its profile’s look: color, its own label, its own scale', () => {
    expect(config._profiles?.lists['todo.anna']).toEqual({
      owner: 'anna',
      look: {
        entity: 'calendar.anna',
        label: 'mdi:cart',
        accent_color: '#e91e63',
        text_scale: 1.3,
      },
    });
    expect(config._profiles?.firstSource).toEqual({
      anna: 'calendar.anna',
      anna_work: 'calendar.desk',
      cafe: 'todo.cafe',
      home: 'calendar.home',
    });
  });

  it('keys every unit by its profile, and lists the filter in profile order', () => {
    expect(Profiles.listedUnits(config.entities)).toEqual([
      'profile:anna',
      'profile:anna_work',
      'profile:home',
    ]);
    expect(Profiles.listOwner('todo.cafe', config)).toBe('cafe');
  });

  it('hides a calendar two profiles share only while both are hidden', () => {
    const shared = read({
      profiles: [
        { id: 'leo', calendars: [{ entity: 'calendar.school', allowlist: '^Leo' }] },
        { id: 'mia', calendars: [{ entity: 'calendar.school', allowlist: '^Mia' }] },
      ],
    });
    const hidden = (keys: string[]) => [
      ...Profiles.hiddenEntityIds(shared.entities, new Set(keys)),
    ];
    expect(hidden(['profile:leo'])).toEqual([]);
    expect(hidden(['profile:leo', 'profile:mia'])).toEqual(['calendar.school']);
  });
});

describe('the roster', () => {
  const roster: TodoRoster = {
    people: [
      { token: 'anna', profile: 'anna', person: 'person.anna', name: 'Anna' },
      { token: 'anna_work', profile: 'anna_work', person: 'person.anna', name: 'Anna · Work' },
      { token: 'ben', profile: 'ben', name: 'Ben' },
    ],
    takesAssignees: () => true,
  };

  it('reads a profile id as it is, and a legacy person.* as the first profile linking it (A1)', () => {
    expect(canonicalToken(roster, 'anna_work')).toBe('anna_work');
    expect(canonicalToken(roster, 'person.anna')).toBe('anna');
    expect(knownToken(roster, 'person.anna')).toBe(true);
  });

  it('knows no one else, so an unknown token is passed over', () => {
    expect(knownToken(roster, 'person.leo')).toBe(false);
    expect(knownToken(roster, 'maya')).toBe(false);
    expect(canonicalToken(roster, 'person.leo')).toBe('person.leo');
  });

  it('names every profile once, in order, by its id', () => {
    const profiles = Profiles.readProfiles([
      { id: 'anna', person: 'person.anna' },
      { id: 'anna_work', person: 'person.anna' },
    ]).map(({ profile }) => profile);
    expect(Profiles.rosterPeople(profiles).map((person) => person.token)).toEqual([
      'anna',
      'anna_work',
    ]);
    expect(Profiles.tokenProfile(profiles, 'person.anna')).toBe('anna');
    expect(Profiles.tokenProfile(profiles, 'person.ben')).toBeUndefined();
  });
});

describe('Full Size', () => {
  it('matches a trimmed calendar id to its first profile and keeps its conditions', () => {
    const visibility = [{ condition: 'user', users: ['anna-uid'] }];
    const full = overlayProfiles(
      [
        { name: 'Anna', calendars: [{ entity: ' calendar.family ' }], visibility },
        { name: 'Ben', calendars: ['calendar.family'] },
      ],
      ['calendar.family'],
    );
    expect(Profiles.flattenProfiles(full, undefined).entities).toMatchObject([
      { _ownerId: 'anna', visibility },
    ]);
  });

  it('places overlay.entities under the profile holding each calendar, else a new one (A5)', () => {
    const card = migrate({
      entities: [{ entity: 'calendar.anna', accent_color: '#e91e63' }, 'calendar.ben'],
      todo_lists: [{ entity: 'todo.anna', link_calendar: 'calendar.anna' }],
    }).config.profiles as Raw[];
    const full = overlayProfiles(card, [
      { entity: 'calendar.anna', show_location: true, accent_color: '#000000' },
      'calendar.zoe',
    ]);
    expect(full).toEqual([
      {
        id: 'anna',
        color: '#e91e63',
        calendars: [
          { entity: 'calendar.anna', show_avatar: false, show_location: true, color: '#000000' },
        ],
        todo_lists: [{ entity: 'todo.anna', show_avatar: false }],
        _source: 'calendar.anna',
      },
      // Named by no item, it draws no calendar here, and keeps the look its card's calendar gave.
      { id: 'ben', color: 'var(--primary-color, #03a9f4)', calendars: [], _source: 'calendar.ben' },
      { id: 'zoe', calendars: [{ entity: 'calendar.zoe', show_avatar: false }] },
    ]);
  });

  it('keeps who sees a Full Size calendar, beside its profile’s own', () => {
    const card = migrate({ entities: ['calendar.anna'] }).config.profiles as Raw[];
    const users = [{ condition: 'user', users: ['u1'] }];
    const full = overlayProfiles(card, [{ entity: 'calendar.anna', visibility: users }]);
    const config = Config.readProfileConfig({ config_version: 7, profiles: full }).config;
    const entry = (config.entities as Types.EntityConfig[])[0];
    expect(entry.visibility).toEqual(users);
  });

  it('keeps a show_avatar a card of profiles writes on a Full Size calendar', () => {
    const card = { config_version: 7, profiles: [{ id: 'anna', calendars: ['calendar.anna'] }] };
    const shown = (overlay: unknown[]) => {
      const full = overlayConfig(
        Config.readProfileConfig({ ...card, overlay: { entities: overlay } }).config,
      );
      const flat = Config.readProfileConfig(full).config.entities as Types.EntityConfig[];
      return Object.fromEntries(flat.map((entry) => [entry.entity, entry.show_avatar]));
    };
    // On a calendar the card holds, and on one Full Size adds as a profile of its own.
    expect(
      shown([
        { entity: 'calendar.anna', show_avatar: true },
        { entity: 'calendar.zoe', show_avatar: true },
        'calendar.yan',
      ]),
    ).toEqual({ 'calendar.anna': true, 'calendar.zoe': true, 'calendar.yan': false });
    // Unwritten, it replaces the entry whole as it always did, drawing none.
    expect(shown(['calendar.anna'])).toEqual({ 'calendar.anna': false });
  });

  it('keeps each entry’s own show_avatar where Full Size adds one calendar twice', () => {
    const card = { config_version: 7, profiles: [{ id: 'anna', calendars: ['calendar.anna'] }] };
    const overlay = [
      { entity: 'calendar.zoe', allowlist: 'Dentist', show_avatar: true },
      { entity: 'calendar.zoe', blocklist: 'Dentist' },
      { entity: 'calendar.zoe', allowlist: 'Gym', show_avatar: false },
    ];
    const full = overlayConfig(
      Config.readProfileConfig({ ...card, overlay: { entities: overlay } }).config,
    );
    const flat = Config.readProfileConfig(full).config.entities as Types.EntityConfig[];
    expect(
      flat
        .filter((entry) => entry.entity === 'calendar.zoe')
        .map((entry) => [entry.allowlist ?? entry.blocklist, entry.show_avatar]),
    ).toEqual([
      ['Dentist', true],
      ['Dentist', false],
      ['Gym', false],
    ]);
  });

  it('drops a show_avatar an older card wrote on a Full Size calendar, which it never read', () => {
    const read = Config.readProfileConfig({
      entities: ['calendar.anna'],
      overlay: { entities: [{ entity: 'calendar.anna', show_avatar: true }, 'calendar.zoe'] },
    });
    expect(read.migration.receipt.dropped).toContainEqual({
      source: 'calendar.anna',
      key: 'show_avatar',
      why: 'a key the profile shape would read',
    });
    const full = Config.readProfileConfig(overlayConfig(read.config)).config;
    expect(
      (full.entities as Types.EntityConfig[]).map((entry) => [entry.entity, entry.show_avatar]),
    ).toEqual([
      ['calendar.anna', false],
      ['calendar.zoe', false],
    ]);
  });

  it('keeps the ids it minted from one reading of a card to the next', () => {
    const card = migrate({ entities: ['calendar.anna'] }).config.profiles as Raw[];
    const once = overlayProfiles(card, ['calendar.zoe']);
    expect(overlayProfiles(card, ['calendar.zoe'])).toEqual(once);
    expect(once.every((profile) => typeof profile.id === 'string')).toBe(true);
  });
});

describe('a calendar two profiles share', () => {
  it('keeps the lanes in profile order when a later profile repeats the first calendar', () => {
    const config = read({
      profiles: [
        { name: 'Anna', calendars: ['calendar.family'] },
        { name: 'Ben', calendars: ['calendar.ben'] },
        { name: 'Mia', calendars: ['calendar.family'] },
      ],
    });
    expect(buildLanes(config.entities).map((lane) => lane.key)).toEqual([
      'profile:anna',
      'profile:ben',
      'profile:mia',
    ]);
  });

  it('names each profile from the name written on its own entry', () => {
    const config = read({
      config_version: 7,
      profiles: [
        { id: 'anna', calendars: [{ entity: 'calendar.family', name: 'Anna’s family' }] },
        { id: 'ben', calendars: [{ entity: 'calendar.family', name: 'Ben’s family' }] },
      ],
    });
    const names = config._profiles!.profiles.map((profile) =>
      Profiles.profileNameOn(profile, config),
    );
    expect(names).toEqual(['Anna’s family', 'Ben’s family']);
  });
});

describe('device memory across the upgrade', () => {
  let storage: Map<string, string>;
  const store = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  };

  /** v7's stores. */
  const VIEW_V7 = 'calendar_card_pro_view_choice';
  const TODO_V7 = 'calendar_card_pro_todo_choice';

  /** Carries what v7 kept under the YAML as written, `old`, to a card's place in v8. */
  const carry = (
    to: string,
    successors: Readonly<Record<string, ReadonlyArray<string>>>,
    now = 2,
  ) =>
    carryChoices(
      { key: to, profiles: 'profiles', written: 'old', successors },
      ['view', 'todos'],
      store,
      now,
    );

  beforeEach(() => {
    storage = new Map();
  });

  it('maps hidden chips to every successor, and Only to its one successor (A6)', () => {
    storage.set(
      VIEW_V7,
      JSON.stringify({
        version: 1,
        choices: { old: { hidden: ['calendar.family'], only: 'calendar.anna', at: 1 } },
      }),
    );
    expect(
      carry('new', {
        'calendar.family': ['profile:family', 'profile:family_2'],
        'calendar.anna': ['profile:anna'],
      }),
    ).toBe(true);
    expect(readStoredHiddenCalendars('new', store)).toEqual([
      'profile:family',
      'profile:family_2',
      'calendar.family',
    ]);
    expect(readOnlyChoice('new', store)).toBe('profile:anna');
  });

  it('clears Only on a chip that split, and never writes over a newer choice', () => {
    const choices = { old: { only: 'calendar.family', at: 1 } };
    const kept = { kept: { view: 'time_grid', at: 1 } };
    storage.set(VIEW_V7, JSON.stringify({ version: 1, choices }));
    const split = { 'calendar.family': ['profile:family', 'profile:family_2'] };
    expect(carry('new', split)).toBe(false);
    expect(readOnlyChoice('new', store)).toBeUndefined();
    storage.set(VIEW_V7, JSON.stringify({ version: 1, choices }));
    storage.set(VIEW_CHOICE_STORAGE_KEY, JSON.stringify({ version: 1, choices: kept }));
    expect(carry('kept', split)).toBe(false);
    expect(
      (JSON.parse(storage.get(VIEW_CHOICE_STORAGE_KEY)!) as { choices: Raw }).choices.kept,
    ).toEqual(kept.kept);
  });

  it('moves the old choice, so a Reset made after the upgrade is never undone', () => {
    storage.set(
      VIEW_V7,
      JSON.stringify({ version: 1, choices: { old: { hidden: ['calendar.anna'], at: 1 } } }),
    );
    const successors = { 'calendar.anna': ['profile:anna'] };
    expect(carry('new', successors)).toBe(true);
    const stored = JSON.parse(storage.get(VIEW_CHOICE_STORAGE_KEY)!) as {
      choices: Record<string, unknown>;
    };
    expect(Object.keys(stored.choices)).toEqual(['new']);
    // The Reset: this device forgets the card's choice.
    storage.set(VIEW_CHOICE_STORAGE_KEY, JSON.stringify({ version: 1, choices: {} }));
    expect(carry('new', successors, 3)).toBe(false);
    expect(readStoredHiddenCalendars('new', store)).toEqual([]);
  });

  it('maps Only on a list whose chip was its own to the profile it became (A6)', () => {
    const raw = {
      toolbar: { legend: 'chips' },
      entities: [{ entity: 'calendar.a', show_in_legend: false }],
      todo_lists: [{ entity: 'todo.a', link_calendar: 'calendar.a', name: 'Errands' }],
    };
    const { receipt, config } = migrate(raw);
    const list = (config.profiles as Raw[]).find((profile) => profile.name === 'Errands')!;
    expect(receipt.successors['todo.a']).toEqual([`profile:${list.id as string}`]);
    storage.set(
      VIEW_V7,
      JSON.stringify({ version: 1, choices: { old: { only: 'todo.a', at: 1 } } }),
    );
    expect(carry('new', receipt.successors)).toBe(true);
    expect(readOnlyChoice('new', store)).toBe(`profile:${list.id as string}`);
  });

  it('carries a list the filter hid to the profile it is under, its own id kept', () => {
    storage.set(
      TODO_V7,
      JSON.stringify({ version: 1, choices: { old: { hiddenLists: ['todo.shopping'], at: 1 } } }),
    );
    const { receipt } = migrate({ entities: ['calendar.ben'], todo_lists: 'todo.shopping' });
    expect(receipt.successors['todo.shopping']).toEqual(['profile:shopping']);
    carry('new', receipt.successors);
    const stored = JSON.parse(storage.get(TODO_CHOICE_STORAGE_KEY)!) as {
      choices: Record<string, { hiddenLists?: string[] }>;
    };
    expect(Object.keys(stored.choices)).toEqual(['new']);
    expect(stored.choices.new.hiddenLists).toEqual(['profile:shopping', 'todo.shopping']);
  });

  describe('on a card', () => {
    beforeEach(() => {
      localStorage.clear();
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    });
    afterEach(() => {
      document.body.replaceChildren();
      localStorage.clear();
      vi.useRealTimers();
    });

    it('judges the chip of a profile without children for each viewer', async () => {
      const card = await mount(
        {
          toolbar: { show: true, legend: 'chips' },
          profiles: [
            { name: 'Café', calendars: ['calendar.cafe_shifts'], todo_lists: ['todo.cafe'] },
            { name: 'Ben', visibility: [{ condition: 'user', users: ['ben-uid'] }] },
          ],
        },
        FIXTURES.cafe,
      );
      const chip = () =>
        card.shadowRoot!.querySelector('.legend-chip[data-calendar="profile:ben"]');
      expect(chip()).toBeNull();
      card.hass = { ...card.hass!, user: { ...card.hass!.user, id: 'ben-uid' } };
      await card.updateComplete;
      expect(chip()).not.toBeNull();
    });

    it('prefers only the entries shown in the pressed lane when adding an event', async () => {
      const card = await mount(
        {
          lanes: true,
          toolbar: { show: true, legend: 'chips' },
          profiles: [
            { name: 'Anna', calendars: ['calendar.anna'], lane: 'Family', hidden_by_default: true },
            { name: 'Ben', calendars: ['calendar.ben'], lane: 'Family' },
            { name: 'Mia', calendars: ['calendar.anna'] },
          ],
        },
        FIXTURES['family-anna'],
      );
      const internals = card as unknown as { _lanes: { laneCalendars(lane: string): string[] } };
      expect(internals._lanes.laneCalendars('Family')).toEqual(['calendar.ben']);
      expect(internals._lanes.laneCalendars('profile:mia')).toEqual(['calendar.anna']);
    });

    it('colors a list-only profile’s chip independently of its list’s own color', async () => {
      const card = await mount(
        {
          toolbar: { show: true, legend: 'chips' },
          profiles: [
            { name: 'Anna', calendars: ['calendar.cafe_shifts'] },
            {
              name: 'Ben',
              color: '#123456',
              todo_lists: [{ entity: 'todo.cafe', color: '#abcdef' }],
            },
          ],
        },
        FIXTURES.cafe,
      );
      expect(visible(card)).toMatchObject({
        chips: [{ id: 'profile:anna' }, { id: 'profile:ben', color: '#123456' }],
      });
    });

    it('starts with a list an older card hid on this device still hidden, its chip off', async () => {
      const fixture = FIXTURES['scalar-list'];
      const raw = { type: 'custom:calendar-card-pro', days_to_show: 3, ...fixture.config };
      localStorage.setItem(
        TODO_V7,
        JSON.stringify({
          version: 1,
          choices: { [configFingerprint(raw)]: { hiddenLists: ['todo.shopping'], at: 1 } },
        }),
      );
      const card = await mount(fixture.config, fixture);
      const chips = (visible(card) as { chips: Array<{ id: string; state: string }> }).chips;
      expect(chips.map((chip) => [chip.id, chip.state])).toEqual([
        ['profile:ben', 'true'],
        ['profile:shopping', 'false'],
      ]);
    });

    it('starts a profile that holds nothing as this device or its YAML left it, on a saved card', async () => {
      // Its chip is drawn only where a list takes assignees, which only `hass` can say.
      const fixture = FIXTURES.cafe;
      const config = {
        config_version: 7,
        toolbar: { show: true, legend: 'chips' },
        profiles: [
          { id: 'cafe', calendars: ['calendar.cafe_shifts'], todo_lists: ['todo.cafe'] },
          { id: 'maya', name: 'Maya' },
          { id: 'leo', name: 'Leo', hidden_by_default: true },
        ],
      };
      const raw = { type: 'custom:calendar-card-pro', days_to_show: 3, ...config };
      localStorage.setItem(
        VIEW_CHOICE_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          choices: { [choiceKey(raw)]: { hidden: ['profile:maya'], at: 1 } },
        }),
      );
      const states = (card: Awaited<ReturnType<typeof mount>>) =>
        (visible(card) as { chips: Array<{ id: string; state: string }> }).chips.map((chip) => [
          chip.id,
          chip.state,
        ]);
      // What this device chose, which replaces the start the YAML writes, as for every chip; every
      // chip in the order the profiles are written.
      expect(states(await mount(config, fixture))).toEqual([
        ['profile:cafe', 'true'],
        ['profile:maya', 'false'],
        ['profile:leo', 'true'],
      ]);
      document.body.replaceChildren();
      localStorage.clear();
      expect(states(await mount(config, fixture))).toEqual([
        ['profile:cafe', 'true'],
        ['profile:maya', 'true'],
        ['profile:leo', 'false'],
      ]);
    });

    it('starts with the chips an older card hid on this device, keyed by profile', async () => {
      const fixture = FIXTURES['family-anna'];
      const raw = { type: 'custom:calendar-card-pro', days_to_show: 3, ...fixture.config };
      storeBeforeV8(raw, { hidden: ['calendar.family'] });
      const card = await mount(fixture.config, fixture);
      const chips = (visible(card) as { chips: Array<{ id: string; state: string }> }).chips;
      expect(chips.filter((chip) => chip.state === 'false').map((chip) => chip.id)).toEqual([
        'profile:family',
        'profile:family_2',
      ]);
      expect(readStoredHiddenCalendars(choiceKey(raw))).toEqual([
        'profile:family',
        'profile:family_2',
        'calendar.family',
      ]);
    });
  });
});

describe('Automatic profile colors (DESIGN A22)', () => {
  it('reads the card’s default accent as the card does', () => {
    expect(DEFAULT_ACCENT_COLOR).toBe(Config.DEFAULT_CONFIG.accent_color);
  });

  const colorsOf = (raw: Raw) =>
    (read(raw)._profiles?.profiles ?? []).map((profile) => profile.color);

  it('gives the first profile without a color the card’s accent, and the rest distinct swatches', () => {
    const colors = colorsOf({
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'leo', todo_lists: ['todo.leo'] },
      ],
    });
    expect(colors[0]).toBe(DEFAULT_ACCENT_COLOR);
    // A calendar's leaves the lists' palette to the lists; a list's reads every color.
    expect(colors[1]).toBe(mostDistinctSwatch([DEFAULT_ACCENT_COLOR], new Set(PALETTE)));
    expect(colors[2]).toBe(mostDistinctSwatch([DEFAULT_ACCENT_COLOR, colors[1]!]));
    expect(PALETTE).not.toContain(colors[1]!.slice(6, -7));
  });

  it('keeps clear of every color the card writes, a calendar’s own included', () => {
    const pink = 'var(--pink-color)';
    const colors = colorsOf({
      accent_color: '#3f51b5',
      profiles: [
        { id: 'anna', color: pink, calendars: ['calendar.anna'] },
        { id: 'ben', calendars: [{ entity: 'calendar.ben', color: '#4caf50' }] },
        { id: 'leo', calendars: ['calendar.leo'] },
      ],
    });
    // ben takes his calendar's own color; leo, the first left, the card's accent of its own, so a
    // calendar there draws as it did.
    expect(colors).toEqual([pink, '#4caf50', '#3f51b5']);
    expect(
      colorsOf({
        profiles: [
          { id: 'anna', color: pink, calendars: ['calendar.anna'] },
          { id: 'leo', calendars: ['calendar.leo'] },
          { id: 'mia', calendars: ['calendar.mia'] },
        ],
      })[2],
    ).toBe(
      mostDistinctSwatch([DEFAULT_ACCENT_COLOR, pink, DEFAULT_ACCENT_COLOR], new Set(PALETTE)),
    );
  });

  it('follows Home Assistant for a profile holding a calendar where the card’s accent does', () => {
    const colors = colorsOf({
      accent_color: 'home-assistant',
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'leo', todo_lists: ['todo.leo'] },
      ],
    });
    expect(colors.slice(0, 2)).toEqual(['home-assistant', 'home-assistant']);
    expect(colors[2]).toMatch(/^var\(--[a-z-]+-color\)$/);
  });

  it('leaves a written color alone, and is the same however often it is read', () => {
    const raw = { profiles: [{ id: 'a', calendars: ['calendar.a'] }, { id: 'b' }] };
    expect(colorsOf(raw)).toEqual(colorsOf(raw));
    expect(colorsOf({ profiles: [{ id: 'a', color: '#123456' }] })).toEqual(['#123456']);
  });

  it('is what the upgrade writes, so a v7.1 card reads the same either way', () => {
    const raw = {
      entities: [
        'calendar.anna',
        'calendar.ben',
        { entity: 'calendar.leo', accent_color: '#e91e63' },
      ],
    };
    const { config, receipt } = migrate(raw);
    const written = (config.profiles as Raw[]).map((profile) => profile.color);
    expect(written).toEqual([
      DEFAULT_ACCENT_COLOR,
      mostDistinctSwatch([DEFAULT_ACCENT_COLOR, '#e91e63']),
      '#e91e63',
    ]);
    expect(receipt.automatic).toEqual([
      { id: 'anna', color: DEFAULT_ACCENT_COLOR },
      { id: 'ben', color: written[1] },
    ]);
    // The card reads the colorless v7 shape to the same colors.
    const bare = (config.profiles as Raw[]).map(({ color: _, ...rest }, at) =>
      at === 2 ? { ...rest, color: '#e91e63' } : rest,
    );
    expect(colorsOf({ profiles: bare })).toEqual(written);
  });

  it('chooses a calendar’s without reading the lists, and a list’s clear of the calendars', () => {
    const calendarsOnly = colorsOf({
      profiles: [
        { id: 'a', calendars: ['calendar.a'] },
        { id: 'b', calendars: ['calendar.b'] },
      ],
    });
    // A list first in order, with a color of its own, moves no calendar's color.
    const withLists = colorsOf({
      profiles: [
        { id: 'shop', todo_lists: [{ entity: 'todo.shop', color: 'var(--purple-color)' }] },
        { id: 'a', calendars: ['calendar.a'] },
        { id: 'b', calendars: ['calendar.b'] },
        { id: 'cafe', todo_lists: ['todo.cafe'] },
      ],
    });
    expect(withLists.slice(1, 3)).toEqual(calendarsOnly);
    // An older card's list keeps the palette color it drew, which no calendar's ever takes.
    expect(new Set(withLists).size).toBe(4);
  });

  it('never picks a calendar’s color twice while a swatch is free', () => {
    const colors = colorsOf({
      profiles: Array.from({ length: 12 }, (_, at) => ({
        id: `p${at}`,
        calendars: [`calendar.p${at}`],
      })),
    });
    expect(new Set(colors).size).toBe(12);
  });

  it('gives the card’s accent to a calendar even where a list writes it', () => {
    const colors = colorsOf({
      profiles: [
        { id: 'a', calendars: ['calendar.a'] },
        { id: 'shop', color: DEFAULT_ACCENT_COLOR, todo_lists: ['todo.shop'] },
      ],
    });
    expect(colors[0]).toBe(DEFAULT_ACCENT_COLOR);
  });

  it('upgrades a list written alone beside an older card’s calendars', () => {
    const raw = {
      profiles: [
        { id: 'shop', todo_lists: 'todo.shop' },
        { id: 'x', todo_lists: [null] },
      ],
      entities: ['calendar.a'],
    };
    const profiles = migrate(raw).config.profiles as Raw[];
    expect(profiles[0].todo_lists).toBe('todo.shop');
    expect(profiles.every((profile) => typeof profile.color === 'string')).toBe(true);
  });

  it('draws each profile in Full Size in its card’s color, and the card’s accent as Full Size’s', () => {
    const card = {
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'cleo', calendars: ['calendar.cleo'] },
      ],
      overlay: { entities: ['calendar.cleo', 'calendar.ben'], accent_color: '#773311' },
    };
    const onCard = colorsOf(card);
    const full = read(overlayConfig(card));
    const byId = Object.fromEntries(
      (full._profiles?.profiles ?? []).map((profile) => [profile.id, profile.color]),
    );
    expect(byId).toEqual({ anna: '#773311', ben: onCard[1], cleo: onCard[2] });
    // A v7.1 card of one calendar keeps Full Size's own accent on its events.
    const old = read(
      overlayConfig(
        migrate({ entities: ['calendar.a'], overlay: { accent_color: '#773311' } }).config,
      ),
    );
    const entry = (old.entities as Types.EntityConfig[])[0];
    expect(entry.accent_color).toBeUndefined();
    expect(old.accent_color).toBe('#773311');
  });

  it('keeps a calendar clear of the color merged duplicates draw in', () => {
    const colors = colorsOf({
      duplicate_accent_color: 'var(--red-color)',
      profiles: [
        { id: 'a', calendars: ['calendar.a'] },
        { id: 'b', calendars: ['calendar.b'] },
      ],
    });
    expect(colors[1]).toBe(
      mostDistinctSwatch([DEFAULT_ACCENT_COLOR, 'var(--red-color)'], new Set(PALETTE)),
    );
    expect(colors[1]).not.toBe('var(--red-color)');
  });

  it('draws the default accent in Full Size where its block clears its own', () => {
    const full = read(
      overlayConfig({
        accent_color: '#991100',
        profiles: [{ id: 'a', calendars: ['calendar.a'] }],
        overlay: { accent_color: null },
      }),
    );
    expect(full._profiles?.profiles[0].color).toBe(DEFAULT_ACCENT_COLOR);
  });
});
