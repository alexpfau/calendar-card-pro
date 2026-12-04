import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import { getEntitySuggestion, resolveToolbar, switcherOffers } from '../src/config/config';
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

  it('offers exactly three distinct dashboard starters on the selected calendar', () => {
    const suggestions = starters();
    expect(
      suggestions.map(({ label, config }) => [label, config.view ?? 'list', config.days_to_show]),
    ).toEqual([
      ['Simple Agenda', 'list', 3],
      ['Today & Tomorrow', 'grid', 2],
      ['Everything', 'month', 7],
    ]);
    for (const { config } of suggestions) {
      expect(config).toMatchObject({
        type: 'custom:calendar-card-pro-dev',
        entities: [calendar],
        grid_options: { columns: 'full', rows: 'auto' },
      });
    }
    const [simple, tomorrow] = suggestions;
    expect(simple.config).toMatchObject(storyById('simple_agenda').shell());
    expect(simple.config.toolbar).toBeUndefined();
    expect(tomorrow.config).toMatchObject({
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
    });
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

  it('adds a forecast only where the choice of provider is unambiguous', () => {
    const home = 'weather.home';
    const one = starters({ [home]: {} });
    expect(one.map(({ config }) => config.weather_entity)).toEqual([undefined, home, home]);
    expect(one[1].config.time_grid).toMatchObject({ weather: { position: 'both' } });
    expect(one[2].config.time_grid).toEqual({ lanes: true, weather: { position: 'date' } });
    for (const states of [{}, { [home]: {}, 'weather.cabin': {} }]) {
      expect(starters(states).map(({ config }) => config.weather_entity)).toEqual([
        undefined,
        undefined,
        undefined,
      ]);
    }
  });

  it('does not share editable data between recipes or calls', () => {
    const states = { 'weather.home': {}, 'todo.chores': { state: '1' } };
    const a = starters(states);
    const b = starters(states);
    for (const key of [
      'entities',
      'grid_options',
      'toolbar',
      'day_tap_action',
      'list',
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
