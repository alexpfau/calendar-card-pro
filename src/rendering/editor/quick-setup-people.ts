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
 * The card's own members that were taken off in the step, as the card has them.
 *
 * @param opening - The card in the editor's working form
 * @param members - The members
 * @returns Those taken off, in the card's order
 */
export function removedMembers(opening: Raw, members: ReadonlyArray<Member>): Member[] {
  const here = new Set(members.map(({ id }) => id));
  return membersOf(opening).filter(({ id }) => !here.has(id));
}

/**
 * The members with one of the card's own back as it was: its profile, so its id, look, who sees it and
 * what is assigned to it, its calendars, its place, its lane and those who shared it. A list somebody else
 * took in the meantime stays with them.
 *
 * @param opening - The card in the editor's working form
 * @param members - The members
 * @param id - Its profile's id
 * @returns The members, and its key
 */
export function withReturned(
  opening: Raw,
  members: ReadonlyArray<Member>,
  id: string,
): { readonly members: Member[]; readonly key: number } {
  const before = membersOf(opening);
  const at = before.findIndex((each) => each.id === id);
  const was = before[at];
  const key = nextKey(members);
  const placeOf = (each: Member): number =>
    each.id === undefined ? before.length : before.findIndex((other) => other.id === each.id);
  // A list is on a card once; a calendar can stand with both.
  const isTaken = (entity: string): boolean =>
    isTodoListId(entity) && members.some((each) => each.sources.includes(entity));
  const lane =
    typeof was.lane === 'number'
      ? members.find((each) => each.id === before[was.lane as number].id)?.key
      : was.lane;
  const back: Member = {
    ...was,
    key,
    lane,
    sources: was.sources.filter((entity) => !isTaken(entity)),
  };
  const next = members.findIndex((each) => placeOf(each) > at);
  const place = next < 0 ? members.length : next;
  const all = [...members.slice(0, place), back, ...members.slice(place)];
  return {
    key,
    members: all.map((each) =>
      each.lane === undefined &&
      before[placeOf(each)]?.lane === at &&
      lanesFor(all, each.key).includes(back)
        ? { ...each, lane: key }
        : each,
    ),
  };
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
 * @param removed - The card's own that were taken off, who are offered back as they were instead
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

/** What keeps events of an entry off the card, or their words: an entry's filters and replacement. */
const FILTERS: ReadonlyArray<string> = [
  OWN_WORDS,
  'blocklist',
  'filter_field',
  'filter_match',
  'event_type',
  'days_of_week',
  'starts_after',
  'starts_before',
  'replace_field',
  'replace_pattern',
  'replace_with',
  // An older calendar's own conditions, which its upgrade keeps.
  '_visibility',
];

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

/** A profile's entries of one calendar. */
interface Placement {
  readonly id: string | undefined;
  readonly entries: ReadonlyArray<unknown>;
}

/** Where a card has a calendar: each profile's entries of it, in the card's order. */
function placementsOf(config: Raw, calendar: string): Placement[] {
  const found = new Map<string | undefined, unknown[]>();
  for (const entry of entriesOf(config, 'entities')) {
    if (Profiles.entityOf(entry) !== calendar) continue;
    const id = Profiles.ownerOf(entry);
    found.set(id, [...(found.get(id) ?? []), entry]);
  }
  return [...found].map(([id, entries]) => ({ id, entries }));
}

const isPrivate = (entry: unknown): boolean => settingsOf(entry).private === true;

const filtersOf = (entry: unknown): Raw =>
  Object.fromEntries(
    Object.entries(settingsOf(entry)).filter(
      ([key, value]) => FILTERS.includes(key) && value !== undefined && value !== null,
    ),
  );

/**
 * The placement that shows the least, which one more takes its entries from: the one whose loosest
 * entry has the most filters, then one with a private entry, then the first.
 */
function strictest(placements: ReadonlyArray<Placement>): Placement | undefined {
  const filters = ({ entries }: Placement): number =>
    Math.min(...entries.map((entry) => Object.keys(filtersOf(entry)).length)) +
    (entries.some(isPrivate) ? 0.5 : 0);
  return placements.reduce<Placement | undefined>(
    (best, each) => (best === undefined || filters(each) > filters(best) ? each : best),
    undefined,
  );
}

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

const conditionsOf = (config: Raw, id: string): unknown[] => {
  const { visibility } = Profiles.headOf(config, id);
  if (Array.isArray(visibility)) return visibility as unknown[];
  return visibility === undefined || visibility === null ? [] : [visibility];
};

/** What members were given that only some viewers saw before, and others see now. */
function widenedBy(
  opening: Raw,
  config: Raw,
  members: ReadonlyArray<Member>,
  ids: ReadonlyMap<number, string>,
): Widened[] {
  const before = membersOf(opening);
  return members.flatMap((member) =>
    member.sources.flatMap((source): Widened[] => {
      const holders = before.filter(({ sources }) => sources.includes(source));
      const to = ids.get(member.key)!;
      if (holders.length === 0 || holders.some(({ id }) => id === to)) return [];
      const now = conditionsOf(config, to);
      const isSame = holders.some(({ id }) => {
        const conditions = conditionsOf(opening, id!);
        return conditions.length === 0 || deepEqual(conditions, now);
      });
      return isSame ? [] : [{ key: member.key, source, from: holders[0].id! }];
    }),
  );
}

/**
 * The card with its profiles as the step has them: those taken off gone with all they held, each kept
 * one with its settings, and new ones after them. A calendar or list that changed hands keeps every
 * setting it had. A calendar one more member holds is as private, and as filtered, as where it shows
 * the least: nothing the card kept back shows because it stands somewhere else too.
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
    const least = strictest(like)!;
    const { id: from, entries } = least;
    // Its own entries stay as they are to one another; another's private entry makes all of them so.
    const hidden = like.some((each) => each !== least && each.entries.some(isPrivate));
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
  return {
    config: colored(config, opening, palette),
    ids,
    inherited,
    widened: widenedBy(opening, config, members, ids),
  };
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
