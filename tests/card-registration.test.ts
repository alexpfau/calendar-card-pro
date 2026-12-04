/**
 * The card's entry in `window.customCards`, the registration Home Assistant reads for its card
 * picker and card editor.
 *
 * `documentationURL` is the help icon in the header of Home Assistant's card editor dialog, so
 * it is opened by someone in the middle of configuring the card. It pointed at the GitHub
 * repository until v5.1, several clicks from any page about an option.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { getEntitySuggestion, getStubConfig } from '../src/config/config';
import '../src/calendar-card-pro';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The hostname the documentation site is served on, read from the Worker that serves it.
 * Compared against rather than restated, so the help icon cannot keep a domain the site left.
 */
function docsHostname(): string {
  const wrangler = readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8');
  const patterns = [...wrangler.matchAll(/"pattern":\s*"([^"]+)"/g)].map((match) => match[1]);
  expect(patterns, 'wrangler.jsonc should route exactly one custom domain').toHaveLength(1);
  return patterns[0];
}

describe('the window.customCards entry', () => {
  const entry = window.customCards.find((card) => card.type === 'calendar-card-pro-dev');

  it('is registered once', () => {
    expect(window.customCards.filter((card) => card.type === 'calendar-card-pro-dev')).toHaveLength(
      1,
    );
  });

  it("opens the documentation site's home from Home Assistant's help icon", () => {
    const url = new URL(entry?.documentationURL ?? '');
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe(docsHostname());
    expect(url.pathname).toBe('/');
  });

  it('offers the card for calendar entities through getEntitySuggestion', () => {
    expect(entry?.getEntitySuggestion).toBe(getEntitySuggestion);
  });
});

describe('the By card stub', () => {
  it('prefers the nearest current or upcoming event over empty, ended, or unavailable calendars', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T11:00:00Z'));
    try {
      const event = (start: string, end: string, state = 'off') => ({
        state,
        attributes: { start_time: `2026-12-04 ${start}:00`, end_time: `2026-12-04 ${end}:00` },
      });
      const states = {
        'calendar.empty': { state: 'off', attributes: {} },
        'calendar.ended': event('10:00', '11:30'),
        'calendar.unavailable': event('11:00', '13:00', 'unavailable'),
        'calendar.later': event('18:00', '19:00'),
        'calendar.soon': event('12:30', '13:30'),
      };
      const hass = { config: { time_zone: 'Europe/Berlin' }, states };
      expect(getStubConfig(hass).entities).toEqual(['calendar.soon']);
      expect(
        getStubConfig({
          ...hass,
          states: { ...states, 'calendar.now': event('11:45', '12:30', 'on') },
        }).entities,
      ).toEqual(['calendar.now']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to an available calendar, or gives a setup hint if there is none', () => {
    const unavailable = { state: 'unavailable' };
    expect(
      getStubConfig({
        states: { 'calendar.offline': unavailable, 'calendar.anna': { state: 'off' } },
      }).entities,
    ).toEqual(['calendar.anna']);
    expect(
      getStubConfig({
        states: { 'calendar.offline': unavailable, 'light.kitchen': { state: 'on' } },
      }),
    ).toMatchObject({
      entities: [],
      _description: expect.stringContaining('Add a calendar integration'),
    });
  });

  it('compares in the browser zone when it does not recognize the Home Assistant zone', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T11:00:00Z'));
    try {
      const stub = getStubConfig({
        config: { time_zone: 'Bogus/Zone' },
        states: {
          'calendar.empty': { state: 'off' },
          'calendar.anna': {
            state: 'off',
            attributes: { start_time: '2026-12-04 11:15:00', end_time: '2026-12-04 12:00:00' },
          },
        },
      });
      expect(stub.entities).toEqual(['calendar.anna']);
    } finally {
      vi.useRealTimers();
    }
  });
});
