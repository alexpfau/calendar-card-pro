/**
 * A to-do card's configuration in full: each list with its name, color and whether it shows on
 * calendar days; the `todos:` block with its lock and the sidebar's row minimum; and every warning
 * about what was written. Their defaults, {@link TODO_DEFAULTS}, live here too.
 *
 * Read by `todos.js`, which only a card with lists loads, and by the editor; never by the card's
 * eager bundle, which decides only what a card must know before `todos.js` arrives
 * (`config/todo-config.ts`). It imports nothing from the card at run time, so `todos.js` stays
 * free of the card's modules: a warning goes through the function its caller passes.
 */

import type * as Types from '../config/types';
import type { LabelType } from '../utils/helpers';

/**
 * The to-do options' defaults: the `todo_lists` and `todos` keys, and the toolbar's `todos`.
 *
 * Kept here rather than in `DEFAULT_CONFIG`, deliberately. Merged into every card, they would
 * change the configuration of cards without lists: the editor writes default keys in their
 * order, so a YAML holding `todo_lists: []` would come back reordered, and a toolbar block's new
 * default member would change what minimizing keeps. `check-docs.mjs` reconciles them with the
 * reference as it does `DEFAULT_CONFIG`.
 */
export const TODO_DEFAULTS = {
  todo_lists: undefined,
  todos: {
    show_completed: true,
    sidebar: 'auto',
    sidebar_mode: 'lists',
    sidebar_min_rows: 2,
    allow_edit: true,
    allow_delete: true,
  },
  toolbar: {
    todos: true,
  },
} as const;

/**
 * The `todos:` block, resolved member by member, with the YAML's own names. Its `allow_edit` and
 * `allow_delete` are the lock; the full-size overlay's card takes its opener's whole setup, so its
 * lock is its opener's and nothing in `overlay:` can widen it.
 */
export type ResolvedTodos = Readonly<Required<Types.TodosConfig>>;

/** Where a warning goes; the card's `Logger.warn` in `todos.js`, nowhere in the editor. */
export type Warn = (message: string, about: unknown) => void;

const TODO_ID = /^todo\.[a-z0-9_]+$/;

const isBlock = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Non-empty text, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/** The shapes `label_type` names, as `utils/helpers.ts` › `isLabelType` reads them. */
const LABEL_TYPES: ReadonlyArray<unknown> = ['none', 'text', 'icon', 'image'];

/**
 * A list's `label` as the card reads a calendar's: a non-empty string, or a list of its non-empty
 * strings, which may be empty. Anything else is no label.
 *
 * @param value - `label` as written
 * @returns The label, or undefined
 */
function labelOf(value: unknown): string | string[] | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (!Array.isArray(value)) return undefined;
  return value.filter((part): part is string => typeof part === 'string' && part !== '');
}

/**
 * The lists `todo_lists` names, normalized: each entry an object, its entity a `todo.*` id, the
 * first of a repeated entity kept. Absent, `null` or `[]` is no list; a single string is one, and
 * any other value that is no list is ignored. An entry without a valid entity is dropped, and a
 * member of the wrong type reads as its default, each with a warning.
 *
 * @param value - `todo_lists` as written
 * @param warn - Where warnings go
 * @returns The lists, in the order written
 */
export function normalizeTodoLists(value: unknown, warn?: Warn): Types.TodoListConfig[] {
  const lists: Types.TodoListConfig[] = [];
  const items = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  if (value != null && typeof value !== 'string' && !Array.isArray(value)) {
    warn?.('todo_lists is no list:', value);
  }
  for (const item of items as unknown[]) {
    const entry: Types.TodoListEntry =
      typeof item === 'string' ? { entity: item } : isBlock(item) ? item : {};
    const { entity, name, color, show_in_calendar: onDays, lane } = entry;
    const { label, label_type: labelType, label_icon_color: iconColor } = entry;
    if (typeof entity !== 'string' || !TODO_ID.test(entity)) {
      warn?.('todo_lists entry names no todo.* entity:', item);
      continue;
    }
    if (lists.some((list) => list.entity === entity)) continue;
    if (
      (name != null && !text(name)) ||
      (color != null && !text(color)) ||
      (onDays !== undefined && typeof onDays !== 'boolean') ||
      (lane != null && !text(lane)) ||
      (label != null && label !== '' && labelOf(label) === undefined) ||
      (labelType != null && !LABEL_TYPES.includes(labelType)) ||
      (iconColor != null && !text(iconColor))
    ) {
      warn?.('todo_lists entry reads a member as its default:', item);
    }
    lists.push({
      entity,
      name: text(name),
      color: text(color),
      show_in_calendar: onDays !== false,
      lane: text(lane)?.trim(),
      label: labelOf(label),
      label_type: LABEL_TYPES.includes(labelType) ? (labelType as LabelType) : undefined,
      label_icon_color: text(iconColor),
    } satisfies Types.EveryMember<Types.TodoListConfig>);
  }
  return lists;
}

/**
 * The lane a list's to-dos are drawn in (spec §5): the one its `lane` names by the lane's own key,
 * else the lane its first entry draws the calendar it names into; none where it names neither. A
 * lane's key is an entry's `lane`, trimmed, else its calendar's id, as `utils/lanes.ts` › `laneKey`
 * reads it, which `todos.js` cannot import.
 *
 * @param lane - The list's `lane`
 * @param entities - The card's calendar entries
 * @returns The lane's key, or undefined
 */
export function listLane(
  lane: string | undefined,
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
): string | undefined {
  if (!lane) return undefined;
  const key = (entry: string | Types.EntityConfig) => {
    if (typeof entry === 'string') return entry;
    const own = typeof entry.lane === 'string' ? entry.lane.trim() : '';
    return own !== '' ? own : entry.entity;
  };
  const entries = entities ?? [];
  if (entries.some((entry) => key(entry) === lane)) return lane;
  const calendar = entries.find(
    (entry) => (typeof entry === 'string' ? entry : entry.entity) === lane,
  );
  return calendar === undefined ? undefined : key(calendar);
}

/** The values each enumerated `todos:` member accepts; every other member is a boolean. */
const CHOICES: Readonly<Record<string, ReadonlyArray<unknown>>> = {
  sidebar: ['auto', 'open', 'closed'],
  sidebar_mode: ['lists', 'today'],
};

/**
 * The `todos:` block, member by member; a value of the wrong kind reads as the default, with a
 * warning, as `resolveToolbar` reads a typo, so a wall card never looks locked when it is not.
 * `sidebar_min_rows` is rounded down into 1 to 10.
 *
 * @param block - `todos` as written
 * @param warn - Where warnings go
 * @returns The block, resolved
 */
export function resolveTodos(block: unknown, warn?: Warn): ResolvedTodos {
  const written = isBlock(block) ? block : {};
  const resolved: Record<string, unknown> = { ...TODO_DEFAULTS.todos };
  for (const key of Object.keys(resolved)) {
    const value = written[key];
    if (value === undefined) continue;
    const valid =
      key === 'sidebar_min_rows'
        ? typeof value === 'number' && Number.isFinite(value)
          ? Math.min(10, Math.max(1, Math.floor(value)))
          : undefined
        : (CHOICES[key] ?? [true, false]).includes(value)
          ? value
          : undefined;
    if (valid !== undefined) resolved[key] = valid;
    if (valid !== value) warn?.(`todos.${key} reads as ${String(resolved[key])}:`, value);
  }
  return resolved as ResolvedTodos;
}
