/**
 * Reusable schema fragments for repeated subforms.
 */

import { FILTER_SCHEMA } from './filter';
import type { HaFormSchema } from './ha-form';
import { lookup } from './localize';
import { type PanelDef, type SchemaCtx, type SubformDef } from './panels';
import { AVATAR_KINDS, type AvatarKind, type LaneMode } from './profiles';
import { select } from './schemas/common';
import { buildDisplayViewSchema } from './schemas/layout';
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
import { TODO_LIST_PATH, buildTodoListSchema } from './schemas/todo-list';
import { todosApply, todosMixed } from './todos';
import type * as Types from '../../config/types';

/** The forms the chassis renders itself, above the panels and belonging to none. */
export interface ChassisSchemas {
  /** The configured view, written to the config */
  displayView: ReadonlyArray<HaFormSchema>;
  /** The search field; never written */
  filter: ReadonlyArray<HaFormSchema>;
  /** Add's picker, over calendars and lists; what it chooses joins the card only once Add is pressed */
  addCalendar: ReadonlyArray<HaFormSchema>;
  /** An entry page's Calendar, which points the entry at another calendar */
  entryCalendar: ReadonlyArray<HaFormSchema>;
  /** A person's or a shared space's name, in Add and on its page */
  peopleName: ReadonlyArray<HaFormSchema>;
  /** A person's Home Assistant person, in Add and on its page */
  peoplePerson: ReadonlyArray<HaFormSchema>;
  /** A person's or a shared space's two calendar filter switches, on its page */
  peopleFilter: ReadonlyArray<HaFormSchema>;
  /** A profile's Avatar choice, on its page and in Add */
  profileAvatarKind: ReadonlyArray<HaFormSchema>;
  /** A picture avatar's height where it leads a title */
  profileAvatarSize: ReadonlyArray<HaFormSchema>;
  /** A profile's Who Sees It as YAML, where Home Assistant's Visibility editor cannot draw it */
  profileVisibility: ReadonlyArray<HaFormSchema>;
  /** On Which Devices' conditions as YAML, where that editor cannot draw them */
  idleReturnDevices: ReadonlyArray<HaFormSchema>;
}

/** The label path of Add's picker: `profiles.pick`. */
export const ADD_CALENDAR_PATH: ReadonlyArray<string> = ['profiles'];

/** The label path of an entry page's Calendar: `entry.calendar`. */
export const ENTRY_CALENDAR_PATH: ReadonlyArray<string> = ['entry'];

/** The label path of a profile's fields: `profiles.name` and the rest. */
export const PEOPLE_PATH: ReadonlyArray<string> = ['profiles'];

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

/** Whether a person or a shared space has a chip in the calendar filter, and starts hidden. */
const PEOPLE_FILTER_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'show_in_legend', selector: { boolean: {} } },
  { name: 'hidden_by_default', selector: { boolean: {} } },
];

/** A profile's avatar values, one field per choice that holds one. */
export const PROFILE_AVATAR_VALUE: Readonly<
  Partial<Record<AvatarKind, ReadonlyArray<HaFormSchema>>>
> = {
  person: [{ name: 'avatar', selector: { entity: { filter: { domain: 'person' } } } }],
  picture: [{ name: 'avatar', selector: { text: {} } }],
  icon: [{ name: 'avatar', selector: { icon: {} } }],
  emoji: [{ name: 'avatar', selector: { text: {} } }],
  letters: [{ name: 'avatar', selector: { text: {} } }],
};

/** The line under each Avatar choice, by choice. */
export const AVATAR_HELPER_KEYS: Readonly<Record<AvatarKind, string>> = {
  automatic: 'profile_form.avatar_helper.automatic',
  person: 'profile_form.avatar_helper.person',
  picture: 'profile_form.avatar_helper.picture',
  icon: 'profile_form.avatar_helper.icon',
  emoji: 'profile_form.avatar_helper.emoji',
  letters: 'profile_form.avatar_helper.letters',
  none: 'profile_form.avatar_helper.none',
};

/** The name of the field holding each Avatar choice's value, by choice. */
export const AVATAR_VALUE_KEYS: Readonly<Partial<Record<AvatarKind, string>>> = {
  person: 'profile_form.avatar_value.person',
  picture: 'profile_form.avatar_value.picture',
  icon: 'profile_form.avatar_value.icon',
  emoji: 'profile_form.avatar_value.emoji',
  letters: 'profile_form.avatar_value.letters',
};

/** What each of Add's offers says, by what it offers. */
export const OFFER_KEYS: Readonly<Record<'person' | 'calendar' | 'list', string>> = {
  person: 'profile_form.offer.person',
  calendar: 'profile_form.offer.calendar',
  list: 'profile_form.offer.list',
};

/**
 * Who Sees It's YAML box on a profile's page, where Home Assistant's Visibility editor cannot draw
 * it: the one place the editor edits conditions, a calendar's and a list's being their profile's
 * (DESIGN A28).
 */
export const PROFILE_VISIBILITY_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'visibility', titleKey: 'profiles.who_sees_it', selector: { object: {} } },
];

/** On Which Devices' YAML box under Only Some, where Home Assistant's editor cannot draw it. */
export const IDLE_RETURN_DEVICES_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'devices', titleKey: 'idle_return.devices', selector: { object: {} } },
];

/** A picture avatar's height where it leads a title. */
const PROFILE_AVATAR_SIZE: ReadonlyArray<HaFormSchema> = [
  { name: 'avatar_size', selector: { text: {} } },
];

/**
 * A profile's lane: its own, another profile's it shares, none, and a lane named in YAML where it
 * holds one, which is shown and kept but never offered; then, for Share, whose.
 *
 * @param language - Effective language code
 * @param others - The other profiles, by id, with their names
 * @param mode - The choice made now
 * @returns The schema
 */
export function profileLaneSchema(
  language: string,
  others: ReadonlyArray<{ readonly value: string; readonly label: string }>,
  mode: LaneMode,
): HaFormSchema[] {
  const modes: LaneMode[] = [
    'own',
    ...(others.length > 0 ? (['share'] as const) : []),
    'none',
    ...(mode === 'named' ? (['named'] as const) : []),
  ];
  return [
    select(language, 'lane_mode', modes, 'profile_form.lane_mode'),
    ...(mode === 'share'
      ? [
          {
            name: 'lane_with',
            selector: { select: { mode: 'dropdown', options: [...others] } },
          } as HaFormSchema,
        ]
      : []),
  ];
}

/**
 * Whose lane one of those who use the card shares, in Quick Setup: its own, or one of the others'. What
 * its profile says that is neither is shown and kept, never offered.
 *
 * @param language - Effective language code
 * @param others - Those whose lane it can share, by key, as they are offered
 * @param kept - Whether its profile has no lane, or one named in YAML
 * @returns The schema
 */
export function memberLaneSchema(
  language: string,
  others: ReadonlyArray<{ readonly value: string; readonly label: string }>,
  kept?: 'none' | 'named',
): HaFormSchema[] {
  const option = (value: string, mode: LaneMode) => ({
    value,
    label: lookup(language, `profile_form.lane_mode.option.${mode}.label`) ?? mode,
  });
  const options = [
    option('own', 'own'),
    ...others,
    ...(kept === undefined ? [] : [option('kept', kept)]),
  ];
  return [
    { name: 'lane_with', required: true, selector: { select: { mode: 'dropdown', options } } },
  ];
}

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
    peopleName: PEOPLE_NAME_SCHEMA,
    peoplePerson: PEOPLE_PERSON_SCHEMA,
    peopleFilter: PEOPLE_FILTER_SCHEMA,
    profileAvatarKind: [select(language, 'avatar_kind', AVATAR_KINDS, 'profile_form.avatar_kind')],
    profileAvatarSize: PROFILE_AVATAR_SIZE,
    profileVisibility: PROFILE_VISIBILITY_SCHEMA,
    idleReturnDevices: IDLE_RETURN_DEVICES_SCHEMA,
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
    peopleName,
    peoplePerson,
    peopleFilter,
    profileAvatarKind,
    profileAvatarSize,
    profileVisibility,
  } = chassisSchemas(language, config);
  return [
    ...[displayView, filter].map((schema) => ({ path: [], schema })),
    { path: [...ADD_CALENDAR_PATH], schema: addCalendar },
    { path: [...ENTRY_CALENDAR_PATH], schema: entryCalendar },
    // Add's person and shared space, and an identity's page (backlog item 821).
    ...[
      peopleName,
      peoplePerson,
      peopleFilter,
      profileAvatarKind,
      ...Object.values(PROFILE_AVATAR_VALUE),
      profileAvatarSize,
      profileLaneSchema(language, [{ value: 'other', label: 'other' }], 'named'),
      profileVisibility,
    ].map((schema) => ({
      path: [...PEOPLE_PATH],
      schema,
    })),
    // A to-do list's page, which only a card with a list has (spec §18.2).
    ...(config !== undefined && todosApply(config)
      ? [{ path: [...TODO_LIST_PATH], schema: buildTodoListSchema(language) }]
      : []),
    // Quick Setup, which takes the place of the panels while it is open.
    ...[
      QUICK_SETUP_CALENDARS_SCHEMA,
      QUICK_SETUP_TITLE_SCHEMA,
      QUICK_SETUP_NAMED_SCHEMA,
      QUICK_SETUP_TOOLBAR_SCHEMA,
      QUICK_SETUP_SHARED_SCHEMA,
      QUICK_SETUP_RETURN_SCHEMA,
      QUICK_SETUP_WEATHER_SCHEMA,
      QUICK_SETUP_TAPS_SCHEMA,
    ].map((schema) => ({ path: [...QUICK_SETUP_PATH], schema })),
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
  // A calendar entry's rules, Label & Color by Words (`rules.ts`).
  'rules',
  'word_list',
  'tap',
  'reorder',
  'button',
  // The to-do lists on the overview, and the hints a card with lists shows.
  'todo_lists',
  // Profiles: the landing's Calendars & Lists, Add, a profile's page and the lines naming them.
  'profiles',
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
  // A profile's forms: the words their schemas draw, each option's and each choice's line.
  'profile_form',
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
