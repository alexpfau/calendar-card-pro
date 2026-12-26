import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { buildConfig } from './fixtures';
import {
  cardLanguageFileSource,
  cardTableValues,
  relativeGrammarSource,
} from '../scripts/compact-payloads.mjs';
import {
  CURRENT_CONFIG_VERSION,
  readProfileConfig,
  resolveToolbar,
  switcherOffers,
} from '../src/config/config';
import * as Constants from '../src/config/constants';
import { resolveTodoSetup } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { toRuntime } from '../src/config/v8/runtime';
import { shapeOf } from '../src/config/v8/shape';
import { resolveEffectiveConfig } from '../src/config/view';
import { storyById } from '../src/rendering/editor/stories';
import { cardLanguageReady, forgetCardLanguage } from '../src/translations/card-language-files';
import { setLanguageImporter } from '../src/translations/language-file';
import englishCard from '../src/translations/languages/en.json';
import { TRANSLATIONS } from '../src/translations/localize';
import { CARD_LANGUAGE_STRINGS } from '../src/translations/registry';
import { entitySuggestion as getEntitySuggestion } from '../src/translations/starter-names';
import englishTodos from '../src/translations/todos/en.json';
import { TODO_LANGUAGE_STRINGS } from '../src/translations/todos/registry';

const calendar = 'calendar.anna';
const hass = (states: Record<string, unknown> = {}) =>
  ({
    states: { [calendar]: { state: 'off', attributes: {} }, ...states },
  }) as unknown as Types.Hass;
const starters = (states?: Record<string, unknown>) => getEntitySuggestion(hass(states), calendar)!;

const baseRecipe = {
  type: 'custom:calendar-card-pro-dev',
  config_version: CURRENT_CONFIG_VERSION,
  // The calendar under a profile of its own, which the card names when it reads it.
  profiles: [{ calendars: [calendar] }],
  grid_options: { columns: 'full', rows: 'auto' },
};
const agenda = {
  label: 'Simple Agenda',
  config: {
    ...baseRecipe,
    days_to_show: 3,
    show_location: false,
    show_month: false,
    tap_action: { action: 'overlay' },
    agenda: { list: { columns: 'auto' } },
  },
};
const tomorrow = {
  label: 'Two Days by the Hour',
  config: {
    ...baseRecipe,
    view: 'time_grid',
    days_to_show: 2,
    toolbar: { show: true, overlay: true },
    day_tap_action: { action: 'add-event' },
    show_progress_bar: true,
    time_grid: {
      start_time: '07:00',
      end_time: '21:00',
      hour_height: '56px',
      slot_minutes: 30,
      event_font_size: '13px',
    },
  },
};
const everything = {
  label: 'Everything',
  config: {
    ...baseRecipe,
    view: 'month',
    days_to_show: 7,
    filter_duplicates: true,
    show_week_numbers: 'iso',
    show_progress_bar: true,
    day_tap_action: { action: 'add-event' },
    toolbar: { show: true, legend: 'chips', refresh: false, overlay: true },
    agenda: {
      lanes: true,
      list: { event_background_opacity: 14 },
      day_cards: { event_background_opacity: 15 },
    },
    time_grid: { lanes: true },
    month: { day_list: { narrow_card_max_height: '520px' }, weekday_font_size: '14px' },
  },
};

describe('getEntitySuggestion', () => {
  it('only offers recipes for a calendar present in the state machine', () => {
    expect(getEntitySuggestion(hass(), 'calendar.absent')).toBeNull();
    expect(
      getEntitySuggestion(hass({ 'light.kitchen': { state: 'on' } }), 'light.kitchen'),
    ).toBeNull();
    for (const bad of [
      undefined,
      null,
      0,
      '',
      [],
      { states: null },
      { states: 'bad' },
    ] as unknown[]) {
      expect(getEntitySuggestion(bad as Types.Hass, calendar)).toBeNull();
    }
    expect(getEntitySuggestion(hass(), undefined as unknown as string)).toBeNull();
    for (const id of ['todo.', 'todo.bad.extra', 'todo']) {
      expect(getEntitySuggestion(hass({ [id]: { state: '1' } }), id), id).toBeNull();
    }
    expect(getEntitySuggestion(hass(), 'todo.absent')).toBeNull();
  });

  it('offers three complete dashboard starters without weather or to-do lists', () => {
    const suggestions = starters();
    expect(suggestions).toEqual([agenda, tomorrow, everything]);
    expect(suggestions[0].config).toMatchObject(storyById('simple_agenda').yaml());
  });

  it('offers the complete dashboard starters with weather and to-do lists available', () => {
    const forecast = { position: 'both', event: { show_conditions: false } };
    const dateForecast = { position: 'date' };
    expect(
      starters({
        'weather.home': {},
        'todo.chores': { state: '1' },
        'todo.books': { state: '0' },
      }),
    ).toEqual([
      agenda,
      {
        ...tomorrow,
        config: {
          ...tomorrow.config,
          weather_entity: 'weather.home',
          agenda: { list: { weather: forecast }, day_cards: { weather: forecast } },
          time_grid: { ...tomorrow.config.time_grid, weather: forecast },
        },
      },
      {
        ...everything,
        config: {
          ...everything.config,
          weather_entity: 'weather.home',
          agenda: {
            lanes: true,
            list: { ...everything.config.agenda.list, weather: dateForecast },
            day_cards: { ...everything.config.agenda.day_cards, weather: dateForecast },
          },
          time_grid: { ...everything.config.time_grid, weather: dateForecast },
          // Each list a profile of its own, outside the calendar's lanes (backlog item 895).
          profiles: [
            ...(everything.config.profiles as unknown[]),
            { lane: false, todo_lists: ['todo.chores'] },
            { lane: false, todo_lists: ['todo.books'] },
          ],
          todos: { sidebar: 'open' },
        },
      },
    ]);
  });

  it('opens Everything with the useful toolbar actions, all layouts, and lanes on their own layouts', () => {
    const { config: recipe } = starters()[2];
    // As the card reads it: its layouts in the views' blocks.
    const config = buildConfig(toRuntime(recipe) as Partial<Types.Config>);
    expect(switcherOffers(config)).toEqual(['list', 'column', 'grid', 'month', 'year']);
    expect(resolveToolbar(config)).toMatchObject({
      show: true,
      navigation: true,
      addEvent: true,
      viewSwitcher: true,
      search: true,
      overlay: true,
      legend: 'chips',
      reset: false,
      refresh: false,
    });
    for (const view of ['list', 'column', 'grid'] as const) {
      expect(resolveEffectiveConfig(config, view).lanes).toBe(true);
    }
    expect(resolveTodoSetup(recipe, config).reachable).toBe(false);
    expect(recipe).not.toHaveProperty('todo_lists');
    expect(recipe).not.toHaveProperty('todos');
  });

  it('only adds up to three available task lists to Everything, preferring lists with items', () => {
    const result = starters({
      'todo.yard': { state: '2' },
      'todo.empty': { state: '0' },
      'todo.offline': { state: 'unavailable' },
      'todo.bad': { state: 'unknown' },
      'todo.books': { state: '1' },
      'todo.chores': { state: '1' },
      'todo.': { state: '9' },
      'todo.bad.extra': { state: '9' },
      todo: { state: '2' },
    });
    const lists = (config: Record<string, unknown>) =>
      (config.profiles as Array<{ todo_lists?: string[] }>).flatMap(
        (each) => each.todo_lists ?? [],
      );
    expect(result.map(({ config }) => lists(config))).toEqual([
      [],
      [],
      ['todo.books', 'todo.chores', 'todo.yard'],
    ]);
    // In the profile shape whole, never beside it at the top level, where the card would read a
    // new card as an older one and upgrade it on every load (backlog item 895).
    expect(result.every(({ config }) => !('todo_lists' in config))).toBe(true);
    expect(result.map(({ config }) => shapeOf(config))).toEqual(['v8', 'v8', 'v8']);
    // As the card reads it: its profiles' lists flattened (`readProfileConfig`).
    const config = readProfileConfig(result[2].config).config;
    expect(resolveTodoSetup(config, buildConfig(config as Partial<Types.Config>))).toMatchObject({
      reachable: true,
      sidebar: 'open',
    });
    expect(lists(starters({ 'todo.empty': { state: '0' } })[2].config)).toEqual(['todo.empty']);
  });

  it('leaves out the forecast when there is more than one weather entity', () => {
    expect(starters({ 'weather.home': {}, 'weather.cabin': {} })).toEqual([
      agenda,
      tomorrow,
      everything,
    ]);
  });

  it('does not count a weather entity that gives no forecast as a second one', () => {
    for (const state of ['unavailable', 'unknown']) {
      const offered = starters({ 'weather.home': { state: 'sunny' }, 'weather.old': { state } });
      expect(offered.map(({ config }) => config.weather_entity)).toEqual([
        undefined,
        'weather.home',
        'weather.home',
      ]);
    }
    expect(starters({ 'weather.old': { state: 'unavailable' } })).toEqual([
      agenda,
      tomorrow,
      everything,
    ]);
  });

  it('does not share editable data between recipes or calls', () => {
    const states = { 'weather.home': {}, 'todo.chores': { state: '1' } };
    const a = starters(states);
    const b = starters(states);
    for (const key of [
      'profiles',
      'grid_options',
      'toolbar',
      'day_tap_action',
      'list',
      'column',
      'time_grid',
      'todo_lists',
    ]) {
      const values = [...a, ...b]
        .map(({ config }) => config[key])
        .filter((value) => value !== undefined);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });
});

describe('the starters By entity offers, named in the user’s language (backlog item 897)', () => {
  const named = (language?: string) =>
    getEntitySuggestion(
      { ...hass(), ...(language ? { locale: { language } } : {}) } as Types.Hass,
      calendar,
    )!.map(({ label }) => label);
  const ENGLISH = ['Simple Agenda', 'Two Days by the Hour', 'Everything'];

  it('names each starter in the language Home Assistant is in, English where the card has none', () => {
    expect(named('de')).toEqual(['Einfache Terminliste', 'Zwei Tage nach Stunden', 'Alles']);
    // Home Assistant names its Chinese by script, the card by region.
    expect(named('zh-Hant')).toEqual([
      CARD_LANGUAGE_STRINGS['zh-tw'].starterSimpleAgenda,
      CARD_LANGUAGE_STRINGS['zh-tw'].starterTwoDays,
      CARD_LANGUAGE_STRINGS['zh-tw'].starterEverything,
    ]);
    expect(named('en-GB')).toEqual(ENGLISH);
    expect(named('tlh')).toEqual(ENGLISH);
    expect(named()).toEqual(ENGLISH);
  });

  it('names them in English until the language’s file is in, then renames the same suggestions', async () => {
    const french = TRANSLATIONS.fr;
    forgetCardLanguage('fr');
    let deliver!: (file: unknown) => void;
    const restore = setLanguageImporter(() => new Promise((resolve) => (deliver = resolve)));
    onTestFinished(() => {
      setLanguageImporter(restore);
      forgetCardLanguage('fr');
      TRANSLATIONS.fr = french;
    });

    const offered = getEntitySuggestion(
      { ...hass(), locale: { language: 'fr' } } as Types.Hass,
      calendar,
    )!;
    const configs = offered.map(({ config }) => config);
    expect(offered.map(({ label }) => label)).toEqual(ENGLISH);
    expect(cardLanguageReady('fr')).toBe(false);

    // The file as the build writes it for this card.
    const table = (english: object, strings: object) => ({
      keys: Object.keys(english),
      values: cardTableValues(english, strings, 'fr'),
    });
    const source = cardLanguageFileSource(
      Constants.VERSION.CURRENT,
      table(englishCard, CARD_LANGUAGE_STRINGS.fr),
      table(englishTodos, TODO_LANGUAGE_STRINGS.fr),
      relativeGrammarSource('fr'),
    );
    deliver({
      default: new Function(
        `return ${source.replace(/^export default/, '').replace(/;\n$/, '')}`,
      )(),
    });
    await vi.waitFor(() => expect(cardLanguageReady('fr')).toBe(true));
    await Promise.resolve();

    expect(offered.map(({ label }) => label)).toEqual([
      'Agenda simple',
      'Deux jours heure par heure',
      'Tout',
    ]);
    // The same suggestions, which Home Assistant keys by configuration: only their names moved.
    expect(offered.map(({ config }) => config)).toEqual(configs);
  });
});

describe('the starters By entity offers on a to-do list (backlog item 898)', () => {
  const list = 'todo.chores';
  const offered = (states: Record<string, unknown>, language?: string) =>
    getEntitySuggestion(
      {
        states: { [list]: { state: '2' }, ...states },
        ...(language ? { locale: { language } } : {}),
      } as unknown as Types.Hass,
      list,
    )!;
  const shell = {
    type: 'custom:calendar-card-pro-dev',
    config_version: CURRENT_CONFIG_VERSION,
  };
  const alone = {
    label: 'To-dos',
    config: {
      ...shell,
      profiles: [{ todo_lists: [list] }],
      toolbar: { show: true },
      grid_options: { columns: 'full', rows: 'auto' },
    },
  };

  it('starts a card of the list alone, its To-dos view, in a home without an available calendar', () => {
    const result = offered({ 'calendar.down': { state: 'unavailable', attributes: {} } });
    expect(result).toEqual([alone]);
    // Picked by the user rather than by the card, a list is offered while it is offline too, unlike
    // one the card would choose for Everything (`suggestionLists`).
    for (const state of ['unavailable', 'unknown']) {
      expect(offered({ [list]: { state } })).toEqual([alone]);
    }
    const config = readProfileConfig(result[0].config).config;
    expect(resolveTodoSetup(config, buildConfig(config as Partial<Types.Config>))).toMatchObject({
      kind: 'todo-only',
      lists: [list],
      reachable: true,
    });
  });

  it('also offers the list beside the calendars the card picker would choose', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T11:00:00Z'));
    onTestFinished(() => void vi.useRealTimers());
    const event = (start: string) => ({
      state: 'off',
      attributes: { start_time: `2026-12-04 ${start}:00`, end_time: `2026-12-04 23:00:00` },
    });
    const result = offered({
      'calendar.ben': event('15:00'),
      'calendar.family': event('12:00'),
      'calendar.quiet': { state: 'off', attributes: {} },
      'calendar.anna': event('13:00'),
      'calendar.leo': event('14:00'),
    });
    expect(result).toEqual([
      alone,
      {
        label: 'To-dos & Calendars',
        config: {
          ...shell,
          // Automatic colors, as the picker's calendars order them; the list after them and out of
          // their lanes, as Everything writes its lists.
          profiles: [
            { calendars: ['calendar.family'] },
            { calendars: ['calendar.anna'] },
            { calendars: ['calendar.leo'] },
            { lane: false, todo_lists: [list] },
          ],
          days_to_show: 3,
          toolbar: { show: true },
          grid_options: { columns: 'full', rows: 'auto' },
        },
      },
    ]);
    // Written in the profile shape whole: no top-level list, no picker marker, no `_description`.
    for (const { config } of result) {
      expect(shapeOf(config)).toBe('v8');
      expect(Object.keys(config).filter((key) => key.startsWith('_'))).toEqual([]);
    }
    const config = readProfileConfig(result[1].config).config;
    expect(resolveTodoSetup(config, buildConfig(config as Partial<Types.Config>))).toMatchObject({
      kind: 'mixed',
      lists: [list],
      reachable: true,
    });
    // An available calendar with nothing coming still makes the second, as the picker takes it.
    expect(
      offered({ 'calendar.quiet': { state: 'off', attributes: {} } })[1].config.profiles,
    ).toEqual([{ calendars: ['calendar.quiet'] }, { lane: false, todo_lists: [list] }]);
  });

  it('names them in the user’s language', () => {
    expect(
      offered({ [calendar]: { state: 'off', attributes: {} } }, 'de').map(({ label }) => label),
    ).toEqual(['Aufgaben', 'Aufgaben und Kalender']);
  });

  it('does not share editable data between the two or between calls', () => {
    const states = { [calendar]: { state: 'off', attributes: {} } };
    const all = [...offered(states), ...offered(states)];
    for (const key of ['profiles', 'toolbar', 'grid_options']) {
      const values = all.map(({ config }) => config[key]);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });
});
