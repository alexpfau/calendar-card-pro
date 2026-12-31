import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  readingLanded,
  readingPressed,
  recordingReading,
  stopReadingTrace,
} from '../src/rendering/reading-trace';

describe('the opt-in reading trace', () => {
  const getter = () => 0;
  const setter = vi.fn<(top: number) => void>();
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  let original: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('calendarCardProDebug', { reading: true });
    original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get: getter,
      set: setter,
    });
  });

  afterEach(() => {
    stopReadingTrace(root);
    if (original) Object.defineProperty(Element.prototype, 'scrollTop', original);
    else Reflect.deleteProperty(Element.prototype, 'scrollTop');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('restores the original setter on disconnect of the traced card only', () => {
    readingPressed(root);
    expect(recordingReading(root)).toBe(true);
    expect(Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')?.set).not.toBe(setter);
    stopReadingTrace(document.createDocumentFragment());
    expect(recordingReading(root)).toBe(true);
    stopReadingTrace(root);
    expect(recordingReading(root)).toBe(false);
    expect(Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')?.set).toBe(setter);
  });

  it('restores the setter even when a hidden document never delivers another frame', () => {
    readingPressed(root);
    readingLanded(root);
    expect(recordingReading(root)).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(recordingReading(root)).toBe(false);
    expect(Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')?.set).toBe(setter);
  });
});
