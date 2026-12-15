/**
 * Reusable schema fragments for repeated subforms.
 */

import { FILTER_SCHEMA } from './filter';
import type { HaFormSchema } from './ha-form';
import { type PanelDef, type SchemaCtx, type SubformDef } from './panels';
import { buildDisplayViewSchema } from './schemas/layout';
import {
  QUICK_SETUP_CALENDARS_SCHEMA,
  QUICK_SETUP_PATH,
  QUICK_SETUP_TAPS_SCHEMA,
  QUICK_SETUP_WEATHER_SCHEMA,
} from './schemas/quick-setup';
import { TODO_LIST_PATH, buildTodoListSchema } from './schemas/todo-list';
import { todosApply, todosMixed } from './todos';
import type * as Types from '../../config/types';

/** The forms the chassis renders itself, above the panels and belonging to none. */
export interface ChassisSchemas {
  /** The configured view, written to the config */
  displayView: ReadonlyArray<HaFormSchema>;
  /** The search field; never written */
  filter: ReadonlyArray<HaFormSchema>;
  /** Add Calendar's picker; what it chooses joins the card only once Add is pressed */
  addCalendar: ReadonlyArray<HaFormSchema>;
  /** An entry page's Calendar, which points the entry at another calendar */
  entryCalendar: ReadonlyArray<HaFormSchema>;
  /** Add To-do List's picker; what it chooses joins the card only once Add is pressed */
  addTodoList: ReadonlyArray<HaFormSchema>;
  /** A person's or a shared space's name, in Add and on its page */
  peopleName: ReadonlyArray<HaFormSchema>;
  /** A person's Home Assistant person, in Add and on its page */
  peoplePerson: ReadonlyArray<HaFormSchema>;
  /** A person's or a shared space's icon, in Add and on its page */
  peopleIcon: ReadonlyArray<HaFormSchema>;
  /** A person's or a shared space's two calendar filter switches, on its page */
  peopleFilter: ReadonlyArray<HaFormSchema>;
}

/** The label path of Add Calendar's picker: `calendars.pick`. */
export const ADD_CALENDAR_PATH: ReadonlyArray<string> = ['calendars'];

/** The label path of an entry page's Calendar: `entry.calendar`. */
export const ENTRY_CALENDAR_PATH: ReadonlyArray<string> = ['entry'];

/** The label path of Add To-do List's picker: `todo_lists.pick`. */
export const ADD_TODO_LIST_PATH: ReadonlyArray<string> = ['todo_lists'];

/** The label path of a person's or a shared space's fields: `people.name` and the rest. */
export const PEOPLE_PATH: ReadonlyArray<string> = ['people'];

/**
 * Add Calendar's picker. The element adds the calendars already on the card as
 * `exclude_entities` as it draws it, so a calendar is added a second time only by Duplicate.
 */
const ADD_CALENDAR_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'pick', selector: { entity: { filter: { domain: ['calendar', 'todo'] } } } },
];

/** A person's or a shared space's name (backlog item 821). */
const PEOPLE_NAME_SCHEMA: ReadonlyArray<HaFormSchema> = [{ name: 'name', selector: { text: {} } }];

/** A person's Home Assistant person, whose name and picture they take. */
const PEOPLE_PERSON_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'person', selector: { entity: { filter: { domain: 'person' } } } },
];

/** A person's or a shared space's icon, its mark where it has no picture. */
const PEOPLE_ICON_SCHEMA: ReadonlyArray<HaFormSchema> = [{ name: 'icon', selector: { icon: {} } }];

/** Whether a person or a shared space has a chip in the calendar filter, and starts hidden. */
const PEOPLE_FILTER_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'show_in_legend', selector: { boolean: {} } },
  { name: 'hidden_by_default', selector: { boolean: {} } },
];

/**
 * Add To-do List's picker (spec §18.1). The element adds the lists already on the card as
 * `exclude_entities` as it draws it, as Add Calendar's.
 */
const ADD_TODO_LIST_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'pick', selector: { entity: { filter: { domain: 'todo' } } } },
];

/** An entry page's Calendar: required, since an entry reads some calendar. */
const ENTRY_CALENDAR_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'calendar', required: true, selector: { entity: { filter: { domain: 'calendar' } } } },
];

/**
 * Schemas the chassis renders itself, belonging to no panel.
 *
 * The editor renders exactly these, and the i18n gate and the schema tests read them through
 * {@link chassisSubforms}, so a chassis form is declared to the gate by being rendered.
 *
 * @param language - Language used by the selectors' option labels
 * @param config - The configuration they are drawn for, where it decides what they offer
 * @returns Each chassis form's schema, by the place it renders
 */
export function chassisSchemas(language = 'en', config?: Readonly<Types.Config>): ChassisSchemas {
  return {
    // To-dos among the starting choices on a card with to-do lists and a calendar (spec §18.1).
    displayView: buildDisplayViewSchema(language, config !== undefined && todosMixed(config)),
    filter: FILTER_SCHEMA,
    addCalendar: ADD_CALENDAR_SCHEMA,
    entryCalendar: ENTRY_CALENDAR_SCHEMA,
    addTodoList: ADD_TODO_LIST_SCHEMA,
    peopleName: PEOPLE_NAME_SCHEMA,
    peoplePerson: PEOPLE_PERSON_SCHEMA,
    peopleIcon: PEOPLE_ICON_SCHEMA,
    peopleFilter: PEOPLE_FILTER_SCHEMA,
  };
}

/**
 * Schemas the chassis renders itself, as sub-forms.
 *
 * @param language - Language used by the selectors' option labels
 * @param config - The configuration they are drawn for, where it decides what they offer
 * @returns Sub-forms the chassis renders above the panels, in render order
 */
export function chassisSubforms(language = 'en', config?: Readonly<Types.Config>): SubformDef[] {
  const {
    displayView,
    filter,
    addCalendar,
    entryCalendar,
    addTodoList,
    peopleName,
    peoplePerson,
    peopleIcon,
    peopleFilter,
  } = chassisSchemas(language, config);
  return [
    ...[displayView, filter].map((schema) => ({ path: [], schema })),
    { path: [...ADD_CALENDAR_PATH], schema: addCalendar },
    { path: [...ENTRY_CALENDAR_PATH], schema: entryCalendar },
    // Drawn on every card, beside Add Calendar until the card has a list (spec §18.1).
    { path: [...ADD_TODO_LIST_PATH], schema: addTodoList },
    // Add's person and shared space, and an identity's page (backlog item 821).
    ...[peopleName, peoplePerson, peopleIcon, peopleFilter].map((schema) => ({
      path: [...PEOPLE_PATH],
      schema,
    })),
    // A to-do list's page, which only a card with a list has (spec §18.2).
    ...(config !== undefined && todosApply(config)
      ? [{ path: [...TODO_LIST_PATH], schema: buildTodoListSchema(language) }]
      : []),
    // Quick Setup, which takes the place of the panels while it is open.
    ...[QUICK_SETUP_CALENDARS_SCHEMA, QUICK_SETUP_WEATHER_SCHEMA, QUICK_SETUP_TAPS_SCHEMA].map(
      (schema) => ({ path: [...QUICK_SETUP_PATH], schema }),
    ),
  ];
}

/**
 * Prefixes of chassis strings held to their readers: every key under one must be looked up by a
 * literal in code (`_string(ctx, …)` or a view's `t(…)`) or named by the page
 * registry, else `check:i18n` reports it, as it does an orphaned field string. The older chassis
 * prefixes compose some of their keys, so a prefix alone vouches for them.
 */
export const REFERENCED_STRINGS: ReadonlyArray<string> = [
  'overview',
  'more',
  'nav',
  // The Layouts block on the overview and each layout's page: its help, rows and walk.
  'layouts',
  // The lines leading to the Full-Size Settings page.
  'full_size',
  'settings_for',
  'announce',
  'summary',
  'history',
  'status',
  'color',
  'calendars',
  'strip',
  'entry',
  'search',
  'gate',
  'setting',
  'state',
  'reset',
  'inactive',
  'prefs',
  'audit',
  'notices',
  'value',
  'split',
  'word_list',
  'tap',
  'reorder',
  'button',
  // The to-do lists on the overview, and the hints a card with lists shows.
  'todo_lists',
  // People and shared spaces: their block, Add, their pages and the lines naming them.
  'people',
  'hint',
];

export const CHASSIS_STRINGS: ReadonlyArray<string> = [
  'filter',
  'entity',
  'value_source',
  'grid_reconciliation',
  'config_migration',
  // The receipt's keys are composed from the upgrade's count and where it put them.
  'upgrade',
  'misplaced',
  'quick_setup',
  'row',
  // Chip labels are looked up through `chips.ts` › `CHIP_LABELS`, a table, not by literal.
  'chip',
  // A to-do list's page: its fields, and the facts `todo-list.ts` › `factKeys` names by key.
  'todo_list',
  ...REFERENCED_STRINGS,
];

/**
 * Every schema a panel renders outside its own form.
 *
 * @param panel - Panel definition
 * @param ctx - Schema context
 * @returns Sub-forms, in render order
 */
export function panelSubforms(panel: PanelDef, ctx: SchemaCtx): SubformDef[] {
  return [...(panel.subforms?.(ctx) ?? [])];
}
