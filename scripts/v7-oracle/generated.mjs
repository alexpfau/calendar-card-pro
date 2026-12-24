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
 * | `forecasts` | Every key of a forecast, wherever it is written, against another forecast full size |
 * | `emptied` | Blank, null and emptied blocks in `overlay`, over lines of the card's, with and without an obsolete version there |
 * | `found`   | Cards that a reader once drew otherwise, by hand                                    |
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

/** The toolbar's own way to full size, without which nobody sees what `overlay` says. */
const OPENS = { toolbar: { show: true, overlay: true } };

/** Every key of a forecast, by its part, each with values that aren't what it shows unwritten. */
const FORECAST_KEYS = ['date', 'event'].flatMap((part) =>
  Object.entries({ ...DEFAULTS.weather[part], color: '' }).map(([key, shipped]) => ({
    part,
    key,
    values: {
      boolean: [!shipped, null],
      number: [3, '2'],
      string: key === 'color' ? ['red', ''] : ['2em', 20],
    }[typeof shipped],
  })),
);

/**
 * One key of a forecast at a time, in each place one is written, with each thing `overlay` may say
 * beside it: nothing, the same entity, another one, no forecast, or its own.
 */
function forecasts() {
  const home = 'weather.home';
  const lake = 'weather.lake';
  const overlays = (own) => [
    undefined,
    { weather: { entity: home } },
    { weather: { entity: lake } },
    { weather: { entity: home, position: 'both', ...own } },
    { weather: null },
    { weather: '' },
    { weather_entity: lake },
    { weather_entity: '' },
    ...BLOCKS.flatMap((block) => [
      { [block]: { weather: { position: 'both' } } },
      { [block]: { weather: null } },
      { [block]: null },
      { [block]: { weather: { position: 'both', ...own } } },
    ]),
  ];
  const made = [];
  for (const { part, key, values } of FORECAST_KEYS) {
    for (const value of values) {
      const own = { [part]: { [key]: value } };
      const written = { position: 'both', ...own };
      // Before version 6 one forecast for every layout, and since then one in each.
      const cards = [
        { weather: { entity: home, ...written } },
        // Asleep on the card, under the forecast for every layout, and awake where that one goes.
        { weather: { entity: home }, time_grid: { weather: written } },
        ...BLOCKS.map((block) => ({ weather_entity: home, [block]: { weather: written } })),
        { weather_entity: home },
      ];
      for (const lines of cards)
        for (const overlay of overlays(own)) {
          made.push(card({ ...OPENS, ...lines, ...(overlay && { overlay }) }));
        }
    }
  }
  // A position as YAML may give it, which is no word.
  for (const position of [true, false, 'off', 0])
    for (const overlay of overlays({})) {
      made.push(
        card({ ...OPENS, weather: { entity: home, position }, ...(overlay && { overlay }) }),
        card({
          ...OPENS,
          weather_entity: home,
          list: { weather: { position } },
          ...(overlay && { overlay }),
        }),
      );
    }
  return made;
}

/**
 * What `overlay` empties, for options of every kind the layouts read each in a way of its own. One
 * card in three has a version there as well, some of them one v7.3 asks a newer version for.
 */
function emptied() {
  const values = {
    now_color: ['red', ''],
    today_indicator_position: ['10% 30%', ''],
    today_indicator: ['dot', 'none'],
    date_vertical_alignment: ['bottom', null],
    event_gap: ['9px', ''],
    event_background_opacity: [20, null],
    past_event_opacity: [30, ''],
    today_date_scale: [1.5, ''],
    countdown_max_days: [4, ''],
    show_week_numbers: ['iso', null],
    days_to_show: [5, null],
    min_days_to_show: [3, null],
    min_day_width: [90, ''],
    min_days_fallback: ['cramp', null],
    card_height: ['400px', ''],
    compact_card_height: ['300px', null],
    narrow_card_height: ['300px', null],
    day_line: [false, 'auto'],
    show_past_events: [true, null],
  };
  const versions = [99, 5, undefined, 8, 7, 'x', null];
  const made = [];
  for (const [option, [value, blank]] of Object.entries(values))
    for (const block of BLOCKS) {
      const view = block === 'time_grid' ? 'grid' : block;
      for (const [root, own] of [
        [undefined, value],
        [blank, value],
        [value, undefined],
        [value, blank],
      ])
        for (const over of [null, '', {}, { [option]: null }, { [option]: '' }, []])
          for (const lists of [false, true]) {
            const versioned = made.length % 3 === 0;
            const version = versions[(made.length / 3) % versions.length];
            made.push(
              card(
                {
                  ...OPENS,
                  today_indicator: 'dot',
                  ...(root !== undefined && { [option]: root }),
                  ...(own !== undefined && { [block]: { [option]: own } }),
                  overlay: {
                    view,
                    [block]: over,
                    ...(versioned && version !== undefined && { config_version: version }),
                  },
                },
                lists,
              ),
            );
          }
    }
  return made;
}

/** Cards a reader drew otherwise than v7.3, found by hand, each as its report has it. */
function found() {
  const old = { entities: ['calendar.anna'], ...OPENS };
  const home = { entity: 'weather.home' };
  const colored = { weather: { date: { color: 'red' } } };
  const cards = [
    { time_grid: colored, overlay: { weather: home } },
    { weather: { ...home, date: { color: 'red' } }, overlay: { weather: home } },
    {
      weather: { ...home, date: { color: 'red' } },
      overlay: { weather: { entity: 'weather.lake' } },
    },
    {
      time_grid: { weather: { position: 'event', event: { color: 'red' } } },
      overlay: { weather: { ...home, position: 'event' } },
    },
    {
      weather: home,
      weather_entity: 'weather.home',
      time_grid: { weather: { position: 'date', date: { color: 'red' } } },
      overlay: { weather: null },
    },
    {
      todo_lists: ['todo.anna'],
      today_indicator: 'dot',
      list: { today_indicator_position: '10% 30%' },
      overlay: { view: 'list', list: null },
    },
    { now_color: '', column: { now_color: 'red' }, overlay: { column: { now_color: '' } } },
    { now_color: '', column: { now_color: 'red' }, overlay: { column: null } },
    { now_color: '', column: { now_color: 'red' }, overlay: { column: '' } },
    { column: { min_days_to_show: 3 }, overlay: { column: null } },
    { compact_card_height: '300px', list: { compact_card_height: null } },
    { weather: { ...home, position: true } },
  ].map((lines) => ({ type: 'custom:calendar-card-pro', ...old, ...lines }));
  // What stands beside profiles in the words of an older card, and a new block that is none.
  return [
    ...cards,
    ...[[], null, ['wrong']].map((identities) => card({ identities })),
    card({ agenda: 'orange' }),
  ];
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
    forecasts: forecasts(),
    emptied: emptied(),
    found: found(),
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
