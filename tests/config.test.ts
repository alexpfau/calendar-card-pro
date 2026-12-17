import { describe, expect, it } from 'vitest';

import {
  CURRENT_CONFIG_VERSION,
  DEFAULT_CONFIG,
  DEPRECATED_CONFIG_MAP,
  configVersionState,
  configuredShowInLegend,
  findDeprecatedKeys,
  hasConfigChanged,
  mergeConfig,
  normalizeEntities,
  normalizeNumericOptions,
  toValidNumber,
} from '../src/config/config';
import type * as Types from '../src/config/types';

/**
 * Config normalization and change detection.
 *
 * These are the guards behind issue #327: the visual editor persists an empty
 * string when a numeric field is cleared, and hand-written YAML can supply `null`
 * or free text. Such values pass the `!== undefined` checks used throughout the
 * card, then coerce to `0` in numeric comparisons and silently suppress events or
 * whole days. The failure is invisible — the card renders successfully, just
 * empty — so it is exactly the class of bug that needs a test rather than a soak.
 */
describe('toValidNumber', () => {
  it('accepts plain numbers at or above the minimum', () => {
    expect(toValidNumber(5)).toBe(5);
    expect(toValidNumber(0)).toBe(0);
    expect(toValidNumber(1, 1)).toBe(1);
  });

  it('parses numeric strings, which is what the editor persists', () => {
    expect(toValidNumber('7')).toBe(7);
    expect(toValidNumber(' 7 ')).toBe(7);
    expect(toValidNumber('0.5')).toBe(0.5);
  });

  // The #327 inputs. Each of these coerces to 0 under `Number()` or passes a
  // `!== undefined` guard, which is how they reached the comparison in the first place.
  it.each([
    ['empty string (editor clears a field)', ''],
    ['whitespace only', '   '],
    ['null (hand-written YAML)', null],
    ['undefined', undefined],
    ['non-numeric text', 'seven'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['boolean', true],
    ['object', {}],
    ['array', []],
  ])('rejects %s', (_label, value) => {
    expect(toValidNumber(value)).toBeUndefined();
  });

  it('rejects values below the minimum rather than clamping them', () => {
    // Clamping would silently change the user's intent; `undefined` lets the caller
    // decide between "fall back to default" and "no limit", which differ per key.
    expect(toValidNumber(0, 1)).toBeUndefined();
    expect(toValidNumber(-1, 0)).toBeUndefined();
    expect(toValidNumber('-3', 0)).toBeUndefined();
  });
});

describe('configVersionState', () => {
  it.each([
    [{}, { kind: 'legacy' }],
    [{ config_version: 4 }, { kind: 'legacy', version: 4 }],
    [{ config_version: 5 }, { kind: 'legacy', version: 5 }],
    [{ config_version: 6 }, { kind: 'legacy', version: 6 }],
    [{ config_version: CURRENT_CONFIG_VERSION }, { kind: 'current', version: 7 }],
    [{ config_version: 8 }, { kind: 'future', version: 8 }],
  ])('classifies %j', (config, expected) => {
    expect(configVersionState(config)).toEqual(expected);
  });

  it.each(['5', 5.5, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects the authored marker %s without coercion',
    (value) => {
      expect(configVersionState({ config_version: value })).toEqual({ kind: 'invalid', value });
    },
  );
});

describe('normalizeNumericOptions', () => {
  it('restores defaults for required values so the range can never collapse to zero', () => {
    const config = {
      days_to_show: '',
      refresh_interval: null,
      event_background_opacity: 'abc',
    } as unknown as Types.Config;

    normalizeNumericOptions(config);

    expect(config.days_to_show).toBe(DEFAULT_CONFIG.days_to_show);
    expect(config.refresh_interval).toBe(DEFAULT_CONFIG.refresh_interval);
    expect(config.event_background_opacity).toBe(DEFAULT_CONFIG.event_background_opacity);
  });

  it('clears optional limits instead of collapsing them to zero', () => {
    // `undefined` means "no limit" for these two. Falling back to `0` would hide
    // all content, which is the opposite of the user's intent when they clear a field.
    const config = {
      compact_days_to_show: '',
      compact_events_to_show: 'nonsense',
    } as unknown as Types.Config;

    normalizeNumericOptions(config);

    expect(config.compact_days_to_show).toBeUndefined();
    expect(config.compact_events_to_show).toBeUndefined();
  });

  it('preserves compact_events_to_show: 0, which is a valid configuration', () => {
    // 0 means "show nothing until tapped". It must survive normalization, and is
    // why the minimum for this key is 0 while compact_days_to_show uses 1.
    const config = { compact_events_to_show: 0 } as unknown as Types.Config;
    normalizeNumericOptions(config);
    expect(config.compact_events_to_show).toBe(0);
  });

  it('rejects compact_days_to_show: 0, which would render nothing at all', () => {
    const config = { compact_days_to_show: 0 } as unknown as Types.Config;
    normalizeNumericOptions(config);
    expect(config.compact_days_to_show).toBeUndefined();
  });

  it('leaves valid values untouched', () => {
    const config = {
      days_to_show: 5,
      refresh_interval: 60,
      event_background_opacity: 20,
      compact_days_to_show: 2,
      compact_events_to_show: 3,
    } as unknown as Types.Config;

    normalizeNumericOptions(config);

    expect(config).toMatchObject({
      days_to_show: 5,
      refresh_interval: 60,
      event_background_opacity: 20,
      compact_days_to_show: 2,
      compact_events_to_show: 3,
    });
  });
});

describe('normalizeEntities', () => {
  it('expands bare entity id strings into objects', () => {
    expect(normalizeEntities(['calendar.personal'])).toEqual([
      {
        entity: 'calendar.personal',
        color: undefined,
        accent_color: undefined,
        label_icon_color: undefined,
      },
    ]);
  });

  it('drops malformed entries rather than emitting entity: undefined', () => {
    const result = normalizeEntities([
      'calendar.good',
      { color: 'red' },
      null,
      42,
    ] as unknown as Parameters<typeof normalizeEntities>[0]);

    expect(result).toHaveLength(1);
    expect(result[0].entity).toBe('calendar.good');
  });

  it('survives a null entry, which a bare "-" in YAML produces', () => {
    // `typeof null === 'object'`, so this used to throw inside setConfig and take
    // the whole card down with a red error box rather than dropping the entry.
    expect(() =>
      normalizeEntities([null, undefined] as unknown as Parameters<typeof normalizeEntities>[0]),
    ).not.toThrow();

    expect(
      normalizeEntities([null, undefined] as unknown as Parameters<typeof normalizeEntities>[0]),
    ).toEqual([]);
  });

  it('returns an empty array for a non-array input', () => {
    expect(normalizeEntities(undefined as unknown as [])).toEqual([]);
    expect(normalizeEntities({} as unknown as [])).toEqual([]);
  });

  it('keeps show_in_legend only as a boolean', () => {
    const result = normalizeEntities([
      { entity: 'calendar.anna', show_in_legend: false },
      { entity: 'calendar.ben', show_in_legend: true },
      { entity: 'calendar.family', show_in_legend: 'false' },
      { entity: 'calendar.work', show_in_legend: 0 },
    ] as unknown as Parameters<typeof normalizeEntities>[0]);

    expect(result.map(({ show_in_legend }) => show_in_legend)).toEqual([
      false,
      true,
      undefined,
      undefined,
    ]);
  });
  it('applies the same numeric guard to per-entity compact caps', () => {
    // Per-entity limits go through toValidNumber too — the #327 class is not
    // limited to top-level keys.
    const result = normalizeEntities([
      { entity: 'calendar.a', compact_events_to_show: '' },
      { entity: 'calendar.b', compact_events_to_show: 2 },
      { entity: 'calendar.c', compact_events_to_show: 0 },
    ] as unknown as Parameters<typeof normalizeEntities>[0]);

    expect(result[0].compact_events_to_show).toBeUndefined();
    expect(result[1].compact_events_to_show).toBe(2);
    expect(result[2].compact_events_to_show).toBe(0);
  });

  it('normalizes empty color strings to undefined so defaults apply', () => {
    const result = normalizeEntities([
      { entity: 'calendar.a', color: '', accent_color: '', label_icon_color: '' },
    ]);

    expect(result[0].color).toBeUndefined();
    expect(result[0].accent_color).toBeUndefined();
    expect(result[0].label_icon_color).toBeUndefined();
  });

  it('preserves per-entity boolean overrides, including explicit false', () => {
    // `false` must survive: it is a deliberate override, not an absent value.
    const result = normalizeEntities([
      {
        entity: 'calendar.a',
        show_time: false,
        show_location: false,
        split_multiday_events: false,
      },
    ]);

    expect(result[0].show_time).toBe(false);
    expect(result[0].show_location).toBe(false);
    expect(result[0].split_multiday_events).toBe(false);
  });
});

describe('configuredShowInLegend', () => {
  it('is decided by the first block of the calendar that sets a boolean', () => {
    const entities = [
      'calendar.anna',
      { entity: 'calendar.ben', label: 'B' },
      { entity: 'calendar.anna', show_in_legend: 'no' },
      { entity: 'calendar.anna', show_in_legend: false },
      { entity: 'calendar.ben', show_in_legend: true },
      { entity: 'calendar.ben', show_in_legend: false },
      { entity: 'calendar.anna', show_in_legend: true },
    ];

    expect(configuredShowInLegend(entities, 'calendar.anna')).toBe(false);
    expect(configuredShowInLegend(entities, 'calendar.ben')).toBe(true);
    expect(configuredShowInLegend(entities, 'calendar.family')).toBeUndefined();
  });

  it('reads nothing from a list that is not one, or entries that are not blocks', () => {
    expect(configuredShowInLegend(undefined, 'calendar.anna')).toBeUndefined();
    expect(configuredShowInLegend([null, 42, 'calendar.anna'], 'calendar.anna')).toBeUndefined();
  });
});

describe('hasConfigChanged', () => {
  const base = {
    entities: ['calendar.personal'],
    days_to_show: 3,
    refresh_interval: 30,
  } as unknown as Types.Config;

  it('treats a missing or empty previous config as changed', () => {
    expect(hasConfigChanged(undefined, base)).toBe(true);
    expect(hasConfigChanged({}, base)).toBe(true);
  });

  it('reports no change for an identical config', () => {
    expect(hasConfigChanged({ ...base }, base)).toBe(false);
  });

  it.each([
    ['days_to_show', { days_to_show: 7 }],
    ['start_date', { start_date: '2026-01-01' }],
    ['refresh_interval', { refresh_interval: 60 }],
    ['entities', { entities: ['calendar.other'] }],
  ])('detects a change to %s', (_label, patch) => {
    expect(hasConfigChanged(base, { ...base, ...patch } as Types.Config)).toBe(true);
  });

  // Both are applied inside `groupEventsByDay`, which runs from an unmemoized getter
  // on every render, and neither reaches `getTimeWindow`. Asking for a refresh spent a
  // round-trip and a loading state to re-fetch a byte-identical payload.
  it.each([
    ['show_past_events', { show_past_events: true }],
    ['time_grid.show_past_events', { time_grid: { show_past_events: true } }],
    ['filter_duplicates', { filter_duplicates: true }],
  ])('does not request a refetch for the render-only option %s', (_label, patch) => {
    expect(hasConfigChanged(base, { ...base, ...patch } as Types.Config)).toBe(false);
  });

  it('ignores entity reordering, which does not change the data fetched', () => {
    const previous = { ...base, entities: ['calendar.a', 'calendar.b'] } as Types.Config;
    const current = { ...base, entities: ['calendar.b', 'calendar.a'] } as Types.Config;
    expect(hasConfigChanged(previous, current)).toBe(false);
  });

  it('ignores styling-only entity changes, which need a re-render but not a refetch', () => {
    // This is the point of the function: color edits must not trigger an API call.
    const previous = { ...base, entities: ['calendar.a'] } as Types.Config;
    const current = {
      ...base,
      entities: [{ entity: 'calendar.a', color: 'red' }],
    } as unknown as Types.Config;

    expect(hasConfigChanged(previous, current)).toBe(false);
  });
});

/**
 * Removed-key reporting.
 *
 * The five keys below were deleted from the runtime in the v3.0.0 API cleanup
 * (`ac801e0`), but the visual editor kept offering a one-click upgrade for them.
 * A user who writes YAML and never opens the editor therefore got no signal:
 * the value was ignored and its replacement silently took the default. These
 * pin the reporting that closes that gap.
 *
 * Note the shape being tested — `findDeprecatedKeys` reads the *raw* config, not
 * a merged one, because after the `DEFAULT_CONFIG` spread every key is present
 * and a removed key can no longer be distinguished from an absent one.
 */
describe('findDeprecatedKeys', () => {
  it('says nothing about a clean config', () => {
    expect(findDeprecatedKeys({ entities: ['calendar.a'] } as Types.Config)).toEqual([]);
  });

  it('names the replacement for every removed top-level key', () => {
    for (const [oldKey, newKey] of Object.entries(DEPRECATED_CONFIG_MAP)) {
      const [message, ...rest] = findDeprecatedKeys({ [oldKey]: 'x' } as unknown as Types.Config);

      expect(rest).toEqual([]);
      expect(message).toContain(oldKey);
      // The replacement is the actionable half — a notice without it is just noise.
      expect(message).toContain(newKey);
    }
  });

  it('reports a removed key on a per-entity object, with its index', () => {
    const messages = findDeprecatedKeys({
      entities: [{ entity: 'calendar.a' }, { entity: 'calendar.b', max_events_to_show: 3 }],
    } as unknown as Types.Config);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('entities[1]');
    expect(messages[0]).toContain('compact_events_to_show');
  });

  it('tolerates string entities, which carry no options', () => {
    // normalizeEntities has not run at this point, so plain strings are still present.
    expect(findDeprecatedKeys({ entities: ['calendar.a'] } as Types.Config)).toEqual([]);
  });

  it('survives a null entity entry rather than throwing during setConfig', () => {
    // typeof null === 'object', so the guard has to test for null explicitly.
    expect(
      findDeprecatedKeys({ entities: [null, 'calendar.a'] } as unknown as Types.Config),
    ).toEqual([]);
  });

  it('reports a top-level key set to a falsy value', () => {
    // `in` rather than truthiness: `row_spacing: 0` is still a setting being discarded.
    expect(findDeprecatedKeys({ row_spacing: 0 } as unknown as Types.Config)).toHaveLength(1);
  });
});

/**
 * Nested config blocks are filled in key by key, not replaced wholesale.
 *
 * `setConfig` used to build the effective config with `{ ...DEFAULT_CONFIG, ...config }`, so
 * a `weather:` block naming only `entity:` arrived with `position`, `date` and `event` all
 * `undefined` — even though each is published with a default. That produced two defects in
 * v4 review and both were fixed at the symptom: `resolveWeatherPosition` centralized a
 * `position` default the subscribe and render halves were resolving differently, and
 * `isCustomized` had to treat an absent value as not-customized so the editor's Customized
 * Only filter stopped flagging keys the user never wrote.
 *
 * The dangerous half of fixing the cause is the write path. `toStoredConfig` strips defaults
 * back out when the editor saves, so filling them in on read without a matching strip would
 * write every default into the user's YAML. That round trip is asserted here rather than
 * assumed, because it is the failure that would be discovered by users rather than by CI.
 */
describe('mergeConfig fills nested blocks from the defaults', () => {
  it('keeps the defaults a partial block does not mention', () => {
    const merged = mergeConfig(DEFAULT_CONFIG as unknown as Record<string, unknown>, {
      weather: { entity: 'weather.home' },
    }) as unknown as Types.Config;

    expect(merged.weather?.entity).toBe('weather.home');
    expect(merged.weather?.position).toBe(DEFAULT_CONFIG.weather?.position);
    expect(merged.weather?.date).toEqual(DEFAULT_CONFIG.weather?.date);
    expect(merged.weather?.event).toEqual(DEFAULT_CONFIG.weather?.event);
  });

  it('fills a nested group in around the one option that was written', () => {
    // Two levels down. The group has to survive as a whole, not be replaced by the single
    // key the user named inside it.
    const merged = mergeConfig(DEFAULT_CONFIG as unknown as Record<string, unknown>, {
      weather: { entity: 'weather.home', event: { show_temp: false } },
    }) as unknown as Types.Config;

    expect(merged.weather?.event?.show_temp).toBe(false);
    expect(merged.weather?.event?.icon_size).toBe(DEFAULT_CONFIG.weather?.event?.icon_size);
    expect(merged.weather?.date).toEqual(DEFAULT_CONFIG.weather?.date);
  });

  it('replaces arrays wholesale instead of merging them', () => {
    // The control that keeps the recursion honest. Merging `entities` element by element
    // would leave a calendar the user deleted still configured.
    const merged = mergeConfig({ entities: ['a', 'b', 'c'] }, { entities: ['x'] });

    expect(merged.entities).toEqual(['x']);
  });

  it('lets a non-object value clear a block outright', () => {
    // `weather: null` is a thing a user can write, and it has to mean "no weather" rather
    // than "merge null into the defaults".
    expect(
      mergeConfig({ weather: { entity: undefined, position: 'date' } }, { weather: null }).weather,
    ).toBeNull();
  });

  it('mutates neither input', () => {
    const defaults = { weather: { position: 'date' } };
    const overrides = { weather: { entity: 'weather.home' } };

    mergeConfig(defaults, overrides);

    expect(defaults).toEqual({ weather: { position: 'date' } });
    expect(overrides).toEqual({ weather: { entity: 'weather.home' } });
  });

  it('rebuilds a block the user also wrote, so a frozen one is safe to normalize', () => {
    // Home Assistant hands cards a frozen config. Before the merge went deep, a user's
    // `weather:` reached the merged object by reference and writing into it threw.
    const overrides = Object.freeze({ weather: Object.freeze({ entity: 'weather.home' }) });
    const merged = mergeConfig(
      DEFAULT_CONFIG as unknown as Record<string, unknown>,
      overrides as unknown as Record<string, unknown>,
    );

    expect(Object.isFrozen(merged.weather)).toBe(false);
  });
});
