/**
 * The avatar ahead of a to-do on calendar days and in the Month's lines (backlog item 821): its
 * list's profile's, as the card resolved it (`TodoHost.profiles`, `rendering/avatar.ts`), unless
 * the list turns it off with `show_avatar: false`. A lane one profile has alone carries it in its
 * header, so its rows leave it out; in a lane several profiles share, each row keeps its own.
 */

import type { TemplateResult } from 'lit';

import { renderAvatar } from './avatar';
import type { Session } from './session';

/** Starts a profile's own lane key, as `config/profiles.ts` › `profileKey` writes it. */
const PROFILE_PREFIX = 'profile:';

/**
 * Whether a lane is one profile's alone: its own, and no other profile shares it.
 *
 * @param session - The surface's session
 * @param lane - The lane's key
 * @param profile - The profile's id
 * @returns True where the lane's header draws this profile's avatar for its rows
 */
function laneIsProfiles(session: Session, lane: string, profile: string): boolean {
  if (lane !== PROFILE_PREFIX + profile) return false;
  const profiles = session.host.config()._profiles?.profiles ?? [];
  return !profiles.some((each) => each.id !== profile && each.lane === profile);
}

/**
 * A list's profile's avatar, as a to-do's row draws it ahead of its title.
 *
 * @param session - The surface's session
 * @param listId - The to-do's list
 * @param options - Whether it is drawn small, a Month line's; and the lane the row is in
 * @returns The avatar, or undefined where none leads the row
 */
export function listAvatar(
  session: Session,
  listId: string,
  options: { readonly small?: boolean; readonly lane?: string } = {},
): TemplateResult | undefined {
  if (session.everyList().find((list) => list.entity === listId)?.show_avatar === false) {
    return undefined;
  }
  const profile = session.host.profiles?.().find((each) => each.lists.includes(listId));
  if (profile?.avatar === undefined) return undefined;
  if (options.lane !== undefined && laneIsProfiles(session, options.lane, profile.id)) {
    return undefined;
  }
  return renderAvatar(
    { html: session.kit.lit.html, picture: session.kit.picture },
    profile.avatar,
    {
      small: options.small === true,
      className: 'row-avatar',
    },
  );
}
