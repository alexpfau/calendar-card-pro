/**
 * Whether two names are the same, and whether words say a name: what the card and `todos.js` ask so
 * an accessible name says whose something is once (backlog item 783). Pure; the card imports it too.
 */

/** A name as it is compared: trimmed, one space between words, in one case. */
const fold = (name: string): string => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** A character that continues a word. */
const inWord = (character: string): boolean => /[\p{L}\p{N}\p{M}]/u.test(character);

/** An entity's id, which stands for a calendar or a list Home Assistant has no name for. */
const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

/**
 * Whether two names are the same one.
 *
 * @param a - A name
 * @param b - Another
 * @returns True where they read alike
 */
export function sameName(a: string, b: string): boolean {
  return fold(a) === fold(b);
}

/**
 * Whether words say a name: hold it whole, not as a part of a longer word. An entity's id says
 * none but itself.
 *
 * @param words - The words
 * @param name - The name
 * @returns True where they do
 */
export function saysName(words: string, name: string): boolean {
  const text = fold(words);
  const sought = fold(name);
  if (sought === '' || text === sought) return true;
  if (ENTITY_ID.test(text)) return false;
  for (let at = text.indexOf(sought); at >= 0; at = text.indexOf(sought, at + 1)) {
    const before = Array.from(text.slice(0, at)).pop() ?? '';
    const after = Array.from(text.slice(at + sought.length))[0] ?? '';
    if (!inWord(before) && !inWord(after)) return true;
  }
  return false;
}

/**
 * A profile's name and that of one of its several calendars or lists, as whose something is: both,
 * or the calendar's or list's alone where it says the profile's already, as "Anna Work" says Anna.
 *
 * @param profile - The profile's name
 * @param source - The calendar's or list's name
 * @returns The names, in order
 */
export function ownerAndSource(profile: string, source: string): string[] {
  return saysName(source, profile) ? [source] : [profile, source];
}
