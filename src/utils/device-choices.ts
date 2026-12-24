/**
 * The choices a viewer can make on a card, and the author's setting each one answers to.
 *
 * **One table** ({@link TABLE}) says it for every choice, so an edit of the card drops exactly the
 * choice about what was edited (`card-memory.ts`). A new choice adds a row. A choice is named by its
 * row and, where there are several of a kind, what it is about: `mode.agenda`, `filter.profile:ben`,
 * `width./wall/home`.
 *
 * The table reads the configuration in v8's shape alone, never `hass` and never the element, since
 * it also speaks for the other cards of a dashboard, which this page may not have built.
 *
 * What is here turns the store's choices into what the card works with, and back. Everything read
 * is checked on the way: what a hand or a newer version wrote may be anything.
 */

import {
  type Author,
  type Choice,
  type Choices,
  type DashboardCard,
  type Reference,
  choose,
  forgetChoices,
  knowsCard,
  knowsDashboard,
  readChoices,
  settleDashboard,
} from './card-memory';
import { hashText, outlineOf } from './card-pairing';
import { type OldKeys, forgetOld, holdsOld, readOld } from './choice-carry';
import type { DashboardAround } from './dashboard-around';
import { isConfigBlock } from './helpers';
import type { ChoiceMembers, TodoChoice } from './todo-choice';
import { type ChoiceStorage, ONLY_UNASSIGNED, canonicalJson, deviceStorage } from './view-choice';
import { type ReadProfile, profileKey, readProfiles, sourceKey } from '../config/profiles';
import type { TodoKind } from '../config/todo-config';
import type * as Types from '../config/types';
import { LAYOUT_NAMES, viewOf } from '../config/v8/layouts';
import { type Raw, type Starts, kindOf, layoutModes, readStarts } from '../config/v8/resolve';
import type { Layout, Mode } from '../config/v8/types';
import { VIEWS } from '../config/views';
import { isTodoListId } from '../todos/id';
import { fixedSidebarWidth } from '../todos/sidebar-width';

//-----------------------------------------------------------------------------
// THE TABLE
//-----------------------------------------------------------------------------

/** What the table reads of a card, each worked out once. */
interface Read {
  readonly config: Raw;
  readonly kind: TodoKind;
  readonly starts: Starts;
  readonly profiles: ReadonlyArray<ReadProfile>;
  readonly todos: Raw;
}

type Row = (card: Read, about: string, value: unknown) => Reference | true | undefined;

const block = (value: unknown): Raw => (isConfigBlock(value) ? value : {});

/** A setting that stands in one place: what applies, and whether a line says so. */
const says = (setting: string, value: unknown, line: unknown): Reference => ({
  setting,
  value,
  written: line !== undefined,
});

/** A setting of `todos:`, for a card with lists. */
const ofTodos =
  (key: string, applies: (value: unknown) => unknown): Row =>
  ({ kind, todos }) =>
    kind === 'none' ? undefined : says(`todos.${key}`, applies(todos[key]), todos[key]);

/** The profile a key of the filter belongs to: a profile's own, one of its calendars', or a list's. */
const holderOf = ({ profiles }: Read, key: string): ReadProfile | undefined =>
  profiles.find(({ profile, calendars, lists }) => {
    const unit = profileKey(profile.id);
    return (
      profile.show_in_legend !== false &&
      (key === unit ||
        lists.some(({ entity }) => entity === key) ||
        calendars.some(({ entity }) => sourceKey(unit, entity) === key))
    );
  });

const isLayout = (value: unknown): value is Layout =>
  (LAYOUT_NAMES as ReadonlyArray<unknown>).includes(value);

/**
 * Every choice, and the author's setting it answers to as the configuration has it now; `true` for
 * one that answers to none and still names something here, undefined for one nobody can make here.
 */
const TABLE: Readonly<Record<string, Row>> = {
  /** The layout the switcher picked. */
  view: ({ config, starts }, _about, value) =>
    isLayout(value) && starts.offered.includes(value)
      ? says('view', starts.start, config.view)
      : undefined,
  /** Whether To-dos is shown, apart from the layout, which stays for the way back. */
  surface: ({ config, kind, starts }, _about, value) =>
    kind === 'mixed' && (value === 'calendar' || starts.offered.includes('todos'))
      ? says('view', starts.start, config.view)
      : undefined,
  /** The mode a layout is drawn in, by layout. */
  mode: ({ config }, about, value) => {
    if (!isLayout(about)) return undefined;
    const { opens, offered } = layoutModes(config, about);
    return offered.includes(value as Mode)
      ? says(`${about}.mode`, opens, block(config[about]).mode)
      : undefined;
  },
  /** Hidden or shown, by the filter's key: kept only where it differs from the start. */
  filter: (card, about) => {
    const hidden = holderOf(card, about)?.profile.hidden_by_default;
    return holderOf(card, about) && says(`${about}.hidden_by_default`, hidden === true, hidden);
  },
  /** The one person shown alone. */
  only: (card, _about, value) =>
    typeof value === 'string' && (value === ONLY_UNASSIGNED || holderOf(card, value) !== undefined)
      ? true
      : undefined,
  sidebarOpen: ofTodos('sidebar', (value) =>
    value === 'open' || value === 'closed' ? value : 'auto',
  ),
  sidebarMode: ofTodos('sidebar_mode', (value) => (value === 'today' ? value : 'lists')),
  /** The sidebar's width, by the page's path. */
  width: ofTodos('sidebar_width', fixedSidebarWidth),
  /** A list's order, by list. */
  listSorts: (card, about, value) =>
    holdsList(card, about)
      ? ofTodos('default_sort', (sort) => sort)(card, about, value)
      : undefined,
  /** The list shown alone: `list:` or `profile:` and an id. */
  sidebarList: (card, _about, value) => namesList(card, value),
  /** The To-dos view's page: a word, or `list:` and an id. */
  destination: (card, _about, value) =>
    typeof value === 'string' && value.startsWith('list:')
      ? namesList(card, value)
      : card.kind === 'none'
        ? undefined
        : true,
  /** The add form's mode. */
  add: ({ kind }) => (kind === 'none' ? undefined : true),
};

const holdsList = ({ profiles }: Read, id: string) =>
  profiles.some(({ lists }) => lists.some(({ entity }) => entity === id));

const namesList = (card: Read, value: unknown): true | undefined => {
  if (typeof value !== 'string') return undefined;
  const held = value.startsWith('list:')
    ? holdsList(card, value.slice('list:'.length))
    : card.profiles.some(
        ({ profile, lists }) => profileKey(profile.id) === value && lists.length > 0,
      );
  return held ? true : undefined;
};

/** A card as its choices see it. */
export interface ChoosingCard {
  /** What its choices are kept under. */
  readonly key: string;
  readonly author: Author;
}

/** What choices are kept under: a hash of the configuration in v8's shape, or as written. */
export const keyOf = (config: unknown): string => hashText(canonicalJson(config));

/**
 * A card as its choices see it.
 *
 * @param config - Its configuration in v8's shape
 * @returns The card
 */
export function choosingCard(config: Raw): ChoosingCard {
  let read: Read | undefined;
  const card = (): Read => {
    if (read) return read;
    const kind = kindOf(config);
    const profiles = readProfiles(config.profiles);
    read = {
      config,
      kind,
      starts: readStarts(config, kind),
      profiles,
      todos: block(config.todos),
    };
    return read;
  };
  return {
    key: keyOf(config),
    author(name, { value, against }) {
      const dot = name.indexOf('.');
      const [row, about] = dot < 0 ? [name, ''] : [name.slice(0, dot), name.slice(dot + 1)];
      const says = Object.prototype.hasOwnProperty.call(TABLE, row) ? TABLE[row] : undefined;
      // A choice only a newer version knows stays as it is.
      return says ? says(card(), about, value) : (against ?? true);
    },
  };
}

//-----------------------------------------------------------------------------
// WRITING
//-----------------------------------------------------------------------------

/** Values by choice, undefined for one to forget. */
type Values = Readonly<Record<string, unknown>>;

/** The values as choices, each with what it is made against; one nobody can make is left out. */
function asChoices({ author }: ChoosingCard, values: Values): Record<string, Choice | undefined> {
  return Object.fromEntries(
    Object.entries(values).flatMap(([name, value]): Array<[string, Choice | undefined]> => {
      if (value === undefined) return [[name, undefined]];
      const against = author(name, { value });
      if (against === undefined) return [];
      return [[name, against === true ? { value } : { value, against }]];
    }),
  );
}

/**
 * Remembers what a viewer chose. The card shows it whether or not that works.
 *
 * @returns Whether the storage holds it now
 */
function remember(card: ChoosingCard, values: Values, storage: ChoiceStorage | null): boolean {
  return choose(card.key, asChoices(card, values), storage);
}

//-----------------------------------------------------------------------------
// THE LAYOUT
//-----------------------------------------------------------------------------

/** The layout and mode each of the views drawn today stands for. */
const DRAWN: Readonly<Record<Types.EffectiveView, { layout: Layout; mode?: Mode }>> = {
  list: { layout: 'agenda', mode: 'list' },
  column: { layout: 'agenda', mode: 'day_cards' },
  grid: { layout: 'time_grid' },
  month: { layout: 'month' },
};

/**
 * The view a device's choices come to: the layout it picked, else the card's, in the mode it picked
 * there, else the card's.
 *
 * @param choices - The card's choices
 * @param config - Its configuration in v8's shape
 * @returns The view, or undefined where it picked neither or nothing draws it yet
 */
export function chosenView(choices: Choices, config: Raw): Types.EffectiveView | undefined {
  const picked = choices.view?.value;
  const layout = isLayout(picked) ? picked : readStarts(config, kindOf(config)).under;
  const { opens, offered } = layoutModes(config, layout);
  const mode = choices[`mode.${layout}`]?.value as Mode | undefined;
  if (!isLayout(picked) && mode === undefined) return undefined;
  return viewOf({ layout, mode: mode !== undefined && offered.includes(mode) ? mode : opens });
}

/**
 * Remembers the view a viewer picked: its layout, forgotten where the card opens in it, and its
 * mode, forgotten where the layout opens in it.
 */
export function rememberView(
  card: ChoosingCard,
  config: Raw,
  view: Types.EffectiveView,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const { layout, mode } = DRAWN[view];
  const { under } = readStarts(config, kindOf(config));
  return remember(
    card,
    {
      view: layout === under ? undefined : layout,
      ...(mode && {
        [`mode.${layout}`]: mode === layoutModes(config, layout).opens ? undefined : mode,
      }),
    },
    storage,
  );
}

//-----------------------------------------------------------------------------
// THE FILTER
//-----------------------------------------------------------------------------

const FILTER = 'filter.';
const filterNames = (choices: Choices) =>
  Object.keys(choices).filter((name) => name.startsWith(FILTER));

/**
 * The keys the filter hides on a device: those the card starts hidden but for the ones it shows,
 * and the ones it hides.
 *
 * @param choices - The card's choices
 * @param start - The keys the card starts hidden
 * @returns The keys
 */
export function chosenHidden(choices: Choices, start: ReadonlyArray<string>): string[] {
  const hidden = new Set(start);
  for (const name of filterNames(choices)) {
    const key = name.slice(FILTER.length);
    if (choices[name].value === 'hidden') hidden.add(key);
    else if (choices[name].value === 'shown') hidden.delete(key);
  }
  return [...hidden];
}

/**
 * The keys a card's configuration starts hidden: every profile whose chip starts so, and its lists.
 *
 * @param config - A configuration in v8's shape
 * @returns The filter's keys
 */
export const startsHidden = (config: Raw): string[] =>
  readProfiles(config.profiles)
    .filter(({ profile }) => profile.show_in_legend !== false && profile.hidden_by_default === true)
    .flatMap(({ profile, lists }) => [
      profileKey(profile.id),
      ...lists.map(({ entity }) => entity),
    ]);

/** What of a hidden set differs from the start, as values, everything stored before forgotten. */
function filterValues(
  hidden: Iterable<string>,
  start: ReadonlyArray<string>,
  before: Choices,
): Record<string, unknown> {
  const now = new Set(hidden);
  const then = new Set(start);
  const values: Record<string, unknown> = {};
  for (const name of filterNames(before)) values[name] = undefined;
  for (const key of now) if (!then.has(key)) values[FILTER + key] = 'hidden';
  for (const key of then) if (!now.has(key)) values[FILTER + key] = 'shown';
  return values;
}

/** Remembers what the filter hides, and what Only shows, undefined for everyone. */
export function rememberFilter(
  card: ChoosingCard,
  hidden: Iterable<string>,
  start: ReadonlyArray<string>,
  only: string | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const before = readChoices(card.key, storage);
  return remember(card, { ...filterValues(hidden, start, before), only }, storage);
}

/** What Only shows on a device, or undefined for everyone. */
export function chosenOnly(choices: Choices): string | undefined {
  const only = choices.only?.value;
  return typeof only === 'string' ? only : undefined;
}

//-----------------------------------------------------------------------------
// TO-DOS
//-----------------------------------------------------------------------------

const SORTS = 'listSorts.';
const widthName = (path: string | undefined) => `width.${path ?? ''}`;

/**
 * What a device chose for a card's to-dos, its hidden lists aside, which the filter holds.
 *
 * @param choices - The card's choices
 * @param members - The members to read, and what each may hold
 * @returns The choices found valid
 */
export function chosenTodos(choices: Choices, members: ChoiceMembers): TodoChoice {
  const sorts = Object.entries(choices)
    .filter(([name]) => name.startsWith(SORTS))
    .map(([name, { value }]) => [name.slice(SORTS.length), value] as const)
    .filter(([id, value]) => members.listSorts?.({ [id]: value }));
  const found: Record<string, unknown> = {
    ...(sorts.length > 0 && { listSorts: Object.fromEntries(sorts) }),
  };
  for (const [name, { value }] of Object.entries(choices)) found[name] ??= value;
  return Object.fromEntries(
    Object.entries(found).filter(([key, value]) => members[key as keyof TodoChoice]?.(value)),
  ) as TodoChoice;
}

/** What a to-do patch comes to by name; a member set to undefined is forgotten. */
function todoValues(patch: TodoChoice, before: Choices): Record<string, unknown> {
  const { listSorts, ...values } = patch;
  if (!('listSorts' in patch)) return values;
  const sorts: Record<string, unknown> = {};
  for (const name of Object.keys(before)) if (name.startsWith(SORTS)) sorts[name] = undefined;
  for (const [id, sort] of Object.entries(listSorts ?? {})) sorts[SORTS + id] = sort;
  return { ...values, ...sorts };
}

/** Remembers a viewer's to-do choice, every member it changes together. */
export function rememberTodos(
  card: ChoosingCard,
  patch: TodoChoice,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return remember(card, todoValues(patch, readChoices(card.key, storage)), storage);
}

/** The width a device gave the sidebar on a page, or undefined for the card's. */
export function chosenWidth(choices: Choices, path: string | undefined): number | undefined {
  const width = choices[widthName(path)]?.value;
  return typeof width === 'number' && fixedSidebarWidth(width) === width ? width : undefined;
}

/** Remembers the sidebar's width on a page, or forgets it. */
export function rememberWidth(
  card: ChoosingCard,
  path: string | undefined,
  width: number | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return remember(card, { [widthName(path)]: width }, storage);
}

//-----------------------------------------------------------------------------
// RESET
//-----------------------------------------------------------------------------

/**
 * Forgets what a device chose on a card, as the toolbar's Reset does: everything but the sidebar's
 * width on other pages. What v7 kept for it goes too, so nothing is carried over afterwards.
 *
 * @param card - The card
 * @param path - The page
 * @param old - What v7 kept its choices under
 * @param storage - Where choices are kept
 * @returns Whether the storage holds none of it now
 */
export function resetChoices(
  card: ChoosingCard,
  path: string | undefined,
  old: () => OldKeys,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  if (holdsOld(storage)) forgetOld(old(), storage);
  const here = widthName(path);
  return forgetChoices(
    card.key,
    (name) => !name.startsWith(widthName('')) || name === here,
    storage,
  );
}

//-----------------------------------------------------------------------------
// WHAT V7 KEPT
//-----------------------------------------------------------------------------

/**
 * What v7 kept for a card on this device, as choices made against the author's settings as they
 * are now, since v7 kept no others.
 *
 * @param card - The card
 * @param config - Its configuration in v8's shape
 * @param keys - What v7 kept its choices under
 * @param storage - Where choices are kept
 * @returns The choices, or undefined where v7 kept none
 */
export function olderChoices(
  card: ChoosingCard,
  config: Raw,
  keys: OldKeys,
  storage: ChoiceStorage | null = deviceStorage(),
): Choices | undefined {
  const old = readOld(keys, storage);
  if (!old) return undefined;
  const { view, only, hidden, hiddenLists, widths, ...todos } = old;
  const start = startsHidden(config);
  const drawn = VIEWS.find((each) => each === view);
  const { under } = readStarts(config, kindOf(config));
  const values: Record<string, unknown> = {
    ...(hidden &&
      filterValues(
        hidden,
        start.filter((key) => !isTodoListId(key)),
        {},
      )),
    ...(hiddenLists && filterValues(hiddenLists, start.filter(isTodoListId), {})),
    ...todoValues(todos, {}),
    only,
  };
  if (drawn) {
    const { layout, mode } = DRAWN[drawn];
    if (layout !== under) values.view = layout;
    if (mode && mode !== layoutModes(config, layout).opens) values[`mode.${layout}`] = mode;
  }
  for (const [path, width] of widths) values[widthName(path)] = width;
  const choices = Object.entries(asChoices(card, values)).filter(
    (entry): entry is [string, Choice] => entry[1] !== undefined,
  );
  return Object.fromEntries(choices);
}

//-----------------------------------------------------------------------------
// A DASHBOARD
//-----------------------------------------------------------------------------

/** What a card's configuration as written comes to, as `config/v8/migrate.ts` upgrades it. */
export interface Upgraded {
  readonly config: Raw;
  /** What v7 kept its choices under. */
  readonly old: () => OldKeys;
}

/** Fired on `window` once a dashboard was settled and its cards have to read their choices again. */
export const CHOICES_SETTLED_EVENT = 'calendar-card-pro-choices-settled';

/** The states of dashboards this page has settled, each once, whichever card asked. */
const settled = new WeakSet<object>();
let changes = 0;

/** How many times settling a dashboard changed what is remembered, since the page was loaded. */
export const timesSettled = (): number => changes;

/** Whether a dashboard in this state is still to be settled by this page. */
export const isUnsettled = ({ cards }: DashboardAround): boolean => !settled.has(cards);

/**
 * Whether a dashboard has to be settled before the card first draws: where this device has seen the
 * dashboard and not the card, which may then be one that was edited.
 */
export const isUrgent = (
  { path }: DashboardAround,
  { key }: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean => !knowsCard(key, storage) && knowsDashboard(path, storage);

/**
 * Settles the dashboard around a card, once for each state of it (`card-memory.ts` ›
 * `settleDashboard`), with what v7 kept for its cards, and tells every card on the page where
 * anything changed.
 *
 * @param around - The dashboard
 * @param upgrade - Brings a configuration as written up to date
 * @param storage - Where choices are kept
 * @returns Whether anything changed
 */
export function settleAround(
  around: DashboardAround,
  upgrade: (written: Raw) => Upgraded,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  if (!isUnsettled(around) || around.editing) return false;
  settled.add(around.cards);
  const carried: OldKeys[] = [];
  const holds = holdsOld(storage);
  const cards = around.cards.map((written): DashboardCard => ({
    written: keyOf(written),
    read: () => {
      const { config, old } = upgrade(written);
      const card = { ...choosingCard(config), outline: outlineOf(config) };
      if (!holds) return card;
      const keys = old();
      const older = olderChoices(card, config, keys, storage);
      if (older) carried.push(keys);
      return { ...card, older };
    },
  }));
  if (!settleDashboard(around, cards, storage)) return false;
  for (const keys of carried) forgetOld(keys, storage);
  changes += 1;
  window.dispatchEvent(new CustomEvent(CHOICES_SETTLED_EVENT));
  return true;
}

/**
 * Carries what v7 kept for one card, for the first draw of a card this device has no record of.
 *
 * @returns Whether it carried any
 */
export function carryOlder(
  card: ChoosingCard,
  { config, old }: Upgraded,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  if (!holdsOld(storage) || knowsCard(card.key, storage)) return false;
  const keys = old();
  const older = olderChoices(card, config, keys, storage);
  if (!older || !choose(card.key, older, storage)) return false;
  forgetOld(keys, storage);
  return true;
}
