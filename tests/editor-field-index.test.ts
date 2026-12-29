/**
 * The field index: ids, labels and helpers, lifting and routing.
 *
 * Three claims a page relies on before it draws a single field. Every field has one stable id
 * whatever language the editor speaks. A field keeps the label and helper it has today once it
 * leaves its panel, because the index carries the label path the lifted form loses; every one
 * is held to what the forms the editor draws today say. And a field lifted into a form of its
 * own writes exactly what it wrote from its panel's form, in every workspace and every corpus
 * state, for an edit that changes something, with a control that must differ.
 */

import { describe, expect, it } from 'vitest';

import { HOLDS, LIFT_PREFIX, LIFT_SHARDS, liftWorkspace } from './helpers/field-index-lift';
import {
  FIELD_WALK_PREFIX,
  FIELD_WALK_SHARDS,
  walkRuns,
  walkWorkspace,
} from './helpers/field-index-walk';
import { expectedShardFiles, shardFiles } from './helpers/file-shards';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  buttonFieldIndex,
  entityFieldIndex,
  entrySchema,
  fieldId,
  liftField,
  parseFieldId,
  schemaCtx,
} from '../src/rendering/editor/field-index';
import * as Filter from '../src/rendering/editor/filter';
import { corpus } from '../src/rendering/editor/gates';
import type { SelectorSchema } from '../src/rendering/editor/ha-form';
import { computeLabel, lookup } from '../src/rendering/editor/localize';
import { PANELS, walkSchema } from '../src/rendering/editor/panels';
import { buildToolbarButtonSchema } from '../src/rendering/editor/schemas/card';
import { universeIndex } from '../src/rendering/editor/universe';
import { deepEqual } from '../src/rendering/editor/value';
import { WORKSPACES } from '../src/rendering/editor/workspace';

const STATES = corpus();

/** One configuration of each workspace's corpus, identical ones once. */
const DISTINCT = WORKSPACES.flatMap((workspace) => {
  const seen = new Set<string>();
  return STATES.filter((state) => {
    if (state.workspace !== workspace) return false;
    const key = JSON.stringify(state.config);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
});

/** Every field of every universe, with the toolbar button's fields. */
const EVERY_FIELD = (() => {
  const fields = new Map<FieldId, IndexedField>();
  for (const workspace of WORKSPACES) {
    for (const [id, field] of universeIndex('en', workspace).fields) {
      if (!fields.has(id)) fields.set(id, field);
    }
  }
  for (const [id, field] of buttonFieldIndex(buildToolbarButtonSchema()).fields) {
    fields.set(id, field);
  }
  return fields;
})();

describe('field ids', () => {
  it('follow the scope, the data path and the name', () => {
    expect(fieldId('events', [], 'show_time')).toBe('events:show_time');
    expect(fieldId('layout', ['time_grid'], 'start_time')).toBe('layout:time_grid.start_time');
    expect(fieldId('weather', ['weather', 'date'], 'color')).toBe('weather:weather.date.color');
    expect(fieldId('calendar', [], 'blocklist')).toBe('calendar:blocklist');
    expect(fieldId('button', [], 'icon')).toBe('button:icon');
    expect(parseFieldId('weather:weather.date.color')).toEqual({
      scope: 'weather',
      dataPath: ['weather', 'date'],
      name: 'color',
    });
    for (const id of EVERY_FIELD.keys()) {
      const { scope, dataPath, name } = parseFieldId(id);
      expect(fieldId(scope, dataPath, name)).toBe(id);
    }
  });

  it('are unique within every build', () => {
    let leaves = 0;
    for (const state of DISTINCT) {
      const ctx = schemaCtx(state.config, state.workspace, 'en');
      const walked: FieldId[] = [];
      for (const panel of PANELS) {
        for (const { node, dataPath } of walkSchema(
          Filter.withholdInertFields(panel.build(ctx), state.workspace),
        )) {
          if ('selector' in node) walked.push(fieldId(panel.id, dataPath, node.name));
        }
      }
      for (const entry of state.config.entities ?? []) {
        for (const { node, dataPath } of walkSchema(entrySchema(entry, ctx))) {
          if ('selector' in node) walked.push(fieldId('calendar', dataPath, node.name));
        }
      }
      leaves += walked.length;
      expect(new Set(walked).size, `${state.workspace} ${state.gate ?? 'fresh'}`).toBe(
        walked.length,
      );
      // The index holds exactly what the panels build: no leaf lost to a colliding id.
      const indexed = [
        ...buildFieldIndex(ctx).fields.keys(),
        ...(state.config.entities ?? []).flatMap((entry) => [
          ...entityFieldIndex(entrySchema(entry, ctx)).fields.keys(),
        ]),
      ];
      expect(indexed.sort()).toEqual([...walked].sort());
    }
    console.info(
      `Field ids: ${leaves} leaves over ${DISTINCT.length} distinct corpus states, ` +
        `${EVERY_FIELD.size} ids in all.`,
    );
    // 224 without Month or the name on List's month separator, Arrow & Chip Size and a calendar's
    // Private among them.
    // Month adds its own eight: its two narrow card heights, Minimum Day Width, its two shadings,
    // the two font sizes of its days, and Layouts in Switcher. List's month separator adds three:
    // Month Name on Rule, its color and its size. A calendar's start hours add two: Starts At or
    // After and Starts Before. Then the events area's own height pair and When Too Narrow,
    // Full-Size Overlay's Layout, and the toolbar's Open Full Size. Then Month's First Week and
    // Weeks Shown. Then List's On a Line of Its Own, and its Compact Height and Compact Maximum
    // Height. Then Full-Size Settings' Days To Show and Show Toolbar. Then a calendar's Image Size.
    // Then the full-size card's toolbar: its seven controls, its Layouts in Switcher and its Arrow &
    // Chip Size. Then Grid's Calendar Lanes and Minimum Lane Width, and a calendar's Lane. Then
    // List's When Lanes Don't Fit. Then a calendar's Hidden by Default. Then Show Time Left, and a
    // calendar's five countdown settings: Countdowns, what they do, and Time Left. Then the seven
    // only a card with to-do lists builds: the Sidebar Button and the To-dos page's six. Then the
    // Day Line, on a card with lists and a calendar. Then the To-dos page's Offered On, where the
    // To-dos view is offered (backlog item 464). Then the full-size card's Sidebar Button (backlog
    // item 608). Then the To-dos page's Text & Spacing, its eight (backlog item 605). Then the line
    // between two lanes: Lane Rule Width and Lane Rule Color. Then Taps & Refresh's Minute Steps.
    // Then Columns' and Grid's Below That leave, When Too Narrow writing it alone (backlog item
    // 663). Then the To-dos page's Show Notes, Sidebar Width, and Default Sort Order. Then a
    // calendar's Read Year From and Year Pattern (issue #1275). Then a calendar's Year Pattern
    // choice (backlog item 744). Then every workspace gained Show Calendar Labels (backlog item
    // 737). Then Taps & Refresh's Hover Highlight and
    // Press Animation (issue #1347). Then the Second Calendar (backlog item 406). Then the To-dos
    // page's To-dos Per List (issue #1352). Then a calendar's Match Words (backlog item 818). Then a
    // calendar's Show Avatar (backlog item 821). Then a calendar's chip, Hidden by Default, Lane and
    // conditions left its page for its profile's (DESIGN A28). Then Full Size's Size (backlog item
    // 891), and the sidebar's List Switcher (904). Then the Mode Button, on the card and at full
    // size. Then Month's scrolling and the modes
    // viewers can pick (775), and List's columns with its height in one (768). Then Now & Next and its
    // font size (785), the names of Grid's lanes (773) and Day Cards' rows (770). Then a calendar's
    // Shade Its Days (781). Then a narrow card's start: its layout, mode and width (788), and Return
    // to Start's three (786). Then which mode Agenda opens in, which viewers can pick, and Summary's
    // Lines per Day (764). Then Year's eight (777), and full size's mode and
    // those viewers can pick (764). Then Grid's two, and Viewers Can Turn Lanes On & Off (764). Then Starting
    // Layout, on a page of its own (764), and whether the list under a small month goes on (776).
    // Then full size's Day Tap Action (764). Then whether List's columns scroll on (989).
    // Without the height in one column, once Column List was a mode. Then whether a Summary scrolls on
    // (backlog item 1014). Then when Grid goes on to the next day, and its time (1029). Then three of
    // List's and Month's became one, for every layout (1022).
    // Then Week Dates and Agenda's Weekend Shading (backlog item 1036). Then Grid's own Outside These
    // Hours (1051).
    expect(EVERY_FIELD.size).toBe(339);
  });

  it('do not depend on the editor language', () => {
    let relabeled = 0;
    for (const state of DISTINCT) {
      const english = buildFieldIndex(schemaCtx(state.config, state.workspace, 'en')).fields;
      const german = buildFieldIndex(schemaCtx(state.config, state.workspace, 'de')).fields;
      expect([...german.keys()]).toEqual([...english.keys()]);
      for (const [id, field] of german) {
        if (!deepEqual(field.node, english.get(id)!.node)) relabeled += 1;
      }
    }
    // The control: the German build is a German one, with option labels of its own.
    console.info(`Field ids: ${relabeled} German nodes differ from their English twins.`);
    expect(relabeled).toBeGreaterThan(0);
  });
});

describe('labels', () => {
  /**
   * The string key a label resolves through, as `localize.ts` › `computeLabel` tries it.
   *
   * @param node - The field
   * @param path - Label path
   * @returns Whether either candidate has a string
   */
  const hasString = (node: SelectorSchema, path: ReadonlyArray<string>): boolean =>
    lookup('en', node.titleKey ?? [...path, node.name].join('.')) !== undefined ||
    lookup('en', node.name) !== undefined;

  it('resolve for every field through its own label path', () => {
    const humanized = [...EVERY_FIELD.values()]
      .filter((field) => !hasString(field.node, field.labelPath))
      .map((field) => field.id);
    expect(humanized).toEqual([]);
  });

  it('read as they do today', () => {
    const label = (id: FieldId): string => {
      const field = EVERY_FIELD.get(id)!;
      return computeLabel('en', field.node, field.labelPath);
    };
    expect(label('events:show_time')).toBe('Show Time');
    expect(label('layout:time_grid.start_time')).toBe('First Hour');
    expect(label('day_header:column.day_header_gap')).toBe('Day Header Gap');
    expect(label('weather:weather.date.show_conditions')).toBe('Show Conditions Beside Days');
    expect(label('content:compact_events_to_show')).toBe('Events');
    expect(label('calendar:show_time')).toBe('Event Times');
    expect(label('calendar:split_multiday_events')).toBe('Split Across Days');
    expect(label('button:icon')).toBe('Icon');
  });

  it('need the bound path: labeled as its lifted form alone, a field can read differently', () => {
    // Home Assistant grows a label path only under an expandable, and a lifted field sits under
    // named grids, so its form hands `computeLabel` no path at all.
    const differ = [...EVERY_FIELD.values()].filter(
      (field) =>
        computeLabel('en', field.node, []) !== computeLabel('en', field.node, field.labelPath),
    );
    console.info(`Labels: ${differ.length} fields read differently without their label path.`);
    expect(differ.length).toBeGreaterThan(0);
  });
});

describe('indexed fields', () => {
  it('know the keys they write', () => {
    const keys = (id: FieldId) => EVERY_FIELD.get(id)!.configKeys;
    expect(keys('content:start_date_mode')).toEqual(['start_date']);
    expect(keys('layout:height_mode')).toEqual(['card_height', 'card_max_height']);
    expect(keys('events:countdown_once_per_day')).toEqual(['show_countdown']);
    expect(keys('layout:time_grid.start_time')).toEqual(['start_time']);
    expect(keys('card:toolbar.show')).toEqual(['show']);
    expect(keys('calendar:label_type')).toEqual(['label_type', 'label']);
    expect(keys('calendar:accent_color_mode')).toEqual(['accent_color']);
    expect(keys('button:icon')).toEqual(['icon']);
  });

  it('lift into named grids for their data path', () => {
    const nested = EVERY_FIELD.get('weather:weather.date.color')!;
    expect(nested.lifted).toEqual([
      {
        type: 'grid',
        name: 'weather',
        column_min_width: '100%',
        schema: [{ type: 'grid', name: 'date', column_min_width: '100%', schema: [nested.node] }],
      },
    ]);
    const top = EVERY_FIELD.get('events:show_time')!;
    expect(top.lifted).toEqual([top.node]);
  });

  it('keep one lifted schema while the node stays the same shape', () => {
    const field = EVERY_FIELD.get('layout:time_grid.start_time')!;
    const lifted = liftField(field.id, structuredClone(field.node), [...field.dataPath]);
    expect(lifted).toBe(liftField(field.id, field.node, field.dataPath));
    expect(liftField(field.id, { ...field.node, required: true }, field.dataPath)).not.toBe(lifted);

    // Card & Header builds fresh leaves on every call, so two genuine builds hand over two
    // different nodes for the title, and one lifted schema.
    const config = STATES[0].config;
    const first = buildFieldIndex(schemaCtx(config, 'shared', 'en')).fields.get('card:title')!;
    const second = buildFieldIndex(schemaCtx({ ...config }, 'shared', 'en')).fields.get(
      'card:title',
    )!;
    expect(second.node).not.toBe(first.node);
    expect(second.lifted).toBe(first.lifted);
  });

  it('come from one build per set of builder inputs', () => {
    const ctx = schemaCtx(STATES[0].config, 'list', 'en');
    expect(buildFieldIndex({ ...ctx })).toBe(buildFieldIndex(ctx));
    expect(buildFieldIndex({ ...ctx, language: 'de' })).not.toBe(buildFieldIndex(ctx));
  });
});

describe('a lifted field routes as it does from its panel', () => {
  it('in every workspace, one file each', () => {
    // The lift runs in `editor-field-index-lift-<n>.test.ts`, side by side
    // (`helpers/field-index-lift.ts` › `liftShard`). Pinned here, what needs every workspace at
    // once: every workspace has its file, each file a workspace of its own, so every field that
    // holds text is held somewhere.
    expect(shardFiles(LIFT_PREFIX)).toEqual(expectedShardFiles(LIFT_PREFIX, LIFT_SHARDS));
    const lifted = Array.from({ length: LIFT_SHARDS }, (_, at) => liftWorkspace(at + 1));
    expect([...lifted].sort()).toEqual([...WORKSPACES].sort());
    expect(HOLDS.filter((key) => !lifted.some((each) => key.startsWith(`${each} `)))).toEqual([]);
  });
});

describe('the index builds what the editor draws today', () => {
  it('in every workspace, one file each, more than ten states a workspace between them', () => {
    // The walk runs in `editor-field-index-walk-<n>.test.ts`, side by side
    // (`helpers/field-index-walk.ts` › `walkShard`). Pinned here, what needs every workspace at
    // once: every workspace has its file, each file a workspace of its own, and the states they
    // draw between them.
    expect(shardFiles(FIELD_WALK_PREFIX)).toEqual(
      expectedShardFiles(FIELD_WALK_PREFIX, FIELD_WALK_SHARDS),
    );
    const walked = Array.from({ length: FIELD_WALK_SHARDS }, (_, at) => walkWorkspace(at + 1));
    expect([...walked].sort()).toEqual([...WORKSPACES].sort());
    const states = walked.reduce(
      (sum, workspace) => sum + walkRuns(workspace).filter((run) => run.state).length,
      0,
    );
    console.info(`Index against the editor: ${states} states over ${walked.length} workspaces.`);
    expect(states).toBeGreaterThan(WORKSPACES.length * 10);
  });
});
