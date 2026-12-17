/**
 * A profile written `color: home-assistant` (backlog item 821): its avatar's disc takes Home
 * Assistant's color for the profile's first calendar, as its chip does, rather than the card's
 * accent; and the to-do roster, which remembers its avatars, draws it again once that color is read.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { profileAvatar } from '../src/rendering/avatar';
import * as EntityColors from '../src/utils/entity-colors';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

/** Anna's calendar, which Home Assistant colors teal. */
const REGISTRY = [{ entity_id: 'calendar.anna', options: { calendar: { color: 'teal' } } }];

/** Teal as the registry's token resolves to CSS (`entity-colors.ts` › `resolveRegistryColor`). */
const TEAL = 'var(--teal-color)';

/** The card's accent, which the avatar drew before the registry was read. */
const ACCENT = '#123456';

/**
 * A Home Assistant whose registry gives Anna's calendar teal, once asked.
 *
 * @returns The `hass`
 */
function registryHass(): Types.Hass {
  return {
    language: 'en',
    locale: { language: 'en' },
    config: { time_zone: 'UTC' },
    user: { id: 'u1', is_admin: true },
    states: { 'calendar.anna': { entity_id: 'calendar.anna', attributes: {} } },
    entities: {},
    devices: {},
    areas: {},
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
      sendMessagePromise: () => new Promise(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: (message: { type?: string }) =>
      message.type === 'config/entity_registry/list'
        ? Promise.resolve(structuredClone(REGISTRY))
        : new Promise(() => {}),
    callApi: () => Promise.resolve([]),
    callService: () => Promise.resolve({}),
    localize: () => '',
  } as unknown as Types.Hass;
}

/** Lets the registry's read and anything waiting on it settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  EntityColors.resetEntityColors();
  EventUtils.clearPageStore();
});

afterEach(() => {
  document.body.replaceChildren();
  EntityColors.resetEntityColors();
});

describe('a profile’s home-assistant color', () => {
  const profile = {
    id: 'anna',
    name: 'Anna',
    color: 'home-assistant',
    calendars: ['calendar.anna'],
    lists: [],
  } as unknown as Types.Profile;
  const config = {
    accent_color: ACCENT,
    _profiles: { profiles: [profile], lists: {}, firstSource: { anna: 'calendar.anna' } },
  } as unknown as Types.Config;

  it('reaches the avatar’s disc once the registry is read, the card’s accent until then', async () => {
    const hass = registryHass();
    expect(profileAvatar(profile, config, hass, 'en', 'Anna')?.color).toBe(ACCENT);
    EntityColors.ensureEntityColors(hass, () => {});
    await settle();
    expect(profileAvatar(profile, config, hass, 'en', 'Anna')?.color).toBe(TEAL);
  });

  it('asks for the registry where only the profile follows it, each calendar setting its own', () => {
    expect(
      EntityColors.usesEntityColor({
        entities: [{ entity: 'calendar.anna', accent_color: '#e91e63' }],
        _profiles: config._profiles,
      } as unknown as Types.Config),
    ).toBe(true);
    expect(
      EntityColors.usesEntityColor({
        entities: [{ entity: 'calendar.anna', accent_color: '#e91e63' }],
        _profiles: { profiles: [{ ...profile, color: '#e91e63' }], lists: {}, firstSource: {} },
      } as unknown as Types.Config),
    ).toBe(false);
  });

  it('draws the to-do roster’s avatar again once the registry is read', async () => {
    const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
      setConfig(config: Record<string, unknown>): void;
      hass?: Types.Hass;
      updateComplete: Promise<unknown>;
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      config_version: 7,
      accent_color: ACCENT,
      profiles: [
        { id: 'anna', name: 'Anna', color: 'home-assistant', calendars: ['calendar.anna'] },
        { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
      ],
    });
    const roster = () =>
      (
        card as unknown as {
          _todoRoster(): { people: ReadonlyArray<{ avatar?: { color?: string } }> };
        }
      )._todoRoster().people[0].avatar?.color;
    card.hass = registryHass();
    expect(roster()).toBe(ACCENT);
    document.body.appendChild(card);
    await card.updateComplete;
    await settle();
    expect(EntityColors.entityColors().get('calendar.anna')).toBe(TEAL);
    expect(roster()).toBe(TEAL);
  });
});
