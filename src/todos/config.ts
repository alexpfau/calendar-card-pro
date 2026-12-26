/**
 * A to-do card's configuration in full: each list with its name, color and whether it shows on
 * calendar days; the `todos:` block with its lock and the sidebar's row minimum; and every warning
 * about what was written. Their defaults, {@link TODO_DEFAULTS}, live here too.
 *
 * Read by `todos.js`, which only a card with lists loads, and by the editor; never by the card's
 * eager bundle, which decides only what a card must know before `todos.js` arrives
 * (`config/todo-config.ts`). It shares the id predicate with the eager card but keeps warnings
 * behind a function its caller passes, so `todos.js` does not need the card's logger.
 */

import { CALENDAR_ID, isTodoListId } from './id';
import { readLabel } from './label-parts';
import { fixedSidebarWidth } from './sidebar-width';
import type * as Types from '../config/types';
import type { LabelType } from '../utils/helpers';

/** The orders a to-do list page can draw, in the order the Sort by menu and the editor list them. */
export const TODO_SORT_ORDERS = ['due_date', 'alphabetical', 'custom'] as const;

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
    default_sort: 'due_date',
    show_notes: true,
    all_min_rows: 5,
    sidebar: 'auto',
    sidebar_mode: 'lists',
    sidebar_min_rows: 1,
    sidebar_list_switcher: false,
    sidebar_width: undefined,
    sidebar_density: 'default',
    sidebar_list_name_font_size: undefined,
    sidebar_list_name_color: undefined,
    sidebar_todo_font_size: undefined,
    sidebar_todo_color: undefined,
    sidebar_secondary_font_size: undefined,
    sidebar_secondary_color: undefined,
    sidebar_row_height: undefined,
    allow_edit: true,
    allow_delete: true,
    view_in: 'card',
    assignees: true,
    priority: undefined,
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
export type ResolvedTodos = Types.ResolvedTodosConfig;

/** Where a warning goes; the card's `Logger.warn` in `todos.js`, nowhere in the editor. */
export type Warn = (message: string, about: unknown) => void;

const isBlock = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Non-empty text, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/** The shapes `label_type` names, as `utils/helpers.ts` › `isLabelType` reads them. */
const LABEL_TYPES: ReadonlyArray<unknown> = ['none', 'text', 'icon', 'image', 'tag'];

/** A `text_scale` a calendar's events are drawn at, as `TextScale.textScaleOf` reads one: 1 is none. */
const scaleOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value !== 1
    ? value
    : undefined;

/** A list's `label` as the card reads a calendar's (`label-parts.ts` › `readLabel`). */
const labelOf = readLabel;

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
    const { entity, name, color, show_in_calendar: onDays, hide_when_empty: veils, lane } = entry;
    const { label, label_type: labelType, label_icon_color: iconColor } = entry;
    const link = entry.link_calendar;
    const visibility = entry.visibility;
    const scale = entry.text_scale;
    const showAvatar = entry.show_avatar;
    const belongsTo = entry.belongs_to;
    if (!isTodoListId(entity)) {
      warn?.('todo_lists entry names no todo.* entity:', item);
      continue;
    }
    if (lists.some((list) => list.entity === entity)) continue;
    if (
      (name != null && !text(name)) ||
      (color != null && !text(color)) ||
      (onDays !== undefined && typeof onDays !== 'boolean') ||
      (veils !== undefined && typeof veils !== 'boolean') ||
      (lane != null && !text(lane)) ||
      (label != null && label !== '' && labelOf(label) === undefined) ||
      (labelType != null && !LABEL_TYPES.includes(labelType)) ||
      (iconColor != null && !text(iconColor)) ||
      (link != null && !(typeof link === 'string' && CALENDAR_ID.test(link.trim()))) ||
      (belongsTo != null && !text(belongsTo))
    ) {
      warn?.('todo_lists entry reads a member as its default:', item);
    }
    lists.push({
      entity,
      name: text(name),
      color: text(color),
      show_in_calendar: onDays !== false,
      hide_when_empty: veils === true || undefined,
      lane: text(lane)?.trim(),
      label: labelOf(label),
      label_type: LABEL_TYPES.includes(labelType) ? (labelType as LabelType) : undefined,
      label_icon_color: text(iconColor),
      link_calendar:
        typeof link === 'string' && CALENDAR_ID.test(link.trim()) ? link.trim() : undefined,
      // Read as a calendar entry's (`utils/visibility.ts` › `normalizeVisibility`, which `todos.js`
      // may not import): a list, one condition a list of one, an empty list none. The card judges
      // them; `todos.js` only carries them.
      visibility:
        visibility == null || (Array.isArray(visibility) && visibility.length === 0)
          ? undefined
          : ((Array.isArray(visibility)
              ? visibility
              : [visibility]) as Types.TodoListConfig['visibility']),
      // v7.2's reference, for the editor's legacy reading only (`config/migrate.ts` reads it).
      belongs_to: text(belongsTo)?.trim(),
      // Written by `config/profiles.ts` › `flattenProfiles` as a number above 0 other than 1.
      text_scale: scaleOf(scale),
      show_avatar: typeof showAvatar === 'boolean' ? showAvatar : undefined,
    } satisfies Types.EveryMember<Types.TodoListConfig>);
  }
  return lists;
}

/**
 * The lane a list's to-dos are drawn in (spec §5): the one its `lane` names by the lane's own key,
 * else the lane its first entry draws the calendar it names into, else, for a name no calendar
 * draws in, a lane of its own by that name (backlog item 494); none for a `calendar.*` id the card
 * does not hold. A lane's key is an entry's `lane`, trimmed, else its calendar's id, as
 * `utils/lanes.ts` › `laneKey` reads it, and a list's own lane is `listLanes`', neither of which
 * `todos.js` can import.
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
  if (calendar !== undefined) return key(calendar);
  return CALENDAR_ID.test(lane) ? undefined : lane;
}

/**
 * The lane everybody without one of their own shares (backlog item 970): `utils/lanes.ts` ›
 * `OTHERS_LANE`, which `todos.js` cannot import.
 */
const OTHERS_LANE = '\u001fothers';

/**
 * The lane drawn for a list's lane: its own, or the one everybody left out shares, as
 * `utils/lanes.ts` › `laneDrawnFor` says it for events.
 *
 * @param lane - The list's lane ({@link listLane})
 * @param config - The configuration drawn
 * @returns The key of the lane drawn, or undefined for a list without one
 */
export function listLaneDrawn(
  lane: string | undefined,
  config: Pick<Types.Config, '_shown'>,
): string | undefined {
  return lane !== undefined && config._shown?.lanesShown?.without.includes(lane)
    ? OTHERS_LANE
    : lane;
}

/**
 * Each list with what its `link_calendar` takes from the card's calendars (backlog item 481): the
 * label members and accent color of the calendar's first entry on the card, and its lane where
 * the list names none. The accent is the calendar's own, or `home-assistant` where the calendar
 * has none and the card's is that; a card-wide literal accent is no calendar's own. A list naming a
 * calendar the card does not hold is read as naming none, with a warning. Read once per
 * configuration by the card that holds the lists; the full-size overlay's card takes them as read,
 * so an `overlay:` block's own `entities` or `accent_color` cannot change them.
 *
 * @param lists - The lists, normalized
 * @param entities - The card's calendar entries
 * @param warn - Where warnings go
 * @param cardAccent - The card's own `accent_color`
 * @returns The lists, each with `linked` where it links one
 */
export function resolveLinks(
  lists: ReadonlyArray<Types.TodoListConfig>,
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
  warn?: Warn,
  cardAccent?: unknown,
): Types.ResolvedTodoList[] {
  return lists.map((list) => {
    const id = list.link_calendar;
    if (id === undefined) return list;
    const found = (entities ?? []).find(
      (entry) => (typeof entry === 'string' ? entry : entry?.entity) === id,
    );
    if (found === undefined) {
      warn?.(`todo_lists: ${list.entity} links a calendar the card does not show:`, id);
      return list;
    }
    const entry = typeof found === 'string' ? undefined : found;
    const label = labelOf(entry?.label);
    const linked: Types.LinkedCalendar = {
      entity: id,
      ...(label !== undefined && { label }),
      ...(LABEL_TYPES.includes(entry?.label_type) && {
        label_type: entry!.label_type as LabelType,
      }),
      ...(text(entry?.label_icon_color) !== undefined && {
        label_icon_color: entry!.label_icon_color,
      }),
      ...(text(entry?.accent_color) !== undefined
        ? { accent_color: entry!.accent_color }
        : cardAccent === FOLLOW_HOME_ASSISTANT && { accent_color: FOLLOW_HOME_ASSISTANT }),
      ...(cardAccent === FOLLOW_HOME_ASSISTANT &&
        text(entry?.accent_color) !== undefined && { fallbackAccent: FOLLOW_HOME_ASSISTANT }),
      ...(scaleOf(entry?.text_scale) !== undefined && { text_scale: entry!.text_scale }),
      // Under a v7.2 identity's look, `home-assistant` read its first source (editor's legacy reading).
      ...(text(entry?._lookFrom) !== undefined &&
        entry!._lookFrom !== id && { lookFrom: entry!._lookFrom }),
    };
    return { ...list, lane: list.lane ?? id, linked };
  });
}

/**
 * Each list with the look it draws under its profile (`Config._profiles`, which the card reads):
 * its color, its label behind the profile's avatar, and its scale. A list no profile of this card
 * holds draws as it would without one, a look handed over from another card's reading included:
 * the full-size card reads its own profiles.
 *
 * A look's accent written on a card whose `accent_color` is `home-assistant` falls back to the
 * registry color while its template has no value, as a linked calendar's did (`fallbackAccent`);
 * a full-size card keeps its opener's fallback, which its own `accent_color` cannot say.
 *
 * @param lists - The lists, their links resolved
 * @param looks - The lists under an identity, by entity id
 * @param cardAccent - The card's `accent_color`
 * @returns The lists
 */
export function withProfileLooks(
  lists: Types.ResolvedTodoList[],
  looks: Types.ProfileProjection['lists'] | undefined,
  cardAccent?: unknown,
): Types.ResolvedTodoList[] {
  return lists.map((list) => {
    const look = looks?.[list.entity]?.look;
    if (look !== undefined) {
      const fallback =
        list.look?.fallbackAccent ??
        (cardAccent === FOLLOW_HOME_ASSISTANT && text(look.accent_color) !== undefined
          ? FOLLOW_HOME_ASSISTANT
          : undefined);
      return {
        ...list,
        look: fallback !== undefined ? { ...look, fallbackAccent: fallback } : look,
      };
    }
    if (list.look === undefined) return list;
    // A list handed over with a look this card does not give it, as the full-size card's own
    // entries may decide: drawn as the card reads it.
    return { ...list, look: undefined };
  });
}

/** Resolve a link's colors for painting without changing what it holds. */
function paintedLink(
  linked: Types.LinkedCalendar,
  colorOf: (value: string | undefined) => string | undefined,
): Types.LinkedCalendar {
  const accent_color = colorOf(linked.accent_color) ?? linked.fallbackAccent;
  const label_icon_color = colorOf(linked.label_icon_color);
  return accent_color === linked.accent_color && label_icon_color === linked.label_icon_color
    ? linked
    : { ...linked, accent_color, label_icon_color };
}

/** Resolve the linked calendar's and the identity's colors for painting without changing them. */
export function resolveLinkColors(
  list: Types.ResolvedTodoList,
  colorOf: (value: string | undefined) => string | undefined,
): Types.ResolvedTodoList {
  const { linked, look } = list;
  const painted = linked && paintedLink(linked, colorOf);
  const lookPainted = look && paintedLink(look, colorOf);
  return painted === linked && lookPainted === look
    ? list
    : {
        ...list,
        ...(painted && { linked: painted }),
        ...(lookPainted && { look: lookPainted }),
      };
}

/**
 * The lists with each linked calendar's `text_scale` read off the first entry of that calendar
 * among `entities`: the card that draws them, whose events beside them are drawn at its scale. The
 * full-size overlay takes its opener's lists as read, but draws its own `entities` (backlog item
 * 680). Every other part of the link stays as read.
 *
 * @param lists - The lists, their links resolved
 * @param entities - The calendars of the card that draws them
 * @returns The lists, each linked one at its calendar's scale there
 */
export function scaledFor(
  lists: ReadonlyArray<Types.ResolvedTodoList>,
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
): Types.ResolvedTodoList[] {
  return lists.map((list) => {
    const linked = list.linked;
    if (!linked) return list;
    const entry = (entities ?? []).find(
      (each) => (typeof each === 'string' ? each : each?.entity) === linked.entity,
    );
    const scale = scaleOf(typeof entry === 'object' ? entry?.text_scale : undefined);
    if (scale === linked.text_scale) return list;
    const rescaled: { -readonly [K in keyof Types.LinkedCalendar]: Types.LinkedCalendar[K] } = {
      ...linked,
    };
    if (scale === undefined) delete rescaled.text_scale;
    else rescaled.text_scale = scale;
    return { ...list, linked: rescaled };
  });
}

/**
 * The label a list draws and whose entity `home-assistant` reads its icon from: its own, where it
 * writes one; none, where it writes a `label_type` alone, `none` or a shape it has no value for yet;
 * else its linked calendar's, with that calendar's shape and the list's own icon color over the
 * calendar's (backlog item 481). Any `label_type` ends the inheritance, as the visual editor reads
 * it (`inheritedLabel`).
 *
 * @param config - The list, its link resolved
 * @returns The label and its entity, or undefined
 */
export function listLabel(config: Types.ResolvedTodoList):
  | {
      readonly label: Pick<Types.TodoListConfig, 'label' | 'label_type' | 'label_icon_color'>;
      readonly from: string;
    }
  | undefined {
  // Under an identity with a look, its mark alone: the list's own and its link's rest.
  const look = config.look;
  if (look !== undefined) {
    if (look.label === undefined) return undefined;
    return {
      label: {
        label: look.label,
        label_type: look.label_type,
        label_icon_color: look.label_icon_color,
      },
      from: look.entity,
    };
  }
  if (config.label !== undefined) {
    return {
      label: {
        label: config.label,
        label_type: config.label_type,
        label_icon_color: config.label_icon_color,
      },
      from: config.entity,
    };
  }
  const linked = config.linked;
  if (config.label_type !== undefined || linked?.label === undefined) return undefined;
  return {
    label: {
      label: linked.label,
      label_type: linked.label_type,
      label_icon_color: config.label_icon_color ?? linked.label_icon_color,
    },
    from: linked.lookFrom ?? linked.entity,
  };
}

/** The values each enumerated `todos:` member accepts; every other member is a boolean. */
const CHOICES: Readonly<Record<string, ReadonlyArray<unknown>>> = {
  default_sort: TODO_SORT_ORDERS,
  sidebar: ['auto', 'open', 'closed'],
  sidebar_mode: ['lists', 'today'],
  view_in: ['card', 'full_size'],
  sidebar_density: ['default', 'compact'],
};

/** The style members that take a length, where a bare number means pixels as everywhere else. */
const LENGTHS: ReadonlySet<string> = new Set([
  'sidebar_list_name_font_size',
  'sidebar_todo_font_size',
  'sidebar_secondary_font_size',
  'sidebar_row_height',
]);

/** The style members that take a color. */
const COLORS: ReadonlySet<string> = new Set([
  'sidebar_list_name_color',
  'sidebar_todo_color',
  'sidebar_secondary_color',
]);

/**
 * A style member as written: text that is not empty, and for a length a number, or text that is
 * one, read as pixels, as `config.ts` › `coercePixelLength` reads the card's lengths. Text holding
 * `;`, `{` or `}` is no one CSS value, and Lit writes a style's first draw as one attribute, where
 * such text would add a declaration of its own, so it reads as none.
 *
 * @param key - The member
 * @param value - Its value as written
 * @returns The value, or undefined where it is none
 */
function styleValue(key: string, value: unknown): string | undefined {
  if (LENGTHS.has(key)) {
    if (typeof value === 'number') return Number.isFinite(value) ? `${value}px` : undefined;
    if (typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value))
      return `${value.trim()}px`;
  }
  const written = text(value)?.trim();
  return written && !/[;{}]/.test(written) ? written : undefined;
}

/**
 * The `todos:` block, member by member; a value of the wrong kind reads as the default, with a
 * warning, as `resolveToolbar` reads a typo, so a wall card never looks locked when it is not.
 * `sidebar_min_rows` and `all_min_rows` are rounded down into 1 to 10; a style member is any text that is one CSS
 * value, a length's bare number read as pixels.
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
      key === 'sidebar_min_rows' || key === 'all_min_rows'
        ? typeof value === 'number' && Number.isFinite(value)
          ? Math.min(10, Math.max(1, Math.floor(value)))
          : undefined
        : key === 'sidebar_width'
          ? fixedSidebarWidth(value)
          : LENGTHS.has(key) || COLORS.has(key)
            ? styleValue(key, value)
            : (CHOICES[key] ?? [true, false]).includes(value)
              ? value
              : undefined;
    if (valid !== undefined) resolved[key] = valid;
    // A style read as pixels or trimmed is what was meant; anything else read otherwise says so.
    const style = LENGTHS.has(key) || COLORS.has(key);
    if (style ? valid === undefined : valid !== value) {
      warn?.(`todos.${key} reads as ${String(resolved[key])}:`, value);
    }
  }
  return resolved as ResolvedTodos;
}

/**
 * The accent that follows Home Assistant's registry color, spelled out rather than imported:
 * `todos.js` imports nothing of the card (`utils/entity-colors.ts` › `ENTITY_COLOR_SENTINEL`).
 */
const FOLLOW_HOME_ASSISTANT = 'home-assistant';
