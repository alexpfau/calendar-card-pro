/**
 * The same-revision control for a card without to-do lists: that it does no to-do work, told
 * without any stored record, so a default that changes for every card cannot make it unusable
 * (backlog item 793).
 *
 * `tests/todo-zero-impact.test.ts` holds such cards to records taken before to-dos existed. A
 * release that changes how every card draws changes those records on purpose, and from then on they
 * say what changed, no longer that none of it is the to-dos'. These two say that, from what one
 * build does in one run:
 *
 * - {@link todoWork}, the ledger: nothing a card did is to-do work. Every trace to-dos can leave is
 *   named by what it is, whichever part of the card left it.
 * - {@link difference}, the relation: a card whose configuration names to-dos but holds no valid
 *   list is the plain card of the same build, node for node and call for call.
 *
 * The ledger finds work every card does alike, which the relation cannot. The relation finds a
 * reaction to a to-do line that leaves nothing with a to-do name, which the ledger cannot. What
 * neither can see is work every card does alike that names no to-do anywhere.
 */
import type { Activity } from './zero-impact';

/** What one card did: its document while drawn, its activity, and the loads of `todos.js`. */
export interface CardRecord {
  readonly dom: string;
  readonly activity: Activity;
  readonly loads: number;
}

/** A function of the to-dos', by its file or its name, as `callerInSrc` writes both. */
const TODO_CALLER = /@ src\/(?:todos\/|\S*todo)|\b\w*(?:todo|sidebar|dock|rail)\w* @/i;

/**
 * The functions that work for to-dos under a name that does not say so, each as `callerInSrc`
 * names it. A list card is held to leave no trace by any other: name a new one for what it does,
 * or add it here.
 */
export const TODO_CALLERS: ReadonlySet<string> = new Set([
  // Inside `_loadTodos`, once `todos.js` is in or refused.
  'settled @ src/calendar-card-pro.ts',
]);

/** Every kind of trace {@link todoWork} looks for, each as its line begins. */
export const TODO_TRACES = [
  'loads todos.js',
  'a message',
  'a request',
  'a read of hass',
  'storage',
  'a timer',
  'an observer',
  'a listener',
  'an element',
  'a style sheet',
] as const;

/** The function a line of activity names, `setTimeout(0) by CalendarCardPro._x @ src/…`. */
export const callerOf = (line: string): string | undefined => / by (.+ @ src\/.+)$/.exec(line)?.[1];

/**
 * Whether a line of activity was left by a function of the to-dos'.
 *
 * @param line - A timer's, an observer's or a listener's line
 * @returns True for a to-do function's
 */
export function byTodos(line: string): boolean {
  const caller = callerOf(line);
  return caller !== undefined && (TODO_CALLERS.has(caller) || TODO_CALLER.test(caller));
}

/** An element, by tag, class or attribute, that only to-dos draw. */
const TODO_ELEMENT = /^\s*<[^>]*?(?:todo|sidebar|day-line|day-stems|day-axis|\bdock)/i;

/**
 * Every trace of to-do work in what a card did, in words; none for a card without lists.
 *
 * @param record - What the card did
 * @param seams - The eager to-do style sheet, as the document's record names a sheet
 * @returns The traces, each once
 */
export function todoWork({ dom, activity, loads }: CardRecord, seams: string): string[] {
  const found = (
    what: (typeof TODO_TRACES)[number],
    lines: ReadonlyArray<string>,
    test: (line: string) => boolean,
  ) => lines.filter(test).map((line) => `${what}: ${line.trim()}`);
  const names = (line: string) => /todo/i.test(line);
  // `states.todo.x`, `services.todo`, and `?todo.x`, asked for with `in`. A walk over every state,
  // as the event popover's for the calendars it can write to, reads each once and is no to-do's.
  const walks = activity.hassReads['states.*'] ?? 0;
  const readForTodos = (path: string) =>
    /(?:^|\.)\??todo(?:\.|$)/.test(path) &&
    !(/^states\.todo\.\w+$/.test(path) && activity.hassReads[path] <= walks);
  const work = [
    ...(loads > 0 ? [`loads todos.js: ${loads} times`] : []),
    ...found('a message', activity.messages, names),
    ...found('a request', activity.requests, names),
    ...found('a read of hass', Object.keys(activity.hassReads), (path) => readForTodos(path)),
    // By the key, never by what is stored under another: a chip's key may name a list.
    ...found('storage', activity.storage, (call) => /^\w+ \S*(?:todo|sidebar)/i.test(call)),
    ...found('a timer', activity.timers, byTodos),
    ...found('an observer', activity.observers, byTodos),
    ...found('a listener', activity.listeners, byTodos),
    ...found('an element', dom.split('\n'), (line) => TODO_ELEMENT.test(line)),
    ...found('a style sheet', dom.split('\n'), (line) => line.trim() === `#adopted ${seams}`),
  ];
  return [...new Set(work)];
}

/**
 * The record as lines, with the key this card's choices are stored under masked: it is made from
 * the configuration as written, so two configurations that do the same have two of them.
 */
function linesOf({ dom, activity, loads }: CardRecord, seeded: ReadonlySet<string>): string[] {
  const text = [dom, JSON.stringify(activity, null, 1), `loads ${loads}`].join('\n');
  // Stored as JSON inside a JSON string, a key's quotes are escaped.
  return text
    .replace(
      /(\\?")([0-9a-z]+)(\\?":\{\\?"(?:view|hidden|only|at)\\?")/g,
      (all, open, key, rest) => (seeded.has(key) ? all : `${open}[this card]${rest}`),
    )
    .split('\n');
}

/**
 * Where two cards of one build part, in words; undefined for two that do the same.
 *
 * @param plain - The card as it is
 * @param other - The card whose configuration names to-dos
 * @param seeded - The keys other cards' choices were stored under before either
 * @returns The first line that differs
 */
export function difference(
  plain: CardRecord,
  other: CardRecord,
  seeded: ReadonlySet<string>,
): string | undefined {
  const [ours, theirs] = [linesOf(plain, seeded), linesOf(other, seeded)];
  for (let at = 0; at < Math.max(ours.length, theirs.length); at += 1) {
    if (ours[at] !== theirs[at]) return `line ${at + 1}: ${ours[at]} became ${theirs[at]}`;
  }
  return undefined;
}
