/**
 * The walk `editor-field-index.test.ts` pins, split across `editor-field-index-walk-<n>.test.ts`,
 * one workspace to a file, so that they run side by side (`file-shards.ts`): the editor drawn for
 * every corpus state of a workspace, and a card with a toolbar button, with what it draws held to
 * the field index. The field names in each state, and each field's label and helper as the form
 * drawing it resolves them.
 *
 * In one file it took 140 s on CI's runner before v6.2, and timed out at 180 s once v6.2 added
 * fields and Month. It is split by workspace rather than state by state because one of its checks
 * needs a workspace whole: that every field of the workspace's universe was reached. Its main file
 * keeps what needs every workspace at once: that each has its file, and how many states they draw
 * between them.
 */
import { afterAll, describe, expect, it } from 'vitest';

import {
  CARD,
  type Owner,
  button,
  editLayout,
  entry,
  fakeHass,
  formsOf,
  layoutOf,
  offeredOn,
  openPanels,
} from './editor-host';
import { shardOf } from './file-shards';
import * as Config from '../../src/config/config';
import type * as Types from '../../src/config/types';
import { CalendarCardProEditor } from '../../src/rendering/editor/element';
import { showsHelper, toEntityFormData } from '../../src/rendering/editor/entities';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  buttonFieldIndex,
  entityFieldIndex,
  entrySchemaAcross,
  fieldHelper,
  fieldLabel,
  schemaCtx,
} from '../../src/rendering/editor/field-index';
import { type CorpusState, corpus, freshConfig } from '../../src/rendering/editor/gates';
import type { HaFormSchema, SelectorSchema } from '../../src/rendering/editor/ha-form';
import { computeLabel } from '../../src/rendering/editor/localize';
import { WHOLE_CARD_PAGES, placementOf } from '../../src/rendering/editor/pages';
import { walkSchema } from '../../src/rendering/editor/panels';
import { appearanceOf, leavesKeptOut } from '../../src/rendering/editor/plan';
import { CALENDAR_PROFILE_KEYS, toNested } from '../../src/rendering/editor/profiles';
import * as Routing from '../../src/rendering/editor/routing';
import { buildToolbarButtonSchema } from '../../src/rendering/editor/schemas/card';
import { todoOnly } from '../../src/rendering/editor/todos';
import { universeIndex } from '../../src/rendering/editor/universe';
import {
  type EditorWorkspace,
  WORKSPACES,
  baseViewForWorkspace,
} from '../../src/rendering/editor/workspace';

/** The files the walk is split into, `<FIELD_WALK_PREFIX>-<n>.test.ts`: one per workspace. */
export const FIELD_WALK_SHARDS = 5;

/** The walk's files' prefix (`file-shards.ts`). */
export const FIELD_WALK_PREFIX = 'editor-field-index-walk';

/** The element each shard draws, defined once per file. */
const PROBE = 'editor-field-index-probe';

/** One configuration the walk draws, in the workspace it is drawn in. */
export interface WalkRun {
  workspace: EditorWorkspace;
  config: Types.Config;
  /** The corpus state it came from; none for the card with a toolbar button. */
  state: CorpusState | undefined;
}

/**
 * What the walk draws in a workspace: its corpus states that display the layout it is built as,
 * then, since the corpus writes no toolbar buttons, one more card that has one.
 *
 * @param workspace - The workspace
 * @returns Its runs
 */
export function walkRuns(workspace: EditorWorkspace): WalkRun[] {
  const config = freshConfig(baseViewForWorkspace(workspace));
  return [
    ...corpus()
      .filter(
        (state) =>
          state.workspace === workspace && state.display === baseViewForWorkspace(workspace),
      )
      .map((state) => ({ workspace, config: state.config as Types.Config, state })),
    {
      workspace,
      config: {
        ...config,
        toolbar: { ...config.toolbar, show: true, buttons: [{ name: 'Lights' }] },
      },
      state: undefined,
    },
  ];
}

/**
 * The workspace a shard walks: the `n`th of `WORKSPACES`.
 *
 * @param shard - The shard, from 1
 * @returns Its workspace
 */
export const walkWorkspace = (shard: number): EditorWorkspace => WORKSPACES[shard - 1]!;

interface Host extends HTMLElement {
  hass: unknown;
  setConfig(config: unknown): void;
  readonly updateComplete: Promise<unknown>;
}

interface Form extends HTMLElement {
  schema: ReadonlyArray<HaFormSchema>;
  data: Record<string, unknown>;
  computeLabel: (schema: HaFormSchema, data?: unknown, options?: { path?: string[] }) => string;
  computeHelper: (schema: HaFormSchema, options?: { path?: string[] }) => string | undefined;
}

/**
 * A workspace's card fields as the editor draws them: a layout's topics in the workspace, Whole
 * Card's pages in the shared scope, whichever workspace the editor reads the overview in.
 *
 * @param own - The workspace's fields
 * @param shared - The shared scope's
 * @returns The fields drawn
 */
function inScope<T>(
  own: ReadonlyMap<FieldId, T>,
  shared: ReadonlyMap<FieldId, T>,
): Map<FieldId, T> {
  return new Map([
    ...[...own].filter(([id]) => !onWholeCardPage(id)),
    ...[...shared].filter(([id]) => onWholeCardPage(id)),
  ]);
}

/**
 * Whether a field sits on one of Whole Card's pages, drawn in the shared scope.
 *
 * @param id - Field id
 * @returns `true` there
 */
function onWholeCardPage(id: FieldId): boolean {
  const page = placementOf(id)?.page;
  return page !== undefined && WHOLE_CARD_PAGES.has(page as never);
}

/**
 * The walk over the workspace a file's name gives (`walkWorkspace`).
 *
 * @param url - The file's `import.meta.url`
 */
export function walkShard(url: string): void {
  const scope = walkWorkspace(shardOf(url, FIELD_WALK_PREFIX, FIELD_WALK_SHARDS));
  if (!customElements.get(PROBE)) customElements.define(PROBE, CalendarCardProEditor);

  describe(`the index builds what the editor draws today, in ${scope}`, () => {
    const host = document.createElement(PROBE) as Host;
    host.hass = fakeHass();

    afterAll(() => host.remove());

    /**
     * Draws a configuration and chooses the workspace as a user would.
     *
     * @param config - Configuration
     * @param workspace - Workspace to edit it in
     */
    const draw = async (config: Types.Config, workspace: EditorWorkspace): Promise<void> => {
      // Written as a current card is: each calendar and list under a profile of its own, a
      // calendar's own color as its `color` (`profiles.ts` › `toNested`), so no upgrade moves it.
      host.setConfig(
        toNested({
          ...config,
          config_version: Config.CURRENT_CONFIG_VERSION,
        } as unknown as Record<string, unknown>) as unknown as Types.Config,
      );
      if (!host.isConnected) document.body.appendChild(host);
      await host.updateComplete;

      await editLayout(host, workspace);
      // A card with lists alone has no layout to choose (`offeredOn`).
      if (!todoOnly(config)) expect(layoutOf(host)).toBe(workspace);
      // A closed panel mounts no form, so every panel is opened before the forms are read.
      await openPanels(host);
    };

    /**
     * The rendered forms an owner draws.
     *
     * @param owner - Whose forms
     * @returns The forms
     */
    const forms = (owner: Owner): Form[] => formsOf(host, owner) as Form[];

    /**
     * Field names, data path included, in a set of rendered forms.
     *
     * @param drawnForms - Rendered forms
     * @returns Sorted names
     */
    const drawn = (drawnForms: ReadonlyArray<Form>): string[] =>
      drawnForms
        .flatMap((form) =>
          [...walkSchema(form.schema)]
            .filter(({ node }) => 'selector' in node)
            .map(({ node, dataPath }) => [...dataPath, node.name].join('.')),
        )
        .sort();

    /**
     * A form's selector nodes, each with the path `ha-form` hands its label and helper callbacks:
     * an expandable appends its name and a grid passes its own on unchanged. The data path names
     * the field.
     *
     * @param schema - The form's schema
     * @param path - Label path so far
     * @param dataPath - Data path so far
     * @yields Each node with its two paths
     */
    function* asDrawn(
      schema: ReadonlyArray<HaFormSchema>,
      path: ReadonlyArray<string> = [],
      dataPath: ReadonlyArray<string> = [],
    ): Generator<{ node: SelectorSchema; path: string[]; key: string }> {
      for (const node of schema) {
        if ('selector' in node) {
          yield { node, path: [...path], key: [...dataPath, node.name].join('.') };
        }
        if ('schema' in node) {
          yield* asDrawn(
            node.schema,
            node.type === 'expandable' ? [...path, node.name] : path,
            node.name !== '' && node.flatten !== true ? [...dataPath, node.name] : dataPath,
          );
        }
      }
    }

    /**
     * A field's id without its scope, as a rendered form's data path and name spell it.
     *
     * @param id - Field id
     * @returns The id after its colon
     */
    const strip = (id: FieldId): string => id.slice(id.indexOf(':') + 1);

    const RUNS = walkRuns(scope);

    /** What the drawn editor showed, against the index: names per state, labels per field. */
    interface Observed {
      readonly names: ReadonlyArray<{
        at: string;
        drawn: { panel: string[]; entity: string[] };
        indexed: { panel: string[]; entity: string[] };
      }>;
      readonly labels: {
        differ: string[];
        reached: Set<string>;
        drawnFields: number;
        compared: number;
        nested: number;
        nestedDiffer: number;
      };
    }

    /**
     * Draws every configuration once, for both checks below, and compares what it draws with the
     * index: the field names in each corpus state, and each field's label and helper as the form
     * drawing it resolves them, through that form's own `computeLabel` and `computeHelper`.
     *
     * A label and a helper depend on the node, the path `ha-form` hands over, the editor's language
     * and the workspace's layout, and a panel form's helper on where the value comes from as well.
     * A combination already compared would compare the same again, so it is compared once. The
     * form's callbacks and the index's resolvers are each called in one batch per drawing, because
     * the two read different copies of the configuration and a cache of one entry sits under both.
     *
     * @returns The observations
     */
    async function observe(): Promise<Observed> {
      const names: Array<Observed['names'][number]> = [];
      const labels: Observed['labels'] = {
        differ: [],
        reached: new Set(),
        drawnFields: 0,
        compared: 0,
        nested: 0,
        nestedDiffer: 0,
      };
      /** What the forms' own callbacks gave, by everything they read. */
      const resolved = new Map<string, { label: string; helper: string | undefined }>();
      /** Comparisons made, by everything either side reads. */
      const compared = new Set<string>();

      for (const { workspace, config, state } of RUNS) {
        await draw(config, workspace);
        const ctx = schemaCtx(config, workspace, 'en');
        const sharedCtx = schemaCtx(config, 'shared', 'en');
        // All the builders build, but a kept setting the card does not hold (`leavesKeptOut`).
        const card = new Map(
          [...inScope(buildFieldIndex(ctx).fields, buildFieldIndex(sharedCtx).fields)].filter(
            ([id]) =>
              !leavesKeptOut(id, config as unknown as Record<string, unknown>, workspace) &&
              offeredOn(config, id),
          ),
        );
        // A calendar's page is built for the card's layouts and the one being edited.
        // The settings its profile's page holds are left to it (`Profiles.CALENDAR_PROFILE_KEYS`).
        const entries = new Map(
          (config.entities ?? []).flatMap((entry) => [
            ...[...entityFieldIndex(entrySchemaAcross(entry, ctx).schema).fields].filter(
              ([id]) => !CALENDAR_PROFILE_KEYS.has(id.slice('calendar:'.length)),
            ),
          ]),
        );
        if (state) {
          names.push({
            at: `${workspace} ${state.gate ?? 'fresh'}`,
            drawn: {
              panel: drawn(forms(CARD)),
              entity: drawn(forms(entry())),
            },
            indexed: {
              panel: [...card.keys()].map(strip).sort(),
              entity: [...entries.keys()].map(strip).sort(),
            },
          });
        }

        const fresh: Array<{
          form: Form;
          node: SelectorSchema;
          path: string[];
          field: IndexedField;
          reads: string;
        }> = [];
        const indexes: ReadonlyArray<readonly [string, Owner, Iterable<IndexedField>]> = [
          ['ha-form.field-form', CARD, card.values()],
          ['ha-form.entity-form', entry(), entries.values()],
          [
            'ha-form.button-form',
            button(),
            buttonFieldIndex(buildToolbarButtonSchema()).fields.values(),
          ],
        ];
        for (const [selector, owner, fields] of indexes) {
          const byKey = new Map([...fields].map((field) => [strip(field.id), field]));
          for (const form of forms(owner)) {
            for (const { node, path, key } of asDrawn(form.schema)) {
              labels.drawnFields += 1;
              const field = byKey.get(key);
              if (field === undefined) {
                labels.differ.push(`${workspace} ${selector} ${key}: drawn, not indexed`);
                continue;
              }
              labels.reached.add(`${workspace} ${field.id}`);
              const source =
                selector === 'ha-form.field-form'
                  ? Routing.valueSource(config, workspace, node.name)
                  : undefined;
              // What the form's callbacks read: the node drawn, the path `ha-form` hands over, the
              // language and the workspace's layout, and for a card field's helper where the value
              // comes from. A card field's form is its own, its callbacks bound to the label path
              // the field had in its panel, so two fields of one name read apart by where they sit.
              // What the index reads besides: its own node and label path for the field.
              const reads = [workspace, selector, ctx.language, path.join('.'), source, key].join(
                ' ',
              );
              const both = [
                reads,
                JSON.stringify(node),
                field.id,
                field.labelPath.join('.'),
                JSON.stringify(field.node),
              ].join(' ');
              if (compared.has(both)) continue;
              compared.add(both);
              fresh.push({ form, node, path, field, reads: `${reads} ${JSON.stringify(node)}` });
            }
          }
        }

        // The forms' callbacks are the expensive half, so each combination they read is resolved
        // once; the index's resolvers run for every combination either side reads.
        for (const { form, node, path, field, reads } of fresh) {
          if (resolved.has(reads)) continue;
          const setting = (form as unknown as Element).closest?.('.setting') ?? null;
          const drawn = form.computeLabel(node, form.data, { path });
          // An entity picker under a head row draws no label of its own, Home Assistant's being a
          // line above the field: the head names it, so the head is what it is labeled by.
          const headed =
            drawn === '' && 'selector' in node && 'entity' in node.selector
              ? setting?.querySelector('.setting-label')?.textContent?.trim()
              : undefined;
          const answer = {
            label: headed ?? drawn,
            // A setting under a head row keeps its helper behind ⓘ, its form drawing none.
            helper:
              form.computeHelper(node, { path }) ??
              setting?.querySelector(':scope > .setting-help')?.textContent?.trim(),
          };
          resolved.set(reads, answer);
          // The control: a field's form binds the label path it had in its panel, which `ha-form`
          // no longer hands over; without it, a nested field's label reads otherwise.
          if (field.labelPath.length > 0) {
            labels.nested += 1;
            if (computeLabel(ctx.language, node, []) !== answer.label) labels.nestedDiffer += 1;
          }
        }
        // A calendar's field whose helper speaks of one value shows it only while the setting it
        // speaks of holds it, read from the calendar's whole form data: the corpus has one.
        const calendarData = toEntityFormData(config.entities?.[0] ?? '', config.entities ?? []);
        const indexed = fresh.map(({ field }) => ({
          label: fieldLabel(field, ctx.language),
          helper:
            !field.id.startsWith('calendar:') || showsHelper(field.node.name, calendarData)
              ? fieldHelper(field, onWholeCardPage(field.id) ? sharedCtx : ctx)
              : undefined,
        }));
        fresh.forEach(({ field, reads }, at) => {
          const today = resolved.get(reads)!;
          labels.compared += 1;
          if (!sameButWords(indexed[at], today)) {
            labels.differ.push(
              `${workspace} ${field.id}: index ${JSON.stringify(indexed[at])}, form ` +
                JSON.stringify(today),
            );
          }
        });
      }
      return { names, labels };
    }

    /**
     * Whether a form words a field as the index does, but for the state words a page adds where
     * the field's value comes from (`shown.ts` › `wordsPlace`): after the label as " · Set for
     * Grid", or before the helper as "Set for Grid.".
     *
     * @param index - The index's label and helper
     * @param form - The form's
     * @returns `true` when they agree
     */
    function sameButWords(
      index: { label: string; helper: string | undefined },
      form: { label: string; helper: string | undefined },
    ): boolean {
      const label =
        form.label === index.label ||
        (form.label.startsWith(`${index.label} · `) && form.helper === index.helper);
      const helper =
        form.helper === index.helper ||
        (form.label === index.label &&
          form.helper !== undefined &&
          (index.helper === undefined
            ? /^[^.]+\.$/.test(form.helper)
            : form.helper.endsWith(`. ${index.helper}`)));
      return label && helper;
    }

    let observation: Promise<Observed> | undefined;
    /**
     * The observations, made on first use and shared by both checks.
     *
     * @returns The observations
     */
    const observed = (): Promise<Observed> => (observation ??= observe());

    it('for the card and every calendar entry', async () => {
      const { names } = await observed();
      for (const { at, drawn: shown, indexed } of names) {
        expect(shown.panel, at).toEqual(indexed.panel);
        expect(shown.entity, at).toEqual(indexed.entity);
      }
      console.info(
        `Index against the editor in ${scope}: ${names.length} states drawn and compared.`,
      );
      // The denominator: every corpus state of the workspace was drawn, and there are some.
      expect(names.length).toBe(RUNS.filter((run) => run.state !== undefined).length);
      expect(names.length).toBeGreaterThan(0);
      // Draws the editor once per corpus state of the workspace for this check and the next. The
      // walk over all five workspaces took 140 s in one file on CI's runner, and past 180 s once
      // v6.2 added fields; one workspace takes about a fifth of that. The limit is for a loaded
      // runner rather than for a hang.
    }, 180_000);

    it('labels and explains every field as the form drawing it does today', async () => {
      const { labels } = await observed();

      // Every field of the workspace's universe, and each toolbar button field, was reached:
      // Whole Card's pages draw theirs in the shared scope whatever the workspace.
      // A kept setting is drawn only where a run holds it, so it is not expected everywhere.
      const expected = [scope].flatMap((workspace) =>
        [
          ...[
            ...inScope(
              universeIndex('en', workspace).fields,
              universeIndex('en', 'shared').fields,
            ).keys(),
          ]
            .filter((id) => appearanceOf(id) !== 'kept')
            // A profile's page holds these, which the walk draws no calendar page for.
            .filter(
              (id) =>
                !id.startsWith('calendar:') ||
                !CALENDAR_PROFILE_KEYS.has(id.slice('calendar:'.length)),
            ),
          ...buttonFieldIndex(buildToolbarButtonSchema()).fields.keys(),
        ].map((id) => `${workspace} ${id}`),
      );
      console.info(
        `Labels and helpers against the editor in ${scope}: ${labels.drawnFields} drawn fields over ` +
          `${RUNS.length} configurations, ${labels.compared} distinct ones compared, ` +
          `${labels.reached.size} fields; ${labels.differ.length} differ. ` +
          `Control without the path: ${labels.nestedDiffer} of ${labels.nested} fields under an ` +
          `expandable differ.`,
      );
      expect(labels.differ).toEqual([]);
      expect(expected.filter((each) => !labels.reached.has(each)).sort()).toEqual([]);
      // Beyond them only calendar fields another layout builds: a calendar's page is built for the
      // card's layouts, whichever is being edited (`field-index.ts` › `entryViews`).
      const beyond = [...labels.reached].filter((each) => !expected.includes(each));
      expect(
        beyond.filter((each) => {
          const id = each.slice(each.indexOf(' ') + 1) as FieldId;
          // A kept setting is drawn where a run holds it, and is reached there.
          if (appearanceOf(id) === 'kept') return false;
          return (
            !id.startsWith('calendar:') ||
            !WORKSPACES.some((workspace) => universeIndex('en', workspace).fields.has(id))
          );
        }),
      ).toEqual([]);
      expect(beyond.length).toBeGreaterThan(0);
      expect(labels.nestedDiffer).toBeGreaterThan(0);
      // Reads what the check above drew, or draws it where run alone; the limit is the check
      // above's.
    }, 180_000);
  });
}
