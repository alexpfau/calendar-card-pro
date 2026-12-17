import { afterEach, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { parseGuideCard } from './guide-config';
import { pushed } from './helpers/todo-fakes';
import { mountStory, readStoryCard, shadow, text, withOptions } from './story-card';
import * as Config from '../src/config/config';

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
        lane: 'profile:anna',
        day: 'calendar-card-day-2026-06-17',
      },
      {
        title: 'Bring the camera',
        lane: 'profile:ben',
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

/**
 * What each story page promises its lists do on the days, pinned by value rather than read off
 * the page, so a line dropped from a page fails here instead of changing the expectation with it:
 * the lists drawn on calendar days, and whether a checked to-do stays there.
 */
const PEOPLE = ['todo.anna', 'todo.ben', 'todo.household'];
const STORIES_WITH_LISTS: Record<
  string,
  { lists: string[]; onDays: string[]; keepsChecked: boolean }
> = {
  'family-calendar': { lists: [...PEOPLE, 'todo.shopping'], onDays: PEOPLE, keepsChecked: true },
  'small-card-big-picture': {
    lists: [...PEOPLE, 'todo.shopping'],
    onDays: PEOPLE,
    keepsChecked: false,
  },
  'today-and-tomorrow': { lists: PEOPLE, onDays: PEOPLE, keepsChecked: false },
  'one-calendar-many-purposes': {
    lists: ['todo.errands'],
    onDays: ['todo.errands'],
    keepsChecked: false,
  },
};

it.each(Object.keys(STORIES_WITH_LISTS))(
  '%s: puts each list’s dated to-dos on their day as its page says',
  { timeout: 10_000 },
  async (page) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FROZEN_NOW);
    const { config } = readStoryCard(page);
    // Its lists under their profiles, read in the order the card reads them (backlog item 821).
    const read = Config.readProfileConfig(config).config;
    const lists = (read.todo_lists as Array<Record<string, unknown>>).map((l) => String(l.entity));
    expect(lists, `${page} prints its lists`).toEqual(STORIES_WITH_LISTS[page].lists);
    const todoItems = Object.fromEntries(
      lists.map((id) => [
        id,
        [
          pushed(`${id}-open`, `Open on ${id}`, { due: '2026-06-17' }),
          pushed(`${id}-done`, `Done on ${id}`, { due: '2026-06-17', status: 'completed' }),
        ],
      ]),
    );
    // In List, where every story draws its to-dos as rows.
    const card = await mountStory(withOptions(config, { view: 'list' }), {
      payload: {},
      todoItems,
    });
    const root = shadow(card);
    const { onDays, keepsChecked } = STORIES_WITH_LISTS[page];
    const expected = onDays.flatMap((id) => [
      `Open on ${id}`,
      ...(keepsChecked ? [`Done on ${id}`] : []),
    ]);
    await vi.waitFor(
      () => {
        // A text label, such as the hallway's 👜, leads the title it stands in, and so does a
        // profile's avatar (backlog item 821), here its initials: the test's Home Assistant holds no
        // picture for the person a linked list's label names.
        const drawn = [...root.querySelectorAll('.todo-cell .todo-title')].map((t) =>
          [...t.childNodes]
            .filter((node) =>
              node instanceof Element
                ? !node.matches('.todo-avatar-lead')
                : node.nodeType === Node.TEXT_NODE,
            )
            .map((node) => node.textContent ?? '')
            .join('')
            .trim()
            .replace(/^\P{L}+/u, ''),
        );
        expect([...drawn].sort()).toEqual([...expected].sort());
      },
      { timeout: 5_000 },
    );
  },
);

// Grid places a timed to-do by measuring the hours, which happy-dom cannot, so this case draws
// a dated one in the all-day band; tests/todo-grid.test.ts covers placement at a time.
it(
  'today-and-tomorrow: draws a dated to-do in Grid’s all-day band, with its calendar’s face',
  { timeout: 10_000 },
  async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FROZEN_NOW);
    const { config } = readStoryCard('today-and-tomorrow');
    expect(config.view).toBe('grid');
    const card = await mountStory(config, {
      payload: {},
      states: {
        'person.anna': {
          entity_id: 'person.anna',
          state: 'home',
          attributes: { friendly_name: 'Anna', entity_picture: '/local/anna.png' },
        },
      },
      todoItems: {
        'todo.anna': [pushed('a1', 'Call the garage', { due: '2026-06-17' })],
        'todo.ben': [],
        'todo.household': [],
      },
    });
    const root = shadow(card);
    await vi.waitFor(
      () => {
        const pill = root.querySelector('.todo-grid-pill:not(.todo-grid-entry)');
        expect(text(pill?.querySelector('.todo-grid-title'))).toBe('Call the garage');
        // The list follows Anna's calendar, so it carries her label.
        expect(pill?.querySelector('.todo-grid-label')).not.toBeNull();
      },
      { timeout: 5_000 },
    );
  },
);
