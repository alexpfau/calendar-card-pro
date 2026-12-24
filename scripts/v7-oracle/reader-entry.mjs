/**
 * The entry of the frozen v7.3 reader (`freeze.mjs`): what the card's `setConfig` runs over a
 * configuration, in its order, and everything the card then reads off the result, in one answer
 * with no element and no DOM.
 *
 * `v7:` names a module of the commit being frozen, never this tree's. The order below is a copy of
 * `CalendarCardPro.setConfig`, which `freeze.mjs` holds it to: for every card of the corpus it
 * compares what this builds with what that commit's own card builds, on the dashboard and full
 * size, and refuses to write a fixture where they part.
 *
 * Edit this file only together with a new freeze; `tests/v7-oracle.test.ts` fails otherwise.
 */
import * as Config from 'v7:config/config';
import * as Constants from 'v7:config/constants';
import * as DayLine from 'v7:config/day-line';
import * as Migrate from 'v7:config/migrate';
import * as Overlay from 'v7:config/overlay';
import * as Profiles from 'v7:config/profiles';
import * as TodoConfig from 'v7:config/todo-config';
import * as View from 'v7:config/view';
import { VIEWS } from 'v7:config/views';
import { dayActionKind } from 'v7:interaction/day-actions';
import { eventActionKind } from 'v7:interaction/event-action-kind';
import { isConfigBlock } from 'v7:utils/helpers';
import { monthRowsConfig } from 'v7:utils/month-day';
import * as StartDate from 'v7:utils/start-date';
import * as TodoChoice from 'v7:utils/todo-choice';
import * as ViewChoice from 'v7:utils/view-choice';

/** The four layouts, by the names every answer here uses. */
export const LAYOUTS = VIEWS;

const has = (block, key) => Object.prototype.hasOwnProperty.call(block, key);

/** Keys of the merged configuration that are answered for in a place of their own, or drawn never. */
const ANSWERED_ELSEWHERE = new Set([
  ...VIEWS.map((view) => View.VIEW_BLOCKS[view].blockKey),
  'config_version',
  'view',
  'overlay',
  'entities',
  'profiles',
  '_profiles',
  'identities',
  'todo_lists',
  'todos',
  'toolbar',
  'weather',
  'weather_entity',
  Config.PICKER_CALENDAR_KEY,
  ...Object.keys(Config.DEPRECATED_CONFIG_MAP),
]);

/** A layout's options: those its block may override, those only it has, and those it keeps fixed. */
export const OPTIONS = Object.fromEntries(
  VIEWS.map((view) => {
    const { overrideKeys, onlyKeys, pinned } = View.VIEW_BLOCKS[view];
    const keys = [...overrideKeys, ...onlyKeys, ...Object.keys(pinned ?? {})];
    // Each has a line of its own in an answer: `weather`, and Month's `start` and `weeks`.
    return [view, [...new Set(keys)].filter((key) => !['weather', 'start', 'weeks'].includes(key))];
  }),
);

/** The options a day under Month's narrow weeks reads: Month's, without what only its weeks have. */
const DAY_LIST_OPTIONS = OPTIONS.month.filter(
  (option) => !View.VIEW_BLOCKS.month.onlyKeys.includes(option),
);

/** The card's own defaults, which `generated.mjs` takes values from. */
export const DEFAULTS = Config.DEFAULT_CONFIG;

/** A number as every numeric option reads one: a numeric text counts, `true` and a blank don't. */
export const validNumber = Config.toValidNumber;

/** The options whose default in a layout is its own, with that default. */
export const LAYOUT_DEFAULTS = Object.fromEntries(
  VIEWS.map((view) => [view, { ...View.VIEW_BLOCKS[view].defaultOverrides }]),
);

/**
 * `setConfig` up to the configuration it draws with.
 *
 * @param config - The configuration as written
 * @param frame - The overlay's frame, for the card opened full size
 * @param search - The page URL's query, which `start_date: url` reads
 * @returns The configuration, its to-do setup and the profile shape it was read from
 */
export function configure(config, frame, search = '') {
  const read = Config.readProfileConfig(config);
  const raw = read.config;
  const merged = Config.mergeConfig(Config.DEFAULT_CONFIG, raw);
  if (StartDate.isUrlAnchored(merged.start_date)) {
    merged.start_date = StartDate.resolveUrlStartDate(merged.start_date, search).startDate;
  }
  merged.entities = Config.normalizeEntities(merged.entities);
  Config.applyProfiles(merged, read.profiles);
  const todos = TodoConfig.resolveTodoSetup(raw, merged, frame);
  if (frame?.todos && !VIEWS.includes(merged.view)) merged.view = 'grid';
  if (todos.kind !== 'none' && merged.view === 'todos') merged.view = todos.returnLayout;
  Config.normalizeNumericOptions(merged);
  Object.assign(merged, DayLine.rootDefaults(raw, merged, todos));
  if (todos.kind === 'mixed' && todos.onCalendarDays) {
    merged._todoDays = {
      dayLine: {
        list: DayLine.drawsDayLine(raw, 'list', todos),
        column: DayLine.drawsDayLine(raw, 'column', todos),
      },
      scale: frame?.todos?.lists
        ? TodoConfig.calendarDayScale(frame.todos.lists, merged.entities, true)
        : TodoConfig.calendarDayScale(merged.todo_lists, merged.entities),
    };
  }
  Config.normalizeLengthOptions(merged);
  View.validateView(merged);
  return { merged, todos, raw, migration: read.migration };
}

/**
 * The card opened full size, as `_openOverlay` hands it over before `todos.js` is there: its
 * configuration as written, and its frame.
 *
 * @param card - The card, from {@link configure}
 * @returns Both
 */
export function fullSize({ merged, todos, raw }) {
  const config = Overlay.overlayConfig(raw);
  if (todos.kind === 'none') return { config, frame: { hidden: [] } };
  const own = isConfigBlock(raw.overlay) && isConfigBlock(raw.overlay.toolbar);
  const written = own ? raw.overlay.toolbar.view_switcher_layouts : undefined;
  const authored = Array.isArray(written) ? written : undefined;
  if ('todos' in raw) config.todos = raw.todos;
  else delete config.todos;
  const reachable =
    todos.kind === 'todo-only' ||
    (authored ? authored.includes('todos') : TodoConfig.fullSizeReachable(merged, todos));
  const setup = { ...todos, startsOnTodos: false, rawSwitcher: authored, reachable };
  return { config, frame: { hidden: [], todos: { setup, surface: 'calendar', hiddenLists: [] } } };
}

/** What a layout draws the forecast with, or `none`. */
function drawnWeather(merged, view) {
  const weather = View.drawnViewWeather(merged, view);
  if (!weather?.entity) return 'none';
  // A blank position in the block written before version 6 means beside the date.
  const position = weather.position || 'date';
  return position === 'none' ? 'none' : { ...weather, position };
}

/** Every option of one layout, as it draws. */
function layoutOptions(merged, raw, todos, view) {
  const effective = View.resolveEffectiveConfig(merged, view);
  const only = {
    column: View.resolveColumnOption,
    grid: View.resolveTimeGridOption,
    month: View.resolveMonthOption,
  }[view];
  const options = {};
  for (const key of OPTIONS[view]) {
    options[key] = View.VIEW_BLOCKS[view].onlyKeys.includes(key)
      ? only(merged, key)
      : effective[key];
  }
  if (view === 'month') {
    const narrow = View.resolveCardSize(merged, 'month', 'narrow');
    options.narrow_card_height = narrow.height;
    options.narrow_card_max_height = narrow.max;
  }
  if (view === 'list') {
    const compact = View.resolveCompactCardSize(merged);
    options.compact_card_height = compact.height;
    options.compact_card_max_height = compact.max;
  }
  if (view === 'list' || view === 'column') {
    // `day_line` as this layout draws it, on a card with lists, and what List anchors by it.
    options['day line drawn'] = DayLine.drawsDayLine(raw, view, todos);
    options['today indicator anchored'] =
      options['day line drawn'] &&
      DayLine.withDayLine(merged, raw, view)._dayLine.anchorToday === true;
  }
  return options;
}

/**
 * One surface's answers.
 *
 * @param configured - From {@link configure}
 * @returns The answers, as `README.md` lists them
 */
export function surface({ merged, todos, raw }) {
  const toolbar = Config.resolveToolbar(merged);
  const { switcherViews, ...controls } = toolbar;
  // A card without lists reads no `todos:` block, whatever it says.
  const todoSettings =
    todos.kind !== 'none' && isConfigBlock(merged.todos) ? { ...merged.todos } : {};
  // Where To-dos is offered is what `offers` says.
  delete todoSettings.view_in;
  const startsOnTodos = todos.kind === 'todo-only' || todos.startsOnTodos;
  const options = Object.fromEntries(
    VIEWS.map((view) => [view, layoutOptions(merged, raw, todos, view)]),
  );
  // A day under the narrow weeks, each part of a row on one line: Month's options as it draws them.
  const weather = Object.fromEntries(VIEWS.map((view) => [view, drawnWeather(merged, view)]));
  const month = View.resolveEffectiveConfig(merged, 'month');
  const dayList = monthRowsConfig(
    weather.month === 'none' ? month : { ...month, weather: weather.month },
    true,
  );
  options.dayList = Object.fromEntries(DAY_LIST_OPTIONS.map((option) => [option, dayList[option]]));
  return {
    kind: todos.kind,
    start: startsOnTodos ? 'todos' : merged.view,
    back: merged.view,
    offers: [
      ...VIEWS.filter((view) => view === merged.view || switcherViews.includes(view)),
      ...(todos.kind !== 'none' && todos.reachable ? ['todos'] : []),
    ],
    switcher: [...Config.switcherEntries(merged, todos)],
    month: {
      start: View.resolveMonthOption(merged, 'start'),
      // Read only while the month starts at a week.
      weeks: View.monthStartsAtWeek(merged) ? View.monthWeekRows(merged) : null,
      // What it would read then, which a count written without `start: week` waits as.
      count: View.resolveMonthOption(merged, 'weeks'),
    },
    options,
    weather: { ...weather, dayList: weather.month === 'none' ? 'none' : dayList.weather },
    card: Object.fromEntries(
      Object.entries(merged).filter(
        ([key]) => !ANSWERED_ELSEWHERE.has(key) && !VIEWS.some((v) => OPTIONS[v].includes(key)),
      ),
    ),
    toolbar: controls,
    sidebar: {
      opens: todos.sidebar,
      mode: todos.sidebarMode,
      width: todos.sidebarWidth,
      listsOnDays: todos.onCalendarDays,
    },
    // The to-do surfaces take these from the lines for the whole card, whatever a layout says.
    todoText:
      todos.kind === 'none'
        ? {}
        : { event_font_size: merged.event_font_size, time_font_size: merged.time_font_size },
    sources: {
      profiles: merged._profiles?.profiles,
      entities: merged.entities,
      todo_lists: merged.todo_lists,
      todos: todoSettings,
    },
  };
}

/**
 * Whether anything on the card opens it full size: its tap or its hold, a button of its own, the
 * toolbar's, or an event's or a day's action where the commit frozen lets one, which is why its own
 * functions are asked.
 */
function opensFullSize({ merged, raw }) {
  const toolbar = Config.resolveToolbar(merged);
  const actions = [
    raw.tap_action,
    raw.hold_action,
    ...(toolbar.show ? toolbar.buttons.map((button) => button.tap_action) : []),
  ];
  const { OVERLAY_ACTION } = Constants;
  return (
    (toolbar.show && toolbar.overlay) ||
    actions.some((action) => isConfigBlock(action) && action.action === OVERLAY_ACTION) ||
    dayActionKind(raw.day_tap_action) === OVERLAY_ACTION ||
    [raw.event_tap_action, raw.event_hold_action].some(
      (action) => eventActionKind(action) === OVERLAY_ACTION,
    )
  );
}

/**
 * Everything v7.3 answers for a card, on the dashboard and full size.
 *
 * @param raw - The configuration, exactly as Home Assistant hands it over
 * @param at - `search`, the page URL's query
 * @returns The answer; `{ newer: true }` for a card that needs a newer version
 */
export function read(raw, { search = '' } = {}) {
  if (Migrate.shapeOf(raw) === 'future') return { newer: true };
  const card = configure(raw, undefined, search);
  const { config, frame } = fullSize(card);
  // The full-size card is a card: it asks for a newer version by itself.
  const newer = Migrate.shapeOf(config) === 'future';
  return {
    card: surface(card),
    full: newer ? { newer: true } : surface(configure(config, frame, search)),
    size: Overlay.overlaySize(card.raw),
    opensFullSize: opensFullSize(card),
  };
}

/** v7.3's own step into profiles, whose output keys what devices remember. */
export const migrate = (raw) => Migrate.migrate(raw);

/** The key a device's choices are kept under. */
export const fingerprint = (config) => ViewChoice.configFingerprint(config);

/**
 * What a layout's value of an option comes from, for naming why another reader differs.
 *
 * @param raw - The configuration as written
 * @param where - `card` or `full`
 * @param view - The layout
 * @param key - The option
 * @returns `fixed`, `block` for the layout's own line, `blockReset` for one that only resets the
 *   option, `layoutDefault` for the layout's default, `layoutDefaultOverRoot` for one that beats a
 *   line for the whole card, `root`, `dayLine` or `builtIn`
 */
export function sourceOf(raw, where, view, key) {
  const card = configure(raw);
  const of = where === 'card' ? card : configure(...Object.values(fullSize(card)));
  const block = View.VIEW_BLOCKS[view];
  if (block.pinned && has(block.pinned, key)) return 'fixed';
  const own = of.raw[block.blockKey];
  const rooted = has(of.raw, key) && of.raw[key] !== undefined;
  if (isConfigBlock(own) && has(own, key) && !View.inheritsInView(key, own[key])) {
    return own[key] === null || own[key] === '' ? 'blockReset' : 'block';
  }
  if (has(block.defaultOverrides, key)) return rooted ? 'layoutDefaultOverRoot' : 'layoutDefault';
  if (rooted) return 'root';
  return has(DayLine.rootDefaults(of.raw, of.merged, of.todos), key) ? 'dayLine' : 'builtIn';
}

/** Whether the card reads the device's choices, by kind, as far as its configuration says. */
export function remembers({ merged, todos }) {
  const toolbar = Config.resolveToolbar(merged);
  const out = new Set(Profiles.listsByFlag(merged, 'left_out'));
  const filtered = TodoConfig.filterableIds(Profiles.listedUnits(merged.entities), todos);
  const legend = toolbar.show && toolbar.legend !== false && filtered.some((key) => !out.has(key));
  const profiles = merged._profiles?.profiles ?? [];
  // A card whose every profile is one list draws no filter.
  const plainLists =
    todos.kind === 'todo-only' &&
    profiles.every((profile) => profile.lists.length === 1 && profile.person === undefined);
  return {
    view: Config.switcherEntries(merged, todos).length > 0,
    legend,
    only: legend && todos.lists.length > 0 && profiles.length > 1 && !plainLists,
    todos: todos.kind !== 'none',
  };
}

/** The members of a to-do choice, all of them, those only `todos.js` reads included. */
const TODO_MEMBERS = [
  'surface',
  'sidebarOpen',
  'sidebarMode',
  'sidebarList',
  'hiddenLists',
  'destination',
  'listSorts',
  'add',
];

/**
 * What a device remembers for a card once v7.3 has loaded it: carries an older card's choices to
 * its profile shape as `_syncDeviceChoice` does, then reads what the card reads.
 *
 * @param raw - The configuration as written
 * @param storage - `getItem`, `setItem` and `removeItem`; changed as v7.3 changes it
 * @param at - `path`, the page's path; `preview`, for the editor's preview, which carries nothing
 *   and draws the card as written, whatever the device stored
 * @returns The layout to open in, the hidden keys, Only, the to-do choices and the sidebar's width
 */
export function remember(raw, storage, { path = '/', preview = false } = {}) {
  if (preview) return {};
  const card = configure(raw);
  const { merged, migration } = card;
  const reads = remembers(card);
  const from = fingerprint(raw);
  const to = fingerprint(migration.config);
  const widthKey = (key) => JSON.stringify([path, key]);
  if (migration.config !== raw) {
    const { successors } = migration.receipt;
    if (reads.view || reads.legend) ViewChoice.importChoice(from, to, successors, storage);
    if (reads.todos) {
      TodoChoice.importTodoChoice(
        { fingerprint: from, widthKey: widthKey(from) },
        { fingerprint: to, widthKey: widthKey(to) },
        successors,
        storage,
      );
    }
  }
  const memory = {};
  if (reads.view) {
    const view = ViewChoice.readViewChoice(to, storage);
    // One that the switcher doesn't offer, or that the card opens in anyway, is no choice.
    if (view !== merged.view && Config.switcherOffers(merged).includes(view)) memory.view = view;
  }
  if (reads.legend) {
    // Told apart from a device that shows every calendar, whose list is empty.
    const none = [' none'];
    const hidden = ViewChoice.readHiddenCalendars(to, storage, none);
    if (hidden[0] !== none[0]) memory.hidden = [...hidden].sort();
  }
  if (reads.only) {
    const only = ViewChoice.readOnlyChoice(to, storage);
    if (only !== undefined) memory.only = only;
  }
  if (reads.todos) {
    const any = Object.fromEntries(TODO_MEMBERS.map((key) => [key, () => true]));
    const todo = TodoChoice.readTodoChoice(to, storage, any);
    if (Array.isArray(todo.hiddenLists)) todo.hiddenLists = [...todo.hiddenLists].sort();
    if (Object.keys(todo).length > 0) memory.todos = todo;
    const width = TodoChoice.readSidebarWidth(widthKey(to), storage);
    if (width !== undefined) memory.sidebarWidth = width;
  }
  return memory;
}

/**
 * Forgets what a device chose for a card, as the toolbar's Reset does: every choice, and the
 * sidebar's width on this page alone.
 *
 * @param raw - The configuration as written
 * @param storage - Where the choices are kept
 * @param at - `path`, the page's path
 */
export function forget(raw, storage, { path = '/' } = {}) {
  const card = configure(raw);
  const key = fingerprint(card.migration.config);
  ViewChoice.forgetChoice(key, storage);
  if (card.todos.kind === 'none') return;
  TodoChoice.writeTodoChoice(key, null, storage);
  TodoChoice.writeSidebarWidth(JSON.stringify([path, key]), undefined, storage);
}

/**
 * Stores choices as v7.3 and the releases before it do, under one configuration's key.
 *
 * @param key - From {@link fingerprint}
 * @param choice - Any of `view`, `hidden`, `only`, `todos` and `widths`, a width by page path
 * @param storage - Where to
 */
export function store(key, { view, hidden, only, todos, widths = {} }, storage) {
  if (view !== undefined) ViewChoice.writeViewChoice(key, view, storage);
  if (hidden !== undefined) ViewChoice.writeHiddenCalendars(key, hidden, storage);
  if (only !== undefined) ViewChoice.writeOnlyChoice(key, only, storage);
  if (todos !== undefined) TodoChoice.writeTodoChoice(key, todos, storage);
  for (const [path, width] of Object.entries(widths)) {
    TodoChoice.writeSidebarWidth(JSON.stringify([path, key]), width, storage);
  }
}

/**
 * The keys the calendar filter offers for a card, to store choices of.
 *
 * @param config - A configuration, as written or in the profile shape
 * @returns The keys, and the card's lists
 */
export function filterKeys(config) {
  const { merged, todos } = configure(config);
  return {
    calendars: Profiles.listedUnits(merged.entities),
    lists: [...todos.lists],
  };
}
