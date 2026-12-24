/**
 * Whose an event is, in words (backlog item 783), and the words a calendar label stands for as a
 * screen reader says them.
 *
 * Every event's accessible name carries whose it is, whatever its row draws: its calendar's
 * profile, and the calendar too where the profile holds several, for each calendar of a merged
 * duplicate. A face or a label that says a name already is left to say it, so nothing is read
 * twice. An icon or a picture of no person says nothing, and a rule's label is a style, not the
 * owner: it stands in for the owner only where it is the owner's name, letter for letter.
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
  /** The calendar's own name, where the profile holds several and it is not the profile's. */
  readonly calendar?: string;
  /** Whether everything on the card is this owner's, from one calendar (`soleSource`). */
  readonly alone?: boolean;
}

/** A word a row says of its labels, and whether a rule chose it. */
export interface LabelWord {
  readonly word: string;
  readonly byRule: boolean;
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

/**
 * One calendar's owner on a card.
 *
 * @param entity - The calendar
 * @param entry - The entry that admitted its event
 * @param config - Card configuration
 * @param hass - Home Assistant instance
 * @returns Its profile, or the calendar itself under none
 */
function ownerOf(
  entity: string,
  entry: Types.EntityConfig | undefined,
  config: Types.Config,
  hass?: Types.Hass | null,
): EventOwner {
  const profiles = config._profiles?.profiles;
  const alone = profiles
    ? soleSource(profiles)
    : new Set(config.entities.map((each) => (typeof each === 'string' ? each : each.entity)))
        .size <= 1;
  const only = alone && { alone };
  const profile = profiles?.find((each) => each.id === entry?._ownerId);
  if (profile === undefined) return { name: calendarName(entity, config, hass), ...only };
  const name = Profiles.profileNameOn(profile, config, hass);
  if (profile.calendars.length < 2) return { id: profile.id, name, ...only };
  // Two of its calendars named alike are told apart as the filter's menu tells them.
  const names = distinctNames(
    profile.calendars.map((each) => ({ entity: each, name: calendarName(each, config, hass) })),
    hass,
  );
  const calendar = names[profile.calendars.indexOf(entity)] ?? calendarName(entity, config, hass);
  return { id: profile.id, name, ...(!sameName(calendar, name) && { calendar }) };
}

/**
 * Each calendar's owner, by configuration, for as long as Home Assistant's object stays: a render
 * asks for every event, and Home Assistant is read once for each calendar.
 */
const known = new WeakMap<
  Types.Config,
  { readonly hass: Types.Hass | null | undefined; readonly owners: Map<string, EventOwner> }
>();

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
  let memo = known.get(config);
  if (memo === undefined || memo.hass !== hass)
    known.set(config, (memo = { hass, owners: new Map() }));
  const { owners } = memo;
  return contributors(event, config).map(({ entity, entry }) => {
    const key = `${entry?._ownerId ?? ''}\n${entity}`;
    let owner = owners.get(key);
    if (owner === undefined) owners.set(key, (owner = ownerOf(entity, entry, config, hass)));
    return owner;
  });
}

/**
 * The names of an event's owners that nothing else of its row says, each once.
 *
 * @param owners - Whose it is
 * @param words - What its labels say
 * @param faces - The profiles whose faces say their names
 * @param faced - Whether the row draws a face that is left silent, so its name is said here
 * @returns The names, in order
 */
export function unsaidOwners(
  owners: ReadonlyArray<EventOwner>,
  words: ReadonlyArray<LabelWord>,
  faces: ReadonlySet<string> = new Set(),
  faced = false,
): string[] {
  const names = owners.flatMap(({ id, name, calendar, alone }) => {
    if (id !== undefined && faces.has(id)) return calendar === undefined ? [] : [calendar];
    if (calendar !== undefined) return ownerAndSource(name, calendar);
    return alone && !faced ? [] : [name];
  });
  return names.filter(
    (name, at) =>
      name.trim() !== '' &&
      names.findIndex((each) => sameName(each, name)) === at &&
      !words.some(({ word, byRule }) => (byRule ? sameName(word, name) : saysName(word, name))),
  );
}

/**
 * What labels say aloud: a text or a tag its words, a person's picture the person's name, and any
 * other icon or picture nothing.
 *
 * @param event - The row's event
 * @param labels - The resolved labels
 * @returns One entry per label that says something, each word once
 */
export function labelWords(
  event: Types.CalendarEventData,
  labels: ReadonlyArray<Types.ResolvedLabel>,
): LabelWord[] {
  const said = labels.flatMap(({ value, type, alt, entityId }): LabelWord[] => {
    const shape = resolveLabelType(value, type);
    const word = shape === 'text' || shape === 'tag' ? value : shape === 'image' ? (alt ?? '') : '';
    if (word.trim() === '') return [];
    const entry =
      event._mergedFrom?.find((each) => each.entityId === entityId)?.config ?? event._matchedConfig;
    return [{ word, byRule: entry?._matchedRule?.label !== undefined }];
  });
  return said.filter(({ word }, at) => said.findIndex((each) => each.word === word) === at);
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

/**
 * Every name an event is announced with where nothing its row draws is read: its owners', then what
 * its labels say beyond them. A label that is an icon, or a picture of no person, says nothing of
 * its own and stands for its calendar, so its owner is named for it on any card.
 *
 * @param event - The row's event
 * @param owners - Whose it is
 * @param labels - The labels its row draws, or would with `show_labels` on
 * @param faced - Whether its row draws a face
 * @returns The names, each once
 */
export function everyName(
  event: Types.CalendarEventData,
  owners: ReadonlyArray<EventOwner>,
  labels: ReadonlyArray<Types.ResolvedLabel>,
  faced = false,
): string[] {
  const words = labelWords(event, labels);
  const stands = labels.some(({ value, type, alt }) => {
    const shape = resolveLabelType(value, type);
    return shape === 'icon' || (shape === 'image' && !alt?.trim());
  });
  const names = unsaidOwners(owners, words, undefined, faced || stands);
  const more = words.map(({ word }) => word);
  return [...names, ...more.filter((word) => !names.some((name) => saysName(name, word)))];
}
