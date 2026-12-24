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
  /** The calendar's own name, told apart from the profile's others. */
  readonly calendar: string;
  /** Whether the profile holds other calendars, so its name alone does not say which. */
  readonly several: boolean;
  /** Whether everything on the card is this owner's, from one calendar (`soleSource`). */
  readonly alone: boolean;
}

/** A face a row draws: its profile's id, and the name it is read by, a linked person's or its own. */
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

/** A card's owners by profile and calendar, `\n` between them, and whether it has one source. */
interface KnownOwners {
  readonly hass: Types.Hass | null | undefined;
  readonly alone: boolean;
  readonly owners: Map<string, EventOwner>;
}

const keyOf = (profile: string | undefined, calendar: string): string =>
  `${profile ?? ''}\n${calendar}`;

/**
 * Each calendar's owner, by configuration, for as long as Home Assistant's object stays: a render
 * asks for every event, and each profile's names are read once.
 */
const known = new WeakMap<Types.Config, KnownOwners>();

/**
 * Every profile's calendars, each with its owner. Two of a profile's calendars named alike are told
 * apart as the filter's menu tells them.
 *
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns The owners
 */
function ownersOn(config: Types.Config, hass: Types.Hass | null | undefined): KnownOwners {
  const kept = known.get(config);
  if (kept !== undefined && kept.hass === hass) return kept;
  const profiles = config._profiles?.profiles;
  const alone = profiles
    ? soleSource(profiles)
    : new Set(config.entities.map((each) => (typeof each === 'string' ? each : each.entity)))
        .size <= 1;
  const owners = new Map<string, EventOwner>();
  for (const profile of profiles ?? []) {
    if (profile.calendars.length === 0) continue;
    const name = Profiles.profileNameOn(profile, config, hass);
    const names = distinctNames(
      profile.calendars.map((entity) => ({ entity, name: calendarName(entity, config, hass) })),
      hass,
    );
    profile.calendars.forEach((entity, at) =>
      owners.set(keyOf(profile.id, entity), {
        id: profile.id,
        name,
        calendar: names[at],
        several: names.length > 1,
        alone,
      }),
    );
  }
  const fresh = { hass, alone, owners };
  known.set(config, fresh);
  return fresh;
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
  const { owners, alone } = ownersOn(config, hass);
  return contributors(event, config).map(({ entity, entry }) => {
    const key = keyOf(entry?._ownerId, entity);
    let owner = owners.get(key);
    if (owner === undefined) {
      const name = calendarName(entity, config, hass);
      owners.set(key, (owner = { name, calendar: name, several: false, alone }));
    }
    return owner;
  });
}

/** An owner's names: its profile's, and its calendar's where the profile holds several. */
const namesOf = ({ name, calendar, several }: EventOwner): string[] =>
  several ? ownerAndSource(name, calendar) : [name];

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

  // What is drawn says it where it repeats nothing, and every owner is named by a face of theirs,
  // one that leaves no calendar to tell, or by a label.
  const drawn = [...faces.map(({ name }): Phrase => ({ words: name, by: 'owner' })), ...said];
  const faced = new Set(faces.map(({ id }) => id));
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
    drawn: named && once(drawn).length === drawn.length,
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
