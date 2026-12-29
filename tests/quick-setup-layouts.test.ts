/**
 * What Quick Setup's Layouts and Taps steps write, and what its review lists of it (backlog item
 * 791): the answers in the YAML's own words, no line where a story says the same anyway, and every
 * written setting under the page that changes it later.
 */

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { CURRENT_CONFIG_VERSION, resolveToolbar } from '../src/config/config';
import { LAYOUT_NAMES } from '../src/config/v8/layouts';
import { layoutModes } from '../src/config/v8/resolve';
import { misplacedIn } from '../src/rendering/editor/misplaced';
import * as Profiles from '../src/rendering/editor/profiles';
import {
  type QuickSetupAnswers,
  type SharedAnswers,
  asNarrow,
  buildQuickSetupConfig,
  dayTapsFor,
  initialAnswers,
  modesToOpenIn,
  narrowOpensIn,
  replacements,
  settledMinutes,
  showsWholeYear,
  withDevices,
  withLayout,
  withMinutes,
  withNarrow,
} from '../src/rendering/editor/quick-setup';
import {
  otherWritten,
  placeOf,
  startPlace,
  yamlText,
} from '../src/rendering/editor/quick-setup-review';
import { STORIES, type StoryId } from '../src/rendering/editor/stories';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';

type Raw = Record<string, unknown>;

const CARD: Raw = {
  type: 'custom:calendar-card-pro',
  config_version: CURRENT_CONFIG_VERSION,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};
const LISTS: Raw = {
  ...CARD,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.chores'] }],
};
const open = (raw: Raw): Raw => Profiles.open(raw).working;

/** The YAML a card is left with once a story's answers are changed. */
function written(
  raw: Raw,
  story: StoryId,
  change: (answers: QuickSetupAnswers, opening: Raw) => QuickSetupAnswers = (answers) => answers,
): Raw {
  const opening = open(raw);
  const answers = change(initialAnswers(opening, story, {}), opening);
  return Profiles.toNested(buildQuickSetupConfig(opening, answers));
}

describe('what a wide card opens in', () => {
  it('starts at what each story opens in, which then writes nothing new', () => {
    const starts = STORIES.map(({ id }) => {
      const { layout, mode } = initialAnswers(open(CARD), id, {});
      return `${id}: ${layout} · ${mode}`;
    });
    expect(starts).toEqual([
      'simple_agenda: agenda · column_list',
      'family_hub: time_grid · days',
      'team_and_todos: agenda · day_cards',
      'year_on_the_wall: year · planner',
      'small_card_big_picture: agenda · column_list',
      'now_and_next: agenda · column_list',
      'birthdays_and_holidays: agenda · column_list',
      'house_log: agenda · column_list',
    ]);
  });

  it('writes the layout and the mode picked, beside what the story says of that layout', () => {
    const month = written(CARD, 'family_hub', (answers, opening) =>
      withLayout(opening, answers, 'month'),
    );
    // The Hub's Month is Weeks, and stays so until another mode is picked.
    expect(month).toMatchObject({ view: 'month', month: { mode: 'weeks' } });

    const full = written(CARD, 'family_hub', (answers, opening) => ({
      ...withLayout(opening, answers, 'month'),
      mode: 'full_month',
    }));
    // Full Month is what Month opens in by itself.
    expect(full.view).toBe('month');
    expect(full).not.toHaveProperty('month');

    const cards = written(CARD, 'simple_agenda', (answers) => ({ ...answers, mode: 'day_cards' }));
    expect(cards).not.toHaveProperty('view');
    expect(cards.agenda).toEqual({ mode: 'day_cards', scroll: 'off' });

    const agenda = written(CARD, 'family_hub', (answers, opening) =>
      withLayout(opening, answers, 'agenda'),
    );
    expect(agenda).not.toHaveProperty('view');
  });

  it('opens in Year in the mode picked, keeping what the card says of Year', () => {
    const raw = { ...CARD, year: { sources: ['anna'], modes: ['planner', 'dates'] } };
    const opening = open(raw);
    const answers = withLayout(opening, initialAnswers(opening, 'family_hub', {}), 'year');
    // A list of modes the card has stays, so only its modes are asked about.
    expect(modesToOpenIn(opening, answers)).toEqual(['planner', 'dates']);
    expect(written(raw, 'family_hub', () => ({ ...answers, mode: 'dates' }))).toMatchObject({
      view: 'year',
      year: { sources: ['anna'], modes: ['planner', 'dates'], mode: 'dates' },
    });
    // Left alone, Year stays as it was written, whatever the story.
    expect(written(raw, 'simple_agenda').year).toEqual(raw.year);
  });
});

describe('every start a story can be given', () => {
  it.each(STORIES.map(({ id }) => id))(
    'opens where it was told, and leaves no notice, for %s',
    (id) => {
      const opening = open(CARD);
      const starts = LAYOUT_NAMES.flatMap((layout) => {
        const answers = withLayout(opening, initialAnswers(opening, id, {}), layout);
        return modesToOpenIn(opening, answers).map((mode) => ({ ...answers, mode }));
      });
      // Four of Agenda's, Grid's two, three of Month's and three of Year's.
      expect(starts).toHaveLength(12);
      for (const answers of starts) {
        const yaml = Profiles.toNested(buildQuickSetupConfig(opening, answers));
        const at = `${answers.layout} ${answers.mode}`;
        expect(yaml.view ?? 'agenda', at).toBe(answers.layout);
        expect(layoutModes(yaml, answers.layout).opens, at).toBe(answers.mode);
        // As the editor opens it again: no line it would name as one the card ignores.
        expect(misplacedIn(Profiles.open(yaml).working), at).toEqual([]);
      }
    },
  );
});

describe('a wall', () => {
  const YEAR: Raw = {
    ...CARD,
    profiles: [
      { id: 'anna', calendars: ['calendar.anna'] },
      { id: 'ben', calendars: ['calendar.ben'] },
    ],
    year: {
      sources: ['anna'],
      max_rows: 6,
      start_month: 1,
      dates: { show_countdown: true },
      month_columns: { start_month: 'current' },
    },
  };

  it('reads the whole week where the Family Hub opens in Column List, and compares days in Day Cards', () => {
    const agenda = (mode: 'list' | 'column_list' | 'day_cards') =>
      written(CARD, 'family_hub', (answers, opening) => ({
        ...withLayout(opening, answers, 'agenda'),
        mode,
      })).agenda as Raw;
    expect(agenda('column_list')).toMatchObject({
      list: { days_to_show: 3 },
      column_list: { days_to_show: 7 },
    });
    expect(agenda('list')).not.toHaveProperty('column_list');
    expect(agenda('day_cards')).toMatchObject({ lanes: true, list: { days_to_show: 3 } });
    // The card's own seven days.
    expect(written(CARD, 'family_hub').days_to_show).toBe(7);
  });

  it('writes the mode for how the screen hangs, and January only where it was picked', () => {
    expect(written(CARD, 'year_on_the_wall')).toMatchObject({
      view: 'year',
      // Hung across, all twelve months stay in view.
      year: { mode: 'planner', planner: { scroll: 'off' } },
    });
    expect(
      written(CARD, 'year_on_the_wall', (answers) => ({
        ...answers,
        mode: 'month_columns',
        firstMonth: 'january',
      })).year,
    ).toEqual({ mode: 'month_columns', month_columns: { months: 12 }, start_month: 'january' });
  });

  it('starts from the card’s own year, and lists what of it goes', () => {
    const opening = open(YEAR);
    const answers = initialAnswers(opening, 'year_on_the_wall', {});
    expect([answers.sources, answers.firstMonth]).toEqual([['anna'], 'january']);
    const built = buildQuickSetupConfig(opening, answers);
    expect(Profiles.toNested(built).year).toEqual({
      mode: 'planner',
      planner: { scroll: 'off' },
      sources: ['anna'],
      start_month: 'january',
      // One mode's own line stays, as another layout's does.
      month_columns: { start_month: 'current' },
    });
    expect(replacements(opening, built).map(({ line }) => line.text)).toEqual(
      expect.arrayContaining(['year.max_rows', 'year.dates.show_countdown']),
    );
  });

  it('fits a wall’s twelve months over a scroll the card asked for, and lists that it does', () => {
    const opening = open({ ...YEAR, year: { mode: 'planner', planner: { scroll: 'auto' } } });
    const built = buildQuickSetupConfig(opening, initialAnswers(opening, 'year_on_the_wall', {}));
    expect(Profiles.toNested(built).year).toMatchObject({ planner: { scroll: 'off' } });
    expect(showsWholeYear(built)).toBe(true);
    expect(replacements(opening, built).map(({ line }) => line.text)).toContain(
      'year.planner.scroll',
    );
    // Another story leaves it as written.
    expect(written({ ...YEAR, year: { planner: { scroll: 'auto' } } }, 'family_hub').year).toEqual({
      planner: { scroll: 'auto' },
    });
  });

  it('leaves the year of every other story alone, but for the calendars it was asked for', () => {
    expect(written(YEAR, 'family_hub').year).toEqual(YEAR.year);
    expect(
      written(YEAR, 'family_hub', (answers) => ({ ...answers, sources: ['calendar.ben'] })).year,
    ).toEqual({ ...(YEAR.year as Raw), sources: ['calendar.ben'] });
  });

  it('drops a calendar from the year’s once it is taken off the card', () => {
    const year = (sources: string[]) =>
      written(YEAR, 'year_on_the_wall', (answers) => ({
        ...answers,
        calendars: ['calendar.ben'],
        sources,
      })).year as Raw;
    expect(year(['anna', 'calendar.ben']).sources).toEqual(['calendar.ben']);
    // None left is a year of every calendar, and a name the card never knew stays as written.
    expect(year(['anna'])).not.toHaveProperty('sources');
    expect(year(['anna', 'grandma', 'ben']).sources).toEqual(['grandma', 'ben']);
  });

  it('keeps the devices a card names, and lists a return that goes', () => {
    const devices = [{ condition: 'user', users: ['wall'] }];
    const card = { ...CARD, idle_return: { minutes: 5, to: ['today'], devices } };
    const opening = open(card);
    const answers = initialAnswers(opening, 'family_hub', {});
    expect(answers.shared).toMatchObject({ everyDevice: false, idleReturn: card.idle_return });
    const none = withDevices(opening, answers.shared!, true);
    expect(none.idleReturn).toEqual({ minutes: 5, to: ['today'], devices: 'all' });
    // Only those it names, after every device, brings the card's own conditions back.
    expect(withDevices(opening, none, false).idleReturn).toEqual(card.idle_return);

    const built = buildQuickSetupConfig(opening, {
      ...answers,
      shared: { ...answers.shared!, idleReturn: { to: ['today'], devices } },
    });
    expect(built).not.toHaveProperty('idle_return');
    expect(replacements(opening, built).map(({ line }) => line.text)).toContain(
      'idle_return.minutes',
    );
    // A story for no shared screen asks nothing of it, so it stays.
    expect(written(card, 'simple_agenda').idle_return).toEqual(card.idle_return);
  });

  it('takes a lock on Grid’s lanes off where someone said so', () => {
    const card = { ...CARD, time_grid: { lanes_switch: false } };
    const grid = (locked: boolean) =>
      written(card, 'family_hub', (answers) => ({
        ...answers,
        shared: { ...answers.shared!, lanesLocked: locked },
      })).time_grid as Raw;
    expect(initialAnswers(open(card), 'family_hub', {}).shared!.lanesLocked).toBe(true);
    expect(grid(true).lanes_switch).toBe(false);
    expect(grid(false)).not.toHaveProperty('lanes_switch');
  });

  it('keeps a lock on the lanes of Grid, and names the one at full size it takes away', () => {
    const lock = { time_grid: { lanes_switch: false } };
    for (const story of ['family_hub', 'year_on_the_wall'] as const) {
      const opening = open({ ...CARD, ...lock, overlay: lock });
      const built = buildQuickSetupConfig(opening, initialAnswers(opening, story, {}));
      const { time_grid, overlay } = Profiles.toNested(built) as { time_grid: Raw; overlay?: Raw };
      expect([time_grid.lanes_switch, overlay], story).toEqual([false, undefined]);
      const taken = replacements(opening, built).map(({ line }) => line.text);
      expect(taken, story).toContain('overlay.time_grid.lanes_switch');
      expect(taken, story).not.toContain('time_grid.lanes_switch');
    }
  });

  it('goes back to the minutes from before the typing where the card can’t go by them', () => {
    const { shared } = initialAnswers(
      open({ ...CARD, idle_return: { minutes: 5, devices: 'all' } }),
      'family_hub',
      {},
    );
    const type = (from: SharedAnswers, ...typed: unknown[]) => typed.reduce(withMinutes, from);
    // As a browser reports 1.5 typed over 5, key by key.
    const refused = type(shared!, 1, undefined, 1.5);
    expect(refused).toMatchObject({ refused: 1.5, idleReturn: { minutes: 5, devices: 'all' } });
    expect(settledMinutes(refused)).toEqual(shared);
    for (const each of [0, -3]) expect(type(shared!, each).idleReturn.minutes).toBe(5);
    expect(settledMinutes(type(shared!, 1, 12)).idleReturn.minutes).toBe(12);
    // Emptied, it is off, as asked.
    expect(settledMinutes(type(refused, undefined)).idleReturn.minutes).toBeUndefined();
  });
});

describe('what a narrow card opens in', () => {
  it('is drawn and named as the card reads it, a mode its layout does not offer included', () => {
    const card = {
      ...CARD,
      year: { modes: ['planner'] },
      narrow: { below: 400, view: 'year', mode: 'month_columns' },
    };
    const opening = open(card);
    const built = buildQuickSetupConfig(opening, initialAnswers(opening, 'family_hub', {}));
    expect(narrowOpensIn(built)).toEqual({ view: 'year', mode: 'month_columns' });
    const drawn = Profiles.toNested(asNarrow(built));
    expect(drawn).not.toHaveProperty('narrow');
    expect(drawn.view).toBe('year');
    expect(layoutModes(drawn, 'year')).toMatchObject({
      opens: 'month_columns',
      offered: ['planner', 'month_columns'],
    });
    // What Apply writes keeps both as they were.
    expect(Profiles.toNested(built)).toMatchObject({ narrow: card.narrow, year: card.year });

    // A card with a line for narrow and no start of its own opens as a wide one.
    const same = open({ ...CARD, narrow: { below: 400 } });
    const plain = buildQuickSetupConfig(same, initialAnswers(same, 'family_hub', {}));
    expect(narrowOpensIn(plain)).toBeUndefined();
    expect(asNarrow(plain)).toBe(plain);
  });

  it('writes the layout, then its mode, and nothing for the same as a wide card', () => {
    const grid = written(CARD, 'family_hub', (answers) => ({
      ...answers,
      ...withNarrow(answers, { view: 'grid', mode: 'same' }),
    }));
    expect(grid.narrow).toEqual({ view: 'time_grid' });

    const day = written(CARD, 'family_hub', (answers) => {
      const first = { ...answers, ...withNarrow(answers, { view: 'grid', mode: 'same' }) };
      return { ...first, ...withNarrow(first, { view: 'grid', mode: 'day' }) };
    });
    expect(day.narrow).toEqual({ view: 'time_grid', mode: 'day' });

    // Another layout has modes of its own, so the one picked before goes.
    const list = written(CARD, 'family_hub', (answers) => {
      const first = { ...answers, narrow: { view: 'time_grid', mode: 'day', below: 500 } };
      return { ...first, ...withNarrow(first, { view: 'agenda', mode: 'day' }) };
    });
    expect(list.narrow).toEqual({ view: 'agenda', below: 500 });

    expect(written(CARD, 'family_hub')).not.toHaveProperty('narrow');
  });

  it('starts at the card’s own, and lists it as replaced once it is answered otherwise', () => {
    const raw = { ...CARD, narrow: { view: 'agenda', mode: 'list' } };
    const opening = open(raw);
    const answers = initialAnswers(opening, 'family_hub', {});
    expect(answers.narrow).toEqual({ view: 'agenda', mode: 'list' });
    expect(written(raw, 'family_hub').narrow).toEqual({ view: 'agenda', mode: 'list' });

    const same = { ...answers, ...withNarrow(answers, { view: 'same', mode: 'list' }) };
    const built = buildQuickSetupConfig(opening, same);
    expect(Profiles.toNested(built)).not.toHaveProperty('narrow');
    expect(
      replacements(opening, built)
        .filter(({ line }) => line.path[0] === 'narrow')
        .map(({ line, next }) => [line.text, next]),
    ).toEqual([
      ['narrow.view', undefined],
      ['narrow.mode', undefined],
    ]);
  });
});

describe('the layouts the switcher offers', () => {
  it('writes the list, every layout as no list, and keeps the start among them', () => {
    const two = written(CARD, 'family_hub', (answers) => ({
      ...answers,
      layouts: ['time_grid', 'month'],
    }));
    expect(two.views).toEqual(['time_grid', 'month']);

    const all = written(CARD, 'family_hub', (answers) => ({
      ...answers,
      layouts: ['year', 'agenda', 'time_grid', 'month'],
    }));
    expect(all).not.toHaveProperty('views');

    const moved = written(CARD, 'family_hub', (answers, opening) =>
      withLayout(opening, { ...answers, layouts: ['time_grid', 'month'] }, 'agenda'),
    );
    expect(moved.views).toEqual(['time_grid', 'month', 'agenda']);
  });

  it('offers To-do as told on a card with lists, over what the card said before', () => {
    const every = ['agenda', 'time_grid', 'month', 'year'] as const;
    const offering = (raw: Raw, layouts: QuickSetupAnswers['layouts']) =>
      written(raw, 'family_hub', (answers) => ({ ...answers, layouts }));

    expect(offering(LISTS, [...every]).views).toEqual([...every]);
    expect(offering(LISTS, [...every, 'todos'])).not.toHaveProperty('views');
    expect(offering(LISTS, ['time_grid', 'todos']).views).toEqual(['time_grid', 'todos']);
    // A card that kept To-do for full size offers it on the card again once told to.
    const kept = { ...LISTS, views: [...every], overlay: { views: [...every, 'todos'] } };
    expect(offering(kept, [...every, 'todos'])).not.toHaveProperty('views');
    // Nobody asked: the card's own choice stands.
    expect(offering(kept, undefined).views).toEqual([...every]);
  });
});

describe('a press on a day', () => {
  it('offers the card’s own tap only where the story has one', () => {
    const own = STORIES.filter(({ id }) => dayTapsFor(id).includes('card')).map(({ id }) => id);
    expect(own).toEqual([
      'simple_agenda',
      'small_card_big_picture',
      'now_and_next',
      'birthdays_and_holidays',
    ]);
    for (const id of own) expect(initialAnswers(open(CARD), id, {}).dayTap, id).toBe('card');
    expect(initialAnswers(open(CARD), 'family_hub', {}).dayTap).toBe('open-day');
    expect(initialAnswers(open(CARD), 'house_log', {}).dayTap).toBe('open-day');
  });

  it('leaves Add Event in Family Hub’s toolbar, the way to a new event there', () => {
    const { toolbar, ...card } = written(CARD, 'family_hub', (answers) => answers);
    expect(card).not.toHaveProperty('day_tap_action');
    expect(resolveToolbar({ toolbar } as never)).toMatchObject({ show: true, addEvent: true });
  });

  it('writes Open Day only over a tap of the card’s, and the others always', () => {
    const tap = (story: StoryId, dayTap: QuickSetupAnswers['dayTap']) =>
      written(CARD, story, (answers) => ({ ...answers, dayTap })).day_tap_action;
    expect(tap('family_hub', 'open-day')).toBeUndefined();
    expect(tap('family_hub', 'day-panel')).toEqual({ action: 'day-panel' });
    // Without the line, a day of this card would open the card full size.
    expect(tap('simple_agenda', 'open-day')).toEqual({ action: 'open-day' });
    expect(tap('simple_agenda', 'card')).toBeUndefined();
  });
});

describe('what the review lists', () => {
  const words = (place: ReadonlyArray<string>) =>
    place
      .map((key) => (EDITOR_STRINGS as Record<string, string>)[key] ?? `no string: ${key}`)
      .join(' › ');

  it('names the page of every answer', () => {
    expect([
      words(startPlace()),
      ...[
        'card:narrow.view',
        'content:days_to_show',
        'card:title',
        'card:toolbar.show',
        'weather:weather_entity',
        'actions:event_tap_action',
        'actions:day_tap_action',
        'actions:overlay.view',
      ].map((field) => words(placeOf(field))),
    ]).toEqual([
      'Opening & Switching › Start & Layout Switcher',
      'Opening & Switching › Start & Layout Switcher',
      'Layouts › How It Opens',
      'Whole Card › Card & Header',
      'Whole Card › Card & Header',
      'Whole Card › Events, Weather & Language',
      'Whole Card › Taps & Refresh',
      'Whole Card › Taps & Refresh',
      'Opening & Switching › Full-Size Settings',
    ]);
  });

  it.each(STORIES.map(({ id }) => id))('leaves out no line %s writes', (id) => {
    const opening = open(CARD);
    const built = buildQuickSetupConfig(opening, {
      ...initialAnswers(opening, id, {}),
      weather: 'weather.home',
    });
    const listed = otherWritten(built);
    for (const { line, place } of listed) expect(place, line.text).not.toEqual([]);

    // Every line of the YAML is one the review's rows say, or one listed under its page.
    const said =
      /^(type|config_version|profiles|title|weather_entity|view|narrow|toolbar|event_tap_action|day_tap_action|tap_action|event_hold_action)\b/;
    const lines = (value: unknown, path: string): string[] =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.entries(value).flatMap(([key, inner]) =>
            lines(inner, path ? `${path}.${key}` : key),
          )
        : [path];
    const texts = listed.map(({ line }) => line.text);
    const missing = lines(Profiles.toNested(built), '').filter(
      (line) =>
        !said.test(line) &&
        // The year's own row says it.
        !(line === 'year.planner.scroll' && showsWholeYear(built)) &&
        !texts.some((text) => line === text || line.startsWith(`${text}.`)),
    );
    expect(missing).toEqual([]);
  });

  it('writes the YAML so that it reads back as the same card', () => {
    const odd: Raw = {
      type: 'custom:calendar-card-pro',
      start_time: '07:00',
      title: 'Anna’s week: at home',
      label: "it's #1",
      blocklist: '^(?:Bin|Trash)$',
      on: 'off',
      count: '12',
      color: '#ff6c92',
      gap: '4px',
      empty: '',
      none: null,
      lines: 'one\ntwo',
      trail: 'a:',
      list: [],
      block: {},
      nested: [{ entity: 'calendar.anna', filters: ['a', { b: 1 }] }, ['x', 'y'], true],
    };
    expect(parse(yamlText(odd))).toEqual(odd);
    const card = written(CARD, 'family_hub');
    expect(parse(yamlText(card))).toEqual(card);
    expect(yamlText(card)).toContain('type: custom:calendar-card-pro\n');
    expect(yamlText(card)).toContain("start_time: '07:00'\n");
  });
});
