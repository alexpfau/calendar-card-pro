/**
 * Move & Copy (backlog item 821, DESIGN §8 and A9): one step-by-step dialog that moves calendars
 * and lists to another profile, shows a calendar twice, or copies one calendar's or list's
 * settings onto others. Its steps are an action, what it acts on, where it goes, and a review of
 * what changes; nothing is written before the last step, and that step writes once, one undo
 * step.
 *
 * - **Move** changes which profile a calendar entry or a list is under, and nothing else: each
 *   keeps every setting of its own, and no to-do's notes are written (A9). The review says what
 *   it takes from its new profile: color, avatar, Who Sees It, chip and lane.
 * - **Show a calendar twice** adds a second entry of a calendar, with the first one's settings,
 *   under another profile or the same one. A list sits once on a card, so none is offered.
 * - **Copy settings** gives other calendars one calendar's settings, or other lists one list's.
 *   What a calendar or a list is (its entity, its name, its profile) never travels.
 *
 * A calendar entry is named by its key (`element.ts` › `_entryKeys`), never by its place or its
 * entity id, so a calendar split into two entries offers each alone; a list by its entity id,
 * which is once on a card.
 *
 * DOM-free: nothing here draws or writes. `element.ts` draws the dialog and writes {@link apply}
 * through `_writeTree`.
 */

import { OWNER, type Tree, entityOf, mintId, ownerOf, profilesOf } from './profiles';
import * as Profiles from './profiles';
import { PROFILE_PREFIX, isProfileUnit, profileLane } from '../../config/profiles';
import type * as Types from '../../config/types';

type Block = Record<string, unknown>;
type Raw = Readonly<Record<string, unknown>>;

const isBlock = (value: unknown): value is Block =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What Move & Copy does. */
export type Action = 'move' | 'twice' | 'copy';

/** Every action, in the order its first step offers them. */
export const ACTIONS: ReadonlyArray<Action> = ['move', 'twice', 'copy'];

/** A calendar entry, by its key, or a to-do list, by its entity id. */
export type Source =
  | { readonly kind: 'entry'; readonly key: number }
  | { readonly kind: 'list'; readonly entity: string };

/** The steps, in order. */
export type Step = 'action' | 'pick' | 'target' | 'review';

export const STEPS: ReadonlyArray<Step> = ['action', 'pick', 'target', 'review'];

/** A profile made on the way, by the target step's New Profile. */
export interface Fresh {
  readonly name: string;
  readonly color?: string;
}

/** The dialog's state while it is open. */
export interface Flow {
  /** The `data-focus` key of the control that opened it, which focus returns to. */
  readonly opener: string;
  readonly step: Step;
  readonly action?: Action;
  /** What it acts on, in the order picked; for Copy settings, the one it copies from. */
  readonly picked: ReadonlyArray<Source>;
  /** Move and Show Twice: the profile it goes to, by id, or {@link NEW_TARGET} for {@link fresh}. */
  readonly target?: string;
  /**
   * The profile a profile's Move Here fixed as where they go, which the pick step holds every item
   * already under it back from. A target chosen at the target step is not fixed: going Back from it
   * leaves the picks as they were.
   */
  readonly fixedTarget?: string;
  readonly fresh: Fresh;
  /** Copy settings: the calendars or lists it copies onto. */
  readonly copyTo: ReadonlyArray<Source>;
  /** The search typed at the pick and target steps. */
  readonly query: string;
  /** The pick step's type chips. */
  readonly only: 'all' | 'calendar' | 'list';
  /** Whether the review's warning that more people will see something was acknowledged. */
  readonly acknowledged: boolean;
}

/** The target that stands for the profile made on the way: never a profile id (`PROFILE_ID`). */
export const NEW_TARGET = ':new';

/**
 * A fresh flow.
 *
 * @param opener - The control that opened it
 * @param picked - What it starts with: a profile's calendars and lists, from its Move To…
 * @param target - A profile it moves to, fixed, from its Move Here
 * @returns The flow
 */
export function start(opener: string, picked: ReadonlyArray<Source> = [], target?: string): Flow {
  return {
    opener,
    step: 'action',
    picked,
    ...(target === undefined ? {} : { target, fixedTarget: target }),
    fresh: { name: '' },
    copyTo: [],
    query: '',
    only: 'all',
    acknowledged: false,
  };
}

/** Whether two sources are the same. */
export function sameSource(a: Source, b: Source): boolean {
  return a.kind === 'entry'
    ? b.kind === 'entry' && a.key === b.key
    : b.kind !== 'entry' && a.entity === b.entity;
}

/** A source's string key, for rows and focus. */
export function sourceKey(source: Source): string {
  return source.kind === 'entry' ? `entry:${source.key}` : `list:${source.entity}`;
}

/** Whether a source is among others. */
export function includes(sources: ReadonlyArray<Source>, source: Source): boolean {
  return sources.some((each) => sameSource(each, source));
}

//-----------------------------------------------------------------------------
// WHAT THE CARD HOLDS
//-----------------------------------------------------------------------------

/** One calendar entry or list, as the pick step and All Calendars & Lists list it. */
export interface Item {
  readonly source: Source;
  readonly kind: 'calendar' | 'list';
  readonly entity: string;
  /** The profile it is under, by id. */
  readonly owner?: string;
  /** Its place among the entries of its calendar on the card, counting from one, and how many. */
  readonly entryOf?: { readonly at: number; readonly of: number };
  /** Its index in `entities` or `todo_lists`. */
  readonly index: number;
}

/**
 * Every calendar entry and list the card holds, in card order: each profile's calendars, then
 * its lists, profile by profile.
 *
 * @param tree - The working form and its keys
 * @returns The items
 */
export function itemsOf(tree: Tree): Item[] {
  const entities = Array.isArray(tree.config.entities) ? (tree.config.entities as unknown[]) : [];
  const lists = Array.isArray(tree.config.todo_lists) ? (tree.config.todo_lists as unknown[]) : [];
  const counts = new Map<string, number>();
  for (const item of entities) {
    const entity = entityOf(item);
    if (entity !== undefined) counts.set(entity, (counts.get(entity) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const calendars: Item[] = [];
  entities.forEach((item, index) => {
    const entity = entityOf(item);
    const key = tree.keys[index];
    if (entity === undefined || key === undefined) return;
    const at = (seen.get(entity) ?? 0) + 1;
    seen.set(entity, at);
    const of = counts.get(entity) ?? 1;
    calendars.push({
      source: { kind: 'entry', key },
      kind: 'calendar',
      entity,
      owner: ownerOf(item),
      ...(of > 1 ? { entryOf: { at, of } } : {}),
      index,
    });
  });
  const todo: Item[] = [];
  lists.forEach((item, index) => {
    const entity = entityOf(item);
    if (entity === undefined || todo.some((each) => each.entity === entity)) return;
    todo.push({
      source: { kind: 'list', entity },
      kind: 'list',
      entity,
      owner: ownerOf(item),
      index,
    });
  });
  const order = profilesOf(tree.config).map((profile) => profile.id);
  const rank = (item: Item) => {
    const at = order.indexOf(item.owner ?? '');
    return at < 0 ? order.length : at;
  };
  return [...calendars, ...todo].sort(
    (a, b) =>
      rank(a) - rank(b) || (a.kind === b.kind ? a.index - b.index : a.kind === 'calendar' ? -1 : 1),
  );
}

/**
 * The item a source names, where the card still holds it.
 *
 * @param items - The card's items
 * @param source - The source
 * @returns The item, or undefined
 */
export function itemOf(items: ReadonlyArray<Item>, source: Source): Item | undefined {
  return items.find((item) => sameSource(item.source, source));
}

/**
 * The items a search and the type chips keep: a word matches the start of a word of the name,
 * the entity id, or the profile's name, case folded.
 *
 * @param items - The items
 * @param query - The search typed
 * @param only - The type chips
 * @param words - Each item's searchable words: its name, its entity id, its profile's name
 * @returns The items kept, in order
 */
export function filterItems(
  items: ReadonlyArray<Item>,
  query: string,
  only: Flow['only'],
  words: (item: Item) => ReadonlyArray<string>,
): Item[] {
  const asked = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (only !== 'all' && item.kind !== only) return false;
    if (asked.length === 0) return true;
    const haystack = words(item)
      .map((word) => word.toLocaleLowerCase())
      .join(' ');
    return asked.every((word) => haystack.includes(word));
  });
}

//-----------------------------------------------------------------------------
// STEPS
//-----------------------------------------------------------------------------

/** Why an item or a target cannot be chosen here. */
export type Why =
  'list_once' | 'already_there' | 'same_source' | 'other_kind' | 'no_settings' | 'no_calendar';

/**
 * Whether an item can be picked for an action, and why not.
 *
 * @param flow - The flow
 * @param item - The item
 * @param tree - The working form and its keys
 * @returns The reason it cannot be, or undefined where it can
 */
export function pickBlocked(flow: Flow, item: Item, tree: Tree): Why | undefined {
  if (flow.action === 'twice' && item.kind !== 'calendar') return 'list_once';
  if (flow.action === 'move' && flow.fixedTarget !== undefined) {
    if (item.owner === flow.fixedTarget) return 'already_there';
  }
  if (flow.action === 'copy' && !hasOwnSettings(sourceBlock(tree, item))) return 'no_settings';
  return undefined;
}

/**
 * Whether an action can be taken on this card, and why not.
 *
 * @param action - The action
 * @param tree - The working form and its keys
 * @returns The reason it cannot be, or undefined where it can
 */
export function actionBlocked(action: Action, tree: Tree): Why | undefined {
  if (action === 'move') return undefined;
  if (action === 'twice') {
    return itemsOf(tree).some((item) => item.kind === 'calendar') ? undefined : 'no_calendar';
  }
  return itemsOf(tree).some((item) => hasOwnSettings(sourceBlock(tree, item)))
    ? undefined
    : 'no_settings';
}

/**
 * Whether a profile can be the target, and why not: Move into the profile every picked item is
 * already under goes nowhere.
 *
 * @param flow - The flow
 * @param id - The profile's id
 * @param items - The card's items
 * @returns The reason it cannot be, or undefined where it can
 */
export function targetBlocked(flow: Flow, id: string, items: ReadonlyArray<Item>): Why | undefined {
  if (flow.action !== 'move') return undefined;
  const picked = flow.picked.map((source) => itemOf(items, source));
  return picked.length > 0 && picked.every((item) => item?.owner === id)
    ? 'already_there'
    : undefined;
}

/**
 * Whether a calendar or list can receive Copy settings' copy, and why not.
 *
 * @param flow - The flow
 * @param item - The candidate
 * @param items - The card's items
 * @returns The reason it cannot be, or undefined where it can
 */
export function copyBlocked(flow: Flow, item: Item, items: ReadonlyArray<Item>): Why | undefined {
  const from = flow.picked[0] === undefined ? undefined : itemOf(items, flow.picked[0]);
  if (from === undefined) return undefined;
  if (sameSource(from.source, item.source)) return 'same_source';
  if (from.kind !== item.kind) return 'other_kind';
  return undefined;
}

/**
 * The flow with an item picked or let go. Copy settings copies from one, so a pick there
 * replaces the last; the targets it chose then go, being of the other one.
 *
 * @param flow - The flow
 * @param source - The item
 * @returns The flow
 */
export function togglePick(flow: Flow, source: Source): Flow {
  if (flow.action === 'copy') {
    const same = flow.picked.length === 1 && sameSource(flow.picked[0], source);
    return { ...flow, picked: same ? [] : [source], copyTo: [] };
  }
  return {
    ...flow,
    picked: includes(flow.picked, source)
      ? flow.picked.filter((each) => !sameSource(each, source))
      : [...flow.picked, source],
    acknowledged: false,
  };
}

/**
 * The flow with a Copy settings target chosen or let go.
 *
 * @param flow - The flow
 * @param source - The target
 * @returns The flow
 */
export function toggleCopyTo(flow: Flow, source: Source): Flow {
  return {
    ...flow,
    copyTo: includes(flow.copyTo, source)
      ? flow.copyTo.filter((each) => !sameSource(each, source))
      : [...flow.copyTo, source],
  };
}

/**
 * The flow with an action chosen. What was picked stays where the action takes it: Show Twice
 * keeps the calendars, Copy settings the first item only.
 *
 * @param flow - The flow
 * @param action - The action
 * @param items - The card's items
 * @returns The flow
 */
export function chooseAction(flow: Flow, action: Action, items: ReadonlyArray<Item>): Flow {
  const picked =
    action === 'twice'
      ? flow.picked.filter((source) => source.kind === 'entry')
      : action === 'copy'
        ? flow.picked.slice(0, 1)
        : flow.picked;
  const fixed = flow.fixedTarget;
  const kept =
    action === 'move' && fixed !== undefined
      ? picked.filter((source) => itemOf(items, source)?.owner !== fixed)
      : picked;
  return { ...flow, action, picked: kept, copyTo: [], acknowledged: false };
}

/**
 * Whether the step shown can go on to the next.
 *
 * @param flow - The flow
 * @param tree - The working form and its keys
 * @param nameTaken - Whether a name is shown by a profile on the card already
 * @returns True where Next is enabled
 */
export function canContinue(flow: Flow, tree: Tree, nameTaken: (name: string) => boolean): boolean {
  const items = itemsOf(tree);
  switch (flow.step) {
    case 'action':
      return flow.action !== undefined && actionBlocked(flow.action, tree) === undefined;
    case 'pick':
      return (
        flow.picked.length > 0 &&
        flow.picked.every((source) => {
          const item = itemOf(items, source);
          return item !== undefined && pickBlocked(flow, item, tree) === undefined;
        }) &&
        (flow.action !== 'copy' || flow.picked.length === 1)
      );
    case 'target':
      if (flow.action === 'copy') return flow.copyTo.length > 0;
      if (flow.target === NEW_TARGET) {
        const name = flow.fresh.name.trim();
        return name !== '' && !nameTaken(name);
      }
      return (
        flow.target !== undefined &&
        Profiles.profileOf(tree.config, flow.target) !== undefined &&
        targetBlocked(flow, flow.target, items) === undefined
      );
    case 'review': {
      const review = reviewOf(flow, tree);
      // Copy settings onto calendars or lists that hold them already changes nothing.
      if (review.action === 'copy') return review.copies.some((copy) => copy.changes.length > 0);
      return !review.widens || flow.acknowledged;
    }
  }
}

/** The step after one, or undefined after the last. */
export function nextStep(step: Step): Step | undefined {
  return STEPS[STEPS.indexOf(step) + 1];
}

/** The step before one, or undefined before the first. */
export function previousStep(step: Step): Step | undefined {
  const at = STEPS.indexOf(step);
  return at <= 0 ? undefined : STEPS[at - 1];
}

//-----------------------------------------------------------------------------
// THE REVIEW
//-----------------------------------------------------------------------------

/** What a move takes from its new profile, in the order the review says it. */
export type Look = 'color' | 'avatar' | 'visibility' | 'chip' | 'lane';

export const LOOKS: ReadonlyArray<Look> = ['color', 'avatar', 'visibility', 'chip', 'lane'];

/** The profile keys each look reads. */
const LOOK_KEYS: Readonly<Record<Look, ReadonlyArray<string>>> = {
  color: ['color'],
  avatar: ['avatar', 'avatar_size', 'person'],
  visibility: ['visibility'],
  chip: ['show_in_legend', 'hidden_by_default'],
  lane: ['lane'],
};

/** What moving from one profile changes. */
export interface FromProfile {
  /** The profile they leave, by id. */
  readonly id: string;
  /** What they move, in order. */
  readonly moved: ReadonlyArray<Source>;
  /** What they take from the new profile that differs. */
  readonly changes: ReadonlyArray<Look>;
  /** Whether the profile holds nothing afterward. */
  readonly empties: boolean;
}

/** One setting Copy settings changes on one target. */
export interface CopyChange {
  readonly key: string;
  readonly before: unknown;
  readonly after: unknown;
}

/**
 * One calendar entry or list a move or Show Twice puts under another profile, as it is now and as
 * it will be, which the review draws side by side.
 */
export interface Compared {
  readonly source: Source;
  readonly kind: 'calendar' | 'list';
  readonly entity: string;
  /**
   * Its block, which a move carries over unchanged and Show Twice copies: its own color and label,
   * the same before and after.
   */
  readonly block: Readonly<Block>;
  /** The profile it is under now, by id, in the working form. */
  readonly from: string;
  /** The profile it will be under, by id, in {@link Review.after}: a profile made on the way too. */
  readonly to: string;
  /** What it looks like differently there, in {@link LOOKS} order. */
  readonly changes: ReadonlyArray<Look>;
}

/** What the review step says. */
export interface Review {
  readonly action: Action;
  /** Move: what moves from each profile, and what it changes. */
  readonly from: ReadonlyArray<FromProfile>;
  /** Move and Show Twice: each calendar entry and list, compared, in the order picked. */
  readonly items: ReadonlyArray<Compared>;
  /** The working form as applying would leave it, where {@link Compared.to} is read. */
  readonly after: Tree;
  /**
   * Whether more people may see something than before: a calendar or list leaving a profile with
   * conditions for one with other conditions or none, which asks to be acknowledged.
   */
  readonly widens: boolean;
  /** Lists whose to-dos now count as the new profile's under Only. */
  readonly lists: ReadonlyArray<string>;
  /**
   * Calendars shown under several profiles whose first one changes, which decides the color an
   * event both show takes (RD1 M5): each with the profile first before and after, by id.
   */
  readonly firstChanges: ReadonlyArray<{
    readonly entity: string;
    readonly before: string;
    readonly after: string;
  }>;
  /** Copy settings: per target, what changes. */
  readonly copies: ReadonlyArray<{
    readonly target: Source;
    readonly changes: ReadonlyArray<CopyChange>;
  }>;
}

/** A source's block as the working form holds it. */
function sourceBlock(tree: Tree, item: Item | undefined): Block | undefined {
  if (item === undefined) return undefined;
  const key = item.kind === 'calendar' ? 'entities' : 'todo_lists';
  const all = Array.isArray(tree.config[key]) ? (tree.config[key] as unknown[]) : [];
  const value = all[item.index];
  return typeof value === 'string' ? { entity: value } : isBlock(value) ? value : undefined;
}

/** The key of a calendar's and a list's own color, which wins over its profile's. */
export const OWN_COLOR: Readonly<Record<Item['kind'], string>> = {
  calendar: 'accent_color',
  list: 'color',
};

/**
 * What a calendar or list is, and never copied: its entity, name and profile; and a calendar's
 * `private`, which a target keeps either way, so a copy never makes a private calendar public
 * (DESIGN A36).
 */
const NOT_COPIED: ReadonlySet<string> = new Set([
  'entity',
  'name',
  OWNER,
  'private',
  ...Profiles.CALENDAR_PROFILE_KEYS,
  ...Profiles.LIST_PROFILE_KEYS,
]);

/** A block's settings Copy settings carries. */
export function copiedSettings(block: Readonly<Block> | undefined): Block {
  const out: Block = {};
  for (const [key, value] of Object.entries(block ?? {})) {
    if (!NOT_COPIED.has(key) && !key.startsWith('_') && value !== undefined) {
      out[key] = structuredClone(value);
    }
  }
  return out;
}

/** Whether a block holds anything Copy settings would carry. */
export function hasOwnSettings(block: Readonly<Block> | undefined): boolean {
  return Object.keys(copiedSettings(block)).length > 0;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Whether conditions hide from anyone: a list of them, or one written alone, as the card reads it. */
const conditioned = (value: unknown) => (Array.isArray(value) ? value.length > 0 : isBlock(value));

/** Conditions as a list, one written alone a list of one, as the card reads them. */
const conditionList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : isBlock(value) ? [value] : [];

/**
 * A look as a profile's calendars and lists take it, unset values read for what they draw: an unset
 * lane is the profile's own, a lane naming a profile is that profile's, and an unset avatar is drawn
 * from the person or the name (Automatic), so moving between two profiles that write neither still
 * changes both.
 */
function effectiveLook(look: Look, id: string, head: Readonly<Block>, tree: Tree): unknown {
  if (look === 'lane') {
    const lane = head.lane;
    if (lane === undefined) return `profile:${id}`;
    if (typeof lane === 'string' && Profiles.profileOf(tree.config, lane) !== undefined) {
      return `profile:${lane}`;
    }
    return lane;
  }
  if (look === 'avatar') {
    return [head.avatar ?? `auto:${String(head.person ?? head.name ?? id)}`, head.avatar_size];
  }
  // One condition written alone is the list of one the card reads.
  if (look === 'visibility') return conditionList(head.visibility);
  return LOOK_KEYS[look].map((key) => head[key]);
}

/** Home Assistant, as far as names are read from it. */
type Names = Pick<Types.Hass, 'states'> | null | undefined;

/** A name as two names are compared: trimmed, in one case (`todos/list-avatar.ts`). */
const fold = (name: string) => name.trim().toLocaleLowerCase();

/** A list's name as the card draws it: written on it, else Home Assistant's, else its entity id. */
function listName(block: Readonly<Block>, hass: Names): string {
  if (typeof block.name === 'string' && block.name.trim() !== '') return block.name;
  const entity = String(block.entity ?? '');
  const friendly = hass?.states?.[entity]?.attributes?.friendly_name;
  return typeof friendly === 'string' && friendly.trim() !== '' ? friendly : entity;
}

/**
 * Whether a calendar's or a list's titles carry its profile's avatar, as the card draws them: not
 * with Show Avatar off, nor under a profile whose avatar is None, nor, for a list Show Avatar does
 * not turn on, under a profile that is that list alone under its name, with no avatar or person
 * written (`todos/list-avatar.ts` › `standsForList`).
 *
 * @param block - The calendar's or the list's block
 * @param config - The working form it is read in
 * @param id - The profile it is under there
 * @param kind - A calendar or a list
 * @param hass - Home Assistant, for the names compared
 * @returns Whether the avatar is drawn
 */
export function drawsAvatar(
  block: Readonly<Block>,
  config: Raw,
  id: string,
  kind: Item['kind'],
  hass?: Names,
): boolean {
  if (block.show_avatar === false || Profiles.headOf(config, id).avatar === 'none') return false;
  if (kind === 'calendar' || block.show_avatar === true) return true;
  const profile = profilesOf(config).find((each) => each.id === id);
  if (profile === undefined || profile.calendars.length > 0 || profile.lists.length > 1) {
    return true;
  }
  if (profile.avatar !== undefined || profile.person !== undefined) return true;
  return fold(listName(block, hass)) !== fold(Profiles.nameOf(profile, config, hass));
}

/**
 * The lane a calendar's or a list's rows draw in under a profile, as the card resolves it
 * (`config/profiles.ts` › `profileLane`): a profile's own lane by its id, a lane named in YAML by
 * its text, or `false` for none.
 *
 * @param config - The working form
 * @param id - The profile's id
 * @param kind - A calendar's lane, or a list's, which a profile's `lane: false` leaves out
 * @returns The lane
 */
export function laneOf(
  config: Raw,
  id: string,
  kind: Item['kind'],
): { readonly profile: string } | { readonly text: string } | false {
  const profiles = profilesOf(config);
  const profile = profiles.find((each) => each.id === id);
  if (profile === undefined) return { profile: id };
  const lane = profileLane(profile, new Map(profiles.map((each) => [each.id, each])));
  // A profile written `lane: false` draws its calendars in its own lane and its lists in none.
  if (kind !== 'calendar' && !lane.lists) return false;
  return isProfileUnit(lane.key)
    ? { profile: lane.key.slice(PROFILE_PREFIX.length) }
    : { text: lane.key };
}

/** The chip a profile's calendars and lists answer to: none, or its own, hidden at first or not. */
const chipOf = (id: string, head: Readonly<Block>): unknown =>
  head.show_in_legend === false ? false : [id, head.hidden_by_default === true];

/**
 * What the review step says, for the flow as chosen.
 *
 * @param flow - The flow
 * @param tree - The working form and its keys
 * @returns The review
 */
export function reviewOf(flow: Flow, tree: Tree, hass?: Names): Review {
  const items = itemsOf(tree);
  const action = flow.action ?? 'move';
  const empty: Review = {
    action,
    from: [],
    items: [],
    after: tree,
    widens: false,
    lists: [],
    firstChanges: [],
    copies: [],
  };
  if (action === 'copy') {
    const from = flow.picked[0] === undefined ? undefined : itemOf(items, flow.picked[0]);
    const settings = copiedSettings(sourceBlock(tree, from));
    return {
      ...empty,
      copies: flow.copyTo.flatMap((target) => {
        const item = itemOf(items, target);
        if (item === undefined) return [];
        const before = copiedSettings(sourceBlock(tree, item));
        const keys = [...new Set([...Object.keys(before), ...Object.keys(settings)])];
        return [
          {
            target,
            changes: keys
              .filter((key) => !same(before[key], settings[key]))
              .map((key) => ({ key, before: before[key], after: settings[key] })),
          },
        ];
      }),
    };
  }
  const targetHead: Readonly<Block> =
    flow.target === NEW_TARGET
      ? {
          name: flow.fresh.name.trim(),
          ...(flow.fresh.color === undefined ? {} : { color: flow.fresh.color }),
        }
      : Profiles.headOf(tree.config, flow.target ?? '');
  const picked = flow.picked
    .map((source) => itemOf(items, source))
    .filter((item): item is Item => item !== undefined);
  const byOwner = new Map<string, Item[]>();
  for (const item of picked) {
    const owner = item.owner ?? '';
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), item]);
  }
  const result = applied(flow, tree, () => -1);
  const after = result.tree;
  const targetId = flow.target === NEW_TARGET ? NEW_TARGET : (flow.target ?? '');
  const landed = result.made ?? flow.target ?? '';
  const landedHead = Profiles.headOf(after.config, landed);
  const from: FromProfile[] = [];
  let widens = false;
  for (const [owner, moved] of byOwner) {
    if (owner === flow.target) continue;
    const head = Profiles.headOf(tree.config, owner);
    const changes = LOOKS.filter(
      (look) =>
        !same(
          effectiveLook(look, owner, head, tree),
          effectiveLook(look, targetId, targetHead, tree),
        ),
    );
    // A calendar or list under conditions goes where other conditions, or none, decide who sees
    // it: for Show Twice its first entry stays, but the second shows the same events there.
    if (
      conditioned(head.visibility) &&
      !same(conditionList(head.visibility), conditionList(targetHead.visibility))
    ) {
      widens = true;
    }
    const children = Profiles.childrenOf(tree.config, owner);
    const left =
      children.entries.length + children.lists.length - (action === 'move' ? moved.length : 0);
    from.push({
      id: owner,
      moved: moved.map((item) => item.source),
      changes,
      empties: action === 'move' && left === 0,
    });
  }
  const firstChanges: Review['firstChanges'][number][] = [];
  {
    const firstOf = (config: Raw, entity: string) =>
      Profiles.holdersOfCalendar(config, entity)[0]?.id;
    for (const entity of new Set(
      picked.filter((i) => i.kind === 'calendar').map((i) => i.entity),
    )) {
      if (Profiles.holdersOfCalendar(after.config, entity).length < 2) continue;
      const before = firstOf(tree.config, entity);
      const now = firstOf(after.config, entity);
      if (before !== undefined && now !== undefined && before !== now) {
        firstChanges.push({ entity, before, after: now });
      }
    }
  }
  const compared: Compared[] = picked.flatMap((item) => {
    const owner = item.owner;
    // A calendar shown twice under its own profile is compared too: its second entry, alike.
    if (owner === undefined || (action === 'move' && owner === flow.target)) return [];
    const block = sourceBlock(tree, item) ?? { entity: item.entity };
    const head = Profiles.headOf(tree.config, owner);
    const changes = LOOKS.filter((look) => {
      if (look === 'color') {
        // A color of its own stays with it, whatever its profile's, Automatic included (A22).
        const own = block[OWN_COLOR[item.kind]];
        return (
          own === undefined &&
          !same(Profiles.colorOf(tree.config, owner), Profiles.colorOf(after.config, landed))
        );
      }
      // Under another profile it answers to that profile's chip, even where both chips are alike.
      if (look === 'chip') return !same(chipOf(owner, head), chipOf(landed, landedHead));
      if (look === 'lane') {
        return !same(
          laneOf(tree.config, owner, item.kind),
          laneOf(after.config, landed, item.kind),
        );
      }
      // An avatar it never draws, with Show Avatar off or under a profile drawing none, is no
      // change, whichever profile it is under.
      if (look === 'avatar') {
        const before = drawsAvatar(block, tree.config, owner, item.kind, hass);
        const now = drawsAvatar(block, after.config, landed, item.kind, hass);
        if (!before && !now) return false;
        if (before !== now) return true;
      }
      return !same(
        effectiveLook(look, owner, head, tree),
        effectiveLook(look, landed, landedHead, after),
      );
    });
    return [
      {
        source: item.source,
        kind: item.kind,
        entity: item.entity,
        block,
        from: owner,
        to: landed,
        changes,
      },
    ];
  });
  return {
    action,
    from,
    items: compared,
    after,
    widens,
    lists:
      action === 'move' ? picked.filter((i) => i.kind !== 'calendar').map((i) => i.entity) : [],
    firstChanges,
    copies: [],
  };
}

//-----------------------------------------------------------------------------
// APPLYING
//-----------------------------------------------------------------------------

/** What applying wrote. */
export interface Applied {
  readonly tree: Tree;
  /** The profile made on the way, by id. */
  readonly made?: string;
  /** The profiles left holding nothing, by id. */
  readonly emptied: ReadonlyArray<string>;
}

/**
 * The tree after the flow, as one change: a profile made on the way first, then each item moved
 * or shown twice in the order picked, or each target given the copy.
 *
 * @param flow - The flow, at its review
 * @param tree - The working form and its keys
 * @param mint - Makes a key for each entry Show Twice adds
 * @returns What it wrote
 */
export function apply(flow: Flow, tree: Tree, mint: () => number): Applied {
  return applied(flow, tree, mint);
}

function applied(flow: Flow, tree: Tree, mint: () => number): Applied {
  const items = itemsOf(tree);
  if (flow.action === 'copy') {
    const from = flow.picked[0] === undefined ? undefined : itemOf(items, flow.picked[0]);
    const settings = copiedSettings(sourceBlock(tree, from));
    let config: Raw = tree.config;
    for (const target of flow.copyTo) {
      const item = itemOf(items, target);
      if (item === undefined || from === undefined || item.kind !== from.kind) continue;
      const key = item.kind === 'calendar' ? 'entities' : 'todo_lists';
      const all = [...((config[key] as unknown[] | undefined) ?? [])];
      const block = sourceBlock({ config, keys: tree.keys }, item) ?? { entity: item.entity };
      const kept: Block = {};
      for (const [name, value] of Object.entries(block)) {
        if (NOT_COPIED.has(name) || name.startsWith('_')) kept[name] = value;
      }
      all[item.index] = { ...kept, ...structuredClone(settings) };
      config = { ...config, [key]: all };
    }
    return { tree: { config, keys: tree.keys }, emptied: [] };
  }
  let next: Tree = tree;
  let target = flow.target;
  let made: string | undefined;
  if (target === NEW_TARGET) {
    const result = Profiles.addProfile(next, {
      head: {
        name: flow.fresh.name.trim(),
        ...(flow.fresh.color === undefined ? {} : { color: flow.fresh.color }),
      },
    });
    next = result.tree;
    target = result.id;
    made = result.id;
  }
  if (target === undefined || Profiles.profileOf(next.config, target) === undefined) {
    return { tree, emptied: [] };
  }
  const owners = new Set<string>();
  for (const source of flow.picked) {
    const item = itemOf(items, source);
    if (item === undefined) continue;
    if (item.owner !== undefined) owners.add(item.owner);
    if (source.kind !== 'entry') {
      if (flow.action !== 'move' || item.owner === target) continue;
      next = { config: Profiles.putList(next.config, target, source.entity), keys: next.keys };
      continue;
    }
    const index = next.keys.indexOf(source.key);
    if (index < 0) continue;
    if (flow.action === 'move') {
      if (item.owner === target) continue;
      next = Profiles.moveEntry(next, index, target);
    } else {
      const entities = next.config.entities as unknown[];
      const copy = structuredClone(entities[index]);
      const block: Block = typeof copy === 'string' ? { entity: copy } : (copy as Block);
      block[OWNER] = target;
      next = Profiles.regroup({
        config: { ...next.config, entities: [...entities, block] },
        keys: [...next.keys, mint()],
      });
    }
  }
  const emptied =
    flow.action === 'move'
      ? [...owners].filter((id) => {
          if (id === target) return false;
          const left = Profiles.childrenOf(next.config, id);
          return left.entries.length === 0 && left.lists.length === 0;
        })
      : [];
  return { tree: next, ...(made === undefined ? {} : { made }), emptied };
}

/**
 * The sources a profile's Move To… starts with: its calendar entries, then its lists.
 *
 * @param tree - The working form and its keys
 * @param id - The profile's id
 * @returns Its children as sources
 */
export function sourcesOf(tree: Tree, id: string): Source[] {
  const children = Profiles.childrenOf(tree.config, id);
  return [
    ...children.entries.flatMap((index) =>
      tree.keys[index] === undefined ? [] : [{ kind: 'entry' as const, key: tree.keys[index] }],
    ),
    ...children.lists.map((entity) => ({ kind: 'list' as const, entity })),
  ];
}

/**
 * A new profile's id as Move would make it, for words before it is made.
 *
 * @param tree - The working form and its keys
 * @param name - The name typed
 * @returns The id
 */
export function freshId(tree: Tree, name: string): string {
  return mintId(
    name,
    profilesOf(tree.config).map((profile: Types.Profile) => profile.id),
  );
}

//-----------------------------------------------------------------------------
// WORDS
//-----------------------------------------------------------------------------

/** A translator of the editor's own strings, by literal key. */
export type Translate = (key: string) => string;

/** Words by which a flow's parts are named, each looked up by its literal key. */
export interface FlowWords {
  /** Each step's name in the step line and the progress bar. */
  readonly steps: Readonly<Record<Step, string>>;
  /**
   * What each action says: its choice and the line under it, its pick step, its target step's
   * question, its last button and the line it leaves.
   */
  readonly actions: Readonly<
    Record<
      Action,
      {
        readonly label: string;
        readonly note: string;
        readonly pick: string;
        readonly target: string;
        readonly apply: string;
        readonly done: string;
      }
    >
  >;
  /** Why a row cannot be chosen, by reason. */
  readonly why: Readonly<Record<Why, string>>;
  /** The type chips' names. */
  readonly only: Readonly<Record<Flow['only'], string>>;
}

/**
 * The flow's words, as templates still to be filled in.
 *
 * @param t - The translator
 * @returns The words
 */
export function flowWords(t: Translate): FlowWords {
  return {
    steps: {
      action: t('profiles.flow.steps.action'),
      pick: t('profiles.flow.steps.pick'),
      target: t('profiles.flow.steps.target'),
      review: t('profiles.flow.steps.review'),
    },
    actions: {
      move: {
        label: t('profiles.flow.action.move'),
        note: t('profiles.flow.action.move.note'),
        pick: t('profiles.flow.pick.move'),
        target: t('profiles.flow.target.move'),
        apply: t('profiles.flow.apply.move'),
        done: t('profiles.flow.done.move'),
      },
      twice: {
        label: t('profiles.flow.action.twice'),
        note: t('profiles.flow.action.twice.note'),
        pick: t('profiles.flow.pick.twice'),
        target: t('profiles.flow.target.twice'),
        apply: t('profiles.flow.apply.twice'),
        done: t('profiles.flow.done.twice'),
      },
      copy: {
        label: t('profiles.flow.action.copy'),
        note: t('profiles.flow.action.copy.note'),
        pick: t('profiles.flow.pick.copy'),
        target: t('profiles.flow.copy_to'),
        apply: t('profiles.flow.apply.copy'),
        done: t('profiles.flow.done.copy'),
      },
    },
    why: {
      list_once: t('profiles.flow.why.list_once'),
      already_there: t('profiles.flow.why.already_there'),
      same_source: t('profiles.flow.why.same_source'),
      other_kind: t('profiles.flow.why.other_kind'),
      no_settings: t('profiles.flow.why.no_settings'),
      no_calendar: t('profiles.flow.why.no_calendar'),
    },
    only: {
      all: t('profiles.flow.only.all'),
      calendar: t('profiles.flow.only.calendar'),
      list: t('profiles.flow.only.list'),
    },
  };
}
