/**
 * The forms Quick Setup renders, one per step that asks something (backlog item 188).
 *
 * Declared as chassis sub-forms under `quick_setup`, so `check:i18n` reconciles their strings
 * like every other form the editor draws. Their field names are deliberately not config keys:
 * the schema tests count every field name a chassis form offers as covering that option, and a
 * Quick Setup field named `title` would keep that test green the day the real Title field went.
 * The element maps answers to the configuration through `buildQuickSetupConfig`, never through
 * the routing every panel's form uses.
 */

import type { HaFormSchema } from '../ha-form';

/** The label path of every Quick Setup field: `quick_setup.<name>`. */
export const QUICK_SETUP_PATH: ReadonlyArray<string> = ['quick_setup'];

/** Step two: what the card is called, and which calendars it shows. */
export const QUICK_SETUP_CALENDARS_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'card_title', selector: { text: {} } },
  {
    name: 'card_calendars',
    required: true,
    selector: { entity: { filter: { domain: 'calendar' }, multiple: true, reorder: true } },
  },
];

/** What the card is called, where who uses it is asked under it. */
export const QUICK_SETUP_TITLE_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'card_title', selector: { text: {} } },
];

/** Whether those who share a calendar each show only the events that name them. */
export const QUICK_SETUP_NAMED_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'only_named', selector: { boolean: {} } },
];

/** What a shared screen draws and lets its viewers do, in a story that shows days. */
export const QUICK_SETUP_SHARED_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'say_now_next', selector: { boolean: {} } },
  { name: 'lock_lanes', selector: { boolean: {} } },
];

/** When a shared screen goes back to its start. */
export const QUICK_SETUP_RETURN_SCHEMA: ReadonlyArray<HaFormSchema> = [
  {
    name: 'return_after',
    selector: { number: { min: 1, step: 1, mode: 'box', unit_of_measurement: 'min' } },
  },
];

/** The weather entity, or none. */
export const QUICK_SETUP_WEATHER_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'weather_entity', selector: { entity: { filter: { domain: 'weather' } } } },
];

/**
 * The Layouts step's switch, over the layouts the switcher offers. What a narrow card opens in is the Narrow
 * Start page's own fields (`card.ts` › `narrowSchema`), under their own strings.
 */
export const QUICK_SETUP_TOOLBAR_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'show_toolbar', selector: { boolean: {} } },
];

/** What a press on an event does. A press on a day is asked beside it, as a list. */
export const QUICK_SETUP_TAPS_SCHEMA: ReadonlyArray<HaFormSchema> = [
  { name: 'event_details', selector: { boolean: {} } },
];
