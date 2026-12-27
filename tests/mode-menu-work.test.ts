/**
 * What a card with the mode menu works out while nothing about it changes: every row of the menu asks
 * what its mode would draw, and each answer is worked out once (`ModesController`). Before, a redraw
 * worked out two or three for a grid and three for a month, and eleven for a card opening on a day.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { shownConfig } from '../src/config/v8/shown';

vi.mock('../src/config/v8/shown', async (original) => {
  const shown = await original<typeof import('../src/config/v8/shown')>();
  return { ...shown, shownConfig: vi.fn(shown.shownConfig) };
});

beforeEach(startDays);
afterEach(stopDays);

const toolbar = { show: true, view_switcher: true };
/** Two people, so lanes could be drawn. */
const entities = [
  { entity: 'calendar.anna', lane: 'Anna' },
  { entity: 'calendar.ben', lane: 'Ben' },
];
const opensOnADay = { config_version: 8, view: 'time_grid', time_grid: { mode: 'day' } };

describe('the mode menu', () => {
  it.each([
    ['grid', {}],
    ['grid', { entities }],
    ['grid', { ...opensOnADay }],
    ['month', {}],
    ['list', {}],
    ['column', {}],
  ])('works no configuration out again for a %s drawn again, with %j', async (view, more) => {
    const card = await cardWithDays({ view, toolbar, ...more }, 1000);
    expect(card.root.querySelector('.mode-button')).not.toBeNull();
    const asked = vi.mocked(shownConfig);
    expect(asked).toHaveBeenCalled();
    asked.mockClear();
    card.element.requestUpdate();
    await card.settle();
    expect(asked).not.toHaveBeenCalled();
  });

  it('does once the card is another', async () => {
    const card = await cardWithDays({ view: 'month', toolbar }, 1000);
    vi.mocked(shownConfig).mockClear();
    card.element.setConfig({ ...card.config, view: 'month', toolbar, month: { start: 'week' } });
    await card.settle();
    expect(shownConfig).toHaveBeenCalled();
    expect(card.root.querySelector('.month-container')).not.toBeNull();
  });
});
