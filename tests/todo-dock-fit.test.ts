/**
 * The sidebar's fit check against the layouts' own width rules (spec §6.2): beside a docked
 * sidebar, Columns and Grid draw exactly the layout and the day count they draw across the card,
 * so docking never sends either into a fallback. Each case runs a card with lists and the same
 * card without, side by side, through the same widths, growing and then shrinking past each
 * threshold, and compares what each draws at every step.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as Loader from '../src/utils/todos-loader';
import { configFingerprint, writeViewChoice } from '../src/utils/view-choice';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  preview: boolean;
  requestedView: string;
  effectiveView: string;
  updateComplete: Promise<unknown>;
};

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
  for (const surface of ['view', 'sidebar', 'filter'] as const) {
    TodoConfig.TODO_SURFACES.add(surface);
  }
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Home Assistant with one calendar and one list. */
function home(): Types.Hass {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '0', attributes: { supported_features: 127 } } },
  });
  return {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/** Mounts a card, unmeasured. */
async function mount(config: Record<string, unknown>, hass: Types.Hass): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await settle([card]);
  return card;
}

/** Gives both cards a width, and waits for it to settle and `todos.js` to land. */
async function widen(cards: Card[], width: number): Promise<void> {
  for (const card of cards) deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(cards);
}

/** What a card draws: its layout, its day columns, and whether the sidebar docks. */
function drawn(card: Card): { view: string; days: number; docked: boolean } {
  const root = card.shadowRoot!;
  return {
    view: card.effectiveView,
    days: root.querySelectorAll('.day-column, .grid-day-header').length,
    docked: !!root.querySelector('.todo-sidebar'),
  };
}

/** Widths from `from` to `to` and back, in steps. */
function sweep(from: number, to: number, step: number): number[] {
  const up: number[] = [];
  for (let width = from; width <= to; width += step) up.push(width);
  return [...up, ...[...up].reverse().slice(1)];
}

const CASES: ReadonlyArray<[string, Record<string, unknown>, number, number]> = [
  ['Columns with 4 days', { view: 'column', days_to_show: 4 }, 720, 1400],
  ['Columns with 7 days', { view: 'column', days_to_show: 7 }, 720, 1600],
  ['Grid with 7 days', { view: 'grid', days_to_show: 7 }, 720, 1600],
  ['Grid with 3 days', { view: 'grid', days_to_show: 3 }, 720, 1200],
];

describe('the sidebar’s fit check against Columns and Grid', () => {
  it.each(CASES)(
    '%s draws beside the sidebar what it draws across the card, growing and shrinking',
    async (_, layout, from, to) => {
      const hass = home();
      const withLists = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const without = await mount(layout, hass);
      const seen: string[] = [];
      let docked = 0;
      for (const width of sweep(from, to, 8)) {
        await widen([withLists, without], width);
        const lists = drawn(withLists);
        const plain = drawn(without);
        if (lists.docked) docked += 1;
        seen.push(
          `${width}: ${lists.view}/${lists.days}${lists.docked ? ' docked' : ''} vs ${plain.view}/${plain.days}`,
        );
        expect(
          { view: lists.view, days: lists.days },
          `at ${width} px, after ${seen.slice(-4).join('; ')}`,
        ).toEqual({ view: plain.view, days: plain.days });
      }
      // Proves the sweep reached widths where the sidebar does dock.
      expect(docked, seen.join('\n')).toBeGreaterThan(0);
    },
    60_000,
  );

  it('does not dock a 4-day Columns card measured first at 900 px, where it would draw List', async () => {
    const hass = home();
    const withLists = await mount({ view: 'column', days_to_show: 4, todo_lists: [CHORES] }, hass);
    const without = await mount({ view: 'column', days_to_show: 4 }, hass);
    await widen([withLists, without], 900);
    expect(drawn(without)).toEqual({ view: 'column', days: 4, docked: false });
    expect(drawn(withLists)).toEqual({ view: 'column', days: 4, docked: false });
  });

  it('docks a card being edited by the layout it draws there, not by a layout the switcher picked', async () => {
    const hass = home();
    const layout = {
      view: 'column',
      days_to_show: 4,
      toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['column', 'list'] },
      todo_lists: [CHORES],
    };
    // This device picked List; the editor's preview draws the configured Columns.
    writeViewChoice(
      configFingerprint({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout }),
      'list',
    );
    const card = await mount(layout, hass);
    expect(card.requestedView).toBe('list');
    card.preview = true;
    await settle([card]);
    await widen([card], 900);
    expect(drawn(card)).toEqual({ view: 'column', days: 4, docked: false });
    // Proves the preview still docks where Columns keeps its 4 days beside the sidebar.
    await widen([card], 1400);
    expect(drawn(card)).toEqual({ view: 'column', days: 4, docked: true });
  });
});
