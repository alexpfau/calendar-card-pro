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
import { type Outline, hashText, idOf, outlineOf, withoutId } from './card-pairing';
import { type OldKeys, forgetOld, holdsOld, readOld } from './choice-carry';
import type { DashboardAround } from './dashboard-around';
import { type NotedCard, forgetNote, forgetNoted, notedCards } from './dashboard-note';
import { hasOwn, isConfigBlock } from './helpers';
import { columnsLimit } from './list-columns';
import type { ChoiceMembers, TodoChoice } from './todo-choice';
import {
  type ChoiceStorage,
  ONLY_UNASSIGNED,
  canonicalJson,
  configFingerprint,
  deviceStorage,
} from './view-choice';
import { DEFAULT_CONFIG, toValidNumber } from '../config/config';
import type { ReturnPart } from '../config/idle-return';
import {
  type ReadProfile,
  SOURCE_PREFIX,
  profileKey,
  profileLane,
  readProfiles,
  sourceKey,
} from '../config/profiles';
import type { TodoKind } from '../config/todo-config';
import type * as Types from '../config/types';
import { LAYOUT_NAMES, viewOf } from '../config/v8/layouts';
import { PICKABLE, modeRow, offeredModes } from '../config/v8/modes';
import { composeFullSize } from '../config/v8/overlay';
import {
  type Raw,
  type Starts,
  kindOf,
  layoutModes,
  narrowStart,
  nearest,
  readStarts,
} from '../config/v8/resolve';
import { WEEKS_SHOWN, placeOf } from '../config/v8/runtime';
import { LANE_MODES, NO_PICKS, type Picks, isPickedColumns, readPicks } from '../config/v8/shown';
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
  /** What the author wrote for the layout it opens in, if anything. */
  readonly opens: unknown;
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

/** What a profile's `lane` says to start in the lane everybody without one of their own shares. */
const OTHERS = 'others';

const isLayout = (value: unknown): value is Layout =>
  (LAYOUT_NAMES as ReadonlyArray<unknown>).includes(value);

/** Where a mode's number is written that isn't a number of days, and what stands for none. */
const COUNT_LINES = {
  weeks: ['count', WEEKS_SHOWN],
  month_columns: ['months', 'auto'],
} as const;

/**
 * Every choice, and the author's setting it answers to as the configuration has it now; `true` for
 * one that answers to none and still names something here, undefined for one nobody can make here,
 * whether what it names is gone or it never was one.
 */
const TABLE = {
  /** The layout the switcher picked. */
  view: ({ opens, starts }, _about, value) =>
    isLayout(value) && starts.offered.includes(value)
      ? says('view', starts.start, opens)
      : undefined,
  /** Whether To-dos is shown, apart from the layout, which stays for the way back. */
  surface: ({ opens, kind, starts }, _about, value) =>
    kind === 'mixed' &&
    (value === 'calendar' || (value === 'todos' && starts.offered.includes('todos')))
      ? says('view', starts.start, opens)
      : undefined,
  /** The mode a layout is drawn in, by layout. */
  mode: ({ config }, about, value) => {
    if (!isLayout(about)) return undefined;
    const { opens, offered } = layoutModes(config, about);
    // A narrow card has Dates beside Year's Planner, whether or not its author offers them.
    const addsDates = about === 'year' && value === 'dates' && offered.includes('planner');
    return addsDates || offered.includes(value as Mode)
      ? says(`${about}.mode`, opens, block(config[about]).mode)
      : undefined;
  },
  /** How many days, weeks or months a mode is drawn with, by mode. */
  count: ({ config }, about, value) => {
    const [mode] = PICKABLE.filter((each) => each === about);
    if (mode === undefined || !readPicks({ counts: { [mode]: value } })) return undefined;
    const { layout } = modeRow(mode);
    if (!offeredModes(config, layout).includes(mode)) return undefined;
    const [key, unwritten] =
      mode === 'weeks' || mode === 'month_columns'
        ? COUNT_LINES[mode]
        : ['days_to_show', DEFAULT_CONFIG.days_to_show];
    const line = nearest(config, { layout, mode }, key)?.value;
    return says(`${layout}.${mode}.${key}`, toValidNumber(line, 1) ?? unwritten, line);
  },
  /**
   * A mode's lanes, on or off, unless the author keeps them. Without a mode it is Grid's switch from
   * when it had one for both of its modes, which holds for each until that one is pressed
   * ({@link lanesOf}).
   */
  lanes: ({ config }, about, value) => {
    const [mode] = LANE_MODES.filter((each) => each === about);
    if (typeof value !== 'boolean' || block(config.time_grid).lanes_switch === false) {
      return undefined;
    }
    if (mode !== undefined) {
      const { layout } = modeRow(mode);
      const line = nearest(config, { layout, mode }, 'lanes')?.value;
      // A pressed day opens over any layout, whether or not Grid offers Day.
      return mode === 'day' || offeredModes(config, layout).includes(mode)
        ? says(`${layout}.${mode}.lanes`, line === true, line)
        : undefined;
    }
    if (about !== '') return undefined;
    const lines = (['day', 'days'] as const).map(
      (mode) => nearest(config, { layout: 'time_grid', mode }, 'lanes')?.value,
    );
    return says(
      'time_grid.lanes',
      lines.map((line) => line === true),
      lines.find((line) => line !== undefined),
    );
  },
  /**
   * Whether a lane is drawn as one of its own, by its key, in every view that draws lanes, or shares
   * the others' (`lane: others` starts it there): kept while a profile still draws in it. Two people
   * who share a lane go together.
   */
  ownLane: ({ config, profiles }, about, value) => {
    if (typeof value !== 'boolean' || block(config.time_grid).lanes_switch === false) {
      return undefined;
    }
    const byId = new Map(profiles.map(({ profile }) => [profile.id, profile]));
    const holder = profiles.find(({ profile }) => profileLane(profile, byId).key === about);
    const starts = holder?.profile.lane === OTHERS;
    return holder && says(`${about}.lane`, starts, starts || undefined);
  },
  /** Whether the lane those share is hidden; it is there from the first one left out. */
  othersLane: ({ config }, _about, value) =>
    value === false && block(config.time_grid).lanes_switch !== false ? true : undefined,
  /**
   * List in Columns, or List (`Picks.columns`), unless the author keeps one column. Any other line is
   * another card.
   */
  columns: ({ config }, _about, value) => {
    const line = nearest(config, { layout: 'agenda', mode: 'list' }, 'columns')?.value;
    const most = columnsLimit(line);
    return !isPickedColumns(value) || most === 1 || !offeredModes(config, 'agenda').includes('list')
      ? undefined
      : says('agenda.list.columns', most === Infinity ? 'auto' : (most ?? 1), line);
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
} satisfies Record<string, Row>;

/**
 * The part of a return to the start (`idle_return.to`) each choice goes back with, or none for what
 * only the toolbar's Reset clears: a width somebody dragged, a list's order and the add form's mode.
 */
const PARTS: Readonly<Record<keyof typeof TABLE, 'view' | 'calendars' | undefined>> = {
  view: 'view',
  surface: 'view',
  mode: 'view',
  count: 'view',
  lanes: 'view',
  ownLane: 'view',
  othersLane: 'view',
  columns: 'view',
  filter: 'calendars',
  only: 'calendars',
  sidebarOpen: 'view',
  sidebarMode: 'view',
  width: undefined,
  listSorts: undefined,
  sidebarList: 'view',
  destination: 'view',
  add: undefined,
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
  /** The dashboard it stands on, while it does and is no preview. */
  around?: DashboardAround;
}

/**
 * Where a choice was made, which says what its setting is. On the card; on a card narrow enough to
 * start as `narrow` says, where the author's start is that one; and in full size, whose layout and
 * modes are its own and are named apart.
 */
const CARD = '';
const NARROW = 'narrow.';
const FULL = 'full.';
type Place = typeof CARD | typeof NARROW | typeof FULL;

const readOf = (config: Raw, opens: unknown = config.view): Read => {
  const kind = kindOf(config);
  return {
    config,
    opens,
    kind,
    starts: readStarts(config, kind),
    profiles: readProfiles(config.profiles),
    todos: block(config.todos),
  };
};

const PLACES: Readonly<Record<Place, (config: Raw) => Read>> = {
  [CARD]: (config) => readOf(config),
  [NARROW]: (config) => readOf(narrowStart(config).config),
  [FULL]: (config) => readOf(composeFullSize(config)),
};

/** Full size of a card that says nothing about it. */
let plainFullSize: Read | undefined;

/** What choices are kept under: a hash of the configuration in v8's shape, but for the card's id. */
export const keyOf = (config: unknown): string => hashText(canonicalJson(withoutId(config)));

/**
 * A card as its choices see it.
 *
 * @param config - Its configuration in v8's shape
 * @param old - Works out what v7 kept its choices under, which is asked for once at most
 * @returns The card
 */
export function choosingCard(config: Raw, old?: () => OldKeys): ChoosingCard {
  const reads = new Map<Place, Read>();
  let keys: OldKeys | undefined;
  const readAt = (place: Place): Read => {
    const known = reads.get(place);
    if (known) return known;
    const read = PLACES[place](config);
    reads.set(place, read);
    return read;
  };
  return {
    key: keyOf(config),
    config,
    places: (entity) => placesOf(readAt(CARD), entity),
    old: old && (() => (keys ??= old())),
    author(name, { value, against }) {
      const place = name.startsWith(FULL)
        ? FULL
        : against?.setting.startsWith(NARROW)
          ? NARROW
          : CARD;
      const own = place === FULL ? name.slice(FULL.length) : name;
      const dot = own.indexOf('.');
      const [row, about] = dot < 0 ? [own, ''] : [own.slice(0, dot), own.slice(dot + 1)];
      const says = hasOwn(TABLE, row) ? (TABLE as Readonly<Record<string, Row>>)[row] : undefined;
      // A choice only a newer version knows stays as it is.
      if (!says) return against ?? true;
      const answer = says(readAt(place), about, value);
      if (typeof answer !== 'object') return answer;
      // Full size is put together with its defaults, so a line there is one that says otherwise.
      const plain =
        place === FULL
          ? says((plainFullSize ??= readOf(composeFullSize({}))), about, value)
          : undefined;
      const written =
        typeof plain === 'object'
          ? canonicalJson(plain.value) !== canonicalJson(answer.value)
          : answer.written;
      return { ...answer, setting: place + answer.setting, written };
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
  const draft = stored.known ? undefined : draftOf(card);
  const recalled = (draft && recall(card.key, drafting(draft))) ?? stored;
  const older = saysSomething(card, recalled) ? undefined : olderChoices(card, storage);
  const choices = older ?? recalled.choices;
  const without = leftOut.get(card);
  const goes = without && goesWith(without);
  return {
    choices: goes
      ? Object.fromEntries(Object.entries(choices).filter(([name]) => !goes(name)))
      : choices,
    older: older !== undefined,
    edited,
  };
}

/**
 * What a dashboard was settled to before its cards drew, by the dashboard. A card may turn out to be
 * a preview, so until then it is this page's alone, and there only for the cards that stand on the
 * dashboard ({@link ChoosingCard.around}): no other card reads it or writes it down. It stays where
 * the storage refuses it, so that the page shows what its cards should remember all the same.
 */
interface Draft {
  readonly storage: ChoiceStorage;
  text: string | null;
  readonly settle: () => void;
}
const drafts = new WeakMap<object, Draft>();

const draftOf = ({ around }: ChoosingCard): Draft | undefined => around && drafts.get(around.cards);

/** Whether a card's dashboard is settled in this page's memory alone, for the cards on it. */
export const isDrafted = (card: ChoosingCard): boolean => draftOf(card) !== undefined;

/** A storage whose card memory is the draft's: read from it, written to it alone. */
const drafting = (draft: Draft): ChoiceStorage => ({
  getItem: (name) => (name === CARD_MEMORY_STORAGE_KEY ? draft.text : draft.storage.getItem(name)),
  setItem: (_name, text) => void (draft.text = text),
  removeItem: () => void (draft.text = null),
});

/**
 * Writes down what is only drafted of the card's own dashboard, before anything a viewer does on the
 * card is written on top of it.
 */
const settleDraft = (card: ChoosingCard): void => draftOf(card)?.settle();

/**
 * Whether this device remembers a choice on any card, v7's included. Until it does there is nothing
 * an edit could lose, so nothing is stored; the first choice brings its dashboard's cards along
 * ({@link remember}).
 */
function remembersAny(storage: ChoiceStorage): boolean {
  try {
    return storage.getItem(CARD_MEMORY_STORAGE_KEY) !== null || holdsOld(storage, true);
  } catch {
    return false;
  }
}

/** Writes down the cards of a dashboard, by the dashboard, for its device's first choice. */
const firstLooks = new WeakMap<object, () => void>();

const choicesOf = (card: ChoosingCard, storage: ChoiceStorage | null): Choices =>
  chosenOn(card, storage)?.choices ?? {};

/** Values by choice, undefined for one to forget. */
type Values = Readonly<Record<string, unknown>>;

/**
 * The values as choices, each with what it is made against; one nobody can make is left out.
 *
 * @param narrow - Whether they are made on a card that starts as `narrow` says
 */
function asChoices(
  { author }: ChoosingCard,
  values: Values,
  narrow = false,
): Record<string, Choice | undefined> {
  const at = narrow ? { against: { setting: NARROW, value: undefined, written: false } } : {};
  return Object.fromEntries(
    Object.entries(values).flatMap(([name, value]): Array<[string, Choice | undefined]> => {
      if (value === undefined) return [[name, undefined]];
      const against = author(name, { value, ...at });
      if (against === undefined) return [];
      return [[name, against === true ? { value } : { value, against }]];
    }),
  );
}

const LANES = 'lanes.';

/** The lanes a device chose, by mode: Grid's switch for both of its modes, but for what each has. */
const lanesOf = (made: Choices): Record<string, unknown> => ({
  ...(made.lanes && { day: made.lanes.value, days: made.lanes.value }),
  ...Object.fromEntries(
    Object.entries(made).flatMap(([name, { value }]) =>
      name.startsWith(LANES) ? [[name.slice(LANES.length), value]] : [],
    ),
  ),
});

/** Values to remember, with Grid's switch for both of its modes made one for each as either is among them. */
const splitLanes = (choices: Choices, values: Values): Values => {
  const place = Object.keys(values).some((name) => name.startsWith(FULL)) ? FULL : CARD;
  const made = madeAt(choices, { full: place === FULL });
  const pressed = ['day', 'days'].some((mode) => place + LANES + mode in values);
  if (!made.lanes || !pressed) return values;
  const { day, days } = lanesOf(made);
  const each = { [`${place}lanes.day`]: day, [`${place}lanes.days`]: days };
  return { ...each, ...values, [`${place}lanes`]: undefined };
};

/**
 * Remembers what a viewer chose, and with it what v7 kept, which nobody would find again once this
 * version has a record. The card shows the choice whether or not that works.
 *
 * @returns Whether the storage holds it now
 */
function remember(
  card: ChoosingCard,
  values: Values,
  storage: ChoiceStorage | null,
  narrow = false,
): boolean {
  // Somebody chooses: the card is no preview, and what it did without must not come back.
  forgetLeftOut(card, storage);
  settleDraft(card);
  const { choices = {}, older = false } = chosenOn(card, storage) ?? {};
  const patch = {
    ...(older && choices),
    ...asChoices(card, splitLanes(choices, values), narrow),
  };
  const { around } = card;
  const first = storage && around && isUnsettled(around) && !remembersAny(storage);
  const taken = choose(card.key, patch, storage);
  if (taken && older) forgetOlder(card, storage);
  // A press back to the author's setting is no choice, and stores nothing either.
  if (taken && first && remembersAny(storage)) firstLooks.get(around.cards)?.();
  return taken;
}

//-----------------------------------------------------------------------------
// THE LAYOUT
//-----------------------------------------------------------------------------

/** Where a layout is chosen, on the card itself where neither is so. */
export interface ChoosingPlace {
  /**
   * In full size, whose layout, modes, numbers and lanes are its own. Who has a lane is not: it says
   * something of the people, and holds wherever lanes are drawn (`SHARED`).
   */
  readonly full?: boolean;
  /** On a card narrow enough to start as `narrow` says. */
  readonly narrow?: boolean;
  /**
   * False where nothing on the card could change a mode, a number or lanes, as without the mode
   * button: a layout then opens as its author has it. What was chosen stays, for the button's return.
   */
  readonly modes?: boolean;
  /** The mode a view is picked as, where it draws two, as the list does Agenda's Summary. */
  readonly mode?: Mode;
}

/** The rows that hold on the card and in its full size alike. */
const SHARED: ReadonlySet<string> = new Set(['ownLane', 'othersLane']);
const isShared = (name: string) => SHARED.has(name.split('.', 1)[0]);

/** The choices made in a place, by their own names. */
const madeAt = (choices: Choices, { full }: ChoosingPlace): Choices =>
  full
    ? Object.fromEntries(
        Object.entries(choices).flatMap(([name, choice]) =>
          name.startsWith(FULL)
            ? [[name.slice(FULL.length), choice]]
            : isShared(name)
              ? [[name, choice]]
              : [],
        ),
      )
    : choices;

const configAt = ({ config }: ChoosingCard, { full }: ChoosingPlace): Raw =>
  full ? composeFullSize(config) : config;

/**
 * The layout a view stands for on a card, and the mode picked with it: undefined where the layout
 * opens in it. Agenda's alone, since no other layout has modes in views of their own.
 *
 * @param mode - The mode it is picked as, where the view draws two
 */
function pickOf(
  config: Raw,
  view: Types.EffectiveView,
  mode: Mode = placeOf(config, view).mode,
): { layout: Layout; mode?: Mode } {
  const { layout } = placeOf(config, view);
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

/** What a device chose about the layouts of a card, or of its full size. */
export interface ChosenLayouts {
  readonly view?: Types.EffectiveView;
  readonly picks: Picks;
}

/**
 * What a device chose about the layouts: the view, and what the menu beside the date did.
 *
 * @param card - The card
 * @param choices - Its choices
 * @param at - Where they were made
 * @returns The choices
 */
export function chosenLayouts(
  card: ChoosingCard,
  choices: Choices,
  at: ChoosingPlace = {},
): ChosenLayouts {
  const all = madeAt(choices, at);
  const made: Choices = at.modes === false ? { ...(all.view && { view: all.view }) } : all;
  const under = (row: string) =>
    Object.fromEntries(
      Object.entries(made).flatMap(([name, { value }]) =>
        name.startsWith(row) ? [[name.slice(row.length), value]] : [],
      ),
    );
  return {
    view: chosenView(made, configAt(card, at)),
    picks:
      readPicks({
        modes: under('mode.'),
        counts: under('count.'),
        lanes: lanesOf(made),
        columns: made.columns?.value,
        who: { own: under('ownLane.'), others: made.othersLane?.value },
      }) ?? NO_PICKS,
  };
}

/** Remembers values about a layout where they were chosen. */
const rememberAt = (
  card: ChoosingCard,
  values: Values,
  { full, narrow }: ChoosingPlace,
  storage: ChoiceStorage | null,
): boolean =>
  remember(
    card,
    full
      ? Object.fromEntries(
          Object.entries(values).map(([name, value]) => [
            isShared(name) ? name : FULL + name,
            value,
          ]),
        )
      : values,
    storage,
    narrow,
  );

/**
 * Remembers the view a viewer picked: its layout, forgotten where the card opens in it, and its
 * mode, forgotten where the layout opens in it. A card with a start of its own where it is narrow
 * has two of them, so there both are kept.
 */
export function rememberView(
  card: ChoosingCard,
  view: Types.EffectiveView,
  at: ChoosingPlace = {},
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const config = configAt(card, at);
  const twoStarts = narrowStart(config).config !== config;
  const place = placeOf(config, view);
  const { layout, mode } = twoStarts
    ? { ...place, mode: at.mode ?? place.mode }
    : pickOf(config, view, at.mode);
  const { under } = readStarts(config, kindOf(config));
  return rememberAt(
    card,
    {
      view: layout === under && !twoStarts ? undefined : layout,
      ...(layout === 'agenda' && at.modes !== false && { [`mode.${layout}`]: mode }),
    },
    at,
    storage,
  );
}

/**
 * Remembers what the menu beside the date changed: a mode, a number, its lanes, who has a lane or
 * List's columns. Agenda's modes are views of their own, which {@link rememberView} keeps.
 *
 * @param card - The card
 * @param was - The picks before the press
 * @param now - The picks after it
 * @param at - Where they are made
 * @param storage - Where choices are kept
 * @returns Whether the storage holds them now
 */
export function rememberPicks(
  card: ChoosingCard,
  was: Picks,
  now: Picks,
  at: ChoosingPlace = {},
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  const named = ({ modes, counts, lanes, columns, who }: Picks): Record<string, unknown> => ({
    ...Object.fromEntries(
      Object.entries(modes ?? {}).flatMap(([layout, mode]) =>
        layout === 'agenda' ? [] : [[`mode.${layout}`, mode]],
      ),
    ),
    ...Object.fromEntries(
      Object.entries(counts ?? {}).map(([mode, count]) => [`count.${mode}`, count]),
    ),
    ...Object.fromEntries(Object.entries(lanes ?? {}).map(([mode, on]) => [LANES + mode, on])),
    columns,
    ...Object.fromEntries(
      Object.entries(who?.own ?? {}).map(([key, own]) => [`ownLane.${key}`, own]),
    ),
    othersLane: who?.others,
  });
  const [before, after] = [named(was), named(now)];
  // Only what this press changed: full size opened on a pressed day has read none of the others.
  const changed = Object.keys({ ...before, ...after }).filter(
    (name) => before[name] !== after[name],
  );
  if (changed.length === 0) return true;
  const values = Object.fromEntries(changed.map((name) => [name, after[name]]));
  return rememberAt(card, values, at, storage);
}

/** The choices that hold in full size however it is opened, on a pressed day as well. */
export const sharedChoices = (choices: Choices): Choices =>
  Object.fromEntries(Object.entries(choices).filter(([name]) => isShared(name)));

/**
 * Forgets what was chosen about full size's layouts, as its own Reset does, and what it shares with
 * the card, which it shows as well.
 */
export function resetFullSize(
  card: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  settleDraft(card);
  const goes = (name: string) => name.startsWith(FULL) || isShared(name);
  if (forgetChoices(card.key, goes, storage)) return true;
  const left = chosenOn(card, storage);
  return left !== undefined && !Object.keys(left.choices).some(goes);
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

/**
 * What of a hidden set differs from the start, as values, everything stored before forgotten.
 *
 * The set names a profile where all its calendars are hidden, however they came to be. A calendar
 * hidden by itself keeps its own row under that name for as long as it is hidden, since the next
 * edit may move it, and a profile hidden through such rows alone gets none.
 *
 * @param before - What was stored
 * @param pressed - The keys whose own chip or row was just pressed to hide them, which say what was
 *   hidden by itself where the set does not
 */
function filterValues(
  { config, places }: ChoosingCard,
  hidden: Iterable<string>,
  start: ReadonlyArray<string>,
  before: Choices,
  pressed: ReadonlyArray<string> = [],
): Record<string, unknown> {
  const now = new Set<string>();
  const sources = new Map<string, Set<string>>();
  const hide = (entity: string, id: string) =>
    sources.set(entity, (sources.get(entity) ?? new Set()).add(id));
  const sourceOf = (key: string) => {
    const [, id, entity] = SOURCE.exec(key) ?? [];
    return entity === undefined ? undefined : { id, entity };
  };
  for (const key of hidden) {
    const source = sourceOf(key);
    if (source) hide(source.entity, source.id);
    else now.add(key);
  }
  const inProfile = (id: string) => now.has(profileKey(id));
  for (const name of filterNames(before)) {
    const { value } = before[name];
    if (!isHiddenSource(value)) continue;
    const entity = name.slice(FILTER.length + SOURCE_PREFIX.length);
    for (const id of hiddenPlaces(value, places(entity))) if (inProfile(id)) hide(entity, id);
  }
  for (const key of pressed) {
    const source = sourceOf(key);
    if (source && inProfile(source.id)) hide(source.entity, source.id);
  }
  const throughSources = new Set(
    readProfiles(config.profiles)
      .filter(
        ({ profile, calendars }) =>
          before[FILTER + profileKey(profile.id)]?.value !== 'hidden' &&
          calendars.length > 0 &&
          calendars.every(({ entity }) => sources.get(entity)?.has(profile.id)),
      )
      .map(({ profile }) => profileKey(profile.id)),
  );
  const then = new Set(start);
  const values: Record<string, unknown> = {};
  for (const name of filterNames(before)) values[name] = undefined;
  for (const key of now) {
    if (!then.has(key) && !throughSources.has(key)) values[FILTER + key] = 'hidden';
  }
  for (const key of then) if (!now.has(key)) values[FILTER + key] = 'shown';
  for (const [entity, ids] of sources) {
    values[FILTER + SOURCE_PREFIX + entity] = { in: [...ids], of: places(entity) };
  }
  return values;
}

/**
 * Remembers what the filter hides, and what Only shows, undefined for everyone.
 *
 * @param pressed - The keys whose own chip or row was just pressed to hide them, if any
 */
export function rememberFilter(
  card: ChoosingCard,
  hidden: Iterable<string>,
  start: ReadonlyArray<string>,
  only: string | undefined,
  storage: ChoiceStorage | null = deviceStorage(),
  pressed: ReadonlyArray<string> = [],
): boolean {
  settleDraft(card);
  const before = choicesOf(card, storage);
  return remember(card, { ...filterValues(card, hidden, start, before, pressed), only }, storage);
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
  { narrow }: ChoosingPlace = {},
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  return remember(card, todoValues(patch, choicesOf(card, storage)), storage, narrow);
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
  settleDraft(card);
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
// A RETURN TO THE START
//-----------------------------------------------------------------------------

/** Whether a choice goes back with one of the parts; full size's own go with `view`, all of them. */
const goesWith =
  (parts: ReadonlySet<ReturnPart>) =>
  (name: string): boolean => {
    if (name.startsWith(FULL)) return parts.has('view');
    const row = name.split('.', 1)[0];
    const part = hasOwn(PARTS, row) ? PARTS[row as keyof typeof PARTS] : undefined;
    return part !== undefined && parts.has(part);
  };

/**
 * The parts a card on this page does without, before they may be forgotten ({@link leaveOut}). By
 * the card itself: a preview of it is another one, and may do without what the first one shows.
 */
const leftOut = new WeakMap<ChoosingCard, ReadonlySet<ReturnPart>>();

/**
 * Has a card do without its choices, without a word to the storage: a card a reload brings back to
 * its start draws so at once, while only a moment later does it find itself on a dashboard, or turns
 * out to be a preview, which must forget nothing. {@link forgetLeftOut} does then, or the next choice.
 *
 * @param card - The card
 * @param parts - What starts over
 */
export function leaveOut(card: ChoosingCard, parts: ReadonlySet<ReturnPart>): void {
  leftOut.set(card, parts);
}

/** Whether a card does without choices that are still to be forgotten. */
export const leavesOut = (card: ChoosingCard): boolean => leftOut.has(card);

/**
 * Forgets what a card did without until now, if it did.
 *
 * @param card - The card
 * @param storage - Where choices are kept
 */
export function forgetLeftOut(
  card: ChoosingCard,
  storage: ChoiceStorage | null = deviceStorage(),
): void {
  const parts = leftOut.get(card);
  if (parts) returnChoices(card, parts, storage);
}

/**
 * Forgets what a device chose on a card as far as it goes back with some parts, and nothing else.
 *
 * @param card - The card
 * @param parts - What starts over
 * @param storage - Where choices are kept
 * @returns Whether the storage holds none of it now
 */
export function returnChoices(
  card: ChoosingCard,
  parts: ReadonlySet<ReturnPart>,
  storage: ChoiceStorage | null = deviceStorage(),
): boolean {
  leftOut.delete(card);
  const goes = goesWith(parts);
  const chosen = chosenOn(card, storage);
  if (!chosen || !Object.keys(chosen.choices).some(goes)) return true;
  settleDraft(card);
  // What v7 kept is one record, of which the rest stays.
  if (chosen.older) carryOlder(card, storage);
  forgetChoices(card.key, goes, storage);
  return !Object.keys(chosenOn(card, storage)?.choices ?? {}).some(goes);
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
/** Those this device has nothing to draft from, which one card finds out for all of them. */
const strange = new WeakSet<object>();
/** Those whose device remembers nothing, after v7.3's note was let go. */
const tidied = new WeakSet<object>();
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

/**
 * What v7.3 noted of a dashboard this version has not seen, or undefined. Without a choice of v7's
 * left on the device, there is nothing it could help find.
 */
const notedOf = (
  { path, cards }: DashboardAround,
  storage: ChoiceStorage,
): ReadonlyArray<NotedCard> | undefined =>
  knowsDashboard(path, storage) || !holdsOld(storage, true)
    ? undefined
    : notedCards(path, cards[0]?.type, storage);

/** The cards v7.3 noted, by the fingerprint v7 kept each one's choices under. */
interface LeftCard extends ChoosingCard {
  readonly outline: Outline;
  readonly choices?: Choices;
}

/**
 * The cards of a dashboard as v7.3 noted them, with what v7 kept for each. The note leaves out what
 * an action carries, so two cards may read the same there; each stays a card of its own, by v7's
 * fingerprint. A card nobody edited since stands for itself.
 */
function leftBy(
  around: DashboardAround,
  upgrade: Upgrade,
  storage: ChoiceStorage,
): ReadonlyArray<LeftCard> | undefined {
  const noted = notedOf(around, storage);
  if (!noted) return undefined;
  try {
    const unedited = new Map(around.cards.map((one) => [configFingerprint(one), one]));
    return noted.map((note) => {
      const same = unedited.get(note.key) ?? (note.was && unedited.get(note.was[0]));
      if (same) return outlined(same, upgrade);
      // An id there is a fingerprint of one, which no card has.
      const made = upgrade(withoutId(note.config) as Raw);
      const [written, successors] = note.was ?? [note.key, {}];
      const card: ChoosingCard = {
        ...made,
        key: `v7:${note.key}`,
        old: () => ({ profiles: note.key, written, successors }),
      };
      const choices = olderChoices(card, storage);
      return { ...card, outline: outlineOf(made.config), choices };
    });
  } catch {
    // A note nobody could read helps nobody.
    return undefined;
  }
}

/** A card's upgraded configuration with its outline, worked out once. */
function outlined(written: Raw, upgrade: Upgrade): ChoosingCard & Pick<ReadCard, 'outline'> {
  let card = upgraded.get(written);
  if (!card) {
    const made = upgrade(written);
    upgraded.set(written, (card = { ...made, outline: outlineOf(made.config) }));
  }
  return card;
}

/**
 * Settles a dashboard on a storage (`card-memory.ts` › `settleDashboard`), v7's records with it, in
 * one write. One this version has not seen starts from how v7.3 noted it, if it did.
 *
 * @returns Whether anything changed, and v7's records that are stored in their new place by now
 */
function settleOn(
  around: DashboardAround,
  upgrade: Upgrade,
  storage: ChoiceStorage,
  target: ChoiceStorage,
): { readonly changed: boolean; readonly carried: ReadonlyArray<ChoosingCard> } {
  const read: ChoosingCard[] = [];
  const cards = around.cards.map((written): DashboardCard => ({
    // With its id, so a card that takes one is read again and its place holds it.
    written: hashText(canonicalJson(written)),
    id: idOf(written),
    read: () => {
      const card = outlined(written, upgrade);
      // One there is a record of is looked at when it draws, since the record may be nonsense.
      const older = knowsCard(card.key, storage) ? undefined : olderChoices(card, storage);
      if (older) read.push(card);
      return { ...card, older };
    },
  }));
  const left = leftBy(around, upgrade, storage);
  const found: ChoosingCard[] = [];
  const changed = settleDashboard(
    around,
    cards,
    target,
    undefined,
    left && {
      cards: left,
      found: (was, key) => {
        const card = left.find((one) => one.key === was);
        if (card?.choices && knowsCard(key, target)) found.push(card);
      },
    },
  );
  // A storage that took nothing holds none, and one with too many cards may have left some out.
  return { changed, carried: [...read.filter(({ key }) => knowsCard(key, target)), ...found] };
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
  card: ChoosingCard,
  upgrade: Upgrade,
  storage: ChoiceStorage | null = deviceStorage(),
): void {
  if (!storage || around.editing) return;
  card.around = around;
  firstLooks.set(around.cards, () => {
    if (!isUnsettled(around)) return;
    settled.add(around.cards);
    // Nothing was kept for any of its cards, so none has to read its choices again.
    settleOn(around, upgrade, storage, storage);
  });
  if (!isUnsettled(around) || drafted.has(around.cards) || strange.has(around.cards)) return;
  if (knowsCard(card.key, storage)) return;
  if (!knowsDashboard(around.path, storage) && !notedOf(around, storage)) {
    strange.add(around.cards);
    return;
  }
  drafted.add(around.cards);
  const draft: Draft = {
    storage,
    text: storage.getItem(CARD_MEMORY_STORAGE_KEY),
    settle: () => void settleAround(around, upgrade, storage),
  };
  drafts.set(around.cards, draft);
  if (settleOn(around, upgrade, storage, drafting(draft)).changed) changes += 1;
}

/**
 * Settles the dashboard around a card and writes it down, once for each state of it, with what v7
 * kept for its cards. Not on a device that remembers no choice yet ({@link remembersAny}). A look
 * of its own at the storage, not the draft's: another tab may have written since. v7.3's note goes as
 * soon as it has served, or can't.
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
  if (!remembersAny(storage)) {
    if (!tidied.has(around.cards)) forgetNote(storage);
    tidied.add(around.cards);
    return false;
  }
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
  if (!refused) {
    drafts.delete(around.cards);
    if (knowsDashboard(around.path, storage)) {
      forgetNoted(around.path, around.cards[0]?.type, storage);
    }
  }
  for (const card of changed ? carried : []) forgetOlder(card, storage);
  if (!holdsOld(storage, true)) forgetNote(storage);
  if (!changed) return false;
  if (!drafted.has(around.cards)) changes += 1;
  return true;
}
