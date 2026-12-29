/**
 * Whether the card is on a phone, and who hears of it (`utils/media.ts`): one listener for all of them,
 * there while anybody asks, and told only as the answer changes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isPhone, onPhoneChange } from '../src/utils/media';

type Size = readonly [width: number, height: number];

/** A page this large, on a screen of these sides, in a window of its size or this one, as a browser tells. */
function page([width, height]: Size, screen: Size, around: Size = [width, height]): void {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('outerWidth', around[0]);
  vi.stubGlobal('outerHeight', around[1]);
  vi.stubGlobal('screen', { width: screen[0], height: screen[1] });
  window.dispatchEvent(new Event('resize'));
}

/** A window this wide, as high as its screen. */
const size = (width: number, screen: Size = [1920, 1080]) => page([width, screen[1]], screen);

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

  /** What a folding iPhone names as its screen, folded or not and however it is held. */
  const OUTER: Size = [466, 678];

  it.each<[string, boolean, Size, Size?, Size?]>([
    ['folded', true, [466, 678]],
    ['folded, on its side', true, [678, 466]],
    ['unfolded', false, [951, 669]],
    ['unfolded, upright', false, [669, 951]],
    [
      'unfolded in Safari, whose bars leave less than a phone’s line',
      false,
      [951, 585],
      [951, 669],
    ],
    ['unfolded, a keyboard on the page', false, [951, 337], [951, 669]],
    ['unfolded, beside another app', true, [470, 669]],
    ['unfolded, beside a narrow one', false, [630, 669]],
    ['unfolded, in a low frame', false, [630, 350], [951, 669]],
    ['an Android one, which names its inner screen', false, [841, 673], undefined, [841, 673]],
  ])('that folds is one by its window, where that is no window of its screen: %s', (...given) => {
    const [, phone, inner, around, screen = OUTER] = given;
    page(inner, screen, around);
    expect(isPhone()).toBe(phone);
  });

  it.each<[string, Size, Size, Size]>([
    ['a page zoomed out', [780, 1688], [390, 844], [390, 844]],
    ['one on its side', [1126, 520], [844, 390], [390, 844]],
    ['a pixel of rounding', [846, 391], [846, 391], [390, 844]],
    ['a browser that says nothing of its window', [1126, 520], [0, 0], [390, 844]],
    ['a browser that says one side of its screen', [844, 390], [844, 390], [390, 0]],
  ])('is one still with %s', (_name, inner, around, screen) => {
    page(inner, screen, around);
    expect(isPhone()).toBe(true);
  });

  it('is told of nothing as only its page gets lower, as under a keyboard', () => {
    const heard = vi.fn();
    page([630, 669], OUTER, [630, 669]);
    const stop = onPhoneChange(heard);
    for (const height of [469, 468, 337, 669]) page([630, height], OUTER, [630, 669]);
    expect([heard.mock.calls.length, isPhone()]).toEqual([0, false]);
    stop();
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
    const [open, folded]: Size[] = [
      [951, 669],
      [678, 466],
    ];
    size(951, open);
    const heard = vi.fn();
    const stop = onPhoneChange(heard);
    page(folded, open);
    vi.stubGlobal('screen', { width: 466, height: 678 });
    expect(heard).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(heard).toHaveBeenCalledTimes(1);
    // Nothing is looked at once nobody asks.
    size(951, open);
    expect(heard).toHaveBeenCalledTimes(2);
    page(folded, open);
    vi.stubGlobal('screen', { width: 466, height: 678 });
    stop();
    vi.advanceTimersByTime(250);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
