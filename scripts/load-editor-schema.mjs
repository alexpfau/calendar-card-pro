#!/usr/bin/env node
/**
 * Loads the editor's schema modules as real JavaScript.
 *
 * `check-i18n.mjs` reconciles the editor's string table against the fields that use it, and
 * against the page registry and gate table that name strings and configurations of their own.
 * The editor schema is DOM-free, so this can bundle and import it without a browser.
 */

import { build } from 'esbuild';

/**
 * Bundles a set of named exports from the editor and returns the live module.
 *
 * @param root - Repository root
 * @returns The bundled module's exports
 */
export async function loadEditorModule(root) {
  return load(
    root,
    `
        export { PANELS, walkSchema } from './src/rendering/editor/panels.js';
        export { panelSubforms, chassisSubforms, CHASSIS_STRINGS, REFERENCED_STRINGS } from './src/rendering/editor/subforms.js';
        export { PAGES, OVERVIEW_FIELDS, ENTRY_GROUPS, TODO_LIST_GROUPS, TODO_LIST_PAGE, FAMILIES, CALENDARS_BLOCK } from './src/rendering/editor/pages.js';
        export { GATES, ENTRY_GATES, KIND_GATES, corpus, freshTodoConfig, whenKeyOf } from './src/rendering/editor/gates.js';
        export { schemaCtx } from './src/rendering/editor/field-index.js';
        export { HA_TAB_KEYS, PROFILE_ALIAS_KEYS } from './src/rendering/editor/search.js';
        export { EDITOR_STRINGS } from './src/rendering/editor/strings.js';
        export { COLOR_THEME_NAMES, SWATCH_TOKENS, swatchNameKey } from './src/rendering/editor/colors.js';
        export { LABELED_ACTIONS, cardActionLabelKey } from './src/rendering/editor/schemas/actions.js';
        export { EDITOR_LANGUAGE_STRINGS } from './src/rendering/editor/translations/index.js';
        export { EDITOR_HELD_STRINGS } from './src/rendering/editor/translations/held.js';
        export { EDITOR_LANGUAGE_FILES } from './src/rendering/editor/translations/files.js';
        // The editor holds only British English until a language's file loads; a gate reads
        // every language at once, as though each had loaded.
        import { EDITOR_LANGUAGE_STRINGS as registry } from './src/rendering/editor/translations/index.js';
        import { EDITOR_HELD_STRINGS as held } from './src/rendering/editor/translations/held.js';
        Object.assign(held, registry);
        export { humanize, lookup, qualifiedKey } from './src/rendering/editor/localize.js';
        export { SYNTHETIC_FIELDS } from './src/rendering/editor/synthetic.js';
        export { DEFAULT_CONFIG } from './src/config/config.js';
        export { VIEWS, VIEW_SCOPE, ENTITY_VIEW_SCOPE } from './src/config/view.js';
        export { CARD_LANGUAGES } from './src/translations/language-codes.js';
      `,
  );
}

/**
 * The card's own tables of v8's layouts and their defaults, for `check-docs.mjs` to hold the reference
 * to. DOM-free as the editor's.
 *
 * @param root - Repository root
 * @returns The bundled module's exports
 */
export function loadConfigTables(root) {
  return load(
    root,
    `
        export { LAYOUTS, appliesToMode, displayOptions, isDisplayOption } from './src/config/v8/layouts.js';
        export { V8_KEYS } from './src/config/v8/types.js';
        export { NARROW_BELOW } from './src/config/v8/resolve.js';
        export { WEEKS_SHOWN, YEAR_ROWS } from './src/config/v8/runtime.js';
        export { OVERLAY_DEFAULTS } from './src/config/overlay.js';
        export {
          AGENDA_KEYS, COLUMN_DEFAULTS, COLUMN_DEFAULT_OVERRIDES, COLUMN_MIN_DAYS_DEFAULT,
          MONTH_DEFAULTS, MONTH_DEFAULT_OVERRIDES,
          TIME_GRID_DEFAULTS, TIME_GRID_DEFAULT_OVERRIDES,
        } from './src/config/view.js';
      `,
  );
}

/** Bundles an entry written here and imports it. */
async function load(root, contents) {
  const result = await build({
    stdin: {
      contents,
      resolveDir: root,
      sourcefile: 'docs-and-i18n-entry.ts',
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    // `node` enables package resolution for schema icon imports; the bundle uses no Node API.
    platform: 'node',
    target: 'es2022',
    logLevel: 'silent',
  });

  const code = result.outputFiles[0].text;

  // Import as a data URL so the check writes no generated file.
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
