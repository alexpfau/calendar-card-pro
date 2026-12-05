import { afterEach, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { parseGuideCard } from './guide-config';
import { pushed } from './helpers/todo-fakes';
import { mountStory, shadow, text } from './story-card';

// The Family Hub proposal's four lists, with explicit display options to exercise the parser.
const YAML = `
type: custom:calendar-card-pro
view: list
days_to_show: 3
list:
  lanes: true
entities:
  - entity: calendar.anna
  - entity: calendar.ben
todo_lists:
  - entity: todo.anna
    link_calendar: calendar.anna
  - entity: todo.ben
    link_calendar: calendar.ben
  - entity: todo.household
    name: Household
    lane: Home
  - entity: todo.shopping
    name: Shopping
    show_in_calendar: false
todos:
  sidebar: closed
  view_in: full_size
  show_completed: false
  show_notes: true
`;

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps story calendars, to-do lists, and display options in their own blocks', () => {
  const { config, entities } = parseGuideCard(YAML, 'Family Hub test fixture');
  expect(entities).toEqual([{ entity: 'calendar.anna' }, { entity: 'calendar.ben' }]);
  expect(config.todo_lists).toEqual([
    { entity: 'todo.anna', link_calendar: 'calendar.anna' },
    { entity: 'todo.ben', link_calendar: 'calendar.ben' },
    { entity: 'todo.household', name: 'Household', lane: 'Home' },
    { entity: 'todo.shopping', name: 'Shopping', show_in_calendar: false },
  ]);
  expect(config.todos).toEqual({
    sidebar: 'closed',
    view_in: 'full_size',
    show_completed: false,
    show_notes: true,
  });
});

it(
  'mounts a story with calendar events and subscribed to-dos in their lanes',
  { timeout: 10_000 },
  async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FROZEN_NOW);
    const { config } = parseGuideCard(YAML, 'Family Hub test fixture');
    const requests: string[] = [];
    const card = await mountStory(config, {
      payload: {
        'calendar.anna': [
          {
            summary: 'School concert',
            start: { dateTime: '2026-06-17T18:00:00Z' },
            end: { dateTime: '2026-06-17T19:00:00Z' },
          },
        ],
      },
      todoItems: {
        'todo.anna': [pushed('a1', 'Pack the music folder', { due: '2026-06-17' })],
        'todo.ben': [pushed('b1', 'Bring the camera', { due: '2026-06-17' })],
        'todo.household': [
          pushed('h1', 'Water the plants', { due: '2026-06-17' }),
          pushed('h2', 'Fold the towels', { due: '2026-06-17', status: 'completed' }),
        ],
        'todo.shopping': [pushed('s1', 'Buy apples', { due: '2026-06-17' })],
      },
      requests,
    });

    const root = shadow(card);
    expect(requests.some((path) => path.startsWith('calendars/calendar.anna?'))).toBe(true);
    expect(text(root.querySelector('.event-title'))).toBe('School concert');
    // The first paint can finish before the to-do module loads and the lists push their snapshots.
    const readTasks = () =>
      [...root.querySelectorAll('.todo-cell .todo-title')].map((title) => ({
        title: text(title),
        lane: title.closest('.lane-cell')?.getAttribute('data-lane'),
        day: title.closest('.lane-day')?.querySelector('[id^="calendar-card-day-"]')?.id,
      }));
    const expected = expect.arrayContaining([
      {
        title: 'Pack the music folder',
        lane: 'calendar.anna',
        day: 'calendar-card-day-2026-06-17',
      },
      {
        title: 'Bring the camera',
        lane: 'calendar.ben',
        day: 'calendar-card-day-2026-06-17',
      },
      { title: 'Water the plants', lane: 'Home', day: 'calendar-card-day-2026-06-17' },
    ]);
    const tasks = await vi.waitFor(
      () => {
        const rendered = readTasks();
        expect(rendered).toEqual(expected);
        return rendered;
      },
      { timeout: 5_000 },
    );
    expect(tasks).toHaveLength(3);
  },
);
