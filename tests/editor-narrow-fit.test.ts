/**
 * When Too Narrow: one choice over `min_days_to_show` and `min_days_fallback` on Columns' and
 * Grid's pages (`synthetic.ts` › `narrow_fit`, `ViewConfig.narrowFit`). Reading a configuration
 * never writes it, so every combination reads as the choice that would write it, and a pick writes
 * only into the layout's own block.
 */

import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as View from '../src/config/view';
import { walkSchema } from '../src/rendering/editor/panels';
import * as Routing from '../src/rendering/editor/routing';
import { NARROW_FIT_CHOICES, buildLayoutSchema } from '../src/rendering/editor/schemas/layout';
import { columnFormBlock, timeGridFormBlock, toStoredConfig } from '../src/rendering/editor/value';

const LAYOUTS = [
  ['column', 'column'],
  ['grid', 'time_grid'],
] as const;

/**
 * A card on the layout, three days unless said, with `block` as its block, and the date navigation,
 * where Columns sheds to two by default.
 */
function card(
  view: 'column' | 'grid',
  block: Record<string, unknown> = {},
  days = 3,
): Types.Config {
  const key = View.OVERRIDE_BLOCK_BY_VIEW[view]!;
  return buildConfig({
    view,
    days_to_show: days,
    [key]: block,
    toolbar: { show: true, navigation: true },
  });
}

/** Columns keeps every day under `cramp` while no floor is written; Grid's floor stays one. */
const SHEDS_UNSET = { column: false, grid: true } as const;

/** Picks a choice on the layout's page, as the form does. */
function pick(config: Types.Config, view: 'column' | 'grid', choice: string): Types.Config {
  const frame: Routing.FormFrame = {
    workspace: view,
    schema: [{ name: 'narrow_fit', selector: { select: { options: [...NARROW_FIT_CHOICES] } } }],
    data: Routing.workspaceFormData(config, view),
  };
  return Routing.applyWorkspaceChange(config, frame, { ...frame.data, narrow_fit: choice }, {})
    .config;
}

/** The choice the layout's page shows. */
function shown(config: Types.Config, view: 'column' | 'grid'): unknown {
  return Routing.workspaceFormData(config, view).narrow_fit;
}

/** The names the layout's page builds. */
function built(config: Types.Config, view: 'column' | 'grid'): string[] {
  const ctx = {
    view,
    workspace: view,
    config: Routing.workspaceConfig(config, view),
    language: 'en',
  };
  return [...walkSchema(buildLayoutSchema(ctx))]
    .filter(({ node }) => 'selector' in node)
    .map(({ node }) => node.name);
}

describe.each(LAYOUTS)('When Too Narrow on %s', (view, blockKey) => {
  it.each<readonly [string, Record<string, unknown>, string]>([
    ['nothing written', {}, 'fewer'],
    ['a floor below the days', { min_days_to_show: 2 }, 'fewer'],
    ['a floor at the days', { min_days_to_show: 3 }, 'list'],
    ['a floor past the days', { min_days_to_show: 7 }, 'list'],
    ['sideways, a floor of one', { min_days_fallback: 'cramp', min_days_to_show: 1 }, 'cramp'],
    ['sideways, a floor at the days', { min_days_fallback: 'cramp', min_days_to_show: 3 }, 'cramp'],
    ['sideways below a floor', { min_days_fallback: 'cramp', min_days_to_show: 2 }, 'cramp'],
    ['a list written out', { min_days_fallback: 'list', min_days_to_show: 2 }, 'fewer'],
  ])('reads %s as %s', (_name, block, choice) => {
    expect(shown(card(view, block), view)).toBe(choice);
  });

  it('reads scrolling sideways with no floor written, whatever floor the layout resolves', () => {
    // Grid's unset floor is one, Columns' every day; both read as the one choice (backlog item
    // 663), Down To telling them apart.
    expect(shown(card(view, { min_days_fallback: 'cramp' }), view)).toBe('cramp');
  });

  it('reads each choice back after picking it from every other, writing only its block', () => {
    for (const from of NARROW_FIT_CHOICES) {
      const entered = pick(card(view), view, from);
      expect(shown(entered, view), `never reached ${from}`).toBe(from);
      for (const to of NARROW_FIT_CHOICES) {
        const moved = pick(entered, view, to);
        expect(shown(moved, view), `${from} → ${to}`).toBe(to);
        const without = (config: Types.Config): Record<string, unknown> => {
          const stored = { ...(toStoredConfig(config) as Record<string, unknown>) };
          delete stored[blockKey];
          return stored;
        };
        const rest = without(moved);
        const before = without(card(view));
        expect(rest, `${from} → ${to}`).toEqual(before);
      }
    }
  });

  it('writes each choice as its combination', () => {
    const stored = (choice: string) =>
      toStoredConfig(pick(card(view), view, choice))[blockKey] ?? {};
    expect(stored('list')).toEqual({ min_days_to_show: 3 });
    expect(stored('cramp')).toEqual(
      SHEDS_UNSET[view]
        ? { min_days_fallback: 'cramp', min_days_to_show: 3 }
        : { min_days_fallback: 'cramp' },
    );
    expect(stored('fewer')).toEqual({});
  });

  it('keeps a floor below the days between scrolling and fewer days, and drops one that sheds none', () => {
    const sideways = card(view, { min_days_fallback: 'cramp', min_days_to_show: 3 }, 5);
    expect(toStoredConfig(pick(sideways, view, 'fewer'))[blockKey]).toEqual({
      min_days_to_show: 3,
    });
    const fewer = card(view, { min_days_to_show: 3 }, 5);
    expect(toStoredConfig(pick(fewer, view, 'cramp'))[blockKey]).toEqual({
      min_days_fallback: 'cramp',
      min_days_to_show: 3,
    });
    const list = card(view, { min_days_to_show: 3 });
    expect(toStoredConfig(pick(list, view, 'fewer'))[blockKey] ?? {}).toEqual({});
  });

  it('builds Down To with fewer days and scrolling, and never Below That', () => {
    expect(built(card(view), view)).toContain('min_days_to_show');
    for (const block of [
      { min_days_fallback: 'cramp', min_days_to_show: 2 },
      { min_days_fallback: 'cramp', min_days_to_show: 3 },
    ]) {
      expect(built(card(view, block), view)).toContain('min_days_to_show');
    }
    expect(built(card(view, { min_days_to_show: 3 }), view)).not.toContain('min_days_to_show');
    for (const block of [{}, { min_days_fallback: 'cramp', min_days_to_show: 2 }]) {
      expect(built(card(view, block), view)).not.toContain('min_days_fallback');
    }
  });

  it('lets Down To reach every day while scrolling, and a day short of it with fewer days', () => {
    const max = (block: Record<string, unknown>) =>
      (
        [
          ...walkSchema(
            buildLayoutSchema({
              view,
              workspace: view,
              config: Routing.workspaceConfig(card(view, block, 5), view),
              language: 'en',
            }),
          ),
        ].find(({ node }) => node.name === 'min_days_to_show')!.node as unknown as {
          selector: { number: { max: number } };
        }
      ).selector.number.max;
    expect(max({})).toBe(4);
    expect(max({ min_days_fallback: 'cramp' })).toBe(5);
  });

  it('shows a stored floor past the days as the card holds it, and keeps it stored', () => {
    // Five stored on three days: the card holds three, and Down To stops at three.
    const config = card(view, { min_days_fallback: 'cramp', min_days_to_show: 5 });
    const block = (view === 'column' ? columnFormBlock : timeGridFormBlock)(config);
    expect(block.min_days_to_show).toBe(3);
    expect(config[View.OVERRIDE_BLOCK_BY_VIEW[view]!]).toMatchObject({ min_days_to_show: 5 });
    const quoted = card(view, { min_days_fallback: 'cramp', min_days_to_show: '5' });
    expect((view === 'column' ? columnFormBlock : timeGridFormBlock)(quoted).min_days_to_show).toBe(
      3,
    );
    // A floor the card reads as written is shown as written.
    const held = card(view, { min_days_fallback: 'cramp', min_days_to_show: 2 });
    expect((view === 'column' ? columnFormBlock : timeGridFormBlock)(held).min_days_to_show).toBe(
      2,
    );
  });

  it('offers the three choices on a one-day layout, with nothing to shed', () => {
    const one = buildConfig({ view, days_to_show: 1 });
    const ctx = {
      view,
      workspace: view,
      config: Routing.workspaceConfig(one, view),
      language: 'en',
    };
    const choice = [...walkSchema(buildLayoutSchema(ctx))].find(
      ({ node }) => node.name === 'narrow_fit',
    )!.node as unknown as { selector: { select: { options: Array<{ value: string }> } } };
    expect(choice.selector.select.options.map((option) => option.value)).toEqual([
      'fewer',
      'list',
      'cramp',
    ]);
    expect(built(one, view)).not.toContain('min_days_to_show');
  });
});
