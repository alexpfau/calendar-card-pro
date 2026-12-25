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
  CARD_MEMORY_STORAGE_KEY,
  type Choice,
  type Choices,
  type DashboardCard,
  type ReadCard,
  type Recalled,
  type Reference,
  choose,
  forgetChoices,
  knowsDashboard,
  recall,
  settleDashboard,
} from './card-memory';
import { hashText, outlineOf } from './card-pairing';
import { type OldKeys, forgetOld, holdsOld, readOld } from './choice-carry';
import type { DashboardAround } from './dashboard-around';
import { hasOwn, isConfigBlock } from './helpers';
import type { ChoiceMembers, TodoChoice } from './todo-choice';
import { type ChoiceStorage, ONLY_UNASSIGNED, canonicalJson, deviceStorage } from './view-choice';
import {
  type ReadProfile,
  SOURCE_PREFIX,
  profileKey,
  readProfiles,
  sourceKey,
} from '../config/profiles';
import type { TodoKind } from '../config/todo-config';
import type * as Types from '../config/types';
import { LAYOUT_NAMES, viewOf } from '../config/v8/layouts';
import { type Raw, type Starts, kindOf, layoutModes, readStarts } from '../config/v8/resolve';
import { placeOf } from '../config/v8/runtime';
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

/** A setting of `todos:`, for a card with lists, and what a choice about it may be. */
const ofTodos =
  (key: string, applies: (value: unknown) => unknown, fits: (value: unknown) => boolean): Row =>
  ({ kind, todos }, _about, value) =>
    kind === 'none' || !fits(value)
      ? undefined
      : says(`todos.${key}`, applies(todos[key]), todos[key]);

const isText = (value: unknown): value is string => typeof value === 'string';
/** A width as the sidebar's divider leaves it. */
const isWidth = (value: unknown): value is number =>
  typeof value === 'number' && fixedSidebarWidth(value) === value;

/** The profile a key of the filter belongs to: a profile's own, or a list's. */
const holderOf = ({ profiles }: Read, key: string): ReadProfile | undefined =>
  profiles.find(({ profile, lists }) => {
    const unit = profileKey(profile.id);
    return (
      profile.show_in_legend !== false &&
      (key === unit || lists.some(({ entity }) => entity === key))
    );
  });

/** The profiles in the filter that hold a calendar, by id. */
const placesOf = ({ profiles }: Read, entity: string): string[] =>
  profiles
    .filter(
      ({ profile, calendars }) =>
        profile.show_in_legend !== false && calendars.some((one) => one.entity === entity),
    )
    .map(({ profile }) => profile.id);

/**
 * A calendar hidden by itself, apart from its profile: the profiles it is hidden in, and all that
 * held it then. An edit may move it, so both are needed to say where it is hidden afterwards
 * ({@link hiddenPlaces}).
 */
interface HiddenSource {
  readonly in: ReadonlyArray<string>;
  readonly of: ReadonlyArray<string>;
}

const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
const isHiddenSource = (value: unknown): value is HiddenSource =>
  isConfigBlock(value) && isTexts(value.in) && value.in.length > 0 && isTexts(value.of);

/**
 * Where a calendar hidden by itself is hidden now. In doubt it stays hidden: in every profile that
 * did not hold it then, and everywhere once one it was hidden in no longer holds it.
 */
const hiddenPlaces = (hidden: HiddenSource, now: ReadonlyArray<string>): ReadonlyArray<string> =>
  hidden.in.every((id) => now.includes(id))
    ? now.filter((id) => hidden.in.includes(id) || !hidden.of.includes(id))
    : now;

/** The order lists start in, as `todos/config.ts` reads it, which is `todos.js`'s and the editor's. */
const sortOf = (value: unknown) =>
  value === 'alphabetical' || value === 'custom' ? value : 'due_date';

const isLayout = (value: unknown): value is Layout =>
  (LAYOUT_NAMES as ReadonlyArray<unknown>).includes(value);

/**
 * Every choice, and the author's setting it answers to as the configuration has it now; `true` for
 * one that answers to none and still names something here, undefined for one nobody can make here,
 * whether what it names is gone or it never was one.
 */
const TABLE: Readonly<Record<string, Row>> = {
  /** The layout the switcher picked. */
  view: ({ config, starts }, _about, value) =>
    isLayout(value) && starts.offered.includes(value)
      ? says('view', starts.start, config.view)
      : undefined,
  /** Whether To-dos is shown, apart from the layout, which stays for the way back. */
  surface: ({ config, kind, starts }, _about, value) =>
    kind === 'mixed' &&
    (value === 'calendar' || (value === 'todos' && starts.offered.includes('todos')))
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
  /**
   * Hidden or shown, by the filter's key: kept only where it differs from the start. A calendar
   * hidden by itself, `source:` and its id, answers to no setting and stays hidden wherever it goes.
   */
  filter: (card, about, value) => {
    if (about.startsWith(SOURCE_PREFIX)) {
      const places = placesOf(card, about.slice(SOURCE_PREFIX.length));
      return isHiddenSource(value) && places.length > 0 ? true : undefined;
    }
    const holder = value === 'hidden' || value === 'shown' ? holderOf(card, about) : undefined;
    const hidden = holder?.profile.hidden_by_default;
    return holder && says(`${about}.hidden_by_default`, hidden === true, hidden);
  },
  /** The one person shown alone. */
  only: (card, _about, value) =>
    isText(value) && (value === ONLY_UNASSIGNED || holderOf(card, value) !== undefined)
      ? true
      : undefined,
  sidebarOpen: ofTodos(
    'sidebar',
    (value) => (value === 'open' || value === 'closed' ? value : 'auto'),
    (value) => typeof value === 'boolean',
  ),
  sidebarMode: ofTodos(
    'sidebar_mode',
    (value) => (value === 'today' ? value : 'lists'),
    (value) => value === 'today' || value === 'lists',
  ),
  /** The sidebar's width, by the page's path. */
  width: ofTodos('sidebar_width', fixedSidebarWidth, isWidth),
  /** A list's order, by list. */
  listSorts: (card, about, value) =>
    holdsList(card, about)
      ? ofTodos('default_sort', sortOf, isText)(card, about, value)
      : undefined,
  /** The list shown alone: `list:` or `profile:` and an id. */
  sidebarList: (card, _about, value) => namesList(card, value),
  /** The To-dos view's page: a word, or `list:` and an id. */
  destination: (card, _about, value) =>
    isText(value) && value.startsWith('list:')
      ? namesList(card, value)
      : isText(value) && card.kind !== 'none'
        ? true
        : undefined,
  /** The add form's mode. */
  add: ({ kind }, _about, value) =>
    kind !== 'none' && (value === 'event' || value === 'todo') ? true : undefined,
};

const holdsList = ({ profiles }: Read, id: string) =>
  profiles.some(({ lists }) => lists.some(({ entity }) => entity === id));

const namesList = (card: Read, value: unknown): true | undefined => {
  if (!isText(value)) return undefined;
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
  /** Its configuration in v8's shape. */
  readonly config: Raw;
  /** The profiles in its filter that hold a calendar, by id. */
  readonly places: (entity: string) => ReadonlyArray<string>;
  /** What v7 kept its choices under, for a card v7 may have drawn. */
  readonly old?: () => OldKeys;
}

/** What choices are kept under: a hash of the configuration in v8's shape, or as written. */
export const keyOf = (config: unknown): string => hashText(canonicalJson(config));

/**
 * A card as its choices see it.
 *
 * @param config - Its configuration in v8's shape
 * @param old - Works out what v7 kept its choices under, which is asked for once at most
 * @returns The card
 */
export function choosingCard(config: Raw, old?: () => OldKeys): ChoosingCard {
  let read: Read | undefined;
  let keys: OldKeys | undefined;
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
    config,
    places: (entity) => placesOf(card(), entity),
    old: old && (() => (keys ??= old())),
    author(name, { value, against }) {
      const dot = name.indexOf('.');
      const [row, about] = dot < 0 ? [name, ''] : [name.slice(0, dot), name.slice(dot + 1)];
      const says = hasOwn(TABLE, row) ? TABLE[row] : undefined;
      // A choice only a newer version knows stays as it is.
      return says ? says(card(), about, value) : (against ?? true);
    },
  };
}

//-----------------------------------------------------------------------------
// READING AND WRITING
//-----------------------------------------------------------------------------

/**
 * Whether what a device has of a card says anything: that nobody chose, or a choice somebody can
 * make. A record of nothing but nonsense is as good as none.
 */
const saysSomething = ({ author }: ChoosingCard, { known, choices }: Recalled): boolean => {
  const all = Object.entries(choices);
  return known && (all.length === 0 || all.some(([name, choice]) => author(name, choice)));
};

/** What a device's viewers chose on a card. */
export interface Chosen {
  readonly choices: Choices;
  /** Whether it is what v7 kept, which this version has not written down yet (`carryOlder`). */
  readonly older: boolean;
  /** Whether the card was edited since, so that a page still showing it so has nothing to learn. */
  readonly edited: boolean;
}

/**
 * What a device's viewers chose on a card. Where this version has nothing on it, what v7 kept:
 * read, never written, so it shows on a storage with no room and in a card that turns out to be a
 * preview.
 *
 * @param card - The card
 * @param storage - Where choices are kept
 * @returns The choices, or undefined where the storage cannot be read
 */
export function chosenOn(
  card: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): Chosen | undefined {
  const stored = recall(card.key, storage);
  if (!stored || !storage) return undefined;
  const { edited } = stored;
  const recalled =
    stored.known || !drafts.has(storage) ? stored : (recall(card.key, drafting(storage)) ?? stored);
  const older = saysSomething(card, recalled) ? undefined : olderChoices(card, storage);
  return { choices: older ?? recalled.choices, older: older !== undefined, edited };
}

/**
 * What a dashboard was settled to before its cards drew, by the storage it is to be written to: a
 * card may turn out to be a preview, so until then it is this page's alone. It stays where the
 * storage refuses it, so that the page shows what its cards should remember all the same.
 */
const drafts = new WeakMap<ChoiceStorage, { text: string | null; readonly settle: () => void }>();

/** A storage whose card memory is the draft's: read from it, written to it alone. */
const drafting = (storage: ChoiceStorage): ChoiceStorage => ({
  getItem: (name) => {
    const draft = name === CARD_MEMORY_STORAGE_KEY ? drafts.get(storage) : undefined;
    return draft ? draft.text : storage.getItem(name);
  },
  setItem: (_name, text) => void Object.assign(drafts.get(storage) ?? {}, { text }),
  removeItem: () => void Object.assign(drafts.get(storage) ?? {}, { text: null }),
});

/** Writes down what is only drafted, before anything a viewer does is written on top of it. */
const settleDraft = (storage: ChoiceStorage | null): void => {
  if (storage) drafts.get(storage)?.settle();
};

const choicesOf = (card: ChoosingCard, storage: ChoiceStorage | null): Choices =>
  chosenOn(card, storage)?.choices ?? {};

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
 * Remembers what a viewer chose, and with it what v7 kept, which nobody would find again once this
 * version has a record. The card shows the choice whether or not that works.
 *
 * @returns Whether the storage holds it now
 */
function remember(card: ChoosingCard, values: Values, storage: ChoiceStorage | null): boolean {
  settleDraft(storage);
  const { choices = {}, older = false } = chosenOn(card, storage) ?? {};
  const patch = { ...(older && choices), ...asChoices(card, values) };
  const taken = choose(card.key, patch, storage);
  if (taken && older) forgetOlder(card, storage);
  return taken;
}

//-----------------------------------------------------------------------------
// THE LAYOUT
//-----------------------------------------------------------------------------

/**
 * The layout a view stands for on a card, and the mode picked with it: undefined where the layout
 * opens in it. Agenda's alone, since no other layout has modes in views of their own.
 */
function pickOf(config: Raw, view: Types.EffectiveView): { layout: Layout; mode?: Mode } {
  const { layout, mode } = placeOf(config, view);
  const picked = layout === 'agenda' && mode !== layoutModes(config, layout).opens;
  return picked ? { layout, mode } : { layout };
}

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
  view: Types.EffectiveView,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const { config } = card;
  const { layout, mode } = pickOf(config, view);
  const { under } = readStarts(config, kindOf(config));
  return remember(
    card,
    {
      view: layout === under ? undefined : layout,
      ...(layout === 'agenda' && { [`mode.${layout}`]: mode }),
    },
    storage,
  );
}

//-----------------------------------------------------------------------------
// THE FILTER
//-----------------------------------------------------------------------------

const FILTER = 'filter.';
/** A calendar's key in the filter, `sourceKey`, taken apart. */
const SOURCE = new RegExp(`^${SOURCE_PREFIX}([^/]*)/(.*)$`);
const filterNames = (choices: Choices) =>
  Object.keys(choices).filter((name) => name.startsWith(FILTER));

/**
 * The keys the filter hides on a device: those the card starts hidden but for the ones it shows,
 * and the ones it hides.
 *
 * @param card - The card
 * @param choices - Its choices
 * @param start - The keys the card starts hidden
 * @returns The keys
 */
export function chosenHidden(
  { places }: ChoosingCard,
  choices: Choices,
  start: ReadonlyArray<string>,
): string[] {
  const hidden = new Set(start);
  for (const name of filterNames(choices)) {
    const key = name.slice(FILTER.length);
    const { value } = choices[name];
    if (value === 'hidden') hidden.add(key);
    else if (value === 'shown') hidden.delete(key);
    else if (key.startsWith(SOURCE_PREFIX) && isHiddenSource(value)) {
      const entity = key.slice(SOURCE_PREFIX.length);
      for (const id of hiddenPlaces(value, places(entity))) {
        hidden.add(sourceKey(profileKey(id), entity));
      }
    }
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
  { places }: ChoosingCard,
  hidden: Iterable<string>,
  start: ReadonlyArray<string>,
  before: Choices,
): Record<string, unknown> {
  const now = new Set<string>();
  const sources = new Map<string, string[]>();
  for (const key of hidden) {
    const [, id, entity] = SOURCE.exec(key) ?? [];
    if (entity === undefined) now.add(key);
    else sources.set(entity, [...(sources.get(entity) ?? []), id]);
  }
  const then = new Set(start);
  const values: Record<string, unknown> = {};
  for (const name of filterNames(before)) values[name] = undefined;
  for (const key of now) if (!then.has(key)) values[FILTER + key] = 'hidden';
  for (const key of then) if (!now.has(key)) values[FILTER + key] = 'shown';
  for (const [entity, ids] of sources) {
    values[FILTER + SOURCE_PREFIX + entity] = { in: ids, of: places(entity) };
  }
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
  const before = choicesOf(card, storage);
  return remember(card, { ...filterValues(card, hidden, start, before), only }, storage);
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
    Object.entries(found).filter(
      ([key, value]) => hasOwn(members, key) && members[key as keyof TodoChoice]?.(value),
    ),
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
  return remember(card, todoValues(patch, choicesOf(card, storage)), storage);
}

/** The width a device gave the sidebar on a page, or undefined for the card's. */
export function chosenWidth(choices: Choices, path: string | undefined): number | undefined {
  const width = choices[widthName(path)]?.value;
  return isWidth(width) ? width : undefined;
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
 * width on other pages. What v7 kept for it goes too, whether or not the rest works, so it never
 * comes back.
 *
 * @param card - The card
 * @param path - The page
 * @param storage - Where choices are kept
 * @returns Whether the storage holds none of it now
 */
export function resetChoices(
  card: ChoosingCard,
  path: string | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  settleDraft(storage);
  const here = widthName(path);
  const goes = (name: string) => !name.startsWith(widthName('')) || name === here;
  const chosen = chosenOn(card, storage);
  // The other pages' widths stay, so v7's have to be taken over first.
  if (chosen?.older && !Object.keys(chosen.choices).every(goes)) carryOlder(card, storage);
  forgetOlder(card, storage);
  if (forgetChoices(card.key, goes, storage)) return true;
  // A card nobody chose anything on has nothing to forget.
  const left = chosenOn(card, storage);
  return left !== undefined && !Object.keys(left.choices).some(goes);
}

//-----------------------------------------------------------------------------
// WHAT V7 KEPT
//-----------------------------------------------------------------------------

const hasLists = ({ config }: ChoosingCard) => kindOf(config) !== 'none';

/**
 * What v7 kept for a card on this device, as choices made against the author's settings as they
 * are now, since v7 kept no others.
 *
 * @param card - The card
 * @param storage - Where choices are kept
 * @returns The choices, or undefined where v7 kept none
 */
export function olderChoices(
  card: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): Choices | undefined {
  const lists = hasLists(card);
  if (!card.old || !holdsOld(storage, lists)) return undefined;
  const old = readOld(card.old(), storage, lists);
  if (!old) return undefined;
  const { config } = card;
  const { view, only, hidden, hiddenLists, widths, ...todos } = old;
  const start = startsHidden(config);
  const drawn = VIEWS.find((each) => each === view);
  const { under } = readStarts(config, kindOf(config));
  const values: Record<string, unknown> = {
    ...(hidden &&
      filterValues(
        card,
        hidden,
        start.filter((key) => !isTodoListId(key)),
        {},
      )),
    ...(hiddenLists && filterValues(card, hiddenLists, start.filter(isTodoListId), {})),
    ...todoValues(todos, {}),
    only,
  };
  if (drawn) {
    const { layout, mode } = pickOf(config, drawn);
    if (layout !== under) values.view = layout;
    if (mode) values[`mode.${layout}`] = mode;
  }
  for (const [path, width] of widths) values[widthName(path)] = width;
  const choices = Object.entries(asChoices(card, values)).filter(
    (entry): entry is [string, Choice] => entry[1] !== undefined,
  );
  return Object.fromEntries(choices);
}

/** Forgets what v7 kept for a card. */
function forgetOlder(card: ChoosingCard, storage: ChoiceStorage | null): void {
  const lists = hasLists(card);
  if (card.old && holdsOld(storage, lists)) forgetOld(card.old(), storage, lists);
}

/**
 * Writes down what v7 kept for a card where this version has nothing on it, and only then lets go
 * of it there. Once the card has drawn: what it shows is the same either way ({@link chosenOn}).
 *
 * @param card - The card
 * @param storage - Where choices are kept
 * @returns Whether it was written down
 */
export function carryOlder(
  card: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return chosenOn(card, storage)?.older === true && remember(card, {}, storage);
}

//-----------------------------------------------------------------------------
// A DASHBOARD
//-----------------------------------------------------------------------------

/** The states of dashboards this page has settled, and those it has drafted, each once. */
const settled = new WeakSet<object>();
const drafted = new WeakSet<object>();
let changes = 0;

/** How many times settling a dashboard changed what is remembered, since the page was loaded. */
export const timesSettled = (): number => changes;

/** Whether a dashboard in this state is still to be settled by this page. */
export const isUnsettled = ({ cards }: DashboardAround): boolean => !settled.has(cards);

const knowsCard = (key: string, storage: ChoiceStorage | null) =>
  recall(key, storage)?.known === true;

/** Makes a card of a configuration as written. */
type Upgrade = (written: Raw) => ChoosingCard;

/** Each card's configuration brought up to date, which is the slow part, once. */
const upgraded = new WeakMap<object, ChoosingCard & Pick<ReadCard, 'outline'>>();

/** Settles a dashboard on a storage (`card-memory.ts` › `settleDashboard`), v7's records with it. */
function settleOn(
  around: DashboardAround,
  upgrade: Upgrade,
  storage: ChoiceStorage,
  target: ChoiceStorage,
): { readonly changed: boolean; readonly carried: ReadonlyArray<ChoosingCard> } {
  const carried: ChoosingCard[] = [];
  const cards = around.cards.map((written): DashboardCard => ({
    written: keyOf(written),
    read: () => {
      let card = upgraded.get(written);
      if (!card) {
        const made = upgrade(written);
        upgraded.set(written, (card = { ...made, outline: outlineOf(made.config) }));
      }
      // One there is a record of is looked at when it draws, since the record may be nonsense.
      const older = knowsCard(card.key, storage) ? undefined : olderChoices(card, storage);
      if (older) carried.push(card);
      return { ...card, older };
    },
  }));
  return { changed: settleDashboard(around, cards, target), carried };
}

/**
 * Settles the dashboard around a card in this page's memory alone, before the card first draws:
 * where the device has seen the dashboard and not the card, which may then be one that was edited.
 * {@link settleAround} writes it down once the cards have drawn.
 *
 * @param around - The dashboard
 * @param card - The card
 * @param upgrade - Makes a card of a configuration as written
 * @param storage - Where choices are kept
 */
export function draftAround(
  around: DashboardAround,
  { key }: ChoosingCard,
  upgrade: Upgrade,
  storage: ChoiceStorage | null = deviceStorage(),
): void {
  if (!storage || !isUnsettled(around) || drafted.has(around.cards) || around.editing) return;
  if (knowsCard(key, storage) || !knowsDashboard(around.path, storage)) return;
  drafted.add(around.cards);
  drafts.set(storage, {
    text: storage.getItem(CARD_MEMORY_STORAGE_KEY),
    settle: () => void settleAround(around, upgrade, storage),
  });
  if (settleOn(around, upgrade, storage, drafting(storage)).changed) changes += 1;
}

/**
 * Settles the dashboard around a card and writes it down, once for each state of it, with what v7
 * kept for its cards. A look of its own at the storage, not the draft's: another tab may have
 * written since.
 *
 * @param around - The dashboard
 * @param upgrade - Makes a card of a configuration as written
 * @param storage - Where choices are kept
 * @returns Whether anything changed
 */
export function settleAround(
  around: DashboardAround,
  upgrade: Upgrade,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  if (!storage || !isUnsettled(around) || around.editing) return false;
  settled.add(around.cards);
  let refused = false;
  const trying = (write: () => void) => {
    try {
      write();
    } catch (error) {
      refused = true;
      throw error;
    }
  };
  const { changed, carried } = settleOn(around, upgrade, storage, {
    getItem: (name) => storage.getItem(name),
    setItem: (name, text) => trying(() => storage.setItem(name, text)),
    removeItem: (name) => trying(() => storage.removeItem(name)),
  });
  if (!refused) drafts.delete(storage);
  if (!changed) return false;
  for (const card of carried) forgetOlder(card, storage);
  if (!drafted.has(around.cards)) changes += 1;
  return true;
}
