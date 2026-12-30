/**
 * Calendar lanes: which lane each entry under `entities` belongs to, in what order the lanes
 * come, and which of them a layout draws.
 *
 * A lane is one calendar by default, keyed by its entity id. An entry's `lane` names a lane of
 * its own instead, so several calendars can share one person's lane (`lane: Anna` on Anna's
 * calendar and on her work calendar), and two entries of one calendar, each with its own filter,
 * can take a lane each.
 *
 * A to-do list's `lane` that names neither a calendar's lane nor a calendar on the card is a lane of
 * the lists' own (backlog item 494), after the calendars' lanes: a household list gets a lane
 * without a calendar to stand in for it, as `lane: Home` gives calendars one.
 *
 * 🚨 Identity only, and it has to stay that way. The editor imports this through
 * `config/view.ts`, which sizes a layout from the number of lanes, and anything that reaches the
 * card's label or date formatting from here drags Day.js and every locale into `editor.js`,
 * which `check:bundle` refuses. What a lane looks like (its name, its picture, its color) is
 * `rendering/lanes.ts`, which only the card imports.
 */

import { NO_LANE, entryFiltered, filterUnit } from '../config/profiles';
import type * as Types from '../config/types';

/** One lane, with the entries that draw into it. */
export interface Lane {
  /** The entry's `lane`, trimmed, or the calendar's entity id where it has none. */
  readonly key: string;

  /** The entries in the lane, in the order {@link canonicalEntries} gives. */
  readonly entries: ReadonlyArray<Types.EntityConfig>;

  /** The calendars in the lane, each once, in that order. */
  readonly entityIds: ReadonlyArray<string>;

  /**
   * The to-do lists whose own lane it is, in the order written: a lane no calendar draws in
   * ({@link listLanes}). Absent for a calendar's lane.
   */
  readonly lists?: ReadonlyArray<string>;
}

/**
 * The layouts that can draw lanes: List a column per lane beside its dates, Columns a row per
 * lane across its days, Grid a slice of every day's hours per lane.
 *
 * Month never does: its days are a few lines tall, with no room to divide.
 */
export const LANE_VIEWS: ReadonlySet<Types.EffectiveView> = new Set<Types.EffectiveView>([
  'list',
  'column',
  'grid',
]);

/**
 * The lane an entry draws into.
 *
 * @param entry - An entry under `entities`, normalized or as written
 * @returns Its `lane`, trimmed, else its calendar's entity id
 */
export function laneKey(entry: string | Types.EntityConfig): string {
  if (typeof entry === 'string') return entry;
  const lane = typeof entry.lane === 'string' ? entry.lane.trim() : '';
  return lane !== '' ? lane : entry.entity;
}

/**
 * The lane shared by everyone a viewer gives none of their own (backlog item 970), after all others.
 * `todos/config.ts` › `OTHERS_LANE` repeats it, which cannot import this. Led by a character no lane is
 * named with, so a lane somebody writes is never taken for it.
 */
export const OTHERS_LANE = '\u001fothers';

/** Who has a lane of their own on this device. */
type Split = Pick<Types.Config, '_shown'>;

/**
 * The lane drawn for a lane's key: its own, or the one everybody left out shares.
 *
 * @param key - The lane, by {@link laneKey}
 * @param config - The configuration drawn
 * @returns The key of the lane drawn
 */
export function laneDrawnFor(key: string, config: Split): string {
  return config._shown?.lanesShown?.without.includes(key) ? OTHERS_LANE : key;
}

/** The fewest lanes a card is drawn with where it has as many: a single one is none. */
export const LEAST_LANES = 2;

/**
 * Whom a card leaves without a lane of their own, so that two lanes stay for as long as there are two
 * to draw, the one the others share counting as one (backlog item 970). A choice made for a card that
 * has changed since can leave fewer: the first of those left out then get theirs back.
 *
 * @param chosen - Who is left out, and whether their lane is drawn
 * @param lanes - Every lane there is for this viewer, by key, in drawing order
 * @returns The same object where two are drawn; undefined where nobody is left out any more
 */
export function keepTwoLanes(
  chosen: Types.LanesShown,
  lanes: ReadonlyArray<string>,
): Types.LanesShown | undefined {
  const out = lanes.filter((key) => chosen.without.includes(key));
  const own = lanes.length - out.length;
  // With their lane drawn, one of its own beside it is enough, or everybody has theirs.
  const missing = LEAST_LANES - own - (chosen.others ? 1 : 0);
  if (missing <= 0 || out.length === 0) return chosen;
  const back = out.slice(0, missing);
  const without = chosen.without.filter((key) => !back.includes(key));
  return without.length === 0 ? undefined : { ...chosen, without };
}

/**
 * The lane an event draws into: its entry's, from the entry that admitted it, or the one it shares
 * with everybody left out.
 *
 * @param event - An event as `processEvents` stamped it
 * @param config - The configuration drawn
 * @returns The lane's key, or `''` for an event no entry admitted
 */
export function eventLaneKey(
  event: {
    _entityId?: string;
    _matchedConfig?: Pick<Types.EntityConfig, 'entity' | 'lane'>;
  },
  config: Split,
): string {
  return laneDrawnFor(
    event._matchedConfig ? laneKey(event._matchedConfig) : (event._entityId ?? ''),
    config,
  );
}

/**
 * The entries in the order the visual editor writes them: each profile's entries together,
 * or, for a flat list without profiles, each calendar's entries together,
 * the calendars in the order each first appears, and one calendar's entries in their own order.
 *
 * Grouping a calendar across profiles would pull a later profile's lane forward whenever
 * it repeats an earlier profile's calendar.
 *
 * @param entities - The card's entries, normalized or as written; malformed ones are skipped
 * @returns The entries, normalized to objects, regrouped
 */
export function canonicalEntries(
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
): Types.EntityConfig[] {
  const groups = new Map<string, Types.EntityConfig[]>();

  for (const entry of entities ?? []) {
    const object = typeof entry === 'string' ? { entity: entry } : entry;
    if (!object || typeof object !== 'object' || typeof object.entity !== 'string') continue;

    const key = object._ownerId ?? object.entity;
    const listed = groups.get(key);
    if (listed) listed.push(object);
    else groups.set(key, [object]);
  }

  return [...groups.values()].flat();
}

/**
 * Builds the lanes of a list of entries, in canonical order.
 *
 * @param entities - The card's entries, normalized or as written
 * @param include - Which entries take part; every entry by default
 * @returns The lanes, each with at least one entry
 */
export function buildLanes(
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
  include: (entry: Types.EntityConfig) => boolean = () => true,
): Lane[] {
  const lanes = new Map<string, { entries: Types.EntityConfig[]; entityIds: string[] }>();

  for (const entry of canonicalEntries(entities)) {
    if (!include(entry)) continue;

    const key = laneKey(entry);
    if (key === NO_LANE) continue;
    const lane = lanes.get(key) ?? { entries: [], entityIds: [] };
    lane.entries.push(entry);
    if (!lane.entityIds.includes(entry.entity)) lane.entityIds.push(entry.entity);
    lanes.set(key, lane);
  }

  return [...lanes].map(([key, lane]) => ({ key, ...lane }));
}

/** A `todo.*` id, as `todos/config.ts` › `normalizeTodoLists` reads one. */
const TODO_ID = /^todo\.[a-z0-9_]+$/;

/** A `calendar.*` id: a list's `lane` written so names a calendar, never a lane of its own. */
const CALENDAR_ID = /^calendar\.[a-z0-9_]+$/;

/**
 * The lanes to-do lists make their own (backlog item 494): those a list's `lane` names where no
 * calendar entry on the card draws in it, by its lane or its calendar, keyed and named by that
 * name, in the order the lists are written; lists naming one name share its lane. A list hidden
 * from calendar days takes none, and neither does a `lane` shaped as a calendar's id, which names
 * a calendar the card does not hold (`todos/session.ts` › `laneOf` warns of it). `todos.js` reads
 * a list's lane by the same rule (`todos/config.ts` › `listLane`), which it cannot import.
 *
 * @param todoLists - `todo_lists` as written
 * @param entities - Every calendar entry on the card, those hidden from this viewer included, so a
 *   lane they name is theirs whoever looks
 * @returns The lanes, each with its lists
 */
export function listLanes(
  todoLists: unknown,
  entities: ReadonlyArray<string | Types.EntityConfig> | undefined,
): Lane[] {
  const items = typeof todoLists === 'string' ? [todoLists] : todoLists;
  if (!Array.isArray(items) || items.length === 0) return [];
  const taken = new Set(
    canonicalEntries(entities).flatMap((entry) => [laneKey(entry), entry.entity]),
  );
  const lanes = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const item of items as unknown[]) {
    const entry = (typeof item === 'string' ? { entity: item } : item) as
      Partial<Record<'entity' | 'lane' | 'show_in_calendar', unknown>> | null | undefined;
    const id = entry?.entity;
    if (typeof id !== 'string' || !TODO_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    if (entry!.show_in_calendar === false) continue;
    const lane = typeof entry!.lane === 'string' ? entry!.lane.trim() : '';
    if (lane === '' || taken.has(lane) || CALENDAR_ID.test(lane)) continue;
    const lists = lanes.get(lane) ?? [];
    lists.push(id);
    lanes.set(lane, lists);
  }
  return [...lanes].map(([key, lists]) => ({ key, entries: [], entityIds: [], lists }));
}

/**
 * Whether a layout draws lanes: one that can, with `lanes` on for it. List and Columns draw theirs
 * with subgrids (Chrome 117, Safari 16), so a browser without them draws those two as they are
 * without lanes, rather than lanes whose headers no longer stand over their events. Grid needs
 * subgrids for its days whatever `lanes` says.
 *
 * @param config - Configuration resolved for the layout (`resolveEffectiveConfig`)
 * @param view - The layout drawn
 * @returns True where the layout arranges its events by lane
 */
export function lanesOn(config: Pick<Types.Config, 'lanes'>, view: Types.EffectiveView): boolean {
  return LANE_VIEWS.has(view) && config.lanes === true && (view === 'grid' || supportsSubgrid());
}

let subgrid: boolean | undefined;

/**
 * Whether the browser lays out subgrids, asked once. Without `CSS.supports` to ask, as on a
 * server, it is taken to.
 *
 * @returns True where `grid-template-columns: subgrid` is supported
 */
export function supportsSubgrid(): boolean {
  subgrid ??=
    typeof CSS === 'undefined' ||
    typeof CSS.supports !== 'function' ||
    CSS.supports('grid-template-columns', 'subgrid');
  return subgrid;
}

/**
 * Whether an entry can put events in a layout's lanes. Every entry can, except, in Grid, one that
 * keeps only all-day events: those are drawn in the all-day band every lane shares, so a slice of
 * its own would stay empty on every day.
 *
 * @param entry - An entry under `entities`
 * @param config - Configuration resolved for the layout
 * @param view - The layout drawn
 * @returns True where the entry has a place among the lanes
 */
export function entryTakesLane(
  entry: Types.EntityConfig,
  config: Pick<Types.Config, 'event_type'>,
  view: Types.EffectiveView,
): boolean {
  return view !== 'grid' || (entry.event_type ?? config.event_type) !== 'all_day';
}

/**
 * The lanes a layout lays out for the entries it is given, before the calendar filter hides any:
 * what the layout's width is measured against, so pressing a chip never refits the card.
 *
 * @param config - Configuration resolved for the layout, its entries already those shown to the
 *   viewer (visibility conditions applied); the card hands it its lists already reduced to the
 *   lanes they make their own against every calendar (`LanesController.laneLists`)
 * @param view - The layout drawn
 * @returns The lanes, the calendars' and then the lists' own, or none where the layout draws none
 */
export function laneUniverse(
  config: Pick<Types.Config, 'lanes' | 'entities' | 'event_type'> &
    Split & {
      readonly todo_lists?: unknown;
    },
  view: Types.EffectiveView,
): Lane[] {
  if (!lanesOn(config, view)) return [];
  const lanes = buildLanes(config.entities, (entry) => entryTakesLane(entry, config, view));
  return withOthers(
    config.todo_lists == null
      ? lanes
      : [...lanes, ...listLanes(config.todo_lists, config.entities)],
    config,
  );
}

/**
 * The lanes with everybody left out put together in one, at the end, or in none while it is hidden.
 *
 * @param lanes - Every lane
 * @param config - The configuration drawn
 * @returns The same lanes where nobody is left out
 */
function withOthers(lanes: Lane[], config: Split): Lane[] {
  const out = lanes.filter((lane) => laneDrawnFor(lane.key, config) === OTHERS_LANE);
  if (out.length === 0) return lanes;
  const own = lanes.filter((lane) => !out.includes(lane));
  if (config._shown?.lanesShown?.others === false) return own;
  const entries = out.flatMap((lane) => lane.entries);
  return [
    ...own,
    {
      key: OTHERS_LANE,
      entries,
      entityIds: [...new Set(out.flatMap((lane) => lane.entityIds))],
      // A calendar's lane names no lists (`Lane.lists`); theirs are drawn in it all the same.
      ...(entries.length === 0 && { lists: out.flatMap((lane) => lane.lists ?? []) }),
    },
  ];
}

/**
 * The lanes a layout draws: the universe less the lanes whose every calendar the calendar filter
 * hides, and a list's own lane where it hides each of its lists. A lane keeps its place while any
 * of its calendars or lists shows. An entry is shown or hidden with its profile's chip, or on its
 * own from the filter's menu (`config/profiles.ts` › `entryFiltered`), so a lane whose every entry
 * is hidden goes too.
 *
 * @param universe - The layout's lanes ({@link laneUniverse})
 * @param hiddenCalendars - The calendars the calendar filter hides now
 * @param drawnIn - The lists drawn into a lane its calendars hold, by lane: an identity's lane
 *   stays while one of them is not hidden, so its to-dos keep their place when only its
 *   calendars are hidden
 * @returns The lanes drawn, in order
 */
export function shownLanes(
  universe: ReadonlyArray<Lane>,
  hiddenCalendars: ReadonlySet<string>,
  drawnIn?: ReadonlyMap<string, ReadonlyArray<string>>,
): Lane[] {
  if (hiddenCalendars.size === 0) return [...universe];
  return universe.filter(
    (lane) =>
      lane.entries.some(
        (entry) => filterUnit(entry) !== '' && !entryFiltered(entry, hiddenCalendars),
      ) ||
      [...(lane.lists ?? []), ...(drawnIn?.get(lane.key) ?? [])].some(
        (id) => !hiddenCalendars.has(id),
      ),
  );
}
