/**
 * `buildQuickSetupConfig` and the answers Quick Setup starts from (backlog item 188).
 *
 * Outputs are pinned whole: Quick Setup rewrites a card's YAML, so a key it should have kept,
 * dropped or replaced is the defect, and only a comparison of the whole result sees all three.
 */
import { describe, expect, it } from 'vitest';

import { CURRENT_CONFIG_VERSION, pickerStarter } from '../src/config/config';
import { migrate } from '../src/config/migrate';
import { opensFullSize } from '../src/rendering/editor/full-size';
import * as Profiles from '../src/rendering/editor/profiles';
import {
  type QuickSetupAnswers,
  answersForStory,
  buildQuickSetupConfig,
  carryTodoChoices,
  initialAnswers,
  isFreshCard,
  replacements,
  startedWith,
  storyColors,
  withPeople,
} from '../src/rendering/editor/quick-setup';
import { withCalendars } from '../src/rendering/editor/quick-setup-people';
import { STORIES, type StoryId, storyById } from '../src/rendering/editor/stories';

/** A configuration as the editor holds it once open (`profiles.ts` › `open`). */
const opened = (raw: Record<string, unknown>) => Profiles.open(raw).working;
/** The profiles a build writes, as the YAML holds them. */
const profilesOf = (built: Record<string, unknown>) => Profiles.toNested(built).profiles;
/** Home Assistant with a name for each calendar, which a new profile's id is made of. */
const hass = {
  states: Object.fromEntries(
    ['Anna', 'Ben', 'Family'].map((name) => [
      `calendar.${name.toLowerCase()}`,
      { attributes: { friendly_name: name } },
    ]),
  ),
} as never;
/** The answers with these calendars, each somebody's, as a story that asks who uses the card has them. */
const holding = (answers: QuickSetupAnswers, calendars: string[]): QuickSetupAnswers =>
  withPeople(answers, withCalendars(answers.members, calendars));

const OPENING: Record<string, unknown> = {
  type: 'custom:calendar-card-pro',
  config_version: CURRENT_CONFIG_VERSION,
  title: 'Our Week',
  entities: [
    'calendar.anna',
    { entity: 'calendar.ben', accent_color: '#123456' },
    { entity: 'calendar.anna', event_type: 'all_day' },
    'calendar.leo',
  ],
  show_location: false,
  column: { min_day_width: '100px' },
  grid_options: { columns: 'full', rows: 'auto' },
  view_layout: { position: 'main' },
  card_mod: { style: 'ha-card { border: none; }' },
  _description: 'from the picker',
};

type Raw = Record<string, unknown>;
const ONE_WEATHER = { 'weather.home': {}, 'calendar.anna': {} };

describe('buildQuickSetupConfig', () => {
  it('uses the story’s colors when a user chooses calendars that the picker suggested', () => {
    const opening = opened(pickerStarter(['calendar.anna', 'calendar.ben']));
    const answers = initialAnswers(opening, 'family_hub', {});
    expect(answers.calendars).toEqual([]);
    // The picker's own go with its suggestion; Anna's is new, in the story's color.
    expect(
      profilesOf(buildQuickSetupConfig(opening, holding(answers, ['calendar.anna']), { hass })),
    ).toEqual([{ id: 'anna', color: '#ff6c92', calendars: ['calendar.anna'] }]);
  });

  it('writes the profiles in the order the calendars were picked, each in the story’s color', () => {
    // A card from the picker as it writes it now, and as the v7.2 betas wrote it, the color on
    // the calendar (backlog item 895).
    const now = pickerStarter(['calendar.ben', 'calendar.family']);
    // The betas knew no columns.
    const before = { ...now };
    delete before.agenda;
    const beta = {
      ...before,
      profiles: [
        { calendars: [{ entity: 'calendar.ben', color: '#1e88e5' }] },
        { calendars: [{ entity: 'calendar.family', color: '#f4511e' }] },
      ],
    };
    for (const written of [now, beta]) {
      const opening = opened(written);
      expect(startedWith(opening)).toEqual(['calendar.ben', 'calendar.family']);
      const calendars = ['calendar.anna', 'calendar.ben', 'calendar.family'];
      const hub = initialAnswers(opening, 'family_hub', {});
      expect(profilesOf(buildQuickSetupConfig(opening, holding(hub, calendars), { hass }))).toEqual(
        [
          { id: 'anna', color: '#ff6c92', calendars: ['calendar.anna'] },
          { id: 'ben', color: '#03a9f4', calendars: ['calendar.ben'] },
          { id: 'family', color: '#66bb6a', calendars: ['calendar.family'] },
        ],
      );
      // A story with no colors leaves Automatic to choose, not the picker's preview colors.
      const agenda = initialAnswers(opening, 'simple_agenda', {});
      expect(profilesOf(buildQuickSetupConfig(opening, { ...agenda, calendars }))).toEqual([
        { id: 'anna', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'family', calendars: ['calendar.family'] },
      ]);
    }
  });

  describe('a card the v7.1 picker started, saved untouched (backlog item 899)', () => {
    /** The card picker's starter exactly as v7.1.0 wrote it, before profiles. */
    const V71: Record<string, unknown> = {
      type: 'custom:calendar-card-pro',
      config_version: 6,
      entities: [
        { entity: 'calendar.ben', accent_color: '#1e88e5' },
        { entity: 'calendar.family', accent_color: '#f4511e' },
      ],
      days_to_show: 3,
      toolbar: { show: true, refresh: false },
      event_gap: '3px',
      event_spacing: '3px',
      event_background_opacity: 12,
      vertical_line_width: '3px',
      show_location: false,
      day_font_size: '24px',
      _ccp_picker_calendar: ['calendar.ben', 'calendar.family'],
    };
    const upgraded = migrate(V71).config;

    it('is fresh as written and as the editor opens it, through the upgrade', () => {
      // The upgrade moves each color to the profile and keeps each calendar's look.
      expect(upgraded.profiles).toEqual([
        {
          id: 'ben',
          color: '#1e88e5',
          calendars: [{ entity: 'calendar.ben', show_avatar: false }],
        },
        {
          id: 'family',
          color: '#f4511e',
          calendars: [{ entity: 'calendar.family', show_avatar: false }],
        },
      ]);
      for (const written of [V71, opened(V71)]) {
        expect(isFreshCard(written)).toBe(true);
        expect(startedWith(written)).toEqual(['calendar.ben', 'calendar.family']);
      }
    });

    it('is not fresh once the upgrade is saved back, as a current starter told to hide initials is not', () => {
      // Saved back, the upgrade reads exactly as a current starter whose calendars were each told
      // to hide their initials, which someone did on purpose.
      const now = pickerStarter(['calendar.ben', 'calendar.family']);
      const hiding = {
        ...now,
        profiles: (now.profiles as Array<Record<string, unknown>>).map((profile) => ({
          ...profile,
          calendars: (profile.calendars as string[]).map((entity) => ({
            entity,
            show_avatar: false,
          })),
        })),
      };
      const one = pickerStarter(['calendar.ben']);
      const hidingOne = {
        ...one,
        profiles: [
          { color: '#1e88e5', calendars: [{ entity: 'calendar.ben', show_avatar: false }] },
        ],
      };
      for (const written of [
        upgraded,
        hiding,
        hidingOne,
        migrate({
          ...V71,
          entities: [(V71.entities as unknown[])[0]],
          _ccp_picker_calendar: ['calendar.ben'],
        }).config,
      ]) {
        expect(isFreshCard(written)).toBe(false);
        expect(startedWith(written)).toEqual([]);
        expect(startedWith(opened(written))).toEqual([]);
      }
    });

    it.each<[string, (card: Record<string, unknown>) => Record<string, unknown>]>([
      ['a style changed', (card) => ({ ...card, event_gap: '4px' })],
      ['an option added', (card) => ({ ...card, show_past_events: true })],
      [
        'a color changed',
        (card) => ({
          ...card,
          entities: [
            { entity: 'calendar.ben', accent_color: '#000000' },
            { entity: 'calendar.family', accent_color: '#f4511e' },
          ],
        }),
      ],
      [
        'a calendar given an option',
        (card) => ({
          ...card,
          entities: [
            { entity: 'calendar.ben', accent_color: '#1e88e5', show_location: true },
            { entity: 'calendar.family', accent_color: '#f4511e' },
          ],
        }),
      ],
      [
        'its calendars reordered',
        (card) => ({ ...card, entities: [...(card.entities as unknown[])].reverse() }),
      ],
    ])('is not fresh with %s', (_name, edit) => {
      const edited = edit(V71);
      for (const written of [edited, opened(edited)]) {
        expect(isFreshCard(written)).toBe(false);
        expect(startedWith(written)).toEqual([]);
      }
    });

    it('builds a story with the story’s colors and every profile’s initials', () => {
      for (const opening of [opened(V71)]) {
        const calendars = ['calendar.anna', 'calendar.ben', 'calendar.family'];
        const hub = initialAnswers(opening, 'family_hub', {});
        expect(hub.calendars).toEqual([]);
        expect(
          profilesOf(buildQuickSetupConfig(opening, holding(hub, calendars), { hass })),
        ).toEqual([
          { id: 'anna', color: '#ff6c92', calendars: ['calendar.anna'] },
          { id: 'ben', color: '#03a9f4', calendars: ['calendar.ben'] },
          { id: 'family', color: '#66bb6a', calendars: ['calendar.family'] },
        ]);
      }
    });
  });

  it.each([
    ['todo_lists', ['todo.chores']],
    ['todos', { sidebar: 'open' }],
  ])('keeps the picker calendars after %s is added in YAML', (key, value) => {
    const opening = opened({ ...pickerStarter(['calendar.anna', 'calendar.ben']), [key]: value });
    const answers = initialAnswers(opening, 'simple_agenda', {});
    expect(isFreshCard(opening)).toBe(false);
    expect(startedWith(opening)).toEqual([]);
    expect(answers.calendars).toEqual(['calendar.anna', 'calendar.ben']);
    const built = buildQuickSetupConfig(opening, answers);
    expect(profilesOf(built)).toEqual(profilesOf(opening));
    // A list sits under a profile in the YAML now; the todos: block stays at the top.
    if (key === 'todo_lists') {
      const lists = (profilesOf(built) as Array<{ todo_lists?: unknown[] }>).flatMap(
        (profile) => profile.todo_lists ?? [],
      );
      expect(lists.map((list) => Profiles.entityOf(list))).toEqual(value);
    } else expect(Profiles.toNested(built)[key]).toEqual(value);
  });

  it('builds the Family Hub on this card’s calendars, keeping what the card does not own', () => {
    const opening = opened(OPENING);
    const answers = initialAnswers(opening, 'family_hub', ONE_WEATHER);

    expect(Profiles.toNested(buildQuickSetupConfig(opening, answers))).toEqual({
      type: 'custom:calendar-card-pro',
      config_version: CURRENT_CONFIG_VERSION,
      title: 'Our Week',
      view: 'time_grid',
      days_to_show: 7,
      event_gap: '4px',
      filter_duplicates: true,
      duplicate_accent_color: '#ffb74d',
      weather_entity: 'weather.home',
      toolbar: { show: true, legend: 'chips', reset: true },
      // Events open their details by default, and a day opens, so neither has a line.
      now_next: true,
      // One profile per calendar, each block kept; the story's colors go on the profiles whose
      // calendar had none, and Ben keeps his own.
      profiles: [
        {
          id: 'anna',
          color: '#ff6c92',
          calendars: [
            { entity: 'calendar.anna', show_avatar: false },
            { entity: 'calendar.anna', show_avatar: false, event_type: 'all_day' },
          ],
        },
        {
          id: 'ben',
          color: '#123456',
          calendars: [{ entity: 'calendar.ben', show_avatar: false }],
        },
        {
          id: 'leo',
          color: '#03a9f4',
          calendars: [{ entity: 'calendar.leo', show_avatar: false }],
        },
      ],
      agenda: {
        lanes: true,
        lanes_fallback: 'list',
        event_background_opacity: 15,
        weather: { position: 'date' },
        list: { days_to_show: 3 },
        day_cards: {
          min_days_to_show: 3,
          show_past_events: true,
          past_event_opacity: 40,
          show_location: false,
          event_spacing: '2px',
        },
      },
      time_grid: {
        start_time: '07:00',
        end_time: '22:00',
        hour_height: '36px',
        weather: { position: 'date' },
      },
      month: { mode: 'weeks' },
      grid_options: { columns: 'full', rows: 'auto' },
      view_layout: { position: 'main' },
      card_mod: { style: 'ha-card { border: none; }' },
    });
  });

  it.each(STORIES.map((story) => story.id))(
    'writes every line of %s and nothing the story does not say',
    (id) => {
      // A story that says how to-dos are shown says it of a card that has a list.
      const lists = 'todos' in storyById(id).yaml() && { todo_lists: ['todo.jobs'] };
      const opening = opened({
        config_version: CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'anna', calendars: ['calendar.anna'], ...lists }],
      });
      const answers = initialAnswers(opening, id, ONE_WEATHER);
      const { config_version, profiles, ...built } = Profiles.toNested(
        buildQuickSetupConfig(opening, answers),
      );
      expect(config_version).toBe(8);
      expect(profiles).toHaveLength(1);
      const story = storyById(id).yaml();
      // A story's event tap that opens details is the default, which the card leaves unwritten.
      if ((story.event_tap_action as { action?: unknown })?.action === 'details') {
        delete story.event_tap_action;
      }
      expect(built).toEqual({
        ...story,
        ...('weather_entity' in story && { weather_entity: answers.weather }),
      });
    },
  );

  it('answers no to weather and taps, writing Nothing for the event tap, and hides the toolbar', () => {
    const answers: QuickSetupAnswers = {
      ...initialAnswers(OPENING, 'family_hub', ONE_WEATHER),
      weather: '',
      toolbar: false,
      eventDetails: false,
      dayTap: 'open-day',
    };
    const built = buildQuickSetupConfig(OPENING, answers);

    expect(built).not.toHaveProperty('weather_entity');
    // The story's weather per layout goes with it: nothing would draw it.
    const nested = Profiles.toNested(built);
    const { weather: _weather, ...agenda } = storyById('family_hub').yaml().agenda as Raw;
    expect(_weather).toBeDefined();
    expect(nested.agenda).toEqual(agenda);
    expect(nested.time_grid).not.toHaveProperty('weather');
    // Events open by default, so "no" is the answer that has to be written.
    expect(built.event_tap_action).toEqual({ action: 'none' });
    expect(built).not.toHaveProperty('day_tap_action');
    // Kept, hidden, so switching the toolbar on later brings back the story's own.
    expect(built.toolbar).toEqual({ show: false, legend: 'chips', reset: true });
    expect(
      buildQuickSetupConfig(OPENING, {
        ...initialAnswers(OPENING, 'now_and_next', {}),
        toolbar: false,
      }),
    ).not.toHaveProperty('toolbar');
  });

  it('keeps the story’s weather per layout under the entity chosen, and overrides a leaf of its toolbar', () => {
    const answers: QuickSetupAnswers = {
      ...initialAnswers(OPENING, 'family_hub', {}),
      weather: 'weather.cabin',
      toolbar: true,
    };
    const built = buildQuickSetupConfig(OPENING, answers);

    expect(built.weather_entity).toBe('weather.cabin');
    expect(built).not.toHaveProperty('weather');
    for (const layout of ['agenda', 'time_grid']) {
      expect((Profiles.toNested(built)[layout] as Raw).weather, layout).toEqual({
        position: 'date',
      });
    }
    expect(built.toolbar).toEqual({ show: true, legend: 'chips', reset: true });
  });

  it('keeps the story’s own actions that Quick Setup does not ask about', () => {
    const built = buildQuickSetupConfig(
      OPENING,
      initialAnswers(OPENING, 'now_and_next', ONE_WEATHER),
    );

    expect(built.tap_action).toEqual({ action: 'expand' });
    expect(built.event_hold_action).toEqual({ action: 'details' });
    // Its event tap is Nothing, so a tap on an event expands the card as anywhere else.
    expect(built.event_tap_action).toEqual({ action: 'none' });
    expect(built).not.toHaveProperty('weather_entity');
  });

  it.each(STORIES.map((story) => story.id))(
    'keeps whether %s lets an event be edited or deleted, on the card and full size',
    (id) => {
      // Backlog item 437: a shared screen that narrowed editing must not get it back on Apply.
      const opening = {
        ...OPENING,
        allow_event_edit: false,
        allow_event_delete: true,
        overlay: { view: 'list', allow_event_delete: false },
      };
      const built = buildQuickSetupConfig(opening, initialAnswers(opening, id, ONE_WEATHER));
      const shell = storyById(id).shell();

      expect(built.allow_event_edit).toBe(false);
      expect(built.allow_event_delete).toBe(true);
      // The story's own full-size settings stand; the card's only narrows what full size offers.
      expect(built.overlay).toEqual({
        ...(shell.overlay as Record<string, unknown> | undefined),
        allow_event_delete: false,
      });
    },
  );

  it('writes no event permission or full size the card never had', () => {
    const built = buildQuickSetupConfig(OPENING, initialAnswers(OPENING, 'family_hub', {}));

    expect(built).not.toHaveProperty('allow_event_edit');
    expect(built).not.toHaveProperty('allow_event_delete');
    expect(built).not.toHaveProperty('overlay');
  });

  it('keeps a development card a development card', () => {
    const opening = { ...OPENING, type: 'custom:calendar-card-pro-dev' };

    expect(buildQuickSetupConfig(opening, initialAnswers(opening, 'family_hub', {})).type).toBe(
      'custom:calendar-card-pro-dev',
    );
  });

  it('keeps what belongs to a calendar on its blocks, show_in_legend and name included', () => {
    const opening = opened({
      entities: [
        { entity: 'calendar.anna', name: 'Anna', show_in_legend: false },
        { entity: 'calendar.anna', event_type: 'all_day' },
        { entity: 'calendar.ben', show_in_legend: true, accent_color: '#123456' },
      ],
    });
    const built = buildQuickSetupConfig(opening, initialAnswers(opening, 'family_hub', {}));

    // The chip is the profile's now, the name the calendar's.
    expect(profilesOf(built)).toEqual([
      {
        id: 'anna',
        show_in_legend: false,
        color: '#ff6c92',
        calendars: [
          { entity: 'calendar.anna', show_avatar: false, name: 'Anna' },
          { entity: 'calendar.anna', show_avatar: false, event_type: 'all_day' },
        ],
      },
      {
        id: 'ben',
        show_in_legend: true,
        color: '#123456',
        calendars: [{ entity: 'calendar.ben', show_avatar: false }],
      },
    ]);
  });

  it('brings a calendar’s blocks back when it is removed and added again', () => {
    // A story with no palette, so the only colors are the card's own.
    const opening = opened(OPENING);
    const answers = initialAnswers(opening, 'simple_agenda', {});
    const without = buildQuickSetupConfig(opening, {
      ...answers,
      calendars: ['calendar.ben', 'calendar.leo'],
    });
    const again = buildQuickSetupConfig(opening, {
      ...answers,
      calendars: ['calendar.ben', 'calendar.leo', 'calendar.anna'],
    });

    const ben = {
      id: 'ben',
      color: '#123456',
      calendars: [{ entity: 'calendar.ben', show_avatar: false }],
    };
    // Leo wrote no color: the upgrade gave him his Automatic one (DESIGN A22), which stays.
    const leo = {
      id: 'leo',
      color: 'var(--red-color)',
      calendars: [{ entity: 'calendar.leo', show_avatar: false }],
    };
    expect(profilesOf(without)).toEqual([ben, leo]);
    // Anna comes back under her own profile, in its place, with both blocks.
    expect(profilesOf(again)).toEqual([
      {
        id: 'anna',
        color: 'var(--primary-color, #03a9f4)',
        calendars: [
          { entity: 'calendar.anna', show_avatar: false },
          { entity: 'calendar.anna', show_avatar: false, event_type: 'all_day' },
        ],
      },
      ben,
      leo,
    ]);
  });

  it('returns fresh objects, and never changes a story or the opening configuration', () => {
    const opening = structuredClone(OPENING);
    const answers = initialAnswers(opening, 'family_hub', ONE_WEATHER);
    const first = buildQuickSetupConfig(opening, answers);
    (first.toolbar as Record<string, unknown>).show = false;
    (first.entities as Array<Record<string, unknown>>)[0].accent_color = 'red';
    (first.grid_options as Record<string, unknown>).columns = 1;

    expect(buildQuickSetupConfig(opening, answers)).toEqual(
      buildQuickSetupConfig(structuredClone(OPENING), answers),
    );
    expect(opening).toEqual(OPENING);
    expect(storyById('family_hub').shell().toolbar).toEqual({
      show: true,
      legend: 'chips',
      reset: true,
    });
  });
});

describe('what a story does with a card written by hand', () => {
  const card = {
    config_version: 8,
    profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    view: 'time_grid',
    agenda: { event_gap: '9px', modes: ['summary'], summary: { lines: 2 }, list: { tomorrow: 1 } },
    time_grid: { mode: 'day', lanes_switch: false, hour_height: '66px', day: { slot_minutes: 30 } },
    month: {
      mode: 'weeks',
      scroll: 'off',
      weeks: { event_gap: '1px', scroll: 'off' },
      day_list: { event_gap: '2px', scroll: 'auto', narrow_card_height: '400px' },
    },
    year: { mode: 'dates', max_rows: 6, dates: { show_countdown: true } },
    overlay: {
      external_tool: { on: true },
      month: { day_list: { scroll: 'auto', event_gap: '3px' } },
      event_font_size: '20px',
      year: { max_rows: 3 },
      agenda: { summary: { lines: 5 } },
    },
  };
  const build = (story: StoryId) => {
    const opening = opened(card);
    const built = buildQuickSetupConfig(opening, initialAnswers(opening, story, {}));
    return { built, listed: replacements(opening, built).map(({ line }) => line.text) };
  };

  it('keeps what no page shows, on the card and full size, and replaces what the review lists', () => {
    const { built, listed } = build('simple_agenda');
    expect(Profiles.toNested(built)).toMatchObject({
      agenda: { summary: { lines: 2 }, list: { tomorrow: 1 } },
      year: card.year,
      overlay: {
        month: { day_list: { scroll: 'auto', event_gap: '3px' } },
        external_tool: { on: true },
        year: { max_rows: 3 },
        agenda: { summary: { lines: 5 } },
      },
    });
    // What Month's modes have for themselves stays; what its page sets for all of them goes, the
    // line only the Day List reads among it.
    const { narrow_card_height, ...ofDayList } = card.month.day_list;
    expect(narrow_card_height).toBe('400px');
    expect(Profiles.toNested(built).month).toEqual({
      weeks: card.month.weeks,
      day_list: ofDayList,
    });
    expect(listed).toEqual(
      expect.arrayContaining([
        'view',
        'month.mode',
        'agenda.event_gap',
        'time_grid.mode',
        'time_grid.hour_height',
        'time_grid.lanes_switch',
        'month.scroll',
        'month.day_list.narrow_card_height',
        'overlay.event_font_size',
      ]),
    );
  });

  it.each([
    { modes: ['dates'] },
    { mode: 'dates', modes: ['dates'] },
    { mode: 'month_columns', modes: ['month_columns', 'dates'] },
    { mode: 'planner', modes: ['dates', 'planner'], start_month: 'january', planner: {} },
  ])('leaves Year as it is written, on the card and full size: %j', (year) => {
    const opening = opened({ ...card, year, overlay: { year } });
    for (const story of ['simple_agenda', 'family_hub'] as const) {
      const built = buildQuickSetupConfig(opening, initialAnswers(opening, story, {}));
      const nested = Profiles.toNested(built) as { year: unknown; overlay: { year: unknown } };
      expect(nested.year).toEqual(year);
      expect(nested.overlay.year).toEqual(year);
    }
  });

  it('keeps a forecast each mode of Month has for itself, whole, on the card and full size', () => {
    const forecast = { position: 'event', event: { show_temp: false }, later: { on: true } };
    const month = {
      mode: 'full_month',
      weeks: { weather: forecast, scroll: 'auto', later: { on: true } },
      day_list: { weather: forecast, event_gap: '7px', scroll: 'off' },
    };
    const opening = opened({
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      weather: { entity: 'weather.home' },
      view: 'month',
      month,
      overlay: { view: 'month', month },
    });
    const built = Profiles.toNested(
      buildQuickSetupConfig(opening, initialAnswers(opening, 'simple_agenda', {})),
    );
    for (const surface of [built, built.overlay as Record<string, unknown>]) {
      expect(surface.month).toMatchObject({ weeks: month.weeks, day_list: month.day_list });
    }
  });

  it.each(STORIES.map((story) => story.id))('says of %s every line that goes', (id) => {
    const { built, listed } = build(id);
    const lines = (from: unknown, path: string[] = []): Array<[string, unknown]> =>
      typeof from === 'object' && from !== null && !Array.isArray(from)
        ? Object.entries(from).flatMap(([key, value]) => lines(value, [...path, key]))
        : [[path.join('.'), from]];
    const after = new Map(lines(Profiles.toNested(built)));
    const gone = lines(card)
      .filter(([path, value]) => !path.startsWith('profiles') && after.get(path) !== value)
      .map(([path]) => path)
      // The modes Agenda offers are said by the switcher's own row.
      .filter((path) => path !== 'agenda.modes');
    expect(
      gone.filter((path) => !listed.some((line) => `${path}.`.startsWith(`${line}.`))),
    ).toEqual([]);
    // A mode the story opens is a page's then: its lines are the story's to set.
    const weeks = (Profiles.toNested(built).month as Record<string, unknown> | undefined)?.weeks;
    expect(listed.includes('month.weeks.event_gap')).toBe(
      (weeks as Record<string, unknown> | undefined)?.event_gap === undefined,
    );
  });
});

describe('opensFullSize', () => {
  it('reads a tap or hold on the card, and the shown toolbar’s button or one of its own', () => {
    const overlay = { action: 'overlay' };
    const own = { icon: 'mdi:fullscreen', tap_action: overlay };

    expect(opensFullSize({ tap_action: overlay })).toBe(true);
    expect(opensFullSize({ hold_action: overlay })).toBe(true);
    expect(opensFullSize({ toolbar: { show: true, overlay: true } })).toBe(true);
    expect(opensFullSize({ toolbar: { show: true, buttons: [own] } })).toBe(true);
    // A hidden toolbar draws neither button.
    expect(opensFullSize({ toolbar: { show: false, overlay: true, buttons: [own] } })).toBe(false);
    // An event's or a day's own action never opens full size: the card's own actions are nothing
    // there.
    expect(opensFullSize({ event_tap_action: overlay })).toBe(false);
    expect(opensFullSize({ day_tap_action: overlay })).toBe(false);
    expect(opensFullSize({})).toBe(false);
  });
});

describe('storyColors', () => {
  it('stops when the story runs out of colors', () => {
    const opening = opened({ entities: ['calendar.a', 'calendar.b', 'calendar.c'] });
    const answers = initialAnswers(opening, 'birthdays_and_holidays', {});

    expect(storyColors(opening, answers)).toEqual([
      { calendar: 'calendar.a', color: '#f06292' },
      { calendar: 'calendar.b', color: '#26a69a' },
    ]);
    expect(profilesOf(buildQuickSetupConfig(opening, answers))).toEqual([
      { id: 'a', color: '#f06292', calendars: [{ entity: 'calendar.a', show_avatar: false }] },
      { id: 'b', color: '#26a69a', calendars: [{ entity: 'calendar.b', show_avatar: false }] },
      // Past the story's colors, c keeps the Automatic color the upgrade gave it (DESIGN A22).
      {
        id: 'c',
        color: 'var(--deep-purple-color)',
        calendars: [{ entity: 'calendar.c', show_avatar: false }],
      },
    ]);
  });

  it('keeps a profile it empties wherever something could still name it', () => {
    const answers = (opening: Record<string, unknown>) => ({
      ...initialAnswers(opening, 'simple_agenda', {}),
      calendars: ['calendar.ben', 'calendar.leo'],
    });
    const ids = (opening: Record<string, unknown>) =>
      (profilesOf(buildQuickSetupConfig(opening, answers(opening))) as Array<{ id: string }>).map(
        (profile) => profile.id,
      );
    // A bare profile on a card without lists goes with its calendar.
    expect(ids(opened(OPENING))).toEqual(['ben', 'leo']);
    // On a card with lists its id may be someone's assignee, so it stays, holding nothing.
    expect(ids(opened({ ...OPENING, todo_lists: ['todo.chores'] }))).toContain('anna');
    // So does one the card was told about: a name of its own.
    const named = opened({
      ...OPENING,
      entities: undefined,
      profiles: [
        { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
        { id: 'ben', calendars: ['calendar.ben'] },
        { id: 'leo', calendars: ['calendar.leo'] },
      ],
    });
    expect(ids(named)).toEqual(['anna', 'ben', 'leo']);
  });

  it('counts a null or empty color as none, and a story with no colors gives none', () => {
    const opening = {
      entities: [
        { entity: 'calendar.a', accent_color: null },
        { entity: 'calendar.b', accent_color: '' },
      ],
    };

    expect(
      storyColors(opening, initialAnswers(opening, 'birthdays_and_holidays', {})).map(
        ({ color }) => color,
      ),
    ).toEqual(['#f06292', '#26a69a']);
    expect(storyColors(opening, initialAnswers(opening, 'simple_agenda', {}))).toEqual([]);
  });
});

describe('initialAnswers', () => {
  it('takes the title and calendars from the card, and the rest from the story', () => {
    expect(initialAnswers(OPENING, 'birthdays_and_holidays', ONE_WEATHER)).toEqual({
      story: 'birthdays_and_holidays',
      title: 'Our Week',
      calendars: ['calendar.anna', 'calendar.ben', 'calendar.leo'],
      // Kept for a story that asks who uses the card.
      members: ['anna', 'ben', 'leo'].map((id, key) => ({
        key,
        id,
        name: '',
        sources: [`calendar.${id}`],
      })),
      weather: '',
      layout: 'agenda',
      mode: 'column_list',
      toolbar: true,
      eventDetails: true,
      // Its card opens full size on a tap, which its days take too.
      dayTap: 'card',
    });
  });

  it('starts a story that names no event tap at yes, as the card opens events by default', () => {
    expect(initialAnswers(OPENING, 'simple_agenda', {}).eventDetails).toBe(true);
    expect(
      buildQuickSetupConfig(OPENING, initialAnswers(OPENING, 'simple_agenda', {})),
    ).not.toHaveProperty('event_tap_action');
    // Now & Next says Nothing, so it starts at no.
    expect(initialAnswers(OPENING, 'now_and_next', {}).eventDetails).toBe(false);
  });

  it('prefers the card’s own weather entity, else the only one in a story that shows weather', () => {
    const own = { ...OPENING, weather_entity: 'weather.cabin' };
    expect(initialAnswers(own, 'now_and_next', ONE_WEATHER).weather).toBe('weather.cabin');
    // The weather written before v6 names it too.
    const before = { ...OPENING, weather: { entity: 'weather.cabin' } };
    expect(initialAnswers(before, 'now_and_next', ONE_WEATHER).weather).toBe('weather.cabin');
    expect(initialAnswers(OPENING, 'family_hub', ONE_WEATHER).weather).toBe('weather.home');
    expect(
      initialAnswers(OPENING, 'family_hub', { 'weather.home': {}, 'weather.cabin': {} }).weather,
    ).toBe('');
    expect(initialAnswers(OPENING, 'now_and_next', ONE_WEATHER).weather).toBe('');
  });

  it('takes the story’s title when the card has none', () => {
    expect(initialAnswers({ entities: [] }, 'birthdays_and_holidays', {}).title).toBe('Coming Up');
  });
});

describe('answersForStory', () => {
  const opening = { entities: ['calendar.anna'] };

  it('keeps what the user typed when the story changes, and follows the story otherwise', () => {
    const family = initialAnswers(opening, 'family_hub', ONE_WEATHER);
    const switched = answersForStory(family, 'birthdays_and_holidays', opening, ONE_WEATHER);
    expect(switched.title).toBe('Coming Up');
    expect(switched.toolbar).toBe(true);

    const typed = answersForStory(
      { ...family, title: 'Kitchen', calendars: ['calendar.ben'], weather: 'weather.cabin' },
      'now_and_next',
      opening,
      ONE_WEATHER,
    );
    expect(typed).toEqual({
      story: 'now_and_next',
      title: 'Kitchen',
      calendars: ['calendar.ben'],
      // The profile whose only calendar went is offered back.
      members: [{ key: 1, name: '', sources: ['calendar.ben'] }],
      removed: [{ key: 0, id: 'anna', name: '', sources: ['calendar.anna'] }],
      weather: 'weather.cabin',
      layout: 'agenda',
      mode: 'column_list',
      toolbar: false,
      eventDetails: false,
      dayTap: 'card',
    });
  });
});

/**
 * A story replaces the card's look, its toolbar among it, and keeps the card's to-do lists and
 * the choices made for them (spec §18.7): `todo_lists` and `todos` as written, the sidebar
 * button's `toolbar.todos`, and whether the switcher offers To-dos.
 */
describe('buildQuickSetupConfig on a card with to-do lists', () => {
  const LISTS = {
    todo_lists: ['todo.chores', { entity: 'todo.groceries', show_in_calendar: false }],
    todos: { sidebar: 'open', sidebar_mode: 'today' },
  };
  const build = (opening: Record<string, unknown>) =>
    buildQuickSetupConfig(opening, initialAnswers(opening, 'family_hub', ONE_WEATHER));
  const toolbarOf = (config: Record<string, unknown>) =>
    config.toolbar as Record<string, unknown> | undefined;

  it('keeps the lists and the todos: block, a partial one included, as written', () => {
    const built = Profiles.toNested(build(opened({ ...OPENING, ...LISTS })));
    const lists = (built.profiles as Raw[]).flatMap(
      ({ todo_lists = [] }) => todo_lists as unknown[],
    );
    // Each as written, beside what the upgrade of an older card adds to it.
    expect(lists).toMatchObject([
      { entity: 'todo.chores' },
      { entity: 'todo.groceries', show_in_calendar: false },
    ]);
    expect(built.todos).toEqual(LISTS.todos);
  });

  it('keeps the sidebar button as written, whatever toolbar the story brings', () => {
    const built = build({ ...OPENING, ...LISTS, toolbar: { show: false, todos: false } });
    expect(toolbarOf(built)?.todos).toBe(false);
  });

  // No story writes a switcher list yet, so the rule is driven directly with one that does.
  it.each([
    ['the card offered To-dos', {}, ['month', 'list', 'todos']],
    [
      'the card started on To-dos',
      { view: 'todos', toolbar: { view_switcher_layouts: ['grid'] } },
      ['month', 'list', 'todos'],
    ],
    [
      'the card had left To-dos out',
      { toolbar: { view_switcher_layouts: ['grid'] } },
      ['month', 'list'],
    ],
  ])('keeps a story’s own switcher list where %s', (_name, card, layouts) => {
    const desired: Record<string, unknown> = {
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    };
    carryTodoChoices({ ...OPENING, ...LISTS, ...card }, desired);
    expect(toolbarOf(desired)?.view_switcher_layouts).toEqual(layouts);
  });

  it('writes the story’s layouts without To-dos where the card had left it out', () => {
    const opening = {
      ...OPENING,
      ...LISTS,
      toolbar: { show: true, view_switcher_layouts: ['month', 'list'] },
    };
    for (const story of STORIES) {
      const built = buildQuickSetupConfig(opening, initialAnswers(opening, story.id, ONE_WEATHER));
      const layouts = toolbarOf(built)?.view_switcher_layouts as unknown[];
      expect(Array.isArray(layouts), story.id).toBe(true);
      expect(layouts, story.id).not.toContain('todos');
    }
  });

  it('keeps To-dos out of the full-size switcher where the card’s overlay: block had left it out', () => {
    const opening = {
      ...OPENING,
      ...LISTS,
      overlay: { toolbar: { view_switcher_layouts: ['grid', 'month'] } },
    };
    for (const story of STORIES) {
      const built = buildQuickSetupConfig(opening, initialAnswers(opening, story.id, ONE_WEATHER));
      const overlay = built.overlay as { toolbar?: Record<string, unknown> } | undefined;
      const layouts = overlay?.toolbar?.view_switcher_layouts as unknown[];
      expect(Array.isArray(layouts), story.id).toBe(true);
      expect(layouts, story.id).not.toContain('todos');
      // The rest of the story's full-size toolbar stays as the story writes it.
      const storyToolbar = (story.shell().overlay as { toolbar?: object } | undefined)?.toolbar;
      expect(overlay?.toolbar, story.id).toEqual({
        ...storyToolbar,
        view_switcher_layouts: ['list', 'column', 'grid', 'month', 'year'],
      });
    }
  });

  // No story writes a full-size switcher list yet, so that branch is driven directly too.
  it('takes To-dos out of a story’s own full-size layouts where the overlay: block had left it out', () => {
    const desired: Record<string, unknown> = {
      overlay: {
        view: 'month',
        toolbar: { search: true, view_switcher_layouts: ['month', 'todos'] },
      },
    };
    carryTodoChoices(
      { ...OPENING, ...LISTS, overlay: { toolbar: { view_switcher_layouts: ['grid'] } } },
      desired,
    );
    expect(desired.overlay).toEqual({
      view: 'month',
      toolbar: { search: true, view_switcher_layouts: ['month'] },
    });
  });

  it('writes no full-size layouts where the overlay: block offered To-dos or wrote none', () => {
    for (const overlay of [{ toolbar: { view_switcher_layouts: ['grid', 'todos'] } }, {}]) {
      const opening = { ...OPENING, ...LISTS, overlay };
      for (const story of STORIES) {
        const built = buildQuickSetupConfig(
          opening,
          initialAnswers(opening, story.id, ONE_WEATHER),
        );
        const toolbar = (built.overlay as { toolbar?: Record<string, unknown> } | undefined)
          ?.toolbar;
        expect(toolbar?.view_switcher_layouts, story.id).toBeUndefined();
      }
    }
  });

  it('writes no layouts for a card that keeps To-dos for full size (backlog item 464)', () => {
    const kept = { ...OPENING, ...LISTS, todos: { view_in: 'full_size' } };
    for (const story of STORIES) {
      const built = buildQuickSetupConfig(kept, initialAnswers(kept, story.id, ONE_WEATHER));
      expect(toolbarOf(built)?.view_switcher_layouts, story.id).toBeUndefined();
      expect(built.todos, story.id).toEqual({ view_in: 'full_size' });
    }
  });

  it('lets a story’s view replace view: todos', () => {
    const built = build({ ...OPENING, ...LISTS, view: 'todos' });
    expect(built.view).toBe('grid');
  });

  it('keeps the to-do keys of a card without lists, which no page shows there', () => {
    const without = { ...OPENING, todo_lists: [], todos: { sidebar: 'open' } };
    const built = build({ ...without, toolbar: { show: true, todos: true } });
    expect(toolbarOf(built)).toEqual({ show: true, legend: 'chips', reset: true, todos: true });
    expect(built.todo_lists).toEqual([]);
    expect(built.todos).toEqual({ sidebar: 'open' });
  });
});
