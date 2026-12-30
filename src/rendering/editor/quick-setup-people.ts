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
import {
  donorOf,
  entriesOf,
  filtersOf,
  isLimited,
  isPrivate,
  placementsOf,
  settingsOf,
  widensFrom,
} from './held-back';
import * as Profiles from './profiles';
import { deepEqual } from './value';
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
  readonly lane?: number | 'others' | 'none' | 'named';
  /**
   * The key of the member whose lane it shared until they were taken off, while nobody chose another
   * since: it is shared again once they are back.
   */
  readonly lostLane?: number;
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
      profile.id,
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

/** A key no member has, above all others: members stand in the order of their keys. */
const nextKey = (members: ReadonlyArray<Member>): number =>
  Math.max(-1, ...members.map(({ key }) => key)) + 1;

/** Those who shared the lane of somebody no longer here have their own, and remember whose it was. */
const relaned = (members: ReadonlyArray<Member>): Member[] => {
  const keys = new Set(members.map(({ key }) => key));
  return members.map((each) =>
    typeof each.lane === 'number' && !keys.has(each.lane)
      ? { ...each, lane: undefined, lostLane: each.lane }
      : each,
  );
};

/**
 * The members with one more at the end.
 *
 * @param members - The members
 * @param added - What it holds
 * @param removed - Those taken off, whose keys stay theirs
 * @returns The members, and the new one's key
 */
export function withMember(
  members: ReadonlyArray<Member>,
  added: Omit<Member, 'key' | 'id' | 'lostLane'>,
  removed: ReadonlyArray<Member> = [],
): { readonly members: Member[]; readonly key: number } {
  const key = nextKey([...members, ...removed]);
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
  patch: Partial<Omit<Member, 'key' | 'id' | 'lostLane'>>,
): Member[] =>
  changed(
    members.map((each) =>
      each.key === key
        ? { ...each, ...patch, ...('lane' in patch && { lostLane: undefined }) }
        : each,
    ),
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
  relaned(members.filter((each) => each.key !== key));

/**
 * Those taken off so far, each as they were just before.
 *
 * @param before - The members before a change
 * @param after - The members after it
 * @param removed - Those taken off before it
 * @returns Those taken off now, in the members' order
 */
export function removedBy(
  before: ReadonlyArray<Member>,
  after: ReadonlyArray<Member>,
  removed: ReadonlyArray<Member> = [],
): Member[] {
  const here = new Set(after.map(({ key }) => key));
  return [...removed, ...before]
    .filter(({ key }) => !here.has(key))
    .sort((one, other) => one.key - other.key);
}

/**
 * The members with one that was taken off back as it was just before: its profile, so its id, look, who
 * sees it and what is assigned to it, and all the step was told of it, at its place. A list somebody else
 * took in the meantime stays with them, and so does a lane somebody was given since.
 *
 * @param members - The members
 * @param was - The one taken off, as {@link removedBy} kept it
 * @returns The members, and its key
 */
export function withReturned(
  members: ReadonlyArray<Member>,
  was: Member,
): { readonly members: Member[]; readonly key: number } {
  const { key } = was;
  // A list is on a card once; a calendar can stand with both.
  const isTaken = (entity: string): boolean =>
    isTodoListId(entity) && members.some((each) => each.sources.includes(entity));
  const back: Member = {
    ...was,
    lane: undefined,
    lostLane: typeof was.lane === 'number' ? was.lane : was.lostLane,
    ...(typeof was.lane === 'string' && { lane: was.lane }),
    sources: was.sources.filter((entity) => !isTaken(entity)),
  };
  // Its own link first: of two that would lead to each other now, it keeps the one it had.
  const all = [...members, back].sort((one, other) => one.key - other.key);
  const relinked = [back, ...members].reduce<Member[]>((next, { key: from, lane, lostLane }) => {
    const isBack =
      lane === undefined && lostLane !== undefined && (from === key || lostLane === key);
    return isBack && lanesFor(next, from).some((each) => each.key === lostLane)
      ? next.map((each) =>
          each.key === from ? { ...each, lane: lostLane, lostLane: undefined } : each,
        )
      : next;
  }, all);
  return { key, members: relinked };
}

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
 * The members once the calendars were chosen elsewhere: one not chosen goes, and one nobody holds brings
 * back whoever was taken off with it, else gets a member of its own.
 *
 * @param members - The members
 * @param calendars - The calendars chosen
 * @param removed - Those taken off, whose keys stay theirs
 * @returns The members
 */
export function withCalendars(
  members: ReadonlyArray<Member>,
  calendars: ReadonlyArray<string>,
  removed: ReadonlyArray<Member> = [],
): Member[] {
  const kept = members
    .map((each) => ({
      ...each,
      sources: each.sources.filter((entity) => isTodoListId(entity) || calendars.includes(entity)),
    }))
    .filter((each, at) => each.sources.length > 0 || members[at].sources.length === 0);
  const held = calendarsHeld(kept);
  return calendars
    .filter((entity) => !held.includes(entity))
    .reduce<Member[]>((all, entity) => {
      if (calendarsHeld(all).includes(entity)) return all;
      const was = removed.find(
        ({ key, sources }) => sources.includes(entity) && !all.some((each) => each.key === key),
      );
      if (was === undefined) {
        return withMember(all, { name: '', sources: [entity] }, [...members, ...removed]).members;
      }
      const sources = was.sources.filter((each) => isTodoListId(each) || calendars.includes(each));
      return withReturned(all, { ...was, sources }).members;
    }, relaned(kept));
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
 * @param removed - Those taken off, who are offered back as they were instead
 * @returns The people, in Home Assistant's order
 */
export function peopleToAdd(
  members: ReadonlyArray<Member>,
  hass: Home,
  removed: ReadonlyArray<Member> = [],
): PersonOffer[] {
  const known = [...members, ...removed];
  const ids = Object.keys(hass?.states ?? {});
  const people = ids.filter((id) => id.startsWith('person.'));
  const held = new Set(members.flatMap(({ sources }) => sources));
  const unlinked = known.filter((each) => each.person === undefined);
  return people
    .filter((person) => !known.some((each) => each.person === person))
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

/**
 * The calendars under several members that can show each only what names them. One the card filters in
 * a way of its author's own is left as it is, and not asked about: only a filter exactly as the step
 * writes it counts as this answer.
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
    const held = before.filter(({ sources }) => sources.includes(calendar));
    let named: boolean | undefined;
    for (const { id, entries } of placementsOf(opening, calendar)) {
      const was = held.find((each) => each.id === id);
      const {
        allowlist,
        blocklist,
        filter_field: field,
        filter_match: match,
      } = filtersOf(entries[0]);
      const isOwn =
        was !== undefined &&
        allowlist === wordFor(was, held, hass) &&
        match === 'whole_words' &&
        (field === undefined || field === 'title') &&
        blocklist === undefined;
      const isOpen = [allowlist, blocklist, field, match].every((each) => each === undefined);
      if (entries.length > 1 || (!isOwn && !isOpen)) return [];
      // Those who gave it up have no say in how the rest see it.
      if (holders.some((each) => each.id !== undefined && each.id === id)) {
        named = (named ?? true) && isOwn;
      }
    }
    return [{ calendar, members: holders, named: told[calendar] ?? named ?? byDefault }];
  });
}

/**
 * Those of a shared calendar who are told apart by one and the same name, so each shows the others'
 * events too.
 *
 * @param shared - The calendar
 * @param hass - Home Assistant
 * @returns The members and their word, or undefined where every name is one member's
 */
export function sameWord(
  { members, named }: SharedCalendar,
  hass: Home,
): { readonly word: string; readonly members: ReadonlyArray<Member> } | undefined {
  if (!named) return undefined;
  for (const member of members) {
    const word = wordOf(member, members, hass);
    const alike = members.filter((each) => same(wordOf(each, members, hass), word));
    if (alike.length > 1) return { word, members: alike };
  }
  return undefined;
}

/** What the step was told, beside who is on the card. */
export interface PeopleChoices {
  /** The example's colors, for those without a color of their own. */
  readonly palette: ReadonlyArray<string>;
  /** The calendars under several members, and what each shows of them (`sharedCalendars`). */
  readonly shared?: ReadonlyArray<SharedCalendar>;
}

/** A calendar one more member holds, kept as private or filtered as the card already had it. */
export interface Inherited {
  readonly key: number;
  readonly calendar: string;
  /** The profile it is like. */
  readonly from: string;
  readonly isPrivate: boolean;
  readonly isFiltered: boolean;
}

/** A calendar or list that shows to more viewers, since not everyone sees the profile it was under. */
export interface Widened {
  readonly key: number;
  readonly source: string;
  readonly from: string;
}

/** The card with its profiles as the step has them. */
export interface Peopled {
  readonly config: Raw;
  /** The id of each member's profile, by its key. */
  readonly ids: ReadonlyMap<number, string>;
  readonly inherited: ReadonlyArray<Inherited>;
  readonly widened: ReadonlyArray<Widened>;
}

/**
 * The card with its profiles as the step has them: those taken off gone with all they held, each kept
 * one with its settings, and new ones after them. A calendar or list that changed hands keeps every
 * setting it had. A calendar one more member holds is as private, and as filtered, as one place it had
 * (`donorOf`): nothing the card kept back shows because it stands somewhere else too.
 *
 * @param opening - The card in the editor's working form
 * @param members - The members
 * @param choices - What else the step was told
 * @param hass - Home Assistant, for the names new ids are made of
 * @returns The card, its profiles by member, and what the step says of the new placements
 */
export function withMembers(
  opening: Raw,
  members: ReadonlyArray<Member>,
  { palette, shared = [] }: PeopleChoices,
  hass?: Home,
): Peopled {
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

  const holding = new Map([...ids].map(([key, id]) => [id, members.find((m) => m.key === key)!]));
  const inherited: Inherited[] = [];
  /** Whom each member's new calendars and lists are from, before who sees them is compared. */
  const given: Widened[] = [];
  const entities = entriesOf(tree.config, 'entities').flatMap((entry): unknown[] => {
    const owner = Profiles.ownerOf(entry);
    const entity = String(Profiles.entityOf(entry));
    const member = owner === undefined ? undefined : holding.get(owner);
    if (owner === undefined) return [entry];
    if (member === undefined || !member.sources.includes(entity)) return [];
    const placements = placementsOf(opening, entity);
    if (placements.length === 0 || placements.some(({ id }) => id === owner)) return [entry];
    // One somebody gave up goes over whole; else the new entries take what the card keeps back.
    const givenUp = placements.filter(
      ({ id }) => id !== undefined && memberOf.get(id)?.sources.includes(entity) !== true,
    );
    const isMove = givenUp.length > 0;
    const like = isMove ? givenUp : placements;
    const donor = donorOf(opening, like)!;
    const { id: from, entries } = donor;
    if (
      from !== undefined &&
      !given.some((each) => each.key === member.key && each.source === entity)
    ) {
      given.push({ key: member.key, source: entity, from });
    }
    // Its own entries stay as they are to one another; another's private entry makes all of them so.
    const hidden = like.some((each) => each !== donor && each.entries.some(isPrivate));
    const isShared = shared.some(({ calendar }) => calendar === entity);
    const taken = entries.map((each) => {
      const settings: Record<string, unknown> = isMove
        ? { ...settingsOf(each) }
        : { ...filtersOf(each), ...(isPrivate(each) && { private: true }) };
      if (isShared && !isMove) {
        // The name it was kept to is somebody else's; the answer about names is written below.
        delete settings[OWN_WORDS];
        delete settings.filter_match;
      }
      return {
        entity,
        ...settings,
        ...(hidden && { private: true }),
        [Profiles.OWNER]: owner,
      };
    });
    const isFiltered = taken.some((each) => Object.keys(filtersOf(each)).length > 0);
    const isKept = taken.some(isPrivate);
    if (!isMove && from !== undefined && (isKept || isFiltered)) {
      inherited.push({ key: member.key, calendar: entity, from, isPrivate: isKept, isFiltered });
    }
    return taken.filter((each, at) => taken.findIndex((other) => deepEqual(other, each)) === at);
  });
  const listsBefore = entriesOf(opening, 'todo_lists');
  const lists = entriesOf(tree.config, 'todo_lists').filter((entry) => {
    const owner = Profiles.ownerOf(entry);
    const source = String(Profiles.entityOf(entry));
    const from = Profiles.ownerOf(
      listsBefore.find((each) => Profiles.entityOf(each) === source) ?? {},
    );
    const key = owner === undefined ? undefined : holding.get(owner)?.key;
    if (from !== undefined && key !== undefined) given.push({ key, source, from });
    return owner === undefined || holding.get(owner)?.sources.includes(source) === true;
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
  const widened = [...given, ...namedNoMore(opening, shared)]
    .filter(({ key, from }) => widensFrom(opening, from, ids.get(key)!, config))
    .sort((one, other) => one.key - other.key)
    .filter(
      ({ key, source }, at, all) =>
        all.findIndex((each) => each.key === key && each.source === source) === at,
    );
  return {
    config: colored(config, opening, palette),
    ids,
    inherited,
    widened,
  };
}

/**
 * Where a shared calendar's members show all of it again, those kept to their name until now, or new to
 * it, with each member of whose events only some viewers saw. One that showed everybody all of it before
 * leaves nothing to say.
 */
const namedNoMore = (opening: Raw, shared: ReadonlyArray<SharedCalendar>): Widened[] =>
  shared.flatMap(({ calendar, members, named }): Widened[] => {
    if (named) return [];
    const placements = placementsOf(opening, calendar);
    const isNamed = ({ entries }: { entries: ReadonlyArray<unknown> }): boolean =>
      entries.some((entry) => settingsOf(entry)[OWN_WORDS] !== undefined);
    if (placements.some((each) => !isNamed(each) && !isLimited(opening, each.id))) return [];
    const limited = placements.filter(({ id }) => isLimited(opening, id));
    return members
      .filter(({ id }) => placements.every((each) => each.id !== id || isNamed(each)))
      .flatMap(({ key }) => limited.map(({ id }) => ({ key, source: calendar, from: String(id) })));
  });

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
      const written = settingsOf(entry)[OWN_WORDS];
      if (told === undefined || (!told.named && written === undefined)) return entry;
      const rest: Record<string, unknown> = { ...settingsOf(entry) };
      delete rest[OWN_WORDS];
      delete rest.filter_match;
      if (!told.named) return rest;
      return written === told.word
        ? entry
        : { ...rest, [OWN_WORDS]: told.word, filter_match: 'whole_words' };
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
