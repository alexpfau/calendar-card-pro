/**
 * Compares another reader's answers with v7.3's, card by card. The interface a candidate
 * implements, and how to run this, are in `README.md` beside this file.
 */
import { CHANGED_DEFAULTS } from './changed-defaults.mjs';
import * as v7 from '../../tests/fixtures/v7-oracle/reader.mjs';

const isBlock = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** JSON with every object's keys sorted and `undefined` members left out, as YAML has none. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join()}]`;
  if (!isBlock(value)) return JSON.stringify(value) ?? 'null';
  const members = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`);
  return `{${members.join()}}`;
}
const same = (a, b) => a === b || canonical(a) === canonical(b);

/**
 * A value as it is drawn, where v7.3 takes several for one: any position of a forecast but the
 * three it knows draws none, and a least number of days that is no number is the layout's own.
 */
function drawn({ what, layout, option }, value) {
  if (what === 'weather') {
    return isBlock(value) && !['date', 'event', 'both'].includes(value.position) ? 'none' : value;
  }
  if (what === 'option' && option === 'min_days_to_show') {
    if (Number.isFinite(Number.parseFloat(String(value)))) return value;
    return layout === 'grid' ? 1 : undefined;
  }
  return value;
}

/** The layouts' options that are off by `null` alone, and on where nothing is there. */
const OFF_BY_NULL = new Set(['show_week_numbers']);

/**
 * Whether two answers are one. A layout draws an option that is `null` as one that is not there,
 * but for those above; a line of the card's own that is `null` is still a line someone wrote.
 */
const agree = ({ was: ours, now: theirs, ...point }) => {
  const { what, option } = point;
  const [was, now] = [drawn(point, ours), drawn(point, theirs)];
  return what === 'card' || what === 'sources' || (what === 'option' && OFF_BY_NULL.has(option))
    ? (was === undefined) === (now === undefined) && same(was, now)
    : same(was ?? null, now ?? null);
};
const copy = (value) => JSON.parse(JSON.stringify(value));

/** What v7.3's value of an option came from, in a report's words. */
const SOURCES = {
  fixed: 'a value Month keeps fixed',
  block: "the layout's own line",
  blockReset: "the layout's own line, emptied to reset the option",
  layoutDefault: "the layout's own default",
  layoutDefaultOverRoot: "the layout's own default, over a line for the whole card",
  root: 'a line for the whole card',
  dayLine: 'what the day line brings',
  builtIn: "the card's built-in default",
};

/** What a surface answers for beside its layouts' options, each compared whole. */
const PARTS = ['kind', 'start', 'back', 'offers', 'switcher'];

/** The layouts an answer has options for: v7's four, and the Day List under Month's narrow weeks. */
const OPTION_LAYOUTS = [...v7.LAYOUTS, 'dayList'];

/**
 * Every point of an answer, as `{ where, what, layout?, option?, was, now }`. One the candidate
 * leaves out though it may, until it is held to everything, says `unanswered`.
 */
function* points(was, now) {
  yield { where: 'full', what: 'size', was: was.size, now: now.size };
  yield { where: 'full', what: 'opens', was: was.opensFullSize, now: now.opensFullSize };
  for (const where of ['card', 'full']) {
    const b = now[where] ?? {};
    yield { where, what: 'newer', was: 'newer' in was[where], now: 'newer' in b };
    if ('newer' in b) continue;
    // Where v7.3 asks for a newer version, what it answers without the line that makes it ask.
    const a = was[where].newer ? was[where].otherwise : was[where];
    for (const what of PARTS) yield { where, what, was: a[what], now: b[what] };
    for (const option of ['start', 'weeks', 'count']) {
      const unanswered = option === 'count' && b.month?.count === undefined;
      const now = b.month?.[option];
      yield { where, what: 'month', option, was: a.month[option], now, unanswered };
    }
    for (const layout of OPTION_LAYOUTS) {
      const unanswered = layout === 'dayList' && b.options?.dayList === undefined;
      const [mine, theirs] = [a.options[layout], b.options?.[layout] ?? {}];
      for (const option of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
        const now = theirs[option];
        yield { where, what: 'option', layout, option, was: mine[option], now, unanswered };
      }
      yield {
        where,
        what: 'weather',
        layout,
        option: 'weather',
        was: a.weather[layout],
        now: b.weather?.[layout],
        unanswered: layout === 'dayList' && b.weather?.dayList === undefined,
      };
    }
    for (const what of ['card', 'toolbar', 'sources', 'sidebar', 'todoText']) {
      const unanswered = ['sidebar', 'todoText'].includes(what) && b[what] === undefined;
      const [mine, theirs] = [a[what], b[what] ?? {}];
      for (const option of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
        yield { where, what, option, was: mine[option], now: theirs[option], unanswered };
      }
    }
  }
}

/**
 * How many answers {@link points} takes at least from a pair of them: every one v7.3 gives. A
 * surface the candidate asks a newer version for gives none.
 */
function expected(was, now) {
  const size = (value) => Object.keys(value).length;
  const of = (where) => {
    if (now[where].newer === true) return 1;
    const a = was[where].newer ? was[where].otherwise : was[where];
    const options = OPTION_LAYOUTS.reduce((sum, layout) => sum + size(a.options[layout]), 0);
    const others = ['card', 'toolbar', 'sources', 'sidebar', 'todoText'].reduce(
      (sum, what) => sum + size(a[what]),
      0,
    );
    return 1 + PARTS.length + 3 + options + OPTION_LAYOUTS.length + others;
  };
  return 2 + of('card') + of('full');
}

/** What an answer has to be before its values are compared, by name. */
const SHAPE = {
  kind: (value) => ['none', 'mixed', 'todo-only'].includes(value),
  start: (value) => typeof value === 'string',
  back: (value) => typeof value === 'string',
  offers: Array.isArray,
  switcher: Array.isArray,
  month: isBlock,
  options: (value) => isBlock(value) && v7.LAYOUTS.every((layout) => isBlock(value[layout])),
  weather: isBlock,
  card: isBlock,
  toolbar: isBlock,
  sources: isBlock,
  sidebar: (value) => value === undefined || isBlock(value),
  todoText: (value) => value === undefined || isBlock(value),
  // A surface that needs a newer version is `{ newer: true }`, and any other doesn't name it.
  newer: (value) => value === undefined,
};

/** What is wrong with an answer's shape, by member. */
function misshapen(now) {
  if (!isBlock(now)) return ['the answer'];
  return [
    ...['card', 'full'].flatMap((where) => {
      const surface = now[where];
      if (!isBlock(surface)) return [where];
      if (surface.newer === true && Object.keys(surface).length === 1) return [];
      const wrong = Object.entries(SHAPE).filter(([name, fits]) => !fits(surface[name]));
      return wrong.map(([name]) => `${where}.${name}`);
    }),
    ...(typeof now.size === 'string' ? [] : ['size']),
    ...(typeof now.opensFullSize === 'boolean' ? [] : ['opensFullSize']),
  ];
}

/** A card without the version its `overlay:` block names, which keeps full size from being read. */
function unblocked(raw) {
  const overlay = { ...raw.overlay };
  delete overlay.config_version;
  return { ...raw, overlay };
}

/**
 * What v7.3 answers for a card. Where its full size asks for a newer version, `otherwise` holds
 * what it would answer without the version its `overlay:` block names.
 */
function answers(raw, search) {
  const was = v7.read(raw, { search });
  if (was.newer || !was.full.newer) return was;
  return { ...was, full: { newer: true, otherwise: v7.read(unblocked(raw), { search }).full } };
}

/** What a changed default is judged by: the card, and v7.3's answers to all of it. */
function contextOf(raw, was) {
  const blocked = was.full.newer === true;
  const card = blocked ? unblocked(raw) : raw;
  return {
    raw: card,
    profiles: v7.migrate(card).config,
    was: blocked ? { ...was, full: was.full.otherwise } : was,
    oracle: v7,
  };
}

/** The layouts a viewer can bring up, on the dashboard and full size. */
function reachable(was) {
  const of = ({ otherwise, ...surface }) => {
    const { kind, back, switcher } = otherwise ?? surface;
    if (kind === 'todo-only') return new Set();
    const layouts = [back, ...switcher];
    return new Set([...layouts, ...(layouts.includes('month') ? ['dayList'] : [])]);
  };
  return { card: of(was.card), full: was.opensFullSize ? of(was.full) : new Set() };
}

/** An answer's name in the interface: `dayList.event_gap`, `month.count`. */
const nameOf = ({ what, layout, option }) => [layout ?? what, option].filter(Boolean).join('.');

/** Why an answer differs, as far as v7.3's side says. */
function causeOf(point, raw) {
  const { where, what, layout, option, was, now } = point;
  if (point.unanswered) return `not answered: ${nameOf(point)}`;
  if (what === 'option') {
    const source = v7.sourceOf(raw, where, layout === 'dayList' ? 'month' : layout, option);
    return SOURCES[source];
  }
  const brief = (value) => (JSON.stringify(value) ?? 'nothing').slice(0, 60);
  if (['start', 'back', 'kind', 'month', 'newer', 'size', 'opens'].includes(what)) {
    return `${option ? `${what} ${option}` : what}: ${brief(was)} became ${brief(now)}`;
  }
  if (what === 'offers' || what === 'switcher') {
    const [a, b] = [was ?? [], now ?? []];
    const gone = a.filter((each) => !b.includes(each));
    const added = b.filter((each) => !a.includes(each));
    return `${what}: ${[...gone.map((each) => `no ${each}`), ...added.map((each) => `gains ${each}`)].join(', ') || 'another order'}`;
  }
  return (
    {
      weather: 'weather',
      card: 'an option of the whole card',
      toolbar: 'the toolbar',
      sidebar: 'how the sidebar starts',
      todoText: "the to-dos' text size, from a line for the whole card",
    }[what] ?? 'calendars, lists and profiles'
  );
}

//-------------------------------------------------------------------------------------------------
// WHAT A DEVICE REMEMBERS
//-------------------------------------------------------------------------------------------------

/** A device's storage, which can refuse a new key, as a full one does. */
function makeStorage(from = new Map(), { full = false } = {}) {
  const items = new Map(from);
  /** What it held after each write, for a load that ends there. */
  const states = [];
  return {
    items,
    states,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, text) {
      if (full && text.length > (items.get(key)?.length ?? 0)) throw new Error('storage is full');
      items.set(key, String(text));
      states.push(new Map(items));
    },
    removeItem(key) {
      items.delete(key);
      states.push(new Map(items));
    },
  };
}

const HERE = '/dashboard/home';
const THERE = '/dashboard/kitchen';
/** The devices one of whose storages meets the other's. */
const RAN_V73 = 'that ran v7.3';
const CHOSE_AGAIN = 'with another choice under each key';
/** Another card's fingerprint, whose choices no load may touch. */
const ANOTHER = 'another-card';

/** The devices a card may meet, each a storage filled by v7.3's own writers. */
function devices(raw, was) {
  const { config, receipt } = v7.migrate(raw);
  const before = v7.fingerprint(raw);
  const after = v7.fingerprint(config);
  const { calendars, lists } = v7.filterKeys(raw);
  const view = was.card.switcher.find((each) => each !== was.card.back && each !== 'todos');
  const oldKeys = Object.keys(receipt.successors);
  const todos = {
    surface: was.card.start === 'todos' ? 'calendar' : 'todos',
    sidebarOpen: false,
    sidebarMode: 'today',
    sidebarList: `list:${lists[0]}`,
    hiddenLists: lists.slice(0, 1),
    destination: 'scheduled',
    listSorts: { [lists[0]]: 'due' },
    add: 'todo',
  };
  const widths = { [HERE]: 300, [THERE]: 340 };
  const now = { view, hidden: calendars.slice(0, 1), todos, widths };
  const old = { ...now, hidden: oldKeys.slice(0, 1) };
  const only = calendars.at(-1);
  const make = (...stored) => {
    const storage = makeStorage();
    for (const [key, choice] of stored) v7.store(key, choice, storage);
    v7.store(ANOTHER, { ...now, view: 'month', hidden: ['calendar.other'] }, storage);
    return storage;
  };
  // The profile shape's choice counts, store by store, and the other goes.
  const others = {
    view: was.card.switcher.findLast((each) => each !== was.card.back && each !== 'todos'),
    hidden: [],
    only,
    todos: { ...todos, sidebarOpen: true, sidebarMode: 'lists', hiddenLists: [] },
    widths: { [HERE]: 310, [THERE]: 350 },
  };
  return {
    [RAN_V73]: make([after, now]),
    'that has not loaded it since v7.1': make([before, old]),
    'with a choice under each key': make([before, { todos, widths }], [after, { view, only }]),
    [CHOSE_AGAIN]: make([before, old], [after, others]),
    'with Only alone': make([after, { only }]),
    'that shows every calendar': make([after, { hidden: [] }]),
    'with nothing stored': make(),
  };
}

/**
 * Another card's records in v7.3's stores, exactly.
 *
 * @param storage - The device's storage now
 * @param names - The stores it had
 * @returns The records, by store and key
 */
const othersIn = ({ items }, names) =>
  canonical(
    names.map((name) => {
      const { choices = {} } = JSON.parse(items.get(name) ?? '{}');
      return Object.fromEntries(Object.entries(choices).filter(([key]) => key.includes(ANOTHER)));
    }),
  );

/**
 * What a memory comes to on the card: what the filter hides, whether as chosen or as the card
 * starts, of what the card holds and where it draws a filter, and To-dos only where it offers it. How a reader stores that
 * is its own affair, and so is what it keeps of a choice the card has nothing for.
 */
function drawnFrom(raw, { kind, start: opens, switcher, sources: { profiles } }) {
  const offersTodos = kind === 'mixed' && (opens === 'todos' || switcher.includes('todos'));
  const inFilter = profiles.filter(({ show_in_legend }) => show_in_legend !== false);
  const held = (of) => ({
    units: of.map(({ id }) => `profile:${id}`),
    lists: of.flatMap(({ lists }) => lists),
  });
  const start = held(inFilter.filter(({ hidden_by_default }) => hidden_by_default === true));
  const { legend } = v7.remembers(v7.configure(raw));
  const all = legend ? Object.values(held(inFilter)).flat() : [];
  return ({
    hidden = start.units,
    todos: { hiddenLists = start.lists, ...todos } = {},
    ...memory
  }) => ({
    ...memory,
    todos: { ...todos, surface: offersTodos ? todos.surface : undefined },
    // The card reads the two as one.
    hidden: all.filter((key) => hidden.includes(key) || hiddenLists.includes(key)),
  });
}

/** Every way a candidate's memory of a card differs from v7.3's. */
function* memoryFaults(candidate, raw, config, was) {
  const drawn = drawnFrom(raw, was.card);
  const alike = (a, b) => same(drawn(a), drawn(b));
  const texts = (storage) => canonical(Object.fromEntries(storage.items));
  const all = devices(raw, was);
  for (const [device, storage] of Object.entries(all)) {
    const mine = makeStorage(storage.items);
    const theirs = makeStorage(storage.items);
    const fault = (option, a, b) => ({
      where: 'device',
      what: 'memory',
      option,
      device,
      was: a,
      now: b,
    });
    const load = (when, card, path) => {
      const [a, b] = [v7.remember(raw, mine, { path }), candidate.remember(card, theirs, { path })];
      return alike(a, b) ? undefined : fault(when, a, b);
    };
    const expected = v7.remember(raw, makeStorage(storage.items), { path: HERE });
    const faults = [
      load('the first load', raw, HERE),
      load('the second load', raw, HERE),
      load('the same card on another page', raw, THERE),
      load('after the save', config, HERE),
    ];
    yield* faults.filter(Boolean);

    // The records move to stores of the new reader's own, where v7.3 can't change them, and
    // nothing stays behind that a Reset would bring back. The first load moves all of them, the
    // sidebar's width on a page not opened since included: the save changes the key it is under.
    const once = makeStorage(storage.items);
    candidate.remember(raw, once, { path: HERE });
    for (const path of [HERE, THERE]) {
      const left = v7.remember(raw, makeStorage(once.items), { path });
      if (!same(left, {})) yield fault("a record left in v7.3's stores", {}, left);
    }
    if (device === RAN_V73) {
      // What the new stores hold already stands, whatever v7.3 wrote since.
      const standing = [...once.items].filter(([name]) => !storage.items.has(name));
      const later = makeStorage(new Map([...all[CHOSE_AGAIN].items, ...standing]));
      const kept = candidate.remember(raw, later, { path: HERE });
      if (!alike(expected, kept)) yield fault('a choice stored before', expected, kept);
    }
    const names = [...storage.items.keys()];
    const others = othersIn(storage, names);
    if (othersIn(theirs, names) !== others)
      yield fault("another card's choices", 'kept', 'changed');

    // Wherever a load is cut short, the next one still finds everything: written, then deleted.
    const cut = makeStorage(storage.items);
    candidate.remember(raw, cut, { path: HERE });
    for (const state of cut.states) {
      const found = candidate.remember(raw, makeStorage(state), { path: HERE });
      if (alike(expected, found)) continue;
      yield fault('a load cut short', expected, found);
      break;
    }
    // v7.3 loses a choice it has no room to move. The next reader still finds it once there is.
    const full = makeStorage(storage.items, { full: true });
    candidate.remember(raw, full, { path: HERE });
    const found = candidate.remember(raw, makeStorage(full.items), { path: HERE });
    if (!alike(expected, found)) yield fault('a full storage', expected, found);

    // The editor's preview draws the card as written, and moves nothing.
    const preview = makeStorage(storage.items);
    const shown = candidate.remember(raw, preview, { path: HERE, preview: true });
    if (texts(preview) !== texts(storage))
      yield fault("the editor's preview", 'untouched', 'moved');
    if (!same(shown, {})) yield fault('what the preview draws', {}, shown);

    if (!candidate.forget) continue;
    // Nothing comes back, and a sidebar on another page keeps its width.
    v7.forget(raw, mine, { path: HERE });
    candidate.forget(raw, theirs, { path: HERE });
    for (const path of [HERE, THERE]) {
      const [a, b] = [v7.remember(raw, mine, { path }), candidate.remember(raw, theirs, { path })];
      if (!alike(a, b)) yield fault('after a Reset', a, b);
    }
    if (othersIn(theirs, names) !== others) {
      yield fault("another card's choices after a Reset", 'kept', 'changed');
    }
  }
}

//-------------------------------------------------------------------------------------------------
// THE COMPARISON
//-------------------------------------------------------------------------------------------------

/** What is wrong with the migration itself, whatever it then draws. */
function* migrationFaults(candidate, raw, config) {
  const fault = (option, was, now) => ({ where: 'card', what: 'migration', option, was, now });
  const blank = (value, path = '') =>
    Object.entries(value).flatMap(([key, each]) =>
      each === undefined
        ? [path + key]
        : typeof each === 'object' && each
          ? blank(each, `${path}${key}.`)
          : [],
    );
  // Home Assistant's dialog throws on a frozen configuration holding one.
  const undefineds = blank(config);
  if (undefineds.length > 0) yield fault('undefined keys', 'none', undefineds.join(', '));
  const again = candidate.migrate(copy(config));
  if (!same(again, config)) yield fault('a second run', config, again);
  if (JSON.stringify(again) !== JSON.stringify(candidate.migrate(copy(raw)))) {
    if (same(again, config)) yield fault('a second run, its key order', config, again);
  }
}

/**
 * The page's address, as `start_date: url` meets it: with no date, with one, with a month no year
 * has, and with a day its month lacks, which is no day rather than the next month's.
 */
export const SEARCHES = ['', '?date=2026-12-24', '?date=2026-13-45', '?date=2027-02-30'];

/** The format the candidate brings, which v7.3 asks a newer version for. */
const OWN_VERSION = 8;
const NOT_NEWER = 'a card that needs a newer version still, read as if it did not';

/** The candidate's functions no run goes without. */
const REQUIRED = ['migrate', 'read'];

/** What a function returns, or nothing where it throws. */
function attempt(run) {
  try {
    return run();
  } catch {
    return undefined;
  }
}

/** Whether a card reads the page's address, on the dashboard or full size. */
const readsAddress = (raw) => /"start_date":\s*"[^"]*url/i.test(JSON.stringify(raw));

/**
 * Compares a candidate with v7.3 on cards.
 *
 * @param candidate - `{ migrate, read, remember?, forget? }`; see `README.md`
 * @param cards - `{ card, from }` each; `memory: false` leaves out what a device remembers for one
 * @param options - `allow`, the numbers of the changed defaults that may differ; `rules`, them
 *   (`CHANGED_DEFAULTS`); `strict`, to hold the candidate to everything: each allowed change must
 *   have happened, and nothing may be left unanswered; `memory: false`, to leave out what a device
 *   remembers, which takes most of the time
 * @returns The result, for {@link report}
 */
export function compare(
  candidate,
  cards,
  { allow = [], rules = CHANGED_DEFAULTS, strict = false, memory = true } = {},
) {
  // In the table's order, whatever order they were named in: where two speak of one point, as S7 and
  // 9 do of a retired `overlay` on a day, the first there answers.
  const order = Object.keys(rules);
  const ordered = [...allow].sort((a, b) => order.indexOf(String(a)) - order.indexOf(String(b)));
  const allowed = ordered.map((id) => {
    if (!rules[id]) throw new Error(`There is no changed default ${id}.`);
    return [id, rules[id]];
  });
  const missing = ['remember', 'forget']
    .filter((name) => candidate[name] === undefined)
    .map((name) => `${name}()`);
  // `null`, or anything else that is no function, is a mistake rather than something left open.
  const broken = [...REQUIRED, 'remember', 'forget'].filter(
    (name) =>
      typeof candidate[name] !== 'function' &&
      (candidate[name] !== undefined || REQUIRED.includes(name)),
  );
  if (broken.length > 0) throw new TypeError(`${broken.join(' and ')} is no function`);
  const result = {
    compared: 0,
    newer: 0,
    ownFormat: 0,
    memory: memory && candidate.remember !== undefined,
    unanswered: memory ? missing : ['what a device remembers'],
    strict,
    differences: [],
    applied: Object.fromEntries(allow.map((id) => [id, { applied: 0, notApplied: 0 }])),
    points: {},
  };
  const unanswered = new Set(result.unanswered);
  const fault = (point, cause) =>
    result.differences.push({ card: undefined, from: [], where: 'card', ...point, cause });
  cards.forEach(({ card, from, memory: remembers = true }, at) => {
    const raw = copy(card);
    const add = (point, cause, shown = true) =>
      result.differences.push({ card: at, from, ...point, cause, shown });
    if (v7.read(raw).newer) {
      // Version 8 is the candidate's own to read. Any later one, it asks a newer version for too.
      if (raw.config_version === OWN_VERSION) {
        result.ownFormat++;
        return;
      }
      result.newer++;
      const now = attempt(() => candidate.read(candidate.migrate(copy(card)), { search: '' }));
      if (now?.newer !== true) add({ where: 'card', what: 'newer', was: true, now }, NOT_NEWER);
      return;
    }
    result.compared++;
    try {
      const input = copy(card);
      const config = candidate.migrate(input);
      if (!same(input, card)) {
        add({ where: 'card', what: 'migration', option: 'its input' }, 'the card was changed');
      }
      for (const each of migrationFaults(candidate, raw, config)) {
        add(each, `the migration: ${each.option}`);
      }
      let first;
      for (const search of readsAddress(raw) ? SEARCHES : SEARCHES.slice(0, 1)) {
        const was = answers(raw, search);
        first ??= was;
        const reach = reachable(was);
        const context = contextOf(raw, was);
        const now = candidate.read(copy(config), { search });
        const wrong = misshapen(now);
        if (wrong.length > 0) {
          const point = { where: 'card', what: 'shape', option: wrong.join(', ') };
          add(point, `an answer of the wrong shape: ${wrong.join(', ')}`);
          break;
        }
        let taken = 0;
        for (const each of points(was, now)) {
          taken++;
          const point = search === '' ? each : { ...each, search };
          if (point.unanswered && !strict) {
            unanswered.add(point.option === 'count' ? nameOf(point) : (point.layout ?? point.what));
            continue;
          }
          const kind = `${point.where} ${point.what}`;
          result.points[kind] = (result.points[kind] ?? 0) + 1;
          const equal = agree(point);
          const rule = allowed.find(([, { expects }]) => {
            const value = expects(point, context);
            return value !== undefined && !same(value, point.was);
          });
          if (rule) {
            const [id, { expects, title }] = rule;
            if (same(expects(point, context), point.now)) {
              result.applied[id].applied++;
              continue;
            }
            if (equal) {
              result.applied[id].notApplied++;
              if (strict) add(point, `changed default ${id} didn't happen: ${title}`);
            }
          }
          if (equal) continue;
          const shown = point.layout
            ? reach[point.where].has(point.layout)
            : point.where === 'card' || was.opensFullSize;
          const starts = point.where === 'card' && point.layout === was.card.start;
          const address = search === '' ? '' : `, on a page at ${search}`;
          add({ ...point, starts }, causeOf(point, context.raw) + address, shown);
        }
        const least = expected(was, now);
        if (taken < least) {
          const point = { where: 'card', what: 'answers', was: least, now: taken };
          add(point, 'fewer answers compared than v7.3 gives');
        }
      }
      if (result.memory && remembers) {
        for (const each of memoryFaults(candidate, raw, config, first)) {
          add(each, `a device ${each.device}: ${each.option}`);
        }
        result.points['device memory'] = (result.points['device memory'] ?? 0) + 1;
      }
    } catch (error) {
      add({ where: 'card', what: 'error' }, `threw ${String(error)}`);
    }
  });
  result.unanswered = [...unanswered];
  if (result.compared === 0) fault({ what: 'cards' }, 'no card was compared');
  if (strict) {
    for (const name of memory ? missing : result.unanswered) {
      fault({ what: 'answers', option: name }, `not answered: ${name}`);
    }
  }
  return result;
}

/** Differences by cause, the most cards first. */
export function groups({ differences }) {
  const byCause = new Map();
  for (const each of differences) {
    const cause = `${each.where}, ${each.cause}`;
    if (!byCause.has(cause)) byCause.set(cause, []);
    byCause.get(cause).push(each);
  }
  const cards = (list) => new Set(list.map(({ card }) => card)).size;
  return [...byCause]
    .map(([cause, list]) => ({ cause, cards: cards(list), differences: list }))
    .sort((a, b) => b.cards - a.cards || (a.cause < b.cause ? -1 : 1));
}

/** How many cards differ in a way a viewer can reach. */
export function reach({ differences }) {
  const count = (test) => new Set(differences.filter(test).map(({ card }) => card)).size;
  const option = ({ what, shown }) => what === 'option' && shown;
  return {
    any: count(({ what }) => what === 'option'),
    shown: count(option),
    onCard: count((each) => option(each) && each.where === 'card'),
    inFullSize: count((each) => option(each) && each.where === 'full'),
    onStart: count((each) => option(each) && each.starts === true),
  };
}

const brief = (value) => (JSON.stringify(value) ?? 'nothing').slice(0, 90);

/** One difference on one line. */
export function line({ where, what, layout, option, device, was, now }) {
  const name = [
    where,
    layout,
    what === 'option' ? undefined : what,
    option,
    device && `a device ${device}`,
  ];
  return `${name.filter(Boolean).join(' / ')}: ${brief(was)} -> ${brief(now)}`;
}

/**
 * A result in words.
 *
 * @param result - From {@link compare}
 * @param cards - The cards compared
 * @param options - `list`, to name every card and option rather than one example a cause
 * @returns The text
 */
export function report(result, cards, { list = false } = {}) {
  const out = [];
  const { compared, newer, ownFormat, differences, applied } = result;
  const different = new Set(differences.map(({ card }) => card).filter((at) => at !== undefined))
    .size;
  out.push(`${compared} cards compared`);
  if (ownFormat > 0) out.push(`${ownFormat} left out, as they are in version 8's own format`);
  if (newer > 0) out.push(`${newer} held to asking for a newer version still`);
  const total = Object.values(result.points).reduce((sum, count) => sum + count, 0);
  out.push(`${total} answers compared, on the dashboard and full size`);
  const without = result.unanswered;
  if (without.length > 0) out.push(`NOT COMPARED, as it isn't answered: ${without.join(', ')}`);
  for (const [id, { applied: yes, notApplied: no }] of Object.entries(applied)) {
    out.push(`changed default ${id}: ${yes} answers as it says, ${no} still as v7.3's`);
  }
  if (differences.length === 0) return [...out, 'No difference left unexplained.'].join('\n');
  const counts = reach(result);
  out.push(
    `UNEXPLAINED: ${differences.length} differences on ${different} cards`,
    `options: ${counts.any} cards in some layout, ${counts.shown} in one a viewer can bring up ` +
      `(${counts.onCard} on the card, ${counts.onStart} in the layout it starts in; ` +
      `${counts.inFullSize} full size)`,
  );
  for (const group of groups(result)) {
    const names = {};
    for (const { layout, option, what } of group.differences) {
      const name = [layout, option ?? what].filter(Boolean).join('.');
      names[name] = (names[name] ?? 0) + 1;
    }
    const top = Object.entries(names).sort((a, b) => b[1] - a[1]);
    const more = top.length > 12 ? `, and ${top.length - 12} more` : '';
    out.push(
      '',
      `${group.cards} cards · ${group.cause}`,
      `  ${top
        .slice(0, 12)
        .map(([name, count]) => `${name} ${count}`)
        .join(', ')}${more}`,
    );
    for (const each of list ? group.differences : group.differences.slice(0, 1)) {
      if (each.card === undefined) continue;
      out.push(`  ${each.from[0]}: ${line(each)}`);
      if (!list) out.push(`    ${JSON.stringify(cards[each.card].card).slice(0, 400)}`);
    }
  }
  return out.join('\n');
}
