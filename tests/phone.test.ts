/**
 * Whether the card is on a phone, and who hears of it (`utils/media.ts`): one listener for all of them,
 * there while anybody asks, and told only as the answer changes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isPhone, onPhoneChange } from '../src/utils/media';

/** A window this wide on a screen of these sides, as a browser tells of it. */
function size(width: number, screen: readonly [number, number] = [1920, 1080]): void {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('screen', { width: screen[0], height: screen[1] });
  window.dispatchEvent(new Event('resize'));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a phone', () => {
  it.each<[string, number, [number, number], boolean]>([
    ['a phone', 390, [390, 844], true],
    ['one on its side', 844, [844, 390], true],
    ['a tablet', 820, [820, 1180], false],
    ['a narrow window on a desktop', 599, [1920, 1080], true],
    ['one a pixel wider', 600, [1920, 1080], false],
    ['a wall tablet of the smallest kind', 1024, [1024, 600], false],
    ['a tablet with another app beside the window', 507, [1180, 820], true],
    ['a screen that says nothing yet', 1280, [0, 0], false],
  ])('is told by the shorter side of the screen or the window’s width: %s', (_name, ...given) => {
    const [width, screen, phone] = given;
    size(width, screen);
    expect(isPhone()).toBe(phone);
  });

  it('is told of as the answer changes, over one listener, which goes with the last who asked', () => {
    size(1000);
    const [added, removed] = [
      vi.spyOn(window, 'addEventListener'),
      vi.spyOn(window, 'removeEventListener'),
    ];
    const listeners = () => [added, removed].map((spy) => spy.mock.calls.length);
    const [one, other] = [vi.fn(), vi.fn()];
    const stop = [one, other].map(onPhoneChange);
    expect(listeners()).toEqual([1, 0]);
    size(601);
    expect(one).not.toHaveBeenCalled();
    size(599);
    size(400);
    expect([one, other].map((each) => each.mock.calls.length)).toEqual([1, 1]);
    stop[0]();
    stop[0]();
    size(700);
    expect([one, other].map((each) => each.mock.calls.length)).toEqual([1, 2]);
    expect(listeners()).toEqual([1, 0]);
    stop[1]();
    expect(listeners()).toEqual([1, 1]);
    size(400);
    expect(other).toHaveBeenCalledTimes(2);
    // Who asks later starts from what the window is by then.
    const late = vi.fn();
    const stopLate = onPhoneChange(late);
    size(410);
    expect(late).not.toHaveBeenCalled();
    stopLate();
    vi.restoreAllMocks();
  });

  it('is told of where the browser says the screen’s new size only after the window’s', () => {
    vi.useFakeTimers();
    size(599, [599, 900]);
    const heard = vi.fn();
    const stop = onPhoneChange(heard);
    size(700, [599, 900]);
    vi.stubGlobal('screen', { width: 700, height: 900 });
    expect(heard).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(heard).toHaveBeenCalledTimes(1);
    // Nothing is looked at once nobody asks.
    size(500, [700, 900]);
    expect(heard).toHaveBeenCalledTimes(2);
    size(700, [500, 900]);
    vi.stubGlobal('screen', { width: 700, height: 900 });
    stop();
    vi.advanceTimersByTime(250);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
