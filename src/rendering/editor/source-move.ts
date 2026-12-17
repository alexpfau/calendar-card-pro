/**
 * Moving one calendar entry or to-do list by its handle in All Calendars & Lists (backlog item
 * 852): within its profile, and into another one at a place of the user's choosing. What a place
 * is and what a drop writes, with no DOM; the element draws the handle and follows the pointer.
 *
 * - **Places are between units.** A profile's lists are one unit each. Its calendars are one unit
 *   per calendar, every entry of that calendar under the profile together, in the order of the
 *   first: within its own profile a calendar's entries move together, so none passes another.
 * - **Into another profile, one entry moves alone.** Where that profile already shows the same
 *   calendar, the entry's one place there is after that calendar's entries, as Move & Copy's
 *   re-pointed entry joins its calendar.
 * - **Calendars stay among calendars, and lists among lists.**
 * - **A drop writes through Move & Copy's own move** (`move-copy.ts` › `apply`), then puts the
 *   unit at its place in the profile it landed in, as one change: membership and order are undone
 *   together. Writing the profile's units back in order also brings a calendar's entries a hand
 *   edit had split apart back together, as the editor's other list operations do.
 */

import * as MoveCopy from './move-copy';
import * as Profiles from './profiles';
import type * as Types from '../../config/types';

type Tree = Profiles.Tree;

/** A place a calendar entry or list can be dropped at. */
export interface Slot {
  /** The profile, by id. */
  readonly profile: string;
  /** Its place among the profile's units of its kind, the one moving left out, from zero. */
  readonly at: number;
  /** How many places that profile offers: its other units of the kind, and one. */
  readonly of: number;
  /**
   * The one place in a profile that shows the same calendar already: after that calendar's
   * entries, beside which it joins.
   */
  readonly join?: boolean;
}

/** A profile's calendar or list, as it moves: its entity and the entries it holds, by key. */
interface Unit {
  readonly entity: string;
  /** The entries' keys, a calendar's; a list holds none. */
  readonly keys: ReadonlyArray<number>;
}

/** A source's kind as Move & Copy names it. */
const kindOf = (source: MoveCopy.Source): MoveCopy.Item['kind'] =>
  source.kind === 'entry' ? 'calendar' : 'list';

/**
 * A profile's units of a kind, in order: each list, or each calendar with every entry of it under
 * the profile, in the order of its first.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @param kind - Calendars or lists
 * @returns The units
 */
function unitsOf(tree: Tree, id: string, kind: MoveCopy.Item['kind']): Unit[] {
  const units: Array<{ entity: string; keys: number[] }> = [];
  for (const item of MoveCopy.itemsOf(tree)) {
    if (item.owner !== id || item.kind !== kind) continue;
    if (item.source.kind !== 'entry') {
      units.push({ entity: item.entity, keys: [] });
      continue;
    }
    const unit = units.find((each) => each.entity === item.entity);
    if (unit === undefined) units.push({ entity: item.entity, keys: [item.source.key] });
    else unit.keys.push(item.source.key);
  }
  return units;
}

/**
 * The unit a source moves as within its own profile: a list, or every entry of its calendar
 * there.
 *
 * @param units - Its profile's units of its kind
 * @param source - The source
 * @returns Its place among them, or -1 where the profile does not hold it
 */
function ownPlace(units: ReadonlyArray<Unit>, source: MoveCopy.Source): number {
  return units.findIndex((unit) =>
    source.kind === 'entry' ? unit.keys.includes(source.key) : unit.entity === source.entity,
  );
}

/**
 * Every place a source can be dropped at, in card order: profile by profile, each profile's places
 * among its units of the source's kind, from the first to after the last.
 *
 * @param tree - The working form and its keys
 * @param source - What moves
 * @returns The places; none where the card no longer holds it
 */
export function slotsFor(tree: Tree, source: MoveCopy.Source): Slot[] {
  const item = MoveCopy.itemOf(MoveCopy.itemsOf(tree), source);
  if (item?.owner === undefined) return [];
  const kind = kindOf(source);
  const slots: Slot[] = [];
  for (const profile of Profiles.profilesOf(tree.config)) {
    const units = unitsOf(tree, profile.id, kind);
    if (profile.id === item.owner) {
      const own = ownPlace(units, source);
      const others = units.filter((_, at) => at !== own);
      for (let at = 0; at <= others.length; at++) {
        slots.push({ profile: profile.id, at, of: others.length + 1 });
      }
      continue;
    }
    const same = kind === 'calendar' ? units.findIndex((u) => u.entity === item.entity) : -1;
    if (same >= 0) {
      slots.push({ profile: profile.id, at: same + 1, of: 1, join: true });
      continue;
    }
    for (let at = 0; at <= units.length; at++) {
      slots.push({ profile: profile.id, at, of: units.length + 1 });
    }
  }
  return slots;
}

/**
 * Where a source stands now, among {@link slotsFor}.
 *
 * @param slots - Its places
 * @param tree - The working form and its keys
 * @param source - What moves
 * @returns The index of its own place, or -1
 */
export function currentSlot(
  slots: ReadonlyArray<Slot>,
  tree: Tree,
  source: MoveCopy.Source,
): number {
  const item = MoveCopy.itemOf(MoveCopy.itemsOf(tree), source);
  if (item?.owner === undefined) return -1;
  const at = ownPlace(unitsOf(tree, item.owner, kindOf(source)), source);
  return slots.findIndex((slot) => slot.profile === item.owner && slot.at === at);
}

/**
 * Whether two places are the same.
 *
 * @param a - A place
 * @param b - Another
 * @returns True where both name one profile and one place in it
 */
export function sameSlot(a: Slot | undefined, b: Slot | undefined): boolean {
  return a !== undefined && b !== undefined && a.profile === b.profile && a.at === b.at;
}

/**
 * The Move & Copy flow a drop into another profile is: one source moved there.
 *
 * @param source - What moves
 * @param profile - Where to, by id
 * @returns The flow, at its review
 */
export function moveFlow(source: MoveCopy.Source, profile: string): MoveCopy.Flow {
  return {
    ...MoveCopy.start('drag', [source]),
    step: 'review',
    action: 'move',
    target: profile,
  };
}

/** What a drop into another profile changes, as Move & Copy's review reads it. */
export interface Effect {
  /** What it takes from the profile it lands in, in Move & Copy's order. */
  readonly changes: ReadonlyArray<MoveCopy.Look>;
  /** Whether more people may see it there, which asks first. */
  readonly widens: boolean;
  /** The profile it leaves, by id. */
  readonly from: string;
}

/**
 * What dropping a source at a place changes: nothing within its own profile, else Move & Copy's
 * review of the same move.
 *
 * @param tree - The working form and its keys
 * @param source - What moves
 * @param slot - Where
 * @param hass - Home Assistant, for the names an avatar is compared by
 * @returns The effect, or undefined within its own profile
 */
export function effectOf(
  tree: Tree,
  source: MoveCopy.Source,
  slot: Slot,
  hass?: Pick<Types.Hass, 'states'> | null,
): Effect | undefined {
  const item = MoveCopy.itemOf(MoveCopy.itemsOf(tree), source);
  if (item?.owner === undefined || item.owner === slot.profile) return undefined;
  const review = MoveCopy.reviewOf(moveFlow(source, slot.profile), tree, hass);
  return {
    changes: review.items[0]?.changes ?? [],
    widens: review.widens,
    from: item.owner,
  };
}

/**
 * The tree with a source dropped at a place: moved into the place's profile where it is another
 * one, then its unit put at the place among the profile's units, as one change. A drop where it
 * stands changes nothing.
 *
 * @param tree - The working form and its keys
 * @param source - What moves
 * @param slot - Where, one of {@link slotsFor}
 * @returns The tree, and the profile the move left empty, where it did
 */
export function place(
  tree: Tree,
  source: MoveCopy.Source,
  slot: Slot,
): { readonly tree: Tree; readonly emptied?: string } {
  const slots = slotsFor(tree, source);
  const own = currentSlot(slots, tree, source);
  if (own < 0 || !slots.some((each) => sameSlot(each, slot)) || sameSlot(slots[own], slot)) {
    return { tree };
  }
  const kind = kindOf(source);
  const across = slots[own].profile !== slot.profile;
  let next = tree;
  let emptied: string | undefined;
  if (across) {
    const applied = MoveCopy.apply(moveFlow(source, slot.profile), tree, () => -1);
    next = applied.tree;
    emptied = applied.emptied[0];
  }
  const units = unitsOf(next, slot.profile, kind);
  // Where it joins its calendar there, the move has put it last among that calendar's entries;
  // writing the units back draws them together.
  if (slot.join) {
    return { tree: reordered(next, slot.profile, kind, units), ...(emptied ? { emptied } : {}) };
  }
  let mover: Unit;
  let rest: Unit[];
  if (!across) {
    mover = units[ownPlace(units, source)];
    rest = units.filter((unit) => unit !== mover);
  } else if (source.kind === 'entry') {
    // Into another profile an entry moves alone.
    mover = { entity: '', keys: [source.key] };
    rest = units
      .map((unit) => ({ ...unit, keys: unit.keys.filter((key) => key !== source.key) }))
      .filter((unit) => unit.keys.length > 0);
  } else {
    mover = { entity: source.entity, keys: [] };
    rest = units.filter((unit) => unit.entity !== source.entity);
  }
  const order = [...rest];
  order.splice(Math.min(slot.at, rest.length), 0, mover);
  return { tree: reordered(next, slot.profile, kind, order), ...(emptied ? { emptied } : {}) };
}

/**
 * The tree with one profile's calendars or lists written in an order of units, every other
 * profile's left where it stands.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @param kind - Calendars or lists
 * @param order - The units, in their new order
 * @returns The tree
 */
function reordered(tree: Tree, id: string, kind: MoveCopy.Item['kind'], order: Unit[]): Tree {
  if (kind !== 'calendar') {
    const lists = Array.isArray(tree.config.todo_lists)
      ? (tree.config.todo_lists as unknown[])
      : [];
    const mine = lists.filter((item) => Profiles.ownerOf(item) === id);
    const byEntity = new Map(mine.map((item) => [Profiles.entityOf(item), item]));
    const sorted = order.flatMap((unit) => {
      const item = byEntity.get(unit.entity);
      return item === undefined ? [] : [item];
    });
    let n = 0;
    const next = lists.map((item) => (Profiles.ownerOf(item) === id ? sorted[n++] : item));
    return { config: { ...tree.config, todo_lists: next }, keys: tree.keys };
  }
  const entities = Array.isArray(tree.config.entities) ? (tree.config.entities as unknown[]) : [];
  const byKey = new Map(tree.keys.map((key, index) => [key, entities[index]]));
  const sortedKeys = order.flatMap((unit) => unit.keys);
  let n = 0;
  const keys = tree.keys.map((key, index) =>
    Profiles.ownerOf(entities[index]) === id ? sortedKeys[n++] : key,
  );
  return {
    config: { ...tree.config, entities: keys.map((key) => byKey.get(key)) },
    keys,
  };
}

/**
 * Where a place is drawn among the rows: before a row, after one, or right under a profile's head
 * where it shows no row to stand by. Rows are named as Move & Copy keys them (`entry:10`,
 * `list:todo.anna`).
 */
export type Anchor =
  { readonly before: string } | { readonly after: string } | { readonly head: string };

/**
 * Where each place is drawn: before the first row of the unit it stands before, else after the
 * profile's last row of the kind, else after its last calendar for a list, else under its head.
 * The rows that move are left out.
 *
 * @param tree - The working form and its keys
 * @param source - What moves
 * @param slots - Its places
 * @returns Each place's anchor, in order
 */
export function anchorsOf(
  tree: Tree,
  source: MoveCopy.Source,
  slots: ReadonlyArray<Slot>,
): Anchor[] {
  const items = MoveCopy.itemsOf(tree);
  const item = MoveCopy.itemOf(items, source);
  const kind = kindOf(source);
  const moving = new Set(
    item?.owner === undefined
      ? []
      : movingKeys(tree, source, { profile: item.owner, at: 0, of: 1 }),
  );
  return slots.map((slot) => {
    const units = unitsOf(tree, slot.profile, kind).filter((unit) =>
      unit.keys.length > 0
        ? unit.keys.some((key) => !moving.has(MoveCopy.sourceKey({ kind: 'entry', key })))
        : !moving.has(MoveCopy.sourceKey({ kind: 'list', entity: unit.entity })),
    );
    const firstOf = (unit: Unit) =>
      unit.keys.length > 0
        ? MoveCopy.sourceKey({
            kind: 'entry',
            key: unit.keys.find((key) => !moving.has(`entry:${key}`))!,
          })
        : MoveCopy.sourceKey({ kind: 'list', entity: unit.entity });
    if (slot.join) {
      const same = units[slot.at - 1];
      const last = same.keys[same.keys.length - 1];
      return { after: MoveCopy.sourceKey({ kind: 'entry', key: last }) };
    }
    if (slot.at < units.length) return { before: firstOf(units[slot.at]) };
    // The last row as the page draws it: each calendar's entries together, in the order of its
    // first, so the last unit's last entry, not the card's last item.
    const lastOf = (list: ReadonlyArray<Unit>): string | undefined => {
      const unit = list[list.length - 1];
      if (unit === undefined) return undefined;
      if (unit.keys.length === 0) return MoveCopy.sourceKey({ kind: 'list', entity: unit.entity });
      const keys = unit.keys.filter((key) => !moving.has(`entry:${key}`));
      return keys.length === 0 ? undefined : `entry:${keys[keys.length - 1]}`;
    };
    const calendarUnits = unitsOf(tree, slot.profile, 'calendar').filter((unit) =>
      unit.keys.some((key) => !moving.has(`entry:${key}`)),
    );
    const last = lastOf(units) ?? (kind !== 'calendar' ? lastOf(calendarUnits) : undefined);
    return last === undefined ? { head: slot.profile } : { after: last };
  });
}

/**
 * The rows a drop at a place moves, as Move & Copy keys them: every entry of the calendar within
 * its own profile, the entry alone into another, or the list.
 *
 * @param tree - The working form and its keys
 * @param source - What moves
 * @param slot - Where it goes
 * @returns The rows' keys
 */
export function movingKeys(tree: Tree, source: MoveCopy.Source, slot: Slot): string[] {
  if (source.kind !== 'entry') return [MoveCopy.sourceKey(source)];
  const item = MoveCopy.itemOf(MoveCopy.itemsOf(tree), source);
  if (item?.owner === undefined || item.owner !== slot.profile) return [MoveCopy.sourceKey(source)];
  const units = unitsOf(tree, item.owner, 'calendar');
  const own = units[ownPlace(units, source)];
  return (own?.keys ?? [source.key]).map((key) => MoveCopy.sourceKey({ kind: 'entry', key }));
}
