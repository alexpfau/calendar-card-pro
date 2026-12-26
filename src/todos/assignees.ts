/**
 * Assigning to-dos to profiles, and their priority (backlog item 817): whom a card can assign, when
 * its switch is on, and how long a list's notes may grow. The card resolves its profiles
 * (`TodoHost.roster`); `todos.js` only reads the result, so there is one resolver.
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
 * The token the card knows someone by: a profile's id as it is; a `person.*` an older build
 * stored, the first profile in order linking that person, read only and never rewritten on load
 * (the notes keep it until that to-do's Assigned To is edited); any other token as it is, which
 * no profile answers to and every surface passes over.
 *
 * @param roster - Whom the card can assign
 * @param token - A token a to-do's notes hold
 * @returns The token
 */
export function canonicalToken(roster: TodoRoster, token: string): string {
  if (roster.people.some((person) => person.token === token)) return token;
  return roster.people.find((person) => person.person === token)?.token ?? token;
}

/**
 * Whether a token names one of the card's profiles, directly or as an older build's `person.*`.
 *
 * @param roster - Whom the card can assign
 * @param token - A token a to-do's notes hold
 * @returns Whether it does
 */
export function knownToken(roster: TodoRoster, token: string): boolean {
  const canonical = canonicalToken(roster, token);
  return roster.people.some((person) => person.token === canonical);
}

/**
 * Whom a to-do is assigned to once one profile in Assigned to is pressed (backlog item 849): taken
 * off where it was held, else added after the others, so the line keeps the order people were
 * picked in.
 *
 * @param held - The profiles it holds, by the roster's tokens, in the line's order
 * @param token - The profile pressed
 * @returns The profiles it holds now
 */
export function toggleAssignee(held: readonly string[], token: string): string[] {
  return held.includes(token) ? held.filter((each) => each !== token) : [...held, token];
}

/**
 * Whom a write gives a to-do (backlog item 953): the profiles picked, in the order they were picked,
 * then every token its line holds that the card doesn't know, which no pick ever drops (DESIGN §3).
 * Read as it is sent, by whom the viewer sees then: someone hidden since they were picked is given
 * nothing new, and keeps what was theirs, even where the pick took them off.
 *
 * @param roster - Whom the card can assign
 * @param picked - The tokens picked
 * @param held - The tokens its line holds; none for a new to-do
 * @returns The tokens to write
 */
export function assigneesSent(
  roster: TodoRoster | undefined,
  picked: readonly string[],
  held: readonly string[] = [],
): string[] {
  const known = (token: string) => !!roster && knownToken(roster, token);
  return [
    ...new Set([
      ...picked.filter((token) => known(token) || held.includes(token)),
      ...held.filter((token) => !known(token)),
    ]),
  ];
}

/**
 * Whether a card assigns to-dos (decision D12): on by itself once it has two or more profiles and
 * a list that keeps notes; `todos.assignees: false` turns it off.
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
 * @param notes - Reads the notes as they would be sent now, line and all
 * @param gate - The gate otherwise
 * @returns The gate
 */
export function limitedGate(
  hass: Hass | undefined,
  listId: string,
  notes: () => unknown,
  gate: () => Reason | null,
): () => Reason | null {
  const limit = notesLimit(hass, listId);
  if (limit === undefined) return gate;
  return () =>
    gate() ?? ([...((notes() as string | null) ?? '')].length > limit ? 'too_long' : null);
}
