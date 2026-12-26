/**
 * The visual editor, mounted, read and driven by field id.
 *
 * A test names a field by its id, as `src/rendering/editor/field-index.ts` builds it:
 * `events:show_time`, `layout:time_grid.start_time`, `calendar:name`, `button:icon`. It names
 * an owner where the id repeats, because two calendars, two blocks of one calendar and two
 * toolbar buttons each draw the same ids. An entry or a button is named by its place in the list,
 * or by the key the editor gives it, which stays with it wherever the list moves it. This module is
 * the one place that knows how today's editor draws its forms. The redesign changes that several
 * times: closed panels stopped mounting their forms, entries and buttons gained stable keys,
 * panels became pages. Each of those changes this module and leaves the tests that go through it
 * alone.
 *
 * Today the card's fields sit one to a form on the overview and on one page per section, a calendar
 * entry's one to a form on that entry's own page, and only the open place draws its forms. A helper
 * that needs a field elsewhere goes there as a user would (`openPageOf`): to a section page from
 * its row on the overview, to an entry's page from the entry's row. `openPanels` visits every
 * page and every entry's, keeping what each drew for the synchronous helpers to read. Every form
 * is an `ha-form`, told apart by the class the editor gives it:
 *
 * | Class                             | Owner   | Scope                                          |
 * | --------------------------------- | ------- | ---------------------------------------------- |
 * | `field-form`                      | card    | its wrapper's `data-field` id                  |
 * | `entity-form`                     | entry   | `calendar`                                     |
 * | `button-form`                     | button  | `button`                                       |
 * | `filter-form`                     | chassis | `filter` (the search field)                    |
 * | `quick-setup-form`                | chassis | `quick_setup`                                  |
 * | `add-calendar-form`               | chassis | `add_calendar` (Add's picker)                  |
 * | `entry-calendar-form`             | chassis | `entry_calendar` (an entry page's Calendar)    |
 * | `split-form`                      | chassis | `split` (Split This Calendar's own fields)     |
 * | `people-form`                     | chassis | `people` (Add's and an identity page's fields) |
 *
 * Starting Layout is the editor's own radio group rather than a form. The id `display:view` still
 * names it, for `changeField` and `valueOf`, which choose and read it as a user does. Which layout
 * a test edits is chosen with `editLayout`, which opens that layout as a user does, and read with
 * `layoutOf`. A toolbar button's fields sit in its row, which a helper opens as a user does.
 *
 * A color field is the editor's own control too (`colors.ts`), drawn for the color, or for the
 * mode it absorbs (`events:accent_color_mode`), with the color's value inside. It stands in as a
 * form for those ids (`colorForm`): its schema and data are theirs, so every helper reads it as it
 * reads any field, and a change sent to it is made in the control as a user makes it, by its rows,
 * its swatches, or Custom and the text typed there (`driveColor`).
 *
 * The chassis scopes are this module's own: `field-index.ts` indexes the nine panels, calendar
 * entries and toolbar buttons, and the chassis draws forms that belong to none of them. They
 * follow the same pattern, `filter:search`. An `ha-form` of any other class fails every helper,
 * so a form the editor gains cannot slip past them unnoticed.
 *
 * An id may also name a block that nests its fields' data (`card:toolbar`, `layout:time_grid`),
 * whose value is the object the form holds for it, or a heading a form draws (`button:heading`).
 */

import { setImmediate as nodeImmediate, setTimeout as nodeTimeout } from 'node:timers';

import { afterAll } from 'vitest';

import * as Config from '../../src/config/config';
import type * as Types from '../../src/config/types';
import type { Mode } from '../../src/config/v8/types';
import * as Buttons from '../../src/rendering/editor/buttons';
import { isLegendField } from '../../src/rendering/editor/chips';
import * as Colors from '../../src/rendering/editor/colors';
import { CalendarCardProEditor } from '../../src/rendering/editor/element';
import * as Entities from '../../src/rendering/editor/entities';
import {
  type FieldId,
  type IndexedField,
  buildFieldIndex,
  buttonFieldIndex,
  entityFieldIndex,
  entrySchema,
  fieldHelper,
  fieldId,
  fieldLabel,
  parseFieldId,
  todoListFieldIndex,
} from '../../src/rendering/editor/field-index';
import type { HaFormSchema } from '../../src/rendering/editor/ha-form';
import * as HassKey from '../../src/rendering/editor/hass-key';
import { withCardActionLabels } from '../../src/rendering/editor/hass-localize';
import { homeMode } from '../../src/rendering/editor/layout-lines';
import { readsField } from '../../src/rendering/editor/modes';
import {
  ENTRY_GROUPS,
  PAGES,
  type PageId,
  TOPIC_PAGES,
  isUnscopedPage,
  placementOf,
  topicsFor,
} from '../../src/rendering/editor/pages';
import { type SchemaCtx, walkSchema } from '../../src/rendering/editor/panels';
import { PREFS_KEY } from '../../src/rendering/editor/prefs';
import { toNested, toWorking } from '../../src/rendering/editor/profiles';
import * as Routing from '../../src/rendering/editor/routing';
import {
  TOOLBAR_BUTTON_PATH,
  buildToolbarButtonSchema,
  cardSubforms,
  narrowSchema,
} from '../../src/rendering/editor/schemas/card';
import {
  QUICK_SETUP_CALENDARS_SCHEMA,
  QUICK_SETUP_TAPS_SCHEMA,
  QUICK_SETUP_TOOLBAR_SCHEMA,
  QUICK_SETUP_WEATHER_SCHEMA,
} from '../../src/rendering/editor/schemas/quick-setup';
import { chassisSchemas } from '../../src/rendering/editor/subforms';
import * as TodoList from '../../src/rendering/editor/todo-list';
import { todoOnly } from '../../src/rendering/editor/todos';
import { universeIndex } from '../../src/rendering/editor/universe';
import * as Value from '../../src/rendering/editor/value';
import { CARD_TAG } from '../../src/rendering/editor/views/pick';
import * as WordLists from '../../src/rendering/editor/word-lists';
import {
  type EditorWorkspace,
  WORKSPACES,
  isAgendaView,
  isWorkspace,
  scopeOf as scopeOfWorkspace,
} from '../../src/rendering/editor/workspace';
import * as Helpers from '../../src/utils/helpers';

/** An `ha-form` as the editor hands it its properties. */
export interface FormElement extends HTMLElement {
  schema: ReadonlyArray<HaFormSchema>;
  data: Record<string, unknown>;
  hass?: Types.Hass;
  computeLabel?: (schema: HaFormSchema, data?: unknown, options?: { path?: string[] }) => string;
  computeHelper?: (schema: HaFormSchema, options?: { path?: string[] }) => string | undefined;
}

/** An editor element the helpers can read: mounted, with an update to await. */
export type EditorElement = HTMLElement & { readonly updateComplete: Promise<unknown> };

/** The editor as `mountEditor` hands it back, taking any configuration a test writes. */
export type MountedEditor = CalendarCardProEditor & {
  hass: unknown;
  setConfig(config: unknown): void;
};

/**
 * Who draws a form. An entry is a calendar block, and a button a toolbar button, by its position
 * in `entities` or `toolbar.buttons`, or by the key the editor gives it (`keysOf`), which stays with
 * it wherever the list moves it; with neither, either means any of them. Named by its key, an entry
 * or a button is also an owner as the editor writes for one (`write-frames.ts` › `WriteOwner`).
 */
export type Owner =
  | { readonly kind: 'card' }
  | { readonly kind: 'chassis' }
  | { readonly kind: 'entry'; readonly index?: number; readonly key?: number }
  | { readonly kind: 'button'; readonly index?: number; readonly key?: number };

/** The card's own settings: the panels' forms and the toolbar buttons' caption. */
export const CARD: Owner = { kind: 'card' };

/** The forms above the panels, belonging to none of them. */
export const CHASSIS: Owner = { kind: 'chassis' };

/**
 * A calendar block, by its position in the configuration's `entities`, not among the panels
 * drawn: a search can leave out the panels before it. Or by its key, which a removal above it, a
 * duplicate or the calendar picker does not move.
 *
 * @param at - Position in `entities`, or `{ key }`; every block when omitted
 * @returns The owner
 */
export function entry(at?: number | { readonly key: number }): Owner {
  if (at === undefined) return { kind: 'entry' };
  return typeof at === 'number' ? { kind: 'entry', index: at } : { kind: 'entry', key: at.key };
}

/**
 * A toolbar button, by its position in `toolbar.buttons`, or by its key.
 *
 * @param at - Position in the list, or `{ key }`; every button when omitted
 * @returns The owner
 */
export function button(at?: number | { readonly key: number }): Owner {
  if (at === undefined) return { kind: 'button' };
  return typeof at === 'number' ? { kind: 'button', index: at } : { kind: 'button', key: at.key };
}

/** Chassis forms, by class, with the scope their ids take. */
const CHASSIS_FORMS: Readonly<Record<string, string>> = {
  'filter-form': 'filter',
  'quick-setup-form': 'quick_setup',
  'add-calendar-form': 'add_calendar',
  'entry-calendar-form': 'entry_calendar',
  'split-form': 'split',
  'people-form': 'people',
};

/** The editor's own radio groups, by the id a test names them with, with each input's name. */
const RADIO_GROUPS: Readonly<Record<string, string>> = {
  'display:view': 'view',
};

const CHASSIS_SCOPES: ReadonlySet<string> = new Set([...Object.values(CHASSIS_FORMS), 'display']);

/** The overview's search field. */
const SEARCH_FIELD = 'filter:search';

/** One form the editor draws, with who draws it and the scope of its ids. */
interface Drawn {
  readonly form: FormElement;
  readonly kind: Owner['kind'];
  /** Position in `entities` or `toolbar.buttons`, for an entry's or a button's form. */
  readonly index?: number;
  /** The key the editor gives that entry or button. */
  readonly key?: number;
  readonly scope: string;
  /** Place among every form the editor draws, counted from 1, to tell two forms apart. */
  readonly place: number;
  /** The page it was drawn on, for a form `openPanels` kept from a page no longer open. */
  readonly page?: string;
  /**
   * A whole-card setting drawn on a topic though its home is a Whole Card page (`pages.ts` ›
   * `copy`): the same field as its home's form, which a visit of every page keeps instead.
   */
  readonly copy?: boolean;
}

/** A node a form draws, as `walkSchema` visits it. */
interface Visit {
  readonly node: HaFormSchema;
  readonly path: ReadonlyArray<string>;
  readonly dataPath: ReadonlyArray<string>;
}

interface Found extends Drawn {
  readonly visit: Visit;
  /** Every form drawing a block, where the fields it nests sit in forms of their own. */
  readonly all?: ReadonlyArray<Found>;
}

/**
 * The editor's private state the harness reads: the configuration it holds, the contexts its
 * builders and its filter read, and the key it gives each entry and each button, which a drawn
 * panel names (`data-entry-key`, `data-button-key`).
 */
interface EditorState {
  readonly _config?: Types.Config;
  /** The context every builder reads (`element.ts` › `_ctx`). */
  readonly _ctx: SchemaCtx;
  /** A key per calendar entry, in list order (`element.ts` › `_entryKeysFor`). */
  readonly _entryKeys?: ReadonlyArray<number>;
  /** A key per toolbar button, in list order (`element.ts` › `_buttonKeysFor`). */
  readonly _buttonKeys?: ReadonlyArray<number>;
}

/**
 * The editor's private state.
 *
 * @param editor - Editor element
 * @returns The members the harness reads
 */
function stateOf(editor: EditorElement): EditorState {
  return editor as unknown as EditorState;
}

/**
 * The schema context a kept form was drawn in, by what it holds: the editor's own, else the first
 * layout's that builds it. A layout's topics draw in that layout, and Whole Card's pages in the
 * shared scope, while the editor may since have moved on.
 *
 * @param editor - Editor element
 * @param builds - Whether a context builds what the form draws
 * @returns The context
 */
function drawnCtx(editor: EditorElement, builds: (ctx: SchemaCtx) => boolean): SchemaCtx {
  const reads = editor as unknown as {
    _ctx: SchemaCtx;
    _ctxIn(scope: string, edited?: object): SchemaCtx;
  };
  // A page turned to one of Agenda's modes, kept since, was drawn from that mode's lines.
  const layout = scopeFor(editor);
  const mode = MODE_OF[layout];
  if (mode !== undefined && !isTopic(openPage(editor) ?? '')) {
    const ctx = reads._ctxIn(layout === 'summary' ? 'list' : layout, { layout: 'agenda', mode });
    if (builds(ctx)) return ctx;
  }
  if (builds(reads._ctx)) return reads._ctx;
  for (const scope of WORKSPACES) {
    const ctx = reads._ctxIn(scope);
    if (builds(ctx)) return ctx;
  }
  return reads._ctx;
}

/** The card's form data as the editor reads it for a context. */
const dataOf = (editor: EditorElement, ctx: SchemaCtx): Record<string, unknown> =>
  (
    editor as unknown as {
      _dataIn(workspace: string, edited?: object): Record<string, unknown>;
    }
  )._dataIn(ctx.workspace ?? ctx.view, ctx.edited);

/**
 * Whether a page turned to one of Agenda's modes draws a card field: on a topic only those the mode can
 * hold a value of its own for, and on the whole card's own pages every one.
 *
 * @param field - The field
 * @param workspace - The layout it is built for
 * @returns `true` where it does, and for any other layout
 */
export function drawnInMode(field: IndexedField, workspace: string): boolean {
  const mode = MODE_OF[workspace] as Mode | undefined;
  if (mode === undefined || !isTopic(placementOf(field.id)?.page ?? '')) return true;
  return readsField(field, { layout: 'agenda', mode });
}

/**
 * The configuration the editor holds, for telling which entry or button a form belongs to.
 *
 * @param editor - Editor element
 * @returns Its merged configuration, if it has one
 */
function heldConfig(editor: EditorElement): Types.Config | undefined {
  return stateOf(editor)._config;
}

/**
 * Fails where the harness and the editor disagree about what a panel draws.
 *
 * @param what - The panel, for the message
 * @returns Never
 */
function outOfStep(what: string): never {
  throw new Error(
    `${what}: await editor.updateComplete first, or bring tests/helpers/editor-host.ts back ` +
      'in step with how element.ts draws it.',
  );
}

/**
 * Which calendar entry the entry page open belongs to, by the key the editor gives each entry
 * (`data-entry-key`) and keeps in list order. Two entries of one calendar can hold the same form
 * data, so the key is what tells them apart.
 *
 * The key is the editor's own word for it, so the page is also held to what the harness works
 * out on its own: an entry the configuration holds, whose forms each hold that entry's data, as
 * `entities.ts` › `toEntityFormData` projects it, narrowed to the form's own field
 * (`routing.ts` › `formDataFor`). Where any of that fails, the helper fails rather
 * than guess: a page the editor drew for the wrong entry would otherwise read as that entry's.
 *
 * @param editor - Editor element
 * @param root - Its shadow root
 * @returns Position in `entities` by the entry page open, empty when none is
 */
function entryIndexes(editor: EditorElement, root: ShadowRoot): Map<Element, number> {
  const indexes = new Map<Element, number>();
  const pages = [...root.querySelectorAll('.entry-page')];
  if (pages.length === 0) return indexes;
  if (pages.length > 1) outOfStep(`The editor draws ${pages.length} entry pages at once`);

  const { _config: config, _entryKeys: keys = [] } = stateOf(editor);
  const entries = config?.entities ?? [];
  const page = pages[0];
  const key = page.getAttribute('data-entry-key');
  const index = key === null ? -1 : keys.indexOf(Number(key));
  if (index < 0 || index >= entries.length) {
    outOfStep(`An entry page keyed ${key ?? 'nothing'} matches no entry`);
  }
  const data = Entities.toEntityFormData(entries[index], entries);
  for (const form of page.querySelectorAll<FormElement>('ha-form.entity-form')) {
    if (
      !Value.deepEqual(asWritten(form), asWritten(form, Routing.formDataFor(data, form.schema)))
    ) {
      outOfStep(`The page of entry ${index} holds another entry's data`);
    }
  }
  indexes.set(page, index);
  return indexes;
}

/**
 * A form's data as it writes it: a word list drawn one term at a time (`text` with `multiple`)
 * holds its terms, and writes them as one pattern (`word-lists.ts` › `toPattern`), where an empty
 * list writes no line at all, as an absent value is none.
 *
 * @param form - The form
 * @param data - Data in its shape, its own when omitted
 * @returns The data, each list of terms as the pattern it writes and no line where it writes none
 */
function asWritten(
  form: FormElement,
  data: Readonly<Record<string, unknown>> = form.data,
): Record<string, unknown> {
  const written = { ...data };
  for (const node of form.schema) {
    const selector = 'selector' in node ? node.selector : undefined;
    if (selector === undefined || !('text' in selector) || selector.text?.multiple !== true)
      continue;
    const value = written[node.name];
    const pattern = Array.isArray(value) ? WordLists.toPattern(value.map(String)) : value;
    if (pattern === '' || pattern === undefined) delete written[node.name];
    else written[node.name] = pattern;
  }
  return written;
}

/**
 * Which toolbar button each drawn button row belongs to, by the key the editor gives each
 * button's row (`data-button-key`) and keeps in list order. Each of the row's forms must hold
 * that button's data, narrowed to its own field; where one does not, the helper fails rather
 * than guess.
 *
 * @param editor - Editor element
 * @param root - Its shadow root
 * @returns Position in `toolbar.buttons` by row
 */
function buttonIndexes(editor: EditorElement, root: ShadowRoot): Map<Element, number> {
  const indexes = new Map<Element, number>();
  const panels = [...root.querySelectorAll('.button-row')];
  if (panels.length === 0) return indexes;

  const { _config: config, _buttonKeys: keys = [] } = stateOf(editor);
  const written = config === undefined ? [] : Buttons.writtenButtons(config);
  for (const panel of panels) {
    const key = panel.getAttribute('data-button-key');
    const index = key === null ? -1 : keys.indexOf(Number(key));
    if (index < 0 || index >= written.length) {
      outOfStep(`A toolbar button row keyed ${key ?? 'nothing'} matches no button`);
    }
    const data = Buttons.toButtonFormData(written[index]);
    for (const form of panel.querySelectorAll<FormElement>('ha-form.button-form')) {
      if (!Value.deepEqual(form.data, Routing.formDataFor(data, form.schema))) {
        outOfStep(`The row of toolbar button ${index} holds another button's data`);
      }
    }
    indexes.set(panel, index);
  }
  return indexes;
}

/**
 * The key an entry's page or a button's panel names.
 *
 * @param panel - The page or panel, if any
 * @returns Its key, or undefined where it names none
 */
function keyOf(panel: Element | null): number | undefined {
  const key = panel?.getAttribute('data-entry-key') ?? panel?.getAttribute('data-button-key');
  return key === null || key === undefined ? undefined : Number(key);
}

/** The scope of every form a helper has placed, kept for one a render has since replaced. */
const formScopes = new WeakMap<Element, string>();

/**
 * Places one form the editor draws: who draws it and the scope of its ids.
 *
 * @param form - The form
 * @param place - Its place among every form drawn, counted from 1
 * @param entries - Position in `entities` by entry page
 * @param buttons - Position in `toolbar.buttons` by button panel
 * @returns The form, placed
 */
function placeForm(
  form: FormElement,
  place: number,
  entries: ReadonlyMap<Element, number>,
  buttons: ReadonlyMap<Element, number>,
): Drawn {
  const classes = form.classList;
  const control = colorControls.get(form) ?? composedControls.get(form);
  if (control !== undefined) {
    const id = control.getAttribute('data-field')!;
    const page = control.closest('.entry-page');
    if (page !== null) {
      return {
        form,
        kind: 'entry',
        index: entries.get(page),
        key: keyOf(page),
        scope: 'calendar',
        place,
      };
    }
    return { form, kind: 'card', scope: parseFieldId(id).scope, place };
  }
  if (classes.contains('field-form')) {
    const id = form.closest('[data-field]')?.getAttribute('data-field');
    if (!id) outOfStep('A field form outside a field wrapper');
    return { form, kind: 'card', scope: parseFieldId(id).scope, place };
  }
  if (classes.contains('entity-form')) {
    const page = form.closest('.entry-page');
    const index = page === null ? undefined : entries.get(page);
    return { form, kind: 'entry', index, key: keyOf(page), scope: 'calendar', place };
  }
  if (classes.contains('button-form')) {
    const panel = form.closest('.button-row');
    const index = panel === null ? undefined : buttons.get(panel);
    return { form, kind: 'button', index, key: keyOf(panel), scope: 'button', place };
  }
  const chassis = Object.keys(CHASSIS_FORMS).find((name) => classes.contains(name));
  if (chassis !== undefined) {
    return { form, kind: 'chassis', scope: CHASSIS_FORMS[chassis], place };
  }
  throw new Error(
    `The editor draws an ha-form the harness does not know, class "${form.className}": ` +
      'teach tests/helpers/editor-host.ts its owner and scope.',
  );
}

/**
 * Every form the editor draws, in document order, with its owner and scope.
 *
 * @param editor - Editor element
 * @returns The forms
 */
function drawnForms(editor: EditorElement): Drawn[] {
  const root = editor.shadowRoot;
  if (root === null) {
    throw new Error('The editor has not rendered: mount it, and await its first update.');
  }
  const live = liveForms(editor, root);
  const open = openPage(editor);
  // Quick Setup and the migration choice draw in place of every page, and a search draws what it
  // finds of every page on the overview itself.
  const results =
    root.querySelector('.overview') !== null && root.querySelector('[data-focus^="nav:"]') === null;
  const paged = root.querySelector('.overview, .page') !== null && !results;
  // Search results draw the card's fields themselves, and calendar entries as rows: an entry's
  // fields are still on its page.
  const kept = paged
    ? keptForms(editor).filter((drawn) => drawn.page !== open)
    : results
      ? keptForms(editor).filter((drawn) => drawn.page?.startsWith('entry:'))
      : [];
  return [...live, ...kept.map((drawn, at) => ({ ...drawn, place: live.length + at + 1 }))];
}

/**
 * The forms the open place draws, in document order, with their owners and scopes.
 *
 * @param editor - Editor element
 * @param root - Its shadow root
 * @param page - The page they are drawn on, for keeping them
 * @returns The forms
 */
function liveForms(editor: EditorElement, root: ShadowRoot, page?: string): Drawn[] {
  const entries = entryIndexes(editor, root);
  const buttons = buttonIndexes(editor, root);
  // A color control stands for the fields it edits, Custom's text field among them, and any other
  // control the editor composes for its field (`composedForm`).
  return [...root.querySelectorAll<HTMLElement>('ha-form, .color-field, [data-composed]')]
    .filter((form) => form.closest('[inert]') === null)
    .flatMap((node) =>
      (node.classList.contains('color-field')
        ? [colorForm(editor, node)]
        : node.hasAttribute('data-composed')
          ? [composedForm(editor, node)]
          : node.closest('.color-field, [data-composed]') === null
            ? [node as FormElement]
            : []
      ).map((form) => ({ form, copy: node.closest('[data-copy]') !== null })),
    )
    .map(({ form, copy }, at) => {
      const drawn = { ...placeForm(form, at + 1, entries, buttons), page, copy };
      formScopes.set(form, drawn.scope);
      return drawn;
    });
}

/** The control each color control's stand-in form stands for, by stand-in. */
const colorControls = new WeakMap<Element, Element>();

/** The stand-in form for each color control, by the control's wrapper. */
const colorForms = new WeakMap<Element, FormElement>();

/**
 * A color control's spec and the fields it edits as drawn now: the field it is drawn for, and the
 * value of a mode it absorbs while its gate draws it (`colors.ts` › `cardColorFields`).
 *
 * @param editor - Editor element
 * @param anchor - The id the control's wrapper names
 * @returns The spec and the fields, in order
 */
function colorFieldsOf(
  editor: EditorElement,
  control: Element,
  anchor: FieldId,
): {
  readonly spec: Colors.ColorSpec;
  readonly fields: ReadonlyArray<IndexedField>;
  readonly data: Record<string, unknown>;
} {
  // A to-do list's color, on its page: the list's own entry, by the key its page is drawn for.
  const list = control.closest('.todo-list-page')?.getAttribute('data-page');
  if (list) {
    const reads = editor as unknown as { _todoListEntry(key: number): unknown };
    const entry = reads._todoListEntry(Number(list.slice('todo_list:'.length)));
    return {
      spec: Colors.todoListColorSpec(anchor)!,
      data: TodoList.listFormData(entry),
      fields: [todoListFieldIndex().fields.get(anchor)!],
    };
  }
  const config = heldConfig(editor);
  const key = keyOf(control.closest('.entry-page'));
  const entities = config?.entities ?? [];
  const entry = key === undefined ? undefined : entities[keysOf(editor, 'entry').indexOf(key)];
  const colorsIn = (each: SchemaCtx) =>
    key === undefined ? Colors.cardColorFields(each) : Colors.entryColorFields(each);
  const ctx = drawnCtx(editor, (each) => colorsIn(each).specs.has(anchor));
  const colors = colorsIn(ctx);
  const spec = colors.specs.get(anchor);
  if (spec === undefined) outOfStep(`'${anchor}' is drawn as a color control but is no color`);
  if (key !== undefined && entry === undefined) outOfStep(`No entry is keyed ${key}`);
  const present =
    entry === undefined
      ? buildFieldIndex(ctx).fields
      : entityFieldIndex(entrySchema(entry, ctx)).fields;
  const data =
    entry === undefined ? dataOf(editor, ctx) : Entities.toEntityFormData(entry, entities);
  const ids = spec.mode === anchor ? [anchor, spec.value] : [anchor];
  return { spec, data, fields: ids.flatMap((id) => (present.has(id) ? [present.get(id)!] : [])) };
}

/**
 * A color control as a form standing for the fields it edits, so a test names them by id as it
 * names any field: its schema is theirs, its data the editor's own for them, its labels and
 * helpers theirs. A change it is sent is made in the control as a user makes it: a row, a swatch,
 * or Custom and the text typed there (`driveColor`).
 *
 * @param editor - Editor element
 * @param control - The control's wrapper, `.color-field`
 * @returns The stand-in
 */
function colorForm(editor: EditorElement, control: Element): FormElement {
  const known = colorForms.get(control);
  if (known !== undefined) return known;
  const anchor = control.getAttribute('data-field')!;
  const form = document.createElement('div') as unknown as FormElement;
  form.className = 'color-form';
  const fieldOf = (node: HaFormSchema): IndexedField | undefined =>
    colorFieldsOf(editor, control, anchor).fields.find((field) => field.node.name === node.name);
  Object.defineProperties(form, {
    schema: {
      get: () => colorFieldsOf(editor, control, anchor).fields.flatMap((field) => field.lifted),
    },
    data: {
      get: () => Routing.formDataFor(colorFieldsOf(editor, control, anchor).data, form.schema),
    },
    // As Custom's text field is handed it (`element.ts` › `_feed`).
    hass: {
      get: () => {
        const hass = (editor as unknown as { hass?: Types.Hass }).hass;
        const language = stateOf(editor)._ctx.language;
        return HassKey.needsLiveHass(form.schema)
          ? withCardActionLabels(hass, language)
          : HassKey.steadyHass(hass, language);
      },
    },
    computeLabel: {
      value: (node: HaFormSchema) => {
        const field = fieldOf(node);
        return field === undefined ? '' : fieldLabel(field, stateOf(editor)._ctx.language);
      },
    },
    // The state words the control shows under it lead its helper, as a text field's do.
    computeHelper: {
      value: (node: HaFormSchema) => {
        const field = fieldOf(node);
        if (field === undefined) return undefined;
        const words = control.querySelector('.color-words')?.textContent?.trim();
        return (
          [words ? `${words}.` : undefined, fieldHelper(field, stateOf(editor)._ctx)]
            .filter((part) => part !== undefined)
            .join(' ') || undefined
        );
      },
    },
  });
  // Where it sits is where its control sits.
  form.closest = ((selector: string) => control.closest(selector)) as typeof form.closest;
  form.dispatchEvent = (event: Event): boolean => {
    driveColor(editor, control, anchor, (event as CustomEvent).detail?.value ?? {});
    return true;
  };
  colorControls.set(form, control);
  colorForms.set(control, form);
  return form;
}

/**
 * Makes a change sent to a color control's stand-in in the control itself, as a user would:
 * opens it, then for each field that moved, a mode before its value, chooses the row that writes
 * the value, the swatch that is it, Default for none, or Custom and types it. Rendered
 * synchronously between steps (Lit's `performUpdate`), as `emitChange` is synchronous.
 *
 * @param editor - Editor element
 * @param control - The control's wrapper
 * @param anchor - The id it is drawn for
 * @param incoming - The stand-in's whole data, as a form sends it
 */
function driveColor(
  editor: EditorElement,
  control: Element,
  anchor: FieldId,
  incoming: Record<string, unknown>,
): void {
  const element = editor as unknown as { requestUpdate(): void; performUpdate(): void };
  const draw = (): void => {
    element.requestUpdate();
    element.performUpdate();
  };
  const choose = (selector: string, what: string): void => {
    const input = control.querySelector<HTMLInputElement>(`${selector} input`);
    if (!input) outOfStep(`The color control for '${anchor}' offers no ${what}`);
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    draw();
  };
  const toggle = control.querySelector<HTMLButtonElement>('.color-toggle');
  if (!toggle) outOfStep(`The color control for '${anchor}' draws no button`);
  if (toggle.getAttribute('aria-expanded') !== 'true') {
    toggle.click();
    draw();
  }
  const { spec, fields } = colorFieldsOf(editor, control, anchor);
  const before = colorForm(editor, control).data;
  for (const field of fields) {
    const was = atPath(before, [...field.dataPath, field.node.name]);
    const value = atPath(incoming, [...field.dataPath, field.node.name]);
    if (Value.deepEqual(was, value)) continue;
    if (field.id === spec.mode) {
      const source = spec.sources.find(
        ({ write }) => write !== 'reset' && write[spec.mode!] === value,
      );
      if (source !== undefined) choose(`[data-color-row="${source.source}"]`, String(value));
      else if (spec.custom[spec.mode] === value) choose('[data-color-row="custom"]', 'Custom');
      else outOfStep(`The color control for '${anchor}' offers no ${String(value)}`);
      continue;
    }
    const token = Colors.SWATCH_TOKENS.find((each) => Colors.swatchValue(each) === value);
    if (value === undefined || value === '') {
      choose('[data-color-row="default"]', 'Default');
    } else if (token !== undefined) {
      choose(`[data-swatch="${token}"]`, `the ${token} swatch`);
    } else {
      choose('[data-color-row="custom"]', 'Custom');
      const text = control.querySelector<FormElement>('.color-text-field ha-form');
      if (!text) outOfStep(`The color control for '${anchor}' draws no Custom text field`);
      text.dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: withValue(text.data, field.dataPath, field.node.name, value) },
          bubbles: true,
          composed: true,
        }),
      );
      draw();
    }
  }
}

/** The control each composed control's stand-in form stands for, by stand-in. */
const composedControls = new WeakMap<Element, Element>();

/** The stand-in form for each composed control, by the control's wrapper. */
const composedForms = new WeakMap<Element, FormElement>();

/**
 * The field a composed control is drawn for, and the data its owner's forms hold, as now.
 *
 * @param editor - Editor element
 * @param control - The control's wrapper, `[data-composed]`
 * @returns The field and the owner's data
 */
function composedFieldOf(
  editor: EditorElement,
  control: Element,
): { readonly field: IndexedField; readonly data: Record<string, unknown> } {
  const id = control.getAttribute('data-field')!;
  const entities = heldConfig(editor)?.entities ?? [];
  const key = keyOf(control.closest('.entry-page'));
  const entry = key === undefined ? undefined : entities[keysOf(editor, 'entry').indexOf(key)];
  if (key !== undefined && entry === undefined) outOfStep(`No entry is keyed ${key}`);
  const fieldsIn = (each: SchemaCtx) =>
    entry === undefined
      ? buildFieldIndex(each).fields
      : entityFieldIndex(entrySchema(entry, each)).fields;
  const ctx = drawnCtx(editor, (each) => fieldsIn(each).has(id as FieldId));
  const field = fieldsIn(ctx).get(id as FieldId);
  if (field === undefined) outOfStep(`'${id}' is drawn as a composed control but is not built`);
  const data =
    entry === undefined ? dataOf(editor, ctx) : Entities.toEntityFormData(entry, entities);
  return { field, data };
}

/**
 * A control the editor composes for one field, as a form standing for that field, as a color
 * control's stand-in does: its schema is the field's, its data the editor's own value for it, its
 * label and helper the field's. Five kinds are composed:
 *
 * - `chips`, a radio group of the editor's own (Start Date's radio chips): a change is made by
 *   choosing the option;
 * - `toggle`, an event part's or a toolbar control's toggle chip: its value is the editor's own,
 *   and a change to on or off is made by pressing the chip where it shows the other; a chip a gate
 *   withholds is not composed, as its field is not built. Calendar Filter's chip takes `off`,
 *   `menu` or `chips`: pressed as asked, then the form picked in its qualifier line;
 * - `line`, the line Tapping an Event Opens It gives way to while another action is stored, which
 *   takes no change;
 * - `words`, a word list one term at a time: its value is the pattern the terms write, and a change
 *   to it is sent to its form as the terms that pattern reads as;
 * - `layouts`, View Switcher's qualifier line, a checkbox per layout: its value is the layouts
 *   checked, Agenda one of them, and a change is made by clicking each box that shows the other state; a box it keeps
 *   checked cannot be asked to change.
 *
 * @param editor - Editor element
 * @param control - The control's wrapper, `[data-composed]`
 * @returns The stand-in
 */
function composedForm(editor: EditorElement, control: Element): FormElement {
  const known = composedForms.get(control);
  if (known !== undefined) return known;
  const kind = control.getAttribute('data-composed');
  const id = control.getAttribute('data-field')!;
  const form = document.createElement('div') as unknown as FormElement;
  form.className = 'composed-form';
  // The word list's form as drawn now: a scope change draws it again.
  const wordsForm = (): FormElement | null =>
    kind === 'words' ? control.querySelector<FormElement>('ha-form') : null;
  if (kind === 'words' && wordsForm() === null) outOfStep(`The word list '${id}' draws no form`);
  Object.defineProperties(form, {
    schema: { get: () => composedFieldOf(editor, control).field.lifted },
    // What the control shows, read off it: the chip that is checked, the pattern the terms its
    // form holds write. Only the line shows no value of its own, so it reads the editor's.
    data: {
      get: () => {
        const { data, field } = composedFieldOf(editor, control);
        const name = field.node.name;
        if (kind === 'chips') {
          // Read off each radio: happy-dom keeps what a `:checked` query found once, whatever is
          // checked since.
          const checked = [
            ...control.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
          ].find((radio) => radio.checked);
          return withValue({}, field.dataPath, name, checked?.value);
        }
        if (kind === 'layouts') {
          const checked = [
            ...control.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-value]'),
          ]
            .filter((box) => box.checked)
            .map((box) => box.getAttribute('data-value'));
          return withValue({}, field.dataPath, name, checked);
        }
        const drawn = wordsForm();
        if (drawn !== null) {
          const terms = drawn.data[name];
          return withValue(
            {},
            field.dataPath,
            name,
            Array.isArray(terms) ? WordLists.toPattern(terms.map(String)) : terms,
          );
        }
        return Routing.formDataFor(data, form.schema);
      },
    },
    // As the form it draws is handed it, or as a form of the field's would be (`element.ts` › `_feed`).
    hass: {
      get: () => {
        const words = wordsForm();
        if (words !== null) return words.hass;
        const hass = (editor as unknown as { hass?: Types.Hass }).hass;
        const language = stateOf(editor)._ctx.language;
        return HassKey.needsLiveHass(form.schema)
          ? withCardActionLabels(hass, language)
          : HassKey.steadyHass(hass, language);
      },
    },
    computeLabel: {
      value: () =>
        fieldLabel(composedFieldOf(editor, control).field, stateOf(editor)._ctx.language),
    },
    computeHelper: {
      value: () => {
        // A toggle chip shows its YAML option name, while that preference is on, as its title.
        const yaml = kind === 'toggle' ? control.getAttribute('title') : null;
        if (yaml) return yaml;
        const words = wordsForm();
        return words !== null
          ? words.computeHelper?.(words.schema[0])
          : fieldHelper(composedFieldOf(editor, control).field, stateOf(editor)._ctx);
      },
    },
  });
  form.closest = ((selector: string) => control.closest(selector)) as typeof form.closest;
  form.dispatchEvent = (event: Event): boolean => {
    const { field } = composedFieldOf(editor, control);
    const value = atPath((event as CustomEvent).detail?.value ?? {}, [
      ...field.dataPath,
      field.node.name,
    ]);
    if (kind === 'chips') {
      const input = control.querySelector<HTMLInputElement>(
        `input[type="radio"][value="${String(value)}"]`,
      );
      if (!input) outOfStep(`'${id}' offers no ${String(value)}`);
      input.checked = true;
      return input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (kind === 'layouts') {
      if (!Array.isArray(value)) {
        outOfStep(`'${id}' is a chip per layout: ask it for the list of layouts pressed`);
      }
      // Each check writes the whole list from what is drawn, so the editor draws again, at once,
      // before the next box is read: Lit's `performUpdate`, as `driveColor` renders.
      const element = editor as unknown as { requestUpdate(): void; performUpdate(): void };
      const boxes = (): HTMLInputElement[] => [
        ...(
          editor.shadowRoot!.querySelector(`[data-composed="layouts"][data-field="${id}"]`) ??
          control
        ).querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-value]'),
      ];
      for (const layout of boxes().map((box) => box.getAttribute('data-value'))) {
        const box = boxes().find((each) => each.getAttribute('data-value') === layout);
        if (box === undefined) outOfStep(`'${id}' draws no checkbox for ${String(layout)}`);
        // Agenda's box stands for the views that draw its modes, which a list names it by.
        const wanted = value.includes(layout) || (layout === 'agenda' && value.some(isAgendaView));
        if (box.checked === wanted) continue;
        if (box.getAttribute('aria-disabled') === 'true') {
          outOfStep(`'${id}' keeps ${String(layout)} as it is`);
        }
        box.click();
        element.requestUpdate();
        element.performUpdate();
      }
      return true;
    }
    if (kind === 'toggle' && isLegendField(id)) {
      // Calendar Filter: its chip for on and off, its qualifier line for the form, as a user
      // presses the one and then picks in the other.
      const element = editor as unknown as { requestUpdate(): void; performUpdate(): void };
      const chip = (): HTMLButtonElement =>
        editor.shadowRoot!.querySelector<HTMLButtonElement>(`button.chip[data-field="${id}"]`) ??
        (control as HTMLButtonElement);
      const on = value !== 'off' && value !== false;
      if ((chip().getAttribute('aria-pressed') === 'true') !== on) {
        chip().click();
        element.requestUpdate();
        element.performUpdate();
      }
      if (!on) return true;
      const radio = editor.shadowRoot!.querySelector<HTMLInputElement>(
        `.qualifier[data-qualifies="${id}"] input[type="radio"][value="${String(value)}"]`,
      );
      if (!radio) outOfStep(`'${id}' offers no ${String(value)}`);
      if (!radio.checked) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
    if (kind === 'toggle') {
      if (typeof value !== 'boolean') {
        outOfStep(`'${id}' is a toggle chip: it is pressed or not, so ask it for true or false`);
      }
      const chip = control as HTMLButtonElement;
      if ((chip.getAttribute('aria-pressed') === 'true') !== value) chip.click();
      return true;
    }
    const words = wordsForm();
    if (kind === 'words' && words !== null) {
      const terms = WordLists.fromPattern(typeof value === 'string' ? value : '');
      if (terms === undefined) {
        outOfStep(`'${id}' is drawn as words, which cannot hold ${String(value)}: Use a Pattern`);
      }
      return words.dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: { [field.node.name]: [...terms] } },
          bubbles: true,
          composed: true,
        }),
      );
    }
    return outOfStep(`'${id}' is drawn as a line, which takes no change`);
  };
  composedControls.set(form, control);
  composedForms.set(control, form);
  return form;
}

/** What `openPanels` kept from every page it visited, and what the editor held then. */
interface Kept {
  forms: Drawn[];
  stamp: ReadonlyArray<unknown>;
}

/** What `openPanels` kept, by editor. */
const visited = new WeakMap<EditorElement, Kept>();

/**
 * What a page's forms are drawn from: once any of it moves, kept forms are out of date.
 *
 * @param editor - Editor element
 * @returns The editor's state, by identity
 */
function stampOf(editor: EditorElement): unknown[] {
  const state = editor as unknown as Record<string, unknown>;
  return ['_config', '_pending', '_filter', '_workspace', '_rawConfig', 'hass', '_added', '_prefs']
    .map((member) => state[member])
    .concat(chosenScope(editor));
}

/**
 * The forms kept from the pages `openPanels` visited, drawn again first where the editor has
 * moved since: each page, then each entry's page, is drawn in turn, at once, with every panel on
 * it open, and the place open drawn back. Rendered synchronously (Lit's `performUpdate`), so a synchronous helper reads
 * forms as the editor would draw them now, and a kept form still writes through its own listener.
 *
 * @param editor - Editor element
 * @returns The kept forms
 */
function keptForms(editor: EditorElement): Drawn[] {
  const kept = visited.get(editor);
  if (kept === undefined) return [];
  const stamp = stampOf(editor);
  if (stamp.every((value, at) => value === kept.stamp[at])) return kept.forms;

  const element = editor as unknown as {
    _nav: unknown;
    _added: ReadonlySet<string>;
    requestUpdate(): void;
    performUpdate(): void;
  };
  const root = editor.shadowRoot!;
  const draw = (): void => {
    element.requestUpdate();
    element.performUpdate();
  };
  // Every setting open, as `openPanels` opened what it found: each folded head pressed.
  const unfold = (): void => {
    const heads = [...root.querySelectorAll<HTMLElement>('.setting-toggle[aria-expanded="false"]')];
    for (const head of heads) head.click();
    if (heads.length > 0) draw();
  };
  const saved = element._nav;
  const added = element._added;
  const forms: Drawn[] = [];
  // A topic is drawn in the layout its pages were visited in, as `goPage` opens it.
  const layout = scopeFor(editor);
  const scope = scopeOf(layout);
  const mode = MODE_OF[layout];
  for (const { id: page } of PAGES) {
    const route = isUnscopedPage(page)
      ? { kind: 'page', page }
      : { kind: 'page', page, scope, ...(mode && { mode }) };
    element._nav = { route, trail: [], fromResults: false };
    draw();
    if (root.querySelector(`.page[data-page="${page}"]`) === null) continue;
    // Every toolbar button's row open, as a user opens each one.
    const rows = element as unknown as { _openButtons: Set<number> };
    const open = rows._openButtons;
    rows._openButtons = new Set(keysOf(editor, 'button'));
    draw();
    unfold();
    // A copy is the same field as its home's form, which this walk keeps.
    forms.push(...liveForms(editor, root, page).filter((drawn) => !drawn.copy));
    rows._openButtons = open;
  }
  for (const key of keysOf(editor, 'entry')) {
    element._nav = { route: { kind: 'entry', key }, trail: [], fromResults: false };
    draw();
    if (root.querySelector(`.entry-page[data-entry-key="${key}"]`) === null) continue;
    unfold();
    forms.push(...liveForms(editor, root, `entry:${key}`));
  }
  element._nav = saved;
  element._added = added;
  draw();
  kept.forms = forms;
  kept.stamp = stampOf(editor);
  return forms;
}

/**
 * The page open, read from what the editor draws.
 *
 * @param editor - Editor element
 * @returns Its id, or undefined on the overview
 */
function openPage(editor: EditorElement): string | undefined {
  const page = editor.shadowRoot?.querySelector('.page');
  const layout = page?.getAttribute('data-layout');
  if (layout) return `layout:${layout}`;
  return page?.getAttribute('data-page') ?? undefined;
}

/**
 * The pages a visit of every page goes through, from the overview: Whole Card's, by their rows,
 * then each topic the layout being edited has (Layout Defaults has no Weather).
 *
 * @param editor - Editor element, on the overview
 * @returns The page ids
 */
function pagesToVisit(editor: EditorElement): string[] {
  const root = editor.shadowRoot!;
  return [
    ...[...root.querySelectorAll('[data-focus^="nav:"]')].map((row) =>
      row.getAttribute('data-focus')!.slice('nav:'.length),
    ),
    // An editor that draws no layouts, a blocked one, has no topics to visit either.
    ...(root.querySelector('[data-focus^="layout:"]') === null
      ? []
      : topicsFor(scopeOf(scopeFor(editor))).map((page) => page.id)),
  ];
}

/**
 * The layout each editor's topic pages are opened under, once a test has chosen one with
 * `editLayout`. It is the helpers' own: which layout's row they press, where a user would press
 * it. The editor holds no such choice; its overview and calendar pages follow the layout the
 * card opens in.
 */
const scopes = new WeakMap<EditorElement, HarnessLayout>();

/**
 * A layout as a test names it: one with a page of its own, Agenda as a whole, or one of its views, which
 * is Agenda's page turned to the mode that view draws, List or Day Cards.
 */
export type HarnessLayout = EditorWorkspace | 'agenda' | 'summary';

/** The mode Agenda's page is turned to for a view of it. */
const MODE_OF: Readonly<Record<string, string | undefined>> = {
  list: 'list',
  summary: 'summary',
  column: 'day_cards',
};

const scopeOf = (layout: HarnessLayout) =>
  layout === 'agenda' || layout === 'summary' ? 'agenda' : scopeOfWorkspace(layout);

/** The editor's internals the helpers read for the layout being edited. */
interface ScopeReads {
  readonly _workspace: string;
  readonly _place?: { readonly mode: string };
  readonly _config?: Readonly<Record<string, unknown>>;
  readonly _rawConfig?: Readonly<Record<string, unknown>>;
  _viewForConfig(config: Readonly<Record<string, unknown>>): string;
}

/**
 * The layout a test chose with `editLayout`.
 *
 * @param editor - Editor element
 * @returns The layout, or undefined where none is chosen
 */
function chosenScope(editor: EditorElement): HarnessLayout | undefined {
  return scopes.get(editor);
}

/**
 * The layout a topic page opens under: the one a test chose, else the layout the card opens in,
 * as the editor itself edits it.
 *
 * @param editor - Editor element
 * @returns The layout, `shared` for Layout Defaults
 */
function scopeFor(editor: EditorElement): HarnessLayout {
  const chosen = chosenScope(editor);
  if (chosen !== undefined) return chosen;
  const reads = editor as unknown as ScopeReads;
  const view = reads._config ? reads._viewForConfig(reads._config) : 'list';
  const scope = scopeOfWorkspace(view as EditorWorkspace);
  if (scope !== 'agenda' || !reads._rawConfig) return scope;
  // Agenda's topics open on the mode most of what the card says is for.
  const home = homeMode(reads._rawConfig);
  return (Object.keys(MODE_OF) as HarnessLayout[]).find((each) => MODE_OF[each] === home) ?? scope;
}

/**
 * Whether a topic page open is the one a layout's settings are edited on: the layout's, and turned to
 * the mode a view of Agenda is.
 *
 * @param editor - Editor element, on a topic page
 * @param layout - The layout
 * @returns `true` where it is
 */
function edits(editor: EditorElement, layout: HarnessLayout): boolean {
  const { _workspace: workspace, _place: place } = editor as unknown as ScopeReads;
  if (scopeOfWorkspace(workspace as EditorWorkspace) !== scopeOf(layout)) return false;
  return scopeOf(layout) !== 'agenda' || place?.mode === MODE_OF[layout];
}

/** Turns Agenda's topic open to the mode a view of it is, or to all of them. */
async function turnTo(editor: EditorElement, layout: HarnessLayout): Promise<void> {
  if (scopeOf(layout) !== 'agenda' || edits(editor, layout)) return;
  await press(editor, `[data-focus="mode:${MODE_OF[layout] ?? 'all'}"]`, `mode of ${layout}`);
}

/**
 * Whether a page is one of the layouts' topics rather than a Whole Card page.
 *
 * @param page - Page id
 * @returns `true` for a topic
 */
function isTopic(page: string): boolean {
  return TOPIC_PAGES.some((each) => each.id === page);
}

/**
 * The layout whose settings the place open edits, as the editor reads it: a layout's page and its
 * topics are that layout's (`shared` for Layout Defaults), Whole Card's pages are `shared`, the
 * overview after Search Settings is the page the search began on, and anywhere else, the overview,
 * a calendar's page, Stored Settings, it is the layout the card opens in.
 *
 * @param editor - Editor element
 * @returns The layout
 */
export function layoutOf(editor: EditorElement): EditorWorkspace {
  return (editor as unknown as ScopeReads)._workspace as EditorWorkspace;
}

/**
 * The layout the helpers open topics in: the one `editLayout` chose last, else the layout the card
 * opens in. It can differ from `layoutOf` once a helper has gone to a Whole Card page or the
 * overview since.
 *
 * @param editor - Editor element
 * @returns The layout
 */
export function editingLayout(editor: EditorElement): HarnessLayout {
  return scopeFor(editor);
}

/**
 * Opens a layout to edit its settings, as a user does: a topic page open in another layout moves to
 * the same topic there, by its Also For line, and anywhere else the layout's page opens from its
 * row under Layouts. The topics a helper opens after it, and the searches it types, are this
 * layout's (`goPage`, `openSearch`) until another is chosen. Choosing the layout the place already
 * edits, before any other, chooses nothing, so the helpers go on following the layout the card
 * opens in.
 *
 * @param editor - Editor element
 * @param layout - The layout, `shared` for Layout Defaults
 */
export async function editLayout(editor: EditorElement, layout: string): Promise<void> {
  if (layout !== 'agenda' && layout !== 'summary' && !isWorkspace(layout)) {
    throw new Error(`'${layout}' is no layout the editor has a page for.`);
  }
  const scope = scopeOf(layout);
  if (chosenScope(editor) === undefined && scope !== 'agenda' && layoutOf(editor) === layout)
    return;
  scopes.set(editor, layout);
  const open = openPage(editor);
  if (open !== undefined && isTopic(open)) {
    if (edits(editor, layout)) return;
    if (scopeOfWorkspace(layoutOf(editor)) !== scope) {
      // Layout Defaults has no Weather, so its Also For line names no Layout Defaults there.
      const also = editor.shadowRoot?.querySelector(`[data-focus="also:${scope}"]`);
      if (also !== null) {
        await press(editor, `[data-focus="also:${scope}"]`, `Also for ${scope}`);
        await turnTo(editor, layout);
        return;
      }
    } else {
      await turnTo(editor, layout);
      return;
    }
  }
  if (open === `layout:${scope}`) return;
  await goOverview(editor);
  // A card with lists alone withholds the Layouts block (spec §18.1): there is no layout to choose.
  if (layoutsWithheld(editor)) return;
  await press(editor, rowOf(scope), `row for the ${scope} layout`);
}

/** Follows the layout the card opens in again, where {@link editLayout} chose one. */
export const forgetLayout = (editor: EditorElement): void => void scopes.delete(editor);

/** A layout's row on the overview. */
const rowOf = (scope: string): string => `[data-focus="layout:${scope}"]`;

/**
 * Whether the editor offers a field on a card: everywhere, but on a card with to-do lists and no
 * calendar, whose overview withholds the Layouts block (spec §18.1), so neither the starting layout
 * nor a layout's topics are drawn.
 *
 * @param config - Configuration
 * @param id - Field id
 * @returns `false` for a field the card offers no row to
 */
export function offeredOn(config: Types.Config, id: FieldId): boolean {
  if (!todoOnly(config)) return true;
  const page = placementOf(id)?.page;
  return page !== 'overview' && !TOPIC_PAGES.some((topic) => topic.id === page);
}

/**
 * Whether the overview withholds the Layouts block, as it does on a card with to-do lists and no
 * calendar: the block's heading is drawn with its one line and no layout row.
 *
 * @param editor - Editor element, on the overview
 * @returns `true` where no layout can be chosen
 */
export function layoutsWithheld(editor: EditorElement): boolean {
  const block = editor.shadowRoot?.querySelector('[data-heading="starting_layout"]');
  return (
    block !== null &&
    block !== undefined &&
    editor.shadowRoot!.querySelector('[data-focus^="layout:"]') === null
  );
}

/**
 * Opens the overview's search where a query typed now searches the layout a test chose, as a user
 * reaches it: the overview itself where it already searches that layout, else Search Settings on
 * that layout's page. With no layout chosen, the overview's own search, in the layout the card
 * opens in.
 *
 * @param editor - Editor element
 */
async function openSearch(editor: EditorElement): Promise<void> {
  const chosen = chosenScope(editor);
  const searching = editor.shadowRoot?.querySelector('ha-form.filter-form') !== null;
  if (
    chosen === undefined ||
    (searching && scopeOfWorkspace(layoutOf(editor)) === scopeOf(chosen))
  ) {
    if (!searching) await goOverview(editor);
    return;
  }
  await goOverview(editor);
  await press(editor, rowOf(scopeOf(chosen)), `row for the ${chosen} layout`);
  await press(editor, '[data-focus="search-open"]', `Search Settings on ${chosen}'s page`);
}

/**
 * Clicks a control of the editor's own and waits for the render it asks for.
 *
 * @param editor - Editor element
 * @param selector - The control
 * @param what - What it is, for a failure
 */
async function press(editor: EditorElement, selector: string, what: string): Promise<void> {
  const control = editor.shadowRoot?.querySelector<HTMLElement>(selector);
  if (!control) outOfStep(`The editor draws no ${what}`);
  control.click();
  await editor.updateComplete;
}

/**
 * Goes back to the overview, as a user would: Back until no page is open.
 *
 * @param editor - Editor element
 */
export async function goOverview(editor: EditorElement): Promise<void> {
  for (let guard = 0; openPage(editor) !== undefined && guard < 4; guard++) {
    await press(editor, '[data-focus="back-top"]', 'Back');
  }
}

/**
 * Opens a section page from the overview's row for it, unless it is open.
 *
 * @param editor - Editor element
 * @param page - The page's id
 */
export async function goPage(editor: EditorElement, page: string): Promise<void> {
  if (openPage(editor) === page && (!isTopic(page) || edits(editor, scopeFor(editor)))) return;
  await goOverview(editor);
  if (!isTopic(page) || isUnscopedPage(page as PageId)) {
    await press(editor, `[data-focus="nav:${page}"]`, `row for the ${page} page`);
    return;
  }
  // A topic is a layout's: its page first, then the topic's row there.
  const scope = scopeFor(editor);
  await press(editor, rowOf(scopeOf(scope)), `row for the ${scope} layout`);
  await press(editor, `[data-focus="nav:${page}"]`, `row for the ${page} page in ${scope}`);
  await turnTo(editor, scope);
}

/**
 * Opens a calendar entry's page from the entry's row on the overview, unless it is open.
 *
 * @param editor - Editor element
 * @param key - The entry's key
 */
export async function goEntry(editor: EditorElement, key: number): Promise<void> {
  if (openPage(editor) === `entry:${key}`) return;
  await goOverview(editor);
  const owner = ownerOfEntryKey(editor, key);
  await press(editor, `[data-focus="profile-row:${owner}"]`, `row for the profile ${owner}`);
  await press(editor, `[data-focus="child:entry:${key}"]`, `row for the entry keyed ${key}`);
}

/**
 * Opens the ⋮ of a calendar entry's row on its profile's page, where its actions live (A34),
 * unless it is open.
 *
 * @param editor - Editor element
 * @param key - The entry's key
 */
export async function openEntryMenu(editor: EditorElement, key: number): Promise<void> {
  const owner = ownerOfEntryKey(editor, key);
  if (openPage(editor) !== `profile:${owner}`) {
    await goOverview(editor);
    await press(editor, `[data-focus="profile-row:${owner}"]`, `row for the profile ${owner}`);
  }
  const more = editor.shadowRoot!.querySelector(`[data-focus="more:child:entry:${key}"]`);
  if (more?.getAttribute('aria-expanded') !== 'true') {
    await press(editor, `[data-focus="more:child:entry:${key}"]`, `⋮ of the entry keyed ${key}`);
  }
}

/**
 * Presses one action of a calendar entry's row ⋮ on its profile's page (A34).
 *
 * @param editor - Editor element
 * @param key - The entry's key
 * @param action - The action's id: `split`, `twice`, `move`, `copy` or `paste`
 */
export async function entryAction(
  editor: EditorElement,
  key: number,
  action: string,
): Promise<void> {
  await openEntryMenu(editor, key);
  await press(
    editor,
    `[data-focus="strip:child:entry:${key}:${action}"]`,
    `${action} of the entry keyed ${key}`,
  );
}

/**
 * The profile a calendar entry is under, by the entry's key (backlog item 821): the landing lists
 * profiles, and an entry's page opens from its profile's.
 *
 * @param editor - Editor element
 * @param key - The entry's key
 * @returns The profile's id
 */
export function ownerOfEntryKey(editor: EditorElement, key: number): string {
  const reads = editor as unknown as { _config?: { entities?: unknown[] } };
  const at = keysOf(editor, 'entry').indexOf(key);
  const entry = reads._config?.entities?.[at] as { _ownerId?: unknown } | undefined;
  if (typeof entry?._ownerId !== 'string')
    throw new Error(`no profile holds the entry keyed ${key}`);
  return entry._ownerId;
}

/**
 * Whether the landing lists the profile an entry is under, from which its page opens.
 *
 * @param editor - Editor element
 * @param key - The entry's key
 * @returns True where its profile's row is drawn
 */
export function entryListed(editor: EditorElement, key: number): boolean {
  const reads = editor as unknown as { _config?: { entities?: unknown[] } };
  const at = keysOf(editor, 'entry').indexOf(key);
  const owner = (reads._config?.entities?.[at] as { _ownerId?: unknown } | undefined)?._ownerId;
  return (
    typeof owner === 'string' &&
    editor.shadowRoot?.querySelector(`[data-focus="profile-row:${owner}"]`) != null
  );
}

/**
 * The keys of the entries an owner names: one for an entry named by place or key, every entry's
 * for an entry named by neither.
 *
 * @param editor - Editor element
 * @param owner - An entry
 * @returns The keys
 */
function entryKeysFor(editor: EditorElement, owner: Owner): number[] {
  if (owner.kind !== 'entry') return [];
  checkOwner(editor, owner);
  const keys = keysOf(editor, 'entry');
  if (owner.key !== undefined) return [owner.key];
  return owner.index === undefined ? keys : [keys[owner.index]];
}

/**
 * The page a card field is placed on, or the overview; for a block id, the page of the first
 * field inside it.
 *
 * @param id - Field id
 * @returns The page's id, `overview`, or undefined for an id the registry does not place
 */
function pageOf(id: FieldId): string | undefined {
  const placed = placementOf(id)?.page;
  if (placed !== undefined) return placed;
  for (const page of PAGES) {
    for (const heading of page.headings) {
      if (heading.fields.some(([field]) => field.startsWith(`${id}.`))) return page.id;
    }
  }
  return undefined;
}

/**
 * Whether a node can be addressed by id: a field, a block nesting its fields' data, or a
 * heading.
 *
 * @param node - Schema node
 * @returns True when it has an id of its own
 */
function addressable(node: HaFormSchema): boolean {
  if (node.name === '') return false;
  if ('selector' in node) return true;
  if ('schema' in node) return (node as { flatten?: boolean }).flatten !== true;
  return 'type' in node && node.type === 'constant';
}

/**
 * The node a form draws under an id.
 *
 * @param form - The form
 * @param scope - The scope of the form's ids
 * @param id - Field id
 * @returns The node, or undefined where the form draws none
 */
function visitOf(form: FormElement, scope: string, id: FieldId): Visit | undefined {
  for (const visit of walkSchema(form.schema ?? [])) {
    if (addressable(visit.node) && fieldId(scope, visit.dataPath, visit.node.name) === id) {
      return visit;
    }
  }
  return undefined;
}

let known: ReadonlySet<FieldId> | undefined;

/**
 * Every id a form can draw: the fields the gate corpus opens in any workspace
 * (`universe.ts` › `universeIndex`), the toolbar buttons' fields (`buttonFieldIndex`), the
 * nodes the chassis and the buttons' sub-form declare, and every block those sit in.
 *
 * @returns The ids
 */
function knownIds(): ReadonlySet<FieldId> {
  if (known !== undefined) return known;

  const ids = new Set<FieldId>();
  for (const workspace of WORKSPACES) {
    for (const id of universeIndex('en', workspace).fields.keys()) ids.add(id);
  }
  for (const id of buttonFieldIndex(buildToolbarButtonSchema()).fields.keys()) ids.add(id);

  const chassis = chassisSchemas('en');
  // A narrow card with a start of its own, whose mode is asked too.
  const NARROW_CARD = {
    ...Config.DEFAULT_CONFIG,
    narrow: { view: 'agenda' },
  } as unknown as SchemaCtx['config'];
  const ctx: SchemaCtx = { view: 'list', config: Config.DEFAULT_CONFIG, language: 'en' };
  const declared: ReadonlyArray<readonly [string, ReadonlyArray<HaFormSchema>]> = [
    ['display', chassis.displayView],
    ['filter', chassis.filter],
    ['quick_setup', QUICK_SETUP_CALENDARS_SCHEMA],
    ['quick_setup', QUICK_SETUP_WEATHER_SCHEMA],
    ['quick_setup', QUICK_SETUP_TOOLBAR_SCHEMA],
    ['quick_setup', QUICK_SETUP_TAPS_SCHEMA],
    // The Narrow Start page's fields, which the Layouts step asks with.
    ['quick_setup', narrowSchema({ ...ctx, config: NARROW_CARD }, false)],
    ['add_calendar', chassis.addCalendar],
    ['entry_calendar', chassis.entryCalendar],
    ...[chassis.peopleName, chassis.peoplePerson, chassis.peopleFilter, chassis.addCalendar].map(
      (schema) => ['people', schema] as const,
    ),
    ...cardSubforms(ctx)
      .filter((subform) => subform.path.join('.') === TOOLBAR_BUTTON_PATH.join('.'))
      .map((subform) => ['button', subform.schema] as const),
  ];
  for (const [scope, schema] of declared) {
    for (const { node, dataPath } of walkSchema(schema)) {
      if (addressable(node)) ids.add(fieldId(scope, dataPath, node.name));
    }
  }

  for (const id of [...ids]) {
    const { scope, dataPath } = parseFieldId(id);
    dataPath.forEach((name, depth) => ids.add(fieldId(scope, dataPath.slice(0, depth), name)));
  }

  known = ids;
  return ids;
}

/**
 * The owner an id's scope implies when a test names none: the card for a panel's field, the
 * chassis for a chassis form's, and any entry or button for a calendar's or a button's field,
 * which must then be drawn by exactly one.
 *
 * @param scope - The id's scope
 * @returns The owner
 */
function impliedOwner(scope: string): Owner {
  if (scope === 'calendar') return { kind: 'entry' };
  if (scope === 'button') return { kind: 'button' };
  return CHASSIS_SCOPES.has(scope) ? CHASSIS : CARD;
}

/**
 * Names an owner for a message.
 *
 * @param kind - Owner kind
 * @param index - Its position, where it has one
 * @param key - Its key, where it is named by one
 * @returns The name
 */
function ownerName(kind: Owner['kind'], index?: number, key?: number): string {
  if (kind === 'card' || kind === 'chassis') return `the ${kind}`;
  if (key !== undefined) return `the ${kind} keyed ${key}`;
  return index === undefined ? `any ${kind}` : `${kind} ${index}`;
}

/**
 * How a test names an owner of a kind, for a message.
 *
 * @param kind - Owner kind
 * @returns The expression to pass
 */
function ownerHint(kind: Owner['kind']): string {
  if (kind === 'card') return 'CARD';
  if (kind === 'chassis') return 'CHASSIS';
  return `${kind}(index)`;
}

/**
 * Joins names for a message.
 *
 * @param names - Names
 * @returns `a`, `a and b`, or `a, b and c`
 */
function listed(names: ReadonlyArray<string>): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Whether a form belongs to an owner.
 *
 * @param drawn - A drawn form
 * @param owner - The owner asked for
 * @returns True when it does
 */
function belongsTo(drawn: Drawn, owner: Owner): boolean {
  if (drawn.kind !== owner.kind) return false;
  if (owner.kind !== 'entry' && owner.kind !== 'button') return true;
  if (owner.key !== undefined) return drawn.key === owner.key;
  return owner.index === undefined || drawn.index === owner.index;
}

/**
 * Fails on an entry or a button the configuration does not hold, so a mistyped position or key
 * is not read as one drawing nothing.
 *
 * @param editor - Editor element
 * @param owner - The owner asked for
 */
function checkOwner(editor: EditorElement, owner: Owner): void {
  if (owner.kind !== 'entry' && owner.kind !== 'button') return;
  if (owner.key !== undefined) {
    const keys = keysOf(editor, owner.kind);
    if (!keys.includes(owner.key)) {
      throw new Error(`No ${owner.kind} is keyed ${owner.key}: the keys are ${keys.join(', ')}.`);
    }
    return;
  }
  if (owner.index === undefined) return;
  const config = heldConfig(editor);
  const count =
    owner.kind === 'entry'
      ? (config?.entities ?? []).length
      : config === undefined
        ? 0
        : Buttons.writtenButtons(config).length;
  if (!Number.isInteger(owner.index) || owner.index < 0 || owner.index >= count) {
    throw new Error(`There is no ${owner.kind} ${owner.index}: the card holds ${count}.`);
  }
}

/** How many characters apart a known id may be from an unknown one to be offered instead. */
const MISTYPED = 2;

/**
 * Levenshtein distance, for offering the id a mistyped one was probably meant to be.
 *
 * @param a - One text
 * @param b - The other
 * @returns Insertions, deletions and substitutions between them
 */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const substitution = previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1);
      current.push(Math.min(previous[column] + 1, current[column - 1] + 1, substitution));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Finds the form an owner draws an id in.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The form and the node, or undefined where the owner draws no such field
 */
function find(editor: EditorElement, id: FieldId, owner: Owner | undefined): Found | undefined {
  const { scope, name } = parseFieldId(id);
  const holders = drawnForms(editor).flatMap((drawn): Found[] => {
    if (drawn.scope !== scope) return [];
    const visit = visitOf(drawn.form, drawn.scope, id);
    return visit === undefined ? [] : [{ ...drawn, visit }];
  });

  if (holders.length === 0 && !knownIds().has(id)) {
    const alike = [...knownIds()].filter(
      (candidate) =>
        parseFieldId(candidate).name === name || editDistance(candidate, id) <= MISTYPED,
    );
    throw new Error(
      `Unknown field id '${id}': no form draws it and no builder offers it.` +
        (alike.length > 0 ? ` Did you mean ${listed(alike.map((near) => `'${near}'`))}?` : ''),
    );
  }

  const wanted = owner ?? impliedOwner(scope);
  checkOwner(editor, wanted);
  const mine = holders.filter((drawn) => belongsTo(drawn, wanted));

  if (mine.length === 0) {
    const elsewhere = holders.filter((drawn) => drawn.kind !== wanted.kind);
    if (elsewhere.length > 0) {
      const names = [...new Set(elsewhere.map((drawn) => ownerName(drawn.kind, drawn.index)))];
      throw new Error(
        `'${id}' is drawn by ${listed(names)}, not by ${ownerName(wanted.kind)}: ` +
          `pass ${ownerHint(elsewhere[0].kind)}.`,
      );
    }
    return undefined;
  }

  // A block that nests several fields' data is drawn by each of their forms, one field apiece.
  if (mine.length > 1 && mine.every((drawn) => !('selector' in drawn.visit.node))) {
    return { ...mine[0], all: mine };
  }

  // A copy drawn on the open page and its home's form kept from a visit are one field: the open
  // page's is the one in reach.
  const copy = mine.filter((drawn) => drawn.copy && drawn.page === undefined);
  if (mine.length === 2 && copy.length === 1) return copy[0];

  if (mine.length > 1) {
    const names = [...new Set(mine.map((drawn) => ownerName(drawn.kind, drawn.index)))];
    if (names.length > 1) {
      throw new Error(
        `'${id}' is drawn by ${listed(names)}: name the one meant, as ${ownerHint(wanted.kind)}.`,
      );
    }
    const forms = mine.map((drawn) => `form ${drawn.place} (ha-form.${drawn.form.className})`);
    throw new Error(
      `'${id}' is drawn twice by ${names[0]}, in ${listed(forms)}: one owner's field ` +
        'belongs in one form.',
    );
  }

  return mine[0];
}

/**
 * Finds the form an owner draws an id in, failing where it draws none.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The form and the node
 */
function located(editor: EditorElement, id: FieldId, owner: Owner | undefined): Found {
  const found = find(editor, id, owner);
  if (found === undefined) {
    const wanted = owner ?? impliedOwner(parseFieldId(id).scope);
    const who =
      wanted.kind === 'entry' || wanted.kind === 'button'
        ? ownerName(wanted.kind, wanted.index, wanted.key)
        : ownerName(wanted.kind);
    throw new Error(`'${id}' is not drawn: ${who} draws no form holding it.`);
  }
  return found;
}

/**
 * The value at a data path.
 *
 * @param data - Form data
 * @param path - Keys, outermost first
 * @returns The value, or undefined where a step is missing
 */
function atPath(data: unknown, path: ReadonlyArray<string>): unknown {
  let value = data;
  for (const key of path) value = Helpers.isConfigBlock(value) ? value[key] : undefined;
  return value;
}

/**
 * A copy of form data with one value replaced at a data path, the blocks above it copied and
 * every other value kept, as `ha-form` builds what it emits.
 *
 * @param data - Form data
 * @param path - Enclosing data keys
 * @param name - Field name
 * @param value - New value
 * @returns The new data
 */
function withValue(
  data: Readonly<Record<string, unknown>>,
  path: ReadonlyArray<string>,
  name: string,
  value: unknown,
): Record<string, unknown> {
  if (path.length === 0) return { ...data, [name]: value };
  const [head, ...rest] = path;
  const inner = Helpers.isConfigBlock(data[head]) ? data[head] : {};
  return { ...data, [head]: withValue(inner, rest, name, value) };
}

/**
 * The form an owner draws a field in.
 *
 * Fails on an id no form draws and no builder offers, naming it; on an id two owners draw when
 * the test named neither, naming both; on one owner drawing it in two forms, naming both
 * forms; and on an id drawn only by another kind of owner.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The form, or undefined where the owner does not draw the field
 */
export function formOf(editor: EditorElement, id: FieldId, owner?: Owner): FormElement | undefined {
  return find(editor, id, owner)?.form;
}

/**
 * Every form an owner draws, in document order; every form the editor draws when no owner is
 * named.
 *
 * @param editor - Editor element
 * @param owner - Owner, or undefined for all
 * @returns The forms
 */
export function formsOf(editor: EditorElement, owner?: Owner): FormElement[] {
  if (owner !== undefined) checkOwner(editor, owner);
  return drawnForms(editor)
    .filter((drawn) => owner === undefined || belongsTo(drawn, owner))
    .map((drawn) => drawn.form);
}

/**
 * A field's label, as its form resolves it for Home Assistant: through the form's own
 * `computeLabel`, given the data at the field's level and, inside a collapsible, the path
 * `ha-form-expandable` adds.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The label
 */
export function labelOf(editor: EditorElement, id: FieldId, owner?: Owner): string {
  const { form, visit } = located(editor, id, owner);
  if (form.computeLabel === undefined) throw new Error(`The form drawing '${id}' labels nothing.`);
  const data = atPath(form.data, visit.dataPath);
  return visit.path.length > 0
    ? form.computeLabel(visit.node, data, { path: [...visit.path] })
    : form.computeLabel(visit.node, data);
}

/**
 * A field's helper text, as its form resolves it for Home Assistant: through the form's own
 * `computeHelper`, with the path `ha-form-expandable` adds inside a collapsible.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The text, or undefined where the field has none
 */
export function helperOf(editor: EditorElement, id: FieldId, owner?: Owner): string | undefined {
  const { form, visit } = located(editor, id, owner);
  const drawn =
    form.computeHelper === undefined
      ? undefined
      : visit.path.length > 0
        ? form.computeHelper(visit.node, { path: [...visit.path] })
        : form.computeHelper(visit.node);
  // A setting under a head row has its helper behind ⓘ, its form none of its own but the YAML
  // option name.
  const behind = form
    .closest('.setting')
    ?.querySelector(':scope > .setting-help')
    ?.textContent?.trim();
  return [drawn, behind].filter((part) => part !== undefined && part !== '').join(' ') || undefined;
}

/**
 * The value a field's form shows for it; for a block, the object the form holds for it.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 * @returns The value
 */
export function valueOf(editor: EditorElement, id: FieldId, owner?: Owner): unknown {
  if (id in RADIO_GROUPS) return chosen(editor, id);
  const found = located(editor, id, owner);
  if (found.all !== undefined) {
    // Each field's form holds only its own part of the block, so the parts are merged deeply.
    return found.all.reduce<unknown>(
      (merged, { form, visit }) =>
        mergeDeep(merged, atPath(form.data, [...visit.dataPath, visit.node.name])),
      {},
    );
  }
  const { form, visit } = found;
  return atPath(form.data, [...visit.dataPath, visit.node.name]);
}

/**
 * Emits `value-changed` from a form, as `ha-form` does: its whole data with the given fields
 * replaced at their data paths, bubbling and composed. Synchronous, and the form need not be
 * drawn any longer, so it can stand for a form captured before a render replaced it, whose
 * event arrives late. Each id must be one the form draws, scope and all: the form keeps the
 * scope a helper placed it with, drawn or not. With no fields, the form emits its data
 * unchanged.
 *
 * @param form - The form, as `formOf` found it
 * @param values - New values, by field id
 */
export function emitChange(form: FormElement, values: Readonly<Record<FieldId, unknown>>): void {
  const scope = formScopes.get(form);
  let value = form.data;
  for (const [id, next] of Object.entries(values)) {
    if (scope === undefined) {
      throw new Error(`No helper has found this form, so it cannot change '${id}': use formOf.`);
    }
    const visit = visitOf(form, scope, id);
    if (visit === undefined) {
      throw new Error(
        `The form does not draw '${id}', so it cannot change it: its ids are ${scope}:….`,
      );
    }
    value = withValue(value, visit.dataPath, visit.node.name, next);
  }
  form.dispatchEvent(
    new CustomEvent('value-changed', { detail: { value }, bubbles: true, composed: true }),
  );
}

/**
 * Changes one field as a user would: its form emits `value-changed` with its whole data and
 * the new value, then the editor's update is awaited.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param value - New value
 * @param owner - Owner, else the one the id's scope implies
 */
export async function changeField(
  editor: EditorElement,
  id: FieldId,
  value: unknown,
  owner?: Owner,
): Promise<void> {
  await changeFields(editor, { [id]: value }, owner);
}

/**
 * Changes several fields of one form in a single `value-changed`, as a test means a form to
 * have reported them together, then awaits the editor's update. A field not drawn where the editor
 * is, or kept from a page `openPanels` visited, is first gone to, as a user would (`openPageOf`).
 * Starting Layout is chosen as a user chooses it, and a query is typed where it searches the layout
 * a test chose (`openSearch`).
 *
 * @param editor - Editor element
 * @param values - New values, by field id, every one drawn by the same form
 * @param owner - Owner, else the one each id's scope implies
 */
export async function changeFields(
  editor: EditorElement,
  values: Readonly<Record<FieldId, unknown>>,
  owner?: Owner,
): Promise<void> {
  const ids = Object.keys(values);
  if (ids.length === 0) throw new Error('changeFields needs a field to change.');
  const radio = ids.find((id) => id in RADIO_GROUPS);
  if (radio !== undefined) {
    if (ids.length > 1) throw new Error(`${radio} is a radio group: change it on its own.`);
    await choose(editor, radio, values[radio]);
  } else {
    if (ids.includes(SEARCH_FIELD)) await openSearch(editor);
    for (const id of ids) {
      const found = find(editor, id, owner);
      if (found === undefined || found.page !== undefined) await openPageOf(editor, id, owner);
    }
    const forms = ids.map((id) => located(editor, id, owner).form);
    if (forms.some((form) => form !== forms[0])) {
      throw new Error(`${listed(ids)} are drawn by different forms: change each on its own.`);
    }
    emitChange(forms[0], values);
    await editor.updateComplete;
  }
}

/**
 * The option a radio group of the editor's own has chosen.
 *
 * @param editor - Editor element
 * @param id - `display:view`
 * @returns The chosen option's value
 */
function chosen(editor: EditorElement, id: FieldId): unknown {
  const input = editor.shadowRoot?.querySelector<HTMLInputElement>(
    `input[name="${RADIO_GROUPS[id]}"]:checked`,
  );
  if (input) return input.value;
  return outOfStep(`The editor draws no ${id} to read`);
}

/**
 * Two values merged as `ha-form` data nests them: plain objects key by key, at every depth;
 * anything else, the second.
 *
 * @param a - The first value
 * @param b - The second value
 * @returns The merged value
 */
function mergeDeep(a: unknown, b: unknown): unknown {
  const plain = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  if (!plain(a) || !plain(b)) return b === undefined ? a : b;
  const merged: Record<string, unknown> = { ...a };
  for (const [key, value] of Object.entries(b)) merged[key] = mergeDeep(a[key], value);
  return merged;
}

/**
 * Chooses an option of a radio group of the editor's own, as a user does: where the open place
 * draws it, else on the overview, which draws Starting Layout.
 *
 * @param editor - Editor element
 * @param id - `display:view`
 * @param value - The option
 */
async function choose(editor: EditorElement, id: FieldId, value: unknown): Promise<void> {
  const name = RADIO_GROUPS[id];
  const root = editor.shadowRoot;
  // Starting Layout is the overview's.
  if (root?.querySelector(`input[name="${name}"]`) === null) await goOverview(editor);
  const input = root?.querySelector<HTMLInputElement>(
    `input[name="${name}"][value="${String(value)}"]`,
  );
  if (!input) outOfStep(`The editor offers no ${String(value)} for ${id}`);
  input.checked = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await editor.updateComplete;
}

/**
 * Goes to a field as a user would before editing it: to the page it is placed on, or the
 * overview, from the overview's row for that page; a calendar entry's page from its row, a
 * toolbar button's row on Card & Header, opened by its toggle. A closed row draws no form, so a
 * button's field not drawn yet is found by its own row, by its place or key. An entry named by neither place nor key is looked for on every entry's page, as
 * `openPanels` visits them, so a field two entries draw fails as drawn twice.
 *
 * Where a query holds the overview's results, the field is reached as a user reaches it there:
 * through its result row, which opens it where it is drawn.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @param owner - Owner, else the one the id's scope implies
 */
export async function openPageOf(editor: EditorElement, id: FieldId, owner?: Owner): Promise<void> {
  let found = find(editor, id, owner);
  if (found === undefined || found.page !== undefined) {
    const { scope } = parseFieldId(id);
    const wanted = owner ?? impliedOwner(scope);
    const page = wanted.kind === 'card' ? pageOf(id) : undefined;
    const row = resultRows(editor).find(
      (each) =>
        each.id === id &&
        (wanted.kind === 'card' ||
          wanted.kind === 'chassis' ||
          each.ownerKey === ownerKey(editor, wanted)),
    );
    if (row !== undefined) await chooseResult(editor, row.key);
    else if (wanted.kind === 'button') await goPage(editor, 'card_header');
    else if (wanted.kind === 'entry') {
      const keys = entryKeysFor(editor, wanted);
      if (keys.length !== 1) await keepEntries(editor);
      else if (openPage(editor) !== `entry:${keys[0]}`) {
        await goOverview(editor);
        // A filter can leave the entry's row out, and with it every form of the entry.
        if (entryListed(editor, keys[0])) await goEntry(editor, keys[0]);
      }
    } else if (page === undefined || page === 'overview' || page === 'entry')
      await goOverview(editor);
    else {
      await goOverview(editor);
      await goPage(editor, page);
    }
    const holders = holdersOf(editor, wanted);
    for (const panel of holders) await openAround(panel);
    await editor.updateComplete;
    found = find(editor, id, owner);
    // A setting that applies but is not shown waits in its heading's Add row: add it there.
    if (found === undefined && (await addFromRow(editor, id))) found = find(editor, id, owner);
  }
  if (found === undefined) found = located(editor, id, owner);

  await openAround(found.form);
  await editor.updateComplete;
}

/**
 * The key of the entry or button an owner names, or of the first, where it names none.
 *
 * @param editor - Editor element
 * @param owner - An entry or a button
 * @returns Its key
 */
function ownerKey(editor: EditorElement, owner: Owner): number | undefined {
  if (owner.kind !== 'entry' && owner.kind !== 'button') return undefined;
  if (owner.key !== undefined) return owner.key;
  const keys = keysOf(editor, owner.kind);
  return owner.index === undefined ? undefined : keys[owner.index];
}

/** One row of the jump list, as the editor draws it. */
export interface ResultRowRead {
  /** Its `data-focus` key. */
  readonly key: string;
  readonly id: FieldId;
  /** The mode of its layout whose own value it is, if any. */
  readonly mode?: string;
  /** The key of the calendar entry or toolbar button it belongs to. */
  readonly ownerKey?: number;
  readonly label: string;
  /** The parts of the label marked as matching. */
  readonly marked: ReadonlyArray<string>;
  /** "Events › Time". */
  readonly crumbs: string;
  /** "On · YAML: show_time". */
  readonly meta: string;
  /** For one field of several calendars folded into one row, whether it is open. */
  readonly expanded?: boolean;
  /** Why it is not drawn here: "Needs Show Description", "Only in Grid". */
  readonly tag?: string;
}

/**
 * The jump list's rows, in order; none where the overview is not showing results.
 *
 * @param editor - Editor element
 * @returns The rows
 */
export function resultRows(editor: EditorElement): ResultRowRead[] {
  const rows = editor.shadowRoot?.querySelectorAll('[data-focus^="result:"]') ?? [];
  return [...rows].map((row) => {
    const key = row.getAttribute('data-focus')!;
    const [, id, mode, owner] = /^result:([^:]+:[^:@]+)(?:@(\w+))?(?::(\d+))?$/.exec(key)!;
    const [label, crumbs, meta] = [...row.querySelectorAll('.nav-text > span')].map(
      (span) => span.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
    return {
      key,
      id,
      mode,
      ownerKey: owner === undefined ? undefined : Number(owner),
      label,
      marked: [...row.querySelectorAll('mark')].map((mark) => mark.textContent ?? ''),
      crumbs,
      meta,
      tag: row.querySelector('.result-tag')?.textContent?.trim(),
      expanded: row.hasAttribute('aria-expanded')
        ? row.getAttribute('aria-expanded') === 'true'
        : undefined,
    };
  });
}

/**
 * Opens the row one field of several calendars is folded into, as a user taps it, so each
 * calendar's row shows.
 *
 * @param editor - Editor element
 * @param id - The field
 */
export async function openResultGroup(editor: EditorElement, id: FieldId): Promise<void> {
  const row = resultRows(editor).find((each) => each.id === id && each.expanded !== undefined);
  if (row === undefined || row.expanded) return;
  await press(editor, `[data-focus="${CSS.escape(row.key)}"]`, `result group ${id}`);
  await editor.updateComplete;
}

/**
 * Types a query into the overview's search field, as a user does, from wherever the editor is: in
 * the layout a test chose, from Search Settings on that layout's page (`openSearch`).
 *
 * @param editor - Editor element
 * @param query - The query
 */
export async function searchFor(editor: EditorElement, query: string): Promise<void> {
  await changeField(editor, SEARCH_FIELD, query);
}

/**
 * Chooses a result row, as a user taps it, and waits for the move to settle.
 *
 * @param editor - Editor element
 * @param key - The row's `data-focus` key
 */
export async function chooseResult(editor: EditorElement, key: string): Promise<void> {
  await press(editor, `[data-focus="${CSS.escape(key)}"]`, `result row ${key}`);
  await editor.updateComplete;
}

/**
 * Opens every setting folded to its head on the open place, as a user presses each, so its control
 * is drawn: a test about every form a page can draw opens them first.
 *
 * @param editor - Editor element
 */
export async function unfoldAll(editor: EditorElement): Promise<void> {
  await expandAll(editor);
  // A word list opened puts focus in its text box once drawn; let that settle.
  await editor.updateComplete;
}

/**
 * Opens every toolbar button's row and every folded setting on the open place, as a user presses
 * each.
 *
 * @param editor - Editor element
 */
async function expandAll(editor: EditorElement): Promise<void> {
  for (const toggle of editor.shadowRoot?.querySelectorAll<HTMLElement>(
    '.button-row [aria-expanded="false"], .setting-toggle[aria-expanded="false"]',
  ) ?? []) {
    toggle.click();
  }
  await editor.updateComplete;
}

/**
 * Visits every page the overview offers a row for in the scope, opening every panel on each, keeps the forms
 * each draws for the helpers to read, and comes back to the overview with its own panels open. A
 * test about every form the editor draws visits them first. Kept forms hold what their page drew
 * when it was last visited; `changeFields` visits again after every change.
 *
 * @param editor - Editor element
 */
export async function openPanels(editor: EditorElement): Promise<void> {
  const root = editor.shadowRoot;
  if (root === null) throw new Error('The editor has not rendered: mount it, and await it.');
  // A macrotask first: the nodes earlier renders let go of are held until the job they were
  // reached in ends (`WeakRef` targets are kept for the job), and a long run of awaits that are
  // all microtasks is one job, which visiting every page would otherwise grow without bound.
  await nextRender();
  await goOverview(editor);
  const kept: Drawn[] = [];
  const pages = pagesToVisit(editor);
  for (const page of pages) {
    await goPage(editor, page);
    await expandAll(editor);
    // A copy is the same field as its home's form, which this visit keeps.
    kept.push(...liveForms(editor, root, page).filter((drawn) => !drawn.copy));
  }
  // Each profile's page, which holds its own settings and Who Sees It.
  await goOverview(editor);
  const profiles = [...root.querySelectorAll<HTMLElement>('[data-profile]')].map(
    (row) => row.dataset.profile!,
  );
  for (const id of profiles) {
    await goOverview(editor);
    const row = root.querySelector<HTMLElement>(`[data-focus="profile-row:${CSS.escape(id)}"]`);
    if (row === null) continue;
    row.click();
    await editor.updateComplete;
    await expandAll(editor);
    kept.push(...liveForms(editor, root, `profile:${id}`));
  }
  for (const key of keysOf(editor, 'entry')) {
    await goOverview(editor);
    // A search or Filter Calendars can leave an entry's row out, and its page with it.
    if (!entryListed(editor, key)) continue;
    await goEntry(editor, key);
    await expandAll(editor);
    kept.push(...liveForms(editor, root, `entry:${key}`));
  }
  await goOverview(editor);
  await expandAll(editor);
  visited.set(editor, { forms: kept, stamp: stampOf(editor) });
}

/**
 * Visits every entry's page the overview offers a row for, keeping the forms each draws, and
 * comes back to the overview, as `openPanels` does for the entries alone.
 *
 * @param editor - Editor element
 */
async function keepEntries(editor: EditorElement): Promise<void> {
  const root = editor.shadowRoot!;
  await goOverview(editor);
  // The pages' forms `openPanels` kept stay, while what they were drawn from has not moved.
  const before = visited.get(editor);
  const stamp = stampOf(editor);
  const current = before !== undefined && stamp.every((value, at) => value === before.stamp[at]);
  const kept: Drawn[] = current
    ? before.forms.filter((drawn) => !drawn.page?.startsWith('entry:'))
    : [];
  for (const key of keysOf(editor, 'entry')) {
    await goOverview(editor);
    if (!entryListed(editor, key)) continue;
    await goEntry(editor, key);
    await expandAll(editor);
    kept.push(...liveForms(editor, root, `entry:${key}`));
  }
  await goOverview(editor);
  visited.set(editor, { forms: kept, stamp: stampOf(editor) });
}

/**
 * A preference's item in the overview header's ⋯ menu, opening the menu where it is closed.
 *
 * @param editor - Editor element, on the overview
 * @param key - The preference
 * @returns Its item, where the overview draws the menu
 */
export async function prefItem(
  editor: EditorElement,
  key: 'every' | 'yaml',
): Promise<HTMLElement | undefined> {
  const root = editor.shadowRoot!;
  const button = root.querySelector<HTMLElement>('[data-focus="prefs-menu"]');
  if (button === null) return undefined;
  if (button.getAttribute('aria-expanded') !== 'true') {
    button.click();
    await editor.updateComplete;
  }
  return root.querySelector<HTMLElement>(`.menu [data-pref="${key}"]`) ?? undefined;
}

/**
 * Whether a preference is on, as its item in the ⋯ menu says.
 *
 * @param editor - Editor element, on the overview
 * @param key - The preference
 * @returns `true` while it is on
 */
export async function prefOn(editor: EditorElement, key: 'every' | 'yaml'): Promise<boolean> {
  const item = await prefItem(editor, key);
  if (!item) outOfStep(`The editor draws no menu item for the preference ${key}`);
  const on = item.getAttribute('aria-checked') === 'true';
  await closePrefs(editor);
  return on;
}

/**
 * Closes the ⋯ menu, as Escape on its item does.
 *
 * @param editor - Editor element
 */
async function closePrefs(editor: EditorElement): Promise<void> {
  const item = editor.shadowRoot!.querySelector<HTMLElement>('.menu [role^="menuitem"]');
  item?.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
  );
  await editor.updateComplete;
}

/**
 * Turns a preference over through its item in the ⋯ menu, as a user does, and closes the menu.
 *
 * @param editor - Editor element, on the overview
 * @param key - The preference
 */
export async function togglePref(editor: EditorElement, key: 'every' | 'yaml'): Promise<void> {
  const item = await prefItem(editor, key);
  if (!item) outOfStep(`The editor draws no menu item for the preference ${key}`);
  item.click();
  await editor.updateComplete;
  await closePrefs(editor);
}

/**
 * Adds every setting the open page names in its Add rows, as a user would through each row's
 * Show All, or its one item. Adding writes nothing.
 *
 * @param editor - Editor element
 */
export async function addEverything(editor: EditorElement): Promise<void> {
  const root = editor.shadowRoot!;
  await expandAll(editor);
  for (let guard = 0; guard < 80; guard++) {
    const toggle = root.querySelector<HTMLElement>('.add-toggle');
    if (toggle === null) return;
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
      await editor.updateComplete;
    }
    const item =
      root.querySelector<HTMLElement>('.add-row.open .add-all') ??
      root.querySelector<HTMLElement>('.add-row.open .add-item');
    if (item === null) return;
    item.click();
    await editor.updateComplete;
  }
}

/**
 * The family a setting is shown with, where it has one.
 *
 * @param id - Field id
 * @returns The family
 */
function familyOf(id: FieldId): string | undefined {
  for (const heading of [...PAGES.flatMap((page) => page.headings), ...ENTRY_GROUPS]) {
    for (const [field, appearance] of heading.fields) {
      if (field === id && typeof appearance === 'object' && 'family' in appearance) {
        return appearance.family;
      }
    }
  }
  return undefined;
}

/**
 * Adds one setting through the Add row that names it on the open page, as a user would: the
 * row opened, then its item, or its family's.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @returns Whether a row named it
 */
export async function addFromRow(editor: EditorElement, id: FieldId): Promise<boolean> {
  const root = editor.shadowRoot!;
  // Every setting is drawn; one at its default is folded to its head row: open it there.
  const head = root.querySelector<HTMLElement>(
    `[data-setting="${CSS.escape(id)}"] .setting-toggle`,
  );
  if (head !== null) {
    if (head.getAttribute('aria-expanded') !== 'true') {
      head.click();
      await editor.updateComplete;
    }
    return true;
  }
  const family = familyOf(id);
  const keys = [...root.querySelectorAll<HTMLElement>('.add-toggle')].map(
    (toggle) => toggle.dataset.focus!,
  );
  for (const key of keys) {
    const toggle = root.querySelector<HTMLElement>(`.add-toggle[data-focus="${CSS.escape(key)}"]`);
    if (toggle === null) continue;
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      toggle.click();
      await editor.updateComplete;
    }
    const item = root.querySelector<HTMLElement>(
      `[data-focus="${CSS.escape(`${key}:${family === undefined ? id : `family:${family}`}`)}"]`,
    );
    if (item !== null) {
      item.click();
      await editor.updateComplete;
      return true;
    }
  }
  return false;
}

/**
 * Every reset button the editor offers for the scope's own values, on whichever page holds the
 * field it resets: each page is visited, as `openPanels` does, and the editor comes back to the
 * overview. A button kept from a page no longer open still resets, as its listener stays its own.
 * Reset and Remove are buttons in plain view on the line under a stored setting's control.
 *
 * @param editor - Editor element
 * @returns The buttons, page by page
 */
export async function resetButtons(editor: EditorElement): Promise<HTMLButtonElement[]> {
  const root = editor.shadowRoot;
  if (root === null) throw new Error('The editor has not rendered: mount it, and await it.');
  const found = [...root.querySelectorAll<HTMLButtonElement>('[data-reset-keys]')];
  await goOverview(editor);
  for (const page of pagesToVisit(editor)) {
    await goPage(editor, page);
    found.push(...root.querySelectorAll<HTMLButtonElement>('[data-reset-keys]'));
  }
  await goOverview(editor);
  return [...new Set(found)];
}

/**
 * The line holding a setting's Reset or Remove on the open page, a button in plain view: its
 * facts under its name, where Reset follows Set.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @returns The line, or null where the setting offers neither
 */
export function lineOf(editor: EditorElement, id: FieldId): HTMLElement | null {
  return (
    editor.shadowRoot?.querySelector<HTMLElement>(
      `[data-setting="${CSS.escape(id)}"] > .setting-head > .setting-facts.has-actions`,
    ) ?? null
  );
}

/**
 * Presses a card setting's Reset or Remove where a user presses it: on its page, in the layout the
 * place edits or a test chose (`openPageOf`), in the line under its name. A button kept from a page
 * no longer open resets where the editor is when it is pressed, which is why this goes there first.
 *
 * @param editor - Editor element
 * @param id - Field id
 */
export async function pressReset(editor: EditorElement, id: FieldId): Promise<void> {
  await openPageOf(editor, id);
  const button = lineOf(editor, id)?.querySelector<HTMLButtonElement>('[data-reset-keys]');
  if (button === null || button === undefined) outOfStep(`The editor offers ${id} no Reset here`);
  button.click();
  await editor.updateComplete;
}

/**
 * The state a setting's facts say under its name: "Set", "From All Layouts", "From the Card", or
 * "Default", which only a screen reader hears.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @returns The state, or undefined where the setting has no head on the open page
 */
export function stateWordOf(editor: EditorElement, id: FieldId): string | undefined {
  const state = editor.shadowRoot?.querySelector(
    `[data-setting="${CSS.escape(id)}"] > .setting-head .setting-state`,
  );
  return state?.textContent?.trim();
}

/**
 * Everything a setting's facts say under its name, fact by fact.
 *
 * @param editor - Editor element
 * @param id - Field id
 * @returns The facts' words, in order; empty where it shows none
 */
export function factsOf(editor: EditorElement, id: FieldId): string[] {
  return [
    ...(editor.shadowRoot?.querySelectorAll(
      `[data-setting="${CSS.escape(id)}"] > .setting-head > .setting-facts > .fact`,
    ) ?? []),
  ].map((fact) => fact.textContent?.trim() ?? '');
}

/**
 * The reset button for some options, on whichever page offers it (`resetButtons`).
 *
 * @param editor - Editor element
 * @param keys - The options it resets, space-separated as `data-reset-keys` names them
 * @returns The button, or null where no page offers it
 */
export async function resetButton(
  editor: EditorElement,
  keys: string,
): Promise<HTMLButtonElement | null> {
  return (await resetButtons(editor)).find((button) => button.dataset.resetKeys === keys) ?? null;
}

/**
 * The rows an owner's forms belong in, drawn or not: each matching toolbar button's own row,
 * found by its place or key. The card's fields and an entry's sit in no row.
 *
 * @param editor - Editor element
 * @param owner - The owner
 * @returns The rows
 */
function holdersOf(editor: EditorElement, owner: Owner): Element[] {
  const root = editor.shadowRoot;
  if (root === null || owner.kind !== 'button') return [];
  checkOwner(editor, owner);
  const places = buttonIndexes(editor, root);
  return [...places]
    .filter(([panel, index]) =>
      owner.key !== undefined
        ? keyOf(panel) === owner.key
        : owner.index === undefined || index === owner.index,
    )
    .map(([panel]) => panel);
}

/**
 * Opens the toolbar button's row around a node, the row itself included, by its toggle.
 *
 * @param node - A row, or anything inside one
 */
async function openAround(node: Element): Promise<void> {
  const row = node.closest('.button-row');
  const toggle = row?.querySelector<HTMLElement>(':scope > .cal-row [aria-expanded="false"]');
  if (!toggle) return;
  toggle.click();
  await (row!.getRootNode() as ShadowRoot & { host: EditorElement }).host.updateComplete;
}

/**
 * Waits as Home Assistant's `nextRender` does (`common/util/render-status.ts` in its frontend):
 * an animation frame, then a timeout. The frame is a Node immediate, which is how happy-dom
 * schedules one, and both come from `node:timers`, which fake timers leave in place whenever
 * they were installed, so a real render passes in a test that holds time still,
 * and no fake clock moves.
 *
 * @returns A promise settled once the render has passed
 */
function nextRender(): Promise<void> {
  return new Promise((resolve) => {
    nodeImmediate(() => {
      nodeTimeout(() => resolve(), 0);
    });
  });
}

/** What each editor `mountEditor` mounted has reported, oldest first. */
const reports = new WeakMap<EditorElement, Array<Record<string, unknown>>>();
/** The same, by page. */
const pageReports = new WeakMap<EditorElement, Array<Record<string, unknown>>>();

// An editor left open can still be waiting to look for its preview (`_syncPick`), and Node's timers
// outlive the DOM globals happy-dom removes once a file ends; closing it first cancels the wait, as
// it ends the warm-up's search (`_endWarmUp`).
// Found in the page rather than held, so an editor a test removed is never kept from collection.
afterAll(() => {
  for (const editor of document.querySelectorAll(HOST_TAG)) editor.remove();
});

/**
 * The configuration an editor last reported to Home Assistant, as `config-changed` carried it.
 *
 * @param editor - An editor `mountEditor` mounted
 * @returns The configuration, or undefined while it has reported none
 */
export function lastConfig(editor: EditorElement): Record<string, unknown> | undefined {
  const reported = reports.get(editor);
  if (reported === undefined) {
    throw new Error('lastConfig reads what an editor reported since mountEditor mounted it.');
  }
  return reported[reported.length - 1];
}

/**
 * Puts an editor in a dialog like Home Assistant's, beside a preview of its card, for what the
 * editor says of one. The card is a stand-in that takes no configuration.
 *
 * @param editor - An editor `mountEditor` mounted
 */
export async function besidePreview(editor: EditorElement): Promise<void> {
  const dialog = document.createElement('div');
  const card = Object.assign(document.createElement(CARD_TAG), { preview: true });
  if (card.shadowRoot === null) card.attachShadow({ mode: 'open' });
  dialog.attachShadow({ mode: 'open' }).append(editor, card);
  document.body.append(dialog);
  await editor.updateComplete;
  await editor.updateComplete;
}

/**
 * What the card beside the editor shows: the preview of an open Quick Setup or Split, which Home
 * Assistant is never sent (`rendering/editor/preview.ts`), and else the configuration it holds.
 *
 * @param editor - An editor `mountEditor` mounted
 * @returns The configuration, in the profile shape
 */
export function shownConfig(editor: EditorElement): Record<string, unknown> {
  type Run = { drawn?: Record<string, unknown> };
  const { _quickSetup, _split, _rawConfig } = editor as unknown as {
    _quickSetup?: Run;
    _split?: Run;
    _rawConfig: Record<string, unknown>;
  };
  const drawn = (_quickSetup ?? _split)?.drawn;
  return drawn === undefined ? (lastConfig(editor) ?? toNested(_rawConfig)) : toNested(drawn);
}

/**
 * Every configuration an editor reported to Home Assistant since `mountEditor` mounted it, oldest
 * first: the list itself, so it grows with later reports. An upgrade the editor writes on opening
 * is the first.
 *
 * @param editor - An editor `mountEditor` mounted
 * @returns The reports
 */
export function reportsOf(editor: EditorElement): Array<Record<string, unknown>> {
  const reported = reports.get(editor);
  if (reported === undefined) {
    throw new Error('reportsOf reads what an editor reported since mountEditor mounted it.');
  }
  return reported;
}

/**
 * {@link reportsOf}, with each configuration's layouts as the pages hold them ({@link pagesOf}).
 *
 * @param editor - An editor `mountEditor` mounted
 * @returns The reports, the list itself
 */
export function pageReportsOf(editor: EditorElement): Array<Record<string, unknown>> {
  const reported = pageReports.get(editor);
  if (reported === undefined) {
    throw new Error('pageReportsOf reads what an editor reported since mountEditor mounted it.');
  }
  return reported;
}

/**
 * {@link lastConfig}, with its layouts as the pages hold them ({@link pagesOf}).
 *
 * @param editor - An editor `mountEditor` mounted
 * @returns The configuration, or undefined while it has reported none
 */
export function lastPages(editor: EditorElement): Record<string, unknown> | undefined {
  const reported = pageReportsOf(editor);
  return reported[reported.length - 1];
}

/**
 * The key the editor gives each calendar entry or each toolbar button, in list order: what
 * `entry({ key })` and `button({ key })` name an owner by.
 *
 * @param editor - Editor element
 * @param kind - Entries or buttons
 * @returns The keys, a copy
 */
export function keysOf(editor: EditorElement, kind: 'entry' | 'button'): number[] {
  const { _entryKeys: entries = [], _buttonKeys: buttons = [] } = stateOf(editor);
  return [...(kind === 'entry' ? entries : buttons)];
}

/** What `fakeHass` puts on the `hass` it builds. */
export interface FakeHassOptions {
  /** `hass.locale.language`, `en` unless given. */
  readonly language?: string;
  /** `hass.states`, empty unless given. */
  readonly states?: Readonly<Record<string, unknown>>;
  /** Any other member, as given: `localize`, `callApi`, the registries. */
  readonly [member: string]: unknown;
}

/**
 * A Home Assistant for the editor: states, a language, REST and service stubs, and a
 * connection that refuses the card's calendar subscription with `unknown_command`, as Home
 * Assistant before 2026.5 does, so a card drawn beside the editor falls back to REST at once
 * rather than waiting for a push that never comes (AGENTS.md). Any other subscription is
 * accepted and never pushes. A test about live updates passes a `connection` of its own.
 *
 * @param options - Members to set
 * @returns The `hass`
 */
export function fakeHass(options: FakeHassOptions = {}): Types.Hass {
  const { language = 'en', states = {}, ...members } = options;
  return {
    states,
    locale: { language },
    callApi: async () => [],
    callService: () => undefined,
    connection: {
      subscribeMessage: (_callback: unknown, message: { type?: string }) =>
        message?.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => undefined),
    },
    ...members,
  } as unknown as Types.Hass;
}

/** The element `mountEditor` mounts, an editor of its own so no test's tag is reused. */
const HOST_TAG = 'calendar-card-pro-editor-host';

/** How `mountEditor` mounts the editor. */
export interface MountOptions {
  /** The `hass` it is handed, `fakeHass()` unless given. */
  readonly hass?: unknown;
  /**
   * Show Every Setting, switched on from the overview as a user would, for a test about what
   * every page can draw rather than about what it shows by default. Not remembered after it.
   */
  readonly every?: boolean;
  /** Show YAML Option Names, switched on the same way and not remembered after it either. */
  readonly yaml?: boolean;
}

/**
 * Mounts the editor in Home Assistant's order: handed `hass`, given the configuration while
 * still detached, then attached and rendered (`loadConfigElement` and `_updateConfigElement` in
 * its `hui-element-editor`). Records what it reports from creation, for `lastConfig`.
 *
 * @param config - The configuration as stored, handed to `setConfig` as it is
 * @param options - Mounting options
 * @returns The rendered editor
 */
export async function mountEditor(
  config: unknown,
  options: MountOptions = {},
): Promise<MountedEditor> {
  if (!customElements.get(HOST_TAG)) {
    customElements.define(HOST_TAG, class extends CalendarCardProEditor {});
  }
  const editor = document.createElement(HOST_TAG) as MountedEditor;
  const reported: Array<Record<string, unknown>> = [];
  const byPage: Array<Record<string, unknown>> = [];
  reports.set(editor, reported);
  pageReports.set(editor, byPage);
  editor.addEventListener('config-changed', (event) => {
    const { config } = (event as CustomEvent<{ config: Record<string, unknown> }>).detail;
    reported.push(structuredClone(config));
    byPage.push(pagesOf(structuredClone(config))!);
  });
  editor.hass = (options.hass ?? fakeHass()) as Types.Hass;
  editor.setConfig(config);
  document.body.appendChild(editor);
  await editor.updateComplete;
  for (const key of ['every', 'yaml'] as const) {
    if (options[key] !== true) continue;
    // Every page draws every setting: no Show Every Setting is left to turn on.
    if (key === 'every' && (await prefItem(editor, key)) === undefined) {
      await closePrefs(editor);
      continue;
    }
    await togglePref(editor, key);
    // What the browser remembers stays as the test found it.
    localStorage.removeItem(PREFS_KEY);
  }
  return editor;
}

/**
 * The calendar entries a configuration the editor reported holds, read back in the calendar entry's
 * spelling (`rendering/editor/profiles.ts` › `toWorking`): every profile's calendars flattened in
 * order, an entry holding only its calendar as the bare id. The upgrade's `show_avatar: false`,
 * which keeps a migrated calendar's titles as they drew, is left out unless asked for, so a test
 * written against a v7.1 card reads what it always read.
 *
 * @param config - The configuration as reported
 * @param options - Whether to keep `show_avatar`
 * @returns The entries
 */
export function storedEntries(
  config: Record<string, unknown> | undefined,
  options: { readonly keepAvatar?: boolean } = {},
): unknown[] {
  return flatItems(config, 'entities', options.keepAvatar === true);
}

/**
 * The to-do lists a configuration the editor reported holds, flattened as
 * {@link storedEntries} flattens calendars.
 *
 * @param config - The configuration as reported
 * @param options - Whether to keep `show_avatar`
 * @returns The lists
 */
export function storedLists(
  config: Record<string, unknown> | undefined,
  options: { readonly keepAvatar?: boolean } = {},
): unknown[] {
  return flatItems(config, 'todo_lists', options.keepAvatar === true);
}

/**
 * A configuration the editor reported with its layouts as the pages hold them: a block per view, the
 * layout it opens in and the switcher's list by the views' names, on the card and in `overlay`
 * (`rendering/editor/layout-lines.ts` › `toViews`), so a test about a page reads the page's own
 * lines. Where the YAML holds them is `editor-layout-pages.test.ts`'s to pin.
 *
 * @param config - The configuration as reported
 * @returns It, by page
 */
export function pagesOf(
  config: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (config === undefined) return undefined;
  const pages = { ...toWorking(config) };
  delete pages._layouts;
  // The lines Agenda's modes share, which its page of all of them edits.
  if (Helpers.isConfigBlock(config.agenda)) {
    const shared: Record<string, unknown> = { ...config.agenda };
    for (const key of ['mode', 'modes', 'list', 'summary', 'day_cards']) delete shared[key];
    if (Object.keys(shared).length > 0) pages.agenda = shared;
  }
  // Which mode Agenda opens in and offers are the view and the switcher's list in the views' names.
  const modeless = (surface: Record<string, unknown>) => {
    if (!Helpers.isConfigBlock(surface.list)) return;
    const { start, modes, ...list } = surface.list;
    if (start === undefined && modes === undefined) return;
    if (Object.keys(list).length > 0) surface.list = list;
    else delete surface.list;
  };
  modeless(pages);
  if (Helpers.isConfigBlock(pages.overlay)) {
    const overlay: Record<string, unknown> = { ...pages.overlay };
    delete overlay._layouts;
    modeless(overlay);
    pages.overlay = overlay;
  }
  for (const key of ['profiles', 'entities', 'todo_lists', 'identities']) {
    if (config[key] === undefined) delete pages[key];
    else pages[key] = config[key];
  }
  return pages;
}

/**
 * The YAML a card holding a configuration would be saved with, for a test that builds one merged
 * with the card's defaults, which nobody writes out.
 *
 * @param config - The configuration as the editor holds it
 * @returns The YAML
 */
export function savedAs(config: object): Record<string, unknown> {
  return toNested(Value.toStoredConfig(config as Types.Config));
}

function flatItems(
  config: Record<string, unknown> | undefined,
  key: 'entities' | 'todo_lists',
  keepAvatar: boolean,
): unknown[] {
  if (config === undefined) return [];
  const items = (toWorking(config)[key] as Array<Record<string, unknown>> | undefined) ?? [];
  return items.map((item) => {
    const rest: Record<string, unknown> = { ...item };
    delete rest._ownerId;
    if (!keepAvatar && rest.show_avatar === false) delete rest.show_avatar;
    const keys = Object.keys(rest);
    return keys.length === 1 && keys[0] === 'entity' ? rest.entity : rest;
  });
}
