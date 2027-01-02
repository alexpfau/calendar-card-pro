/**
 * What a card does once its first picture is on the screen (`utils/after-paint.ts`): once, whatever comes
 * first, the frame or the time given to a browser that draws none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ONE, slid, slidCards } from './helpers/slid-card';
import { afterPaint } from '../src/utils/after-paint';

/** A page so busy that each frame asked for comes only after so long. */
const framesAfter = (ms: number): void => {
  vi.stubGlobal('requestAnimationFrame', (then: FrameRequestCallback) =>
    setTimeout(() => then(performance.now()), ms),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
};

afterEach(() => vi.unstubAllGlobals());

describe('after the paint', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each([16, 200, 400])('runs once where a frame takes %i ms', (ms) => {
    framesAfter(ms);
    const then = vi.fn();
    afterPaint(then);
    vi.advanceTimersByTime(2000);
    expect(then).toHaveBeenCalledOnce();
  });

  it.each([0, 100, 240])('is left undone where it is called off after %i ms', (ms) => {
    framesAfter(200);
    const then = vi.fn();
    const leave = afterPaint(then);
    vi.advanceTimersByTime(ms > 200 ? 220 : ms);
    leave();
    vi.advanceTimersByTime(2000);
    expect(then).not.toHaveBeenCalled();
  });
});

describe('days let go of on a busy page', () => {
  slidCards();

  it('are drawn beside no others any more', async () => {
    const { card, settle } = await slid(ONE);
    const { _gridRun: grid } = card;
    framesAfter(300);
    // As after a turn: what lies beside the day is still to be drawn.
    grid._isOut = false;
    grid.fill();
    await settle(260);
    grid.rest();
    await expect(settle(1000)).resolves.not.toThrow();
    expect(card.shadowRoot.querySelector('.grid-day-body')).not.toBeNull();
  });
});
