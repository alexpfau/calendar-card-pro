import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { newGapLayer } from '../src/rendering/gap-motion';
import { YearAperture, changesInk, isExactYearMonth } from '../src/rendering/year-aperture';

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
    const month = (scrollTop = 0, form = 'month-container') => {
      area.innerHTML = `<div class="${form}"><div class="month-weekdays"
        style="visibility:visible">Mon Tue Wed Thu Fri Sat Sun</div></div>`;
      area.scrollTop = scrollTop;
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

  /** Opens a Month scrolled to 40, goes Back to Year, and Forward again to the Month given. */
  async function backAndForward(scrollTop: number, form?: string) {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    open();
    month(40);
    frames.shift()!(now);
    now = 50;
    aperture.request({ into: false, date: first, visit, deadline: 170 }, true);
    area.replaceChildren(track);
    area.scrollTop = 0;
    aperture.drawn({ into: false, date: first, visit, ready: true });
    expect(aperture.runs).toBe(true);
    now = 80;
    aperture.request({ into: true, date: first, visit, name, deadline: 200 }, true);
    month(scrollTop, form);
    return aperture;
  }

  it('hands a reversed shot back to a Month that looks as it was captured', async () => {
    const aperture = await backAndForward(40);
    expect(aperture.runs).toBe(true);
    expect(area.style.opacity).toBe('0');
  });

  it('falls back to the live Month when it comes back scrolled elsewhere', async () => {
    const aperture = await backAndForward(0);
    expect(aperture.runs).toBe(false);
    expect(card.querySelector('.gap-copies')).toBeNull();
    expect(area.style.opacity).toBe('');
  });

  it('falls back to the live Month when it comes back in another form', async () => {
    const aperture = await backAndForward(40, 'month-container month-beside');
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('ends a shot when the hidden endpoint changes its look at the same size', async () => {
    for (const change of [
      (weekdays: HTMLElement) => weekdays.classList.add('month-today'),
      (weekdays: HTMLElement) => (weekdays.style.color = 'red'),
      (weekdays: HTMLElement) => weekdays.parentElement!.classList.add('month-beside'),
      (weekdays: HTMLElement) => (weekdays.parentElement!.hidden = true),
      () => card.classList.add('narrow'),
    ]) {
      const { aperture, open, month } = await setup();
      open();
      month();
      frames.shift()!(now);
      change(area.querySelector<HTMLElement>('.month-weekdays')!);
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      aperture.end();
      frames.length = 0;
    }
  });

  it('keeps a shot through changes its capture does not show', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    frames.shift()!(now);
    const weekdays = area.querySelector<HTMLElement>('.month-weekdays')!;
    weekdays.setAttribute('aria-label', 'Weekdays');
    weekdays.classList.add('month-today');
    weekdays.classList.remove('month-today');
    area.style.setProperty('scroll-padding', '0 16px');
    area.style.opacity = '0';
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
  });

  it('ends a shot when a clip its copy carries changes', async () => {
    for (const change of [
      () => area.style.setProperty('mask-image', 'linear-gradient(#000 0 0)'),
      () => area.style.setProperty('-webkit-mask-image', 'linear-gradient(#000 0 0)'),
      () => area.style.setProperty('clip-path', 'inset(4px)'),
    ]) {
      const { aperture, open, month } = await setup();
      open();
      month();
      frames.shift()!(now);
      change();
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs).toBe(false);
      aperture.end();
      area.removeAttribute('style');
      frames.length = 0;
    }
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

describe('what a change to the hidden endpoint does to its capture', () => {
  const port = { left: 0, right: 400, top: 0, bottom: 300 };
  let track: HTMLElement;
  let shown: HTMLElement;
  let boxes: Map<Element, DOMRect>;

  beforeEach(() => {
    track = document.createElement('div');
    shown = document.createElement('div');
    shown.innerHTML = '<span>May</span>';
    track.append(shown);
    document.body.append(track);
    boxes = new Map([[shown, new DOMRect(0, 100, 400, 100)]]);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return boxes.get(this) ?? new DOMRect(0, 900, 400, 100);
    });
  });

  afterEach(() => {
    track.remove();
    vi.restoreAllMocks();
  });

  const record = (
    target: Node,
    added: Node[] = [],
    removed: Node[] = [],
    type: MutationRecordType = 'childList',
  ) => ({ type, target, addedNodes: added, removedNodes: removed }) as unknown as MutationRecord;
  const attribute = (target: Element, attributeName: string, oldValue: string | null) =>
    ({ type: 'attributes', target, attributeName, oldValue }) as unknown as MutationRecord;
  const inked = () => ({ port, sources: [{ element: shown, box: new DOMRect(0, 100, 400, 100) }] });

  it('lets a windowed track fill in months out of sight, and its markers', () => {
    const far = document.createElement('div');
    const gone = document.createElement('div');
    track.append(far);
    expect(
      changesInk(
        [record(track, [far], [gone]), record(track, [document.createComment('')])],
        inked(),
      ),
    ).toBe(false);
  });

  it('holds new ink in the port, a change within the capture, and one taken away', () => {
    const near = document.createElement('div');
    boxes.set(near, new DOMRect(0, 250, 400, 100));
    expect(changesInk([record(track, [near])], inked())).toBe(true);
    expect(changesInk([record(shown.firstChild!, [document.createTextNode('x')])], inked())).toBe(
      true,
    );
    expect(changesInk([record(track, [], [shown])], inked())).toBe(true);
    expect(changesInk([record(track, [document.createTextNode('June')])], inked())).toBe(true);
    expect(changesInk([record(shown, [], [], 'characterData')], inked())).toBe(true);
  });

  it('holds a new class or style on what was captured or holds it, and nothing else', () => {
    shown.className = 'today';
    expect(changesInk([attribute(shown, 'class', '')], inked())).toBe(true);
    expect(changesInk([attribute(shown.firstElementChild!, 'style', null)], inked())).toBe(false);
    shown.firstElementChild!.setAttribute('style', 'color: red');
    expect(changesInk([attribute(shown.firstElementChild!, 'style', null)], inked())).toBe(true);
    track.className = 'beside';
    expect(changesInk([attribute(track, 'class', '')], inked())).toBe(true);
    shown.setAttribute('aria-label', 'May');
    expect(changesInk([attribute(shown, 'aria-label', null)], inked())).toBe(false);
    track.style.opacity = '0';
    expect(changesInk([attribute(track, 'style', '')], inked())).toBe(false);
    const far = document.createElement('div');
    far.className = 'later';
    track.append(far);
    expect(changesInk([attribute(far, 'class', '')], inked())).toBe(false);
  });

  it('holds a month out of sight that moved what was captured', () => {
    const above = document.createElement('div');
    track.prepend(above);
    boxes.set(shown, new DOMRect(0, 160, 400, 100));
    expect(changesInk([record(track, [above])], inked())).toBe(true);
  });
});
