/**
 * Quick Setup's step "Who Uses This Card?" (backlog item 791): a card's profiles come through it whole,
 * and new ones are written as the editor's Add writes them. Names are invented.
 */
import { describe, expect, it } from 'vitest';

import { CURRENT_CONFIG_VERSION, pickerStarter } from '../src/config/config';
import * as Profiles from '../src/rendering/editor/profiles';
import {
  type QuickSetupAnswers,
  answersForStory,
  buildQuickSetupConfig,
  initialAnswers,
  sharedCalendars,
  withPeople,
} from '../src/rendering/editor/quick-setup';
import {
  type Member,
  changeMember,
  lanesFor,
  peopleToAdd,
  withMember,
  withoutMember,
  wordOf,
} from '../src/rendering/editor/quick-setup-people';
import type { StoryId } from '../src/rendering/editor/stories';

type Raw = Record<string, unknown>;

const named = (id: string, name: string) =>
  ({ entity_id: id, state: '', attributes: { friendly_name: name } }) as never;

const HOME = {
  states: Object.fromEntries(
    [
      ['person.anna', 'Anna Berg'],
      ['person.ben', 'Ben'],
      ['calendar.anna', 'Anna'],
      ['calendar.anna_work', 'Anna Work'],
      ['calendar.ben', 'Ben'],
      ['todo.ben', 'ben'],
    ].map(([id, name]) => [id, named(id, name)]),
  ),
} as unknown as Parameters<typeof peopleToAdd>[1];

const CARD: Raw = {
  type: 'custom:calendar-card-pro',
  config_version: CURRENT_CONFIG_VERSION,
  profiles: [
    {
      id: 'anna',
      name: 'Anna',
      person: 'person.anna',
      color: '#123456',
      visibility: [{ condition: 'user', users: ['a'] }],
      calendars: [
        { entity: 'calendar.anna', blocklist: 'Private', name: 'Hers' },
        { entity: 'calendar.anna_work', private: true, event_type: 'timed' },
        { entity: 'calendar.anna_work', event_type: 'all_day' },
      ],
      todo_lists: [{ entity: 'todo.anna', label: 'A' }],
    },
    { id: 'club', name: 'Club', color: '#654321', lane: 'anna' },
    { id: 'ben', color: '#0000ff', calendars: ['calendar.ben'] },
  ],
};

const open = (raw: Raw): Raw => Profiles.open(raw).working;
const without = (block: Raw, key: string): Raw =>
  Object.fromEntries(Object.entries(block).filter(([each]) => each !== key));
const profilesAfter = (
  raw: Raw,
  change: (members: ReadonlyArray<Member>) => ReadonlyArray<Member> = (members) => members,
  {
    story = 'family_hub',
    onlyNamed,
  }: { story?: StoryId; onlyNamed?: Record<string, boolean> } = {},
): Raw[] => {
  const opening = open(raw);
  const answers = initialAnswers(opening, story, {});
  const told: QuickSetupAnswers = {
    ...withPeople(answers, change(answers.members)),
    ...(onlyNamed && { onlyNamed }),
  };
  return Profiles.toNested(buildQuickSetupConfig(opening, told, { hass: HOME })).profiles as Raw[];
};

/** The card's own profiles after a change to one: the rest exactly as they were. */
const [ANNA, CLUB, BEN] = CARD.profiles as Raw[];
const HERS = ANNA.calendars as Raw[];

describe('a card that has profiles', () => {
  it('keeps every line of each, in their order, one holding nothing included', () => {
    expect(profilesAfter(CARD)).toEqual(CARD.profiles);
    // In a team's story too, whose colors and answers differ.
    expect(profilesAfter(CARD, undefined, { story: 'team_and_todos' })).toEqual(CARD.profiles);
  });

  it('asks for nobody who is here already, linked or by name alone', () => {
    const { members } = initialAnswers(open(CARD), 'family_hub', {});
    // Ben is no Home Assistant person on this card, and named after his calendar.
    expect(peopleToAdd(members, HOME)).toEqual([]);
  });

  it('moves a calendar and a list with all they were given, private included', () => {
    expect(
      profilesAfter(CARD, (members) => {
        const taken = [...members[2].sources, 'calendar.anna_work', 'todo.anna'];
        const moved = changeMember(members, 2, { sources: taken, name: 'Benno' });
        return changeMember(moved, 0, { sources: ['calendar.anna'] });
      }),
    ).toEqual([
      without({ ...ANNA, calendars: [HERS[0]] }, 'todo_lists'),
      CLUB,
      {
        ...BEN,
        name: 'Benno',
        calendars: ['calendar.ben', HERS[1], HERS[2]],
        todo_lists: ANNA.todo_lists,
      },
    ]);
  });

  it('gives a new member what one taken off had, as it was', () => {
    const profiles = profilesAfter(CARD, (members) => {
      const added = withMember(members, { name: 'Mia', sources: ['calendar.anna_work'] });
      return withoutMember(added.members, 0);
    });
    expect(profiles.map(({ id }) => id)).toEqual(['club', 'ben', 'mia']);
    expect(profiles[2].calendars).toEqual([HERS[1], HERS[2]]);
    // Nobody has the lane it shared any more.
    expect(profiles[0]).toEqual(without(CLUB, 'lane'));
  });

  it('drops one taken off from the calendars a year shows', () => {
    const card = { ...CARD, year: { sources: ['anna', 'ben'] } };
    const opening = open(card);
    const answers = initialAnswers(opening, 'family_hub', {});
    const told = withPeople(answers, withoutMember(answers.members, 0));
    const built = Profiles.toNested(buildQuickSetupConfig(opening, told, { hass: HOME }));
    expect(built.year).toEqual({ sources: ['ben'] });
  });

  it('keeps a lane that is none or named in YAML until another is chosen', () => {
    const card = {
      ...CARD,
      profiles: [ANNA, { ...CLUB, lane: 'Upstairs' }, { ...BEN, lane: false }],
    };
    expect(profilesAfter(card)).toEqual(card.profiles);
    expect(profilesAfter(card, (members) => changeMember(members, 1, { lane: 2 }))[1].lane).toBe(
      'ben',
    );
  });
});

describe('whose lane one can share', () => {
  it('is anybody’s but one that leads back to it', () => {
    const three = ['Anna', 'Ben', 'Leo'].reduce<Member[]>(
      (all, name) => withMember(all, { name, sources: [] }).members,
      [],
    );
    const shared = changeMember(three, 1, { lane: 0 });
    expect(lanesFor(shared, 0).map(({ name }) => name)).toEqual(['Leo']);
    expect(lanesFor(shared, 1).map(({ name }) => name)).toEqual(['Anna', 'Leo']);
  });
});

describe('a new card', () => {
  it('offers each person once, with the calendar and list of exactly their name', () => {
    expect(peopleToAdd([], HOME)).toEqual([
      { person: 'person.anna', name: 'Anna Berg', sources: ['calendar.anna'] },
      { person: 'person.ben', name: 'Ben', sources: ['calendar.ben', 'todo.ben'] },
    ]);
    const { members } = withMember([], { name: '', person: 'person.anna', sources: [] });
    expect(peopleToAdd(members, HOME).map(({ person }) => person)).toEqual(['person.ben']);
  });

  it('takes no calendar for a first name two people have', () => {
    const states = { ...HOME!.states, 'person.anna_2': named('person.anna_2', 'Anna Cole') };
    expect(peopleToAdd([], { states }).map(({ sources }) => sources)).toEqual([
      [],
      ['calendar.ben', 'todo.ben'],
      [],
    ]);
  });

  it('writes people, a shared space and somebody with nothing, each in a color of the example', () => {
    const starter = pickerStarter(['calendar.anna']) as Raw;
    const profiles = profilesAfter(starter, (none) => {
      expect(none).toEqual([]);
      const anna = withMember(none, {
        name: '',
        person: 'person.anna',
        sources: ['calendar.anna'],
      }).members;
      const both = withMember(anna, { name: 'Leo', sources: [], lane: 0 }).members;
      return withMember(both, {
        name: 'Household',
        avatar: 'mdi:home',
        sources: ['calendar.trash', 'calendar.school', 'todo.household'],
      }).members;
    });
    expect(profiles).toEqual([
      { id: 'anna_berg', person: 'person.anna', color: '#ff6c92', calendars: ['calendar.anna'] },
      { id: 'leo', name: 'Leo', color: '#03a9f4', lane: 'anna_berg' },
      {
        id: 'household',
        name: 'Household',
        avatar: 'mdi:home',
        color: '#66bb6a',
        calendars: ['calendar.trash', 'calendar.school'],
        todo_lists: ['todo.household'],
      },
    ]);
  });

  it('gives everybody a color of their own past the example’s', () => {
    const profiles = profilesAfter({ type: CARD.type }, () =>
      Array.from({ length: 9 }).reduce<Member[]>(
        (all, _, at) => withMember(all, { name: `P${at}`, sources: ['calendar.shifts'] }).members,
        [],
      ),
    );
    const colors = profiles.map(({ color }) => String(color).toLowerCase());
    expect(colors.every((color) => /^#|^var/.test(color))).toBe(true);
    expect(new Set(colors).size).toBe(9);
  });
});

describe('one calendar under several', () => {
  const team =
    (...names: string[]) =>
    (): Member[] =>
      names.reduce<Member[]>(
        (all, name) => withMember(all, { name, sources: ['calendar.shifts'] }).members,
        [],
      );
  const NEW: Raw = { type: CARD.type };

  it('shows each of a team only what names them, and a family all of it, until told', () => {
    const filtered = (word: string): Raw[] => [
      { entity: 'calendar.shifts', allowlist: word, filter_match: 'whole_words' },
    ];
    const at = (story: StoryId, onlyNamed?: Record<string, boolean>): unknown[] =>
      profilesAfter(NEW, team('Sam', 'Samira (night)'), { story, onlyNamed }).map(
        ({ calendars }) => calendars,
      );
    const each = [filtered('Sam'), filtered('Samira \\(night\\)')];
    const all = [['calendar.shifts'], ['calendar.shifts']];
    expect(at('team_and_todos')).toEqual(each);
    expect(at('team_and_todos', { 'calendar.shifts': false })).toEqual(all);
    expect(at('family_hub')).toEqual(all);
    expect(at('family_hub', { 'calendar.shifts': true })).toEqual(each);
  });

  it('names a linked person by the first name, unless another has it too', () => {
    const states = { ...HOME!.states, 'person.anna_2': named('person.anna_2', 'Anna Cole') };
    const linked = (person: string, key: number): Member => ({
      key,
      name: '',
      person,
      sources: ['calendar.shifts'],
    });
    const [anna, ben, other] = ['person.anna', 'person.ben', 'person.anna_2'].map(linked);
    expect(wordOf(anna, [anna, ben], { states })).toBe('Anna');
    expect(wordOf(anna, [anna, other], { states })).toBe('Anna Berg');
  });

  it('leaves a card’s own filters alone, and reads one that names them as that answer', () => {
    const card = (first: Raw, second: Raw): Raw => ({
      ...CARD,
      profiles: [first, second].map((calendar, at) => ({
        id: ['sam', 'kofi'][at],
        name: ['Sam', 'Kofi'][at],
        color: '#123456',
        calendars: [{ entity: 'calendar.shifts', ...calendar }],
      })),
    });
    const asked = (raw: Raw) => {
      const opening = open(raw);
      return sharedCalendars(opening, initialAnswers(opening, 'team_and_todos', {}), HOME).map(
        ({ named: isNamed }) => isNamed,
      );
    };
    const own = card({ allowlist: 'Sam|Sammy' }, { allowlist: 'Kofi' });
    expect(asked(own)).toEqual([]);
    expect(profilesAfter(own, undefined, { story: 'team_and_todos' })).toEqual(own.profiles);
    const plain = card({ allowlist: 'Sam' }, { allowlist: 'Kofi' });
    expect(asked(plain)).toEqual([true]);
    expect(profilesAfter(plain, undefined, { story: 'team_and_todos' })).toEqual(plain.profiles);
    const off = profilesAfter(plain, undefined, {
      story: 'team_and_todos',
      onlyNamed: { 'calendar.shifts': false },
    });
    expect(off.map(({ calendars }) => calendars)).toEqual([
      ['calendar.shifts'],
      ['calendar.shifts'],
    ]);
    // A card that shows all of it to both goes on doing so.
    const all = card({}, { private: true });
    expect(asked(all)).toEqual([false]);
  });
});

it('keeps who was named, and what was picked, through another example and back', () => {
  const opening = open({ type: 'custom:calendar-card-pro' });
  const hub = initialAnswers(opening, 'family_hub', {});
  const told = withPeople(hub, withMember([], { name: 'Leo', sources: ['calendar.leo'] }).members);
  const plain = answersForStory(told, 'simple_agenda', opening, {});
  expect(plain.calendars).toEqual(['calendar.leo']);
  const back = answersForStory(
    { ...plain, calendars: ['calendar.leo', 'calendar.mia'] },
    'family_hub',
    opening,
    {},
  );
  expect(back.members.map(({ name, sources }) => [name, sources])).toEqual([
    ['Leo', ['calendar.leo']],
    ['', ['calendar.mia']],
  ]);
});
