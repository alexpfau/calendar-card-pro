import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FROZEN_NOW, buildConfig } from './fixtures';
import { memoryStorage } from './memory-storage';

/**
 * The grid view's now-line repaint.
 *
 * The line is the only thing on the card that goes stale purely with the passage of
 * time — everything else changes when `hass` does — so it needs a timer, and a timer is
 * the kind of thing that leaks. What is pinned here is therefore mostly about *not*
 * running: a list card must pay nothing, a hidden tab must pay nothing, and a
 * disconnected card must leave nothing behind.
 *
 * The interval count is read off `vi.getTimerCount()` rather than by spying on
 * `setInterval`, because the card owns several timers and a spy would need to know which
 * one it caught. Comparing the count *between* two states isolates the one under test
 * without naming it.
 */

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  isInitialLoad: boolean;
  updateComplete: Promise<boolean>;
  requestUpdate(): void;
  _grid: {
    nowLineTimerId: number | null;
    nowLineDayKey: string | null;
    wantsNowLine: boolean;
    syncNowLineTimer(): void;
    tickNowLine(): void;
  };
  _lastUpdateTime: number;
  updateEvents(mode?: string | boolean): Promise<void>;
}

function card(config: Record<string, unknown> = {}): CardUnderTest {
  const element = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  element.setConfig(buildConfig({ entities: ['calendar.personal'], ...config }));
  element.isInitialLoad = false;
  return element;
}

/** Mount, let the first update settle, and hand the card back. */
async function mounted(config: Record<string, unknown> = {}): Promise<CardUnderTest> {
  const element = card(config);
  document.body.appendChild(element);
  await element.updateComplete;
  return element;
}

// A fresh cache per test; see `memory-storage.ts`.
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the timer runs only where there is a line to move', () => {
  it('does not run in list view', async () => {
    const element = await mounted({ view: 'list' });

    expect(element._grid.wantsNowLine).toBe(false);
    expect(element._grid.nowLineTimerId).toBeNull();
  });

  it('does not run in column view', async () => {
    const element = await mounted({ view: 'column' });

    expect(element._grid.nowLineTimerId).toBeNull();
  });

  it('runs in grid view', async () => {
    const element = await mounted({ view: 'grid' });

    expect(element._grid.wantsNowLine).toBe(true);
    expect(element._grid.nowLineTimerId).not.toBeNull();
  });

  // Starting a timer for a card that cannot display a line would make it pay a repaint a
  // minute for nothing — the same waste as running it in list view, one option deeper.
  it('does not run when the line is switched off', async () => {
    const element = await mounted({ view: 'grid', time_grid: { show_now_line: false } });

    expect(element._grid.wantsNowLine).toBe(false);
    expect(element._grid.nowLineTimerId).toBeNull();
  });
});

describe('the timer is released', () => {
  it('stops when the card is disconnected', async () => {
    const element = await mounted({ view: 'grid' });
    expect(element._grid.nowLineTimerId).not.toBeNull();

    element.remove();

    expect(element._grid.nowLineTimerId).toBeNull();
  });

  // Lit does not cancel an update scheduled before the element left the document, so
  // `updated()` can still call `_grid.syncNowLineTimer` after `disconnectedCallback` stopped
  // the interval. Without an `isConnected` guard that path re-opens the timer on a
  // detached card — the same leak shape `_syncEntityColors` already guards against.
  it('does not restart the timer when sync runs after disconnect', async () => {
    const element = await mounted({ view: 'grid' });
    expect(element._grid.nowLineTimerId).not.toBeNull();

    element.remove();
    expect(element._grid.nowLineTimerId).toBeNull();

    element._grid.syncNowLineTimer();

    expect(
      element._grid.nowLineTimerId,
      'updated() after detach must not re-arm the line',
    ).toBeNull();
  });

  it('stops while the tab is hidden and restarts when it returns', async () => {
    const element = await mounted({ view: 'grid' });
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    visibility.mockReturnValue('hidden');
    element._grid.syncNowLineTimer();
    expect(element._grid.nowLineTimerId, 'a hidden tab must not repaint').toBeNull();

    visibility.mockReturnValue('visible');
    element._grid.syncNowLineTimer();
    expect(element._grid.nowLineTimerId).not.toBeNull();

    visibility.mockRestore();
  });

  it('does not stack a second interval on repeated syncs', async () => {
    const element = await mounted({ view: 'grid' });
    const first = element._grid.nowLineTimerId;

    element._grid.syncNowLineTimer();
    element._grid.syncNowLineTimer();

    expect(element._grid.nowLineTimerId).toBe(first);
  });

  it('leaves no timer behind after disconnect', async () => {
    const element = await mounted({ view: 'grid' });
    const withCard = vi.getTimerCount();

    element.remove();

    expect(vi.getTimerCount()).toBeLessThan(withCard);
  });
});

describe('midnight', () => {
  // A plain repaint at midnight is wrong in a way that is easy to miss: every day header
  // is a day stale, "today" has moved to a different column, and the line would be drawn
  // at the top of a column that is no longer today. Only loading again fixes that. The load
  // goes through the cache, which fetches when the window moved and nothing stored the new
  // one yet; `midnight-window.test.ts` counts the requests.
  it('loads again rather than repainting when the local day rolls over', async () => {
    const element = await mounted({ view: 'grid' });
    const update = vi.spyOn(element, 'updateEvents').mockResolvedValue();
    const repaint = vi.spyOn(element, 'requestUpdate');

    element._grid.nowLineDayKey = '2026-06-16';
    element._grid.tickNowLine();

    expect(update, 'a rollover must load again').toHaveBeenCalledWith('cache');
    expect(repaint, 'and must not merely repaint').not.toHaveBeenCalled();

    update.mockRestore();
    repaint.mockRestore();
  });

  it('repaints without refetching on an ordinary tick', async () => {
    const element = await mounted({ view: 'grid' });
    const update = vi.spyOn(element, 'updateEvents').mockResolvedValue();
    const repaint = vi.spyOn(element, 'requestUpdate');

    element._grid.tickNowLine();

    expect(repaint).toHaveBeenCalled();
    expect(update, 'no rollover, so nothing to refetch').not.toHaveBeenCalled();

    update.mockRestore();
    repaint.mockRestore();
  });

  it('records the new day so a rollover fires once, not on every tick after it', async () => {
    const element = await mounted({ view: 'grid' });
    const update = vi.spyOn(element, 'updateEvents').mockResolvedValue();

    element._grid.nowLineDayKey = '2026-06-16';
    element._grid.tickNowLine();
    element._grid.tickNowLine();

    expect(update).toHaveBeenCalledTimes(1);

    update.mockRestore();
  });

  it('loads again when a hidden tab returns just after midnight', async () => {
    vi.setSystemTime(new Date(2026, 5, 17, 23, 59, 30));
    const element = await mounted({ view: 'grid' });
    const update = vi.spyOn(element, 'updateEvents').mockResolvedValue();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    element._lastUpdateTime = Date.now();
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));

    vi.setSystemTime(new Date(2026, 5, 18, 0, 0, 10));
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));

    expect(update, 'returning on a new local day must load again').toHaveBeenCalledWith('cache');

    visibility.mockRestore();
    update.mockRestore();
  });
});

describe('the repaint lands on the minute', () => {
  // The pill on the axis reads the time, so a repaint at some point inside the minute would show
  // the last one for up to a minute more.
  it('fires as each minute begins, however far into one the card mounted', async () => {
    vi.setSystemTime(new Date(2026, 5, 17, 10, 0, 50, 800));
    const element = await mounted({ view: 'grid' });
    const tick = vi.spyOn(element._grid, 'tickNowLine');

    await vi.advanceTimersByTimeAsync(9_199);
    expect(tick, 'still 10:00').not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(tick, 'at 10:01:00.000').toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(tick, 'at 10:02:00.000').toHaveBeenCalledTimes(2);

    tick.mockRestore();
  });

  it('fires no tick once the card is disconnected, and one a minute again once it returns', async () => {
    // The timer count alone cannot show this: disconnecting clears other timers too.
    vi.setSystemTime(new Date(2026, 5, 17, 10, 0, 30));
    const element = await mounted({ view: 'grid' });
    const tick = vi.spyOn(element._grid, 'tickNowLine');

    element.remove();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(tick).not.toHaveBeenCalled();

    document.body.appendChild(element);
    element.requestUpdate();
    await element.updateComplete;
    expect(element._grid.nowLineTimerId).not.toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).toHaveBeenCalledTimes(1);

    tick.mockRestore();
  });

  it('arms one timer again after each tick, never a second', async () => {
    const element = await mounted({ view: 'grid' });
    // What the card reports of its configuration once it has drawn.
    await vi.advanceTimersByTimeAsync(0);
    const armed = vi.getTimerCount();

    await vi.advanceTimersByTimeAsync(3 * 60_000);

    expect(element._grid.nowLineTimerId).not.toBeNull();
    expect(vi.getTimerCount()).toBe(armed);
  });
});
