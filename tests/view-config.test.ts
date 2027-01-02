import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import {
  computeColumnThresholdPx,
  resolveEffectiveView,
  resolveViewOnMeasurement,
} from './helpers/view-oracle';
import { DEFAULT_CONFIG, FOLDED_OPTIONS, PROCESSING_TIME_KEYS } from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  COLUMN_DEFAULTS,
  COLUMN_DEFAULT_OVERRIDES,
  COLUMN_ONLY_KEYS,
  COLUMN_OVERRIDE_KEYS,
  FETCH_TIME_KEYS,
  OVERRIDE_BLOCK_BY_VIEW,
  TIME_GRID_DEFAULTS,
  TIME_GRID_DEFAULT_OVERRIDES,
  TIME_GRID_ONLY_KEYS,
  TIME_GRID_OVERRIDE_KEYS,
  VIEW_SWITCH_HYSTERESIS_PX,
  columnFitCrams,
  computeColumnThresholdPxFor,
  findMisplacedOptions,
  isZeroLength,
  multidaySplitPolicy,
  resolveColumnFit,
  resolveColumnFitIfPicked,
  resolveColumnFitOnMeasurement,
  resolveColumnOption,
  resolveEffectiveConfig,
  resolveMinDaysFallback,
  resolveMinDaysToShow,
  resolveTimeGridOption,
  resolveViewOption,
  validateColumnOverrides,
  validateView,
  viewAppliesCompactLimits,
} from '../src/config/view';
import type { ColumnFit } from '../src/config/view';
import { generateCustomPropertiesObject } from '../src/rendering/styles';

/**
 * Per-view option resolution.
 *
 * The `column:` block exists so an option can hold a different value in column view
 * than at the top level. That only works if resolution asks whether the block
 * *supplies* an option, not whether the value it supplies is truthy. Every idiom in
 * the codebase for reading optional config — `config.weather?.date || {}`,
 * `value !== false`, `value === true` — collapses "not set" into one of the two
 * boolean values, which is precisely the distinction this block has to preserve.
 *
 * These tests exercise both directions of that distinction. A resolver written with
 * `!== false` passes the false-over-true case and fails the true-over-false one; a
 * resolver written with `=== true` fails the other way. Only presence-based
 * resolution passes both.
 */

// Deterministic regardless of the build's log level, which the production bundle
// lowers far enough to compile warnings out entirely.
vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));

const Logger = await import('../src/utils/logger');
const warnMock = vi.mocked(Logger.warn);

/** A toolbar with the date navigation, which reaches the days a narrow Columns card sheds. */
const PAGING = { toolbar: { show: true, navigation: true } } as const;

describe('resolveViewOption — E4, both directions', () => {
  it('honors an override of false against a top-level true', () => {
    const config = buildConfig({
      show_location: true,
      column: { show_location: false },
    });

    expect(resolveViewOption(config, 'show_location', 'column')).toBe(false);
    expect(resolveViewOption(config, 'show_location', 'list')).toBe(true);
  });

  // The mirror. `!== false` passes the case above and fails this one, which is the
  // whole reason both are here.
  it('honors an override of true against a top-level false', () => {
    const config = buildConfig({
      show_location: false,
      column: { show_location: true },
    });

    expect(resolveViewOption(config, 'show_location', 'column')).toBe(true);
    expect(resolveViewOption(config, 'show_location', 'list')).toBe(false);
  });
});

describe('resolveViewOption — inheritance', () => {
  it('inherits the merged top-level value, not the shipped default', () => {
    // `show_month` defaults to true, so a resolver that fell back to DEFAULT_CONFIG
    // would return true here and look correct against a default-valued config. The
    // top-level value is deliberately the opposite of the default to catch that.
    expect(DEFAULT_CONFIG.show_month).toBe(true);

    const config = buildConfig({
      show_month: false,
      column: { show_location: false },
    });

    expect(resolveViewOption(config, 'show_month', 'column')).toBe(false);
    expect(resolveViewOption(config, 'show_month', 'list')).toBe(false);
  });

  it('inherits every option when the block is absent', () => {
    const config = buildConfig({ show_location: false, event_font_size: '20px' });

    expect(config.column).toBeUndefined();
    expect(resolveViewOption(config, 'show_location', 'column')).toBe(false);
    expect(resolveViewOption(config, 'event_font_size', 'column')).toBe('20px');
  });

  it('inherits an option the block does not mention', () => {
    const config = buildConfig({
      show_location: true,
      show_description: true,
      column: { show_location: false },
    });

    expect(resolveViewOption(config, 'show_description', 'column')).toBe(true);
  });

  it('ignores a populated block entirely in list view', () => {
    const config = buildConfig({
      show_location: true,
      show_time: true,
      event_font_size: '14px',
      column: { show_location: false, show_time: false, event_font_size: '11px' },
    });

    expect(resolveViewOption(config, 'show_location', 'list')).toBe(true);
    expect(resolveViewOption(config, 'show_time', 'list')).toBe(true);
    expect(resolveViewOption(config, 'event_font_size', 'list')).toBe('14px');
  });
});

describe('resolveViewOption — show_labels', () => {
  it('defaults to on in every layout, Month included', () => {
    const config = buildConfig({});
    for (const view of ['list', 'column', 'grid', 'month'] as const) {
      expect(resolveViewOption(config, 'show_labels', view)).toBe(true);
    }
  });

  it('is switched off in one layout without touching the others', () => {
    const config = buildConfig({ month: { show_labels: false } });
    expect(resolveViewOption(config, 'show_labels', 'month')).toBe(false);
    expect(resolveViewOption(config, 'show_labels', 'list')).toBe(true);
    expect(resolveViewOption(config, 'show_labels', 'column')).toBe(true);
    expect(resolveViewOption(config, 'show_labels', 'grid')).toBe(true);
  });

  it('can be switched off card-wide and back on in one layout', () => {
    const config = buildConfig({ show_labels: false, column: { show_labels: true } });
    expect(resolveViewOption(config, 'show_labels', 'list')).toBe(false);
    expect(resolveViewOption(config, 'show_labels', 'column')).toBe(true);
  });
});

describe('resolveViewOption — falsy values are values', () => {
  // Each of these is falsy, so any `||`, `??`-on-falsy or truthiness check would
  // discard it and inherit the top-level value instead.
  it('honors an override of false', () => {
    const config = buildConfig({ show_time: true, column: { show_time: false } });
    expect(resolveViewOption(config, 'show_time', 'column')).toBe(false);
  });

  it('honors an override of 0', () => {
    const config = buildConfig({
      description_max_lines: 3,
      column: { description_max_lines: 0 },
    });
    expect(resolveViewOption(config, 'description_max_lines', 'column')).toBe(0);
  });

  it('honors an override of an empty string', () => {
    const config = buildConfig({ empty_day_text: 'Nothing on', column: { empty_day_text: '' } });
    expect(resolveViewOption(config, 'empty_day_text', 'column')).toBe('');
  });

  it('treats an explicit undefined as absent, since YAML cannot express it', () => {
    const config = buildConfig({
      show_location: true,
      column: { show_location: undefined },
    });
    expect(resolveViewOption(config, 'show_location', 'column')).toBe(true);
  });

  it('does not read inherited members of Object.prototype as overrides', () => {
    const config = buildConfig({ show_location: true, column: {} });
    // `'toString' in {}` is true; `hasOwnProperty` is what keeps that from
    // registering as a configured option.
    expect(resolveViewOption(config, 'show_location', 'column')).toBe(true);
  });
});

describe('resolveEffectiveConfig', () => {
  it('applies an override of false against a top-level true', () => {
    const config = buildConfig({
      show_location: true,
      column: { show_location: false },
    });

    expect(resolveEffectiveConfig(config, 'column').show_location).toBe(false);
  });

  // The mirror, for the same reason the per-option resolver has one.
  it('applies an override of true against a top-level false', () => {
    const config = buildConfig({
      show_location: false,
      column: { show_location: true },
    });

    expect(resolveEffectiveConfig(config, 'column').show_location).toBe(true);
  });

  it('leaves an option the block does not mention', () => {
    const config = buildConfig({
      show_location: true,
      show_description: true,
      column: { show_location: false },
    });

    expect(resolveEffectiveConfig(config, 'column').show_description).toBe(true);
  });

  /**
   * The parity contract.
   *
   * The per-key form reads the bulk one, so the two cannot disagree by construction; this
   * pins it from outside, over every declared key, so that a per-key shortcut reintroduced
   * for any one key fails here rather than wherever its caller happened to look.
   */
  it('agrees with resolveViewOption on every declared override key', () => {
    expect(COLUMN_OVERRIDE_KEYS.length).toBeGreaterThan(30);

    // A number whose shipped default is "no limit" has no default to read its type from.
    const numbersWithoutDefault: ReadonlySet<string> = new Set(['countdown_max_days']);
    // Values a rejected sentinel cannot stand in for: an opacity whose default is already the
    // top of its range, and a weight, which takes a name or a number and nothing else.
    const accepted: Readonly<Record<string, unknown>> = {
      past_date_opacity: 17,
      today_date_font_weight: 'bold',
      past_date_font_weight: 'light',
    };

    for (const key of COLUMN_OVERRIDE_KEYS) {
      // Numeric overrides use the root's normalization, so their distinguishing value
      // must be a number rather than a rejected text sentinel. A folded length or font size
      // is refused the same way — a text sentinel lands on its default on both paths, and the
      // test could no longer tell an applied override from an ignored one — so it gets a size.
      const reference = DEFAULT_CONFIG[key];
      const sentinel =
        key in accepted
          ? accepted[key]
          : typeof reference === 'number'
            ? reference + 17
            : numbersWithoutDefault.has(key)
              ? 17
              : FOLDED_OPTIONS.includes(key)
                ? '17em'
                : `__${key}__`;
      const config = buildConfig({
        column: { [key]: sentinel } as Partial<Types.Config>['column'],
      });

      const merged = resolveEffectiveConfig(config, 'column') as unknown as Record<string, unknown>;

      expect(merged[key]).toBe(sentinel);
      expect(resolveViewOption(config, key, 'column')).toBe(sentinel);
    }
  });

  /**
   * Identity on the no-op paths.
   *
   * The card memoizes on configuration identity and hands the result to caches that
   * compare by reference. Returning a fresh equal object where nothing applies would
   * still render correctly, so nothing else in the suite would notice — it would just
   * quietly turn every one of those comparisons into a miss.
   */
  describe('object identity', () => {
    it('returns the original in list view when the list block is absent', () => {
      const config = buildConfig({
        show_location: true,
        column: { show_location: false, event_font_size: '11px' },
      });

      expect(resolveEffectiveConfig(config, 'list')).toBe(config);
    });

    // The other half of the same invariant: identity is the no-op path, not a special
    // case for list. A populated block has to allocate, or the override never applies.
    it('allocates in list view once the list block carries a value', () => {
      const config = buildConfig({ show_location: true, list: { show_location: false } });

      const resolved = resolveEffectiveConfig(config, 'list');

      expect(resolved).not.toBe(config);
      expect(resolved.show_location).toBe(false);
    });

    // Column view always allocates, because `COLUMN_DEFAULT_OVERRIDES` applies there
    // whether or not a block exists. Cheap only because the card memoizes the call on
    // configuration *and* view identity; see the `effectiveConfig` getter.
    it('allocates in column view even with no block at all', () => {
      const config = buildConfig({ show_location: true });

      expect(config.column).toBeUndefined();
      expect(resolveEffectiveConfig(config, 'column')).not.toBe(config);
      expect(resolveEffectiveConfig(config, 'column').show_location).toBe(true);
    });

    it('allocates in column view when the block supplies only column-only options', () => {
      const config = buildConfig({ column: { day_header_gap: '20px' } });

      expect(resolveEffectiveConfig(config, 'column')).not.toBe(config);
    });
  });

  /**
   * The keys where the two views disagree about what "unconfigured" means. These do
   * not inherit the top-level value in column view at all — the column default stands
   * until the block overrides it, so the escape hatch is always the block.
   */
  describe('divergent column defaults', () => {
    it('defaults show_empty_days to true in column view and false in list view', () => {
      const config = buildConfig({});

      expect(config.show_empty_days).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').show_empty_days).toBe(false);
      expect(resolveEffectiveConfig(config, 'column').show_empty_days).toBe(true);
    });

    it('does not inherit an explicit top-level false into column view', () => {
      const config = buildConfig({ show_empty_days: false });

      expect(resolveEffectiveConfig(config, 'list').show_empty_days).toBe(false);
      expect(resolveEffectiveConfig(config, 'column').show_empty_days).toBe(true);
    });

    it('lets the block switch the column default back off', () => {
      const config = buildConfig({ column: { show_empty_days: false } });

      expect(resolveEffectiveConfig(config, 'column').show_empty_days).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').show_empty_days).toBe(false);
    });

    it('applies the same precedence through resolveViewOption', () => {
      const plain = buildConfig({ show_empty_days: false });
      const blocked = buildConfig({ column: { show_empty_days: false } });

      expect(resolveViewOption(plain, 'show_empty_days', 'list')).toBe(false);
      expect(resolveViewOption(plain, 'show_empty_days', 'column')).toBe(true);
      expect(resolveViewOption(blocked, 'show_empty_days', 'column')).toBe(false);
    });

    it('defaults split_multiday_events to true in column view and false in list view', () => {
      // The second divergent default, and the one with a visible failure mode: a
      // multi-day event that is not split appears in the column of the day it starts
      // and nowhere else, so every later day it covers reads as free. In a grid that
      // is a lie the layout invites — the empty column is right there next to it.
      const config = buildConfig({});

      expect(config.split_multiday_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').split_multiday_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'column').split_multiday_events).toBe(true);
    });

    it('does not inherit an explicit top-level split_multiday_events false into column view', () => {
      const config = buildConfig({ split_multiday_events: false });

      expect(resolveEffectiveConfig(config, 'list').split_multiday_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'column').split_multiday_events).toBe(true);
    });

    it('lets the block switch splitting back off in column view', () => {
      const config = buildConfig({ column: { split_multiday_events: false } });

      expect(resolveEffectiveConfig(config, 'column').split_multiday_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').split_multiday_events).toBe(false);
    });

    // A default that no block can reach is unconditional, not a default.
    it('keeps every divergent default reachable through the block', () => {
      Object.keys(COLUMN_DEFAULT_OVERRIDES).forEach((key) => {
        expect(COLUMN_OVERRIDE_KEYS).toContain(key);
      });
    });
  });

  describe('divergent grid defaults', () => {
    it('fills the grid block with the progress bar, where column view leaves a margin', () => {
      // `progress_bar_width` ships as `undefined` so each placement can supply its own
      // fallback — 60px inline, 80% on its own row. Column's row has no boundary of its
      // own, so a full-width bar there would read as an underline. A grid block is a
      // tinted box with an edge, and a bar stopping short of that edge reads as
      // unfinished rather than as restraint, so grid substitutes an explicit 100%.
      const config = buildConfig({});

      expect(config.progress_bar_width).toBeUndefined();
      expect(resolveEffectiveConfig(config, 'list').progress_bar_width).toBeUndefined();
      expect(resolveEffectiveConfig(config, 'column').progress_bar_width).toBeUndefined();
      expect(resolveEffectiveConfig(config, 'grid').progress_bar_width).toBe('100%');
    });

    it('lets the block set its own progress bar width in grid view', () => {
      const config = buildConfig({ time_grid: { progress_bar_width: '60%' } });

      expect(resolveEffectiveConfig(config, 'grid').progress_bar_width).toBe('60%');
    });

    it('defaults show_past_events to true in grid view and false in list view', () => {
      const config = buildConfig({});

      expect(config.show_past_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').show_past_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'grid').show_past_events).toBe(true);
    });

    it('does not inherit an explicit top-level show_past_events false into grid view', () => {
      const config = buildConfig({ show_past_events: false });

      expect(resolveEffectiveConfig(config, 'list').show_past_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'grid').show_past_events).toBe(true);
    });

    it('lets the block switch past events back off in grid view', () => {
      const config = buildConfig({ time_grid: { show_past_events: false } });

      expect(resolveEffectiveConfig(config, 'grid').show_past_events).toBe(false);
      expect(resolveEffectiveConfig(config, 'list').show_past_events).toBe(false);
    });

    it('keeps every divergent default reachable through the block', () => {
      Object.keys(TIME_GRID_DEFAULT_OVERRIDES).forEach((key) => {
        expect(TIME_GRID_OVERRIDE_KEYS).toContain(key);
      });
    });

    it('pins every grid divergent default by value, in both directions', () => {
      // 🚨 A test that walks this table cannot notice a row leaving it — the loop above
      // runs one fewer time and stays green — and it turns out it cannot notice one
      // ARRIVING either. Five color rows were added here in the same afternoon as this
      // pin, with every gate passing and nothing in the suite recording that grid now
      // resolves five options the card level never asked it to. Both directions are
      // silent, because this table changes what the card *tells* the user rather than
      // what it draws.
      //
      // So it is compared whole, against a literal. Adding a row here means adding it
      // below on purpose and saying why in the docblock; that is the cost, and it is the
      // point.
      //
      // 🚨 This comment used to end by saying `check:docs` reconciled the grid-view table
      // and its count against this one, and it did not — measured with a control, a grep
      // of `check-docs.mjs` for `TIME_GRID`, `grid-view` or `divergent` returned zero
      // against four hits for `COLUMN_DEFAULT_OVERRIDES` and two for `column-view`, so the
      // search worked and the gate was absent. The thirteen entries agreed with the docs
      // by luck. A comment claiming a reconciliation that does not exist is worse than no
      // comment, because it is exactly what stops the next person adding one.
      //
      // Check 17b now does it, on the KEY SET and the spelled-out count, both directions —
      // so this pin owns the VALUES and that gate owns which options are in the table.
      expect({ ...TIME_GRID_DEFAULT_OVERRIDES }).toEqual({
        day_separator_width: '1px',
        day_separator_color: 'color-mix(in srgb, var(--divider-color) 75%, transparent)',
        day_spacing: '1px',
        description_color: 'accent',
        event_background_opacity: 20,
        event_color: 'accent',
        event_font_size: '12px',
        location_color: 'accent',
        progress_bar_color: 'accent',
        time_color: 'accent',
        progress_bar_width: '100%',
        show_empty_days: true,
        show_location: false,
        show_past_events: true,
        min_lane_width: 56,
      });
    });

    it('shrinks the event title in grid view and leaves the other layouts alone', () => {
      // The whole path, not the table entry: a key can sit in the overrides and still be
      // inert, because `resolveEffectiveConfig` only hoists what is also an override key
      // and the property the stylesheet reads is written from the resolved config rather
      // than from the raw one. Asserting the table alone would pass with either half
      // missing.
      const config = buildConfig({ view: 'grid' });

      expect(resolveEffectiveConfig(config, 'grid').event_font_size).toBe('12px');
      expect(resolveEffectiveConfig(config, 'list').event_font_size).toBe('14px');
      expect(resolveEffectiveConfig(config, 'column').event_font_size).toBe('14px');
      expect(
        generateCustomPropertiesObject(resolveEffectiveConfig(config, 'grid'))[
          '--calendar-card-font-size-event'
        ],
      ).toBe('12px');
    });

    it("lets a user's own event font size win over the grid default", () => {
      // The reason this is a divergent default rather than a `.grid-event` font-size:
      // a hardcoded stylesheet value would beat the user, and both routes to setting one
      // have to survive — the block, and the top level with no block written.
      const inBlock = buildConfig({ view: 'grid', time_grid: { event_font_size: '18px' } });
      const topLevel = buildConfig({ view: 'grid', event_font_size: '18px' });

      expect(resolveEffectiveConfig(inBlock, 'grid').event_font_size).toBe('18px');
      // A top-level value does NOT reach grid, which is what "divergent default" means —
      // pinned so the difference between the two routes is a decision rather than a
      // surprise.
      expect(resolveEffectiveConfig(topLevel, 'grid').event_font_size).toBe('12px');
      expect(resolveEffectiveConfig(topLevel, 'list').event_font_size).toBe('18px');
    });
  });

  /**
   * `day_spacing` as the column gutter — the merge that retired `day_gap`.
   *
   * The two keys always described one concept on two axes: the configurable space
   * between adjacent days, vertical when they are stacked and horizontal when they sit
   * side by side. Carrying a second name for the second axis meant a user who wanted
   * tighter days had to learn which name applied to which layout.
   *
   * The consequence worth pinning is that the gutter is now an *override* rather than
   * a column-only option, so it inherits: a top-level `day_spacing` reaches the column
   * grid with no `column:` block written at all.
   */
  describe('day_spacing as the column gutter', () => {
    it('inherits the top-level value with no column block', () => {
      const config = buildConfig({ day_spacing: '18px' });

      expect(resolveEffectiveConfig(config, 'column').day_spacing).toBe('18px');
    });

    it('prefers a column override over the top-level value', () => {
      const config = buildConfig({ day_spacing: '18px', column: { day_spacing: '4px' } });

      expect(resolveEffectiveConfig(config, 'column').day_spacing).toBe('4px');
      expect(resolveEffectiveConfig(config, 'list').day_spacing).toBe('18px');
    });

    it('coerces a bare number written against a length-valued override', () => {
      // Home Assistant's YAML parser types `day_spacing: 4` as a number. A number is
      // not a CSS length: it reaches styleMap as "4", the browser rejects the
      // declaration, and the columns collapse to a zero gutter. COLUMN_LENGTH_KEYS has
      // always protected the column-only options from this; overrides had no
      // equivalent, which only started to matter when the gutter moved into the
      // override list.
      const config = buildConfig({
        column: { day_spacing: 4 } as unknown as Types.Config['column'],
      });

      expect(resolveEffectiveConfig(config, 'column').day_spacing).toBe('4px');
    });

    it('leaves a number alone where the shipped default is not a pixel length', () => {
      // Length-ness is inferred from the shape of the key's DEFAULT_CONFIG value, so
      // the coercion cannot misfire on a genuinely numeric option and turn a line
      // count into "2px".
      const config = buildConfig({
        column: { title_max_lines: 2 } as unknown as Types.Config['column'],
      });

      expect(resolveEffectiveConfig(config, 'column').title_max_lines).toBe(2);
    });
  });

  /**
   * `COLUMN_ONLY_KEYS` have no top-level counterpart, so hoisting one would put a key
   * on the configuration that no `Types.Config` field describes — and would shadow
   * nothing, since there is nothing there to shadow. They stay in the block for
   * `resolveColumnOption`, which is still the only reader.
   */
  it('does not hoist column-only options to the top level', () => {
    const config = buildConfig({
      show_location: false,
      column: { show_location: true, day_header_gap: '20px' },
    });

    const merged = resolveEffectiveConfig(config, 'column') as unknown as Record<string, unknown>;

    expect(merged.show_location).toBe(true);
    expect(merged.day_header_gap).toBeUndefined();
  });

  it('keeps the block intact so column-only options still resolve downstream', () => {
    const config = buildConfig({
      show_location: false,
      column: { show_location: true, day_header_gap: '20px' },
    });

    const merged = resolveEffectiveConfig(config, 'column');

    expect(merged.column).toBe(config.column);
    expect(resolveColumnOption(merged, 'day_header_gap')).toBe('20px');
  });

  /**
   * The end-to-end case that motivated the merge. `max_height` is read only by the
   * custom-property map, which takes a configuration and no view — so before this
   * resolver existed, `column: { max_height }` parsed, validated and did nothing.
   */
  it('carries an override into the emitted custom properties', () => {
    const config = buildConfig({
      max_height: 'none',
      column: { max_height: '250px' },
    });

    expect(generateCustomPropertiesObject(config)['--calendar-card-max-height']).toBe('none');
    expect(
      generateCustomPropertiesObject(resolveEffectiveConfig(config, 'column'))[
        '--calendar-card-max-height'
      ],
    ).toBe('250px');
  });
});

/**
 * View-semantics predicates.
 *
 * These replaced inline view comparisons so each shipped view has its own explicit answer.
 */
describe('view-semantics predicates', () => {
  it('applies compact-mode limits in list view only', () => {
    expect(viewAppliesCompactLimits('list')).toBe(true);
    expect(viewAppliesCompactLimits('column')).toBe(false);
    expect(viewAppliesCompactLimits('grid')).toBe(false);
  });

  it('inherits the card-level answer everywhere except grid', () => {
    expect(multidaySplitPolicy('list')).toBe('inherit');
    expect(multidaySplitPolicy('column')).toBe('inherit');
    expect(multidaySplitPolicy('grid')).toBe('never');
  });
});

describe('validateView', () => {
  beforeEach(() => {
    warnMock.mockClear();
  });

  it.each(['list', 'column'] as const)('leaves %s untouched and stays silent', (view) => {
    const config = buildConfig({ view });

    validateView(config);

    expect(config.view).toBe(view);
    expect(warnMock).not.toHaveBeenCalled();
  });

  // The failure this exists for: a typo matches no `=== 'column'` branch anywhere, so
  // the card renders a complete, correct-looking list with nothing to connect it to
  // what the user wrote.
  it('coerces a misspelled view to list and names the offending value', () => {
    const config = buildConfig();
    config.view = 'colunm' as unknown as Types.EffectiveView;

    validateView(config);

    expect(config.view).toBe('list');
    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(warnMock.mock.calls[0][0]).toContain('colunm');
  });

  // A key written explicitly as `undefined` still overwrites the shipped default —
  // `Object.entries` yields it, and only plain objects recurse — so `view` can be absent
  // despite being a required field.
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 3],
  ])('coerces %s to list', (_label, value) => {
    const config = buildConfig();
    config.view = value as unknown as Types.EffectiveView;

    validateView(config);

    expect(config.view).toBe('list');
    expect(warnMock).toHaveBeenCalledTimes(1);
  });
});

describe('validateColumnOverrides', () => {
  beforeEach(() => {
    warnMock.mockClear();
  });

  it('stays silent for a block of valid overrides', () => {
    validateColumnOverrides(
      buildConfig({
        column: { show_location: false, show_description: true, event_font_size: '11px' },
      }),
    );
    expect(warnMock).not.toHaveBeenCalled();
  });

  it('stays silent when there is no block at all', () => {
    validateColumnOverrides(buildConfig());
    expect(warnMock).not.toHaveBeenCalled();
  });

  // Every option that decides which events are loaded. One of these inside the block
  // would mean a Home Assistant API call each time the viewport crossed the
  // breakpoint between views. `days_to_show` is not among them: the load spans the
  // longest view, so a per-view count needs no call (tests/view-days-to-show.test.ts).
  it.each([
    'entities',
    'start_date',
    'first_day_of_week',
    'weather_entity',
    'refresh_interval',
    'refresh_on_navigate',
  ])('warns that %s cannot be overridden because it is loaded from Home Assistant', (key) => {
    const config = buildConfig();
    config.column = { [key]: 1 } as unknown as Types.ColumnOverrides;

    validateColumnOverrides(config);

    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(warnMock.mock.calls[0][0]).toContain(`column.${key}`);
    expect(warnMock.mock.calls[0][0]).toContain('loaded from Home Assistant');
  });

  // A layout's own `weather:` is its weather, except beside the block written before v6, which
  // decides every layout's weather while it names an entity.
  it('warns about a layout’s weather only beside the weather written before v6', () => {
    const perLayout = buildConfig({ weather_entity: 'weather.home' });
    perLayout.column = { weather: { position: 'event' } } as Types.ColumnOverrides;
    validateColumnOverrides(perLayout);
    expect(warnMock).not.toHaveBeenCalled();

    const asBefore = buildConfig({ weather: { entity: 'weather.home' } });
    asBefore.column = { weather: { position: 'event' } } as Types.ColumnOverrides;
    validateColumnOverrides(asBefore);
    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(warnMock.mock.calls[0][0]).toContain('"column.weather"');
    expect(warnMock.mock.calls[0][0]).toContain('weather_entity');
  });

  it('accepts the column-only options now that the column view implements them', () => {
    // These three were reported as "planned but not implemented yet" until the column
    // view built them. The message was correct then and would be a lie now, so this test
    // inverts: the keys must validate silently.
    const config = buildConfig();
    config.column = {
      day_header_gap: '8px',
      day_header_separator_width: '1px',
      day_header_separator_color: 'red',
    } as unknown as Types.ColumnOverrides;

    validateColumnOverrides(config);

    expect(warnMock).not.toHaveBeenCalled();
  });

  it('distinguishes a real top-level option from an unrecognized one', () => {
    const config = buildConfig();
    config.column = {
      background_color: 'red',
      shwo_location: true,
    } as unknown as Types.ColumnOverrides;

    validateColumnOverrides(config);

    expect(warnMock).toHaveBeenCalledTimes(2);
    expect(warnMock.mock.calls[0][0]).toContain('cannot be overridden per view');
    expect(warnMock.mock.calls[1][0]).toContain('not a recognized option');
  });

  // These graduated out of the "planned but not implemented" set as each feature landed
  // -- five when week numbers shipped, six more when the separators did. That set is now
  // empty and its warning branch is gone from `validateColumnOverrides`, so what is left
  // to protect is the inverse: a shipped key must never warn the user away from an option
  // that works.
  it.each([
    'show_week_numbers',
    'show_current_week_number',
    'week_number_font_size',
    'week_number_color',
    'week_number_background_color',
    'day_separator_width',
    'day_separator_color',
    'week_separator_width',
    'week_separator_color',
    'month_separator_width',
    'month_separator_color',
  ])('accepts %s inside the block now that it renders in column view', (key) => {
    const config = buildConfig();
    // The value is beside the point here, which is whether the key is accepted, except that
    // a font size is now validated as one: 'iso' would be refused as a font size.
    const value = key === 'week_number_font_size' ? '12px' : 'iso';
    config.column = { [key]: value } as unknown as Types.ColumnOverrides;

    validateColumnOverrides(config);

    expect(warnMock).not.toHaveBeenCalled();
  });

  // The mirror-image mistake, and the more likely one: the reference documentation
  // lists these keys beside genuine top-level options, so nothing about their
  // presentation signals that they are nested. Left unreported they are silently inert,
  // and each view that owns the key needs its own placement hint.
  it.each(['day_header_gap', 'day_header_separator_width', 'day_header_separator_color'])(
    'warns when %s is written at the top level instead of inside the block',
    (key) => {
      const config = buildConfig();
      (config as unknown as Record<string, unknown>)[key] = '32px';

      validateColumnOverrides(config);

      expect(warnMock).toHaveBeenCalledTimes(2);
      expect(warnMock.mock.calls[0][0]).toContain(`top-level "${key}"`);
      expect(warnMock.mock.calls[0][0]).toContain(`column: { ${key}`);
      expect(warnMock.mock.calls[1][0]).toContain(`top-level "${key}"`);
      expect(warnMock.mock.calls[1][0]).toContain(`time_grid: { ${key}`);
    },
  );

  it('does not mistake a correctly nested column-only option for a top-level one', () => {
    // Guards the pairing between the two checks above: a validator that looked at the
    // merged config rather than at own top-level keys would fire on a correct config.
    const config = buildConfig();
    config.column = { day_header_gap: '8px' } as unknown as Types.ColumnOverrides;

    validateColumnOverrides(config);

    expect(warnMock).not.toHaveBeenCalled();
  });

  it('never throws, so one bad option cannot blank the card', () => {
    const config = buildConfig();
    config.column = { nonsense: {} } as unknown as Types.ColumnOverrides;
    expect(() => validateColumnOverrides(config)).not.toThrow();
  });
});

describe('column view config surface', () => {
  it('defaults to list view', () => {
    expect(DEFAULT_CONFIG.view).toBe('list');
    expect(buildConfig().view).toBe('list');
  });

  it('ships every override key as a real top-level option', () => {
    // The block can only ever override options that exist; a typo here would give a
    // key that resolves to undefined at every call site.
    for (const key of COLUMN_OVERRIDE_KEYS) {
      expect(DEFAULT_CONFIG).toHaveProperty(key);
    }
  });

  it('keeps the column-only keys out of the override list', () => {
    // The inverse invariant. `COLUMN_ONLY_KEYS` exist only inside `column:`, so a key
    // appearing in both lists would mean either a phantom top-level option or an
    // override with nothing to inherit from.
    for (const key of COLUMN_ONLY_KEYS) {
      expect(DEFAULT_CONFIG).not.toHaveProperty(key);
      expect(COLUMN_OVERRIDE_KEYS).not.toContain(key);
    }
  });

  it('supplies a default for every column-only key', () => {
    // These cannot default through DEFAULT_CONFIG, because DEFAULT_CONFIG.column is
    // undefined by design. COLUMN_DEFAULTS is the only thing standing between them
    // and an undefined reaching the stylesheet.
    //
    // One key is exempt, and the exemption is named rather than implied:
    // `min_days_to_show` defaults to two, or to `days_to_show` under cramp, which is not a
    // constant and so cannot live in a static table. It is covered by its own assertion
    // below, so the invariant "every column-only key has a default" still holds end to end
    // -- what is relaxed is only *where* that default is written down.
    const DYNAMIC_DEFAULT_KEYS = ['min_days_to_show'];

    for (const key of COLUMN_ONLY_KEYS) {
      if (DYNAMIC_DEFAULT_KEYS.includes(key)) continue;
      expect(COLUMN_DEFAULTS).toHaveProperty(key);
    }
  });

  it('defaults min_days_to_show to one on a card that pages, else to days_to_show', () => {
    // The other half of the exemption above. Without this the dynamic default would
    // be unasserted, and the loop's `continue` would be a hole rather than a
    // redirection.
    expect(resolveMinDaysToShow({ ...DEFAULT_CONFIG, ...PAGING, days_to_show: 7 })).toBe(1);
    expect(resolveMinDaysToShow({ ...DEFAULT_CONFIG, days_to_show: 7 })).toBe(7);
    expect(resolveMinDaysToShow({ ...DEFAULT_CONFIG, ...PAGING, days_to_show: 1 })).toBe(1);
    expect(
      resolveMinDaysToShow({
        ...DEFAULT_CONFIG,
        days_to_show: 7,
        column: { min_days_fallback: 'cramp' },
      }),
    ).toBe(7);
  });

  it('pins each column-only default to its literal value', () => {
    // Deliberately literal, and deliberately not a loop over COLUMN_DEFAULTS.
    //
    // The shape test above passed while the two separator defaults were both wrong
    // — `toBeTruthy()` is satisfied by any non-empty string, so it accepted a
    // suppressed separator ('0px') just as happily as a visible one. An assertion
    // written as `resolveColumnOption(...) === COLUMN_DEFAULTS.x` is no better: it
    // compares the code to itself, so both sides move together under any edit.
    //
    // Spec B2 rules these values. Changing one here without changing the spec is the
    // mistake this test exists to catch, so update the spec first. The separator width
    // has been through that loop once already: it shipped as '1px' per the original
    // B2, was live-reviewed, and B2 was formally amended to '0px'. This test failing
    // is the expected first step of any such change, not an obstacle to route around.
    const config = buildConfig();

    expect(resolveColumnOption(config, 'day_header_gap')).toBe('8px');
    expect(resolveColumnOption(config, 'day_header_separator_width')).toBe('0px');
    expect(resolveColumnOption(config, 'day_header_separator_color')).toBe(
      'color-mix(in srgb, var(--primary-text-color) 18%, transparent)',
    );
  });

  it('prefers a configured column-only value over its default', () => {
    const config = buildConfig();
    config.column = { day_header_gap: '24px' };

    expect(resolveColumnOption(config, 'day_header_gap')).toBe('24px');
    // Untouched siblings still fall through to their defaults, asserted as a literal
    // rather than against COLUMN_DEFAULTS so this cannot pass by moving with the code.
    expect(resolveColumnOption(config, 'day_header_separator_width')).toBe('0px');
  });

  it('coerces a bare number to px for length-valued column options', () => {
    // Home Assistant's YAML parser types an unquoted `1` as a number, and styleMap
    // would emit `border-top-width: 1` — invalid CSS, dropped by the browser, so the
    // separator disappears entirely. The nastier of the two cases: the user asked for
    // a visible separator and got nothing.
    const config = buildConfig();
    config.column = {
      day_header_gap: 4,
      day_header_separator_width: 1,
    } as unknown as Types.Config['column'];

    expect(resolveColumnOption(config, 'day_header_gap')).toBe('4px');
    expect(resolveColumnOption(config, 'day_header_separator_width')).toBe('1px');
  });

  it('coerces a bare number typed as a string, which is what the editor hands back', () => {
    // The test above covers YAML's number. The visual editor cannot produce one: both
    // of these fields are `selector: { text: {} }` (schemas/layout.ts, schemas/separators.ts),
    // and an HA text field always hands back a string. So typing `12` into "Day header
    // gap" stores `'12'`, which is the *same* invalid CSS as the number case — the style
    // attribute is written as `border-top-width:12` and the browser discards it.
    //
    // This half was missed because the two coercion paths were separate: `coercePixelLength`
    // infers length-ness from `DEFAULT_CONFIG`, and neither of these keys is in it — they
    // live in `COLUMN_DEFAULTS`. Both paths now share `coercePixelLengthAgainst`, so a new
    // length-valued column option is covered by construction rather than by remembering.
    const config = buildConfig();
    config.column = {
      day_header_gap: '12',
      day_header_separator_width: '1',
    } as unknown as Types.Config['column'];

    expect(resolveColumnOption(config, 'day_header_gap')).toBe('12px');
    expect(resolveColumnOption(config, 'day_header_separator_width')).toBe('1px');
  });

  it('leaves a column-only option that is not a length alone', () => {
    // The other half of the invariant, and the reason length-ness is inferred from the
    // shipped default rather than assumed: a bare number is meaningful for some options
    // and appending `px` to those would be the mirror-image bug.
    const config = buildConfig();
    config.column = {
      day_header_separator_color: '12',
      min_days_fallback: 'cramp',
    } as unknown as Types.Config['column'];

    expect(resolveColumnOption(config, 'day_header_separator_color')).toBe('12');
    expect(resolveColumnOption(config, 'min_days_fallback')).toBe('cramp');
  });

  it('leaves an already-suffixed length alone, from either source', () => {
    const config = buildConfig();
    config.column = { day_header_gap: '12px' };

    expect(resolveColumnOption(config, 'day_header_gap')).toBe('12px');
  });

  it('treats a bare zero as a suppressed length', () => {
    const config = buildConfig();
    config.column = { day_header_separator_width: 0 } as unknown as Types.Config['column'];

    expect(resolveColumnOption(config, 'day_header_separator_width')).toBe('0px');
    expect(isZeroLength(resolveColumnOption(config, 'day_header_separator_width'))).toBe(true);
  });

  it('recognizes every spelling of a zero length', () => {
    for (const value of ['0', '0px', '0em', '0%', ' 0px ']) {
      expect(isZeroLength(value)).toBe(true);
    }

    for (const value of ['1px', '0.5px', 'var(--x)', '', '10px']) {
      expect(isZeroLength(value)).toBe(false);
    }
  });

  it('excludes every fetch-time option from the override keys', () => {
    // `show_past_events` and `filter_duplicates` were in this list until each was traced
    // to the API call and found not to reach it. Membership is decided by that trace, not
    // by whether an option sounds like it selects events — see the note on
    // FETCH_TIME_KEYS. The two are now overridable and covered by
    // tests/view-content-overrides.test.ts.
    //
    // Iterating the exported set rather than a literal copy of it is what makes this gate
    // fire in the addition direction: a new fetch-time key is covered the moment it is
    // declared. The whole set is pinned by value, so emptying it — which would make the loop
    // vacuous — fails, and so does a key leaving it unannounced. `days_to_show` left in v5:
    // the card loads the longest count among its views, so it is overridable per view, and
    // its load is covered by tests/view-days-to-show.test.ts.
    expect([...FETCH_TIME_KEYS].sort()).toEqual([
      'entities',
      'first_day_of_week',
      'profiles',
      'refresh_interval',
      'refresh_on_navigate',
      'start_date',
      'todo_lists',
      'weather',
      'weather_entity',
    ]);

    for (const key of FETCH_TIME_KEYS) {
      expect(COLUMN_OVERRIDE_KEYS, key).not.toContain(key);
    }
  });

  it('sends profiles and lists written in a view block to the top level', () => {
    // Before v7.2's profiles joined the set, `list.profiles` read as an option the card does not
    // know, with no Move button, though it is the card's calendars written one level too deep.
    const profiles = [{ calendars: ['calendar.anna'] }];
    expect(
      findMisplacedOptions({ list: { profiles }, month: { todo_lists: ['todo.chores'] } }),
    ).toEqual([
      { kind: 'fetch-time', key: 'profiles', from: 'list', to: [null] },
      { kind: 'fetch-time', key: 'todo_lists', from: 'month', to: [null] },
    ]);
  });

  // Pinned by value so a key leaving the table, or joining it unannounced, fails here: a loop
  // over the table's own keys cannot see an entry go.
  it('pins the whole override table by value', () => {
    expect([...COLUMN_OVERRIDE_KEYS].sort()).toEqual([
      'additional_card_spacing',
      'allday_badge',
      'allday_badge_color',
      'allday_badge_style',
      'card_height',
      'card_max_height',
      'countdown_exact_days',
      'countdown_max_days',
      'day_font_size',
      'day_line',
      'day_separator_color',
      'day_separator_width',
      'day_spacing',
      'days_to_show',
      'description_color',
      'description_font_size',
      'description_icon_size',
      'description_max_lines',
      'duplicate_accent_color',
      'empty_day_color',
      'empty_day_text',
      'event_background_opacity',
      'event_color',
      'event_font_size',
      'event_gap',
      'event_icon_vertical_alignment',
      'event_spacing',
      'filter_duplicates',
      'height',
      'lane_separator_color',
      'lane_separator_width',
      'lanes',
      'location_color',
      'location_font_size',
      'location_icon_size',
      'location_max_lines',
      'max_height',
      'month_font_size',
      'month_separator_color',
      'month_separator_width',
      'now_color',
      'past_date_font_weight',
      'past_date_opacity',
      'past_date_scale',
      'past_event_opacity',
      'progress_bar_color',
      'progress_bar_height',
      'progress_bar_width',
      'remove_location_country',
      'scroll',
      'scroll_long_titles',
      'show_countdown',
      'show_countdown_allday',
      'show_current_week_number',
      'show_description',
      'show_description_allday',
      'show_duration',
      'show_empty_days',
      'show_empty_today',
      'show_end_time',
      'show_labels',
      'show_location',
      'show_location_allday',
      'show_month',
      'show_multiday_allday_time',
      'show_now_indicator',
      'show_past_events',
      'show_progress_bar',
      'show_single_allday_time',
      'show_time',
      'show_time_left',
      'show_week_numbers',
      'split_multiday_events',
      'time_color',
      'time_font_size',
      'time_icon_size',
      'time_max_lines',
      'time_position',
      'time_two_digit_hours',
      'title_max_lines',
      'today_date_font_weight',
      'today_date_scale',
      'today_indicator',
      'today_indicator_color',
      'today_indicator_size',
      'vertical_line_width',
      'week_number_background_color',
      'week_number_color',
      'week_number_font_size',
      'week_separator_color',
      'week_separator_width',
      'weekday_font_size',
    ]);
  });

  /**
   * The same exclusion one table over, and for a reason the fetch-time note does not cover.
   *
   * A **processing-time** option is read inside `processEvents`, which runs on the fetch path
   * against the card's raw config — `resolveEffectiveConfig` never reaches it, because the
   * effective view is not known that early. So a processing-time key added to
   * `COLUMN_OVERRIDE_KEYS` produces an override the editor offers, `validateColumnOverrides`
   * accepts and the config stores, which is then hoisted at render time into a value nothing
   * ever reads. Exactly the "no-op wearing the costume of a feature" the note above describes,
   * arriving through the other door.
   *
   * Measured rather than argued: adding `event_type` to `Types.ColumnOverrides` and to
   * `COLUMN_OVERRIDE_KEYS` left `npx tsc --noEmit` clean and every test in the suite green,
   * while `resolveEffectiveConfig(config, 'column').event_type` returned `timed` and the
   * filter went on reading `all`.
   *
   * This is a coupling, not a prohibition. Making one of these overridable means making the
   * filter path view-aware first; until then the honest thing is for the attempt to fail here.
   *
   * The size guard does the same job as the one above — emptying the array would make the loop
   * vacuous and this test green.
   */
  it('excludes every processing-time option from the override keys', () => {
    expect(PROCESSING_TIME_KEYS.length).toBeGreaterThan(0);

    for (const key of PROCESSING_TIME_KEYS) {
      expect(COLUMN_OVERRIDE_KEYS, key).not.toContain(key);
    }
  });

  /**
   * Cluster completeness for the today indicator.
   *
   * `today_indicator_color` shipped absent from the override list while `today_indicator`
   * and `_size` were both present, so a card could override whether the dot appears and
   * how large it is but not what color it is. Nothing failed -- an override list is a
   * flat array, and a missing entry is indistinguishable from a deliberate exclusion
   * until someone tries to use it. Asserting the cluster as a unit means the next key
   * added to it cannot be half-wired the same way.
   *
   * `_position` is the deliberate exclusion, and it is asserted rather than merely
   * omitted: column view renders the dot inline on the weekday row, so the key is inert
   * there, and an override for an inert key is a no-op wearing the costume of a feature.
   */
  it('carries the whole today-indicator cluster except the inert position key', () => {
    for (const key of ['today_indicator', 'today_indicator_size', 'today_indicator_color']) {
      expect(COLUMN_OVERRIDE_KEYS).toContain(key);
    }

    expect(COLUMN_OVERRIDE_KEYS).not.toContain('today_indicator_position');
  });
});

describe('column.min_day_width normalization', () => {
  it('defaults to 140', () => {
    expect(resolveColumnOption(buildConfig(), 'min_day_width')).toBe(140);
  });

  it('reads a configured value out of the column block', () => {
    const config = buildConfig({ column: { min_day_width: 220 } });
    expect(resolveColumnOption(config, 'min_day_width')).toBe(220);
  });

  it('accepts a numeric string, which is what the editor persists', () => {
    const config = buildConfig({
      column: { min_day_width: '220' as unknown as number },
    });
    expect(resolveColumnOption(config, 'min_day_width')).toBe(220);
  });

  // The #327 inputs. Each would otherwise coerce to 0 or NaN and make every viewport
  // wide enough for any number of columns — or none.
  //
  // This matters more here than it did at the top level. The key used to be swept by
  // `normalizeNumericOptions`; inside `column:` it is raw user input that reaches
  // `computeColumnThresholdPx` unvalidated unless `normalizeColumnValue` catches it.
  it.each([
    ['empty string', ''],
    ['null', null],
    ['non-numeric text', 'wide'],
    ['NaN', Number.NaN],
    ['zero', 0],
    ['negative', -100],
  ])('falls back to the default for %s', (_label, value) => {
    const config = buildConfig({
      column: { min_day_width: value as unknown as number },
    });
    expect(resolveColumnOption(config, 'min_day_width')).toBe(140);
  });

  // The threshold is the reason the validation above exists, so assert the outcome
  // and not only the resolver: a bad value must not widen or disable the fallback.
  it('keeps the view-switch threshold finite for an unusable value', () => {
    const config = buildConfig({
      days_to_show: 3,
      column: { min_day_width: 'wide' as unknown as number },
    });
    expect(computeColumnThresholdPx(config)).toBe(140 * 3 + 32 + 2 * 10);
  });
});

/**
 * Width-based fallback.
 *
 * Spec A3-C: above the threshold you get the columns you asked for, below it you get
 * a list. The card never silently drops columns to make a narrow width work, because
 * a user who asked for three days and got two has been lied to about what they are
 * looking at.
 */
describe('computeColumnThresholdPx', () => {
  it('fits the default config inside a standard Home Assistant section', () => {
    // 140 x 3 + 32 padding + 2 x 10 gutter = 472, against a measured 500px section.
    //
    // This assertion has now flipped twice, and the history matters because the
    // arithmetic has three independent terms that have each moved:
    //
    //   - It first read "fits", at min 152 with 8px padding and a 4px gap.
    //   - Live review then widened the padding to 32px (so the first column lines up
    //     with the card title) and the gap to 12px (adjacent columns read as one
    //     block without it). That pushed the threshold to 512 and the assertion was
    //     rewritten to "needs more than a single-span section", recording the loss as
    //     a deliberate, reviewed cost.
    //   - That cost was then rejected on sight: a default 3-day card rendering as a
    //     list in the single most common desktop placement is not an acceptable
    //     default, whatever the reasoning behind it. min_day_width dropped
    //     152 -> 140 to buy the fit back without giving up the padding or the gap.
    //
    // The margin is thinner than 476-vs-500 suggests, because the view only *enters*
    // column mode at threshold + VIEW_SWITCH_HYSTERESIS_PX / 2 = 488. That is the
    // number with 12px of headroom, not 472. 144 would have computed 484 and entered
    // at 500 -- an apparent fit sitting exactly on the boundary. Recompute the enter
    // threshold, not just the raw one, before touching any of the three terms.
    const threshold = computeColumnThresholdPx(buildConfig());

    expect(threshold).toBe(472);
    expect(threshold + VIEW_SWITCH_HYSTERESIS_PX / 2).toBeLessThanOrEqual(500);
  });

  it('scales with days_to_show', () => {
    const config = buildConfig();
    config.days_to_show = 5;

    // 140 x 5 + 32 + 4 x 10 = 772
    expect(computeColumnThresholdPx(config)).toBe(772);
  });

  it('accounts for a configured gutter', () => {
    const config = buildConfig();
    // Deliberately not 10px: that is the default, so the assertion would pass even if
    // the configured value were ignored entirely.
    config.column = { day_spacing: '20px' };

    // 140 x 3 + 32 + 2 x 20 = 492
    expect(computeColumnThresholdPx(config)).toBe(492);
  });

  it('reads a pixel gutter whatever case its unit is written in', () => {
    // CSS units are case-insensitive, so `20PX` is a 20px gutter the browser renders as
    // one. A case-sensitive match reads it as unresolvable and substitutes the 10px
    // default, under-counting the threshold by twice the difference.
    //
    // The value matters for the same reason it does above: `10PX` would pass either way,
    // because the fallback is also 10.
    const lower = computeColumnThresholdPx(buildConfig({ column: { day_spacing: '20px' } }));

    expect(lower).toBe(492);

    for (const written of ['20PX', '20Px', '20pX'] as const) {
      const config = buildConfig();
      config.column = { day_spacing: written };

      expect(computeColumnThresholdPx(config), written).toBe(lower);
    }
  });

  it('falls back rather than producing NaN for a non-px gutter', () => {
    // `day_spacing` is a CSS length, so `2em` and `calc(...)` are legal values the card
    // cannot resolve without layout. A NaN threshold compares false against every
    // width, which would silently pin the card to one view forever.
    const config = buildConfig();
    config.column = { day_spacing: '2em' };

    const threshold = computeColumnThresholdPx(config);
    expect(Number.isFinite(threshold)).toBe(true);
    // Asserting the same number as the default-config case above is the point: it pins
    // the two together, which is what `DEFAULT_DAY_GAP_PX` exists to guarantee.
    //
    // It is a fallback, not a free lunch. A resolvable-but-non-px gutter is under-counted
    // by twice its excess over the default — `3rem` (48px) should threshold at 548 and
    // gets 472 — so the card switches to columns some 76px narrower than it should, which
    // is the overflow the threshold exists to prevent. Accepted, because resolving
    // `em`/`rem` needs layout this pass does not have, and an under-count degrades
    // gradually where NaN pins the card to one view forever.
    expect(threshold).toBe(472);
  });

  it('refuses to reserve space a negative gutter does not save', () => {
    // `column-gap` is `normal | <length-percentage [0,∞]>`, so a browser discards a
    // negative value and renders no gutter. Subtracting it from the threshold would
    // reserve space the layout is not saving and select columns that cannot fit: this
    // configuration thresholds at 252px unguarded, so a 280px card renders three 83px
    // columns against the 140px floor it was told to honor. Tracks are `minmax(0, 1fr)`,
    // so the arithmetic is the only thing holding that floor.
    const config = buildConfig();
    config.column = { day_spacing: '-100px', min_day_width: 140 };

    // Same number as the default-gutter case: the negative value is replaced, not clamped.
    expect(computeColumnThresholdPx(config)).toBe(472);
    expect(resolveColumnFit('column', config, 280, null)).toEqual({ view: 'list', columns: 0 });
  });

  it('keeps a zero gutter, which is a legitimate request', () => {
    // The guard above mirrors the `> 0` test `min_day_width` already applies, but the
    // two floors differ: a card with no gutter is a real layout, a zero-width column
    // is not. Pinning this stops the guard being tightened to `> 0` by symmetry.
    const config = buildConfig();
    config.column = { day_spacing: '0px' };

    // 140 x 3 + 32 + 2 x 0 = 452
    expect(computeColumnThresholdPx(config)).toBe(452);
  });
});

describe('resolveEffectiveView', () => {
  // The Schmitt trigger is centered on the threshold, so neither edge is the threshold
  // itself. Deriving both from the exported constant rather than hardcoding 508/476
  // (the default threshold is now 472; 492 below is a deliberate round test input)
  // means widening the band cannot leave these tests asserting a stale geometry while
  // still passing.
  const THRESHOLD = 492;
  const HALF = VIEW_SWITCH_HYSTERESIS_PX / 2;
  const ENTER = THRESHOLD + HALF;
  const LEAVE = THRESHOLD - HALF;

  it('leaves a list request alone at every width', () => {
    for (const width of [200, THRESHOLD, 2000, null]) {
      expect(resolveEffectiveView('list', width, THRESHOLD, null)).toBe('list');
    }
  });

  it('renders columns at or above the entry edge', () => {
    expect(resolveEffectiveView('column', ENTER, THRESHOLD, null)).toBe('column');
    expect(resolveEffectiveView('column', 1200, THRESHOLD, null)).toBe('column');
  });

  it('falls back to a list below the entry edge', () => {
    expect(resolveEffectiveView('column', ENTER - 1, THRESHOLD, null)).toBe('list');
    expect(resolveEffectiveView('column', 320, THRESHOLD, null)).toBe('list');
  });

  it('renders the requested view before the first measurement', () => {
    // A null width means "not measured yet", not "zero wide". Treating it as narrow
    // would flash a list layout for one frame on every column card that loads.
    expect(resolveEffectiveView('column', null, THRESHOLD, null)).toBe('column');
  });

  it('holds the column view down to the leaving edge', () => {
    // Already in column view, drifting under the threshold: stay put. Without this, a
    // card sitting within a pixel of the boundary flips layout on every scrollbar
    // appearance or font swap.
    expect(resolveEffectiveView('column', THRESHOLD - 1, THRESHOLD, 'column')).toBe('column');
    // The edge is inclusive, matching the inclusive `>=` at the entry edge, so neither
    // boundary is a special case to remember.
    expect(resolveEffectiveView('column', LEAVE, THRESHOLD, 'column')).toBe('column');
  });

  it('leaves the column view once past the leaving edge', () => {
    expect(resolveEffectiveView('column', LEAVE - 1, THRESHOLD, 'column')).toBe('list');
    expect(resolveEffectiveView('column', 200, THRESHOLD, 'column')).toBe('list');
  });

  it('centers the band on the threshold rather than hanging it below', () => {
    // The band used to run from the threshold down to threshold - 32, so a card had to
    // reach the *full* computed threshold to enter column view but only lost it a full
    // band later. Widening a window therefore felt far stickier than narrowing it, which
    // is the behavior this centering exists to fix. Assert both edges relative to the
    // threshold so a regression to the asymmetric form fails here rather than in a
    // subjective "feels wrong" report.
    expect(resolveEffectiveView('column', THRESHOLD, THRESHOLD, 'list')).toBe('list');
    expect(resolveEffectiveView('column', ENTER, THRESHOLD, 'list')).toBe('column');
    expect(resolveEffectiveView('column', THRESHOLD, THRESHOLD, 'column')).toBe('column');
    expect(resolveEffectiveView('column', LEAVE - 1, THRESHOLD, 'column')).toBe('list');
    // The total width of the band is what protects against oscillation, and centering
    // must not have changed it.
    expect(ENTER - LEAVE).toBe(VIEW_SWITCH_HYSTERESIS_PX);
  });
});

describe('resolveViewOnMeasurement', () => {
  // Not the default threshold (that is 472). This is the value that was live when the
  // regression below was measured, and these are pure-function inputs, so it is kept
  // as the historical record rather than tracked against COLUMN_DEFAULTS.
  const THRESHOLD = 492;
  const ENTER = THRESHOLD + VIEW_SWITCH_HYSTERESIS_PX / 2;
  const LEAVE = THRESHOLD - VIEW_SWITCH_HYSTERESIS_PX / 2;

  it('applies the enter threshold to the first measurement', () => {
    // Regression: measured live in Home Assistant. A 464px card against a 492px
    // threshold rendered columns, because the optimistic pre-measurement `column`
    // seeded the hysteresis and the first measurement was judged against 460.
    expect(resolveViewOnMeasurement('column', null, 464, THRESHOLD, 'column')).toBe('list');
    // The whole band is affected, not just the width that exposed it.
    expect(resolveViewOnMeasurement('column', null, ENTER - 1, THRESHOLD, 'column')).toBe('list');
    expect(resolveViewOnMeasurement('column', null, ENTER, THRESHOLD, 'column')).toBe('column');
  });

  it('applies the hysteresis band once a measurement has confirmed the view', () => {
    // Same width, same rendered view, different history: now the band is earned. The
    // width has to sit *inside* the band for the contrast to mean anything, which the
    // original 464 no longer does now that the band is centered -- 464 is below the
    // leaving edge, so it would resolve to a list either way and the test would pass
    // for the wrong reason.
    const insideBand = THRESHOLD - 1;
    expect(insideBand).toBeGreaterThanOrEqual(LEAVE);
    expect(insideBand).toBeLessThan(ENTER);
    expect(resolveViewOnMeasurement('column', 800, insideBand, THRESHOLD, 'column')).toBe('column');
    expect(resolveViewOnMeasurement('column', null, insideBand, THRESHOLD, 'column')).toBe('list');
    expect(resolveViewOnMeasurement('column', 800, LEAVE - 1, THRESHOLD, 'column')).toBe('list');
  });

  it('never lets the band help a card that is rendering a list', () => {
    expect(resolveViewOnMeasurement('column', 200, ENTER - 1, THRESHOLD, 'list')).toBe('list');
    expect(resolveViewOnMeasurement('column', 200, ENTER, THRESHOLD, 'list')).toBe('column');
  });

  it('leaves a list request alone regardless of measurement history', () => {
    expect(resolveViewOnMeasurement('list', null, 2000, THRESHOLD, 'list')).toBe('list');
    expect(resolveViewOnMeasurement('list', 2000, 2000, THRESHOLD, 'list')).toBe('list');
  });
});

describe('computeColumnThresholdPxFor', () => {
  it('reproduces computeColumnThresholdPx at days_to_show', () => {
    // The generalization must be a strict superset, not a reimplementation that
    // happens to agree at the default. Swept, because a single spot check would pass
    // for a function that ignored its argument entirely.
    for (const days of [1, 2, 3, 5, 7, 14]) {
      const config = buildConfig();
      config.days_to_show = days;

      expect(computeColumnThresholdPxFor(config, days)).toBe(computeColumnThresholdPx(config));
    }
  });

  it('costs one column width plus one gutter per additional column', () => {
    const config = buildConfig();

    expect(computeColumnThresholdPxFor(config, 1)).toBe(140 + 32);
    expect(computeColumnThresholdPxFor(config, 2)).toBe(140 * 2 + 32 + 10);
    expect(computeColumnThresholdPxFor(config, 3)).toBe(140 * 3 + 32 + 2 * 10);
    expect(computeColumnThresholdPxFor(config, 7)).toBe(140 * 7 + 32 + 6 * 10);
  });
});

describe('resolveMinDaysToShow', () => {
  it('defaults Columns to one column where the card pages, as Grid', () => {
    for (const [days, floor] of [
      [7, 1],
      [3, 1],
      [2, 1],
      [1, 1],
    ]) {
      const config = buildConfig({ ...PAGING, days_to_show: days });
      expect(resolveMinDaysToShow(config), `days_to_show: ${days}`).toBe(floor);
    }
  });

  it('reads the default against the layout’s own days, not the card’s', () => {
    const config = buildConfig(PAGING);
    config.days_to_show = 1;
    config.column = { days_to_show: 7 };

    expect(resolveMinDaysToShow(config)).toBe(1);
    // Without paging the default is every day: the column block's seven, not the card's one.
    expect(resolveMinDaysToShow({ ...config, toolbar: undefined })).toBe(7);
  });

  it('keeps every day by default where nothing pages to a day it would shed', () => {
    // No toolbar, a toolbar without the date navigation, and the navigation asked for on a
    // toolbar that is not shown: none has an arrow or a swipe, so Columns keeps every day or
    // falls back to the list, as before it shed. A floor written is kept as written.
    for (const toolbar of [undefined, { show: true, navigation: false }, { navigation: true }]) {
      const config = buildConfig({ ...(toolbar ? { toolbar } : {}), days_to_show: 7 });
      expect(resolveMinDaysToShow(config), JSON.stringify(toolbar)).toBe(7);
      const written = { ...config, column: { min_days_to_show: 3 } };
      expect(resolveMinDaysToShow(written), JSON.stringify(toolbar)).toBe(3);
    }
  });

  it('keeps every day by default where the card squeezes rather than falls back', () => {
    // "Keep the columns, narrower" kept every configured day before the default changed, and
    // still does: under cramp an unset floor is the layout's own count.
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_fallback: 'cramp' };

    expect(resolveMinDaysToShow(config)).toBe(7);
  });

  it('keeps a floor written as the day count, the old default', () => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 7 };

    expect(resolveMinDaysToShow(config)).toBe(7);
  });

  it('leaves Grid’s default at one, squeezing or not', () => {
    const config = buildConfig({ days_to_show: 7 });

    expect(resolveMinDaysToShow(config, 'grid')).toBe(1);
    const cramp = { ...config, time_grid: { min_days_fallback: 'cramp' as const } };
    expect(resolveMinDaysToShow(cramp, 'grid')).toBe(1);
  });

  it('reads a configured floor out of the column block', () => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 3 };

    expect(resolveMinDaysToShow(config)).toBe(3);
  });

  it('clamps a floor above the ceiling down to days_to_show', () => {
    // Asking for at least 9 columns out of a 7-day fetch is not a layout the card can
    // produce; the honest reading is "never reduce", which is days_to_show.
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 9 };

    expect(resolveMinDaysToShow(config)).toBe(7);
  });

  it('clamps zero and negatives up to one', () => {
    for (const value of [0, -1, -100]) {
      const config = buildConfig({ days_to_show: 7, column: { min_days_to_show: value } });
      expect(resolveMinDaysToShow(config)).toBe(1);
    }
  });

  it('floors a fractional floor rather than rendering a fraction of a column', () => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 3.9 };

    expect(resolveMinDaysToShow(config)).toBe(3);
  });

  it('falls back to the default floor for a value that is not a number', () => {
    // The column block is raw user input and never passes through normalizeConfig's
    // numeric sweep, so a string reaches this function intact.
    for (const value of ['banana', '', Number.NaN, Number.POSITIVE_INFINITY]) {
      const config = buildConfig({
        ...PAGING,
        days_to_show: 7,
        column: { min_days_to_show: value as unknown as number },
      });
      expect(resolveMinDaysToShow(config)).toBe(1);
    }
  });

  it('accepts a numeric string, matching every other column length', () => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: '4' as unknown as number };

    expect(resolveMinDaysToShow(config)).toBe(4);
  });
});

describe('resolveMinDaysFallback', () => {
  it('defaults to the wholesale list fallback the card shipped with', () => {
    expect(resolveMinDaysFallback(buildConfig())).toBe('list');
  });

  it('honors an explicit cramp', () => {
    const config = buildConfig();
    config.column = { min_days_fallback: 'cramp' };

    expect(resolveMinDaysFallback(config)).toBe('cramp');
  });

  it('treats an unrecognized value as list rather than as not-list', () => {
    // The trap this function exists to close. `normalizeColumnValue` has no notion of
    // an enum, so a typo arrives here as a plain string -- and a naive
    // `value === 'list' ? 'list' : 'cramp'` would read every typo as an instruction to
    // cramp, which is the behavior the user did not ask for.
    const config = buildConfig();

    for (const value of ['lst', 'List', 'columns', '', 'true']) {
      config.column = { min_days_fallback: value as Types.ColumnMinDaysFallback };
      expect(resolveMinDaysFallback(config)).toBe('list');
    }
  });
});

describe('resolveColumnFit — equivalence with resolveEffectiveView, every day kept', () => {
  // The load-bearing test of the whole density framework.
  //
  // With min_days_to_show at days_to_show the staircase has exactly one step and must be
  // indistinguishable from the boundary it replaces. That was the default until v6, when
  // Columns began shedding to two; it is still how a card keeps every day, so it is still
  // pinned.
  //
  // Swept rather than spot-checked, and swept across both hysteresis states, because
  // the two functions apply the band in structurally different places -- one adjusts
  // the threshold, the other adjusts the width -- and agreement at a handful of widths
  // would not establish that those are the same thing.
  const widthsAround = (threshold: number) => {
    const offsets = [-400, -100, -33, -17, -16, -15, -1, 0, 1, 15, 16, 17, 33, 100, 400];
    return offsets.map((offset) => threshold + offset).filter((width) => width > 0);
  };

  for (const days of [1, 3, 7]) {
    it(`agrees at every sampled width for days_to_show: ${days}`, () => {
      const config = buildConfig();
      config.days_to_show = days;
      config.column = { min_days_to_show: days };
      const threshold = computeColumnThresholdPx(config);

      for (const width of widthsAround(threshold)) {
        for (const previousView of ['list', 'column'] as Types.EffectiveView[]) {
          const previousFit = { view: previousView, columns: previousView === 'column' ? days : 0 };

          expect(resolveColumnFit('column', config, width, previousFit).view).toBe(
            resolveEffectiveView('column', width, threshold, previousView),
          );
        }

        // And with no confirmed previous layout, where neither applies the band.
        expect(resolveColumnFit('column', config, width, null).view).toBe(
          resolveEffectiveView('column', width, threshold, null),
        );
      }
    });
  }

  it('renders every configured column whenever it renders columns at all', () => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 7 };
    const threshold = computeColumnThresholdPx(config);

    for (const width of widthsAround(threshold)) {
      const fit = resolveColumnFit('column', config, width, null);
      expect(fit.columns).toBe(fit.view === 'column' ? 7 : 0);
    }
  });

  it('answers optimistically before the first measurement', () => {
    const config = buildConfig();
    config.days_to_show = 7;

    expect(resolveColumnFit('column', config, null, null)).toEqual({ view: 'column', columns: 7 });
    expect(resolveColumnFit('column', config, 0, null)).toEqual({ view: 'column', columns: 7 });
  });

  it('leaves a list request alone', () => {
    const config = buildConfig();

    expect(resolveColumnFit('list', config, 2000, null)).toEqual({ view: 'list', columns: 0 });
    expect(resolveColumnFit('list', config, 100, null)).toEqual({ view: 'list', columns: 0 });
  });
});

describe('resolveColumnFit — reduction', () => {
  it('sheds down to one column by default, then falls back to the list', () => {
    // Two columns need 140 * 2 + 32 + 10 = 322px, entered at 322 + 16; one needs 140 + 32 =
    // 172px, entered at 188. A phone keeps Columns, and only a card narrower than any phone draws
    // the list (backlog item 663).
    const config = buildConfig(PAGING);
    config.days_to_show = 7;

    for (const [width, fit] of [
      [2000, { view: 'column', columns: 7 }],
      [637, { view: 'column', columns: 3 }],
      [487, { view: 'column', columns: 2 }],
      [390, { view: 'column', columns: 2 }],
      [338, { view: 'column', columns: 2 }],
      [337, { view: 'column', columns: 1 }],
      [188, { view: 'column', columns: 1 }],
      [187, { view: 'list', columns: 0 }],
    ] as const) {
      expect(resolveColumnFit('column', config, width, null), `${width}px`).toEqual(fit);
    }
  });

  it('shows two days with lanes on a phone, the names over them', () => {
    // Beside a lane track of 72px and its gap two days need 404px, entered at 420, wider than a
    // phone. Below that the names stand over the days, which then need what they need without
    // lanes: 322px, entered at 338, and one 172px, entered at 188.
    const config = buildConfig({
      ...PAGING,
      days_to_show: 7,
      lanes: true,
      entities: ['calendar.anna', 'calendar.ben'],
    });

    for (const [width, fit] of [
      [570, { view: 'column', columns: 3 }],
      [569, { view: 'column', columns: 2 }],
      [420, { view: 'column', columns: 2 }],
      [419, { view: 'column', columns: 2, namesOver: true }],
      [338, { view: 'column', columns: 2, namesOver: true }],
      [337, { view: 'column', columns: 1, namesOver: true }],
      [188, { view: 'column', columns: 1, namesOver: true }],
      [187, { view: 'list', columns: 0 }],
    ] as const) {
      expect(resolveColumnFit('column', config, width, null), `${width}px`).toEqual(fit);
    }
  });

  it('places the lane names by the width alone, never by the days asked for', () => {
    const lanes = (days: number, column: Partial<Types.ColumnOverrides> = {}) =>
      buildConfig({
        ...PAGING,
        days_to_show: days,
        lanes: true,
        entities: ['calendar.anna'],
        column: column as Types.ColumnOverrides,
      });
    const over = (config: Types.Config, width: number, previous: ColumnFit | null = null) =>
      resolveColumnFit('column', config, width, previous).namesOver === true;

    for (const days of [1, 2, 3, 7]) {
      expect(over(lanes(days), 900), `${days} days, wide`).toBe(false);
      expect(over(lanes(days), 390), `${days} days, phone`).toBe(true);
    }
    // Held days that scroll sideways too, and narrow days, of which more would fit without the
    // track than beside it: a card never loses a day by growing.
    expect(over(lanes(5, { min_days_to_show: 5, min_days_fallback: 'cramp' }), 390)).toBe(true);
    const narrow = lanes(7, { min_day_width: 60 });
    let most = 0;
    for (let width = 100; width < 700; width += 1) {
      const { columns } = resolveColumnFit('column', narrow, width, null);
      expect(columns, `${width}px`).toBeGreaterThanOrEqual(most);
      most = columns;
    }

    // Kept within the band by the layout on screen, also where the count is asked for anew.
    const week = lanes(7);
    const beside = { view: 'column', columns: 2 } as const;
    const above = { view: 'column', columns: 2, namesOver: true } as const;
    for (const width of [388, 404, 419]) {
      expect(over(week, width, beside), `${width}px, beside`).toBe(false);
      expect(over(week, width, above), `${width}px, over`).toBe(true);
      expect(resolveColumnFitIfPicked('column', lanes(1), width, beside).namesOver).toBeUndefined();
      expect(resolveColumnFitIfPicked('column', lanes(1), width, above).namesOver).toBe(true);
    }
    expect(over(week, 387, beside)).toBe(true);
    expect(over(week, 420, above)).toBe(false);
  });

  it('keeps every day or falls back to the list by default where nothing pages', () => {
    // Seven columns need 140 * 7 + 32 + 60 = 1072px, entered at 1072 + 16.
    const config = buildConfig();
    config.days_to_show = 7;

    for (const [width, fit] of [
      [2000, { view: 'column', columns: 7 }],
      [1088, { view: 'column', columns: 7 }],
      [1087, { view: 'list', columns: 0 }],
      [390, { view: 'list', columns: 0 }],
    ] as const) {
      expect(resolveColumnFit('column', config, width, null), `${width}px`).toEqual(fit);
    }
  });

  // The worked example from the density spec: 7 configured days, floor of 3.
  //
  // Thresholds at defaults (140 wide, 10 gutter, 32 padding) are
  // 140n + 32 + 10(n-1), so: 3 -> 472, 4 -> 622, 5 -> 772, 6 -> 922, 7 -> 1072.
  const build = (overrides: Partial<Types.ColumnOverrides> = {}) => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 3, ...overrides };
    return config;
  };

  it('drops one column at a time from a cold start', () => {
    // With no confirmed previous layout each column must clear its *enter* threshold,
    // raw + VIEW_SWITCH_HYSTERESIS_PX / 2, for the same reason a cold-started view has
    // to clear it: nothing has yet demonstrated that the card is that wide.
    const config = build();

    for (const [width, columns] of [
      [2000, 7],
      [1088, 7],
      [1087, 6],
      [938, 6],
      [937, 5],
      [788, 5],
      [787, 4],
      [638, 4],
      [637, 3],
      [488, 3],
    ] as const) {
      expect(resolveColumnFit('column', config, width, null)).toEqual({
        view: 'column',
        columns,
      });
    }
  });

  it('drops one column at a time across a continuous resize', () => {
    // What actually happens in a browser: a settled layout, then a width that moves a
    // pixel at a time. Asserted as a sweep rather than a table because the property
    // that matters is monotonicity -- the count may only ever decrease as the card
    // narrows, and only by one at a time.
    const config = build();
    let fit = resolveColumnFit('column', config, 2000, null);
    const drops: number[] = [];

    expect(fit).toEqual({ view: 'column', columns: 7 });

    for (let width = 2000; width >= 300; width -= 1) {
      const next = resolveColumnFit('column', config, width, fit);

      if (next.view === 'column' && fit.view === 'column' && next.columns !== fit.columns) {
        expect(next.columns).toBe(fit.columns - 1);
        drops.push(width);
      }

      fit = next;
    }

    // Leave thresholds: raw - VIEW_SWITCH_HYSTERESIS_PX / 2, one per boundary.
    expect(drops).toEqual([1055, 905, 755, 605]);
    expect(fit).toEqual({ view: 'list', columns: 0 });
  });

  it('falls back to list below the floor by default', () => {
    const config = build();

    expect(resolveColumnFit('column', config, 471, null)).toEqual({ view: 'list', columns: 0 });
    expect(resolveColumnFit('column', config, 200, null)).toEqual({ view: 'list', columns: 0 });
  });

  it('holds the floor below it when asked to cramp', () => {
    const config = build({ min_days_fallback: 'cramp' });

    // Columns now narrower than min_day_width, which is the entire point: the
    // minimum is a judgment about legibility and the user is entitled to overrule it.
    expect(resolveColumnFit('column', config, 471, null)).toEqual({ view: 'column', columns: 3 });
    expect(resolveColumnFit('column', config, 200, null)).toEqual({ view: 'column', columns: 3 });
    expect(resolveColumnFit('column', config, 1, null)).toEqual({ view: 'column', columns: 3 });
  });

  it('never exceeds days_to_show however wide the card gets', () => {
    const config = build();

    expect(resolveColumnFit('column', config, 100000, null).columns).toBe(7);
  });

  it('applies hysteresis at every boundary, not just the last one', () => {
    const config = build();

    // Sitting just below the 5-column threshold of 772. Coming from 5 columns the
    // band holds it there; coming from 4 it does not yet grant the fifth.
    const holding = { view: 'column' as const, columns: 5 };
    const growing = { view: 'column' as const, columns: 4 };

    expect(resolveColumnFit('column', config, 765, holding).columns).toBe(5);
    expect(resolveColumnFit('column', config, 765, growing).columns).toBe(4);

    // Outside the band both agree.
    expect(resolveColumnFit('column', config, 750, holding).columns).toBe(4);
    expect(resolveColumnFit('column', config, 790, growing).columns).toBe(5);
  });

  it('keeps adjacent hysteresis bands from overlapping at a pathological width floor', () => {
    // With min_day_width at 12 and a 10px gutter the boundaries sit 22px apart,
    // so an unclamped +/-16 band would reach past its neighbor and the trigger would
    // oscillate rather than damp. The clamp caps the half-band at (22 - 1) / 2.
    //
    // Swept over every width in the dense region, asserting the only property that
    // actually matters: the answer never moves by more than one column per pixel, in
    // either direction, from any starting layout.
    const config = buildConfig();
    config.days_to_show = 7;
    config.column = { min_days_to_show: 1, min_day_width: 12 };

    for (let width = 40; width <= 220; width += 1) {
      const from = resolveColumnFit('column', config, width, null);
      const stepped = resolveColumnFit('column', config, width + 1, from);

      expect(Math.abs(stepped.columns - from.columns)).toBeLessThanOrEqual(1);
    }
  });
});

describe('resolveColumnFit — grid reduction', () => {
  const build = (overrides: Partial<Types.TimeGridOverrides> = {}) => {
    const config = buildConfig();
    config.days_to_show = 7;
    config.time_grid = { ...overrides };
    return config;
  };

  it('uses the grid density defaults rather than column density', () => {
    const config = build();
    config.column = { min_day_width: 300, min_days_to_show: 5, min_days_fallback: 'cramp' };

    // 3 x 100 + 32 of card padding + 3 gutters (two between days, one before the axis)
    // + a 48px max-content axis. The gutter is grid's own 1px, not the card-level 10px:
    // the threshold has to reserve the space the grid renderer actually draws, or it
    // sheds a column the card had room for.
    expect(resolveMinDaysToShow(config, 'grid')).toBe(1);
    expect(computeColumnThresholdPxFor(config, 3, 'grid')).toBe(383);
    expect(resolveColumnFit('grid', config, 426, null)).toEqual({ view: 'grid', columns: 3 });
  });

  it('owns weekend shading as a grid-only option, not a shared one', () => {
    // Grid-only, so it resolves through the block and has no top-level counterpart at
    // all. That is the half a rendering test cannot state: a shared key with a divergent
    // default would satisfy every assertion about grid and still be writable — and
    // silently inert — on a list or column card.
    expect(resolveTimeGridOption(build(), 'weekend_background_color')).toBe(
      'color-mix(in srgb, var(--primary-text-color) 4%, transparent)',
    );
    expect(
      resolveTimeGridOption(
        build({ weekend_background_color: 'transparent' }),
        'weekend_background_color',
      ),
    ).toBe('transparent');
    expect(TIME_GRID_ONLY_KEYS).toContain('weekend_background_color');
    expect(Object.keys(DEFAULT_CONFIG)).not.toContain('weekend_background_color');
    expect(COLUMN_OVERRIDE_KEYS as ReadonlyArray<string>).not.toContain('weekend_background_color');

    // A non-string is refused rather than coerced, so a YAML `weekend_background_color: 0`
    // cannot reach the style attribute as a bare number.
    expect(
      resolveTimeGridOption(
        build({ weekend_background_color: 0 as unknown as string }),
        'weekend_background_color',
      ),
    ).toBe('color-mix(in srgb, var(--primary-text-color) 4%, transparent)');
  });

  it("owns today's shading as a grid-only option, off by default", () => {
    // The weekend tint's twin in every way but its default: `transparent`, so no card
    // changes until a color is set.
    expect(resolveTimeGridOption(build(), 'today_background_color')).toBe('transparent');
    expect(
      resolveTimeGridOption(
        build({ today_background_color: 'rgb(1, 2, 3)' }),
        'today_background_color',
      ),
    ).toBe('rgb(1, 2, 3)');
    expect(TIME_GRID_ONLY_KEYS).toContain('today_background_color');
    expect(Object.keys(DEFAULT_CONFIG)).not.toContain('today_background_color');
    expect(COLUMN_OVERRIDE_KEYS as ReadonlyArray<string>).not.toContain('today_background_color');

    // A non-string is refused rather than coerced to a length.
    expect(
      resolveTimeGridOption(
        build({ today_background_color: 0 as unknown as string }),
        'today_background_color',
      ),
    ).toBe('transparent');
  });

  it('reserves the grid gutter the grid renderer draws, not the card-level one', () => {
    // The falsifier for the paragraph above, and the one thing a threshold figure alone
    // cannot show: a card-level `day_spacing` is invisible to grid, and a block one is not.
    const cardLevel = build();
    cardLevel.day_spacing = '40px';

    expect(computeColumnThresholdPxFor(cardLevel, 3, 'grid')).toBe(383);
    expect(computeColumnThresholdPxFor(build({ day_spacing: '40px' }), 3, 'grid')).toBe(500);
  });

  it('lets grid override its own minimum day width', () => {
    const config = build({ min_day_width: 120 });

    expect(computeColumnThresholdPxFor(config, 3, 'grid')).toBe(443);
  });

  it('reserves a fixed time axis and every gap before accepting day tracks', () => {
    const config = build({ axis_width: '48px' });

    expect(computeColumnThresholdPxFor(config, 3, 'grid')).toBe(383);
    expect(resolveColumnFit('grid', config, 368, null)).toEqual({ view: 'grid', columns: 2 });
  });

  it('reads a pixel axis width whatever case its unit is written in', () => {
    // CSS units are case-insensitive, so `128PX` paints at 128px. A case-sensitive match
    // reserves the 48px `max-content` fallback instead and accepts a day column the card
    // has no room for. `48px` cannot state this: the fallback is also 48, so both branches
    // agree by coincidence and the assertion holds whether the match succeeds or not.
    const lower = computeColumnThresholdPxFor(build({ axis_width: '128px' }), 3, 'grid');

    expect(lower).toBe(463);

    for (const written of ['128PX', '128Px', '128pX'] as const) {
      expect(computeColumnThresholdPxFor(build({ axis_width: written }), 3, 'grid'), written).toBe(
        lower,
      );
    }
  });

  it('keeps the axis-to-day gap when hidden max-content labels collapse the axis', () => {
    const config = build({ axis_width: 'max-content', show_axis_labels: false });

    expect(computeColumnThresholdPxFor(config, 3, 'grid')).toBe(335);
  });

  // 🚨 The trap `axis_label_minutes` sets, and the reason it is more than a formatting
  // change. `max-content` sizes the drawn gutter from its own labels, so a cadence below
  // the hour widens it for free — and this arithmetic, which decides how many day columns
  // fit and whether the grid falls back to another view at all, would carry on reserving
  // the hour-label width. The card renders plausibly and fits one column too many.
  it('reserves a wider axis once the cadence puts minutes on every label', () => {
    const hourly = computeColumnThresholdPxFor(build({ axis_label_minutes: 60 }), 3, 'grid');

    expect(hourly).toBe(383);
    // 72 rather than 48: measured at 63.14px painted in 12-hour format, and the
    // reservation cannot read the clock convention because it runs before a `hass` is in
    // hand.
    expect(computeColumnThresholdPxFor(build({ axis_label_minutes: 30 }), 3, 'grid')).toBe(
      hourly + 24,
    );
  });

  it('reserves the hour-label width at every cadence that stays on the hour', () => {
    // The coarser cadences draw a SUBSET of today's labels, so they cannot need more room
    // than today — and reserving less would be an over-fit rather than an under-fit, which
    // is the direction that overflows. Same figure, deliberately.
    for (const cadence of [60, 120, 180] as const) {
      expect(
        computeColumnThresholdPxFor(build({ axis_label_minutes: cadence }), 3, 'grid'),
        `cadence ${cadence}`,
      ).toBe(383);
    }
  });

  it('reserves nothing for a cadence whose labels are switched off', () => {
    // The cadence is moot without `show_axis_labels`, and must not cost a pixel: the
    // hidden branch is tested first, so the wider reservation cannot leak into a card
    // drawing no gutter at all.
    const config = build({
      axis_width: 'max-content',
      show_axis_labels: false,
      axis_label_minutes: 30,
    });

    expect(computeColumnThresholdPxFor(config, 3, 'grid')).toBe(335);
  });

  it('accounts an explicit pixel axis exactly, whatever the cadence says', () => {
    // An explicit width is the user's own measurement, so the cadence must not add to it.
    for (const cadence of [30, 60, 120, 180] as const) {
      expect(
        computeColumnThresholdPxFor(
          build({ axis_width: '48px', axis_label_minutes: cadence }),
          3,
          'grid',
        ),
        `cadence ${cadence}`,
      ).toBe(383);
    }
  });

  it('falls back to list below one grid day by default', () => {
    const config = build();

    expect(resolveColumnFit('grid', config, 196, null)).toEqual({ view: 'list', columns: 0 });
    expect(resolveColumnFit('grid', config, 197, null)).toEqual({ view: 'grid', columns: 1 });
  });

  it('holds a one-day grid when asked to cramp', () => {
    const config = build({ min_days_fallback: 'cramp' });

    expect(resolveColumnFit('grid', config, 1, null)).toEqual({ view: 'grid', columns: 1 });
  });

  it('clamps a configured grid floor into the day range', () => {
    expect(resolveMinDaysToShow(build({ min_days_to_show: 4 }), 'grid')).toBe(4);
    expect(resolveMinDaysToShow(build({ min_days_to_show: 99 }), 'grid')).toBe(7);
    expect(resolveMinDaysToShow(build({ min_days_to_show: 0 }), 'grid')).toBe(1);
  });

  it('keeps the documented grid width defaults pinned', () => {
    expect(TIME_GRID_DEFAULTS.min_day_width).toBe(100);
    expect(TIME_GRID_DEFAULTS.min_days_to_show).toBe(1);
    expect(TIME_GRID_DEFAULTS.min_days_fallback).toBe('list');
    expect(TIME_GRID_DEFAULTS.axis_width).toBe('max-content');
  });

  // Both values are Apple's, and both are load-bearing for how the grid reads: one rule
  // per hour means every rule on the card is a labeled one, and 48px is enough for two
  // stacked lines of event text. Pinned by value because nothing else would notice either
  // of them moving — a finer ruling and a shorter hour both still render.
  it('rules the axis once an hour, at an hour height that seats two lines of text', () => {
    expect(TIME_GRID_DEFAULTS.slot_minutes).toBe(60);
    expect(TIME_GRID_DEFAULTS.hour_height).toBe('48px');
  });

  it('normalizes grid slot density to the declared numeric union', () => {
    expect(
      resolveTimeGridOption(
        build({ slot_minutes: '20' as unknown as Types.TimeGridSlotMinutes }),
        'slot_minutes',
      ),
    ).toBe(20);
    expect(
      resolveTimeGridOption(
        build({ slot_minutes: 45 as Types.TimeGridSlotMinutes }),
        'slot_minutes',
      ),
    ).toBe(60);
  });

  // The label cadence is a second numeric union beside `slot_minutes`, and a separate
  // one: 15 and 20 are legitimate ruling densities and useless label densities, and 120
  // and 180 are the reverse. Sharing a validator would accept every value in both.
  it('normalizes the axis label cadence to its own declared union', () => {
    expect(TIME_GRID_DEFAULTS.axis_label_minutes).toBe(60);
    for (const value of [30, 60, 120, 180] as const) {
      expect(
        resolveTimeGridOption(build({ axis_label_minutes: value }), 'axis_label_minutes'),
        `cadence ${value}`,
      ).toBe(value);
    }
    expect(
      resolveTimeGridOption(
        build({ axis_label_minutes: '120' as unknown as Types.TimeGridAxisLabelMinutes }),
        'axis_label_minutes',
      ),
    ).toBe(120);
    // Both are ruling densities the ruling accepts, and neither is offered here.
    for (const value of [15, 20] as const) {
      expect(
        resolveTimeGridOption(
          build({ axis_label_minutes: value as unknown as Types.TimeGridAxisLabelMinutes }),
          'axis_label_minutes',
        ),
        `rejected ${value}`,
      ).toBe(60);
    }
  });

  it('coerces bare grid length values without discarding non-pixel units', () => {
    expect(resolveTimeGridOption(build({ axis_width: 60 as never }), 'axis_width')).toBe('60px');
    expect(resolveTimeGridOption(build({ axis_width: '60' }), 'axis_width')).toBe('60px');
    // `axis_width` is the exception to the second half of this test's name: it is
    // reserved in pixels before layout exists, so a non-pixel unit is folded rather
    // than carried. The moved case lives in `tests/grid-axis-width.test.ts`.
    expect(resolveTimeGridOption(build({ hour_height: 72 as never }), 'hour_height')).toBe('72px');
    expect(resolveTimeGridOption(build({ hour_height: '5em' }), 'hour_height')).toBe('5em');
  });

  it('normalizes grid min-days fallback to its declared values', () => {
    expect(resolveTimeGridOption(build({ min_days_fallback: 'cramp' }), 'min_days_fallback')).toBe(
      'cramp',
    );
    expect(
      resolveTimeGridOption(build({ min_days_fallback: 'banana' as never }), 'min_days_fallback'),
    ).toBe('list');
  });
});

describe('columnFitCrams', () => {
  /**
   * Whether a view is crammed, read two more ways while the card's own walk across every width,
   * in both directions, draws each layout from the one before, as the card does.
   *
   * The same configuration with `list` as its fallback, asked from the layout on screen, gives
   * way to the list at exactly the widths where `cramp` holds the floor instead. The two share
   * the hysteresis arithmetic, so this pins the decision, not the band. The band is pinned by
   * geometry instead: a crammed view is narrower than its floor of days needs at
   * `min_day_width`, give or take the hysteresis band, and a roomy one is not.
   */
  function reconcile(view: 'column' | 'grid', overrides: Record<string, unknown>): number {
    const cramp = buildConfig({ days_to_show: 7 });
    const list = buildConfig({ days_to_show: 7 });
    const block = view === 'grid' ? 'time_grid' : 'column';
    Object.assign(cramp, { [block]: { ...overrides, min_days_fallback: 'cramp' } });
    Object.assign(list, { [block]: { ...overrides, min_days_fallback: 'list' } });
    const floor = resolveMinDaysToShow(cramp, view);
    const needs = computeColumnThresholdPxFor(cramp, floor, view);

    let crammed = 0;
    const widths = Array.from({ length: 1400 }, (_, i) => i + 1);
    for (const sweep of [widths, [...widths].reverse()]) {
      let shown: ColumnFit | null = null;
      for (const width of sweep) {
        shown = resolveColumnFit(view, cramp, width, shown);
        const answer = columnFitCrams(view, cramp, width, shown);
        const label = `${view} ${JSON.stringify(overrides)} at ${width}px`;
        expect(answer, label).toBe(resolveColumnFit(view, list, width, shown).view === 'list');
        if (answer) {
          crammed += 1;
          expect(width, label).toBeLessThan(needs + VIEW_SWITCH_HYSTERESIS_PX);
        } else {
          expect(width, label).toBeGreaterThan(needs - VIEW_SWITCH_HYSTERESIS_PX);
        }
      }
    }
    return crammed;
  }

  it('is crammed exactly where the list fallback would have given way', () => {
    // Each walk must find crammed widths and roomy ones, or it proves nothing.
    for (const [view, overrides] of [
      ['grid', { min_days_to_show: 7 }],
      ['grid', { min_days_to_show: 3 }],
      ['grid', {}],
      ['column', { min_days_to_show: 5 }],
    ] as const) {
      const crammed = reconcile(view, overrides);
      expect(crammed, `${view} ${JSON.stringify(overrides)}`).toBeGreaterThan(0);
      expect(crammed, `${view} ${JSON.stringify(overrides)}`).toBeLessThan(2800);
    }
  });

  it('is never crammed without cramp, before a width is known, or for another view', () => {
    const config = buildConfig({ days_to_show: 7 });
    config.time_grid = { min_days_to_show: 7 };
    expect(columnFitCrams('grid', config, 100, { view: 'grid', columns: 7 })).toBe(false);

    config.time_grid = { min_days_to_show: 7, min_days_fallback: 'cramp' };
    expect(columnFitCrams('grid', config, 100, { view: 'grid', columns: 7 })).toBe(true);
    expect(columnFitCrams('grid', config, null, { view: 'grid', columns: 7 })).toBe(false);
    expect(columnFitCrams('grid', config, 100, { view: 'list', columns: 0 })).toBe(false);
    expect(columnFitCrams('list', config, 100, { view: 'list', columns: 0 })).toBe(false);
  });
});

describe('resolveColumnFitOnMeasurement', () => {
  const config = (() => {
    const built = buildConfig();
    built.days_to_show = 7;
    built.column = { min_days_to_show: 3 };
    return built;
  })();

  it('ignores the optimistic pre-measurement layout as a hysteresis seed', () => {
    // The mistake this wrapper exists to prevent, in its column-count form: the
    // optimistic answer claims 7 columns, and letting that seed the band would grant
    // the seventh column at a width that has never qualified for it.
    const optimistic = { view: 'column' as const, columns: 7 };

    expect(resolveColumnFitOnMeasurement('column', config, null, 1065, optimistic).columns).toBe(6);
  });

  it('applies the band once a measurement has confirmed the layout', () => {
    const confirmed = { view: 'column' as const, columns: 7 };

    expect(resolveColumnFitOnMeasurement('column', config, 1200, 1065, confirmed).columns).toBe(7);
  });
});

describe('resolveColumnFitIfPicked', () => {
  /**
   * What a pick, and a reset, draws, against the two rules it sits between: `fresh`, the
   * layout a fresh load draws, and `kept`, the layout a view on screen with every configured
   * day keeps. The switcher offers a view when the pick draws it, so the view must be the one
   * `kept` grants (`_viewFits`, and the reset button's `_viewChoiceShows`); the days must be
   * the ones a fresh load draws wherever it draws the view, and the floor where only the band
   * admits it. Swept a pixel at a time, with a count of the widths where the two rules
   * disagree, so a fixture that never reaches the band fails rather than passing vacuously.
   */
  const cases: Array<{
    name: string;
    view: Types.EffectiveView;
    overrides: Partial<Types.Config>;
    days: number;
    floor: number;
  }> = [
    { name: 'a seven-day grid', view: 'grid', overrides: {}, days: 7, floor: 1 },
    {
      name: 'a grid holding all seven days',
      view: 'grid',
      overrides: { time_grid: { min_days_to_show: 7 } },
      days: 7,
      floor: 7,
    },
    {
      name: 'seven columns, every day kept',
      view: 'column',
      overrides: { column: { min_days_to_show: 7 } },
      days: 7,
      floor: 7,
    },
    { name: 'seven columns by default', view: 'column', overrides: PAGING, days: 7, floor: 1 },
    { name: 'seven columns without paging', view: 'column', overrides: {}, days: 7, floor: 7 },
    {
      name: 'seven columns down to three',
      view: 'column',
      overrides: { column: { min_days_to_show: 3 } },
      days: 7,
      floor: 3,
    },
    {
      name: 'seven columns cramped at three',
      view: 'column',
      overrides: { column: { min_days_to_show: 3, min_days_fallback: 'cramp' } },
      days: 7,
      floor: 3,
    },
  ];

  it.each(cases)('draws what a fresh load draws, for $name', ({ view, overrides, days, floor }) => {
    const config = buildConfig({ days_to_show: days, ...overrides });
    let moreDays = 0;
    let bandOnly = 0;

    for (let width = 1; width <= 2400; width += 1) {
      const fresh = resolveColumnFit(view, config, width, null);
      const kept = resolveColumnFit(view, config, width, { view, columns: days });
      const picked = resolveColumnFitIfPicked(view, config, width);

      expect(picked.view, `view at ${width}px`).toBe(kept.view);
      if (fresh.view === view) {
        expect(picked, `layout at ${width}px`).toEqual(fresh);
        if (kept.columns > fresh.columns) moreDays += 1;
      } else if (picked.view === view) {
        expect(picked.columns, `floor at ${width}px`).toBe(floor);
        bandOnly += 1;
      }
      // The next measurement at the same width keeps what the pick drew.
      expect(resolveColumnFitOnMeasurement(view, config, width, width, picked)).toEqual(picked);
    }

    // Where the old rule drew a day more than a fresh load, and where only the band admits
    // the view: each fixture reaches at least one of them.
    expect(moreDays + bandOnly).toBeGreaterThan(0);
    if (floor < days) expect(moreDays).toBeGreaterThan(0);
    if (view === 'column' && floor === days) expect(bandOnly).toBeGreaterThan(0);
  });

  it('draws every day before the first measurement, as a fresh load does', () => {
    const config = buildConfig({ days_to_show: 7 });

    expect(resolveColumnFitIfPicked('grid', config, null)).toEqual({ view: 'grid', columns: 7 });
    expect(resolveColumnFitIfPicked('list', config, 400)).toEqual({ view: 'list', columns: 0 });
  });
});

describe('resolveViewOption and resolveEffectiveConfig agree', () => {
  // A caller must get the same answer whichever it reaches for. Each of these is a place the
  // two once parted while each implemented the rule on its own: only `resolveEffectiveConfig`
  // applied `coercePixelLength`, so a bare `day_spacing: 4` resolved to `4` through one path
  // and `'4px'` through the other; the per-key form honored a key the view does not hoist,
  // written into its block; and only the bulk form normalized the top level it merged onto.
  // The per-key form now reads the bulk one, and these pin that it still does.
  const bareNumberOverrides = Object.fromEntries(
    COLUMN_OVERRIDE_KEYS.map((key) => [key, 4]),
  ) as Types.ColumnOverrides;

  it('returns identical values for every override key', () => {
    const config = buildConfig({ view: 'column', column: bareNumberOverrides });
    const effective = resolveEffectiveConfig(config, 'column');

    const mismatches = COLUMN_OVERRIDE_KEYS.filter(
      (key) => resolveViewOption(config, key, 'column') !== effective[key],
    );

    expect(mismatches).toEqual([]);
  });

  it('coerces a bare number on a length-valued key, through either path', () => {
    // Cast because the type says `string` while YAML and the editor both hand over a
    // bare number — which is the whole reason `coercePixelLength` exists.
    const config = buildConfig({
      view: 'column',
      column: { day_spacing: 4 as unknown as string },
    });

    expect(resolveViewOption(config, 'day_spacing', 'column')).toBe('4px');
    expect(resolveEffectiveConfig(config, 'column').day_spacing).toBe('4px');
  });

  it('leaves a non-length key untouched, through either path', () => {
    const config = buildConfig({ view: 'column', column: { description_max_lines: 4 } });

    expect(resolveViewOption(config, 'description_max_lines', 'column')).toBe(4);
    expect(resolveEffectiveConfig(config, 'column').description_max_lines).toBe(4);
  });

  /**
   * A view's block holding an option the view does not read.
   *
   * The card renders Month from the bulk form, which hoists only `MONTH_OVERRIDE_KEYS`, so a
   * `month: { days_to_show: 2 }` draws exactly what the card would without it. The per-key form
   * used to answer 2 anyway, because it read any key its block held; no caller asked it then,
   * but the first one to ask would have been told Month draws something it does not.
   */
  it.each([
    ['month', 'days_to_show', 2, 5],
    ['month', 'day_spacing', '23px', '7px'],
    ['month', 'show_empty_days', true, false],
    ['list', 'multiday_banners', false, true],
    ['column', 'skip_first_events', 2, undefined],
  ] as const)(
    'answers the top level for %s when its block holds %s, which it does not read',
    (view, key, inBlock, atTop) => {
      const blockKey = OVERRIDE_BLOCK_BY_VIEW[view] as string;
      const config = buildConfig({
        view,
        [key]: atTop,
        [blockKey]: { [key]: inBlock },
      } as Partial<Types.Config>);
      const expected = (
        buildConfig({ view, [key]: atTop } as Partial<Types.Config>) as unknown as Record<
          string,
          unknown
        >
      )[key];

      expect(resolveEffectiveConfig(config, view)[key as keyof Types.Config]).toEqual(expected);
      expect(resolveViewOption(config, key as never, view)).toEqual(expected);
    },
  );

  /**
   * A top level nobody normalized: the editor reads `{ ...DEFAULT_CONFIG, ...raw }`, where
   * `setConfig` has not been. The bulk form normalizes what it merges, so the card's own count for
   * an unusable `days_to_show` is the shipped three; the per-key form used to return the raw value.
   */
  it('reads an unnormalized top level as the card does', () => {
    const raw = { ...DEFAULT_CONFIG, view: 'column', days_to_show: 0 } as Types.Config;

    expect(resolveEffectiveConfig(raw, 'column').days_to_show).toBe(DEFAULT_CONFIG.days_to_show);
    expect(resolveViewOption(raw, 'days_to_show', 'column')).toBe(DEFAULT_CONFIG.days_to_show);
  });
});
