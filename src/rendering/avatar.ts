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

import { resolveAvatar } from './avatar-shape';
import { renderPicture } from './picture';
import * as Profiles from '../config/profiles';
import type * as Types from '../config/types';
import {
  type AvatarData,
  type AvatarOptions,
  type AvatarTags,
  renderAvatar,
} from '../todos/avatar';
import * as EntityColors from '../utils/entity-colors';
import * as EventUtils from '../utils/events';
import * as PersonPictures from '../utils/person-pictures';

export { type AvatarProfile, resolveAvatar } from './avatar-shape';

/**
 * A profile's color as its avatar draws it: as the card reads it, its Automatic color where it
 * writes none (`config/profiles.ts` › `profileColors`), a template or `home-assistant` resolved,
 * the latter to Home Assistant's color for its first calendar as its chip reads it.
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
    EntityColors.entityColors(),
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
