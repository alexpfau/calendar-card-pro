/**
 * The to-do cache: each list's last snapshot in `localStorage`, so a card with lists draws its
 * to-dos on its first frame on the next page load, as the event cache lets it draw its events,
 * while the list's subscription brings them up to date (spec §3.1).
 *
 * Kept by the rules of the event cache (`utils/events.ts`), not a scheme of its own: one entry per
 * list under a prefix (`TODO_CACHE_KEY_PREFIX`), the list's entity id and the card version,
 * so an entry another version wrote is never read; a timestamp, and nothing older than
 * `MAX_STALE_HOURS` drawn, an older entry removed as it is read; a malformed entry removed
 * rather than drawn; and a write counted only where what is read back is what was written.
 *
 * What is kept is the list's items as Home Assistant sent them, and they are read through the
 * store's own parser (`normalizeItems`), as a push is. Nothing card-specific is kept, so every card
 * holding the list draws its own order, names and colors from it. Writes never trust it: a list
 * drawn from here is not fresh until its subscription delivers, and every write waits for that
 * (`TodoOps.listGate`, `itemGate`), whatever the card's lock allows.
 *
 * The cache is keyed by Home Assistant, user and list, not by card, so a list a card no longer holds
 * is simply not read, a list another card adds reads only its own entry, and neither another
 * instance served from the same origin nor another person signed in on the device reads it. The
 * event cache is keyed by neither; to-dos are personal in a way a shared calendar is not.
 */

/**
 * The card's cache rules, as `config/constants.ts` writes them; `todos.js` imports nothing from
 * outside `src/todos/` at run time, so they are kept here, and `tests/todo-store.test.ts` holds
 * them equal.
 */
export const CACHE = {
  /** `CACHE.TODO_CACHE_KEY_PREFIX`. */
  TODO_CACHE_KEY_PREFIX: 'cache_todos_',
  /** `CACHE.MAX_STALE_HOURS`. */
  MAX_STALE_HOURS: 24,
};

/** Rewritten to the package version by the build, as `constants.ts` and `index.ts` are. */
const VERSION = { CURRENT: 'vPLACEHOLDER' };

/** A list's entry, as stored. */
interface TodoCacheEntry {
  readonly timestamp: number;
  readonly items: unknown[];
}

/**
 * Where a list's entry is kept: under the Home Assistant and the user whose list it is, so two
 * instances served from one origin, or two people signing in on one device, never draw each
 * other's to-dos.
 *
 * @param scope - The Home Assistant's URL and the user's id, as the store names its connection
 * @param listId - The list
 * @returns Its key
 */
export function todoCacheKey(scope: string, listId: string): string {
  return `${CACHE.TODO_CACHE_KEY_PREFIX}${scope}|${listId}_${VERSION.CURRENT}`;
}

/**
 * Whether a parsed value has the shape of an entry.
 *
 * @param value - Parsed from storage
 * @returns Whether it is one
 */
function isEntry(value: unknown): value is TodoCacheEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Partial<TodoCacheEntry>;
  return (
    typeof candidate.timestamp === 'number' &&
    Number.isFinite(candidate.timestamp) &&
    Array.isArray(candidate.items)
  );
}

/**
 * Removes a list's entry, where storage allows.
 *
 * @param scope - Whose it is (`todoCacheKey`)
 * @param listId - The list
 */
export function removeTodoCache(scope: string, listId: string): void {
  try {
    localStorage.removeItem(todoCacheKey(scope, listId));
  } catch {}
}

/**
 * A list's last snapshot, as Home Assistant sent its items: none where nothing is kept, the entry
 * is malformed, or it is older than `MAX_STALE_HOURS`, the last two removed.
 *
 * @param scope - Whose it is (`todoCacheKey`)
 * @param listId - The list
 * @param now - The moment
 * @returns `{ items }`, as a push carries them, or null
 */
export function readTodoCache(
  scope: string,
  listId: string,
  now = Date.now(),
): { items: unknown[] } | null {
  try {
    const stored = localStorage.getItem(todoCacheKey(scope, listId));
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (!isEntry(parsed) || now - parsed.timestamp >= CACHE.MAX_STALE_HOURS * 60 * 60 * 1000) {
      removeTodoCache(scope, listId);
      return null;
    }
    return { items: parsed.items };
  } catch {
    removeTodoCache(scope, listId);
    return null;
  }
}

/**
 * Keeps a list's snapshot. Confirmed by reading it back, as the event cache's writes are: storage
 * that drops a write without throwing would otherwise leave an older snapshot to be drawn.
 *
 * @param scope - Whose it is (`todoCacheKey`)
 * @param listId - The list
 * @param items - Its items, as Home Assistant sent them
 * @param now - The moment
 * @returns Whether this snapshot, and not an older one, is kept
 */
export function writeTodoCache(
  scope: string,
  listId: string,
  items: unknown[],
  now = Date.now(),
): boolean {
  try {
    const key = todoCacheKey(scope, listId);
    const serialized = JSON.stringify({ timestamp: now, items } satisfies TodoCacheEntry);
    localStorage.setItem(key, serialized);
    return localStorage.getItem(key) === serialized;
  } catch {
    return false;
  }
}
