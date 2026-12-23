/**
 * The Add dialog's model (backlog item 821, DESIGN §8, RD6 A1–A7): a profile first, its name,
 * Home Assistant person, avatar and color, then any number of calendars and lists, or none.
 *
 * - **Typed text is the name.** Home Assistant's people, calendars and lists whose names start a
 *   word with it are offered under it, one press each ({@link offersFor}); none replaces it.
 * - **A blank name and a pick fill it**: the first person's, else the first calendar's or list's,
 *   so one plain calendar is still pick and Add ({@link nameOf}).
 * - **What the card holds already says so.** A name another profile shows offers Open Anna in
 *   place of a second Anna ({@link nameHolder}). A calendar on the card can be added again under
 *   another profile (Anna Work). A list sits once on a card, so one on it offers Move Here, and
 *   Add moves it ({@link listHolder}).
 *
 * DOM-free: nothing here draws or writes. `element.ts` draws the dialog and writes
 * {@link toNewProfile} as one undo step.
 */

import * as Profiles from './profiles';
import { slugId } from '../../config/profiles';
import type * as Types from '../../config/types';
import { isTodoListId } from '../../todos/id';

type Raw = Readonly<Record<string, unknown>>;
type States = Pick<Types.Hass, 'states'> | null | undefined;

/** What the Add dialog holds while it is open. */
export interface Draft {
  /** The `data-focus` key of the button that opened it, which focus goes back to. */
  readonly opener: string;
  /** The name as typed. */
  readonly name: string;
  /** A `person.*` id. */
  readonly person?: string;
  /** The color picked; unset is Automatic, the color {@link toNewProfile} is handed. */
  readonly color?: string;
  /** The avatar as `avatar` writes it; unset is Automatic (`profiles.ts` › `avatarFor`). */
  readonly avatar?: string;
  /** Calendars and lists picked, by entity id, in the order picked. */
  readonly sources: ReadonlyArray<string>;
}

/**
 * A fresh draft.
 *
 * @param opener - The button that opened it
 * @param sources - The calendars and lists it starts with
 * @returns The draft
 */
export function fresh(opener: string, sources: ReadonlyArray<string> = []): Draft {
  return { opener, name: '', sources };
}

/** A Home Assistant entity's name, else its id. */
function friendly(entity: string, hass: States): string {
  const name = hass?.states?.[entity]?.attributes?.friendly_name;
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : entity;
}

/**
 * The name Add writes: as typed, else the person's, else the first calendar's or list's. Empty
 * where none of them gives one.
 *
 * @param draft - The draft
 * @param hass - Home Assistant
 * @returns The name
 */
export function nameOf(draft: Draft, hass: States): string {
  const typed = draft.name.trim();
  if (typed !== '') return typed;
  if (draft.person !== undefined) return friendly(draft.person, hass);
  const first = draft.sources[0];
  return first === undefined ? '' : friendly(first, hass);
}

/**
 * Whether Add has something to add: a name, typed or given by what was picked.
 *
 * @param draft - The draft
 * @param hass - Home Assistant
 * @returns True where Add is enabled
 */
export function canAdd(draft: Draft, hass: States): boolean {
  return nameOf(draft, hass) !== '';
}

/**
 * The profile already showing the name Add would write, case folded: Add offers Open Anna in
 * place of a second Anna.
 *
 * @param draft - The draft
 * @param config - The working form
 * @param hass - Home Assistant
 * @returns The profile, or undefined
 */
export function nameHolder(draft: Draft, config: Raw, hass: States): Types.Profile | undefined {
  return Profiles.holderOfName(config, nameOf(draft, hass), hass);
}

/**
 * The profile a picked list sits under already, which Add moves it from.
 *
 * @param config - The working form
 * @param entity - The list's entity id
 * @returns The profile, or undefined for a list not on the card
 */
export function listHolder(config: Raw, entity: string): Types.Profile | undefined {
  return isTodoListId(entity) ? Profiles.holderOfList(config, entity) : undefined;
}

/** One press under the name: a person to link, or a calendar or list to add. */
export interface Offer {
  readonly entity: string;
  readonly kind: 'person' | 'calendar' | 'list';
  readonly name: string;
  readonly ambiguous: boolean;
}

function offerNameKey(kind: Offer['kind'], name: string): string {
  return `${kind}:${name.toLocaleLowerCase().replace(/\s+/g, ' ')}`;
}

/** Whether a name has a word starting with the text typed, case folded. */
function startsAWord(name: string, typed: string): boolean {
  const folded = name.toLocaleLowerCase();
  const query = typed.toLocaleLowerCase();
  return folded.split(/[\s·&\-/_.,]+/u).some((word) => word !== '' && word.startsWith(query));
}

/** At most this many offers are drawn. */
export const MAX_OFFERS = 4;

/**
 * Home Assistant's people, calendars and lists a word of whose name starts with the name typed:
 * offers, one press each, under the name. Nothing already picked or linked is offered, and no
 * list another profile holds (it shows Move Here once picked instead). A same-kind name clash
 * counts even when the other match falls beyond the offer limit.
 *
 * @param draft - The draft
 * @param config - The working form
 * @param hass - Home Assistant
 * @returns The offers, people first, then calendars, then lists, each in Home Assistant's order
 */
export function offersFor(draft: Draft, config: Raw, hass: States): Offer[] {
  const typed = draft.name.trim();
  if (typed.length < 2 || hass?.states === undefined) return [];
  const offers: Array<Omit<Offer, 'ambiguous'>> = [];
  const nameCounts = new Map<string, number>();
  const domains: ReadonlyArray<readonly [string, Offer['kind']]> = [
    ['person.', 'person'],
    ['calendar.', 'calendar'],
    ['todo.', 'list'],
  ];
  for (const [prefix, kind] of domains) {
    for (const entity of Object.keys(hass.states)) {
      if (!entity.startsWith(prefix)) continue;
      if (draft.sources.includes(entity) || draft.person === entity) continue;
      // A list stands under one profile at most, so one already held is not offered again.
      if (prefix === 'todo.' && listHolder(config, entity) !== undefined) continue;
      const name = friendly(entity, hass);
      if (!startsAWord(name, typed)) continue;
      offers.push({ entity, kind, name });
      const key = offerNameKey(kind, name);
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
    }
  }
  return offers.slice(0, MAX_OFFERS).map((offer) => ({
    ...offer,
    ambiguous: (nameCounts.get(offerNameKey(offer.kind, offer.name)) ?? 0) > 1,
  }));
}

/**
 * The draft with an offer taken: a person linked, or a calendar or list picked.
 *
 * @param draft - The draft
 * @param offer - The offer
 * @returns The draft
 */
export function take(draft: Draft, offer: Offer): Draft {
  if (offer.kind === 'person') return { ...draft, person: offer.entity };
  return draft.sources.includes(offer.entity)
    ? draft
    : { ...draft, sources: [...draft.sources, offer.entity] };
}

/**
 * The draft with every offer taken: "Use All Three".
 *
 * @param draft - The draft
 * @param offers - The offers
 * @returns The draft
 */
export function takeAll(draft: Draft, offers: ReadonlyArray<Offer>): Draft {
  return offers.reduce(take, draft);
}

/**
 * The profile Add writes: its name only where typed (so an unnamed one keeps reading Home
 * Assistant's live name), its person and color, its calendars each a new entry, and its lists,
 * one already on the card moved here. Automatic writes the color it picks (DESIGN A21); the
 * calendars and lists write none, so they draw in the profile's.
 *
 * @param draft - The draft
 * @param mint - Makes a key for each calendar entry
 * @param hass - Home Assistant, for the name it shows
 * @param automatic - The color Automatic picks (`colors.ts` › `mostDistinctSwatch`)
 * @returns The profile
 */
export function toNewProfile(
  draft: Draft,
  mint: () => number,
  hass: States,
  automatic?: string,
): Profiles.NewProfile {
  const name = draft.name.trim();
  const shown = nameOf(draft, hass);
  const color = draft.color ?? automatic;
  return {
    head: {
      // The id from the name it shows, written once (§2), though the name itself may stay unset.
      ...(shown !== '' && { id: slugId(shown) }),
      ...(name !== '' && { name }),
      ...(draft.person !== undefined && { person: draft.person }),
      ...(color !== undefined && { color }),
      ...(draft.avatar !== undefined && { avatar: draft.avatar }),
    },
    calendars: draft.sources
      .filter((entity) => !isTodoListId(entity))
      .map((entity) => ({ entity, key: mint() })),
    lists: draft.sources.filter((entity) => isTodoListId(entity)),
  };
}
