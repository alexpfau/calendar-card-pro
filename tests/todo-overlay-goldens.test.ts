/**
 * The overlay's configuration before to-dos reach the overlay (spec §8.6, §21): what
 * `overlayConfig` builds from every shape of configuration that could reach it with to-do options,
 * recorded on the tree before landing 4b. A card without lists builds exactly today's overlay, and
 * the list-aware overlay takes its lists from its opener's frame, never from this configuration,
 * so this output does not change for any of them.
 *
 * A record that differs is a stop, not something to update. Never run `vitest -u` on this file.
 * Every name is invented.
 */

import { expect, it } from 'vitest';

import { overlayConfig, overlayView } from '../src/config/overlay';

const BASE = {
  type: 'custom:calendar-card-pro',
  entities: ['calendar.anna', 'calendar.ben'],
  title: 'Family',
};

/** Every configuration a card without lists can carry to-do options in, then cards with lists. */
const CORPUS: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
  ['plain', BASE],
  ['toolbar on', { ...BASE, view: 'month', toolbar: { show: true, overlay: true } }],
  ['todo_lists: []', { ...BASE, todo_lists: [] }],
  ['todo_lists: null', { ...BASE, todo_lists: null }],
  ['a calendar in todo_lists', { ...BASE, todo_lists: ['calendar.family'] }],
  ['a list without an entity', { ...BASE, todo_lists: [{ name: 'x' }] }],
  ['todos: with no list', { ...BASE, todos: { sidebar: 'open', allow_edit: false } }],
  ['toolbar.todos with no list', { ...BASE, toolbar: { show: true, todos: false } }],
  ['overlay.todo_lists alone', { ...BASE, overlay: { todo_lists: ['todo.chores'] } }],
  ['overlay.todos alone', { ...BASE, overlay: { todos: { allow_delete: true } } }],
  ['overlay.toolbar.todos alone', { ...BASE, overlay: { toolbar: { todos: true } } }],
  ['view: todos with no list', { ...BASE, view: 'todos' }],
  ['overlay.view: todos with no list', { ...BASE, overlay: { view: 'todos' } }],
  [
    'a switcher naming todos with no list',
    { ...BASE, toolbar: { show: true, view_switcher_layouts: ['list', 'todos'] } },
  ],
  [
    'an overlay switcher naming todos with no list',
    { ...BASE, overlay: { toolbar: { view_switcher_layouts: ['grid', 'todos'] } } },
  ],
  [
    'every to-do option with no list',
    {
      ...BASE,
      view: 'todos',
      todos: { sidebar: 'open', sidebar_mode: 'today', allow_edit: false },
      toolbar: { show: true, todos: true, view_switcher_layouts: ['month', 'todos'] },
      overlay: { view: 'todos', todos: { allow_delete: true }, toolbar: { todos: false } },
    },
  ],
  ['a card with a list', { ...BASE, todo_lists: ['todo.chores'] }],
  [
    'a card with a list and an overlay block',
    {
      ...BASE,
      view: 'todos',
      todo_lists: ['todo.chores', { entity: 'todo.shopping', show_in_calendar: false }],
      todos: { allow_delete: false },
      overlay: {
        view: 'todos',
        todo_lists: ['todo.other'],
        todos: { allow_delete: true },
        toolbar: { view_switcher_layouts: ['grid', 'month'] },
      },
    },
  ],
];

it('builds the overlay’s configuration as recorded', async () => {
  const text = CORPUS.map(
    ([name, raw]) =>
      `## ${name}\nopens in: ${overlayView(raw)}\n${JSON.stringify(overlayConfig(raw), null, 2)}`,
  ).join('\n');
  await expect(`${text}\n`).toMatchFileSnapshot('./__snapshots__/todo-overlay-goldens/config.txt');
});
