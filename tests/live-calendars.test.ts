/**
 * The live-update registry (`src/utils/live-calendars.ts`) on its own: the push format, the
 * fingerprint that decides whether a push says anything new, and the subscriptions' lifecycle
 * against a connection that answers as Home Assistant does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Types from '../src/config/types';
import * as Live from '../src/utils/live-calendars';

const WINDOW = { start: new Date('2026-06-17T00:00:00Z'), end: new Date('2026-06-18T00:00:00Z') };

interface FakeSub {
  message: { type: string; entity_id: string; start: string; end: string };
  callback: (message: unknown) => void;
  unsubscribed: boolean;
  /** How often the card unsubscribed it. */
  unsubscribes: number;
}

/**
 * A connection that answers `calendar/event/subscribe` the way `answer` says; `never` models the
 * websocket library that never sends, nor settles, a command made while the socket was down.
 */
function connection(
  answer: 'accept' | 'unknown_command' | 'not_found' | 'never' = 'accept',
  identity: { version?: string; url?: string } = {},
) {
  const subs: FakeSub[] = [];
  const ready = new Set<() => void>();
  const conn = {
    connected: true,
    subscribeMessage: vi.fn((callback: (message: unknown) => void, message: FakeSub['message']) => {
      if (answer === 'never') return new Promise<() => void>(() => undefined);
      if (answer !== 'accept') return Promise.reject({ code: answer, message: answer });
      const sub: FakeSub = { message, callback, unsubscribed: false, unsubscribes: 0 };
      subs.push(sub);
      return Promise.resolve(() => {
        sub.unsubscribed = true;
        sub.unsubscribes += 1;
      });
    }),
    subscribeEvents: vi.fn(),
    addEventListener: (type: string, listener: () => void) => {
      if (type === 'ready') ready.add(listener);
    },
  };
  const hass = {
    states: {},
    config: { time_zone: 'Europe/Berlin', version: identity.version },
    connection: conn,
    ...(identity.url !== undefined && { auth: { data: { hassUrl: identity.url } } }),
  } as unknown as Types.Hass;
  return {
    hass,
    conn,
    subs,
    calendarSubscribes: () =>
      conn.subscribeMessage.mock.calls.filter(([, m]) => m.type === 'calendar/event/subscribe')
        .length,
    push: (entityId: string, events: unknown) => {
      for (const sub of subs) {
        if (!sub.unsubscribed && sub.message.entity_id === entityId) sub.callback({ events });
      }
    },
    reconnect: () => {
      for (const listener of ready) listener();
    },
  };
}

const SWIM = {
  start: '2026-06-17T11:00:00-04:00',
  end: '2026-06-17T12:00:00-04:00',
  summary: 'Anna swim',
  all_day: false,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the push format', () => {
  it("writes a pushed time the way the REST API does, in Home Assistant's zone", () => {
    // Summer and winter offsets of one zone, from an event written in another.
    expect(Live.inZone('2026-06-17T11:00:00-04:00', 'Europe/Berlin')).toBe(
      '2026-06-17T17:00:00+02:00',
    );
    expect(Live.inZone('2026-01-14T11:00:00-05:00', 'Europe/Berlin')).toBe(
      '2026-01-14T17:00:00+01:00',
    );
    expect(Live.inZone('2026-06-17T15:00:00Z', 'UTC')).toBe('2026-06-17T15:00:00+00:00');
    expect(Live.inZone('2026-06-17T15:00:00+00:00', 'Asia/Kolkata')).toBe(
      '2026-06-17T20:30:00+05:30',
    );
  });

  it('writes the hour a clock change skips or repeats with the offset in force then', () => {
    // Berlin goes from +01:00 to +02:00 at 01:00 UTC on 29 March 2026, and back on 25 October.
    expect(Live.inZone('2026-03-29T00:30:00Z', 'Europe/Berlin')).toBe('2026-03-29T01:30:00+01:00');
    expect(Live.inZone('2026-03-29T01:30:00Z', 'Europe/Berlin')).toBe('2026-03-29T03:30:00+02:00');
    expect(Live.inZone('2026-10-25T00:30:00Z', 'Europe/Berlin')).toBe('2026-10-25T02:30:00+02:00');
    expect(Live.inZone('2026-10-25T01:30:00Z', 'Europe/Berlin')).toBe('2026-10-25T02:30:00+01:00');
  });

  it('keeps a time it cannot convert as it was sent', () => {
    expect(Live.inZone('2026-06-17T11:00:00.250000-04:00', 'Europe/Berlin')).toBe(
      '2026-06-17T11:00:00.250000-04:00',
    );
    expect(Live.inZone('2026-06-17T11:00:00-04:00', 'Not/AZone')).toBe('2026-06-17T11:00:00-04:00');
    expect(Live.inZone('2026-06-17T11:00:00-04:00', undefined)).toBe('2026-06-17T11:00:00-04:00');
  });

  it('turns a pushed event into the REST shape', () => {
    expect(Live.normalizeEvent(SWIM, 'Europe/Berlin')).toEqual({
      summary: 'Anna swim',
      start: { dateTime: '2026-06-17T17:00:00+02:00' },
      end: { dateTime: '2026-06-17T18:00:00+02:00' },
    });
    expect(
      Live.normalizeEvent(
        { start: '2026-06-17', end: '2026-06-18', summary: 'Ben trip', all_day: true },
        'Europe/Berlin',
      ),
    ).toEqual({ summary: 'Ben trip', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } });
    expect(Live.normalizeEvent({ summary: 'no times' }, 'Europe/Berlin')).toBeNull();
  });
});

describe('the fingerprint', () => {
  // As the REST API writes it, with null for every field the event does not have.
  const rest = {
    summary: 'Anna swim',
    start: { dateTime: '2026-06-17T17:00:00+02:00' },
    end: { dateTime: '2026-06-17T18:00:00+02:00' },
    description: null,
    location: null,
    uid: null,
  } as unknown as Types.CalendarEventData;

  it('is the same for a REST answer and a push of the same event', () => {
    const pushed = Live.normalizeEvent(SWIM, undefined)!;
    expect(pushed.start.dateTime).toBe('2026-06-17T11:00:00-04:00');
    expect(Live.fingerprintEvents([rest])).toBe(Live.fingerprintEvents([pushed]));
  });

  it("ignores order and the card's own fields, and counts duplicates", () => {
    const other = { ...rest, summary: 'Ben piano' };
    expect(Live.fingerprintEvents([rest, other])).toBe(
      Live.fingerprintEvents([{ ...other, _entityId: 'calendar.ben' }, rest]),
    );
    expect(Live.fingerprintEvents([rest, rest])).not.toBe(Live.fingerprintEvents([rest]));
  });

  it('changes with any field of an event', () => {
    const base = Live.fingerprintEvents([rest]);
    expect(Live.fingerprintEvents([{ ...rest, summary: 'Anna swim!' }])).not.toBe(base);
    expect(Live.fingerprintEvents([{ ...rest, location: 'Pool' }])).not.toBe(base);
    expect(
      Live.fingerprintEvents([{ ...rest, end: { dateTime: '2026-06-17T18:30:00+02:00' } }]),
    ).not.toBe(base);
    expect(Live.fingerprintEvents([{ ...rest, start: { date: '2026-06-17' } }])).not.toBe(base);
  });
});

describe('a subscription', () => {
  it('answers a load from its first push, and later loads at once', async () => {
    const c = connection();
    const first = Live.load(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    expect((await first)?.map((e) => e.summary)).toEqual(['Anna swim']);
    expect(await Live.load(c.hass, 'calendar.anna', WINDOW)).toHaveLength(1);
    expect(c.calendarSubscribes()).toBe(1);
  });

  it('tells its listeners of a change, not of the same events again', async () => {
    const c = connection();
    const told = vi.fn();
    Live.listen(c.hass, told);
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);

    c.push('calendar.anna', [SWIM]);
    expect(told).toHaveBeenCalledTimes(1);
    const first = Live.peek(c.hass, 'calendar.anna', WINDOW)!.version;
    c.push('calendar.anna', [SWIM]);
    // Sent differently, the same events: nothing new.
    c.push('calendar.anna', [{ ...SWIM, start: '2026-06-17T15:00:00+00:00' }]);
    expect(told).toHaveBeenCalledTimes(1);

    c.push('calendar.anna', [{ ...SWIM, summary: 'Anna swim, lane 3' }]);
    expect(told).toHaveBeenCalledTimes(2);
    // Numbered page-wide, so no later subscription's change can reuse it.
    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)!.version).toBe(first + 1);
    expect(Live.changeCount()).toBe(first + 1);
  });

  it('sends nothing to a load once Home Assistant could not read the calendar', async () => {
    const c = connection();
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', null);

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('failed');
    expect(await Live.load(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
    expect(Live.allLive(c.hass, ['calendar.anna'], WINDOW)).toBe(false);
  });

  it('waits no longer than its timeout for a first push', async () => {
    const c = connection();
    const pending = Live.load(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(Live.FIRST_PUSH_TIMEOUT);
    expect(await pending).toBeUndefined();
  });

  it('closes once nothing holds it, after the linger it was released with', async () => {
    const c = connection();
    const release = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
    await vi.advanceTimersByTimeAsync(0);
    release(Live.DISCONNECT_LINGER);
    await vi.advanceTimersByTimeAsync(Live.DISCONNECT_LINGER - 1);
    expect(c.subs[0].unsubscribed).toBe(false);

    // Held again in time: the same subscription.
    const again = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
    await vi.advanceTimersByTimeAsync(Live.DISCONNECT_LINGER);
    expect(c.subs[0].unsubscribed).toBe(false);

    again(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribed).toBe(true);
    expect(c.calendarSubscribes()).toBe(1);
  });

  it('is closed by invalidate, in every window, and its listeners are told', async () => {
    const c = connection();
    const told = vi.fn();
    Live.listen(c.hass, told);
    const later = { start: WINDOW.end, end: new Date('2026-06-19T00:00:00Z') };
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    Live.hold(c.hass, 'calendar.anna', later);
    Live.hold(c.hass, 'calendar.ben', WINDOW);
    await vi.advanceTimersByTimeAsync(0);

    Live.invalidate(c.hass, ['calendar.anna']);
    await vi.advanceTimersByTimeAsync(0);

    expect(c.subs.map((s) => s.unsubscribed)).toEqual([true, true, false]);
    expect(told).toHaveBeenCalledWith('calendar.anna');
    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
  });
});

describe('real changes to a calendar’s events', () => {
  it('counts new events, or a failure, from a subscription that was live; never a first push', async () => {
    const c = connection();
    const anna = () => Live.eventChanges(['calendar.anna']);
    const start = anna();
    const numbered = Live.changeCount();
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);

    // A first push changes nothing in the calendar, but `changeCount` still numbers it.
    c.push('calendar.anna', [SWIM]);
    expect(anna()).toBe(start);
    expect(Live.changeCount()).toBe(numbered + 1);

    // The same events again, written differently: nothing.
    c.push('calendar.anna', [{ ...SWIM, start: '2026-06-17T15:00:00+00:00' }]);
    expect(anna()).toBe(start);

    c.push('calendar.anna', [{ ...SWIM, summary: 'Anna swim, lane 3' }]);
    expect(anna()).toBe(start + 1);

    c.push('calendar.anna', null);
    expect(anna()).toBe(start + 2);

    // Read again after failing: a first push once more, not a change.
    c.push('calendar.anna', [SWIM]);
    expect(anna()).toBe(start + 2);
  });

  it('counts each calendar on its own, and a new subscription’s first push for none', async () => {
    const c = connection();
    const start = {
      anna: Live.eventChanges(['calendar.anna']),
      ben: Live.eventChanges(['calendar.ben']),
    };
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    Live.hold(c.hass, 'calendar.ben', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);
    c.push('calendar.ben', []);

    c.push('calendar.ben', [{ ...SWIM, summary: 'Ben swim' }]);
    // A later window's new subscription, as a card paging opens.
    const later = { start: WINDOW.end, end: new Date('2026-06-19T00:00:00Z') };
    Live.hold(c.hass, 'calendar.anna', later);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    expect(Live.eventChanges(['calendar.anna'])).toBe(start.anna);
    expect(Live.eventChanges(['calendar.ben'])).toBe(start.ben + 1);
    expect(Live.eventChanges(['calendar.anna', 'calendar.ben'])).toBe(start.anna + start.ben + 1);
  });
});

describe('Home Assistant before 2026.5', () => {
  it('is asked once per connection, however many calendars subscribe at once', async () => {
    const c = connection('unknown_command');
    const loads = ['calendar.anna', 'calendar.ben', 'calendar.leo'].map((id) =>
      Live.load(c.hass, id, WINDOW),
    );
    expect(await Promise.all(loads)).toEqual([undefined, undefined, undefined]);
    expect(c.calendarSubscribes()).toBe(1);

    expect(Live.hold(c.hass, 'calendar.anna', WINDOW)).toBeNull();
    expect(c.calendarSubscribes()).toBe(1);
  });

  it('is asked again after a while, and after the connection comes back', async () => {
    const c = connection('unknown_command');
    await Live.load(c.hass, 'calendar.anna', WINDOW);
    expect(Live.hold(c.hass, 'calendar.anna', WINDOW)).toBeNull();

    await vi.advanceTimersByTimeAsync(Live.PROBE_AGAIN_AFTER);
    await Live.load(c.hass, 'calendar.anna', WINDOW);
    expect(c.calendarSubscribes()).toBe(2);

    // Upgraded, or restarted with the integration loaded: asked at once.
    c.reconnect();
    expect(Live.hold(c.hass, 'calendar.anna', WINDOW)).not.toBeNull();
    expect(c.calendarSubscribes()).toBe(3);
  });
});

describe('a refused subscription', () => {
  it('is not sent again by a hold, and is by the next lease', async () => {
    const c = connection('not_found');
    expect(await Live.load(c.hass, 'calendar.gone', WINDOW)).toBeUndefined();
    expect(Live.peek(c.hass, 'calendar.gone', WINDOW)?.state).toBe('refused');

    Live.hold(c.hass, 'calendar.gone', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.calendarSubscribes()).toBe(1);

    Live.lease(c.hass, ['calendar.gone'], WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.calendarSubscribes()).toBe(2);
  });
});

describe('a reconnect', () => {
  it('keeps a subscription that pushes again, the same events included', async () => {
    const c = connection();
    const told = vi.fn();
    Live.listen(c.hass, told);
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    c.reconnect();
    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.reconnecting).toBe(true);
    // Counted as live while it has time to push, so polling does not start at once.
    expect(Live.allLive(c.hass, ['calendar.anna'], WINDOW)).toBe(true);

    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(Live.RECONNECT_TIMEOUT);

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.reconnecting).toBe(false);
    expect(c.subs[0].unsubscribed).toBe(false);
    // Told of the reconnect, not of the same events again.
    expect(told.mock.calls).toEqual([['calendar.anna'], ['*']]);
  });

  it('closes a subscription that stays silent after it, and tells its listeners', async () => {
    const c = connection();
    const told = vi.fn();
    Live.listen(c.hass, told);
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    c.reconnect();
    const load = Live.load(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(Live.RECONNECT_TIMEOUT);

    // Its events may be from before the connection dropped: not used.
    expect(await load).toBeUndefined();
    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
    expect(told).toHaveBeenLastCalledWith('calendar.anna');
    // Not unsubscribed: the websocket library may still hold its id from the old connection,
    // which now names another subscription. It is, if it ever pushes again.
    expect(c.subs[0].unsubscribed).toBe(false);
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribed).toBe(true);
  });
});

describe('support remembered across page loads', () => {
  // Each `connection()` is a page load of its own: a new connection, so a new registry, sharing
  // the browser's storage with the loads before it.
  const HA = { version: '2026.11.2', url: 'http://homeassistant.local:8123' };

  afterEach(() => localStorage.clear());

  /** Two calendars loaded at once, and how many subscriptions went out before any answer. */
  function loadTwo(c: ReturnType<typeof connection>): number {
    void Live.load(c.hass, 'calendar.anna', WINDOW);
    void Live.load(c.hass, 'calendar.ben', WINDOW);
    return c.calendarSubscribes();
  }

  it('sends every subscription at once on the next load of the same Home Assistant', async () => {
    const first = connection('accept', HA);
    // Nothing remembered yet: one probe, the other waits for its answer.
    expect(loadTwo(first)).toBe(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(first.calendarSubscribes()).toBe(2);

    expect(loadTwo(connection('accept', HA))).toBe(2);
  });

  it('probes again after an upgrade, and for another Home Assistant', async () => {
    loadTwo(connection('accept', HA));
    await vi.advanceTimersByTimeAsync(0);

    expect(loadTwo(connection('accept', { ...HA, version: '2026.12.0' }))).toBe(1);
    expect(loadTwo(connection('accept', { ...HA, url: 'http://192.168.1.40:8123' }))).toBe(1);
  });

  it('forgets it once Home Assistant does not know the command', async () => {
    loadTwo(connection('accept', HA));
    await vi.advanceTimersByTimeAsync(0);

    const restarting = connection('unknown_command', HA);
    expect(loadTwo(restarting)).toBe(2);
    await vi.advanceTimersByTimeAsync(0);

    expect(loadTwo(connection('accept', HA))).toBe(1);
  });

  it('remembers a yes answered as an error other than unknown_command', async () => {
    loadTwo(connection('not_found', HA));
    await vi.advanceTimersByTimeAsync(0);

    expect(loadTwo(connection('accept', HA))).toBe(2);
  });

  it('remembers no yes once the connection came back, whatever version it names later', async () => {
    const page = connection('accept', HA);
    loadTwo(page);
    await vi.advanceTimersByTimeAsync(0);
    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBe(`${HA.url}|${HA.version}`);

    // Upgraded while the connection was down. The card subscribes as soon as it is told, before
    // Home Assistant's frontend hands it a `hass` naming the new version.
    page.reconnect();
    const before = page.calendarSubscribes();
    void Live.load(page.hass, 'calendar.leo', WINDOW);
    void Live.load(page.hass, 'calendar.mia', WINDOW);
    // Probed again: nothing remembered stands in once the connection came back.
    expect(page.calendarSubscribes() - before).toBe(1);
    await vi.advanceTimersByTimeAsync(0);
    (page.hass.config as { version: string }).version = '2026.12.0';
    void Live.load(page.hass, 'calendar.zoe', WINDOW);
    await vi.advanceTimersByTimeAsync(0);

    // The yes answered on the upgraded Home Assistant is kept under no version.
    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBe(`${HA.url}|${HA.version}`);
    expect(loadTwo(connection('accept', { ...HA, version: '2026.12.0' }))).toBe(1);
  });

  it('remembers no yes first answered after the connection came back', async () => {
    // Nothing answered before the connection dropped, so nothing was remembered then.
    const page = connection('never', HA);
    loadTwo(page);
    page.reconnect();
    page.conn.subscribeMessage.mockImplementation(() => Promise.resolve(() => undefined));
    void Live.load(page.hass, 'calendar.leo', WINDOW);
    await vi.advanceTimersByTimeAsync(Live.ANSWER_TIMEOUT);

    // Answered by whatever Home Assistant it reaches now, under a version the card may not know.
    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBeNull();
    expect(loadTwo(connection('accept', HA))).toBe(1);
  });

  it('forgets a yes remembered for another version of the same Home Assistant', async () => {
    loadTwo(connection('accept', HA));
    await vi.advanceTimersByTimeAsync(0);

    loadTwo(connection('unknown_command', { ...HA, version: '2026.10.0' }));
    await vi.advanceTimersByTimeAsync(0);

    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBeNull();
  });

  it('keeps a yes remembered for another Home Assistant', async () => {
    loadTwo(connection('accept', HA));
    await vi.advanceTimersByTimeAsync(0);

    loadTwo(connection('unknown_command', { ...HA, url: 'http://cabin.local:8123' }));
    await vi.advanceTimersByTimeAsync(0);

    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBe(`${HA.url}|${HA.version}`);
  });

  it('forgets what it remembers once a downgraded Home Assistant does not know the command', async () => {
    loadTwo(connection('accept', HA));
    await vi.advanceTimersByTimeAsync(0);

    const page = connection('accept', HA);
    expect(loadTwo(page)).toBe(2);
    await vi.advanceTimersByTimeAsync(0);

    // Downgraded while the connection was down, the `hass` still naming the version before.
    page.conn.subscribeMessage.mockImplementation(() =>
      Promise.reject({ code: 'unknown_command', message: 'unknown_command' }),
    );
    page.reconnect();
    const before = page.calendarSubscribes();
    void Live.load(page.hass, 'calendar.leo', WINDOW);
    void Live.load(page.hass, 'calendar.mia', WINDOW);
    expect(page.calendarSubscribes() - before).toBe(1);
    await vi.advanceTimersByTimeAsync(0);

    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBeNull();
    expect(loadTwo(connection('accept', HA))).toBe(1);
  });

  it('remembers nothing for a Home Assistant that names no version', async () => {
    loadTwo(connection('accept', { url: HA.url }));
    await vi.advanceTimersByTimeAsync(0);

    expect(localStorage.getItem(Live.LIVE_SUPPORT_STORAGE_KEY)).toBeNull();
    expect(loadTwo(connection('accept', { url: HA.url }))).toBe(1);
  });
});

describe('a subscription Home Assistant does not answer', () => {
  it('counts as refused after a short while, and does not hold back the next', async () => {
    const c = connection('never');
    const first = Live.load(c.hass, 'calendar.anna', WINDOW);
    const second = Live.load(c.hass, 'calendar.ben', WINDOW);
    await vi.advanceTimersByTimeAsync(Live.ANSWER_TIMEOUT);
    expect(await first).toBeUndefined();
    // The probe went unanswered, so the other is sent once it timed out, and times out itself.
    expect(c.calendarSubscribes()).toBe(2);

    await vi.advanceTimersByTimeAsync(Live.ANSWER_TIMEOUT);
    expect(await second).toBeUndefined();
  });
});

describe('a connection that is down', () => {
  it('opens no subscription, and keeps those it has', async () => {
    const c = connection();
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    c.conn.connected = false;
    expect(Live.hold(c.hass, 'calendar.ben', WINDOW)).toBeNull();
    expect(await Live.load(c.hass, 'calendar.ben', WINDOW)).toBeUndefined();
    expect(Live.hold(c.hass, 'calendar.anna', WINDOW)).not.toBeNull();
    expect(c.calendarSubscribes()).toBe(1);

    // Back: its listeners are told, to subscribe what they could not.
    const told = vi.fn();
    Live.listen(c.hass, told);
    c.conn.connected = true;
    c.reconnect();
    expect(told).toHaveBeenCalledWith('*');
  });
});

describe('a load during a second reconnect', () => {
  it('does not take events from before the connection dropped', async () => {
    // The second reconnect moves the close later than the load waits.
    const c = connection();
    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    c.reconnect();
    await vi.advanceTimersByTimeAsync(5_000);
    const load = Live.load(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(15_000);
    c.reconnect();
    await vi.advanceTimersByTimeAsync(Live.FIRST_PUSH_TIMEOUT);

    expect(await load).toBeUndefined();
  });
});

describe('a first push with no events', () => {
  it('has a number no other subscription of the calendar had', async () => {
    const c = connection();
    const release = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', []);
    const first = Live.peek(c.hass, 'calendar.anna', WINDOW)!.version;
    release(0);

    Live.hold(c.hass, 'calendar.anna', WINDOW);
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', []);

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)!.version).toBeGreaterThan(first);
  });
});

describe('a subscription closed while the connection is down', () => {
  it('is unsubscribed only once it pushes after the connection came back', async () => {
    // The websocket library sends nothing while the connection is down, and subscribes the
    // command again once it is back.
    const c = connection();
    const release = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
    await vi.advanceTimersByTimeAsync(0);
    c.push('calendar.anna', [SWIM]);

    c.conn.connected = false;
    release(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribed).toBe(false);

    c.conn.connected = true;
    c.reconnect();
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribed).toBe(true);
  });

  it('is not sent when the probe it waited for ended with the connection down', async () => {
    const c = connection('never');
    void Live.load(c.hass, 'calendar.anna', WINDOW);
    const waiting = Live.load(c.hass, 'calendar.ben', WINDOW);
    c.conn.connected = false;
    await vi.advanceTimersByTimeAsync(Live.ANSWER_TIMEOUT);

    expect(await waiting).toBeUndefined();
    expect(c.calendarSubscribes()).toBe(1);
  });
});

/** A calendar's state as `hass` carries it. */
const calendarState = (s: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: 'calendar.anna',
  state: s,
  attributes,
});

/** The connection's `hass` with the calendar in a state. */
const hassWith = (c: ReturnType<typeof connection>, state: ReturnType<typeof calendarState>) =>
  ({ ...c.hass, states: { 'calendar.anna': state } }) as unknown as Types.Hass;

/** The state seen for a while, every second, as a busy dashboard sees it. */
async function watch(
  c: ReturnType<typeof connection>,
  ms: number,
  state: ReturnType<typeof calendarState>,
): Promise<void> {
  for (let t = 0; t < ms; t += 1000) {
    Live.observeStates(hassWith(c, state));
    await vi.advanceTimersByTimeAsync(1000);
  }
}

/** A subscription held, live after its first push. */
async function liveAnna(c: ReturnType<typeof connection>): Promise<(linger: number) => void> {
  const release = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
  await vi.advanceTimersByTimeAsync(0);
  c.push('calendar.anna', [SWIM]);
  return release;
}

describe('a calendar whose state changed', () => {
  it('keeps its subscription when it pushes, before or after the change', async () => {
    const c = connection();
    await liveAnna(c);
    const off = calendarState('off');
    const on = calendarState('on');
    await watch(c, 60_000, off);

    // The push after the change.
    Live.observeStates(hassWith(c, on));
    await vi.advanceTimersByTimeAsync(1000);
    c.push('calendar.anna', [SWIM]);
    await watch(c, 60_000, on);
    // The push before it.
    c.push('calendar.anna', [SWIM]);
    await watch(c, Live.STATE_PUSH_TIMEOUT + 1000, off);

    expect(c.subs[0].unsubscribed).toBe(false);
    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('live');
  });

  it('closes a subscription silent after a change seen while watching', async () => {
    const c = connection();
    await liveAnna(c);
    await watch(c, 60_000, calendarState('off'));

    await watch(c, Live.STATE_PUSH_TIMEOUT + 1000, calendarState('on'));

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
  });

  it('closes it after its integration was unloaded, so it is made again', async () => {
    // Unloading the integration marks the entity unavailable and restored, with no push: it
    // counts though a push had just come and the card had not seen the state for a while.
    const c = connection();
    const told = vi.fn();
    Live.listen(c.hass, told);
    await liveAnna(c);
    Live.observeStates(hassWith(c, calendarState('off')));
    await vi.advanceTimersByTimeAsync(60_000);
    c.push('calendar.anna', [SWIM]);

    Live.observeStates(hassWith(c, calendarState('unavailable', { restored: true })));
    await vi.advanceTimersByTimeAsync(Live.STATE_PUSH_TIMEOUT);

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
    expect(c.subs[0].unsubscribed).toBe(true);
    expect(told).toHaveBeenLastCalledWith('calendar.anna');
  });

  it('counts no change first seen after a while away, nor a state seen for the first time', async () => {
    // Another dashboard view was shown: the push came while the card did not see the state.
    const c = connection();
    await liveAnna(c);
    await vi.advanceTimersByTimeAsync(60_000);
    Live.observeStates(hassWith(c, calendarState('off')));
    await vi.advanceTimersByTimeAsync(30_000);
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(30_000);

    await watch(c, 2 * Live.STATE_PUSH_TIMEOUT, calendarState('on'));

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('live');
    expect(c.subs[0].unsubscribed).toBe(false);
  });
});

describe('a state change a push answers', () => {
  it('counts the push that came just before the card last saw the old state', async () => {
    // The frontend shows the change a moment after its push, and the card saw the old state
    // once more in between.
    const c = connection();
    await liveAnna(c);
    await watch(c, 60_000, calendarState('off'));
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(500);
    Live.observeStates(hassWith(c, calendarState('off')));
    await vi.advanceTimersByTimeAsync(500);

    await watch(c, Live.STATE_PUSH_TIMEOUT + 1000, calendarState('on'));

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('live');
  });

  it('leaves a calendar that went unavailable on its own alone', async () => {
    // Its integration could not reach the calendar: the entity writes the state, and pushes.
    const c = connection();
    await liveAnna(c);
    await watch(c, 60_000, calendarState('off'));
    c.push('calendar.anna', null);

    await watch(c, Live.STATE_PUSH_TIMEOUT + 1000, calendarState('unavailable'));

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('failed');
  });

  it('closes a subscription whose calendar has no state at all, as one with no registry entry', async () => {
    // Its integration unloaded: the state is removed, with no push, a push just before it.
    const c = connection();
    await liveAnna(c);
    await watch(c, 60_000, calendarState('off'));
    c.push('calendar.anna', [SWIM]);

    Live.observeStates({ ...c.hass, states: {} } as unknown as Types.Hass);
    await vi.advanceTimersByTimeAsync(Live.STATE_PUSH_TIMEOUT);

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)).toBeUndefined();
  });
});

describe('a subscription closed before Home Assistant answered it', () => {
  it('is unsubscribed when the answer comes, and again at a later push', async () => {
    const c = connection();
    const release = Live.hold(c.hass, 'calendar.anna', WINDOW)!;
    release(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribes).toBe(1);

    // The connection dropped before Home Assistant answered, and the library subscribed it again.
    c.subs[0].unsubscribed = false;
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribes).toBe(2);
  });
});

describe('the first state the card sees', () => {
  it('counts as no change, even one an unloaded integration left', async () => {
    const c = connection();
    await liveAnna(c);

    await watch(
      c,
      Live.STATE_PUSH_TIMEOUT + 1000,
      calendarState('unavailable', { restored: true }),
    );

    expect(Live.peek(c.hass, 'calendar.anna', WINDOW)?.state).toBe('live');
  });
});

describe('a closed subscription that pushes', () => {
  it('is unsubscribed in a task of its own, and again at every push', async () => {
    // The library may still be taking its new id when the push is handled, and it subscribes
    // again an unsubscribe the connection dropped.
    const c = connection();
    const release = await liveAnna(c);
    c.conn.connected = false;
    release(0);
    c.conn.connected = true;
    c.reconnect();

    c.push('calendar.anna', [SWIM]);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(c.subs[0].unsubscribes).toBe(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribes).toBe(1);

    // The connection dropped before Home Assistant answered, and the library subscribed it again.
    c.subs[0].unsubscribed = false;
    c.push('calendar.anna', [SWIM]);
    await vi.advanceTimersByTimeAsync(0);
    expect(c.subs[0].unsubscribes).toBe(2);
  });
});
