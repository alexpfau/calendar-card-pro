import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import {
  CARD,
  changeField,
  changeFields,
  editLayout,
  entry,
  fakeHass,
  forgetLayout,
  formsOf,
  goOverview,
  mountEditor,
  openPanels,
  pagesOf,
  resultRows,
  savedAs,
  storedEntries,
  valueOf,
} from './helpers/editor-host';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import type { CalendarCardProEditor } from '../src/rendering/editor/element';
import { entryViews, parseFieldId } from '../src/rendering/editor/field-index';
import * as Filter from '../src/rendering/editor/filter';
import type { HaFormSchema, SelectorSchema } from '../src/rendering/editor/ha-form';
import { PAGES, START_PAGES, WHOLE_CARD_PAGES } from '../src/rendering/editor/pages';
import { PANELS, type SchemaCtx } from '../src/rendering/editor/panels';
import { leavesKeptOut } from '../src/rendering/editor/plan';
import { destination } from '../src/rendering/editor/routing';
import { scope, text } from '../src/rendering/editor/schemas/common';
import {
  buildEntitySchema,
  entityConfigKeys,
  entitySchemaFor,
} from '../src/rendering/editor/schemas/entity';
import { configKeysForField } from '../src/rendering/editor/synthetic';
import { isAgendaView } from '../src/rendering/editor/workspace';
import * as Grid from '../src/rendering/grid';
import * as List from '../src/rendering/render';
import * as EventUtils from '../src/utils/events';
import { showsEventWeather } from '../src/utils/weather-position';

/** A sub-heading, as a calendar's panel still draws one: what withholding has to prune. */
const heading = (name: string): HaFormSchema => ({ name, type: 'constant' });

/** An unnamed row, which nests neither data nor labels. */
const row = (...children: HaFormSchema[]): HaFormSchema => ({
  type: 'grid',
  name: '',
  schema: children,
});

/** A flattened collapsible, whose children stay at the level above it. */
const group = (name: string, children: HaFormSchema[]): HaFormSchema => ({
  type: 'expandable',
  name,
  flatten: true,
  title: name,
  titleKey: name,
  schema: children,
});

interface Field {
  key: string;
  path: ReadonlyArray<string>;
  node: SelectorSchema;
}

/** Enumerates configuration paths, not the label paths walkSchema yields. */
function fields(schema: ReadonlyArray<HaFormSchema>, path: ReadonlyArray<string> = []): Field[] {
  return schema.flatMap((node): Field[] => {
    if ('schema' in node) {
      return fields(
        node.schema,
        node.name !== '' && node.flatten !== true ? [...path, node.name] : path,
      );
    }
    return 'selector' in node ? [{ key: [...path, node.name].join('.'), path, node }] : [];
  });
}

/**
 * 🚨 Projects the view block the way the editor does, rather than handing the panels the
 * raw configuration. The two were the same thing while root was list's storage; with
 * `list:` registered they are not, and a parent control whose value has moved into the
 * block would be absent here and present in the rendered editor — reported as the panel
 * withholding a field it does not withhold.
 *
 * @param config - Raw configuration
 * @param view - View to project for
 * @returns A schema context matching the editor's own
 */
function context(config: Types.Config, view = config.view): SchemaCtx {
  return { config: ViewConfig.resolveEffectiveConfig(config, view), view, language: 'en' };
}

function configFor(view: Types.EffectiveView, enabled = true): Types.Config {
  return buildConfig({
    view,
    entities: [
      {
        entity: 'calendar.anna',
        label: 'Anna',
        label_type: 'text',
        accent_color: '#123456',
        show_location: true,
        compact_events_to_show: 2,
        split_multiday_events: false,
      },
    ],
    ...(enabled
      ? {
          compact_days_to_show: 2,
          compact_events_to_show: 3,
          compact_events_complete_days: true,
          show_empty_days: true,
          today_indicator: true,
          show_location: true,
          show_description: true,
          show_countdown: true,
          show_progress_bar: true,
          show_time: true,
          allday_badge: 'time',
          filter_duplicates: true,
          // Builds the month's name on its rule, which waits for a month rule to sit on, and
          // the name's color and size, which wait for the name.
          month_separator_width: '1px',
          month_separator_label: true,
          height: '360px',
          language: 'en',
          start_date: 'today+2',
        }
      : {}),
  });
}

/**
 * The oracle reads the recorded scopes directly, not the production predicate.
 * The complete built schema is its denominator, so a wrongly absent field is an
 * error even when it has no scope entry. editor-schema.test.ts pins the scope tables
 * independently; the empty-day reconciliation below checks a renderer-backed family.
 */
function expectedFields(
  schema: ReadonlyArray<HaFormSchema>,
  view: Types.EffectiveView,
  entity = false,
): Field[] {
  return fields(schema).filter(({ node, path }) => {
    const owner =
      path.length === 0
        ? view
        : path.length === 1 && !entity
          ? ViewConfig.VIEWS.find(
              (candidate) => ViewConfig.VIEW_BLOCKS[candidate]?.blockKey === path[0],
            )
          : undefined;
    if (owner === undefined) return true;

    // A block's field is its own option, whatever its name.
    const keys = entity
      ? entityConfigKeys(node.name)
      : path.length === 0
        ? configKeysForField(node.name)
        : [node.name];
    return keys.some((key) => {
      const scopes = entity
        ? { ...ViewConfig.VIEW_SCOPE, ...ViewConfig.ENTITY_VIEW_SCOPE }
        : ViewConfig.VIEW_SCOPE;
      return !Object.prototype.hasOwnProperty.call(scopes, key) || scopes[key].has(owner);
    });
  });
}

/**
 * A calendar's fields as its page draws them: what any of the layouts the page is built for
 * applies (`field-index.ts` › `entryViews`), in the builder's order. A calendar's option is stored
 * once and applies wherever a layout reads it, so its page is not one layout's.
 *
 * @param schema - The calendar's schema, as declared
 * @param views - The layouts the page is built for
 * @returns The fields some layout applies
 */
function expectedAcross(
  schema: ReadonlyArray<HaFormSchema>,
  views: ReadonlyArray<Types.EffectiveView>,
): Field[] {
  const kept = new Set(
    views.flatMap((view) => expectedFields(schema, view, true).map((f) => f.key)),
  );
  return fields(schema).filter((field) => kept.has(field.key));
}

/**
 * The fields of every card form drawn, in the order the builders build them: the pages draw them
 * in the registry's order, which the registry test pins, so here only which fields, and how each is
 * built, is compared.
 *
 * @param editor - Editor
 * @param built - The fields in builder order
 * @returns The drawn fields, in that order
 */
/** The fields Whole Card's pages and the start's draw, by their path in the form's data. */
const WHOLE_CARD_FIELDS: ReadonlySet<string> = new Set(
  PAGES.filter(({ id }) => WHOLE_CARD_PAGES.has(id) || START_PAGES.has(id)).flatMap((page) =>
    page.headings.flatMap((heading) =>
      heading.fields.map(([id]) => {
        const { dataPath, name } = parseFieldId(id);
        return [...dataPath, name].join('.');
      }),
    ),
  ),
);

function drawnInBuiltOrder(editor: CalendarCardProEditor, built: Field[]): Field[] {
  const order = built.map((field) => field.key);
  return (
    formsOf(editor, CARD)
      .flatMap((form) => fields(form.schema))
      // Whole Card's pages draw their fields in every workspace, saying where one does not apply
      // (Open Links in Grid), so a field of theirs the workspace withholds is no mistake.
      .filter((field) => order.includes(field.key) || !WHOLE_CARD_FIELDS.has(field.key))
      .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
  );
}

/** Whether a field is the whole card's alone, which no layout keeps a copy of. */
const saysForCard = (name: string, view: Types.EffectiveView): boolean =>
  !WHOLE_CARD_FIELDS.has(name) &&
  configKeysForField(name).every((key) => destination(key, view) === undefined);

/**
 * What a page draws of the fields built: all of them but a kept setting the card does not hold
 * (`plan.ts` › `leavesKeptOut`), the events area's own height pair.
 *
 * @param built - Fields built
 * @param config - The configuration as stored
 * @param view - The layout edited
 * @returns The fields drawn
 */
function drawable(built: Field[], config: Types.Config, view: Types.EffectiveView): Field[] {
  return built.filter(
    ({ key, path }) =>
      !leavesKeptOut(`layout:${key}`, config as unknown as Record<string, unknown>, view) &&
      // A page turned to one of Agenda's modes draws what the mode can say for itself.
      !(
        isAgendaView(view) &&
        (path.length === 0
          ? saysForCard(key, view)
          : [
              'list.start',
              'list.modes',
              'list.lines',
              'list.summary_scroll',
              'list.column_width',
              'list.scroll',
            ].includes(key))
      ),
  );
}

function reconcile(actual: Field[], expected: Field[]): void {
  const actualKeys = actual.map((field) => field.key);
  const expectedKeys = expected.map((field) => field.key);
  expect({
    wronglyAbsent: expectedKeys.filter((key) => !actualKeys.includes(key)),
    wronglyPresent: actualKeys.filter((key) => !expectedKeys.includes(key)),
  }).toEqual({ wronglyAbsent: [], wronglyPresent: [] });
  expect(actual).toEqual(expected);
}

/** A calendar's settings that are its profile's now, which the calendar's page withholds. */
const PROFILE_FIELDS: ReadonlySet<string> = new Set([
  'show_in_legend',
  'hidden_by_default',
  'lane',
  'visibility',
]);

async function mount(config: Types.Config, current = true): Promise<CalendarCardProEditor> {
  // A current card as the editor saves it; an older one holds the defaults nobody wrote as well.
  const raw = current ? savedAs(config) : ({ ...config } as Record<string, unknown>);
  const editor = await mountEditor(raw, { hass: fakeHass() });
  // One of Agenda's views is its page turned to that mode.
  const view = config.view ?? 'list';
  if (isAgendaView(view)) await editLayout(editor, view);
  // A closed panel mounts no form: open every panel, as these tests read forms across the editor.
  await openPanels(editor);
  return editor;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('view withholding reconciles both directions', () => {
  it.each([false, true])(
    'matches every built and rendered field, enabled=%s',
    async (enabled) => {
      for (const view of ViewConfig.VIEWS) {
        const config = configFor(view, enabled);
        const schemas = PANELS.map((panel) => panel.build(context(config)));
        const before = structuredClone(schemas);
        const raw = schemas.flat();
        const expected = expectedFields(raw, view);
        expect(fields(raw).length).toBeGreaterThan(50);
        expect(expected.length).toBeGreaterThan(50);

        reconcile(fields(Filter.withholdInertFields(raw, view)), expected);
        const editor = await mount(config);
        const drawn = drawable(expected, config, view);
        reconcile(drawnInBuiltOrder(editor, drawn), drawn);
        expect(schemas).toEqual(before);
      }
      // Over a second in a full local run; the limit is set for CI's slower runner under load
      // rather than for a hang.
    },
    30_000,
  );

  it('opens every condition needed to exercise all recorded scopes', () => {
    // A second state per view opens the three conditions the fixture's own leaves shut, scoped
    // since Month: Show Today When Empty is built only with Show Empty Days off, Week Number
    // Background only while week numbers are shown, and Open Links only while events open
    // nothing, which by default they do. Minimum Lane Width is built only while lanes are on, and
    // the Day Line only on a card with lists.
    const states = (view: Types.EffectiveView): Types.Config[] => [
      configFor(view),
      buildConfig({
        ...configFor(view),
        show_empty_days: false,
        show_empty_today: true,
        show_week_numbers: 'iso',
        event_tap_action: { action: 'none' },
        lanes: true,
        todo_lists: ['todo.chores'],
      }),
    ];
    const encountered = new Set(
      ViewConfig.VIEWS.flatMap((view) =>
        states(view).flatMap((config) =>
          PANELS.flatMap((panel) =>
            fields(panel.build(context(config))).flatMap((field) => configKeysForField(field.key)),
          ),
        ),
      ),
    );
    const scoped = Object.keys(ViewConfig.VIEW_SCOPE);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.filter((key) => !encountered.has(key))).toEqual([]);

    const raw = PANELS.flatMap((panel) => panel.build(context(configFor('grid'))));
    reconcile(fields(Filter.withholdInertFields(raw, 'grid')), expectedFields(raw, 'grid'));
  });

  it.each(['card', 'entity'] as const)('keeps unknown keys visible in %s forms', (target) => {
    const schema = [
      group('unknown_group', [
        row(text('future_option'), text('toString'), text('event_background_opacity')),
        text('compact_events_to_show'),
      ]),
    ];

    for (const view of ViewConfig.VIEWS) {
      const names = fields(Filter.withholdInertFields(schema, view, target)).map(
        (field) => field.key,
      );
      expect(names).toEqual([
        'future_option',
        'toString',
        'event_background_opacity',
        ...(view === 'list' ? ['compact_events_to_show'] : []),
      ]);
    }
  });

  it('distinguishes real data blocks from flattened label groups and unknown nesting', () => {
    const schema = [
      group('labels_only', [text('split_multiday_events')]),
      scope('column', [text('split_multiday_events')]),
      scope('time_grid', [text('split_multiday_events'), text('hour_height')]),
      scope('weather', [scope('date', [text('split_multiday_events')])]),
      scope('future_block', [text('split_multiday_events')]),
      group('compact_events_to_show', [text('event_background_opacity')]),
    ];

    expect(fields(Filter.withholdInertFields(schema, 'grid')).map((field) => field.key)).toEqual([
      'column.split_multiday_events',
      'time_grid.hour_height',
      'weather.date.split_multiday_events',
      'future_block.split_multiday_events',
      'event_background_opacity',
    ]);
  });

  it('removes empty nested groups and their headings without relabeling the next section', () => {
    const survivor = row(text('show_empty_days'), text('future_option'));
    const schema = [
      heading('removed_heading'),
      group('removed_group', [
        heading('nested_heading'),
        row(text('compact_days_to_show'), text('compact_events_to_show')),
      ]),
      heading('also_removed'),
      text('split_multiday_events'),
      heading('surviving_heading'),
      survivor,
    ];
    expect(Filter.withholdInertFields(schema, 'grid')).toEqual([
      heading('surviving_heading'),
      survivor,
    ]);
  });

  it('draws nothing of a panel emptied by withholding, even without a search', async () => {
    const config = configFor('grid');
    const cardFields = (forms: ReadonlyArray<HTMLElement>) =>
      forms.filter((form) =>
        form.closest('[data-field]')?.getAttribute('data-field')?.startsWith('card:'),
      );
    const before = formsOf(await mount(config), CARD);
    expect(cardFields(before).length).toBeGreaterThan(1);
    const panel = PANELS.find((candidate) => candidate.id === 'card');
    if (!panel) throw new Error('Card panel not found');
    vi.spyOn(panel, 'build').mockReturnValue([
      heading('empty_heading'),
      text('compact_events_to_show'),
    ]);
    const after = formsOf(await mount(config), CARD);
    expect(cardFields(after)).toEqual([]);
    expect(after).toHaveLength(before.length - cardFields(before).length);
  });

  it('reconciles per-calendar forms, including the newly supported column split control', async () => {
    for (const view of ViewConfig.VIEWS) {
      const config = configFor(view);
      const raw = entitySchemaFor(
        buildEntitySchema(context(config)),
        'text',
        'custom',
        'custom',
        true,
        'custom',
        showsEventWeather(config.weather),
        true,
        // The mounted calendar has no year pattern of its own, so it opens on Default.
        'default',
      );
      const expected = expectedFields(raw, view, true);
      expect(fields(raw).length).toBeGreaterThan(10);
      reconcile(
        fields(
          Filter.withholdInertFields(
            raw,
            context(config).workspace ?? context(config).view,
            'entity',
          ),
        ),
        expected,
      );
      // The one calendar's entry page draws each of its fields in a form of its own, grouped
      // under the page's headings, so its fields are compared in the order the builder builds
      // them. The page is built for the card's layouts, so it holds what any of them applies.
      const editor = await mount(config);
      const entityForms = formsOf(editor, entry());
      expect(entityForms.length).toBeGreaterThan(0);
      expect(entityForms).toEqual(formsOf(editor, entry(0)));
      // Less its profile's own settings, which its profile's page edits (DESIGN §8).
      const across = expectedAcross(raw, entryViews(config, view)).filter(
        (field) => !PROFILE_FIELDS.has(field.key),
      );
      expect(across.length).toBeGreaterThanOrEqual(
        expected.filter((field) => !PROFILE_FIELDS.has(field.key)).length,
      );
      const order = across.map((field) => field.key);
      reconcile(
        entityForms
          .flatMap((form) => fields(form.schema))
          .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)),
        across,
      );
    }
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  it('uses a calendar-specific verdict and keeps a derived control if any key is relevant', () => {
    vi.spyOn(ViewConfig, 'entityScopeFor').mockImplementation((key) =>
      key === 'split_multiday_events'
        ? new Set(['grid'])
        : key === 'label_type'
          ? new Set(['list'])
          : undefined,
    );
    const raw = [text('split_multiday_events'), text('label_type')];
    expect(fields(Filter.withholdInertFields(raw, 'grid', 'entity')).map((f) => f.key)).toEqual([
      'split_multiday_events',
      'label_type',
    ]);
    expect(fields(Filter.withholdInertFields(raw, 'column', 'entity')).map((f) => f.key)).toEqual([
      'label_type',
    ]);
    expect(fields(Filter.withholdInertFields(raw, 'grid')).map((f) => f.key)).toEqual([
      'label_type',
    ]);
  });
});

describe('withholding is not a search filter or a config edit', () => {
  // Starting Layout has one choice for both of Agenda's views.
  const starts = ViewConfig.VIEWS.filter((view) => view !== 'column');
  const transitions = ViewConfig.VIEWS.flatMap((from) =>
    starts
      .filter((to) => from !== to && !(isAgendaView(from) && isAgendaView(to)))
      .map((to) => ({ from, to })),
  );

  it.each(transitions)('reconciles the actual $from -> $to view change', async ({ from, to }) => {
    expect(transitions).toHaveLength(ViewConfig.VIEWS.length * starts.length - 4);
    const config = configFor(from);
    const editor = await mount(config);
    const seen: Types.Config[] = [];
    editor.addEventListener('config-changed', (event) => {
      seen.push(
        buildConfig(
          pagesOf((event as CustomEvent<{ config: Record<string, unknown> }>).detail.config)!,
        ),
      );
    });
    const before = PANELS.flatMap((panel) => panel.build(context(config)));
    const drawnBefore = drawable(expectedFields(before, from), config, from);
    reconcile(drawnInBuiltOrder(editor, drawnBefore), drawnBefore);

    // No layout is chosen by itself any more: the pages follow the start.
    forgetLayout(editor);
    await changeField(editor, 'card:starting_layout', to === 'list' ? 'agenda' : to);
    await goOverview(editor);
    expect(seen).toHaveLength(1);
    expect(seen[0].view).toBe(to);
    if (isAgendaView(to)) await editLayout(editor, to);
    const after = PANELS.flatMap((panel) => panel.build(context(seen[0])));
    const drawnAfter = drawable(expectedFields(after, to), seen[0], to);
    reconcile(drawnInBuiltOrder(editor, drawnAfter), drawnAfter);
  });

  it('cannot be bypassed by page, heading or field searches', async () => {
    const config = configFor('grid');
    const editor = await mount(config);
    expect(formsOf(editor, CARD).length).toBeGreaterThan(1);
    // What applies to Grid, read off the built schemas rather than off the editor.
    const cardKeys = expectedFields(
      PANELS.flatMap((panel) => panel.build(context(config))),
      'grid',
    ).map((field) => field.key);
    // A calendar's page holds what any of the card's layouts applies: Grid, and List, which a
    // Grid card falls back to on a narrow screen.
    const calendarViews = entryViews(config, 'grid');
    expect(calendarViews).toEqual(['list', 'grid']);
    const calendarKeys = expectedAcross(buildEntitySchema(context(config)), calendarViews).map(
      (field) => field.key,
    );

    let total = 0;
    for (const criteria of [
      { search: '' },
      { search: 'Which Events' },
      { search: 'which' },
      { search: 'compact' },
      { search: 'Multi-Day Events' },
      { search: 'empty_day_text' },
      { search: 'Anna' },
    ]) {
      await changeFields(editor, { 'filter:search': criteria.search });
      if (criteria.search === '') {
        const calendars = formsOf(editor, entry());
        for (const form of [...formsOf(editor, CARD), ...calendars]) {
          // Whole Card's pages draw in the shared scope, saying where a field does not apply.
          const actual = fields(form.schema).filter(
            (field) => calendars.includes(form) || !WHOLE_CARD_FIELDS.has(field.key),
          );
          reconcile(
            actual,
            (calendars.includes(form)
              ? expectedAcross(form.schema, calendarViews)
              : expectedFields(form.schema, 'grid')
            ).filter((field) => calendars.includes(form) || !WHOLE_CARD_FIELDS.has(field.key)),
          );
        }
        continue;
      }
      // A query lists rows: none of them a field Grid withholds, unless tagged as another
      // layout's or as waiting on another setting, which it may only open, never edit here.
      // Pages, Home Assistant's tabs, the calendar list and Split This Calendar are not fields, and
      // a profile's page and its own settings belong to no layout (backlog item 821).
      const rows = resultRows(editor);
      const onlyIn = rows.filter(({ tag }) => tag?.startsWith('Only in '));
      expect(
        onlyIn
          .filter(({ id, tag }) => !id.startsWith('calendar:') && tag!.includes('Grid'))
          .map(({ id }) => id),
        criteria.search,
      ).toEqual([]);
      // A calendar's option tagged with its layouts is one its page draws: some of the card's
      // layouts apply it, and the tag says which. One only Month applies, which this card never
      // shows, opens the page with Month added (`editor-search-jump.test.ts`).
      expect(
        onlyIn
          .filter(({ id, tag }) => id.startsWith('calendar:') && tag !== 'Only in Month')
          .filter(({ id }) => !calendarKeys.includes(id.slice(id.indexOf(':') + 1)))
          .map(({ id }) => id),
        criteria.search,
      ).toEqual([]);
      const listed = rows
        .filter(
          ({ id, tag }) =>
            tag === undefined &&
            !/^(page|ha|overview|profile(-[a-z_]+)?):|^calendar:(split|rules)$/.test(id),
        )
        .map(({ id }) => ({
          key: id.slice(id.indexOf(':') + 1),
          calendar: id.startsWith('calendar:'),
        }));
      total += listed.length;
      expect(
        listed.filter(({ key, calendar }) => !(calendar ? calendarKeys : cardKeys).includes(key)),
        criteria.search,
      ).toEqual([]);
      if (criteria.search === 'which') {
        expect(listed.map(({ key }) => key)).toContain('show_empty_days');
      }
    }
    // The denominators: rows were listed, and Grid does withhold fields the panels build, so
    // "none of them withheld" can fail.
    expect(total).toBeGreaterThan(10);
    const built = PANELS.flatMap((panel) =>
      fields(panel.build(context(config))).map((field) => field.key),
    );
    expect(built.filter((key) => !cardKeys.includes(key)).length).toBeGreaterThan(0);
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);

  it('preserves hidden root, calendar, and block values through edits and a view round trip', async () => {
    // Split because the v5 migration relocates list-only keys into `list:` on save, on a
    // grid card as much as a list one — they are inert outside list either way. The
    // empty-day pair is scoped `column,list`, so it is not list-only and stays at root.
    const hiddenRoot = {
      empty_day_text: 'No plans',
      empty_day_color: '#607d8b',
    };
    const hiddenList = {
      compact_days_to_show: 2,
      compact_events_to_show: 3,
      compact_events_complete_days: true,
    };
    const config = buildConfig({
      ...configFor('grid'),
      ...hiddenRoot,
      ...hiddenList,
      // Grid alone, with no narrow fallback to List, so List's calendar options stay hidden too.
      time_grid: {
        split_multiday_events: true,
        empty_day_text: 'Grid placeholder',
        min_days_fallback: 'cramp',
      },
    });
    const editor = await mount(config, false);
    const seen: Record<string, unknown>[] = [];
    editor.addEventListener('config-changed', (event) => {
      seen.push(
        pagesOf((event as CustomEvent<{ config: Record<string, unknown> }>).detail.config)!,
      );
    });

    expect(
      formsOf(editor, CARD)
        .flatMap((form) => fields(form.schema))
        .map((f) => f.key),
    ).not.toContain('empty_day_color');
    expect(
      formsOf(editor, entry())
        .flatMap((form) => fields(form.schema))
        .map((f) => f.key),
    ).not.toContain('split_multiday_events');

    await changeField(editor, 'content:days_to_show', 7);
    await changeField(editor, 'calendar:label', 'Ben', entry(0));
    await changeField(editor, 'card:starting_layout', 'agenda');
    await goOverview(editor);
    expect(valueOf(editor, 'content:empty_day_color')).toBe('#607d8b');
    await changeField(editor, 'card:starting_layout', 'grid');

    expect(seen).toHaveLength(4);
    for (const saved of seen) {
      expect(saved).toMatchObject(hiddenRoot);
      expect(saved.list).toMatchObject(hiddenList);
      expect(saved.time_grid).toMatchObject({
        split_multiday_events: true,
        empty_day_text: 'Grid placeholder',
      });
      expect(storedEntries(saved)).toEqual([
        expect.objectContaining({ compact_events_to_show: 2, split_multiday_events: false }),
      ]);
    }
    // Edited in the Grid workspace, so the count belongs to the grid's block.
    expect(seen[3].time_grid).toMatchObject({ days_to_show: 7 });
    expect(storedEntries(seen[3])).toEqual([expect.objectContaining({ label: 'Ben' })]);
    expect(
      formsOf(editor, CARD)
        .flatMap((form) => fields(form.schema))
        .map((f) => f.key),
    ).not.toContain('empty_day_color');
    // Over a second in a full local run; the limit is set for CI's slower runner under load
    // rather than for a hang.
  }, 30_000);
});

describe('empty-day reachability is reconciled across the config partition', () => {
  const families = ViewConfig.VIEWS.map((view) => {
    const keys = (show: boolean) => {
      const config = buildConfig({
        ...configFor(view),
        show_empty_days: show,
        column: { show_empty_days: show },
        time_grid: { show_empty_days: show },
      });
      return PANELS.flatMap((panel) => fields(panel.build(context(config)))).map((f) => f.key);
    };
    const off = keys(false);
    return keys(true)
      .filter((key) => !off.includes(key))
      .sort();
  });
  const family = families[0];
  const unscoped = family.filter(
    (key) => !Object.prototype.hasOwnProperty.call(ViewConfig.VIEW_SCOPE, key),
  );
  const wrongScope = family.filter(
    (key) =>
      ViewConfig.VIEW_SCOPE[key] !== undefined &&
      [...ViewConfig.VIEW_SCOPE[key]].sort().join(',') !== 'column,list',
  );
  const overrideKeys = new Set<string>(ViewConfig.COLUMN_OVERRIDE_KEYS);
  const routable = family.filter((key) => overrideKeys.has(key));

  it(`reconciles ${family.length} derived controls: ${routable.length} routable, ${
    family.length - routable.length
  } card-level, ${unscoped.length} unscoped, ${wrongScope.length} incorrect scopes`, () => {
    expect(family.length).toBeGreaterThan(0);
    expect(family).toEqual(expect.arrayContaining(['empty_day_text', 'empty_day_color']));
    for (const keys of families) expect(keys).toEqual(family);
    // Was `toBeLessThan(family.length)`, which pinned the split rather than the rule: the
    // family is exactly `empty_day_text` and `empty_day_color`, and only the first was in
    // `COLUMN_OVERRIDE_KEYS`, so "fewer routable than derived" was a restatement of the
    // asymmetry. Both are routable as of v5.0.0 — the whole family the placeholder row
    // derives is reachable from the Column workspace, which is the property worth pinning.
    expect(routable).toEqual(family);
    expect({ unscoped, wrongScope }).toEqual({ unscoped: [], wrongScope: [] });
  });

  it('backs those verdicts with real placeholder rows in list and column, but not grid', () => {
    for (const view of ViewConfig.VIEWS) {
      // Month draws every day of its six weeks whatever their events, so it offers neither the
      // switch nor the placeholder it would fill.
      if (!ViewConfig.appliesToView('show_empty_days', view)) {
        const month = buildConfig({ view, entities: ['calendar.anna'], show_empty_days: true });
        const raw = PANELS.flatMap((panel) => panel.build(context(month)));
        const offered = fields(Filter.withholdInertFields(raw, view)).map((field) => field.key);
        expect(offered, view).not.toContain('show_empty_days');
        expect(offered, view).not.toContain('empty_day_text');
        expect(offered, view).not.toContain('empty_day_color');
        continue;
      }
      const config = buildConfig({
        view,
        entities: ['calendar.anna'],
        days_to_show: 3,
        show_empty_days: true,
        empty_day_text: 'No plans',
        empty_day_color: '#607d8b',
      });
      const days = EventUtils.groupEventsByDay([], config, false, 'en', view);
      expect(days).toHaveLength(3);
      expect(days.every((day) => day.events.some((event) => event._isEmptyDay))).toBe(true);
      const effective = ViewConfig.resolveEffectiveConfig(config, view);
      const renderer = {
        list: List.renderGroupedEvents,
        column: Column.renderColumnGroupedEvents,
        grid: Grid.renderGridGroupedEvents,
      }[view];
      const container = document.createElement('div');
      litRender(renderer(days, effective, 'en'), container);
      expect(container.querySelectorAll('.event').length).toBe(view === 'grid' ? 0 : 3);
      expect(container.textContent?.includes('No plans')).toBe(view !== 'grid');

      const raw = PANELS.flatMap((panel) => panel.build(context(config)));
      const offered = fields(Filter.withholdInertFields(raw, view)).map((field) => field.key);
      expect(offered).toContain('show_empty_days');
      expect(offered.includes('empty_day_text')).toBe(view !== 'grid');
      expect(offered.includes('empty_day_color')).toBe(view !== 'grid');

      if (view === 'grid') {
        expect(container.querySelectorAll('.grid-day-body')).toHaveLength(3);
        const realEvent: Types.CalendarEventData = {
          summary: 'Planning',
          start: { date: '2026-06-17' },
          end: { date: '2026-06-18' },
          _entityId: 'calendar.anna',
        };
        const realDays = EventUtils.groupEventsByDay([realEvent], config, false, 'en', view);
        const control = document.createElement('div');
        litRender(renderer(realDays, effective, 'en'), control);
        expect(control.querySelectorAll('.grid-banner')).toHaveLength(1);
        expect(control.textContent).toContain('Planning');

        // Generated placeholders have equal endpoints, so banner geometry rejects
        // them even if both _isEmptyDay guards are removed. A valid positive span
        // isolates the stamp from that independent rejection.
        const markedDays = realDays.map((day) => ({
          ...day,
          events: day.events.map((event) => ({ ...event, _isEmptyDay: true })),
        }));
        const marked = document.createElement('div');
        litRender(renderer(markedDays, effective, 'en'), marked);
        expect(marked.querySelectorAll('.grid-day-body')).toHaveLength(3);
        expect(marked.querySelectorAll('.grid-banner')).toHaveLength(0);
        expect(marked.textContent).not.toContain('Planning');
      }
    }
  });
});
