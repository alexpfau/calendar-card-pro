/**
 * A calendar entry's `rules` as the editor edits them (`events.ts` › `entryForTitle` applies
 * them): one row per rule with its words, how they match, its label and its color, and the
 * operations on the list. Also the offer to fold a calendar listed once per keyword, the way cards
 * gave events a look by their words before rules existed, into one entry with rules.
 *
 * DOM-free, so the tests and the element read the same answers.
 */

import * as EditorProfiles from './profiles';
import { deepEqual } from './value';
import { compiles, fromPattern } from './word-lists';
import * as Config from '../../config/config';
import { overlayConfig } from '../../config/overlay';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import { getLabelType, isLabelType } from '../../utils/helpers';
import { filterMatchOf } from '../../utils/word-match';

type Block = Record<string, unknown>;

const isBlock = (value: unknown): value is Block =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** How a rule's label is edited: an icon picker, or text such as an emoji. */
export type LabelMode = 'icon' | 'text';

/**
 * An entry's rules as written, each kept as it stands, a malformed one included, so the editor
 * never drops what it cannot draw.
 *
 * @param entry - An entry under `entities`
 * @returns The rules, none for an entry without
 */
export function rulesOf(entry: unknown): ReadonlyArray<unknown> {
  return isBlock(entry) && Array.isArray(entry.rules) ? entry.rules : [];
}

/**
 * Whether a rule's label is one the row edits: a single value that is an icon or text. A picture,
 * a person, a list of parts or the `home-assistant` icon stays as written in YAML.
 *
 * @param label - The rule's label
 * @returns The mode that edits it, or undefined where the row only shows it
 */
export function editableLabelMode(label: unknown): LabelMode | undefined {
  if (label === undefined || label === '') return 'icon';
  if (typeof label !== 'string') return undefined;
  const type = getLabelType(label);
  if (type === 'icon') return label.startsWith('mdi:') ? 'icon' : undefined;
  return type === 'text' ? 'text' : undefined;
}

/**
 * A rule's row form data: its words, how they match, its label and its color, as stored.
 *
 * @param rule - The rule as written
 * @returns The data
 */
export function ruleFormData(rule: unknown): Record<string, unknown> {
  const block = isBlock(rule) ? rule : {};
  return {
    words: typeof block.words === 'string' ? block.words : '',
    match: filterMatchOf(block.match),
    label: typeof block.label === 'string' ? block.label : '',
    color: typeof block.color === 'string' ? block.color : '',
  };
}

/** Returns the literal terms that fit the editor's single-line inputs, if any. */
export function editableWordTerms(pattern: string): ReadonlyArray<string> | undefined {
  return /[\r\n]/.test(pattern) ? undefined : fromPattern(pattern);
}

/**
 * A rule with some of its fields changed: an empty value, or `anywhere` for its match, is no
 * value, so the YAML keeps only what the rule sets. Keys the row does not edit are kept.
 *
 * @param rule - The rule as it stands now
 * @param changed - The fields the row changed, by name
 * @returns The rule to store
 */
export function withChanges(rule: unknown, changed: Readonly<Record<string, unknown>>): Block {
  const out: Block = { ...(isBlock(rule) ? rule : {}) };
  for (const [key, value] of Object.entries(changed)) {
    const none =
      value === undefined ||
      value === null ||
      (typeof value === 'string' && value.trim() === '' && key !== 'words') ||
      (key === 'match' && filterMatchOf(value) === 'anywhere');
    if (none) delete out[key];
    else out[key] = key === 'color' && typeof value === 'string' ? value.trim() : value;
  }
  if (out.words === undefined) out.words = '';
  return out;
}

/**
 * A list with one member moved to another place.
 *
 * @param list - The list
 * @param from - Where the member is
 * @param to - Where it goes
 * @returns The list after the move
 */
export function moved<T>(list: ReadonlyArray<T>, from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Whether the card applies a rule: its words hold something, and compile as it builds them.
 *
 * @param rule - The rule as written
 * @returns False for a rule the card skips
 */
export function ruleApplies(rule: unknown): boolean {
  const data = ruleFormData(rule);
  const words = data.words as string;
  return words.trim() !== '' && compiles(words, data.match);
}

//-----------------------------------------------------------------------------
// FOLD INTO RULES
//-----------------------------------------------------------------------------

/**
 * The keys a keyword entry may differ from the "everything else" entry in: what it filters with,
 * and the look a rule carries. `name` belongs to the calendar, whichever entry writes it.
 */
const FOLDED_KEYS: ReadonlySet<string> = new Set([
  'allowlist',
  'filter_match',
  'label',
  'label_type',
  'accent_color',
  'name',
]);

/** A calendar's entries the fold would turn into one, by their place in `entities`. */
export interface FoldCandidate {
  /** The calendar. */
  readonly entity: string;
  /** The profile the entries are under. */
  readonly owner: string | undefined;
  /** Every entry of the group, in order. */
  readonly indexes: ReadonlyArray<number>;
  /** The entry the others fold into: the one without an allowlist. */
  readonly base: number;
  /** The entries that become rules, in order. */
  readonly keywords: ReadonlyArray<number>;
}

/**
 * Whether every layout a configuration can show keeps one copy of an event several entries hold,
 * as `filter_duplicates` is view-overridable.
 *
 * @param config - A configuration as written
 * @returns True where every reachable view merges duplicates
 */
function mergesIn(config: Readonly<Record<string, unknown>>): boolean {
  const merged = Config.normalizeNumericOptions({
    ...Config.DEFAULT_CONFIG,
    ...config,
  } as unknown as Types.Config);
  return ViewConfig.reachableViews(merged).every((view) =>
    Boolean(ViewConfig.resolveEffectiveConfig(merged, view).filter_duplicates),
  );
}

/**
 * Whether the card keeps one copy of an event several entries hold in every layout it can show,
 * and so does the card opened full size, whose `overlay:` block can say otherwise.
 *
 * @param config - The editor's configuration
 * @returns True where every reachable view of both merges duplicates
 */
export function duplicatesEverywhere(config: Readonly<Types.Config>): boolean {
  const raw = config as unknown as Readonly<Record<string, unknown>>;
  return mergesIn(raw) && mergesIn(overlayConfig(EditorProfiles.toNested(raw)));
}

/** A string that holds something, as written, or undefined. */
function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/** Whether the card applies a word list: any value it reads as set, a space included. */
const applies = (value: unknown): boolean => Boolean(value);

/** Whether a color is read at render time: a template, or the color Home Assistant holds. */
const dynamic = (value: unknown): boolean =>
  typeof value === 'string' && (value.trim() === 'home-assistant' || /\{[{%]/.test(value));

/**
 * An entry without the keys a keyword entry may change, to compare the rest; the base's
 * blocklist is left out too, since {@link partitions} judges it.
 *
 * @param entry - An entry
 * @returns What else it sets
 */
function rest(entry: Block): Block {
  return Object.fromEntries(
    Object.entries(entry).filter(
      ([key, value]) => !FOLDED_KEYS.has(key) && key !== 'blocklist' && value !== undefined,
    ),
  );
}

/**
 * Whether a keyword entry's look is one a rule draws the same: a label set, or none on either; a
 * `label_type` its label reads as anyway; an accent set, or none on either.
 *
 * @param keyword - The keyword entry
 * @param base - The "everything else" entry
 * @returns True where a rule reproduces it
 */
function lookFolds(keyword: Block, base: Block): boolean {
  const label = keyword.label;
  const hasLabel =
    (typeof label === 'string' && label !== '') || (Array.isArray(label) && label.length > 0);
  if (!hasLabel && base.label !== undefined && base.label !== '') return false;
  if (keyword.label_type !== undefined) {
    if (!isLabelType(keyword.label_type) || typeof label !== 'string') return false;
    if (keyword.label_type !== getLabelType(label)) return false;
  }
  if (textOf(keyword.accent_color) === undefined && textOf(base.accent_color) !== undefined) {
    return false;
  }
  // Without a value, a rule's color falls back to the entry's, where the keyword entry's fell back
  // to the card's: a color read at render time is not folded.
  return !dynamic(keyword.accent_color);
}

/**
 * Whether the "everything else" entry admits nothing a keyword entry admits, so each event lands
 * where it would under rules: either the card keeps the first entry's copy in every layout and the
 * base comes last, blocking keyword words only; or one keyword entry and the base split the
 * calendar as Split By Words does, the base blocking exactly its words.
 *
 * @param keywords - The keyword entries, in order
 * @param base - The "everything else" entry
 * @param baseLast - Whether the base is the group's last entry
 * @param merges - Whether every reachable layout merges duplicates
 * @returns True where the fold draws every event as before
 */
function partitions(
  keywords: ReadonlyArray<Block>,
  base: Block,
  baseLast: boolean,
  merges: boolean,
): boolean {
  const block = applies(base.blocklist) ? base.blocklist : undefined;
  const baseMatch = filterMatchOf(base.filter_match);
  if (merges && baseLast) {
    if (block === undefined) return true;
    if (typeof block !== 'string') return false;
    const blocked = fromPattern(block);
    if (blocked === undefined) return false;
    const words = new Set(
      keywords.flatMap((keyword) => fromPattern(keyword.allowlist as string) ?? []),
    );
    return (
      blocked.every((term) => words.has(term)) &&
      keywords.every((keyword) => filterMatchOf(keyword.filter_match) === baseMatch)
    );
  }
  if (keywords.length !== 1 || typeof block !== 'string') return false;
  const [keyword] = keywords;
  if (filterMatchOf(keyword.filter_match) !== baseMatch) return false;
  if (block === keyword.allowlist) return true;
  const blocked = fromPattern(block);
  const allowed = fromPattern(keyword.allowlist as string);
  if (blocked === undefined || allowed === undefined) return false;
  const left = new Set(blocked);
  const right = new Set(allowed);
  return left.size === right.size && [...left].every((term) => right.has(term));
}

/**
 * The rule a keyword entry becomes.
 *
 * @param keyword - The keyword entry
 * @returns The rule
 */
function asRule(keyword: Block): Block {
  const match = filterMatchOf(keyword.filter_match);
  return {
    words: keyword.allowlist,
    ...(match !== 'anywhere' && { match }),
    ...(keyword.label !== undefined && keyword.label !== '' && { label: keyword.label }),
    ...(textOf(keyword.accent_color) !== undefined && { color: keyword.accent_color }),
  };
}

/**
 * The entries after a fold: the group's entries replaced, at the place of its first, by the base
 * with a rule per keyword entry in order and no blocklist, and the calendar's name the first the
 * group writes.
 *
 * @param entities - Every entry, in the editor's working shape
 * @param candidate - The group
 * @returns Every entry after the fold
 */
export function foldEntries(entities: ReadonlyArray<unknown>, candidate: FoldCandidate): unknown[] {
  const base = entities[candidate.base] as Block;
  const keywords = candidate.keywords.map((index) => entities[index] as Block);
  // As the card reads it: the first name that holds something (`configuredCalendarName`).
  const name = candidate.indexes
    .map((index) => (entities[index] as Block).name)
    .find((each) => textOf(each) !== undefined);
  const kept = Object.fromEntries(Object.entries(base).filter(([key]) => key !== 'blocklist'));
  const folded: Block = {
    ...kept,
    ...(name !== undefined && { name }),
    rules: keywords.map(asRule),
  };
  const first = candidate.indexes[0];
  return entities.flatMap((entry, index) =>
    index === first ? [folded] : candidate.indexes.includes(index) ? [] : [entry],
  );
}

/**
 * Every profile's color, by id, as the card reads it.
 *
 * @param config - The editor's configuration
 * @returns The colors
 */
function profileColors(config: Readonly<Types.Config>): ReadonlyMap<string, string | undefined> {
  const raw = config as unknown as Readonly<Record<string, unknown>>;
  return new Map(
    EditorProfiles.profilesOf(raw).map((profile) => [
      profile.id,
      EditorProfiles.colorOf(raw, profile.id),
    ]),
  );
}

/**
 * The calendars on the card whose entries the editor can fold into rules, drawing every event as
 * before: one profile's entries of one calendar, next to each other, one without an allowlist that
 * takes everything else and every other one with an allowlist of title words and a look a rule can
 * carry, differing from it in nothing else. None is private, none has rules yet and none caps its
 * events, and the fold moves no profile's color. Their partition is one of the two
 * {@link partitions} names.
 *
 * Only these, since folding any other set would change which events show or how: a blocklist with
 * words of its own would hide an event matching a keyword and one of them, and without merged
 * duplicates two overlapping keywords drew an event twice.
 *
 * @param config - The editor's configuration, its entries in the working shape
 * @returns The groups, in the order of their first entries
 */
export function foldCandidates(config: Readonly<Types.Config>): FoldCandidate[] {
  const entities = (config.entities ?? []) as ReadonlyArray<unknown>;
  const merges = duplicatesEverywhere(config);
  const groups = new Map<string, number[]>();
  entities.forEach((entry, index) => {
    if (!isBlock(entry) || typeof entry.entity !== 'string') return;
    const key = `${EditorProfiles.ownerOf(entry) ?? ''}\n${entry.entity}`;
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  const found: FoldCandidate[] = [];
  for (const indexes of groups.values()) {
    if (indexes.length < 2) continue;
    if (indexes.some((index, at) => at > 0 && index !== indexes[at - 1] + 1)) continue;
    const entries = indexes.map((index) => entities[index] as Block);
    const bases = indexes.filter((_index, at) => !applies(entries[at].allowlist));
    if (bases.length !== 1) continue;
    const base = entities[bases[0]] as Block;
    const keywordIndexes = indexes.filter((index) => index !== bases[0]);
    const keywords = keywordIndexes.map((index) => entities[index] as Block);
    if (
      base.private === true ||
      base.rules !== undefined ||
      base.compact_events_to_show !== undefined
    ) {
      continue;
    }
    const field = base.filter_field;
    if (field !== undefined && field !== 'title') continue;
    const fits = keywords.every(
      (keyword) =>
        !applies(keyword.blocklist) &&
        typeof keyword.allowlist === 'string' &&
        compiles(keyword.allowlist, keyword.filter_match) &&
        deepEqual(rest(keyword), rest(base)) &&
        lookFolds(keyword, base),
    );
    if (!fits) continue;
    if (!partitions(keywords, base, bases[0] === indexes[indexes.length - 1], merges)) continue;
    const candidate: FoldCandidate = {
      entity: base.entity as string,
      owner: EditorProfiles.ownerOf(base),
      indexes,
      base: bases[0],
      keywords: keywordIndexes,
    };
    const after = { ...config, entities: foldEntries(entities, candidate) } as Types.Config;
    if (!deepEqual([...profileColors(config)], [...profileColors(after)])) continue;
    found.push(candidate);
  }
  return found.sort((a, b) => a.indexes[0] - b.indexes[0]);
}
