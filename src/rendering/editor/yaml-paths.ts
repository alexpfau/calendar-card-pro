/**
 * The YAML path a calendar entry's or a to-do list's setting has as the card is written
 * (backlog item 821): the editor holds each flat (`entities[3].label`), the YAML nests each under
 * its profile (`profiles[1].calendars[0].label`), a calendar's own color and its title color under
 * their names there (`color`, `event_color`). Stored Settings and search show it. A card the
 * editor holds without profiles keeps the flat path.
 *
 * DOM-free.
 */

import { OWNER, UNREAD_ACCENT, entityOf } from './profiles';

type Raw = Readonly<Record<string, unknown>>;

/** A calendar entry's keys, as a calendar child spells them. */
const CHILD_KEYS: Readonly<Record<string, string>> = {
  accent_color: 'color',
  color: 'event_color',
  [UNREAD_ACCENT]: 'accent_color',
};

const owner = (item: unknown): string | undefined =>
  typeof item === 'object' && item !== null && !Array.isArray(item)
    ? ((item as Record<string, unknown>)[OWNER] as string | undefined)
    : undefined;

/**
 * Where one calendar entry or list sits in the YAML: its profile's place and its own among that
 * profile's calendars or lists.
 *
 * @param raw - The editor's working form
 * @param list - `entities` or `todo_lists`
 * @param index - The item's place in that list
 * @returns Its place, or undefined where it sits under no profile the card holds
 */
export function nestedPlace(
  raw: Raw,
  list: 'entities' | 'todo_lists',
  index: number,
): { readonly profile: number; readonly at: number } | undefined {
  const heads = Array.isArray(raw.profiles) ? (raw.profiles as unknown[]) : undefined;
  const items = Array.isArray(raw[list]) ? (raw[list] as unknown[]) : [];
  const id = owner(items[index]);
  if (heads === undefined || id === undefined) return undefined;
  const profile = heads.findIndex(
    (head) => typeof head === 'object' && head !== null && (head as Raw).id === id,
  );
  if (profile < 0) return undefined;
  let at = 0;
  for (let n = 0; n < index; n++) {
    if (owner(items[n]) !== id) continue;
    // A list named again is read once, so it holds no place of its own.
    if (
      list === 'todo_lists' &&
      items.slice(0, n).some((each) => entityOf(each) === entityOf(items[n]))
    ) {
      continue;
    }
    at++;
  }
  return { profile, at };
}

/**
 * A calendar entry's or a list's setting's YAML path, as the card is written.
 *
 * @param raw - The editor's working form
 * @param list - `entities` or `todo_lists`
 * @param index - The item's place in that list
 * @param key - The setting's key as the editor holds it, or nothing for the item itself
 * @returns The path
 */
export function yamlPathOf(
  raw: Raw,
  list: 'entities' | 'todo_lists',
  index: number,
  key?: string,
): string {
  const place = nestedPlace(raw, list, index);
  if (place === undefined)
    return key === undefined ? `${list}[${index}]` : `${list}[${index}].${key}`;
  const child = list === 'entities' ? 'calendars' : 'todo_lists';
  const name = key === undefined ? undefined : list === 'entities' ? (CHILD_KEYS[key] ?? key) : key;
  const at = `profiles[${place.profile}].${child}[${place.at}]`;
  return name === undefined ? at : `${at}.${name}`;
}
