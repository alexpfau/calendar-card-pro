/**
 * Who a lane holds (backlog item 821, A12): the profiles whose calendars or lists draw in it, read
 * alike by the card's lane headers (`rendering/lanes.ts`) and by the to-dos' rows
 * (`list-avatar.ts`), so the header and every row agree on whether the rows leave their avatar to
 * the header. A lane one profile holds alone heads itself with that profile's avatar, and its rows
 * leave theirs out; a lane several profiles share keeps each row's own.
 */

import type * as Types from '../config/types';

/**
 * The profiles a lane holds.
 *
 * @param config - The card's configuration, as the card reads it: each entry stamped with its
 *   profile and lane, each list with the lane it draws in
 * @param lane - The lane's key
 * @returns The profiles' ids
 */
export function laneOwners(
  config: Pick<Types.Config, 'entities' | 'todo_lists' | '_profiles'>,
  lane: string,
): ReadonlySet<string> {
  const owners = new Set<string>();
  for (const entry of Array.isArray(config.entities) ? config.entities : []) {
    if (typeof entry === 'string' || entry.lane !== lane) continue;
    if (entry._ownerId !== undefined) owners.add(entry._ownerId);
  }
  const lists = config.todo_lists;
  for (const list of Array.isArray(lists) ? lists : []) {
    if (typeof list !== 'object' || list === null) continue;
    const {
      entity,
      lane: drawn,
      show_in_calendar: onDays,
    } = list as {
      entity?: unknown;
      lane?: unknown;
      show_in_calendar?: unknown;
    };
    // A list kept off the calendar's days draws nothing in the lane.
    if (drawn !== lane || typeof entity !== 'string' || onDays === false) continue;
    const owner = config._profiles?.lists[entity]?.owner;
    if (owner !== undefined) owners.add(owner);
  }
  return owners;
}

/**
 * Whether a lane is one profile's alone, so its rows leave their avatar to its header.
 *
 * @param config - The card's configuration
 * @param lane - The lane's key
 * @param profile - The profile's id
 * @returns True where the lane holds that profile and no other
 */
export function laneIsOnly(
  config: Pick<Types.Config, 'entities' | 'todo_lists' | '_profiles'>,
  lane: string,
  profile: string,
): boolean {
  const owners = laneOwners(config, lane);
  return owners.size === 1 && owners.has(profile);
}
