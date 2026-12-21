import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { templateConnection } from './helpers/template-connection';
import { memoryStorage } from './memory-storage';
import { DEFAULT_CONFIG } from '../src/config/config';
import type * as Types from '../src/config/types';
import {
  TEMPLATABLE_ENTITY_OPTIONS,
  TemplateValues,
  collect,
  valueOf,
} from '../src/utils/template-values';
import '../src/calendar-card-pro';

const ACCENT = '{{ states("sensor.bin_color") }}';
const ICON = "{% if is_state('binary_sensor.bin_day', 'on') %}red{% else %}gray{% endif %}";
const FALLBACK = '#123456';

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Partial<Types.Hass>;
  updateComplete: Promise<boolean>;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date('2026-06-17T08:00:00Z'));
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function settle(card: Card): Promise<void> {
  for (let round = 0; round < 4; round++) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(
  view: Types.EffectiveView,
  net: ReturnType<typeof templateConnection>,
  callApi = vi.fn(async () => [
    {
      summary: 'Bin pickup',
      start: { dateTime: '2026-06-17T09:00:00Z' },
      end: { dateTime: '2026-06-17T10:00:00Z' },
    },
  ]),
  onProfile = false,
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    view,
    title: ACCENT,
    days_to_show: view === 'month' ? 42 : 3,
    accent_color: FALLBACK,
    // The calendar's own icon label beside no avatar, as a profile writes it: an older card's
    // lone icon label would become the profile's avatar instead (backlog item 845).
    config_version: 7,
    profiles: [
      {
        id: 'bins',
        ...(onProfile && { color: ACCENT }),
        calendars: [
          {
            entity: 'calendar.bins',
            label: 'mdi:delete',
            ...(!onProfile && { color: ACCENT }),
            label_icon_color: ICON,
            show_avatar: false,
          },
        ],
      },
    ],
  });
  card.hass = {
    states: {},
    locale: { language: 'en' },
    connection: net.connection,
    callApi,
  };
  document.body.append(card);
  await settle(card);
  return card;
}

/** Read the drawn event's own accent and the icon's explicit ink. */
function drawn(card: Card): { accent: string; icon: string | null } {
  const root = card.shadowRoot!;
  const icon = root.querySelector('.label-icon');
  if (!icon) throw new Error('The calendar did not draw the event’s icon');
  const row = icon.closest<HTMLElement>('[style*="--calendar-card-event-accent-bar-color"]');
  if (!row) throw new Error('The calendar did not draw the event’s accent');
  return {
    accent: row.style.getPropertyValue('--calendar-card-event-accent-bar-color').trim(),
    icon: icon.getAttribute('style'),
  };
}

describe('shared color template values', () => {
  it('collects an overlay’s inherited templates even with no calendar entries', () => {
    const config = { ...DEFAULT_CONFIG, entities: [] };
    const lists = [
      {
        entity: 'todo.chores',
        show_in_calendar: false,
        linked: { entity: 'calendar.bins', accent_color: ACCENT },
      },
    ];
    expect(collect(config, lists)).toEqual(new Set([ACCENT]));
  });

  it('only collects the two designated per-calendar color options', () => {
    expect(TEMPLATABLE_ENTITY_OPTIONS).toEqual(['accent_color', 'label_icon_color']);
  });

  it('starts fresh on reconnect, rejects old pushes, and releases only the live socket', async () => {
    const net = templateConnection();
    const hass = { connection: net.connection } as Types.Hass;
    const changed = vi.fn();
    const first = new TemplateValues(changed);
    const second = new TemplateValues(vi.fn());
    const wanted = new Set([ACCENT]);
    first.sync(hass, wanted);
    second.sync(hass, wanted);
    expect(net.requests).toHaveLength(1);
    const old = net.requests[0];
    expect(old.options).toEqual({ resubscribe: false });
    old.push({ error: 'Could not render', level: 'ERROR' });
    expect(valueOf(ACCENT, hass)).toMatchObject({ error: 'Could not render' });
    old.push({ result: 'blue' });
    old.push({ result: 'blue' });
    expect(changed).toHaveBeenCalledTimes(2);
    expect(valueOf(ACCENT, hass)?.value).toBe('blue');

    net.reconnect();
    expect(net.requests).toHaveLength(2);
    const live = net.requests[1];
    old.push({ result: 'pink' });
    expect(valueOf(ACCENT, hass)?.value).toBe('blue');
    live.push({ result: 'red' });
    first.stop();
    await Promise.resolve();
    expect(live.close).not.toHaveBeenCalled();
    expect(valueOf(ACCENT, hass)?.value).toBe('red');
    second.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(valueOf(ACCENT, hass)).toBeUndefined();
    expect(old.close).not.toHaveBeenCalled();
    expect(live.close).toHaveBeenCalledOnce();
  });

  it('shares each distinct string across cards and between the title and accent', async () => {
    const net = templateConnection();
    const first = await mount('list', net);
    const second = await mount('list', net);
    expect(net.requests.map((request) => request.template)).toEqual([ACCENT, ICON]);
    net.requests[0].push({ result: 'red' });
    await settle(first);
    await settle(second);
    expect(first.shadowRoot?.textContent).toContain('red');
    expect(drawn(second).accent).toBe('red');
    first.remove();
    await settle(second);
    expect(net.requests[0].close).not.toHaveBeenCalled();
    second.remove();
    await vi.advanceTimersByTimeAsync(0);
    for (const request of net.requests) expect(request.close).toHaveBeenCalledOnce();
  });

  it('does not share results across connections', () => {
    const first = { connection: templateConnection().connection } as Types.Hass;
    const net = templateConnection();
    const second = { connection: net.connection } as Types.Hass;
    const owners = [new TemplateValues(vi.fn()), new TemplateValues(vi.fn())];
    const wanted = new Set([ACCENT]);
    owners[0].sync(first, wanted);
    owners[1].sync(second, wanted);
    expect(net.requests).toHaveLength(1);
    net.requests[0].push({ result: 'purple' });
    expect(valueOf(ACCENT, first)?.value).toBeUndefined();
    expect(valueOf(ACCENT, second)?.value).toBe('purple');
    for (const owner of owners) owner.stop();
  });

  it('repaints a profile’s templated color on its calendar without fetching', async () => {
    const net = templateConnection();
    const callApi = vi.fn(async () => [
      {
        summary: 'Bin pickup',
        start: { dateTime: '2026-06-17T09:00:00Z' },
        end: { dateTime: '2026-06-17T10:00:00Z' },
      },
    ]);
    const card = await mount('list', net, callApi, true);
    expect(drawn(card).accent).toBe(FALLBACK);
    expect(net.requests.map((request) => request.template)).toContain(ACCENT);
    callApi.mockClear();

    for (const request of net.requests.filter((each) => each.template === ACCENT)) {
      request.push({ result: 'red' });
    }
    await settle(card);
    expect(drawn(card).accent).toBe('red');
    expect(callApi).not.toHaveBeenCalled();
  });

  it.each(['list', 'column', 'grid', 'month'] as const)(
    'repaints both colors in %s without fetching',
    async (view) => {
      const net = templateConnection();
      const callApi = vi.fn(async () => [
        {
          summary: 'Bin pickup',
          start: { dateTime: '2026-06-17T09:00:00Z' },
          end: { dateTime: '2026-06-17T10:00:00Z' },
        },
      ]);
      const card = await mount(view, net, callApi);
      expect(drawn(card)).toEqual({ accent: FALLBACK, icon: null });
      expect(card.shadowRoot?.innerHTML).not.toContain('sensor.bin_color');
      expect(callApi).toHaveBeenCalled();
      callApi.mockClear();

      net.requests[0].push({ result: 'red' });
      net.requests[1].push({ result: 'purple' });
      await settle(card);
      expect(drawn(card)).toEqual({ accent: 'red', icon: 'color: purple;' });

      net.requests[0].push({ error: 'Unavailable', level: 'ERROR' });
      net.requests[1].push({ error: 'Unavailable', level: 'ERROR' });
      await settle(card);
      expect(drawn(card)).toEqual({ accent: 'red', icon: 'color: purple;' });

      vi.stubGlobal('CSS', {
        ...globalThis.CSS,
        supports: (property: string, value: string) =>
          property !== 'color' || value !== 'not a color',
      });
      net.requests[0].push({ result: 'not a color' });
      net.requests[1].push({ result: 'accent' });
      await settle(card);
      expect(drawn(card)).toEqual({ accent: FALLBACK, icon: null });
      net.requests[0].push({ result: 'home-assistant' });
      net.requests[1].push({ result: 'accent' });
      await settle(card);
      expect(drawn(card)).toEqual({ accent: FALLBACK, icon: null });
      expect(callApi).not.toHaveBeenCalled();
    },
  );
});
