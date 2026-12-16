/**
 * 🚨 A placeholder, to be replaced by the avatar lane (Q2) with its `resolveAvatar`: a profile's
 * avatar as the to-do surfaces draw it ({@link AvatarData}), resolved from the profile and Home
 * Assistant. The card hands the result to `todos.js` through the kit (`RosterPerson.avatar`,
 * `TodoProfile.avatar`).
 *
 * Automatic is the person's picture, else initials; a written avatar is a picture's address, a
 * `person.*`'s picture, an `mdi:` icon, an emoji, or one or two letters; `none` draws nothing.
 */

import type * as Types from '../config/types';
import { type AvatarData, NO_LETTERS_ICON, initialsOf } from '../todos/avatar';

const PICTURE = /^(\/|https?:\/\/|data:image\/)/i;
const PERSON = /^person\.[a-z0-9_]+$/;
const ICON = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

/**
 * A profile's avatar, resolved.
 *
 * @param profile - The profile
 * @param name - Its name as the card shows it
 * @param hass - Home Assistant, for a person's picture
 * @param locale - The card's language, for upper case
 * @returns The avatar, or undefined for `avatar: none`
 */
export function placeholderAvatar(
  profile: Pick<Types.Profile, 'avatar' | 'person' | 'color'>,
  name: string,
  hass?: Pick<Types.Hass, 'states'> | null,
  locale?: string,
): AvatarData | undefined {
  const letters = initialsOf(name, locale);
  const initials: AvatarData['shape'] = letters
    ? { kind: 'initials', letters }
    : { kind: 'icon', icon: NO_LETTERS_ICON };
  const picture = (person: string | undefined) => {
    const src = person && hass?.states?.[person]?.attributes?.entity_picture;
    return typeof src === 'string' && src !== '' ? src : undefined;
  };
  const avatar = profile.avatar;
  let shape: AvatarData['shape'] = initials;
  if (avatar === 'none') return undefined;
  if (avatar === undefined) {
    const src = picture(profile.person);
    if (src) shape = { kind: 'picture', src, letters };
  } else if (PERSON.test(avatar)) {
    const src = picture(avatar);
    if (src) shape = { kind: 'picture', src, letters };
  } else if (PICTURE.test(avatar)) {
    shape = { kind: 'picture', src: avatar, letters };
  } else if (ICON.test(avatar)) {
    shape = { kind: 'icon', icon: avatar };
  } else if (PICTOGRAPH.test(avatar)) {
    shape = { kind: 'emoji', text: avatar };
  } else if (avatar !== 'home-assistant' && avatar.trim() !== '') {
    shape = { kind: 'initials', letters: initialsOf(avatar, locale) || letters || '?' };
  }
  return { shape, ...(profile.color !== undefined && { color: profile.color }), name };
}
