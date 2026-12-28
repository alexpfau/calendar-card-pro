/**
 * Which shape a card is written in, and the list of keys that decides it (`config/v8/shape.ts`,
 * `config/v8/types.ts` › `V8_KEYS`).
 */
import { describe, expect, it } from 'vitest';

import V7_KEYS from './fixtures/v7-config-keys.json';
import { membersOf } from './helpers/config-types';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { migrate } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { shapeOf, splitLines } from '../src/config/v8/shape';
import { V8_KEYS, V8_VIEWS } from '../src/config/v8/types';

const PROFILES = [{ id: 'anna', calendars: ['calendar.anna'] }];

describe("the keys only v8 has are its types' less v7.3's", () => {
  const v7 = (name: keyof typeof V7_KEYS.types) => V7_KEYS.types[name].split(' ');
  const v8 = membersOf(
    ['src/config/v8/types.ts'],
    ['ConfigV8', 'OverlayV8', 'TimeGridBlock', 'MonthBlock', 'ProfileCalendar'],
  );
  const added = (now: string, before: keyof typeof V7_KEYS.types) =>
    Object.keys(v8[now])
      // An id says nothing of the shape a card is written in.
      .filter((key) => !key.startsWith('_') && key !== 'card_id' && !v7(before).includes(key))
      .sort();

  it.each([
    ['root', 'ConfigV8', 'Config'],
    ['calendar', 'ProfileCalendar', 'ProfileCalendarEntry'],
    ['time_grid', 'TimeGridBlock', 'TimeGridOverrides'],
  ] as const)('%s', (block, now, before) => {
    expect(Object.keys(V8_KEYS[block]).sort()).toEqual(added(now, before));
  });

  it('month, whose weeks were a number and are a block', () => {
    const { weeks, ...rest } = V8_KEYS.month;
    expect(Object.keys(rest).sort()).toEqual(added('MonthBlock', 'MonthOverrides'));
    expect([weeks, v8.MonthBlock.weeks]).toEqual(['block', 'object']);
    // The other block both have under one name holds the same in both.
    const both = v7('MonthOverrides').filter((key) => v8.MonthBlock[key] === 'object');
    expect(both.sort()).toEqual(['weather', 'weeks']);
  });

  it('and overlay adds none of its own but its size', () => {
    const own = Object.keys(v8.OverlayV8).filter((key) => !(key in v8.ConfigV8));
    expect(own.sort()).toEqual(['entities', 'size']);
  });
});

describe('the shape of a card', () => {
  it.each([
    ['a newer version', { config_version: 9, entities: ['calendar.anna'] }, 'future'],
    ['8 and no old line', { config_version: 8, profiles: PROFILES, event_gap: '4px' }, 'v8'],
    ['8 with an old line', { config_version: 8, column: { days_to_show: 5 } }, 'mixed'],
    ['8 with calendars at the root', { config_version: 8, entities: ['calendar.anna'] }, 'mixed'],
    ['nothing new and no 8', { config_version: 7, profiles: PROFILES, view: 'month' }, 'old'],
    ['nothing at all', {}, 'old'],
    ['no number, a new key', { profiles: PROFILES, agenda: { mode: 'list' } }, 'v8'],
    ['no number, a new view', { profiles: PROFILES, view: 'time_grid' }, 'v8'],
    ['no number, a new line in Grid', { time_grid: { next_day_at: '21:00' } }, 'v8'],
    ['a quoted number counts as none', { config_version: '7', agenda: {} }, 'v8'],
    ['and so does a broken one', { config_version: 7.5, views: ['month'] }, 'v8'],
    ['7 with one new key', { config_version: 7, profiles: PROFILES, agenda: {} }, 'mixed'],
    ['old and new, no number', { column: { days_to_show: 5 }, agenda: {} }, 'mixed'],
    ['old and new, one in overlay', { list: {}, overlay: { view: 'agenda' } }, 'mixed'],
    ['weeks as a number', { config_version: 8, month: { weeks: 3 } }, 'mixed'],
    ['weeks as a block', { config_version: 8, month: { weeks: { count: 3 } } }, 'v8'],
    [
      "a new option on one of full size's own calendars",
      { overlay: { entities: ['calendar.ben', { entity: 'calendar.anna', day_tint: true }] } },
      'v8',
    ],
    ['which are old ones without', { overlay: { entities: [{ entity: 'calendar.anna' }] } }, 'old'],
    ["full size's own calendars", { config_version: 8, overlay: { entities: [] } }, 'v8'],
    ['a new key of the wrong kind', { agenda: null, views: 'month', year: 3 }, 'old'],
  ])('%s', (_name, card, shape) => {
    expect(shapeOf(card)).toBe(shape);
  });

  it('is v8 by any one new key, wherever it stands, and old by any one old line', () => {
    const value: Record<string, unknown> = { block: {}, list: [], any: 'x' };
    const news: Record<string, unknown>[] = Object.entries(V8_KEYS).flatMap(([block, keys]) =>
      Object.entries(keys).map(([key, kind]) => {
        const line = { [key]: value[kind] };
        if (block === 'root') return line;
        return block === 'calendar'
          ? { profiles: [{ calendars: [{ entity: 'calendar.anna', ...line }] }] }
          : { [block]: line };
      }),
    );
    for (const view of V8_VIEWS) news.push({ view });
    expect(news.length).toBeGreaterThan(20);
    for (const card of news) {
      expect([card, shapeOf(card)]).toEqual([card, 'v8']);
      if (!('profiles' in card) && !('narrow' in card)) {
        expect([card, shapeOf({ overlay: card })]).toEqual([card, 'v8']);
      }
    }
    const olds: Record<string, unknown>[] = [
      ...['entities', 'todo_lists', 'identities'].map((key) => ({ [key]: [] })),
      ...['list', 'column', 'weather'].map((key) => ({ [key]: {} })),
      ...['list', 'column', 'grid'].map((view) => ({ view })),
      { toolbar: { view_switcher_layouts: [] } },
      { todos: { view_in: 'card' } },
      { month: { start: 'month' } },
      { month: { weeks: 6 } },
      { month: { narrow_card_height: '1px' } },
      { month: { narrow_card_max_height: '1px' } },
      ...['min_day_width', 'min_days_to_show', 'min_days_fallback'].map((key) => ({
        time_grid: { [key]: 1 },
      })),
    ];
    for (const card of olds) {
      expect([card, shapeOf({ config_version: 8, ...card })]).toEqual([card, 'mixed']);
    }
  });

  it('is old for every card published up to v7.3', () => {
    const cards = (readCorpus() as Card[]).filter(({ from }) => from.some((f) => f.includes('@')));
    expect(cards.length).toBeGreaterThan(500);
    expect(cards.filter(({ card }) => !['old', 'future'].includes(shapeOf(card)))).toEqual([]);
  });

  it('stays v8 once it is upgraded, composed full size included', () => {
    // One in five: every card is upgraded in `v8-oracle.test.ts`.
    for (const { card } of (readCorpus() as Card[]).filter((_, at) => at % 5 === 0)) {
      const config = migrate(card);
      if (shapeOf(card) === 'future') continue;
      expect(shapeOf(config)).toBe('v8');
      expect(shapeOf(composeFullSize(config))).toBe('v8');
      expect(migrate(config)).toBe(config);
    }
  });

  it('puts every line on one side', () => {
    const card = {
      view: 'agenda',
      event_gap: '4px',
      time_grid: { days: { min_day_width: 90 }, hour_height: '40px' },
      month: { weeks: 3, scroll: 'auto' },
      overlay: { views: ['month'], column: { days_to_show: 5 } },
    };
    expect(splitLines(card)).toEqual({
      added: {
        view: 'agenda',
        time_grid: { days: { min_day_width: 90 } },
        month: { scroll: 'auto' },
        overlay: { views: ['month'] },
      },
      rest: {
        event_gap: '4px',
        time_grid: { hour_height: '40px' },
        month: { weeks: 3 },
        overlay: { column: { days_to_show: 5 } },
      },
    });
  });
});
