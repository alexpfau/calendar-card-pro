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
  preview: boolean;
  editMode: boolean;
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
      [18, 19, 22].map((day) => ({
        summary: { 18: 'Swim', 19: 'Piano', 22: 'Late' }[day],
        start: { dateTime: `2026-11-${day}T12:00:00Z` },
        end: { dateTime: `2026-11-${day}T13:00:00Z` },
      })),
    ),
} as unknown as Types.Hass;

/** The card's height, and what of it the mode button's row takes, where that is the button's alone. */
let cardPx = 0;
let buttonRow = 0;
let widthPx = 480;
/** What a cap leaves the list's events area, or none. */
let listCap = Infinity;
/** What a length measured for a card outside a slot comes to. */
let writtenPx = 0;

function heightOf(element: HTMLElement): number {
  if (element.matches('ha-card')) return cardPx;
  if (element.matches('.content-container')) {
    const button = element.closest('ha-card')?.querySelector('.mode-button') ? buttonRow : 0;
    const room = cardPx - 100 - button;
    return element.querySelector('.day-table') ? Math.min(room, listCap) : room;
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
  listCap = Infinity;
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

/** The events area this tall over its pixel of padding, heard from the area, or from the card. */
async function setArea(card: CardUnderTest, area: number, from = '.content-container') {
  cardPx = area + 101;
  const box = card.shadowRoot!.querySelector(from)!;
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

  it('give way on a dashboard being edited too, and stay in the editor’s preview', async () => {
    const card = await mount(130);
    expect(card.effectiveView).toBe('list');
    // Home Assistant marks both alike; only the dashboard is around its card.
    card.preview = card.editMode = true;
    await settle(card);
    expect(card.effectiveView).toBe('column');

    const dashboard = document.createElement('div');
    Object.assign(dashboard, { lovelace: { editMode: true, urlPath: null, config: {} } });
    document.body.append(dashboard);
    dashboard.append(card);
    await settle(card);
    expect(card.effectiveView).toBe('list');
    await setArea(card, 160);
    expect(card.effectiveView).toBe('column');
    await setArea(card, 143);
    expect(card.effectiveView).toBe('list');
    card.preview = card.editMode = false;
    await settle(card);
    expect(card.effectiveView).toBe('list');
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
    // By the room and not by the number: whoever asks for one day on this width keeps it.
    widthPx = 700;
    expect((await mount(125, { ...SLOT, days_to_show: 1 })).effectiveView).toBe('column');
  });

  it('keep the mode and its count, however many days are asked for on a wide low card', async () => {
    widthPx = 700;
    const card = await mount(125, { ...SLOT, days_to_show: 7 });
    const shown = () => card.shadowRoot!.querySelector('.mode-count-value')?.textContent?.trim();
    button(card)!.click();
    await settle(card);
    for (const count of ['3', '2', '1']) {
      const fewer = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.mode-menu button')].find(
        (each) => each.getAttribute('aria-label') === 'Fewer days',
      )!;
      fewer.click();
      await settle(card);
      expect([card.effectiveView, shown()]).toEqual(['column', count]);
    }
  });

  it('come back whatever cap the list has on its events', async () => {
    const card = await mount(200, { ...SLOT, max_height: '80px' }, 'grid', {
      day_cards: { max_height: 'none' },
    });
    // The area ends under the 100px above it, wherever its cap has it end; the card at its foot.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const own = this.matches('ha-card, .content-container') ? heightOf(this as HTMLElement) : 0;
      const top = this.matches('.content-container') ? 100 : 0;
      return { top, bottom: top + own, height: own, left: 0, right: 1, width: 1 } as DOMRect;
    });
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (element) =>
        ({
          maxHeight: element.matches('.content-container') ? '80px' : 'none',
          display: 'block',
          position: 'static',
        }) as CSSStyleDeclaration,
    );
    listCap = 80;
    await setArea(card, 120);
    expect(card.effectiveView).toBe('list');
    // The area stays at its cap, so only the card's own box tells.
    await setArea(card, 200, 'ha-card');
    expect(card.effectiveView).toBe('column');
  });

  it('open on the day the reader is at in the list, and the list on theirs', async () => {
    const card = await mount(200, { ...SLOT, days_to_show: 7 });
    const days = () =>
      [...card.shadowRoot!.querySelectorAll('.column-day-header .day')].map((day) => text(day));
    const event = (name: string) =>
      [...card.shadowRoot!.querySelectorAll<HTMLElement>('.event-interactive')].find((each) =>
        text(each).includes(name),
      )!;
    expect(days()).toEqual(['18', '19']);
    await setArea(card, 120);
    event('Late').focus();
    await setArea(card, 200);
    await settle(card);
    expect(days()).toEqual(['22', '23']);
    expect(text(card.shadowRoot!.activeElement as HTMLElement)).toContain('Late');
    // A day on the page they show keeps it.
    await setArea(card, 120);
    await setArea(card, 200);
    expect(days()).toEqual(['22', '23']);
  });

  it('keep focus on a date, and in a menu that loses their row', async () => {
    const card = await mount(200);
    const date = (day: number) =>
      card.shadowRoot!.querySelector<HTMLElement>(`[aria-label*="November ${day}, "]`)!;
    date(19).focus();
    for (const area of [120, 200]) {
      await setArea(card, area);
      expect(card.shadowRoot!.activeElement).toBe(date(19));
    }
    button(card)!.click();
    await settle(card);
    const row = (mode: string) =>
      card.shadowRoot!.querySelector<HTMLElement>(`.mode-menu [data-mode="${mode}"]`);
    row('day_cards')!.focus();
    await setArea(card, 120);
    expect(row('day_cards')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(row('list'));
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
    // List in Columns waits for the width, and says so before them.
    expect([...menu.querySelectorAll('.mode-note')].map(text)).toEqual([
      'Needs a wider card: List in Columns',
      'Needs a taller card: Day Cards',
    ]);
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
