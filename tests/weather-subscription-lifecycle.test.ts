/**
 * The weather forecast subscription lifecycle — debounce, generation ticket and teardown.
 *
 * A mutation sweep over `_scheduleWeatherSetup()`, `_setupWeatherSubscriptions()` and
 * `_cleanupWeatherSubscriptions()` broke 15 of 15 behaviors with the entire suite green.
 * The reason nothing caught them is that every existing weather test builds a `hass`
 * without a `connection`, and `subscribeToWeatherForecast()` returns early when there is
 * no connection. So the subscribe path — and everything downstream of it — never ran.
 *
 * These tests supply a real fake `connection.subscribeMessage` instead of mocking the
 * weather module, so the production subscribe helper executes for real and the
 * subscriptions, their unsubscribe callbacks and their emitted forecasts are all
 * observable. A gate promise lets a subscription be held open mid-await, which is the
 * only way to reach the two staleness guards.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as Logger from '../src/utils/logger';
import { NOT_LOADED_RETRIES } from '../src/utils/weather';

interface SubRecord {
  forecastType: string;
  entityId: string;
  emit: (forecast: Array<Record<string, unknown>>) => void;
  unsubscribed: number;
  onUnsubscribe?: () => void | Promise<void>;
}

interface CardElement extends HTMLElement {
  hass: Types.Hass;
  isInitialLoad: boolean;
  weatherForecasts: Types.WeatherForecasts;
  updateComplete: Promise<boolean>;
  setConfig(config: Types.Config): void;
  _scheduleWeatherSetup(): void;
  _weatherUnsubscribers: Array<() => void>;
  _cleanupWeatherSubscriptions(): void;
}

/** Resolve pending microtasks *and* the macrotask queue, so `queueMicrotask` has run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A fake Home Assistant websocket connection that records every forecast subscription.
 *
 * `gate` holds `subscribeMessage` open so a second setup can start while the first is
 * still awaiting — the interleaving the generation ticket exists to survive.
 */
function makeConnection() {
  const subs: SubRecord[] = [];
  const ready = new Set<() => void>();
  let gate: Promise<void> | null = null;
  let openGate: (() => void) | null = null;
  let refusals = 0;
  let refusal = 'invalid_entity_id';
  /** Every forecast subscription asked for, refused ones included. */
  let asked = 0;

  return {
    subs,
    /**
     * Home Assistant refuses the next forecast subscriptions: by default as for an entity it has
     * not loaded, as just after a restart.
     */
    refuse(count: number, code = 'invalid_entity_id') {
      refusals = count;
      refusal = code;
    },
    asked: () => asked,
    /** The connection came back: Home Assistant's library fires `ready`. */
    fireReady() {
      for (const listener of ready) listener();
    },
    hold() {
      gate = new Promise<void>((resolve) => {
        openGate = resolve;
      });
    },
    release() {
      openGate?.();
      gate = null;
      openGate = null;
    },
    connection: {
      connected: true,
      addEventListener(type: string, listener: () => void) {
        if (type === 'ready') ready.add(listener);
      },
      async subscribeMessage(
        callback: (message: { forecast: Array<Record<string, unknown>> }) => void,
        payload: { type: string; forecast_type: string; entity_id: string },
      ) {
        // Calendar subscriptions answered as Home Assistant before 2026.5 does.
        if (payload.type === 'calendar/event/subscribe') throw { code: 'unknown_command' };
        if (gate) await gate;
        asked += 1;
        if (refusals > 0) {
          refusals -= 1;
          throw { code: refusal, message: 'Refused' };
        }
        const record: SubRecord = {
          forecastType: payload.forecast_type,
          entityId: payload.entity_id,
          emit: (forecast) => callback({ forecast }),
          unsubscribed: 0,
        };
        subs.push(record);
        return () => {
          record.unsubscribed += 1;
          return record.onUnsubscribe?.();
        };
      },
    },
  };
}

type Conn = ReturnType<typeof makeConnection>;

function makeHass(conn: Conn): Types.Hass {
  return {
    states: {},
    callService: () => {},
    locale: { language: 'en' },
    callApi: async () => [],
    connection: conn.connection,
  } as unknown as Types.Hass;
}

async function mount(
  weather: Record<string, unknown>,
  refusals = 0,
): Promise<{ card: CardElement; conn: Conn }> {
  const conn = makeConnection();
  conn.refuse(refusals);
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardElement;
  card.setConfig(buildConfig({ weather }) as Types.Config);
  card.hass = makeHass(conn);
  card.isInitialLoad = false;
  document.body.appendChild(card);
  await card.updateComplete;
  await flush();
  return { card, conn };
}

describe('weather subscriptions: setup debouncing', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('collapses several schedule calls in one microtask into a single setup', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    expect(conn.subs.length).toBe(1);

    card._scheduleWeatherSetup();
    card._scheduleWeatherSetup();
    card._scheduleWeatherSetup();
    await flush();

    // One further setup, not three. Each setup tears the previous one down first, so an
    // undebounced burst would open — and immediately close — a subscription per call.
    expect(conn.subs.length).toBe(2);
  });

  it('accepts a further setup after the debounce window has closed', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });

    card._scheduleWeatherSetup();
    await flush();
    card._scheduleWeatherSetup();
    await flush();

    // The positive control for the debounce: the pending flag must be cleared when the
    // microtask runs, or the very first setup would latch it and block every later one.
    expect(conn.subs.length).toBe(3);
  });

  it('does not set up subscriptions for a card that has been removed', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    const before = conn.subs.length;

    card.remove();
    card._scheduleWeatherSetup();
    await flush();

    expect(conn.subs.length).toBe(before);
  });
});

describe('weather subscriptions: registry and teardown', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('registers each subscription so it can be torn down later', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'both' });

    // 'both' needs daily and hourly, so the loop runs twice and both must be registered.
    expect(conn.subs.map((s) => s.forecastType)).toEqual(['daily', 'hourly']);
    expect(card._weatherUnsubscribers.length).toBe(2);
  });

  it('tears the previous subscriptions down before opening new ones', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    const first = conn.subs[0];

    card._scheduleWeatherSetup();
    await flush();

    expect(first.unsubscribed).toBe(1);
    // Without the teardown the registry would accumulate one entry per setup, and the
    // old websocket subscription would keep streaming forever.
    expect(card._weatherUnsubscribers.length).toBe(1);
  });

  it('unsubscribes every registered subscription when the card is disconnected', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'both' });

    card.remove();

    expect(conn.subs.map((s) => s.unsubscribed)).toEqual([1, 1]);
  });

  it('subscribes again when a disconnected card is reconnected', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    const first = conn.subs[0];

    card.remove();
    expect(first.unsubscribed).toBe(1);
    expect(card._weatherUnsubscribers).toHaveLength(0);

    document.body.appendChild(card);
    await card.updateComplete;
    await flush();

    expect(conn.subs).toHaveLength(2);
    expect(conn.subs[1].unsubscribed).toBe(0);
    expect(card._weatherUnsubscribers).toHaveLength(1);
  });

  it('does not unsubscribe the same subscription twice', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });

    card._cleanupWeatherSubscriptions();
    card._cleanupWeatherSubscriptions();

    // The registry has to be emptied after a teardown; calling a Home Assistant
    // unsubscribe callback a second time is an error on the websocket connection.
    expect(conn.subs[0].unsubscribed).toBe(1);
    expect(card._weatherUnsubscribers.length).toBe(0);
  });

  it('opens no subscription at all when the position renders no forecast', async () => {
    const { conn } = await mount({ entity: 'weather.home', position: 'none' });

    // The negative control for the registry tests: proves a zero count is reachable and
    // that the counts above are produced by the configuration, not by the harness.
    expect(conn.subs.length).toBe(0);
  });
});

describe('weather subscriptions: staleness guards', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('discards a subscription that resolves after a newer setup has started', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    conn.subs.length = 0;

    conn.hold();
    card._scheduleWeatherSetup();
    await flush();
    // A second setup begins while the first is still awaiting its subscription.
    card._scheduleWeatherSetup();
    await flush();
    conn.release();
    await flush();
    await flush();

    // Both subscriptions were opened on the wire, but the superseded one must be
    // unsubscribed immediately and never registered — otherwise it streams forever.
    expect(conn.subs.length).toBe(2);
    expect(conn.subs[0].unsubscribed).toBe(1);
    expect(card._weatherUnsubscribers.length).toBe(1);
  });

  it('stops mid-loop when a newer setup has started', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'both' });
    conn.subs.length = 0;

    conn.hold();
    card._scheduleWeatherSetup();
    await flush();
    card._scheduleWeatherSetup();
    await flush();
    conn.release();
    await flush();
    await flush();

    // The superseded setup is abandoned after its first subscription resolves rather
    // than continuing to the second forecast type, so it opens 1 of its 2 subscriptions.
    expect(conn.subs.filter((s) => s.unsubscribed === 1).length).toBe(1);
    expect(card._weatherUnsubscribers.length).toBe(2);
  });

  it('keeps a subscription that resolves with no newer setup pending', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    conn.subs.length = 0;

    conn.hold();
    card._scheduleWeatherSetup();
    await flush();
    conn.release();
    await flush();

    // The positive control for both staleness tests: a slow subscription that is *not*
    // superseded must survive, or the guards would simply discard everything.
    expect(conn.subs.length).toBe(1);
    expect(conn.subs[0].unsubscribed).toBe(0);
    expect(card._weatherUnsubscribers.length).toBe(1);
  });
});

describe('weather subscriptions: forecast delivery', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('keeps both forecast types when each arrives separately', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'both' });
    const daily = conn.subs.find((s) => s.forecastType === 'daily');
    const hourly = conn.subs.find((s) => s.forecastType === 'hourly');

    daily?.emit([{ datetime: '2026-06-17T00:00:00.000Z', condition: 'sunny', temperature: 21 }]);
    await card.updateComplete;
    hourly?.emit([{ datetime: '2026-06-17T12:00:00.000Z', condition: 'rainy', temperature: 14 }]);
    await card.updateComplete;

    // The two subscriptions emit independently. Replacing the whole map rather than
    // merging into it would make whichever forecast arrives second erase the first, so
    // a card showing weather on both the day header and its events loses one of them.
    expect(Object.keys(card.weatherForecasts.daily ?? {}).length).toBeGreaterThan(0);
    expect(Object.keys(card.weatherForecasts.hourly ?? {}).length).toBeGreaterThan(0);
  });

  it('redraws the card when a forecast arrives', async () => {
    const { card, conn } = await mount({ entity: 'weather.home', position: 'date' });
    await card.updateComplete;

    // Count real render passes. Watching `updateComplete` resolve does not work here:
    // it is already settled at this point, so its callback would run whether or not the
    // forecast caused an update, and the assertion would pass vacuously.
    let renders = 0;
    const host = card as unknown as { render: () => unknown };
    const original = host.render.bind(card);
    host.render = () => {
      renders += 1;
      return original();
    };

    conn.subs[0].emit([
      { datetime: '2026-06-17T00:00:00.000Z', condition: 'sunny', temperature: 21 },
    ]);
    await card.updateComplete;
    await flush();

    // A forecast that arrives without a re-render sits in memory and never reaches the
    // screen until something unrelated happens to redraw the card. Two mechanisms carry
    // this — assigning a fresh object, which Lit sees as a change, and the explicit
    // `requestUpdate()` — so each masks the other and only breaking both stops the redraw.
    expect(renders).toBeGreaterThan(0);
  });
});

describe('weather subscriptions: across a reconnect', () => {
  const FORECAST = [{ datetime: '2026-06-17T00:00:00.000Z', condition: 'sunny', temperature: 21 }];
  const LATER = [{ datetime: '2026-06-17T00:00:00.000Z', condition: 'rainy', temperature: 9 }];

  beforeEach(() => {
    document.body.innerHTML = '';
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  async function mountLive() {
    const mounted = mount({ entity: 'weather.home', position: 'date' });
    await vi.advanceTimersByTimeAsync(10);
    const { card, conn } = await mounted;
    conn.subs[0].emit(FORECAST);
    await card.updateComplete;
    return { card, conn };
  }

  const condition = (card: CardElement) =>
    Object.values(card.weatherForecasts.daily ?? {})[0]?.condition;

  it('subscribes again when the subscription stays silent after the connection came back', async () => {
    // The library subscribes again by itself; after a restart before the weather entity has
    // loaded, Home Assistant refuses that, and the library drops it without a word.
    const { card, conn } = await mountLive();

    conn.fireReady();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(conn.subs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(conn.subs).toHaveLength(2);
    // The silent one keeps the id it had on the old connection; unsubscribing with it could
    // close some other subscription.
    expect(conn.subs[0].unsubscribed).toBe(0);
    conn.subs[1].emit(LATER);
    await card.updateComplete;
    expect(condition(card)).toBe('rainy');
  });

  it('does not subscribe twice when the library subscribed again by itself', async () => {
    const { conn } = await mountLive();

    conn.fireReady();
    conn.subs[0].emit(FORECAST);
    await vi.advanceTimersByTimeAsync(120_000);

    expect(conn.subs).toHaveLength(1);
  });

  it('drops and unsubscribes a silent subscription that pushes after it was replaced', async () => {
    const { card, conn } = await mountLive();
    conn.fireReady();
    await vi.advanceTimersByTimeAsync(30_000);
    conn.subs[1].emit(LATER);

    conn.subs[0].emit(FORECAST);
    await vi.advanceTimersByTimeAsync(10);
    await card.updateComplete;

    expect(condition(card)).toBe('rainy');
    expect(conn.subs[0].unsubscribed).toBe(1);
    expect(conn.subs[1].unsubscribed).toBe(0);
  });

  it('unsubscribes a replaced subscription again at every push', async () => {
    // A half-open socket can drop the unsubscribe, and the library then subscribes it again.
    const { conn } = await mountLive();
    conn.fireReady();
    await vi.advanceTimersByTimeAsync(30_000);
    conn.subs[1].emit(LATER);
    conn.subs[0].emit(FORECAST);
    await vi.advanceTimersByTimeAsync(10);
    expect(conn.subs[0].unsubscribed).toBe(1);

    conn.subs[0].emit(FORECAST);
    await vi.advanceTimersByTimeAsync(10);
    expect(conn.subs[0].unsubscribed).toBe(2);
    expect(conn.subs[1].unsubscribed).toBe(0);
  });

  it('coalesces late forecast pushes while unsubscribe is awaiting acknowledgment', async () => {
    const { card, conn } = await mountLive();
    const sub = conn.subs[0];
    let acknowledge!: () => void;
    const pending = new Promise<void>((resolve) => {
      acknowledge = resolve;
    });
    sub.onUnsubscribe = () => pending;

    try {
      card._cleanupWeatherSubscriptions();
      expect(sub.unsubscribed).toBe(1);
      sub.emit(LATER);
      sub.emit(LATER);
      sub.emit(LATER);
      await vi.advanceTimersByTimeAsync(10);

      expect(sub.unsubscribed).toBe(1);
      expect(condition(card)).toBe('sunny');
    } finally {
      acknowledge();
    }
  });

  it.each([
    ['not_found', false],
    ['unknown_error', true],
  ])(
    'handles an unsubscribe rejected with %s and retries on a later stale push',
    async (code, logged) => {
      const { card, conn } = await mountLive();
      const sub = conn.subs[0];
      const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
      const error = { code, message: 'Unsubscribe failed' };
      sub.onUnsubscribe = async () => {
        if (sub.unsubscribed === 1) throw error;
      };

      try {
        card._cleanupWeatherSubscriptions();
        await vi.advanceTimersByTimeAsync(10);
        if (logged) {
          expect(warn).toHaveBeenCalledWith('Failed to unsubscribe weather forecast', error);
        } else {
          expect(warn).not.toHaveBeenCalled();
        }

        sub.emit(LATER);
        await vi.advanceTimersByTimeAsync(10);
        expect(sub.unsubscribed).toBe(2);
        expect(condition(card)).toBe('sunny');
      } finally {
        warn.mockRestore();
      }
    },
  );

  it('subscribes again after Home Assistant refused the first attempt for an entity not loaded', async () => {
    const mounted = mount({ entity: 'weather.home', position: 'date' }, 2);
    await vi.advanceTimersByTimeAsync(10);
    const { card, conn } = await mounted;
    expect(conn.subs).toHaveLength(0);

    // Asked again at the waits a lost subscription gets: refused once more, then answered.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(conn.subs).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(conn.subs).toHaveLength(1);
    conn.subs[0].emit(FORECAST);
    await card.updateComplete;
    expect(condition(card)).toBe('sunny');

    // Answered: asked no more.
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(conn.subs).toHaveLength(1);
  });

  it('subscribes again when the connection comes back after a refused first attempt', async () => {
    const mounted = mount({ entity: 'weather.home', position: 'date' }, 1);
    await vi.advanceTimersByTimeAsync(10);
    const { card, conn } = await mounted;
    await vi.advanceTimersByTimeAsync(20_000);

    conn.fireReady();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(conn.subs).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(conn.subs).toHaveLength(1);
    conn.subs[0].emit(FORECAST);
    await card.updateComplete;
    expect(condition(card)).toBe('sunny');
  });

  it('stops asking for an entity still not loaded after half an hour, reconnects included', async () => {
    const mounted = mount({ entity: 'weather.home', position: 'date' }, Infinity);
    await vi.advanceTimersByTimeAsync(10);
    const { conn } = await mounted;

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    conn.fireReady();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(conn.asked()).toBe(1 + NOT_LOADED_RETRIES);
    conn.fireReady();
    await vi.advanceTimersByTimeAsync(4 * 60 * 60_000);
    expect(conn.asked()).toBe(1 + NOT_LOADED_RETRIES);
  });

  it.each(['forecast_not_supported', 'unknown_error'])(
    'never asks again after the first attempt is refused with %s',
    async (code) => {
      // The card asks for the types its layouts draw; an entity that does not offer one refuses
      // it for good.
      const conn = makeConnection();
      conn.refuse(1, code);
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardElement;
      card.setConfig(
        buildConfig({ weather: { entity: 'weather.home', position: 'date' } }) as Types.Config,
      );
      card.hass = makeHass(conn);
      card.isInitialLoad = false;
      document.body.appendChild(card);
      await vi.advanceTimersByTimeAsync(10);

      conn.fireReady();
      await vi.advanceTimersByTimeAsync(4 * 60 * 60_000);
      expect(conn.asked()).toBe(1);
      expect(card._weatherUnsubscribers).toHaveLength(0);
    },
  );

  it('stops asking once the card has left the page', async () => {
    const { card, conn } = await mountLive();

    card.remove();
    conn.fireReady();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(conn.subs).toHaveLength(1);
  });
});

describe('weather subscriptions: a connection that cannot subscribe', () => {
  // A weather stream that fails must not take the card down with it (host-guards.test.ts). The
  // reconnect handling built the request outside the try that catches a refusal, so a connection
  // without `subscribeMessage` threw an unhandled rejection where it used to be logged.
  it('resolves to no subscription rather than rejecting', async () => {
    const { subscribeToWeatherForecast } = await import('../src/utils/weather');
    const hass = { connection: {} } as unknown as Types.Hass;
    const config = buildConfig({ weather_entity: 'weather.home' } as Partial<Types.Config>);

    await expect(subscribeToWeatherForecast(hass, config, 'daily', () => {})).resolves.toBe(
      undefined,
    );
  });
});
