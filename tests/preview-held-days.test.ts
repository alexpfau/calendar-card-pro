/**
 * The editor's preview of a layout too wide for it (backlog item 791).
 *
 * A dashboard that narrow falls back to List. The preview goes on showing the layout being edited, and
 * used to draw it with List's fit, which has every day: seven squeezed over each other. It draws the
 * fewest days the layout has, and scrolls them once they are too narrow to read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { memoryStorage } from './memory-storage';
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
  setConfig(config: unknown): void;
  hass?: unknown;
  preview: boolean;
  editMode: boolean;
  isInitialLoad: boolean;
  updateEvents(): Promise<void>;
  _handleWidthMeasured(widthPx: number): void;
  readonly effectiveView: string;
  readonly updateComplete: Promise<boolean>;
}

type Where = 'dashboard' | 'dashboard being edited' | 'preview';

const TOOLBAR = { toolbar: { show: true } };
const LANES = { lanes: true };

const dayCards = (agenda: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => ({
  config_version: 8,
  days_to_show: 7,
  profiles: ['anna', 'ben'].map((id) => ({ id, calendars: [`calendar.${id}`] })),
  agenda: { mode: 'day_cards', ...agenda },
  ...rest,
});

async function draw(config: Record<string, unknown>, widthPx: number, where: Where) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  vi.spyOn(card, 'updateEvents').mockResolvedValue(undefined);
  card.setConfig(config);
  card.hass = {
    states: Object.fromEntries(
      ['calendar.anna', 'calendar.ben'].map((id) => [id, { entity_id: id, state: 'off' }]),
    ),
    locale: { language: 'en' },
  };
  card.isInitialLoad = false;
  card.preview = where === 'preview';
  card.editMode = where !== 'dashboard';
  document.body.append(card);
  card._handleWidthMeasured(widthPx);
  await card.updateComplete;
  const all = (selector: string) => [...card.shadowRoot!.querySelectorAll(selector)];
  return {
    view: card.effectiveView,
    days: all('.day-column, .grid-day-header').length,
    scrolls: card.shadowRoot!.querySelector('ha-card')!.classList.contains('days-scroll'),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a preview too narrow for the layout edited', () => {
  it.each([
    ['a card that pages', dayCards({ day_cards: { min_days_to_show: 3 } }, TOOLBAR)],
    ['one with lanes', dayCards({ ...LANES, day_cards: { min_days_to_show: 3 } }, TOOLBAR)],
  ])('draws the fewest days Day Cards has, for %s', async (_name, card) => {
    expect((await draw(card, 460, 'dashboard')).view).toBe('list');
    expect(await draw(card, 460, 'preview')).toEqual({ view: 'column', days: 3, scrolls: false });
  });

  it.each([
    ['a card that cannot page', dayCards()],
    ['one with lanes', dayCards(LANES)],
  ])('keeps every day, scrolling them, for %s', async (_name, card) => {
    expect((await draw(card, 420, 'dashboard')).view).toBe('list');
    expect(await draw(card, 420, 'preview')).toEqual({ view: 'column', days: 7, scrolls: true });
  });

  it('holds Grid the same way', async () => {
    const card = {
      entities: ['calendar.anna'],
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 7 },
    };
    expect((await draw(card, 420, 'dashboard')).view).toBe('list');
    expect(await draw(card, 420, 'preview')).toEqual({ view: 'grid', days: 7, scrolls: true });
  });

  it('draws a card with room as the dashboard does', async () => {
    for (const agenda of [{}, LANES]) {
      const card = dayCards(agenda, TOOLBAR);
      expect(await draw(card, 700, 'preview')).toEqual(await draw(card, 700, 'dashboard'));
    }
  });

  it('leaves a card on a dashboard being edited as it was', async () => {
    const card = dayCards({ day_cards: { min_days_to_show: 3 } }, TOOLBAR);
    expect(await draw(card, 420, 'dashboard being edited')).toEqual({
      view: 'column',
      days: 7,
      scrolls: false,
    });
  });
});
