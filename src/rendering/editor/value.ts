/**
 * Converts merged form data back into stored configuration.
 * Defaults are stripped on write so opening the editor does not persist values the user never
 * set, and a value the YAML already holds is kept unless the write changed it.
 */

import { FULL_SIZE_KEY, FULL_SIZE_TOOLBAR_KEYS, fullSizeToolbarConfig } from './full-size';
import { LEGEND_OFF, normalizeRootValue } from './normalize';
import { applySyntheticChange, isSet, isSyntheticKey } from './synthetic';
import { todosApply } from './todos';
import * as Config from '../../config/config';
import * as DayLine from '../../config/day-line';
import { OVERLAY_DEFAULTS, overlaySize, overlayView } from '../../config/overlay';
import * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import { TODO_DEFAULTS, resolveTodos } from '../../todos/config';
import * as Helpers from '../../utils/helpers';

/**
 * Options stored as whole objects rather than option by option.
 *
 * Exported so a reconciliation can name them without re-listing them. A second copy is
 * one more thing to forget, and forgetting is the failure mode these tables have.
 */
export const ATOMIC_KEYS = [
  'tap_action',
  'hold_action',
  'day_tap_action',
  'event_tap_action',
  'event_hold_action',
] as const;

/** The nested groups of a `weather:` block, each defaulted option by option. */
const WEATHER_GROUPS = ['date', 'event'] as const;

/**
 * Structural comparison, enough for the small plain objects a config holds.
 *
 * @param a - One value
 * @param b - The other
 * @returns `true` when the two are structurally identical
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const aKeys = Object.keys(a as object);
  const bKeys = Object.keys(b as object);
  if (aKeys.length !== bKeys.length) return false;

  return aKeys.every(
    (key) =>
      Helpers.hasOwn(b, key) &&
      deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/**
 * Whether two stored configurations are the same configuration.
 *
 * @param a - One configuration
 * @param b - The other
 * @returns `true` when they would produce an identical card
 */
export function equalConfigs(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>,
): boolean {
  return deepEqual(a, b);
}

/**
 * Whether a value is one the stored YAML already holds, unchanged, at this key.
 *
 * 🚨 This is the one exception to minimizing on write, and it is what keeps an explicit
 * `show_month: true` from disappearing when someone edits the title. A default-valued line
 * changes nothing today, but it pins the card against a later change of that default, and
 * the person who wrote it may have meant exactly that. The editor cannot tell, so it leaves
 * the line alone until the person edits that option.
 *
 * The baseline is the YAML as the editor last received or wrote it, never the merged
 * configuration, where every default is present. It moves with each write, so an option
 * edited back to its default is minimized as before: the line was changed, and the change
 * is what decides. An unset value — absent, null or empty — is never kept by this; it was
 * not a setting.
 *
 * @param authored - The stored block or configuration this value belongs to, if any
 * @param key - Key within it
 * @param value - The value about to be written
 * @returns `true` when the YAML holds this exact value at this key
 */
function unchangedFromAuthored(authored: unknown, key: string, value: unknown): boolean {
  return (
    Helpers.isConfigBlock(authored) &&
    Helpers.hasOwn(authored, key) &&
    isSet(value) &&
    deepEqual(authored[key], value)
  );
}

/**
 * Whether a value reads as itself, so that resolving it rejected or repaired nothing.
 *
 * 🚨 Asked before keeping a held line that resolves to its default, because a rejected value
 * resolves there too: `slot_minutes: 45` and `min_day_width: 0` fall back to the default and
 * would otherwise be kept as written, labeled as the layout's own and listed by Customized
 * Only, while the card draws the default. A number or a switch written as text, as YAML and
 * the form hand them over, still reads as itself.
 *
 * @param value - The value as written
 * @param resolved - What the card resolves it to
 * @returns `true` when the card uses the value as written
 */
function readsAsWritten(value: unknown, resolved: unknown): boolean {
  if (deepEqual(value, resolved)) return true;
  if (typeof value !== 'string') return false;
  // A number in any notation the card parses as that number: `140.0`, `0140`, `+140`.
  if (typeof resolved === 'number') return value.trim() !== '' && Number(value) === resolved;
  return typeof resolved === 'boolean' && value.trim() === String(resolved);
}

/**
 * Whether a value is a bare length the card reads in pixels: `14`, or `'14'` as the form hands it
 * over, drawn as `14px`.
 *
 * 🚨 Asked of a held line that resolves to its default, because unlike a rejected value it still
 * says something: `column: { event_font_size: 14 }` is the layout's own 14px, which stays put when
 * the card-wide size moves, as a `14px` line does. Resolving to the default is no reason to drop
 * it, and labeling it as inherited would offer no reset for a line the YAML holds.
 *
 * @param value - The value as written
 * @param resolved - What the card resolves it to
 * @returns `true` when the card draws the value as that many pixels
 */
function readsInPixels(value: unknown, resolved: unknown): boolean {
  const text =
    typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : null;
  return text !== null && text !== '' && resolved === `${text}px`;
}

/**
 * Names the keys that differ between two form-data objects.
 *
 * @param previous - Form data as it was rendered
 * @param next - Form data as returned by the form
 * @returns Keys present in one and not the other, or holding different values
 */
export function changedKeys(
  previous: Readonly<Record<string, unknown>>,
  next: Readonly<Record<string, unknown>>,
): string[] {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);

  return [...keys].filter((key) => !deepEqual(previous[key], next[key]));
}

/**
 * What stripping one layout's own block needs to know about that layout.
 */
interface StrippedBlock {
  /**
   * The layout. Which options its block may override, which of those it gives a default of its
   * own, and what it inherits without a line all come from the view registry, so this cannot
   * disagree with the card (`ViewConfig.inheritedViewValue`).
   */
  readonly view: Types.EffectiveView;
  /** The block's configuration key. */
  readonly blockKey: 'column' | 'time_grid' | 'month';
  /** Options only this layout reads, with their defaults. */
  readonly defaults: Readonly<Record<string, unknown>>;
  /** Resolves one of those options as the card does before using it. */
  normalize(key: string, value: unknown): unknown;
  /**
   * Whether a value set for an option the layout gives a default of its own
   * (`ViewConfig.hasDivergentDefault`) is kept even where it equals what the
   * layout would use without it. Grid's are: the editor once wrote them when switching a card to
   * Grid, so that the layout's own look shows in its own workspace as set there, and the stored
   * blocks that came of it are left alone (see `reconcileTimeGridValues`).
   */
  readonly keepsDivergentOverrides: boolean;
  /**
   * Answers for a key the generic rule cannot, or `undefined` to let it decide.
   *
   * @returns `true` to keep the line, `false` to drop it
   */
  special?(
    config: Readonly<Types.Config>,
    key: string,
    value: unknown,
    held: boolean,
    authored: unknown,
  ): boolean | undefined;
}

/**
 * Strips redundant entries from one layout's own block, `column:`, `time_grid:` or `month:`.
 *
 * One rule for all three. A line the YAML already holds, and the card reads as written, is kept as
 * written, default or not, so a save rewrites only what it changed. A held bare length at its default
 * is kept too, stored the way the block stores any other value of that option. Any other value equal to its
 * default, or to what the layout would inherit, is dropped; a value the card rejects resolves to
 * the default and goes with it. Anything else is stored as the card resolves it, which turns a
 * number typed as text, or a bare length, into what the card declares.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The block as the YAML holds it
 * @param layout - What sets this layout's block apart
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
function stripBlockDefaults(
  config: Readonly<Types.Config>,
  authored: unknown,
  layout: StrippedBlock,
): Record<string, unknown> | undefined {
  const block = config[layout.blockKey];

  if (!Helpers.isConfigBlock(block)) {
    return undefined;
  }

  const overrideKeys = new Set<string>(ViewConfig.viewBlockFor(layout.view)!.overrideKeys);
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (ViewConfig.inheritsInView(key, value)) continue;

    const held = unchangedFromAuthored(authored, key, value);
    // Forms generate synthetic field names; one the YAML itself holds is a misplaced line the
    // user wrote, kept for the misplaced-option notice like any other (backlog item 192). A key
    // the block owns is never one, though it may share a synthetic field's name.
    const owned = key in layout.defaults || overrideKeys.has(key);
    if (isSyntheticKey(key) && !owned && !held) continue;

    if (key === 'weather' && Helpers.isConfigBlock(value)) {
      const kept = stripLayoutWeather(value, authored);
      if (kept !== undefined) result[key] = kept;
      continue;
    }

    const special = layout.special?.(config, key, value, held, authored);
    if (special !== undefined) {
      if (special) result[key] = value;
      continue;
    }

    if (key in layout.defaults) {
      // Compared as the card resolves it, not as typed: the render path coerces before use, so
      // `"140"` and `140` are the same setting and neither is worth storing at the default.
      const resolved = layout.normalize(key, value);
      if (held && readsAsWritten(value, resolved)) result[key] = value;
      else if (held && readsInPixels(value, resolved)) result[key] = resolved;
      else if (!deepEqual(layout.defaults[key], resolved)) result[key] = resolved;
      continue;
    }

    if (overrideKeys.has(key)) {
      if (layout.keepsDivergentOverrides && ViewConfig.hasDivergentDefault(key, layout.view)) {
        result[key] = value;
        continue;
      }
      const inherited = ViewConfig.inheritedViewValue(config, key, layout.view);
      const resolved = normalizeRootValue(key, value);
      const kept = held && (readsAsWritten(value, resolved) || readsInPixels(value, resolved));
      if (!kept && deepEqual(normalizeRootValue(key, inherited), resolved)) continue;
      result[key] = value;
      continue;
    }

    result[key] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

const COLUMN_BLOCK: StrippedBlock = {
  view: 'column',
  blockKey: 'column',
  defaults: ViewConfig.COLUMN_DEFAULTS,
  normalize: (key, value) =>
    ViewConfig.normalizeColumnValue(key as keyof typeof ViewConfig.COLUMN_DEFAULTS, value),
  keepsDivergentOverrides: false,
  // Decided by asking the resolver: the floor's default is dynamic (one, or every day under
  // cramp, never more than `days_to_show`), and it parses, floors and clamps, so a line is
  // redundant only where removing it resolves the same.
  special: (config, key, value, held) => {
    if (key !== 'min_days_to_show') return undefined;
    const kept = held && readsAsWritten(value, ViewConfig.resolveMinDaysToShow(config));
    return kept || !resolvesTheSameWithout(config, key);
  },
};

const TIME_GRID_BLOCK: StrippedBlock = {
  view: 'grid',
  blockKey: 'time_grid',
  defaults: ViewConfig.TIME_GRID_DEFAULTS,
  normalize: (key, value) =>
    ViewConfig.normalizeTimeGridValue(key as keyof typeof ViewConfig.TIME_GRID_DEFAULTS, value),
  keepsDivergentOverrides: true,
  // The card validates the bounds as a pair. Keep a rejected authored value exactly as written
  // until its own field is edited, so the raw editor can show what made both bounds fall back.
  special: (_config, key, value, _held, authored) =>
    (key === 'start_time' || key === 'end_time') &&
    Helpers.isConfigBlock(authored) &&
    Helpers.hasOwn(authored, key) &&
    deepEqual(value, authored[key])
      ? true
      : undefined,
};

const MONTH_BLOCK: StrippedBlock = {
  view: 'month',
  blockKey: 'month',
  defaults: ViewConfig.MONTH_DEFAULTS,
  normalize: (key, value) =>
    ViewConfig.normalizeMonthValue(key as keyof typeof ViewConfig.MONTH_DEFAULTS, value),
  keepsDivergentOverrides: false,
};

/**
 * Strips redundant entries from a `column:` block.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `column:` block as the YAML holds it; an entry it holds unchanged is
 *   kept, as written, where the card reads it as written
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripColumnDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  return stripBlockDefaults(config, authored, COLUMN_BLOCK);
}

/**
 * Whether removing an override leaves the resolved column floor unchanged.
 *
 * @param config - Merged configuration, defaults already applied
 * @param key - Override key to test
 * @returns `true` when the line is doing nothing
 */
function resolvesTheSameWithout(config: Readonly<Types.Config>, key: string): boolean {
  const without = { ...(config.column as Record<string, unknown>) };
  delete without[key];

  return (
    ViewConfig.resolveMinDaysToShow(config) ===
    ViewConfig.resolveMinDaysToShow({
      ...config,
      column: without as Types.ColumnOverrides,
    })
  );
}

/**
 * Strips redundant entries from a `time_grid:` block.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `time_grid:` block as the YAML holds it; an entry it holds unchanged
 *   is kept, as written, where the card reads it as written
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripTimeGridDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  return stripBlockDefaults(config, authored, TIME_GRID_BLOCK);
}

/**
 * Strips redundant entries from a `month:` block.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `month:` block as the YAML holds it; an entry it holds unchanged is
 *   kept, as written, where the card reads it as written
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripMonthDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  return stripBlockDefaults(config, authored, MONTH_BLOCK);
}

/**
 * Strips a `list:` block to what the user actually authored.
 *
 * 🚨 Presence *is* authorship here, so unlike `stripColumnDefaults` this keeps a value
 * that equals what the key would inherit. That is deliberate and it is the one line that
 * makes `list:` worth having beyond symmetry.
 *
 * A block entry records authorship without needing a separate set of root keys.
 * `retainAuthoredSharedValues` preserves divergent shared choices through save/reopen;
 * List keeps explicit values for every supported override, not just the divergent keys.
 *
 * The cost is that a `list:` block can hold a line that changes nothing today. That is the
 * point — it changes something the moment the shared root value beside it moves.
 *
 * A key the block may not carry is kept too, exactly as `column:` and `time_grid:` keep theirs:
 * the card ignores it, and the editor's misplaced-option notice reports it and offers to move
 * it. Dropping it here instead deleted a line the user wrote on their next unrelated edit, so
 * the notice vanished for List alone (backlog item 192). A synthetic field name is dropped as
 * before, since forms generate those, unless the YAML holds it with this exact value.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `list:` block as the YAML holds it
 * @returns The authored block, or `undefined` when it holds nothing
 */
export function stripListDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  const block = config.list;

  if (!Helpers.isConfigBlock(block)) {
    return undefined;
  }

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (ViewConfig.inheritsInView(key, value)) continue;
    if (isSyntheticKey(key) && !unchangedFromAuthored(authored, key, value)) continue;
    if (key === 'weather' && Helpers.isConfigBlock(value)) {
      const kept = stripLayoutWeather(value, authored);
      if (kept !== undefined) result[key] = kept;
      continue;
    }

    result[key] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * A layout's own `weather:`, minimized against what a layout's weather starts from: every part's
 * shipped details, and the position `none`. A line the YAML holds unchanged is kept.
 *
 * @param weather - The block's `weather:`
 * @param authored - The block as the YAML holds it
 * @returns What to store, or `undefined` for nothing
 */
function stripLayoutWeather(
  weather: Readonly<Record<string, unknown>>,
  authored: unknown,
): Record<string, unknown> | undefined {
  return stripPresentationDefaults(
    weather,
    ViewConfig.LAYOUT_WEATHER_BASE as Record<string, unknown>,
    Helpers.isConfigBlock(authored) ? authored.weather : undefined,
  );
}

/**
 * How each layout's own block is minimized on write, by layout.
 *
 * A whole record rather than a partial one, so a layout registered without an entry fails to
 * compile rather than leaving its block unminimized: `toStoredConfig` walks `VIEWS` through it.
 */
const BLOCK_STRIPPERS: Readonly<
  Record<
    Types.EffectiveView,
    (config: Readonly<Types.Config>, authored?: unknown) => Record<string, unknown> | undefined
  >
> = {
  list: stripListDefaults,
  column: stripColumnDefaults,
  grid: stripTimeGridDefaults,
  month: stripMonthDefaults,
};

/**
 * Removes the config keys that v3.0.0 deleted from the runtime.
 *
 * @param draft - Config being prepared for writing, mutated in place
 */
function pruneDeprecatedKeys(draft: Record<string, unknown>): void {
  for (const key of Object.keys(Config.DEPRECATED_CONFIG_MAP)) {
    delete draft[key];
  }

  if (!Array.isArray(draft.entities)) return;

  draft.entities = draft.entities.map((entity) => {
    if (typeof entity !== 'object' || entity === null) return entity;

    const entry = { ...(entity as Record<string, unknown>) };
    for (const key of Object.keys(Config.DEPRECATED_ENTITY_CONFIG_MAP)) {
      delete entry[key];
    }
    return entry;
  });
}

const TARGET_BLOCK = ViewConfig.VIEW_BLOCKS.list;

/**
 * Layouts added after the v5 format. A configuration without `config_version` was written before
 * they existed, so a default of theirs says nothing about what its root values were meant for, and
 * counting it would move a root value that a layout of that time still reads out of its reach.
 */
const LATER_BLOCKS: ReadonlySet<unknown> = new Set([ViewConfig.VIEW_BLOCKS.month]);

/**
 * Keys a v5 save moves out of the top level and into `list:`.
 *
 * Derived, never written out. Two groups, for two different reasons:
 *
 * 1. **List-only keys.** `VIEW_SCOPE` says no other view reads them, so the top level is
 *    making a claim ("this is shared") that the card itself contradicts. Relocating them
 *    corrects a factual error in the format and cannot change any view's rendering.
 * 2. **Divergent-default keys.** Every view that disagrees with the shipped card-level
 *    value does so because that value was written for list, back when list was the only
 *    view. Recording them as list's is what lets a later change treat a *root* value as
 *    genuinely shared instead of guessing whether it was meant for list.
 *
 * Group 2 narrows a key's scope, so it moves only after the user explicitly chooses
 * {@link ListMigrationMode} `keep-list`.
 *
 * @returns The two relocation groups
 */
export function listRelocationKeys(): {
  readonly listOnly: string[];
  readonly divergent: string[];
} {
  const listOnly: string[] = [];
  const divergent = new Set<string>();

  for (const key of ViewConfig.LIST_OVERRIDE_KEYS) {
    const scope = ViewConfig.VIEW_SCOPE[key];
    if (scope && scope.size === 1 && scope.has('list')) listOnly.push(key);
  }

  for (const view of ViewConfig.VIEWS) {
    const block = ViewConfig.viewBlockFor(view);
    // Identity against the registry entry, never a comparison on the view's name. The
    // target is *the block the migration writes into*, so a fourth view needs no edit
    // here — and `tests/editor-schema.test.ts` forbids naming a view in this directory.
    if (!block || block === TARGET_BLOCK || LATER_BLOCKS.has(block)) continue;
    for (const key of Object.keys(block.defaultOverrides)) divergent.add(key);
  }

  return { listOnly, divergent: [...divergent].sort() };
}

/**
 * Authored divergent root keys whose pre-v5 meaning is ambiguous.
 *
 * @param authored - Raw configuration before defaults are merged
 * @returns Present root keys that another view gives a divergent default
 */
export function ambiguousRootKeys(authored: Readonly<Record<string, unknown>>): string[] {
  const { divergent } = listRelocationKeys();
  return divergent.filter((key) => Helpers.hasOwn(authored, key));
}

export type ListMigrationMode = 'keep-list' | 'shared-root';

export interface ListMigrationResult {
  readonly config: Record<string, unknown>;
  readonly movedRootKeys: ReadonlyArray<string>;
}

function retainAuthoredSharedValues(
  stored: Record<string, unknown>,
  authored: Readonly<Record<string, unknown>>,
  authoredRootKeys: ReadonlySet<string>,
): void {
  // These roots can differ from a view's defaults. Their presence preserves the user's
  // choice on a later editor view switch, even when the value equals DEFAULT_CONFIG.
  for (const key of listRelocationKeys().divergent) {
    const value = authored[key];
    if (authoredRootKeys.has(key) && value !== undefined && value !== null) stored[key] = value;
  }
}

/**
 * On a card with lists, the options the day line brings a value for where unwritten
 * (`DayLine.LINE_DEFAULT_KEYS`): a written one is kept even at the shipped default, which then
 * says something, and the value the line brings is left unwritten, as the editor shows it
 * (`DayLine.rootDefaults`).
 *
 * @param stored - Minimized configuration prepared for writing
 * @param draft - The configuration being written
 * @param authoredRootKeys - Root keys the YAML holds or an edit wrote
 * @param authored - Raw configuration whose root presence records authorship
 */
function retainDayLineValues(
  stored: Record<string, unknown>,
  draft: Readonly<Record<string, unknown>>,
  authoredRootKeys: ReadonlySet<string>,
  authored?: Readonly<Record<string, unknown>>,
): void {
  // What the line brought before this edit, which the editor showed: judged from the edit's own
  // values, a tint turned off would leave the gap it brought written.
  const before = authored ?? {};
  const brought: Readonly<Record<string, unknown>> = DayLine.rootDefaults(before, {
    ...Config.DEFAULT_CONFIG,
    ...before,
  } as Types.Config);
  for (const key of DayLine.LINE_DEFAULT_KEYS) {
    const value = draft[key];
    const own =
      authoredRootKeys.has(key) || (authored !== undefined && Helpers.hasOwn(authored, key));
    if (own && value !== undefined && value !== null) stored[key] = value;
    else if (Helpers.hasOwn(brought, key) && deepEqual(value, brought[key])) delete stored[key];
  }
}

/**
 * Moves authored legacy root values into the `list:` block and stamps the v5 format.
 *
 * The authored shape is separate from the minimized stored shape so a root value equal to
 * `DEFAULT_CONFIG` remains visible to migration after normal serialization strips it.
 *
 * @param stored - Minimized configuration prepared for writing
 * @param authored - Raw configuration whose root presence records authorship
 * @param mode - Whether ambiguous divergent roots belong to List or remain shared
 * @returns A new stamped configuration and the root keys removed from it
 */
export function migrateListConfig(
  stored: Readonly<Record<string, unknown>>,
  authored: Readonly<Record<string, unknown>>,
  mode: ListMigrationMode,
): ListMigrationResult {
  const { listOnly, divergent } = listRelocationKeys();
  const moving = mode === 'keep-list' ? [...listOnly, ...divergent] : listOnly;
  const migrated = { ...stored };
  retainAuthoredSharedValues(migrated, authored, new Set(Object.keys(authored)));

  const block: Record<string, unknown> = Helpers.isConfigBlock(migrated.list)
    ? { ...(migrated.list as Record<string, unknown>) }
    : {};

  const movedRootKeys: string[] = [];
  for (const key of moving) {
    if (!Helpers.hasOwn(authored, key)) continue;
    // An existing block entry is the user's newer answer; the root value is the older one.
    if (!Helpers.hasOwn(block, key)) block[key] = authored[key];
    delete migrated[key];
    movedRootKeys.push(key);
  }

  if (Object.keys(block).length > 0) migrated.list = block;
  else delete migrated.list;
  migrated.config_version = Config.CURRENT_CONFIG_VERSION;

  return { config: migrated, movedRootKeys };
}

/**
 * The meaning the upgrade on opening gives a card's authored divergent roots: List's, as v5 wrote
 * them, where every layout the card can show (`reachableViews`) draws each of them the same either
 * way; otherwise shared with every layout. Shared keeps the roots where they are, so it never
 * changes a layout; List's takes a root away from a layout without a default of its own for it,
 * which Columns is for most of them.
 *
 * @param stored - Minimized configuration prepared for writing
 * @param authored - Raw configuration whose root presence records authorship
 * @returns The mode whose result looks the same in every layout the card can show
 */
export function upgradeMode(
  stored: Readonly<Record<string, unknown>>,
  authored: Readonly<Record<string, unknown>>,
): ListMigrationMode {
  const merge = (config: Record<string, unknown>): Types.Config =>
    ({ ...Config.DEFAULT_CONFIG, ...config }) as Types.Config;
  const kept = migrateListConfig(stored, authored, 'keep-list');
  const shared = merge(migrateListConfig(stored, authored, 'shared-root').config);
  const listed = merge(kept.config);
  const same = ViewConfig.reachableViews(shared).every((view) => {
    const before = ViewConfig.resolveEffectiveConfig(shared, view) as unknown as Record<
      string,
      unknown
    >;
    const after = ViewConfig.resolveEffectiveConfig(listed, view) as unknown as Record<
      string,
      unknown
    >;
    return kept.movedRootKeys.every((key) => deepEqual(before[key], after[key]));
  });
  return same ? 'keep-list' : 'shared-root';
}

/**
 * Removes unused defaults while preserving explicitly authored shared view choices.
 *
 * Two things survive minimizing. An authored divergent root is kept whatever its value,
 * because a view with a different default would otherwise stop following it
 * ({@link retainAuthoredSharedValues}). And any value the stored YAML already holds,
 * unchanged, is kept where it equals a default, so an edit rewrites only what it changed
 * ({@link unchangedFromAuthored}).
 *
 * @param config - Merged configuration as the form sees it
 * @param authoredRootKeys - Raw root presence plus later root edits; never merged defaults
 * @param authored - The configuration as the YAML holds it, before defaults are merged;
 *   omitted, every default-valued line is minimized
 * @returns The configuration to store
 */
export function toStoredConfig(
  config: Readonly<Types.Config>,
  authoredRootKeys: ReadonlySet<string> = new Set(),
  authored?: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const draft = { ...(config as unknown as Record<string, unknown>) };
  delete draft[Config.PICKER_CALENDAR_KEY];
  if (Config.toValidPercentage(draft.past_event_opacity) === undefined) {
    delete draft.past_event_opacity;
  }

  for (const key of Object.keys(draft)) {
    if (isSyntheticKey(key)) delete draft[key];
  }

  pruneDeprecatedKeys(draft);

  const atomic = ATOMIC_KEYS.map((key) => [key, draft[key]] as const);
  for (const [key] of atomic) delete draft[key];

  const blocks = ViewConfig.VIEWS.flatMap((view) => {
    const blockKey = ViewConfig.viewBlockFor(view)?.blockKey;
    if (blockKey === undefined) return [];
    const block = BLOCK_STRIPPERS[view](config, authored?.[blockKey]);
    delete draft[blockKey];
    return [[blockKey, block] as const];
  });

  const weather = stripWeatherDefaults(config, authored?.weather);
  delete draft.weather;

  const toolbar = stripToolbarDefaults(config, authored?.toolbar);
  delete draft.toolbar;

  const overlay = stripOverlayDefaults(config, authored?.overlay);
  delete draft.overlay;

  // A card with lists minimizes its `todos:` against the to-do defaults, which live outside
  // `DEFAULT_CONFIG`; on any other card the block stays as written (spec §18.5, §21).
  const lists = todosApply(config);
  const todos = lists ? stripTodosDefaults(draft.todos, authored?.todos) : undefined;

  const minimized = Helpers.filterDefaultValues(
    draft,
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
  );
  // Rebuilt in the draft's order, so a kept line lands where it always would have.
  const stored: Record<string, unknown> = {};
  for (const key of Object.keys(draft)) {
    if (lists && key === 'todos') {
      if (todos !== undefined) stored.todos = todos;
    } else if (Helpers.hasOwn(minimized, key)) stored[key] = minimized[key];
    else if (unchangedFromAuthored(authored, key, draft[key])) stored[key] = draft[key];
  }
  retainAuthoredSharedValues(stored, draft, authoredRootKeys);
  if (lists) retainDayLineValues(stored, draft, authoredRootKeys, authored);

  for (const [key, value] of atomic) {
    if (
      value !== undefined &&
      (!deepEqual(value, Config.DEFAULT_CONFIG[key]) || unchangedFromAuthored(authored, key, value))
    ) {
      stored[key] = value;
    }
  }

  for (const [blockKey, block] of blocks) {
    if (block !== undefined) stored[blockKey] = block;
  }

  if (weather !== undefined) {
    stored.weather = weather;
  }

  if (toolbar !== undefined) {
    stored.toolbar = toolbar;
  }

  if (overlay !== undefined) {
    stored.overlay = overlay;
  }

  return stored;
}

/** The storage key of every view block, from the registry rather than named here. */
export const VIEW_BLOCK_KEYS: ReadonlyArray<string> = Object.values(ViewConfig.VIEW_BLOCKS).map(
  (block) => block.blockKey as string,
);

/**
 * The view blocks as the editor stores them, for labeling a view's controls and offering
 * their resets.
 *
 * 🚨 Read through the same rule a write applies, or a kept line is mislabeled. A write keeps
 * an override equal to what it would inherit when the YAML already holds it. Asked of the
 * minimizing serializer instead, that line would read as inherited and offer no reset, while
 * it would stop following the shared value the moment that value moved.
 *
 * Between edits the merged configuration's view blocks are the stored ones: `DEFAULT_CONFIG`
 * holds none, and the editor rebuilds its configuration from what it stored after every
 * write. So each block is its own authored baseline here. Only the blocks are returned,
 * because only they can be: the merged root holds every default, so it says nothing about
 * which root lines the YAML holds.
 *
 * @param config - Merged configuration, between edits
 * @returns Each view block that stores anything, by its key
 */
export function storedViewBlocks(
  config: Readonly<Types.Config>,
): Readonly<Record<string, Record<string, unknown>>> {
  const record = config as unknown as Record<string, unknown>;
  const authored = Object.fromEntries(VIEW_BLOCK_KEYS.map((key) => [key, record[key]]));
  const stored = toStoredConfig(config, new Set(), authored);

  return Object.fromEntries(
    VIEW_BLOCK_KEYS.flatMap((key) =>
      Helpers.isConfigBlock(stored[key]) ? [[key, stored[key] as Record<string, unknown>]] : [],
    ),
  );
}

function gridReconciliations(
  config: Readonly<Types.Config>,
  authoredRootKeys: ReadonlySet<string>,
  resetKeys: ReadonlySet<string>,
): Array<{ key: string; value: unknown; reconciled: boolean }> {
  const block = Helpers.isConfigBlock(config.time_grid) ? config.time_grid : {};
  return Object.entries(ViewConfig.TIME_GRID_DEFAULT_OVERRIDES).flatMap(([key, gridDefault]) => {
    if (resetKeys.has(key) || Helpers.hasOwn(block, key)) return [];
    const root = config[key as keyof Types.Config];
    if (!authoredRootKeys.has(key) || root === undefined || root === null) return [];
    const value = normalizeRootValue(key, root);
    return [
      {
        key,
        value,
        reconciled: !deepEqual(value, normalizeRootValue(key, gridDefault)),
      },
    ];
  });
}

/**
 * Names authored root values the editor will preserve instead of substituting Grid defaults.
 *
 * An existing Grid value wins without reconciliation. Missing and null root values
 * are unset; false and zero are authored values. Both comparison sides use the same coercion.
 *
 * @param config - Configuration before the editor switches the displayed view
 * @param authoredRootKeys - Root keys captured before defaults were merged, plus later root edits
 * @param resetKeys - Grid options reset in this editor session, unless reauthored in Shared
 * @returns The conflicting options to name in one editor notice
 */
export function gridReconciliationKeys(
  config: Readonly<Types.Config>,
  authoredRootKeys: ReadonlySet<string>,
  resetKeys: ReadonlySet<string> = new Set(),
): ReadonlyArray<string> {
  return gridReconciliations(config, authoredRootKeys, resetKeys)
    .filter(({ reconciled }) => reconciled)
    .map(({ key }) => key);
}

/**
 * Copies authored root choices on a Grid transition, without materializing view defaults.
 *
 * This is continuity across an explicit view change, not a renderer precedence rule.
 * Loading an already-Grid YAML card does not call it. The authored key set is editor-only:
 * merging DEFAULT_CONFIG first would make every default look like a user choice.
 * Existing block values are never pruned, even when they equal a Grid default.
 *
 * @param config - Configuration after the view changed
 * @param resetKeys - Grid options reset in this editor session, unless reauthored in Shared
 * @param authoredRootKeys - Authored root keys, never inferred from the merged configuration
 * @returns The reconciled configuration, or the original when no authored value needs copying
 */
export function reconcileTimeGridValues(
  config: Readonly<Types.Config>,
  resetKeys: ReadonlySet<string> = new Set(),
  authoredRootKeys: ReadonlySet<string> = new Set(),
): Types.Config {
  const changes = gridReconciliations(config, authoredRootKeys, resetKeys);
  if (changes.length === 0) return config as Types.Config;
  const block = Helpers.isConfigBlock(config.time_grid) ? config.time_grid : {};

  return {
    ...config,
    time_grid: {
      ...block,
      ...Object.fromEntries(changes.map(({ key, value }) => [key, value])),
    },
  };
}

interface FormApplication {
  config: Types.Config;
  pending: Record<string, string>;
}

/**
 * Folds one `value-changed` from the form into the configuration.
 *
 * @param config - Merged configuration before the edit
 * @param previousData - Form data as it was rendered
 * @param nextData - Form data as returned by the form
 * @param pending - Uncommitted text held for synthetic fields
 * @returns The configuration and pending text after the edit
 */
export function applyFormChange(
  config: Readonly<Types.Config>,
  previousData: Readonly<Record<string, unknown>>,
  nextData: Readonly<Record<string, unknown>>,
  pending: Readonly<Record<string, string>>,
): FormApplication {
  const next = { ...(config as unknown as Record<string, unknown>) };
  const nextPending: Record<string, string> = { ...pending };

  const write = (key: string, value: unknown): void => {
    if (value === undefined) {
      delete next[key];
      return;
    }
    next[key] = value;
  };

  for (const key of changedKeys(previousData, nextData)) {
    if (!isSyntheticKey(key)) {
      if (key === 'past_event_opacity') {
        Config.validatePastEventOpacity(nextData[key]);
        write(key, normalizeRootValue(key, nextData[key]));
      } else {
        write(key, nextData[key]);
      }
      continue;
    }

    const result = applySyntheticChange(key, nextData[key], next as unknown as Types.Config);

    for (const [changedKey, value] of Object.entries(result.changes)) {
      write(changedKey, value);
    }

    for (const [pendingKey, text] of Object.entries(result.pending ?? {})) {
      if (text === null) {
        delete nextPending[pendingKey];
      } else {
        nextPending[pendingKey] = text;
      }
    }
  }

  return { config: next as unknown as Types.Config, pending: nextPending };
}

/**
 * Builds the `column:` block as the form should show it.
 *
 * Two layers, and the order matters. The projection resolves every column-only key to
 * what the card would actually use, so an option the user never set shows its effective
 * value rather than blank. The stored block then goes back on top.
 *
 * 🚨 That second spread is load-bearing and was missing for a while. `COLUMN_DEFAULTS`
 * holds only the column-*only* keys; the sixty-odd members of `COLUMN_OVERRIDE_KEYS` are
 * a disjoint set, so a projection over `COLUMN_DEFAULTS` alone cannot see an override the
 * user stored. The panel binds this whole object as one expandable `ha-form` field and
 * writes it back wholesale on any change, so a key absent here is a key deleted from
 * their YAML the moment they touch an unrelated slider. It is silent, it hits column as
 * well as grid, and no test caught it because every fixture stored a `COLUMN_DEFAULTS`
 * key, which the projection reproduces by accident.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The block, with every unset option at its effective value
 */
export function columnFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  return {
    ...Object.fromEntries(
      Object.keys(ViewConfig.COLUMN_DEFAULTS).map((key) => [
        key,
        ViewConfig.resolveColumnOption(
          config as Types.Config,
          key as keyof typeof ViewConfig.COLUMN_DEFAULTS,
        ),
      ]),
    ),
    min_days_to_show: ViewConfig.resolveMinDaysToShow(config),
    ...(config.column ?? {}),
    ...shownFloor(config, config.column, 'column'),
  };
}

/**
 * Down To as the card reads it, where the stored floor is a number the card clamps, quoted or
 * not: above the day count, below one or fractional. Down To's selector stops at the day count, so a stored
 * `5` on three days would show past its own end, where the card holds three. Only what the form
 * shows: the YAML keeps the line until the field is edited (backlog item 663).
 *
 * @param config - Merged configuration, defaults already applied
 * @param block - The layout's block as stored
 * @param view - Columns or Grid
 * @returns The floor to show over the stored one, or nothing to change
 */
function shownFloor(
  config: Readonly<Types.Config>,
  block: unknown,
  view: 'column' | 'grid',
): { min_days_to_show?: number } {
  if (!Helpers.isConfigBlock(block)) return {};
  const stored = (block as Record<string, unknown>).min_days_to_show;
  // A quoted number is read as the card reads it; any other text is left as written.
  const parsed =
    typeof stored === 'number'
      ? stored
      : typeof stored === 'string' && stored.trim() !== ''
        ? Number(stored)
        : NaN;
  if (!Number.isFinite(parsed)) return {};
  const resolved = ViewConfig.resolveMinDaysToShow(config as Types.Config, view);
  return parsed === resolved ? {} : { min_days_to_show: resolved };
}

/**
 * Builds the `time_grid:` block as the form should show it.
 *
 * Same two layers as {@link columnFormBlock}, and the same reason the stored spread has
 * to come last.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The block, with every unset option at its effective value
 */
export function timeGridFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  return {
    ...Object.fromEntries(
      Object.keys(ViewConfig.TIME_GRID_DEFAULTS).map((key) => [
        key,
        ViewConfig.resolveTimeGridOption(
          config as Types.Config,
          key as keyof typeof ViewConfig.TIME_GRID_DEFAULTS,
        ),
      ]),
    ),
    min_days_to_show: ViewConfig.resolveMinDaysToShow(config, 'grid'),
    ...(config.time_grid ?? {}),
    ...shownFloor(config, config.time_grid, 'grid'),
  };
}

/**
 * Builds the `month:` block as the form should show it.
 *
 * Same two layers as {@link columnFormBlock}, and the same reason the stored spread has to
 * come last.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The block, with every unset option at its effective value
 */
export function monthFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  return {
    ...Object.fromEntries(
      Object.keys(ViewConfig.MONTH_DEFAULTS).map((key) => [
        key,
        ViewConfig.resolveMonthOption(
          config as Types.Config,
          key as keyof typeof ViewConfig.MONTH_DEFAULTS,
        ),
      ]),
    ),
    ...(config.month ?? {}),
  };
}

/**
 * Builds the `list:` block as the form should show it.
 *
 * List has no block-only keys or divergent defaults to fill in. The workspace projection
 * resolves inherited field values separately; this block contains only stored overrides.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The stored block, unprojected
 */
export function listFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  return { ...((config.list ?? {}) as Record<string, unknown>) };
}

/**
 * The form block builder for each view that owns one.
 *
 * A record rather than a conditional, because the conditional it replaces read
 * `view === 'grid' ? grid : column` — correct while two views were registered and silently
 * wrong the moment a third arrived, handing list the column projection and with it every
 * `COLUMN_DEFAULTS` value. `tests/editor-value-round-trip.test.ts` reconciles this against
 * `VIEW_BLOCKS`, so a view registered without a builder fails rather than inheriting one.
 */
export const VIEW_FORM_BLOCKS: Readonly<
  Partial<Record<Types.EffectiveView, (config: Readonly<Types.Config>) => Record<string, unknown>>>
> = {
  list: listFormBlock,
  column: columnFormBlock,
  grid: timeGridFormBlock,
  month: monthFormBlock,
};

/**
 * Builds the `toolbar:` block as the form should show it.
 *
 * Most controls default on inside a shown toolbar, so binding the block raw would show them
 * unticked under a freshly switched-on toolbar while the card draws them. Read through
 * `resolveToolbar`, so a malformed value shows as the default the card reads it as.
 * `view_switcher_layouts` shows the layouts the switcher offers, the starting one among them.
 * {@link stripToolbarDefaults} takes the defaults back out on write. The legend's `false` shows
 * as `off`, since a dropdown's values are strings (`LEGEND_OFF`).
 *
 * Every key of the shipped block, walked rather than listed: a key missing here reaches the
 * form as `undefined`, which a switch draws as off whatever the configuration says, so a
 * list kept by hand drew `refresh` and `legend` off until one was added to it.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The block, with every option at its effective value
 */
export function toolbarFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const toolbar = Config.resolveToolbar(config) as unknown as Record<string, unknown>;
  const resolvedName = (key: string): string =>
    key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());

  return Object.fromEntries([
    ...Object.keys(Config.DEFAULT_CONFIG.toolbar ?? {}).map((key) => {
      // The list as written, not as resolved: an entry the card cannot draw yet, such as one
      // with no icon, must survive the next edit rather than vanish from the form.
      if (key === 'buttons') {
        const written = Helpers.isConfigBlock(config.toolbar) ? config.toolbar.buttons : undefined;
        return [key, Array.isArray(written) ? written : []];
      }
      // The layouts the switcher offers, the starting one always among them, as its chips show.
      if (key === 'view_switcher_layouts') {
        const named = toolbar.switcherViews as ReadonlyArray<Types.EffectiveView>;
        return [
          key,
          ViewConfig.VIEWS.filter((view) => view === config.view || named.includes(view)),
        ];
      }
      const value = toolbar[resolvedName(key)];
      return [key, key === 'legend' && value === false ? LEGEND_OFF : value];
    }),
    // The sidebar button, on a card with lists alone: its default lives outside
    // `DEFAULT_CONFIG` (`todos/config.ts` › `TODO_DEFAULTS`), so the walk above never meets it.
    ...(todosApply(config) ? [['todos', toolbar.todos] as const] : []),
  ]);
}

/**
 * Strips redundant entries from a `toolbar:` block.
 *
 * The counterpart to {@link toolbarFormBlock}. A control switched off is kept while the
 * toolbar itself is off: `show: false` hides the bar and keeps the choices made for it.
 *
 * On a card with lists the sidebar button's `todos` is minimized against its default in
 * `TODO_DEFAULTS`, and a written `view_switcher_layouts` without `todos` is never minimized away,
 * even where it equals the four layouts or is empty: there it says the switcher offers no To-dos,
 * where leaving it out would offer it (spec §8.1, §18.5).
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `toolbar:` block as the YAML holds it; an entry it holds unchanged
 *   is kept even where it equals the default
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripToolbarDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  const block = config.toolbar;

  if (!Helpers.isConfigBlock(block)) {
    return undefined;
  }

  const lists = todosApply(config);
  const defaults: Record<string, unknown> = {
    ...(Config.DEFAULT_CONFIG.toolbar as Record<string, unknown>),
    ...(lists ? TODO_DEFAULTS.toolbar : {}),
  };
  const written =
    lists && Helpers.isConfigBlock(authored) && Array.isArray(authored.view_switcher_layouts);
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (value === undefined) continue;
    const saysNoTodos =
      written &&
      key === 'view_switcher_layouts' &&
      Array.isArray(value) &&
      !value.includes('todos');
    if (
      !saysNoTodos &&
      deepEqual(defaults[key], value) &&
      !unchangedFromAuthored(authored, key, value)
    ) {
      continue;
    }
    result[key] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * The `todos:` block as the To-dos page's form shows it, on a card with lists: every member at the
 * value the card reads (`todos/config.ts` › `resolveTodos`), so a member the YAML leaves out shows
 * its default, and one of the wrong kind the default the card reads it as.
 *
 * @param config - Merged configuration
 * @returns The block, every member filled in
 */
export function todosFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  return { ...resolveTodos(config.todos) };
}

/**
 * Strips the `todos:` block of a card with lists member by member, against `TODO_DEFAULTS.todos`
 * and the block as the YAML holds it, as {@link stripToolbarDefaults} strips `toolbar:`: a member
 * the YAML holds unchanged is kept even where it equals its default, so `todos: { allow_edit:
 * true }` survives a change of the sidebar. A member the card does not know, and a value that is
 * no block, stay as written.
 *
 * @param block - `todos` as it is about to be stored
 * @param authored - `todos` as the YAML holds it
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripTodosDefaults(block: unknown, authored?: unknown): unknown {
  if (!Helpers.isConfigBlock(block)) return block;
  const defaults: Readonly<Record<string, unknown>> = TODO_DEFAULTS.todos;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(block)) {
    if (value === undefined) continue;
    if (
      Helpers.hasOwn(defaults, key) &&
      deepEqual(defaults[key], value) &&
      !unchangedFromAuthored(authored, key, value)
    ) {
      continue;
    }
    result[key] = value;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * The full-size card's own value for a path inside `overlay:` that the Full Size page edits:
 * `OVERLAY_DEFAULTS`' Grid, seven days, its toolbar.
 *
 * @param path - Keys inside the block, outermost first
 * @returns The default, or `undefined` for a path it does not hold
 */
function overlayDefault(path: ReadonlyArray<string>): unknown {
  let at: unknown = OVERLAY_DEFAULTS;
  for (const key of path) at = Helpers.isConfigBlock(at) ? at[key] : undefined;
  return at;
}

/** The Full Size page's settings inside `overlay:` that have a default of their own. */
const OVERLAY_DEFAULTED: ReadonlyArray<readonly [string, ...string[]]> = [['days_to_show']];

/**
 * The full-size card's toolbar as its form shows it: each setting the Full Size page edits
 * (`FULL_SIZE_TOOLBAR_KEYS`) at the value the full-size card uses, whether `overlay:` sets it,
 * the full-size card's own defaults do (`OVERLAY_DEFAULTS`), or the card's toolbar does; the
 * switcher's layouts with the layout the full-size card opens in among them, and Calendar
 * Filter's `false` as `off`, as the card's own toolbar form shows them (`toolbarFormBlock`).
 *
 * @param config - Merged configuration
 * @returns The settings, by key
 */
function fullSizeToolbarForm(config: Readonly<Types.Config>): Record<string, unknown> {
  const target = fullSizeToolbarConfig(config.toolbar, config.overlay);
  const form = toolbarFormBlock(target);
  // The Sidebar Button, on a card with lists: the target holds no lists, so its form has none.
  const lists = todosApply(config);
  return Object.fromEntries(
    FULL_SIZE_TOOLBAR_KEYS.filter((key) => key !== 'todos' || lists).map((key) => [
      key,
      key === 'todos' ? Config.resolveToolbar(target).todos : form[key],
    ]),
  );
}

/**
 * Builds the `overlay:` block as the form should show it: the block as written, with what the
 * full-size card opens with where it says nothing (`OVERLAY_DEFAULTS`): the layout, Grid where it
 * names none or one the card does not offer (`overlayView`), seven days, its size, the panel where
 * it names no other (`overlaySize`), and its toolbar, each
 * control as the full-size card draws it, the card's own where neither says otherwise.
 *
 * @param config - Merged configuration
 * @returns The block, the Full Size page's settings filled in
 */
export function overlayFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const block = Helpers.isConfigBlock(config.overlay) ? config.overlay : {};
  const toolbar = Helpers.isConfigBlock(block.toolbar) ? block.toolbar : {};
  return {
    ...block,
    view: overlayView(config),
    days_to_show: block.days_to_show ?? overlayDefault(['days_to_show']),
    size: overlaySize(config),
    toolbar: { ...toolbar, ...fullSizeToolbarForm(config) },
  };
}

/**
 * A line of `overlay.toolbar` as the form shows it, so it compares with what the form holds:
 * Calendar Filter's `false` as `off`, and a list of layouts as the layouts the switcher offers,
 * the one the full-size card opens in among them. Anything else, a value of the wrong kind
 * included, as written.
 *
 * @param key - The line's key
 * @param value - Its value as written
 * @param opens - The layout the full-size card opens in
 * @returns The value as the form shows it
 */
function overlayToolbarFormValue(key: string, value: unknown, opens: Types.EffectiveView): unknown {
  if (key === 'legend' && value === false) return LEGEND_OFF;
  if (key === 'view_switcher_layouts' && Array.isArray(value)) {
    return ViewConfig.VIEWS.filter((view) => view === opens || value.includes(view));
  }
  return value;
}

/**
 * The `overlay.toolbar` block without the lines that do nothing: each setting the Full Size page
 * edits whose line holds what the full-size card's toolbar would show without it, since the
 * full-size defaults or the card's own toolbar give it the same, unless the YAML holds the line
 * unchanged. Compared as the form shows them (`overlayToolbarFormValue`), so `legend: false` and
 * the form's `off` agree; a value of the wrong kind stays, as on the card's own toolbar.
 *
 * @param config - Merged configuration
 * @param toolbar - The block as it is about to be stored
 * @param authored - The block as the YAML holds it
 * @returns The block, each line that does nothing set to `undefined`
 */
function stripOverlayToolbar(
  config: Readonly<Types.Config>,
  toolbar: Readonly<Record<string, unknown>>,
  authored: unknown,
): Record<string, unknown> {
  const kept: Record<string, unknown> = { ...toolbar };
  const overlay = config.overlay as Record<string, unknown>;
  const opens = overlayView(config);
  for (const key of FULL_SIZE_TOOLBAR_KEYS) {
    const value = kept[key];
    if (value === undefined || unchangedFromAuthored(authored, key, value)) continue;
    const without: Record<string, unknown> = { ...toolbar };
    delete without[key];
    const inherited = fullSizeToolbarForm({
      ...config,
      [FULL_SIZE_KEY]: { ...overlay, toolbar: without },
    } as Types.Config);
    if (deepEqual(overlayToolbarFormValue(key, value, opens), inherited[key])) {
      kept[key] = undefined;
    }
  }
  return kept;
}

/**
 * A block without the keys the editor emptied: each `undefined` line goes, and so does a block left
 * with nothing in it, which a reset of its last line leaves behind (`reset.ts` › `removePath`). A
 * block the YAML holds empty stays as written.
 *
 * @param value - A value inside `overlay:`
 * @param authored - The same value as the YAML holds it
 * @returns The value, or `undefined` for one with nothing left in it
 */
function withoutEmptied(value: unknown, authored: unknown): unknown {
  if (!Helpers.isConfigBlock(value)) return value;
  const kept: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) {
    const left = withoutEmptied(inner, Helpers.isConfigBlock(authored) ? authored[key] : undefined);
    if (left !== undefined) kept[key] = left;
  }
  if (Object.keys(kept).length > 0) return kept;
  return Helpers.isConfigBlock(authored) && Object.keys(authored).length === 0 ? kept : undefined;
}

/**
 * Strips the `overlay:` block down to what it does. The Full Size page's settings go where they
 * equal what the full-size card opens with anyway (Grid, seven days, the panel), and its toolbar's
 * where the full-size card's toolbar would be the same without them (`stripOverlayToolbar`),
 * unless the YAML holds them unchanged; so do the lines and blocks a reset emptied. Every other
 * option in it is kept as written, as is a value that is no block at all, which the card reads as
 * none.
 *
 * @param config - Merged configuration
 * @param authored - The `overlay:` block as the YAML holds it
 * @returns The block, or `undefined` when there is none or nothing in it is doing anything
 */
export function stripOverlayDefaults(config: Readonly<Types.Config>, authored?: unknown): unknown {
  const block: unknown = config.overlay;
  if (!Helpers.isConfigBlock(block)) return block;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (value === undefined) continue;
    if (key === 'view' && value === 'grid' && !unchangedFromAuthored(authored, key, value)) {
      continue;
    }
    if (key === 'size' && value === 'panel' && !unchangedFromAuthored(authored, key, value)) {
      continue;
    }
    result[key] = value;
  }
  if (Helpers.isConfigBlock(result.toolbar)) {
    result.toolbar = stripOverlayToolbar(
      config,
      result.toolbar,
      Helpers.isConfigBlock(authored) ? authored.toolbar : undefined,
    );
  }
  for (const path of OVERLAY_DEFAULTED) {
    const key = path[path.length - 1];
    const parents = path.slice(0, -1);
    let holder: unknown = result;
    let held: unknown = authored;
    for (const each of parents) {
      holder = Helpers.isConfigBlock(holder) ? holder[each] : undefined;
      held = Helpers.isConfigBlock(held) ? held[each] : undefined;
    }
    if (!Helpers.isConfigBlock(holder) || !Helpers.hasOwn(holder, key)) continue;
    const value = holder[key];
    if (!deepEqual(value, overlayDefault(path)) || unchangedFromAuthored(held, key, value))
      continue;
    // Copied on the way down, so the merged configuration's own blocks are not changed.
    let copy: Record<string, unknown> = result;
    for (const each of parents) {
      copy[each] = { ...(copy[each] as Record<string, unknown>) };
      copy = copy[each] as Record<string, unknown>;
    }
    copy[key] = undefined;
  }
  const kept = withoutEmptied(result, authored);
  return Helpers.isConfigBlock(kept) && Object.keys(kept).length > 0 ? kept : undefined;
}

/**
 * Strips redundant entries from the top-level `weather:` block written before v6, which a card
 * holds until its first write converts it (`weather-migration.ts`).
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `weather:` block as the YAML holds it; an option it holds unchanged
 *   is kept even where it equals the default
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export function stripWeatherDefaults(
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  const block = config.weather;

  if (!Helpers.isConfigBlock(block)) {
    return undefined;
  }

  return stripPresentationDefaults(
    block,
    (Config.DEFAULT_CONFIG.weather ?? {}) as Record<string, unknown>,
    authored,
  );
}

/**
 * Strips the options of a weather block that equal what it starts from: the top-level block's
 * defaults, or a layout's (`ViewConfig.LAYOUT_WEATHER_BASE`), whose position starts at none.
 *
 * @param block - The weather block
 * @param defaults - What it starts from
 * @param authored - The block as the YAML holds it; an option it holds unchanged is kept
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
function stripPresentationDefaults(
  block: Readonly<Record<string, unknown>>,
  defaults: Readonly<Record<string, unknown>>,
  authored?: unknown,
): Record<string, unknown> | undefined {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (value === undefined) continue;

    if ((WEATHER_GROUPS as readonly string[]).includes(key)) {
      if (!Helpers.isConfigBlock(value)) continue;

      const groupDefaults = (defaults[key] ?? {}) as Record<string, unknown>;
      const authoredGroup = Helpers.isConfigBlock(authored) ? authored[key] : undefined;
      const group: Record<string, unknown> = {};

      for (const [option, setting] of Object.entries(value)) {
        if (setting === undefined) continue;
        if (
          deepEqual(groupDefaults[option], setting) &&
          !unchangedFromAuthored(authoredGroup, option, setting)
        )
          continue;
        group[option] = setting;
      }

      if (Object.keys(group).length > 0) result[key] = group;
      continue;
    }

    if (deepEqual(defaults[key], value) && !unchangedFromAuthored(authored, key, value)) continue;
    result[key] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}
