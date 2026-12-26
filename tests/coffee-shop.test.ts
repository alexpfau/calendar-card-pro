/**
 * The Coffee Shop card, read off its page and mounted: one shift schedule under each person, filtered to
 * their name, the shop's bookings and jobs under its own profile, a job two people share, and Only.
 *
 * The page promises a chip for each of Sami, Kofi and Elif ahead of the Café's, each person's
 * shifts under their own profile, and Only Kofi showing his shifts and his jobs, the shared one
 * included, and nothing else. A card that dropped a schedule entry's `allowlist`, or read the shared
 * job's second assignee as nobody, would still render and look plausible.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { pushed } from './helpers/todo-fakes';
import { mountStory, readStoryCard, settle, shadow, text, withOptions } from './story-card';

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const line = (who: string) => `CCP-META/1: assignee=${who}`;

/** A timed event on FROZEN_NOW's day or the day after, in UTC. */
const shift = (summary: string, day: '17' | '18', start: string, end: string) => ({
  summary,
  start: { dateTime: `2026-06-${day}T${start}:00Z` },
  end: { dateTime: `2026-06-${day}T${end}:00Z` },
});

const PAYLOAD = {
  'calendar.cafe_shifts': [
    shift('Early shift: Sami', '17', '04:30', '12:30'),
    shift('Mid shift: Kofi', '17', '08:00', '16:30'),
    shift('Late shift: Elif', '17', '10:00', '16:30'),
    shift('Early shift: Kofi', '18', '04:30', '12:30'),
    shift('Late shift: Sami', '18', '09:00', '16:30'),
  ],
  'calendar.cafe_bookings': [shift('Birthday party, 14 guests', '17', '13:00', '15:00')],
};

const ITEMS = {
  'todo.cafe_jobs': [
    pushed('c1', 'Set up the birthday party', {
      due: '2026-06-17',
      description: `Push two tables together.\n${line('kofi,elif')}; priority=high`,
    }),
    pushed('c2', 'Order oat milk', { due: '2026-06-17', description: line('sami') }),
    pushed('c3', 'Write the specials board', { due: '2026-06-17' }),
    pushed('c4', 'Backflush the espresso machine', {
      due: '2026-06-19',
      description: `${line('kofi')}; priority=medium`,
    }),
  ],
};

async function coffeeShop(view?: 'list') {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  const { config } = readStoryCard('coffee-shop');
  const agenda = { ...(config.agenda as object), mode: view };
  const card = await mountStory(view ? withOptions(config, { agenda }) : config, {
    payload: PAYLOAD,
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

/** A title's own text, without the faces and priority marks drawn inside it. */
const titleText = (title: Element) => {
  const copy = title.cloneNode(true) as Element;
  copy
    .querySelectorAll('.ccp-avatar, .todo-faces, .todo-priority')
    .forEach((part) => part.remove());
  return text(copy) ?? '';
};

/** Every event and to-do title the card draws, once each. */
const drawn = (root: ShadowRoot) =>
  [
    ...new Set(
      [...root.querySelectorAll('.event-title:not(.empty-day-title), .todo-title')].map(titleText),
    ),
  ].sort();

/** The letters on the faces drawn on each row of the shared job, wherever it stands. */
const sharedFaces = (root: ShadowRoot) =>
  [...root.querySelectorAll('.todo-row')]
    .filter((row) =>
      [...row.querySelectorAll('.todo-title')].some(
        (title) => titleText(title) === 'Set up the birthday party',
      ),
    )
    .map((row) =>
      [...row.querySelectorAll('.ccp-avatar-initials')].map((face) => text(face)).join(''),
    );

describe('the Coffee Shop card behaves as its page describes', () => {
  it('puts the shifts under each person, filtered to their name, and the jobs under the Café', () => {
    const { config, entities } = readStoryCard('coffee-shop');
    const profiles = config.profiles as Array<Record<string, unknown>>;
    expect(
      profiles.map((profile) => [
        profile.name,
        ((profile.calendars ?? []) as Array<string | Record<string, unknown>>).map((entry) =>
          typeof entry === 'string' ? [entry] : [entry.entity, entry.allowlist],
        ),
        profile.todo_lists ?? [],
      ]),
    ).toEqual([
      ['Sami', [['calendar.cafe_shifts', 'Sami']], []],
      ['Kofi', [['calendar.cafe_shifts', 'Kofi']], []],
      ['Elif', [['calendar.cafe_shifts', 'Elif']], []],
      ['Café', [['calendar.cafe_bookings']], ['todo.cafe_jobs']],
    ]);
    expect(entities.map((entity) => entity.entity)).toEqual([
      'calendar.cafe_shifts',
      'calendar.cafe_shifts',
      'calendar.cafe_shifts',
      'calendar.cafe_bookings',
    ]);
  });

  it(
    'gives each person a chip with their initial, and Only in the filter’s menu',
    { timeout: 15_000 },
    async () => {
      const { root } = await coffeeShop();
      expect(chips(root)).toEqual(['profile:sami', 'profile:kofi', 'profile:elif', 'profile:cafe']);
      expect(
        [...root.querySelectorAll('.legend-chip .ccp-avatar')].map((avatar) => text(avatar)),
      ).toEqual(['S', 'K', 'E', '']);
      expect(root.querySelector('.legend-menu-only[aria-label="Show only Kofi"]')).not.toBeNull();
    },
  );

  /** What Only shows, by person: the shifts in their lane, the jobs in the Café's. */
  const ONLY = {
    Kofi: {
      shifts: ['Early shift: Kofi', 'Mid shift: Kofi'],
      jobs: ['Backflush the espresso machine', 'Set up the birthday party'],
    },
    Elif: { shifts: ['Late shift: Elif'], jobs: ['Set up the birthday party'] },
  };

  for (const [who, { shifts, jobs }] of Object.entries(ONLY)) {
    it(
      `puts ${who}’s shifts in that lane and the jobs in the Café’s under Only ${who} in Columns`,
      { timeout: 15_000 },
      async () => {
        const { card, root } = await coffeeShop();
        expect(card.effectiveView).toBe('column');
        expect(drawn(root)).toContain('Birthday party, 14 guests');
        (
          root.querySelector(`.legend-menu-only[aria-label="Show only ${who}"]`) as HTMLElement
        ).click();
        await settle(card);
        await settle(card);
        const lane = (key: string) => {
          const cells = root.querySelectorAll(`.lane-cell[data-lane="profile:${key}"]`);
          return [...cells].flatMap((cell) =>
            [...cell.querySelectorAll('.event-title:not(.empty-day-title), .todo-title')].map(
              titleText,
            ),
          );
        };
        await vi.waitFor(() => expect(lane(who.toLowerCase()).sort()).toEqual(shifts), {
          timeout: 5_000,
        });
        expect(lane('cafe').sort()).toEqual(jobs);
        for (const other of ['sami', 'kofi', 'elif'].filter((id) => id !== who.toLowerCase())) {
          expect(lane(other)).toEqual([]);
        }
        expect(drawn(root)).toEqual([...shifts, ...jobs].sort());
        // The Café lane's row. The docked sidebar needs a measured width, which happy-dom has not,
        // so its Today is left to the capture plan's checks.
        const faces = sharedFaces(root);
        expect(faces.length).toBeGreaterThan(0);
        expect(new Set(faces)).toEqual(new Set(['KE']));
      },
    );

    it(
      `shows ${who}’s shifts and jobs, the shared one with both faces, under Only ${who} in List`,
      { timeout: 15_000 },
      async () => {
        const { card, root } = await coffeeShop('list');
        expect(card.effectiveView).toBe('list');
        expect(drawn(root)).toContain('Birthday party, 14 guests');
        (
          root.querySelector(`.legend-menu-only[aria-label="Show only ${who}"]`) as HTMLElement
        ).click();
        await settle(card);
        await settle(card);
        await vi.waitFor(() => expect(drawn(root)).toEqual([...shifts, ...jobs].sort()), {
          timeout: 5_000,
        });
        expect(new Set(sharedFaces(root))).toEqual(new Set(['KE']));
      },
    );
  }
});
