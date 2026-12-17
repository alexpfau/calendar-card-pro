/**
 * Every option the card accepts must be classified before the editor can route an edit.
 *
 * The view-first editor decides where a change is written from the view being configured:
 * an option a view overrides goes into that view's block, anything else goes to the card
 * level. That decision is only as good as the classification behind it, and the failure
 * mode is silent in the worst direction — **card level is the fallback**, so an option
 * nobody classified is not rejected, it is quietly written where a grid user's edit has no
 * effect. That is the class of bug this whole rework exists to remove, so it would be a
 * poor showing to reintroduce it in the mechanism.
 *
 * 🚨 The reconciliation is against `Config` itself, not against a second list. `AGENTS.md`
 * records `COLUMN_OVERRIDE_KEYS`, `VIEW_SCOPE` and `DEPRECATED_CONFIG_MAP` each silently
 * losing entries while the suite stayed green, because a test that walks a table's own keys
 * runs one fewer time when an entry goes. Both directions fail here: an option in no bucket
 * fails, and a bucket naming an option that no longer exists fails.
 *
 * The card-level bucket carries a stated reason per option for the same reason. Being the
 * fallback, it is where an unclassified option lands, so "it is card level" has to be a
 * decision somebody took rather than the absence of one.
 *
 * Falsifier: delete any option from `COLUMN_OVERRIDE_KEYS`, or add a member to `Config`
 * without classifying it, and the partition test fails naming the option.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  COLUMN_OVERRIDE_KEYS,
  FETCH_TIME_KEYS,
  LIST_OVERRIDE_KEYS,
  TIME_GRID_OVERRIDE_KEYS,
  VIEWS,
  VIEW_BLOCKS,
  VIEW_SCOPE,
  routeForKey,
} from '../src/config/view';
import { PANELS, walkSchema } from '../src/rendering/editor/panels';
import { ATOMIC_KEYS } from '../src/rendering/editor/value';

/**
 * The declared members of `Config`, read from the source.
 *
 * Read as text because an interface leaves nothing behind at runtime, and reading the
 * runtime `DEFAULT_CONFIG` instead would measure the defaults rather than the type. The
 * two agree today only because every declared option without a real default is written
 * out explicitly as `undefined` — `progress_bar_width` and `list` among them, and nothing
 * enforces that habit. A member added to `Config` and forgotten in `DEFAULT_CONFIG` would
 * be invisible to a runtime scan and is exactly what this file exists to catch.
 * `tests/editor-derived-field-mapping.test.ts` backs its own scan the same way.
 *
 * @returns Every top-level config key, in declaration order
 */
function declaredConfigKeys(): string[] {
  const source = readFileSync(join(process.cwd(), 'src/config/types.ts'), 'utf-8');
  const block = source.match(/export interface Config\s*\{([\s\S]*?)\n\}/);

  if (!block) throw new Error('Config not found in types.ts — fix this scan');

  return [...block[1].matchAll(/^ {2}([a-z0-9_]+)\??:/gm)].map((match) => match[1]);
}

/**
 * Options holding a nested block rather than a value of their own. `overlay` holds a whole
 * configuration, the card's own options for the card opened full size, and `todos` the card-wide
 * to-do options.
 */
const CONTAINER_KEYS = [
  'weather',
  'toolbar',
  'overlay',
  'todos',
  'list',
  'column',
  'time_grid',
  'month',
] as const;

/**
 * Why an option is decided at card level rather than routed into a view's block.
 *
 * Grouped by reason rather than annotated one option at a time: thirty-odd bespoke
 * paragraphs are not reviewable, and the interesting question is never "why this option"
 * but "which of these kinds is it".
 */
const CARD_LEVEL_REASONS = {
  /**
   * The frame around the views, drawn once and identically whichever view is inside it.
   * A per-view title color would be a different feature, not a routing decision.
   */
  chassis: [
    'title',
    'title_font_size',
    'title_color',
    'background_color',
    'accent_color',
    'hide_when_empty',
  ],

  /**
   * What the card *is* and how it speaks, which no view may disagree with. `view` is the
   * strongest case: it selects the block, so routing it into one would be circular. The second
   * calendar its dates are read in is part of how it speaks, as its language is.
   */
  identity: ['view', 'language', 'time_24h', 'secondary_calendar'],

  /** Editor-maintained marker for the persisted configuration shape. */
  metadata: ['config_version'],

  /**
   * The to-do lists a card shows, beside its calendars: the card's, whichever layout draws it,
   * as `entities` is. To-dos have no per-view options at launch.
   */
  todos: ['todo_lists'],

  /**
   * The profiles every calendar and list belongs to, and the v7.2 people and shared spaces a card
   * is still read from: the card's, as `entities` is, so a calendar keeps one owner and one look
   * whichever layout draws it.
   */
  people: ['identities', 'profiles'],

  /**
   * What touching the card does. Stored whole rather than option by option; reconciled
   * against `ATOMIC_KEYS` below. A tap or hold on an event, or a tap on a day, means the same
   * thing whichever view drew what is under the finger, as a tap on the card does.
   */
  action: ['tap_action', 'hold_action', 'day_tap_action', 'event_tap_action', 'event_hold_action'],

  /**
   * What a press on an event's text may follow. It reaches only events without a tap or hold
   * of their own, which are decided at card level, so it is decided there too: a link that
   * came and went with the layout would answer the same press differently on one card.
   */
  'row-link': ['open_links'],

  /**
   * What Home Assistant's event dialog may offer once an event is open. The dialog is the
   * same whichever view opened it, and a calendar that can be edited from one view but not
   * another would be a permission depending on the layout, which nobody could predict.
   */
  'dialog-permission': ['allow_event_edit', 'allow_event_delete'],

  /**
   * How the time fields of the card's forms step: the event popover's and a to-do's, which no
   * view draws, so a layout has no say in it.
   */
  'form-field': ['minute_step'],

  /**
   * How the card answers the pointer and a press. Every layout's controls answer the same way as
   * Home Assistant's own cards, so a card that turns an answer off means it for the whole card: a
   * highlight that came back with a layout would be the very thing it was turned off to stop.
   */
  'pointer-feedback': ['hover_highlight', 'press_animation'],

  /**
   * The date column's ink. Every view draws a date, and none of them has ever offered to
   * draw it differently, so these are shared by agreement rather than by oversight.
   */
  'date-column': [
    'weekday_color',
    'day_color',
    'month_color',
    'weekend_weekday_color',
    'weekend_day_color',
    'weekend_month_color',
    'today_weekday_color',
    'today_day_color',
    'today_month_color',
  ],

  /** Decides which events exist at all, upstream of any view drawing them. */
  'content-filter': ['event_type'],

  /** Known unreachable options still missing a scope verdict. Must stay empty. */
  'scope-gap': [] as string[],

  /**
   * Must stay empty at commit. A landing spot for an option seen but not yet decided, so
   * that "I have not thought about this one" is a thing the suite can say out loud instead
   * of an option silently inheriting the card-level fallback.
   */
  unreviewed: [] as string[],
} as const;

const CARD_LEVEL_KEYS = Object.values(CARD_LEVEL_REASONS).flat();

/**
 * Every key some registered view can hold in its block, derived from the registry.
 *
 * Deliberately *not* `LIST_OVERRIDE_KEYS` even though the two must agree: that constant is
 * one of the things under test, so using it as the bucket would let a key vanish from the
 * registry and the partition together. The reconciliation between the two is its own
 * assertion below.
 *
 * `onlyKeys` are deliberately excluded: those live only inside a block and are not members
 * of `Config` at all, so they were never part of this partition and would read as phantom.
 *
 * @returns Sorted union of every registered block's `overrideKeys`
 */
function routableKeys(): string[] {
  const keys = new Set<string>();

  for (const block of Object.values(VIEW_BLOCKS)) {
    for (const key of block.overrideKeys) keys.add(key as string);
  }

  return [...keys].sort();
}

describe('config partition', () => {
  const declared = declaredConfigKeys();
  const routable = routableKeys();

  it('reads a plausible number of options from the type', () => {
    expect(declared.length).toBeGreaterThan(90);
    expect(new Set(declared).size).toBe(declared.length);
  });

  it('places every declared option in exactly one bucket', () => {
    const buckets: Record<string, ReadonlyArray<string>> = {
      routable,
      container: CONTAINER_KEYS,
      fetchTime: [...FETCH_TIME_KEYS].filter(
        (key) => !(CONTAINER_KEYS as ReadonlyArray<string>).includes(key),
      ),
      cardLevel: CARD_LEVEL_KEYS,
    };

    const placements = new Map<string, string[]>();
    for (const [bucket, keys] of Object.entries(buckets)) {
      for (const key of keys) {
        placements.set(key, [...(placements.get(key) ?? []), bucket]);
      }
    }

    const unplaced = declared.filter((key) => !placements.has(key));
    const doublePlaced = [...placements].filter(([, list]) => list.length > 1);

    expect({ unplaced, doublePlaced }).toEqual({ unplaced: [], doublePlaced: [] });
  });

  it('names no option the type does not declare', () => {
    const known = new Set(declared);
    const phantom = [
      ...routable,
      ...CONTAINER_KEYS,
      ...CARD_LEVEL_KEYS,
      ...[...FETCH_TIME_KEYS].filter(
        (key) => !(CONTAINER_KEYS as ReadonlyArray<string>).includes(key),
      ),
    ].filter((key) => !known.has(key));

    expect(phantom).toEqual([]);
  });

  it('sums to the declared total', () => {
    const fetchTime = [...FETCH_TIME_KEYS].filter(
      (key) => !(CONTAINER_KEYS as ReadonlyArray<string>).includes(key),
    );

    expect(
      routable.length + CONTAINER_KEYS.length + fetchTime.length + CARD_LEVEL_KEYS.length,
    ).toBe(declared.length);
  });

  // The registry walk above and the declared constants have to agree, and neither is
  // derived from the other — the constants are written as `COLUMN_OVERRIDE_KEYS` plus the
  // list-only keys, and plus the grid-only `multiday_banners`; the walk reads what every block
  // actually carries. A block registered with the wrong key set fails here rather than
  // shifting the partition unnoticed.
  it('agrees with the widest declared override sets, list and grid together', () => {
    expect(routable).toEqual(
      [...new Set([...LIST_OVERRIDE_KEYS, ...TIME_GRID_OVERRIDE_KEYS])].sort(),
    );
  });

  // Every view widens the same base, so `COLUMN_OVERRIDE_KEYS` must remain a subset. It is
  // the shared seed; list adds its own five on top and nothing may be dropped from it.
  it('keeps the shared base a subset of the routable set', () => {
    const missing = COLUMN_OVERRIDE_KEYS.filter((key) => !routable.includes(key));

    expect(missing).toEqual([]);
    expect(routable.length).toBeGreaterThan(COLUMN_OVERRIDE_KEYS.length);
  });
});

describe('card-level reasons', () => {
  it('lists every card-level option exactly once', () => {
    expect(new Set(CARD_LEVEL_KEYS).size).toBe(CARD_LEVEL_KEYS.length);
  });

  it('leaves nothing unreviewed', () => {
    expect(CARD_LEVEL_REASONS.unreviewed).toEqual([]);
  });

  it('matches ATOMIC_KEYS on the options stored whole', () => {
    expect([...CARD_LEVEL_REASONS.action].sort()).toEqual([...ATOMIC_KEYS].sort());
  });

  // Since v5 list owns a block like the other two, so an option declared list-only in
  // `VIEW_SCOPE` is routable into `list:` rather than stranded at card level. Asserted as
  // an emptiness in both directions: no list-only key may be card-level, and every one
  // must be routable. Before v5 this same set was a named card-level bucket.
  it('routes every list-only option rather than deciding it at card level', () => {
    const declaredListOnly = Object.entries(VIEW_SCOPE)
      .filter(([, views]) => views.size === 1 && views.has('list'))
      .map(([key]) => key)
      .sort();

    expect(declaredListOnly.length).toBeGreaterThan(0);
    expect(declaredListOnly.filter((key) => CARD_LEVEL_KEYS.includes(key))).toEqual([]);
    expect(
      declaredListOnly.filter(
        (key) => !(LIST_OVERRIDE_KEYS as ReadonlyArray<string>).includes(key),
      ),
    ).toEqual([]);
  });

  it('leaves no known scope gap unresolved', () => {
    expect(CARD_LEVEL_REASONS['scope-gap']).toEqual([]);
  });

  it('leaves no list-and-column option stranded at the card level', () => {
    // Nine options are scoped to exactly `{list, column}`. Eight were reachable from the
    // Column workspace and `empty_day_color` was not, although its twin `empty_day_text`
    // — same feature, same scope, written in the same change — was. That was an accident
    // of sequence rather than a decision, and it is fixed in v5.0.0 by adding the key to
    // `COLUMN_OVERRIDE_KEYS`.
    //
    // This reconciliation used to compare the card-level `empty-day` bucket against
    // `VIEW_SCOPE`, which made it a description of the asymmetry rather than a guard
    // against it. Stated as an invariant instead: an option the card honors in column view
    // but which cannot be written into `column:` is unreachable from the workspace that
    // configures that view. If a future option needs to be a genuine exception, this fails
    // and the exception gets argued for rather than inherited.
    //
    // `open_links` is the one argued exception. It is decided at card level with the event
    // actions it depends on (the `row-link` reason above), and it is scoped away from grid
    // only because grid draws no links. It is not unreachable: the Actions panel that holds it
    // is in every workspace, Column's included, which the assertion after this one proves on a
    // card whose events run nothing of their own, the one state that offers it.
    //
    // Read as list and column without grid, whether or not month reads it too: month reaching
    // an option changes nothing about whether column's block can hold it.
    const ARGUED_EXCEPTIONS = ['open_links'];
    const listAndColumn = Object.entries(VIEW_SCOPE)
      .filter(([, views]) => views.has('list') && views.has('column') && !views.has('grid'))
      .map(([key]) => key)
      .filter((key) => CARD_LEVEL_KEYS.includes(key))
      .sort();

    expect(listAndColumn).toEqual(ARGUED_EXCEPTIONS);
    const actions = PANELS.find((panel) => panel.id === 'actions')!;
    const columnNames = [
      ...walkSchema(
        actions.build({
          view: 'column',
          workspace: 'column',
          config: {
            ...DEFAULT_CONFIG,
            view: 'column',
            event_tap_action: { action: 'none' },
          } as Types.Config,
          language: 'en',
        }),
      ),
    ].map(({ node }) => node.name);
    expect(columnNames).toContain('open_links');

    // Reachability is the point, so say where they are reachable from as well as where
    // they are not: both members of the pair carry through into `list:` too.
    for (const key of ['empty_day_text', 'empty_day_color']) {
      expect((LIST_OVERRIDE_KEYS as ReadonlyArray<string>).includes(key), key).toBe(true);
    }
  });
});

describe('routeForKey', () => {
  // Since v5 every view owns a block, so there is no longer a view for which everything
  // goes to the top level. What survives of that invariant is the half that still holds:
  // a key no block carries is top-level *in every view*, list included.
  it('sends an option no block carries to the top level in every view', () => {
    const routes = new Set(
      VIEWS.flatMap((view) => CARD_LEVEL_KEYS.map((key) => routeForKey(key, view))),
    );

    expect(routes).toEqual(new Set(['top-level']));
  });

  it('sends an overridable option into the block of a view that has one', () => {
    const blockViews = VIEWS.filter((view) => VIEW_BLOCKS[view] !== undefined);

    expect(blockViews.length).toBe(VIEWS.length);

    for (const view of blockViews) {
      expect({ view, route: routeForKey('event_background_opacity', view) }).toEqual({
        view,
        route: 'block',
      });
    }
  });

  it('keeps card-level options at the card level in every view', () => {
    const routed = VIEWS.flatMap((view) =>
      CARD_LEVEL_KEYS.filter((key) => routeForKey(key, view) !== 'top-level').map(
        (key) => `${view}:${key}`,
      ),
    );

    expect(routed).toEqual([]);
  });

  it('routes a block-only option into the block of the view that owns it', () => {
    expect(routeForKey('hour_line_width', 'grid')).toBe('block');
    expect(routeForKey('hour_line_width', 'list')).toBe('top-level');
  });
});
