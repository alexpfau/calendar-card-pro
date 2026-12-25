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

import { CURRENT_CONFIG_VERSION, PICKER_CALENDAR_KEY, getStubConfig } from '../src/config/config';
import '../src/calendar-card-pro';
import { entitySuggestion } from '../src/translations/starter-names';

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
    expect(entry?.getEntitySuggestion).toBe(entitySuggestion);
  });
});

describe('the By card stub', () => {
  it('takes at most three calendars in event order, within the home’s three local days', () => {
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
        'calendar.latest': event('20:00', '21:00'),
        'calendar.outside': {
          state: 'off',
          attributes: { start_time: '2026-12-07 00:00:00', end_time: '2026-12-07 01:00:00' },
        },
      };
      const hass = { config: { time_zone: 'Europe/Berlin' }, states };
      expect(getStubConfig(hass)).toEqual({
        type: 'custom:calendar-card-pro-dev',
        config_version: CURRENT_CONFIG_VERSION,
        // Each calendar under a profile of its own, in the profile shape (backlog item 821), the
        // color on the profile, where a card of profiles writes it (backlog item 895).
        profiles: [
          { color: '#1e88e5', calendars: ['calendar.soon'] },
          { color: '#f4511e', calendars: ['calendar.later'] },
          { color: '#0b8f6a', calendars: ['calendar.latest'] },
        ],
        days_to_show: 3,
        toolbar: { show: true, refresh: false },
        // A new card's list uses the width it has (backlog item 768).
        agenda: { list: { columns: 'auto' } },
        event_gap: '3px',
        event_spacing: '3px',
        event_background_opacity: 12,
        vertical_line_width: '3px',
        show_location: false,
        day_font_size: '24px',
        [PICKER_CALENDAR_KEY]: ['calendar.soon', 'calendar.later', 'calendar.latest'],
      });
      expect(
        getStubConfig({
          ...hass,
          states: { ...states, 'calendar.now': event('11:45', '12:30', 'on') },
        })[PICKER_CALENDAR_KEY],
      ).toEqual(['calendar.now', 'calendar.soon', 'calendar.later']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to an available calendar, then to the home’s lists, else to a card of none', () => {
    const unavailable = { state: 'unavailable' };
    expect(
      getStubConfig({
        states: { 'calendar.offline': unavailable, 'calendar.anna': { state: 'off' } },
      }).profiles,
    ).toEqual([{ color: '#1e88e5', calendars: ['calendar.anna'] }]);
    const none = {
      type: 'custom:calendar-card-pro-dev',
      config_version: CURRENT_CONFIG_VERSION,
      days_to_show: 3,
      profiles: [],
    };
    // Nothing reads a description written into the card, so none is saved with it (backlog 895).
    expect(
      getStubConfig({
        states: { 'calendar.offline': unavailable, 'light.kitchen': { state: 'on' } },
      }),
    ).toEqual(none);
    // A home of lists alone previews up to three of them, those with to-dos first, each a profile.
    const lists = {
      'calendar.offline': unavailable,
      'todo.empty': { state: '0' },
      'todo.chores': { state: '2' },
      'todo.shopping': { state: '5' },
      'todo.books': { state: '1' },
      'todo.broken': { state: 'unavailable' },
    };
    expect(getStubConfig({ states: lists })).toEqual({
      ...none,
      profiles: [
        { todo_lists: ['todo.books'] },
        { todo_lists: ['todo.chores'] },
        { todo_lists: ['todo.shopping'] },
      ],
    });
    // Nothing records a picker calendar on it, so Quick Setup, which needs one, never claims it.
    expect(getStubConfig({ states: lists })).not.toHaveProperty(PICKER_CALENDAR_KEY);
  });

  it('does not fill unused slots with ended events or ones starting outside the window', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T23:30:00Z'));
    try {
      const event = (start_time: string, end_time: string) => ({
        state: 'off',
        attributes: { start_time, end_time },
      });
      expect(
        getStubConfig({
          config: { time_zone: 'Europe/Berlin' },
          states: {
            'calendar.empty': { state: 'off' },
            'calendar.ended': event('2026-12-04 23:00:00', '2026-12-05 00:30:00'),
            'calendar.inside': event('2026-12-07 23:45:00', '2026-12-08 01:00:00'),
            'calendar.outside': event('2026-12-08 00:00:00', '2026-12-08 01:00:00'),
          },
        })[PICKER_CALENDAR_KEY],
      ).toEqual(['calendar.inside']);
    } finally {
      vi.useRealTimers();
    }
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
      expect(stub[PICKER_CALENDAR_KEY]).toEqual(['calendar.anna']);
    } finally {
      vi.useRealTimers();
    }
  });
});
