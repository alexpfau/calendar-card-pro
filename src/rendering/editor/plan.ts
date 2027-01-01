/**
 * The shown set: which fields a page draws live, which wait in its Add rows, which a gate line
 * names, and what each says about where its value comes from (backlog item 307).
 *
 * A field is live when it applies here and is essential, stored at this destination, inherited
 * with a value that differs from the default, added this session, or every setting is shown
 * (ia-final §5, rule 1). Applies here means the builders built it for this configuration and
 * workspace: they stay the one authority on presence, read through the present index. A field the
 * builders withhold here is named by its gate's first unmet condition (`gates.ts` › `firstUnmet`),
 * listed with its value when it is stored anyway (rule 2), or, outside this workspace's universe,
 * named in the page's line for the layouts that offer it.
 *
 * Stored means the YAML holds it, read from the stored configuration and never from the merged
 * one, which carries every default: present and neither `null` nor empty, #834's rule
 * (`filter.ts` › `holdsValue`), or text held while it is typed.
 *
 * No DOM and no Lit here, so the tests can call it directly.
 */

import { isSwitcherLayoutsField } from './chips';
import * as Entities from './entities';
import {
  type EntryAcross,
  type FieldId,
  type FieldIndex,
  type FieldLookup,
  type IndexedField,
  entityFieldIndex,
  entrySchemaAcross,
  entryViews,
  fieldLookup,
  parseFieldId,
  schemaCtx,
} from './field-index';
import * as FullSize from './full-size';
import {
  CALENDAR_GATE,
  ENTRY_GATES,
  GATES,
  type Gate,
  type GateData,
  HAS_CALENDAR,
  NO_LIST_GATE,
  NO_TODO_LIST,
  type Prereq,
  firstUnmet,
  needsText,
} from './gates';
import * as LayoutLines from './layout-lines';
import { humanize, lookup } from './localize';
import { SEEN_TOGETHER, isOnlyOf, placesOf, readersOf, readsField, readsLine } from './modes';
import { normalizeRootValue } from './normalize';
import { stateIn } from './one-mode';
import {
  type Appearance,
  ENTRY_GROUPS,
  type FamilyId,
  type HeadingDef,
  PAGES,
  type PageDef,
  type PageId,
  START_PAGES,
  TODO_LIST_GROUPS,
  TODO_ONLY_COPIES,
  TODO_PAGES,
  WHOLE_CARD_PAGES,
  YEAR_PAGES,
  isBorrowed,
  placementOf,
} from './pages';
import * as Reset from './reset';
import * as Routing from './routing';
import { SHOW_IN_CALENDAR } from './schemas/todo-list';
import { interpolate } from './strings';
import {
  SYNTHETIC_FIELDS,
  entityIdOf,
  isSet as holdsValue,
  isSyntheticKey,
  refinementHolds,
} from './synthetic';
import {
  CALENDAR_FIELDS,
  FULL_SIZE_SIDEBAR_BUTTON,
  SIDEBAR_BUTTON,
  isTodoField,
  needsCalendar,
  needsNoList,
  todoFieldApplies,
  todoOnly,
  todosApply,
  todosMixed,
} from './todos';
import { type Writer, universeIndex, writersIn } from './universe';
import { dayTapShown, deepEqual, storedBlock, toStoredConfig, yearFormBlock } from './value';
import {
  type EditorWorkspace,
  type Named,
  isLayoutCopyPath,
  namedAs,
  storedPath,
  viewForWorkspace,
} from './workspace';
import type { WriteState } from './write-frames';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import { OLD_BLOCKS, type Place, modesOf } from '../../config/v8/layouts';
import type { Layout } from '../../config/v8/types';
import * as ViewConfig from '../../config/view';
import { hasOwn, isConfigBlock } from '../../utils/helpers';

/** Why a field is live, or what stands in its place. */
export type FieldState =
  | { kind: 'live'; why: 'essential' | 'stored' | 'inherited' | 'added' | 'every' }
  | { kind: 'add' }
  | { kind: 'gated'; gate: Gate; unmet: Prereq }
  | { kind: 'inactive'; gate: Gate; unmet: Prereq; source: 'here' | 'agenda' | 'all-layouts' }
  | { kind: 'other-layout'; views: ReadonlyArray<Types.EffectiveView> }
  /**
   * Drawn nowhere on this page and named nowhere either: a mode value whose mode is not live, an
   * option this workspace offers under another id (Grid's `separators:day_spacing` for
   * `layout:day_spacing`), or a field nothing offers.
   */
  | { kind: 'none' };

/** What the shown set is computed from. */
export interface PlanCtx {
  readonly workspace: EditorWorkspace;
  /**
   * The one mode of the workspace's layout being edited, where a page edits one by itself: `config`,
   * `raw` and `pending` are then as that mode sees them (`one-mode.ts`), and only what the mode can
   * hold a value of its own for is drawn.
   */
  readonly place?: Place;
  /** What the page edits (`SchemaCtx.edited`): that mode, or all of Agenda's together. */
  readonly edited?: LayoutLines.Edited;
  /** Whether a mode's page draws only what the mode sets for itself (Show Only What's Set Here). */
  readonly onlySet?: boolean;
  /** The configuration as the editor holds it, merged with root defaults. */
  readonly config: Readonly<Types.Config>;
  /** The configuration as stored. */
  readonly raw: Readonly<Record<string, unknown>>;
  /** What the builders build for this configuration and workspace: the card's, or an entry's. */
  readonly present: FieldLookup;
  readonly universe: FieldIndex;
  /** Field ids, `family:<id>`, `entry:<key>:<id>`, `entry:<key>:family:<id>`. */
  readonly added: ReadonlySet<string>;
  readonly showEverySetting: boolean;
  /** Text held while it is typed (`element.ts` › `_pending`); a field holding some is stored. */
  readonly pending?: Readonly<Record<string, string>>;
  /** A key per entry of `config.entities`, as `write-frames.ts` › `WriteState` holds them. */
  readonly entryKeys?: ReadonlyArray<number>;
  /** The calendar entry, by its key, whose fields `calendar:` ids name. */
  readonly entry?: number;
  /**
   * The layout the preview draws, which a calendar's field reads the card's value in. A calendar's
   * page belongs to no layout, so what it says the card gives must match the preview, whatever
   * scope the card's pages are edited in. The workspace where absent.
   */
  readonly previewed?: EditorWorkspace;
  /**
   * The page being drawn, where it is not a field's home: a copy of a whole-card setting on a
   * topic says Whole Card there, as it would not on its home page. Its home where absent.
   */
  readonly page?: PageId;
}

/** One item of a heading's Add row: a field, or a family as one. */
export type AddItem =
  | { readonly kind: 'field'; readonly id: FieldId }
  | { readonly kind: 'family'; readonly family: FamilyId; readonly ids: ReadonlyArray<FieldId> };

/** What one heading draws. */
export interface HeadingPlan {
  readonly heading: HeadingDef;
  /** Live fields, in registry order. */
  readonly live: ReadonlyArray<{
    readonly id: FieldId;
    readonly appearance: Appearance;
    readonly why: Extract<FieldState, { kind: 'live' }>['why'];
    /** A whole-card setting drawn here as a copy, at home on a Whole Card page. */
    readonly copy?: true;
  }>;
  /** The Add row's items, in registry order. */
  readonly add: ReadonlyArray<AddItem>;
  /** Fields a gate line names; a mode value's gate never draws one. */
  readonly gated: ReadonlyArray<{
    readonly id: FieldId;
    readonly gate: Gate;
    readonly unmet: Prereq;
  }>;
  /** Stored but not in use. */
  readonly inactive: ReadonlyArray<{
    readonly id: FieldId;
    readonly gate: Gate;
    readonly unmet: Prereq;
    readonly source: 'here' | 'agenda' | 'all-layouts';
  }>;
  /**
   * Whole-card settings named here by a row that opens them at home, in registry order. `off`:
   * the setting waits on the toolbar, which is hidden, so its row says so (the Sidebar Button's,
   * spec §18.3).
   */
  readonly references: ReadonlyArray<{ readonly id: FieldId; readonly off?: true }>;
  /**
   * Whether the kind of card withholds the whole heading: every setting under it waits on a
   * calendar the card does not have (`gates.ts` › `CALENDAR_GATE`). The page draws one line for
   * such headings in a row, and its references go to the next heading it draws.
   */
  readonly withheld?: true;
}

/** What a field says about its value, in data; the words are drawn from it. */
export interface StateWords {
  readonly words?:
    | { readonly kind: 'set' }
    | { readonly kind: 'set-all-layouts' }
    | { readonly kind: 'whole-card'; readonly stored: boolean }
    | {
        readonly kind: 'set-layout';
        readonly view: Types.EffectiveView;
        readonly sameAsDefault: boolean;
      }
    | { readonly kind: 'layout-default'; readonly view: Types.EffectiveView }
    | { readonly kind: 'from-all-layouts' }
    /** On List's and Day Cards' pages: the line for all of Agenda, which both read. */
    | { readonly kind: 'from-agenda' }
    /** On one mode's page: written for that mode alone; `same` where its layout says no other. */
    | {
        readonly kind: 'set-mode';
        readonly place: Place;
        readonly same: boolean;
        /** The mode a reset goes back to, where that is one it draws the same rows as. */
        readonly like?: Place;
      }
    /** On one mode's page: the line all of its layout shares. */
    | {
        readonly kind: 'from-layout';
        readonly place: Place;
        /** The mode it takes the value from, where that is one it draws the same rows as. */
        readonly like?: Place;
      }
    | { readonly kind: 'set-entry'; readonly shared: boolean }
    | { readonly kind: 'follows-card'; readonly value: unknown }
    /** Under `overlay:`: stored there, for the card opened full size. */
    | { readonly kind: 'set-full-size' }
    /** Under `overlay:`: the full-size card's own value, not the card's (`OVERLAY_DEFAULTS`). */
    | { readonly kind: 'full-size-default' };
  /**
   * In All Layouts: "Grid Has Its Own: 20", per layout storing its own or defaulting the field to a
   * value other than the All Layouts one.
   */
  readonly layoutsOwn?: ReadonlyArray<{
    readonly view: Named;
    /** The one mode of Agenda whose value it is. */
    readonly place?: Place;
    readonly value: unknown;
    /** Whether the layout stores the value, rather than defaulting to it. */
    readonly stored: boolean;
  }>;
  /** "Set on Calendars: Ben, Bin Day": the keys of the entries storing their own. */
  readonly calendars?: ReadonlyArray<number>;
  /**
   * The layouts a setting does nothing in: "Not in Grid". For a whole-card setting on every page,
   * and on Layout Defaults for a per-layout one, whose value there reaches only the layouts that
   * read it.
   */
  readonly notIn?: ReadonlyArray<Named>;
  /**
   * For a calendar's option, the card's layouts it applies in, where that is not all of them:
   * "Only in List". And full size's Days To Show, where it opens in a layout that counts none.
   */
  readonly onlyIn?: ReadonlyArray<Named>;
  /** With `onlyIn`, that it does nothing where full size opens, so its row starts folded. */
  readonly aside?: boolean;
  /** On the page of all of a layout's modes, those that read the setting, where not every one does. */
  readonly readBy?: ReadonlyArray<Place>;
  /** With `readBy`, the mode the layout opens in where it is none of them, so the setting waits. */
  readonly opensAs?: Place;
  /** A start for a layout's lanes that viewers can't turn on or off (`time_grid.lanes_switch: false`). */
  readonly fixed?: true;
  /** Where Grid opens, on a card that counts one day: nothing said there makes it several. */
  readonly oneDay?: true;
  /** On Full-Size Settings, the mode it opens in where nothing names one and the card's own is not it. */
  readonly opensIn?: { readonly layout: Layout; readonly word: string };
  /** On Month's pages, a setting Month reads in the Day List and the Day Panel alone. */
  readonly dayList?: true;
  /** On Month's pages, a setting Month reads in the Wide Month's days alone. */
  readonly wideMonth?: true;
  /** On Full Month's and Weeks' pages, a setting their weeks never draw: the Day Panel's alone. */
  readonly dayPanel?: true;
}

/**
 * The options Month reads only in a day's list and the panel "+N more" opens, never in its weeks,
 * whose lines draw a title and a start time at their own sizes (`cell_event_font_size`,
 * `cell_time_font_size`) and whose bars draw a title and a length. Card options by their path, a
 * calendar's by name. Measured by rendering each against Month's own value in both forms, and
 * pinned in `tests/editor-month-day-list.test.ts`, which reconciles it with what Month's pages
 * offer.
 */
export const MONTH_DAY_LIST_OPTIONS: ReadonlySet<string> = new Set([
  'event_font_size',
  'time_font_size',
  'scroll_long_titles',
  'show_single_allday_time',
  'event_gap',
  'event_spacing',
  'show_location',
  'show_location_allday',
  'remove_location_country',
  'location_font_size',
  'location_color',
  'location_icon_size',
  // The forecast: Month draws it beside events alone.
  'weather_entity',
  'weather.position',
  'weather.event.show_conditions',
  'weather.event.show_temp',
  'weather.event.show_uv_index',
  'weather.event.uv_index_threshold',
  'weather.event.daily_forecast_fallback',
  'weather.event.icon_size',
  'weather.event.font_size',
  'weather.event.color',
]);

/** A calendar's options Month reads only in a day's list and the panel ({@link MONTH_DAY_LIST_OPTIONS}). */
export const MONTH_DAY_LIST_ENTRY_OPTIONS: ReadonlySet<string> = new Set([
  // A Wide Month's line is one line of text high, so its picture keeps the text's height.
  'label_image_size',
  'show_location',
  'location_icon',
  'show_weather',
]);

/**
 * The options Month reads in the Wide Month's days alone: the bars long timed events are drawn as,
 * and the month a 1st names. The Narrow Month, the Day List and the Day Panel read none of them. Measured by rendering each in both forms, with the
 * panel open from each, and pinned in `tests/editor-month-day-list.test.ts`. The two font sizes
 * of the wide days (`month.cell_event_font_size`, `month.cell_time_font_size`) act there alone
 * too, and say so in their labels, so they carry no mark.
 */
export const MONTH_WIDE_ONLY_OPTIONS: ReadonlySet<string> = new Set([
  'multiday_banners',
  // A 1st says its month on the wide form: the Narrow Month's title and the Day List's names do.
  'show_month',
  'month_font_size',
  'month_color',
  'weekend_month_color',
  'today_month_color',
]);

/** A calendar's options Month reads in the Wide Month's days alone ({@link MONTH_WIDE_ONLY_OPTIONS}). */
export const MONTH_WIDE_ONLY_ENTRY_OPTIONS: ReadonlySet<string> = new Set(['multiday_banners']);

/**
 * Whether a field acts on the Wide Month's days alone: every option it writes is one Month reads
 * nowhere else.
 *
 * @param field - The field
 * @returns `true` for a Wide Month setting
 */
export function readsInWideMonthOnly(
  field: Pick<IndexedField, 'id' | 'dataPath' | 'configKeys'>,
): boolean {
  if (field.configKeys.length === 0) return false;
  if (isEntryField(field.id)) {
    return field.configKeys.every((key) => MONTH_WIDE_ONLY_ENTRY_OPTIONS.has(key));
  }
  return field.configKeys.every((key) =>
    MONTH_WIDE_ONLY_OPTIONS.has([...field.dataPath, key].join('.')),
  );
}

/**
 * Whether a field acts on Month's day list and panel alone: every option it writes is one Month
 * reads nowhere else.
 *
 * @param field - The field
 * @returns `true` for a day-list setting
 */
export function readsInMonthDayListOnly(
  field: Pick<IndexedField, 'id' | 'dataPath' | 'configKeys'>,
): boolean {
  if (field.configKeys.length === 0) return false;
  if (isEntryField(field.id)) {
    return field.configKeys.every((key) => MONTH_DAY_LIST_ENTRY_OPTIONS.has(key));
  }
  return field.configKeys.every((key) =>
    MONTH_DAY_LIST_OPTIONS.has([...field.dataPath, key].join('.')),
  );
}

/** What applies once Reset deletes the line. */
export type ResetOutcome =
  | {
      readonly kind: 'layout-default';
      readonly view: Types.EffectiveView;
      readonly value: unknown;
    }
  | { readonly kind: 'agenda' | 'all-layouts'; readonly value: unknown }
  /** On one mode's page: what the line above it says, its layout's or the card's. */
  | {
      readonly kind: 'layout' | 'card-line';
      readonly place: Place;
      readonly value: unknown;
      readonly like?: Place;
    }
  | { readonly kind: 'default'; readonly value: unknown }
  /** `differs`: the card's layouts hold different values, so the calendar follows each one's. */
  | { readonly kind: 'card'; readonly value: unknown; readonly differs?: boolean };

const LIVE_ESSENTIAL: FieldState = { kind: 'live', why: 'essential' };
const NONE: FieldState = { kind: 'none' };

/**
 * The card setting each calendar option overrides, read where the card reads it: a card setting a
 * calendar replaces for its own events says "Set on Calendars" with each calendar storing its own,
 * and the calendar's field says what it follows. `days_of_week` has none: the card shows every
 * day, and only a calendar can narrow it. `compact_events_to_show` is left out on purpose: a
 * calendar's limit caps its own events while the card's still caps them all (`events.ts`), so
 * neither replaces the other, and the calendar's field reads the card's value as the one that
 * applies when it stores none.
 */
const CARD_COUNTERPART: Readonly<Record<string, string | undefined>> = {
  show_time: 'show_time',
  show_location: 'show_location',
  show_description: 'show_description',
  show_weather: 'weather.position',
  split_multiday_events: 'split_multiday_events',
  multiday_banners: 'multiday_banners',
  event_type: 'event_type',
  days_of_week: undefined,
  // The title's color, in every layout's rows, blocks, lines, banners and bars (`leaves.ts`,
  // `month.ts`, and `grid.ts` › `titleClass`, which mixes it toward the text color on a banner),
  // and the accent (`events.ts` › `resolveAccentColor`).
  color: 'event_color',
  accent_color: 'accent_color',
  // Read together, the calendar's before the card's (`presentation.ts` › `countdownSettings`).
  show_countdown: 'show_countdown',
  show_countdown_allday: 'show_countdown_allday',
  countdown_max_days: 'countdown_max_days',
  countdown_exact_days: 'countdown_exact_days',
  show_time_left: 'show_time_left',
};

/** Per root option, whether an empty string stored for it reads otherwise than none. */
const blankMeans = new Map<string, boolean>();

/**
 * Whether a root option's stored value counts as stored: #834's rule, except that a blank is
 * stored where the editor reads it otherwise than nothing. An emptied Countries To Remove writes
 * `remove_location_country: ''`, which Country Names reads as Custom with nothing in it, not Keep.
 *
 * @param key - Root option
 * @param value - Its stored value
 * @returns `true` when it holds something
 */
function holdsRoot(key: string, value: unknown): boolean {
  if (holdsValue(value)) return true;
  // An action written as `null` runs nothing, where its default runs one: `event_tap_action:
  // null` leaves an event's details shut. A null anywhere else is the editor's own clearing.
  if (value === null) {
    const action = (Reflect.get(Config.DEFAULT_CONFIG, key) as { action?: unknown } | undefined)
      ?.action;
    return typeof action === 'string' && action !== 'none';
  }
  if (value !== '') return false;
  let means = blankMeans.get(key);
  if (means === undefined) {
    const blank = { ...Config.DEFAULT_CONFIG, [key]: '' } as Types.Config;
    const none = { ...Config.DEFAULT_CONFIG, [key]: undefined } as Types.Config;
    means = Object.values(SYNTHETIC_FIELDS).some(
      (field) =>
        field.configKeys.includes(key) && !deepEqual(field.derive(blank), field.derive(none)),
    );
    blankMeans.set(key, means);
  }
  return means;
}

/**
 * Whether a root option's stored value counts as stored for one field: `holdsRoot`, and for a
 * switch that refines another control's option, only where the value turns it on
 * (`synthetic.ts` › `refinementHolds`). `show_countdown: true` is the Countdown chip's line, not
 * Leave Out Repeated Countdowns'.
 *
 * @param field - The field
 * @param key - Root option
 * @param value - Its stored value
 * @returns `true` when it holds something for the field
 */
function holdsFor(field: Pick<IndexedField, 'id'>, key: string, value: unknown): boolean {
  if (!holdsRoot(key, value)) return false;
  return refinementHolds(parseFieldId(field.id).name, key, value) ?? true;
}

let appearances: ReadonlyMap<FieldId, Appearance> | undefined;

/**
 * A field's appearance in the registry.
 *
 * @param id - Field id
 * @returns Its appearance, or `undefined` for one the registry does not place
 */
export function appearanceOf(id: FieldId): Appearance | undefined {
  if (!appearances) {
    const map = new Map<FieldId, Appearance>();
    // A copy or a reference is drawn as its home places it.
    const each = (fields: HeadingDef['fields']): void => {
      for (const [field, appearance] of fields) {
        if (!isBorrowed(appearance) && !map.has(field)) map.set(field, appearance);
      }
    };
    for (const page of PAGES) for (const heading of page.headings) each(heading.fields);
    for (const heading of ENTRY_GROUPS) each(heading.fields);
    for (const heading of TODO_LIST_GROUPS) each(heading.fields);
    appearances = map;
  }
  return appearances.get(id);
}

let gateByField: ReadonlyMap<FieldId, Gate> | undefined;

/**
 * The gate a field waits behind; each field is behind one at most.
 *
 * @param id - Field id
 * @returns The gate, or `undefined`
 */
function gateOf(id: FieldId): Gate | undefined {
  if (!gateByField) {
    const map = new Map<FieldId, Gate>();
    for (const gate of [...Object.values(GATES), ...Object.values(ENTRY_GATES)]) {
      for (const field of gate.fields) map.set(field, gate);
    }
    gateByField = map;
  }
  return gateByField.get(id);
}

/** The card's form data per configuration and workspace, with no held text. */
const formDataCache = new WeakMap<object, Map<string, Record<string, unknown>>>();

/**
 * The card's form data for a configuration in a workspace, as its forms are handed it.
 *
 * @param config - Merged configuration
 * @param workspace - Workspace
 * @param pending - Held text; when present the data is not cached
 * @returns The form data
 */
function formData(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  pending?: Readonly<Record<string, string>>,
): Record<string, unknown> {
  if (pending !== undefined && Object.keys(pending).length > 0) {
    return Routing.workspaceFormData(config, workspace, pending);
  }
  let byWorkspace = formDataCache.get(config);
  if (!byWorkspace) formDataCache.set(config, (byWorkspace = new Map()));
  let data = byWorkspace.get(workspace);
  if (!data) byWorkspace.set(workspace, (data = Routing.workspaceFormData(config, workspace)));
  return data;
}

let defaults: Types.Config | undefined;

/**
 * A card with nothing stored, as the editor holds it.
 *
 * @returns The merged defaults
 */
function defaultConfig(): Types.Config {
  return (defaults ??= { ...structuredClone(Config.DEFAULT_CONFIG), entities: [] });
}

/**
 * A card field's value as its form shows it in a workspace.
 *
 * @param config - Merged configuration
 * @param workspace - Workspace
 * @param field - The field
 * @param pending - Held text
 * @returns The value
 */
function shownValue(
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
  field: Pick<IndexedField, 'node' | 'dataPath'>,
  pending?: Readonly<Record<string, string>>,
): unknown {
  const { dataPath, node } = field;
  const isHeld = pending !== undefined && Object.keys(pending).length > 0;
  const isPlain = dataPath.length === 0 && !isHeld && Routing.isPlainOption(node.name);
  if (isPlain && !formDataCache.get(config)?.has(workspace)) {
    return Routing.shownOption(config, workspace, node.name);
  }
  return Routing.atPath(formData(config, workspace, pending), dataPath, node.name);
}

/**
 * Whether a field's id names a calendar entry's field.
 *
 * @param id - Field id
 * @returns `true` for `calendar:` ids
 */
function isEntryField(id: FieldId): boolean {
  return parseFieldId(id).scope === 'calendar';
}

/**
 * Whether a page leaves a built field out: a kept setting (`pages.ts` › `kept`) the YAML does not
 * hold where this scope writes it, and that the scope does not inherit at another value. The one exception to a page drawing everything its builders
 * build, so a check that walks what is built and what is drawn asks this rather than restate it.
 *
 * @param id - Field id
 * @param raw - The configuration as stored
 * @param workspace - Editing scope
 * @returns `true` where the page draws nothing for it
 */
export function leavesKeptOut(
  id: FieldId,
  raw: Readonly<Record<string, unknown>>,
  workspace: EditorWorkspace,
): boolean {
  if (appearanceOf(id) !== 'kept') return false;
  const field = universeIndex('en', workspace).fields.get(id);
  if (field === undefined) return true;
  if (storedAt(raw, field, workspace)) return false;
  // Inherited: what the scope resolves differs from the card's default, as `inheritedDifferent`.
  const resolved = Routing.workspaceConfig(
    raw as unknown as Types.Config,
    workspace,
  ) as unknown as Record<string, unknown>;
  const defaults = Config.DEFAULT_CONFIG as unknown as Record<string, unknown>;
  return field.configKeys.every(
    (key) => normalizeRootValue(key, resolved[key]) === normalizeRootValue(key, defaults[key]),
  );
}

/**
 * The lines of the YAML a page's own settings are set by, which Reset This Page takes back together:
 * each once, however many controls write it. A copy or a reference stays with the page it belongs to.
 * Read from the registry and the YAML alone, since every page asks after every change.
 *
 * @param page - The page
 * @param raw - The configuration as stored, as the page sees it: a layout's modes together, or one mode
 * @param workspaces - Where its fields are written: Agenda's page has two views' own
 * @param config - Merged configuration: a card without to-do lists has none of their settings here
 * @returns The lines' keys, in the page's order
 */
export function storedLines(
  page: PageDef,
  raw: Readonly<Record<string, unknown>>,
  workspaces: ReadonlyArray<EditorWorkspace>,
  config: Readonly<Types.Config>,
): ReadonlyArray<ReadonlyArray<string>> {
  const lines = new Map<string, ReadonlyArray<string>>();
  for (const workspace of workspaces) {
    const { fields } = universeIndex('en', workspace);
    for (const [id, appearance] of page.headings.flatMap((heading) => heading.fields)) {
      const elsewhere =
        isBorrowed(appearance) || (isTodoField(id) && !todoFieldApplies(id, config));
      const field = elsewhere ? undefined : fields.get(id);
      if (field === undefined || !storedAt(raw, field, workspace)) continue;
      for (const key of field.configKeys) {
        const block = Routing.destination(key, workspace);
        const path =
          field.dataPath.length > 0
            ? [...storedPath(field.dataPath, workspace)!, key]
            : block === undefined
              ? [key]
              : [block, key];
        const line = LayoutLines.yamlLine(raw, path).join('.');
        if (!lines.has(line) && storedAt(raw, { ...field, configKeys: [key] }, workspace)) {
          lines.set(line, path);
        }
      }
    }
  }
  return [...lines.values()];
}

/**
 * Whether the YAML holds a value for a field at a workspace's destination: one of the keys it
 * writes, at `routing.ts` › `destination` for a root field, or at its own path for a nested one.
 * For a calendar entry's field or a toolbar button's, `raw` is that entry or button as stored.
 *
 * Read from the YAML as stored, never from the merged configuration (it carries every default),
 * from the view blocks the editor re-serializes for labeling (they drop a line equal to its
 * default, such as `column: { event_font_size: 14 }`), or from the authored root keys (a superset
 * of what is stored).
 *
 * @param raw - The stored configuration, or the stored entry or button
 * @param field - The field
 * @param workspace - The workspace whose destination is read
 * @returns `true` when the YAML holds a value there
 */
export function storedAt(
  raw: Readonly<Record<string, unknown>>,
  field: Pick<IndexedField, 'id' | 'dataPath' | 'configKeys'>,
  workspace: EditorWorkspace,
): boolean {
  const { scope } = parseFieldId(field.id);
  if (scope === 'calendar' || scope === 'button') {
    return field.configKeys.some((key) => holdsValue(Routing.atPath(raw, field.dataPath, key)));
  }
  if (isSwitcherLayoutsField(field.id)) {
    const surface = scope === 'card' ? raw : raw[FullSize.FULL_SIZE_KEY];
    // A list that only follows Agenda's modes is theirs, not the switcher's.
    if (isConfigBlock(surface) && LayoutLines.offersByModes(surface)) return false;
  }
  // The view that draws the mode Agenda opens in is no starting layout anybody wrote.
  if (field.id === 'card:starting_layout' && !LayoutLines.writesStart(raw)) return false;
  if (field.dataPath.length > 0) {
    // A layout group is stored in the block of the layout being edited, and in none for All Layouts.
    const path = storedPath(field.dataPath, workspace);
    return (
      path !== undefined &&
      field.configKeys.some((key) => holdsValue(Routing.atPath(raw, path, key)))
    );
  }
  return field.configKeys.some((key) => {
    const block = Routing.destination(key, workspace);
    return holdsFor(field, key, block === undefined ? raw[key] : Routing.atPath(raw, [block], key));
  });
}

/**
 * Where the entry a context names stands, and the list it stands in.
 *
 * @param ctx - Plan context
 * @returns The stored list and the entry's place in it; undefined without an entry
 */
function entryPlace(
  ctx: PlanCtx,
):
  | { readonly entities: ReadonlyArray<string | Types.EntityConfig>; readonly index: number }
  | undefined {
  if (ctx.entry === undefined) return undefined;
  const entities = (Array.isArray(ctx.raw.entities) ? ctx.raw.entities : []) as ReadonlyArray<
    string | Types.EntityConfig
  >;
  const keys = ctx.entryKeys ?? entities.map((_, at) => at);
  const index = keys.indexOf(ctx.entry);
  return index >= 0 && index < entities.length ? { entities, index } : undefined;
}

/**
 * Whether a calendar entry stores a value for a field: in the entry itself, or, for an option
 * the calendar has once, in any entry of the calendar, as `entities.ts` › `toEntityFormData`
 * reads it.
 *
 * @param field - A calendar entry's field
 * @param ctx - Plan context naming the entry
 * @returns `true` when stored
 */
function entryStored(
  field: Pick<IndexedField, 'id' | 'dataPath' | 'configKeys'>,
  ctx: PlanCtx,
): boolean {
  const place = entryPlace(ctx);
  if (place === undefined) return false;
  const { entities, index } = place;
  const id = entityIdOf(entities[index]);
  return field.configKeys.some((key) =>
    entities.some(
      (entry, at) =>
        (at === index ||
          (Entities.isCalendarOption(key) && id !== '' && entityIdOf(entry) === id)) &&
        holdsValue((Entities.asEntityConfig(entry) as unknown as Record<string, unknown>)[key]),
    ),
  );
}

/**
 * Whether the YAML writes a field for the one mode edited, whatever the value: an empty line there
 * (`month.weeks.show_week_numbers: null`, which Numbering's None writes) says something its layout's
 * would otherwise. An empty forecast is no forecast, which is Show the Forecast's to say.
 *
 * @param field - A card field
 * @param ctx - Plan context, one mode's
 * @returns `true` where the mode has a line for it
 */
function writtenInMode(
  field: Pick<IndexedField, 'id' | 'node' | 'dataPath' | 'configKeys'>,
  ctx: PlanCtx,
): boolean {
  const view = viewForWorkspace(ctx.workspace) as Types.BlockView | undefined;
  // Year's page is in no view's workspace, and its block has the mode's lines alone.
  const key = view === undefined ? LayoutLines.YEAR_KEY : OLD_BLOCKS[view].key;
  const path =
    field.dataPath.length === 0 ? [key] : (storedPath(field.dataPath, ctx.workspace) ?? []);
  if (path[1] === 'weather') {
    const forecast = Routing.atPath(ctx.raw, [key], 'weather');
    if (forecast !== undefined && !Reset.saysForecast(forecast))
      return field.node.name === 'position';
  }
  const own = path.reduce<unknown>(
    (from, each) => (isConfigBlock(from) ? from[each] : undefined),
    ctx.raw,
  );
  return (
    isConfigBlock(own) &&
    field.configKeys.some(
      (each) =>
        own[each] !== undefined &&
        (refinementHolds(parseFieldId(field.id).name, each, own[each]) ?? true),
    )
  );
}

/**
 * Whether a field is stored where this context writes it, or holds text being typed.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @returns `true` when stored here
 */
function storedHere(field: IndexedField, ctx: PlanCtx): boolean {
  if (isEntryField(field.id)) return entryStored(field, ctx);
  if (ctx.place !== undefined && writtenInMode(field, ctx)) return true;
  if (storedAt(ctx.raw, field, ctx.workspace)) return true;
  const key = Routing.pendingKey(field.node.name, ctx.workspace, field.dataPath);
  return ctx.pending?.[key] !== undefined;
}

/**
 * Whether a field a gate withholds holds a value of its own here. A calendar's control derived
 * from an option another control writes holds one only where that option reads otherwise for
 * it: Icon Source answers for `label`, so a text label is not an icon source held back, while
 * Home Assistant's icon stored under a text label type is.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @returns `true` when it does
 */
function holdsOwnValue(field: IndexedField, ctx: PlanCtx): boolean {
  if (!storedHere(field, ctx)) return false;
  const name = field.node.name;
  if (!isEntryField(field.id) || field.configKeys.includes(name)) return true;
  const place = entryPlace(ctx);
  if (place === undefined) return true;
  const { entities, index } = place;
  const entry = Entities.asEntityConfig(entities[index]) as unknown as Record<string, unknown>;
  const bare = Object.fromEntries(
    Object.entries(entry).filter(([key]) => !field.configKeys.includes(key)),
  ) as unknown as Types.EntityConfig;
  const list = entities.map((each, at) => (at === index ? bare : each)) as Types.EntityConfig[];
  const read = (one: Types.EntityConfig, all: Types.EntityConfig[]): unknown =>
    (Entities.toEntityFormData(one, all) as Record<string, unknown>)[name];
  return !deepEqual(
    read(entry as unknown as Types.EntityConfig, entities as Types.EntityConfig[]),
    read(bare, list),
  );
}

/**
 * Whether the top level stores a value for one of a root field's keys.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @returns `true` when it does
 */
function topStored(field: IndexedField, ctx: PlanCtx): boolean {
  return (
    field.dataPath.length === 0 &&
    field.configKeys.some((key) => holdsFor(field, key, ctx.raw[key]))
  );
}

/**
 * Whether a card field has a copy per layout: a root option some layout routes to its block, or
 * a field nested in a layout's block.
 *
 * @param field - The field
 * @returns `true` when its value can differ between layouts
 */
export function hasLayoutCopy(field: Pick<IndexedField, 'dataPath' | 'configKeys'>): boolean {
  if (field.dataPath.length > 0) return isLayoutCopyPath(field.dataPath);
  return field.configKeys.some((key) =>
    ViewConfig.VIEWS.some((view) => Routing.destination(key, view) !== undefined),
  );
}

/** Whether a layout keeps a copy of its own of one of the options a field writes. */
const copiedIn = (field: IndexedField, view: Types.EffectiveView): boolean =>
  field.configKeys.some((key) => Routing.destination(key, view) !== undefined);

/**
 * Whether a layout draws one of a field's keys at a default of its own, different from the card's,
 * where its page writes none: no line for all of its layout or the whole card says otherwise.
 *
 * @param field - The field
 * @param view - The layout
 * @param config - The configuration, merged or stored
 * @returns `true` when it does
 */
function divergent(field: IndexedField, view: Types.EffectiveView, config: object): boolean {
  return (
    field.dataPath.length === 0 &&
    field.configKeys.some(
      (key) =>
        ViewConfig.hasDivergentDefault(key, view) && !Routing.inheritsLine(config, view, key),
    )
  );
}

/**
 * Whether one of a field's keys takes a line written for all of Agenda, on List's or Day Cards'
 * page.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @param view - The layout; the scope's where absent
 * @returns `true` when it does
 */
function agendaStored(
  field: IndexedField,
  ctx: PlanCtx,
  view: Types.EffectiveView | undefined = viewForWorkspace(ctx.workspace),
): boolean {
  const [group, ...rest] = field.dataPath;
  const block = view === undefined || view === 'year' ? undefined : OLD_BLOCKS[view].key;
  // An option of the layout's own, as Minimum Day Width is Month's.
  if (group !== undefined && group === block) {
    return field.configKeys.some((key) =>
      holdsValue(LayoutLines.fromAgenda(ctx.raw, view, key)?.value),
    );
  }
  if (group !== undefined) {
    // A mode's own forecast takes the place of all of its layout's as a whole.
    const shared = group === 'weather' && LayoutLines.fromAgenda(ctx.raw, view, group)?.value;
    return (
      isConfigBlock(shared) &&
      !isConfigBlock(Routing.atPath(ctx.raw, [block as string], group)) &&
      field.configKeys.some((key) => holdsValue(Routing.atPath(shared, rest, key)))
    );
  }
  return field.configKeys.some((key) => {
    const line = LayoutLines.fromAgenda(ctx.raw, view, key);
    return line !== undefined && holdsFor(field, key, line.value);
  });
}

/**
 * The mode whose line decides a setting of one that draws the same rows, as List's does in Column List.
 *
 * @param field - The field
 * @param seen - The configuration seen in the mode, and the mode's workspace
 * @returns The mode, or nothing where the line is the layout's
 */
export function likeStored(
  field: IndexedField,
  { raw, workspace }: Pick<PlanCtx, 'raw' | 'workspace'>,
): { readonly like?: Place } {
  const view = viewForWorkspace(workspace);
  const [group] = field.dataPath;
  const keys = group === 'weather' ? [group] : field.configKeys;
  const like = keys
    .map((key) => LayoutLines.fromAgenda(raw, view, key))
    .find((line) => line !== undefined)?.like;
  return like === undefined ? {} : { like };
}

/**
 * Where a calendar's field reads the card's value: the layout the preview draws.
 *
 * @param ctx - Plan context
 * @returns The workspace
 */
function cardScope(ctx: PlanCtx): EditorWorkspace {
  return ctx.previewed ?? ctx.workspace;
}

/**
 * A calendar option's card counterpart as it applies in a workspace, in comparable form.
 *
 * @param option - The calendar option
 * @param config - Merged configuration
 * @param workspace - Workspace
 * @returns The card's value, or `undefined` for an option without one
 */
function cardCounterpart(
  option: string,
  config: Readonly<Types.Config>,
  workspace: EditorWorkspace,
): unknown {
  const key = CARD_COUNTERPART[option];
  if (key === undefined) return undefined;
  if (option === 'show_weather') {
    return ViewConfig.showsEventWeatherIn(
      LayoutLines.paged(config) as Types.Config,
      viewForWorkspace(workspace),
    );
  }
  const effective = Routing.workspaceConfig(config, workspace);
  return normalizeRootValue(key, effective[key as keyof Types.Config]);
}

/**
 * Whether a field inherits a value that differs from the default (rule 1).
 *
 * On the card, only in a layout's scope: the field takes the top level's value, and the top level
 * stores one different from the card's default, compared as a derived control shows it. A top-level value the layout ignores because it
 * defaults differently does not apply, so it does not count. On a calendar entry, for the options
 * that override a card setting: the entry follows the card, and the card's value here differs
 * from what it is with nothing stored.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @returns `true` when it inherits a different value
 */
function inheritedDifferent(field: IndexedField, ctx: PlanCtx): boolean {
  if (isEntryField(field.id)) {
    const { name } = parseFieldId(field.id);
    if (!(name in CARD_COUNTERPART) || entryStored(field, ctx)) return false;
    if (CARD_COUNTERPART[name] === undefined) return false;
    // In any of the card's layouts the option applies in, the card's value is not its default.
    const values = cardValuesBehind(field, name, ctx.config, ctx);
    const defaults = cardValuesBehind(field, name, defaultConfig(), ctx);
    return values.some((value, at) => !deepEqual(value, defaults[at]));
  }

  const view = viewForWorkspace(ctx.workspace);
  if (view === undefined || field.dataPath.length > 0) return false;
  if (Routing.valueSource(ctx.config, ctx.workspace, field.node.name) !== 'inherited') return false;
  const fallback = Config.DEFAULT_CONFIG as unknown as Record<string, unknown>;
  const name = field.node.name;
  // The nearest line: all of Agenda's, else the card's.
  const line = (key: string): unknown =>
    (LayoutLines.fromAgenda(ctx.raw, view, key) ?? { value: ctx.raw[key] }).value;
  if (isSyntheticKey(name)) {
    // A derived control differs by what it shows, not by its option's raw value: Leave Out
    // Repeated Countdowns reads `show_countdown: true` as off, which is its default.
    const stored = field.configKeys.filter((key) => holdsFor(field, key, line(key)));
    if (stored.length === 0) return false;
    const top = { ...Config.DEFAULT_CONFIG } as Record<string, unknown>;
    for (const key of stored) top[key] = line(key);
    const { derive } = SYNTHETIC_FIELDS[name];
    return !deepEqual(
      derive(top as unknown as Types.Config, view),
      derive(Config.DEFAULT_CONFIG, view),
    );
  }
  return field.configKeys.some(
    (key) =>
      holdsValue(line(key)) &&
      !deepEqual(normalizeRootValue(key, line(key)), normalizeRootValue(key, fallback[key])),
  );
}

/**
 * The added-set key for a field or a family in this context.
 *
 * @param id - Field id, or `family:<id>`
 * @param ctx - Plan context
 * @returns The key, entry-scoped on a calendar entry's page
 */
function addedKey(id: string, ctx: PlanCtx): string {
  return ctx.entry === undefined ? id : `entry:${ctx.entry}:${id}`;
}

/**
 * The members of a family, on the card's pages or on a calendar entry's.
 *
 * @param family - The family
 * @param ctx - Plan context
 * @returns Their ids
 */
function familyMembers(family: FamilyId, ctx: PlanCtx): FieldId[] {
  return ctx.entry === undefined
    ? Reset.cardFamilyMembers(family)
    : Reset.entryFamilyMembers(family);
}

/**
 * Why a family is live: any member that applies here is stored or inherits a different value,
 * the family was added, or every setting is shown. Its members are shown and hidden together.
 *
 * @param family - The family
 * @param ctx - Plan context
 * @returns The reason, or `undefined` while it waits in its Add row
 */
function familyWhy(
  family: FamilyId,
  ctx: PlanCtx,
): Extract<FieldState, { kind: 'live' }>['why'] | undefined {
  const members = familyMembers(family, ctx).flatMap((id) => ctx.present.fields.get(id) ?? []);
  if (members.some((field) => storedHere(field, ctx))) return 'stored';
  if (members.some((field) => inheritedDifferent(field, ctx))) return 'inherited';
  // A member added alone, as search adds one, brings its family: they are shown together.
  const ids = [`family:${family}`, ...familyMembers(family, ctx)];
  if (ids.some((id) => ctx.added.has(addedKey(id, ctx)))) return 'added';
  return ctx.showEverySetting ? 'every' : undefined;
}

/**
 * Why a present field is live, by its appearance.
 *
 * @param field - The field, present here
 * @param appearance - How its page shows it
 * @param ctx - Plan context
 * @returns The reason, or `undefined` while it is not live
 */
function liveWhy(
  field: IndexedField,
  appearance: Appearance,
  ctx: PlanCtx,
): Extract<FieldState, { kind: 'live' }>['why'] | undefined {
  if (keepsControl(appearance)) return 'essential';
  if (typeof appearance === 'object' && 'family' in appearance) {
    return familyWhy(appearance.family, ctx);
  }

  if (storedHere(field, ctx)) return 'stored';
  if (typeof appearance === 'object' && 'with' in appearance) {
    if (ctx.added.has(addedKey(field.id, ctx))) return 'added';
    const modes = typeof appearance.with === 'string' ? [appearance.with] : appearance.with;
    for (const mode of modes) {
      const state = fieldState(mode, appearanceOf(mode) ?? 'add', ctx);
      if (state.kind === 'live') return state.why;
    }
    return ctx.showEverySetting ? 'every' : undefined;
  }
  if (inheritedDifferent(field, ctx)) return 'inherited';
  if (ctx.added.has(addedKey(field.id, ctx))) return 'added';
  // A kept setting is drawn only while the card holds it, whatever else is shown.
  if (appearance === 'kept') return undefined;
  return ctx.showEverySetting ? 'every' : undefined;
}

/**
 * The form data a gate's conditions read: the card's in the workspace, and the entry's own.
 *
 * @param ctx - Plan context
 * @returns The data
 */
function gateData(ctx: PlanCtx): GateData {
  const card = formData(ctx.config, ctx.workspace, ctx.pending);
  const place = entryPlace(ctx);
  const entities = ctx.config.entities ?? [];
  const entry = place === undefined ? undefined : entities[place.index];
  return entry === undefined
    ? { card }
    : { card, entry: Entities.toEntityFormData(entry, entities) };
}

/** Per universe, the options its fields write, so another id writing one of them is not new here. */
/**
 * What a field writes, independent of its id: `card:<key>` for each root key, `card:<path>` for a
 * nested field, `calendar:<key>` for a calendar entry's field.
 *
 * @param field - The field
 * @returns Its written options
 */
function writes({ id, dataPath, name, configKeys }: Writer): string[] {
  if (isEntryField(id)) return configKeys.map((key) => `calendar:${key}`);
  if (dataPath.length > 0) return [`card:${[...dataPath, name].join('.')}`];
  return configKeys.map((key) => `card:${key}`);
}

/**
 * The layouts that offer a field this workspace does not, unless this workspace offers the same
 * option under another id: one option can be two ids, `layout:day_spacing` (All Layouts, List,
 * Columns) and `separators:day_spacing` (Grid), and Grid must not read "List adds here: Day
 * Spacing".
 *
 * @param id - Field id, outside this workspace's universe
 * @param ctx - Plan context
 * @returns The layouts, in order; empty when none, or when this workspace writes the option
 */
function otherLayouts(id: FieldId, ctx: PlanCtx): Types.EffectiveView[] {
  // A calendar's page is built for the card's layouts already, so only another one can offer more.
  const built =
    ctx.entry !== undefined && isEntryField(id)
      ? entryViews(ctx.config as Types.Config, ctx.workspace)
      : [];
  const views = ViewConfig.VIEWS.filter(
    (view) =>
      view !== ctx.workspace && !built.includes(view) && universeIndex('en', view).fields.has(id),
  );
  if (views.length === 0) return [];
  // A calendar's option has one id in every layout, so a card field writing the same option here
  // says nothing about it.
  if (built.length > 0) return views;
  const options = writersIn(views[0])
    .filter((field) => field.id === id)
    .flatMap(writes);
  const isWrittenHere = writersIn(ctx.workspace).some(
    (field) =>
      writes(field).some((option) => options.includes(option)) && ctx.universe.fields.has(field.id),
  );
  return isWrittenHere ? [] : views;
}

/**
 * What withholds a field the kind of card decides (`todos.ts`): a to-do field, which a card
 * without lists never builds, names nothing there; the sidebar button waits on the toolbar, as
 * every toolbar control does; on a card with lists and no calendar, what acts beside a calendar
 * waits on one (`gates.ts` › `HAS_CALENDAR`); and on any card with lists, what the card ignores
 * there waits on none (`gates.ts` › `NO_TODO_LIST`). The toolbar comes first, as the outer
 * condition: the card's own for its Sidebar Button, the full-size card's for that card's.
 *
 * @param id - Field id, withheld here
 * @param ctx - Plan context
 * @returns The gate and its unmet condition; `null` for a field that names nothing here;
 *   `undefined` for one the kind of card has no say over
 */
function todoGate(id: FieldId, ctx: PlanCtx): { gate: Gate; unmet: Prereq } | null | undefined {
  const own = isTodoField(id);
  const noList = needsNoList(id);
  if (!own && !noList && !needsCalendar(id)) return undefined;
  if (!todosApply(ctx.config)) return own ? null : undefined;
  if (noList) return { gate: NO_LIST_GATE, unmet: NO_TODO_LIST };
  // A setting that acts on events alone waits on a calendar before anything of its own: Open
  // Links waits on two event presses a card with lists alone withholds too.
  if (CALENDAR_FIELDS.includes(id) && todoOnly(ctx.config)) {
    return { gate: CALENDAR_GATE, unmet: HAS_CALENDAR };
  }
  const gate =
    gateOf(id) ??
    (id === SIDEBAR_BUTTON
      ? GATES.toolbar
      : id === FULL_SIZE_SIDEBAR_BUTTON
        ? GATES.full_size_toolbar
        : undefined);
  const unmet = gate && firstUnmet(gate, gateData(ctx));
  if (gate !== undefined && unmet !== undefined) return { gate, unmet };
  if (needsCalendar(id) && todoOnly(ctx.config))
    return { gate: CALENDAR_GATE, unmet: HAS_CALENDAR };
  return null;
}

/**
 * A field's place in the shown set.
 *
 * @param id - Field id
 * @param appearance - How its page shows it
 * @param ctx - Plan context; on a calendar entry's page its `present` is the entry's own index
 * @returns The field's state
 */
export function fieldState(id: FieldId, appearance: Appearance, ctx: PlanCtx): FieldState {
  if (appearance === 'button-rows') return LIVE_ESSENTIAL;

  const present = ctx.present.fields.get(id);
  if (present) {
    const why = liveWhy(present, appearance, ctx);
    if (why !== undefined) return { kind: 'live', why };
    return appearance === 'kept' || (typeof appearance === 'object' && 'with' in appearance)
      ? NONE
      : { kind: 'add' };
  }

  const field = ctx.universe.fields.get(id);
  if (field) {
    const todo = todoGate(id, ctx);
    if (todo === null) return NONE;
    const gate = todo?.gate ?? gateOf(id);
    const unmet = todo?.unmet ?? (gate && firstUnmet(gate, gateData(ctx)));
    if (gate === undefined || unmet === undefined) return NONE;
    // A mode's value stores nothing of its own where its mode reads the same option: Start Date
    // reads the `start_date` A Fixed Date and Relative to Today write, so `start_of_week` is in use.
    const mode = ctx.universe.fields.get(unmet.field);
    if (
      mode !== undefined &&
      !isEntryField(id) &&
      field.dataPath.length === 0 &&
      field.configKeys.length > 0 &&
      field.configKeys.every((key) => mode.configKeys.includes(key))
    ) {
      return { kind: 'gated', gate, unmet };
    }
    if (holdsOwnValue(field, ctx)) return { kind: 'inactive', gate, unmet, source: 'here' };
    if (!isEntryField(id) && agendaStored(field, ctx)) {
      return { kind: 'inactive', gate, unmet, source: 'agenda' };
    }
    if (
      viewForWorkspace(ctx.workspace) !== undefined &&
      !isEntryField(id) &&
      field.dataPath.length === 0 &&
      field.configKeys.some(
        (key) =>
          Routing.destination(key, ctx.workspace) !== undefined &&
          holdsFor(field, key, ctx.raw[key]),
      )
    ) {
      return { kind: 'inactive', gate, unmet, source: 'all-layouts' };
    }
    return { kind: 'gated', gate, unmet };
  }

  // Nor is a to-do field offered from another layout on a card that builds it in none.
  if (isTodoField(id) && !todoFieldApplies(id, ctx.config)) return NONE;
  const views = otherLayouts(id, ctx);
  return views.length > 0 ? { kind: 'other-layout', views } : NONE;
}

/**
 * A heading's fields in the order a scope draws them. On Month's pages a setting that acts in the
 * weeks comes before one Month reads only in a day's list and the panel, the settings marked Day
 * List & Panel ({@link readsInMonthDayListOnly}), each group in registry order: the wide month,
 * which a Month card draws on all but a narrow screen, reads first. Every other scope draws the
 * registry's order, which `pages.ts` places by scope, coarse to fine, for every layout at once,
 * so a field moved there for Month would move in List and Columns too.
 *
 * @param heading - The heading
 * @param workspace - Editing scope
 * @param present - The fields built here, which say what each one writes
 * @returns The fields, in drawing order
 */
export function fieldsInDrawOrder(
  heading: HeadingDef,
  workspace: EditorWorkspace,
  present: FieldLookup['fields'],
): HeadingDef['fields'] {
  if (viewForWorkspace(workspace) !== 'month') return heading.fields;
  const late = ([id]: HeadingDef['fields'][number]): boolean => {
    const field = present.get(id);
    return field !== undefined && readsInMonthDayListOnly(field);
  };
  const first = heading.fields.filter((entry) => !late(entry));
  return first.length === heading.fields.length
    ? heading.fields
    : [...first, ...heading.fields.filter(late)];
}

/**
 * A heading's fields on the page being drawn: in drawing order, and on one mode's page those the
 * mode can hold a value of its own for, the whole card's settings and their references apart.
 *
 * @param heading - The heading
 * @param ctx - Plan context
 * @returns The fields, in drawing order
 */
export function fieldsHere(heading: HeadingDef, ctx: PlanCtx): HeadingDef['fields'] {
  const fields = fieldsInDrawOrder(heading, ctx.workspace, ctx.present.fields);
  const { place } = ctx;
  if (place === undefined) return fields;
  return fields.filter(([id, appearance]) => {
    const field = ctx.universe.fields.get(id);
    return !isBorrowed(appearance) && field !== undefined && readsField(field, place);
  });
}

/**
 * Whether a setting is found, opened and edited on Card & Header rather than at its home: Card
 * Height on a card of lists alone (`pages.ts` › `TODO_ONLY_COPIES`), which reaches no layout's
 * page, its Size & Spacing included, and reads the height Card & Header, Layout Defaults' scope,
 * writes.
 *
 * @param id - Field id
 * @param config - The card's configuration
 * @returns `true` for Card Height and its two heights on a card of lists alone
 */
export function atTodoOnlyCopy(id: FieldId, config: Readonly<Types.Config>): boolean {
  return TODO_ONLY_COPIES.has(id) && todoOnly(config);
}

/**
 * Whether a setting drawn here has a line of its own where this context writes it.
 *
 * @param id - Field id
 * @param ctx - Plan context
 * @returns `true` where it has, or holds text being typed
 */
export function isSetHere(id: FieldId, ctx: PlanCtx): boolean {
  const field = ctx.present.fields.get(id) ?? ctx.universe.fields.get(id);
  return field !== undefined && storedHere(field, ctx);
}

/**
 * Whether Show Only What's Set Here keeps a setting: one the mode writes, or text held for it.
 *
 * @param id - Field id
 * @param state - Its place in the shown set
 * @param ctx - Plan context, one mode's
 * @returns `true` where it is kept
 */
function setsApart(id: FieldId, state: FieldState, ctx: PlanCtx): boolean {
  if (state.kind === 'inactive') return state.source === 'here';
  return state.kind === 'live' && isSetHere(id, ctx);
}

/**
 * Plans the headings of a list of them.
 *
 * @param headings - The headings, in registry order
 * @param ctx - Plan context
 * @returns A plan per heading, its fields in drawing order ({@link fieldsInDrawOrder})
 */
function planHeadings(headings: ReadonlyArray<HeadingDef>, ctx: PlanCtx): HeadingPlan[] {
  return headings.map((heading) => {
    const live: Array<HeadingPlan['live'][number]> = [];
    const add: AddItem[] = [];
    const gated: Array<HeadingPlan['gated'][number]> = [];
    const inactive: Array<HeadingPlan['inactive'][number]> = [];
    const references: Array<HeadingPlan['references'][number]> = [];
    const families = new Map<FamilyId, FieldId[]>();

    for (const [id, placed] of fieldsHere(heading, ctx)) {
      // Card Height's copies on Card & Header are a card of lists alone's, which reaches no layout.
      if (placed === 'copy' && TODO_ONLY_COPIES.has(id) && !todoOnly(ctx.config)) continue;
      if (placed === 'reference') {
        if (ctx.present.fields.has(id)) references.push({ id });
        // The Sidebar Button's row is a card with lists' while its toolbar is hidden too, saying so.
        else if (id === SIDEBAR_BUTTON && todosApply(ctx.config) && ctx.universe.fields.has(id)) {
          references.push({ id, off: true });
        }
        continue;
      }
      // A copy is drawn, gated and folded as at home.
      const appearance = placed === 'copy' ? (appearanceOf(id) ?? 'add') : placed;
      const state = fieldState(id, appearance, ctx);
      if (ctx.onlySet && !setsApart(id, state, ctx)) continue;
      switch (state.kind) {
        case 'live':
          live.push({
            id,
            appearance,
            why: state.why,
            ...(placed === 'copy' ? { copy: true } : {}),
          });
          break;
        case 'add':
          if (typeof appearance === 'object' && 'family' in appearance) {
            let ids = families.get(appearance.family);
            if (!ids) {
              families.set(appearance.family, (ids = []));
              add.push({ kind: 'family', family: appearance.family, ids });
            }
            ids.push(id);
          } else {
            add.push({ kind: 'field', id });
          }
          break;
        case 'gated':
          if (state.gate.kind === 'gate') gated.push({ id, gate: state.gate, unmet: state.unmet });
          break;
        case 'inactive':
          inactive.push({ id, gate: state.gate, unmet: state.unmet, source: state.source });
          break;
        // Another layout's setting is search's to name (`search.ts`); a page leaves it out.
        case 'other-layout':
        case 'none':
          break;
      }
    }
    const withheld =
      live.length === 0 &&
      add.length === 0 &&
      inactive.length === 0 &&
      gated.length > 0 &&
      gated.every((each) => each.gate === CALENDAR_GATE);
    return withheld
      ? { heading, live, add, gated, inactive, references, withheld }
      : { heading, live, add, gated, inactive, references };
  });
}

/**
 * What a page draws: per heading its live fields, Add row, gate line and stored-but-not-in-use
 * lines. A reference under a heading the kind of card withholds goes to the next heading the page
 * draws, as the Sidebar Button's row goes under Text & Spacing, which styles the list rail it opens,
 * on a card with lists alone (spec §18.3).
 *
 * @param page - The page
 * @param ctx - Plan context
 * @returns The plan
 */
export function planPage(page: PageDef, ctx: PlanCtx): { headings: HeadingPlan[] } {
  const headings = planHeadings(page.headings, { ...ctx, page: ctx.page ?? page.id });
  let carried: HeadingPlan['references'] = [];
  const moved = headings.map((plan) => {
    if (plan.withheld) {
      carried = [...carried, ...plan.references];
      return plan.references.length === 0 ? plan : { ...plan, references: [] };
    }
    if (carried.length === 0) return plan;
    const references = [...plan.references, ...carried];
    carried = [];
    return { ...plan, references };
  });
  return { headings: moved };
}

/** The member of a list's entry each list setting with a value of its own stores. */
const LIST_STORED_MEMBER: Readonly<Record<string, string>> = {
  [SHOW_IN_CALENDAR]: 'show_in_calendar',
};

/**
 * Whether a list's entry stores a value for a setting the page draws as stored but not in use while
 * the card withholds it: the one decision the page's plan and search share.
 *
 * @param id - A list setting's field id
 * @param entry - The list's entry as written
 * @returns `true` where the entry stores the setting's own member
 */
export function listStoresWithheld(id: FieldId, entry: unknown): boolean {
  return (
    hasOwn(LIST_STORED_MEMBER, id) &&
    isConfigBlock(entry) &&
    entry[LIST_STORED_MEMBER[id]] !== undefined
  );
}

/**
 * What withholds a list's setting on this card (spec §18.2): Show on Calendar Days waits on a
 * calendar. The one decision the list's page and Stored Settings both read, so neither offers a
 * setting as live that the card ignores.
 *
 * @param id - A list setting's field id
 * @param config - The card's configuration
 * @returns The gate and its unmet condition, or `undefined` where the setting applies
 */
export function todoListGate(
  id: FieldId,
  config: Readonly<Types.Config>,
): { gate: Gate; unmet: Prereq } | undefined {
  if (id === SHOW_IN_CALENDAR && !todosMixed(config)) {
    return { gate: CALENDAR_GATE, unmet: HAS_CALENDAR };
  }
  return undefined;
}

/**
 * What a to-do list's page draws (spec §18.2): every field its label's shape and Belongs To call
 * for, each on every list's page; Show on Calendar Days, Belongs To and its calendar withheld on a
 * card with lists alone, a heading left with none withheld with them, as the To-dos page's headings
 * are ("Appears once the card has a calendar."); and the lane's name withheld where no layout draws
 * lanes (`todoListGate`). A withheld setting the entry stores a value for is drawn as stored but not
 * in use, with its Reset, as a calendar's page draws one. What This List Can Do holds no field.
 *
 * @param config - The card's configuration
 * @param present - The list's own fields (`todoListFieldIndex` for its label's shape); absent, all
 * @param entry - The list's entry as stored, for the values it holds
 * @returns A plan per heading
 */
export function planTodoList(
  config: Readonly<Types.Config>,
  present?: ReadonlyMap<FieldId, unknown>,
  entry?: unknown,
): HeadingPlan[] {
  return TODO_LIST_GROUPS.map((heading): HeadingPlan => {
    const live: Array<HeadingPlan['live'][number]> = [];
    const gated: Array<HeadingPlan['gated'][number]> = [];
    const inactive: Array<HeadingPlan['inactive'][number]> = [];
    for (const [id, appearance] of heading.fields) {
      // A label field the list's shape does not call for is not built, as on a calendar's page.
      if (present !== undefined && !present.has(id)) continue;
      const withheld = todoListGate(id, config);
      if (withheld === undefined) {
        live.push({ id, appearance, why: 'essential' });
      } else if (listStoresWithheld(id, entry)) {
        inactive.push({ id, ...withheld, source: 'here' });
      } else gated.push({ id, ...withheld });
    }
    const plan = { heading, live, add: [], gated, inactive, references: [] };
    return live.length === 0 && inactive.length === 0 && gated.length > 0
      ? { ...plan, withheld: true }
      : plan;
  });
}

/**
 * The context for one calendar entry's page: the entry's own present index, and its key.
 *
 * @param entry - The entry as stored
 * @param key - Its key
 * @param ctx - Plan context for the card
 * @returns The entry's context
 */
function entryCtx(entry: string | Types.EntityConfig, key: number, ctx: PlanCtx): PlanCtx {
  const { schema } = acrossFor(entry, ctx);
  return { ...ctx, present: entityFieldIndex(schema), entry: key };
}

/** Each configuration's entries across their layouts, by workspace and entry. */
const acrossCache = new WeakMap<object, Map<string, EntryAcross>>();

/**
 * A calendar entry's fields across the layouts its page is built for, kept per configuration.
 *
 * @param entry - The entry as stored
 * @param ctx - Plan context
 * @returns Its fields and the layouts that build each
 */
function acrossFor(entry: string | Types.EntityConfig, ctx: PlanCtx): EntryAcross {
  let byEntry = acrossCache.get(ctx.config);
  if (byEntry === undefined) acrossCache.set(ctx.config, (byEntry = new Map()));
  const cacheKey = `${ctx.workspace}\u0000${JSON.stringify(entry)}`;
  let across = byEntry.get(cacheKey);
  if (across === undefined) {
    across = entrySchemaAcross(entry, schemaCtx(ctx.config as Types.Config, ctx.workspace, 'en'));
    byEntry.set(cacheKey, across);
  }
  return across;
}

/**
 * The layouts a calendar entry's field applies in, among those its page is built for, and those.
 *
 * @param field - A calendar entry's field
 * @param ctx - Plan context naming the entry
 * @returns The field's layouts and the page's, or `undefined` with no entry named
 */
function entryLayouts(
  field: IndexedField,
  ctx: PlanCtx,
):
  | {
      readonly of: ReadonlyArray<Types.EffectiveView>;
      readonly all: ReadonlyArray<Types.EffectiveView>;
    }
  | undefined {
  const place = entryPlace(ctx);
  if (place === undefined) return undefined;
  const across = acrossFor(place.entities[place.index], ctx);
  const of = across.layoutsOf.get(field.node.name) ?? across.views;
  // Year is no layout an option is missing from, unless the option names it.
  return { of, all: across.views.filter((view) => view !== 'year' || of.includes(view)) };
}

/**
 * The card's value behind a calendar option in each layout the option applies in, and in each other
 * mode of it viewers can be brought to: what Follow the Card takes there.
 *
 * @param field - A calendar entry's field
 * @param name - Its option
 * @param config - The configuration to read
 * @param ctx - Plan context naming the entry
 * @returns The values, each layout's first the one it opens in; the starting layout's alone with no entry
 *   named
 */
function cardValuesBehind(
  field: IndexedField,
  name: string,
  config: Readonly<Types.Config>,
  ctx: PlanCtx,
): unknown[] {
  const views = entryLayouts(field, ctx)?.of ?? [cardScope(ctx)];
  const raw = ctx.raw as Record<string, unknown>;
  const full = FullSize.opensFullSize(raw);
  const [key] = (CARD_COUNTERPART[name] ?? name).split('.');
  const read = (from: Readonly<Types.Config>, view: EditorWorkspace): unknown =>
    // Year's page has countdowns of its own, the card's where it says nothing.
    view === 'year' && name.startsWith('show_countdown')
      ? yearFormBlock(from)[name.slice('show_'.length)]
      : name in CARD_COUNTERPART
        ? cardCounterpart(name, from, view)
        : normalizeRootValue(name, Routing.workspaceConfig(from, view)[name as keyof Types.Config]);
  return views.flatMap((view) => [
    read(config, view),
    ...VIEW_LAYOUTS.flatMap(placesOf)
      .filter(
        (each) =>
          LayoutLines.pageViewOf(each) === view &&
          readsLine(key, each) &&
          LayoutLines.isReached(raw, each, full),
      )
      .map((each) => read(seenAs({ ...ctx, config }, each).config, view)),
  ]);
}

/**
 * What a calendar entry's page draws, per group.
 *
 * @param entry - The entry as stored
 * @param key - Its key
 * @param ctx - Plan context for the card; its `entryKeys` place the entry among its calendar's
 * @param present - The entry's fields as its page builds them, where the caller has them
 * @returns A plan per group
 */
export function planEntry(
  entry: string | Types.EntityConfig,
  key: number,
  ctx: PlanCtx,
  present?: FieldLookup,
): HeadingPlan[] {
  const own = entryCtx(entry, key, ctx);
  return planHeadings(ENTRY_GROUPS, present === undefined ? own : { ...own, present });
}

/**
 * Whether a card field is drawn on one of Whole Card's pages (`pages.ts` › `WHOLE_CARD_PAGES`),
 * where every setting is the whole card's and none says so: the page being drawn, else the
 * field's home, as a search result opens it.
 *
 * @param id - Field id
 * @param ctx - Plan context
 * @returns `true` on Card & Header, Events, Weather & Language, Taps & Refresh, Start & Layout Switcher, To-dos
 *   and Year
 */
function onWholeCardPage(id: FieldId, ctx: PlanCtx): boolean {
  const page = ctx.page ?? placementOf(id)?.page;
  return [WHOLE_CARD_PAGES, START_PAGES, TODO_PAGES, YEAR_PAGES].some((pages) =>
    pages.has(page as never),
  );
}

/**
 * The layouts a whole-card field does nothing in: Grid for Open Links, Month for Today's Weekday
 * Color. Empty where it reaches every layout.
 *
 * @param field - A card field with no layout copy
 * @returns The layouts, in the card's order
 */
function layoutsIgnoring(field: Pick<IndexedField, 'configKeys'>): Types.EffectiveView[] {
  if (field.configKeys.length === 0) return [];
  return ViewConfig.VIEWS.filter((view) =>
    field.configKeys.every((key) => !ViewConfig.appliesToView(key, view)),
  );
}

/**
 * The card paths a field speaks for: its own, and for a mode each value drawn with it, as Accent
 * Color's mode draws the accent itself, so the row a user sees names the calendars storing their
 * own.
 *
 * @param field - A card field
 * @param ctx - Plan context
 * @returns The paths, the field's own first
 */
function counterpartPaths(field: IndexedField, ctx: PlanCtx): string[] {
  const pathOf = (each: IndexedField): string => [...each.dataPath, each.node.name].join('.');
  appearanceOf(field.id);
  const drawn = [...(appearances ?? [])].flatMap(([id, appearance]) => {
    if (typeof appearance !== 'object' || !('with' in appearance)) return [];
    const modes = typeof appearance.with === 'string' ? [appearance.with] : appearance.with;
    const value = modes.includes(field.id) ? ctx.universe.fields.get(id) : undefined;
    return value === undefined ? [] : [pathOf(value)];
  });
  return [pathOf(field), ...drawn];
}

/**
 * The entries storing their own value for the calendar option a card field is overridden by.
 *
 * @param field - A card field
 * @param ctx - Plan context
 * @returns Their keys, in list order
 */
function overridingEntries(field: IndexedField, ctx: PlanCtx): number[] {
  const paths = counterpartPaths(field, ctx);
  const option = Object.keys(CARD_COUNTERPART).find((each) =>
    paths.includes(CARD_COUNTERPART[each] ?? ''),
  );
  if (option === undefined) return [];
  const entities = (Array.isArray(ctx.raw.entities) ? ctx.raw.entities : []) as ReadonlyArray<
    string | Types.EntityConfig
  >;
  const keys = ctx.entryKeys ?? entities.map((_, at) => at);
  return entities.flatMap((entry, at) =>
    holdsValue((Entities.asEntityConfig(entry) as unknown as Record<string, unknown>)[option])
      ? [keys[at]]
      : [],
  );
}

/**
 * What a setting of the card opened full size says about its value: set for full size, the
 * full-size card's own, or the card's, which reaches it unchanged (`full-size.ts`). Each layout
 * whose own value `overlay:` holds says so, "Grid Has Its Own: 3", so Days To Show never claims a
 * count a layout does not open with.
 *
 * @param path - Its path inside `overlay:`
 * @param ctx - Plan context
 * @returns The words
 */
function fullSizeState(path: ReadonlyArray<string>, ctx: PlanCtx): StateWords {
  const source = FullSize.fullSizeSource(ctx.raw, path);
  const words: StateWords['words'] =
    source === 'set'
      ? { kind: 'set-full-size' }
      : source === 'default'
        ? { kind: 'full-size-default' }
        : {
            kind: 'follows-card',
            value: Routing.atPath(ctx.config, path.slice(0, -1), path[path.length - 1]),
          };
  const own = FullSize.fullSizeLayoutsOwn(ctx.raw, path).map((each) => ({ ...each, stored: true }));
  // The card's own mode where full size cannot open in it: its list, or its count, says another.
  if (path.join() === 'mode') {
    const { layout, mode, card, every } = LayoutLines.fullStart(
      ctx.config as unknown as Readonly<Record<string, unknown>>,
    );
    if (every.length === 1) return { words, oneDay: true };
    if (source === 'set') return { words };
    if (mode !== card) return { opensIn: { layout, word: mode } };
  }
  // Month draws its weeks and Year its months, whatever the count says: then it is for what viewers
  // switch to.
  const { view } = FullSize.fullSizePreview(ctx.raw);
  const aside = path.join() === 'days_to_show' && (view === 'month' || view === 'year');
  return {
    words,
    ...(own.length > 0 && { layoutsOwn: own }),
    ...(aside && { onlyIn: FullSize.fullSizeCounts(ctx.config as Types.Config), aside }),
  };
}

/** The card as a page of Agenda sees it, kept with the configuration it was made from. */
const seenBy = new WeakMap<object, Map<string, Pick<PlanCtx, 'config' | 'raw'>>>();

function seenAs(
  { config, raw }: PlanCtx,
  edited: LayoutLines.Edited,
): Pick<PlanCtx, 'config' | 'raw'> {
  let known = seenBy.get(config);
  if (known === undefined) seenBy.set(config, (known = new Map()));
  const key = `${edited.layout}/${edited.mode}`;
  let seen = known.get(key);
  if (seen === undefined) {
    seen = {
      config: stateIn({ config: config as Types.Config, pending: {} }, edited).config,
      raw: LayoutLines.seenIn(raw, edited),
    };
    known.set(key, seen);
  }
  return seen;
}

/**
 * What a field says about its value: the prototype's `stateOf`, plus the lines for
 * the layouts and the calendars that store their own.
 *
 * @param field - The field
 * @param ctx - Plan context; for a calendar entry's field it names the entry
 * @returns The words, or `undefined` while nothing is stored and nothing else applies
 */
export function stateOf(field: IndexedField, ctx: PlanCtx): StateWords | undefined {
  const month = viewForWorkspace(ctx.workspace) === 'month';
  const { place } = ctx;
  const monthMark =
    month && readsInMonthDayListOnly(field)
      ? place === undefined
        ? ({ dayList: true } as const)
        : // On the Day List's own page every setting acts there.
          place.mode === 'day_list'
          ? {}
          : ({ dayPanel: true } as const)
      : month && readsInWideMonthOnly(field) && place === undefined
        ? ({ wideMonth: true } as const)
        : {};
  if (isEntryField(field.id)) {
    // A calendar's option some of the card's layouts do not apply says where it does.
    const layouts = entryLayouts(field, ctx);
    const onlyIn =
      layouts !== undefined && layouts.all.length > 1 && layouts.of.length < layouts.all.length
        ? { onlyIn: namedAs(layouts.of) }
        : {};
    if (entryStored(field, ctx)) {
      const place = entryPlace(ctx)!;
      const id = entityIdOf(place.entities[place.index]);
      const shared =
        field.configKeys.some(Entities.isCalendarOption) &&
        place.entities.filter((entry) => entityIdOf(entry) === id).length > 1;
      return { words: { kind: 'set-entry', shared }, ...onlyIn, ...monthMark };
    }
    if (inheritedDifferent(field, ctx)) {
      const { name } = parseFieldId(field.id);
      return {
        words: { kind: 'follows-card', value: cardValuesBehind(field, name, ctx.config, ctx)[0] },
        ...onlyIn,
        ...monthMark,
      };
    }
    return 'onlyIn' in onlyIn || Object.keys(monthMark).length > 0
      ? { ...onlyIn, ...monthMark }
      : undefined;
  }

  const fullSize = FullSize.fullSizePath(field);
  if (fullSize !== undefined) return fullSizeState(fullSize, ctx);

  const view = viewForWorkspace(ctx.workspace);
  const here = storedHere(field, ctx);
  const calendars = overridingEntries(field, ctx);
  let words: StateWords['words'];
  let layoutsOwn: StateWords['layoutsOwn'];

  let notIn: StateWords['notIn'];
  if (place?.layout === 'year') {
    if (here) words = setInMode(field, place, ctx);
    else if (yearStored(field, ctx.raw)) words = { kind: 'from-layout', place };
  } else if (!hasLayoutCopy(field)) {
    // A whole-card setting on a page of per-layout ones says so in every scope, All Layouts too.
    if (onWholeCardPage(field.id, ctx)) words = here ? { kind: 'set' } : undefined;
    else words = { kind: 'whole-card', stored: here };
    const ignoring = layoutsIgnoring(field);
    if (ignoring.length > 0) notIn = namedAs(ignoring);
  } else if (atTodoOnlyCopy(field.id, ctx.config as Types.Config)) {
    // A card of lists alone draws no layout: the root option is the one value it reads, so no
    // layout's own or ignoring facts apply to it.
    words = here ? { kind: 'set' } : undefined;
  } else if (view === undefined) {
    if (here) words = { kind: 'set-all-layouts' };
    // Layout Defaults' value reaches only the layouts that read the option.
    const ignoring = layoutsIgnoring(field);
    if (ignoring.length > 0) notIn = namedAs(ignoring);
    // Each layout that stores its own, and each that offers the field and defaults it otherwise:
    // the All Layouts value does not reach either.
    const top = shownValue(ctx.config, 'shared', field);
    // Agenda and Grid by the line their modes share, then each mode that has one of its own.
    const together = Object.values(SEEN_TOGETHER).flatMap((edited) => {
      const views = LayoutLines.viewsOf(edited).filter((each) =>
        universeIndex('en', each).fields.has(field.id),
      );
      const at = views[0];
      if (at === undefined) return [];
      const seen = seenAs(ctx, edited);
      const isShared = copiedIn(field, at) && storedAt(seen.raw, field, at);
      const shared = {
        view: namedAs(LayoutLines.viewsOf(edited))[0],
        value: shownValue(seen.config, at, field),
        stored: true,
      };
      const ofModes = placesOf(edited.layout).flatMap((each) => {
        const own = seenAs(ctx, each);
        const view = LayoutLines.pageViewOf(each)!;
        if (!readsField(field, each) || !storedAt(own.raw, field, view)) return [];
        return [{ view, place: each, value: shownValue(own.config, view, field), stored: true }];
      });
      return [{ views, isShared, own: [...(isShared ? [shared] : []), ...ofModes], ofModes }];
    });
    const others = ViewConfig.VIEWS.flatMap((each): NonNullable<StateWords['layoutsOwn']> => {
      const value = shownValue(ctx.config, each, field);
      const seen = together.find(({ views }) => views.includes(each));
      if (seen === undefined) {
        // Only a layout that keeps its own copy of the option can store one. For any other the
        // destination is the top level, so `storedAt` would find the All Layouts line itself and
        // name it the layout's own: "Month Has Its Own: 7" for a Days To Show Month ignores.
        if (copiedIn(field, each) && storedAt(ctx.raw, field, each)) {
          return [{ view: each, value, stored: true }];
        }
      } else if (seen.isShared || seen.ofModes.some(({ view }) => view === each)) return [];
      const ownDefault =
        divergent(field, each, ctx.raw) &&
        universeIndex('en', each).fields.has(field.id) &&
        !deepEqual(value, top);
      return ownDefault ? [{ view: each, value, stored: false }] : [];
    });
    const own = [...together.flatMap((each) => each.own), ...others];
    if (own.length > 0) layoutsOwn = own;
  } else if (here && place !== undefined) {
    words = setInMode(field, place, ctx);
  } else if (here) {
    const unset = defaultHere(field, ctx);
    words = {
      kind: 'set-layout',
      view,
      sameAsDefault:
        unset !== undefined &&
        deepEqual(shownValue(ctx.config, ctx.workspace, field, ctx.pending), unset.value),
    };
  } else if (agendaStored(field, ctx)) {
    words =
      place === undefined
        ? { kind: 'from-agenda' }
        : { kind: 'from-layout', place, ...likeStored(field, ctx) };
  } else if (divergent(field, view, ctx.raw)) {
    words = { kind: 'layout-default', view };
  } else if (topStored(field, ctx)) {
    words = { kind: 'from-all-layouts' };
  }

  const ofAll = place === undefined ? ctx.edited : undefined;
  if (ofAll && !here) {
    // A mode whose built-in value is another than the one shown, which a line for all of them beats.
    const shown = shownValue(ctx.config, ctx.workspace, field);
    const own = placesOf(ofAll.layout).flatMap((each): NonNullable<StateWords['layoutsOwn']> => {
      const at = LayoutLines.pageViewOf(each)!;
      if (!readsField(field, each)) return [];
      const seen = seenAs(ctx, each);
      const value = shownValue(seen.config, at, field);
      if (storedAt(seen.raw, field, at) || deepEqual(value, shown)) return [];
      return [{ view: at, place: each, value, stored: false }];
    });
    if (own.length > 0) layoutsOwn = own;
  }

  const readers = ofAll
    ? readersOf(field, ofAll.layout)
    : field.dataPath[0] === LayoutLines.YEAR_KEY && place === undefined && isYearsPart(field)
      ? LayoutLines.yearReaders(field.node.name).map((mode) => ({ layout: 'year', mode }) as const)
      : month && place === undefined
        ? readersOf(field, 'month')
        : undefined;
  const waits = readers && waitsFor(readers, ctx);
  const fixed = field.id === LANES && keepsLanes(ctx);
  const oneDay =
    field.id === GRID_START &&
    LayoutLines.everyMode('time_grid', ctx.raw as Record<string, unknown>).length === 1;
  if (
    !fixed &&
    !oneDay &&
    words === undefined &&
    (readers === undefined || (month && !ofAll && !waits)) &&
    layoutsOwn === undefined &&
    calendars.length === 0 &&
    notIn === undefined &&
    Object.keys(monthMark).length === 0
  ) {
    return undefined;
  }
  return {
    ...(words ? { words } : {}),
    ...(layoutsOwn ? { layoutsOwn } : {}),
    ...(calendars.length > 0 ? { calendars } : {}),
    ...(notIn ? { notIn } : {}),
    // Month's pages say it only of what waits: their marks name the form a setting acts in.
    ...(readers && (!month || ofAll || waits) && { readBy: readers }),
    ...(waits && { opensAs: waits }),
    ...(fixed && { fixed: true as const }),
    ...(oneDay && { oneDay: true as const }),
    ...(waits ? {} : monthMark),
  };
}

/**
 * The mode a layout opens in where it reads none of what these do. Not for what Month's Day List reads,
 * which a month too narrow for any other mode draws as well.
 */
function waitsFor(readers: ReadonlyArray<Place>, ctx: PlanCtx): Place | undefined {
  const [{ layout }] = readers;
  const mode = LayoutLines.opensIn(
    layout as LayoutLines.ModePage,
    ctx.raw as Record<string, unknown>,
  );
  const reaches = readers.some((each) => each.mode === mode || each.mode === 'day_list');
  return reaches ? undefined : { layout, mode };
}

/** Calendar Lanes, which starts a layout's lanes, or decides them where viewers can't. */
const LANES: FieldId = 'layout:lanes';

/** Where Grid opens. */
const GRID_START: FieldId = 'layout:time_grid.start';

/** Whether the card keeps lanes from viewers, in every layout, as the card reads it. */
const keepsLanes = ({ raw }: PlanCtx): boolean =>
  Routing.atPath(raw, [LayoutLines.HELD, 'time_grid'], LayoutLines.LANES_SWITCH) === false;

/** Whether a setting of Year's page says which of its modes read it: the countdowns' heading does. */
const isYearsPart = (field: IndexedField): boolean => {
  const { length } = LayoutLines.yearReaders(field.node.name);
  return length > 0 && length < modesOf('year').length && !field.node.name.startsWith('countdown');
};

/** Whether the YAML has a setting of Year's page for all of its modes. */
const yearStored = (field: IndexedField, raw: PlanCtx['raw']): boolean =>
  LayoutLines.yearShared(raw, field.node.name) !== undefined;

/** What a setting says that one mode has a line for, on that mode's page. */
function setInMode(field: IndexedField, place: Place, ctx: PlanCtx): StateWords['words'] {
  // One no other mode reads has a single line, on the layout's page and here.
  if (isOnlyOf(field, place)) return { kind: 'set' };
  const shown = shownValue(ctx.config, ctx.workspace, field, ctx.pending);
  const after = withoutLine(field, ctx);
  const value = shownValue(after.config, ctx.workspace, field, after.pending);
  const left = { ...ctx, raw: after.config as unknown as PlanCtx['raw'] };
  const like = place.layout === 'year' ? {} : likeStored(field, left);
  // Without the line a mode may take a default of its own, which is nobody else's value.
  const isTheirs =
    like.like !== undefined || deepEqual(value, shownForAll(field, place, after, ctx));
  return { kind: 'set-mode', place, same: isTheirs && deepEqual(shown, value), ...like };
}

/**
 * What a layout's page of all its modes shows for a setting.
 *
 * @param field - The setting
 * @param place - The mode whose page it is seen on
 * @param state - The state it is read from, as that page has it
 * @param ctx - Plan context
 * @returns The value
 */
function shownForAll(
  field: IndexedField,
  { layout }: Place,
  { config }: WriteState,
  ctx: PlanCtx,
): unknown {
  const form = LayoutLines.seenOut(config);
  const all = Object.values(SEEN_TOGETHER).find((edited) => edited.layout === layout);
  if (all === undefined) return shownValue(form, ctx.workspace, field);
  const at = LayoutLines.viewsOf(all).find((each) =>
    universeIndex('en', each).fields.has(field.id),
  );
  const seen = stateIn({ config: form, pending: {} }, all).config;
  return shownValue(seen, at ?? ctx.workspace, field);
}

/**
 * The editor's write state as a context implies it, for a reset computed from the context alone:
 * the authored root keys are the stored ones.
 *
 * @param ctx - Plan context
 * @returns The state
 */
function impliedState(ctx: PlanCtx): WriteState {
  const entities = ctx.config.entities ?? [];
  return {
    config: ctx.config as Types.Config,
    pending: ctx.pending ?? {},
    authoredRootKeys: new Set(Object.keys(ctx.raw)),
    entryKeys: ctx.entryKeys ?? entities.map((_, at) => at),
    buttonKeys: [],
  };
}

/**
 * The state a reset leaves of a line that says what a layout opens in or offers, which every page is
 * read again without, as its save reads them (`layout-lines.ts` › `withoutLines`).
 *
 * @param target - The reset
 * @param ctx - Plan context
 * @returns The state, or undefined for any other line
 */
function withoutLayoutLine(target: Reset.ResetTarget, ctx: PlanCtx): WriteState | undefined {
  const line = Reset.layoutLine(target, ctx.raw);
  if (line === undefined) return undefined;
  const { edited } = ctx;
  const bare = LayoutLines.withoutLines(edited ? LayoutLines.seenOut({ ...ctx.raw }) : ctx.raw, [
    line,
  ]);
  const raw = edited ? LayoutLines.seenIn(bare, edited) : bare;
  const config = { ...Config.DEFAULT_CONFIG, ...dayTapShown(raw), ...raw };
  return { ...impliedState(ctx), config: config as unknown as Types.Config };
}

/**
 * The modes viewers can be brought to that take a setting's line for the whole card: on the card, on a
 * narrow one or at full size. Without it each goes back to a default of its own, as a month's line does
 * in a List and in Day Cards.
 *
 * @param field - A card field with a copy per layout
 * @param ctx - Plan context
 * @returns The modes
 */
function takingCardLine(field: IndexedField, ctx: PlanCtx): Place[] {
  const raw = ctx.raw as Record<string, unknown>;
  const full = FullSize.opensFullSize(raw);
  return VIEW_LAYOUTS.flatMap(placesOf).filter(
    (each) =>
      readsField(field, each) &&
      linesOf(field).some((key) => LayoutLines.takesCardLine(raw, each, key, full)),
  );
}

/** The layouts a view's block draws. */
const VIEW_LAYOUTS = ['agenda', 'time_grid', 'month'] as const;

/** What a field's lines are found by: its options, or the group they stand in. */
const linesOf = ({ dataPath: [group], configKeys }: IndexedField): ReadonlyArray<string> =>
  group === undefined ? configKeys : [group];

/**
 * What a setting shows once the line that several modes share is gone, all of a layout's or the whole
 * card's: the one value of the modes viewers can open that the line reaches, which take it apart from
 * each other, not the first one's.
 *
 * @param field - A card field
 * @param ctx - Plan context
 * @param after - The state without the line
 * @returns The value, or undefined where those modes go back to different ones
 */
function appliesAfter(
  field: IndexedField,
  ctx: PlanCtx,
  after: WriteState,
): { readonly value: unknown } | undefined {
  const own = { value: shownValue(after.config, ctx.workspace, field, after.pending) };
  const at = (each: Place) =>
    shownValue(
      seenAs({ ...ctx, config: after.config }, each).config,
      LayoutLines.pageViewOf(each)!,
      field,
    );
  const agreed = (values: ReadonlyArray<unknown>) =>
    values.every((value) => deepEqual(value, values[0])) ? { value: values[0] } : undefined;
  if (ctx.edited === undefined && ctx.workspace === 'shared' && hasLayoutCopy(field)) {
    const taking = takingCardLine(field, ctx);
    return taking.length > 0 ? agreed(taking.map(at)) : own;
  }
  if (ctx.edited === undefined || ctx.place !== undefined) return own;
  const { layout } = ctx.edited;
  const raw = ctx.raw as Record<string, unknown>;
  // The line reaches no mode with one of its own, or of the mode it takes its values from.
  const reached = placesOf(layout).filter(
    (each) =>
      readsField(field, each) &&
      !storedAt(seenAs(ctx, each).raw, field, LayoutLines.pageViewOf(each)!) &&
      linesOf(field).some((key) => LayoutLines.takesLayoutLine(raw, each, key)),
  );
  const open = reached.filter((each) => LayoutLines.isReached(raw, each, false));
  const values = (open.length > 0 ? open : reached).map(at);
  return values.length === 0 ? own : agreed(values);
}

/**
 * The default a field has here: what it shows once its line is gone both here and at the top
 * level, the prototype's base for "Same as the Default". That is the layout's own default where it
 * has one, else the card's, worked out from this card, since some defaults follow other options
 * (Columns' minimum days follow the card's day count).
 *
 * @param field - A card field
 * @param ctx - Plan context
 * @returns The value its form would show, or undefined where the modes it reaches have different ones
 */
function defaultHere(field: IndexedField, ctx: PlanCtx): { readonly value: unknown } | undefined {
  const target = { kind: 'field', field, workspace: ctx.workspace } as const;
  const said = withoutLayoutLine(target, ctx);
  if (said) return { value: shownValue(said.config, ctx.workspace, field, said.pending) };
  const here = withoutLine(field, ctx);
  const bare = Reset.reset(here, { kind: 'field', field, workspace: 'shared' });
  return appliesAfter(field, ctx, bare.state);
}

/**
 * What applies once Reset deletes a field's line here: the layout's default, else
 * the All Layouts value, else the card's default; on a calendar entry, the card's value.
 *
 * @param field - The field
 * @param ctx - Plan context; for a calendar entry's field it names the entry
 * @returns The outcome, or `undefined` where nothing is stored here, nothing on the card stands
 *   behind a calendar's option, or Agenda's modes go back to different values
 */
export function resetOutcome(field: IndexedField, ctx: PlanCtx): ResetOutcome | undefined {
  if (!storedHere(field, ctx)) return undefined;

  if (isEntryField(field.id)) {
    const { name } = parseFieldId(field.id);
    if (name in CARD_COUNTERPART && CARD_COUNTERPART[name] === undefined) return undefined;
    if (!(name in CARD_COUNTERPART) && !hasOwn(Config.DEFAULT_CONFIG, name)) return undefined;
    // The card's value in each layout the option applies in: one where they agree, else the
    // calendar goes back to following each layout's.
    const values = cardValuesBehind(field, name, ctx.config, ctx);
    return values.every((value) => deepEqual(value, values[0]))
      ? { kind: 'card', value: values[0] }
      : { kind: 'card', value: values[0], differs: true };
  }

  const after = withoutLine(field, ctx);
  const applies = appliesAfter(field, ctx, after);
  if (applies === undefined) return undefined;
  const { value } = applies;
  const { place } = ctx;
  if (place?.layout === 'year' && !isOnlyOf(field, place) && yearStored(field, ctx.raw)) {
    return { kind: 'layout', place, value };
  }
  const view = viewForWorkspace(ctx.workspace);
  if (view === undefined || !hasLayoutCopy(field)) return { kind: 'default', value };
  const left = { ...ctx, raw: after.config as unknown as PlanCtx['raw'] };
  if (agendaStored(field, left)) {
    return place === undefined
      ? { kind: 'agenda', value }
      : { kind: 'layout', place, value, ...likeStored(field, left) };
  }
  if (divergent(field, view, ctx.raw)) return { kind: 'layout-default', view, value };
  if (!topStored(field, ctx)) {
    // Empty, it names the width the columns have then.
    const isWidth = field.node.name === 'column_width';
    return { kind: 'default', value: isWidth ? ViewConfig.COLUMN_LIST_WIDTH : value };
  }
  return place === undefined ? { kind: 'all-layouts', value } : { kind: 'card-line', place, value };
}

/**
 * The state a reset of a field's line here leaves. In one mode or all of Agenda, as its save leaves it (`one-mode.ts` ›
 * `inMode`): a forecast block that lost its last line goes with it, and the layout's counts again.
 *
 * @param field - A card field
 * @param ctx - Plan context
 * @returns The state
 */
function withoutLine(field: IndexedField, ctx: PlanCtx): WriteState {
  const target = { kind: 'field', field, workspace: ctx.workspace } as const;
  const said = withoutLayoutLine(target, ctx);
  if (said) return said;
  const { state } = Reset.reset(impliedState(ctx), target);
  if (ctx.edited === undefined || ctx.edited.layout === 'year') return state;
  const view = viewForWorkspace(ctx.workspace) as Types.BlockView;
  const { key } = OLD_BLOCKS[view];
  const own = storedBlock(state.config, view, ctx.raw[key]);
  return { ...state, config: { ...state.config, [key]: own } };
}

/**
 * The reset that deletes a field's line here.
 *
 * @param field - The field
 * @param ctx - Plan context
 * @returns The target
 */
function resetTargetFor(field: IndexedField, ctx: PlanCtx): Reset.ResetTarget {
  return isEntryField(field.id) && ctx.entry !== undefined
    ? { kind: 'entry', key: ctx.entry, keys: field.configKeys }
    : { kind: 'field', field, workspace: ctx.workspace };
}

/**
 * The context a reset would leave: the configuration as it would be stored and held, the
 * builders' answer for it, and the added set without what the reset retires.
 *
 * @param ctx - Plan context
 * @param result - The reset
 * @returns The context after it
 */
function afterReset(ctx: PlanCtx, result: Reset.ResetResult): PlanCtx {
  const { state, clearAdded } = result;
  const raw = LayoutLines.settled(toStoredConfig(state.config, state.authoredRootKeys, ctx.raw));
  const config = {
    ...Config.DEFAULT_CONFIG,
    ...dayTapShown(raw),
    ...raw,
  } as unknown as Types.Config;
  if (!Array.isArray(config.entities)) config.entities = [];
  const added = new Set([...ctx.added].filter((key) => !clearAdded.includes(key)));
  const next: PlanCtx = {
    ...ctx,
    raw,
    config,
    added,
    pending: state.pending,
    entryKeys: state.entryKeys,
  };
  if (ctx.entry === undefined) {
    return { ...next, present: fieldLookup(schemaCtx(config, ctx.workspace, 'en')) };
  }
  const place = entryPlace(next);
  const entry = place === undefined ? undefined : config.entities[place.index];
  return entry === undefined ? next : entryCtx(entry, ctx.entry, next);
}

/**
 * Whether a field carries Reset or Remove, decided by the state Reset would leave:
 * a field still live once its line is gone (essential, or still inheriting a value that differs)
 * gets Reset, which keeps the control; one that would leave the page gets Remove, which deletes
 * the line and returns it to its Add row. A field stored nowhere here gets neither, unless it was
 * added this session and Remove can take it back.
 *
 * @param id - Field id
 * @param appearance - How its page shows it
 * @param ctx - Plan context
 * @param state - The editor's write state, which the reset is applied to
 * @returns `reset`, `remove`, or `undefined` for neither
 */
export function resetAction(
  id: FieldId,
  appearance: Appearance,
  ctx: PlanCtx,
  state: WriteState,
): 'reset' | 'remove' | undefined {
  const field = ctx.present.fields.get(id);
  if (field === undefined) return undefined;
  const stored = storedHere(field, ctx);
  if (!stored && !ctx.added.has(addedKey(id, ctx))) return undefined;
  // An essential setting keeps its control whatever is stored, and resetting its own line never
  // withholds it (`tests/editor-shown-set.test.ts` checks that over the gate corpus), so it gets
  // Reset without building what the reset would leave. A mode value's own reset can withhold it
  // (Card Height leaves with its height), so every other setting takes the full path below.
  if (stored && keepsControl(appearance)) return 'reset';
  // A mode's page draws every setting the mode reads, whoever says its value.
  if (ctx.place !== undefined) return stored ? 'reset' : undefined;

  const result = Reset.reset(state, resetTargetFor(field, ctx));
  // Nothing stored here, so the reset deletes no line and the builders' answer is unchanged.
  const after = stored
    ? afterReset(ctx, result)
    : { ...ctx, added: new Set([...ctx.added].filter((key) => !result.clearAdded.includes(key))) };
  if (fieldState(id, appearance, after).kind === 'live') return stored ? 'reset' : undefined;
  return 'remove';
}

/**
 * Whether a setting stays live whatever is stored, while it applies: an essential one, a chip, a
 * chip's qualifier line, Start Date's radio group or a toolbar button's row.
 *
 * @param appearance - How its page shows it
 * @returns `true` when it does
 */
export function keepsControl(appearance: Appearance): boolean {
  return (
    appearance === 'essential' ||
    appearance === 'button-rows' ||
    appearance === 'segmented' ||
    (typeof appearance === 'object' && ('chips' in appearance || 'qualifies' in appearance))
  );
}

/**
 * The tag search gives a field a gate withholds: "Needs Show Description".
 *
 * @param gate - The gate
 * @param data - Form data its conditions read
 * @param language - Editor language
 * @param labelOf - A control's label in that language
 * @returns The tag, or `undefined` while the gate is open
 */
export function needsTag(
  gate: Gate,
  data: GateData,
  language: string,
  labelOf: (id: FieldId) => string,
): string | undefined {
  const needs = needsText(gate, data, language, labelOf);
  if (needs === undefined) return undefined;
  const template = lookup(language, 'search.needs') ?? humanize('search.needs');
  return interpolate(template, { needs });
}
