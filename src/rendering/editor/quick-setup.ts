/**
 * Quick Setup's answers, and the configuration they build (backlog item 188).
 *
 * Quick Setup starts a card from one of the Example Stories (`stories.ts`) and asks the few
 * things a story cannot know: the title, the calendars, the weather entity, what a wide and a narrow
 * card open in, which layouts the switcher offers, whether the toolbar is wanted, and what a press on
 * an event and on a day does; of a year which calendars it shows, and of a shared screen when it goes
 * back to its start. The story replaces the card's look; the answers replace only the
 * leaves they name, so a story's toolbar and weather settings survive a "yes".
 * Whether an event may be edited or deleted is the card's, not the story's, and stays as it was.
 *
 * 🚨 The configuration is built **sparse** and then minimized with itself as the authored
 * baseline: `toStoredConfig(merged, keys(desired), desired)`. Handing it a merged object as its
 * own baseline would write every default into the YAML; minimizing against nothing would drop
 * a story line that happens to equal a default.
 *
 * Every build starts from the configuration as it was when Quick Setup opened, never from a
 * preview Home Assistant has echoed back, so removing a calendar and adding it again brings
 * back the blocks it had.
 *
 * Free of Lit and the DOM, like every editor module but the element and its styles.
 */

import { type AuditGroup, type AuditLine, auditGroups } from './audit';
import * as Days from './calendar-days';
import { holdsConditions, returnsAfter } from './idle-return';
import {
  HELD,
  YEAR_KEY,
  holdsLayoutLines,
  monthModeOf,
  opensIn,
  otherLines,
  settled,
} from './layout-lines';
import { isList } from './list-in-columns';
import * as Profiles from './profiles';
import * as People from './quick-setup-people';
import * as Routing from './routing';
import { gridBand } from './split-review';
import { type Story, type StoryId, shellOf, storyById } from './stories';
import * as Synthetic from './synthetic';
import * as Value from './value';
import * as Config from '../../config/config';
import * as Constants from '../../config/constants';
import { objectIdOf } from '../../config/profiles';
import { resolveTodoSetup, viewFullSizeOnly } from '../../config/todo-config';
import * as Types from '../../config/types';
import { LAYOUT_NAMES } from '../../config/v8/layouts';
import { drawableModes, layoutModes, narrowStart, readStarts } from '../../config/v8/resolve';
import type { Layout, Mode, View } from '../../config/v8/types';
import * as ViewConfig from '../../config/view';
import { DRAWN_VIEWS } from '../../config/views';
import * as Helpers from '../../utils/helpers';
import { weatherEntityOf } from '../../utils/weather-position';
import * as Zone from '../../utils/zone';

/**
 * What a press on a day does. `card` is the story's own tap on the card, which its days take too
 * while nothing names one for them.
 */
export type DayTap =
  | typeof Constants.OPEN_DAY_ACTION
  | typeof Constants.DAY_PANEL_ACTION
  | typeof Constants.ADD_EVENT_ACTION
  | 'card';

/** Quick Setup's steps. */
export type QuickSetupStep =
  'story' | 'calendars' | 'people' | 'layouts' | 'shared' | 'weather' | 'taps' | 'review';

/**
 * The steps Quick Setup takes, in order. Only a story for a shared screen asks about one.
 *
 * @param storyId - The story, once one is picked
 * @returns The steps
 */
export function stepsFor(storyId: StoryId | undefined): ReadonlyArray<QuickSetupStep> {
  const { shared, people } = storyById(storyId ?? 'simple_agenda');
  return [
    'story',
    people === undefined ? 'calendars' : 'people',
    'layouts',
    ...(shared ? (['shared'] as const) : []),
    'weather',
    'taps',
    'review',
  ];
}

/** Where a year on the wall begins: with this month, or with January. */
export type FirstMonth = 'current' | 'january';

/** What a shared screen is told beside the rest. */
export interface SharedAnswers {
  /** Now & Next above the days, in a story that has them. */
  readonly nowNext: boolean;
  /** Whether viewers may not split Grid's days among the profiles, or undo it. */
  readonly lanesLocked: boolean;
  /** `idle_return:` as the YAML writes it. */
  readonly idleReturn: Readonly<Record<string, unknown>>;
  /** What was typed for its minutes where the card can't go by it. */
  readonly refused?: number;
  /** Its minutes before the typing began, which stand where the card can't go by what is typed. */
  readonly before?: unknown;
  /** Whether every device goes back, or only those the card names; unset until someone says so. */
  readonly everyDevice?: boolean;
}

/** What Quick Setup has been told. */
export interface QuickSetupAnswers {
  readonly story: StoryId;
  /** The card's title; empty for none. */
  readonly title: string;
  /** Calendar entity ids, in the order the card lists them. */
  readonly calendars: ReadonlyArray<string>;
  /** Who uses the card, which only a story that asks writes; it holds the calendars above. */
  readonly members: ReadonlyArray<People.Member>;
  /** Those taken off since Quick Setup opened, each as they were just before. */
  readonly removed?: ReadonlyArray<People.Member>;
  /**
   * The kind of story they were told in, once somebody was added, changed or taken off: they stay
   * who the card has, whatever example is picked after.
   */
  readonly toldIn?: NonNullable<Story['people']>;
  /** Whether each member shows only what names them of a calendar several hold, by calendar. */
  readonly onlyNamed?: Readonly<Record<string, boolean>>;
  /** The weather entity; empty for no weather. */
  readonly weather: string;
  /** What a wide card opens in, and the mode it opens that layout in. */
  readonly layout: Layout;
  readonly mode: Mode;
  /**
   * Whether List, as what Agenda opens in, has its days in columns; unset, as the story draws it.
   */
  readonly columns?: boolean;
  /** `narrow:` as the YAML writes it, where a narrow card opens in something else. */
  readonly narrow?: Readonly<Record<string, unknown>>;
  /**
   * The layouts the switcher offers, by their names in the YAML; unset until someone changes them,
   * so they stay what the story, and the card's own choice about To-do, make them.
   */
  readonly layouts?: ReadonlyArray<View>;
  readonly toolbar: boolean;
  /** A tap on an event opens it in the card's popover. */
  readonly eventDetails: boolean;
  readonly dayTap: DayTap;
  /** `year.sources` as the YAML writes it; unset for a year of every calendar. */
  readonly sources?: ReadonlyArray<unknown>;
  /** Where the year begins, in the story that asks. */
  readonly firstMonth?: FirstMonth;
  /** Only in a story for a shared screen. */
  readonly shared?: SharedAnswers;
}

/**
 * Whether the card owns a key, so a story replaces it rather than leaving it be.
 *
 * Everything else belongs to Home Assistant or to the user (`grid_options`, `view_layout`,
 * `visibility`, `card_mod`) and is kept exactly as it was. A key beginning with an underscore
 * is the card picker's own annotation, not a setting, and goes.
 *
 * @param key - Top-level key
 * @returns `true` when Quick Setup decides this key
 */
function ownedByCard(key: string): boolean {
  return (
    key.startsWith('_') ||
    key === 'config_version' ||
    key === 'views' ||
    key === Value.NARROW_KEY ||
    // Year's settings are the user's but in the story that draws one (`storyYaml`).
    (key !== YEAR_KEY && (LAYOUT_NAMES as ReadonlyArray<string>).includes(key)) ||
    Value.VIEW_BLOCK_KEYS.includes(key) ||
    Helpers.hasOwn(Config.DEFAULT_CONFIG, key) ||
    Helpers.hasOwn(Config.DEPRECATED_CONFIG_MAP, key)
  );
}

/**
 * Options the card owns that a story leaves as the card had them (backlog item 437): what an event's
 * details may offer. They decide who can change a calendar from this screen rather than how the
 * card looks, no story sets them and no step asks about them, so Apply keeps each as written, at
 * the top level and under `overlay:`, where full size may narrow them again.
 */
const KEPT_OPTIONS: ReadonlyArray<string> = ['allow_event_edit', 'allow_event_delete'];

/** What a card fresh from Home Assistant's card picker stores, besides keys the card does not own. */
const FRESH_KEYS: ReadonlySet<string> = new Set([
  'type',
  'entities',
  'days_to_show',
  'config_version',
]);

/**
 * The card's to-do options, which no story sets and so none replaces (`ownedByCard`), but which
 * make a card someone configured: a to-do-only card holds nothing else.
 */
const TODO_KEYS: ReadonlyArray<string> = ['todo_lists', 'todos'];

/**
 * Whether the overview offers Quick Setup's banner: the intact picker starter, or a plain
 * card with at most one calendar and no saved choices beyond the default day count.
 *
 * @param raw - Configuration as the YAML holds it
 * @returns `true` for a fresh card
 */
export function isFreshCard(raw: Readonly<Record<string, unknown>>): boolean {
  if (Array.isArray(raw[Config.PICKER_CALENDAR_KEY])) return pickerCalendars(raw).length > 0;
  return isPlainFreshCard(raw);
}

function isPlainFreshCard(written: Readonly<Record<string, unknown>>): boolean {
  // The YAML as written holds its calendars under profiles; read it as the working form does.
  const nested =
    Array.isArray(written.profiles) &&
    written.profiles.some(
      (head) => Helpers.isConfigBlock(head) && ('calendars' in head || 'todo_lists' in head),
    );
  const raw = nested ? Profiles.toWorking(written) : written;
  if (holdsLayoutLines(raw)) return false;
  const entries = raw.entities;
  if (entries !== undefined && (!Array.isArray(entries) || entries.length > 1)) return false;
  // One calendar holding nothing of its own, under at most one profile holding nothing but its
  // id: what a calendar picked in Home Assistant's card picker reads as in the editor.
  if (Array.isArray(entries) && entries.length === 1 && !isBareEntry(entries[0])) return false;
  const profiles = raw.profiles;
  if (profiles !== undefined) {
    if (!Array.isArray(profiles) || profiles.length > 1) return false;
    if (
      profiles.some(
        (head) => !Helpers.isConfigBlock(head) || Object.keys(head).some((key) => key !== 'id'),
      )
    ) {
      return false;
    }
  }
  if (Helpers.hasOwn(raw, 'days_to_show') && raw.days_to_show !== Config.PICKER_DAYS) return false;
  if (TODO_KEYS.some((key) => Helpers.hasOwn(raw, key) && !isNoLists(raw, key))) return false;
  return Object.keys(raw).every(
    (key) => FRESH_KEYS.has(key) || key === 'profiles' || key.startsWith('_') || !ownedByCard(key),
  );
}

/** An entry naming its calendar and nothing else of its own. */
function isBareEntry(entry: unknown): boolean {
  if (typeof entry === 'string') return true;
  if (!Helpers.isConfigBlock(entry)) return false;
  return Object.entries(entry).every(
    ([key, value]) =>
      key === 'entity' || key === Profiles.OWNER || (key === 'show_avatar' && value === false),
  );
}

/** The editor's working form writes `todo_lists: []` for a card holding no list. */
function isNoLists(raw: Readonly<Record<string, unknown>>, key: string): boolean {
  return key === 'todo_lists' && Array.isArray(raw.todo_lists) && raw.todo_lists.length === 0;
}

/** Whether a configuration is the editor's working form: its calendars flat beside its profiles. */
const isWorking = (raw: Readonly<Record<string, unknown>>): boolean =>
  Array.isArray(raw.profiles) &&
  (raw.profiles as unknown[]).every(
    (head) => Helpers.isConfigBlock(head) && !('calendars' in head) && !('todo_lists' in head),
  ) &&
  Array.isArray(raw.entities);

/**
 * A configuration in the profile shape: the editor's working form nested back, or a configuration
 * as written read the way the editor opens it, so a picker starter compares equal however it is
 * held.
 */
function nestedOf(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Profiles.toNested(isWorking(raw) ? raw : Profiles.open(raw).working);
}

/**
 * The calendars Home Assistant's card picker started a fresh card with, while that is all the card
 * holds: the picker's stub (`getStubConfig`) chooses a calendar so the card's preview has
 * something to draw. Only the By card stub records the choice; a By entity suggestion or
 * handwritten config can have the same calendar but the user chose it. The recorded choice
 * stays stable as events come and go.
 *
 * @param raw - Configuration as the YAML holds it
 * @returns The picker-selected entity IDs, or an empty list for user selections
 */
export function startedWith(raw: Readonly<Record<string, unknown>>): readonly string[] {
  if (Array.isArray(raw[Config.PICKER_CALENDAR_KEY])) return pickerCalendars(raw);
  if (!isPlainFreshCard(raw) || !Array.isArray(raw.entities) || raw.entities.length !== 1) {
    return [];
  }
  const [only] = raw.entities as unknown[];
  const entity = Profiles.entityOf(only);
  return entity !== undefined && entity === raw[Config.PICKER_CALENDAR_KEY] ? [entity] : [];
}

function pickerCalendars(written: Readonly<Record<string, unknown>>): readonly string[] {
  if (TODO_KEYS.some((key) => Helpers.hasOwn(written, key) && !isNoLists(written, key))) return [];
  const raw = nestedOf(written);
  const ids = raw[Config.PICKER_CALENDAR_KEY];
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 3 ||
    !ids.every((id): id is string => typeof id === 'string' && /^calendar\.[^.]+$/.test(id)) ||
    new Set(ids).size !== ids.length
  ) {
    return [];
  }
  const starter = Config.pickerStarter(ids);
  // As v7 wrote it, whose lists had one column, and with what an upgrade keeps of its look.
  const oneColumn: Record<string, unknown> = { ...starter };
  delete oneColumn.agenda;
  const matches = (expected: Record<string, unknown>) =>
    Object.keys(expected).every(
      (key) =>
        key === 'type' || key === 'config_version' || Value.deepEqual(raw[key], expected[key]),
    ) && Object.keys(raw).every((key) => Helpers.hasOwn(expected, key) || !ownedByCard(key));
  // The released starter while the card carries the version those releases wrote, or the editor holds
  // it upgraded. A later card with calendars told to hide their initials was told so on purpose,
  // which `open` says by leaving out the record of the picker's choice.
  const shapes = [
    ...(written.config_version === RELEASED_PICKER_VERSION
      ? []
      : [starter, oneColumn, { ...oneColumn, config_version: 7 }, colorOnCalendars(oneColumn)]),
    ...(written.config_version === RELEASED_PICKER_VERSION || isWorking(written)
      ? [releasedStarter(oneColumn)]
      : []),
  ];
  return shapes.some((shape) => matches(nestedOf(shape))) ? ids : [];
}

/** The configuration version v7.0 and v7.1 wrote, before profiles. */
const RELEASED_PICKER_VERSION = 6;

/**
 * The picker starter as v7.0 and v7.1 wrote it, before profiles: each color an `accent_color` on
 * its calendar's entry. Read through the card's own upgrade (`nestedOf`), as the card is, so it
 * compares equal as written and as the editor opens it: its colors moved to the profiles and its
 * calendars given `show_avatar: false` to keep the look they had.
 *
 * @param starter - The picker starter
 * @returns The same starter, as the released versions before profiles wrote it
 */
function releasedStarter(starter: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { profiles, ...rest } = starter;
  const heads = Array.isArray(profiles) ? (profiles as unknown[]) : [];
  return {
    ...rest,
    config_version: RELEASED_PICKER_VERSION,
    entities: heads.flatMap((head) =>
      Helpers.isConfigBlock(head) && Array.isArray(head.calendars)
        ? (head.calendars as unknown[]).map((entity) => ({ entity, accent_color: head.color }))
        : [],
    ),
  };
}

/**
 * The picker starter as the v7.2 betas wrote it, each profile's color on its calendar instead.
 *
 * @param starter - The picker starter
 * @returns The same starter, colored the betas' way
 */
function colorOnCalendars(starter: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const profiles = Array.isArray(starter.profiles) ? (starter.profiles as unknown[]) : [];
  return {
    ...starter,
    profiles: profiles.map((profile) => {
      if (!Helpers.isConfigBlock(profile) || !Array.isArray(profile.calendars)) return profile;
      const { color, calendars } = profile;
      return {
        calendars: (calendars as unknown[]).map((entity) => ({ entity, color })),
      };
    }),
  };
}

/**
 * The calendars a configuration lists, each once, in the order it first lists them.
 *
 * @param config - Configuration as the YAML holds it
 * @returns Calendar entity ids
 */
export function calendarsOf(config: Readonly<Record<string, unknown>>): string[] {
  const entries = Array.isArray(config.entities) ? config.entities : [];
  const ids = entries
    .map((entry) => Synthetic.entityIdOf(entry as string | Types.EntityConfig))
    .filter((id) => typeof id === 'string' && id !== '');
  return [...new Set(ids)];
}

/**
 * A story's starting answers for a card.
 *
 * The title and calendars come from the card, except the calendars a fresh card was started with
 * (`startedWith`), which nobody chose and is left for the user to choose. The weather entity is
 * the card's own, else for a story that shows weather the home's only one, else none. The
 * toolbar and the taps come from the story.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param storyId - The story picked
 * @param states - Home Assistant's `hass.states`, for the home's weather entity
 * @returns The answers to start from
 */
export function initialAnswers(
  opening: Readonly<Record<string, unknown>>,
  storyId: StoryId,
  states: unknown,
): QuickSetupAnswers {
  const yaml = storyYaml(opening, storyId);
  const shell = storyById(storyId).shell();
  const layout = LAYOUT_NAMES.find((each) => each === yaml.view) ?? DEFAULT_LAYOUT;
  const narrow = narrowOf(opening) ?? yaml[Value.NARROW_KEY];
  const ownWeather = weatherEntityOf(opening as unknown as Types.Config);
  const storyWeather = typeof shell.weather_entity === 'string';

  return {
    story: storyId,
    title: textOf(opening.title) || textOf(shell.title),
    calendars: startedWith(opening).length ? [] : calendarsOf(opening),
    members: startedWith(opening).length ? [] : People.membersOf(opening),
    weather: textOf(ownWeather) || (storyWeather ? (Config.findWeatherEntity(states) ?? '') : ''),
    layout,
    mode: layoutModes(yaml, layout).opens,
    // The card's own, as its title and its calendars are: which screens it is on is no look.
    ...(Helpers.isConfigBlock(narrow) && { narrow: structuredClone(narrow) }),
    toolbar: Helpers.isConfigBlock(shell.toolbar) && shell.toolbar.show === true,
    // A story that names no event tap opens events, as every card does by default.
    eventDetails:
      actionOf(
        Helpers.hasOwn(shell, 'event_tap_action')
          ? shell.event_tap_action
          : Config.DEFAULT_CONFIG.event_tap_action,
      ) === 'details',
    dayTap: dayTapOf(storyId),
    ...yearAnswers(opening, storyId),
    ...(storyById(storyId).shared && { shared: sharedAnswers(opening, yaml) }),
  };
}

/** The card's own year, as its title is: which calendars it shows, and where it begins. */
function yearAnswers(
  opening: Readonly<Record<string, unknown>>,
  storyId: StoryId,
): Pick<QuickSetupAnswers, 'sources' | 'firstMonth'> {
  const written = valueAt(opening, [HELD, YEAR_KEY]);
  const year = Helpers.isConfigBlock(written) ? written : {};
  const first = year.start_month;
  return {
    ...(Array.isArray(year.sources) && { sources: structuredClone(year.sources as unknown[]) }),
    ...(asksOfYear(storyId) && {
      firstMonth: first === 'january' || Number(first) === 1 ? 'january' : 'current',
    }),
  };
}

/**
 * Whether a story is of a year, so it asks how the screen hangs and where the year begins.
 *
 * @param storyId - The story
 * @returns True for Year on the Wall
 */
export const asksOfYear = (storyId: StoryId): boolean =>
  storyById(storyId).yaml()[YEAR_KEY] !== undefined;

/** What a shared screen starts from: the story's Now & Next, and the card's own return and lanes. */
function sharedAnswers(
  opening: Readonly<Record<string, unknown>>,
  yaml: Readonly<Record<string, unknown>>,
): SharedAnswers {
  const block = opening.idle_return;
  const idleReturn = Helpers.isConfigBlock(block) ? structuredClone(block) : {};
  const { devices } = idleReturn;
  return {
    nowNext: yaml.now_next === true,
    lanesLocked: valueAt(opening, [HELD, ...LANES_SWITCH]) === false,
    idleReturn,
    ...(devices === 'all' && { everyDevice: true }),
    ...(holdsConditions(devices) && { everyDevice: false }),
  };
}

/** Where Grid says whether viewers may change its lanes, which no page of the editor shows. */
const LANES_SWITCH = ['time_grid', 'lanes_switch'] as const;

/** Whether a story asks about them: one for a shared screen that shows days. */
const asksLanes = ({ story, shared }: QuickSetupAnswers): boolean =>
  shared !== undefined && !asksOfYear(story);

/**
 * What is answered once someone says which devices go back to the start: every one, or only those the
 * card names. None is named for the author: the conditions the card had stay.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param shared - The answers so far
 * @param everyDevice - Whether every device does
 * @returns The answers
 */
export function withDevices(
  opening: Readonly<Record<string, unknown>>,
  shared: SharedAnswers,
  everyDevice: boolean,
): SharedAnswers {
  const idleReturn: Record<string, unknown> = { ...shared.idleReturn };
  delete idleReturn.devices;
  const devices = everyDevice ? 'all' : namedDevices(opening);
  return {
    ...settledMinutes(shared),
    everyDevice,
    idleReturn: { ...idleReturn, ...(devices !== undefined && { devices }) },
  };
}

/**
 * What is answered once minutes were typed: ones the card can go by, or none. Anything else leaves
 * those the field held before the typing, not one of the keystrokes on the way: 1.5 over 5 passes 1
 * and an empty field.
 *
 * @param shared - The answers so far
 * @param typed - What the field holds
 * @returns The answers
 */
export function withMinutes(shared: SharedAnswers, typed: unknown): SharedAnswers {
  const { idleReturn } = shared;
  const before = Helpers.hasOwn(shared, 'before') ? shared.before : idleReturn.minutes;
  const isRefused = typeof typed === 'number' && !returnsAfter(typed);
  return {
    ...settledMinutes(shared),
    before,
    ...(isRefused && { refused: typed }),
    idleReturn: { ...idleReturn, minutes: isRefused ? before : typed },
  };
}

/**
 * The answers once the minutes are no longer being typed: those that stand are the field's.
 *
 * @param shared - The answers so far
 * @returns The answers
 */
export function settledMinutes(shared: SharedAnswers): SharedAnswers {
  const settled: { -readonly [K in keyof SharedAnswers]: SharedAnswers[K] } = { ...shared };
  delete settled.refused;
  delete settled.before;
  return settled;
}

/**
 * The conditions that name the devices a card goes back to its start on.
 *
 * @param opening - The configuration as Quick Setup found it
 * @returns The conditions, or undefined where it names none
 */
export function namedDevices(opening: Readonly<Record<string, unknown>>): unknown {
  const block = opening.idle_return;
  const devices = Helpers.isConfigBlock(block) ? block.devices : undefined;
  return holdsConditions(devices) ? structuredClone(devices) : undefined;
}

/**
 * `year.sources` without the calendars and profiles that left the card with a calendar taken off in
 * Quick Setup. A name the card never knew stays as written.
 */
function liveSources(
  opening: Readonly<Record<string, unknown>>,
  { sources, calendars }: QuickSetupAnswers,
): unknown[] | undefined {
  const entries = Array.isArray(opening.entities) ? (opening.entities as unknown[]) : [];
  const known = new Set<unknown>();
  const live = new Set<unknown>(calendars);
  for (const entry of entries) {
    const entity = Profiles.entityOf(entry);
    const names = [entity, Profiles.ownerOf(entry)].filter((name) => name !== undefined);
    for (const name of names) known.add(name);
    if (entity !== undefined && calendars.includes(entity))
      for (const name of names) live.add(name);
  }
  const kept = sources?.filter(
    (name) => live.has(name) || !(known.has(name) || String(name).startsWith('calendar.')),
  );
  return kept !== undefined && kept.length > 0 ? structuredClone(kept) : undefined;
}

/** The layout a card opens in where nothing names one. */
const DEFAULT_LAYOUT: Layout = 'agenda';

/** The card's `narrow:` as the YAML writes it, from the working form or a configuration as written. */
function narrowOf(opening: Readonly<Record<string, unknown>>): Record<string, unknown> | undefined {
  const narrow = valueAt(opening, [HELD, Value.NARROW_KEY]) ?? opening[Value.NARROW_KEY];
  return Helpers.isConfigBlock(narrow) ? narrow : undefined;
}

/** A story in the YAML's words, with Year as the card has it unless the story is of a year. */
function storyYaml(
  opening: Readonly<Record<string, unknown>>,
  storyId: StoryId,
): Record<string, unknown> {
  const year = valueAt(opening, [HELD, YEAR_KEY]);
  const yaml = storyById(storyId).yaml();
  return {
    ...yaml,
    ...(year !== undefined &&
      yaml[YEAR_KEY] === undefined && { [YEAR_KEY]: structuredClone(year) }),
  };
}

/** A copy of a card whose layout doesn't say what mode it opens in. */
function withoutMode(yaml: Record<string, unknown>, layout: Layout): Record<string, unknown> {
  if (!Helpers.isConfigBlock(yaml[layout])) return yaml;
  const block = { ...yaml[layout] };
  delete block.mode;
  const rest = { ...yaml, [layout]: block };
  if (Object.keys(block).length === 0) delete rest[layout];
  return rest;
}

/**
 * A story in the YAML's words with what was answered about its layouts: what a wide and a narrow
 * card open in, and what the switcher offers. An answer the story gives by itself writes no line.
 */
function answeredYaml(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
): Record<string, unknown> {
  const { layout, mode } = answers;
  let yaml = storyYaml(opening, answers.story);
  if (layoutModes(yaml, layout).opens !== mode) {
    yaml = withoutMode(yaml, layout);
    if (layoutModes(yaml, layout).opens !== mode) {
      yaml[layout] = { ...(Helpers.isConfigBlock(yaml[layout]) ? yaml[layout] : {}), mode };
    }
  }
  if (layout === DEFAULT_LAYOUT) delete yaml.view;
  else yaml.view = layout;
  delete yaml[Value.NARROW_KEY];
  if (answers.narrow !== undefined) yaml[Value.NARROW_KEY] = structuredClone(answers.narrow);
  if (answers.layouts !== undefined) {
    if (LAYOUT_NAMES.every((each) => answers.layouts!.includes(each))) delete yaml.views;
    else yaml.views = [...answers.layouts];
  }
  const own = layout === 'agenda' ? storyById(answers.story).startingIn?.[mode] : undefined;
  // What the story makes of List in columns says nothing of a plain List.
  if (own !== undefined && !(answers.columns === false && Helpers.hasOwn(own, 'columns'))) {
    yaml.agenda = { ...blockOf(yaml, 'agenda'), [mode]: structuredClone(own) };
  }
  answerColumns(answers, yaml);
  answerYear(opening, answers, yaml);
  answerShared(answers, yaml);
  return yaml;
}

const blockOf = (yaml: Readonly<Record<string, unknown>>, key: string): Record<string, unknown> => {
  const block = yaml[key];
  return Helpers.isConfigBlock(block) ? block : {};
};

/** Puts List's days in columns, or in one, where a card that opens in List was told which. */
function answerColumns(
  { layout, mode, columns }: QuickSetupAnswers,
  yaml: Record<string, unknown>,
): void {
  if (columns === undefined || !isList({ layout, mode })) return;
  const agenda = { ...blockOf(yaml, 'agenda') };
  const list = { ...blockOf(agenda, 'list') };
  if (columns) {
    list.columns ??= 'auto';
    // Lanes would stand in their place.
    if ((list.lanes ?? agenda.lanes ?? yaml.lanes) === true) list.lanes = false;
  } else delete list.columns;
  if (Object.keys(list).length > 0) agenda.list = list;
  else delete agenda.list;
  if (Object.keys(agenda).length > 0) yaml.agenda = agenda;
  else delete yaml.agenda;
}

/** Puts what was answered about a year on a story: its calendars, and in the story of one the rest. */
function answerYear(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  yaml: Record<string, unknown>,
): void {
  const year = { ...blockOf(yaml, YEAR_KEY) };
  const sources = liveSources(opening, answers);
  if (sources === undefined) delete year.sources;
  else year.sources = sources;
  if (asksOfYear(answers.story)) {
    if (answers.firstMonth === 'january') year.start_month = 'january';
    // A screen that hangs upright has room for the whole year side by side, and no Planner to fit.
    if (answers.layout === 'year' && answers.mode === 'month_columns') {
      year.month_columns = { months: 12 };
      delete year.planner;
    }
  }
  if (Object.keys(year).length > 0) yaml[YEAR_KEY] = year;
  else delete yaml[YEAR_KEY];
}

/**
 * Whether a year opens as a Planner with all its twelve months in view, rather than scrolling.
 *
 * @param built - What the answers build, in the editor's working form
 * @returns `true` where it does
 */
export function showsWholeYear(built: Readonly<Record<string, unknown>>): boolean {
  const { year } = Profiles.toNested(built);
  return (
    layoutModes({ year }, YEAR_KEY).opens === 'planner' &&
    valueAt({ year }, [YEAR_KEY, 'planner', 'scroll']) === 'off'
  );
}

/** Puts what a shared screen was told on its story. */
function answerShared({ shared }: QuickSetupAnswers, yaml: Record<string, unknown>): void {
  if (shared === undefined) return;
  if (!shared.nowNext) delete yaml.now_next;
  if (shared.lanesLocked) {
    const [layout, key] = LANES_SWITCH;
    yaml[layout] = { ...blockOf(yaml, layout), [key]: false };
  }
}

/**
 * The modes the card can open the layout chosen in.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @returns The modes, in the menu's order
 */
export function modesToOpenIn(
  opening: Readonly<Record<string, unknown>>,
  answers: Pick<QuickSetupAnswers, 'story' | 'layout'>,
): ReadonlyArray<Mode> {
  const yaml = storyYaml(opening, answers.story);
  // A list the card has says which; without one its author may open it in any.
  return Array.isArray(blockOf(yaml, answers.layout).modes)
    ? layoutModes(withoutMode(yaml, answers.layout), answers.layout).offered
    : drawableModes(yaml, answers.layout);
}

/**
 * The answers once another layout is chosen for wide cards: it opens in the mode the story, else the
 * layout, opens it in, and the switcher offers it, as Starting Layout keeps the start offered.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - The answers so far
 * @param layout - The layout chosen
 * @returns The answers
 */
export function withLayout(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  layout: Layout,
): QuickSetupAnswers {
  const { opens } = layoutModes(storyYaml(opening, answers.story), layout);
  const { layouts } = answers;
  return {
    ...answers,
    layout,
    mode: opens,
    columns: undefined,
    ...(layouts && !layouts.includes(layout) && { layouts: [...layouts, layout] }),
  };
}

/**
 * A layout by the name the editor's pages have for it.
 *
 * @param layout - The layout
 * @returns The name
 */
export const pageWord = (layout: Layout): 'agenda' | 'grid' | 'month' | 'year' =>
  layout === 'time_grid' ? 'grid' : layout;

/**
 * A layout, or To-do, by its name in the YAML.
 *
 * @param word - The name the editor's pages have for it
 * @returns The name
 */
export const yamlWord = (word: string): View => (word === 'grid' ? 'time_grid' : word) as View;

/**
 * A card as it opens where it is narrow, whatever its width: that start in place of the wide one.
 *
 * @param built - What the answers build, in the editor's working form
 * @returns The configuration, or the same where a narrow card opens in nothing of its own
 */
export function asNarrow(built: Record<string, unknown>): Record<string, unknown> {
  const yaml = Profiles.toNested(built);
  const start = narrowStart(yaml).config;
  if (start === yaml) return built;
  const narrow: Record<string, unknown> = { ...start };
  delete narrow[Value.NARROW_KEY];
  return Profiles.toWorking(narrow);
}

/**
 * What a narrow card opens in, as the card reads it.
 *
 * @param built - What the answers build, in the editor's working form
 * @returns The layout, or To-do, and the mode it opens a layout in; undefined where it opens in what
 *   a wide card does
 */
export function narrowOpensIn(
  built: Readonly<Record<string, unknown>>,
): { readonly view: View; readonly mode?: Mode } | undefined {
  const yaml = Profiles.toNested(built);
  const start = narrowStart(yaml).config;
  if (start === yaml) return undefined;
  const view = start.view as View;
  return view === 'todos' ? { view } : { view, mode: layoutModes(start, view).opens };
}

/**
 * The layout a chosen weather entity's forecast goes in where the example draws none: the one the
 * card opens in, or for a year, which draws no forecast, the first other the card can show.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @returns The layout, or undefined where the card shows nothing but a year
 */
export function forecastLayout(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
): Layout | undefined {
  if (answers.layout !== 'year') return answers.layout;
  const yaml = answeredYaml(opening, answers);
  const toolbar = Config.resolveToolbar({
    toolbar: { ...blockOf(yaml, 'toolbar'), show: answers.toolbar },
  });
  const shown = [
    ...(toolbar.show && toolbar.viewSwitcher ? readStarts(yaml, 'none').offered : []),
    narrowStart(yaml).config.view,
  ];
  return LAYOUT_NAMES.find((each) => each !== 'year' && shown.includes(each));
}

/**
 * What is answered once the Narrow Cards fields changed: another layout opens in the mode it opens in
 * anyway until one is chosen too, and the same as a wide card leaves no line but what `narrow:` says
 * beside the two, how narrow.
 *
 * @param answers - The answers so far
 * @param form - The fields as their form holds them
 * @returns The change
 */
export function withNarrow(
  answers: QuickSetupAnswers,
  form: Readonly<Record<string, unknown>>,
): { readonly narrow: QuickSetupAnswers['narrow'] } {
  const rest: Record<string, unknown> = { ...answers.narrow };
  const before = rest.view;
  delete rest.view;
  delete rest.mode;
  const picked = typeof form.view === 'string' && form.view !== Value.SAME_START;
  const view = picked ? yamlWord(form.view as string) : undefined;
  const mode = view === before && form.mode !== Value.SAME_START ? form.mode : undefined;
  const narrow = {
    ...(view !== undefined && { view }),
    ...(view !== undefined && mode !== undefined && { mode }),
    ...rest,
  };
  return { narrow: Object.keys(narrow).length > 0 ? narrow : undefined };
}

/**
 * What a press on a day can be told to do in a story. A story whose card takes a tap of its own keeps
 * it on its days, so that is one of the answers there.
 *
 * @param storyId - The story
 * @returns The answers, in the order the step offers them
 */
export function dayTapsFor(storyId: StoryId): ReadonlyArray<DayTap> {
  return [
    Constants.OPEN_DAY_ACTION,
    Constants.DAY_PANEL_ACTION,
    Constants.ADD_EVENT_ACTION,
    ...(storyTap(storyId) === undefined ? [] : (['card'] as const)),
  ];
}

/**
 * What a tap anywhere on a story's card does, where it does something.
 *
 * @param storyId - The story
 * @returns The action's name, or undefined
 */
export function storyTap(storyId: StoryId): string | undefined {
  const action = actionOf(storyById(storyId).yaml().tap_action);
  return typeof action === 'string' && action !== 'none' ? action : undefined;
}

/** What a press on a day does in a story as its page has it. */
function dayTapOf(storyId: StoryId): DayTap {
  const written = actionOf(storyById(storyId).yaml().day_tap_action);
  return (
    dayTapsFor(storyId).find((each) => each === written) ??
    (storyTap(storyId) === undefined ? Constants.OPEN_DAY_ACTION : 'card')
  );
}

/**
 * A story's answers after the user picks another story, keeping what they told Quick Setup
 * about this card: its title, calendars and weather entity, and what it opens in where it is narrow.
 *
 * @param previous - The answers so far
 * @param storyId - The story now picked
 * @param opening - The configuration as Quick Setup found it
 * @param states - Home Assistant's `hass.states`
 * @returns The answers for the new story
 */
export function answersForStory(
  previous: QuickSetupAnswers | undefined,
  storyId: StoryId,
  opening: Readonly<Record<string, unknown>>,
  states: unknown,
): QuickSetupAnswers {
  const fresh = initialAnswers(opening, storyId, states);
  if (previous === undefined) return fresh;

  const previousStory = initialAnswers(opening, previous.story, states);
  const members = People.withCalendars(previous.members, previous.calendars, previous.removed);
  return {
    ...fresh,
    // A title the user typed stays; one that only came from the previous story follows the story.
    title: previous.title === previousStory.title ? fresh.title : previous.title,
    calendars: previous.calendars,
    members,
    removed: People.removedBy(previous.members, members, previous.removed),
    ...(previous.toldIn !== undefined && { toldIn: previous.toldIn }),
    ...(previous.onlyNamed !== undefined && { onlyNamed: previous.onlyNamed }),
    weather: previous.weather === previousStory.weather ? fresh.weather : previous.weather,
    ...(!Value.deepEqual(previous.narrow, previousStory.narrow) && { narrow: previous.narrow }),
    ...(previous.sources !== undefined && { sources: previous.sources }),
    ...(fresh.shared !== undefined &&
      previous.shared !== undefined && {
        shared: { ...previous.shared, nowNext: fresh.shared.nowNext },
      }),
  };
}

/**
 * The calendars that would take a color from the story.
 *
 * A calendar takes one when none of its blocks in the card as Quick Setup found it carries an
 * `accent_color`; `null` and an empty string count as none. Colors are handed out in order and
 * stop when the story runs out, so the rest keep the color they would have had anyway.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @returns Each calendar given a color, with the color, in order
 */
export function storyColors(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
): Array<{ calendar: string; color: string }> {
  const { palette } = storyById(answers.story);
  // There each profile takes one, whatever it holds (`quick-setup-people.ts`).
  if (hasPeople(answers)) return [];
  const given: Array<{ calendar: string; color: string }> = [];

  for (const calendar of answers.calendars) {
    if (given.length >= palette.length) break;
    if (
      blocksOf(opening, calendar).some((entry) => hasColor(entry) || ownerColored(opening, entry))
    ) {
      continue;
    }
    given.push({ calendar, color: palette[given.length] });
  }

  return given;
}

/** What Quick Setup knows of the card it opened on, beyond the configuration itself. */
export interface QuickSetupOpening {
  /**
   * The calendars whose `show_avatar: false` is the profile upgrade's (`upgradeAvatarCalendars`),
   * keeping the look an older card had, and which nobody changed since.
   */
  readonly upgradeAvatars?: ReadonlySet<string>;
  /** Home Assistant, for the names new profiles take their ids from. */
  readonly hass?: Pick<Types.Hass, 'states'> | null;
}

/**
 * The calendars of a card written before profiles whose `show_avatar: false` the profile upgrade
 * wrote: those listed under its older `entities`. The upgrade drops a `show_avatar` written on an
 * older source (`migrate.ts` › `NEW_KEYS`), so the line on them is always its own. A calendar the
 * card also lists under `profiles:`, where the line may be the user's, is none of them.
 *
 * @param written - The configuration as Home Assistant sent it
 * @returns Their entity ids
 */
export function upgradeAvatarCalendars(
  written: Readonly<Record<string, unknown>>,
): ReadonlySet<string> {
  if (!Array.isArray(written.entities)) return new Set();
  const nested = new Set<string>();
  for (const profile of Array.isArray(written.profiles) ? (written.profiles as unknown[]) : []) {
    if (!Helpers.isConfigBlock(profile) || !Array.isArray(profile.calendars)) continue;
    for (const child of profile.calendars as unknown[]) {
      const entity = Profiles.entityOf(child);
      if (entity !== undefined) nested.add(entity);
    }
  }
  const ids = (written.entities as unknown[])
    .map((entry) => Profiles.entityOf(entry))
    .filter((entity): entity is string => entity !== undefined && !nested.has(entity));
  return new Set(ids);
}

/**
 * The answers once the step about people changed them.
 *
 * @param answers - The answers so far
 * @param members - The people and shared spaces
 * @returns The answers, with the calendars they hold, those taken off, and that somebody said so
 */
export const withPeople = (
  answers: QuickSetupAnswers,
  members: ReadonlyArray<People.Member>,
): QuickSetupAnswers => ({
  ...answers,
  members,
  removed: People.removedBy(answers.members, members, answers.removed),
  toldIn: storyById(answers.story).people,
  calendars: People.calendarsHeld(members),
});

/**
 * Whether the card is built on the people and shared spaces the answers name: in a story that asks for
 * them, and in any other once they were told in one that does.
 *
 * @param answers - What Quick Setup has been told
 * @returns `true` where it is
 */
export const hasPeople = ({ story, toldIn }: QuickSetupAnswers): boolean =>
  storyById(story).people !== undefined || toldIn !== undefined;

/**
 * Who is on the card as the answers stand: in a story that asks for calendars alone, with the calendars
 * chosen there.
 *
 * @param answers - What Quick Setup has been told
 * @returns The people and shared spaces
 */
export const membersNow = ({
  story,
  members,
  calendars,
  removed,
}: QuickSetupAnswers): ReadonlyArray<People.Member> =>
  storyById(story).people === undefined
    ? People.withCalendars(members, calendars, removed)
    : members;

/** The card Quick Setup found, without what the card picker chose for its preview, which is nobody's. */
const withoutPicked = (
  opening: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> =>
  startedWith(opening).length === 0
    ? opening
    : { ...opening, profiles: [], entities: [], [Config.PICKER_CALENDAR_KEY]: undefined };

/**
 * The calendars several members hold, and whether each shows only what names them.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @param hass - Home Assistant
 * @returns The calendars
 */
export const sharedCalendars = (
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  hass?: Pick<Types.Hass, 'states'> | null,
): People.SharedCalendar[] =>
  People.sharedCalendars(
    withoutPicked(opening),
    membersNow(answers),
    answers.onlyNamed ?? {},
    (storyById(answers.story).people ?? answers.toldIn) === 'team',
    hass,
  );

/**
 * The card a story builds on: as Quick Setup found it, or where the answers say who uses it with those
 * people and spaces as its profiles.
 */
function peopled(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  hass?: Pick<Types.Hass, 'states'> | null,
): People.Peopled {
  const { palette } = storyById(answers.story);
  if (!hasPeople(answers)) return { config: opening, ids: new Map(), inherited: [], widened: [] };
  const shared = sharedCalendars(opening, answers, hass);
  return People.withMembers(withoutPicked(opening), membersNow(answers), { palette, shared }, hass);
}

/**
 * Each member's profile, as what is built has it.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @param hass - Home Assistant
 * @returns The profiles, by the member's key
 */
export function memberProfiles(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  hass?: Pick<Types.Hass, 'states'> | null,
): Omit<People.Peopled, 'config' | 'ids'> & {
  readonly config: Record<string, unknown>;
  readonly profiles: Map<number, Types.Profile>;
} {
  const { config, ids, ...placed } = peopled(opening, answers, hass);
  const profiles = new Map<number, Types.Profile>();
  for (const [key, id] of ids) {
    const profile = Profiles.profileOf(config, id);
    if (profile !== undefined) profiles.set(key, profile);
  }
  return { ...placed, config: { ...config }, profiles };
}

/**
 * The people and shared spaces a story that asks for calendars alone leaves on the card: its own
 * profiles, or those told before the example changed, but for one whose calendars were all taken off.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @param built - What the answers build
 * @param hass - Home Assistant
 * @returns Their names, in the card's order
 */
export function peopleKept(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  built: Readonly<Record<string, unknown>>,
  hass?: Pick<Types.Hass, 'states'> | null,
): string[] {
  const before = new Set(Profiles.profilesOf(withoutPicked(opening)).map(({ id }) => id));
  if (hasPeople(answers)) {
    const { profiles } = memberProfiles(opening, answers, hass);
    for (const { key } of answers.members) before.add(profiles.get(key)?.id ?? '');
  }
  return Profiles.profilesOf(built)
    .filter(({ id }) => before.has(id))
    .map((profile) => Profiles.nameOf(profile, built, hass ?? undefined));
}

/**
 * The configuration Quick Setup writes, as the editor would store it.
 *
 * @param opening - The configuration as Quick Setup found it, as the YAML holds it
 * @param answers - What Quick Setup has been told
 * @param found - What Quick Setup knows of the card beyond its configuration
 * @returns The configuration to store
 */
export function buildQuickSetupConfig(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  found: QuickSetupOpening = {},
): Record<string, unknown> {
  if (!hasPeople(answers)) return buildOn(opening, answers, found);
  const { config } = peopled(opening, answers, found.hass);
  const live = new Set(Profiles.profilesOf(config).map(({ id }) => id));
  const gone = new Set<unknown>(
    Profiles.profilesOf(opening)
      .map(({ id }) => id)
      .filter((id) => !live.has(id)),
  );
  return buildOn(
    config,
    {
      ...answers,
      calendars: calendarsOf(config),
      ...(answers.sources && { sources: answers.sources.filter((name) => !gone.has(name)) }),
    },
    found,
  );
}

/** Builds a story on a card whose profiles are who uses it. */
function buildOn(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  found: QuickSetupOpening,
): Record<string, unknown> {
  const weather = answers.weather.trim();
  const yaml = answeredYaml(opening, answers);
  // Asked before the forecasts of a card without weather go.
  const storyWeather = LAYOUT_NAMES.some((layout) => {
    const block = yaml[layout];
    return Helpers.isConfigBlock(block) && Helpers.hasOwn(block, 'weather');
  });
  // A story's weather per layout, only where the card has an entity to draw it from.
  const shell = shellOf(yaml, weather !== '');
  const desired: Record<string, unknown> = {};

  if (opening.type !== undefined) desired.type = structuredClone(opening.type);
  desired.config_version = Config.CURRENT_CONFIG_VERSION;

  const title = answers.title.trim();
  if (title !== '') desired.title = title;

  for (const [key, value] of Object.entries(shell)) {
    if (key === 'title' || Value.VIEW_BLOCK_KEYS.includes(key)) continue;
    if (key === 'weather_entity' || key === 'toolbar') continue;
    if (key === 'event_tap_action' || key === 'day_tap_action') continue;
    desired[key] = value;
  }

  if (weather !== '') desired.weather_entity = weather;

  if (Helpers.isConfigBlock(shell.toolbar) || answers.toolbar) {
    // The story's other toolbar choices stay with "no", as the editor keeps them while the
    // toolbar is hidden, so switching it on later brings back the story's toolbar.
    desired.toolbar = {
      ...(Helpers.isConfigBlock(shell.toolbar) ? shell.toolbar : {}),
      show: answers.toolbar,
    };
  }

  // Events open by default, so it is "no" that has to be written.
  if (!answers.eventDetails) desired.event_tap_action = { action: 'none' };
  // Days open by default, but for a card with a tap of its own, which its days take too.
  const { dayTap } = answers;
  if (
    dayTap !== 'card' &&
    (dayTap !== Constants.OPEN_DAY_ACTION || storyTap(answers.story) !== undefined)
  ) {
    desired.day_tap_action = { action: dayTap };
  }

  Object.assign(desired, keptOptions(opening));
  const keptFullSize = Helpers.isConfigBlock(opening.overlay) ? keptOptions(opening.overlay) : {};
  if (Object.keys(keptFullSize).length > 0) {
    desired.overlay = {
      ...(Helpers.isConfigBlock(desired.overlay) ? desired.overlay : {}),
      ...keptFullSize,
    };
  }

  desired.entities = entitiesFor(opening, answers, found.upgradeAvatars ?? new Set());

  for (const key of Value.VIEW_BLOCK_KEYS) {
    const block = shell[key];
    if (block === undefined) continue;
    desired[key] = block;
  }

  // A story that draws no forecast of its own shows the chosen entity's in the layout it starts
  // in, as choosing an entity on a layout's Weather page does: beside its days, or in Month,
  // which has none, beside its events.
  const forecast = forecastLayout(opening, answers);
  if (weather !== '' && !storyWeather && forecast !== undefined) {
    const start = answers.layout === 'year' ? viewOfLayout(forecast) : shell.view;
    const view = ViewConfig.VIEWS.find((each) => each === start) ?? 'list';
    const key = ViewConfig.OVERRIDE_BLOCK_BY_VIEW[view] as string;
    desired[key] = {
      ...(Helpers.isConfigBlock(desired[key]) ? desired[key] : {}),
      weather: { position: view === 'month' ? 'event' : 'date' },
    };
  }

  // `todo_lists` and `todos` are kept below with the user's keys: their defaults live outside
  // `DEFAULT_CONFIG`, so the card does not own them here.
  for (const [key, value] of Object.entries(opening)) {
    // Year stands in what the story made of it, with the mode it was answered to open in.
    if (key === YEAR_KEY) continue;
    if (key !== 'type' && !ownedByCard(key)) desired[key] = structuredClone(value);
  }
  if (answers.shared !== undefined) {
    const { idleReturn } = answers.shared;
    if (returnsAfter(idleReturn.minutes)) desired.idle_return = structuredClone(idleReturn);
    else delete desired.idle_return;
  }
  // How a story shows to-dos says nothing on a card without a list.
  if (opening.todos === undefined && !hasLists(desired)) delete desired.todos;
  carryTodoChoices(opening, desired, answers.layouts?.includes('todos'));
  nestCalendars(
    opening,
    desired,
    new Set(storyColors(opening, answers).map(({ calendar }) => calendar)),
  );

  const whole = withUnshown(opening, desired, asksLanes(answers) ? [[HELD, ...LANES_SWITCH]] : []);
  const merged = { ...Config.DEFAULT_CONFIG, ...whole } as unknown as Types.Config;
  return Value.toStoredConfig(merged, new Set(Object.keys(whole)), whole);
}

const hasLists = ({ todo_lists: lists }: Readonly<Record<string, unknown>>): boolean =>
  Array.isArray(lists) && lists.length > 0;

/** The view that draws a layout as it starts out: Agenda's is List. */
function viewOfLayout(layout: Layout): Types.EffectiveView {
  const word = pageWord(layout);
  return word === 'agenda' ? 'list' : word;
}

/**
 * The mode Grid opens in.
 *
 * @param built - What the answers build, in the editor's working form
 * @returns `day` or `days`
 */
export const gridOpensIn = (built: Readonly<Record<string, unknown>>): Mode =>
  layoutModes(Profiles.toNested(built), 'time_grid').opens;

/** Keys the card does not own that an answer can change all the same. */
const ASKED_KEYS: ReadonlyArray<string> = [YEAR_KEY, 'idle_return'];

/**
 * The lines a story may replace, on the card and under `overlay:`: those of the card's own options.
 *
 * @param opening - The configuration as Quick Setup found it
 * @returns The lines, each with its group, in the order Stored Settings lists them
 */
function ownedLines(
  opening: Readonly<Record<string, unknown>>,
): Array<{ readonly line: AuditLine; readonly group: AuditGroup }> {
  return auditGroups({
    raw: opening,
    config: { ...Config.DEFAULT_CONFIG, ...opening } as unknown as Types.Config,
    entryKeys: [],
  })
    .filter((group) => REPLACED_GROUPS.has(group.kind))
    .flatMap((group) => group.lines.map((line) => ({ line, group })))
    .filter(({ line: { path } }) => {
      if (path[0] === 'entities') return false;
      if (!ASKED_KEYS.includes(path[0]) && !ownedByCard(path[0])) return false;
      // The card picker's own annotations go without a word.
      return path[0] === HELD || !path[0].startsWith('_');
    });
}

/** Whether a page of the editor shows a line, so a story that sets another look replaces it. */
const isShown = (line: AuditLine): boolean =>
  (line.field !== undefined && line.forMode === undefined) ||
  line.page !== undefined ||
  (line.alsoForFullSize?.field !== undefined && line.alsoForFullSize.mode === undefined);

/** A mode's line for how it scrolls, which no story sets of Month, the layout this is asked of. */
const saysScroll = (path: ReadonlyArray<string>): boolean => path[path.length - 1] === 'scroll';

/**
 * What a story built, with the lines of the card no page shows as they were: those of a mode without
 * a page, those Month's modes have for themselves, and those the editor doesn't know. What a layout
 * opens in and offers is the story's to say, and so is a mode it opens, whose own lines would hide
 * what the story sets there, but for how it scrolls; the review lists each of those that goes
 * ({@link replacements}).
 *
 * @param opening - The configuration as Quick Setup found it
 * @param built - What the story, the answers and the user's keys make
 * @param told - Lines Quick Setup asked about, by their whole path, so the answer stands. The same
 *   line under another block, such as full size's, is one nobody was asked about
 * @returns The configuration, a new object
 */
function withUnshown(
  opening: Readonly<Record<string, unknown>>,
  built: Readonly<Record<string, unknown>>,
  told: ReadonlyArray<ReadonlyArray<string>> = [],
): Record<string, unknown> {
  const starts = (path: ReadonlyArray<string>) => ['mode', 'modes'].includes(path[path.length - 1]);
  const kept = ownedLines(opening)
    .map(({ line }) => line)
    .filter((line) => !isShown(line) && !starts(line.path))
    .filter(({ path }) => !told.some((each) => path.join() === each.join()))
    .filter(({ path }) => valueAt(built, path) === undefined);
  const lay = (lines: ReadonlyArray<AuditLine>) =>
    lines.reduce<Record<string, unknown>>(
      (config, { path, value }) =>
        Routing.writePath(config, path.slice(0, -1), path[path.length - 1], structuredClone(value)),
      { ...built },
    );
  // A line of the mode the story opens would be that page's now, over what the story sets there.
  const read = settled(lay(kept));
  const full = Helpers.isConfigBlock(read.overlay) ? read.overlay : {};
  const others = new Set([
    ...otherLines(read).map(({ path }) => path.join('.')),
    ...otherLines(full, read).map(({ path }) => ['overlay', ...path].join('.')),
  ]);
  const ofOpened = (path: ReadonlyArray<string>) => {
    const [line, opens] =
      path[0] === 'overlay'
        ? [path.slice(1), opensIn('month', full, read)]
        : [path, opensIn('month', read)];
    return monthModeOf(line) === opens && !saysScroll(line);
  };
  // A block among them, a mode's forecast, stands there whole, and its lines are kept one by one.
  const isOther = (path: ReadonlyArray<string>) =>
    path.some((_, at) => others.has(path.slice(0, at + 1).join('.')));
  return withFullSizeYear(
    opening,
    lay(kept.filter(({ path }) => !path.includes(HELD) || (isOther(path) && !ofOpened(path)))),
  );
}

/** Year at full size exactly as it was written: no story sets it and no step asks about it. */
function withFullSizeYear(
  opening: Readonly<Record<string, unknown>>,
  built: Record<string, unknown>,
): Record<string, unknown> {
  const held = valueAt(opening, ['overlay', HELD, YEAR_KEY]);
  return held === undefined
    ? built
    : Routing.writePath(built, ['overlay', HELD], YEAR_KEY, structuredClone(held));
}

/**
 * What a card with to-do lists keeps through a story, which replaces its toolbar: the sidebar
 * button's `toolbar.todos` as written, and whether the switcher offers To-dos. Where To-dos was
 * reachable and the story writes its own layouts, `todos` joins them; where the card had left
 * To-dos out of its switcher, the story's layouts are written without it, so that choice
 * survives a story that writes none (spec §18.7). A card whose `todos.view_in` keeps the view for
 * the full-size card left nothing out of its switcher, so a story writing none stays so. The same
 * holds full size: an `overlay.toolbar.view_switcher_layouts` that left To-dos out keeps it out of
 * the full-size switcher the story writes. A card without lists keeps exactly what it did before.
 * Where the Layouts step was told whether to offer To-do, that answer stands in place of all of it for
 * the card's own switcher.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param desired - The configuration being built, changed in place
 * @param told - Whether the switcher offers To-do, where someone said so
 */
export function carryTodoChoices(
  opening: Readonly<Record<string, unknown>>,
  desired: Record<string, unknown>,
  told?: boolean,
): void {
  const setup = resolveTodoSetup(
    opening,
    Config.mergeConfig(
      Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
      opening as Record<string, unknown>,
    ) as unknown as Types.Config,
  );
  if (setup.kind === 'none') return;
  // A card that keeps the To-dos view for full size offers none by choice: no list to keep.
  const keptOut = !setup.reachable && !viewFullSizeOnly(opening);
  const toolbar: Record<string, unknown> = Helpers.isConfigBlock(desired.toolbar)
    ? { ...desired.toolbar }
    : {};
  const written = Helpers.isConfigBlock(opening.toolbar) ? opening.toolbar.todos : undefined;
  if (written !== undefined) toolbar.todos = structuredClone(written);
  const layouts = toolbar.view_switcher_layouts;
  if (told !== undefined) {
    if (!told) toolbar.view_switcher_layouts = Array.isArray(layouts) ? layouts : [...DRAWN_VIEWS];
    // Offered on the card, the view is no longer full size's alone.
    else if (Helpers.isConfigBlock(desired.todos)) {
      const todos = { ...desired.todos };
      delete todos.view_in;
      if (Object.keys(todos).length > 0) desired.todos = todos;
      else delete desired.todos;
    }
  } else if (Array.isArray(layouts)) {
    if (setup.reachable && !layouts.includes('todos')) {
      toolbar.view_switcher_layouts = [...layouts, 'todos'];
    }
  } else if (keptOut) {
    toolbar.view_switcher_layouts = [...DRAWN_VIEWS];
  }
  if (Object.keys(toolbar).length > 0) desired.toolbar = toolbar;

  // The full-size card's switcher, which a story writes anew with the rest of `overlay:`: one the
  // card wrote without To-dos left it out there (`_overlayTodos`), so the story's layouts, or the
  // full-size default every layout where it writes none, are written without it too. A card that
  // is its to-dos offers them full size whatever the list says.
  const overlay = Helpers.isConfigBlock(opening.overlay) ? opening.overlay : undefined;
  const fullSize =
    overlay && Helpers.isConfigBlock(overlay.toolbar)
      ? overlay.toolbar.view_switcher_layouts
      : undefined;
  if (setup.kind !== 'mixed' || !Array.isArray(fullSize) || fullSize.includes('todos')) return;
  const desiredOverlay = Helpers.isConfigBlock(desired.overlay) ? { ...desired.overlay } : {};
  const fullSizeToolbar = Helpers.isConfigBlock(desiredOverlay.toolbar)
    ? { ...desiredOverlay.toolbar }
    : {};
  const storyLayouts = fullSizeToolbar.view_switcher_layouts;
  fullSizeToolbar.view_switcher_layouts = Array.isArray(storyLayouts)
    ? storyLayouts.filter((layout) => layout !== 'todos')
    : [...DRAWN_VIEWS];
  desired.overlay = { ...desiredOverlay, toolbar: fullSizeToolbar };
}

/**
 * Puts every calendar Quick Setup writes under a profile (backlog item 821), in the editor's
 * working form (`profiles.ts`): a calendar already under one stays there with every block it
 * had; a calendar new to the card gets a profile of its own, after the others, named by Home
 * Assistant, and the story's color goes on that profile, where its chip and lane read it. A
 * story color for a calendar alone in its profile goes on the profile too; one sharing its
 * profile keeps it as its own color, as before. A color the calendar already had stays where it
 * was written. A profile whose calendars were all taken off goes with them only where nothing
 * could still name it: it holds no list, the card holds none, and it has no setting of its own
 * but its color. One that held no calendar before stays.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param desired - The configuration being built, changed in place
 * @param storyColored - The calendars the story gave a color (`storyColors`)
 */
export function nestCalendars(
  opening: Readonly<Record<string, unknown>>,
  desired: Record<string, unknown>,
  storyColored: ReadonlySet<string> = new Set(),
): void {
  const before = Array.isArray(opening.profiles)
    ? (opening.profiles as unknown[]).filter(Helpers.isConfigBlock)
    : [];
  const entries = Array.isArray(desired.entities) ? [...(desired.entities as unknown[])] : [];
  if (before.length === 0 && entries.length === 0) return;
  // The picker's own colors were a preview's; the story's, or Automatic, replace them.
  const picker = startedWith(opening).length > 0;
  const heads = before.map((head) => {
    const copy = { ...head };
    if (picker) delete copy.color;
    return copy;
  });
  const known = new Set(heads.map((head) => head.id));
  const taken = heads.map((head) => String(head.id));
  const fresh = new Map<string, Record<string, unknown>>();
  const lists = Array.isArray(desired.todo_lists) ? (desired.todo_lists as unknown[]) : [];
  const listOwners = new Set(lists.map((item) => Profiles.ownerOf(item)));

  const openingEntries = Array.isArray(opening.entities) ? (opening.entities as unknown[]) : [];
  const keptOwners = new Set(
    entries.map((entry) => Profiles.ownerOf(entry)).filter((id) => id !== undefined),
  );
  // A profile that held this one calendar alone and holds nothing now takes it back, so a
  // calendar Quick Setup writes afresh (the card picker's, or one removed and added again)
  // keeps the profile, and the id, it had.
  const formerOf = (entity: string) =>
    heads.find((head) => {
      const id = String(head.id);
      if (keptOwners.has(id) || listOwners.has(id) || [...fresh.values()].includes(head)) {
        return false;
      }
      const held = openingEntries.filter((item) => Profiles.ownerOf(item) === id);
      return held.length > 0 && held.every((item) => Profiles.entityOf(item) === entity);
    });
  const nested = entries.map((entry) => {
    const block: Record<string, unknown> =
      typeof entry === 'string' ? { entity: entry } : { ...(entry as Record<string, unknown>) };
    const owner = Profiles.ownerOf(block);
    if (owner !== undefined && known.has(owner)) return block;
    const entity = String(block.entity);
    let head = fresh.get(entity);
    if (head === undefined) {
      const former = formerOf(entity);
      if (former !== undefined) {
        fresh.set(entity, former);
        block[Profiles.OWNER] = former.id;
        return block;
      }
      const id = Profiles.mintId(objectIdOf(entity), taken, true);
      taken.push(id);
      head = { id };
      fresh.set(entity, head);
    }
    block[Profiles.OWNER] = head.id;
    return block;
  });

  // A story color for a calendar alone in its profile is the profile's color.
  const byOwner = new Map<string, Record<string, unknown>[]>();
  for (const block of nested) {
    const owner = String(block[Profiles.OWNER]);
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), block]);
  }
  const allHeads = [...heads, ...[...fresh.values()].filter((head) => !heads.includes(head))];
  for (const head of allHeads) {
    const blocks = byOwner.get(String(head.id)) ?? [];
    const entities = new Set(blocks.map((block) => block.entity));
    // A color the profile only has from Automatic (DESIGN A22) gives way to the story's.
    const chosen =
      hasText(head.color) &&
      !(heads.includes(head) && Profiles.hasAutomaticColor(opening, String(head.id)));
    if (entities.size !== 1 || listOwners.has(String(head.id)) || chosen) continue;
    if (!storyColored.has(String([...entities][0]))) continue;
    const colors = new Set(blocks.map((block) => block.accent_color));
    if (colors.size !== 1) continue;
    const [color] = colors;
    if (!hasText(color)) continue;
    head.color = color;
    for (const block of blocks) delete block.accent_color;
  }

  const held = new Set([...byOwner.keys(), ...listOwners]);
  // An emptied profile may still be someone a to-do is assigned to, by its id, wherever the card
  // has lists; and one with a name, a person, an avatar or conditions of its own is someone the
  // card was told about. Either stays, holding nothing, for its Remove on the overview.
  const ownSettings = (head: Record<string, unknown>) =>
    Object.keys(head).some((key) => key !== 'id' && key !== 'color' && !key.startsWith('_'));
  const kept = allHeads.filter((head) => {
    if (held.has(String(head.id))) return true;
    const had = Array.isArray(opening.entities)
      ? (opening.entities as unknown[]).some((item) => Profiles.ownerOf(item) === head.id)
      : false;
    return !had || lists.length > 0 || ownSettings(head);
  });
  // On the picker's card nobody chose an order yet: the profiles follow the calendars as picked.
  if (picker) {
    const first = (head: Record<string, unknown>) => {
      const at = nested.findIndex((block) => block[Profiles.OWNER] === head.id);
      return at < 0 ? nested.length : at;
    };
    kept.sort((a, b) => first(a) - first(b));
  }
  const regrouped = Profiles.regroup({
    config: { profiles: kept, entities: nested, todo_lists: lists },
    keys: nested.map((_, at) => at),
  });
  desired.profiles = kept;
  desired.entities = regrouped.config.entities;
  if (lists.length > 0) desired.todo_lists = regrouped.config.todo_lists;
}

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * The options a story leaves as a block had them (`KEPT_OPTIONS`), each as written.
 *
 * @param block - The card's top level, or its `overlay:` block
 * @returns Those it writes, copied
 */
function keptOptions(block: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(
    KEPT_OPTIONS.filter((key) => block[key] !== undefined).map((key) => [
      key,
      structuredClone(block[key]),
    ]),
  );
}

/**
 * The card's calendars, each with every block it had, and the story's colors.
 *
 * The profile upgrade's `show_avatar: false` stays behind: kept, a story of several profiles would
 * draw initials before every profile's events but that calendar's.
 *
 * @param opening - The configuration as Quick Setup found it
 * @param answers - What Quick Setup has been told
 * @param upgradeAvatars - The calendars whose line is the upgrade's (`QuickSetupOpening`)
 * @returns The `entities` to write
 */
function entitiesFor(
  opening: Readonly<Record<string, unknown>>,
  answers: QuickSetupAnswers,
  upgradeAvatars: ReadonlySet<string>,
): Array<string | Types.EntityConfig> {
  const colors = new Map(
    storyColors(opening, answers).map(({ calendar, color }) => [calendar, color]),
  );
  const entries: Array<string | Types.EntityConfig> = [];
  // The profiles say already what is on the card, and in which order.
  if (hasPeople(answers)) {
    return (Array.isArray(opening.entities) ? (opening.entities as typeof entries) : []).map(
      (entry) => {
        const entity = Synthetic.entityIdOf(entry);
        const isUpgraded = entity !== undefined && upgradeAvatars.has(entity);
        return structuredClone(isUpgraded ? withoutUpgradeAvatar(entry) : entry);
      },
    );
  }

  for (const calendar of answers.calendars) {
    const blocks = blocksOf(opening, calendar).map((block) =>
      upgradeAvatars.has(calendar) ? withoutUpgradeAvatar(block) : block,
    );
    const color = colors.get(calendar);
    for (const block of blocks.length > 0 ? blocks : [calendar]) {
      if (color === undefined) entries.push(structuredClone(block));
      else entries.push({ ...structuredClone(asObject(block)), accent_color: color });
    }
  }

  return entries;
}

/**
 * Every block a calendar has in a configuration, in order.
 *
 * @param config - Configuration as the YAML holds it
 * @param calendar - Calendar entity id
 * @returns Its blocks as written
 */
function blocksOf(
  config: Readonly<Record<string, unknown>>,
  calendar: string,
): Array<string | Types.EntityConfig> {
  if (startedWith(config).includes(calendar)) return [];
  const entries = Array.isArray(config.entities) ? config.entities : [];
  return (entries as Array<string | Types.EntityConfig>).filter(
    (entry) => Synthetic.entityIdOf(entry) === calendar,
  );
}

function asObject(entry: string | Types.EntityConfig): Types.EntityConfig {
  return typeof entry === 'string' ? { entity: entry } : entry;
}

/** An entry without the upgrade's `show_avatar: false`; any other entry as it is. */
function withoutUpgradeAvatar(entry: string | Types.EntityConfig): string | Types.EntityConfig {
  if (typeof entry === 'string' || entry.show_avatar !== false) return entry;
  const rest = { ...entry };
  delete rest.show_avatar;
  return rest;
}

/**
 * Whether the profile an entry is under has a color chosen for it, which its events take: one other
 * than its Automatic color (DESIGN A22), which every profile has and a story may replace.
 */
function ownerColored(
  config: Readonly<Record<string, unknown>>,
  entry: string | Types.EntityConfig,
): boolean {
  const owner = Profiles.ownerOf(entry);
  return (
    owner !== undefined &&
    hasText(Profiles.headOf(config, owner).color) &&
    !Profiles.hasAutomaticColor(config, owner)
  );
}

function hasColor(entry: string | Types.EntityConfig): boolean {
  if (typeof entry === 'string' || entry === null || typeof entry !== 'object') return false;
  const color = (entry as unknown as Record<string, unknown>).accent_color;
  return color !== undefined && color !== null && color !== '';
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function actionOf(value: unknown): unknown {
  return Helpers.isConfigBlock(value) ? value.action : undefined;
}

/**
 * Whether a configuration opens the card full size: a tap or a hold on the card, or the shown
 * toolbar's Open Full Size or a button of its own. The editor's preview opens none of them, so the
 * review says where full size opens (backlog item 438).
 *
 * @param config - Configuration as the YAML holds it
 * @returns `true` where something on the card opens full size
 */
export function opensFullSize(config: Readonly<Record<string, unknown>>): boolean {
  const opens = (action: unknown): boolean =>
    Helpers.isConfigBlock(action) && action.action === Constants.OVERLAY_ACTION;
  if (opens(config.tap_action) || opens(config.hold_action)) return true;
  const toolbar = Config.resolveToolbar(config as Pick<Types.Config, 'toolbar'>);
  return (
    toolbar.show && (toolbar.overlay || toolbar.buttons.some((button) => opens(button.tap_action)))
  );
}

/**
 * The hours Grid draws (`split-review.ts` › `gridBand`), on the card's clock: "7:00 AM" and
 * "10:00 PM", so the review shows which events Grid leaves out (backlog item 438).
 *
 * @param config - Merged configuration
 * @param home - Home Assistant, for its clock
 * @returns The first hour and the end of the last
 */
export function gridHours(
  config: Types.Config,
  home?: Days.Home | null,
): readonly [string, string] {
  const at = (minutes: number): string =>
    Days.formatTime(Zone.at(2000, 0, 1, 0, minutes), config, home);
  const [from, until] = gridBand(config);
  return [at(from), at(until)];
}

/** The Stored Settings groups whose lines Apply can replace. */
const REPLACED_GROUPS: ReadonlySet<AuditGroup['kind']> = new Set([
  'whole',
  'card',
  'agenda',
  'layout',
  'full_size',
  'kept',
]);

/** One setting Apply replaces: the card's line as it was, and what Apply leaves there. */
export interface Replacement {
  readonly line: AuditLine;
  /** Where the line lives: the card's top level or a layout's block. */
  readonly group: AuditGroup;
  /** The value Apply leaves at the line's path; `undefined` where it leaves none. */
  readonly next: unknown;
}

/**
 * The settings Apply replaces on a card that has some: every line of the card's own options, at its
 * top level (whole-card or shared), in a layout's block or in `overlay:`, that the built
 * configuration holds otherwise or not at all, so nothing goes that isn't listed. Calendars keep
 * their own settings, and Home Assistant's lines stay, so neither is listed; the card's type,
 * version and calendar list are no setting.
 *
 * @param opening - The configuration as Quick Setup found it, as the YAML holds it
 * @param built - What Apply writes
 * @returns The replacements, in the order Stored Settings lists them
 */
export function replacements(
  opening: Readonly<Record<string, unknown>>,
  built: Readonly<Record<string, unknown>>,
): Replacement[] {
  return ownedLines(opening)
    .map(({ line, group }) => ({ line, group, next: valueAt(built, line.path) }))
    .filter(({ line, next }) => !Value.equalConfigs({ value: line.value }, { value: next }));
}

/**
 * The value at a path of keys.
 *
 * @param config - Configuration
 * @param path - Keys, outermost first
 * @returns The value, or `undefined`
 */
function valueAt(config: Readonly<Record<string, unknown>>, path: ReadonlyArray<string>): unknown {
  let at: unknown = config;
  for (const key of path) {
    if (!Helpers.isConfigBlock(at)) return undefined;
    at = at[key];
  }
  return at;
}
