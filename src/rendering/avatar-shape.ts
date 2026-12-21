/**
 * A profile's avatar resolved to what it draws (backlog item 821), apart from the card's color
 * resolution so the editor can draw a profile's avatar without the card's event code and Day.js
 * (AGENTS.md › The card ships as three bundles). `avatar.ts` re-exports it, the one resolver both
 * use.
 */

import type * as Types from '../config/types';
import {
  type AvatarData,
  type AvatarShape,
  NO_LETTERS_ICON,
  graphemes,
  initialsOf,
} from '../todos/avatar';
import * as EntityIcons from '../utils/entity-icons';
import * as Helpers from '../utils/helpers';
import * as PersonPictures from '../utils/person-pictures';

/** What resolving a profile's avatar reads of it. */
export interface AvatarProfile {
  /** Its name as the card shows it, which its initials come from. */
  readonly name: string;
  /** Its Home Assistant person, whose picture Automatic draws. */
  readonly person?: string;
  /** Its color, resolved to CSS; unset draws the neutral gray disc. */
  readonly color?: string;
  /** `avatar` as written. */
  readonly avatar?: string;
  /** The entity `home-assistant` reads its icon from: its first calendar or list. */
  readonly iconSource?: string;
}

/**
 * Upper case in a locale, falling back to the browser's where it cannot read the locale.
 *
 * @param text - The text
 * @param locale - The card's language
 * @returns The text, upper case
 */
function upper(text: string, locale?: string): string {
  try {
    return text.toLocaleUpperCase(locale);
  } catch {
    return text.toLocaleUpperCase();
  }
}

/** One letter as a reader counts it: a letter with the marks that accent or join it. */
const WRITTEN_LETTER = /^\p{L}[\p{L}\p{M}\u200C\u200D]*$/u;

/**
 * One or two letters written as the avatar, upper case, counted as a reader counts them, so an
 * accent, a vowel sign or a conjunct stays with its letter: `zé` draws "ZÉ" however the é is
 * encoded. Anything else is a name, which draws its initials.
 *
 * @param written - `avatar` as written
 * @param locale - The card's language
 * @returns The letters, or undefined for a name
 */
function writtenLetters(written: string, locale?: string): string | undefined {
  const letters = graphemes(written);
  if (letters.length > 2 || !letters.every((each) => WRITTEN_LETTER.test(each))) return undefined;
  // A letter whose upper case is two, as "ß" is "SS", stays as written, so "ßa" never reads "sa".
  return letters
    .map((each) => {
      const up = upper(each, locale);
      return graphemes(up).length === 1 ? up : each;
    })
    .join('');
}

/**
 * The letters a name draws, or the icon a name with no letter in it takes.
 *
 * @param name - The name
 * @param locale - The card's language
 * @returns The shape
 */
function lettersShape(name: string, locale?: string): AvatarShape {
  const letters = initialsOf(name, locale);
  return letters === '' ? { kind: 'icon', icon: NO_LETTERS_ICON } : { kind: 'initials', letters };
}

/**
 * A person's picture, with the name's initials to fall back on, else the initials alone.
 *
 * @param person - The person's entity id
 * @param name - The profile's name
 * @param hass - Home Assistant
 * @param locale - The card's language
 * @returns The shape
 */
function personShape(
  person: string | undefined,
  name: string,
  hass: Types.Hass | null | undefined,
  locale?: string,
): AvatarShape {
  const src = PersonPictures.personPicture(person, hass);
  const letters = lettersShape(name, locale);
  if (src === undefined) return letters;
  return { kind: 'picture', src, letters: letters.kind === 'initials' ? letters.letters : '' };
}

/**
 * What a profile's avatar draws.
 *
 * @param profile - The profile
 * @param hass - Home Assistant, which holds pictures and icons
 * @param locale - The card's language, for upper case
 * @returns The avatar; undefined for `avatar: none`
 */
export function resolveAvatar(
  profile: AvatarProfile,
  hass?: Types.Hass | null,
  locale?: string,
): AvatarData | undefined {
  const shape = avatarShape(profile, hass, locale);
  if (shape === undefined) return undefined;
  const person = avatarPerson(profile);
  return {
    shape,
    name: profile.name,
    ...(profile.color !== undefined && { color: profile.color }),
    ...(person !== undefined && { person }),
  };
}

/**
 * The person an avatar draws the picture of, or would with one: Automatic's linked person, or a
 * `person.*` written as the avatar.
 *
 * @param profile - The profile's `person` and `avatar` as written
 * @returns The person's entity id, or undefined
 */
export function avatarPerson(
  profile: Pick<AvatarProfile, 'person' | 'avatar'>,
): string | undefined {
  const written = typeof profile.avatar === 'string' ? profile.avatar.trim() : '';
  if (written === '') return profile.person;
  return PersonPictures.isPersonEntityId(written) ? written : undefined;
}

/**
 * The shape a profile's avatar takes.
 *
 * @param profile - The profile
 * @param hass - Home Assistant
 * @param locale - The card's language
 * @returns The shape; undefined for `avatar: none`
 */
function avatarShape(
  profile: AvatarProfile,
  hass: Types.Hass | null | undefined,
  locale?: string,
): AvatarShape | undefined {
  const written = typeof profile.avatar === 'string' ? profile.avatar.trim() : '';
  if (written === '') return personShape(profile.person, profile.name, hass, locale);
  if (written === 'none') return undefined;
  if (PersonPictures.isPersonEntityId(written)) {
    return personShape(written, profile.name, hass, locale);
  }
  if (EntityIcons.isEntityIconSentinel(written)) {
    const icon = EntityIcons.entityIcon(profile.iconSource, hass);
    return icon === undefined ? lettersShape(profile.name, locale) : { kind: 'icon', icon };
  }
  // An inline picture as well, which an older card's `label_type: image` drew and its migrate
  // moves to the avatar (`config/migrate.ts` › PICTURE); a label reads it as words.
  const type = /^data:image\//i.test(written) ? 'image' : Helpers.getLabelType(written);
  if (type === 'icon') return { kind: 'icon', icon: written };
  if (type === 'image') {
    const letters = lettersShape(profile.name, locale);
    return {
      kind: 'picture',
      src: written,
      letters: letters.kind === 'initials' ? letters.letters : '',
    };
  }
  if (Helpers.isGlyphLabel(written)) return { kind: 'emoji', text: written };
  const letters = writtenLetters(written, locale);
  return letters === undefined ? lettersShape(written, locale) : { kind: 'initials', letters };
}
