/**
 * Converts merged form data back into stored configuration.
 * Defaults are stripped on write so opening the editor does not persist values the user never
 * set, and a value the YAML already holds is kept unless the write changed it.
 */

import {
  FULL_SIZE_KEY,
  FULL_SIZE_TOOLBAR_KEYS,
  fullSizeToolbarConfig,
  fullSizeView,
} from './full-size';
import { stripIdleReturn } from './idle-return';
import * as LayoutLines from './layout-lines';
import { LEGEND_OFF, normalizeRootValue } from './normalize';
import { applySyntheticChange, isSyntheticKey } from './synthetic';
import { todosApply } from './todos';
import { switcherLayout } from './workspace';
import * as Config from '../../config/config';
import { OPEN_DAY_ACTION, OVERLAY_ACTION } from '../../config/constants';
import * as DayLine from '../../config/day-line';
import { OVERLAY_DEFAULTS, overlaySize, pressActionReaches } from '../../config/overlay';
import * as Types from '../../config/types';
import { modesOf } from '../../config/v8/layouts';
import { NARROW_BELOW } from '../../config/v8/resolve';
import { WEEKS_SHOWN, YEAR_ROWS } from '../../config/v8/runtime';
import * as ViewConfig from '../../config/view';
import { DRAWN_VIEWS } from '../../config/views';
import { TODO_DEFAULTS, resolveTodos } from '../../todos/config';
import * as Helpers from '../../utils/helpers';
import { columnsLimit } from '../../utils/list-columns';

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

/**
 * What a day's tap is on a card that writes none while its own tap is set: the card's, wherever that
 * runs, else Open Day (`day-press.ts`). An action of the editor's own, which its field shows and
 * offers there and which is never written: choosing it takes the line away.
 */
export const CARD_TAP_ACTION = 'card-tap';

/**
 * Whether the card's own tap is set to do something. Whether it then runs can hang on the layout, on
 * a calendar's rights or on what there is to reset, which is why the field names both outcomes.
 *
 * @param action - `tap_action`
 * @returns `true` for any action but Nothing
 */
export const cardTapIsSet = (action: unknown): boolean =>
  Helpers.isConfigBlock(action) && typeof action.action === 'string' && action.action !== 'none';

/**
 * A day's tap as a merged configuration holds it for the forms.
 *
 * @param raw - The configuration as stored
 * @returns What stands in for the default, or nothing where the default or a written line applies
 */
export function dayTapShown(
  raw: Readonly<Record<string, unknown>>,
): { day_tap_action: Types.ActionConfig } | undefined {
  if (Helpers.hasOwn(raw, 'day_tap_action') || !cardTapIsSet(raw.tap_action)) return undefined;
  return { day_tap_action: { action: CARD_TAP_ACTION } };
}

/**
 * Whether full size has a tap of its own that does something, which a day there takes until it is
 * given one (`config/overlay.ts` › `overlayConfig`). Only YAML writes it.
 *
 * @param config - The configuration as the editor holds it
 * @param config.overlay - Its `overlay:` block
 * @returns `true` where `overlay.tap_action` runs something there
 */
function fullSizeTapIsSet({ overlay }: { readonly overlay?: unknown }): boolean {
  const own = Helpers.isConfigBlock(overlay) ? overlay.tap_action : undefined;
  // Full size opens no other, so the action that would does nothing there.
  return cardTapIsSet(own) && (own as Types.ActionConfig).action !== OVERLAY_ACTION;
}

/**
 * What a day's tap does at full size, as its field shows it: what `overlay:` says, else the card's
 * own where that runs something on a day, else what full size does by itself.
 *
 * @param config - Merged configuration
 * @returns The action
 */
function fullSizeDayTap(config: Readonly<Types.Config>): unknown {
  const own: unknown = Helpers.isConfigBlock(config.overlay)
    ? (config.overlay as Record<string, unknown>).day_tap_action
    : undefined;
  // Written as nothing, it does nothing, which Home Assistant's selector would show as a default.
  if (own === null) return { action: 'none' };
  if (own !== undefined) return own;
  const card: Types.ActionConfig | undefined = config.day_tap_action;
  // The default is no choice of the author's, and neither is what stands in for it.
  const isWritten =
    card !== Config.DEFAULT_CONFIG.day_tap_action && (card?.action as string) !== CARD_TAP_ACTION;
  if (isWritten && pressActionReaches('day_tap_action', card)) return card;
  return { action: fullSizeTapIsSet(config) ? CARD_TAP_ACTION : OPEN_DAY_ACTION };
}

/**
 * The same with no `overlay.day_tap_action` written: what a day does at full size anyway, and what
 * leaving the line out, or resetting it, comes to.
 *
 * @param config - Merged configuration
 * @returns The action
 */
const fullSizeDayTapAnyway = (config: Readonly<Types.Config>): unknown =>
  fullSizeDayTap({
    ...config,
    overlay: {
      ...(Helpers.isConfigBlock(config.overlay) ? config.overlay : {}),
      day_tap_action: undefined,
    },
  } as Types.Config);

/**
 * Whether a day at full size takes full size's own tap where nothing says otherwise. Only then is
 * that a choice for it: leaving the line out is the one way to write it, and on a card whose own day
 * does something that leads there instead.
 *
 * @param config - Merged configuration
 * @returns `true` where it does
 */
export const fullSizeDayTakesTap = (config: Readonly<Types.Config>): boolean =>
  (fullSizeDayTapAnyway(config) as { action?: unknown } | undefined)?.action === CARD_TAP_ACTION;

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
 * Whether the stored YAML already holds a line exactly so, an empty one included.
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
 * is what decides.
 *
 * @param authored - The stored block or configuration this value belongs to, if any
 * @param key - Key within it
 * @param value - The value about to be written
 * @returns `true` when the YAML holds this exact line
 */
function holdsLine(authored: unknown, key: string, value: unknown): boolean {
  return (
    Helpers.isConfigBlock(authored) &&
    Helpers.hasOwn(authored, key) &&
    deepEqual(authored[key], value)
  );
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

/** What Grid's block says of its modes, which the card reads for the layout rather than as an option. */
const ofModes = (key: string) =>
  key === 'start' || key === 'modes' || key === LayoutLines.LANES_SWITCH;

/** How each layout resolves an option only it reads, before using it. */
const NORMALIZED: Readonly<
  Record<'column' | 'grid' | 'month', (key: string, value: unknown) => unknown>
> = {
  column: (key, value) =>
    key in ViewConfig.COLUMN_DEFAULTS && key !== 'min_days_to_show'
      ? ViewConfig.normalizeColumnValue(key as keyof typeof ViewConfig.COLUMN_DEFAULTS, value)
      : value,
  grid: (key, value) =>
    key in ViewConfig.TIME_GRID_DEFAULTS
      ? ViewConfig.normalizeTimeGridValue(key as keyof typeof ViewConfig.TIME_GRID_DEFAULTS, value)
      : value,
  month: (key, value) =>
    key in ViewConfig.MONTH_DEFAULTS
      ? ViewConfig.normalizeMonthValue(key as keyof typeof ViewConfig.MONTH_DEFAULTS, value)
      : value,
};

/**
 * One layout's own block as it is stored.
 *
 * One rule, for every line of it. A line the YAML already holds stays as written, whatever it says,
 * so a save rewrites only what was changed. A changed one goes only where the card would draw the
 * same without it, in every mode it reaches (`LayoutLines.saysSomething`): what stands behind a line
 * is what the next block out says, never the shipped default as such. Anything else is stored as the
 * card resolves it, which turns a number typed as text, or a bare length, into what the card
 * declares.
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The block as the YAML holds it
 * @param view - The layout, but List, whose lines are all kept ({@link stripListDefaults})
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
function stripBlock(
  config: Readonly<Types.Config>,
  authored: unknown,
  view: 'column' | 'grid' | 'month',
): Record<string, unknown> | undefined {
  const { blockKey, overrideKeys, onlyKeys } = ViewConfig.viewBlockFor(view)!;
  const block = config[blockKey];
  if (!Helpers.isConfigBlock(block)) return undefined;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(block as Record<string, unknown>)) {
    if (holdsLine(authored, key, value)) {
      result[key] = value;
      continue;
    }
    if (ViewConfig.inheritsInView(key, value)) continue;
    if (key === 'arrange' && value === ONE_ROW) continue;
    if (key === 'weather' && Helpers.isConfigBlock(value)) {
      const kept = stripLayoutWeather(config, view, value, authored);
      if (kept !== undefined) result[key] = kept;
      continue;
    }
    // Forms generate synthetic field names. A key the block owns is never one, though it may share
    // a synthetic field's name, and any other is a misplaced line, kept for its notice.
    const owned =
      overrideKeys.includes(key) || onlyKeys.includes(key) || (view === 'grid' && ofModes(key));
    if (!owned && isSyntheticKey(key)) continue;
    if (owned && !LayoutLines.saysSomething(config, view, [key])) continue;
    result[key] = NORMALIZED[view](key, value);
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * A `column:` block as it is stored ({@link stripBlock}).
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `column:` block as the YAML holds it
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export const stripColumnDefaults = (
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined => stripBlock(config, authored, 'column');

/**
 * A `time_grid:` block as it is stored ({@link stripBlock}).
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `time_grid:` block as the YAML holds it
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export const stripTimeGridDefaults = (
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined => stripBlock(config, authored, 'grid');

/**
 * A `month:` block as it is stored ({@link stripBlock}).
 *
 * @param config - Merged configuration, defaults already applied
 * @param authored - The `month:` block as the YAML holds it
 * @returns The minimal block, or `undefined` when nothing in it is doing anything
 */
export const stripMonthDefaults = (
  config: Readonly<Types.Config>,
  authored?: unknown,
): Record<string, unknown> | undefined => stripBlock(config, authored, 'month');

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
 * On Agenda's own pages, all of it or one mode, a line that says nothing goes as every other layout's
 * does (`LayoutLines.seenIn`): there `list:` holds Agenda's lines, whose default is no choice of List's.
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
    if (holdsLine(authored, key, value)) {
      result[key] = value;
      continue;
    }
    if (ViewConfig.inheritsInView(key, value) || isSyntheticKey(key)) continue;
    if (key === 'weather' && Helpers.isConfigBlock(value)) {
      const kept = stripLayoutWeather(config, 'list', value, authored);
      if (kept !== undefined) result[key] = kept;
      continue;
    }

    // Agenda's modes are all of Agenda's, whose default is no choice of List's either.
    const ofAgenda = LayoutLines.isSeen(config) || key === 'start' || key === 'modes';
    if (ofAgenda && !LayoutLines.saysSomething(config, 'list', [key])) continue;
    if (key === 'lines') {
      // A day of one line is what no line says.
      if (linesWritten(value) !== 1) result[key] = linesWritten(value);
    } else if (key === 'scroll') {
      if (value === 'off') result[key] = value;
    } else if (key !== 'columns') result[key] = value;
    else {
      // Home Assistant's dropdown answers in text, and names what holds without a line.
      const written = typeof value === 'string' ? columnsWritten(value) : value;
      if (written !== NO_COLUMNS) result[key] = written;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * A layout's own `weather:` after a change to it, by the rule every line follows ({@link
 * stripBlock}), an option at a time.
 *
 * The nearest forecast counts as a whole: one for all of Agenda gives way to a mode's own, so a
 * mode's first line takes the rest of it along, and a block left with nothing to say still keeps
 * the one behind it out, unless its last line was taken out by a reset.
 *
 * @param config - Merged configuration, the block in it
 * @param view - The layout
 * @param weather - The block's `weather:`
 * @param authored - The block as the YAML holds it
 * @returns What to store, or `undefined` for nothing
 */
function stripLayoutWeather(
  config: Readonly<Types.Config>,
  view: Types.EffectiveView,
  weather: Readonly<Record<string, unknown>>,
  authored: unknown,
): Record<string, unknown> | undefined {
  const held = Helpers.isConfigBlock(authored) ? authored.weather : undefined;
  if (Object.keys(weather).length === 0) return undefined;
  const shared = sharedWeather(config, view);
  // An empty line of its own already keeps the shared forecast out, so none of it comes along.
  const inherits = !Helpers.isConfigBlock(authored) || !Helpers.hasOwn(authored, 'weather');
  if (shared !== undefined && inherits) {
    const whole = Config.mergeConfig(shared, weather);
    return deepEqual(whole, shared) ? undefined : whole;
  }

  const says = (...path: string[]) => LayoutLines.saysSomething(config, view, ['weather', ...path]);
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(weather)) {
    if (value === undefined) continue;
    if (holdsLine(held, key, value)) result[key] = value;
    else if ((WEATHER_GROUPS as readonly string[]).includes(key) && Helpers.isConfigBlock(value)) {
      const heldGroup = Helpers.isConfigBlock(held) ? held[key] : undefined;
      const group = Object.fromEntries(
        Object.entries(value).filter(
          ([option, setting]) =>
            setting !== undefined && (holdsLine(heldGroup, option, setting) || says(key, option)),
        ),
      );
      if (Object.keys(group).length > 0) result[key] = group;
    } else if (says(key)) result[key] = value;
  }
  if (Object.keys(result).length > 0) return result;
  return says() ? weather : undefined;
}

const asRaw = (config: Readonly<Types.Config>) =>
  config as unknown as Readonly<Record<string, unknown>>;

/** The forecast all of Agenda has, for a page of its. */
function sharedWeather(
  config: Readonly<Types.Config>,
  view: Types.EffectiveView,
): Record<string, unknown> | undefined {
  const shared = LayoutLines.fromAgenda(asRaw(config), view, 'weather')?.value;
  return Helpers.isConfigBlock(shared) ? shared : undefined;
}

/** What the form calls one column where no line says so, and viewers may turn columns on. */
const NO_COLUMNS = 'one';

/** How Day Cards arrange their days where no line says. */
const ONE_ROW: Types.DayCardsArrange = 'strip';

/** List's `columns` as it is written: `auto`, or a number. */
function columnsWritten(value: string): unknown {
  const most = columnsLimit(value);
  return most === undefined || most === Infinity ? value : most;
}

/** What the form calls Summary's `lines: 0`, a day as long as its events need. */
const ALL_LINES = 'all';

/** A stored value as its dropdown names it: Summary's `lines: 0` is all of them, Year's month 1 January. */
export const asPicked = (name: string, value: unknown): unknown => {
  if (value === 0 && name === 'lines') return ALL_LINES;
  if (value === 0 && name === 'max_rows') return ROWS_ALL;
  // At full size an empty line keeps the card's columns out (`list-in-columns.ts`).
  if (value === null && name === 'columns') return NO_COLUMNS;
  return value === 1 && name === 'start_month' ? 'january' : value;
};

/** Summary's `lines` as it is written: a number. */
const linesWritten = (value: unknown): unknown =>
  value === ALL_LINES ? 0 : typeof value === 'string' ? Number(value) : value;

/**
 * How each layout's own block is minimized on write, by layout.
 *
 * A whole record rather than a partial one, so a layout registered without an entry fails to
 * compile rather than leaving its block unminimized: `toStoredConfig` walks `VIEWS` through it.
 */
const BLOCK_STRIPPERS: Readonly<
  Record<
    Types.BlockView,
    (config: Readonly<Types.Config>, authored?: unknown) => Record<string, unknown> | undefined
  >
> = {
  list: stripListDefaults,
  column: stripColumnDefaults,
  grid: stripTimeGridDefaults,
  month: stripMonthDefaults,
};

/**
 * A layout's block as it is stored after a change to it: the lines the YAML holds, and of the
 * changed ones those its save keeps ({@link toStoredConfig}).
 *
 * @param config - Merged configuration, the block in it
 * @param view - The layout
 * @param authored - The block as the YAML holds it
 * @returns The block to store, or `undefined` for none
 */
export const storedBlock = (
  config: Readonly<Types.Config>,
  view: Types.EffectiveView,
  authored?: unknown,
): Record<string, unknown> | undefined => BLOCK_STRIPPERS[view](config, authored);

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

/** Options some layout has a default of its own for, over which a line for every layout counts. */
const DIVERGENT_KEYS: ReadonlyArray<string> = [
  ...new Set(
    ViewConfig.VIEWS.flatMap((view) =>
      Object.keys(ViewConfig.viewBlockFor(view)?.defaultOverrides ?? {}),
    ),
  ),
].sort();

function retainAuthoredSharedValues(
  stored: Record<string, unknown>,
  authored: Readonly<Record<string, unknown>>,
  authoredRootKeys: ReadonlySet<string>,
): void {
  // These roots win over a layout's own default, so one says something even where it equals
  // DEFAULT_CONFIG.
  for (const key of DIVERGENT_KEYS) {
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
  const brought: Readonly<Record<string, unknown>> = LayoutLines.lineDefaultsOf(before, {
    ...Config.DEFAULT_CONFIG,
    ...before,
  } as Types.Config);
  for (const key of DayLine.LINE_DEFAULT_KEYS) {
    const value = draft[key];
    const written = authored !== undefined && Helpers.hasOwn(authored, key);
    const shown = Helpers.hasOwn(brought, key) && deepEqual(value, brought[key]);
    // An empty line, which the line's value shows for as well, stays as written.
    if (written && shown) stored[key] = authored[key];
    else if ((written || authoredRootKeys.has(key)) && value !== undefined && value !== null) {
      stored[key] = value;
    } else if (shown) delete stored[key];
  }
}

/**
 * Removes unused defaults while preserving explicitly authored shared view choices.
 *
 * Two things survive minimizing. An authored divergent root is kept whatever its value,
 * because a view with a different default would otherwise stop following it
 * ({@link retainAuthoredSharedValues}). And any value the stored YAML already holds,
 * unchanged, is kept where it equals a default, so an edit rewrites only what it changed
 * ({@link holdsLine}).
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
  if (
    Config.toValidPercentage(draft.past_event_opacity) === undefined &&
    !holdsLine(authored, 'past_event_opacity', draft.past_event_opacity)
  ) {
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
    const before = authored && LayoutLines.writtenBefore(asRaw(config), authored, view);
    const block = BLOCK_STRIPPERS[view](config, before);
    delete draft[blockKey];
    return [[blockKey, block] as const];
  });

  /** A block left as the YAML holds it, or what a change left of it. */
  const unlessHeld = (key: 'weather' | 'toolbar' | 'overlay', strip: () => unknown): unknown =>
    holdsLine(authored, key, config[key]) ? config[key] : strip();

  if (!holdsLine(authored, NARROW_KEY, draft[NARROW_KEY])) {
    draft[NARROW_KEY] = stripNarrowDefaults(draft[NARROW_KEY], authored?.[NARROW_KEY]);
    if (draft[NARROW_KEY] === undefined) delete draft[NARROW_KEY];
  }

  if (!holdsLine(authored, LayoutLines.YEAR_KEY, draft[LayoutLines.YEAR_KEY])) {
    const year = storedYear(config, authored?.[LayoutLines.YEAR_KEY]);
    if (year === undefined) delete draft[LayoutLines.YEAR_KEY];
    else draft[LayoutLines.YEAR_KEY] = year;
  }

  const weather = unlessHeld('weather', () => stripWeatherDefaults(config, authored?.weather));
  delete draft.weather;

  const toolbar = unlessHeld('toolbar', () => stripToolbarDefaults(config, authored?.toolbar));
  delete draft.toolbar;

  const overlay = unlessHeld('overlay', () => stripOverlayDefaults(config, authored?.overlay));
  delete draft.overlay;

  // A card with lists minimizes its `todos:` against the to-do defaults, which live outside
  // `DEFAULT_CONFIG`; on any other card the block stays as written (spec §18.5, §21).
  const lists = todosApply(config);
  const todos =
    lists && !holdsLine(authored, 'todos', draft.todos)
      ? stripTodosDefaults(draft.todos, authored?.todos)
      : draft.todos;

  // Return to Start has no line in `DEFAULT_CONFIG`: without one, nothing returns.
  if (
    Helpers.hasOwn(draft, 'idle_return') &&
    !holdsLine(authored, 'idle_return', draft.idle_return)
  ) {
    draft.idle_return = stripIdleReturn(draft.idle_return, (key, value) =>
      holdsLine(authored?.idle_return, key, value),
    );
    if (draft.idle_return === undefined) delete draft.idle_return;
  }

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
    else if (holdsLine(authored, key, draft[key])) stored[key] = draft[key];
  }
  retainAuthoredSharedValues(stored, draft, authoredRootKeys);
  if (lists) retainDayLineValues(stored, draft, authoredRootKeys, authored);

  for (const [key, value] of atomic) {
    // What stands in for the card's tap is never written; a line that says so in YAML is left alone.
    const standsIn =
      key === 'day_tap_action' && Helpers.isConfigBlock(value) && value.action === CARD_TAP_ACTION;
    if (standsIn && !holdsLine(authored, key, value)) continue;
    // Open Day is the default, but only written does it go before a tap of the card's own.
    const chosen =
      key === 'day_tap_action' && authoredRootKeys.has(key) && cardTapIsSet(config.tap_action);
    if (
      value !== undefined &&
      (chosen || !deepEqual(value, Config.DEFAULT_CONFIG[key]) || holdsLine(authored, key, value))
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
    VIEW_BLOCK_KEYS.flatMap((key) => {
      if (!Helpers.isConfigBlock(stored[key])) return [];
      // A line that stands for no value, a blank limit say, stays in the YAML and inherits.
      const own = Object.entries(stored[key]).filter(
        ([option, value]) => !ViewConfig.inheritsInView(option, value),
      );
      return own.length > 0 ? [[key, Object.fromEntries(own)]] : [];
    }),
  );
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
    arrange: ONE_ROW,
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
    // What Grid opens in, and what viewers can pick there: Day alone on a card that counts one day.
    start: LayoutLines.opensIn('time_grid', asRaw(config)),
    modes: LayoutLines.everyMode('time_grid', asRaw(config)),
    ...(config.time_grid ?? {}),
    ...shownFloor(config, config.time_grid, 'grid'),
    // Anything but `false` leaves the switch to viewers.
    lanes_switch:
      (config.time_grid as { lanes_switch?: unknown } | undefined)?.lanes_switch !== false,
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
    // What Weeks shows where nobody wrote a count, whichever mode the month is in.
    weeks: WEEKS_SHOWN,
    start: LayoutLines.wordOf(LayoutLines.opensIn('month', asRaw(config))),
    ...(config.month ?? {}),
    // A bare `on` or `off` is a boolean in YAML, which no choice of the dropdown is.
    scroll: ViewConfig.monthScroll(config as Types.Config),
  };
}

/**
 * Builds the `list:` block as the form should show it.
 *
 * List has no divergent defaults to fill in, and of its own keys only `columns` and Summary's `lines`
 * have a value where no line says one: one column, and one line. Agenda's two are every mode, and the
 * one it opens in, which a list of modes decides where no line names it. The workspace projection
 * resolves inherited field values separately.
 *
 * @param config - Merged configuration, defaults already applied
 * @returns The stored block, unprojected, with the columns and lines it draws, as the dropdowns name them
 */
export function listFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const block = (config.list ?? {}) as Record<string, unknown>;
  // What Agenda opens in, and what viewers can pick there, stand in its first view's block.
  return {
    start: LayoutLines.opensIn('agenda', asRaw(config)),
    modes: modesOf('agenda'),
    ...block,
    lines: String(ViewConfig.linesOf(block.lines) || ALL_LINES),
    columns: String(block.columns ?? NO_COLUMNS),
    // A bare `off` is a boolean in YAML, which no choice of the dropdown is.
    scroll: ViewConfig.listScroll(block.scroll),
  };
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
        const start = config.view;
        const named = toolbar.switcherViews as ReadonlyArray<Types.EffectiveView>;
        return [key, DRAWN_VIEWS.filter((view) => view === start || named.includes(view))];
      }
      // Whether it is set or follows the switcher, which its chip works out (`chips.ts`): resolved,
      // a press on Layout Switcher would write it.
      if (key === 'mode_button') {
        const written = Helpers.isConfigBlock(config.toolbar) && config.toolbar.mode_button;
        const set = Helpers.isConfigBlock(config.toolbar) && typeof written === 'boolean';
        return [key, set ? written : 'auto'];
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
 * even where it names every layout or is empty: there it says the switcher offers no To-dos,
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
    const kept =
      saysNoTodos ||
      (key === 'view_switcher_layouts' && LayoutLines.namesUnknownLayout(asRaw(config)));
    if (!kept && deepEqual(defaults[key], value) && !holdsLine(authored, key, value)) {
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
      !holdsLine(authored, key, value)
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

/** The block a narrow card's start is written in. */
export const NARROW_KEY = 'narrow';

/** What the Narrow Cards page shows for a line nobody wrote. */
export const SAME_START = 'same';
const NARROW_DEFAULTS: Readonly<Record<string, unknown>> = {
  view: SAME_START,
  mode: SAME_START,
  below: NARROW_BELOW,
};

/**
 * Builds the `narrow:` block as the form should show it: the layout and the mode a narrow card opens
 * in, each the same as on a wide one where nothing is written, and the width a card is narrow below.
 *
 * @param config - Merged configuration
 * @returns The block, every member filled in
 */
export function narrowFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const block = (config as unknown as Record<string, unknown>)[NARROW_KEY];
  return { ...NARROW_DEFAULTS, ...(Helpers.isConfigBlock(block) ? block : {}) };
}

/**
 * Strips the `narrow:` block of what says nothing: the same layout, the same mode, and the width a
 * card is narrow below anyway.
 *
 * @param block - `narrow` as it is about to be stored
 * @param authored - `narrow` as the YAML holds it
 * @returns The minimal block, or `undefined` where nothing is left
 */
function stripNarrowDefaults(block: unknown, authored?: unknown): unknown {
  if (!Helpers.isConfigBlock(block)) return block;
  const kept = Object.entries(block).filter(
    ([key, value]) =>
      value !== undefined &&
      (value !== NARROW_DEFAULTS[key] || (value !== SAME_START && holdsLine(authored, key, value))),
  );
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** What the form calls `max_rows: 0`, as many trips as there are. */
export const ROWS_ALL = 'all';

/**
 * Builds the `year` block as Year's page shows it: what its dropdowns name, each at what the card draws
 * where nothing is written. The countdowns are the card's own there. Of a card seen as one mode, what
 * that mode draws.
 *
 * @param config - Merged configuration
 * @returns The block, every member but the calendars filled in
 */
export function yearFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const block = LayoutLines.yearBlock(asRaw(config));
  const shows = (word: string, key: 'show_countdown' | 'show_countdown_allday') => {
    const value = block[word] ?? config[key];
    return value === true || (value as unknown) === 'once_per_day';
  };
  const month = block.start_month ?? 'current';
  return {
    ...block,
    start: block.start ?? LayoutLines.opensUnnamed('year', asRaw(config)),
    modes: block.modes ?? LayoutLines.offeredIn('year', asRaw(config)),
    // YAML reads a bare `off` as false, and so does the card.
    scroll: block.scroll === 'off' || block.scroll === false ? 'off' : 'auto',
    months: String(block.months ?? 'auto'),
    start_month: Number(month) === 1 ? 'january' : String(month),
    max_rows: block.max_rows === 0 ? ROWS_ALL : String(block.max_rows ?? YEAR_ROWS),
    // A list of none is every calendar, which one mode can say over its layout's.
    sources: Array.isArray(block.sources) ? block.sources : [],
    countdown: shows('countdown', 'show_countdown'),
    countdown_allday: shows('countdown_allday', 'show_countdown_allday'),
  };
}

/** A setting of Year's page as it is written: a number where its dropdown answers in text. */
const yearWritten = (value: unknown): unknown =>
  value === ROWS_ALL ? 0 : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

/**
 * The `year` block without what says nothing: every line that leaves the page as it would be without it,
 * but for one the YAML holds already.
 *
 * @param config - Merged configuration
 * @param authored - The block as the YAML holds it
 * @returns The block, or undefined where nothing is left
 */
export function storedYear(config: Readonly<Types.Config>, authored?: unknown): unknown {
  const block = asRaw(config)[LayoutLines.YEAR_KEY];
  if (!Helpers.isConfigBlock(block)) return block;
  const shown = yearFormBlock(config);
  const kept = Object.entries(block).flatMap(([key, value]): Array<[string, unknown]> => {
    if (value === undefined) return [];
    if (holdsLine(authored, key, value)) return [[key, value]];
    const without = yearFormBlock({
      ...config,
      [LayoutLines.YEAR_KEY]: Object.fromEntries(
        Object.entries(block).filter(([other]) => other !== key),
      ),
    } as Types.Config);
    return deepEqual(without[key], shown[key]) ? [] : [[key, yearWritten(value)]];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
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
  const target = fullSizeToolbarConfig(config);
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
 * names none or one the card does not offer (`full-size.ts` › `fullSizeView`), seven days, what a
 * day's tap does (`fullSizeDayTap`), its size, the panel where
 * it names no other (`overlaySize`), and its toolbar, each
 * control as the full-size card draws it, the card's own where neither says otherwise.
 *
 * @param config - Merged configuration
 * @returns The block, the Full Size page's settings filled in
 */
export function overlayFormBlock(config: Readonly<Types.Config>): Record<string, unknown> {
  const block: Record<string, unknown> = Helpers.isConfigBlock(config.overlay)
    ? config.overlay
    : {};
  const toolbar = Helpers.isConfigBlock(block.toolbar) ? block.toolbar : {};
  return {
    ...block,
    // Agenda is one choice, whichever of its modes full size opens it in.
    view: switcherLayout(fullSizeView(config)),
    mode: block.mode ?? SAME_START,
    modes: block.modes ?? LayoutLines.fullStart(asRaw(config)).modes,
    days_to_show: block.days_to_show ?? overlayDefault(['days_to_show']),
    day_tap_action: fullSizeDayTap(config),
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
    return DRAWN_VIEWS.filter((view) => view === opens || value.includes(view));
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
  const opens = fullSizeToolbarConfig(config).view;
  for (const key of FULL_SIZE_TOOLBAR_KEYS) {
    const value = kept[key];
    if (value === undefined || holdsLine(authored, key, value)) continue;
    if (key === 'view_switcher_layouts' && LayoutLines.namesUnknownLayout(asRaw(config), true)) {
      continue;
    }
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
 * equal what the full-size card does anyway (Grid, seven days, the panel, its day's tap), and its toolbar's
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
    if (key === 'view' && value === 'grid' && !holdsLine(authored, key, value)) {
      continue;
    }
    if (key === 'size' && value === 'panel' && !holdsLine(authored, key, value)) {
      continue;
    }
    if (key === 'day_tap_action' && !holdsLine(authored, key, value)) {
      const without = fullSizeDayTapAnyway(config);
      const standsIn = Helpers.isConfigBlock(value) && value.action === CARD_TAP_ACTION;
      if (standsIn || deepEqual(value, without)) continue;
    }
    // The card's own mode, and the modes it offers, say nothing of full size.
    if (key === 'mode' && value === SAME_START) continue;
    result[key] = value;
  }
  if (
    'modes' in result &&
    !holdsLine(authored, 'modes', result.modes) &&
    !LayoutLines.namesUnknownFullMode(asRaw(config))
  ) {
    // The modes the card offers there anyway, with the start it has now, need no list.
    const rest = { ...result };
    delete rest.modes;
    const [listed, bare] = [result, rest].map((overlay) =>
      LayoutLines.fullStart({ ...asRaw(config), overlay }),
    );
    if (deepEqual([listed.mode, listed.modes], [bare.mode, bare.modes])) delete result.modes;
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
    if (!deepEqual(value, overlayDefault(path)) || holdsLine(held, key, value)) continue;
    // Copied on the way down, so the merged configuration's own blocks are not changed.
    let copy: Record<string, unknown> = result;
    for (const each of parents) {
      copy[each] = { ...(copy[each] as Record<string, unknown>) };
      copy = copy[each] as Record<string, unknown>;
    }
    copy[key] = undefined;
  }
  const kept = withoutEmptied(result, authored);
  // An action is one value, whatever it holds that is empty.
  if (Helpers.isConfigBlock(kept) && 'day_tap_action' in kept) {
    kept.day_tap_action = result.day_tap_action;
  }
  return Helpers.isConfigBlock(kept) && Object.keys(kept).length > 0 ? kept : undefined;
}

/**
 * Strips redundant entries from the top-level `weather:` block, which v8 has only as the defaults a
 * merged configuration carries: a card written before v6 is converted as it opens.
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
      // An emptied group draws its part without a detail, so it says something while it stands.
      if (!Helpers.isConfigBlock(value)) {
        if (holdsLine(authored, key, value)) result[key] = value;
        continue;
      }

      const groupDefaults = (defaults[key] ?? {}) as Record<string, unknown>;
      const authoredGroup = Helpers.isConfigBlock(authored) ? authored[key] : undefined;
      const group: Record<string, unknown> = {};

      for (const [option, setting] of Object.entries(value)) {
        if (setting === undefined) continue;
        if (deepEqual(groupDefaults[option], setting) && !holdsLine(authoredGroup, option, setting))
          continue;
        group[option] = setting;
      }

      if (Object.keys(group).length > 0) result[key] = group;
      continue;
    }

    if (deepEqual(defaults[key], value) && !holdsLine(authored, key, value)) continue;
    result[key] = value;
  }

  return Object.keys(result).length > 0 ? result : undefined;
}
