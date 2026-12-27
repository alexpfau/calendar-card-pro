/**
 * Live updates on the card (#20): with Home Assistant pushing calendar changes through
 * `calendar/event/subscribe`, the card draws from the pushes, redraws only when a push changes
 * what it holds, stops polling while every calendar is live, and falls back to polling, with its
 * backoff, wherever one is not.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';
import '../src/calendar-card-pro';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import * as Live from '../src/utils/live-calendars';
import * as Logger from '../src/utils/logger';

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  isLoading: boolean;
  readonly updateComplete: Promise<boolean>;
  updateEvents(mode?: string): Promise<void>;
  refreshEvents(afterWrite?: number): Promise<void>;
  _refreshAfterWrite(changed: { ids: string[] }): void;
  readonly _instanceId: string;
}

/** An event as Home Assistant pushes it (`CalendarEvent.as_dict`), in New York time. */
interface Pushed {
  start: string;
  end: string;
  summary: string;
  all_day: boolean;
}

const at = (day: string, hour: number, summary: string): Pushed => ({
  start: `${day}T${String(hour).padStart(2, '0')}:00:00-04:00`,
  end: `${day}T${String(hour + 1).padStart(2, '0')}:00:00-04:00`,
  summary,
  all_day: false,
});

interface FakeSub {
  message: { type: string; entity_id: string; start: string; end: string };
  callback: (message: unknown) => void;
  unsubscribed: boolean;
}

/**
 * A Home Assistant whose calendars hold `events`: the REST API answers from them, and each
 * subscription pushes them once on subscribing and again on `change`, as a state write does.
 * `answer` is how it takes a subscription; `refused` lists calendars whose subscription it refuses
 * alone, so they are polled beside live ones; `restFails` lists calendars REST fails for, and a
 * calendar holding `null` fails both ways.
 */
function homeAssistant(
  events: Record<string, Pushed[] | null>,
  initialAnswer: 'accept' | 'unknown_command' = 'accept',
) {
  let answer = initialAnswer;
  /** How long Home Assistant takes to read a calendar, for its pushes and for REST. */
  const readMs: Record<string, number> = {};
  const subs: FakeSub[] = [];
  const ready = new Set<() => void>();
  const restFails = new Set<string>();
  const refused = new Set<string>();
  const send = (sub: FakeSub): void => {
    const id = sub.message.entity_id;
    if (!sub.unsubscribed) sub.callback({ events: id in events ? events[id] : [] });
  };
  const subscribeMessage = vi.fn(
    (callback: (message: unknown) => void, message: FakeSub['message']) => {
      if (message.type !== 'calendar/event/subscribe') return Promise.resolve(() => undefined);
      if (answer !== 'accept') return Promise.reject({ code: answer, message: 'Unknown command.' });
      if (refused.has(message.entity_id)) {
        return Promise.reject({ code: 'not_supported', message: 'Not supported.' });
      }
      const sub: FakeSub = { message, callback, unsubscribed: false };
      subs.push(sub);
      setTimeout(() => send(sub), readMs[message.entity_id] ?? 5);
      return Promise.resolve(() => {
        sub.unsubscribed = true;
      });
    },
  );
  const callApi = vi.fn((_method: string, path: string) => {
    const id = path.slice('calendars/'.length).split('?')[0];
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        const list = events[id];
        if (restFails.has(id) || list === null) {
          reject(new Error('Internal Server Error'));
          return;
        }
        // REST writes times in Home Assistant's zone; the push above, in the event's own.
        resolve(
          (list ?? []).map(({ all_day: _allDay, start, end, ...rest }) => ({
            ...rest,
            start: { dateTime: Live.inZone(start, 'Europe/Berlin') },
            end: { dateTime: Live.inZone(end, 'Europe/Berlin') },
          })),
        );
      }, readMs[id] ?? 20),
    );
  });
  const connection = {
    connected: true,
    subscribeMessage,
    subscribeEvents: vi.fn(),
    addEventListener: (type: string, listener: () => void) => {
      if (type === 'ready') ready.add(listener);
    },
  };
  const hass = {
    states: {},
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { time_zone: 'Europe/Berlin' },
    connection,
    callApi,
    callService: vi.fn(),
  } as unknown as Types.Hass;

  return {
    hass,
    connection,
    /** What Home Assistant holds, to change without pushing. */
    events,
    callApi,
    restFails,
    refused,
    readMs,
    subs,
    /** How Home Assistant takes a subscription from now on. */
    answerWith: (next: 'accept' | 'unknown_command') => {
      answer = next;
    },
    open: () => subs.filter((sub) => !sub.unsubscribed),
    calendarSubscribes: () =>
      subscribeMessage.mock.calls.filter(([, m]) => m.type === 'calendar/event/subscribe').length,
    restCalls: (id?: string) =>
      callApi.mock.calls.filter(([, path]) => !id || path.startsWith(`calendars/${id}?`)).length,
    /** The calendar changes: Home Assistant pushes to every subscription of it. */
    change: (id: string, next: Pushed[] | null) => {
      events[id] = next;
      for (const sub of subs) if (sub.message.entity_id === id) send(sub);
    },
    /** The calendar writes its state with the same events, as at an event's start. */
    touch: (id: string) => {
      for (const sub of subs) if (sub.message.entity_id === id) send(sub);
    },
    reconnect: () => {
      for (const listener of ready) listener();
    },
    /**
     * The websocket library subscribes again everything it still holds once the connection is
     * back, and Home Assistant answers each with a push.
     */
    resubscribeAll: () => {
      for (const sub of subs) send(sub);
    },
  };
}

function attach(hass: Types.Hass, config: Record<string, unknown> = {}): CardUnderTest {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ entities: ['calendar.anna', 'calendar.ben'], days_to_show: 1, ...config });
  card.hass = hass;
  document.body.appendChild(card);
  return card;
}

async function settleFor(card: CardUnderTest, ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await card.updateComplete;
}

const drawn = (card: CardUnderTest): string[] =>
  [...card.shadowRoot!.querySelectorAll('.event-title')].map((el) => el.textContent!.trim());

/**
 * The one row a day drawn empty holds. Where a calendar answered beside one that failed, the days
 * are drawn, empty ones included, beside the notice (backlog item 837), and say so of the calendars
 * that loaded alone (backlog item 782).
 */
const EMPTY_BESIDE_FAILURE = ['No events from the calendars that loaded'];

const failureNotice = (card: CardUnderTest): string =>
  card.shadowRoot!.querySelector('.fetch-error')?.textContent?.trim() ?? '';

const DAY = '2026-06-17';

beforeEach(() => {
  EventUtils.clearPageStore();
  vi.useFakeTimers();
  // 12:00 in New York, 18:00 in Berlin.
  vi.setSystemTime(new Date(`${DAY}T16:00:00Z`));
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(async () => {
  document.body.replaceChildren();
  await vi.advanceTimersByTimeAsync(2 * Live.DISCONNECT_LINGER);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the card configuration version', () => {
  it('draws only an update notice and starts no Home Assistant requests for a newer version', async () => {
    const ha = homeAssistant({ 'calendar.anna': [at(DAY, 14, 'Anna swim')] });
    const card = attach(ha.hass, {
      config_version: 9,
      title: 'Calendar title',
      todo_lists: ['todo.chores'],
      weather: { entity: 'weather.home' },
    });
    await settleFor(card, 100);

    const body = card.shadowRoot!.querySelector('ha-card')!;
    expect(body.textContent!.trim()).toBe(
      'This card was saved with a newer version of Calendar Card Pro. Update Calendar Card Pro to view it.',
    );
    expect(body.querySelectorAll('.error')).toHaveLength(1);
    expect(ha.callApi).not.toHaveBeenCalled();
    expect(ha.connection.subscribeMessage).not.toHaveBeenCalled();
    expect(ha.connection.subscribeEvents).not.toHaveBeenCalled();
  });

  it.each([undefined, 1, 6, '7', 7.5])('still loads events for marker %s', async (version) => {
    const ha = homeAssistant({ 'calendar.anna': [at(DAY, 14, 'Anna swim')] });
    const card = attach(ha.hass, version === undefined ? {} : { config_version: version });
    await settleFor(card, 100);

    expect(card.shadowRoot!.querySelector('.error')).toBeNull();
    expect(drawn(card)).toEqual(['Anna swim']);
    expect(ha.calendarSubscribes()).toBe(2);
  });

  it('releases the old calendar and can recover to a supported configuration', async () => {
    const ha = homeAssistant({ 'calendar.anna': [at(DAY, 14, 'Anna swim')] });
    const config = { entities: ['calendar.anna'], days_to_show: 1 };
    const card = attach(ha.hass, { ...config, config_version: 6 });
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim']);

    card.setConfig({ ...config, config_version: 9 });
    await settleFor(card, 2 * Live.DISCONNECT_LINGER);
    expect(card.shadowRoot!.querySelector('.error')!.textContent).toContain(
      'Update Calendar Card Pro',
    );
    expect(ha.open()).toHaveLength(0);
    expect(ha.calendarSubscribes()).toBe(1);

    card.setConfig({ ...config, config_version: 6 });
    await settleFor(card, 100);
    expect(card.shadowRoot!.querySelector('.error')).toBeNull();
    expect(drawn(card)).toEqual(['Anna swim']);
    expect(ha.open()).toHaveLength(1);
  });
});

describe('an entity listed that is no calendar', () => {
  it('is neither loaded nor subscribed to, nor drawn as failing, and said once', async () => {
    // Home Assistant refuses a to-do list on its calendar API (400) and on a live subscription.
    const error = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
    onTestFinished(() => error.mockRestore());
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'todo.shopping': null,
    });
    ha.refused.add('todo.shopping');
    const card = attach(ha.hass, { entities: ['calendar.anna', 'todo.shopping'] });
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toBe('');
    await settleFor(card, 2 * 60 * 60_000);
    expect(ha.restCalls('todo.shopping')).toBe(0);
    expect(ha.subs.filter((sub) => sub.message.entity_id === 'todo.shopping')).toEqual([]);
    expect(failureNotice(card)).toBe('');
    expect(
      error.mock.calls.filter(([message]) => String(message).includes('todo.shopping')),
    ).toEqual([['todo.shopping is not a calendar entity, so the card skips it']]);
  });

  it('is not named among the calendars a load that fails outright could not load', async () => {
    const error = vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
    const load = vi.spyOn(EventUtils, 'fetchEventData').mockRejectedValue(new Error('Lost'));
    onTestFinished(() => {
      load.mockRestore();
      error.mockRestore();
    });
    const ha = homeAssistant({ 'calendar.anna': [at(DAY, 14, 'Anna swim')] });
    const card = attach(ha.hass, { entities: ['calendar.anna', 'todo.shopping'] });
    await settleFor(card, 100);

    expect(failureNotice(card)).toContain('calendar.anna');
    expect(failureNotice(card)).not.toContain('todo.shopping');
  });
});

describe('a card on a Home Assistant that pushes', () => {
  it('draws from the first pushes, with no REST request', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(ha.restCalls()).toBe(0);
    expect(ha.open()).toHaveLength(2);
  });

  it('redraws for a push that changes an event', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.change('calendar.ben', [at(DAY, 15, 'Ben piano lesson')]);
    await settleFor(card, 10);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano lesson']);
    expect(ha.restCalls()).toBe(0);
  });

  it('does not load or draw for a push that changes nothing', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    const render = vi.spyOn(card as unknown as { render(): unknown }, 'render');
    const load = vi.spyOn(card, 'updateEvents');

    ha.touch('calendar.anna');
    // The same events again, written in another zone and to the microsecond, which the card
    // keeps as sent: only comparing the times as instants tells them apart from a change.
    ha.change('calendar.ben', [
      {
        ...at(DAY, 15, 'Ben piano'),
        start: `${DAY}T19:00:00.000000+00:00`,
        end: `${DAY}T20:00:00.000000+00:00`,
      },
    ]);
    await settleFor(card, 10);

    expect(load).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it('does not poll while every calendar is live', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    const load = vi.spyOn(card, 'updateEvents');

    await settleFor(card, 2 * 60 * 60_000);

    // A poll would be answered from the subscriptions, with no request; it is not run at all.
    expect(load).not.toHaveBeenCalled();
    expect(ha.restCalls()).toBe(0);
    expect(ha.calendarSubscribes()).toBe(2);
  });

  it('releases live subscriptions and stops polling when the last calendars are removed', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    ha.refused.add('calendar.ben');
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(ha.open()).toHaveLength(1);
    expect(ha.restCalls('calendar.ben')).toBe(1);

    card.setConfig({ entities: [], title: 'Today' });
    await settleFor(card, Live.DISCONNECT_LINGER + 100);
    expect(card.isConnected).toBe(true);
    expect(ha.open()).toHaveLength(0);
    const load = vi.spyOn(card, 'updateEvents');
    await settleFor(card, 31 * 60_000);
    expect(load).not.toHaveBeenCalled();
  });

  it('shares one subscription per calendar between two cards on the same days', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const first = attach(ha.hass);
    const second = attach(ha.hass, { show_location: false });
    await settleFor(second, 100);

    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(second, 10);

    expect(drawn(first)).toEqual(['Anna swim, lane 3', 'Ben piano']);
    expect(drawn(second)).toEqual(['Anna swim, lane 3', 'Ben piano']);
    expect(ha.calendarSubscribes()).toBe(2);
  });
});

describe('a drift a load cannot settle', () => {
  it('is loaded for once more at most, not in a loop', async () => {
    // A load that fails outright commits nothing, so what the card draws never takes the
    // change. No calendar does that by failing: each failure is caught as it answers, and the
    // events the card commits then settle the drift. This stands for anything else that stops
    // a load, and is let through after three, so a loop ends rather than hangs the worker.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    const fetch = vi.spyOn(EventUtils, 'fetchEventData');
    for (let i = 0; i < 3; i++) fetch.mockRejectedValueOnce(new Error('Unexpected'));
    const load = vi.spyOn(card, 'updateEvents');

    try {
      ha.change('calendar.ben', [at(DAY, 15, 'Ben piano lesson')]);
      await settleFor(card, 1000);

      // Once for the change, and once more at most: the failure names every calendar, and
      // a calendar drawn as failed while its subscription answers is a drift of its own.
      const live = load.mock.calls.filter(([mode]) => mode === 'live').length;
      expect(live).toBeGreaterThanOrEqual(1);
      expect(live).toBeLessThanOrEqual(2);
      expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    } finally {
      fetch.mockRestore();
    }
  });
});

describe('a change the card loaded once, drawn from before it again', () => {
  it('is loaded for again', async () => {
    // Storage drops every write after the first without a word, so the entry keeps the events
    // from before the change. The card comes back with refresh_on_navigate off and draws them.
    const storage = memoryStorage();
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (storage.getItem(key) === null) setItem(key, value);
    };
    vi.stubGlobal('localStorage', storage);
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass, { refresh_on_navigate: false });
    await settleFor(card, 100);
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim, lane 3', 'Ben piano']);

    // Back within the linger, on the same subscriptions: the change it loaded once is the same.
    card.remove();
    await vi.advanceTimersByTimeAsync(1000);
    document.body.appendChild(card);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim, lane 3', 'Ben piano']);
  });
});

describe('a card that loses its subscriptions to a Home Assistant starting up', () => {
  it('polls', async () => {
    // Home Assistant restarts: the card's subscriptions stay silent after the reconnect, and a
    // card opened meanwhile is told the command is unknown, as it is until the calendar
    // integration has loaded.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    ha.answerWith('unknown_command');
    ha.reconnect();
    attach(ha.hass, { days_to_show: 2 });
    await settleFor(card, Live.RECONNECT_TIMEOUT + 1000);
    expect(Live.allLive(ha.hass, ['calendar.anna', 'calendar.ben'], dayWindow(DAY))).toBe(false);

    // Only this card's window, one day: the other card, on two, polls in any case.
    const ownWindow = (): number =>
      ha.callApi.mock.calls.filter(([, path]) => path.includes('end=2026-06-18T00:00:00')).length;
    const calls = ownWindow();
    await settleFor(card, 30 * 60_000);

    expect(ownWindow()).toBeGreaterThan(calls);
  });
});

describe('a calendar Home Assistant cannot read', () => {
  it('is polled by REST at the next refresh, and live again once it pushes events', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.restFails.add('calendar.ben');
    ha.change('calendar.ben', null);
    await settleFor(card, 10);
    // Its last events stay; polling starts, at the entry's own deadline.
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(ha.restCalls()).toBe(0);

    await settleFor(card, 30 * 60_000);
    expect(ha.restCalls('calendar.ben')).toBe(1);
    expect(ha.restCalls('calendar.anna')).toBe(0);
    expect(failureNotice(card)).toContain('calendar.ben');

    ha.restFails.delete('calendar.ben');
    ha.change('calendar.ben', [at(DAY, 15, 'Ben piano')]);
    await settleFor(card, 10);
    expect(failureNotice(card)).toBe('');

    const calls = ha.restCalls();
    await settleFor(card, 2 * 60 * 60_000);
    expect(ha.restCalls()).toBe(calls);
  });

  it('keeps a carried calendar due at its original polling deadline after a live push', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    ha.refused.add('calendar.ben');
    const config = buildConfig({
      entities: ['calendar.anna', 'calendar.ben'],
      days_to_show: 1,
      refresh_interval: 1,
    });
    const card = attach(ha.hass, { refresh_interval: 1 });
    const snapshot = () => EventUtils.readEventSnapshot(ha.hass, config, card._instanceId);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    // Ben's own, by when he answered, which is a little after Anna did.
    const deadline = snapshot()!.lastSuccess!['calendar.ben'] + 60_000;
    expect(deadline - Date.now()).toBeGreaterThan(59_000);
    expect(ha.restCalls('calendar.ben')).toBe(1);

    await settleFor(card, 30_000);
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim, lane 3', 'Ben piano']);
    expect(snapshot()?.nextAttemptAt).toBe(deadline);
    await settleFor(card, deadline - Date.now() - 1);
    expect(snapshot()?.due).toBe(false);
    expect(ha.restCalls('calendar.ben')).toBe(1);

    await settleFor(card, 1);
    expect(snapshot()?.due).toBe(true);
    expect(ha.restCalls('calendar.ben')).toBe(2);
    await settleFor(card, 100);
    expect(snapshot()?.due).toBe(false);
  });

  it('is not asked again before its retry for a change to another calendar', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': null,
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(ha.restCalls('calendar.ben')).toBe(1);

    // Anna changes twice within Ben's first retry delay of a minute.
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(card, 10_000);
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 4')]);
    await settleFor(card, 10_000);

    expect(drawn(card)).toEqual(['Anna swim, lane 4']);
    expect(ha.restCalls('calendar.ben')).toBe(1);

    await settleFor(card, 60_000);
    expect(ha.restCalls('calendar.ben')).toBe(2);
    expect(ha.restCalls('calendar.anna')).toBe(0);
  });
});

describe('a refresh after a write', () => {
  it('asks REST, and draws nothing a subscription held from before', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    const before = ha.open();

    // Written: Home Assistant holds the new event, for REST and any new subscription, and the
    // push to the open one has not arrived yet.
    ha.events['calendar.anna'] = [at(DAY, 14, 'Anna swim'), at(DAY, 17, 'Anna dentist')];

    void card.refreshEvents(EventUtils.advanceWriteGeneration());
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Anna dentist']);
    expect(ha.restCalls('calendar.anna')).toBe(1);
    expect(before.every((sub) => sub.unsubscribed)).toBe(true);
    // Subscribed again, and the new subscription's first push says nothing new.
    expect(ha.open()).toHaveLength(2);
    await settleFor(card, 1000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Anna dentist']);
  });
});

describe('the next day, at midnight', () => {
  it("subscribes for the new day's window and lets the old one go", async () => {
    vi.setSystemTime(new Date(`${DAY}T23:59:00Z`));
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim'), at('2026-06-18', 9, 'Anna school')],
      'calendar.ben': [],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(ha.open().map((sub) => sub.message.start)).toEqual([
      `${DAY}T00:00:00.000Z`,
      `${DAY}T00:00:00.000Z`,
    ]);

    await settleFor(card, 2 * 60_000);

    expect(ha.open().map((sub) => sub.message.start)).toEqual([
      '2026-06-18T00:00:00.000Z',
      '2026-06-18T00:00:00.000Z',
    ]);
    expect(drawn(card)).toEqual(['Anna school']);
    expect(ha.restCalls()).toBe(0);
  });

  it("never stores a polled calendar's events from the day before as the new day's", async () => {
    vi.setSystemTime(new Date(`${DAY}T23:59:00Z`));
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    ha.refused.add('calendar.ben');
    const config = buildConfig({ entities: ['calendar.anna', 'calendar.ben'], days_to_show: 1 });
    const loaded = EventUtils.fetchEventData(ha.hass, config, 'midnight', 'network');
    await vi.advanceTimersByTimeAsync(100);
    await loaded;

    // In the new day's first second Anna's subscription for it pushes, and a `live` load runs
    // before the midnight timer; the fake's REST answers Ben's new day only from now on.
    await vi.advanceTimersByTimeAsync(Date.parse('2026-06-18T00:00:00.300Z') - Date.now());
    ha.events['calendar.ben'] = [at('2026-06-18', 9, 'Ben school')];
    ha.events['calendar.anna'] = [at('2026-06-18', 10, 'Anna swim')];
    const release = Live.hold(
      ha.hass,
      'calendar.anna',
      EventUtils.liveScope(ha.hass, config).window,
    );
    await vi.advanceTimersByTimeAsync(10);
    const live = EventUtils.fetchEventData(ha.hass, config, 'midnight', 'live');
    await vi.advanceTimersByTimeAsync(100);
    await live;

    // The midnight timer's load a second later trusts what the live load stored.
    await vi.advanceTimersByTimeAsync(1000);
    const cached = EventUtils.fetchEventData(ha.hass, config, 'midnight', 'cache');
    await vi.advanceTimersByTimeAsync(100);
    expect((await cached).raw?.map((event) => event.summary)).toEqual(['Anna swim', 'Ben school']);
    release?.(0);
  });
});

describe('a reconnect', () => {
  it('keeps the subscriptions that push again', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.reconnect();
    ha.touch('calendar.anna');
    ha.touch('calendar.ben');
    await settleFor(card, Live.RECONNECT_TIMEOUT + 1000);

    expect(ha.calendarSubscribes()).toBe(2);
    expect(ha.restCalls()).toBe(0);
  });

  it('subscribes again for a calendar that stayed silent after it', async () => {
    // As after a restart of Home Assistant, where subscribing again failed silently.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.events['calendar.ben'] = [at(DAY, 15, 'Ben piano'), at(DAY, 16, 'Ben football')];
    ha.reconnect();
    ha.touch('calendar.anna');
    await settleFor(card, Live.RECONNECT_TIMEOUT + 1000);

    expect(ha.calendarSubscribes()).toBe(3);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Ben football']);
  });
});

describe('a card that leaves the page', () => {
  it('keeps its subscriptions a moment, for the card the editor builds next', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    card.remove();
    await vi.advanceTimersByTimeAsync(1000);
    document.body.appendChild(card);
    await settleFor(card, 100);
    expect(ha.calendarSubscribes()).toBe(2);
    expect(ha.restCalls()).toBe(0);

    card.remove();
    await vi.advanceTimersByTimeAsync(Live.DISCONNECT_LINGER);
    expect(ha.open()).toHaveLength(0);
  });

  it('draws what changed while it was away, its integration reloaded included', async () => {
    // Settings shown: the dashboard is off the page, so no card sees the calendar unloaded. Its
    // subscription goes quiet, bound to the entity that went, and the calendar gains an event.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    card.remove();
    for (const sub of ha.subs) {
      if (sub.message.entity_id === 'calendar.anna') sub.callback = () => undefined;
    }
    ha.events['calendar.anna'] = [at(DAY, 14, 'Anna swim'), at(DAY, 17, 'Anna dentist')];
    await vi.advanceTimersByTimeAsync(20_000);

    document.body.appendChild(card);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Anna dentist']);
  });
});

describe('a Home Assistant before 2026.5', () => {
  it('is asked once per refresh, and polled exactly as before', async () => {
    const live = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [] },
      'unknown_command',
    );
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
    const card = attach(live.hass);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim']);
    expect(warn.mock.calls).toEqual([
      ['Home Assistant cannot push calendar changes; polling instead'],
    ]);
    // Known by then, and said to whoever asks for warnings only later.
    const host = globalThis as { calendarCardProLogLevel?: number };
    host.calendarCardProLogLevel = 0;
    warn.mockClear();
    const quiet = homeAssistant({ 'calendar.anna': [], 'calendar.ben': [] }, 'unknown_command');
    await settleFor(attach(quiet.hass), 100);
    expect(warn).not.toHaveBeenCalled();
    host.calendarCardProLogLevel = 1;
    await settleFor(attach(quiet.hass), 100);
    expect(warn).toHaveBeenCalledOnce();
    delete host.calendarCardProLogLevel;
    warn.mockRestore();

    await settleFor(card, 2 * 60 * 60_000);

    // Asked again at each refresh, in case it was only starting up: one refused command each.
    expect(live.calendarSubscribes()).toBe(5);
    // The first load and four refreshes at the default 30 minutes, two calendars each.
    expect(live.restCalls()).toBe(10);
  });
});

describe('a change after a subscription was replaced', () => {
  it('is drawn, though an earlier change was loaded already', async () => {
    // Ben changes; then his subscription is silent after a reconnect and opened again; then he
    // changes again. Each change has its own number, so the second is not taken for the first.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    ha.change('calendar.ben', [at(DAY, 15, 'Ben piano lesson')]);
    await settleFor(card, 100);

    ha.reconnect();
    ha.touch('calendar.anna');
    await settleFor(card, Live.RECONNECT_TIMEOUT + 1000);
    expect(ha.calendarSubscribes()).toBe(3);

    ha.change('calendar.ben', [at(DAY, 15, 'Ben piano exam')]);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano exam']);
  });
});

describe('a card whose cache entry is gone', () => {
  it('draws a change all the same', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    localStorage.clear();
    EventUtils.clearPageStore();

    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim, lane 3', 'Ben piano']);
    expect(ha.restCalls()).toBe(0);
  });
});

describe('a Home Assistant still starting', () => {
  it('is subscribed to at the next refresh once it knows the command', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(ha.restCalls()).toBe(2);

    ha.answerWith('accept');
    await settleFor(card, 30 * 60_000);
    expect(ha.open()).toHaveLength(2);

    const calls = ha.restCalls();
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim, lane 3']);
    await settleFor(card, 2 * 60 * 60_000);
    expect(ha.restCalls()).toBe(calls);
  });

  it('is subscribed to at once when the connection comes back', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.answerWith('accept');
    ha.reconnect();
    // The next load after it subscribes: here, a return to the tab.
    void card.updateEvents('network');
    await settleFor(card, 100);

    expect(ha.open()).toHaveLength(2);
  });
});

describe('a change while another load is out', () => {
  it('is not taken from that load, which may have read the events before it', async () => {
    // Ben cannot be read by subscription, and slowly by REST. A refresh takes Anna from her
    // subscription and waits on Ben; Anna changes meanwhile.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const first = attach(ha.hass);
    const second = attach(ha.hass);
    await settleFor(second, 100);
    ha.change('calendar.ben', null);
    eventsOf(ha)['calendar.ben'] = [at(DAY, 15, 'Ben piano')];
    ha.readMs['calendar.ben'] = 3000;
    await settleFor(second, 10);

    const loads = vi.spyOn(second, 'updateEvents');
    void first.updateEvents('network');
    await settleFor(first, 100);
    ha.change('calendar.anna', [at(DAY, 14, 'Anna swim, lane 3')]);
    await settleFor(second, 5000);

    // One load, its own: joining the refresh would draw the old events first, and load again.
    expect(loads.mock.calls.filter(([mode]) => mode === 'live')).toHaveLength(1);
    expect(drawn(second)).toEqual(['Anna swim, lane 3', 'Ben piano']);
    expect(drawn(first)).toEqual(['Anna swim, lane 3', 'Ben piano']);
  });
});

describe('a calendar Home Assistant reads slowly', () => {
  it('is drawn from its first push, read once', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    ha.readMs['calendar.ben'] = 12_000;
    const card = attach(ha.hass);
    await settleFor(card, 12_100);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(ha.restCalls()).toBe(0);
  });
});

describe('a calendar that never answers', () => {
  it('counts as failed 30 seconds after the load began, its REST request included', async () => {
    // Subscribed, and silent: the first push waits, then REST is asked, and neither answers.
    // The two waits share one budget, so the card says so after 30 seconds rather than 60.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    ha.readMs['calendar.ben'] = 10 * 60_000;
    const card = attach(ha.hass);

    try {
      await settleFor(card, 29_000);
      expect(card.isLoading).toBe(true);
      expect(drawn(card)).toEqual(['Anna swim']);

      await settleFor(card, 1_100);
      expect(ha.restCalls('calendar.ben')).toBe(1);
      expect(card.isLoading).toBe(false);
      expect(failureNotice(card)).toContain('calendar.ben');
    } finally {
      // Nothing left out for the next case to join, should the budget ever not be shared.
      card.remove();
      await vi.advanceTimersByTimeAsync(Constants.TIMING.CALENDAR_FETCH_TIMEOUT);
    }
  });
});

/** What a fake Home Assistant holds. */
function eventsOf(ha: ReturnType<typeof homeAssistant>): Record<string, Pushed[] | null> {
  return ha.events;
}

describe('a tab whose connection is down', () => {
  it('loads by REST at once, and subscribes when the connection comes back', async () => {
    // A tab hidden for five minutes: Home Assistant's frontend closes its connection. Midnight
    // passes, and the card loads the new day.
    vi.setSystemTime(new Date(`${DAY}T23:59:00Z`));
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim'), at('2026-06-18', 9, 'Anna school')],
      'calendar.ben': [],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    ha.connection.connected = false;

    await settleFor(card, 60_000 + 1000);

    expect(drawn(card)).toEqual(['Anna school']);
    expect(ha.restCalls()).toBe(2);

    ha.connection.connected = true;
    ha.reconnect();
    ha.resubscribeAll();
    await settleFor(card, 100);
    // Yesterday's, let go while the connection was down, are unsubscribed once they push again.
    expect(ha.open().map((sub) => sub.message.start)).toEqual([
      '2026-06-18T00:00:00.000Z',
      '2026-06-18T00:00:00.000Z',
    ]);
  });
});

/** The window of one day from local midnight, as a one-day card asks for it under UTC. */
function dayWindow(day: string): { start: Date; end: Date } {
  const start = new Date(`${day}T00:00:00Z`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

describe('a calendar whose integration was reloaded', () => {
  it('is subscribed to again once its state changes with no push', async () => {
    // The subscription stays bound to the entity the reload removed, and never pushes again.
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    for (const sub of ha.subs) {
      if (sub.message.entity_id === 'calendar.anna') sub.callback = () => undefined;
    }
    const state = (s: string, attributes: Record<string, unknown> = {}) => ({
      entity_id: 'calendar.anna',
      state: s,
      attributes,
    });
    card.hass = { ...ha.hass, states: { 'calendar.anna': state('off') } } as Types.Hass;
    await settleFor(card, 60_000);

    // Unloading it marks the entity unavailable and restored; the new one has the new event.
    ha.events['calendar.anna'] = [at(DAY, 14, 'Anna swim'), at(DAY, 17, 'Anna dentist')];
    card.hass = {
      ...ha.hass,
      states: { 'calendar.anna': state('unavailable', { restored: true }) },
    } as Types.Hass;
    await settleFor(card, Live.STATE_PUSH_TIMEOUT + 1000);

    expect(ha.calendarSubscribes()).toBe(3);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Anna dentist']);
  });
});

/** The browser loses the stored entry, so only the card still holds what it drew. */
const loseStoredEntry = (): void => {
  localStorage.clear();
  EventUtils.clearPageStore();
};

describe('a calendar that empties while another fails', () => {
  /** The date navigation and nothing else in the header. */
  const NAVIGATION = {
    toolbar: {
      show: true,
      navigation: true,
      view_switcher: false,
      add_event: false,
      reset: false,
      refresh: false,
    },
  };
  const TOMORROW = '2026-06-18';

  it('is drawn empty when polled beside a calendar that never loaded', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': null, 'calendar.ben': [at(DAY, 15, 'Ben piano')] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Ben piano']);

    ha.events['calendar.ben'] = [];
    await settleFor(card, 30 * 60_000);

    expect(drawn(card)).toEqual(EMPTY_BESIDE_FAILURE);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('is drawn empty when pushed beside a calendar that never loaded, in one load', async () => {
    // Anna's integration cannot read her calendar: her push carries no events, and REST fails.
    const ha = homeAssistant({ 'calendar.anna': null, 'calendar.ben': [at(DAY, 15, 'Ben piano')] });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Ben piano']);
    const load = vi.spyOn(card, 'updateEvents');

    ha.change('calendar.ben', []);
    await settleFor(card, 1000);

    expect(drawn(card)).toEqual(EMPTY_BESIDE_FAILURE);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(load.mock.calls.filter(([mode]) => mode === 'live')).toHaveLength(1);
  });

  it('is drawn empty on a page after a write, polled, beside the last events of one failing', async () => {
    // A page lives in memory, and a write drops it there, so after one only the card still
    // holds Anna's last events: her calendar fails on the refresh that follows Ben's deleted
    // event.
    const ha = homeAssistant(
      {
        'calendar.anna': [at(TOMORROW, 14, 'Anna swim')],
        'calendar.ben': [at(TOMORROW, 15, 'Ben piano')],
      },
      'unknown_command',
    );
    const card = attach(ha.hass, NAVIGATION);
    await settleFor(card, 100);
    card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    ha.restFails.add('calendar.anna');
    ha.events['calendar.ben'] = [];
    card._refreshAfterWrite({ ids: ['calendar.ben'] });
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('is drawn empty when pushed, beside the last events of one failing that only the card holds', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    // Anna's integration can no longer read her calendar; her last events stay drawn.
    ha.restFails.add('calendar.anna');
    ha.change('calendar.anna', null);
    await settleFor(card, 10);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    loseStoredEntry();

    ha.change('calendar.ben', []);
    await settleFor(card, 1000);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('lets the last events of one failing that only the card holds go after 24 hours', async () => {
    // Two days, so Anna's event, tomorrow afternoon, is still on the card a day later.
    const ha = homeAssistant(
      {
        'calendar.anna': [at(TOMORROW, 14, 'Anna swim')],
        'calendar.ben': [at(TOMORROW, 15, 'Ben piano')],
      },
      'unknown_command',
    );
    const card = attach(ha.hass, { days_to_show: 2 });
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    loseStoredEntry();
    ha.restFails.add('calendar.anna');
    ha.events['calendar.ben'] = [];
    await settleFor(card, 23 * 60 * 60_000);
    expect(drawn(card)).toEqual(['Anna swim']);

    // The bound is read by a load, and Anna is asked for every 30 minutes by now.
    await settleFor(card, 90 * 60_000);
    expect(drawn(card)).toEqual(EMPTY_BESIDE_FAILURE);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('keeps the last events of one failing beside a calendar that still has its own', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [at(DAY, 15, 'Ben piano')] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.restFails.add('calendar.anna');
    await settleFor(card, 30 * 60_000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('draws the last events of one failing once, where the cache holds them', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    ha.restFails.add('calendar.anna');
    ha.change('calendar.anna', null);
    // Polled at the entry's deadline, and failing: until then a push kept her as she was.
    await settleFor(card, 30 * 60_000);
    expect(failureNotice(card)).toContain('calendar.anna');

    ha.change('calendar.ben', []);
    await settleFor(card, 1000);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('is drawn empty when nothing fails', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);

    ha.change('calendar.ben', []);
    await settleFor(card, 1000);

    expect(drawn(card)).toEqual(['Anna swim']);
    expect(failureNotice(card)).toBe('');
  });
});

describe('a calendar that fails while another answers with events', () => {
  const TOMORROW = '2026-06-18';

  it('keeps the last events of one failing that only the card holds, polled', async () => {
    // Both at two: drawn in the order the configuration lists them, as when both answered.
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [at(DAY, 14, 'Ben piano')] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    loseStoredEntry();
    ha.restFails.add('calendar.anna');
    ha.events['calendar.ben'] = [at(DAY, 14, 'Ben piano'), at(DAY, 16, 'Ben chess')];
    await settleFor(card, 30 * 60_000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Ben chess']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('keeps them when another pushes, in one load', async () => {
    const ha = homeAssistant({
      'calendar.anna': [at(DAY, 14, 'Anna swim')],
      'calendar.ben': [at(DAY, 15, 'Ben piano')],
    });
    const card = attach(ha.hass);
    await settleFor(card, 100);
    // Anna's integration can no longer read her calendar; her last events stay drawn.
    ha.restFails.add('calendar.anna');
    ha.change('calendar.anna', null);
    await settleFor(card, 10);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    loseStoredEntry();
    const load = vi.spyOn(card, 'updateEvents');

    ha.change('calendar.ben', [at(DAY, 15, 'Ben piano'), at(DAY, 16, 'Ben chess')]);
    await settleFor(card, 1000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Ben chess']);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(load.mock.calls.filter(([mode]) => mode === 'live')).toHaveLength(1);
  });

  it('draws each failing calendar once, from the cache where it holds it and the card where not', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [at(DAY, 15, 'Ben piano')] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);

    // Ben fails once the stored entry is gone: only the card holds his last events, and the
    // entry written then holds Anna's.
    loseStoredEntry();
    ha.restFails.add('calendar.ben');
    await settleFor(card, 30 * 60_000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    // Anna fails as well: the cache carries her, and the card keeps Ben.
    ha.restFails.add('calendar.anna');
    await settleFor(card, 30 * 60_000);

    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(failureNotice(card)).toContain('calendar.ben');
  });

  it('never refills one failing whose last answer, read by another card, held no events', async () => {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [at(DAY, 15, 'Ben piano')] },
      'unknown_command',
    );
    const card = attach(ha.hass);
    await settleFor(card, 100);
    // Another card on the same calendars and days, which shares this card's cache entry.
    const other = attach(ha.hass);
    await settleFor(other, 100);

    // Both events are deleted, and the other card's refresh reads that: the shared entry now
    // holds Anna's and Ben's last answers, both empty, while this card still draws both.
    ha.events['calendar.anna'] = [];
    ha.events['calendar.ben'] = [];
    void other.refreshEvents();
    await settleFor(other, 100);
    expect(drawn(other)).not.toContain('Anna swim');
    expect(drawn(other)).not.toContain('Ben piano');
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    ha.restFails.add('calendar.anna');
    void card.refreshEvents();
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(EMPTY_BESIDE_FAILURE);
    expect(failureNotice(card)).toContain('calendar.anna');
  });

  it('lets the last events of one failing that only the card holds go after 24 hours', async () => {
    // Two days, so Anna's event, tomorrow afternoon, is still on the card a day later.
    const ha = homeAssistant(
      {
        'calendar.anna': [at(TOMORROW, 14, 'Anna swim')],
        'calendar.ben': [at(TOMORROW, 15, 'Ben piano')],
      },
      'unknown_command',
    );
    const card = attach(ha.hass, { days_to_show: 2 });
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    loseStoredEntry();
    ha.restFails.add('calendar.anna');
    ha.events['calendar.ben'] = [at(TOMORROW, 15, 'Ben piano'), at(TOMORROW, 16, 'Ben chess')];
    await settleFor(card, 23 * 60 * 60_000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano', 'Ben chess']);

    // The bound is read by a load, and Anna is asked for every 30 minutes by now.
    await settleFor(card, 90 * 60_000);
    expect(drawn(card)).toEqual(['Ben piano', 'Ben chess']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });
});

describe('a calendar that fails on a refresh drawing the others as they answer', () => {
  const TOMORROW = '2026-06-18';
  /** The legend and nothing else in the header. */
  const LEGEND = {
    toolbar: {
      show: true,
      legend: true,
      navigation: false,
      view_switcher: false,
      add_event: false,
      reset: false,
      refresh: false,
    },
  };

  /** The filter toggles a profile: Anna's calendar's, named for its object id. */
  type LegendCard = CardUnderTest & {
    _calendarFilter: { toggleCalendar(id: string): void };
  };

  /**
   * A card drawing Anna's event, with Anna then hidden in the legend: the card still holds her
   * events and draws none, so the next refresh draws each calendar as it answers. By then the
   * stored entry is lost, Ben has an event and answers first, and Anna fails after him.
   */
  async function annaHiddenBenFirst(): Promise<{
    card: LegendCard;
    ha: ReturnType<typeof homeAssistant>;
  }> {
    const ha = homeAssistant(
      { 'calendar.anna': [at(DAY, 14, 'Anna swim')], 'calendar.ben': [] },
      'unknown_command',
    );
    const card = attach(ha.hass, LEGEND) as LegendCard;
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim']);
    card._calendarFilter.toggleCalendar('profile:anna');
    await card.updateComplete;
    expect(drawn(card)).toEqual(['✓ No events']);

    loseStoredEntry();
    ha.events['calendar.ben'] = [at(DAY, 15, 'Ben piano')];
    ha.readMs['calendar.ben'] = 5;
    ha.readMs['calendar.anna'] = 50;
    ha.restFails.add('calendar.anna');
    return { card, ha };
  }

  it('keeps the last events of one failing that only the card holds, once another was drawn', async () => {
    const { card } = await annaHiddenBenFirst();

    void card.refreshEvents();
    // Ben has answered and is drawn; Anna is still out.
    await settleFor(card, 20);
    expect(drawn(card)).toEqual(['Ben piano']);
    expect(card.isLoading).toBe(true);
    await settleFor(card, 100);
    expect(card.isLoading).toBe(false);
    expect(failureNotice(card)).toContain('calendar.anna');

    card._calendarFilter.toggleCalendar('profile:anna');
    await card.updateComplete;
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });

  it('keeps them when a second refresh replaces the first after another was drawn', async () => {
    const { card } = await annaHiddenBenFirst();

    void card.refreshEvents();
    await settleFor(card, 20);
    expect(drawn(card)).toEqual(['Ben piano']);
    // What is drawn now is only what answered the first refresh, which the second replaces.
    void card.refreshEvents();
    await settleFor(card, 100);
    expect(card.isLoading).toBe(false);
    expect(failureNotice(card)).toContain('calendar.anna');

    card._calendarFilter.toggleCalendar('profile:anna');
    await card.updateComplete;
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);
  });

  it('lets them go 24 hours after they loaded, though another was drawn since', async () => {
    // Three days, so Anna's event, the day after tomorrow, is still on the card a day later.
    const IN_TWO_DAYS = '2026-06-19';
    const ha = homeAssistant(
      { 'calendar.anna': [at(IN_TWO_DAYS, 14, 'Anna swim')], 'calendar.ben': [] },
      'unknown_command',
    );
    const card = attach(ha.hass, { ...LEGEND, days_to_show: 3 }) as LegendCard;
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim']);
    card._calendarFilter.toggleCalendar('profile:anna');
    await card.updateComplete;
    expect(drawn(card)).not.toContain('Anna swim');

    // The device sleeps for 25 hours: the clock moves on, and no timer fires meanwhile.
    vi.setSystemTime(Date.now() + 25 * 60 * 60_000);
    loseStoredEntry();
    ha.events['calendar.ben'] = [at(IN_TWO_DAYS, 15, 'Ben piano')];
    ha.readMs['calendar.ben'] = 5;
    ha.readMs['calendar.anna'] = 50;
    ha.restFails.add('calendar.anna');

    void card.refreshEvents();
    await settleFor(card, 20);
    expect(drawn(card)).toEqual(['Ben piano']);
    await settleFor(card, 100);
    expect(card.isLoading).toBe(false);
    expect(failureNotice(card)).toContain('calendar.anna');

    card._calendarFilter.toggleCalendar('profile:anna');
    await card.updateComplete;
    expect(drawn(card)).toEqual(['Ben piano']);
  });

  it('never keeps the events drawn for other dates', async () => {
    // Home draws today; the page for tomorrow is another query, loaded as it answers since none
    // of its days is on screen. Anna's event tomorrow came with home's load, and is not kept.
    const ha = homeAssistant(
      {
        'calendar.anna': [at(DAY, 14, 'Anna swim'), at(TOMORROW, 14, 'Anna tennis')],
        'calendar.ben': [],
      },
      'unknown_command',
    );
    const card = attach(ha.hass, {
      toolbar: { ...LEGEND.toolbar, legend: false, navigation: true },
    });
    await settleFor(card, 100);
    expect(drawn(card)).toEqual(['Anna swim']);

    loseStoredEntry();
    ha.events['calendar.ben'] = [at(TOMORROW, 15, 'Ben piano')];
    ha.readMs['calendar.ben'] = 5;
    ha.readMs['calendar.anna'] = 50;
    ha.restFails.add('calendar.anna');
    card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settleFor(card, 20);
    expect(drawn(card)).toEqual(['Ben piano']);
    await settleFor(card, 100);

    expect(card.isLoading).toBe(false);
    expect(drawn(card)).toEqual(['Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
  });
});

describe('failing calendars whose last events loaded at different times', () => {
  const TOMORROW = '2026-06-18';

  /**
   * A card drawing Anna's events as the cache carried them, nearly a day old, beside Ben's,
   * loaded within the last 30 minutes, with the stored entry then lost and Ben failing as well.
   */
  async function annaOldBenNew(): Promise<{
    card: CardUnderTest;
    ha: ReturnType<typeof homeAssistant>;
  }> {
    // Two days, so their events, tomorrow afternoon, are still on the card a day later.
    const ha = homeAssistant(
      {
        'calendar.anna': [at(TOMORROW, 14, 'Anna swim')],
        'calendar.ben': [at(TOMORROW, 15, 'Ben piano')],
      },
      'unknown_command',
    );
    const card = attach(ha.hass, { days_to_show: 2 });
    await settleFor(card, 100);
    ha.restFails.add('calendar.anna');
    await settleFor(card, 23 * 60 * 60_000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    loseStoredEntry();
    ha.restFails.add('calendar.ben');
    return { card, ha };
  }

  it('lets each go 24 hours after its own events loaded, not after the oldest drawn', async () => {
    const { card } = await annaOldBenNew();

    // Both failing, and only the card holds either: both are kept while Anna's are young enough.
    await settleFor(card, 30 * 60_000);
    expect(drawn(card)).toEqual(['Anna swim', 'Ben piano']);

    // Anna's are past 24 hours by the loads in this stretch; Ben's are about two hours old.
    await settleFor(card, 90 * 60_000);
    expect(drawn(card)).toEqual(['Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(failureNotice(card)).toContain('calendar.ben');
  });

  it('keeps the young ones when the card comes back after the old ones are past 24 hours', async () => {
    const { card } = await annaOldBenNew();
    card.remove();

    await settleFor(card, 90 * 60_000);
    document.body.appendChild(card);
    // Before the load lands: Anna's are no longer drawn, Ben's still are.
    await settleFor(card, 0);
    expect(drawn(card)).toEqual(['Ben piano']);
    await settleFor(card, 100);

    expect(drawn(card)).toEqual(['Ben piano']);
    expect(failureNotice(card)).toContain('calendar.anna');
    expect(failureNotice(card)).toContain('calendar.ben');
  });
});
