/**
 * Editor comparisons use the same units and numeric values as view resolution.
 */

import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import * as Helpers from '../../utils/helpers';

/**
 * The value the legend's dropdown offers for `toolbar.legend: false`. A dropdown's values are
 * strings, so the form says `off` and the configuration never does: {@link normalizeFieldValue}
 * turns it back into `false` on the way out, and `toolbarFormBlock` turns `false` into it on the
 * way in.
 */
export const LEGEND_OFF = 'off';

/** The legend's dropdown, in the order it lists them: off, then the two forms. */
export const LEGEND_EDITOR_VALUES: ReadonlyArray<string> = [LEGEND_OFF, 'menu', 'chips'];

/**
 * Whether a field's enclosing data keys are a toolbar's: the card's own, or the full-size card's
 * under `overlay:`.
 *
 * @param path - Enclosing data keys
 * @returns `true` for `toolbar` and `overlay.toolbar`
 */
function isToolbarPath(path: ReadonlyArray<string>): boolean {
  return path.join('.') === 'toolbar' || path.join('.') === 'overlay.toolbar';
}

/** Whether a value is a string holding nothing but whitespace. */
function isBlank(value: unknown): boolean {
  return typeof value === 'string' && value.trim() === '';
}

/**
 * Normalizes one root option without turning an explicit clear into a default.
 *
 * @param key - Real configuration key
 * @param value - Form or authored value
 * @returns A comparable value, preserving missing values
 */
export function normalizeRootValue(key: string, value: unknown): unknown {
  if (key === 'past_event_opacity') return Config.toValidPercentage(value);
  if (value === undefined || value === null) return value;
  if (key === 'scroll') return ViewConfig.scrolling(value);
  // A cleared entity picker hands back an empty string, which names no entity.
  if (key === 'weather_entity' && isBlank(value)) return undefined;
  // A whole card's height folds what it cannot use to its default, so a blank, the box cleared to
  // retype, would read as `auto` and be written; it stays blank, for Height to hold.
  if (Config.CARD_HEIGHT_OPTIONS_FOLDED_WHEN_UNUSABLE.has(key) && isBlank(value)) return value;
  const defaults = Config.DEFAULT_CONFIG as unknown as Record<string, unknown>;
  return typeof defaults[key] === 'number'
    ? (Config.toValidNumber(value) ?? value)
    : Config.coercePixelLength(key, value);
}

/**
 * How each layout resolves the options only its own block holds, by layout; `undefined` for one
 * that has none. A whole record, so a layout registered without an answer fails to compile
 * rather than borrowing another layout's, as Month's would have borrowed Column's.
 */
const ONLY_KEY_NORMALIZERS: Readonly<
  Record<Types.BlockView, ((key: string, value: unknown) => unknown) | undefined>
> = {
  list: undefined,
  column: (key, value) =>
    ViewConfig.normalizeColumnValue(key as keyof typeof ViewConfig.COLUMN_DEFAULTS, value),
  grid: (key, value) =>
    ViewConfig.normalizeTimeGridValue(key as keyof typeof ViewConfig.TIME_GRID_DEFAULTS, value),
  month: (key, value) =>
    ViewConfig.normalizeMonthValue(key as keyof typeof ViewConfig.MONTH_DEFAULTS, value),
};

/**
 * Normalizes a field at its real data path, not its translated group path.
 *
 * @param config - Raw configuration, for dynamic view-only defaults
 * @param path - Enclosing data keys
 * @param key - Field's real key
 * @param value - Form or authored value
 * @returns The comparable value at that scope
 */
export function normalizeFieldValue(
  config: Readonly<Types.Config>,
  path: ReadonlyArray<string>,
  key: string,
  value: unknown,
): unknown {
  if (key === 'past_event_opacity') return normalizeRootValue(key, value);
  if (value === undefined || value === null) return value;
  if (path.length === 0) return normalizeRootValue(key, value);
  if (key === 'legend' && isToolbarPath(path)) {
    return value === LEGEND_OFF ? false : value;
  }

  const view = viewForBlockPath(path);
  const block = view === undefined ? undefined : ViewConfig.viewBlockFor(view);
  if (view !== undefined && block !== undefined) {
    if (key === 'min_days_to_show') {
      const current = config[block.blockKey];
      return ViewConfig.resolveMinDaysToShow(
        {
          ...config,
          [block.blockKey]: { ...(Helpers.isConfigBlock(current) ? current : {}), [key]: value },
        },
        view,
      );
    }
    const normalizeOnly = ONLY_KEY_NORMALIZERS[view];
    if (normalizeOnly !== undefined && Helpers.hasOwn(block.onlyDefaults, key)) {
      return normalizeOnly(key, value);
    }
    return normalizeRootValue(key, value);
  }

  let reference: unknown = Config.DEFAULT_CONFIG;
  for (const part of path) {
    reference = Helpers.isConfigBlock(reference) ? reference[part] : undefined;
  }
  const fallback = Helpers.isConfigBlock(reference) ? reference[key] : undefined;
  return typeof fallback === 'number'
    ? (Config.toValidNumber(value) ?? value)
    : Config.coercePixelLengthAgainst(fallback, value, optionPath(path, key));
}

/**
 * Whether text typed for an option is one the card would fold to its default, so the editor holds
 * it rather than writing it (`routing.ts` › `applyWorkspaceChange`): `Config.foldsToDefault`, and
 * Grid's `axis_width`, which the card reads as `max-content` unless it is a pixel length
 * (`normalizeAxisWidth`), so `6p` on the way to `60px` would otherwise remove the line.
 *
 * @param option - The option, as `optionPath` names it
 * @param text - The text typed
 * @returns `true` when it folds
 */
export function foldsWhileTyped(option: string, text: unknown): boolean {
  if (Config.foldsToDefault(option, text)) return true;
  return (
    option === 'axis_width' &&
    typeof text === 'string' &&
    text.trim() !== '' &&
    ViewConfig.normalizeAxisWidth(text).usedFallback
  );
}

/**
 * Names the option a field edits the way the configuration's own tables name it.
 *
 * A field stored in a view block overrides the top-level option of the same name, so it is
 * named by its key alone. A field in a nested group is named by its whole dotted path,
 * because `icon_size` on its own names an option in both `weather.date` and
 * `weather.event` — and only the path lets {@link Config.foldsToDefault} tell them from
 * each other, or from anything else.
 *
 * @param path - Enclosing data keys
 * @param key - Field's real key
 * @returns The option path, such as `time_icon_size` or `weather.date.icon_size`
 */
export function optionPath(path: ReadonlyArray<string>, key: string): string {
  return path.length === 0 || viewForBlockPath(path) !== undefined ? key : [...path, key].join('.');
}

/**
 * The view whose override block a data path is, if it is one.
 *
 * @param path - Enclosing data keys
 * @returns The view, or `undefined` for the root or a nested group
 */
function viewForBlockPath(path: ReadonlyArray<string>): Types.EffectiveView | undefined {
  return path.length === 1
    ? ViewConfig.VIEWS.find((candidate) => ViewConfig.viewBlockFor(candidate)?.blockKey === path[0])
    : undefined;
}
