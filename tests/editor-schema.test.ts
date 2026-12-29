import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import {
  CARD,
  changeField,
  editLayout,
  entry,
  formOf,
  formsOf,
  goEntry,
  goOverview,
  keysOf,
  mountEditor,
  openPanels,
  pagesOf,
  resetButton,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import {
  CURRENT_CONFIG_VERSION,
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  normalizeEntities,
} from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  COLUMN_DEFAULTS,
  COLUMN_DEFAULT_OVERRIDES,
  COLUMN_ONLY_KEYS,
  ENTITY_VIEW_SCOPE,
  TIME_GRID_ONLY_KEYS,
  VIEWS,
  VIEW_BLOCKS,
  VIEW_SCOPE,
  appliesToView,
  describeColumnLayoutBands,
  entityScopeFor,
  fitAtWidth,
  resolveColumnFit,
  resolveEffectiveConfig,
} from '../src/config/view';
import { DRAWN_VIEWS } from '../src/config/views';
import {
  clearCopiedSettings,
  copiedSettings,
  copySettings,
  fromEntityFormData,
  pasteSettings,
  showsLocation,
  toEntityFormData,
  writeEntity,
} from '../src/rendering/editor/entities';
import { removeException } from '../src/rendering/editor/exceptions';
import type { HaFormSchema, SelectOption } from '../src/rendering/editor/ha-form';
import {
  applicabilityNote,
  computeHelper,
  computeLabel,
  computeSubformHelper,
} from '../src/rendering/editor/localize';
import { PANELS, walkSchema } from '../src/rendering/editor/panels';
import { buildDayHeaderSchema } from '../src/rendering/editor/schemas/day-header';
import {
  ENTITY_TRISTATE_DEFAULT,
  ENTITY_TRISTATE_STORED,
  ENTITY_TRISTATE_VALUES,
  entitySchemaFor,
} from '../src/rendering/editor/schemas/entity';
import {
  buildLayoutSchema,
  startOptions,
  widthTableRows,
} from '../src/rendering/editor/schemas/layout';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { chassisSubforms } from '../src/rendering/editor/subforms';
import {
  SYNTHETIC_FIELDS,
  deriveSyntheticData,
  isCommittableOffset,
  isSyntheticKey,
  languageMode,
  startDateMode,
} from '../src/rendering/editor/synthetic';
import { EDITOR_LANGUAGE_STRINGS } from '../src/rendering/editor/translations';
import {
  applyFormChange,
  changedKeys,
  columnFormBlock,
  stripColumnDefaults,
  stripTimeGridDefaults,
  timeGridFormBlock,
  toStoredConfig,
} from '../src/rendering/editor/value';
import { switcherLayout } from '../src/rendering/editor/workspace';
import { memoizeLast, resolveLabelType } from '../src/utils/helpers';

/**
 * Tests for the schema-driven editor's foundation.
 *
 * The old editor has no tests at all, which is the single biggest risk in replacing
 * it: nothing catches a migration regression. These cover the write path, which is
 * where the damage would be silent — a config that renders correctly today and has
 * quietly grown ninety default values, or lost a setting on a view switch.
 *
 * **Every test that cares about column view sets `view: 'column'` explicitly.** The
 * suite is built from default config, where `view` is `'list'`, and four branches have
 * previously been missed exactly that way — including two the suite existed to protect.
 */

/** A column-view config, since the default is a list and would test nothing. */
function columnConfig(overrides: Partial<Types.Config> = {}): Types.Config {
  return buildConfig({ view: 'column', ...overrides });
}

/** A toolbar with the date navigation, where Columns sheds down to two by default. */
const PAGING = { toolbar: { show: true, navigation: true } } as const;

function gridConfig(overrides: Partial<Types.Config> = {}): Types.Config {
  return buildConfig({ view: 'grid', ...overrides });
}

describe('editor: default stripping', () => {
  it('writes nothing but the entities for an untouched config', () => {
    const stored = toStoredConfig(buildConfig());

    // `entities` survives by design — it is the one key with no useful default.
    expect(Object.keys(stored)).toEqual(['entities']);
  });

  it('keeps a value that differs from its default', () => {
    const stored = toStoredConfig(buildConfig({ days_to_show: 7 }));

    expect(stored.days_to_show).toBe(7);
  });

  it('drops a value that has been set back to its default', () => {
    const stored = toStoredConfig(buildConfig({ days_to_show: DEFAULT_CONFIG.days_to_show }));

    expect(stored).not.toHaveProperty('days_to_show');
  });

  it('never writes a synthetic field into the config', () => {
    const config = buildConfig() as unknown as Record<string, unknown>;
    config.height_mode = 'fixed';
    config.start_date_offset = '-7';

    const stored = toStoredConfig(config as unknown as Types.Config);

    expect(stored).not.toHaveProperty('height_mode');
    expect(stored).not.toHaveProperty('start_date_offset');
  });

  /**
   * `filterDefaultValues` recurses into any key whose default is an object, and an
   * action config's default is one, such as `{ action: 'none' }`. Left to that recursion,
   * `{ action: 'none', navigation_path: '/x' }` loses its `action` key and becomes an
   * action with no action in it. `value.ts` holds these out and treats them whole.
   */
  it.each(['tap_action', 'hold_action', 'event_tap_action'])(
    'keeps %s whole rather than stripping its default members',
    (key) => {
      const stored = toStoredConfig(
        buildConfig({
          [key]: { action: 'none', navigation_path: '/lovelace/0' } as Types.ActionConfig,
        }),
      );

      expect(stored[key]).toEqual({ action: 'none', navigation_path: '/lovelace/0' });
    },
  );

  it.each(['tap_action', 'hold_action', 'event_tap_action'] as const)(
    'drops %s when it equals the default',
    (key) => {
      const stored = toStoredConfig(buildConfig({ [key]: structuredClone(DEFAULT_CONFIG[key]) }));

      expect(stored).not.toHaveProperty(key);
    },
  );

  it('keeps event_tap_action none, which is not its default', () => {
    const stored = toStoredConfig(buildConfig({ event_tap_action: { action: 'none' } }));

    expect(stored.event_tap_action).toEqual({ action: 'none' });
  });

  /**
   * `filterDefaultValues` passes `weather` through unconditionally — its comment says
   * "preserve entire structure once defined", but a merged config always has it
   * defined, because `DEFAULT_CONFIG` supplies it. So `toStoredConfig` strips the
   * block itself; left to that function, the first edit of any kind would write
   * twenty default weather keys into the user's YAML.
   */
  it('does not write the default weather block into an untouched config', () => {
    expect(toStoredConfig(buildConfig())).not.toHaveProperty('weather');
  });

  it('strips a configured weather block down to what differs from the defaults', () => {
    const weather = {
      ...DEFAULT_CONFIG.weather,
      entity: 'weather.home',
    } as Types.WeatherConfig;

    const stored = toStoredConfig(buildConfig({ weather }));

    expect(stored.weather).toEqual({ entity: 'weather.home' });
  });

  it('keeps every nested weather option the user actually changed', () => {
    const weather = {
      entity: 'weather.home',
      position: 'both',
      date: { show_conditions: false, show_high_temp: true, font_size: '20px' },
      event: { show_temp: true, max_lines: 2 },
    } as Types.WeatherConfig;

    const stored = toStoredConfig(buildConfig({ weather }));

    expect(stored.weather).toEqual({
      entity: 'weather.home',
      position: 'both',
      date: { show_conditions: false, font_size: '20px' },
      event: { max_lines: 2 },
    });
  });

  /**
   * The round trip for the one key stage 5 added.
   *
   * `weather` is written whole or not at all, so a sub-key set and cleared again has to
   * leave the block equal to the default — otherwise a user who tried a line limit and
   * changed their mind is left with a `weather:` block in their YAML that does nothing.
   */
  it('drops the whole weather block when the line limit goes back to its default', () => {
    const withLimit = buildConfig({
      weather: {
        ...DEFAULT_CONFIG.weather,
        event: { ...DEFAULT_CONFIG.weather!.event, max_lines: 2 },
      } as Types.WeatherConfig,
    });

    const stored = toStoredConfig(withLimit);
    expect((stored.weather as Types.WeatherConfig).event?.max_lines).toBe(2);

    const cleared = buildConfig({
      weather: {
        ...DEFAULT_CONFIG.weather,
        event: { ...DEFAULT_CONFIG.weather!.event, max_lines: 0 },
      } as Types.WeatherConfig,
    });

    expect(toStoredConfig(cleared)).not.toHaveProperty('weather');
  });
});

describe('editor: the column block', () => {
  it('round-trips an override that differs from the top-level value', () => {
    const config = columnConfig({
      show_location: true,
      column: { show_location: false },
    });

    const stored = toStoredConfig(config);

    expect(stored.column).toEqual({ show_location: false });
  });

  it('drops an override equal to the value it would inherit', () => {
    const config = columnConfig({
      event_font_size: '18px',
      column: { event_font_size: '18px' },
    });

    expect(toStoredConfig(config)).not.toHaveProperty('column');
  });

  it('drops a column-only key equal to its column default', () => {
    const config = columnConfig({
      column: { min_day_width: COLUMN_DEFAULTS.min_day_width },
    });

    expect(toStoredConfig(config)).not.toHaveProperty('column');
  });

  it('keeps a column-only key that differs from its column default', () => {
    const config = columnConfig({ column: { min_day_width: 220 } });

    expect(toStoredConfig(config).column).toEqual({ min_day_width: 220 });
  });

  /**
   * Two keys default *differently* in column view, so an override matching the column
   * default is redundant even when it differs from the top-level value. Comparing
   * against the top level alone would keep it and teach users the block needs lines it
   * does not.
   */
  it('drops an override equal to a divergent column default', () => {
    expect(COLUMN_DEFAULT_OVERRIDES.show_empty_days).toBe(true);

    const config = columnConfig({
      show_empty_days: false,
      column: { show_empty_days: true },
    });

    expect(toStoredConfig(config)).not.toHaveProperty('column');
  });

  it('keeps an override that opts out of a divergent column default', () => {
    const config = columnConfig({
      show_empty_days: false,
      column: { show_empty_days: false },
    });

    expect(toStoredConfig(config).column).toEqual({ show_empty_days: false });
  });

  it('drops a column floor of one, the default, which changes nothing', () => {
    const config = columnConfig({ ...PAGING, days_to_show: 5, column: { min_days_to_show: 1 } });

    expect(toStoredConfig(config)).not.toHaveProperty('column');
  });

  it('keeps a column floor of two, the default before v7, which now changes something', () => {
    const config = columnConfig({ ...PAGING, days_to_show: 5, column: { min_days_to_show: 2 } });

    expect(toStoredConfig(config).column).toEqual({ min_days_to_show: 2 });
  });

  it('keeps a column floor at days_to_show, which keeps every day', () => {
    const config = columnConfig({ ...PAGING, days_to_show: 3, column: { min_days_to_show: 3 } });

    expect(toStoredConfig(config).column).toEqual({ min_days_to_show: 3 });
  });

  /**
   * The runtime parses this with `parseFloat` and clamps the result, so `'3junk'` is a
   * floor of 3. Re-deriving the arithmetic with `Number()` would read it as `NaN`,
   * delete the line and silently change the rendered column count.
   */
  it('keeps a malformed floor the runtime still resolves to something', () => {
    const config = columnConfig({
      days_to_show: 5,
      column: { min_days_to_show: '3junk' as unknown as number },
    });

    expect(toStoredConfig(config).column).toEqual({ min_days_to_show: '3junk' });
  });

  it('keeps a column floor that differs from the default', () => {
    const config = columnConfig({ days_to_show: 5, column: { min_days_to_show: 3 } });

    expect(toStoredConfig(config).column).toEqual({ min_days_to_show: 3 });
  });

  /**
   * Resolution inside the block is presence-based, so a `null` here is a real
   * instruction to suppress week numbers in column layout even though the same value
   * at the top level means "unset".
   */
  it('keeps a null override, which is a value rather than an absence', () => {
    const config = columnConfig({
      show_week_numbers: 'iso',
      column: { show_week_numbers: null },
    });

    expect(toStoredConfig(config).column).toEqual({ show_week_numbers: null });
  });

  it('prunes the block when its last meaningful entry goes', () => {
    const config = columnConfig({ column: { min_day_width: 220 } });
    expect(toStoredConfig(config)).toHaveProperty('column');

    const reset = columnConfig({ column: { min_day_width: COLUMN_DEFAULTS.min_day_width } });
    expect(toStoredConfig(reset)).not.toHaveProperty('column');
  });

  it('never leaves an empty block behind', () => {
    expect(toStoredConfig(columnConfig({ column: {} }))).not.toHaveProperty('column');
    expect(stripColumnDefaults(columnConfig({ column: {} }))).toBeUndefined();
  });

  it('ignores an own property explicitly set to undefined', () => {
    const config = columnConfig({ column: { min_day_width: undefined } });

    expect(toStoredConfig(config)).not.toHaveProperty('column');
  });
});

describe('editor: dead keys are pruned, dormant keys are kept', () => {
  it('prunes every key the runtime removed in v3.0.0', () => {
    const config = buildConfig() as unknown as Record<string, unknown>;
    for (const dead of Object.keys(DEPRECATED_CONFIG_MAP)) {
      config[dead] = 'something';
    }

    const stored = toStoredConfig(config as unknown as Types.Config);

    for (const dead of Object.keys(DEPRECATED_CONFIG_MAP)) {
      expect(stored).not.toHaveProperty(dead);
    }
  });

  /**
   * The key has to be re-attached *after* `buildConfig`.
   *
   * `normalizeEntities` rebuilds every entity from an allowlist of known
   * fields, so a deprecated key handed to `buildConfig` is gone before
   * `toStoredConfig` is ever called. Asserting on that config proves only that
   * normalization dropped it — the assertion holds with the entity arm of
   * `pruneDeprecatedKeys` deleted, which is exactly the vacuum this test
   * existed to prevent. The editor is handed the stored YAML, not a normalized
   * config, so the key genuinely does reach `toStoredConfig` in production.
   */
  it('prunes the per-entity key the same cleanup removed', () => {
    const config = buildConfig({ entities: [{ entity: 'calendar.personal' }] });
    const entity = (config.entities as unknown as Array<Record<string, unknown>>)[0];
    entity.max_events_to_show = 3;

    expect(entity).toHaveProperty('max_events_to_show');

    const stored = toStoredConfig(config);
    const entities = stored.entities as Array<Record<string, unknown>>;

    expect(entities[0]).not.toHaveProperty('max_events_to_show');
    expect(entities[0].entity).toBe('calendar.personal');
  });

  /**
   * The opposite rule, and the reason the two are tested together. A column card
   * renders as a list on a narrow screen, so a list-only option is still live; and
   * switching a card to `view: list` must not destroy the column settings the user
   * would get back by switching again.
   */
  it('keeps the column block when the card is switched to the list view', () => {
    const config = buildConfig({ view: 'list', column: { min_day_width: 220 } });

    expect(toStoredConfig(config).column).toEqual({ min_day_width: 220 });
  });

  it('keeps a list-only option on a column card', () => {
    const config = columnConfig({ date_vertical_alignment: 'top' });

    expect(toStoredConfig(config).date_vertical_alignment).toBe('top');
  });

  it('keeps an unrecognized key inside the block rather than silently deleting it', () => {
    const config = columnConfig({
      column: { not_a_real_option: 'x' } as unknown as Types.ColumnOverrides,
    });

    expect(toStoredConfig(config).column).toEqual({ not_a_real_option: 'x' });
  });
});

describe('editor: start_date_offset survives being typed', () => {
  /**
   * The single most likely source of a shipped regression in this migration.
   *
   * The old editor deferred the write until blur, guarding on `event.type`, because an
   * intermediate value re-derives the mode and yanks the field out from under the
   * cursor. `ha-form` fires one event for the whole form and exposes no DOM event, so
   * that guard has no equivalent; the replacement holds the text and commits it only
   * once it parses.
   */
  function typeInto(config: Types.Config, pending: Record<string, string>, text: string) {
    const before = { ...config, ...deriveSyntheticData(config, pending) } as Record<
      string,
      unknown
    >;
    const after = { ...before, start_date_offset: text };

    return applyFormChange(config, before, after, pending);
  }

  it('recognizes a partial expression as not yet committable', () => {
    expect(isCommittableOffset('-')).toBe(false);
    expect(isCommittableOffset('')).toBe(false);
    expect(isCommittableOffset('+')).toBe(false);
    expect(isCommittableOffset('-7')).toBe(true);
    expect(isCommittableOffset('start_of_week+7')).toBe(true);
  });

  it('does not write an intermediate "-" to the config', () => {
    const config = buildConfig({ start_date: '-7' });

    const step = typeInto(config, {}, '-');

    expect(step.config.start_date).toBe('-7');
    expect(step.pending.start_date_offset).toBe('-');
  });

  it('keeps showing what the user typed rather than the last committed value', () => {
    const config = buildConfig({ start_date: '-7' });

    const step = typeInto(config, {}, '-');
    const data = deriveSyntheticData(step.config, step.pending);

    expect(data.start_date_offset).toBe('-');
  });

  it('leaves the field in place while the value is unparseable', () => {
    const config = buildConfig({ start_date: '-7' });

    const step = typeInto(config, {}, '-');
    const data = deriveSyntheticData(step.config, step.pending);

    // The mode is what decides whether the field is rendered at all. It is derived
    // from `start_date`, which the intermediate value never reached.
    expect(data.start_date_mode).toBe('offset');
  });

  it('commits on the keystroke that completes a valid expression', () => {
    const config = buildConfig({ start_date: '-7' });

    const partial = typeInto(config, {}, '-');
    const complete = typeInto(partial.config, partial.pending, '-3');

    expect(complete.config.start_date).toBe('-3');
    expect(complete.pending).not.toHaveProperty('start_date_offset');
  });

  it('survives clearing the field completely', () => {
    const config = buildConfig({ start_date: '-7' });

    const cleared = typeInto(config, {}, '');
    const data = deriveSyntheticData(cleared.config, cleared.pending);

    expect(cleared.config.start_date).toBe('-7');
    expect(data.start_date_offset).toBe('');
    expect(data.start_date_mode).toBe('offset');
  });

  it('discards held text when the mode is switched away and back', () => {
    const config = buildConfig({ start_date: '-7' });

    const partial = typeInto(config, {}, '-');
    expect(partial.pending.start_date_offset).toBe('-');

    // Switching mode abandons the keystrokes. Holding them would show '-' again on
    // return, masking the value the mode switch just stored.
    const before = { ...partial.config, ...deriveSyntheticData(partial.config, partial.pending) };
    const switched = applyFormChange(
      partial.config,
      before,
      { ...before, start_date_mode: 'fixed' },
      partial.pending,
    );

    expect(switched.pending).not.toHaveProperty('start_date_offset');
  });

  it('never lets a pending value reach the stored config', () => {
    const config = buildConfig({ start_date: '-7' });

    const step = typeInto(config, {}, '-');

    expect(toStoredConfig(step.config).start_date).toBe('-7');
  });
});

/**
 * The same defect as the per-calendar label, found by looking for its shape rather than
 * by waiting for it to be reported: a control whose *visibility* is derived from a value
 * the user can transiently empty.
 *
 * Two of the six candidates were live. `today_indicator_icon`, `today_indicator_custom`,
 * `fixed_height` and `maximum_height` were already held; `location_country_pattern`
 * stores `''` deliberately so its mode still reads *custom*; and the empty-day fields are
 * gated on a switch rather than on a value, so they cannot reach this state at all.
 *
 * Both fixes use a mechanism already in the file, one each: the date picker is held like
 * the two measurements, and the language box takes the `location_country_pattern` route
 * of letting `''` still count.
 */
describe('editor: a cleared field keeps its control', () => {
  /** Applies one field's change through the real diff, as the chassis does. */
  function clear(config: Types.Config, field: string, pending: Record<string, string> = {}) {
    const before = { ...config, ...deriveSyntheticData(config, pending) } as Record<
      string,
      unknown
    >;

    return applyFormChange(config, before, { ...before, [field]: '' }, pending);
  }

  /**
   * The mode reads whether `start_date` is set, so writing `undefined` on an emptied
   * picker removed the key, re-derived the mode as *default* and took the picker away —
   * which is the reported label bug with a date in it.
   */
  it('holds an emptied fixed start date instead of dropping the picker', () => {
    const config = buildConfig({ start_date: '2026-01-01' });
    expect(startDateMode(config)).toBe('fixed');

    const step = clear(config, 'start_date_fixed');

    expect(startDateMode(step.config), 'the picker survived').toBe('fixed');
    expect(step.config.start_date, 'and the date it had is not lost').toBe('2026-01-01');
    expect(step.pending.start_date_fixed, 'the empty box is what is shown').toBe('');

    // And the next date typed commits and releases the held text.
    const before = { ...step.config, ...deriveSyntheticData(step.config, step.pending) };
    const retyped = applyFormChange(
      step.config,
      before,
      { ...before, start_date_fixed: '2026-02-02' },
      step.pending,
    );

    expect(retyped.config.start_date).toBe('2026-02-02');
    expect(retyped.pending).not.toHaveProperty('start_date_fixed');
  });

  it('names a language the card speaks in one dropdown, and Home Assistant’s otherwise', () => {
    expect(languageMode(buildConfig({ language: 'de' }))).toBe('de');
    // Any case, as the card reads it.
    expect(languageMode(buildConfig({ language: 'en-GB' }))).toBe('en-gb');
    // The card follows Home Assistant for a code it does not speak, and so does the dropdown.
    expect(languageMode(buildConfig({ language: 'xx' }))).toBe('system');
    expect(languageMode(buildConfig({ language: '' }))).toBe('system');
    expect(languageMode(buildConfig())).toBe('system');
  });

  it('still returns the language to the system when the dropdown says so', () => {
    const config = buildConfig({ language: 'de' });
    const before = { ...config, ...deriveSyntheticData(config) };
    const switched = applyFormChange(config, before, { ...before, language_mode: 'system' }, {});

    expect(languageMode(switched.config)).toBe('system');
    expect(switched.config).not.toHaveProperty('language');
  });
});

describe('editor: the column block as the form shows it', () => {
  /**
   * `DEFAULT_CONFIG.column` is `undefined` by design, so nothing merges defaults into
   * the block the way `setConfig` does for top-level options. Without projecting them
   * every density control renders blank while the card is quietly using 140px.
   */
  it('shows the effective value of an option the user has not set', () => {
    const block = columnFormBlock(columnConfig(PAGING));

    expect(block).toEqual({
      day_header_gap: '8px',
      day_header_separator_width: '0px',
      day_header_separator_color: 'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',
      min_day_width: 140,
      min_days_fallback: 'list',
      min_days_to_show: 1,
      arrange: 'strip',
    });
  });

  it('resolves the dynamic default of the column floor', () => {
    expect(columnFormBlock(columnConfig({ ...PAGING, days_to_show: 5 })).min_days_to_show).toBe(1);
    expect(columnFormBlock(columnConfig({ days_to_show: 5 })).min_days_to_show).toBe(5);
    expect(columnFormBlock(columnConfig({ days_to_show: 1 })).min_days_to_show).toBe(1);
    expect(
      columnFormBlock(columnConfig({ days_to_show: 5, column: { min_days_fallback: 'cramp' } }))
        .min_days_to_show,
    ).toBe(5);
  });

  it('lets a configured override win over the projected default', () => {
    const block = columnFormBlock(columnConfig({ column: { min_day_width: 220 } }));

    expect(block.min_day_width).toBe(220);
  });

  /**
   * The projection is only safe because the write path strips it again. If it were
   * not, merely opening the editor would persist the whole default block.
   */
  it('is stripped straight back out again on the way to storage', () => {
    const config = columnConfig();
    const withProjection = { ...config, column: columnFormBlock(config) } as Types.Config;

    expect(toStoredConfig(withProjection)).not.toHaveProperty('column');
  });
});

describe('editor: the grid block as the form shows it', () => {
  it('shows the effective value of an option the user has not set', () => {
    // An hour nobody sized fits a card with a height, and is 48px in one that grows with its hours.
    expect(timeGridFormBlock(gridConfig()).hour_height).toBeUndefined();
    const block = timeGridFormBlock({ ...gridConfig(), card_height: 'auto' });

    expect(block).toEqual({
      start: 'days',
      modes: ['day', 'days'],
      lanes_switch: true,
      min_day_width: 100,
      min_days_to_show: 1,
      min_days_fallback: 'list',
      start_time: '07:00',
      end_time: '22:00',
      scroll: 'auto',
      next_day_at: 'midnight',
      slot_minutes: 60,
      weekend_background_color: 'color-mix(in srgb, var(--primary-text-color) 4%, transparent)',
      today_background_color: 'transparent',
      hour_height: '48px',
      show_now_line: true,
      max_simultaneous_events: 3,
      overlap_layout: 'cascade',
      lane_headers: 'auto',
      allday_band_max_rows: 3,
      axis_width: 'max-content',
      show_axis_labels: true,
      axis_label_minutes: 60,
      day_header_gap: '8px',
      // `1px` here against column's `0px` above, because the option draws a different
      // thing in each view: an optional per-day rule inside a column header, and the one
      // rule between the date row and the all-day band in grid — a rule the grid has
      // always drawn, and which used to come out of `day_separator_*`.
      day_header_separator_width: '1px',
      day_header_separator_color: 'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',
      hour_line_width: '1px',
      hour_line_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
      allday_band_line_width: '2px',
      allday_band_line_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
    });
  });

  it('lets a configured grid density override win over the projected default', () => {
    const block = timeGridFormBlock(gridConfig({ time_grid: { min_day_width: 120 } }));

    expect(block.min_day_width).toBe(120);
  });

  it('is stripped straight back out again on the way to storage', () => {
    // Of a height somebody chose: in the card's own, a written hour is one even where it is the default.
    const config = gridConfig({ card_height: 'auto' });
    const withProjection = { ...config, time_grid: timeGridFormBlock(config) } as Types.Config;

    expect(stripTimeGridDefaults(withProjection)).toBeUndefined();
    expect(toStoredConfig(withProjection)).not.toHaveProperty('time_grid');
  });

  it('keeps a grid density value that differs from its default', () => {
    const stored = toStoredConfig(gridConfig({ time_grid: { min_day_width: 120 } }));

    expect(stored.time_grid).toEqual({ min_day_width: 120 });
  });

  it('stores legacy string grid slots as the numeric type the card declares', () => {
    // Deliberately not `'60'`: that is the shipped default, so the projection strips it
    // and the test would pass on a code path that never coerced anything.
    const stored = toStoredConfig(
      gridConfig({ time_grid: { slot_minutes: '30' as unknown as Types.TimeGridSlotMinutes } }),
    );

    expect(stored.time_grid).toEqual({ slot_minutes: 30 });
  });
});

describe('editor: synthetic height mode', () => {
  function change(config: Types.Config, value: string) {
    const before = { ...config, ...deriveSyntheticData(config) } as Record<string, unknown>;
    return applyFormChange(config, before, { ...before, height_mode: value }, {});
  }

  it('derives the mode from which height key is set', () => {
    expect(deriveSyntheticData(buildConfig()).height_mode).toBe('default');
    // A line somebody wrote, or the upgrade of an older card did.
    expect(deriveSyntheticData(buildConfig({ card_height: 'auto' })).height_mode).toBe('auto');
    expect(deriveSyntheticData(buildConfig({ card_height: '400px' })).height_mode).toBe('fixed');
    expect(deriveSyntheticData(buildConfig({ card_max_height: '400px' })).height_mode).toBe(
      'maximum',
    );
  });

  it('clears both height keys when switching back to automatic', () => {
    for (const written of [{ card_height: '400px' }, { card_height: 'auto' }]) {
      const stored = toStoredConfig(change(buildConfig(written), 'default').config);
      expect(stored).not.toHaveProperty('card_height');
      expect(stored).not.toHaveProperty('card_max_height');
    }
  });

  it('writes `auto` where Fit content is picked, and keeps it under a cap', () => {
    const fitted = change(buildConfig({ card_max_height: '400px' }), 'auto').config;
    expect(toStoredConfig(fitted)).toMatchObject({ card_height: 'auto' });
    expect(toStoredConfig(fitted)).not.toHaveProperty('card_max_height');
    expect(toStoredConfig(change(fitted, 'maximum').config)).toMatchObject({
      card_height: 'auto',
      card_max_height: '300px',
    });
  });

  it('carries a measurement across a mode switch rather than discarding it', () => {
    const config = buildConfig({ card_height: '400px' });

    const viaAuto = change(config, 'auto');
    const back = change(viaAuto.config, 'fixed');

    // The value is gone, so the mode switch seeds a usable one instead of an empty
    // field that renders as a zero-height card.
    expect(back.config.card_height).toBe('300px');
  });

  it('keeps the two height keys mutually exclusive', () => {
    const config = buildConfig({ card_height: '400px' });

    const maximum = change(config, 'maximum');

    // The measurement is not carried across, matching the editor that ships: a fixed
    // height and a maximum height are different claims about the card, and reusing
    // one as the other would silently change what a switch does.
    expect(maximum.config.card_height).toBeUndefined();
    expect(maximum.config.card_max_height).toBe('300px');
  });
});

describe('editor: change detection', () => {
  it('names only the keys that moved', () => {
    expect(changedKeys({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual(['b']);
  });

  it('sees a key being added and a key being removed', () => {
    expect(changedKeys({ a: 1 }, { a: 1, b: 2 })).toEqual(['b']);
    expect(changedKeys({ a: 1, b: 2 }, { a: 1 })).toEqual(['b']);
  });

  it('compares nested blocks structurally, not by identity', () => {
    expect(changedKeys({ column: { x: 1 } }, { column: { x: 1 } })).toEqual([]);
    expect(changedKeys({ column: { x: 1 } }, { column: { x: 2 } })).toEqual(['column']);
  });

  /**
   * Walking `SYNTHETIC_FIELDS` to assert something about each entry cannot notice a
   * deleted entry — the loop simply runs one fewer time. Deleting `maximum_height`
   * left the whole suite green even though the field then stopped deriving its value,
   * silently discarded every edit, and wrote its own name into the stored YAML. Pin
   * the membership instead, so both a removal and an unreviewed addition fail here.
   */
  it('holds the exact set of synthetic keys', () => {
    expect(Object.keys(SYNTHETIC_FIELDS).sort()).toEqual([
      'accent_color_mode',
      'accent_event_text',
      'allday_badge_color_mode',
      'allday_badge_position',
      'countdown_once_per_day',
      'day_line_mode',
      'filter_duplicates_mode',
      'fixed_height',
      'height_mode',
      'language_mode',
      'location_country_mode',
      'location_country_pattern',
      'maximum_height',
      'narrow_fit',
      'next_day_mode',
      'next_day_time',
      'secondary_calendar_mode',
      'start_date_fixed',
      'start_date_mode',
      'start_date_offset',
      'starting_layout',
      'time_format',
      'today_indicator_custom',
      'today_indicator_icon',
      'today_indicator_style',
      'week_number_mode',
    ]);
  });

  it('recognizes every synthetic key it must keep out of the config', () => {
    for (const key of ['height_mode', 'start_date_mode', 'start_date_fixed', 'start_date_offset']) {
      expect(isSyntheticKey(key)).toBe(true);
    }
    expect(isSyntheticKey('days_to_show')).toBe(false);
  });

  it('writes an ordinary key straight through', () => {
    const config = buildConfig();
    const before = { ...config, ...deriveSyntheticData(config) } as Record<string, unknown>;

    const applied = applyFormChange(config, before, { ...before, days_to_show: 9 }, {});

    expect(applied.config.days_to_show).toBe(9);
  });

  it('edits the column block through the form without touching anything else', () => {
    const config = columnConfig({ days_to_show: 5 });
    const before = { ...config, ...deriveSyntheticData(config) } as Record<string, unknown>;

    const applied = applyFormChange(
      config,
      before,
      { ...before, column: { min_day_width: 200 } },
      {},
    );

    const stored = toStoredConfig(applied.config);

    // `entities` is passed through as-is, so it arrives in the normalized object form
    // `setConfig` produced rather than as the bare string the user wrote. That is the
    // shipped behavior and the per-entity widget owns narrowing it; asserted here so
    // that it is a recorded fact rather than a surprise when that widget lands.
    expect(Object.keys(stored).sort()).toEqual(['column', 'days_to_show', 'entities', 'view']);
    expect(stored.column).toEqual({ min_day_width: 200 });
    expect(stored.view).toBe('column');
    expect(stored.days_to_show).toBe(5);
  });
});

describe('editor: applicability', () => {
  it('says nothing about an option that applies everywhere', () => {
    expect(applicabilityNote('en', 'day_spacing', 'column')).toBeUndefined();
    expect(applicabilityNote('en', 'day_spacing', 'list')).toBeUndefined();
  });

  it('says nothing about a list-only option on a list card', () => {
    expect(applicabilityNote('en', 'date_vertical_alignment', 'list')).toBeUndefined();
  });

  it('states what a list-only option applies to on a column card', () => {
    const note = applicabilityNote('en', 'date_vertical_alignment', 'column');

    expect(note).toBeDefined();
    // Framed as what it does affect. Both layouts are live for one card, so calling
    // it inert would be inaccurate as well as unhelpful.
    expect(note).toMatch(/list layout/i);
    expect(note).not.toMatch(/no effect|does nothing|inert/i);
  });

  it('covers every key in VIEW_SCOPE with a note', () => {
    for (const key of Object.keys(VIEW_SCOPE)) {
      const scope = VIEW_SCOPE[key];
      const absent = VIEWS.find((view) => !scope.has(view));

      expect(absent, `${key} is scoped to every view, so it should not be listed`).toBeDefined();
      expect(applicabilityNote('en', key, absent!), `no note for ${key}`).toBeDefined();
    }
  });

  it('lists exactly the options that are inert in some view', () => {
    // The test above only walks whatever keys the table happens to contain, so deleting an
    // entry satisfies it trivially: the option silently becomes "applies everywhere", the
    // editor stops warning that it does nothing, and every gate stays green. Two of these
    // five entries could be removed that way without a single test noticing. Pinning the
    // membership means an option can neither lose its scope by accident nor gain one
    // without someone stating, here, which views it is inert in and why.
    expect(
      Object.fromEntries(
        Object.entries(VIEW_SCOPE).map(([key, views]) => [key, [...views].sort()]),
      ),
    ).toEqual({
      // Column view draws the indicator inline and never reads a position.
      today_indicator_position: ['list'],
      // Column view stacks the date above its events, so there is nothing to align against.
      date_vertical_alignment: ['list'],
      // `viewAppliesCompactLimits` is false for column view, so none of the compact
      // limiting runs there at all.
      compact_events_to_show: ['list'],
      compact_days_to_show: ['list'],
      compact_events_complete_days: ['list'],
      // The compact card's own height, which only a List card that can fold has.
      compact_card_height: ['list'],
      compact_card_max_height: ['list'],
      // Column and grid view keep time running forward, left to right and down the hours;
      // `groupEventsByDay` reads it only where `appliesToView` says list.
      event_order: ['list'],
      // Column and grid view draw their days whatever their events, so leaving rows out
      // would leave holes rather than continue a list.
      skip_first_events: ['list'],
      // A column's or grid's month rule is a vertical line in a gutter, with no room for words,
      // and the Month layout draws no month separator at all.
      month_separator_label: ['list'],
      // Agenda's, whose two views store it in their blocks.
      week_separator_label: ['column', 'list'],
      month_separator_label_color: ['list'],
      month_separator_label_font_size: ['list'],
      // A month sizes its whole card with the heights in its own block, so the events area's
      // shared height and cap have nothing to size there.
      height: ['column', 'grid', 'list'],
      max_height: ['column', 'grid', 'list'],
      // A month always draws its six weeks, every day of them: no day count, and no empty day
      // to hide or keep.
      days_to_show: ['column', 'grid', 'list'],
      show_empty_days: ['column', 'grid', 'list'],
      show_empty_today: ['column', 'grid', 'list'],
      // A month rules its days with hairlines of its own and its day list holds one day, so
      // there is no space or rule between days, weeks or months to set.
      day_spacing: ['column', 'grid', 'list'],
      day_separator_width: ['column', 'grid', 'list'],
      day_separator_color: ['column', 'grid', 'list'],
      week_separator_width: ['column', 'grid', 'list'],
      week_separator_color: ['column', 'grid', 'list'],
      month_separator_width: ['column', 'grid', 'list'],
      month_separator_color: ['column', 'grid', 'list'],
      // A month's week numbers are plain text, with no background.
      week_number_background_color: ['column', 'grid', 'list'],
      // A month sets its dates at one scale on every day.
      today_date_scale: ['column', 'grid', 'list'],
      past_date_scale: ['column', 'grid', 'list'],
      // A month marks today with the tile and draws none of the indicators this sizes.
      today_indicator_size: ['column', 'grid', 'list'],
      // A month names its weekdays once, over their columns, so no weekday is today's.
      today_weekday_color: ['column', 'grid', 'list'],
      // Grid's card-level value is inert: all-day spans become one banner, and timed
      // events are segmented by the renderer instead of by the upstream list splitter. Month
      // takes Grid's coverage, and its day list splits every multi-day event across its days.
      split_multiday_events: ['column', 'list'],
      // Only grid has an all-day band above an hour axis for a timed event to move into, and
      // month draws such an event as a bar across its days in the same way.
      multiday_banners: ['grid', 'month'],
      // Every layout but the month gives each lane a fixed place; a month's day is a few lines
      // tall. A width decides List's lanes and Grid's slices, and Columns' lanes are rows. Only
      // List falls back from its lanes.
      lanes: ['column', 'grid', 'list'],
      // The line between two lanes: List's columns and Columns' rows; Grid's slices draw none.
      lane_separator_width: ['column', 'list'],
      lane_separator_color: ['column', 'list'],
      min_lane_width: ['grid', 'list'],
      lanes_fallback: ['list'],
      // Day Cards and Grid stand their days side by side and turn to the next.
      scroll: ['grid', 'list', 'month'],
      // The line through a day's items: a grid's events sit on its hours and a month's in its
      // cells, with no run of rows to join.
      day_line: ['column', 'list'],
      // Grid marks the present with its now line; `gridTimedEventContentParts` clears the
      // label whatever the option resolves to. Month's day list draws List's rows, which
      // carry it.
      show_now_indicator: ['column', 'list', 'month'],
      // Grid discards empty-day rows, and a month has no empty day to fill.
      empty_day_text: ['column', 'list'],
      empty_day_color: ['column', 'list'],
      // Grid's banner renderer emits the summary and drops every other content part, so
      // the five options deciding what an all-day row carries are computed and discarded.
      // Month's day list draws a row's time and location, and so the row's padding and its
      // links below; it splits every multi-day event across its days, so it draws no multi-day
      // time row, and a bar's length follows show_duration alone.
      show_single_allday_time: ['column', 'list', 'month'],
      show_time_left: ['column', 'grid', 'list'],
      show_multiday_allday_time: ['column', 'list'],
      show_location_allday: ['column', 'list', 'month'],
      // A month keeps its description, countdown, progress bar, badge, line limits and the
      // icons' alignment at their shipped values (`MONTH_PINNED`): its rows draw a title, a
      // time, a location and a forecast, and leave the rest to the event's details.
      show_description_allday: ['column', 'list'],
      show_countdown_allday: ['column', 'list'],
      allday_badge: ['column', 'list'],
      allday_badge_style: ['column', 'list'],
      allday_badge_color: ['column', 'list'],
      show_description: ['column', 'grid', 'list'],
      description_font_size: ['column', 'grid', 'list'],
      description_color: ['column', 'grid', 'list'],
      description_icon_size: ['column', 'grid', 'list'],
      description_max_lines: ['column', 'grid', 'list'],
      show_countdown: ['column', 'grid', 'list'],
      countdown_max_days: ['column', 'grid', 'list'],
      countdown_exact_days: ['column', 'grid', 'list'],
      show_progress_bar: ['column', 'grid', 'list'],
      progress_bar_color: ['column', 'grid', 'list'],
      progress_bar_height: ['column', 'grid', 'list'],
      progress_bar_width: ['column', 'grid', 'list'],
      title_max_lines: ['column', 'grid', 'list'],
      location_max_lines: ['column', 'grid', 'list'],
      event_icon_vertical_alignment: ['column', 'grid', 'list'],
      // A month draws no clock beside a time.
      time_icon_size: ['column', 'grid', 'list'],
      // A grid block fits its own rows and has no title row for the time to join; its
      // renderer never passes the placement to the leaf. A month's day list puts every time
      // beside its title, whatever the option says.
      time_position: ['column', 'list'],
      // `.event` is emitted in grid, so the padding rule looks like it applies. It is
      // overridden 1800 lines later by `.grid-event` and `.grid-banner` at equal
      // specificity, and every grid node carrying `.event` carries one of those.
      event_spacing: ['column', 'list', 'month'],
      // A grid block is placed by its time and kept apart by the grid's own layout; only
      // the list, column and month renderers emit the class that draws the gap, a month's
      // between the rows of its day list.
      event_gap: ['column', 'list', 'month'],
      // Grid blockifies the plain time span and resets the properties the folded-countdown
      // span reads, so neither clamp path acts there; a month keeps it at its shipped value.
      time_max_lines: ['column', 'list'],
      // Grid draws its blocks' words for the eye only, behind an accessible name of its own,
      // so it draws no links in them.
      open_links: ['column', 'list', 'month'],
    });

    expect(
      Object.fromEntries(
        Object.entries(ENTITY_VIEW_SCOPE).map(([key, views]) => [key, [...views].sort()]),
      ),
    ).toEqual({
      // A calendar's lane has no card-level namesake: only a layout drawing lanes reads it.
      lane: ['column', 'grid', 'list'],
      // Only Month and Year shade a day.
      day_tint: ['month', 'year'],
      // Year's Dates counts down as each calendar says (`year-calendar-options.test.ts`).
      show_countdown: ['column', 'grid', 'list', 'year'],
      show_countdown_allday: ['column', 'list', 'year'],
      countdown_max_days: ['column', 'grid', 'list', 'year'],
      countdown_exact_days: ['column', 'grid', 'list', 'year'],
    });

    // The table wins outright where it has an entry, and with none a per-calendar option must
    // resolve to the card-level scope — `toBe` rather than `toEqual` both times, because
    // `entityScopeFor` promises one table or the other rather than an equal-looking third set.
    expect(entityScopeFor('lane')).toBe(ENTITY_VIEW_SCOPE.lane);
    expect(entityScopeFor('split_multiday_events')).toBe(VIEW_SCOPE.split_multiday_events);
  });

  it('prefixes the option helper rather than replacing it', () => {
    const helper = computeHelper('en', 'column', {
      name: 'compact_days_to_show',
      selector: { boolean: {} },
    });

    expect(helper).toMatch(/list layout/i);
  });

  it('agrees with appliesToView', () => {
    expect(appliesToView('date_vertical_alignment', 'list')).toBe(true);
    expect(appliesToView('date_vertical_alignment', 'column')).toBe(false);
    expect(appliesToView('day_spacing', 'column')).toBe(true);
  });
});

describe('editor: labels', () => {
  it('resolves a label from the editor string table', () => {
    expect(computeLabel('en', { name: 'day_spacing', selector: { text: {} } })).toBe('Day Spacing');
  });

  it('qualifies a label with the group it sits in', () => {
    const label = computeLabel('en', { name: 'min_day_width', selector: { text: {} } }, ['column']);

    expect(label).toBe('Minimum Day Width');
  });

  /**
   * Home Assistant threads the group path through as `{ path }`, not as a bare array —
   * `ha-form-expandable` builds `{ ...options, path: [...] }` as it descends. The
   * chassis unwraps it; spreading the object instead would throw on every nested
   * group, which is silent until someone opens one.
   */
  it('unwraps the descent options Home Assistant actually passes', () => {
    const options: { path?: string[] } = { path: ['column'] };

    expect(
      computeLabel('en', { name: 'min_day_width', selector: { text: {} } }, options.path),
    ).toBe('Minimum Day Width');
  });

  it('falls back to a readable form rather than a raw key', () => {
    expect(computeLabel('en', { name: 'not_a_real_option', selector: { text: {} } })).toBe(
      'Not a real option',
    );
  });

  it('gives every field in the Layout panel a label that is not its own key', () => {
    const ctx = { view: 'column' as const, config: columnConfig(), language: 'en' };

    for (const { node, path } of walkSchema(buildLayoutSchema(ctx))) {
      if ('schema' in node || node.name === '') continue;

      const label = computeLabel('en', node, path);
      expect(label, `${node.name} has no label`).not.toBe(node.name);
    }
  });

  /**
   * No field may inherit its group's label.
   *
   * `translate` split a dotted key into exactly two segments, so a group-qualified key
   * such as `editor.time.show_end_time` matched on its `editor.time` prefix — a string —
   * and returned it. Every field inside the `time` group rendered as "Time", with the
   * group's helper text under it, and the same collapse hit `location`, `description`,
   * `event` and `date`. It reached a live editor because nothing asserted on what
   * resolution *returns*: the i18n gate proves each string exists, and the test above
   * only proves a label is not the raw key. "Time" is neither missing nor a raw key.
   *
   * This is the invariant that fails when a qualified lookup silently answers with its
   * parent, whatever the mechanism, so it does not need updating if the resolution chain
   * changes again.
   */
  it('never resolves a field to the label of the group holding it', () => {
    for (const panel of PANELS) {
      for (const view of ['list', 'column'] as const) {
        const config = buildConfig({ view }) as Types.Config;
        const schema = panel.build({ view, config, language: 'en' });
        const groupTitles = new Map<string, string>();

        for (const { node, path } of walkSchema(schema)) {
          if ('schema' in node) {
            if (node.name !== '') {
              groupTitles.set([...path, node.name].join('.'), computeLabel('en', node, path));
            }
            continue;
          }
          if (node.name === '' || path.length === 0) continue;

          const groupTitle = groupTitles.get(path.join('.'));
          if (groupTitle === undefined) continue;

          expect(
            computeLabel('en', node, path),
            `${panel.id}/${path.join('.')}/${node.name} inherited its group's label in ${view} view`,
          ).not.toBe(groupTitle);
        }
      }
    }
  });
});

describe('editor: displayed view and the Layout panel', () => {
  const ctx = (config: Types.Config) => ({
    view: config.view,
    config,
    language: 'en',
  });

  /** What Starting Layout offers. */
  const viewOptions = (): ReadonlyArray<SelectOption> => startOptions('en', false);

  function names(config: Types.Config): string[] {
    return [...walkSchema(buildLayoutSchema(ctx(config)))]
      .map(({ node }) => node.name)
      .filter((name) => name !== '');
  }

  it('has no start among a layout’s own settings', () => {
    expect(names(buildConfig())).not.toContain('view');
    expect(names(buildConfig())).not.toContain('starting_layout');
  });

  it('offers only the views the card can actually render', () => {
    expect(viewOptions().map((option) => option.value)).toEqual([
      ...new Set(DRAWN_VIEWS.map(switcherLayout)),
    ]);
  });

  /**
   * `grid` was a reserved name until v5 implemented it. The test above already pins the
   * picker to `VIEWS`, so this one exists for the direction that rule cannot express:
   * a view is offered because the card renders it, not merely because the union names
   * it. Registering a value in `Types.EffectiveView` without a renderer would satisfy
   * the equality above and still write a configuration the card cannot load.
   */
  it('offers grid, which the card now renders', () => {
    expect(viewOptions().map((option) => option.value)).toContain('grid');
    expect(VIEWS).toContain('grid');
  });

  it('switches into grid without storing unselected defaults', () => {
    const config = buildConfig({ view: 'list' });
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, view: 'grid' }, {});

    expect(applied.config.time_grid).toBeUndefined();
    expect(toStoredConfig(applied.config)).toEqual({
      entities: [{ entity: 'calendar.personal' }],
      view: 'grid',
    });
  });

  it('resolves the past-event Grid default without storing it', () => {
    const config = buildConfig({ view: 'list' });
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, view: 'grid' }, {});

    expect(applied.config.time_grid?.show_past_events).toBeUndefined();
    expect(resolveEffectiveConfig(applied.config, 'grid').show_past_events).toBe(true);
  });

  it('does not seed over a grid value the user already stored', () => {
    const config = buildConfig({
      view: 'column',
      time_grid: { day_separator_width: '0px' },
    });
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, view: 'grid' }, {});

    expect(applied.config.time_grid).toEqual({
      day_separator_width: '0px',
    });
    expect(toStoredConfig(applied.config)).toMatchObject({
      view: 'grid',
      time_grid: { day_separator_width: '0px' },
    });
  });

  it('does not seed without a transition into grid', () => {
    const config = buildConfig({ view: 'grid' });
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, days_to_show: 5 }, {});

    expect(applied.config.time_grid).toBeUndefined();
    expect(applied.config.days_to_show).toBe(5);
  });

  it('keeps an explicit grid day-rule value ahead of the divergent default', () => {
    const config = gridConfig({
      day_separator_width: '3px',
      time_grid: { day_separator_width: '0px' },
    });

    expect(resolveEffectiveConfig(config, 'grid').day_separator_width).toBe('0px');
  });

  it('offers numeric grid slot values so the selected value matches storage', () => {
    const nodes = [...walkSchema(buildLayoutSchema(ctx(buildConfig({ view: 'grid' }))))];
    const slot = nodes.find(({ node }) => node.name === 'slot_minutes')?.node;
    const options =
      (slot as { selector?: { select?: { options?: ReadonlyArray<SelectOption> } } })?.selector
        ?.select?.options ?? [];

    // The editor seeds this control from the resolved grid default, which is the number
    // 60. String option values cannot match that selection and then write `"60"` back into
    // a field whose config type is the numeric `Types.TimeGridSlotMinutes` union.
    expect(options.map((option) => option.value)).toEqual([15, 20, 30, 60]);
  });

  it('offers numeric grid label cadences beside the gutter they widen', () => {
    const nodes = [...walkSchema(buildLayoutSchema(ctx(buildConfig({ view: 'grid' }))))];
    const cadence = nodes.find(({ node }) => node.name === 'axis_label_minutes')?.node;
    const options =
      (cadence as { selector?: { select?: { options?: ReadonlyArray<SelectOption> } } })?.selector
        ?.select?.options ?? [];

    // Numeric for the same reason `slot_minutes` is: the control is seeded from the
    // resolved default, which is the number 60.
    expect(options.map((option) => option.value)).toEqual([30, 60, 120, 180]);

    // 🚨 And the order of the three gutter controls is pinned, because it is a decision
    // rather than an accident. `axis_label_minutes` qualifies `show_axis_labels` and is
    // moot without it, so it must follow the switch — a cadence read before the control
    // that turns labeling off is half an answer. Nothing else notices this: reordering
    // the row leaves the whole suite and every gate green, which is exactly why it is
    // asserted here rather than left to a comment.
    const gutter = nodes
      .map(({ node }) => node.name)
      .filter(
        (name) =>
          name === 'axis_width' || name === 'show_axis_labels' || name === 'axis_label_minutes',
      );

    expect(gutter).toEqual(['axis_width', 'show_axis_labels', 'axis_label_minutes']);
  });

  it('illustrates every choice', () => {
    for (const option of viewOptions()) {
      expect(option.image).toMatch(/^data:image\/svg\+xml,/);
    }
  });

  /**
   * Pinned by value, as a whole ordered set. The test above walks `viewOptions()` and so
   * cannot notice one leaving it — the `Object.keys` trap `AGENTS.md` records — and the
   * one two above pins the option *values*, which are the config vocabulary rather than
   * the words on the row. Nothing else asserts what a user reads.
   *
   * Built through `startOptions` rather than read out of `strings.ts`, so a
   * lookup wired to the wrong key fails here too: the fallback is `humanize(view)`, which
   * yields `Todos` — not `To-do` — for the To-dos view.
   */
  it('labels the choices Agenda, Grid, Month, Year and To-do', () => {
    expect(startOptions('en', true).map((option) => option.label)).toEqual([
      'Agenda',
      'Grid',
      'Month',
      'Year',
      'To-do',
    ]);
  });

  /**
   * The row deliberately disagrees with Home Assistant's card-picker entry, which stays
   * "Time Grid" — the reasoning is on `SUGGESTION_TIME_GRID_LABEL` in `config.ts`. Pinned
   * from both sides so the split stays a decision somebody has to revisit rather than
   * drift somebody has to notice, and so the descriptive word the row gave up is still
   * carried somewhere the user meets it.
   */
  it('drops the word the card picker keeps, and leaves it in the description', () => {
    expect(EDITOR_STRINGS['view.option.grid.label']).toBe('Grid');
    expect(EDITOR_STRINGS['view.option.grid.description']).toContain('hour axis');
  });

  it('shows the column density group only for a view that has one', () => {
    expect(names(columnConfig())).toContain('min_day_width');
    expect(names(buildConfig({ view: 'list' }))).not.toContain('min_day_width');
  });

  it('builds Month’s own options in its block', () => {
    const own = (config: Types.Config) =>
      [...walkSchema(buildLayoutSchema(ctx(config)))]
        .filter(({ node, dataPath }) => 'selector' in node && dataPath[0] === 'month')
        .map(({ node }) => node.name);

    // In every mode: viewers can pick another than the one it opens in.
    for (const month of [{}, { start: 'week' }, { start: 'day_list' }] as const) {
      expect(own(buildConfig({ view: 'month', month }))).toEqual([
        'narrow_card_height',
        'narrow_card_max_height',
        'min_day_width',
        'start',
        'modes',
        'weeks',
        'weekend_background_color',
        'today_background_color',
        'cell_event_font_size',
        'cell_time_font_size',
      ]);
    }
    // Month's, and nobody else's: the block is read only where Month is the view.
    expect(own(buildConfig({ view: 'grid', month: { min_day_width: 90 } }))).toEqual([]);
  });

  it('nests the density options under the block they are stored in', () => {
    const found = [...walkSchema(buildLayoutSchema(ctx(columnConfig())))].find(
      ({ node }) => node.name === 'min_day_width',
    );

    expect(found?.dataPath).toEqual(['column']);
  });

  it('bounds the column floor a day short of the number of days shown', () => {
    const found = [...walkSchema(buildLayoutSchema(ctx(columnConfig({ days_to_show: 5 }))))].find(
      ({ node }) => node.name === 'min_days_to_show',
    );

    const node = found?.node;
    if (!node || !('selector' in node) || !('number' in node.selector)) {
      throw new Error('min_days_to_show is expected to be a number selector');
    }
    // Down To at the day count would shed nothing, which reads as Show a List and takes the
    // field away while it is being edited.
    expect(node.selector.number?.max).toBe(4);
  });

  it('shows the height field the chosen mode calls for, and only that one', () => {
    // The two measurements are bound to synthetic fields rather than to `card_height` and
    // `card_max_height`, so that clearing one to retype it does not delete the value and
    // take the field with it. See the typing tests below.
    expect(names(buildConfig({ card_height: '400px' }))).toContain('fixed_height');
    expect(names(buildConfig({ card_height: '400px' }))).not.toContain('maximum_height');
    expect(names(buildConfig({ card_max_height: '400px' }))).toContain('maximum_height');
    expect(names(buildConfig())).not.toContain('fixed_height');
  });
});

describe('editor: the width table', () => {
  const ctx = (config: Types.Config) => ({ view: config.view, config, language: 'en' });

  it('describes one band per column count, plus the fallback', () => {
    const config = columnConfig({ days_to_show: 3, column: { min_days_to_show: 1 } });

    // Three column counts (3, 2, 1) and one row for what happens below the last.
    expect(widthTableRows(ctx(config))).toHaveLength(4);
  });

  it('describes the default floor of one, then the list, where the card pages', () => {
    const rows = widthTableRows(ctx(columnConfig({ ...PAGING, days_to_show: 3 })));

    expect(rows.map((row) => row.layout)).toEqual([
      '3 columns',
      '2 columns',
      '1 column',
      'as a list',
    ]);
  });

  it('describes every day, then the list, where nothing pages', () => {
    const rows = widthTableRows(ctx(columnConfig({ days_to_show: 3 })));

    expect(rows.map((row) => row.layout)).toEqual(['3 columns', 'as a list']);
  });

  it('reduces to one band and a fallback where every day is kept', () => {
    const config = columnConfig({ days_to_show: 3, column: { min_days_to_show: 3 } });
    const rows = widthTableRows(ctx(config));

    expect(rows).toHaveLength(2);
    expect(rows[1].layout).toBe('as a list');
  });

  /**
   * The figures come from the same arithmetic the renderer uses, so the table cannot
   * describe a card the code would not produce. At defaults that is
   * `140 x 3 + 32 + 2 x 10 = 472`, entered at 472 + 16 of hysteresis.
   */
  it('agrees with the thresholds the renderer computes', () => {
    const config = columnConfig({ days_to_show: 3 });
    const bands = describeColumnLayoutBands(config);
    const rows = widthTableRows(ctx(config));

    expect(bands.bands[0].minWidthPx).toBe(488);
    expect(rows[0].width).toBe('≥ 488 px');
    expect(rows[0].layout).toBe('3 columns');
  });

  it('tracks a raised minimum column width', () => {
    const config = columnConfig({ days_to_show: 3, column: { min_day_width: 200 } });

    // 200 x 3 + 32 + 2 x 10 = 652, entered at 668.
    expect(describeColumnLayoutBands(config).bands[0].minWidthPx).toBe(668);
  });

  it('names the sideways scroll when that is what the card would do', () => {
    const config = columnConfig({
      days_to_show: 3,
      column: { min_days_to_show: 2, min_days_fallback: 'cramp' },
    });

    const rows = widthTableRows(ctx(config));
    expect(rows[rows.length - 1].layout).toBe('2 columns, scrolling sideways');
  });

  it('says that Grid’s lanes scroll below what they need, down to the width of a day without', () => {
    const lanes = (count: number) =>
      buildConfig({
        view: 'grid',
        days_to_show: 2,
        entities: Array.from({ length: count }, (_, at) => `calendar.person_${at}`),
        lanes: true,
      });
    const rows = (count: number) =>
      widthTableRows({ ...ctx(lanes(count)), view: 'grid' }).map((row) => row.layout);

    expect(rows(8)).toEqual(['2 columns', '1 column', '1 column, lanes scroll', 'as a list']);
    // One lane needs no more than its day.
    expect(rows(1)).toEqual(['2 columns', '1 column', 'as a list']);
    const [, day, scrolls, list] = widthTableRows({ ...ctx(lanes(8)), view: 'grid' });
    const { bands, fallbackBelowPx } = describeColumnLayoutBands(lanes(8), 'grid');
    expect(day.width).toBe(`≥ ${bands[1].minWidthPx} px`);
    expect(scrolls.width).toBe(`≥ ${fallbackBelowPx} px`);
    expect(list.width).toBe(`< ${fallbackBelowPx} px`);
    expect(fitAtWidth(lanes(8), 'grid', fallbackBelowPx)).toEqual({
      kind: 'days',
      days: 1,
      lanes: 'scroll',
    });
    expect(fitAtWidth(lanes(8), 'grid', bands[1].minWidthPx)).toEqual({ kind: 'days', days: 1 });
  });

  it('says "1 column" rather than "1 columns"', () => {
    const config = columnConfig({ days_to_show: 1 });

    expect(widthTableRows(ctx(config))[0].layout).toBe('1 column');
  });

  /**
   * The strongest check available: the table is not merely derived from the same
   * formula, it predicts what `resolveColumnFit` — the function the card actually
   * renders by — returns at each width it names. A table that is right about the
   * arithmetic and wrong about the outcome would be worse than no table at all,
   * because it would be believed.
   */
  it.each([
    [3, 3],
    [5, 2],
    [7, 1],
    [2, 1],
  ])('predicts what the resolver does at days=%i, floor=%i', (days, floor) => {
    const config = columnConfig({
      days_to_show: days,
      column: { min_days_to_show: floor },
    });
    const bands = describeColumnLayoutBands(config);

    for (const band of bands.bands) {
      expect(
        resolveColumnFit('column', config, band.minWidthPx, null),
        `at ${band.minWidthPx}px the table promises ${band.columns} columns`,
      ).toEqual({ view: 'column', columns: band.columns });
    }

    const below = resolveColumnFit('column', config, bands.fallbackBelowPx - 1, null);
    expect(below.view).toBe(bands.fallback === 'cramp' ? 'column' : 'list');
  });
});

describe('editor: the memoizer', () => {
  it('returns the previous result while the arguments hold', () => {
    let calls = 0;
    const build = memoizeLast((n: number) => {
      calls += 1;
      return { n };
    });

    const first = build(1);
    expect(build(1)).toBe(first);
    expect(calls).toBe(1);
  });

  it('recomputes when an argument changes', () => {
    let calls = 0;
    const build = memoizeLast((n: number) => {
      calls += 1;
      return { n };
    });

    build(1);
    build(2);
    expect(calls).toBe(2);
  });

  it('does not cache a result that was never produced', () => {
    let attempts = 0;
    const build = memoizeLast((n: number) => {
      attempts += 1;
      if (attempts === 1) throw new Error('first attempt fails');
      return { n };
    });

    expect(() => build(1)).toThrow();

    // Committing the arguments before calling would leave this retry returning an
    // uninitialized result rather than recomputing.
    expect(build(1)).toEqual({ n: 1 });
  });

  it('treats NaN as unchanged, which is what "the argument did not move" means', () => {
    let calls = 0;
    const build = memoizeLast((n: number) => {
      calls += 1;
      return n;
    });

    build(Number.NaN);
    build(Number.NaN);
    expect(calls).toBe(1);
  });

  it('actually memoizes the panel schema it is used for', () => {
    const ctx = { view: 'column' as const, config: columnConfig(), language: 'en' };

    // A fresh context object each time, which is the case that would defeat a
    // memoizer keyed on the context rather than on the values read from it.
    const first = buildLayoutSchema({ ...ctx });
    expect(buildLayoutSchema({ ...ctx, config: columnConfig() })).toBe(first);
  });
});

describe('editor: the chassis', () => {
  /**
   * Mounts the editor and returns handles for driving it.
   *
   * `ha-form` is Home Assistant's element and is not defined here, but Lit still
   * creates it and sets its properties, and it is the node the change listener is
   * bound to — which is all this needs. Nothing about the assertions below depends on
   * Home Assistant actually rendering a field.
   */
  async function mount(config: Partial<Types.Config>) {
    const element = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      ...config,
    });
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      const next = { ...((event as CustomEvent).detail.config as Record<string, unknown>) };
      delete next.config_version;
      dispatched.push(next);
    });

    return { element, dispatched };
  }

  it('reports an ordinary edit to Home Assistant', async () => {
    const { element, dispatched } = await mount({ entities: ['calendar.personal'] });

    await changeField(element, 'content:first_day_of_week', 'sunday');

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].first_day_of_week).toBe('sunday');
  });

  /**
   * The failure this prevents is subtle and total. Typing `-` commits nothing, but
   * dispatching anyway makes Home Assistant answer with a `setConfig` carrying the
   * configuration it already had — and the keystroke being held is erased by the echo
   * of the keystroke that produced it. The field then appears to reject `-` entirely.
   */
  it('says nothing when an edit only moved uncommitted text', async () => {
    const { element, dispatched } = await mount({
      entities: ['calendar.personal'],
      start_date: '-7',
      // Stored explicitly at its default, so the first write would otherwise strip it
      // and look like a real change.
      days_to_show: DEFAULT_CONFIG.days_to_show,
    });

    await changeField(element, 'content:start_date_offset', '-');

    expect(dispatched).toEqual([]);
  });

  it('keeps held text through Home Assistant echoing the config back', async () => {
    const { element, dispatched } = await mount({
      entities: ['calendar.personal'],
      start_date: '-7',
    });

    await changeField(element, 'content:days_to_show', 9);
    await changeField(element, 'content:start_date_offset', '-');

    // Home Assistant answers a `config-changed` by feeding the configuration back in.
    // That echo must not reset the editor's uncommitted state.
    element.setConfig({
      config_version: CURRENT_CONFIG_VERSION,
      ...dispatched[dispatched.length - 1],
    } as unknown as Types.Config);
    await element.updateComplete;

    expect(valueOf(element, 'content:start_date_offset')).toBe('-');
  });

  it('never writes a synthetic key out to Home Assistant', async () => {
    const { element, dispatched } = await mount({ entities: ['calendar.personal'] });

    await changeField(element, 'layout:height_mode', 'fixed');

    const stored = pagesOf(dispatched[0])!;
    const block = (stored.agenda ?? {}) as Record<string, unknown>;

    expect(stored).not.toHaveProperty('height_mode');
    expect(block).not.toHaveProperty('height_mode');

    // Asserted wherever the router put it rather than at root. Agenda's page writes
    // into `agenda:`, the same way Column and Grid write into theirs — pinning the location
    // here would make this a test of the routing table rather than of the synthetic key.
    expect(block.card_height ?? stored.card_height).toBe('300px');
  });

  it('draws each card field in a form of its own, once, across every page', async () => {
    const { element } = await mount({ entities: ['calendar.personal'] });
    await openPanels(element);

    // Every card form sits in the frame of the one field it draws, and no field is drawn twice.
    const ids = formsOf(element, CARD).map(
      (form) => form.closest('[data-field]')?.getAttribute('data-field') ?? '',
    );
    expect(ids.length).toBeGreaterThan(PANELS.length);
    expect(ids.filter((id) => id === '')).toEqual([]);
    expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([]);
  });

  /**
   * The unit tests cover the mechanism; this covers the loop it lives in. Typing a lone
   * minus has to leave the panel that owns the field standing, report nothing to Home
   * Assistant, and still commit the moment the expression is complete — and all three
   * only hold together once the panel, the change handler and the echo suppression are
   * wired to each other.
   */
  it('keeps the offset field standing while a lone minus is typed into it', async () => {
    const { element, dispatched } = await mount({
      entities: ['calendar.personal'],
      start_date: '-7',
      days_to_show: DEFAULT_CONFIG.days_to_show,
    });

    await changeField(element, 'content:start_date_offset', '-');

    expect(dispatched).toEqual([]);
    expect(valueOf(element, 'content:start_date_offset')).toBe('-');
    expect(formOf(element, 'content:start_date_offset')).toBeDefined();

    await changeField(element, 'content:start_date_offset', '-14');

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].start_date).toBe('-14');
  });

  it('keeps a calendar object through its profile being moved on the landing', async () => {
    const a = {
      id: 'a',
      calendars: [{ entity: 'calendar.a', label: 'Home', event_color: '#0f0' }],
    };
    const b = { id: 'b', calendars: ['calendar.b'] };
    const { element, dispatched } = await mount({ profiles: [a, b] } as Partial<Types.Config>);

    // Moved as a user moves it: its row's ⋮, then Move Down.
    await goOverview(element);
    for (const control of ['more:profile:a', 'strip:profile:a:down']) {
      element.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${control}"]`)!.click();
      await element.updateComplete;
    }

    expect(dispatched[0].profiles).toEqual([b, a]);
  });

  it('does not persist the projected column defaults just by being opened', async () => {
    const { element, dispatched } = await mount({
      entities: ['calendar.personal'],
      view: 'column',
    });

    await changeField(element, 'content:first_day_of_week', 'sunday');

    expect(dispatched[0]).not.toHaveProperty('agenda.day_cards');
  });
});

describe('editor: the panel set', () => {
  /**
   * Builds every panel for a configuration, and yields every node it produced.
   *
   * A panel is only as good as what it offers for the configuration in front of it, so
   * anything asserted over "the editor" has to be asserted over every panel rather
   * than over the one that happens to be open.
   */
  function* everyNode(config: Types.Config) {
    const view = config.view;
    for (const panel of PANELS) {
      for (const entry of walkSchema(panel.build({ view, config, language: 'en' }))) {
        yield { panel, ...entry };
      }
    }
  }

  /**
   * Every text selector names its input type, so a reused element cannot keep the last one.
   *
   * `ha-form` reuses the DOM node when one schema entry replaces another at the same
   * position, and `ha-selector-text` does not reset the underlying input's `type` when the
   * new selector omits it — it keeps whatever the previous field asked for. `start_date`
   * shipped that way: with a saved fixed date the editor's first render was
   * `{ text: { type: 'date' } }`, and switching to "Relative to Today" swapped in
   * `{ text: {} }`, so the Expression field stayed a date picker and the documented grammar
   * — `wednesday`, `start_of_week`, `today+7` — could not be typed at all. Only the YAML
   * editor could set it. Measured on a live dashboard: label `Expression`, `type="date"`,
   * value empty.
   *
   * An omitted type is the whole hazard, so the rule is that none may be omitted rather
   * than that the four typed fields must be kept apart from their neighbors. Which fields
   * sit next to which is a function of config and would have to be re-reasoned every time a
   * conditional field is added; "every text selector declares its type" is a property of the
   * schema this can simply read.
   *
   * Walks every panel under several configurations, so a new field is covered the day it is
   * written rather than when somebody remembers this note.
   */
  it('gives every text selector an explicit input type', () => {
    const configs: Types.Config[] = [
      buildConfig({}),
      buildConfig({ start_date: '2026-08-26' }),
      buildConfig({ start_date: 'wednesday' }),
      buildConfig({ view: 'column' }),
      buildConfig({ compact_events_to_show: 3 }),
      // The all-day treatment select is only built once a position is chosen, so nothing
      // else in this sweep reaches it -- the same shape as compact_events_to_show above.
      buildConfig({ allday_badge: 'time' }),
      // And the color field sits behind TWO gates: the badge has to be on AND its color
      // has to be a custom one, so neither the boolean sweep nor the line above reaches it.
      // The mode is read off the value's shape, so any color puts the picker in custom.
      buildConfig({ allday_badge: 'time', allday_badge_color: '#b5651d' }),
    ];

    const offenders: string[] = [];
    let textSelectors = 0;

    for (const config of configs) {
      for (const { panel, node } of everyNode(config)) {
        const selector = (node as { selector?: { text?: { type?: string } } }).selector;
        if (!selector || !('text' in selector)) continue;
        textSelectors++;
        if (!selector.text?.type) {
          offenders.push(`${panel.id} → ${(node as { name?: string }).name ?? '(unnamed)'}`);
        }
      }
    }

    // A clean run has to prove it looked at something: the assertion below passes trivially
    // on an empty walk, which is exactly how a broken traversal would report success.
    expect(textSelectors).toBeGreaterThan(30);
    expect([...new Set(offenders)]).toEqual([]);
  });

  it('registers the nine panels the design names, in order', () => {
    expect(PANELS.map((panel) => panel.id)).toEqual([
      'calendars',
      'layout',
      'content',
      'card',
      'day_header',
      'events',
      'separators',
      'weather',
      'actions',
    ]);
  });

  /**
   * A helper that repeats its label is worse than no helper: it costs a line of vertical
   * space and teaches the reader that helpers are not worth reading. Two shipped that
   * way — the card-height mode restated its own three option labels in prose, and the
   * today-indicator group said "a mark on the current day" under the heading *Today
   * Indicator* — and both are deleted rather than rewritten, because there was nothing
   * left for them to say.
   *
   * Pinned as a rule rather than as a list, so a new one fails here instead of being
   * caught in review. The test is deliberately narrow: it asks only whether every word
   * of the helper is already in the label, which is the one case that is unambiguous.
   */
  it('never writes a helper that only repeats its label', () => {
    const words = (text: string) =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

    const filler = new Set(['the', 'a', 'an', 'of', 'to', 'for', 'and', 'this', 'is', 'in', 'it']);

    const offenders = Object.keys(EDITOR_STRINGS)
      .filter((key) => key.endsWith('.helper'))
      .filter((key) => {
        const label = EDITOR_STRINGS[key.slice(0, -'.helper'.length)];
        if (label === undefined) return false;

        const labelWords = new Set(words(label));
        const helperWords = words(EDITOR_STRINGS[key]).filter((word) => !filler.has(word));

        return helperWords.length > 0 && helperWords.every((word) => labelWords.has(word));
      });

    expect(offenders).toEqual([]);
  });

  /**
   * Calendars is the one panel with no field of its own: the overview's calendar list stands
   * where its picker was, and what it offers is the entry schema each entry page draws. So it
   * is held to that instead, and named, so a second empty panel still fails.
   */
  it('builds every panel for every view without producing an empty one', () => {
    for (const view of VIEWS) {
      for (const panel of PANELS) {
        const ctx = { view, config: buildConfig({ view }), language: 'en' };
        const schema = panel.build(ctx);
        if (panel.id === 'calendars') {
          expect(schema, `${panel.id} in ${view} view`).toEqual([]);
          const subforms = panel.subforms?.(ctx) ?? [];
          expect(subforms.map((subform) => subform.path)).toEqual([['entity']]);
          expect(subforms[0].schema.length, `${panel.id} in ${view} view`).toBeGreaterThan(0);
          continue;
        }
        expect(schema.length, `${panel.id} in ${view} view`).toBeGreaterThan(0);
      }
    }
  });

  /**
   * The whole editor, not one panel. Stage 1 asserted this over the Layout panel; the
   * value of the schema being a registry is that the same assertion now covers every
   * field the card has.
   *
   * Asserted against `EDITOR_STRINGS` rather than only through `computeLabel`, and the
   * difference is not academic. `lookup` falls through to the language files, whose
   * `editor` sections are dormant but still present — and several of their keys are
   * spelled exactly like the new ones. `refresh_on_navigate`, `event_color` and
   * `show_location` are all among them, so a field with no string of its own would be
   * labeled from copy written for the editor that was replaced, and a check that only
   * asked whether *something* resolved would pass.
   */
  it('gives every field a label of its own, not one inherited from the old editor', () => {
    for (const view of VIEWS) {
      for (const { panel, node, path } of everyNode(buildConfig({ view }))) {
        // Grids draw no heading, and a group resolves its own when it is built.
        if (('type' in node && node.type === 'grid') || !node.name || 'titleKey' in node) continue;

        const where = `${panel.id} → ${[...path, node.name].join('.')}`;
        const qualified = [...path, node.name].join('.');

        expect(qualified in EDITOR_STRINGS || node.name in EDITOR_STRINGS, where).toBe(true);
        expect(computeLabel('en', node, path), where).not.toBe(node.name);
      }
    }
  });

  it('covers every option the card has, bar the ones a later stage owns', () => {
    const offered = new Set<string>();
    const configs = [
      buildConfig({ show_time: true, show_location: true, show_description: true }),
      buildConfig({ show_countdown: true, show_progress_bar: true, show_month: true }),
      buildConfig({ view: 'column' }),
      buildConfig({ start_date: 'today+7' }),
      buildConfig({ today_indicator: 'mdi:star' }),
      buildConfig({ show_week_numbers: 'iso' }),
      buildConfig({ language: 'de' }),
      buildConfig({ remove_location_country: 'Germany' }),
      buildConfig({ height: '300px' }),
      buildConfig({ max_height: '400px' }),
      // Reveals the complete-days modifier, which is held back until there is an event
      // limit for it to modify.
      buildConfig({ compact_events_to_show: 3 }),
      // The month's name on its rule is held back until a month rule is drawn, and its color
      // and size until it is on.
      buildConfig({ month_separator_width: '1px', month_separator_label: true }),
      // The size of Now & Next is held back until it is on.
      buildConfig({ now_next: true }),
      // The all-day treatment select is only built once a position is chosen, so nothing
      // else in this sweep reaches it -- the same shape as compact_events_to_show above.
      buildConfig({ allday_badge: 'time' }),
      // And the color field sits behind TWO gates: the badge has to be on AND its color
      // has to be a custom one, so neither the boolean sweep nor the line above reaches it.
      // The mode is read off the value's shape, so any color puts the picker in custom.
      buildConfig({ allday_badge: 'time', allday_badge_color: '#b5651d' }),
      // The merged-row accent is held back until duplicates are actually filtered, since
      // with duplicates showing there is no merged row for it to recolor.
      buildConfig({ filter_duplicates: true }),
      // Links in rows are held back while an event tap opens the event, as it does by default.
      buildConfig({ event_tap_action: { action: 'none' } }),
      // How narrow a lane may be is held back until there are lanes to size.
      buildConfig({ lanes: true }),
      // The day line is offered only on a card with lists and a calendar.
      buildConfig({ todo_lists: ['todo.chores'] }),
      buildConfig({
        weather: { entity: 'weather.home', position: 'both', date: {}, event: {} },
      }),
    ];

    for (const config of configs) {
      for (const subform of chassisSubforms(config.language ?? 'en')) {
        for (const { node } of walkSchema(subform.schema)) {
          if (node.name) offered.add(node.name);
        }
      }
      for (const { node } of everyNode(config)) {
        if (node.name) offered.add(node.name);
      }
    }

    // Synthetic fields stand in for the config keys whose stored shape no selector can
    // emit, so a key is covered when either it or its stand-in is offered. `entities` is
    // offered as the calendar list, which Add Calendar's picker adds to.
    const standIns: Record<string, string> = {
      entities: 'pick',
      start_date: 'start_date_mode',
      language: 'language_mode',
      time_24h: 'time_format',
      show_week_numbers: 'week_number_mode',
      allday_badge: 'allday_badge_position',
      remove_location_country: 'location_country_mode',
      today_indicator: 'today_indicator_style',
      card_height: 'height_mode',
      card_max_height: 'height_mode',
      filter_duplicates: 'filter_duplicates_mode',
      day_line: 'day_line_mode',
      secondary_calendar: 'secondary_calendar_mode',
    };

    // `weather` and every registered view block are containers offered as their members
    // rather than under their own name, so none is expected here. Their members are
    // reconciled by the test below — skipping a container here once skipped everything
    // inside it too. The view blocks are read off the registry, so a fourth view arrives
    // covered rather than reported as a missing option.
    const containers = new Set([
      'weather',
      ...Object.values(VIEW_BLOCKS).map((block) => block.blockKey),
    ]);
    const editorManaged = new Set(['config_version']);

    const missing = Object.keys(DEFAULT_CONFIG).filter((key) => {
      if (containers.has(key) || editorManaged.has(key)) return false;
      return !offered.has(key) && !offered.has(standIns[key] ?? key);
    });

    expect(missing).toEqual([]);
  });

  /**
   * The test above walks `DEFAULT_CONFIG`'s top level, so a container option is one key
   * there however many fields it holds. It exempted `weather` and `column` on the
   * grounds that their members are offered individually — which is true, and which
   * also meant nothing checked that they were. Deleting the whole `min_days_fallback`
   * node from the Layout schema left `tsc`, `lint`, the suite, `check:i18n` and
   * `check:docs` all green; 21 fields could be removed outright that way.
   *
   * The members are reconciled against the source that defines each one rather than
   * against a list written here, so a new column or weather option is covered the day
   * it is added. The paths are the ones `walkSchema` yields, by where each member is
   * stored: a weather member arrives as `weather.date.icon_size`.
   */
  it('covers every member of the options it offers as a container', () => {
    const weather = DEFAULT_CONFIG.weather as unknown as Record<string, unknown>;
    const group = (name: string) => Object.keys(weather[name] as Record<string, unknown>);

    const expected = [
      // The entity sits at the top level, `position` directly on a layout's Weather panel,
      // outside either group.
      'weather_entity',
      'position',
      ...group('date').map((key) => `weather.date.${key}`),
      ...group('event').map((key) => `weather.event.${key}`),
      ...COLUMN_ONLY_KEYS.map((key) => `column.${key}`),
      // Grid's own keys are reconciled the same way column's are. Listing only column's
      // would leave the grid block in exactly the position this test was written to fix:
      // a container whose members nothing checks, where deleting a node from the schema
      // leaves every gate green.
      ...TIME_GRID_ONLY_KEYS.map((key) => `time_grid.${key}`),
    ];

    // A container that stopped resolving would empty the domain and pass silently.
    expect(expected.length).toBeGreaterThan(20);

    const offered = new Set<string>();
    const configs = [
      buildConfig({ view: 'column' }),
      buildConfig({ view: 'grid' }),
      // Down To under When Too Narrow's scrolling, for both layouts.
      buildConfig({
        view: 'column',
        column: { min_days_fallback: 'cramp', min_days_to_show: 2 },
        time_grid: { min_days_fallback: 'cramp', min_days_to_show: 2 },
      }),
      buildConfig({
        view: 'grid',
        column: { min_days_fallback: 'cramp', min_days_to_show: 2 },
        time_grid: { min_days_fallback: 'cramp', min_days_to_show: 2 },
      }),
      // Lane Headers, once Grid draws lanes.
      buildConfig({ view: 'grid', lanes: true }),
      // The UV threshold is held back until UV is on, in both groups.
      buildConfig({
        weather_entity: 'weather.home',
        list: {
          weather: {
            position: 'both',
            date: { show_uv_index: true },
            event: { show_uv_index: true },
          },
        },
      }),
    ];

    // Both paths, because a node can be qualified by one and not the other: `entity` and
    // `position` by their label path, the members of a block by where they are written in
    // YAML (`weather.date.show_conditions`, `column.day_header_gap`), since a named `grid`
    // nests storage without nesting labels. Asking only one question once missed three of
    // the six day-header rule members the day they moved.
    for (const config of configs) {
      for (const { node, path, dataPath } of everyNode(config)) {
        if (!node.name) continue;
        offered.add([...path, node.name].join('.'));
        offered.add([...dataPath, node.name].join('.'));
      }
    }

    // `min_days_fallback` has no control of its own since backlog item 663: When Too Narrow
    // (`narrow_fit`) writes it with its choice, so a layout's page offers it through that.
    for (const block of ['column', 'time_grid']) {
      if (offered.has('narrow_fit')) offered.add(`${block}.min_days_fallback`);
    }
    // As Go to the Next Day writes the one option it and its time stand for.
    if (offered.has('next_day_mode')) offered.add('time_grid.next_day_at');
    expect(expected.filter((name) => !offered.has(name))).toEqual([]);
  });

  /**
   * The editor is the one place in `src/` written with two views known, so it is the
   * one place that can be held to naming neither. A third view should cost a registry
   * entry and a string, not a hunt through nine modules for comparisons.
   */
  it('never compares against a view by name', () => {
    const dir = join(process.cwd(), 'src/rendering/editor');
    const files = [
      // `layout-lines.ts` is where the pages' names meet v8's layouts and modes, so it names both.
      ...readdirSync(dir).filter((name) => name.endsWith('.ts') && name !== 'layout-lines.ts'),
      ...readdirSync(join(dir, 'schemas')).map((name) => join('schemas', name)),
    ];

    // Every module, found rather than listed, so a new one cannot slip past by not
    // having been added here.
    expect(files.length).toBeGreaterThan(9);

    const comparison = /[!=]==?\s*'(list|column)'|'(list|column)'\s*[!=]==?/;

    for (const file of files) {
      const source = readFileSync(join(dir, file), 'utf-8');
      const offending = source
        .split('\n')
        .map((line, index) => ({ line, number: index + 1 }))
        // Prose in a comment may name a view; only code may not compare against one.
        .filter(({ line }) => !/^\s*(\*|\/\/)/.test(line))
        .filter(({ line }) => comparison.test(line));

      expect(offending.map((o) => `${file}:${o.number} ${o.line.trim()}`)).toEqual([]);
    }
  });
});

describe('editor: the fields whose stored shape no selector can emit', () => {
  /** Applies one synthetic change and returns the configuration it would store. */
  function applyOne(config: Types.Config, key: string, value: unknown) {
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, [key]: value }, {});
    return { config: applied.config, stored: toStoredConfig(applied.config), applied };
  }

  it('writes a real boolean for the time format, not the string a select emits', () => {
    const { config, stored } = applyOne(buildConfig(), 'time_format', '24');

    // The formatter tests `config.time_24h === true`, so the string `'true'` would
    // leave the card on twelve-hour time while the editor showed twenty-four.
    expect(config.time_24h).toBe(true);
    expect(stored.time_24h).toBe(true);
  });

  it('returns the time format to the system default rather than pinning it', () => {
    const configured = buildConfig({ time_24h: true });
    const { stored } = applyOne(configured, 'time_format', 'system');

    expect(stored).not.toHaveProperty('time_24h');
  });

  it('removes week numbers rather than storing the string a select would emit', () => {
    const configured = buildConfig({ show_week_numbers: 'iso' });
    const { config, stored } = applyOne(configured, 'week_number_mode', 'none');

    expect(config.show_week_numbers).toBeUndefined();
    expect(stored).not.toHaveProperty('show_week_numbers');
  });

  it('round-trips the three shapes of country removal', () => {
    const off = applyOne(buildConfig(), 'location_country_mode', 'keep');
    expect(off.stored).not.toHaveProperty('remove_location_country');

    const builtin = applyOne(buildConfig(), 'location_country_mode', 'builtin');
    expect(builtin.stored.remove_location_country).toBe(true);

    const custom = applyOne(builtin.config, 'location_country_mode', 'custom');
    const typed = applyOne(custom.config, 'location_country_pattern', 'Germany|Austria');
    expect(typed.stored.remove_location_country).toBe('Germany|Austria');
  });

  it('keeps the country field in place while its pattern is being cleared', () => {
    const configured = buildConfig({ remove_location_country: 'Germany' });
    const { config } = applyOne(configured, 'location_country_pattern', '');

    // An empty pattern stays a string, so the mode still derives as custom and the
    // field the user is typing into does not disappear from under them.
    expect(deriveSyntheticData(config).location_country_mode).toBe('custom');
  });

  it('derives each today-indicator style from the shape of the stored value', () => {
    const styles = deriveSyntheticData;

    // The tile is the shipped default, so an unconfigured card derives it, and "none" is a
    // stored `false` rather than an absent key.
    expect(styles(buildConfig()).today_indicator_style).toBe('tile');
    expect(styles(buildConfig({ today_indicator: false })).today_indicator_style).toBe('none');
    expect(styles(buildConfig({ today_indicator: 'tile' })).today_indicator_style).toBe('tile');
    expect(styles(buildConfig({ today_indicator: true })).today_indicator_style).toBe('dot');
    expect(styles(buildConfig({ today_indicator: 'pulse' })).today_indicator_style).toBe('pulse');
    expect(styles(buildConfig({ today_indicator: 'mdi:star' })).today_indicator_style).toBe('icon');
    expect(styles(buildConfig({ today_indicator: '⭐' })).today_indicator_style).toBe('custom');
    expect(styles(buildConfig({ today_indicator: '/local/x.png' })).today_indicator_style).toBe(
      'custom',
    );
  });

  it('carries an icon across a style switch rather than discarding it', () => {
    const configured = buildConfig({ today_indicator: 'mdi:star' });

    const away = applyOne(configured, 'today_indicator_style', 'dot');
    expect(away.config.today_indicator).toBe('dot');

    // Switching back seeds a usable icon rather than leaving the picker holding a
    // value the style cannot represent.
    const back = applyOne(away.config, 'today_indicator_style', 'icon');
    expect(String(back.config.today_indicator)).toMatch(/^mdi:/);
  });

  it('keeps the indicator picker in place while it is empty', () => {
    const configured = buildConfig({ today_indicator: 'mdi:star' });
    const previous = { ...(configured as unknown as Record<string, unknown>) };
    const applied = applyFormChange(
      configured,
      previous,
      { ...previous, today_indicator_icon: '' },
      {},
    );

    // Nothing committed, so the style still derives as `icon` and the picker survives.
    expect(applied.config.today_indicator).toBe('mdi:star');
    expect(applied.pending.today_indicator_icon).toBe('');
  });

  it('turns the language back over to Home Assistant rather than pinning English', () => {
    const configured = buildConfig({ language: 'de' });
    const { stored } = applyOne(configured, 'language_mode', 'system');

    expect(stored).not.toHaveProperty('language');
  });

  it('writes the language a dropdown option names', () => {
    const { config } = applyOne(buildConfig(), 'language_mode', 'nl');

    expect(config.language).toBe('nl');
    expect(deriveSyntheticData(config).language_mode).toBe('nl');
  });
});

/**
 * The calendar list, through the editor: what it shows for each entry and what its controls write.
 * The list's algebra is pinned in `editor-calendar-list.test.ts`; these hold the editor's write
 * path to it.
 */
describe('editor: the calendar list', () => {
  async function mount(profiles: ReadonlyArray<unknown>) {
    const element = await mountEditor({ config_version: CURRENT_CONFIG_VERSION, profiles });
    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      const next = { ...((event as CustomEvent).detail.config as Record<string, unknown>) };
      delete next.config_version;
      dispatched.push(next);
    });
    return { element, dispatched };
  }

  /** Presses the editor's own controls in turn, by `data-focus`. */
  async function press(element: Awaited<ReturnType<typeof mountEditor>>, ...controls: string[]) {
    for (const control of controls) {
      const button = element.shadowRoot!.querySelector<HTMLElement>(`[data-focus="${control}"]`);
      expect(button, control).not.toBeNull();
      button!.click();
      await element.updateComplete;
    }
  }

  it('shows a per-calendar object as its entity id', async () => {
    const { element } = await mount([
      {
        id: 'home',
        calendars: ['calendar.a', { entity: 'calendar.b', label: 'Work', color: '#f00' }],
      },
    ]);

    // On its profile's page, each entry's line names its calendar first.
    await press(element, 'profile-row:home');
    expect(
      [...element.shadowRoot!.querySelectorAll('[data-child^="entry:"] .cal-summary')].map(
        (summary) => summary.textContent?.split(' · ')[0],
      ),
    ).toEqual(['calendar.a', 'calendar.b']);
  });

  it('leaves a bare entity id bare rather than promoting it to an object', async () => {
    const { element, dispatched } = await mount([{ id: 'home', calendars: ['calendar.a'] }]);

    // Added as a user adds one: Add Here on the profile's page, a calendar picked.
    await press(element, 'profile-row:home');
    element.shadowRoot!.querySelector('[data-focus="profile-picker"] ha-form')!.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { pick: 'calendar.b' } },
        bubbles: true,
        composed: true,
      }),
    );
    await element.updateComplete;

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].profiles).toEqual([
      { id: 'home', calendars: ['calendar.a', 'calendar.b'] },
    ]);
  });

  /**
   * The behavior that makes the list safe to use at all. A write that rebuilt the calendars from
   * their ids would replace every per-calendar object with a bare string, silently deleting the
   * label, color and filters the user configured for it. Removing a calendar and taking it back,
   * with Undo, is the case a user hits.
   */
  it('keeps a calendar object through being removed and brought back', async () => {
    const entry = { entity: 'calendar.b', label: 'Work', event_color: '#f00' };
    const { element, dispatched } = await mount([{ id: 'home', calendars: ['calendar.a', entry] }]);
    const [, b] = keysOf(element, 'entry');

    await goEntry(element, b);
    await press(element, 'entry-remove');
    expect(dispatched[dispatched.length - 1].profiles).toEqual([
      { id: 'home', calendars: ['calendar.a'] },
    ]);

    await press(element, 'status-undo');
    expect(dispatched[dispatched.length - 1].profiles).toEqual([
      { id: 'home', calendars: ['calendar.a', entry] },
    ]);
  });

  /**
   * Under Filter Duplicates the calendar listed first is the one whose copy of a shared event is
   * drawn, so the order the landing shows is the order it writes. And it writes nothing of its
   * own: the keys it holds per entry and per profile stay in the editor.
   */
  it('follows the order of the list, because the order decides which copy wins', async () => {
    const a = { id: 'a', calendars: ['calendar.a'] };
    const b = { id: 'b', calendars: ['calendar.b'] };
    const { element, dispatched } = await mount([a, b]);

    await press(element, 'more:profile:b', 'strip:profile:b:up');

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toEqual({ profiles: [b, a] });
  });
});

describe('editor: the Weather panel', () => {
  function weatherSchemaFor(config: Types.Config) {
    const panel = PANELS.find((entry) => entry.id === 'weather')!;
    return panel.build({ view: config.view, config, language: 'en' });
  }

  function namesIn(config: Types.Config): string[] {
    return [...walkSchema(weatherSchemaFor(config))]
      .map((entry) => entry.node.name)
      .filter((name): name is string => Boolean(name));
  }

  it('offers nothing but the entity until one is chosen', () => {
    expect(namesIn(buildConfig())).toEqual(['weather_entity']);
  });

  it('nests the layout’s weather under the key it is stored in, without a second heading', () => {
    const [entity, root] = weatherSchemaFor(buildConfig({ weather_entity: 'weather.home' }));
    expect(entity.name).toBe('weather_entity');

    // A named grid nests the data exactly as an expandable would and draws no heading,
    // which is what keeps a "Weather" group out of the Weather panel.
    expect('type' in root && root.type).toBe('grid');
    expect(root.name).toBe('weather');
    expect(root).not.toHaveProperty('flatten');
  });

  it('offers each position only where it is shown', () => {
    const dateOnly = namesIn(
      buildConfig({ weather: { entity: 'weather.home', position: 'date' } }),
    );
    expect(dateOnly).toContain('show_high_temp');
    expect(dateOnly).not.toContain('daily_forecast_fallback');

    const both = namesIn(buildConfig({ weather: { entity: 'weather.home', position: 'both' } }));
    expect(both).toContain('show_high_temp');
    expect(both).toContain('daily_forecast_fallback');
  });

  it('holds the UV threshold back until the index is shown', () => {
    const off = buildConfig({
      weather: { entity: 'weather.home', position: 'date', date: { show_uv_index: false } },
    });
    expect(namesIn(off)).not.toContain('uv_index_threshold');

    const on = buildConfig({
      weather: { entity: 'weather.home', position: 'date', date: { show_uv_index: true } },
    });
    expect(namesIn(on)).toContain('uv_index_threshold');
  });
});

describe('editor: the day-header rule', () => {
  function panelNodes(config: Types.Config) {
    const panel = PANELS.find((entry) => entry.id === 'day_header')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))];
  }

  function namesIn(config: Types.Config): string[] {
    return panelNodes(config)
      .map((entry) => entry.node.name)
      .filter(Boolean);
  }

  const RULE_KEYS = ['day_header_gap', 'day_header_separator_width', 'day_header_separator_color'];

  /**
   * The gap and the rule drawn inside it are one decision, so they are offered together
   * or not at all. They were two panels apart before: the gap under Grid Density in
   * Layout, the rule in a collapsible under Separators.
   */
  it('offers the gap and the rule together, only where the view owns them', () => {
    expect(namesIn(buildConfig())).not.toContain('day_header_gap');
    expect(namesIn(buildConfig())).not.toContain('day_header_separator_width');

    for (const config of [columnConfig(), gridConfig()]) {
      for (const key of RULE_KEYS) expect(namesIn(config)).toContain(key);
    }
  });

  /**
   * In no collapsible, which is the whole point of the move — three fields behind a
   * disclosure nobody opened. The heading over them is the registry's.
   */
  it('wraps them in no collapsible', () => {
    for (const config of [columnConfig(), gridConfig()]) {
      const nodes = panelNodes(config);

      for (const key of RULE_KEYS) {
        const entry = nodes.find((item) => item.node.name === key)!;
        expect(entry.path).toEqual([]);
      }
    }
  });

  /**
   * The move is presentation only, so the values still have to be written where they were.
   * A named `grid` nests data without nesting labels, which is what lets the collapsible
   * go while `column:` / `time_grid:` keep receiving these three.
   */
  it("still stores them inside the view's own block", () => {
    for (const [config, blockKey] of [
      [columnConfig(), 'column'],
      [gridConfig(), 'time_grid'],
    ] as const) {
      for (const key of RULE_KEYS) {
        const entry = panelNodes(config).find((item) => item.node.name === key)!;
        expect(entry.dataPath).toEqual([blockKey]);
      }
    }
  });

  /**
   * Storage moved out from under the labels, so without an explicit key each field would
   * label itself bare and the two views would share one description. They do not: the
   * column rule sits inside the gap, the grid one runs the day columns but not the hour
   * gutter, and a reader needs whichever applies.
   */
  it('keeps a description of its own per view', () => {
    const helperFor = (config: Types.Config, key: string) => {
      const entry = panelNodes(config).find((item) => item.node.name === key)!;
      return computeHelper('en', config.view, entry.node, entry.path);
    };

    const column = helperFor(columnConfig(), 'day_header_separator_width');
    const grid = helperFor(gridConfig(), 'day_header_separator_width');

    expect(column).toBeDefined();
    expect(grid).toBeDefined();
    expect(column).not.toEqual(grid);
  });
});

describe('editor: the Separators panel', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'separators')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))].map(
      (entry) => entry.node.name,
    );
  }

  it('offers the three rules every view draws', () => {
    const names = namesIn(buildConfig());

    expect(names).toContain('day_separator_width');
    expect(names).toContain('week_separator_width');
    expect(names).toContain('month_separator_width');
  });

  /**
   * List and column rule in one direction only, so the panel stays a single family there
   * and that is the assertion.
   *
   * The day-header rule used to sit here in a collapsible, on the reasoning that it was a
   * fourth rule alongside these three. It is not. In column and grid these three are drawn
   * *between* the days and the day-header rule is drawn *across* them, so the panel was
   * asking two different questions under one name — and the gap the rule is drawn inside
   * was a third panel away, in Layout. Gap and rule are one decision and now live together
   * under Day Header.
   *
   * Pinned by value rather than by `toContain`, so a key arriving here fails as loudly as
   * one leaving.
   */
  it('offers only day, week and month rules in the views ruled one way', () => {
    for (const config of [buildConfig(), columnConfig()]) {
      expect(namesIn(config)).toEqual([
        'day_separator_width',
        'day_separator_color',
        'week_separator_width',
        'week_separator_color',
        'month_separator_width',
        'month_separator_color',
        // What names a week or a month; `VIEW_SCOPE` withholds a month's in Columns.
        'week_separator_label',
        'month_separator_label',
        'month_separator_label_color',
        'month_separator_label_font_size',
      ]);
    }
  });

  /**
   * Grid rules its paper in both directions, and until now only one direction was in this
   * panel: `hour_line_*` and `allday_band_line_*` were in Layout, inside the time-axis
   * collapsible. A user restyling "the grid's lines" was being sent to two panels.
   *
   * `day_spacing` comes too. It is the gutter the vertical rules are centered in — at the
   * grid defaults a 1px rule in a 1px gutter fills it exactly — so gutter and rule are one
   * visual decision, the same argument that moved the day-header gap to sit with its rule.
   *
   * Pinned by value, in order, so a key arriving fails as loudly as one leaving. The split by
   * direction, under a heading for each, is the registry's.
   */
  it('gathers every rule the grid draws', () => {
    expect(namesIn(gridConfig())).toEqual([
      'day_spacing',
      'day_separator_width',
      'day_separator_color',
      'week_separator_width',
      'week_separator_color',
      'month_separator_width',
      'month_separator_color',
      // A month's name, which `VIEW_SCOPE` withholds here.
      'month_separator_label',
      'month_separator_label_color',
      'month_separator_label_font_size',
      'time_grid',
      'hour_line_width',
      'hour_line_color',
      'allday_band_line_width',
      'allday_band_line_color',
    ]);
  });

  /**
   * Presentation only. `day_spacing` is a shared key whose grid value `routeForKey` sends
   * to the block, exactly as it did while the field was in Layout; the hour and band keys
   * are grid-only and are read from the block, so they keep the data path their
   * collapsible gave them.
   */
  it('leaves every value stored where it was', () => {
    const panel = PANELS.find((entry) => entry.id === 'separators')!;
    const config = gridConfig();
    const paths = new Map(
      [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))].map((entry) => [
        entry.node.name,
        entry.dataPath,
      ]),
    );

    expect(paths.get('day_spacing')).toEqual([]);
    expect(paths.get('day_separator_width')).toEqual([]);

    for (const key of [
      'hour_line_width',
      'hour_line_color',
      'allday_band_line_width',
      'allday_band_line_color',
    ]) {
      expect(paths.get(key)).toEqual(['time_grid']);
    }
  });

  /**
   * The grid-only keys were labeled `time_grid.*` while a collapsible earned them that
   * prefix. A bare `scope` nests data without nesting labels, so without `blockScope`
   * stamping the key back on they would silently fall back to a humanized field name.
   */
  it('keeps the grid-only rules labeled from their own strings', () => {
    const panel = PANELS.find((entry) => entry.id === 'separators')!;
    const config = gridConfig();
    const nodes = [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))];

    const labelOf = (name: string) => {
      const entry = nodes.find((item) => item.node.name === name)!;
      return computeLabel('en', entry.node, entry.path);
    };

    expect(labelOf('hour_line_width')).toBe('Hour Rule Width');
    expect(labelOf('allday_band_line_width')).toBe('All-Day Band Rule Width');
  });
});

/**
 * Layout keeps the axis and loses the ink.
 */
describe('editor: what Layout no longer holds', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'layout')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))].map(
      (entry) => entry.node.name,
    );
  }

  it('sends the grid rules to Separators and keeps the axis', () => {
    const names = namesIn(gridConfig());

    for (const key of [
      'hour_line_width',
      'hour_line_color',
      'allday_band_line_width',
      'allday_band_line_color',
      'day_spacing',
    ]) {
      expect(names).not.toContain(key);
    }

    // The shading fills a column rather than ruling one, so it stays with the axis, and
    // today's tint sits directly after the weekend's.
    expect(names).toContain('weekend_background_color');
    expect(names.indexOf('today_background_color')).toBe(
      names.indexOf('weekend_background_color') + 1,
    );
    expect(names).toContain('slot_minutes');
  });

  /**
   * `day_spacing` moved for grid alone. Removing it from the shared row instead would
   * have taken the option away from the two views where it really is vertical spacing,
   * and no grid-only assertion could have seen that.
   */
  it('leaves the spacing row alone in the views that still mean it', () => {
    for (const config of [buildConfig(), columnConfig()]) {
      expect(namesIn(config)).toContain('day_spacing');
      expect(namesIn(config)).toContain('event_spacing');
    }
  });
});

/**
 * The Events panel's opening run: the switches deciding which lines an event is made of, then
 * its state, its accent, its title and its markers, ahead of the styling of each line. Which
 * heading each sits under on a page is the registry's (`tests/editor-page-registry.test.ts`).
 */
describe('editor: the Events panel opening run', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'events')!;
    const names: string[] = [];

    for (const entry of walkSchema(panel.build({ view: config.view, config, language: 'en' }))) {
      // Stop at the first line's styling: what follows styles one line each.
      if (entry.node.name === 'show_end_time') break;
      names.push(entry.node.name);
    }

    return names;
  }

  /**
   * Pinned by value and in order, so a field arriving in or leaving the run fails here.
   */
  it('keeps state before accent and the title together', () => {
    // The default config resolves the accent mode to `custom`, so the conditional color
    // field is present — which is the shape the row was designed around.
    //
    // The content run leads, and its six switches are the reason the four groups below
    // can be emitted conditionally: what an event is made of is decided here, and each
    // group holds only the styling of a line that already exists. That run is why this
    // pin is the panel's whole visible body rather than three styling runs. Where the time
    // row goes sits directly under its switch, inside the run rather than in the Time group,
    // because that group is withheld while times are off and the choice still moves a
    // countdown-only row then.
    expect(namesIn(buildConfig())).toEqual([
      'show_labels',
      'show_time',
      'time_position',
      'show_location',
      'show_description',
      'show_countdown',
      'show_time_left',
      'show_progress_bar',
      'show_now_indicator',
      'now_color',
      'past_event_opacity',
      'accent_event_text',
      'accent_color_mode',
      'accent_color',
      'vertical_line_width',
      'event_background_opacity',
      'event_font_size',
      'event_color',
      'title_max_lines',
      'scroll_long_titles',
      'event_icon_vertical_alignment',
      'allday_badge_position',
    ]);
  });

  /**
   * The invariant the run was ordered around before it had headings, and the reason Accent
   * leads rather than follows Title: `accent_event_text` decides where the title's color
   * comes from, so meeting it after `event_color` means having already picked a color that
   * is being overridden. Grouping by subject could easily have inverted the two.
   */
  it('still asks whether text takes the accent before offering a text color', () => {
    for (const config of [buildConfig(), columnConfig(), gridConfig()]) {
      const names = namesIn(config);

      expect(names.indexOf('accent_event_text')).toBeLessThan(names.indexOf('event_color'));
    }
  });
});

describe('editor: the Time Range & Content panel', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'content')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))]
      .map((entry) => entry.node.name)
      .filter((name): name is string => Boolean(name));
  }

  it('shows the start-date control the stored value calls for, and only that one', () => {
    expect(namesIn(buildConfig())).not.toContain('start_date_offset');

    const fixed = namesIn(buildConfig({ start_date: '2026-01-01' }));
    expect(fixed).toContain('start_date_fixed');
    expect(fixed).not.toContain('start_date_offset');

    const offset = namesIn(buildConfig({ start_date: 'today+7' }));
    expect(offset).toContain('start_date_offset');
    expect(offset).not.toContain('start_date_fixed');
  });

  it('holds the offset field in place while a lone minus is typed', () => {
    const config = buildConfig({ start_date: '-7' });
    const previous = { ...(config as unknown as Record<string, unknown>) };
    const applied = applyFormChange(config, previous, { ...previous, start_date_offset: '-' }, {});

    // The panel is rebuilt from the configuration, which never saw the `-`, so the
    // control cannot be re-derived away mid-edit.
    expect(namesIn(applied.config)).toContain('start_date_offset');
    expect(applied.config.start_date).toBe('-7');
  });

  it('offers Language as one dropdown, with no code box beside it', () => {
    const config = buildConfig({ language: 'de' });
    expect(namesIn(config)).toContain('language_mode');
    expect(namesIn(config)).not.toContain('language');
  });

  /**
   * A view may start this option from a different default and not inherit, so a card
   * can show empty days while its top-level value says otherwise. Reading the top level
   * would hide the controls for something that is on screen.
   */
  it('offers the empty-day fields whenever empty days can actually appear', () => {
    expect(namesIn(buildConfig())).not.toContain('empty_day_text');
    expect(namesIn(buildConfig({ show_empty_days: true }))).toContain('empty_day_text');
    expect(namesIn(buildConfig({ show_empty_today: true }))).toContain('empty_day_text');
    expect(namesIn(columnConfig())).toContain('empty_day_text');
  });

  it('offers show_empty_today only while empty days are hidden', () => {
    // List ships empty days off, so the switch has something to do there.
    expect(namesIn(buildConfig())).toContain('show_empty_today');
    // With every empty day showing, today is already one of them: the switch is withheld
    // rather than offered as a no-op, at card level and in a view that ships them on.
    expect(namesIn(buildConfig({ show_empty_days: true }))).not.toContain('show_empty_today');
    expect(namesIn(columnConfig())).not.toContain('show_empty_today');
  });

  /**
   * The compact-mode group, and the one place where reading the code contradicted the
   * request.
   *
   * The group has no master switch. `compact_days_to_show` and `compact_events_to_show`
   * *are* compact mode — either one on its own switches it on — and
   * `compact_events_complete_days` is not a third limit but a modifier of the event
   * one: `groupEventsByDay` reads it only inside the branch guarded by a finite
   * `compact_events_to_show`. So the two numbers are never inert, and hiding them
   * behind the switch would hide the only live controls in the group.
   */
  it('always offers the two limits, which are what compact mode is', () => {
    const names = namesIn(buildConfig());

    expect(names).toContain('compact_days_to_show');
    expect(names).toContain('compact_events_to_show');
  });

  it('holds the complete-days modifier back until there is a limit to modify', () => {
    expect(namesIn(buildConfig())).not.toContain('compact_events_complete_days');
    expect(namesIn(buildConfig({ compact_events_to_show: 3 }))).toContain(
      'compact_events_complete_days',
    );
  });

  it('treats a zero limit as a limit, because the card does', () => {
    // `compact_events_to_show: 0` is a valid setting and the card honors it, so the
    // modifier is live. A truthiness test here would hide a control that is working.
    expect(namesIn(buildConfig({ compact_events_to_show: 0 }))).toContain(
      'compact_events_complete_days',
    );
  });

  it('offers no modifier for a day limit alone, which it does not modify', () => {
    expect(namesIn(buildConfig({ compact_days_to_show: 2 }))).not.toContain(
      'compact_events_complete_days',
    );
  });

  /**
   * The editor and the card must agree about what counts as a limit, and they do not
   * see the same value: the card normalizes on every `setConfig`, while the editor
   * merges the raw configuration over the defaults and nothing coerces it. A bare
   * `Number.isFinite` here would therefore answer a different question from the one
   * `groupEventsByDay` asks, in both directions.
   *
   * Built without `buildConfig`, deliberately — that helper normalizes, which is
   * exactly the step the editor does not take, so using it would hide the divergence
   * these two assert.
   */
  function asEditorSees(overrides: Record<string, unknown>): Types.Config {
    return {
      ...DEFAULT_CONFIG,
      entities: ['calendar.personal'],
      ...overrides,
    } as unknown as Types.Config;
  }

  it('offers the modifier for a limit YAML happened to quote', () => {
    // The card coerces `'3'` to 3 and caps events at three. Hiding the modifier here
    // would make it unreachable while the limit it modifies is actively working.
    expect(namesIn(asEditorSees({ compact_events_to_show: '3' }))).toContain(
      'compact_events_complete_days',
    );
  });

  it('offers no modifier for a value the card will discard', () => {
    // Below the minimum, so the card reduces it to "no limit". Offering the modifier
    // would be a control for something that is not happening.
    expect(namesIn(asEditorSees({ compact_events_to_show: -1 }))).not.toContain(
      'compact_events_complete_days',
    );
  });

  it('keeps a set modifier in the configuration while it is out of the schema', () => {
    // Dormant, not dead: clearing the event limit must not destroy a preference the
    // user gets back by setting one again.
    const config = buildConfig({
      compact_events_to_show: undefined,
      compact_events_complete_days: true,
    });

    expect(namesIn(config)).not.toContain('compact_events_complete_days');
    expect(toStoredConfig(config).compact_events_complete_days).toBe(true);
  });
});

describe('editor: the Card & Header panel', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'card')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))].map(
      (entry) => entry.node.name,
    );
  }

  /**
   * Pinned by value and in order. The toolbar's switches close the panel: the bar's own switch,
   * then the controls in the order the toolbar is read: the top row from start to end, the
   * filter leading as its default button does, then the date navigation in the row under it,
   * then the layouts the switcher offers, and last how large the row under it draws its
   * controls. The heading over them is the registry's.
   */
  it('closes the panel with the toolbar', () => {
    const head = ['title', 'title_font_size', 'title_color', 'background_color', 'now_next'];
    // Then what the card opens in, wide and narrow, and Year's settings, each on a page of its own.
    const narrow = [
      'starting_layout',
      ...['narrow', 'view'],
      ...['year', 'sources', 'start', 'modes', 'scrolling', 'months', 'start_month', 'max_rows'],
      ...['countdown', 'countdown_allday'],
    ];
    for (const view of VIEWS) {
      expect(namesIn(buildConfig({ view })), `${view} view`).toEqual([
        ...head,
        'toolbar',
        'show',
        ...narrow,
      ]);
      expect(
        namesIn(buildConfig({ view, toolbar: { show: true } })),
        `${view} view, toolbar on`,
      ).toEqual([
        ...head,
        'toolbar',
        'show',
        'legend',
        'add_event',
        'view_switcher',
        'mode_button',
        'reset',
        'refresh',
        'search',
        'overlay',
        'navigation',
        'view_switcher_layouts',
        'size',
        ...narrow,
      ]);
      // Which layouts the switcher offers is offered only while it is on.
      expect(
        namesIn(buildConfig({ view, toolbar: { show: true, view_switcher: false } })),
        `${view} view, toolbar on, switcher off`,
      ).not.toContain('view_switcher_layouts');
    }
  });
});

/** The full-size card's toolbar controls, built under `overlay.toolbar` while it is shown. */
const FULL_SIZE_CONTROLS = [
  'legend',
  'add_event',
  'view_switcher',
  'mode_button',
  'reset',
  'refresh',
  'search',
  'navigation',
  'view_switcher_layouts',
  'size',
];

describe('editor: the Actions & Refresh panel', () => {
  function namesIn(config: Types.Config): string[] {
    const panel = PANELS.find((entry) => entry.id === 'actions')!;
    return [...walkSchema(panel.build({ view: config.view, config, language: 'en' }))].map(
      (entry) => entry.node.name,
    );
  }

  const withEventTap = (action: string | null): Types.Config =>
    ({
      ...buildConfig(),
      event_tap_action: action === null ? null : { action },
    }) as unknown as Types.Config;

  /**
   * Pinned by value, both states. The event tap follows the hold rather than the tap it is
   * named after, the dialog's two switches sit directly under the dropdown that reveals
   * them, then the time fields' Minute Steps, then what the overlay opens with (drawn on the
   * Full-Size Settings page), and the refresh
   * pair closes the panel. No
   * headings: a split between card and event taps would misfile the hold, which runs on events
   * too.
   */
  it('orders the gestures card, day, event, then refresh, with the dialog switches by default', () => {
    expect(namesIn(buildConfig())).toEqual([
      'tap_action',
      'hold_action',
      'day_tap_action',
      'event_tap_action',
      'event_hold_action',
      'allow_event_edit',
      'allow_event_delete',
      'hover_highlight',
      'press_animation',
      'minute_step',
      'overlay',
      'view',
      'mode',
      'modes',
      'days_to_show',
      'day_tap_action',
      'size',
      'toolbar',
      'show',
      ...FULL_SIZE_CONTROLS,
      'idle_return',
      'minutes',
      'refresh_interval',
      'refresh_on_navigate',
    ]);
  });

  it('offers open_links in their place where events open nothing', () => {
    expect(namesIn(withEventTap('none'))).toEqual([
      'tap_action',
      'hold_action',
      'day_tap_action',
      'event_tap_action',
      'event_hold_action',
      'open_links',
      'hover_highlight',
      'press_animation',
      'minute_step',
      'overlay',
      'view',
      'mode',
      'modes',
      'days_to_show',
      'day_tap_action',
      'size',
      'toolbar',
      'show',
      ...FULL_SIZE_CONTROLS,
      'idle_return',
      'minutes',
      'refresh_interval',
      'refresh_on_navigate',
    ]);
  });

  /**
   * Links in rows reach only events that do nothing of their own, so the switch shows exactly
   * while both event actions read as nothing: `none`, a bare action, or one of the card's own.
   */
  it.each([
    ['none', 'none', true],
    [null, 'none', true],
    ['expand', 'add-event', true],
    ['details', 'none', false],
    ['none', 'details', false],
    ['url', 'none', false],
    ['none', 'perform-action', false],
    ['more-info', 'more-info', false],
  ])('shows open_links for event tap %s and hold %s: %s', (tap, hold, shown) => {
    const config = buildConfig({
      event_tap_action: tap === null ? null : { action: tap },
      event_hold_action: { action: hold },
    } as unknown as Partial<Types.Config>);
    expect(namesIn(config).includes('open_links')).toBe(shown);
  });

  it('keeps a stored open_links while its switch is out of the schema', () => {
    const config = { ...withEventTap('details'), open_links: true } as Types.Config;

    expect(namesIn(config)).not.toContain('open_links');
    expect(toStoredConfig(config).open_links).toBe(true);
  });

  it('offers the two dialog switches under the event actions once the tap opens details', () => {
    expect(namesIn(withEventTap('details'))).toEqual([
      'tap_action',
      'hold_action',
      'day_tap_action',
      'event_tap_action',
      'event_hold_action',
      'allow_event_edit',
      'allow_event_delete',
      'hover_highlight',
      'press_animation',
      'minute_step',
      'overlay',
      'view',
      'mode',
      'modes',
      'days_to_show',
      'day_tap_action',
      'size',
      'toolbar',
      'show',
      ...FULL_SIZE_CONTROLS,
      'idle_return',
      'minutes',
      'refresh_interval',
      'refresh_on_navigate',
    ]);
  });

  it('offers the two dialog switches once the event hold opens details', () => {
    const config = buildConfig({
      event_tap_action: { action: 'none' },
      event_hold_action: { action: 'details' },
    });
    expect(namesIn(config)).toEqual([
      'tap_action',
      'hold_action',
      'day_tap_action',
      'event_tap_action',
      'event_hold_action',
      'allow_event_edit',
      'allow_event_delete',
      'hover_highlight',
      'press_animation',
      'minute_step',
      'overlay',
      'view',
      'mode',
      'modes',
      'days_to_show',
      'day_tap_action',
      'size',
      'toolbar',
      'show',
      ...FULL_SIZE_CONTROLS,
      'idle_return',
      'minutes',
      'refresh_interval',
      'refresh_on_navigate',
    ]);
  });

  /**
   * Every action but `details`, each by name. None of them opens the event dialog, so the
   * switches could change nothing; offering them would invite the reading that turning one on
   * adds a way to edit. Home Assistant's actions run with the event's fields, `expand` is
   * nothing on an event, and a bare `event_tap_action:` is `null`.
   */
  it.each(['more-info', 'toggle', 'navigate', 'url', 'perform-action', 'assist', 'none', 'expand'])(
    'withholds the dialog switches while the event tap action is %s',
    (action) => {
      const names = namesIn(withEventTap(action));
      expect(names).toContain('event_tap_action');
      expect(names).not.toContain('allow_event_edit');
      expect(names).not.toContain('allow_event_delete');
    },
  );

  it('withholds the dialog switches for a bare event_tap_action', () => {
    const names = namesIn(withEventTap(null));
    expect(names).toContain('event_tap_action');
    expect(names).not.toContain('allow_event_edit');
    expect(names).not.toContain('allow_event_delete');
  });

  it('keeps a stored permission while its switch is out of the schema', () => {
    // Dormant, not dead, as with the compact modifier: setting the event tap back to
    // details must find the preference where the user left it.
    const config = { ...withEventTap('more-info'), allow_event_edit: false } as Types.Config;

    expect(namesIn(config)).not.toContain('allow_event_edit');
    expect(toStoredConfig(config).allow_event_edit).toBe(false);
  });

  it('builds the schema once per state rather than once per render', () => {
    // Fresh context and configuration objects each time, which is what defeats a memoizer
    // keyed on the context instead of on the one value the panel branches on.
    const panel = PANELS.find((entry) => entry.id === 'actions')!;
    const build = (config: Types.Config) => panel.build({ view: 'list', config, language: 'en' });

    expect(build(withEventTap('details'))).toBe(build(withEventTap('details')));
    expect(build(withEventTap('details'))).not.toBe(build(withEventTap('none')));
  });
});

/**
 * A list-only option says where it applies, beside the control, in the layouts it does not.
 */
describe('editor: a list-only option states its applicability', () => {
  it('annotates the compact event limit outside List', () => {
    const note = computeHelper('en', 'column', {
      name: 'compact_events_to_show',
      selector: { number: { min: 1 } },
    });

    expect(note).toMatch(/list layout/i);
  });
});

describe('editor: every panel writes a minimal configuration', () => {
  /**
   * The classic failure of an `ha-form` editor, and one that moving an existing editor onto
   * `ha-form` tends to introduce: the form hands back the whole merged object, so writing
   * it through persists every default into the user's YAML.
   */
  it('adds nothing to a configuration by rendering every panel against it', () => {
    for (const view of VIEWS) {
      const config = buildConfig({ view, entities: ['calendar.personal'] });
      const stored = toStoredConfig(config);

      expect(Object.keys(stored).sort(), `${view} view`).toEqual(
        view === DEFAULT_CONFIG.view ? ['entities'] : ['entities', 'view'],
      );
    }
  });

  it('removes a key again when its field is set back to the default', () => {
    const cases: Array<[string, unknown]> = [
      ['event_font_size', '20px'],
      ['show_location', false],
      ['refresh_interval', 60],
      ['title_max_lines', 3],
      ['week_separator_color', '#fff'],
    ];

    for (const [key, value] of cases) {
      const set = buildConfig({ [key]: value } as Partial<Types.Config>);
      expect(toStoredConfig(set), key).toHaveProperty(key);

      const cleared = buildConfig({
        [key]: DEFAULT_CONFIG[key as keyof Types.Config],
      } as Partial<Types.Config>);
      expect(toStoredConfig(cleared), key).not.toHaveProperty(key);
    }
  });
});

describe('editor: the write path over the whole configuration', () => {
  /**
   * A configuration with every top-level option set to something other than its
   * default, so that nothing is tested by accident of matching a default.
   */
  const VIEW_BLOCK_KEYS = new Set<string>(
    Object.values(VIEW_BLOCKS).map((block) => block.blockKey),
  );

  /**
   * A block whose single entry cannot be mistaken for the value it would inherit.
   *
   * 🚨 The strip drops a block entry equal to what the block would inherit from root, and
   * `everythingSet` flips every boolean at root — so a block written as
   * `{ show_location: false }` beside a root `show_location: false` is stripped to nothing
   * and the container reads as *lost*. Writing the shipped default instead guarantees the
   * pair differ, whatever the flip produced.
   *
   * Found on the registry rather than named, so a fourth view needs no edit here. Every
   * block shares `COLUMN_OVERRIDE_KEYS`, so a boolean member always exists; the assertion
   * says so rather than letting an empty block quietly weaken the test.
   *
   * @param blockKey - The block's YAML key
   * @returns A one-entry block that survives the strip
   */
  function blockThatSurvivesTheStrip(blockKey: string): Record<string, unknown> {
    const block = Object.values(VIEW_BLOCKS).find((entry) => entry.blockKey === blockKey);
    const key = block?.overrideKeys.find(
      (candidate) =>
        typeof (DEFAULT_CONFIG as unknown as Record<string, unknown>)[candidate] === 'boolean',
    );

    expect(key, `${blockKey} has no boolean override to write`).toBeDefined();

    return { [key!]: (DEFAULT_CONFIG as unknown as Record<string, unknown>)[key!] };
  }

  function everythingSet(): Types.Config {
    const custom: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
      if (key === 'entities') custom[key] = ['calendar.a'];
      else if (key === 'view') custom[key] = 'column';
      else if (key === 'weather') custom[key] = { ...(value as object), entity: 'weather.home' };
      else if (key === 'toolbar')
        custom[key] = { ...(value as object), show: true, view_switcher: false };
      else if (VIEW_BLOCK_KEYS.has(key)) custom[key] = blockThatSurvivesTheStrip(key);
      else if (key === 'tap_action' || key === 'hold_action' || key === 'event_tap_action')
        custom[key] = { action: 'navigate', navigation_path: '/x' };
      else if (typeof value === 'boolean') custom[key] = !value;
      else if (typeof value === 'number') custom[key] = value + 7;
      else if (typeof value === 'string') custom[key] = `${value}-x`;
      // `undefined` and `null` defaults, which any value differs from.
      else custom[key] = 'set';
    }

    return { ...DEFAULT_CONFIG, ...custom } as Types.Config;
  }

  /**
   * The other half of default-stripping, and the one that is easy to forget. Writing
   * too much bloats a configuration; writing too little destroys one. Every key the
   * user set differs from its default by construction here, so every one of them has
   * to survive.
   */
  it('drops nothing the user configured', () => {
    const config = everythingSet();
    const stored = toStoredConfig(config);

    const lost = Object.keys(config).filter((key) => !(key in stored));
    expect(lost).toEqual([]);
  });

  /**
   * Home Assistant answers a `config-changed` by feeding the configuration back in, so
   * the write path runs over its own output on every edit. If it were not a fixed
   * point, a configuration would drift a little further on each keystroke.
   */
  it('is a fixed point, so a configuration cannot drift by being edited', () => {
    const stored = toStoredConfig(everythingSet());
    const again = toStoredConfig({ ...DEFAULT_CONFIG, ...stored } as Types.Config);

    expect(again).toEqual(stored);
  });
});

describe('editor: fields that must survive being typed into', () => {
  /**
   * Three fields hold a value that the control editing them is derived from, so a
   * half-typed value re-derives the control away mid-word. `start_date_offset` is the
   * one the design named; these are the two found beside it.
   *
   * Types one character at a time through the real change handler, which is the only
   * way the failure shows: each keystroke individually looks harmless.
   */
  function type(
    config: Types.Config,
    field: string,
    keystrokes: ReadonlyArray<string>,
  ): { config: Types.Config; pending: Record<string, string> } {
    let current = config;
    let pending: Record<string, string> = {};

    for (const value of keystrokes) {
      const form = {
        ...(current as unknown as Record<string, unknown>),
        ...deriveSyntheticData(current, pending),
      };
      const applied = applyFormChange(current, form, { ...form, [field]: value }, pending);
      current = applied.config;
      pending = applied.pending;
    }

    return { config: current, pending };
  }

  function fieldNames(build: () => HaFormSchema[]): string[] {
    return [...walkSchema(build())].map((entry) => entry.node.name).filter(Boolean);
  }

  /**
   * The field must not be taken away under the cursor. Two mechanisms serve that now, and
   * which one applies depends on what is being typed.
   *
   * A word-shaped partial classifies as text since #573, so every keystroke of `star.png`
   * leaves the style on Custom and commits — the field stands because the classification
   * keeps it standing, not because the value was withheld. The cost is that the fragment
   * reaches the config on the way, which is what every other free-text field in the editor
   * already does.
   *
   * An `mdi:` partial is the case the hold still exists for: `mdi:c` classifies as an icon,
   * which *would* move the style to Icon and replace this field mid-word, so it is held
   * pending until the user leaves it.
   */
  it('keeps the custom indicator field standing while an image path is typed', () => {
    const start = buildConfig({ today_indicator: '⭐' });

    for (const partial of ['s', 'st', 'star', 'star.pn']) {
      const { config } = type(start, 'today_indicator_custom', [partial]);

      expect(config.today_indicator, partial).toBe(partial);
      expect(
        fieldNames(() => buildDayHeaderSchema({ view: 'list', config, language: 'en' })),
        partial,
      ).toContain('today_indicator_custom');
    }

    const done = type(start, 'today_indicator_custom', ['s', 'st', 'star', 'star.pn', 'star.png']);
    expect(done.config.today_indicator).toBe('star.png');
  });

  /**
   * The half the hold still covers, and the one that would actually lose the field.
   */
  it('holds an icon-shaped value rather than switching the style under the cursor', () => {
    const start = buildConfig({ today_indicator: '⭐' });

    for (const partial of ['mdi:c', 'mdi:cal', 'mdi:calendar']) {
      const { config, pending } = type(start, 'today_indicator_custom', [partial]);

      expect(config.today_indicator, partial).toBe('⭐');
      expect(pending.today_indicator_custom, partial).toBe(partial);
      expect(
        fieldNames(() => buildDayHeaderSchema({ view: 'list', config, language: 'en' })),
        partial,
      ).toContain('today_indicator_custom');
    }
  });

  /**
   * The four words the helper says are no text. Each names a built-in style in any casing
   * (`getTodayIndicatorType`), so typed here it is held, never stored as text and never moving
   * the style under the cursor. The helper said "or any text" until it was found untrue; the
   * pin is on what the field does and on the helper naming every word it refuses, every
   * language keeping the words as they are written in a config.
   */
  it('holds the built-in style words in any casing, as the helper says', () => {
    const start = buildConfig({ today_indicator: '⭐' });
    const keywords = ['tile', 'dot', 'pulse', 'glow'];

    const mixed = (keyword: string) =>
      [...keyword].map((letter, i) => (i % 2 ? letter : letter.toUpperCase())).join('');
    for (const word of keywords.flatMap((keyword) => [
      keyword,
      keyword.toUpperCase(),
      mixed(keyword),
    ])) {
      const { config, pending } = type(start, 'today_indicator_custom', [word]);

      expect(config.today_indicator, word).toBe('⭐');
      expect(pending.today_indicator_custom, word).toBe(word);
    }

    // Every language that translated the helper when it was rewritten, named, so one losing it
    // fails here rather than quietly falling back to English. en-GB has no override for it.
    // Read from the languages the editor registers, not from the folder: a stray copy beside
    // the files, such as a sync conflict's "de 2.json", is no language the editor can show.
    const translated = Object.fromEntries(
      Object.entries(EDITOR_LANGUAGE_STRINGS)
        .map(([language, strings]) => [language, strings['today_indicator_custom.helper']])
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    );
    expect(Object.keys(translated).sort()).toEqual([
      'de',
      'es',
      'et',
      'eu',
      'it',
      'ja',
      'ko',
      'lt',
      'lv',
      'nb',
      'pl',
      'sk',
      'sv',
    ]);
    const helpers = [EDITOR_STRINGS['today_indicator_custom.helper'], ...Object.values(translated)];
    for (const helper of helpers) {
      for (const keyword of keywords)
        expect(helper, helper).toMatch(new RegExp(`\\b${keyword}\\b`));
    }
  });

  /**
   * The same field accepts two kinds of value, and only the image half was covered above.
   * An emoji is complete the moment it is typed, so it commits on the first keystroke
   * rather than being held pending — the opposite of the image path, and the reason both
   * arms of the committability test need asserting. Mutation testing found that dropping
   * the emoji arm left every gate green while the editor silently refused to ever store an
   * emoji the user typed.
   */
  it('commits an emoji indicator on the keystroke that completes it', () => {
    const start = buildConfig({ today_indicator: 'star.png' });
    const typed = type(start, 'today_indicator_custom', ['⭐']);

    expect(typed.config.today_indicator).toBe('⭐');
    expect(typed.pending.today_indicator_custom ?? null).toBeNull();
  });

  /**
   * Home Assistant's text selector reports every keystroke and turns an emptied field
   * into `undefined`, so binding `card_height` directly would delete the measurement the
   * moment the box was cleared to retype it — and take the field with it, since the
   * height mode is derived from whether the key is set.
   */
  it('keeps the height field standing while its measurement is retyped', () => {
    const start = buildConfig({ card_height: '500px' });
    const cleared = type(start, 'fixed_height', ['']);

    expect(cleared.config.card_height).toBe('500px');
    expect(cleared.pending.fixed_height).toBe('');
    expect(
      fieldNames(() => buildLayoutSchema({ view: 'list', config: cleared.config, language: 'en' })),
    ).toContain('fixed_height');

    const retyped = type(start, 'fixed_height', ['', '4', '40', '400px']);
    expect(retyped.config.card_height).toBe('400px');
  });

  it('keeps the maximum-height field standing on the same terms', () => {
    const start = buildConfig({ card_height: 'auto', card_max_height: '600px' });
    const cleared = type(start, 'maximum_height', ['']);

    expect(cleared.config.card_max_height).toBe('600px');
    expect(
      fieldNames(() => buildLayoutSchema({ view: 'list', config: cleared.config, language: 'en' })),
    ).toContain('maximum_height');
  });

  /**
   * The assertions above hold whether or not the field is synthetic at all — clearing it
   * is meant to be a no-op, so a version that never handled the key passed them too. These
   * are the three that fail when it stops being synthetic: the field renders empty over a
   * configured maximum, a typed measurement never reaches `card_max_height`, and the synthetic
   * name itself is written into the user's YAML.
   */
  it('derives, commits and hides the maximum-height measurement', () => {
    const config = buildConfig({ card_height: 'auto', card_max_height: '600px' });
    const before = { ...config, ...deriveSyntheticData(config) } as Record<string, unknown>;
    expect(before.maximum_height).toBe('600px');

    const applied = applyFormChange(config, before, { ...before, maximum_height: '900px' }, {});
    const stored = toStoredConfig(applied.config);

    expect(stored.card_max_height).toBe('900px');
    expect(stored).not.toHaveProperty('maximum_height');
  });

  it('never lets a held measurement reach the stored configuration', () => {
    const { config, pending } = type(buildConfig({ card_height: '500px' }), 'fixed_height', ['']);

    expect(toStoredConfig(config).card_height).toBe('500px');
    expect(toStoredConfig(config)).not.toHaveProperty('fixed_height');
    expect(pending.fixed_height).toBe('');
  });
});

describe('editor: group headings resolve their own strings', () => {
  /**
   * `ha-form-expandable` asks for a group's description by calling the helper hook on
   * itself with **no path**, so a group whose string key differs from its config key —
   * `weather.date`, stored under `date` — is asked for under the bare name unless the
   * resolver prefers its title key.
   *
   * Left that way the helper is not merely missing: `date` and `event` are also keys in
   * the dormant `editor.*` sections, so the lookup succeeds and renders a word written
   * for the editor that was replaced.
   */
  it('resolves a group helper from the key its heading came from', () => {
    const config = buildConfig({
      view: 'column',
      weather: { entity: 'weather.home', position: 'both' },
    });

    const groups = PANELS.flatMap((panel) => [
      ...walkSchema(panel.build({ view: 'column', config, language: 'en' })),
    ]).filter((entry) => 'titleKey' in entry.node);

    expect(groups.length).toBeGreaterThan(8);

    for (const { node, path } of groups) {
      const titleKey = (node as { titleKey?: string }).titleKey!;
      const expected = EDITOR_STRINGS[`${titleKey}.helper`];
      if (expected === undefined) continue;

      // A group that states an applicability note on behalf of its children carries it
      // *after* its own helper, unlike a field, which carries its note first. The
      // difference is not cosmetic: a field's note qualifies a control the reader can
      // already see and name, whereas a group's would arrive before the reader knew what
      // the group was. What this asserts either way is which key the helper came from —
      // resolving from the wrong key produces a different string entirely, which is the
      // failure being guarded against.
      const helper = computeHelper('en', 'column', node, path);

      expect(helper, titleKey).toBeDefined();
      expect(
        helper!.startsWith(expected) || helper!.endsWith(expected),
        `${titleKey} resolved "${helper}"`,
      ).toBe(true);
    }
  });

  it('does not fall back to a bare key that belongs to the old namespace', () => {
    const config = buildConfig({ weather: { entity: 'weather.home', position: 'both' } });
    const groups = [
      ...walkSchema(
        PANELS.find((panel) => panel.id === 'weather')!.build({
          view: 'list',
          config,
          language: 'en',
        }),
      ),
    ].filter((entry) => 'titleKey' in entry.node);

    // `editor.date` and `editor.event` still exist in en.json and resolve to "Date" and
    // "Event" — the exact strings a bare-name fallback would render here.
    for (const { node, path } of groups) {
      expect(computeHelper('en', 'list', node, path)).not.toBe('Date');
      expect(computeHelper('en', 'list', node, path)).not.toBe('Event');
    }
  });
});

/** Reads a mounted form's schema. */
function schemaOf(form: Element): HaFormSchema[] {
  return (form as unknown as { schema: HaFormSchema[] }).schema;
}

/**
 * The weather block the card actually runs on, versus the one the editor binds.
 *
 * Every nested weather option resolves as `!== false` at render time, so an omitted
 * one draws as its default. Binding the stored block raw therefore showed the five
 * default-on toggles unchecked while the card drew them enabled.
 */
describe('editor: the weather block', () => {
  /** Mounts the editor on a raw config and returns the panel form data holding `weather`. */
  async function weatherFormData(weather: unknown): Promise<Record<string, unknown>> {
    const element = await mountEditor({ entities: ['calendar.a'], weather });
    // The upgrade writes a forecast for each of Agenda's views.
    await editLayout(element, 'list');
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    return valueOf(element, 'weather:weather') as Record<string, unknown>;
  }

  it('binds every defaulted option a minimal weather block leaves out', async () => {
    const element = await mountEditor({
      entities: ['calendar.a'],
      weather: { entity: 'weather.home', position: 'both' },
    });
    await editLayout(element, 'list');
    await openPanels(element);
    const bound = valueOf(element, 'weather:weather') as Record<string, unknown>;
    const defaults = DEFAULT_CONFIG.weather as unknown as Record<string, Record<string, unknown>>;
    const options = ['date', 'event'].flatMap((group) =>
      Object.keys(defaults[group]).map((option) => [group, option] as const),
    );
    // Each field's form holds its own value alone, so an option drawn nowhere is bound nowhere:
    // only the thresholds, which wait for Show UV Index.
    const drawn = options.filter(
      ([group, option]) => formOf(element, `weather:weather.${group}.${option}`) !== undefined,
    );
    expect(
      options
        .filter((each) => !drawn.includes(each))
        .map(([group, option]) => `${group}.${option}`),
    ).toEqual(['date.uv_index_threshold', 'event.uv_index_threshold']);

    const unbound = drawn
      .filter(
        ([group, option]) => (bound[group] as Record<string, unknown>)?.[option] === undefined,
      )
      .map(([group, option]) => `${group}.${option}`);
    expect(unbound).toEqual([]);
  });

  /**
   * The five the user would actually see wrong: each renders on, so an unbound one is a
   * toggle sitting off in the editor while the card draws it enabled.
   */
  it('shows the default-on toggles on, the way the card renders them', async () => {
    const bound = await weatherFormData({ entity: 'weather.home', position: 'both' });

    const date = bound.date as Record<string, unknown>;
    const event = bound.event as Record<string, unknown>;

    expect({
      date_conditions: date.show_conditions,
      date_high_temp: date.show_high_temp,
      event_conditions: event.show_conditions,
      event_temp: event.show_temp,
      event_fallback: event.daily_forecast_fallback,
    }).toEqual({
      date_conditions: true,
      date_high_temp: true,
      event_conditions: true,
      event_temp: true,
      event_fallback: true,
    });
  });

  it('binds the default position when the block omits it', async () => {
    const bound = await weatherFormData({ entity: 'weather.home' });

    expect(bound.position).toBe('date');
  });

  /** The one non-default position, which #443 made meaningful, must survive the merge. */
  it('keeps a position the user set', async () => {
    const bound = await weatherFormData({ entity: 'weather.home', position: 'none' });

    expect(bound.position).toBe('none');
  });
});

describe('editor: per-calendar settings', () => {
  const calendars = PANELS.find((panel) => panel.id === 'calendars')!;
  /** The per-calendar schema, as the Calendars panel declares it. */
  function entitySchema(config: Types.Config = buildConfig()) {
    return calendars.subforms!({ view: config.view, config, language: 'en' })[0];
  }

  /**
   * The names an entry's page draws: each of its fields is a form of its own there, so these
   * are what all of that entry's forms draw together.
   *
   * @param element - Editor
   * @param index - The entry's position in `entities`
   * @returns The top-level names of every form the entry draws
   */
  function entryNames(element: Awaited<ReturnType<typeof mountEditor>>, index: number): string[] {
    const forms = formsOf(element, entry(index));
    expect(forms.length, `entry ${index} draws no form`).toBeGreaterThan(0);
    return forms.flatMap((form) => schemaOf(form)).map((node) => node.name);
  }

  beforeEach(() => {
    clearCopiedSettings();
  });

  it('renders the forms of each configured calendar on its own entry page', async () => {
    const element = await mountEditor({ entities: ['calendar.a', 'calendar.b'] });
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    // An entry page draws one form per field, so the count is of which entries draw forms.
    expect([0, 1].map((index) => formsOf(element, entry(index)).length > 0)).toEqual([true, true]);
    expect(formsOf(element, entry())).toEqual([
      ...formsOf(element, entry(0)),
      ...formsOf(element, entry(1)),
    ]);
  });

  /**
   * The wiring, not the pure functions. Each calendar's page is narrowed to its own
   * label shape, which is the one place an entry page renders something other
   * than the schema the panel declares — so it is worth seeing it happen through the
   * element rather than only through `entitySchemaFor`.
   */
  it('narrows each calendar to its own label shape, through the chassis', async () => {
    // Under a profile already: an older card's lone icon label becomes its avatar (backlog item
    // 845).
    const element = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      profiles: [
        { id: 'home', calendars: [{ entity: 'calendar.a', label: 'mdi:home' }, 'calendar.b'] },
      ],
    });
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    const names = [0, 1].map((index) => entryNames(element, index));

    // The calendar with an icon label gets the picker and the icon color; the one with
    // no label at all gets neither, and its shape dropdown reads *None*.
    expect(names[0]).toContain('label_icon_color');
    expect(names[1]).not.toContain('label_icon_color');
    expect(names[1]).not.toContain('label');

    expect(valueOf(element, 'calendar:label_type', entry(1))).toBe('none');
  });

  /**
   * The same wiring one shape over, and it needs its own test rather than trusting the one
   * above. `entitySchemaFor` takes the image source as its **sixth** positional parameter,
   * every parameter after the second has a default, and the two arguments either side of it
   * are also a string and a boolean — so dropping it here compiles, lints, typechecks, and
   * leaves the person picker permanently unrendered while every schema-level test of it still
   * passes. Checked by dropping it: 2810 unit tests, none of them noticed.
   */
  it('renders the person picker for a calendar labeled with a person, through the chassis', async () => {
    // Under a profile already: an older card's person or picture label becomes its avatar.
    const element = await mountEditor({
      config_version: CURRENT_CONFIG_VERSION,
      profiles: [
        {
          id: 'home',
          calendars: [
            { entity: 'calendar.a', label: 'person.anna' },
            { entity: 'calendar.b', label: '/local/work.png' },
          ],
        },
      ],
    });
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    const first = formOf(element, 'calendar:label', entry(0))!;

    const person = schemaOf(first).find((node) => node.name === 'label')!;
    expect(entryNames(element, 0)).toContain('label_image_source');
    expect('selector' in person && 'entity' in person.selector, 'person mode wants a picker').toBe(
      true,
    );

    // The other mode through the same wiring, so the assertion above is about the source
    // rather than about every image label getting a picker.
    const typed = schemaOf(formOf(element, 'calendar:label', entry(1))!).find(
      (node) => node.name === 'label',
    )!;
    expect('selector' in typed && 'text' in typed.selector, 'custom mode wants a text box').toBe(
      true,
    );
  });

  it('stores a label chosen through the shape dropdown, through the chassis', async () => {
    // Every setting the page can draw, so the icon color shows as the shape opens it.
    const element = await mountEditor(
      {
        config_version: CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'a', calendars: ['calendar.a'] }],
      },
      { every: true },
    );
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      const config = (event as CustomEvent).detail.config as Types.Config;
      dispatched.push(config as unknown as Record<string, unknown>);
      element.setConfig(config);
    });

    await changeField(element, 'calendar:label_type', 'icon', entry(0));

    // The shape is what is stored; nothing is seeded into the picker for the user to
    // clear first. It has to be stored here, because an icon shape with no icon in it
    // is exactly the state reading the value back cannot express.
    expect(dispatched.slice(-1)[0]!.profiles).toEqual([
      { id: 'a', calendars: [{ entity: 'calendar.a', label_type: 'icon' }] },
    ]);

    // The picker is now on screen, empty, with the color that only applies to it, once opened.
    await unfoldAll(element);
    expect(entryNames(element, 0)).toContain('label_icon_color');

    expect(valueOf(element, 'calendar:label_type', entry(0))).toBe('icon');
    expect(valueOf(element, 'calendar:label', entry(0)) ?? '').toBe('');
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  /**
   * The reported bug, as reported: pick *Text or Emoji*, type a label, clear it, and the
   * field vanishes and the dropdown snaps back to *None* — so a custom label can never
   * be typed at all.
   *
   * The cause is that the shape used to be read off the value, where an empty string and
   * an absent label are the same thing. Clearing the box therefore removed the key, which
   * re-derived the shape as *None* and took the box away mid-edit. Clearing a field is a
   * legitimate step on the way to typing another value, so the model has to be able to
   * hold "a text label, currently empty" — which is what `label_type` is for.
   *
   * Driven through the element rather than through `fromEntityFormData`, because the bug
   * is in the round trip: each keystroke stores a config, the element re-derives the form
   * from it, and it is that second half that dropped the field.
   */
  it('keeps the label field on screen while the text is cleared and retyped', async () => {
    const element = await mountEditor({ entities: ['calendar.a'] });
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    element.addEventListener('config-changed', (event) => {
      element.setConfig((event as CustomEvent).detail.config as Types.Config);
    });

    /** The names the one calendar's page is currently rendering. */
    const rendered = () => entryNames(element, 0);

    await changeField(element, 'calendar:label_type', 'text', entry(0));

    // Choosing the shape is enough to put the field on screen. It arrives empty: a seeded
    // value only ever existed to stop the shape deriving straight back to *None*, and an
    // explicit shape does not need one.
    expect(rendered()).toContain('label');
    expect(valueOf(element, 'calendar:label_type', entry(0))).toBe('text');
    expect(valueOf(element, 'calendar:label', entry(0)) ?? '').toBe('');

    await changeField(element, 'calendar:label', 'Fam', entry(0));
    expect(valueOf(element, 'calendar:label', entry(0))).toBe('Fam');

    // The step that used to break it.
    await changeField(element, 'calendar:label', '', entry(0));

    expect(rendered(), 'the field survived being cleared').toContain('label');
    expect(valueOf(element, 'calendar:label_type', entry(0)), 'the shape did not snap back').toBe(
      'text',
    );

    // And the user can now type the label they wanted all along.
    await changeField(element, 'calendar:label', 'Familienkalender', entry(0));
    expect(valueOf(element, 'calendar:label', entry(0))).toBe('Familienkalender');
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  /**
   * The same failure one door along. An icon label's color field is shown only while the
   * label *is* an icon, so clearing the icon picker to choose another one used to remove
   * the label, re-derive the shape as *None*, and take both controls away at once.
   */
  it('keeps the icon picker and its color on screen while the icon is cleared', async () => {
    const element = await mountEditor(
      {
        config_version: CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'home', calendars: [{ entity: 'calendar.a', label: 'mdi:home' }] }],
      },
      // Every setting the page can draw, so the icon color stays drawn as the icon is cleared.
      { every: true },
    );
    // Visits every page, each entry's included, as this reads forms across the editor.
    await openPanels(element);

    element.addEventListener('config-changed', (event) => {
      element.setConfig((event as CustomEvent).detail.config as Types.Config);
    });

    await changeField(element, 'calendar:label', '', entry(0));
    await unfoldAll(element);

    const names = entryNames(element, 0);

    expect(names, 'the picker survived being cleared').toContain('label');
    expect(names, 'so did the icon color').toContain('label_icon_color');
    expect(valueOf(element, 'calendar:label_type', entry(0))).toBe('icon');
  });

  it('offers every per-calendar option the card reads', () => {
    const offered = [...walkSchema(entitySchema().schema)]
      // Section headings are `constant` nodes, not options — they configure nothing and
      // are never written. The headings themselves are pinned separately below.
      .filter((entry) => !('type' in entry.node && entry.node.type === 'constant'))
      .map((entry) => entry.node.name)
      .filter(Boolean);

    // Every member of `EntityConfig` except the entity id itself, which is the business of
    // Add Calendar and the entry page's Calendar rather than a setting of the calendar's, and
    // the chip, Hidden by Default, the lane and the conditions, which are its profile's and set on
    // the profile's page (DESIGN A28) — plus
    // `label_type`,
    // `accent_color_mode`, `label_icon_source`, `label_image_source` and `year_pattern_mode`, which are not config
    // keys at all. Each names which of several shapes one value holds, or where it comes
    // from, exactly as `today_indicator_style` does at card level, and none is ever written
    // to the stored configuration.
    expect(offered.sort()).toEqual(
      [
        'accent_color',
        'accent_color_mode',
        'allday_expires_at',
        'event_type',
        'allowlist',
        'blocklist',
        'color',
        'compact_events_to_show',
        'countdown_exact_days',
        'countdown_max_days',
        'day_tint',
        'days_of_week',
        'filter_field',
        'filter_match',
        'label',
        'label_icon_color',
        'label_icon_source',
        'label_image_size',
        'label_image_source',
        'label_type',
        'location_icon',
        'name',
        'private',
        'replace_field',
        'replace_pattern',
        'replace_with',
        'show_countdown',
        'show_avatar',
        'show_countdown_allday',
        'show_description',
        'show_location',
        'show_time',
        'show_time_left',
        'show_weather',
        'split_multiday_events',
        'starts_after',
        'starts_before',
        'text_scale',
        'multiday_banners',
        'year_field',
        'year_pattern',
        'year_pattern_mode',
      ].sort(),
    );
  });

  /**
   * The defect in the editor this replaces, and the reason four of these are dropdowns.
   *
   * The card reads them presence-first — `getEntitySetting(…) ?? config.show_time`
   * (`buildEventPresentation` in `presentation.ts`), and `typeof … !== 'undefined'` for
   * the split (`shouldSplitEvent` in `events.ts`) — so absent means *follow the card*. Bound to a checkbox, that
   * state renders as "off", which is a different instruction, and the first touch
   * writes a literal `false` that no checkbox can take back.
   */
  it('offers a third state for the options that may be left to the card', () => {
    const inheritable = [
      'show_time',
      'show_location',
      'show_description',
      'split_multiday_events',
      'multiday_banners',
    ];

    for (const name of inheritable) {
      const node = [...walkSchema(entitySchema().schema)].find(
        (entry) => entry.node.name === name,
      )!.node;

      expect('selector' in node && 'select' in node.selector, name).toBe(true);

      const selector = (node as unknown as { selector: { select: { options: SelectOption[] } } })
        .selector;
      expect(
        selector.select.options.map((option) => option.value),
        name,
      ).toHaveLength(3);
      expect(selector.select.options[0].value, name).toBe('inherit');
    }
  });

  it('reads an unset option back as inheriting rather than as off', () => {
    const data = toEntityFormData({ entity: 'calendar.a', label: 'Work' });

    expect(data.show_time).toBe('inherit');
    expect(data.show_location).toBe('inherit');
    expect(data.split_multiday_events).toBe('inherit');
  });

  it('round-trips the three states of an inheritable option', () => {
    const cases: Array<[unknown, string]> = [
      [undefined, 'inherit'],
      [true, 'show'],
      [false, 'hide'],
    ];

    for (const [stored, offered] of cases) {
      const entry =
        stored === undefined
          ? { entity: 'calendar.a' }
          : ({ entity: 'calendar.a', show_time: stored } as Types.EntityConfig);

      expect(toEntityFormData(entry).show_time, String(stored)).toBe(offered);

      const written = fromEntityFormData('calendar.a', { show_time: offered });
      if (stored === undefined) {
        expect(written, String(stored)).toBe('calendar.a');
      } else {
        expect(written, String(stored)).toEqual({ entity: 'calendar.a', show_time: stored });
      }
    }
  });

  /**
   * `show_weather` can only take weather away, since `weather.position` decides whether events
   * get any, so its dropdown has two entries where its neighbors have three. Not in the list
   * above, which requires three.
   */
  it('offers the weather beside events as Follow the card or Never show', () => {
    const node = [...walkSchema(entitySchema().schema)].find(
      (entry) => entry.node.name === 'show_weather',
    )!.node;
    const selector = (node as unknown as { selector: { select: { options: SelectOption[] } } })
      .selector;

    expect(selector.select.options.map((option) => option.value)).toEqual(['inherit', 'hide']);
  });

  it('stores only what Never show says for the weather beside events', () => {
    expect(toEntityFormData({ entity: 'calendar.a' }).show_weather).toBe('inherit');
    expect(fromEntityFormData('calendar.a', { show_weather: 'inherit' })).toBe('calendar.a');

    const off = { entity: 'calendar.a', show_weather: false } as Types.EntityConfig;
    expect(toEntityFormData(off).show_weather).toBe('hide');
    expect(fromEntityFormData('calendar.a', { show_weather: 'hide' })).toEqual(off);

    // Back to Follow the card is the user's own answer, so the line goes.
    expect(fromEntityFormData('calendar.a', { show_weather: 'inherit' }, off)).toBe('calendar.a');
  });

  /**
   * `show_weather: true` is valid YAML the dropdown has no entry for, and the panel shows it as
   * Follow the card. An edit to another field must not delete the line the user wrote.
   */
  it('keeps an authored show_weather: true through an edit to another field', () => {
    const entities: Array<string | Types.EntityConfig> = [
      { entity: 'calendar.a', show_weather: true },
    ];
    const data = toEntityFormData(entities[0], entities);
    expect(data.show_weather).toBe('inherit');

    const next = writeEntity(entities, 0, { ...data, color: '#ff0000' });

    expect(next[0]).toEqual({ entity: 'calendar.a', show_weather: true, color: '#ff0000' });
    expect(fromEntityFormData('calendar.a', { show_weather: 'hide' }, entities[0])).toEqual({
      entity: 'calendar.a',
      show_weather: false,
    });
  });

  it('keeps a written field default until another field is chosen, then the default stores nothing', () => {
    const written = {
      entity: 'calendar.a',
      filter_field: 'title',
      replace_field: 'title',
      year_pattern: 'born (\\d{4})',
      year_field: 'description',
    } as Types.EntityConfig;
    const data = toEntityFormData(written, [written]);
    expect(data.year_pattern_mode).toBe('custom');
    expect([data.filter_field, data.replace_field, data.year_field]).toEqual([
      'title',
      'title',
      'description',
    ]);

    expect(writeEntity([written], 0, data)[0]).toEqual(written);

    const moved = fromEntityFormData(
      'calendar.a',
      { ...data, filter_field: 'location', replace_field: 'description', year_field: 'title' },
      written,
    );
    expect(moved).toEqual({
      entity: 'calendar.a',
      filter_field: 'location',
      replace_field: 'description',
      year_pattern: 'born (\\d{4})',
      year_field: 'title',
    });
    // Choosing the default Year Pattern drops the custom pattern and its field with it.
    expect(
      fromEntityFormData(
        'calendar.a',
        {
          filter_field: 'title',
          replace_field: 'title',
          year_pattern_mode: 'default',
          year_field: 'description',
        },
        moved,
      ),
    ).toBe('calendar.a');
  });

  it('offers the weather switch only on a card that draws weather beside events', () => {
    const declared = entitySchema().schema;
    const names = (showsEventWeather: boolean) =>
      entitySchemaFor(declared, 'text', 'custom', 'custom', true, 'custom', showsEventWeather)
        .map((node) => node.name)
        .filter((name) => name === 'show_weather');

    expect(names(true)).toEqual(['show_weather']);
    expect(names(false)).toEqual([]);
  });

  /**
   * The split shares the tristate machinery but not its vocabulary: its two
   * decided states are offered as `split` and `whole` rather than `show` and
   * `hide`, and those two words are mapped in a second table. The round-trip
   * above covers only the `show`/`hide` pair, so both split words could be
   * dropped from that table with every gate green — after which choosing
   * "Split" in the editor writes nothing at all, and the calendar silently
   * keeps inheriting from the card.
   */
  it('round-trips the two decided states of the split', () => {
    const cases: Array<[boolean, string]> = [
      [true, 'split'],
      [false, 'whole'],
    ];

    for (const [stored, offered] of cases) {
      const entry = {
        entity: 'calendar.a',
        split_multiday_events: stored,
      } as Types.EntityConfig;

      expect(toEntityFormData(entry).split_multiday_events, offered).toBe(offered);
      expect(fromEntityFormData('calendar.a', { split_multiday_events: offered }), offered).toEqual(
        { entity: 'calendar.a', split_multiday_events: stored },
      );
    }
  });

  // The grid's banner has its own two words for the same reason the split does, and the same
  // hazard: drop either from the table and choosing it writes nothing.
  it('round-trips the two decided states of the grid banner', () => {
    const cases: Array<[boolean, string]> = [
      [true, 'banner'],
      [false, 'blocks'],
    ];

    for (const [stored, offered] of cases) {
      const entry = { entity: 'calendar.a', multiday_banners: stored } as Types.EntityConfig;

      expect(toEntityFormData(entry).multiday_banners, offered).toBe(offered);
      expect(fromEntityFormData('calendar.a', { multiday_banners: offered }), offered).toEqual({
        entity: 'calendar.a',
        multiday_banners: stored,
      });
    }
    expect(toEntityFormData({ entity: 'calendar.a' }).multiday_banners).toBe('inherit');
  });

  /**
   * Both tristate tables, pinned by value.
   *
   * 🚨 The mapping table is keyed by **option** and must stay that way. Flat — one
   * value→stored map shared by every option — it can only hold booleans, and `event_type`
   * stores strings; widening it makes the dropdown values a shared namespace across
   * unrelated options. `hide` already means `false` to three options here, and this key
   * was first drafted with values `all` / `only` / `hide`: flat, its `hide` would have
   * read back as `inherit` and the next write would have dropped the key, so a configured
   * filter would vanish from the user's YAML on their first visit to the editor.
   *
   * Pinned by value in both directions rather than walked, because walking a table's own
   * keys cannot notice a key leaving it: delete an entry and the loop runs one fewer time
   * while every assertion still passes. That failure is silent here — a dropped option
   * stops being offered, and a dropped value stops being storable — so `toEqual` on the
   * whole shape is the only form that fails in both directions.
   */
  it('pins the vocabulary and the stored form of every inheritable option', () => {
    expect(ENTITY_TRISTATE_VALUES).toEqual({
      show_time: ['inherit', 'show', 'hide'],
      show_location: ['inherit', 'show', 'hide'],
      show_description: ['inherit', 'show', 'hide'],
      show_countdown: ['inherit', 'show', 'once_per_day', 'hide'],
      show_countdown_allday: ['inherit', 'show', 'hide'],
      countdown_exact_days: ['inherit', 'days', 'natural'],
      show_time_left: ['inherit', 'show', 'hide'],
      show_weather: ['inherit', 'hide'],
      split_multiday_events: ['inherit', 'split', 'whole'],
      multiday_banners: ['inherit', 'banner', 'blocks'],
      event_type: ['inherit', 'all', 'timed', 'all_day'],
      days_of_week: ['inherit', 'weekdays', 'weekends'],
      filter_field: ['title', 'location', 'description'],
      filter_match: ['anywhere', 'whole_words', 'start'],
      replace_field: ['title', 'location', 'description'],
      year_field: ['description', 'title'],
    });

    expect(ENTITY_TRISTATE_STORED).toEqual({
      show_time: { inherit: undefined, show: true, hide: false },
      show_location: { inherit: undefined, show: true, hide: false },
      show_description: { inherit: undefined, show: true, hide: false },
      show_countdown: {
        inherit: undefined,
        show: true,
        once_per_day: 'once_per_day',
        hide: false,
      },
      show_countdown_allday: { inherit: undefined, show: true, hide: false },
      countdown_exact_days: { inherit: undefined, days: true, natural: false },
      show_time_left: { inherit: undefined, show: true, hide: false },
      show_weather: { inherit: undefined, hide: false },
      split_multiday_events: { inherit: undefined, split: true, whole: false },
      multiday_banners: { inherit: undefined, banner: true, blocks: false },
      event_type: { inherit: undefined, all: 'all', timed: 'timed', all_day: 'all_day' },
      days_of_week: { inherit: undefined, weekdays: 'weekdays', weekends: 'weekends' },
      filter_field: { title: undefined, location: 'location', description: 'description' },
      filter_match: { anywhere: undefined, whole_words: 'whole_words', start: 'start' },
      replace_field: { title: undefined, location: 'location', description: 'description' },
      year_field: { description: undefined, title: 'title' },
    });

    // Pinned by value for the same reason as the two above, and with the same consequence
    // if it shrinks: `filter_field` losing its entry sends an explicit `filter_field:
    // title` back to `inherit`, which that dropdown does not offer, and the control renders
    // blank. `replace_field` and `year_field` are here for the same reason and carry the
    // same risk. Every other option is absent here deliberately — `inherit` is their fallback.
    expect(ENTITY_TRISTATE_DEFAULT).toEqual({
      filter_field: 'title',
      filter_match: 'anywhere',
      replace_field: 'title',
      year_field: 'description',
    });

    // Every offered value must be storable, and nothing may be storable that is not
    // offered. Two tables describing one control drift apart silently otherwise: an
    // unmapped value stores nothing and the dropdown snaps back, and a mapped value with
    // no option is dead weight nobody can reach.
    for (const [name, values] of Object.entries(ENTITY_TRISTATE_VALUES)) {
      expect(Object.keys(ENTITY_TRISTATE_STORED[name]).sort(), name).toEqual([...values].sort());
    }

    // The third direction, which the two above cannot see: a named fallback must be a
    // value its own dropdown offers, or it selects something that is not there.
    for (const [name, fallback] of Object.entries(ENTITY_TRISTATE_DEFAULT)) {
      expect(ENTITY_TRISTATE_VALUES[name], name).toContain(fallback);
    }
  });

  /**
   * The three states of `filter_field`, and the fourth case that has no state of its own.
   *
   * `filter_field` is the first per-calendar option whose absent value is a *named* choice
   * rather than "leave it to the card", so `title` both stands for absent and stores
   * nothing. That makes four inputs to check against three dropdown entries, and the
   * asymmetric one — a calendar carrying an explicit `filter_field: title` — is the case a
   * naive mapping gets wrong: it matches no stored form, and before `ENTITY_TRISTATE_DEFAULT`
   * it fell through to `inherit`, a value this dropdown does not offer, leaving the control
   * blank and the next write dropping the key.
   */
  it('shows the right field back for all four ways a calendar can carry one', () => {
    const shown = (entry: Record<string, unknown>) =>
      toEntityFormData({ entity: 'calendar.work', ...entry } as Types.EntityConfig).filter_field;

    expect(shown({}), 'absent means the title').toBe('title');
    expect(shown({ filter_field: 'title' }), 'written out, it still means the title').toBe('title');
    expect(shown({ filter_field: 'location' })).toBe('location');
    expect(shown({ filter_field: 'description' })).toBe('description');

    // And back out again. Only the two non-default fields are written, so choosing the
    // title leaves no key behind rather than putting `filter_field: title` into the YAML of
    // every calendar whose panel is ever opened.
    const stored = (value: string) =>
      fromEntityFormData('calendar.work', { entity: 'calendar.work', filter_field: value });

    expect(stored('title')).toBe('calendar.work');
    expect(stored('location')).toEqual({ entity: 'calendar.work', filter_field: 'location' });
    expect(stored('description')).toEqual({
      entity: 'calendar.work',
      filter_field: 'description',
    });
  });

  /**
   * `event_type` is the first inheritable option whose decided states store **strings**
   * rather than booleans, and the first with four states rather than three. Both are why
   * the mapping table had to become per-option; this round-trip is what proves each state
   * survives the trip out to the form and back.
   */
  it('round-trips the three decided states of the event type', () => {
    const cases: Array<[Types.EventType, string]> = [
      ['all', 'all'],
      ['timed', 'timed'],
      ['all_day', 'all_day'],
    ];

    for (const [stored, offered] of cases) {
      const entry = { entity: 'calendar.a', event_type: stored } as Types.EntityConfig;

      expect(toEntityFormData(entry).event_type, offered).toBe(offered);
      expect(fromEntityFormData('calendar.a', { event_type: offered }), offered).toEqual({
        entity: 'calendar.a',
        event_type: stored,
      });
    }

    // The absent key, which must read back as inheriting and be written as nothing at all
    // — not as `all`, which would pin the calendar against a later card-level change.
    expect(toEntityFormData({ entity: 'calendar.a' }).event_type).toBe('inherit');
    expect(fromEntityFormData('calendar.a', { event_type: 'inherit' })).toBe('calendar.a');
  });

  it('writes a bare entity id for a calendar that carries no settings', () => {
    expect(fromEntityFormData('calendar.a', { label: '', color: '', show_time: 'inherit' })).toBe(
      'calendar.a',
    );
  });

  /**
   * E12 — the label's shape.
   *
   * `label` holds four shapes in one key and `renderLabel` decides which by looking at
   * the value, so the dropdown is derived rather than stored. What these pin is the one
   * thing that cannot be got from the value alone: whether the user moved the *dropdown*
   * or edited the *value*, which arrive identically because `ha-form` reports only that
   * the form changed. The stored entry is what separates them.
   */
  it('derives the label shape from the value rather than storing one', () => {
    expect(toEntityFormData({ entity: 'calendar.a' }).label_type).toBe('none');
    expect(toEntityFormData({ entity: 'calendar.a', label: 'Work' }).label_type).toBe('text');
    expect(toEntityFormData({ entity: 'calendar.a', label: '🎉' }).label_type).toBe('text');
    expect(toEntityFormData({ entity: 'calendar.a', label: 'mdi:home' }).label_type).toBe('icon');
    expect(toEntityFormData({ entity: 'calendar.a', label: '/local/a.png' }).label_type).toBe(
      'image',
    );
  });

  it('never writes the shape dropdown into the configuration', () => {
    const written = fromEntityFormData(
      'calendar.a',
      { label_type: 'text', label: 'Work' },
      { entity: 'calendar.a', label: 'Work' },
    );

    expect(written).toEqual({ entity: 'calendar.a', label: 'Work' });
  });

  it('gives the icon shape a picker, and the others a text box', () => {
    const declared = entitySchema().schema;

    const shapes: Array<[string, string[]]> = [
      ['none', []],
      ['text', ['label']],
      ['image', ['label']],
      ['icon', ['label', 'label_icon_color']],
    ];

    for (const [type, expected] of shapes) {
      const narrowed = entitySchemaFor(declared, type);
      const labelFieldNames = [...walkSchema(narrowed)]
        .map((entry) => entry.node.name)
        .filter((name) => name === 'label' || name === 'label_icon_color');

      expect(labelFieldNames, type).toEqual(expected);
    }

    const iconNode = [...walkSchema(entitySchemaFor(declared, 'icon'))].find(
      (entry) => entry.node.name === 'label',
    )!.node;
    expect('selector' in iconNode && 'icon' in iconNode.selector, 'icon shape gets a picker').toBe(
      true,
    );

    const textNode = [...walkSchema(entitySchemaFor(declared, 'text'))].find(
      (entry) => entry.node.name === 'label',
    )!.node;
    expect('selector' in textNode && 'text' in textNode.selector).toBe(true);
  });

  /**
   * The color did nothing unless the label was an icon, and said so in a helper under
   * every calendar. Shown only where it applies, the sentence is no longer needed.
   */
  it('shows the label icon color only where there is an icon to color', () => {
    const declared = entitySchema().schema;

    for (const type of ['none', 'text', 'image']) {
      const names = [...walkSchema(entitySchemaFor(declared, type))].map(
        (entry) => entry.node.name,
      );
      expect(names, type).not.toContain('label_icon_color');
    }
  });

  /**
   * The icon replaces the marker on the location row. With no location row there is no
   * marker, so the picker decorates nothing and the editor is claiming to control something
   * it does not — the same reason `accent_color` goes when the mode is not `custom`, and
   * what the card-level panel already does with every location styling option.
   *
   * Both states, both directions, because the tri-state is the part that is easy to get
   * wrong: an explicit `hide` on the calendar, and an absent value deferring to a card that
   * has locations off.
   */
  it('shows the location icon only where there is a location row to put it on', () => {
    const declared = entitySchema().schema;

    const names = (entry: string | Types.EntityConfig, config: Types.Config): string[] =>
      [
        ...walkSchema(
          entitySchemaFor(
            declared,
            'none',
            'inherit',
            'custom',
            showsLocation(entry, config, config.view === 'column' ? 'column' : 'list'),
          ),
        ),
      ].map((node) => node.node.name);

    const shown = buildConfig({ show_location: true });
    const hidden = buildConfig({ show_location: false });

    // The calendar decides for itself.
    expect(names({ entity: 'calendar.a', show_location: true }, hidden)).toContain('location_icon');
    expect(names({ entity: 'calendar.a', show_location: false }, shown)).not.toContain(
      'location_icon',
    );

    // Or defers, and the card's answer is the one that counts.
    expect(names('calendar.a', shown)).toContain('location_icon');
    expect(names('calendar.a', hidden)).not.toContain('location_icon');
  });

  /**
   * `show_location` is a `COLUMN_OVERRIDE_KEYS` member, so "what the card does" is a
   * different answer per view. Reading the top-level value would offer the picker on a
   * column card that draws no locations, and hide it on a list card that does.
   */
  it('resolves the card-level answer for the view being edited', () => {
    const config = buildConfig({
      view: 'column',
      show_location: true,
      column: { show_location: false },
    } as unknown as Partial<Types.Config>);

    expect(showsLocation('calendar.a', config, 'column')).toBe(false);
    expect(showsLocation('calendar.a', config, 'list')).toBe(true);
  });

  /**
   * The risk the gate above introduces, and the reason it is acceptable.
   *
   * Hiding a control that still has a stored value is only safe because the form is fed
   * `toEntityFormData(entry)` — the whole stored calendar, not the narrowed schema — and
   * `ha-form` hands that whole object back on every keystroke. So the icon rides through an
   * edit to any other field on the panel and is waiting when locations come back on.
   *
   * Were that not true, the gate would silently delete a setting the moment the user
   * touched anything else, which is a worse bug than the inert control it removes.
   */
  it('keeps a hidden location icon through an edit to another field', () => {
    const entry: Types.EntityConfig = {
      entity: 'calendar.a',
      show_location: false,
      location_icon: 'mdi:microsoft-teams',
    };

    // The premise: with locations off, the picker is not on screen.
    const config = buildConfig({ show_location: true });
    const narrowed = entitySchemaFor(
      entitySchema().schema,
      'none',
      'inherit',
      'custom',
      showsLocation(entry, config, 'list'),
    );
    expect([...walkSchema(narrowed)].map((node) => node.node.name)).not.toContain('location_icon');

    // The consequence: editing something else does not take the icon with it.
    const data = { ...toEntityFormData(entry), blocklist: 'Private' };
    const written = fromEntityFormData('calendar.a', data, entry) as Types.EntityConfig;

    expect(written.location_icon).toBe('mdi:microsoft-teams');
    expect(written.show_location).toBe(false);
    expect(written.blocklist).toBe('Private');
  });

  /**
   * Choosing a shape used to seed a value — `📅`, `mdi:calendar` — for one reason only:
   * the shape was read back off the value, so an unfilled shape read as *None* and the
   * control vanished on the keystroke that opened it. With the shape stored there is
   * nothing to prop up, and the prop was in the way: the seed had to be deleted before
   * a real label could be typed, and deleting it was the act that broke the field.
   *
   * So a chosen shape arrives empty, and it is the shape that is stored rather than a
   * value nobody asked for.
   */
  it('stores the chosen shape rather than seeding a value for it', () => {
    const chosen = fromEntityFormData(
      'calendar.a',
      { label_type: 'icon', label: '' },
      { entity: 'calendar.a' },
    ) as Types.EntityConfig;

    expect(chosen.label_type).toBe('icon');
    expect(chosen.label).toBeUndefined();

    // Chosen from nothing at all, where the form was showing no value field to carry it.
    const fromNone = fromEntityFormData(
      'calendar.a',
      { label_type: 'text' },
      'calendar.a',
    ) as Types.EntityConfig;

    expect(fromNone.label_type).toBe('text');
    expect(fromNone.label).toBeUndefined();
  });

  /**
   * The rule that keeps the new key out of almost every configuration: it is stored
   * exactly when reading the value back would give a different answer. An emoji reads
   * as text and an `mdi:` name reads as an icon, so neither stores anything new and
   * those calendars' YAML is what it was before the key existed.
   */
  it('stores the shape only where reading the value would get it wrong', () => {
    const ordinary = fromEntityFormData(
      'calendar.a',
      { label_type: 'text', label: '📅' },
      'calendar.a',
    ) as Types.EntityConfig;

    expect(ordinary).toEqual({ entity: 'calendar.a', label: '📅' });

    const icon = fromEntityFormData(
      'calendar.a',
      { label_type: 'icon', label: 'mdi:home' },
      'calendar.a',
    ) as Types.EntityConfig;

    expect(icon).toEqual({ entity: 'calendar.a', label: 'mdi:home' });

    // The two cases inference cannot express: a shape with nothing in it yet, and a
    // text label that happens to look like an icon.
    const looksLikeAnIcon = fromEntityFormData(
      'calendar.a',
      { label_type: 'text', label: 'mdi:home' },
      'calendar.a',
    ) as Types.EntityConfig;

    expect(looksLikeAnIcon).toEqual({
      entity: 'calendar.a',
      label: 'mdi:home',
      label_type: 'text',
    });
  });

  it('carries a value across a shape change that can still hold it', () => {
    const kept = fromEntityFormData(
      'calendar.a',
      { label_type: 'text', label: '🎉' },
      { entity: 'calendar.a', label: 'Work' },
    ) as Types.EntityConfig;

    expect(kept.label).toBe('🎉');
  });

  it('removes the label when the shape is set to none', () => {
    expect(
      fromEntityFormData(
        'calendar.a',
        { label_type: 'none', label: 'mdi:home' },
        { entity: 'calendar.a', label: 'mdi:home' },
      ),
    ).toBe('calendar.a');
  });

  /**
   * Typing `mdi:` into the text box is a *value* edit whose result happens to look like
   * an icon. The box used to be swapped for the icon picker on the keystroke that
   * completed the prefix — which is the same defect as the reported one, a control
   * moving under the cursor, and it made a literal text label of `mdi:home` impossible
   * to write at all.
   *
   * The shape the user chose now wins, so the value is stored verbatim, the box stays,
   * and the shape is written down alongside it because reading the value back would
   * disagree. The picker is still one dropdown away.
   */
  it('keeps a text label text even when it starts to look like an icon', () => {
    const previous = { entity: 'calendar.a', label: 'Work' };

    for (const typed of ['m', 'md', 'mdi', 'mdi:', 'mdi:c', 'mdi:calendar-check']) {
      const written = fromEntityFormData(
        'calendar.a',
        { label_type: 'text', label: typed },
        previous,
      ) as Types.EntityConfig;

      expect(written.label, typed).toBe(typed);
      // The box the user is typing into is still the box the form shows next.
      expect(toEntityFormData(written).label_type, typed).toBe('text');
    }

    // A calendar that never named a shape still reads it off the value, which is what
    // every configuration written before the key existed relies on.
    expect(toEntityFormData({ entity: 'calendar.a', label: 'mdi:c' }).label_type).toBe('icon');
  });

  /**
   * The whole back-compatibility claim in one place: a configuration written before
   * `label_type` existed resolves to exactly the shape it always did, and an edit that
   * does not change the label writes the same YAML back.
   */
  it('reads a shape off the value when the calendar names none', () => {
    const cases: ReadonlyArray<[string, string]> = [
      ['📅', 'text'],
      ['Familienkalender:', 'text'],
      ['mdi:home', 'icon'],
      ['phu:octopusenergy', 'icon'],
      ['/local/family.png', 'image'],
      ['holiday.JPEG', 'image'],
    ];

    for (const [label, shape] of cases) {
      const entry = { entity: 'calendar.a', label };
      expect(toEntityFormData(entry).label_type, label).toBe(shape);

      // Round-tripped untouched: no shape key appears, so the stored YAML is unchanged.
      expect(fromEntityFormData('calendar.a', toEntityFormData(entry), entry), label).toEqual(
        entry,
      );
    }

    // And a calendar with no label at all still reads as *None*.
    expect(toEntityFormData('calendar.a').label_type).toBe('none');
  });

  /**
   * A shape the card does not know is not a shape. `normalizeEntities` drops it, so the
   * value is read instead — a misspelling degrades to the pre-`label_type` behavior
   * rather than to a blank control.
   */
  it('ignores a shape it does not recognize', () => {
    const [entry] = normalizeEntities([
      { entity: 'calendar.a', label: 'mdi:home', label_type: 'banana' },
    ] as unknown as Array<Types.EntityConfig>);

    expect(entry.label_type).toBeUndefined();
    expect(toEntityFormData(entry).label_type).toBe('icon');
  });

  /**
   * The claim the whole design rests on, tested rather than asserted: **no migration is
   * needed for a configuration that does not already carry `label_type`**, because absent
   * means *read the value*, so such a configuration is already a valid instance of the
   * model that has the key.
   *
   * The scope of that sentence is the honest part. A configuration that already spells
   * `label_type` — which no released version read, so it can only have been invented —
   * *does* change: the key is live now and wins over the value. That is the intended
   * behavior of the key and there is no way to have both, so it is stated rather than
   * papered over.
   *
   * Worth pinning against a list rather than an argument, because the failure it guards
   * is silent: a label that resolved one way in v3 and another way here would change what
   * a dashboard draws with no error anywhere. The list is deliberately adversarial —
   * `label: ''`, no label at all, a stray icon color on a text label.
   */
  it('leaves every configuration written before the shape key existed alone', () => {
    const legacy: ReadonlyArray<Record<string, unknown>> = [
      { entity: 'calendar.a', label: '📅' },
      { entity: 'calendar.a', label: 'Familienkalender: ' },
      { entity: 'calendar.a', label: 'mdi:home' },
      { entity: 'calendar.a', label: 'phu:octopusenergy' },
      { entity: 'calendar.a', label: '/local/x.png' },
      { entity: 'calendar.a', label: 'x.JPEG' },
      { entity: 'calendar.a', label: '' },
      { entity: 'calendar.a' },
      { entity: 'calendar.a', label: 'mdi:home', label_icon_color: '#f00' },
      { entity: 'calendar.a', label: '2024', color: '#0f0', accent_color: '#00f' },
      { entity: 'calendar.a', label: 'Work', show_time: false, compact_events_to_show: 3 },
      { entity: 'calendar.a', label: 'mdi:home', blocklist: 'Private', allowlist: 'X' },
    ];

    for (const raw of legacy) {
      const note = JSON.stringify(raw);
      const [normalized] = normalizeEntities([raw] as never);

      // What the card resolves is what the old code inferred, for every one of them.
      expect(resolveLabelType(normalized.label, normalized.label_type), note).toBe(
        resolveLabelType(normalized.label, undefined),
      );

      // And an edit that changes nothing writes the same entry back, with no shape key
      // invented for it.
      const entry = raw as unknown as Types.EntityConfig;
      const written = fromEntityFormData('calendar.a', toEntityFormData(entry), entry);

      const expected: Record<string, unknown> = { ...raw };
      // The two things the editor legitimately normalizes: an empty label is absent, and
      // an icon color on a label that is not an icon is inert and is not carried.
      if (expected.label === '') delete expected.label;
      if (resolveLabelType(expected.label, undefined) !== 'icon') delete expected.label_icon_color;

      expect(written, note).toEqual(Object.keys(expected).length === 1 ? 'calendar.a' : expected);
      expect(written, note).not.toHaveProperty('label_type');
    }
  });

  /**
   * Choosing a shape the current value cannot be must not leave the two glued together.
   * Switching a `Work` label to *Icon* used to seed `mdi:calendar` over it; with the
   * seeds gone the value was carried unchanged and marked an icon, which renders as
   * `<ha-icon icon="Work">` — a blank space where the label was.
   *
   * So a **transition** drops a value the new shape cannot render. That is not the seed
   * coming back: nothing is put in its place, and the control arrives empty. Only a real
   * dropdown move does this, so typing is never interfered with.
   */
  it('drops a value the shape it was moved to cannot render', () => {
    const previous = { entity: 'calendar.a', label: 'Work' };

    for (const type of ['icon', 'image']) {
      const moved = fromEntityFormData(
        'calendar.a',
        { ...toEntityFormData(previous), label_type: type },
        previous,
      ) as Types.EntityConfig;

      expect(moved.label, type).toBeUndefined();
      expect(moved.label_type, type).toBe(type);
    }

    // A value the new shape *can* render is kept, which is what makes switching away
    // and back non-destructive.
    const icon = { entity: 'calendar.a', label: 'mdi:home' };
    expect(
      fromEntityFormData('calendar.a', { ...toEntityFormData(icon), label_type: 'text' }, icon),
    ).toEqual({ entity: 'calendar.a', label: 'mdi:home', label_type: 'text' });

    // And any string is renderable as text, so nothing is ever lost moving to it.
    const image = { entity: 'calendar.a', label: '/local/x.png' };
    expect(
      (
        fromEntityFormData(
          'calendar.a',
          { ...toEntityFormData(image), label_type: 'text' },
          image,
        ) as Types.EntityConfig
      ).label,
    ).toBe('/local/x.png');
  });

  /**
   * The icon color is dropped when the label stops being an icon — but only then. It
   * used to go on *any* edit to a calendar whose label was not an icon, so changing
   * `show_time` on a calendar carrying a stray color from hand-written YAML deleted it
   * silently. An unrelated edit must not delete a setting the user cannot see.
   */
  it('drops the icon color on the move away from an icon, and not before', () => {
    const iconned = { entity: 'calendar.a', label: 'mdi:home', label_icon_color: '#f00' };

    // The move away takes it.
    expect(
      fromEntityFormData(
        'calendar.a',
        { ...toEntityFormData(iconned), label_type: 'text' },
        iconned,
      ),
    ).toEqual({ entity: 'calendar.a', label: 'mdi:home', label_type: 'text' });

    // An unrelated edit does not.
    const strayed = { entity: 'calendar.a', label: '📅', label_icon_color: '#f00' };
    expect(
      fromEntityFormData(
        'calendar.a',
        { ...toEntityFormData(strayed), show_time: 'hide' },
        strayed,
      ),
    ).toEqual({ ...strayed, show_time: false });

    // Nor does an edit that leaves the label an icon.
    expect(fromEntityFormData('calendar.a', toEntityFormData(iconned), iconned)).toEqual(iconned);
  });

  it('carries the shape through a copy and paste', () => {
    const source = { entity: 'calendar.a', label_type: 'text' as const };
    copySettings(source);

    const pasted = pasteSettings(['calendar.b'], 0)[0] as Types.EntityConfig;
    expect(pasted).toEqual({ entity: 'calendar.b', label_type: 'text' });
    expect(toEntityFormData(pasted).label_type).toBe('text');
  });

  it('removes a per-calendar key again when its field is emptied', () => {
    const entities = writeEntity([{ entity: 'calendar.a', label: 'Work', color: '#f00' }], 0, {
      ...toEntityFormData({ entity: 'calendar.a', label: 'Work', color: '#f00' }),
      color: '',
    });

    expect(entities[0]).toEqual({ entity: 'calendar.a', label: 'Work' });
  });

  it('never stores a number field as text or as NaN', () => {
    expect(fromEntityFormData('calendar.a', { compact_events_to_show: '3' })).toEqual({
      entity: 'calendar.a',
      compact_events_to_show: 3,
    });

    expect(fromEntityFormData('calendar.a', { compact_events_to_show: 'x' })).toBe('calendar.a');
  });

  it('edits one calendar without disturbing the others, or their order', () => {
    const entities: Array<string | Types.EntityConfig> = [
      'calendar.a',
      { entity: 'calendar.b', label: 'Work' },
      'calendar.c',
    ];

    const next = writeEntity(entities, 1, {
      ...toEntityFormData(entities[1]),
      color: '#0f0',
    });

    expect(next).toEqual([
      'calendar.a',
      { entity: 'calendar.b', label: 'Work', color: '#0f0' },
      'calendar.c',
    ]);
  });

  /**
   * A blank list item in YAML is `null`, not absent, so this arrives from real
   * configurations. The editor is the one surface that has to survive reading a
   * configuration it did not write: throwing here takes the whole editor down and
   * leaves the user with no way to fix the list that caused it.
   */
  it('survives a null entry in the list rather than taking the editor down with it', () => {
    const broken = [null, 'calendar.a'] as unknown as Array<string | Types.EntityConfig>;

    expect(() => toEntityFormData(broken[0])).not.toThrow();
    expect(toEntityFormData(broken[0]).show_time).toBe('inherit');
    expect(() => copySettings(broken[0])).not.toThrow();
    expect(() => writeEntity(broken, 0, { label: 'x' })).not.toThrow();

    // The calendar beside it is untouched by the broken one being read.
    expect(writeEntity(broken, 0, { label: 'x' })[1]).toBe('calendar.a');
  });

  it('copies settings between calendars without carrying the entity id across', () => {
    const entities: Array<string | Types.EntityConfig> = [
      { entity: 'calendar.a', label: 'Work', color: '#f00' },
      'calendar.b',
    ];

    copySettings(entities[0]);
    expect(copiedSettings()).toEqual({ label: 'Work', color: '#f00' });

    const pasted = pasteSettings(entities, 1);

    expect(pasted[1]).toEqual({ entity: 'calendar.b', label: 'Work', color: '#f00' });
    expect(pasted[0]).toBe(entities[0]);
  });

  it('replaces the target settings on paste rather than merging into them', () => {
    const entities: Array<string | Types.EntityConfig> = [
      { entity: 'calendar.a', label: 'Work' },
      { entity: 'calendar.b', label: 'Home', color: '#00f' },
    ];

    copySettings(entities[0]);

    expect(pasteSettings(entities, 1)[1]).toEqual({ entity: 'calendar.b', label: 'Work' });
  });

  it('keeps the target’s own private on paste, in both directions (DESIGN A36)', () => {
    const entities: Array<string | Types.EntityConfig> = [
      { entity: 'calendar.a', label: 'Work', private: true },
      { entity: 'calendar.b', label: 'Home' },
      { entity: 'calendar.c', label: 'Gym', private: true },
    ];

    // A private calendar's settings never make a public one private.
    copySettings(entities[0]);
    expect(copiedSettings()).toEqual({ label: 'Work' });
    expect(pasteSettings(entities, 1)[1]).toEqual({ entity: 'calendar.b', label: 'Work' });

    // And a public calendar's never make a private one public.
    copySettings(entities[1]);
    expect(pasteSettings(entities, 2)[2]).toEqual({
      entity: 'calendar.c',
      label: 'Home',
      private: true,
    });
  });

  it('neither carries nor drops a lane or conditions written on an entry, as Copy Settings To… does', () => {
    const conditions = [{ condition: 'user', users: ['8a1c'] }];
    const entities: Array<string | Types.EntityConfig> = [
      { entity: 'calendar.a', label: 'Work', lane: 'office', visibility: conditions },
      { entity: 'calendar.b', label: 'Home', lane: 'home' },
    ];

    copySettings(entities[0]);
    expect(copiedSettings()).toEqual({ label: 'Work' });
    expect(pasteSettings(entities, 1)[1]).toEqual({
      entity: 'calendar.b',
      label: 'Work',
      lane: 'home',
    });
  });

  it('leaves the list alone when nothing has been copied', () => {
    const entities: Array<string | Types.EntityConfig> = ['calendar.a'];

    expect(pasteSettings(entities, 0)).toEqual(['calendar.a']);
  });

  /**
   * Per-entity and card-level `split_multiday_events` are the same word for two
   * different scopes, and they now answer the same question the same way: the card-level
   * key is a real column override, and the per-calendar one is honored wherever the
   * card-level one is. Only grid fixes the answer by layout — all-day events span as one
   * banner, and timed events use Grid's daily coverage — so neither form reaches it.
   *
   * The per-calendar half used to stop at list view. That rested on a column being
   * unable to survive one calendar splitting while another did not, which never squared
   * with `column: { split_multiday_events: false }` producing the same blank columns for
   * every calendar at once.
   */
  it('applies a calendar own multi-day setting wherever the card-level one applies', () => {
    const scope = entityScopeFor('split_multiday_events');

    expect(scope?.has('list')).toBe(true);
    expect(scope?.has('column')).toBe(true);
    expect(scope?.has('grid')).toBe(false);

    // Column is in scope, so there is no applicability note at all — not merely one that
    // stops naming list view.
    expect(
      computeSubformHelper(
        'en',
        'column',
        { name: 'split_multiday_events', selector: { text: {} } },
        ['entity'],
        scope,
      ),
    ).toBeUndefined();

    // Grid is not, so the note has to survive the fallback rather than being lost with
    // the `ENTITY_VIEW_SCOPE` entry that used to carry it.
    expect(
      computeSubformHelper(
        'en',
        'grid',
        { name: 'split_multiday_events', selector: { text: {} } },
        ['entity'],
        scope,
      ),
    ).toBeTypeOf('string');

    expect(scope).toBe(VIEW_SCOPE.split_multiday_events);
  });

  /**
   * A per-calendar helper must not fall back to the card-level one. Four of these are
   * three-way where the card-level option is a switch, so the card-level sentence would
   * describe a control that is not on screen.
   */
  it('never lends a per-calendar field the card-level helper', () => {
    // `split_multiday_events` is the sharpest case: the card-level helper describes a
    // switch that applies to every calendar, and this control is a three-way that
    // applies to one — so borrowing it would describe neither.
    const helper = computeSubformHelper(
      'en',
      'list',
      { name: 'split_multiday_events', selector: { text: {} } },
      ['entity'],
    );

    expect(helper).toBeUndefined();
    expect(EDITOR_STRINGS['split_multiday_events.helper']).toBeTypeOf('string');
  });
});

describe('editor: removing view overrides', () => {
  it('removes an exception by deleting the key, not by writing the shared value back', () => {
    const config = columnConfig({
      show_location: true,
      column: { show_location: false, event_font_size: '22px' } as Types.ColumnOverrides,
    });

    const next = removeException(config, 'column', 'show_location');

    expect(next.column).toEqual({ event_font_size: '22px' });
    expect(toStoredConfig(next).column).toEqual({ event_font_size: '22px' });
  });

  it('leaves no empty block behind when the last exception is removed', () => {
    const config = columnConfig({
      show_location: true,
      column: { show_location: false } as Types.ColumnOverrides,
    });

    const next = removeException(config, 'column', 'show_location');

    expect(next).not.toHaveProperty('column');
    expect(toStoredConfig(next)).not.toHaveProperty('column');
  });
});

describe('editor: direct view controls in the chassis', () => {
  async function mountColumn(config: Partial<Types.Config>) {
    const element = await mountEditor({ view: 'column', ...config });
    await editLayout(element, 'column');
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      dispatched.push((event as CustomEvent).detail.config);
    });

    return { element, dispatched };
  }

  it('adds no reset chrome to a card that has no view overrides', async () => {
    const { element } = await mountColumn({ entities: ['calendar.a'] });

    expect(element.shadowRoot!.querySelectorAll('ha-form.exception-form')).toHaveLength(0);
    expect(element.shadowRoot!.querySelectorAll('ha-form.exception-picker')).toHaveLength(0);
    expect(element.shadowRoot!.querySelectorAll('.view-resets')).toHaveLength(0);
  });

  /**
   * The design proposed seeding these two as exception rows, so that "column view has
   * already changed this for you" was visible. It opens every column card with two rows it
   * did not ask for; a page says the same through the setting's own facts.
   */
  it('stores no row for a column default', () => {
    expect(toStoredConfig(columnConfig())).not.toHaveProperty('column');
  });

  it('renders the effective field immediately without storing an override', async () => {
    const { element, dispatched } = await mountColumn({ entities: ['calendar.a'] });

    expect(formOf(element, 'events:event_font_size')).toBeDefined();
    expect(dispatched).toEqual([]);
  });

  it('stores the exception once its value differs, and only then', async () => {
    const { element, dispatched } = await mountColumn({ entities: ['calendar.a'] });

    await changeField(element, 'events:event_font_size', '22px');

    expect(dispatched).toHaveLength(1);
    expect(pagesOf(dispatched[0])!.column).toEqual({ event_font_size: '22px' });
  });

  it('shows the active view’s effective values rather than another view’s overrides', async () => {
    const config = {
      entities: ['calendar.a'],
      column: { event_font_size: '22px' },
      time_grid: { event_font_size: '23px' },
    } as Types.Config;

    const element = await mountEditor({ ...config, view: 'grid' });
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    const current = () => valueOf(element, 'events:event_font_size');
    expect(current()).toBe('23px');

    element.setConfig({ ...config, view: 'column' });
    await element.updateComplete;
    await editLayout(element, 'column');

    expect(current()).toBe('22px');
  });

  /**
   * Returning to an inherited value removes the stored override, never the direct
   * input. That remains true when Home Assistant echoes every write immediately.
   */
  it('survives add, differ, revert and remove with Home Assistant echoing each write', async () => {
    const element = await mountEditor({ entities: ['calendar.a'], view: 'column' });
    await editLayout(element, 'column');
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      const config = (event as CustomEvent).detail.config as Types.Config;
      dispatched.push(config as unknown as Record<string, unknown>);
      element.setConfig(config);
    });

    const rowShown = () => formOf(element, 'events:event_font_size') !== undefined;

    expect(dispatched, 'opening the editor configures nothing').toEqual([]);
    expect(rowShown()).toBe(true);

    await changeField(element, 'events:event_font_size', '22px');
    expect(pagesOf(dispatched.slice(-1)[0])!.column).toEqual({ event_font_size: '22px' });

    // Set back to what it inherits: the key goes, the row stays.
    await changeField(element, 'events:event_font_size', DEFAULT_CONFIG.event_font_size);
    expect(dispatched.slice(-1)[0]).not.toHaveProperty('agenda.day_cards');
    expect(rowShown(), 'the row survives the echo of its own value being stripped').toBe(true);

    await changeField(element, 'events:event_font_size', '24px');
    const reset = await resetButton(element, 'event_font_size');
    expect(reset).not.toBeNull();
    reset!.click();
    await element.updateComplete;
    expect(dispatched.slice(-1)[0]).not.toHaveProperty('agenda.day_cards');
    expect(rowShown()).toBe(true);
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  it('deletes the key and the block when the exception is taken away again', async () => {
    const { element, dispatched } = await mountColumn({
      entities: ['calendar.a'],
      column: { event_font_size: '22px' } as Types.ColumnOverrides,
    });

    const reset = await resetButton(element, 'event_font_size');
    expect(reset).not.toBeNull();
    reset!.click();
    await element.updateComplete;

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).not.toHaveProperty('column');
  });
});

describe('editor: stored and rendered union values', () => {
  it('never lets a stand-in field reach the stored configuration', () => {
    const config = columnConfig({ show_week_numbers: 'iso' });
    const stored = toStoredConfig({
      ...config,
      column: { show_week_numbers: 'simple', week_number_mode: 'simple' } as Types.ColumnOverrides,
    });
    expect(stored.column).toEqual({ show_week_numbers: 'simple' });
  });

  it('edits one through the chassis, end to end', async () => {
    const element = await mountEditor({
      entities: ['calendar.a'],
      view: 'column',
      show_week_numbers: 'iso',
    });
    await editLayout(element, 'column');
    // A closed panel mounts no form: open every panel, as this reads forms behind them.
    await openPanels(element);

    const dispatched: Array<Record<string, unknown>> = [];
    element.addEventListener('config-changed', (event) => {
      const config = (event as CustomEvent).detail.config as Types.Config;
      dispatched.push(config as unknown as Record<string, unknown>);
      element.setConfig(config);
    });

    expect(dispatched, 'opening the editor configures nothing').toEqual([]);
    expect(formOf(element, 'day_header:week_number_mode')).toBeDefined();

    await changeField(element, 'day_header:week_number_mode', 'none');

    expect(pagesOf(dispatched.slice(-1)[0])!.column).toEqual({ show_week_numbers: null });

    // The row survives the echo, and still shows the shape that was chosen.
    expect(valueOf(element, 'day_header:week_number_mode')).toBe('none');
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);
});

/**
 * An enumerated option has two independent surfaces: the type union in `types.ts` that
 * defines its vocabulary, and the visual editor's dropdown that offers it. `check:docs`
 * pins the union against the reference table, so a value cannot be added to the type
 * without being documented — but nothing pinned it against the editor. A value could be
 * added to the union, documented, and still be unselectable in the UI, which is how a
 * reader ends up shown an option the editor will not let them choose.
 */
/**
 * Every dropdown the editor builds, across the configurations that surface them all.
 *
 * A panel only offers what the configuration in front of it calls for, so the weather
 * and column dropdowns exist only once those features are configured.
 *
 * Sub-forms are walked too, and their fields are keyed by path — `entity.days_of_week`
 * rather than `days_of_week`. Without the prefix a per-calendar dropdown would overwrite
 * the card-level one of the same name, silently swapping which surface each case below
 * asserts about; `event_type` exists on both, and the per-calendar copy carries an extra
 * `inherit`. Sub-forms went unwalked entirely until a per-calendar-only option needed
 * checking, so `event_type` was passing on its card-level dropdown alone.
 *
 * @returns Each dropdown's field name, path-qualified for sub-forms, mapped to its values
 */
function editorOptions(): Map<string, string[]> {
  // Grid first, so a field the list or column workspace also offers is recorded with their
  // vocabulary rather than with a grid workspace that may withhold values; grid-only
  // dropdowns such as `overlap_layout` are only discoverable from here.
  const configs = [
    buildConfig({ view: 'grid' }),
    // When Too Narrow's Custom, the one state that builds Below That.
    buildConfig({ view: 'grid', time_grid: { min_days_fallback: 'cramp', min_days_to_show: 2 } }),
    buildConfig({}),
    buildConfig({ view: 'column' }),
    buildConfig({ view: 'column', column: { min_days_fallback: 'cramp', min_days_to_show: 2 } }),
    buildConfig({ weather: { entity: 'weather.home' } }),
    buildConfig({ view: 'column', weather: { entity: 'weather.home' } }),
    // Calendar Lanes on, the one state that builds When Lanes Don't Fit and Grid's Lane Headers.
    buildConfig({ lanes: true }),
    buildConfig({ view: 'grid', lanes: true }),
  ] as Types.Config[];

  const found = new Map<string, string[]>();

  const collect = (schema: ReadonlyArray<HaFormSchema>, prefix: string) => {
    for (const { node } of walkSchema(schema)) {
      const options = (node as { selector?: { select?: { options?: unknown[] } } }).selector?.select
        ?.options;
      if (!node.name || !options) continue;

      found.set(
        prefix + node.name,
        options.map((option) =>
          typeof option === 'string' ? option : String((option as SelectOption).value),
        ),
      );
    }
  };

  for (const config of configs) {
    const ctx = { view: config.view, config, language: 'en' };

    for (const subform of chassisSubforms(ctx.language)) {
      collect(subform.schema, subform.path.length ? `${subform.path.join('.')}.` : '');
    }
    for (const panel of PANELS) {
      collect(panel.build(ctx), '');

      for (const subform of panel.subforms?.(ctx) ?? []) {
        collect(subform.schema, `${subform.path.join('.')}.`);
      }
    }
  }
  return found;
}

describe('editor: enumerated options offer their whole vocabulary', () => {
  /**
   * Where the editor surfaces each enumerated config key, and any value that exists only
   * in the editor because the union spells it a way a dropdown cannot, or that it doesn't offer.
   */
  const EDITOR_FIELD: Record<
    string,
    { field: string; editorOnly?: readonly string[]; unoffered?: readonly string[] }
  > = {
    arrange: { field: 'arrange' },
    // Full size's Layout, the last dropdown of the name, has Agenda once, whose modes are beside it.
    view: { field: 'view', editorOnly: ['agenda'], unoffered: ['list', 'column'] },
    first_day_of_week: { field: 'first_day_of_week' },
    // The union's third member is `null`, which is not a string literal and which the
    // editor spells `none` because a dropdown cannot offer an absent value.
    show_week_numbers: { field: 'week_number_mode', editorOnly: ['none'] },
    position: { field: 'position' },
    // Written by When Too Narrow, which offers both values by name and Show Fewer Days besides,
    // the default that leaves the option unset (backlog item 663).
    min_days_fallback: { field: 'narrow_fit', editorOnly: ['fewer'] },
    overlap_layout: { field: 'overlap_layout' },
    lane_headers: { field: 'lane_headers' },
    // Card-level and per-calendar share the field name. The per-calendar dropdown adds
    // `inherit`, which is the absent key rather than a mode of its own, so the card-level
    // control is the one whose vocabulary must match the union exactly.
    event_type: { field: 'event_type' },
    // Per-calendar only, so the only dropdown of this name is the one carrying `inherit`.
    // Unlike `event_type` there is no card-level control to compare against, and unlike
    // `event_type` the union has no `all`: absent *is* every day, and `inherit` is how a
    // dropdown spells absent — the same accommodation `show_week_numbers` needs for `null`.
    days_of_week: { field: 'entity.days_of_week', editorOnly: ['inherit'] },
    // Per-calendar only as well, and the one enumerated option with **no** editor-only
    // value at all: its absent state is a named field rather than an unfiltered one, so
    // `title` stands for it and the dropdown is exactly the union. That is the whole
    // difference from `days_of_week` directly above.
    filter_field: { field: 'entity.filter_field' },
    // The same shape again: its absent state is `anywhere`, how the lists have always matched,
    // so the dropdown is exactly the union.
    filter_match: { field: 'entity.filter_match' },
    // The same shape as `filter_field` and for the same reason — its absent state is the
    // title, a named field rather than an unfiltered one — so it too has no editor-only
    // value and its dropdown is exactly the union.
    replace_field: { field: 'entity.replace_field' },
    // Same shape as `filter_field` and `replace_field`, defaulting to `description`.
    year_field: { field: 'entity.year_field' },
    // A shared view override with a card-level control of the same name, whose dropdown is
    // exactly the union: `below` is the shipped layout rather than an absent value.
    time_position: { field: 'time_position' },
    // A list option whose dropdown is exactly the union: `earliest_first` is the shipped
    // order rather than an absent value.
    event_order: { field: 'event_order' },
    // Discovered once `merge_locations` gave the union a second string literal. Its two
    // boolean members are the dropdown's `off` and `exact`, which a union of literals
    // cannot spell, the way `show_week_numbers` spells `null` as `none`.
    filter_duplicates: { field: 'filter_duplicates_mode', editorOnly: ['off', 'exact'] },
    // A list option whose dropdown is exactly the union: `scroll` is the shipped fallback
    // rather than an absent value.
    lanes_fallback: { field: 'lanes_fallback' },
    scroll: { field: 'scroll' },
  };

  /**
   * Every enumerated config option, read from the types rather than listed, so a new one
   * is discovered instead of quietly going unchecked.
   *
   * @returns Each option's name mapped to the string literals its union allows
   */
  function unionValues(): Map<string, string[]> {
    const source = readFileSync(join(process.cwd(), 'src/config/types.ts'), 'utf-8');
    const literals = (text: string) =>
      (text.match(/'[a-z0-9_-]+'/g) ?? []).map((s) => s.slice(1, -1));

    const aliases = new Map<string, string[]>();
    for (const match of source.matchAll(/^export type ([A-Za-z]+)\s*=\s*([^;]+);/gm)) {
      // A union may name another one declared before it, as `EffectiveView` does `BlockView`.
      const named = (match[2].match(/\b[A-Z][A-Za-z]+\b/g) ?? []).flatMap(
        (name) => aliases.get(name) ?? [],
      );
      const values = [...named, ...literals(match[2])];
      if (match[2].includes('|') && values.length > 1) aliases.set(match[1], values);
    }

    const found = new Map<string, string[]>();
    // `SharedViewOverrides` and `TimeGridOverrides` are named because v5 split the override
    // interface: most enumerated keys moved out of `ColumnOverrides` into the shared
    // base, and scanning only the old name silently stopped discovering them.
    for (const name of [
      'Config',
      'EntityConfig',
      'WeatherConfig',
      'SharedViewOverrides',
      'ColumnOverrides',
      'TimeGridOverrides',
    ]) {
      // `[^{]*` absorbs an `extends` clause. Without it this silently stopped matching
      // `ColumnOverrides` the moment it gained one, and a silent non-match here reads as
      // "that interface declares no enumerated options" rather than as a failure.
      const block = source.match(new RegExp(`export interface ${name}[^{]*\\{([\\s\\S]*?)\\n\\}`));
      if (!block) continue;

      for (const line of block[1].split('\n')) {
        const field = line.match(/^ {2}([a-z0-9_]+)\??:\s*(.+?);/);
        if (!field) continue;

        const type = field[2].trim();
        const values = type.includes('|') ? literals(type) : (aliases.get(type) ?? []);
        if (values.length > 1) found.set(field[1], values);
      }
    }
    return found;
  }

  it('maps every enumerated option the types declare', () => {
    // Discovered rather than listed, so adding a sixth enumerated option fails here
    // instead of silently skipping the vocabulary check below.
    expect([...unionValues().keys()].sort()).toEqual(Object.keys(EDITOR_FIELD).sort());
  });

  it.each(Object.entries(EDITOR_FIELD))(
    'offers every value %s accepts',
    (option, { field, editorOnly = [], unoffered = [] }) => {
      const expected = [...unionValues().get(option)!, ...editorOnly]
        .filter((value) => !unoffered.includes(value))
        .sort();
      const offered = editorOptions().get(field);

      expect(offered, `the editor builds no dropdown named ${field}`).toBeDefined();
      expect([...offered!].sort()).toEqual(expected);
    },
  );
});

describe('editor: every enumerated synthetic option is selectable', () => {
  /**
   * A synthetic dropdown has no config key of its own; it derives a mode from whatever the
   * card actually stores, and turns a pick back into that storage. Both halves are
   * hand-written per field, so the vocabulary check above can pass while a value that is
   * offered stores nothing the derive step recognizes. The user then picks an option and
   * watches the form snap back to the one they left.
   *
   * @returns Each synthetic dropdown's field name paired with the values it offers
   */
  function syntheticDropdowns(): Array<[string, string[]]> {
    return [...editorOptions()].filter(([name]) => name in SYNTHETIC_FIELDS);
  }

  /**
   * Performs the edit a user makes by choosing one dropdown value.
   *
   * @param config - Configuration the form was rendered from
   * @param pending - Uncommitted text held for synthetic fields
   * @param field - Synthetic dropdown being changed
   * @param value - Value the user picked
   * @returns The configuration and pending text after the edit
   */
  function pick(
    config: Types.Config,
    pending: Record<string, string>,
    field: string,
    value: string,
  ) {
    const before = { ...config, ...deriveSyntheticData(config, pending) } as Record<
      string,
      unknown
    >;

    return applyFormChange(config, before, { ...before, [field]: value }, pending);
  }

  /**
   * 🚨 `syntheticDropdowns()` discovers from the DEFAULT schema, so a dropdown behind a gate
   * is invisible to it and to every transition test built from it. `allday_badge_color_mode`
   * is behind two — the badge has to be on before it is built at all — so it is discovered
   * nowhere, and the list below is right to omit it rather than something to add it to.
   *
   * That is a real hole and not a technicality: this mode has the same shape as
   * `accent_color_mode`, where a store that stopped round-tripping wrote the mode's own name
   * into the user's YAML. Covered explicitly here, both directions, so the gate exists even
   * though the discovery cannot reach it.
   */
  it('clears a second calendar with None, a value it does not take included', () => {
    for (const stored of ['hebrew', 'hebrwe']) {
      const config = { ...DEFAULT_CONFIG, secondary_calendar: stored } as Types.Config;
      expect(deriveSyntheticData(config, {}).secondary_calendar_mode).toBe(stored);
      const cleared = pick(config, {}, 'secondary_calendar_mode', 'none').config;
      expect(cleared.secondary_calendar).toBeUndefined();
      expect(cleared).not.toHaveProperty('secondary_calendar_mode');
      // Nothing else is written.
      expect({ ...cleared, secondary_calendar: stored }).toEqual(config);
    }
    const chosen = pick(DEFAULT_CONFIG, {}, 'secondary_calendar_mode', 'persian').config;
    expect(chosen.secondary_calendar).toBe('persian');
    expect(deriveSyntheticData(DEFAULT_CONFIG, {}).secondary_calendar_mode).toBe('none');
  });

  it('round-trips the badge color mode, which no discovery reaches', () => {
    const on = { ...DEFAULT_CONFIG, allday_badge: 'time' } as Types.Config;

    // The keywords store themselves.
    for (const mode of ['accent', 'text'] as const) {
      const moved = pick(on, {}, 'allday_badge_color_mode', mode);
      expect(moved.config.allday_badge_color, mode).toBe(mode);
      expect(deriveSyntheticData(moved.config, moved.pending).allday_badge_color_mode).toBe(mode);
    }

    // `custom` has no spelling of its own -- it means "the stored value is a color" -- so it
    // must seed one rather than write its own name, which is the exact failure the sibling
    // mode shipped once.
    const custom = pick(on, {}, 'allday_badge_color_mode', 'custom');
    expect(custom.config.allday_badge_color).not.toBe('custom');
    expect(deriveSyntheticData(custom.config, custom.pending).allday_badge_color_mode).toBe(
      'custom',
    );

    // A color already stored is kept when `custom` is re-entered from `custom` -- which is
    // what the carry in `apply` is for -- but it does NOT survive a trip through a keyword,
    // and that is structural rather than a choice. One key holds either a keyword or a
    // color, so storing `accent` is what overwrites it; there is nowhere left for the old
    // value to be. `accent_color_mode` loses its color to the Home Assistant sentinel in
    // exactly the same way. Pinned so the loss is a documented contract rather than a
    // surprise somebody later "fixes" by writing the mode's own name into the key.
    const chosen = { ...on, allday_badge_color: '#b5651d' } as Types.Config;
    expect(pick(chosen, {}, 'allday_badge_color_mode', 'custom').config.allday_badge_color).toBe(
      '#b5651d',
    );

    const away = pick(chosen, {}, 'allday_badge_color_mode', 'accent');
    const back = pick(away.config, away.pending, 'allday_badge_color_mode', 'custom');
    expect(back.config.allday_badge_color).toBe(DEFAULT_CONFIG.accent_color);
  });

  it('pins which dropdowns store through a synthetic field', () => {
    // Discovered rather than listed, so a new synthetic dropdown is covered below the
    // moment it is added instead of being silently skipped.
    expect(
      syntheticDropdowns()
        .map(([name]) => name)
        .sort(),
    ).toEqual([
      'accent_color_mode',
      'allday_badge_position',
      'filter_duplicates_mode',
      'height_mode',
      'language_mode',
      'location_country_mode',
      'narrow_fit',
      'next_day_mode',
      'secondary_calendar_mode',
      'start_date_mode',
      'starting_layout',
      'time_format',
      'today_indicator_style',
      'week_number_mode',
    ]);
  });

  // When Too Narrow answers only on Columns' and Grid's pages, and Go to the Next Day on Grid's,
  // which `pick` does not stand on; `editor-narrow-fit.test.ts` and `editor-next-day.test.ts`
  // round-trip them there.
  it.each(syntheticDropdowns().filter(([name]) => !['narrow_fit', 'next_day_mode'].includes(name)))(
    'shows %s back after picking it from any other value',
    (field, values) => {
      for (const from of values) {
        for (const to of values) {
          const entered = pick(DEFAULT_CONFIG as Types.Config, {}, field, from);

          // Without this the loop below would compare every transition against the default
          // state, and would still pass with the whole store half broken.
          expect(
            deriveSyntheticData(entered.config, entered.pending)[field],
            `${field} never reached ${from}`,
          ).toBe(from);

          const moved = pick(entered.config, entered.pending, field, to);

          expect(
            deriveSyntheticData(moved.config, moved.pending)[field],
            `${field}: picking ${to} while on ${from}`,
          ).toBe(to);
        }
      }
    },
  );
});
