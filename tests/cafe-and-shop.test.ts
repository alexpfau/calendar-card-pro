/**
 * The Café & Shop card, read off its page and mounted: staff who hold nothing, two shared lists
 * that take assignees, and Only.
 *
 * The page promises a chip for each of Maya, Ben and Leo ahead of the others though none holds a
 * calendar or a list, a job handed to Maya drawn with her face, and Only Maya showing her jobs on
 * both lists and nothing else. A card that read the staff as nothing, or lost `belongs_to` on a
 * list, would still render and look plausible.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { pushed } from './helpers/todo-fakes';
import { mountStory, readStoryCard, settle, shadow, text } from './story-card';

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const line = (who: string) => `CCP-META/1: assignee=${who}`;

const ITEMS = {
  'todo.cafe': [
    pushed('c1', 'Prepare party', { description: line('person.maya') }),
    pushed('c2', 'Order oat milk', { description: line('ben') }),
    pushed('c3', 'Descale the machine'),
  ],
  'todo.shop': [
    pushed('s1', 'Restock postcards', { description: line('person.maya') }),
    pushed('s2', 'Wipe the display case'),
  ],
};

const STATES = {
  'person.maya': {
    entity_id: 'person.maya',
    state: 'home',
    attributes: { friendly_name: 'Maya', entity_picture: '/api/image/maya.png' },
  },
};

async function cafe() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  const card = await mountStory(readStoryCard('cafe-and-shop').config, {
    payload: {},
    states: STATES,
    todoItems: ITEMS,
  });
  const root = shadow(card);
  await vi.waitFor(() => expect(root.querySelector('.legend-button')).not.toBeNull(), {
    timeout: 5_000,
  });
  return { card, root };
}

/** The chips, by key. */
const chips = (root: ShadowRoot) =>
  [...root.querySelectorAll<HTMLElement>('.legend-chip')].map((chip) => chip.dataset.calendar);

/** The to-dos the To-dos view draws on All, by title. */
const drawn = (root: ShadowRoot) =>
  [...root.querySelectorAll('.todo-pane .todo-row[data-key] .todo-title')].map(text);

describe('the Café & Shop card behaves as its page describes', () => {
  it('holds three people with nothing under them and two shared lists', () => {
    const { config, entities } = readStoryCard('cafe-and-shop');
    // Every one a profile (backlog item 821): the staff holding nothing, the shifts calendar in a
    // profile of its own, and each business's list under its profile.
    const profiles = config.profiles as Array<Record<string, unknown>>;
    const holds = (profile: Record<string, unknown>) => [
      ...((profile.calendars ?? []) as unknown[]),
      ...((profile.todo_lists ?? []) as unknown[]),
    ];
    expect(profiles.filter((each) => holds(each).length === 0).map((each) => each.name)).toEqual([
      'Maya',
      'Ben',
      'Leo',
    ]);
    expect(entities.map((entity) => entity.entity)).toEqual(['calendar.shifts_bookings']);
    expect(
      profiles
        .filter((each) => Array.isArray(each.todo_lists))
        .map((each) => [
          each.id,
          (each.todo_lists as Array<Record<string, unknown>>).map((list) => list.entity),
        ]),
    ).toEqual([
      ['cafe', ['todo.cafe']],
      ['shop', ['todo.shop']],
    ]);
  });

  it(
    'gives the staff chips ahead of the others, and Only in the filter’s menu',
    { timeout: 15_000 },
    async () => {
      const { root } = await cafe();
      // Keyed by profile once the card reads the story's older YAML through its upgrade.
      expect(chips(root)).toEqual([
        'profile:maya',
        'profile:ben',
        'profile:leo',
        'profile:shifts_bookings',
        'profile:cafe',
        'profile:shop',
      ]);
      // Only lives in the filter's menu, whose button every card with Only draws (RD3 §8).
      expect(root.querySelector('.legend-only-control')).toBeNull();
      expect(root.querySelector('.legend-menu-only[aria-label="Show only Maya"]')).not.toBeNull();
    },
  );

  it(
    'shows Maya’s jobs on both lists and nothing else under Only Maya',
    { timeout: 15_000 },
    async () => {
      const { card, root } = await cafe();
      (root.querySelector('.legend-menu-only[aria-label="Show only Maya"]') as HTMLElement).click();
      await settle(card);
      (root.querySelector('[data-view="todos"]') as HTMLElement).click();
      await settle(card);
      await settle(card);
      await vi.waitFor(() => expect(drawn(root)).toEqual(['Prepare party', 'Restock postcards']), {
        timeout: 5_000,
      });
    },
  );
});
