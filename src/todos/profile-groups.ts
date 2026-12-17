/**
 * Profiles as the sidebar and the To-dos view group their lists by (backlog item 821): which
 * profile each list is under, whether a profile's lists form one block, and how a row from one of
 * several lists in a shared queue names its source.
 *
 * A profile's lists form one block, in the sidebar and in the To-dos view's rail alike, where it
 * has two or more lists the viewer may see and another profile has one too: grouping only where it
 * separates something. Both are counted by what the viewer may see (Who Sees It), never by the
 * chips or `hide_when_empty`, so the shape never moves while someone filters.
 *
 * Wherever rows from several lists share one queue, a grouped block or the smart groups where the
 * lists of several profiles meet, each row names its source list after its title: in a grouped
 * block, the list's own label and its name, the block's header carrying the profile's avatar; where
 * profiles meet, the profile's avatar and the list's name. Flat blocks need none, their header
 * naming the list.
 */

import type { TemplateResult } from 'lit';

import { type AvatarData, initialsOf, renderAvatar } from './avatar';
import { NO_DUE } from './due';
import type { TodoProfile } from './kit';
import type { ListModel, Model } from './model';
import type { AddSeed } from './popover';
import type { Session } from './session';

/** One profile as the card hands it to the to-do surfaces (`TodoHost.profiles`). */
export type GroupProfile = TodoProfile;

/** How a model's lists group by profile. */
export interface ProfileGroups {
  /** Each list's profile, where it has one, by list id. */
  readonly ownerOf: ReadonlyMap<string, GroupProfile>;
  /** Each grouped profile's lists the viewer may see, in order, by profile id. */
  readonly grouped: ReadonlyMap<string, ReadonlyArray<string>>;
  /** Whether lists of two or more profiles are visible: where they meet, rows name profiles. */
  readonly meets: boolean;
}

/** No profiles: every list flat, nothing named. */
export const NO_GROUPS: ProfileGroups = Object.freeze({
  ownerOf: new Map(),
  grouped: new Map(),
  meets: false,
});

/**
 * How the lists group (A11): a profile's lists form one block where it has two or more lists the
 * viewer may see and another profile has one too.
 *
 * @param profiles - The card's profiles, in order
 * @param visible - The lists the viewer may see, by id
 * @returns The groups
 */
export function groupProfiles(
  profiles: ReadonlyArray<GroupProfile>,
  visible: ReadonlySet<string>,
): ProfileGroups {
  if (!profiles.length) return NO_GROUPS;
  const ownerOf = new Map<string, GroupProfile>();
  const seen = new Map<string, string[]>();
  for (const profile of profiles) {
    for (const list of profile.lists) {
      // A list sits once on a card; a second profile naming it does not take it.
      if (ownerOf.has(list)) continue;
      ownerOf.set(list, profile);
      if (!visible.has(list)) continue;
      const lists = seen.get(profile.id) ?? [];
      lists.push(list);
      seen.set(profile.id, lists);
    }
  }
  const meets = seen.size >= 2;
  const grouped = new Map<string, ReadonlyArray<string>>();
  if (meets) for (const [id, lists] of seen) if (lists.length >= 2) grouped.set(id, lists);
  return { ownerOf, grouped, meets };
}

const memo = new WeakMap<
  ReadonlyArray<GroupProfile>,
  { readonly model: Model; readonly groups: ProfileGroups }
>();

/**
 * A session's profile groups, over the lists the viewer may see now: the model's, which leaves
 * out those Who Sees It hides. The same answer while neither the profiles nor the model moved.
 *
 * @param session - The session
 * @returns The groups
 */
export function groupsOf(session: Session): ProfileGroups {
  const profiles = session.host.profiles?.();
  if (!profiles?.length) return NO_GROUPS;
  const model = session.model();
  const kept = memo.get(profiles);
  if (kept?.model === model) return kept.groups;
  const groups = groupProfiles(profiles, new Set(model.lists.map((list) => list.id)));
  memo.set(profiles, { model, groups });
  return groups;
}

/**
 * Whether a list's rows sit in a grouped block.
 *
 * @param groups - The groups
 * @param listId - The list
 * @returns Its profile, where its lists are grouped
 */
export function groupOf(groups: ProfileGroups, listId: string): GroupProfile | undefined {
  const profile = groups.ownerOf.get(listId);
  return profile && groups.grouped.has(profile.id) ? profile : undefined;
}

/**
 * A profile's avatar, drawn by the shared renderer (`avatar.ts`): the card's resolved avatar, else
 * the profile's initials in its color.
 *
 * @param session - The session
 * @param profile - The profile
 * @param cls - The holder's own class, which sizes it
 * @returns The avatar, hidden from assistive technology: its name is said beside it
 */
export function avatarOf(
  session: Session,
  profile: GroupProfile,
  cls = 'todo-avatar',
): TemplateResult {
  const data: AvatarData = profile.avatar ?? {
    shape: {
      kind: 'initials',
      letters: initialsOf(profile.name, session.host.language()) || '?',
    },
    color: profile.color,
    name: profile.name,
  };
  return renderAvatar({ html: session.kit.lit.html, picture: session.kit.picture }, data, {
    className: cls,
  });
}

/**
 * Whether a profile's avatar leads one of its lists (backlog item 821): only where the profile is
 * more than that list, holding another list or a name of its own. A one-list profile named after
 * its list, as an older card's list becomes, adds nothing its list does not already say. The
 * shared avatar rule (`listAvatar`) also counts the profile's calendars, which the kit does not
 * hand over; this reads its lists alone until that rule is drawn from here.
 *
 * @param profile - The profile
 * @param list - Its list
 * @returns Whether it does
 */
export function avatarLeads(profile: GroupProfile, list: ListModel): boolean {
  const fold = (name: string) => name.trim().toLocaleLowerCase();
  return profile.lists.length > 1 || fold(profile.name) !== fold(list.name);
}

/**
 * The source a row names after its title (A11): in a grouped block, the list's own label and its
 * name; where profiles meet, the profile's avatar and the list's name. Where the row is narrow,
 * a label stands in for the name, which the row's description still says; a list with no label
 * keeps its name, cut with an ellipsis.
 *
 * @param session - The session
 * @param list - The row's list
 * @param profile - Its profile, where its avatar leads the source
 * @param named - Whether the list's name is drawn beside its label
 * @returns The source
 */
export function sourceOf(
  session: Session,
  list: ListModel,
  profile: GroupProfile | undefined,
  named = true,
): TemplateResult {
  const { html, nothing } = session.kit.lit;
  // The profile's avatar leads only where the profile is more than this list; otherwise the
  // source reads as it does where no profile is named.
  const lead = !!profile && avatarLeads(profile, list);
  const avatar = lead ? avatarOf(session, profile!, 'todo-source-avatar') : nothing;
  // The list's own label stands in for its name where narrow, after the profile's avatar where
  // one leads; a list with no label keeps its name.
  const label = named ? nothing : session.label(list);
  const name =
    label === nothing
      ? html`<bdi class="todo-source-name" dir="auto">${list.name}</bdi>`
      : html`<span class="todo-visually-hidden">${list.name}</span>`;
  const own = named && !lead ? session.label(list) : nothing;
  return html`<span class="todo-source" style=${`--calendar-card-todo-ring:${list.color}`}
    >${avatar}${own}${label}${name}</span
  >`;
}

/**
 * What the add form opens with where a press names several lists, a profile's header's or its
 * overview's + (backlog item 821): it asks "Which list?" among them, nothing picked until one is.
 * The form's own question is the add form's to draw; until it reads `choices`, it opens on the
 * first of them.
 *
 * @param choices - The lists, by id, in order; never empty
 * @returns The seed
 */
export function whichList(choices: readonly string[]): AddSeed {
  const seed: AddSeed & { readonly choices?: readonly string[] } = {
    listId: choices[0],
    due: NO_DUE,
    seeded: false,
    ...(choices.length > 1 && { choices }),
  };
  return seed;
}
