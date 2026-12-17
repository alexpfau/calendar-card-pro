/**
 * A profile's avatar, resolved by the card (backlog item 821): what `avatar` as written draws,
 * read against Home Assistant at render time, so a new picture or icon there shows on its next
 * state update. The shape and its markup are shared with `todos.js` (`todos/avatar.ts`); the card
 * hands it the resolved {@link AvatarData}.
 *
 * - **Automatic** (unset): the linked Home Assistant person's picture, else the name's initials.
 * - `none`: no avatar at all.
 * - `person.*`: that person's picture, else the name's initials.
 * - `home-assistant`: the icon Home Assistant holds for the profile's first calendar or list.
 * - A picture's address, an `mdi:` icon or an emoji: drawn as written.
 * - One or two letters: drawn as written, upper case. Longer text draws its initials.
 */

import { type TemplateResult, html } from 'lit';

import { renderPicture } from './picture';
import * as Profiles from '../config/profiles';
import type * as Types from '../config/types';
import {
  type AvatarData,
  type AvatarOptions,
  type AvatarShape,
  type AvatarTags,
  NO_LETTERS_ICON,
  initialsOf,
  renderAvatar,
} from '../todos/avatar';
import * as EntityIcons from '../utils/entity-icons';
import * as EventUtils from '../utils/events';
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

/** At most this many letters are drawn as written rather than as a name's initials. */
const WRITTEN_LETTERS = /^\p{L}{1,2}$/u;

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
  return {
    shape,
    name: profile.name,
    ...(profile.color !== undefined && { color: profile.color }),
  };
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
  if (WRITTEN_LETTERS.test(written)) {
    return { kind: 'initials', letters: upper(written, locale) };
  }
  return lettersShape(written, locale);
}

/**
 * A profile's color as its avatar draws it: as written, a template or `home-assistant` resolved;
 * unset, none, which draws the neutral gray disc.
 *
 * @param profile - The profile
 * @param config - The card's configuration
 * @param hass - Home Assistant
 * @returns The color, or undefined
 */
export function profileColor(
  profile: Types.Profile,
  config: Types.Config,
  hass?: Types.Hass | null,
): string | undefined {
  if (profile.color === undefined) return undefined;
  const from = config._profiles?.firstSource[profile.id] ?? '';
  return EventUtils.getEntryAccentColor(
    { entity: from, accent_color: profile.color, _lookFrom: from },
    config,
    undefined,
    hass,
  );
}

/**
 * A profile's avatar, resolved against Home Assistant now.
 *
 * @param profile - The profile
 * @param config - The card's configuration, for its name and its first source
 * @param hass - Home Assistant
 * @param locale - The card's language
 * @param name - Its name as the caller already read it, so Home Assistant is not read twice
 * @returns The avatar, or undefined for `avatar: none`
 */
export function profileAvatar(
  profile: Types.Profile,
  config: Types.Config,
  hass?: Types.Hass | null,
  locale?: string,
  name?: string,
): AvatarData | undefined {
  const color = profileColor(profile, config, hass);
  const data = resolveAvatar(
    {
      name: name ?? Profiles.profileNameOn(profile, config, hass),
      ...(profile.person !== undefined && { person: profile.person }),
      ...(color !== undefined && { color }),
      ...(profile.avatar !== undefined && { avatar: profile.avatar }),
      iconSource: config._profiles?.firstSource[profile.id],
    },
    hass,
    locale,
  );
  // A person's picture is named for the person, as a picture label's words were.
  const person =
    data?.shape.kind === 'picture' &&
    (PersonPictures.isPersonEntityId(profile.avatar ?? '') ? profile.avatar : profile.person);
  const spoken = person ? hass?.states?.[person]?.attributes?.friendly_name : undefined;
  return data && typeof spoken === 'string' && spoken !== '' ? { ...data, name: spoken } : data;
}

/**
 * The profile a calendar entry or a list sits under.
 *
 * @param id - The profile's id
 * @param config - The card's configuration
 * @returns The profile, or undefined
 */
export function profileById(
  id: string | undefined,
  config: Types.Config,
): Types.Profile | undefined {
  if (id === undefined) return undefined;
  return config._profiles?.profiles.find((profile) => profile.id === id);
}

/**
 * The avatar ahead of a calendar entry's events: its profile's, unless the entry turns it off with
 * `show_avatar: false` (backlog item 821).
 *
 * @param entry - The entry that admitted the event, as the card stamped it
 * @param config - The card's configuration
 * @param hass - Home Assistant
 * @param locale - The card's language
 * @returns The avatar, and its `avatar_size` where the profile writes one; or undefined
 */
export function entryAvatar(
  entry: Types.EntityConfig | undefined,
  config: Types.Config,
  hass?: Types.Hass | null,
  locale?: string,
): { readonly data: AvatarData; readonly size?: string } | undefined {
  if (entry === undefined || entry.show_avatar === false) return undefined;
  const profile = profileById(entry._ownerId, config);
  const data = profile && profileAvatar(profile, config, hass, locale);
  if (data === undefined) return undefined;
  return { data, ...(profile!.avatar_size !== undefined && { size: profile!.avatar_size }) };
}

/** The card's own tags an avatar is drawn with. */
const CARD_TAGS: AvatarTags = { html, picture: renderPicture };

/**
 * An avatar as the card draws it (`todos/avatar.ts` › `renderAvatar`), with the card's Lit and its
 * one picture template.
 *
 * @param data - The avatar
 * @param options - How this surface draws it
 * @returns The avatar
 */
export function drawAvatar(data: AvatarData, options?: AvatarOptions): TemplateResult {
  return renderAvatar(CARD_TAGS, data, options);
}
