/**
 * The line in a to-do's notes that holds who it is assigned to and its priority (backlog item 817):
 * `CCP-META/1: assignee=person.anna,person.ben; priority=high`. Home Assistant passes a to-do's
 * notes and nothing else of the kind, so this card keeps both there, as text other apps show.
 *
 * Read: the last line of the notes that matches the whole grammar, wherever it stands, so a note
 * another app adds below it never hides it; a later line naming a priority this card does not know
 * gives way to an earlier one that names a known priority or none. Any other line of the same shape
 * counts for nothing and is not shown, since it may name someone hidden from the viewer; it stays in
 * the notes as stored. Every other line is the notes as the person wrote them, and comes back exactly
 * as it was. A line of a newer version (`/2`), or one that does not match, stays notes. Keys this card
 * does not know are kept, in their order, and written back untouched.
 *
 * Written: at the end of the notes, after the person's own, which stay byte for byte, on the card's
 * next write of it; a line nothing on changed goes back exactly as it was written, an empty one
 * included. Lines that count for nothing keep their places, and stand before it where the notes
 * around them were edited. A line an edit left with nothing to say is dropped, unless an earlier line of the same shape would then be read
 * in its place, when an empty `CCP-META/1:` stays to keep that one from counting.
 *
 * The grammar: `CCP-META/1:`, then `key=value` pairs separated by `;`, each value a list separated
 * by `,`; keys are lowercase, a key appears once, and a value holds no space, `;`, `,` or `=`.
 * Spaces around the separators, around the line and a trailing CR are allowed.
 */

/** A to-do's priority: 1 is low, 2 medium, 3 high. */
export type Priority = 1 | 2 | 3;

/** The words the line stores each priority as, lowest first. */
export const PRIORITY_WORDS: readonly ['low', 'medium', 'high'] = ['low', 'medium', 'high'];

/** The line's key for assignees. */
const ASSIGNEE = 'assignee';
/** The line's key for priority. */
const PRIORITY = 'priority';

/** What starts every version of the line. */
const PREFIX = 'CCP-META/';

/** A line of any version: its number. */
const ANY_VERSION = /^[ \t]*CCP-META\/(\d+):/;

/** This version's line, whole: what follows the colon is read by {@link pairsOf}. */
const VERSION_1 = /^[ \t]*CCP-META\/1:(.*?)[ \t\r]*$/;

/** A pair's key and value. */
const PAIR = /^([a-z][a-z0-9_-]*)[ \t]*=[ \t]*(.*)$/;

/** One value of a list: no space, separator or `=`. */
const VALUE = /^[^\s;,=]+$/;

/** The line, read: its pairs in the order written, each value as written. */
export interface NotesLine {
  readonly pairs: ReadonlyArray<readonly [key: string, value: string]>;
}

/** A to-do's notes, read. */
export interface ParsedNotes {
  /** The notes without any line of the shape, as the card shows them; null where nothing is left. */
  readonly body: string | null;
  /** The notes without the line alone, where they hold others of its shape, which it does not show. */
  readonly stored?: string;
  /** The line, where the notes hold one. */
  readonly line: NotesLine | null;
  /**
   * A line of a newer version stands in the notes: this card writes no line of its own, which
   * that version's card would read after its own.
   */
  readonly newer: boolean;
}

/** Each line read from notes, as written there: written back so while nothing on it changes. */
const WRITTEN = new WeakMap<NotesLine, string>();

/** Each line's own separator when read from CRLF notes, so a 1-line body keeps CRLF on write. */
const EOL = new WeakMap<NotesLine, '\r\n'>();

/** No line at all. */
export const NO_LINE: NotesLine = Object.freeze({ pairs: Object.freeze([]) as NotesLine['pairs'] });

/**
 * A line's pairs from what follows its colon, or null where they do not match the grammar.
 *
 * @param rest - The text after `CCP-META/1:`
 * @returns The pairs, or null
 */
function pairsOf(rest: string): NotesLine['pairs'] | null {
  const text = rest.trim();
  if (text === '') return [];
  const pairs: Array<readonly [string, string]> = [];
  for (const piece of text.split(';')) {
    const match = PAIR.exec(piece.trim());
    if (!match) return null;
    const [, key, raw] = match;
    if (pairs.some(([seen]) => seen === key)) return null;
    const value = raw.trim();
    if (value !== '' && !value.split(',').every((part) => VALUE.test(part.trim()))) return null;
    // As written: a value is only read through `assigneesOf` and `priorityOf`, which trim its parts.
    pairs.push([key, value]);
  }
  return pairs;
}

/**
 * A line of the notes read as this version's line, or null where it is not one.
 *
 * @param text - One line, without its line break
 * @returns The line, or null
 */
function lineOf(text: string): NotesLine | null {
  const match = VERSION_1.exec(text);
  if (!match) return null;
  const pairs = pairsOf(match[1]);
  if (!pairs) return null;
  const line = { pairs };
  // Exactly as written, its spaces included, so a write that changes nothing of it sends it back
  // byte for byte (DESIGN A3).
  WRITTEN.set(line, text);
  return line;
}

/**
 * A to-do's notes, read: the lines matching the grammar taken out, the last of them the one that
 * counts, the rest kept exactly, the line break before a line going with it (or after it, where the
 * line comes first).
 *
 * @param description - The notes as Home Assistant holds them
 * @returns The notes and the line
 */
export function parseNotes(description: string | null | undefined): ParsedNotes {
  const raw = description ?? '';
  if (!raw.includes(PREFIX)) return { body: raw || null, line: null, newer: false };
  // Lines at the even places, the breaks between them at the odd ones.
  const parts = raw.split(/(\r?\n)/);
  let at = -1;
  let line: NotesLine | null = null;
  let newer = false;
  // The last line whose priority this card knows, or that names none: a later line naming one it
  // does not know never hides an earlier valid one, which stays the line, the later one notes.
  let valid = -1;
  let validLine: NotesLine | null = null;
  const lines = new Set<number>();
  for (let index = 0; index < parts.length; index += 2) {
    const version = ANY_VERSION.exec(parts[index]);
    if (!version) continue;
    if (Number(version[1]) > 1) newer = true;
    const read = lineOf(parts[index]);
    if (read) {
      lines.add(index);
      at = index;
      line = read;
      if (valueOf(read, PRIORITY) === undefined || priorityOf(read) !== undefined) {
        valid = index;
        validLine = read;
      }
    }
  }
  if (valid >= 0 && valid !== at) {
    at = valid;
    line = validLine;
  }
  if (at < 0) return { body: raw, line: null, newer };
  const sep = at > 0 ? parts[at - 1] : parts[1];
  if (sep === '\r\n' && line) EOL.set(line, '\r\n');
  /** The notes without some of their lines. */
  const without = (gone: (index: number) => boolean) => {
    const kept = parts.flatMap((_, index) => (index % 2 || gone(index) ? [] : [index]));
    return kept.map((index, first) => (first ? parts[index - 1] : '') + parts[index]).join('');
  };
  return {
    body: without((index) => lines.has(index)) || null,
    ...(lines.size > 1 && { stored: without((index) => index === at) }),
    line,
    newer,
  };
}

/**
 * A to-do's notes to store with the line left off, once the notes shown are edited: every line they
 * hold that is not shown goes with them, after what was written, so no edit ever cuts one out.
 *
 * @param read - The notes as stored, read
 * @param body - The notes as shown, once edited; undefined where they are not
 * @returns The notes, for {@link composeNotes}
 */
export function storedBody(read: ParsedNotes, body?: string | null): string | null {
  const { stored } = read;
  if (stored === undefined) return body === undefined ? read.body : body;
  if (body === undefined || (body || null) === read.body) return stored;
  const eol = `${body ?? ''}${stored}`.includes('\r\n') ? '\r\n' : '\n';
  const unshown = stored.split(/\r?\n/).filter((text) => lineOf(text) !== null);
  return [...(body ? [body] : []), ...unshown].join(eol);
}

/**
 * The line as it is written.
 *
 * @param line - The line
 * @returns Its text
 */
export function lineText(line: NotesLine): string {
  const written = WRITTEN.get(line);
  if (written !== undefined) return written;
  return line.pairs.length
    ? `CCP-META/1: ${line.pairs.map(([key, value]) => `${key}=${value}`).join('; ')}`
    : 'CCP-META/1:';
}

/**
 * Whether the notes hold a line of this version's grammar: one that would be read as the line.
 *
 * @param body - The notes
 * @returns Whether they do
 */
const holdsLine = (body: string) =>
  body.includes(PREFIX) && body.split(/\r?\n/).some((text) => lineOf(text) !== null);

/**
 * The notes with the line written at their end: the notes as given, without line breaks at their
 * end, a line break in their own style, then the line. A line with nothing to say is left out,
 * unless the notes hold a line of the same shape, which it then keeps from being read as the line.
 *
 * @param body - The notes, with the lines of its shape it does not show ({@link storedBody})
 * @param line - The line, or null for none
 * @returns The notes to write; null where they are empty
 */
export function composeNotes(body: string | null, line: NotesLine | null): string | null {
  const text = body ?? '';
  // A line read from the notes and not changed goes back as it was, even one with nothing to say.
  const says = !!line && (line.pairs.length > 0 || WRITTEN.has(line));
  if (!says && !holdsLine(text)) return text || null;
  const shown = lineText(says ? line : NO_LINE);
  if (text === '') return shown;
  const eol = text.includes('\r\n') || (line !== null && EOL.get(line) === '\r\n') ? '\r\n' : '\n';
  return `${text}${eol}${shown}`;
}

/**
 * A pair's value.
 *
 * @param line - The line
 * @param key - The key
 * @returns Its value, or undefined where the line holds no such pair
 */
const valueOf = (line: NotesLine | null, key: string) =>
  line?.pairs.find(([each]) => each === key)?.[1];

/**
 * The line with a pair set: replaced where it stands, else added at the end; removed for undefined.
 *
 * @param line - The line, or null for none
 * @param key - The key
 * @param value - Its value, or undefined to remove it
 * @returns The line
 */
function withPair(line: NotesLine | null, key: string, value: string | undefined): NotesLine {
  const pairs = (line ?? NO_LINE).pairs;
  const at = pairs.findIndex(([each]) => each === key);
  const next: NotesLine =
    value === undefined
      ? { pairs: pairs.filter((_, index) => index !== at) }
      : at < 0
        ? { pairs: [...pairs, [key, value]] }
        : { pairs: pairs.map((pair, index) => (index === at ? [key, value] : pair)) };
  if (line && EOL.get(line) === '\r\n') EOL.set(next, '\r\n');
  return next;
}

/**
 * Who a to-do is assigned to: each token once, in the order written. A token with a dot is a
 * Home Assistant person (`person.anna`); one without is an identity's id on the card.
 *
 * @param line - The line
 * @returns The tokens
 */
export function assigneesOf(line: NotesLine | null): string[] {
  const value = valueOf(line, ASSIGNEE);
  return value ? [...new Set(value.split(',').map((part) => part.trim()))] : [];
}

/**
 * The line with its assignees replaced; none removes the pair.
 *
 * @param line - The line, or null for none
 * @param tokens - The assignees, in order
 * @returns The line
 */
export function withAssignees(line: NotesLine | null, tokens: readonly string[]): NotesLine {
  const kept = [...new Set(tokens.filter((token) => VALUE.test(token)))];
  return withPair(line, ASSIGNEE, kept.length ? kept.join(',') : undefined);
}

/**
 * A to-do's priority, where the line names one this card knows.
 *
 * @param line - The line
 * @returns The priority, or undefined
 */
export function priorityOf(line: NotesLine | null): Priority | undefined {
  const value = valueOf(line, PRIORITY)?.trim();
  const at = PRIORITY_WORDS.indexOf(value as (typeof PRIORITY_WORDS)[number]);
  return at < 0 ? undefined : ((at + 1) as Priority);
}

/**
 * The line with its priority set; undefined removes it, a value this card did not know included.
 *
 * @param line - The line, or null for none
 * @param priority - The priority
 * @returns The line
 */
export function withPriority(line: NotesLine | null, priority: Priority | undefined): NotesLine {
  return withPair(
    line,
    PRIORITY,
    priority === undefined ? undefined : PRIORITY_WORDS[priority - 1],
  );
}

/**
 * Whether two notes say the same, line breaks and spaces at their ends aside, which some apps trim.
 *
 * @param a - Notes
 * @param b - Other notes
 * @returns Whether they do
 */
export const sameBody = (a: string | null | undefined, b: string | null | undefined): boolean =>
  (a ?? '').trim() === (b ?? '').trim();

/**
 * Whether two lists of assignees name the same people, in any order.
 *
 * @param a - Tokens
 * @param b - Other tokens
 * @returns Whether they do
 */
export function sameAssignees(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((token) => right.has(token));
}

/**
 * Whether two lists of assignees are the same, in the same order: what decides whether an edit
 * changed them, since the line keeps the order they were picked in (backlog item 849). Whether a
 * change elsewhere meanwhile stops a write is {@link sameAssignees}'s, in any order.
 *
 * @param a - Tokens
 * @param b - Other tokens
 * @returns Whether they are
 */
export function sameAssigneeOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((token, at) => token === b[at]);
}

/**
 * Whether two notes hold the same notes and the same line, spaces aside: what a snapshot must show
 * of notes sent, so an integration that dropped the line, or cut it short, never reads as done.
 *
 * @param a - Notes as stored
 * @param b - Other notes as stored
 * @returns Whether they do
 */
export function sameNotes(a: string | null, b: string | null): boolean {
  const left = parseNotes(a);
  const right = parseNotes(b);
  const pairs = (line: NotesLine | null) =>
    (line?.pairs ?? [])
      .map(
        ([key, value]) =>
          `${key}=${value
            .split(',')
            .map((part) => part.trim())
            .join(',')}`,
      )
      .sort()
      .join(';');
  return sameBody(storedBody(left), storedBody(right)) && pairs(left.line) === pairs(right.line);
}
