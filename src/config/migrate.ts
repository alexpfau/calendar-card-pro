/**
 * The upgrade into profiles (backlog item 821, `config_version: 7`): one pure function the card
 * runs in memory on every load and the editor runs on opening a card, so the two never disagree.
 *
 * {@link migrate} reads every older shape by its shape, forever: v7.1's `entities` and
 * `todo_lists` (with `link_calendar`), v7.2's flat `identities` with `belongs_to`, and either
 * beside a `profiles:` list (mixed, appended after it). A card already in the profile shape passes
 * through, stamped 7 where it writes no version; a newer version passes through untouched.
 *
 * The rules, so nothing drawn changes beyond what the upgrade names, and nobody sees more:
 *
 * - **Units, not entries.** A calendar's entries together with the lists linked to it become one
 *   profile; a list linked to nothing becomes one of its own (`lane: false`, so its to-dos keep
 *   the day's row); a v7.2 identity with its members becomes one, in place of its first member.
 *   Calendars first, in order of first occurrence, then lists linked to nothing; v7.2 identities
 *   nothing belongs to lead, as their chips did.
 * - **Hoist what a piece agrees on**, as the old card resolved each source: a linked list takes
 *   its calendar's first entry's color, lane and Who Sees It (visible unless every entry of its
 *   calendar is hidden).
 * - **Split, never merge,** by contiguous runs, where sources of one unit disagree on what a
 *   profile holds alone: Who Sees It, the lane, the chip's switches, or a color one source has and
 *   another lacks. Each piece keeps the unit's look and lane. `private`, the title color and the
 *   text scale are a calendar's own now, so they split nothing; a linked list's scale becomes its
 *   own `text_scale`.
 * - **Labels.** A picture, a `person.*`, an icon (`home-assistant` included) or an emoji every
 *   source of a piece draws becomes the profile's avatar, and leaves the children's labels, so the
 *   avatar's circle draws where the label drew. Text never moves. Every child whose titles drew no avatar before gets
 *   `show_avatar: false`, since a profile always has one.
 * - **Ids** come from the first source's object id (`calendar.demo_anna` → `demo_anna`), every id
 *   already on the card reserved first; v7.2 identities keep theirs. Names are written only for a
 *   split piece and a v7.2 identity that showed its id; the rest keep reading Home Assistant's.
 * - **Carried as written:** every card-wide key and block, `overlay:` included, and unknown keys
 *   on a source (a leftover beta `group:` stays inert). Dropped, and listed in the receipt: what
 *   drew nothing (a `belongs_to` naming no identity, a `link_calendar` naming no calendar on the
 *   card, a repeated list, a later entry's chip switch), and an unknown key the new shape would
 *   read.
 *
 * Pure: no hass, no clock, no storage. Deterministic and idempotent. DOM-free and Day.js-free, so
 * the card and the editor share it.
 */

import {
  PROFILE_ID,
  objectIdOf,
  profileColors,
  profileIds,
  profileKey,
  readProfiles,
} from './profiles';
import { graphemes } from '../todos/avatar';
import { calendarColors, listColorTokens } from '../todos/colors';
import { CALENDAR_ID, isTodoListId } from '../todos/id';
import { isGlyphLabel } from '../utils/helpers';

/** The configuration version the profile shape is. */
export const PROFILES_CONFIG_VERSION = 7;

/** What a configuration is, by its shape. */
export type ConfigShape = 'future' | 'current' | 'mixed' | 'flat' | 'old';

/**
 * Marks a lane the upgrade reads as a calendar's own, the lane v7.1 keyed by the calendar's entity
 * id: a character no lane written in YAML holds, so no lane's name is ever taken for one.
 */
const OWN_LANE = '\u0000';

/** Marks a lane written as another profile's id on purpose, for the lane pass to keep. */
const LANE_REFERENCE = '\u0000reference';

/** An entity id as the projection reads one on a calendar (`profiles.ts`). */
const ENTITY_ID = /^[a-z_]+\.[^\s]+$/;

/** Why a value was left out. */
export interface DroppedValue {
  /** The calendar or list it was written on. */
  readonly source: string;
  readonly key: string;
  readonly why: string;
}

/** One unit the upgrade split into several profiles, and the key that made it. */
export interface SplitUnit {
  /** The unit's key before: a calendar's or list's entity id, or `identity:<id>`. */
  readonly unit: string;
  /** The profiles it became, by id. */
  readonly into: ReadonlyArray<string>;
  /** The keys its sources disagreed on. */
  readonly by: ReadonlyArray<string>;
}

/** What the upgrade did. */
export interface MigrationReceipt {
  /** `future` and `current` pass through; `upgraded` read an older shape. */
  readonly kind: 'future' | 'current' | 'stamped' | 'upgraded';
  /** The units split, each named. */
  readonly splits: ReadonlyArray<SplitUnit>;
  /** What was left out, and why. */
  readonly dropped: ReadonlyArray<DroppedValue>;
  /**
   * Each old filter key's successors (backlog item 821, device memory): a calendar's or list's
   * entity id, or `identity:<id>`, to the `profile:<id>` keys now holding what it held.
   */
  readonly successors: Readonly<Record<string, ReadonlyArray<string>>>;
  /**
   * The profiles given an Automatic color (DESIGN A22), each with it, in order: every profile the
   * upgrade wrote that took no color from its calendars or lists.
   */
  readonly automatic?: ReadonlyArray<{ readonly id: string; readonly color: string }>;
  /** Lists whose order changed, as the tree orders them now. */
  readonly listOrder?: {
    readonly before: ReadonlyArray<string>;
    readonly after: ReadonlyArray<string>;
  };
}

/** The result of {@link migrate}. */
export interface Migration {
  /** The configuration in the profile shape, or the input itself where nothing changes. */
  readonly config: Readonly<Record<string, unknown>>;
  readonly receipt: MigrationReceipt;
}

type Block = Record<string, unknown>;

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
const isBlock = (value: unknown): value is Block =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** A label as parts: a string one, a list its non-empty strings. */
const partsOf = (label: unknown): string[] =>
  typeof label === 'string'
    ? label === ''
      ? []
      : [label]
    : Array.isArray(label)
      ? label.filter((part): part is string => typeof part === 'string' && part !== '')
      : [];

/** Viewer conditions as the card reads them: a list, one condition a list of one, none empty. */
const conditions = (value: unknown): unknown[] | undefined =>
  value === undefined || value === null
    ? undefined
    : Array.isArray(value)
      ? value.length
        ? value
        : undefined
      : [value];

/**
 * Conditions with the entity they read written in: a `state` or `numeric_state` condition naming
 * no entity reads the calendar or list it sits on (`utils/visibility.ts`), which a profile holding
 * several children cannot say, so the entity is written into each, at every depth.
 *
 * @param list - Conditions as one source holds them
 * @param entity - The source's entity
 * @returns The conditions, every such one naming it
 */
function bound(list: unknown[] | undefined, entity: string): unknown[] | undefined {
  const one = (condition: unknown): unknown => {
    if (!isBlock(condition)) return condition;
    const out: Block = { ...condition };
    // Without `condition`, one is read as a `state` condition (`utils/visibility.ts` › `judge`).
    const type = 'condition' in condition ? condition.condition : 'state';
    if (
      (type === 'state' || type === 'numeric_state') &&
      text(condition.entity) === undefined &&
      condition.entity_id === undefined
    ) {
      out.entity = entity;
    }
    if (Array.isArray(condition.conditions)) out.conditions = condition.conditions.map(one);
    else if (isBlock(condition.conditions)) out.conditions = one(condition.conditions);
    return out;
  };
  return list?.map(one);
}

const scaleOf = (value: unknown): number | undefined => {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) && number > 0 && number !== 1
    ? number
    : undefined;
};

const PICTURE = /^(\/|https?:\/\/|data:image\/)/i;
const PERSON = /^person\.[a-z0-9_]+$/;
const ICON = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/**
 * Whether a label is one emoji, a flag or a joined family included: one grapheme, and an emoji. A
 * symbol such as `€` or `•`, and a run of several emoji, read as text, and stay labels.
 *
 * @param part - The label
 * @returns True for one emoji
 */
function isOneEmoji(part: string): boolean {
  if (!EMOJI.test(part)) return false;
  // Counted as the avatar counts a name's letters (`todos/avatar.ts` › `graphemes`).
  return graphemes(part).length === 1;
}

/**
 * How a label part would draw as an avatar: a picture, an icon or emoji, or not at all. An emoji is
 * judged as the avatar judges it (`rendering/avatar-shape.ts` › `isGlyphLabel`), so a label leaves
 * its calendars only for an avatar that draws it: `🎉Go` stays a label, where the avatar would
 * draw its initial, and a flag or a joined family moves.
 */
function avatarKind(part: string, type: unknown): 'picture' | 'glyph' | undefined {
  if (type === 'text' || type === 'none' || type === 'tag') return undefined;
  if (PICTURE.test(part) || PERSON.test(part)) return type === 'icon' ? undefined : 'picture';
  if (type === 'image') return undefined;
  if (ICON.test(part) || part === 'home-assistant') return 'glyph';
  return isGlyphLabel(part) && isOneEmoji(part) ? 'glyph' : undefined;
}

/** Calendar-entry keys a profile holds in the new shape. */
const ENTRY_PROFILE_KEYS = ['lane', 'visibility', 'show_in_legend', 'hidden_by_default'];
/** Calendar-entry keys renamed on a calendar child. */
const ENTRY_RENAMED = ['accent_color', 'color'];
/** Calendar-entry keys that only point at structure. */
const ENTRY_STRUCTURE = ['entity', 'belongs_to', '_ownerId', '_lookFrom'];
/** Label keys, which the label rule moves or keeps. */
const LABEL_KEYS = ['label', 'label_type', 'label_icon_color', 'label_image_size'];
/** List keys the profile holds, or that only point at structure. */
const LIST_HANDLED = [
  'entity',
  'color',
  'lane',
  'visibility',
  'link_calendar',
  'belongs_to',
  'label',
  'label_type',
  'label_icon_color',
];
/**
 * Keys the profile shape reads that an older source never did: written on one there, they would
 * wake up, so they are dropped rather than carried.
 */
const NEW_KEYS: ReadonlySet<string> = new Set([
  'show_avatar',
  'event_color',
  'avatar',
  'avatar_size',
  'calendars',
  'todo_lists',
  'person',
  'text_scale_list',
]);
/** List keys the profile shape reads on a list that v7.1 did not: `text_scale` and `show_avatar`. */
const NEW_LIST_KEYS: ReadonlySet<string> = new Set([...NEW_KEYS, 'text_scale']);

/**
 * Which shape a configuration is.
 *
 * @param raw - The configuration as written
 * @returns Its shape
 */
export function shapeOf(raw: Readonly<Block>): ConfigShape {
  const version = raw.config_version;
  // As `config/config.ts` › `configVersionState` reads a version: a whole number above 7.
  if (Number.isInteger(version) && (version as number) > PROFILES_CONFIG_VERSION) return 'future';
  const old = raw.entities !== undefined || raw.todo_lists !== undefined;
  const flat = Array.isArray(raw.identities) && raw.identities.some(isBlock);
  const nested = Array.isArray(raw.profiles) || version === PROFILES_CONFIG_VERSION;
  if (nested) return old || flat ? 'mixed' : 'current';
  if (flat) return 'flat';
  return old ? 'old' : 'current';
}

/** One calendar entry or list the old shape holds. */
interface Source {
  readonly kind: 'entry' | 'list';
  readonly block: Block & { entity: string };
  /** A list's linked calendar, where the card holds it. */
  readonly linked?: string;
  /** That calendar's first entry. */
  readonly firstEntry?: Block & { entity: string };
}

/** What a source draws, in the terms a profile holds. */
interface Resolved {
  readonly color?: string;
  /** A lane's name, `@<calendar>` for a calendar's own lane, or `false` for none. */
  readonly lane: string | false;
  readonly visibility?: unknown[];
  readonly show_in_legend?: boolean;
  readonly hidden_by_default?: boolean;
}

/** A unit: what one chip held. */
interface Unit {
  readonly key: string;
  readonly kind: 'calendar' | 'list' | 'written';
  readonly calendar?: string;
  readonly flat?: Block & { id: string };
  readonly sources: Source[];
}

/**
 * The configuration in the profile shape (`config_version: 7`), and what the upgrade did.
 *
 * @param raw - The configuration as written
 * @returns The migration
 */
export function migrate(raw: Readonly<Record<string, unknown>>): Migration {
  return migrateWith(raw, [], true);
}

/**
 * {@link migrate}, with ids taken elsewhere reserved before any is minted.
 *
 * @param raw - The configuration as written
 * @param reserved - Ids no new profile may take
 * @param colors - Whether every profile is given a color: not for a Full-Size card's extra
 *   calendars, which take theirs beside the card's profiles as the card reads them
 * @returns The migration
 */
function migrateWith(
  raw: Readonly<Record<string, unknown>>,
  reserved: Iterable<string>,
  colors: boolean,
): Migration {
  const shape = shapeOf(raw);
  const empty = { splits: [], dropped: [], successors: {} };
  if (shape === 'future') return { config: raw, receipt: { kind: 'future', ...empty } };
  if (shape === 'current') {
    return raw.config_version === PROFILES_CONFIG_VERSION
      ? { config: raw, receipt: { kind: 'current', ...empty } }
      : {
          config: { ...raw, config_version: PROFILES_CONFIG_VERSION },
          receipt: { kind: 'stamped', ...empty },
        };
  }

  const dropped: DroppedValue[] = [];
  const splits: SplitUnit[] = [];
  const successors: Record<string, string[]> = {};
  const cardAccent = text(raw.accent_color);

  // ---- the sources ----------------------------------------------------------------------------
  // An item naming no entity id drew nothing; the receipt says so (`dropped`, key `entity`).
  const skipped = (item: unknown, why: string) => {
    const written = typeof item === 'string' ? item : isBlock(item) ? item.entity : undefined;
    dropped.push({
      source: typeof written === 'string' ? written : (JSON.stringify(written ?? item) ?? ''),
      key: 'entity',
      why,
    });
  };
  const entries: Array<Block & { entity: string }> = [];
  for (const entry of Array.isArray(raw.entities) ? (raw.entities as unknown[]) : []) {
    const block =
      typeof entry === 'string'
        ? text(entry) && { entity: entry.trim() }
        : isBlock(entry) && text(entry.entity)
          ? { ...entry, entity: text(entry.entity)! }
          : undefined;
    if (block && ENTITY_ID.test(block.entity)) entries.push(block);
    else skipped(entry, 'an entry naming no entity');
  }
  const listsWritten =
    typeof raw.todo_lists === 'string'
      ? [raw.todo_lists]
      : Array.isArray(raw.todo_lists)
        ? raw.todo_lists
        : [];
  const lists: Array<Block & { entity: string }> = [];
  for (const item of listsWritten as unknown[]) {
    const block =
      typeof item === 'string'
        ? { entity: item.trim() }
        : isBlock(item) && text(item.entity)
          ? { ...item, entity: text(item.entity)! }
          : undefined;
    if (!block || !isTodoListId(block.entity)) {
      skipped(item, 'a list naming no to-do list');
      continue;
    }
    if (lists.some((list) => list.entity === block.entity)) {
      for (const key of Object.keys(block))
        if (key !== 'entity')
          dropped.push({ source: block.entity, key, why: 'a repeated list: only the first drew' });
      continue;
    }
    lists.push(block);
  }
  // A to-do list named among the calendars too was read as a list alone: its entry drew nothing.
  for (let at = entries.length - 1; at >= 0; at--) {
    const entry = entries[at];
    if (!lists.some((list) => list.entity === entry.entity)) continue;
    entries.splice(at, 1);
    dropped.push({ source: entry.entity, key: 'entity', why: 'a list named among the calendars' });
  }
  const kept: Block[] = Array.isArray(raw.profiles)
    ? (raw.profiles as unknown[]).filter(isBlock).map((each) => clone(each))
    : [];
  const flat = new Map<string, Block & { id: string }>();
  if (Array.isArray(raw.identities)) {
    for (const item of raw.identities as unknown[]) {
      const id = isBlock(item) ? text(item.id) : undefined;
      if (id && PROFILE_ID.test(id) && !flat.has(id)) flat.set(id, { ...(item as Block), id });
    }
  }
  const owner = (block: Block) => {
    const id = text(block.belongs_to);
    return id !== undefined && flat.has(id) ? id : undefined;
  };
  for (const source of [...entries, ...lists]) {
    if (source.belongs_to !== undefined && !owner(source)) {
      dropped.push({
        source: source.entity,
        key: 'belongs_to',
        why: 'names no identity on the card',
      });
    }
  }

  // ---- ids: every id already on the card is reserved before any is minted -------------------
  // The profiles kept as written take their ids first (`profileIds`, written or derived), so
  // nothing appended moves them; a v7.2 identity whose id one of them already holds takes another,
  // before any unit holds the identity, so each one built below reads the id it will be written with.
  const keptIds = profileIds(kept, reserved).filter((id): id is string => !!id);
  // A lane's name too, where it is a valid id: a profile minted with it would take the lane over,
  // and the lane would have to be renamed on screen. A calendar's own entity id names no lane.
  const laneNames = [...entries, ...lists]
    .map((source) => text(source.lane))
    .filter(
      (lane): lane is string =>
        lane !== undefined &&
        PROFILE_ID.test(lane) &&
        !entries.some((entry) => entry.entity === lane && !text(entry.lane)),
    );
  const used = new Set<string>([...reserved, ...keptIds, ...laneNames]);
  const aliasOf = new Map<string, string>();
  for (const id of flat.keys()) if (!used.has(id)) used.add(id);
  const mint = (base: string) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
    used.add(id);
    return id;
  };
  for (const id of flat.keys()) if (keptIds.includes(id)) aliasOf.set(id, mint(id));
  for (const [id, identity] of flat) {
    if (aliasOf.has(id)) flat.set(id, { ...identity, id: aliasOf.get(id)! });
  }

  // ---- units ------------------------------------------------------------------------------------
  const units: Unit[] = [];
  const unitOf = new Map<string, Unit>();
  const unit = (key: string, init: Omit<Unit, 'key' | 'sources'>) => {
    let found = unitOf.get(key);
    if (!found) {
      found = { key, ...init, sources: [] };
      unitOf.set(key, found);
      units.push(found);
    }
    return found;
  };
  for (const entry of entries) {
    const id = owner(entry);
    const target = id
      ? unit(`identity:${id}`, { kind: 'written', flat: flat.get(id) })
      : unit(entry.entity, { kind: 'calendar', calendar: entry.entity });
    target.sources.push({ kind: 'entry', block: entry });
  }
  const firstEntryOf = (calendar: string) => entries.find((entry) => entry.entity === calendar);
  for (const list of lists) {
    const id = owner(list);
    const link = text(list.link_calendar);
    const linked = link && firstEntryOf(link) ? link : undefined;
    if (list.link_calendar !== undefined && !linked) {
      dropped.push({
        source: list.entity,
        key: 'link_calendar',
        why: 'names a calendar the card does not show',
      });
    }
    let target: Unit;
    if (id) target = unit(`identity:${id}`, { kind: 'written', flat: flat.get(id) });
    else if (linked) {
      // Rule T: a linked list follows its calendar into an identity only where every entry of
      // that calendar is under that one identity.
      const owners = [
        ...new Set(entries.filter((entry) => entry.entity === linked).map((each) => owner(each))),
      ];
      target =
        owners.length === 1 && owners[0] !== undefined
          ? unit(`identity:${owners[0]}`, { kind: 'written', flat: flat.get(owners[0]) })
          : (unitOf.get(linked) ?? unit(list.entity, { kind: 'list' }));
    } else target = unit(list.entity, { kind: 'list' });
    target.sources.push({
      kind: 'list',
      block: list,
      linked,
      firstEntry: linked ? firstEntryOf(linked) : undefined,
    });
  }
  // Calendars before list-only units, each in its order of appearance.
  units.sort((a, b) => Number(a.kind === 'list') - Number(b.kind === 'list'));

  // v7.1 keyed a lane by its text, else by the calendar's entity id, and grouped by that key: a key
  // equal to the entity id of a calendar written with no lane is that calendar's own lane.
  const laneKeyOf = (entry: Block & { entity: string }) => text(entry.lane) ?? entry.entity;
  const ownLanes = new Set(entries.filter((entry) => !text(entry.lane)).map((each) => each.entity));
  const laneOf = (key: string) => (ownLanes.has(key) ? `${OWN_LANE}${key}` : key);

  const resolve = (source: Source): Resolved => {
    const block = source.block;
    if (source.kind === 'entry') {
      return {
        color: text(block.accent_color),
        lane: laneOf(text(block.lane) ?? block.entity),
        visibility: bound(conditions(block.visibility), block.entity),
      };
    }
    const first = source.firstEntry;
    let visibility = bound(conditions(block.visibility), block.entity);
    if (!visibility && source.linked) {
      const each = entries
        .filter((entry) => entry.entity === source.linked)
        .map((entry) => bound(conditions(entry.visibility), entry.entity));
      visibility = each.some((one) => one === undefined)
        ? undefined
        : each.every((one) => same(one, each[0]))
          ? each[0]
          : [
              {
                condition: 'or',
                conditions: each.map((one) => ({ condition: 'and', conditions: one })),
              },
            ];
    }
    // A list's lane names a lane, or a calendar meaning the lane that calendar draws in, as v7.1's
    // `listLane` read it; one naming a calendar the card lacks names none.
    const written = text(block.lane);
    let lane: string | false | undefined;
    if (written) {
      const calendar = firstEntryOf(written);
      lane = entries.some((entry) => laneKeyOf(entry) === written)
        ? laneOf(written)
        : calendar
          ? laneOf(laneKeyOf(calendar))
          : CALENDAR_ID.test(written)
            ? undefined
            : laneOf(written);
    } else if (first) lane = laneOf(laneKeyOf(first));
    const color =
      text(block.color) ??
      (first ? text(first.accent_color) : undefined) ??
      (first && cardAccent === 'home-assistant' ? 'home-assistant' : undefined);
    return { color, lane: lane ?? false, visibility };
  };

  const out: Block[] = [];
  // A v7.2 identity nothing belongs to (a café's staff) leads, as its chip did.
  for (const [key, identity] of flat) {
    if (!unitOf.has(`identity:${key}`)) {
      out.push(writtenProfile(identity));
      successors[`identity:${key}`] = [profileKey(identity.id)];
    }
  }

  for (const each of units) {
    const sources = each.sources;
    const look = each.kind === 'written' && hasLook(each.flat!);
    // The chip's switches, from the unit's first entry that sets each, as the filter read them.
    const flagOf = (key: string) =>
      sources
        .filter((source) => source.kind === 'entry')
        .map((source) => source.block[key])
        .find((value) => typeof value === 'boolean') as boolean | undefined;
    const flags = {
      show_in_legend:
        each.kind === 'written' ? bool(each.flat!.show_in_legend) : flagOf('show_in_legend'),
      hidden_by_default:
        each.kind === 'written' ? bool(each.flat!.hidden_by_default) : flagOf('hidden_by_default'),
    };
    for (const source of sources) {
      if (source.kind !== 'entry' || each.kind === 'written') continue;
      for (const key of ['show_in_legend', 'hidden_by_default'] as const) {
        const value = source.block[key];
        if (typeof value === 'boolean' && value !== flags[key]) {
          dropped.push({
            source: source.block.entity,
            key,
            why: 'a later entry’s switch: the first decided',
          });
        }
      }
    }

    // ---- split by contiguous runs ------------------------------------------------------------
    interface Piece {
      readonly sources: Source[];
      readonly sig: Resolved;
      entries: number;
    }
    const pieces: Piece[] = [];
    const sigOf = (source: Source): Resolved => {
      const resolved = resolve(source);
      return look
        ? { lane: false, visibility: resolved.visibility }
        : { ...resolved, color: resolved.color };
    };
    // Whether a source can sit in a piece: the profile holds one lane, one Who Sees It, one chip
    // and one color it can give every child that writes none. A child with a color the profile
    // lacks keeps its own; one lacking the profile's color cannot say so, so it splits.
    const fits = (piece: Piece, sig: Resolved) =>
      same(piece.sig.lane, sig.lane) &&
      same(piece.sig.visibility, sig.visibility) &&
      (look || piece.sig.color === undefined || sig.color !== undefined);
    for (const source of sources) {
      const sig = sigOf(source);
      let piece: Piece | undefined;
      if (source.kind === 'entry') {
        const last = pieces[pieces.length - 1];
        piece = last && last.entries > 0 && fits(last, sig) ? last : undefined;
      } else {
        // A linked list joins its calendar's first entry's piece where it resolves alike and the
        // calendar draws a chip; a list left out of the filter with its calendar keeps its own
        // chip, so it splits off (A6). A list a v7.2 identity holds, or one linked to nothing,
        // joins the first piece it resolves alike with.
        const head = source.firstEntry
          ? pieces.find((one) => one.sources.some((s) => s.block === source.firstEntry))
          : pieces.find((one) => fits(one, sig));
        const leftOut = each.kind !== 'written' && flags.show_in_legend === false;
        piece = head && fits(head, sig) && !leftOut ? head : undefined;
      }
      if (!piece) {
        piece = { sources: [], sig, entries: 0 };
        pieces.push(piece);
      }
      piece.sources.push(source);
      if (source.kind === 'entry') piece.entries++;
    }

    const ids: string[] = [];
    pieces.forEach((piece, n) => {
      const profile = buildProfile(each, piece, n, flags, look, mint, dropped, resolve);
      ids.push(profile.id as string);
      out.push(profile);
      // A list's id was a key of the filter where it drew a chip of its own: it moves with it.
      for (const source of piece.sources) {
        if (source.kind === 'list')
          successors[source.block.entity] ??= [profileKey(profile.id as string)];
      }
    });
    successors[each.key] = ids.map((id) => profileKey(id));
    if (pieces.length > 1) {
      // A child keeps a color of its own, so color splits only where one piece has none.
      const by = (['color', 'lane', 'visibility'] as const).filter((key) =>
        key === 'color'
          ? pieces.some((piece) => piece.sig.color === undefined) &&
            pieces.some((piece) => piece.sig.color !== undefined)
          : pieces.some((piece) => !same(piece.sig[key], pieces[0].sig[key])),
      );
      if (flags.show_in_legend === false && pieces.some((piece) => piece.entries === 0)) {
        by.push('show_in_legend' as never);
      }
      splits.push({ unit: each.key, into: ids, by });
    }
  }

  // ---- lanes ------------------------------------------------------------------------------------
  // A lane's name equal to an id would join that profile's lane: it takes a suffix instead.
  const ids = new Set([
    ...keptIds,
    ...out.map((profile) => text(profile.id)).filter((id): id is string => !!id),
  ]);
  for (const profile of out) {
    const lane = profile.lane;
    const reference = profile[LANE_REFERENCE] === true;
    delete profile[LANE_REFERENCE];
    if (typeof lane === 'string' && !reference && !lane.startsWith(OWN_LANE) && ids.has(lane)) {
      profile.lane = `${lane} (lane)`;
    }
  }
  // A calendar's own lane (`OWN_LANE`) is the lane it drew in under its entity id: the first profile
  // holding its entries in it draws it as its own lane, and every other source in it shares that
  // profile's lane by naming it.
  const holds = (profile: Block, calendar: string) =>
    ((profile.calendars as unknown[] | undefined) ?? []).some(
      (child) => (typeof child === 'string' ? child : (child as Block).entity) === calendar,
    );
  const ownerOf = new Map<string, Block>();
  for (const profile of out) {
    const lane = profile.lane;
    if (typeof lane !== 'string' || !lane.startsWith(OWN_LANE)) continue;
    const calendar = lane.slice(OWN_LANE.length);
    if (!ownerOf.has(calendar) && holds(profile, calendar)) ownerOf.set(calendar, profile);
  }
  for (const profile of out) {
    const lane = profile.lane;
    if (typeof lane !== 'string' || !lane.startsWith(OWN_LANE)) continue;
    const calendar = lane.slice(OWN_LANE.length);
    const owner = ownerOf.get(calendar) ?? out.find((each) => holds(each, calendar));
    if (owner === undefined || owner === profile) delete profile.lane;
    else profile.lane = owner.id;
  }

  const config: Block = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!['entities', 'todo_lists', 'identities', 'profiles', 'config_version'].includes(key)) {
      config[key] = clone(value);
    }
  }
  config.config_version = PROFILES_CONFIG_VERSION;
  // An older card's Full Size calendars never read `show_avatar` either: left in `overlay.entities`,
  // it would wake up there (`overlayProfiles`), so it goes, as from the card's own entries.
  if (isBlock(config.overlay) && Array.isArray(config.overlay.entities)) {
    config.overlay.entities = (config.overlay.entities as unknown[]).map((item) => {
      if (!isBlock(item) || item.show_avatar === undefined) return item;
      const rest: Block = { ...item };
      delete rest.show_avatar;
      dropped.push({
        source: text(item.entity) ?? '',
        key: 'show_avatar',
        why: 'a key the profile shape would read',
      });
      return rest;
    });
  }
  config.profiles = [...kept, ...out];
  const automatic = colors ? giveColors(raw, entries, lists, [...kept, ...out], cardAccent) : [];
  const before = lists.map((list) => list.entity);
  const after = out.flatMap((profile) =>
    ((profile.todo_lists as unknown[] | undefined) ?? []).map((list) =>
      typeof list === 'string' ? list : ((list as Block).entity as string),
    ),
  );
  return {
    config,
    receipt: {
      kind: 'upgraded',
      splits,
      dropped,
      successors,
      ...(automatic.length > 0 && { automatic }),
      ...(!same(before, after) && { listOrder: { before, after } }),
    },
  };
}

const bool = (value: unknown): boolean | undefined =>
  typeof value === 'boolean' ? value : undefined;

/** Whether a v7.2 identity gave its sources a look: a person always, a shared space with one. */
function hasLook(identity: Block): boolean {
  return (
    identity.kind === 'person' || text(identity.color) !== undefined || identity.label !== undefined
  );
}

/** A v7.2 identity as a profile, without its children. */
function writtenProfile(identity: Block & { id: string }): Block {
  const profile: Block = { id: identity.id };
  if (text(identity.name)) profile.name = text(identity.name);
  const person = text(identity.person);
  if (person && PERSON.test(person)) profile.person = person;
  if (text(identity.color)) profile.color = text(identity.color);
  else if (hasLook(identity)) profile.color = paletteOf(identity.id);
  const label = identity.label;
  if (label === 'none' || identity.label_type === 'none') profile.avatar = 'none';
  else if (typeof label === 'string' && label !== '') profile.avatar = label;
  if (text(identity.label_image_size) || typeof identity.label_image_size === 'number') {
    profile.avatar_size = identity.label_image_size;
  }
  if (typeof identity.show_in_legend === 'boolean')
    profile.show_in_legend = identity.show_in_legend;
  if (typeof identity.hidden_by_default === 'boolean') {
    profile.hidden_by_default = identity.hidden_by_default;
  }
  // An identity with neither name nor person showed its id; a profile would show a child's name.
  if (!profile.name && !profile.person) profile.name = identity.id;
  return profile;
}

/**
 * The palette color v7.2 gave an identity with a look and no `color`, by its id
 * (`config/identities.ts` › `paletteColor` at v7.2), written so the upgrade keeps it.
 */
function paletteOf(id: string): string {
  const palette = [
    'red',
    'pink',
    'purple',
    'deep-purple',
    'indigo',
    'blue',
    'light-blue',
    'cyan',
    'teal',
    'green',
    'light-green',
    'amber',
    'orange',
    'deep-orange',
    'brown',
    'blue-grey',
  ];
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  return `var(--${palette[hash % palette.length]}-color)`;
}

/** The label a source draws ahead of titles, as `todos/config.ts` › `listLabel` read a list's. */
function drawnLabel(source: Source): Block {
  const block = source.block;
  const pick = (from: Block, iconColor?: unknown) => ({
    parts: partsOf(from.label),
    ...(from.label_type !== undefined && { label_type: from.label_type }),
    ...(text(iconColor ?? from.label_icon_color) && {
      label_icon_color: text(iconColor ?? from.label_icon_color),
    }),
    ...(source.kind === 'entry' &&
      from.label_image_size !== undefined && { label_image_size: from.label_image_size }),
    ...(Array.isArray(from.label) && { list: true }),
  });
  if (source.kind === 'entry') return pick(block);
  if (block.label !== undefined) return pick(block);
  const first = source.firstEntry;
  if (block.label_type !== undefined || !first || first.label === undefined) return { parts: [] };
  return {
    parts: partsOf(first.label),
    ...(first.label_type !== undefined && { label_type: first.label_type }),
    ...(text(block.label_icon_color ?? first.label_icon_color) && {
      label_icon_color: text(block.label_icon_color ?? first.label_icon_color),
    }),
    ...(Array.isArray(first.label) && { list: true }),
  };
}

/** Writes a drawn label as a child's own. */
function writeLabel(child: Block, label: Block, sizes: boolean): void {
  const parts = label.parts as string[];
  if (parts.length === 0) return;
  child.label = parts.length === 1 && !label.list ? parts[0] : parts;
  if (label.label_type !== undefined) child.label_type = label.label_type;
  if (label.label_icon_color !== undefined) child.label_icon_color = label.label_icon_color;
  if (sizes && label.label_image_size !== undefined)
    child.label_image_size = label.label_image_size;
}

function buildProfile(
  each: Unit,
  piece: { readonly sources: Source[]; readonly sig: Resolved; entries: number },
  n: number,
  flags: { show_in_legend?: boolean; hidden_by_default?: boolean },
  look: boolean,
  mint: (base: string) => string,
  dropped: DroppedValue[],
  resolve: (source: Source) => Resolved,
): Block {
  const sources = piece.sources;
  const entries = sources.filter((source) => source.kind === 'entry');
  const lists = sources.filter((source) => source.kind === 'list');
  let profile: Block;
  if (each.kind === 'written') {
    const written = writtenProfile(each.flat!);
    if (n === 0) profile = written;
    else {
      const { id, name, ...rest } = written;
      profile = { id: mint(id as string), name: `${(name as string) ?? id} · ${n + 1}`, ...rest };
      // Shares the first piece's lane by naming it, which the lane pass keeps (`LANE_REFERENCE`).
      if (look) {
        profile.lane = id;
        profile[LANE_REFERENCE] = true;
      }
    }
  } else {
    profile = { id: mint(objectIdOf(sources[0].block.entity)) };
    if (n > 0) {
      // A piece of a split is named after what tells it apart: a list split off its calendar's
      // chip after the list, as its own chip read; another after its calendar's name and number.
      const list = entries.length === 0 ? lists[0] : undefined;
      const base = text(each.sources[0].block.name);
      const lane = typeof piece.sig.lane === 'string' && !piece.sig.lane.startsWith(OWN_LANE);
      const name = list
        ? text(list.block.name)
        : lane
          ? (piece.sig.lane as string)
          : base
            ? `${base} · ${n + 1}`
            : undefined;
      if (name) profile.name = name;
    }
    if (flags.show_in_legend !== undefined) profile.show_in_legend = flags.show_in_legend;
    if (flags.hidden_by_default !== undefined) profile.hidden_by_default = flags.hidden_by_default;
    // A list split off its calendar's chip keeps the chip it had: listed, and, where its calendar
    // was left out of the filter, a chip of its own that started shown.
    if (entries.length === 0 && lists.some((list) => list.linked)) {
      delete profile.show_in_legend;
      if (flags.show_in_legend === false) delete profile.hidden_by_default;
    }
  }

  const resolved = sources.map(resolve);
  const sig = piece.sig;
  if (!look) {
    if (sig.color !== undefined) profile.color = sig.color;
    // A calendar's own lane (`@calendar.x`) is settled once every piece is built.
    profile.lane = sig.lane;
  }
  if (sig.visibility !== undefined) profile.visibility = clone(sig.visibility);

  // ---- the avatar ----------------------------------------------------------------------------
  const labels = look ? [] : sources.map(drawnLabel);
  const first = labels[0];
  // A list draws its label at text height whatever a calendar's picture height says, so the
  // height is compared among calendars alone.
  const sized = labels.filter((_, at) => sources[at].kind === 'entry');
  const shape = ({ label_image_size: _, ...rest }: Block) => rest;
  const agreed =
    first !== undefined &&
    labels.every((label) => same(shape(label), shape(first))) &&
    sized.every((label) => same(label.label_image_size, sized[0].label_image_size)) &&
    (first.parts as string[]).length === 1 &&
    !first.list
      ? avatarKind((first.parts as string[])[0], first.label_type)
      : undefined;
  // What the avatar draws leaves the children, `home-assistant` included; anything else stays their
  // label.
  const childLabels = agreed === undefined;
  if (agreed !== undefined) {
    profile.avatar = (first.parts as string[])[0];
    const size = sized[0]?.label_image_size;
    if (agreed === 'picture' && size !== undefined) profile.avatar_size = size;
  }

  // What a v7.2 identity's look drew ahead of its children's titles where its avatar cannot draw
  // it alone: a label of several parts or of words. Its children carry it as their own, the avatar
  // off ahead of them.
  const lookOwn = ((): Block | undefined => {
    if (!look) return undefined;
    const flat = each.flat!;
    const label = flat.label;
    const scalar = typeof label === 'string' ? avatarKind(label, flat.label_type) : undefined;
    // A picture, a person's, an icon or an emoji is the avatar alone; a tint written beside it,
    // inert there, stays as written on each child.
    if (label === undefined || scalar !== undefined) {
      return text(flat.label_icon_color)
        ? { label_icon_color: text(flat.label_icon_color) }
        : undefined;
    }
    if (label === 'none' || flat.label_type === 'none') return undefined;
    return {
      label: clone(label),
      ...(flat.label_type !== undefined && { label_type: flat.label_type }),
      ...(text(flat.label_icon_color) && { label_icon_color: text(flat.label_icon_color) }),
      ...(flat.label_image_size !== undefined && { label_image_size: flat.label_image_size }),
    };
  })();

  // Under a look, the avatar draws ahead of a child's title only where the identity drew what an
  // avatar draws there: a picture, its own or its person's, an icon or an emoji. Anything else it
  // drew the child carries itself (`lookOwn`).
  const lookDrewAvatar = (() => {
    if (!look) return false;
    const flat = each.flat!;
    const label = flat.label;
    if (label === undefined) return text(flat.person) !== undefined;
    return typeof label === 'string' && avatarKind(label, flat.label_type) !== undefined;
  })();

  const carry = (
    from: Block,
    to: Block,
    handled: ReadonlyArray<string>,
    fresh: ReadonlySet<string>,
  ) => {
    for (const key of Object.keys(from)) {
      if (handled.includes(key)) continue;
      if (fresh.has(key)) {
        dropped.push({
          source: from.entity as string,
          key,
          why: 'a key the profile shape would read',
        });
        continue;
      }
      to[key] = clone(from[key]);
    }
  };

  const calendars = entries.map((source, index) => {
    const block = source.block;
    const child: Block = { entity: block.entity };
    if (!look && resolved[sources.indexOf(source)].color !== profile.color) {
      child.color = resolved[sources.indexOf(source)].color;
    }
    if (text(block.color)) child.event_color = text(block.color);
    if (look) {
      for (const key of [
        'label',
        'label_type',
        'label_icon_color',
        'label_image_size',
        'accent_color',
        'lane',
      ])
        if (block[key] !== undefined)
          dropped.push({
            source: block.entity,
            key,
            why: 'rested under a v7.2 identity with a look',
          });
      if (lookOwn !== undefined) Object.assign(child, clone(lookOwn));
      if (!lookDrewAvatar) child.show_avatar = false;
    } else {
      // What moved to the avatar, a picture with its height, an icon or an emoji, leaves the
      // calendar's label. A label key written with no label drew nothing, and is kept.
      if (childLabels) {
        writeLabel(child, labels[sources.indexOf(source)], true);
        for (const key of LABEL_KEYS)
          if (block[key] !== undefined) child[key] ??= clone(block[key]);
        child.show_avatar = false;
      } else if (block.label_icon_color !== undefined) {
        child.label_icon_color = clone(block.label_icon_color);
      }
    }
    carry(
      block,
      child,
      [...ENTRY_PROFILE_KEYS, ...ENTRY_RENAMED, ...ENTRY_STRUCTURE, ...LABEL_KEYS],
      NEW_KEYS,
    );
    void index;
    return Object.keys(child).length === 1 ? block.entity : child;
  });

  const todoLists = lists.map((source) => {
    const block = source.block;
    const child: Block = { entity: block.entity };
    if (text(block.name)) child.name = text(block.name);
    const color = resolved[sources.indexOf(source)].color;
    if (!look && color !== profile.color && color !== undefined) child.color = color;
    // A linked calendar's scale reached the list's to-dos on calendar days; it is the list's own now.
    const scale = source.firstEntry ? scaleOf(source.firstEntry.text_scale) : undefined;
    if (scale !== undefined) child.text_scale = scale;
    if (!look) {
      if (childLabels) writeLabel(child, labels[sources.indexOf(source)], false);
      if (childLabels) child.show_avatar = false;
    } else {
      if (lookOwn?.label !== undefined) {
        // A list draws its label at text height: no picture height.
        const own = clone(lookOwn);
        delete own.label_image_size;
        Object.assign(child, own);
      }
      if (!lookDrewAvatar) child.show_avatar = false;
    }
    carry(block, child, LIST_HANDLED, NEW_LIST_KEYS);
    return Object.keys(child).length === 1 ? block.entity : child;
  });
  if (calendars.length) profile.calendars = calendars;
  if (todoLists.length) profile.todo_lists = todoLists;
  return profile;
}

/**
 * The profiles a full-size card draws where its `overlay:` block writes `entities` (A5): no new
 * overlay syntax, so an `overlay.entities` item still replaces its calendar's entry whole, as it
 * always did, and is matched to the card's tree by entity id, under the profile holding the card's
 * first entry for that id, so it draws in that profile's chip, color and lane. An item naming a
 * calendar the card lacks becomes a profile of its own, as an older card's would. A profile none
 * of whose calendars the block names draws none there and keeps its lists. A linked list no longer
 * rescales with a calendar the block rescales: a list draws at its own `text_scale`.
 *
 * @param profiles - The card's `profiles`, as written in the profile shape
 * @param entities - `overlay.entities` as written
 * @returns The full-size card's `profiles`
 */
export function overlayProfiles(profiles: ReadonlyArray<unknown>, entities: unknown): Block[] {
  // Each profile keeps the id the card reads it by, written out, so the profiles added below
  // can never move it.
  const blocks = profiles.filter(isBlock);
  const resolved = profileIds(blocks);
  // Each keeps the first calendar its card read it from, which its `home-assistant` color and icon
  // follow while the block names none of its calendars (`Profile._source`).
  const firstOf = (profile: Block) => {
    const [child] = Array.isArray(profile.calendars) ? (profile.calendars as unknown[]) : [];
    return text(typeof child === 'string' ? child : isBlock(child) ? child.entity : undefined);
  };
  const tree: Array<Block & { calendars: unknown[] }> = blocks.map((profile, at) => ({
    ...profile,
    id: resolved[at],
    calendars: [],
    ...(firstOf(profile) !== undefined && { _source: firstOf(profile) }),
  }));
  const holder = (entity: string) =>
    blocks.findIndex(
      (profile) =>
        Array.isArray(profile.calendars) &&
        (profile.calendars as unknown[]).some(
          (child) =>
            text(typeof child === 'string' ? child : isBlock(child) ? child.entity : undefined) ===
            entity,
        ),
    );
  const loose: unknown[] = [];
  for (const item of Array.isArray(entities) ? (entities as unknown[]) : []) {
    const block = typeof item === 'string' ? { entity: item } : isBlock(item) ? item : undefined;
    const entity = block ? text(block.entity) : undefined;
    if (!block || !entity) continue;
    const at = holder(entity);
    if (at < 0) {
      loose.push(item);
      continue;
    }
    // As an older card's entry did, it draws no avatar, unless it says so itself.
    const child: Block = { entity, show_avatar: bool(block.show_avatar) ?? false };
    for (const [key, value] of Object.entries(block)) {
      if ([...ENTRY_PROFILE_KEYS, ...ENTRY_STRUCTURE, 'show_avatar'].includes(key)) continue;
      if (key === 'accent_color') child.color = clone(value);
      else if (key === 'color') child.event_color = clone(value);
      else child[key] = clone(value);
    }
    // Its own Who Sees It holds in Full Size beside its profile's, as it did on its entry: an
    // internal key the projection reads, never one the card's YAML writes (`flattenProfiles`).
    const own = bound(conditions(block.visibility), entity);
    if (own !== undefined) child._visibility = own;
    tree[at].calendars.push(child);
  }
  const ids = tree.map((profile) => text(profile.id)).filter((id): id is string => !!id);
  const extra = loose.length
    ? (migrateWith({ entities: loose }, ids, false).config.profiles as Block[])
    : [];
  // Read as an older card's entries, they lose a `show_avatar` they write (`NEW_KEYS`); written
  // on a card of profiles, it is the author's, so it is put back on the entry it was written on.
  // A calendar's entries keep their order through the migration, so each takes the next one's.
  const written = new Map<string, Array<boolean | undefined>>();
  for (const item of loose) {
    const block = typeof item === 'string' ? { entity: item } : isBlock(item) ? item : undefined;
    const entity = block ? text(block.entity) : undefined;
    if (block && entity)
      written.set(entity, [...(written.get(entity) ?? []), bool(block.show_avatar)]);
  }
  for (const profile of extra) {
    if (!Array.isArray(profile.calendars)) continue;
    profile.calendars = (profile.calendars as unknown[]).map((child) => {
      const block = typeof child === 'string' ? { entity: child } : child;
      const entity = isBlock(block) ? text(block.entity) : undefined;
      const shown = entity === undefined ? undefined : written.get(entity)?.shift();
      return shown === undefined || !isBlock(block) ? child : { ...block, show_avatar: shown };
    });
  }
  return [...tree, ...extra];
}

/**
 * Gives every profile a color (DESIGN A22), keeping what each calendar and list drew:
 *
 * 1. A list with no color of its own, and none from its calendar, drew the next free color of the
 *    lists' palette, in list order (`todos/colors.ts`): it keeps it as its own.
 * 2. A profile of lists alone that writes none takes its first list's color.
 * 3. Every profile still without one takes its Automatic color (`config/profile-colors.ts`), as the
 *    card resolves it for a profile written without one, so the card reads the result unchanged,
 *    clear of every color written so far, the lists' included.
 * 4. A list's own color equal to its profile's is left unwritten, which draws the same.
 *
 * @param raw - The configuration as written
 * @param entries - Its calendar entries
 * @param lists - Its lists
 * @param tree - Every profile it becomes, in order; changed in place
 * @param cardAccent - The card's accent
 * @returns The profiles given an Automatic color, each with it
 */
function giveColors(
  raw: Readonly<Block>,
  entries: ReadonlyArray<Block & { entity: string }>,
  lists: ReadonlyArray<Block & { entity: string }>,
  tree: ReadonlyArray<Block>,
  cardAccent: string | undefined,
): Array<{ id: string; color: string }> {
  const first = (calendar: unknown) =>
    typeof calendar === 'string' ? entries.find((entry) => entry.entity === calendar) : undefined;
  const oldOwn = lists.map((list) => {
    const linked = first(text(list.link_calendar));
    return (
      text(list.color) ??
      (linked
        ? (text(linked.accent_color) ?? (cardAccent === 'home-assistant' ? cardAccent : undefined))
        : undefined)
    );
  });
  const was = listColorTokens(
    oldOwn,
    calendarColors({ accent_color: raw.accent_color, entities: entries }),
  );
  const drew = new Map(
    lists.flatMap((list, at) =>
      was[at] === undefined ? [] : [[list.entity, `var(--${was[at]}-color)`] as const],
    ),
  );
  // A profile's lists as written: one written alone is a list of one; anything but a list's id or
  // a block is left as it is, as the card reads it (`profiles.ts` › `readProfiles`).
  const childrenOf = (profile: Block): unknown[] | undefined =>
    typeof profile.todo_lists === 'string'
      ? [profile.todo_lists]
      : Array.isArray(profile.todo_lists)
        ? (profile.todo_lists as unknown[])
        : undefined;
  const blockOf = (child: unknown): Block | undefined =>
    typeof child === 'string' ? { entity: child } : isBlock(child) ? child : undefined;
  const listsOf = (profile: Block): Block[] =>
    (childrenOf(profile) ?? []).flatMap((child): Block[] => {
      const block = blockOf(child);
      return block === undefined ? [] : [block];
    });
  // A list that draws a color of its own or its profile's already, a v7.2 identity's look among
  // them, drew no palette color.
  for (const profile of tree) {
    for (const child of listsOf(profile)) {
      if (text(child.color) ?? text(profile.color)) drew.delete(child.entity as string);
    }
  }
  // Every list that drew a palette color keeps it as its own, so the Automatic colors below keep
  // clear of it as they would on the card that reads the result.
  for (const profile of tree) {
    const children = childrenOf(profile);
    children?.forEach((child, index) => {
      const block = blockOf(child);
      const color = block && drew.get(block.entity as string);
      if (!block || color === undefined) return;
      children[index] = { ...block, color };
      profile.todo_lists = children;
    });
  }
  for (const profile of tree) {
    if (text(profile.color) !== undefined) continue;
    if (Array.isArray(profile.calendars) && profile.calendars.length > 0) continue;
    // Its first list's, as the card reads a profile of lists that writes none
    // (`profile-colors.ts`).
    const color = text(listsOf(profile)[0]?.color);
    if (color !== undefined) profile.color = color;
  }
  const read = readProfiles(tree);
  const resolved = profileColors(read, raw.accent_color, raw.duplicate_accent_color);
  const automatic: Array<{ id: string; color: string }> = [];
  read.forEach(({ profile }, at) => {
    if (profile.color !== undefined) return;
    const color = resolved.get(profile.id)!;
    tree[at].color = color;
    automatic.push({ id: profile.id, color });
  });
  // A list's own color equal to its profile's draws the same unwritten.
  for (const profile of tree) {
    const children = childrenOf(profile);
    children?.forEach((child, index) => {
      if (!isBlock(child)) return;
      const block = child;
      if (text(block.color) === undefined || text(block.color) !== text(profile.color)) return;
      const rest: Block = { ...block };
      delete rest.color;
      children[index] = Object.keys(rest).length === 1 ? rest.entity : rest;
    });
  }
  return automatic;
}
