/**
 * The same-revision control for a card without to-do lists: that it does no to-do work, told
 * without any stored record, so a default that changes for every card cannot make it unusable
 * (backlog item 793).
 *
 * `tests/todo-zero-impact.test.ts` holds such cards to records taken before to-dos existed. A
 * release that changes how every card draws changes those records on purpose, and from then on they
 * say what changed, no longer that none of it is the to-dos'. These say that, from what one build
 * does in one run:
 *
 * - {@link todoWork}, the ledger: a card crossed none of the boundaries to-do work has to cross,
 *   whatever the function doing it is called and wherever it lives: a message or a service of the
 *   `todo` domain, a `todo.*` entity read from `hass`, `todos.js` loaded or fetched, a to-do list
 *   named in the browser's storage. Behind them, as a second net, every timer, observer, listener,
 *   storage key and element that carries a to-do name.
 * - {@link difference}, the relation: of two cards that differ in to-do options alone, neither with
 *   a valid list, the one does exactly what the other does, node for node and call for call.
 * - {@link cardModules}: what of `src/todos/` a card's own file loads, whether it has lists or not.
 *
 * The ledger finds work every card does alike, which the relation cannot. The relation finds a
 * reaction to a to-do line that crosses no boundary and has no to-do name, which the ledger cannot.
 *
 * 🚨 **What neither can see** is something every card does alike that crosses no boundary and names
 * no to-do: an unmarked wrapper drawn on every card, or a timer or a listener under a neutral name
 * that asks for nothing while a case runs. Both cards of a pair have it. Only the records see it, or
 * a reader.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import ts from 'typescript';

import type { Activity } from './zero-impact';

/** What one card did while it was recorded. */
export interface CardRecord {
  /** The document while the card was drawn. */
  readonly dom: string;
  readonly activity: Activity;
  /** How often it asked for `todos.js`. */
  readonly loads: number;
  /** Listeners it added to elements, which the activity leaves out: type, element and caller. */
  readonly elementListeners: ReadonlyArray<string>;
  /** Its `sessionStorage` calls, as the activity writes `localStorage`'s. */
  readonly session: ReadonlyArray<string>;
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

type Trace = (typeof TODO_TRACES)[number];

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

/** A to-do list by its entity id, or the `todo` domain or one of its message types by name. */
const TODO_NAMED = /\btodo\.\w|"todo(?:"|\/)/;

/** A class, an id, a tag or an attribute that only to-dos draw. */
const TODO_HOOK = /todo|sidebar|\bday-(?:line|stems|axis)\b|\bdock/i;

/**
 * What a document's line hooks styles and scripts to, and never what it says to a reader: the tag,
 * its attributes' names, its classes, ids and `data-` values, and the custom properties it sets. A
 * calendar called Team TODO is no to-do.
 */
function hooksOf(line: string): string {
  const [, tag, attributes] = /^\s*<([\w-]+)(.*)>$/.exec(line) ?? [];
  if (tag === undefined) return '';
  const hooks = [tag];
  for (const [, name, value] of attributes.matchAll(/ ([^\s=]+)="((?:[^"\\]|\\.)*)"/g)) {
    hooks.push(name);
    if (['class', 'id', 'part', 'slot', 'for'].includes(name)) hooks.push(value);
    // A `data-` value may be a name someone gave: only the view's own, or a list's entity id.
    if (name.startsWith('data-') && /^todos?$|\btodo\.\w/.test(value)) hooks.push(value);
    if (name === 'style') hooks.push(...(value.match(/--[\w-]+/g) ?? []));
  }
  return hooks.join(' ');
}

/** What a card is known to do for another reason. */
export interface Known {
  /** How often it walks every state of `hass`, each a read of the lists' too. */
  readonly walks?: number;
}

/**
 * Every trace of to-do work in what a card did, in words; none for a card without lists.
 *
 * @param record - What the card did
 * @param seams - The eager to-do style sheet, as the document's record names a sheet
 * @param known - What it does for another reason
 * @returns The traces, each as often as it was left
 */
export function todoWork(
  { dom, activity, loads, elementListeners, session }: CardRecord,
  seams: string,
  { walks = 0 }: Known = {},
): string[] {
  const found = (what: Trace, lines: ReadonlyArray<string>, test: (line: string) => boolean) =>
    lines.filter(test).map((line) => `${what}: ${line.trim()}`);
  const reads = activity.hassReads;
  // A walk reads every state, so a walk nobody declared is one that may be looking for lists.
  const known = Math.min(walks, reads['states.*'] ?? 0);
  const readForTodos = (path: string) =>
    /^states\.(?:\*|todo\.\w+)$/.test(path)
      ? reads[path] > known
      : /(?:^|\.)\??todo(?:\.|$)/.test(path);
  return [
    ...(loads > 0 ? [`loads todos.js: ${loads} times`] : []),
    ...found(
      'a message',
      activity.messages,
      (line) => TODO_NAMED.test(line) || /^show-dialog \S*todo/i.test(line),
    ),
    ...found('a request', activity.requests, (line) => /todo/i.test(line)),
    ...found('a read of hass', Object.keys(reads), readForTodos),
    // By the key, or by a list named in what is written under another.
    ...found(
      'storage',
      [...activity.storage, ...session],
      (call) => /^\w+ \S*(?:todo|sidebar)/i.test(call) || TODO_NAMED.test(call),
    ),
    ...found('a timer', activity.timers, byTodos),
    ...found('an observer', activity.observers, byTodos),
    ...found('a listener', [...activity.listeners, ...elementListeners], byTodos),
    ...found('an element', dom.split('\n'), (line) => TODO_HOOK.test(hooksOf(line))),
    ...found('a style sheet', dom.split('\n'), (line) => line.trim() === `#adopted ${seams}`),
  ];
}

/**
 * The record as lines, with the key this card's choices are stored under masked: it is made from
 * the configuration as written, so two configurations that do the same have two of them.
 */
function linesOf(record: CardRecord, seeded: ReadonlySet<string>): string[] {
  const { dom, activity, loads, elementListeners, session } = record;
  const rest = { activity, loads, elementListeners, session };
  // Stored as JSON inside a JSON string, a key's quotes are escaped.
  return `${dom}\n${JSON.stringify(rest, null, 1)}`
    .replace(
      /(\\?")([0-9a-z]+)(\\?":\{\\?"(?:choices|outline|seen|earlier)\\?")/g,
      (all, open, key, rest) => (seeded.has(key) ? all : `${open}[this card]${rest}`),
    )
    .split('\n');
}

/**
 * Where two cards of one build part, in words; undefined for two that do the same.
 *
 * @param plain - The card as it is
 * @param other - The card that differs from it in to-do options alone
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

/** What one file loads: modules by path, types left out, and how many it names by a URL alone. */
function importsOf(file: string): { modules: string[]; byUrl: number } {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  const modules: string[] = [];
  let byUrl = 0;
  const add = (specifier: ts.Expression | undefined) => {
    if (!specifier || !ts.isStringLiteralLike(specifier) || !specifier.text.startsWith('.')) return;
    const base = resolve(dirname(file), specifier.text);
    const path = [`${base}.ts`, join(base, 'index.ts')].find((each) => existsSync(each));
    if (path) modules.push(path);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const names = clause?.namedBindings;
      const named = names && ts.isNamedImports(names) ? names.elements : [];
      const typesAlone =
        clause?.isTypeOnly ||
        (!clause?.name && named.length > 0 && named.every((each) => each.isTypeOnly));
      if (!typesAlone) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly) {
      add(node.moduleSpecifier);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      if (ts.isStringLiteralLike(node.arguments[0])) add(node.arguments[0]);
      else byUrl += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { modules, byUrl };
}

/**
 * What a card loads by itself, whether it has lists or not, read from its source: the ledger counts
 * the loads that go through the loader, and this finds the one that goes round it.
 *
 * @param root - The repository
 * @returns `todos`, the modules of `src/todos/` its own file reaches; `byUrl`, the modules that
 *   import something by a URL, once per import. Both by path from the root, sorted
 */
export function cardModules(root: string): { todos: string[]; byUrl: string[] } {
  const seen = new Set<string>();
  const byUrl: string[] = [];
  const open = [join(root, 'src/calendar-card-pro.ts')];
  while (open.length > 0) {
    const file = open.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const found = importsOf(file);
    open.push(...found.modules);
    for (let each = 0; each < found.byUrl; each += 1) byUrl.push(relative(root, file));
  }
  const todos = [...seen].map((file) => relative(root, file));
  return {
    todos: todos.filter((file) => file.startsWith('src/todos/')).sort(),
    byUrl: byUrl.sort(),
  };
}
