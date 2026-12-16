/**
 * Which to-dos the card's filter shows (backlog item 823, DESIGN A4): one predicate, which the
 * session applies to every row before the sidebar, the To-dos view, search and calendar days
 * draw them, so the three never disagree.
 *
 * | Filter          | A to-do shows where                                                       |
 * | --------------- | ------------------------------------------------------------------------- |
 * | chips           | nobody recognized is assigned, or one of its assignees' chips is on        |
 * | Only P          | P is among its recognized assignees, on any list the filter shows, or it   |
 * |                 | is on one of P's own lists and has no recognized assignee                  |
 * | Only Not assig. | it has no recognized assignee, on any list the filter shows                |
 *
 * A recognized assignee is one of the card's profiles, by the token the roster knows it by
 * (`assignees.ts` › `canonicalToken`). A token the card does not know is ignored, so a to-do
 * whose line names only such tokens reads as not assigned, as does one on a list that keeps no
 * notes or doesn't assign here (`ListModel.assigns`). With assigning off, every to-do reads as not
 * assigned, so Only P shows P's own lists alone.
 */

import { canonicalToken } from './assignees';
import type { TodoPeopleFilter, TodoRoster } from './kit';
import type { ListModel, RowModel } from './model';

/**
 * The profiles a to-do is assigned to that the card recognizes: each by the roster's token, once,
 * in the order the line names them. None on a list that doesn't assign here, whatever its notes
 * hold.
 *
 * @param list - The row's list
 * @param row - The row
 * @param roster - Whom the card can assign; without one, each token as written
 * @returns Their tokens
 */
export function recognizedAssignees(
  list: Pick<ListModel, 'assigns'>,
  row: Pick<RowModel, 'meta'>,
  roster: TodoRoster | undefined,
): readonly string[] {
  if (!list.assigns) return [];
  const held = row.meta?.assignees ?? [];
  // Without a roster, as a test may build a row, every token reads as written.
  if (held.length === 0 || !roster) return [...new Set(held)];
  const known = new Set(roster.people.map((person) => person.token));
  const read = held
    .map((token) => canonicalToken(roster, token))
    .filter((token) => known.has(token));
  return [...new Set(read)];
}

/**
 * Whether the filter shows a row of a list it shows (the table above).
 *
 * @param list - The row's list
 * @param row - The row
 * @param filter - The people filter
 * @param roster - Whom the card can assign, by whose tokens an assignee is read
 * @returns Whether it shows
 */
export function rowShown(
  list: Pick<ListModel, 'id' | 'assigns'>,
  row: Pick<RowModel, 'meta'>,
  filter: TodoPeopleFilter,
  roster?: TodoRoster,
): boolean {
  const assignees = recognizedAssignees(list, row, roster);
  const only = filter.only;
  if (only) {
    if (only.unassigned === true) return assignees.length === 0;
    if (only.assignedTo !== undefined) {
      if (assignees.includes(only.assignedTo)) return true;
      return only.whole.has(list.id) && assignees.length === 0;
    }
    return only.whole.has(list.id);
  }
  return assignees.length === 0 || assignees.some((token) => !filter.off.has(token));
}
