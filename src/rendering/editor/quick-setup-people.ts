/**
 * Quick Setup's step "Who Uses This Card?" (backlog item 791): the people and shared spaces of a card,
 * each a profile with the calendars and lists it holds, or none.
 *
 * Read from the card's own profiles and put back through the editor's own changes to them
 * (`profiles.ts`), so a profile keeps its id and all it was given, and a calendar every block it had.
 *
 * Free of Lit and the DOM.
 */

import { nameOf as addedName, toNewProfile } from './add-profile';
import * as Profiles from './profiles';
import type * as Types from '../../config/types';
import { isTodoListId } from '../../todos/id';

type Raw = Readonly<Record<string, unknown>>;
type Home = Pick<Types.Hass, 'states'> | null | undefined;

/** Someone, or a space several share, as the step holds them. */
export interface Member {
  /** Tells it apart while the step is open. */
  readonly key: number;
  /** Its profile's id, where the card has it already. */
  readonly id?: string;
  /** The name as typed; empty takes its person's or its first calendar's. */
  readonly name: string;
  readonly person?: string;
  readonly avatar?: string;
  /**
   * The key of the member whose lane it shares, or what its profile says that is no choice of the
   * step's: no lane, or one named in YAML. Absent for a lane of its own.
   */
  readonly lane?: number | 'none' | 'named';
  /** Its calendars and lists, by entity id. */
  readonly sources: ReadonlyArray<string>;
}

/**
 * The card's profiles as members.
 *
 * @param config - The card in the editor's working form
 * @returns The members, in order, each keyed by its place
 */
export function membersOf(config: Raw): Member[] {
  const profiles = Profiles.profilesOf(config);
  const ids = profiles.map(({ id }) => id);
  return profiles.map((profile, key) => {
    const lane = Profiles.laneChoiceOf(
      Profiles.headOf(config, profile.id).lane,
      ids.filter((id) => id !== profile.id),
    );
    return {
      key,
      id: profile.id,
      name: profile.name ?? '',
      ...(profile.person !== undefined && { person: profile.person }),
      ...(typeof profile.avatar === 'string' && { avatar: profile.avatar }),
      ...(lane.mode !== 'own' && {
        lane: lane.mode === 'share' ? ids.indexOf(lane.with ?? '') : lane.mode,
      }),
      sources: [...new Set([...profile.calendars, ...profile.lists])],
    };
  });
}

/** A key no member has. */
const nextKey = (members: ReadonlyArray<Member>): number =>
  Math.max(-1, ...members.map(({ key }) => key)) + 1;

/**
 * The members with one more at the end.
 *
 * @param members - The members
 * @param added - What it holds
 * @returns The members, and the new one's key
 */
export function withMember(
  members: ReadonlyArray<Member>,
  added: Omit<Member, 'key' | 'id'>,
): { readonly members: Member[]; readonly key: number } {
  const key = nextKey(members);
  return { members: changed([...members, { ...added, key }], key), key };
}

/**
 * The members with one changed.
 *
 * @param members - The members
 * @param key - Which one
 * @param patch - What changes
 * @returns The members
 */
export const changeMember = (
  members: ReadonlyArray<Member>,
  key: number,
  patch: Partial<Omit<Member, 'key' | 'id'>>,
): Member[] =>
  changed(
    members.map((each) => (each.key === key ? { ...each, ...patch } : each)),
    key,
  );

/** A list is on a card once, so the member that takes it has it from whoever held it. */
function changed(members: ReadonlyArray<Member>, key: number): Member[] {
  const taken = new Set(members.find((each) => each.key === key)?.sources.filter(isTodoListId));
  return members.map((each) =>
    each.key === key || !each.sources.some((entity) => taken.has(entity))
      ? each
      : { ...each, sources: each.sources.filter((entity) => !taken.has(entity)) },
  );
}

/**
 * The members without one, and with a lane of their own for those who shared its lane.
 *
 * @param members - The members
 * @param key - Which one
 * @returns The members
 */
export const withoutMember = (members: ReadonlyArray<Member>, key: number): Member[] =>
  members
    .filter((each) => each.key !== key)
    .map((each) => (each.lane === key ? { ...each, lane: undefined } : each));

/**
 * The members whose lane one can share: any but those whose own lane leads to it.
 *
 * @param members - The members
 * @param key - The one that asks
 * @returns The others, in order
 */
export function lanesFor(members: ReadonlyArray<Member>, key: number): Member[] {
  const leadsHere = (each: Member | undefined, left: number): boolean =>
    each !== undefined &&
    left > 0 &&
    (each.key === key ||
      leadsHere(
        members.find((other) => other.key === each.lane),
        left - 1,
      ));
  return members.filter((each) => !leadsHere(each, members.length));
}

/**
 * The calendars members hold, each once.
 *
 * @param members - The members
 * @returns Calendar entity ids
 */
export const calendarsHeld = (members: ReadonlyArray<Member>): string[] => [
  ...new Set(members.flatMap(({ sources }) => sources.filter((entity) => !isTodoListId(entity)))),
];

/**
 * The members once the calendars were chosen elsewhere: one not chosen goes, and one nobody holds gets
 * a member of its own.
 *
 * @param members - The members
 * @param calendars - The calendars chosen
 * @returns The members
 */
export function withCalendars(
  members: ReadonlyArray<Member>,
  calendars: ReadonlyArray<string>,
): Member[] {
  const kept = members
    .map((each) => ({
      ...each,
      sources: each.sources.filter((entity) => isTodoListId(entity) || calendars.includes(entity)),
    }))
    .filter((each, at) => each.sources.length > 0 || members[at].sources.length === 0);
  const held = calendarsHeld(kept);
  const keys = new Set(kept.map(({ key }) => key));
  return calendars
    .filter((entity) => !held.includes(entity))
    .reduce<Member[]>(
      (all, entity) => withMember(all, { name: '', sources: [entity] }).members,
      kept.map((each) =>
        typeof each.lane === 'number' && !keys.has(each.lane) ? { ...each, lane: undefined } : each,
      ),
    );
}

/**
 * A member's name as the card shows it.
 *
 * @param member - The member
 * @param hass - Home Assistant
 * @returns The name, empty where nothing gives one
 */
export const memberName = (member: Member, hass: Home): string =>
  addedName({ opener: '', ...member }, hass);

/**
 * Whether a member still needs a name: a new one with nothing to take one from.
 *
 * @param member - The member
 * @param hass - Home Assistant
 * @returns True where it has none
 */
export const isNameless = (member: Member, hass: Home): boolean =>
  member.id === undefined && memberName(member, hass) === '';

/** One of Home Assistant's people, with the calendar and list that go by their name. */
export interface PersonOffer {
  readonly person: string;
  readonly name: string;
  readonly sources: ReadonlyArray<string>;
}

/** A Home Assistant entity's name, else its id. */
function friendly(entity: string, hass: Home): string {
  const name = hass?.states?.[entity]?.attributes?.friendly_name;
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : entity;
}

const firstWord = (name: string): string => name.split(/\s+/)[0];
const same = (a: string, b: string): boolean => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/**
 * Home Assistant's people who are not among the members, each with the calendar and the list of exactly
 * their name. Someone here by name alone is not asked for again.
 *
 * @param members - The members
 * @param hass - Home Assistant
 * @returns The people, in Home Assistant's order
 */
export function peopleToAdd(members: ReadonlyArray<Member>, hass: Home): PersonOffer[] {
  const ids = Object.keys(hass?.states ?? {});
  const people = ids.filter((id) => id.startsWith('person.'));
  const held = new Set(members.flatMap(({ sources }) => sources));
  const unlinked = members.filter((each) => each.person === undefined);
  return people
    .filter((person) => !members.some((each) => each.person === person))
    .map((person) => {
      const name = friendly(person, hass);
      const first = firstWord(name);
      // One first name two people share names neither.
      const isOnly = people.every(
        (other) => other === person || !same(firstWord(friendly(other, hass)), first),
      );
      const isTheirs = (text: string): boolean => same(text, name) || (isOnly && same(text, first));
      return { person, name, isTheirs };
    })
    .filter(({ isTheirs }) => !unlinked.some((each) => isTheirs(memberName(each, hass))))
    .map(({ person, name, isTheirs }) => ({
      person,
      name,
      // Never one that only holds the name: "Anna Work" may be nobody's business on a shared screen.
      sources: ['calendar.', 'todo.'].flatMap((domain) =>
        ids
          .filter((id) => id.startsWith(domain) && !held.has(id) && isTheirs(friendly(id, hass)))
          .slice(0, 1),
      ),
    }));
}

/** A calendar under several members, such as a team's shifts, and whether each shows only its own. */
export interface SharedCalendar {
  readonly calendar: string;
  readonly members: ReadonlyArray<Member>;
  /** Whether each shows only the events that name them. */
  readonly named: boolean;
}

/** An entry's words, by which a member sees only what names them. */
const OWN_WORDS = 'allowlist';

/**
 * The word that names a member in an event's title: a linked person's first name, else the name.
 *
 * @param member - The member
 * @param among - Those it has to be told from
 * @param hass - Home Assistant
 * @returns The word
 */
export function wordOf(member: Member, among: ReadonlyArray<Member>, hass: Home): string {
  const name = memberName(member, hass);
  const first = firstWord(name);
  const isShared = among.some(
    (other) => other.key !== member.key && same(firstWord(memberName(other, hass)), first),
  );
  return member.person === undefined || member.name.trim() !== '' || isShared ? name : first;
}

/** {@link wordOf} as `allowlist` reads it. */
const wordFor = (member: Member, among: ReadonlyArray<Member>, hass: Home): string =>
  wordOf(member, among, hass).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const entriesOf = (config: Raw, key: 'entities' | 'todo_lists'): unknown[] =>
  Array.isArray(config[key]) ? (config[key] as unknown[]) : [];

const settingsOf = (entry: unknown): Raw =>
  typeof entry === 'object' && entry !== null ? (entry as Raw) : {};

/**
 * The calendars under several members that can show each only what names them. One whose entries
 * already choose their events in a way of their own is left as it is, and not asked about.
 *
 * @param opening - The card in the editor's working form
 * @param members - The members
 * @param told - What was answered, by calendar
 * @param byDefault - The answer for a calendar only new members hold
 * @param hass - Home Assistant
 * @returns The calendars, in order
 */
export function sharedCalendars(
  opening: Raw,
  members: ReadonlyArray<Member>,
  told: Readonly<Record<string, boolean>>,
  byDefault: boolean,
  hass: Home,
): SharedCalendar[] {
  const before = membersOf(opening);
  return calendarsHeld(members).flatMap((calendar): SharedCalendar[] => {
    const holders = members.filter(({ sources }) => sources.includes(calendar));
    if (holders.length < 2) return [];
    let named: boolean | undefined;
    for (const { id } of holders) {
      const was = before.find((each) => each.id === id);
      const entries = entriesOf(opening, 'entities').filter(
        (entry) =>
          id !== undefined &&
          Profiles.ownerOf(entry) === id &&
          Profiles.entityOf(entry) === calendar,
      );
      if (was === undefined || entries.length === 0) continue;
      const words = settingsOf(entries[0])[OWN_WORDS];
      const isOwn = typeof words === 'string' && same(words, wordFor(was, before, hass));
      if (entries.length > 1 || (words !== undefined && !isOwn)) return [];
      named = (named ?? true) && isOwn;
    }
    return [{ calendar, members: holders, named: told[calendar] ?? named ?? byDefault }];
  });
}

/** What the step was told, beside who is on the card. */
export interface PeopleChoices {
  /** The example's colors, for those without a color of their own. */
  readonly palette: ReadonlyArray<string>;
  /** The calendars under several members, and what each shows of them (`sharedCalendars`). */
  readonly shared?: ReadonlyArray<SharedCalendar>;
}

/**
 * The card with its profiles as the step has them: those taken off gone with all they held, each kept
 * one with its settings, and new ones after them. A calendar or list that changed hands keeps every
 * setting it had.
 *
 * @param opening - The card in the editor's working form
 * @param members - The members
 * @param choices - What else the step was told
 * @param hass - Home Assistant, for the names new ids are made of
 * @returns The card, and the id of each member's profile by its key
 */
export function withMembers(
  opening: Raw,
  members: ReadonlyArray<Member>,
  { palette, shared = [] }: PeopleChoices,
  hass?: Home,
): { readonly config: Raw; readonly ids: ReadonlyMap<number, string> } {
  const ids = new Map<number, string>();
  // Keys only matter while an entry's page is open, which none is here.
  let mint = 0;
  let tree: Profiles.Tree = {
    config: opening,
    keys: entriesOf(opening, 'entities').map(() => mint++),
  };
  const before = Profiles.profilesOf(opening);
  const memberOf = new Map(members.map((each) => [each.id, each]));

  for (const member of members) {
    const { id, sources } = member;
    const profile = before.find((each) => each.id === id);
    if (id === undefined || profile === undefined) {
      const added = Profiles.addProfile(
        tree,
        toNewProfile({ opener: '', ...member }, () => mint++, hass),
      );
      tree = added.tree;
      ids.set(member.key, added.id);
      continue;
    }
    ids.set(member.key, id);
    for (const entity of sources) {
      if (isTodoListId(entity)) {
        if (Profiles.holderOfList(tree.config, entity)?.id !== id) {
          tree = { ...tree, config: Profiles.putList(tree.config, id, entity) };
        }
      } else if (!profile.calendars.includes(entity)) {
        tree = Profiles.addCalendar(tree, id, entity, mint++);
      }
    }
    tree = {
      ...tree,
      config: Profiles.setHead(tree.config, id, {
        ...((profile.name ?? '') !== member.name && { name: member.name.trim() || undefined }),
        ...(profile.person !== member.person && { person: member.person }),
      }),
    };
  }

  // A calendar somebody gave up goes to whoever has it now as it was, private or with its filters.
  const givenUp = new Map<string, unknown[]>();
  for (const { id, calendars } of before) {
    for (const entity of calendars) {
      if (givenUp.has(entity) || memberOf.get(id)?.sources.includes(entity)) continue;
      givenUp.set(
        entity,
        entriesOf(opening, 'entities').filter(
          (entry) => Profiles.ownerOf(entry) === id && Profiles.entityOf(entry) === entity,
        ),
      );
    }
  }
  const holding = new Map([...ids].map(([key, id]) => [id, members.find((m) => m.key === key)!]));
  const entities = entriesOf(tree.config, 'entities').flatMap((entry): unknown[] => {
    const owner = Profiles.ownerOf(entry);
    const entity = String(Profiles.entityOf(entry));
    const member = owner === undefined ? undefined : holding.get(owner);
    if (owner === undefined) return [entry];
    if (member === undefined || !member.sources.includes(entity)) return [];
    const isNew = !before.some((each) => each.id === owner && each.calendars.includes(entity));
    const was = isNew ? givenUp.get(entity) : undefined;
    return was === undefined
      ? [entry]
      : was.map((each) => ({ ...settingsOf(each), entity, [Profiles.OWNER]: owner }));
  });
  const lists = entriesOf(tree.config, 'todo_lists').filter((entry) => {
    const owner = Profiles.ownerOf(entry);
    return (
      owner === undefined ||
      holding.get(owner)?.sources.includes(String(Profiles.entityOf(entry))) === true
    );
  });
  let config: Raw = { ...tree.config, entities, todo_lists: lists };
  for (const { id } of before) {
    if (!memberOf.has(id)) {
      config = Profiles.removeProfile({ config, keys: entities.map((_, at) => at) }, id).config;
    }
  }

  const lanesBefore = new Map(membersOf(opening).map(({ id, lane }) => [id, lane]));
  for (const { key, id, lane } of members) {
    if (typeof lane === 'string' || (id !== undefined && lanesBefore.get(id) === lane)) continue;
    config = Profiles.setHead(config, ids.get(key)!, {
      lane: lane === undefined ? undefined : ids.get(lane),
    });
  }
  config = onlyNamed(config, shared, ids, hass);
  return { config: colored(config, opening, palette), ids };
}

/** Has each member show only what names them of a calendar they share, or all of it again. */
function onlyNamed(
  config: Raw,
  shared: ReadonlyArray<SharedCalendar>,
  ids: ReadonlyMap<number, string>,
  hass: Home,
): Raw {
  const words = new Map<string, { readonly named: boolean; readonly word: string }>();
  for (const { calendar, members, named } of shared) {
    for (const member of members) {
      words.set(`${ids.get(member.key)} ${calendar}`, {
        named,
        word: wordFor(member, members, hass),
      });
    }
  }
  return {
    ...config,
    entities: entriesOf(config, 'entities').map((entry) => {
      const told = words.get(`${Profiles.ownerOf(entry)} ${Profiles.entityOf(entry)}`);
      const { [OWN_WORDS]: written, filter_match: match, ...rest } = settingsOf(entry);
      if (told === undefined || (!told.named && written === undefined)) return entry;
      if (!told.named) return rest;
      if (typeof written === 'string' && same(written, told.word)) return entry;
      return {
        ...rest,
        [OWN_WORDS]: told.word,
        filter_match: written === undefined ? 'whole_words' : match,
      };
    }),
  };
}

/** The example's colors, in order, for profiles whose color nobody chose. */
function colored(config: Raw, opening: Raw, palette: ReadonlyArray<string>): Raw {
  const isChosen = (id: string): boolean => {
    const { color } = Profiles.headOf(config, id);
    return (
      typeof color === 'string' && color.trim() !== '' && !Profiles.hasAutomaticColor(opening, id)
    );
  };
  const all = Profiles.profilesOf(config);
  const taken = new Set(
    all.filter(({ id }) => isChosen(id)).map(({ id }) => String(Profiles.headOf(config, id).color)),
  );
  const free = palette.filter((color) => !taken.has(color));
  const known = new Set(Profiles.profilesOf(opening).map(({ id }) => id));
  return all
    .filter(({ id }) => !isChosen(id))
    .reduce<Raw>((next, { id }, at) => {
      // Past the example's colors a new profile takes the one the card picks, as Add writes it.
      const color = free[at] ?? (known.has(id) ? undefined : Profiles.automaticColorOf(next, id));
      return color === undefined ? next : Profiles.setHead(next, id, { color });
    }, config);
}
