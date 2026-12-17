/**
 * The Chores & Shopping card, read off its page and mounted: a card of to-do lists alone.
 *
 * The page promises a card with no calendar that opens on All, every list as a card in the
 * page's order, and notes under a title on a list's own page but not on All. A card that kept
 * a calendar, or listed its lists in another order, would still render and look plausible.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { pushed } from './helpers/todo-fakes';
import { mountStory, readStoryCard, shadow, text } from './story-card';

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const ITEMS = {
  'todo.shopping': [
    pushed('s1', 'Milk'),
    pushed('s2', 'Bread', { description: 'Whole grain, sliced' }),
  ],
  'todo.household': [
    pushed('h1', 'Clean the oven', { due: '2026-06-14' }),
    pushed('h2', 'Water the plants', { due: '2026-06-17' }),
  ],
};

describe('the Chores & Shopping card behaves as its page describes', () => {
  it('holds the lists alone, with no calendar to ask', () => {
    const { config, entities } = readStoryCard('chores-and-shopping');
    expect(entities).toEqual([]);
    // Each list under a profile of its own (backlog item 821), in the page's order.
    const lists = (config.profiles as Array<{ todo_lists?: Array<{ entity: string }> }>).flatMap(
      (profile) => (profile.todo_lists ?? []).map((list) => list.entity),
    );
    expect(lists).toEqual(['todo.shopping', 'todo.household']);
  });

  it(
    'opens on All, a card per list in the page’s order, notes in a line or two',
    { timeout: 15_000 },
    async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(FROZEN_NOW);
      const requests: string[] = [];
      const card = await mountStory(readStoryCard('chores-and-shopping').config, {
        payload: {},
        requests,
        todoItems: ITEMS,
      });
      const root = shadow(card);
      const names = () =>
        [...root.querySelectorAll('.todo-board-card .todo-list-name')].map((name) => text(name));
      const rows = () => [...root.querySelectorAll('.todo-board-card .todo-title')].map(text);
      await vi.waitFor(
        () => {
          expect(names()).toEqual(['Shopping', 'Household']);
          expect(rows()).toContain('Bread');
        },
        { timeout: 5_000 },
      );
      expect(requests).toEqual([]);
      expect(text(root.querySelector('.todo-tile.selected .todo-tile-name'))).toBe('All');
      // All's cards draw a to-do's notes in a line or two (backlog item 755).
      expect(text(root.querySelector('.todo-board-card .todo-note-line'))).toBe(
        'Whole grain, sliced',
      );

      (root.querySelector('[data-at="list:todo.shopping"]') as HTMLElement).click();
      await vi.waitFor(
        () => expect(text(root.querySelector('.todo-notes'))).toBe('Whole grain, sliced'),
        { timeout: 5_000 },
      );
    },
  );
});
