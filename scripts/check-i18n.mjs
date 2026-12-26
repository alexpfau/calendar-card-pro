#!/usr/bin/env node
/**
 * i18n integrity check for Calendar Card Pro.
 *
 * Validates language wiring, dayjs locale wiring, editor string coverage, editor
 * translation reachability and glossary-based translation checks.
 *
 *   node scripts/check-i18n.mjs            # errors are fatal, warnings are advisory
 *   node scripts/check-i18n.mjs --strict   # warnings are fatal too
 *
 * Source-shape checks use regexes and fail loudly when a pattern stops matching.
 */

import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BUILT_IN_CARD_LANGUAGES } from './compact-payloads.mjs';
import { CASELESS_LANGUAGES, GLOSSARY_TERMS, NOUN_CAPS_LANGUAGES } from './editor-glossary.mjs';
import { deriveEnGb } from './en-gb.mjs';
import { loadEditorModule } from './load-editor-schema.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANG_DIR = join(ROOT, 'src/translations/languages');
const TODO_DIR = join(ROOT, 'src/translations/todos');
const TODO_REGISTRY_TS = join(ROOT, 'src/translations/todos/registry.ts');
const EDITOR_T9N_DIR = join(ROOT, 'src/rendering/editor/translations');
const EDITOR_T9N_INDEX_TS = join(ROOT, 'src/rendering/editor/translations/index.ts');
const REGISTRY_TS = join(ROOT, 'src/translations/registry.ts');
const DAYJS_TS = join(ROOT, 'src/translations/dayjs.ts');
const PANELS_TS = join(ROOT, 'src/rendering/editor/panels.ts');
const PAGES_TS = join(ROOT, 'src/rendering/editor/pages.ts');
const GATES_TS = join(ROOT, 'src/rendering/editor/gates.ts');
const ACTIONS_TS = join(ROOT, 'src/rendering/editor/schemas/actions.ts');
const STRINGS_TS = join(ROOT, 'src/rendering/editor/strings.ts');
const GLOSSARY_SOURCE = 'scripts/editor-glossary.mjs';
const REFERENCE_LANG = 'en.json';

const STRICT = process.argv.includes('--strict');
const IN_CI = Boolean(process.env.GITHUB_ACTIONS);

const errors = [];
const warnings = [];
const notes = [];
const glossaryNotes = [];
const weekdayNotes = [];
const separatorNotes = [];
const error = (where, msg) => errors.push({ where, msg });
const warn = (where, msg) => warnings.push({ where, msg });

const read = (path) => readFileSync(path, 'utf-8');

/**
 * The editor's modules, bundled once per run.
 */
let editorModule;
const loadEditor = async () => (editorModule ??= await loadEditorModule(ROOT));

/**
 * Guard against a stale regex silently matching nothing.
 */
function assertFound(value, what, file) {
  const empty = value === null || value === undefined || value.length === 0;
  if (empty) {
    console.error(
      `\n  FATAL: could not find ${what} in ${basename(file)}.\n` +
        `  The file was probably refactored and scripts/check-i18n.mjs needs updating.\n` +
        `  Refusing to report a passing run over an empty set.\n`,
    );
    process.exit(2);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Extraction
// ---------------------------------------------------------------------------

/** Language JSON files on disk, keyed by the lowercased code (en-GB.json -> 'en-gb'). */
function readLanguageFiles() {
  const files = readdirSync(LANG_DIR).filter((f) => f.endsWith('.json'));
  assertFound(files, 'any language JSON files', LANG_DIR);

  const out = new Map();
  for (const file of files.sort()) {
    let data;
    try {
      data = JSON.parse(read(join(LANG_DIR, file)));
    } catch (err) {
      error(file, `is not valid JSON: ${err.message}`);
      continue;
    }
    out.set(basename(file, '.json').toLowerCase(), { file, data });
  }
  return out;
}

/** `import xTranslations from './languages/<file>.json'` plus the CARD_LANGUAGE_STRINGS map body. */
function readLocalizeWiring() {
  const src = read(REGISTRY_TS);

  const imports = new Map(); // identifier -> filename
  for (const m of src.matchAll(/import\s+(\w+)\s+from\s+'\.\/languages\/([^']+\.json)'/g)) {
    imports.set(m[1], m[2]);
  }
  assertFound([...imports.keys()], 'language JSON imports', REGISTRY_TS);

  const block = src.match(
    /export const CARD_LANGUAGE_STRINGS[^=]*=\s*\{([\s\S]*?)\n\}(?:\s+satisfies\s[^;]*)?;/,
  );
  assertFound(block, 'the CARD_LANGUAGE_STRINGS map', REGISTRY_TS);

  const entries = new Map(); // map key (as written) -> identifier
  for (const m of block[1].matchAll(/^\s*'?([A-Za-z][A-Za-z-]*)'?\s*:\s*(\w+)\s*,/gm)) {
    entries.set(m[1], m[2]);
  }
  assertFound([...entries.keys()], 'entries in the CARD_LANGUAGE_STRINGS map', REGISTRY_TS);

  return { imports, entries };
}

/** dayjs locale imports, the supportedLocales array, mapLocale's special cases and DAYJS_LOCALE_NAMES. */
function readDayjsWiring() {
  const src = read(DAYJS_TS);

  const imports = new Set([...src.matchAll(/import\s+'dayjs\/locale\/([^']+)'/g)].map((m) => m[1]));
  assertFound([...imports], 'dayjs locale imports', DAYJS_TS);

  const block = src.match(/const supportedLocales\s*=\s*\[([\s\S]*?)\];/);
  assertFound(block, 'the supportedLocales array', DAYJS_TS);

  const supported = new Set([...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  assertFound([...supported], 'entries in supportedLocales', DAYJS_TS);

  // mapLocale() special-cases locales that keep their second subtag (zh-cn, zh-tw, sr-latn).
  // Read them from the source rather than hardcoding, so this script tracks mapLocale
  // instead of drifting into a second, stale source of truth.
  const fn = src.match(/function mapLocale\([\s\S]*?\n\}/);
  assertFound(fn, 'the mapLocale function', DAYJS_TS);
  const specialCased = new Set(
    [...fn[0].matchAll(/lowerLocale\s*===\s*'([^']+)'/g)].map((m) => m[1]),
  );
  assertFound([...specialCased], "mapLocale's special-cased locales", DAYJS_TS);

  // Day.js knows some language tags by another name: its `sr` is Latin and its Cyrillic is
  // `sr-cyrl`. Read the table from the source for the same reason as the special cases. It
  // may legitimately be absent, so a missing table is an empty one; a table that is present
  // but yields no entries is an extraction failure.
  const dayjsNames = new Map();
  const table = src.match(/const DAYJS_LOCALE_NAMES[^=]*=\s*\{([\s\S]*?)\};/);
  if (table) {
    for (const m of table[1].matchAll(/'?([a-z][a-z-]*)'?\s*:\s*'([^']+)'/g)) {
      dayjsNames.set(m[1], m[2]);
    }
    assertFound([...dayjsNames.keys()], 'entries in DAYJS_LOCALE_NAMES', DAYJS_TS);
  }

  return { imports, supported, specialCased, dayjsNames };
}

/** Replicates mapLocale() from dayjs.ts: keep special cases whole, else take the base code. */
function mapLocale(locale, specialCased) {
  const lower = locale.toLowerCase();
  return specialCased.has(lower) ? lower : lower.split('-')[0];
}

/** Replicates getRelativeTimeString()'s lookup: the name Day.js knows a mapped tag by. */
function dayjsName(tag, dayjsNames) {
  return dayjsNames.get(tag) ?? tag;
}

/**
 * Editor string keys the schemas reference, and the panels' own.
 *
 * The schema is the field registry, so panels are built and walked instead of parsed from
 * source. Each node has both group-qualified and bare label candidates.
 */
export async function readEditorSchemaKeys() {
  const editor = await loadEditor();
  const {
    PANELS,
    walkSchema,
    panelSubforms,
    chassisSubforms,
    CHASSIS_STRINGS,
    EDITOR_STRINGS,
    VIEW_SCOPE,
    ENTITY_VIEW_SCOPE,
  } = editor;

  assertFound(PANELS, 'any registered editor panels', PANELS_TS);
  assertFound(Object.keys(EDITOR_STRINGS), 'any editor strings', STRINGS_TS);

  /** Label keys, each as the pair of candidates `computeLabel` would try. */
  const labels = new Map();
  /** Title keys for collapsible groups, which resolve their own headings. */
  const titles = new Set();
  /** Every key a `.helper` string could actually be looked up under. */
  const helpers = new Set();
  /** Every key an `.aliases` string could be looked up under: a field's, never a group's. */
  const aliasKeys = new Set();
  /** Every key that is legitimately the root of a table entry. */
  const roots = new Set();

  /**
   * Records the keys one schema will look up.
   *
   * @param schema - Schema to walk
   * @param path - Label path it is rendered under
   * @param bareHelper - Whether an unqualified `.helper` can be reached from it
   * @param searched - Whether the editor's search reads it: the panels and their forms are
   *   searched, the controls around them (the view picker, the filter bar, Quick Setup) are not
   */
  const collect = (schema, path, bareHelper, searched = true) => {
    for (const { node, path: nodePath } of walkSchema(schema, path)) {
      // A grid is layout, not a label scope.
      if (node.type === 'grid' || !node.name) continue;

      // Mirrors `computeAliases`: the key the label resolves under, then the bare name. Only a
      // field the search reads is found by its own words; a group, a sub-heading or a control
      // outside the panels never is.
      if (searched && 'selector' in node) {
        aliasKeys.add(node.titleKey ?? [...nodePath, node.name].join('.'));
        aliasKeys.add(node.name);
      }

      // A group uses `titleKey` for its heading and helper.
      if (node.titleKey !== undefined) {
        titles.add(node.titleKey);
        helpers.add(node.titleKey);
        roots.add(node.titleKey);
        roots.add(node.name);
        continue;
      }

      const qualified = [...nodePath, node.name].join('.');
      labels.set(qualified, node.name);
      helpers.add(qualified);
      roots.add(qualified);
      roots.add(node.name);

      // Hand-rendered sub-forms resolve helpers by qualified key only.
      if (bareHelper) helpers.add(node.name);
    }
  };

  // A builder's own drawing may name strings beyond its fields' keys (the width table, the
  // toolbar buttons' words). Its title is not among them: titles are the page registry's.
  for (const panel of PANELS) {
    for (const prefix of panel.strings ?? []) roots.add(prefix);
  }

  // The chassis declares schema and text outside the panels: as a card without lists draws it,
  // and as a card with lists does, whose lists' pages it declares too (`subforms.ts`).
  for (const config of [undefined, editor.freshTodoConfig('mixed')]) {
    for (const subform of chassisSubforms('en', config)) {
      collect(subform.schema, subform.path, true, false);
    }
  }
  for (const prefix of CHASSIS_STRINGS) roots.add(prefix);

  // The page registry names strings of its own, and a string is used by being named there.
  const registry = readRegistryKeys(editor);
  for (const key of registry.titles.keys()) {
    titles.add(key);
    roots.add(key);
  }
  for (const key of registry.named.keys()) roots.add(key);
  for (const key of registry.helpers) helpers.add(key);

  // Search reads a page's words on its title key (`search.ts` › `pageRow`) and a job of Home
  // Assistant's tabs on its name's key (`search.ts` › `HA_TAB_KEYS`), and no other heading's.
  for (const page of editor.PAGES) aliasKeys.add(page.titleKey);
  for (const key of editor.HA_TAB_KEYS) aliasKeys.add(key);
  // And a profile's own settings' on the keys its rows name (`search.ts` › `PROFILE_SETTINGS`),
  // which no schema draws.
  for (const key of editor.PROFILE_ALIAS_KEYS) aliasKeys.add(key);
  // And the Starting Layout block's on its field's own key (`search.ts` › `startingLayoutRow`),
  // although that field is the chassis's, and a to-do list's page's on its own (`search.ts` ›
  // `listPageRow`).
  aliasKeys.add(editor.STARTING_LAYOUT_BLOCK.titleKey);
  aliasKeys.add(editor.TODO_LIST_PAGE.titleKey);

  for (const ctx of probeContexts(editor, 'en')) {
    for (const panel of PANELS) {
      collect(panel.build(ctx), [], true);

      // Hand-rendered panel subforms still expose schema to reconcile.
      for (const subform of panelSubforms(panel, ctx)) {
        collect(subform.schema, subform.path, false);
      }
    }
  }

  return {
    labels,
    titles,
    helpers,
    aliasKeys,
    roots,
    registry,
    strings: EDITOR_STRINGS,
    // Both scope tables make the same promise on different surfaces, but a key may
    // legitimately appear in both with DIFFERENT scopes — `entityScopeFor` is
    // `ENTITY_VIEW_SCOPE[key] ?? VIEW_SCOPE[key]`, not a merge, so the per-calendar
    // control and the card-level one can be inert in different views and need different
    // notes. Spreading one over the other would drop a differing scope and orphan
    // its string. Keep pairs so both declarations remain covered, even while the
    // per-calendar table has no exceptions to the card-level scopes.
    viewScopeEntries: [...Object.entries(VIEW_SCOPE), ...Object.entries(ENTITY_VIEW_SCOPE)],
  };
}

/**
 * The language the option scan resolves under. Never a real language.
 *
 * Registering it mutates a module the rest of this file shares, so it is removed again in
 * a `finally`. It goes into `EDITOR_HELD_STRINGS`, the table `lookup` reads, which holds every
 * language here (`load-editor-schema.mjs`). That is insurance rather than a live guard, and the
 * difference is worth stating because the obvious justification is false:
 * `checkEditorTranslations` reconciles the `EDITOR_LANGUAGE_STRINGS` entries it parses out of
 * the **index module's source**, not the keys of the runtime object, so a leaked entry is
 * invisible to it — planted and measured at 0 errors. Nothing today reads that object's key set, and nothing today
 * resolves a string after this scan that could see the extra language. Both of those are
 * facts about the current file rather than guarantees, which is exactly why the scan puts
 * the module back the way it found it.
 */
const OPTION_KEY_ECHO_LANGUAGE = 'zz-option-key-echo';

/** Escapes a literal for use inside a regular expression. */
function escapeForRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Every option-label key the editor's dropdowns actually look up.
 *
 * 🚨 An option list is a table, and the assertions covering these dropdowns read them by
 * walking them — the failure this repository has already paid for four times. Remove an
 * entry and the walk runs one fewer time, so nothing counts and nothing notices. Measured
 * rather than argued: of the 15 card-wide option tables, **9 lose an entry with the whole
 * suite green**, among them `time_format` losing `12` and `start_date_mode` losing
 * `offset` — a documented setting gone from the editor while its control, its helper text
 * and its translations all stay put.
 *
 * The key is taken from the editor rather than reconstructed from a node name.
 * Labels may use the node's own name (`view.option.list.label`), its group-qualified
 * name (`column.min_days_fallback.option.list.label`), or a per-calendar prefix
 * (`entity.show_time.option.inherit.label`). A schema helper can choose its label key
 * independently of the stored name, so the actual lookup is the source of truth.
 *
 * So the schema is built under a language that echoes every key back instead of resolving
 * it. Each option's `label` is then literally the key the editor asked for, derived by the
 * editor's own code. That also settles the subset problem a per-control comparison runs
 * into — card-wide `event_type` deliberately offers no `inherit`, where the per-calendar
 * one does — because the two resolve through *different* keys, `event_type.option.*` and
 * `entity.event_type.option.*`, so there is nothing to except.
 *
 * @returns The keys asked for, each with the nodes that asked, and any option whose label
 *   did not come from the string table at all
 */
async function readEditorOptionKeys() {
  const editor = await loadEditor();
  const { PANELS, walkSchema, panelSubforms, chassisSubforms, EDITOR_HELD_STRINGS } = editor;
  const { LABELED_ACTIONS, cardActionLabelKey } = editor;

  assertFound(PANELS, 'any registered editor panels', PANELS_TS);
  assertFound(LABELED_ACTIONS, 'any card-specific actions', ACTIONS_TS);

  /** Option-label key -> the qualified node names that looked it up. */
  const asked = new Map();
  /**
   * Options whose label is not an option-label key, so nothing can reconcile them.
   *
   * Keyed rather than listed, because every panel is built once per probe configuration
   * and the same option would otherwise be reported dozens of times over.
   */
  const unresolved = new Map();

  const collect = (schema, path) => {
    for (const { node, path: nodePath } of walkSchema(schema, path)) {
      if (!node.name || !('selector' in node) || !node.selector) continue;

      const where = [...nodePath, node.name].join('.');

      // Home Assistant's action dropdown is not a `select`, and its option list is not
      // labeled from our table — except for the actions this card adds, which HA has no
      // string for and would render as a raw key. Those are ours to name, so they
      // reconcile here like any other option: drop one from the schema and its string is
      // orphaned, add one without a string and the lookup fails.
      const uiAction = node.selector.ui_action;
      if (uiAction && Array.isArray(uiAction.actions)) {
        for (const action of uiAction.actions) {
          if (!LABELED_ACTIONS.includes(action)) continue;
          const key = cardActionLabelKey(action);
          const nodes = asked.get(key) ?? new Set();
          nodes.add(where);
          asked.set(key, nodes);
        }
      }

      const select = node.selector.select;
      if (!select || !Array.isArray(select.options)) continue;

      for (const option of select.options) {
        const value = typeof option === 'string' ? option : option.value;
        const label = typeof option === 'string' ? '' : String(option.label ?? '');
        const shape = new RegExp(`^.+\\.option\\.${escapeForRegExp(String(value))}\\.label$`);

        if (!shape.test(label)) {
          unresolved.set(`${where}\u0000${value}\u0000${label}`, {
            where,
            value: String(value),
            label,
          });
          continue;
        }

        const nodes = asked.get(label) ?? new Set();
        nodes.add(where);
        asked.set(label, nodes);
      }
    }
  };

  EDITOR_HELD_STRINGS[OPTION_KEY_ECHO_LANGUAGE] = new Proxy(
    {},
    { get: (_target, key) => (typeof key === 'string' ? key : undefined) },
  );

  try {
    // The chassis as a card without lists draws it, and as a card with to-do lists and a calendar
    // does, whose Layouts block offers To-dos as well (`subforms.ts` › `chassisSchemas`).
    for (const config of [undefined, editor.freshTodoConfig('mixed')]) {
      for (const subform of chassisSubforms(OPTION_KEY_ECHO_LANGUAGE, config)) {
        collect(subform.schema, subform.path);
      }
    }

    for (const ctx of probeContexts(editor, OPTION_KEY_ECHO_LANGUAGE)) {
      for (const panel of PANELS) {
        collect(panel.build(ctx), []);
        for (const subform of panelSubforms(panel, ctx)) collect(subform.schema, subform.path);
      }
    }
  } finally {
    delete EDITOR_HELD_STRINGS[OPTION_KEY_ECHO_LANGUAGE];
  }

  return { asked, unresolved };
}

/**
 * A probe variant drawing weather in every layout from one entity: the same presentation in
 * List, Columns and Grid, and Month's own, which offers no date header.
 *
 * @param weather - The presentation for List, Columns and Grid
 * @param month - Month's presentation
 * @returns The variant
 */
function weatherInEveryLayout(weather, month) {
  return {
    weather_entity: 'weather.home',
    list: { weather },
    column: { weather },
    time_grid: { weather },
    month: { weather: month },
  };
}

/**
 * Configurations chosen to open every conditional branch in every panel.
 *
 * Defaults alone hide conditional fields, so booleans and view-derived modes are swept.
 *
 * @param defaults - The card's default configuration
 * @param views - Every view the card can render
 * @returns Configurations to build each panel against
 */
function probeConfigs(defaults, views) {
  const booleans = Object.entries(defaults)
    .filter(([, value]) => typeof value === 'boolean')
    .map(([key]) => key);

  const allOn = Object.fromEntries(booleans.map((key) => [key, true]));
  const allOff = Object.fromEntries(booleans.map((key) => [key, false]));

  const variants = [
    {},
    allOn,
    allOff,
    // Card Height's two values, and the events area's own pair, which the Layout panel builds
    // only on a card that holds one.
    { card_height: '300px' },
    { card_max_height: '300px' },
    { height: '300px', max_height: '300px' },
    // When Too Narrow's Custom, which alone builds Below That, in both layouts that offer it.
    {
      column: { min_days_fallback: 'cramp', min_days_to_show: 2 },
      time_grid: { min_days_fallback: 'cramp', min_days_to_show: 2 },
    },
    { start_date: '2026-01-01' },
    { start_date: 'today+7' },
    { language: 'de' },
    { time_24h: true },
    { show_week_numbers: 'iso' },
    { remove_location_country: true },
    { remove_location_country: 'Germany' },
    { today_indicator: 'pulse' },
    { today_indicator: 'mdi:star' },
    { today_indicator: '⭐' },
    // The compact event limit is a number with no default, so no boolean sweep reaches
    // it, and the modifier it reveals would be invisible to this check without it.
    { compact_events_to_show: 3 },
    // Same shape, and it bit for the same reason: the all-day badge defaults to 'off', so
    // nothing in the sweep above turns it on, and the treatment select it reveals is only
    // built when it is on. Without these two the checker reports every allday_badge_style
    // string as unreferenced -- correctly, from what it can see. Both positions are listed
    // because they are separate branches, and a variant that exercised only one would leave
    // the other's option labels unchecked.
    { allday_badge: 'time' },
    { allday_badge: 'title' },
    // Two gates deep, which is why it needs a variant of its own rather than riding on the
    // two above. The badge's color picker is only built when the badge is ON *and* its
    // color is a custom one, so no variant that sets a single key can reach it, and without
    // this the checker reports `allday_badge_color` as referenced by no panel -- correctly,
    // from what it can see. Any color will do; the mode is read off the value's shape.
    { allday_badge: 'time', allday_badge_color: '#b5651d' },
    // An action object, so no boolean sweep reaches it either. The two `allow_event_*`
    // switches are built only while an event tap opens the event dialog, and without this
    // the checker reports both, and their helpers, as referenced by no panel.
    { event_tap_action: { action: 'details' } },
    // A tap of the card's own, which adds a choice to the day's.
    { tap_action: { action: 'overlay' } },
    // A nested block, so the boolean sweep never reaches it. The toolbar's controls are
    // built only while the toolbar itself is shown, and without this the checker reports
    // their strings and helpers as referenced by no panel.
    { toolbar: { ...defaults.toolbar, show: true } },
    // A narrow card's modes, which only the layout picked for it brings.
    { narrow: { view: 'grid' } },
    { narrow: { view: 'month' } },
    // Weather is drawn per layout, from blocks no sweep reaches: the position opens the date
    // and event groups, and each UV switch its threshold.
    weatherInEveryLayout({ position: 'both' }, { position: 'event' }),
    weatherInEveryLayout(
      { position: 'both', date: { show_uv_index: true }, event: { show_uv_index: true } },
      { position: 'event', event: { show_uv_index: true } },
    ),
  ];

  const configs = [];
  for (const view of views) {
    for (const variant of variants) {
      configs.push({ ...defaults, view, ...variant });
    }
  }
  return configs;
}

/**
 * The schema contexts every panel is built in: each probe configuration as the card displays
 * it, then every state of the gate corpus as the editor builds it, in the workspace its gates
 * were opened in.
 *
 * The corpus opens each gate the way a user would, through routing, so a field two or three
 * conditions deep (a UV threshold under its entity, position and switch) or one a layout
 * defaults differently (Grid's location fields) is reconciled like any other. A single-key
 * variant above cannot reach either.
 *
 * @param editor - The bundled editor modules
 * @param language - Language the nodes are built in
 * @returns Contexts to build each panel in
 */
function probeContexts(editor, language) {
  const { DEFAULT_CONFIG, VIEWS, corpus, schemaCtx } = editor;
  const states = corpus();
  assertFound(states, 'any gate corpus states', GATES_TS);

  return [
    ...probeConfigs(DEFAULT_CONFIG, VIEWS).map((config) => ({
      view: config.view,
      config,
      language,
    })),
    ...states.map((state) => schemaCtx(state.config, state.workspace, language)),
  ];
}

/**
 * Key prefixes the page registry and the gate table own: a key under one is used only if one of
 * them names it.
 */
const REGISTRY_PREFIXES = ['page.', 'heading.', 'family.', 'gate.needs.', 'gate.when.'];

/**
 * The string keys the page registry and the gate table name, each with where.
 *
 * Titles are page titles, headings (per layout too) and family titles; they must exist, as a
 * panel title must. The rest are notes, helper lines and the phrases a gate or one of its
 * conditions is named by. A helper line is looked up by its own key, so only its base is
 * registered as a helper root.
 *
 * A page's search words sit on its title key, `<title key>.aliases`, which names them where they
 * exist. Words filed under any other page key, `page.weather.aliases` where Weather's title is
 * `panel.weather`, fail twice: as a page-registry key nothing names, and as an alias search never
 * reads (`checkEditorStrings`).
 *
 * @param editor - The bundled editor modules
 * @returns Titles and other named keys, each with where it is named, and helper bases
 */
function readRegistryKeys(editor) {
  const { PAGES, ENTRY_GROUPS, FAMILIES, CALENDARS_BLOCK, GATES, ENTRY_GATES, KIND_GATES } = editor;
  const { TODO_LIST_GROUPS } = editor;
  assertFound(PAGES, 'any pages in the page registry', PAGES_TS);
  assertFound(ENTRY_GROUPS, 'any calendar entry groups in the page registry', PAGES_TS);
  assertFound(TODO_LIST_GROUPS, 'any to-do list groups in the page registry', PAGES_TS);
  assertFound(CALENDARS_BLOCK, 'the Calendars block in the page registry', PAGES_TS);

  const titles = new Map();
  const named = new Map();
  const helpers = new Set();
  const name = (map, key, where) => {
    if (key !== undefined && !map.has(key)) map.set(key, where);
  };
  const helper = (key, where) => {
    if (key === undefined) return;
    name(named, key, where);
    if (key.endsWith('.helper')) helpers.add(key.slice(0, -'.helper'.length));
  };
  const heading = (def, where) => {
    name(titles, def.key, where);
    for (const [view, key] of Object.entries(def.keyByView ?? {})) {
      name(titles, key, `${where}, in ${view}`);
    }
    helper(def.helperKey, `${where}, its helper line`);
    for (const [view, key] of Object.entries(def.helperKeyByView ?? {})) {
      name(named, key, `${where}, its helper line in ${view}`);
    }
    name(named, def.crossLink?.textKey, `${where}, its cross-link`);
    name(named, def.pointer?.textKey, `${where}, its pointer`);
    name(named, def.layoutLinks?.textKey, `${where}, its layout links`);
  };

  name(titles, CALENDARS_BLOCK.titleKey, 'the Calendars block');
  for (const page of PAGES) {
    name(titles, page.titleKey, `page ${page.id}`);
    if (`${page.titleKey}.aliases` in editor.EDITOR_STRINGS) {
      name(named, `${page.titleKey}.aliases`, `page ${page.id}, its search words`);
    }
    name(named, page.noteKey, `page ${page.id}, its note`);
    for (const [view, key] of Object.entries(page.noteKeyByView ?? {})) {
      name(named, key, `page ${page.id}, its note in ${view}`);
    }
    name(named, page.descriptionKey, `page ${page.id}, its row's description`);
    page.headings.forEach((def, index) => heading(def, `page ${page.id}, heading ${index}`));
  }
  ENTRY_GROUPS.forEach((def, index) => heading(def, `calendar entry group ${index}`));
  TODO_LIST_GROUPS.forEach((def, index) => heading(def, `to-do list group ${index}`));
  for (const [id, family] of Object.entries(FAMILIES)) {
    name(titles, family.titleKey, `family ${id}`);
    helper(family.helperKey, `family ${id}, its helper`);
  }
  // The kind of card opens a gate of its own too, a card with to-do lists and no calendar.
  for (const [id, gate] of [
    ...Object.entries(GATES),
    ...Object.entries(ENTRY_GATES),
    ...Object.entries(KIND_GATES),
  ]) {
    name(named, gate.needsKey, `gate ${id}`);
    name(named, gate.whenKey, `gate ${id}`);
    for (const prereq of [...gate.requires, ...(gate.anyOf ?? []).flat()]) {
      name(named, prereq.needsKey, `gate ${id}, its condition on ${prereq.field}`);
      // A gate line's clause: the condition's own, else its gate's, else a switch's
      // `gate.when.on` (`gates.ts` › `whenKeyOf`), so the switch template is named while any
      // condition falls to it.
      if (gate.kind === 'gate') {
        name(named, editor.whenKeyOf(gate, prereq), `gate ${id}, its condition on ${prereq.field}`);
      }
    }
  }

  return { titles, named, helpers };
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/**
 * The to-do strings (`src/translations/todos/`, spec §19.5), which only `todos.js` carries: the
 * same files as the card's languages, regional casing included, each imported and registered by
 * `src/translations/todos/registry.ts`; each holding exactly the keys of `en.json`, of the same shape, with the
 * same placeholders; and no to-do key on the eager path in `languages/*.json`, `viewTodos` alone
 * excepted, which the switcher draws before `todos.js` arrives.
 *
 * A plural set is an object keyed by CLDR category: `other` always, as the fallback, and every
 * other category the language reaches for counts 0 to 999 under `Intl.PluralRules`, and none it
 * never reaches.
 *
 * @param {Map<string, {file: string, data: Record<string, unknown>}>} languages - The card's
 * @param {{dir?: string, wiring?: string, fail?: Function}} where - Where to read and report, for a
 *   test
 * @returns {number} The to-do keys checked
 */
export function checkTodoStrings(
  languages,
  { dir = TODO_DIR, wiring = read(TODO_REGISTRY_TS), fail = error } = {},
) {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort();
  const cardFiles = [...languages.values()].map(({ file }) => file).sort();
  for (const file of cardFiles.filter((name) => !files.includes(name))) {
    fail(`translations/todos/${file}`, 'is missing: every card language needs its to-do strings');
  }
  for (const file of files.filter((name) => !cardFiles.includes(name))) {
    fail(`translations/todos/${file}`, 'names no card language in translations/languages/');
  }
  for (const file of files) {
    const imported = new RegExp(`import (\\w+) from '\\./${file.replace('.', '\\.')}';`).exec(
      wiring,
    );
    const code = basename(file, '.json').toLowerCase();
    if (!imported) {
      fail('src/translations/todos/registry.ts', `never imports translations/todos/${file}`);
    } else if (!new RegExp(`(?:'${code}'|^\\s*${code}): ${imported[1]},`, 'm').test(wiring)) {
      fail(
        'src/translations/todos/registry.ts',
        `imports ${file} but registers it under no '${code}' key`,
      );
    }
  }
  const parse = (file) => {
    try {
      return JSON.parse(read(join(dir, file)));
    } catch (err) {
      fail(`translations/todos/${file}`, `is not valid JSON: ${err.message}`);
      return undefined;
    }
  };
  const english = files.includes('en.json') ? parse('en.json') : undefined;
  if (!english) {
    fail(
      'translations/todos/en.json',
      'is missing — it is the reference every file is checked against',
    );
    return 0;
  }
  const placeholders = (text) =>
    [...String(text).matchAll(/\{(\w+)\}/g)]
      .map((m) => m[1])
      .sort()
      .join(',');
  const reached = (code) => {
    let rules;
    try {
      rules = new Intl.PluralRules(code);
    } catch {
      rules = new Intl.PluralRules('en');
    }
    return new Set(Array.from({ length: 1000 }, (_, count) => rules.select(count)));
  };
  for (const file of files) {
    const data = file === 'en.json' ? english : parse(file);
    if (!data) continue;
    const where = `translations/todos/${file}`;
    const code = basename(file, '.json');
    for (const key of Object.keys(english)) {
      if (!(key in data)) {
        fail(where, `is missing \`${key}\``);
        continue;
      }
      const [expected, actual] = [english[key], data[key]];
      if (typeof expected === 'string') {
        if (typeof actual !== 'string' || actual.trim() === '') {
          fail(where, `\`${key}\` must be text`);
        } else if (placeholders(actual) !== placeholders(expected)) {
          fail(
            where,
            `\`${key}\` has placeholders {${placeholders(actual)}}, not {${placeholders(expected)}}`,
          );
        }
        continue;
      }
      if (typeof actual !== 'object' || actual === null || Array.isArray(actual)) {
        fail(where, `\`${key}\` must be a plural set`);
        continue;
      }
      const needed = reached(code);
      needed.add('other');
      for (const category of needed) {
        if (typeof actual[category] !== 'string')
          fail(where, `\`${key}\` needs its \`${category}\` form`);
      }
      for (const category of Object.keys(actual)) {
        if (!needed.has(category))
          fail(where, `\`${key}\` has a \`${category}\` form ${code} never reaches`);
        else if (placeholders(actual[category]) !== placeholders(expected.other)) {
          fail(where, `\`${key}.${category}\` has placeholders unlike English's`);
        }
      }
    }
    for (const key of Object.keys(data)) {
      if (!(key in english)) fail(where, `has \`${key}\`, which en.json does not`);
    }
  }
  for (const { file, data } of languages.values()) {
    for (const key of Object.keys(english)) {
      if (key in data) {
        fail(
          `languages/${file}`,
          `holds the to-do key \`${key}\`, which belongs in translations/todos/: every card ` +
            'loads languages/ on every dashboard, and only a card with lists needs it',
        );
      }
    }
  }
  return Object.keys(english).length;
}

/**
 * Every language file must carry every top-level key in en.json, with matching value shapes.
 *
 * `editor` is skipped throughout. Those sections are dormant — they belong to the editor
 * that was replaced, and are kept to be mined during the translation pass — so neither
 * their presence, their absence nor their completeness says anything about the card.
 *
 * A value of spaces alone is an error except in `separator`, where Thai writes a space between
 * two clauses rather than a comma. An empty `separator` is still an error there.
 */
function checkLanguageParity(languages) {
  const reference = languages.get('en');
  if (!reference) {
    error(
      REFERENCE_LANG,
      'is missing — it is the reference every other language is checked against',
    );
    return;
  }

  const refKeys = Object.keys(reference.data).filter((k) => k !== 'editor');
  assertFound(refKeys, 'any translatable keys', join(LANG_DIR, REFERENCE_LANG));

  for (const [code, { file, data }] of languages) {
    if (code === 'en') continue;

    for (const key of refKeys) {
      if (!(key in data)) {
        error(file, `missing top-level key \`${key}\``);
        continue;
      }
      const expected = reference.data[key];
      const actual = data[key];

      if (Array.isArray(expected)) {
        if (!Array.isArray(actual)) {
          error(file, `\`${key}\` must be an array, got ${typeof actual}`);
        } else if (actual.length !== expected.length) {
          // A short array is an out-of-range read at runtime, e.g. months[11] === undefined.
          error(
            file,
            `\`${key}\` has ${actual.length} entries, expected ${expected.length} — ` +
              `indexes past the end render as "undefined"`,
          );
        } else if (actual.some((v) => typeof v !== 'string' || v.trim() === '')) {
          error(file, `\`${key}\` contains an empty or non-string entry`);
        }
      } else if (typeof actual !== 'string') {
        error(
          file,
          `\`${key}\` must be a string, got ${Array.isArray(actual) ? 'array' : typeof actual}`,
        );
      } else if (actual === '' || (actual.trim() === '' && key !== 'separator')) {
        error(
          file,
          `\`${key}\` is empty — it will render as a blank string, not fall back to English`,
        );
      }
    }

    for (const key of Object.keys(data)) {
      if (key !== 'editor' && !(key in reference.data)) {
        warn(
          file,
          `has top-level key \`${key}\` which does not exist in ${REFERENCE_LANG} (typo, or dead key?)`,
        );
      }
    }
  }
}

/**
 * No language file may carry an `editor` section.
 *
 * A card language file is fetched by every dashboard in that language; editor strings belong in
 * the editor's own language files.
 *
 * @param languages - Language files on disk, keyed by lowercased code
 */
function checkNoEditorSectionsOnEagerPath(languages) {
  for (const [code, { file, data }] of languages) {
    if ('editor' in data) {
      error(
        file,
        'carries an `editor` section again — it is on the eager path, where every user ' +
          'downloads and parses it on every dashboard load. Move it to ' +
          `src/rendering/editor/translations/${file} (${code})`,
      );
    }
  }
}

/**
 * The card holds English and ships no file for British English (`BUILT_IN_CARD_LANGUAGES`), so
 * the two must be the same, in the card's strings and in the to-do strings alike: a British
 * string here would be built into no file, and never shown.
 *
 * @returns {number} The built-in languages checked
 */
export function checkBuiltInCardLanguages({ fail = error } = {}) {
  const english = (dir) => read(join(dir, 'en.json'));
  let checked = 0;
  for (const code of BUILT_IN_CARD_LANGUAGES.filter((each) => each !== 'en')) {
    for (const [dir, where] of [
      [LANG_DIR, 'languages'],
      [TODO_DIR, 'todos'],
    ]) {
      checked += 1;
      if (
        JSON.stringify(JSON.parse(read(join(dir, `${code}.json`)))) !==
        JSON.stringify(JSON.parse(english(dir)))
      ) {
        fail(
          `translations/${where}/${code}.json`,
          `differs from en.json, but the card holds English for '${code.toLowerCase()}' and ` +
            'ships no file for it, so the difference is never shown. Make it a language of its ' +
            'own by taking it out of BUILT_IN_CARD_LANGUAGES in scripts/compact-payloads.mjs ' +
            'and src/translations/card-language-files.ts, or match it to en.json',
        );
      }
    }
  }
  return checked;
}

/** Every language file must be imported and registered under a lowercase key, and vice versa. */
function checkLocalizeWiring(languages, { imports, entries }) {
  const importedFiles = new Set([...imports.values()].map((f) => f.toLowerCase()));

  for (const [code, { file }] of languages) {
    if (!importedFiles.has(file.toLowerCase())) {
      error('registry.ts', `${file} exists but is never imported — the language is unreachable`);
      continue;
    }
    if (!entries.has(code)) {
      const wrongCase = [...entries.keys()].find((k) => k.toLowerCase() === code);
      if (wrongCase) {
        // getEffectiveLanguage/getTranslations lowercase the requested code before lookup,
        // so a non-lowercase map key can never match.
        error(
          'registry.ts',
          `CARD_LANGUAGE_STRINGS key '${wrongCase}' must be lowercase ('${code}') — lookups lowercase ` +
            `the requested language, so this entry can never be found`,
        );
      } else {
        error(
          'registry.ts',
          `${file} is imported but has no CARD_LANGUAGE_STRINGS entry — the language is unreachable`,
        );
      }
    }
  }

  for (const [key, identifier] of entries) {
    if (key !== key.toLowerCase()) {
      error(
        'registry.ts',
        `CARD_LANGUAGE_STRINGS key '${key}' must be lowercase — lookups lowercase the requested language`,
      );
    }
    const file = imports.get(identifier);
    if (!file) {
      error(
        'registry.ts',
        `CARD_LANGUAGE_STRINGS entry '${key}' refers to '${identifier}', which is not imported`,
      );
      continue;
    }
    const expected = basename(file, '.json').toLowerCase();
    if (key.toLowerCase() !== expected) {
      error(
        'registry.ts',
        `CARD_LANGUAGE_STRINGS key '${key}' is wired to ${file} — expected key '${expected}'`,
      );
    }
  }
}

/**
 * `CARD_LANGUAGES` must name exactly the language files, both ways.
 *
 * It is what `getEffectiveLanguage` resolves against, for the card and for the editor, which
 * imports it to stay clear of the card's tables. `tsc` already holds the CARD_LANGUAGE_STRINGS
 * keys in `registry.ts` to it; this closes the chain to the files, so a language added without its code is
 * reported here, by name, rather than only as a type error.
 *
 * @param languages - Language files on disk, keyed by lowercased code
 */
async function checkCardLanguageList(languages) {
  const { CARD_LANGUAGES } = await loadEditor();
  assertFound(CARD_LANGUAGES, 'CARD_LANGUAGES', 'src/translations/language-codes.ts');
  const listed = new Set(CARD_LANGUAGES);

  for (const [code, { file }] of languages) {
    if (!listed.has(code)) {
      error(
        'language-codes.ts',
        `${file} has no '${code}' in CARD_LANGUAGES — the card and the editor will never ` +
          `resolve to it`,
      );
    }
  }
  for (const code of CARD_LANGUAGES) {
    if (!languages.has(code)) {
      error('language-codes.ts', `CARD_LANGUAGES lists '${code}', which has no language file`);
    }
  }
  if (listed.size !== CARD_LANGUAGES.length) {
    error('language-codes.ts', 'CARD_LANGUAGES lists a code more than once');
  }
}

/**
 * Every registered language must resolve to a dayjs locale that is both imported and listed
 * in supportedLocales. Missing either one is silent: relative times fall back to English while
 * everything else keeps working.
 *
 * `supportedLocales` holds language tags and the imports hold Day.js's names for them, so
 * the two are compared through DAYJS_LOCALE_NAMES, exactly as getRelativeTimeString() does.
 */
function checkDayjsWiring(entries, { imports, supported, specialCased, dayjsNames }) {
  for (const code of entries.keys()) {
    const mapped = mapLocale(code, specialCased);
    const name = dayjsName(mapped, dayjsNames);

    if (!imports.has(name)) {
      error(
        'dayjs.ts',
        `'${code}' maps to dayjs locale '${name}', which is not imported — ` +
          `dayjs will fall back to English relative times`,
      );
    }
    if (!supported.has(mapped)) {
      error(
        'dayjs.ts',
        `'${code}' maps to '${mapped}', which is missing from supportedLocales — ` +
          `mapLocale() returns 'en' and relative times silently fall back to English`,
      );
    }
  }

  for (const tag of dayjsNames.keys()) {
    if (!supported.has(tag)) {
      error(
        'dayjs.ts',
        `DAYJS_LOCALE_NAMES renames '${tag}', which is not in supportedLocales — ` +
          `mapLocale() never returns it, so the entry is dead`,
      );
    }
  }

  // The two lists must agree with each other, independently of the translations.
  const supportedNames = new Set([...supported].map((tag) => dayjsName(tag, dayjsNames)));
  for (const locale of imports) {
    if (!supportedNames.has(locale)) {
      error(
        'dayjs.ts',
        `'${locale}' is imported but no supportedLocales entry maps to it — ` +
          `the import is dead weight`,
      );
    }
  }
  for (const tag of supported) {
    const name = dayjsName(tag, dayjsNames);
    if (!imports.has(name)) {
      error(
        'dayjs.ts',
        `'${tag}' is in supportedLocales but its dayjs locale '${name}' is never imported — ` +
          `dayjs cannot load it`,
      );
    }
  }

  // An import Day.js does not ship is not caught by anything above, because the import's
  // text is all those checks read. Rollup then treats it as external and leaves a bare
  // `import "dayjs/locale/…"` in the bundle, which a browser cannot resolve, so the card
  // fails to load at all.
  const require = createRequire(import.meta.url);
  for (const locale of imports) {
    try {
      require.resolve(`dayjs/locale/${locale}`);
    } catch {
      error(
        'dayjs.ts',
        `'dayjs/locale/${locale}' does not exist — dayjs ships no such locale, and the ` +
          `build would leave the import in the bundle, where the browser cannot resolve it`,
      );
    }
  }

  // Bundle hygiene: every dayjs locale is bytes in a single-file bundle.
  const needed = new Set(
    [...entries.keys()].map((c) => dayjsName(mapLocale(c, specialCased), dayjsNames)),
  );
  for (const locale of imports) {
    if (!needed.has(locale)) {
      warn('dayjs.ts', `dayjs locale '${locale}' is imported but no translation maps to it`);
    }
  }
}

/**
 * The editor's string table must cover every field, and hold nothing else.
 *
 * Missing labels render humanized keys; unused strings become translation work for keys
 * that label nothing. Helper text remains optional.
 */
async function checkEditorStrings() {
  const { labels, titles, helpers, aliasKeys, roots, registry, strings, viewScopeEntries } =
    await readEditorSchemaKeys();
  const { LABELED_ACTIONS, cardActionLabelKey } = await loadEditor();

  assertFound([...labels.keys()], 'any labeled fields in the editor panels', PANELS_TS);
  assertFound([...titles], 'any panel or group headings', PANELS_TS);
  assertFound(LABELED_ACTIONS, 'any card-specific actions', ACTIONS_TS);

  // A card action's label hangs off no field: Home Assistant's action dropdown asks for
  // it by action, not by the node it sits under. Rooting it on the action list keeps the
  // reconciliation honest in the direction that matters — drop `expand` from
  // LABELED_ACTIONS and its string stops being reachable here, rather than lingering as a
  // translated name for an option nothing offers.
  for (const action of LABELED_ACTIONS) roots.add(cardActionLabelKey(action));

  for (const [qualified, bare] of labels) {
    if (!(qualified in strings) && !(bare in strings)) {
      error(
        'strings.ts',
        `\`${qualified}\` has no label — the field will render as "${humanKey(bare)}"`,
      );
    }
  }

  for (const key of titles) {
    if (!(key in strings)) {
      error(
        'strings.ts',
        `\`${key}\` has no heading — the section will be titled "${humanKey(key)}"`,
      );
    }
  }

  // Notes, helper lines and gate phrases: each is used by being named in the page registry or
  // the gate table, so a name with no string is a hole.
  for (const [key, where] of registry.named) {
    if (!(key in strings)) {
      error(
        'strings.ts',
        `\`${key}\` is named by the page registry (${where}) but has no English string — it ` +
          `would render as "${humanKey(key)}"`,
      );
    }
  }

  // Under the registry's own prefixes a key is used only if the registry names it exactly, so
  // a heading dropped from a page leaves its string to be reported here, not to linger.
  for (const key of Object.keys(strings)) {
    if (!REGISTRY_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
    if (registry.titles.has(key) || registry.named.has(key)) continue;
    error(
      'strings.ts',
      `\`${key}\` is under a page-registry prefix, but no page, heading, family or gate ` +
        `names it`,
    );
  }

  // Applicability notes are keyed by the scope they describe, so they reconcile
  // against VIEW_SCOPE rather than against the schema: a scoped option with no note
  // says nothing about which layout it applies to, which is the whole point of scoping
  // it. `scope.<id>_only` is the shared wording, `scope.<id>_only.<key>` the specific.
  for (const [key, views] of viewScopeEntries) {
    const scopeId = [...views].sort().join('_');
    const general = `scope.${scopeId}_only`;

    roots.add(general);
    roots.add(`${general}.${key}`);

    if (!(general in strings) && !(`${general}.${key}` in strings)) {
      error(
        'strings.ts',
        `\`${key}\` is scoped to ${[...views].join(', ')} but has no applicability note — ` +
          `the editor would say nothing about which layout it applies to`,
      );
    }
  }

  for (const key of Object.keys(strings)) {
    // Helper text is checked exactly rather than by prefix. A prefix test would accept
    // `weather.date.helper` on the strength of the `weather.date` heading existing,
    // which is precisely the string nothing can look up: a group's helper is asked for
    // under its own key, so one written against a config key it does not share is dead.
    if (key.endsWith('.helper')) {
      if (!helpers.has(key.slice(0, -'.helper'.length))) {
        error(
          'strings.ts',
          `\`${key}\` can never be looked up — no field or heading resolves its helper ` +
            `under that key`,
        );
      }
      continue;
    }

    // Exact for the same reason: a prefix test would accept aliases filed under a group's
    // name or a heading's, which search never reads, so the words would silently find nothing.
    if (key.endsWith('.aliases')) {
      const problem = aliasKeyProblem(key, aliasKeys);
      if (problem) error('strings.ts', problem);
      continue;
    }

    if (!isReachable(key, roots)) {
      error(
        'strings.ts',
        `\`${key}\` is not referenced by any panel — no field, panel title or declared ` +
          `panel prefix owns it`,
      );
    }
  }

  return {
    fieldCount: new Set(labels.keys()).size,
    registryCount: new Set([...registry.titles.keys(), ...registry.named.keys()]).size,
  };
}

/**
 * A dropdown offers exactly the options its strings name, and vice versa.
 *
 * Both directions matter and they fail differently. A key the editor asks for and no
 * string defines renders `humanize`d — an untranslated, capitalized copy of the config
 * value, in all eleven editor languages, which reads as a translation gap rather than as
 * the missing string it is. A string nothing asks for is the far worse one: that is what a
 * dropped table entry looks like from here, and the option has simply stopped existing in
 * the editor while its control, its helper text and its translations all stay in place.
 *
 * Reconciled on the keys themselves rather than on per-control sets of values, which is
 * what makes it need no exception list: two controls that share a *name* but not a key —
 * card-wide `event_type` against per-calendar `entity.event_type` — never meet.
 *
 * @returns How many option-label keys the editor asked for
 */
async function checkEditorOptions() {
  const { asked, unresolved } = await readEditorOptionKeys();
  const { EDITOR_STRINGS } = await loadEditor();

  // Neither surface may be empty, or an unwalked schema would agree with an unread table.
  assertFound([...asked.keys()], 'any dropdown options in the editor panels', PANELS_TS);

  const defined = Object.keys(EDITOR_STRINGS).filter((key) => /^.+\.option\..+\.label$/.test(key));
  assertFound(defined, 'any option strings', STRINGS_TS);

  for (const { where, value, label } of unresolved.values()) {
    error(
      'strings.ts',
      `\`${where}\` labels its \`${value}\` option ${label === '' ? 'with no string at all' : `as \`${label}\``}, ` +
        `which is not an option-label key — nothing can reconcile or translate it`,
    );
  }

  for (const [key, nodes] of asked) {
    if (!(key in EDITOR_STRINGS)) {
      const value = key.slice(0, -'.label'.length).split('.option.').pop();
      error(
        'strings.ts',
        `\`${key}\` has no string — ${[...nodes].sort().join(', ')} would offer it as ` +
          `"${humanKey(value)}" in every language, including English`,
      );
    }
  }

  for (const key of defined) {
    if (!asked.has(key)) {
      error(
        'strings.ts',
        `\`${key}\` names an option no dropdown offers — the option is gone from the ` +
          `editor while its string and every translation of it stay behind`,
      );
    }
  }

  return asked.size;
}

/**
 * Editor translation files on disk, plus how `translations/index.ts` wires them up.
 *
 * @returns Files on disk, and the imports and map entries in the index module
 */
function readEditorTranslationWiring() {
  const files = readdirSync(EDITOR_T9N_DIR).filter((f) => f.endsWith('.json'));
  assertFound(files, 'any editor translation JSON files', EDITOR_T9N_DIR);

  const src = read(EDITOR_T9N_INDEX_TS);

  const imports = new Map(); // identifier -> filename
  for (const m of src.matchAll(/import\s+(\w+)\s+from\s+'\.\/([^']+\.json)'/g)) {
    imports.set(m[1], m[2]);
  }
  assertFound([...imports.keys()], 'editor translation JSON imports', EDITOR_T9N_INDEX_TS);

  const block = src.match(/export const EDITOR_LANGUAGE_STRINGS[^=]*=\s*\{([\s\S]*?)\n\};/);
  assertFound(block, 'the EDITOR_LANGUAGE_STRINGS map', EDITOR_T9N_INDEX_TS);

  const entries = new Map(); // map key (as written) -> identifier
  for (const m of block[1].matchAll(/^\s*'?([A-Za-z][A-Za-z-]*)'?\s*:\s*(\w+)\s*,/gm)) {
    entries.set(m[1], m[2]);
  }
  assertFound([...entries.keys()], 'entries in EDITOR_LANGUAGE_STRINGS', EDITOR_T9N_INDEX_TS);

  return { files, imports, entries };
}

/**
 * The share of the editor's strings a hand-written translation must carry to count as
 * translated in full rather than in part.
 *
 * Not all of them, because no complete translation carries all of them: lookups fall back
 * per key, so a translator leaves out what already reads right in their language. That is
 * punctuation formats such as `{label}: {value}`, key names such as `Esc`, and the language
 * picker's names, each written in its own language, and it comes to 4–5% of the table in
 * every complete file. The one partial translation this project has shipped, Korean through
 * v5.3, carried 70%. The line sits between the two.
 */
export const FULL_TRANSLATION_SHARE = 0.9;

/**
 * How much of the editor each translation file carries, counted as the coverage lines count it.
 *
 * `check-docs.mjs` reconciles the breakdown the contributing guide and the editor page publish
 * ("eleven translated in full") against this, so both gates read one number.
 *
 * @returns The strings a translation can carry, and per file its language, how many it carries
 *   and whether that is in full; `en-GB.json` never is, being a generated delta
 */
export async function editorTranslationCoverage() {
  const editor = await loadEditor();
  // The swatches' names are English only by design: Home Assistant's own are read first, in its
  // language, so no translation file holds them and the coverage line leaves them out.
  const englishOnly = new Set(colorNameKeys(editor));
  const total = Object.keys(editor.EDITOR_STRINGS).filter((key) => !englishOnly.has(key)).length;
  const files = readdirSync(EDITOR_T9N_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const code = basename(file, '.json').toLowerCase();
      let data;
      try {
        data = JSON.parse(read(join(EDITOR_T9N_DIR, file)));
      } catch {
        // checkEditorTranslations reports it; a file that does not parse carries nothing.
        data = {};
      }
      const counted = Object.keys(data).filter((key) => !englishOnly.has(key)).length;
      const full = code !== 'en-gb' && counted >= total * FULL_TRANSLATION_SHARE;
      return { file, code, counted, full };
    });
  assertFound(files, 'any editor translation JSON files', EDITOR_T9N_DIR);
  return { total, files };
}

/**
 * The live editor's translations: wired up, and — the point of this check — reachable.
 *
 * Every translation key must exist in `EDITOR_STRINGS`, and `lookup()` must return the
 * translated value. Coverage is reported rather than enforced because fallback is per key.
 *
 * @param languages - Language files on disk, keyed by lowercased code
 */
async function checkEditorTranslations(languages) {
  const { files, imports, entries } = readEditorTranslationWiring();
  const { EDITOR_STRINGS, EDITOR_LANGUAGE_STRINGS, EDITOR_LANGUAGE_FILES, lookup } =
    await loadEditor();
  const shipped = new Set(EDITOR_LANGUAGE_FILES);

  assertFound(Object.keys(EDITOR_STRINGS), 'any editor strings', STRINGS_TS);

  const imported = new Set(imports.values());
  const coverage = await editorTranslationCoverage();
  const { total } = coverage;
  const covered = new Map(coverage.files.map((entry) => [entry.code, entry]));

  for (const file of files.sort()) {
    const code = basename(file, '.json').toLowerCase();
    const where = `editor/translations/${file}`;

    if (code === 'en') {
      error(
        where,
        'English belongs in strings.ts and nowhere else — two English tables can ' +
          'disagree, and the one that loses does so silently',
      );
      continue;
    }

    if (!imported.has(file)) {
      error(
        where,
        'exists but is never imported by translations/index.ts — the language renders ' +
          'in English with nothing raised anywhere',
      );
      continue;
    }

    if (!languages.has(code)) {
      error(
        where,
        `no card translations exist for '${code}' — add src/translations/languages/` +
          `${file} and wire it into registry.ts`,
      );
    }

    let data;
    try {
      data = JSON.parse(read(join(EDITOR_T9N_DIR, file)));
    } catch (err) {
      error(where, `is not valid JSON: ${err.message}`);
      continue;
    }

    // Every language but British English ships as a file the editor asks for by name.
    if (code !== 'en-gb' && !shipped.has(code)) {
      error(
        'editor/translations/files.ts',
        `${file} is not in EDITOR_LANGUAGE_FILES, so the build writes editor-${code}.js but ` +
          'the editor never asks for it and stays in English',
      );
    }

    if (EDITOR_LANGUAGE_STRINGS[code] === undefined) {
      error(
        'editor/translations/index.ts',
        `${file} is imported but '${code}' is not a key of EDITOR_LANGUAGE_STRINGS, or ` +
          'is spelled with a capital — lookups lowercase before matching, so the ' +
          'language renders English',
      );
      continue;
    }

    const keys = Object.keys(data);
    let sound = true;

    for (const key of keys) {
      if (typeof data[key] !== 'string' || data[key].trim() === '') {
        error(where, `\`${key}\` is not a non-empty string`);
        sound = false;
        continue;
      }

      if (!(key in EDITOR_STRINGS)) {
        error(
          where,
          `\`${key}\` is not a key in strings.ts — nothing in the editor looks it up, ` +
            'so this translation can never be shown',
        );
        sound = false;
      }
    }

    // The end-to-end assertion. Everything above can pass while the resolution order
    // still hands back English, which is precisely what shipped.
    if (sound) {
      for (const key of keys) {
        const resolved = lookup(code, key);
        if (resolved !== data[key]) {
          error(
            where,
            `lookup('${code}', '${key}') returns ${JSON.stringify(resolved)} rather than ` +
              `${JSON.stringify(data[key])} — the translation is unreachable at runtime`,
          );
          break;
        }
      }
    }

    const { counted, full } = covered.get(code);
    notes.push(
      `  ${code.padEnd(6)} ${String(counted).padStart(3)} / ${total} strings ` +
        `(${String(Math.round((counted / total) * 100)).padStart(2)}%)` +
        (code === 'en-gb' ? ', a delta' : full ? ', in full' : ', in part'),
    );
  }

  // And the other way: a listed language with no file is a request that 404s on every open.
  const onDisk = new Set(files.map((file) => basename(file, '.json').toLowerCase()));
  for (const code of EDITOR_LANGUAGE_FILES) {
    if (code === 'en-gb' || code !== code.toLowerCase() || !onDisk.has(code)) {
      error(
        'editor/translations/files.ts',
        `EDITOR_LANGUAGE_FILES lists '${code}', which is ` +
          (code === 'en-gb'
            ? 'built into the editor and has no file of its own'
            : 'not the lowercase code of a translation in editor/translations/, so the ' +
              'editor would ask for a file the build never writes'),
      );
    }
  }

  for (const [key, identifier] of entries) {
    if (key !== key.toLowerCase()) {
      error(
        'editor/translations/index.ts',
        `EDITOR_LANGUAGE_STRINGS key '${key}' is not lowercase — lookups lowercase ` +
          'before matching, so it can never be found',
      );
    }
    if (!imports.has(identifier)) {
      error(
        'editor/translations/index.ts',
        `EDITOR_LANGUAGE_STRINGS entry '${key}' names \`${identifier}\`, which is not imported`,
      );
      continue;
    }

    // A key may only name the file for its *own* language. Nothing else in this gate
    // relates the two: the checks above accept any imported identifier, and the loop
    // below only asks that each import is used *somewhere*. So `nl: deEditor` — a key
    // with no file of its own, aliased onto another language's — passes both, and every
    // Dutch user silently gets the German editor. Aliasing is never what was meant: a
    // language with no editor file is supposed to be absent from this map entirely, so
    // that `lookup()` finds no entry for it and falls each key through to EDITOR_STRINGS,
    // which is English.
    const expected = basename(imports.get(identifier), '.json').toLowerCase();
    if (expected !== key) {
      error(
        'editor/translations/index.ts',
        `EDITOR_LANGUAGE_STRINGS key '${key}' names \`${identifier}\`, which is ` +
          `'${expected}' — '${key}' would render the editor in ${expected}. Either add ` +
          `${key}.json, or remove the entry so '${key}' falls back to English`,
      );
    }
  }

  for (const [identifier, file] of imports) {
    if (![...entries.values()].includes(identifier)) {
      error(
        'editor/translations/index.ts',
        `imports ${file} as \`${identifier}\` but never adds it to EDITOR_LANGUAGE_STRINGS`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Translation quality — structure, orthography and terminology
// ---------------------------------------------------------------------------

/**
 * Keys whose value is the same in every language, because it is not language at all.
 *
 * Keep this to symbols, numerals and proper names of standards. Words that happen to match
 * English belong in the per-language allow-list below.
 */
const IDENTICAL_TO_ENGLISH_ANY_LANGUAGE = new Set([
  'width_table.at_least',
  'width_table.below',
  'week_number_mode.option.iso.label',
  // Two times and a dash: Quick Setup's review words Grid's hours as "7:00–22:00".
  'quick_setup.review.hours',
]);

/**
 * Values that are legitimately byte-identical to their English.
 *
 * Keyed `lang:key`. Each entry is a loanword the language genuinely uses, not a gap.
 */
const IDENTICAL_TO_ENGLISH_OK = new Set([
  // The same word there.
  'es:overlay.size.option.panel.label',
  'nb:overlay.size.option.panel.label',
  'pl:overlay.size.option.panel.label',
  'sk:overlay.size.option.panel.label',
  'sv:overlay.size.option.panel.label',
  // What a team is called there.
  'de:quick_setup.people.space.team',
  'it:quick_setup.people.space.team',
  'nb:quick_setup.people.space.team',
  'sv:quick_setup.people.space.team',
  // What the calendar filter is called there.
  'de:idle_return.to.option.calendars.label',
  'et:idle_return.to.option.calendars.label',
  'nb:idle_return.to.option.calendars.label',
  'sk:idle_return.to.option.calendars.label',
  'sv:idle_return.to.option.calendars.label',
  // Months whose names are the same words there.
  'de:year.start_month.option.4.label',
  'de:year.start_month.option.8.label',
  'de:year.start_month.option.9.label',
  'de:year.start_month.option.11.label',
  'et:year.start_month.option.8.label',
  'et:year.start_month.option.9.label',
  'et:year.start_month.option.11.label',
  'nb:year.start_month.option.4.label',
  'nb:year.start_month.option.8.label',
  'nb:year.start_month.option.9.label',
  'nb:year.start_month.option.11.label',
  'sk:year.start_month.option.8.label',
  'sk:year.start_month.option.9.label',
  'sk:year.start_month.option.11.label',
  'sk:year.start_month.option.12.label',
  'sv:year.start_month.option.4.label',
  'sv:year.start_month.option.9.label',
  'sv:year.start_month.option.11.label',
  'sv:year.start_month.option.12.label',
  // Countdown is the German word too, and Planner what an Italian wall planner is called.
  'de:heading.year_countdown',
  'it:year.start.option.planner.label',
  // Match "Home-Assistant-Template" in the German title helper.
  'de:color.template',
  // Start, the heading of what a narrow card opens in, a word of these languages too.
  'de:heading.narrow_cards_open',
  'nb:heading.narrow_cards_open',
  'sv:heading.narrow_cards_open',
  // Agenda, the card's layout, whose name is the same word in these languages.
  'de:view.option.agenda.label',
  'es:view.option.agenda.label',
  'eu:view.option.agenda.label',
  'it:view.option.agenda.label',
  'nb:view.option.agenda.label',
  'pl:view.option.agenda.label',
  'sk:view.option.agenda.label',
  'sv:view.option.agenda.label',
  // "Layout" is the glossary's decided word in these languages, and German's plural is the same.
  'de:overview.layouts',
  'de:quick_setup.review.layouts',
  'de:layouts.layout',
  'it:layouts.layout',
  'nb:layouts.layout',
  'sv:layouts.layout',
  // A search result's value under its layout's name, as "Grid: Off": the two placeholders and a
  // colon, which every editor language writes the same way.
  'de:search.value_in',
  'et:search.value_in',
  'it:search.value_in',
  'ko:search.value_in',
  'lt:search.value_in',
  'lv:search.value_in',
  'nb:search.value_in',
  'pl:search.value_in',
  'sk:search.value_in',
  'sv:search.value_in',

  // Korean quotes typed words with the same curly double quotes as English.
  'ko:summary.quoted',

  // `Label` is a German loanword in Home Assistant's own UI.
  'de:entity.label',

  // `Countdown` is the glossary's German term, and the event-part chip is the term alone.
  'de:chip.countdown',

  // A rule's Label and Color: `Label` is the glossary's German word for a calendar's label, and
  // `Color` is the Spanish word, both spelled as in English.
  'de:rules.field.label',
  'es:rules.field.color',

  // `Name` is the ordinary German word for it, spelled as in English.
  'de:entity.name',
  'de:toolbar.buttons.name',
  'de:todo_list.name',

  // Quick Setup's review row naming the layout: `Layout` is the word German, Italian, Swedish and
  // Norwegian use for it elsewhere in the editor ("Alle Layouts", "Tutti i layout", "Alla
  // layouter", "Alle layouter").
  'de:quick_setup.review.layout',
  'it:quick_setup.review.layout',
  'sv:quick_setup.review.layout',
  'nb:quick_setup.review.layout',
  // Full-Size Settings' Layout, the glossary's decided word in the same four languages.
  'de:overlay.view',
  'it:overlay.view',
  'sv:overlay.view',
  'nb:overlay.view',
]);

/**
 * Keys whose English is a term's word in another sense, so the term's decided form would name
 * the wrong setting. Keyed `lang:key`.
 */
const GLOSSARY_OTHER_SENSE_OK = new Set([
  // The sidebar's Compact density (backlog item 605) is a size, not Compact Mode, List's short
  // form: the bare adjective, so the two settings stay apart. Japanese decided the bare word.
  ...['de', 'et', 'it', 'ko', 'lt', 'lv', 'nb', 'pl', 'sk', 'sv'].map(
    (code) => `${code}:todos.sidebar_density.option.compact.label`,
  ),
]);

/**
 * Keys where the decided term is deliberately *qualified* rather than used bare.
 *
 * The term is still used, with a word added so two settings stay distinguishable.
 */
const GLOSSARY_QUALIFIED_OK = new Set([
  // `Ikona` alone collides with two picker options that mean `An Icon`.
  'pl:today_indicator_icon',

  // Same collision and resolution as Polish.
  'sk:today_indicator_icon',
  // Same collision; the sibling fields are already qualified.
  'et:today_indicator_icon',
  'ko:today_indicator_icon',
  'lt:today_indicator_icon',
  'lv:today_indicator_icon',

  // German writes Calendars as `Kalender` too, so the bare term would collide with the overview's
  // Calendars heading; the picker and the entry's own field say which calendar they mean.
  'de:calendars.pick',
  'de:entry.calendar',
  // Korean qualifies them as choosing a calendar for the same reason.
  'ko:calendars.pick',
  'ko:entry.calendar',
  // The to-do list picker says it picks one, as the calendar picker does.
  'de:todo_lists.pick',
  'ko:todo_lists.pick',

  // The sidebar's Show stands alone as a label, so German capitalizes the decided verb.
  'de:todos.sidebar_mode',

  // A toolbar button's icon, qualified as the button's own for the same collision.
  'et:toolbar.buttons.icon',
  'ko:toolbar.buttons.icon',
  'lt:toolbar.buttons.icon',
  'lv:toolbar.buttons.icon',
  'pl:toolbar.buttons.icon',
  'sk:toolbar.buttons.icon',

  // A heading names the topic with the noun (`Atsvaidzināšana`), where the toolbar's button keeps
  // the decided verb.
  'lv:heading.refresh',
  // A color's Default agrees with the feminine `farba`; the decided `Predvolené` is a setting's.
  'sk:color.default',
]);

/**
 * Characters whose loss changes what a string means, rather than how it looks.
 *
 * Non-ASCII symbols like `—` and `≥` qualify; letters and localized quotes do not.
 */
const structuralGlyphs = (text) =>
  [...text].filter(
    (ch) => ch.codePointAt(0) > 127 && !/[\p{L}\p{M}]/u.test(ch) && !/["'“”‘’„«»]/u.test(ch),
  );

/**
 * Placeholders the runtime will substitute.
 *
 * Must mirror `interpolate()` in `src/rendering/editor/strings.ts`, which matches
 * `/\{(\w+)\}/g`. A narrower pattern here exempts any placeholder carrying an uppercase
 * letter or a digit from validation entirely — `{maxCount}` dropped from a translation
 * passed this check silently until the two were reconciled.
 */
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

/**
 * Whether a label's length, as `labelLengthBasis` measures it, trips the length advisory.
 *
 * Over 24 characters and over 2.2 times the English. The floor is there because a ratio
 * between two short strings is noise: a one-word English label routinely doubles.
 *
 * @param basis - Character counts of the translation and the English
 * @returns Whether to warn
 */
export const isOverlongLabel = ({ value, english }) => value > 24 && value > english * 2.2;

/**
 * Whether a key is a label, the short name a control or option is shown by. A helper is a
 * sentence, and an alias list is words for search that is never shown, so neither is held to
 * the rules written for what a control is called.
 *
 * @param key - String key
 * @returns `true` for a label
 */
/**
 * Whether an `.aliases` string sits on a key the search reads its words under: a field's label
 * key or name, a page's title key, or the name of a job Home Assistant's tabs do. Exact, so words
 * filed under a page's id rather than its title key are reported, not silently never found.
 *
 * @param {string} key - A string key ending in `.aliases`
 * @param {Set<string>} aliasKeys - The keys words may sit on (`readEditorSchemaKeys`)
 * @returns {string | undefined} The problem, or `undefined`
 */
export function aliasKeyProblem(key, aliasKeys) {
  return aliasKeys.has(key.slice(0, -'.aliases'.length))
    ? undefined
    : `\`${key}\` can never be searched — no field, page or tab resolves its aliases under that key`;
}

export const isLabelKey = (key) => !key.endsWith('.helper') && !key.endsWith('.aliases');

/**
 * A label's length for the length advisory, net of a term it shares with a shorter label.
 *
 * The advisory compares a translation with its English, and the ratio between them is a
 * fair measure of a wordy translation until a label is built on a term another label
 * already is. `day_tap_action` is "Day Tap Action", which is `tap_action`'s "Tap
 * Action" with a word in front; German writes `tap_action` as "Verhalten bei Antippen",
 * Home Assistant's own term, and the day's label as that term plus "von Tagen". English
 * compounds where German needs a phrase, so the whole label measured 32 characters against
 * 14 and warned, while the event's label, the same term plus "von Terminen" at 35, passed
 * only because "Event" is a longer word than "Day". The length came from the term, which
 * every label in that panel carries, and the term is not this translation's to shorten.
 *
 * So where the English contains a shorter label's English and the translation contains that
 * label's translation, each as whole words, both lengths are measured without them,
 * and the advisory judges only what the translation adds. The longest such term is used.
 * The rule applies only once a label is already over the line, so it can lift a warning
 * and never add one.
 *
 * @param key - The label's key
 * @param value - Its translation
 * @param english - Every English string, keyed as the translation is
 * @param translated - Every string in the same language
 * @param locale - The language, for case-insensitive matching
 * @returns The counts to judge, and the term they exclude when there is one
 */
export function labelLengthBasis(key, value, english, translated, locale) {
  const own = english[key];
  const counts = { value: value.length, english: own.length };
  if (!isOverlongLabel(counts)) return counts;

  const lower = (text) => text.toLocaleLowerCase(locale);
  const words = (text) => ` ${lower(text).split(/\s+/).join(' ')} `;
  let term;
  for (const [other, otherEnglish] of Object.entries(english)) {
    const otherValue = translated[other];
    if (other === key || !isLabelKey(other)) continue;
    if (typeof otherEnglish !== 'string' || typeof otherValue !== 'string') continue;
    if (otherEnglish.length >= own.length || !otherValue.trim()) continue;
    if (!words(own).includes(words(otherEnglish))) continue;
    if (!words(value).includes(words(otherValue))) continue;
    const longer = !term || otherValue.length > term.value.length;
    // A tie names the shorter key: `tap_action` rather than `toolbar.buttons.tap_action`.
    const plainer =
      term && otherValue.length === term.value.length && other.length < term.key.length;
    if (longer || plainer) {
      term = { key: other, value: otherValue, english: otherEnglish };
    }
  }

  if (!term) return counts;
  return {
    value: value.length - term.value.length,
    english: own.length - term.english.length,
    term: term.key,
  };
}

/**
 * Structural integrity, orthography and terminology, per language.
 *
 * Each axis keeps its own case-sensitive comparison.
 *
 * @param languages - Language files on disk, keyed by lowercased code
 * @param glossary - The parsed termbase
 */
async function checkTranslationQuality(languages, glossary) {
  const { EDITOR_STRINGS } = await loadEditor();

  for (const file of readdirSync(EDITOR_T9N_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    const code = basename(file, '.json').toLowerCase();
    if (code === 'en' || code === 'en-gb') continue; // en-GB is generated and asserted whole
    if (!languages.has(code)) continue;

    const where = `editor/translations/${file}`;
    let data;
    try {
      data = JSON.parse(read(join(EDITOR_T9N_DIR, file)));
    } catch {
      continue; // already reported by checkEditorTranslations
    }

    const multiWordLabels = [];
    let calques = 0;

    for (const [key, value] of Object.entries(data)) {
      const english = EDITOR_STRINGS[key];
      if (typeof english !== 'string' || typeof value !== 'string') continue;

      // --- placeholders ---------------------------------------------------
      const want = placeholders(english);
      const got = placeholders(value);
      if (want.join('|') !== got.join('|')) {
        error(
          where,
          `\`${key}\` has placeholders ${JSON.stringify(got)} but the English has ` +
            `${JSON.stringify(want)} — a renamed or dropped placeholder renders as ` +
            'literal text to the user',
        );
      }

      // --- structural glyphs ----------------------------------------------
      for (const glyph of new Set(structuralGlyphs(english))) {
        if (!value.includes(glyph)) {
          error(
            where,
            `\`${key}\` drops ${JSON.stringify(glyph)}, which the English uses ` +
              'structurally — an ASCII substitute changes what the string says',
          );
        }
      }

      // --- typographic quotes ASCII-ified ---------------------------------
      if (/[“”‘’]/u.test(english) && /["']/.test(value)) {
        warn(
          where,
          `\`${key}\` uses an ASCII quote where the English is typographic — use the ` +
            "target language's own quotation marks rather than \" or '",
        );
      }

      // --- untranslated English -------------------------------------------
      if (
        value === english &&
        !IDENTICAL_TO_ENGLISH_ANY_LANGUAGE.has(key) &&
        !IDENTICAL_TO_ENGLISH_OK.has(`${code}:${key}`)
      ) {
        error(
          where,
          `\`${key}\` is byte-identical to the English — either translate it, or add ` +
            `'${code}:${key}' to IDENTICAL_TO_ENGLISH_OK with a reason if the word is ` +
            'genuinely the same in this language',
        );
      }

      // --- length ceiling (advisory) --------------------------------------
      const length = !isLabelKey(key)
        ? null
        : labelLengthBasis(key, value, EDITOR_STRINGS, data, code);
      if (length && isOverlongLabel(length)) {
        const beyond = length.term ? ` beyond the \`${length.term}\` term it shares,` : '';
        warn(
          where,
          `\`${key}\` is ${length.value} characters${beyond} against the English's ` +
            `${length.english} — long labels break the editor's layout before they ` +
            'break anything else',
        );
      }

      // --- orthography: the Title Case calque ------------------------------
      if (isLabelKey(key) && value.trim().split(/\s+/).length > 1) {
        multiWordLabels.push(key);
        const rest = value.trim().split(/\s+/).slice(1);
        const capitalised = rest.filter((word) => {
          const bare = word.replace(/^[(["'«„-]+/, '').replace(/[)\].,:;!?"'»“”-]+$/, '');
          if (!bare) return false;
          if (/^[A-Z0-9]{2,}$/.test(bare)) return false; // UV, CSS — correct as-is
          return bare[0] === bare[0].toUpperCase() && bare[0] !== bare[0].toLowerCase();
        });
        if (capitalised.length > 0) calques += 1;
      }
    }

    // Reported per language rather than per string: one string with a capital is noise,
    // four in five is a systematic calque of English orthography.
    if (!glossary.nounCapsLanguages.has(code) && multiWordLabels.length >= 20) {
      const rate = Math.round((calques / multiWordLabels.length) * 100);
      if (rate > 15) {
        warn(
          where,
          `${rate}% of multi-word labels capitalize a non-initial word ` +
            `(${calques} of ${multiWordLabels.length}). ${code} uses sentence case — ` +
            'this is English orthography calqued onto it, not a translation choice',
        );
      }
    }

    checkGlossaryAdherence(where, code, data, EDITOR_STRINGS, glossary);
    checkCollapsedLabels(where, data, EDITOR_STRINGS);
  }
}

/**
 * Two different settings rendered with the same label.
 *
 * Distinct English collapsing to one translation makes two controls indistinguishable.
 * Warning only: a panel can supply context that makes the shorter label right.
 */
function checkCollapsedLabels(where, data, strings) {
  const byValue = new Map();
  for (const key of Object.keys(data)) {
    if (!isLabelKey(key) || !(key in strings)) continue;
    const list = byValue.get(data[key]) ?? [];
    list.push(key);
    byValue.set(data[key], list);
  }

  for (const [value, keys] of byValue) {
    if (keys.length < 2) continue;
    const englishes = [...new Set(keys.map((k) => strings[k]))];
    if (englishes.length < 2) continue;
    // Same English aside from capitalization is an English-table issue.
    if (new Set(englishes.map((e) => e.toLowerCase())).size < 2) continue;
    warn(
      where,
      `${keys.join(', ')} all render as ${JSON.stringify(value)}, but their English ` +
        `differs (${englishes.map((e) => JSON.stringify(e)).join(' vs ')}) — settings ` +
        'the user cannot tell apart',
    );
  }
}

/**
 * The decided termbase, enforced.
 *
 * Rejected forms are matched case-insensitively at a word start, including compounds, and
 * only inside keys governed by the term. Missing decided forms are warnings because
 * inflection makes exact equality too strict.
 *
 * Alias lists are governed by neither. They hold the words people search for a setting by,
 * which are often the very forms the termbase rejected for the interface: a German user may
 * well type "Ereignis" for what the editor calls a "Termin", and the search should find it.
 */
function checkGlossaryAdherence(where, code, data, strings, glossary) {
  for (const term of glossary.terms) {
    const governed = Object.keys(strings).filter(
      (k) =>
        !k.endsWith('.aliases') &&
        new RegExp(`\\b${term.name.replace(/\s+/g, '\\s+')}`, 'i').test(strings[k]),
    );

    for (const form of term.rejected[code] ?? []) {
      // Word-start, case-insensitive. See the docblock: this is deliberately not a
      // whole-word match (compounds) and deliberately not a bare substring (`Uhrzeit`).
      const pattern = new RegExp(
        `(^|[^\\p{L}])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
        'iu',
      );
      for (const key of governed) {
        const value = data[key];
        if (typeof value !== 'string') continue;
        if (!pattern.test(value)) continue;
        error(
          where,
          `\`${key}\` uses ${JSON.stringify(form)}, which the glossary rejects for ` +
            `'${term.name}' in ${code} — the decided term is ` +
            `${JSON.stringify(term.decided[code] ?? '(undecided)')}. See ` +
            GLOSSARY_SOURCE,
        );
      }
    }

    const decided = term.decided[code];
    if (!decided) continue;
    for (const key of Object.keys(strings)) {
      if (strings[key].trim().toLowerCase() !== term.name) continue;
      if (GLOSSARY_QUALIFIED_OK.has(`${code}:${key}`)) continue;
      if (GLOSSARY_OTHER_SENSE_OK.has(`${code}:${key}`)) continue;
      const value = data[key];
      if (typeof value === 'string' && value !== decided) {
        warn(
          where,
          `\`${key}\` renders '${term.name}' as ${JSON.stringify(value)} where the ` +
            `glossary decided ${JSON.stringify(decided)}`,
        );
      }
    }
  }
}

/**
 * Which glossary decisions the checker can actually enforce, reported every run.
 *
 * A `decided` form is only ever compared against keys whose English *is* the term —
 * `strings[key] === term.name` — so a term with no such key is documentation only unless a
 * `rejected` entry enforces it through substring checks.
 *
 * @param glossary - The termbase
 * @param strings - `EDITOR_STRINGS`
 */
function reportGlossaryReach(glossary, strings) {
  const englishes = new Map();
  for (const [key, value] of Object.entries(strings)) {
    const normalised = value.trim().toLowerCase();
    if (!englishes.has(normalised)) englishes.set(normalised, key);
  }

  const enforced = [];
  const inert = [];
  for (const term of glossary.terms) {
    if (Object.keys(term.decided).length === 0) continue;
    (englishes.has(term.name) ? enforced : inert).push(term.name);
  }

  const total = enforced.length + inert.length;
  assertFound(total ? ['ok'] : [], 'any decided glossary terms to report on', GLOSSARY_SOURCE);

  glossaryNotes.push(
    `  ${enforced.length} of ${total} decided terms are enforced by their \`decided\` forms ` +
      '(a key exists whose English is exactly the term).',
  );
  if (inert.length > 0) {
    glossaryNotes.push(
      `  ${inert.length} are documentation only — no such key, so editing the decided form ` +
        `changes nothing. A \`rejected\` entry in ${GLOSSARY_SOURCE} would enforce them, ` +
        'because it matches compounds:',
    );
    glossaryNotes.push(`    ${inert.join(', ')}`);
    glossaryNotes.push(
      '  This is a standing invitation for a native speaker, NOT a mechanical task. A rejected ' +
        'form is an ERROR, so a guessed one fails CI on a perfectly good translation. Only add ' +
        'a form somebody actually considered and turned down for that language — the way ' +
        '`event` carries de:Ereignis and pl:Zdarzenia. Leaving a term documentation-only is the ' +
        'correct outcome when nobody has made that call yet.',
    );
  }
}

/**
 * The termbase, as data.
 *
 * Imported rather than parsed out of a document: the whole point of a glossary is that one
 * decision exists in one place, and a checker that reads prose can be left enforcing
 * nothing by an edit that looks purely editorial. A shape change here is a load error.
 *
 * @returns Decided and rejected forms per term, plus the languages exempt from the
 *   sentence-case rule
 */
function readGlossary() {
  assertFound(GLOSSARY_TERMS, 'any decided glossary terms', GLOSSARY_SOURCE);
  return {
    terms: GLOSSARY_TERMS,
    nounCapsLanguages: new Set([...NOUN_CAPS_LANGUAGES, ...CASELESS_LANGUAGES]),
  };
}

/**
 * en-GB, recomputed and compared whole.
 *
 * The file is derived, so the only correct way to change it is to run the generator.
 */
async function checkEnGbDerivation() {
  const { EDITOR_STRINGS } = await loadEditor();
  const expected = deriveEnGb(EDITOR_STRINGS);
  const where = 'editor/translations/en-GB.json';

  let actual;
  try {
    actual = JSON.parse(read(join(EDITOR_T9N_DIR, 'en-GB.json')));
  } catch (err) {
    error(
      where,
      `is missing or not valid JSON (${err.message}) — run \`node scripts/generate-en-gb.mjs\``,
    );
    return;
  }

  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  const wrong = [];
  for (const key of keys) {
    if (expected[key] === actual[key]) continue;
    if (actual[key] === undefined) wrong.push(`${key} is missing`);
    else if (expected[key] === undefined)
      wrong.push(`${key} is not a British spelling variant and must not be overridden`);
    else
      wrong.push(
        `${key} is ${JSON.stringify(actual[key])}, derived ${JSON.stringify(expected[key])}`,
      );
  }

  if (wrong.length > 0) {
    error(
      where,
      `${wrong.length} entr${wrong.length === 1 ? 'y differs' : 'ies differ'} from the ` +
        'derivation — run `node scripts/generate-en-gb.mjs`. ' +
        wrong.slice(0, 4).join('; ') +
        (wrong.length > 4 ? `; and ${wrong.length - 4} more` : ''),
    );
  }
}

/**
 * Whether a string key belongs to something the editor actually renders.
 *
 * A key is owned by the longest prefix of its dotted path that names a field, panel title
 * or declared prefix.
 *
 * @param key - String key from the table
 * @param roots - Every key something in the editor references
 * @returns `true` when some prefix of the key is referenced
 */
function isReachable(key, roots) {
  const parts = key.split('.');
  for (let end = parts.length; end > 0; end -= 1) {
    if (roots.has(parts.slice(0, end).join('.'))) return true;
  }
  return false;
}

/**
 * Mirrors `humanize()` from the editor, for the message that names what a user would see.
 *
 * @param key - Config key
 * @returns The key as the editor would render it with no string defined
 */
function humanKey(key) {
  const words = key.split('.').pop().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

function report(languageCount, { fieldCount, registryCount }, optionCount) {
  const line = (kind, { where, msg }) => {
    if (IN_CI) console.log(`::${kind === 'error' ? 'error' : 'warning'}::${where}: ${msg}`);
    else console.log(`  ${kind === 'error' ? '✖' : '⚠'} ${where}: ${msg}`);
  };

  if (errors.length > 0) {
    console.log(`\n${errors.length} error(s):`);
    errors.forEach((e) => line('error', e));
  }
  if (warnings.length > 0) {
    console.log(`\n${warnings.length} warning(s):`);
    warnings.forEach((w) => line('warn', w));
  }

  if (notes.length > 0) {
    console.log('\nEditor translation coverage (English fills the rest, per key):');
    notes.forEach((n) => console.log(n));
  }

  if (glossaryNotes.length > 0) {
    console.log('\nGlossary enforcement:');
    glossaryNotes.forEach((n) => console.log(n));
  }

  if (weekdayNotes.length > 0) {
    console.log('\nRunning-text weekdays:');
    weekdayNotes.forEach((n) => console.log(n));
  }

  if (separatorNotes.length > 0) {
    console.log('\nTime-text separators:');
    separatorNotes.forEach((n) => console.log(n));
  }

  const summary =
    `\n${languageCount} languages, ${fieldCount} editor fields, ` +
    `${registryCount} page-registry strings, ` +
    `${optionCount} dropdown options — ` +
    `${errors.length} error(s), ${warnings.length} warning(s).`;
  console.log(summary);

  if (errors.length > 0) return 1;
  if (STRICT && warnings.length > 0) {
    console.log('Failing because --strict was passed.');
    return 1;
  }
  console.log('i18n wiring and editor strings are consistent.');
  return 0;
}

// ---------------------------------------------------------------------------

/**
 * A language's weekdays as CLDR writes them inside a date, Sunday first, through `Intl`.
 *
 * That is CLDR's format form, the one running text takes, rather than its stand-alone form,
 * and the difference is not academic: Latvian capitalizes the stand-alone "Svētdiena" and
 * writes "svētdiena" inside a date. `fullDaysOfWeek` is only ever rendered mid-sentence, so
 * the format form is the one to compare it with.
 *
 * CLDR replaced Day.js as this oracle because Day.js capitalizes Catalan and Romanian
 * weekdays, which both languages write in lower case, so a capitalized `fullDaysOfWeek` in
 * either passed unseen while seven others warned. Day.js remains the card's source for
 * relative times only.
 *
 * @param code - A card language code
 * @returns Seven weekday names, or null when `Intl` has no data for the language and would
 *   answer in another one
 */
export function cldrRunningTextWeekdays(code) {
  let format;
  try {
    format = new Intl.DateTimeFormat(code, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return null;
  }
  const asked = new Intl.Locale(code).language;
  if (new Intl.Locale(format.resolvedOptions().locale).language !== asked) return null;

  // 4 January 2026 is a Sunday, which is index 0 in `fullDaysOfWeek` too.
  const names = [];
  for (let day = 0; day < 7; day++) {
    const parts = format.formatToParts(Date.UTC(2026, 0, 4 + day, 12));
    const weekday = parts.find((part) => part.type === 'weekday')?.value;
    if (!weekday) return null;
    names.push(weekday);
  }
  return names;
}

/**
 * The first weekday a card language capitalizes where CLDR writes it in lower case.
 *
 * One direction only: a capitalized card value against a lower-case CLDR one. The reverse,
 * a lower-case card value where CLDR capitalizes, is the running-text form standing in the
 * card for whatever CLDR does in its own dates, and says nothing wrong about the card.
 *
 * @param code - A card language code
 * @param fullDaysOfWeek - The language's `fullDaysOfWeek`
 * @returns `[card value, CLDR value]` for the first mismatch, null when there is none, or
 *   undefined when the two cannot be compared
 */
export function capitalizedRunningTextWeekday(code, fullDaysOfWeek) {
  const cldr = cldrRunningTextWeekdays(code);
  if (!cldr || !Array.isArray(fullDaysOfWeek) || fullDaysOfWeek.length !== 7) return undefined;
  return capitalizedAgainst(fullDaysOfWeek, cldr);
}

/**
 * The first weekday capitalized in `days` where `oracle` has it in lower case.
 *
 * Kept apart from the CLDR lookup so its rule can be tested against fixed weekdays rather
 * than whatever CLDR the runtime ships.
 *
 * @param days - Seven weekday names, Sunday first
 * @param oracle - Seven reference names in the same order
 * @returns `[days value, oracle value]` for the first mismatch, or null
 */
export function capitalizedAgainst(days, oracle) {
  const upper = (text) =>
    typeof text === 'string' &&
    text.length > 0 &&
    text[0] === text[0].toUpperCase() &&
    text[0] !== text[0].toLowerCase();
  const index = days.findIndex((value, i) => upper(value) && !upper(oracle[i]));
  return index === -1 ? null : [days[index], oracle[index]];
}

/**
 * `fullDaysOfWeek` is always running text after `multiDay`, so it takes the lower case CLDR
 * gives a weekday inside a date wherever the language has one. `months` is not checked: the
 * month in that sentence is the browser's own, CLDR's by construction, and the array is the
 * date column's label. It reaches the sentence only where the browser has no data for the
 * language, and there it does so in the form it always had.
 *
 * A warning rather than an error, because the oracle is the runtime's CLDR rather than
 * anything in this repository: a Node release that changed a language's casing would
 * otherwise fail an unrelated pull request.
 *
 * @param languages - Language files on disk, keyed by lowercased code
 */
function checkRunningTextWeekdayCase(languages) {
  let compared = 0;
  const mismatched = [];

  for (const [code, { file, data }] of languages) {
    const mismatch = capitalizedRunningTextWeekday(code, data.fullDaysOfWeek);
    if (mismatch === undefined) {
      warn(
        `languages/${file}`,
        'weekday casing was not checked -- Intl has no CLDR data for this language, or ' +
          'fullDaysOfWeek is not seven names',
      );
      continue;
    }
    compared += 1;
    if (mismatch) mismatched.push([file, mismatch]);
  }

  weekdayNotes.push(
    `  ${compared} of ${languages.size} languages compared with CLDR ${process.versions.cldr} ` +
      `through Intl; ${mismatched.length} capitalize a weekday CLDR writes in lower case.`,
  );

  // A zero must mean "all agree", never "nothing was examined": a Node built without full
  // ICU answers every language in English.
  if (compared === 0) {
    error(
      'languages/',
      'weekday-case check compared no languages -- Intl has no CLDR data for any of them',
    );
    return;
  }

  for (const [file, [got, want]] of mismatched) {
    warn(
      `languages/${file}`,
      `fullDaysOfWeek is capitalized (${got}) where CLDR writes a weekday inside a date in ` +
        `lower case (${want}). The array is only ever rendered mid-sentence after multiDay, ` +
        `so it takes the running-text form -- and the form multiDay governs, which is not ` +
        `always CLDR's: cs/hr/pl/sk/sl "do" and lt "iki" take the genitive ("do pondělí", ` +
        `"do poniedziałku"), lv "līdz" the dative, et "kuni" the terminative, and Finnish ` +
        `"päättyy" CLDR's essive. ` +
        `tests/translations.test.ts pins each language's forms. The months array is the ` +
        `date column's label, since the browser writes the month in the sentence wherever ` +
        `it has the language, so it is deliberately not checked and must not be "fixed" ` +
        `alongside it`,
    );
  }
}

/**
 * What is wrong with a language's `separator` by its shape alone, or null.
 *
 * The separator joins two clauses of an event's time, "All day, ends tomorrow", so it is
 * punctuation or space. Two shapes are errors, because no language means them: a letter or a
 * digit, since a word belongs in `multiDay` or `endsToday` where it can be placed, and a tab, a
 * line break or two spaces in a row. One is a warning: a separator that ends in neither a space
 * nor a full-width mark carrying its own runs into the word after it, ",ends tomorrow", which is
 * almost always a missing space, though a language could join with an unspaced dash. Chinese
 * "，" and Thai " " pass both.
 *
 * Kept apart from the language files so its rule can be tested against fixed strings.
 *
 * @param separator - A language's `separator`
 * @returns `{ severity, message }`, or null
 */
export function separatorProblem(separator) {
  if (typeof separator !== 'string' || separator === '') return null;
  if (/[\p{L}\p{N}]/u.test(separator)) {
    return {
      severity: 'error',
      message: 'holds a letter or a digit -- a word belongs in multiDay or endsToday, not here',
    };
  }
  if (/[\t\n\r\v\f]|\s{2}/.test(separator)) {
    return {
      severity: 'error',
      message: 'holds a tab, a line break or two spaces in a row',
    };
  }
  if (!/[\s\u3000-\u303f\uff01-\uff60]$/u.test(separator)) {
    return {
      severity: 'warning',
      message:
        'ends in neither a space nor a full-width mark, so it runs into the word after it ' +
        '(",ends tomorrow")',
    };
  }
  return null;
}

/**
 * What CLDR writes between the first two items of a list in a language, through `Intl`:
 * ", " in English, "、" in Chinese, a space in Thai.
 *
 * Not the same thing as `separator`, which joins two clauses: Chinese lists with "、" and joins
 * clauses with "，". What it does tell apart is a language whose punctuation is English's from
 * one whose punctuation is its own, which is what `separatorDisagreement` asks of it.
 *
 * @param code - A card language code
 * @returns The literal, or null when `Intl` has no data for the language and would answer in
 *   another one
 */
export function cldrListSeparator(code) {
  let format;
  try {
    format = new Intl.ListFormat(code, { type: 'conjunction', style: 'long' });
  } catch {
    return null;
  }
  if (
    new Intl.Locale(format.resolvedOptions().locale).language !== new Intl.Locale(code).language
  ) {
    return null;
  }
  const parts = format.formatToParts(['A', 'B', 'C']);
  return parts.find((part) => part.type === 'literal')?.value ?? null;
}

/**
 * Whether a language's `separator` and CLDR's list separator disagree about the language
 * writing English's ", ".
 *
 * One of them being ", " and the other not is the signal: Chinese and Thai wrote ", " here
 * while CLDR lists with "、" and " ", and both read wrongly. Two marks that differ from each
 * other but both from ", " agree, since a clause and a list may be punctuated differently.
 *
 * @param separator - A language's `separator`
 * @param cldr - What `cldrListSeparator` returned for it
 * @returns True when exactly one of the two is ", "
 */
export function separatorDisagreement(separator, cldr) {
  return (separator === ', ') !== (cldr === ', ');
}

/**
 * `separator` is checked by its shape (`separatorProblem`) and compared with CLDR's list
 * punctuation for the language (`separatorDisagreement`, a warning).
 *
 * The comparison is a warning for the reason the weekday check's is: the oracle is the
 * runtime's CLDR, and a Node release that changed a list pattern would otherwise fail an
 * unrelated pull request.
 *
 * Exported with its reporting passed in, so a test can hand it languages the repository does
 * not have and see what it reports.
 *
 * @param languages - Language files, keyed by lowercased code, as `readLanguageFiles` reads them
 * @param report - Where errors, warnings and the summary line go
 */
export function checkSeparators(
  languages,
  report = { error, warn, note: (line) => separatorNotes.push(line) },
) {
  let compared = 0;
  const disagreeing = [];

  for (const [code, { file, data }] of languages) {
    const problem = separatorProblem(data.separator);
    if (problem) {
      const say = problem.severity === 'error' ? report.error : report.warn;
      say(`languages/${file}`, `separator ${JSON.stringify(data.separator)} ${problem.message}`);
    }

    if (typeof data.separator !== 'string') continue;
    const cldr = cldrListSeparator(code);
    if (cldr === null) {
      report.warn(
        `languages/${file}`,
        'separator was not compared with CLDR -- Intl has no list data for this language',
      );
      continue;
    }
    compared += 1;
    if (separatorDisagreement(data.separator, cldr)) disagreeing.push([file, data.separator, cldr]);
  }

  report.note(
    `  separator compared with CLDR ${process.versions.cldr} list punctuation in ${compared} of ` +
      `${languages.size} languages; ${disagreeing.length} disagree about writing ", ".`,
  );

  if (compared === 0) {
    report.error(
      'languages/',
      'separator check compared no languages -- Intl has no CLDR list data',
    );
    return;
  }

  for (const [file, separator, cldr] of disagreeing) {
    report.warn(
      `languages/${file}`,
      `separator is ${JSON.stringify(separator)} where CLDR lists with ${JSON.stringify(cldr)}. ` +
        `One of the two is English's ", " and the other is not, so check what the language ` +
        `writes between two clauses, as in "All day, ends tomorrow": Chinese writes "，" ` +
        `(though it lists with "、"), Thai a space. tests/time-separator.test.ts pins each ` +
        `language's separator`,
    );
  }
}

/**
 * Editor string keys written as literals in code, rather than derived from the schema.
 *
 * `checkEditorStrings` reconciles the keys the *schema* implies — every field label,
 * every panel heading. But a panel can also resolve a string directly, and the width
 * table does: `lookup(ctx.language, 'width_table.at_least')` is a literal that no schema
 * walk can see, so those eight keys were reachable by no check at all.
 *
 * Missing, they now render humanized rather than as the raw key — but "At least" where a
 * sentence belongs is still wrong, and it is the kind of wrong nobody notices in a
 * language they do not read. Cheap to reconcile, so reconcile it.
 *
 * The chassis is the larger case. `element.ts` draws its own words through `_string`, and a
 * key mistyped there rendered humanized with every gate green until the scan learned that
 * idiom too.
 *
 * Only fully-literal keys are collected. A composed key — `` `${blockKey}.density` `` —
 * has no single spelling to look up, and those are already covered by the schema walk.
 */
/**
 * The keys of the swatches' English names (`colors.ts` › `swatchNameKey`), one per swatch.
 *
 * @param editor - The bundled editor modules
 * @returns The keys
 */
function colorNameKeys(editor) {
  return editor.SWATCH_TOKENS.map((token) => editor.swatchNameKey(token));
}

async function checkEditorKeysUsedInCode() {
  const { EDITOR_STRINGS } = await loadEditor();

  const dir = join(ROOT, 'src/rendering/editor');
  const sources = [];
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = join(at, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts')) sources.push(full);
    }
  };
  walk(dir);
  assertFound(sources, 'any editor sources', dir);

  // The idioms these appear in: a panel-local `t('literal')` helper wrapping `lookup`, a
  // direct `lookup(<lang>, 'literal')`, and the element's own `this._string(ctx, 'literal')`,
  // which draws every string the chassis renders outside a form. Only fully-literal keys — a
  // composed key such as `` `${blockKey}.density` `` has no single spelling to reconcile, and
  // the schema walk already covers the fields those build.
  const PATTERNS = [
    /\bt\(\s*'([^'`${}]+)'/g,
    /\blookup\(\s*[^,()]+,\s*'([^'`${}]+)'\s*[),]/g,
    /\b_string\(\s*[^,()]+,\s*'([^'`${}]+)'\s*[),]/g,
  ];
  const found = new Map();

  for (const file of sources) {
    if (file.endsWith('/strings.ts')) continue;

    const text = read(file);

    for (const pattern of PATTERNS) {
      for (const match of text.matchAll(pattern)) {
        if (!found.has(match[1])) found.set(match[1], `editor/${relative(dir, file)}`);
      }
    }
  }

  assertFound([...found.keys()], 'any literal translation keys', dir);

  // The color control names a swatch by its token and a theme color by its variable, through
  // tables rather than literals: those tables are its readers (`colors.ts`).
  const editor = await loadEditor();
  for (const key of colorNameKeys(editor)) {
    if (!found.has(key)) found.set(key, 'editor/colors.ts');
  }
  for (const key of Object.values(editor.COLOR_THEME_NAMES)) {
    if (!found.has(key)) found.set(key, 'editor/colors.ts');
  }
  // A profile's settings' search words, which search reads through its table (`search.ts` ›
  // `PROFILE_SETTINGS`).
  for (const key of editor.PROFILE_ALIAS_KEYS) {
    if (!found.has(`${key}.aliases`)) found.set(`${key}.aliases`, 'editor/search.ts');
  }

  // Keys under a prefix held to its readers are used only where a literal or the registry names
  // them; the prefix alone, which makes every other chassis key reachable, does not vouch here.
  const registry = readRegistryKeys(editor);
  const held = Object.keys(EDITOR_STRINGS).filter((key) =>
    editor.REFERENCED_STRINGS.some((prefix) => key.startsWith(`${prefix}.`)),
  );
  assertFound(held, 'any strings under the prefixes held to their readers', dir);
  for (const key of held) {
    if (found.has(key) || registry.named.has(key) || registry.titles.has(key)) continue;
    error(
      'editor/strings.ts',
      `defines \`${key}\`, which no code looks up by that literal and no registry table names — ` +
        'it is translation work for a string nothing draws',
    );
  }

  for (const [key, where] of [...found].sort()) {
    if (!(key in EDITOR_STRINGS)) {
      error(
        where,
        `looks up \`${key}\`, which no English string defines — it renders as ` +
          `"${humanKey(key)}" in every language, including English`,
      );
    }
  }

  return found.size;
}

async function main() {
  const languages = readLanguageFiles();
  const localize = readLocalizeWiring();
  const dayjsWiring = readDayjsWiring();

  checkLanguageParity(languages);
  checkTodoStrings(languages);
  checkBuiltInCardLanguages();
  checkLocalizeWiring(languages, localize);
  await checkCardLanguageList(languages);
  checkNoEditorSectionsOnEagerPath(languages);
  checkDayjsWiring(localize.entries, dayjsWiring);

  const editorCounts = await checkEditorStrings();
  const optionCount = await checkEditorOptions();
  await checkEditorKeysUsedInCode();
  await checkEditorTranslations(languages);
  await checkEnGbDerivation();
  const glossary = readGlossary();
  await checkTranslationQuality(languages, glossary);
  reportGlossaryReach(glossary, (await loadEditor()).EDITOR_STRINGS);
  checkRunningTextWeekdayCase(languages);
  checkSeparators(languages);

  process.exit(report(languages.size, editorCounts, optionCount));
}

// Run as a script, but not when a test imports the rules above. Real paths on both sides,
// because a gate that misjudged this through a symlink would exit 0 having checked nothing.
const invokedDirectly =
  process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));

if (invokedDirectly) main();
