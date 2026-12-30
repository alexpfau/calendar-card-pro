/**
 * The jump list's index, matching and ranking: every setting the editor knows, as one
 * row with its label, a breadcrumb, its value, where the value comes from and its YAML path,
 * whether its page draws it, keeps it in an Add row, waits on another setting for it, holds it
 * without using it, or offers it only in another layout; besides them each page that a query
 * names, and the two jobs Home Assistant's own tabs do.
 *
 * A field is found by its label in the editor's language and in English (and British English,
 * so "colour" finds the color settings), its YAML key as written, qualified and legacy, its
 * aliases (`localize.ts` › `computeAliases`, #834's: there is no second alias table), its
 * options, its helper, and the words that brought it on screen before results were rows: its
 * page's title, its heading's title and the line under it, a calendar's names for its fields, a
 * button's name, icon and entity for its fields. A color whose source a mode field chooses is one
 * row, as its page draws one control for both (`colors.ts` › `ColorSpec`): the mode's, found by
 * the value field's words too, and worded as the closed control words it.
 *
 * Both sides are folded (`fold`), the query's words match in any order, and a query no row holds
 * falls back to the letters of a label in order. Rows rank by tier (card settings, then a
 * calendar's, then Home Assistant's tabs), then by how the label matched, then by key or alias,
 * then option or heading, and a row found only in its helper comes last with the phrase it
 * matched. Within each of those, a page's essential settings come first.
 *
 * DOM-free, so the tests read it as the element does.
 */

import { fullSizeLines } from './audit';
import * as Buttons from './buttons';
import * as Chips from './chips';
import * as Colors from './colors';
import * as Entities from './entities';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  buttonFieldIndex,
  entityFieldIndex,
  parseFieldId,
  schemaCtx,
  todoListFieldIndex,
} from './field-index';
import { fullSizeModeWords } from './full-size';
import { CALENDAR_FILTER_GATE, type GateData, needsText } from './gates';
import * as LayoutLines from './layout-lines';
import * as EditorLocalize from './localize';
import { modeNameKey, readersOf, readsField } from './modes';
import { CALENDARS_BLOCK, TODO_LIST_GROUPS, TODO_LIST_PAGE } from './pages';
import {
  type Appearance,
  ENTRY_GROUPS,
  FAMILIES,
  PAGES,
  type PageDef,
  type PageId,
  TODO_PAGES,
  YEAR_PAGES,
  isBorrowed,
  isUnscopedPage,
  keepsNoLayoutCopy,
} from './pages';
import type { SchemaCtx } from './panels';
import * as Plan from './plan';
import * as Profiles from './profiles';
import * as Routing from './routing';
import { LABELED_ACTIONS, cardActionLabelKey } from './schemas/actions';
import * as Shown from './shown';
import { isHours, tellingWords } from './small-words';
import { interpolate } from './strings';
import { type Describe, SUMMARY_SEPARATOR, wordValue } from './summary';
import * as TodoList from './todo-list';
import { todoOnly, todoSetupOf, todosApply } from './todos';
import { universeIndex, writersIn } from './universe';
import { CARD_TAP_ACTION } from './value';
import { WORD_LIST_FIELDS, fromPattern } from './word-lists';
import { type EditorWorkspace, type Scope, isAgendaView, scopeOf, storedPath } from './workspace';
import { yamlPathOf } from './yaml-paths';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import { OLD_BLOCKS, type Place, modesOf } from '../../config/v8/layouts';
import type { Mode } from '../../config/v8/types';
import * as ViewConfig from '../../config/view';
import { configuredCalendarName, homeAssistantName } from '../../utils/calendar-names';
import * as Helpers from '../../utils/helpers';

/** Which of a row's texts a query matched. */
export type MatchSource = 'label' | 'key' | 'alias' | 'option' | 'heading' | 'helper';

/** One of the jobs Home Assistant's own tabs do, above this editor. */
export type HaTab = 'layout' | 'visibility';

/**
 * What choosing a result opens: a card field by id, a field of one entry or one button, a page,
 * or nothing at all for one of Home Assistant's tabs.
 */
export type SearchTarget =
  | {
      readonly kind: 'field';
      readonly id: FieldId;
      readonly page?: PageId;
      /** For a value one mode of a layout has of its own: the mode it opens in. */
      readonly place?: Place;
    }
  | { readonly kind: 'entry-field'; readonly id: FieldId; readonly key: number }
  | { readonly kind: 'button-field'; readonly id: FieldId; readonly key: number }
  /** A field of one to-do list, by the list's key. */
  | { readonly kind: 'todo-list-field'; readonly id: FieldId; readonly key: number }
  /** A page, and what on it takes focus where that is not its title. */
  | { readonly kind: 'page'; readonly page: PageId; readonly focus?: string }
  | { readonly kind: 'ha-tab'; readonly tab: HaTab }
  /** Split This Calendar, at the top of an entry's Which Events. */
  | { readonly kind: 'split'; readonly key: number }
  /** An entry's rules, Label & Color by Words, under its Name & Look. */
  | { readonly kind: 'rules'; readonly key: number }
  /** A block of the overview's own: the calendar list, where calendars are also reordered. */
  | { readonly kind: 'overview'; readonly block: 'calendars' }
  /** A to-do list's page, by its key (spec §18.8). */
  | { readonly kind: 'todo-list'; readonly key: number }
  /** A profile's page, by its id, and the control on it a setting's row focuses (backlog item 821). */
  | {
      readonly kind: 'profile';
      readonly id: string;
      /** For one of its own settings: the setting's key, and the control its row focuses. */
      readonly setting?: string;
      readonly focus?: string;
    };

/** A result that opens a field. */
export type FieldTarget = Extract<
  SearchTarget,
  | { kind: 'field' }
  | { kind: 'entry-field' }
  | { kind: 'button-field' }
  | { kind: 'todo-list-field' }
>;

/** Where a field stands here, which its row's tag and what choosing it does follow. */
export type ResultStatus =
  /** Drawn on its page. */
  | { readonly kind: 'live' }
  /** Waiting in its heading's Add row: choosing it adds it, writing nothing. */
  | { readonly kind: 'add' }
  /** Withheld until another setting allows it: choosing it opens that setting. */
  | { readonly kind: 'gated'; readonly by: FieldId }
  /** Withheld, but stored all the same: choosing it opens its gate line and Reset. */
  | { readonly kind: 'inactive'; readonly by: FieldId }
  /** Offered only by other layouts: choosing it switches the scope to the first. */
  | { readonly kind: 'other-layout'; readonly views: ReadonlyArray<Types.EffectiveView> }
  /** A page, or one of Home Assistant's tabs. */
  | { readonly kind: 'info' };

/** One row of the jump list. */
export interface SearchEntry {
  readonly target: SearchTarget;
  /** In the editor's language. */
  readonly label: string;
  /** Found by always; shown on a row only with Show YAML Option Names on. */
  readonly yamlPath: string;
  readonly crumbs: ReadonlyArray<string>;
  /** The value as the field shows it, "Not Set", or nothing where it has no words. */
  readonly value?: string;
  /** Where the value comes from: "Set for Grid", "Whole Card". */
  readonly words?: string;
  /** Why it is not drawn: "Needs Show Description", "Only in List and Columns". */
  readonly tag?: string;
  /** What a gate waits for, "Show Description", where one withholds it. */
  readonly needs?: string;
  readonly status: ResultStatus;
  /** Card settings 0, a calendar's 1, Home Assistant's tabs 2. */
  readonly tier: 0 | 1 | 2;
  /**
   * Whether its page draws it on every card (`plan.ts` › `keepsControl`), as a page, the calendar
   * list and a toolbar button's fields are: it leads the rows matched as well (`search`).
   */
  readonly essential: boolean;
  /** For a calendar entry's field, whether the entry stores its own value. */
  readonly stored?: boolean;
  /** Every text the row is found by, folded, with where it came from and as written. */
  readonly text: ReadonlyArray<readonly [folded: string, source: MatchSource, written: string]>;
}

/** The words of a helper that a helper-only match was found by, with the query marked. */
export interface MatchedPhrase {
  readonly text: string;
  readonly marks: ReadonlyArray<readonly [start: number, end: number]>;
}

/** A matching row, with the source of its best match. */
export interface SearchHit {
  readonly entry: SearchEntry;
  readonly source: MatchSource;
  /** Higher ranks first within a tier. */
  readonly score: number;
  /** Only for a helper-only match. */
  readonly phrase?: MatchedPhrase;
}

/** One calendar entry or toolbar button, as the editor draws its form. */
export interface SearchOwner {
  readonly entry: unknown;
  readonly index: number;
  readonly key: number;
  /** Its fields. */
  readonly schema: ReadonlyArray<HaFormSchemaLike>;
}

type HaFormSchemaLike = Parameters<typeof entityFieldIndex>[0][number];

/** A value one mode of a layout has of its own: "Day List: 10px". */
export interface OwnValue {
  readonly place: Place;
  /** The setting, whose label the row takes, and its label. */
  readonly field: IndexedField;
  readonly label: string;
  /** The mode's name, and its layout's. */
  readonly mode: string;
  readonly layout: string;
  readonly value: string;
  readonly yamlPath: string;
  /** Stored but not in use: the setting it waits on, what that needs and the row's words for it. */
  readonly inactive?: { readonly by: FieldId; readonly needs: string; readonly tag: string };
}

/** Everything the index reads besides the fields themselves. */
export interface SearchCtx extends SchemaCtx {
  readonly hass?: Types.Hass;
  /** The card fields built here, by id. */
  readonly present: ReadonlyMap<FieldId, IndexedField>;
  /** The shown set's context, whose answer each row's status and words follow. */
  readonly plan: Plan.PlanCtx;
  /** The scope's form data. */
  readonly data: Readonly<Record<string, unknown>>;
  /** A workspace's form data as the page of all of its layout's modes reads it, where that differs. */
  readonly dataForAll?: (workspace: EditorWorkspace) => Readonly<Record<string, unknown>>;
  /** The configuration as stored, as that page sees it: where its lines stand. */
  readonly rawForAll?: (workspace: EditorWorkspace) => Readonly<Record<string, unknown>>;
  readonly entries: ReadonlyArray<SearchOwner>;
  /**
   * The workspace calendars' pages are built in (`element.ts` › `_entryWorkspace`), where their
   * fields are judged whatever scope the search runs in; the plan's where not given.
   */
  readonly entryWorkspace?: EditorWorkspace;
  readonly buttons: ReadonlyArray<SearchOwner>;
  /** Each to-do list the card draws, with its key and its place in `todo_lists`. */
  readonly lists?: ReadonlyArray<{
    readonly entry: unknown;
    readonly key: number;
    readonly index: number;
  }>;
  /** What the modes of the card's layouts have of their own for a setting (`modes.ts`). */
  readonly own?: (id: FieldId) => ReadonlyArray<OwnValue>;
  /** The editor's strings, by literal key. */
  readonly t: (key: string) => string;
  readonly describe?: Describe;
}

/** Letters NFD leaves whole, as they fold. */
const FOLD_TABLE: Readonly<Record<string, string>> = {
  ß: 'ss',
  ø: 'o',
  æ: 'ae',
  ł: 'l',
  đ: 'd',
  œ: 'oe',
};

/** Hangul, which is not folded: its syllables decompose into letters, not marks. */
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;

/**
 * Scripts whose words a short query is found inside: Hangul, and the kana and kanji Japanese
 * writes without spaces, where "天気" has to find "日付の天気".
 */
const UNSPACED =
  /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff66-\uff9f]/;

/** What each ASCII character folds to, worked out once: most text is ASCII. */
let ASCII_FOLDED: string[] | undefined;

/**
 * What each ASCII character folds to.
 *
 * @returns By character code
 */
function asciiFolded(): string[] {
  return Array.from({ length: 128 }, (_, code) => {
    const char = String.fromCharCode(code);
    return /[\p{P}\s]/u.test(char) ? ' ' : char.toLowerCase();
  });
}

/**
 * Folds one character: Hangul as it is; else decomposed, its marks dropped, recomposed and
 * lowercased, a letter NFD leaves whole replaced from the table, and punctuation or space turned
 * into a space.
 *
 * @param char - One code point
 * @returns What it folds to, possibly empty or longer
 */
function foldChar(char: string): string {
  const code = char.charCodeAt(0);
  if (code < 128) return (ASCII_FOLDED ??= asciiFolded())[code];
  if (HANGUL.test(char)) return char;
  const bare = char.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase();
  return bare.replace(/[ßøæłđœ]/g, (letter) => FOLD_TABLE[letter]).replace(/[\p{P}\s]/gu, ' ');
}

/**
 * Folds a text and says where each folded character came from, so a match in the folded text
 * can be marked in the text as written.
 *
 * @param text - As written
 * @returns The folded text, and per folded character the range it came from
 */
function foldMapped(text: string): {
  folded: string;
  from: Array<readonly [start: number, end: number]>;
} {
  let folded = '';
  const from: Array<readonly [number, number]> = [];
  let at = 0;
  for (const char of text) {
    const start = at;
    at += char.length;
    for (const out of foldChar(char)) {
      // Runs of space collapse, and none leads.
      if (out === ' ' && (folded === '' || folded.endsWith(' '))) continue;
      folded += out;
      // One entry per UTF-16 unit, as the folded text is indexed.
      for (let unit = 0; unit < out.length; unit++) from.push([start, at]);
    }
  }
  if (folded.endsWith(' ')) {
    folded = folded.slice(0, -1);
    from.pop();
  }
  return { folded, from };
}

/**
 * Folds text for matching, the same for a query and for what it is matched against: case,
 * diacritics, ß, ø, æ, ł, đ and œ, and `_`, `-` and other punctuation as spaces.
 * Korean is left as it is.
 *
 * @param text - As written
 * @returns The folded text, its spaces single and trimmed
 */
export function fold(text: string): string {
  // ASCII folds as a whole the way it folds a character at a time, and faster.
  if (!/[^\x00-\x7f]/.test(text)) {
    return text
      .toLowerCase()
      .replace(/[\p{P}\s]+/gu, ' ')
      .trim();
  }
  return foldMapped(text).folded;
}

type Texts = Array<readonly [string | undefined, MatchSource]>;

/**
 * The legacy keys a field's options replaced (`DEPRECATED_CONFIG_MAP`), so a pasted old key finds
 * the setting that writes its successor.
 *
 * @param keys - The options the field writes
 * @param entity - Whether it is a calendar's field
 * @returns The old keys
 */
function legacyKeys(keys: ReadonlyArray<string>, entity: boolean): string[] {
  const map = entity ? Config.DEPRECATED_ENTITY_CONFIG_MAP : Config.DEPRECATED_CONFIG_MAP;
  return Object.keys(map).filter((old) => keys.includes(map[old]));
}

/**
 * Every text a field is found by, each with its source: its labels, keys, aliases, helper and
 * options.
 *
 * @param field - The field
 * @param ctx - The index's context
 * @param owner - Whose field
 * @returns Text to search
 */
function fieldTexts(
  field: IndexedField,
  ctx: SearchCtx,
  owner: 'card' | 'entry' | 'button',
): Texts {
  const { language } = ctx;
  const { node, labelPath } = field;
  // A calendar's and a button's fields were matched by their label path as their data path.
  const dataPath = owner === 'card' ? field.dataPath : labelPath;
  const written = field.configKeys;
  const text: Texts = [
    [node.name, 'key'],
    [EditorLocalize.qualifiedKey(node.name, labelPath), 'key'],
    // The label path and the configuration path diverge wherever a group nests data without
    // nesting labels, so the key as written in YAML has to match too.
    [EditorLocalize.qualifiedKey(node.name, dataPath), 'key'],
  ];
  // A derived control writes keys it is not named after (`time_format` writes `time_24h`).
  for (const key of written) {
    text.push([key, 'key'], [EditorLocalize.qualifiedKey(key, dataPath), 'key']);
  }
  for (const key of legacyKeys(written, owner === 'entry')) text.push([key, 'key']);

  const label = EditorLocalize.computeLabel(language, node, labelPath);
  text.push(
    [label, 'label'],
    [EditorLocalize.computeLabel('en', node, labelPath), 'label'],
    // British spelling: "colour" finds every color setting without an alias of its own.
    [
      EditorLocalize.computeLabel('en-gb', node, labelPath),
      language === 'en-gb' ? 'label' : 'alias',
    ],
    [EditorLocalize.computeHelper(language, ctx.view, node, labelPath), 'helper'],
    [EditorLocalize.computeAliases(language, node, labelPath), 'alias'],
  );
  // Month's marks find what they mark, as they read under it: "day panel", "wide month".
  if (ctx.view === 'month' && ctx.workspace !== 'shared' && owner !== 'button') {
    const mark = Plan.readsInMonthDayListOnly(field)
      ? 'state.day_list'
      : Plan.readsInWideMonthOnly(field)
        ? 'state.wide_month'
        : undefined;
    if (mark !== undefined) {
      text.push(
        [EditorLocalize.lookup(language, mark), 'alias'],
        [EditorLocalize.lookup('en', mark), 'alias'],
      );
    }
  }
  if ('value' in node && typeof node.value === 'string') text.push([node.value, 'label']);
  if ('select' in node.selector && node.selector.select !== null) {
    for (const option of node.selector.select.options) {
      if (typeof option === 'string') text.push([option, 'option']);
      else {
        text.push(
          [String(option.value), 'option'],
          [option.label, 'option'],
          [option.description, 'option'],
        );
      }
    }
  }
  // Of an action's choices those the card names itself, as Home Assistant has no word for them.
  // The day's stand-in for the card's own tap has a name alone: no YAML says it.
  const actions = 'ui_action' in node.selector ? (node.selector.ui_action?.actions ?? []) : [];
  for (const action of actions) {
    if (!LABELED_ACTIONS.includes(action)) continue;
    text.push(
      [action === CARD_TAP_ACTION ? undefined : action, 'option'],
      [EditorLocalize.lookup(language, cardActionLabelKey(action)), 'option'],
    );
  }
  return text;
}

/**
 * Folds a row's texts, dropping the holes and the repeats.
 *
 * @param texts - The texts
 * @returns Them, ready to match
 */
function folded(texts: Texts): SearchEntry['text'] {
  const seen = new Set<string>();
  return texts.flatMap(([text, source]) => {
    if (typeof text !== 'string') return [];
    const value = fold(text);
    if (value === '' || seen.has(`${source}\u0000${value}`)) return [];
    seen.add(`${source}\u0000${value}`);
    return [[value, source, text] as const];
  });
}

/**
 * Words a field's value: "Not Set" where it holds none, nothing where it holds one with no words.
 *
 * @param field - The field
 * @param value - Its value
 * @param ctx - The index's context
 * @returns The words, or `undefined` to show none
 */
function valueWords(field: IndexedField, value: unknown, ctx: SearchCtx): string | undefined {
  if (Chips.isSwitcherLayoutsField(field.id)) {
    const { config } = ctx.plan;
    const setup = todoSetupOf(config, ctx.plan.raw);
    if (setup.kind === 'mixed') {
      const state =
        field.id === Chips.FULL_SIZE_LAYOUTS_FIELD
          ? Chips.fullSizeSwitcher(config, setup)
          : Chips.cardSwitcher(config, setup);
      return Chips.entryChips(state)
        .filter((chip) => chip.pressed)
        .map(({ entry }) => ctx.t(`view.option.${entry}.label`))
        .join(SUMMARY_SEPARATOR);
    }
  }
  // The index holds this field as a card without lists has it, which can't start on To-dos.
  if (field.id === 'card:starting_layout') return ctx.t(`view.option.${String(value)}.label`);
  // The index holds this field as one layout has it, without another's modes.
  if (field.id === 'card:narrow.mode' && typeof value === 'string') {
    return ctx.t(`narrow.mode.option.${value}.label`);
  }
  // What full size opens in and offers, in the words of the layout it opens.
  if (field.id === 'actions:overlay.mode' || field.id === 'actions:overlay.modes') {
    const { layout, mode, modes, every } = LayoutLines.fullStart(
      ctx.plan.config as unknown as Readonly<Record<string, unknown>>,
    );
    const name = (word: string) => ctx.t(LayoutLines.modeNameKey(layout, word));
    if (field.id === 'actions:overlay.mode') return name(mode);
    return modes.length === every.length && every.length > 1
      ? ctx.t('summary.all_modes')
      : modes.map(name).join(SUMMARY_SEPARATOR);
  }
  // A word list reads as its terms, as its control shows them, while its pattern reads as terms.
  if (WORD_LIST_FIELDS.has(field.id) && typeof value === 'string' && value !== '') {
    const terms = fromPattern(value);
    if (terms !== undefined) return terms.join(', ');
  }
  const empty =
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0);
  return (
    wordValue(field, value, ctx.language, ctx.describe) ??
    (empty ? ctx.t('search.not_set') : undefined)
  );
}

/**
 * The key a field's YAML path names: its own where it writes one, else the first it writes.
 *
 * @param name - The field's name
 * @param written - The keys it writes
 * @returns The key
 */
function keyOf(name: string, written: ReadonlyArray<string>): string {
  return written.includes(name) ? name : (written[0] ?? name);
}

/**
 * A calendar's own identity: its entity id, its label, its name on this card and Home
 * Assistant's name for it, which heads its page.
 *
 * @param entry - Entry as stored
 * @param ctx - The index's context
 * @returns The words
 */
function calendarTexts(entry: unknown, ctx: SearchCtx): Texts {
  const config = Entities.asEntityConfig(entry as Types.EntityConfig);
  return [
    [config.entity, 'heading'],
    ...Helpers.labelParts(config.label).map((part): Texts[number] => [part, 'heading']),
    [configuredCalendarName([...(ctx.config.entities ?? []), config], config.entity), 'heading'],
    [homeAssistantName(config.entity, ctx.hass), 'heading'],
  ];
}

/**
 * A toolbar button's own identity: its name, its icon, the words its icon is named by on the
 * card, and its entity.
 *
 * @param entry - The button as written
 * @returns The words
 */
function buttonTexts(entry: unknown): Texts {
  const button = Helpers.isConfigBlock(entry) ? entry : {};
  const text = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  const icon = text(button.icon);
  return [
    [text(button.name), 'heading'],
    [icon, 'heading'],
    [icon === undefined ? undefined : Helpers.iconWords(icon), 'heading'],
    [text(button.entity), 'heading'],
  ];
}

/**
 * Names a layout as its row under Layouts does: "Grid", "Layout Defaults".
 *
 * @param ctx - The index's context
 * @returns The namer
 */
function layoutNamer(ctx: SearchCtx): Shown.LayoutName {
  return (view) =>
    view === 'shared' ? ctx.t('layouts.defaults') : ctx.t(`view.option.${view}.label`);
}

/**
 * The layouts a setting is offered in, by name: Agenda for the views that draw its modes, or those of
 * its modes, or of Grid's, that read the setting where not every one does.
 *
 * @param field - The field
 * @param views - The views it is built for
 * @param ctx - The index's context
 * @returns The names
 */
function layoutsOf(
  field: IndexedField,
  views: ReadonlyArray<EditorWorkspace>,
  ctx: SearchCtx,
): string[] {
  const name = layoutNamer(ctx);
  // A calendar's settings are no mode's.
  if (parseFieldId(field.id).scope === 'calendar') return views.map(name);
  const names = views.flatMap((view) => {
    const layout = isAgendaView(view) ? 'agenda' : view === 'grid' ? 'time_grid' : undefined;
    const readers = layout && readersOf(field, layout)?.map((place) => ctx.t(modeNameKey(place)));
    return readers ?? [isAgendaView(view) ? ctx.t('view.option.agenda.label') : name(view)];
  });
  return [...new Set(names)];
}

/**
 * A field's label in the editor's language, from whichever index holds it.
 *
 * @param ctx - The index's context
 * @returns The namer
 */
function labelNamer(ctx: SearchCtx): (id: FieldId) => string {
  const universe = universeIndex(ctx.language, ctx.plan.workspace);
  return (id) => {
    const field = ctx.present.get(id) ?? universe.fields.get(id);
    return field ? EditorLocalize.computeLabel(ctx.language, field.node, field.labelPath) : id;
  };
}

/**
 * A value worked out the first time it is asked for, then kept.
 *
 * @param compute - Works it out
 * @returns Its getter
 */
function once<T>(compute: () => T): () => T {
  let done = false;
  let value: T;
  return () => {
    if (!done) {
      value = compute();
      done = true;
    }
    return value;
  };
}

/**
 * Where a field's value comes from, in its page's words (`shown.ts` › `stateText`).
 *
 * @param field - The field
 * @param plan - The shown set's context, the entry's for an entry's field
 * @param ctx - The index's context
 * @param state - What `plan.ts` › `stateOf` found, where the caller has it
 * @returns The words
 */
function stateWords(
  field: IndexedField,
  plan: Plan.PlanCtx,
  ctx: SearchCtx,
  state = Plan.stateOf(field, plan),
): string | undefined {
  return Shown.stateText(state, ctx.t, {
    mode: (place) => ctx.t(modeNameKey(place)),
    layout: (place) =>
      ctx.t(`view.option.${scopeOf(LayoutLines.pageViewOf(place) ?? 'list')}.label`),
  });
}

/** The Whole Card pages' form data, made once per index. */
const sharedForms = new WeakMap<SearchCtx, Readonly<Record<string, unknown>>>();

/**
 * The form data of the Whole Card pages, where whole-card settings are at home.
 *
 * @param ctx - The index's context
 * @returns The data
 */
function sharedData(ctx: SearchCtx): Readonly<Record<string, unknown>> {
  let data = sharedForms.get(ctx);
  if (data === undefined) {
    // The card's own configuration: the one projected for the search's layout starts in that layout.
    data = Routing.workspaceFormData(ctx.plan.config as Types.Config, 'shared', ctx.plan.pending);
    sharedForms.set(ctx, data);
  }
  return data;
}

/**
 * A search context in Layout Defaults' scope, for the settings a page no layout owns draws from
 * there: Card Height on Card & Header, on a card of lists alone.
 *
 * @param ctx - The search's own context
 * @param page - The page the settings are drawn on
 * @returns The context, its fields, form data and plan Layout Defaults'
 */
function sharedScope(ctx: SearchCtx, page: PageId): SearchCtx {
  const scope = schemaCtx(ctx.plan.config as Types.Config, 'shared', ctx.language);
  const present = buildFieldIndex(scope);
  return {
    ...ctx,
    ...scope,
    present: present.fields,
    // Read off the card's own configuration, not the one projected for the search's layout.
    data: Routing.workspaceFormData(ctx.plan.config as Types.Config, 'shared', ctx.plan.pending),
    plan: {
      ...ctx.plan,
      workspace: 'shared',
      present,
      universe: universeIndex('en', 'shared'),
      page,
    },
  };
}

/** A card field placed by the registry, where it is placed. */
interface Placed {
  readonly id: FieldId;
  readonly appearance: Appearance;
  readonly page?: PageDef;
  readonly heading?: PageDef['headings'][number];
}

/**
 * Where a field stands here and the field to word it from: present, or withheld by a gate, or
 * offered only by another layout, in the editor's language.
 *
 * @param place - The field's placement
 * @param ctx - The index's context
 * @param plan - The plan context, a calendar entry's for its fields
 * @param present - The fields drawn here
 * @param gateData - The form data its gate reads
 * @returns The field, its status and the form data its value is read from; nothing for a field
 *   this scope neither draws nor names
 */
function standing(
  place: Placed,
  ctx: SearchCtx,
  plan: Plan.PlanCtx = ctx.plan,
  present: ReadonlyMap<FieldId, IndexedField> = ctx.present,
  gateData: GateData = { card: ctx.data },
):
  | {
      field: IndexedField;
      status: ResultStatus;
      data: unknown;
      /** The configuration its line is named by, where not the scope's own. */
      raw?: Readonly<Record<string, unknown>>;
      tag?: string;
      needs?: string;
    }
  | undefined {
  const state = Plan.fieldState(place.id, place.appearance, plan);
  const own = present.get(place.id);
  if (own) {
    // A whole-card setting is worded as its home holds and draws it, where its result opens:
    // Month's page reads Tomorrow and Start of Week as Today, and offers neither. An action's own
    // choices are this card's: a day's has one more where the card's tap is set.
    const home = keepsNoLayoutCopy(place.id);
    const any = home && !('ui_action' in own.node.selector);
    const { place: seen } = plan;
    // One the mode searched has no line for opens on the page of all of them, as that reads it.
    const isElsewhere = !home && seen !== undefined && !readsField(own, seen);
    return {
      field: (any ? universeIndex(ctx.language, 'shared').fields.get(place.id) : undefined) ?? own,
      status: { kind: state.kind === 'add' ? 'add' : 'live' },
      data: home
        ? sharedData(ctx)
        : ((isElsewhere ? ctx.dataForAll?.(plan.workspace) : undefined) ?? ctx.data),
      ...(isElsewhere && { raw: ctx.rawForAll?.(plan.workspace) }),
    };
  }
  const t = ctx.t;
  switch (state.kind) {
    case 'gated':
    case 'inactive': {
      const field = universeIndex(ctx.language, plan.workspace).fields.get(place.id);
      if (!field) return undefined;
      const needs = needsText(state.gate, gateData, ctx.language, labelNamer(ctx)) ?? '';
      const top = state.kind === 'inactive' && state.source === 'all-layouts';
      return {
        field,
        status: { kind: state.kind, by: state.unmet.field },
        data: top ? sharedData(ctx) : ctx.data,
        tag:
          state.kind === 'gated'
            ? Plan.needsTag(state.gate, gateData, ctx.language, labelNamer(ctx))
            : interpolate(t('search.not_in_use'), { needs }),
        needs,
      };
    }
    case 'other-layout': {
      const field = universeIndex(ctx.language, state.views[0]).fields.get(place.id);
      if (!field) return undefined;
      const layouts = EditorLocalize.formatList(
        ctx.language,
        layoutsOf(field, state.views, ctx),
        'conjunction',
      );
      return {
        field,
        status: { kind: 'other-layout', views: state.views },
        data:
          ctx.dataForAll?.(state.views[0]) ??
          Routing.workspaceFormData(ctx.config, state.views[0], ctx.plan.pending),
        tag: interpolate(t('search.only_in'), { layouts }),
      };
    }
    default:
      return undefined;
  }
}

/**
 * The color controls that absorb a mode field, by the mode's id and by the value's: one control
 * on the page, so one row in search.
 *
 * @param ctx - The index's context
 * @returns The specs
 */
function absorbingColors(ctx: SearchCtx): ReadonlyMap<FieldId, Colors.ColorSpec> {
  const specs = new Map<FieldId, Colors.ColorSpec>();
  const { fields } = universeIndex(ctx.language, ctx.plan.workspace);
  const ids = new Set(writersIn(ctx.plan.workspace).map(({ id }) => id));
  const pairs = [...ids].flatMap((id) => (ids.has(`${id}_mode`) ? [id, `${id}_mode`] : []));
  const built = pairs.flatMap((id): [FieldId, IndexedField][] => {
    const field = fields.get(id);
    return field ? [[id, field]] : [];
  });
  for (const [id, spec] of Colors.colorSpecs({ fields: new Map(built) }))
    if (spec.mode !== undefined) specs.set(id, spec);
  return specs;
}

/** Per index build, the absorbing specs, worked out once. */
const absorbing = new WeakMap<SearchCtx, ReadonlyMap<FieldId, Colors.ColorSpec>>();

/**
 * The spec of the color control a field is the mode of, or the absorbed value of.
 *
 * @param id - Field id
 * @param ctx - The index's context
 * @returns The spec, or `undefined` for a field no control absorbs
 */
function absorbingSpec(id: FieldId, ctx: SearchCtx): Colors.ColorSpec | undefined {
  let specs = absorbing.get(ctx);
  if (!specs) absorbing.set(ctx, (specs = absorbingColors(ctx)));
  return specs.get(id);
}

/** What a scope shows for each color with nothing stored, which reads as Default. */
const defaultData = new Map<string, Readonly<Record<string, unknown>>>();

/**
 * What an unset own color reads as while it follows its profile, as its page says it: "Same as
 * Anna" (`element.ts` › `_renderColor`).
 *
 * @param source - The color's source
 * @param follows - The profile's name, where it has one
 * @param ctx - The index's context
 * @returns The words; undefined for any other source, or with no profile
 */
function sameAs(
  source: Colors.ColorSource,
  follows: string | undefined,
  ctx: SearchCtx,
): string | undefined {
  return follows !== undefined && (source === 'follow-card' || source === 'automatic')
    ? interpolate(ctx.t('value.same_as'), { label: follows })
    : undefined;
}

/**
 * A color control's row, under its mode's id: the value field, its words as the closed control
 * shows them ("Default", "Follow Home Assistant", "Calendar Accent Color", "Pink"), and its texts.
 *
 * @param spec - The control's spec
 * @param data - The form data its value is read from
 * @param ctx - The index's context
 * @param owner - Whose field
 * @param scope - The scope the value is read in; none for a calendar's, which has no default
 * @param follows - The profile a calendar's own color follows while unset, by name: "Same as Anna",
 *   as its page says
 * @returns The value's words and texts; nothing where the value field is unknown here
 */
function colorRow(
  spec: Colors.ColorSpec,
  data: unknown,
  ctx: SearchCtx,
  owner: 'card' | 'entry',
  scope?: EditorWorkspace,
  follows?: string,
): { value: string; texts: Texts } | undefined {
  const field =
    ctx.present.get(spec.value) ??
    universeIndex(ctx.language, ctx.plan.workspace).fields.get(spec.value);
  if (field === undefined) return undefined;
  const value = Routing.atPath(data, field.dataPath, field.node.name);
  let fallback: unknown;
  if (scope !== undefined) {
    let defaults = defaultData.get(scope);
    if (!defaults) {
      const config = { ...Config.DEFAULT_CONFIG, entities: [] } as unknown as Types.Config;
      defaultData.set(scope, (defaults = Routing.workspaceFormData(config, scope)));
    }
    fallback = Routing.atPath(defaults, field.dataPath, field.node.name);
  }
  const choice = Colors.choiceOf(value, spec, fallback);
  const words =
    choice.kind === 'source'
      ? (sameAs(choice.source, follows, ctx) ??
        Colors.sourceLabel(choice.source, spec, ctx.language))
      : (ctx.describe?.(field, value) ?? Colors.describeColor(value, spec, ctx.language));
  return { value: words, texts: fieldTexts(field, ctx, owner) };
}

/**
 * One card field's row: found by its own text, its page's title, and its heading's title and the
 * line under it (a family's, for a family).
 *
 * @param place - The field's placement
 * @param ctx - The index's context
 * @returns The row, or nothing for a field this scope neither draws nor names
 */
function cardRow(place: Placed, ctx: SearchCtx): SearchEntry | undefined {
  const found = standing(place, ctx);
  if (!found) return undefined;
  const { field, status, data } = found;
  const { page, heading } = place;
  const views = status.kind === 'other-layout' ? status.views : undefined;
  const headingKey =
    (views === undefined ? heading?.keyByView?.[ctx.view] : heading?.keyByView?.[views[0]]) ??
    heading?.key;
  // A family's helper line is the family's, not the heading's (`pages.ts` › `FAMILIES`).
  const helperKey =
    (views === undefined
      ? heading?.helperKeyByView?.[ctx.view]
      : heading?.helperKeyByView?.[views[0]]) ??
    heading?.helperKey ??
    Object.values(FAMILIES).find((family) => family.titleKey === heading?.key)?.helperKey;
  const crumbs = page
    ? [ctx.t(page.titleKey), ...(headingKey ? [ctx.t(headingKey)] : [])]
    : [ctx.t('search.overview')];
  const scope = views?.[0] ?? ctx.workspace ?? ctx.view;
  const written = keyOf(field.node.name, field.configKeys);
  const block =
    field.dataPath.length === 0
      ? Routing.destination(written, scope as EditorWorkspace)
      : undefined;
  // A layout group is written under its layout's block: `list.weather.position`.
  const nested = storedPath(field.dataPath, scope as EditorWorkspace) ?? field.dataPath;
  // Version 7's path finds it too, as the YAML shown in a forum post may still write it.
  const working = [...(block ? [block] : nested), written];
  const yamlPath = LayoutLines.yamlLine(found.raw ?? ctx.plan.raw, working).join('.');
  const texts: Texts = [
    ...fieldTexts(field, ctx, 'card'),
    [yamlPath, 'key'],
    [working.join('.'), 'key'],
    // A mode named that takes the setting from its layout finds it too, at the line it takes.
    ...(found.raw ? [[LayoutLines.yamlLine(ctx.plan.raw, working).join('.'), 'key'] as const] : []),
  ];
  const spec = absorbingSpec(place.id, ctx);
  const color =
    spec?.mode === place.id
      ? colorRow(spec, data, ctx, 'card', scope as EditorWorkspace)
      : undefined;
  if (color) texts.push(...color.texts);
  if (page) {
    texts.push(
      [page.id, 'heading'],
      [ctx.t(page.titleKey), 'heading'],
      [heading?.key, 'heading'],
      [headingKey && ctx.t(headingKey), 'heading'],
      [helperKey && ctx.t(helperKey), 'heading'],
      // The pages it is drawn on as well: Start Date's is How It Opens, beside Days To Show.
      ...copiedOn(place.id).map((key) => [ctx.t(key), 'heading'] as const),
    );
  }
  // Worded only when a row is drawn: matching never reads them, and a query draws few rows.
  const words = once(() =>
    status.kind === 'live' || status.kind === 'add' ? stateWords(field, ctx.plan, ctx) : undefined,
  );
  return {
    target: { kind: 'field', id: place.id, page: page?.id },
    label: EditorLocalize.computeLabel(ctx.language, field.node, field.labelPath),
    yamlPath,
    crumbs,
    value:
      color?.value ?? valueWords(field, Routing.atPath(data, field.dataPath, field.node.name), ctx),
    get words() {
      return words();
    },
    tag: found.tag,
    needs: found.needs,
    status,
    tier: 0,
    essential: Plan.keepsControl(place.appearance),
    text: folded(texts),
  };
}

/** The titles of the pages that draw a copy of a setting, which finds it by them too. */
const copiedOn = (id: FieldId): ReadonlyArray<string> =>
  PAGES.filter((page) =>
    page.headings.some((heading) =>
      heading.fields.some(([each, appearance]) => each === id && appearance === 'copy'),
    ),
  ).map((page) => page.titleKey);

/**
 * A row per value a mode has of its own for a setting, which opens the setting in that mode: found
 * as the setting is, and by the mode's name.
 *
 * @param place - The setting's placement
 * @param ctx - The index's context
 * @returns The rows, in the YAML's order
 */
function ownRows(place: Placed, ctx: SearchCtx): SearchEntry[] {
  const { page, heading } = place;
  if (page === undefined) return [];
  return (ctx.own?.(place.id) ?? []).map((own) => ({
    target: { kind: 'field', id: place.id, page: page.id, place: own.place },
    label: own.label,
    yamlPath: own.yamlPath,
    crumbs: [own.layout, ctx.t(page.titleKey)],
    value: own.value,
    words: interpolate(ctx.t('state.set_mode'), { mode: own.mode }),
    status: own.inactive ? { kind: 'inactive', by: own.inactive.by } : { kind: 'live' },
    ...(own.inactive && { tag: own.inactive.tag, needs: own.inactive.needs }),
    tier: 0,
    essential: false,
    stored: true,
    text: folded([
      ...fieldTexts(own.field, ctx, 'card'),
      [own.yamlPath, 'key'],
      [own.mode, 'heading'],
      [ctx.t(page.titleKey), 'heading'],
      [heading?.key && ctx.t(heading.key), 'heading'],
    ]),
  }));
}

/**
 * What full size opens in and offers in the layouts it doesn't open in, each a row leading to its line
 * under Also Set for Full Size: the page's own two settings are for the layout it opens in alone.
 *
 * @param ctx - The index's context
 * @returns The rows, one per line `overlay` holds
 */
function fullSizeModeRows(ctx: SearchCtx): SearchEntry[] {
  const page = PAGES.find((each) => each.id === 'full_size')!;
  const lines = fullSizeLines(ctx.plan.raw.overlay, ctx.plan.config as Types.Config);
  return lines.flatMap((line): SearchEntry[] => {
    const words = fullSizeModeWords(line, ctx.t);
    if (words === undefined) return [];
    const crumbs = [ctx.t(page.titleKey), ctx.t('heading.full_size_more')];
    return [
      {
        target: { kind: 'page', page: page.id, focus: `full-size:remove:${line.text}` },
        label: words.label,
        yamlPath: line.text,
        crumbs,
        value: words.value,
        words: ctx.t('state.set_full_size'),
        status: { kind: 'info' },
        tier: 0,
        essential: false,
        stored: true,
        text: folded([
          [words.label, 'label'],
          [line.text, 'key'],
          ...crumbs.map((crumb): Texts[number] => [crumb, 'heading']),
        ]),
      },
    ];
  });
}

/**
 * A page's own row, found by its title and the words on its title key: the titles of the panels
 * whose settings it took.
 *
 * @param page - The page
 * @param ctx - The index's context
 * @returns The row
 */
function pageRow(page: PageDef, ctx: SearchCtx): SearchEntry {
  const title = ctx.t(page.titleKey);
  return {
    target: { kind: 'page', page: page.id },
    label: title,
    yamlPath: '',
    crumbs: [ctx.t('overview.settings')],
    status: { kind: 'info' },
    tier: 0,
    essential: true,
    text: folded([
      [title, 'label'],
      [EditorLocalize.lookup('en', page.titleKey), 'label'],
      [EditorLocalize.lookup(ctx.language, `${page.titleKey}.aliases`), 'alias'],
    ]),
  };
}

/** The keys Home Assistant's tabs are named by, on which their search words sit. */
export const HA_TAB_KEYS = ['search.ha_tab.layout', 'search.ha_tab.visibility'] as const;

/**
 * Rows for the jobs Home Assistant's own tabs do, above this editor: each found by its name, its
 * words and the tab's own name, and opening nothing.
 *
 * @param ctx - The index's context
 * @returns The rows
 */
function haTabRows(ctx: SearchCtx): SearchEntry[] {
  const { t, language } = ctx;
  const lookup = EditorLocalize.lookup;
  const tabs: ReadonlyArray<readonly [HaTab, string, string, Texts]> = [
    [
      'layout',
      t('search.ha_tab.layout'),
      t('search.ha_tab.layout_note'),
      [
        [lookup('en', 'search.ha_tab.layout'), 'label'],
        [lookup(language, 'search.ha_tab.layout.aliases'), 'alias'],
      ],
    ],
    [
      'visibility',
      t('search.ha_tab.visibility'),
      t('search.ha_tab.visibility_note'),
      [[lookup('en', 'search.ha_tab.visibility'), 'label']],
    ],
  ];
  return tabs.map(([tab, label, note, words]) => ({
    target: { kind: 'ha-tab', tab },
    label,
    yamlPath: '',
    crumbs: [],
    tag: note,
    status: { kind: 'info' },
    tier: 2,
    essential: true,
    text: folded([[label, 'label'], ...words, [note, 'heading']]),
  }));
}

/**
 * Rows for each field of one calendar entry, in its page's order: the fields its page builds,
 * and those a gate withholds from it, found by their own text and by the entry's identity.
 *
 * @param owner - The entry
 * @param ctx - The index's context
 * @returns Its rows
 */
function entryRows(owner: SearchOwner, ctx: SearchCtx): SearchEntry[] {
  const entities = (ctx.config.entities ?? []) as Types.EntityConfig[];
  const config = Entities.asEntityConfig(owner.entry as Types.EntityConfig);
  const name = Entities.entityDisplayName(config.entity, ctx.hass);
  const identity = calendarTexts(owner.entry, ctx);
  const present = entityFieldIndex(owner.schema);
  // Judged in the calendar page's own context, as its page draws it.
  const workspace = ctx.entryWorkspace ?? ctx.plan.workspace;
  const plan: Plan.PlanCtx =
    workspace === ctx.plan.workspace
      ? { ...ctx.plan, present, entry: owner.key }
      : {
          ...ctx.plan,
          workspace,
          universe: universeIndex('en', workspace),
          present,
          entry: owner.key,
        };
  const card =
    workspace === ctx.plan.workspace
      ? ctx.data
      : Routing.workspaceFormData(ctx.plan.config as Types.Config, workspace, ctx.plan.pending);
  const data = Entities.toEntityFormData(owner.entry as Types.EntityConfig, entities);
  // Its profile leads its trail: "Anna › Work › Which Events".
  const owned = ownerCrumbs(Profiles.ownerOf(owner.entry), ctx, name);
  const rows: SearchEntry[] = [];
  for (const group of ENTRY_GROUPS) {
    for (const [id, appearance] of group.fields) {
      const spec = absorbingSpec(id, ctx);
      if (spec?.value === id) continue;
      const found = standing({ id, appearance }, ctx, plan, present.fields, { card, entry: data });
      if (!found) continue;
      const { field, status, tag, needs } = found;
      const { name: key } = { name: field.node.name };
      const words = once(() => Plan.stateOf(field, plan));
      const live = status.kind === 'live' || status.kind === 'add';
      const color =
        spec?.mode === id
          ? colorRow(spec, data, ctx, 'entry', undefined, profileName(owner.entry, ctx))
          : undefined;
      rows.push({
        target: { kind: 'entry-field', id, key: owner.key },
        label: EditorLocalize.computeLabel(ctx.language, field.node, field.labelPath),
        // A label's source decides `label`, which its keys list last.
        yamlPath: yamlPathOf(
          ctx.config as unknown as Readonly<Record<string, unknown>>,
          'entities',
          owner.index,
          keyOf(key, [...field.configKeys].reverse()),
        ),
        crumbs: [...owned, name, ...(group.key ? [ctx.t(group.key)] : [])],
        value: color?.value ?? valueWords(field, Routing.atPath(data, field.dataPath, key), ctx),
        get words() {
          return live ? stateWords(field, plan, ctx, words()) : undefined;
        },
        // A calendar's option some of the card's layouts do not apply says where it does, as
        // its page's facts do.
        get tag() {
          const onlyIn = live ? words()?.onlyIn : undefined;
          return onlyIn === undefined
            ? tag
            : interpolate(ctx.t('search.only_in'), {
                layouts: EditorLocalize.formatList(
                  ctx.language,
                  onlyIn.map(layoutNamer(ctx)),
                  'conjunction',
                ),
              });
        },
        needs,
        status,
        tier: 1,
        essential: Plan.keepsControl(appearance),
        get stored() {
          return words()?.words?.kind === 'set-entry';
        },
        text: folded([...fieldTexts(field, ctx, 'entry'), ...(color?.texts ?? []), ...identity]),
      });
    }
  }
  return rows;
}

/**
 * Split This Calendar on one entry: found by its name, the line under it and the entry's identity,
 * under the heading it opens at the top of.
 *
 * @param owner - The entry
 * @param ctx - The index's context
 * @returns Its row
 */
function splitRow(owner: SearchOwner, ctx: SearchCtx): SearchEntry {
  const config = Entities.asEntityConfig(owner.entry as Types.EntityConfig);
  const label = ctx.t('split.title');
  const group = ENTRY_GROUPS.find((each) =>
    each.fields.some(([id]) => id === 'calendar:blocklist'),
  )?.key;
  return {
    target: { kind: 'split', key: owner.key },
    label,
    yamlPath: '',
    crumbs: [
      ...ownerCrumbs(
        Profiles.ownerOf(owner.entry),
        ctx,
        Entities.entityDisplayName(config.entity, ctx.hass),
      ),
      Entities.entityDisplayName(config.entity, ctx.hass),
      ...(group ? [ctx.t(group)] : []),
    ],
    status: { kind: 'info' },
    tier: 1,
    essential: true,
    text: folded([
      [label, 'label'],
      [EditorLocalize.lookup('en', 'split.title'), 'label'],
      [ctx.t('split.row_helper'), 'helper'],
      ...calendarTexts(owner.entry, ctx),
    ]),
  };
}

/**
 * An entry's rules, Label & Color by Words: found by their title, the line under it, the words
 * people look for them by, and the entry's identity, under Name & Look. The fields inside a rule
 * are not found, since a rule's row is the editor's own rather than a field of the registry.
 *
 * @param owner - The entry
 * @param ctx - The index's context
 * @returns Its row
 */
function rulesRow(owner: SearchOwner, ctx: SearchCtx): SearchEntry {
  const config = Entities.asEntityConfig(owner.entry as Types.EntityConfig);
  const label = ctx.t('rules.title');
  const group = ENTRY_GROUPS.find((each) => each.extras?.includes('rules'))?.key;
  return {
    target: { kind: 'rules', key: owner.key },
    label,
    yamlPath: 'rules',
    crumbs: [
      ...ownerCrumbs(
        Profiles.ownerOf(owner.entry),
        ctx,
        Entities.entityDisplayName(config.entity, ctx.hass),
      ),
      Entities.entityDisplayName(config.entity, ctx.hass),
      ...(group ? [ctx.t(group)] : []),
    ],
    status: { kind: 'info' },
    tier: 1,
    essential: true,
    text: folded([
      [label, 'label'],
      [EditorLocalize.lookup('en', 'rules.title'), 'label'],
      [ctx.t('rules.search_words'), 'alias'],
      [EditorLocalize.lookup('en', 'rules.search_words'), 'alias'],
      [ctx.t('rules.intro'), 'helper'],
      ...calendarTexts(owner.entry, ctx),
    ]),
  };
}

/**
 * The overview's calendar list: found by its title and by the words of reordering it, with the
 * number of entries as its value.
 *
 * @param ctx - The index's context
 * @returns Its row
 */
function calendarsRow(ctx: SearchCtx): SearchEntry {
  const label = ctx.t(CALENDARS_BLOCK.titleKey);
  // "Drag to move {name}, or press Space", without the calendar it names.
  const reorder = ctx.t('reorder.tooltip').replace(/\{\w+\}/g, '');
  return {
    target: { kind: 'overview', block: 'calendars' },
    label,
    yamlPath: 'entities',
    crumbs: [ctx.t('search.overview')],
    value: interpolate(ctx.t('calendars.entries'), {
      count: String((ctx.config.entities ?? []).length),
    }),
    status: { kind: 'live' },
    tier: 0,
    essential: true,
    text: folded([
      [label, 'label'],
      [EditorLocalize.lookup('en', CALENDARS_BLOCK.titleKey), 'label'],
      // What the block held before it was Profiles, and the page below it.
      [ctx.t('profiles.heading.children'), 'helper'],
      [ctx.t('profiles.all_sources'), 'helper'],
      ['entities', 'key'],
      [reorder, 'helper'],
    ]),
  };
}

/**
 * Rows for each field of one toolbar button, found by its own text and by the button's identity.
 *
 * @param owner - The button
 * @param ctx - The index's context
 * @param crumbs - Where it is, its own name last
 * @returns Its rows, in its form's order
 */
function buttonRows(
  owner: SearchOwner,
  ctx: SearchCtx,
  crumbs: ReadonlyArray<string>,
): SearchEntry[] {
  const identity = buttonTexts(owner.entry);
  return [...buttonFieldIndex(owner.schema).fields.values()].map((field) => ({
    target: { kind: 'button-field', id: field.id, key: owner.key },
    label: EditorLocalize.computeLabel(ctx.language, field.node, field.labelPath),
    yamlPath: `toolbar.buttons[${owner.index}].${field.node.name}`,
    crumbs,
    value: valueWords(field, Routing.atPath(owner.entry, field.dataPath, field.node.name), ctx),
    status: { kind: 'live' },
    tier: 0,
    essential: true,
    text: folded([...fieldTexts(field, ctx, 'button'), ...identity]),
  }));
}

/**
 * The jump list's index: the overview's own fields, then each page's row and its fields in the
 * registry's order, a toolbar button's fields under the heading that draws the buttons, then each
 * calendar entry's, then Home Assistant's tabs.
 *
 * @param ctx - The index's context
 * @returns Every row a query can find
 */
export function buildSearchIndex(ctx: SearchCtx): ReadonlyArray<SearchEntry> {
  const rows: SearchEntry[] = [];
  const seen = new Set<FieldId>();
  const take = (place: Placed, within: SearchCtx = ctx): void => {
    if (seen.has(place.id)) return;
    seen.add(place.id);
    if (absorbingSpec(place.id, within)?.value === place.id) return;
    const row = cardRow(place, within);
    if (row) rows.push(row);
    rows.push(...ownRows(place, ctx));
  };
  let shared: SearchCtx | undefined;
  rows.push(calendarsRow(ctx));
  const lists = todosApply(ctx.config);
  const listsAlone = todoOnly(ctx.config);
  for (const page of PAGES) {
    // The To-dos page and its settings are a card with lists' alone (spec §21).
    if (TODO_PAGES.has(page.id) && !lists) continue;
    // A card with lists alone has no layout, so no layout's topic, whose values it never reads
    // (spec §18.1, backlog item 608); Card Height is found on Card & Header, as below.
    if (listsAlone && (!isUnscopedPage(page.id) || YEAR_PAGES.has(page.id))) continue;
    rows.push(pageRow(page, ctx));
    if (page.id === 'full_size') rows.push(...fullSizeModeRows(ctx));
    for (const heading of page.headings) {
      // A copy or a reference is found once, where its home is. But on a card of lists alone,
      // Card Height is found where that card draws it, on Card & Header in Layout Defaults'
      // scope, which comes before its home on Size & Spacing: a layout's page, which that card
      // does not reach and whose value it does not read.
      for (const [id, appearance] of heading.fields) {
        if (!isBorrowed(appearance)) take({ id, appearance, page, heading });
        else if (appearance === 'copy' && Plan.atTodoOnlyCopy(id, ctx.plan.config)) {
          const home = Plan.appearanceOf(id) ?? 'add';
          take({ id, appearance: home, page, heading }, (shared ??= sharedScope(ctx, page.id)));
        }
      }
      if (!heading.extras?.includes('own-buttons')) continue;
      for (const button of ctx.buttons) {
        const name = Buttons.buttonTitle(
          button.entry,
          button.index,
          ctx.t('toolbar.buttons.untitled'),
        );
        const crumbs = [ctx.t(page.titleKey), ...(heading.key ? [ctx.t(heading.key)] : []), name];
        rows.push(...buttonRows(button, ctx, crumbs));
      }
    }
  }
  for (const owner of ctx.entries) {
    rows.push(...entryRows(owner, ctx), splitRow(owner, ctx), rulesRow(owner, ctx));
  }
  // A list's page, found by its name, on a card with lists alone (spec §18.8, §21).
  if (lists) {
    for (const owner of ctx.lists ?? [])
      rows.push(listPageRow(owner, ctx), ...listFieldRows(owner, ctx));
  }
  rows.push(...profileRows(ctx));
  rows.push(...haTabRows(ctx));
  return rows;
}

/**
 * The trail a calendar's or a list's row leads with: the profile it is under (backlog item 821),
 * or Calendars & Lists where that profile is named as the item itself is, which would only say its
 * name twice; All Calendars & Lists for one under no profile the card holds.
 *
 * @param id - The profile's id
 * @param ctx - The index's context
 * @param itemName - The calendar's or the list's own name
 * @returns The crumbs
 */
function ownerCrumbs(id: string | undefined, ctx: SearchCtx, itemName?: string): string[] {
  const config = ctx.config as unknown as Readonly<Record<string, unknown>>;
  const profile = id === undefined ? undefined : Profiles.profileOf(config, id);
  if (profile === undefined) return [ctx.t('profiles.all_sources')];
  const name = Profiles.nameOf(profile, config, ctx.hass);
  const same = (a: string, b: string) =>
    a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  return itemName !== undefined && same(name, itemName)
    ? [ctx.t(CALENDARS_BLOCK.titleKey)]
    : [name];
}

/**
 * A list field's words as its page shows them: its own color, unset, "Same as Anna".
 *
 * @param field - The field
 * @param data - The list's form data
 * @param entry - The list's entry as the working form holds it
 * @param ctx - The index's context
 * @returns The words
 */
function listValue(
  field: IndexedField,
  data: Readonly<Record<string, unknown>>,
  entry: unknown,
  ctx: SearchCtx,
): string | undefined {
  const value = Routing.atPath(data, field.dataPath, field.node.name);
  const spec = Colors.todoListColorSpec(field.id);
  if (field.id === Colors.TODO_LIST_COLOR_SPEC.value && spec !== undefined) {
    const choice = Colors.choiceOf(value, spec);
    const words =
      choice.kind === 'source' ? sameAs(choice.source, profileName(entry, ctx), ctx) : undefined;
    if (words !== undefined) return words;
  }
  return valueWords(field, value, ctx);
}

/**
 * The name of the profile a calendar's or a list's entry is under, as its page names it.
 *
 * @param entry - The entry as the working form holds it
 * @param ctx - The index's context
 * @returns The name; undefined outside a profile
 */
function profileName(entry: unknown, ctx: SearchCtx): string | undefined {
  const id = Profiles.ownerOf(entry);
  const config = ctx.config as unknown as Readonly<Record<string, unknown>>;
  const profile = id === undefined ? undefined : Profiles.profileOf(config, id);
  return profile === undefined ? undefined : Profiles.nameOf(profile, config, ctx.hass);
}

/**
 * Profiles in search (backlog item 821): a row for each profile's page, and one for each of its
 * own settings, which no page of the registry holds.
 *
 * @param ctx - The index's context
 * @returns The rows, in profile order
 */
function profileRows(ctx: SearchCtx): SearchEntry[] {
  const config = ctx.config as unknown as Readonly<Record<string, unknown>>;
  return Profiles.profilesOf(config).flatMap((profile, index) => [
    profilePageRow(profile, ctx),
    ...profileSettingRows(profile, index, ctx),
  ]);
}

/** A profile's settings as its page draws them: its words, the control a row focuses, its key. */
const PROFILE_SETTINGS: ReadonlyArray<{
  readonly label: string;
  readonly focus: string;
  readonly key: string;
  readonly aliases?: string;
}> = [
  { label: 'profiles.name', focus: 'profile-name', key: 'name' },
  { label: 'profiles.person', focus: 'profile-person', key: 'person' },
  { label: 'profiles.avatar', focus: 'profile-avatar-kind', key: 'avatar' },
  { label: 'profiles.color', focus: 'profile-color', key: 'color' },
  { label: 'profiles.show_in_legend', focus: 'profile-filter', key: 'show_in_legend' },
  { label: 'profiles.hidden_by_default', focus: 'profile-filter', key: 'hidden_by_default' },
  {
    label: 'profiles.lane',
    focus: 'profile-lane',
    key: 'lane',
    aliases: 'profiles.lane.aliases',
  },
  {
    label: 'profiles.who_sees_it',
    focus: 'profile-visibility',
    key: 'visibility',
    aliases: 'profiles.who_sees_it.aliases',
  },
];

/** The keys a profile's settings' search words sit on, `<key>.aliases` (`check:i18n` reads them). */
export const PROFILE_ALIAS_KEYS: ReadonlyArray<string> = PROFILE_SETTINGS.flatMap((setting) =>
  setting.aliases === undefined ? [] : [setting.aliases.slice(0, -'.aliases'.length)],
);

/**
 * A row for each of a profile's own settings, opening its page at the control: found by the
 * setting's words, English as well, its YAML key and the profile's name.
 *
 * @param profile - The profile
 * @param index - Its place among the profiles
 * @param ctx - The index's context
 * @returns The rows
 */
function profileSettingRows(profile: Types.Profile, index: number, ctx: SearchCtx): SearchEntry[] {
  const config = ctx.config as unknown as Readonly<Record<string, unknown>>;
  const name = Profiles.nameOf(profile, config, ctx.hass);
  const head = Profiles.headOf(config, profile.id);
  const lookup = EditorLocalize.lookup;
  // Picture Size is drawn only for a picture or a person, so a jump must not land where it is absent.
  const kind = Profiles.avatarKindOf(head.avatar);
  const settings =
    kind === 'picture' || kind === 'person'
      ? PROFILE_SETTINGS.flatMap((setting) =>
          setting.key === 'avatar'
            ? [
                setting,
                {
                  label: 'profiles.avatar_size',
                  focus: 'profile-avatar-size',
                  key: 'avatar_size',
                },
              ]
            : [setting],
        )
      : PROFILE_SETTINGS;
  // Those two switches are drawn only while the toolbar shows a calendar filter, and Hidden by
  // Default only while the filter lists this profile. A row for one the page does not draw waits
  // on the control that would draw it.
  const toolbar = Config.resolveToolbar(ctx.config);
  const filterDrawn = toolbar.show && toolbar.legend !== false;
  const filterBy: FieldId | undefined = filterDrawn
    ? undefined
    : toolbar.show
      ? 'card:toolbar.legend'
      : 'card:toolbar.show';
  const filterWait =
    filterBy === undefined
      ? undefined
      : {
          status: { kind: 'gated' as const, by: filterBy },
          tag: Plan.needsTag(
            CALENDAR_FILTER_GATE,
            { card: ctx.data },
            ctx.language,
            labelNamer(ctx),
          ),
          needs:
            needsText(CALENDAR_FILTER_GATE, { card: ctx.data }, ctx.language, labelNamer(ctx)) ??
            '',
        };
  // Show is still on the page, so Hidden by Default waits on it rather than on a calendar's field.
  const showNeeds = ctx.t('profiles.show_in_legend');
  const excludedWait =
    filterDrawn && head.show_in_legend === false
      ? {
          status: { kind: 'gated' as const, by: 'calendar:show_in_legend' as FieldId },
          tag: interpolate(ctx.t('search.needs'), { needs: showNeeds }),
          needs: showNeeds,
        }
      : undefined;
  // The filter's absence wins: Show itself is not drawn then, so both rows wait on that.
  const waiting = (key: string) =>
    key === 'hidden_by_default' && excludedWait !== undefined
      ? excludedWait
      : filterWait !== undefined && (key === 'show_in_legend' || key === 'hidden_by_default')
        ? filterWait
        : undefined;
  return settings.map((setting) => {
    const held = waiting(setting.key);
    return {
      target: { kind: 'profile', id: profile.id, setting: setting.key, focus: setting.focus },
      label: ctx.t(setting.label),
      yamlPath: `profiles[${index}].${setting.key}`,
      crumbs: [name],
      // Its value where it is words, as a field's row names it; whether it is set, always.
      value: wordsOfSetting(profile.id, setting.key, head[setting.key], config, ctx),
      words: head[setting.key] === undefined ? ctx.t('search.not_set') : ctx.t('state.set'),
      status: held?.status ?? { kind: 'live' as const },
      ...(held === undefined ? {} : { tag: held.tag, needs: held.needs }),
      tier: 1,
      essential: true,
      stored: head[setting.key] !== undefined,
      text: folded([
        [ctx.t(setting.label), 'label'],
        [lookup('en', setting.label), 'label'],
        [setting.key, 'key'],
        ...(setting.aliases === undefined
          ? []
          : ([
              [lookup(ctx.language, setting.aliases), 'alias'],
              [lookup('en', setting.aliases), 'alias'],
            ] as Texts)),
        [name, 'heading'],
      ]),
    };
  });
}

/**
 * A profile's setting in words, where it is words: a `lane` naming a profile is that profile's
 * name, never its id (backlog item 1068), read as the card reads it (`config/profiles.ts` ›
 * `laneReference`).
 *
 * @param id - The profile's id
 * @param key - The setting
 * @param value - Its value as written
 * @param config - The working form
 * @param ctx - The index's context
 * @returns The words, or undefined for a value that is not words
 */
function wordsOfSetting(
  id: string,
  key: string,
  value: unknown,
  config: Readonly<Record<string, unknown>>,
  ctx: SearchCtx,
): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (key !== 'lane') return value;
  const ref = Profiles.laneReferenceOf(config, id);
  const shared = ref?.kind === 'profile' ? Profiles.profileOf(config, ref.id) : undefined;
  if (shared !== undefined) return Profiles.nameOf(shared, config, ctx.hass);
  return ref?.kind === 'text' ? ref.text : value.trim();
}

/**
 * A profile's page: found by its name, its Home Assistant person, and the calendars and lists it
 * holds, under Calendars & Lists.
 *
 * @param profile - The profile
 * @param ctx - The index's context
 * @returns Its row
 */
function profilePageRow(profile: Types.Profile, ctx: SearchCtx): SearchEntry {
  const config = ctx.config as unknown as Readonly<Record<string, unknown>>;
  const name = Profiles.nameOf(profile, config, ctx.hass);
  const held = [...profile.calendars, ...profile.lists];
  return {
    target: { kind: 'profile', id: profile.id },
    label: name,
    yamlPath: 'profiles',
    crumbs: [ctx.t(CALENDARS_BLOCK.titleKey)],
    status: { kind: 'info' },
    tier: 1,
    essential: true,
    text: folded([
      [name, 'label'],
      [profile.id, 'key'],
      ...(profile.person === undefined
        ? []
        : ([
            [profile.person, 'key'],
            [homeAssistantName(profile.person, ctx.hass), 'alias'],
          ] as Texts)),
      ...held.flatMap((entity): Texts => [
        [entity, 'key'],
        [homeAssistantName(entity, ctx.hass), 'alias'],
      ]),
    ]),
  };
}

/**
 * A to-do list's page: found by the list's name and id, and by the words a list's page is called
 * by ("shopping list, groceries"), under To-do Lists.
 *
 * @param owner - The list's entry and its key
 * @param owner.entry - The entry as written
 * @param owner.key - Its key
 * @param ctx - The index's context
 * @returns Its row
 */
function listPageRow(
  owner: { readonly entry: unknown; readonly key: number },
  ctx: SearchCtx,
): SearchEntry {
  const name = TodoList.listName(owner.entry, ctx.hass);
  const lookup = EditorLocalize.lookup;
  const key = TODO_LIST_PAGE.titleKey;
  return {
    target: { kind: 'todo-list', key: owner.key },
    label: name,
    yamlPath: 'todo_lists',
    crumbs: [ctx.t('todo_lists.title')],
    status: { kind: 'info' },
    tier: 1,
    essential: true,
    text: folded([
      [name, 'label'],
      [String(TodoList.entityOf(owner.entry) ?? ''), 'key'],
      [ctx.t(key), 'heading'],
      [lookup('en', key), 'heading'],
      [lookup(ctx.language, `${key}.aliases`), 'alias'],
      [lookup('en', `${key}.aliases`), 'alias'],
    ]),
  };
}

/**
 * Rows for each setting of one to-do list, in its page's order: what its page draws, and what the
 * card withholds from it (`Plan.todoListGate`), found by its own text and the list's name. A
 * withheld one is gated, or stored but not in use, and opens where what it waits on is.
 *
 * @param owner - The list's entry, its key and its place in `todo_lists`
 * @param owner.entry - The entry as written
 * @param owner.key - Its key
 * @param owner.index - Its place in `todo_lists`
 * @param ctx - The index's context
 * @returns Its rows
 */
function listFieldRows(
  owner: { readonly entry: unknown; readonly key: number; readonly index: number },
  ctx: SearchCtx,
): SearchEntry[] {
  const config = ctx.plan.config as Types.Config;
  const name = TodoList.listName(owner.entry, ctx.hass);
  const data = TodoList.listFormData(owner.entry);
  const present = todoListFieldIndex(ctx.language, TodoList.labelShape(data)).fields;
  const gateData: GateData = { card: ctx.data };
  const rows: SearchEntry[] = [];
  for (const heading of TODO_LIST_GROUPS) {
    for (const [id, appearance] of heading.fields) {
      const field = present.get(id);
      if (field === undefined) continue;
      const withheld = Plan.todoListGate(id, config);
      const stored = withheld !== undefined && Plan.listStoresWithheld(id, owner.entry);
      const status: ResultStatus =
        withheld === undefined
          ? { kind: 'live' }
          : { kind: stored ? 'inactive' : 'gated', by: withheld.unmet.field };
      rows.push({
        target: { kind: 'todo-list-field', id, key: owner.key },
        label: EditorLocalize.computeLabel(ctx.language, field.node, field.labelPath),
        yamlPath: yamlPathOf(
          ctx.plan.config as unknown as Readonly<Record<string, unknown>>,
          'todo_lists',
          owner.index,
          keyOf(field.node.name, field.configKeys),
        ),
        crumbs: [...ownerCrumbs(Profiles.ownerOf(owner.entry), ctx, name), name],
        value: listValue(field, data, owner.entry, ctx),
        ...(withheld !== undefined && {
          tag: stored
            ? interpolate(ctx.t('search.not_in_use'), {
                needs: needsText(withheld.gate, gateData, ctx.language, labelNamer(ctx)) ?? '',
              })
            : Plan.needsTag(withheld.gate, gateData, ctx.language, labelNamer(ctx)),
          needs: needsText(withheld.gate, gateData, ctx.language, labelNamer(ctx)) ?? '',
        }),
        status,
        tier: 1,
        essential: Plan.keepsControl(appearance),
        stored,
        text: folded([...fieldTexts(field, ctx, 'entry'), [name, 'heading']]),
      });
    }
  }
  return rows;
}

/**
 * The layout a query names by its YAML block, as a YAML path does: `agenda.day_cards.day_spacing`
 * is Day Cards' Day Spacing, whatever layout the search began in, so its value is read and written
 * there. The blocks of version 7 name theirs too. Anything else names no layout.
 *
 * @param query - The query as typed
 * @returns The layout, with the mode where it names one of Agenda's or Grid's, or `undefined`
 */
export function qualifiedLayout(
  query: string,
): { readonly scope: Scope; readonly mode?: Mode } | undefined {
  const [first, second, third] = query.trim().split('.');
  if (second === undefined || !/^[a-z_]/.test(second)) return undefined;
  const inAgenda = (mode: Mode) => ({ scope: 'agenda', mode }) as const;
  if (first === 'agenda') {
    const mode = modesOf('agenda').find((each) => each === second);
    // A mode's name alone, `agenda.list`, may still be the start of an option's.
    return mode && third ? inAgenda(mode) : { scope: 'agenda' };
  }
  const view = ViewConfig.VIEWS.find((each) => ViewConfig.viewBlockFor(each)?.blockKey === first);
  if (view === undefined) return undefined;
  const { layout, mode } = OLD_BLOCKS[view].place;
  if (layout === 'agenda') return inAgenda(mode);
  const one =
    layout === 'time_grid' && third ? modesOf(layout).find((each) => each === second) : undefined;
  return { scope: scopeOf(view), ...(one && { mode: one }) };
}

/** How a match ranks within its tier, highest first (the prototype's `search`). */
const SCORE = {
  exact: 100,
  // An alias that is the query, a tier of its own: below a label that is, above one holding it.
  aliasExact: 97,
  prefix: 95,
  wordStart: 90,
  substring: 80,
  allInLabel: 70,
  keyOrAlias: 60,
  optionOrHeading: 50,
  helper: 10,
  letters: 5,
} as const;

/**
 * The match tier a score falls in, highest first: the label is the query; holds it where a word
 * starts, its own start included; holds it elsewhere, or holds every word; then key or alias,
 * option or heading, helper, letters. Within a tier a page's essential settings lead, so "past"
 * finds Show Past Events before Past Date Opacity, though only the second starts with it.
 *
 * @param score - A hit's score
 * @returns Its tier
 */
function matchTier(score: number): number {
  if (score === SCORE.prefix) return SCORE.wordStart;
  if (score === SCORE.allInLabel) return SCORE.substring;
  return score;
}

/**
 * The words of a helper around the first word of the query only the helper holds: its sentence,
 * cut to a few words either side, with the words marked.
 *
 * @param written - The helper as written
 * @param terms - The query's folded words
 * @returns The phrase
 */
function phraseOf(written: string, terms: ReadonlyArray<string>): MatchedPhrase {
  const { folded: text, from } = foldMapped(written);
  const ranges = terms.flatMap((term) => {
    const at = termAt(text, term);
    return at < 0 ? [] : [[from[at][0], from[at + term.length - 1][1]] as const];
  });
  const [first, last] = [
    Math.min(...ranges.map(([start]) => start)),
    Math.max(...ranges.map(([, end]) => end)),
  ];
  // The sentence holding the match.
  let start = written.slice(0, first).search(/[^.!?]*$/);
  const tail = /[.!?](\s|$)/.exec(written.slice(last));
  let end = tail ? last + tail.index + 1 : written.length;
  start += written.slice(start).search(/\S/);
  // Cut long sentences a few words from the match.
  let lead = '';
  let trail = '';
  const before = written.slice(start, first).split(' ');
  if (before.length > 6) {
    start = first - before.slice(-5).join(' ').length;
    lead = '…';
  }
  const after = written.slice(last, end).split(' ');
  if (after.length > 7) {
    end = last + after.slice(0, 6).join(' ').length;
    trail = '…';
  }
  const shift = lead.length - start;
  return {
    text: `${lead}${written.slice(start, end)}${trail}`,
    marks: merged(ranges.map(([from, to]) => [from + shift, to + shift] as const)),
  };
}

/**
 * Sorts ranges and merges those that overlap.
 *
 * @param ranges - Ranges
 * @returns Them, in order, apart
 */
function merged(
  ranges: ReadonlyArray<readonly [number, number]>,
): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const prev = out[out.length - 1];
    if (prev && start <= prev[1]) out[out.length - 1] = [prev[0], Math.max(prev[1], end)];
    else out.push([start, end]);
  }
  return out;
}

/**
 * Where a text holds a word of the query: anywhere, as German compounds need ("farbe" in
 * "Hintergrundfarbe"), but a word shorter than three letters only where a word starts, or "at"
 * would match inside "path" and "format". Korean and Japanese are held anywhere (`UNSPACED`).
 *
 * @param text - Folded text
 * @param term - One folded word of the query
 * @returns Its index, or -1
 */
function termAt(text: string, term: string): number {
  if (term.length >= 3 || UNSPACED.test(term)) return text.indexOf(term);
  const at = ` ${text}`.replace(/\n/g, ' ').indexOf(` ${term}`);
  return at < 0 ? -1 : at;
}

/**
 * Whether a text holds a word of the query (`termAt`).
 *
 * @param text - Folded text
 * @param term - One folded word of the query
 * @returns `true` when it does
 */
function holdsTerm(text: string, term: string): boolean {
  return termAt(text, term) >= 0;
}

/** Each row's texts joined, by the sources a match tier reads, worked out once a row. */
const HAYS = new WeakMap<SearchEntry, { all: string; named: string; unhelped: string }>();

/**
 * A row's texts joined for matching: all of them, those naming it (label, key and alias), and
 * all but its helper.
 *
 * @param entry - The row
 * @returns The texts
 */
function haysOf(entry: SearchEntry): { all: string; named: string; unhelped: string } {
  let hay = HAYS.get(entry);
  if (!hay) {
    const join = (sources: ReadonlyArray<MatchSource>): string =>
      entry.text
        .filter(([, source]) => sources.includes(source))
        .map(([text]) => text)
        .join('\n');
    hay = {
      all: entry.text.map(([text]) => text).join('\n'),
      named: join(['label', 'key', 'alias']),
      unhelped: join(['label', 'key', 'alias', 'option', 'heading']),
    };
    HAYS.set(entry, hay);
  }
  return hay;
}

/**
 * How one row matches a query, if it does: every word somewhere in its texts, ranked by the best
 * text that holds them.
 *
 * @param entry - The row
 * @param wanted - The folded query
 * @param terms - Its words
 * @returns The match, or `undefined`
 */
function match(
  entry: SearchEntry,
  wanted: string,
  terms: ReadonlyArray<string>,
): Omit<SearchHit, 'entry'> | undefined {
  const hay = haysOf(entry);
  const holds = (text: string): boolean => terms.every((term) => holdsTerm(text, term));
  if (!holds(hay.all)) return undefined;
  // A path written out in full names the setting it is, before any whose own path begins with it.
  if (entry.yamlPath?.includes('.') && fold(entry.yamlPath) === wanted) {
    return { source: 'key', score: SCORE.exact };
  }

  let best = 0;
  for (const [label, source] of entry.text) {
    if (source !== 'label') continue;
    const score =
      label === wanted
        ? SCORE.exact
        : label.startsWith(wanted)
          ? SCORE.prefix
          : ` ${label}`.includes(` ${wanted}`)
            ? SCORE.wordStart
            : holdsTerm(label, wanted)
              ? SCORE.substring
              : terms.every((term) => holdsTerm(label, term))
                ? SCORE.allInLabel
                : 0;
    best = Math.max(best, score);
  }
  // An alias that is the query exactly names the setting as surely as its label would: German's
  // "Wochennummern" is Numbering's, ahead of the font sizes and colors whose labels start with it.
  if (best < SCORE.exact && aliasIs(entry, wanted)) {
    return { source: 'alias', score: SCORE.aliasExact };
  }
  if (best > 0) return { source: 'label', score: best };

  const first = (sources: ReadonlyArray<MatchSource>): MatchSource =>
    entry.text.find(
      ([text, source]) => sources.includes(source) && holdsTerm(text, terms[0]),
    )?.[1] ?? sources[0];
  if (holds(hay.named)) {
    return { source: first(['key', 'alias']), score: SCORE.keyOrAlias };
  }
  if (holds(hay.unhelped)) {
    return { source: first(['option', 'heading']), score: SCORE.optionOrHeading };
  }
  // Found only through its helper: ranked last, with the phrase that matched.
  const others = hay.unhelped;
  const helper = entry.text.find(
    ([text, source]) =>
      source === 'helper' &&
      terms.some((term) => !holdsTerm(others, term) && holdsTerm(text, term)),
  );
  return {
    source: 'helper',
    score: SCORE.helper,
    phrase: helper
      ? phraseOf(
          helper[2],
          terms.filter((term) => holdsTerm(helper[0], term)),
        )
      : undefined,
  };
}

/**
 * Whether one of a row's aliases, each a phrase of its comma-separated list, is the query.
 *
 * @param entry - The row
 * @param wanted - The folded query
 * @returns `true` when one is
 */
function aliasIs(entry: SearchEntry, wanted: string): boolean {
  // Split as written: folding turns the commas between them into spaces.
  return entry.text.some(
    ([, source, written]) =>
      source === 'alias' && written.split(',').some((alias) => fold(alias) === wanted),
  );
}

/** What a stretch of the day names: Grid's first and last hour. */
const HOUR_FIELDS: ReadonlyArray<FieldId> = [
  'layout:time_grid.start_time',
  'layout:time_grid.end_time',
];

/** What a row is named by, which a mistyped query is matched against: never its helper. */
const NAMED_BY: ReadonlySet<MatchSource> = new Set(['label', 'key', 'alias', 'heading']);

/**
 * Whether every term of a query is a word of a label, or the start of one, give or take one typo
 * (two in a word of eight letters or more): a letter missed, added, changed, or two swapped. A
 * term of fewer than four letters has to be exact, where one typo would match nearly anything.
 *
 * @param label - Folded label
 * @param terms - The folded query's words
 * @returns `true` when it does
 */
function nearlyHolds(label: string, terms: ReadonlyArray<string>): boolean {
  const words = label.split(' ');
  return terms.every((term) =>
    words.some((word) => {
      if (word.startsWith(term)) return true;
      if (term.length < 4) return false;
      const allowed = term.length >= 8 ? 2 : 1;
      // A word may run on past the term, so its start is compared as well as its whole.
      return [word, word.slice(0, term.length)].some(
        (candidate) => typoDistance(term, candidate, allowed) <= allowed,
      );
    }),
  );
}

/**
 * How many typos turn one word into another, a swap of neighbors counting as one (optimal string
 * alignment), stopping once it is past a bound.
 *
 * @param a - One word
 * @param b - The other
 * @param bound - The most worth counting
 * @returns The count, or `bound + 1` once past it
 */
function typoDistance(a: string, b: string, bound: number): number {
  if (Math.abs(a.length - b.length) > bound) return bound + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, before[j - 2]! + 1);
      }
      row.push(value);
      least = Math.min(least, value);
    }
    if (least > bound) return bound + 1;
    before = previous;
    previous = row;
  }
  return previous[b.length]!;
}

/**
 * Whether a label holds a query's letters in order.
 *
 * @param label - Folded label
 * @param letters - The query's letters, without spaces
 * @returns `true` when it does
 */
function holdsLetters(label: string, letters: string): boolean {
  let at = 0;
  // By UTF-16 unit on both sides, so a character outside the basic plane compares whole.
  for (let unit = 0; unit < label.length && at < letters.length; unit++) {
    if (label[unit] === letters[at]) at++;
  }
  return at === letters.length;
}

/**
 * The rows a query finds, best first: by tier, then by match tier (`matchTier`), essential
 * settings before the others, then by how well, then in the index's order. A
 * query of three letters or more whose words no row holds falls back to the labels holding its
 * letters in order.
 *
 * Its small words count only while what names a row holds them: "opens in" finds Opens In, and "font
 * size of the day" every row with a font size and a day (`small-words.ts`).
 *
 * @param index - The index
 * @param query - As typed
 * @param language - The editor's language, whose small words these are
 * @returns The hits; none for a query of nothing but space
 */
export function search(
  index: ReadonlyArray<SearchEntry>,
  query: string,
  language = 'en',
): SearchHit[] {
  const wanted = fold(query);
  if (wanted === '') return [];
  const order = new Map(index.map((entry, at) => [entry, at]));
  const holding = (words: ReadonlyArray<string>): SearchHit[] =>
    index.flatMap((entry) => {
      const found = match(entry, words.join(' '), words);
      return found ? [{ entry, ...found }] : [];
    });
  let terms: ReadonlyArray<string> = wanted.split(' ');
  let hits = holding(terms);
  if (!hits.some(({ score }) => score >= SCORE.keyOrAlias)) {
    const telling = tellingWords(terms, language);
    if (isHours(query)) {
      hits = index
        .filter(({ target }) => target.kind === 'field' && HOUR_FIELDS.includes(target.id))
        .map((entry) => ({ entry, source: 'alias' as const, score: SCORE.keyOrAlias }));
    } else if (telling.length < terms.length) {
      terms = telling;
      hits = holding(terms);
    }
  }
  const letters = wanted.replace(/ /g, '');
  if (hits.length === 0 && letters.length >= 3) {
    hits = index.flatMap((entry) =>
      entry.text.some(([text, source]) => source === 'label' && holdsLetters(text, letters))
        ? [{ entry, source: 'label' as const, score: SCORE.letters }]
        : [],
    );
  }
  // Still nothing: a word or two mistyped, `fomt size`, `seperators`, in what a row is named by.
  if (hits.length === 0) {
    hits = index.flatMap((entry) => {
      const near = entry.text.find(
        ([text, source]) => NAMED_BY.has(source) && nearlyHolds(text, terms),
      );
      return near ? [{ entry, source: near[1], score: SCORE.letters }] : [];
    });
  }
  return hits.sort(
    (a, b) =>
      a.entry.tier - b.entry.tier ||
      matchTier(b.score) - matchTier(a.score) ||
      Number(b.entry.essential) - Number(a.entry.essential) ||
      b.score - a.score ||
      order.get(a.entry)! - order.get(b.entry)!,
  );
}

/** A result as the list draws it: one row, or one field of several calendars folded together. */
export type ResultItem =
  | { readonly kind: 'hit'; readonly hit: SearchHit }
  | { readonly kind: 'calendars'; readonly id: FieldId; readonly hits: ReadonlyArray<SearchHit> };

/**
 * Folds the hits for one field of several calendar entries into one item, where the first of
 * them ranks; a field of one entry stays a row.
 *
 * @param hits - The hits, ranked
 * @returns The items, in the same order
 */
export function collapse(hits: ReadonlyArray<SearchHit>): ResultItem[] {
  // Split This Calendar and the rules fold as a field of every entry does.
  const groupOf = (target: SearchTarget): FieldId | undefined =>
    target.kind === 'entry-field'
      ? target.id
      : target.kind === 'split'
        ? SPLIT_GROUP
        : target.kind === 'rules'
          ? RULES_GROUP
          : undefined;
  const byField = new Map<FieldId, SearchHit[]>();
  for (const hit of hits) {
    const id = groupOf(hit.entry.target);
    if (id === undefined) continue;
    const list = byField.get(id) ?? [];
    list.push(hit);
    byField.set(id, list);
  }
  const items: ResultItem[] = [];
  for (const hit of hits) {
    const id = groupOf(hit.entry.target);
    const group = id === undefined ? undefined : byField.get(id);
    if (id === undefined || group === undefined || group.length < 2) {
      items.push({ kind: 'hit', hit });
    } else if (group[0] === hit) items.push({ kind: 'calendars', id, hits: group });
  }
  return items;
}

/** The id Split This Calendar's rows fold under. */
export const SPLIT_GROUP: FieldId = 'calendar:split';

/** The id the rules' rows fold under. */
export const RULES_GROUP: FieldId = 'calendar:rules';

/**
 * Where a label shows the query's words, to mark them: the first place each word occurs, in the
 * label as written, however folding moved its letters.
 *
 * @param label - The label
 * @param query - As typed
 * @param language - The editor's language
 * @returns The ranges, in order and apart
 */
export function highlight(
  label: string,
  query: string,
  language = 'en',
): ReadonlyArray<readonly [start: number, end: number]> {
  const wanted = fold(query);
  if (wanted === '') return [];
  const { folded: text, from } = foldMapped(label);
  const words = wanted.split(' ');
  const terms = words.every((term) => holdsTerm(text, term))
    ? words
    : tellingWords(words, language);
  return merged(
    terms.flatMap((term) => {
      const at = termAt(text, term);
      return at < 0 ? [] : [[from[at][0], from[at + term.length - 1][1]] as const];
    }),
  );
}
