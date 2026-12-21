import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import {
  CURRENT_CONFIG_VERSION,
  getEntitySuggestion,
  resolveToolbar,
  switcherOffers,
} from '../src/config/config';
import { resolveTodoSetup } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { resolveEffectiveConfig } from '../src/config/view';
import { storyById } from '../src/rendering/editor/stories';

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
  },
};
const tomorrow = {
  label: 'Two Days by the Hour',
  config: {
    ...baseRecipe,
    view: 'grid',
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
    list: { lanes: true, event_background_opacity: 14 },
    column: { lanes: true, event_background_opacity: 15 },
    time_grid: { lanes: true },
    month: { narrow_card_max_height: '520px', weekday_font_size: '14px' },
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
  });

  it('offers three complete dashboard starters without weather or to-do lists', () => {
    const suggestions = starters();
    expect(suggestions).toEqual([agenda, tomorrow, everything]);
    expect(suggestions[0].config).toMatchObject(storyById('simple_agenda').shell());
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
          list: { weather: forecast },
          column: { weather: forecast },
          time_grid: { ...tomorrow.config.time_grid, weather: forecast },
        },
      },
      {
        ...everything,
        config: {
          ...everything.config,
          weather_entity: 'weather.home',
          list: { ...everything.config.list, weather: dateForecast },
          column: { ...everything.config.column, weather: dateForecast },
          time_grid: { ...everything.config.time_grid, weather: dateForecast },
          todo_lists: ['todo.chores', 'todo.books'],
          todos: { sidebar: 'open' },
        },
      },
    ]);
  });

  it('opens Everything with the useful toolbar actions, all layouts, and lanes on their own layouts', () => {
    const { config: recipe } = starters()[2];
    const config = buildConfig(recipe as Partial<Types.Config>);
    expect(switcherOffers(config)).toEqual(['list', 'column', 'grid', 'month']);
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
    expect(result.map(({ config }) => config.todo_lists)).toEqual([
      undefined,
      undefined,
      ['todo.books', 'todo.chores', 'todo.yard'],
    ]);
    const { config } = result[2];
    expect(resolveTodoSetup(config, buildConfig(config as Partial<Types.Config>))).toMatchObject({
      reachable: true,
      sidebar: 'open',
    });
    expect(starters({ 'todo.empty': { state: '0' } })[2].config.todo_lists).toEqual(['todo.empty']);
  });

  it('leaves out the forecast when there is more than one weather entity', () => {
    expect(starters({ 'weather.home': {}, 'weather.cabin': {} })).toEqual([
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
