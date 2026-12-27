/**
 * The editor element: the overview, one page per section, and the `<ha-form>` changes they
 * mediate. Schemas name Home Assistant selectors rather than concrete input elements, because HA
 * renames its components without notice; the editor draws its own rows, headings and radio
 * groups through `views/`.
 */

import {
  mdiArrowDown,
  mdiArrowUp,
  mdiCallSplit,
  mdiCheck,
  mdiClose,
  mdiContentCopy,
  mdiContentDuplicate,
  mdiContentPaste,
  mdiCreation,
  mdiDeleteOutline,
  mdiFormatListBulleted,
  mdiFormatListChecks,
  mdiInformationOutline,
  mdiPlus,
  mdiRestore,
  mdiSwapHorizontal,
  mdiTuneVariant,
} from '@mdi/js';
import {
  LitElement,
  type PropertyValues,
  TemplateResult,
  css,
  html,
  noChange,
  nothing,
  render as renderInto,
  unsafeCSS,
} from 'lit';
import { property, state } from 'lit/decorators.js';
import { cache } from 'lit/directives/cache.js';
import { keyed } from 'lit/directives/keyed.js';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';

import * as AddProfile from './add-profile';
import { Announcer } from './announce';
import * as Audit from './audit';
import * as Buttons from './buttons';
import * as CalendarList from './calendar-list';
import { withCardId } from './card-id';
import * as Chips from './chips';
import * as Colors from './colors';
import * as CreateInHa from './create-in-ha';
import * as Deprecated from './deprecated';
import { docsUrl } from './docs-pages';
import * as Entities from './entities';
import {
  type FieldId,
  type FieldIndex,
  type IndexedField,
  buildFieldIndex,
  builtSchema,
  buttonFieldIndex,
  entityFieldIndex,
  entrySchemaAcross,
  fieldHelper,
  fieldLabel,
  parseFieldId,
  schemaCtx,
  todoListFieldIndex,
} from './field-index';
import * as Filter from './filter';
import * as FullSize from './full-size';
import { CALENDAR_GATE, HAS_CALENDAR, needsText, whenClause, whenText } from './gates';
import { type HaFormSchema, type SelectOption, warmSchema } from './ha-form';
import * as HassKey from './hass-key';
import { HA_ACTION_LABEL_PREFIX, LocalizerRelay, withCardActionLabels } from './hass-localize';
import * as HeldBack from './held-back';
import * as HiddenDetails from './hidden-details';
import { History, type Snapshot } from './history';
import * as IdleReturn from './idle-return';
import * as LabelChoices from './label-choices';
import * as LayoutLines from './layout-lines';
import * as ListInColumns from './list-in-columns';
import * as EditorLocalize from './localize';
import * as Misplaced from './misplaced';
import * as Modes from './modes';
import * as MoveCopy from './move-copy';
import * as Navigation from './navigation';
import { foldsWhileTyped, optionPath } from './normalize';
import { inMode, stateIn } from './one-mode';
import {
  type Appearance,
  CALENDARS_BLOCK,
  ENTRY_GROUPS,
  FAMILIES,
  FULL_SIZE_PAGES,
  type FamilyId,
  type HeadingDef,
  PAGES,
  type PageDef,
  type PageId,
  START_PAGES,
  TODO_LIST_GROUPS,
  TODO_ONLY_COPIES,
  TODO_PAGES,
  TOPIC_PAGES,
  YEAR_PAGES,
  isBorrowed,
  isUnscopedPage,
  keepsNoLayoutCopy,
  placementOf,
  topicsFor,
  wholeCardPages,
} from './pages';
import { PANELS, type PanelExtra, type SchemaCtx, type SubformDef } from './panels';
import * as Pick from './pick';
import * as Plan from './plan';
import * as Prefs from './prefs';
import * as Preview from './preview';
import * as Profiles from './profiles';
import * as QuickSetup from './quick-setup';
import * as People from './quick-setup-people';
import * as QuickSetupReview from './quick-setup-review';
import * as Reorder from './reorder';
import * as Reset from './reset';
import * as Routing from './routing';
import * as Rules from './rules';
import { LABELED_ACTIONS, cardActionLabelKey } from './schemas/actions';
import { TOOLBAR_BUTTON_PATH, buildToolbarButtonSchema, narrowSchema } from './schemas/card';
import {
  ENTITY_TRISTATE_STORED,
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SIZE,
  LABEL_IMAGE_SOURCE,
  buildEntitySchema,
  labelFamily,
  labelFamilyFor,
} from './schemas/entity';
import { layoutName, modeOptions, startOptions } from './schemas/layout';
import {
  QUICK_SETUP_CALENDARS_SCHEMA,
  QUICK_SETUP_NAMED_SCHEMA,
  QUICK_SETUP_PATH,
  QUICK_SETUP_RETURN_SCHEMA,
  QUICK_SETUP_SHARED_SCHEMA,
  QUICK_SETUP_TAPS_SCHEMA,
  QUICK_SETUP_TITLE_SCHEMA,
  QUICK_SETUP_TOOLBAR_SCHEMA,
  QUICK_SETUP_WEATHER_SCHEMA,
} from './schemas/quick-setup';
import { SHOW_IN_CALENDAR, buildTodoListSchema } from './schemas/todo-list';
import { showsEverything, sourceEntries, sourcesAfter, yearCalendars } from './schemas/year';
import * as Search from './search';
import * as Shown from './shown';
import * as SourceMove from './source-move';
import * as Split from './split';
import * as SplitReview from './split-review';
import * as Starts from './starts';
import { type StartsIn, layoutOf } from './starts';
import { DOCS_SITE, STORIES, type StoryId, storyById } from './stories';
import { EDITOR_STRINGS, interpolate } from './strings';
import styles from './styles';
import * as Subforms from './subforms';
import * as Summary from './summary';
import * as Synthetic from './synthetic';
import * as TodoList from './todo-list';
import * as TodoYaml from './todo-yaml';
import * as Todos from './todos';
import * as EditorLanguages from './translations/loader';
import { universeIndex } from './universe';
import * as Unset from './unset';
import * as Value from './value';
import * as AuditView from './views/audit';
import * as CalendarView from './views/calendars';
import * as ChipsView from './views/chips';
import * as ColorView from './views/color';
import * as CreateView from './views/create-in-ha';
import * as Focus from './views/focus';
import * as FullSizeView from './views/full-size';
import * as HistoryView from './views/history';
import { SOURCE_KIND_ICONS, icon } from './views/icon';
import { escapeAction, historyKey, inTextField } from './views/keys';
import * as MenuView from './views/menu';
import * as ModeBar from './views/mode-bar';
import * as MoveCopyView from './views/move-copy';
import * as Overview from './views/overview';
import * as PageView from './views/page';
import * as PickView from './views/pick';
import { PinnedBar } from './views/pinned-bar';
import * as ProfilesView from './views/profiles';
import * as QuickSetupView from './views/quick-setup';
import * as ReorderView from './views/reorder';
import * as RulesView from './views/rules';
import { ScopePreview, type ScopePreviewWant } from './views/scope-preview';
import { scrollContainer } from './views/scroll';
import * as SearchView from './views/search';
import * as ShownView from './views/shown';
import * as SplitView from './views/split';
import * as Wizard from './views/wizard';
import { WEATHER_ENTITY } from './weather-fields';
import * as WordLists from './word-lists';
import * as Workspace from './workspace';
import * as WriteFrames from './write-frames';
import * as Config from '../../config/config';
import * as Constants from '../../config/constants';
import { RETURN_PARTS } from '../../config/idle-return';
import * as CardProfiles from '../../config/profiles';
import { type TodoSetup, viewFullSizeOnly } from '../../config/todo-config';
import * as Types from '../../config/types';
import { LAYOUT_NAMES, type Place, modesOf } from '../../config/v8/layouts';
import { NARROW_BELOW, narrowStart, spelledOut } from '../../config/v8/resolve';
import type { Mode } from '../../config/v8/types';
import * as ViewConfig from '../../config/view';
import { DRAWN_VIEWS } from '../../config/views';
import { resolveAvatar } from '../../rendering/avatar-shape';
import { holdPicture, settlePictures } from '../../rendering/picture';
import { avatarRingStyles, avatarStyles, initialsOf } from '../../todos/avatar';
import { linkedColor } from '../../todos/colors';
import * as TodoConfig from '../../todos/config';
import { loadIntlLocaleData } from '../../translations/intl-locale-data';
import * as LanguageCodes from '../../translations/language-codes';
import { configuredCalendarName } from '../../utils/calendar-names';
import * as EntityColors from '../../utils/entity-colors';
import * as Helpers from '../../utils/helpers';
import { columnsLimit } from '../../utils/list-columns';
import * as Logger from '../../utils/logger';
import * as PersonPictures from '../../utils/person-pictures';
import * as TemplateValues from '../../utils/template-values';
import * as Templates from '../../utils/templates';
import { filterMatchOf } from '../../utils/word-match';
import * as ZoneLoader from '../../utils/zone-loader';

/** The avatar's own stylesheet, shared with the card and `todos.js` (`todos/avatar.ts`). */
const PROFILE_AVATAR_STYLES = avatarStyles(css);

/** The ring a profile's color draws on its avatar where profiles are listed (DESIGN A42). */
const PROFILE_RING_STYLES = avatarRingStyles(
  css,
  unsafeCSS(':is(.profile-list, .src-head, .people-page-face)'),
);

/** The avatar of the shared space Quick Setup offers, by who uses the card. */
const SPACE_AVATARS = { home: 'mdi:home', team: 'mdi:account-group' } as const;

/** Home Assistant's own Visibility editor: the element under a card's Visibility tab. */
const CONDITIONS_EDITOR = 'ha-card-conditions-editor';

/**
 * Whether Home Assistant's Visibility editor declares a property.
 *
 * @param property - The property
 * @returns True where it is defined and declares it
 */
function conditionsEditorTakes(property: 'conditions' | 'hass'): boolean {
  const element = customElements.get(CONDITIONS_EDITOR) as
    { elementProperties?: ReadonlyMap<PropertyKey, unknown> } | undefined;
  return element?.elementProperties?.has(property) === true;
}

/**
 * The `hass` Home Assistant's Visibility editor is handed: `hass` as it is up to 2026.12. From
 * 2027.1 the element declares none and reads what it needs from Home Assistant's contexts, so its
 * property is left alone.
 *
 * @param hass - The editor's `hass`
 * @returns The value for its `hass` binding
 */
function conditionsEditorHass(hass: Types.Hass | undefined): unknown {
  return conditionsEditorTakes('hass') ? hass : noChange;
}

/**
 * Whether every item, and every item under an `and`, `or` or `not`, is a condition.
 *
 * @param list - The items
 * @param isCondition - What else each has to be
 * @returns True where all are
 */
function allConditions(
  list: ReadonlyArray<unknown>,
  isCondition: (item: object) => boolean = () => true,
): boolean {
  return list.every((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return false;
    if (!isCondition(item)) return false;
    const children = (item as { conditions?: unknown }).conditions;
    if (children === undefined || children === null) return true;
    return allConditions(Array.isArray(children) ? children : [children], isCondition);
  });
}

/**
 * Whether a condition says what it asks: by its kind, or, as dashboards wrote a state before
 * conditions had one and the card still reads it, by the entity or the state. `{}` asks nothing.
 */
function asksSomething(item: object): boolean {
  if ('condition' in item)
    return typeof item.condition === 'string' && item.condition.trim() !== '';
  return ['entity', 'entity_id', 'state', 'state_not'].some((key) => key in item);
}

/**
 * A calendar's conditions as Home Assistant's Visibility editor takes them: a list of
 * conditions, empty for none.
 *
 * @param value - `visibility` as stored
 * @returns The list, or undefined where something in it, at any depth, is not a condition, which
 *   Home Assistant's editor fails on and only the YAML box can show as written
 */
function editableConditions(value: unknown): ReadonlyArray<object> | undefined {
  if (value === undefined || value === null) return [];
  const list: unknown[] = Array.isArray(value) ? value : [value];
  return allConditions(list) ? (list as object[]) : undefined;
}

/**
 * Whether two lists of conditions say the same, as stored: compared as JSON, which drops a key
 * holding `undefined` the way the stored YAML does.
 */
function sameConditions(a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** Editors waiting for Home Assistant's Visibility editor to be defined. */
const awaitingConditionsEditor = new Set<{ requestUpdate(): void }>();

let conditionsEditorDefinition: Promise<void> | undefined;

/**
 * Redraws an editor once Home Assistant's Visibility editor is defined, should it arrive after the
 * editor opened. One waiter serves every editor and lets go of one as it is removed
 * (`disconnectedCallback`): a waiter of its own would hold each closed editor for good where Home
 * Assistant never defines the element.
 *
 * @param editor - The editor drawn with the YAML box
 */
function awaitConditionsEditor(editor: { requestUpdate(): void }): void {
  awaitingConditionsEditor.add(editor);
  conditionsEditorDefinition ??= customElements.whenDefined(CONDITIONS_EDITOR).then(() => {
    const waiting = [...awaitingConditionsEditor];
    awaitingConditionsEditor.clear();
    for (const each of waiting) each.requestUpdate();
  });
}

/** The key Home Assistant's Visibility editor asks its entity under (`conditionsEntityContext`). */
const CONDITIONS_ENTITY_CONTEXT = 'conditions-entity-context';

/**
 * Tells Home Assistant's Visibility editor which entity it edits against, as Home Assistant's own
 * card editor does for a card with one entity: the calendar, which a `state` or `numeric_state`
 * condition naming no entity reads. The editor then offers it as the current entity, and writes it
 * out as `entity_id` once such a condition is edited, so a `for` added there reaches core.
 *
 * Answered through Lit's context protocol, the event Home Assistant's own `consume` sends. Should
 * Home Assistant rename the key, nothing answers it and the editor works without an entity, as on
 * a card that has none.
 *
 * @param event - A `context-request`
 * @param entityId - The calendar whose panel holds the editor
 */
function provideCalendar(event: Event, entityId: string): void {
  const request = event as Event & {
    context?: unknown;
    subscribe?: boolean;
    callback?: (value: unknown, unsubscribe?: () => void) => void;
  };
  if (request.context !== CONDITIONS_ENTITY_CONTEXT || typeof request.callback !== 'function') {
    return;
  }
  event.stopPropagation();
  request.callback({ mode: 'current', entityId }, request.subscribe ? () => undefined : undefined);
}

/** The data of a form that draws no field, the one object every render hands it. */
const NO_DATA: Readonly<Record<string, unknown>> = {};

/**
 * The schema context for a scope: what every schema builder reads.
 *
 * @param rawConfig - The configuration as stored
 * @param workspace - The scope
 * @param language - The language the editor draws in (`CalendarCardProEditor._language`)
 * @param held - The mode choices held for the scope (`_heldModes`)
 * @param edited - The one mode edited, or all of Agenda, `rawConfig` as that sees it
 * @returns Schema context
 */
function scopeCtx(
  rawConfig: Types.Config,
  workspace: Workspace.EditorWorkspace,
  language: string,
  held: string,
  edited?: LayoutLines.Edited,
): SchemaCtx {
  const config = Routing.workspaceConfig(rawConfig, workspace);
  const place = LayoutLines.oneMode(edited);
  // Shared has no layout of its own, so its panels are built as list — the base every
  // other view widens. `config.view` stays the card's real displayed view, because that
  // is the value the Starting Layout control edits; see `baseViewForWorkspace`.
  const view = Workspace.baseViewForWorkspace(workspace);

  return {
    view,
    workspace,
    config,
    rawConfig,
    language,
    presentation: JSON.parse(held) as Record<string, string>,
    ...(place && { place }),
    ...(edited && { edited }),
  };
}

/**
 * The editor's state as one mode, or all of Agenda, sees it: what it edits and the YAML it came from.
 *
 * @param config - The configuration as the editor holds it
 * @param raw - The one stored
 * @param pending - The text held
 * @param layout - The layout
 * @param mode - The mode; all of them without
 * @returns The three
 */
function seenState(
  config: Types.Config,
  raw: Record<string, unknown>,
  pending: Record<string, string>,
  layout: Place['layout'],
  mode: Mode | undefined,
): { config: Types.Config; raw: Record<string, unknown>; pending: Record<string, string> } {
  const edited = { layout, ...(mode && { mode }) };
  return { ...stateIn({ config, pending }, edited), raw: LayoutLines.seenIn(raw, edited) };
}

/** What a page of two workspaces draws from its second (`_pageRest`). */
interface PageRest {
  readonly ids: ReadonlySet<FieldId>;
  readonly ctx: SchemaCtx;
  readonly pctx: Plan.PlanCtx;
  readonly present: ReadonlyMap<FieldId, IndexedField>;
  readonly data: Readonly<Record<string, unknown>>;
  /** The page's headings, each with those fields alone. */
  readonly headings: ReadonlyArray<Plan.HeadingPlan>;
}

/** A heading's plan with what the page's second workspace adds to it. */
function withRest(plan: Plan.HeadingPlan, rest: Plan.HeadingPlan): Plan.HeadingPlan {
  if (rest.live.length + rest.add.length + rest.gated.length + rest.inactive.length === 0) {
    return plan;
  }
  return {
    heading: plan.heading,
    live: [...plan.live, ...rest.live],
    add: [...plan.add, ...rest.add],
    gated: [...plan.gated, ...rest.gated],
    inactive: [...plan.inactive, ...rest.inactive],
    references: plan.references,
  };
}

/** Whether a field is one only the second of two workspaces builds. */
const isOfOther = (
  id: FieldId,
  first: Workspace.EditorWorkspace,
  second: Workspace.EditorWorkspace,
): boolean =>
  !universeIndex('en', first).fields.has(id) && universeIndex('en', second).fields.has(id);

/** Keeps an event from going any further than where it started. */
const stopEvent = (event: Event): void => event.stopPropagation();

/** How many times the warm-up searches what it drew before it is drawn away regardless. */
const WARM_UP_ROUNDS = 10;

/** How long the warm-up waits on definitions before it is drawn away regardless, in ms. */
const WARM_UP_MS = 10_000;

/** How many times a preview's card not found is looked for again, half a second apart. */
const PICK_LOOKS = 4;

/**
 * The custom elements below a node, through every shadow root but its own, that are not defined
 * yet, by tag: each still has the prototype it was created with, `HTMLElement`'s. Read off the
 * prototype rather than off `customElements.get`, which cannot see an element a scoped registry
 * defines.
 *
 * @param root - Where to search
 * @param found - The tags found so far
 * @returns The tags
 */
function undefinedBelow(root: ParentNode, found = new Set<string>()): Set<string> {
  for (const element of root.querySelectorAll('*')) {
    if (
      element.localName.includes('-') &&
      Object.getPrototypeOf(element) === HTMLElement.prototype
    ) {
      found.add(element.localName);
    }
    if (element.shadowRoot) undefinedBelow(element.shadowRoot, found);
  }
  return found;
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Where focus goes once Quick Setup closes without Apply's status line: back to its button, else,
 * where a search hides it, to the search's Clear, else to the heading of the place shown.
 */
const QUICK_SETUP_OPENER: ReadonlyArray<string> = [
  '[data-focus="quick-setup"]',
  '[data-quick-setup-open]',
  '[data-focus="search-clear"]',
  '.page-title',
  '.page-group .heading',
  '.row-group .heading',
];

/**
 * One run of Quick Setup, from opening it to Apply or Cancel (backlog item 188): a preview
 * transaction (`preview.ts`) and the wizard's own state.
 */
interface QuickSetupSession extends Preview.PreviewSession {
  /** Everything the editor held as Quick Setup opened: the `before` of Apply's undo step. */
  readonly openingSnapshot: Snapshot;
  readonly step: QuickSetup.QuickSetupStep;
  /** Unset until a story is picked; nothing is previewed before that. */
  readonly answers?: QuickSetup.QuickSetupAnswers;
  /** What the answers build, which the steps read their own state from. */
  readonly builtCard?: Record<string, unknown>;
  /** Whether the preview shows what a narrow card opens in, as it does once that was answered. */
  readonly showsNarrow?: boolean;
  /** The card's id, its own or the one Apply gives it, so the review shows what Apply writes. */
  readonly cardId: unknown;
  /** What Quick Setup knows of the card it opened on: the upgrade's `show_avatar: false` lines. */
  readonly found: QuickSetup.QuickSetupOpening;
  /** Whose row is open on the step about people. */
  readonly member?: number;
  /** What the last press there brought along, until the next answer. */
  readonly brought?: string;
}

/**
 * One run of Split This Calendar on an entry's page, from opening it to Split or
 * Cancel. From Colors on it previews both parts on the card (`preview.ts`); the editor itself
 * keeps the configuration it opened on until Split writes, so any other change, Undo, or leaving
 * the page cancels the run first.
 */
/**
 * A review window's identity: its two ends, as instants.
 *
 * @param window - The window (`split-review.ts` › `reviewWindow`)
 * @returns Its key
 */
function splitWindowKey(window: Pick<SplitReview.ReviewWindow, 'start' | 'end'>): string {
  return `${window.start.getTime()}|${window.end.getTime()}`;
}

interface SplitSession extends Preview.PreviewSession {
  /** The entry's key, which part 1 keeps. */
  readonly key: number;
  /** Part 2's key. */
  readonly newKey: number;
  /** 0 How, 1 Colors and Labels, 2 Review. */
  readonly step: number;
  readonly how?: 'type' | 'words';
  readonly field: Types.FilterField;
  readonly match: Types.FilterMatch;
  /** The Word fields, as typed. */
  readonly terms: ReadonlyArray<string>;
  readonly parts: readonly [Types.EntityConfig, Types.EntityConfig];
  /** The entry as it was opened on. */
  readonly original: string | Types.EntityConfig;
  /** Part 2's first color, the swatch no calendar uses. */
  readonly free?: string;
  /** The review's read: absent until Review opens, `null` once it failed. */
  readonly events?: Types.CalendarEventData[] | null;
  /** Which read the review waits for. */
  readonly reading?: number;
  /**
   * The window that read asked for (`splitWindowKey`). The window's ends are instants of the
   * card's zone, so a zone that moves under Review moves the key, and the read is made again.
   */
  readonly readFor?: string;
}

/** What a color control writes for one of its rows or swatches (`colors.ts` › `ColorSpec`). */
type ColorWrite = Colors.ColorSpec['sources'][number]['write'];

/** Start Date's mode, drawn as the overview's chips. */
const START_DATE_FIELD: FieldId = 'content:start_date_mode';

/** Start Date's Expression, which Relative to Today reveals. */
const START_DATE_EXPRESSION: FieldId = 'content:start_date_offset';

/** Tapping an Event Opens It, which gives way to a line while another action is stored. */

const WORD_LIST_FIELDS = WordLists.WORD_LIST_FIELDS;

const LOOSE_COLOR_FIELD = entityFieldIndex([{ name: 'color', selector: { text: {} } }]).fields.get(
  'calendar:color',
)!;

/** What a color control is drawn for (`element.ts` › `_renderColor`). */
interface ColorArgs {
  /** What following the card paints and says instead of the card's accent: a profile's color. */
  readonly inherited?: string;
  /**
   * The profile a calendar's or a list's own color follows while it writes none, by name: its
   * unset choice reads "Same as Anna" (DESIGN A28).
   */
  readonly follows?: string;
  readonly owner: WriteFrames.WriteOwner;
  readonly spec: Colors.ColorSpec;
  readonly ctx: SchemaCtx;
  /** The control's name: the absorbed mode's label, else the field's. */
  readonly name: string;
  /** The field that stores the color, drawn or not. */
  readonly valueField: IndexedField;
  /** The owner's form data, where the value is read. */
  readonly data: Readonly<Record<string, unknown>>;
  /** What the field shows with nothing stored, for the card's fields. */
  readonly fallback?: unknown;
  /** The value as the YAML holds it at the place it would be written, if any. */
  readonly stored: unknown;
  /** Where the value would be stored, for its draft's key (`colors.ts` › `draftKey`). */
  readonly destination: string;
  /** The field the control is drawn for: the absorbed mode, else the color. */
  readonly anchor: FieldId;
  /** What Undo and Redo focus. */
  readonly focusKey: string;
  /** The form class for a palette outside the indexed card and entry forms. */
  readonly formClass?: 'people-form';
  /** The field's helper: the color's own, else the mode's. */
  readonly helper?: string;
  /** Its state words (`shown.ts`), in its name and under it. */
  readonly words?: string;
  /** The calendar, for an entry's control. */
  readonly entity?: { readonly id: string; readonly name: string };
  /** Where its choice goes for a control outside the owner's field index. */
  readonly write?: (write: ColorWrite, coalesceKey?: string) => void;
}

/** A list whose rows reorder: the calendars, or the toolbar's own buttons. */
type ReorderList = 'calendar' | 'button' | 'todo_list' | 'profile';

/** What a calendar's or a list's row draws for whom it belongs to (backlog item 821). */
/** A calendar entry, by key, or a to-do list, by entity id, whose owner a page shows. */
type OwnerSource =
  | { readonly kind: 'entry'; readonly key: number }
  | { readonly kind: 'todo_list'; readonly entity: string };

/**
 * A question a calendar's or a list's row asks before it writes, while it is open: Put It Under…
 * with the identities to choose from, or Unlink It with what unlinking takes away.
 */
/** The keyboard grab, and the list it holds a row of. */
type Grab = Reorder.GrabState & { readonly list: ReorderList };

/**
 * A handle's `data-focus` key: `handle:calendar.anna` for a calendar, `handle:button:3` for a
 * toolbar button.
 *
 * @param list - Which list
 * @param id - The calendar's entity id, or the button's key
 * @returns The key
 */
function handleFocus(list: ReorderList, id: string | number): string {
  if (list === 'todo_list') return `handle:todo:${id}`;
  if (list === 'profile') return `handle:profile:${id}`;
  return list === 'calendar' ? `handle:${id}` : `handle:button:${id}`;
}

/**
 * The helper under an action field. Home Assistant's `ui_action` selector draws none, whatever
 * `computeHelper` returns, so Tapping an Event and a toolbar button's Tap Action draw their own.
 *
 * @param field - The field
 * @param helper - Its helper
 * @returns The line, or nothing for any other selector
 */
function actionHelper(field: IndexedField, helper: string | undefined): unknown {
  return helper && 'ui_action' in field.node.selector
    ? html`<p class="hint action-helper">${helper}</p>`
    : nothing;
}

/** The icon a list or a calendar made in Home Assistant is given there. */
const CREATE_ICON_SCHEMA: ReadonlyArray<HaFormSchema> = [{ name: 'icon', selector: { icon: {} } }];

/**
 * The line a removal or an applied story leaves under its list ("Removed Ben · Undo"), or what a
 * card from before version 6 is told at the top of the overview.
 */
interface StatusLine {
  readonly kind:
    'entry' | 'button' | 'rule' | 'story' | 'details' | 'audit' | 'todo_list' | 'columns';
  readonly text: string;
  /**
   * The removed calendar's place among the calendars, or the removed list's among the lists, where
   * the line stands in the list.
   */
  readonly at: number;
  /**
   * For a line reset on Stored Settings, its group's key, atop which the line stands; for a number of
   * columns a start took out, the start's field, under which it stands.
   */
  readonly group?: string;
  /** The calendars that hide a field an event's details show since version 6, by entry key. */
  readonly details?: {
    readonly hidden: ReadonlyArray<{
      readonly key: number;
      readonly fields: ReadonlyArray<HiddenDetails.DetailField>;
    }>;
    /** Whether one was made private from the line, which Undo then takes back. */
    readonly wrote: boolean;
  };
}

/**
 * Whether a setting is a plain switch, whose head row starts with Home Assistant's own switch row
 * rather than its name: a boolean no control of the editor's own is composed for.
 *
 * @param field - The field
 * @returns Whether it is
 */
function isSwitchRow(field: IndexedField): boolean {
  return (
    'boolean' in field.node.selector &&
    !Chips.isLegendField(field.id) &&
    !(field.id in Chips.CHIP_LABELS)
  );
}

/**
 * Where a chip's state comes from, as the line under the chips groups them: stored here, set for
 * full size, the full-size card's own default, the card's, from All Layouts, or this layout's own
 * default; none at the default.
 */
type ChipSource =
  'set' | 'set-full-size' | 'full-size-default' | 'card' | 'agenda' | 'source' | 'layout';

/**
 * Where a chip's state comes from (`ChipSource`), from what `plan.ts` › `stateOf` found.
 *
 * @param state - The chip's state
 * @param t - The editor's strings
 * @returns The source, or `undefined` at the default
 */
function chipSource(
  state: Plan.StateWords | undefined,
  t: Shown.Translate,
): ChipSource | undefined {
  switch (state?.words?.kind) {
    case 'from-agenda':
    case 'from-layout':
      return 'agenda';
    case 'from-all-layouts':
      return 'source';
    case 'layout-default':
      return 'layout';
    case 'set-full-size':
      return 'set-full-size';
    case 'full-size-default':
      return 'full-size-default';
    case 'follows-card':
      return 'card';
    default:
      return Shown.stateText(state, t) === undefined ? undefined : 'set';
  }
}

/** What a live field shows besides its control: its state words, and the line under it. */
interface FieldShow {
  readonly words?: string;
  readonly line: TemplateResult | typeof nothing;
  /** The setting's head row, which its heading draws above its control (`_settingShow`). */
  readonly head?: ShownView.SettingHead;
  /** Whether the control is drawn below the head. */
  readonly open?: boolean;
  /** Whether Home Assistant's own switch row starts the head, a switch's only control. */
  readonly switchRow?: boolean;
  /** The helper's element id: the helper sits behind ⓘ, so the form draws none of its own. */
  readonly describedBy?: string;
  /**
   * Whether it is drawn without its page, as search's Edit Here draws it, so a control that
   * reveals another (Start Date's A Fixed Date and Relative to Today) brings it along.
   */
  readonly alone?: boolean;
  /**
   * The words read with the setting's name (`views/shown.ts` › `spokenFacts`): the facts under it,
   * then its "Default".
   */
  readonly facts?: ReadonlyArray<string>;
}

/**
 * What a field's wrapper is named: the setting's name, then the facts under it and its "Default",
 * each a phrase of its own, as its folded row is named. They are in the name, never in the
 * description: accessible-name computation joins what a description names with a bare space, so
 * described together they ran into the helper as one sentence ("Default Large makes them
 * bigger…").
 *
 * @param name - The setting's name
 * @param show - What the field shows besides its control
 * @returns The name
 */
function groupName(name: string, show: FieldShow | undefined): string {
  return ShownView.spokenName([name, ...(show?.facts ?? [])]);
}

/**
 * What a field's wrapper is described by: its helper behind ⓘ, and nothing else.
 *
 * @param show - What the field shows besides its control
 * @returns The helper's id, or nothing
 */
function describedBy(show: FieldShow | undefined): string | typeof nothing {
  return show?.describedBy ?? nothing;
}

/** Whose page a heading is planned for: the card's, or one calendar entry's, by its key. */
type PlanOwner =
  | { readonly kind: 'card' }
  | { readonly kind: 'entry'; readonly key: number }
  | { readonly kind: 'todo_list'; readonly key: number };

const CARD: PlanOwner = { kind: 'card' };

/** Viewers Can Pick, drawn as a checkbox per mode of its layout. */
const MODES_FIELDS: Readonly<Record<FieldId, LayoutLines.ModePage>> = {
  'layout:list.modes': 'agenda',
  'layout:time_grid.modes': 'time_grid',
  'layout:month.modes': 'month',
  'card:year.modes': 'year',
};

/** The same for the layout full size opens in. */
const FULL_SIZE_MODES = 'actions:overlay.modes' as FieldId;

/** How long the preview's card has to settle before it is read (`_watchPreview`). */
const PREVIEW_SETTLES = 150;

/** What a press on a day does. */
const DAY_TAP: FieldId = 'actions:day_tap_action';

/** Full size's Days To Show, and how long a count it cannot take waits for more (`_holdsDays`). */
const FULL_SIZE_DAYS = 'actions:overlay.days_to_show' as FieldId;
const DAYS_PAUSE = 1000;

/** The mode a narrow card opens in, whose choices depend on what is written (`_narrowKept`). */
const NARROW_MODE: FieldId = 'card:narrow.mode';

/** Calendars in Year, drawn as a checkbox per calendar. */
const YEAR_SOURCES = 'card:year.sources' as FieldId;

/** What the card, a narrow one, full size and each layout open in: each drawn as a list of radios. */
const STARTING_LAYOUT: FieldId = 'card:starting_layout';
const FULL_SIZE_VIEW = 'actions:overlay.view' as FieldId;
const LIST_COLUMNS = 'layout:list.columns' as FieldId;
/** Agenda's starts, which can be List in Columns, with whose they are. */
const AGENDA_STARTS: Readonly<Record<FieldId, ListInColumns.Surface>> = {
  'layout:list.start': 'card',
  'actions:overlay.mode': 'full',
};
const START_FIELDS: ReadonlyArray<FieldId> = [
  STARTING_LAYOUT,
  'card:narrow.view',
  NARROW_MODE,
  FULL_SIZE_VIEW,
  'actions:overlay.mode',
  'layout:list.start',
  'layout:time_grid.start',
  'layout:month.start',
  'card:year.start',
];

/** What Starting Layout offers, and what it writes. */
type StartEntry = Workspace.SwitcherLayout | 'todos';
const START_SCHEMA: ReadonlyArray<HaFormSchema> = [{ name: 'view', selector: { text: {} } }];

/** The toolbar's Open Full Size chip, which leads to what it opens the card with while pressed. */
const OPEN_FULL_SIZE = 'card:toolbar.overlay' as FieldId;

/** The layouts' topic pages, which a card with lists alone never reaches. */
const TOPIC_PAGE_IDS: ReadonlySet<string> = new Set(TOPIC_PAGES.map((page) => page.id));

/** Below this width of its own, the editor draws its narrow layout. */
const NARROW_WIDTH = 440;

/** What a string's placeholders are filled with (`strings.ts` › `interpolate`). */
type Words = Record<string, string | number>;

/** The editor's own strings, by literal key, filled in where values are given. */
type Translate = (key: string, values?: Words) => string;

/**
 * Schema-driven configuration editor for Calendar Card Pro.
 */
export class CalendarCardProEditor extends LitElement {
  static get styles() {
    return [styles, PROFILE_AVATAR_STYLES, PROFILE_RING_STYLES];
  }

  /**
   * The card's picture holder, handed over by `getConfigElement` so the editor's avatars are held
   * once with the card's (`rendering/picture.ts` › `holdPicture`, backlog item 850). Unset, as for
   * an editor made by anything else or one a card of another release made, the editor holds with
   * its own copy of the module.
   */
  public holdPicture?: typeof holdPicture;

  /** Whether the editor is narrower than `NARROW_WIDTH`, a phone's dialog: its `narrow` attribute. */
  private _narrow = false;

  private _widthObserver?: ResizeObserver;

  /** What the preview's card shows, once it is found and has settled, and what follows it (`_watchPreview`). */
  @state() private _previewReading?: PickView.PreviewReading;
  private _previewObservers: ReadonlyArray<{ disconnect(): void }> = [];
  private _previewRead?: ReturnType<typeof setTimeout>;
  private _previewWatched?: HTMLElement;

  constructor() {
    super();
    // The editor moves focus to a heading or a dialog's title as a page, a step or a dialog
    // opens, so a screen reader says where it is. A browser shows that focus's ring by its own
    // guess, and WebKit shows it after a press or a tap as well. The `pointer` attribute says the
    // last input in the editor was a pointer, and the stylesheet hides those rings then.
    this.addEventListener('pointerdown', () => this.toggleAttribute('pointer', true), true);
    this.addEventListener('keydown', () => this.toggleAttribute('pointer', false), true);
    this.addEventListener('context-request', (event) => this._localizerRelay.relay(event));
  }

  /** Names the card's actions where Home Assistant's forms ask for its localizer themselves. */
  private readonly _localizerRelay = new LocalizerRelay(() => this._drawnLanguage ?? 'en');

  override connectedCallback(): void {
    super.connectedCallback();
    // Back from the code editor, which Home Assistant opens by removing the editor and closes by
    // putting it back without a new configuration: Lit draws a reattached element only when
    // asked, and `updated` is where the editor writes an upgrade the code editor's YAML needs,
    // watches its sizes and shows the layout it edits in the preview.
    if (this.hasUpdated) this.requestUpdate();
    // Back from the code editor with the warm-up still drawn, or drawn while it was away: it is
    // searched again, afresh.
    if (this._warmKey) void this._finishWarmUp(this._endWarmUp());
    // Back from the code editor, Home Assistant's calendar colors are watched again at once,
    // where a control already asked for them.
    this._holdRegistry();
    if (typeof ResizeObserver === 'undefined') return;
    this._widthObserver ??= new ResizeObserver(() => {
      const root = this.renderRoot.querySelector('.card-config');
      const width = root?.getBoundingClientRect().width ?? 0;
      const narrow = width > 0 && width < NARROW_WIDTH;
      if (narrow !== this._narrow) {
        this._narrow = narrow;
        this.toggleAttribute('narrow', narrow);
      }
      this._fitSwitchRows();
      this._pinBar();
    });
  }

  /** The bar saying which mode is edited, kept in view where `position: sticky` cannot. */
  private _pinnedBar = new PinnedBar(this);

  /** Hands it the bar drawn now, if any. */
  private _pinBar(): void {
    this._pinnedBar.sync(this.isConnected ? this.renderRoot.querySelector('.mode-bar') : null);
  }

  /** Watches the editor's own width and each switch row's control, which Home Assistant draws. */
  private _watchSizes(): void {
    const observer = this._widthObserver;
    if (!observer) return;
    const root = this.renderRoot.querySelector('.card-config');
    if (root) observer.observe(root);
    for (const control of this.renderRoot.querySelectorAll(
      '.setting-head.switch .setting-control',
    )) {
      observer.observe(control);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._widthObserver?.disconnect();
    this._titleCheck.destroy();
    this._titleError = undefined;
    this._colorTemplates.stop();
    // Leaving the visual editor, for the code editor or by closing the dialog, cancels a split
    // that has not been made. A Quick Setup stays open for the way back.
    this._cancelSplit(false);
    awaitingConditionsEditor.delete(this);
    // The warm-up's search ends here, and starts again should the editor come back.
    this._endWarmUp();
    this._drag?.cancel();
    this._endPick(false);
    clearTimeout(this._pickRetry);
    this._pickRetry = undefined;
    this._forgetDays();
    // The code editor keeps the preview, which goes back to the card as written: the layout it
    // opens in, and none of a Quick Setup still open, whose answers Home Assistant never held.
    this._scopePreview.stop();
    this._unwatchPreview();
    this._pinnedBar.stop();
    // The last editor or card out closes the registry subscription (`entity-colors.ts`). What a
    // control asked for is kept, for when the editor comes back (`_holdRegistry`).
    if (this._registryHeld) EntityColors.releaseEntityColors(this._registryChanged);
    this._registryHeld = false;
  }

  /**
   * Marks a bare `requestUpdate()` as pending for `shouldUpdate`, as the card does: a draft
   * committing or a panel opening can land in the same update as a `hass` that changed nothing
   * drawn, and that update then names only `hass` as changed.
   *
   * Lit calls this from its own constructor, before the flag's initializer has run.
   */
  override requestUpdate(...args: Parameters<LitElement['requestUpdate']>): void {
    if (args[0] === undefined) this._bareUpdatePending = true;
    super.requestUpdate(...args);
  }

  /**
   * Skips an update whose only cause is a `hass` that moved nothing the editor draws
   * (`hass-key.ts` › `editorHassKey`), which Home Assistant hands it several times a second. The
   * forms on the live feed, and the warm-up, get that `hass` all the same, straight from here; the
   * steady ones read nothing it changed. An update a bare `requestUpdate()` also asked for always
   * renders, and so does one in which what a value's warm-up read has moved.
   *
   * @param changed - Properties changed since the last update
   * @returns False to skip the update
   */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    const bare = this._bareUpdatePending;
    this._bareUpdatePending = false;
    // A value the warm-up held to its end is held again once what it read has moved
    // (`_finishWarmUp`), in the render this asks for.
    let moved = false;
    for (const [key, stale] of this._warmed) {
      if (stale()) moved = this._warmed.delete(key);
    }
    if (bare || moved || changed.size !== 1 || !changed.has('hass') || !this._config) return true;
    // Quick Setup's answers name calendars and a weather entity its steps draw by name.
    const answers = this._quickSetup?.answers;
    const ids = HassKey.editorEntityIds(
      this._config,
      answers === undefined ? [] : [...answers.calendars, answers.weather],
    );
    if (
      HassKey.editorHassKey(
        changed.get('hass') as Types.Hass | undefined,
        this.hass,
        ids,
        Todos.todosApply(this._config),
        this._adding !== undefined,
      )
    ) {
      return true;
    }

    // The warm-up, the editor's own child, is fed as its forms are while it is drawn.
    this._feedLive(this.renderRoot, this);
    return false;
  }

  /**
   * Hands each element on the live feed below some roots the newest `hass`: wrapped with the card's
   * action names, or as it is for Home Assistant's Visibility editor.
   *
   * @param roots - Where to look
   */
  private _feedLive(...roots: ParentNode[]): void {
    const live = withCardActionLabels(this.hass, this._ctx.language);
    for (const root of roots) {
      for (const element of root.querySelectorAll<HTMLElement & { hass?: unknown }>(
        '[data-hass="live"]',
      )) {
        if (element.localName !== CONDITIONS_EDITOR) element.hass = live;
        else if (conditionsEditorTakes('hass')) element.hass = this.hass;
      }
    }
  }

  /**
   * A fresh card opens from Home Assistant's card picker, which hands focus to the edit dialog's
   * frame a moment after the editor first draws, and then drops it on the page's body. The editor
   * puts it on Start From an Example, its first control, so the keyboard starts inside the dialog.
   * It watches for a second, frame by frame, and stops at the first focus on a control anywhere:
   * what Home Assistant or the user focused stays focused.
   */
  private _greet(): void {
    // Not before the editor has drawn: its first render waits for its language (`_language`).
    if (this._greeted || !this._config || this._drawnLanguage === undefined) return;
    this._greeted = true;
    if (!this._banner) return;
    const until = Date.now() + 1000;
    const greet = (): void => {
      Focus.focusFirst(this.renderRoot, [Focus.byFocusKey('quick-setup')]);
    };
    const step = (): void => {
      if (!this.isConnected) return;
      const active = Focus.deepActive();
      if (active === undefined) return greet();
      // Still the picker, or the dialog's frame rather than a control in it.
      const passing =
        active.localName === 'dialog' || Focus.within(active, 'hui-dialog-create-card');
      if (!passing) return;
      if (Date.now() < until) requestAnimationFrame(step);
      else if (active.localName === 'dialog') greet();
    };
    step();
  }

  /**
   * Has Home Assistant load every element the editor's forms draw before a panel first opens.
   *
   * `ha-form` and `ha-selector` import an element the first time a form holds a node that needs
   * it (`LOAD_ELEMENTS` in its frontend), and a panel now mounts its forms only as it opens, one
   * render before Home Assistant measures it: an element still loading then has drawn nothing,
   * and the panel opens short. Every form used to be drawn as the editor opened, which loaded them
   * all before any click. So once a render has named the forms it draws (`_drawn`), the warm-up is
   * drawn: one form holding a node for each element not defined yet, and one for each value a
   * field of a type in `HassKey.VALUE_SELECTORS` holds, with that value, so that Home Assistant
   * draws, and loads, what the value picks (`warmSchema`); and Home Assistant's Visibility editor
   * holding every calendar's conditions, which it draws with forms of its own. What an earlier
   * warm-up held through to its end is not held again, unless what it read has moved since
   * (`_finishWarmUp`). It is drawn away once nothing below it waits on a definition, or after ten
   * searches or ten seconds. A later render warms whatever a switched layout, an opened gate, a
   * cleared filter or a new value newly needs. Its search ends as the editor is removed, none starts
   * while it is away, and one starts again should it come back from the code editor.
   *
   * It is a child of the editor's own element, which its shadow root never slots, so it is never
   * laid out, painted or exposed; it is inert and `aria-hidden` besides, and no `value-changed` or
   * `config-changed` of its goes further. It takes the live feed, fresh on every update while it
   * is drawn (`shouldUpdate`), since what a value draws can depend on states: Home Assistant's
   * service controls draw a field only for a target that supports it. Its Visibility editor is told
   * the calendar it would edit against.
   */
  /**
   * Fits each switch's head to the lines Home Assistant's label takes: Home Assistant draws its
   * switch row at least 56 px tall with its label at the top, so the box is moved down to center
   * a one-line label in the 44 px head, and the empty part below the label is taken back. A label
   * that wraps keeps every line it takes, so nothing spills into the row below.
   */
  private _fitSwitchRows(): void {
    for (const control of this.renderRoot.querySelectorAll<HTMLElement>(
      '.setting-head.switch .setting-control',
    )) {
      const box = control.getBoundingClientRect();
      if (box.height === 0) continue;
      let bottom = 0;
      const walk = (node: Node): void => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (!node.nodeValue?.trim()) return;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) bottom = Math.max(bottom, rect.bottom);
          return;
        }
        const element = node as Element;
        if (element.shadowRoot) walk(element.shadowRoot);
        for (const child of node.childNodes) walk(child);
      };
      walk(control);
      // Unknown until Home Assistant has drawn its label: the whole box stays.
      const take = bottom === 0 ? 0 : Math.max(0, Math.floor(box.bottom - bottom - 12));
      control.style.marginBottom = `${-take}px`;
    }
  }

  protected override updated(): void {
    this._pruneKept();
    this._localizerRelay.refresh();
    // A switch row is fitted once Home Assistant has drawn it, as the observer reports its size.
    this._watchSizes();
    // A title that is a template is rendered by Home Assistant, which says what is wrong with it.
    if (this.isConnected) {
      this._titleCheck.update(this.hass ?? undefined, this._config?.title);
      if (this._colorTemplates.sync(this.hass ?? undefined, this._drawnColorTemplates)) {
        this.requestUpdate();
      }
    }
    // Said once attached, where a screen reader hears it: `setConfig` comes while detached.
    if (this._pendingDetails.length > 0 && this.hass && this.isConnected) this._tellDetails();
    this._syncPreview();
    this._pinBar();
    this._greet();
    this._holdRegistry();
    if (!this._drawn) return;
    // Every key the drawn forms hold, held or not: `warmSchema` asks about each one it meets.
    const drawn = new Set<string>();
    const keep = (key: string): boolean => {
      drawn.add(key);
      return !this._warmed.has(key) && !customElements.get(key);
    };
    const [keys, schema, data] = warmSchema(this._drawn, keep, HassKey.VALUE_SELECTORS);
    const held = [...this._drawnConditions.keys()].filter(keep);
    // A value the configuration no longer holds is forgotten; element types and conditions stay.
    for (const each of this._warmed.keys()) {
      if (/^ha-\S+ /.test(each) && !drawn.has(each)) this._warmed.delete(each);
    }
    // Sorted, since a page that names the same elements in another order needs nothing more.
    const key = [...keys, ...held].sort().join('\n');
    if (key === this._warmKey) {
      // A render while it is drawn feeds it as a skipped one would.
      this._feedLive(this);
      return;
    }
    this._warmKey = key;
    this._warmData = data;
    // Each warm-up a run of its own, which ends an earlier one's search so it cannot end this one.
    const run = this._endWarmUp();
    // Asked for only by a condition's editor, so only while a condition is held.
    const calendar = this._drawnConditions.get(held[0]!)!;
    renderInto(
      key
        ? html`<div
            inert
            aria-hidden="true"
            @value-changed=${stopEvent}
            @config-changed=${stopEvent}
            @context-request=${(event: Event) => provideCalendar(event, calendar)}
          >
            <ha-form
              data-hass="live"
              .hass=${withCardActionLabels(this.hass, this._ctx.language)}
              .schema=${schema}
              .data=${data}
            ></ha-form>
            ${
              held.length > 0
                ? html`<ha-card-conditions-editor
                    data-hass="live"
                    .hass=${conditionsEditorHass(this.hass)}
                    .conditions=${held.map((each) => JSON.parse(each))}
                  ></ha-card-conditions-editor>`
                : nothing
            }
          </div>`
        : nothing,
      this,
    );
    // Searched only while attached: a form drawn while the editor is removed draws nothing, so a
    // search would find nothing missing. One drawn meanwhile is searched once it is back.
    if (key && this.isConnected) void this._finishWarmUp(run);
  }

  /**
   * Draws the warm-up away once nothing below it waits on a definition.
   *
   * What a value picks, or a condition's form, is drawn only once the element drawing it is
   * defined, so the warm-up is done when its subtree says so, not when the elements it names are:
   * after each render it is searched, through every shadow root, for elements not defined yet
   * (`undefinedBelow`), and their definitions awaited, until a search finds none. After
   * `WARM_UP_ROUNDS` searches or `WARM_UP_MS` it is drawn away regardless. A run a later warm-up
   * has replaced, or the editor's removal has ended (`_endWarmUp`), stops there, whatever it held,
   * and searches nothing more; an editor put back is searched again (`connectedCallback`).
   *
   * What it held is then not held again while what it read stays as it was: for a value, Home
   * Assistant's services and the attributes of each entity the value names, which its service
   * controls filter their fields by, though not of an entity a target reaches only through an area,
   * a device or a label; for anything else, nothing (`shouldUpdate`).
   *
   * @param run - Which warm-up this is (`updated`)
   */
  private async _finishWarmUp(run: number): Promise<void> {
    const deadline = Date.now() + WARM_UP_MS;
    for (let round = 0; round < WARM_UP_ROUNDS; round++) {
      await new Promise((resolve) => setTimeout(resolve));
      // Ended before it searches: a removed editor's page may be gone by now.
      if (run !== this._warmRun) return;
      const missing = undefinedBelow(this);
      if (missing.size === 0 || Date.now() >= deadline) break;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let wake: (() => void) | undefined;
      await Promise.race([
        Promise.all([...missing].map((tag) => customElements.whenDefined(tag))),
        new Promise((resolve) => (timer = setTimeout(resolve, deadline - Date.now()))),
        new Promise<void>((resolve) => (this._warmWake = wake = resolve)),
      ]);
      clearTimeout(timer);
      if (this._warmWake === wake) this._warmWake = undefined;
      if (run !== this._warmRun) return;
    }
    const values = this._warmData;
    for (const held of this._warmKey.split('\n')) {
      // Every string the value holds, as JSON visits it, read as an entity id.
      const named: string[] = [];
      JSON.stringify(values[held], (_, each: unknown) => {
        if (typeof each === 'string') named.push(each);
        return each;
      });
      const read = (): unknown[] =>
        held in values
          ? [this.hass?.services, ...named.map((id) => this.hass?.states[id]?.attributes)]
          : [];
      const was = read();
      this._warmed.set(held, () => read().some((each, at) => each !== was[at]));
    }
    this._warmKey = '';
    renderInto(nothing, this);
  }

  /**
   * Ends the warm-up's search, waking it where it waits, and counts a new run: a later warm-up's,
   * or none while the editor is removed. Nothing else cancels the search's timer, which can outlive
   * the page it searches, as a test file's page does: a search left waiting would hold the editor
   * for up to `WARM_UP_MS`, then search a page that may be gone (`_finishWarmUp`).
   *
   * @returns The new run
   */
  private _endWarmUp(): number {
    this._warmWake?.();
    this._warmWake = undefined;
    return ++this._warmRun;
  }

  @property({ attribute: false }) hass?: Types.Hass;

  @state() private _config?: Types.Config;

  @state() private _pending: Record<string, string> = {};

  /** The word lists shown as a pattern by choice, by owner and field (`_wordKey`). */
  @state() private _wordModes: ReadonlyMap<string, 'pattern'> = new Map();

  /**
   * The terms a word list's form last sent, by owner and field, shown while they still write the
   * stored pattern: a term just added is empty, and writes nothing until it is typed.
   */
  @state() private _wordDrafts: ReadonlyMap<string, ReadonlyArray<string>> = new Map();
  @state() private _emptyGridHour?: { slot: string; hour: unknown; route: string };
  private _previousGridHour: string | undefined = undefined;

  @state() private _filter: Filter.FilterCriteria = { ...Filter.NO_FILTER };

  /** Show Every Setting and Show YAML Option Names, remembered in this browser (`prefs.ts`). */
  @state() private _prefs: Prefs.Prefs = Prefs.readPrefs();

  /** Whether the overview header's ⋯ menu, which holds the preferences, is open. */
  @state() private _prefsOpen = false;

  /**
   * The place Search Settings in a page header left for the overview's search field, which the
   * overview's Back and Escape in an empty field return to: where the editor was, its scroll
   * position and its name.
   */
  @state() private _searchFrom?: {
    readonly nav: Navigation.NavState;
    readonly scrollTop: number;
    readonly name: string;
  };

  /**
   * The settings added this session, which their pages draw although nothing is stored: field
   * ids, `family:<id>`, `entry:<key>:<id>`, `entry:<key>:family:<id>` (`plan.ts`). A choice of
   * what to look at, so outside the undo snapshot and outside any storage; replaced, never
   * changed in place, so a render sees it move.
   */
  @state() private _added: ReadonlySet<string> = new Set();

  /** Whether a mode's page draws only what the mode sets for itself, until the page is left. */
  @state() private _onlyApart = false;

  /** The Add row open, by its `data-focus` key, and what its box narrows it to. */
  /** The settings whose helper is shown behind its ⓘ, by added-set key. */
  @state() private _helpOpen: ReadonlySet<string> = new Set();

  /** The version of a card that needs a newer editor, which draws and writes nothing for it. */
  @state() private _future?: number;
  /** What a card from before version 6 is to be told, once the editor is attached. */
  private _pendingDetails: ReadonlyArray<HiddenDetails.HiddenDetails> = [];
  @state() private _quickSetup?: QuickSetupSession;

  /** Split This Calendar, while it is open on an entry's page. */
  @state() private _split?: SplitSession;

  /** The panel a split leaves, until the next change or until the page is left. */
  @state() private _splitDone?: { readonly key: number; readonly newKey: number };

  /** Entries a split wrote this session, which the overview tags "New". */
  @state() private _newEntries: ReadonlySet<number> = new Set();

  /** Set while Split writes, so its own change does not cancel it. */
  private _splitting = false;

  /** Counts the review's reads, so a late answer to an older one is dropped. */
  private _reads = 0;

  /** Where the editor is, and where Back goes (`navigation.ts`). */
  @state() private _nav: Navigation.NavState = Navigation.OVERVIEW;

  /**
   * Calendar Filter's form last named this session, by the YAML the editor holds or by its
   * qualifier line, which pressing its chip on writes; Menu, the default, until one is named. The
   * card's own and the full-size card's are remembered apart, by their chip's field.
   */
  private _legendForms = new Map<FieldId, Types.ToolbarLegendMode>();

  /** Draws the preview in the layout being edited (`views/scope-preview.ts`). */
  private _scopePreview = new ScopePreview(
    () => PickView.findEditedCard(this),
    (card) => this._syncPick(card),
  );

  /**
   * Whether Quick Setup's banner shows: decided by the session's first configuration, a fresh
   * card's, and kept until Quick Setup is applied or the banner dismissed.
   */
  @state() private _banner?: boolean;

  /** Whether a fresh card's first focus has been placed, which happens once per editor. */
  private _greeted = false;

  /**
   * The line Stored Settings is editing in place, and its group: kept drawn while it is
   * edited, even once the edit takes it out of the YAML, so its control stays under the cursor.
   */
  @state() private _auditEdit?: {
    readonly line: Audit.AuditLine;
    readonly group: Audit.AuditGroup;
  };

  /** The field a search result opened, highlighted while `lit` (`_openResult`). */
  @state() private _jump?: {
    readonly target: Search.FieldTarget;
    readonly label: string;
    readonly lit: boolean;
  };

  /** The results a result on the overview left, which Return to Results and Escape restore. */
  @state() private _resultsLeft?: Navigation.TrailEntry;

  /** Whether Home Assistant's dialog shows the card beside the editor, so a pick can be made. */
  @state() private _canPick = false;

  /** The place a pick was turned on at, while it is on; a move anywhere else ends it. */
  @state() private _pickingAt?: string;

  /** How many more times a missing preview is looked for (`_syncPick`). */
  private _pickLooks = PICK_LOOKS;

  /** The next look for a missing preview, while one is waiting; cleared as the editor closes. */
  private _pickRetry?: ReturnType<typeof setTimeout>;

  /** Pick From Preview in the preview (`views/pick.ts`). */
  private _picker = new PickView.PreviewPicker(this, {
    label: (part, touch) =>
      this._string(this._ctx, touch ? 'pick.tap' : 'pick.click', {
        label: this._pickName(part),
      }),
    pick: (part) => this._pickPart(part),
    cancel: () => this._endPick(true),
  });

  /** The jump list's count line, as the last render drew it, announced as the query changes. */
  private _resultStatus = '';

  /** Edit Here: the card settings found are drawn as their live controls. */
  @state() private _editHere = false;

  /** The folded results opened to a row per calendar entry, by field id. */
  @state() private _openResults: ReadonlySet<FieldId> = new Set();

  /** The jump list's index, and what it was built from (`_searchIndex`). */
  private _indexKept?: { deps: unknown[]; index: ReadonlyArray<Search.SearchEntry> };

  /** A query typed while an input method composes it, applied once the composition ends. */
  private _composing?: { held?: Filter.FilterCriteria };

  /** The one polite live region's queue (`announce.ts`). */
  private _announcer = new Announcer();

  /** Undo and Redo's steps, for this session (`history.ts`). */
  private _history = new History();

  /** The line a removal or an applied story leaves, until the next change. */
  @state() private _status?: StatusLine;

  /**
   * The color controls' state outside the configuration, by `colors.ts` › `draftKey`: Custom
   * chosen, and the text typed there that the card cannot draw, which is kept here and never
   * written. Kept across closing a control and changing pages; cleared by another choice in the
   * control, by Undo, Redo and Reset, and by a configuration the editor did not send.
   */
  @state() private _colorDrafts: ReadonlyMap<
    string,
    { readonly text?: string; readonly collapsed?: true }
  > = new Map();

  /** The color control open, by owner and field (`_colorKey`). */
  @state() private _openColor?: string;

  private _profilePaletteRun = 0;

  /**
   * Whether a control has described Home Assistant's color for a calendar: an entry's color
   * control, or a calendar's dot on the overview. Kept while the editor is away, for when it
   * comes back.
   */
  private _registryWanted = false;

  /** Whether this editor is subscribed to Home Assistant's calendar colors. */
  private _registryHeld = false;

  /** Draws again once Home Assistant's calendar colors move. */
  private _registryChanged = (): void => this.requestUpdate();

  /**
   * Watches Home Assistant's calendar colors, read through the card's own module, once a control
   * has described one, and only while the editor is attached. Home Assistant keeps the editor while
   * its code editor is open and still hands it every `hass` and every valid edit, so it renders
   * while away: subscribing then would hold the registry open for an editor nobody may bring back.
   * It is taken again as the editor comes back (`connectedCallback`).
   */
  private _holdRegistry(): void {
    if (!this._registryWanted || this._registryHeld || !this.hass || !this.isConnected) return;
    this._registryHeld = true;
    EntityColors.ensureEntityColors(this.hass, this._registryChanged);
  }

  /**
   * The action strip open: a row's, `entry:<key>` or `calendar:<entity id>`, which travels with
   * the row through a move, or `page` for an entry page's ⋮.
   */
  @state() private _openStrip?: string;

  /**
   * The Add dialog, while open (DESIGN §8): what it holds, the button that opened it, and the
   * Avatar choice made before its value is given.
   */
  @state() private _adding?: AddProfile.Draft & { readonly avatarKind?: Profiles.AvatarKind };

  /**
   * The calendars whose `show_avatar: false` the profile upgrade wrote as the card opened
   * (`QuickSetup.upgradeAvatarCalendars`), less any whose `show_avatar` an edit has changed since.
   */
  private _upgradeAvatars: Set<string> = new Set();

  /** The configuration as Home Assistant last sent it from outside, and its working form. */
  private _opened?: {
    readonly raw: Readonly<Record<string, unknown>>;
    readonly working: Readonly<Record<string, unknown>>;
  };

  /**
   * The calendar the keyboard grab holds, and where (`reorder.ts`): session state, outside undo,
   * written only when it drops.
   */
  @state() private _grab?: Grab;

  /** The pointer drag under way on a handle, which Escape cancels. */
  private _drag?: { readonly cancel: () => void };

  /** Whether the next click on a handle repeats what a Space or a drag just did, and is ignored. */
  private _swallowClick = false;

  /** The line under an entry page's header after a Duplicate or a re-point, until the next change. */
  @state() private _entryNotice?: {
    readonly key: number;
    readonly text: string;
    readonly warning: boolean;
  };

  /** Whether `_commit` is running a change, so a write inside it joins that change's step. */
  private _committing = false;

  /** What the live region last said. */
  private _spoken = '';

  /** What this render draws from: the fields built here, and those search reaches. */
  private _drawing?: {
    readonly present: ReadonlyMap<FieldId, IndexedField>;
    readonly shown: ReadonlySet<FieldId>;
    readonly index: FieldIndex;
  };

  /** Each field's Reset or Remove, worked out once per state of the editor (`_resetActionOf`). */
  private _actions?: { readonly from: ReadonlyArray<unknown>; readonly map: Map<string, unknown> };

  /**
   * What Home Assistant's Visibility editor last sent for each profile, by `profile:` and its id
   * (`_conditionsFor`).
   */
  private _emittedConditions = new Map<
    string,
    { readonly entityId: string; readonly conditions: ReadonlyArray<unknown> }
  >();

  private _authoredRootKeys = new Set<string>();

  /**
   * A key per calendar entry, in the order of `entities`, so each entry keeps its own page and
   * its forms' writes reach it, wherever a removal, a duplicate or a move takes it
   * (`write-frames.ts`, `calendar-list.ts`). The editor's own: never written to the configuration.
   */
  private _entryKeys: number[] = [];

  private _nextEntryKey = 0;

  /**
   * A key per toolbar button, in the list's order, so each button keeps its own row, open or
   * closed, through a move and through the removal of another. Replace the array on edits so
   * `_pruneKept` can detect retired owners.
   */
  private _buttonKeys: ReadonlyArray<number> = [];

  private _nextButtonKey = 0;

  /**
   * A key per rule of each entry whose rules a page has drawn, by the entry's key, so a rule's row
   * and its form keep to their rule through a move and through the removal of another
   * (`rules.ts`). Never written to the configuration.
   */
  private _ruleKeys = new Map<number, ReadonlyArray<number>>();

  private _nextRuleKey = 0;

  /** The rule rows open, each as `<entry key>:<rule key>`. */
  @state() private _openRules = new Set<string>();

  /** How a rule row edits its label, where it was switched, by `<entry key>:<rule key>`. */
  @state() private _ruleLabelModes = new Map<string, LabelChoices.LabelMode>();

  /**
   * How many times each rule row was removed, by `<entry key>:<rule key>`: a form drawn before a
   * removal writes nothing, even once Undo brings its rule and its key back, since its row was
   * drawn again. Outside Undo on purpose, so Undo cannot revive a form.
   */
  private _ruleRemovals = new Map<string, number>();

  /**
   * A key per entry of `todo_lists`, as written, so each list keeps its own page and its forms'
   * writes reach it, wherever a move or a removal takes it (`todo-list.ts`). Never written to the
   * configuration.
   */
  private _todoListKeys: number[] = [];

  private _nextTodoListKey = 0;

  /**
   * What `todo_lists` held while this editing session saw the card without a list, so removing
   * the last list puts it back (spec §18.5): absent, `[]`, `null` or a value holding no valid
   * list. Kept here, never in the YAML; a session that opened on a card with lists has none.
   */
  private _listsBefore?: TodoYaml.ListsBefore;

  /** The buttons whose rows are open: session state, outside undo. Add Button opens its own. */
  @state() private _openButtons = new Set<number>();

  private _rawConfig: Record<string, unknown> = {};

  /** Whether a bare `requestUpdate()` is waiting in the current batch (`shouldUpdate`). */
  private _bareUpdatePending = false;

  /** What each form input was last handed, by slot, with what it was made from (`_keep`). */
  private _kept = new Map<string, { readonly from: unknown; readonly value: unknown }>();
  private _keptOwnerKeys?: ReadonlyArray<ReadonlyArray<number>>;

  /**
   * The forms the last render of the panels drew, opened or not, each as its schema and its data
   * (`updated`).
   */
  private _drawn?: (readonly [ReadonlyArray<HaFormSchema>, unknown])[];

  /**
   * The conditions the same render handed the Visibility editor, each as JSON, with the calendar it
   * was handed for (the last, where several calendars hold it).
   */
  private _drawnConditions = new Map<string, string>();

  /** What the warm-up holds, its keys joined by line, empty when it is not drawn (`updated`). */
  private _warmKey = '';

  /** The values the warm-up holds, by key (`warmSchema`). */
  private _warmData: Record<string, unknown> = {};

  /** Which warm-up search is current, counted: a later one, or the editor's removal, ends it. */
  private _warmRun = 0;

  /** Wakes the warm-up search waiting on definitions, should it be ended (`_endWarmUp`). */
  private _warmWake?: () => void;

  /**
   * What a warm-up held through to its end, which is not held again, each with whether what it
   * read has moved since (`_finishWarmUp`). A value's goes once no drawn form holds it (`updated`).
   */
  private _warmed = new Map<string, () => boolean>();

  /**
   * Resolves the configured view to one the editor understands.
   *
   * @param config - Merged configuration
   * @returns The effective editor view
   */
  private _viewForConfig(config: Readonly<Types.Config>): Types.EffectiveView {
    return Routing.startingView(config);
  }

  /**
   * Whether the card starts on the To-dos view: `view: todos` on a card with to-do lists and a
   * calendar, read with its YAML (`TodoSetup.startsOnTodos`).
   *
   * @returns `true` where it does
   */
  private _startsOnTodos(): boolean {
    return Todos.todoSetupOf(this._config!, this._rawConfig).startsOnTodos;
  }

  /**
   * The layout being edited, which the place says: a layout's page and its topics are that
   * layout's (Layout Defaults is `shared`), and Whole Card's pages edit the whole card, in the
   * shared scope, where every value they hold is written. The overview's search, opened from a
   * layout's page, searches that layout, so a result opens where the search began. Anywhere else,
   * a calendar's page, the overview and Stored Settings, it is the layout the card opens in.
   */
  private get _workspace(): Workspace.EditorWorkspace {
    const named = this._namedWorkspace();
    if (named !== undefined) return named;
    const route = this._nav.route;
    if (route.kind === 'page' && isUnscopedPage(route.page)) return 'shared';
    return this._viewForConfig(this._config!);
  }

  /** The one mode of the layout the open page edits by itself (`modes.ts`), if it does. */
  private get _place(): Place | undefined {
    return LayoutLines.oneMode(this._edited);
  }

  /** What the open page edits: one mode by itself, or all of Agenda's together (`modes.ts`). */
  private get _edited(): LayoutLines.Edited | undefined {
    const route = this._nav.route;
    if (route.kind === 'page') {
      return Modes.placeOn(route) ?? Modes.editedIn(route.scope, undefined);
    }
    return Modes.editedIn(this._namedScope(), this._pathNamed()?.mode);
  }

  /**
   * What the open page reads of the configuration: as the editor holds it, or while one mode or all
   * of Agenda is edited, as that sees it (`one-mode.ts`). To read from, never to write: a write runs
   * through `inMode`, which puts it back.
   *
   * @param edited - The mode, or Agenda
   * @returns The merged configuration, the one stored and the text held
   */
  private _seen(edited: LayoutLines.Edited | undefined): {
    readonly config: Types.Config;
    readonly raw: Record<string, unknown>;
    readonly pending: Record<string, string>;
  } {
    if (edited === undefined) {
      return { config: this._config!, raw: this._rawConfig, pending: this._pending };
    }
    const key = `${edited.layout}/${edited.mode}`;
    let made = this._seenMemos.get(key);
    if (made === undefined) this._seenMemos.set(key, (made = Helpers.memoizeLast(seenState)));
    return made(this._config!, this._rawConfig, this._pending, edited.layout, edited.mode);
  }

  /** `_seen` by what is edited, each made again only when what it is made from moves. */
  private _seenMemos = new Map<string, typeof seenState>();

  /**
   * What a workspace is read as: what the open page edits, where the workspace is one of that page's,
   * and all of Agenda for either of Agenda's anywhere else. A calendar's page reads what the card
   * draws, whichever mode's line says it.
   *
   * @param workspace - The workspace
   * @returns The mode or Agenda, or undefined where the workspace's block is its own lines
   */
  private _editedFor(workspace: Workspace.EditorWorkspace): LayoutLines.Edited | undefined {
    const edited = this._edited;
    if (edited && (LayoutLines.viewsOf(edited) as ReadonlyArray<string>).includes(workspace)) {
      return edited;
    }
    // Year's page is built where the whole card's are.
    if (edited?.layout === 'year' && workspace === 'shared') return edited;
    if (this._nav.route.kind === 'entry') return undefined;
    return Modes.editedIn(Workspace.scopeOf(workspace), undefined);
  }

  /**
   * A scope's form data, as its fields read it.
   *
   * @param workspace - The scope
   * @param edited - What it is read as
   * @returns The data
   */
  private _dataIn(
    workspace: Workspace.EditorWorkspace,
    edited = this._editedFor(workspace),
  ): Record<string, unknown> {
    const { config, pending } = this._seen(edited);
    return this._formDataFor(config, workspace, pending);
  }

  /**
   * The layout the place names, rather than the one it falls back to: a layout's page and its
   * topics, and the overview's search where it began on one or a query names one.
   *
   * @returns The layout, or `undefined` where the place names none
   */
  private _namedScope(): Workspace.Scope | undefined {
    const route = this._nav.route;
    const scope = Navigation.routeScope(route);
    if (scope !== undefined) return scope;
    if (route.kind !== 'overview') return undefined;
    // A query qualified by a layout's block (`agenda.day_spacing`) is that layout's.
    return (
      this._pathNamed()?.scope ??
      (this._searchFrom && Navigation.routeScope(this._searchFrom.nav.route))
    );
  }

  /** The layout the overview's search names by a YAML path, with one of Agenda's modes where it does. */
  private _pathNamed(): ReturnType<typeof Search.qualifiedLayout> {
    return this._nav.route.kind === 'overview' && Filter.hasQuery(this._filter)
      ? Search.qualifiedLayout(this._filter.query)
      : undefined;
  }

  /**
   * The workspace the named scope's fields are built in: for Agenda the one that draws the mode
   * edited, and List's for all of it, which has every setting but the few Day Cards has to itself
   * (`_ctxOf`).
   *
   * @returns The workspace, or `undefined` where the place names no layout
   */
  private _namedWorkspace(): Workspace.EditorWorkspace | undefined {
    const route = this._nav.route;
    if (route.kind === 'entry' && route.scope !== undefined) return route.scope;
    const scope = this._namedScope();
    if (scope === undefined) return undefined;
    const place = this._place;
    return (place && LayoutLines.pageViewOf(place)) ?? Workspace.workspacesOf(scope)[0];
  }

  /**
   * A calendar entry's page, opened for one of its fields. The page is built for the card's
   * layouts whatever page the editor was on, so a route names a layout only where a result adds
   * one none of them is: for an option only that layout applies.
   *
   * @param key - The entry's key
   * @param scope - The layout the result adds, where it does
   * @returns The entry's route
   */
  private _entryRoute(key: number, scope?: Workspace.EditorWorkspace): Navigation.Route {
    return scope === undefined || scope === this._entryBase()
      ? { kind: 'entry', key }
      : { kind: 'entry', key, scope };
  }

  /**
   * The workspace a calendar's page is built in: the layout a result added on its route, else
   * `_entryBase`, whatever page a search began on.
   *
   * @returns The workspace
   */
  private _entryWorkspace(): Workspace.EditorWorkspace {
    const route = this._nav.route;
    return route.kind === 'entry' && route.scope !== undefined ? route.scope : this._entryBase();
  }

  /**
   * The workspace a calendar's page is built in with no layout added: the layout the card opens
   * in.
   *
   * @returns The workspace
   */
  private _entryBase(): Workspace.EditorWorkspace {
    return this._viewForConfig(this._config!);
  }

  /**
   * The layout the preview draws where the editor is: the one being edited, or, on Whole Card's
   * pages, which edit in the shared scope, the layout the card opens in, as the preview shows it.
   * On Stored Settings, the scope of the line being changed in place, as `_previewedScope` draws
   * it; on Full-Size Settings, the layout the card opens full size in. A topic opened from there
   * opens under it.
   */
  private get _layoutInView(): Workspace.EditorWorkspace {
    const route = this._nav.route;
    const edited = this._auditEdit?.line.workspace ?? this._auditEdit?.group.workspace;
    if ((route.kind === 'audit' || route.kind === 'notices') && edited !== undefined) {
      return edited;
    }
    if (route.kind === 'page' && FULL_SIZE_PAGES.has(route.page)) {
      return FullSize.fullSizePreview(this._rawConfig).view;
    }
    const whole = route.kind === 'page' && isUnscopedPage(route.page);
    return whole ? this._viewForConfig(this._config!) : this._workspace;
  }

  /**
   * A place as it is opened: a topic page with no layout named opens under the layout being
   * edited, so every topic page is some layout's.
   *
   * @param route - The place
   * @param scope - The layout, where it is not the one being edited
   * @returns The place, under a layout where it is a topic
   */
  private _scoped(
    route: Navigation.Route,
    scope: Workspace.Scope = Workspace.scopeOf(this._layoutInView),
  ): Navigation.Route {
    if (route.kind !== 'page' || isUnscopedPage(route.page)) return route;
    const under = route.scope ?? scope;
    // A topic the scope has no page for, as Layout Defaults has no Weather, opens under the
    // layout the card opens in.
    return topicsFor(under).some((each) => each.id === route.page)
      ? { ...route, scope: under }
      : { ...route, scope: Workspace.scopeOf(this._viewForConfig(this._config!)) };
  }

  /**
   * A layout's topic as its page, another layout's topic and Continue open it: on all of the layout,
   * but Agenda's on the mode most of what the card says of it is for (`layout-lines.ts` › `homeMode`).
   *
   * @param page - The topic
   * @param scope - The layout
   * @returns The place
   */
  private _topic(page: PageId, scope: Workspace.Scope): Navigation.Route {
    const mode = scope === 'agenda' ? LayoutLines.homeMode(this._rawConfig) : undefined;
    return { kind: 'page', page, scope, ...(mode && { mode }) };
  }

  /** Whether a topic opens on a mode by itself ({@link _topic}), which its page then says. */
  private _isHome({ layout, mode }: Place): boolean {
    return layout === 'agenda' && LayoutLines.homeMode(this._rawConfig) === mode;
  }

  /**
   * The layout the preview draws other than the one the card opens in: the layout being edited.
   * That is the scope, on the overview and on every page; on Stored Settings, the layout of
   * the line being edited in place, and the card as it opens while none is. Quick Setup and Split
   * preview their own answers, drawn as they are where the card draws them (`preview.ts`), and All
   * Layouts is no layout of its own, so it previews the card as it opens, with every layout's own
   * values. Full-Size Settings previews the card as full size
   * opens it, while that page is open and only then: a search's results, a page reached from them
   * and every other place show the card as it opens.
   *
   * @returns The layout and the configuration it is laid over, or `undefined`
   */
  private _previewedScope(): ScopePreviewWant | undefined {
    if (!this._config) return undefined;
    const session = this._quickSetup ?? this._split;
    if (this._quickSetup?.builtCard !== undefined) {
      const { builtCard: built, drawn, showsNarrow } = this._quickSetup;
      // The preview has one width, so it is told which of the two starts to draw.
      const config = showsNarrow ? this._asNarrow(built) : this._asWide(built);
      return drawn !== undefined || config !== built
        ? { config, authored: this._rawConfig }
        : undefined;
    }
    if (session !== undefined) {
      // Home Assistant holds the card as written, and only the card shows the answers.
      return session.drawn !== undefined
        ? { config: session.drawn, authored: this._rawConfig }
        : undefined;
    }
    const route = this._nav.route;
    if (route.kind === 'page' && FULL_SIZE_PAGES.has(route.page)) {
      const { view, config, start } = FullSize.fullSizePreview(this._rawConfig);
      return { view, config, authored: this._rawConfig, fullSize: true, ...(start && { start }) };
    }
    if (route.kind === 'page' && START_PAGES.has(route.page)) {
      // The preview is a narrow card's width, so it draws either start whatever its width is.
      if (!this._starts().differs) return undefined;
      return {
        config: this._startConfig(this._rawConfig, this._startPreview),
        authored: this._rawConfig,
      };
    }
    if (route.kind === 'page' && YEAR_PAGES.has(route.page)) {
      const isNarrow = Helpers.isConfigBlock(this._rawConfig.narrow);
      const place = this._place;
      const opens =
        Routing.switcherStart(this._config) === 'year' &&
        !this._startsOnTodos() &&
        (place === undefined || place.mode === this._opensIn(place));
      if (opens && !isNarrow) return undefined;
      const config = this._previewConfig(this._rawConfig, 'year', place);
      return { view: 'year', config, authored: this._rawConfig };
    }
    const auditing = route.kind === 'audit' || route.kind === 'notices';
    const line = this._auditEdit?.line;
    const edited = auditing
      ? (line?.workspace ?? this._auditEdit?.group.workspace ?? 'shared')
      : this._workspace;
    let view = Workspace.viewForWorkspace(edited);
    if (view === undefined) return undefined;
    // Year has no pages by topic, so a place that names no layout falls back to another's.
    const isYears = Routing.switcherStart(this._config) === 'year';
    if (isYears && !auditing && this._namedWorkspace() === undefined) return undefined;
    const seen = auditing ? line?.edited : this._edited;
    const place = LayoutLines.oneMode(seen);
    // All of Agenda is drawn in the mode it opens in, not in the one most of its page is built from.
    if (seen !== undefined && place === undefined) {
      view = LayoutLines.pageViewOf({ ...seen, mode: this._opensIn(seen) }) ?? view;
    }
    const opens = view === Routing.switcherStart(this._config);
    // A mode the card opens in is the card as it opens, too.
    if (opens && (place === undefined || place.mode === this._opensIn(place))) {
      // The card as it opens. But a card that starts on To-dos opens in no layout, not even the
      // one To-dos returns to, so a place that names that layout previews it: its page and topics,
      // a search begun there, a line of its own changed in place. The overview, a calendar's page
      // and a list's fall back to it, and show the card as it opens.
      const named = auditing
        ? this._auditEdit?.group.kind === 'layout'
        : this._namedWorkspace() !== undefined;
      // Nor does a card that opens elsewhere where it is narrow, as the preview may be.
      const elsewhere = this._startsOnTodos() || Helpers.isConfigBlock(this._rawConfig.narrow);
      if (!named || !elsewhere) return undefined;
    }
    return {
      view,
      config: this._previewConfig(this._rawConfig, view, place),
      authored: this._rawConfig,
    };
  }

  /** A card as it opens where it is wide, whatever its width. Kept while the configuration is. */
  private _asWide = Helpers.memoizeLast((raw: Record<string, unknown>): Record<string, unknown> => {
    if (raw[Value.NARROW_KEY] === undefined) return raw;
    const wide = { ...raw };
    delete wide[Value.NARROW_KEY];
    return wide;
  });

  /** The same as it opens where it is narrow. */
  private _asNarrow = Helpers.memoizeLast(QuickSetup.asNarrow);

  /** The mode the card opens a mode's layout in. */
  private _opensIn({ layout }: LayoutLines.Edited): Mode {
    return LayoutLines.opensIn(layout as LayoutLines.ModePage, this._rawConfig);
  }

  /**
   * The configuration a layout is previewed with: as written, except that a layout the card's
   * switcher does not offer is drawn without the switcher, which the card would never show beside
   * it, and at the preview's width too, whatever a narrow card starts in. One mode of it is the one it
   * opens in there. Kept while the configuration is, so the preview is configured once per change.
   */
  private _previewConfig = Helpers.memoizeLast(
    (
      raw: Record<string, unknown>,
      view: Types.EffectiveView,
      place?: Place,
    ): Record<string, unknown> => {
      if (place !== undefined) raw = LayoutLines.openingIn(raw, place);
      else if (raw.narrow !== undefined) {
        raw = { ...raw };
        delete raw.narrow;
      }
      const offered = Config.switcherOffers({
        toolbar: raw.toolbar as Types.Config['toolbar'],
        view: Routing.switcherStart(this._config!),
      });
      if (offered.length === 0 || offered.includes(view)) return raw;
      const toolbar = Helpers.isConfigBlock(raw.toolbar) ? raw.toolbar : {};
      return { ...raw, toolbar: { ...toolbar, view_switcher: false } };
    },
  );

  /** The card as a wide one opens it, or a narrow one, at any width. */
  private _startConfig = Helpers.memoizeLast(
    (raw: Record<string, unknown>, start: 'wide' | 'narrow'): Record<string, unknown> => {
      const { narrow, ...rest } = raw;
      return start === 'wide'
        ? rest
        : { ...rest, narrow: { ...(narrow as object), below: Number.MAX_SAFE_INTEGER } };
    },
  );

  /** Whether the card's count of days leaves Grid no mode but Day. */
  private _gridIsOneDay(): boolean {
    return LayoutLines.everyMode('time_grid', this._rawConfig).length === 1;
  }

  /**
   * The preview line, where the preview draws another layout than the card opens in: "Preview
   * shows Grid · The card opens in Month".
   *
   * @param ctx - Schema context
   * @returns The sentence, or `undefined` where the preview shows the card as it opens, or where no
   *   card in it is certainly this one, so nothing is drawn there
   */
  private _previewSentence(ctx: SchemaCtx): string | undefined {
    if (!this._canPick) return undefined;
    const scope = this._previewedScope();
    if (scope?.fullSize) return this._string(ctx, 'full_size.preview');
    const previewed = scope?.view;
    if (previewed === undefined) return undefined;
    const { place } = ctx;
    const starts = Routing.switcherStart(this._config!);
    const titleOf = (view: Types.EffectiveView) =>
      this._layoutTitle(view === 'year' ? view : Workspace.scopeOf(view), ctx);
    // A preview too narrow for the mode draws another, which the page's note explains.
    const shown = this._previewReading?.place;
    const drawn = place && shown && Modes.isNarrowFormOf(shown, place) ? shown : place;
    const layout = drawn === undefined ? titleOf(previewed) : this._modeName(drawn, ctx);
    const displayed = this._startsOnTodos()
      ? this._string(ctx, 'view.option.todos.label')
      : place !== undefined &&
          (starts === 'year'
            ? place.layout === 'year'
            : place.layout !== 'year' && Workspace.scopeOf(starts) === Workspace.scopeOf(previewed))
        ? this._modeName({ ...place, mode: this._opensIn(place) }, ctx)
        : titleOf(starts);
    // A mode the card opens in, drawn as such at a width a narrow card would open elsewhere at.
    if (layout === displayed) return undefined;
    // One day is all Grid draws with a count of one, whichever of its modes is edited.
    if (place?.layout === 'time_grid' && this._gridIsOneDay()) {
      return this._string(ctx, 'state.one_day');
    }
    const opens = { layout: 'agenda', mode: 'list' } as const;
    const isList = displayed === this._modeName(opens, ctx) && place?.layout === 'agenda';
    return this._string(ctx, 'settings_for.preview', {
      layout,
      displayed: isList ? this._startMode(opens, ctx, false, 'card') : displayed,
    });
  }

  /**
   * The preview line: on a layout's page and its topics, a page for the whole card, a calendar's
   * page, and above the overview's search results. Stored Settings draws none: a line edited there
   * previews its own layout, which its group's title names, and a line drawn above it would move
   * it.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing where the preview shows the card as it opens
   */
  private _renderPreviewLine(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const route = this._nav.route;
    if (route.kind === 'page' && START_PAGES.has(route.page)) {
      if (!this._canPick || !this._starts().differs) return nothing;
      return this._renderWhichStart(ctx, this._startPreview, (start) => {
        this._startPreview = start;
      });
    }
    const sentence = this._previewSentence(ctx);
    return sentence === undefined ? nothing : Overview.previewLine(sentence);
  }

  /**
   * Which of the two starts the preview draws, wide or narrow, where they differ: on Start & Layout
   * Switcher and over Quick Setup's steps.
   *
   * @param ctx - Schema context
   * @param shown - The start drawn
   * @param onPick - Draws the other
   * @returns The switch
   */
  private _renderWhichStart(
    ctx: SchemaCtx,
    shown: 'wide' | 'narrow',
    onPick: (start: 'wide' | 'narrow') => void,
  ): TemplateResult {
    const lead = this._string(ctx, 'quick_setup.preview');
    return ModeBar.modeBar({
      lead,
      name: lead,
      one: false,
      choices: (['wide', 'narrow'] as const).map((key) => ({
        key,
        label: this._string(ctx, key === 'wide' ? 'heading.wide_cards' : 'heading.narrow_cards'),
        chosen: key === shown,
        onPick: () => onPick(key),
      })),
    });
  }

  private _lastDispatched?: Record<string, unknown>;

  /** The language Home Assistant's `Intl` polyfill was last asked for (`willUpdate`). */
  private _intlLanguage = '';

  /**
   * Says on the host whether the editor is drawn dark, which an avatar's letters read
   * (`todos/avatar.ts`), as the card says it of itself: in a light card's ink, initials on a dark
   * disc measured 1.7:1. The editor's dialogs read it too, to raise their surface (`styles.ts` ›
   * `.add-dialog`). Written only while dark, so a light editor's host keeps the markup it had.
   */
  private _syncAvatarDark(): void {
    const dark =
      this.hass?.themes?.darkMode ??
      window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ??
      false;
    if (dark) this.style.setProperty('--calendar-card-avatar-dark', '1');
    else this.style.removeProperty('--calendar-card-avatar-dark');
  }

  /**
   * Teaches Home Assistant's `Intl` polyfill the editor's language where it has installed one
   * that lacks it, so the lists the editor joins read in that language, and draws again once it
   * has (`intl-locale-data.ts`). Without the polyfill it does nothing at all.
   */
  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('hass')) {
      this._syncAvatarDark();
      // The editor's previews read days in the zone the card draws in (`zone-loader.ts`).
      // Asked only when it moves, so an editor whose zone stays the browser's does nothing more.
      const zone = ZoneLoader.cardZone(this.hass);
      if (zone !== null && zone !== ZoneLoader.zoneWanted()) {
        void ZoneLoader.wantZone(zone).then(() => this.requestUpdate());
      }
    }
    if (!this._config) return;
    // Leaving the entry's page, by Back, Previous or Next Calendar or a result, cancels a split.
    const route = this._nav.route;
    if (this._emptyGridHour && this._emptyGridHour.route !== Navigation.routeKey(route)) {
      // An input removed with its page does not always dispatch focusout.
      this._emptyGridHour = undefined;
    }
    const here = (key: number): boolean => route.kind === 'entry' && route.key === key;
    if (this._split !== undefined && !here(this._split.key)) this._cancelSplit(false);
    if (this._splitDone !== undefined && !here(this._splitDone.key)) this._splitDone = undefined;
    // Review's events were read for a window; once it moves (the card's zone, or the day), they
    // describe days the card no longer shows, so they are read again.
    const split = this._split;
    if (split?.step === 2 && split.readFor !== undefined) {
      if (splitWindowKey(this._splitWindow()) !== split.readFor) this._splitRead();
    }
    const language = this._ctx.language;
    if (language === this._intlLanguage) return;
    this._intlLanguage = language;
    void loadIntlLocaleData(language, ['ListFormat'], () => this.requestUpdate());
  }

  /**
   * Accepts a configuration from Home Assistant.
   *
   * @param config - Card configuration as stored
   */
  setConfig(config: Types.Config): void {
    const incoming = config as unknown as Record<string, unknown>;
    // The card in the profile shape, laid out flat (`profiles.ts`): every comparison and every key
    // below reads the working form, and every write nests it again (`_send`).
    const opened = Profiles.open(incoming);
    const rawConfig = opened.working;
    config = rawConfig as unknown as Types.Config;

    // Anything else is a change from outside, an echo of an earlier write included: what it holds
    // cannot tell it from a genuine revert, such as Home Assistant's own Undo, and passing a revert
    // over would leave the editor holding what Home Assistant does not, for its next write to put
    // back. Read as a change from outside, it can only close an entry's page or a button's row
    // (`keysFromOutside`). Home Assistant answers each write with what it holds once the write
    // settles (`hui-element-editor.ts` › `_updateConfigElement`), so it sends no echo a later write
    // overtook.
    // An open Quick Setup or Split sent nothing, so the configuration it opened on, sent again, is
    // no change, whatever the editor's own minimized write of it would hold.
    const underQuickSetup = Preview.unchangedUnder(this._quickSetup, rawConfig);
    const underSplit = Preview.unchangedUnder(this._split, rawConfig);
    const isEcho =
      underQuickSetup ||
      underSplit ||
      (this._lastDispatched !== undefined && Value.equalConfigs(incoming, this._lastDispatched));

    // Any configuration but the one a run opened on is a change from outside, such as an edit in the
    // code editor, even one the editor's own write would also have made: the run would otherwise
    // apply over it from what it opened on.
    if (!underQuickSetup) this._quickSetup = undefined;
    if (!underSplit) this._split = undefined;

    // An echo of the editor's own write holds the entries and buttons its keys were moved with, a
    // Quick Setup's included, which rebuilds the entries a calendar at a time. A change from outside
    // says nothing of which entry or toolbar button is which, so where it changed either list at
    // all every key of that list retires with its page or its row: a form left open for one then
    // writes to nothing (`write-frames.ts` › `keysFromOutside`).
    const entities = Array.isArray(config.entities) ? config.entities : [];
    if (isEcho) this._carryEntryKeys(entities);
    else {
      this._entryKeys = WriteFrames.keysFromOutside(
        this._config?.entities ?? [],
        this._entryKeys,
        entities,
        this._mintEntryKey,
      );
      // What was opened on an entry stays open while the entry stays; an entry gone forgets it.
      const kept = new Set(this._entryKeys.map(String));
      const added = [...this._added].filter((key) => {
        const [kind, owner] = key.split(':');
        return kind !== 'entry' || kept.has(owner);
      });
      if (added.length !== this._added.size) this._added = new Set(added);

      this._buttonKeys = WriteFrames.keysFromOutside(
        this._config ? Buttons.writtenButtons(this._config) : [],
        this._buttonKeys,
        Buttons.writtenButtons(config),
        this._mintButtonKey,
      );
      // A button's row stays open while its button stays.
      const buttons = new Set(this._buttonKeys);
      const open = [...this._openButtons].filter((key) => buttons.has(key));
      if (open.length !== this._openButtons.size) this._openButtons = new Set(open);

      // An entry keeps its key only where the entries, their rules included, are as they were, so
      // its rules keep theirs; an entry that took a new key leaves its rules' keys and rows.
      const entries = new Set(this._entryKeys);
      this._ruleKeys = new Map([...this._ruleKeys].filter(([entry]) => entries.has(entry)));
      const rows = [...this._openRules].filter((id) => entries.has(Number(id.split(':')[0])));
      if (rows.length !== this._openRules.size) this._openRules = new Set(rows);
    }

    // A to-do list names itself, as a calendar entry need not: each list keeps its key wherever
    // the YAML moved it, an echo or not, and a list the YAML no longer holds takes its key with
    // it, so a page or a form left open for it writes to no other list.
    this._todoListKeys = TodoList.carryListKeys(
      this._todoListState(),
      rawConfig.todo_lists,
      this._mintTodoListKey,
    );

    if (!isEcho) {
      this._authoredRootKeys = new Set(Object.keys(rawConfig));
    }
    this._adopt(rawConfig);
    if (!isEcho) {
      this._opened = { raw: structuredClone(incoming), working: structuredClone(this._rawConfig) };
    }
    // After the adoption, which would otherwise read the change from the last card as an edit.
    if (!isEcho) {
      this._upgradeAvatars = new Set(QuickSetup.upgradeAvatarCalendars(incoming));
    }
    this._future = opened.future;
    if (!isEcho) this._pendingDetails = opened.hidden;
    if (!isEcho) {
      // A configuration the editor did not send ends what Undo could reach, and a grab or a drag
      // whose list it may have reordered.
      this._grab = undefined;
      this._drag?.cancel();
      this._releaseSources(true);
      this._history.clear();
      this._status = undefined;
      this._columnsReplaced = {};
      // Stored Settings knows the line it edits by its path, which the YAML may now give another
      // entry's line, as Anna's `entities[0]` becomes Ben's once Anna's entry is removed.
      this._auditEdit = undefined;
      // The YAML changed under the split, which then has nothing to put back.
      this._split = this._splitDone = undefined;
      this._newEntries = new Set();
      this._colorDrafts = new Map();
      // Chosen or typed against values the YAML may have changed since, as the drafts beside them.
      this._wordModes = new Map();
      this._avatarKinds = new Map();
      this._wordDrafts = new Map();
      this._emptyGridHour = undefined;
      this._previousGridHour = undefined;
      this._forgetDays();
      this._narrowKept = undefined;
      this._entryNotice = undefined;
      this._returnSome = false;
      this._returnConditions = undefined;
      this._pending = {};
      // A profile's page open under an id the YAML does not write may now be another profile's:
      // the id follows a name or a place, which the change may have moved (A7).
      const route = this._nav.route;
      if (route.kind === 'profile' && !opened.writtenIds.has(route.id)) {
        this._nav = Navigation.OVERVIEW;
      }
      // The page open may be gone from the card: a calendar entry's that was removed.
      this._nav = Navigation.validate(this._nav, (route) => this._exists(route)).nav;
    }
    // Judged on the YAML as written: the working form always holds `todo_lists` and `profiles`.
    // A card of profiles is fresh with one profile of at most one calendar and no list, or as the
    // card picker started it, a profile for each of up to three calendars (`startedWith`).
    const written = incoming.profiles;
    const freshProfiles =
      written === undefined ||
      (Array.isArray(written) &&
        written.length <= 1 &&
        written.every((profile) => {
          const head = (profile ?? {}) as Record<string, unknown>;
          const calendars = Array.isArray(head.calendars) ? head.calendars : [];
          return calendars.length <= 1 && head.todo_lists === undefined;
        }));
    this._banner ??=
      (freshProfiles || QuickSetup.startedWith(incoming).length > 0) &&
      QuickSetup.isFreshCard(incoming);

    // An echo leaves what was sent as it was sent: recomputed through the minimizing write, a
    // restored deprecated option would drop out of it, and the next echo of the same YAML would
    // read as a change from outside.
    if (isEcho) return;
    this._lastDispatched = Profiles.toNested(
      Value.toStoredConfig(this._config!, this._authoredRootKeys, this._rawConfig),
    );
  }

  /**
   * Whether the editor may write the card: not one that needs a newer version.
   *
   * @returns Whether configuration editing is allowed
   */
  private _prepareForWrite(): boolean {
    if (this._future === undefined) return true;
    Logger.debug('Ignoring an editor write to a card that needs a newer version', this._future);
    return false;
  }

  /**
   * Tells a card saved before version 6 which of its calendars hide a location or a description
   * that an event's details show since, once the editor is attached. Nothing is written, so the
   * card is told again until something is saved.
   */
  private _tellDetails(): void {
    const keys = this._entryKeysFor((this._config?.entities ?? []).length);
    const hidden = this._pendingDetails.map(({ entry, fields }) => ({ key: keys[entry], fields }));
    this._pendingDetails = [];
    const details = { hidden, wrote: false };
    this._status = { kind: 'details', text: '', at: 0, details };
    const ctx = this._ctx;
    this._say(
      [
        this._string(ctx, 'upgrade.details_title'),
        ...hidden.map(({ key, fields }) => this._hiddenSentence(ctx, key, fields)),
      ].join(' '),
    );
  }

  /**
   * The sentence naming a calendar that hides a field an event's details now show: "Anna hides
   * event locations, but an event's details now show them."
   *
   * @param ctx - Schema context
   * @param key - The entry's key
   * @param fields - What it hides
   * @returns The sentence
   */
  private _hiddenSentence(
    ctx: SchemaCtx,
    key: number,
    fields: ReadonlyArray<HiddenDetails.DetailField>,
  ): string {
    const which = fields.length === 1 ? fields[0] : 'both';
    return this._string(ctx, `upgrade.details_${which}`, { name: this._entryName(key) });
  }

  /**
   * Makes a calendar that line named private, as one undo step, and keeps the line with the
   * calendars still to answer: focus goes to the next one's button, else to Undo.
   *
   * @param key - The entry's key
   */
  private _makePrivate(key: number): void {
    const details = this._status?.kind === 'details' ? this._status.details : undefined;
    const entry = this._entryOf(key);
    if (details === undefined || entry === undefined) return;
    const ctx = this._ctx;
    const name = this._entryName(key);
    const done = this._commit(
      this._string(ctx, 'history.change_for', {
        setting: this._string(ctx, 'entity.private'),
        name,
      }),
      undefined,
      () => this._writeFieldValue({ kind: 'entry', key }, 'calendar:private', true),
      `entry:${key}`,
    );
    if (!done) return;
    const hidden = details.hidden.filter((line) => line.key !== key);
    this._status = { kind: 'details', text: '', at: 0, details: { wrote: true, hidden } };
    this._say(this._string(ctx, 'upgrade.made_private', { name }));
    this._focusSoon(
      hidden.length > 0
        ? [Focus.byFocusKey(`upgrade-private-${hidden[0].key}`)]
        : [Focus.byFocusKey('status-undo')],
    );
  }

  /**
   * Everything the editor holds about the configuration, as Undo restores it (`history.ts`).
   *
   * @returns A copy, which later writes cannot reach
   */
  private _snapshot(): Snapshot {
    const config = this._config;
    return {
      raw: structuredClone(this._rawConfig),
      authoredRootKeys: [...this._authoredRootKeys],
      previousGridHour: this._previousGridHour,
      pending: { ...this._pending },
      entryKeys: config ? [...this._entryKeysFor((config.entities ?? []).length)] : [],
      buttonKeys: config ? [...this._buttonKeysFor(Buttons.writtenButtons(config).length)] : [],
      todoListKeys: config ? [...this._todoListState().keys] : [],
      ruleKeys: [...this._ruleKeys].map(([entry, keys]) => [entry, [...keys]] as const),
      ruleLabelModes: [...this._ruleLabelModes],
      returnSome: this._returnSome,
      returnConditions: structuredClone(this._returnConditions),
      columnsReplaced: { ...this._columnsReplaced },
    };
  }

  /**
   * Makes a change one undo step: what the editor held before it and after it, recorded only
   * where the stored configuration or a rule's chosen label mode moved. A nested change joins
   * the outer step. A change that leaves no line of its own closes the line shown.
   *
   * @param label - The step's name, localized: "Change Event Font Size"
   * @param coalesceKey - The text or number field typed in, which later keystrokes join
   * @param run - Makes the change
   * @param focusKey - What Undo and Redo focus: `field:<id>`, `entry:<key>` or `button:<key>`
   * @param before - What the step goes back to, where that is not the editor as it is now
   * @param recordRuleLabelMode - Whether this was an explicit choice of a rule's label mode
   * @returns Whether a step was recorded
   */
  private _commit(
    label: string,
    coalesceKey: string | undefined,
    run: () => void,
    focusKey?: string,
    before?: Snapshot,
    recordRuleLabelMode = false,
  ): boolean {
    if (this._committing || !this._config) {
      run();
      return false;
    }
    if (!this._splitting) {
      this._cancelSplit(false);
      this._splitDone = undefined;
    }
    before ??= this._snapshot();
    const where = { route: this._nav.route, focusKey };
    const status = this._status;
    const notice = this._entryNotice;
    this._committing = true;
    try {
      run();
    } finally {
      this._committing = false;
    }
    const sameConfig = Value.equalConfigs(before.raw, this._rawConfig);
    if (
      sameConfig &&
      !(
        recordRuleLabelMode &&
        !Value.deepEqual(before.ruleLabelModes ?? [], [...this._ruleLabelModes])
      )
    )
      return false;
    if (this._entryNotice === notice) this._entryNotice = undefined;
    this._layoutsNotice = undefined;
    this._history.record(
      {
        label,
        before,
        after: this._snapshot(),
        where,
        ...(sameConfig && { ruleLabelModeOnly: true }),
      },
      coalesceKey,
      Date.now(),
    );
    if (this._status === status) this._closeStatus();
    return true;
  }

  /**
   * Puts back what a snapshot holds and tells Home Assistant, bypassing the minimizing write, so a
   * pruned deprecated option or an authored default comes back byte for byte. Home Assistant's
   * echo then reads as the editor's own.
   *
   * @param snapshot - What to put back
   */
  private _restore(snapshot: Snapshot): void {
    this._releaseSources();
    this._adopt(snapshot.raw);
    this._authoredRootKeys = new Set(snapshot.authoredRootKeys);
    this._previousGridHour = snapshot.previousGridHour;
    this._emptyGridHour = undefined;
    this._forgetDays();
    this._pending = { ...snapshot.pending };
    this._entryKeys = [...snapshot.entryKeys];
    this._buttonKeys = [...snapshot.buttonKeys];
    this._todoListKeys = [...(snapshot.todoListKeys ?? [])];
    this._ruleKeys = new Map((snapshot.ruleKeys ?? []).map(([entry, keys]) => [entry, [...keys]]));
    this._ruleLabelModes = new Map(snapshot.ruleLabelModes);
    this._returnSome = snapshot.returnSome === true;
    this._returnConditions = snapshot.returnConditions;
    this._columnsReplaced = { ...snapshot.columnsReplaced };
    this._status = undefined;
    this._entryNotice = undefined;
    this._layoutsNotice = undefined;
    this._splitDone = undefined;
    // Custom and its text were the value as it was; what comes back reads from the YAML.
    this._colorDrafts = new Map();
    const config = structuredClone(snapshot.raw) as Record<string, unknown>;
    // The tree nested again, as every write sends it (`profiles.ts`); back to where the card
    // opened, the YAML exactly as it was, an older format included, rather than half upgraded.
    const opened = this._opened;
    const nested =
      opened !== undefined && Value.equalConfigs(config, opened.working)
        ? structuredClone(opened.raw)
        : Profiles.toNested(config);
    this._lastDispatched = nested;
    this._dispatchConfig(structuredClone(nested));
  }

  /**
   * Focuses the first element a selector finds once the update in progress has rendered
   * (`views/focus.ts` › `focusFirst`).
   *
   * @param selectors - Candidates, best first
   */
  private _focusSoon(selectors: ReadonlyArray<string>): void {
    void this.updateComplete.then(() => Focus.focusFirst(this.renderRoot, selectors));
  }

  /**
   * Runs a hint's action, keeping focus in the editor where the render it causes takes away the
   * button that held it. Where that was the hint's own button, focus goes to what the action
   * changed, else to the heading of the place shown, as after Undo (`_focusRestored`); where it was
   * another of the editor's controls, a hint's pressed by a mouse that left focus where it was,
   * focus goes back to that control, drawn again under its key. Focus another control took is left
   * alone.
   *
   * @param focus - The `data-focus` key of the hint's button
   * @param run - The action
   * @param targets - What it changed, best first, read once the change has rendered
   */
  private _hintAction(focus: string, run: () => void, targets: () => ReadonlyArray<string>): void {
    const root = this.renderRoot as ShadowRoot;
    const deepActive = (): Element | null => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active;
    };
    const pressed = deepActive();
    const key =
      pressed instanceof HTMLElement && root.contains(pressed) ? pressed.dataset.focus : undefined;
    run();
    if (key === undefined) return;
    void this.updateComplete.then(() => {
      const now = deepActive();
      // Focus that fell to the page or to the editor itself has gone nowhere. A hint drawn in the
      // pressed node's place by position reuses it under another action's key.
      const lost = now === null || now === document.body || now === this;
      const kept =
        now === pressed &&
        pressed instanceof HTMLElement &&
        pressed.isConnected &&
        pressed.dataset.focus === key;
      if (kept || (!lost && now !== pressed)) return;
      const back =
        key === focus
          ? [...targets(), '.page-title', '.page-group .heading', '.row-group .heading']
          : [Focus.byFocusKey(key)];
      Focus.focusFirst(root, back)?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  /** Takes the last step back. */
  private _undo = (): void => this._step('undo');

  /** Does the last step taken back again. */
  private _redo = (): void => this._step('redo');

  /**
   * Undo or Redo: restores the step's snapshot, returns to where it was made, says what it did,
   * and puts focus on what it restored: a field's wrapper, never anything inside its form, so the
   * next Ctrl/Cmd+Z still reaches the editor; else the page's heading.
   *
   * @param way - Which way
   */
  private _step(way: 'undo' | 'redo'): void {
    if (this._quickSetup !== undefined) return;
    this._cancelSplit(false);
    const entry = way === 'undo' ? this._history.undo() : this._history.redo();
    if (entry === undefined) return;
    this._grab = undefined;
    const snapshot = way === 'undo' ? entry.before : entry.after;
    // Both sides of an empty picker choice hold the same YAML; only the rule's control moves.
    if (entry.ruleLabelModeOnly) {
      this._ruleLabelModes = new Map(snapshot.ruleLabelModes);
    } else {
      this._restore(snapshot);
    }
    const { route, focusKey } = entry.where;
    const before = this._nav.route;
    if (!Navigation.sameRoute(route, this._nav.route)) {
      const from = { route: this._nav.route, scrollTop: Focus.scrollPosition(this) };
      this._nav = Navigation.go(this._nav, route, from, 'push', this._routeOwner);
    }
    // An entry's page the step took away gives way.
    this._nav = Navigation.validate(this._nav, (each) => this._exists(each)).nav;
    // A step taken on another page opens it, and says so.
    const place = Navigation.sameRoute(before, this._nav.route)
      ? undefined
      : this._placeName(this._nav.route);
    const ctx = this._ctx;
    const template =
      place === undefined
        ? way === 'undo'
          ? this._string(ctx, 'history.undone')
          : this._string(ctx, 'history.redone')
        : way === 'undo'
          ? this._string(ctx, 'history.undone_on')
          : this._string(ctx, 'history.redone_on');
    this._say(interpolate(template, { action: entry.label, place: place ?? '' }));
    void this.updateComplete.then(() => this._focusRestored(focusKey));
  }

  /**
   * What a page or a calendar entry's page is called, as its heading names it.
   *
   * @param route - The place
   * @returns Its name, or `undefined` for a place that is not a page
   */
  private _placeName(route: Navigation.Route): string | undefined {
    if (route.kind === 'entry') return this._entryName(route.key);
    if (route.kind === 'todo_list') return this._listName(route.key);
    if (route.kind === 'profile') {
      const profile = this._profileList().find((each) => each.id === route.id);
      return profile === undefined ? undefined : this._profileName(profile);
    }
    if (route.kind === 'sources') return this._string(this._ctx, 'profiles.all_sources');
    if (route.kind === 'layout') return this._layoutPlace(route.layout, this._ctx);
    if (route.kind !== 'page') return undefined;
    const page = PAGES.find((each) => each.id === route.page);
    if (page === undefined) return undefined;
    const place = Modes.placeOn(route);
    const title = this._pageTitle(page, this._ctx);
    // A topic is a layout's: "Days in Grid", as its header names it, and one mode's by its name.
    if (place !== undefined) {
      return this._string(this._ctx, 'audit.in_layout', {
        label: title,
        layout: this._modeName(place, this._ctx),
      });
    }
    return route.scope === undefined
      ? title
      : this._string(this._ctx, 'audit.in_layout', {
          label: title,
          layout: this._layoutTitle(route.scope, this._ctx),
        });
  }

  /**
   * Puts focus on what Undo or Redo restored: a field's wrapper, a calendar entry's row, a
   * profile's row, a button's row, else the heading of the place shown.
   *
   * @param focusKey - What the step's change was made with
   */
  private _focusRestored(focusKey: string | undefined): void {
    const root = this.renderRoot as ShadowRoot;
    const [kind, key] =
      focusKey === undefined
        ? []
        : [focusKey.slice(0, focusKey.indexOf(':')), focusKey.slice(focusKey.indexOf(':') + 1)];
    // A field's wrapper, or the chip or radio group the editor draws in its place.
    const target =
      kind === 'field'
        ? root.querySelector<HTMLElement>(`[data-field="${CSS.escape(key!)}"]`)
        : kind === 'entry'
          ? root.querySelector<HTMLElement>(
              `${Focus.byFocusKey(`child:entry:${key}`)}, ${Focus.byFocusKey(`row:${key}`)}`,
            )
          : kind === 'button'
            ? root.querySelector<HTMLElement>(Focus.byFocusKey(`button:${key}`))
            : kind === 'profile'
              ? root.querySelector<HTMLElement>(Focus.byFocusKey(`profile-row:${key}`))
              : kind === 'todo_list'
                ? root.querySelector<HTMLElement>(Focus.byFocusKey(`todo-row:${key}`))
                : kind === 'src-handle'
                  ? root.querySelector<HTMLElement>(
                      `${Focus.byFocusKey(focusKey!)}, ${Focus.byFocusKey(`source:${key}`)}`,
                    )
                  : null;
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: 'nearest' });
      if (root.activeElement === target) return;
    }
    Focus.focusFirst(root, ['.page-title', '.page-group .heading', '.row-group .heading']);
  }

  /**
   * Closes the line a removal or an applied story left. Where focus was on it, focus moves on:
   * for a calendar, to the calendar drawn in its place (`_focusAfterRemove`); for a button, to Add
   * Button; for a story, to the Calendars heading.
   */
  private _closeStatus(): void {
    const status = this._status;
    if (status === undefined) return;
    const root = this.renderRoot as ShadowRoot;
    const focused = root.querySelector('[data-status-bar]')?.contains(root.activeElement) ?? false;
    this._status = undefined;
    if (!focused) return;
    if (status.kind === 'entry') {
      void this._focusAfterRemove(status.at);
      return;
    }
    if (status.kind === 'todo_list') {
      void this._focusAfterListRemove(status.at);
      return;
    }
    if (status.kind === 'columns') {
      this._focusSoon([`[data-field="${CSS.escape(status.group!)}"] input:checked`]);
      return;
    }
    this._focusSoon(
      status.kind === 'audit'
        ? [`[data-heading="${CSS.escape(status.group ?? '')}"] .heading`, '.page-title']
        : [status.kind === 'button' ? '.add-button' : '[data-heading="calendars"] .heading'],
    );
  }

  /**
   * Shows the line a removal or an applied story leaves, says it, and puts focus on its Undo.
   *
   * @param status - The line
   * @param said - The sentence a screen reader hears
   */
  private _showStatus(status: StatusLine, said: string): void {
    this._status = status;
    this._say(said);
    this._focusSoon([Focus.byFocusKey('status-undo')]);
  }

  /**
   * A word Home Assistant has for a control, else the editor's own.
   *
   * @param ctx - Schema context
   * @param haKey - Home Assistant's key
   * @param key - The editor's key
   * @returns The word
   */
  private _haWord(ctx: SchemaCtx, haKey: string, key: 'history.undo' | 'history.redo'): string {
    const word = this.hass?.localize?.(haKey);
    const own =
      key === 'history.undo'
        ? this._string(ctx, 'history.undo')
        : this._string(ctx, 'history.redo');
    // Home Assistant's table can carry the English word untranslated, as its Latvian Redo does;
    // a translation of the editor's own reads better than that.
    const untranslated = word === EDITOR_STRINGS[key] && own !== word;
    if (typeof word === 'string' && word !== '' && word !== haKey && !untranslated) return word;
    return own;
  }

  /**
   * Undo and Redo, named after the step each would take while it can.
   *
   * @param ctx - Schema context
   * @returns The pair
   */
  private _renderHistory(ctx: SchemaCtx): TemplateResult {
    const button = (
      entry: { readonly label: string } | undefined,
      plain: string,
      named: string,
      onPress: () => void,
    ) => ({
      label: entry === undefined ? plain : interpolate(named, { action: entry.label }),
      enabled: entry !== undefined,
      onPress,
    });
    const controls = HistoryView.historyControls(
      button(
        this._history.peekUndo(),
        this._haWord(ctx, 'ui.common.undo', 'history.undo'),
        this._string(ctx, 'history.undo_named'),
        this._undo,
      ),
      button(
        this._history.peekRedo(),
        this._haWord(ctx, 'ui.common.redo', 'history.redo'),
        this._string(ctx, 'history.redo_named'),
        this._redo,
      ),
    );
    // Not over a version the editor cannot edit, where nothing a pick opens is drawn.
    return this._canPick && this._future === undefined
      ? html`${controls}${PickView.pickButton(
          this._string(ctx, 'pick.button'),
          this._pickingAt !== undefined,
          this._togglePick,
        )}`
      : controls;
  }

  /**
   * A page header's actions: Search Settings, then Undo, Redo and Pick From Preview.
   *
   * @param ctx - Schema context
   * @param name - The place's name, which the overview's Back names
   * @returns The actions
   */
  private _renderHeadActions(ctx: SchemaCtx, name: string): TemplateResult {
    return html`${PageView.searchButton(this._string(ctx, 'search'), () =>
      this._searchFromPage(name),
    )}${this._renderHistory(ctx)}`;
  }

  /**
   * Search Settings in a page header: the overview, with focus in its search field and a Back
   * that returns to the page and to the button.
   *
   * @param name - The page's name
   */
  private _searchFromPage(name: string): void {
    const from = { nav: this._nav, scrollTop: Focus.scrollPosition(this), name };
    this._closeDisclosures();
    this._nav = Navigation.OVERVIEW;
    this._jump = this._resultsLeft = undefined;
    this._searchFrom = from;
    void this._focusSearchField();
  }

  /**
   * Focuses the overview's search field once it is drawn: Home Assistant draws its box a few
   * frames after the form, so it is looked for until it is there, for at most half a second.
   */
  private async _focusSearchField(): Promise<void> {
    await this.updateComplete;
    for (let frame = 0; frame < 30; frame++) {
      const form = this.renderRoot.querySelector('ha-form.filter-form');
      if (form === null) return;
      if (Focus.focusTextBox(form)) return;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    // Where the box never came, the overview's Back takes focus rather than the page's body.
    Focus.focusFirst(this.renderRoot, ['[data-focus="search-back"]', '.row-group .heading']);
  }

  /**
   * The overview's Back after Search Settings left a page for it: that page again, as it was,
   * with focus on Search Settings. A place gone since falls back to the overview.
   *
   * @returns Whether there was a place to return to
   */
  private _backToSearchOrigin(): boolean {
    const from = this._searchFrom;
    if (from === undefined || this._nav.route.kind !== 'overview') return false;
    this._searchFrom = undefined;
    this._closeDisclosures();
    const checked = Navigation.validate(from.nav, (route) => this._exists(route));
    this._nav = checked.nav;
    this._jump = this._resultsLeft = undefined;
    if (this._filter.query !== '') this._applyFilter({ ...this._filter, query: '' });
    void this._afterMove({
      route: checked.nav.route,
      scrollTop: from.scrollTop,
      focusKey: 'search-open',
    });
    return true;
  }

  /**
   * The line that says a pick is on, where one is.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderPickBanner(ctx: SchemaCtx): TemplateResult | typeof nothing {
    if (this._pickingAt === undefined) return nothing;
    // A pick takes a pointer; the keyboard reaches every part through search and the pages.
    const text = PickView.touchOnly()
      ? this._string(ctx, 'pick.banner_touch')
      : `${this._string(ctx, 'pick.banner')} ${this._string(ctx, 'pick.keyboard')}`;
    return PickView.pickBanner(text, this._string(ctx, 'calendars.cancel'), () =>
      this._endPick(true),
    );
  }

  /**
   * Keeps the preview in step with the editor after each render: what it draws, and a pick ended by
   * a move elsewhere in the editor.
   */
  private _syncPreview(): void {
    if (
      this._pickingAt !== undefined &&
      (this._quickSetup !== undefined || this._pickingAt !== Navigation.routeKey(this._nav.route))
    ) {
      this._endPick(false);
    }
    if (!this._config || !this.isConnected || this._drawnLanguage === undefined) return;
    const scope = this._previewedScope();
    const named = Workspace.viewForWorkspace(this._namedWorkspace() ?? 'shared');
    const unlocked =
      scope === undefined &&
      this._quickSetup === undefined &&
      this._split === undefined &&
      named === undefined;
    this._scopePreview.sync(scope, unlocked);
  }

  /**
   * Keeps Pick From Preview in step with the preview: the button only while the card is found, and
   * a pick on the card that takes its place. A stack draws its cards a moment after itself, so where
   * none is found the button stays, and a pick waits, until it is looked for again; a preview not
   * yet drawn is looked for a few times more.
   *
   * @param card - The card, where a look found it
   */
  private _syncPick(card: HTMLElement | undefined): void {
    this._watchPreview(card);
    if (card !== undefined) {
      clearTimeout(this._pickRetry);
      this._pickRetry = undefined;
      this._pickLooks = PICK_LOOKS;
      this._canPick = true;
      if (this._pickingAt !== undefined) this._picker.attach(card);
      return;
    }
    // Off the card at once, as it may still be there and no longer the one.
    this._picker.detach();
    // One look waits at a time, and none while the editor is closed, so none outlives it.
    if (this._pickRetry !== undefined || !this.isConnected) return;
    if (this._pickLooks < PICK_LOOKS) {
      this._canPick = false;
      this._endPick(false);
    }
    if (this._pickLooks === 0) return;
    this._pickLooks--;
    this._pickRetry = setTimeout(() => {
      this._pickRetry = undefined;
      this._syncPreview();
    }, 500);
  }

  /**
   * Follows what the preview's card shows, for what a page says of it. A card off the page takes its
   * reading with it, unless another stands in its place once that would have settled.
   *
   * @param card - The card, where a look found it
   */
  private _watchPreview(card: HTMLElement | undefined): void {
    if (card === this._previewWatched) return;
    this._unfollowPreview();
    this._previewWatched = card;
    this._readPreview();
    if (card === undefined) return;
    const read = () => this._readPreview();
    const draws = new MutationObserver(read);
    if (card.shadowRoot) {
      const attributeFilter = ['class'];
      draws.observe(card.shadowRoot, { childList: true, subtree: true, attributeFilter });
    }
    const resizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(read);
    resizes?.observe(card);
    this._previewObservers = resizes ? [draws, resizes] : [draws];
  }

  /**
   * Reads the preview's card a moment after it was found, resized or drew something else, so one still
   * settling is not read. A look already waiting is not put off, so no reading outlives its card longer.
   */
  private _readPreview(): void {
    this._previewRead ??= setTimeout(() => {
      this._previewRead = undefined;
      const card = this._previewWatched;
      const reading = card && PickView.readPreview(card);
      if (!Value.deepEqual(reading, this._previewReading)) this._previewReading = reading;
    }, PREVIEW_SETTLES);
  }

  /** Stops following the card watched. */
  private _unfollowPreview(): void {
    for (const each of this._previewObservers) each.disconnect();
    this._previewObservers = [];
  }

  /** Lets go of the preview's card, and of what was read of it. */
  private _unwatchPreview(): void {
    this._unfollowPreview();
    clearTimeout(this._previewRead);
    this._previewRead = this._previewWatched = this._previewReading = undefined;
  }

  /** The Pick From Preview button: turns a pick on, or off again. */
  private _togglePick = (): void => {
    if (this._pickingAt !== undefined) {
      this._endPick(false);
      return;
    }
    const { card } = PickView.findEditedCard(this);
    if (card === undefined) {
      this._canPick = false;
      return;
    }
    this._pickingAt = Navigation.routeKey(this._nav.route);
    this._picker.attach(card);
    // Safari focuses no button on a press, and Escape would then close the dialog, not the pick.
    Focus.focusFirst(this.renderRoot, [Focus.byFocusKey('pick')]);
    // In a tall stack the card may be far down. Not where the preview sits below the editor, as on
    // a phone, where the line saying a pick is on would scroll away.
    const [mine, its] = [this.getBoundingClientRect(), card.getBoundingClientRect()];
    if (
      card !== PickView.findPreviewCard(this) &&
      (its.left >= mine.right || its.right <= mine.left)
    ) {
      card.scrollIntoView?.({ block: 'nearest' });
    }
  };

  /**
   * Ends a pick, leaving the preview as it was.
   *
   * @param focus - Whether focus goes back to the button, as Cancel and Escape put it
   */
  private _endPick(focus: boolean): void {
    this._picker.detach();
    if (this._pickingAt === undefined) return;
    this._pickingAt = undefined;
    if (focus) this._focusSoon([Focus.byFocusKey('pick')]);
  }

  /**
   * Where a part opens: where the part map says, or, while the preview draws the card as full size
   * opens it, the full-size card's own Toolbar for a part of its toolbar and its own line for a
   * setting `overlay:` holds one for (`pick.ts` › `fullSizeTarget`).
   *
   * @param part - The part
   * @returns Where it opens
   */
  private _pickTarget(part: PickView.PickedPart): Pick.PickTarget {
    if (!this._previewedScope()?.fullSize) return part.target;
    const lines = Audit.fullSizeLines(this._rawConfig.overlay, this._config!);
    return Pick.fullSizeTarget(
      part.target,
      (field) => lines.find((line) => line.field === field)?.text,
    );
  }

  /**
   * What a part opens, in words: "Events › Location", or the calendar a legend chip names.
   *
   * @param part - The part
   * @returns The name
   */
  private _pickName(part: PickView.PickedPart): string {
    const ctx = this._ctx;
    const target = this._pickTarget(part);
    if ('profile' in target) {
      const profile = this._profileList().find(
        (each) => each.id === PickView.profileOf(part.element),
      );
      return profile === undefined ? '' : this._profileName(profile);
    }
    if ('calendar' in target) {
      return this._calendarName(part.element.getAttribute('data-calendar') ?? '');
    }
    if ('source' in target) {
      const id = PickView.sourceOf(part.element);
      if (id !== undefined) return this._calendarName(id);
      return `${this._string(ctx, 'page.year')} › ${this._string(ctx, 'heading.year_shows')}`;
    }
    if ('todoList' in target) {
      const entity = PickView.todoListOf(part.element) ?? '';
      return TodoList.listName(entity, this.hass ?? undefined);
    }
    if ('todosView' in target) {
      return Todos.todoOnly(this._config!)
        ? this._string(ctx, 'todo_lists.title')
        : this._pageTitleOf(Todos.TODOS_PAGE, ctx);
    }
    const page = PAGES.find((each) => each.id === target.page)!;
    const heading = page.headings.find((each) => each.key === target.heading);
    const title = heading && this._headingTitle(heading, ctx);
    const name = this._pageTitle(page, ctx);
    return title ? `${name} › ${title}` : name;
  }

  /**
   * Once the overview is drawn, brings its Profiles to the top and focuses their heading, which sits
   * beside Add (backlog item 821).
   *
   * @param label - What is said to be shown
   */
  private _landOnProfiles(label: string): void {
    void this.updateComplete.then(() => {
      const block = this.renderRoot.querySelector<HTMLElement>(
        '[data-heading="calendars"] > .profiles-head > .heading',
      );
      if (block) {
        Focus.scrollToTopSettled(this, block);
        block.focus({ preventScroll: true });
      }
      this._say(this._string(this._ctx, 'search.showing', { label }));
    });
  }

  /**
   * The mode a picked part opens in while the mode drawing it is edited by itself, as far as that mode's
   * page has what the part names. A small month is the Day List's, whatever mode gave way to it
   * (`config/v8/runtime.ts` › `viewBlock`), which has a page for what only the mode has.
   *
   * @param target - Where it opens
   * @param drawnBy - The mode that draws it
   * @param edited - The mode edited
   * @returns The mode, or undefined for the page of all of them
   */
  private _pickedMode(
    target: Extract<Pick.PickTarget, { page: PageId }>,
    drawnBy: Place,
    edited: Place,
  ): Mode | undefined {
    const ids = this._pickedFields(target);
    const fields = universeIndex('en', Modes.workspaceOf(edited)).fields;
    return [drawnBy, edited].find((place) =>
      ids.some((id) => {
        const field = fields.get(id);
        return field !== undefined && Modes.readsField(field, place);
      }),
    )?.mode;
  }

  /** The settings a picked part opens on: the one it names, or those under its heading. */
  private _pickedFields(
    target: Extract<Pick.PickTarget, { page: PageId }>,
  ): ReadonlyArray<FieldId> {
    if (target.field !== undefined) return [target.field];
    const page = PAGES.find((each) => each.id === target.page);
    const heading = page?.headings.find((each) => each.key === target.heading);
    return heading?.fields.flatMap(([id, placed]) => (isBorrowed(placed) ? [] : [id])) ?? [];
  }

  /**
   * The mode whose lines a picked part is drawn by, where its page has one: the mode drawn where it sets
   * one of the part's settings for itself, or in Agenda most of what the card says
   * (`layout-lines.ts` › `homeMode`). A change for all of the layout would leave the part as it is in
   * the first.
   *
   * @param drawn - The mode that draws it
   * @param target - Where it opens
   * @returns The mode, or undefined for all of the layout
   */
  private _modeDrawn(
    drawn: Place,
    target: Extract<Pick.PickTarget, { page: PageId }>,
  ): Mode | undefined {
    const ids = this._pickedFields(target);
    const isSet = this._modeLines(this._rawConfig, this._config!).some(
      ({ field, edited }) =>
        edited?.layout === drawn.layout && edited.mode === drawn.mode && ids.includes(field!),
    );
    if (isSet) return drawn.mode;
    return drawn.layout === 'agenda'
      ? LayoutLines.homeMode(this._rawConfig, drawn.mode)
      : undefined;
  }

  /**
   * Opens what a part of the preview names, as a search result opens a field: its page, with the
   * heading at the top and the first setting drawn under it marked and focused, or the setting the
   * part is where the map names one and it is drawn. A heading that lives in one layout's scope
   * switches to it first, which is announced. The pick ends.
   *
   * @param part - The part
   */
  private _pickPart(part: PickView.PickedPart): void {
    const ctx = this._ctx;
    const label = this._pickName(part);
    const target = this._pickTarget(part);
    this._endPick(false);
    let route: Navigation.Route;
    let heading: string | undefined;
    let field: FieldId | undefined;
    let line: string | undefined;
    if ('profile' in target) {
      const id = PickView.profileOf(part.element);
      if (id === undefined || !this._profileList().some((each) => each.id === id)) return;
      this._open({ kind: 'profile', id }, 'pick');
      void this.updateComplete.then(() => {
        const heading = this.renderRoot.querySelector<HTMLElement>('.profile-page .page-title');
        heading?.focus({ preventScroll: true });
        this._say(this._string(ctx, 'search.showing', { label }));
      });
      return;
    }
    const source = 'source' in target ? PickView.sourceOf(part.element) : undefined;
    if ('source' in target && source === undefined) {
      route = { kind: 'page', page: 'year' };
      heading = 'heading.year_shows';
    } else if ('calendar' in target || 'source' in target) {
      const entries = this._config?.entities ?? [];
      const calendar = source ?? part.element.getAttribute('data-calendar');
      const at = entries.findIndex((each) => Synthetic.entityIdOf(each) === calendar);
      if (at < 0) return;
      route = { kind: 'entry', key: this._entryKeysFor(entries.length)[at]! };
      heading = ENTRY_GROUPS[0]!.key;
    } else if ('todoList' in target) {
      const entity = PickView.todoListOf(part.element);
      const key = TodoList.listRows(this._todoListState()).find(
        (row) => row.entity === entity,
      )?.key;
      if (key === undefined) return;
      route = { kind: 'todo_list', key };
      heading = TODO_LIST_GROUPS[0]!.key;
    } else if ('todosView' in target && Todos.todoOnly(this._config!)) {
      // A card with lists alone has no layouts' page to hold its view: the overview's lists do.
      this._open(Navigation.OVERVIEW.route, 'pick');
      this._landOnProfiles(label);
      return;
    } else if ('todosView' in target) {
      route = { kind: 'page', page: Todos.TODOS_PAGE };
      heading = 'heading.todos_sidebar';
    } else {
      // A part of one layout's opens under that layout, any other under the one that draws it, which
      // the card's width or someone at the preview may have chosen, else under the one edited.
      const view = target.scope ?? PickView.drawnView(part.element) ?? this._layoutInView;
      route = this._scoped({ kind: 'page', page: target.page }, Workspace.scopeOf(view));
      const drawn = PickView.drawnMode(part.element);
      const edited = this._place ?? LayoutLines.oneMode(this._auditEdit?.line.edited);
      const drawnAs = drawn?.place.mode;
      if (
        drawn !== undefined &&
        route.kind === 'page' &&
        Modes.placeOn({ ...route, mode: drawnAs })
      ) {
        // It opens in the mode edited while that is the one asked of the card. Dates may stand in for
        // the Planner, which the card doesn't say.
        const isEdited =
          edited?.layout === drawn.place.layout &&
          (edited.mode === drawn.asked || (edited.mode === 'planner' && drawnAs === 'dates'));
        const mode = isEdited
          ? this._pickedMode(target, drawn.place, edited)
          : this._modeDrawn(drawn.place, target);
        route = { ...route, ...(mode && { mode }) } as Navigation.Route;
      }
      heading = target.heading;
      field = target.field;
      line = target.line;
    }
    this._open(route, 'pick', 'push', heading ?? '');
    const opened = this._nav.route;
    void this.updateComplete.then(() => {
      const group = this.renderRoot.querySelector(
        `.page-group[data-heading="${CSS.escape(heading ?? '')}"]`,
      );
      const own =
        line === undefined
          ? null
          : (group?.querySelector<HTMLElement>(`[data-full-size="${CSS.escape(line)}"]`) ?? null);
      if (own) {
        Focus.scrollToTopSettled(this, own);
        own.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
        this._say(this._string(ctx, 'search.showing', { label }));
        return;
      }
      const named =
        field !== undefined && group?.querySelector(`[data-field="${CSS.escape(field)}"]`)
          ? field
          : undefined;
      const id =
        named ??
        (group?.querySelector('[data-field]')?.getAttribute('data-field') as
          FieldId | null | undefined);
      // One that turned the page to another mode says so.
      const mode = opened.kind === 'page' ? Modes.placeOn(opened) : undefined;
      const turned =
        ctx.place !== undefined && opened.kind === 'page' && mode?.mode !== ctx.place.mode;
      const say = () =>
        turned
          ? this._string(ctx, 'search.showing_in', {
              label,
              layout: mode
                ? this._modeName(mode, ctx)
                : this._string(ctx, 'modes.all', {
                    layout: this._layoutTitle(opened.scope ?? 'year', ctx),
                  }),
            })
          : this._string(ctx, 'search.showing', { label });
      if (!id) {
        // Nothing under it is drawn as a field: its heading takes focus instead.
        if (group) Focus.focusFirst(group, ['.heading']);
        this._say(say());
        return;
      }
      // A list's fields are its page's own, which a jump does not reach: its heading takes focus.
      if (opened.kind === 'todo_list') {
        if (group) Focus.focusFirst(group, ['.heading']);
        this._say(say());
        return;
      }
      this._land(
        opened.kind === 'entry'
          ? { kind: 'entry-field', id, key: opened.key }
          : { kind: 'field', id, page: (opened as { page: PageId }).page },
        label,
        [`button.chip[data-field="${CSS.escape(id)}"]`],
        say,
      );
    });
  }

  /**
   * The line a removal or an applied story leaves, where it belongs.
   *
   * @param ctx - Schema context
   * @param kinds - The kinds of line drawn here
   * @returns The line, or nothing
   */
  private _renderStatus(
    ctx: SchemaCtx,
    kinds: ReadonlyArray<StatusLine['kind']>,
  ): TemplateResult | typeof nothing {
    const status = this._status;
    if (status === undefined || !kinds.includes(status.kind)) return nothing;
    return HistoryView.statusBar(
      status.kind === 'story' ? mdiCheck : status.kind === 'audit' ? mdiRestore : mdiDeleteOutline,
      status.text,
      this._haWord(ctx, 'ui.common.undo', 'history.undo'),
      this._undo,
    );
  }

  /**
   * What a card from before version 6 is told: each calendar that hides something an event's details
   * show now, with Make It Private, and Undo once one was.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderDetails(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const details = this._status?.kind === 'details' ? this._status.details : undefined;
    if (details === undefined) return nothing;
    return HistoryView.detailsLine({
      title: this._string(ctx, 'upgrade.details_title'),
      details: details.hidden.map(({ key, fields }) => ({
        key,
        text: this._hiddenSentence(ctx, key, fields),
        label: this._string(ctx, 'upgrade.make_private'),
        onPress: () => this._makePrivate(key),
      })),
      undoLabel: this._haWord(ctx, 'ui.common.undo', 'history.undo'),
      onUndo: details.wrote ? this._undo : undefined,
    });
  }

  /**
   * Builds the context every schema builder reads.
   *
   * @returns Schema context for the current configuration
   */
  private get _ctx(): SchemaCtx {
    return this._ctxIn(this._workspace);
  }

  /**
   * The schema context for a scope, as `_ctx` builds it for the scope chosen.
   *
   * @param workspace - The scope
   * @param lens - What of it is read, by default what the open page edits; null for what the card draws
   * @returns Schema context
   */
  private _ctxIn(
    workspace: Workspace.EditorWorkspace,
    lens: LayoutLines.Edited | null = this._editedFor(workspace) ?? null,
  ): SchemaCtx {
    const edited = lens ?? undefined;
    const { config, pending } = this._seen(edited);
    return this._ctxFor(
      config,
      workspace,
      this._language(),
      this._heldModes(pending, workspace),
      edited,
    );
  }

  /**
   * The context a field of the open page is built in: the page's own, but for the few settings of all
   * of Agenda that Day Cards has to itself, which Columns' panels build.
   *
   * @param id - The field
   * @param ctx - The page's context
   * @returns Its context
   */
  private _ctxOf(id: FieldId, ctx: SchemaCtx): SchemaCtx {
    const other = this._otherWorkspace(ctx);
    if (other === undefined || !isOfOther(id, ctx.workspace!, other)) return ctx;
    return this._ctxIn(other);
  }

  /**
   * The workspace a field of the open page is written in, where its control didn't say.
   *
   * @param owner - Whose field it is
   * @param id - The field
   * @returns The workspace
   */
  private _workspaceOf(
    owner: WriteFrames.WriteOwner,
    id: FieldId | undefined,
  ): Workspace.EditorWorkspace {
    const workspace = this._workspace;
    const edited = this._editedFor(workspace);
    const other = this._otherWorkspace({ edited, place: LayoutLines.oneMode(edited), workspace });
    const isOther =
      owner.kind === 'card' &&
      id !== undefined &&
      other !== undefined &&
      isOfOther(id, workspace, other);
    return isOther ? other : workspace;
  }

  /**
   * The workspace a page's few fields its own doesn't build are in: Columns', on the page of all of
   * Agenda.
   *
   * @param ctx - The page's context
   * @returns The workspace, or undefined
   */
  private _otherWorkspace(
    ctx: Pick<SchemaCtx, 'edited' | 'place' | 'workspace'>,
  ): Workspace.EditorWorkspace | undefined {
    if (ctx.edited === undefined || ctx.place !== undefined || ctx.workspace === undefined) {
      return undefined;
    }
    const [first, other] = Workspace.workspacesOf(Workspace.scopeOf(ctx.workspace));
    return ctx.workspace === first ? other : undefined;
  }

  /**
   * The language the editor draws in: the one the card asks for, once its strings are in.
   *
   * A language shipped as a file of its own (`translations/loader.ts`) is asked for here, and
   * until it settles the editor keeps the language it last drew in, or before its first drawing
   * draws nothing at all (`render`). It never draws a language whose strings are still on their
   * way: every label, helper and search index is kept by language, so strings arriving under a
   * language already drawn would leave all of those stale. A file that cannot be used settles
   * the language too, which then reads in English key by key.
   *
   * @returns Effective language code
   */
  private _language(): string {
    const asked = LanguageCodes.getEffectiveLanguage(this._config!.language, this.hass?.locale);
    if (EditorLanguages.editorLanguageReady(asked)) return (this._drawnLanguage = asked);
    if (this._awaitedLanguage !== asked) {
      this._awaitedLanguage = asked;
      void EditorLanguages.loadEditorLanguage(asked).then(() => this.requestUpdate());
    }
    return this._drawnLanguage ?? 'en';
  }

  /** The language the editor last drew in (`_language`); unset until its first is ready. */
  private _drawnLanguage?: string;

  /** The language whose file the editor last asked for (`_language`). */
  private _awaitedLanguage = '';

  /**
   * The mode choices held for a scope, by mode field name (`SchemaCtx.presentation`), kept while
   * equal so held text elsewhere leaves the context as it was.
   */
  private _heldModes = Helpers.memoizeLast(
    (pending: Readonly<Record<string, string>>, workspace: Workspace.EditorWorkspace): string => {
      const held: Record<string, string> = {};
      for (const name of Synthetic.MODE_FIELDS) {
        const value = pending[Routing.pendingKey(name, workspace)];
        if (value !== undefined) held[name] = value;
      }
      return JSON.stringify(held);
    },
  );

  /**
   * The schema context, made again only when the configuration, the workspace or Home
   * Assistant's locale moves, so a render that changed none of them hands every builder the same
   * context and reuses what it built (`field-index.ts` › `builtSchema`).
   */
  private _ctxFor = (...args: Parameters<typeof scopeCtx>): ReturnType<typeof scopeCtx> => {
    // One kept context per scope: moving between a layout's topics and Whole Card's pages, which
    // read in the shared scope, rebuilds nothing either side.
    const key = `${args[1]}/${args[4] && (args[4].mode ?? 'all')}`;
    let made = this._ctxMemos.get(key);
    if (made === undefined) this._ctxMemos.set(key, (made = Helpers.memoizeLast(scopeCtx)));
    return made(...args);
  };

  /** `_ctxFor`'s kept context, by scope. */
  private _ctxMemos = new Map<string, typeof scopeCtx>();

  /**
   * The `hass` a form is handed, and the feed it comes from (`hass-key.ts`).
   *
   * A form whose selectors read states or name the card's actions gets the live feed: Home
   * Assistant's action dropdown labels each option from its own string table, so the card's
   * `expand` action would otherwise render as a raw lowercase key, and `withCardActionLabels`
   * answers for it. From Home Assistant 2027.1 the dropdown asks for that table itself, which
   * `_localizerRelay` answers. Every other form gets the steady feed, which a new `hass` leaves as it was.
   *
   * @param schema - The form's schema
   * @param language - The editor's language
   * @returns The `hass`, and `live` or `steady` for the form's `data-hass`
   */
  private _feed(
    schema: ReadonlyArray<HaFormSchema>,
    language: string,
  ): readonly [Types.Hass | undefined, 'live' | 'steady'] {
    return HassKey.needsLiveHass(schema)
      ? [withCardActionLabels(this.hass, language), 'live']
      : [HassKey.steadyHass(this.hass, language), 'steady'];
  }

  /**
   * Builds the data object bound to a panel's form.
   *
   * @returns Form data
   */
  private _formData(): Record<string, unknown> {
    return this._dataIn(this._workspace);
  }

  /** `Routing.workspaceFormData`, made again only when one of its three inputs moves. */
  private _formDataFor = (
    ...args: Parameters<typeof Routing.workspaceFormData>
  ): ReturnType<typeof Routing.workspaceFormData> => {
    // One per workspace, as Agenda's pages read two in one render.
    let made = this._formDataMemos.get(args[1]);
    if (made === undefined) {
      this._formDataMemos.set(args[1], (made = Helpers.memoizeLast(Routing.workspaceFormData)));
    }
    return made(...args);
  };

  /** `_formDataFor`'s kept data, by workspace. */
  private _formDataMemos = new Map<string, typeof Routing.workspaceFormData>();

  /**
   * What a form input was last handed under a slot, for as long as what it is made from stays
   * equal; otherwise a new one, made and kept. Every render builds a form's schema, data and
   * callbacks afresh, and `ha-form` updates for every new object it is handed, so kept this way a
   * render updates only the forms whose inputs changed (backlog item 307).
   *
   * @param slot - Which form, and which of its inputs
   * @param from - What the input is made from, compared by value
   * @param make - Makes the input anew
   * @returns The input
   */
  private _keep<T>(slot: string, from: unknown, make: () => T): T {
    const kept = this._kept.get(slot);
    if (kept && Value.deepEqual(kept.from, from)) return kept.value as T;
    const value = make();
    this._kept.set(slot, { from, value });
    return value;
  }

  /** Retires owner-specific form and color slots without invalidating other forms. */
  private _pruneKept(): void {
    const previous = this._keptOwnerKeys;
    const { _entryKeys: entry, _buttonKeys: button, _todoListKeys: todo_list } = this;
    if (previous?.[0] === entry && previous[1] === button && previous[2] === todo_list) return;
    this._keptOwnerKeys = [entry, button, todo_list];
    const keys = { entry, button, todo_list };
    for (const slot of this._kept.keys()) {
      const owner =
        /^(entry|button|todo_list)\.(\d+)(?:\.|$)/.exec(slot) ??
        /^color\.(entry|button|todo_list):(\d+)\|/.exec(slot);
      if (owner && !keys[owner[1] as keyof typeof keys].includes(Number(owner[2]))) {
        this._kept.delete(slot);
      }
    }
  }

  /**
   * `_keep` for a value made from nothing but itself: a value equal to the one kept under its
   * slot hands back the kept object.
   *
   * @param slot - Which form, and which of its inputs
   * @param value - The value as this render made it
   * @returns The kept value, or this one
   */
  private _intern<T>(slot: string, value: T): T {
    return this._keep(slot, value, () => value);
  }

  /**
   * A label callback, kept per language and path.
   *
   * @param language - The editor's language
   * @param path - The label path every field takes; else the one `ha-form` hands down
   * @returns The callback
   */
  private _labeler(language: string, path?: ReadonlyArray<string>) {
    return this._keep(
      `label.${path}`,
      language,
      () =>
        (schema: HaFormSchema, _data?: unknown, options?: { path?: string[] }): string =>
          EditorLocalize.computeLabel(language, schema, path ?? options?.path ?? []),
    );
  }

  /**
   * A helper callback for a form above the pages: each field's helper, kept per language and
   * layout.
   *
   * @param slot - Which form
   * @param ctx - Schema context
   * @returns The callback
   */
  private _helper(slot: string, ctx: SchemaCtx) {
    return this._keep(
      `${slot}.helper`,
      [ctx.language, ctx.view],
      () =>
        (node: HaFormSchema, options?: { path?: string[] }): string | undefined =>
          EditorLocalize.computeHelper(ctx.language, ctx.view, node, options?.path ?? []),
    );
  }

  /**
   * A lifted field's label and helper callbacks, with its state words where its control shows
   * them (`shown.ts` › `wordsPlace`), and its YAML option name before its helper while Show YAML
   * Option Names is on. Kept while what they read stays equal.
   *
   * @param slot - Which form
   * @param field - The field
   * @param ctx - Schema context
   * @param words - Its state words
   * @param withHelper - Whether its own helper applies to the value it holds
   * @param headed - Whether its setting's head row names it above the control
   * @returns The two callbacks
   */
  private _fieldText(
    slot: string,
    field: IndexedField,
    ctx: SchemaCtx,
    words?: string,
    withHelper = true,
    headed = false,
  ) {
    const place = Shown.wordsPlace(field.node);
    const yaml = this._prefs.yaml
      ? this._string(ctx, 'search.yaml', { path: this._yamlPath(field, ctx) })
      : undefined;
    const helper =
      [
        yaml,
        words && place === 'helper' ? `${words}.` : undefined,
        withHelper ? fieldHelper(field, ctx) : undefined,
      ]
        .filter((part) => part !== undefined)
        .join(' ') || undefined;
    const label =
      words && place === 'label'
        ? `${fieldLabel(field, ctx.language)}${Summary.SUMMARY_SEPARATOR}${words}`
        : undefined;
    return this._keep(
      `${slot}.text`,
      [ctx.language, label, helper, field.labelPath, headed],
      () => ({
        group:
          label !== undefined && Shown.wordsInGroup(field.node)
            ? label
            : fieldLabel(field, ctx.language),
        // Home Assistant's entity picker draws its label on a line of its own above the field, so
        // under a head row that already names the setting it read twice ("Calendar", "Calendar").
        // There it is drawn without one: the field's wrapper, a group named for the setting, names
        // the control for assistive technology, and the picker says what it holds.
        label: (node: HaFormSchema, _data?: unknown, options?: { path?: string[] }): string =>
          headed && node.name === field.node.name && 'selector' in node && 'entity' in node.selector
            ? ''
            : label !== undefined && node.name === field.node.name && 'selector' in node
              ? label
              : EditorLocalize.computeLabel(
                  ctx.language,
                  node,
                  field.labelPath ?? options?.path ?? [],
                ),
        helper: (node: HaFormSchema): string | undefined =>
          node.name === field.node.name && 'selector' in node ? helper : undefined,
      }),
    );
  }

  /**
   * The YAML option a field writes, where this scope writes it: `time_grid.event_font_size`.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @returns The path
   */
  private _yamlPath(field: IndexedField, ctx: SchemaCtx): string {
    const { raw } = this._seen(ctx.edited);
    return LayoutLines.yamlLine(raw, this._workingPath(field, ctx)).join('.');
  }

  /**
   * The same in the editor's working form.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @returns The path
   */
  private _workingPath(field: IndexedField, ctx: SchemaCtx): ReadonlyArray<string> {
    const keys = field.configKeys;
    const key = keys.includes(field.node.name) ? field.node.name : (keys[0] ?? field.node.name);
    const { scope } = parseFieldId(field.id);
    const workspace = ctx.workspace ?? ctx.view;
    if (scope !== 'calendar' && scope !== 'button' && field.dataPath.length > 0) {
      return [...(Workspace.storedPath(field.dataPath, workspace) ?? field.dataPath), key];
    }
    const block =
      scope === 'calendar' || scope === 'button' ? undefined : Routing.destination(key, workspace);
    return [...(block ? [block] : field.dataPath), key];
  }

  /**
   * A helper callback for a calendar's or a toolbar button's form, kept per label path,
   * language, layout and kind of form.
   *
   * @param ctx - Schema context
   * @param path - The form's label path
   * @param entity - Whether it is a calendar's, whose helpers name the layouts a field applies to
   * @returns The callback
   */
  private _subformHelper(ctx: SchemaCtx, path: ReadonlyArray<string>, entity: boolean) {
    const { language, view } = ctx;
    return this._keep(
      `helper.${path}`,
      [language, view, entity],
      () =>
        (schema: HaFormSchema): string | undefined =>
          EditorLocalize.computeSubformHelper(
            language,
            view,
            schema,
            path,
            entity ? ViewConfig.entityScopeFor(schema.name) : undefined,
          ),
    );
  }

  /**
   * Folds a form change into the configuration, for the owner the form was drawn for, as one
   * undo step named after the field that moved. Typing in a text or number field joins the step
   * before it (`history.ts`).
   *
   * @param frame - Owner, workspace, schema and baseline captured when this form was rendered
   * @param event - The form's `value-changed`
   * @param labelPath - The label path the form's fields take
   * @param focusKey - What Undo and Redo focus: the field's wrapper, or the owner's panel
   * @param owner - The calendar or button the form belongs to, by name
   */
  private _valueChanged(
    frame: WriteFrames.OwnedFrame,
    event: CustomEvent,
    labelPath?: ReadonlyArray<string>,
    focusKey?: string,
    owner?: string,
  ): void {
    event.stopPropagation();

    const incoming = event.detail?.value as Record<string, unknown> | undefined;
    if (!incoming) return;
    const [path] = WriteFrames.writeSet(frame, incoming);
    const moved =
      path === undefined
        ? undefined
        : [...Routing.workspaceFields(frame.schema)].find(
            (field) => [...field.path, field.node.name].join('.') === path.join('.'),
          );
    if (focusKey === `field:${FULL_SIZE_DAYS}` && this._holdsDays(incoming)) return;
    const ctx = this._ctx;
    const setting = moved
      ? EditorLocalize.computeLabel(ctx.language, moved.node, labelPath ?? moved.labelPath)
      : '';
    const label =
      owner === undefined
        ? this._string(ctx, 'history.change', { setting })
        : this._string(ctx, 'history.change_for', { setting, name: owner });
    const typed = moved && ('text' in moved.node.selector || 'number' in moved.node.selector);
    const cleared =
      moved && path ? this._clearedSelect(frame, moved, path, incoming, focusKey) : undefined;
    this._commit(
      label,
      // By owner as well: two entries' pages give the same field the same focus key.
      typed
        ? `${WriteFrames.ownerKey(frame.owner)}|${focusKey}|${path!.join('.')}|${frame.workspace}|${frame.edited?.mode}`
        : undefined,
      cleared
        ? () => this._applyReset(cleared, [], frame.edited ?? null)
        : () => {
            this._writeOwned(frame, incoming);
          },
      focusKey,
    );
    // A setting edited this session stays where it is, even once its value is cleared: a box
    // emptied to type anew must not leave the page under the cursor.
    if (focusKey?.startsWith('field:') && frame.owner.kind !== 'button') {
      const id = focusKey.slice('field:'.length);
      const added = this._addedKey(id, frame.owner);
      if (!this._added.has(added)) this._added = new Set([...this._added, added]);
    }
  }

  /**
   * What Full Size's Days To Show holds that is not the saved count, which its box keeps: a 1, how 14
   * begins, a number that is no count of days, or nothing, for a box emptied to type anew or one a
   * browser reads as empty halfway through a number ("1.", "-"). `said` once the line under the field
   * says that it was not written, `left` once the box shows the saved count again and only the line is
   * still to go.
   */
  @state() private _daysDraft?: {
    readonly count?: number;
    readonly said: boolean;
    readonly left?: boolean;
  };

  /** What says so, once nothing more is typed. */
  private _daysPause?: ReturnType<typeof setTimeout>;

  /**
   * Whether a change of Full Size's Days To Show stays in its box: a 1 where the YAML has another
   * count or none, anything that is no count of days, and an emptied box, whose line goes once it is
   * left empty (`_leaveDays`). One day for every layout is no choice
   * there, since Grid has a mode for it. The box keeps what is typed, since a redraw would otherwise
   * put the saved count back under the cursor and the next digit would join that.
   *
   * @param incoming - The form's data, as it sent it
   * @returns `true` for a count to leave unwritten
   */
  private _holdsDays(incoming: Record<string, unknown>): boolean {
    this._forgetDays();
    const { overlay } = this._rawConfig;
    const written = Helpers.isConfigBlock(overlay) ? overlay.days_to_show : undefined;
    const count = Routing.atPath(incoming, [FullSize.FULL_SIZE_KEY], 'days_to_show');
    if (count === undefined) {
      this._daysDraft = { said: false };
      return true;
    }
    if (typeof count !== 'number' || Number(written) === count) return false;
    if (Number.isInteger(count) && count > 1) return false;
    this._daysDraft = { count, said: false };
    this._daysPause = setTimeout(() => {
      this._daysDraft = { count, said: true };
      this._say(this._daysWords(count, this._ctx));
    }, DAYS_PAUSE);
    return true;
  }

  /** Lets go of a count that was not written, of the line about it and of what waits to say it. */
  private _forgetDays(): void {
    clearTimeout(this._daysPause);
    this._daysPause = undefined;
    this._daysDraft = undefined;
  }

  /**
   * Lets go of it once focus has left the box, which then shows the saved count; one left empty takes
   * the saved count with it.
   *
   * @param form - The field's form
   * @param clear - Takes the count out of the YAML
   */
  private _leaveDays(form: HTMLElement, clear: () => void): void {
    // The browser's own window losing focus leaves the box the focused one.
    const isFocused = () => (this.renderRoot as ShadowRoot).activeElement === form;
    if (this._daysDraft === undefined || isFocused()) return;
    // The line about the count waits no longer, and leaves the draft as it is.
    clearTimeout(this._daysPause);
    // A number it refuses goes at once: Home Assistant's box would add a line of its own about it.
    if (this._daysDraft.count !== undefined) this._daysDraft = { ...this._daysDraft, left: true };
    const draft = this._daysDraft;
    this._afterPress(() => {
      if (this._daysDraft !== draft || (isFocused() && !draft.left)) return;
      this._forgetDays();
      if (draft.count === undefined) clear();
    });
  }

  /**
   * Runs what redraws the page once the press that took the focus has ended, or at once where none
   * did: a line that goes must not move what is pressed from under the pointer. It ends as the button
   * is released, before the click, which then acts on the card as it is afterwards.
   *
   * @param run - What to run, once
   */
  private _afterPress(run: () => void): void {
    if (!this.matches(':active')) {
      run();
      return;
    }
    // Not asked of `:active` again: WebKit takes it from what moved from under the pointer.
    const ends = ['mouseup', 'pointercancel', 'dragend', 'blur'] as const;
    const end = (event: Event): void => {
      // Only the window's own: a field inside it losing focus ends no press.
      if (event.type === 'blur' && event.target !== window) return;
      for (const type of ends) window.removeEventListener(type, end, true);
      run();
    };
    for (const type of ends) window.addEventListener(type, end, true);
  }

  /** The line under Full Size's Days To Show while it holds a count that was not written. */
  private _daysNote(field: IndexedField, ctx: SchemaCtx): ShownView.FieldLine['notes'] {
    const { count, said } = this._daysDraft ?? {};
    return field.id === FULL_SIZE_DAYS && said && count !== undefined
      ? [{ text: this._daysWords(count, ctx) }]
      : [];
  }

  /** What it says: where one day is chosen, or which count stays. */
  private _daysWords(count: number, ctx: SchemaCtx): string {
    if (count === 1) return this._oneDayWay(ctx);
    const { days_to_show: value } = Value.overlayFormBlock(this._config!);
    return this._string(ctx, 'full_size.days_held', { value: String(value) });
  }

  /** Where one day is chosen at full size, by the names of the settings that do. */
  private _oneDayWay(ctx: SchemaCtx): string {
    return this._string(ctx, 'full_size.one_day', {
      layout: this._string(ctx, 'overlay.view'),
      grid: this._string(ctx, 'view.option.grid.label'),
      opens: this._string(ctx, 'overlay.mode'),
      day: this._modeName({ layout: 'time_grid', mode: 'day' }, ctx),
    });
  }

  /**
   * The list of layouts the full-size card's switcher keeps beside a change of the layout it opens
   * in, where the list stored would otherwise leave it offering one, as Starting Layout keeps the
   * card's own (`chips.ts` › `layoutsKeptOnStart`), so the two are written as one step. On a card
   * with lists the full-size card's list is read and written as the YAML writes it
   * (`chips.ts` › `fullSizeEntriesKept`), so its order, To-dos and the members the card cannot draw
   * stay.
   *
   * @param to - The layout full size is to open in
   * @returns The layouts to write beside it, the YAML's list on a card with lists, or `undefined`
   *   where none is needed
   */
  private _fullSizeLayoutsKept(
    to: string,
  ): { layouts: Types.EffectiveView[] } | { write: Chips.SwitcherWrite } | undefined {
    // Agenda by the view of the mode full size opens it in.
    const mode = LayoutLines.opensIn(
      'agenda',
      (this._rawConfig.overlay ?? {}) as Record<string, unknown>,
      this._rawConfig,
    );
    const view =
      to === 'agenda'
        ? LayoutLines.pageViewOf({ layout: 'agenda', mode })
        : DRAWN_VIEWS.find((each) => each === to);
    if (view === undefined) return undefined;
    const setup = Todos.todoSetupOf(this._config!, this._rawConfig);
    if (setup.kind !== 'none') {
      const write = Chips.fullSizeEntriesKept(this._config!, setup, view);
      return write === undefined ? undefined : { write };
    }
    const before = FullSize.fullSizeToolbarConfig(this._config!);
    const layouts = Chips.layoutsKeptOnStart(
      before,
      before.view as Types.EffectiveView,
      view,
      LayoutLines.agendaViews(this._config!, true),
    );
    return layouts === undefined ? undefined : { layouts };
  }

  /**
   * Writes what `_fullSizeLayoutsKept` keeps, after the layout: the list's form counts the layout opened
   * in as offered. On a card with lists the YAML's own list is edited in place (spec §18.5).
   *
   * @param kept - What to write
   */
  private _writeFullSizeLayouts(kept: ReturnType<typeof this._fullSizeLayoutsKept>): void {
    if (kept === undefined) return;
    if ('layouts' in kept) {
      this._writeFieldValue(WriteFrames.CARD_OWNER, Chips.FULL_SIZE_LAYOUTS_FIELD, kept.layouts);
    } else {
      this._writeYaml((raw) => TodoYaml.withSwitcher(raw, kept.write, true));
    }
  }

  /**
   * The reset a dropdown's ✕ stands for. Home Assistant's select clears to no value, which a
   * derived dropdown would otherwise apply as a choice of its own (Duplicates would store
   * `filter_duplicates: false`), and which in a layout's scope would write the layout an override
   * of its own. Cleared, the dropdown deletes its line where this scope writes it, exactly as its
   * Reset does; on a to-do list's page it takes off the members its Reset does, so Belongs To
   * cleared leaves the list belonging to neither.
   *
   * @param frame - The frame of the form that sent the change
   * @param moved - The control whose value changed
   * @param path - Its data path, its name last
   * @param incoming - The form's whole data, as it sent it
   * @param focusKey - The field's focus key, `field:<id>`
   * @returns The reset, or `undefined` for any other change
   */
  private _clearedSelect(
    frame: WriteFrames.OwnedFrame,
    moved: { readonly node: HaFormSchema },
    path: ReadonlyArray<string>,
    incoming: Record<string, unknown>,
    focusKey: string | undefined,
  ): Reset.ResetTarget | undefined {
    const selector = 'selector' in moved.node ? moved.node.selector : undefined;
    if (selector === undefined || !('select' in selector) || selector.select?.multiple) {
      return undefined;
    }
    const value = Routing.atPath(incoming, path.slice(0, -1), path[path.length - 1]);
    if (value !== undefined && value !== null && value !== '') return undefined;
    if (!focusKey?.startsWith('field:')) return undefined;
    const id = focusKey.slice('field:'.length);
    if (frame.owner.kind === 'todo_list') {
      const listField = todoListFieldIndex(this._ctx.language).fields.get(id);
      return listField === undefined
        ? undefined
        : { kind: 'todo_list', key: frame.owner.key, members: listField.configKeys };
    }
    const field = universeIndex(this._ctx.language, frame.workspace).fields.get(id);
    if (field === undefined) return undefined;
    if (frame.owner.kind === 'entry') {
      return { kind: 'entry', key: frame.owner.key, keys: field.configKeys };
    }
    return frame.owner.kind === 'card'
      ? { kind: 'field', field, workspace: frame.workspace }
      : undefined;
  }

  /**
   * Writes a change for the owner its frame names, as every form and every control the editor
   * draws itself does: the card's through the frame's workspace, an entry's or a button's over
   * that owner as it stands now (`write-frames.ts`). An entry or a button that has left the card
   * since the frame was drawn writes nothing.
   *
   * @param frame - The frame of what sent the change
   * @param incoming - Its whole data, as it sent it
   */
  private _writeOwned(frame: WriteFrames.OwnedFrame, incoming: Record<string, unknown>): void {
    if (!this._config) return;
    if (frame.owner.kind === 'card') {
      this._writeCard(frame, incoming);
      return;
    }

    const result = WriteFrames.applyOwnedChange(
      this._writeState(),
      frame,
      incoming,
      this.hass ?? undefined,
    );
    if (result === undefined) return;
    if (frame.owner.kind === 'button') {
      this._writeButtons(Buttons.writtenButtons(result.config));
      return;
    }
    // A list's setting is a to-do write: its `todo_lists` serialized, the rest of the YAML as
    // written (`_writeYaml`).
    if (frame.owner.kind === 'todo_list') {
      const lists = result.config.todo_lists;
      this._writeYaml((raw) => ({ ...raw, todo_lists: lists }));
      return;
    }
    if (!this._prepareForWrite()) return;
    this._config = { ...this._config, entities: result.config.entities };
    this._report(this._config);
  }

  /**
   * Folds a change to the card's own settings into the configuration and reports it.
   *
   * @param frame - Workspace, schema and baseline captured when the form was rendered
   * @param incoming - The form's whole data, as it sent it
   */
  private _writeCard(frame: WriteFrames.OwnedFrame, incoming: Record<string, unknown>): void {
    if (!this._prepareForWrite()) return;
    const previousConfig = this._config!;
    const write = <S extends WriteFrames.WriteState>(state: S): S => ({
      ...state,
      ...WriteFrames.applyOwnedChange(state, frame, incoming)!,
    });
    const state = this._writeState();
    const applied = frame.edited === undefined ? write(state) : inMode(state, frame.edited, write);

    const changed = new Set(
      Value.changedKeys(
        previousConfig as unknown as Record<string, unknown>,
        applied.config as unknown as Record<string, unknown>,
      ),
    );
    for (const { node, path } of Routing.workspaceFields(frame.schema)) {
      if (path.length > 0) continue;
      for (const key of Synthetic.configKeysForField(node.name)) {
        if (!changed.has(key) || Routing.destination(key, frame.workspace) !== undefined) continue;
        if (Object.prototype.hasOwnProperty.call(applied.config, key))
          this._authoredRootKeys.add(key);
        else this._authoredRootKeys.delete(key);
      }
    }
    this._config = applied.config;
    this._pending = { ...applied.pending };

    if (changed.size === 0) return;
    this._report(applied.config);
  }

  /**
   * Writes one field of an owner as a control the editor draws itself writes it: from the owner's
   * data as it stands now, through the writer the owner's own forms use, so routing, synthetic
   * fields, held text and authorship stay one mechanism per owner, and a calendar's or a button's
   * control writes to that calendar or button, never to the card.
   *
   * @param owner - Whose field
   * @param fieldId - The field's id (`field-index.ts`), as the owner draws it now
   * @param value - Its new value
   * @param workspace - The scope the control was drawn for, where a change can arrive after
   * another scope was chosen; the scope now otherwise
   * @param edited - What it was drawn for: one mode, or all of Agenda, `null` for neither; the open
   * page's where omitted
   */
  private _writeFieldValue(
    owner: WriteFrames.WriteOwner,
    fieldId: FieldId,
    value: unknown,
    workspace?: Workspace.EditorWorkspace,
    edited?: LayoutLines.Edited | null,
  ): void {
    this._writeFieldValues(owner, { [fieldId]: value }, workspace, edited);
  }

  /**
   * Writes several fields of one owner as one change, in the order given (`_writeFieldValue`).
   * Writes nothing for an entry or a button that has left, or for a field it has none of.
   *
   * @param owner - Whose fields
   * @param values - New values, by field id
   * @param workspace - The scope the control was drawn for (`_writeFieldValue`)
   * @param edited - What it was drawn for: one mode, or all of Agenda; `null` for neither
   */
  private _writeFieldValues(
    owner: WriteFrames.WriteOwner,
    values: Readonly<Record<FieldId, unknown>>,
    workspace: Workspace.EditorWorkspace = this._workspaceOf(owner, Object.keys(values)[0]),
    edited: LayoutLines.Edited | null | undefined = undefined,
  ): void {
    if (!this._config) return;
    // Built in the scope the control was drawn for: a field the starting layout does not offer,
    // as Countdown on a card starting in Month, is still that scope's to write.
    const ctx = this._ctxIn(workspace, edited);
    const ids = Object.keys(values);
    const fields = ids.map((id) => this._fieldOf(owner, id, ctx));
    if (!fields.every((field): field is WriteFrames.WrittenField => field !== undefined)) return;
    const state = this._writeState();
    const one =
      owner.kind !== 'card' || edited === null ? undefined : (edited ?? this._editedFor(workspace));
    const frame = WriteFrames.frameFor(
      owner,
      fields,
      one === undefined ? state : stateIn(state, one),
      workspace,
      one,
    );
    if (frame === undefined) return;
    this._writeOwned(
      frame,
      fields.reduce(
        (data, field, at) => WriteFrames.withValue(data, field, values[ids[at]]),
        frame.data,
      ),
    );
  }

  /**
   * One of an owner's fields, by id: for the card, as its panel draws it now, so a field the
   * configuration gates off cannot be written; for an entry or a button, as every one of them
   * declares it, whatever the entry's own choices leave drawn.
   *
   * @param owner - Whose field
   * @param id - The field's id
   * @param ctx - Schema context
   * @returns The field; undefined where the owner has none by that id
   */
  private _fieldOf(
    owner: WriteFrames.WriteOwner,
    id: FieldId,
    ctx: SchemaCtx,
  ): WriteFrames.WrittenField | undefined {
    // An id's scope names the kind of owner that draws it: a panel's id for the card.
    const scope = id.slice(0, id.indexOf(':'));
    const panel = owner.kind === 'card' ? PANELS.find((each) => each.id === scope) : undefined;
    const schema =
      panel !== undefined
        ? builtSchema(panel, ctx)
        : owner.kind === 'entry' && scope === 'calendar'
          ? buildEntitySchema(ctx)
          : owner.kind === 'button' && scope === 'button'
            ? buildToolbarButtonSchema()
            : owner.kind === 'todo_list' && scope === 'todo_list'
              ? TodoList.listSchema(
                  buildTodoListSchema(ctx.language),
                  this._todoListEntry(owner.key),
                )
              : [];
    for (const { node, path } of Routing.workspaceFields(schema)) {
      if (`${scope}:${[...path, node.name].join('.')}` === id) {
        return { node, dataPath: path, lifted: Routing.nestedSchema(node, path) };
      }
    }
    return undefined;
  }

  /**
   * The profile a calendar's or a list's page belongs to, and the row on its page that opens it,
   * so Back from either lands there (`Navigation.parentOf`).
   */
  private _routeOwner: Navigation.OwnerOf = (route) => {
    const config = this._config as unknown as Record<string, unknown> | undefined;
    if (config === undefined) return undefined;
    if (route.kind === 'entry') {
      const entities = Array.isArray(config.entities) ? config.entities : [];
      const index = this._entryKeysFor(entities.length).indexOf(route.key);
      const owner = index < 0 ? undefined : Profiles.ownerOfEntry(config, index);
      return owner && { profile: owner.id, focusKey: `child:entry:${route.key}` };
    }
    if (route.kind === 'todo_list') {
      const entity = TodoList.entityOf(this._todoListEntry(route.key));
      if (typeof entity !== 'string') return undefined;
      const owner = Profiles.ownerOfList(config, entity);
      return owner && { profile: owner.id, focusKey: `child:list:${entity}` };
    }
    return undefined;
  };

  /**
   * An entry, by its key.
   *
   * @param key - The entry's key
   * @returns The entry as stored; undefined once it has left the card
   */
  private _entryOf(key: number): string | Types.EntityConfig | undefined {
    const entities = this._config?.entities ?? [];
    return entities[this._entryKeysFor(entities.length).indexOf(key)];
  }

  /** Makes a key for an entry the list did not hold. */
  private _mintEntryKey = (): number => this._nextEntryKey++;

  /** Makes a key for a toolbar button the list did not hold. */
  private _mintButtonKey = (): number => this._nextButtonKey++;

  /**
   * The entries' keys, kept by place for a list whose length moved without the editor moving
   * them: every way the editor itself writes the list moves the keys with it.
   *
   * @param length - How many entries the list holds
   * @returns A key per entry, in order
   */
  private _entryKeysFor(length: number): number[] {
    if (this._entryKeys.length !== length) {
      this._entryKeys = WriteFrames.keysByPosition(this._entryKeys, length, this._mintEntryKey);
    }
    return this._entryKeys;
  }

  /**
   * Moves the entries' keys onto a list rebuilt from the one held now a calendar at a time, as
   * Quick Setup rebuilds it (`write-frames.ts` › `carryEntryKeys`).
   *
   * @param next - The list as it will be
   */
  private _carryEntryKeys(next: ReadonlyArray<string | Types.EntityConfig>): void {
    this._entryKeys = WriteFrames.carryEntryKeys(
      this._config?.entities ?? [],
      this._entryKeys,
      next,
      this._mintEntryKey,
    );
  }

  /** Makes a key for a `todo_lists` entry the list did not hold. */
  private _mintTodoListKey = (): number => this._nextTodoListKey++;

  /**
   * The to-do lists as `todo-list.ts` reads them: `todo_lists` as written and a key per entry, kept
   * by place for a list whose length moved without the editor moving it.
   *
   * @returns The lists
   */
  private _todoListState(): TodoList.TodoListState {
    const todo_lists = TodoList.entriesOf(this._config?.todo_lists);
    if (this._todoListKeys.length !== todo_lists.length) {
      this._todoListKeys = WriteFrames.keysByPosition(
        this._todoListKeys,
        todo_lists.length,
        this._mintTodoListKey,
      );
    }
    return { todo_lists, keys: this._todoListKeys };
  }

  /**
   * A list's entry, by its key.
   *
   * @param key - The entry's key
   * @returns The entry as written; undefined once it has left the card
   */
  private _todoListEntry(key: number): unknown {
    const state = this._todoListState();
    const at = state.keys.indexOf(key);
    return at < 0 ? undefined : state.todo_lists[at];
  }

  /**
   * A list's form data as its page draws it.
   *
   * @param key - The list's key
   * @returns The data
   */
  private _listData(key: number): Record<string, unknown> {
    return TodoList.listFormData(this._todoListEntry(key));
  }

  /**
   * What the card calls a list: the name its entry writes, else Home Assistant's, else its id.
   *
   * @param key - The entry's key
   * @returns The name
   */
  private _listName(key: number): string {
    return TodoList.listName(this._todoListEntry(key), this.hass ?? undefined);
  }

  /**
   * What a write reads of the editor (`write-frames.ts`).
   *
   * @returns The state
   */
  private _writeState(): WriteFrames.WriteState {
    const config = this._config!;
    return {
      config,
      pending: this._pending,
      authoredRootKeys: this._authoredRootKeys,
      entryKeys: this._entryKeysFor((config.entities ?? []).length),
      buttonKeys: this._buttonKeysFor(Buttons.writtenButtons(config).length),
      todoListKeys: this._todoListState().keys,
    };
  }

  /**
   * Tells Home Assistant what the configuration now is, when it has moved.
   *
   * @param config - Merged configuration after the edit
   */
  private _report(config: Types.Config): void {
    const stored = Value.toStoredConfig(config, this._authoredRootKeys, this._rawConfig);
    // Open Day chosen while it was the default is no choice against a card's tap set later.
    if (!Helpers.hasOwn(stored, 'day_tap_action')) this._authoredRootKeys.delete('day_tap_action');
    this._store(stored);
  }

  /**
   * Adopts what an edit made and tells Home Assistant, where it moved anything.
   *
   * @param stored - The YAML after the edit
   */
  private _store(stored: Record<string, unknown>): void {
    const moved = !Value.equalConfigs(Profiles.toNested(stored), this._lastDispatched ?? {});
    const written = moved ? withCardId(stored) : stored;
    // A pruned override must stop owning its value locally too, before any HA echo.
    this._adopt(written);
    if (moved) this._send(written);
  }

  /**
   * Takes out of `_upgradeAvatars` each calendar whose `show_avatar` lines a change moves, so a
   * line the user sets, even back to `false`, or copies from another calendar, is never read as
   * the upgrade's. A change that only repeats the line, as Duplicate does, takes it out too, which
   * keeps the line: the safe side.
   *
   * @param before - The working form before the write
   * @param after - The working form the write stores
   */
  private _forgetEditedAvatars(
    before: Readonly<Record<string, unknown>> | undefined,
    after: Readonly<Record<string, unknown>>,
  ): void {
    if (this._upgradeAvatars.size === 0) return;
    const avatars = (config: Readonly<Record<string, unknown>> | undefined) =>
      (Array.isArray(config?.entities) ? (config.entities as unknown[]) : []).map((entry) => [
        Profiles.entityOf(entry),
        Helpers.isConfigBlock(entry) ? entry.show_avatar : undefined,
      ]);
    const was = avatars(before);
    const now = avatars(after);
    for (const id of [...this._upgradeAvatars]) {
      const of = (list: unknown[][]) => JSON.stringify(list.filter(([entity]) => entity === id));
      if (of(was) !== of(now)) this._upgradeAvatars.delete(id);
    }
  }

  /**
   * Makes a configuration the editor's own: the YAML as a copy, and the configuration with every
   * default under it, its calendars always a list.
   *
   * @param raw - The YAML
   */
  private _adopt(raw: object): void {
    // Every write, Undo and Redo included, comes through here: none may leave a line the user set
    // read as the upgrade's.
    this._forgetEditedAvatars(this._rawConfig, raw as Record<string, unknown>);
    // Read again as opening the YAML would, so each page's lines are the ones that decide there.
    this._rawConfig = LayoutLines.settled(structuredClone(raw) as Record<string, unknown>);
    for (const surface of ['card', 'full'] as const) {
      const replaced = this._columnsReplaced[surface];
      if (replaced && !ListInColumns.stillReplaced(this._rawConfig, surface, replaced)) {
        this._forgetColumns(surface);
      }
    }
    // What `todo_lists` holds while the card has no list is what the last list's removal puts back.
    this._listsBefore = TodoList.listsBefore(this._rawConfig) ?? this._listsBefore;
    // A form of Calendar Filter's the YAML names is one named this session, for its chip: the
    // card's own, and the full-size card's under `overlay:`.
    const toolbars: ReadonlyArray<readonly [FieldId, unknown]> = [
      [Chips.LEGEND_FIELD, this._rawConfig.toolbar],
      [
        Chips.FULL_SIZE_LEGEND_FIELD,
        (this._rawConfig.overlay as { toolbar?: unknown } | undefined)?.toolbar,
      ],
    ];
    for (const [id, toolbar] of toolbars) {
      const legend = (toolbar as { legend?: unknown } | undefined)?.legend;
      if (legend === 'menu' || legend === 'chips') this._legendForms.set(id, legend);
    }
    this._config = {
      ...Config.DEFAULT_CONFIG,
      ...Value.dayTapShown(this._rawConfig),
      ...(this._rawConfig as unknown as Types.Config),
    };
    if (!Array.isArray(this._config.entities)) this._config.entities = [];
    // What the day line brings where nothing is written, shown as the card draws it; writing
    // leaves it unwritten again (`Value.toStoredConfig`).
    Object.assign(this._config, LayoutLines.lineDefaultsOf(this._rawConfig, this._config));
  }

  /**
   * Sends Home Assistant a configuration, remembered so its echo reads as the editor's own.
   *
   * @param config - The configuration
   */
  private _send(config: Record<string, unknown>): void {
    const nested = Profiles.toNested(config);
    this._lastDispatched = nested;
    if (!this._holdsSends) this._dispatchConfig(nested);
  }

  /** Whether writes wait to be sent as one (`_asOneSend`). */
  private _holdsSends = false;

  /**
   * Makes several writes one for Home Assistant, which hears what the last of them leaves, if that is
   * anything new.
   *
   * @param run - Makes the writes
   */
  private _asOneSend(run: () => void): void {
    const before = this._lastDispatched;
    this._holdsSends = true;
    try {
      run();
    } finally {
      this._holdsSends = false;
    }
    const after = this._lastDispatched;
    if (after !== undefined && after !== before && !Value.equalConfigs(after, before ?? {})) {
      this._dispatchConfig(after);
    }
  }

  /**
   * Hands Home Assistant a configuration, as every write does.
   *
   * @param config - The configuration, nested
   */
  private _dispatchConfig(config: Record<string, unknown>): void {
    this._scopePreview.wrote(config);
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config } }));
  }

  /**
   * Resolves option labels that a selector asks Home Assistant to translate.
   *
   * @param key - Translation key the selector asked for
   * @returns The resolved string, or `undefined` to defer
   */
  private _localizeValue = (key: string): string | undefined =>
    EditorLocalize.lookup(this._ctx.language, key);

  /**
   * A field's one-field schema, offering a value from YAML as an option of its own where the
   * field is a dropdown none of whose options holds it (`audit.ts` › `withYamlOption`), so the
   * value shows, "monthly (From YAML)", and stays until another is chosen.
   *
   * @param field - The field
   * @param data - The form data it reads from
   * @param ctx - Schema context
   * @returns The schema
   */
  private _yamlSchema(
    field: IndexedField,
    data: Record<string, unknown>,
    ctx: SchemaCtx,
  ): ReadonlyArray<HaFormSchema> {
    const value = Routing.atPath(data, field.dataPath, field.node.name);
    if (!Audit.outsideOptions(field.node, value)) return field.lifted;
    const label = this._string(ctx, 'value.from_yaml', { value: String(value) });
    return Routing.nestedSchema(Audit.withYamlOption(field.node, value, label), field.dataPath);
  }

  /**
   * One field in a form of its own, inside the editor's own wrapper named after it: the one
   * place focus lands on a field, since nothing inside a form takes it.
   *
   * Every input the form is handed is kept while it is equal (the identity rules, carried to
   * lifted fields): the lifted schema is interned by the index, the data is the field's own
   * projection of the scope's data, and the label and helper callbacks resolve through the
   * label path the field had inside its panel, so every string key stays what it was.
   *
   * @param field - The field, as the index lifted it
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The wrapper and its form
   */
  private _renderField(field: IndexedField, ctx: SchemaCtx, show?: FieldShow): TemplateResult {
    const colors = this._cardColors(ctx);
    const spec = colors.specs.get(field.id);
    if (spec !== undefined) {
      // A mode's value is drawn inside its mode's control where a page draws both; drawn alone
      // (Stored Settings' Edit), the value is the control.
      const absorbed =
        show !== undefined &&
        spec.mode !== undefined &&
        field.id === spec.value &&
        this._drawing?.present.has(spec.mode) === true &&
        this._drawing.shown.has(spec.mode);
      return absorbed ? html`` : this._renderColorField(field, spec, colors, ctx, show);
    }
    const composed =
      field.id === START_DATE_FIELD
        ? this._renderStartDate(field, ctx, show)
        : START_FIELDS.includes(field.id)
          ? this._renderStart(field, ctx, show)
          : Chips.isSwitcherLayoutsField(field.id)
            ? this._renderSwitcherLayouts(field, ctx, show)
            : field.id in MODES_FIELDS || field.id === FULL_SIZE_MODES
              ? this._renderModes(field, ctx, show)
              : field.id === YEAR_SOURCES
                ? this._renderYearSources(field, ctx, show)
                : field.id === IdleReturn.RETURN_PARTS_FIELD
                  ? this._renderReturnParts(field, ctx, show)
                  : field.id === IdleReturn.RETURN_DEVICES_FIELD
                    ? this._renderReturnDevices(field, ctx, show)
                    : Chips.isLegendField(field.id)
                      ? this._renderLegendAlone(field, ctx, show)
                      : field.id in Chips.CHIP_LABELS
                        ? this._renderLoneChip(field, ctx)
                        : undefined;
    if (composed !== undefined) return this._jumpedCardField(field, ctx, composed);
    const workspace = ctx.workspace ?? ctx.view;
    const slot = `field.${workspace}.${field.id}`;
    // The scope's data, which Stored Settings draws a line's field in whatever the scope.
    const all = this._dataIn(workspace, ctx.edited);
    const gridHour =
      field.id === 'layout:time_grid.start_time' || field.id === 'layout:time_grid.end_time';
    const name = field.node.name;
    const authoredHour = gridHour
      ? Routing.atPath(this._seen(ctx.edited).raw, field.dataPath, name)
      : undefined;
    const hour = gridHour
      ? authoredHour === undefined
        ? Routing.atPath(all, field.dataPath, name)
        : authoredHour
      : undefined;
    const lastHour = field.id === 'layout:time_grid.end_time';
    const endOfDay = lastHour && hour === '24:00';
    const clock = endOfDay || (hour !== '24:00' && SplitReview.gridMinuteOf(hour) !== null);
    const clockRoute = clock ? Navigation.routeKey(this._nav.route) : undefined;
    const heldEmpty = this._emptyGridHour?.slot === slot && this._emptyGridHour.hour === hour;
    const schema = this._intern(
      slot,
      gridHour && !clock
        ? Routing.nestedSchema(
            { ...field.node, selector: { text: { type: 'text' } } },
            field.dataPath,
          )
        : this._yamlSchema(field, all, ctx),
    );
    const projected = Routing.formDataFor(all, schema);
    const shownHour =
      typeof hour === 'string' || typeof hour === 'number' ? String(hour) : JSON.stringify(hour);
    const data = this._intern(
      `${slot}.data`,
      gridHour ? WriteFrames.withValue(projected, field, heldEmpty ? '' : shownHour) : projected,
    );
    const isDays = field.id === FULL_SIZE_DAYS;
    // What the form is handed; a write compares with the data as saved.
    const shown =
      isDays && this._daysDraft !== undefined && !this._daysDraft.left
        ? this._intern(`${slot}.draft`, WriteFrames.withValue(data, field, this._daysDraft.count))
        : data;
    const words = this._renderWords(WriteFrames.CARD_OWNER, field, all, ctx, slot, show);
    if (words !== undefined) return this._jumpedCardField(field, ctx, words);
    const [hass, feed] = this._feed(schema, ctx.language);
    const frame: WriteFrames.OwnedFrame = {
      owner: WriteFrames.CARD_OWNER,
      workspace,
      ...(ctx.edited && { edited: ctx.edited }),
      schema,
      data,
    };
    const text = this._fieldText(
      slot,
      field,
      ctx,
      show?.words,
      show?.describedBy === undefined,
      show?.head !== undefined,
    );
    const afterForm = gridHour
      ? html`${
          clock
            ? nothing
            : html`<p class="hint">
                ${this._string(ctx, 'value.from_yaml', { value: JSON.stringify(hour) ?? '' })}
              </p>`
        }
        ${
          lastHour
            ? html`<button
                type="button"
                class="text-button"
                aria-pressed=${String(endOfDay)}
                @click=${() => {
                  const next = endOfDay
                    ? (this._previousGridHour ?? ViewConfig.TIME_GRID_DEFAULTS.end_time)
                    : '24:00';
                  this._commit(
                    this._string(ctx, 'history.change', {
                      setting: fieldLabel(field, ctx.language),
                    }),
                    undefined,
                    () => {
                      if (!endOfDay) {
                        this._previousGridHour =
                          clock && typeof hour === 'string' ? hour : undefined;
                      }
                      this._writeOwned(frame, WriteFrames.withValue(data, field, next));
                    },
                    `field:${field.id}`,
                  );
                }}
              >
                ${endOfDay ? icon(mdiCheck) : nothing}
                ${this._string(ctx, 'time_grid.end_time.end_of_day')}
              </button>`
            : nothing
        }`
      : field.id === IdleReturn.RETURN_MINUTES_FIELD
        ? this._renderReturnWaits(ctx)
        : this._wordToggle(WriteFrames.CARD_OWNER, field, data, ctx);
    // Focus goes to a field's wrapper, never into its form.
    // Keep the action helper on its own line so other controls retain their existing DOM whitespace.
    // prettier-ignore
    const wrapper = html`<div
      class="field"
      data-field=${field.id}
      tabindex="-1"
      role="group"
      aria-label=${groupName(text.group, show)}
      aria-describedby=${describedBy(show)}
    >
      ${endOfDay ? nothing : keyed(
        // Keyed by scope as well: reusing a form would redirect its pending events into the
        // next scope's frame.
        workspace,
        html`<ha-form
          class="field-form"
          data-hass=${feed}
          .hass=${hass}
          .error=${
            this._patternError(slot, field, data, ctx) ??
            this._heldError(slot, field, workspace, ctx) ??
            this._titleTemplateError(slot, field)
          }
          .data=${shown}
          .schema=${schema}
          .computeLabel=${text.label}
          .computeHelper=${text.helper}
          .localizeValue=${this._localizeValue}
          @focusout=${clock ? () => {
            if (this._emptyGridHour?.slot !== slot) return;
            const held = this._emptyGridHour;
            this._emptyGridHour = undefined;
            if (held.hour !== hour || authoredHour === undefined) return;
            this._commit(
              this._string(ctx, 'history.reset', { setting: fieldLabel(field, ctx.language) }),
              undefined,
              () => this._applyReset({ kind: 'field', field, workspace }, [], ctx.edited ?? null),
              `field:${field.id}`,
            );
          } : isDays ? (event: FocusEvent) => this._leaveDays(event.currentTarget as HTMLElement, () => this._commit(
              this._string(ctx, 'history.change', { setting: fieldLabel(field, ctx.language) }),
              undefined,
              () => this._writeOwned(frame, WriteFrames.withValue(data, field, undefined)),
              `field:${field.id}`,
            )) : nothing}
          @value-changed=${(event: CustomEvent) => {
            if (clockRoute !== undefined) {
              const next = Routing.atPath(event.detail?.value, field.dataPath, name);
              // Keep a partial clock edit off the card until a complete time or a blur.
              if (next === '' || next === undefined) {
                this._emptyGridHour = { slot, hour, route: clockRoute };
              }
              if (next === '24:00' || SplitReview.gridMinuteOf(next) === null) {
                event.stopPropagation();
                return;
              }
              if (this._emptyGridHour?.slot === slot) this._emptyGridHour = undefined;
            }
            this._valueChanged(frame, event, field.labelPath, `field:${field.id}`);
          }}
        ></ha-form>`,
      )}
      ${actionHelper(field, text.helper(field.node))}
      ${afterForm} ${show?.line ?? nothing}
    </div>`;
    return this._jumpedCardField(field, ctx, wrapper);
  }

  /**
   * A card field as drawn, inside the group a search result opened it with where it is that one.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @param wrapper - The field as drawn
   * @returns The field, inside the group where a result opened it
   */
  private _jumpedCardField(
    field: IndexedField,
    ctx: SchemaCtx,
    wrapper: TemplateResult,
  ): TemplateResult {
    const jump = this._jump;
    return jump?.target.kind === 'field' && jump.target.id === field.id
      ? this._jumpTo(ctx, wrapper)
      : wrapper;
  }

  /**
   * Start Date as radio chips on How It Opens: Today, Tomorrow, Start of Week, A Fixed Date and
   * Relative to Today, the last two revealing their field below. The chosen chip is the mode as
   * presented, so Relative to Today held over a shortcut stays chosen (`synthetic.ts` ›
   * `start_date_mode`). Each choice writes through the field, one undo step.
   *
   * @param field - The mode field
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The chips
   */
  private _renderStartDate(field: IndexedField, ctx: SchemaCtx, show?: FieldShow): TemplateResult {
    const name = field.node.name;
    const workspace = ctx.workspace ?? ctx.view;
    // The scope's data, as the field's own form would read it wherever it is drawn.
    const all = this._dataIn(workspace, ctx.edited);
    const value = String(Routing.formDataFor(all, field.lifted)[name] ?? '');
    const selector = field.node.selector;
    const options = 'select' in selector ? (selector.select?.options ?? []) : [];
    const label = fieldLabel(field, ctx.language);
    const text = this._fieldText(`field.${workspace}.${field.id}`, field, ctx, show?.words);
    // Drawn alone (Stored Settings' Edit, search's Edit Here), the chips bring the field their
    // choice reveals, which a page draws beside them.
    const revealed =
      value === 'fixed'
        ? 'content:start_date_fixed'
        : value === 'offset'
          ? START_DATE_EXPRESSION
          : undefined;
    const reveal =
      (show === undefined || show.alone === true) && revealed !== undefined
        ? buildFieldIndex(ctx).fields.get(revealed)
        : undefined;
    return Overview.radioChips(
      field.id,
      name,
      {
        name: text.group,
        legend: text.label(field.node),
        // From the Page URL says where the day comes from, only while it is chosen.
        helper:
          value === 'url'
            ? this._string(ctx, `${name}.option.url.description`)
            : text.helper(field.node),
      },
      options.map((option) =>
        typeof option === 'string' ? { value: option, label: option } : option,
      ),
      value,
      reveal === undefined
        ? (show?.line ?? nothing)
        : html`${show?.line ?? nothing}${this._renderField(reveal, ctx)}`,
      (mode) =>
        this._commit(
          this._string(ctx, 'history.change', { setting: label }),
          undefined,
          () =>
            this._writeFieldValue(
              WriteFrames.CARD_OWNER,
              field.id,
              mode,
              workspace,
              ctx.edited ?? null,
            ),
          `field:${field.id}`,
        ),
    );
  }

  /**
   * Which word list a choice or a draft is kept for: its owner and its field.
   *
   * @param owner - Whose list
   * @param field - The field
   * @returns The key
   */
  private _wordKey(owner: WriteFrames.WriteOwner, field: IndexedField): string {
    return `${WriteFrames.ownerKey(owner)}|${field.id}`;
  }

  /**
   * The terms a word list's stored value reads as, as its form shows them.
   *
   * @param value - The stored value
   * @returns The terms; undefined for a pattern, which stays one
   */
  private _wordsOf(value: unknown): ReadonlyArray<string> | undefined {
    if (value === undefined || value === null) return [];
    return typeof value === 'string' ? WordLists.fromPattern(value) : undefined;
  }

  /**
   * A word list as one term at a time: Home Assistant's text selector with
   * `multiple`, while the stored value is empty or reads as plain terms and Use a Pattern has not
   * been chosen. Terms are written as one pattern (`word-lists.ts` › `toPattern`), so an empty list
   * writes an empty one, which deletes a calendar's line.
   *
   * @param owner - Whose list
   * @param field - The field
   * @param data - The owner's form data
   * @param ctx - Schema context
   * @param slot - The field's form slot
   * @param show - Its state words and the line under it
   * @param ownerName - The calendar's name, for the undo label
   * @returns The field; undefined where it is drawn as a pattern
   */
  private _renderWords(
    owner: WriteFrames.WriteOwner,
    field: IndexedField,
    data: Readonly<Record<string, unknown>>,
    ctx: SchemaCtx,
    slot: string,
    show?: FieldShow,
    ownerName?: string,
  ): TemplateResult | undefined {
    if (!WORD_LIST_FIELDS.has(field.id) || field.dataPath.length > 0) return undefined;
    const key = this._wordKey(owner, field);
    const name = field.node.name;
    const stored = data[name];
    const terms = this._wordsOf(stored);
    if (terms === undefined || this._wordModes.has(key)) return undefined;
    // A list just added holds one empty box, ready to type in, where Home Assistant's own empty
    // list would offer only a button that adds one.
    const added =
      owner.kind !== 'button' &&
      this._added.has(this._addedKey(field.id, owner.kind === 'card' ? CARD : owner));
    const shown = WordLists.shownTerms(terms, this._wordDrafts.get(key), added);
    const schema = this._intern(`${slot}.words`, [
      { name, selector: { text: { multiple: true } } },
    ] satisfies HaFormSchema[]);
    const own = this._intern(`${slot}.words.data`, { [name]: [...shown] });
    const [hass, feed] = this._feed(schema, ctx.language);
    const label = fieldLabel(field, ctx.language);
    // Its label, helper and state words as the field's own form would carry them.
    const text = this._fieldText(
      `${slot}.words`,
      field,
      ctx,
      show?.words,
      show?.describedBy === undefined,
    );
    const workspace = ctx.workspace ?? ctx.view;
    // The field's own frame, captured as its raw form's is, so an edit the form sends late is
    // written for the owner and scope it was drawn for.
    const lifted = this._intern(`${slot}.words.frame`, field.lifted);
    const frame: WriteFrames.OwnedFrame = {
      owner,
      workspace,
      ...(owner.kind === 'card' && ctx.edited && { edited: ctx.edited }),
      schema: lifted,
      data: this._intern(`${slot}.words.frame.data`, Routing.formDataFor(data, lifted)),
    };
    return html`<div
      class="field"
      data-field=${field.id}
      data-composed="words"
      tabindex="-1"
      role="group"
      aria-label=${groupName(owner.kind === 'card' ? text.group : label, show)}
      aria-describedby=${describedBy(show)}
    >
      ${keyed(
        workspace,
        html`<ha-form
          class=${owner.kind === 'card' ? 'field-form' : 'entity-form'}
          data-hass=${feed}
          .hass=${hass}
          .data=${own}
          .schema=${schema}
          .computeLabel=${text.label}
          .computeHelper=${text.helper}
          .localizeValue=${this._localizeValue}
          @value-changed=${(event: CustomEvent) =>
            this._wordsChanged(frame, field, event, label, ownerName)}
        ></ha-form>`,
      )}
      ${this._wordButton(key, 'pattern', this._string(ctx, 'word_list.use_pattern'))}
      ${show?.line ?? nothing}
    </div>`;
  }

  /**
   * Use Words under a word list drawn as a pattern, offered only while that pattern reads as
   * plain terms.
   *
   * @param owner - Whose list
   * @param field - The field
   * @param data - Its form's data
   * @param ctx - Schema context
   * @returns The button, or nothing
   */
  private _wordToggle(
    owner: WriteFrames.WriteOwner,
    field: IndexedField,
    data: Readonly<Record<string, unknown>>,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    if (!WORD_LIST_FIELDS.has(field.id)) return nothing;
    if (this._wordsOf(data[field.node.name]) === undefined) return nothing;
    return this._wordButton(
      this._wordKey(owner, field),
      'words',
      this._string(ctx, 'word_list.use_words'),
    );
  }

  /**
   * Use a Pattern or Use Words: switches a word list's presentation for the session, writing
   * nothing, and keeps focus on the button that takes its place.
   *
   * @param key - The list (`_wordKey`)
   * @param to - The presentation it switches to
   * @param text - Its label
   * @returns The button
   */
  private _wordButton(key: string, to: 'pattern' | 'words', text: string): TemplateResult {
    const focus = `words:${key}`;
    return html`<button
      type="button"
      class="text-button word-mode"
      data-focus=${focus}
      @click=${() => {
        const modes = new Map(this._wordModes);
        if (to === 'pattern') modes.set(key, 'pattern');
        else modes.delete(key);
        this._wordModes = modes;
        void this.updateComplete.then(() =>
          this.renderRoot.querySelector<HTMLElement>(Focus.byFocusKey(focus))?.focus(),
        );
      }}
    >
      ${text}
    </button>`;
  }

  /** Retains the rows from the text selector and returns the pattern to store, if it changed. */
  private _wordDraftPattern(
    key: string,
    value: unknown,
    terms: ReadonlyArray<string> | undefined,
  ): string | undefined {
    const drafts = new Map(this._wordDrafts);
    if (!Array.isArray(value)) {
      drafts.delete(key);
      this._wordDrafts = drafts;
      return typeof value === 'string' ? value : '';
    }
    const draft = value.map((term) => (typeof term === 'string' ? term : String(term ?? '')));
    drafts.set(key, draft);
    this._wordDrafts = drafts;
    return WordLists.sameTerms(draft, terms) ? undefined : WordLists.toPattern(draft);
  }

  /**
   * A word list's terms, written as one pattern: coalesced like typing, so a word typed is one
   * undo step. The terms are kept as sent, so a term just added stays shown while it is empty.
   * A plain value, as a text field without `multiple` would send, is written as the pattern it is.
   *
   * @param frame - The field's frame, as drawn
   * @param field - The field
   * @param event - The form's `value-changed`
   * @param setting - The field's label, for the undo label
   * @param ownerName - The calendar's name, for the undo label
   */
  private _wordsChanged(
    frame: WriteFrames.OwnedFrame,
    field: IndexedField,
    event: CustomEvent,
    setting: string,
    ownerName?: string,
  ): void {
    const { owner, workspace } = frame;
    event.stopPropagation();
    const incoming = event.detail?.value as Record<string, unknown> | undefined;
    if (!incoming) return;
    const value = incoming[field.node.name];
    const key = this._wordKey(owner, field);
    const pattern = this._wordDraftPattern(key, value, this._wordsOf(frame.data[field.node.name]));
    const ctx = this._ctx;
    const label =
      ownerName === undefined
        ? this._string(ctx, 'history.change', { setting })
        : this._string(ctx, 'history.change_for', { setting, name: ownerName });
    if (pattern !== undefined) {
      this._commit(
        label,
        `${key}|words|${workspace}|${frame.edited?.mode}`,
        () => this._writeOwned(frame, WriteFrames.withValue(frame.data, field, pattern)),
        `field:${field.id}`,
      );
    }
    // Edited this session, so it stays where it is once its last term is removed, as any
    // field's form keeps it (`_valueChanged`).
    const added = owner.kind === 'entry' ? `entry:${owner.key}:${field.id}` : field.id;
    if (!this._added.has(added)) this._added = new Set([...this._added, added]);
  }

  /**
   * The field a result opened, with Return to Results above it while the results can be
   * returned to, highlighted while it is lit.
   *
   * @param ctx - Schema context
   * @param body - The field, or the forms holding it
   * @returns The group
   */
  private _jumpTo(ctx: SchemaCtx, body: unknown): TemplateResult {
    return html`<div class="jump${this._jump?.lit ? ' jumped' : ''}">
      ${this._renderReturn(ctx)} ${body}
    </div>`;
  }

  /**
   * Whether the field a result opened is still drawn where it opened, so Return to Results goes
   * above it rather than at the top. A jump ends as the editor moves, so where it opened is here.
   *
   * @returns `true` while it is
   */
  private _jumpDrawn(): boolean {
    const target = this._jump?.target;
    if (target === undefined) return false;
    if (target.kind === 'entry-field') {
      // Still the entry's, and still drawn on its page: another of its fields can gate it off,
      // and Essentials Only or Customized Only can take it away.
      const ctx = this._ctx;
      const drawn = this._entrySchemas(ctx).find(({ key }) => key === target.key);
      return drawn !== undefined && entityFieldIndex(drawn.schema).fields.has(target.id);
    }
    if (target.kind === 'button-field') return this._buttonKeys.includes(target.key);
    if (target.kind === 'todo-list-field') return this._todoListKeys.includes(target.key);
    return this._drawing!.shown.has(target.id) && this._drawing!.present.has(target.id);
  }

  /**
   * Whether a result opened a field of one calendar entry, toolbar button or to-do list.
   *
   * @param kind - Whose field
   * @param key - The entry's or button's key
   * @returns `true` for the one a result opened
   */
  private _jumpsTo(kind: 'entry-field' | 'button-field' | 'todo-list-field', key: number): boolean {
    const target = this._jump?.target;
    return target?.kind === kind && target.key === key;
  }

  /**
   * Return to Results, wherever a result left them: Back from a page reached from the results,
   * or the overview's own Back while a result shows a field there.
   *
   * @param ctx - Schema context
   * @returns The button, or nothing where there are no results to return to
   */
  private _renderReturn(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const returnable =
      this._nav.route.kind === 'overview' ? this._resultsLeft !== undefined : this._nav.fromResults;
    if (returnable) {
      return SearchView.returnButton(this._string(ctx, 'search.return'), this._returnBack);
    }
    // A page a link, a pick or Undo jumped to: Back goes up, and this line goes where it was.
    const jumped = Navigation.jumpedFrom(this._nav, this._routeOwner);
    const place =
      jumped === undefined
        ? undefined
        : jumped.route.kind === 'audit'
          ? this._string(ctx, 'more.audit')
          : jumped.route.kind === 'notices'
            ? this._string(ctx, 'misplaced.title')
            : this._placeName(jumped.route);
    return place === undefined
      ? nothing
      : SearchView.returnButton(this._string(ctx, 'search.back_to', { place }), this._returnBack);
  }

  /**
   * What the shown set is computed from, for the card in this scope (`plan.ts`).
   *
   * @param ctx - Schema context
   * @returns The context
   */
  private _planCtx(ctx: SchemaCtx): Plan.PlanCtx {
    const workspace = ctx.workspace ?? ctx.view;
    const { place } = ctx;
    const { config, raw, pending } = this._seen(ctx.edited);
    return {
      workspace,
      ...(place && { place, onlySet: this._onlyApart }),
      ...(ctx.edited && { edited: ctx.edited }),
      config,
      raw,
      present: this._drawing!.index,
      // Ids and structure only; labels and values are worded from `ctx.language`'s own fields.
      universe: universeIndex('en', workspace),
      added: this._added,
      // Every page draws every setting that applies; one at its default folds to its head.
      showEverySetting: true,
      pending,
      entryKeys: this._entryKeysFor((this._config!.entities ?? []).length),
      previewed: this._previewedScope()?.view ?? this._viewForConfig(this._config!),
    };
  }

  /**
   * A layout's name, as its row under Layouts words it: "Grid", "Layout Defaults".
   *
   * @param ctx - Schema context
   * @returns The namer
   */
  private _layoutName(ctx: SchemaCtx): Shown.LayoutName {
    return (view) => this._layoutTitle(view, ctx);
  }

  /**
   * Words a field's value as its control shows it, for a state line, a Reset button or a stored
   * line.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @returns The words
   */
  private _wordOf(field: IndexedField, ctx: SchemaCtx): Shown.WordValue {
    // A calendar's three-way option stores a value its dropdown offers under another name: words
    // the option the stored value stands for, "Never show", never the stored `false`.
    const stored =
      parseFieldId(field.id).scope === 'calendar'
        ? ENTITY_TRISTATE_STORED[parseFieldId(field.id).name]
        : undefined;
    const asOption = (value: unknown): unknown => {
      if (stored === undefined) return value;
      const option = Object.entries(stored).find(([, each]) => each === value);
      return option === undefined ? value : option[0];
    };
    return (value) =>
      Summary.wordValue(field, asOption(value), ctx.language, this._describe) ??
      (value === undefined || value === null
        ? this._string(ctx, 'search.not_set')
        : // An object nothing words, an action Home Assistant has not named yet, has no words.
          typeof value === 'object'
          ? ''
          : String(value));
  }

  /**
   * The added-set key for a field or a family on a page of an owner.
   *
   * @param id - Field id, or `family:<id>`
   * @param owner - The card, or a calendar entry
   * @returns The key
   */
  private _addedKey(id: string, owner: PlanOwner): string {
    if (owner.kind === 'todo_list') return `todo_list:${owner.key}:${id}`;
    return owner.kind === 'entry' ? `entry:${owner.key}:${id}` : id;
  }

  /**
   * Keeps a card setting edited in one of the editor's own controls open, even once nothing is stored
   * for it, so it never folds under the cursor.
   *
   * @param id - Field id
   */
  private _keepOpen(id: FieldId): void {
    const added = this._addedKey(id, CARD);
    if (!this._added.has(added)) this._added = new Set([...this._added, added]);
  }

  /**
   * Reset or Remove for a live field, worked out by `plan.ts` › `resetAction` once for each state
   * of the editor, since it builds the fields the reset would leave.
   *
   * @param id - Field id
   * @param appearance - How its page shows it
   * @param pctx - Plan context, the entry's on an entry page
   * @param owner - The card, or a calendar entry
   * @returns `reset`, `remove`, or `undefined`
   */
  private _resetActionOf(
    id: FieldId,
    appearance: Appearance,
    pctx: Plan.PlanCtx,
    owner: PlanOwner,
  ): 'reset' | 'remove' | undefined {
    const from = [
      this._rawConfig,
      this._pending,
      pctx.workspace,
      pctx.place?.mode,
      this._added,
      this._entryKeys.join(),
      // A calendar's field reads the card's value in the layout the preview draws.
      pctx.previewed,
    ];
    if (!this._actions || this._actions.from.some((each, at) => each !== from[at])) {
      this._actions = { from, map: new Map() };
    }
    const key = `${this._addedKey(id, owner)}`;
    const map = this._actions.map;
    if (!map.has(key)) map.set(key, Plan.resetAction(id, appearance, pctx, this._writeState()));
    return map.get(key) as 'reset' | 'remove' | undefined;
  }

  /**
   * What a live field shows besides its control: its state words, and under it
   * what they leave out, and Reset or Remove named for what it leaves.
   *
   * @param field - The field
   * @param appearance - How its page shows it
   * @param pctx - Plan context, the entry's on an entry page
   * @param ctx - Schema context
   * @param owner - The card, or a calendar entry
   * @param heading - The heading's key, whose title takes focus after a Remove
   * @param why - Why the plan draws it, where a heading draws it with a head row
   * @param underDayList - Whether its heading's title names Month's day list already
   *   (`HeadingDef.namesDayList`), so its facts leave out the marker saying so
   * @returns What it shows
   */
  private _fieldShow(
    field: IndexedField,
    appearance: Appearance,
    pctx: Plan.PlanCtx,
    ctx: SchemaCtx,
    owner: PlanOwner,
    heading?: string,
    why?: Extract<Plan.FieldState, { kind: 'live' }>['why'],
    underDayList = false,
  ): FieldShow {
    if (owner.kind === 'todo_list') return this._listFieldShow(field, appearance, ctx, owner, why);
    const t = this._t(ctx);
    const layout = this._layoutName(ctx);
    const word = this._wordOf(field, ctx);
    const planned = Plan.stateOf(field, pctx);
    const state = underDayList && planned?.dayList ? { ...planned, dayList: undefined } : planned;
    const label = fieldLabel(field, ctx.language);
    const names = this._placeNames(ctx);
    const facts = Shown.stateFacts(
      state,
      t,
      layout,
      word,
      this._siblingEntries(owner),
      (each) => EditorLocalize.formatList(ctx.language, each, 'conjunction'),
      names,
    );
    // List in Columns is Agenda's start by List's own line, where no mode is written.
    const saysColumns =
      AGENDA_STARTS[field.id] === 'card' && ListInColumns.opensInColumns(this._rawConfig, 'card');
    if (saysColumns && !facts.some(({ kind }) => kind === 'set')) {
      facts.unshift({ kind: 'set', text: t('state.set') });
    }
    const calendars =
      state?.calendars === undefined
        ? undefined
        : {
            label: t('state.set_on_calendars'),
            links: state.calendars.map((key) => ({
              label: this._entryName(key),
              focus: `calendar-link:${field.id}:${key}`,
              onPress: () => this._open({ kind: 'entry', key }, `calendar-link:${field.id}:${key}`),
            })),
          };
    const actions: ShownView.LineButton[] = [];
    // A family member keeps its control while the family shows; its heading's ✕ removes them all.
    const storedHere =
      owner.kind === 'entry'
        ? state?.words?.kind === 'set-entry'
        : Plan.storedAt(pctx.raw, field, pctx.workspace);
    const action =
      typeof appearance === 'object' && 'family' in appearance
        ? storedHere
          ? 'reset'
          : undefined
        : saysColumns
          ? 'reset'
          : this._resetActionOf(field.id, appearance, pctx, owner);
    // Month's page reads a stored Tomorrow or Start of Week as Today, so the Expression shown for
    // one offers no Reset or Remove, which would change the other layouts alone.
    const keepsShortcut =
      field.id === START_DATE_EXPRESSION && this._monthStartDateShortcut(ctx) !== undefined;
    if (action !== undefined && !keepsShortcut) {
      const outcome =
        AGENDA_STARTS[field.id] === 'card'
          ? this._startAfterReset()
          : Plan.resetOutcome(field, pctx);
      const text = Shown.resetText(action, outcome, label, t, word, names);
      actions.push({
        label: text.label,
        name: text.name,
        focus: `${action}:${field.id}`,
        kind: action,
        resetKeys: [this._storedKeys(field, pctx, owner), ...(saysColumns ? ['columns'] : [])]
          .filter(Boolean)
          .join(' '),
        onPress: () => this._resetField(field, owner, action, label, heading),
      });
    }
    const modes = owner.kind === 'card' ? this._modeLinks(field, ctx) : [];
    if (why !== undefined) {
      return this._settingShow(
        field,
        appearance,
        state,
        owner,
        facts,
        calendars,
        actions,
        ctx,
        why,
        modes,
      );
    }
    // A control with no head row of its own (the overview's) says its facts on the line under it.
    return {
      line: ShownView.fieldLine({
        notes: this._daysNote(field, ctx),
        calendars,
        modes,
        actions,
        facts,
      }),
    };
  }

  /** What Agenda opens in once its Opens In is reset, List's columns with it where it wrote them. */
  private _startAfterReset(): Plan.ResetOutcome {
    const columns = ListInColumns.columnsWrite(this._rawConfig, 'card', undefined);
    const raw = columns
      ? ListInColumns.withColumns(this._rawConfig, 'card', columns.value)
      : this._rawConfig;
    const mode = LayoutLines.opensUnnamed('agenda', raw);
    const inColumns = ListInColumns.runsInColumns(raw, 'card', { layout: 'agenda', mode });
    return { kind: 'default', value: inColumns ? ListInColumns.LIST_IN_COLUMNS : mode };
  }

  /**
   * The values a layout's modes have of their own for a setting, by the lines the YAML writes for
   * each.
   *
   * @param id - The setting
   * @param places - The layout's modes
   * @param ctx - Schema context
   * @returns A value per line, in the YAML's order
   */
  private _modeOwn(id: FieldId, places: ReadonlyArray<Place>, ctx: SchemaCtx): Search.OwnValue[] {
    const lines = places.length === 0 ? [] : this._modeLines(this._rawConfig, this._config!);
    if (lines.length === 0) return [];
    const colors = this._cardColors(ctx).specs;
    // A color drawn inside its mode's control has no row of its own.
    const isIts = (each: FieldId | undefined): boolean =>
      each === id ||
      (each !== undefined && colors.get(each)?.value === each && colors.get(each)?.mode === id);
    return lines
      .filter((line) => isIts(line.field))
      .flatMap((line) => {
        const { layout, mode } = line.edited!;
        const place = places.find((each) => each.layout === layout && each.mode === mode);
        const field = Audit.anyField(line.field!, ctx.language);
        if (place === undefined || field === undefined) return [];
        const waits = line.inactive && {
          by: line.inactive.unmet.field,
          needs:
            needsText(
              line.inactive.gate,
              { card: this._dataIn(Modes.workspaceOf(place), place) },
              ctx.language,
              (id) => {
                const each = Audit.anyField(id, ctx.language);
                return each ? fieldLabel(each, ctx.language) : id;
              },
            ) ?? '',
        };
        return [
          {
            place,
            field,
            label: fieldLabel(field, ctx.language),
            mode: this._modeName(place, ctx),
            layout: this._placeNames(ctx).layout(place),
            value: this._modeValue(field, line.value, place, ctx),
            yamlPath: line.text,
            ...(waits && {
              inactive: { ...waits, tag: this._string(ctx, 'search.not_in_use', waits) },
            }),
          },
        ];
      });
  }

  /**
   * What a layout's modes set for themselves of a setting on the page of all of them, which shows and
   * edits the line they share: "Day List: 10px" under it, a link to the setting in that mode.
   *
   * @param field - The setting
   * @param ctx - Schema context
   * @param chip - Whether it is one chip of a group, whose link names it
   * @returns A link per line; none on one mode's own page
   */
  private _modeLinks(
    field: IndexedField,
    ctx: SchemaCtx,
    chip = false,
  ): NonNullable<ShownView.FieldLine['modes']> {
    if (ctx.place !== undefined) return [];
    const t = this._t(ctx);
    const places =
      field.dataPath[0] === LayoutLines.YEAR_KEY
        ? Modes.placesOf('year')
        : Modes.placesIn(Workspace.scopeOf(ctx.workspace ?? ctx.view));
    return this._modeOwn(field.id, places, ctx).map(({ place, label, mode, value, yamlPath }) => {
      const name = t('modes.own_named', { label, mode, value });
      const focus = `mode-own:${yamlPath}`;
      return {
        label: chip ? name : t('summary.pair', { label: mode, value }),
        name,
        focus,
        onPress: () => this._openInMode(field.id, label, place, focus),
      };
    });
  }

  /**
   * Opens a setting in one mode of its layout, as a search result opens one: its topic with the
   * bar set to the mode, the setting marked and focused.
   *
   * @param id - The setting
   * @param label - Its label
   * @param place - The mode
   * @param focusKey - The `data-focus` key of what opened it, which Back returns to
   * @param search - Whether it was chosen from the results, which Back returns to
   */
  private _openInMode(
    id: FieldId,
    label: string,
    place: Place,
    focusKey: string,
    search = false,
  ): void {
    const page = placementOf(id)?.page;
    if (page === undefined || page === 'overview' || page === 'entry' || page === 'todo_list') {
      return;
    }
    this._openResult(
      { target: { kind: 'field', id, page }, label },
      focusKey,
      search,
      () =>
        this._string(this._ctx, 'search.showing_in', {
          label,
          layout: this._modeName(place, this._ctx),
        }),
      LayoutLines.pageViewOf(place),
      place.mode,
    );
  }

  /**
   * A mode's own value in words, as its page shows it: a line written empty is what applies there.
   *
   * @param field - The setting
   * @param value - What the line holds
   * @param place - The mode
   * @param ctx - Schema context
   * @returns The words
   */
  private _modeValue(field: IndexedField, value: unknown, place: Place, ctx: SchemaCtx): string {
    if (value === null || value === '' || Helpers.isConfigBlock(value)) {
      const data = this._dataIn(Modes.workspaceOf(place), place);
      return this._wordOf(field, ctx)(Routing.atPath(data, field.dataPath, field.node.name));
    }
    return Audit.outsideOptions(field.node, value)
      ? this._string(ctx, 'value.from_yaml', { value: String(value) })
      : this._auditWord(field, value, ctx);
  }

  /** The lines the layouts' modes have of their own, read again only once the configuration changes. */
  private _modeLines = Helpers.memoizeLast(
    (
      raw: Readonly<Record<string, unknown>>,
      config: Readonly<Types.Config>,
    ): ReadonlyArray<Audit.AuditLine> => Audit.modeLines({ raw, config, entryKeys: [] }),
  );

  /**
   * What one of a to-do list's settings shows besides its control (spec §18.2): Set while its entry
   * writes the member, with Reset, which takes the member off the entry, else its default. Every
   * list's page draws all three, so nothing folds and no setting is removed. Show on Calendar Days
   * says, under its switch, where the list cannot take due dates.
   *
   * @param field - The field
   * @param appearance - How its page shows it
   * @param ctx - Schema context
   * @param owner - The list
   * @param why - Why the plan draws it
   * @returns What it shows
   */
  private _listFieldShow(
    field: IndexedField,
    appearance: Appearance,
    ctx: SchemaCtx,
    owner: Extract<PlanOwner, { kind: 'todo_list' }>,
    why?: Extract<Plan.FieldState, { kind: 'live' }>['why'],
  ): FieldShow {
    const t = this._t(ctx);
    const entry = this._todoListEntry(owner.key);
    // Stored where any member the field answers for is: a label's shape and sources store nothing of
    // their own, and answer for `label` as a calendar's do (`entityConfigKeys`).
    const keys = field.configKeys;
    const stored =
      Helpers.isConfigBlock(entry) && keys.some((member) => Helpers.hasOwn(entry, member));
    const state: Plan.StateWords | undefined = stored
      ? { words: { kind: 'set-entry', shared: false } }
      : undefined;
    const word = this._wordOf(field, ctx);
    const label = fieldLabel(field, ctx.language);
    const facts = Shown.stateFacts(state, t, this._layoutName(ctx), word);
    const actions: ShownView.LineButton[] = [];
    if (stored) {
      const text = Shown.resetText('reset', undefined, label, t, word);
      actions.push({
        label: text.label,
        name: text.name,
        focus: `reset:${field.id}`,
        kind: 'reset',
        resetKeys: keys.join(' '),
        onPress: () => this._resetField(field, owner, 'reset', label),
      });
    }
    const show = this._settingShow(
      field,
      appearance,
      state,
      owner,
      facts,
      undefined,
      actions,
      ctx,
      why ?? 'essential',
    );
    if (field.id !== SHOW_IN_CALENDAR) return show;
    const entity = String(TodoList.entityOf(entry) ?? '');
    const notes: Array<{ text: string }> = [];
    // A list that cannot take due dates here still shows the dates its integration sends.
    if (!TodoList.takesDates(entity, this.hass ?? undefined)) {
      notes.push({
        text: this._string(ctx, 'todo_list.show_in_calendar.no_dates', {
          list: this._listName(owner.key),
        }),
      });
    }
    return notes.length === 0
      ? show
      : { ...show, line: ShownView.fieldLine({ notes, actions: [] }) };
  }

  /**
   * Whether today's date is drawn as a tile, whose digits take the tile's own ink unless a color
   * is named for them.
   *
   * @returns Whether the card's today indicator is the tile
   */
  private _todayTile(config: Readonly<Types.Config> | undefined = this._config): boolean {
    const indicator = config?.today_indicator;
    return (
      indicator !== undefined &&
      Boolean(indicator) &&
      Helpers.getTodayIndicatorType(indicator) === 'tile'
    );
  }

  /**
   * The positions of the other entries of a calendar entry's calendar, which an option the
   * calendar's entries share also applies to: [2] for entry 1 of 2.
   *
   * @param owner - The card, or a calendar entry
   * @returns The positions, 1-based in list order; empty for the card or a calendar listed once
   */
  private _siblingEntries(owner: PlanOwner): number[] {
    if (owner.kind !== 'entry') return [];
    const { entities, keys } = this._listState();
    const index = keys.indexOf(owner.key);
    if (index < 0) return [];
    const id = Synthetic.entityIdOf(entities[index]);
    const same = entities.flatMap((entry, at) =>
      Synthetic.entityIdOf(entry) === id ? [keys[at]] : [],
    );
    return same.flatMap((key, at) => (key === owner.key ? [] : [at + 1]));
  }

  /**
   * A setting's head row (backlog item 307): its name, while folded its value, its facts under the
   * name (Set, Whole Card, From All Layouts, From the Card, each layout's own) with Reset or Remove
   * after Set, a button in plain view, a chevron where it folds and ⓘ with its helper. "Set on
   * Calendars" and its links are on the line under its control. A setting at its default folds to
   * its head until opened; opening adds it to the session's added set, so a value cleared while it
   * is open does not fold it under the cursor. A stored setting never folds, so its Reset is always
   * in view.
   *
   * @param field - The field
   * @param appearance - How its page shows it
   * @param state - What `plan.ts` › `stateOf` found
   * @param owner - The card, or a calendar entry
   * @param facts - What it says under its name
   * @param calendars - "Set on Calendars:" with a link per entry
   * @param actions - Reset or Remove
   * @param ctx - Schema context
   * @param why - Why the plan draws it
   * @returns What it shows
   */
  private _settingShow(
    field: IndexedField,
    appearance: Appearance,
    state: Plan.StateWords | undefined,
    owner: PlanOwner,
    facts: ReadonlyArray<Shown.Fact>,
    calendars: { label: string; links: ShownView.LineButton[] } | undefined,
    actions: ReadonlyArray<ShownView.LineButton>,
    ctx: SchemaCtx,
    why: Extract<Plan.FieldState, { kind: 'live' }>['why'],
    modes: ShownView.FieldLine['modes'] = [],
  ): FieldShow {
    const t = this._t(ctx);
    const label = fieldLabel(field, ctx.language);
    const key = this._addedKey(field.id, owner);
    const words = state?.words;
    // On one mode's page what the layout or the card says folds too: the row names the value and
    // whose it is, "14 · From Month", and what the mode sets for itself stands out.
    const taken =
      ctx.place !== undefined &&
      (words?.kind === 'from-layout' || words?.kind === 'from-all-layouts');
    const atDefault =
      words === undefined ||
      taken ||
      words.kind === 'layout-default' ||
      (words.kind === 'whole-card' && !words.stored);
    // A screen reader hears "Default" where no fact says Set or where the value comes from.
    const quiet = facts.some((fact) => fact.kind === 'set' || fact.kind === 'source')
      ? undefined
      : t('state.default');
    const buttons = actions.map((action) => ({
      ...action,
      onPress: () => {
        action.onPress();
        // The control stays open where it was, now at its default: added after the reset, which
        // retires the setting's own key.
        this._added = new Set([...this._added, key]);
      },
    }));
    // A calendar's or a list's setting whose helper explains one value of a setting shows it only
    // for that value.
    const ownData =
      owner.kind === 'entry'
        ? Entities.toEntityFormData(this._entryOf(owner.key) ?? '', this._config!.entities ?? [])
        : owner.kind === 'todo_list'
          ? this._listData(owner.key)
          : undefined;
    const helper =
      ownData === undefined || Entities.showsHelper(parseFieldId(field.id).name, ownData)
        ? fieldHelper(field, ctx)
        : undefined;
    const helpId = `help-${key.replace(/[^\w-]/g, '_')}`;
    const helpOpen = this._helpOpen.has(key);
    const isSwitch = isSwitchRow(field);
    const jumped =
      this._jump?.target !== undefined &&
      'id' in this._jump.target &&
      this._jump.target.id === field.id;
    const folds =
      !isSwitch &&
      ((atDefault && (why === 'every' || why === 'added' || (taken && why !== 'stored'))) ||
        (state?.aside === true && words?.kind !== 'set-full-size'));
    // Opened on its own key: a family's members are live together, but each opens and folds alone,
    // so opening one never moves the head of another.
    const open = isSwitch || !folds || this._added.has(key) || jumped;
    const data =
      owner.kind === 'entry'
        ? Entities.toEntityFormData(this._entryOf(owner.key) ?? '', this._config!.entities ?? [])
        : owner.kind === 'todo_list'
          ? this._listData(owner.key)
          : this._formData();
    const raw =
      owner.kind === 'entry' || owner.kind === 'todo_list'
        ? data[parseFieldId(field.id).name]
        : Routing.atPath(data, field.dataPath, field.node.name);
    // Only what reads as words: an action or a list no summary words shows no value. Where nothing
    // names a value, the row says what applies (`unset.ts`).
    const worded =
      !folds || raw === undefined || raw === null || raw === ''
        ? undefined
        : (Summary.wordValue(field, raw, ctx.language, this._describe) ??
          (typeof raw === 'object' ? undefined : String(raw)));
    const value = !folds
      ? undefined
      : (worded ??
        Unset.unsetWord(
          field.id,
          (k, values) => this._string(ctx, k, values),
          (name) => this._string(ctx, name),
          this._todayTile(),
          ctx,
        ));
    const family =
      typeof appearance === 'object' && 'family' in appearance ? appearance.family : undefined;
    const head: ShownView.SettingHead = {
      id: field.id,
      label,
      lang: ctx.language,
      value,
      facts,
      actions: buttons,
      quiet,
      help: helper
        ? {
            id: helpId,
            name: t('setting.about', { label }),
            open: helpOpen,
            onToggle: () => {
              const next = new Set(this._helpOpen);
              if (helpOpen) next.delete(key);
              else next.add(key);
              this._helpOpen = next;
            },
          }
        : undefined,
      fold: folds
        ? {
            key: `fold:${key}`,
            open,
            onToggle: () =>
              open ? this._foldSetting(field, owner, family) : this._unfold(field, key),
          }
        : undefined,
    };
    return {
      head,
      // A switch's own row is its head; any other setting draws its control below the head.
      open: open && !isSwitch,
      switchRow: isSwitch,
      describedBy: helper ? helpId : undefined,
      facts: ShownView.spokenFacts(facts, quiet),
      // Folded, only what a mode of the layout has for itself, which the value beside it leaves out.
      line: ShownView.fieldLine({
        notes: this._daysNote(field, ctx),
        calendars: open ? calendars : undefined,
        modes,
        actions: [],
      }),
    };
  }

  /**
   * Whether a color's value is drawn inside its mode's control on this page, as `_renderField` and
   * `_renderEntryField` draw it, so it has no head row of its own.
   *
   * @param field - The field
   * @param owner - The card, or a calendar entry
   * @param ctx - Schema context
   * @returns Whether its mode's control holds it
   */
  private _absorbedColor(field: IndexedField, owner: PlanOwner, ctx: SchemaCtx): boolean {
    if (owner.kind === 'entry') {
      const spec = this._entryColors(ctx).specs.get(field.id);
      return spec?.mode !== undefined && field.id === spec.value;
    }
    const spec = this._cardColors(ctx).specs.get(field.id);
    return (
      spec?.mode !== undefined &&
      field.id === spec.value &&
      this._drawing?.present.has(spec.mode) === true &&
      this._drawing.shown.has(spec.mode)
    );
  }

  /**
   * Opens a setting folded to its head: added to the session's added set, so its control is drawn
   * below the head, which keeps focus. A word list's text box takes it instead, ready to type.
   *
   * @param field - The field
   * @param key - Its added-set key
   */
  private _unfold(field: IndexedField, key: string): void {
    this._added = new Set([...this._added, key]);
    if (WORD_LIST_FIELDS.has(field.id)) {
      void this.updateComplete.then(() => {
        const wrapper = this.renderRoot.querySelector<HTMLElement>(
          `.field[data-field="${CSS.escape(field.id)}"]`,
        );
        if (!wrapper) return;
        // From the head, which the press focused, into the box once Home Assistant draws it.
        wrapper.focus({ preventScroll: true });
        Focus.focusTextBoxSoon(wrapper);
      });
    }
  }

  /**
   * Folds an opened setting back to its head: its own key out of the added set, and its family's,
   * which a search may have added. Its family's other members stay as they are.
   *
   * @param field - The field
   * @param owner - The card, or a calendar entry
   * @param family - Its family, where it has one
   */
  private _foldSetting(field: IndexedField, owner: PlanOwner, family?: FamilyId): void {
    const ids = family === undefined ? [field.id] : [field.id, `family:${family}`];
    const gone = new Set(ids.map((id) => this._addedKey(id, owner)));
    this._added = new Set([...this._added].filter((each) => !gone.has(each)));
  }

  /**
   * The options a field stores where this page writes it, which its Reset deletes.
   *
   * @param field - The field
   * @param pctx - Plan context
   * @param owner - The card, or a calendar entry
   * @returns The options, space-separated
   */
  private _storedKeys(field: IndexedField, pctx: Plan.PlanCtx, owner: PlanOwner): string {
    if (owner.kind === 'entry' || owner.kind === 'todo_list') return field.configKeys.join(' ');
    return field.configKeys
      .filter((key) => Plan.storedAt(pctx.raw, { ...field, configKeys: [key] }, pctx.workspace))
      .join(' ');
  }

  /**
   * Draws the headings of a page or of a calendar entry's page from their plans: each heading's
   * title and line, and in drawing order (`Plan.fieldsInDrawOrder`) every setting under its head
   * row and every setting a gate withholds in its place, then the values stored for settings that
   * are not in use (section 5.2). A heading with none of these, and nothing else to draw, is left out.
   *
   * @param plans - The headings' plans
   * @param pctx - Plan context, the entry's on an entry page
   * @param ctx - Schema context
   * @param owner - The card, or a calendar entry
   * @param present - The fields built here
   * @param data - Form data the gates read
   * @param draw - Draws one live field
   * @param extra - What a heading draws besides its fields
   * @param other - What a page of two workspaces draws from its second
   * @returns The headings
   */
  private _renderHeadings(
    plans: ReadonlyArray<Plan.HeadingPlan>,
    pctx: Plan.PlanCtx,
    ctx: SchemaCtx,
    owner: PlanOwner,
    present: ReadonlyMap<FieldId, IndexedField>,
    data: { card: Record<string, unknown>; entry?: Record<string, unknown> },
    draw: (field: IndexedField, show: FieldShow) => unknown,
    extra: (heading: HeadingDef) => unknown,
    other?: PageRest,
  ): unknown[] {
    const t = this._t(ctx);
    // What only the page's second workspace builds is worded and stored as that one has it.
    const within = (id: FieldId): { readonly pctx: Plan.PlanCtx; readonly ctx: SchemaCtx } =>
      other?.ids.has(id) ? other : { pctx, ctx };
    // Labels resolve through `ctx.language` whichever index a field comes from.
    const known = (id: FieldId): IndexedField | undefined =>
      present.get(id) ?? within(id).pctx.universe.fields.get(id);
    const labelOf = (id: FieldId): string => {
      const field = known(id);
      return field ? fieldLabel(field, ctx.language) : id;
    };
    const ownerPrefix =
      owner.kind === 'entry' ? owner.key : owner.kind === 'todo_list' ? `list:${owner.key}` : '';
    return plans.flatMap((plan, index) => {
      const { heading } = plan;
      const when = (gate: Plan.HeadingPlan['gated'][number]['gate']): string =>
        whenText(gate, data, ctx.language, labelOf) ?? '';
      // Headings the kind of card withholds whole, the To-dos page's Sidebar and In the Calendar
      // on a card with lists alone, are one line for a run of them, naming them: "Appears once the
      // card has a calendar: Sidebar, To-dos View, In the Calendar." (spec §18.3).
      if (plan.withheld) {
        if (plans[index - 1]?.withheld) return [];
        const first = plan.gated[0];
        const names: string[] = [];
        for (let at = index; plans[at]?.withheld; at++) {
          const name = this._headingTitle(plans[at].heading, ctx);
          if (name !== undefined) names.push(name);
        }
        const line =
          names.length === 0
            ? t('gate.line_bare', { when: when(first.gate) })
            : t('gate.line', { when: when(first.gate), names: names.join(', ') });
        return [
          keyed(
            `${ownerPrefix}:${heading.key}:withheld`,
            html`<section class="page-group withheld-group" data-heading=${heading.key ?? ''}>
              ${ShownView.gatedRow(first.id, line)}
            </section>`,
          ),
        ];
      }
      const title = this._headingTitle(heading, ctx);
      const more = extra(heading);
      // A chip a gate withholds says why on itself ("Needs Time"), so no gate line names it; nor
      // does one name a chip's qualifier line, which goes and comes with its chip.
      const isChip = (id: FieldId): boolean => {
        const appearance = Plan.appearanceOf(id);
        return (
          typeof appearance === 'object' && ('chips' in appearance || 'qualifies' in appearance)
        );
      };
      // But the toolbar's controls a card with lists alone withholds are not drawn at all, so a
      // gate line names them, as it names any setting: they wait on a calendar (spec §18.4).
      const namedChip = (each: Plan.HeadingPlan['gated'][number]): boolean => {
        const appearance = Plan.appearanceOf(each.id);
        return (
          each.gate === CALENDAR_GATE && typeof appearance === 'object' && 'chips' in appearance
        );
      };
      // Every setting in drawing order, the registry's but on Month's pages (Plan.fieldsInDrawOrder):
      // the chips of one kind together where the first of them is placed, with their qualifier
      // lines, Start Date as its radio group, every other setting under its head row, and a setting
      // a gate withholds in its place, saying when it appears.
      const order = new Map(
        Plan.fieldsInDrawOrder(heading, pctx.workspace, present).map(([id], at) => [id, at]),
      );
      const grouped = new Set<string>();
      type Item =
        | { readonly at: number; readonly drawn: unknown }
        | { readonly at: number; readonly gated: FieldId; readonly clause: string };
      const items: Item[] = [];
      for (const { id, appearance, why, copy } of plan.live) {
        const at = order.get(id) ?? 0;
        // A qualifier line is drawn by its chips, under them.
        if (typeof appearance === 'object' && 'qualifies' in appearance) continue;
        if (typeof appearance === 'object' && 'chips' in appearance) {
          if (grouped.has(appearance.chips)) continue;
          grouped.add(appearance.chips);
          items.push({
            at,
            drawn: keyed(
              `chips:${appearance.chips}`,
              this._renderChips(appearance.chips, heading, pctx, ctx),
            ),
          });
          continue;
        }
        const field = present.get(id);
        if (field === undefined) continue;
        if (appearance === 'segmented') {
          const segmented = this._renderSegmented(field, appearance, pctx, ctx, heading.key);
          items.push({
            at,
            // A copy says so in the tree, for what walks every page and meets it twice.
            drawn: keyed(`:${id}`, copy ? html`<div data-copy>${segmented}</div>` : segmented),
          });
          continue;
        }
        // A color's value is drawn inside its mode's control where the page draws both: no head.
        if (this._absorbedColor(field, owner, ctx)) continue;
        const show = this._fieldShow(
          field,
          appearance,
          within(id).pctx,
          within(id).ctx,
          owner,
          heading.key,
          why,
          heading.namesDayList === true,
        );
        const head = show.head!;
        items.push({
          at,
          drawn: keyed(
            `${ownerPrefix}:${id}`,
            html`<div
              class="setting${show.open ? ' open' : ''}"
              data-setting=${id}
              ?data-copy=${copy === true}
            >
              ${ShownView.settingHead(
                show.switchRow
                  ? { ...head, control: draw(field, { ...show, line: nothing }) }
                  : head,
              )}
              ${show.open ? draw(field, show) : show.line}
              ${
                head.help
                  ? ShownView.settingHelp(head.help.id, fieldHelper(field, ctx)!, head.help.open)
                  : nothing
              }
            </div>`,
          ),
        });
      }
      // A whole-card setting this topic names, by a row that opens it at home. One a withheld
      // heading handed on to this one comes after its own settings.
      for (const { id, off } of plan.references) {
        const field = off ? known(id) : present.get(id);
        if (field === undefined) continue;
        items.push({
          at: order.get(id) ?? order.size,
          drawn: keyed(
            `${ownerPrefix}:${id}:reference`,
            this._renderReference(field, ctx, off, heading.referenceLabelKeys?.[id]),
          ),
        });
      }
      // The layouts holding the setting a whole-card one goes with, after it.
      const links = heading.layoutLinks;
      const linked = links === undefined ? nothing : this._renderLayoutLinks(links, ctx);
      if (links !== undefined && linked !== nothing) {
        items.push({ at: (order.get(links.after) ?? 0) + 0.5, drawn: linked });
      }
      // The conditions a setting drawn in place already says it waits on.
      const said = new Set<string>();
      for (const each of plan.gated) {
        if (isChip(each.id) && !namedChip(each)) continue;
        const clause = when(each.gate);
        said.add(clause);
        items.push({ at: order.get(each.id) ?? 0, gated: each.id, clause });
      }
      items.sort((a, b) => a.at - b.at);
      const off = this._offCard(
        plan,
        items.every((item) => 'gated' in item) && more === nothing,
        owner,
        pctx,
        ctx,
        labelOf,
        isChip,
      );
      const live: unknown[] = [];
      for (let at = 0; at < items.length; at++) {
        const item = items[at];
        if (!('gated' in item)) {
          live.push(item.drawn);
          continue;
        }
        // Settings in a row waiting on the same condition share one line.
        const run = [item.gated];
        while (at + 1 < items.length) {
          const next = items[at + 1];
          if (!('gated' in next) || next.clause !== item.clause) break;
          run.push(next.gated);
          at++;
        }
        live.push(
          keyed(
            `${ownerPrefix}:${run[0]}:gated`,
            run.length === 1
              ? ShownView.gatedRow(
                  run[0],
                  t('gate.line_bare', { when: item.clause }),
                  labelOf(run[0]),
                )
              : ShownView.gatedRow(
                  run[0],
                  t('gate.line', { when: item.clause, names: run.map(labelOf).join(', ') }),
                ),
          ),
        );
      }
      const ofView = heading.helperKeyByView?.[ctx.view];
      const helperKey =
        ofView !== undefined && Modes.saysOf(ofView, ctx.place) ? ofView : heading.helperKey;
      const helper = helperKey === undefined ? undefined : this._string(ctx, helperKey);
      const crossLink =
        this._crossLink(heading, ctx) ??
        this._pointer(heading, owner, ctx, labelOf) ??
        this._fullSizeLink(heading, ctx);
      // One line per condition the stored values of settings not in use wait on.
      const byWhen = new Map<string, { names: string[]; held: number }>();
      for (const each of plan.inactive) {
        if (each.gate.kind !== 'gate' || isChip(each.id)) continue;
        const clause = when(each.gate);
        const line = byWhen.get(clause) ?? { names: [], held: 0 };
        line.held += 1;
        byWhen.set(clause, line);
      }
      const gateLines = [...byWhen]
        // A condition a setting in place already names needs no line of its own.
        .filter(([clause, line]) => line.names.length > 0 || !said.has(clause))
        .map(([clause, line]) =>
          line.names.length > 0
            ? t('gate.line', { when: clause, names: line.names.join(', ') })
            : t('gate.line_bare', { when: clause }),
        );
      const inactive = plan.inactive.flatMap((each) => {
        const field = known(each.id);
        if (field === undefined) return [];
        const label = fieldLabel(field, ctx.language);
        // A dropdown's value in this language's words: the universe in it holds its options.
        const worded =
          universeIndex(ctx.language, within(each.id).pctx.workspace).fields.get(each.id) ?? field;
        const value = this._wordOf(
          worded,
          ctx,
        )(
          owner.kind === 'entry' || owner.kind === 'todo_list'
            ? data.entry?.[parseFieldId(field.id).name]
            : Routing.atPath(
                each.source !== 'all-layouts'
                  ? data.card
                  : Routing.workspaceFormData(this._config!, 'shared', this._pending),
                field.dataPath,
                field.node.name,
              ),
        );
        const top = each.source !== 'here';
        // A value stored blank has no words to put in brackets.
        const bare = value.trim() === '';
        const template =
          each.source === 'here'
            ? bare
              ? t('inactive.line_bare')
              : t('inactive.line')
            : each.source === 'agenda'
              ? bare
                ? t('inactive.line_agenda_bare')
                : t('inactive.line_agenda')
              : bare
                ? t('inactive.line_top_bare')
                : t('inactive.line_top');
        return [
          {
            text: interpolate(template, { label, value }),
            // A value from Layout Defaults is reset on its page, one from all of Agenda on Stored
            // Settings; a reset here cannot reach either, so
            // the line carries no button and is itself where a search lands.
            focus: top ? `inactive:${field.id}` : undefined,
            button: top
              ? undefined
              : {
                  label: t('reset.reset'),
                  name: t('value_source.reset', { option: label }),
                  focus: `reset:${field.id}`,
                  kind: 'reset' as const,
                  resetKeys: this._storedKeys(field, pctx, owner),
                  onPress: () => this._resetField(field, owner, 'reset', label, heading.key),
                },
          },
        ];
      });
      if (off !== undefined) {
        return [
          PageView.headingBlock({
            title,
            key: heading.key,
            crossLink,
            off: { state: off.state, actions: off.actions.map(ShownView.lineButton) },
            body: html`${off.summary ? html`<p class="hint gate-summary">${off.summary}</p>` : nothing}
            ${ShownView.gateLines([], inactive)}`,
          }),
        ];
      }
      if (live.length === 0 && gateLines.length === 0 && inactive.length === 0) {
        if (more === nothing) return [];
      }
      const family = this._liveFamily(plan);
      return [
        PageView.headingBlock({
          title,
          key: heading.key,
          helper,
          crossLink,
          action:
            family === undefined
              ? undefined
              : ShownView.lineButton({
                  label: t('reset.reset'),
                  name: t('reset.named', {
                    label: this._string(ctx, FAMILIES[family].titleKey),
                  }),
                  focus: `remove-family:${family}`,
                  kind: 'reset',
                  onPress: () => this._removeFamily(family, owner, ctx, heading.key),
                }),
          // Split This Calendar opens Which Events; every other extra follows
          // its heading's fields.
          body: heading.extras?.includes('split')
            ? html`${more} ${live} ${ShownView.gateLines(gateLines, inactive)}`
            : html`${live} ${more} ${ShownView.gateLines(gateLines, inactive)}`,
        }),
      ];
    });
  }

  /**
   * A heading that holds nothing to edit while the part it belongs to is off, or before a weather
   * entity is chosen (backlog item 307): what its heading says in place of its gate lines, Off
   * with Turn On, or No Entity with Choose Weather Entity, and the one line naming what it holds.
   * Turn On writes what the part's chip writes, in the scope shown, as one undo step.
   *
   * @param plan - The heading's plan
   * @param empty - Whether it draws no setting and nothing else of its own
   * @param owner - Whose page
   * @param pctx - Plan context
   * @param ctx - Schema context
   * @param labelOf - A setting's label
   * @param isChip - Whether a setting is drawn as a chip
   * @returns What it shows, or `undefined` where it holds something to edit or waits on anything
   * else
   */
  private _offCard(
    plan: Plan.HeadingPlan,
    empty: boolean,
    owner: PlanOwner,
    pctx: Plan.PlanCtx,
    ctx: SchemaCtx,
    labelOf: (id: FieldId) => string,
    isChip: (id: FieldId) => boolean,
  ): { state: string; actions: ShownView.LineButton[]; summary: string } | undefined {
    if (!empty || owner.kind !== 'card') return undefined;
    const present = this._drawing!.present;
    const waits = [
      ...plan.gated,
      ...plan.inactive.filter((each) => each.gate.kind === 'gate'),
    ].filter((each) => !isChip(each.id));
    if (waits.length === 0) return undefined;
    const opens = new Map<FieldId, unknown>();
    for (const { unmet } of waits) {
      const part = unmet.field in Chips.CHIP_LABELS && Chips.inScope(unmet.field, pctx.workspace);
      if (!(part || unmet.field === WEATHER_ENTITY) || !present.has(unmet.field)) return undefined;
      opens.set(unmet.field, unmet.opens);
    }
    const weather = opens.has(WEATHER_ENTITY);
    if (weather && opens.size > 1) return undefined;
    const t = this._t(ctx);
    const title = this._headingTitle(plan.heading, ctx) ?? '';
    const key = plan.heading.key;
    const partOf = (id: FieldId): string => this._string(ctx, Chips.CHIP_LABELS[id]);
    const actions = [...opens].map(([id, value]): ShownView.LineButton => {
      if (weather) {
        const label = labelOf(id);
        return {
          label: t('gate.choose', { label }),
          name: t('gate.choose_named', { label, heading: title }),
          focus: `choose:${key}`,
          kind: 'go-up',
          onPress: () => this._land({ kind: 'field', id }, label, []),
        };
      }
      const part = partOf(id);
      return {
        label: opens.size === 1 ? t('gate.turn_on') : t('gate.turn_on_part', { part }),
        name: t('gate.turn_on_part', { part }),
        focus: `turn-on:${id}`,
        kind: 'turn-on',
        onPress: () => {
          this._commit(
            t('history.change', { setting: labelOf(id) }),
            undefined,
            () => this._writeFieldValue(WriteFrames.CARD_OWNER, id, value),
            `field:${id}`,
          );
          // The button leaves with the card's Off: focus goes to its heading.
          this._focusSoon([`.page-group[data-heading="${CSS.escape(key ?? '')}"] .heading`]);
        },
      };
    });
    // A card waiting on one part drops that part's word where a name starts with it: "Location
    // Font Size" reads "Font Size" under Location. Never where it ends one: there the word is what
    // a preposition or a case ending before it governs, and Norwegian "Linjegrense for sted" would
    // read "Linjegrense for". A name with the word anywhere else stays whole.
    const only = !weather && opens.size === 1 ? partOf([...opens.keys()][0]) : undefined;
    const shorten = (name: string): string => {
      if (only === undefined || name.length <= only.length + 1) return name;
      const lower = name.toLocaleLowerCase(ctx.language);
      const word = only.toLocaleLowerCase(ctx.language);
      return lower.startsWith(`${word} `) ? name.slice(word.length + 1) : name;
    };
    const names = plan.gated.filter((each) => !isChip(each.id)).map((each) => labelOf(each.id));
    return {
      state: weather ? t('gate.no_entity') : t('summary.off'),
      actions,
      summary: names.map(shorten).join(Summary.SUMMARY_SEPARATOR),
    };
  }

  /**
   * The family a heading shows a stored value of, which its Reset resets in one step.
   *
   * @param plan - The heading's plan
   * @returns The family, or `undefined`
   */
  private _liveFamily(plan: Plan.HeadingPlan): FamilyId | undefined {
    for (const { appearance, why } of plan.live) {
      if (typeof appearance === 'object' && 'family' in appearance) {
        if (why === 'stored') return appearance.family;
      }
    }
    return undefined;
  }

  /** The card's color specs for a context (`colors.ts` › `cardColorFields`). */
  private _cardColors = Helpers.memoizeLast(Colors.cardColorFields);

  /** An entry's color specs for a context (`colors.ts` › `entryColorFields`). */
  private _entryColors = Helpers.memoizeLast(Colors.entryColorFields);

  /** The card's form data with nothing stored, for what a color field falls back to. */
  private _defaultData = Helpers.memoizeLast((workspace: Workspace.EditorWorkspace) =>
    Routing.workspaceFormData({ ...Config.DEFAULT_CONFIG } as Types.Config, workspace),
  );

  /**
   * Home Assistant's own name for a theme color, from its color picker's strings.
   *
   * @param token - A theme color token, `deep-purple`
   * @returns The name, or undefined where it has none
   */
  private _haColorName = (token: string): string | undefined => {
    const key = `${Colors.HA_COLOR_NAME_PREFIX}${token}`;
    const name = this.hass?.localize?.(key);
    return typeof name === 'string' && name !== '' && name !== key ? name : undefined;
  };

  /**
   * A card color field: its wrapper, the one place focus lands on it, and the composed control.
   *
   * @param field - The field drawn: the mode a control absorbs, else the color itself
   * @param spec - Its spec
   * @param colors - The card's color fields
   * @param ctx - Schema context
   * @returns The field
   */
  private _renderColorField(
    field: IndexedField,
    spec: Colors.ColorSpec,
    colors: Colors.ColorFields,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const valueField = colors.fields.get(spec.value)!;
    const workspace = ctx.workspace ?? ctx.view;
    const configKey = valueField.configKeys[0] ?? valueField.node.name;
    const block =
      valueField.dataPath.length === 0 ? Routing.destination(configKey, workspace) : undefined;
    // A layout group's color is the layout's own, stored under its block: `list.weather.date`.
    const nested = Workspace.LAYOUT_GROUPS.has(valueField.dataPath[0] ?? '')
      ? Workspace.storedPath(valueField.dataPath, workspace)
      : undefined;
    // Named for the mode it absorbs, as the page draws it, wherever it is drawn.
    const name = fieldLabel(colors.fields.get(spec.mode ?? field.id) ?? field, ctx.language);
    const wrapper = html`<div
      class="field color-field"
      data-field=${field.id}
      tabindex="-1"
      role="group"
      aria-label=${groupName(name, show)}
      aria-describedby=${describedBy(show)}
    >
      ${this._renderColor({
        owner: WriteFrames.CARD_OWNER,
        spec,
        ctx,
        name,
        valueField,
        // The scope's data, which Stored Settings draws a line's field in whatever the scope.
        data: this._dataIn(workspace, ctx.edited),
        fallback: Routing.atPath(
          this._defaultData(workspace),
          valueField.dataPath,
          valueField.node.name,
        ),
        stored: Routing.atPath(
          this._seen(ctx.edited).raw,
          nested ?? [...(block === undefined ? [] : [block]), ...valueField.dataPath],
          valueField.node.name,
        ),
        destination: `${block ?? nested?.[0] ?? ''}${ctx.place ? `/${ctx.place.mode}` : ''}`,
        anchor: field.id,
        focusKey: `field:${field.id}`,
        // Behind its head's ⓘ where it has one, so it is never shown twice.
        helper:
          show?.describedBy === undefined
            ? (fieldHelper(valueField, ctx) ?? fieldHelper(field, ctx))
            : undefined,
        words: show?.words,
      })}
      ${show?.line ?? nothing}
    </div>`;
    const jump = this._jump;
    return jump?.target.kind === 'field' && jump.target.id === field.id
      ? this._jumpTo(ctx, wrapper)
      : wrapper;
  }

  /**
   * An entry's color control, as its page draws it (`_renderEntryField`), writing to that entry
   * alone.
   *
   * @param key - The entry's key
   * @param id - The color field, or the mode it absorbs (`calendar:accent_color`)
   * @param ctx - Schema context
   * @param words - Its state words
   * @param withHelper - Whether it draws its helper, which a head row's ⓘ otherwise holds
   * @returns The control; nothing for an entry that has left, or a field that is no color
   */
  private _renderEntryColor(
    key: number,
    id: FieldId,
    ctx: SchemaCtx,
    words?: string,
    withHelper = true,
  ): TemplateResult | typeof nothing {
    const entry = this._entryOf(key);
    const colors = this._entryColors(ctx);
    const spec = colors.specs.get(id);
    if (entry === undefined || spec === undefined) return nothing;
    const owner: WriteFrames.WriteOwner = { kind: 'entry', key };
    const anchor = spec.mode ?? spec.value;
    const valueField = colors.fields.get(spec.value)!;
    const entityId = Synthetic.entityIdOf(entry);
    return this._renderColor({
      owner,
      spec,
      ctx,
      name: fieldLabel(colors.fields.get(anchor)!, ctx.language),
      words,
      valueField,
      data: WriteFrames.projectionFor(owner, this._writeState(), ctx.workspace ?? ctx.view) ?? {},
      stored: Entities.asEntityConfig(entry)[valueField.node.name as keyof Types.EntityConfig],
      destination: String(key),
      anchor,
      // Undo focuses the field's wrapper on the entry's page, as its other fields'.
      focusKey: `field:${id}`,
      helper: withHelper
        ? (fieldHelper(valueField, ctx) ?? fieldHelper(colors.fields.get(anchor)!, ctx))
        : undefined,
      entity: { id: entityId, name: Entities.entityDisplayName(entityId, this.hass) },
      ...this._entryColorContext(key, entityId),
    });
  }

  /** The color and name an entry without its own color takes from its profile. */
  private _entryColorContext(
    key: number,
    entityId: string,
    colorConfig?: Readonly<Record<string, unknown>>,
  ): Pick<ColorArgs, 'inherited' | 'follows'> {
    const profile = Profiles.ownerOfEntry(
      this._config as unknown as Record<string, unknown>,
      this._entryKeysFor((this._config?.entities ?? []).length).indexOf(key),
    );
    return profile === undefined
      ? {}
      : {
          inherited: this._profileColor(profile, entityId, colorConfig),
          follows: this._profileName(profile),
        };
  }

  /**
   * A profile's color as the editor paints it, where the profile has one.
   *
   * @param profile - The profile
   * @returns The color, or undefined
   */
  private _profileColorOf(profile: Types.Profile | undefined, from?: string): string | undefined {
    return profile === undefined ? undefined : this._profileColor(profile, from);
  }

  /**
   * The composed color control for any owner. Every row and swatch writes
   * through `_writeFieldValue` for the owner, one undo step each; Custom's text is written only
   * once it is a color the card can draw, and held as a draft until then.
   *
   * @param c - What the control is drawn for
   * @returns The control
   */
  private _renderColor(c: ColorArgs): TemplateResult {
    const { spec, ctx } = c;
    const language = ctx.language;
    const haName = this._haColorName;
    const t: Translate = (key, values) => this._string(ctx, key, values);
    const value = Routing.atPath(c.data, c.valueField.dataPath, c.valueField.node.name);
    const text = typeof value === 'string' ? value : '';
    const key = this._colorKey(c);
    const open = this._openColor === key;
    const ink = Colors.acceptsTemplate(spec, text) ? this._calendarColor(text) : text;
    const draftKey = Colors.draftKey(c.owner, spec.value, c.destination);
    const choice = Colors.choiceOf(value, spec, c.fallback);
    const storedInvalid = choice.kind === 'custom' && !Colors.validColor(text, spec);
    const custom = this._colorCustom(c, draftKey, text, choice, ink, open);
    const cardAccent = EntityColors.isEntityColorSentinel(this._config!.accent_color)
      ? 'var(--primary-color)'
      : (this._config!.accent_color ?? Config.DEFAULT_CONFIG.accent_color);
    let registry: string | undefined;
    if (c.entity !== undefined) {
      this._registryWanted = true;
      registry = EntityColors.entityColors().get(c.entity.id);
    }
    const paint = (source: Colors.ColorSource): string =>
      source === 'default' || source === 'automatic'
        ? typeof c.fallback === 'string' && c.fallback !== ''
          ? c.fallback
          : 'transparent'
        : source === 'row-text'
          ? 'var(--primary-text-color)'
          : source === 'follow-ha'
            ? (registry ??
              (spec.inheritedSource !== undefined ? c.inherited : undefined) ??
              cardAccent)
            : (c.inherited ?? cardAccent);
    const describe = (source: Colors.ColorSource): string | undefined => {
      if (source === 'default' || source === 'automatic') {
        return typeof c.fallback === 'string' && c.fallback !== ''
          ? Colors.describeColor(c.fallback, spec, language, { haName })
          : undefined;
      }
      if (source === 'follow-card') {
        // Following its profile, it names the profile's color; else the card's accent.
        return (c.follows !== undefined || spec.inheritedSource !== undefined) &&
          c.inherited !== undefined
          ? Colors.describeColor(c.inherited, spec, language, { haName })
          : t('color.follow_card.description', {
              value: Colors.describeColor(c.inherited ?? cardAccent, spec, language, { haName }),
            });
      }
      if (source !== 'follow-ha') return undefined;
      if (c.entity === undefined) return t('color.follow_ha.card');
      if (registry === undefined && spec.inheritedSource !== undefined)
        return t(spec.inheritedSource);
      return registry === undefined
        ? t('color.follow_ha.none', { name: c.entity.name })
        : t('color.follow_ha.found', {
            name: c.entity.name,
            value: Colors.describeColor(registry, spec, language, { haName }),
          });
    };
    // A calendar's or a list's own color, unset, follows its profile: "Same as Anna" (DESIGN A28).
    const label = (source: Colors.ColorSource): string =>
      c.follows !== undefined && (source === 'follow-card' || source === 'automatic')
        ? t('value.same_as', { label: c.follows })
        : Colors.sourceLabel(source, spec, language);
    // A to-do list's Automatic names the color the card picks for it: "Automatic · Purple".
    const automatic = choice.kind === 'source' && choice.source === 'automatic';
    const valueWords =
      automatic && c.follows === undefined && describe('automatic') !== undefined
        ? t('color.automatic_named', { color: describe('automatic')! })
        : choice.kind === 'source'
          ? label(choice.source)
          : Colors.describeColor(value, spec, language, { haName });
    const pick = (write: ColorWrite): void => {
      const drafts = new Map(this._colorDrafts);
      drafts.delete(draftKey);
      this._colorDrafts = drafts;
      this._writeColor(c, write);
    };
    const remove =
      c.entity !== undefined &&
      spec.hideRemove !== true &&
      c.stored !== undefined &&
      c.stored !== null &&
      c.stored !== ''
        ? {
            label: t('color.remove', { name: c.entity.name, setting: c.name }),
            onRemove: () => pick(spec.sources[0].write),
          }
        : undefined;
    return ColorView.colorControl({
      id: `color:${key}`,
      focusKey: `color:${key}`,
      name: c.name,
      value: valueWords,
      accessibleName:
        c.words === undefined
          ? t('color.named', { setting: c.name, value: valueWords })
          : t('color.named_state', {
              setting: c.name,
              value: valueWords,
              state: c.words,
            }),
      words: c.words,
      color: storedInvalid ? undefined : choice.kind === 'source' ? paint(choice.source) : ink,
      open,
      onToggle: () => {
        this._openColor = open ? undefined : key;
      },
      remove,
      helper: c.helper,
      rows: spec.sources.map(({ source, write }) => ({
        key: source,
        label: label(source),
        description: describe(source),
        checked: !custom.custom.checked && choice.kind === 'source' && choice.source === source,
        color: source === 'follow-ha' ? undefined : paint(source),
        onPick: () => pick(write),
      })),
      swatchesLabel: t('color.swatches'),
      swatches: Colors.SWATCH_TOKENS.map((token) => ({
        token,
        name: Colors.swatchName(token, language, haName),
        color: Colors.swatchValue(token),
        checked: !custom.custom.checked && choice.kind === 'swatch' && choice.token === token,
        onPick: () => pick({ ...spec.custom, [spec.value]: Colors.swatchValue(token) }),
      })),
      // A color of the user's own stored here draws as a swatch of its own (DESIGN A28), which,
      // like the plus standing for one, opens the browser's color picker.
      customSwatch: !open
        ? undefined
        : (() => {
            const own = choice.kind === 'custom' && !storedInvalid && text.trim() !== '';
            const shown = own ? ink : undefined;
            return {
              name: own
                ? t('color.custom_swatch_named', {
                    color: Colors.describeColor(value, spec, language, { haName }),
                  })
                : t('color.custom_swatch'),
              ...(shown !== undefined && shown !== '' && { color: shown }),
              checked: own,
              hex: this._pickerHex(
                shown ?? (choice.kind === 'source' ? paint(choice.source) : ink),
              ),
              onPick: (hex: string) => pick({ ...spec.custom, [spec.value]: hex }),
            };
          })(),
      ...custom,
      yaml: {
        line:
          c.stored === undefined || c.stored === null
            ? undefined
            : `${c.valueField.node.name}: ${String(c.stored)}`,
        none: t('color.yaml_none'),
      },
    });
  }

  /** The same Custom choice, draft and field for a full control or a profile palette. */
  private _colorCustom(
    c: ColorArgs,
    draftKey: string,
    text: string,
    choice: Colors.ColorChoice,
    ink: string | undefined,
    open: boolean,
  ): Pick<ColorView.ColorControlView, 'custom' | 'field'> {
    const t: Translate = (key, values) => this._string(c.ctx, key, values);
    const draft = this._colorDrafts.get(draftKey);
    const chosen = choice.kind === 'custom' || (draft !== undefined && !draft.collapsed);
    const typing = draft?.text !== undefined;
    const invalid = typing || (choice.kind === 'custom' && !Colors.validColor(text, c.spec));
    return {
      custom: {
        label: t('color.custom'),
        description: t('color.custom.description'),
        checked: chosen,
        onPick: () => {
          if (draft === undefined || draft.collapsed) {
            this._colorDrafts = new Map(this._colorDrafts).set(
              draftKey,
              draft?.text === undefined ? {} : { text: draft.text },
            );
          }
        },
      },
      field:
        open && chosen && !draft?.collapsed
          ? {
              form: this._renderColorText(
                c,
                draftKey,
                draft?.text ?? text,
                t('color.custom_field', { setting: c.name }),
              ),
              color: invalid || text === '' ? undefined : ink,
              invalid: invalid ? t('color.invalid') : undefined,
              kept: typing ? t('color.kept') : undefined,
            }
          : undefined,
    };
  }

  /**
   * Custom's text field: the value field in a form of its own, showing a draft over the stored
   * value, its changes taken by the control (`_colorTyped`) rather than written as typed.
   *
   * @param c - What the control is drawn for
   * @param draftKey - Where its draft is kept
   * @param shown - The text it shows
   * @param label - Its label, "Custom Accent Color"
   * @returns The field
   */
  private _renderColorText(
    c: ColorArgs,
    draftKey: string,
    shown: string,
    label: string,
  ): TemplateResult {
    const slot = `color.${draftKey}`;
    const schema = this._intern(`${slot}.schema`, c.valueField.lifted);
    const data = this._intern(`${slot}.data`, WriteFrames.withValue({}, c.valueField, shown));
    const [hass, feed] = this._feed(schema, c.ctx.language);
    const card = c.owner.kind === 'card';
    const error = Colors.acceptsTemplate(c.spec, shown)
      ? TemplateValues.valueOf(shown, this.hass)?.error
      : undefined;
    // Keyed by where its value is stored: a form reused for another scope would hand its pending
    // events, and the draft they make, to that scope.
    return html`<div class="color-text-field">
      ${keyed(
        draftKey,
        html`<ha-form
          class=${
            c.formClass ??
            (card ? 'field-form' : c.write !== undefined ? 'split-form' : 'entity-form')
          }
          data-hass=${feed}
          .hass=${hass}
          .error=${this._templateError(slot, c.valueField, error)}
          .data=${data}
          .schema=${schema}
          .computeLabel=${this._keep(`${slot}.label`, label, () => () => label)}
          .localizeValue=${this._localizeValue}
          @value-changed=${(event: CustomEvent) => this._colorTyped(c, draftKey, event)}
        ></ha-form>`,
      )}
    </div>`;
  }

  /**
   * Which control a color control is, by owner and the field it is drawn for.
   *
   * @param c - What the control is drawn for
   * @returns The key, `card|events:accent_color_mode`
   */
  private _colorKey(c: ColorArgs): string {
    return `${c.owner.kind === 'card' ? 'card' : `${c.owner.kind}:${c.owner.key}`}|${c.anchor}`;
  }

  /**
   * The key of the color control a field is drawn as, for an owner, as `_colorKey` names it.
   *
   * @param owner - The card, or an entry
   * @param id - The field drawn
   * @param ctx - Schema context
   * @returns The key; undefined for a field that is no color
   */
  private _colorKeyOf(
    owner: WriteFrames.WriteOwner,
    id: FieldId,
    ctx: SchemaCtx,
  ): string | undefined {
    if (owner.kind === 'card') {
      return this._cardColors(ctx).specs.has(id) ? `card|${id}` : undefined;
    }
    if (owner.kind === 'todo_list') {
      return Colors.todoListColorSpec(id) === undefined
        ? undefined
        : `todo_list:${owner.key}|${id}`;
    }
    const spec = this._entryColors(ctx).specs.get(id);
    return spec === undefined ? undefined : `${owner.kind}:${owner.key}|${spec.mode ?? spec.value}`;
  }

  /**
   * Writes a color control's choice for its owner, one undo step: a source's values, or for
   * `reset` the color taken off (an absorbed mode set to its custom value first, so its value
   * field is drawn to clear). Fields are written in the order given, a mode before its value.
   *
   * @param c - What the control is drawn for
   * @param write - What to write
   * @param coalesceKey - The typing a write joins, for Custom's text
   */
  private _writeColor(c: ColorArgs, write: ColorWrite, coalesceKey?: string): void {
    if (c.write !== undefined) {
      c.write(write, coalesceKey);
      return;
    }
    const { spec, ctx } = c;
    const steps: ReadonlyArray<readonly [FieldId, unknown]> =
      write === 'reset'
        ? [
            ...(spec.mode === undefined ? [] : [[spec.mode, spec.custom[spec.mode]] as const]),
            [spec.value, undefined] as const,
          ]
        : Object.entries(write);
    const label =
      c.entity === undefined
        ? this._string(ctx, 'history.change', { setting: c.name })
        : this._string(ctx, 'history.change_for', {
            setting: c.name,
            name: c.entity.name,
          });
    this._commit(
      label,
      coalesceKey,
      () => {
        for (const [id, value] of steps) {
          this._writeFieldValue(c.owner, id, value, ctx.workspace ?? ctx.view, ctx.edited ?? null);
        }
      },
      c.focusKey,
    );
  }

  /**
   * Custom's text: written the moment it is a color the card can draw, coalesced like any typing;
   * until then held as a draft, and the last color written stays in the configuration.
   *
   * @param c - What the control is drawn for
   * @param draftKey - Where its draft is kept
   * @param event - The text field's `value-changed`
   */
  private _colorTyped(c: ColorArgs, draftKey: string, event: CustomEvent): void {
    event.stopPropagation();
    const incoming = event.detail?.value as Record<string, unknown> | undefined;
    if (!incoming) return;
    const typed = Routing.atPath(incoming, c.valueField.dataPath, c.valueField.node.name);
    const text = typeof typed === 'string' ? typed : '';
    const drafts = new Map(this._colorDrafts);
    if (!Colors.validColor(text, c.spec)) {
      this._colorDrafts = drafts.set(draftKey, { text });
      return;
    }
    this._colorDrafts = drafts.set(draftKey, {});
    // A word the card honors here is written as its row writes it, exactly as the card reads it.
    const choice = Colors.choiceOf(text.trim(), c.spec);
    const row =
      choice.kind === 'source' && choice.source !== 'default'
        ? c.spec.sources.find(({ source }) => source === choice.source)?.write
        : undefined;
    this._writeColor(
      c,
      row ?? { ...c.spec.custom, [c.spec.value]: text },
      `${c.focusKey}|${draftKey}`,
    );
  }

  /**
   * Resets a field's line where this page writes it, through `reset.ts`, as one undo step. Reset
   * keeps the control and focuses its wrapper; Remove also takes the field from the added set,
   * so it goes back to its Add row, which takes focus, else its heading does.
   *
   * @param field - The field
   * @param owner - The card, or a calendar entry
   * @param action - Reset or Remove
   * @param label - The field's label, which names the step
   * @param heading - The heading's key
   */
  private _resetField(
    field: IndexedField,
    owner: PlanOwner,
    action: 'reset' | 'remove',
    label: string,
    heading?: string,
  ): void {
    const ctx = this._ctx;
    // A list's member leaves its entry as it is stored, whatever it holds: a name or a color
    // cleared, Show on Calendar Days back on.
    const target: Reset.ResetTarget =
      owner.kind === 'todo_list'
        ? { kind: 'todo_list', key: owner.key, members: field.configKeys }
        : owner.kind === 'entry'
          ? { kind: 'entry', key: owner.key, keys: field.configKeys }
          : { kind: 'field', field, workspace: ctx.workspace ?? ctx.view };
    const surface = AGENDA_STARTS[field.id];
    this._commit(
      this._string(ctx, 'history.reset', { setting: label }),
      undefined,
      () =>
        this._asOneSend(() => {
          const columns = surface && this._columnsWrite(surface);
          this._applyReset(target, [this._addedKey(field.id, owner)]);
          if (surface && columns) this._writeColumns(field.id, surface, columns);
          if (surface) this._forgetColumns(surface);
        }),
      `field:${field.id}`,
    );
    if (action === 'remove') {
      this._say(this._string(ctx, 'announce.removed_setting', { label }));
    }
    this._focusAfterReset(field.id, heading);
  }

  /**
   * Resets a group of chips: every one stored in the scope, in one step.
   *
   * @param fields - The chips' fields
   * @param action - The button's words, which name the step: "Reset Parts"
   * @param first - The group's first chip, which takes focus
   * @param heading - The heading's key
   */
  private _resetChips(
    fields: ReadonlyArray<IndexedField>,
    action: string,
    first: FieldId | undefined,
    heading?: string,
  ): void {
    const ctx = this._ctx;
    const workspace = ctx.workspace ?? ctx.view;
    this._commit(action, undefined, () =>
      this._applyReset(
        fields.map((field) => ({ kind: 'field', field, workspace })),
        fields.map((field) => this._addedKey(field.id, CARD)),
      ),
    );
    this._focusAfterReset(first, heading);
  }

  /**
   * Resets a family a page shows a stored value of: every member's line here, in one step. Its
   * members stay drawn, at their defaults.
   *
   * @param family - The family
   * @param owner - The card, or a calendar entry
   * @param ctx - Schema context
   * @param heading - The heading's key
   */
  private _removeFamily(
    family: FamilyId,
    owner: PlanOwner,
    ctx: SchemaCtx,
    heading?: string,
  ): void {
    const name = this._string(ctx, FAMILIES[family].titleKey);
    const target: Reset.ResetTarget =
      owner.kind === 'entry'
        ? { kind: 'entry-family', key: owner.key, family }
        : { kind: 'family', family, workspace: ctx.workspace ?? ctx.view };
    this._commit(this._string(ctx, 'history.reset', { setting: name }), undefined, () =>
      this._applyReset(target, []),
    );
    // The family stays on its page, now at its defaults.
    this._say(this._string(ctx, 'reset.named', { label: name }));
    this._focusAfterReset(undefined, heading);
  }

  /**
   * Applies a reset to everything the editor holds about the configuration, together, and
   * reports it: the YAML, the authored root keys and the held text, as `reset.ts` hands them back, and the added set without what the reset retires.
   *
   * @param target - What to reset, or several targets reset together
   * @param retire - Added-set keys to retire besides the reset's own
   * @param edited - What it resets in: one mode, or all of Agenda, `null` for neither; the open page's
   *   where omitted
   */
  private _applyReset(
    target: Reset.ResetTarget | ReadonlyArray<Reset.ResetTarget>,
    retire: ReadonlyArray<string>,
    edited: LayoutLines.Edited | null | undefined = this._edited,
  ): void {
    if (!this._config || !this._prepareForWrite()) return;
    const clearAdded: string[] = [];
    const targets: ReadonlyArray<Reset.ResetTarget> = Array.isArray(target) ? target : [target];
    // A line of Stored Settings says itself where it stands.
    const after = (each: Reset.ResetTarget, from: WriteFrames.WriteState) => {
      const at = (each.kind === 'path' && each.edited) || edited;
      const run = <S extends WriteFrames.WriteState>(seen: S): S => {
        const result = Reset.reset(seen, each);
        clearAdded.push(...result.clearAdded);
        return { ...seen, ...result.state };
      };
      return at == null ? run(from) : inMode(from, at, run);
    };
    const before = this._writeState();
    const state = targets.reduce((from, each) => after(each, from), before);
    this._pending = { ...state.pending };
    this._authoredRootKeys = new Set(state.authoredRootKeys);
    // A reset value is read from the YAML again, not from Custom or the text held for it.
    this._colorDrafts = new Map();
    this._forgetDays();
    const gone = new Set([...clearAdded, ...retire]);
    const kept = [...this._added].filter((key) => !gone.has(key));
    if (kept.length !== this._added.size) this._added = new Set(kept);
    // A list's settings reset is a to-do write: its `todo_lists` serialized, the rest of the YAML
    // as written (`_writeYaml`).
    if (targets.length > 0 && targets.every((each) => each.kind === 'todo_list')) {
      const lists = state.config.todo_lists;
      this._writeYamlPrepared((raw) => ({ ...raw, todo_lists: lists }));
      return;
    }
    const devices = this._idleReturn.devices;
    // A line of the layouts goes from the YAML itself, with the rest reset beside it.
    const lines = targets.map((each) => Reset.layoutLine(each, this._rawConfig, edited));
    const ofLayouts = lines.filter((line) => line !== undefined);
    if (ofLayouts.length > 0) {
      const rest = targets.filter((_, at) => lines[at] === undefined);
      const beside = rest.reduce((from, each) => after(each, from), before).config;
      this._writeYamlPrepared((raw) =>
        LayoutLines.withoutLines(
          rest.length === 0
            ? raw
            : LayoutLines.settled(Value.toStoredConfig(beside, this._authoredRootKeys, raw)),
          ofLayouts,
        ),
      );
    } else {
      this._config = state.config;
      this._report(this._config);
    }
    // A reset choice of devices is neither answer again, with nothing left to bring back.
    if (devices !== undefined && this._idleReturn.devices === undefined) {
      this._returnSome = false;
      this._returnConditions = undefined;
    }
  }

  /**
   * Focus after a Reset or a Remove: the field's wrapper while it is drawn, else
   * its heading's Add row, which now names it, else the heading.
   *
   * @param id - The field, or none for a family
   * @param heading - The heading's key
   */
  private _focusAfterReset(id: FieldId | undefined, heading?: string): void {
    const group = `.page-group[data-heading="${CSS.escape(heading ?? '')}"]`;
    this._focusSoon([
      ...(id === undefined ? [] : [`[data-field="${CSS.escape(id)}"]`]),
      `[data-setting="${CSS.escape(id ?? '')}"] .setting-toggle`,
      `${group} .heading`,
      '.page-title',
      // On the overview, which has no page headings: its own fields, then its first heading.
      '.overview [data-field]',
      '.overview .heading',
    ]);
  }

  /**
   * A whole-card setting a topic names, whose home is a Whole Card page: its value as its folded
   * row would show it, Whole Card and the page under its name, and the whole row opening it there.
   * Back returns to the row.
   *
   * @param field - The setting
   * @param ctx - Schema context
   * @param off - Whether it waits on the toolbar, which is hidden: its value reads "Toolbar off"
   * @param labelKey - The string naming it here, where its own label reads only under its home's
   *   heading (`HeadingDef.referenceLabelKeys`)
   * @returns The row
   */
  private _renderReference(
    field: IndexedField,
    ctx: SchemaCtx,
    off?: boolean,
    labelKey?: string,
  ): TemplateResult {
    const home = placementOf(field.id)?.page;
    const page = PAGES.find((each) => each.id === home);
    const where = page === undefined ? '' : this._pageTitle(page, ctx);
    const label =
      labelKey === undefined ? fieldLabel(field, ctx.language) : this._string(ctx, labelKey);
    const raw = Routing.atPath(
      Routing.workspaceFormData(this._config!, 'shared', this._pending),
      field.dataPath,
      field.node.name,
    );
    const worded =
      raw === undefined || raw === null || raw === ''
        ? undefined
        : (Summary.wordValue(field, raw, ctx.language, this._describe) ??
          (typeof raw === 'object' ? undefined : String(raw)));
    const value = off
      ? this._string(ctx, 'state.toolbar_off')
      : (worded ??
        Unset.unsetWord(
          field.id,
          (k, values) => this._string(ctx, k, values),
          (name) => this._string(ctx, name),
          this._todayTile(),
          this._ctxIn('shared'),
        ));
    const whole = this._string(ctx, 'state.whole_card');
    const focusKey = `reference:${field.id}`;
    return ShownView.referenceRow({
      id: field.id,
      label,
      lang: ctx.language,
      value,
      facts: [{ kind: 'scope', text: `${whole}${Summary.SUMMARY_SEPARATOR}${where}` }],
      name: [
        value === undefined ? label : `${label}: ${value}`,
        whole,
        this._string(ctx, 'nav.opens', { page: where }),
      ].join('. '),
      onOpen: () =>
        home === undefined || home === 'overview' || home === 'entry' || home === 'todo_list'
          ? undefined
          : this._openResult(
              { target: { kind: 'field', id: field.id, page: home }, label },
              focusKey,
              false,
            ),
    });
  }

  /**
   * A whole-card setting's line linking to the layouts that hold the setting it goes with
   * (`HeadingDef.layoutLinks`): each layout the card can show that offers it, in the card's order.
   * Each opens the setting in that layout, as a search result does. With no weather entity, the
   * forecast's links open each layout's Weather at its Weather Entity instead, as a search result
   * for a setting that needs one opens what it needs: choosing it there turns that layout's
   * forecast on.
   *
   * @param links - The heading's links
   * @param ctx - Schema context
   * @returns The line, or nothing where no layout holds the setting
   */
  private _renderLayoutLinks(
    links: NonNullable<HeadingDef['layoutLinks']>,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    // A card with lists alone has no layout to link to (spec §18.1).
    if (Todos.todoOnly(this._config!)) return nothing;
    const entity = Routing.atPath(
      Routing.workspaceFormData(this._config!, 'shared', this._pending),
      [],
      parseFieldId(WEATHER_ENTITY).name,
    );
    const to =
      links.after === WEATHER_ENTITY && (typeof entity !== 'string' || entity === '')
        ? WEATHER_ENTITY
        : links.to;
    const reachable = ViewConfig.reachableViews(LayoutLines.drawn(this._config!));
    const views = ViewConfig.VIEWS.filter(
      (view) => reachable.includes(view) && universeIndex('en', view).fields.has(links.to),
    );
    if (views.length === 0) return nothing;
    const field = universeIndex(ctx.language, views[0]).fields.get(links.to);
    const label = field === undefined ? links.to : fieldLabel(field, ctx.language);
    return PageView.layoutLinks(
      this._string(ctx, links.textKey),
      views.map((view) => {
        const layout = this._layoutTitle(view, ctx);
        const key = `links:${links.to}:${view}`;
        const needed =
          to === links.to ? undefined : universeIndex(ctx.language, view).fields.get(to);
        const opens = needed === undefined ? label : fieldLabel(needed, ctx.language);
        return {
          label: layout,
          name: this._string(ctx, 'audit.in_layout', { label, layout }),
          key,
          onOpen: () =>
            this._openResult(
              { target: { kind: 'field', id: to, page: links.page }, label: opens },
              key,
              false,
              () => this._string(ctx, 'search.showing_in', { label: opens, layout }),
              view,
            ),
        };
      }),
    );
  }

  /**
   * A heading's link to the heading on another page that answers the neighboring question.
   *
   * @param heading - The heading
   * @param ctx - Schema context
   * @returns The link, or `undefined`
   */
  private _crossLink(heading: HeadingDef, ctx: SchemaCtx): PageView.CrossLink | undefined {
    const link = heading.crossLink;
    const target = link && PAGES.find((candidate) => candidate.id === link.page);
    const targetHeading = target?.headings.find((each) => each.key === link!.heading);
    if (!link || !target || !targetHeading) return undefined;
    return {
      text: this._string(ctx, link.textKey),
      label: this._string(ctx, 'nav.crumb', {
        page: this._pageTitle(target, ctx),
        heading: this._headingTitle(targetHeading, ctx) ?? '',
      }),
      key: `xlink:${link.heading}`,
      onOpen: () =>
        this._open(
          isUnscopedPage(link.page)
            ? { kind: 'page', page: link.page }
            : this._topic(link.page, Workspace.scopeOf(this._layoutInView)),
          `xlink:${link.heading}`,
          'cross-link',
          link.heading,
        ),
    };
  }

  /**
   * A heading's line pointing to a setting on the same page (`HeadingDef.pointer`), named by the
   * setting's heading and label, which opens it as a search result does: added where it waits.
   *
   * @param heading - The heading
   * @param owner - The card, or a calendar entry
   * @param ctx - Schema context
   * @param labelOf - A field's label
   * @returns The line, or `undefined`
   */
  private _pointer(
    heading: HeadingDef,
    owner: PlanOwner,
    ctx: SchemaCtx,
    labelOf: (id: FieldId) => string,
  ): PageView.CrossLink | undefined {
    const pointer = heading.pointer;
    const place = pointer && placementOf(pointer.field);
    if (!pointer || !place) return undefined;
    const headings =
      place.page === 'entry'
        ? ENTRY_GROUPS
        : PAGES.find((page) => page.id === place.page)?.headings;
    const at = headings?.[place.heading];
    const label = labelOf(pointer.field);
    const key = `xlink:${pointer.field}`;
    const page =
      place.page === 'entry' || place.page === 'overview' || place.page === 'todo_list'
        ? undefined
        : place.page;
    return {
      text: this._string(ctx, pointer.textKey),
      label:
        at === undefined
          ? label
          : this._string(ctx, 'nav.crumb', {
              page: this._headingTitle(at, ctx) ?? '',
              heading: label,
            }),
      key,
      onOpen: () =>
        this._openResult(
          {
            target:
              owner.kind === 'entry'
                ? { kind: 'entry-field', id: pointer.field, key: owner.key }
                : { kind: 'field', id: pointer.field, page },
            label,
          },
          key,
          false,
        ),
    };
  }

  /**
   * A heading's title: its key, or the key it takes in a layout (Icons in Grid).
   *
   * @param heading - The heading
   * @param ctx - Schema context
   * @returns The title, or `undefined` for a heading with no key
   */
  private _headingTitle(heading: HeadingDef, ctx: SchemaCtx): string | undefined {
    const key = heading.keyByView?.[ctx.view] ?? heading.key;
    // Month's heading over its Day List and Day Panel names the one a mode's page sets.
    if (heading.namesDayList && ctx.place?.layout === 'month') {
      return ctx.place.mode === 'day_list'
        ? this._modeName(ctx.place, ctx)
        : this._string(ctx, 'state.day_panel');
    }
    return key === undefined ? undefined : this._string(ctx, key);
  }

  /**
   * A page's title, as its row and its header show it.
   *
   * @param page - The page
   * @param ctx - Schema context
   * @returns The title
   */
  private _pageTitle(page: PageDef, ctx: SchemaCtx): string {
    return this._string(ctx, page.titleKey);
  }

  /**
   * A page's title by its id.
   *
   * @param id - The page
   * @param ctx - Schema context
   * @returns The title
   */
  private _pageTitleOf(id: PageId, ctx: SchemaCtx): string {
    const page = PAGES.find((each) => each.id === id);
    return page === undefined ? id : this._pageTitle(page, ctx);
  }

  /**
   * Whether a place exists on the card as it is now: a calendar entry's page while the entry does.
   *
   * @param route - The place
   * @returns `true` where it can be drawn
   */
  private _exists(route: Navigation.Route): boolean {
    if (
      route.kind === 'overview' ||
      route.kind === 'audit' ||
      route.kind === 'notices' ||
      route.kind === 'layout'
    ) {
      return true;
    }
    if (route.kind === 'entry') {
      return this._entryKeysFor((this._config?.entities ?? []).length).includes(route.key);
    }
    // A list's page while the list is on the card, at the entry the card reads.
    if (route.kind === 'todo_list') {
      return TodoList.listRows(this._todoListState()).some((row) => row.key === route.key);
    }
    // A profile's page while the card holds it.
    if (route.kind === 'profile') {
      return this._profileList().some((each) => each.id === route.id);
    }
    if (route.kind === 'sources') return true;
    if (route.kind !== 'page') return false;
    if (route.scope !== undefined) {
      return topicsFor(route.scope).some((candidate) => candidate.id === route.page);
    }
    // The To-dos page is a card with lists' alone (spec §18.1): once the last list goes, so does it.
    if (TODO_PAGES.has(route.page) && (!this._config || !Todos.todosApply(this._config))) {
      return false;
    }
    // Nor has a card with lists alone a year.
    if (YEAR_PAGES.has(route.page) && this._config && Todos.todoOnly(this._config)) return false;
    return PAGES.some((candidate) => candidate.id === route.page);
  }

  /**
   * A translator for the views: the editor's own strings, by literal key.
   *
   * @param ctx - Schema context
   * @returns The translator
   */
  private _t(ctx: SchemaCtx): Translate {
    return this._keep(
      'translate',
      ctx.language,
      () => (key: string, values?: Words) => this._string(ctx, key, values),
    );
  }

  /**
   * Opens a place, saving the scroll position and the control that left, so Back restores both.
   *
   * @param to - Where to go
   * @param focusKey - The `data-focus` key of the row or link that opened it
   * @param how - How the trail changes (`navigation.ts` › `go`)
   * @param heading - A heading on the page to bring to the top, for a cross-link
   */
  private _open(
    to: Navigation.Route,
    focusKey: string,
    how: 'push' | 'replace' | 'cross-link' = 'push',
    heading?: string,
  ): void {
    const from: Navigation.TrailEntry = {
      route: this._nav.route,
      scrollTop: Focus.scrollPosition(this),
      focusKey,
    };
    this._closeDisclosures();
    this._nav = Navigation.go(this._nav, this._scoped(to), from, how, this._routeOwner);
    this._jump = this._resultsLeft = undefined;
    // Leaving the overview by its own rows: Search Settings' page is no longer where Back goes.
    if (from.route.kind === 'overview') this._searchFrom = undefined;
    void this._afterMove(undefined, heading);
  }

  /** Closes the strip, Add Calendar and the keyboard grab, which belong to the place being left. */
  private _closeDisclosures(): void {
    // A setting opened on the page being left folds again, unless it now holds a value.
    this._added = new Set();
    this._onlyApart = false;
    this._helpOpen = new Set();
    this._prefsOpen = false;
    this._auditEdit = undefined;
    this._openStrip = undefined;
    this._adding = undefined;
    this._attachNote = undefined;
    this._addAsks = undefined;
    this._grab = undefined;
    this._forgetDays();
    this._narrowKept = undefined;
    this._releaseSources();
  }

  /**
   * Lets go of what All Calendars & Lists' handles hold: its grab, its drag and its question.
   *
   * @param refocus - Whether focus, where it was on the question or a handle, goes back to the
   *   row's handle, else the search
   */
  private _releaseSources(refocus = false): void {
    this._sourceDrag?.cancel();
    this._sourceDrag = undefined;
    const { grab, drag, ask, ...rest } = this._sources;
    if (grab === undefined && drag === undefined && ask === undefined) return;
    const root = this.renderRoot as ShadowRoot | undefined;
    const focused = root?.activeElement?.closest?.('[data-src-question], .src-handle') ?? null;
    this._sources = rest;
    const held = ask?.source ?? grab?.source;
    if (refocus && focused !== null && held !== undefined) {
      const key = MoveCopy.sourceKey(held);
      this._focusSoon([
        Focus.byFocusKey(`src-handle:${key}`),
        Focus.byFocusKey(`source:${key}`),
        Focus.byFocusKey('sources-only-search'),
      ]);
    }
  }

  /**
   * Opens what a result names: its page at the field, or, for a field the overview
   * draws, the overview with the field shown in place of the results. Either way Return to
   * Results sits above the field, which is scrolled to the top, highlighted for 2 s and focused
   * on its wrapper, and the move is announced.
   *
   * @param hit - The result
   * @param focusKey - The result's `data-focus` key, which Back restores focus to
   * @param search - Whether it was chosen from the results, which Back returns to
   * @param say - What to announce instead of "Showing Time Format."
   */
  private _openResult(
    hit: { readonly target: Search.FieldTarget; readonly label: string },
    focusKey: string,
    search = true,
    say?: () => string,
    scope?: Workspace.EditorWorkspace,
    mode?: Mode,
  ): void {
    const target = hit.target;
    const from: Navigation.TrailEntry = {
      route: this._nav.route,
      scrollTop: Focus.scrollPosition(this),
      focusKey,
      search: search ? { query: this._filter.query, editHere: this._editHere } : undefined,
    };
    const page =
      target.kind === 'button-field' ? 'card_header' : target.kind === 'field' && target.page;
    this._closeDisclosures();
    if (target.kind === 'entry-field') {
      this._nav = Navigation.go(
        this._nav,
        this._entryRoute(target.key, scope),
        from,
        'push',
        this._routeOwner,
      );
    } else if (target.kind === 'todo-list-field') {
      this._nav = Navigation.go(
        this._nav,
        { kind: 'todo_list', key: target.key },
        from,
        'push',
        this._routeOwner,
      );
    } else if (page) {
      this._nav = Navigation.go(
        this._nav,
        this._scoped(
          { kind: 'page', page, ...(mode && { mode }) },
          scope && Workspace.scopeOf(scope),
        ),
        from,
        'push',
        this._routeOwner,
      );
    } else if (search) {
      this._resultsLeft = from;
    } else {
      this._nav = Navigation.OVERVIEW;
    }
    // A result that waits in an Add row is added, as choosing it there would: it writes nothing.
    if (target.kind !== 'button-field' && target.kind !== 'todo-list-field') {
      const added = target.kind === 'entry-field' ? `entry:${target.key}:${target.id}` : target.id;
      if (!this._added.has(added)) this._added = new Set([...this._added, added]);
    }
    this._land(
      target,
      hit.label,
      // A chip's group holds several fields: focus goes to the chip the result names.
      target.kind === 'field' ? [`button.chip[data-field="${CSS.escape(target.id)}"]`] : [],
      () => say?.() ?? this._string(this._ctx, 'search.showing', { label: hit.label }),
    );
  }

  /**
   * Shows a field as a result opens it, once the move renders: scrolled to the top, highlighted
   * for 2 s, and focused on its wrapper, or on what `first` names before it.
   *
   * @param target - The field
   * @param label - Its label
   * @param first - What takes focus before the wrapper, where found
   * @param say - What to announce, if anything
   */
  private _land(
    target: Search.FieldTarget,
    label: string,
    first: ReadonlyArray<string>,
    say?: () => string,
  ): void {
    const jump = { target, label, lit: true };
    this._jump = jump;
    void this.updateComplete.then(() => {
      const field = this.renderRoot.querySelector<HTMLElement>('.jump');
      if (field) Focus.scrollToTopSettled(this, field);
      Focus.focusFirst(field ?? this.renderRoot, [...first, '[tabindex="-1"]', '.page-title']);
      if (say) this._say(say());
      setTimeout(() => {
        if (this._jump === jump) this._jump = { ...jump, lit: false };
      }, 2000);
    });
  }

  /**
   * Goes Back: up one level, to the place the open one belongs to (`navigation.ts` › `back`),
   * restoring its scroll position and focus where it was left by the same row, else landing on
   * the row that opens the place Back came from. On the overview, where a result shows a field in
   * place of the results, Back is Return to Results.
   */
  private _back = (): void => {
    if (this._resultsLeft === undefined && this._backToSearchOrigin()) return;
    this._closeDisclosures();
    let restore = this._resultsLeft;
    if (restore === undefined || this._nav.route.kind !== 'overview') {
      const moved = Navigation.back(this._nav, this._routeOwner);
      this._nav = moved.nav;
      restore = moved.restore;
    }
    // The query stays typed while a result's field shows, so the results come back with it.
    this._restoreSearch(restore?.search);
    this._jump = this._resultsLeft = undefined;
    void this._afterMove(restore);
  };

  /**
   * Puts back the results a place was left from: the query, which Search Settings and its Back
   * may have cleared since, and Edit Here.
   *
   * @param search - The search the place was left with, if any
   */
  private _restoreSearch(search: Navigation.TrailEntry['search']): void {
    if (search === undefined) return;
    this._applyFilter({ ...this._filter, query: search.query });
    this._editHere = search.editHere;
  }

  /**
   * Return to Results, and a jump's "Back to …" line: one step back along the trail, to the place
   * left last (`navigation.ts` › `returnTo`), as it was left.
   */
  private _returnBack = (): void => {
    if (this._nav.route.kind === 'overview') {
      this._back();
      return;
    }
    this._closeDisclosures();
    const moved = Navigation.returnTo(this._nav, this._routeOwner);
    this._nav = moved.nav;
    this._restoreSearch(moved.restore?.search);
    this._jump = this._resultsLeft = undefined;
    void this._afterMove(moved.restore);
  };

  /**
   * Moves focus once a move has rendered, in the same continuation, before the swapped-out
   * control's loss of focus can land anywhere else: a page's `h2`, with its header at the top
   * of what scrolls the editor; back on a place, its saved scroll position and the control
   * that left it, else that place's list heading. Back always lands with that control in view: a
   * position saved on a page that has since changed height, or on a scroller other than the one
   * scrolling now, never leaves the editor showing none of the page.
   *
   * @param restore - The place returned to, for Back
   * @param heading - A heading to bring to the top instead of the page's header
   */
  private async _afterMove(restore?: Navigation.TrailEntry, heading?: string): Promise<void> {
    await this.updateComplete;
    const root = this.renderRoot;
    if (restore !== undefined) {
      if (restore.scrollTop !== undefined) Focus.restoreScroll(this, restore.scrollTop);
      const keys = restore.focusKey === undefined ? [] : [Focus.byFocusKey(restore.focusKey)];
      const focused = Focus.focusFirst(root, [...keys, '.row-group .heading', '.page-title']);
      if (focused) Focus.keepInView(this, focused);
      return;
    }
    const section =
      heading === undefined
        ? null
        : root.querySelector<HTMLElement>(`[data-heading="${CSS.escape(heading)}"]`);
    // A cross-link lands on the section it names, which is scrolled to the top: its heading, else
    // its first control (a heading drawn as its Add row); the page's title sits scrolled away.
    const landed =
      section === null
        ? undefined
        : Focus.focusFirst(section, [':scope > .heading', ':scope [data-focus]']);
    const title = landed ?? Focus.focusFirst(root, ['.page-title']);
    const target = section ?? title?.closest('.page-head');
    if (target) Focus.scrollToTop(this, target);
  }

  /**
   * Escape, by the rule the editor follows (`views/keys.ts` › `escapeAction`): a Home
   * Assistant overlay keeps it; else the open disclosure closes, else a page goes Back, else the
   * query clears; else it goes through and Home Assistant closes the dialog. Whenever the editor
   * acts, both `preventDefault()` and `stopPropagation()`: either alone lets the dialog close.
   *
   * @param event - A `keydown` anywhere under the editor
   */
  private _onKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    // Undo and Redo, outside text fields; Quick Setup previews and is not undone a step at a time.
    const step = this._quickSetup === undefined ? historyKey(event) : undefined;
    if (step !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      this._step(step);
      return;
    }
    if (this._moveByKey(event)) return;
    if (event.key !== 'Escape') return;
    // All Calendars & Lists: Escape cancels its question, its drag or its grab before anything.
    const held = this._sources.ask?.source ?? this._sources.grab?.source;
    if (this._nav.route.kind === 'sources' && (held !== undefined || this._sourceDrag)) {
      event.preventDefault();
      event.stopPropagation();
      if (this._sourceDrag !== undefined) this._sourceDrag.cancel();
      else this._putSourceBack(held!, true);
      return;
    }
    if (this._pickingAt !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      this._endPick(true);
      return;
    }
    const wizard = this._quickSetup;
    // Quick Setup is a place of its own: Escape is its Back, or Cancel on its first step.
    const grab = this._grabbed();
    const path = event.composedPath();
    const colorOpener = this._colorOpener(path);
    const action = escapeAction(path, this, {
      disclosure:
        wizard === undefined &&
        (this._drag !== undefined ||
          grab !== undefined ||
          colorOpener !== null ||
          this._auditEdit !== undefined ||
          this._openStrip !== undefined ||
          this._adding !== undefined ||
          this._split !== undefined),
      onPage:
        wizard !== undefined ||
        this._nav.route.kind !== 'overview' ||
        this._resultsLeft !== undefined ||
        (this._searchFrom !== undefined && !Filter.hasQuery(this._filter)),
      query: Filter.hasQuery(this._filter),
    });
    if (action === 'pass') return;
    event.preventDefault();
    event.stopPropagation();
    if (action === 'back' && wizard !== undefined) {
      const steps = QuickSetup.stepsFor(wizard.answers?.story);
      const index = steps.indexOf(wizard.step);
      if (index > 0) {
        this._quickSetupGo(steps[index - 1]);
      } else {
        this._cancelQuickSetup();
        this._focusSoon(QUICK_SETUP_OPENER);
      }
    } else if (action === 'close' && this._drag !== undefined) {
      this._drag.cancel();
    } else if (action === 'close' && grab !== undefined) {
      // The grab is innermost: the row goes back, focus stays on its handle.
      this._putBack(grab, true);
    } else if (action === 'close' && colorOpener !== null) {
      this._closeColor(colorOpener);
    } else if (
      action === 'close' &&
      this._split !== undefined &&
      this._openStrip === undefined &&
      this._adding === undefined &&
      this._auditEdit === undefined
    ) {
      // Escape cancels Split This Calendar from any of its steps, as Cancel does.
      this._cancelSplit(true);
    } else if (action === 'close') {
      // The disclosure opened last closes, focus back on what opened it.
      const strip = this._openStrip;
      const edited = this._auditEdit?.line.text;
      const adding = this._adding;
      const opener =
        adding !== undefined
          ? adding.opener
          : edited !== undefined
            ? `more:audit:${edited}`
            : strip !== undefined
              ? `more:${strip}`
              : 'add';
      // The Add dialog sits above everything, so it closes first.
      if (adding !== undefined) this._adding = undefined;
      else if (edited !== undefined) this._auditEdit = undefined;
      else if (strip !== undefined) this._openStrip = undefined;
      this._focusSoon([Focus.byFocusKey(opener)]);
    } else if (action === 'back') {
      this._back();
    } else if (action === 'clear') {
      // Escape in the search field leaves focus there. Anywhere else, on a result row that goes
      // with the results, focus moves to the overview's first list, never into a form
      // (`views/focus.ts`), rather than falling to the page body.
      const inField = event
        .composedPath()
        .some((each) => each instanceof Element && each.classList.contains('filter-form'));
      this._filter = { ...this._filter, query: '' };
      this._jump = undefined;
      this._focusSoon(
        inField
          ? ['ha-form.filter-form']
          : ['[data-heading="calendars"] .heading', '.row-group .heading'],
      );
    }
  };

  /**
   * Which color disclosure is drawn here. A full control left open on another page is not this
   * Escape's to take; profile palettes have only the Custom field to close.
   */
  private _colorOpener(
    path: ReadonlyArray<EventTarget>,
    root = this.renderRoot,
  ): HTMLElement | null {
    const palette = path.find(
      (part): part is HTMLElement =>
        part instanceof HTMLElement &&
        part.classList.contains('people-color') &&
        root.contains(part),
    );
    const open = this._openColor;
    return (
      palette?.querySelector('[data-profile-custom-open]') ??
      (open === undefined ? null : root.querySelector(Focus.byFocusKey(`color:${open}`)))
    );
  }

  /** Closes the current color disclosure and puts focus back on the choice that opened it. */
  private _closeColor(opener: HTMLElement, discardDraft = false): void {
    const draftKey = opener.dataset.profileCustomOpen;
    if (draftKey === undefined) this._openColor = undefined;
    else {
      const text = discardDraft ? undefined : this._colorDrafts.get(draftKey)?.text;
      this._colorDrafts = new Map(this._colorDrafts).set(draftKey, { collapsed: true, text });
    }
    const focus = opener.dataset.focus;
    if (focus !== undefined) this._focusSoon([Focus.byFocusKey(focus)]);
  }

  private readonly _escapeDialogColor = (event: KeyboardEvent): boolean => {
    const dialog = event.currentTarget;
    const path = event.composedPath();
    const opener = dialog instanceof HTMLElement ? this._colorOpener(path, dialog) : null;
    if (opener === null) return false;
    const action = escapeAction(path, this, {
      disclosure: true,
      onPage: false,
      query: false,
    });
    if (action !== 'close') return true;
    event.preventDefault();
    event.stopPropagation();
    this._closeColor(opener, true);
    return true;
  };

  /**
   * Alt+ArrowUp and Alt+ArrowDown move the profile of a focused row on the overview, the calendar
   * or the list of a focused row on a profile's page, or a toolbar button from its row's head:
   * wherever the editor's own controls carry `data-move-profile`, `data-move-calendar`,
   * `data-move-todo-list` or `data-move-button`, never inside a field's form or a text field.
   *
   * @param event - A `keydown`
   * @returns Whether it moved a row, the key then taken
   */
  private _moveByKey(event: KeyboardEvent): boolean {
    if (
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
      this._quickSetup !== undefined
    ) {
      return false;
    }
    const path = event.composedPath();
    if (
      inTextField(path) ||
      path.some((each) => each instanceof Element && each.localName === 'ha-form')
    ) {
      return false;
    }
    const mover = path.find(
      (each): each is HTMLElement =>
        each instanceof HTMLElement &&
        (each.dataset.moveCalendar !== undefined ||
          each.dataset.moveButton !== undefined ||
          each.dataset.moveTodoList !== undefined ||
          each.dataset.moveProfile !== undefined),
    );
    if (mover === undefined) return false;
    event.preventDefault();
    event.stopPropagation();
    const profile = mover.dataset.moveProfile;
    if (profile !== undefined) {
      const at = this._profileList().findIndex((each) => each.id === profile);
      const focused = path.find(
        (each): each is HTMLElement =>
          each instanceof HTMLElement && each.dataset.focus !== undefined,
      );
      this._moveProfile(profile, at + (event.key === 'ArrowUp' ? -1 : 1), focused?.dataset.focus);
      return true;
    }
    const list = mover.dataset.moveTodoList;
    if (list !== undefined) {
      const at = this._listSiblings(list).findIndex((row) => row.entity === list);
      const focused = path.find(
        (each): each is HTMLElement =>
          each instanceof HTMLElement && each.dataset.focus !== undefined,
      );
      this._moveTodoList(list, at + (event.key === 'ArrowUp' ? -1 : 1), focused?.dataset.focus);
      return true;
    }
    const button = mover.dataset.moveButton;
    if (button !== undefined) {
      const at = this._buttonKeys.indexOf(Number(button));
      this._moveButton(at, at + (event.key === 'ArrowUp' ? -1 : 1), handleFocus('button', button));
      return true;
    }
    const entityId = mover.dataset.moveCalendar!;
    // On a profile's page, within that profile.
    const owner = this._pageProfile() ?? this._calendarOwner(entityId);
    const place = this._calendarSiblings(entityId, owner).findIndex(
      (calendar) => calendar.entityId === entityId,
    );
    const focused = path.find(
      (each): each is HTMLElement =>
        each instanceof HTMLElement && each.dataset.focus !== undefined,
    );
    this._moveCalendar(
      entityId,
      place + (event.key === 'ArrowUp' ? -1 : 1),
      focused?.dataset.focus,
      owner,
    );
    return true;
  }

  /**
   * Queues words for the live region and asks for the render that speaks them.
   *
   * @param message - A whole sentence
   */
  private _say(message: string): void {
    if (this._announcer.say(message)) this.requestUpdate();
  }

  /**
   * Layouts, a frame as Calendars is: a row per layout, which says what the layout is and opens
   * its settings, then Layout Defaults. A card with lists alone has the To-dos view and no layout.
   *
   * @param ctx - Schema context
   * @returns The block
   */
  private _renderLayouts(ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const openTodos = () => this._open({ kind: 'page', page: Todos.TODOS_PAGE }, 'nav:todos');
    if (Todos.todoOnly(this._config!)) {
      const page = PAGES.find((each) => each.id === Todos.TODOS_PAGE)!;
      return html`<section class="page-group layout-block" data-heading="layouts">
        <h3 class="heading" tabindex="-1">${t('overview.layouts')}</h3>
        <p class="hint">${t('overview.layouts_todo_only')}</p>
        <div class="rows layout-defaults">${this._pageRow(page, ctx)}</div>
      </section>`;
    }
    const mixed = Todos.todosMixed(this._config!);
    const rows = startOptions(ctx.language, mixed).map((option): Overview.LayoutRow => {
      const value = option.value as StartEntry;
      const own = value === 'todos' || value === 'year';
      return {
        label: option.label,
        image: option.image as string,
        description: option.description,
        settingsName: t('layouts.settings_named').replace('{layout}', option.label),
        focus: own ? `nav:${value}` : `layout:${value}`,
        onOpen:
          value === 'todos'
            ? openTodos
            : value === 'year'
              ? () => this._open({ kind: 'page', page: 'year' }, 'nav:year')
              : () => this._open({ kind: 'layout', layout: value }, `layout:${value}`),
      };
    });
    return html`<section class="page-group layout-block" data-heading="layouts">
      <h3 class="heading" tabindex="-1">${t('overview.layouts')}</h3>
      <p class="hint">${t('layouts.help_open')}</p>
      ${Overview.layoutRows(rows)}
      <div class="rows layout-defaults">
        ${Overview.navRow(
          {
            key: 'layout:shared',
            iconPath: mdiTuneVariant,
            title: t('layouts.defaults'),
            summary: t('overview.layout_defaults.summary'),
          },
          () => this._open({ kind: 'layout', layout: 'shared' }, 'layout:shared'),
        )}
      </div>
    </section>`;
  }

  /**
   * Whether the card draws a switcher, wide or narrow, that leaves a layout out, and never opens in it.
   *
   * @param entry - The layout
   * @returns `true` where nobody can switch to it on the card
   */
  private _isLeftOut(entry: StartEntry): boolean {
    const { wide, narrow = wide } = this._starts();
    const drawn = [wide, narrow].filter(({ offered }) => Starts.isDrawn(offered));
    return (
      drawn.length > 0 &&
      wide.entry !== entry &&
      narrow.entry !== entry &&
      !drawn.some(({ offered }) => offered.includes(entry))
    );
  }

  /**
   * The line a layout's page leads with where the switcher leaves the layout out: all of the page is
   * then for a layout nobody gets to. Its link opens Layouts in Switcher, where that is changed.
   *
   * @param entry - The layout
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderLeftOut(entry: StartEntry, ctx: SchemaCtx): TemplateResult | typeof nothing {
    if (!this._isLeftOut(entry)) return nothing;
    const layout = this._string(ctx, `view.option.${entry}.label`);
    const key = 'xlink:offer';
    return PageView.crossLinkLine({
      text: this._string(ctx, 'layouts.left_out', { layout }),
      label: this._string(ctx, 'layouts.offer', { layout }),
      key,
      onOpen: () =>
        this._open({ kind: 'page', page: 'start' }, key, 'cross-link', 'heading.switching'),
    });
  }

  /** What the card opens in and offers, wide and narrow (`starts.ts`). */
  private _starts(): Starts.CardStarts {
    return Starts.cardStarts(this._rawConfig);
  }

  /** List in Columns by name. */
  private _inColumnsName(ctx: SchemaCtx): string {
    return this._string(ctx, LayoutLines.modeNameKey('agenda', ListInColumns.LIST_IN_COLUMNS));
  }

  /** Whether what opens there is List with its days in columns. */
  private _isInColumns(place: Place, surface: ListInColumns.Surface): boolean {
    return ListInColumns.runsInColumns(this._rawConfig, surface, place);
  }

  /** A start in words: "Agenda (Day Cards)", or "To-do"; List in Columns for a card wide enough. */
  private _startWords(
    { entry, place, orDates }: StartsIn,
    ctx: SchemaCtx,
    surface?: ListInColumns.Surface,
  ): string {
    const layout = this._string(ctx, `view.option.${entry}.label`);
    return place === undefined
      ? layout
      : this._string(ctx, 'start.layout_mode', {
          layout,
          mode: this._startMode(place, ctx, orDates, surface),
        });
  }

  /**
   * The mode a start opens in, by name: both of Year's, where only some narrow cards draw its Planner.
   *
   * @param place - The layout and mode
   * @param ctx - Schema context
   * @param orDates - Whether some of the cards it is for open in Dates ({@link StartsIn.orDates})
   * @param surface - Whose List may be in columns, for a wide start, which its name says then
   * @returns The name
   */
  private _startMode(
    place: Place,
    ctx: SchemaCtx,
    orDates = false,
    surface?: ListInColumns.Surface,
  ): string {
    if (surface !== undefined && this._isInColumns(place, surface)) return this._inColumnsName(ctx);
    const mode = this._modeName(place, ctx);
    if (!orDates) return mode;
    const dates = this._modeName({ layout: 'year', mode: 'dates' }, ctx);
    return this._string(ctx, 'modes.planner_or_dates', {
      planner: mode,
      dates,
      width: Constants.UI.WIDE_LINE_HOLD,
    });
  }

  /**
   * Opening & Switching, between Whole Card and Layouts: what the card opens in and what viewers can
   * switch to, then the card opened full size. Each row says what its page holds, never what is set.
   *
   * @param ctx - Schema context
   * @returns The section
   */
  private _renderOpening(ctx: SchemaCtx): TemplateResult {
    return Overview.rowGroup(
      this._string(ctx, 'overview.opening'),
      [START_PAGES, FULL_SIZE_PAGES].map((pages) =>
        this._pageRow(
          PAGES.find((each) => pages.has(each.id))!,
          ctx,
        ),
      ),
    );
  }

  /**
   * A page's row on the overview: its title, and the line saying what it holds, the same whatever the
   * card stores.
   *
   * @param page - The page
   * @param ctx - Schema context
   * @returns The row
   */
  private _pageRow(page: PageDef, ctx: SchemaCtx): TemplateResult {
    const key = `nav:${page.id}`;
    return Overview.navRow(
      {
        key,
        iconPath: page.iconPath,
        title: this._pageTitle(page, ctx),
        summary: this._string(ctx, page.descriptionKey),
      },
      () => this._open({ kind: 'page', page: page.id }, key),
    );
  }

  /**
   * The line Full-Size Settings leads with on a card with lists and a calendar whose full size offers
   * To-do: a card showing it opens full size on it, whatever Layout says below. It is what the card shows
   * that counts, not where it starts (`calendar-card-pro.ts` › `_overlayTodos`).
   *
   * @param ctx - Schema context
   * @returns The line, or nothing where full size opens in the layout chosen for it
   */
  private _renderFullSizeTodos(ctx: SchemaCtx): TemplateResult | typeof nothing {
    if (!Todos.todosMixed(this._config!) || !FullSize.fullSizeOffersTodos(this._rawConfig)) {
      return nothing;
    }
    const todos = this._string(ctx, 'view.option.todos.label');
    return PageView.pageLine(this._string(ctx, 'full_size.todos', { todos }));
  }

  /**
   * A line leading to the Full-Size Settings page, saying what the card opens with: "Opens full
   * size in Grid, 7 days: Full-Size Settings".
   *
   * @param key - Its `data-focus` key, which Back returns focus to
   * @param ctx - Schema context
   * @returns The link
   */
  private _fullSizeLinkTo(key: string, ctx: SchemaCtx): PageView.CrossLink {
    const page = PAGES.find((each) => FULL_SIZE_PAGES.has(each.id))!;
    const { view, place, days } = FullSize.fullSizeSummary(this._rawConfig);
    const { wide, narrow = wide } = this._starts();
    const isTodos = [wide, narrow].map(({ full }) => full.entry === 'todos');
    // Agenda by the mode it opens in, which its days are for.
    const opens =
      place.layout === 'agenda'
        ? this._startMode(place, ctx, false, 'full')
        : this._layoutTitle(view, ctx);
    // A card that starts on To-dos opens full size on it, so the two widths can differ.
    const [fromWide, fromNarrow] = isTodos.map((is) =>
      is ? this._string(ctx, 'view.option.todos.label') : opens,
    );
    const count =
      days === 1
        ? this._string(ctx, 'full_size.days_one')
        : this._string(ctx, 'full_size.days', { count: days });
    return {
      text:
        fromWide !== fromNarrow
          ? this._string(ctx, 'full_size.link_each', { wide: fromWide, narrow: fromNarrow })
          : isTodos[0] || view === 'month' || view === 'year'
            ? this._string(ctx, 'full_size.link_month', { layout: fromWide })
            : this._string(ctx, 'full_size.link', { layout: fromWide, days: count }),
      // The page's title alone, which names full size itself, so the link reads the same wherever
      // the overview puts its row.
      label: this._pageTitle(page, ctx),
      key,
      onOpen: () => this._open({ kind: 'page', page: page.id }, key, 'cross-link'),
    };
  }

  /**
   * The line under Starting Layout: which mode the layout opens in, and the way to where that is set.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing on a card that starts on To-dos
   */
  private _renderStartModes(ctx: SchemaCtx): TemplateResult | typeof nothing {
    if (Todos.todoOnly(this._config!)) return nothing;
    const { entry, place } = this._starts().wide;
    if (place === undefined) return nothing;
    const layout = this._string(ctx, `view.option.${entry}.label`);
    const route: Navigation.Route =
      place.layout === 'year'
        ? { kind: 'page', page: 'year' }
        : { kind: 'page', page: 'opening', scope: entry as Workspace.Scope };
    const key = 'xlink:start-modes';
    return PageView.crossLinkLine({
      text: this._string(ctx, 'start.opens_in', {
        layout,
        mode: this._startMode(place, ctx, false, 'card'),
      }),
      label: this._string(ctx, 'start.modes_link', { layout }),
      key,
      onOpen: () => this._open(route, key, 'cross-link'),
    });
  }

  /**
   * Under a layout's Modes, who opens it in another than the one it opens in: a narrow card, full size,
   * or both, a line each, leading to where that is set. What one mode's page edits is that mode, so it
   * has none.
   *
   * @param ctx - Schema context
   * @returns The lines, or nothing
   */
  private _renderOtherStarts(ctx: SchemaCtx): unknown {
    const { route } = this._nav;
    if (route.kind !== 'page' || ctx.place !== undefined) return nothing;
    const entry = YEAR_PAGES.has(route.page) ? 'year' : route.scope;
    if (entry === undefined || entry === 'shared') return nothing;
    const layout = layoutOf(entry)!;
    const opens = this._opensIn({ layout });
    const line = (textKey: string, mode: Mode, to: PageId, heading: string) => {
      const key = `xlink:other-start:${to}`;
      return PageView.crossLinkLine({
        text: this._string(ctx, textKey, {
          layout: this._string(ctx, `view.option.${entry}.label`),
          mode:
            to === 'start'
              ? this._startMode({ layout, mode }, ctx, narrow?.orDates)
              : this._startMode({ layout, mode }, ctx, false, 'full'),
        }),
        label: this._pageTitle(
          PAGES.find((each) => each.id === to)!,
          ctx,
        ),
        key,
        onOpen: () => this._open({ kind: 'page', page: to }, key, 'cross-link', heading),
      });
    };
    const { narrow } = this._starts();
    const onNarrow = narrow?.entry === entry ? narrow.place?.mode : undefined;
    const atFullSize = QuickSetup.opensFullSize(this._rawConfig)
      ? FullSize.fullSizeModeOf(this._rawConfig, layout)
      : undefined;
    const lines = [
      ...(onNarrow === undefined || (onNarrow === opens && !narrow?.orDates)
        ? []
        : [line('modes.on_narrow', onNarrow, 'start', 'heading.narrow_cards')]),
      ...(atFullSize === undefined ||
      (atFullSize === opens &&
        this._isInColumns({ layout, mode: opens }, 'card') ===
          this._isInColumns({ layout, mode: opens }, 'full'))
        ? []
        : [line('modes.at_full_size', atFullSize, 'full_size', 'heading.full_size_opens')]),
    ];
    return lines.length === 0 ? nothing : lines;
  }

  /**
   * Which start applies at which width, while a narrow card has one of its own.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderStartWidths(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const { wide, narrow, differs } = this._starts();
    if (!differs || narrow === undefined) return nothing;
    const { below } = narrowStart({ narrow: this._rawConfig.narrow });
    return html`<p class="hint start-widths">
      ${this._string(ctx, 'start.widths', {
        width: below,
        narrow: this._startWords(narrow, ctx),
        wide: this._startWords(wide, ctx, 'card'),
      })}
    </p>`;
  }

  /**
   * A written mode of Mode on Narrow Cards the card draws another for, once the next one is picked: it
   * is a choice only while written, and must not leave the list under the keys moving through it. It
   * goes with the focus, and with the layout and the width it was written for.
   */
  @state() private _narrowKept?: {
    readonly mode: Mode;
    readonly entry: StartEntry;
    readonly below: number;
  };

  /**
   * The choices of Mode on Narrow Cards, the kept mode ({@link _narrowKept}) in its place among them.
   *
   * @param own - The choices as the card's settings give them
   * @param ctx - Schema context
   * @returns The choices
   */
  private _narrowChoices(
    own: ReadonlyArray<SelectOption>,
    ctx: SchemaCtx,
  ): ReadonlyArray<SelectOption> {
    const kept = this._keptNarrow();
    if (kept === undefined || own.some(({ value }) => value === kept.mode)) return own;
    const layout = layoutOf(kept.entry)!;
    const [option] = modeOptions(ctx.language, layout, [kept.mode], 'narrow.mode');
    const order: ReadonlyArray<unknown> = [Value.SAME_START, ...modesOf(layout)];
    return [...own, option].sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
  }

  /** The kept mode, while the layout and the width are the ones it was written for. */
  private _keptNarrow() {
    const { entry } = this._starts().narrow ?? {};
    const { below } = narrowStart({ narrow: this._rawConfig.narrow });
    const kept = this._narrowKept;
    return kept?.entry === entry && kept?.below === below ? kept : undefined;
  }

  /**
   * Keeps the mode written now, where the card draws another, as the next one is picked.
   *
   * @param mode - The mode written now
   * @param entry - The layout
   */
  private _keepNarrow(mode: unknown, entry: StartEntry): void {
    const { below } = narrowStart({ narrow: this._rawConfig.narrow });
    const isDrawn =
      mode === Value.SAME_START || LayoutLines.narrowDraws(this._rawConfig, mode as Mode);
    this._narrowKept = isDrawn ? this._keptNarrow() : { mode: mode as Mode, entry, below };
  }

  /**
   * Where something opens, drawn as a list of radios: Starting Layout, Narrow Cards Open In and the mode
   * there, full size's two, and each layout's Opens In.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The list
   */
  private _renderStart(field: IndexedField, ctx: SchemaCtx, show?: FieldShow): TemplateResult {
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const name = fieldLabel(field, ctx.language);
    const own = (field.node.selector as { select: { options: ReadonlyArray<SelectOption> } }).select
      .options;
    const { wide, narrow } = this._starts();
    const surface = AGENDA_STARTS[field.id];
    const held = String(Routing.atPath(all, field.dataPath, field.node.name));
    const options = field.id === NARROW_MODE ? this._narrowChoices(own, ctx) : own;
    // The first choice of a narrow start and of full size's mode follows another setting, whose value
    // its line says.
    const follows =
      field.id === 'card:narrow.view'
        ? this._string(ctx, 'start.same_layout', { start: this._startWords(wide, ctx, 'card') })
        : field.id === NARROW_MODE
          ? narrow?.place && this._sameNarrowLine(narrow.place.layout, ctx)
          : field.id === 'actions:overlay.mode'
            ? this._fullSizeSameLine(ctx)
            : undefined;
    // Offered On holds a wide card back alone: a narrow one opens on To-dos where its start says so.
    const wideOnly = field.id === STARTING_LAYOUT && viewFullSizeOnly(this._config!);
    const keptOut =
      narrow?.entry === 'todos'
        ? this._string(ctx, 'layouts.todos_not_wide')
        : this._string(ctx, 'layouts.todos_full_size_only');
    return Overview.startList({
      field: field.id,
      legend: groupName(name, show),
      describedBy: show?.describedBy,
      choices: options.map((option) => ({
        value: String(option.value),
        label: option.label,
        image: option.image as string | undefined,
        description: option.value === Value.SAME_START ? follows : option.description,
        ...(option.value === 'todos' && wideOnly && { disabled: keptOut }),
        ...(option.value === ListInColumns.LIST_IN_COLUMNS &&
          surface !== undefined &&
          ListInColumns.listDrawn(this._rawConfig, surface).lanes && {
            disabled: this._string(ctx, 'start.needs_lanes_off'),
          }),
      })),
      value: surface ? ListInColumns.shownStart(this._rawConfig, surface, held) : held,
      line: this._status?.group === field.id ? this._renderStatus(ctx, ['columns']) : show?.line,
      onLeave:
        field.id === NARROW_MODE && this._narrowKept
          ? () =>
              this._afterPress(() => {
                this._narrowKept = undefined;
              })
          : undefined,
      onPick: (value) => {
        if (field.id === STARTING_LAYOUT) {
          this._startPreview = 'wide';
          this._pickStartingLayout(ctx, value as StartEntry);
          return;
        }
        if (field.dataPath[0] === Value.NARROW_KEY) this._startPreview = 'narrow';
        if (field.id === NARROW_MODE) {
          this._keepNarrow(Routing.atPath(all, field.dataPath, field.node.name), narrow!.entry);
        }
        const layouts = field.id === FULL_SIZE_VIEW ? this._fullSizeLayoutsKept(value) : undefined;
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () =>
            this._asOneSend(() => {
              const columns = surface && this._columnsWrite(surface, value);
              this._writeFieldValue(
                WriteFrames.CARD_OWNER,
                field.id,
                value === ListInColumns.LIST_IN_COLUMNS ? ListInColumns.LIST.mode : value,
                workspace,
                ctx.edited ?? null,
              );
              this._writeFullSizeLayouts(layouts);
              if (surface && columns) this._writeColumns(field.id, surface, columns);
            }),
          `field:${field.id}`,
        );
      },
    });
  }

  /**
   * The line of List's columns the last pick replaced, by whose start it was, for the next one to bring
   * back until something else changes them (`_adopt`).
   */
  private _columnsReplaced: Partial<Record<ListInColumns.Surface, ListInColumns.ReplacedColumns>> =
    {};

  /**
   * What a start picked, or reset, makes of List's columns.
   *
   * @param surface - The card's start, or full size's
   * @param picked - The choice, or none for a reset
   * @returns The write, or undefined where they stay
   */
  private _columnsWrite(
    surface: ListInColumns.Surface,
    picked?: string,
  ): ListInColumns.ColumnsWrite | undefined {
    if (surface === 'full' && LayoutLines.fullStart(this._rawConfig).layout !== 'agenda') {
      return undefined;
    }
    return ListInColumns.columnsWrite(
      this._rawConfig,
      surface,
      picked,
      this._columnsReplaced[surface],
    );
  }

  /** Has nothing for the next pick to bring back, once a start is reset. */
  private _forgetColumns(surface: ListInColumns.Surface): void {
    this._columnsReplaced = { ...this._columnsReplaced, [surface]: undefined };
  }

  /** Writes List's columns beside the start that was picked, and says so where a number goes. */
  private _writeColumns(
    start: FieldId,
    surface: ListInColumns.Surface,
    write: ListInColumns.ColumnsWrite,
  ): void {
    const { value, before } = write;
    this._writeYaml((raw) => ListInColumns.withColumns(raw, surface, value));
    this._columnsReplaced = {
      ...this._columnsReplaced,
      [surface]: { value: before, by: value },
    };
    if (!ListInColumns.takesNumber(write)) return;
    const ctx = this._ctx;
    const field = Audit.anyField(LIST_COLUMNS, ctx.language)!;
    const name = this._string(ctx, 'start.layout_mode', {
      layout: fieldLabel(field, ctx.language),
      mode: this._auditWord(field, before, ctx),
    });
    // Focus stays on the choice, which its arrow keys go on from.
    const text = this._string(ctx, 'status.removed', { name });
    this._status = { kind: 'columns', text, at: 0, group: start };
    this._say(this._string(ctx, 'announce.removed', { name }));
  }

  /** The same line for full size, whose own columns stay whatever it opens in. */
  private _fullSizeSameLine(ctx: SchemaCtx): string {
    const place = FullSize.fullSizeSamePlace(this._rawConfig);
    const inColumns = this._isInColumns(place, 'full');
    return this._sameModeLine(place, ctx, false, inColumns);
  }

  /**
   * What the first choice of a mode comes to, on a narrow card or at full size: "Now Day Cards, as set
   * for Agenda", or "Now Dates" where full size's own modes or days leave another than the layout's.
   *
   * @param place - Where it opens with that choice
   * @param ctx - Schema context
   * @param orDates - Whether some of the cards it is for open in Dates ({@link StartsIn.orDates})
   * @param inColumns - For full size, whether that is List with its days in columns
   * @returns The line
   */
  private _sameModeLine(
    place: Place,
    ctx: SchemaCtx,
    orDates = false,
    inColumns?: boolean,
  ): string {
    const { layout } = place;
    const mode = inColumns ? this._inColumnsName(ctx) : this._startMode(place, ctx, orDates);
    return place.mode === this._opensIn({ layout }) &&
      (inColumns === undefined || inColumns === this._isInColumns(place, 'card'))
      ? this._string(ctx, 'start.same_mode', {
          mode,
          layout: this._string(
            ctx,
            `view.option.${layout === 'time_grid' ? 'grid' : layout}.label`,
          ),
        })
      : this._string(ctx, 'start.same_layout', { start: mode });
  }

  /** The same on a narrow card, for the mode a layout has there where none is named. */
  private _sameNarrowLine(layout: Place['layout'], ctx: SchemaCtx): string {
    const mode = LayoutLines.unnamedNarrowMode(this._rawConfig, this._opensIn({ layout }));
    return this._sameModeLine({ layout, mode }, ctx, mode === 'planner');
  }

  /**
   * The line leading to the Full-Size Settings page: Taps', while the card's tap or hold opens it,
   * and To-dos View's, while Offered On keeps the To-dos view for the card opened full size and
   * something on the card opens it (`QuickSetup.opensFullSize`). Where nothing does, a hint says so
   * instead (`_renderSwitcherHint`).
   *
   * @param heading - The heading
   * @param ctx - Schema context
   * @returns The link, or `undefined` where the heading draws none or nothing opens it
   */
  private _fullSizeLink(heading: HeadingDef, ctx: SchemaCtx): PageView.CrossLink | undefined {
    if (heading.extras?.includes('todos-full-size-link')) {
      return viewFullSizeOnly(this._config!) && QuickSetup.opensFullSize(this._rawConfig)
        ? this._fullSizeLinkTo('xlink:full_size:todos', ctx)
        : undefined;
    }
    if (!heading.extras?.includes('full-size-link')) return undefined;
    const opens = (action: unknown): boolean =>
      Helpers.isConfigBlock(action) && action.action === Constants.OVERLAY_ACTION;
    const config = this._config!;
    if (!opens(config.tap_action) && !opens(config.hold_action)) return undefined;
    return this._fullSizeLinkTo('xlink:full_size', ctx);
  }

  /**
   * What `overlay:` holds beyond the Full-Size Settings page's own settings (`audit.ts` ›
   * `fullSizeLines`), a row each: the setting and its value, "Days To Show in Grid" for a layout's
   * own, the YAML path where no setting writes it, why the card opened full size ignores a line it
   * never reads, and Remove, one undo step. Nothing where the
   * block holds nothing else, so its heading is not drawn.
   *
   * @param ctx - Schema context
   * @returns The rows, or nothing
   */
  private _renderFullSizeLines(ctx: SchemaCtx): unknown {
    const t = this._t(ctx);
    const lines = Audit.fullSizeLines(this._rawConfig.overlay, this._config!);
    if (lines.length === 0) return nothing;
    return lines.map((line, at) => {
      const { label, value } = this._fullSizeLineWords(line, { ...line, mode: line.forMode }, ctx);
      const next = lines[at + 1] ?? lines[at - 1];
      return keyed(
        line.text,
        FullSizeView.fullSizeRow({
          path: line.text,
          label,
          value,
          yaml: this._prefs.yaml ? line.text : undefined,
          ...(line.unused !== undefined && {
            warning:
              line.unused === 'size' ? t('full_size.unused_size') : t('full_size.unused_todos'),
          }),
          ...this._startWarning(line, ctx),
          remove: {
            label: t('reset.remove'),
            name: t('history.remove', { name: label }),
            focus: `full-size:remove:${line.text}`,
            kind: 'remove',
            onPress: () => this._removeFullSizeLine(line.path, label, next?.text),
          },
        }),
      );
    });
  }

  /**
   * A line of `overlay:` beyond Full-Size Settings' own, as that page and Stored Settings word it:
   * the card's setting for its option, "First Hour in Grid" for a layout's own, else its path
   * inside `overlay:`; its value as the setting's control words it, else as YAML.
   *
   * @param line - The line: its path text and value
   * @param by - The card's field for its option and the layout whose block holds it, where known
   * @param ctx - Schema context
   * @returns Its label and value
   */
  private _fullSizeLineWords(
    line: Pick<Audit.AuditLine, 'text' | 'value'>,
    by: {
      readonly field?: FieldId;
      readonly view?: Types.EffectiveView | 'agenda';
      readonly mode?: Audit.MonthMode;
      /** The mode of a layout the line is written for, on the card itself. */
      readonly place?: Place;
    },
    ctx: SchemaCtx,
  ): { label: string; value: string } {
    const t = this._t(ctx);
    // What another layout opens in and offers at full size, in that layout's words.
    const said = FullSize.fullSizeModeWords(line, t);
    if (said) return said;
    const field =
      by.field === undefined
        ? undefined
        : (universeIndex(
            ctx.language,
            by.view === undefined || by.view === 'agenda' ? 'shared' : by.view,
          ).fields.get(by.field) ?? Audit.anyField(by.field, ctx.language));
    const own = line.text.slice(`${FullSize.FULL_SIZE_KEY}.`.length);
    const name = field === undefined ? own : fieldLabel(field, ctx.language);
    const label =
      by.view === undefined || field === undefined
        ? name
        : t('audit.in_layout', {
            label: name,
            layout:
              by.place !== undefined
                ? this._modeName(by.place, ctx)
                : by.mode !== undefined
                  ? this._monthModeName(by.mode, ctx)
                  : t(`view.option.${by.view}.label`),
          });
    const value =
      field === undefined
        ? Audit.plainValue(line.value)
        : Audit.outsideOptions(field.node, line.value)
          ? t('value.from_yaml', { value: String(line.value) })
          : this._auditWord(field, line.value, ctx);
    return { label, value };
  }

  /** What a layout opens in where the mode a line names is one viewers can't pick, as its warning. */
  private _startWarning(
    { applies, text }: Pick<Audit.AuditLine, 'applies' | 'text'>,
    ctx: SchemaCtx,
  ): { warning?: string } {
    if (applies === undefined) return {};
    const keys = text.split('.');
    const layout = LAYOUT_NAMES.find((each) => keys.includes(each)) ?? 'agenda';
    const mode = this._string(ctx, LayoutLines.modeNameKey(layout, String(applies)));
    // A count of one day leaves Grid no other mode, whatever its list says.
    const isFull = keys[0] === FullSize.FULL_SIZE_KEY;
    if (layout === 'time_grid' && LayoutLines.isOneDayGrid(this._rawConfig, isFull)) {
      return { warning: this._string(ctx, 'audit.start_one_day', { mode }) };
    }
    if (layout === 'month') return { warning: this._string(ctx, 'audit.start_left_out', { mode }) };
    const name = this._string(ctx, `view.option.${layout === 'time_grid' ? 'grid' : layout}.label`);
    return { warning: this._string(ctx, 'audit.start_left_out_in', { layout: name, mode }) };
  }

  /**
   * One of Month's modes by the name its page gives it: "Day List".
   *
   * @param mode - The mode
   * @param ctx - Schema context
   * @returns Its name
   */
  private _monthModeName(mode: Audit.MonthMode, ctx: SchemaCtx): string {
    return this._modeName({ layout: 'month', mode }, ctx);
  }

  /**
   * Removes one line of `overlay:`, as one undo step, so the card opened full size takes the
   * card's own again. Focus moves to the next line's Remove, else to the page's first heading.
   *
   * @param path - The line's path, `overlay` first
   * @param label - The setting, as its row names it
   * @param next - The YAML path of the line that takes focus, where one is left
   */
  private _removeFullSizeLine(path: ReadonlyArray<string>, label: string, next?: string): void {
    const ctx = this._ctx;
    this._commit(this._string(ctx, 'history.remove', { name: label }), undefined, () =>
      this._applyReset({ kind: 'path', path }, []),
    );
    this._say(this._string(ctx, 'status.removed', { name: label }));
    this._focusSoon([
      ...(next === undefined ? [] : [Focus.byFocusKey(`full-size:remove:${next}`)]),
      '.page-group[data-heading="heading.full_size_opens"] .heading',
      '.page-title',
    ]);
  }

  /**
   * Writes the layout the card opens in, with the switcher's list it keeps, as one step.
   *
   * @param ctx - Schema context
   * @param entry - The one picked: a layout, Agenda in the mode its page says it opens in, or To-dos
   */
  private _pickStartingLayout(ctx: SchemaCtx, entry: StartEntry): void {
    const setup = Todos.todoSetupOf(this._config!, this._rawConfig);
    // Agenda is written by the view that draws the mode it opens in.
    const view =
      entry === 'agenda'
        ? LayoutLines.pageViewOf({ layout: 'agenda', mode: this._opensIn({ layout: 'agenda' }) })!
        : entry;
    // On a card with to-do lists the switcher's list is kept as written (spec §18.5): To-dos writes
    // `view: todos` and nothing more, a layout under it writes that layout and nothing more.
    const lists = setup.kind !== 'none';
    const start = Routing.switcherStart(this._config!);
    const data = { view: lists && setup.startsOnTodos ? 'todos' : start };
    const kept = lists
      ? undefined
      : Chips.layoutsKeptOnStart(
          this._config!,
          start,
          view as Types.EffectiveView,
          LayoutLines.agendaViews(this._config!),
        );
    const keptEntries = lists
      ? Chips.entriesKeptOnStart(this._config!, Chips.cardSwitcher(this._config!, setup), view)
      : undefined;
    const before = this._starts().wide.offered;
    // The view, the Grid notice it brings and the switcher's list it keeps are one step.
    const done = this._commit(
      this._string(ctx, 'history.change', { setting: this._string(ctx, 'view') }),
      undefined,
      () => {
        this._writeOwned(
          {
            owner: WriteFrames.CARD_OWNER,
            workspace: 'list',
            schema: START_SCHEMA,
            data,
          },
          { view },
        );
        // After the view: the field's form counts the starting layout as offered, so under
        // the old one the list would read as unchanged and write nothing.
        if (kept !== undefined) {
          this._writeFieldValue(WriteFrames.CARD_OWNER, Chips.SWITCHER_LAYOUTS_FIELD, kept);
        }
        if (keptEntries !== undefined) {
          this._writeYaml((raw) => TodoYaml.withSwitcher(raw, keptEntries));
        }
      },
    );
    // The starting layout is always one the switcher offers, so picking another can add it to
    // what the switcher offers: a line says which layouts it offers now.
    const after = this._starts().wide.offered;
    if (!done || !Starts.isDrawn(after) || after.every((each) => before.includes(each))) return;
    const layouts = EditorLocalize.formatList(
      ctx.language,
      after.map((each) => this._switcherName(each, ctx)),
      'conjunction',
    );
    this._layoutsNotice = this._string(ctx, 'layouts.offered', { layouts });
    this._say(this._layoutsNotice);
  }

  /** A layout as Layout Switcher's line names it: Agenda, any other by its option's name, To-dos too. */
  private _switcherName(layout: Chips.SwitcherChoice, ctx: SchemaCtx): string {
    return this._string(ctx, `view.option.${layout}.label`);
  }

  /** The line saying which layouts the switcher offers after a pick added one, until a change. */
  @state() private _layoutsNotice?: string;

  /** Which start the preview draws on Start & Layout Switcher, where a narrow card has its own. */
  @state() private _startPreview: 'wide' | 'narrow' = 'wide';

  /**
   * A color field's spec, for describing its value: by the field's id where it has one, else by
   * its node, the card's before an entry's, else by its name, else, for an indexed field no owner
   * draws here (a search result a gate or another layout holds back), its own.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @returns The spec; undefined for a node no spec names
   */
  private _colorSpecOf(
    field: Pick<IndexedField, 'node'> & { readonly id?: FieldId },
    ctx: SchemaCtx,
  ): Colors.ColorSpec | undefined {
    const owners = [this._cardColors(ctx), this._entryColors(ctx)];
    if (field.id !== undefined) {
      for (const { specs } of owners) {
        const spec = specs.get(field.id);
        if (spec !== undefined) return spec;
      }
    }
    const find = (match: (node: IndexedField['node']) => boolean) => {
      for (const { specs, fields } of owners) {
        for (const spec of specs.values()) {
          const node = fields.get(spec.value)?.node;
          if (node !== undefined && match(node)) return spec;
        }
      }
      return undefined;
    };
    const found =
      find((node) => node === field.node) ?? find((node) => node.name === field.node.name);
    if (found !== undefined || field.id === undefined || !('dataPath' in field)) return found;
    // A color a gate or another layout withholds here, which search still words: its own spec.
    const own = field as IndexedField;
    return Colors.colorSpecs({ fields: new Map([[own.id, own]]) }).get(own.id);
  }

  /**
   * Words a value a field cannot word itself, for a section row's summary: an action by Home
   * Assistant's name for it, an entity by its name.
   *
   * @param field - The field
   * @param value - Its value
   * @returns The words, or `undefined` to leave the pair out
   */
  private _describe = (field: Pick<IndexedField, 'node'>, value: unknown): string | undefined => {
    const selector = field.node.selector;
    const ctx = this._ctx;
    const spec = Colors.isColorNode(field.node) ? this._colorSpecOf(field, ctx) : undefined;
    if (spec !== undefined) {
      return Colors.describeColor(value, spec, ctx.language, { haName: this._haColorName });
    }
    if ('ui_action' in selector) {
      // An explicit `null` runs nothing, as the card reads it: worded Nothing, as Home Assistant
      // words the action that does nothing.
      if (value === null) {
        const key = `${HA_ACTION_LABEL_PREFIX}none`;
        const words = this.hass?.localize?.(key);
        return typeof words === 'string' && words !== '' && words !== key
          ? words
          : this._string(ctx, 'value.nothing');
      }
      const action = Helpers.isConfigBlock(value) ? value.action : undefined;
      if (typeof action !== 'string') return undefined;
      // A day's `overlay`, which v7.2's betas took, runs nothing: not named as though it did.
      if (field.node.name === 'day_tap_action' && action === Constants.OVERLAY_ACTION) {
        return this._string(ctx, 'value.from_yaml', { value: action });
      }
      const key = `${HA_ACTION_LABEL_PREFIX}${action}`;
      const words = withCardActionLabels(this.hass, this._ctx.language)?.localize?.(key);
      if (typeof words === 'string' && words !== '' && words !== key) return words;
      // Before Home Assistant has named it, the card's own action by the editor's name for it.
      return LABELED_ACTIONS.includes(action)
        ? this._string(ctx, cardActionLabelKey(action))
        : undefined;
    }
    // Calendars in Year, by their names; no list is every one.
    if (field.node.name === 'sources') {
      const entries = sourceEntries(this._config!.entities);
      return showsEverything(entries, value)
        ? this._string(ctx, 'year.sources.every')
        : yearCalendars(entries, value)
            .map((id) => this._calendarName(id))
            .join(', ');
    }
    // On Which Devices, once Only Some holds conditions.
    if (field.node.name === 'devices' && IdleReturn.holdsConditions(value)) {
      return this._conditionCount(ctx, Array.isArray(value) ? value.length : 1);
    }
    // What Returns, in the order the parts are offered, then what the card passes over.
    if (field.node.name === 'to' && 'select' in selector) {
      const named = IdleReturn.namedParts(value);
      const words = [
        ...RETURN_PARTS.filter((part) => named.includes(part)).map((part) =>
          this._string(ctx, `idle_return.to.option.${part}.label`),
        ),
        ...IdleReturn.unknownParts(value).map((each) =>
          this._string(ctx, 'value.from_yaml', { value: String(each) }),
        ),
      ];
      return words.length > 0
        ? words.join(Summary.SUMMARY_SEPARATOR)
        : this._string(ctx, 'value.nothing');
    }
    // `some` is the answer's name here and nothing the card reads.
    if (field.node.name === 'devices' && value === 'some') {
      return this._string(ctx, 'value.from_yaml', { value });
    }
    if ('entity' in selector && typeof value === 'string' && value !== '') {
      return Entities.entityDisplayName(value, this.hass);
    }
    // A list of entities, each by its name.
    if ('entity' in selector && Array.isArray(value) && value.length > 0) {
      return value.map((each) => Entities.entityDisplayName(String(each), this.hass)).join(', ');
    }
    return undefined;
  };

  /**
   * The line saying the card's language could not load, so the editor shows English: its file is
   * missing, stale or out of reach (`translations/loader.ts`). A reload once the connection is back
   * asks for it again.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderLanguageFailed(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const asked = LanguageCodes.getEffectiveLanguage(this._config!.language, this.hass?.locale);
    if (!EditorLanguages.editorLanguageFailed(asked)) return nothing;
    const name =
      EditorLocalize.lookup(ctx.language, `language_mode.option.${asked}.label`) ?? asked;
    return html`<p class="hint language-failed" role="status">
      ${this._string(ctx, 'notices.language_failed', { language: name })}
    </p>`;
  }

  /**
   * The overview: notices, Quick Setup's banner, the filter bar, then either what a query finds,
   * grouped by page, or Calendars, Whole Card's rows, Layouts and More.
   *
   * @param ctx - Schema context
   * @param chassis - The chassis schemas
   * @returns The overview
   */
  private _renderOverview(ctx: SchemaCtx, chassis: Subforms.ChassisSchemas): TemplateResult {
    const t = this._t(ctx);
    const { present } = this._drawing!;
    const head = html`${this._renderLanguageFailed(ctx)} ${this._renderDetails(ctx)}
    ${this._renderNoticesRow(ctx)}
    ${
      this._banner
        ? Overview.quickSetupBanner(t, this._openQuickSetup, () => {
            this._banner = false;
            // The banner leaves with the button pressed: focus goes to what follows it, the
            // search field, rather than back to the top of the page.
            void this._focusSearchField();
          })
        : nothing
    }
    ${this._renderPickBanner(ctx)}
    ${
      this._searchFrom === undefined || this._resultsLeft !== undefined
        ? nothing
        : PageView.backToPage(
            this._string(ctx, 'search.back_to', { place: this._searchFrom.name }),
            this._back,
          )
    }
    ${this._renderFilterBar(ctx, chassis)}`;

    // One template whatever the query, so the filter bar above it is never drawn anew and the
    // search field keeps focus as the first character turns the overview into results.
    return html`<div class="overview">
      ${head} ${this._jumpDrawn() ? nothing : this._renderReturn(ctx)}
      ${this._renderOverviewBody(ctx, present)}
    </div>`;
  }

  /**
   * What the overview draws below its filter bar: what a query finds, or Calendars, Whole Card's
   * rows, Layouts and More. Its results follow the layout the card opens in, or the page Search
   * Settings was pressed on (`_workspace`).
   *
   * @param ctx - Schema context
   * @param present - The fields built here
   * @returns The body
   */
  private _renderOverviewBody(
    ctx: SchemaCtx,
    present: ReadonlyMap<FieldId, IndexedField>,
  ): TemplateResult {
    const t = this._t(ctx);
    if (Filter.hasQuery(this._filter) && this._resultsLeft === undefined) {
      // The preview line stays above the results.
      return html`${this._renderPreviewLine(ctx)} ${this._renderResults(ctx, present)}`;
    }
    // Calendars, then what the whole card shares, then the layouts, each a page of its own. Each
    // row says what its page holds, not the values it holds.
    const wholeRows = wholeCardPages().map((page) => this._pageRow(page, ctx));
    // Calendars & Lists first: every calendar and list, under the profile it is in (DESIGN §8).
    return html`${this._renderProfiles(ctx)}
    ${Overview.rowGroup(
      t('overview.whole_card'),
      wholeRows,
      html`<p class="hint frame-hint">${t('overview.whole_card.hint')}</p>`,
    )}
    ${this._renderOpening(ctx)} ${this._renderLayouts(ctx)}
    ${Overview.rowGroup(t('overview.more'), [
      Overview.navRow(
        {
          key: 'more:audit',
          iconPath: mdiFormatListChecks,
          title: t('more.audit'),
          summary: t('more.audit_note'),
        },
        () => this._open({ kind: 'audit' }, 'more:audit'),
      ),
      Overview.exampleRow(t, this._openQuickSetup),
    ])}`;
  }

  /**
   * A layout's name in a sentence: List, Day Cards, Grid, Month, or Layout Defaults.
   *
   * @param workspace - The layout, `shared` for Layout Defaults
   * @param ctx - Schema context
   * @returns The name
   */
  private _layoutTitle(
    workspace: Workspace.EditorWorkspace | Workspace.Scope,
    ctx: SchemaCtx,
  ): string {
    return workspace === 'shared'
      ? this._string(ctx, 'layouts.defaults')
      : this._string(ctx, `view.option.${workspace}.label`);
  }

  /**
   * The same where the name stands on its own: "Agenda · List" (`schemas/layout.ts` › `layoutName`).
   *
   * @param workspace - The layout, `shared` for Layout Defaults
   * @param ctx - Schema context
   * @returns The name
   */
  private _layoutPlace(
    workspace: Workspace.EditorWorkspace | Workspace.Scope,
    ctx: SchemaCtx,
  ): string {
    return workspace === 'shared' || workspace === 'agenda'
      ? this._layoutTitle(workspace, ctx)
      : layoutName(ctx.language, workspace);
  }

  /**
   * The overview header's ⋯ menu: Show Every Setting and Show YAML Option Names, each a checkbox
   * item with its line under it. Turning one over writes this browser's preferences and nothing to
   * the card, and leaves the menu open.
   *
   * @param ctx - Schema context
   * @returns The menu button
   */
  private _renderPrefsMenu(ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const item = (key: keyof Prefs.Prefs, label: string, note: string): MenuView.MenuCheck => ({
      key,
      label,
      note,
      checked: this._prefs[key],
      onToggle: () => {
        this._prefs = { ...this._prefs, [key]: !this._prefs[key] };
        Prefs.writePrefs(this._prefs);
      },
    });
    return MenuView.prefsMenu({
      name: t('prefs.menu'),
      open: this._prefsOpen,
      // Every page draws every setting, so Show YAML Option Names is the one preference left.
      items: [item('yaml', t('prefs.yaml'), t('prefs.yaml_note'))],
      onOpen: (open, at) => {
        this._prefsOpen = open;
        if (open && at !== undefined) {
          void this.updateComplete.then(() => MenuView.focusMenuItem(this.shadowRoot!, at));
        }
      },
    });
  }

  /**
   * The jump list's index for this render, built again only when what it reads has changed.
   *
   * @param ctx - Schema context
   * @param present - The fields built here
   * @returns The index
   */
  private _searchIndex(
    ctx: SchemaCtx,
    present: ReadonlyMap<FieldId, IndexedField>,
  ): ReadonlyArray<Search.SearchEntry> {
    const deps = [
      present,
      this._config,
      this._rawConfig,
      this._pending,
      this._added,
      ctx.workspace ?? ctx.view,
      this._entryWorkspace(),
      ctx.language,
      this._entryKeys.join(),
      this._buttonKeys.join(),
      this._todoListKeys.join(),
      this.hass?.states,
      // Action values are worded through it, and Home Assistant loads its strings late.
      this.hass?.localize,
    ];
    const kept = this._indexKept;
    if (kept && kept.deps.every((each, at) => each === deps[at])) return kept.index;
    const owners = (forms: ReadonlyArray<Search.SearchOwner>) =>
      forms.filter(({ schema }) => Filter.hasFields(schema));
    const index = Search.buildSearchIndex({
      ...ctx,
      hass: this.hass,
      present,
      plan: this._planCtx(ctx),
      data: this._formData(),
      dataForAll: (workspace) =>
        this._dataIn(workspace, Modes.editedIn(Workspace.scopeOf(workspace), undefined)),
      rawForAll: (workspace) =>
        this._seen(Modes.editedIn(Workspace.scopeOf(workspace), undefined)).raw,
      entries: owners(this._entrySchemas(ctx)),
      entryWorkspace: this._entryWorkspace(),
      buttons: Config.resolveToolbar(ctx.config).show
        ? owners(this._buttonSchemas(this._buttonSubform(ctx)))
        : [],
      lists: this._searchLists(),
      own: (id) =>
        [
          ...Modes.MODE_SCOPES.flatMap((scope) =>
            this._modeOwn(id, Modes.placesIn(scope), this._ctxIn(Workspace.workspacesOf(scope)[0])),
          ),
          ...this._modeOwn(id, Modes.placesOf('year'), ctx),
        ].filter(({ place }) => place !== this._place),
      t: this._t(ctx),
      describe: this._describe,
    });
    this._indexKept = { deps, index };
    return index;
  }

  /**
   * The to-do lists search finds a page of, each with its key: on a card with lists alone, so a
   * card without lists searches exactly what it did.
   *
   * @returns The lists, or undefined
   */
  private _searchLists():
    ReadonlyArray<{ entry: unknown; key: number; index: number }> | undefined {
    if (!Todos.todosApply(this._config!)) return undefined;
    const state = this._todoListState();
    return TodoList.listRows(state).map((row) => ({
      entry: state.todo_lists[row.index],
      key: row.key,
      index: row.index,
    }));
  }

  /**
   * What a query finds, as the jump list: the count, the scope its values are for, Edit Here,
   * and a row per result, which opens it where it is drawn; with Edit Here on, each card setting
   * found is its live control instead.
   *
   * @param ctx - Schema context
   * @param present - The fields built here
   * @returns The results, or the lines saying nothing matches
   */
  private _renderResults(
    ctx: SchemaCtx,
    present: ReadonlyMap<FieldId, IndexedField>,
  ): TemplateResult {
    const query = this._filter.query.trim();
    const t = this._t(ctx);
    const hits = Search.search(this._searchIndex(ctx, present), query, ctx.language);
    if (hits.length === 0) {
      this._resultStatus = `${t('filter.no_matches', { query })} ${t('search.hint')}`;
      return this._renderNoMatches(ctx);
    }
    // Counted as listed: one field of several calendars is one result (the D05 manifest).
    const items = Search.collapse(hits);
    this._resultStatus = t('search.results', {
      query,
      count: items.length,
    });
    const pctx = this._planCtx(ctx);
    const layoutOf = this._resultLayouts(ctx, present);
    const rows = items.map((item): SearchView.ResultItem => {
      if (item.kind === 'calendars') return this._calendarsResult(item, query, ctx);
      const { hit } = item;
      const { entry } = hit;
      const { target, status } = entry;
      if (this._editHere && target.kind === 'field' && target.place === undefined) {
        // Card Height on a card of lists alone is edited as Card & Header draws it, in Layout
        // Defaults' scope: the height that card reads, whatever layout its YAML names.
        const copy = Plan.atTodoOnlyCopy(target.id, this._config!);
        const fctx = copy ? this._ctxIn('shared') : ctx;
        const index = copy ? buildFieldIndex(fctx) : undefined;
        const field = index ? index.fields.get(target.id) : present.get(target.id);
        const fpctx: Plan.PlanCtx = index
          ? { ...this._planCtx(fctx), present: index, page: 'card_header' }
          : pctx;
        const appearance = Plan.appearanceOf(target.id);
        if (field && appearance && (status.kind === 'live' || status.kind === 'add')) {
          const layout = layoutOf(entry);
          return {
            kind: 'field',
            key: `edit:${target.id}`,
            crumbs: layout === undefined ? entry.crumbs : [...entry.crumbs, layout],
            field: this._renderField(field, fctx, {
              ...(this._monthStartDateShow(field, fctx) ??
                this._fieldShow(field, appearance, fpctx, fctx, CARD)),
              alone: true,
            }),
          };
        }
      }
      return { kind: 'row', row: this._resultRow(hit, query, ctx, layoutOf(entry)) };
    });
    return SearchView.resultList(
      {
        status: this._resultStatus,
        editHere: {
          label: this._editHere ? t('search.show_list') : t('search.edit_here'),
          pressed: this._editHere,
          onToggle: () => {
            this._editHere = !this._editHere;
          },
        },
      },
      rows,
    );
  }

  /**
   * Names the layout a card setting's result holds its value for, where layouts hold different
   * values for it: the scope its page opens in, "Grid" or "All Layouts". Where every layout reads
   * the same, the value needs no layout, and nor does a setting of the whole card or a calendar's.
   *
   * @param ctx - Schema context
   * @param present - The fields built here
   * @returns The namer: the layout's name, or `undefined`
   */
  private _resultLayouts(
    ctx: SchemaCtx,
    present: ReadonlyMap<FieldId, IndexedField>,
  ): (entry: Search.SearchEntry) => string | undefined {
    const workspace = this._workspace;
    const data = new Map<Workspace.EditorWorkspace, Record<string, unknown>>();
    const read = (each: Workspace.EditorWorkspace, field: IndexedField): unknown => {
      let values = data.get(each);
      if (values === undefined) {
        values = Routing.workspaceFormData(this._config!, each, this._pending);
        data.set(each, values);
      }
      return Routing.atPath(values, field.dataPath, field.node.name);
    };
    return (entry) => {
      const { target, status } = entry;
      if (target.kind !== 'field' || (status.kind !== 'live' && status.kind !== 'add')) {
        return undefined;
      }
      if (target.place !== undefined) return this._modeName(target.place, ctx);
      const field = present.get(target.id);
      // A whole-card setting holds one value, however a layout reads it: Month reads Tomorrow and
      // Start of Week as Today. So does Card Height on a card of lists alone, which reads no
      // layout's own.
      if (
        field === undefined ||
        keepsNoLayoutCopy(field.id) ||
        Plan.atTodoOnlyCopy(field.id, this._config!)
      ) {
        return undefined;
      }
      const here = read(workspace, field);
      const differs = ViewConfig.VIEWS.some((view) => !Value.deepEqual(read(view, field), here));
      if (!differs) return undefined;
      return this._place === undefined || !Modes.readsField(field, this._place)
        ? this._layoutTitle(Workspace.scopeOf(workspace), ctx)
        : this._modeName(this._place, ctx);
    };
  }

  /**
   * The `data-focus` key of a result's row.
   *
   * @param target - What it opens
   * @returns The key
   */
  private _resultKey(target: Search.SearchTarget): string {
    switch (target.kind) {
      case 'field':
        return `result:${target.id}${target.place === undefined ? '' : `@${target.place.mode}`}`;
      case 'page':
        return `result:page:${target.page}`;
      case 'ha-tab':
        return `result:ha:${target.tab}`;
      case 'split':
        return `result:${Search.SPLIT_GROUP}:${target.key}`;
      case 'rules':
        return `result:${Search.RULES_GROUP}:${target.key}`;
      case 'overview':
        return `result:overview:${target.block}`;
      case 'todo-list':
        return `result:todo-list:${target.key}`;
      case 'profile':
        return target.setting === undefined
          ? `result:profile:${target.id}`
          : `result:profile-${target.setting}:${target.id}`;
      default:
        return `result:${target.id}:${target.key}`;
    }
  }

  /**
   * One result's row: its label with the query marked, where it is, its value, where the value
   * comes from and, with Show YAML Option Names on, its YAML path, its tag and the phrase a
   * helper-only match was found by. It is one action: choosing a setting not shown yet adds it.
   *
   * @param hit - The result
   * @param query - The query
   * @param ctx - Schema context
   * @returns The row
   */
  private _resultRow(
    hit: Search.SearchHit,
    query: string,
    ctx: SchemaCtx,
    layout?: string,
  ): SearchView.ResultRow {
    const t = this._t(ctx);
    const { entry } = hit;
    const key = this._resultKey(entry.target);
    const open = entry.target.kind === 'ha-tab' ? undefined : () => this._chooseResult(entry, key);
    return {
      key,
      label: entry.label,
      marks: Search.highlight(entry.label, query, ctx.language),
      crumbs: entry.crumbs,
      meta: this._resultMeta(entry, ctx, layout),
      tag: entry.tag,
      phrase: hit.phrase ? { template: t('search.help_phrase'), ...hit.phrase } : undefined,
      onOpen: open,
    };
  }

  /**
   * A result's line under its breadcrumb: its value, where the value comes from, and its YAML
   * path while Show YAML Option Names is on.
   *
   * @param entry - The result
   * @param ctx - Schema context
   * @param layout - The layout its value is for, where layouts differ (`_resultLayouts`)
   * @returns The line
   */
  private _resultMeta(entry: Search.SearchEntry, ctx: SchemaCtx, layout?: string): string {
    return [
      layout === undefined || entry.value === undefined || entry.value === ''
        ? entry.value
        : this._string(ctx, 'search.value_in', { layout, value: entry.value }),
      entry.words,
      entry.yamlPath === '' || !this._prefs.yaml
        ? undefined
        : this._string(ctx, 'search.yaml', { path: entry.yamlPath }),
    ]
      .filter((part) => part !== undefined && part !== '')
      .join(' · ');
  }

  /**
   * One field of several calendar entries, folded into one result: how many set it, and, opened,
   * a row per entry with its value, its source words and Go to Setting.
   *
   * @param item - The folded result
   * @param query - The query
   * @param ctx - Schema context
   * @returns The result
   */
  private _calendarsResult(
    item: Extract<Search.ResultItem, { kind: 'calendars' }>,
    query: string,
    ctx: SchemaCtx,
  ): SearchView.ResultItem {
    const t = this._t(ctx);
    const [first] = item.hits;
    const set = item.hits.filter(({ entry }) => entry.stored).length;
    const open = this._openResults.has(item.id);
    const key = `result:${item.id}`;
    return {
      kind: 'calendars',
      row: {
        key,
        label: first.entry.label,
        marks: Search.highlight(first.entry.label, query, ctx.language),
        // Each calendar's trail opens with its profile and its own name (`search.ts`), which a
        // row for them all leaves to the rows it opens to.
        crumbs: [this._string(ctx, CALENDARS_BLOCK.titleKey), ...first.entry.crumbs.slice(2)],
        meta:
          first.entry.target.kind === 'split' || first.entry.target.kind === 'rules'
            ? t('calendars.entries', { count: item.hits.length })
            : set === 0
              ? t('search.calendars_none')
              : t('search.calendars_set', { count: set }),
        phrase: first.phrase ? { template: t('search.help_phrase'), ...first.phrase } : undefined,
        onOpen: () => {
          const next = new Set(this._openResults);
          if (open) next.delete(item.id);
          else next.add(item.id);
          this._openResults = next;
        },
      },
      expanded: open,
      entries: open
        ? item.hits.map(({ entry }) => {
            const subKey = this._resultKey(entry.target);
            return {
              key: subKey,
              label: entry.crumbs[1] ?? entry.crumbs[0],
              crumbs: entry.crumbs,
              meta: this._resultMeta(entry, ctx),
              tag: entry.tag,
              go: t('audit.go_setting'),
              onOpen: () => this._chooseResult(entry, subKey),
            };
          })
        : [],
    };
  }

  /**
   * Chooses a result: a setting shown or waiting in an Add row opens at the field,
   * added where it waited; one a gate withholds opens at the setting that allows it; one stored
   * but not in use opens at its gate line's Reset; another layout's switches the scope first; a
   * page opens; Split This Calendar opens its entry's page at its row, and the calendar list the
   * overview at the list. Home Assistant's tabs open nothing.
   *
   * @param entry - The result
   * @param focusKey - Its row's `data-focus` key, which Back restores focus to
   */
  private _chooseResult(entry: Search.SearchEntry, focusKey: string): void {
    const { target, status } = entry;
    const ctx = this._ctx;
    if (target.kind === 'ha-tab') return;
    if (target.kind === 'field' && target.place !== undefined) {
      if (status.kind === 'inactive') this._openInactive(entry, target, focusKey);
      else this._openInMode(target.id, entry.label, target.place, focusKey, true);
      return;
    }
    // What waits on a calendar the card does not have opens the overview's Calendars block, where
    // Add Calendar is, not a field or a block that no page draws.
    if (status.kind === 'gated' && status.by === HAS_CALENDAR.field) {
      this._chooseResult(
        {
          ...entry,
          target: { kind: 'overview', block: 'calendars' },
          label: this._string(ctx, CALENDARS_BLOCK.titleKey),
          status: { kind: 'live' },
        },
        focusKey,
      );
      return;
    }
    if (target.kind === 'todo-list') {
      this._leaveResults({ kind: 'todo_list', key: target.key }, focusKey);
      void this._afterMove();
      return;
    }
    if (target.kind === 'profile') {
      // Hidden by Default waits on this profile's own Show switch, which the page still draws.
      // Opening the calendar's field would leave the profile that holds the switch.
      if (
        status.kind === 'gated' &&
        status.by === 'calendar:show_in_legend' &&
        target.setting === 'hidden_by_default'
      ) {
        this._leaveResults({ kind: 'profile', id: target.id }, focusKey);
        void this._afterMove().then(() => {
          Focus.focusFirst(this.renderRoot, [Focus.byFocusKey('profile-filter')]);
          this._say(
            this._string(ctx, 'search.needs_said', {
              label: entry.label,
              needs: entry.needs ?? '',
            }),
          );
        });
        return;
      }
      // A setting the page does not draw opens the control that allows it. The profile page is
      // not visited: it has no such control, and the later branches take a field target only.
      if (status.kind === 'gated' || status.kind === 'inactive') {
        const by = status.by;
        const field =
          this._drawing!.present.get(by) ??
          universeIndex(ctx.language, this._workspace).fields.get(by);
        const page = Plan.atTodoOnlyCopy(by, this._config!) ? 'card_header' : placementOf(by)?.page;
        this._openResult(
          {
            target: {
              kind: 'field',
              id: by,
              page:
                page === 'overview' || page === 'entry' || page === 'todo_list' ? undefined : page,
            },
            label: field ? fieldLabel(field, ctx.language) : by,
          },
          focusKey,
          true,
          () =>
            this._string(ctx, 'search.needs_said', {
              label: entry.label,
              needs: entry.needs ?? '',
            }),
        );
        return;
      }
      this._leaveResults({ kind: 'profile', id: target.id }, focusKey);
      // A setting's row lands on its control, as a field's result does.
      void this._afterMove().then(() => {
        if (target.focus !== undefined) {
          Focus.focusFirst(this.renderRoot, [Focus.byFocusKey(target.focus)]);
        }
      });
      return;
    }
    if (target.kind === 'page') {
      this._leaveResults(this._scoped({ kind: 'page', page: target.page }), focusKey);
      void this._afterMove().then(() => {
        if (target.focus === undefined) return;
        Focus.focusFirst(this.renderRoot, [Focus.byFocusKey(target.focus)]);
        this._say(this._string(ctx, 'search.showing', { label: entry.label }));
      });
      return;
    }
    if (target.kind === 'split' || target.kind === 'rules' || target.kind === 'overview') {
      if (target.kind !== 'overview') {
        this._leaveResults({ kind: 'entry', key: target.key }, focusKey);
      } else {
        // The overview draws its list in place of the results, which Return to Results restores.
        this._resultsLeft = {
          route: this._nav.route,
          scrollTop: Focus.scrollPosition(this),
          focusKey,
          search: { query: this._filter.query, editHere: this._editHere },
        };
        this._jump = undefined;
      }
      void this.updateComplete.then(() => {
        const root = this.renderRoot;
        const place =
          target.kind === 'split'
            ? root.querySelector<HTMLElement>(Focus.byFocusKey('split-row'))
            : target.kind === 'rules'
              ? root.querySelector<HTMLElement>('[data-rules] > .rules-title')
              : root.querySelector<HTMLElement>(
                  // Calendars & Lists holds its heading in a row with Add and Move & Copy.
                  `[data-heading="${target.block}"] > .heading, [data-heading="${target.block}"] > .profiles-head > .heading`,
                );
        if (place) {
          Focus.scrollToTopSettled(this, place);
          place.focus({ preventScroll: true });
        }
        this._say(this._string(ctx, 'search.showing', { label: entry.label }));
      });
      return;
    }
    switch (status.kind) {
      case 'other-layout': {
        // Another layout's setting opens on that layout's page for its topic.
        const views = status.views as ReadonlyArray<Workspace.EditorWorkspace>;
        this._openResult(
          { target, label: entry.label },
          focusKey,
          true,
          () =>
            this._string(ctx, 'search.showing_in', {
              label: entry.label,
              layout: this._layoutTitle(Workspace.scopeOf(views[0]), ctx),
            }),
          views[0],
        );
        return;
      }
      case 'gated':
      case 'inactive': {
        // A value the overview's own setting holds back is opened at that setting: the overview
        // draws no gate lines.
        if (status.kind === 'inactive' && (target.kind !== 'field' || target.page)) {
          this._openInactive(entry, target, focusKey);
          return;
        }
        const by = status.by;
        const labelOf = (id: FieldId): string => {
          const field =
            this._drawing!.present.get(id) ??
            universeIndex(ctx.language, this._workspace).fields.get(id);
          return field ? fieldLabel(field, ctx.language) : id;
        };
        // Card Height, which a card of lists alone keeps on Card & Header, opens there too.
        const page = Plan.atTodoOnlyCopy(by, this._config!) ? 'card_header' : placementOf(by)?.page;
        const gateTarget: Search.FieldTarget =
          target.kind === 'entry-field' && by.startsWith('calendar:')
            ? { kind: 'entry-field', id: by, key: target.key }
            : {
                kind: 'field',
                id: by,
                page:
                  page === 'overview' || page === 'entry' || page === 'todo_list'
                    ? undefined
                    : page,
              };
        // A calendar's option waiting on a card setting reads it in the calendar page's own
        // workspace, so the setting opens there, whatever layout the search began in.
        const prereqScope =
          target.kind === 'entry-field' && gateTarget.kind === 'field'
            ? this._entryWorkspace()
            : undefined;
        this._openResult(
          { target: gateTarget, label: labelOf(by) },
          focusKey,
          true,
          () =>
            this._string(ctx, 'search.needs_said', {
              label: entry.label,
              needs: entry.needs ?? '',
            }),
          prereqScope,
        );
        return;
      }
      default:
        this._openResult(
          { target, label: entry.label },
          focusKey,
          true,
          status.kind === 'add'
            ? () => this._string(ctx, 'announce.added', { label: entry.label })
            : undefined,
          undefined,
          // A path naming a mode opens the setting in it, where the mode has it.
          this._modeWith(target),
        );
    }
  }

  /** The mode searched, where its page draws a setting; undefined for the page of all of them. */
  private _modeWith(target: Search.FieldTarget): Mode | undefined {
    const place = this._place;
    const field =
      target.kind === 'field'
        ? universeIndex('en', this._workspace).fields.get(target.id)
        : undefined;
    return place && field && Modes.readsField(field, place) ? place.mode : undefined;
  }

  /**
   * Opens a value stored but not in use at its gate line, on its page, focused on the line's
   * Reset, or on the line itself where the value is All Layouts'.
   *
   * @param entry - The result
   * @param target - What it opens: a field on a page, or an entry's field
   * @param focusKey - Its row's `data-focus` key
   */
  private _openInactive(
    entry: Search.SearchEntry,
    target: Search.FieldTarget,
    focusKey: string,
  ): void {
    const ctx = this._ctx;
    const route: Navigation.Route =
      target.kind === 'entry-field'
        ? this._entryRoute(target.key)
        : target.kind === 'todo-list-field'
          ? { kind: 'todo_list', key: target.key }
          : { kind: 'page', page: (target.kind === 'field' && target.page) || 'card_header' };
    const place = target.kind === 'field' ? target.place : undefined;
    this._leaveResults(
      place && route.kind === 'page'
        ? {
            ...route,
            ...(place.layout !== 'year' && {
              scope: Workspace.scopeOf(LayoutLines.pageViewOf(place)!),
            }),
            mode: place.mode,
          }
        : route,
      focusKey,
    );
    void this.updateComplete.then(() => {
      const line = Focus.focusFirst(this.renderRoot, [
        Focus.byFocusKey(`reset:${target.id}`),
        Focus.byFocusKey(`inactive:${target.id}`),
        '.page-title',
      ]);
      if (line) Focus.scrollToTopSettled(this, line);
      this._say(this._string(ctx, 'search.showing', { label: entry.label }));
    });
  }

  /**
   * Opens a place from the results, which Return to Results and Back come back to.
   *
   * @param to - Where to go
   * @param focusKey - The result's `data-focus` key
   */
  private _leaveResults(to: Navigation.Route, focusKey: string): void {
    const from: Navigation.TrailEntry = {
      route: this._nav.route,
      scrollTop: Focus.scrollPosition(this),
      focusKey,
      search: { query: this._filter.query, editHere: this._editHere },
    };
    this._closeDisclosures();
    this._nav = Navigation.go(this._nav, this._scoped(to), from, 'push', this._routeOwner);
    this._jump = this._resultsLeft = undefined;
  }

  /**
   * What a page of all of Agenda draws beside what List's panels build: the few settings Day Cards has
   * to itself, in Columns' (`_otherWorkspace`).
   *
   * @param page - The page
   * @param ctx - The page's context
   * @returns The headings' plans of those alone, and what they are drawn from; undefined elsewhere
   */
  private _pageRest(page: PageDef, ctx: SchemaCtx): PageRest | undefined {
    const workspace = this._otherWorkspace(ctx);
    if (workspace === undefined) return undefined;
    const octx = this._ctxIn(workspace);
    const index = buildFieldIndex(octx);
    const ids = new Set(
      page.headings
        .flatMap((heading) => heading.fields.map(([id]) => id))
        .filter((id) => isOfOther(id, ctx.workspace!, workspace)),
    );
    const pctx: Plan.PlanCtx = { ...this._planCtx(octx), present: index, page: page.id };
    const only = <T extends { readonly id: FieldId }>(items: ReadonlyArray<T>): T[] =>
      items.filter(({ id }) => ids.has(id));
    return {
      ids,
      ctx: octx,
      pctx,
      present: new Map([...index.fields].filter(([id]) => ids.has(id))),
      data: this._dataIn(workspace),
      headings: Plan.planPage(page, pctx).headings.map((plan) => ({
        heading: plan.heading,
        live: only(plan.live),
        add: plan.add.filter((item) => item.kind === 'field' && ids.has(item.id)),
        gated: only(plan.gated),
        inactive: only(plan.inactive),
        references: [],
      })),
    };
  }

  /**
   * What a page draws under its header: each heading planned by `plan.ts`, what the
   * page holds besides its fields (the toolbar's own buttons, the column width table).
   *
   * @param page - The page
   * @param ctx - Schema context
   * @returns The body
   */
  private _renderPageBody(page: PageDef, ctx: SchemaCtx): unknown[] {
    // The page being drawn, so a copy of a whole-card setting on a topic says Whole Card.
    const pctx: Plan.PlanCtx = { ...this._planCtx(ctx), page: page.id };
    const other = this._pageRest(page, ctx);
    const own = Plan.planPage(page, pctx).headings;
    const headings =
      other === undefined ? own : own.map((plan, at) => withRest(plan, other.headings[at]));
    const present =
      other === undefined
        ? this._drawing!.present
        : new Map([...this._drawing!.present, ...other.present]);
    const { place } = ctx;
    const parts = this._renderHeadings(
      headings,
      pctx,
      ctx,
      CARD,
      present,
      { card: other === undefined ? this._formData() : { ...other.data, ...this._formData() } },
      (field, show) => this._renderField(field, this._ctxOf(field.id, ctx), show),
      (heading) =>
        heading.extras?.includes('own-buttons')
          ? this._renderToolbarButtons(ctx)
          : heading.extras?.includes('full-size-lines')
            ? this._renderFullSizeLines(ctx)
            : heading.extras?.includes('start-widths')
              ? this._renderStartWidths(ctx)
              : heading.extras?.includes('start-modes')
                ? this._renderStartModes(ctx)
                : heading.extras?.includes('lane-spaces')
                  ? this._renderLaneSpaces(ctx)
                  : heading.extras?.includes('other-starts')
                    ? this._renderOtherStarts(ctx)
                    : heading.extras?.includes('endless-columns')
                      ? this._renderEndlessColumns(ctx)
                      : nothing,
      other,
    );
    // The tables of what a width draws follow Minimum Day Width, so a mode without one has none.
    const sizes = place === undefined || Modes.readsLine('min_day_width', place);
    if (page.id === 'size_spacing' && sizes && !pctx.onlySet) {
      const layout = PANELS.find((panel) => panel.id === 'layout')!;
      parts.push(...(layout.extras?.(ctx) ?? []).map((extra) => this._renderExtra(extra)));
    }
    if (TODO_PAGES.has(page.id)) parts.push(...this._renderTodosPageHints(ctx));
    if (START_PAGES.has(page.id)) parts.push(this._renderNarrowHint(ctx));
    if (pctx.onlySet && place !== undefined && parts.length === 0) {
      const mode = this._modeName(place, ctx);
      parts.push(ModeBar.nothingApart(this._string(ctx, 'modes.only_none', { mode })));
    }
    return parts;
  }

  /**
   * Narrower Than's hint: a width written as something the card cannot read, so it goes by its own.
   *
   * @param ctx - Schema context
   * @returns The hint, or nothing
   */
  private _renderNarrowHint(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const line = LayoutLines.otherLines(this._rawConfig).find(
      ({ path }) => path.slice(1).join('.') === 'narrow.below',
    );
    if (line === undefined) return nothing;
    const setting = this._string(ctx, 'narrow.below');
    return CalendarView.hintLine(
      this._string(ctx, 'hint.narrow_below_invalid', {
        setting,
        value: JSON.stringify(line.value),
        used: `${NARROW_BELOW} px`,
      }),
      true,
      [
        {
          label: this._string(ctx, 'reset.reset'),
          name: this._string(ctx, 'reset.named', { label: setting }),
          focus: 'narrow-reset',
          onPress: () =>
            this._hintAction(
              'narrow-reset',
              () =>
                this._commit(this._string(ctx, 'history.reset', { setting }), undefined, () =>
                  this._applyReset({ kind: 'path', path: line.path }, []),
                ),
              () => ['[data-field="card:narrow.below"]', '[data-field="card:narrow.view"]'],
            ),
        },
      ],
      'narrow-below',
    );
  }

  /**
   * The To-dos page's hints (spec §18.6): To-dos missing from the switcher, with Add To-dos to
   * Switcher, and a lock written as something other than on or off, which the card reads as on, with
   * Reset.
   *
   * @param ctx - Schema context
   * @returns The hints
   */
  private _renderTodosPageHints(ctx: SchemaCtx): unknown[] {
    const hints: unknown[] = [this._renderSwitcherHint(ctx, 'page')];
    const todos = this._rawConfig.todos;
    if (!Helpers.isConfigBlock(todos)) return hints;
    for (const name of ['allow_edit', 'allow_delete'] as const) {
      const value = todos[name];
      if (value === undefined || typeof value === 'boolean') continue;
      const id = `card:todos.${name}`;
      const setting =
        name === 'allow_edit'
          ? this._string(ctx, 'todos.allow_edit')
          : this._string(ctx, 'todos.allow_delete');
      hints.push(
        CalendarView.hintLine(
          this._string(ctx, 'hint.todos_lock_invalid', {
            setting,
            value: JSON.stringify(value),
          }),
          true,
          [
            {
              label: this._string(ctx, 'reset.reset'),
              name: this._string(ctx, 'reset.named', { label: setting }),
              focus: `lock-reset:${name}`,
              onPress: () =>
                this._hintAction(
                  `lock-reset:${name}`,
                  () =>
                    this._commit(
                      this._string(ctx, 'history.reset', { setting }),
                      undefined,
                      () => this._applyReset({ kind: 'path', path: ['todos', name] }, [id]),
                      `field:${id}`,
                    ),
                  () => [`[data-field="${CSS.escape(id)}"]`],
                ),
            },
          ],
          `lock:${name}`,
        ),
      );
    }
    return hints;
  }

  /**
   * A heading's chips of one kind: the event parts, or the toolbar's controls.
   *
   * A chip is drawn where its field is offered in the scope at all (`chips.ts` › `inScope`), so
   * Now is absent in Grid and a line says so. A part offered but withheld by its gate is drawn
   * unpressable with its reason, so End Time and Duration stay in sight while Time is off; a
   * toolbar control is drawn only while the toolbar is. Pressed is the field's effective value in
   * the scope, and a press writes the other value through `_writeFieldValue`, one undo step. Each
   * chip's name carries its state words, as any field's does; under the chips, the
   * chips named by those words ("Set: Countdown, End Time · Default: Location") with one Reset for
   * every chip stored here, the not-in-scope line, and the hint.
   *
   * @param kind - Which chips
   * @param heading - The heading they are placed under
   * @param pctx - Plan context
   * @param ctx - Schema context
   * @returns The group and its lines, or nothing where no chip is drawn
   */
  private _renderChips(
    kind: Chips.ChipKind,
    heading: HeadingDef,
    pctx: Plan.PlanCtx,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const t = this._t(ctx);
    const present = this._drawing!.present;
    const workspace = pctx.workspace;
    const data = this._formData();
    const layout = this._layoutName(ctx);
    const places = this._placeNames(ctx);
    const { place } = ctx;
    const lists = Todos.todosApply(this._config!);
    const label = (id: FieldId): string => this._string(ctx, Chips.chipLabelKey(id, lists));
    const placed = Plan.fieldsHere(heading, pctx).filter(
      ([id, appearance]) =>
        typeof appearance === 'object' &&
        'chips' in appearance &&
        appearance.chips === kind &&
        (pctx.onlySet !== true || Plan.isSetHere(id, pctx)),
    );
    // The chips by where their state comes from: stored here, from All Layouts, this layout's own
    // default. A chip a layout defaults otherwise reads as wrongly off without its fact. The
    // full-size card's are set for full size, its own default, or the card's.
    const sources = new Map<ChipSource, string[]>();
    // The chips stored here, which the group's one Reset resets.
    const stored: IndexedField[] = [];
    // The parts each calendar storing its own shows otherwise, by its key.
    const overridden = new Map<number, string[]>();
    const chips = placed.flatMap(([id, appearance]): ChipsView.ChipModel[] => {
      if (!Chips.inScope(id, workspace)) return [];
      const field = present.get(id);
      if (field === undefined && kind === 'toolbar') return [];
      if (field === undefined) {
        const needs = Chips.needsPart(
          id,
          { card: data },
          ctx.language,
          (each) => this._string(ctx, parseFieldId(each).name),
          label,
        );
        return [
          {
            id,
            label: label(id),
            name: label(id),
            pressed: false,
            needs: this._string(ctx, 'chip.needs', { part: needs ?? '' }),
            onPress: () => undefined,
          },
        ];
      }
      const pressed = this._chipPressed(field, data);
      const state = Plan.stateOf(field, pctx);
      const stateKind = state?.words?.kind;
      const words =
        stateKind === 'layout-default' ? t('state.default') : Shown.stateText(state, t, places);
      const where = chipSource(state, t);
      // Each part says whether it is on, so where its state comes from never reads as "on".
      const named = t('chip.part_state', {
        part: label(id),
        state: t(pressed ? 'summary.on' : 'summary.off'),
      });
      if (where !== undefined) sources.set(where, [...(sources.get(where) ?? []), named]);
      if (this._resetActionOf(id, appearance, pctx, CARD) !== undefined) stored.push(field);
      for (const key of state?.calendars ?? []) {
        overridden.set(key, [...(overridden.get(key) ?? []), label(id)]);
      }
      return [
        {
          id,
          label: label(id),
          name: words === undefined ? label(id) : `${label(id)}, ${words}`,
          pressed,
          yaml: this._prefs.yaml
            ? t('search.yaml', { path: this._yamlPath(field, ctx) })
            : undefined,
          onPress: () =>
            this._commit(
              t('history.change', { setting: fieldLabel(field, ctx.language) }),
              undefined,
              () =>
                this._writeFieldValue(
                  WriteFrames.CARD_OWNER,
                  id,
                  Chips.pressValue(
                    id,
                    pressed,
                    this._legendForms.get(id),
                    this._switcherBeside(field, data),
                  ),
                ),
              `field:${id}`,
            ),
        },
      ];
    });
    if (chips.length === 0) return nothing;
    // The qualifier lines' fields stored here are part of the group's facts and its one Reset.
    const qualifiers = kind === 'toolbar' ? this._qualifierFields(heading, present) : [];
    for (const field of qualifiers) {
      const where = chipSource(Plan.stateOf(field, pctx), t);
      const named = fieldLabel(field, ctx.language);
      if (where !== undefined) sources.set(where, [...(sources.get(where) ?? []), named]);
      if (this._resetActionOf(field.id, Plan.appearanceOf(field.id)!, pctx, CARD) !== undefined) {
        stored.push(field);
      }
    }
    const absent = placed.map(([id]) => id).filter((id) => !Chips.inScope(id, workspace));
    const view = Workspace.viewForWorkspace(workspace);
    // Month's parts that act on its day list and panel alone, which its weeks never draw. On the Day
    // List's own page every part does.
    const dayList =
      view === 'month' && place?.mode !== 'day_list'
        ? chips
            .map(({ id }) => id)
            .filter((id) => {
              const field = present.get(id);
              return field !== undefined && Plan.readsInMonthDayListOnly(field);
            })
        : [];
    // In the order a setting's facts take: stored here, then where the rest come from.
    const order: ReadonlyArray<ChipSource> = [
      'set',
      'set-full-size',
      'full-size-default',
      'card',
      'agenda',
      'source',
      'layout',
    ];
    const pair = (label: string, names: ReadonlyArray<string>): string =>
      t('summary.pair', { label: t(label), value: names.join(', ') });
    const facts: Shown.Fact[] = order
      .filter((where) => sources.has(where))
      .map((where) => [where, sources.get(where)!] as const)
      .map(([where, names]): Shown.Fact => {
        switch (where) {
          case 'set':
            return {
              kind: 'set',
              text:
                place === undefined
                  ? t('chip.chosen_here', { names: names.join(', ') })
                  : t('summary.pair', {
                      label: t('state.set_mode', { mode: this._modeName(place, ctx) }),
                      value: names.join(', '),
                    }),
            };
          case 'set-full-size':
            return { kind: 'set', text: pair('state.set_full_size', names) };
          case 'full-size-default':
            return { kind: 'source', text: pair('state.full_size_default', names) };
          case 'card':
            return { kind: 'source', text: pair('state.from_card', names) };
          case 'agenda':
            return {
              kind: 'source',
              text:
                place === undefined
                  ? pair('state.from_agenda', names)
                  : t('summary.pair', {
                      label: t('state.from_layout', { layout: places.layout(place) }),
                      value: names.join(', '),
                    }),
            };
          case 'source':
            return { kind: 'source', text: pair('state.from_all_layouts', names) };
          case 'layout':
            return {
              kind: 'layout',
              view,
              text:
                view === undefined
                  ? pair('state.default', names)
                  : t('state.layout_default', { layout: layout(view), value: names.join(', ') }),
            };
        }
      });
    const action = kind === 'parts' ? t('reset.parts') : t('reset.controls');
    const names = stored.map((field) =>
      field.id in Chips.CHIP_LABELS ? label(field.id) : fieldLabel(field, ctx.language),
    );
    const actions: ShownView.LineButton[] =
      stored.length === 0
        ? []
        : [
            {
              label: action,
              name: t('reset.group_named', { action, names: names.join(', ') }),
              focus: `reset-chips:${kind}`,
              kind: 'reset',
              resetKeys: stored.map((field) => this._storedKeys(field, pctx, CARD)).join(' '),
              onPress: () => this._resetChips(stored, action, chips[0]?.id, heading.key),
            },
          ];
    const group = ChipsView.chipGroup(
      kind === 'parts' ? (this._headingTitle(heading, ctx) ?? '') : t('toolbar.controls'),
      chips,
      kind === 'toolbar',
    );
    // Under the facts, as under any setting a calendar stores its own of: each such calendar, in
    // the card's order, with the parts it sets, "Ben (Location, Countdown)", opening its page.
    const listOrder = this._entryKeysFor((this._config!.entities ?? []).length);
    const calendars: ShownView.FieldLine['calendars'] =
      overridden.size === 0
        ? undefined
        : {
            label: t('state.set_on_calendars'),
            links: [...overridden]
              .sort(([a], [b]) => listOrder.indexOf(a) - listOrder.indexOf(b))
              .map(([key, parts]) => ({
                label: t('chip.calendar_parts', {
                  name: this._entryName(key),
                  parts: parts.join(', '),
                }),
                focus: `calendar-link:chips:${kind}:${key}`,
                onPress: () =>
                  this._open({ kind: 'entry', key }, `calendar-link:chips:${kind}:${key}`),
              })),
          };
    const modes = heading.fields.flatMap(([id]) => {
      const field = chips.some((chip) => chip.id === id) && pctx.present.fields.get(id);
      return field ? this._modeLinks(field, ctx, true) : [];
    });
    const jumped = chips.some(
      ({ id }) => this._jump?.target.kind === 'field' && this._jump.target.id === id,
    );
    return html`${jumped ? this._jumpTo(ctx, group) : group}
      ${
        facts.length === 0
          ? ShownView.fieldLine({ notes: [], actions, calendars, modes })
          : calendars === undefined && modes.length === 0
            ? html`<div class="chip-source">${ShownView.factLine(facts, actions)}</div>`
            : html`<div class="chip-source">${ShownView.factLine(facts, actions)}</div>
                ${ShownView.fieldLine({ notes: [], actions: [], calendars, modes })}`
      }
      ${
        absent.length > 0 && view !== undefined
          ? html`<p class="hint">
              ${t('chip.not_in', {
                layout: layout(view),
                names: absent.map(label).join(', '),
              })}
            </p>`
          : nothing
      }
      ${
        dayList.length > 0
          ? html`<p class="hint">
              ${t(place === undefined ? 'chip.day_list' : 'chip.day_panel', {
                names: dayList.map(label).join(', '),
              })}
            </p>`
          : nothing
      }
      <p class="hint">${this._chipsHint(kind, placed, ctx)}</p>
      ${kind === 'toolbar' ? this._renderQualifiers(heading, ctx) : nothing}
      ${
        // While Open Full Size is pressed, the line leading to what it opens the card with.
        kind === 'toolbar' && chips.some(({ id, pressed }) => id === OPEN_FULL_SIZE && pressed)
          ? PageView.crossLinkLine(this._fullSizeLinkTo('xlink:full_size:toolbar', ctx))
          : nothing
      }`;
  }

  /**
   * The hint under a group of chips. A toolbar's says what Mode Button is and when it comes by
   * itself. One on a card with to-do lists, the card's own or the
   * full-size card's, names the Sidebar Button and the Add Button too, after the controls' own
   * hint, or in its place on a card with lists alone, which draws no Date Navigation (spec §18.4).
   *
   * @param kind - Event parts or toolbar controls
   * @param placed - The group's chips, as the registry places them
   * @param ctx - Schema context
   * @returns The hint
   */
  private _chipsHint(kind: Chips.ChipKind, placed: HeadingDef['fields'], ctx: SchemaCtx): string {
    const t = this._t(ctx);
    if (kind === 'parts') return t('chip.hint');
    const config = this._config!;
    const hint = `${t('toolbar.controls.hint')} ${t('toolbar.mode_button.helper')}`;
    if (!Todos.todosApply(config) || !placed.some(([id]) => Todos.isSidebarButton(id))) {
      return hint;
    }
    return Todos.todoOnly(config)
      ? t('toolbar.controls.hint_todos')
      : `${hint} ${t('toolbar.controls.hint_todos')}`;
  }

  /**
   * Whether a chip is pressed: its field is on, or Mode Button follows a Layout Switcher that is.
   *
   * @param field - The chip's field
   * @param data - Form data
   * @returns `true` for a pressed chip
   */
  private _chipPressed(field: IndexedField, data: Record<string, unknown>): boolean {
    const value = Routing.atPath(data, field.dataPath, field.node.name);
    return value === 'auto' && Chips.isModeButton(field.id)
      ? this._switcherBeside(field, data)
      : Chips.isPressed(value);
  }

  /**
   * Whether Layout Switcher is pressed in the toolbar a control belongs to, which Mode Button
   * follows.
   *
   * @param field - A toolbar control
   * @param data - Form data
   * @returns `true` while it is
   */
  private _switcherBeside(field: IndexedField, data: Record<string, unknown>): boolean {
    return Chips.isPressed(Routing.atPath(data, field.dataPath, 'view_switcher'));
  }

  /**
   * The fields a heading draws as qualifier lines, present here: Layouts in Switcher.
   *
   * @param heading - The heading
   * @param present - The fields built here
   * @returns The fields, in registry order
   */
  private _qualifierFields(
    heading: HeadingDef,
    present: ReadonlyMap<FieldId, IndexedField>,
  ): IndexedField[] {
    return heading.fields.flatMap(([id, appearance]) =>
      typeof appearance === 'object' && 'qualifies' in appearance ? (present.get(id) ?? []) : [],
    );
  }

  /**
   * The qualifier lines under the toolbar's chips, one for each pressed control that has a choice,
   * in the chips' order: Layout Switcher's layouts as checkboxes, Calendar Filter's form as radios.
   * A control that is not pressed has none.
   *
   * @param heading - The toolbar's heading
   * @param ctx - Schema context
   * @returns The lines
   */
  private _renderQualifiers(heading: HeadingDef, ctx: SchemaCtx): TemplateResult[] {
    const present = this._drawing!.present;
    const data = this._formData();
    const lines: TemplateResult[] = [];
    for (const [id] of heading.fields) {
      const chip = present.get(id);
      if (chip === undefined || !(id in Chips.CHIP_LABELS)) continue;
      if (!Chips.isPressed(Routing.atPath(data, chip.dataPath, chip.node.name))) continue;
      if (Chips.isLegendField(id)) {
        lines.push(this._legendQualifier(chip, ctx));
        continue;
      }
      for (const [each, appearance] of heading.fields) {
        if (typeof appearance !== 'object' || !('qualifies' in appearance)) continue;
        if (appearance.qualifies !== id) continue;
        const field = present.get(each);
        if (field === undefined) continue;
        const line = this._renderSwitcherLayouts(field, ctx);
        lines.push(
          this._jump?.target.kind === 'field' && this._jump.target.id === each
            ? this._jumpTo(ctx, line)
            : line,
        );
      }
    }
    return lines.length === 0 ? [] : [html`<div class="qualifiers">${lines}</div>`];
  }

  /**
   * A radio group of a field's options with no head row: Start Date's chips. Its state words are
   * in its name, and the line under it holds its facts with Reset after Set, named for what it
   * leaves. Picking writes through `_writeFieldValue`, one undo step.
   *
   * @param field - Start Date's mode
   * @param appearance - Its appearance
   * @param pctx - Plan context
   * @param ctx - Schema context
   * @param heading - Its heading's key, for focus after Reset
   * @returns The group
   */
  private _renderSegmented(
    field: IndexedField,
    appearance: Appearance,
    pctx: Plan.PlanCtx,
    ctx: SchemaCtx,
    heading?: string,
  ): TemplateResult {
    const show =
      this._monthStartDateShow(field, ctx) ??
      this._fieldShow(field, appearance, pctx, ctx, CARD, heading);
    const drawn = this._renderStartDate(field, ctx, show);
    return this._jump?.target.kind === 'field' && this._jump.target.id === field.id
      ? this._jumpTo(ctx, drawn)
      : drawn;
  }

  /**
   * The shortcut the card stores for Start Date, Tomorrow or Start of Week, where Month's page
   * draws it, which reads it as Today.
   *
   * @param ctx - Schema context
   * @returns The shortcut, or `undefined` on another page or for any other start date
   */
  private _monthStartDateShortcut(ctx: SchemaCtx): 'tomorrow' | 'start_of_week' | undefined {
    if (Workspace.viewForWorkspace(ctx.workspace ?? ctx.view) !== 'month') return undefined;
    const mode = Synthetic.startDateMode({
      start_date: this._rawConfig.start_date,
    } as Types.Config);
    return mode === 'tomorrow' || mode === 'start_of_week' ? mode : undefined;
  }

  /**
   * The line under Start Date on Month's page while the card stores Tomorrow or Start of Week:
   * Whole Card, and what the other layouts start on ("Start of Week in List, Columns, and Grid").
   * Month reads those as Today (`Synthetic.startDateModeIn`), so the line has no Set and no Reset,
   * which would change those layouts alone. It stays while Relative to Today is held over one,
   * whose Expression then shows that shortcut. Any other start date takes the usual line.
   *
   * @param field - Start Date's mode field
   * @param ctx - Schema context
   * @returns The line, or `undefined` for the usual one
   */
  private _monthStartDateShow(field: IndexedField, ctx: SchemaCtx): FieldShow | undefined {
    if (field.id !== START_DATE_FIELD) return undefined;
    const mode = this._monthStartDateShortcut(ctx);
    if (mode === undefined) return undefined;
    const value = this._string(ctx, `${field.node.name}.option.${mode}.label`);
    const layout = this._layoutName(ctx);
    const layouts = EditorLocalize.formatList(
      ctx.language,
      ViewConfig.VIEWS.filter((view) => view !== 'month').map(layout),
      'conjunction',
    );
    return {
      line: ShownView.fieldLine({
        notes: [],
        actions: [],
        facts: [
          { kind: 'scope', text: this._string(ctx, 'state.whole_card') },
          {
            kind: 'source',
            text: this._string(ctx, 'state.start_date_layouts', { value, layouts }),
          },
        ],
      }),
    };
  }

  /**
   * Calendar Filter's qualifier line, under the chips while it is pressed: its form, Menu or Chips,
   * as native radios. Choosing one writes it, and pressing the chip on again later in this editing
   * session writes the form last named, here or in the YAML.
   *
   * @param field - `card:toolbar.legend`
   * @param ctx - Schema context
   * @param show - Its state words and the line under it, where drawn alone
   * @returns The line
   */
  private _legendQualifier(field: IndexedField, ctx: SchemaCtx, show?: FieldShow): TemplateResult {
    const id = field.id;
    const name = fieldLabel(field, ctx.language);
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const value = Routing.atPath(all, field.dataPath, field.node.name);
    return ChipsView.qualifier({
      qualifies: id,
      legend: this._string(ctx, 'chip.qualifier.legend'),
      kind: 'radio',
      words: show?.words,
      choices: Chips.LEGEND_FORMS.map((form) => ({
        value: form,
        label: this._string(ctx, `toolbar.legend.option.${form}.label`),
        checked: value === form,
      })),
      notes: [
        { text: this._string(ctx, 'toolbar.legend.helper') },
        // On a card with to-do lists it hides lists too.
        ...(Chips.isLegendField(id) && Todos.todosApply(this._config!)
          ? [{ text: this._string(ctx, 'toolbar.legend.helper_todos') }]
          : []),
      ],
      line: show?.line,
      onPick: (next) => {
        this._legendForms.set(id, next as Types.ToolbarLegendMode);
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () =>
            this._writeFieldValue(WriteFrames.CARD_OWNER, id, next, workspace, ctx.edited ?? null),
          `field:${id}`,
        );
      },
    });
  }

  /**
   * Calendar Filter alone, as Stored Settings' Edit and a search result's Edit Here mount
   * it: its chip, and while it is pressed its qualifier line, so its one option reads and writes
   * as its page draws it.
   *
   * @param field - `card:toolbar.legend`
   * @param ctx - Schema context, for the line's scope
   * @param show - Its state words and the line under it
   * @returns The chip and its line
   */
  private _renderLegendAlone(
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const pressed = Chips.isPressed(Routing.atPath(all, field.dataPath, field.node.name));
    return html`${this._renderLoneChip(field, ctx)}
    ${pressed ? this._legendQualifier(field, ctx, show) : (show?.line ?? nothing)}`;
  }

  /**
   * One part or toolbar control as the chip its page draws it as, alone: Stored Settings'
   * Edit mounts it, pressed as the line's scope reads it, and a press writes in that scope.
   *
   * @param field - The chip's field
   * @param ctx - Schema context, for the line's scope
   * @returns The chip, in a group named for its setting
   */
  private _renderLoneChip(field: IndexedField, ctx: SchemaCtx): TemplateResult {
    const id = field.id;
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const pressed = this._chipPressed(field, all);
    const name = fieldLabel(field, ctx.language);
    const label = this._string(ctx, Chips.chipLabelKey(id, Todos.todosApply(this._config!)));
    return ChipsView.chipGroup(
      name,
      [
        {
          id,
          label,
          name: label,
          pressed,
          onPress: () =>
            this._commit(
              this._string(ctx, 'history.change', { setting: name }),
              undefined,
              () =>
                this._writeFieldValue(
                  WriteFrames.CARD_OWNER,
                  id,
                  Chips.pressValue(
                    id,
                    pressed,
                    this._legendForms.get(id),
                    this._switcherBeside(field, all),
                  ),
                  workspace,
                  ctx.edited ?? null,
                ),
              `field:${id}`,
            ),
        },
      ],
      false,
    );
  }

  /**
   * Viewers Can Pick: a checkbox per mode of a layout, checked for each the mode menu offers.
   * The one the layout opens in stays checked, focusable and `aria-disabled`, its reason after its name.
   *
   * @param field - A layout's `modes`, or full size's
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The checkboxes
   */
  private _renderModes(field: IndexedField, ctx: SchemaCtx, show?: FieldShow): TemplateResult {
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const full =
      field.id === FULL_SIZE_MODES
        ? LayoutLines.fullStart(this._config! as unknown as Record<string, unknown>)
        : undefined;
    const layout = full?.layout ?? MODES_FIELDS[field.id];
    const [block] = field.dataPath;
    const held = all[block] as { modes: string[]; start: string };
    const { modes, start } = { modes: held.modes, start: full?.mode ?? held.start };
    const every = (full?.every ?? LayoutLines.everyMode(layout, this._rawConfig)).map(
      LayoutLines.wordOf,
    );
    const narrow = full
      ? undefined
      : every.find((mode) => mode === LayoutLines.narrowMode(this._rawConfig, layout));
    const nameOf = (mode: string) => this._string(ctx, LayoutLines.modeNameKey(layout, mode));
    const isNarrow = (mode: string) => mode === narrow && mode !== start;
    const name = fieldLabel(field, ctx.language);
    return ChipsView.qualifier({
      qualifies: field.id,
      field: field.id,
      legend: groupName(name, show),
      named: { describedBy: show?.describedBy },
      kind: 'checkbox',
      choices: every.map((mode) => ({
        value: mode,
        label: nameOf(mode),
        checked: mode === start || mode === narrow || modes.includes(mode),
        kept:
          mode === start
            ? this._string(ctx, full ? 'overlay.mode' : `${block}.start`)
            : isNarrow(mode)
              ? this._string(ctx, 'chip.kept_narrow')
              : undefined,
      })),
      notes: every.filter(isNarrow).map((mode) => ({
        text: this._string(ctx, 'month.modes.narrow', { mode: nameOf(mode) }),
      })),
      line: show?.line,
      onPick: (mode) => {
        const picked = modes.includes(mode)
          ? modes.filter((each) => each !== mode)
          : [...modes, mode];
        // A list written now offers the narrow start at every width, as its checkbox says.
        const next = narrow === undefined ? picked : [...new Set([...picked, narrow])];
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () =>
            this._writeFieldValue(
              WriteFrames.CARD_OWNER,
              field.id,
              next,
              workspace,
              ctx.edited ?? null,
            ),
          `field:${field.id}`,
        );
        // The last one checked leaves nothing written, which would fold the setting under the cursor.
        this._keepOpen(field.id);
      },
    });
  }

  /**
   * Calendars in Year: a checkbox per calendar, checked for each a year shows. The last one checked
   * stays, focusable and `aria-disabled`, since a list of none shows every calendar.
   *
   * @param field - `card:year.sources`
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The checkboxes
   */
  private _renderYearSources(
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const entries = sourceEntries(this._config!.entities);
    const { config } = this._seen(ctx.edited);
    const { [field.node.name]: written } = Value.yearFormBlock(config);
    const shown = yearCalendars(entries, written);
    const name = fieldLabel(field, ctx.language);
    return ChipsView.qualifier({
      qualifies: field.id,
      field: field.id,
      legend: groupName(name, show),
      named: { describedBy: show?.describedBy },
      kind: 'checkbox',
      choices: yearCalendars(entries, undefined).map((id) => ({
        value: id,
        label: this._calendarName(id),
        checked: shown.includes(id),
        kept:
          shown.length === 1 && shown[0] === id
            ? this._string(ctx, 'year.sources.kept')
            : undefined,
      })),
      line: show?.line,
      onPick: (id) => {
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () =>
            this._writeFieldValue(
              WriteFrames.CARD_OWNER,
              field.id,
              // One mode says every calendar over a list of its layout's, where no list would take that.
              sourcesAfter(entries, written, id) ?? (ctx.place && []),
              ctx.workspace ?? ctx.view,
              ctx.edited ?? null,
            ),
          `field:${field.id}`,
        );
        this._keepOpen(field.id);
      },
    });
  }

  /**
   * What Returns: a checkbox per part of the card. The last one checked stays, focusable and
   * `aria-disabled`, since a card that returns nothing has no minutes to wait.
   *
   * @param field - `actions:idle_return.to`
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The checkboxes
   */
  private _renderReturnParts(
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const { to: parts } = this._idleReturn as { to: string[] };
    const to = this._storedReturn.to;
    const unknown = IdleReturn.unknownParts(to);
    const name = fieldLabel(field, ctx.language);
    return ChipsView.qualifier({
      qualifies: field.id,
      field: field.id,
      legend: groupName(name, show),
      named: { describedBy: show?.describedBy },
      kind: 'checkbox',
      choices: RETURN_PARTS.map((part) => ({
        value: part,
        label: this._string(ctx, `idle_return.to.option.${part}.label`),
        checked: parts.includes(part),
        kept:
          parts.length === 1 && parts[0] === part
            ? this._string(ctx, 'idle_return.to.kept')
            : undefined,
      })),
      notes: [
        ...(unknown.length > 0
          ? [
              {
                id: 'idle-return-to-unknown',
                text: this._string(ctx, 'value.from_yaml', { value: unknown.join(', ') }),
              },
            ]
          : []),
        ...(parts.length === 0
          ? [{ id: 'idle-return-to-none', text: this._string(ctx, 'idle_return.to.none') }]
          : []),
      ],
      line: show?.line,
      onPick: (part) => this._writeReturn(field, ctx, IdleReturn.partsAfter(to, part)),
    });
  }

  /**
   * Under Return After, that nothing starts over while no device is picked, with the press that picks
   * every one: the question itself stands two rows below, where who types the minutes and saves never
   * looks.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing once a device goes by the minutes
   */
  private _renderReturnWaits(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const devices = Audit.anyField(IdleReturn.RETURN_DEVICES_FIELD, ctx.language);
    if (devices === undefined || !IdleReturn.waitsForDevice(this._storedReturn)) return nothing;
    const every = this._string(ctx, 'idle_return.devices.option.all.label');
    return html`<div class="return-waits" role="status">
      ${ShownView.gateLines(
        [],
        [
          {
            text: this._string(ctx, 'idle_return.minutes.waits'),
            button: {
              label: every,
              name: this._string(ctx, 'summary.pair', {
                label: fieldLabel(devices, ctx.language),
                value: every,
              }),
              focus: 'idle-return-every',
              onPress: () => {
                this._writeReturn(devices, ctx, 'all', { some: false });
                // Where it now stands picked, with what that means for phones under it.
                this._focusSoon([`[data-field="${IdleReturn.RETURN_DEVICES_FIELD}"]`, 'h2']);
              },
            },
          },
        ],
      )}
    </div>`;
  }

  /**
   * On Which Devices: Every Device or Only Some, neither picked until someone does, with a line
   * saying what that means; and under Only Some Home Assistant's condition editor. Only Some
   * without a condition names no device, so it is remembered here and `devices` is not written.
   *
   * @param field - `actions:idle_return.devices`
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The answers, and the conditions
   */
  private _renderReturnDevices(
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const { devices, to } = this._idleReturn as { devices?: unknown; to: string[] };
    const picked = IdleReturn.devicesPicked(devices, this._returnSome);
    const name = fieldLabel(field, ctx.language);
    const answers = ChipsView.qualifier({
      qualifies: field.id,
      field: field.id,
      legend: groupName(name, show),
      named: { describedBy: show?.describedBy },
      kind: 'radio',
      choices: IdleReturn.RETURN_DEVICES.map((each) => ({
        value: each,
        label: this._string(ctx, `idle_return.devices.option.${each}.label`),
        checked: picked === each,
      })),
      notes: [
        ...(devices === 'some' || Audit.outsideOptions(field.node, devices)
          ? [this._string(ctx, 'value.from_yaml', { value: String(devices) })]
          : []),
        ...IdleReturn.devicesNotes(devices, {
          some: this._returnSome,
          marks:
            this._conditionsEditorUsable() &&
            this._conditionsFor('idle_return', 'idle_return', devices) !== undefined,
          returns: to.length > 0,
        }).map((key) => this._string(ctx, key)),
      ].map((text, at) => ({ id: `idle-return-devices-note-${at}`, text })),
      line: show?.line,
      onPick: (next) => {
        if (next === picked) return;
        // What Only Some held comes back with it, until something else is written or it is reset.
        if (next === 'all') {
          const held = IdleReturn.holdsConditions(devices) ? devices : undefined;
          this._writeReturn(field, ctx, next, { some: false, held });
        } else {
          const back = this._returnConditions;
          this._writeReturn(field, ctx, back, { some: back === undefined });
        }
      },
    });
    // One template whichever is picked, so the answer pressed keeps its radio and its focus.
    return html`${answers}
    ${
      picked === 'some'
        ? this._renderConditions(
            ctx,
            {
              key: 'idle_return',
              id: 'idle_return',
              focus: 'idle-return-devices',
              label: name,
              read: () => this._storedReturn.devices,
              schema: Subforms.IDLE_RETURN_DEVICES_SCHEMA,
            },
            (next) => {
              // An editor drawn while Only Some held nothing, heard once it is no longer picked.
              if (
                IdleReturn.devicesPicked(this._storedReturn.devices, this._returnSome) === 'some'
              ) {
                this._writeReturn(field, ctx, next, { some: next === undefined });
              }
            },
          )
        : nothing
    }`;
  }

  /**
   * How many conditions something holds, in words.
   *
   * @param ctx - Schema context
   * @param count - How many, one at least
   * @returns The words
   */
  private _conditionCount(ctx: SchemaCtx, count: number): string {
    return count === 1
      ? this._string(ctx, 'profiles.flow.review.conditions_one')
      : this._string(ctx, 'profiles.flow.review.conditions', { count });
  }

  /** `idle_return` as stored. */
  private get _storedReturn(): Record<string, unknown> {
    const { idle_return: stored } = this._rawConfig;
    return Helpers.isConfigBlock(stored) ? stored : {};
  }

  /** `idle_return` as its controls show it. */
  private get _idleReturn(): Record<string, unknown> {
    return IdleReturn.idleReturnFormBlock(this._rawConfig.idle_return);
  }

  /** Whether Only Some is picked in On Which Devices, for as long as it holds no condition. */
  @state() private _returnSome = false;

  /** The conditions Only Some held before Every Device was picked. */
  private _returnConditions: unknown;

  /**
   * Writes one line of `idle_return`, one undo step. The setting stays open, as any does once
   * edited, even where its line goes because it says what the card does without one.
   *
   * @param field - The field
   * @param ctx - Schema context
   * @param value - Its value, or undefined for no line
   * @param devices - For On Which Devices, what the YAML can't say: whether Only Some stays picked
   *   without a condition, and the conditions it held before Every Device. Part of the step
   */
  private _writeReturn(
    field: IndexedField,
    ctx: SchemaCtx,
    value: unknown,
    devices?: { readonly some: boolean; readonly held?: unknown },
  ): void {
    this._commit(
      this._string(ctx, 'history.change', { setting: fieldLabel(field, ctx.language) }),
      undefined,
      () => {
        if (devices !== undefined) {
          this._returnSome = devices.some;
          this._returnConditions = devices.held;
        }
        this._writeFieldValue(WriteFrames.CARD_OWNER, field.id, value, ctx.workspace ?? ctx.view);
      },
      `field:${field.id}`,
    );
    this._keepOpen(field.id);
  }

  /**
   * Layout Switcher's qualifier line, under the chips while it is pressed: a checkbox per layout
   * (`chips.ts` › `layoutChips`), checked for each layout the switcher offers. The starting
   * layout's and, beside it alone, the one other layout's stay checked, focusable and
   * `aria-disabled`, their reason after their name and read in it. A check writes the whole list
   * through `_writeFieldValue`, one undo step, so checking every layout again leaves the default.
   * The full-size card's switcher reads the layout the full-size card opens in, and its toolbar.
   *
   * @param field - `card:toolbar.view_switcher_layouts`, or the full-size card's
   * @param ctx - Schema context
   * @param show - Its state words and the line under it, where drawn alone
   * @returns The line
   */
  private _renderSwitcherLayouts(
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const id = field.id;
    const setup = Todos.todoSetupOf(this._config!, this._rawConfig);
    if (setup.kind !== 'none') return this._renderSwitcherEntries(field, ctx, setup, show);
    const workspace = ctx.workspace ?? ctx.view;
    const all = this._dataIn(workspace, ctx.edited);
    const value = Routing.atPath(all, field.dataPath, field.node.name);
    const offered: ReadonlyArray<unknown> = Array.isArray(value) ? value : [];
    const fullSize = Chips.isFullSizeToolbarField(id);
    const target = fullSize ? FullSize.fullSizeToolbarConfig(this._config!) : this._config!;
    const starting = fullSize
      ? (target.view as Types.EffectiveView)
      : Routing.switcherStart(this._config!);
    const name = fieldLabel(field, ctx.language);
    const choices = Chips.layoutChips(offered, starting).map((chip): ChipsView.QualifierChoice => ({
      value: chip.layout,
      label: this._switcherName(chip.layout, ctx),
      checked: chip.pressed,
      kept: chip.kept === undefined ? undefined : this._string(ctx, Chips.KEPT_KEYS[chip.kept]),
    }));
    // A list written by hand can offer the starting layout alone: then the switcher is on and the
    // card draws none, which the line under the checkboxes says, and the group is described by.
    const alone = Chips.switcherAlone(target, starting)
      ? `alone-${id.replace(/\W/g, '-')}`
      : undefined;
    return ChipsView.qualifier({
      qualifies: fullSize ? 'actions:overlay.toolbar.view_switcher' : 'card:toolbar.view_switcher',
      field: id,
      ...this._switcherLegend(name, fullSize, ctx, show),
      kind: 'checkbox',
      choices,
      notes: this._switcherNotes(alone, fullSize, ctx),
      line: show?.line,
      onPick: (view) => {
        const next = Chips.pressLayout(
          offered,
          starting,
          view as Workspace.SwitcherLayout,
          LayoutLines.agendaViews(this._config!, fullSize),
        );
        if (next === undefined) return;
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () =>
            this._writeFieldValue(WriteFrames.CARD_OWNER, id, next, workspace, ctx.edited ?? null),
          `field:${id}`,
        );
      },
    });
  }

  /**
   * How the switcher's checkboxes are named: under their head row by it, as on Start & Layout Switcher,
   * else as the qualifier line of full size's Layout Switcher.
   */
  private _switcherLegend(
    name: string,
    fullSize: boolean,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): Pick<ChipsView.QualifierModel, 'legend' | 'named' | 'words'> {
    return fullSize
      ? { legend: this._string(ctx, 'chip.qualifier.layouts'), words: show?.words }
      : { legend: groupName(name, show), named: { describedBy: show?.describedBy } };
  }

  /**
   * The lines under the switcher's checkboxes: that none is drawn, what a start just picked added to
   * it, and which layout a narrow card offers beside the list for opening in it.
   *
   * @param alone - The id of the line saying none is drawn, where that is so
   * @param fullSize - Whether they are full size's
   * @param ctx - Schema context
   * @returns The lines
   */
  private _switcherNotes(
    alone: string | undefined,
    fullSize: boolean,
    ctx: SchemaCtx,
  ): Array<{ id?: string; text: string }> {
    const { wide, narrow, differs } = this._starts();
    const each = !fullSize && differs && narrow !== undefined;
    const notes: Array<{ id?: string; text: string }> = [];
    if (alone !== undefined) {
      const key =
        each && Starts.isDrawn(narrow.offered) ? 'chip.switcher_alone_wide' : 'chip.switcher_alone';
      notes.push({ id: alone, text: this._string(ctx, key) });
    }
    if (fullSize) return notes;
    if (this._layoutsNotice !== undefined) notes.push({ text: this._layoutsNotice });
    if (!each) return notes;
    const note = (key: string, entry: StartEntry) =>
      notes.push({
        text: this._string(ctx, key, { layout: this._string(ctx, `view.option.${entry}.label`) }),
      });
    const offersAlone = (one: Starts.CardStart, other: Starts.CardStart) =>
      Starts.isDrawn(one.offered) && !other.offered.includes(one.entry);
    if (offersAlone(narrow, wide)) note('start.narrow_offers', narrow.entry);
    if (offersAlone(wide, narrow)) note('start.wide_offers', wide.entry);
    return notes;
  }

  /**
   * Layout Switcher's qualifier line on a card with to-do lists (spec §18.4, §18.5): a checkbox per
   * layout and, on a card with a calendar, To-dos last after a rule, each read from the YAML as
   * written (`chips.ts` › `cardSwitcher`, `fullSizeSwitcher`). A press writes the YAML itself
   * (`todo-yaml.ts` › `withSwitcher`), so the list keeps the order it is written in and the
   * members the card cannot draw, one undo step.
   *
   * @param field - `card:toolbar.view_switcher_layouts`, or the full-size card's
   * @param ctx - Schema context
   * @param setup - The card's to-do setup, read with its YAML
   * @param show - Its state words and the line under it, where drawn alone
   * @returns The line
   */
  private _renderSwitcherEntries(
    field: IndexedField,
    ctx: SchemaCtx,
    setup: TodoSetup,
    show?: FieldShow,
  ): TemplateResult {
    const id = field.id;
    const config = this._config!;
    const fullSize = Chips.isFullSizeToolbarField(id);
    const state = fullSize
      ? Chips.fullSizeSwitcher(config, setup)
      : Chips.cardSwitcher(config, setup);
    const toolbar = Config.resolveToolbar(
      fullSize ? FullSize.fullSizeToolbarConfig(config) : config,
    );
    const name = fieldLabel(field, ctx.language);
    const choices = Chips.entryChips(state).map((chip): ChipsView.QualifierChoice => ({
      value: chip.entry,
      label: this._switcherName(chip.entry, ctx),
      checked: chip.pressed,
      kept: chip.kept === undefined ? undefined : this._string(ctx, Chips.KEPT_KEYS[chip.kept]),
      divided: chip.entry === 'todos',
    }));
    const alone = Chips.entriesAlone(state, toolbar)
      ? `alone-${id.replace(/\W/g, '-')}`
      : undefined;
    return ChipsView.qualifier({
      qualifies: fullSize ? 'actions:overlay.toolbar.view_switcher' : 'card:toolbar.view_switcher',
      field: id,
      ...this._switcherLegend(name, fullSize, ctx, show),
      kind: 'checkbox',
      choices,
      notes: this._switcherNotes(alone, fullSize, ctx),
      line: show?.line,
      onPick: (entry) => {
        const write = Chips.pressEntry(state, entry as Chips.SwitcherChoice);
        if (write === undefined) return;
        this._commit(
          this._string(ctx, 'history.change', { setting: name }),
          undefined,
          () => this._writeYaml((raw) => TodoYaml.withSwitcher(raw, write, fullSize)),
          `field:${id}`,
        );
      },
    });
  }

  /**
   * The line a page draws for the layout it edits, where it has one (`PageDef.noteKeyByView`):
   * Month's Event Appearance and Weather say what its weeks draw. On one mode's page, what a card
   * too narrow for the mode draws instead.
   *
   * @param page - The page
   * @param scope - The layout it edits, if any
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderLayoutNote(
    page: PageDef,
    scope: Workspace.Scope | undefined,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const key =
      scope === undefined || scope === 'shared' || scope === 'agenda'
        ? undefined
        : page.noteKeyByView?.[scope];
    const { place } = ctx;
    // What a card too narrow for the mode draws, whose settings another mode holds.
    if (place !== undefined && Modes.hasNarrowForm(place)) {
      const line = place.layout === 'year' ? 'modes.narrow_form_year' : 'modes.narrow_form';
      return PageView.pageLine(this._string(ctx, line, { mode: this._modeName(place, ctx) }));
    }
    return key === undefined || !Modes.saysOf(key, place)
      ? nothing
      : PageView.pageLine(this._string(ctx, key));
  }

  /**
   * A section page: its header, named for the layout it edits or for the whole card, the line
   * that jumps to the same topic in another layout, its note, its headings, the row walking on to
   * the next topic, and Back at its foot.
   *
   * @param page - The page
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderPage(page: PageDef, ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const route = this._nav.route;
    const scope = route.kind === 'page' ? route.scope : undefined;
    const whole = isUnscopedPage(page.id) || scope === undefined;
    const places = Modes.placesOn(page.id, scope);
    const modal = places.length > 0;
    // Full Size's page says what it is for in its note, and the overview's section in its sub-line.
    const fullSize = FULL_SIZE_PAGES.has(page.id);
    // Year is a layout, whose one page holds all it has.
    const isYear = YEAR_PAGES.has(page.id);
    const sub = fullSize
      ? t('overview.full_size')
      : isYear
        ? t('layouts.layout')
        : whole
          ? t('overview.whole_card')
          : this._layoutPlace(scope, ctx);
    const modeBar = () => this._renderModeBar(page, places, ctx);
    const leftOut = isYear ? this._renderLeftOut('year', ctx) : nothing;
    const lead = isYear
      ? leftOut === nothing
        ? modeBar()
        : html`${leftOut} ${modeBar()}`
      : fullSize
        ? this._renderFullSizeTodos(ctx)
        : whole
          ? PageView.pageLine(this._string(ctx, 'value_source.card'))
          : modal
            ? html`${this._renderAlsoFor(page, scope, ctx)} ${modeBar()}`
            : this._renderAlsoFor(page, scope, ctx);
    const next = whole ? undefined : this._nextTopic(page.id, scope);
    const { place } = ctx;
    const title = this._pageTitle(page, ctx);
    const parts = this._renderPageBody(page, ctx);
    // What a mode draws is its own, so no form is handed on to another with its pending events.
    const body = modal ? keyed(place?.mode, html`${parts}`) : parts;
    return html`<div class="page" data-page=${page.id}>
      ${PageView.pageHead(
        place === undefined ? title : t('modes.title', { title, mode: this._modeName(place, ctx) }),
        t,
        this._back,
        this._renderHeadActions(ctx, title),
        sub,
      )}
      ${this._renderPickBanner(ctx)} ${this._jumpDrawn() ? nothing : this._renderReturn(ctx)}
      ${lead} ${this._renderPreviewLines(page, scope, ctx)}
      ${page.noteKey ? PageView.pageLine(this._string(ctx, page.noteKey)) : nothing}
      ${this._renderLayoutNote(page, scope, ctx)} ${body}
      ${
        next === undefined
          ? nothing
          : PageView.continueRow(
              t('layouts.continue_with'),
              `${this._layoutPlace(next.scope, ctx)} · ${this._pageTitle(next.page, ctx)}`,
              () => this._open(this._topic(next.page.id, next.scope), 'continue', 'replace'),
            )
      }
      ${this._renderResetPage(page, ctx, whole ? undefined : scope)}
      ${PageView.footBack(t, this._back, docsUrl(page.id))}
    </div>`;
  }

  /** What a page says of the preview, in one binding, so a page saying nothing holds no more nodes. */
  private _renderPreviewLines(
    page: PageDef,
    scope: Workspace.Scope | undefined,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const line = this._renderPreviewLine(ctx);
    const left = this._renderDaysLeftOut(page, scope, ctx);
    return left === nothing ? line : html`${line} ${left}`;
  }

  /**
   * On How It Opens and Size & Spacing of Agenda and Grid, while the preview's card leaves days out and
   * has no date navigation to page to them: how many it draws, and the ways out. Only the editor says so, as
   * nobody but its author could change it.
   *
   * @param page - The page
   * @param scope - The layout it is open in
   * @param ctx - Schema context
   * @returns The hint, or nothing
   */
  private _renderDaysLeftOut(
    page: PageDef,
    scope: Workspace.Scope | undefined,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const isIts = page.id === 'opening' || page.id === 'size_spacing';
    if (!isIts || (scope !== 'agenda' && scope !== 'grid') || !this._canPick) return nothing;
    const { days, place, widthPx } = this._previewReading ?? {};
    // Whatever of the layout the preview shows, unless the page is of a mode it does not draw.
    const isShown =
      place?.layout === (scope === 'grid' ? 'time_grid' : scope) &&
      (ctx.place === undefined || ctx.place.mode === place?.mode);
    const { show, navigation: pages } = Config.resolveToolbar(this._config!);
    if (!isShown || !days || days.count >= days.total || (show && pages)) return nothing;
    const link = (id: FieldId, opens: FieldId, to: PageId): CalendarView.TextButton => {
      const labelOf = (each: FieldId): string => {
        const field = Audit.anyField(each, ctx.language);
        return field === undefined ? each : fieldLabel(field, ctx.language);
      };
      const focus = `days-left-out:${id}`;
      const onPress = (): void =>
        this._openResult(
          { target: { kind: 'field', id: opens, page: to }, label: labelOf(opens) },
          focus,
          false,
          undefined,
          ctx.workspace,
          ctx.place?.mode,
        );
      return { label: labelOf(id), focus, onPress };
    };
    const navigation: FieldId = 'card:toolbar.navigation';
    // A hidden toolbar has no Date Navigation to turn on yet.
    const links = [
      link(navigation, show ? navigation : 'card:toolbar.show', 'card_header'),
      link('content:days_to_show', 'content:days_to_show', 'opening'),
    ];
    return CalendarView.hintLine(
      this._string(ctx, 'hint.days_left_out', {
        ...days,
        width: widthPx!,
        navigation: links[0].label,
        days: links[1].label,
      }),
      false,
      links,
      'days-left-out',
    );
  }

  /**
   * Reset This Page, while something of the page's own is set: every such line in one undo step, as
   * Stored Settings' Reset All takes a layout's. A layout's topic takes what it edits, all its modes
   * together or the one picked, and nothing another page is home to (`plan.ts` › `storedLines`).
   *
   * @param page - The page
   * @param ctx - Schema context
   * @param scope - The layout whose topic it is, undefined for a page of the card's own
   * @returns The button, or nothing
   */
  private _renderResetPage(
    page: PageDef,
    ctx: SchemaCtx,
    scope: Workspace.Scope | undefined,
  ): TemplateResult | typeof nothing {
    const t = this._t(ctx);
    const { edited } = ctx;
    const workspace = ctx.workspace ?? ctx.view;
    const own = Plan.storedLines(
      page,
      this._seen(edited).raw,
      scope === 'agenda' && edited ? LayoutLines.viewsOf(edited) : [workspace],
      this._config!,
    );
    // What `overlay:` holds besides, which Full-Size Settings lists and removes a line at a time.
    const others = FULL_SIZE_PAGES.has(page.id)
      ? Audit.fullSizeLines(this._rawConfig.overlay, this._config!).map(({ path }) => path)
      : [];
    // Opens In takes back the columns the card opens in with it (`_columnsWrite`), as one setting.
    const isStart = page.id === 'opening' && scope === 'agenda' && ctx.place === undefined;
    const columns = isStart && this._columnsWrite('card') ? [['list', 'columns']] : [];
    const isMode = own.some((path) => path.join('.') === 'list.start');
    const lines = [...own, ...others, ...columns];
    if (lines.length === 0) return nothing;
    const count = isMode ? lines.length - columns.length : lines.length;
    const title = this._pageTitle(page, ctx);
    const where =
      ctx.place !== undefined
        ? this._modeName(ctx.place, ctx)
        : scope && this._layoutPlace(scope, ctx);
    const name = where === undefined ? title : `${where} · ${title}`;
    const label = count === 1 ? t('reset.page_one') : this._string(ctx, 'reset.page', { count });
    const step = this._string(ctx, 'history.reset', { setting: name });
    return PageView.resetPage(label, () => {
      this._commit(step, undefined, () => {
        this._applyReset(
          lines.map((path) => ({ kind: 'path' as const, path, edited })),
          [],
        );
        if (isStart) this._forgetColumns('card');
        else if (FULL_SIZE_PAGES.has(page.id)) this._forgetColumns('full');
      });
      this._say(`${step}.`);
      this._focusSoon(['.page-title']);
    });
  }

  /**
   * A layout's mode by the name the card's own menu has for it: "Day List".
   *
   * @param place - The mode
   * @param ctx - Schema context
   * @returns The name
   */
  private _modeName(place: Place, ctx: SchemaCtx): string {
    return this._string(ctx, Modes.modeNameKey(place));
  }

  /**
   * Names a mode and its layout, for what one mode's page says of a setting.
   *
   * @param ctx - Schema context
   * @returns The namers
   */
  private _placeNames(ctx: SchemaCtx): Shown.PlaceNames {
    return {
      mode: (place) => this._modeName(place, ctx),
      opens: (place) => this._startMode(place, ctx, false, 'card'),
      layout: (place) =>
        place.layout === 'year'
          ? this._string(ctx, 'view.option.year.label')
          : this._layoutTitle(
              place.layout === 'agenda' ? 'agenda' : (LayoutLines.pageViewOf(place) ?? 'shared'),
              ctx,
            ),
    };
  }

  /**
   * The bar saying which mode an edit is for, on a topic of a layout with modes, and the line under
   * it (`modes.ts`). Each mode counts the values it has of its own on this page, by the lines the
   * YAML writes for it.
   *
   * @param page - The page
   * @param places - The modes of the layout it is open in
   * @param ctx - Schema context
   * @returns The bar and its line
   */
  private _renderModeBar(
    page: PageDef,
    places: ReadonlyArray<Place>,
    ctx: SchemaCtx,
  ): TemplateResult {
    const layout = this._placeNames(ctx).layout(places[0]);
    const t = this._t(ctx);
    const { place } = ctx;
    const lines = this._modeLines(this._rawConfig, this._config!).filter(
      (line) => placementOf(line.field!)?.page === page.id,
    );
    const all = t('modes.all', { layout });
    const countOf = (mode: string): number =>
      lines.filter((line) => line.edited?.mode === mode).length;
    const counted = (mode: string, count: number): string =>
      count === 0 ? mode : t('modes.count', { mode, count });
    const choices = [undefined, ...places].map((each): ModeBar.ModeChoice => {
      const key = each?.mode ?? 'all';
      const mode = each === undefined ? all : this._modeName(each, ctx);
      const count = each === undefined ? 0 : countOf(key);
      return {
        key,
        label: counted(mode, count),
        ...(count > 0 && {
          name: t(count === 1 ? 'modes.count_named_one' : 'modes.count_named', { mode, count }),
        }),
        chosen: each?.mode === place?.mode,
        onPick: () => this._pickMode(each?.mode, mode),
      };
    });
    return html`${ModeBar.modeBar({
      lead: t('modes.editing'),
      name: t('modes.group'),
      choices,
      one: place !== undefined,
    })}${ModeBar.modeLine(
      place === undefined
        ? t('modes.all_help')
        : t(this._isHome(place) ? 'modes.home_help' : 'modes.one_help', {
            mode: this._modeName(place, ctx),
            layout,
          }),
      place === undefined
        ? undefined
        : {
            label: counted(t('modes.only'), countOf(place.mode)),
            on: this._onlyApart,
            onToggle: () => {
              this._onlyApart = !this._onlyApart;
            },
          },
    )}`;
  }

  /**
   * Turns the open page to one mode of its layout, or to all of them. The page stays the place it
   * is: its scroll, a setting opened on it and what Back returns to.
   *
   * @param mode - The mode, or undefined for all
   * @param name - Its name, which is said
   */
  private _pickMode(mode: Mode | undefined, name: string): void {
    const { route } = this._nav;
    if (route.kind !== 'page' || route.mode === mode) return;
    this._nav = { ...this._nav, route: { ...route, mode } };
    this._jump = undefined;
    // An open color control belongs to the mode it was opened in, as a half-typed color does, which
    // is kept under it.
    this._openColor = undefined;
    if (mode === undefined) this._onlyApart = false;
    this._say(this._string(this._ctx, 'modes.now', { name }));
  }

  /**
   * On a layout's page, the modes with values of their own, each a link to them on Stored Settings.
   *
   * @param layout - The layout
   * @param ctx - Schema context
   * @returns The line, or nothing where no mode has any
   */
  private _renderSetApart(
    layout: Workspace.Scope,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const t = this._t(ctx);
    const lines = this._modeLines(this._rawConfig, this._config!);
    const links = Modes.placesIn(layout).flatMap((place) => {
      const count = lines.filter((line) => line.edited?.mode === place.mode).length;
      if (count === 0) return [];
      const mode = this._modeName(place, ctx);
      const key = `set-apart:${place.mode}`;
      return [
        {
          label: t('modes.count', { mode, count }),
          name: t(count === 1 ? 'modes.count_named_one' : 'modes.count_named', { mode, count }),
          key,
          onOpen: () => this._open({ kind: 'audit' }, key, 'push', `audit:${layout}`),
        },
      ];
    });
    return links.length === 0 ? nothing : PageView.layoutLinks(t('modes.set_apart'), links);
  }

  /**
   * A topic page's "Also for" line: the same topic in each other layout, and Layout Defaults.
   *
   * @param page - The topic
   * @param scope - The layout it is open in
   * @param ctx - Schema context
   * @returns The line
   */
  private _renderAlsoFor(page: PageDef, scope: Workspace.Scope, ctx: SchemaCtx): TemplateResult {
    // The same topic wherever a scope has it: Layout Defaults has no Weather.
    const others = [...Workspace.LAYOUT_SCOPES, 'shared' as const].filter(
      (each) => each !== scope && topicsFor(each).some((topic) => topic.id === page.id),
    );
    return PageView.alsoFor(
      this._string(ctx, 'layouts.also_for'),
      others.map((each) => ({
        label: this._layoutTitle(each, ctx),
        key: `also:${each}`,
        onOpen: () => {
          // The same topic in another layout: a setting opened here stays open there.
          const added = this._added;
          this._open(this._topic(page.id, each), `also:${each}`, 'replace');
          this._added = added;
        },
      })),
    );
  }

  /**
   * Where a topic page's Continue row goes: the layout's next topic, else the next layout's first;
   * the walk takes Agenda, Grid and Month in turn and ends after Month, and Layout Defaults
   * walks its own four topics only.
   *
   * @param id - The topic open
   * @param scope - The layout it is open in
   * @returns The next topic and its layout, or `undefined` at the end
   */
  private _nextTopic(
    id: PageId,
    scope: Workspace.Scope,
  ): { readonly page: PageDef; readonly scope: Workspace.Scope } | undefined {
    const topics = topicsFor(scope);
    const at = topics.findIndex((each) => each.id === id);
    if (at < 0) return undefined;
    if (at + 1 < topics.length) return { page: topics[at + 1], scope };
    if (scope === 'shared') return undefined;
    const { LAYOUT_SCOPES: layouts } = Workspace;
    const layout = layouts[layouts.findIndex((each) => each === scope) + 1];
    return layout === undefined ? undefined : { page: topicsFor(layout)[0], scope: layout };
  }

  /**
   * A layout's page: its name, a line saying it changes nothing on the card, and a row per topic,
   * each saying what it holds. Layout Defaults is the same page for the shared base, without
   * Weather.
   *
   * @param layout - The layout, `shared` for Layout Defaults
   * @param ctx - Schema context, in the layout
   * @returns The page
   */
  private _renderLayoutPage(layout: Workspace.Scope, ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const title = this._layoutPlace(layout, ctx);
    const rows = topicsFor(layout).map((page) =>
      Overview.navRow(
        {
          key: `nav:${page.id}`,
          iconPath: page.iconPath,
          title: this._pageTitle(page, ctx),
          summary: this._string(ctx, page.descriptionKeyByScope?.[layout] ?? page.descriptionKey),
        },
        () => this._open(this._topic(page.id, layout), `nav:${page.id}`),
      ),
    );
    return html`<div class="page layout-page" data-layout=${layout}>
      ${PageView.pageHead(
        title,
        t,
        this._back,
        this._renderHeadActions(ctx, title),
        layout === 'shared' ? t('overview.layouts') : t('layouts.layout'),
      )}
      ${this._renderPickBanner(ctx)} ${this._renderReturn(ctx)}
      ${layout === 'shared' ? nothing : this._renderLeftOut(layout as StartEntry, ctx)}
      ${PageView.pageLine(
        layout === 'shared' ? t('settings_for.help_shared') : t('layouts.page_note'),
      )}
      ${
        // Month names its two forms, its Day List and its Day Panel once, before its topics use them.
        layout === 'month'
          ? html`${PageView.pageLine(t('layouts.month_note'))} ${this._renderSetApart(layout, ctx)}`
          : Modes.placesIn(layout).length > 0
            ? this._renderSetApart(layout, ctx)
            : nothing
      }
      ${this._renderPreviewLine(ctx)}
      <section class="row-group"><div class="rows">${rows}</div></section>
      ${layout === 'shared' ? nothing : this._renderDayTapLine(layout, ctx)}
      ${PageView.footBack(t, this._back)}
    </div>`;
  }

  /**
   * On a layout's page, what pressing one of its days does, which the whole card says once: a line
   * leading to Day Tap Action. None for a Grid that opens in Day, which is the day opened already.
   *
   * @param layout - The layout
   * @param ctx - Schema context
   * @returns The line
   */
  private _renderDayTapLine(
    layout: Workspace.Scope,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    if (layout === 'grid' && this._opensIn({ layout: 'time_grid' }) === 'day') return nothing;
    const field = universeIndex(ctx.language, 'shared').fields.get(DAY_TAP);
    if (field === undefined) return nothing;
    const value = this._wordOf(
      field,
      ctx,
    )(Routing.workspaceFormData(this._config!, 'shared', this._pending)[field.node.name]);
    const page = this._pageTitleOf('taps_refresh', ctx);
    const key = 'xlink:day-tap';
    return PageView.crossLinkLine({
      text: this._string(ctx, 'nav.day_tap'),
      label: value,
      name: `${value}. ${this._string(ctx, 'nav.opens', { page })}`,
      key,
      onOpen: () =>
        this._openResult(
          {
            target: { kind: 'field', id: DAY_TAP, page: 'taps_refresh' },
            label: fieldLabel(field, ctx.language),
          },
          key,
          false,
        ),
    });
  }

  /**
   * Under Calendar Lanes in Agenda and Grid, while more than two lanes are drawn and several of them
   * are for profiles linked to no person: how those take one together, and the way to the profiles.
   * Such a profile may be somebody all the same, so the line says only what can be done.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderLaneSpaces(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const { workspace = ctx.view, place } = ctx;
    const scope = Workspace.scopeOf(workspace);
    if (scope !== 'agenda' && scope !== 'grid') return nothing;
    // Summary has no lanes, and only what a mode sets itself is no hint.
    if (place && (this._onlyApart || !Modes.readsLine('lanes', place))) return nothing;
    const canTurnOn =
      Routing.atPath(this._rawConfig, [LayoutLines.HELD, 'time_grid'], LayoutLines.LANES_SWITCH) !==
      false;
    if (!canTurnOn && this._dataIn(workspace).lanes !== true) return nothing;
    const profiles = this._profileList();
    const ids = profiles.map(({ id }) => id);
    const { entities, todo_lists } = this._config as unknown as Record<string, unknown>;
    const holders = new Set(
      [entities, todo_lists].flatMap((list) =>
        (Array.isArray(list) ? (list as unknown[]) : []).map((each) =>
          Helpers.isConfigBlock(each) ? each[Profiles.OWNER] : undefined,
        ),
      ),
    );
    const own = profiles.filter(
      ({ id, lane }) =>
        holders.has(id) &&
        Profiles.laneChoiceOf(
          lane,
          ids.filter((each) => each !== id),
        ).mode === 'own',
    );
    // Two lanes are few enough, whoever they are for.
    if (own.length < 3 || own.filter(({ person }) => !person).length < 2) return nothing;
    const label = this._string(ctx, CALENDARS_BLOCK.titleKey);
    return PageView.crossLinkLine({
      text: this._string(ctx, 'hint.lane_spaces'),
      label,
      key: 'xlink:lane-spaces',
      onOpen: () => {
        this._open(Navigation.OVERVIEW.route, 'xlink:lane-spaces');
        this._landOnProfiles(label);
      },
    });
  }

  /**
   * Under Days To Show, that List in Columns doesn't go by it, on a card whose List has columns that
   * scroll on.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderEndlessColumns(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const { workspace = ctx.view, place } = ctx;
    const scope = Workspace.scopeOf(workspace);
    if (scope !== 'agenda' && scope !== 'shared') return nothing;
    if (place && (this._onlyApart || !Modes.readsLine('columns', place))) return nothing;
    const config = LayoutLines.drawn(this._config!);
    const { show, navigation } = Config.resolveToolbar(config);
    const endless =
      (columnsLimit(config.list?.columns) ?? 1) > 1 &&
      ViewConfig.listScroll(config.list?.scroll) === 'auto' &&
      show &&
      navigation &&
      !ViewConfig.listKeepsPages(ViewConfig.resolveEffectiveConfig(config, 'list'));
    if (!endless) return nothing;
    return PageView.pageLine(this._string(ctx, 'hint.endless_columns'));
  }

  /**
   * Renders panel content that is not a form field: a width table, the fit summary, whose columns
   * are the layouts and whose rows the card widths, or the line under them.
   *
   * @param extra - Content to render
   * @returns The template
   */
  private _renderExtra(extra: PanelExtra): TemplateResult {
    if (extra.kind === 'width-note') return html`<div class="width-table-note">${extra.note}</div>`;
    if (extra.kind === 'fit-summary') {
      return html`
        <div class="width-table fit-summary">
          <div class="width-table-title">${extra.title}</div>
          <!-- Four layouts across outgrow a narrow pane: it scrolls, by keyboard too, under a name. -->
          <div class="width-table-scroll" role="region" tabindex="0" aria-label=${extra.title}>
            <table>
              <tr>
                <td></td>
                ${extra.layouts.map((layout) => html`<th scope="col">${layout}</th>`)}
              </tr>
              ${extra.rows.map(
                (row) => html`
                  <tr>
                    <th scope="row" class="width-table-width">${row.width}</th>
                    ${row.cells.map((cell) => html`<td class="width-table-layout">${cell}</td>`)}
                  </tr>
                `,
              )}
            </table>
          </div>
          ${extra.note ? html`<div class="width-table-note">${extra.note}</div>` : nothing}
        </div>
      `;
    }
    return html`
      <div class="width-table">
        <div class="width-table-title">${extra.title}</div>
        <table>
          ${extra.rows.map(
            (row) => html`
              <tr>
                <td class="width-table-width">${row.width}</td>
                <td class="width-table-layout">${row.layout}</td>
              </tr>
            `,
          )}
        </table>
        <div class="width-table-note">${extra.note}</div>
      </div>
    `;
  }

  /**
   * Each calendar entry's form, across the layouts its page is built for (`field-index.ts` ›
   * `entrySchemaAcross`): a field some layout of the card applies is drawn, wherever the editor is.
   * Kept while the configuration, the page's workspace and the language are the same, as every
   * render asks for it several times.
   *
   * @param ctx - Schema context, for its language
   * @returns Every entry, with its key and its schema
   */
  private _entrySchemas(ctx: SchemaCtx) {
    const entries = this._config?.entities ?? [];
    const keys = this._entryKeysFor(entries.length);
    // The calendar page's own context, not the place's: a search begun on Layout Defaults or on
    // another layout's page judges a calendar's fields as its page draws them.
    const workspace = this._entryWorkspace();
    const held = this._entriesAcross;
    if (
      held !== undefined &&
      held.config === this._config &&
      held.workspace === workspace &&
      held.language === ctx.language &&
      held.keys.length === keys.length &&
      held.keys.every((key, at) => key === keys[at])
    ) {
      return held.entries;
    }
    const built = entries.map((entry, index) => ({
      entry,
      index,
      key: keys[index],
      schema: entrySchemaAcross(entry, this._ctxIn(workspace, null)).schema,
    }));
    this._entriesAcross = {
      config: this._config,
      workspace,
      language: ctx.language,
      keys: [...keys],
      entries: built,
    };
    return built;
  }

  /** The entries' forms `_entrySchemas` built last, and what they were built for. */
  private _entriesAcross?: {
    readonly config: Types.Config | undefined;
    readonly workspace: Workspace.EditorWorkspace | undefined;
    readonly language: string;
    readonly keys: ReadonlyArray<number>;
    readonly entries: ReadonlyArray<{
      readonly entry: string | Types.EntityConfig;
      readonly index: number;
      readonly key: number;
      readonly schema: HaFormSchema[];
    }>;
  };

  /**
   * Each toolbar button's form.
   *
   * @param subform - The buttons' sub-form
   * @returns Every button, with its key, its fields, its schema and its data
   */
  private _buttonSchemas(subform: {
    path: ReadonlyArray<string>;
    schema: ReadonlyArray<HaFormSchema>;
  }) {
    const written = Buttons.writtenButtons(this._config!);
    const keys = this._buttonKeysFor(written.length);
    const fields = subform.schema.filter((node) => !Filter.isHeading(node));
    return written.map((entry, index) => ({
      entry,
      index,
      key: keys[index],
      schema: fields,
      data: Buttons.toButtonFormData(entry),
    }));
  }

  /**
   * The toolbar buttons' sub-form: the schema every button's row draws.
   *
   * @param ctx - Schema context
   * @returns The sub-form
   */
  private _buttonSubform(ctx: SchemaCtx): SubformDef {
    return this._subform('card', TOOLBAR_BUTTON_PATH, ctx);
  }

  /**
   * A panel's sub-form, by its path.
   *
   * @param id - The panel
   * @param path - The sub-form's path
   * @param ctx - Schema context
   * @returns The sub-form
   */
  private _subform(id: string, path: ReadonlyArray<string>, ctx: SchemaCtx): SubformDef {
    return PANELS.find((panel) => panel.id === id)!.subforms!(ctx).find(
      (candidate) => candidate.path.join('.') === path.join('.'),
    )!;
  }

  /**
   * The list as `calendar-list.ts` reads it: the entries and their keys.
   *
   * @returns The list
   */
  private _listState(): CalendarList.ListState {
    const entities = this._config?.entities ?? [];
    return { entities, keys: this._entryKeysFor(entities.length) };
  }

  /**
   * The profile an entry stands under, by the entry's key.
   *
   * @param key - The entry's key
   * @returns The profile's id, or `undefined` where the key names no entry
   */
  private _entryOwner(key: number): string | undefined {
    return Profiles.ownerOf(this._entryOf(key));
  }

  /**
   * Runs a calendar-list operation on one profile's entries and stores the list it makes
   * (`Profiles.withinProfile`), so a calendar another profile holds too stays where it is.
   *
   * @param owner - The profile's id
   * @param op - The operation, on the profile's entries
   * @param after - What the whole list needs once the operation is done
   */
  private _writeWithin(
    owner: string | undefined,
    op: (mine: CalendarList.ListState) => CalendarList.ListState | undefined,
    after: (next: CalendarList.ListState) => CalendarList.ListState = (next) => next,
  ): void {
    const state = this._listState();
    const next = owner === undefined ? op(state) : Profiles.withinProfile(state, owner, op);
    if (next !== undefined) this._writeList(after(next));
  }

  /**
   * Stores a list a calendar-list operation made, its keys first: Home Assistant's echo can
   * arrive before the report returns.
   *
   * @param next - The list
   */
  private _writeList(next: CalendarList.ListState): void {
    // Entries stay grouped by profile, in profile order, as the card reads them (`profiles.ts`).
    const tree = Profiles.regroup({
      config: { ...this._config!, entities: [...next.entities] },
      keys: next.keys,
    });
    this._entryKeys = [...tree.keys];
    this._config = tree.config as unknown as Types.Config;
    this._report(this._config);
  }

  /**
   * A calendar's name on this card: the one the card gives it, else Home Assistant's, else its
   * id.
   *
   * @param entityId - The calendar
   * @returns The name
   */
  private _calendarName(entityId: string): string {
    // An entry naming no calendar: its page and its rows say so rather than show nothing.
    if (typeof entityId !== 'string' || entityId.trim() === '') {
      return this._string(this._ctx, 'row.invalid_calendar');
    }
    return (
      configuredCalendarName(this._config?.entities ?? [], entityId) ??
      Entities.entityDisplayName(entityId, this.hass)
    );
  }

  /**
   * What an entry is called in its controls' names: its calendar's name, and inside a calendar
   * with several entries its first part ("Family, All-day events").
   *
   * @param key - The entry's key
   * @returns The name
   */
  private _entryName(key: number): string {
    const state = this._listState();
    return CalendarList.rowName(
      state,
      state.keys.indexOf(key),
      this._ctx.language,
      this.hass ?? undefined,
    );
  }

  /**
   * Whether Home Assistant no longer has a calendar.
   *
   * @param entityId - The calendar
   * @returns True where it has no state for it
   */
  private _missing(entityId: string): boolean {
    return this.hass?.states?.[entityId] === undefined;
  }

  /**
   * An entry's summary parts, led by "Not found in Home Assistant" where its calendar is gone.
   *
   * @param entry - The entry
   * @param ctx - Schema context
   * @returns At most two parts
   */
  private _rowParts(entry: string | Types.EntityConfig, ctx: SchemaCtx): string[] {
    const parts = CalendarList.rowParts(entry, ctx.language);
    return this._missing(Synthetic.entityIdOf(entry))
      ? [this._string(ctx, 'calendars.missing'), ...parts].slice(0, 2)
      : [...parts];
  }

  /**
   * The dot's color: the entry's own accent, else its inherited color or the card's, or Home
   * Assistant's color for the calendar where the one that applies follows it.
   *
   * @param entry - The entry
   * @param inherited - The entry's profile color where the dot previews the entry's color
   * @returns A CSS color, or `undefined` to draw the theme's
   */
  private _rowColor(entry: string | Types.EntityConfig, inherited?: string): string | undefined {
    const stored = Entities.asEntityConfig(entry).accent_color;
    const given = (value: unknown): value is string =>
      typeof value === 'string' && value.trim() !== '';
    if (!given(stored) && inherited !== undefined) return inherited;
    const own = this._calendarColor(stored);
    const card = this._config?.accent_color;
    // Following Home Assistant, the entry's own or the card's for it, is the registry's color for
    // the calendar, as its color control and the card draw it; without one, the card's.
    const follows = EntityColors.isEntityColorSentinel(own)
      ? true
      : !given(own) && EntityColors.isEntityColorSentinel(card);
    if (follows) {
      this._registryWanted = true;
      const registry = EntityColors.entityColors().get(Synthetic.entityIdOf(entry));
      if (registry !== undefined) return registry;
    } else if (given(own)) {
      return own;
    }
    return given(card) && !EntityColors.isEntityColorSentinel(card) ? card : undefined;
  }

  /** Draw a calendar color and take a lease on its template for as long as it is drawn. */
  private readonly _calendarColor = (value?: string): string | undefined => {
    if (Templates.isTemplate(value)) this._drawnColorTemplates.add(value);
    return TemplateValues.colorOf(value, this.hass);
  };

  /**
   * The text or emoji a row is labeled with, where its label is one rather than an icon.
   *
   * @param entry - The entry
   * @returns The label, or `undefined`
   */
  private _rowBadge(entry: string | Types.EntityConfig): string | undefined {
    const label = Entities.asEntityConfig(entry).label;
    return Entities.labelTypeOf(entry) === 'text' && typeof label === 'string' && label !== ''
      ? label
      : undefined;
  }

  /**
   * Home Assistant's registry colors, where a linked list may take one: read only for a card with a
   * list whose calendar follows Home Assistant's color, which asks for the registry to load.
   *
   * @param lists - The lists with their linked colors resolved
   * @returns The colors, or undefined where no list needs them
   */
  private _listRegistry(
    lists: ReadonlyArray<Types.ResolvedTodoList>,
  ): ReadonlyMap<string, string> | undefined {
    const follows = lists.some(({ linked }) =>
      EntityColors.isEntityColorSentinel(linked?.accent_color),
    );
    if (!follows) return undefined;
    this._registryWanted = true;
    return EntityColors.entityColors();
  }

  /** The editor draws the same inherited colors as the card, without writing them to YAML. */
  private _listsWithColors(config: Readonly<Types.Config>): Types.ResolvedTodoList[] {
    return TodoList.linkedLists(config).map((list) =>
      TodoConfig.resolveLinkColors(list, this._calendarColor),
    );
  }

  /**
   * The color a new profile's Automatic picks (DESIGN A21, A22): the one the card gives a profile
   * written without one after every profile on the card (`config/profile-colors.ts`), so Add, Move
   * & Copy's new profile and the profile's page name one color.
   *
   * @param config - The working form
   * @param sources - What the new profile holds: calendars and lists, by entity id
   * @returns The color
   */
  private _automaticProfileColor(
    config: Readonly<Types.Config>,
    sources: ReadonlyArray<string>,
  ): string {
    const nested = Profiles.toNested(config as unknown as Record<string, unknown>);
    const written = Array.isArray(nested.profiles) ? (nested.profiles as unknown[]) : [];
    const taken = new Set(
      CardProfiles.profileIds(written).filter((id): id is string => id !== undefined),
    );
    let id = 'new_profile';
    for (let n = 2; taken.has(id); n++) id = `new_profile_${n}`;
    const calendars = sources.filter((entity) => !TodoList.isListId(entity));
    // A list already on the card moves here, with its own color.
    const moved = new Map<string, unknown>();
    const entityOf = (child: unknown) =>
      typeof child === 'string'
        ? child
        : typeof child === 'object' && child !== null
          ? (child as { entity?: unknown }).entity
          : undefined;
    const heads = written.map((head) => {
      if (typeof head !== 'object' || head === null) return head;
      const block = head as Record<string, unknown>;
      if (!Array.isArray(block.todo_lists)) return block;
      const kept = (block.todo_lists as unknown[]).filter((child) => {
        const entity = entityOf(child);
        if (typeof entity !== 'string' || !sources.includes(entity)) return true;
        moved.set(entity, child);
        return false;
      });
      return { ...block, todo_lists: kept };
    });
    const lists = sources
      .filter((entity) => TodoList.isListId(entity))
      .map((entity) => moved.get(entity) ?? entity);
    const fresh = {
      id,
      ...(calendars.length > 0 && { calendars }),
      ...(lists.length > 0 && { todo_lists: lists }),
    };
    return CardProfiles.profileColors(
      CardProfiles.readProfiles([...heads, fresh]),
      config.accent_color,
      config.duplicate_accent_color,
    ).get(id)!;
  }

  /**
   * What a calendar entry's row offers on its profile's page (A34): Split This Calendar, Show
   * Twice Here, Move To…, and Copy and Paste Settings. Show Twice Here lists the entry again right
   * after it and opens the copy; Move To… opens Move & Copy at its Where step with it chosen.
   *
   * @param rowKey - The row's strip key
   * @param key - The entry's key
   * @param ctx - Schema context
   * @returns The actions
   */
  private _childEntryActions(
    rowKey: string,
    key: number,
    ctx: SchemaCtx,
  ): CalendarView.StripAction[] {
    const entry = this._entryOf(key);
    if (entry === undefined) return [];
    const name = this._entryName(key);
    const from = Entities.copiedFrom();
    const copied = Entities.copiedSettings() !== undefined;
    return [
      {
        id: 'split',
        label: this._string(ctx, 'split.title'),
        icon: mdiCallSplit,
        name: this._string(ctx, 'split.named_row', { name }),
        onPress: () => {
          this._open({ kind: 'entry', key }, `more:${rowKey}`);
          this._openSplit(key);
        },
      },
      {
        id: 'twice',
        label: this._string(ctx, 'profiles.twice_here'),
        icon: mdiContentDuplicate,
        name: this._string(ctx, 'profiles.twice_here_named', { name }),
        onPress: () => this._duplicateEntry(key),
      },
      {
        id: 'move',
        label: this._string(ctx, 'profiles.move_to'),
        icon: mdiSwapHorizontal,
        name: this._string(ctx, 'profiles.move_to_named', { name }),
        onPress: () =>
          this._openMoveCopy({
            opener: `more:${rowKey}`,
            picked: [{ kind: 'entry', key }],
            action: 'move',
            step: 'target',
          }),
      },
      {
        id: 'copy',
        label: this._string(ctx, 'entity.copy'),
        icon: mdiContentCopy,
        name: this._string(ctx, 'strip.copy', { name }),
        disabled: !Entities.hasTransferableSettings(entry),
        onPress: () => this._copyEntry(key),
      },
      {
        id: 'paste',
        label: this._string(ctx, 'entity.paste'),
        icon: mdiContentPaste,
        name: this._string(ctx, 'strip.paste', { name }),
        note: !copied
          ? this._string(ctx, 'strip.paste_empty')
          : from === undefined
            ? undefined
            : this._string(ctx, 'strip.paste_from', { name: from }),
        disabled: !copied,
        onPress: () => this._pasteEntry(key),
      },
    ];
  }

  /**
   * What a list's row offers on its profile's page (A34): Move To… and Copy Settings To…, each
   * opening Move & Copy at its Where step with the list chosen.
   *
   * @param rowKey - The row's strip key
   * @param entity - The list
   * @param ctx - Schema context
   * @returns The actions
   */
  private _childListActions(
    rowKey: string,
    entity: string,
    ctx: SchemaCtx,
  ): CalendarView.StripAction[] {
    const item = MoveCopy.itemOf(MoveCopy.itemsOf(this._moveTree()), { kind: 'list', entity });
    const name = item === undefined ? entity : this._itemName(item);
    const open = (action: 'move' | 'copy') => () =>
      this._openMoveCopy({
        opener: `more:${rowKey}`,
        picked: [{ kind: 'list', entity }],
        action,
        step: 'target',
      });
    return [
      {
        id: 'move',
        label: this._string(ctx, 'profiles.move_to'),
        icon: mdiSwapHorizontal,
        name: this._string(ctx, 'profiles.move_to_named', { name }),
        onPress: open('move'),
      },
      {
        id: 'copy',
        label: this._string(ctx, 'profiles.copy_to'),
        icon: mdiContentCopy,
        name: this._string(ctx, 'profiles.copy_to_named', { name }),
        // As Move & Copy's pick step: a list with no settings of its own has none to copy.
        ...(item !== undefined && MoveCopy.hasOwnSettings(this._sourceBlock(item))
          ? {}
          : { disabled: true, note: this._whyWords(ctx, 'no_settings') }),
        onPress: open('copy'),
      },
    ];
  }

  /**
   * Opens or closes a row's strip, closing any other.
   *
   * @param rowKey - The strip's key
   */
  private _toggleStrip(rowKey: string): void {
    this._openStrip = this._openStrip === rowKey ? undefined : rowKey;
  }

  /**
   * Each calendar's key for reordering: its first entry's, which a move keeps.
   *
   * @param calendars - The calendars, else the list's
   * @returns The keys, in list order
   */
  private _calendarKeys(
    calendars: ReadonlyArray<CalendarList.CalendarGroup> = CalendarList.groups(this._listState()),
  ): number[] {
    return calendars.map((calendar) => calendar.rows[0].key);
  }

  /**
   * The keys of a list that reorders: each profile's; each calendar's (its first entry's) or each
   * list's, among those of the profile whose page is open; or each button's.
   *
   * @param list - Which list
   * @returns The keys, in list order
   */
  private _reorderKeys(list: ReorderList): number[] {
    if (list === 'profile') return this._profileList().map((each) => this._profileKeyFor(each.id));
    if (list === 'todo_list') return this._ownedLists().map((row) => row.key);
    return list === 'calendar'
      ? this._calendarKeys(this._ownedCalendars())
      : [...this._buttonKeysFor(Buttons.writtenButtons(this._config!).length)];
  }

  /**
   * The profile whose page is open, whose calendars and lists its handles reorder among.
   *
   * @returns Its id, else undefined
   */
  private _pageProfile(): string | undefined {
    const route = this._nav.route;
    return route.kind === 'profile' ? route.id : undefined;
  }

  /**
   * The calendars a handle reorders among: the open profile's, each with its entries there.
   *
   * @returns The calendars, in the order written
   */
  private _ownedCalendars(): ReadonlyArray<CalendarList.CalendarGroup> {
    const owner = this._pageProfile();
    return owner === undefined
      ? CalendarList.groups(this._listState())
      : this._calendarSiblings('', owner);
  }

  /**
   * The lists a handle reorders among: the open profile's.
   *
   * @returns Their rows, in the order written
   */
  private _ownedLists(): ReturnType<typeof TodoList.listRows> {
    const rows = TodoList.listRows(this._todoListState());
    const owner = this._pageProfile();
    if (owner === undefined) return rows;
    const config = this._config as unknown as Record<string, unknown>;
    return rows.filter((row) => Profiles.ownerOfList(config, row.entity)?.id === owner);
  }

  /**
   * The keyboard grab on a list, while the list still holds its row where it was picked up; a
   * grab the list has moved under (another editor's write, an undo) holds nothing.
   *
   * @param list - Which list, else either
   * @returns The grab, or undefined
   */
  private _grabbed(list?: ReorderList): Grab | undefined {
    const grab = this._grab;
    if (grab === undefined || (list !== undefined && grab.list !== list) || !this._config) {
      return undefined;
    }
    const keys = this._reorderKeys(grab.list);
    return keys.length === grab.total && keys[grab.from] === grab.key ? grab : undefined;
  }

  /**
   * A row's drag handle, a calendar's or a toolbar button's: Space picks it up and
   * drops it, the arrow keys move it while held, Alt+Arrow moves it at once, and a pointer drags
   * it.
   *
   * @param list - Which list
   * @param id - The calendar's entity id, or the button's key
   * @param key - Its key for reordering
   * @param name - Its name
   * @param ctx - Schema context
   * @returns The handle
   */
  private _handle(
    list: ReorderList,
    id: string,
    key: number,
    name: string,
    ctx: SchemaCtx,
  ): TemplateResult {
    return ReorderView.dragHandle({
      focus: handleFocus(list, id),
      moves: list === 'calendar' ? id : undefined,
      name: this._string(ctx, 'reorder.handle', { name }),
      tooltip: this._string(ctx, 'reorder.tooltip', { name }),
      pressed: this._grabbed(list)?.key === key,
      onKeydown: (event) => this._handleKeydown(event, list, key),
      onClick: () => {
        // A Space the keydown already took, or the end of a drag, also clicks.
        if (this._swallowClick) this._swallowClick = false;
        else this._toggleGrab(list, key);
      },
      onPointerdown: (event) => {
        this._swallowClick = false;
        this._dragStart(event, list);
      },
      onBlur: () => {
        this._swallowClick = false;
        const grab = this._grabbed(list);
        if (grab?.key === key) this._putBack(grab, false);
      },
    });
  }

  /**
   * A key on a handle: Space picks its row up or drops it; while it is held, the arrow keys move
   * it one place, focus staying on the handle. Escape reaches the editor's own rule
   * (`_onKeydown`), and Alt+Arrow without a grab moves the row at once (`_moveByKey`).
   *
   * @param event - The `keydown`
   * @param list - Which list
   * @param key - The handle's row key
   */
  private _handleKeydown(event: KeyboardEvent, list: ReorderList, key: number): void {
    const grab = this._grabbed(list);
    const arrow = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    const space =
      event.key === ' ' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    // The button may click on Space's keyup as well: that click is swallowed. Any other key, Enter
    // among them, clicks for itself.
    this._swallowClick = space;
    if (space) {
      if (!event.repeat) this._toggleGrab(list, key);
    } else if (grab?.key === key && arrow !== 0) {
      this._grab = { ...Reorder.moveBy(grab, arrow), list };
      this._sayGrab(this._grab, false);
      // The held row stays in sight as it moves past the edge of what scrolls the editor.
      const row = (event.currentTarget as Element).closest('[data-reorder]');
      void this.updateComplete.then(() => row?.scrollIntoView?.({ block: 'nearest' }));
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  /**
   * Picks a row up, or drops the one held: the drop writes once, where it moved.
   *
   * @param list - Which list
   * @param key - The row's key
   */
  private _toggleGrab(list: ReorderList, key: number): void {
    const grab = this._grabbed(list);
    if (grab !== undefined) {
      if (grab.key !== key) return;
      this._grab = undefined;
      if (grab.at === grab.from) this._putBack(grab, true);
      else if (list === 'button') this._moveButton(grab.from, grab.at, handleFocus(list, key));
      else if (list === 'profile') {
        const id = this._profileList()[grab.from].id;
        this._moveProfile(id, grab.at, handleFocus(list, id));
      } else if (list === 'todo_list') {
        const entity = this._grabbedList(grab);
        this._moveTodoList(entity, grab.at, handleFocus(list, entity));
      } else {
        const entityId = this._grabbedCalendar(grab);
        this._moveCalendar(entityId, grab.at, handleFocus(list, entityId), this._pageProfile());
      }
      return;
    }
    if (this._drag !== undefined) return;
    this._grab = { ...Reorder.grab(this._reorderKeys(list), key), list };
    this._sayGrab(this._grab, true);
  }

  /**
   * The calendar a grab holds.
   *
   * @param grab - The grab, still valid
   * @returns Its entity id
   */
  private _grabbedCalendar(grab: Reorder.GrabState): string {
    return this._ownedCalendars()[grab.from].entityId;
  }

  /**
   * The to-do list a grab holds.
   *
   * @param grab - The grab, still valid
   * @returns Its entity id
   */
  private _grabbedList(grab: Reorder.GrabState): string {
    return this._ownedLists()[grab.from].entity;
  }

  /**
   * The name of the row a grab holds: its calendar's, or its button's.
   *
   * @param grab - The grab, still valid
   * @returns The name
   */
  private _grabbedName(grab: Grab): string {
    if (grab.list === 'calendar') return this._calendarName(this._grabbedCalendar(grab));
    if (grab.list === 'todo_list') return this._listName(grab.key);
    if (grab.list === 'profile') return this._profileName(this._profileList()[grab.from]);
    return Buttons.buttonTitle(
      Buttons.writtenButtons(this._config!)[grab.from],
      grab.from,
      this._string(this._ctx, 'toolbar.buttons.untitled'),
    );
  }

  /**
   * The grab's words: where the held row stands, and as it is picked up the keys, the same words
   * the line under the list shows.
   *
   * @param grab - The grab
   * @param keys - Whether to say the keys too
   */
  private _sayGrab(grab: Grab, keys: boolean): void {
    const ctx = this._ctx;
    const position = this._grabPosition(grab, ctx);
    this._say(
      keys ? `${position} ${this._string(ctx, 'reorder.keys', this._keyCaps(ctx))}` : position,
    );
  }

  /**
   * "Anna, position 2 of 5.", for a grab.
   *
   * @param grab - The grab
   * @param ctx - Schema context
   * @returns The sentence
   */
  private _grabPosition(grab: Grab, ctx: SchemaCtx): string {
    return this._string(ctx, 'reorder.status', {
      name: this._grabbedName(grab),
      position: grab.at + 1,
      total: grab.total,
    });
  }

  /**
   * What the key caps in the grab's line read.
   *
   * @param ctx - Schema context
   * @returns The caps, by placeholder
   */
  private _keyCaps(ctx: SchemaCtx): Record<string, string> {
    return {
      up: '↑',
      down: '↓',
      space: this._string(ctx, 'reorder.space'),
      esc: this._string(ctx, 'reorder.esc'),
    };
  }

  /**
   * Puts the held row back where it was picked up, writing nothing, and says so.
   *
   * @param grab - The grab
   * @param refocus - Whether focus returns to its handle: after Escape, not after focus left it
   */
  private _putBack(grab: Grab, refocus: boolean): void {
    const name = this._grabbedName(grab);
    const id =
      grab.list === 'calendar'
        ? this._grabbedCalendar(grab)
        : grab.list === 'todo_list'
          ? this._grabbedList(grab)
          : grab.list === 'profile'
            ? this._profileList()[grab.from].id
            : String(grab.key);
    this._grab = undefined;
    this._sayPutBack(name, grab.from, grab.total);
    if (refocus) {
      this._focusSoon([Focus.byFocusKey(handleFocus(grab.list, id))]);
    }
  }

  /**
   * Says a row is back where it was: "Put Anna back at position 2 of 5."
   *
   * @param name - The row's name
   * @param at - Its place, which nothing has moved, counting from zero
   * @param total - How many rows the list has
   */
  private _sayPutBack(name: string, at: number, total: number): void {
    this._say(
      this._string(this._ctx, 'reorder.put_back', {
        name,
        position: at + 1,
        total: total,
      }),
    );
  }

  /**
   * A pointer pressed on a handle: once it travels, the row follows it, and letting go drops it
   * where it is shown, as one write; a cancel puts it back.
   *
   * @param event - The `pointerdown`
   * @param list - Which list
   */
  private _dragStart(event: PointerEvent, list: ReorderList): void {
    if (this._drag !== undefined || this._grabbed() !== undefined) return;
    this._drag = ReorderView.pointerDrag(event, scrollContainer(this), (outcome) => {
      this._drag = undefined;
      if (outcome === undefined || !this._config) return;
      // The click a mouse makes on letting go; a touch makes none, and the next press clears it.
      this._swallowClick = true;
      const id = outcome.ids[outcome.from];
      if (list === 'button') {
        const keys = this._reorderKeys(list).map(String);
        const from = keys.indexOf(id);
        // A button a change from outside took away goes nowhere to be put back.
        if (from < 0) return;
        if (!outcome.dropped) {
          const name = Buttons.buttonTitle(
            Buttons.writtenButtons(this._config)[from],
            from,
            this._string(this._ctx, 'toolbar.buttons.untitled'),
          );
          this._sayPutBack(name, from, keys.length);
        } else if (outcome.at !== outcome.from) {
          this._moveButton(
            from,
            Reorder.placeIn(keys, outcome.ids, id, outcome.at),
            handleFocus(list, id),
          );
        }
        return;
      }
      if (list === 'profile') {
        const ids = this._profileList().map((profile) => profile.id);
        const from = ids.indexOf(id);
        // A profile a change from outside took off the card goes nowhere to be put back.
        if (from < 0) return;
        if (!outcome.dropped) {
          this._sayPutBack(this._profileName(this._profileList()[from]), from, ids.length);
        } else if (outcome.at !== outcome.from) {
          this._moveProfile(
            id,
            Reorder.placeIn(ids, outcome.ids, id, outcome.at),
            handleFocus(list, id),
          );
        }
        return;
      }
      if (list === 'todo_list') {
        const rows = this._ownedLists();
        const lists = rows.map((row) => row.entity);
        if (!outcome.dropped) {
          // A list a change from outside took off the card goes nowhere to be put back.
          const row = rows.find((each) => each.entity === id);
          if (row !== undefined) {
            this._sayPutBack(this._listName(row.key), lists.indexOf(id), lists.length);
          }
        } else if (outcome.at !== outcome.from) {
          this._moveTodoList(
            id,
            Reorder.placeIn(lists, outcome.ids, id, outcome.at),
            handleFocus(list, id),
          );
        }
        return;
      }
      const all = this._ownedCalendars().map((calendar) => calendar.entityId);
      if (!outcome.dropped) {
        // A calendar a change from outside took off the card goes nowhere to be put back.
        if (all.includes(id)) {
          this._sayPutBack(this._calendarName(id), all.indexOf(id), all.length);
        }
      } else if (outcome.at !== outcome.from) {
        this._moveCalendar(
          id,
          Reorder.placeIn(all, outcome.ids, id, outcome.at),
          handleFocus(list, id),
          this._pageProfile(),
        );
      }
    });
  }

  /**
   * The landing's Profiles block (backlog item 821, DESIGN §8 and A34): its title and the line
   * under it, Add alone in its header, then a row per profile in card order, which is the order of
   * its chips, lanes and Assigned To, each with its handle, avatar, name and the calendars and
   * lists it holds (a lock after a private calendar), a chevron to its page and its ⋮; the line a
   * removal left where the row was; then All Calendars & Lists, a row shaped like the overview's
   * other rows, where Move & Copy lives; then what a card with lists needs said.
   *
   * @param ctx - Schema context
   * @returns The block
   */
  private _renderProfiles(ctx: SchemaCtx): TemplateResult {
    const rows = this._profileRows(ctx);
    const status = this._status;
    // A calendar's or a list's removal leaves its line among the profiles, where its row was.
    const bar =
      status?.kind === 'entry' || status?.kind === 'todo_list'
        ? { at: status.at, bar: this._renderStatus(ctx, [status.kind]) as TemplateResult }
        : undefined;
    const kinds: ReadonlyArray<StatusLine['kind']> = ['story'];
    const lists = Todos.todosApply(this._config!);
    const body =
      rows.length === 0 && bar === undefined
        ? CalendarView.emptyCalendars(
            this._string(ctx, 'profiles.empty'),
            this._string(ctx, 'profiles.empty_note'),
          )
        : ProfilesView.profileList(rows, bar);
    return html`<section class="page-group cal-block profiles-block" data-heading="calendars">
        <div class="profiles-head">
          <h3 class="heading" tabindex="-1">${this._string(ctx, CALENDARS_BLOCK.titleKey)}</h3>
          ${CalendarView.textButton(
            {
              label: this._string(ctx, 'profiles.add'),
              focus: 'add',
              iconPath: mdiPlus,
              onPress: () => this._openAdd('add'),
            },
            ' add-action',
          )}
        </div>
        <p class="hint profiles-hint">${this._string(ctx, 'profiles.hint')}</p>
        ${this._renderStatusLines(ctx, kinds)} ${this._renderStartedWith(ctx)} ${body}
        ${this._renderGrabStatus(ctx, 'profile')}
        ${
          rows.length === 0
            ? nothing
            : html`<div class="profiles-all">
                ${Overview.navRow(
                  {
                    key: 'all-sources',
                    iconPath: mdiFormatListBulleted,
                    title: this._string(ctx, 'profiles.all_sources'),
                    summary: this._string(ctx, 'profiles.all_sources.summary'),
                  },
                  () => this._openAllSources('all-sources'),
                )}
              </div>`
        }
        ${lists ? this._renderListProblems(ctx) : nothing}
      </section>
      ${lists ? this._renderListHints(ctx) : (this._renderListNotices(ctx) ?? nothing)}
      ${this._renderAddDialog(ctx)}`;
  }

  /**
   * Opens Add (DESIGN §8): the editor's own modal dialog, the name first, nothing written until Add.
   *
   * @param opener - The control that opened it, which focus returns to
   * @param sources - What it starts with
   */
  private _openAdd(opener: string, sources: ReadonlyArray<string> = []): void {
    this._profilePaletteRun++;
    this._adding = AddProfile.fresh(opener, sources);
    // Into the name's own input once the dialog is shown, a microtask after it is drawn.
    void this.updateComplete.then(() =>
      setTimeout(() => {
        const name = this.renderRoot.querySelector<HTMLElement>(
          `[data-add-dialog] ${Focus.byFocusKey('add-name')}`,
        );
        if (name) Focus.focusInto(name);
      }),
    );
  }

  /** Closes Add, focus back on the button that opened it, writing nothing. */
  private _cancelAdd = (): void => {
    const opener = this._adding?.opener ?? 'add';
    this._adding = undefined;
    this._focusSoon([Focus.byFocusKey(opener), Focus.byFocusKey('add')]);
  };

  /**
   * The Add dialog (DESIGN §8, RD6 A1–A7): Name ("Who or what is it?") with Home Assistant's
   * matches offered under it, one press each, Home Assistant Person, Avatar, Color, then
   * Calendars & Lists, any number or none; Cancel and Add. A name another profile shows offers
   * Open Anna instead; a list already under a profile says it moves here.
   * Escape closes it and nothing else: Home Assistant's own dialog under it stays open.
   *
   * @param ctx - Schema context
   * @returns The dialog, or nothing while it is closed
   */
  private _renderAddDialog(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const draft = this._adding;
    if (draft === undefined) return nothing;
    const paletteRun = this._profilePaletteRun;
    const config = this._config as unknown as Record<string, unknown>;
    const hass = this.hass ?? undefined;
    const chassis = Subforms.chassisSchemas(ctx.language);
    const offers = AddProfile.offersFor(draft, config, hass);
    const holder = AddProfile.nameHolder(draft, config, hass);
    const shown = AddProfile.nameOf(draft, hass);
    const update = (next: AddProfile.Draft & { readonly avatarKind?: Profiles.AvatarKind }) => {
      this._adding = next;
    };
    const offerRow =
      offers.length === 0
        ? nothing
        : html`<div class="add-offers" data-add-offers>
            <span class="hint">${this._string(ctx, 'profiles.add.found')}</span>
            ${offers.map((offer) => {
              const label = this._string(ctx, Subforms.OFFER_KEYS[offer.kind], {
                name: offer.name,
              });
              return CalendarView.textButton(
                {
                  label: offer.ambiguous ? `${label} (${offer.entity})` : label,
                  focus: `add-offer:${offer.entity}`,
                  iconPath: offer.kind === 'person' ? mdiPlus : SOURCE_KIND_ICONS[offer.kind],
                  onPress: () => update(AddProfile.take(draft, offer)),
                },
                ' link-button add-offer',
              );
            })}
            ${
              offers.length > 1
                ? CalendarView.textButton(
                    {
                      label: this._string(ctx, 'profiles.add.offer_all', { count: offers.length }),
                      focus: 'add-offer-all',
                      onPress: () => update(AddProfile.takeAll(draft, offers)),
                    },
                    ' link-button add-offer',
                  )
                : nothing
            }
          </div>`;
    const places = new Map(
      draft.sources.map((entity) => [
        entity,
        this._secondPlace(ctx, entity, {
          name: shown || this._string(ctx, 'quick_setup.people.new'),
        }),
      ]),
    );
    const picked = draft.sources.map((entity) => {
      const list = TodoList.isListId(entity);
      const from = list ? AddProfile.listHolder(config, entity) : undefined;
      const name = this._heldName(entity);
      const removeName = this._string(ctx, 'profiles.sources.remove', { name });
      return {
        key: entity,
        kind: list ? ('list' as const) : ('calendar' as const),
        name: places.get(entity)!.name,
        entity,
        note:
          from === undefined
            ? undefined
            : this._string(ctx, 'profiles.add.moves', { owner: this._profileName(from) }),
        remove: {
          name: name === entity ? removeName : `${removeName} (${entity})`,
          onRemove: () => update({ ...draft, sources: draft.sources.filter((e) => e !== entity) }),
        },
      };
    });
    const schema = this._keep('add.pick.schema', [], () => Subforms.chassisSchemas().addCalendar);
    const [pickHass, pickFeed] = this._feed(schema, ctx.language);
    return html`<dialog
      class="add-dialog"
      data-add-dialog
      aria-labelledby="add-dialog-title"
      ${ref((element) => {
        // Lit hands the element over before it is in the document, where showModal throws.
        const dialog = element as HTMLDialogElement | undefined;
        queueMicrotask(() => {
          if (dialog?.isConnected && !dialog.open && typeof dialog.showModal === 'function') {
            dialog.showModal();
          }
        });
      })}
      @cancel=${(event: Event) => {
        event.preventDefault();
        this._cancelAdd();
      }}
      @keydown=${(event: KeyboardEvent) => {
        // Escape closes this dialog alone: past it, Home Assistant closes its whole editor.
        if (event.key !== 'Escape' || event.defaultPrevented || this._escapeDialogColor(event))
          return;
        event.preventDefault();
        event.stopPropagation();
        this._cancelAdd();
      }}
    >
      <div class="add-dialog-head">
        <h2 id="add-dialog-title">${this._string(ctx, 'profiles.add.title')}</h2>
        <button
          type="button"
          class="icon-button"
          data-focus="add-close"
          aria-label=${this._string(ctx, 'profiles.add.cancel')}
          @click=${this._cancelAdd}
        >
          ${icon(mdiClose)}
        </button>
      </div>
      <div class="add-dialog-body">
        ${this._renderPeopleField(
          ctx,
          'add-name',
          chassis.peopleName,
          { name: draft.name },
          this._string(ctx, 'profiles.add.name'),
          shown !== '' && draft.name.trim() === ''
            ? this._string(ctx, 'profiles.add.name_from', { name: shown })
            : this._string(ctx, 'profiles.add.name_note'),
          (value) => update({ ...draft, name: typeof value.name === 'string' ? value.name : '' }),
        )}
        ${offerRow}
        ${
          holder === undefined
            ? nothing
            : html`<p class="people-note" data-add-holder>
                <span
                  >${this._string(ctx, 'profiles.add.taken', { name: this._profileName(holder) })}</span
                >
                ${CalendarView.textButton(
                  {
                    label: this._string(ctx, 'profiles.add.open', {
                      name: this._profileName(holder),
                    }),
                    focus: 'add-open',
                    onPress: () => {
                      this._adding = undefined;
                      this._open({ kind: 'profile', id: holder.id }, draft.opener);
                    },
                  },
                  ' link-button',
                )}
              </p>`
        }
        ${this._renderPeopleField(
          ctx,
          'add-person',
          chassis.peoplePerson,
          draft.person === undefined ? {} : { person: draft.person },
          this._string(ctx, 'profiles.person'),
          this._string(ctx, 'profiles.person.helper'),
          (value) =>
            update({
              ...draft,
              person:
                typeof value.person === 'string' && value.person !== '' ? value.person : undefined,
            }),
        )}
        ${this._renderPeopleField(
          ctx,
          'add-avatar-kind',
          chassis.profileAvatarKind,
          { avatar_kind: Profiles.avatarKindOf(draft.avatar) },
          this._string(ctx, 'profiles.avatar_kind'),
          this._string(ctx, Subforms.AVATAR_HELPER_KEYS[Profiles.avatarKindOf(draft.avatar)]),
          (value) =>
            update({
              ...draft,
              avatar: Profiles.avatarFor(value.avatar_kind as Profiles.AvatarKind, undefined),
              avatarKind: value.avatar_kind as Profiles.AvatarKind,
            }),
        )}
        ${(() => {
          const chosen = draft.avatarKind ?? Profiles.avatarKindOf(draft.avatar);
          if (!Profiles.AVATAR_VALUE_KINDS.includes(chosen)) return nothing;
          return this._renderPeopleField(
            ctx,
            'add-avatar',
            Subforms.PROFILE_AVATAR_VALUE[chosen]!,
            { avatar: draft.avatar ?? '' },
            this._string(ctx, Subforms.AVATAR_VALUE_KEYS[chosen]!),
            '',
            (value) =>
              update({
                ...draft,
                avatar: Profiles.avatarFor(
                  chosen,
                  typeof value.avatar === 'string' ? value.avatar.trim() : undefined,
                ),
              }),
          );
        })()}
        ${this._renderSwatches(
          ctx,
          'add-color',
          `add-color:${paletteRun}`,
          draft.color,
          this._automaticProfileColor(this._config!, draft.sources),
          (color) => {
            if (this._profilePaletteRun === paletteRun && this._adding !== undefined) {
              update({ ...this._adding, color: color || undefined });
            }
          },
        )}
        <h3 class="heading">${this._string(ctx, 'profiles.heading.children')}</h3>
        ${
          picked.length === 0
            ? html`<p class="hint">
                ${
                  // A first-time card: a profile that holds nothing is rarely what was meant.
                  (this._config?.entities ?? []).length === 0 &&
                  TodoList.entriesOf(this._config?.todo_lists).length === 0
                    ? this._string(ctx, 'profiles.add.first')
                    : this._string(ctx, 'profiles.add.none_yet')
                }
              </p>`
            : ProfilesView.pickedRows(picked)
        }
        ${[...places.values()].map(({ wider }) =>
          wider === undefined ? nothing : html`<p class="people-note" data-wider>${wider}</p>`,
        )}
        <div
          class="field"
          data-focus="add-picker"
          tabindex="-1"
          role="group"
          aria-label=${this._string(ctx, 'profiles.pick')}
        >
          <ha-form
            class="people-form"
            data-hass=${pickFeed}
            .hass=${pickHass}
            .data=${this._intern('add.pick.data', {})}
            .schema=${schema}
            .computeLabel=${this._keep(
              'add.pick.label',
              ctx.language,
              () => () => this._string(ctx, 'profiles.pick'),
            )}
            .computeHelper=${this._keep('add.pick.helper', ctx.language, () => () => '')}
            @value-changed=${(event: CustomEvent) => {
              event.stopPropagation();
              const pick = (event.detail?.value as { pick?: unknown } | undefined)?.pick;
              if (typeof pick !== 'string' || pick === '' || draft.sources.includes(pick)) return;
              update({ ...draft, sources: [...draft.sources, pick] });
            }}
          ></ha-form>
        </div>
        ${this._renderCreateOffers(ctx)}
      </div>
      <div class="add-dialog-actions">
        ${CalendarView.textButton({
          label: this._string(ctx, 'profiles.add.cancel'),
          focus: 'add-cancel',
          onPress: this._cancelAdd,
        })}
        <button
          type="button"
          class="text-button filled"
          data-focus="add-confirm"
          ?disabled=${
            !AddProfile.canAdd(draft, hass) ||
            holder !== undefined ||
            this._invalidProfileColor(`add-color:${paletteRun}`)
          }
          @click=${() => this._confirmAdd()}
        >
          ${this._string(ctx, 'profiles.add')}
        </button>
      </div>
    </dialog>`;
  }

  /**
   * Add: writes the profile the dialog holds, with its calendars and lists, as one undo step, and
   * opens its page. A list already under another profile moves here.
   */
  private _confirmAdd(): void {
    const draft = this._adding;
    const hass = this.hass ?? undefined;
    const config = this._config as unknown as Record<string, unknown>;
    if (
      draft === undefined ||
      !AddProfile.canAdd(draft, hass) ||
      this._invalidProfileColor(`add-color:${this._profilePaletteRun}`)
    )
      return;
    if (AddProfile.nameHolder(draft, config, hass) !== undefined) return;
    const name = AddProfile.nameOf(draft, hass);
    // Read from the card as the dialog showed it, before the lists it adds are on it.
    const automatic = this._automaticProfileColor(this._config!, draft.sources);
    let id: string | undefined;
    const added = this._commit(
      this._string(this._ctx, 'profiles.history.add', { name }),
      undefined,
      () =>
        this._writeTree((tree) => {
          let raw = tree.config;
          for (const entity of draft.sources) {
            if (!TodoList.isListId(entity) || AddProfile.listHolder(raw, entity) !== undefined) {
              continue;
            }
            const result = TodoYaml.addTodoList(raw, entity);
            if (result.before !== undefined) this._listsBefore = result.before;
            raw = result.raw;
          }
          const result = Profiles.addProfile(
            { config: raw, keys: tree.keys },
            AddProfile.toNewProfile(draft, this._mintEntryKey, hass, automatic),
          );
          id = result.id;
          return HeldBack.withHeldBack(tree, result.tree, this._mintEntryKey);
        }),
      'add',
    );
    if (!added || id === undefined) return;
    this._adding = undefined;
    this._say(this._string(this._ctx, 'profiles.added', { name }));
    this._open({ kind: 'profile', id }, draft.opener);
  }

  /** A profile's key for reordering, by its id, made once per editor session. */
  private _profileKeys = new Map<string, number>();
  private _nextProfileKey = 0;

  /**
   * A profile's key for reordering.
   *
   * @param id - The profile's id
   * @returns Its key
   */
  private _profileKeyFor(id: string): number {
    let key = this._profileKeys.get(id);
    if (key === undefined) {
      key = this._nextProfileKey++;
      this._profileKeys.set(id, key);
    }
    return key;
  }

  /**
   * The profiles as the editor holds them.
   *
   * @returns The profiles, in order
   */
  private _profileList(): ReadonlyArray<Types.Profile> {
    return Profiles.profilesOf(this._config as unknown as Record<string, unknown>);
  }

  /**
   * A profile's name, as the card shows it.
   *
   * @param profile - The profile
   * @param config - The configuration it is read in: the editor's, or one Move & Copy would write
   * @returns The name
   */
  private _profileName(
    profile: Types.Profile,
    config: Record<string, unknown> = this._config as unknown as Record<string, unknown>,
  ): string {
    return Profiles.nameOf(profile, config, this.hass ?? undefined);
  }

  /**
   * A profile's avatar, drawn as the card draws it.
   *
   * @param profile - The profile
   * @param config - The configuration it is read in: the editor's, or one Move & Copy would write
   * @returns The avatar
   */
  private _profileAvatar(
    profile: Types.Profile,
    config: Record<string, unknown> = this._config as unknown as Record<string, unknown>,
  ): TemplateResult {
    const name = this._profileName(profile, config);
    // As the card resolves it (`rendering/avatar-shape.ts`), with its color resolved here: the
    // card's color resolution reads its event code, which the editor's bundle leaves out.
    const first = profile.calendars[0] ?? profile.lists[0];
    const color = this._profileColor(profile);
    const data = resolveAvatar(
      {
        name,
        ...(profile.person !== undefined && { person: profile.person }),
        ...(color !== undefined && { color }),
        ...(profile.avatar !== undefined && { avatar: profile.avatar }),
        ...(first !== undefined && { iconSource: first }),
      },
      this.hass ?? undefined,
      this._ctx.language,
    );
    // Holding with its own copy, the editor settles the person it draws itself, as the card would
    // (`rendering/picture.ts` › `settlePictures`); handed the card's holder, the card does.
    const person = data?.person;
    if (this.holdPicture === undefined && person !== undefined && this.hass?.states?.[person]) {
      settlePictures([person], (each) => PersonPictures.personPicture(each, this.hass));
    }
    return ProfilesView.avatar(
      data,
      initialsOf(name, this._ctx.language),
      this.holdPicture ?? holdPicture,
      color,
    );
  }

  /**
   * A profile's color as the card draws it, as `rendering/avatar.ts` › `profileColor` reads it: as
   * written, else its Automatic color (DESIGN A22, `config/profiles.ts` › `profileColors`), a
   * template resolved, and `home-assistant` Home Assistant's color for a calendar, else the card's
   * accent. That calendar is its first, for its avatar and its lists; a calendar that takes its
   * profile's color reads its own.
   *
   * @param profile - The profile
   * @param from - The calendar `home-assistant` reads; unset, the profile's first
   * @param config - The configuration it is read in: the editor's, or one Move & Copy would write
   * @returns A CSS color, or undefined where a profile is not on the card
   */
  private _profileColor(
    profile: Types.Profile,
    from?: string,
    config: Record<string, unknown> = this._config as unknown as Record<string, unknown>,
  ): string | undefined {
    const own = profile.color ?? this._profileColors(config).get(profile.id);
    if (own === undefined) return undefined;
    if (!EntityColors.isEntityColorSentinel(own)) return this._calendarColor(own);
    this._registryWanted = true;
    const first = from ?? profile.calendars[0];
    const registry = first === undefined ? undefined : EntityColors.entityColors().get(first);
    if (registry !== undefined) return registry;
    const card = this._config?.accent_color;
    return typeof card === 'string' && card !== '' && !EntityColors.isEntityColorSentinel(card)
      ? this._calendarColor(card)
      : Config.DEFAULT_CONFIG.accent_color;
  }

  /** Every profile's color by configuration, as `_profileColors` read it last. */
  private _profileColorsRead = new WeakMap<object, ReadonlyMap<string, string>>();

  /**
   * Every profile's color, by id: as written, else its Automatic one, as the card resolves it.
   *
   * @param config - The working form, or one Move & Copy would write
   * @returns The colors
   */
  private _profileColors(config: Record<string, unknown>): ReadonlyMap<string, string> {
    let colors = this._profileColorsRead.get(config);
    if (colors === undefined) {
      colors = CardProfiles.profileColors(
        CardProfiles.readProfiles(Profiles.toNested(config).profiles),
        config.accent_color,
        config.duplicate_accent_color,
      );
      this._profileColorsRead.set(config, colors);
    }
    return colors;
  }

  /**
   * The color a profile takes from Automatic (DESIGN A22): its color now where it writes none,
   * else the one it would take with its own taken away.
   *
   * @param id - The profile's id
   * @returns The color
   */
  private _automaticOf(id: string): string | undefined {
    const config = this._config as unknown as Record<string, unknown>;
    // The upgrade chose each in order, before the next was written: its color reads as Automatic.
    const chosen = Profiles.automaticColorOf(config, id, true);
    return Profiles.headOf(config, id).color === chosen
      ? chosen
      : Profiles.automaticColorOf(config, id);
  }

  /**
   * The rows of the Calendars & Lists block.
   *
   * @param ctx - Schema context
   * @returns The rows, in profile order
   */
  private _profileRows(ctx: SchemaCtx): ProfilesView.ProfileRowModel[] {
    const config = this._config as unknown as Record<string, unknown>;
    const profiles = this._profileList();
    const grab = this._grabbed('profile');
    const keys = profiles.map((profile) => this._profileKeyFor(profile.id));
    const preview = grab === undefined ? undefined : Reorder.order(keys, grab);
    return profiles.map((profile, at) => {
      const name = this._profileName(profile);
      const secret = new Set(Profiles.privateCalendars(config, profile.id));
      const children: ProfilesView.ChildName[] = [
        ...profile.calendars.map((entity) => ({
          kind: 'calendar' as const,
          name: this._calendarName(entity),
          private: secret.has(entity),
        })),
        ...profile.lists.map((entity) => ({
          kind: 'list' as const,
          name: TodoList.listName(
            (this._config!.todo_lists as unknown[] | undefined)?.find(
              (item) => Profiles.entityOf(item) === entity,
            ) ?? entity,
            this.hass ?? undefined,
          ),
        })),
      ];
      const said = [
        name,
        ...children.map((child) =>
          child.private
            ? this._string(ctx, 'profiles.private_named', { name: child.name })
            : child.name,
        ),
      ];
      const rowKey = `profile:${profile.id}`;
      const open = this._openStrip === rowKey;
      const label = this._string(ctx, 'calendars.actions', { name });
      return {
        id: profile.id,
        key: keys[at],
        name,
        avatar: this._profileAvatar(profile),
        children,
        empty: this._string(ctx, 'profiles.summary.empty'),
        editName: this._string(ctx, 'profiles.edit_row', { row: said.join(', ') }),
        handle: this._handle('profile', profile.id, keys[at], name, ctx),
        more: { key: rowKey, name: label, open, onToggle: () => this._toggleStrip(rowKey) },
        strip: open
          ? CalendarView.strip(rowKey, label, this._profileStripActions(profile, ctx))
          : undefined,
        grabbed: grab?.key === keys[at],
        place: preview?.indexOf(keys[at]),
        onOpen: () => this._open({ kind: 'profile', id: profile.id }, `profile-row:${profile.id}`),
      };
    });
  }

  /**
   * What a profile's ⋮ offers (A34): Move Up and Move Down, Duplicate, and Remove.
   *
   * @param profile - The profile
   * @param ctx - Schema context
   * @returns The actions
   */
  private _profileStripActions(profile: Types.Profile, ctx: SchemaCtx): CalendarView.StripAction[] {
    const profiles = this._profileList();
    const place = profiles.findIndex((each) => each.id === profile.id);
    const name = this._profileName(profile);
    const focus = `strip:profile:${profile.id}:`;
    return [
      {
        id: 'up',
        label: this._string(ctx, 'toolbar.buttons.move_up'),
        icon: mdiArrowUp,
        name: this._string(ctx, 'strip.move_up', { name }),
        disabled: place === 0,
        onPress: () => this._moveProfile(profile.id, place - 1, `${focus}up`),
      },
      {
        id: 'down',
        label: this._string(ctx, 'toolbar.buttons.move_down'),
        icon: mdiArrowDown,
        name: this._string(ctx, 'strip.move_down', { name }),
        disabled: place === profiles.length - 1,
        onPress: () => this._moveProfile(profile.id, place + 1, `${focus}down`),
      },
      {
        id: 'duplicate',
        label: this._string(ctx, 'entity.duplicate'),
        icon: mdiContentDuplicate,
        name: this._string(ctx, 'strip.duplicate', { name }),
        onPress: () => this._duplicateProfile(profile.id),
      },
      {
        id: 'remove',
        label: this._string(ctx, 'entity.remove'),
        icon: mdiDeleteOutline,
        name: interpolate(this._string(ctx, 'strip.remove'), { name }),
        danger: true,
        onPress: () => this._removeProfile(profile.id),
      },
    ];
  }

  /**
   * Writes a change to the profiles, their calendar entries and lists as one, the entries' keys
   * moved with them: the caller wraps it in its undo step.
   *
   * @param make - The tree after the change, from the tree as it stands
   */
  private _writeTree(make: (tree: Profiles.Tree) => Profiles.Tree | undefined): void {
    if (!this._prepareForWrite()) return;
    const raw = this._rawConfig;
    const entities = Array.isArray(raw.entities) ? raw.entities : [];
    const next = make({ config: raw, keys: this._entryKeysFor(entities.length) });
    if (next === undefined) return;
    this._entryKeys = [...next.keys];
    this._writeYamlPrepared(() => ({ ...next.config }));
  }

  /**
   * Writes one of a profile's own settings, as one undo step; its id never changes.
   *
   * @param id - The profile's id
   * @param setting - The setting's name, for the step's label
   * @param patch - What to write; `undefined` takes a key away
   * @param coalesceKey - The text field typed in, which later keystrokes join
   */
  private _writeProfile(
    id: string,
    setting: string,
    patch: Readonly<Record<string, unknown>>,
    coalesceKey?: string,
  ): void {
    // Written from its page alone. A change from outside that may hand its id to another profile
    // closes the page (`setConfig`), so a late change from a form drawn before writes nothing.
    const route = this._nav.route;
    if (route.kind !== 'profile' || route.id !== id) return;
    const profile = this._profileList().find((each) => each.id === id);
    if (profile === undefined) return;
    this._commit(
      this._string(this._ctx, 'profiles.history.change', {
        setting,
        name: this._profileName(profile),
      }),
      coalesceKey,
      () => this._writeYaml((raw) => Profiles.setHead(raw, id, patch)),
      `profile:${id}`,
    );
  }

  /**
   * Moves a profile, its calendars and lists with it, to another place, as one undo step: its
   * chip, lane and place in Assigned To move with it.
   *
   * @param id - The profile's id
   * @param to - Its new place, counting from zero
   * @param focusKey - The control that moved it
   */
  private _moveProfile(id: string, to: number, focusKey?: string): void {
    const profiles = this._profileList();
    const from = profiles.findIndex((profile) => profile.id === id);
    if (from < 0 || to < 0 || to >= profiles.length || to === from) return;
    const name = this._profileName(profiles[from]);
    const moved = this._commit(
      this._string(this._ctx, 'history.move', { name }),
      undefined,
      () => this._writeTree((tree) => Profiles.moveProfile(tree, id, to)),
      `profile:${id}`,
    );
    if (!moved) return;
    this._say(
      this._string(this._ctx, 'announce.moved', {
        name,
        position: to + 1,
        total: profiles.length,
      }),
    );
    void this.updateComplete.then(() => {
      const root = this.renderRoot;
      const target =
        focusKey === undefined
          ? undefined
          : root.querySelector<HTMLButtonElement>(Focus.byFocusKey(focusKey));
      Focus.focusFirst(root, [
        Focus.byFocusKey(handleFocus('profile', id)),
        ...(target && !target.disabled ? [Focus.byFocusKey(focusKey!)] : []),
        Focus.byFocusKey(`profile-row:${id}`),
      ]);
    });
  }

  /**
   * Adds a copy of a profile after it, as one undo step: its own settings under the next free
   * name, and a copy of each of its calendar entries. Its lists stay where they are, since a list
   * sits once on a card. The copy's page opens.
   *
   * @param id - The profile's id
   */
  private _duplicateProfile(id: string): void {
    const profile = this._profileList().find((each) => each.id === id);
    if (profile === undefined) return;
    const config = this._config as unknown as Record<string, unknown>;
    const name = this._profileName(profile);
    const copyName = Profiles.nextName(config, name, this.hass ?? undefined);
    let copy: string | undefined;
    const done = this._commit(
      this._string(this._ctx, 'history.duplicate', { name }),
      undefined,
      () =>
        this._writeTree((tree) => {
          const result = Profiles.duplicateProfile(tree, id, copyName, this._mintEntryKey);
          copy = result.id;
          return result.tree;
        }),
      `profile:${id}`,
    );
    if (!done || copy === undefined) return;
    this._openStrip = undefined;
    this._say(this._string(this._ctx, 'entry.duplicated', { name }));
    this._open({ kind: 'profile', id: copy }, `profile-row:${id}`);
  }

  /**
   * Removes a profile with every calendar and list under it, as one undo step: the landing shows
   * the line naming what left, with Undo, where its row was. Nothing is deleted in Home Assistant.
   *
   * @param id - The profile's id
   */
  private _removeProfile(id: string): void {
    const profiles = this._profileList();
    const at = profiles.findIndex((each) => each.id === id);
    if (at < 0) return;
    const profile = profiles[at];
    const ctx = this._ctx;
    const name = this._profileName(profile);
    const removed = this._commit(
      this._string(ctx, 'history.remove', { name }),
      undefined,
      () =>
        this._writeTree((tree) => {
          const next = Profiles.removeProfile(tree, id);
          // Taking the card's last lists with it undoes what the first list added, as removing
          // that list would (`TodoYaml.removeTodoList`: the switcher's To-dos, the To-dos view).
          if (next === undefined || profile.lists.length === 0) return next;
          return {
            ...next,
            config: TodoYaml.removeTodoList(next.config, profile.lists[0], this._listsBefore),
          };
        }),
      `profile:${id}`,
    );
    if (!removed) return;
    const text = this._removedWords(ctx, name, profile.calendars.length, profile.lists.length);
    this._afterRemove(text, at, text);
  }

  /**
   * "Removed Anna and her 2 calendars and 1 list from this card." for a removal.
   *
   * @param ctx - Schema context
   * @param name - The profile's name
   * @param calendars - How many calendars left with it
   * @param lists - How many lists left with it
   * @returns The words
   */
  private _removedWords(ctx: SchemaCtx, name: string, calendars: number, lists: number): string {
    if (calendars === 0 && lists === 0)
      return this._string(ctx, 'profiles.removed_empty', { name });
    return this._string(ctx, 'profiles.removed', {
      name,
      count: this._childCount(ctx, calendars, lists),
    });
  }

  /**
   * "2 calendars and 1 list".
   *
   * @param ctx - Schema context
   * @param calendars - How many calendars
   * @param lists - How many lists
   * @returns The words
   */
  private _childCount(ctx: SchemaCtx, calendars: number, lists: number): string {
    const parts = [
      calendars === 0
        ? undefined
        : calendars === 1
          ? this._string(ctx, 'profiles.summary.calendars_one')
          : this._string(ctx, 'profiles.summary.calendars', { count: calendars }),
      lists === 0
        ? undefined
        : lists === 1
          ? this._string(ctx, 'profiles.summary.lists_one')
          : this._string(ctx, 'profiles.summary.lists', { count: lists }),
    ].filter((part): part is string => part !== undefined);
    return EditorLocalize.formatList(ctx.language, parts, 'conjunction');
  }

  /**
   * Opens Move & Copy (DESIGN §8, A9): the editor's own modal dialog, nothing written until its
   * last step. Opened from a profile's Move To… or Move Them First, it starts with that profile's
   * calendars and lists picked; from a profile's Move Here, with that profile as where they go;
   * from All Calendars & Lists' Select, with what was selected. A list's Move Here on a profile's
   * page opens it at its review, the move already chosen, and stays on that page once it is done.
   *
   * @param options - The control that opened it, the profile whose calendars and lists it starts
   *   with, a profile it moves to, what it starts with picked, the action and step it opens at, and
   *   whether it stays on the page it was opened from
   */
  private _openMoveCopy(options: {
    readonly opener: string;
    readonly from?: string;
    readonly to?: string;
    readonly picked?: ReadonlyArray<MoveCopy.Source>;
    readonly action?: MoveCopy.Action;
    readonly step?: MoveCopy.Step;
    readonly stay?: boolean;
  }): void {
    const tree = this._moveTree();
    this._profilePaletteRun++;
    const picked =
      options.picked ?? (options.from === undefined ? [] : MoveCopy.sourcesOf(tree, options.from));
    this._openStrip = undefined;
    this._releaseSources();
    const flow = MoveCopy.start(options.opener, picked, options.to);
    const chosen =
      options.action === undefined
        ? flow
        : MoveCopy.chooseAction(flow, options.action, MoveCopy.itemsOf(tree));
    this._moveCopy = options.step === undefined ? chosen : { ...chosen, step: options.step };
    this._moveCopyStays = options.stay === true;
    this._focusSoon([`[data-move-dialog] .move-title`]);
  }

  /** Whether Move & Copy, once applied, leaves the editor on the page it was opened from. */
  private _moveCopyStays = false;

  /** Move & Copy while it is open. */
  @state() private _moveCopy?: MoveCopy.Flow;

  /**
   * The profiles emptied by the last Move, offered Remove and Keep beside the line it left, for
   * this visit.
   */
  @state() private _moveEmptied: ReadonlyArray<string> = [];

  /**
   * The tree Move & Copy reads: the working form and its entries' keys.
   *
   * @returns The tree
   */
  private _moveTree(): Profiles.Tree {
    const raw = this._rawConfig;
    const entities = Array.isArray(raw.entities) ? raw.entities : [];
    return { config: raw, keys: this._entryKeysFor(entities.length) };
  }

  /** Closes Move & Copy, writing nothing, focus back on what opened it. */
  private _closeMoveCopy = (): void => {
    const opener = this._moveCopy?.opener ?? 'all-sources';
    this._moveCopy = undefined;
    this._focusSoon([Focus.byFocusKey(opener), Focus.byFocusKey('all-sources')]);
  };

  /**
   * What a calendar entry or a list is called in Move & Copy and All Calendars & Lists.
   *
   * @param item - The item
   * @returns Its name
   */
  private _itemName(item: MoveCopy.Item): string {
    if (item.source.kind === 'entry') return this._calendarName(item.entity);
    const lists = Array.isArray(this._rawConfig.todo_lists) ? this._rawConfig.todo_lists : [];
    return TodoList.listName(lists[item.index], this.hass ?? undefined);
  }

  /**
   * The line under an item's name: its entity id, and for one of several entries of a calendar,
   * which one and its rule ("calendar.school · Entry 2 of 2 · Only: Leo").
   *
   * @param ctx - Schema context
   * @param item - The item
   * @returns The line
   */
  private _itemDetail(ctx: SchemaCtx, item: MoveCopy.Item): string {
    if (item.entryOf === undefined) return item.entity;
    const entries = Array.isArray(this._rawConfig.entities) ? this._rawConfig.entities : [];
    const rule = CalendarList.rowParts(
      entries[item.index] as string | Types.EntityConfig,
      ctx.language,
    ).join(Summary.SUMMARY_SEPARATOR);
    return [
      item.entity,
      this._string(ctx, 'profiles.flow.entry_of', {
        at: item.entryOf.at,
        of: item.entryOf.of,
      }),
      rule,
    ].join(Summary.SUMMARY_SEPARATOR);
  }

  /**
   * The words a search matches an item by: its name, its entity id, and its profile's name.
   *
   * @param item - The item
   * @returns The words
   */
  private _itemWords = (item: MoveCopy.Item): string[] => {
    const owner =
      item.owner === undefined ? undefined : Profiles.profileOf(this._rawConfig, item.owner);
    return [this._itemName(item), item.entity, owner ? this._profileName(owner) : ''];
  };

  /**
   * The card's calendars and lists grouped under their profiles, for the pick step and All
   * Calendars & Lists, each row as `select` makes it.
   *
   * @param items - The items to show, in card order
   * @param ctx - Schema context
   * @param select - Each row's checkbox or radio, or undefined where the row opens its page
   * @returns The groups
   */
  private _sourceGroups(
    items: ReadonlyArray<MoveCopy.Item>,
    ctx: SchemaCtx,
    select: (item: MoveCopy.Item) => MoveCopyView.SourceRow['select'],
  ): MoveCopyView.SourceGroup[] {
    const groups: MoveCopyView.SourceGroup[] = [];
    const secret = new Map<string, Set<string>>();
    for (const item of items) {
      const owner = item.owner ?? '';
      let group = groups.find((each) => each.id === owner);
      if (group === undefined) {
        const profile = Profiles.profileOf(this._rawConfig, owner);
        group = {
          id: owner,
          name: profile ? this._profileName(profile) : owner,
          avatar: profile ? this._profileAvatar(profile) : html``,
          rows: [],
        };
        groups.push(group);
        secret.set(owner, new Set(Profiles.privateCalendars(this._rawConfig, owner)));
      }
      const row: MoveCopyView.SourceRow = {
        key: MoveCopy.sourceKey(item.source),
        kind: item.kind,
        name: this._itemName(item),
        detail: this._itemDetail(ctx, item),
        private: item.kind === 'calendar' && secret.get(owner)!.has(item.entity),
        select: select(item),
        onOpen: () => this._openItem(item),
      };
      (group.rows as MoveCopyView.SourceRow[]).push(row);
    }
    return groups;
  }

  /**
   * Opens a calendar entry's or a list's page from All Calendars & Lists: Back comes here.
   *
   * @param item - The item
   */
  private _openItem(item: MoveCopy.Item): void {
    const focus = `source:${MoveCopy.sourceKey(item.source)}`;
    if (item.source.kind === 'entry') {
      this._open({ kind: 'entry', key: item.source.key }, focus);
      return;
    }
    const entity = item.source.entity;
    const row = TodoList.listRows(this._todoListState()).find((each) => each.entity === entity);
    if (row !== undefined) this._open({ kind: 'todo_list', key: row.key }, focus);
  }

  /**
   * Why an item or a profile cannot be chosen, in words.
   *
   * @param ctx - Schema context
   * @param why - The reason
   * @param name - The profile it is already under, for `already_there`
   * @returns The words
   */
  private _whyWords(ctx: SchemaCtx, why: MoveCopy.Why, name = ''): string {
    return interpolate(this._flowWords(ctx).why[why], { name });
  }

  /**
   * A setting's name in Copy settings' review: its field's name, else its YAML key.
   *
   * @param ctx - Schema context
   * @param kind - A calendar's or a list's setting
   * @param key - The key
   * @returns The name
   */
  private _settingName(ctx: SchemaCtx, kind: 'calendar' | 'list', key: string): string {
    const id = `${kind === 'calendar' ? 'entity' : 'todo_list'}.${key}`;
    return Helpers.hasOwn(EDITOR_STRINGS, id) ? this._string(ctx, id) : key;
  }

  /**
   * Move & Copy's words, in the editor's language.
   *
   * @param ctx - Schema context
   * @returns The words
   */
  private _flowWords(ctx: SchemaCtx): MoveCopy.FlowWords {
    return MoveCopy.flowWords((key) => this._string(ctx, key));
  }

  /**
   * Move & Copy's dialog, at the step it is on.
   *
   * @param ctx - Schema context
   * @returns The dialog, or nothing while it is closed
   */
  private _renderMoveCopy(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const flow = this._moveCopy;
    if (flow === undefined) return nothing;
    const tree = this._moveTree();
    const items = MoveCopy.itemsOf(tree);
    const hass = this.hass ?? undefined;
    const update = (next: MoveCopy.Flow) => {
      this._moveCopy = next;
    };
    const taken = (name: string) => Profiles.holderOfName(tree.config, name, hass) !== undefined;
    const stepNames = MoveCopy.STEPS.map((step) => this._flowWords(ctx).steps[step]);
    const at = MoveCopy.STEPS.indexOf(flow.step);
    const nameOf = (source: MoveCopy.Source) => {
      const item = MoveCopy.itemOf(items, source);
      return item === undefined ? '' : this._itemName(item);
    };
    const profileWords = (id: string) => {
      const profile = Profiles.profileOf(tree.config, id);
      return profile ? this._profileName(profile) : flow.fresh.name.trim();
    };
    let body: TemplateResult;
    switch (flow.step) {
      case 'action':
        body = MoveCopyView.choiceRows(
          'move-action',
          this._string(ctx, 'profiles.flow.action.legend'),
          MoveCopy.ACTIONS.map((action) => {
            const why = MoveCopy.actionBlocked(action, tree);
            return {
              value: action,
              label: this._flowWords(ctx).actions[action].label,
              note: this._flowWords(ctx).actions[action].note,
              checked: flow.action === action,
              reason: why === undefined ? undefined : this._whyWords(ctx, why),
              onPick: () => update(MoveCopy.chooseAction(flow, action, items)),
            };
          }),
        );
        break;
      case 'pick': {
        const shown = MoveCopy.filterItems(items, flow.query, flow.only, this._itemWords);
        const one = flow.action === 'copy';
        const groups = this._sourceGroups(shown, ctx, (item) => {
          const why = MoveCopy.pickBlocked(flow, item, tree);
          const owner = item.owner === undefined ? '' : profileWords(item.owner);
          return {
            type: one ? 'radio' : 'checkbox',
            checked: MoveCopy.includes(flow.picked, item.source),
            reason: why === undefined ? undefined : this._whyWords(ctx, why, owner),
            onToggle: () => update(MoveCopy.togglePick(flow, item.source)),
          };
        });
        body = html`<p class="hint">${this._flowWords(ctx).actions[flow.action ?? 'move'].pick}</p>
          ${MoveCopyView.finder(this._flowFinder(ctx, flow, update), 'move-only')}
          ${
            groups.length === 0
              ? html`<p class="hint">${this._string(ctx, 'profiles.flow.no_match')}</p>`
              : MoveCopyView.sourceGroups(groups)
          }
          <p class="hint move-count" aria-live="polite">
            ${
              flow.picked.length === 0
                ? this._string(ctx, 'profiles.flow.chosen_none')
                : this._string(ctx, 'profiles.flow.chosen', { count: flow.picked.length })
            }
          </p>`;
        break;
      }
      case 'target':
        body =
          flow.action === 'copy'
            ? this._renderCopyTargets(ctx, flow, items, update)
            : this._renderMoveTargets(ctx, flow, tree, items, update, taken);
        break;
      case 'review':
        body = this._renderFlowReview(ctx, flow, tree, items, nameOf, profileWords, update);
        break;
    }
    const last = flow.step === 'review';
    const next = MoveCopy.nextStep(flow.step);
    const back = MoveCopy.previousStep(flow.step);
    const invalidColor = () =>
      flow.step === 'target' &&
      flow.target === MoveCopy.NEW_TARGET &&
      this._invalidProfileColor(`move-new-color:${this._profilePaletteRun}`);
    return MoveCopyView.moveCopyDialog({
      onEscape: this._escapeDialogColor,
      title: this._string(ctx, 'profiles.move_copy'),
      stepLine: this._string(ctx, 'profiles.flow.step', {
        step: at + 1,
        total: MoveCopy.STEPS.length,
        name: stepNames[at],
      }),
      steps: stepNames,
      step: at,
      progressLabel: this._string(ctx, 'profiles.flow.progress', {
        step: at + 1,
        total: MoveCopy.STEPS.length,
      }),
      closeName: this._string(ctx, 'profiles.flow.close'),
      body,
      back:
        back === undefined
          ? undefined
          : {
              label: this._string(ctx, 'quick_setup.back'),
              focus: 'move-back',
              onPress: () => {
                update({ ...flow, step: back });
                this._focusSoon([`[data-move-dialog] .move-title`]);
              },
            },
      cancel: {
        label: this._string(ctx, 'profiles.add.cancel'),
        focus: 'move-cancel',
        onPress: this._closeMoveCopy,
      },
      next: {
        label: last
          ? this._flowWords(ctx).actions[flow.action ?? 'move'].apply
          : this._string(ctx, 'quick_setup.next'),
        disabled: !MoveCopy.canContinue(flow, tree, taken) || invalidColor(),
        onPress: () => {
          if (invalidColor()) return;
          if (last) {
            this._applyMoveCopy();
            return;
          }
          if (next === undefined) return;
          update({ ...flow, step: next, query: '', only: 'all' });
          this._focusSoon([`[data-move-dialog] .move-title`]);
        },
      },
      onClose: this._closeMoveCopy,
    });
  }

  /**
   * The search box and type chips of the pick step, and of All Calendars & Lists.
   *
   * @param ctx - Schema context
   * @param state - The query and type chosen
   * @param update - Sets them
   * @returns The finder
   */
  private _flowFinder(
    ctx: SchemaCtx,
    state: { readonly query: string; readonly only: MoveCopy.Flow['only'] },
    update: (next: MoveCopy.Flow & typeof state) => void,
  ): MoveCopyView.Finder {
    return {
      label: this._string(ctx, 'profiles.flow.search'),
      query: state.query,
      onQuery: (query) => update({ ...(state as MoveCopy.Flow), query }),
      only: state.only,
      chips: (['all', 'calendar', 'list'] as const).map((value) => ({
        value,
        label: this._flowWords(ctx).only[value],
      })),
      chipsLabel: this._string(ctx, 'profiles.flow.only.legend'),
      onOnly: (value) =>
        update({ ...(state as MoveCopy.Flow), only: value as MoveCopy.Flow['only'] }),
    };
  }

  /**
   * Move's and Show Twice's target step: the card's profiles, each with what it holds, and New
   * Profile with its name and color.
   */
  private _renderMoveTargets(
    ctx: SchemaCtx,
    flow: MoveCopy.Flow,
    tree: Profiles.Tree,
    items: ReadonlyArray<MoveCopy.Item>,
    update: (next: MoveCopy.Flow) => void,
    taken: (name: string) => boolean,
  ): TemplateResult {
    const rows: MoveCopyView.ChoiceRow[] = Profiles.profilesOf(tree.config).map((profile) => {
      const why = MoveCopy.targetBlocked(flow, profile.id, items);
      const children = Profiles.childrenOf(tree.config, profile.id);
      return {
        value: profile.id,
        label: this._profileName(profile),
        note:
          children.entries.length + children.lists.length === 0
            ? this._string(ctx, 'profiles.summary.empty')
            : this._childCount(ctx, children.entries.length, children.lists.length),
        avatar: this._profileAvatar(profile),
        checked: flow.target === profile.id,
        reason:
          why === undefined ? undefined : this._whyWords(ctx, why, this._profileName(profile)),
        onPick: () =>
          update({
            ...flow,
            target: profile.id,
            fixedTarget: profile.id === flow.fixedTarget ? flow.fixedTarget : undefined,
            acknowledged: false,
          }),
      };
    });
    rows.push({
      value: MoveCopy.NEW_TARGET,
      label: this._string(ctx, 'profiles.flow.new'),
      note: this._string(ctx, 'profiles.flow.new.note'),
      checked: flow.target === MoveCopy.NEW_TARGET,
      onPick: () => {
        update({
          ...flow,
          target: MoveCopy.NEW_TARGET,
          fixedTarget: undefined,
          acknowledged: false,
        });
        this._focusSoon([Focus.byFocusKey('move-new-name')]);
      },
    });
    const name = flow.fresh.name.trim();
    const paletteRun = this._profilePaletteRun;
    const holder =
      name === '' ? undefined : Profiles.holderOfName(tree.config, name, this.hass ?? undefined);
    const fresh = html`<div class="move-new">
      <label class="move-new-name">
        <span class="label">${this._string(ctx, 'profiles.add.name')}</span>
        <input
          type="text"
          data-focus="move-new-name"
          .value=${flow.fresh.name}
          @input=${(event: Event) =>
            update({
              ...flow,
              fresh: { ...flow.fresh, name: (event.target as HTMLInputElement).value },
            })}
        />
      </label>
      ${
        holder !== undefined && taken(name)
          ? html`<p class="people-note">
              ${this._string(ctx, 'profiles.add.taken', { name: this._profileName(holder) })}
            </p>`
          : nothing
      }
      ${this._renderSwatches(
        ctx,
        'move-new-color',
        `move-new-color:${paletteRun}`,
        flow.fresh.color,
        this._flowAutomatic({ ...flow, target: MoveCopy.NEW_TARGET }, tree),
        (color) => {
          const current = this._moveCopy;
          if (
            this._profilePaletteRun === paletteRun &&
            current?.step === 'target' &&
            current.target === MoveCopy.NEW_TARGET
          ) {
            update({ ...current, fresh: { ...current.fresh, color: color || undefined } });
          }
        },
      )}
    </div>`;
    return MoveCopyView.choiceRows(
      'move-target',
      this._flowWords(ctx).actions[flow.action ?? 'move'].target,
      rows,
      { value: MoveCopy.NEW_TARGET, content: fresh },
    );
  }

  /** Copy settings' target step: every other calendar, or every other list, to copy onto. */
  private _renderCopyTargets(
    ctx: SchemaCtx,
    flow: MoveCopy.Flow,
    items: ReadonlyArray<MoveCopy.Item>,
    update: (next: MoveCopy.Flow) => void,
  ): TemplateResult {
    const from = flow.picked[0] === undefined ? undefined : MoveCopy.itemOf(items, flow.picked[0]);
    const candidates = items.filter(
      (item) =>
        from !== undefined &&
        item.kind === from.kind &&
        !MoveCopy.sameSource(item.source, from.source),
    );
    const groups = this._sourceGroups(candidates, ctx, (item) => {
      const why = MoveCopy.copyBlocked(flow, item, items);
      return {
        type: 'checkbox',
        checked: MoveCopy.includes(flow.copyTo, item.source),
        reason: why === undefined ? undefined : this._whyWords(ctx, why),
        onToggle: () => update(MoveCopy.toggleCopyTo(flow, item.source)),
      };
    });
    return html`<p class="hint">
        ${this._string(ctx, 'profiles.flow.copy_to', { name: from ? this._itemName(from) : '' })}
      </p>
      ${MoveCopyView.sourceGroups(groups)}`;
  }

  /** The review step: what changes, in the order of consequence, then what it asks. */
  private _renderFlowReview(
    ctx: SchemaCtx,
    flow: MoveCopy.Flow,
    tree: Profiles.Tree,
    items: ReadonlyArray<MoveCopy.Item>,
    nameOf: (source: MoveCopy.Source) => string,
    profileWords: (id: string) => string,
    update: (next: MoveCopy.Flow) => void,
  ): TemplateResult {
    const review = MoveCopy.reviewOf(
      this._withAutomaticColor(flow, tree),
      tree,
      this.hass ?? undefined,
    );
    const list = (names: ReadonlyArray<string>) =>
      EditorLocalize.formatList(ctx.language, names, 'conjunction');
    if (review.action === 'copy') return this._renderCopyReview(ctx, flow, review, items);
    const to = profileWords(flow.target === MoveCopy.NEW_TARGET ? '' : (flow.target ?? ''));
    const moving = flow.picked.map(nameOf).filter((name) => name !== '');
    const before: MoveCopyView.ReviewSection[] = [];
    const after: MoveCopyView.ReviewSection[] = [];
    // Who sees it first: what widens asks to be acknowledged, inside the warning that says so.
    const open = (id: string) =>
      ((Profiles.headOf(tree.config, id).visibility as unknown[] | undefined) ?? []).length === 0;
    const who = review.from
      // Show Twice keeps the first entry where it is: from a profile everyone sees, nobody who
      // sees its events now stops or starts seeing them.
      .filter(
        (from) =>
          from.changes.includes('visibility') && !(review.action === 'twice' && open(from.id)),
      )
      .map((from) => {
        const values = { items: list(from.moved.map(nameOf)), from: profileWords(from.id), to };
        // Leaving a profile everyone sees for one with conditions shows the events to fewer people.
        return open(from.id)
          ? this._string(ctx, 'profiles.flow.review.who_narrow', values)
          : this._string(ctx, 'profiles.flow.review.who_change', values);
      });
    before.push({
      key: 'who',
      title: this._string(ctx, 'profiles.flow.review.who'),
      lines: who.length === 0 ? [this._string(ctx, 'profiles.flow.review.who_same')] : who,
      tone: review.widens ? 'warning' : 'callout',
      ...(review.widens && {
        check: {
          key: 'acknowledge',
          label: this._string(ctx, 'profiles.flow.review.acknowledge'),
          checked: flow.acknowledged,
          onToggle: () => update({ ...flow, acknowledged: !flow.acknowledged }),
        },
      }),
    });
    if (review.lists.length > 0) {
      before.push({
        key: 'todos',
        title: this._string(ctx, 'profiles.flow.review.todos'),
        lines: [
          this._string(ctx, 'profiles.flow.review.todos_owner', {
            lists: list(review.lists.map((entity) => nameOf({ kind: 'list', entity }))),
            to,
          }),
        ],
        tone: 'callout',
      });
    }
    after.push({
      key: 'stays',
      title: this._string(ctx, 'profiles.flow.review.stays'),
      lines: [
        review.action === 'twice'
          ? this._string(ctx, 'profiles.flow.review.twice_stays', { items: list(moving) })
          : this._string(ctx, 'profiles.flow.review.move_stays', { items: list(moving) }),
      ],
      tone: 'line',
    });
    if (review.firstChanges.length > 0) {
      after.push({
        key: 'first',
        title: this._string(ctx, 'profiles.flow.review.first'),
        lines: review.firstChanges.map((change) =>
          this._string(ctx, 'profiles.flow.review.first_change', {
            name: this._calendarName(change.entity),
            to: profileWords(change.after),
          }),
        ),
        tone: 'line',
      });
    }
    const empties = review.from.filter((from) => from.empties);
    if (empties.length > 0) {
      after.push({
        key: 'empties',
        title: this._string(ctx, 'profiles.flow.review.empties'),
        lines: empties.map((from) =>
          this._string(ctx, 'profiles.flow.review.empty', { name: profileWords(from.id) }),
        ),
        tone: 'line',
      });
    }
    const compared = review.items.map((each) =>
      this._comparison(ctx, review, each, items, tree.config),
    );
    return MoveCopyView.review({ before, compared, after });
  }

  /**
   * One calendar entry or list a move or Show Twice puts under another profile, as the review
   * compares it: Who Sees It, its color, what goes before its titles, its chip and its lane, under
   * the profile it is under now and under the one it goes to.
   *
   * @param ctx - Schema context
   * @param review - The review
   * @param compared - The entry or list
   * @param items - The card's items, for its name and rule
   * @param config - The working form as it is now
   * @returns The comparison
   */
  private _comparison(
    ctx: SchemaCtx,
    review: MoveCopy.Review,
    compared: MoveCopy.Compared,
    items: ReadonlyArray<MoveCopy.Item>,
    config: Record<string, unknown>,
  ): MoveCopyView.Comparison {
    const later = review.after.config as Record<string, unknown>;
    const item = MoveCopy.itemOf(items, compared.source);
    const twice = review.action === 'twice';
    const side = (id: string, at: Record<string, unknown>, label: string) => {
      const profile = Profiles.profileOf(at, id);
      return {
        label,
        avatar: profile ? this._profileAvatar(profile, at) : html``,
        name: profile ? this._profileName(profile, at) : id,
      };
    };
    const hass = this.hass ?? undefined;
    const t = (key: string, values?: Record<string, string | number>) =>
      this._string(ctx, key, values);
    const block = compared.block;
    const own = block[MoveCopy.OWN_COLOR[compared.kind]];
    const spec =
      compared.kind === 'calendar'
        ? this._entryColors(ctx).specs.get('calendar:accent_color')!
        : Colors.TODO_LIST_COLOR_SPEC;
    const colorOf = (id: string, at: Record<string, unknown>) => {
      const color = typeof own === 'string' && own !== '' ? own : Profiles.headOf(at, id).color;
      if (typeof color !== 'string' || color === '') {
        // Written without one, it draws its Automatic color (DESIGN A22).
        const profile = Profiles.profileOf(at, id);
        const automatic =
          profile === undefined ? undefined : this._profileColor(profile, undefined, at);
        return MoveCopyView.colorValue(
          automatic !== undefined && Colors.cssSupportsColor(automatic) ? automatic : undefined,
          automatic === undefined
            ? t('profiles.color.automatic')
            : t('color.automatic_named', {
                color: Colors.describeColor(this._profileColors(at).get(id), spec, ctx.language, {
                  haName: this._haColorName,
                }),
              }),
        );
      }
      // The swatch as the card paints it: a template resolved, and a profile's `home-assistant`
      // Home Assistant's color for this calendar, as its avatar's disc reads it.
      const profile = Profiles.profileOf(at, id);
      const painted =
        color === own
          ? this._calendarColor(color)
          : profile === undefined
            ? undefined
            : this._profileColor(
                profile,
                compared.kind === 'calendar' ? compared.entity : undefined,
              );
      return MoveCopyView.colorValue(
        painted !== undefined && Colors.cssSupportsColor(painted) ? painted : undefined,
        Colors.describeColor(color, spec, ctx.language, { haName: this._haColorName }),
      );
    };
    const label = Entities.resolvedLabel(block as unknown as Types.EntityConfig, hass);
    const prefixOf = (id: string, at: Record<string, unknown>) => {
      const profile = Profiles.profileOf(at, id);
      const shown =
        profile !== undefined && MoveCopy.drawsAvatar(block, at, id, compared.kind, hass);
      const words = [
        shown
          ? t('profiles.flow.review.avatar_of', { name: this._profileName(profile, at) })
          : t('profiles.flow.review.no_avatar'),
        ...(label === undefined ? [] : [label.value]),
      ].join(Summary.SUMMARY_SEPARATOR);
      return MoveCopyView.prefixValue(
        html`${shown ? this._profileAvatar(profile, at) : nothing}${
          label === undefined
            ? nothing
            : CalendarView.rowLabel(label, false, this.holdPicture ?? holdPicture)
        }`,
        words,
      );
    };
    const whoOf = (id: string, at: Record<string, unknown>) => {
      const conditions = Profiles.headOf(at, id).visibility;
      const count = Array.isArray(conditions) ? conditions.length : 0;
      return count === 0 ? t('profiles.flow.review.everyone') : this._conditionCount(ctx, count);
    };
    const nameIn = (id: string, at: Record<string, unknown>) => {
      const profile = Profiles.profileOf(at, id);
      return profile ? this._profileName(profile, at) : id;
    };
    const chipOf = (id: string, at: Record<string, unknown>) => {
      const head = Profiles.headOf(at, id);
      if (head.show_in_legend === false) return t('profiles.flow.review.chip_off');
      const name = nameIn(id, at);
      return head.hidden_by_default === true
        ? t('profiles.flow.review.chip_hidden', { name })
        : name;
    };
    const laneOf = (id: string, at: Record<string, unknown>) => {
      const lane = MoveCopy.laneOf(at, id);
      if (lane === false) return t('profile_form.lane_mode.option.none.label');
      return 'text' in lane ? lane.text : nameIn(lane.profile, at);
    };
    const rows: Array<
      [MoveCopy.Look, string, (id: string, at: Record<string, unknown>) => TemplateResult | string]
    > = [
      ['visibility', t('profiles.flow.look.visibility'), whoOf],
      ['color', t('profiles.color'), colorOf],
      ['avatar', t('profiles.flow.review.prefix'), prefixOf],
      ['chip', t('toolbar.legend'), chipOf],
      ['lane', t('profiles.lane'), laneOf],
    ];
    return {
      key: MoveCopy.sourceKey(compared.source),
      kind: compared.kind,
      name: item ? this._itemName(item) : compared.entity,
      detail: item ? this._itemDetail(ctx, item) : compared.entity,
      from: side(
        compared.from,
        config,
        twice ? t('profiles.flow.review.col_now') : t('profiles.flow.review.col_from'),
      ),
      to: side(
        compared.to,
        later,
        twice ? t('profiles.flow.review.col_also') : t('profiles.flow.review.col_to'),
      ),
      rows: rows.map(([look, name, read]) => ({
        key: look,
        label: name,
        before: read(compared.from, config),
        after: read(compared.to, later),
        changed: compared.changes.includes(look),
      })),
      same: t('profiles.flow.review.no_change'),
    };
  }

  /** Copy settings' review: per target, each setting before and after, then what stays. */
  private _renderCopyReview(
    ctx: SchemaCtx,
    flow: MoveCopy.Flow,
    review: MoveCopy.Review,
    items: ReadonlyArray<MoveCopy.Item>,
  ): TemplateResult {
    const sections: MoveCopyView.ReviewSection[] = [];
    const from = flow.picked[0] === undefined ? undefined : MoveCopy.itemOf(items, flow.picked[0]);
    for (const copy of review.copies) {
      const target = MoveCopy.itemOf(items, copy.target);
      if (target === undefined) continue;
      sections.push({
        key: MoveCopy.sourceKey(copy.target),
        title: this._itemName(target),
        lines:
          copy.changes.length === 0
            ? [this._string(ctx, 'profiles.flow.review.copy_same')]
            : copy.changes.map((change) =>
                this._string(ctx, 'profiles.flow.review.copy_change', {
                  setting: this._settingName(ctx, target.kind, change.key),
                  before:
                    change.before === undefined
                      ? this._string(ctx, 'profiles.flow.review.unset')
                      : Audit.plainValue(change.before),
                  after:
                    change.after === undefined
                      ? this._string(ctx, 'profiles.flow.review.unset')
                      : Audit.plainValue(change.after),
                }),
              ),
      });
    }
    sections.push({
      key: 'stays',
      title: this._string(ctx, 'profiles.flow.review.stays'),
      lines: [
        this._string(ctx, 'profiles.flow.review.copy_stays', {
          name: from ? this._itemName(from) : '',
        }),
      ],
    });
    return MoveCopyView.review({ before: [], compared: [], after: sections });
  }

  /**
   * The flow with a new profile's Automatic resolved to the color it picks (DESIGN A21), so the
   * review names it and the write carries it; a flow to a profile already on the card as it is.
   *
   * @param flow - The flow
   * @returns The flow
   */
  private _withAutomaticColor(
    flow: MoveCopy.Flow,
    tree: Profiles.Tree = this._moveTree(),
  ): MoveCopy.Flow {
    if (flow.target !== MoveCopy.NEW_TARGET || flow.fresh.color !== undefined) return flow;
    const color = this._flowAutomatic(flow, tree);
    return color === undefined ? flow : { ...flow, fresh: { ...flow.fresh, color } };
  }

  /**
   * The color a flow's new profile takes from Automatic: read on the card as the flow would leave
   * it, its calendars and lists moved, so its page names the same one (DESIGN A22).
   *
   * @param flow - The flow
   * @param tree - The card as it is
   * @returns The color, or undefined where the flow makes no profile
   */
  private _flowAutomatic(flow: MoveCopy.Flow, tree: Profiles.Tree): string | undefined {
    const before = new Set(Profiles.profilesOf(tree.config).map((profile) => profile.id));
    const after = MoveCopy.reviewOf(flow, tree, this.hass ?? undefined).after.config as Record<
      string,
      unknown
    >;
    const made = Profiles.profilesOf(after).find((profile) => !before.has(profile.id));
    return made === undefined ? undefined : Profiles.automaticColorOf(after, made.id);
  }

  /**
   * Applies Move & Copy as one undo step, keys moved with their entries, and closes it to the
   * landing, where the line it left says what it did, with Undo; a profile it emptied is offered
   * Remove and Keep beside it.
   */
  private _applyMoveCopy(): void {
    const flow = this._moveCopy;
    if (flow === undefined) return;
    const ctx = this._ctx;
    const tree = this._moveTree();
    const hass = this.hass ?? undefined;
    const taken = (name: string) => Profiles.holderOfName(tree.config, name, hass) !== undefined;
    if (!MoveCopy.canContinue(flow, tree, taken)) return;
    const items = MoveCopy.itemsOf(tree);
    const names = flow.picked
      .map((source) => MoveCopy.itemOf(items, source))
      .filter((item): item is MoveCopy.Item => item !== undefined)
      .map((item) => this._itemName(item));
    const list = EditorLocalize.formatList(ctx.language, names, 'conjunction');
    const target =
      flow.target === MoveCopy.NEW_TARGET
        ? flow.fresh.name.trim()
        : (() => {
            const profile = Profiles.profileOf(tree.config, flow.target ?? '');
            return profile ? this._profileName(profile) : '';
          })();
    const copyNames = EditorLocalize.formatList(
      ctx.language,
      flow.copyTo
        .map((source) => MoveCopy.itemOf(items, source))
        .filter((item): item is MoveCopy.Item => item !== undefined)
        .map((item) => this._itemName(item)),
      'conjunction',
    );
    const words =
      flow.action === 'copy'
        ? interpolate(this._flowWords(ctx).actions.copy.done, { name: list, targets: copyNames })
        : interpolate(this._flowWords(ctx).actions[flow.action ?? 'move'].done, {
            items: list,
            name: target,
          });
    let result: MoveCopy.Applied | undefined;
    const done = this._commit(words, undefined, () =>
      this._writeTree((current) => {
        result = MoveCopy.apply(
          this._withAutomaticColor(flow, current),
          current,
          this._mintEntryKey,
        );
        return result.tree;
      }),
    );
    if (!done || result === undefined) return;
    this._moveCopy = undefined;
    this._moveEmptied = result.emptied;
    this._status = { kind: 'story', text: words, at: 0 };
    this._say(words);
    // Move Here's page, while the move still goes to its profile; another chosen on the way, or a
    // move opened anywhere else, ends on the landing, where its line is.
    if (this._moveCopyStays && flow.fixedTarget !== undefined && flow.fixedTarget === flow.target) {
      this._attachNote = undefined;
      this._focusSoon([Focus.byFocusKey('profile-picker')]);
      return;
    }
    // From All Calendars & Lists, it stays there, where its line is too.
    if (this._nav.route.kind === 'sources') {
      this._focusSoon([Focus.byFocusKey('sources-move-copy')]);
      return;
    }
    if (this._nav.route.kind !== 'overview') {
      this._nav = Navigation.OVERVIEW;
    }
    this._focusSoon([Focus.byFocusKey('all-sources'), Focus.byFocusKey(flow.opener)]);
  }

  /**
   * The landing's status line, and beside it the line a Move left for each profile it emptied. In
   * the status line's one binding, so a card that moved nothing draws exactly what it drew before.
   *
   * @param ctx - Schema context
   * @param kinds - What the status line may say
   * @returns The lines
   */
  private _renderStatusLines(
    ctx: SchemaCtx,
    kinds: ReadonlyArray<StatusLine['kind']>,
  ): TemplateResult | typeof nothing {
    const status = this._renderStatus(ctx, kinds);
    const emptied = this._renderMoveEmptied(ctx);
    return emptied === nothing ? status : html`${status} ${emptied}`;
  }

  /**
   * Move & Copy, the create dialog and Add Here's question, each drawn only while open, in one
   * binding.
   *
   * @param ctx - Schema context
   * @returns The dialogs, or nothing
   */
  private _renderDialogs(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const move = this._renderMoveCopy(ctx);
    const create = this._renderCreateDialog(ctx);
    const ask = this._renderAsk(ctx);
    return [move, create, ask].every((each) => each === nothing)
      ? nothing
      : html`${move}${create}${ask}`;
  }

  /**
   * The line beside a profile the last Move emptied: Remove it, or Keep it as it is.
   *
   * @param ctx - Schema context
   * @returns The lines, or nothing
   */
  private _renderMoveEmptied(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const left = this._moveEmptied.filter((id) => {
      const children = Profiles.childrenOf(this._rawConfig, id);
      return (
        Profiles.profileOf(this._rawConfig, id) !== undefined &&
        children.entries.length + children.lists.length === 0
      );
    });
    if (left.length === 0) return nothing;
    return html`${left.map((id) => {
      const profile = Profiles.profileOf(this._rawConfig, id)!;
      const name = this._profileName(profile);
      return html`<p class="people-note move-emptied" data-move-emptied=${id}>
        <span>${this._string(ctx, 'profiles.flow.emptied', { name })}</span>
        ${CalendarView.textButton(
          {
            label: this._string(ctx, 'profiles.flow.emptied.remove', { name }),
            focus: `move-emptied-remove:${id}`,
            onPress: () => {
              this._moveEmptied = this._moveEmptied.filter((each) => each !== id);
              this._removeProfile(id);
            },
          },
          ' link-button',
        )}
        ${CalendarView.textButton(
          {
            label: this._string(ctx, 'profiles.flow.emptied.keep'),
            focus: `move-emptied-keep:${id}`,
            onPress: () => {
              this._moveEmptied = this._moveEmptied.filter((each) => each !== id);
              this._focusSoon([
                Focus.byFocusKey(`profile-row:${id}`),
                Focus.byFocusKey(`src-head:${id}`),
              ]);
            },
          },
          ' link-button',
        )}
      </p>`;
    })}`;
  }

  /**
   * Opens All Calendars & Lists (DESIGN §8, backlog item 852): a page listing every calendar
   * entry and list on the card under its profile, each opening its page and moved by its handle.
   *
   * @param opener - The control that opened it
   */
  private _openAllSources(opener: string): void {
    this._sourceDrag?.cancel();
    this._sourceDrag = undefined;
    this._sources = { query: '', only: 'all' };
    this._open({ kind: 'sources' }, opener);
  }

  /**
   * All Calendars & Lists' search and type chips, and what its handles hold: the keyboard grab,
   * a pointer drag, or the question a drop that widens who sees something asks.
   */
  @state() private _sources: {
    readonly query: string;
    readonly only: MoveCopy.Flow['only'];
    /** The keyboard grab: what it holds, and the place it shows, among its places. */
    readonly grab?: { readonly source: MoveCopy.Source; readonly at: number };
    /** A pointer drag: what it holds, and the place under the pointer, where there is one. */
    readonly drag?: {
      readonly source: MoveCopy.Source;
      readonly at?: number;
      readonly slot?: SourceMove.Slot;
    };
    /** The question: what it moves, and where. */
    readonly ask?: { readonly source: MoveCopy.Source; readonly slot: SourceMove.Slot };
  } = { query: '', only: 'all' };

  /** The pointer drag on All Calendars & Lists, while one runs. */
  private _sourceDrag?: { readonly cancel: () => void };

  /** Where each place a pointer drag can drop at stands, read as it lifts. */
  private _sourcePlaces?: ReturnType<typeof MoveCopyView.placesOf>;

  /**
   * The places a source can go, where the card still holds it.
   *
   * @param source - What moves
   * @returns The tree, the places and where it stands, or undefined
   */
  private _sourceSlots(source: MoveCopy.Source):
    | {
        readonly tree: Profiles.Tree;
        readonly slots: SourceMove.Slot[];
        readonly own: number;
      }
    | undefined {
    const tree = this._moveTree();
    const slots = SourceMove.slotsFor(tree, source);
    const own = SourceMove.currentSlot(slots, tree, source);
    return own < 0 ? undefined : { tree, slots, own };
  }

  /**
   * A calendar entry's or a list's name as the page says it: one of several entries of a calendar
   * with which it is ("Bins, Entry 2 of 2").
   *
   * @param source - The source
   * @returns The name
   */
  private _sourceName(source: MoveCopy.Source): string {
    const item = MoveCopy.itemOf(MoveCopy.itemsOf(this._moveTree()), source);
    if (item === undefined) return '';
    const name = this._itemName(item);
    return item.entryOf === undefined
      ? name
      : `${name}, ${this._string(this._ctx, 'profiles.flow.entry_of', item.entryOf)}`;
  }

  /**
   * A place in words: "Under Ben, 2 of 3", or beside the entries of its calendar there.
   *
   * @param slot - The place
   * @returns The words
   */
  private _slotWords(slot: SourceMove.Slot): string {
    const profile = Profiles.profileOf(this._rawConfig, slot.profile);
    const name = profile ? this._profileName(profile) : slot.profile;
    return slot.join
      ? this._string(this._ctx, 'profiles.sources.place_join', { profile: name })
      : this._string(this._ctx, 'profiles.sources.place', {
          profile: name,
          position: slot.at + 1,
          total: slot.of,
        });
  }

  /**
   * What the grab says at a place: where, then what a drop there takes from another profile, and
   * that it asks first where more people may see it.
   *
   * @param source - What moves
   * @param slot - Where
   * @returns The words
   */
  private _slotStatus(source: MoveCopy.Source, slot: SourceMove.Slot): string {
    const ctx = this._ctx;
    const words = [
      this._string(ctx, 'profiles.sources.status', {
        name: this._sourceName(source),
        place: this._slotWords(slot),
      }),
    ];
    const takes = this._takesWords(source, slot);
    if (takes !== undefined) words.push(`${takes}.`);
    const effect = SourceMove.effectOf(this._moveTree(), source, slot, this.hass ?? undefined);
    if (effect?.widens) words.push(this._string(ctx, 'profiles.sources.asks'));
    return words.join(' ');
  }

  /**
   * What a drop at a place takes from another profile, as Move & Copy's review reads it: "Takes
   * from Ben: Color and Lane".
   *
   * @param source - What moves
   * @param slot - Where
   * @returns The words, or undefined where it takes nothing
   */
  private _takesWords(source: MoveCopy.Source, slot: SourceMove.Slot): string | undefined {
    const ctx = this._ctx;
    const effect = SourceMove.effectOf(this._moveTree(), source, slot, this.hass ?? undefined);
    if (effect === undefined || effect.changes.length === 0) return undefined;
    const profile = Profiles.profileOf(this._rawConfig, slot.profile);
    const labels: Record<MoveCopy.Look, string> = {
      visibility: this._string(ctx, 'profiles.flow.look.visibility'),
      color: this._string(ctx, 'profiles.color'),
      avatar: this._string(ctx, 'profiles.flow.review.prefix'),
      chip: this._string(ctx, 'toolbar.legend'),
      lane: this._string(ctx, 'profiles.lane'),
    };
    return this._string(ctx, 'profiles.sources.takes', {
      profile: profile ? this._profileName(profile) : slot.profile,
      looks: EditorLocalize.formatList(
        ctx.language,
        effect.changes.map((look) => labels[look]),
        'conjunction',
      ),
    });
  }

  /**
   * A key on a row's handle: Space picks the row up and drops it; while it is held, the arrow
   * keys walk every place it can go, across profiles, focus staying on the handle; Escape puts it
   * back.
   *
   * @param event - The `keydown`
   * @param source - The row
   */
  private _sourceKeydown(event: KeyboardEvent, source: MoveCopy.Source): void {
    const grab = this._sources.grab;
    const held = grab !== undefined && MoveCopy.sameSource(grab.source, source);
    const arrow = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    const space =
      event.key === ' ' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    this._swallowClick = space;
    if (space) {
      if (!event.repeat) this._toggleSourceGrab(source);
    } else if (held && arrow !== 0) {
      const found = this._sourceSlots(source);
      if (found === undefined) return;
      const at = Math.max(0, Math.min(found.slots.length - 1, grab.at + arrow));
      if (at !== grab.at) {
        this._sources = { ...this._sources, grab: { source, at } };
        this._say(this._slotStatus(source, found.slots[at]));
      }
      const row = (event.currentTarget as Element).closest('[data-src]');
      void this.updateComplete.then(() => row?.scrollIntoView?.({ block: 'nearest' }));
    } else if (held && event.key === 'Escape') {
      this._putSourceBack(source, true);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  /**
   * Picks a row up, or drops the one held where it shows.
   *
   * @param source - The row
   */
  private _toggleSourceGrab(source: MoveCopy.Source): void {
    const state = this._sources;
    const found = this._sourceSlots(source);
    if (found === undefined || this._asking() || this._sourceDrag !== undefined) return;
    const grab = state.grab;
    if (grab !== undefined && this._sourceSlots(grab.source) !== undefined) {
      if (!MoveCopy.sameSource(grab.source, source)) return;
      this._sources = { ...state, grab: undefined };
      const target = found.slots[grab.at];
      if (target === undefined || grab.at === found.own) this._putSourceBack(source, true);
      else this._dropSource(source, target);
      return;
    }
    this._sources = { ...state, grab: { source, at: found.own } };
    const ctx = this._ctx;
    this._say(
      `${this._slotStatus(source, found.slots[found.own])} ${this._string(ctx, 'reorder.keys', this._keyCaps(ctx))}`,
    );
  }

  /**
   * Whether the question is open, for a row and a place the card still has: one a change from
   * outside took away asks nothing, and holds no handle back.
   *
   * @returns True while it asks
   */
  private _asking(): boolean {
    const ask = this._sources.ask;
    return (
      ask !== undefined &&
      (this._sourceSlots(ask.source)?.slots.some((slot) => SourceMove.sameSlot(slot, ask.slot)) ??
        false)
    );
  }

  /**
   * Puts a held row back where it was, writing nothing, and says so.
   *
   * @param source - The row
   * @param refocus - Whether focus returns to its handle
   */
  private _putSourceBack(source: MoveCopy.Source, refocus: boolean): void {
    this._sources = { ...this._sources, grab: undefined, drag: undefined, ask: undefined };
    const found = this._sourceSlots(source);
    if (found === undefined) return;
    this._say(
      this._string(this._ctx, 'profiles.sources.put_back', {
        name: this._sourceName(source),
        place: this._slotWords(found.slots[found.own]),
      }),
    );
    if (refocus) {
      this._focusSoon([
        Focus.byFocusKey(`src-handle:${MoveCopy.sourceKey(source)}`),
        Focus.byFocusKey(`source:${MoveCopy.sourceKey(source)}`),
        Focus.byFocusKey('sources-only-search'),
      ]);
    }
  }

  /**
   * A drop at a place: written at once, or, where more people may see it there, asked first.
   *
   * @param source - What moves
   * @param slot - Where
   */
  private _dropSource(source: MoveCopy.Source, slot: SourceMove.Slot): void {
    const effect = SourceMove.effectOf(this._moveTree(), source, slot, this.hass ?? undefined);
    if (effect?.widens) {
      this._sources = { ...this._sources, grab: undefined, drag: undefined, ask: { source, slot } };
      this._say(this._questionText(source, slot));
      this._focusSoon([Focus.byFocusKey('src-question-cancel')]);
      return;
    }
    this._writeSourceMove(source, slot);
  }

  /**
   * What the question says: who sees it before and after, in Move & Copy's review's words.
   *
   * @param source - What moves
   * @param slot - Where
   * @returns The words
   */
  private _questionText(source: MoveCopy.Source, slot: SourceMove.Slot): string {
    const item = MoveCopy.itemOf(MoveCopy.itemsOf(this._moveTree()), source);
    const name = (id: string | undefined) => {
      const profile = id === undefined ? undefined : Profiles.profileOf(this._rawConfig, id);
      return profile ? this._profileName(profile) : (id ?? '');
    };
    const words = {
      items: this._sourceName(source),
      from: name(item?.owner),
      to: name(slot.profile),
    };
    const list = item !== undefined && item.source.kind !== 'entry';
    return list
      ? this._string(this._ctx, 'profiles.sources.ask_list', words)
      : this._string(this._ctx, 'profiles.flow.review.who_change', words);
  }

  /**
   * Writes a drop as one undo step, says what it did with Undo, and keeps focus on the row's
   * handle where it landed. A profile it left empty is offered Remove and Keep.
   *
   * @param source - What moves
   * @param slot - Where
   */
  private _writeSourceMove(source: MoveCopy.Source, slot: SourceMove.Slot): void {
    const key = MoveCopy.sourceKey(source);
    const takes = this._takesWords(source, slot);
    const words = [
      this._string(this._ctx, 'profiles.sources.moved', {
        name: this._sourceName(source),
        place: this._slotWords(slot),
      }),
      ...(takes === undefined ? [] : [takes]),
    ].join('. ');
    let emptied: string | undefined;
    this._sources = { ...this._sources, grab: undefined, drag: undefined, ask: undefined };
    const done = this._commit(
      words,
      undefined,
      () =>
        this._writeTree((tree) => {
          const result = SourceMove.place(tree, source, slot);
          emptied = result.emptied;
          return result.tree;
        }),
      `src-handle:${key}`,
    );
    if (!done) return;
    this._moveEmptied = emptied === undefined ? [] : [emptied];
    this._status = { kind: 'story', text: words, at: 0 };
    this._say(words);
    this._focusSoon([
      Focus.byFocusKey(`src-handle:${key}`),
      Focus.byFocusKey(`more:src:${key}`),
      Focus.byFocusKey(`source:${key}`),
    ]);
  }

  /**
   * A pointer pressed on a row's handle: once it travels, the row follows it and a line shows
   * where it would land; letting go drops it there, and away from the list puts it back.
   *
   * @param event - The `pointerdown`
   * @param source - The row
   * @param orders - Each of its places' `order`, as the list draws it now
   */
  private _sourceDragStart(
    event: PointerEvent,
    source: MoveCopy.Source,
    orders: ReadonlyArray<number>,
  ): void {
    const state = this._sources;
    const grabbed = state.grab !== undefined && this._sourceSlots(state.grab.source) !== undefined;
    if (this._sourceDrag !== undefined || grabbed || this._asking()) return;
    const list = (event.currentTarget as Element).closest<HTMLElement>('[data-src-list]');
    const found = this._sourceSlots(source);
    if (list === null || found === undefined) return;
    const moving = SourceMove.movingKeys(found.tree, source, found.slots[found.own]);
    this._sourcePlaces = undefined;
    this._sourceDrag = MoveCopyView.followDrag(
      event,
      scrollContainer(this),
      (y, x, release, view) => {
        this._sourcePlaces ??= MoveCopyView.placesOf(list, orders, moving);
        const { heights, box, heads } = this._sourcePlaces;
        // Away from the list, or from what of it shows, a release puts it back; the pointer may
        // stray a little while moving.
        const slack = release ? 0 : 24;
        const away =
          x < box.left ||
          x > box.right ||
          y < Math.max(box.top, release ? view.top : -Infinity) - slack ||
          y > Math.min(box.bottom, release ? view.bottom : Infinity) + slack;
        // The profile under the pointer, whose places alone it can point at.
        let under = heads[0]?.id;
        for (const head of heads) if (head.top <= y) under = head.id;
        let at: number | undefined;
        if (!away) {
          heights.forEach((height, index) => {
            if (found.slots[index].profile !== under) return;
            if (at === undefined || Math.abs(height - y) < Math.abs(heights[at] - y)) at = index;
          });
        }
        // A release writes only the place last shown, and only where its line is in sight.
        const unseen = at !== undefined && (heights[at] < view.top || heights[at] > view.bottom);
        if (release) {
          if (at !== this._sources.drag?.at || unseen) {
            this._sources = { ...this._sources, drag: { source } };
          }
          return;
        }
        if (this._sources.drag?.at !== at) {
          this._sources = {
            ...this._sources,
            drag: { source, at, slot: at === undefined ? undefined : found.slots[at] },
          };
        }
      },
      (outcome) => {
        this._sourceDrag = undefined;
        this._sourcePlaces = undefined;
        const slot = this._sources.drag?.slot;
        this._sources = { ...this._sources, drag: undefined };
        // A press that never lifted is a click on the handle, which picks the row up or drops it.
        if (outcome === 'tap') return;
        // The click a mouse makes on letting go; a touch makes none, and the next press clears it.
        this._swallowClick = true;
        const now = this._sourceSlots(source);
        if (now === undefined) return;
        // What was shown is what is written: a place the card still offers, else nothing.
        const target =
          outcome === 'dropped' && slot !== undefined
            ? now.slots.find((each) => SourceMove.sameSlot(each, slot))
            : undefined;
        if (target === undefined || SourceMove.sameSlot(target, now.slots[now.own])) {
          this._putSourceBack(source, false);
        } else {
          this._dropSource(source, target);
        }
      },
    );
    if (this._sourceDrag !== undefined) this._sources = { ...state, drag: { source } };
  }

  /**
   * What a row's ⋮ offers: Move Up and Move Down among its profile's, Move To…, Show Twice for a
   * calendar, and Copy Settings To…, the last three opening Move & Copy with it chosen.
   *
   * @param item - The row
   * @param ctx - Schema context
   * @returns The actions
   */
  private _sourceStripActions(item: MoveCopy.Item, ctx: SchemaCtx): CalendarView.StripAction[] {
    const source = item.source;
    const key = MoveCopy.sourceKey(source);
    const name = this._sourceName(source);
    const found = this._sourceSlots(source);
    const step = (by: -1 | 1) => {
      const slot = found?.slots[found.own + by];
      return slot !== undefined && slot.profile === item.owner ? slot : undefined;
    };
    const up = step(-1);
    const down = step(1);
    return [
      {
        id: 'up',
        label: this._string(ctx, 'toolbar.buttons.move_up'),
        icon: mdiArrowUp,
        name: this._string(ctx, 'strip.move_up', { name }),
        disabled: up === undefined,
        onPress: () => up && this._writeSourceMove(source, up),
      },
      {
        id: 'down',
        label: this._string(ctx, 'toolbar.buttons.move_down'),
        icon: mdiArrowDown,
        name: this._string(ctx, 'strip.move_down', { name }),
        disabled: down === undefined,
        onPress: () => down && this._writeSourceMove(source, down),
      },
      {
        id: 'move',
        label: this._string(ctx, 'profiles.move_to'),
        icon: mdiSwapHorizontal,
        name: this._string(ctx, 'profiles.move_to_named', { name }),
        onPress: () =>
          this._openMoveCopy({
            opener: `more:src:${key}`,
            picked: [source],
            action: 'move',
            step: 'target',
          }),
      },
      ...(item.kind === 'calendar'
        ? [
            {
              id: 'twice',
              label: this._string(ctx, 'profiles.flow.apply.twice'),
              icon: mdiContentDuplicate,
              name: this._string(ctx, 'profiles.sources.twice_named', { name }),
              onPress: () =>
                this._openMoveCopy({
                  opener: `more:src:${key}`,
                  picked: [source],
                  action: 'twice',
                  step: 'target',
                }),
            },
          ]
        : []),
      {
        id: 'copy',
        label: this._string(ctx, 'profiles.copy_to'),
        icon: mdiContentCopy,
        name: this._string(ctx, 'profiles.copy_to_named', { name }),
        // As Move & Copy's pick step: a calendar or list with no settings of its own has none to copy.
        ...(MoveCopy.hasOwnSettings(this._sourceBlock(item))
          ? {}
          : { disabled: true, note: this._whyWords(ctx, 'no_settings') }),
        onPress: () =>
          this._openMoveCopy({
            opener: `more:src:${key}`,
            picked: [source],
            action: 'copy',
            step: 'target',
          }),
      },
    ];
  }

  /**
   * A calendar entry's or a list's block as the working form holds it.
   *
   * @param item - The item
   * @returns The block
   */
  private _sourceBlock(item: MoveCopy.Item): Readonly<Record<string, unknown>> | undefined {
    const all = this._rawConfig[item.kind === 'calendar' ? 'entities' : 'todo_lists'];
    const value = Array.isArray(all) ? all[item.index] : undefined;
    return typeof value === 'string'
      ? { entity: value }
      : typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)
        : undefined;
  }

  /**
   * All Calendars & Lists (backlog item 852): search, type chips and Move & Copy, then one list of
   * every profile's head with its calendar entries and lists under it, in card order. A row opens
   * its page; its handle moves it within its profile or into another one, by pointer or keyboard,
   * one undo step each; its ⋮ moves it up or down, or opens Move & Copy with it chosen. Move &
   * Copy opens with the search and chip shown here.
   *
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderAllSources(ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const state = this._sources;
    const tree = this._moveTree();
    const config = tree.config as Record<string, unknown>;
    const items = MoveCopy.itemsOf(tree);
    const shown = MoveCopy.filterItems(items, state.query, state.only, this._itemWords);
    // A search or a chip hides rows a place stands by, so the handles wait for the whole list.
    const narrowed = state.query.trim() !== '' || state.only !== 'all';
    const searching = state.query.trim() !== '';
    // What the handles hold, while the card still holds it where it was picked up.
    const held = state.ask?.source ?? state.grab?.source ?? state.drag?.source;
    const found = held === undefined ? undefined : this._sourceSlots(held);
    const at =
      state.ask !== undefined
        ? (found?.slots.findIndex((slot) => SourceMove.sameSlot(slot, state.ask!.slot)) ?? -1)
        : (state.grab?.at ?? state.drag?.at ?? -1);
    const slot = found?.slots[at];
    const owner = held === undefined ? undefined : MoveCopy.itemOf(items, held)?.owner;

    // Every head and row in card order, a hundred apart, so a held row and the line beside it
    // fit between any two.
    const orders = new Map<string, number>();
    const profiles = Profiles.profilesOf(config);
    const entries: Array<
      MoveCopyView.SourceHead | MoveCopyView.SourceItemRow | MoveCopyView.SourceNote
    > = [];
    let next = 0;
    const take = () => (next += 100);
    for (const profile of profiles) {
      // A calendar's entries together, in the order of its first, as a drop writes them.
      const firsts = new Map<string, number>();
      const mine = shown
        .filter((item) => item.owner === profile.id)
        .map((item, at) => {
          if (item.kind === 'calendar' && !firsts.has(item.entity)) firsts.set(item.entity, at);
          return { item, rank: item.kind === 'calendar' ? firsts.get(item.entity)! : at, at };
        })
        .sort((a, b) => a.rank - b.rank || a.at - b.at)
        .map(({ item }) => item);
      const holds = items.filter((item) => item.owner === profile.id);
      if (searching && mine.length === 0) continue;
      const name = this._profileName(profile);
      const order = take();
      orders.set(`head:${profile.id}`, order);
      const calendars = holds.filter((item) => item.kind === 'calendar').length;
      const lists = holds.length - calendars;
      entries.push({
        type: 'head',
        id: profile.id,
        name,
        avatar: this._profileAvatar(profile),
        count:
          holds.length === 0
            ? ''
            : [
                calendars === 0
                  ? ''
                  : calendars === 1
                    ? this._string(ctx, 'profiles.summary.calendars_one')
                    : this._string(ctx, 'profiles.summary.calendars', { count: calendars }),
                lists === 0
                  ? ''
                  : lists === 1
                    ? this._string(ctx, 'profiles.summary.lists_one')
                    : this._string(ctx, 'profiles.summary.lists', { count: lists }),
              ]
                .filter(Boolean)
                .join(Summary.SUMMARY_SEPARATOR),
        openName: this._string(ctx, 'profiles.edit', { name }),
        order,
        target: slot !== undefined && slot.profile === profile.id && slot.profile !== owner,
        takes:
          held !== undefined && slot?.profile === profile.id && slot.profile !== owner
            ? this._takesWords(held, slot)
            : undefined,
        color: this._profileColorOf(profile),
        onOpen: () => this._open({ kind: 'profile', id: profile.id }, `src-head:${profile.id}`),
      });
      // A profile that holds nothing says so, unless a held row is shown there.
      const showing = slot?.profile === profile.id && state.drag === undefined;
      if (holds.length === 0 && !showing) {
        entries.push({
          type: 'note',
          key: `empty:${profile.id}`,
          text: this._string(ctx, 'profiles.children.none'),
          order: take(),
        });
      }
      const secret = new Set(Profiles.privateCalendars(config, profile.id));
      const color = this._profileColorOf(profile);
      for (const item of mine) {
        const key = MoveCopy.sourceKey(item.source);
        const order = take();
        orders.set(key, order);
        const name = this._sourceName(item.source);
        const rowKey = `src:${key}`;
        const open = this._openStrip === rowKey;
        const label = this._string(ctx, 'calendars.actions', { name });
        const pressed =
          state.grab !== undefined && MoveCopy.sameSource(state.grab.source, item.source);
        entries.push({
          type: 'row',
          key,
          kind: item.kind,
          name: this._itemName(item),
          detail: item.entryOf === undefined ? undefined : this._sourceDetail(ctx, item),
          color,
          private: item.kind === 'calendar' && secret.has(item.entity),
          order,
          handle: narrowed
            ? undefined
            : {
                name: this._string(ctx, 'reorder.handle', { name }),
                tooltip: this._string(ctx, 'reorder.tooltip', { name }),
                pressed,
                onKeydown: (event) => this._sourceKeydown(event, item.source),
                onClick: () => {
                  // A Space the keydown already took, or the end of a drag, also clicks.
                  if (this._swallowClick) this._swallowClick = false;
                  else this._toggleSourceGrab(item.source);
                },
                onPointerdown: (event) => {
                  this._swallowClick = false;
                  const places = this._sourceSlots(item.source);
                  if (places === undefined) return;
                  const anchors = SourceMove.anchorsOf(places.tree, item.source, places.slots);
                  this._sourceDragStart(
                    event,
                    item.source,
                    anchors.map((anchor) => this._anchorOrder(anchor, orders, 'line')),
                  );
                },
                onBlur: () => {
                  this._swallowClick = false;
                  const grab = this._sources.grab;
                  if (grab !== undefined && MoveCopy.sameSource(grab.source, item.source)) {
                    this._putSourceBack(item.source, false);
                  }
                },
              },
          more: { key: rowKey, name: label, open, onToggle: () => this._toggleStrip(rowKey) },
          strip: open
            ? CalendarView.strip(rowKey, label, this._sourceStripActions(item, ctx))
            : undefined,
          openName: this._string(ctx, 'profiles.edit', { name }),
          onOpen: () => this._openItem(item),
        });
      }
    }

    // The held row shown where it would land, and the line beside it: the grab's, the drop line,
    // or the question.
    let extra: { order: number; content: TemplateResult } | undefined;
    if (held !== undefined && found !== undefined && slot !== undefined) {
      const anchor = SourceMove.anchorsOf(found.tree, held, [slot])[0];
      if (state.drag !== undefined) {
        extra = {
          order: this._anchorOrder(anchor, orders, 'line'),
          content: MoveCopyView.dropLine(
            this._slotWords(slot),
            this._profileColorOf(Profiles.profileOf(config, slot.profile)),
          ),
        };
      } else {
        const base = this._anchorOrder(anchor, orders, 'row');
        const moving = SourceMove.movingKeys(found.tree, held, slot);
        for (const entry of entries) {
          if (entry.type !== 'row' || !moving.includes(entry.key)) continue;
          (entry as { order: number }).order = base + moving.indexOf(entry.key);
          (entry as { held: boolean }).held = true;
        }
        extra = {
          order: this._anchorOrder(anchor, orders, 'line'),
          content:
            state.ask !== undefined
              ? MoveCopyView.sourceQuestion({
                  text: this._questionText(held, slot),
                  move: this._string(ctx, 'profiles.flow.apply.move'),
                  cancel: this._string(ctx, 'profiles.add.cancel'),
                  onMove: () => this._writeSourceMove(held, slot),
                  onCancel: () => this._putSourceBack(held, true),
                })
              : ReorderView.grabStatus(
                  this._slotStatus(held, slot),
                  this._string(ctx, 'reorder.keys'),
                  this._keyCaps(ctx),
                ),
        };
      }
    }

    const finder = this._flowFinder(ctx, state as unknown as MoveCopy.Flow, (flow) => {
      // What the handles held goes back: the list it was shown in is changing.
      const held = this._sources.ask?.source ?? this._sources.grab?.source;
      if (held !== undefined) this._putSourceBack(held, false);
      this._sources = { ...this._sources, query: flow.query, only: flow.only };
    });
    return html`<div class="page sources-page" data-sources-page>
      ${PageView.pageHead(this._string(ctx, 'profiles.all_sources'), t, this._back, undefined, '')}
      ${MoveCopyView.finder(
        finder,
        'sources-only',
        CalendarView.textButton(
          {
            label: this._string(ctx, 'profiles.move_copy'),
            focus: 'sources-move-copy',
            iconPath: mdiSwapHorizontal,
            onPress: () => {
              this._openMoveCopy({ opener: 'sources-move-copy' });
              if (this._moveCopy !== undefined) {
                this._moveCopy = { ...this._moveCopy, query: state.query, only: state.only };
              }
            },
          },
          ' link-button sources-move-copy',
        ),
      )}
      ${narrowed ? html`<p class="hint">${this._string(ctx, 'profiles.sources.no_drag')}</p>` : nothing}
      ${this._renderStatusLines(ctx, ['story'])}
      ${
        entries.length === 0
          ? html`<p class="hint">${this._string(ctx, 'profiles.flow.no_match')}</p>`
          : html`<div
              role="group"
              aria-label=${this._string(ctx, 'profiles.all_sources')}
              aria-describedby="sources-intro"
            >
              <p id="sources-intro" class="visually-hidden">
                ${this._string(ctx, 'profiles.sources.intro')}
              </p>
              ${MoveCopyView.sourceList({ entries, extra, dragging: state.drag !== undefined })}
            </div>`
      }
      ${PageView.footBack(t, this._back, docsUrl('profile'))}
    </div>`;
  }

  /**
   * A place's `order` in the list: of the held rows shown there (`row`), or of the line beside
   * them (`line`), between the rows it stands by.
   *
   * @param anchor - Where the place is drawn
   * @param orders - Each head's and row's `order`
   * @param what - The held rows, or the line
   * @returns The order
   */
  private _anchorOrder(
    anchor: SourceMove.Anchor,
    orders: ReadonlyMap<string, number>,
    what: 'row' | 'line',
  ): number {
    if ('before' in anchor) {
      const order = orders.get(anchor.before);
      if (order !== undefined) return order - (what === 'row' ? 50 : 10);
    }
    const order =
      'after' in anchor
        ? orders.get(anchor.after)
        : orders.get(`head:${'head' in anchor ? anchor.head : ''}`);
    return (order ?? 0) + (what === 'row' ? 10 : 40);
  }

  /**
   * Which of several entries of a calendar a row is, and its rule ("Entry 2 of 2 · Only: Leo").
   *
   * @param ctx - Schema context
   * @param item - The item
   * @returns The line
   */
  private _sourceDetail(ctx: SchemaCtx, item: MoveCopy.Item): string {
    return this._itemDetail(ctx, item)
      .split(Summary.SUMMARY_SEPARATOR)
      .slice(1)
      .join(Summary.SUMMARY_SEPARATOR);
  }

  /** Creating a list or a calendar in Home Assistant, over Add, while it is open. */
  @state() private _creating?: {
    readonly kind: CreateInHa.CreateKind;
    readonly name: string;
    readonly icon: string;
    readonly busy: boolean;
    readonly result?: CreateInHa.CreateResult;
    /** The request running for this dialog, which an icon picked meanwhile keeps. */
    readonly request?: number;
  };

  /** Numbers each Create request, so a late answer finds the dialog that asked for it. */
  private _createRequests = 0;

  /**
   * Add's two Create offers, off with the reason for someone who is not an administrator.
   *
   * @param ctx - Schema context
   * @returns The offers
   */
  private _renderCreateOffers(ctx: SchemaCtx): TemplateResult {
    const admin = CreateInHa.isAdmin(this.hass ?? undefined);
    const open = (kind: CreateInHa.CreateKind) => () => {
      this._creating = { kind, name: '', icon: '', busy: false };
      this._focusSoon([`[data-create-dialog] ${Focus.byFocusKey('create-name')}`]);
    };
    return CreateView.createOffers(
      [
        {
          kind: 'list',
          label: this._string(ctx, 'profiles.create.offer_list'),
          disabled: !admin,
          onPress: open('list'),
        },
        {
          kind: 'calendar',
          label: this._string(ctx, 'profiles.create.offer_calendar'),
          disabled: !admin,
          onPress: open('calendar'),
        },
      ],
      admin ? undefined : this._string(ctx, 'profiles.create.admin_only'),
    );
  }

  /** Closes the create dialog, focus back on its offer in Add. */
  private _closeCreate = (): void => {
    const kind = this._creating?.kind ?? 'list';
    this._creating = undefined;
    this._focusSoon([`[data-add-dialog] ${Focus.byFocusKey(`create-${kind}`)}`]);
  };

  /**
   * Hands a list or a calendar to Add, as if it had been picked, and closes the create dialog;
   * Add stays open.
   *
   * @param entity - Its entity id
   */
  private _useCreated(entity: string): void {
    const draft = this._adding;
    this._creating = undefined;
    if (draft !== undefined && !draft.sources.includes(entity)) {
      this._adding = { ...draft, sources: [...draft.sources, entity] };
    }
    this._focusSoon([`[data-add-dialog] ${Focus.byFocusKey('add-picker')}`]);
  }

  /** Runs the creation, and reads what it ended with. */
  private async _runCreate(): Promise<void> {
    const state = this._creating;
    const hass = this.hass as unknown as CreateInHa.CreateApi | undefined;
    if (state === undefined || state.busy || hass === undefined || state.name.trim() === '') return;
    const request = ++this._createRequests;
    this._creating = { ...state, busy: true, result: undefined, request };
    const result = await CreateInHa.create(hass, state.kind, state.name, {
      icon: state.icon || undefined,
    });
    // Its dialog closed, or another opened, while Home Assistant worked: nothing of this request
    // touches that one. What Home Assistant made stays made, which is said.
    const current = this._creating;
    if (current?.request !== request) {
      if (result.kind === 'created') {
        this._say(this._string(this._ctx, 'profiles.create.created', { name: state.name.trim() }));
      }
      return;
    }
    if (result.kind === 'created' && !result.iconFailed) {
      this._say(this._string(this._ctx, 'profiles.create.created', { name: state.name.trim() }));
      this._useCreated(result.entity);
      return;
    }
    this._creating = { ...current, busy: false, result, request: undefined };
  }

  /**
   * The create dialog: Name, with the entity id it will most likely take; Home Assistant's icon
   * picker; what it makes; Cancel and Create. What the last attempt said stands under it, with Use
   * where Home Assistant has a list or calendar of that name already.
   *
   * @param ctx - Schema context
   * @returns The dialog, or nothing while it is closed
   */
  private _renderCreateDialog(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const state = this._creating;
    if (state === undefined) return nothing;
    const list = state.kind !== 'calendar';
    const name = state.name.trim();
    const likely = CreateInHa.likelyEntity(state.kind, name);
    const result = state.result;
    const outcome =
      result === undefined || (result.kind === 'created' && !result.iconFailed)
        ? undefined
        : result.kind === 'created'
          ? {
              text: this._string(ctx, 'profiles.create.icon_failed', { name }),
              warning: true,
              use: {
                label: this._string(ctx, 'profiles.create.use', { name }),
                onPress: () => this._useCreated(result.entity),
              },
            }
          : result.kind === 'exists'
            ? {
                text: list
                  ? this._string(ctx, 'profiles.create.exists_list', { name })
                  : this._string(ctx, 'profiles.create.exists_calendar', { name }),
                warning: true,
                use:
                  result.entity === undefined
                    ? undefined
                    : {
                        label: this._string(ctx, 'profiles.create.use', { name }),
                        onPress: () => this._useCreated(result.entity!),
                      },
              }
            : result.kind === 'slow'
              ? { text: this._string(ctx, 'profiles.create.slow'), warning: false }
              : {
                  text: list
                    ? this._string(ctx, 'profiles.create.failed_list', { message: result.message })
                    : this._string(ctx, 'profiles.create.failed_calendar', {
                        message: result.message,
                      }),
                  warning: true,
                };
    const iconSchema = this._keep('create.icon.schema', [], () => CREATE_ICON_SCHEMA);
    return CreateView.createDialog({
      title: list
        ? this._string(ctx, 'profiles.create.title_list')
        : this._string(ctx, 'profiles.create.title_calendar'),
      nameLabel: this._string(ctx, 'profiles.add.name'),
      name: state.name,
      onName: (value) => (this._creating = { ...state, name: value, result: undefined }),
      entityLine:
        likely === undefined
          ? undefined
          : this._string(ctx, 'profiles.create.entity', { entity: likely }),
      iconField: this._renderPeopleField(
        ctx,
        'create-icon',
        iconSchema,
        { icon: state.icon },
        this._string(ctx, 'profiles.create.icon'),
        list
          ? this._string(ctx, 'profiles.create.icon_helper_list')
          : this._string(ctx, 'profiles.create.icon_helper_calendar'),
        (value) =>
          (this._creating = {
            ...state,
            icon: typeof value.icon === 'string' ? value.icon : '',
          }),
      ),
      note: list
        ? this._string(ctx, 'profiles.create.note_list')
        : this._string(ctx, 'profiles.create.note_calendar'),
      outcome,
      busy: state.busy,
      busyLabel: this._string(ctx, 'profiles.create.busy'),
      cancel: { label: this._string(ctx, 'profiles.add.cancel'), onPress: this._closeCreate },
      confirm: {
        label: this._string(ctx, 'profiles.create.confirm'),
        disabled: state.busy || name === '',
        onPress: () => void this._runCreate(),
      },
    });
  }

  /**
   * A profile's page (DESIGN §8, RD6 P1): the profile first (Name, Home Assistant Person, Avatar,
   * Color, then its chip and lane, then Who Sees It), then its calendars and lists with Add Here, and
   * Remove at its foot. Every control writes the profile's own keys as one undo step; its id
   * never changes.
   *
   * @param id - The profile's id
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderProfilePage(id: string, ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const profile = this._profileList().find((each) => each.id === id)!;
    const head = Profiles.headOf(this._rawConfig, id);
    const name = this._profileName(profile);
    const chassis = Subforms.chassisSchemas(ctx.language);
    const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
    const others = this._profileList().filter((each) => each.id !== id);
    // A choice that holds a value draws its field before one is given, as the word lists' modes
    // are held (`_wordModes`): written, Icon with no icon would read back as Automatic.
    const avatarKind = this._avatarKinds.get(id) ?? Profiles.avatarKindOf(head.avatar);
    const avatarValue = typeof head.avatar === 'string' ? head.avatar : '';
    const own = html`<section class="page-group" data-heading="profile-own">
      <h3 class="heading" tabindex="-1">${this._string(ctx, 'profiles.heading.own')}</h3>
      <div class="people-page-face">
        ${this._profileAvatar(profile)}
        <span class="cal-title">${name}</span>
      </div>
      ${this._renderPeopleField(
        ctx,
        'profile-name',
        chassis.peopleName,
        { name: typeof head.name === 'string' ? head.name : '' },
        this._string(ctx, 'profiles.name'),
        this._nameHelper(ctx, id, text(head.name)),
        (value) =>
          this._writeProfile(
            id,
            this._string(ctx, 'profiles.name'),
            { name: text(value.name) || undefined },
            `profile:${id}:name`,
          ),
      )}
      ${this._renderPeopleField(
        ctx,
        'profile-person',
        chassis.peoplePerson,
        typeof head.person === 'string' ? { person: head.person } : {},
        this._string(ctx, 'profiles.person'),
        this._string(ctx, 'profiles.person.helper'),
        (value) =>
          this._writeProfile(id, this._string(ctx, 'profiles.person'), {
            person: text(value.person) || undefined,
          }),
      )}
      ${this._renderPeopleField(
        ctx,
        'profile-avatar-kind',
        chassis.profileAvatarKind,
        { avatar_kind: avatarKind },
        this._string(ctx, 'profiles.avatar_kind'),
        this._string(ctx, Subforms.AVATAR_HELPER_KEYS[avatarKind]),
        (value) => {
          const kind = value.avatar_kind as Profiles.AvatarKind;
          if (kind === avatarKind) return;
          const kinds = new Map(this._avatarKinds);
          if (Profiles.AVATAR_VALUE_KINDS.includes(kind)) kinds.set(id, kind);
          else kinds.delete(id);
          this._avatarKinds = kinds;
          this._writeProfile(id, this._string(ctx, 'profiles.avatar'), {
            avatar: Profiles.avatarFor(kind, undefined),
          });
        },
      )}
      ${
        Profiles.AVATAR_VALUE_KINDS.includes(avatarKind)
          ? this._renderPeopleField(
              ctx,
              'profile-avatar',
              Subforms.PROFILE_AVATAR_VALUE[avatarKind]!,
              { avatar: avatarKind === 'none' ? '' : avatarValue },
              this._string(ctx, Subforms.AVATAR_VALUE_KEYS[avatarKind]!),
              '',
              (value) =>
                this._writeProfile(
                  id,
                  this._string(ctx, 'profiles.avatar'),
                  { avatar: Profiles.avatarFor(avatarKind, text(value.avatar)) },
                  `profile:${id}:avatar`,
                ),
            )
          : nothing
      }
      ${
        avatarKind === 'picture' || avatarKind === 'person'
          ? this._renderPeopleField(
              ctx,
              'profile-avatar-size',
              chassis.profileAvatarSize,
              typeof head.avatar_size === 'string' ? { avatar_size: head.avatar_size } : {},
              this._string(ctx, 'profiles.avatar_size'),
              this._string(ctx, 'profiles.avatar_size.helper'),
              (value) =>
                this._writeProfile(
                  id,
                  this._string(ctx, 'profiles.avatar_size'),
                  { avatar_size: text(value.avatar_size) || undefined },
                  `profile:${id}:avatar_size`,
                ),
            )
          : nothing
      }
      ${this._renderSwatches(
        ctx,
        'profile-color',
        `profile-color:${id}`,
        typeof head.color === 'string' ? head.color : undefined,
        this._automaticOf(id),
        (color, coalesceKey) =>
          this._writeProfile(
            id,
            this._string(ctx, 'profiles.color'),
            { color: color || undefined },
            coalesceKey,
          ),
      )}
      <p class="hint">${this._string(ctx, 'profiles.color_note')}</p>
    </section>`;
    const lane = Profiles.laneChoiceOf(
      head.lane,
      others.map((each) => each.id),
    );
    // As on a calendar's page once (`gates.ts` › `show_in_legend`, `hidden_by_default`): the
    // switches only while the toolbar shows a calendar filter, and Hidden by Default only while the
    // filter lists this profile, so it can never start hidden with no chip to bring it back.
    const toolbar = Config.resolveToolbar(ctx.config);
    const hasFilter = toolbar.show && toolbar.legend !== false;
    const filterSchema = chassis.peopleFilter.filter(
      (node) => hasFilter && (node.name !== 'hidden_by_default' || head.show_in_legend !== false),
    );
    const filter = html`<section class="page-group" data-heading="profile-filter">
      <h3 class="heading" tabindex="-1">${this._string(ctx, 'profiles.heading.filter')}</h3>
      ${
        filterSchema.length === 0
          ? nothing
          : this._renderPeopleField(
              ctx,
              'profile-filter',
              filterSchema,
              {
                show_in_legend: head.show_in_legend !== false,
                hidden_by_default: head.hidden_by_default === true,
              },
              (field) =>
                field === 'show_in_legend'
                  ? this._string(ctx, 'profiles.show_in_legend')
                  : this._string(ctx, 'profiles.hidden_by_default'),
              (field) =>
                field === 'show_in_legend'
                  ? this._string(ctx, 'profiles.show_in_legend_hint', { name })
                  : this._string(ctx, 'profiles.hidden_by_default_hint', { name }),
              (value) => {
                // Only the switch that moved is written: the other keeps its line as written.
                const patch: Record<string, unknown> = {};
                if ((value.show_in_legend !== false) !== (head.show_in_legend !== false)) {
                  patch.show_in_legend = value.show_in_legend === false ? false : undefined;
                }
                if ((value.hidden_by_default === true) !== (head.hidden_by_default === true)) {
                  patch.hidden_by_default = value.hidden_by_default === true ? true : undefined;
                }
                if (Object.keys(patch).length > 0) {
                  this._writeProfile(id, this._string(ctx, 'profiles.heading.filter'), patch);
                }
              },
            )
      }
      ${this._renderPeopleField(
        ctx,
        'profile-lane',
        Subforms.profileLaneSchema(
          ctx.language,
          others.map((each) => ({ value: each.id, label: this._profileName(each) })),
          lane.mode,
        ),
        lane.mode === 'share'
          ? { lane_mode: 'share', lane_with: lane.with }
          : { lane_mode: lane.mode },
        (field) =>
          field === 'lane_with'
            ? this._string(ctx, 'profiles.lane.with')
            : this._string(ctx, 'profiles.lane_mode'),
        (field) =>
          field === 'lane_with'
            ? ''
            : lane.mode === 'named'
              ? this._string(ctx, 'profiles.lane.named', { lane: String(head.lane) })
              : lane.mode === 'others'
                ? this._string(ctx, 'profiles.lane_others_note')
                : lane.mode === 'none'
                  ? this._string(ctx, 'profiles.lane_none_note')
                  : this._string(ctx, 'profiles.lane_note'),
        (value) => {
          const next = Profiles.laneFor(
            value.lane_mode as Profiles.LaneMode,
            typeof value.lane_with === 'string' ? value.lane_with : others[0]?.id,
            head.lane,
          );
          if (Value.deepEqual(next, head.lane)) return;
          this._writeProfile(id, this._string(ctx, 'profiles.lane'), { lane: next });
        },
      )}
    </section>`;
    return html`<div class="page identity-page profile-page" data-page=${`profile:${id}`}>
      ${PageView.pageHead(
        name,
        t,
        this._back,
        this._renderHeadActions(ctx, name),
        this._string(ctx, 'profiles.page.sub'),
        this._string(ctx, 'entry.back'),
      )}
      ${this._jumpDrawn() ? nothing : this._renderReturn(ctx)} ${own} ${filter}
      ${this._renderProfileVisibility(profile, ctx)} ${this._renderProfileChildren(profile, ctx)}
      <div class="page-foot entry-remove">
        <p class="hint">
          ${
            profile.calendars.length === 0 && profile.lists.length === 0
              ? this._string(ctx, 'profiles.remove_hint_empty')
              : this._string(ctx, 'profiles.remove_hint', {
                  name,
                  count: this._childCount(ctx, profile.calendars.length, profile.lists.length),
                })
          }
        </p>
        ${
          profile.calendars.length === 0 && profile.lists.length === 0
            ? nothing
            : CalendarView.textButton(
                {
                  label: this._string(ctx, 'profiles.move_first'),
                  focus: 'profile-move-first',
                  iconPath: mdiSwapHorizontal,
                  onPress: () => this._openMoveCopy({ opener: 'profile-move-first', from: id }),
                },
                ' link-button',
              )
        }
        ${CalendarView.textButton(
          {
            label: this._string(ctx, 'profiles.remove', { name }),
            focus: 'profile-remove',
            iconPath: mdiDeleteOutline,
            onPress: () => this._removeProfile(id),
          },
          ' destructive',
        )}
      </div>
      ${PageView.footBack(t, this._back, docsUrl('profile'))}
    </div>`;
  }

  /**
   * The line under a profile's Name: that the name is taken where another profile already shows
   * it (names are unique on a card where the editor writes them), else what it is for.
   *
   * @param ctx - Schema context
   * @param id - The profile's id
   * @param name - The name as written
   * @returns The line
   */
  private _nameHelper(ctx: SchemaCtx, id: string, name: string): string {
    const holder =
      name === ''
        ? undefined
        : Profiles.holderOfName(
            this._config as unknown as Record<string, unknown>,
            name,
            this.hass ?? undefined,
            id,
          );
    return holder === undefined
      ? this._string(ctx, 'profiles.name.helper')
      : this._string(ctx, 'profiles.name.taken', { name: this._profileName(holder) });
  }

  /**
   * A profile's Calendars & Lists on its page (A34): its calendars, then its lists, each a list of
   * its own whose rows carry a drag handle and a ⋮, as the landing's profiles do. A calendar's
   * handle moves it with all its entries under the profile; a row opens its page. Then Add Here,
   * which puts a calendar under it as a new entry, or a list not on the card yet; a list already
   * under another profile is offered Move Here.
   *
   * @param profile - The profile
   * @param ctx - Schema context
   * @returns The section
   */
  private _renderProfileChildren(profile: Types.Profile, ctx: SchemaCtx): TemplateResult {
    const config = this._config as unknown as Record<string, unknown>;
    const hass = this.hass ?? undefined;
    const state = this._listState();
    const children = Profiles.childrenOf(config, profile.id);
    const listRows = TodoList.listRows(this._todoListState());
    const strip = (rowKey: string, name: string, actions: () => CalendarView.StripAction[]) => {
      const open = this._openStrip === rowKey;
      const label = this._string(ctx, 'calendars.actions', { name });
      return {
        more: { key: rowKey, name: label, open, onToggle: () => this._toggleStrip(rowKey) },
        strip: open ? CalendarView.strip(rowKey, label, actions()) : undefined,
      };
    };
    const calendars = this._calendarSiblings('', profile.id);
    const calendarGrab = this._grabbed('calendar');
    const calendarPreview =
      calendarGrab === undefined
        ? undefined
        : Reorder.order(this._calendarKeys(calendars), calendarGrab);
    const folds = Rules.foldCandidates(this._config!);
    const calendarGroups = calendars.map((calendar): ProfilesView.ChildGroupModel => {
      const first = calendar.rows[0].key;
      const fold = folds.find(
        (each) => each.owner === profile.id && state.keys[each.indexes[0]] === first,
      );
      const calendarName = this._calendarName(calendar.entityId);
      return {
        id: calendar.entityId,
        kind: 'calendar',
        grabbed: calendarGrab?.key === first,
        place: calendarPreview?.indexOf(first),
        after: this._renderFoldOffer(fold, ctx),
        rows: calendar.rows.map((row, at): ProfilesView.ChildRowModel => {
          const key = row.key;
          const index = state.keys.indexOf(key);
          const entry = state.entities[index];
          // A copy that keeps the very events an earlier entry keeps says so.
          const same = CalendarList.sameEventsAs(state, index);
          const name = CalendarList.rowName(state, index, ctx.language, hass);
          const rowKey = `child:entry:${key}`;
          return {
            key: `entry:${key}`,
            kind: 'calendar',
            name,
            tag: this._newEntries.has(key) ? this._string(ctx, 'split.new') : undefined,
            summary: [
              Synthetic.entityIdOf(entry),
              ...this._rowParts(entry, ctx),
              ...(same === undefined
                ? []
                : [this._string(ctx, 'row.same_events', { position: same })]),
            ].join(Summary.SUMMARY_SEPARATOR),
            private: Entities.asEntityConfig(entry).private === true,
            handle:
              at === 0
                ? this._handle('calendar', calendar.entityId, first, calendarName, ctx)
                : undefined,
            ...strip(rowKey, this._entryName(key), () => this._childEntryActions(rowKey, key, ctx)),
            onOpen: () => this._open({ kind: 'entry', key }, `child:entry:${key}`),
          };
        }),
      };
    });
    const owned = listRows.filter((row) => children.lists.includes(row.entity));
    const listGrab = this._grabbed('todo_list');
    const listPreview =
      listGrab === undefined
        ? undefined
        : Reorder.order(
            owned.map((row) => row.key),
            listGrab,
          );
    const listGroups = owned.map((row): ProfilesView.ChildGroupModel => {
      const name = this._listName(row.key);
      const rowKey = `child:list:${row.entity}`;
      return {
        id: row.entity,
        kind: 'list',
        grabbed: listGrab?.key === row.key,
        place: listPreview?.indexOf(row.key),
        rows: [
          {
            key: `list:${row.entity}`,
            kind: 'list',
            name,
            summary: row.entity,
            handle: this._handle('todo_list', row.entity, row.key, name, ctx),
            ...strip(rowKey, name, () => this._childListActions(rowKey, row.entity, ctx)),
            onOpen: () =>
              this._open({ kind: 'todo_list', key: row.key }, `child:list:${row.entity}`),
          },
        ],
      };
    });
    const empty = calendarGroups.length === 0 && listGroups.length === 0;
    const schema = this._keep(
      'profile.pick.schema',
      [profile.id],
      () => Subforms.chassisSchemas().addCalendar,
    );
    const [pickHass, pickFeed] = this._feed(schema, ctx.language);
    const note = this._attachNote?.id === profile.id ? this._attachNote : undefined;
    return html`<section class="page-group" data-heading="profile-children">
      <h3 class="heading" tabindex="-1">${this._string(ctx, 'profiles.heading.children')}</h3>
      ${empty ? html`<p class="hint">${this._string(ctx, 'profiles.children.none')}</p>` : nothing}
      ${calendarGroups.length === 0 ? nothing : ProfilesView.childList(calendarGroups)}
      ${this._renderStatus(ctx, ['rule'])}${this._renderGrabStatus(ctx, 'calendar')}
      ${listGroups.length === 0 ? nothing : ProfilesView.childList(listGroups)}
      ${this._renderGrabStatus(ctx, 'todo_list')}
      <div
        class="field"
        data-focus="profile-picker"
        tabindex="-1"
        role="group"
        aria-label=${this._string(ctx, 'profiles.add_here')}
      >
        <ha-form
          class="people-form"
          data-hass=${pickFeed}
          .hass=${pickHass}
          .data=${this._intern('profile.pick.data', {})}
          .schema=${schema}
          .computeLabel=${this._keep(
            'profile.pick.label',
            ctx.language,
            () => () => this._string(ctx, 'profiles.pick'),
          )}
          .computeHelper=${this._keep('profile.pick.helper', ctx.language, () => () => '')}
          @value-changed=${(event: CustomEvent) => {
            event.stopPropagation();
            const pick = (event.detail?.value as { pick?: unknown } | undefined)?.pick;
            if (typeof pick === 'string' && pick !== '') this._addHere(profile.id, pick);
          }}
        ></ha-form>
      </div>
      ${
        note === undefined
          ? nothing
          : html`<p class="people-note" data-attach-note>
              <span>${note.text}</span>
              ${
                note.moveHere === undefined
                  ? nothing
                  : CalendarView.textButton(
                      {
                        label: this._string(ctx, 'profiles.move_here'),
                        focus: 'profile-move-here',
                        onPress: () => this._moveListHere(profile.id, note.moveHere!),
                      },
                      ' link-button',
                    )
              }
            </p>`
      }
    </section>`;
  }

  /** Each profile's Avatar choice made before its value is given, by id, for the session. */
  @state() private _avatarKinds = new Map<string, Profiles.AvatarKind>();

  /** The line Add Here left on a profile's page, while it stands. */
  @state() private _attachNote?: {
    readonly id: string;
    readonly text: string;
    /** A list already under another profile, which Move Here moves. */
    readonly moveHere?: string;
  };

  /**
   * Add Here: a calendar joins the profile as a new entry of its own, a calendar already on the
   * card included (one calendar can sit under several profiles); a list not on the card joins it;
   * a list already under another profile is offered Move Here, since a list sits once on a card.
   * Where more viewers would see it than now, it asks first and writes nothing until that is
   * acknowledged: of a calendar itself ({@link _renderAsk}), of a list in Move Here's review.
   *
   * @param id - The profile's id
   * @param entity - The calendar or list picked
   * @param asked - Whether that more viewers see it was acknowledged
   */
  private _addHere(id: string, entity: string, asked = false): void {
    const config = this._config as unknown as Record<string, unknown>;
    const profile = this._profileList().find((each) => each.id === id);
    if (profile === undefined) return;
    const ctx = this._ctx;
    const name = this._profileName(profile);
    if (TodoList.isListId(entity)) {
      const holder = Profiles.holderOfList(config, entity);
      const listName = TodoList.listName(entity, this.hass ?? undefined);
      if (holder?.id === id) {
        this._attachNote = {
          id,
          text: this._string(ctx, 'profiles.list_here', { name: listName }),
        };
        this._showAttachNote();
        return;
      }
      if (holder !== undefined) {
        this._attachNote = {
          id,
          text: this._string(ctx, 'profiles.list_elsewhere', {
            name: listName,
            owner: this._profileName(holder),
          }),
          moveHere: entity,
        };
        // Its review asks who sees it: straight there where more would, the offer waiting behind it.
        if (this._secondPlace(ctx, entity, { id, name }).wider !== undefined) {
          this._moveListHere(id, entity);
          return;
        }
        this._focusSoon([Focus.byFocusKey('profile-move-here')]);
        this._showAttachNote();
        return;
      }
      this._attachNote = undefined;
      this._commit(
        this._string(ctx, 'history.add', { name: listName }),
        undefined,
        () =>
          this._writeYaml((raw) => {
            const added = TodoYaml.addTodoList(raw, entity);
            if (added.before !== undefined) this._listsBefore = added.before;
            const withList = added.raw as Record<string, unknown>;
            return { ...Profiles.putList(withList, id, entity) };
          }),
        `profile:${id}`,
      );
      this._say(this._string(ctx, 'profiles.added_here', { name: listName, owner: name }));
      return;
    }
    const calendar = this._heldName(entity);
    const { name: place, wider } = this._secondPlace(ctx, entity, { id, name });
    if (wider !== undefined && !asked) {
      this._attachNote = undefined;
      this._addAsks = { id, entity, acknowledged: false };
      this._focusSoon(['#ask-dialog-title']);
      return;
    }
    const text = this._string(ctx, 'profiles.added_here', { name: place, owner: name });
    // Said on the page only where there is more to it than that it was added.
    this._attachNote = place === calendar ? undefined : { id, text };
    const key = this._mintEntryKey();
    this._commit(
      this._string(ctx, 'history.add', { name: calendar }),
      undefined,
      () =>
        this._writeTree((tree) =>
          HeldBack.withHeldBack(
            tree,
            Profiles.addCalendar(tree, id, entity, key),
            this._mintEntryKey,
          ),
        ),
      `entry:${key}`,
    );
    this._showAttachNote();
    this._say(text);
  }

  /** Brings the line Add Here left into view: on a phone it is drawn behind Home Assistant's footer. */
  private _showAttachNote(): void {
    void this.updateComplete.then(() =>
      this.renderRoot
        .querySelector('[data-attach-note]')
        ?.scrollIntoView?.({ block: 'center', behavior: 'instant' }),
    );
  }

  /** A calendar Add Here asks about before it shows to more viewers, while it does. */
  @state() private _addAsks?: {
    readonly id: string;
    readonly entity: string;
    readonly acknowledged: boolean;
  };

  /**
   * Add Here's question: whom the calendar shows to under this profile who did not see it before, to
   * be acknowledged as in Move & Copy's review.
   *
   * @param ctx - Schema context
   * @returns The dialog, or nothing while nothing is asked
   */
  private _renderAsk(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const asking = this._addAsks;
    const profile =
      asking && Profiles.profileOf(this._config as unknown as Record<string, unknown>, asking.id);
    if (asking === undefined || profile === undefined) return nothing;
    const { id, entity, acknowledged } = asking;
    const calendar = this._heldName(entity);
    const { name, wider } = this._secondPlace(ctx, entity, {
      id,
      name: this._profileName(profile),
    });
    const close = (): void => {
      this._addAsks = undefined;
      this._focusSoon([Focus.byFocusKey('profile-picker')]);
    };
    return MoveCopyView.askDialog({
      title: this._string(ctx, 'history.add', { name: calendar }),
      ...(name !== calendar && { like: name }),
      who: {
        key: 'who',
        title: this._string(ctx, 'profiles.flow.review.who'),
        lines: [wider ?? this._string(ctx, 'profiles.flow.review.who_same')],
        tone: wider === undefined ? 'callout' : 'warning',
        ...(wider !== undefined && {
          check: {
            key: 'acknowledge',
            label: this._string(ctx, 'profiles.flow.review.acknowledge'),
            checked: acknowledged,
            onToggle: () => {
              this._addAsks = { ...asking, acknowledged: !acknowledged };
            },
          },
        }),
      },
      cancel: this._string(ctx, 'profiles.add.cancel'),
      confirm: this._string(ctx, 'profiles.add'),
      onCancel: close,
      onConfirm: () => {
        close();
        this._addHere(id, entity, true);
      },
    });
  }

  /**
   * Move Here: a list under another profile moves under this one, keeping every setting of its
   * own, through Move & Copy's review, so a move between profiles that others see differently
   * asks to be acknowledged (RD3 §5); it opens at the review, and Apply is one undo step.
   *
   * @param id - The profile's id
   * @param entity - The list's entity id
   */
  private _moveListHere(id: string, entity: string): void {
    if (Profiles.profileOf(this._rawConfig, id) === undefined) return;
    // The line offering Move Here stays until the move is applied, so Cancel returns to it.
    this._openMoveCopy({
      opener: 'profile-move-here',
      picked: [{ kind: 'list', entity }],
      to: id,
      action: 'move',
      step: 'review',
      stay: true,
    });
  }

  /**
   * Whether Home Assistant's own Visibility editor can edit a profile's conditions here.
   *
   * The one Home Assistant element this editor names besides its three components, because no
   * selector reaches it: the `condition` selector edits an automation's conditions, which have no
   * user, screen, time or location. It is defined wherever Home Assistant's card editor is open,
   * which imports it to draw every card's Visibility tab, and has kept its name and `conditions`
   * since 2023.11. Checked rather than assumed, through Lit's own record of an element's
   * properties: a Home Assistant that renames it, or drops `conditions`, gets the YAML box instead
   * (AGENTS.md, _Editor_). So does an editor below nothing that answers for Home Assistant's
   * localizer, where the element takes no `hass`: it fails without one.
   *
   * @returns True to show it
   */
  private _conditionsEditorUsable(): boolean {
    return (
      conditionsEditorTakes('conditions') &&
      (conditionsEditorTakes('hass') || this._localizerRelay.answersFor(this))
    );
  }

  /**
   * Conditions, in Home Assistant's own Visibility editor where it is defined and declares what this
   * editor sets, else as YAML (AGENTS.md, the one exception).
   *
   * @param ctx - Schema context
   * @param of - What holds them: the key what it last sent is kept by (`_conditionsFor`), the entity
   *   it answers for there, its `data-focus` key and its name; reads its conditions as they are
   *   written now; the YAML box's one-field schema; and the entity a condition may read, where there
   *   is just one
   * @param onChange - They changed: the list, or undefined for none
   * @returns The control
   */
  private _renderConditions(
    ctx: SchemaCtx,
    of: {
      readonly key: string;
      readonly id: string;
      readonly focus: string;
      readonly label: string;
      readonly read: () => unknown;
      readonly schema: ReadonlyArray<HaFormSchema>;
      readonly entity?: string;
    },
    onChange: (next: ReadonlyArray<unknown> | undefined) => void,
  ): TemplateResult {
    const { key, id, focus, label, read, schema, entity } = of;
    const written = read();
    // Undefined where something in the list, at any depth, is not a condition: only the YAML box
    // shows that as written (`editableConditions`).
    const conditions = this._conditionsFor(key, id, written);
    // What this control last showed or sent, as an `OwnedFrame` keeps its form's: one heard late
    // writes only while that still stands, never over a choice made since.
    let baseline = written;
    const write = (next: ReadonlyArray<unknown> | undefined) => {
      if (Value.deepEqual(next, baseline)) return;
      onChange(next);
      baseline = read();
    };
    const stands = () => Value.deepEqual(read(), baseline);
    if (conditions !== undefined && this._conditionsEditorUsable()) {
      return html`<div
        class="field entity-visibility"
        data-focus=${focus}
        tabindex="-1"
        role="group"
        aria-label=${label}
        @context-request=${(event: Event) => {
          if (entity !== undefined) provideCalendar(event, entity);
        }}
      >
        ${keyed(
          id,
          html`<ha-card-conditions-editor
            data-hass="live"
            .hass=${conditionsEditorHass(this.hass)}
            .conditions=${conditions}
            @value-changed=${(event: CustomEvent) => {
              event.stopPropagation();
              // Home Assistant's editor sends the whole list, empty once the last condition
              // goes; anything else is not its change.
              const sent: unknown = (event.detail as { value?: unknown } | undefined)?.value;
              if (!Array.isArray(sent) || !stands()) return;
              this._emittedConditions.set(key, { entityId: id, conditions: sent });
              write(sent.length > 0 ? sent : undefined);
            }}
          ></ha-card-conditions-editor>`,
        )}
      </div>`;
    }
    if (this.isConnected && !conditionsEditorTakes('conditions')) awaitConditionsEditor(this);
    const { name } = schema[0];
    return this._renderPeopleField(
      ctx,
      focus,
      schema,
      written === undefined ? {} : { [name]: written },
      label,
      '',
      (value) => {
        // One condition typed alone is a list of one, as the card reads it; only an empty
        // box clears them, and a value no condition reads leaves what is written.
        if (!stands()) return;
        const typed = value[name];
        if (typed === undefined || typed === null || typed === '') return write(undefined);
        const list: unknown[] = Array.isArray(typed) ? typed : [typed];
        // Only what reads as conditions, at every depth, replaces what is written.
        if (!allConditions(list, asksSomething)) return;
        write(list.length > 0 ? list : undefined);
      },
    );
  }

  /**
   * A profile's Who Sees It (`_renderConditions`). Its conditions hold for every calendar and list
   * under it, its chip and its lane. The editor is told which calendar it edits against only where
   * the profile holds exactly one.
   *
   * @param profile - The profile
   * @param ctx - Schema context
   * @returns The section
   */
  private _renderProfileVisibility(profile: Types.Profile, ctx: SchemaCtx): TemplateResult {
    const id = profile.id;
    const label = this._string(ctx, 'profiles.who_sees_it');
    const editor = this._renderConditions(
      ctx,
      {
        key: `profile:${id}`,
        id,
        focus: 'profile-visibility',
        label,
        read: () => Profiles.headOf(this._rawConfig, id).visibility,
        schema: Subforms.PROFILE_VISIBILITY_SCHEMA,
        entity:
          profile.calendars.length + profile.lists.length === 1
            ? (profile.calendars[0] ?? profile.lists[0])
            : undefined,
      },
      (next) => this._writeProfile(id, label, { visibility: next }),
    );
    return html`<section class="page-group" data-heading="profile-visibility">
      <h3 class="heading" tabindex="-1">${label}</h3>
      <p class="hint">${this._string(ctx, 'profiles.visibility_note')}</p>
      ${editor}
    </section>`;
  }

  /**
   * One field of a profile's in a form of its own, inside the editor's own wrapper named after it,
   * as Add draws them.
   *
   * @param ctx - Schema context
   * @param key - Its `data-focus` key
   * @param schema - Its schema
   * @param data - What it shows
   * @param label - Its name
   * @param helper - The line under it
   * @param onChange - It changed: its whole data
   * @returns The wrapper and its form
   */
  private _renderPeopleField(
    ctx: SchemaCtx,
    key: string,
    schema: ReadonlyArray<HaFormSchema>,
    data: Record<string, unknown>,
    label: string | ((name: string) => string),
    helper: string | ((name: string) => string),
    onChange: (value: Record<string, unknown>) => void,
  ): TemplateResult {
    const [hass, feed] = this._feed(schema, ctx.language);
    const name = typeof label === 'string' ? label : undefined;
    return html`<div
      class="field"
      data-focus=${key}
      tabindex="-1"
      role="group"
      aria-label=${name ?? nothing}
    >
      <ha-form
        class="people-form"
        data-hass=${feed}
        .hass=${hass}
        .data=${this._intern(`${key}.data`, data)}
        .schema=${schema}
        .computeLabel=${this._keep(`${key}.label`, [ctx.language, label], () =>
          typeof label === 'string'
            ? () => label
            : (node: { readonly name: string }) => label(node.name),
        )}
        .computeHelper=${this._keep(`${key}.helper`, [ctx.language, helper], () =>
          typeof helper === 'string'
            ? () => helper
            : (node: { readonly name: string }) => helper(node.name),
        )}
        @value-changed=${(event: CustomEvent) => {
          event.stopPropagation();
          onChange((event.detail?.value ?? {}) as Record<string, unknown>);
        }}
      ></ha-form>
    </div>`;
  }

  /**
   * What a calendar's or a list's page shows first (DESIGN §8): the profile it is under, what it
   * takes from it (its avatar and color, its chip, its lane, who sees it), and Edit Anna. Moving
   * it under another profile is Move & Copy's.
   *
   * @param source - The entry, by key, or the list, by entity id
   * @param ctx - Schema context
   * @returns The facts, or nothing for one under no profile
   */
  private _renderOwnerFacts(source: OwnerSource, ctx: SchemaCtx): TemplateResult | typeof nothing {
    const config = this._config as unknown as Record<string, unknown>;
    const owner =
      source.kind === 'entry'
        ? Profiles.ownerOfEntry(
            config,
            this._entryKeysFor((this._config?.entities ?? []).length).indexOf(source.key),
          )
        : Profiles.ownerOfList(config, source.entity);
    if (owner === undefined) return nothing;
    const name = this._profileName(owner);
    return ProfilesView.fromFacts({
      avatar: this._profileAvatar(owner),
      title: this._string(ctx, 'profiles.from', { name }),
      text:
        source.kind === 'entry'
          ? this._string(ctx, 'profiles.from.calendar', { name })
          : this._string(ctx, 'profiles.from.list', { name }),
      edit: {
        label: this._string(ctx, 'profiles.edit', { name }),
        focus: 'edit-owner',
        onPress: () => this._open({ kind: 'profile', id: owner.id }, 'edit-owner'),
      },
    });
  }

  /**
   * A page's groups with the owner facts before them.
   *
   * @param source - The entry, by key, or the list, by entity id
   * @param groups - The page's groups
   * @param ctx - Schema context
   * @returns The groups, after the facts where there are any
   */
  private _withOwnerFacts(source: OwnerSource, groups: unknown, ctx: SchemaCtx): unknown {
    const facts = this._renderOwnerFacts(source, ctx);
    return facts === nothing ? groups : html`${facts} ${groups}`;
  }
  /**
   * On a fresh card, point to the calendars Home Assistant selected. A single one opens its
   * Calendar field; several move focus to the list so the user can choose which to change.
   *
   * @param ctx - Schema context
   * @returns The line, or nothing
   */
  private _renderStartedWith(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const calendars = QuickSetup.startedWith(this._rawConfig);
    const [calendar] = calendars;
    if (calendar === undefined) return nothing;
    const [key] = this._entryKeysFor(calendars.length);
    if (calendars.length > 1) {
      return html`<div class="started-with" data-started-with>
        <span>${this._string(ctx, 'calendars.started_with_multiple')}</span>
        <button
          type="button"
          class="text-button"
          data-focus="started-with"
          @click=${() => {
            // The first calendar's profile, whose page changes it (backlog item 821).
            const owner = Profiles.ownerOfEntry(this._rawConfig, 0)?.id;
            this._focusSoon([
              ...(owner === undefined ? [] : [Focus.byFocusKey(`profile-row:${owner}`)]),
              Focus.byFocusKey(`row:${key}`),
            ]);
          }}
        >
          ${this._string(ctx, 'calendars.change_multiple')}
        </button>
      </div>`;
    }
    return html`<div class="started-with" data-started-with>
      <span
        >${this._string(ctx, 'calendars.started_with', { name: this._calendarName(calendar) })}</span
      >
      <button
        type="button"
        class="text-button"
        data-focus="started-with"
        @click=${() => {
          this._open({ kind: 'entry', key }, 'started-with');
          this._focusSoon([Focus.byFocusKey('entry-calendar')]);
        }}
      >
        ${this._string(ctx, 'calendars.change')}
      </button>
    </div>`;
  }

  /**
   * The keyboard grab's line under a list, while a row of it is held: where it stands and the
   * keys (the D10 mockup), plain text whose words the queue speaks.
   *
   * @param ctx - Schema context
   * @param list - Which list
   * @returns The line, or nothing
   */
  private _renderGrabStatus(ctx: SchemaCtx, list: ReorderList): TemplateResult | typeof nothing {
    const grab = this._grabbed(list);
    return grab === undefined
      ? nothing
      : ReorderView.grabStatus(
          this._grabPosition(grab, ctx),
          this._string(ctx, 'reorder.keys'),
          this._keyCaps(ctx),
        );
  }

  /**
   * A color as swatches: Automatic, then Home Assistant's colors, each writing
   * `var(--<token>-color)`, then a swatch of the user's own, which opens the browser's color picker.
   * Automatic is drawn and named, "Automatic · Teal" (DESIGN A21, A22): every profile has a color.
   * A color equal to Automatic's checks Automatic; else a hex code a swatch draws checks that
   * swatch, and a color written in YAML that no swatch is draws as the swatch of the user's own,
   * checked (A28).
   *
   * @param ctx - Schema context
   * @param name - The radios' name
   * @param destination - The profile or wizard run holding a Custom draft
   * @param color - The color as written, else undefined for Automatic
   * @param automatic - The color Automatic stands for
   * @param onPick - A choice was made: its value, empty for Automatic
   * @returns The control
   */
  private _renderSwatches(
    ctx: SchemaCtx,
    name: string,
    destination: string,
    color: string | undefined,
    automatic: string | undefined,
    onPick: (value: string, coalesceKey?: string) => void,
  ): TemplateResult {
    const spec = Colors.PROFILE_COLOR_SPEC;
    const owner = WriteFrames.CARD_OWNER;
    const args: ColorArgs = {
      ctx,
      name: this._string(ctx, 'profiles.color'),
      owner,
      spec,
      valueField: LOOSE_COLOR_FIELD,
      data: { color },
      stored: color,
      destination,
      anchor: destination,
      focusKey: name,
      formClass: 'people-form',
      write: (write, coalesceKey) => {
        const value = write === 'reset' ? undefined : write[spec.value];
        onPick(typeof value === 'string' ? value.trim() : '', coalesceKey);
      },
    };
    const key = this._colorKey(args);
    const draftKey = this._profileColorDraftKey(destination);
    const pick = (value: string) => {
      const drafts = new Map(this._colorDrafts);
      if (drafts.delete(draftKey)) this._colorDrafts = drafts;
      onPick(value);
    };
    const haName = this._haColorName;
    // A color equal to the one Automatic gives reads as Automatic: the upgrade's and Add's write it.
    const choice = Colors.choiceOf(color === automatic ? undefined : color, spec);
    const isAutomatic = choice.kind === 'source';
    const chosen = choice.kind === 'swatch' ? choice.token : undefined;
    const own = choice.kind === 'custom' ? color : undefined;
    const ink = color === undefined ? undefined : this._profilePaint(color);
    const painted = own === undefined ? undefined : ink;
    const custom = this._colorCustom(args, draftKey, color ?? '', choice, ink, true);
    const swatches = Colors.SWATCH_TOKENS.map((token) => ({
      value: Colors.swatchValue(token),
      name: Colors.swatchName(token, ctx.language, haName),
      color: Colors.swatchValue(token),
      checked: !custom.custom.checked && chosen === token,
    }));
    const automaticName =
      automatic === undefined
        ? undefined
        : Colors.describeColor(automatic, Colors.TODO_LIST_ICON_COLOR_SPEC, ctx.language, {
            haName,
          });
    return ProfilesView.swatchChoice(
      name,
      this._string(ctx, 'profiles.color'),
      {
        label:
          automaticName === undefined
            ? this._string(ctx, 'color.automatic')
            : this._string(ctx, 'color.automatic_named', { color: automaticName }),
        color: automatic === undefined ? undefined : this._profilePaint(automatic),
        checked: !custom.custom.checked && isAutomatic,
      },
      swatches,
      {
        name:
          own === undefined
            ? this._string(ctx, 'color.custom_swatch')
            : this._string(ctx, 'color.custom_swatch_named', {
                color: Colors.describeColor(own, Colors.TODO_LIST_ICON_COLOR_SPEC, ctx.language, {
                  haName,
                }),
              }),
        ...(painted !== undefined && Colors.cssSupportsColor(painted) && { color: painted }),
        checked: own !== undefined,
        hex: this._pickerHex(painted ?? (automatic && this._profilePaint(automatic))),
        onPick: pick,
      },
      pick,
      ColorView.customColor({ ...custom, id: name }, `color:${key}`, draftKey),
    );
  }

  private _profileColorDraftKey(destination: string): string {
    return Colors.draftKey(WriteFrames.CARD_OWNER, Colors.PROFILE_COLOR_SPEC.value, destination);
  }

  /** Wizards keep their invalid color text in view rather than applying the prior choice. */
  private _invalidProfileColor(destination: string): boolean {
    return this._colorDrafts.get(this._profileColorDraftKey(destination))?.text !== undefined;
  }

  /**
   * Where the browser's color picker starts, `#rrggbb`: the color as the editor's own styles draw
   * it, theme variables and color names resolved, else as the card reads one, else the card's
   * default accent.
   *
   * @param color - The color shown
   * @returns The hex code
   */
  private _pickerHex(color: string | undefined): string {
    const fallback = Colors.hexOf(Colors.DEFAULT_ACCENT_COLOR)!;
    if (color === undefined || color === '') return fallback;
    const root = this.shadowRoot;
    if (root !== null && typeof getComputedStyle === 'function') {
      const probe = document.createElement('span');
      probe.style.color = color;
      if (probe.style.color !== '') {
        root.appendChild(probe);
        const drawn = getComputedStyle(probe).color;
        probe.remove();
        const hex = Colors.hexOf(drawn);
        if (hex !== undefined && /^rgb\(/.test(drawn)) return hex;
      }
    }
    return Colors.hexOf(color) ?? fallback;
  }

  /**
   * A profile's color as a swatch paints it: a template resolved, and `home-assistant` Home
   * Assistant's primary color, which stands for each calendar's own.
   *
   * @param color - The color as written
   * @returns The CSS color
   */
  private _profilePaint(color: string): string | undefined {
    return EntityColors.isEntityColorSentinel(color)
      ? Colors.DEFAULT_ACCENT_COLOR
      : this._calendarColor(color);
  }

  /**
   * The lists of the profile holding a list, in the order written: the lists it can move among.
   *
   * @param entity - The list
   * @returns Its profile's lists' rows, or every list's where none holds it
   */
  private _listSiblings(entity: string): ReturnType<typeof TodoList.listRows> {
    const rows = TodoList.listRows(this._todoListState());
    const config = this._config as unknown as Record<string, unknown>;
    const owner = Profiles.ownerOfList(config, entity)?.id;
    if (owner === undefined) return rows;
    return rows.filter((row) => Profiles.ownerOfList(config, row.entity)?.id === owner);
  }

  /**
   * Moves a list to a place among the lists, as one undo step, and says where it went. Focus goes
   * to its handle on the overview, else to the control that moved it.
   *
   * @param entity - The list
   * @param to - Its new place, counting from zero
   * @param focusKey - The `data-focus` key of the control that moved it
   */
  private _moveTodoList(entity: string, to: number, focusKey?: string): void {
    if (!this._config) return;
    const rows = this._listSiblings(entity);
    const from = rows.findIndex((row) => row.entity === entity);
    if (from < 0 || to < 0 || to >= rows.length || to === from) return;
    const key = rows[from].key;
    const name = this._listName(key);
    // Its place among every list, as `todo_lists` writes it: where its sibling at `to` stands.
    const target = TodoList.listRows(this._todoListState()).findIndex(
      (row) => row.entity === rows[to].entity,
    );
    const moved = this._commit(
      this._string(this._ctx, 'history.move', { name }),
      undefined,
      () =>
        this._writeYaml((raw) => {
          const next = TodoList.moveList(this._todoListState(), entity, target);
          this._todoListKeys = [...next.keys];
          return { ...raw, todo_lists: [...next.todo_lists] };
        }),
      `todo_list:${key}`,
    );
    if (!moved) return;
    this._say(
      this._string(this._ctx, 'announce.moved', { name, position: to + 1, total: rows.length }),
    );
    void this.updateComplete.then(() => {
      const root = this.renderRoot;
      const target =
        focusKey === undefined
          ? undefined
          : root.querySelector<HTMLButtonElement>(Focus.byFocusKey(focusKey));
      Focus.focusFirst(root, [
        Focus.byFocusKey(handleFocus('todo_list', entity)),
        ...(target && !target.disabled ? [Focus.byFocusKey(focusKey!)] : []),
        Focus.byFocusKey(`todo-row:${key}`),
        Focus.byFocusKey('more:page'),
      ]);
    });
  }

  /**
   * Removes a list, every entry naming it, as one undo step: the overview opens with the line
   * "Removed Chores · Undo" where its row was, focus on its Undo. The card's last list also takes
   * back what the lists brought (`todo-yaml.ts` › `removeTodoList`), `todo_lists` returning to what
   * this session saw before the first list, so the overview is the one a card without lists draws.
   *
   * @param key - The list's key
   */
  private _removeTodoList(key: number): void {
    if (!this._config) return;
    const entity = TodoList.entityOf(this._todoListEntry(key));
    if (!TodoList.isListId(entity)) return;
    const ctx = this._ctx;
    const name = this._listName(key);
    // The line stands at the row of the profile holding the list, as a calendar's does.
    const owner = Profiles.ownerOfList(this._config as unknown as Record<string, unknown>, entity);
    const at = Math.max(
      0,
      this._profileList().findIndex((profile) => profile.id === owner?.id),
    );
    const removed = this._commit(
      this._string(ctx, 'history.remove', { name }),
      undefined,
      () =>
        this._writeYaml((raw) => {
          const before = this._todoListState();
          const next = TodoYaml.removeTodoList(raw, entity, this._listsBefore);
          this._todoListKeys = TodoList.carryListKeys(
            before,
            next.todo_lists,
            this._mintTodoListKey,
          );
          return next;
        }),
      `todo_list:${key}`,
    );
    if (!removed) return;
    this._openStrip = undefined;
    if (this._nav.route.kind !== 'overview') this._nav = Navigation.OVERVIEW;
    if (Filter.hasQuery(this._filter)) this._filter = { ...this._filter, query: '' };
    this._jump = this._resultsLeft = undefined;
    this._showStatus(
      { kind: 'todo_list', text: this._string(ctx, 'status.removed', { name }), at },
      this._string(ctx, 'announce.removed', { name }),
    );
  }

  /**
   * What `todo_lists` holds that the card reads otherwise than written, named under the block and
   * never rewritten (spec §18.6): a list named twice, whose first entry the card reads, and an entry
   * naming no list. A value that is no list leaves the card without lists, so it is said under
   * Calendars instead ({@link _renderListNotices}).
   *
   * @param ctx - Schema context
   * @returns The lines, or nothing
   */
  private _renderListProblems(ctx: SchemaCtx): unknown {
    const problems = TodoList.entryProblems(this._rawConfig.todo_lists);
    const hass = this.hass ?? undefined;
    const lines: TemplateResult[] = problems.repeated.map((entity) =>
      CalendarView.hintLine(
        this._string(ctx, 'hint.todo_list_repeated', {
          name: TodoList.listName(entity, hass),
        }),
        true,
        [],
        `repeated:${entity}`,
      ),
    );
    if (problems.invalid > 0) {
      lines.push(
        CalendarView.hintLine(
          this._string(ctx, 'hint.todo_list_invalid', { count: problems.invalid }),
          true,
          [],
          'invalid',
        ),
      );
    }
    return lines.length === 0 ? nothing : lines;
  }

  /**
   * On a card without a valid list, what keeps it from having one, under the Calendars block (spec
   * §18.6): a `todo_lists` that is no list at all, and a list listed among the calendars, with Move
   * to To-do Lists, which gives the card its first list. Nothing where there is neither, so a card
   * that writes no lists draws exactly what it always did. Entries naming no list are left to the
   * To-do Lists block: a card whose `todo_lists` holds only those draws what a card without lists
   * draws (spec §21, `tests/todo-zero-impact.test.ts`).
   *
   * @param ctx - Schema context
   * @returns The lines, or `undefined` where there are none
   */
  private _renderListNotices(ctx: SchemaCtx): TemplateResult[] | undefined {
    const lines = this._amongCalendarsHints(ctx);
    if (TodoList.entryProblems(this._rawConfig.todo_lists).notList) {
      lines.unshift(
        CalendarView.hintLine(this._string(ctx, 'hint.todo_list_not_list'), true, [], 'not-list'),
      );
    }
    return lines.length === 0 ? undefined : lines;
  }

  /**
   * The hints under the To-do Lists block (spec §18.6): To-dos missing from the switcher, with Add
   * To-dos to Switcher; Home Assistant too old to change or show lists; and a list listed among the
   * calendars, with Move to To-do Lists.
   *
   * @param ctx - Schema context
   * @returns The hints, or nothing
   */
  private _renderListHints(ctx: SchemaCtx): unknown {
    const hints: unknown[] = [this._renderSwitcherHint(ctx, 'overview')];
    const floor = TodoList.versionFloor(this.hass ?? undefined);
    if (floor !== undefined) {
      hints.push(
        CalendarView.hintLine(
          floor === 'hidden'
            ? this._string(ctx, 'hint.todos_hidden_version')
            : this._string(ctx, 'hint.todos_read_only_version'),
          true,
          [],
          'version',
        ),
      );
    }
    hints.push(...this._amongCalendarsHints(ctx));
    return hints;
  }

  /**
   * A hint for each to-do list listed among the calendars, where the card cannot read it, with
   * Move to To-do Lists.
   *
   * @param ctx - Schema context
   * @returns The hints, none where no list is listed there
   */
  private _amongCalendarsHints(ctx: SchemaCtx): TemplateResult[] {
    return TodoList.listsAmongCalendars(this._config!).map((entity) => {
      const name = TodoList.listName(entity, this.hass ?? undefined);
      return CalendarView.hintLine(
        this._string(ctx, 'hint.todo_list_among_calendars', { name }),
        true,
        [
          {
            label: this._string(ctx, 'hint.move_to_todo_lists'),
            name: this._string(ctx, 'hint.move_to_todo_lists_named', { name }),
            focus: `move-to-lists:${entity}`,
            onPress: () =>
              this._hintAction(
                `move-to-lists:${entity}`,
                () => this._moveToLists(entity),
                () => {
                  const key = TodoList.listRows(this._todoListState()).find(
                    (row) => row.entity === entity,
                  )?.key;
                  return [
                    ...(key === undefined ? [] : [Focus.byFocusKey(`todo-row:${key}`)]),
                    '[data-heading="calendars"] .profiles-head .heading',
                  ];
                },
              ),
          },
        ],
        `among-calendars:${entity}`,
      );
    });
  }

  /**
   * The hint saying the To-dos view is not reachable, because the switcher's list leaves To-dos out
   * (spec §8.4, §18.6), with Add To-dos to Switcher, which appends it in one undo step. Drawn under
   * the To-do Lists block and on the To-dos page, and only while the view is not reachable. Under
   * `todos.view_in: full_size` the card leaves it out by choice, and the hint is the full-size
   * card's instead (`_renderFullSizeOnlyHint`).
   *
   * @param ctx - Schema context
   * @param where - Where it is drawn, which names its button's focus key
   * @returns The hint, or nothing
   */
  private _renderSwitcherHint(ctx: SchemaCtx, where: 'overview' | 'page'): unknown {
    const setup = Todos.todoSetupOf(this._config!, this._rawConfig);
    if (setup.kind !== 'mixed') return nothing;
    if (viewFullSizeOnly(this._config!)) return this._renderFullSizeOnlyHint(ctx, where);
    if (setup.reachable) return nothing;
    return CalendarView.hintLine(
      this._string(ctx, 'hint.todos_not_in_switcher'),
      false,
      [
        {
          label: this._string(ctx, 'hint.add_todos_to_switcher'),
          focus: `add-todos-to-switcher:${where}`,
          onPress: () => {
            const list = Todos.todoSetupOf(this._config!, this._rawConfig).rawSwitcher;
            if (list === undefined) return;
            this._hintAction(
              `add-todos-to-switcher:${where}`,
              () =>
                this._commit(this._string(ctx, 'hint.add_todos_to_switcher'), undefined, () =>
                  this._writeYaml((raw) =>
                    TodoYaml.withSwitcher(raw, { list: [...list, 'todos'] }),
                  ),
                ),
              () => this._hintPlace(where),
            );
            this._say(this._string(ctx, 'hint.todos_added_to_switcher'));
          },
        },
      ],
      'not-in-switcher',
    );
  }

  /**
   * Where focus goes after a switcher hint's button took the hint away: the To-do Lists heading
   * on the overview, the page's title on the To-dos page.
   *
   * @param where - Where the hint was drawn
   * @returns The selectors, best first
   */
  private _hintPlace(where: 'overview' | 'page'): ReadonlyArray<string> {
    return where === 'overview'
      ? ['[data-heading="calendars"] .profiles-head .heading']
      : ['.page-title'];
  }

  /**
   * Under `todos.view_in: full_size`, the hint saying the To-dos view is offered nowhere after all
   * (backlog item 608): nothing on the card opens it full size, with the settings that would.
   *
   * @param ctx - Schema context
   * @param where - Where it is drawn, which names its buttons' focus keys
   * @returns The hint, or nothing
   */
  private _renderFullSizeOnlyHint(ctx: SchemaCtx, where: 'overview' | 'page'): unknown {
    const config = this._config!;
    if (!QuickSetup.opensFullSize(this._rawConfig)) {
      // The settings that open it: the card's tap, and the toolbar's button while it is shown.
      const openers: ReadonlyArray<readonly [FieldId, string, PageId]> = [
        ['actions:tap_action', 'card_tap_action', 'taps_refresh'],
        ...(Config.resolveToolbar(config).show
          ? [['card:toolbar.overlay', 'toolbar.overlay', 'card_header'] as const]
          : []),
      ];
      return CalendarView.hintLine(
        this._string(ctx, 'hint.todos_full_size_unopened'),
        false,
        openers.map(([id, key, page]) => {
          const label = this._string(ctx, key);
          const focus = `full-size-opener:${id}:${where}`;
          return {
            label,
            focus,
            onPress: () =>
              this._openResult({ target: { kind: 'field', id, page }, label }, focus, false),
          };
        }),
        'full-size-unopened',
      );
    }
    // Offered On reads Full Size Only just where the full-size switcher offers To-do, so with
    // something opening it there is nothing left to say.
    return nothing;
  }

  /**
   * Moves a `todo.*` id listed among the calendars to To-do Lists, as one undo step: its calendar
   * entries leave `entities`, and the list joins `todo_lists`, the first one with the switcher's
   * To-dos as Add To-do List brings it.
   *
   * @param entity - The list
   */
  private _moveToLists(entity: string): void {
    if (!this._config) return;
    const ctx = this._ctx;
    const name = TodoList.listName(entity, this.hass ?? undefined);
    this._commit(this._string(ctx, 'history.move', { name }), undefined, () =>
      this._writeYaml((raw) => {
        const before = this._todoListState();
        const first = TodoList.listRows(before).length === 0;
        const moved = TodoList.moveToLists(raw, entity);
        const added = first ? TodoYaml.addTodoList(raw, entity) : undefined;
        if (added?.before !== undefined) this._listsBefore = added.before;
        // The list stays with the profile its calendar entry stood under.
        const owner = Profiles.ownerOf(
          (Array.isArray(raw.entities) ? raw.entities : []).find(
            (entry) => Synthetic.entityIdOf(entry) === entity,
          ),
        );
        const lists = added === undefined ? moved.todo_lists : added.raw.todo_lists;
        const next = {
          ...(added?.raw ?? raw),
          entities: moved.entities,
          todo_lists:
            owner === undefined || !Array.isArray(lists)
              ? lists
              : lists.map((item: unknown) =>
                  TodoList.entityOf(item) === entity && Profiles.ownerOf(item) === undefined
                    ? {
                        ...(typeof item === 'string' ? { entity: item } : (item as object)),
                        [Profiles.OWNER]: owner,
                      }
                    : item,
                ),
        };
        const entities = this._config!.entities ?? [];
        const entryKeys = this._entryKeysFor(entities.length);
        this._entryKeys = entryKeys.filter(
          (_, at) => Synthetic.entityIdOf(entities[at]) !== entity,
        );
        this._todoListKeys = TodoList.carryListKeys(before, next.todo_lists, this._mintTodoListKey);
        return next;
      }),
    );
    this._say(this._string(ctx, 'hint.moved_to_todo_lists', { name }));
  }

  /**
   * Moves a calendar, with all its entries, to a place among the calendars, as one undo step, and
   * says where it went. Focus goes to its handle on the overview; on an entry page it stays on the
   * control that moved it, else on the page's menu.
   *
   * @param entityId - The calendar
   * @param to - Its new place, counting from zero
   * @param focusKey - The `data-focus` key of the control that moved it
   * @param owner - The profile it moves within
   */
  private _moveCalendar(
    entityId: string,
    to: number,
    focusKey?: string,
    owner: string | undefined = this._calendarOwner(entityId),
  ): void {
    if (!this._config) return;
    const calendars = this._calendarSiblings(entityId, owner);
    const from = calendars.findIndex((calendar) => calendar.entityId === entityId);
    if (from < 0 || to < 0 || to >= calendars.length || to === from) return;
    const name = this._calendarName(entityId);
    const first = calendars[from].rows[0].key;
    const moved = this._commit(
      this._string(this._ctx, 'history.move', { name }),
      undefined,
      () => {
        if (!this._prepareForWrite()) return;
        this._writeWithin(owner, (mine) => CalendarList.moveCalendar(mine, entityId, to));
      },
      `entry:${first}`,
    );
    if (!moved) return;
    this._say(
      this._string(this._ctx, 'announce.moved', {
        name,
        position: to + 1,
        total: calendars.length,
      }),
    );
    void this.updateComplete.then(() => {
      const root = this.renderRoot;
      const target =
        focusKey === undefined
          ? undefined
          : root.querySelector<HTMLButtonElement>(Focus.byFocusKey(focusKey));
      // On the overview, the moved calendar's handle (ia-final §9), except that the strip's move
      // to the top, which turns its Move Up off, focuses the row itself where the calendar is one;
      // on an entry page, which has no handle, the control that moved it, else its menu.
      const topped =
        to === 0 && focusKey?.startsWith('strip:') && calendars[from].rows.length === 1;
      Focus.focusFirst(root, [
        ...(topped ? [Focus.byFocusKey(`row:${first}`)] : []),
        Focus.byFocusKey(`handle:${entityId}`),
        ...(target && !target.disabled ? [Focus.byFocusKey(focusKey!)] : []),
        Focus.byFocusKey(`row:${first}`),
        Focus.byFocusKey('more:page'),
      ]);
    });
  }

  /**
   * Copies one entry's settings, for pasting into another, in this dialog or another.
   *
   * @param key - The entry's key
   */
  private _copyEntry(key: number): void {
    const entry = this._entryOf(key);
    if (entry === undefined) return;
    Entities.copySettings(entry, this._entryName(key));
    this.requestUpdate();
  }

  /**
   * Pastes the copied settings into one entry, as one undo step.
   *
   * @param key - The entry's key
   */
  private _pasteEntry(key: number): void {
    if (!this._config) return;
    const name = this._entryName(key);
    const pasted = this._commit(
      this._string(this._ctx, 'history.paste', { name }),
      undefined,
      () => {
        if (!this._prepareForWrite()) return;
        const index = this._entryKeysFor(this._config!.entities?.length ?? 0).indexOf(key);
        if (index < 0) return;
        this._config = {
          ...this._config!,
          entities: Entities.pasteSettings(this._config!.entities ?? [], index),
        };
        // The rules are other rules now, whatever their number.
        this._ruleKeys.delete(key);
        this._report(this._config);
      },
      `entry:${key}`,
    );
    if (pasted) this._say(this._string(this._ctx, 'announce.pasted', { name }));
  }

  /**
   * Lists an entry a second time, with the same settings, right after it, as one undo step, and
   * opens the copy's page with the warning that both show the same events for now. On an entry's
   * page the copy's page takes its place, so Back still returns to the overview.
   *
   * @param key - The entry's key
   */
  private _duplicateEntry(key: number): void {
    if (!this._config) return;
    const name = this._entryName(key);
    const copy = this._mintEntryKey();
    const done = this._commit(
      this._string(this._ctx, 'history.duplicate', { name }),
      undefined,
      () => {
        if (!this._prepareForWrite()) return;
        this._writeWithin(this._entryOwner(key), (mine) => {
          const index = mine.keys.indexOf(key);
          return index < 0 ? undefined : CalendarList.duplicateEntry(mine, index, copy);
        });
      },
      `entry:${copy}`,
    );
    if (!done) return;
    const ctx = this._ctx;
    this._openStrip = undefined;
    this._entryNotice = { key: copy, ...this._duplicateNotice(ctx) };
    this._say(this._string(ctx, 'entry.duplicated', { name }));
    this._open(
      { kind: 'entry', key: copy },
      `row:${key}`,
      this._nav.route.kind === 'entry' ? 'replace' : 'push',
    );
  }

  /**
   * What a fresh duplicate's page says about its events: each shows twice for now, except in the
   * layouts that filter duplicates, where the second entry adds none (`events.ts` ›
   * `deduplicateEvents`). Only the layouts the card can show are counted.
   *
   * @param ctx - Schema context
   * @returns The line, and whether it warns
   */
  private _duplicateNotice(ctx: SchemaCtx): { text: string; warning: boolean } {
    const config = LayoutLines.drawn(this._config!);
    const twice = ViewConfig.reachableViews(config).filter(
      (view) => !ViewConfig.resolveViewOption(config, 'filter_duplicates', view),
    );
    if (twice.length === 0) {
      return { text: this._string(ctx, 'entry.duplicate_filtered'), warning: false };
    }
    if (twice.length === ViewConfig.reachableViews(config).length) {
      return { text: this._string(ctx, 'entry.duplicate_warning'), warning: true };
    }
    const layouts = EditorLocalize.formatList(
      ctx.language,
      twice.map((view) => this._layoutTitle(view, ctx)),
      'conjunction',
    );
    return { text: this._string(ctx, 'entry.duplicate_warning_in', { layouts }), warning: true };
  }

  /**
   * The calendars of a profile, each with its entries, in the order written: the calendars one of
   * them can move among. A calendar two profiles hold is one of each profile's.
   *
   * @param entityId - The calendar
   * @param owner - The profile, by default the one holding the calendar's first entry
   * @returns Its profile's calendars, or every calendar where none holds it
   */
  private _calendarSiblings(
    entityId: string,
    owner: string | undefined = this._calendarOwner(entityId),
  ): ReadonlyArray<CalendarList.CalendarGroup> {
    const state = this._listState();
    if (owner === undefined) return CalendarList.groups(state);
    const at = state.entities.flatMap((entry, index) =>
      Profiles.ownerOf(entry) === owner ? [index] : [],
    );
    return CalendarList.groups({
      entities: at.map((index) => state.entities[index]),
      keys: at.map((index) => state.keys[index]),
    });
  }

  /**
   * The profile holding a calendar's first entry, where no entry names the profile meant.
   *
   * @param entityId - The calendar
   * @returns The profile's id
   */
  private _calendarOwner(entityId: string): string | undefined {
    const entities = this._config?.entities ?? [];
    return Profiles.ownerOf(entities.find((entry) => Synthetic.entityIdOf(entry) === entityId));
  }

  /**
   * Where the profile holding a calendar stands among the profiles drawn, for the line the
   * calendar's removal leaves.
   *
   * @param entityId - The calendar
   * @returns Its place, counting from zero
   */
  private _calendarPlace(entityId: string): number {
    // The overview lists profiles, so the line stands at the row of the profile holding it.
    const config = this._config as unknown as Record<string, unknown>;
    const entities = Array.isArray(config.entities) ? config.entities : [];
    const index = entities.findIndex((entry) => Synthetic.entityIdOf(entry) === entityId);
    const owner = index < 0 ? undefined : Profiles.ownerOfEntry(config, index);
    return Math.max(
      0,
      this._profileList().findIndex((profile) => profile.id === owner?.id),
    );
  }

  /**
   * Leaves the overview showing the line a removal left, with focus on its Undo.
   *
   * @param text - The line
   * @param at - The removed calendar's place
   * @param said - What a screen reader hears
   */
  private _afterRemove(text: string, at: number, said: string): void {
    this._openStrip = undefined;
    if (this._nav.route.kind !== 'overview') this._nav = Navigation.OVERVIEW;
    // The line stands in the list, which a search would replace with its results: an entry
    // removed from a page a result opened leaves the search, as Back to the overview does.
    if (Filter.hasQuery(this._filter)) this._filter = { ...this._filter, query: '' };
    this._jump = this._resultsLeft = undefined;
    this._showStatus({ kind: 'entry', text, at }, said);
  }

  /**
   * Removes one entry, its key with it, as one undo step: the overview opens with the line
   * "Removed Ben · Undo" where its row was, focus on its Undo. No confirmation; Undo covers it.
   *
   * @param key - The entry's key
   */
  private _removeEntry(key: number): void {
    if (!this._config) return;
    const entry = this._entryOf(key);
    if (entry === undefined) return;
    const ctx = this._ctx;
    const name = this._entryName(key);
    const at = this._calendarPlace(Synthetic.entityIdOf(entry));
    const removed = this._commit(
      this._string(ctx, 'history.remove', { name }),
      undefined,
      () => {
        if (!this._prepareForWrite()) return;
        // A calendar's name is the card's, read from its first entry that writes one: where the
        // profile kept no entry of it to take the name, the first left anywhere takes it.
        const entityId = Synthetic.entityIdOf(entry);
        const named = Entities.asEntityConfig(entry).name;
        this._writeWithin(
          this._entryOwner(key),
          (mine) => {
            const index = mine.keys.indexOf(key);
            return index < 0 ? undefined : CalendarList.removeEntry(mine, index);
          },
          (next) => {
            const same = (each: unknown) => Synthetic.entityIdOf(each as never) === entityId;
            if (
              named === undefined ||
              next.entities.some((each) => same(each) && Entities.asEntityConfig(each).name)
            ) {
              return next;
            }
            const heir = next.entities.findIndex(same);
            if (heir < 0) return next;
            const entities = [...next.entities];
            const taken = entities[heir];
            entities[heir] = {
              ...(typeof taken === 'string' ? { entity: taken } : taken),
              name: named,
            };
            return { ...next, entities };
          },
        );
      },
      `entry:${key}`,
    );
    if (!removed) return;
    this._afterRemove(
      this._string(ctx, 'status.removed', { name }),
      at,
      this._string(ctx, 'announce.removed', { name }),
    );
  }

  /**
   * Points an entry at another calendar, as one undo step: it keeps its own settings, joins the
   * end of that calendar's entries, and takes the calendar's shared name and calendar filter
   * setting where the calendar already has entries. A line on its page says which.
   *
   * @param key - The entry's key
   * @param entityId - The calendar it reads from now on
   */
  private _repoint(key: number, entityId: string): void {
    const entry = this._entryOf(key);
    if (!this._config || entry === undefined || Synthetic.entityIdOf(entry) === entityId) return;
    const ctx = this._ctx;
    const name = this._calendarName(Synthetic.entityIdOf(entry));
    const calendar = this._calendarName(entityId);
    const owner = this._entryOwner(key);
    const held = HeldBack.heldBack(this._rawConfig, entityId);
    const wider =
      owner === undefined
        ? undefined
        : this._secondPlace(ctx, entityId, {
            id: owner,
            name: this._nameBefore(this._rawConfig, this._rawConfig, owner),
          }).wider;
    let adopted = false;
    const done = this._commit(
      this._string(ctx, 'history.change_for', {
        setting: this._string(ctx, 'entry.calendar'),
        name,
      }),
      undefined,
      () => {
        if (!this._prepareForWrite()) return;
        this._writeWithin(owner, (mine) => {
          const index = mine.keys.indexOf(key);
          if (index < 0) return undefined;
          const { state, adopted: isAdopted } = CalendarList.repointEntry(mine, index, entityId);
          adopted = isAdopted;
          if (held === undefined) return state;
          const entities = state.entities.map((each, at) =>
            state.keys[at] === key
              ? (HeldBack.heldTo(each, held) as unknown as Types.EntityConfig)
              : each,
          );
          return { ...state, entities };
        });
      },
      `entry:${key}`,
    );
    if (!done) return;
    // The name it took, which its profile's other entries give the calendar, rather than one
    // another profile gives it; Home Assistant's where they give none.
    const taken = adopted
      ? Entities.asEntityConfig(this._entryOf(key) ?? entityId).name
      : undefined;
    const named = typeof taken === 'string' && taken.trim() !== '';
    const reads = named
      ? taken
      : adopted
        ? Entities.entityDisplayName(entityId, this.hass)
        : calendar;
    const said = interpolate(
      adopted ? this._string(ctx, 'entry.repointed_adopted') : this._string(ctx, 'entry.repointed'),
      {
        name,
        calendar:
          held === undefined
            ? reads
            : this._likeName(
                ctx,
                reads,
                held,
                this._nameBefore(this._rawConfig, this._rawConfig, held.from),
              ),
      },
    );
    const text = wider === undefined ? said : `${said} ${wider}`;
    this._entryNotice = { key, text, warning: false };
    this._say(text);
  }

  /**
   * An entry page's Calendar sent a change: a calendar other than the entry's re-points it.
   *
   * @param key - The entry's key
   * @param event - The picker's `value-changed`
   */
  private _entryCalendarChanged(key: number, event: CustomEvent): void {
    event.stopPropagation();
    const value = (event.detail?.value as { calendar?: unknown } | undefined)?.calendar;
    if (typeof value === 'string' && value !== '') this._repoint(key, value);
    else this.requestUpdate();
  }

  /**
   * Goes to another entry's page from Previous or Next Calendar, in place of this one, and says
   * so.
   *
   * @param key - The entry to show
   */
  private _showEntry(key: number): void {
    const from: Navigation.TrailEntry = {
      route: this._nav.route,
      scrollTop: Focus.scrollPosition(this),
    };
    this._closeDisclosures();
    this._nav = Navigation.go(this._nav, { kind: 'entry', key }, from, 'replace', this._routeOwner);
    this._say(this._string(this._ctx, 'entry.showing', { name: this._entryName(key) }));
    void this._afterMove();
  }

  /**
   * One field of an entry's page in a form of its own, inside the editor's own wrapper named
   * after it, as a card field is drawn (`_renderField`). Its frame names the entry by key, so a
   * change it sends late still reaches this entry, wherever the list has moved it.
   *
   * @param field - The field, as the entry's index lifted it
   * @param key - The entry's key
   * @param data - The entry's form data
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The wrapper and its form
   */
  private _renderEntryField(
    field: IndexedField,
    key: number,
    data: Record<string, unknown>,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const spec = this._entryColors(ctx).specs.get(field.id);
    if (spec !== undefined) {
      // A mode's value is drawn inside its mode's control where the page draws both, as an
      // entry's page always draws its accent's mode; drawn alone (Stored Settings' Edit),
      // the value is the control.
      if (show !== undefined && spec.mode !== undefined && field.id === spec.value) {
        return html``;
      }
      return this._jumpedEntryField(
        ctx,
        key,
        field,
        html`<div
          class="field color-field"
          data-field=${field.id}
          tabindex="-1"
          role="group"
          aria-label=${groupName(fieldLabel(field, ctx.language), show)}
          aria-describedby=${describedBy(show)}
        >
          ${this._renderEntryColor(key, field.id, ctx, show?.words, show?.describedBy === undefined)}
          ${show?.line ?? nothing}
        </div>`,
      );
    }
    const slot = `entry.${key}.${field.id}`;
    const words = this._renderWords(
      { kind: 'entry', key },
      field,
      data,
      ctx,
      slot,
      show,
      this._calendarName(Synthetic.entityIdOf(this._entryOf(key) ?? '')),
    );
    if (words !== undefined) return this._jumpedEntryField(ctx, key, field, words);
    const name = parseFieldId(field.id).name;
    const text = this._fieldText(
      slot,
      field,
      ctx,
      show?.words,
      // Behind the setting's ⓘ where its head draws one; else only for the value it explains.
      show?.describedBy === undefined && Entities.showsHelper(name, data),
      show?.head !== undefined,
    );
    const schema = this._intern(slot, this._yamlSchema(field, data, ctx));
    // The field's own projection of the entry's data, as a card field gets, so a write to one
    // field hands no other form a new object.
    const own = this._intern(`${slot}.data`, Routing.formDataFor(data, schema));
    const [hass, feed] = this._feed(schema, ctx.language);
    const workspace = ctx.workspace ?? ctx.view;
    const frame: WriteFrames.OwnedFrame = {
      owner: { kind: 'entry', key },
      workspace,
      schema,
      data: own,
    };
    const wrapper = html`<div
      class="field"
      data-field=${field.id}
      tabindex="-1"
      role="group"
      aria-label=${groupName(fieldLabel(field, ctx.language), show)}
      aria-describedby=${describedBy(show)}
    >
      ${keyed(
        workspace,
        html`<ha-form
          class="entity-form"
          data-hass=${feed}
          .hass=${hass}
          .error=${this._patternError(slot, field, own, ctx, data.filter_match)}
          .data=${own}
          .schema=${schema}
          .computeLabel=${text.label}
          .computeHelper=${text.helper}
          .localizeValue=${this._localizeValue}
          @value-changed=${(event: CustomEvent) =>
            this._valueChanged(
              frame,
              event,
              field.labelPath,
              `field:${field.id}`,
              this._calendarName(Synthetic.entityIdOf(this._entryOf(key) ?? '')),
            )}
        ></ha-form>`,
      )}
      ${this._wordToggle({ kind: 'entry', key }, field, own, ctx)} ${show?.line ?? nothing}
    </div>`;
    return this._jumpedEntryField(ctx, key, field, wrapper);
  }

  /**
   * An entry page's field, inside the group a search result opened it with where it is that one:
   * Return to Results above it, highlighted while lit.
   *
   * @param ctx - Schema context
   * @param key - The entry's key
   * @param field - The field
   * @param wrapper - The field as drawn
   * @returns The field, inside the group where a result opened it
   */
  private _jumpedEntryField(
    ctx: SchemaCtx,
    key: number,
    field: IndexedField,
    wrapper: TemplateResult,
  ): TemplateResult {
    return this._jumpsTo('entry-field', key) && this._jump!.target.id === field.id
      ? this._jumpTo(ctx, wrapper)
      : wrapper;
  }

  /** Home Assistant's error for a title that is a template it cannot render, while there is one. */
  @state() private _titleError?: string;
  private readonly _colorTemplates = new TemplateValues.TemplateValues(() => this.requestUpdate());
  private _drawnColorTemplates = new Set<string>();

  /** The title template, rendered by Home Assistant only for what it says is wrong with it. */

  private _titleCheck = new Templates.TemplateSubscription({
    onResult: () => {
      this._titleError = undefined;
    },
    onError: (error) => {
      this._titleError = error;
    },
  });

  /**
   * Home Assistant's own error message under the Title field, as it renders the template typed
   * there, through `ha-form`'s error map.
   *
   * @param slot - The form's slot, where the map is kept
   * @param field - The field
   * @returns The map; undefined for any other field, or a title that renders
   */
  private _titleTemplateError(
    slot: string,
    field: IndexedField,
  ): Record<string, string> | undefined {
    const error = this._titleError;
    if (field.id !== 'card:title' || error === undefined) return undefined;
    if (!Templates.isTemplate(this._config?.title)) return undefined;
    return this._templateError(slot, field, error);
  }

  /** Home Assistant's error for the template currently written in this field. */
  private _templateError(
    slot: string,
    field: IndexedField,
    error: string | undefined,
  ): Record<string, string> | undefined {
    return error === undefined
      ? undefined
      : this._intern(`${slot}.template`, { [field.node.name]: error });
  }

  /**
   * The line under a size held rather than written because the card cannot use it, `50%` for a
   * height (`routing.ts` › `applyWorkspaceChange`): it says the stored size stays, so text that
   * reads as set is not taken for saved. Drawn through `ha-form`'s own error map.
   *
   * @param slot - The form's slot, where the map is kept
   * @param field - The field
   * @param workspace - The scope it is drawn in
   * @param ctx - Schema context
   * @returns The map; undefined where nothing is held, or what is held is a size still typed
   */
  private _heldError(
    slot: string,
    field: IndexedField,
    workspace: Workspace.EditorWorkspace,
    ctx: SchemaCtx,
  ): Record<string, string> | undefined {
    const name = field.node.name;
    const { config, pending } = this._seen(ctx.edited);
    const held = pending[Routing.pendingKey(name, workspace, field.dataPath)];
    const writes = Synthetic.configKeysForField(name);
    if (typeof held !== 'string' || held.trim() === '' || writes.length !== 1) return undefined;
    if (!foldsWhileTyped(optionPath(field.dataPath, writes[0]), held)) return undefined;
    const stored = Routing.atPath(this._formDataFor(config, workspace, {}), field.dataPath, name);
    const message = Synthetic.isSet(stored)
      ? this._string(ctx, 'value.size_held', { value: String(stored) })
      : this._string(ctx, 'value.size_held_unset');
    return this._intern(`${slot}.held`, { [name]: message });
  }

  /**
   * The line under a word list the card cannot read: Blocklist and Allowlist, built
   * as the card builds them in the entry's Match Words, and Countries To Remove, which the card
   * wraps (`formatLocation`). Drawn through `ha-form`'s own error map, above the field.
   *
   * @param slot - The form's slot, where the map is kept
   * @param field - The field
   * @param data - Its form's data
   * @param ctx - Schema context
   * @param match - The entry's `filter_match`, for its two lists
   * @returns The map; undefined where the pattern reads, or the field is no word list
   */
  private _patternError(
    slot: string,
    field: IndexedField,
    data: Readonly<Record<string, unknown>>,
    ctx: SchemaCtx,
    match?: unknown,
  ): Record<string, string> | undefined {
    const name = field.node.name;
    const wrapped = field.id === 'events:location_country_pattern';
    if (!wrapped && field.id !== 'calendar:blocklist' && field.id !== 'calendar:allowlist') {
      return undefined;
    }
    const value = data[name];
    if (typeof value !== 'string' || value === '') return undefined;
    if (WordLists.compiles(wrapped ? `(${value})\\s*$` : value, wrapped ? undefined : match)) {
      return undefined;
    }
    return this._intern(`${slot}.error`, { [name]: this._string(ctx, 'word_list.invalid') });
  }

  /**
   * Opens Split This Calendar on an entry's page, from the row under Which Events or from the
   * page's ⋮: All-Day vs. With a Time chosen unless it is refused, part 1 in the entry's color and
   * part 2 in the first swatch no calendar uses (`colors.ts` › `freeSwatch`).
   *
   * @param key - The entry's key
   */
  private _openSplit(key: number): void {
    const entry = this._entryOf(key);
    if (!this._config || entry === undefined) return;
    this._openStrip = undefined;
    this._splitDone = undefined;
    if (this._split?.key !== key) {
      const own = Entities.asEntityConfig(entry);
      const refused = Split.refusals(entry, this._config);
      const free = Colors.freeSwatch(this._config.entities ?? [], this._config);
      const second = structuredClone(own);
      if (free === undefined) delete second.accent_color;
      else second.accent_color = free;
      this._split = {
        opening: structuredClone(this._rawConfig),
        key,
        newKey: this._mintEntryKey(),
        step: 0,
        how:
          refused.type === undefined
            ? 'type'
            : refused.words === undefined && refused.pattern === undefined
              ? 'words'
              : undefined,
        field: refused.field ?? 'title',
        match: refused.match ?? 'anywhere',
        terms: [''],
        parts: [structuredClone(own), second],
        original: structuredClone(entry),
        free,
      };
    }
    this._focusSplit();
  }

  /** Puts focus on the task's step title once it renders, the task scrolled into view. */
  private _focusSplit(): void {
    void this.updateComplete.then(() => {
      const title = Focus.focusFirst(this.renderRoot, ['.split-title']);
      title?.closest('.split-task')?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  /**
   * Closes Split This Calendar. Its preview goes as the editor next draws (`_syncPreview`), or as it
   * leaves: Home Assistant and the editor still hold the entry as it was.
   *
   * @param focus - Whether focus returns to the row that opens it
   */
  private _cancelSplit(focus: boolean): void {
    if (this._split === undefined) return;
    this._split = undefined;
    if (focus) {
      this._focusSoon([Focus.byFocusKey('split-row'), '.page-title']);
    }
  }

  /**
   * The split as it would be written now.
   *
   * @param session - The run
   * @returns How, and the two parts
   */
  private _splitPair(
    session: SplitSession,
  ): readonly [Types.EntityConfig, Types.EntityConfig] | undefined {
    if (session.how === undefined) return undefined;
    const how: Split.SplitHow =
      session.how === 'type'
        ? { kind: 'type' }
        : { kind: 'words', terms: session.terms, field: session.field, match: session.match };
    return Split.splitEntry(session.original, how, session.parts);
  }

  /**
   * Changes the run and, from Colors on, shows both parts on the card: a preview rebuilt from the
   * configuration it opened on. Back to How shows the entry as it was.
   *
   * @param patch - What changed
   */
  private _splitChange(patch: Partial<SplitSession>): void {
    const current = this._split;
    if (current === undefined) return;
    const session: SplitSession = { ...current, ...patch };
    const pair = this._splitPair(session);
    const entities = (session.opening.entities ?? []) as Array<string | Types.EntityConfig>;
    const keys = this._entryKeysFor(entities.length);
    const index = keys.indexOf(session.key);
    const preview =
      session.step === 0 || pair === undefined || index < 0
        ? structuredClone(session.opening)
        : {
            ...structuredClone(session.opening),
            // As Apply writes it: within the entry's profile, which keeps the order an echo reads.
            entities: (() => {
              const all = { entities, keys };
              const split = (mine: CalendarList.ListState) => {
                const at = mine.keys.indexOf(session.key);
                return at < 0 ? undefined : Split.splitInList(mine, at, pair, session.newKey);
              };
              const owner = Profiles.ownerOf(entities[index]);
              return (
                (owner === undefined ? split(all) : Profiles.withinProfile(all, owner, split)) ??
                all
              ).entities;
            })(),
          };
    this._split = Preview.withPreview(session, preview as Record<string, unknown>);
  }

  /**
   * Moves the task to another step, reading the calendar's events as Review opens.
   *
   * @param step - The step to show
   */
  private _splitGo(step: number): void {
    const session = this._split;
    if (session === undefined) return;
    const read = step === 2 && session.events === undefined && session.reading === undefined;
    this._splitChange({ step });
    this._focusSplit();
    if (read) this._splitRead();
  }

  /** The review's window for the configuration and zone the editor holds now. */
  private _splitWindow(): SplitReview.ReviewWindow {
    return SplitReview.reviewWindow(
      this._config!,
      Routing.switcherStart(this._config!),
      this.hass ?? undefined,
    );
  }

  /**
   * Reads the calendar's events for Review's window, superseding any read before it: a reply is
   * kept only while it is the read the review waits for.
   */
  private _splitRead(): void {
    const session = this._split;
    if (session === undefined) return;
    const reading = ++this._reads;
    const window = this._splitWindow();
    this._split = { ...session, events: undefined, reading, readFor: splitWindowKey(window) };
    const hass = this.hass;
    const entityId = Synthetic.entityIdOf(session.original);
    const done = (events: Types.CalendarEventData[] | null): void => {
      const current = this._split;
      if (current === undefined || current.reading !== reading) return;
      this._split = { ...current, events };
    };
    if (!hass?.callApi) done(null);
    else void SplitReview.readUpcoming(hass, entityId, window).then(done);
  }

  /**
   * Splits the entry, as one undo step: part 1 in its place under its key, part 2 after it, both
   * tagged New on the overview; then the panel saying so, focused, on the page that now edits
   * part 1.
   */
  private _applySplit(): void {
    const session = this._split;
    const pair = session === undefined ? undefined : this._splitPair(session);
    if (session === undefined || pair === undefined || !this._config) return;
    const ctx = this._ctx;
    const name = this._calendarName(Synthetic.entityIdOf(session.original));
    this._splitting = true;
    let done = false;
    try {
      done = this._commit(
        this._string(ctx, 'split.named', { name }),
        undefined,
        () => {
          if (!this._prepareForWrite()) return;
          this._writeWithin(this._entryOwner(session.key), (mine) => {
            const index = mine.keys.indexOf(session.key);
            return index < 0 ? undefined : Split.splitInList(mine, index, pair, session.newKey);
          });
        },
        `entry:${session.key}`,
      );
    } finally {
      this._splitting = false;
    }
    if (!done) {
      this._cancelSplit(true);
      return;
    }
    this._split = undefined;
    this._newEntries = new Set([...this._newEntries, session.key, session.newKey]);
    this._splitDone = { key: session.key, newKey: session.newKey };
    this._say(this._string(ctx, 'split.done', { name }));
    this._focusSoon([Focus.byFocusKey('split-done')]);
  }

  /**
   * A refusal's way out: Cancel, then the field the refusal names, highlighted, as a search
   * result opens it.
   *
   * @param key - The entry's key
   * @param id - The field
   */
  private _splitWayOut(key: number, id: FieldId): void {
    this._cancelSplit(false);
    this._land(
      { kind: 'entry-field', id, key },
      this._string(this._ctx, `entity.${id.slice(id.indexOf(':') + 1)}`),
      [],
    );
  }

  /**
   * What a part shows in its title: "All-day events", or "Only: Training" and "Without:
   * Training".
   *
   * @param session - The run
   * @param part - Which part, 0 or 1
   * @param ctx - Schema context
   * @returns The words
   */
  private _splitPartTitle(session: SplitSession, part: number, ctx: SchemaCtx): string {
    if (session.how === 'type') {
      return this._string(ctx, part === 0 ? 'row.all_day' : 'row.timed');
    }
    return this._string(ctx, part === 0 ? 'row.only' : 'row.without', {
      words: this._splitWords(session),
    });
  }

  /**
   * The words a split by words uses, as a list.
   *
   * @param session - The run
   * @returns "Training, Piano"
   */
  private _splitWords(session: SplitSession): string {
    return session.terms
      .map((term) => term.trim())
      .filter(Boolean)
      .join(', ');
  }

  /**
   * One part's color control: the composed Accent Color control, writing to the part rather than
   * to any entry, which the preview then shows.
   *
   * @param session - The run
   * @param part - Which part, 0 or 1
   * @param ctx - Schema context
   * @param inheritance - The profile color and name in the draft both parts preview
   * @returns The control
   */
  private _renderSplitColor(
    session: SplitSession,
    part: 0 | 1,
    ctx: SchemaCtx,
    inheritance: Pick<ColorArgs, 'inherited' | 'follows'>,
  ): TemplateResult {
    const colors = this._entryColors(ctx);
    const spec = colors.specs.get('calendar:accent_color')!;
    const color = session.parts[part].accent_color;
    const entityId = Synthetic.entityIdOf(session.original);
    const name = this._calendarName(entityId);
    const helper =
      part === 0 && color === Entities.asEntityConfig(session.original).accent_color
        ? this._string(ctx, 'split.color_now', { name })
        : part === 1 && color === session.free
          ? this._string(ctx, 'split.color_free')
          : undefined;
    return this._renderColor({
      owner: { kind: 'entry', key: -1 - part },
      spec,
      ctx,
      name: fieldLabel(colors.fields.get(spec.mode ?? spec.value)!, ctx.language),
      valueField: colors.fields.get(spec.value)!,
      data: { accent_color: color },
      stored: color,
      destination: 'split',
      anchor: spec.mode ?? spec.value,
      focusKey: `split-color:${part}`,
      helper,
      entity: { id: entityId, name: Entities.entityDisplayName(entityId, this.hass) },
      ...inheritance,
      write: (write) => {
        const next =
          write === 'reset'
            ? undefined
            : spec.mode !== undefined && write[spec.mode] === 'home_assistant'
              ? EntityColors.ENTITY_COLOR_SENTINEL
              : spec.mode !== undefined && write[spec.mode] === 'inherit'
                ? undefined
                : (write[spec.value] as string | undefined);
        const current = this._split;
        if (current?.newKey !== session.newKey) return;
        const parts: [Types.EntityConfig, Types.EntityConfig] = [...current.parts];
        const draft = { ...parts[part] };
        if (next === undefined) delete draft.accent_color;
        else draft.accent_color = next;
        parts[part] = draft;
        this._splitChange({ parts });
      },
    });
  }

  /**
   * One part's Label field, prefilled with the entry's label.
   *
   * @param session - The run
   * @param part - Which part, 0 or 1
   * @param ctx - Schema context
   * @returns The field
   */
  private _renderSplitLabel(session: SplitSession, part: 0 | 1, ctx: SchemaCtx): TemplateResult {
    const entry = session.parts[part];
    const type = Entities.labelTypeOf(entry);
    const fields = Entities.toEntityFormData(entry);
    const iconSource = String(fields[LABEL_ICON_SOURCE]);
    const imageSource = String(fields[LABEL_IMAGE_SOURCE]);
    const source =
      type === 'icon' ? LABEL_ICON_SOURCE : type === 'image' ? LABEL_IMAGE_SOURCE : undefined;
    const picker = `${type}:${source === undefined ? '' : String(fields[source])}`;
    const schema = this._intern(
      `split.label.schema.${ctx.language}.${picker}`,
      labelFamilyFor(labelFamily(ctx.language), type, iconSource, imageSource).filter(
        (node) => node.name !== 'label_icon_color',
      ),
    );
    const data = this._intern(`split.label.${part}`, Routing.formDataFor(fields, schema));
    let seen = data;
    return html`${keyed(
      `${session.newKey}:${picker}`,
      html`<ha-form
        class="split-form"
        data-split-label=${part}
        .hass=${this.hass}
        .data=${data}
        .schema=${schema}
        .computeLabel=${(field: HaFormSchema) => this._string(ctx, `entity.${field.name}`)}
        .computeHelper=${(field: HaFormSchema) =>
          Entities.showsHelper(field.name, fields)
            ? (EditorLocalize.lookup(ctx.language, `entity.${field.name}.helper`) ?? '')
            : ''}
        @value-changed=${(event: CustomEvent) => {
          event.stopPropagation();
          const current = this._split;
          if (current?.newKey !== session.newKey || current.step !== 1) return;
          const incoming = event.detail?.value as Record<string, unknown> | undefined;
          if (incoming === undefined) return;
          const draft = current.parts[part];
          const latest = Entities.toEntityFormData(draft);
          if (
            latest.label_type !== type ||
            (source !== undefined && latest[source] !== fields[source])
          )
            return;
          const changed = schema.filter(({ name }) => !Value.deepEqual(seen[name], incoming[name]));
          seen = incoming;
          if (changed.length === 0) return;
          for (const { name } of changed) latest[name] = incoming[name];
          const written = Entities.asEntityConfig(
            Entities.fromEntityFormData(draft.entity, latest, draft, undefined, this.hass),
          );
          const parts: [Types.EntityConfig, Types.EntityConfig] = [...current.parts];
          const next = { ...draft };
          for (const name of [...Entities.LABEL_MEMBERS, LABEL_IMAGE_SIZE] as const) {
            delete next[name];
            if (written[name] !== undefined) Object.assign(next, { [name]: written[name] });
          }
          parts[part] = next;
          this._splitChange({ parts });
        }}
      ></ha-form>`,
    )}`;
  }

  /**
   * Split This Calendar at the top of Which Events: the row that opens it, or the task while it
   * is open on this entry.
   *
   * @param key - The entry's key
   * @param ctx - Schema context
   * @returns The row or the task
   */
  private _renderSplit(key: number, ctx: SchemaCtx): TemplateResult | typeof nothing {
    const session = this._split;
    if (session?.key === key) return this._renderSplitTask(session, ctx);
    const entry = this._entryOf(key);
    if (entry === undefined) return nothing;
    return SplitView.splitRow(
      this._string(ctx, 'split.title'),
      this._string(ctx, 'split.row_helper'),
      this._string(ctx, 'split.named_row', { name: this._entryName(key) }),
      () => this._openSplit(key),
    );
  }

  /**
   * The task, at its step.
   *
   * @param session - The run
   * @param ctx - Schema context
   * @returns The task
   */
  private _renderSplitTask(session: SplitSession, ctx: SchemaCtx): TemplateResult {
    const t: Translate = (key, values) => this._string(ctx, key, values);
    const entityId = Synthetic.entityIdOf(session.original);
    const name = this._calendarName(entityId);
    const own = Entities.asEntityConfig(session.original);
    const refused = Split.refusals(session.original, this._config!);
    const terms = session.terms.map((term) => term.trim()).filter(Boolean);
    const steps = [t('split.step.how'), t('split.step.colors'), t('split.step.review')];
    // Whole sentences, one per refusal, looked up by the key `split.ts` › `refusals` names.
    const refusalText: Readonly<Record<string, string>> = {
      'split.refused.all_day': t('split.refused.all_day'),
      'split.refused.all_day_card': t('split.refused.all_day_card'),
      'split.refused.timed': t('split.refused.timed'),
      'split.refused.timed_card': t('split.refused.timed_card'),
      'split.refused.words': t('split.refused.words'),
      'split.refused.blocklist': t('split.refused.blocklist'),
      'split.refused.allowlist': t('split.refused.allowlist'),
      'split.refused.budget': t('split.refused.budget'),
    };
    const cancel = {
      label: t('quick_setup.cancel'),
      focus: 'split-cancel',
      onPress: () => this._cancelSplit(true),
    };
    const back = {
      label: t('quick_setup.back'),
      focus: 'split-back',
      onPress: () => this._splitGo(session.step - 1),
    };
    let intro: string;
    let body: unknown;
    let next: CalendarView.TextButton;
    if (session.step === 0) {
      intro = t('split.how.intro', { name, entity: entityId });
      const way = (id: FieldId, label: string): CalendarView.TextButton => ({
        label,
        focus: `split-way:${id}`,
        onPress: () => this._splitWayOut(session.key, id),
      });
      const words = refused.pattern ?? refused.words;
      const typeRefusal: SplitView.Refusal | undefined =
        refused.type === undefined
          ? undefined
          : {
              text: interpolate(refusalText[refused.type], { name }),
              action: {
                label: t('entity.duplicate'),
                focus: 'split-way:duplicate',
                onPress: () => {
                  this._cancelSplit(false);
                  this._duplicateEntry(session.key);
                },
              },
            };
      const wordsRefusal: SplitView.Refusal | undefined =
        words === undefined
          ? undefined
          : {
              text: interpolate(refusalText[words], {
                name,
                words:
                  WordLists.fromPattern(String(own.allowlist ?? ''))?.join(', ') ??
                  String(own.allowlist ?? ''),
              }),
              action:
                refused.pattern === 'split.refused.blocklist'
                  ? way('calendar:blocklist', t('split.edit_blocklist'))
                  : way('calendar:allowlist', t('split.edit_allowlist')),
            };
      const chosen =
        session.how === 'words'
          ? wordsRefusal === undefined
          : session.how === 'type' && typeRefusal === undefined;
      body = html`${
        refused.budget === undefined
          ? nothing
          : SplitView.refusal(
              {
                text: interpolate(refusalText[refused.budget], { name }),
                action: way('calendar:compact_events_to_show', t('split.go_budget')),
              },
              true,
            )
      }
      ${SplitView.methods(t('split.step.how'), [
        {
          id: 'type',
          label: t('split.how.type'),
          description: t('split.how.type.description'),
          checked: session.how === 'type' && typeRefusal === undefined,
          refusal: typeRefusal,
          onPick: () => this._splitChange({ how: 'type' }),
        },
        {
          id: 'words',
          label: t('split.how.words'),
          description: t('split.how.words.description'),
          checked: session.how === 'words' && wordsRefusal === undefined,
          refusal: wordsRefusal,
          onPick: () => this._splitChange({ how: 'words' }),
        },
      ])}
      ${session.how === 'words' && wordsRefusal === undefined ? this._renderSplitWords(session, refused, ctx) : nothing}`;
      next = {
        label: t('quick_setup.next'),
        focus: 'split-next',
        disabled:
          !chosen ||
          refused.budget !== undefined ||
          (session.how === 'words' && terms.length === 0),
        onPress: () => this._splitGo(1),
      };
    } else {
      const spec = this._entryColors(ctx).specs.get('calendar:accent_color')!;
      // Automatic colors can move when the draft uses or frees a swatch.
      const inheritance = this._entryColorContext(session.key, entityId, Preview.shownBy(session));
      const colorWords = (color: string | undefined): string => {
        const choice = Colors.choiceOf(color, spec);
        return choice.kind === 'source'
          ? Colors.sourceLabel(choice.source, spec, ctx.language)
          : Colors.describeColor(color, spec, ctx.language, { haName: this._haColorName });
      };
      const head = (part: number, sub: string): SplitView.PartHead => {
        const given = session.parts[part];
        return {
          title: `${name}${Summary.SUMMARY_SEPARATOR}${this._splitPartTitle(session, part, ctx)}`,
          sub,
          color: this._rowColor(given, inheritance.inherited),
          badge: CalendarView.rowLabel(
            Entities.resolvedLabel(given, this.hass),
            false,
            this.holdPicture ?? holdPicture,
          ),
        };
      };
      if (session.step === 1) {
        intro = t('split.colors.intro', { name });
        body = ([0, 1] as const).map((part) =>
          SplitView.partCard(
            head(part, t('split.part_of', { part: part + 1, total: '2' })),
            html`${this._renderSplitColor(session, part, ctx, inheritance)}
            ${this._renderSplitLabel(session, part, ctx)}`,
          ),
        );
        next = {
          label: t('quick_setup.next'),
          focus: 'split-next',
          onPress: () => this._splitGo(2),
        };
      } else {
        intro = t('split.review.intro', { name });
        const pair = this._splitPair(session)!;
        const window = this._splitWindow();
        const reviewed =
          session.events === undefined || session.events === null
            ? undefined
            : SplitReview.reviewParts(
                session.events,
                session.original,
                pair,
                window,
                Routing.switcherStart(this._config!),
                this.hass,
                ctx.language,
              );
        const days = String(window.days);
        const wordRules: Readonly<Record<Types.FilterField, string>> = {
          title: t('split.rule.words.title'),
          location: t('split.rule.words.location'),
          description: t('split.rule.words.description'),
        };
        body = html`${[0, 1].map((part) => {
          const rule =
            session.how === 'type'
              ? part === 0
                ? t('split.rule.all_day')
                : t('split.rule.timed')
              : part === 0
                ? this._splitMatchRule(
                    interpolate(wordRules[session.field], { words: this._splitWords(session) }),
                    session.match,
                    ctx,
                  )
                : t('split.rule.other');
          const result = reviewed?.[part];
          const lines =
            session.events === undefined
              ? [t('split.review.loading', { name })]
              : result === undefined
                ? [t('split.review.failed', { name })]
                : result.count === 0
                  ? [t('split.review.none')]
                  : result.lines;
          const list =
            session.how === 'words'
              ? interpolate(
                  part === 0 ? t('split.writes.allowlist') : t('split.writes.blocklist'),
                  {
                    words: this._splitWords(session),
                    field: this._splitFieldWords(ctx)[session.field],
                  },
                )
              : undefined;
          const writes =
            list === undefined || session.match === 'anywhere'
              ? list
              : t('split.writes.match', {
                  writes: list,
                  match: t(`entity.filter_match.option.${session.match}.label`),
                });
          return SplitView.partCard(
            head(
              part,
              `${rule}${Summary.SUMMARY_SEPARATOR}${colorWords(session.parts[part].accent_color)}`,
            ),
            SplitView.partReview(
              result === undefined
                ? undefined
                : t('split.review.counts', { days, count: result.count }),
              lines,
              writes,
            ),
          );
        })}
        ${
          Array.isArray(own.visibility) && own.visibility.length > 0
            ? SplitView.note(t('split.review.conditions', { name }))
            : nothing
        }
        ${SplitView.note(t('split.review.note', { name }))}`;
        next = {
          label: t('split.apply'),
          focus: 'split-apply',
          name: t('split.named', { name }),
          onPress: () => this._applySplit(),
        };
      }
    }
    const stepOf = t('split.step_of', { step: session.step + 1, total: '3' });
    return SplitView.splitTask({
      name: t('split.title'),
      steps,
      step: session.step,
      stepOf,
      stepLine: `${stepOf}${Summary.SUMMARY_SEPARATOR}${steps[session.step]}`,
      closeName: t('quick_setup.cancel'),
      onClose: () => this._cancelSplit(true),
      title: t('split.named', { name }),
      intro,
      body,
      back: session.step === 0 ? cancel : back,
      next,
    });
  }

  /**
   * A split's word rule, qualified by how the words match: "Event title contains T, as whole
   * words". Anywhere adds nothing, as it is what "contains" already says.
   *
   * @param rule - The rule
   * @param match - How the words match
   * @param ctx - Schema context
   * @returns The rule
   */
  private _splitMatchRule(rule: string, match: Types.FilterMatch, ctx: SchemaCtx): string {
    if (match === 'anywhere') return rule;
    return match === 'start'
      ? this._string(ctx, 'split.rule.start', { rule })
      : this._string(ctx, 'split.rule.whole_words', { rule });
  }

  /**
   * What each field is called inside a sentence: "event title", "location", "description".
   *
   * @param ctx - Schema context
   * @returns The words, by field
   */
  private _splitFieldWords(ctx: SchemaCtx): Readonly<Record<Types.FilterField, string>> {
    return {
      title: this._string(ctx, 'split.field.title'),
      location: this._string(ctx, 'split.field.location'),
      description: this._string(ctx, 'split.field.description'),
    };
  }

  /**
   * By Words' fields: Match Against and Match Words, each held to what the entry's Blocklist uses
   * where it has one, and the words, one per field, in Home Assistant's own list of text fields.
   *
   * @param session - The run
   * @param refused - The entry's refusals, naming what the two are held to
   * @param ctx - Schema context
   * @returns The fields
   */
  private _renderSplitWords(
    session: SplitSession,
    refused: Split.SplitRefusals,
    ctx: SchemaCtx,
  ): TemplateResult {
    const t: Translate = (key, values) => this._string(ctx, key, values);
    const locked = refused.field;
    const lockedMatch = refused.match;
    const options = (['title', 'location', 'description'] as const).map((value) => ({
      value,
      label: t(`entity.filter_field.option.${value}.label`),
    }));
    const matches = (['anywhere', 'whole_words', 'start'] as const).map((value) => ({
      value,
      label: t(`entity.filter_match.option.${value}.label`),
    }));
    // A blocklist makes Split ignore the choice, so the field is shown as held rather than as free.
    const schema = this._keep('split.words.schema', [ctx.language, locked, lockedMatch], () => [
      {
        name: 'filter_field',
        selector: { select: { mode: 'dropdown', options } },
        disabled: locked !== undefined,
      },
      {
        name: 'filter_match',
        selector: { select: { mode: 'dropdown', options: matches } },
        disabled: lockedMatch !== undefined,
      },
      { name: 'words', selector: { text: { multiple: true } } },
    ]) as unknown as HaFormSchema[];
    const labels: Readonly<Record<string, string>> = {
      filter_field: t('entity.filter_field'),
      filter_match: t('entity.filter_match'),
      words: t('split.word'),
    };
    const helpers: Readonly<Record<string, string>> = {
      filter_field:
        locked === undefined
          ? t('split.match_against_note')
          : t('split.locked', {
              field: t(`entity.filter_field.option.${locked}.label`),
            }),
      filter_match:
        lockedMatch === undefined
          ? t('entity.filter_match.helper')
          : t('split.locked_match', {
              match: t(`entity.filter_match.option.${lockedMatch}.label`),
            }),
      words: t('split.words_note', {
        field: this._splitFieldWords(ctx)[session.field],
      }),
    };
    return html`<ha-form
      class="split-form split-words"
      .hass=${this.hass}
      .data=${this._intern('split.words.data', {
        filter_field: locked ?? session.field,
        filter_match: lockedMatch ?? session.match,
        words: [...session.terms],
      })}
      .schema=${schema}
      .computeLabel=${this._keep('split.words.label', labels, () => (item: { name: string }) => labels[item.name])}
      .computeHelper=${this._keep('split.words.helper', helpers, () => (item: { name: string }) => helpers[item.name])}
      @value-changed=${(event: CustomEvent) => {
        event.stopPropagation();
        if (this._split?.newKey !== session.newKey) return;
        const value = event.detail?.value as
          { filter_field?: unknown; filter_match?: unknown; words?: unknown } | undefined;
        const field = locked ?? Split.filterFieldOf(value?.filter_field);
        const match = lockedMatch ?? filterMatchOf(value?.filter_match);
        const words = Array.isArray(value?.words)
          ? value.words.map((word) => (typeof word === 'string' ? word : ''))
          : [];
        this._splitChange({ field, match, terms: words });
      }}
    ></ha-form>`;
  }

  /**
   * The panel a split leaves: both entries as rows, tagged New, then Undo and Done. The first row
   * only closes it, as this page already edits that entry.
   *
   * @param key - The page's entry
   * @param ctx - Schema context
   * @returns The panel; nothing once either entry has left
   */
  private _renderSplitDone(key: number, ctx: SchemaCtx): TemplateResult | typeof nothing {
    const done = this._splitDone;
    if (done?.key !== key) return nothing;
    const first = this._entryOf(done.key);
    const second = this._entryOf(done.newKey);
    if (first === undefined || second === undefined) return nothing;
    const t: Translate = (key, values) => this._string(ctx, key, values);
    const name = this._calendarName(Synthetic.entityIdOf(first));
    const close = (): void => {
      this._splitDone = undefined;
      this._focusSoon(['.page-title']);
    };
    const row = (entryKey: number, entry: string | Types.EntityConfig): SplitView.DoneRow => {
      const parts = CalendarList.rowParts(entry, ctx.language);
      const label = Entities.asEntityConfig(entry).label;
      return {
        key: entryKey,
        title: `${name}${Summary.SUMMARY_SEPARATOR}${parts[0]}`,
        summary: parts.slice(1).join(Summary.SUMMARY_SEPARATOR),
        tag: t('split.new'),
        color: this._rowColor(
          entry,
          this._entryColorContext(entryKey, Synthetic.entityIdOf(entry)).inherited,
        ),
        badge:
          Entities.labelTypeOf(entry) === 'text' && typeof label === 'string' && label !== ''
            ? label
            : undefined,
        onOpen: entryKey === done.key ? close : () => this._showEntry(entryKey),
      };
    };
    return SplitView.done(
      t('split.done', { name }),
      [row(done.key, first), row(done.newKey, second)],
      { label: t('history.undo'), focus: 'split-undo', onPress: this._undo },
      { label: t('split.done_button'), focus: 'split-done-button', onPress: close },
    );
  }

  /**
   * A calendar entry's page: its header with Back, the calendar's name and id, Undo, Redo and the
   * entry's ⋮; Previous and Next Calendar; the warnings and notices that concern it; the preview
   * line; its Calendar; its groups; and Remove and Back at its foot.
   *
   * @param key - The entry's key
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderEntryPage(key: number, ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const state = this._listState();
    const index = state.keys.indexOf(key);
    const entry = state.entities[index];
    const entityId = Synthetic.entityIdOf(entry);
    const name = this._calendarName(entityId);
    const calendars = CalendarList.groups(state);
    const calendar = calendars.find((each) => each.entityId === entityId)!;
    const row = calendar.rows.find((each) => each.key === key)!;
    // The only entry of its calendar in its profile.
    const single =
      this._calendarSiblings(entityId, this._entryOwner(key)).find(
        (each) => each.entityId === entityId,
      )?.rows.length === 1;
    const order = calendars.flatMap((each) => each.rows.map((one) => one.key));
    const at = order.indexOf(key);
    const step = (other: number | undefined, which: string, label: string, named: string) => ({
      label,
      focus: `entry-${which}`,
      name: other === undefined ? label : interpolate(named, { name: this._entryName(other) }),
      disabled: other === undefined,
      onPress: () => {
        if (other !== undefined) this._showEntry(other);
      },
    });
    // Inside a calendar listed more than once, the line under the heading says which entry this
    // is, before the calendar's id, so the heading keeps to one line on a phone.
    const occurrence = single
      ? undefined
      : this._string(ctx, 'entity.occurrence', { position: row.position, total: row.total });
    const title = name;
    const sub =
      occurrence === undefined ? entityId : `${occurrence}${Summary.SUMMARY_SEPARATOR}${entityId}`;
    const notice = this._entryNotice?.key === key ? this._entryNotice : undefined;
    const declared = this._entrySchemas(ctx).find((each) => each.key === key)!;
    const present = entityFieldIndex(declared.schema).fields;
    const data = this._intern(`entry.${key}`, Entities.toEntityFormData(entry, state.entities));
    const chassis = Subforms.chassisSchemas(ctx.language);
    const [pickHass, pickFeed] = this._feed(chassis.entryCalendar, ctx.language);
    const pctx: Plan.PlanCtx = {
      ...this._planCtx(ctx),
      present: { fields: present },
      entry: key,
    };
    const groups = this._renderHeadings(
      Plan.planEntry(entry, key, this._planCtx(ctx), pctx.present),
      pctx,
      ctx,
      { kind: 'entry', key },
      present,
      { card: this._formData(), entry: data },
      (field, show) => this._renderEntryField(field, key, data, ctx, show),
      // Split This Calendar, at Which Events (D12): its row, or the task while it is open; the
      // entry's rules after Name & Look.
      (heading) =>
        heading.extras?.includes('split')
          ? this._renderSplit(key, ctx)
          : heading.extras?.includes('rules')
            ? this._renderRules(key, ctx)
            : nothing,
    );
    return html`<div class="page entry-page" data-page=${`entry:${key}`} data-entry-key=${key}>
      ${PageView.pageHead(
        title,
        t,
        this._back,
        this._renderHeadActions(
          ctx,
          occurrence === undefined ? title : `${title}${Summary.SUMMARY_SEPARATOR}${occurrence}`,
        ),
        sub,
        this._string(ctx, 'entry.back'),
      )}
      ${this._renderPickBanner(ctx)} ${this._renderPreviewLine(ctx)}
      ${this._jumpDrawn() ? nothing : this._renderReturn(ctx)}
      ${CalendarView.previousNext(
        step(
          order[at - 1],
          'previous',
          this._string(ctx, 'entry.previous'),
          this._string(ctx, 'entry.previous_named'),
        ),
        step(
          order[at + 1],
          'next',
          this._string(ctx, 'entry.next'),
          this._string(ctx, 'entry.next_named'),
        ),
      )}
      ${
        this._missing(entityId)
          ? CalendarView.entryNotice(this._string(ctx, 'calendars.missing'), true)
          : nothing
      }
      ${notice ? CalendarView.entryNotice(notice.text, notice.warning) : nothing}
      ${this._renderSplitDone(key, ctx)}
      <div
        class="field"
        data-focus="entry-calendar"
        tabindex="-1"
        role="group"
        aria-label=${this._string(ctx, 'entry.calendar')}
      >
        <ha-form
          class="entry-calendar-form"
          data-hass=${pickFeed}
          .hass=${pickHass}
          .data=${this._intern(`entry.${key}.calendar`, { calendar: entityId })}
          .schema=${chassis.entryCalendar}
          .computeLabel=${this._keep(
            'entry-calendar.label',
            ctx.language,
            () => () => this._string(ctx, 'entry.calendar'),
          )}
          .computeHelper=${this._keep(
            'entry-calendar.helper',
            ctx.language,
            () => () => this._string(ctx, 'entry.calendar.helper'),
          )}
          @value-changed=${(event: CustomEvent) => this._entryCalendarChanged(key, event)}
        ></ha-form>
      </div>
      ${this._withOwnerFacts({ kind: 'entry', key }, groups, ctx)}
      <div class="page-foot entry-remove">
        ${CalendarView.textButton(
          {
            label: single
              ? this._string(ctx, 'entry.remove', { name })
              : this._string(ctx, 'strip.remove_entry'),
            focus: 'entry-remove',
            iconPath: mdiDeleteOutline,
            name: interpolate(
              single
                ? this._string(ctx, 'strip.remove')
                : this._string(ctx, 'strip.remove_entry_named'),
              {
                name: this._entryName(key),
              },
            ),
            onPress: () => this._removeEntry(key),
          },
          ' destructive',
        )}
      </div>
      ${PageView.footBack(t, this._back, docsUrl('entry'))}
    </div>`;
  }

  /**
   * A to-do list's page (spec §18.2): its name and its id under it, Name & Color, Where It Appears
   * and What This List Can Do, then the hint that a calendar on the card may repeat its to-dos, and
   * Remove at its foot. Its forms write the list's entry through the list's own owner, by key.
   *
   * @param key - The list's key
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderTodoListPage(key: number, ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const config = this._config!;
    const hass = this.hass ?? undefined;
    const entry = this._todoListEntry(key);
    const entity = String(TodoList.entityOf(entry) ?? '');
    const name = this._listName(key);
    const owner = { kind: 'todo_list', key } as const;
    const data = this._intern(`todo_list.${key}`, this._listData(key));
    const present = todoListFieldIndex(ctx.language, TodoList.labelShape(data)).fields;
    const pctx: Plan.PlanCtx = { ...this._planCtx(ctx), present: { fields: present } };
    const missing = hass?.states?.[entity] === undefined;
    const groups = this._renderHeadings(
      Plan.planTodoList(config, present, entry),
      pctx,
      ctx,
      owner,
      present,
      { card: this._formData(), entry: data },
      (field, show) => {
        const drawn = this._renderListField(field, key, data, ctx, show);
        return this._jumpsTo('todo-list-field', key) && this._jump!.target.id === field.id
          ? this._jumpTo(ctx, drawn)
          : drawn;
      },
      (heading) =>
        heading.extras?.includes('todo-facts') ? this._renderTodoFacts(key, entity, ctx) : nothing,
    );
    return html`<div class="page todo-list-page" data-page=${`todo_list:${key}`}>
      ${PageView.pageHead(
        name,
        t,
        this._back,
        this._renderHeadActions(ctx, name),
        entity,
        this._string(ctx, 'entry.back'),
      )}
      ${this._renderPickBanner(ctx)} ${this._jumpDrawn() ? nothing : this._renderReturn(ctx)}
      ${
        missing
          ? CalendarView.entryNotice(this._string(ctx, 'calendars.missing'), true)
          : TodoList.unavailable(entity, hass)
            ? CalendarView.entryNotice(this._string(ctx, 'todo_lists.unavailable'), true)
            : nothing
      }
      ${this._withOwnerFacts({ kind: 'todo_list', entity }, groups, ctx)}
      ${this._renderOverlapHint(key, entity, ctx)}
      <div class="page-foot entry-remove">
        ${CalendarView.textButton(
          {
            label: this._string(ctx, 'entry.remove', { name }),
            focus: 'todo-list-remove',
            iconPath: mdiDeleteOutline,
            name: this._string(ctx, 'strip.remove', { name }),
            onPress: () => this._removeTodoList(key),
          },
          ' destructive',
        )}
      </div>
      ${PageView.footBack(t, this._back, docsUrl(Todos.TODOS_PAGE))}
    </div>`;
  }

  /**
   * One field of a list's page in a form of its own, inside the editor's own wrapper named after it,
   * its frame naming the list by key, so a change sent late still reaches this list. Its color is
   * the editor's own color control.
   *
   * @param field - The field
   * @param key - The list's key
   * @param data - The list's form data
   * @param ctx - Schema context
   * @param show - Its state words and the line under it
   * @returns The wrapper and its form
   */
  private _renderListField(
    field: IndexedField,
    key: number,
    data: Record<string, unknown>,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const label = fieldLabel(field, ctx.language);
    if (Colors.todoListColorSpec(field.id) !== undefined) {
      return html`<div
        class="field color-field"
        data-field=${field.id}
        tabindex="-1"
        role="group"
        aria-label=${groupName(label, show)}
        aria-describedby=${describedBy(show)}
      >
        ${this._renderListColor(key, field, ctx, show)} ${show?.line ?? nothing}
      </div>`;
    }
    const slot = `todo_list.${key}.${field.id}`;
    // Behind the setting's ⓘ where its head draws one; a label field's only for the value it explains.
    const text = this._fieldText(
      slot,
      field,
      ctx,
      show?.words,
      show?.describedBy === undefined && Entities.showsHelper(parseFieldId(field.id).name, data),
      show?.head !== undefined,
    );
    const schema = this._intern(slot, field.lifted);
    const own = this._intern(`${slot}.data`, Routing.formDataFor(data, schema));
    const [hass, feed] = this._feed(schema, ctx.language);
    const workspace = ctx.workspace ?? ctx.view;
    const frame: WriteFrames.OwnedFrame = {
      owner: { kind: 'todo_list', key },
      workspace,
      schema,
      data: own,
    };
    return html`<div
      class="field"
      data-field=${field.id}
      tabindex="-1"
      role="group"
      aria-label=${groupName(label, show)}
      aria-describedby=${describedBy(show)}
    >
      <ha-form
        class="entity-form"
        data-hass=${feed}
        .hass=${hass}
        .data=${own}
        .schema=${schema}
        .computeLabel=${text.label}
        .computeHelper=${text.helper}
        .localizeValue=${this._localizeValue}
        @value-changed=${(event: CustomEvent) =>
          this._valueChanged(
            frame,
            event,
            field.labelPath,
            `field:${field.id}`,
            this._listName(key),
          )}
      ></ha-form>
      ${show?.line ?? nothing}
    </div>`;
  }

  /**
   * A list's color control (spec §18.2): its color, Automatic, named with the color the card picks
   * for the list until one is chosen, Home Assistant's swatches and Custom, writing the list's own
   * `color`; and its icon label's color, which has no palette and names the one it takes from a
   * linked calendar, writing `label_icon_color`.
   *
   * @param key - The list's key
   * @param field - `todo_list:color` or `todo_list:label_icon_color`
   * @param ctx - Schema context
   * @param show - Its state words, where its head draws them
   * @returns The control
   */
  private _renderListColor(
    key: number,
    field: IndexedField,
    ctx: SchemaCtx,
    show?: FieldShow,
  ): TemplateResult {
    const entry = this._todoListEntry(key);
    const owner: WriteFrames.WriteOwner = { kind: 'todo_list', key };
    const config = this._config!;
    const spec = Colors.todoListColorSpec(field.id)!;
    const entity = String(TodoList.entityOf(entry));
    let fallback: string | undefined;
    let follows: string | undefined;
    if (field.id === Colors.TODO_LIST_COLOR_SPEC.value) {
      const lists = this._listsWithColors(config);
      const linked = lists.find((each) => each.entity === entity)?.linked;
      const registry = this._listRegistry(lists);
      const token = TodoList.automaticColors(config, registry, lists).get(entity);
      // A list without its own color draws in its profile's, else the to-do lists' palette.
      const owner = Profiles.ownerOfList(config as unknown as Record<string, unknown>, entity);
      const profile = this._profileColorOf(owner);
      if (owner !== undefined) follows = this._profileName(owner);
      fallback =
        profile ??
        (token === undefined ? linkedColor(linked, registry) : Colors.swatchValue(token));
    }
    const stored = TodoList.listFormData(entry)[field.node.name];
    return this._renderColor({
      owner,
      spec,
      ctx,
      name: fieldLabel(field, ctx.language),
      words: show?.words,
      valueField: field,
      data: TodoList.listFormData(entry),
      fallback,
      ...(follows !== undefined && { follows }),
      stored,
      destination: String(key),
      anchor: field.id,
      focusKey: `field:${field.id}`,
      helper: show?.describedBy === undefined ? fieldHelper(field, ctx) : undefined,
    });
  }

  /**
   * What a list can do, read from Home Assistant (spec §18.2): its abilities in one line, named only
   * as far as the card uses them, and that its integration decides them.
   *
   * @param key - The list's key
   * @param entity - The list
   * @param ctx - Schema context
   * @returns The facts
   */
  private _renderTodoFacts(key: number, entity: string, ctx: SchemaCtx): TemplateResult {
    const lists = TodoList.listRows(this._todoListState()).map((row) => row.entity);
    const facts = TodoList.factKeys(entity, lists, this.hass ?? undefined).map((each) =>
      this._string(ctx, each),
    );
    return html`<div class="todo-list-facts" data-todo-facts=${key}>
      ${facts.length === 0 ? nothing : PageView.pageLine(facts.join(Summary.SUMMARY_SEPARATOR))}
      ${PageView.pageLine(this._string(ctx, 'todo_list.facts_note'))}
    </div>`;
  }

  /**
   * The hint that a calendar on the card may show a list's dated to-dos again (spec §18.6): a list
   * and a calendar from one integration that puts its tasks on calendars too, named by Home
   * Assistant's names, with Hide From Calendar, which turns Show on Calendar Days off. Only while the
   * list shows on calendar days.
   *
   * @param key - The list's key
   * @param entity - The list
   * @param ctx - Schema context
   * @returns The hint, or nothing
   */
  private _renderOverlapHint(key: number, entity: string, ctx: SchemaCtx): unknown {
    const config = this._config!;
    const hass = this.hass ?? undefined;
    if (!Todos.todosMixed(config)) return nothing;
    if (TodoList.listFormData(this._todoListEntry(key)).show_in_calendar === false) return nothing;
    const calendars = TodoList.overlappingCalendars(entity, config, hass);
    if (calendars.length === 0) return nothing;
    const name = this._listName(key);
    const calendar = EditorLocalize.formatList(
      ctx.language,
      calendars.map((id) => Entities.entityDisplayName(id, hass)),
      'conjunction',
    );
    return CalendarView.hintLine(
      this._string(ctx, 'hint.todo_list_overlap', { list: name, calendar }),
      false,
      [
        {
          label: this._string(ctx, 'hint.hide_from_calendar'),
          focus: 'hide-from-calendar',
          onPress: () =>
            this._hintAction(
              'hide-from-calendar',
              () =>
                this._commit(
                  this._string(ctx, 'history.change_for', {
                    setting: this._string(ctx, 'todo_list.show_in_calendar'),
                    name,
                  }),
                  undefined,
                  () => this._writeFieldValue({ kind: 'todo_list', key }, SHOW_IN_CALENDAR, false),
                  `field:${SHOW_IN_CALENDAR}`,
                ),
              () => [`[data-field="${CSS.escape(SHOW_IN_CALENDAR)}"]`],
            ),
        },
      ],
      'overlap',
    );
  }

  /**
   * A profile's conditions as Home Assistant's Visibility editor is handed them: the very list it
   * last sent for this profile, wherever the stored conditions still say the same.
   *
   * Its editor keeps a condition open by the identity of the condition's object, and hands that
   * identity on to the object it sends for a changed one, as Home Assistant's own card dialog
   * hands the list straight back. Every write here stores a copy (`_report`), so the stored
   * objects are new ones each time: handed those, the editor would take every condition for a new
   * one and draw it closed, after every change. A list that says something else, because the YAML
   * changed under it, is handed over as stored. Kept by the profile's id, so a move keeps the list
   * with its profile.
   *
   * @param key - `profile:` and the profile's id
   * @param entityId - The calendar the editor edits against
   * @param stored - Its `visibility` as stored
   * @returns The list, or undefined where only the YAML box can show it (`editableConditions`)
   */
  private _conditionsFor(
    key: string,
    entityId: string,
    stored: unknown,
  ): ReadonlyArray<unknown> | undefined {
    const conditions = editableConditions(stored);
    const emitted = this._emittedConditions.get(key);
    if (
      conditions !== undefined &&
      emitted?.entityId === entityId &&
      sameConditions(conditions, emitted.conditions)
    ) {
      return emitted.conditions;
    }
    return conditions;
  }

  /**
   * Puts focus where a removed profile's row was, once the line its removal left closes with
   * focus on it: on the row drawn in its place now, else the one before it, else Add, else the
   * Calendars & Lists heading.
   *
   * @param at - The removed profile's place among the profiles drawn
   */
  private async _focusAfterRemove(at: number): Promise<void> {
    await this.updateComplete;
    const root = this.renderRoot;
    const calendars = root.querySelectorAll('[data-profile]');
    const calendar = calendars[Math.min(at, calendars.length - 1)];
    const target = calendar?.querySelector<HTMLElement>('.cal-body, .row-more');
    if (target) target.focus({ preventScroll: true });
    else {
      Focus.focusFirst(root, [Focus.byFocusKey('add'), '[data-heading="calendars"] .heading']);
    }
  }

  /**
   * Puts focus where a removed list's row was, once the line its removal left closes with focus on
   * it: on the row drawn in its place now, else the one before it, else the To-do Lists heading, else the
   * Calendars heading, where the card has no list left.
   *
   * @param at - The removed list's place among the lists drawn
   */
  private async _focusAfterListRemove(at: number): Promise<void> {
    await this.updateComplete;
    const root = this.renderRoot;
    const rows = root.querySelectorAll('[data-profile]');
    const row = rows[Math.min(at, rows.length - 1)];
    const target = row?.querySelector<HTMLElement>('.cal-body, .row-more');
    if (target) target.focus({ preventScroll: true });
    else {
      Focus.focusFirst(root, ['[data-heading="calendars"] .heading']);
    }
  }

  /**
   * Renders the toolbar's own buttons, under the heading Card & Header draws for them (D09 A): a
   * list of rows, each with its drag handle, its name and what a press does, which opens in place
   * to Move Up, Move Down, Remove and a form per field; the keyboard grab's line, the line a
   * removal left, and Add Button after the last.
   *
   * Only while the toolbar is shown, as the card draws the buttons only then. The list is read
   * as written, so an entry the card cannot draw yet, such as one whose icon was just cleared,
   * stays here to be finished. Add Button is withheld while the editor is filtered, where the
   * button it adds could arrive hidden.
   *
   * @param ctx - Schema context
   * @returns The buttons, or nothing while the toolbar is hidden
   */
  private _renderToolbarButtons(ctx: SchemaCtx): TemplateResult | typeof nothing {
    if (!Config.resolveToolbar(ctx.config).show) return nothing;

    const written = Buttons.writtenButtons(this._config!);
    const shown = this._buttonSchemas(this._buttonSubform(ctx));

    const untitled = this._string(ctx, 'toolbar.buttons.untitled');
    const grab = this._grabbed('button');
    const preview = grab === undefined ? undefined : Reorder.order(this._buttonKeys, grab);
    const localize = withCardActionLabels(this.hass, ctx.language)?.localize;
    const rows = shown.map(({ entry, index, key, schema, data }): ChipsView.ButtonRowModel => {
      const title = Buttons.buttonTitle(entry, index, untitled);
      return {
        key,
        title,
        summary: Buttons.buttonSummary(entry, localize, this._string(ctx, 'button.summary')),
        open: this._openButtons.has(key) || this._jumpsTo('button-field', key),
        place: preview?.indexOf(key),
        grabbed: grab?.key === key,
        handle: this._handle('button', String(key), key, title, ctx),
        onToggle: () => {
          const open = new Set(this._openButtons);
          if (!open.delete(key)) open.add(key);
          this._openButtons = open;
        },
        actions: [
          {
            label: this._string(ctx, 'toolbar.buttons.move_up'),
            move: 'up',
            enabled: index > 0,
            onPress: () => this._moveButton(index, index - 1),
          },
          {
            label: this._string(ctx, 'toolbar.buttons.move_down'),
            move: 'down',
            enabled: index < written.length - 1,
            onPress: () => this._moveButton(index, index + 1),
          },
          {
            label: this._string(ctx, 'toolbar.buttons.remove'),
            enabled: true,
            onPress: () => this._removeButton(index),
          },
        ],
        body: () => this._renderButtonFields(key, title, schema, data, ctx),
      };
    });

    return html`
      ${ChipsView.buttonList(rows)} ${this._renderGrabStatus(ctx, 'button')}
      ${this._renderStatus(ctx, ['button'])}
      <button
        type="button"
        class="text-button with-icon add-action add-button"
        @click=${this._addButton}
      >
        ${icon(mdiPlus)}${this._string(ctx, 'toolbar.buttons.add')}
      </button>
    `;
  }

  /**
   * An open button row's fields, each in a form of its own inside the editor's wrapper named
   * after it, as an entry's fields are drawn (`_renderEntryField`). Each form's frame names the
   * button by key, so a change it sends late still reaches this button wherever it has moved.
   *
   * @param key - The button's key
   * @param title - Its name, which names an undo step
   * @param schema - Its fields as the filter bar leaves them
   * @param values - Its form data
   * @param ctx - Schema context
   * @returns The fields
   */
  private _renderButtonFields(
    key: number,
    title: string,
    schema: ReadonlyArray<HaFormSchema>,
    values: Record<string, unknown>,
    ctx: SchemaCtx,
  ): unknown {
    const workspace = ctx.workspace ?? ctx.view;
    return repeat(
      buttonFieldIndex(schema).fields.values(),
      (field) => field.id,
      (field) => {
        const slot = `button.${key}.${field.id}`;
        const lifted = this._intern(slot, field.lifted);
        const data = this._intern(`${slot}.data`, Routing.formDataFor(values, lifted));
        const [hass, feed] = this._feed(lifted, ctx.language);
        const frame: WriteFrames.OwnedFrame = {
          owner: { kind: 'button', key },
          workspace,
          schema: lifted,
          data,
        };
        const wrapper = html`<div
          class="field"
          data-field=${field.id}
          tabindex="-1"
          role="group"
          aria-label=${fieldLabel(field, ctx.language)}
        >
          <ha-form
            class="button-form"
            data-hass=${feed}
            .hass=${hass}
            .data=${data}
            .schema=${lifted}
            .computeLabel=${this._labeler(ctx.language, field.labelPath)}
            .computeHelper=${this._subformHelper(ctx, field.labelPath, false)}
            .localizeValue=${this._localizeValue}
            @value-changed=${(event: CustomEvent) =>
              this._valueChanged(frame, event, field.labelPath, `button:${key}`, title)}
          ></ha-form>
          ${actionHelper(field, fieldHelper(field, ctx))}
        </div>`;
        return this._jumpsTo('button-field', key) && this._jump!.target.id === field.id
          ? this._jumpTo(ctx, wrapper)
          : wrapper;
      },
    );
  }

  /**
   * The buttons' keys, made afresh, closing every row, for a list whose length moved without its
   * keys moving with it, as a Quick Setup preview, which replaces the toolbar, moves it. Moving,
   * adding and removing a button move the keys with it, Undo puts back the keys it held, and a
   * change from outside sets them (`setConfig`).
   *
   * @param length - How many buttons the list holds
   * @returns A key per button, in order
   */
  private _buttonKeysFor(length: number): ReadonlyArray<number> {
    if (this._buttonKeys.length !== length) {
      this._buttonKeys = Array.from({ length }, () => this._nextButtonKey++);
      this._openButtons = new Set();
    }
    return this._buttonKeys;
  }

  /**
   * Stores a new list of toolbar buttons, and nothing else.
   *
   * @param buttons - The list as it should be written
   * @returns Whether it was written, which a blocked migration prevents
   */
  private _writeButtons(buttons: ReadonlyArray<unknown>): boolean {
    if (!this._config || !this._prepareForWrite()) return false;
    const toolbar = Helpers.isConfigBlock(this._config.toolbar) ? this._config.toolbar : {};
    this._config = {
      ...this._config,
      toolbar: { ...toolbar, buttons: [...buttons] as Types.ToolbarButtonConfig[] },
    };

    this._report(this._config);
    return true;
  }

  /**
   * Moves one button to another place, its row with it, as one undo step, and says where it went.
   * From its strip, focus stays on the control that moved it, or passes to its other move control
   * once the button reaches an end, so a keyboard can keep moving it; from its handle or Alt+Arrow
   * (`focusKey`), it stays on the moved button's handle.
   *
   * @param index - Position of the button in the list
   * @param to - Its new position
   * @param focusKey - The `data-focus` key of the handle that moved it
   */
  private _moveButton(index: number, to: number, focusKey?: string): void {
    if (!this._config) return;
    const written = Buttons.writtenButtons(this._config);
    if (to < 0 || to >= written.length || to === index) return;

    const keys = this._buttonKeysFor(written.length);
    const moved = keys[index];
    const name = Buttons.buttonTitle(
      written[index],
      index,
      this._string(this._ctx, 'toolbar.buttons.untitled'),
    );
    let done = false;
    // Two identical buttons swap places without the configuration moving, so no undo step is
    // recorded; their rows and keys still move, and focus and the words follow them.
    this._commit(
      this._string(this._ctx, 'history.move', { name }),
      undefined,
      () => {
        if (!this._writeButtons(Buttons.moveButtonTo(written, index, to))) return;
        const next = [...keys];
        next.splice(to, 0, ...next.splice(index, 1));
        this._buttonKeys = next;
        done = true;
      },
      `button:${moved}`,
    );
    if (!done) return;
    this._say(
      this._string(this._ctx, 'announce.moved', {
        name,
        position: to + 1,
        total: written.length,
      }),
    );
    void this.updateComplete.then(() => {
      if (focusKey !== undefined) {
        Focus.focusFirst(this.renderRoot, [Focus.byFocusKey(focusKey)]);
        return;
      }
      const active = (this.renderRoot as ShadowRoot).activeElement as HTMLButtonElement | null;
      if (active !== null && !active.disabled) return;
      const row = this.renderRoot.querySelector(`.button-row[data-button-key="${moved}"]`);
      const by = to < index ? 'up' : 'down';
      const same = row?.querySelector<HTMLButtonElement>(`[data-move="${by}"]`);
      const other = row?.querySelector<HTMLButtonElement>(
        `[data-move="${by === 'up' ? 'down' : 'up'}"]`,
      );
      (same && !same.disabled ? same : other)?.focus();
    });
  }

  /**
   * Drops one button from the list, as one undo step, and leaves the line "Removed Lights · Undo"
   * with focus on its Undo. Once the line closes with focus on it, focus passes to Add Button.
   *
   * @param index - Position of the button in the list
   */
  private _removeButton(index: number): void {
    if (!this._config) return;
    const written = Buttons.writtenButtons(this._config);
    const keys = this._buttonKeysFor(written.length);
    const ctx = this._ctx;
    const name = Buttons.buttonTitle(
      written[index],
      index,
      this._string(ctx, 'toolbar.buttons.untitled'),
    );
    this._commit(
      this._string(ctx, 'history.remove', { name }),
      undefined,
      () => {
        if (!this._writeButtons(Buttons.removeButton(written, index))) return;

        this._buttonKeys = keys.filter((_key, at) => at !== index);
        this._showStatus(
          {
            kind: 'button',
            text: this._string(ctx, 'status.removed', { name }),
            at: index,
          },
          this._string(ctx, 'announce.removed', { name }),
        );
      },
      `button:${keys[index]}`,
    );
  }

  /**
   * Adds a button after the last, its row open to be filled in, and puts focus on its Icon
   * field's wrapper, never inside its form (R15).
   */
  private _addButton = (): void => {
    if (!this._config) return;
    const written = Buttons.writtenButtons(this._config);
    const keys = this._buttonKeysFor(written.length);
    const key = this._nextButtonKey++;
    const added = this._commit(
      this._string(this._ctx, 'toolbar.buttons.add'),
      undefined,
      () => {
        if (!this._writeButtons(Buttons.addButton(written))) return;

        this._buttonKeys = [...keys, key];
        this._openButtons = new Set([...this._openButtons, key]);
      },
      `button:${key}`,
    );
    if (!added) return;
    this._focusSoon([`.button-row[data-button-key="${key}"] [data-field="button:icon"]`]);
  };

  /**
   * An entry's rules' keys, made afresh, closing their rows, for a list whose length moved without
   * the editor moving them, as Undo of another step or a change from outside does: every write the
   * rules list makes moves the keys with it.
   *
   * @param entryKey - The entry's key
   * @param length - How many rules it holds
   * @returns A key per rule, in order
   */
  private _ruleKeysFor(entryKey: number, length: number): ReadonlyArray<number> {
    const keys = this._ruleKeys.get(entryKey);
    if (keys !== undefined && keys.length === length) return keys;
    const made = Array.from({ length }, () => this._nextRuleKey++);
    this._ruleKeys.set(entryKey, made);
    if (keys !== undefined) {
      const open = [...this._openRules].filter((id) => !id.startsWith(`${entryKey}:`));
      if (open.length !== this._openRules.size) this._openRules = new Set(open);
    }
    return made;
  }

  /**
   * Stores an entry's rules, and nothing else, with their keys.
   *
   * @param entryKey - The entry's key
   * @param rules - The rules as they should be written; none removes the key
   * @param keys - A key per rule
   * @returns Whether it was written, which a blocked migration or a gone entry prevents
   */
  private _writeRules(
    entryKey: number,
    rules: ReadonlyArray<unknown>,
    keys: ReadonlyArray<number>,
  ): boolean {
    if (!this._config || !this._prepareForWrite()) return false;
    const entities = this._config.entities ?? [];
    const index = this._entryKeysFor(entities.length).indexOf(entryKey);
    if (index < 0) return false;
    const entry = entities[index];
    const next: Record<string, unknown> =
      typeof entry === 'string' ? { entity: entry } : { ...entry };
    if (rules.length > 0) next.rules = [...rules];
    else delete next.rules;
    const list = [...entities];
    list[index] = next as unknown as Types.EntityConfig;
    this._ruleKeys.set(entryKey, [...keys]);
    this._config = { ...this._config, entities: list };
    this._report(this._config);
    return true;
  }

  /**
   * What a rule is called in its controls and its undo steps: its words, else that it has none.
   *
   * @param rule - The rule as written
   * @param ctx - Schema context
   * @returns The name
   */
  private _ruleName(rule: unknown, ctx: SchemaCtx): string {
    const words = (Rules.ruleFormData(rule).words as string).trim();
    return words === '' ? this._string(ctx, 'rules.no_words') : words;
  }

  /**
   * An entry's rules under its Name & Look (`rules.ts`): a row per rule, opening in place to Move
   * Up, Move Down, Remove and its fields as the toolbar's own buttons do, the line a removal left,
   * and Add Rule. Each row and form is keyed by the entry's key and the rule's, so a change sent
   * late reaches the rule it was drawn for wherever a move has taken it.
   *
   * @param entryKey - The entry's key
   * @param ctx - Schema context
   * @returns The section, or nothing for an entry that has left
   */
  private _renderRules(entryKey: number, ctx: SchemaCtx): TemplateResult | typeof nothing {
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return nothing;
    const rules = Rules.rulesOf(entry);
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const matchWords: Readonly<Record<string, string>> = {
      whole_words: this._string(ctx, 'rules.match.whole_words'),
      start: this._string(ctx, 'rules.match.start'),
    };
    const rows = rules.map((rule, index): RulesView.RuleRowModel => {
      const key = keys[index];
      const id = `${entryKey}:${key}`;
      const data = Rules.ruleFormData(rule);
      const words = (data.words as string).trim();
      const label = Helpers.isConfigBlock(rule) ? rule.label : undefined;
      const summary = [
        ...(words !== '' && !Rules.ruleApplies(rule) ? [this._string(ctx, 'rules.invalid')] : []),
        ...(matchWords[data.match as string] === undefined
          ? []
          : [matchWords[data.match as string]]),
        ...(data.color === ''
          ? []
          : [
              Colors.describeColor(data.color, Colors.RULE_COLOR_SPEC, ctx.language, {
                haName: this._haColorName,
              }),
            ]),
      ].join(Summary.SUMMARY_SEPARATOR);
      const open = this._openRules.has(id);
      return {
        key,
        title: this._ruleName(rule, ctx),
        summary,
        label: Entities.resolvedLabel(
          { entity: Synthetic.entityIdOf(entry), label: Helpers.readLabel(label) },
          this.hass,
        ),
        open,
        focusKey: `rule:${id}`,
        onToggle: () => {
          const next = new Set(this._openRules);
          if (!next.delete(id)) next.add(id);
          this._openRules = next;
        },
        actions: [
          {
            label: this._string(ctx, 'toolbar.buttons.move_up'),
            move: 'up',
            enabled: index > 0,
            onPress: () => this._moveRule(entryKey, index, index - 1),
          },
          {
            label: this._string(ctx, 'toolbar.buttons.move_down'),
            move: 'down',
            enabled: index < rules.length - 1,
            onPress: () => this._moveRule(entryKey, index, index + 1),
          },
          {
            label: this._string(ctx, 'toolbar.buttons.remove'),
            enabled: true,
            onPress: () => this._removeRule(entryKey, index),
          },
        ],
        body: () => this._renderRuleFields(entryKey, key, rule, ctx),
      };
    });
    return RulesView.rulesSection(
      {
        title: this._string(ctx, 'rules.title'),
        helper: this._string(ctx, 'rules.intro'),
        note:
          Entities.asEntityConfig(entry).private === true
            ? this._string(ctx, 'rules.private')
            : undefined,
        rows,
        status: this._renderStatus(ctx, ['rule']),
        add: { label: this._string(ctx, 'rules.add'), onAdd: () => this._addRule(entryKey) },
      },
      this.holdPicture,
    );
  }

  /**
   * An open rule's words and their format button, then its match, label and color. Each form's
   * frame names the rule by its entry's key and its own, and holds the fields that form edits.
   *
   * @param entryKey - The entry's key
   * @param ruleKey - The rule's key
   * @param rule - The rule as written
   * @param ctx - Schema context
   * @returns The fields
   */
  private _renderRuleFields(
    entryKey: number,
    ruleKey: number,
    rule: unknown,
    ctx: SchemaCtx,
  ): TemplateResult {
    const id = `${entryKey}:${ruleKey}`;
    // A rule that is not an object is not one the card reads; the row keeps it as written, to
    // remove or fix in YAML, rather than write a new rule over it.
    if (!Helpers.isConfigBlock(rule)) {
      return html`<p class="hint" data-rule-fields=${id}>${this._string(ctx, 'rules.kept')}</p>`;
    }
    const stored = Rules.ruleFormData(rule);
    const pattern = stored.words as string;
    const multiline = /[\r\n]/.test(pattern);
    const terms = Rules.editableWordTerms(pattern);
    const wordsKey = `rule:${id}`;
    const literal = terms !== undefined && !this._wordModes.has(wordsKey);
    const label = rule.label;
    // A held mode keeps its field even where the text typed there now reads as another type.
    const held =
      label === undefined || typeof label === 'string' ? this._ruleLabelModes.get(id) : undefined;
    const mode = held ?? Rules.editableLabelMode(label);
    const words: Readonly<Record<string, string>> = {
      words: this._string(ctx, 'rules.field.words'),
      match: this._string(ctx, 'rules.field.match'),
      label_mode: this._string(ctx, 'entity.label_type'),
      label: this._string(ctx, 'rules.field.label'),
      label_icon_source: this._string(ctx, 'entity.label_icon_source'),
      label_image_source: this._string(ctx, 'entity.label_image_source'),
    };
    const helpers: Readonly<Record<string, string>> = {
      words: literal
        ? this._string(ctx, 'rules.literal_words_hint')
        : this._string(ctx, 'rules.words_hint'),
      label: this._string(ctx, 'rules.label_hint'),
    };
    const wordsSchema = this._intern(`rule.words.schema.${literal}.${multiline}`, [
      {
        name: 'words',
        selector: {
          text: literal ? { multiple: true } : multiline ? { multiline: true } : { type: 'text' },
        },
      },
    ] satisfies HaFormSchema[]);
    const wordsData = this._intern(`rule.words.data.${id}`, {
      words: literal
        ? [...WordLists.shownTerms(terms, this._wordDrafts.get(wordsKey), false)]
        : pattern,
    });
    const schema = this._intern(`rule.schema.${ctx.language}.${mode ?? 'kept'}`, [
      {
        name: 'match',
        selector: {
          select: {
            mode: 'dropdown',
            options: [
              { value: 'anywhere', label: this._string(ctx, 'rules.match.anywhere') },
              { value: 'whole_words', label: this._string(ctx, 'rules.match.whole_words') },
              { value: 'start', label: this._string(ctx, 'rules.match.start') },
            ],
          },
        },
      },
      ...(mode === undefined ? [] : LabelChoices.labelChoiceFields(ctx.language, mode)),
    ] satisfies HaFormSchema[]);
    const data: Record<string, unknown> = this._intern(`rule.data.${id}`, {
      match: stored.match,
      ...(mode === undefined ? {} : LabelChoices.labelChoiceData(mode, label)),
    });
    const removals = this._ruleRemovals.get(id) ?? 0;
    const handleChange = (data: Record<string, unknown>, mode?: LabelChoices.LabelMode) => {
      const frame = { data, removals, mode };
      return (event: CustomEvent) => {
        event.stopPropagation();
        this._ruleChanged(entryKey, ruleKey, frame, event.detail.value as Record<string, unknown>);
      };
    };
    const error =
      !literal && pattern !== '' && !WordLists.compiles(pattern, stored.match)
        ? this._intern(`rule.error.${id}`, { words: this._string(ctx, 'word_list.invalid') })
        : undefined;
    return html`<div class="field rule-fields" data-rule-fields=${id} tabindex="-1" role="group">
      <ha-form
        class="button-form"
        data-rule-words
        .hass=${this.hass}
        .error=${error}
        .data=${wordsData}
        .schema=${wordsSchema}
        .computeLabel=${(field: { name: string }) => words[field.name] ?? field.name}
        .computeHelper=${(field: { name: string }) => helpers[field.name] ?? ''}
        @paste=${!literal && !multiline ? this._pasteRulePattern : nothing}
        @keydown=${!literal && !multiline ? this._keyRulePattern : nothing}
        @value-changed=${handleChange(wordsData)}
      ></ha-form>
      ${
        terms === undefined
          ? nothing
          : literal
            ? this._wordButton(wordsKey, 'pattern', this._string(ctx, 'word_list.use_pattern'))
            : this._wordButton(wordsKey, 'words', this._string(ctx, 'word_list.use_words'))
      }
      <ha-form
        class="button-form"
        data-rule-settings
        .hass=${this.hass}
        .data=${data}
        .schema=${schema}
        .computeLabel=${(field: { name: string }) => words[field.name] ?? field.name}
        .computeHelper=${(field: { name: string }) =>
          field.name === 'label'
            ? helpers.label
            : Entities.showsHelper(field.name === 'label_mode' ? 'label_type' : field.name, {
                  ...data,
                  label_type: data.label_mode,
                })
              ? (EditorLocalize.lookup(
                  ctx.language,
                  `entity.${field.name === 'label_mode' ? 'label_type' : field.name}.helper`,
                ) ?? '')
              : ''}
        @value-changed=${handleChange(data, mode)}
      ></ha-form>
      ${
        mode === undefined
          ? html`<p class="hint">${this._string(ctx, 'rules.label_kept')}</p>`
          : nothing
      }
      ${this._renderRuleColor(entryKey, ruleKey, removals, rule.color, ctx)}
    </div>`;
  }

  private _pasteRulePattern(event: ClipboardEvent): void {
    const input = event.composedPath()[0];
    const text = event.clipboardData?.getData('text/plain');
    if (!(input instanceof HTMLInputElement) || text === undefined || !/[\r\n]/.test(text)) return;
    // The browser would strip the line breaks without leaving separators between the words.
    event.preventDefault();
    input.setRangeText(
      WordLists.pasteAlternatives(text),
      input.selectionStart ?? input.value.length,
      input.selectionEnd ?? input.value.length,
      'end',
    );
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  private _keyRulePattern(event: KeyboardEvent): void {
    if (
      event.key !== 'Enter' ||
      event.isComposing ||
      !(event.composedPath()[0] instanceof HTMLInputElement)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
  }

  /** A rule's accent, writing back to that rule by its keys rather than to the calendar. */
  private _renderRuleColor(
    entryKey: number,
    ruleKey: number,
    removals: number,
    color: unknown,
    ctx: SchemaCtx,
  ): TemplateResult | typeof nothing {
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return nothing;
    const config = this._config!;
    const entityId = Synthetic.entityIdOf(entry);
    const calendar = Entities.asEntityConfig(entry);
    const registryFrom = calendar._lookFrom ?? entityId;
    const profile = Profiles.ownerOfEntry(
      config as unknown as Record<string, unknown>,
      this._entryKeysFor((config.entities ?? []).length).indexOf(entryKey),
    );
    const own = this._calendarColor(calendar.accent_color);
    const registry = EntityColors.entityColors().get(registryFrom);
    const cardAccent = EntityColors.isEntityColorSentinel(config.accent_color)
      ? (registry ?? Config.DEFAULT_CONFIG.accent_color)
      : config.accent_color || Config.DEFAULT_CONFIG.accent_color;
    const inherited = EntityColors.isEntityColorSentinel(own)
      ? (registry ?? cardAccent)
      : (own ?? this._profileColorOf(profile, entityId) ?? cardAccent);
    const spec = Colors.RULE_COLOR_SPEC;
    const id = `${entryKey}:${ruleKey}`;
    return this._renderColor({
      owner: { kind: 'entry', key: entryKey },
      ctx,
      spec,
      name: this._string(ctx, 'rules.field.color'),
      valueField: LOOSE_COLOR_FIELD,
      data: { color },
      stored: color,
      inherited,
      entity: {
        id: registryFrom,
        name: Entities.entityDisplayName(registryFrom, this.hass),
      },
      destination: `rule:${id}:${removals}`,
      anchor: `rule:${id}:${removals}`,
      focusKey: `rule:${id}`,
      write: (write, coalesceKey) => {
        this._writeRuleFields(
          entryKey,
          ruleKey,
          removals,
          { color: write === 'reset' ? undefined : write[spec.value] },
          coalesceKey,
        );
      },
    });
  }

  /**
   * A change from a rule's form: the fields that moved against what the form last showed, laid
   * over the rule its keys name as it stands now, as one undo step that typing in one field joins.
   * A form whose rule or entry has left writes nothing. A label picker choice writes the new
   * control's starting label and holds its mode as one step, even where nothing is stored.
   *
   * @param entryKey - The entry's key
   * @param ruleKey - The rule's key
   * @param frame - What the form last showed
   * @param incoming - The form's whole data
   */
  private _ruleChanged(
    entryKey: number,
    ruleKey: number,
    frame: {
      data: Record<string, unknown>;
      readonly removals: number;
      readonly mode?: LabelChoices.LabelMode;
    },
    incoming: Record<string, unknown>,
  ): void {
    const id = `${entryKey}:${ruleKey}`;
    // Drawn for a rule since removed: its rule may be back under Undo, but not this form.
    if (frame.removals !== (this._ruleRemovals.get(id) ?? 0)) return;
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return;
    const rules = Rules.rulesOf(entry);
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const index = keys.indexOf(ruleKey);
    if (index < 0) return;
    const changed: Record<string, unknown> = {};
    for (const name of ['words', 'match']) {
      if (!(name in frame.data)) continue;
      if (!Value.deepEqual(frame.data[name], incoming[name])) changed[name] = incoming[name];
    }
    const held = this._ruleLabelModes.get(id);
    const offered =
      frame.mode === undefined ? {} : LabelChoices.labelChoiceChange(frame.data, incoming);
    // A late value still belongs to this rule, but a retired picker cannot take over its mode.
    const choice =
      offered.mode !== undefined && held !== undefined && held !== frame.mode ? {} : offered;
    const rule = rules[index];
    if (choice.mode !== undefined) {
      changed.label = LabelChoices.labelChoiceStart(
        choice.mode,
        {
          entity: Synthetic.entityIdOf(entry),
          label: Helpers.readLabel(Helpers.isConfigBlock(rule) ? rule.label : undefined),
        },
        this.hass,
      );
    } else if (choice.label !== undefined) {
      changed.label = choice.label;
    }
    frame.data = Object.fromEntries(Object.keys(frame.data).map((name) => [name, incoming[name]]));
    if ('words' in changed) {
      const wordsKey = `rule:${id}`;
      const value = changed.words;
      const current = Rules.ruleFormData(rules[index]).words as string;
      const multiline = /[\r\n]/.test(current);
      const pattern = this._wordDraftPattern(
        wordsKey,
        typeof value === 'string' && !multiline ? WordLists.pasteAlternatives(value) : value,
        Rules.editableWordTerms(current),
      );
      if (!Array.isArray(value)) {
        this._wordModes = new Map(this._wordModes).set(wordsKey, 'pattern');
      }
      // Textareas normalize CRLF on input even when the authored expression hasn't changed.
      if (
        pattern === undefined ||
        pattern === current ||
        (multiline && pattern === current.replace(/\r\n?/g, '\n'))
      ) {
        delete changed.words;
      } else changed.words = pattern;
    }
    const mode = choice.mode ?? held ?? frame.mode;
    const hold =
      mode === undefined || (choice.mode === undefined && choice.label === undefined)
        ? undefined
        : () => {
            this._ruleLabelModes = new Map(this._ruleLabelModes).set(id, mode);
          };
    const field = Object.keys(changed)[0];
    if (field === undefined) return;
    this._writeRuleFields(
      entryKey,
      ruleKey,
      frame.removals,
      changed,
      choice.mode === undefined ? `rule:${id}:${field}` : undefined,
      hold,
      choice.mode !== undefined,
    );
  }

  /** Writes only the edited keys on the rule still owned by this editor frame. */
  private _writeRuleFields(
    entryKey: number,
    ruleKey: number,
    removals: number,
    changed: Readonly<Record<string, unknown>>,
    coalesceKey: string | undefined,
    inStep?: () => void,
    recordRuleLabelMode = false,
  ): void {
    const id = `${entryKey}:${ruleKey}`;
    if (removals !== (this._ruleRemovals.get(id) ?? 0)) return;
    const fields = Object.keys(changed);
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return;
    const rules = Rules.rulesOf(entry);
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const index = keys.indexOf(ruleKey);
    if (index < 0) return;
    if (fields.length === 0) return;
    const next = [...rules];
    next[index] = Rules.withChanges(rules[index], changed);
    const ctx = this._ctx;
    const setting = this._string(ctx, `rules.field.${fields[0]}` as 'rules.field.words');
    this._commit(
      this._string(ctx, 'history.change_for', { setting, name: this._ruleName(rules[index], ctx) }),
      coalesceKey,
      () => {
        // A picker can move between empty controls without writing identical YAML.
        const sameRule = recordRuleLabelMode && Value.deepEqual(next[index], rules[index]);
        if (!sameRule && !this._writeRules(entryKey, next, keys)) return;
        inStep?.();
      },
      `rule:${id}`,
      undefined,
      recordRuleLabelMode,
    );
  }

  /**
   * Moves one rule to another place, its row with it, as one undo step, and says where it went;
   * focus stays on the control that moved it, or passes to its other move control at an end.
   *
   * @param entryKey - The entry's key
   * @param from - Where the rule is
   * @param to - Where it goes
   */
  private _moveRule(entryKey: number, from: number, to: number): void {
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return;
    const rules = Rules.rulesOf(entry);
    if (to < 0 || to >= rules.length || to === from) return;
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const moved = keys[from];
    const ctx = this._ctx;
    const name = this._ruleName(rules[from], ctx);
    let done = false;
    this._commit(
      this._string(ctx, 'history.move', { name }),
      undefined,
      () => {
        if (
          !this._writeRules(entryKey, Rules.moved(rules, from, to), Rules.moved(keys, from, to))
        ) {
          return;
        }
        done = true;
      },
      `rule:${entryKey}:${moved}`,
    );
    if (!done) return;
    this._say(this._string(ctx, 'announce.moved', { name, position: to + 1, total: rules.length }));
    void this.updateComplete.then(() => {
      const active = (this.renderRoot as ShadowRoot).activeElement as HTMLButtonElement | null;
      if (active !== null && !active.disabled) return;
      const row = this.renderRoot.querySelector(`.rule-row[data-rule-key="${moved}"]`);
      const by = to < from ? 'up' : 'down';
      const same = row?.querySelector<HTMLButtonElement>(`[data-move="${by}"]`);
      const other = row?.querySelector<HTMLButtonElement>(
        `[data-move="${by === 'up' ? 'down' : 'up'}"]`,
      );
      (same && !same.disabled ? same : other)?.focus();
    });
  }

  /**
   * Drops one rule, as one undo step, and leaves the line "Removed swim · Undo".
   *
   * @param entryKey - The entry's key
   * @param index - The rule's place
   */
  private _removeRule(entryKey: number, index: number): void {
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return;
    const rules = Rules.rulesOf(entry);
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const ctx = this._ctx;
    const name = this._ruleName(rules[index], ctx);
    this._commit(
      this._string(ctx, 'history.remove', { name }),
      undefined,
      () => {
        const kept = (_each: unknown, at: number) => at !== index;
        if (!this._writeRules(entryKey, rules.filter(kept), keys.filter(kept))) return;
        const id = `${entryKey}:${keys[index]}`;
        this._ruleRemovals.set(id, (this._ruleRemovals.get(id) ?? 0) + 1);
        this._showStatus(
          { kind: 'rule', text: this._string(ctx, 'status.removed', { name }), at: index },
          this._string(ctx, 'announce.removed', { name }),
        );
      },
      `rule:${entryKey}:${keys[index]}`,
    );
  }

  /**
   * Adds a rule after the last, its row open to be filled in, with focus on its fields.
   *
   * @param entryKey - The entry's key
   */
  private _addRule(entryKey: number): void {
    const entry = this._entryOf(entryKey);
    if (entry === undefined) return;
    const rules = Rules.rulesOf(entry);
    const keys = this._ruleKeysFor(entryKey, rules.length);
    const key = this._nextRuleKey++;
    const added = this._commit(
      this._string(this._ctx, 'rules.add'),
      undefined,
      () => {
        if (!this._writeRules(entryKey, [...rules, { words: '' }], [...keys, key])) return;
        this._openRules = new Set([...this._openRules, `${entryKey}:${key}`]);
        this._wordDrafts = new Map(this._wordDrafts).set(`rule:${entryKey}:${key}`, ['']);
      },
      `rule:${entryKey}:${key}`,
    );
    if (!added) return;
    this._focusSoon([`.rule-row[data-rule-key="${key}"] [data-rule-fields]`]);
  }

  /**
   * Folds a calendar's keyword entries into one entry with rules (`rules.ts` › `foldCandidates`),
   * as one undo step: read again from the configuration as it stands, so an offer drawn before
   * another change folds nothing. The entry that kept everything else keeps its key and its page.
   *
   * @param candidate - The group as the offer was drawn for it
   * @param ctx - Schema context
   */
  private _foldRules(candidate: Rules.FoldCandidate, ctx: SchemaCtx): void {
    if (!this._config || !this._prepareForWrite()) return;
    const current = Rules.foldCandidates(this._config).find(
      (each) =>
        each.entity === candidate.entity &&
        each.owner === candidate.owner &&
        Value.deepEqual(each.indexes, candidate.indexes),
    );
    if (current === undefined) return;
    const state = this._listState();
    const kept = state.keys[current.base];
    const first = current.indexes[0];
    const entities = Rules.foldEntries(state.entities, current);
    const keys = state.keys.flatMap((key, index) =>
      index === first ? [kept] : current.indexes.includes(index) ? [] : [key],
    );
    const name = this._calendarName(current.entity);
    const text = this._string(ctx, 'rules.fold.done', { name });
    const done = this._commit(
      this._string(ctx, 'rules.fold.button'),
      undefined,
      () => {
        this._ruleKeys.delete(kept);
        this._writeList({
          entities: entities as ReadonlyArray<string | Types.EntityConfig>,
          keys,
        });
        this._showStatus({ kind: 'rule', text, at: 0 }, text);
      },
      `child:entry:${kept}`,
    );
    if (done) this._focusSoon([Focus.byFocusKey(`child:entry:${kept}`)]);
  }

  /**
   * The offer under a calendar's entries on its profile's page, where they are a keyword table the
   * fold draws exactly as before.
   *
   * @param candidate - The group, if the calendar's entries are one
   * @param ctx - Schema context
   * @returns The offer, or nothing
   */
  private _renderFoldOffer(
    candidate: Rules.FoldCandidate | undefined,
    ctx: SchemaCtx,
  ): TemplateResult | undefined {
    if (candidate === undefined) return undefined;
    const name = this._calendarName(candidate.entity);
    return RulesView.foldOffer(
      this._string(ctx, 'rules.fold.offer', { count: candidate.indexes.length, name }),
      this._string(ctx, 'rules.fold.button'),
      `fold:${candidate.entity}`,
      () => this._foldRules(candidate, ctx),
    );
  }

  /**
   * Resolves a string the chassis renders itself, rather than through a schema.
   *
   * @param ctx - Schema context
   * @param key - String key
   * @param values - What its placeholders are filled with, if anything
   * @returns The string, humanized as a last resort
   */
  private _string(ctx: SchemaCtx, key: string, values?: Words): string {
    const string = EditorLocalize.lookup(ctx.language, key) ?? EditorLocalize.humanize(key);
    return values ? interpolate(string, values) : string;
  }

  /**
   * Renders the editor.
   *
   * @returns The editor template
   */
  render(): TemplateResult | typeof nothing {
    this._drawnColorTemplates = new Set();
    if (!this.hass || !this._config) {
      return nothing;
    }

    const ctx = this._ctx;
    // The card's language is still on its way, and nothing has been drawn yet (`_language`): a
    // line that says so, in Home Assistant's words where it has them, so the dialog is not blank.
    if (this._drawnLanguage === undefined) {
      const word = this.hass.localize?.('ui.common.loading');
      const loading =
        typeof word === 'string' && word !== '' && word !== 'ui.common.loading'
          ? word
          : this._string(ctx, 'state.loading');
      return html`<p class="loading" role="status">${loading}</p>`;
    }
    if (this._future !== undefined) {
      return this._renderMigrationBlock(
        ctx,
        'config_migration.future_title',
        this._string(ctx, 'config_migration.future_message', {
          current: Config.CURRENT_CONFIG_VERSION,
          version: this._future,
        }),
      );
    }
    if (this._quickSetup !== undefined) {
      return this._renderQuickSetup(ctx, this._quickSetup);
    }
    this._drawn = [];
    this._drawnConditions = new Map();
    const index = buildFieldIndex(ctx);
    const present = index.fields;
    // Search reaches every placed field built here; a page draws those the shown set keeps.
    const shown = new Set([...present.keys()].filter((id) => placementOf(id) !== undefined));
    this._drawing = { present, shown, index };
    // Every field's form, drawn on the open page or not, and every toolbar button's, so what a
    // page or a panel draws has loaded before it opens. On a card with lists alone, which reaches
    // no layout, a layout's topic is never drawn, but for Card Height's copies on Card & Header.
    const data = this._formData();
    const listsAlone = Todos.todoOnly(this._config!);
    for (const id of shown) {
      const field = present.get(id);
      const at = placementOf(id);
      // A field the registry places nowhere is drawn nowhere (the registry test fails on it).
      if (field === undefined || at === undefined) continue;
      if (listsAlone && TOPIC_PAGE_IDS.has(at.page) && !TODO_ONLY_COPIES.has(id)) continue;
      this._drawn.push([field.lifted, data]);
    }
    // Every entry's page's forms, wherever the editor is: a form per placed field, as
    // `_renderEntryPage` draws them.
    const all = this._config!.entities ?? [];
    for (const { entry, schema } of this._entrySchemas(ctx)) {
      if (!Filter.hasFields(schema)) continue;
      const values = Entities.toEntityFormData(entry, all);
      for (const field of entityFieldIndex(schema).fields.values()) {
        if (placementOf(field.id) === undefined) continue;
        this._drawn.push([field.lifted, values]);
      }
    }
    // Each profile's conditions, which its page hands Home Assistant's Visibility editor, or the
    // YAML box it draws where that editor is missing or cannot show them
    // (`_renderProfileVisibility`).
    const conditionsEditor = this._conditionsEditorUsable();
    for (const profile of this._profileList()) {
      const head = Profiles.headOf(this._rawConfig, profile.id);
      const conditions = this._conditionsFor(`profile:${profile.id}`, profile.id, head.visibility);
      if (!conditionsEditor || conditions === undefined) {
        this._drawn.push([
          Subforms.PROFILE_VISIBILITY_SCHEMA,
          head.visibility === undefined ? {} : { visibility: head.visibility },
        ]);
        continue;
      }
      const entityId = profile.calendars[0] ?? profile.lists[0] ?? '';
      for (const each of conditions) {
        this._drawnConditions.set(JSON.stringify(each), entityId);
      }
    }
    // Return to Start's, which On Which Devices hands the same editor.
    const devices = this._idleReturn.devices;
    const returnsOn = this._conditionsFor('idle_return', 'idle_return', devices);
    if (IdleReturn.holdsConditions(devices)) {
      if (!conditionsEditor || returnsOn === undefined) {
        this._drawn.push([Subforms.IDLE_RETURN_DEVICES_SCHEMA, { devices }]);
      } else for (const each of returnsOn) this._drawnConditions.set(JSON.stringify(each), '');
    }
    if (Config.resolveToolbar(ctx.config).show) {
      for (const { schema, data: values } of this._buttonSchemas(this._buttonSubform(ctx))) {
        if (Filter.hasFields(schema)) this._drawn.push([schema, values]);
      }
    }
    // Kept by what decides them: the language, and whether To-dos is among the starts.
    const chassis = this._keep('chassis', [ctx.language, Todos.todosMixed(this._config!)], () =>
      Subforms.chassisSchemas(ctx.language),
    );
    // Drawn as the editor opens, so it loads its own values' elements: its types suffice.
    this._drawn.push(
      [chassis.filter, NO_DATA],
      [chassis.addCalendar, NO_DATA],
      [chassis.entryCalendar, NO_DATA],
    );

    const route = this._nav.route;
    const page = route.kind === 'page' ? PAGES.find((each) => each.id === route.page) : undefined;
    const spoken = this._announcer.take();
    if (spoken !== undefined) this._spoken = spoken;

    return html`
      <div class="card-config" @keydown=${this._onKeydown}>
        ${cache(
          !this._exists(route) || route.kind === 'overview' || (route.kind === 'page' && !page)
            ? this._renderOverview(ctx, chassis)
            : keyed(
                // The bar and the page's head stay drawn as a page turns to another mode, so the
                // press that turned it keeps its focus; what they head is keyed by the mode.
                route.kind === 'page' ? Navigation.pageKey(route) : Navigation.routeKey(route),
                route.kind === 'entry'
                  ? this._renderEntryPage(route.key, ctx)
                  : route.kind === 'todo_list'
                    ? this._renderTodoListPage(route.key, ctx)
                    : route.kind === 'profile'
                      ? this._renderProfilePage(route.id, ctx)
                      : route.kind === 'sources'
                        ? this._renderAllSources(ctx)
                        : route.kind === 'layout'
                          ? this._renderLayoutPage(route.layout, ctx)
                          : route.kind === 'audit'
                            ? this._renderAudit(ctx)
                            : route.kind === 'notices'
                              ? this._renderNotices(ctx)
                              : this._renderPage(page!, ctx),
              ),
        )}
        ${this._renderDialogs(ctx)}
        <div class="live-region" role="status" aria-live="polite">${this._spoken}</div>
      </div>
    `;
  }

  /**
   * Renders a non-destructive version error with no configuration controls.
   *
   * @param ctx - Current editor context
   * @param titleKey - Localized heading key
   * @param message - Resolved explanatory text
   * @returns The blocking message
   */
  private _renderMigrationBlock(ctx: SchemaCtx, titleKey: string, message: string): TemplateResult {
    return html`
      <div class="card-config">
        <div class="config-migration" data-config-migration role="alert">
          <strong>${this._string(ctx, titleKey)}</strong>
          <div>${message}</div>
        </div>
      </div>
    `;
  }

  /**
   * Renders Quick Setup in place of the panels: one step at a time, with its own buttons.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @returns The Quick Setup surface
   */
  private _renderQuickSetup(ctx: SchemaCtx, session: QuickSetupSession): TemplateResult {
    const answers = session.answers;
    const steps = QuickSetup.stepsFor(answers?.story);
    const index = steps.indexOf(session.step);
    const missing = this._quickSetupMissing(ctx, session);
    const ready = missing === undefined;
    const last = index === steps.length - 1;
    const names = steps.map((step) => this._string(ctx, `quick_setup.step.${step}`));
    const stepLine = this._string(ctx, 'quick_setup.step', {
      step: index + 1,
      steps: steps.length,
      name: names[index],
    });

    return html`
      <div class="card-config" @keydown=${this._onKeydown}>
        <div
          class="quick-setup wizard"
          data-quick-setup=${session.step}
          role="group"
          aria-labelledby="quick-setup-title"
        >
          ${Wizard.wizardHead({
            iconPath: mdiCreation,
            title: this._string(ctx, 'quick_setup.title'),
            titleClass: 'quick-setup-title',
            level: 2,
            stepLine,
            stepClass: 'quick-setup-step',
            id: 'quick-setup',
          })}
          ${Wizard.wizardProgress(names, index, stepLine, 'quick-setup-progress')}
          ${this._renderQuickSetupPreviewLine(ctx, session)}
          ${this._renderQuickSetupStep(ctx, session)}
          <p class="hint quick-setup-unsaved">
            ${this._string(ctx, last ? 'quick_setup.unsaved_last' : 'quick_setup.unsaved')}
          </p>
          ${
            missing === undefined
              ? nothing
              : Wizard.wizardNote(missing, 'quick-setup-note quick-setup-missing')
          }
          <div class="wizard-actions quick-setup-actions">
            <button
              type="button"
              class="text-button"
              data-quick-setup-cancel
              @click=${() => this._keepFocusAsQuickSetupCloses(this._cancelQuickSetup)}
            >
              ${this._string(ctx, 'quick_setup.exit')}
            </button>
            <span class="wizard-actions-end">
              ${
                index > 0
                  ? html`<button
                      type="button"
                      class="text-button"
                      data-quick-setup-back
                      @click=${() => this._quickSetupGo(steps[index - 1])}
                    >
                      ${this._string(ctx, 'quick_setup.back')}
                    </button>`
                  : nothing
              }
              ${
                last
                  ? html`<button
                      type="button"
                      class="text-button filled"
                      data-quick-setup-apply
                      ?disabled=${!ready}
                      @click=${() => this._keepFocusAsQuickSetupCloses(this._applyQuickSetup)}
                    >
                      ${this._string(ctx, 'quick_setup.apply')}
                    </button>`
                  : html`<button
                      type="button"
                      class="text-button filled"
                      data-quick-setup-next
                      ?disabled=${!ready}
                      @click=${() => this._quickSetupGo(steps[index + 1])}
                    >
                      ${this._string(ctx, 'quick_setup.next')}
                    </button>`
              }
            </span>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * What a step of Quick Setup still needs before it can go on, said right above Next.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @returns The sentence, or undefined where nothing is missing
   */
  private _quickSetupMissing(
    ctx: SchemaCtx,
    { step, answers }: QuickSetupSession,
  ): string | undefined {
    if (answers === undefined) return this._string(ctx, 'quick_setup.story_needed');
    if (step === 'story') return undefined;
    if (step === 'people' && answers.members.length === 0) {
      return this._string(ctx, 'quick_setup.people.needed');
    }
    if (answers.calendars.length === 0) return this._string(ctx, 'quick_setup.calendars_needed');
    if (step === 'people' && answers.members.some((each) => People.isNameless(each, this.hass))) {
      return this._string(ctx, 'quick_setup.people.name_needed');
    }
    // Minutes the card can't go by, with none before them to fall back to, are not passed over.
    return answers.shared?.refused === undefined ||
      IdleReturn.returnsAfter(answers.shared.idleReturn.minutes)
      ? undefined
      : this._string(ctx, 'quick_setup.whole_minutes');
  }

  /**
   * The body of one Quick Setup step.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @returns The step's content
   */
  private _renderQuickSetupStep(ctx: SchemaCtx, session: QuickSetupSession): TemplateResult {
    const answers = session.answers;

    if (session.step === 'story' || answers === undefined) {
      return html`
        <p class="quick-setup-intro">${this._string(ctx, 'quick_setup.story_intro')}</p>
        ${QuickSetupView.storyOptions(
          STORIES.map((story) => {
            const name = this._string(ctx, `quick_setup.story.${story.id}`);
            return {
              id: story.id,
              name,
              bestFor: this._string(ctx, `quick_setup.story.${story.id}.best_for`),
              space: this._string(ctx, `quick_setup.story.${story.id}.space`),
              href: `${DOCS_SITE}${story.page}`,
              readName: this._string(ctx, 'quick_setup.read_story', { story: name }),
              picked: answers?.story === story.id,
              onPick: () => this._pickStory(story.id),
            };
          }),
        )}
        ${
          answers !== undefined && answers.calendars.length === 0
            ? Wizard.wizardNote(this._string(ctx, 'quick_setup.calendars_next'), 'quick-setup-note')
            : nothing
        }
      `;
    }

    if (session.step === 'people') return this._renderQuickSetupPeople(ctx, session, answers);
    if (session.step === 'review') return this._renderQuickSetupReview(ctx, session, answers);
    if (session.step === 'layouts') return this._renderQuickSetupLayouts(ctx, session, answers);
    if (session.step === 'shared' && answers.shared !== undefined) {
      return this._renderQuickSetupShared(ctx, session, answers, answers.shared);
    }
    if (session.step === 'weather') {
      const data = answers.weather === '' ? {} : { weather_entity: answers.weather };
      return html`${this._quickSetupForm(
        ctx,
        'weather',
        QUICK_SETUP_WEATHER_SCHEMA,
        data,
        (value) => ({ weather: textOf(value.weather_entity) }),
      )}
      ${this._renderNoForecast(ctx, session.opening, answers)}`;
    }
    if (session.step === 'taps') return this._renderQuickSetupTaps(ctx, answers);

    return html`
      ${this._quickSetupForm(
        ctx,
        'calendars',
        QUICK_SETUP_CALENDARS_SCHEMA,
        { card_title: answers.title, card_calendars: [...answers.calendars] },
        (value) => ({
          title: textOf(value.card_title),
          calendars: Array.isArray(value.card_calendars)
            ? value.card_calendars.filter((id): id is string => typeof id === 'string' && id !== '')
            : [],
        }),
      )}
      ${this._renderPeopleKept(ctx, session, answers)}
      ${this._renderStoryColors(ctx, session, answers)}
    `;
  }

  /**
   * The step about who uses the card: its title, a row per person or shared space with what they hold,
   * and one press each to add someone.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns The step
   */
  private _renderQuickSetupPeople(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult {
    const t = this._t(ctx);
    const hass = this.hass ?? undefined;
    const { members } = answers;
    const placed = QuickSetup.memberProfiles(session.opening, answers, hass);
    const { config, profiles } = placed;
    const team = storyById(answers.story).people === 'team' ? 'team' : 'home';
    const nameOf = (member: People.Member): string => {
      const profile = profiles.get(member.key);
      return profile === undefined || People.isNameless(member, hass)
        ? t('quick_setup.people.new')
        : Profiles.nameOf(profile, config, hass);
    };
    const tell = (next: ReadonlyArray<People.Member>, open = session.member): void => {
      this._quickSetupAnswer(QuickSetup.withPeople(answers, next));
      if (this._quickSetup === undefined) return;
      this._quickSetup = { ...this._quickSetup, member: open, brought: undefined };
    };
    const sourceName = (entity: string): string =>
      TodoList.isListId(entity)
        ? TodoList.listName(entity, hass)
        : Entities.entityDisplayName(entity, this.hass);
    const isPrivate = (id: string, entity: string): boolean =>
      Profiles.privateCalendars(config, id).includes(entity);
    const rows = members.map((member): QuickSetupView.MemberRow => {
      const profile = profiles.get(member.key);
      const name = nameOf(member);
      const open = session.member === member.key;
      const shares = members.find(({ key }) => key === member.lane);
      return {
        key: member.key,
        name,
        avatar: profile === undefined ? html`` : this._profileAvatar({ ...profile, name }, config),
        line: html`${ProfilesView.childLine(
          member.sources.map((entity) => ({
            kind: TodoList.isListId(entity) ? 'list' : 'calendar',
            name: this._inheritedName(ctx, session, placed, member.key, entity),
            private: profile !== undefined && isPrivate(profile.id, entity),
          })),
          t('profiles.summary.empty'),
        )}
        ${
          shares === undefined
            ? nothing
            : html`<span class="profile-child"
                >${t('quick_setup.people.lane_shared', { name: nameOf(shares) })}</span
              >`
        }`,
        editName: t('quick_setup.people.edit', { name }),
        open,
        onToggle: () => {
          if (this._quickSetup === undefined) return;
          this._quickSetup = { ...this._quickSetup, member: open ? undefined : member.key };
          this._keepFocusInQuickSetup();
        },
        ...(open && { body: this._renderQuickSetupMember(ctx, member, members, nameOf, tell) }),
      };
    });
    // One without a name was never anybody.
    const removed = (answers.removed ?? []).filter((each) => !People.isNameless(each, hass));
    const removedName = (member: People.Member): string => {
      const was = Profiles.profileOf(session.opening, member.id ?? '');
      return was !== undefined && (was.name ?? '') === member.name
        ? Profiles.nameOf(was, session.opening, hass)
        : People.memberName(member, hass);
    };
    const offers = People.peopleToAdd(members, hass, removed);
    const space = t(`quick_setup.people.space.${team}`);
    const shared = QuickSetup.sharedCalendars(session.opening, answers, hass);
    const put = (
      next: { readonly members: ReadonlyArray<People.Member>; readonly key: number },
      open: boolean,
    ): void => {
      tell(next.members, open ? next.key : undefined);
      // The button pressed can be gone: focus goes to whom it added.
      this._focusSoon([
        open
          ? `[data-focus="quick-setup-name:${next.key}"] ha-form`
          : `[data-focus="quick-setup-member:${next.key}"]`,
      ]);
    };
    const add = (added: Omit<People.Member, 'key' | 'id'>, open: boolean): void =>
      put(People.withMember(members, added, answers.removed), open);
    // What came along with one press is said, since only the name was asked for.
    const addPerson = ({ person, name, sources }: People.PersonOffer): void => {
      add({ name: '', person, sources }, false);
      const calendar = sources.find((entity) => !TodoList.isListId(entity));
      const list = sources.find((entity) => TodoList.isListId(entity));
      const kinds = [...(calendar ? ['calendar'] : []), ...(list ? ['list'] : [])].join('_');
      const brought = t(`quick_setup.people.brought.${kinds || 'nothing'}`, {
        name,
        calendar: calendar === undefined ? '' : sourceName(calendar),
        list: list === undefined ? '' : sourceName(list),
      });
      if (this._quickSetup !== undefined) this._quickSetup = { ...this._quickSetup, brought };
      this._say(brought);
    };
    const button = (label: string, focus: string, onPress: () => void) =>
      CalendarView.textButton({ label, focus, iconPath: mdiPlus, onPress }, ' add-offer');
    const letters = new Map<string, string[]>();
    for (const member of members) {
      const name = nameOf(member);
      const linked = member.person !== undefined && this._personHasPicture(member.person);
      if (linked || member.avatar !== undefined || People.isNameless(member, hass)) continue;
      const shown = initialsOf(name, ctx.language);
      letters.set(shown, [...(letters.get(shown) ?? []), name]);
    }
    const alike = [...letters.values()].find((names) => names.length > 1);

    return html`${this._quickSetupForm(
      ctx,
      'title',
      QUICK_SETUP_TITLE_SCHEMA,
      { card_title: answers.title },
      (value) => ({ title: textOf(value.card_title) }),
    )}
    ${QuickSetupView.stepPart({
      id: 'people',
      title: t('quick_setup.people'),
      note: t('quick_setup.people_note'),
      body: html`${
          rows.length === 0
            ? html`<p class="hint">${t('quick_setup.people.empty')}</p>`
            : QuickSetupView.memberRows(rows)
        }
        ${
          session.brought === undefined
            ? nothing
            : html`<p class="hint member-brought">${session.brought}</p>`
        }
        ${this._renderWidened(ctx, session, placed)}
        ${
          alike === undefined
            ? nothing
            : Wizard.wizardNote(
                t('quick_setup.people.initials', {
                  names: EditorLocalize.formatList(ctx.language, alike, 'conjunction'),
                }),
                'quick-setup-note',
              )
        }
        ${
          removed.length === 0
            ? nothing
            : html`<p class="hint">${t('quick_setup.people.removed')}</p>
                <div class="member-offers">
                  ${removed.map((each) =>
                    button(
                      t('quick_setup.people.add', { name: removedName(each) }),
                      each.person === undefined
                        ? `quick-setup-return:${each.key}`
                        : `quick-setup-person:${each.person}`,
                      () => put(People.withReturned(members, each), false),
                    ),
                  )}
                </div>`
        }
        ${offers.length === 0 ? nothing : html`<p class="hint">${t('quick_setup.people.found')}</p>`}
        <div class="member-offers">
          ${offers.map((offer) =>
            button(
              t('quick_setup.people.add', { name: offer.name }),
              `quick-setup-person:${offer.person}`,
              () => addPerson(offer),
            ),
          )}
          ${button(
            t(offers.length === 0 ? 'quick_setup.people.someone' : 'quick_setup.people.other'),
            'quick-setup-other',
            () => add({ name: '', sources: [] }, true),
          )}
        </div>
        <p class="hint">${t(`quick_setup.people.space_note.${team}`)}</p>
        ${
          members.some((each) => nameOf(each) === space) ||
          removed.some((each) => removedName(each) === space)
            ? nothing
            : html`<div class="member-offers">
                ${button(t('quick_setup.people.add', { name: space }), 'quick-setup-space', () =>
                  add({ name: space, avatar: SPACE_AVATARS[team], sources: [] }, true),
                )}
              </div>`
        }`,
    })}
    ${shared.map((each) => {
      const { calendar, members: holders, named } = each;
      const alike = People.sameWord(each, hass);
      return html`<div class="member-shared" data-shared-calendar=${calendar}>
        <p class="hint">
          ${t('quick_setup.people.shared', {
            calendar: sourceName(calendar),
            names: EditorLocalize.formatList(ctx.language, holders.map(nameOf), 'conjunction'),
          })}
        </p>
        ${this._quickSetupForm(
          ctx,
          `named.${calendar}`,
          QUICK_SETUP_NAMED_SCHEMA,
          { only_named: named },
          (value) => ({
            onlyNamed: { ...answers.onlyNamed, [calendar]: value.only_named === true },
          }),
          { boxed: true },
        )}
        ${
          alike === undefined
            ? nothing
            : Wizard.wizardNote(
                t('quick_setup.people.same_word', {
                  names: EditorLocalize.formatList(
                    ctx.language,
                    alike.members.map(nameOf),
                    'conjunction',
                  ),
                  word: alike.word,
                }),
                'quick-setup-note',
              )
        }
      </div>`;
    })}`;
  }

  /** A calendar's or a list's name, by its entity id. */
  private _heldName(entity: string): string {
    return TodoList.isListId(entity)
      ? TodoList.listName(entity, this.hass ?? undefined)
      : Entities.entityDisplayName(entity, this.hass);
  }

  /**
   * A calendar's name with whom it is as private or as filtered as in a place the card had it already:
   * "Shifts (private, as under Anna)".
   *
   * @param ctx - Schema context
   * @param calendar - Its name
   * @param like - What it keeps there, where it keeps anything
   * @param name - Whom it is like
   * @returns The name
   */
  private _likeName(
    ctx: SchemaCtx,
    calendar: string,
    like: Pick<HeldBack.HeldBack, 'isPrivate' | 'isFiltered'>,
    name: string,
  ): string {
    const words = { calendar, name };
    if (!like.isFiltered) return this._string(ctx, 'profiles.like.private', words);
    return like.isPrivate
      ? this._string(ctx, 'profiles.like.both', words)
      : this._string(ctx, 'profiles.like.filtered', words);
  }

  /**
   * What a second place of a calendar on this card is like: its name with what it keeps back, and that
   * more viewers see it there. Read before it is written.
   *
   * @param ctx - Schema context
   * @param source - The calendar or list
   * @param to - The profile it is put under, by id and name; a new one has no id
   * @returns Its name, and the sentence about who sees it
   */
  private _secondPlace(
    ctx: SchemaCtx,
    source: string,
    to: { readonly id?: string; readonly name: string },
  ): { readonly name: string; readonly wider?: string } {
    const config = this._rawConfig;
    const nameOf = (id: string): string => this._nameBefore(config, config, id);
    const calendar = this._heldName(source);
    const held = HeldBack.heldBack(config, source);
    const from = HeldBack.onlySomeSee(config, source, to.id ?? '');
    return {
      name: held === undefined ? calendar : this._likeName(ctx, calendar, held, nameOf(held.from)),
      ...(from !== undefined && {
        wider: this._string(ctx, 'profiles.wider', {
          from: nameOf(from),
          source: calendar,
          to: to.name,
        }),
      }),
    };
  }

  /** A calendar or list of somebody's on Quick Setup's step about people ({@link _likeName}). */
  private _inheritedName(
    ctx: SchemaCtx,
    { opening }: QuickSetupSession,
    placed: ReturnType<typeof QuickSetup.memberProfiles>,
    key: number,
    entity: string,
  ): string {
    const name = this._heldName(entity);
    const like = placed.inherited.find((each) => each.key === key && each.calendar === entity);
    return like === undefined
      ? name
      : this._likeName(ctx, name, like, this._nameBefore(opening, placed.config, like.from));
  }

  /** A profile's name as the step has it, or as the card had it where it is gone. */
  private _nameBefore(
    opening: Record<string, unknown>,
    config: Record<string, unknown>,
    id: string,
  ): string {
    const now = Profiles.profileOf(config, id);
    const was = now ?? Profiles.profileOf(opening, id);
    return was === undefined
      ? id
      : Profiles.nameOf(was, now === undefined ? opening : config, this.hass ?? undefined);
  }

  /**
   * What shows to more viewers than before, since not everyone sees the profile it was under: said on
   * the step and in the review, as who sees a profile goes with no calendar.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param placed - The card as it is built, with its new placements
   * @returns A note each
   */
  private _renderWidened(
    ctx: SchemaCtx,
    { opening }: QuickSetupSession,
    { config, profiles, widened }: ReturnType<typeof QuickSetup.memberProfiles>,
  ): TemplateResult[] {
    return widened.map(({ key, source, from }) =>
      Wizard.wizardNote(
        this._string(ctx, 'profiles.wider', {
          source: this._heldName(source),
          from: this._nameBefore(opening, config, from),
          to: this._nameBefore(opening, config, profiles.get(key)?.id ?? ''),
        }),
        'quick-setup-note',
      ),
    );
  }

  /**
   * Who uses the card, as the review lists them: their names and colors, what each holds, whose lane
   * they share, and of a calendar several hold whether they see only what names them.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns Each of them, in order
   */
  private _quickSetupHolders(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): Array<{ readonly name: string; readonly color: string; readonly holds: string }> {
    const t = this._t(ctx);
    const hass = this.hass ?? undefined;
    const members = QuickSetup.membersNow(answers);
    const { opening } = session;
    const placed = QuickSetup.memberProfiles(opening, answers, hass);
    const { config, profiles } = placed;
    const nameOf = (key: number): string => {
      const profile = profiles.get(key);
      return profile === undefined ? '' : Profiles.nameOf(profile, config, hass);
    };
    const named = new Map(
      QuickSetup.sharedCalendars(opening, answers, hass)
        .filter((each) => each.named)
        .map(({ calendar, members: holders }) => [calendar, holders]),
    );
    return members.map((member) => {
      const { key, sources, lane } = member;
      const held = sources.map((entity) => {
        const source = this._inheritedName(ctx, session, placed, key, entity);
        const holders = named.get(entity);
        return holders === undefined
          ? source
          : t('quick_setup.review.only_named', {
              calendar: source,
              name: People.wordOf(member, holders, hass),
            });
      });
      const parts = [
        held.length === 0
          ? t('profiles.summary.empty')
          : EditorLocalize.formatList(ctx.language, held, 'conjunction'),
        ...(typeof lane === 'number'
          ? [t('quick_setup.people.lane_shared', { name: nameOf(lane) })]
          : []),
      ];
      const id = profiles.get(key)?.id;
      return {
        name: nameOf(key),
        color: (id !== undefined && Profiles.colorOf(config, id)) || 'var(--primary-color)',
        holds: parts.join(Summary.SUMMARY_SEPARATOR),
      };
    });
  }

  /** Whether Home Assistant has a picture of a person. */
  private _personHasPicture(person: string): boolean {
    const picture: unknown = this.hass?.states?.[person]?.attributes?.entity_picture;
    return typeof picture === 'string' && picture !== '';
  }

  /**
   * What is asked about one of those who use the card: their name, and their calendars and lists.
   *
   * @param ctx - Current editor context
   * @param member - The member
   * @param members - All of them
   * @param nameOf - The name each shows
   * @param tell - Records a change
   * @returns The questions
   */
  private _renderQuickSetupMember(
    ctx: SchemaCtx,
    member: People.Member,
    members: ReadonlyArray<People.Member>,
    nameOf: (member: People.Member) => string,
    tell: (next: ReadonlyArray<People.Member>, open?: number) => void,
  ): TemplateResult {
    const t = this._t(ctx);
    const hass = this.hass ?? undefined;
    const { key, sources } = member;
    const name = nameOf(member);
    const others = People.lanesFor(members, key);
    const { lane } = member;
    // Offered again after another choice: what the profile said when Quick Setup opened.
    const found = People.membersOf(this._quickSetup?.opening ?? {}).find(
      ({ id }) => id !== undefined && id === member.id,
    )?.lane;
    const was = typeof found === 'string' ? found : undefined;
    const set = (patch: Partial<Omit<People.Member, 'key' | 'id'>>): void =>
      tell(People.changeMember(members, key, patch));
    const chassis = Subforms.chassisSchemas(ctx.language);
    const [pickHass, pickFeed] = this._feed(chassis.addCalendar, ctx.language);
    const shown = member.name.trim() === '' && !People.isNameless(member, hass);
    return html`${this._renderPeopleField(
        ctx,
        `quick-setup-name:${key}`,
        chassis.peopleName,
        { name: member.name },
        t('profiles.name'),
        shown ? t('profiles.add.name_from', { name }) : '',
        (value) => set({ name: textOf(value.name) }),
      )}
      ${
        sources.length === 0
          ? nothing
          : ProfilesView.pickedRows(
              sources.map((entity) => {
                const list = TodoList.isListId(entity);
                const label = list
                  ? TodoList.listName(entity, hass)
                  : Entities.entityDisplayName(entity, this.hass);
                return {
                  key: entity,
                  kind: list ? ('list' as const) : ('calendar' as const),
                  name: label,
                  entity,
                  remove: {
                    name: t('profiles.sources.remove', { name: label }),
                    onRemove: () => set({ sources: sources.filter((each) => each !== entity) }),
                  },
                };
              }),
            )
      }
      <ha-form
        class="people-form"
        data-hass=${pickFeed}
        .hass=${pickHass}
        .data=${this._intern('add.pick.data', {})}
        .schema=${chassis.addCalendar}
        .computeLabel=${this._keep('add.pick.label', ctx.language, () => () => t('profiles.pick'))}
        .computeHelper=${this._keep('add.pick.helper', ctx.language, () => () => '')}
        @value-changed=${(event: CustomEvent) => {
          event.stopPropagation();
          const pick = (event.detail?.value as { pick?: unknown } | undefined)?.pick;
          if (typeof pick !== 'string' || pick === '' || sources.includes(pick)) return;
          set({ sources: [...sources, pick] });
        }}
      ></ha-form>
      ${
        others.length === 0
          ? nothing
          : this._renderPeopleField(
              ctx,
              `quick-setup-lane:${key}`,
              Subforms.memberLaneSchema(
                ctx.language,
                others.map((each) => ({
                  value: String(each.key),
                  label: t('quick_setup.people.lane_with', { name: nameOf(each) }),
                })),
                was,
              ),
              {
                lane_with:
                  lane === undefined ? 'own' : typeof lane === 'string' ? 'kept' : String(lane),
              },
              t('profiles.lane'),
              t('quick_setup.people.lane_note'),
              (value) => {
                const next = value.lane_with;
                if (typeof next !== 'string') return;
                set({ lane: next === 'own' ? undefined : next === 'kept' ? was : Number(next) });
              },
            )
      }
      <div class="member-offers">
        ${CalendarView.textButton({
          label: t('profiles.remove', { name }),
          focus: `quick-setup-remove:${key}`,
          onPress: () => {
            tell(People.withoutMember(members, key), undefined);
            this._focusSoon(['[data-focus="quick-setup-other"]']);
          },
        })}
      </div>`;
  }

  /**
   * One of Quick Setup's forms.
   *
   * @param ctx - Current editor context
   * @param key - Its name, which its data is kept under
   * @param schema - Its fields
   * @param data - What they hold
   * @param read - The answers a change of it gives
   * @param options - A frame around it, another path for its strings than Quick Setup's own, and
   *   one helper for its fields where what it says depends on the answers
   * @returns The form
   */
  private _quickSetupForm(
    ctx: SchemaCtx,
    key: string,
    schema: ReadonlyArray<HaFormSchema>,
    data: Record<string, unknown>,
    read: (value: Record<string, unknown>) => Partial<QuickSetup.QuickSetupAnswers>,
    options: {
      readonly boxed?: boolean;
      readonly path?: ReadonlyArray<string>;
      readonly helper?: string;
    } = {},
  ): TemplateResult {
    const { boxed = false, path = QUICK_SETUP_PATH, helper } = options;
    const [hass, feed] = this._feed(schema, ctx.language);
    return html`${keyed(
      key,
      html`<ha-form
        class=${boxed ? 'quick-setup-form boxed' : 'quick-setup-form'}
        data-hass=${feed}
        .hass=${hass}
        .data=${this._intern(`quick_setup.${key}`, data)}
        .schema=${schema}
        .computeLabel=${this._labeler(ctx.language, path)}
        .computeHelper=${this._keep(
          `helper.quick_setup.${key}`,
          [ctx.language, helper],
          () => (field: HaFormSchema) =>
            helper ??
            // What a narrow card opens in is explained above its field, once for the whole part.
            (path[0] === Value.NARROW_KEY && field.name === 'view'
              ? undefined
              : EditorLocalize.lookup(
                  ctx.language,
                  `${EditorLocalize.qualifiedKey(field.name, path)}.helper`,
                )),
        )}
        @value-changed=${(event: CustomEvent) => {
          event.stopPropagation();
          const answers = this._quickSetup?.answers;
          const value = event.detail?.value as Record<string, unknown> | undefined;
          if (answers === undefined || value === undefined) return;
          this._quickSetupAnswer(
            { ...answers, ...read(value) },
            key === 'narrow' ? true : undefined,
          );
        }}
      ></ha-form>`,
    )}`;
  }

  /** Whether what the answers build opens in List with its days in columns. */
  private _startsInColumns(
    built: Record<string, unknown>,
    { layout, mode }: QuickSetup.QuickSetupAnswers,
  ): boolean {
    return ListInColumns.runsInColumns(built, 'card', { layout, mode });
  }

  /**
   * The Layouts step: what a wide card opens in, what a narrow one does, and the toolbar with the
   * layouts its switcher offers, each asked as its own page asks it.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns The step
   */
  private _renderQuickSetupLayouts(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult {
    const t = this._t(ctx);
    const { opening, builtCard: built = opening } = session;
    const merged = { ...Config.DEFAULT_CONFIG, ...built } as unknown as Types.Config;
    const { layout, mode } = answers;
    const answer = (next: QuickSetup.QuickSetupAnswers): void => {
      this._quickSetupAnswer(next, false);
      // Safari focuses no radio on a press, so Escape would close the dialog, not Quick Setup.
      this._keepFocusInQuickSetup();
    };

    const drawings = startOptions(ctx.language, false);
    const layouts = LAYOUT_NAMES.map((each): QuickSetupView.Answer => {
      const word = QuickSetup.pageWord(each);
      return {
        value: each,
        label: t(`view.option.${word}.label`),
        line: t(`view.option.${word}.description`),
        image: drawings.find(({ value }) => value === word)?.image as string | undefined,
      };
    });
    const modes = QuickSetup.modesToOpenIn(opening, answers);
    const { LIST_IN_COLUMNS } = ListInColumns;
    // List's days in columns are a start of their own, right after List.
    const starts = ListInColumns.withColumnsChoice(modes);
    const startName = (each: (typeof starts)[number]) =>
      this._string(ctx, LayoutLines.modeNameKey(layout, LayoutLines.wordOf(each as Mode)));
    const opens = this._startsInColumns(built, answers) ? LIST_IN_COLUMNS : mode;
    const hangs = QuickSetup.asksOfYear(answers.story) && layout === 'year';
    const opensIn = hangs
      ? QuickSetupView.stepPart({
          id: 'hangs',
          title: t('quick_setup.hangs'),
          body: html`${QuickSetupView.answerList(
            'hangs',
            t('quick_setup.hangs'),
            (['planner', 'month_columns'] as const).map((each) => ({
              value: each,
              label: t(`quick_setup.hangs.${each}`),
              line: t(`quick_setup.hangs.${each}.line`),
            })),
            mode,
            (picked) => answer({ ...answers, mode: picked as Mode }),
          )}
          ${this._canPick ? html`<p class="hint">${t('quick_setup.hangs.preview')}</p>` : nothing}`,
        })
      : starts.length < 2
        ? nothing
        : ChipsView.qualifier({
            qualifies: 'quick-setup-mode',
            legend: t('quick_setup.opens_in', {
              layout: t(`view.option.${QuickSetup.pageWord(layout)}.label`),
            }),
            kind: 'radio',
            choices: starts.map((each) => ({
              value: each,
              label: startName(each),
              checked: each === opens,
            })),
            notes:
              layout === 'agenda' && modes.length === 3
                ? [
                    {
                      id: 'quick-setup-modes',
                      text: t(
                        'quick_setup.agenda_modes',
                        Object.fromEntries(starts.map((each) => [each, startName(each)])),
                      ),
                    },
                  ]
                : [],
            onPick: (picked) => answer({ ...answers, ...ListInColumns.startAnswers(picked) }),
          });

    const narrow = Value.narrowFormBlock(merged);
    const narrowFields = this._narrowFields(ctx.language, built);

    return html`${QuickSetupView.stepPart({
      id: 'wide',
      title: t('heading.wide_cards'),
      note: t('quick_setup.wide_note'),
      body: html`${QuickSetupView.answerList(
        'layout',
        t('heading.wide_cards'),
        layouts,
        layout,
        (picked) =>
          answer(QuickSetup.withLayout(opening, answers, picked as (typeof LAYOUT_NAMES)[number])),
      )}
      ${opensIn}`,
    })}
    ${this._renderQuickSetupYear(ctx, built, answers, narrow.view === 'year')}
    ${QuickSetupView.stepPart({
      id: 'narrow',
      title: t('heading.narrow_cards'),
      note: t('quick_setup.narrow_note', { width: String(narrow.below) }),
      body: this._quickSetupForm(
        ctx,
        'narrow',
        narrowFields,
        { view: narrow.view, mode: narrow.mode },
        (value) => QuickSetup.withNarrow(answers, value),
        { path: [Value.NARROW_KEY] },
      ),
    })}
    ${QuickSetupView.stepPart({
      id: 'toolbar',
      title: t('heading_toolbar'),
      body: html`${this._quickSetupForm(
        ctx,
        'toolbar',
        QUICK_SETUP_TOOLBAR_SCHEMA,
        { show_toolbar: answers.toolbar },
        (value) => ({ toolbar: value.show_toolbar === true }),
        {
          boxed: true,
          helper: t('quick_setup.toolbar_controls', {
            controls: EditorLocalize.formatList(
              ctx.language,
              this._toolbarControls(
                ctx,
                { ...merged, toolbar: { ...merged.toolbar, show: true } } as Types.Config,
                built,
                answers,
              ),
              'conjunction',
            ),
          }),
        },
      )}
      ${this._renderQuickSetupSwitcher(ctx, merged, built, answers)}`,
    })}`;
  }

  /**
   * What a year is asked where the card opens in one: which twelve months, in the story of a year, and
   * which calendars it shows, as Year's page asks it.
   *
   * @param ctx - Current editor context
   * @param built - What the answers build
   * @param answers - What Quick Setup has been told
   * @param narrow - Whether a narrow card opens in a year
   * @returns The part, or nothing where neither opens in one or there is nothing to ask
   */
  private _renderQuickSetupYear(
    ctx: SchemaCtx,
    built: Record<string, unknown>,
    answers: QuickSetup.QuickSetupAnswers,
    narrow: boolean,
  ): TemplateResult | typeof nothing {
    const t = this._t(ctx);
    const entries = sourceEntries(built.entities);
    const calendars = yearCalendars(entries, undefined);
    const { firstMonth } = answers;
    const asks = firstMonth !== undefined && (answers.layout === 'year' || narrow);
    if ((answers.layout !== 'year' && !narrow) || (!asks && calendars.length < 2)) return nothing;
    const written = Routing.atPath(built, [LayoutLines.YEAR_KEY], 'sources');
    const shown = yearCalendars(entries, written);
    return QuickSetupView.stepPart({
      id: 'year',
      title: t('view.option.year.label'),
      body: html`${
        asks
          ? ChipsView.qualifier({
              qualifies: 'quick-setup-first-month',
              legend: t('quick_setup.first_month'),
              kind: 'radio',
              choices: (['current', 'january'] as const).map((each) => ({
                value: each,
                label: t(`quick_setup.first_month.${each}`),
                checked: each === firstMonth,
              })),
              onPick: (picked) => {
                this._quickSetupAnswer({
                  ...answers,
                  firstMonth: picked as QuickSetup.FirstMonth,
                });
                this._keepFocusInQuickSetup();
              },
            })
          : nothing
      }
      ${
        calendars.length < 2
          ? nothing
          : ChipsView.qualifier({
              qualifies: 'quick-setup-year-calendars',
              legend: t('year.sources'),
              kind: 'checkbox',
              choices: calendars.map((id) => ({
                value: id,
                label: this._calendarName(id),
                checked: shown.includes(id),
                kept: shown.length === 1 && shown[0] === id ? t('year.sources.kept') : undefined,
              })),
              notes: [{ id: 'quick-setup-year-calendars-note', text: t('year.sources.helper') }],
              onPick: (id) => {
                const sources = sourcesAfter(entries, written, id);
                this._quickSetupAnswer({ ...answers, sources });
                this._keepFocusInQuickSetup();
              },
            })
      }`,
    });
  }

  /**
   * The Shared Screen step: what a screen several people use draws and lets them change, and when it
   * goes back to its start.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @param shared - What it has been told of the shared screen
   * @returns The step
   */
  private _renderQuickSetupShared(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
    shared: QuickSetup.SharedAnswers,
  ): TemplateResult {
    const t = this._t(ctx);
    const { idleReturn, everyDevice, refused } = shared;
    const { minutes } = idleReturn;
    const named = QuickSetup.namedDevices(session.opening) !== undefined;
    const field = Audit.anyField(IdleReturn.RETURN_DEVICES_FIELD, ctx.language);
    return html`<p class="hint">${t('quick_setup.shared_note')}</p>
      ${
        QuickSetup.asksOfYear(answers.story)
          ? nothing
          : this._quickSetupForm(
              ctx,
              'shared',
              QUICK_SETUP_SHARED_SCHEMA,
              { say_now_next: shared.nowNext, lock_lanes: shared.lanesLocked },
              (value) => ({
                shared: {
                  ...shared,
                  nowNext: value.say_now_next === true,
                  lanesLocked: value.lock_lanes === true,
                },
              }),
              { boxed: true },
            )
      }
      ${QuickSetupView.stepPart({
        id: 'return',
        title: t('heading.idle_return'),
        body: html`${this._quickSetupForm(
          ctx,
          'return',
          QUICK_SETUP_RETURN_SCHEMA,
          refused === undefined && minutes === undefined
            ? {}
            : { return_after: refused ?? minutes },
          (value) => ({ shared: QuickSetup.withMinutes(shared, value.return_after ?? undefined) }),
        )}
        ${
          refused === undefined
            ? nothing
            : Wizard.wizardNote(
                IdleReturn.returnsAfter(minutes)
                  ? t('quick_setup.whole_minutes.kept', { count: Number(minutes) })
                  : t('quick_setup.whole_minutes'),
                'quick-setup-note',
              )
        }
        ${
          IdleReturn.returnsAfter(minutes)
            ? html`<p class="answer-question">${t('quick_setup.devices')}</p>
                ${QuickSetupView.answerList(
                  'devices',
                  t('quick_setup.devices'),
                  [
                    {
                      value: 'all',
                      label: t('quick_setup.devices.all'),
                      line: t('quick_setup.devices.all.line'),
                    },
                    {
                      value: 'named',
                      label: t('quick_setup.devices.named'),
                      line: named
                        ? t('quick_setup.devices.kept')
                        : t('quick_setup.devices.named.line', {
                            page: this._pageTitleOf('taps_refresh', ctx),
                            setting: field === undefined ? '' : fieldLabel(field, ctx.language),
                          }),
                    },
                  ],
                  everyDevice === undefined ? '' : everyDevice ? 'all' : 'named',
                  (picked) => {
                    this._quickSetupAnswer({
                      ...answers,
                      shared: QuickSetup.withDevices(session.opening, shared, picked === 'all'),
                    });
                    this._keepFocusInQuickSetup();
                  },
                )}`
            : nothing
        }`,
      })}`;
  }

  /**
   * Narrow Cards' fields for what is built so far, without how narrow is narrow, which stays
   * with that page: the line above them says it. In Home Assistant's own dropdowns, which keep the step
   * short. Kept while the configuration is, as `ha-form` needs.
   */
  private _narrowFields = Helpers.memoizeLast(
    (language: string, built: Record<string, unknown>): ReadonlyArray<HaFormSchema> => {
      const config = { ...Config.DEFAULT_CONFIG, ...built } as unknown as Types.Config;
      return narrowSchema(schemaCtx(config, 'list', language), Todos.todosMixed(config)).flatMap(
        (field) =>
          field.name === 'below' || !('selector' in field) || !('select' in field.selector)
            ? []
            : [
                {
                  ...field,
                  selector: { select: { ...field.selector.select!, mode: 'dropdown' as const } },
                },
              ],
      );
    },
  );

  /**
   * Which start the preview shows, over a step. The preview has one width, so where a narrow card opens
   * in something else a switch says which of the two is drawn and draws the other; it follows what was
   * answered last. Where both open the same, a line says so on the steps about it.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @returns The switch or the line, or nothing where no preview is drawn
   */
  private _renderQuickSetupPreviewLine(
    ctx: SchemaCtx,
    session: QuickSetupSession,
  ): TemplateResult | typeof nothing {
    const { answers, step, showsNarrow = false } = session;
    if (!this._canPick || answers === undefined || step === 'story') return nothing;
    if (answers.calendars.length === 0) return nothing;
    if (answers.narrow?.view === undefined) {
      return step === 'layouts' || step === 'review'
        ? Overview.previewLine(this._string(ctx, 'quick_setup.preview_same'))
        : nothing;
    }
    return this._renderWhichStart(ctx, showsNarrow ? 'narrow' : 'wide', (start) => {
      if (this._quickSetup === undefined) return;
      this._quickSetup = { ...this._quickSetup, showsNarrow: start === 'narrow' };
      this._keepFocusInQuickSetup();
    });
  }

  /**
   * That a year draws no forecast, where the card opens in one and has a weather entity.
   *
   * @param ctx - Current editor context
   * @param opening - The card as Quick Setup opened on it
   * @param answers - What Quick Setup has been told
   * @returns The line, or nothing
   */
  private _renderNoForecast(
    ctx: SchemaCtx,
    opening: Record<string, unknown>,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult | typeof nothing {
    if (answers.layout !== 'year' || answers.weather.trim() === '') return nothing;
    const drawn = QuickSetup.forecastLayout(opening, answers) !== undefined;
    return html`<p class="hint">
      ${this._string(ctx, drawn ? 'quick_setup.no_forecast' : 'quick_setup.no_forecast_at_all', {
        layout: this._string(ctx, 'view.option.year.label'),
      })}
    </p>`;
  }

  /**
   * What a toolbar holds, by the names its settings have.
   *
   * @param ctx - Current editor context
   * @param config - Merged configuration
   * @param built - The same as built
   * @param answers - What Quick Setup has been told
   * @returns The controls, none without a toolbar
   */
  private _toolbarControls(
    ctx: SchemaCtx,
    config: Types.Config,
    built: Record<string, unknown>,
    answers: QuickSetup.QuickSetupAnswers,
  ): string[] {
    const toolbar = Config.resolveToolbar(config);
    if (!toolbar.show) return [];
    return (
      [
        [toolbar.navigation, 'toolbar.navigation'],
        [toolbar.navigation && toolbar.search, 'toolbar.controls.search'],
        [toolbar.addEvent, 'toolbar.controls.add_event'],
        [
          this._quickSetupEntries(config, built).filter(({ pressed }) => pressed).length > 1,
          'toolbar.view_switcher',
        ],
        [toolbar.modeButton, 'toolbar.mode_button'],
        // Drawn from two calendars or lists on (`FilterController.offersFilter`).
        [
          toolbar.legend !== false &&
            answers.calendars.length + Todos.todoSetupOf(config).lists.length > 1,
          'toolbar.legend',
        ],
        [toolbar.reset, 'toolbar.controls.reset'],
        [toolbar.refresh, 'toolbar.controls.refresh'],
        [toolbar.overlay, 'toolbar.controls.overlay'],
      ] as const
    ).flatMap(([on, key]) => (on ? [this._string(ctx, key)] : []));
  }

  /**
   * The entries of the layout switcher, each with whether it is offered.
   *
   * @param merged - What the answers build, over the defaults
   * @param built - The same as built
   * @returns The entries, or none where the toolbar has no switcher
   */
  private _quickSetupEntries(
    merged: Types.Config,
    built: Record<string, unknown>,
  ): ReadonlyArray<Chips.EntryChip> {
    const toolbar = Config.resolveToolbar(merged);
    if (!toolbar.show || !toolbar.viewSwitcher) return [];
    const setup = Todos.todoSetupOf(merged, built);
    return setup.kind === 'none'
      ? Chips.layoutChips(Config.switcherOffers(merged), Routing.switcherStart(merged)).map(
          ({ layout, ...chip }) => ({ entry: layout, ...chip }),
        )
      : Chips.entryChips(Chips.cardSwitcher(merged, setup));
  }

  /**
   * The layouts the switcher offers, while the toolbar shows one: Layout Switcher's own line, answered
   * here.
   *
   * @param ctx - Current editor context
   * @param merged - What the answers build, over the defaults
   * @param built - The same as built
   * @param answers - What Quick Setup has been told
   * @returns The line, one saying the example has no switcher, or nothing without a toolbar
   */
  private _renderQuickSetupSwitcher(
    ctx: SchemaCtx,
    merged: Types.Config,
    built: Record<string, unknown>,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult | typeof nothing {
    const toolbar = Config.resolveToolbar(merged);
    if (!toolbar.show) return nothing;
    if (!toolbar.viewSwitcher) {
      const page = this._pageTitleOf('card_header', ctx);
      return html`<p class="hint">${this._string(ctx, 'quick_setup.no_switcher', { page })}</p>`;
    }
    const chips = this._quickSetupEntries(merged, built);
    return ChipsView.qualifier({
      qualifies: 'card:toolbar.view_switcher',
      legend: this._string(ctx, 'chip.qualifier.layouts'),
      kind: 'checkbox',
      choices: chips.map((chip) => ({
        value: chip.entry,
        label: this._switcherName(chip.entry, ctx),
        checked: chip.pressed,
        kept: chip.kept === undefined ? undefined : this._string(ctx, Chips.KEPT_KEYS[chip.kept]),
        divided: chip.entry === 'todos',
      })),
      onPick: (picked) =>
        this._quickSetupAnswer({
          ...answers,
          layouts: chips
            .filter(({ entry, pressed }) => pressed !== (entry === picked))
            .map(({ entry }) => QuickSetup.yamlWord(entry)),
        }),
    });
  }

  /**
   * The Taps step: whether a press on an event opens it, and what a press on a day does.
   *
   * @param ctx - Current editor context
   * @param answers - What Quick Setup has been told
   * @returns The step
   */
  private _renderQuickSetupTaps(
    ctx: SchemaCtx,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult {
    const t = this._t(ctx);
    const own = QuickSetup.storyTap(answers.story);
    return html`${this._quickSetupForm(
      ctx,
      'taps',
      QUICK_SETUP_TAPS_SCHEMA,
      { event_details: answers.eventDetails },
      (value) => ({ eventDetails: value.event_details === true }),
      { boxed: true },
    )}
    ${QuickSetupView.stepPart({
      id: 'day',
      title: t('quick_setup.day'),
      body: QuickSetupView.answerList(
        'day',
        t('quick_setup.day'),
        QuickSetup.dayTapsFor(answers.story).map((tap) => ({
          value: tap,
          label: this._dayTapName(tap, ctx),
          line: t(tap === 'card' ? `quick_setup.day.card.${own}` : `quick_setup.day.${tap}`),
        })),
        answers.dayTap,
        (picked) => {
          this._quickSetupAnswer({ ...answers, dayTap: picked as QuickSetup.DayTap });
          this._keepFocusInQuickSetup();
        },
      ),
    })}`;
  }

  /**
   * What a press on a day does, as Day Tap Action's dropdown names it.
   *
   * @param tap - The answer
   * @param ctx - Current editor context
   * @returns Its name
   */
  private _dayTapName(tap: QuickSetup.DayTap, ctx: SchemaCtx): string {
    return this._string(
      ctx,
      tap === 'card' ? 'quick_setup.day.card' : `card_action.option.${tap}.label`,
    );
  }

  /**
   * On the calendars step, who stays on the card although this example does not ask for them.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns The line, or nothing where nobody was there before
   */
  private _renderPeopleKept(
    ctx: SchemaCtx,
    { opening, builtCard }: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult | typeof nothing {
    const names = QuickSetup.peopleKept(opening, answers, builtCard ?? opening, this.hass);
    return names.length === 0
      ? nothing
      : Wizard.wizardNote(
          this._string(ctx, 'quick_setup.people.kept', {
            names: EditorLocalize.formatList(ctx.language, names, 'conjunction'),
          }),
          'quick-setup-note quick-setup-kept',
        );
  }

  /**
   * The colors the example gives the calendars chosen, beside their names, under the calendars
   * step, where they can still be changed by choosing others.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns The swatches, or nothing where the example colors none
   */
  private _renderStoryColors(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult | typeof nothing {
    const colored = QuickSetup.storyColors(session.opening, answers);
    if (colored.length === 0) return nothing;
    return html`<div class="quick-setup-colors">
      <p class="hint">${this._string(ctx, 'quick_setup.review.colors')}</p>
      ${QuickSetupView.swatches(
        colored.map(({ calendar, color }) => ({
          name: Entities.entityDisplayName(calendar, this.hass),
          color,
        })),
      )}
    </div>`;
  }

  /**
   * What Apply will do, said plainly: the example, calendars, colors, layouts with their days and
   * Grid's hours, what the card opens full size with, title and weather it leaves, and on a card
   * with settings each one it replaces, none of them folded.
   *
   * @param ctx - Current editor context
   * @param session - The run in progress
   * @param answers - What Quick Setup has been told
   * @returns The review
   */
  private _renderQuickSetupReview(
    ctx: SchemaCtx,
    session: QuickSetupSession,
    answers: QuickSetup.QuickSetupAnswers,
  ): TemplateResult {
    const t = (key: string, values?: Words): string => this._string(ctx, key, values);
    const name = (calendar: string): string => Entities.entityDisplayName(calendar, this.hass);
    const list = (items: ReadonlyArray<string>): string =>
      EditorLocalize.formatList(ctx.language, items, 'conjunction');
    const none = t('quick_setup.review.none');
    const { builtCard: built = session.opening } = session;
    const merged = LayoutLines.drawn({
      ...Config.DEFAULT_CONFIG,
      ...built,
    } as unknown as Types.Config);
    const opensInYear = answers.layout === 'year';
    const view = opensInYear ? 'year' : this._viewForConfig(merged);
    const entries = this._quickSetupEntries(merged, built).filter(({ pressed }) => pressed);
    const colored = QuickSetup.storyColors(session.opening, answers).map(({ calendar, color }) => ({
      name: name(calendar),
      color,
    }));
    const weather = answers.weather.trim();
    // Every layout the card can show, the one it opens in first, each with its own day count:
    // Month draws its six weeks whatever the count says, and Year its twelve months.
    // The card reads a year's own `view` as List, which nobody reaches unless something leads there.
    const reached = ViewConfig.reachableViews(merged);
    const leadsToList =
      !opensInYear ||
      entries.some(({ entry }) => entry === 'agenda') ||
      answers.narrow?.view === 'agenda' ||
      (reached.includes('grid') && ViewConfig.resolveMinDaysFallback(merged, 'grid') !== 'cramp');
    const layouts = [
      view,
      ...reached.filter(
        (each) => each !== view && (leadsToList || Workspace.scopeOf(each) !== 'agenda'),
      ),
    ];
    const gridOpensIn =
      answers.layout === 'time_grid' ? answers.mode : QuickSetup.gridOpensIn(built);
    const daysOf = (config: Types.Config, each: Types.EffectiveView): number | undefined =>
      each === 'month' || each === 'year'
        ? undefined
        : ViewConfig.resolveEffectiveConfig(config, each).days_to_show;
    const wholeYear = layouts.includes('year') && QuickSetup.showsWholeYear(built);
    // A layout as the card draws it: its days, and Grid's hours, which decide what it shows.
    const layoutLine = (config: Types.Config, each: Types.EffectiveView): string => {
      const days = daysOf(config, each);
      const parts = [this._layoutName(ctx)(each)];
      if (each === 'grid' && gridOpensIn === 'day') {
        parts.push(this._modeName({ layout: 'time_grid', mode: 'day' }, ctx));
      } else if (days !== undefined) {
        parts.push(
          days === 1
            ? t('quick_setup.review.days_one')
            : t('quick_setup.review.days', { count: days }),
        );
      }
      if (each === 'grid') {
        const [from, until] = QuickSetup.gridHours(config, this.hass);
        parts.push(t('quick_setup.review.hours', { from, until }));
      }
      if (each === 'year' && config === merged && wholeYear) {
        parts.push(t('quick_setup.review.whole_year'));
      }
      return parts.join(Summary.SUMMARY_SEPARATOR);
    };
    // What the card opens full size with, which the preview never opens.
    const fullSize = QuickSetup.opensFullSize(built) ? FullSize.fullSizePreview(built) : undefined;
    const showsGrid = layouts.includes('grid') || fullSize?.view === 'grid';
    const hoursNote = t('quick_setup.review.hours_note', { layout: this._layoutName(ctx)('grid') });
    // Show Toolbar turns on every control the example's toolbar holds, not the switcher alone.
    const controls = this._toolbarControls(ctx, merged, built, answers);
    const placed = (place: QuickSetupReview.Place): string | undefined =>
      place.length === 0 ? undefined : place.map((key) => t(key)).join(' › ');
    const at = (field: FieldId) => QuickSetupReview.placeOf(field);
    const profiles = [CALENDARS_BLOCK.titleKey];
    const narrow = QuickSetup.narrowOpensIn(built);
    const opensIn = (word: string, mode: string | undefined): string =>
      [t(`view.option.${word}.label`), ...(mode === undefined ? [] : [mode])].join(
        Summary.SUMMARY_SEPARATOR,
      );
    // Each answer under the page it is changed on later, those of one page together.
    type Row = readonly [QuickSetupReview.Place, string, string | TemplateResult];
    const { shared, firstMonth } = answers;
    const asksYear = answers.layout === 'year' || narrow?.view === 'year';
    const yearNames = yearCalendars(
      sourceEntries(built.entities),
      Routing.atPath(built, [LayoutLines.YEAR_KEY], 'sources'),
    );
    const yearRows: Row[] = asksYear
      ? [
          ...(firstMonth === undefined
            ? []
            : [
                [
                  at('card:year.start_month' as FieldId),
                  t('quick_setup.first_month'),
                  t(`quick_setup.first_month.${firstMonth}`),
                ] as Row,
              ]),
          [
            at(YEAR_SOURCES),
            t('year.sources'),
            yearNames.length === new Set(answers.calendars).size
              ? t('year.sources.every')
              : list(yearNames.map(name)),
          ],
        ]
      : [];
    const { idleReturn = {}, everyDevice = undefined } = shared ?? {};
    const returnRow = (): string | TemplateResult => {
      const minutes = Number(idleReturn.minutes);
      if (!IdleReturn.returnsAfter(idleReturn.minutes)) return none;
      const parts = list(
        (IdleReturn.idleReturnFormBlock(idleReturn).to as string[]).map((part) =>
          t(`idle_return.to.option.${part}.label`),
        ),
      );
      const where =
        everyDevice === true
          ? 'returns_all'
          : IdleReturn.holdsConditions(idleReturn.devices)
            ? 'returns_some'
            : 'returns_none';
      return html`<ul class="quick-setup-layouts">
        <li>
          ${
            minutes === 1
              ? t('quick_setup.review.returns_one', { parts })
              : t('quick_setup.review.returns', { count: minutes, parts })
          }
        </li>
        <li>${t(`quick_setup.review.${where}`)}</li>
      </ul>`;
    };
    const asksDays = shared !== undefined && !QuickSetup.asksOfYear(answers.story);
    const actionRow = (
      key: 'tap_action' | 'event_hold_action',
      field: FieldId,
      term: string,
    ): Row[] => {
      const written = built[key];
      const action = Helpers.isConfigBlock(written) ? String(written.action) : 'none';
      return action === 'none' ? [] : [[at(field), term, t(`card_action.option.${action}.label`)]];
    };
    const colors: Row[] = [
      [profiles, t('quick_setup.review.colors'), QuickSetupView.swatches(colored)],
    ];
    const asksPeople = QuickSetup.hasPeople(answers);
    const answered: ReadonlyArray<Row> = [
      [[], t('quick_setup.review.example'), t(`quick_setup.story.${answers.story}`)],
      ...(asksPeople
        ? [
            [
              profiles,
              t('quick_setup.people'),
              QuickSetupView.swatches(this._quickSetupHolders(ctx, session, answers)),
            ] as Row,
          ]
        : [
            [profiles, t('quick_setup.review.calendars'), list(answers.calendars.map(name))] as Row,
            ...(colored.length > 0 ? colors : []),
          ]),
      [
        QuickSetupReview.startPlace(),
        t('heading.wide_cards'),
        opensIn(
          QuickSetup.pageWord(answers.layout),
          this._startsInColumns(built, answers)
            ? this._inColumnsName(ctx)
            : this._modeName({ layout: answers.layout, mode: answers.mode }, ctx),
        ),
      ],
      [
        at('card:narrow.view'),
        t('heading.narrow_cards'),
        narrow === undefined
          ? t('narrow.view.option.same.label')
          : narrow.view === 'todos'
            ? opensIn(narrow.view, undefined)
            : opensIn(
                QuickSetup.pageWord(narrow.view),
                this._modeName({ layout: narrow.view, mode: narrow.mode! }, ctx),
              ),
      ],
      ...(entries.length > 1
        ? [
            [
              at('card:toolbar.view_switcher_layouts'),
              t('chip.qualifier.layouts'),
              list(entries.map(({ entry }) => this._switcherName(entry, ctx))),
            ] as Row,
          ]
        : []),
      ...yearRows,
      [
        at('content:days_to_show'),
        layouts.length > 1 ? t('quick_setup.review.layouts') : t('quick_setup.review.layout'),
        layouts.length > 1
          ? html`<ul class="quick-setup-layouts">
              ${layouts.map((each) => html`<li>${layoutLine(merged, each)}</li>`)}
            </ul>`
          : layoutLine(merged, view),
      ],
      [at('card:title'), t('quick_setup.review.title'), answers.title.trim() || none],
      [
        at('card:toolbar.show'),
        t('quick_setup.review.toolbar'),
        controls.length > 0 ? list(controls) : none,
      ],
      ...(asksDays
        ? [
            [
              at('card:now_next'),
              t('heading.now_next'),
              t(shared.nowNext ? 'summary.on' : 'summary.off'),
            ] as Row,
          ]
        : []),
      [
        at('weather:weather_entity'),
        t('quick_setup.review.weather'),
        weather === '' ? none : name(weather),
      ],
      ...actionRow('tap_action', 'actions:tap_action', t('quick_setup.review.card')),
      [
        at('actions:event_tap_action'),
        t('quick_setup.review.event'),
        answers.eventDetails ? t('card_action.option.details.label') : none,
      ],
      ...actionRow('event_hold_action', 'actions:event_hold_action', t('quick_setup.review.hold')),
      [at('actions:day_tap_action'), t('quick_setup.day'), this._dayTapName(answers.dayTap, ctx)],
      ...(shared === undefined
        ? []
        : [[at(IdleReturn.RETURN_MINUTES_FIELD), t('heading.idle_return'), returnRow()] as Row]),
      ...(fullSize === undefined
        ? []
        : [
            [
              at('actions:overlay.view'),
              t('quick_setup.review.full_size'),
              layoutLine(
                { ...Config.DEFAULT_CONFIG, ...fullSize.config } as unknown as Types.Config,
                fullSize.view,
              ),
            ] as Row,
          ]),
    ];
    const groups: QuickSetupView.ReviewGroup[] = [];
    for (const [place, term, value] of answered) {
      const before = groups[groups.length - 1];
      const words = placed(place);
      if (before !== undefined && before.place === words) {
        groups[groups.length - 1] = { ...before, rows: [...before.rows, [term, value]] };
      } else groups.push({ place: words, rows: [[term, value]] });
    }
    const others = QuickSetupReview.otherWritten(built, [
      ...(asksYear ? ['year.sources', ...(answers.layout === 'year' ? ['year.start'] : [])] : []),
      ...(asksYear && firstMonth !== undefined ? ['year.start_month'] : []),
      // The row of the layouts says it, as All twelve months in view.
      ...(wholeYear ? ['year.scroll'] : []),
      ...(asksDays ? ['now_next'] : []),
      ...(shared === undefined ? [] : ['idle_return']),
    ]);
    const otherGroups = [...new Set(others.map(({ place }) => placed(place)))].map((each) => ({
      place: each,
      rows: others
        .filter(({ place }) => placed(place) === each)
        .map((written) => {
          const { setting, word } = this._lineWords(written, ctx, true);
          return [setting, word(written.line.value)] as const;
        }),
    }));
    const replaced = QuickSetup.replacements(session.opening, built);

    return html`
      <p class="hint">${t('quick_setup.review.places')}</p>
      <div class="wizard-card">${QuickSetupView.reviewGroups(groups)}</div>
      ${
        asksPeople
          ? this._renderWidened(
              ctx,
              session,
              QuickSetup.memberProfiles(session.opening, answers, this.hass),
            )
          : nothing
      }
      ${showsGrid ? html`<p class="hint">${hoursNote}</p>` : nothing}
      ${this._renderNoForecast(ctx, session.opening, answers)}
      ${
        fullSize !== undefined
          ? html`<p class="hint">${t('quick_setup.review.full_size_note')}</p>`
          : nothing
      }
      ${
        replaced.length > 0
          ? html`<div class="quick-setup-replaced wizard-card" data-quick-setup-replaced>
              <p class="quick-setup-replaces" id="quick-setup-replaces">
                ${
                  replaced.length === 1
                    ? t('quick_setup.review.replaces_one')
                    : t('quick_setup.review.replaces', { count: replaced.length })
                }
              </p>
              <ul aria-labelledby="quick-setup-replaces" tabindex="-1">
                ${replaced.map((each) => {
                  const [setting, change] = this._replacementParts(each, built, ctx);
                  // The hidden ": " keeps the row one phrase to assistive technology.
                  return html`<li>
                    <span>${setting}</span><span class="visually-hidden">: </span
                    ><span class="quick-setup-change">${change}</span>
                  </li>`;
                })}
              </ul>
            </div>`
          : nothing
      }
      ${
        others.length > 0
          ? QuickSetupView.foldedPart(
              'others',
              t('quick_setup.review.others', { count: others.length }),
              QuickSetupView.reviewGroups(otherGroups),
            )
          : nothing
      }
      ${QuickSetupView.foldedPart(
        'yaml',
        t('quick_setup.review.yaml'),
        QuickSetupView.yamlBlock(
          QuickSetupReview.yamlText(this._quickSetupWrites(session)),
          t('quick_setup.review.yaml'),
        ),
      )}
      <p class="hint">${t('quick_setup.review_keeps')}</p>
    `;
  }

  /**
   * One setting Apply replaces, as its name and its change: "Days To Show" and "7 → 3", "Title: Everything → None" or "Day
   * Spacing in List: 12px → 10px", its values worded as its control words them. Where Apply leaves no
   * line, the change names what applies then.
   *
   * @param replacement - The setting
   * @param built - What Apply writes
   * @param ctx - Schema context
   * @returns The setting's name, and its change
   */
  private _replacementParts(
    replacement: QuickSetup.Replacement,
    built: Readonly<Record<string, unknown>>,
    ctx: SchemaCtx,
  ): readonly [string, string] {
    const { line, next } = replacement;
    const { setting, word } = this._lineWords(replacement, ctx);
    const from = word(line.value);
    if (next !== undefined && next !== null && next !== '') {
      return [setting, `${from} → ${word(next)}`];
    }
    if (line.path[line.path.length - 1] === 'title') {
      return [setting, `${from} → ${this._string(ctx, 'quick_setup.review.none')}`];
    }
    const applies = this._defaultWord(replacement, built, ctx);
    // Written out at its default, it says the same after: that the line goes is all that changes.
    const to =
      applies === undefined || applies === from
        ? this._string(ctx, 'quick_setup.review.default')
        : applies;
    return [setting, `${from} → ${to}`];
  }

  /**
   * What a setting is once Apply leaves no line of it, in the words its folded row would have.
   *
   * @param replacement - The setting
   * @param built - What Apply writes
   * @param ctx - Schema context
   * @returns The words, or undefined where no field words it: a full-size line, or the toolbar's own
   *   buttons
   */
  private _defaultWord(
    { line, group }: QuickSetup.Replacement,
    built: Readonly<Record<string, unknown>>,
    ctx: SchemaCtx,
  ): string | undefined {
    if (line.path[0] === FullSize.FULL_SIZE_KEY || line.field === undefined) return undefined;
    const field = Audit.anyField(line.field, ctx.language);
    if (field === undefined) return undefined;
    const { edited, workspace = group.kind === 'agenda' ? 'list' : group.workspace } = line;
    const whole = {
      ...Config.DEFAULT_CONFIG,
      ...Value.dayTapShown(built),
      ...built,
    } as unknown as Types.Config;
    const { config } =
      edited === undefined
        ? { config: whole }
        : seenState(whole, { ...built }, {}, edited.layout, edited.mode);
    const value = Routing.atPath(
      Routing.workspaceFormData(config, workspace),
      field.dataPath,
      field.node.name,
    );
    if (value === undefined || value === null || value === '') {
      return Unset.unsetWord(
        field.id,
        (key, values) => this._string(ctx, key, values),
        (name) => this._string(ctx, name),
        this._todayTile(config),
        { workspace, config },
      );
    }
    return (
      Summary.wordValue(field, value, ctx.language, this._describe) ??
      (typeof value === 'object' ? undefined : String(value))
    );
  }

  /**
   * A stored line in the review's words: its setting's name, with the layout it is for, "Day Spacing
   * in List", and how its control words a value of it.
   *
   * @param written - The line and its group
   * @param ctx - Schema context
   * @param placed - Whether a heading names its layout already, so only one of its modes is named
   * @returns The name, and the wording of a value
   */
  private _lineWords(
    { line, group }: Pick<QuickSetup.Replacement, 'line' | 'group'>,
    ctx: SchemaCtx,
    placed = false,
  ): { readonly setting: string; readonly word: (value: unknown) => string } {
    const t = (key: string, values?: Words): string => this._string(ctx, key, values);
    const field = line.field === undefined ? undefined : Audit.anyField(line.field, ctx.language);
    const word = (value: unknown): string => {
      if (line.page !== undefined) {
        return Audit.buttonNames(value, t('toolbar.buttons.untitled'));
      }
      if (full !== undefined) return full(value).value;
      return field === undefined ? Audit.plainValue(value) : this._auditWord(field, value, ctx);
    };
    const full =
      line.alsoForFullSize === undefined
        ? undefined
        : (value: unknown) =>
            this._fullSizeLineWords({ text: line.text, value }, line.alsoForFullSize!, ctx);
    const label =
      full !== undefined
        ? full(line.value).label
        : line.page !== undefined
          ? t('toolbar.buttons.heading')
          : field === undefined
            ? line.text
            : fieldLabel(field, ctx.language);
    const mode = LayoutLines.oneMode(line.edited);
    const layout =
      field === undefined
        ? undefined
        : placed
          ? mode && this._modeName(mode, ctx)
          : group.kind === 'agenda'
            ? t('view.option.agenda.label')
            : line.forMode !== undefined
              ? this._monthModeName(line.forMode, ctx)
              : group.kind === 'layout'
                ? this._layoutName(ctx)(group.workspace)
                : undefined;
    const named = layout === undefined ? label : t('audit.in_layout', { label, layout });
    // The card's own line of the same setting may be on the list as well.
    const setting =
      line.path[0] === FullSize.FULL_SIZE_KEY
        ? t('quick_setup.review.at_full_size', { setting: named })
        : named;
    return { setting, word };
  }

  /** Opens Quick Setup on the card as it is now. */
  private _openQuickSetup = (): void => {
    this._cancelSplit(false);
    this._quickSetup = {
      opening: structuredClone(this._rawConfig),
      openingSnapshot: this._snapshot(),
      step: 'story',
      cardId: withCardId(this._rawConfig).card_id,
      found: { upgradeAvatars: new Set(this._upgradeAvatars) },
    };
    this._startQuickSetupStep();
  };

  /**
   * Puts focus on Quick Setup's heading once a step renders, where focus is not in the editor:
   * Safari does not focus a button on click, so Escape would otherwise reach no listener of the
   * editor's. Where focus is on Next or Back, it stays there.
   */
  private _keepFocusInQuickSetup(): void {
    void this.updateComplete.then(() => {
      if ((this.renderRoot as ShadowRoot).activeElement !== null) return;
      Focus.focusFirst(this.renderRoot, ['.quick-setup-title']);
    });
  }

  /**
   * Moves Quick Setup to another step.
   *
   * @param step - The step to show
   */
  private _quickSetupGo(step: QuickSetup.QuickSetupStep): void {
    if (this._quickSetup === undefined) return;
    const { answers } = this._quickSetup;
    this._quickSetup = {
      ...this._quickSetup,
      step,
      ...(answers?.shared !== undefined && {
        answers: { ...answers, shared: QuickSetup.settledMinutes(answers.shared) },
      }),
    };
    this._startQuickSetupStep();
  }

  /**
   * Shows a step from its start, with focus on its heading, which reads its step line: what was pressed to get to it, Next at the end of a long step or the
   * row under More, can lie far down.
   */
  private _startQuickSetupStep(): void {
    void this.updateComplete.then(() => {
      Focus.focusFirst(this.renderRoot, ['.quick-setup-title']);
      const step = this.renderRoot.querySelector('.quick-setup');
      if (step !== null) Focus.keepInView(this, step);
    });
  }

  /**
   * Starts from a story, keeping what the user already told Quick Setup about this card.
   *
   * @param id - The story picked
   */
  private _pickStory(id: StoryId): void {
    const session = this._quickSetup;
    if (session === undefined) return;
    this._quickSetupAnswer(
      QuickSetup.answersForStory(session.answers, id, session.opening, this.hass?.states),
    );
    // Safari focuses no radio on a press, so Escape would close the dialog, not Quick Setup.
    this._keepFocusInQuickSetup();
  }

  /**
   * Records new answers and shows them in the preview.
   *
   * The preview is rebuilt from the configuration Quick Setup opened on, and drawn by the card
   * alone (`preview.ts`): Home Assistant is told of nothing until Apply.
   *
   * @param answers - What Quick Setup has now been told
   * @param ofNarrow - Whether it was told what a narrow card opens in or what a wide one does, which
   *   the preview then shows; what it showed for any other answer
   */
  private _quickSetupAnswer(answers: QuickSetup.QuickSetupAnswers, ofNarrow?: boolean): void {
    const session = this._quickSetup;
    if (session === undefined) return;

    const preview = QuickSetup.buildQuickSetupConfig(session.opening, answers, {
      ...session.found,
      hass: this.hass,
    });
    this._quickSetup = {
      ...Preview.withPreview(session, preview),
      answers,
      builtCard: preview,
      showsNarrow: (ofNarrow ?? session.showsNarrow) === true && answers.narrow?.view !== undefined,
    };
  }

  /**
   * Runs a press of Quick Setup's Cancel or Apply, which takes away the button that held focus,
   * and puts focus back on Quick Setup's button where it fell to nothing, as Escape does; an
   * Apply's status line takes it first. Focus a mouse press left on a control outside the editor,
   * as Safari's does, stays there.
   *
   * @param run - The press's action
   */
  private _keepFocusAsQuickSetupCloses(run: () => void): void {
    const deepActive = (): Element | null => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active;
    };
    run();
    if (this._quickSetup !== undefined) return;
    void this.updateComplete.then(() => {
      // The review was long: the overview shows from its top, where Apply says what it did.
      const top = this.renderRoot.querySelector('.card-config');
      if (top !== null) Focus.keepInView(this, top);
      const now = deepActive();
      if (now !== null && now !== document.body && now !== this) return;
      Focus.focusFirst(this.renderRoot, QUICK_SETUP_OPENER);
    });
  }

  /**
   * Closes Quick Setup. Its preview goes as the editor next draws (`_syncPreview`): Home Assistant and
   * the editor still hold the card as Quick Setup opened on it.
   */
  private _cancelQuickSetup = (): void => {
    this._quickSetup = undefined;
  };

  /**
   * Writes what Quick Setup built and returns to the panels, with that as the authored truth, as
   * one undo step from the card as Quick Setup opened on it, and leaves the line "Applied Family
   * Hub · Undo".
   *
   * Like a migration's adoption: everything the editor keeps about the YAML it last saw is reset
   * to the new configuration, before Home Assistant echoes it.
   */
  private _applyQuickSetup = (): void => {
    const session = this._quickSetup;
    if (session?.answers === undefined || session.answers.calendars.length === 0) return;
    const ctx = this._ctx;
    const story = this._string(ctx, `quick_setup.story.${session.answers.story}`);
    const applied = this._commit(
      this._string(ctx, 'history.apply', { story }),
      undefined,
      () => this._applyStory(session),
      undefined,
      session.openingSnapshot,
    );
    // An Apply that changed nothing is no step, and its line would offer to undo another.
    if (!applied) return;
    this._showStatus(
      { kind: 'story', text: this._string(ctx, 'status.applied', { story }), at: 0 },
      this._string(ctx, 'announce.applied', { story }),
    );
  };

  /**
   * What Apply writes, as Home Assistant stores it.
   *
   * @param session - The run
   * @returns The configuration
   */
  private _quickSetupWrites({
    builtCard: built,
    cardId,
  }: QuickSetupSession): Record<string, unknown> {
    return Profiles.toNested({ ...built, card_id: cardId });
  }

  /**
   * `_applyQuickSetup`'s change itself.
   *
   * @param session - The run being applied
   */
  private _applyStory(session: QuickSetupSession): void {
    if (session.answers === undefined) return;

    // The working form of exactly what is sent (backlog item 821), so the editor holds the
    // entries in the order, and under the profiles, that Home Assistant's echo will hand back.
    const nested = this._quickSetupWrites(session);
    const stored = Profiles.toWorking(nested);
    this._quickSetup = undefined;
    this._banner = false;
    // Quick Setup keeps every block of each calendar it keeps, in order, as the picker does.
    this._carryEntryKeys(Array.isArray(stored.entities) ? stored.entities : []);
    this._adopt(stored);
    this._authoredRootKeys = new Set(Object.keys(stored));
    this._pending = {};

    this._lastDispatched = nested;
    this._dispatchConfig(this._lastDispatched);
  }

  /**
   * Lists the options written where the card ignores them, with a way to move each one.
   *
   * Read from the configuration as the YAML holds it, through the rule the card's own warnings
   * use, and never filtered by search, Customized Only or Essentials Only: it is about what the
   * card is doing with the YAML, not about which controls are on show. A Move button appears for
   * each place that holds no value for the option yet; where one does, moving would replace
   * something the user wrote, so it is named and left for them (backlog item 192).
   *
   * @param ctx - Current editor context
   * @returns The notice, or nothing when every option is where it works
   */
  private _renderMisplaced(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const raw = this._rawConfig;
    const findings = Misplaced.misplacedIn(raw);
    if (findings.length === 0) return nothing;

    const placeName = (place: Misplaced.Place): string => {
      if (place === null) return this._string(ctx, 'misplaced.top_level');
      const view = Misplaced.viewForBlock(place);
      return view === undefined ? place : this._layoutTitle(view, ctx);
    };
    const places = (to: ReadonlyArray<Misplaced.Place>): string =>
      EditorLocalize.formatList(ctx.language, to.map(placeName));

    return html`
      <div class="misplaced-options" data-misplaced-options role="status">
        <strong>${this._string(ctx, 'misplaced.title')}</strong>
        <div>${this._string(ctx, 'misplaced.message')}</div>
        <ul>
          ${findings.map(
            (finding) => html`
              <li data-misplaced=${Misplaced.pathOf(finding)}>
                <code
                  >${LayoutLines.yamlLine(raw, Misplaced.pathOf(finding).split('.')).join('.')}</code
                >
                <span
                  >${interpolate(this._string(ctx, `misplaced.${finding.kind.replace('-', '_')}`), {
                    places: places(finding.to),
                  })}</span
                >
                ${finding.to.map((to) =>
                  Misplaced.isFree(raw, finding.key, to)
                    ? html`<button
                        type="button"
                        class="text-button"
                        @click=${() => this._moveMisplaced(finding, to)}
                      >
                        ${this._string(ctx, 'misplaced.move', {
                          place: placeName(to),
                        })}
                      </button>`
                    : html`<span class="misplaced-taken"
                        >${this._string(ctx, 'misplaced.taken', {
                          place: placeName(to),
                        })}</span
                      >`,
                )}
              </li>
            `,
          )}
        </ul>
      </div>
    `;
  }

  /**
   * The overview's notices row, where the YAML holds options the card ignores or options v3.0.0
   * removed: "Options the Card Ignores: 2 · Old Options: 1", opening the notices page.
   *
   * @param ctx - Schema context
   * @returns The row, or nothing
   */
  private _renderNoticesRow(ctx: SchemaCtx): TemplateResult | typeof nothing {
    const t = this._t(ctx);
    const parts = [
      [t('notices.ignored'), Misplaced.misplacedIn(this._rawConfig).length],
      [t('notices.old'), Deprecated.oldOptions(this._rawConfig).length],
    ] as const;
    const title = parts
      .filter(([, count]) => count > 0)
      .map(([words, count]) => interpolate(words, { count: count }))
      .join(Summary.SUMMARY_SEPARATOR);
    return title
      ? Overview.navRow({ key: 'notices', iconPath: mdiInformationOutline, title }, () =>
          this._open({ kind: 'notices' }, 'notices'),
        )
      : nothing;
  }

  /**
   * The notices page: the options the card ignores, each with its Move, then each option v3.0.0
   * removed with its replacement and Move to it, which the next change would otherwise remove.
   *
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderNotices(ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const raw = this._rawConfig;
    const old = Deprecated.oldOptions(raw);
    const labelOf = (option: Deprecated.OldOption): string => {
      const id = Audit.fieldFor(option.to, option.entry === undefined ? 'shared' : 'calendar');
      const field = id && Audit.anyField(id, ctx.language);
      return field ? fieldLabel(field, ctx.language) : option.to;
    };
    return html`<div class="page" data-page="notices">
      ${PageView.pageHead(
        t('misplaced.title'),
        t,
        this._back,
        this._renderHeadActions(ctx, t('misplaced.title')),
        '',
      )}
      ${this._renderPickBanner(ctx)} ${this._renderReturn(ctx)} ${this._renderMisplaced(ctx)}
      ${
        old.length > 0
          ? PageView.headingBlock({
              title: t('notices.old_title'),
              key: 'old',
              helper: t('notices.old_note'),
              body: html`<ul class="old-options">
                ${old.map((option) => {
                  const label = labelOf(option);
                  return html`<li data-old=${option.path}>
                    <code>${option.path}</code>
                    <span>${t('notices.replaced', { label })}</span>
                    ${
                      Deprecated.canMove(raw, option)
                        ? html`<button
                            type="button"
                            class="text-button"
                            @click=${() => this._moveOld(option)}
                          >
                            ${t('misplaced.move', { place: label })}
                          </button>`
                        : html`<span class="misplaced-taken"
                            >${t('misplaced.taken', { place: label })}</span
                          >`
                    }
                  </li>`;
                })}
              </ul>`,
            })
          : nothing
      }
      ${PageView.footBack(t, this._back, docsUrl('notices'))}
    </div>`;
  }

  /** Stored Settings' groups, made again only when what they read moves. */
  private _audit = Helpers.memoizeLast(
    (
      raw: Readonly<Record<string, unknown>>,
      config: Types.Config,
      pending: Readonly<Record<string, string>>,
      keys: string,
      lists: string,
    ): Audit.AuditGroup[] =>
      Audit.auditGroups({
        raw,
        config,
        pending,
        entryKeys: keys === '' ? [] : keys.split(',').map(Number),
        listKeys: lists === '' ? [] : lists.split(',').map(Number),
        byLayout: true,
      }),
  );

  /**
   * Stored Settings' groups, for the YAML as it stands.
   *
   * @returns The groups
   */
  private _auditGroups(): Audit.AuditGroup[] {
    const keys = this._entryKeysFor((this._config!.entities ?? []).length);
    const lists = this._todoListState().keys;
    return this._audit(this._rawConfig, this._config!, this._pending, keys.join(), lists.join());
  }

  /**
   * Stored Settings: every stored line, grouped as Whole Card, All Layouts, each layout, each
   * calendar, each to-do list, Full Size and the lines kept as written. Each line is one button
   * opening a strip with Change Here, which mounts its field's control in place and writes where
   * the line lives, Open in its page, and Reset or Remove; Reset All per layout. Full Size leads to
   * Full-Size Settings, and words the lines that page lists under Also Set for Full Size as it
   * does, its Not in Use tags included, read-only here as they were among the lines kept as
   * written. The lines kept as written
   * are read-only.
   *
   * @param ctx - Schema context
   * @returns The page
   */
  private _renderAudit(ctx: SchemaCtx): TemplateResult {
    const t = this._t(ctx);
    const config = this._config as unknown as Record<string, unknown>;
    const groups = [...this._auditGroups()];
    const edit = this._auditEdit;
    if (edit && !groups.some((group) => group.lines.some((line) => line.text === edit.line.text))) {
      const at = groups.findIndex(
        (group) =>
          group.kind === edit.group.kind &&
          group.workspace === edit.group.workspace &&
          group.key === edit.group.key,
      );
      if (at < 0) groups.push({ ...edit.group, lines: [edit.line] });
      else groups[at] = { ...groups[at], lines: [...groups[at].lines, edit.line] };
    }
    const status = (key: string): TemplateResult | typeof nothing =>
      this._status?.kind === 'audit' && this._status.group === key
        ? this._renderStatus(ctx, ['audit'])
        : nothing;
    const view = (group: Audit.AuditGroup): TemplateResult => {
      const key = this._auditGroupKey(group);
      const rows = [
        status(key),
        ...group.lines.map((line) => this._auditRow(line, group, key, ctx)),
      ];
      if (group.kind === 'profile') {
        const id = group.profile!;
        const profile = this._profileList().find((each) => each.id === id);
        const name = profile === undefined ? id : this._profileName(profile);
        return AuditView.auditGroup({
          key,
          title: name,
          sub: true,
          color: this._profileColorOf(profile),
          ...(group.lines.length > 0 ? { note: t('audit.profile_note') } : {}),
          action: {
            label: t('audit.go_to', { name }),
            focus: `audit-profile:${id}`,
            onPress: () => this._open({ kind: 'profile', id }, `audit-profile:${id}`),
          },
          rows,
        });
      }
      if (group.kind === 'todo_list') {
        const list = group.key!;
        const name = this._listName(list);
        const entity = TodoList.entityOf(this._todoListEntry(list));
        return AuditView.auditGroup({
          key,
          title: name,
          sub: true,
          color:
            typeof entity === 'string'
              ? this._profileColorOf(Profiles.ownerOfList(config, entity))
              : undefined,
          action: {
            label: t('audit.go_to_list', { name }),
            focus: `audit-list:${list}`,
            onPress: () => this._open({ kind: 'todo_list', key: list }, `audit-list:${list}`),
          },
          rows,
        });
      }
      const entry = group.kind === 'entry' ? group.key! : undefined;
      if (entry !== undefined) {
        const name = this._entryName(entry);
        const stored = this._entryOf(entry);
        return AuditView.auditGroup({
          key,
          title: name,
          sub: true,
          color: stored === undefined ? undefined : this._auditEntryColor(entry, stored),
          badge: stored === undefined ? undefined : this._rowBadge(stored),
          action: {
            label: t('audit.go_to', { name }),
            focus: `audit-entry:${entry}`,
            onPress: () => this._open({ kind: 'entry', key: entry }, `audit-entry:${entry}`),
          },
          rows,
        });
      }
      if (group.kind === 'full_size') {
        const page = t('page.full_size');
        return AuditView.auditGroup({
          key,
          title: t('overview.full_size'),
          note: t('audit.full_size_note'),
          action: {
            label: t('audit.go_to', { name: page }),
            focus: 'audit-full-size',
            onPress: () => this._open({ kind: 'page', page: 'full_size' }, 'audit-full-size'),
          },
          rows,
        });
      }
      const where = this._layoutTitle(Workspace.scopeOf(group.workspace), ctx);
      return AuditView.auditGroup({
        key,
        title:
          group.kind === 'whole'
            ? t('state.whole_card')
            : group.kind === 'kept'
              ? t('audit.kept')
              : group.kind === 'agenda'
                ? t('view.option.agenda.label')
                : where,
        note:
          group.kind === 'whole'
            ? t('audit.whole_note')
            : group.kind === 'card'
              ? t('audit.all_layouts_note')
              : group.kind === 'agenda'
                ? t('audit.agenda_note')
                : group.kind === 'kept'
                  ? t('audit.kept_note')
                  : undefined,
        action:
          group.kind === 'layout'
            ? {
                label: t('audit.reset_all', { layout: where }),
                focus: `reset-all:${Workspace.scopeOf(group.workspace)}`,
                onPress: () => {
                  this._commit(t('audit.reset_all', { layout: where }), undefined, () =>
                    this._applyReset(
                      // Line by line, so a line kept as written in the block stays.
                      group.lines.map(({ path, edited }) => ({
                        kind: 'path' as const,
                        path,
                        edited,
                      })),
                      [],
                    ),
                  );
                  this._say(t('audit.reset_all_done', { layout: where }));
                  this._focusSoon(['.page-title']);
                },
              }
            : undefined,
        rows,
      });
    };
    // Each profile's own lines, then its calendars' and lists', in card order (backlog item 821).
    const held = groups.filter(
      (group) => group.kind === 'profile' || group.kind === 'entry' || group.kind === 'todo_list',
    );
    return html`<div class="page audit" data-page="audit">
      ${PageView.pageHead(
        t('more.audit'),
        t,
        this._back,
        this._renderHeadActions(ctx, t('more.audit')),
        t('overview.more'),
      )}
      ${this._renderPickBanner(ctx)} ${this._renderReturn(ctx)}
      <p class="hint">${t('audit.intro')}</p>
      ${
        // A reset that took its group's last line leaves no group to say so in: the line that
        // says what was reset, with Undo, stands above the rest.
        this._status?.kind === 'audit' &&
        this._status.group !== undefined &&
        !groups.some((group) => this._auditGroupKey(group) === this._status!.group)
          ? status(this._status.group)
          : nothing
      }
      ${groups.length === 0 ? PageView.pageLine(t('audit.none')) : nothing}
      ${groups
        .filter(
          (group) => !['profile', 'entry', 'todo_list', 'full_size', 'kept'].includes(group.kind),
        )
        .map(view)}
      ${
        held.length > 0
          ? html`<section class="page-group" data-heading="audit:calendars">
              <h3 class="heading" tabindex="-1">${t(CALENDARS_BLOCK.titleKey)}</h3>
              ${held.map(view)}
            </section>`
          : nothing
      }
      ${groups.filter((group) => group.kind === 'full_size').map(view)}
      ${groups.filter((group) => group.kind === 'kept').map(view)}
      ${PageView.footBack(t, this._back, docsUrl('audit'))}
    </div>`;
  }

  /**
   * A calendar group's dot in Stored Settings: its profile's color, as its row under All Calendars
   * & Lists draws it; the entry's own color only where no profile holds it.
   *
   * @param key - The entry's key
   * @param stored - The entry as stored
   * @returns A CSS color, or undefined to draw the theme's
   */
  private _auditEntryColor(key: number, stored: string | Types.EntityConfig): string | undefined {
    const config = this._config as unknown as Record<string, unknown>;
    const index = this._entryKeysFor((this._config?.entities ?? []).length).indexOf(key);
    const owner = index < 0 ? undefined : Profiles.ownerOfEntry(config, index);
    return owner === undefined ? this._rowColor(stored) : this._profileColorOf(owner);
  }

  /**
   * A profile's own setting, as its page names it, for its line in Stored Settings.
   *
   * @param ctx - Schema context
   * @param key - The setting's key
   * @returns Its name, or undefined for a key its page does not name
   */
  private _profileLineLabel(ctx: SchemaCtx, key: string): string | undefined {
    switch (key) {
      case 'name':
        return this._string(ctx, 'profiles.name');
      case 'person':
        return this._string(ctx, 'profiles.person');
      case 'avatar':
        return this._string(ctx, 'profiles.avatar');
      case 'avatar_size':
        return this._string(ctx, 'profiles.avatar_size');
      case 'color':
        return this._string(ctx, 'profiles.color');
      case 'lane':
        return this._string(ctx, 'profiles.lane');
      case 'show_in_legend':
        return this._string(ctx, 'profiles.show_in_legend');
      case 'hidden_by_default':
        return this._string(ctx, 'profiles.hidden_by_default');
      case 'visibility':
        return this._string(ctx, 'profiles.who_sees_it');
      default:
        return undefined;
    }
  }

  /**
   * A group's `data-heading` key, which a reset's line finds it by.
   *
   * @param group - The group
   * @returns Its key
   */
  private _auditGroupKey(group: Audit.AuditGroup): string {
    if (group.kind === 'profile') return `audit:profile:${group.profile ?? ''}`;
    if (group.kind === 'entry') return `audit:entry:${group.key ?? 0}`;
    if (group.kind === 'todo_list') return `audit:todo_list:${group.key ?? 0}`;
    return `audit:${group.kind === 'layout' ? group.workspace : group.kind}`;
  }

  /**
   * A stored value as the dropdown standing in for its option offers it: Filter Duplicates reads
   * `filter_duplicates: true` as its Same title, start, end and location. Only where choosing that
   * offer writes the stored value back exactly; any other value, such as a tap action the dropdown
   * has no choice for, stays as stored.
   *
   * @param field - The line's field
   * @param value - The value as stored
   * @returns What the field's own control holds for it
   */
  private _throughMode(field: IndexedField, value: unknown): unknown {
    const name = field.node.name;
    if (!Synthetic.isSyntheticKey(name) || !Helpers.hasOwn(Synthetic.SYNTHETIC_FIELDS, name)) {
      return value;
    }
    const keys = Synthetic.configKeysForField(name);
    if (keys.length !== 1) return value;
    const mode = Synthetic.SYNTHETIC_FIELDS[name];
    const config = { ...Config.DEFAULT_CONFIG, [keys[0]]: value } as Types.Config;
    const offered = mode.derive(config);
    const back = mode.apply(offered, config).changes as Record<string, unknown>;
    return Value.equalConfigs({ value: back[keys[0]] }, { value }) ? offered : value;
  }

  /**
   * A stored value as its row words it: as its control does, else as YAML would, where the
   * control cannot (an action a mode collapses to Nothing).
   *
   * @param field - The line's field
   * @param value - The value as stored
   * @param ctx - Schema context
   * @returns The words
   */
  private _auditWord(field: IndexedField, value: unknown, ctx: SchemaCtx): string {
    const word = Summary.wordValue(
      field,
      this._throughMode(field, Value.asPicked(field.node.name, spelledOut(field.node.name, value))),
      ctx.language,
      this._describe,
    );
    return word === undefined || (typeof value === 'object' && word === String(value))
      ? Audit.plainValue(value)
      : word;
  }

  /**
   * Resets one line of Stored Settings, as one undo step, and leaves the line that says so
   * at the top of its group, with Undo, which takes focus. The line words it as the strip did:
   * "Reset Last Hour in Grid", or "Removed Language" where the strip said Remove.
   *
   * @param named - The setting, as the row names it
   * @param groupKey - Its group's key
   * @param target - What to reset
   * @param verb - Whether the strip offered Reset or Remove
   */
  private _auditReset(
    named: string,
    groupKey: string,
    target: Reset.ResetTarget,
    verb: 'reset' | 'remove' = 'reset',
  ): void {
    const ctx = this._ctx;
    const step =
      verb === 'remove'
        ? this._string(ctx, 'history.remove', { name: named })
        : this._string(ctx, 'history.reset', { setting: named });
    const text = verb === 'remove' ? this._string(ctx, 'status.removed', { name: named }) : step;
    this._openStrip = undefined;
    const done = this._commit(step, undefined, () => this._applyReset(target, []));
    if (done) this._showStatus({ kind: 'audit', text, at: 0, group: groupKey }, `${text}.`);
  }

  /**
   * A key its profile holds, left on a calendar or a list in YAML (DESIGN A28): the card ignores it
   * there, so the row says whose it is and offers its profile's page and Remove, which takes it off
   * that calendar or list alone. v7.1's `link_calendar` is read nowhere now, so it offers Remove
   * alone.
   *
   * @param line - The line
   * @param group - The calendar's or the list's group
   * @param groupKey - Its group's key
   * @param ctx - Schema context
   * @param strip - Whether its strip is open, its toggle, and its YAML path where shown
   * @returns The row
   */
  private _auditProfileHeldRow(
    line: Audit.AuditLine,
    group: Audit.AuditGroup,
    groupKey: string,
    ctx: SchemaCtx,
    strip: { readonly open: boolean; readonly toggle: () => void; readonly yaml?: string },
  ): TemplateResult {
    const t = this._t(ctx);
    const key = line.path[line.path.length - 1];
    // v7.1's link has no control anywhere now: there is no page to open, only Remove.
    const obsolete = key === 'link_calendar';
    const owner = obsolete
      ? undefined
      : this._profileList().find((each) => each.id === group.profile);
    const ownerName = owner === undefined ? undefined : this._profileName(owner);
    const name = group.kind === 'entry' ? this._entryName(group.key!) : this._listName(group.key!);
    const named = t(group.kind === 'entry' ? 'audit.on_calendar' : 'audit.on_list', {
      label: key,
      name,
    });
    const value = Audit.plainValue(line.value);
    // From this calendar or list alone: a chip switch reset as the calendar's option would go from
    // every entry of the calendar, under another profile too.
    const target: Reset.ResetTarget =
      group.kind === 'entry'
        ? { kind: 'entry', key: group.key!, keys: [key], alone: true }
        : { kind: 'todo_list', key: group.key!, members: [key] };
    return AuditView.auditRow({
      path: line.text,
      label: key,
      value,
      yaml: strip.yaml,
      tags: [],
      warning: obsolete
        ? t('audit.not_read')
        : ownerName === undefined
          ? t('audit.profile_held_any')
          : t('audit.profile_held', { name: ownerName }),
      menu: {
        name: t('summary.pair', { label: named, value }),
        stripName: this._string(ctx, 'calendars.actions', { name: named }),
        open: strip.open,
        onToggle: strip.toggle,
        actions: [
          ...(owner === undefined || ownerName === undefined
            ? []
            : [
                {
                  id: 'open',
                  label: t('audit.open_in', { page: ownerName }),
                  name: t('audit.open_named', { label: named, page: ownerName }),
                  onPress: () => {
                    this._openStrip = undefined;
                    this._open({ kind: 'profile', id: owner.id }, `more:audit:${line.text}`);
                  },
                },
              ]),
          {
            id: 'remove',
            label: t('reset.remove'),
            name: t('audit.remove_named', { label: named }),
            onPress: () => this._auditReset(named, groupKey, target, 'remove'),
          },
        ],
      },
    });
  }

  /**
   * One line of Stored Settings, as its row: label and value, its YAML path with Show YAML
   * Option Names on, and what is worth knowing about it ("Same as the Default", "Not in Use until
   * …", "Grid Has Its Own: 5"). Where the editor owns the line, the row is one button opening its
   * strip: Change Here, Open in its page, and Reset or Remove. A line kept as written has none.
   *
   * @param line - The line
   * @param group - Its group
   * @param groupKey - Its group's key
   * @param ctx - Schema context
   * @returns The row
   */
  private _auditRow(
    line: Audit.AuditLine,
    group: Audit.AuditGroup,
    groupKey: string,
    ctx: SchemaCtx,
  ): TemplateResult {
    const t = this._t(ctx);
    const layout = this._layoutName(ctx);
    const key = line.path[line.path.length - 1];
    const yaml = this._prefs.yaml ? line.text : undefined;
    const stripKey = `audit:${line.text}`;
    const open = this._openStrip === stripKey;
    const toggle = (): void => {
      this._openStrip = open ? undefined : stripKey;
    };
    const kept = (): TemplateResult =>
      AuditView.auditRow({
        path: line.text,
        // A profile's own setting by its name on the profile's page (backlog item 821).
        // A line of a block no page shows says which.
        label:
          group.kind === 'profile'
            ? (this._profileLineLabel(ctx, key) ?? key)
            : line.path.includes(LayoutLines.HELD)
              ? line.text
              : line.text.slice(line.text.lastIndexOf('.') + 1),
        value: Audit.plainValue(line.value),
        yaml,
        tags: line.overruled
          ? [
              t('state.layout_own', {
                layout: this._modeName(line.overruled.place, ctx),
                value: Audit.plainValue(line.overruled.value),
              }),
            ]
          : Audit.HA_LAYOUT_KEYS.has(key)
            ? [t('audit.ha_own')]
            : [],
      });
    const action = (
      id: string,
      label: string,
      name: string,
      onPress: () => void,
    ): CalendarView.StripAction => ({ id, label, name, onPress });

    if (line.page !== undefined) {
      const label = this._string(ctx, 'toolbar.buttons.heading');
      const value = Audit.buttonNames(line.value, this._string(ctx, 'toolbar.buttons.untitled'));
      const page = this._pageTitleOf(line.page, ctx);
      const go = (): void =>
        this._open({ kind: 'page', page: line.page! }, `more:${stripKey}`, 'push', key);
      return AuditView.auditRow({
        path: line.text,
        label,
        value,
        yaml,
        tags: [],
        menu: {
          name: t('summary.pair', { label, value }),
          stripName: this._string(ctx, 'calendars.actions', { name: label }),
          open,
          onToggle: toggle,
          actions: [
            action(
              'open',
              t('audit.open_in', { page }),
              t('audit.open_named', { label, page }),
              go,
            ),
            action('reset', t('reset.reset'), t('value_source.reset', { option: label }), () =>
              this._auditReset(label, groupKey, { kind: 'path', path: line.path }),
            ),
          ],
        },
      });
    }
    if (line.alsoForFullSize !== undefined) {
      const unused = line.alsoForFullSize.unused;
      return AuditView.auditRow({
        path: line.text,
        ...this._fullSizeLineWords(line, line.alsoForFullSize, ctx),
        yaml,
        tags: [],
        ...(unused !== undefined && {
          warning: unused === 'size' ? t('full_size.unused_size') : t('full_size.unused_todos'),
        }),
        ...this._startWarning(line, ctx),
      });
    }
    if (line.profileHeld && (group.kind === 'entry' || group.kind === 'todo_list')) {
      return this._auditProfileHeldRow(line, group, groupKey, ctx, { open, toggle, yaml });
    }
    if (line.field === undefined) return kept();
    if (group.kind === 'todo_list') {
      return (
        this._auditListRow(line, group, groupKey, ctx, { open, toggle, stripKey, yaml }) ?? kept()
      );
    }

    const entry = group.kind === 'entry' ? group.key! : undefined;
    const workspace = line.workspace ?? group.workspace;
    // A line one mode has for itself is judged, changed and opened as that mode's page has it.
    const place = LayoutLines.oneMode(line.edited);
    const wctx =
      entry === undefined ? this._ctxIn(workspace, line.edited ?? this._editedFor(workspace)) : ctx;
    const isRead = place === undefined || Modes.readsLine(line.path[1], place);
    const stored = entry === undefined ? undefined : this._entryOf(entry);
    const present =
      stored === undefined
        ? buildFieldIndex(wctx)
        : entityFieldIndex(entrySchemaAcross(stored, wctx).schema);
    const field = present.fields.get(line.field) ?? Audit.anyField(line.field, ctx.language);
    if (field === undefined) return kept();
    const pctx: Plan.PlanCtx = {
      ...this._planCtx(wctx),
      workspace,
      present,
      universe: universeIndex('en', workspace),
      entry,
    };
    const label = fieldLabel(field, ctx.language);
    const named =
      entry !== undefined
        ? t('audit.on_calendar', { label, name: this._entryName(entry) })
        : group.kind === 'layout' || place
          ? t('audit.in_layout', {
              label,
              layout: place
                ? this._modeName(place, ctx)
                : this._layoutTitle(Workspace.scopeOf(group.workspace), ctx),
            })
          : label;
    // With one day to show, Opens In offers no Several Days, which the line can still name.
    const several =
      (field.id === 'layout:time_grid.start' && line.value === 'days') ||
      (field.id === 'layout:time_grid.modes' && line.applies !== undefined);
    // The start as its page offers it: Agenda for either of the views that draw it.
    const held =
      field.id === STARTING_LAYOUT
        ? Workspace.switcherLayout(line.value as Types.EffectiveView)
        : line.value;
    const value = place
      ? this._modeValue(field, line.value, place, ctx)
      : several
        ? [line.value]
            .flat()
            .map((mode) =>
              mode === 'day' || mode === 'days'
                ? t(LayoutLines.modeNameKey('time_grid', mode))
                : t('value.from_yaml', { value: String(mode) }),
            )
            .join(', ')
        : (FullSize.fullSizeModeWords(line, t)?.value ??
          (Audit.outsideOptions(field.node, held)
            ? t('value.from_yaml', { value: String(line.value) })
            : this._auditWord(field, held, ctx)));
    const state = Plan.stateOf(field, pctx);
    const outcome = Plan.resetOutcome(field, pctx);
    const entryData =
      stored === undefined
        ? undefined
        : this._intern(
            `entry.${entry}`,
            Entities.toEntityFormData(stored, this._config!.entities ?? []),
          );
    const data = {
      card: this._dataIn(workspace, wctx.edited),
      entry: entryData,
    };
    const labelOf = (id: FieldId): string => {
      const each = universeIndex(ctx.language, workspace).fields.get(id);
      return each ? fieldLabel(each, ctx.language) : id;
    };
    const word = this._wordOf(field, ctx);
    // Under Layout Defaults, each layout its value does not reach, a line each: one storing its
    // own, and one whose own default differs, as the setting's page words them.
    const own = (state?.layoutsOwn ?? []).map((each) =>
      t(each.stored ? 'state.layout_own' : 'state.layout_default', {
        layout: each.place ? this._modeName(each.place, ctx) : layout(each.view),
        value: word(each.value),
      }),
    );
    // Return to Start's other two are nowhere to change before there are minutes to go by.
    const waits =
      line.inactive !== undefined &&
      (field.id === IdleReturn.RETURN_PARTS_FIELD || field.id === IdleReturn.RETURN_DEVICES_FIELD);
    const editing = !waits && this._auditEdit?.line.text === line.text;
    const owner: PlanOwner = entry === undefined ? CARD : { kind: 'entry', key: entry };
    const appearance = Plan.appearanceOf(field.id) ?? 'add';
    const verb =
      place !== undefined
        ? isRead
          ? 'reset'
          : 'remove'
        : open
          ? (this._resetActionOf(field.id, appearance, pctx, owner) ?? 'reset')
          : 'reset';
    // Card Height and the to-dos' text on a card of lists alone are Card & Header's.
    const placed = Plan.atTodoOnlyCopy(field.id, this._config!)
      ? 'card_header'
      : placementOf(field.id)?.page;
    const page =
      entry !== undefined
        ? this._entryName(entry)
        : placed === undefined ||
            placed === 'overview' ||
            placed === 'entry' ||
            placed === 'todo_list'
          ? t('search.overview')
          : this._pageTitleOf(placed, ctx);
    const change = (): void => {
      this._openStrip = undefined;
      this._auditEdit = { line, group };
      // A color's line opens its control, as changing a dropdown's line opens no menu but shows
      // its choices: here the choices are the control's rows and swatches.
      const colorKey = this._colorKeyOf(
        entry === undefined ? WriteFrames.CARD_OWNER : { kind: 'entry', key: entry },
        field.id,
        entry === undefined ? wctx : ctx,
      );
      if (colorKey !== undefined) this._openColor = colorKey;
      this._focusSoon([`[data-audit="${CSS.escape(line.text)}"] [data-field]`]);
    };
    const go = (): void => {
      // A calendar's field opens where its page draws it: as the page is, across the card's
      // layouts, else with the first layout that applies it added.
      const scope =
        entry === undefined
          ? workspace
          : [this._workspace, ...ViewConfig.VIEWS].find((each) =>
              entityFieldIndex(
                entrySchemaAcross(stored!, this._ctxIn(each, null)).schema,
              ).fields.has(field.id),
            );
      this._openStrip = undefined;
      if (place !== undefined) {
        this._openInMode(field.id, label, place, `more:${stripKey}`);
        return;
      }
      this._openResult(
        {
          target:
            entry === undefined
              ? {
                  kind: 'field',
                  id: field.id,
                  page:
                    placed === 'overview' || placed === 'entry' || placed === 'todo_list'
                      ? undefined
                      : placed,
                }
              : { kind: 'entry-field', id: field.id, key: entry },
          label,
        },
        `more:${stripKey}`,
        false,
        undefined,
        // A card field's page carries its layout; a calendar's page one only where it differs.
        entry === undefined || scope !== this._workspace ? scope : undefined,
      );
    };
    return AuditView.auditRow({
      path: line.text,
      label: place ? named : label,
      value,
      yaml,
      tags:
        line.applies !== undefined
          ? []
          : state?.words?.kind === 'set-layout'
            ? state.words.sameAsDefault
              ? [t('audit.same')]
              : []
            : (outcome?.kind === 'default' || outcome?.kind === 'layout-default') &&
                Value.deepEqual(outcome.value, line.value)
              ? [t('audit.same')]
              : [],
      lines: own,
      warning: line.inactive
        ? t('audit.inactive', {
            when: whenText(line.inactive.gate, data, ctx.language, labelOf) ?? '',
          })
        : undefined,
      ...this._startWarning(line, ctx),
      menu: {
        name: t('summary.pair', { label: named, value }),
        stripName: this._string(ctx, 'calendars.actions', { name: named }),
        open,
        onToggle: toggle,
        actions: [
          ...(waits
            ? [
                this._goToReturnAfter(
                  labelOf(IdleReturn.RETURN_MINUTES_FIELD),
                  stripKey,
                  group,
                  ctx,
                ),
              ]
            : !isRead
              ? []
              : [
                  action(
                    'change',
                    t('audit.change_here'),
                    t('audit.change_named', { label: named }),
                    change,
                  ),
                  action(
                    'open',
                    t('audit.open_in', { page }),
                    t('audit.open_named', { label: named, page }),
                    go,
                  ),
                ]),
          action(
            'reset',
            verb === 'remove' ? t('reset.remove') : t('reset.reset'),
            verb === 'remove'
              ? t('audit.remove_named', { label: named })
              : t('value_source.reset', { option: named }),
            () =>
              this._auditReset(
                named,
                groupKey,
                entry === undefined
                  ? { kind: 'path', path: line.path, edited: line.edited }
                  : { kind: 'entry', key: entry, keys: [key] },
                verb,
              ),
          ),
        ],
      },
      editing: editing
        ? entry === undefined
          ? this._renderField(field, wctx)
          : this._renderEntryField(field, entry, entryData!, ctx)
        : undefined,
    });
  }

  /**
   * What a stored line of Return to Start offers in place of Change Here while the card has no
   * minutes to go by: Return After, on its page.
   *
   * @param label - Return After's label
   * @param stripKey - The row's strip
   * @param group - The row's group
   * @param ctx - Schema context
   * @returns The action
   */
  private _goToReturnAfter(
    label: string,
    stripKey: string,
    group: Audit.AuditGroup,
    ctx: SchemaCtx,
  ): CalendarView.StripAction {
    const name = this._string(ctx, 'audit.go_to', { name: label });
    const id = IdleReturn.RETURN_MINUTES_FIELD;
    return {
      id: 'open',
      label: name,
      name,
      onPress: () => {
        this._openStrip = undefined;
        this._openResult(
          { target: { kind: 'field', id, page: 'taps_refresh' }, label },
          `more:${stripKey}`,
          false,
          undefined,
          group.workspace,
        );
      },
    };
  }

  /**
   * One line of a to-do list's own entry on Stored Settings: worded as its page words it, with
   * Change Here mounting the list's own control for it, Open going to the list's page at it, and
   * Reset taking the member off the list's entry. A list's setting has one value wherever the card
   * draws it, so its line names no layout.
   *
   * @param line - The line
   * @param group - Its list's group
   * @param groupKey - The group's key
   * @param ctx - Schema context
   * @param row - The row's strip and YAML path, as `_auditRow` keeps them
   * @returns The row, or `undefined` where no field of the list writes it
   */
  private _auditListRow(
    line: Audit.AuditLine,
    group: Audit.AuditGroup,
    groupKey: string,
    ctx: SchemaCtx,
    row: { open: boolean; toggle: () => void; stripKey: string; yaml?: string },
  ): TemplateResult | undefined {
    const t = this._t(ctx);
    const list = group.key!;
    const data = this._intern(`todo_list.${list}`, this._listData(list));
    // The field as the list's page draws it, else as any shape of label draws it.
    const field =
      todoListFieldIndex(ctx.language, TodoList.labelShape(data)).fields.get(line.field!) ??
      todoListFieldIndex(ctx.language).fields.get(line.field!);
    if (field === undefined) return undefined;
    const member = line.path[line.path.length - 1];
    const label = fieldLabel(field, ctx.language);
    const name = this._listName(list);
    const named = t('audit.on_list', { label, name });
    const value = Audit.outsideOptions(field.node, line.value)
      ? t('value.from_yaml', { value: String(line.value) })
      : this._auditWord(field, line.value, ctx);
    const owner: WriteFrames.WriteOwner = { kind: 'todo_list', key: list };
    const action = (
      id: string,
      words: string,
      spoken: string,
      onPress: () => void,
    ): CalendarView.StripAction => ({ id, label: words, name: spoken, onPress });
    const change = (): void => {
      this._openStrip = undefined;
      this._auditEdit = { line, group };
      const colorKey = this._colorKeyOf(owner, field.id, ctx);
      if (colorKey !== undefined) this._openColor = colorKey;
      this._focusSoon([`[data-audit="${CSS.escape(line.text)}"] [data-field]`]);
    };
    const go = (): void => {
      this._open({ kind: 'todo_list', key: list }, `more:${row.stripKey}`);
      // After the page's title takes focus as it opens (`_afterMove`): the setting, or where it
      // is not in use, its line's Reset.
      this._focusSoon(
        line.inactive
          ? [Focus.byFocusKey(`reset:${field.id}`), `[data-field="${CSS.escape(field.id)}"]`]
          : [`[data-field="${CSS.escape(field.id)}"]`],
      );
    };
    return AuditView.auditRow({
      path: line.text,
      label,
      value,
      yaml: row.yaml,
      tags: [],
      warning: line.inactive
        ? t('audit.inactive', {
            when: whenClause(line.inactive.gate, line.inactive.unmet, ctx.language, (id) => {
              const each = universeIndex(ctx.language, 'shared').fields.get(id);
              return each ? fieldLabel(each, ctx.language) : id;
            }),
          })
        : undefined,
      menu: {
        name: t('summary.pair', { label: named, value }),
        stripName: this._string(ctx, 'calendars.actions', { name: named }),
        open: row.open,
        onToggle: row.toggle,
        actions: [
          action(
            'change',
            t('audit.change_here'),
            t('audit.change_named', { label: named }),
            change,
          ),
          action(
            'open',
            t('audit.open_in', { page: name }),
            t('audit.open_named', { label: named, page: name }),
            go,
          ),
          action('reset', t('reset.reset'), t('value_source.reset', { option: named }), () =>
            this._auditReset(named, groupKey, { kind: 'todo_list', key: list, members: [member] }),
          ),
        ],
      },
      editing:
        this._auditEdit?.line.text === line.text
          ? this._renderListField(field, list, data, ctx)
          : undefined,
    });
  }

  /**
   * Moves one misplaced option to where it works, and reports the result.
   *
   * Edits the YAML's own configuration and adopts it as the authored baseline before any echo,
   * never through `_report`: the minimizing write compares against the old baseline, where the
   * option was not at its destination, and would drop a moved value equal to a default.
   *
   * @param finding - The option and where it is written
   * @param to - The place to move it to
   */
  private _moveMisplaced(finding: ViewConfig.MisplacedOption, to: Misplaced.Place): void {
    if (Misplaced.moveOption(this._rawConfig, finding, to) === undefined) return;
    this._commit(
      this._string(this._ctx, 'history.move', { name: Misplaced.pathOf(finding) }),
      undefined,
      () => this._moveOption(finding, to),
    );
  }

  /**
   * `_moveMisplaced`' change itself.
   *
   * @param finding - The option and where it is written
   * @param to - The place to move it to
   */
  private _moveOption(finding: ViewConfig.MisplacedOption, to: Misplaced.Place): void {
    this._writeRaw(
      (raw) => Misplaced.moveOption(raw, finding, to),
      finding.from === null ? finding.key : undefined,
      to === null ? finding.key : undefined,
    );
  }

  /**
   * Moves an option v3.0.0 removed to its replacement, as one undo step (`deprecated.ts`).
   *
   * @param old - The option
   */
  private _moveOld(old: Deprecated.OldOption): void {
    // A pre-v5 card's first write migrates it and removes the option before the move reads it.
    const at = old.entry === undefined ? this._rawConfig : this._config?.entities?.[old.entry];
    const held = Helpers.isConfigBlock(at) ? at[old.key] : undefined;
    this._commit(this._string(this._ctx, 'history.move', { name: old.path }), undefined, () =>
      this._writeRaw(
        (raw) => Deprecated.moveOld(raw, old, held),
        old.entry === undefined ? old.key : undefined,
        old.entry === undefined ? old.to : undefined,
      ),
    );
  }

  /**
   * Writes a change to the card's to-do lists, or to a switcher's list they bring: what the change
   * wrote through `toStoredConfig`, as `_report` writes every other edit, and every root line it
   * left as it was exactly as the YAML holds it, in the YAML's own order. An empty or malformed
   * block (`toolbar: {}`, `toolbar: false`), a key the card does not know and a value it cannot
   * read are kept so, which `toStoredConfig` alone would minimize away, and adding the card's
   * first list then removing it gives the YAML back as it was (spec §18.5). The baseline for what
   * the change wrote is the YAML as the change leaves it, so a line it writes on purpose that
   * equals a default stays: a four-layout switcher list that removing the last list takes `todos`
   * from, a `todo_lists: []` it puts back. A root key the change takes away leaves the authored
   * ones, and one it writes joins them, as `_writeRaw`'s do.
   *
   * @param make - The YAML after the change, from the YAML as it stands
   */
  private _writeYaml(
    make: (raw: Readonly<Record<string, unknown>>) => Record<string, unknown> | undefined,
  ): void {
    if (!this._prepareForWrite()) return;
    this._writeYamlPrepared(make);
  }

  /**
   * `_writeYaml` once the YAML is ready for a write (`_prepareForWrite`), for a caller that has
   * prepared it already: a reset of a list's settings.
   *
   * @param make - The YAML after the change, from the YAML as it stands
   */
  private _writeYamlPrepared(
    make: (raw: Readonly<Record<string, unknown>>) => Record<string, unknown> | undefined,
  ): void {
    const before = this._rawConfig;
    // Each list keeps its key by its entity wherever the write moves it, as a profile's move or
    // removal regroups `todo_lists` (`profiles.ts` › `regroup`).
    const listsBefore = this._todoListState();
    const next = make(before);
    if (next === undefined) return;
    this._todoListKeys = TodoList.carryListKeys(
      listsBefore,
      next.todo_lists,
      this._mintTodoListKey,
    );
    for (const key of Object.keys(before)) {
      if (!Helpers.hasOwn(next, key)) this._authoredRootKeys.delete(key);
    }
    for (const key of Object.keys(next)) {
      if (!Helpers.hasOwn(before, key)) this._authoredRootKeys.add(key);
    }
    const merged = {
      ...Config.DEFAULT_CONFIG,
      ...Value.dayTapShown(next),
      ...next,
    } as Types.Config;
    const serialized = Value.toStoredConfig(merged, this._authoredRootKeys, next);
    const stored: Record<string, unknown> = {};
    for (const key of Object.keys(next)) {
      if (Helpers.hasOwn(before, key) && Value.deepEqual(before[key], next[key])) {
        stored[key] = structuredClone(before[key]);
      } else if (Helpers.hasOwn(serialized, key)) {
        stored[key] = serialized[key];
      }
    }
    this._store(stored);
  }

  /**
   * Writes a change made to the YAML itself, adopted as the authored baseline before any echo:
   * a move, which `_report` would minimize against a baseline that never held the moved line.
   *
   * @param make - The YAML after the change, from the YAML as it stands
   * @param left - A root key the change takes away
   * @param added - A root key the change writes
   */
  private _writeRaw(
    make: (raw: Readonly<Record<string, unknown>>) => Record<string, unknown> | undefined,
    left?: string,
    added?: string,
  ): void {
    if (!this._prepareForWrite()) return;

    // A first write can migrate a pre-v5 card; move within what that produced.
    const next = withCardId(make(this._rawConfig) ?? structuredClone(this._rawConfig));
    if (left !== undefined) this._authoredRootKeys.delete(left);
    if (added !== undefined) this._authoredRootKeys.add(added);

    this._adopt(next);
    this._send(next);
  }

  /**
   * Renders the overview's search row: the search field, then Undo, Redo, Pick From Preview and
   * the ⋯ menu of preferences at its end, so the keyboard reaches them in that order.
   *
   * @param ctx - Current editor context
   * @param chassis - The chassis schemas this render draws
   * @returns The search row
   */
  private _renderFilterBar(ctx: SchemaCtx, chassis: Subforms.ChassisSchemas): TemplateResult {
    const [hass, feed] = this._feed(chassis.filter, ctx.language);
    return html`
      <div class="filter-bar search-row">
        <div class="search-field">
          <ha-form
            class="filter-form"
            data-hass=${feed}
            .hass=${hass}
            .data=${this._intern('filter', Filter.filterFormData(this._filter))}
            .schema=${chassis.filter}
            .computeLabel=${this._labeler(ctx.language)}
            .computeHelper=${this._helper('filter', ctx)}
            .localizeValue=${this._localizeValue}
            @value-changed=${this._filterChanged}
            @compositionstart=${this._compositionStart}
            @compositionend=${this._compositionEnd}
          ></ha-form>
          ${
            this._filter.query === ''
              ? nothing
              : html`<button
                  type="button"
                  class="icon-button search-clear"
                  data-focus="search-clear"
                  aria-label=${this._string(ctx, 'search.clear')}
                  title=${this._string(ctx, 'search.clear')}
                  @click=${this._clearSearch}
                >
                  ${icon(mdiClose)}
                </button>`
          }
        </div>
        ${this._renderHistory(ctx)} ${this._renderPrefsMenu(ctx)}
      </div>
    `;
  }

  /**
   * The search row's ✕: clears the query as Escape in the field does, which leaves the overview
   * (and its Back to the page a search came from) in place of the results, and puts focus back in
   * the field.
   */
  private _clearSearch = (): void => {
    this._applyFilter({ ...this._filter, query: '' });
    void this._focusSearchField();
  };

  /**
   * Takes a change from the filter bar.
   *
   * @param event - The filter form's `value-changed`
   */
  private _filterChanged = (event: CustomEvent): void => {
    event.stopPropagation();

    const data = event.detail?.value as Record<string, unknown> | undefined;
    if (!data) return;

    const next = Filter.toFilterCriteria(data);
    // Korean and the other input methods: a word is not searched until it is composed.
    if (this._composing) {
      this._composing = { held: next };
      return;
    }
    this._applyFilter(next);
  };

  /** An input method starts composing a word in the search field. */
  private _compositionStart = (): void => {
    this._composing = {};
  };

  /** The word is composed: the query it held is searched. */
  private _compositionEnd = (): void => {
    const held = this._composing?.held;
    this._composing = undefined;
    if (held) this._applyFilter(held);
  };

  /**
   * Applies a query: the results follow, a field a result showed gives way to them, and the count
   * is announced.
   *
   * @param next - The filter
   */
  private _applyFilter(next: Filter.FilterCriteria): void {
    if (next.query === this._filter.query) return;
    this._filter = next;
    this._openResults = new Set();
    if (!Filter.hasQuery(next)) this._editHere = false;
    this._jump = undefined;
    // Typing again leaves the field a result showed for the results.
    this._resultsLeft = undefined;
    // The count, through the queue, once the render that counts it is done.
    if (Filter.hasQuery(next)) void this.updateComplete.then(() => this._say(this._resultStatus));
  }

  /**
   * Says that a query finds nothing.
   *
   * @param ctx - Schema context
   * @returns The message
   */
  private _renderNoMatches(ctx: SchemaCtx): TemplateResult {
    const query = this._filter.query.trim();
    const t = this._t(ctx);
    return SearchView.noMatches(
      t('filter.no_matches', { query }),
      t('search.hint'),
      t('search.clear'),
      () => {
        this._applyFilter({ ...this._filter, query: '' });
        // Focus stays out of forms (`views/focus.ts`): the overview's first list takes it.
        this._focusSoon(['.row-group .heading', '.page-title']);
      },
    );
  }
}
