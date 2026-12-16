/**
 * 🚨 A bridge, to be deleted by the avatar lane (Q2) once its avatar renderer draws a profile's
 * avatar ahead of titles. Until then, a profile's avatar leads its calendars' and lists' titles
 * through today's label renderer: {@link avatarLabel} turns the avatar into one label part, which
 * the projection stamps on each entry (`_avatarLabel`) and which `utils/events.ts` ›
 * `getEntityLabel` puts ahead of the entry's own label ({@link prefixAvatar}). A list's look takes
 * the same part ahead of its own label.
 *
 * Only what that renderer can already draw is bridged: a picture's address, a `person.*` (and an
 * Automatic avatar with a person, which is that person), an `mdi:` icon, an emoji, and one or two
 * letters written as the avatar, drawn as text. Automatic initials and `home-assistant` wait for
 * the avatar renderer, and nothing is bridged where the child forces a `label_type`, which would
 * read the avatar part in that shape too.
 *
 * Types only: the editor imports this through `config/profiles.ts`.
 */

import type * as Types from './types';

/** A picture's address, as `utils/helpers.ts` reads one. */
const PICTURE = /^(\/|https?:\/\/|data:image\/)/i;

/** An `mdi:` style icon. */
const ICON = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/;

/** A Home Assistant person. */
const PERSON = /^person\.[a-z0-9_]+$/;

/** A pictograph: what an emoji avatar holds. */
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

/**
 * The profile's avatar as one label part, where today's label renderer can draw it.
 *
 * @param profile - The profile
 * @param ownLabelType - The child's own `label_type` as written
 * @returns The part, or undefined
 */
export function avatarLabel(
  profile: Pick<Types.Profile, 'avatar' | 'person'>,
  ownLabelType?: unknown,
): string | undefined {
  if (ownLabelType !== undefined) return undefined;
  const avatar = profile.avatar;
  if (avatar === undefined) return profile.person;
  if (avatar === 'none' || avatar === 'home-assistant') return undefined;
  if (PICTURE.test(avatar) || PERSON.test(avatar) || ICON.test(avatar)) return avatar;
  // One or two letters draw as text until the avatar renderer draws them in a circle.
  return PICTOGRAPH.test(avatar) || [...avatar].length <= 2 ? avatar : undefined;
}

/**
 * An entry's label with its profile's avatar ahead of it, where the projection bridged one.
 *
 * @param entry - A calendar entry, as the card reads it
 * @returns The label to draw, as `label` is written
 */
export function prefixAvatar(
  entry: Pick<Types.EntityConfig, 'label' | '_avatarLabel'>,
): Types.EntityConfig['label'] {
  const prefix = entry._avatarLabel;
  if (prefix === undefined) return entry.label;
  const own = entry.label;
  if (own === undefined || (Array.isArray(own) && own.length === 0)) return prefix;
  return [prefix, ...(Array.isArray(own) ? own : [own])];
}
