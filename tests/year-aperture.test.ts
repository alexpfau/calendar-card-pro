import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { newGapLayer } from '../src/rendering/gap-motion';
import { YearAperture, isExactYearMonth } from '../src/rendering/year-aperture';

const first = new Date(2026, 3, 1);

describe('Year aperture preparation', () => {
  let card: HTMLElement;
  let root: ShadowRoot;
  let area: HTMLElement;
  let name: HTMLButtonElement & { calendarCardYearMonth?: number };
  let frames: FrameRequestCallback[];
  let now: number;
  let outerHeight: number;
  let animate: ReturnType<typeof vi.fn>;
  let finish: Array<() => void>;

  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    outerHeight = 650;
    frames = [];
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => delete frames[id - 1]);
    vi.stubGlobal(
      'Animation',
      class {
        updatePlaybackRate(): void {}
      },
    );
    Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 0 } });
    finish = [];
    animate = vi.fn(() => ({
      cancel: vi.fn(),
      updatePlaybackRate: vi.fn(),
      finished: new Promise<void>((resolve) => finish.push(resolve)),
    }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    const host = document.createElement('div');
    root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [new CSSStyleSheet()];
    card = document.createElement('ha-card');
    area = document.createElement('div');
    area.className = 'content-container';
    area.innerHTML = `<div class="year-track"><div class="year-month">
      <button type="button">April</button></div><div class="year-month later">May</div></div>`;
    name = area.querySelector('button')!;
    name.calendarCardYearMonth = first.getTime();
    card.append(area);
    root.append(card);
    document.body.append(host);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === card) return new DOMRect(0, 0, 900, outerHeight);
      if (this.matches('.later')) return new DOMRect(0, 200, 900, 100);
      if (this.matches('.year-month')) return new DOMRect(0, 100, 900, 100);
      if (this.matches('button')) return new DOMRect(0, 100, 80, 22);
      return new DOMRect(0, 50, 900, 600);
    });
  });

  afterEach(() => {
    root.host.remove();
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    Reflect.deleteProperty(document, 'timeline');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function setup() {
    const visit = {};
    const aperture = new YearAperture({
      root: () => root,
      name: () => name,
      days: () => [],
      layer: newGapLayer,
      stable: () => 'white',
    });
    aperture.drawn({ into: false, date: first, visit, ready: true });
    frames.shift()!(now);
    await vi.advanceTimersByTimeAsync(0);
    const open = () =>
      aperture.request({ into: true, date: first, visit, name, deadline: 120 }, true);
    const month = () => {
      area.innerHTML = `<div class="month-container"><div class="month-weekdays"
        style="visibility:visible">Mon Tue Wed Thu Fri Sat Sun</div></div>`;
      aperture.drawn({ into: true, date: first, visit, ready: true });
    };
    return { aperture, open, month, visit };
  }

  it('puts the Month body behind the Year groups and releases both on a visible update', async () => {
    const { aperture, open, month } = await setup();
    open();
    expect(area.style.opacity).toBe('0');
    month();
    const layer = card.querySelector<HTMLElement>('.gap-copies')!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    frames.shift()!(now);
    expect(animate).toHaveBeenCalledTimes(4);
    const copies = Array.from(layer.shadowRoot!.children).filter(
      (node) => node.localName === 'div',
    );
    expect(copies.map((node) => node.textContent?.trim())).toEqual([
      'Mon Tue Wed Thu Fri Sat Sun',
      'AprilMay',
    ]);
    const weekdays = area.querySelector('.month-weekdays')!;
    const probe = document.createElement('span');
    probe.dataset.probe = '';
    weekdays.append(probe);
    probe.remove();
    area.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
    weekdays.textContent = 'Mo Tu We Th Fr Sa Su';
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    expect(layer.isConnected).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('releases a copy once the native scroll position actually moves', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    frames.shift()!(now);
    area.scrollTop = 40;
    area.dispatchEvent(new Event('scroll'));
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('reverses the same effects and releases the restored Year only after the last one', async () => {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    open();
    month();
    frames.shift()!(now);
    const layer = card.querySelector('.gap-copies');
    const played = animate.mock.results.map(({ value }) => value);
    now = 110;
    aperture.request({ into: false, date: first, visit, deadline: 230 }, true);
    area.replaceChildren(track);
    aperture.drawn({ into: false, date: first, visit, ready: true });
    expect(card.querySelector('.gap-copies')).toBe(layer);
    expect(animate).toHaveBeenCalledTimes(4);
    for (const effect of played) expect(effect.updatePlaybackRate).toHaveBeenCalledWith(-1);
    for (const done of finish.slice(0, -1)) done();
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
    finish[finish.length - 1]();
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('does not start playback if the ready endpoint misses its frame deadline', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    expect(aperture.runs).toBe(true);
    now = 121;
    frames.shift()!(now);
    expect(animate).not.toHaveBeenCalled();
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('reveals the native Month without playback when its outer size is incompatible', async () => {
    const { aperture, open, month } = await setup();
    open();
    outerHeight -= 20;
    month();
    expect(animate).not.toHaveBeenCalled();
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('rejects the neighboring month that Dates can return as a focus target', async () => {
    const dates = name.parentElement!;
    dates.className = 'year-dates-month';
    Object.assign(dates, { calendarCardYearMonth: '2026-5' });
    expect(isExactYearMonth(dates, name, first)).toBe(false);
    const { aperture, open } = await setup();
    open();
    expect(aperture.runs).toBe(false);
    expect(card.querySelector('.gap-copies')).toBeNull();
  });
});
