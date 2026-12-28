/**
 * The List view's block in the editor's and the resolvers' words: a peer of `column:` and
 * `time_grid:` in the registry, over a top level that is a shared base rather than List's storage.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Value from '../src/rendering/editor/value';
import * as Logger from '../src/utils/logger';

/** The keys `VIEW_SCOPE` restricts to list, derived rather than written out. */
const LIST_ONLY = Object.keys(ViewConfig.VIEW_SCOPE).filter((key) => {
  const scope = ViewConfig.VIEW_SCOPE[key];
  return scope !== undefined && scope.size === 1 && scope.has('list');
});

/**
 * The registry entry, asserted present rather than assumed.
 *
 * @returns The list view's block
 */
function listBlock(): NonNullable<(typeof ViewConfig.VIEW_BLOCKS)['list']> {
  const block = ViewConfig.VIEW_BLOCKS.list;
  if (block === undefined) {
    throw new Error('No list block registered — the whole of this file now proves nothing');
  }
  return block;
}

describe('the list block is a registered peer', () => {
  it('registers alongside the other views and claims the `list` key', () => {
    expect(Object.keys(ViewConfig.VIEW_BLOCKS).sort()).toEqual(['column', 'grid', 'list', 'month']);
    expect(listBlock().blockKey).toBe('list');
  });

  it('makes no view-specific claim of its own', () => {
    // Load-bearing rather than incidental. `baseViewForWorkspace` builds the Shared
    // workspace's panels as list precisely because list adds no only-keys and no
    // divergent defaults, so building as list asserts nothing about any view.
    expect(listBlock().onlyKeys).toHaveLength(0);
    expect(listBlock().defaultOverrides).toEqual({});
  });

  it('carries every key column can override, the thirteen list-only ones, a lane’s width and `scroll`', () => {
    // `min_lane_width` is List's and Grid's, and `scroll` List's and Month's, so neither is
    // list-only nor Columns' to override.
    expect(new Set(ViewConfig.LIST_OVERRIDE_KEYS)).toEqual(
      new Set([...ViewConfig.COLUMN_OVERRIDE_KEYS, ...LIST_ONLY, 'min_lane_width', 'scroll']),
    );
    expect([...LIST_ONLY].sort()).toEqual([
      'compact_card_height',
      'compact_card_max_height',
      'compact_days_to_show',
      'compact_events_complete_days',
      'compact_events_to_show',
      'date_vertical_alignment',
      'event_order',
      'lanes_fallback',
      'month_separator_label',
      'month_separator_label_color',
      'month_separator_label_font_size',
      'skip_first_events',
      'today_indicator_position',
    ]);
  });

  it('resolves a list override over the shared base', () => {
    const config = buildConfig({
      view: 'list',
      event_font_size: '20px',
      list: { event_font_size: '30px' },
    } as unknown as Partial<Types.Config>);

    expect(ViewConfig.resolveEffectiveConfig(config, 'list').event_font_size).toBe('30px');
    expect(ViewConfig.resolveEffectiveConfig(config, 'column').event_font_size).toBe('20px');
  });

  it('leaves a configuration with no list block identical rather than copied', () => {
    // The card memoizes on configuration identity and hands the result to caches that
    // compare by reference, so allocating here would render correctly and turn every
    // downstream comparison into a miss.
    const config = buildConfig({ view: 'list' });

    expect(ViewConfig.resolveEffectiveConfig(config, 'list')).toBe(config);
  });
});

describe('validation reaches the list block', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  function messages(block: Record<string, unknown>): string[] {
    ViewConfig.validateColumnOverrides(
      buildConfig({ view: 'list', list: block } as unknown as Partial<Types.Config>),
    );
    return warn.mock.calls.map((call) => String(call[0]));
  }

  it('accepts an option the block may carry', () => {
    expect(messages({ event_font_size: '20px' })).toEqual([]);
  });

  it('gives a fetch-time option its tailored diagnostic', () => {
    expect(messages({ start_date: 'today+7' }).join('\n')).toContain(
      'it determines which events are loaded',
    );
  });

  it('accepts a day count of its own', () => {
    expect(messages({ days_to_show: 7 })).toEqual([]);
  });

  it('rejects another view\u2019s only-key', () => {
    expect(messages({ hour_height: 40 }).join('\n')).toContain('Ignoring "list.hour_height"');
  });
});

describe('the shared base refuses what has no top-level home', () => {
  it('offers a key more than one view reads', () => {
    expect(ViewConfig.appliesToSharedBase('event_font_size')).toBe(true);
    expect(ViewConfig.appliesToSharedBase('empty_day_color')).toBe(true);
  });

  it('withholds a key only one view reads', () => {
    for (const key of LIST_ONLY) {
      expect(ViewConfig.appliesToSharedBase(key), key).toBe(false);
    }
  });

  it('withholds a block-only key, which is unscoped for the opposite reason', () => {
    // 🚨 The trap this guards. `hour_height` and `min_day_width` are absent from
    // `VIEW_SCOPE` not because every view reads them but because they have no top-level
    // home at all, so the unscoped-means-shared reading offers a control whose edits
    // would be written where nothing reads them.
    for (const key of ['hour_height', 'min_day_width']) {
      expect(ViewConfig.appliesToSharedBase(key), key).toBe(false);
    }
  });
});

describe('empty_day_color is overridable per view', () => {
  it('joins the routable set alongside the rest of its family', () => {
    // It was the one member of the empty-day family stranded at the top level, so a
    // column card could restyle the text and not the color it sits on.
    expect(ViewConfig.COLUMN_OVERRIDE_KEYS).toContain('empty_day_color');

    const config = buildConfig({
      view: 'column',
      empty_day_color: '#111111',
      column: { empty_day_color: '#222222' },
    } as unknown as Partial<Types.Config>);

    expect(ViewConfig.resolveEffectiveConfig(config, 'column').empty_day_color).toBe('#222222');
  });
});

describe('presence in the list block is authorship', () => {
  it('keeps a value equal to the shipped default rather than stripping it', () => {
    // The point of the block. A value equal to the default is indistinguishable from an
    // absent one at the top level, which is what made a renderer unable to tell an
    // authored `false` from a defaulted one; inside `list:` its presence says it was
    // chosen.
    const stored = Value.toStoredConfig(
      buildConfig({
        view: 'list',
        list: { show_past_events: DEFAULT_CONFIG.show_past_events },
      } as unknown as Partial<Types.Config>),
    );

    expect(stored.list).toHaveProperty('show_past_events', DEFAULT_CONFIG.show_past_events);
  });

  it('keeps a key the block may not carry, for the misplaced-option notice to report', () => {
    // It used to be dropped here, which deleted a line the user wrote on their next unrelated
    // edit while `column:` and `time_grid:` kept theirs (backlog item 192).
    const stored = Value.toStoredConfig(
      buildConfig({
        view: 'list',
        list: { event_font_size: '20px', start_date: 'today+7' },
      } as unknown as Partial<Types.Config>),
    );

    expect(stored.list).toEqual({ event_font_size: '20px', start_date: 'today+7' });
  });

  it('keeps a day count of its own', () => {
    const stored = Value.toStoredConfig(
      buildConfig({
        view: 'list',
        days_to_show: 7,
        list: { days_to_show: 14 },
      } as unknown as Partial<Types.Config>),
    );

    expect(stored.list).toEqual({ days_to_show: 14 });
  });
});
