/**
 * The mode menu beside the date, on the real card: what it offers at a width, what a press in it
 * draws, loads and keeps, how a keyboard goes through it, and `narrow`'s start. The table behind it
 * is `src/config/v8/modes.ts`; what picks make of a configuration is `tests/v8-shown.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ringSelectors, ringed } from './helpers/avatar-ring';
import {
  CHOICES_KEY,
  VIEW_CHOICE_BEFORE_V8,
  choiceKey,
  storeBeforeV8,
  writeRaw,
  writeView,
} from './helpers/device-choice';
import { pickView } from './helpers/pick-view';
import { resolveToolbar } from '../src/config/config';
import * as Constants from '../src/config/constants';
import { overlayConfig } from '../src/config/overlay';
import type * as Types from '../src/config/types';
import { MODES } from '../src/config/v8/modes';
import * as ViewConfig from '../src/config/view';
import type { OverlayFrame, OverlayParams } from '../src/rendering/overlay';
import { readChoices } from '../src/utils/card-memory';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  deprecation: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

type Raw = Record<string, unknown>;

interface CardUnderTest extends HTMLElement {
  setConfig(config: Raw): void;
  hass: Types.Hass;
  preview: boolean;
  overlayFrame?: OverlayFrame;
  readonly config: Types.Config;
  readonly updateComplete: Promise<boolean>;
  readonly effectiveView: Types.EffectiveView;
  fitToWidth(width: number): void;
  _columnCount: number;
  _openOverlay(): void;
}

/** Wednesday, November 18, 2026, mid-morning; the unit project runs on UTC. */
const NOW = new Date('2026-11-18T10:00:00Z');

/** What the card asked for: each calendar's window. */
let windows: string[] = [];

function hass(language = 'en'): Types.Hass {
  const person = (name: string) => ({
    state: 'off',
    attributes: { friendly_name: name, supported_features: 7 },
  });
  return {
    states: {
      'calendar.anna': person('Anna'),
      'calendar.ben': person('Ben'),
      'calendar.mia': person('Mia'),
    },
    language,
    locale: { language, first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    localize: (key: string) => key,
    connection: {
      subscribeMessage: vi.fn(() => Promise.reject({ code: 'unknown_command' })),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
      sendMessagePromise: vi.fn(() => Promise.resolve({})),
    },
    callWS: vi.fn(() => Promise.resolve({})),
    callService: vi.fn(),
    callApi: vi.fn((_: string, path: string) => {
      windows.push(decodeURIComponent(path.split('?')[1]));
      return Promise.resolve([
        {
          summary: 'Standup',
          start: { dateTime: '2026-11-18T09:00:00Z' },
          end: { dateTime: '2026-11-18T09:15:00Z' },
        },
      ]);
    }),
  } as unknown as Types.Hass;
}

const PEOPLE = ['anna', 'ben', 'mia'].map((name) => ({
  name: name[0].toUpperCase() + name.slice(1),
  calendars: [`calendar.${name}`],
}));

const config = (extra: Raw = {}): Raw => ({
  profiles: PEOPLE,
  days_to_show: 7,
  toolbar: { show: true },
  ...extra,
});

const settle = async (card: CardUnderTest) => {
  for (let round = 0; round < 5; round += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await card.updateComplete;
  }
};

async function mount(
  raw: Raw,
  { width = 1000, preview = false, language = 'en', frame = undefined as unknown } = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (frame) card.overlayFrame = frame as OverlayFrame;
  card.setConfig(raw);
  card.hass = hass(language);
  if (preview) card.preview = true;
  document.body.appendChild(card);
  await settle(card);
  card.fitToWidth(width);
  await settle(card);
  return card;
}

const find = <T extends HTMLElement>(card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const button = (card: CardUnderTest) =>
  find<HTMLButtonElement>(card, '.mode-button[aria-haspopup]');
const label = (card: CardUnderTest) => button(card)?.textContent?.trim();
const menu = (card: CardUnderTest) => find<HTMLDialogElement>(card, 'dialog.mode-menu')!;
const rows = (card: CardUnderTest) =>
  [...menu(card).querySelectorAll<HTMLElement>('[role=menuitemradio]')].map((row) => {
    const line = row.querySelector('.mode-line')!.textContent!;
    const text = row.querySelector('.layout-menu-label')!.textContent!.trim();
    return {
      mode: row.dataset.mode,
      name: text.slice(0, -line.length).trim(),
      line,
      on: row.getAttribute('aria-checked') === 'true',
    };
  });
const press = async (card: CardUnderTest, selector: string) => {
  const target = find<HTMLElement>(card, selector);
  if (!target) throw new Error(`Nothing to press at ${selector}`);
  target.click();
  await settle(card);
};
/** Past the moment after which the days a press asked for are loaded. */
const loaded = async (card: CardUnderTest) => {
  await new Promise((resolve) => setTimeout(resolve, Constants.TIMING.COUNT_LOAD_DELAY + 20));
  await settle(card);
};
const open = (card: CardUnderTest) => press(card, '.mode-button[aria-haspopup]');
const pick = (card: CardUnderTest, mode: string) => press(card, `[data-mode="${mode}"]`);
const fewer = '.mode-step[aria-label="Fewer days"]';
const more = '.mode-step[aria-label="More days"]';
const entries = (card: CardUnderTest) =>
  [...card.shadowRoot!.querySelectorAll('.view-switcher-segment')].map(
    (one) => one.getAttribute('aria-label') ?? one.textContent!.trim(),
  );
/** The days in the heads of Day Cards or Grid. */
const days = (card: CardUnderTest) => card._columnCount;
/** What the device keeps for a card, by name, or undefined for nothing. */
const stored = (raw: Raw) => {
  const kept = Object.entries(readChoices(choiceKey(raw))).map(([name, { value }]) => [
    name,
    value,
  ]);
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
};

beforeEach(() => {
  windows = [];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.useRealTimers();
});

describe('what there is to choose', () => {
  it('names Agenda, Grid, Month and Year, and Agenda’s modes in the menu', async () => {
    const card = await mount(config());
    expect(entries(card)).toEqual(['Agenda', 'Grid', 'Month', 'Year']);
    expect(label(card)).toBe('List');
    expect(button(card)!.getAttribute('aria-label')).toBe('Mode: List');
    expect(rows(card)).toEqual([
      { mode: 'list', name: 'List', line: 'Events in order', on: true },
      { mode: 'day_cards', name: 'Day Cards', line: 'A column per day', on: false },
      { mode: 'summary', name: 'Summary', line: 'Each day in short lines', on: false },
    ]);
    expect(find(card, '.mode-count')).toBeNull();
    // Nothing is laid out here, so columns have no room.
    expect(find(card, '#mode-menu-missing')!.textContent).toBe('Needs a wider card: Column List');
  });

  it('names the day a press on Day opens, and the number of days drawn', async () => {
    const card = await mount(config({ view: 'grid' }));
    expect(label(card)).toBe('7 Days');
    expect(button(card)!.getAttribute('aria-label')).toBe('Mode: Several Days, 7 Days');
    expect(rows(card)).toEqual([
      { mode: 'day', name: 'Day · Today', line: 'One day, hour by hour', on: false },
      { mode: 'days', name: '7 Days', line: 'Days side by side', on: true },
    ]);
  });

  it('draws no button on a card with nothing to choose', async () => {
    // A narrow month is the small one with its day's list, whatever mode was asked for.
    const month = await mount(config({ view: 'month' }), { width: 366 });
    expect(button(month)).toBeNull();
    const list = await mount(
      config({
        config_version: 8,
        view: 'agenda',
        agenda: { modes: ['list'] },
      }),
    );
    expect(button(list)).toBeNull();
    // The List in place of Day Cards that have no room.
    const agenda = { mode: 'day_cards', modes: ['list', 'day_cards'] };
    const narrow = await mount(config({ config_version: 8, agenda }), { width: 120 });
    expect(narrow.effectiveView).toBe('list');
    expect(button(narrow)).toBeNull();
  });

  it('draws the toolbar for a switcher of List and Columns alone, and for no toolbar of nothing', async () => {
    const off = {
      navigation: false,
      add_event: false,
      legend: false,
      refresh: false,
      search: false,
    };
    const both = { show: true, ...off, view_switcher_layouts: ['list', 'column'] };
    const card = await mount(config({ days_to_show: 3, toolbar: both }));
    expect(entries(card)).toEqual([]);
    expect(rows(card).map((row) => row.name)).toEqual(['List', 'Day Cards', 'Summary']);
    const none = await mount(config({ toolbar: { show: true, ...off, view_switcher: false } }));
    expect(find(none, '.card-toolbar')).toBeNull();
  });

  it.each<[string, Raw, boolean]>([
    ['with the view switcher', {}, true],
    ['not without it', { view_switcher: false }, false],
    ['by itself where the author asks for it', { view_switcher: false, mode_button: true }, true],
    ['not beside the switcher where the author turns it off', { mode_button: false }, false],
    ['with it again under `auto`', { mode_button: 'auto' }, true],
    ['by the switcher where it is set to nothing known', { mode_button: 'yes' }, true],
  ])('is there %s', async (_, toolbar, there) => {
    // On the card, over an opened day, whose menu holds Lanes alone, and at full size by its own.
    const raw = config({
      config_version: 8,
      view: 'time_grid',
      toolbar: { show: true, ...toolbar },
    });
    const card = await mount(raw, { width: 1300 });
    expect(button(card) !== null).toBe(there);
    (card as unknown as { _day: { openDay(day: Date): void } })._day.openDay(new Date());
    await settle(card);
    expect(button(card) !== null).toBe(there);
    document.body.replaceChildren();
    // Modes the author wrote are what the menu holds where there is one, not a wish for one.
    const modes = { ...raw, time_grid: { modes: ['day', 'days'] } };
    expect(button(await mount(modes, { width: 1300 })) !== null).toBe(there);
  });

  it('comes at full size with the switcher there, whatever the card’s own is', async () => {
    const at = (toolbar: Raw, overlay?: Raw) =>
      overlayConfig(config({ toolbar: { show: true, ...toolbar }, ...(overlay && { overlay }) }));
    const there = (raw: Raw) => resolveToolbar(raw as never).modeButton;
    expect(there(at({ view_switcher: false }))).toBe(true);
    expect(there(at({}, { toolbar: { view_switcher: false } }))).toBe(false);
    expect(there(at({ mode_button: false }))).toBe(false);
  });

  it('leaves a device without the button in the author’s modes, its layout kept', async () => {
    const raw = config({ toolbar: { show: true, mode_button: false } });
    writeView(choiceKey(raw), 'column');
    writeRaw(choiceKey(raw), 'count.days', 3);
    const card = await mount(raw);
    expect(card.effectiveView).toBe('list');
    writeView(choiceKey(raw), 'grid');
    writeRaw(choiceKey(raw), 'mode.time_grid', 'day');
    document.body.replaceChildren();
    const grid = await mount(raw);
    expect([grid.effectiveView, days(grid)]).toEqual(['grid', 7]);
    // A layout picked meanwhile takes nothing of it, so all of it is there with the button again.
    await press(grid, '.view-switcher-segment[data-view="agenda"]');
    expect(stored(raw)).toEqual({
      'mode.agenda': 'day_cards',
      'mode.time_grid': 'day',
      'count.days': 3,
    });
  });

  it('leaves out a mode the width cannot draw, and says why', async () => {
    const weeks = config({ view: 'month', month: { start: 'week', weeks: 2 } });
    const wide = await mount(weeks);
    expect(rows(wide).map((row) => row.name)).toEqual(['Full Month', '2 Weeks', 'Day List']);
    const narrow = await mount(weeks, { width: 366 });
    expect(rows(narrow)).toEqual([]);
    expect(label(narrow)).toBe('2 Weeks');
    expect(find(narrow, '#mode-menu-missing')!.textContent).toBe('Needs a wider card: Full Month');
    expect(find(narrow, '.mode-menu [role=menu]')!.getAttribute('aria-describedby')).toBe(
      'mode-menu-missing',
    );
  });

  it('leaves out Full Month where the card is too low for it, and names the Day List drawn', async () => {
    const card = await mount(config({ view: 'month' }));
    expect(find(card, '#mode-menu-missing')).toBeNull();
    const { _month: month } = card as unknown as {
      _month: { _fullMonthFits: boolean; syncMonthRoom(): void };
    };
    // As a slot of a few rows leaves it, which only a browser measures.
    month.syncMonthRoom = () => undefined;
    month._fullMonthFits = false;
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card);
    expect(label(card)).toBe('Day List');
    expect(rows(card).map((row) => [row.name, row.on])).toEqual([
      ['4 Weeks', false],
      ['Day List', true],
    ]);
    expect(find(card, '#mode-menu-missing')!.textContent).toBe('Needs a taller card: Full Month');
  });

  it('draws the switch for lanes only where two or more can be drawn', async () => {
    expect(find(await mount(config({ view: 'grid' })), '.mode-switch')).not.toBeNull();
    const one = await mount(config({ view: 'grid', profiles: PEOPLE.slice(0, 1) }));
    expect(find(one, '.mode-switch')).toBeNull();
    const fixed = await mount(
      config({ config_version: 8, view: 'time_grid', time_grid: { lanes_switch: false } }),
    );
    expect(find(fixed, '.mode-switch')).toBeNull();
  });
});

describe('a press on a mode', () => {
  it('draws it at once, keeps it and loads nothing', async () => {
    const card = await mount(config());
    const asked = windows.length;
    await open(card);
    expect(menu(card).open).toBe(true);
    await pick(card, 'day_cards');
    expect(card.effectiveView).toBe('column');
    expect(label(card)).toBe('Day Cards');
    expect(windows).toHaveLength(asked);
    expect(stored(config())).toEqual({ 'mode.agenda': 'day_cards' });

    document.body.replaceChildren();
    expect((await mount(config())).effectiveView).toBe('column');
  });

  it('closes the menu where it holds nothing else before and after', async () => {
    const card = await mount(config({ profiles: PEOPLE.slice(0, 1) }), { width: 366 });
    expect(find(card, '.mode-count')).toBeNull();
    await open(card);
    await pick(card, 'list');
    expect(menu(card).open).toBe(false);
  });

  it('comes back to a layout in the mode it was left in', async () => {
    const card = await mount(config());
    await pick(card, 'day_cards');
    await press(card, '.view-switcher-segment[data-view="month"]');
    expect(card.effectiveView).toBe('month');
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect(card.effectiveView).toBe('column');
  });

  it('opens one day, today first, and turns by a day', async () => {
    const card = await mount(config({ view: 'grid' }));
    const asked = windows.length;
    await pick(card, 'day');
    expect([card.effectiveView, days(card)]).toEqual(['grid', 1]);
    expect(label(card)).toBe('Day');
    expect(rows(card)[1].name).toBe('7 Days');
    expect(windows).toHaveLength(asked);
    // The day in full, after the mode once it is picked (spec B §8.5).
    expect(find(card, '.toolbar-range-text')!.textContent).toMatch(
      /^Day, Wednesday, November 18, 2026$/,
    );
    await press(card, '.date-navigation > .date-navigation-segment:last-child');
    expect(find(card, '.toolbar-range-text')!.textContent).toMatch(/^Thursday, November 19, 2026$/);
    expect(stored(config({ view: 'grid' }))).toEqual({ 'mode.time_grid': 'day' });
  });

  it('draws whole months on a card set to weeks, and its weeks again', async () => {
    const card = await mount(config({ view: 'month', month: { start: 'week', weeks: 2 } }));
    const asked = windows.length;
    const cells = () => card.shadowRoot!.querySelectorAll('.month-day, .month-cell').length;
    const two = cells();
    await pick(card, 'full_month');
    expect(label(card)).toBe('Full Month');
    expect(rows(card)[1].name).toBe('2 Weeks');
    expect(cells()).toBeGreaterThan(two);
    await pick(card, 'weeks');
    expect(cells()).toBe(two);
    expect(windows).toHaveLength(asked);
  });
});

describe('the Summary', () => {
  /** What is drawn: the button's word, the view, whether its days are short lines, what is kept. */
  const state = (card: CardUnderTest, raw: Raw = config()) => [
    label(card),
    card.effectiveView,
    find(card, '.summary-line') !== null,
    stored(raw),
  ];
  const summary = { 'mode.agenda': 'summary' };

  it('comes and goes in the List’s place, loading nothing, and stays on the device', async () => {
    const card = await mount(config());
    const asked = windows.length;
    await open(card);
    await pick(card, 'summary');
    expect(state(card)).toEqual(['Summary', 'list', true, summary]);
    expect(rows(card).map(({ mode, on }) => [mode, on])).toEqual([
      ['list', false],
      ['day_cards', false],
      ['summary', true],
    ]);
    expect(find(card, '.mode-count')).toBeNull();
    expect(find(card, '.toolbar-range-text')!.textContent).toMatch(/^Summary, /);
    await press(card, '.view-switcher-segment[data-view="month"]');
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect(state(card)).toEqual(['Summary', 'list', true, summary]);

    document.body.replaceChildren();
    const again = await mount(config());
    expect(state(again)).toEqual(['Summary', 'list', true, summary]);
    await pick(again, 'list');
    expect(state(again)).toEqual(['List', 'list', false, undefined]);
    // Not for a press, nor for the card drawn again from what it holds.
    expect(windows).toHaveLength(asked);
  });

  it('is reached from Day Cards and back, and gives way to neither on a narrow card', async () => {
    const card = await mount(config({ days_to_show: 3 }));
    const raw = config({ days_to_show: 3 });
    await pick(card, 'day_cards');
    await pick(card, 'summary');
    expect(state(card, raw)).toEqual(['Summary', 'list', true, summary]);
    await pick(card, 'day_cards');
    const cards = { 'mode.agenda': 'day_cards' };
    expect(state(card, raw)).toEqual(['Day Cards', 'column', false, cards]);
    card.fitToWidth(366);
    await settle(card);
    await pick(card, 'summary');
    expect(state(card, raw)).toEqual(['Summary', 'list', true, summary]);
    card.fitToWidth(1000);
    await settle(card);
    expect(state(card, raw)).toEqual(['Summary', 'list', true, summary]);
  });

  it('opens where the author says so, and gives way to a List picked there', async () => {
    const raw = config({ config_version: 8, agenda: { mode: 'summary' } });
    const list = { 'mode.agenda': 'list' };
    const card = await mount(raw);
    expect(state(card, raw)).toEqual(['Summary', 'list', true, undefined]);
    await pick(card, 'list');
    expect(state(card, raw)).toEqual(['List', 'list', false, list]);
    document.body.replaceChildren();
    const again = await mount(raw);
    expect(state(again, raw)).toEqual(['List', 'list', false, list]);
    await pick(again, 'summary');
    expect(state(again, raw)).toEqual(['Summary', 'list', true, undefined]);
  });

  it('stays the Summary where the card starts elsewhere and Agenda is chosen', async () => {
    const raw = config({ config_version: 8, view: 'month', agenda: { mode: 'summary' } });
    const card = await mount(raw);
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect(state(card, raw).slice(0, 3)).toEqual(['Summary', 'list', true]);
    document.body.replaceChildren();
    expect(state(await mount(raw), raw).slice(0, 3)).toEqual(['Summary', 'list', true]);
  });

  it('starts a narrow card', async () => {
    const narrow = { view: 'agenda', mode: 'summary', below: 600 };
    const raw = config({ config_version: 8, view: 'time_grid', narrow });
    expect(state(await mount(raw, { width: 366 }), raw)).toEqual([
      'Summary',
      'list',
      true,
      undefined,
    ]);
    expect((await mount(raw)).effectiveView).toBe('grid');
  });

  it('counts the weeks a narrow start draws', async () => {
    const raw = config({
      config_version: 8,
      view: 'month',
      month: { weeks: { count: 2 } },
      narrow: { view: 'month', mode: 'weeks', below: 900 },
    });
    const card = await mount(raw, { width: 800 });
    await open(card);
    const count = () => find(card, '.mode-count')!.getAttribute('aria-label');
    expect([label(card), count()]).toEqual(['2 Weeks', 'Weeks, 2, Automatic']);
    await press(card, '.mode-step[aria-label="Fewer weeks"]');
    expect([label(card), count()]).toEqual(['1 Week', 'Weeks, 1']);
  });
});

describe('Month', () => {
  it('goes to Weeks and the Day List, loading the weeks once', async () => {
    const raw = config({ view: 'month' });
    const card = await mount(raw);
    const small = () =>
      (card as unknown as { _month: { monthNarrow: boolean } })._month.monthNarrow;
    const asked = windows.length;
    await pick(card, 'weeks');
    expect([label(card), small()]).toEqual(['4 Weeks', false]);
    // Four weeks from November 16 end past the month's last row.
    const loaded = windows.length;
    expect(loaded).toBeGreaterThan(asked);
    await pick(card, 'day_list');
    expect([label(card), small()]).toEqual(['Day List', true]);
    expect(stored(raw)).toEqual({ 'mode.month': 'day_list' });
    await pick(card, 'full_month');
    expect([label(card), small()]).toEqual(['Full Month', false]);
    expect(stored(raw)).toBeUndefined();
  });

  it('keeps a pick through a narrow width, which draws the small month', async () => {
    const card = await mount(config({ view: 'month' }));
    await pick(card, 'weeks');
    card.fitToWidth(366);
    await settle(card);
    expect(button(card)).toBeNull();
    card.fitToWidth(1000);
    await settle(card);
    expect(label(card)).toBe('4 Weeks');
  });
});

describe('the count', () => {
  it('goes down and up from the number drawn, and Auto brings the author’s back', async () => {
    const raw = config({ view: 'grid' });
    const card = await mount(raw);
    const value = () => find(card, '.mode-count-value')!.textContent;
    const auto = () => find(card, '.mode-auto')!.getAttribute('aria-checked');
    expect([value(), auto()]).toEqual(['7', 'true']);
    expect(find(card, '.mode-count')!.getAttribute('aria-label')).toBe('Days, 7, Automatic');
    const asked = windows.length;
    await open(card);
    await press(card, fewer);
    await press(card, fewer);
    expect([value(), auto(), days(card), label(card)]).toEqual(['5', 'false', 5, '5 Days']);
    expect(find(card, '.mode-count')!.getAttribute('aria-label')).toBe('Days, 5');
    expect(menu(card).open).toBe(true);
    expect(windows).toHaveLength(asked);
    expect(stored(raw)).toEqual({ 'count.days': 5, 'mode.time_grid': 'days' });
    await press(card, '.mode-auto');
    expect([value(), auto(), days(card)]).toEqual(['7', 'true', 7]);
    expect(stored(raw)).toEqual({ 'mode.time_grid': 'days' });
  });

  it('loads more days than the author’s only once they are asked for', async () => {
    const card = await mount(
      config({ view: 'grid', toolbar: { show: true, view_switcher: false, mode_button: true } }),
      {
        width: 1400,
      },
    );
    const asked = windows.length;
    await press(card, more);
    expect([days(card), label(card)]).toEqual([8, '8 Days']);
    await loaded(card);
    expect(windows.slice(asked)).toEqual(
      Array(3).fill('start=2026-11-18T00:00:00.000Z&end=2026-11-26T00:00:00.000Z'),
    );
  });

  it.each([0, 400])(
    'loads once for a few quick presses, for the last number, where a draw takes %s ms',
    async (draw) => {
      const card = await mount(
        config({ view: 'grid', toolbar: { show: true, view_switcher: false, mode_button: true } }),
        { width: 1400 },
      );
      const asked = windows.length;
      vi.useFakeTimers({ now: NOW });
      if (draw > 0) {
        const slow = card as unknown as { scheduleUpdate(): unknown };
        const real = slow.scheduleUpdate.bind(card);
        slow.scheduleUpdate = async () => {
          await new Promise((resolve) => setTimeout(resolve, draw));
          return real();
        };
      }
      // A press counts from when it is drawn, so a slow tablet has as long for the next as a fast one.
      const last = Constants.TIMING.COUNT_LOAD_DELAY - 1;
      for (let presses = 0; presses < 3; presses += 1) {
        find(card, more)!.click();
        await vi.advanceTimersByTimeAsync(draw + last);
      }
      expect([days(card), label(card), windows.length]).toEqual([10, '10 Days', asked]);
      await vi.advanceTimersByTimeAsync(1 + draw * 2);
      expect(windows.slice(asked)).toEqual(
        Array(3).fill('start=2026-11-18T00:00:00.000Z&end=2026-11-28T00:00:00.000Z'),
      );
      expect(card.shadowRoot!.querySelectorAll('.grid-event')).not.toHaveLength(0);
    },
  );

  it.each([1, 2])('forgets an event deleted while fewer days showed, %s more later', async (by) => {
    const card = await mount(
      config({
        view: 'grid',
        days_to_show: 3,
        profiles: [{ name: 'Anna', calendars: ['calendar.anna'] }],
        toolbar: { show: true, view_switcher: false, mode_button: true },
      }),
      { width: 1400 },
    );
    let dates = ['19', '22'];
    vi.mocked(card.hass.callApi!).mockImplementation(() =>
      Promise.resolve(
        dates.map((date) => ({
          summary: `Swim ${date}`,
          start: { dateTime: `2026-11-${date}T09:00:00Z` },
          end: { dateTime: `2026-11-${date}T11:00:00Z` },
        })),
      ),
    );
    const drawn = () =>
      [...card.shadowRoot!.querySelectorAll('.grid-event .event-title')].map((title) =>
        title.textContent!.trim(),
      );
    await press(card, more);
    await press(card, more);
    await loaded(card);
    expect(drawn()).toEqual(['Swim 19', 'Swim 22']);
    await press(card, fewer);
    await loaded(card);
    expect(drawn()).toEqual(['Swim 19']);
    dates = ['19'];
    for (let presses = 0; presses < by; presses += 1) await press(card, more);
    await loaded(card);
    expect([days(card), drawn()]).toEqual([4 + by, ['Swim 19']]);
  });

  it('stays where fewer fit, says for how many there is room, and comes back', async () => {
    const card = await mount(config({ view: 'grid' }), { width: 1400 });
    for (let step = 0; step < 3; step += 1) await press(card, more);
    expect(days(card)).toBe(10);
    card.fitToWidth(700);
    await settle(card);
    const drawn = days(card);
    expect(drawn).toBeLessThan(7);
    expect(find(card, '.mode-note')!.textContent).toBe('10 where there is room');
    expect(find(card, more)!.getAttribute('aria-disabled')).toBe('true');
    await press(card, more);
    expect(days(card)).toBe(drawn);
    card.fitToWidth(1400);
    await settle(card);
    expect(days(card)).toBe(10);
  });

  it('stops at two days in Several Days, and at one in Day Cards', async () => {
    const grid = await mount(config({ view: 'grid', days_to_show: 3 }));
    await press(grid, fewer);
    expect([days(grid), find(grid, fewer)!.getAttribute('aria-disabled')]).toEqual([2, 'true']);
    await press(grid, fewer);
    expect(days(grid)).toBe(2);
    const cards = await mount(config({ view: 'column', days_to_show: 2 }));
    await press(cards, fewer);
    expect([cards.effectiveView, days(cards)]).toEqual(['column', 1]);
    expect(find(cards, fewer)!.getAttribute('aria-disabled')).toBe('true');
  });

  it('counts weeks from one to six', async () => {
    const raw = config({ view: 'month', month: { start: 'week', weeks: 5 } });
    const card = await mount(raw);
    await press(card, '.mode-step[aria-label="More weeks"]');
    expect(label(card)).toBe('6 Weeks');
    expect(find(card, '.mode-step[aria-label="More weeks"]')!.getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(stored(raw)).toEqual({ 'count.weeks': 6 });
  });

  it('is kept for each mode by itself', async () => {
    const raw = config({ view: 'grid', days_to_show: 4 });
    const card = await mount(raw);
    await press(card, fewer);
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    await pick(card, 'day_cards');
    expect(days(card)).toBeGreaterThan(3);
    await press(card, '.view-switcher-segment[data-view="time_grid"]');
    expect(days(card)).toBe(3);
  });
});

describe('lanes', () => {
  it('are named where the author keeps them on, without a switch', async () => {
    const card = await mount(
      config({
        config_version: 8,
        view: 'time_grid',
        time_grid: { mode: 'days', lanes: true, lanes_switch: false },
      }),
      { width: 1100 },
    );
    expect(label(card)).toBe(`${days(card)} Days · Lanes`);
    expect(button(card)!.getAttribute('aria-label')).toContain(', Lanes');
    const drawn = [...menu(card).querySelectorAll('.layout-menu-row svg.view-switcher-icon')];
    expect(drawn[0].querySelectorAll('rect')).toHaveLength(MODES.day.lanes.length);
    expect(find(card, '.mode-switch')).toBeNull();
  });

  it('switch on and off, together with the button’s word', async () => {
    const raw = config({ view: 'grid', days_to_show: 2 });
    const card = await mount(raw);
    const lanes = () => card.shadowRoot!.querySelectorAll('.grid-event[data-lane]').length;
    expect(lanes()).toBe(0);
    await press(card, '.mode-switch');
    expect(label(card)).toBe('2 Days · Lanes');
    expect(lanes()).toBeGreaterThan(0);
    expect(find(card, '.mode-switch')!.getAttribute('aria-checked')).toBe('true');
    expect(stored(raw)).toEqual({ 'lanes.days': true });
    await press(card, '.mode-switch');
    expect(lanes()).toBe(0);
    expect(stored(raw)).toBeUndefined();
  });

  it('give their room back to days once the filter hides someone, when its menu closes', async () => {
    const raw = config({ view: 'grid', time_grid: { lanes: true } });
    const card = await mount(raw, { width: 700 });
    const before = days(card);
    expect(before).toBeLessThan(7);
    await press(card, '.legend-button');
    find(card, '.legend-menu-list .legend-menu-row')!.click();
    await settle(card);
    expect(days(card)).toBe(before);
    find<HTMLDialogElement>(card, 'dialog.legend-menu')!.close();
    await settle(card);
    expect(days(card)).toBeGreaterThan(before);
  });
});

describe('lanes, a switch for each mode', () => {
  const lanesSwitch = (card: CardUnderTest) => {
    const row = find(card, '[data-switch="lanes"]');
    if (!row) return undefined;
    const on = row.getAttribute('aria-checked') === 'true' ? 'on' : 'off';
    const note = row.getAttribute('aria-describedby');
    return note ? `${on}: ${find(card, `#${note}`)!.textContent}` : on;
  };
  const NO_ROOM = 'off: Needs a wider card: Lanes';
  const fit = async (card: CardUnderTest, width: number) => {
    card.fitToWidth(width);
    await settle(card);
  };
  /** As v8 writes a card, whose lanes are wider than v7's: one day of three on a phone. */
  const grid = (block: Raw = {}) =>
    config({ config_version: 8, view: 'time_grid', time_grid: { mode: 'days', ...block } });
  const sevenWithLanes = () => grid({ lanes: true });
  const pressLanes = (card: CardUnderTest) => press(card, '[data-switch="lanes"]');

  it('keeps Day in lanes and Several Days without, each as it was left', async () => {
    const raw = config({ view: 'grid' });
    const card = await mount(raw);
    await pick(card, 'day');
    await pressLanes(card);
    expect(label(card)).toBe('Day · Lanes');
    await pick(card, 'days');
    expect([label(card), lanesSwitch(card)]).toEqual([`${days(card)} Days`, 'off']);
    const lined = [...menu(card).querySelectorAll('.layout-menu-row svg.view-switcher-icon')];
    expect(lined.map((one) => one.querySelectorAll('rect').length)).toEqual([
      MODES.day.lanes.length,
      MODES.days.pictogram.length,
    ]);
    await pick(card, 'day');
    expect(label(card)).toBe('Day · Lanes');
    expect(stored(raw)).toEqual({ 'mode.time_grid': 'day', 'lanes.day': true });
  });

  it('has the one switch there was hold for both, until one of them is pressed', async () => {
    const raw = config({ view: 'grid' });
    writeRaw(choiceKey(raw), 'lanes', true);
    const card = await mount(raw);
    expect(label(card)).toBe(`${days(card)} Days · Lanes`);
    await pick(card, 'day');
    expect(label(card)).toBe('Day · Lanes');
    await pressLanes(card);
    await pick(card, 'days');
    expect(label(card)).toBe(`${days(card)} Days · Lanes`);
    expect(stored(raw)).toEqual({ 'lanes.days': true, 'mode.time_grid': 'days' });
  });

  it('draws a narrow card its author starts in lanes as ever, by Day’s name', async () => {
    const raw = sevenWithLanes();
    const card = await mount(raw, { width: 360 });
    const plain = await mount(
      { ...raw, toolbar: { show: true, mode_button: false } },
      { width: 360 },
    );
    // What a card nobody can choose anything on draws, but for the toolbar.
    expect({ ...card.config, toolbar: null }).toEqual({ ...plain.config, toolbar: null });
    expect([days(card), label(card), lanesSwitch(card)]).toEqual([1, 'Day · Lanes', 'on']);
    expect(rows(card).map(({ name, line, on }) => [name, line, on])).toEqual([
      ['Day', 'One day, hour by hour', true],
      ['2 Days', 'Days side by side', false],
    ]);
    expect(stored(raw)).toBeUndefined();
    await fit(card, 1000);
    expect(label(card)).toBe(`${days(card)} Days · Lanes`);
    expect(days(card)).toBeGreaterThan(1);
    expect(stored(raw)).toBeUndefined();
  });

  it('draws the days without lanes once they are asked for there, and keeps the lanes for a wider card', async () => {
    const raw = sevenWithLanes();
    const card = await mount(raw, { width: 360 });
    await pick(card, 'days');
    expect([label(card), days(card), lanesSwitch(card)]).toEqual(['2 Days', 2, NO_ROOM]);
    expect(card.shadowRoot!.querySelector('.grid-event[data-lane]')).toBeNull();
    // Asked for, though the card starts in them; the lanes were not turned off.
    expect(stored(raw)).toEqual({ 'mode.time_grid': 'days' });
    await pressLanes(card);
    expect([label(card), stored(raw)]).toEqual(['2 Days', { 'mode.time_grid': 'days' }]);
    await fit(card, 1000);
    expect([label(card), lanesSwitch(card)]).toEqual([`${days(card)} Days · Lanes`, 'on']);
    await fit(card, 360);
    expect(label(card)).toBe('2 Days');
    document.body.replaceChildren();
    const again = await mount(raw, { width: 360 });
    expect(label(again)).toBe('2 Days');
    await pick(again, 'day');
    expect(label(again)).toBe('Day · Lanes');
  });

  it.each([320, 360, 400])(
    'goes from Day to the days and back at %ipx, Day pressed first',
    async (width) => {
      const card = await mount(sevenWithLanes(), { width });
      for (let round = 0; round < 2; round += 1) {
        await pick(card, 'day');
        expect([label(card), rows(card).map((row) => row.on)]).toEqual([
          'Day · Lanes',
          [true, false],
        ]);
        await pick(card, 'days');
        expect([days(card) > 1, lanesSwitch(card)]).toEqual([true, NO_ROOM]);
        expect(rows(card).map((row) => row.on)).toEqual([false, true]);
      }
    },
  );

  it.each([
    ['only several days are offered', { modes: ['days'] }, { show: true }],
    ['and nobody can change it', { modes: ['days'], lanes_switch: false }, { show: true }],
    ['on a card without a toolbar', { modes: ['days'] }, { show: false }],
  ])('gives up the lanes for a second day where %s', async (_, block, toolbar) => {
    const raw = { ...grid({ lanes: true, ...block }), toolbar };
    const card = await mount(raw, { width: 360 });
    expect([days(card), card.config.time_grid!.lanes]).toEqual([2, false]);
    await fit(card, 1000);
    expect([days(card) > 1, card.config.time_grid!.lanes]).toEqual([true, true]);
    expect(stored(raw)).toBeUndefined();
  });

  it('is one day by Day’s name where days that scroll may come down to one', async () => {
    const days_ = { min_days_to_show: 1, min_days_fallback: 'cramp' };
    const card = await mount(grid({ lanes: true, days: days_ }), { width: 360 });
    expect([label(card), days(card)]).toEqual(['Day · Lanes', 1]);
    await pick(card, 'days');
    expect([label(card), days(card), lanesSwitch(card)]).toEqual(['2 Days', 2, NO_ROOM]);
  });

  it.each([
    ['the mode, back to the author’s', ['[data-mode="day"]', '[data-mode="days"]'], true],
    ['the number', [fewer], true],
    ['the number, back to Auto', [fewer, '.mode-auto'], true],
    ['nothing', [], false],
    ['lanes, off and on', ['[data-switch="lanes"]', '[data-switch="lanes"]'], false],
  ])(
    'keeps several days on a narrow card where a wide one was asked for %s',
    async (_, presses, kept) => {
      const raw = sevenWithLanes();
      const card = await mount(raw);
      for (const one of presses) await press(card, one);
      const before = stored(raw);
      await fit(card, 360);
      expect([label(card), days(card)]).toEqual(kept ? ['2 Days', 2] : ['Day · Lanes', 1]);
      document.body.replaceChildren();
      expect(label(await mount(raw, { width: 360 }))).toBe(kept ? '2 Days' : 'Day · Lanes');
      expect(stored(raw)).toEqual(before);
    },
  );

  it('changes the lanes alone in the one day there is room for, which stays as Several Days is set', async () => {
    const raw = grid({
      days: { lanes: true, event_background_opacity: 65 },
      day: { lanes: false, event_background_opacity: 15 },
    });
    const card = await mount(raw, { width: 360 });
    const at = () => [
      label(card),
      days(card),
      ViewConfig.resolveViewOption(card.config, 'event_background_opacity', 'grid'),
    ];
    expect(at()).toEqual(['Day · Lanes', 1, 65]);
    await pressLanes(card);
    expect(at()).toEqual(['Day', 1, 65]);
    await pressLanes(card);
    expect([at(), stored(raw)]).toEqual([['Day · Lanes', 1, 65], undefined]);
    await pick(card, 'day');
    expect(at()).toEqual(['Day', 1, 15]);
  });

  it('turns the lanes of the one day there is room for off and on again', async () => {
    const raw = sevenWithLanes();
    const card = await mount(raw, { width: 360 });
    await pressLanes(card);
    expect([label(card), days(card), stored(raw)]).toEqual(['Day', 1, { 'lanes.day': false }]);
    await pressLanes(card);
    expect([label(card), stored(raw)]).toEqual(['Day · Lanes', undefined]);
  });

  it('takes lanes turned on at a width off at a narrower one, and nothing with it', async () => {
    const raw = grid();
    const card = await mount(raw);
    await pressLanes(card);
    const kept = { 'lanes.days': true };
    for (const [width, drawn] of [
      [360, '2 Days'],
      [1000, 'Days · Lanes'],
      [360, '2 Days'],
    ] as const) {
      await fit(card, width);
      expect(label(card)).toContain(drawn);
      expect(stored(raw)).toEqual(kept);
    }
  });

  it('is told by who has a lane, never by whom the filter hides', async () => {
    const raw = sevenWithLanes();
    const card = await mount(raw, { width: 360 });
    await pick(card, 'days');
    await press(card, '.legend-button');
    const chips = card.shadowRoot!.querySelectorAll<HTMLElement>('.legend-menu-row');
    chips[0].click();
    chips[1].click();
    await settle(card);
    find<HTMLDialogElement>(card, 'dialog.legend-menu')!.close();
    await settle(card);
    expect([label(card), lanesSwitch(card)]).toEqual(['2 Days', NO_ROOM]);
  });

  it('leaves Several Days out where two of them have no room either', async () => {
    const raw = grid({ lanes: true, days: { min_day_width: 200 } });
    const card = await mount(raw, { width: 360 });
    expect(label(card)).toBe('Day · Lanes');
    expect(rows(card)).toEqual([]);
    expect(find(card, '#mode-menu-missing')!.textContent).toBe('Needs a wider card: Several Days');
  });

  it.each([
    ['holds two days', { min_days_to_show: 2, min_days_fallback: 'cramp' }],
    ['has its days scroll', { min_days_fallback: 'cramp' }],
  ])('changes nothing where the author %s', async (_, block) => {
    const card = await mount(
      config({
        config_version: 8,
        view: 'time_grid',
        time_grid: { mode: 'days', lanes: true, ...block },
      }),
      { width: 360 },
    );
    expect(label(card)).toContain(' · Lanes');
    expect(lanesSwitch(card)).toBe('on');
  });

  it('comes in the List and in Day Cards, each its own', async () => {
    const raw = config({ view: 'list' });
    const card = await mount(raw);
    const laned = () => card.shadowRoot!.querySelector('.lane-head, .lane-header') !== null;
    expect(lanesSwitch(card)).toBe('off');
    await pressLanes(card);
    expect([lanesSwitch(card), stored(raw)]).toEqual(['on', { 'lanes.list': true }]);
    expect(card.config.list!.lanes).toBe(true);
    await pick(card, 'day_cards');
    expect(lanesSwitch(card)).toBe('off');
    await pressLanes(card);
    expect(card.config.column!.lanes).toBe(true);
    await pick(card, 'list');
    await pressLanes(card);
    expect(stored(raw)).toEqual({ 'lanes.day_cards': true });
    expect(laned()).toBe(false);
  });

  it('gives way to the list on a narrow card that its author has do so', async () => {
    const list = { lanes: true, lanes_fallback: 'list', min_lane_width: 150 };
    const card = await mount(config({ view: 'list', list }), { width: 360 });
    expect(lanesSwitch(card)).toBe(NO_ROOM);
    await fit(card, 1000);
    expect(lanesSwitch(card)).toBe('on');
  });

  it('brings a button for itself alone only where lanes are written, and to no older card', async () => {
    const views = ['agenda', 'month'];
    const agenda = { modes: ['list'] };
    const alone = config({ config_version: 8, view: 'agenda', views, agenda });
    expect(button(await mount(alone))).toBeNull();
    const written = await mount({ ...alone, agenda: { ...agenda, lanes: true } });
    expect([label(written), lanesSwitch(written)]).toEqual(['List', 'on']);
    await pressLanes(written);
    // Off by this device, which has to be able to turn them on again.
    expect([label(written), lanesSwitch(written)]).toEqual(['List', 'off']);

    // In v8's form, whether or not a line says so.
    const unversioned: Raw = { ...alone, agenda: { ...agenda, lanes: true } };
    delete unversioned.config_version;
    expect(label(await mount(unversioned))).toBe('List');

    const entities = ['anna', 'ben', 'mia'].map((name) => `calendar.${name}`);
    const old = { entities, days_to_show: 1, toolbar: { show: true } };
    for (const lanes of [false, true]) {
      const card = await mount({ ...old, view: 'grid', lanes });
      expect([days(card), button(card)]).toEqual([1, null]);
    }
  });

  it('is there in no layout where the author keeps lanes', async () => {
    const time_grid = { lanes: true, lanes_switch: false };
    const card = await mount(config({ config_version: 8, view: 'agenda', time_grid }));
    for (const mode of ['list', 'day_cards']) {
      await pick(card, mode);
      expect(lanesSwitch(card)).toBeUndefined();
    }
    await press(card, '.view-switcher-segment[data-view="time_grid"]');
    expect([label(card), lanesSwitch(card)]).toEqual([`${days(card)} Days · Lanes`, undefined]);
  });
});

describe('who has a lane of their own', () => {
  const four = [...PEOPLE, { name: 'Bins', calendars: ['calendar.bins'] }];
  const lanes = (extra: Raw = {}) =>
    config({ view: 'grid', profiles: four, lanes: true, ...extra });
  const line = (card: CardUnderTest) =>
    find(card, '.lanes-choice')?.textContent?.trim().replace(/\s+/g, ' ');
  const checks = (card: CardUnderTest) =>
    [...menu(card).querySelectorAll('.lane-check')].map((row) => {
      const name =
        row.querySelector('.custom-menu-label') ?? row.querySelector('.layout-menu-label')!;
      const fixed = row.getAttribute('aria-disabled') === 'true' ? '!' : '';
      const on = row.getAttribute('aria-checked') === 'true' ? '+' : '-';
      const who = name.querySelector('.mode-line')?.textContent ?? '';
      return `${on}${fixed}${name
        .textContent!.trim()
        .slice(0, -who.length || undefined)
        .trim()}`;
    });
  const check = async (card: CardUnderTest, at: number) => {
    menu(card).querySelectorAll<HTMLElement>('.lane-check')[at].click();
    await settle(card);
  };
  const drawn = (card: CardUnderTest) =>
    (card as unknown as { effectiveConfig: Types.Config }).effectiveConfig._shown?.lanesShown;

  it('unfolds the lanes, and has whoever is unchecked share one that can be hidden', async () => {
    const raw = lanes();
    const card = await mount(raw);
    await open(card);
    expect([line(card), checks(card)]).toEqual(['Separate Lanes 4 of 4', []]);
    await press(card, '.lanes-choice');
    expect(checks(card)).toEqual(['+Anna', '+Ben', '+Mia', '+Bins']);
    await check(card, 3);
    await check(card, 2);
    expect(checks(card)).toEqual(['+Anna', '+Ben', '-Mia', '-Bins', '+Others']);
    expect(find(card, '.lane-check:last-of-type .mode-line')!.textContent).toBe('Mia, Bins');
    // Its avatar where everybody's stands.
    const faces = [...menu(card).querySelectorAll('.lane-check > .lane-check-face > .lane-label')];
    expect(faces.map((face) => face.querySelector('.ccp-avatar') !== null)).toEqual(
      Array(5).fill(true),
    );
    expect(faces[4].getAttribute('aria-hidden')).toBe('true');
    await check(card, 4);
    expect(line(card)).toBe('Separate Lanes 2 of 4');
    const [, , mia, bins] = (card as unknown as { config: Types.Config }).config._profiles!
      .profiles;
    const without = [`profile:${mia.id}`, `profile:${bins.id}`].sort();
    expect(drawn(card)).toEqual({ without, others: false });
    expect(stored(raw)).toEqual({
      ...Object.fromEntries(without.map((key) => [`ownLane.${key}`, false])),
      othersLane: false,
    });
    // At rest the button says that something is missing.
    expect(button(card)!.classList.contains('hiding')).toBe(true);
    expect(button(card)!.getAttribute('aria-label')).toMatch(/Lanes\. Others hidden$/);
    await check(card, 2);
    await check(card, 3);
    expect([drawn(card), stored(raw), checks(card)]).toEqual([
      undefined,
      undefined,
      ['+Anna', '+Ben', '+Mia', '+Bins'],
    ]);
  });

  it('draws the events of whoever is in Others, or none of them while it is hidden', async () => {
    const card = await mount(lanes());
    const last = () => {
      const [day] = card.shadowRoot!.querySelectorAll('.grid-day-named');
      return day.querySelector('.lane-header:last-child')!.textContent!.trim();
    };
    const events = () => card.shadowRoot!.querySelectorAll('.grid-event').length;
    expect(events()).toBe(4);
    await open(card);
    await press(card, '.lanes-choice');
    for (const at of [3, 2]) await check(card, at);
    expect([last(), events()]).toEqual(['Others', 4]);
    await check(card, 4);
    expect(last()).not.toBe('Others');
    expect(events()).toBe(2);
    // With lanes off nobody is hidden.
    await press(card, '.mode-switch');
    expect(events()).toBe(4);
    expect(find(card, '.lane-header')).toBeNull();
  });

  it('has a timed event without a lane in the hours once nobody with one is shown', async () => {
    const family = { name: 'Family', lane: false, calendars: ['calendar.ben'] };
    const drawn = async (anna: Raw) => {
      const profiles = [{ ...PEOPLE[0], ...anna }, family];
      const card = await mount(lanes({ config_version: 8, view: 'time_grid', profiles }));
      return ['.lane-header', '.grid-event', '.grid-banner'].map(
        (each) => card.shadowRoot!.querySelectorAll(each).length > 0,
      );
    };
    expect(await drawn({})).toEqual([true, true, true]);
    expect(await drawn({ hidden_by_default: true })).toEqual([false, true, false]);
  });

  it('keeps two lanes, the one the others share counting as one', async () => {
    const card = await mount(lanes());
    await open(card);
    await press(card, '.lanes-choice');
    for (const at of [3, 2]) await check(card, at);
    await check(card, 4);
    expect(checks(card)).toEqual(['+!Anna', '+!Ben', '-Mia', '-Bins', '-Others']);
    await check(card, 0);
    expect(line(card)).toBe('Separate Lanes 2 of 4');
    expect(find(card, '#mode-lanes-least')!.textContent).toBe('At least two lanes stay.');
    await check(card, 4);
    await check(card, 0);
    expect(checks(card)).toEqual(['-Anna', '+!Ben', '-Mia', '-Bins', '+!Others']);
  });

  it('keeps two as somebody goes from the card under the choice, and says who has them', async () => {
    const [anna, ...rest] = four;
    const visibility = [{ condition: 'state', entity: 'calendar.anna', state: 'off' }];
    const card = await mount(lanes({ profiles: [{ ...anna, visibility }, ...rest] }));
    await open(card);
    await press(card, '.lanes-choice');
    for (const at of [3, 2, 4]) await check(card, at);
    expect(checks(card)).toEqual(['+!Anna', '+!Ben', '-Mia', '-Bins', '-Others']);
    const heads = () =>
      [...card.shadowRoot!.querySelector('.grid-day-named')!.querySelectorAll('.lane-header')].map(
        (head) => head.textContent!.trim().split(/\s+/).pop(),
      );
    const gone = hass();
    gone.states['calendar.anna'] = { ...gone.states['calendar.anna'], state: 'on' };
    card.hass = gone;
    // In the draw that takes Anna away, never one after it.
    await card.updateComplete;
    // Mia's comes back, as the first of those left out.
    expect(checks(card)).toEqual(['+!Ben', '+!Mia', '-Bins', '-Others']);
    expect([line(card), heads()]).toEqual(['Separate Lanes 2 of 3', ['Ben', 'Mia']]);
    // And stays as another is given one.
    await check(card, 2);
    expect(checks(card)).toEqual(['+Ben', '+Mia', '+Bins']);
    card.hass = hass();
    await settle(card);
    expect(checks(card)).toEqual(['+Anna', '+Ben', '+Mia', '+Bins']);
  });

  it('starts with two on a card that starts everybody in Others', async () => {
    const card = await mount(
      lanes({ profiles: four.map((each) => ({ ...each, lane: 'others' })) }),
    );
    await open(card);
    await press(card, '.lanes-choice');
    expect(checks(card)).toEqual(['+!Anna', '-Ben', '-Mia', '-Bins', '+!Others']);
  });

  it('says what becomes of whoever is unchecked, before and after somebody is', async () => {
    const card = await mount(lanes());
    await open(card);
    await press(card, '.lanes-choice');
    const says = () => find(card, '.lanes-choice-list .mode-note')?.textContent;
    expect(says()).toBe('Everyone unchecked shares one lane.');
    await check(card, 3);
    expect(says()).toBe('Everyone unchecked shares one lane.');
  });

  it('starts a new event in a calendar that shows, not in one hidden with Others', async () => {
    const [anna, ben, mia] = four;
    const card = await mount(
      lanes({
        profiles: [{ ...mia, lane: 'others' }, anna, ben],
        toolbar: { show: true, add_event: true },
      }),
    );
    const asked: unknown[] = [];
    card.addEventListener('show-dialog', (event) =>
      asked.push((event as CustomEvent).detail.dialogParams.calendarId),
    );
    const add = async () => {
      find(card, '.add-event-button')!.click();
      await settle(card);
      return asked[asked.length - 1];
    };
    expect(await add()).toBe('calendar.mia');
    await open(card);
    await press(card, '.lanes-choice');
    await check(card, 3);
    menu(card).close();
    expect(await add()).toBe('calendar.anna');
  });

  it('is offered where lanes are drawn, from three on, and not where the author keeps them', async () => {
    const none = async (raw: Raw) => line(await mount(raw));
    expect(await none(lanes({ profiles: PEOPLE }))).toBe('Separate Lanes 3 of 3');
    expect(await none(lanes({ profiles: PEOPLE.slice(0, 2) }))).toBeUndefined();
    expect(await none(lanes({ lanes: false }))).toBeUndefined();
    expect(await none(lanes({ view: 'month' }))).toBeUndefined();
    expect(await none(lanes({ time_grid: { lanes_switch: false } }))).toBeUndefined();
    expect(await none(lanes({ view: 'list' }))).toBe('Separate Lanes 4 of 4');
  });

  it('begins as the author starts it, and says so again after a Reset', async () => {
    const [anna, ben, mia, bins] = four;
    const raw = lanes({
      profiles: [anna, ben, mia, { ...bins, lane: 'others' }],
      toolbar: { show: true, reset: true },
    });
    const card = await mount(raw);
    await open(card);
    await press(card, '.lanes-choice');
    expect([checks(card), stored(raw)]).toEqual([
      ['+Anna', '+Ben', '+Mia', '-Bins', '+Others'],
      undefined,
    ]);
    await check(card, 3);
    expect([checks(card), drawn(card)]).toEqual([['+Anna', '+Ben', '+Mia', '+Bins'], undefined]);
    // Checked where the author did not, so it is this device's choice, and stays one.
    expect(Object.values(stored(raw)!)).toEqual([true]);
    const again = await mount(raw);
    expect(line(again)).toBe('Separate Lanes 4 of 4');
    (again as unknown as { _resetToConfiguration(): void })._resetToConfiguration();
    await settle(again);
    expect([line(again), stored(raw)]).toEqual(['Separate Lanes 3 of 4', undefined]);
  });

  it('starts folded each time the menu opens', async () => {
    const card = await mount(lanes());
    await open(card);
    await press(card, '.lanes-choice');
    menu(card).close();
    await open(card);
    expect(checks(card)).toEqual([]);
  });

  describe('before lanes are on, where everybody’s have no room', () => {
    const six = ['Anna', 'Ben', 'Mia', 'Noah', 'Lea', 'Tom'].map((name) => ({
      name,
      calendars: [`calendar.${name.toLowerCase()}`],
    }));
    const raw = () =>
      config({ config_version: 8, view: 'time_grid', profiles: six, time_grid: { mode: 'days' } });
    const lanesSwitch = (card: CardUnderTest) => {
      const row = find(card, '[data-switch="lanes"]')!;
      const note = row.getAttribute('aria-describedby');
      const on = row.getAttribute('aria-checked') === 'true' ? 'on' : 'off';
      return note ? `${on}: ${find(card, `#${note}`)!.textContent}` : on;
    };
    const NO_ROOM = 'off: Needs a wider card: Lanes';
    const heads = (card: CardUnderTest) =>
      card.shadowRoot!.querySelector('.grid-day-named')?.querySelectorAll('.lane-header').length ??
      0;
    const events = (card: CardUnderTest) => card.shadowRoot!.querySelectorAll('.grid-event').length;

    it('offers who has a lane, and leaving three out makes the room the switch waits for', async () => {
      const kept = raw();
      const card = await mount(kept, { width: 600 });
      await open(card);
      const before = events(card);
      expect([label(card), lanesSwitch(card), line(card)]).toEqual([
        '4 Days',
        NO_ROOM,
        'Separate Lanes 6 of 6',
      ]);
      await press(card, '.lanes-choice');
      for (const at of [5, 4, 3]) await check(card, at);
      expect(checks(card)).toEqual(['+Anna', '+Ben', '+Mia', '-Noah', '-Lea', '-Tom', '+Others']);
      // Nobody is left out of a mode without lanes: the choice waits for them.
      expect([lanesSwitch(card), label(card), events(card), drawn(card)?.others]).toEqual([
        'off',
        '4 Days',
        before,
        true,
      ]);
      await check(card, 6);
      expect(button(card)!.classList.contains('hiding')).toBe(false);
      expect(events(card)).toBe(before);
      await press(card, '[data-switch="lanes"]');
      expect([label(card), heads(card)]).toEqual(['2 Days · Lanes', 3]);
      expect(button(card)!.classList.contains('hiding')).toBe(true);
      expect(stored(kept)).toMatchObject({ 'lanes.days': true, othersLane: false });
    });

    it('takes the room back once everybody is checked again, and keeps the lanes off until asked', async () => {
      const kept = raw();
      const card = await mount(kept, { width: 600 });
      await open(card);
      await press(card, '.lanes-choice');
      for (const at of [5, 4, 3]) await check(card, at);
      await press(card, '[data-switch="lanes"]');
      expect(label(card)).toContain('· Lanes');
      for (const at of [3, 4, 5]) await check(card, at);
      expect(checks(card)).toEqual(['+Anna', '+Ben', '+Mia', '+Noah', '+Lea', '+Tom']);
      expect([label(card), lanesSwitch(card), heads(card)]).toEqual(['4 Days', NO_ROOM, 0]);
      menu(card).close();
      await settle(card);
      await open(card);
      expect(line(card)).toBe('Separate Lanes 6 of 6');
      // Lanes that lost their room stay off: leaving people out again makes the room, and only the
      // switch turns them back on.
      expect(stored(kept)).toBeUndefined();
      await press(card, '.lanes-choice');
      for (const at of [5, 4, 3]) await check(card, at);
      expect([label(card), lanesSwitch(card), heads(card)]).toEqual(['4 Days', 'off', 0]);
      await press(card, '[data-switch="lanes"]');
      // Three of their own and the others'.
      expect([label(card), heads(card)]).toEqual(['2 Days · Lanes', 4]);
    });

    it('rings each lane head’s avatar and the menu’s, in a sheet only a card with them adopts', async () => {
      const kept = raw();
      const card = await mount(kept, { width: 1000 });
      const root = card.shadowRoot!;
      // Without lanes, the card adopts no ring for a lane's head.
      expect(root.querySelector('.lane-label .ccp-avatar')).toBeNull();
      expect(ringSelectors(root).filter((each) => each.includes('.lane-label'))).toEqual([]);
      await open(card);
      await press(card, '[data-switch="lanes"]');
      const heads = [...root.querySelectorAll('.grid-day-named .lane-label .ccp-avatar')];
      expect(heads.length).toBeGreaterThan(5);
      expect(heads.every(ringed)).toBe(true);
      await press(card, '.lanes-choice');
      const rows = [...root.querySelectorAll('.lane-check .lane-label .ccp-avatar')];
      expect(rows.length).toBe(6);
      expect(rows.every(ringed)).toBe(true);
    });

    it('is reached and pressed from the keyboard', async () => {
      const card = await mount(raw(), { width: 600 });
      await open(card);
      const key = (name: string) =>
        card.shadowRoot!.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }),
        );
      find(card, '[data-switch="lanes"]')!.focus();
      key('ArrowDown');
      const choice = find(card, '.lanes-choice')!;
      expect(card.shadowRoot!.activeElement).toBe(choice);
      choice.click();
      await settle(card);
      key('ArrowDown');
      const first = card.shadowRoot!.activeElement as HTMLElement;
      expect(first.classList.contains('lane-check')).toBe(true);
      first.click();
      await settle(card);
      expect(checks(card)[0]).toBe('-Anna');
    });
  });
});

describe('over an opened day', () => {
  /** Opens tomorrow over whatever the card shows. */
  const openDay = async (card: CardUnderTest) => {
    (card as unknown as { _day: { openDay(day: Date): void } })._day.openDay(
      new Date(2026, 10, 19),
    );
    await settle(card);
  };
  const back = (card: CardUnderTest) => find(card, '.day-way-back')?.textContent?.trim();

  it('holds Day’s switch for lanes alone, which is kept for Grid’s Day', async () => {
    const raw = config({ view: 'month' });
    const card = await mount(raw);
    expect(label(card)).toBe('Full Month');
    await openDay(card);
    expect([label(card), rows(card), back(card)]).toEqual(['Day', [], 'November']);
    expect(find(card, '.mode-count')).toBeNull();
    await open(card);
    await press(card, '.mode-switch');
    expect([label(card), menu(card).open]).toEqual(['Day · Lanes', true]);
    expect(button(card)!.getAttribute('aria-label')).toBe('Mode: Day, Lanes');
    expect(stored(raw)).toEqual({ 'lanes.day': true });
    await press(card, '.day-way-back');
    expect(label(card)).toBe('Full Month');
    await press(card, '.view-switcher-segment[data-view="time_grid"]');
    expect(label(card)).toBe(`${days(card)} Days`);
    await pick(card, 'day');
    expect(label(card)).toBe('Day · Lanes');
  });

  it('turns off lanes the card names by itself, and keeps that', async () => {
    const people = PEOPLE.map((one) => ({ ...one, lane: one.name }));
    const card = await mount(config({ view: 'month', profiles: people }));
    await openDay(card);
    expect(label(card)).toBe('Day · Lanes');
    await press(card, '.mode-switch');
    expect(label(card)).toBe('Day');
    await press(card, '.day-way-back');
    await openDay(card);
    expect(label(card)).toBe('Day');
  });

  it.each([
    ['the author fixed lanes', { time_grid: { lanes_switch: false } }],
    ['one lane alone would draw', { profiles: PEOPLE.slice(0, 1) }],
  ])('is not there where %s', async (_, extra) => {
    const card = await mount(config({ view: 'month', ...extra }));
    await openDay(card);
    expect([back(card), button(card)]).toEqual(['November', null]);
  });

  it('names the way back as the switcher does, Grid too', async () => {
    const card = await mount(config({ view: 'column' }));
    await openDay(card);
    expect(back(card)).toBe('Agenda');
    // The entry marked goes back to the view, in its mode; another opens at the day.
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect([back(card), card.effectiveView]).toEqual([undefined, 'column']);
    await press(card, '.view-switcher-segment[data-view="time_grid"]');
    await openDay(card);
    expect(back(card)).toBe('Grid');
    await press(card, '.view-switcher-segment[data-view="month"]');
    expect([back(card), card.effectiveView]).toEqual([undefined, 'month']);
  });
});

describe('the first frame', () => {
  /**
   * Mounts a card and says what it draws first, before any timer. Laid out at a width it has a box;
   * hidden it has none, and its style says what its author wrote.
   */
  async function first(raw: Raw, width: string): Promise<CardUnderTest> {
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.localName === 'calendar-card-pro-dev'
        ? ({ ...real(element, pseudo), width } as CSSStyleDeclaration)
        : real(element, pseudo),
    );
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    card.getBoundingClientRect = () =>
      new DOMRect(0, 0, width.endsWith('px') ? Number.parseFloat(width) : 0, 0);
    card.setConfig(raw);
    card.hass = hass();
    document.body.appendChild(card);
    await card.updateComplete;
    return card;
  }
  const narrow = config({
    config_version: 8,
    view: 'agenda',
    narrow: { view: 'time_grid', mode: 'day', below: 800 },
  });

  afterEach(() => vi.restoreAllMocks());

  it('names the layout v7 kept on the device', async () => {
    const raw = config();
    const live = await mount(raw);
    await pick(live, 'day_cards');
    document.body.replaceChildren();
    expect(label(await first(raw, '1000px'))).toBe('Day Cards');
  });

  it.each([
    [540, 'Day', 'grid'],
    [1000, 'List', 'list'],
  ])('names no layout before `narrow` has a settled width, %s px', async (width, name, view) => {
    // The dashboard moves on from the first width it gives the card.
    const card = await first(narrow, `${1540 - width}px`);
    const shown = () => [find(card, '.header-toolbar'), card.shadowRoot!.textContent];
    expect(find(card, '.mode-button')).toBeNull();
    expect(find(card, '.view-switcher')).toBeNull();
    expect(shown()[1]).toContain('Loading');
    card.fitToWidth(width);
    await settle(card);
    expect([label(card), card.effectiveView]).toEqual([name, view]);
    // Pressing the layout already marked is a pick too, which no width undoes.
    const marked = `.view-switcher-segment[data-view="${view === 'grid' ? 'time_grid' : 'agenda'}"]`;
    await press(card, marked);
    card.fitToWidth(1540 - width);
    await settle(card);
    expect(card.effectiveView).toBe(view);
  });

  it.each([
    [540, 'Day', '100%'],
    [1000, 'List', '100%'],
    [540, 'Day', 'auto'],
  ])('starts a hidden card where it is shown at, %s px in %s of %s', async (px, name, width) => {
    vi.useFakeTimers({ now: NOW });
    const observed: Array<(width: number) => void> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly told: ResizeObserverCallback) {}
        observe(target: Element) {
          if (target.localName !== 'calendar-card-pro-dev') return;
          observed.push((width) =>
            this.told([{ target, contentRect: { width } } as ResizeObserverEntry], this as never),
          );
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const card = await first(narrow, width);
    await vi.advanceTimersByTimeAsync(1000);
    expect(find(card, '.mode-button')).toBeNull();
    observed[0](px);
    await vi.advanceTimersByTimeAsync(1000);
    await card.updateComplete;
    expect(label(card)).toBe(name);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});

describe('what a device keeps', () => {
  it.each([true, false])(
    'keeps lanes where they are all there is to switch, %s before',
    async (on) => {
      const raw = config({
        config_version: 8,
        view: 'time_grid',
        time_grid: { mode: 'day', modes: ['day'], lanes: on },
        toolbar: {
          show: true,
          view_switcher: false,
          mode_button: true,
          legend: false,
          reset: true,
        },
      });
      const [was, now] = on ? ['Day · Lanes', 'Day'] : ['Day', 'Day · Lanes'];
      const card = await mount(raw);
      expect(label(card)).toBe(was);
      await press(card, '.mode-switch');
      document.body.replaceChildren();
      const again = await mount(raw);
      expect(label(again)).toBe(now);
      await press(again, '.reset-button');
      expect([label(again), stored(raw)]).toEqual([was, undefined]);
    },
  );

  it('keeps lanes switched over an opened day, on a card with no other choice', async () => {
    const raw = config({
      config_version: 8,
      view: 'agenda',
      agenda: { modes: ['list'] },
      toolbar: { show: true, view_switcher: false, mode_button: true },
    });
    const openDay = async (card: CardUnderTest) => {
      (card as unknown as { _day: { openDay(day: Date): void } })._day.openDay(new Date());
      await settle(card);
    };
    const card = await mount(raw);
    await openDay(card);
    await press(card, '.mode-switch');
    document.body.replaceChildren();
    const again = await mount(raw);
    await openDay(again);
    expect(label(again)).toBe('Day · Lanes');
  });

  it('is read and written once a press, and never to draw the menu', async () => {
    const card = await mount(config({ view: 'grid' }));
    const calls: string[] = [];
    const real = localStorage;
    const told = (name: 'getItem' | 'setItem' | 'removeItem') => (key: string, value: string) => {
      if (key === CHOICES_KEY) calls.push(name);
      return (real[name] as (key: string, value: string) => unknown)(key, value);
    };
    vi.stubGlobal('localStorage', {
      getItem: told('getItem'),
      setItem: told('setItem'),
      removeItem: told('removeItem'),
      key: (at: number) => real.key(at),
      get length() {
        return real.length;
      },
    });
    const during = async (act: () => Promise<unknown>) => {
      calls.length = 0;
      await act();
      return calls.join(' ');
    };
    expect(await during(() => open(card))).toBe('');
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    expect(await during(() => settle(card))).toBe('');
    // What is kept, then what the store holds of other cards.
    const write = 'getItem getItem setItem';
    expect(await during(() => press(card, fewer))).toBe(write);
    expect(await during(() => press(card, '.mode-switch'))).toBe(write);
    expect(await during(() => pick(card, 'day'))).toBe(write);
    vi.unstubAllGlobals();
  });

  it('reads a layout kept before the menu existed as Agenda’s mode', async () => {
    const raw = config();
    storeBeforeV8(raw, { view: 'column' });
    expect(localStorage.getItem(VIEW_CHOICE_BEFORE_V8)).not.toBeNull();
    const card = await mount(raw);
    expect(card.effectiveView).toBe('column');
    await press(card, '.view-switcher-segment[data-view="month"]');
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect(card.effectiveView).toBe('column');
  });

  it('is forgotten by Reset', async () => {
    const raw = config({ view: 'grid', toolbar: { show: true, reset: true } });
    const card = await mount(raw);
    await press(card, fewer);
    await press(card, '.mode-switch');
    expect(stored(raw)).toEqual({ 'count.days': 6, 'lanes.days': true, 'mode.time_grid': 'days' });
    await press(card, '.reset-button');
    expect([days(card), label(card)]).toEqual([7, '7 Days']);
    expect(stored(raw)).toBeUndefined();
  });

  it('is none while the card is being edited', async () => {
    const raw = config({ view: 'grid' });
    const live = await mount(raw);
    await press(live, fewer);
    const kept = localStorage.getItem(CHOICES_KEY);
    const card = await mount(raw, { preview: true });
    expect(label(card)).toBe('7 Days');
    await open(card);
    expect(menu(card).open).toBe(false);
    expect(localStorage.getItem(CHOICES_KEY)).toBe(kept);
  });

  it('is not touched by what the editor’s preview is switched to, which goes with the switching', async () => {
    const raw = config({ view: 'grid' });
    const card = await mount(raw, { preview: true });
    const preview = card as unknown as {
      editMode: boolean;
      setLayoutPreviewSwitching(on: boolean): void;
    };
    preview.editMode = true;
    preview.setLayoutPreviewSwitching(true);
    await settle(card);
    await open(card);
    await press(card, fewer);
    expect(label(card)).toBe('6 Days');
    await pick(card, 'day');
    expect(label(card)).toBe('Day');
    expect(stored(raw)).toBeUndefined();

    preview.setLayoutPreviewSwitching(false);
    await settle(card);
    expect(label(card)).toBe('7 Days');
  });

  it('switches the editor’s preview between the List and its Summary, and back with the switching', async () => {
    const card = await mount(config(), { preview: true });
    const preview = card as unknown as {
      editMode: boolean;
      setLayoutPreviewSwitching(on: boolean): void;
    };
    preview.editMode = true;
    preview.setLayoutPreviewSwitching(true);
    await settle(card);
    const drawn = () => [label(card), find(card, '.summary-line') !== null];
    await pick(card, 'summary');
    expect(drawn()).toEqual(['Summary', true]);
    await pick(card, 'list');
    expect(drawn()).toEqual(['List', false]);
    await pick(card, 'day_cards');
    await pick(card, 'summary');
    expect(drawn()).toEqual(['Summary', true]);
    expect(stored(config())).toBeUndefined();
    preview.setLayoutPreviewSwitching(false);
    await settle(card);
    expect(drawn()).toEqual(['List', false]);
  });

  it('ignores what no mode is called by, and numbers no mode takes', async () => {
    const raw = config({ view: 'grid' });
    for (const [name, value] of [
      ['mode.time_grid', 'planner'],
      ['mode.agenda', 'days'],
      ['mode.month', 7],
      ['count.days', 0.5],
      ['count.weeks', 9],
      ['count.list', 3],
      ['lanes', 'yes'],
    ] as const) {
      writeRaw(choiceKey(raw), name, value);
    }
    expect(label(await mount(raw))).toBe('7 Days');
  });

  it('is its own full size, which begins as the author has it', async () => {
    const raw = config({ view: 'grid' });
    const card = await mount(raw);
    await press(card, fewer);
    let params: OverlayParams | undefined;
    card.addEventListener('show-dialog', (event) => {
      params = (event as CustomEvent<{ dialogParams: OverlayParams }>).detail.dialogParams;
    });
    card._openOverlay();
    const frame = { ...params!, close: () => {} };
    const full = await mount(params!.config as Raw, { frame });
    expect(label(full)).toBe('7 Days');
    await press(full, fewer);
    await press(full, fewer);
    expect(label(card)).toBe('6 Days');
    full.remove();
    const again = await mount(params!.config as Raw, { frame });
    expect(label(again)).toBe('5 Days');
    again.remove();
    // On a pressed day it opens as it is set up, and a press there is kept with the rest.
    const choices = { ...frame.choices!, read: false };
    const day = await mount(params!.config as Raw, { frame: { ...frame, choices } });
    expect(label(day)).toBe('7 Days');
    day.remove();
    document.body.replaceChildren();
    expect(label(await mount(raw))).toBe('6 Days');
  });
});

/** What a card opens full size with: by its button, or on a day pressed. */
function openedWith(card: CardUnderTest, day?: number): OverlayParams {
  let params: OverlayParams | undefined;
  const hear = (event: Event) => {
    params = (event as CustomEvent<{ dialogParams: OverlayParams }>).detail.dialogParams;
  };
  card.addEventListener('show-dialog', hear);
  (card as unknown as { _openOverlay(from: undefined, day?: number): void })._openOverlay(
    undefined,
    day,
  );
  card.removeEventListener('show-dialog', hear);
  return params!;
}
const fullSizeOf = (card: CardUnderTest) => {
  const params = openedWith(card);
  return mount(params.config as Raw, { width: 1600, frame: { ...params, close: () => {} } });
};

it('opens full size in the layout, mode, number and lanes last chosen there, a reload later too', async () => {
  const raw = config({ view: 'list', toolbar: { show: true, view_switcher: true } });
  const drawn = (card: CardUnderTest) => [card.effectiveView, label(card)];
  let card = await mount(raw);
  let full = await fullSizeOf(card);
  expect(drawn(full)).toEqual(['grid', '7 Days']);
  await press(full, fewer);
  await press(full, '.mode-switch');
  await pickView(full, 'month');
  await pick(full, 'weeks');
  const kept = {
    'full.count.days': 6,
    'full.lanes.days': true,
    'full.view': 'month',
    'full.mode.month': 'weeks',
    'full.mode.time_grid': 'days',
  };
  expect(stored(raw)).toEqual(kept);
  document.body.replaceChildren();

  // The page loaded anew, and the card as it was left.
  card = await mount(raw);
  expect(drawn(card)).toEqual(['list', 'List']);
  full = await fullSizeOf(card);
  expect(drawn(full)).toEqual(['month', '4 Weeks']);
  await pickView(full, 'grid');
  expect(label(full)).toBe('6 Days · Lanes');
  expect(find(full, '.mode-switch')!.getAttribute('aria-checked')).toBe('true');
});

it('opens full size there over a day open on the card, and as set up on a day pressed', async () => {
  const raw = config({ view: 'grid' });
  writeRaw(choiceKey(raw), 'full.view', 'month');
  const card = await mount(raw);
  (card as unknown as { _day: { openDay(day: Date): void } })._day.openDay(NOW);
  const over = openedWith(card);
  expect([over.opened, over.choices?.read, over.day?.getDate()]).toEqual([
    true,
    true,
    NOW.getDate(),
  ]);
  const pressed = openedWith(card, NOW.getTime());
  expect([pressed.opened, pressed.choices?.read]).toEqual([undefined, false]);
});

it('goes from full size with full size’s own Reset, which leaves the card’s', async () => {
  const raw = config({ view: 'grid', toolbar: { show: true, reset: true } });
  const card = await mount(raw);
  await press(card, fewer);
  let params: OverlayParams | undefined;
  card.addEventListener('show-dialog', (event) => {
    params = (event as CustomEvent<{ dialogParams: OverlayParams }>).detail.dialogParams;
  });
  card._openOverlay();
  const frame = { ...params!, close: () => {} };
  const full = await mount(params!.config as Raw, { frame });
  await press(full, '.mode-switch');
  const own = { 'count.days': 6, 'mode.time_grid': 'days' };
  expect(stored(raw)).toEqual({ ...own, 'full.lanes.days': true });
  await press(full, '.reset-button');
  expect(stored(raw)).toEqual(own);
});

it('has who has a lane at full size too, opened on a pressed day as well, and resets it there', async () => {
  const people = [...PEOPLE, { name: 'Bins', calendars: ['calendar.bins'] }];
  const toolbar = { show: true, reset: true };
  const raw = config({ view: 'grid', profiles: people, lanes: true, toolbar });
  const card = await mount(raw);
  await open(card);
  await press(card, '.lanes-choice');
  await press(card, '.lane-check');
  const own = (one: CardUnderTest) => find(one, '.lanes-choice-value')!.textContent;
  expect(own(card)).toBe('3 of 4');
  const kept = stored(raw);
  const params = openedWith(card, NOW.getTime());
  const full = await mount(params.config as Raw, { frame: { ...params, close: () => {} } });
  expect(own(full)).toBe('3 of 4');
  expect(stored(raw)).toEqual(kept);
  await press(full, '.reset-button');
  expect([own(full), stored(raw)]).toEqual(['4 of 4', undefined]);
  params.closed!();
  await settle(card);
  expect(own(card)).toBe('4 of 4');
});

describe('a keyboard and a screen reader', () => {
  it('goes through everything in the menu, and across the count', async () => {
    const card = await mount(config({ view: 'grid' }));
    await open(card);
    const focused = () => {
      const at = card.shadowRoot!.activeElement as HTMLElement;
      return at.dataset.mode ?? at.getAttribute('aria-label') ?? at.textContent!.trim();
    };
    const key = (name: string) =>
      card.shadowRoot!.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }),
      );
    find(card, '[data-mode="days"]')!.focus();
    const through: string[] = [];
    for (let step = 0; step < 6; step += 1) {
      key('ArrowDown');
      through.push(focused());
    }
    expect(through).toEqual(['Automatic', 'Fewer days', 'More days', 'Lanes', 'day', 'days']);
    find(card, fewer)!.focus();
    key('ArrowRight');
    expect(focused()).toBe('More days');
    key('ArrowRight');
    expect(focused()).toBe('More days');
    key('ArrowLeft');
    key('ArrowLeft');
    expect(focused()).toBe('Automatic');
    key('End');
    expect(focused()).toBe('Lanes');
    key('Home');
    expect(focused()).toBe('day');
  });

  it('keeps focus on a step that came to its end', async () => {
    const card = await mount(config({ view: 'grid', days_to_show: 3 }));
    await open(card);
    find(card, fewer)!.focus();
    await press(card, fewer);
    expect(card.shadowRoot!.activeElement).toBe(find(card, fewer));
  });

  it('hears the mode with the dates once, in the open menu too', async () => {
    const card = await mount(config({ view: 'grid' }));
    await open(card);
    expect(find(card, '.mode-menu [role=status]')!.textContent).toBe('');
    await press(card, fewer);
    const said = 'Several Days, 6 Days, Nov 18\u2009–\u200923';
    expect(find(card, '.mode-menu [role=status]')!.textContent).toBe(said);
  });
});

describe('`narrow`', () => {
  const raw = config({
    config_version: 8,
    view: 'agenda',
    narrow: { view: 'time_grid', mode: 'day', below: 800 },
  });

  it('starts a narrow card there, once, and keeps nothing', async () => {
    const card = await mount(raw, { width: 540 });
    expect([card.effectiveView, days(card), label(card)]).toEqual(['grid', 1, 'Day']);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    card.fitToWidth(1000);
    await settle(card);
    expect(card.effectiveView).toBe('grid');
  });

  it('starts a wide card as the author has it, and leaves it there once it is narrow', async () => {
    const card = await mount(raw, { width: 800 });
    expect(card.effectiveView).toBe('list');
    card.fitToWidth(540);
    await settle(card);
    expect(card.effectiveView).toBe('list');
  });

  it('gives way to what the device picked, the author’s own layout included', async () => {
    const card = await mount(raw, { width: 540 });
    await press(card, '.view-switcher-segment[data-view="agenda"]');
    expect(card.effectiveView).toBe('list');
    document.body.replaceChildren();
    expect((await mount(raw, { width: 540 })).effectiveView).toBe('list');
  });

  it('is what Reset goes back to on a narrow card', async () => {
    const reset = { ...raw, toolbar: { show: true, reset: true } };
    const card = await mount(reset, { width: 540 });
    await press(card, '.view-switcher-segment[data-view="month"]');
    await press(card, '.reset-button');
    expect([card.effectiveView, days(card)]).toEqual(['grid', 1]);
    expect(stored(reset)).toBeUndefined();
  });

  it.each([
    [{ view: 'time_grid', mode: 'days' }, ['Agenda', 'Grid', 'Month'], 'days'],
    [{ view: 'year' }, ['Agenda', 'Month', 'Year'], 'planner'],
    [{ view: 'agenda', mode: 'summary' }, ['Agenda', 'Month'], 'summary'],
    [{ view: 'month', mode: 'day_list' }, ['Agenda', 'Month'], 'day_list'],
    [{ view: 'todos' }, ['Agenda', 'Month', 'To-do'], undefined],
  ])('is offered though the lists leave it out, for %j', async (start, layouts, mode) => {
    const lists = config({
      config_version: 8,
      profiles: [
        ...PEOPLE,
        ...(start.view === 'todos' ? [{ id: 'house', todo_lists: ['todo.house'] }] : []),
      ],
      view: 'agenda',
      views: ['agenda', 'month'],
      agenda: { modes: ['list'] },
      time_grid: { modes: ['day'] },
      month: { modes: ['full_month'] },
      narrow: { ...start, below: 800 },
    });
    const entry = (view: string) => `.view-switcher-segment[data-view="${view}"]`;
    /** What the card offers, seen from its start. */
    const offers = async (card: CardUnderTest) => {
      const names = entries(card);
      await press(card, entry(start.view));
      return [names, button(card) ? rows(card).map((row) => row.mode) : []];
    };
    const other = start.view === 'month' ? 'agenda' : 'month';
    const card = await mount(lists, { width: 700 });
    const first = await offers(card);
    expect(first).toEqual([layouts, mode ? expect.arrayContaining([mode]) : []]);
    // It stays the way back from another layout, on the next load as well.
    await press(card, entry(other));
    expect(await offers(card)).toEqual(first);
    await press(card, entry(other));
    const left = card.effectiveView;
    document.body.replaceChildren();
    const again = await mount(lists, { width: 700 });
    expect(again.effectiveView).toBe(left);
    expect(await offers(again)).toEqual(first);

    localStorage.clear();
    document.body.replaceChildren();
    expect(entries(await mount(lists, { width: 1000 }))).toEqual(['Agenda', 'Month']);
  });

  describe('with no switcher to its layout', () => {
    const AGENDA = { view: 'agenda', below: 900 };
    const base = {
      config_version: 8,
      view: 'month',
      narrow: AGENDA,
      agenda: { mode: 'list' },
      toolbar: { show: true, view_switcher: false, mode_button: true },
    };
    /** One calendar, over a Month nobody can change: nothing on the wide card is ever chosen. */
    const ALONE = {
      ...base,
      profiles: [{ calendars: ['calendar.anna'] }],
      month: { mode: 'full_month', modes: ['full_month'] },
    };
    /** The view and the mode the menu checks. */
    const drawn = async (card: CardUnderTest) => {
      await open(card);
      const state = [card.effectiveView, rows(card).find(({ on }) => on)?.mode];
      await press(card, '.mode-button[aria-haspopup]');
      return state;
    };
    const load = async (raw: Raw, width = 835) => {
      document.body.replaceChildren();
      return mount(raw, { width });
    };
    const choose = async (card: CardUnderTest, mode: string) => {
      await open(card);
      await pick(card, mode);
    };

    it.each([
      ['with several profiles', config(base)],
      ['with one calendar over a Month of one mode', config(ALONE)],
    ])('draws what is picked in its menu, now and on the next load, %s', async (_of, raw) => {
      let card = await load(raw);
      expect(card.effectiveView).toBe('list');
      for (const [mode, view] of [
        ['summary', 'list'],
        ['day_cards', 'column'],
        ['list', 'list'],
        ['day_cards', 'column'],
      ]) {
        await choose(card, mode);
        expect(await drawn(card)).toEqual([view, mode]);
        card = await load(raw);
        expect(await drawn(card)).toEqual([view, mode]);
      }
      // A wide card starts as it always does, and leaves the narrow one's choice alone.
      expect((await load(raw, 1000)).effectiveView).toBe('month');
      expect(await drawn(await load(raw))).toEqual(['column', 'day_cards']);
    });

    it.each([
      ['summary', 'list', 'day_cards', 'column'],
      ['day_cards', 'column', 'summary', 'list'],
    ])(
      'keeps %s where `narrow` alone offers it, picked again after another',
      async (own, ownView, other, otherView) => {
        const raw = config({
          ...base,
          narrow: { ...AGENDA, mode: own },
          agenda: { mode: other, modes: [other] },
        });
        let card = await load(raw);
        expect(await drawn(card)).toEqual([ownView, own]);
        await choose(card, other);
        expect(await drawn((card = await load(raw)))).toEqual([otherView, other]);
        await choose(card, own);
        expect(await drawn(await load(raw))).toEqual([ownView, own]);
        expect((await load(raw, 1000)).effectiveView).toBe('month');
        // With a switcher the wide card opens in Agenda as well, in the one mode it has there.
        const switched = { ...raw, toolbar: { show: true } };
        await choose((card = await load(switched)), other);
        await choose(card, own);
        expect(await drawn(await load(switched))).toEqual([ownView, own]);
        expect((await load(switched, 1000)).effectiveView).toBe(otherView);
        expect(await drawn(await load(switched))).toEqual([ownView, own]);
      },
    );

    it('opens in the mode picked before the card had a start of its own there', async () => {
      // As Agenda's own card kept it, which an edit since made a narrow card's start: without a layout.
      const raw = config(base);
      writeRaw(choiceKey(raw), 'mode.agenda', 'day_cards');
      expect(await drawn(await load(raw))).toEqual(['column', 'day_cards']);
      expect((await load(raw, 1000)).effectiveView).toBe('month');
    });
  });

  describe('before the width is known', () => {
    /** Has a card appear with no width yet, as on a tab that is still hidden. */
    const appear = async (raw: Raw) => {
      document.body.replaceChildren();
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      card.setConfig(raw);
      card.hass = hass();
      document.body.appendChild(card);
      await settle(card);
      return card;
    };
    const widen = async (card: CardUnderTest, width: number) => {
      card.fitToWidth(width);
      await settle(card);
      return card.effectiveView;
    };
    const entry = (view: string) => `.view-switcher-segment[data-view="${view}"]`;

    it.each([
      ['the author’s own start', 'month', { view: 'month', mode: 'weeks', below: 900 }],
      ['a layout `narrow` doesn’t start in', 'month', { view: 'agenda', below: 900 }],
    ])('keeps what is pressed meanwhile over what was kept: %s', async (_of, layout, narrow) => {
      const raw = config({
        config_version: 8,
        view: 'month',
        views: ['month', 'time_grid', 'agenda'],
        narrow,
      });
      writeView(choiceKey(raw), 'grid');
      const card = await appear(raw);
      // Its first widths, while the dashboard still sizes it.
      (
        card as unknown as { _handleWidthMeasured(px: number, view: false, settled: false): void }
      )._handleWidthMeasured(820, false, false);
      await settle(card);
      expect(card.effectiveView).toBe('grid');
      await press(card, entry(layout));
      expect(card.effectiveView).toBe(layout);
      expect(await widen(card, 820)).toBe(layout);
      // And stays what is kept.
      expect(await widen(await appear(raw), 820)).toBe(layout);
    });

    /** Hands a card whose own element has no box the width of what is drawn in it. */
    const boxless = async (raw: Raw, ...widths: number[]) => {
      type Changed = (entries: object[]) => void;
      const told: Array<{ box: Element; changed: Changed }> = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(private readonly _changed: Changed) {}
          observe = (box: Element) => void told.push({ box, changed: this._changed });
          unobserve = () => undefined;
          disconnect = () => undefined;
        },
      );
      const size = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(0);
      const card = await appear(raw);
      const before = find(card, '.day-table, .month-week, .grid-day-body') !== null;
      const inner = told.filter(({ box }) => box.localName === 'ha-card');
      for (const width of widths) {
        // Its frame is 2px wide, whatever is inside.
        const entry = {
          contentRect: { width: width - 2 },
          borderBoxSize: [{ inlineSize: width }],
        };
        for (const { changed } of inner) changed([entry]);
        await new Promise((resolve) =>
          setTimeout(resolve, Constants.TIMING.WIDTH_SETTLE_DELAY + 20),
        );
        await settle(card);
      }
      size.mockRestore();
      vi.unstubAllGlobals();
      return [before, card.effectiveView, inner.length];
    };

    it.each([
      [820, 'list'],
      [899.75, 'list'],
      [900, 'month'],
      [1000, 'month'],
    ])('starts by what is drawn in it where the card has no box: %spx', async (width, view) => {
      const raw = config({
        config_version: 8,
        view: 'month',
        narrow: { view: 'agenda', below: 900 },
      });
      expect(await boxless(raw, width)).toEqual([false, view, 1]);
      // With one start it waits for nothing, and nothing is watched for it.
      const plain = config({ config_version: 8, view: 'month' });
      expect(await boxless(plain, width)).toEqual([true, 'month', 0]);
    });

    it('waits while there is room for no more than its frame', async () => {
      const raw = config({
        config_version: 8,
        view: 'month',
        narrow: { view: 'agenda', below: 900 },
      });
      expect(await boxless(raw, 2, 1060)).toEqual([false, 'month', 1]);
      expect(await boxless(raw, 2, 820)).toEqual([false, 'list', 1]);
    });

    it('takes what was kept by it, too', async () => {
      const raw = config({
        config_version: 8,
        view: 'month',
        views: ['month', 'agenda'],
        agenda: { mode: 'day_cards', modes: ['day_cards'] },
        narrow: { view: 'agenda', mode: 'summary', below: 900 },
      });
      writeRaw(choiceKey(raw), 'view', 'agenda');
      writeRaw(choiceKey(raw), 'mode.agenda', 'summary');
      expect(await boxless(raw, 820)).toEqual([false, 'list', 1]);
      expect(await boxless(raw, 1000)).toEqual([false, 'column', 1]);
    });

    it('draws no mode that the width takes back', async () => {
      const raw = config({
        config_version: 8,
        profiles: [{ calendars: ['calendar.anna'] }],
        view: 'agenda',
        agenda: { mode: 'list', modes: ['list'] },
        narrow: { view: 'agenda', mode: 'summary', below: 900 },
        toolbar: { show: true, view_switcher: false, mode_button: true },
      });
      const key = choiceKey(raw);
      writeRaw(key, 'view', 'agenda');
      writeRaw(key, 'mode.agenda', 'summary');
      const card = await appear(raw);
      expect(find(card, '.day-table')).toBeNull();
      await widen(card, 820);
      expect(find(card, '.day-table, .summary')).not.toBeNull();
      await open(card);
      expect(rows(card).find(({ on }) => on)?.mode).toBe('summary');
    });
  });

  it('opens in a layout picked here over To-dos, unless those were picked, or only a mode', async () => {
    const raw = config({
      config_version: 8,
      profiles: [...PEOPLE, { id: 'house', todo_lists: ['todo.house'] }],
      view: 'month',
      views: ['agenda', 'month'],
      narrow: { view: 'todos', below: 900 },
      toolbar: { show: true, view_switcher: false, mode_button: true },
    });
    const key = choiceKey(raw);
    const starts = async (width = 820) => {
      document.body.replaceChildren();
      const card = await mount(raw, { width });
      return find(card, '.todo-view') ? 'todos' : card.effectiveView;
    };
    writeRaw(key, 'mode.agenda', 'day_cards');
    expect(await starts()).toBe('todos');
    writeRaw(key, 'view', 'agenda');
    expect(await starts()).toBe('column');
    expect(await starts(1060)).toBe('month');
    writeRaw(key, 'surface', 'todos');
    expect(await starts()).toBe('todos');
  });

  const HOUSE = [...PEOPLE, { id: 'house', todo_lists: ['todo.house'] }];
  const segment = (view: string) => `.view-switcher-segment[data-view="${view}"]`;
  const pressed = (card: CardUnderTest) =>
    find(card, '.view-switcher-segment[aria-pressed="true"]')?.dataset.view;

  it.each([false, true])(
    'keeps To-dos where the same configuration is set again, in the preview: %s',
    async (preview) => {
      const todos = config({
        config_version: 8,
        profiles: HOUSE,
        view: 'agenda',
        views: ['agenda', 'month'],
        narrow: { view: 'todos', below: 800 },
      });
      const card = await mount(todos, { width: 690, preview });
      const before = [entries(card), pressed(card)];
      expect(before).toEqual([['Agenda', 'Month', 'To-do'], 'todos']);
      card.setConfig(structuredClone(todos));
      await settle(card);
      expect([entries(card), pressed(card)]).toEqual(before);
      if (preview) return;
      await press(card, segment('month'));
      card.setConfig(structuredClone(todos));
      await settle(card);
      expect([entries(card), pressed(card)]).toEqual([before[0], 'month']);
    },
  );

  describe('and To-dos, on the next load', () => {
    const lists = (extra: Raw) =>
      config({ config_version: 8, profiles: HOUSE, views: ['agenda', 'month'], ...extra });
    const load = async (raw: Raw, width: number) => {
      document.body.replaceChildren();
      return mount(raw, { width });
    };

    it('goes back to a wide start on To-dos somebody came back to', async () => {
      const raw = lists({
        view: 'todos',
        narrow: { view: 'time_grid', mode: 'day', below: 800 },
      });
      const card = await mount(raw, { width: 690 });
      expect(pressed(card)).toBe('time_grid');
      card.fitToWidth(1050);
      await settle(card);
      await press(card, segment('month'));
      await press(card, segment('todos'));
      expect(pressed(card)).toBe('todos');
      expect(pressed(await load(raw, 1050))).toBe('todos');
    });

    it('shows a layout picked on a narrow card, not the To-dos a wide one starts on', async () => {
      const raw = lists({ view: 'todos', narrow: { view: 'time_grid', below: 800 } });
      await press(await mount(raw, { width: 690 }), segment('month'));
      expect(pressed(await load(raw, 690))).toBe('month');
    });

    it('keeps To-dos picked on a narrow card for it, and draws the wide one’s own start', async () => {
      const raw = lists({ view: 'agenda', narrow: { view: 'todos', below: 800 } });
      const card = await mount(raw, { width: 690 });
      await press(card, segment('month'));
      await press(card, segment('todos'));
      const kept = stored(raw);
      expect(kept).toMatchObject({ surface: 'todos' });

      const wide = await load(raw, 1050);
      expect([entries(wide), pressed(wide)]).toEqual([['Agenda', 'Month'], 'month']);
      expect(stored(raw)).toEqual(kept);
      const narrow = await load(raw, 690);
      expect([entries(narrow), pressed(narrow)]).toEqual([['Agenda', 'Month', 'To-do'], 'todos']);
    });
  });

  it.each([
    [{ view: 'time_grid', mode: 'day' }, 'time_grid'],
    [{ view: 'todos' }, 'todos'],
  ])('is decided anew by Reset where only the date was changed, from %j', async (start, at) => {
    const reset = config({
      config_version: 8,
      profiles: HOUSE,
      toolbar: { show: true, reset: true },
      view: 'agenda',
      views: ['agenda', 'month'],
      narrow: { ...start, below: 800 },
    });
    const card = await mount(reset, { width: 690 });
    expect(pressed(card)).toBe(at);
    card.fitToWidth(1050);
    await settle(card);
    // A turned tablet keeps what it opened with, until somebody asks for the start.
    expect(pressed(card)).toBe(at);
    (card as unknown as { _pages: { turnPage(by: 1): void } })._pages.turnPage(1);
    await settle(card);
    await press(card, '.reset-button');
    expect([pressed(card), entries(card)]).toEqual(['agenda', ['Agenda', 'Month']]);
    card.fitToWidth(690);
    await settle(card);
    expect(pressed(card)).toBe('agenda');
  });

  it('loads for either start at once', async () => {
    const card = await mount(
      config({
        config_version: 8,
        view: 'time_grid',
        days_to_show: 3,
        toolbar: { show: true, view_switcher: false, mode_button: true },
        narrow: { view: 'agenda', below: 800 },
        agenda: { days_to_show: 14 },
      }),
      { width: 540 },
    );
    expect(card.effectiveView).toBe('list');
    expect(new Set(windows).size).toBe(1);
  });
});
