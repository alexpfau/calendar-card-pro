/**
 * The `toolbar:` block, as configured.
 *
 * Pinned by value rather than by walking the block's own keys: a walk would notice nothing
 * if a control left the defaults, and the defaults are a product decision — the bar hidden,
 * and once shown, what anyone looking at a calendar needs on: the date navigation, the view
 * switcher, add, refresh, search and the calendar filter as a menu. Reset is off, since it is
 * for a screen several people share. Search, the first control added after v5, is on, by the
 * maintainer's choice (backlog item 182), and drawn only beside the date navigation a match
 * needs to open its day. The button opening the card full size is off: it is for a small card
 * that has a larger form to open. The controls beside the month are drawn at their usual size unless
 * `size: large` asks for them as large as the action row's buttons, for a touch screen. The
 * configuration's own
 * buttons are a list, empty unless it writes some, and read entry by entry: one that cannot be
 * drawn as written is left out.
 */

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CONFIG,
  TOOLBAR_LEGEND_GROUP_BY_VALUES,
  TOOLBAR_LEGEND_VALUES,
  TOOLBAR_SIZE_VALUES,
  resolveToolbar,
  switcherOffers,
  undrawableToolbarButtons,
  unknownSwitcherViews,
} from '../src/config/config';
import type * as Types from '../src/config/types';
import { workspaceFormData } from '../src/rendering/editor/routing';
import { toolbarFormBlock } from '../src/rendering/editor/value';

/** What every member reads as when the block says nothing about it. */
const DEFAULTS = {
  show: false,
  navigation: true,
  addEvent: true,
  viewSwitcher: true,
  switcherViews: ['list', 'column', 'grid', 'month'],
  reset: false,
  refresh: true,
  search: true,
  overlay: false,
  legend: 'menu',
  legendGroupBy: 'none',
  size: 'normal',
  buttons: [],
};

describe('the toolbar configuration', () => {
  it('ships hidden, with every control on once shown except reset, and the filter as a menu', () => {
    expect(DEFAULT_CONFIG.toolbar).toEqual({
      show: false,
      navigation: true,
      add_event: true,
      view_switcher: true,
      view_switcher_layouts: ['list', 'column', 'grid', 'month'],
      reset: false,
      refresh: true,
      search: true,
      overlay: false,
      legend: 'menu',
      legend_group_by: 'none',
      size: 'normal',
      buttons: [],
    });
    expect(resolveToolbar(DEFAULT_CONFIG)).toEqual(DEFAULTS);
  });

  it('offers the filter as a menu, as chips, or not at all', () => {
    expect(TOOLBAR_LEGEND_VALUES).toEqual([false, 'menu', 'chips']);
  });

  it('groups the filter by nothing, by name or by lane', () => {
    expect(TOOLBAR_LEGEND_GROUP_BY_VALUES).toEqual(['none', 'name', 'lane']);
    expect(resolveToolbar({ toolbar: { show: true, legend_group_by: 'lane' } }).legendGroupBy).toBe(
      'lane',
    );
    expect(resolveToolbar({ toolbar: { show: true, legend_group_by: 'name' } }).legendGroupBy).toBe(
      'name',
    );
  });

  it('draws the controls beside the month at their usual size, or as large as the buttons above', () => {
    expect(TOOLBAR_SIZE_VALUES).toEqual(['normal', 'large']);
    expect(resolveToolbar({ toolbar: { show: true, size: 'large' } })).toEqual({
      ...DEFAULTS,
      show: true,
      size: 'large',
    });
  });

  it('reads a partly written block member by member', () => {
    expect(resolveToolbar({ toolbar: { show: true } })).toEqual({ ...DEFAULTS, show: true });
    // Off keeps the layouts it would offer, as a hidden bar keeps its controls.
    expect(resolveToolbar({ toolbar: { show: true, view_switcher: false } })).toEqual({
      ...DEFAULTS,
      show: true,
      viewSwitcher: false,
    });
    expect(resolveToolbar({ toolbar: { show: true, navigation: false } })).toEqual({
      ...DEFAULTS,
      show: true,
      navigation: false,
    });
    expect(resolveToolbar({ toolbar: { show: true, refresh: true, legend: 'chips' } })).toEqual({
      ...DEFAULTS,
      show: true,
      refresh: true,
      legend: 'chips',
    });
    expect(resolveToolbar({ toolbar: { show: true, reset: true, legend: false } })).toEqual({
      ...DEFAULTS,
      show: true,
      reset: true,
      legend: false,
    });
    expect(resolveToolbar({ toolbar: { show: true, search: true } })).toEqual({
      ...DEFAULTS,
      show: true,
      search: true,
    });
    expect(resolveToolbar({ toolbar: { show: true, overlay: true } })).toEqual({
      ...DEFAULTS,
      show: true,
      overlay: true,
    });
  });

  it('keeps the choices of a hidden bar', () => {
    expect(
      resolveToolbar({ toolbar: { show: false, add_event: false, navigation: false } }),
    ).toEqual({ ...DEFAULTS, addEvent: false, navigation: false });
  });

  it.each([
    ['no block at all', {}],
    ['a null block', { toolbar: null }],
    ['a block that is not an object', { toolbar: 'yes' }],
    ['an array', { toolbar: [true] }],
  ])('reads %s as the defaults', (_name, config) => {
    expect(resolveToolbar(config as unknown as Pick<Types.Config, 'toolbar'>)).toEqual(DEFAULTS);
  });

  it('reads a value of the wrong kind as that member’s default', () => {
    const config = {
      toolbar: {
        show: 'true',
        add_event: 0,
        view_switcher: ['list', 'month'],
        view_switcher_layouts: 'month',
        navigation: 'yes',
        reset: 'yes',
        refresh: 'on',
        search: 1,
        overlay: 'yes',
        legend: 1,
        legend_group_by: 'Lane',
        size: true,
      },
    };

    expect(resolveToolbar(config as unknown as Pick<Types.Config, 'toolbar'>)).toEqual(DEFAULTS);
  });

  describe('the layouts the switcher offers', () => {
    const offered = (toolbar: Record<string, unknown>) => {
      const { viewSwitcher, switcherViews } = resolveToolbar({
        toolbar: { show: true, ...toolbar } as Types.ToolbarConfig,
      });
      return { viewSwitcher, switcherViews };
    };

    // Two options, never one value: `view_switcher` alone turns the switcher on or off, and a
    // list in `view_switcher_layouts` never does.
    it.each([
      ['nothing written, every layout', {}, true, ['list', 'column', 'grid', 'month']],
      ['the switcher on', { view_switcher: true }, true, ['list', 'column', 'grid', 'month']],
      ['the switcher off', { view_switcher: false }, false, ['list', 'column', 'grid', 'month']],
      [
        'the switcher off with a list, which it keeps',
        { view_switcher: false, view_switcher_layouts: ['month'] },
        false,
        ['month'],
      ],
      [
        'a list, in the layouts’ own order',
        { view_switcher_layouts: ['month', 'list'] },
        true,
        ['list', 'month'],
      ],
      ['a list of one', { view_switcher_layouts: ['grid'] }, true, ['grid']],
      [
        'a list naming a layout twice, once',
        { view_switcher_layouts: ['grid', 'grid', 'list'] },
        true,
        ['list', 'grid'],
      ],
      [
        'a list with members that name no layout, without them',
        { view_switcher_layouts: ['grid', 'Month', 'week', 3, null] },
        true,
        ['grid'],
      ],
      ['an empty list, as none, with the switch still on', { view_switcher_layouts: [] }, true, []],
      [
        'a list naming no layout at all, as none',
        { view_switcher_layouts: ['week', 'agenda'] },
        true,
        [],
      ],
      [
        'a list of another kind, as the default',
        { view_switcher_layouts: 'month' },
        true,
        ['list', 'column', 'grid', 'month'],
      ],
      [
        'the list form `view_switcher` took during Month’s development, as the default',
        { view_switcher: ['list', 'month'] },
        true,
        ['list', 'column', 'grid', 'month'],
      ],
    ] as const)('reads %s', (_name, toolbar, viewSwitcher, switcherViews) => {
      expect(offered(toolbar)).toEqual({ viewSwitcher, switcherViews });
    });

    const offers = (view: Types.EffectiveView, toolbar: Record<string, unknown>) =>
      switcherOffers({ view, toolbar: toolbar as Types.ToolbarConfig });

    it('offers the starting layout and the listed ones, two at least, while it is drawn', () => {
      expect(offers('list', { show: true })).toEqual(['list', 'column', 'grid', 'month']);
      // The starting layout is offered whether the list names it or not.
      expect(offers('grid', { show: true, view_switcher_layouts: ['list', 'month'] })).toEqual([
        'list',
        'grid',
        'month',
      ]);
      expect(offers('month', { show: true, view_switcher_layouts: ['list'] })).toEqual([
        'list',
        'month',
      ]);
      // One layout, the starting one alone, draws no switcher, and nor does an empty list.
      expect(offers('month', { show: true, view_switcher_layouts: ['month'] })).toEqual([]);
      expect(offers('list', { show: true, view_switcher_layouts: [] })).toEqual([]);
      expect(offers('list', { show: true, view_switcher_layouts: ['week'] })).toEqual([]);
      // Off, or with the bar hidden, it offers none, whatever the list says.
      expect(offers('list', { show: true, view_switcher: false })).toEqual([]);
      expect(offers('list', { show: false, view_switcher_layouts: ['list', 'month'] })).toEqual([]);
    });

    it('names each member it leaves out, as written, and no other', () => {
      expect(
        unknownSwitcherViews({
          toolbar: { view_switcher_layouts: ['grid', 'Month', 'week', 3, 'grid'] },
        } as never),
      ).toEqual(['Month', 'week', 3]);
      expect(unknownSwitcherViews({ toolbar: { view_switcher: true } })).toEqual([]);
      expect(
        unknownSwitcherViews({ toolbar: { view_switcher_layouts: ['list', 'month'] } }),
      ).toEqual([]);
      expect(
        unknownSwitcherViews({ toolbar: { view_switcher_layouts: 'month' } } as never),
      ).toEqual([]);
      expect(unknownSwitcherViews({ toolbar: null } as never)).toEqual([]);
    });
  });

  it('has no switch for labels: which control is an icon and which is words is fixed', () => {
    // `labels` was an option during v5's development and never shipped. A block that still
    // carries it reads exactly as one that does not.
    const config = { toolbar: { show: true, labels: false } };

    expect(resolveToolbar(config as unknown as Pick<Types.Config, 'toolbar'>)).toEqual({
      ...DEFAULTS,
      show: true,
    });
    expect('labels' in (DEFAULT_CONFIG.toolbar as object)).toBe(false);
  });

  it.each([
    ['true, which names no form', true],
    ['an unknown form', 'lane'],
    ['a form in the wrong case', 'Chips'],
    ['the editor’s own word for off', 'off'],
  ])('reads a legend of %s as the default menu', (_name, legend) => {
    const config = { toolbar: { show: true, legend } };

    expect(resolveToolbar(config as unknown as Pick<Types.Config, 'toolbar'>).legend).toBe('menu');
  });

  it.each([
    ['true, which names no size', true],
    ['an unknown size', 'huge'],
    ['a size in the wrong case', 'Large'],
    ['a number', 1.5],
  ])('reads a size of %s as the default, normal', (_name, size) => {
    const config = { toolbar: { show: true, size } };

    expect(resolveToolbar(config as unknown as Pick<Types.Config, 'toolbar'>).size).toBe('normal');
  });
});

describe('the toolbar block the editor shows', () => {
  it('shows every member at the value the card reads, each one changed from its default', () => {
    // Reconciled against the shipped block rather than listed: a member the form leaves out
    // reaches its switch as `undefined`, which draws as off whatever the configuration says.
    const changed = Object.fromEntries(
      Object.entries(DEFAULT_CONFIG.toolbar as Record<string, unknown>).map(([key, value]) => [
        key,
        key === 'legend'
          ? 'chips'
          : key === 'legend_group_by'
            ? 'lane'
            : key === 'size'
              ? 'large'
              : key === 'buttons'
                ? [{ icon: 'mdi:arrow-left' }]
                : key === 'view_switcher_layouts'
                  ? ['list', 'month']
                  : !value,
      ]),
    );
    const block = toolbarFormBlock({ ...DEFAULT_CONFIG, toolbar: changed } as Types.Config);

    expect(block).toEqual(changed);
    expect(Object.keys(block).sort()).toEqual(
      [
        'add_event',
        'buttons',
        'legend',
        'legend_group_by',
        'navigation',
        'refresh',
        'overlay',
        'reset',
        'search',
        'show',
        'size',
        'view_switcher',
        'view_switcher_layouts',
      ].sort(),
    );
  });

  it('shows the layouts the switcher offers, the starting one among them', () => {
    const layouts = (view: Types.EffectiveView, toolbar: Types.ToolbarConfig) =>
      toolbarFormBlock({ ...DEFAULT_CONFIG, view, toolbar } as Types.Config).view_switcher_layouts;

    expect(layouts('list', { show: true })).toEqual(['list', 'column', 'grid', 'month']);
    expect(layouts('grid', { show: true, view_switcher_layouts: ['month', 'list'] })).toEqual([
      'list',
      'grid',
      'month',
    ]);
    expect(layouts('month', { show: true, view_switcher_layouts: [] })).toEqual(['month']);
  });

  it('shows the legend off as the word its dropdown offers, since a dropdown holds strings', () => {
    const config = { ...DEFAULT_CONFIG, toolbar: { show: true, legend: false } } as Types.Config;

    expect(toolbarFormBlock(config).legend).toBe('off');
    expect(toolbarFormBlock(DEFAULT_CONFIG as Types.Config).legend).toBe('menu');
    expect(workspaceFormData(config, 'shared').toolbar).toMatchObject({ legend: 'off' });
  });
});

describe("the toolbar's own buttons", () => {
  const BACK = { icon: 'mdi:arrow-left', name: 'Back', tap_action: { action: 'back' } };
  const LAMP = {
    icon: 'mdi:lamp',
    name: 'Lamp',
    entity: 'light.hall',
    tap_action: { action: 'toggle' },
  };
  /** A button that is only an icon, still being set up: drawn, and a press does nothing. */
  const BARE = { icon: 'mdi:gesture-tap-button' };

  const read = (buttons: unknown) =>
    resolveToolbar({ toolbar: { show: true, buttons } } as unknown as Pick<Types.Config, 'toolbar'>)
      .buttons;

  it('reads every entry that can be drawn, in the order written', () => {
    expect(read([BACK, LAMP, BARE])).toEqual([BACK, LAMP, BARE]);
  });

  it('counts an empty value as no value, as YAML writes a key with nothing after it', () => {
    const empty = { icon: 'mdi:lamp', name: null, entity: null, tap_action: null };

    expect(read([empty])).toEqual([empty]);
  });

  it.each([
    ['no icon', { name: 'Back', tap_action: { action: 'back' } }],
    ['an empty icon', { icon: '', name: 'Back' }],
    ['an icon of spaces', { icon: '   ' }],
    ['an icon that is not text', { icon: 42 }],
    ['a name that is not text', { icon: 'mdi:lamp', name: 2026 }],
    ['an entity that is not text', { icon: 'mdi:lamp', entity: ['light.hall'] }],
    ['an action that is not an object', { icon: 'mdi:lamp', tap_action: 'toggle' }],
    ['an action that is a list', { icon: 'mdi:lamp', tap_action: [{ action: 'toggle' }] }],
    ['a bare icon name', 'mdi:lamp'],
    ['null', null],
    ['a list', [BACK]],
  ])('leaves out an entry with %s, whole, and keeps the rest', (_name, entry) => {
    expect(read([BACK, entry, LAMP])).toEqual([BACK, LAMP]);
    expect(
      undrawableToolbarButtons({ toolbar: { buttons: [BACK, entry, LAMP] } } as never),
    ).toEqual([entry]);
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['one button rather than a list', BACK],
    ['text', 'mdi:arrow-left'],
  ])('reads a list of %s as no buttons', (_name, buttons) => {
    expect(read(buttons)).toEqual([]);
    expect(undrawableToolbarButtons({ toolbar: { buttons } } as never)).toEqual([]);
  });

  it("reads the list whether or not the toolbar is shown, as every member's choice is kept", () => {
    expect(
      resolveToolbar({ toolbar: { show: false, buttons: [BACK] } } as Pick<Types.Config, 'toolbar'>)
        .buttons,
    ).toEqual([BACK]);
  });

  it('shows the list in the editor as written, so an entry it cannot draw survives the next edit', () => {
    // The editor edits the list in panels of its own; an entry with no icon yet is one being set
    // up there, and must not vanish from it because the card cannot draw it.
    const written = [BACK, { name: 'Lamp' }, 'stray'];
    const config = { ...DEFAULT_CONFIG, toolbar: { show: true, buttons: written } } as Types.Config;

    expect(toolbarFormBlock(config).buttons).toBe(written);
    expect(toolbarFormBlock(DEFAULT_CONFIG as Types.Config).buttons).toEqual([]);
  });
});
