/**
 * The avatar ahead of a to-do on calendar days and in the Month's lines (backlog item 821): its
 * list's profile's, as the card resolved it (`TodoHost.profiles`, `rendering/avatar.ts`), unless
 * the list turns it off with `show_avatar: false`, or its profile is that list alone under its own
 * name. A lane one profile has alone carries it in its header, so its rows leave it out; in a lane
 * several profiles share, each row keeps its own.
 */

import type { TemplateResult } from 'lit';

import { type AvatarData, isSmallAvatarSize, isSmallRowAvatar, renderAvatar } from './avatar';
import type { TodoProfile } from './kit';
import { laneIsOnly } from './lane-owners';
import type { Session } from './session';

/** A name as two names are compared: trimmed, in one case. */
const fold = (name: string) => name.trim().toLocaleLowerCase();

/**
 * Whether a profile is its list and nothing more: it holds no calendar and no other list, writes no
 * avatar and links no person, and goes by the list's own name, as an older card's list read as a
 * profile of its own does. Its initials would only repeat the list's name, so none leads its rows.
 *
 * @param session - The surface's session
 * @param profile - The list's profile
 * @param listId - The list
 * @returns True where the profile stands for the list alone
 */
function standsForList(session: Session, profile: TodoProfile, listId: string): boolean {
  const own = session.host.config()._profiles?.profiles.find((each) => each.id === profile.id);
  if ((own?.calendars.length ?? 0) > 0 || (own?.lists.length ?? profile.lists.length) > 1) {
    return false;
  }
  // An avatar written or a person linked, a picture an older list's label moved to included, is
  // the profile's own, never a repeat of its name.
  if (own?.avatar !== undefined || own?.person !== undefined) return false;
  const list = session.model().lists.find((each) => each.id === listId);
  return list !== undefined && fold(list.name) === fold(profile.name);
}

/**
 * A list's profile's avatar, as a to-do's row draws it ahead of its title, and the size its
 * profile writes for it; the data alone, for a surface that draws it apart from the row, as the
 * search panel does (A43).
 *
 * @param session - The surface's session
 * @param listId - The to-do's list
 * @param lane - The lane the row is in, whose header may carry the avatar in its place
 * @returns The avatar and its size, or undefined where none leads the row
 */
export function listAvatarData(
  session: Session,
  listId: string,
  lane?: string,
): { readonly data: AvatarData; readonly size?: string } | undefined {
  const shown = session.everyList().find((list) => list.entity === listId)?.show_avatar;
  if (shown === false) return undefined;
  const profile = session.host.profiles?.().find((each) => each.lists.includes(listId));
  if (profile?.avatar === undefined) return undefined;
  // Written on, the avatar leads even a list that is its profile alone.
  if (shown !== true && standsForList(session, profile, listId)) return undefined;
  // A lane this profile holds alone, its own or one named in free text, carries the avatar in its
  // header (A12).
  if (lane !== undefined && laneIsOnly(session.host.config(), lane, profile.id)) {
    return undefined;
  }
  return { data: profile.avatar, size: profile.avatarSize };
}

/**
 * A list's profile's avatar, as a to-do's row draws it ahead of its title.
 *
 * @param session - The surface's session
 * @param listId - The to-do's list
 * @param options - Whether it is drawn small, a Month line's; the lane the row is in; and whether
 *   it leads a row's title, where it is a label's 1em unless the profile writes a size
 * @returns The avatar, or undefined where none leads the row
 */
export function listAvatar(
  session: Session,
  listId: string,
  options: { readonly small?: boolean; readonly lane?: string; readonly row?: boolean } = {},
): TemplateResult | undefined {
  const avatar = listAvatarData(session, listId, options.lane);
  if (avatar === undefined) return undefined;
  return renderAvatar(
    { html: session.kit.lit.html, picture: session.kit.picture, hold: session.kit.holdPicture },
    avatar.data,
    {
      small:
        options.small === true ||
        (options.row === true ? isSmallRowAvatar : isSmallAvatarSize)(avatar.size),
      className: 'row-avatar',
    },
  );
}

/**
 * Whether someone a to-do is assigned to is its list's own profile.
 *
 * @param session - The surface's session
 * @param listId - The to-do's list
 * @param token - The assignee's profile id
 * @returns True where the list sits under that profile
 */
export function isListOwner(session: Session, listId: string, token: string): boolean {
  return session.host.profiles?.().find((each) => each.lists.includes(listId))?.id === token;
}

/**
 * The `avatar_size` a list's profile writes, which its to-do rows draw their avatar at, as an
 * event row does: set on the row's title, so the avatar and the title's hanging indent read one
 * size.
 *
 * @param session - The surface's session
 * @param listId - The to-do's list
 * @returns The size as written, or undefined at the text's own
 */
export function listAvatarSize(session: Session, listId: string): string | undefined {
  return session.host.profiles?.().find((each) => each.lists.includes(listId))?.avatarSize;
}
