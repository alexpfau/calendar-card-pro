/**
 * The overdue to-dos' dot on the toolbar (backlog item 1028), with the real `todos.js`: one per card,
 * on whatever opens the to-dos, `◧` where it is drawn and the switcher's To-do otherwise, in every form
 * either takes, and none while the to-dos are open. Every form a card draws is walked against that rule,
 * which is stated here in the drawn controls alone. Only Home Assistant is a fake.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** Home Assistant for Anna, with one list and her calendar. */
function home() {
  const fake = fakeTodoHass({
    user: 'u-anna',
    lists: {
      [CHORES]: { state: '2', attributes: { supported_features: 127, friendly_name: 'Chores' } },
    },
  });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', supported_features: 7 },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
  } as unknown as Types.Hass;
  return { fake, hass };
}

let recorder: Recorder;

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

const LATE = [
  pushed('w1', 'Water the plants', { due: '2026-11-18' }),
  pushed('w2', 'Pack the bag', { due: '2026-11-19' }),
];

async function resize(card: Card, width: number): Promise<void> {
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
}

async function mount(config: Record<string, unknown>, width: number, items = LATE) {
  const at = home();
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', config_version: 8, ...config });
  card.hass = at.hass;
  document.body.appendChild(card);
  await settle([card]);
  await resize(card, width);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  if (at.fake.live(CHORES).length > 0) at.fake.push(CHORES, items);
  await settle([card]);
  return { card, at };
}

const all = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** What opens the to-dos on a card: `◧`, which goes first, and To-do wherever the switcher has it. */
const openers = (card: Card) => [
  ...all(card, '.todos-button'),
  ...all(card, '.card-toolbar [data-view="todos"]'),
];

/** The form an opener takes. */
function formOf(opener: HTMLElement): string {
  if (opener.matches('.todos-button')) return 'button';
  if (opener.closest('.todo-title-row')) return 'title row';
  if (opener.closest('[data-minimal]')) return 'minimal';
  if (opener.closest('.split')) return 'split';
  return opener.querySelector('.toolbar-button-label') ? 'word' : 'icon';
}

const nameOf = (element: HTMLElement) =>
  element.getAttribute('aria-label') ?? element.textContent!.trim();

/**
 * Holds a card to the rule, and says which form carries the dot: exactly the first of what opens the
 * to-dos, saying the count, unless they are open or none is overdue.
 */
function carrier(card: Card, late: boolean, what: string): string | undefined {
  const drawn = openers(card);
  const open =
    drawn.some((each) => each.getAttribute('aria-pressed') === 'true') ||
    drawn.some((each) => each.matches('.todos-button[aria-expanded="true"]'));
  const expected = late && !open ? drawn.slice(0, 1) : [];
  const marked = all(card, '.card-toolbar .overdue');
  expect(marked.map(formOf), what).toEqual(expected.map(formOf));
  const counted = all(card, '.card-toolbar button').filter((each) => /overdue/.test(nameOf(each)));
  expect(counted, what).toEqual(expected);
  for (const each of counted)
    expect(nameOf(each), what).toMatch(/^(To-do|To-do lists), 2 overdue$/);
  return marked[0] && formOf(marked[0]);
}

const BEN_ONLY = [{ condition: 'user', users: ['u-ben'] }];

const profile = (extra: Record<string, unknown> = {}) => ({
  id: 'anna',
  name: 'Anna',
  calendars: [ANNA],
  todo_lists: [CHORES],
  ...extra,
});

const CARD = { profiles: [profile()], view: 'agenda' };
const SWITCHER = { show: true, view_switcher: true };

/** Each card by what sets its form, and the forms that carry the dot on it from 280 to 1200 px. */
const CARDS: ReadonlyArray<readonly [string, Record<string, unknown>, ReadonlyArray<string>]> = [
  ['as it comes', { ...CARD, toolbar: SWITCHER }, ['split', 'icon', 'word', 'button']],
  ['without ◧', { ...CARD, toolbar: { ...SWITCHER, todos: false } }, ['split', 'icon', 'word']],
  [
    'without a switcher',
    { ...CARD, toolbar: { show: true, view_switcher: false } },
    ['minimal', 'button'],
  ],
  [
    'without either',
    { ...CARD, toolbar: { show: true, view_switcher: false, todos: false } },
    ['minimal'],
  ],
  ['without a toolbar', { ...CARD, title: 'Family', toolbar: { show: false } }, ['title row']],
  [
    'with two entries',
    { ...CARD, views: ['agenda', 'todos'], toolbar: SWITCHER },
    ['split', 'word', 'button'],
  ],
  ['without a To-do entry', { ...CARD, views: ['agenda', 'month'], toolbar: SWITCHER }, ['button']],
  [
    'without either way in',
    { ...CARD, views: ['agenda', 'month'], toolbar: { ...SWITCHER, todos: false } },
    [],
  ],
  [
    'with a list its viewer may not see',
    {
      profiles: [
        profile({ todo_lists: undefined }),
        profile({ id: 'ben', name: 'Ben', calendars: undefined, visibility: BEN_ONLY }),
      ],
      toolbar: SWITCHER,
    },
    [],
  ],
];

const WIDTHS = [280, 390, 600, 760, 1200];
const CLOSED = { sidebar: 'closed' };

describe('the overdue to-dos’ dot', () => {
  it.each(CARDS)('is on the one thing that opens the to-dos, %s', async (_, config, forms) => {
    const { card } = await mount({ ...config, todos: CLOSED }, WIDTHS[0]);
    const seen = new Set<string>();
    for (const width of [...WIDTHS, ...[...WIDTHS].reverse()]) {
      await resize(card, width);
      const form = carrier(card, true, `${width}px`);
      if (form) seen.add(form);
      // Open, no control says it; closed the way it was opened, the same one does again.
      const opener = openers(card)[0];
      if (!opener) continue;
      const back = opener.matches('.todos-button')
        ? '.todos-button'
        : ':is(.view-switcher-segment, .view-switcher-pill):not([data-view="todos"])';
      opener.click();
      await settle([card]);
      expect(carrier(card, true, `${width}px, opened`)).toBeUndefined();
      all(card, back)[0].click();
      await settle([card]);
      expect(carrier(card, true, `${width}px, closed again`)).toBe(form);
    }
    expect([...seen]).toEqual(forms);
  });

  it.each(CARDS)('is nowhere once nothing is overdue, %s', async (_, config) => {
    const { card } = await mount({ ...config, todos: CLOSED }, WIDTHS[0], [
      pushed('w1', 'Water the plants', { due: '2026-11-21' }),
    ]);
    for (const width of WIDTHS) {
      await resize(card, width);
      expect(carrier(card, false, `${width}px`)).toBeUndefined();
    }
  });

  it('leaves a word’s segment its word, and names it with the count', async () => {
    const toolbar = { ...SWITCHER, todos: false };
    const { card } = await mount({ ...CARD, toolbar, todos: CLOSED }, 1200);
    const entry = all(card, '[data-view="todos"]')[0];
    expect(entry.textContent!.trim()).toBe('To-do');
    expect(entry.getAttribute('aria-label')).toBe('To-do, 2 overdue');
    expect(all(card, '[data-view="agenda"]')[0].hasAttribute('aria-label')).toBe(false);
  });
});
