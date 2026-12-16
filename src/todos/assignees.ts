/**
 * Assigning to-dos to people, and their priority (backlog item 817): whom a card can assign, when
 * its switch is on, and how long a list's notes may grow. The card resolves its people and shared
 * spaces (`TodoHost.roster`); `todos.js` only reads the result, so there is one resolver.
 */

import type { ResolvedTodos } from './config';
import type { TodoHost, TodoRoster } from './kit';
import type { Reason } from './ops';
import type { Hass } from '../config/types';

/** No one to assign: what a host that names no people gives. */
export const NO_ROSTER: TodoRoster = Object.freeze({
  people: Object.freeze([]),
  takesAssignees: () => false,
});

/**
 * Whom a host's to-dos can be assigned to.
 *
 * @param host - The card, or what stands in for it
 * @returns Its roster; no one where it names none
 */
export function rosterOf(host: Pick<TodoHost, 'roster'>): TodoRoster {
  return host.roster?.() ?? NO_ROSTER;
}

/**
 * The token the card knows a person by: the roster's own, else that of the roster person whose
 * identity's id it is, so a to-do assigned by an identity's id before it was linked to a Home
 * Assistant person is still hers; any other token as it is.
 *
 * @param roster - Whom the card can assign
 * @param token - A token a to-do's notes hold
 * @returns The token
 */
export function canonicalToken(roster: TodoRoster, token: string): string {
  if (roster.people.some((person) => person.token === token)) return token;
  return roster.people.find((person) => person.identity === token)?.token ?? token;
}

/**
 * Whether a card assigns to-dos (decision D12): on by itself once it has a person and a list that
 * takes assignees and keeps notes; `todos.assignees: false` turns it off.
 *
 * @param todos - The `todos:` block
 * @param roster - Whom the card can assign
 * @param lists - Each list's id, and whether it keeps notes
 * @returns Whether it does
 */
export function assigns(
  todos: Pick<ResolvedTodos, 'assignees'>,
  roster: TodoRoster,
  lists: ReadonlyArray<{ readonly id: string; readonly notes: boolean }>,
): boolean {
  return (
    todos.assignees !== false &&
    roster.people.length > 0 &&
    lists.some((list) => list.notes && roster.takesAssignees(list.id))
  );
}

/**
 * The most characters each integration keeps in a to-do's notes, where it says: a write over it
 * fails before it is sent rather than having the integration cut the notes, or the line, short.
 */
const NOTES_LIMITS: Readonly<Record<string, number>> = {
  google_tasks: 8192,
  todoist: 16384,
  home_tasks: 5000,
};

/**
 * How many characters a list's notes may hold, by the integration that provides it.
 *
 * @param hass - Home Assistant
 * @param listId - The list
 * @returns The limit, or undefined where none is known
 */
export function notesLimit(hass: Hass | undefined, listId: string): number | undefined {
  return NOTES_LIMITS[hass?.entities?.[listId]?.platform ?? ''];
}

/**
 * A gate that also refuses notes longer than the list's integration keeps: an add's or a move's,
 * which send the notes whole, as an edit's own check does (`writes.ts` › `composeChange`).
 *
 * @param hass - Home Assistant
 * @param listId - The list the notes go to
 * @param notes - The notes sent, line and all
 * @param gate - The gate otherwise
 * @returns The gate
 */
export function limitedGate(
  hass: Hass | undefined,
  listId: string,
  notes: string | null | undefined,
  gate: () => Reason | null,
): () => Reason | null {
  const limit = notesLimit(hass, listId);
  if (limit === undefined || !notes || [...notes].length <= limit) return gate;
  return () => gate() ?? 'too_long';
}
