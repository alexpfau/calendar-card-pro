/**
 * The migration oracle (backlog item 821): what a card draws, read off its configuration by the
 * card's own resolvers, in terms that do not depend on how the configuration is shaped, so the
 * reading before migration and the reading after it can be compared source by source.
 *
 * The reading before is recorded, not computed: `tests/fixtures/profile-corpus-v72.json` holds the
 * frozen v7.2 resolver's reading of every corpus card, written by running the v7.2 card's own
 * functions (`normalizeEntities`, `applyIdentities`, `resolveLinks`, `withIdentityLooks`,
 * `listLabel`, `listLane`, `getEntityLabel`, the palette) at `feature/v7.2` c444abc1. This file
 * holds only what both sides share: the drawn shape, the viewer simulation, and the comparison.
 *
 * What a source draws: its label (parts, shape, icon color, picture height), its accent, its title
 * color, its scale, private, every other option, its lane (as the partition of sources sharing
 * one), Who Sees It (judged for every viewer the conditions name and one they do not), and its
 * chip (the partition of sources one chip shows and hides, with the chip's start state).
 */

/** One calendar entry, as drawn. */
export interface DrawnEntry {
  /** `entity#n`: the n-th entry of that calendar, in order. */
  readonly key: string;
  readonly label: string;
  readonly accent: string | null;
  readonly title: string | null;
  readonly private: boolean;
  readonly scale: number;
  readonly options: string;
  readonly lane: string;
  readonly unit: string;
  readonly listed: boolean;
  readonly startHidden: boolean;
  readonly visible: string;
}

/** One to-do list, as drawn. */
export interface DrawnList {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly scale: number;
  /** A lane's key, or `none` for the day's row. */
  readonly lane: string;
  readonly unit: string;
  readonly visible: string;
}

/** A card, as drawn. */
export interface DrawnCard {
  readonly viewers: ReadonlyArray<string>;
  readonly entries: ReadonlyArray<DrawnEntry>;
  readonly lists: ReadonlyArray<DrawnList>;
  /** Each chip's key, in the order the filter lists them. */
  readonly calendarOrder: ReadonlyArray<string>;
}

const isBlock = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a condition list holds for a viewer: `user` conditions and `and`, `or`, `not`; any
 * other condition reads as holding, as the corpus uses none it does not judge.
 *
 * @param conditions - The conditions
 * @param viewer - A user id
 * @returns Whether they hold
 */
export function holds(conditions: unknown, viewer: string): boolean {
  if (conditions === undefined || conditions === null) return true;
  const list = Array.isArray(conditions) ? conditions : [conditions];
  return list.every((condition) => {
    if (!isBlock(condition)) return true;
    const nested = condition.conditions;
    if (condition.condition === 'user') {
      return Array.isArray(condition.users) && condition.users.includes(viewer);
    }
    if (condition.condition === 'and') return holds(nested, viewer);
    if (condition.condition === 'or') {
      return Array.isArray(nested) && nested.some((each) => holds([each], viewer));
    }
    if (condition.condition === 'not') return !holds(nested, viewer);
    return true;
  });
}

/**
 * Every viewer a configuration's conditions name, and one they name nowhere.
 *
 * @param configs - Anything holding conditions
 * @returns The viewers, sorted
 */
export function viewersOf(...configs: unknown[]): string[] {
  const out = new Set(['nobody']);
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (isBlock(value)) {
      if (value.condition === 'user' && Array.isArray(value.users)) {
        for (const user of value.users) if (typeof user === 'string') out.add(user);
      }
      Object.values(value).forEach(walk);
    }
  };
  configs.forEach(walk);
  return [...out].sort();
}

/**
 * A verdict string, one character per viewer.
 *
 * @param viewers - The viewers
 * @param shows - Whether a viewer sees it
 * @returns `1` and `0`, in the viewers' order
 */
export function verdicts(
  viewers: ReadonlyArray<string>,
  shows: (viewer: string) => boolean,
): string {
  return viewers.map((viewer) => (shows(viewer) ? '1' : '0')).join('');
}

/**
 * A partition of keys by a value, as a canonical string: each class sorted, the classes sorted.
 *
 * @param items - Key and value pairs
 * @returns The partition
 */
function partition(items: ReadonlyArray<readonly [string, string]>): string[][] {
  const classes = new Map<string, string[]>();
  for (const [key, value] of items) classes.set(value, [...(classes.get(value) ?? []), key]);
  return [...classes.values()].map((each) => each.sort()).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** What the upgrade may change, and says so. */
export interface Allowed {
  /** Old chips the upgrade split, by any member key: their pieces may differ. */
  readonly splitUnits?: ReadonlyArray<string>;
  /** Whether the filter's order may change (disclosed on interleaved v7.2 cards). */
  readonly order?: boolean;
  /**
   * Entries and lists of a profile the upgrade gave an Automatic color other than the card's
   * accent (DESIGN A22, `receipt.automatic`), by key: their color may differ.
   */
  readonly recolored?: ReadonlyArray<string>;
}

/**
 * Every difference between two readings, as lines; none where the card draws the same.
 * Chips are compared as partitions that may only split, never merge, and only where allowed.
 *
 * @param before - The reading before migration
 * @param after - The reading after
 * @param allowed - What the upgrade says it changes
 * @returns The differences
 */
export function differences(before: DrawnCard, after: DrawnCard, allowed: Allowed = {}): string[] {
  const out: string[] = [];
  const viewers = [...new Set([...before.viewers, ...after.viewers])];
  if (viewers.length !== before.viewers.length || viewers.length !== after.viewers.length) {
    out.push(`viewers ${before.viewers.join(',')} → ${after.viewers.join(',')}`);
  }
  const keysOf = (items: ReadonlyArray<{ key: string }>) => items.map((item) => item.key).sort();
  for (const kind of ['entries', 'lists'] as const) {
    const a = keysOf(before[kind]);
    const b = keysOf(after[kind]);
    if (JSON.stringify(a) !== JSON.stringify(b))
      out.push(`${kind}: ${a.join(',')} → ${b.join(',')}`);
  }
  const recolored = new Set(allowed.recolored ?? []);
  const field = <T extends { key: string }>(
    kind: string,
    olds: ReadonlyArray<T>,
    news: ReadonlyArray<T>,
    names: ReadonlyArray<keyof T>,
  ) => {
    for (const old of olds) {
      const now = news.find((each) => each.key === old.key);
      if (!now) continue;
      for (const name of names) {
        if ((name === 'accent' || name === 'color') && recolored.has(old.key)) continue;
        if (JSON.stringify(old[name]) !== JSON.stringify(now[name])) {
          out.push(
            `${kind} ${old.key} ${String(name)}: ${JSON.stringify(old[name])} → ${JSON.stringify(now[name])}`,
          );
        }
      }
    }
  };
  field('entry', before.entries, after.entries, [
    'label',
    'accent',
    'title',
    'private',
    'scale',
    'options',
    'listed',
    'startHidden',
    'visible',
  ]);
  field(
    'list',
    before.lists.map((list) => ({ ...list, color: hueOf(list.color) })),
    after.lists.map((list) => ({ ...list, color: hueOf(list.color) })),
    ['label', 'color', 'scale', 'visible'],
  );
  // Lanes: the same sources share a lane, and the day's row keeps the same lists.
  const lanes = (card: DrawnCard) =>
    JSON.stringify(
      partition([
        ...card.entries.map((entry) => [entry.key, `lane:${entry.lane}`] as const),
        ...card.lists.map(
          (list) =>
            [list.key, list.lane === 'none' ? `none:${list.key}` : `lane:${list.lane}`] as const,
        ),
      ]),
    );
  if (lanes(before) !== lanes(after)) out.push(`lanes ${lanes(before)} → ${lanes(after)}`);
  // Chips: each chip after holds part of one chip before, and a chip splits only where allowed.
  const units = (card: DrawnCard) =>
    partition([
      ...card.entries.map((entry) => [entry.key, entry.unit] as const),
      ...card.lists.map((list) => [list.key, list.unit] as const),
    ]);
  const was = units(before);
  const now = units(after);
  for (const piece of now) {
    if (!was.some((old) => piece.every((key) => old.includes(key)))) {
      out.push(`chip merged: ${piece.join(',')}`);
    }
  }
  for (const old of was) {
    const pieces = now.filter((piece) => piece.some((key) => old.includes(key)));
    if (pieces.length > 1 && !old.some((key) => allowed.splitUnits?.includes(key))) {
      out.push(
        `chip split unannounced: ${old.join(',')} → ${pieces.map((p) => p.join('+')).join(' | ')}`,
      );
    }
  }
  if (!allowed.order) {
    const order = (card: DrawnCard) =>
      [...new Set(card.entries.map((entry) => entry.key.split('#')[0]))].join(',');
    if (order(before) !== order(after))
      out.push(`calendar order ${order(before)} → ${order(after)}`);
  }
  return out;
}

/** The keys a drawn entry reads apart; every other member of an entry is an option. */
const ENTRY_READ_APART: ReadonlySet<string> = new Set([
  'entity',
  'label',
  'label_type',
  'label_icon_color',
  'label_image_size',
  'accent_color',
  'color',
  'lane',
  'visibility',
  'private',
  'text_scale',
  'show_in_legend',
  'hidden_by_default',
  'belongs_to',
  'show_avatar',
  '_ownerId',
  '_lookFrom',
]);

/**
 * An entry's options as one string: every member it sets that the drawing does not read apart,
 * sorted.
 *
 * @param entry - A normalized entry
 * @returns The options
 */
export function entryOptions(entry: Record<string, unknown>): string {
  return JSON.stringify(
    Object.fromEntries(
      Object.keys(entry)
        .filter((key) => !ENTRY_READ_APART.has(key) && entry[key] !== undefined)
        .sort()
        .map((key) => [key, entry[key]]),
    ),
  );
}

/**
 * A drawn label as one string.
 *
 * @param parts - Its parts, in order
 * @param type - `label_type`
 * @param icon - `label_icon_color`
 * @param size - `label_image_size`, where a part is a picture
 * @param from - The entity a `home-assistant` part reads
 * @returns The label
 */
export function labelSignature(
  parts: ReadonlyArray<unknown>,
  type: unknown,
  icon: unknown,
  size?: unknown,
  from?: unknown,
): string {
  const drawsPicture = parts.some(
    (part) => typeof part === 'string' && (/^(\/|https?:)/.test(part) || /^person\./.test(part)),
  );
  // An icon color tints an icon only: `home-assistant`, an `mdi:` name, or any part forced to be one.
  const drawsIcon =
    type === 'icon' ||
    parts.some(
      (part) =>
        typeof part === 'string' && (part === 'home-assistant' || /^[a-z]+:[a-z0-9-]+$/.test(part)),
    );
  return JSON.stringify({
    parts,
    type: parts.length ? (type ?? null) : null,
    icon: drawsIcon ? (icon ?? null) : null,
    size: drawsPicture ? (size ?? null) : null,
    from: parts.includes('home-assistant') ? (from ?? null) : null,
  });
}

/**
 * A list's color as its hue: a palette color the lists mix for contrast (`color-mix(in srgb,
 * var(--x-color) …)`) reads as the theme color it mixes, which the upgrade writes by name where
 * the tree reorders the lists.
 *
 * @param color - A list's color as drawn
 * @returns Its hue
 */
export function hueOf(color: string): string {
  return (
    /^color-mix\(in srgb, (var\(--[a-z-]+-color\)) \d+%, var\(--primary-text-color\)\)$/.exec(
      color,
    )?.[1] ?? color
  );
}
