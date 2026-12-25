/**
 * Editor-local workspaces, independent of the card's displayed view.
 */

import { isSet as holdsValue } from './synthetic';
import { DEFAULT_CONFIG } from '../../config/config';
import type * as Types from '../../config/types';
import { OVERRIDE_BLOCK_BY_VIEW, VIEWS, resolveViewOption } from '../../config/view';
import { DRAWN_VIEWS } from '../../config/views';
import { hasOwn, isConfigBlock } from '../../utils/helpers';

/**
 * A workspace is a place values are written, which is not the same thing as a view.
 *
 * Three of the four name a view and write into that view's block. `'shared'` names the
 * top level — the fallback after a view's overrides and built-in defaults — so it is a real
 * destination with no view behind it. It was deleted once, in the editor rework's Stage 5,
 * on the correct finding that it was byte-identical to List; that was true only because
 * list's keys lived at the top level. `list:` is what gives it a job.
 */
export type EditorWorkspace = Types.EffectiveView | 'shared';

export const WORKSPACES: ReadonlyArray<EditorWorkspace> = ['shared', ...VIEWS];

/**
 * What a page of the editor is for: a layout as the card names it, or Layout Defaults. Two views draw
 * Agenda's modes, so its pages are built in two workspaces; every other scope is one of its own.
 */
export type Scope = 'agenda' | Exclude<EditorWorkspace, 'list' | 'column' | 'year'>;

/** The views that draw Agenda's modes, the one most of its fields are built in first. */
export const AGENDA_VIEWS = ['list', 'column'] as const satisfies ReadonlyArray<EditorWorkspace>;

/**
 * Whether a view, or the workspace that edits it, is one of Agenda's.
 *
 * @param view - The view
 * @returns `true` where it is
 */
export const isAgendaView = (view: unknown): view is (typeof AGENDA_VIEWS)[number] =>
  AGENDA_VIEWS.some((each) => each === view);

/** A layout as the switcher's checkboxes name it: Agenda for the views that draw its modes. */
export type SwitcherLayout = 'agenda' | Exclude<Types.EffectiveView, 'list' | 'column'>;

/**
 * The layout a view draws, as the switcher's checkboxes name it.
 *
 * @param view - The view
 * @returns Agenda for List's and Day Cards', the view itself for any other
 */
export const switcherLayout = (view: Types.EffectiveView): SwitcherLayout =>
  isAgendaView(view) ? 'agenda' : (view as SwitcherLayout);

/** The checkboxes, in the switcher's order. */
export const SWITCHER_LAYOUTS: ReadonlyArray<SwitcherLayout> = [
  ...new Set(DRAWN_VIEWS.map(switcherLayout)),
];

/** The layouts with pages, in the switcher's order. */
export const LAYOUT_SCOPES = ['agenda', 'grid', 'month'] as const satisfies ReadonlyArray<Scope>;

/**
 * The scope a workspace's values are edited in.
 *
 * @param workspace - The workspace
 * @returns Its scope: Agenda for List and Columns, and for Year, which no page shows yet
 */
export function scopeOf(workspace: EditorWorkspace): Scope {
  return isAgendaView(workspace) || workspace === 'year' ? 'agenda' : workspace;
}

/** A layout as a page of the editor names it, or one of Agenda's two views where only that is meant. */
export type Named = EditorWorkspace | 'agenda';

/**
 * Views as a page names them: Agenda for its two together, one of them by itself.
 *
 * @param views - The views, in the switcher's order
 * @returns The names
 */
export function namedAs(views: ReadonlyArray<Types.EffectiveView>): ReadonlyArray<Named> {
  if (!AGENDA_VIEWS.every((view) => views.includes(view))) return views;
  return ['agenda', ...views.filter((view) => !isAgendaView(view))];
}

/**
 * The workspaces a scope's fields are built in, the one most of them are in first.
 *
 * @param scope - The scope
 * @returns The workspaces
 */
export function workspacesOf(scope: Scope): ReadonlyArray<EditorWorkspace> {
  return scope === 'agenda' ? AGENDA_VIEWS : [scope];
}

/**
 * The view a workspace edits, or `undefined` for the shared top level.
 *
 * 🚨 The one function every workspace-to-view decision goes through. Widening
 * `EditorWorkspace` makes the compiler name each place `'shared'` cannot flow, but it is
 * silent about the places that merely *read* a workspace and happen to typecheck — so the
 * answer to a compiler error here is a decision about what Shared means, never a cast.
 *
 * @param workspace - Editing workspace
 * @returns The view being edited, or `undefined` when the shared base is
 */
export function viewForWorkspace(workspace: EditorWorkspace): Types.EffectiveView | undefined {
  return workspace === 'shared' ? undefined : workspace;
}

/**
 * Resolves an option for conditional controls without treating Shared as List.
 *
 * @param config - Configuration available to the schema
 * @param key - Shared view option that gates another control
 * @param workspace - Destination being edited, not the schema's base view
 * @returns The shared root value or the selected view's resolved value
 */
export function resolveWorkspaceOption<
  K extends keyof Types.SharedViewOverrides & keyof Types.Config,
>(config: Readonly<Types.Config>, key: K, workspace: EditorWorkspace): Types.Config[K] {
  const view = viewForWorkspace(workspace);
  return view === undefined ? config[key] : resolveViewOption(config, key, view);
}

/**
 * The view a workspace's *panels* are built as. Never `undefined`.
 *
 * Distinct from {@link viewForWorkspace} because a schema builder needs a view even where
 * a destination does not exist. Shared answers `'list'`, and the choice is load-bearing
 * rather than arbitrary: list is the base every other view widens — it registers no
 * divergent defaults and no keys of its own — so building as list yields the panel shape
 * that makes no view-specific claim. `appliesToSharedBase` then narrows the fields to the
 * ones more than one view reads.
 *
 * 🚨 Do not answer this with the card's displayed view. Panel builders branch on it —
 * `layoutSchema` drops the whole day/event spacing row for grid — so Shared would offer a
 * different set of shared options depending on what the card happened to be displaying,
 * and a value the user set on a list card would vanish from the surface that set it the
 * moment they switched the card to grid.
 *
 * @param workspace - Editing workspace
 * @returns The view its schema is built as
 */
export function baseViewForWorkspace(workspace: EditorWorkspace): Types.EffectiveView {
  return workspace === 'shared' ? 'list' : workspace;
}

/**
 * Whether a value names an editor workspace.
 *
 * @param value - Value to test
 * @returns Whether the value is a supported workspace
 */
export function isWorkspace(value: unknown): value is EditorWorkspace {
  return WORKSPACES.some((workspace) => workspace === value);
}

/**
 * Top-level keys the scope control does not count for All Layouts: what the card is, its
 * calendars and its layout each have a control of their own above the settings.
 */
const UNCOUNTED_ROOT_KEYS: ReadonlySet<string> = new Set([
  'type',
  'entities',
  'view',
  'config_version',
  'card_id',
]);

/** The keys of the view blocks. */
export const BLOCK_KEYS: ReadonlySet<string> = new Set(Object.values(OVERRIDE_BLOCK_BY_VIEW));

/**
 * Nested groups a layout's page edits in that layout's own block: `weather:` is drawn per layout,
 * so its fields keep their path (`weather.position`) and are stored under the block of the layout
 * being edited (`time_grid.weather.position`). All Layouts offers none of them.
 */
export const LAYOUT_GROUPS: ReadonlySet<string> = new Set(['weather']);

/**
 * Whether a nested field has a copy per layout: inside a view block, or in a layout group.
 *
 * @param dataPath - The field's enclosing data keys
 * @returns `true` when its value can differ between layouts
 */
export function isLayoutCopyPath(dataPath: ReadonlyArray<string>): boolean {
  return dataPath.length > 0 && (BLOCK_KEYS.has(dataPath[0]) || LAYOUT_GROUPS.has(dataPath[0]));
}

/**
 * Where a nested field is stored in a scope: at its own path, or for a layout group under the
 * block of the layout being edited.
 *
 * @param dataPath - The field's enclosing data keys
 * @param workspace - The scope
 * @returns The stored path, or `undefined` for a layout group in All Layouts, which stores none
 */
export function storedPath(
  dataPath: ReadonlyArray<string>,
  workspace: EditorWorkspace,
): ReadonlyArray<string> | undefined {
  if (dataPath.length === 0 || !LAYOUT_GROUPS.has(dataPath[0])) return dataPath;
  const view = viewForWorkspace(workspace);
  return view === undefined ? undefined : [OVERRIDE_BLOCK_BY_VIEW[view] as string, ...dataPath];
}

/**
 * How many values the YAML stores in a scope: a layout's own block, or for All Layouts the
 * card's own top-level settings. Read from the YAML as stored, never from the merged
 * configuration, which carries every default.
 *
 * @param raw - Configuration as the YAML holds it
 * @param workspace - The scope
 * @returns The count, shown as "Set: N"
 */
export function storedCount(
  raw: Readonly<Record<string, unknown>>,
  workspace: EditorWorkspace,
): number {
  const view = viewForWorkspace(workspace);
  if (view !== undefined) {
    const blockKey = OVERRIDE_BLOCK_BY_VIEW[view];
    const block = blockKey === undefined ? undefined : raw[blockKey];
    return isConfigBlock(block) ? Object.values(block).filter(holdsValue).length : 0;
  }
  return Object.entries(raw).filter(
    ([key, value]) =>
      !UNCOUNTED_ROOT_KEYS.has(key) &&
      !BLOCK_KEYS.has(key) &&
      hasOwn(DEFAULT_CONFIG, key) &&
      holdsValue(value),
  ).length;
}
