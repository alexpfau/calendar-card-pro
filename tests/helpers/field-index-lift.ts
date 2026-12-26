/**
 * The lift `editor-field-index.test.ts` pins, split across `editor-field-index-lift-<n>.test.ts`,
 * one workspace to a file, so that they run side by side (`file-shards.ts`): a field lifted into a
 * form of its own writes exactly what it wrote from its panel's form, in every corpus state of the
 * workspace, for an edit that changes something, with a control that must differ.
 *
 * In one test it took about 60 s on CI's runner, its own limit, and timed out there. It is split by
 * workspace because its checks need a workspace whole: that every field of the workspace's
 * universe was tried, and that the fields holding text held it there. The main file checks that
 * each workspace has its file.
 */
import { describe, expect, it } from 'vitest';

import { shardOf } from './file-shards';
import type * as Types from '../../src/config/types';
import {
  buildFieldIndex,
  fieldId,
  parseFieldId,
  schemaCtx,
} from '../../src/rendering/editor/field-index';
import * as Filter from '../../src/rendering/editor/filter';
import { type CorpusState, corpus } from '../../src/rendering/editor/gates';
import type { SelectorSchema } from '../../src/rendering/editor/ha-form';
import { PANELS, walkSchema } from '../../src/rendering/editor/panels';
import * as Routing from '../../src/rendering/editor/routing';
import { universeIndex } from '../../src/rendering/editor/universe';
import { deepEqual, toStoredConfig } from '../../src/rendering/editor/value';
import { type EditorWorkspace, WORKSPACES } from '../../src/rendering/editor/workspace';

/** The files the lift is split into, `<LIFT_PREFIX>-<n>.test.ts`: one per workspace. */
export const LIFT_SHARDS = 5;

/** The lift's files' prefix (`file-shards.ts`). */
export const LIFT_PREFIX = 'editor-field-index-lift';

/** The fewest routed writes a workspace's lift compares, so it cannot pass by trying nothing. */
const MIN_WRITES = 1000;

/**
 * The workspace a shard lifts in: the `n`th of `WORKSPACES`.
 *
 * @param shard - The shard, from 1
 * @returns Its workspace
 */
export const liftWorkspace = (shard: number): EditorWorkspace => WORKSPACES[shard - 1]!;

/**
 * One configuration of a workspace's corpus, identical ones once.
 *
 * @param workspace - The workspace
 * @returns Its states
 */
function distinctStates(workspace: EditorWorkspace): CorpusState[] {
  const seen = new Set<string>();
  return corpus().filter((state) => {
    if (state.workspace !== workspace) return false;
    const key = JSON.stringify(state.config);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * A copy of form data with one value replaced at a data path.
 *
 * @param data - Form data
 * @param path - Enclosing data keys
 * @param name - Field name
 * @param value - New value
 * @returns The new data
 */
function withValue(
  data: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
  name: string,
  value: unknown,
): Record<string, unknown> {
  if (path.length === 0) return { ...data, [name]: value };
  const [head, ...rest] = path;
  const inner = (data[head] ?? {}) as Record<string, unknown>;
  return { ...data, [head]: withValue(inner, rest, name, value) };
}

/**
 * Text fields that write only what a rule of their own accepts and hold the rest as pending
 * text, with values from both sides of that rule. An offset is written once
 * `synthetic.ts` › `isCommittableOffset` resolves it, as `-3` and `+2` are, and a sign typed on
 * its own is held. A custom today indicator is written when it reads as its own characters or as
 * an image address, and an icon, which belongs to another style, is held. Every other text field
 * writes whatever is typed, `13px` included. A field that never writes in some workspace fails
 * the lift test, so a rule added later cannot pass on held text alone.
 */
const RULED_TEXT: Readonly<Record<string, ReadonlyArray<string>>> = {
  start_date_offset: ['-3', '+2', '-'],
  today_indicator_custom: ['🎂', '/local/today.png', 'mdi:star'],
};

/**
 * The fields that hold text, by workspace, pinned by value: the offset and the custom today
 * indicator, in every workspace. Written out rather than read from `RULED_TEXT`, so a field
 * dropped from that table, or one that stops holding, fails the lift test instead of shrinking
 * what it checks.
 */
export const HOLDS: ReadonlyArray<string> = [
  'shared content:start_date_offset',
  'shared day_header:today_indicator_custom',
  'list content:start_date_offset',
  'list day_header:today_indicator_custom',
  'column content:start_date_offset',
  'column day_header:today_indicator_custom',
  'grid content:start_date_offset',
  'grid day_header:today_indicator_custom',
  'month content:start_date_offset',
  // Month draws today on the tile or not at all, so it offers no image for it.
];

/**
 * The values a control can be set to besides the one it shows, read from its own bounds and
 * options: both answers of a switch, every option of a select, every action its dropdown
 * offers, for a number one step either side, its bounds and their midpoint, kept within the
 * bounds, and for text a field's own rule where it has one (`RULED_TEXT`). Normalization can
 * still carry a value back to the current one, which is why a trial counts only once it changes
 * something.
 *
 * @param node - The field
 * @param current - Its form value
 * @returns Distinct values, the current one excluded; none for a selector this does not know
 */
function candidateValues(node: SelectorSchema, current: unknown): unknown[] {
  const selector = node.selector;
  let values: ReadonlyArray<unknown> = [];
  // Calendars in Year, whose checkboxes are the card's calendars.
  if (node.name === 'sources') return [['calendar.anna'], ['calendar.ben']];
  if ('boolean' in selector) {
    values = [true, false];
  } else if ('number' in selector) {
    const { min, max, step } = selector.number ?? {};
    const unit = typeof step === 'number' ? step : 1;
    const at = typeof current === 'number' ? current : (min ?? 0);
    const low = min ?? at - 4 * unit;
    const high = max ?? at + 4 * unit;
    const middle = low + Math.round((high - low) / 2 / unit) * unit;
    values = [at + unit, at - unit, low, high, middle].filter(
      (value) => value >= low && value <= high,
    );
  } else if ('select' in selector && selector.select) {
    const options = selector.select.options.map((option) =>
      typeof option === 'object' ? option.value : option,
    );
    // A list of some of them takes each alone and all but one.
    values = selector.select.multiple
      ? [...options.map((option) => [option]), options.slice(1)]
      : options;
  } else if ('text' in selector) {
    const type = selector.text?.type;
    values =
      type === 'date'
        ? ['2026-02-03', '2026-03-04']
        : type === 'time'
          ? ['08:00', '09:30']
          : (RULED_TEXT[node.name] ?? ['13px', '14px']);
  } else if ('ui_action' in selector) {
    values = (selector.ui_action?.actions ?? ['none', 'more-info']).map((action) => ({ action }));
  } else if ('entity' in selector) {
    const ids = Array.isArray(current) ? (current as string[]) : [];
    values = selector.entity?.multiple
      ? [[...ids, 'calendar.ben'], ids.slice(1)]
      : ['weather.home', ''];
  } else if ('icon' in selector) {
    values = ['mdi:star', 'mdi:heart'];
  }
  return values.filter(
    (value, index) =>
      !deepEqual(value, current) && values.findIndex((other) => deepEqual(other, value)) === index,
  );
}

/** How many tests a workspace's states are split across. */
const LIFT_PARTS = 3;

/**
 * The lift in the workspace a file's name gives (`liftWorkspace`).
 *
 * @param url - The file's `import.meta.url`
 */
export function liftShard(url: string): void {
  const workspace = liftWorkspace(shardOf(url, LIFT_PREFIX, LIFT_SHARDS));

  describe(`a lifted field routes as it does from its panel, in ${workspace}`, () => {
    // Tallied over every part, and read once the last has run.
    let writes = 0;
    let heldEdits = 0;
    let controlCompared = 0;
    let controlDiffer = 0;
    let unwritten = 0;
    let serialized = 0;
    let turn = 0;
    const differ: string[] = [];
    /** Edits that changed the configuration, by workspace and field. */
    const written = new Map<string, number>();
    /** Fields shown to change what is stored, by workspace. */
    const stores = new Set<string>();
    /** Edits held as pending text and written nowhere, by workspace and field. */
    const held = new Map<string, number>();
    /** Nested fields whose control has run, by workspace. */
    const controlled = new Set<string>();
    const same = (
      config: Types.Config,
      a: ReturnType<typeof Routing.applyWorkspaceChange>,
      b: ReturnType<typeof Routing.applyWorkspaceChange>,
    ): boolean => {
      const authored = config as unknown as Record<string, unknown>;
      return (
        deepEqual(a.pending, b.pending) &&
        (deepEqual(a.config, b.config) ||
          deepEqual(
            toStoredConfig(a.config, new Set(), authored),
            toStoredConfig(b.config, new Set(), authored),
          ))
      );
    };

    const states = distinctStates(workspace);
    // In parts, one after another, so that no test comes near its limit on CI's slower runner.
    const part = Math.ceil(states.length / LIFT_PARTS);
    it.each(Array.from({ length: LIFT_PARTS }, (_, at) => at + 1))(
      `writes the same from its one-field form in every corpus state, part %i of ${LIFT_PARTS}`,
      (nth) => {
        const taken = states.slice((nth - 1) * part, nth * part);
        expect(taken.length, 'a part that takes no state proves nothing').toBeGreaterThan(0);
        const before = differ.length;
        for (const state of taken) {
          const { config } = state;
          const ctx = schemaCtx(config, workspace, 'en');
          const index = buildFieldIndex(ctx).fields;
          const data = Routing.workspaceFormData(config, workspace, {});
          const authored = config as unknown as Record<string, unknown>;
          let stored: Record<string, unknown> | undefined;
          for (const panel of PANELS) {
            const built = Filter.withholdInertFields(panel.build(ctx), workspace);
            for (const { node, dataPath } of walkSchema(built)) {
              if (!('selector' in node)) continue;
              const id = fieldId(panel.id, dataPath, node.name);
              const key = `${workspace} ${id}`;
              const ruled = 'text' in node.selector && node.name in RULED_TEXT;
              written.set(key, written.get(key) ?? 0);
              if (ruled) held.set(key, held.get(key) ?? 0);
              let current: unknown = data;
              for (const part of [...dataPath, node.name]) {
                current = (current as Record<string, unknown> | undefined)?.[part];
              }

              // An edit normalized back to the value it replaced writes nothing from either form, so
              // two no-ops would compare equal however the lift had gone, and text held while it is
              // typed writes nothing either. Each state starts one candidate further on; the first
              // edit that changes the configuration is compared, and for a field with a rule of its
              // own the first that is only held as well, each counted apart. Both results start from
              // the same configuration and share every part an edit did not reach, so comparing
              // them stops at each shared part.
              const candidates = candidateValues(node, current);
              const start = candidates.length > 0 ? turn++ % candidates.length : 0;
              let wrote = false;
              let kept = false;
              for (
                let step = 0;
                step < candidates.length && !(wrote && (kept || !ruled));
                step += 1
              ) {
                const value = candidates[(start + step) % candidates.length];
                const incoming = withValue(data, dataPath, node.name, value);
                const wide = Routing.applyWorkspaceChange(
                  config,
                  { workspace, schema: built, data },
                  incoming,
                  {},
                );
                const outcome = !deepEqual(wide.config, config)
                  ? 'written'
                  : deepEqual(wide.pending, {})
                    ? 'nothing'
                    : 'held';
                if (outcome === 'nothing' || (outcome === 'written' ? wrote : kept)) continue;
                if (outcome === 'written') {
                  wrote = true;
                  writes += 1;
                  written.set(key, written.get(key)! + 1);
                  // That some write of the field changes what is stored, as YAML would hold it, is
                  // checked exactly, by serializing both, until one does in this workspace.
                  if (!stores.has(key)) {
                    stored ??= toStoredConfig(config, new Set(), authored);
                    serialized += 1;
                    const after = toStoredConfig(wide.config, new Set(), authored);
                    if (!deepEqual(after, stored)) stores.add(key);
                  }
                } else {
                  kept = true;
                  heldEdits += 1;
                  held.set(key, (held.get(key) ?? 0) + 1);
                }

                const field = index.get(id)!;
                expect(field.dataPath).toEqual(dataPath);
                const one = Routing.applyWorkspaceChange(
                  config,
                  { workspace, schema: field.lifted, data },
                  incoming,
                  {},
                );
                if (!same(config, wide, one)) {
                  differ.push(
                    `${workspace} ${state.gate ?? 'fresh'} ${id} = ${JSON.stringify(value)}`,
                  );
                }

                // The control, once per nested field and workspace: the node alone, without the grids
                // that carry its data path, which must write somewhere else.
                if (dataPath.length > 0 && !controlled.has(key)) {
                  controlled.add(key);
                  const bare = Routing.applyWorkspaceChange(
                    config,
                    { workspace, schema: [node], data },
                    incoming,
                    {},
                  );
                  controlCompared += 1;
                  if (!same(config, wide, bare)) controlDiffer += 1;
                }
              }
              if (!wrote) unwritten += 1;
            }
          }
        }

        expect(differ.slice(before)).toEqual([]);
      },
      60_000,
    );

    it('tried every field there, and compared writes that say something', () => {
      // Every card field of the workspace's universe, and nothing else, was tried there.
      const universe = [...universeIndex('en', workspace).fields.keys()]
        .filter((id) => parseFieldId(id).scope !== 'calendar')
        .map((id) => `${workspace} ${id}`)
        .sort();
      const never = (counts: ReadonlyMap<string, number>): string[] =>
        [...counts].filter(([, count]) => count === 0).map(([key]) => key);
      console.info(
        `Lift in ${workspace}: ${writes} writes and ${heldEdits} held edits compared over ` +
          `${states.length} distinct states; ${written.size} fields, each tried in every ` +
          `state that builds it, ${never(written).length} never written, ` +
          `${universe.length - universe.filter((key) => stores.has(key)).length} never stored ` +
          `(${serialized} serialized); ${held.size} that hold text, ${never(held).length} never ` +
          `held; ${unwritten} field and state pairs with no write; ${differ.length} differ. ` +
          `Control without the data-path wrapper: ${controlDiffer} of ${controlCompared} differ.`,
      );
      expect([...written.keys()].sort()).toEqual(universe);
      expect(universe.filter((key) => !stores.has(key))).toEqual([]);
      expect([...held.keys()].sort()).toEqual(
        HOLDS.filter((key) => key.startsWith(`${workspace} `)).sort(),
      );
      expect(never(held)).toEqual([]);
      expect(differ).toEqual([]);
      expect(writes).toBeGreaterThan(MIN_WRITES);
      expect(controlDiffer).toBeGreaterThan(0);
    });
  });
}
