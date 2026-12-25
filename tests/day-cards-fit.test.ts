/**
 * Day Cards in a height a host sets (backlog item 770): List stands in for them where it is too low,
 * and the menu says why. A card that grows, or whose author gave it a height, keeps them.
 *
 * happy-dom lays nothing out, so the boxes the card judges by are given here.
 *
 * Wednesday, November 18, 2026, 10:00 UTC. Names are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawnText as text } from './helpers/drawn-text';
import { memoryStorage } from './memory-storage';
import type * as Types from '../src/config/types';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  layout?: string;
  updateEvents(force?: boolean): Promise<void>;
  updateComplete: Promise<boolean>;
  readonly effectiveView: string;
  readonly effectiveConfig: Types.Config;
}

type Heard = (entries: Array<{ contentRect: { width: number } }>) => void;
let observers: Array<{ readonly targets: Set<Element>; readonly heard: Heard }> = [];

const hass = {
  states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
  language: 'en',
  locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
  config: {},
  themes: { darkMode: false },
  connection: {
    subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
    subscribeEvents: () => Promise.resolve(() => {}),
  },
  localize: (key: string) => key,
  callApi: () =>
    Promise.resolve(
      [18, 19].map((day) => ({
        summary: day === 18 ? 'Swim' : 'Piano',
        start: { dateTime: `2026-11-${day}T12:00:00Z` },
        end: { dateTime: `2026-11-${day}T13:00:00Z` },
      })),
    ),
} as unknown as Types.Hass;

/** The card's height, and what of it the mode button's row takes, where that is the button's alone. */
let cardPx = 0;
let buttonRow = 0;
let widthPx = 480;
/** What a length measured for a card outside a slot comes to. */
let writtenPx = 0;

function heightOf(element: HTMLElement): number {
  if (element.matches('ha-card')) return cardPx;
  if (element.matches('.content-container')) {
    const button = element.closest('ha-card')?.querySelector('.mode-button') ? buttonRow : 0;
    return cardPx - 100 - button;
  }
  return element.dataset.length ? writtenPx : 0;
}

const NAMES = ['offsetHeight', 'offsetWidth', 'clientHeight'] as const;
const originals = NAMES.map(
  (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
  observers = [];
  buttonRow = 0;
  widthPx = 480;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly targets = new Set<Element>();
      constructor(heard: Heard) {
        observers.push({ targets: this.targets, heard });
      }
      observe(target: Element): void {
        this.targets.add(target);
      }
      unobserve(target: Element): void {
        this.targets.delete(target);
      }
      disconnect(): void {
        this.targets.clear();
      }
    },
  );
  for (const name of NAMES) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return name === 'offsetWidth' ? widthPx : heightOf(this);
      },
    });
  }
});

afterEach(() => {
  document.body.replaceChildren();
  for (const [name, original] of originals) {
    if (original) Object.defineProperty(HTMLElement.prototype, name, original);
    else Reflect.deleteProperty(HTMLElement.prototype, name);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function settle(card: CardUnderTest): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  for (let turn = 0; turn < 4; turn += 1) await card.updateComplete;
}

/** The events area this tall over its pixel of padding, heard from the area alone. */
async function setArea(card: CardUnderTest, area: number): Promise<void> {
  cardPx = area + 101;
  const box = card.shadowRoot!.querySelector('.content-container')!;
  for (const { targets, heard } of observers) {
    if (targets.has(box)) heard([{ contentRect: { width: widthPx } }]);
  }
  await settle(card);
}

const SLOT = { grid_options: { rows: 5 } };

async function mount(
  area: number,
  rest: Record<string, unknown> = SLOT,
  layout: string | undefined = 'grid',
  agenda: Record<string, unknown> = {},
): Promise<CardUnderTest> {
  cardPx = area + 100;
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (layout) card.layout = layout;
  card.setConfig({
    config_version: 8,
    view: 'agenda',
    agenda: { mode: 'day_cards', ...agenda },
    profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    toolbar: { show: true },
    days_to_show: 3,
    ...rest,
  });
  card.hass = hass;
  document.body.appendChild(card);
  await card.updateEvents(true);
  await settle(card);
  for (const { targets, heard } of observers) {
    if (targets.has(card)) heard([{ contentRect: { width: widthPx } }]);
  }
  await settle(card);
  return card;
}

const button = (card: CardUnderTest) =>
  card.shadowRoot!.querySelector<HTMLElement>('button.mode-button');

describe('Day Cards in a height a host sets', () => {
  it('give way to List below their line, and come back above it', async () => {
    const card = await mount(200);
    const drawn: string[] = [];
    for (const area of [200, 144, 143, 159, 160]) {
      await setArea(card, area);
      drawn.push(`${area}: ${card.effectiveView}`);
    }
    expect(drawn).toEqual(['200: column', '144: column', '143: list', '159: list', '160: column']);
    // A first draw needs what a return does.
    expect((await mount(150)).effectiveView).toBe('list');
  });

  it('stay lower with three days across', async () => {
    widthPx = 600;
    const card = await mount(125);
    const drawn: string[] = [];
    for (const area of [124, 104, 103, 119, 120]) {
      await setArea(card, area);
      drawn.push(`${area}: ${card.effectiveView}`);
    }
    expect(drawn).toEqual(['124: column', '104: column', '103: list', '119: list', '120: column']);
    // Three days asked for, but room for two side by side, until the card is wider.
    widthPx = 480;
    const narrow = await mount(125);
    expect(narrow.effectiveView).toBe('list');
    widthPx = 600;
    for (const { targets, heard } of observers) {
      if (targets.has(narrow)) heard([{ contentRect: { width: widthPx } }]);
    }
    await vi.advanceTimersByTimeAsync(1000);
    await settle(narrow);
    expect(narrow.effectiveView).toBe('column');
    // Room for four, but one day asked for.
    widthPx = 700;
    expect((await mount(125, { ...SLOT, days_to_show: 1 })).effectiveView).toBe('list');
  });

  it('leave the date at the top of a day, where a low card shows it', async () => {
    const date = async (mode: string, rest = {}) => {
      const card = await mount(120, { ...SLOT, ...rest }, 'grid', { mode });
      expect(card.effectiveView).toBe('list');
      const low = card.effectiveConfig.date_vertical_alignment;
      await setArea(card, 200);
      return [low, card.effectiveConfig.date_vertical_alignment];
    };
    expect(await date('day_cards')).toEqual(['top', 'middle']);
    const bottom = { agenda: { mode: 'day_cards', list: { date_vertical_alignment: 'bottom' } } };
    expect((await date('day_cards', bottom))[0]).toBe('bottom');
    // A List card in the same height keeps its own.
    expect(await date('list')).toEqual(['middle', 'middle']);
  });

  it('are left out of the menu with what they need', async () => {
    const card = await mount(120);
    button(card)!.click();
    await settle(card);
    const menu = card.shadowRoot!.querySelector('dialog.mode-menu')!;
    expect(text(menu.querySelector('.mode-note'))).toBe('Needs a taller card: Day Cards');
    expect(menu.querySelectorAll('[role="menuitemradio"]')).toHaveLength(2);
  });

  it('are left out of a List card’s menu too, and picked once there is room', async () => {
    const card = await mount(120, SLOT, 'grid', { mode: 'list' });
    const open = async () => {
      button(card)!.click();
      await settle(card);
      return [...card.shadowRoot!.querySelectorAll('.mode-menu [role="menuitemradio"]')];
    };
    expect(await open()).toHaveLength(2);
    await setArea(card, 200);
    card.shadowRoot!.querySelector<HTMLDialogElement>('dialog.mode-menu')!.close();
    await settle(card);
    expect(await open()).toHaveLength(3);
  });

  it('do not come and go with a row of the toolbar that is there for their own menu', async () => {
    // Drawn, they have 140 px beside the row of their button; List alone needs no button, and has
    // the row's 40 px too.
    buttonRow = 40;
    const agenda = { modes: ['list', 'day_cards'], day_cards: { min_days_to_show: 1 } };
    const toolbar = { show: true, view_switcher: false, navigation: false, mode_button: true };
    const card = await mount(240, { ...SLOT, toolbar }, 'grid', agenda);
    expect([card.effectiveView, button(card) !== null]).toEqual(['column', true]);
    await setArea(card, 180);
    expect([card.effectiveView, button(card)]).toEqual(['list', null]);
    await setArea(card, 199);
    expect(card.effectiveView).toBe('list');
    await setArea(card, 200);
    expect(card.effectiveView).toBe('column');
  });

  it('keep focus on the event it was on', async () => {
    const card = await mount(200);
    const events = () => [...card.shadowRoot!.querySelectorAll<HTMLElement>('.event-interactive')];
    events()
      .find((event) => text(event).includes('Piano'))!
      .focus();
    for (const [area, view] of [
      [120, 'list'],
      [200, 'column'],
    ] as const) {
      await setArea(card, area);
      expect(card.effectiveView).toBe(view);
      expect(text(card.shadowRoot!.activeElement as HTMLElement)).toContain('Piano');
    }
  });

  it('stay on a card that grows, or whose author gave it a height', async () => {
    expect((await mount(80, {}, undefined)).effectiveView).toBe('column');
    expect((await mount(80, {}, 'panel')).effectiveView).toBe('column');
    writtenPx = 180;
    const low = { card_height: '180px' };
    expect((await mount(80, low, undefined)).effectiveView).toBe('column');
    // A panel view with a height is the host's.
    expect((await mount(80, low, 'panel')).effectiveView).toBe('list');
  });
});
