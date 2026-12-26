/**
 * Whose an event is, in words, and which part of its row says so (backlog item 783).
 *
 * Every event's accessible name carries whose it is, whatever its row draws: its calendar's
 * profile, and the calendar too where the profile holds several, for each calendar of a merged
 * duplicate. It is said once, and decided in one place, {@link announce}: the names an event is
 * announced with, and whether the faces and labels its row draws say exactly those. Where they do,
 * they are left to; where they do not, text nothing shows says all of it, and faces and labels are
 * decoration. Nothing is said by halves, so nothing is read twice or out of order.
 *
 * An icon, or a picture of no person, says nothing. A rule's label is a style, not the owner: it
 * stands in for the owner only where it is the owner's name, letter for letter.
 *
 * On a card of one calendar alone the name would be the same on every event and tell nobody
 * anything, so it is said only where the row draws the owner's face.
 */

import { calendarName, distinctNames } from './calendar-names';
import * as EventUtils from './events';
import { resolveLabelType } from './helpers';
import * as Profiles from '../config/profiles';
import type * as Types from '../config/types';
import { soleSource } from '../todos/avatar';
import { ownerAndSource, sameName, saysName } from '../todos/names';

/** One profile, or one calendar under no profile, an event comes from. */
export interface EventOwner {
  /** The profile's id; absent for a calendar under none. */
  readonly id?: string;
  /** The profile's name, or the calendar's where it is under none. */
  readonly name: string;
  /** The calendar's own name, told apart from the profile's others; read when it is asked for. */
  readonly calendar: string;
  /** Whether the profile holds other calendars, so its name alone does not say which. */
  readonly several: boolean;
  /** Whether everything on the card is this owner's, from one calendar (`soleSource`). */
  readonly alone: boolean;
}

/** A face a row draws: its profile's id, and the name it is read by. */
export interface DrawnFace {
  readonly id: string;
  readonly name: string;
}

/** What an event is announced with. */
export interface Announcement {
  /** Whose it is, then what its labels say beyond that, each once. */
  readonly names: string[];
  /** Whether the faces and labels drawn say exactly that, so nothing has to say it for them. */
  readonly drawn: boolean;
}

/** Something that could be said: an owner's name, a label's words, or those a rule chose. */
interface Phrase {
  readonly words: string;
  readonly by: 'owner' | 'label' | 'rule';
}

/** Whether a phrase makes another unnecessary. An owner is never lost in another's longer name. */
const covers = (phrase: Phrase, other: Phrase): boolean =>
  phrase.by === 'rule' || (phrase.by === 'owner' && other.by === 'owner')
    ? sameName(phrase.words, other.words)
    : saysName(phrase.words, other.words);

/**
 * Phrases without those another one says, the first of two that say each other kept.
 *
 * @param phrases - The phrases, in order
 * @returns The ones to say, in order
 */
function once(phrases: ReadonlyArray<Phrase>): Phrase[] {
  return phrases.filter(
    (phrase, at) =>
      phrase.words.trim() !== '' &&
      !phrases.some(
        (other, index) =>
          index !== at && covers(other, phrase) && (index < at || !covers(phrase, other)),
      ),
  );
}

/** The calendars an event's row stands for: every one a merge collapsed, else its own. */
function contributors(
  event: Types.CalendarEventData,
  config: Types.Config,
): Array<{ readonly entity: string; readonly entry?: Types.EntityConfig }> {
  if (event._mergedFrom && event._mergedFrom.length > 1) {
    return event._mergedFrom.map(({ entityId, config: entry }) => ({ entity: entityId, entry }));
  }
  const entity = event._entityId;
  if (!entity) return [];
  const listed =
    event._matchedConfig ??
    config.entities.find(
      (entry): entry is Types.EntityConfig => typeof entry !== 'string' && entry.entity === entity,
    );
  return [{ entity, entry: listed }];
}

/** A card's owners as they are asked for, by profile and calendar, and what they were read from. */
interface KnownOwners {
  readonly hass: Types.Hass | null | undefined;
  readonly profiles: ReadonlyArray<Types.Profile> | undefined;
  readonly lists: unknown;
  /** Whether everything on the card comes from one calendar or list. */
  readonly alone: boolean;
  readonly owners: Map<string, EventOwner>;
}

const keyOf = (profile: string | undefined, calendar: string): string =>
  `${profile ?? ''}\n${calendar}`;

/**
 * What is known of a card's owners, for as long as Home Assistant's object stays: a render asks for
 * every event. By its calendars rather than its configuration, since each view reads a
 * configuration of its own that shares them, and its profiles and lists.
 */
const known = new WeakMap<Types.Config['entities'], KnownOwners>();

/**
 * What is known of a card's owners, empty where anything they are read from has changed.
 *
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The owners read so far
 */
function knownOwners(config: Types.Config, hass: Types.Hass | null | undefined): KnownOwners {
  const profiles = config._profiles?.profiles;
  const lists = config.todo_lists;
  const kept = known.get(config.entities);
  if (
    kept !== undefined &&
    kept.hass === hass &&
    kept.profiles === profiles &&
    kept.lists === lists
  ) {
    return kept;
  }
  const alone = profiles
    ? soleSource(profiles)
    : new Set(config.entities.map((each) => (typeof each === 'string' ? each : each.entity)))
        .size <= 1;
  const fresh = { hass, profiles, lists, alone, owners: new Map<string, EventOwner>() };
  known.set(config.entities, fresh);
  return fresh;
}

/**
 * One calendar's owner. A profile is read when one of its calendars is first asked for, all of
 * them at once, and its calendars' names only once one is said: two named alike are told apart as
 * the filter's menu tells them.
 *
 * @param entity - The calendar
 * @param ownerId - The profile its entry sits under, if any
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The owner
 */
function ownerOf(
  entity: string,
  ownerId: string | undefined,
  config: Types.Config,
  hass: Types.Hass | null | undefined,
): EventOwner {
  const { owners, profiles, alone } = knownOwners(config, hass);
  const key = keyOf(ownerId, entity);
  const kept = owners.get(key);
  if (kept !== undefined) return kept;
  const profile =
    ownerId === undefined
      ? undefined
      : profiles?.find(({ id, calendars }) => id === ownerId && calendars.includes(entity));
  if (profile === undefined) {
    const name = calendarName(entity, config, hass);
    const owner = { name, calendar: name, several: false, alone };
    owners.set(key, owner);
    return owner;
  }
  const name = Profiles.profileNameOn(profile, config, hass);
  let names: string[] | undefined;
  profile.calendars.forEach((calendar, at) =>
    owners.set(keyOf(profile.id, calendar), {
      id: profile.id,
      name,
      get calendar() {
        names ??= distinctNames(
          profile.calendars.map((each) => ({
            entity: each,
            name: calendarName(each, config, hass),
          })),
          hass,
        );
        return names[at];
      },
      several: profile.calendars.length > 1,
      alone,
    }),
  );
  return owners.get(key)!;
}

/**
 * Whose an event is: each profile whose calendar holds it, its own calendar's first.
 *
 * @param event - The event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The owners; none for the notice of an empty day, which is nobody's
 */
export function eventOwners(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): EventOwner[] {
  if (event._isEmptyDay) return [];
  return contributors(event, config).map(({ entity, entry }) =>
    ownerOf(entity, entry?._ownerId, config, hass),
  );
}

/** An owner's names: its profile's, and its calendar's where the profile holds several. */
const namesOf = (owner: EventOwner): string[] =>
  owner.several ? ownerAndSource(owner.name, owner.calendar) : [owner.name];

/** Whose something on a day is, as the day's name says it. */
export interface HeldBy {
  /** Its owner's name, or several owners'; '' where that goes without saying. */
  readonly owner: string;
  /** Its calendar or list, where the owner's name doesn't say which. */
  readonly source: string;
}

/** One thing a day holds. */
export interface HeldItem extends HeldBy {
  readonly title: string;
}

/**
 * Whose an event is, for its day's name.
 *
 * @param event - The event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @param separator - What stands between two names
 * @returns Its owner, and its calendar where the owner has several
 */
export function heldBy(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass: Types.Hass | null | undefined,
  separator: string,
): HeldBy {
  const owners = eventOwners(event, config, hass).filter(({ alone }) => !alone);
  const names = once(owners.map(({ name }) => ({ words: name, by: 'owner' })));
  const [own] = owners;
  return {
    owner: names.map(({ words }) => words).join(separator),
    source: owners.length === 1 && own.several ? own.calendar : '',
  };
}

/**
 * What a day holds, in the words of its name: each owner once with all that is theirs, by calendar
 * and list where there are several.
 *
 * @param items - The day's items, in the order its list has them
 * @param separator - What stands between two of them
 * @returns "Anna: Dentist, Call, Groceries: Milk, Family: Dinner"
 */
export function sayHeld(items: ReadonlyArray<HeldItem>, separator: string): string {
  const owners = new Map<string, Map<string, string[]>>();
  for (const { owner, source, title } of items) {
    const sources = owners.get(owner) ?? new Map<string, string[]>();
    owners.set(owner, sources);
    const titles = sources.get(source) ?? [];
    sources.set(source, titles);
    if (title.trim()) titles.push(title);
  }
  return [...owners]
    .flatMap(([owner, sources]) =>
      // What needs no source comes first, right after its owner.
      [...sources]
        .sort(([a], [b]) => Number(a !== '') - Number(b !== ''))
        .map(([source, titles], at) => {
          const names = !source ? [owner] : at > 0 ? [source] : ownerAndSource(owner, source);
          const whose = names.filter(Boolean).join(separator);
          return [whose, titles.join(separator)].filter(Boolean).join(': ');
        }),
    )
    .filter(Boolean)
    .join(separator);
}

/**
 * What labels say aloud: a text or a tag its words, a person's picture the person's name, and any
 * other icon or picture nothing.
 */
function labelPhrases(
  event: Types.CalendarEventData,
  labels: ReadonlyArray<Types.ResolvedLabel>,
): Phrase[] {
  return labels.flatMap(({ value, type, alt, entityId }): Phrase[] => {
    const shape = resolveLabelType(value, type);
    const words =
      shape === 'text' || shape === 'tag' ? value : shape === 'image' ? (alt ?? '') : '';
    if (words.trim() === '') return [];
    const entry =
      event._mergedFrom?.find((each) => each.entityId === entityId)?.config ?? event._matchedConfig;
    return [{ words, by: entry?._matchedRule?.label !== undefined ? 'rule' : 'label' }];
  });
}

/**
 * What an event is announced with, and whether what its row draws says it: the one place that
 * decides which part of a row says a name.
 *
 * @param event - The event
 * @param owners - Whose it is
 * @param labels - The labels its row draws, or would with `show_labels` on
 * @param faces - The faces its row draws
 * @param marked - Whether an icon or a picture of no person counts as its owner's mark, so the
 *   owner is named for it on a card of one calendar too
 * @returns The names, and whether they are drawn
 */
export function announce(
  event: Types.CalendarEventData,
  owners: ReadonlyArray<EventOwner>,
  labels: ReadonlyArray<Types.ResolvedLabel>,
  faces: ReadonlyArray<DrawnFace> = [],
  marked = false,
): Announcement {
  const said = labelPhrases(event, labels);
  const shown =
    faces.length > 0 ||
    (marked &&
      labels.some(({ value, type, alt }) => {
        const shape = resolveLabelType(value, type);
        return shape === 'icon' || (shape === 'image' && !alt?.trim());
      }));
  const own = owners
    .filter(({ alone }) => !alone || shown)
    .flatMap(namesOf)
    .map((words): Phrase => ({ words, by: 'owner' }));
  const names = once([...own, ...said]);

  // What is drawn says it where it repeats nothing, every face is read by its owner's name, and
  // every owner is named by a face, one that leaves no calendar to tell, or by a label.
  const drawn = [...faces.map(({ name }): Phrase => ({ words: name, by: 'owner' })), ...said];
  const faced = new Set(
    faces
      .filter(({ id, name }) => owners.some((each) => each.id === id && sameName(each.name, name)))
      .map(({ id }) => id),
  );
  const named = owners.every(
    (owner) =>
      (owner.alone && !shown) ||
      (owner.id !== undefined &&
        faced.has(owner.id) &&
        namesOf(owner).every((name) => sameName(name, owner.name))) ||
      namesOf(owner).every((words) => said.some((each) => covers(each, { words, by: 'owner' }))),
  );
  return {
    names: names.map(({ words }) => words),
    drawn: named && faces.every(({ id }) => faced.has(id)) && once(drawn).length === drawn.length,
  };
}

/**
 * Whose an event is where its calendars are named first, as a search result names them: each
 * calendar's name, then each profile's they do not say, every name once.
 *
 * @param owners - Whose it is
 * @returns The names
 */
export function calendarsThenOwners(owners: ReadonlyArray<EventOwner>): string[] {
  const calendars = owners.map(({ calendar }) => calendar);
  const profiles = owners
    .filter(({ alone, name, calendar }) => !alone && !saysName(calendar, name))
    .map(({ name }) => name);
  return once([...calendars, ...profiles].map((words) => ({ words, by: 'owner' }))).map(
    ({ words }) => words,
  );
}

/**
 * The labels a row would draw, whether or not `show_labels` lets it.
 *
 * @param event - The row's event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The row's resolved labels, empty where it has none
 */
export function drawableLabels(
  event: Types.CalendarEventData,
  config: Types.Config,
  hass?: Types.Hass | null,
): Types.ResolvedLabel[] {
  const merged = EventUtils.resolveMergedLabels(event, config, hass);
  if (merged) return merged;
  return EventUtils.resolveEntityLabel(event._entityId, config, event, hass)
    ? EventUtils.resolveLabelParts(event._entityId, config, event, hass)
    : [];
}
