/**
 * A card too narrow for its layout, on a dashboard in edit mode (backlog item 968).
 *
 * It falls back to List there as it does live. Home Assistant marks such a card exactly as it marks
 * the preview in the card's dialog, which goes on showing the layout being edited, so the dashboard
 * around the card is what tells the two apart.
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
  deprecation: vi.fn(),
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
  requestUpdate(): void;
  readonly effectiveView: string;
  readonly updateComplete: Promise<boolean>;
}

type Where = 'dashboard' | 'dashboard being edited' | 'preview';

const COLUMNS = { entities: ['calendar.anna'], view: 'column', days_to_show: 7 };
const GRID = { ...COLUMNS, view: 'grid', time_grid: { min_days_to_show: 7 } };

async function mount(config: Record<string, unknown>, widthPx: number, where: Where) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  vi.spyOn(card, 'updateEvents').mockResolvedValue(undefined);
  card.setConfig(config);
  card.hass = {
    states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off' } },
    locale: { language: 'en' },
  };
  card.isInitialLoad = false;
  card.preview = card.editMode = where !== 'dashboard';
  const view = document.createElement('div');
  if (where !== 'preview') {
    Object.assign(view, { lovelace: { editMode: card.editMode, urlPath: null, config: {} } });
  }
  view.attachShadow({ mode: 'open' }).append(card);
  document.body.append(view);
  card._handleWidthMeasured(widthPx);
  await card.updateComplete;
  return card;
}

const drawn = async (...at: Parameters<typeof mount>) => {
  const card = await mount(...at);
  const days = card.shadowRoot!.querySelectorAll('.day-column, .grid-day-header').length;
  return { view: card.effectiveView, days };
};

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

describe('a card too narrow for its layout', () => {
  it.each([
    ['Columns', 'column', COLUMNS],
    ['Grid', 'grid', GRID],
  ])('falls back on a dashboard being edited as it does live: %s', async (_name, view, card) => {
    const live = await drawn(card, 420, 'dashboard');
    expect(live.view).toBe('list');
    expect(await drawn(card, 420, 'dashboard being edited')).toEqual(live);
    // With room for the days, both draw them.
    const wide = await drawn(card, 1400, 'dashboard');
    expect(wide).toEqual({ view, days: 7 });
    expect(await drawn(card, 1400, 'dashboard being edited')).toEqual(wide);
    // The editor's preview goes on showing the layout being edited.
    expect((await drawn(card, 420, 'preview')).view).toBe(view);
  });

  it('draws as the preview does where what is around it cannot be read', async () => {
    const around = document.createElement('div');
    Object.defineProperty(around, 'lovelace', {
      get() {
        throw new Error('not for you');
      },
    });
    const card = await mount(COLUMNS, 420, 'preview');
    around.append((card.getRootNode() as ShadowRoot).host);
    document.body.append(around);
    card.requestUpdate();
    await card.updateComplete;
    expect(card.effectiveView).toBe('column');
    expect(card.shadowRoot!.querySelectorAll('.day-column')).toHaveLength(7);
  });

  it('draws the layout written while it is edited, whatever was picked, falling back for it', async () => {
    const toolbar = { show: true, view_switcher: true };
    const card = await mount({ ...GRID, toolbar }, 420, 'dashboard');
    card
      .shadowRoot!.querySelector<HTMLButtonElement>('.view-switcher-segment[data-view="month"]')!
      .click();
    await card.updateComplete;
    expect(card.effectiveView).toBe('month');
    for (const [widthPx, view] of [
      [420, 'list'],
      [1400, 'grid'],
    ] as const) {
      card.preview = card.editMode = true;
      card._handleWidthMeasured(widthPx);
      await card.updateComplete;
      expect(card.effectiveView).toBe(view);
    }
    card.preview = card.editMode = false;
    await card.updateComplete;
    expect(card.effectiveView).toBe('month');
  });
});
