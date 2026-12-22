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
 * lists of several profiles meet, each row names its source list: in a grouped block, after its
 * title, the list's own label and its name, the block's header carrying the profile's avatar; in
 * the smart groups, under its title after its due, and where profiles meet, the profile's avatar
 * and the list's name. Flat blocks need none, their header naming the list.
 */

import type { TemplateResult } from 'lit';

import { renderAvatar } from './avatar';
import { NO_DUE } from './due';
import type { TodoProfile } from './kit';
import { listAvatar } from './list-avatar';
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
 * A profile's color as CSS: as its avatar draws it, resolved by the card, else as written where
 * that is a color the browser reads (not `home-assistant` or a template), which a profile drawing
 * no avatar needs.
 *
 * @param profile - The profile
 * @returns The color, or undefined
 */
export function profileInk(profile: GroupProfile): string | undefined {
  const written = profile.color;
  return (
    profile.avatar?.color ??
    (written === undefined || written === 'home-assistant' || written.includes('{{')
      ? undefined
      : written)
  );
}

/**
 * A profile's avatar, drawn by the shared renderer (`avatar.ts`) as the card resolved it; nothing
 * for a profile that writes `avatar: none`, which the card hands over without one.
 *
 * @param session - The session
 * @param profile - The profile
 * @param cls - The holder's own class, which sizes it
 * @returns The avatar, hidden from assistive technology: its name is said beside it
 */
export function avatarOf(session: Session, profile: GroupProfile, cls = 'todo-avatar'): unknown {
  if (profile.avatar === undefined) return session.kit.lit.nothing;
  return renderAvatar(
    { html: session.kit.lit.html, picture: session.kit.picture, hold: session.kit.holdPicture },
    profile.avatar,
    { className: cls },
  );
}

/**
 * A list's own mark, inside a container its profile's avatar already heads (backlog item 821): a
 * grouped profile's rail row, its overview, a grouped list's pane title after the profile. Its
 * own label, else its dot in its color; never the profile's avatar again, which `Session.mark`
 * leads with.
 *
 * @param session - The session
 * @param list - The list
 * @returns The mark
 */
export function ownMark(session: Session, list: ListModel): unknown {
  const { html, nothing } = session.kit.lit;
  const label = session.label(list);
  return label === nothing
    ? html`<span class="todo-dot" style="--calendar-card-todo-ring:${list.color}"></span>`
    : html`<span class="todo-head-label" style="--calendar-card-todo-ring:${list.color}"
        >${label}</span
      >`;
}

/**
 * The source a row names (A11), after its title in a grouped block and under it, after its due,
 * where the smart groups gather lists (`row.ts` › `sourceInMeta`): in a grouped block, the list's
 * own label and its name; where profiles meet, the profile's avatar and the list's name. Where a
 * grouped block's row is narrow, a label stands in for the name, which the row's description
 * still says; a list with no label keeps its name, cut with an ellipsis.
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
  // The profile's avatar leads where profiles meet, by the shared rule (`listAvatar`): not where
  // the profile is that list alone, nor where the list turns it off.
  const avatar = (profile && listAvatar(session, list.id)) ?? nothing;
  const lead = avatar !== nothing;
  // The list's own label stands in for its name where narrow, after the profile's avatar where
  // one leads; a list with no label keeps its name.
  const label = named ? nothing : session.label(list);
  // A name longer than four characters keeps about four where the title's line runs short, and
  // the ellipsis after them; a shorter one keeps all of it (DESIGN A26).
  const kept = keptWidth(list.name);
  const name =
    label === nothing
      ? html`<bdi
          class=${kept ? 'todo-source-name todo-source-keep' : 'todo-source-name'}
          style=${kept ? `--todo-source-keep:${kept}` : nothing}
          dir="auto"
          >${list.name}</bdi
        >`
      : html`<span class="todo-visually-hidden">${list.name}</span>`;
  const own = named && !lead ? session.label(list) : nothing;
  return html`<span class="todo-source" style=${`--calendar-card-todo-ring:${list.color}`}
    >${avatar}${own}${label}${name}</span
  >`;
}

/** A character drawn about a whole em wide: Hangul, CJK, full-width forms and pictographs. */
const WIDE =
  /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;

/**
 * About how wide a name's first four characters and an ellipsis are drawn, in ems of its own
 * font (DESIGN A26): a wide character an em, any other six tenths, the ellipsis eight; nothing
 * for a name no wider than that, which keeps all of it.
 *
 * @param name - The name
 * @returns The width, or an empty string
 */
export function keptWidth(name: string): string {
  const ems = (characters: readonly string[]) =>
    characters.reduce((sum, each) => sum + (WIDE.test(each) ? 1 : 0.6), 0);
  const characters = [...name];
  const kept = ems(characters.slice(0, 4)) + 0.8;
  return ems(characters) > kept ? `${Math.round(kept * 100) / 100}em` : '';
}

/**
 * What the add form opens with where a press names a profile's lists, its block's or its
 * overview's + (backlog item 821): its one list, or "Which list?" among several, nothing picked
 * and Add waiting until one is (`popover.ts` › `AddSeed.choices`).
 *
 * @param choices - The lists, by id, in order; never empty
 * @returns The seed
 */
export function whichList(choices: readonly string[]): AddSeed {
  return choices.length > 1
    ? { choices, due: NO_DUE, seeded: false }
    : { listId: choices[0], due: NO_DUE, seeded: false };
}
