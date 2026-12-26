/**
 * What the editor reads off its preview's card (backlog item 764): how many days Day Cards or Grid
 * draws of those asked for, counted on the card, which keeps its days a little past the width it would
 * first draw them at.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { readPreview } from '../src/rendering/editor/views/pick';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

let recorder: Recorder;

beforeEach(() => {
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

const ANNA = 'calendar.anna';

async function widen(card: Card, width: number): Promise<void> {
  Object.defineProperty(card, 'offsetWidth', { value: width, configurable: true });
  deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
}

async function mount(config: Record<string, unknown>, width: number): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    config_version: 8,
    profiles: [{ id: 'anna', calendars: [ANNA] }],
    days_to_show: 7,
    ...config,
  });
  card.hass = {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } } },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    connection: { subscribeMessage: () => Promise.reject({ code: 'unknown_command' }) },
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  document.body.appendChild(card);
  await settle([card]);
  await widen(card, width);
  return card;
}

describe('the days the preview draws', () => {
  it('are the ones on the card, kept past the width a card first opened there would shed one at', async () => {
    const card = await mount({ view: 'grid' }, 424);
    expect(readPreview(card)).toEqual({
      widthPx: 424,
      place: { layout: 'time_grid', mode: 'days' },
      days: { count: 3, total: 7 },
    });
    await widen(card, 390);
    expect(readPreview(card)).toMatchObject({ widthPx: 390, days: { count: 3, total: 7 } });
    expect(readPreview(await mount({ view: 'grid' }, 390))?.days?.count).toBe(2);
    expect(readPreview(await mount({ view: 'grid' }, 1280))?.days?.count).toBe(7);
  });

  it('count those a card scrolls sideways to, and not a day that is all Grid shows', async () => {
    const days = { min_day_width: 145, min_days_to_show: 4, min_days_fallback: 'cramp' };
    const cramped = await mount({ view: 'grid', time_grid: { days } }, 424);
    expect(readPreview(cramped)?.days).toEqual({ count: 4, total: 7 });
    const one = await mount({ view: 'grid', time_grid: { mode: 'day' } }, 424);
    expect(readPreview(one)?.days?.count).toBe(readPreview(one)?.days?.total);
  });

  it('are nothing of a card off the page, or not laid out', async () => {
    const card = await mount({ view: 'grid' }, 424);
    Object.defineProperty(card, 'offsetWidth', { value: 0, configurable: true });
    expect(readPreview(card)).toBeUndefined();
    Object.defineProperty(card, 'offsetWidth', { value: 424, configurable: true });
    card.remove();
    expect(readPreview(card)).toBeUndefined();
  });

  it('are read of Day Cards, and of nothing that leaves out days for being empty', async () => {
    const agenda = (own: Record<string, unknown>) => ({
      view: 'agenda',
      agenda: { mode: 'day_cards', day_cards: { min_days_to_show: 1, ...own } },
    });
    expect(readPreview(await mount(agenda({}), 424))).toMatchObject({
      place: { layout: 'agenda', mode: 'day_cards' },
      days: { count: 2, total: 7 },
    });
    expect(readPreview(await mount(agenda({ show_empty_days: false }), 424))?.days).toBeUndefined();
    expect(readPreview(await mount({ view: 'agenda' }, 424))?.days).toBeUndefined();
  });
});
