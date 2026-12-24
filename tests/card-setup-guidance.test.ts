/**
 * A card holding no calendar and no to-do list yet says what to do (backlog item 896): a plain
 * paragraph of setup guidance, not the error a card shows when Home Assistant is missing. Every
 * other state keeps what it drew: a calendar Home Assistant does not have is named as one that
 * could not load, a calendar with no events draws its empty days, and a card of lists draws them.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import { getStubConfig } from '../src/config/config';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { getTranslations } from '../src/translations/localize';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  preview: boolean;
  readonly updateComplete: Promise<boolean>;
}

/** A Home Assistant with one empty calendar, Anna's, and nothing else. */
function homeAssistant(language = 'en'): Types.Hass {
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { friendly_name: 'Anna' },
      },
    },
    locale: { language, first_weekday: 'monday', time_format: '24' },
    language,
    config: { time_zone: 'Europe/Berlin' },
    connection: {
      connected: true,
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => undefined),
      addEventListener: () => undefined,
    },
    callApi: (_method: string, path: string) =>
      path.startsWith('calendars/calendar.anna?')
        ? Promise.resolve([])
        : Promise.reject(new Error('Not Found')),
    callService: () => Promise.resolve(),
    callWS: () => Promise.reject({ code: 'unknown_command' }),
  } as unknown as Types.Hass;
}

async function mount(
  config: Record<string, unknown>,
  { language, hass, preview }: { language?: string; hass?: Types.Hass; preview?: boolean } = {},
): Promise<ShadowRoot> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (preview) card.preview = true;
  card.setConfig({ type: 'custom:calendar-card-pro-dev', days_to_show: 1, ...config });
  card.hass = hass ?? homeAssistant(language);
  document.body.appendChild(card);
  await vi.advanceTimersByTimeAsync(5000);
  await card.updateComplete;
  return card.shadowRoot!;
}

const text = (root: ParentNode, selector: string): string | undefined =>
  root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

beforeEach(() => {
  EventUtils.clearPageStore();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a card with no calendar and no list', () => {
  const guidance = getTranslations('en').setup;

  it.each<[string, Record<string, unknown>]>([
    ['no profiles at all', {}],
    ['an empty profile list', { profiles: [] }],
    ['a profile holding nothing', { profiles: [{ name: 'Anna' }] }],
    ['an empty calendar list', { entities: [] }],
  ])('says what to do with %s', async (_name, config) => {
    const root = await mount(config);
    const setup = root.querySelector('.setup')!;
    expect(setup.tagName).toBe('P');
    expect(text(root, '.setup')).toBe(guidance);
    // Guidance, not an alert: nothing is announced or focused, and nothing reads as an error.
    expect(setup.getAttribute('role')).toBeNull();
    expect(root.querySelector('[role="alert"], .error, .fetch-error')).toBeNull();
    expect(root.activeElement).toBeNull();
  });

  it('is drawn in the primary text color, never the error color', () => {
    // A theme's secondary text can fall below 4.5:1 on a translucent card, and the guidance is all
    // the card says.
    const rules = declarations(cardStyles.cssText).filter(
      (declaration) => declaration.selectors.includes('.setup') && declaration.at.length === 0,
    );
    expect(Object.fromEntries(rules.map(({ property, value }) => [property, value]))).toEqual({
      margin: '0',
      padding: '16px',
      'text-align': 'center',
      color: 'var(--primary-text-color)',
    });
  });

  it('says it in the card picker’s preview, in a home with no calendar and no list', async () => {
    const hass = { ...homeAssistant(), states: {} } as Types.Hass;
    const root = await mount(getStubConfig(hass), { hass, preview: true });
    expect(text(root, '.setup')).toBe(guidance);
    expect(root.querySelector('.error')).toBeNull();
  });

  it('says it in the card’s language', async () => {
    const root = await mount({ profiles: [] }, { language: 'de' });
    expect(text(root, '.setup')).toBe(getTranslations('de').setup);
    expect(getTranslations('de').setup).not.toBe(guidance);
  });
});

describe('the states beside it', () => {
  it('keeps the error for a card without Home Assistant', async () => {
    const root = await mount({ profiles: [] });
    const card = root.host as CardUnderTest;
    (card as unknown as { hass: Types.Hass | undefined }).hass = undefined;
    await card.updateComplete;
    expect(text(root, '.error')).toBe(getTranslations('en').error);
    expect(root.querySelector('.setup')).toBeNull();
  });

  it('names a calendar Home Assistant does not have', async () => {
    const root = await mount({ profiles: [{ calendars: ['calendar.nope'] }] });
    expect(text(root, '.fetch-error-text')).toBe(
      `${getTranslations('en').loadFailed} calendar.nope`,
    );
    expect(root.querySelector('.setup')).toBeNull();
  });

  it('draws a calendar with no events as empty days', async () => {
    const root = await mount({ profiles: [{ calendars: ['calendar.anna'] }] });
    expect(text(root, 'ha-card')).toContain(getTranslations('en').noEvents);
    expect(root.querySelector('.setup, .error, .fetch-error')).toBeNull();
  });

  it('draws a card of lists alone, the card picker’s preview in a home of lists included', async () => {
    const fake = fakeTodoHass({ lists: { 'todo.chores': '1' } });
    const hass = {
      ...fake.hass,
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      config: { ...fake.hass.config, time_zone: 'Europe/Berlin' },
    } as Types.Hass;
    const starter = getStubConfig(hass);
    expect(starter.profiles).toHaveLength(1);
    const recorder = new Recorder();
    recorder.install();
    onTestFinished(() => recorder.uninstall());
    for (const [config, preview] of [
      [{ profiles: [{ todo_lists: ['todo.chores'] }] }, false],
      [starter, true],
    ] as const) {
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      card.preview = preview;
      card.setConfig({ type: 'custom:calendar-card-pro-dev', ...config });
      card.hass = hass;
      document.body.appendChild(card);
      await settle([card]);
      await Promise.allSettled(
        vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
      );
      await settle([card]);
      deliverWidth(card, 600);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      const root = card.shadowRoot!;
      fake.push('todo.chores', [pushed('a', 'Water the plants')]);
      await settle([card]);
      expect(text(root, 'ha-card')).toContain('Water the plants');
      expect(root.querySelector('.setup, .error')).toBeNull();
      document.body.replaceChildren();
    }
  });
});
