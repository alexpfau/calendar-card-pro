/**
 * Compares another reader's answers with v7.3's, card by card. The interface a candidate
 * implements, and how to run this, are in `README.md` beside this file.
 */
import { CHANGED_DEFAULTS } from './changed-defaults.mjs';
import * as v7 from '../../tests/fixtures/v7-oracle/reader.mjs';

const isBlock = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** JSON with every object's keys sorted, `undefined` and `null` members left out. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join()}]`;
  if (!isBlock(value)) return JSON.stringify(value) ?? 'null';
  const members = Object.keys(value)
    .filter((key) => value[key] !== undefined && value[key] !== null)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`);
  return `{${members.join()}}`;
}
const same = (a, b) => a === b || canonical(a) === canonical(b);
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

/** Every point of an answer, as `{ where, what, layout?, option?, was, now }`. */
function* points(was, now) {
  yield { where: 'full', what: 'size', was: was.size, now: now.size };
  yield { where: 'full', what: 'opens', was: was.opensFullSize, now: now.opensFullSize };
  for (const where of ['card', 'full']) {
    const [a, b] = [was[where], now[where] ?? {}];
    yield { where, what: 'newer', was: a.newer === true, now: b.newer === true };
    if (a.newer || b.newer) continue;
    for (const what of PARTS) yield { where, what, was: a[what], now: b[what] };
    for (const option of ['start', 'weeks']) {
      yield { where, what: 'month', option, was: a.month[option], now: b.month?.[option] };
    }
    for (const layout of v7.LAYOUTS) {
      const [mine, theirs] = [a.options[layout], b.options?.[layout] ?? {}];
      for (const option of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
        yield { where, what: 'option', layout, option, was: mine[option], now: theirs[option] };
      }
      const now = b.weather?.[layout];
      yield { where, what: 'weather', layout, option: 'weather', was: a.weather[layout], now };
    }
    for (const what of ['card', 'toolbar', 'sources']) {
      const [mine, theirs] = [a[what], b[what] ?? {}];
      for (const option of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
        yield { where, what, option, was: mine[option], now: theirs[option] };
      }
    }
  }
}

/** The layouts a viewer can bring up, on the dashboard and full size. */
function reachable(was) {
  const of = (surface) =>
    surface.newer || surface.kind === 'todo-only' ? [] : [surface.back, ...surface.switcher];
  return { card: new Set(of(was.card)), full: new Set(was.opensFullSize ? of(was.full) : []) };
}

/** Why an answer differs, as far as v7.3's side says. */
function causeOf(point, raw) {
  const { where, what, layout, option, was, now } = point;
  if (what === 'option') return SOURCES[v7.sourceOf(raw, where, layout, option)];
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
    { weather: 'weather', card: 'an option of the whole card', toolbar: 'the toolbar' }[what] ??
    'calendars, lists and profiles'
  );
}

//-------------------------------------------------------------------------------------------------
// WHAT A DEVICE REMEMBERS
//-------------------------------------------------------------------------------------------------

/** A device's storage, which can refuse a new key, as a full one does. */
function makeStorage(from = new Map(), { full = false } = {}) {
  const items = new Map(from);
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, text) {
      if (full && text.length > (items.get(key)?.length ?? 0)) throw new Error('storage is full');
      items.set(key, String(text));
    },
    removeItem: (key) => void items.delete(key),
  };
}

const HERE = '/dashboard/home';
const THERE = '/dashboard/kitchen';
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
  return {
    'that ran v7.3': make([after, now]),
    'that has not loaded it since v7.1': make([before, old]),
    'with a choice under each key': make([before, { todos, widths }], [after, { view, only }]),
    'with Only alone': make([after, { only }]),
    'that shows every calendar': make([after, { hidden: [] }]),
    'with nothing stored': make(),
  };
}

/** Every way a candidate's memory of a card differs from v7.3's. */
function* memoryFaults(candidate, raw, config, was) {
  const texts = (storage) => canonical(Object.fromEntries(storage.items));
  for (const [device, storage] of Object.entries(devices(raw, was))) {
    const mine = makeStorage(storage.items);
    const theirs = makeStorage(storage.items);
    const fault = (when, a, b) => ({
      where: 'device',
      what: 'memory',
      option: when,
      device,
      was: a,
      now: b,
    });
    const load = (when, card, path) => {
      const [a, b] = [v7.remember(raw, mine, { path }), candidate.remember(card, theirs, { path })];
      return same(a, b) ? undefined : fault(when, a, b);
    };
    const faults = [
      load('the first load', raw, HERE),
      load('the second load', raw, HERE),
      load('the same card on another page', raw, THERE),
      load('after the save', config, HERE),
    ];
    yield* faults.filter(Boolean);
    const other = [...theirs.items.values()].filter((text) => text.includes(ANOTHER)).length;
    const others = [...storage.items.values()].filter((text) => text.includes(ANOTHER)).length;
    if (other < others) yield fault("another card's choices", others, other);
    if (candidate.forget) {
      // Nothing comes back, and a sidebar on another page keeps its width.
      for (const path of [HERE, THERE]) {
        v7.forget(raw, mine, { path: HERE });
        candidate.forget(raw, theirs, { path: HERE });
        const [a, b] = [
          v7.remember(raw, mine, { path }),
          candidate.remember(raw, theirs, { path }),
        ];
        if (!same(a, b)) yield fault('after a Reset', a, b);
      }
    }
    const preview = makeStorage(storage.items);
    candidate.remember(raw, preview, { path: HERE, preview: true });
    if (texts(preview) !== texts(storage))
      yield fault("the editor's preview", 'untouched', 'moved');
    // v7.3 loses a choice it has no room to move. The next reader still finds it once there is.
    const full = makeStorage(storage.items, { full: true });
    candidate.remember(raw, full, { path: HERE });
    const [a, b] = [
      v7.remember(raw, makeStorage(storage.items), { path: HERE }),
      candidate.remember(raw, makeStorage(full.items), { path: HERE }),
    ];
    if (!same(a, b)) yield fault('a full storage', a, b);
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
 * Compares a candidate with v7.3 on cards.
 *
 * @param candidate - `{ migrate, read, remember?, forget? }`; see `README.md`
 * @param cards - `{ card, from }` each
 * @param options - `allow`, the numbers of the changed defaults that may differ; `rules`, them
 *   (`CHANGED_DEFAULTS`); `search`, the page URL's query; `memory: false`, to leave out what a
 *   device remembers, which takes most of the time
 * @returns The result, for {@link report}
 */
export function compare(
  candidate,
  cards,
  { allow = [], rules = CHANGED_DEFAULTS, search, memory = true } = {},
) {
  const allowed = allow.map((id) => {
    if (!rules[id]) throw new Error(`There is no changed default ${id}.`);
    return [id, rules[id]];
  });
  const result = {
    compared: 0,
    newer: 0,
    memory: memory && candidate.remember !== undefined,
    differences: [],
    applied: Object.fromEntries(allow.map((id) => [id, { applied: 0, notApplied: 0 }])),
    points: {},
  };
  cards.forEach(({ card, from }, at) => {
    const raw = copy(card);
    const was = v7.read(raw, { search });
    if (was.newer) {
      result.newer++;
      return;
    }
    result.compared++;
    const add = (point, cause, shown = true) =>
      result.differences.push({ card: at, from, ...point, cause, shown });
    let context;
    try {
      const input = copy(card);
      const config = candidate.migrate(input);
      if (!same(input, card)) {
        add({ where: 'card', what: 'migration', option: 'its input' }, 'the card was changed');
      }
      for (const fault of migrationFaults(candidate, raw, config)) {
        add(fault, `the migration: ${fault.option}`);
      }
      const now = candidate.read(copy(config), { search });
      const reach = reachable(was);
      context = { raw, profiles: v7.migrate(raw).config, was, oracle: v7 };
      for (const point of points(was, now)) {
        const kind = `${point.where} ${point.what}`;
        result.points[kind] = (result.points[kind] ?? 0) + 1;
        const equal = same(point.was, point.now);
        const rule = allowed.find(([, each]) => {
          const value = each.expects(point, context);
          return value !== undefined && !same(value, point.was);
        });
        if (rule) {
          const [id, { expects }] = rule;
          if (same(expects(point, context), point.now)) {
            result.applied[id].applied++;
            continue;
          }
          if (equal) result.applied[id].notApplied++;
        }
        if (equal) continue;
        const shown = point.layout
          ? reach[point.where].has(point.layout)
          : point.where === 'card' || was.opensFullSize;
        const starts = point.where === 'card' && point.layout === was.card.start;
        add({ ...point, starts }, causeOf(point, raw), shown);
      }
      if (result.memory) {
        for (const fault of memoryFaults(candidate, raw, config, was)) {
          add(fault, `a device ${fault.device}: ${fault.option}`);
        }
        result.points['device memory'] = (result.points['device memory'] ?? 0) + 1;
      }
    } catch (error) {
      add({ where: 'card', what: 'error' }, `threw ${String(error)}`);
    }
  });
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

/** How many cards differ in a way a viewer can reach, as `migration-matrix.md` §8 counts them. */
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
  const { compared, newer, differences, applied, memory } = result;
  const different = new Set(differences.map(({ card }) => card)).size;
  const left = newer > 0 ? `; ${newer} left out, as they need a newer version than v7.3` : '';
  out.push(`${compared} cards compared${left}`);
  const total = Object.values(result.points).reduce((sum, count) => sum + count, 0);
  out.push(`${total} answers compared, on the dashboard and full size`);
  if (!memory) out.push('What a device remembers was NOT compared.');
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
      out.push(`  ${each.from?.[0] ?? `card ${each.card}`}: ${line(each)}`);
      if (!list) out.push(`    ${JSON.stringify(cards[each.card].card).slice(0, 400)}`);
    }
  }
  return out.join('\n');
}
