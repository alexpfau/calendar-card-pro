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
  memberProfiles,
  sharedCalendars,
  withPeople,
} from '../src/rendering/editor/quick-setup';
import {
  type Member,
  changeMember,
  lanesFor,
  peopleToAdd,
  removedBy,
  sameWord,
  withMember,
  withReturned,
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

describe('a calendar the card has already, given to one more', () => {
  const card = (...calendars: Raw[][]): Raw => ({
    ...CARD,
    profiles: calendars.map((entries, at) => ({
      id: ['anna', 'ben'][at],
      name: ['Anna', 'Ben'][at],
      color: '#123456',
      calendars: entries.map((each) =>
        Object.keys(each).length === 0 ? 'calendar.shifts' : { entity: 'calendar.shifts', ...each },
      ),
    })),
  });
  /** What Mia gets of it, and that nobody else's changed. */
  const given = (raw: Raw, story: StoryId = 'family_hub', onlyNamed?: Record<string, boolean>) => {
    const after = profilesAfter(
      raw,
      (members) => withMember(members, { name: 'Mia', sources: ['calendar.shifts'] }).members,
      { story, onlyNamed },
    );
    const own = raw.profiles as Raw[];
    if (onlyNamed === undefined) {
      expect(JSON.stringify(after.slice(0, -1))).toBe(JSON.stringify(own));
    }
    return after[after.length - 1].calendars;
  };
  const kept = (...entries: Raw[]) =>
    entries.map((each) => ({ entity: 'calendar.shifts', ...each }));

  it('is as private and as filtered there', () => {
    const hers = {
      private: true,
      allowlist: '^Opening: Anna$',
      filter_match: 'whole_words',
      event_type: 'timed',
      replace_with: 'Busy',
    };
    // What only styles her events stays hers.
    expect(given(card([{ ...hers, label: 'A', color: '#000000' }]), 'team_and_todos')).toEqual(
      kept(hers),
    );
    // Its calendar first, as every entry is written.
    const [first] = given(card([hers])) as Raw[];
    expect(Object.keys(first)[0]).toBe('entity');
    // Split under her, it comes split, with the open half open.
    const halves = [{ private: true, event_type: 'timed' }, { event_type: 'all_day' }];
    expect(given(card(halves))).toEqual(kept(...halves));
  });

  it('takes the place that shows the least where they differ, private before all', () => {
    expect(given(card([{ blocklist: 'Doctor' }], [{ private: true }]))).toEqual(
      kept({ private: true }),
    );
    expect(given(card([{}], [{ event_type: 'timed' }]))).toEqual(kept({ event_type: 'timed' }));
    const less = { blocklist: 'Doctor', event_type: 'timed' };
    expect(given(card([{ blocklist: 'Doctor' }], [less]))).toEqual(kept(less));
    // Each shows events the other keeps back, however many filters it has: the first.
    expect(
      given(card([{ allowlist: 'Opening' }], [{ allowlist: 'Closing', event_type: 'timed' }])),
    ).toEqual(kept({ allowlist: 'Opening' }));
    // The same words read another way are other events.
    expect(
      given(card([{ allowlist: 'An' }], [{ allowlist: 'An', filter_match: 'whole_words' }])),
    ).toEqual(kept({ allowlist: 'An' }));
    // Kept to one name each, one more is kept to theirs, and private where the others are.
    const own = (name: string) => ({ allowlist: name, filter_match: 'whole_words', private: true });
    expect(given(card([own('Anna')], [own('Ben')]), 'team_and_todos')).toEqual(kept(own('Mia')));
    // Off, nobody is kept to a name, and all stay private.
    expect(
      given(card([own('Anna')], [own('Ben')]), 'team_and_todos', { 'calendar.shifts': false }),
    ).toEqual(kept({ private: true }));
    // Nothing kept back, nothing added.
    expect(given(card([{ label: 'A' }]))).toEqual(['calendar.shifts']);
  });

  it('says whom it is like, and what more viewers see now', () => {
    const only = [{ condition: 'user', users: ['a'] }];
    const placed = (raw: Raw, change: (members: Member[]) => ReadonlyArray<Member>) => {
      const opening = open(raw);
      const answers = initialAnswers(opening, 'family_hub', {});
      const { inherited, widened } = memberProfiles(
        opening,
        withPeople(answers, change([...answers.members])),
        HOME,
      );
      return { inherited, widened };
    };
    const more = (members: Member[]) =>
      withMember(members, { name: 'Mia', sources: ['calendar.anna_work'] }).members;
    expect(placed(CARD, more)).toEqual({
      inherited: [
        { key: 3, calendar: 'calendar.anna_work', from: 'anna', isPrivate: true, isFiltered: true },
      ],
      // Only one user sees Anna.
      widened: [{ key: 3, source: 'calendar.anna_work', from: 'anna' }],
    });
    // Moved, it is no copy, and still shows to more.
    expect(placed(CARD, (members) => withoutMember(more(members), 0))).toEqual({
      inherited: [],
      widened: [{ key: 3, source: 'calendar.anna_work', from: 'anna' }],
    });
    // Under somebody the same viewers see, nothing changes for anyone.
    const both = (CARD.profiles as Raw[]).map((each) => ({ ...each, visibility: only }));
    const toBen = (members: Member[]) =>
      changeMember(members, 2, { sources: [...members[2].sources, 'calendar.anna'] });
    expect(placed({ ...CARD, profiles: both }, toBen).widened).toEqual([]);
  });
});

describe('a calendar only some viewers see in one of its places', () => {
  const only = (user: string) => [{ condition: 'user', users: [user] }];
  type Seen = { from?: string; said: unknown };
  /** What Lou is like, and whose viewers the step says are no longer the only ones. */
  const lou = (
    places: ReadonlyArray<readonly [id: string, settings: Raw, visibility?: Raw[]]>,
    onlyNamed?: Record<string, boolean>,
  ): Seen => {
    const opening = open({
      ...CARD,
      profiles: places.map(([id, settings, visibility]) => ({
        id,
        name: id === 'anna' ? 'Anna' : 'Jörg',
        ...(visibility && { visibility }),
        calendars: [{ entity: 'calendar.shifts', ...settings }],
      })),
    });
    const answers = initialAnswers(opening, 'family_hub', {});
    const { inherited, widened } = memberProfiles(
      opening,
      {
        ...withPeople(
          answers,
          withMember(answers.members, { name: 'Lou', sources: ['calendar.shifts'] }).members,
        ),
        ...(onlyNamed && { onlyNamed }),
      },
      HOME,
    );
    return { from: inherited[0]?.from, said: widened.map(({ key, from }) => [key, from]) };
  };
  const OPENING = { allowlist: 'Opening' };
  const CLOSING = { allowlist: 'Closing', blocklist: 'Doctor' };

  it('is given as in one everybody sees, which only a private one comes before', () => {
    // Jörg's has more filters, and shows his one viewer what Anna's shows nobody.
    expect(
      lou([
        ['anna', OPENING],
        ['jorg', CLOSING, only('u1')],
      ]),
    ).toEqual({
      from: 'anna',
      said: [],
    });
    expect(
      lou([
        ['jorg', CLOSING, only('u1')],
        ['anna', OPENING],
      ]),
    ).toEqual({
      from: 'anna',
      said: [],
    });
    // Private wins, and then its viewers count, whoever else sees Anna's.
    expect(
      lou([
        ['anna', OPENING],
        ['jorg', { private: true }, only('u1')],
      ]),
    ).toEqual({
      from: 'jorg',
      said: [[2, 'jorg']],
    });
  });

  it('is said where every place has viewers of its own', () => {
    expect(
      lou([
        ['anna', OPENING, only('u1')],
        ['jorg', CLOSING, only('u2')],
      ]),
    ).toEqual({
      from: 'anna',
      said: [[2, 'anna']],
    });
  });

  it('is said where all of it shows again to those kept to their name', () => {
    const own = (name: string) => ({ allowlist: name, filter_match: 'whole_words' });
    const both = [
      ['anna', own('Anna')],
      ['jorg', own('Jörg'), only('u1')],
    ] as const;
    expect(lou(both, { 'calendar.shifts': true }).said).toEqual([]);
    expect(lou(both, { 'calendar.shifts': false }).said).toEqual([
      [0, 'jorg'],
      [2, 'jorg'],
    ]);
  });
});

describe('one taken off and added again', () => {
  const back = (change: (members: ReadonlyArray<Member>) => ReadonlyArray<Member>) =>
    profilesAfter(
      CARD,
      (members) => withReturned(change(withoutMember(members, 0)), members[0]).members,
    );

  it('is as the card had it, with whoever shared its lane', () => {
    expect(back((members) => members)).toEqual(CARD.profiles);
    // Another added in the meantime stands after the card's own.
    const added = back((members) => withMember(members, { name: 'Mia', sources: [] }).members);
    expect(added.slice(0, 3)).toEqual(CARD.profiles);
    expect(added.map(({ id }) => id)).toEqual(['anna', 'club', 'ben', 'mia']);
  });

  it('leaves a list somebody took with them, and shares a calendar', () => {
    const after = back((members) =>
      changeMember(members, members[1].key, {
        sources: ['calendar.ben', 'calendar.anna_work', 'todo.anna'],
      }),
    );
    expect(after[0]).toEqual(without(ANNA, 'todo_lists'));
    expect(after[2]).toEqual({
      ...BEN,
      // As private and as split as hers.
      calendars: ['calendar.ben', HERS[1], HERS[2]],
      todo_lists: ANNA.todo_lists,
    });
  });

  it('is not offered as somebody new', () => {
    const { members } = initialAnswers(open(CARD), 'family_hub', {});
    const left = members.slice(2);
    const removed = removedBy(members, left);
    expect(removed.map(({ id }) => id)).toEqual(['anna', 'club']);
    expect(peopleToAdd(left, HOME, removed)).toEqual([]);
  });
});

describe('one taken off after the step changed them', () => {
  /** Anna, now Anya, whose lane Ben was given in the step, taken off; and what stands after `change`. */
  const steps = (change: (members: ReadonlyArray<Member>) => ReadonlyArray<Member>) => {
    let answers = initialAnswers(open(CARD), 'family_hub', {});
    const tell = (next: ReadonlyArray<Member>): void => {
      answers = withPeople(answers, next);
    };
    tell(changeMember(answers.members, 0, { name: 'Anya' }));
    tell(changeMember(answers.members, 2, { lane: 0 }));
    tell(withoutMember(answers.members, 0));
    tell(change(answers.members));
    expect(answers.removed?.map(({ key, name }) => [key, name])).toEqual([[0, 'Anya']]);
    tell(withReturned(answers.members, answers.removed![0]).members);
    expect(answers.removed).toEqual([]);
    return answers.members.map(({ name, lane }) => [name, lane]);
  };

  it('is as the step had them, and shares a lane again with whoever chose no other', () => {
    expect(steps((members) => members)).toEqual([
      ['Anya', undefined],
      ['Club', 0],
      ['', 0],
    ]);
  });

  it('leaves a lane chosen in the meantime, their own included', () => {
    expect(steps((members) => changeMember(members, 1, { lane: 2 }))).toEqual([
      ['Anya', undefined],
      ['Club', 2],
      ['', 0],
    ]);
    expect(
      steps((members) =>
        changeMember(changeMember(members, 1, { lane: 2 }), 1, { lane: undefined }),
      )[1],
    ).toEqual(['Club', undefined]);
  });

  it('comes back in any order, each lane with them, and never to a key somebody new has', () => {
    let answers = initialAnswers(open(CARD), 'family_hub', {});
    const tell = (next: ReadonlyArray<Member>): void => {
      answers = withPeople(answers, next);
    };
    for (const key of [2, 1, 0]) tell(withoutMember(answers.members, key));
    const mia = withMember(answers.members, { name: 'Mia', sources: [] }, answers.removed);
    expect(mia.key).toBe(3);
    tell(mia.members);
    for (const key of [1, 0, 2]) {
      const was = answers.removed!.find((each) => each.key === key)!;
      tell(withReturned(answers.members, was).members);
    }
    expect(answers.members.map(({ id, name, lane }) => [id ?? name, lane])).toEqual([
      ['anna', undefined],
      ['club', 0],
      ['ben', undefined],
      ['Mia', undefined],
    ]);
  });

  it('comes back with their calendar, chosen again in an example that asks for calendars alone', () => {
    const opening = open(CARD);
    const first = initialAnswers(opening, 'family_hub', {});
    const off = withPeople(first, withoutMember(first.members, 0));
    const next = answersForStory(off, 'simple_agenda', opening, {});
    const built = (calendars: string[]) =>
      Profiles.toNested(buildQuickSetupConfig(opening, { ...next, calendars }, { hass: HOME }))
        .profiles as Raw[];
    expect(built(next.calendars as string[]).map(({ id }) => id)).toEqual(['club', 'ben']);
    const again = built([...next.calendars, 'calendar.anna_work']);
    // Hers but for the calendar still not chosen, and with everything it holds back.
    expect(again).toEqual([{ ...ANNA, calendars: [HERS[1], HERS[2]] }, CLUB, BEN]);
  });

  it('stays taken off, and as they were, through another example', () => {
    const opening = open(CARD);
    const first = initialAnswers(opening, 'family_hub', {});
    const renamed = withPeople(first, changeMember(first.members, 0, { name: 'Anya' }));
    const without = withPeople(renamed, withoutMember(renamed.members, 0));
    const next = answersForStory(without, 'team_and_todos', opening, {});
    expect(next.removed?.map(({ name }) => name)).toEqual(['Anya']);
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

  it('tells who goes by one and the same name', () => {
    const shared = (named: boolean, ...names: string[]) => ({
      calendar: 'calendar.shifts',
      members: names.map((name, key) => ({ key, name, sources: ['calendar.shifts'] })),
      named,
    });
    expect(sameWord(shared(true, 'Ann', 'Ben', 'ann'), HOME)).toMatchObject({
      word: 'Ann',
      members: [{ key: 0 }, { key: 2 }],
    });
    expect(sameWord(shared(true, 'Ann', 'Anna'), HOME)).toBeUndefined();
    expect(sameWord(shared(false, 'Ann', 'Ann'), HOME)).toBeUndefined();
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
    const written = (name: string): Raw => ({ allowlist: name, filter_match: 'whole_words' });
    const plain = card(written('Sam'), written('Kofi'));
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
    // The same name matched another way is the author's: neither asked about nor touched.
    for (const other of [
      { allowlist: 'Sam' },
      { allowlist: 'sam', filter_match: 'whole_words' },
      { ...written('Sam'), filter_field: 'description' },
      { ...written('Sam'), blocklist: 'Break' },
      { blocklist: 'Break' },
      { filter_field: 'location' },
    ]) {
      const theirs = card(other, written('Kofi'));
      expect(asked(theirs), JSON.stringify(other)).toEqual([]);
      expect(
        profilesAfter(theirs, undefined, {
          story: 'team_and_todos',
          onlyNamed: { 'calendar.shifts': false },
        }),
        JSON.stringify(other),
      ).toEqual(theirs.profiles);
    }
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
