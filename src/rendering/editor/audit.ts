/**
 * Stored Settings: every line the YAML stores, grouped by where it
 * lives (the whole card, All Layouts, each layout, each calendar, each to-do list, the card opened
 * full size, then the lines kept as written),
 * each with the field that writes it where the editor has one. DOM-free, so the tests read the
 * groups the page draws.
 *
 * Built on stored presence, never on "differs from the default": a line equal to its default is
 * listed all the same, because the YAML holds it. Options v3.0.0 removed are left to the notices
 * page (`deprecated.ts`), since the next write removes them. Values from YAML, a dropdown's value
 * none of its options offers, are here too (`withYamlOption`).
 */

import { buttonTitle } from './buttons';
import {
  type FieldId,
  type IndexedField,
  entityFieldIndex,
  entrySchemaAcross,
  fieldLookup,
  parseFieldId,
  schemaCtx,
  todoListFieldIndex,
} from './field-index';
import { FULL_SIZE_KEY, FULL_SIZE_PATHS } from './full-size';
import type { Gate, Prereq } from './gates';
import type { SelectOption, SelectorSchema } from './ha-form';
import {
  type Edited,
  HELD,
  type ModePage,
  type START_OF,
  YEAR_KEY,
  editedOf,
  isSeen,
  monthModeOf,
  offersByModes,
  oneMode,
  otherLines,
  overruledLines,
  seenIn,
  unofferedGrid,
  unopenedFull,
  unopenedStart,
  viewsOf,
  writesStart,
  writtenFullModes,
  yamlLine,
  yearModeLines,
} from './layout-lines';
import { isOnlyOf, readsLine } from './modes';
import { stateIn } from './one-mode';
import { type PageId, wayTo } from './pages';
import { type PlanCtx, appearanceOf, fieldState, hasLayoutCopy, todoListGate } from './plan';
import { OWNER } from './profiles';
import { saysForecast } from './reset';
import { destination, startingView } from './routing';
import { isSet as holdsValue, isSyntheticKey } from './synthetic';
import { labelShape, listFormData, listRows } from './todo-list';
import { isTodoField, todosApply } from './todos';
import { universeIndex, writersIn } from './universe';
import { asPicked } from './value';
import { type EditorWorkspace, WORKSPACES, storedPath, switcherLayout } from './workspace';
import { yamlPathOf } from './yaml-paths';
import * as Config from '../../config/config';
import { ignoredInOverlay } from '../../config/overlay';
import type * as Types from '../../config/types';
import { OLD_BLOCKS, type Place, modesOf } from '../../config/v8/layouts';
import type { Layout } from '../../config/v8/types';
import { VIEWS, viewBlockFor } from '../../config/view';
import { isConfigBlock, memoizeLast } from '../../utils/helpers';

/** One of Month's modes. */
export type MonthMode = keyof typeof START_OF;

/** One stored line. */
export interface AuditLine {
  /** Its keys, outermost first: `['time_grid', 'end_time']`, `['entities', '3', 'label']`. */
  readonly path: ReadonlyArray<string>;
  /** Its YAML path as the page shows it: `time_grid.end_time`, `entities[3].label`. */
  readonly text: string;
  readonly value: unknown;
  /** The field that writes it; absent where the editor keeps it as written. */
  readonly field?: FieldId;
  /** A line the editor owns with no one field: Card Displays, a toolbar's own buttons. */
  readonly page?: PageId;
  /** The mode that applies where `modes`, or Grid's count of days, leaves out what is written. */
  readonly applies?: unknown;
  /** Stored but not in use: the gate holding it back. */
  readonly inactive?: { readonly gate: Gate; readonly unmet: Prereq };
  /**
   * A line of `overlay:` Full-Size Settings lists under Also Set for Full Size, worded as that page
   * words it: by the card's field for its option, "in Grid" for a layout's. Read-only here, as it was
   * among the lines kept as written; Full-Size Settings removes it.
   */
  readonly alsoForFullSize?: {
    readonly field?: FieldId;
    readonly view?: Types.EffectiveView | 'agenda';
    /** The mode of Month it is written for. */
    readonly mode?: MonthMode;
    /** Why the card opened full size never reads it, as Full-Size Settings tags it. */
    readonly unused?: 'size' | 'todos';
  };
  /**
   * A line for all of Agenda, which List's and Day Cards' pages take and neither writes. Read here,
   * and removed; each page writes one of its own over it.
   */
  readonly forAgenda?: true;
  /**
   * A line of one of Month's modes, `month.day_list.event_gap`, which decides in that mode alone and
   * no page writes. Read here and beside its setting on Month's pages, and removed in both places.
   */
  readonly forMode?: MonthMode;
  /** Of a mode's line: another of the same setting decides, as a fixed height does over a maximum. */
  readonly behind?: true;
  /**
   * Of a layout whose pages edit its modes together or one at a time ({@link layoutLines}): the mode
   * the line is written for, or the layout, for one all of its modes share. Its path is then the one
   * the page that edits it has.
   */
  readonly edited?: Edited;
  /** The line of one of its layout's modes that is read in its place, so no page shows this one. */
  readonly overruled?: { readonly place: Place; readonly value: unknown };
  /** The workspace that page's field is built in, where it is not the group's. */
  readonly workspace?: EditorWorkspace;
  /**
   * A key its profile holds, written on a calendar or a list in YAML, which the card ignores there
   * (DESIGN A28): flagged, with Remove and the way to the profile's page.
   */
  readonly profileHeld?: true;
}

/**
 * A calendar's keys its profile holds, which the card reads nowhere on a calendar in the profile
 * model (`config/profiles.ts` › `NOT_ON_A_CALENDAR`): its lane, conditions and chip switches, and
 * v7.1's link.
 */
export const PROFILE_HELD_ON_CALENDAR: ReadonlySet<string> = new Set([
  'lane',
  'visibility',
  'show_in_legend',
  'hidden_by_default',
  'link_calendar',
]);

/**
 * A list's keys its profile holds, or that v7.1 named, which the card reads nowhere on a list in
 * the profile model (`config/profiles.ts` › `flattenProfiles`).
 */
export const PROFILE_HELD_ON_LIST: ReadonlySet<string> = new Set([
  'lane',
  'visibility',
  'link_calendar',
]);

/** One group of the page. */
export interface AuditGroup {
  /**
   * `whole`: the card's top-level lines with one value for every layout; `card`: those every
   * layout uses unless it has its own (All Layouts); then those for all of Agenda, a layout's block, a calendar entry's
   * lines, a to-do list's, the `overlay:` block's (`full_size`), and the lines kept as written.
   */
  readonly kind:
    | 'whole'
    | 'card'
    | 'agenda'
    | 'layout'
    | 'profile'
    | 'entry'
    | 'todo_list'
    | 'full_size'
    | 'kept';
  /**
   * Where its lines are written: All Layouts for the card's, a list's, the full-size card's and the
   * kept lines, the layout a calendar's page opens in for a calendar's.
   */
  readonly workspace: EditorWorkspace;
  /** A calendar entry's key, or a to-do list's, for its group. */
  readonly key?: number;
  /** A profile's id, for its own group and for the groups of its calendars and lists. */
  readonly profile?: string;
  readonly lines: ReadonlyArray<AuditLine>;
}

/** What the groups are read from. */
export interface AuditCtx {
  /** The configuration as stored. */
  readonly raw: Readonly<Record<string, unknown>>;
  /** The configuration as the editor holds it, merged with root defaults. */
  readonly config: Readonly<Types.Config>;
  readonly entryKeys: ReadonlyArray<number>;
  /** A key per entry of `todo_lists`, as the editor holds them; each entry's place where omitted. */
  readonly listKeys?: ReadonlyArray<number>;
  readonly pending?: Readonly<Record<string, string>>;
  /**
   * Whether the to-do settings own their lines (`todos.ts` › `TODO_FIELDS`): on a card with lists
   * where omitted. Never under `overlay:`, whose to-do settings the card opened full size never
   * reads, since it takes them from the card (spec §8.6). Elsewhere a to-do line is kept as
   * written, as on a card without lists it always was (spec §21).
   */
  readonly todos?: boolean;
  /**
   * Whether Agenda and Month are a group each, what a mode of theirs has of its own under the lines
   * its modes share, as their pages edit them. `overlay:` and Quick Setup read them a view at a time.
   */
  readonly byLayout?: boolean;
  /** Whether `raw` is the block under `overlay:`, whose page has no field for what Agenda opens in. */
  readonly full?: boolean;
}

/** Root lines the page does not list: the card's type, version and id, and its calendar list. */
const SKIPPED: ReadonlySet<string> = new Set([
  'type',
  'entities',
  'config_version',
  'card_id',
  'profiles',
  HELD,
]);

/** Lines the editor owns with no one field, and where they are edited. */
const OWNED: Readonly<Record<string, PageId>> = {
  'toolbar.buttons': 'card_header',
};

/**
 * The way from the overview to where a line with no one field is changed.
 *
 * @param path - The line's path, `view`
 * @returns The string keys of the place, outermost first; none for a line no page changes
 */
export const ownedPage = (path: string): ReadonlyArray<string> =>
  OWNED[path] === undefined ? [] : wayTo(OWNED[path]);

/**
 * Home Assistant's own keys, which its Layout tab writes: the part of `HA_CARD_KEYS` that tab
 * edits, so the tag can name it.
 */
export const HA_LAYOUT_KEYS: ReadonlySet<string> = new Set([
  'grid_options',
  'layout_options',
  'view_layout',
]);

/** The fields that write each path in a scope, each looked up once its path is asked about. */
interface Owners {
  /** The fields that write a path; none where the editor has none for it. */
  of(path: string): ReadonlyArray<FieldId>;
  /** Whether some field writes a path inside this one. */
  within(path: string, counts: (id: FieldId) => boolean): boolean;
}

const owners = new Map<string, Owners>();

/**
 * The fields that write each path, in a workspace: the card's by their full path (a layout's own
 * line under its block), or, for `calendar`, a calendar entry's by option.
 *
 * What a field writes is told by its id, so the paths need no card built. Whether the workspace offers
 * the field is asked of the universe, for the paths some YAML holds alone.
 *
 * @param workspace - The workspace, or `calendar`
 * @returns The fields by path
 */
function ownersIn(workspace: EditorWorkspace | 'calendar'): Owners {
  const known = owners.get(workspace);
  if (known) return known;
  const entry = workspace === 'calendar';
  const named = new Map<string, FieldId[]>();
  // A calendar's options are the same in every layout, but each layout offers only its own.
  const scopes = entry ? WORKSPACES : [workspace];
  for (const { id, dataPath, configKeys } of scopes.flatMap(writersIn)) {
    if (entry !== (parseFieldId(id).scope === 'calendar')) continue;
    // A layout group is written under the block of the layout: `list.weather.position`.
    const nested = entry ? dataPath : storedPath(dataPath, workspace);
    if (nested === undefined) continue;
    for (const key of configKeys) {
      const block = entry || nested.length > 0 ? undefined : destination(key, workspace);
      const path = [...(block ? [block] : nested), key].join('.');
      const ids = named.get(path) ?? [];
      if (!ids.includes(id)) named.set(path, [...ids, id]);
    }
  }
  const offers = (id: FieldId) => scopes.some((each) => universeIndex('en', each).fields.has(id));
  const found = new Map<string, FieldId[]>();
  const of = (path: string): ReadonlyArray<FieldId> => {
    const known = found.get(path);
    if (known) return known;
    // Kept as long as the page lives, so never a path the YAML made up.
    const writing = named.get(path);
    if (writing === undefined) return [];
    const ids = writing.filter(offers);
    found.set(path, ids);
    return ids;
  };
  const made: Owners = {
    of,
    within: (path, counts) =>
      [...named.keys()].some((each) => each.startsWith(`${path}.`) && of(each).some(counts)),
  };
  owners.set(workspace, made);
  return made;
}

/**
 * The field that shows an option of all of Agenda, on List's page or Day Cards'.
 *
 * @param key - The option
 * @returns Its id, or undefined for one neither page reads
 */
export function agendaField(key: string): FieldId | undefined {
  return fieldFor(`list.${key}`, 'list') ?? fieldFor(`column.${key}`, 'column');
}

/** Column List, where a line stands in its block, whose view is List's as far as an audit goes. */
export const columnListPlace = (text: string): Place | undefined =>
  text.startsWith('agenda.column_list.') ? { layout: 'agenda', mode: 'column_list' } : undefined;

let listOwnerMap: Map<string, FieldId[]> | undefined;

/**
 * The fields that write each member of a to-do list's entry, from every field a list's page can
 * draw, whatever its label's shape.
 *
 * @returns Field ids by member
 */
function listOwners(): Map<string, FieldId[]> {
  if (listOwnerMap) return listOwnerMap;
  listOwnerMap = new Map();
  for (const field of todoListFieldIndex('en').fields.values()) {
    for (const key of field.configKeys) {
      listOwnerMap.set(key, [...(listOwnerMap.get(key) ?? []), field.id]);
    }
  }
  return listOwnerMap;
}

/**
 * The first field that writes a path: a card option's in a workspace, or a calendar option's.
 *
 * @param path - The YAML path, `day_spacing`
 * @param workspace - The workspace, or `calendar`
 * @returns The field's id, or `undefined`
 */
export function fieldFor(
  path: string,
  workspace: EditorWorkspace | 'calendar',
): FieldId | undefined {
  return ownersIn(workspace).of(path)[0];
}

/**
 * A field as the first layout offering it builds it, in a language: a calendar's option some
 * layouts withhold is found all the same.
 *
 * @param id - Field id
 * @param language - Editor language
 * @returns The field, or `undefined`
 */
export function anyField(id: FieldId, language: string): IndexedField | undefined {
  for (const workspace of WORKSPACES) {
    const field = universeIndex(language, workspace).fields.get(id);
    if (field) return field;
  }
  return undefined;
}

/**
 * The plan context a line is judged in: every setting shown, so a field is live wherever it
 * applies, and a value its gate holds back reads as stored but not in use.
 *
 * @param ctx - Audit context
 * @param workspace - Where the line is written
 * @returns The context
 */
function planCtx(ctx: AuditCtx, workspace: EditorWorkspace): PlanCtx {
  const seen = editedOf(ctx.raw);
  const edited = seen && viewsOf(seen).some((view) => view === workspace) ? seen : undefined;
  const place = oneMode(edited);
  return {
    workspace,
    config: ctx.config,
    raw: ctx.raw,
    present: fieldLookup(schemaCtx(ctx.config as Types.Config, workspace, 'en')),
    universe: universeIndex('en', workspace),
    added: new Set(),
    showEverySetting: true,
    pending: ctx.pending,
    entryKeys: ctx.entryKeys,
    ...(edited && { edited }),
    ...(place && { place }),
  };
}

/** Whether a field only says which value is kept, as Card Height's Fixed does, and none itself. */
function isChoice(id: FieldId): boolean {
  const appearance = appearanceOf(id);
  return (
    isSyntheticKey(parseFieldId(id).name) &&
    !(typeof appearance === 'object' && 'with' in appearance)
  );
}

/**
 * A stored line with the field that writes it: of the fields writing its option, one drawn here,
 * then the one named after it, then the value rather than its mode (Start Date's fixed date, not
 * its mode), and whether it is in use.
 *
 * @param path - The line's keys
 * @param text - Its YAML path
 * @param value - Its value
 * @param ids - The fields writing it
 * @param pctx - Where it is judged
 * @returns The line
 */
function ownedLine(
  path: ReadonlyArray<string>,
  text: string,
  value: unknown,
  ids: ReadonlyArray<FieldId>,
  pctx: PlanCtx,
): AuditLine {
  const key = path[path.length - 1];
  let field = ids[0];
  let rank = Infinity;
  for (const id of ids) {
    const { name } = parseFieldId(id);
    const appearance = appearanceOf(id) ?? 'add';
    // A mode's value outranks the mode, which only says which value is kept.
    const mode = isChoice(id);
    // A field drawn here outranks one named after the option: a value its mode leaves undrawn
    // (a calendar's color while it follows Home Assistant) writes nothing.
    const at =
      (fieldState(id, appearance, pctx).kind === 'live' ? 0 : 4) +
      (name === key ? 0 : 2) +
      (mode ? 1 : 0);
    if (at < rank) [field, rank] = [id, at];
  }
  const state = fieldState(field, appearanceOf(field) ?? 'add', pctx);
  return {
    path,
    text,
    value,
    field,
    // Its choice answers for a value none of its controls draws: another line decides.
    ...(isChoice(field) && ids.some((id) => !isChoice(id)) && { behind: true as const }),
    inactive:
      state.kind === 'inactive' && state.source === 'here'
        ? { gate: state.gate, unmet: state.unmet }
        : undefined,
  };
}

/**
 * The lines written for one of Month's modes, each with the setting of Month's pages it stands in
 * for, a forecast's options apart. A line no setting writes has none, and is kept as written.
 *
 * @param ctx - The editor's state
 * @returns The lines, in the YAML's order
 */
export function monthModeLines(ctx: AuditCtx): AuditLine[] {
  const lines: AuditLine[] = [];
  let pctx: PlanCtx | undefined;
  for (const { path, value } of otherLines(ctx.raw)) {
    const mode = monthModeOf(path) as MonthMode | undefined;
    if (mode === undefined) continue;
    const map = ownersIn('month');
    const walk = (at: ReadonlyArray<string>, held: unknown): void => {
      if (!listed(held)) return;
      const ids = map.of(['month', ...at.slice(3)].join('.'));
      const line = { path: at, text: yamlLine(ctx.raw, at).join('.'), value: held };
      if (ids.length > 0) {
        const { field } = ownedLine(at, line.text, held, ids, (pctx ??= planCtx(ctx, 'month')));
        lines.push({ ...line, field, forMode: mode });
      } else if (isConfigBlock(held) && Object.keys(held).length > 0) {
        for (const [key, inner] of Object.entries(held)) walk([...at, key], inner);
      } else lines.push(line);
    };
    walk(path, value);
  }
  return lines;
}

/** The settings that say what Grid, Month and Year open in and offer, for full size's lines of a layout it doesn't open in. */
const MODE_FIELDS: Readonly<
  Record<string, { readonly field: FieldId; readonly workspace: EditorWorkspace }>
> = {
  'time_grid.mode': { field: 'layout:time_grid.start', workspace: 'grid' },
  'time_grid.modes': { field: 'layout:time_grid.modes', workspace: 'grid' },
  'month.mode': { field: 'layout:month.start', workspace: 'month' },
  'month.modes': { field: 'layout:month.modes', workspace: 'month' },
  'year.mode': { field: 'card:year.start', workspace: 'year' },
  'year.modes': { field: 'card:year.modes', workspace: 'year' },
};

/** The layouts whose pages edit their modes together and one at a time, each with a group of its own. */
const BY_LAYOUT = ['agenda', 'time_grid', 'month'] as const;

/** The YAML without what holds no layout's lines, so none of it is walked for them. */
const layoutsAlone = (raw: AuditCtx['raw']): AuditCtx['raw'] =>
  Object.fromEntries(
    Object.entries(raw).filter(
      ([key]) => !['entities', 'todo_lists', 'profiles', FULL_SIZE_KEY].includes(key),
    ),
  );

/**
 * A layout's lines as its pages edit them: those its modes share, then what each mode has of its own,
 * each with the setting it stands in for. One the editor has no setting for has none.
 *
 * @param ctx - The editor's state
 * @param layout - The layout
 * @returns The lines
 */
function layoutLines(ctx: AuditCtx, layout: (typeof BY_LAYOUT)[number]): AuditLine[] {
  return [{ layout }, ...modesOf(layout).map((mode) => ({ layout, mode }))].flatMap((edited) => {
    const { config, pending } = stateIn({ config: ctx.config, pending: ctx.pending ?? {} }, edited);
    const place = oneMode(edited);
    const raw = layoutsAlone(seenIn(ctx.raw, edited));
    const kept: AuditLine[] = [];
    const walk = walker({ ...ctx, raw, config, pending }, kept);
    const views = viewsOf(edited);
    const lines = views.map((view) => blockLines(raw, view, walk));
    const seen = new Set<string>();
    return views.flatMap((view, at) => {
      const block = viewBlockFor(view)!.blockKey;
      return (
        [...lines[at], ...kept]
          // All of Agenda stands in both of its views' blocks.
          .filter(({ path, text }) => path[0] === block && !seen.has(text) && seen.add(text))
          .filter(({ field }) => {
            // What one mode alone reads is said with what they share: its page edits the same line.
            const found = place && field && universeIndex('en', view).fields.get(field);
            return !found || !isOnlyOf(found, place);
          })
          .map((line): AuditLine => ({ ...line, edited, workspace: view }))
      );
    });
  });
}

/**
 * What the modes of the layouts have of their own that their pages show: the lines the bar counts, the
 * layout's page names and a setting links to.
 *
 * @param ctx - The editor's state
 * @returns The lines
 */
export const modeLines = (ctx: AuditCtx): AuditLine[] => [
  ...BY_LAYOUT.flatMap((layout) => layoutLines(ctx, layout)).filter(
    ({ field, edited, behind, path: [, key] }) => {
      const place = oneMode(edited);
      return field !== undefined && !behind && place !== undefined && readsLine(key, place);
    },
  ),
  ...linesOfYear(ctx),
];

/**
 * What the modes of Year have of their own, each with the setting of Year's page it stands in for.
 *
 * @param ctx - The editor's state
 * @returns The lines
 */
const linesOfYear = ({ raw }: AuditCtx): AuditLine[] =>
  modesOf('year').flatMap((mode) =>
    yearModeLines(raw, mode).map(({ word, value, path }): AuditLine => ({
      path: [YEAR_KEY, word],
      text: path.join('.'),
      value,
      field: `card:${YEAR_KEY}.${word}`,
      edited: { layout: 'year', mode },
      workspace: 'shared',
    })),
  );

/**
 * Whether a top-level line has one value for every layout: one the editor owns with no field (the
 * layout shown, the toolbar's own buttons), or one whose field has no copy per layout.
 *
 * @param line - A line of the card's top level
 * @returns `true` for the Whole Card group
 */
function wholeCard(line: AuditLine): boolean {
  if (line.page !== undefined) return true;
  const field =
    line.field === undefined ? undefined : universeIndex('en', 'shared').fields.get(line.field);
  return field !== undefined && !hasLayoutCopy(field);
}

/**
 * Whether a line is one Stored Settings lists: any the YAML writes a value for, `null` and an
 * empty string included, as `event_tap_action: null` runs nothing and an emptied Countries To
 * Remove keeps Custom.
 *
 * @param value - The line's value
 * @returns Whether it is listed
 */
function listed(value: unknown): boolean {
  return value !== undefined;
}

/** The layouts' blocks, each with the layout it is for. */
const BLOCKS: ReadonlyMap<string, Types.EffectiveView> = new Map(
  VIEWS.flatMap((view) => {
    const block = viewBlockFor(view)?.blockKey;
    return block ? [[block as string, view] as const] : [];
  }),
);

/** Lists what a block holds: its lines with a setting, those of none going to `unowned`. */
type Walk = (
  from: Readonly<Record<string, unknown>>,
  prefix: ReadonlyArray<string>,
  workspace: EditorWorkspace,
  unowned?: AuditLine[],
) => AuditLine[];

/**
 * How the lines of a configuration are listed.
 *
 * @param ctx - Audit context
 * @param kept - Takes the lines the editor has no setting for, where a call names no other place
 * @returns The walk
 */
function walker(ctx: AuditCtx, kept: AuditLine[]): Walk {
  const { raw } = ctx;
  const todos = ctx.todos ?? todosApply(ctx.config);
  const lists = todos && Array.isArray(raw.todo_lists);
  const fullSize = isConfigBlock(raw[FULL_SIZE_KEY]);
  const walk: Walk = (from, prefix, workspace, unowned = kept) => {
    const map = ownersIn(workspace);
    let pctx: PlanCtx | undefined;
    const lines: AuditLine[] = [];
    for (const [key, value] of Object.entries(from)) {
      const path = [...prefix, key];
      const at = path.join('.');
      // As the YAML spells it, whose layouts the editor holds a page at a time.
      const text = yamlLine(raw, path).join('.');
      // The switcher's list says the same as Offered On, where there is one.
      const saidByList =
        at === 'todos.view_in' &&
        isConfigBlock(raw.toolbar) &&
        raw.toolbar.view_switcher_layouts !== undefined;
      // A list the YAML does not write only follows Agenda's modes, which have a line of their own.
      const surface = prefix[0] === FULL_SIZE_KEY ? raw[FULL_SIZE_KEY] : raw;
      const saidByModes =
        key === 'view_switcher_layouts' && isConfigBlock(surface) && offersByModes(surface);
      if (
        saidByList ||
        saidByModes ||
        (at === 'view' && !writesStart(raw)) ||
        !listed(value) ||
        (prefix.length === 0 &&
          (SKIPPED.has(key) ||
            BLOCKS.has(key) ||
            key in Config.DEPRECATED_CONFIG_MAP ||
            (key === 'todo_lists' && (lists || (Array.isArray(value) && value.length === 0))) ||
            (key === FULL_SIZE_KEY && fullSize)))
      ) {
        continue;
      }
      // A mode's empty forecast is none, which Show the Forecast says.
      const isNone =
        prefix.length === 1 && key === 'weather' && isSeen(raw) && !saysForecast(value);
      const counts = (id: FieldId) => todos || !isTodoField(id);
      const ids = map.of(isNone ? `${at}.position` : at).filter(counts);
      if (ids.length > 0) {
        lines.push(ownedLine(path, text, value, ids, (pctx ??= planCtx(ctx, workspace))));
      } else if (OWNED[at]) {
        lines.push({ path, text, value, page: OWNED[at] });
      } else if (isConfigBlock(value) && map.within(at, counts)) {
        lines.push(...walk(value, path, workspace, unowned));
      } else {
        unowned.push({ path, text, value });
      }
    }
    return lines;
  };
  return walk;
}

/** The lines of a layout's own block, what it opens in and offers as the YAML has them. */
function blockLines(raw: AuditCtx['raw'], view: Types.EffectiveView, walk: Walk): AuditLine[] {
  const block = viewBlockFor(view)!.blockKey;
  const held = raw[block];
  return (isConfigBlock(held) ? walk(held, [block], view) : []).map((line) => {
    const offered = view === 'grid' && line.path[1] === 'modes' ? unofferedGrid(raw) : undefined;
    if (offered !== undefined) return { ...line, value: offered, applies: 'day' };
    const written =
      line.path[1] !== 'start' || view === 'year'
        ? undefined
        : unopenedStart(raw, OLD_BLOCKS[view].place.layout as ModePage);
    return written === undefined ? line : { ...line, value: written, applies: line.value };
  });
}

/**
 * Every line the YAML stores, by group: the card's top level, split into the lines with one value
 * for every layout and those a layout can have its own of, then each layout's block, each calendar
 * entry storing more than its id, each to-do list's entry storing more than its id, the card
 * opened full size, then what the editor keeps as written. A group with no line is left out.
 *
 * `overlay:` is a group of its own, as Full Size is a block of its own on the overview: its page's
 * own settings with the fields that write them, then every other line as Full-Size Settings lists
 * it (`fullSizeLines`), with the same Not in Use tags. Walked as the card's top level, its Layout
 * and Days To Show read as the whole card's, beside Starting Layout, and every other line as one
 * the editor does not own.
 *
 * @param ctx - Audit context
 * @returns The groups, in page order
 */
export function auditGroups(ctx: AuditCtx): AuditGroup[] {
  const { raw, byLayout = false } = ctx;
  const todos = ctx.todos ?? todosApply(ctx.config);
  // A list of lists is walked a list at a time, below, as `entities` is: anything else that
  // `todo_lists` holds is kept as written, as on a card without lists.
  const lists = todos && Array.isArray(raw.todo_lists) ? (raw.todo_lists as unknown[]) : undefined;
  const kept: AuditLine[] = [];
  const fullSize = isConfigBlock(raw[FULL_SIZE_KEY]) ? raw[FULL_SIZE_KEY] : undefined;
  const walk = walker(ctx, kept);

  const ofYear = unopenedStart(raw, 'year');
  const top = walk(raw, [], 'shared').map((line) =>
    ofYear !== undefined && line.path[0] === YEAR_KEY && line.path[1] === 'start'
      ? { ...line, value: ofYear, applies: line.value }
      : line,
  );
  const ofYears = byLayout ? linesOfYear(ctx) : [];
  const groups: AuditGroup[] = [
    { kind: 'whole', workspace: 'shared', lines: [...top.filter(wholeCard), ...ofYears] },
    { kind: 'card', workspace: 'shared', lines: top.filter((line) => !wholeCard(line)) },
  ];
  // What stands in the layouts' blocks beside each page's own lines: for all of Agenda, which both
  // its pages read, and for modes no page shows, which are kept as written.
  const shared: AuditLine[] = [];
  const ofLayouts = byLayout
    ? new Map(BY_LAYOUT.map((layout) => [layout, layoutLines(ctx, layout)]))
    : undefined;
  for (const lines of ofLayouts?.values() ?? []) {
    kept.push(...lines.filter((line) => line.field === undefined));
  }
  const covered = [...(ofLayouts?.values() ?? []), ofYears].flat().map(({ text }) => `${text}.`);
  const ofModes = byLayout ? [] : monthModeLines(ctx);
  kept.push(...ofModes.filter((line) => line.field === undefined));
  const isOfMode = (path: ReadonlyArray<string>) =>
    ofModes.some((line) => path.every((key, at) => line.path[at] === key));
  for (const { path, value } of otherLines(raw, undefined, ctx.full)) {
    if (isOfMode(path)) continue;
    const yaml = `${yamlLine(raw, path).join('.')}.`;
    if (covered.some((text) => text.startsWith(yaml) || yaml.startsWith(text))) continue;
    const ofAgenda = path.length === 3 && path[1] === 'agenda';
    const field = ofAgenda ? agendaField(path[2] === 'mode' ? 'start' : path[2]) : undefined;
    const line = { path, text: yamlLine(raw, path).join('.'), value };
    const ofModes = path.length === 3 ? MODE_FIELDS[path.slice(1).join('.')] : undefined;
    if (ofModes) {
      groups.push({
        kind: 'layout',
        workspace: ofModes.workspace,
        lines: [{ ...line, field: ofModes.field }],
      });
    } else if (field === undefined) kept.push(line);
    else shared.push({ ...line, field, forAgenda: true });
  }
  groups.push({ kind: 'agenda', workspace: 'list', lines: shared });
  const layoutGroup = (layout: (typeof BY_LAYOUT)[number], workspace: EditorWorkspace) =>
    groups.push({
      kind: 'layout',
      workspace,
      lines: ofLayouts!.get(layout)!.filter((line) => line.field !== undefined || line.overruled),
    });
  // What Grid says for all of it and again for Several Days, which alone reads it, or Year and again for
  // Dates: both are its own.
  const overruled = byLayout ? overruledLines(raw) : [];
  if (overruled.length > 0) {
    const texts = overruled.map(({ path }) => yamlLine(raw, path).join('.'));
    for (let at = kept.length - 1; at >= 0; at--)
      if (texts.includes(kept[at].text)) kept.splice(at, 1);
    const linesFor = (layout: Layout): AuditLine[] =>
      overruled.flatMap(({ path, value, by }, at) =>
        by.place.layout === layout ? [{ path, text: texts[at], value, overruled: by }] : [],
      );
    ofLayouts!.set('time_grid', [...ofLayouts!.get('time_grid')!, ...linesFor('time_grid')]);
    groups[0] = { ...groups[0], lines: [...groups[0].lines, ...linesFor('year')] };
  }
  if (byLayout) layoutGroup('agenda', 'list');
  for (const view of BLOCKS.values()) {
    if (byLayout) {
      if (view === 'grid') layoutGroup('time_grid', view);
      if (view === 'month') layoutGroup('month', view);
      continue;
    }
    const own = blockLines(raw, view, walk);
    // Month's own, then what is written for one of its modes.
    const lines =
      view === 'month' ? [...own, ...ofModes.filter((line) => line.field !== undefined)] : own;
    if (lines.length > 0) groups.push({ kind: 'layout', workspace: view, lines });
  }

  const entities = Array.isArray(raw.entities) ? raw.entities : [];
  const byOption = ownersIn('calendar');
  // Each calendar's and list's group, placed under its profile's below.
  const entryGroups: Array<{ readonly at: number; readonly group: AuditGroup }> = [];
  const listGroups: Array<{ readonly at: number; readonly group: AuditGroup }> = [];
  // A calendar's lines are judged as its page judges them: in the layout the card opens in, across
  // the card's layouts (`element.ts` › `_entryBase`).
  const onPage = startingView(ctx.config as Types.Config);
  let base: PlanCtx | undefined;
  entities.forEach((entry: unknown, at) => {
    if (!isConfigBlock(entry)) return;
    base ??= planCtx(ctx, onPage);
    const pctx: PlanCtx = {
      ...base,
      present: entityFieldIndex(
        entrySchemaAcross(
          entry as unknown as Types.EntityConfig,
          schemaCtx(ctx.config as Types.Config, onPage, 'en'),
        ).schema,
      ),
      entry: ctx.entryKeys[at],
    };
    const lines = Object.entries(entry).flatMap(([key, value]): AuditLine[] => {
      if (
        key === 'entity' ||
        key === OWNER ||
        !listed(value) ||
        key in Config.DEPRECATED_ENTITY_CONFIG_MAP
      ) {
        return [];
      }
      const path = ['entities', String(at), key];
      const text = yamlPathOf(raw, 'entities', at, key);
      if (PROFILE_HELD_ON_CALENDAR.has(key)) return [{ path, text, value, profileHeld: true }];
      const ids = byOption.of(key);
      return [ids.length > 0 ? ownedLine(path, text, value, ids, pctx) : { path, text, value }];
    });
    entryGroups.push({
      at,
      group: { kind: 'entry', workspace: onPage, key: ctx.entryKeys[at], lines },
    });
  });

  // Each list's own entry, as its page edits it: its first entry, which the card reads. A list's
  // id alone stores nothing of its own; a list named again and an entry naming no list, which no
  // page edits, are kept as written.
  if (lists !== undefined) {
    const keys = ctx.listKeys ?? lists.map((_, at) => at);
    const first = new Set(listRows({ todo_lists: lists, keys }).map((row) => row.index));
    const members = listOwners();
    let shared: PlanCtx | undefined;
    lists.forEach((entry: unknown, at) => {
      if (!first.has(at)) {
        kept.push({ path: ['todo_lists', String(at)], text: `todo_lists[${at}]`, value: entry });
        return;
      }
      if (!isConfigBlock(entry)) return;
      shared ??= planCtx(ctx, 'shared');
      const pctx: PlanCtx = {
        ...shared,
        present: todoListFieldIndex('en', labelShape(listFormData(entry))),
      };
      const lines = Object.entries(entry).flatMap(([key, value]): AuditLine[] => {
        if (key === 'entity' || key === OWNER || !listed(value)) return [];
        const path = ['todo_lists', String(at), key];
        const text = yamlPathOf(raw, 'todo_lists', at, key);
        if (PROFILE_HELD_ON_LIST.has(key)) return [{ path, text, value, profileHeld: true }];
        const ids = members.get(key);
        if (!ids) return [{ path, text, value }];
        const line = ownedLine(path, text, value, ids, pctx);
        // As the list's page judges it: a setting the card ignores is stored, not in use.
        const withheld =
          line.field === undefined ? undefined : todoListGate(line.field, ctx.config);
        return [withheld === undefined ? line : { ...line, inactive: withheld }];
      });
      listGroups.push({
        at,
        group: { kind: 'todo_list', workspace: 'shared', key: keys[at], lines },
      });
    });
  }
  groups.push(...profileGroups(raw, entryGroups, listGroups));
  if (fullSize !== undefined) {
    // The page's own settings, each with its field; the rest as Full-Size Settings lists them,
    // which leaves out exactly those it draws itself (`fullSizeLines`).
    const written = unopenedFull(raw);
    const own = walk(fullSize, [FULL_SIZE_KEY], 'shared', []).map((line) =>
      written !== undefined && line.path[1] === 'mode'
        ? { ...line, value: written, applies: line.value }
        : line.path[1] === 'modes'
          ? { ...line, value: writtenFullModes(raw) ?? line.value }
          : line.path[1] === 'view'
            ? { ...line, value: switcherLayout(line.value as Types.EffectiveView) }
            : line,
    );
    const ownTexts = new Set(own.map((line) => line.text));
    const also = fullSizeLines(fullSize, ctx.config)
      .filter((line) => !ownTexts.has(line.text))
      .map((line): AuditLine => ({
        path: line.path,
        text: line.text,
        value: line.value,
        ...(line.applies !== undefined && { applies: line.applies }),
        alsoForFullSize: {
          field: line.field,
          view: line.view,
          mode: line.forMode,
          unused: line.unused,
        },
      }));
    groups.push({ kind: 'full_size', workspace: 'shared', lines: [...own, ...also] });
  }
  groups.push({ kind: 'kept', workspace: 'shared', lines: kept });
  // A profile's group stands for what follows it, so it stays with no lines of its own.
  return groups.filter((group) => group.lines.length > 0 || group.kind === 'profile');
}

/**
 * Each profile's group, its own settings (backlog item 821), each followed by its calendars' and
 * lists' groups in card order; a profile with none of its own is named where a calendar or list it
 * holds is stored under another profile as well; a calendar or list under no profile the card holds after them all.
 * A profile's own lines have no field: its page edits them, which its group opens.
 *
 * @param raw - The configuration as the editor holds it
 * @param entries - The calendar entries' groups, by their place in `entities`
 * @param lists - The lists' groups, by their place in `todo_lists`
 * @returns The groups, in card order
 */
function profileGroups(
  raw: Readonly<Record<string, unknown>>,
  entries: ReadonlyArray<{ readonly at: number; readonly group: AuditGroup }>,
  lists: ReadonlyArray<{ readonly at: number; readonly group: AuditGroup }>,
): AuditGroup[] {
  const heads = Array.isArray(raw.profiles)
    ? (raw.profiles as unknown[]).filter(isConfigBlock)
    : [];
  const items = (key: 'entities' | 'todo_lists') =>
    Array.isArray(raw[key]) ? (raw[key] as unknown[]) : [];
  const ownerAt = (key: 'entities' | 'todo_lists', at: number) => {
    const item = items(key)[at];
    return isConfigBlock(item) && typeof item[OWNER] === 'string' ? item[OWNER] : undefined;
  };
  const entityAt = (key: 'entities' | 'todo_lists', at: number) => {
    const item = items(key)[at];
    return typeof item === 'string' ? item : isConfigBlock(item) ? String(item.entity) : '';
  };
  // Each profile's stored children, and which profiles hold each calendar or list among them.
  const childrenOf = new Map<string, Array<{ group: AuditGroup; entity: string }>>();
  const holders = new Map<string, Set<string>>();
  for (const [key, held] of [
    ['entities', entries],
    ['todo_lists', lists],
  ] as const) {
    for (const { at, group } of held) {
      const id = ownerAt(key, at);
      if (id === undefined || group.lines.length === 0) continue;
      const entity = entityAt(key, at);
      childrenOf.set(id, [...(childrenOf.get(id) ?? []), { group, entity }]);
      holders.set(entity, new Set([...(holders.get(entity) ?? []), id]));
    }
  }
  const out: AuditGroup[] = [];
  const placed = new Set<AuditGroup>();
  heads.forEach((head, index) => {
    const id = String(head.id);
    const lines = Object.entries(head).flatMap(([key, value]): AuditLine[] =>
      key === 'id' || !listed(value)
        ? []
        : [{ path: ['profiles', String(index), key], text: `profiles[${index}].${key}`, value }],
    );
    const children = childrenOf.get(id) ?? [];
    // Named where it holds lines of its own, or where a calendar or list it holds is stored under
    // another profile too, whose settings would otherwise read twice with nothing saying whose.
    const shared = children.some(({ entity }) => (holders.get(entity)?.size ?? 0) > 1);
    if (lines.length > 0 || shared) {
      out.push({ kind: 'profile', workspace: 'shared', profile: id, lines });
    }
    for (const { group } of children) {
      out.push({ ...group, profile: id });
      placed.add(group);
    }
  });
  for (const { group } of [...entries, ...lists]) {
    if (!placed.has(group)) out.push(group);
  }
  return out;
}

/** One line `overlay:` holds beyond the Full Size page's own settings. */
export interface FullSizeLine extends AuditLine {
  /** The layout whose block holds it, for a line under `overlay.time_grid` and the like. */
  readonly view?: Types.EffectiveView | 'agenda';
  /**
   * Why the card opened full size does not read it (`config/overlay.ts` › `ignoredInOverlay`): its
   * size, or its to-dos, which come from the card it opens from.
   */
  readonly unused?: 'size' | 'todos';
}

/** The Full Size page's own settings, by their path inside `overlay:`, which it draws itself. */
const FULL_SIZE_OWN: ReadonlySet<string> = new Set(FULL_SIZE_PATHS.map((path) => path.join('.')));

/**
 * The same on a card without lists, whose page draws no Sidebar Button: a `toolbar.todos` line is
 * listed as written there, as it always was (`tests/todo-zero-impact.test.ts`).
 */
const FULL_SIZE_OWN_WITHOUT_LISTS: ReadonlySet<string> = new Set(
  [...FULL_SIZE_OWN].filter((text) => text !== 'toolbar.todos'),
);

/**
 * Every line `overlay:` holds but the Full Size page's own settings: the block walked as Stored
 * Settings walks the card, since it holds the card's options, each with the field that writes it,
 * a layout block's lines with their layout, and what no field writes as written. A line the walk
 * leaves to another page of the card's (a calendar list, a removed option) is listed as written
 * too, since nothing else shows it for the card opened full size. A line the card opened full
 * size never reads says why (`FullSizeLine.unused`), a to-do one only on a card with lists. Paths
 * are the card's own, `overlay` first.
 *
 * @param block - The `overlay:` block as stored
 * @param config - The card's configuration as the editor holds it
 * @returns The lines, in the block's order of groups
 */
export const fullSizeLines = memoizeLast(
  (block: unknown, config: Readonly<Types.Config>): ReadonlyArray<FullSizeLine> => {
    if (!isConfigBlock(block)) return [];
    const groups = auditGroups({ raw: block, config, entryKeys: [], todos: false, full: true });
    const lines: FullSizeLine[] = groups.flatMap((group) =>
      group.kind === 'entry'
        ? []
        : group.lines.map((line) =>
            group.kind === 'layout'
              ? { ...line, view: group.workspace as Types.EffectiveView }
              : line.forAgenda
                ? { ...line, view: 'agenda' as const }
                : line,
          ),
    );
    const covered = new Set(lines.map((line) => line.path[0]));
    for (const [key, held] of Object.entries(block)) {
      // A list of the switcher's that only follows Agenda's modes, which have lines of their own.
      const value =
        key === 'toolbar' && isConfigBlock(held) && offersByModes(block)
          ? { ...held, view_switcher_layouts: undefined }
          : held;
      const empty =
        isConfigBlock(value) && Object.values(value).every((each) => each === undefined);
      if (value !== undefined && !empty && !covered.has(key) && key !== HELD) {
        lines.push({ path: [key], text: key, value });
      }
    }
    const lists = todosApply(config);
    const own = lists ? FULL_SIZE_OWN : FULL_SIZE_OWN_WITHOUT_LISTS;
    return lines
      .filter((line) => !own.has(line.path.join('.')))
      .map((line) => {
        const ignored = ignoredInOverlay(line.path);
        // A to-do line on a card without lists is listed as written, as it always was.
        const unused = ignored === 'todos' && !lists ? undefined : ignored;
        return {
          ...line,
          path: ['overlay', ...line.path],
          text: `overlay.${line.text}`,
          ...(unused !== undefined && { unused }),
        };
      });
  },
);

/**
 * The page's counts, which its More row shows too: the lines the editor sets, and those of them
 * not in use. Lines kept as written, a calendar's unknown ones included, are counted by neither.
 *
 * @param groups - The groups
 * @returns The counts
 */
export function auditCounts(groups: ReadonlyArray<AuditGroup>): { set: number; inactive: number } {
  const lines = groups
    .flatMap((group) => group.lines)
    .filter(
      (line) => line.field !== undefined || line.page !== undefined || line.profileHeld === true,
    );
  // A profile's key left on a calendar or a list is stored and never in use.
  return {
    set: lines.length,
    inactive: lines.filter((line) => line.inactive || line.profileHeld).length,
  };
}

/**
 * A value as one line of YAML in flow style, for a line no control words: `columns: 12`, a list
 * as `a, b`, and what nests inside either in braces or brackets, `target: {entity_id: [a, b]}`.
 * Never JSON, whose quotes and brackets on every word make a stored line hard to read. A string
 * inside either is quoted only where it would read as something else: empty, holding a comma,
 * colon, bracket or quote, or reading as null, a boolean or a number.
 *
 * @param value - The value as stored
 * @returns The text
 */
export function plainValue(value: unknown): string {
  return flow(value, false);
}

/**
 * `plainValue` at any depth.
 *
 * @param value - The value
 * @param nested - Whether it sits inside a block or list, where it keeps its brackets
 * @returns The text
 */
function flow(value: unknown, nested: boolean): string {
  const list = Array.isArray(value);
  if (!list && !isConfigBlock(value)) {
    return nested && typeof value === 'string' && AMBIGUOUS.test(value)
      ? JSON.stringify(value)
      : String(value);
  }
  const items = list
    ? value.map((each) => flow(each, true))
    : Object.entries(value)
        .filter(([, inner]) => inner !== undefined)
        .map(([key, inner]) => `${flow(key, true)}: ${flow(inner, true)}`);
  const text = items.join(', ');
  return nested || items.length === 0 ? (list ? `[${text}]` : `{${text}}`) : text;
}

/** A string that, unquoted, would read as another value or split where it does not. */
const AMBIGUOUS = /^$|^\s|\s$|[,:[\]{}"]|^(?:null|true|false|[-+.\d][\d.]*)$/;

/**
 * The toolbar's own buttons, each named as its row on the toolbar page names it.
 *
 * @param value - `toolbar.buttons` as stored
 * @param untitled - The words for a button with no name or icon, with `{number}` for its place
 * @returns The names, or the value as YAML where it is no list or an empty one
 */
export function buttonNames(value: unknown, untitled: string): string {
  return Array.isArray(value) && value.length > 0
    ? value.map((entry, at) => buttonTitle(entry, at, untitled)).join(', ')
    : plainValue(value);
}

/**
 * Whether a dropdown holds a value none of its options offers: a value from YAML, which the
 * dropdown would otherwise show as blank.
 *
 * @param node - The field's node
 * @param value - Its value
 * @returns `true` for a value from YAML
 */
export function outsideOptions(node: SelectorSchema, value: unknown): boolean {
  value = asPicked(node.name, value);
  const select = 'select' in node.selector ? node.selector.select : undefined;
  if (!select || select.multiple || select.custom_value || !holdsValue(value)) return false;
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  return !(select.options as ReadonlyArray<SelectOption | string>).some(
    (option) => String(typeof option === 'object' ? option.value : option) === String(value),
  );
}

/**
 * A dropdown offering, besides its own options, the value from YAML it holds, labeled so, so the
 * value shows and stays until another is chosen.
 *
 * @param node - The field's node
 * @param value - Its value
 * @param label - The value's label, "monthly (From YAML)"
 * @returns The node with that option, or the node itself where the value is one of its options
 */
export function withYamlOption(
  node: SelectorSchema,
  value: unknown,
  label: string,
): SelectorSchema {
  if (!outsideOptions(node, value) || !('select' in node.selector)) return node;
  const select = node.selector.select!;
  const options = select.options as ReadonlyArray<SelectOption | string>;
  return {
    ...node,
    selector: {
      select: { ...select, options: [...options, { value: value as string | number, label }] },
    },
  } as SelectorSchema;
}
