/**
 * Presses in Grid's mode menu, one after another at random, on cards of every kind and width, with a
 * to-do sidebar that opens and closes beside them: whatever led there, the menu offers what the width
 * holds, says what is drawn, and keeps what was pressed and nothing else.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { choiceKey } from './helpers/device-choice';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { readChoices } from '../src/utils/card-memory';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Raw = Record<string, unknown>;
type Card = HTMLElement & {
  setConfig(config: Raw): void;
  hass?: Types.Hass;
  readonly effectiveView: string;
  readonly effectiveConfig: Types.Config;
  readonly updateComplete: Promise<unknown>;
  readonly _columnCount: number;
};

const NAMES = ['anna', 'ben', 'mia', 'bins'];
const WIDTHS = [320, 360, 480, 700, 830, 1000, 1280];
const GRIDS: Raw[] = [
  { lanes: true },
  {},
  { lanes: true, day: { lanes: false } },
  { days: { lanes: true } },
  { mode: 'day', lanes: true },
  { lanes: true, days: { min_days_to_show: 1, min_days_fallback: 'cramp' } },
];

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  recorder.install();
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

function home(): Types.Hass {
  const list = { state: '0', attributes: { supported_features: 127 } };
  const fake = fakeTodoHass({ lists: { 'todo.chores': list } });
  const calendars = NAMES.map((name) => {
    const id = `calendar.${name}`;
    return [id, { entity_id: id, state: 'off', attributes: { friendly_name: name } }];
  });
  return {
    ...fake.hass,
    states: { ...fake.hass.states, ...Object.fromEntries(calendars) },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/** A card with this configuration, how to put it on the page and press it, and what it shows. */
function stage(raw: Raw) {
  let card!: Card;
  const root = () => card.shadowRoot!;
  const find = (selector: string) => root().querySelector<HTMLElement>(selector);
  const fit = async (width: number) => {
    deliverWidth(card, width);
    await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map(({ value }) => value));
    await settle([card]);
  };
  const mount = async (width: number) => {
    document.body.replaceChildren();
    card = document.createElement('calendar-card-pro-dev') as unknown as Card;
    card.setConfig(raw);
    card.hass = home();
    document.body.appendChild(card);
    await settle([card]);
    await fit(width);
  };
  const press = async (target: HTMLElement) => {
    target.click();
    await settle([card]);
  };
  const button = () => find('.mode-button[aria-haspopup]')?.textContent?.trim();
  const modes = () => [...root().querySelectorAll<HTMLElement>('.mode-menu [role=menuitemradio]')];
  const mode = () =>
    modes().find((row) => row.getAttribute('aria-checked') === 'true')?.dataset.mode;
  const lanes = () => find('[data-switch="lanes"]');
  const isOn = () => lanes()?.getAttribute('aria-checked') === 'true';
  const beside = () => find('.todo-sidebar') !== null;
  const kept = () =>
    JSON.stringify(
      Object.entries(readChoices(choiceKey(raw)))
        .filter(([name]) => !name.startsWith('sidebar'))
        .map(([name, { value }]) => [name, value])
        .sort(),
    );
  return {
    card: () => card,
    mount,
    fit,
    press,
    find,
    button,
    modes,
    mode,
    lanes,
    isOn,
    beside,
    kept,
  };
}

/** One walk: its card, the presses so far, and what must hold after each. */
async function walk(seed: number): Promise<boolean> {
  let state = seed * 7919 + 17;
  const of = <T>(list: readonly T[]): T => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return list[Math.floor((state / 2147483648) * list.length)];
  };
  const names = NAMES.slice(0, of([2, 3, 4]));
  const raw: Raw = {
    type: 'custom:calendar-card-pro',
    config_version: 8,
    view: 'time_grid',
    days_to_show: of([3, 7]),
    time_grid: GRIDS[seed % GRIDS.length],
    profiles: names.map((name, at) => ({
      name,
      calendars: [`calendar.${name}`],
      ...(at === 0 && { todo_lists: ['todo.chores'] }),
    })),
    todos: { sidebar: 'closed', sidebar_width: of([280, 340]) },
    toolbar: { show: true },
  };
  let width = of(WIDTHS);
  const trail = [`${JSON.stringify(raw.time_grid)}, ${names.length} people at ${width}`];
  const { card, mount, fit, press, find, button, modes, mode, lanes, isOn, beside, kept } =
    stage(raw);
  let stood = false;
  /** What the menu offered, by the width and whether the sidebar stood beside. */
  const offered = new Map<string, string>();

  await mount(width);
  for (let step = 0; step < 16; step += 1) {
    const at = `${trail.join(' > ')} => ${button()}, ${card()._columnCount} days, ${kept()}`;
    expect(card().effectiveView, at).toBe('grid');
    const drawn = card().effectiveConfig.lanes === true;
    expect([isOn(), button()!.includes('Lanes')], at).toEqual([drawn, drawn]);
    if (modes().length > 0) expect(card()._columnCount > 1, at).toBe(mode() === 'days');
    stood ||= beside();
    const place = `${width} ${beside()}`;
    const now = modes().map((row) => row.dataset.mode);
    if (!offered.has(place)) offered.set(place, now.join());
    expect(now.join(), at).toBe(offered.get(place));

    const chosen = readChoices(choiceKey(raw))['mode.time_grid']?.value as string | undefined;
    if (chosen !== undefined && now.includes(chosen)) expect(mode(), at).toBe(chosen);

    const before = kept();
    const act = of([
      'mode',
      'mode',
      'mode',
      'lanes',
      'lanes',
      'sidebar',
      'sidebar',
      'turn',
      'load',
    ]);
    if (act === 'mode' && modes().length > 0) {
      const row = of(modes());
      const picked = row.dataset.mode!;
      trail.push(picked);
      await press(row);
      expect(mode(), trail.join(' > ')).toBe(picked);
    } else if (act === 'lanes' && lanes()) {
      const gray = lanes()!.getAttribute('aria-disabled') === 'true';
      const [was, drawnMode] = [isOn(), mode()];
      trail.push(gray ? 'gray' : 'lanes');
      await press(lanes()!);
      expect([isOn() === was, mode()], trail.join(' > ')).toEqual([gray, drawnMode]);
      if (gray) expect(kept(), trail.join(' > ')).toBe(before);
    } else if (act === 'sidebar' && find('.todos-button')) {
      trail.push(beside() ? 'close' : 'open');
      await press(find('.todos-button')!);
      expect(kept(), trail.join(' > ')).toBe(before);
    } else if (act === 'turn') {
      width = of(WIDTHS);
      trail.push(`${width} px`);
      await fit(width);
      expect(kept(), trail.join(' > ')).toBe(before);
    } else if (act === 'load') {
      trail.push('load');
      await mount(width);
      expect(kept(), trail.join(' > ')).toBe(before);
    }
  }
  return stood;
}

it('leaves the lists open for a mode that holds its days beside them, there and back (1088)', async () => {
  const { mount, press, find, button, modes, beside, card } = stage({
    type: 'custom:calendar-card-pro',
    config_version: 8,
    view: 'time_grid',
    time_grid: {
      mode: 'days',
      days: { days_to_show: 5, min_day_width: 330, min_days_to_show: 2 },
    },
    agenda: { mode: 'day_cards', day_cards: { days_to_show: 5, min_days_to_show: 4 } },
    profiles: NAMES.map((name) => ({ name, calendars: [`calendar.${name}`] })),
    todo_lists: ['todo.chores'],
    todos: { sidebar: 'closed' },
    toolbar: { show: true },
  });
  await mount(900);
  const at = () => [beside(), find('.todos-button') !== null, card().effectiveView, button()];
  expect(at()).toEqual([false, true, 'grid', '2 Days']);
  await press(find('.todos-button')!);
  expect(at()).toEqual([true, true, 'grid', '2 Days']);
  const pick = (mode: string) => press(modes().find((row) => row.dataset.mode === mode)!);
  await pick('day');
  expect(at()).toEqual([true, true, 'grid', 'Day']);
  await pick('days');
  expect(at()).toEqual([true, true, 'grid', '2 Days']);
  await press(find('[data-view="agenda"]')!);
  expect(at()).toEqual([true, true, 'column', 'Day Cards']);
});

it('has several days with lanes give them up beside a sidebar, and take them up once it closes', async () => {
  const names = NAMES;
  const raw: Raw = {
    type: 'custom:calendar-card-pro',
    config_version: 8,
    view: 'time_grid',
    days_to_show: 7,
    time_grid: { lanes: true },
    profiles: names.map((name) => ({ name, calendars: [`calendar.${name}`] })),
    todo_lists: ['todo.chores'],
    todos: { sidebar: 'closed', sidebar_width: 340 },
    toolbar: { show: true },
  };
  const { card, mount, press, find, button, modes, mode, beside, kept } = stage(raw);
  const toggle = () => press(find('.todos-button')!);
  const at = () => [beside(), button(), card()._columnCount, mode()];
  await mount(818);
  expect(at()).toEqual([false, '3 Days · Lanes', 3, 'days']);
  // Left to the author, the one day there is room for keeps its lanes and is called Day.
  await toggle();
  expect(at()).toEqual([true, 'Day · Lanes', 1, 'day']);
  await press(modes()[1]);
  const several = [true, '3 Days', 3, 'days'];
  const picked = kept();
  expect(at()).toEqual(several);
  await toggle();
  expect(at()).toEqual([false, '3 Days · Lanes', 3, 'days']);
  await toggle();
  expect(at()).toEqual(several);
  await mount(818);
  expect([at(), kept()]).toEqual([several, picked]);
});

describe('presses in Grid’s mode menu, in any order', () => {
  let beside = 0;

  it.each(Array.from({ length: 24 }, (_, seed) => seed))(
    'walk %i',
    { timeout: 60_000 },
    async (seed) => {
      if (await walk(seed)) beside += 1;
    },
  );

  it('went past a sidebar beside the days in many of them', () => {
    expect(beside).toBeGreaterThan(8);
  });
});
