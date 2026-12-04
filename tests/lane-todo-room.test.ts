import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { todoStyles } from '../src/todos/styles';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/todos-loader')>()),
  loadTodos: () => new Promise(() => {}),
}));

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/**
 * What the card hands the to-do stylesheet for a lane's room (backlog item 699): the largest scale
 * a ring is drawn at, and the scrolling tracks taking the stylesheet's own room. The room's
 * arithmetic is `lanes.test.ts`.
 */

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

describe('the largest scale a to-do is drawn at on the calendar days', () => {
  const entities = [
    { entity: ANNA, text_scale: 1.25 },
    BEN,
    { entity: 'calendar.leo', text_scale: 2 },
  ];

  it('is that of the largest linked calendar among the lists that show there', () => {
    const lists = [
      { entity: 'todo.anna', link_calendar: ANNA },
      { entity: 'todo.ben', link_calendar: BEN },
      { entity: 'todo.leo', link_calendar: 'calendar.leo', show_in_calendar: false },
    ];
    expect(TodoConfig.calendarDayScale(lists, entities)).toBe(1.25);
    // A list that links nothing, or a calendar the card does not draw, is at 1.
    expect(TodoConfig.calendarDayScale([{ entity: 'todo.ben' }], entities)).toBe(1);
    expect(
      TodoConfig.calendarDayScale(
        [{ entity: 'todo.x', link_calendar: 'calendar.nobody' }],
        entities,
      ),
    ).toBe(1);
    expect(TodoConfig.calendarDayScale(undefined, entities)).toBe(1);
    // A full-size card's opener's lists link as the opener resolved them: a list that links a
    // calendar only as written, which the opener did not resolve, is drawn at 1.
    const asWritten = [{ entity: 'todo.anna', link_calendar: ANNA }];
    expect(TodoConfig.calendarDayScale(asWritten, entities, true)).toBe(1);
    expect(
      TodoConfig.calendarDayScale([{ ...asWritten[0], linked: { entity: ANNA } }], entities, true),
    ).toBe(1.25);
    // A scale at or under nothing is no scale.
    expect(
      TodoConfig.calendarDayScale(
        [{ entity: 'todo.anna', link_calendar: ANNA }],
        [{ entity: ANNA, text_scale: -1 }],
      ),
    ).toBe(1);
  });
});

const HOLD = Constants.TIMING.TODOS_FIRST_PAINT_HOLD;
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(FROZEN_NOW);
  Constants.TIMING.TODOS_FIRST_PAINT_HOLD = 0;
  localStorage.clear();
});
afterEach(() => {
  Constants.TIMING.TODOS_FIRST_PAINT_HOLD = HOLD;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

async function mount(config: Record<string, unknown>, width = 260) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
    setConfig(config: Record<string, unknown>): void;
    fitToWidth(widthPx: number): void;
    hass: Types.Hass;
    readonly updateComplete: Promise<boolean>;
  };
  card.setConfig({
    entities: [{ entity: ANNA, text_scale: 1.25 }, { entity: BEN }],
    days_to_show: 2,
    show_empty_days: true,
    view: 'list',
    lanes: true,
    ...config,
  });
  card.hass = {
    states: {
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
      [BEN]: { entity_id: BEN, state: 'off', attributes: { friendly_name: 'Ben' } },
    },
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async () => [
      {
        summary: 'Dinner',
        start: { dateTime: '2026-06-17T18:00:00Z' },
        end: { dateTime: '2026-06-17T19:00:00Z' },
      },
    ]),
    callService: vi.fn(),
    localize: (key: string) => key,
    connection: { subscribeMessage: vi.fn(() => Promise.reject({ code: 'unknown_command' })) },
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await vi.waitFor(() => expect(card.shadowRoot?.textContent).toContain('Dinner'));
  card.fitToWidth(width);
  await card.updateComplete;
  await card.updateComplete;
  return card;
}

describe('the widest line a Columns lane’s start can stand beside', () => {
  const widths = (extra: Record<string, unknown>) =>
    ViewConfig.columnRuleWidths({ ...buildConfig({ lanes: true }), ...extra } as Types.Config);

  it('is the rail, a day’s rule where lanes draw one, and each week and month rule that is drawn', () => {
    expect(widths({})).toEqual(['1px', '1px']);
    expect(widths({ day_separator_width: '9px' })).toEqual(['1px', '9px']);
    expect(widths({ day_separator_width: '0px' })).toEqual(['1px']);
    expect(widths({ week_separator_width: '3px', month_separator_width: '5px' })).toEqual([
      '1px',
      '1px',
      '3px',
      '5px',
    ]);
    // A blank width is no rule, and would make the whole `max()` invalid.
    expect(widths({ day_separator_width: '' })).toEqual(['1px']);
    expect(widths({ week_separator_width: '  ', month_separator_width: '' })).toEqual([
      '1px',
      '1px',
    ]);
  });

  it('is written on the card’s Columns grid where to-dos stand on its days', async () => {
    const card = await mount(
      {
        view: 'column',
        todo_lists: [{ entity: 'todo.anna', link_calendar: ANNA }],
        day_separator_width: '9px',
      },
      1200,
    );
    const grid = card.shadowRoot!.querySelector<HTMLElement>('.column-grid')!;
    expect(grid.style.getPropertyValue('--todo-day-rule-width')).toBe('max(1px, 9px)');
  });
});

describe('a laned List on a card whose lists put to-dos on its days', () => {
  it('writes the scale, and has the scrolling tracks take the stylesheet’s room as it is', async () => {
    const card = await mount({
      todo_lists: [{ entity: 'todo.anna', link_calendar: ANNA }],
      lane_separator_width: 'calc(9px)',
    });
    const matrix = card.shadowRoot!.querySelector<HTMLElement>('.lane-matrix')!;
    expect(matrix.classList.contains('lane-matrix-scrolls')).toBe(true);
    expect(matrix.style.gridTemplateColumns).toContain(
      'minmax(calc(112px + var(--calendar-card-lane-start-room, 0px)), 1fr)',
    );
    const todoDays = card.shadowRoot!.querySelector<HTMLElement>('.todo-days')!;
    expect(todoDays.style.getPropertyValue('--todo-day-ring-scale')).toBe('1.25');
  });

  it('keeps the pixel track where the lane rule is blank, and writes it as none', async () => {
    const card = await mount({
      todo_lists: [{ entity: 'todo.anna', link_calendar: ANNA }],
      lane_separator_width: '',
    });
    const matrix = card.shadowRoot!.querySelector<HTMLElement>('.lane-matrix')!;
    expect(matrix.classList.contains('lane-matrix-scrolls')).toBe(true);
    expect(matrix.style.gridTemplateColumns).toMatch(
      /^max-content repeat\(2, minmax\(\d+(\.\d+)?px, 1fr\)\)$/,
    );
    expect(matrix.style.getPropertyValue('--calendar-card-lane-separator-width')).toBe('0px');
  });

  it('writes nothing of it where no calendar is scaled, and the plain track on a card without lists', async () => {
    const unscaled = await mount({
      entities: [{ entity: ANNA }, { entity: BEN }],
      todo_lists: [{ entity: 'todo.anna', link_calendar: ANNA }],
    });
    expect(
      unscaled
        .shadowRoot!.querySelector<HTMLElement>('.todo-days')!
        .style.getPropertyValue('--todo-day-ring-scale'),
    ).toBe('');
    document.body.innerHTML = '';
    const plain = await mount({});
    expect(
      plain.shadowRoot!.querySelector<HTMLElement>('.lane-matrix')!.style.gridTemplateColumns,
    ).toBe('max-content repeat(2, minmax(112px, 1fr))');
  });
});

describe('a to-do ring’s focus outline in a scrolling List', () => {
  it('stays within the 1.5px the ring keeps from the line, under which the dates’ ground passes', () => {
    const rules = declarations(todoStyles(css).cssText).filter((decl) =>
      decl.selectors.includes('.lane-matrix-scrolls input.todo-ring:focus-visible'),
    );
    const value = (property: string) =>
      parseFloat(rules.find((r) => r.property === property)!.value);
    expect(value('outline-width') + value('outline-offset')).toBeLessThanOrEqual(1.5);
  });
});
