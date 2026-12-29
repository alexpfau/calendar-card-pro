/**
 * Projects one editing workspace and routes only changes made by its rendered controls.
 */

import type { HaFormSchema, SelectorSchema } from './ha-form';
import { idleReturnFormBlock } from './idle-return';
import * as LayoutLines from './layout-lines';
import { foldsWhileTyped, normalizeFieldValue, normalizeRootValue, optionPath } from './normalize';
import { walkSchema } from './panels';
import * as Synthetic from './synthetic';
import { todoOnly, todoSetupOf, todosApply } from './todos';
import * as Value from './value';
import {
  BLOCK_KEYS,
  type EditorWorkspace,
  LAYOUT_GROUPS,
  type SwitcherLayout,
  storedPath,
  switcherLayout,
  viewForWorkspace,
} from './workspace';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import * as Helpers from '../../utils/helpers';
import { weatherEntityOf } from '../../utils/weather-position';

export interface WorkspaceField {
  node: SelectorSchema;
  path: ReadonlyArray<string>;
  labelPath: ReadonlyArray<string>;
}

export interface FormFrame {
  workspace: EditorWorkspace;
  schema: ReadonlyArray<HaFormSchema>;
  data: Record<string, unknown>;
}

/**
 * Enumerates inputs by their configuration path rather than their label groups.
 *
 * @param schema - Rendered schema
 */
export function* workspaceFields(schema: ReadonlyArray<HaFormSchema>): Generator<WorkspaceField> {
  for (const { node, path, dataPath } of walkSchema(schema)) {
    if ('selector' in node) yield { node, path: dataPath, labelPath: path };
  }
}

/**
 * The destination for one real option in an editing workspace.
 *
 * @param key - Real option name
 * @param workspace - Workspace the emitting form was rendered for
 * @returns View block key, or undefined for shared/root storage
 */
export function destination(
  key: string,
  workspace: EditorWorkspace,
): keyof Types.Config | undefined {
  const view = viewForWorkspace(workspace);
  // Shared *is* the root. Every key edited there is written at the top level, which is
  // what makes it the one workspace that can still author a value for all three views.
  if (view === undefined) return undefined;

  return ViewConfig.routeForKey(key, view) === 'block'
    ? ViewConfig.viewBlockFor(view)?.blockKey
    : undefined;
}

const storedBlocks = Helpers.memoizeLast((config: Readonly<Types.Config>) =>
  Value.storedViewBlocks(config),
);

const AGENDA_KEYS: ReadonlyArray<string> = ViewConfig.AGENDA_KEYS;

/**
 * Describes the source behind a projected control, without claiming implicit values were authored.
 *
 * @param config - Raw merged configuration
 * @param workspace - Editing workspace
 * @param name - Schema field name
 * @returns The source category, omitted for Shared and editor navigation
 */
export function valueSource(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  name: string,
): 'card' | 'inherited' | 'default' | 'own' | undefined {
  const view = viewForWorkspace(workspace);
  // Shared has nothing to be sourced *from*: it is the base every other answer refers to,
  // so labeling its controls would say "this value comes from here" on every row.
  if (view === undefined) return undefined;

  const block = ViewConfig.viewBlockFor(view);
  if (!block || name === 'view') return undefined;
  const keys = Synthetic.configKeysForField(name);
  if (!keys.some((key) => destination(key, workspace) === block.blockKey)) return 'card';
  const stored = storedBlocks(config)[block.blockKey];
  if (Helpers.isConfigBlock(stored) && keys.some((key) => Helpers.hasOwn(stored, key)))
    return 'own';
  // A line for all of Agenda or the whole card counts over a default of the layout's own.
  return keys.some(
    (key) =>
      (ViewConfig.isBlockOnly(key, view) && !AGENDA_KEYS.includes(key)) ||
      ((AGENDA_KEYS.includes(key) || ViewConfig.hasDivergentDefault(key, view)) &&
        !inheritsLine(config, view, key)),
  )
    ? 'default'
    : 'inherited';
}

/**
 * Whether a layout takes an option from a line written for more than it: for all of Agenda, or for
 * the whole card over a default of the layout's own.
 *
 * @param config - Merged configuration, or the stored one
 * @param view - The layout
 * @param key - The option
 * @returns `true` where one decides
 */
export function inheritsLine(config: object, view: Types.EffectiveView, key: string): boolean {
  return LayoutLines.inheritedLine(config as Record<string, unknown>, view, key) !== undefined;
}

/**
 * The pending-text key for a field, shared only when its storage is shared.
 *
 * @param name - Form field
 * @param workspace - Editing workspace
 * @param path - Enclosing data keys, when the field is nested
 * @returns Root or block-qualified pending key
 */
export function pendingKey(
  name: string,
  workspace: EditorWorkspace,
  path: ReadonlyArray<string> = [],
): string {
  // A layout group's text is held where it is stored: `list.weather.date.icon_size`.
  if (path.length > 0) return [...(storedPath(path, workspace) ?? path), name].join('.');
  const destinations = Synthetic.configKeysForField(name).map((key) => destination(key, workspace));
  const block = destinations[0];
  return block !== undefined && destinations.every((candidate) => candidate === block)
    ? `${block}.${name}`
    : name;
}

/**
 * Resolves the values schema builders and synthetic controls should describe, once for each
 * configuration and workspace: the plan asks it of every option of a page or of the search. The
 * result is shared, so nothing may change it.
 *
 * @param config - Authored configuration merged with root defaults
 * @param workspace - Editing workspace
 * @returns A separate effective configuration; the authored one is untouched
 */
export const workspaceConfig: (
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
) => Types.Config = Helpers.memoizeByIdentity((config, workspace) =>
  resolveWorkspace(config, workspace),
);

/** What Agenda alone reads, which its views' blocks hold and no option of the card stands behind. */
function agendaLines(
  root: Readonly<Types.Config>,
  view: Types.EffectiveView | undefined,
): Partial<Types.AgendaOverrides> {
  if (view === undefined || !ViewConfig.isBlockOnly('week_separator_label', view)) return {};
  const agendas = view as 'list' | 'column';
  return {
    week_separator_label: ViewConfig.namesWeeks(root, agendas),
    weekend_background_color: ViewConfig.weekendDateColor(root, agendas),
  };
}

/** What {@link workspaceConfig} answers, worked out anew. */
function resolveWorkspace(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  read: object = LayoutLines.paged(config),
): Types.Config {
  const root = Config.normalizeLengthOptions(
    Config.normalizeNumericOptions({
      ...Config.DEFAULT_CONFIG,
      // Where a reset has taken the day's line away, what stands in for it.
      ...Value.dayTapShown(config as unknown as Record<string, unknown>),
      ...read,
    }),
  );
  // Shared shows the base itself, so no block is resolved over it and `view` keeps the
  // card's own value — the schema builders read that to decide what a preview looks like,
  // and the shared base does not have a layout of its own to claim.
  const view = viewForWorkspace(workspace);
  const effective = view === undefined ? root : ViewConfig.resolveEffectiveConfig(root, view);
  const normalized = Object.fromEntries(
    Object.entries(effective).map(([key, value]) => [key, normalizeRootValue(key, value)]),
  );
  // An empty line for it is an answer to the card, which its control has to show.
  const scroll = ViewConfig.scrolling(effective.scroll);
  return {
    ...effective,
    ...normalized,
    ...agendaLines(root, view),
    scroll,
    view: view ?? root.view,
  };
}

/**
 * The layout a card opens in, as the card reads it: its `view`, or List where that is missing or
 * names no layout (`ViewConfig.validateView`). Under `view: todos` on a card with lists and a
 * calendar it is the layout a calendar choice returns to, the first the switcher's list writes
 * (`TodoSetup.returnLayout`), as the card rewrites it (spec §2.2); on a card without lists that
 * view names no layout. The editor's chips and its form data both read it here, so the two cannot
 * disagree about which layout the switcher always offers.
 *
 * @param config - The card's configuration
 * @returns The starting layout
 */
export function startingView(config: Readonly<Types.Config>): Types.EffectiveView {
  const view = ViewConfig.VIEWS.find((each) => each === config.view);
  if (view) return view;
  const setup = (config.view as unknown) === 'todos' ? todoSetupOf(config) : undefined;
  // Read whether or not the card starts on To-dos: under `todos.view_in: full_size` it does not,
  // and still opens in that layout.
  return setup?.kind === 'mixed' ? setup.returnLayout : 'list';
}

/**
 * The layout the switcher always offers for being the start: Year where the card opens in it, whose
 * settings are the whole card's, else {@link startingView}.
 *
 * @param config - The card's configuration
 * @returns The layout whose checkbox stays checked
 */
export function switcherStart(config: Readonly<Types.Config>): Types.EffectiveView {
  return (config.view as unknown) === 'year' ? 'year' : startingView(config);
}

/**
 * What the card opens in as Starting Layout offers it: Agenda once for all of its modes, or To-dos.
 *
 * @param config - The card's configuration
 * @returns The layout, or `todos`
 */
export const startingLayout = (config: Readonly<Types.Config>): SwitcherLayout | 'todos' =>
  todoSetupOf(config).startsOnTodos || ((config.view as unknown) === 'todos' && todoOnly(config))
    ? 'todos'
    : switcherLayout(switcherStart(config));

/** What {@link workspaceFormData} has another value for than the option's own. */
const FORM_KEYS: ReadonlySet<string> = new Set([
  ...BLOCK_KEYS,
  ...Object.keys(Synthetic.SYNTHETIC_FIELDS),
  ...['weather', 'weather_entity', 'toolbar', 'overlay', 'idle_return', 'todos', 'starting_layout'],
  Value.NARROW_KEY,
  LayoutLines.YEAR_KEY,
]);

/**
 * Whether a workspace's form shows an option of the card as {@link shownOption} reads it, with no
 * wording or block of the form's own.
 *
 * @param name - A member of the card's own form
 * @returns True where the two agree
 */
export const isPlainOption = (name: string): boolean => !FORM_KEYS.has(name);

/** The card as one workspace reads it, without the other layouts' blocks. */
const readIn = Helpers.memoizeByIdentity(
  (config: Readonly<Types.Config>, workspace: EditorWorkspace): Types.Config =>
    resolveWorkspace(config, workspace, LayoutLines.pagedIn(config, viewForWorkspace(workspace))),
);

/**
 * One option as a workspace's form shows it, without the rest of the form: a page of rows asks this of
 * a configuration for each of them, and a page of settings asks many of one configuration.
 *
 * @param config - Raw merged configuration
 * @param workspace - Editing workspace
 * @param name - A plain option ({@link isPlainOption})
 * @returns What {@link workspaceFormData} holds under that name
 */
export function shownOption(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  name: string,
): unknown {
  return readIn(config, workspace)[name as keyof Types.Config];
}

/**
 * Builds full form data while leaving write destinations to the router.
 *
 * @param config - Raw merged configuration
 * @param workspace - Editing workspace
 * @param pending - All held text, qualified by storage scope
 * @returns Effective form data with independently scoped raw text
 */
export function workspaceFormData(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  pending: Synthetic.PendingValues = {},
): Record<string, unknown> {
  const projected = workspaceConfig(config, workspace);
  const read = LayoutLines.paged(config);
  const blocks = Object.fromEntries(
    ViewConfig.VIEWS.flatMap((view) => {
      const block = ViewConfig.viewBlockFor(view);
      if (!block) return [];
      const values = Value.VIEW_FORM_BLOCKS[view]?.(read);
      if (!values) return [];
      return [
        [
          block.blockKey,
          {
            ...Object.fromEntries(
              Object.entries(values).map(([key, value]) => [
                key,
                normalizeFieldValue(read, [block.blockKey], key, value),
              ]),
            ),
          },
        ],
      ];
    }),
  );
  const held: Record<string, string> = {};
  for (const name of Object.keys(Synthetic.SYNTHETIC_FIELDS)) {
    const key = pendingKey(name, workspace);
    if (pending[key] !== undefined) held[name] = pending[key];
  }
  // Worked out as they are first read: each composes the card anew, and most readers want one field
  // that is in none of them.
  let overlay: Record<string, unknown> | undefined;
  let narrow: Record<string, unknown> | undefined;
  let year: Record<string, unknown> | undefined;
  let data: Record<string, unknown> = {
    ...projected,
    ...blocks,
    weather: workspaceWeather(config, workspace),
    // The entity every layout draws from, wherever it is written.
    weather_entity: weatherEntityOf(config),
    // The card's own `view`, not the layout the page projects: the switcher always offers the
    // layout the card opens in, whatever layout is being edited.
    toolbar: Value.toolbarFormBlock({ ...projected, view: switcherStart(config) }),
    get overlay() {
      return (overlay ??= Value.overlayFormBlock(projected));
    },
    get [Value.NARROW_KEY]() {
      return (narrow ??= Value.narrowFormBlock(projected));
    },
    get [LayoutLines.YEAR_KEY]() {
      return (year ??= Value.yearFormBlock(config));
    },
    idle_return: idleReturnFormBlock((projected as { idle_return?: unknown }).idle_return),
    // The To-dos page's settings, each at the value the card reads, on a card with lists alone.
    ...(todosApply(config) ? { todos: Value.todosFormBlock(projected) } : {}),
    ...Synthetic.deriveSyntheticData(projected, held, viewForWorkspace(workspace)),
    starting_layout: startingLayout(config),
  };
  for (const [key, text] of Object.entries(pending)) {
    const parts = key.split('.');
    const name = parts[parts.length - 1];
    let path = parts.slice(0, -1);
    // A layout group's text, held under its layout's block, shows in that layout alone.
    if (path.length > 1 && BLOCK_KEYS.has(path[0]) && LAYOUT_GROUPS.has(path[1])) {
      if (storedPath(path.slice(1), workspace)?.[0] !== path[0]) continue;
      path = path.slice(1);
    }
    // A synthetic field's text, which the derived data above took. Asked of the key, not the
    // name alone, since a block's own option may share a synthetic field's name.
    if (Synthetic.isSyntheticKey(name) && key === pendingKey(name, workspace)) continue;
    const block = destination(name, workspace);
    if (path.length === 0 && block !== undefined) continue;
    const paths = [path];
    if (path.length === 1 && path[0] === block) paths.push([]);
    // Named by path, because a nested field's own name — `icon_size` — is not an option.
    const folds = foldsWhileTyped(optionPath(path, name), text);
    for (const target of paths) {
      // Keep "2" while the user types "24px", but never mask a changed effective value. A
      // size that would fold is the exception: it was held rather than written, and showing
      // the stored value in its place would erase what the user is halfway through typing.
      if (
        folds ||
        Value.deepEqual(
          normalizeFieldValue(read, target, name, text),
          normalizeFieldValue(read, target, name, atPath(data, target, name)),
        )
      ) {
        data = writePath(data, target, name, text);
      }
    }
  }
  return data;
}

/**
 * The part of a workspace's form data one form reads, as `ha-form` reads it (`getValue` in its
 * frontend): the value under each name its schema draws, within a named group only the names
 * its schema draws there, and through an unnamed or flattened group the names inside it. Handed this, a panel's form
 * receives new data only when something it draws moves, rather than whenever any field
 * anywhere does. `applyWorkspaceChange` reads a form's data and what it emits at its own fields'
 * paths alone, so nothing it routes is lost.
 *
 * @param data - The workspace's form data (`workspaceFormData`)
 * @param schema - The form's schema
 * @returns The form's data
 */
export function formDataFor(
  data: Readonly<Record<string, unknown>>,
  schema: ReadonlyArray<HaFormSchema>,
): Record<string, unknown> {
  const part: Record<string, unknown> = {};
  for (const node of schema) {
    if ('schema' in node && (node.name === '' || node.flatten)) {
      Object.assign(part, formDataFor(data, node.schema));
    } else if (!(node.name in data)) {
      continue;
    } else if ('schema' in node && Helpers.isConfigBlock(data[node.name])) {
      // Into a named group only as far as its schema draws: a field lifted out of Weather or the
      // toolbar is handed its own value, not the block's every sibling.
      part[node.name] = formDataFor(data[node.name] as Record<string, unknown>, node.schema);
    } else {
      part[node.name] = data[node.name];
    }
  }
  return part;
}

/**
 * A field in a form of its own, nested in named grids for its data path, so the form nests its data
 * exactly as the field's panel did (`schemas/common.ts` › `blockScope`). A named `grid` nests data
 * and not labels.
 *
 * @param node - The field
 * @param dataPath - Enclosing data keys, outermost first
 * @returns The one-field schema
 */
export function nestedSchema(node: HaFormSchema, dataPath: ReadonlyArray<string>): HaFormSchema[] {
  return dataPath.reduceRight<HaFormSchema[]>(
    (child, name) => [{ type: 'grid', name, column_min_width: '100%', schema: child }],
    [node],
  );
}

/**
 * Whether an option lives only in the block of the layout a workspace edits, with no top-level
 * counterpart: `min_days_to_show` on Columns' page, say.
 *
 * @param key - The option
 * @param workspace - Editing workspace
 * @returns `true` for a block's own option
 */
function isOnlyKey(key: string, workspace: EditorWorkspace): boolean {
  const view = viewForWorkspace(workspace);
  return view !== undefined && ViewConfig.isBlockOnly(key, view);
}

/**
 * The value under a key inside nested data.
 *
 * @param data - Form data or configuration
 * @param path - Enclosing data keys, outermost first
 * @param key - The key
 * @returns The value, or undefined where a step is missing
 */
export function atPath(data: unknown, path: ReadonlyArray<string>, key: string): unknown {
  let value = data;
  for (const part of [...path, key]) {
    value = Helpers.isConfigBlock(value) ? value[part] : undefined;
  }
  return value;
}

/**
 * A copy of nested data with one value replaced, the blocks above it copied and every other value
 * kept. An undefined value removes the key.
 *
 * @param data - Form data or configuration
 * @param path - Enclosing data keys, outermost first
 * @param key - The key
 * @param value - The new value
 * @returns The new data
 */
export function writePath<T extends object>(
  data: Readonly<T>,
  path: ReadonlyArray<string>,
  key: string,
  value: unknown,
): T {
  if (path.length > 0) {
    const [parent, ...rest] = path;
    const current = Helpers.isConfigBlock(data) ? data[parent] : undefined;
    const child = writePath(Helpers.isConfigBlock(current) ? current : {}, rest, key, value);
    return { ...data, [parent]: child };
  }
  const next = { ...data, [key]: value };
  if (value === undefined) delete next[key];
  return next;
}

/**
 * Applies only edits to fields the emitting form actually offered.
 *
 * Both sides are coerced before comparison. The frame's workspace is captured at
 * render time, so a delayed event cannot be redirected by a later workspace choice.
 *
 * @param config - Current authored configuration
 * @param frame - Emitting form's schema, workspace, and last emitted data
 * @param incoming - Whole merged data returned by ha-form
 * @param pending - Held synthetic text
 * @returns Updated raw configuration and held text
 */
export function applyWorkspaceChange(
  config: Readonly<Types.Config>,
  frame: Readonly<FormFrame>,
  incoming: Readonly<Record<string, unknown>>,
  pending: Synthetic.PendingValues,
): { config: Types.Config; pending: Record<string, string> } {
  let draft: Types.Config = { ...config };
  const held = { ...pending };
  for (const { node, path } of workspaceFields(frame.schema)) {
    const synthetic = path.length === 0 && Synthetic.isSyntheticKey(node.name);
    // A synthetic value field compares as the option it writes, so `300` and `300px` agree; a
    // mode over several options compares as itself, since its choices are no value of theirs and
    // an option that folds what it cannot use would read every choice as its default.
    const writes = synthetic ? Synthetic.configKeysForField(node.name) : [node.name];
    const comparisonKey = writes.length === 1 ? writes[0] : node.name;
    const previousRaw = atPath(frame.data, path, node.name);
    const nextRaw = atPath(incoming, path, node.name);
    if (node.name === 'past_event_opacity' && !Value.deepEqual(previousRaw, nextRaw)) {
      Config.validatePastEventOpacity(nextRaw, pendingKey(node.name, frame.workspace, path));
    }
    const read = LayoutLines.paged(config);
    const previous = normalizeFieldValue(read, path, comparisonKey, previousRaw);
    const next = normalizeFieldValue(read, path, comparisonKey, nextRaw);
    const option = optionPath(path, comparisonKey);
    const textChanged = 'text' in node.selector && !Value.deepEqual(previousRaw, nextRaw);
    const heldKey = pendingKey(node.name, frame.workspace, path);
    if (textChanged) delete held[heldKey];
    const rawText =
      textChanged && typeof nextRaw === 'string' && !Value.deepEqual(nextRaw, next)
        ? nextRaw
        : undefined;
    if (rawText !== undefined) held[heldKey] = rawText;
    // A size the card would fold is one still being typed — `2r` on the way to `2rem`. It is
    // held and not written, like any value that is invalid only while being typed, so the
    // stored size stays the last one that parsed instead of becoming the default (#620).
    if (rawText !== undefined && foldsWhileTyped(option, rawText)) continue;
    // A held size was never stored, so its folded value says nothing about what is: without
    // this, typing `6px` after `big` would compare equal to the default `big` folds to, and
    // leave a stored `10px` in place while the field read `6px`. Only when this field's text
    // moved — ha-form re-emits a held value untouched whenever another field changes.
    if (Value.deepEqual(previous, next) && !(textChanged && foldsWhileTyped(option, previousRaw))) {
      continue;
    }

    if (path.length > 0) {
      // A layout group is stored in the block of the layout being edited.
      const stored = storedPath(path, frame.workspace);
      if (stored !== undefined) draft = writePath(draft, stored, node.name, next);
      continue;
    }

    const projection = workspaceConfig(draft, frame.workspace);
    const applied = synthetic
      ? Synthetic.applySyntheticChange(
          node.name,
          next,
          projection,
          viewForWorkspace(frame.workspace),
        )
      : { changes: { [node.name]: next } };
    for (const [key, raw] of Object.entries(applied.changes)) {
      const block = destination(key, frame.workspace);
      // Synthetic "off" states mean the root default, not "inherit an enabled value".
      const value = normalizeRootValue(
        key,
        synthetic && block !== undefined && raw === undefined
          ? Config.DEFAULT_CONFIG[key as keyof Types.Config]
          : raw,
      );
      // A block's own option is not hoisted onto the projection, so it is compared where it is
      // stored, or a synthetic clearing one would read as no change.
      const current =
        block !== undefined && isOnlyKey(key, frame.workspace)
          ? atPath(projection as unknown as Record<string, unknown>, [block], key)
          : projection[key as keyof Types.Config];
      if (synthetic && Value.deepEqual(value, normalizeRootValue(key, current))) continue;
      draft = writePath(draft, block ? [block] : [], key, value);
      if (key === 'weather_entity') draft = turnOnLayoutWeather(draft, frame.workspace);
    }
    if ('pending' in applied) {
      for (const [name, value] of Object.entries(applied.pending ?? {})) {
        const key = pendingKey(name, frame.workspace);
        if (value === null) delete held[key];
        else held[key] = value;
      }
    }
    // A synthetic commit can clear its pending key after accepting a coerced length.
    if (rawText !== undefined) held[heldKey] = rawText;
  }
  return { config: draft, pending: held };
}

/**
 * The weather a scope's Weather page edits, every option at its effective value: the layout's own,
 * as it draws, or for All Layouts, which draws none, the layout base, off.
 *
 * @param config - Merged configuration
 * @param workspace - The scope
 * @returns The weather, without an entity
 */
export function workspaceWeather(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
): Types.WeatherPresentationConfig {
  const view = viewForWorkspace(workspace);
  return view === undefined
    ? structuredClone(ViewConfig.LAYOUT_WEATHER_BASE)
    : ViewConfig.layoutWeather(LayoutLines.paged(config) as Types.Config, view);
}

/**
 * Turns the forecast on in the layout being edited when an entity is chosen there while that
 * layout shows none: beside its days, or in Month, which has none, beside its events. Every other
 * layout keeps its own setting.
 *
 * @param config - The configuration with the entity just written
 * @param workspace - The scope the entity was chosen in
 * @returns The configuration, with that layout's weather on where it was off
 */
export function turnOnLayoutWeather(
  config: Types.Config,
  workspace: EditorWorkspace,
): Types.Config {
  const view = viewForWorkspace(workspace);
  if (view === undefined || weatherEntityOf(config) === undefined) return config;
  if (ViewConfig.layoutWeather(LayoutLines.paged(config), view).position !== 'none') return config;
  const block = ViewConfig.OVERRIDE_BLOCK_BY_VIEW[view] as string;
  return writePath(config, [block, 'weather'], 'position', view === 'month' ? 'event' : 'date');
}
