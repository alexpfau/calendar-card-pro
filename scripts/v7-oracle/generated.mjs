/**
 * Generated cards for the comparison's gate run: what nobody has written yet. Each set is the same
 * on every run.
 *
 * | Set       | What varies                                                                         |
 * | --------- | ----------------------------------------------------------------------------------- |
 * | `random`  | Any option, valid, blank or senseless, at the root, in each block and in `overlay`   |
 * | `folds`   | A few options said alike and unlike in `list` and `column`, on the card and full size |
 * | `places`  | Every start and list of layouts, with orders, To-dos' reach and Month's weeks        |
 * | `weather` | The forecast before version 6 and since, in every block and in `overlay`             |
 * | `days`    | One day in `overlay`, for every layout and for one, against the card's own counts    |
 * | `address` | A start date the page's address names, on the card and full size                     |
 * | `newer`   | Cards of a later version, which v7.3 and v8 alike leave to a newer one               |
 */
import {
  DEFAULTS,
  LAYOUTS,
  LAYOUT_DEFAULTS,
  OPTIONS,
} from '../../tests/fixtures/v7-oracle/reader.mjs';

const BLOCKS = ['list', 'column', 'time_grid', 'month'];
const anna = { id: 'anna', calendars: ['calendar.anna'] };
const withLists = { ...anna, todo_lists: ['todo.anna'] };
const card = (lines = {}, lists = false) => ({
  type: 'custom:calendar-card-pro',
  config_version: 7,
  profiles: [lists ? withLists : anna],
  ...lines,
});

/** A sequence of numbers from 0 to 1, the same for the same seed. */
const sequence = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

function random(count) {
  const next = sequence(1);
  const pick = (values) => values[Math.floor(next() * values.length)];
  const every = [...new Set(LAYOUTS.flatMap((layout) => OPTIONS[layout]))];
  const divergent = [...new Set(LAYOUTS.flatMap((layout) => Object.keys(LAYOUT_DEFAULTS[layout])))];
  const valuesOf = (option) => {
    const known = [DEFAULTS[option], ...LAYOUTS.map((layout) => LAYOUT_DEFAULTS[layout][option])];
    const kind = typeof known.find((value) => value !== undefined);
    const others = { boolean: [true, false, 'false'], number: [1, 5, 50, -3, '30', 'x', true] };
    const lengths = ['10px', '2em', 12, '#ff0000', 'accent', '-4px'];
    return [
      ...known.filter((value) => value !== undefined),
      null,
      '',
      0,
      ...(others[kind] ?? lengths),
    ];
  };
  const lines = (many) => {
    const block = {};
    for (let at = 0; at < many; at += 1) {
      const option = next() < 0.6 ? pick(divergent) : pick(every);
      block[option] = pick(valuesOf(option));
    }
    return block;
  };
  const upTo = (many) => Math.floor(next() * many);
  return Array.from({ length: count }, () => {
    const made = card(lines(upTo(5)), next() < 0.4);
    for (const block of BLOCKS) if (next() < 0.5) made[block] = lines(1 + upTo(3));
    if (next() < 0.5) {
      made.overlay = lines(upTo(3));
      for (const block of BLOCKS) if (next() < 0.4) made.overlay[block] = lines(1 + upTo(2));
    }
    return made;
  });
}

function folds(count) {
  const next = sequence(5);
  const values = {
    event_gap: ['4px', '8px'],
    show_time: [true, false],
    event_font_size: ['12px', '18px'],
    day_spacing: ['1px', '9px'],
    show_location: [true, false],
    days_to_show: [2, 5],
    past_event_opacity: [30, 'x'],
    show_empty_days: [true, false],
  };
  const pick = (option) => values[option][next() < 0.5 ? 0 : 1];
  return Array.from({ length: count }, () => {
    const made = card({ overlay: {} });
    for (const surface of [made, made.overlay]) {
      for (const option of Object.keys(values)) {
        if (next() < 0.25) surface[option] = pick(option);
        const alike = pick(option);
        for (const block of ['list', 'column']) {
          if (next() < 0.5) (surface[block] ??= {})[option] = next() < 0.7 ? alike : pick(option);
        }
        for (const block of ['time_grid', 'month']) {
          if (next() < 0.2) (surface[block] ??= {})[option] = pick(option);
        }
      }
    }
    return made;
  });
}

function places() {
  const views = ['list', 'column', 'grid', 'month', 'todos'];
  const starts = [undefined, ...views, 'bogus'];
  const subsets = Array.from({ length: 32 }, (_, at) =>
    views.filter((_view, bit) => at & (1 << bit)),
  );
  const orders = views.flatMap((a) =>
    views
      .filter((b) => b !== a)
      .flatMap((b) => [[a, b], ...views.filter((c) => c !== a && c !== b).map((c) => [a, b, c])]),
  );
  const made = [];
  const add = (lists, view, layouts, viewIn, month, full) => {
    const overlay = {
      ...(full.view && { view: full.view }),
      ...(full.layouts && { toolbar: { view_switcher_layouts: full.layouts } }),
      ...(full.month && { month: full.month }),
    };
    made.push(
      card(
        {
          ...(view && { view }),
          ...(layouts && { toolbar: { view_switcher_layouts: layouts } }),
          ...(viewIn && { todos: { view_in: viewIn } }),
          ...(month && { month }),
          ...(Object.keys(overlay).length > 0 && { overlay }),
        },
        lists,
      ),
    );
  };
  const week = { start: 'week', weeks: 4 };
  for (const lists of [false, true])
    for (const view of starts)
      for (const layouts of [undefined, ...subsets, ['month', 'grid'], ['grid', 'bogus']])
        for (const fullView of [undefined, 'list', 'column', 'month', 'todos'])
          for (const fullLayouts of [
            undefined,
            ['month'],
            ['list', 'month'],
            ['column', 'grid'],
            ['list', 'todos'],
            ['column'],
            [],
          ])
            for (const viewIn of lists ? [undefined, 'full_size'] : [undefined])
              for (const [month, fullMonth] of [
                [undefined, undefined],
                [week, undefined],
                [week, { start: 'month' }],
                [undefined, { start: 'week' }],
              ]) {
                if ((month || fullMonth) && layouts && layouts.length !== 2) continue;
                const full = { view: fullView, layouts: fullLayouts, month: fullMonth };
                add(lists, view, layouts, viewIn, month, full);
              }
  // Every order of two or three layouts, odd counts of weeks, and a start only v8 has a name for.
  for (const lists of [false, true])
    for (const view of starts)
      for (const layouts of orders)
        for (const fullLayouts of [undefined, ['month', 'list'], ['todos', 'column', 'list']])
          for (const fullView of [undefined, 'list', 'month'])
            for (const [month, fullMonth] of [
              [undefined, undefined],
              [{ start: 'week', weeks: 2 }, { weeks: null }],
              [{ start: 'week', weeks: 2 }, { weeks: 3 }],
              [{ weeks: 4 }, { start: 'week' }],
              [{ start: 'week' }, { start: 'month', weeks: 3 }],
              [{ start: 'week', weeks: 0 }, undefined],
            ]) {
              const full = { view: fullView, layouts: fullLayouts, month: fullMonth };
              add(lists, view, layouts, undefined, month, full);
            }
  return made;
}

function weather(count) {
  const next = sequence(11);
  const pick = (values) => values[Math.floor(next() * values.length)];
  const forecast = (named) => ({
    ...(next() < named && { entity: pick(['weather.home', 'weather.lake', '']) }),
    ...(next() < 0.7 && { position: pick(['date', 'event', 'both', 'none', '', null]) }),
    ...(next() < 0.4 && { date: pick([{ show_low_temp: true }, { icon_size: '20px' }, {}]) }),
    ...(next() < 0.4 && { event: pick([{ show_temp: false }, { own_line: true }]) }),
  });
  return Array.from({ length: count }, () => {
    const made = card({ config_version: pick([undefined, 5, 6, 7]) });
    if (next() < 0.5) made.weather = forecast(0.6);
    if (next() < 0.5) made.weather_entity = pick(['weather.home', 'weather.other', '']);
    for (const block of BLOCKS) if (next() < 0.35) made[block] = { weather: forecast(0.1) };
    if (next() < 0.5) {
      made.overlay = {};
      if (next() < 0.5) made.overlay.weather = next() < 0.3 ? null : forecast(0.6);
      if (next() < 0.3) made.overlay.weather_entity = 'weather.big';
      for (const block of BLOCKS) {
        if (next() < 0.3) made.overlay[block] = { weather: forecast(0.1) };
      }
    }
    return JSON.parse(JSON.stringify(made));
  });
}

function days() {
  const counts = [undefined, 1, 14];
  const made = [];
  for (const view of [undefined, 'month', 'grid'])
    for (const root of counts)
      for (const list of counts)
        for (const fullView of [undefined, ...LAYOUTS, 'bogus'])
          for (const general of [undefined, 1, '1', true, null, 4])
            for (const [block, own] of [
              [undefined, undefined],
              ['list', 7],
              ['list', null],
              ['column', 1],
              ['time_grid', 1],
              ['time_grid', 5],
            ]) {
              const overlay = {
                ...(fullView && { view: fullView }),
                ...(general !== undefined && { days_to_show: general }),
                ...(block && { [block]: { days_to_show: own } }),
              };
              made.push(
                card({
                  ...(view && { view }),
                  ...(root && { days_to_show: root }),
                  ...(list && { list: { days_to_show: list } }),
                  overlay,
                }),
              );
            }
  return made;
}

function address() {
  const dates = [undefined, 'url', 'url+1', 'url-7', 'URL', 'today', '2026-12-01', 'start_of_week'];
  return dates.flatMap((start) =>
    dates.map((full) =>
      card({
        ...(start && { start_date: start }),
        overlay: { ...(full && { start_date: full }) },
      }),
    ),
  );
}

/** The sets, once made. */
let made;

/**
 * The generated cards.
 *
 * @param options - `every`, to take one card in so many of each set
 * @returns The cards, each named for its set and its place there, one in fifty of a set with what a
 *   device remembers: that follows from a card's sources and views, which few cards vary
 */
export function generatedCards({ every = 1 } = {}) {
  made ??= {
    random: random(13500),
    folds: folds(4000),
    places: places(),
    weather: weather(6000),
    days: days(),
    address: address(),
    newer: [9, 10, 99].map((version) => card({ config_version: version, view: 'month' })),
  };
  return Object.entries(made).flatMap(([set, cards]) =>
    cards.flatMap((each, at) =>
      at % every === 0
        ? [{ card: each, from: [`generated, ${set} ${at}`], memory: at % 50 === 0 }]
        : [],
    ),
  );
}
