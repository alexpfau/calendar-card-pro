import { html, render } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLikeCssom } from './helpers/logical-groups';
import { ApertureCopy, sameContent } from '../src/rendering/aperture-copy';
import { newGapLayer } from '../src/rendering/gap-motion';
import { MotionOwner } from '../src/rendering/motion-ticket';
import { VEILED, YearAperture, changesInk, isExactYearMonth } from '../src/rendering/year-aperture';
import { barStyle } from '../src/year/planner';

const first = new Date(2026, 3, 1);

describe('Year aperture preparation', () => {
  let card: HTMLElement;
  let root: ShadowRoot;
  let area: HTMLElement;
  let name: HTMLButtonElement & { calendarCardYearMonth?: number };
  let frames: FrameRequestCallback[];
  let now: number;
  let outerHeight: number;
  let cardWidth: number;
  let density: string;
  let animate: ReturnType<typeof vi.fn>;
  let finish: Array<() => void>;
  let owner: MotionOwner;

  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    outerHeight = 650;
    cardWidth = 900;
    density = 'planner|3';
    frames = [];
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => delete frames[id - 1]);
    vi.stubGlobal(
      'Animation',
      class {
        reverse(): void {}
      },
    );
    Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 0 } });
    finish = [];
    owner = new MotionOwner(() => {});
    animate = vi.fn(() => ({
      cancel: vi.fn(),
      pause: vi.fn(),
      play: vi.fn(),
      currentTime: null,
      startTime: null,
      reverse: vi.fn(),
      finished: new Promise<void>((resolve) => finish.push(resolve)),
    }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    const host = document.createElement('div');
    root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [new CSSStyleSheet()];
    card = document.createElement('ha-card');
    area = document.createElement('div');
    area.className = 'content-container';
    card.append(area);
    year();
    root.append(card);
    document.body.append(host);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === card) return new DOMRect(0, 0, cardWidth, outerHeight);
      if (this.matches('.later')) return new DOMRect(0, 200, 900, 100);
      if (this.matches('.year-month')) return new DOMRect(0, 100, 900, 100);
      if (this.matches('button')) return new DOMRect(0, 100, 80, 22);
      if (this.matches('.month-weekdays') && this.closest('.narrow'))
        return new DOMRect(0, 50, 900, 580);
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

  function year() {
    area.innerHTML = `<div class="year-track"><div class="year-month">
      <button type="button">April</button></div><div class="year-month later">May</div></div>`;
    name = area.querySelector('button')!;
    name.calendarCardYearMonth = first.getTime();
  }

  /** Runs the frame the held first keyframe paints in, and the one the clock starts in. */
  function play() {
    frames.shift()!(now);
    frames.shift()!(now);
  }

  /** Has Year drawn and painted again, as it is once Back has come home. */
  async function present(aperture: YearAperture, visit: object) {
    aperture.drawn({ into: false, date: first, visit, ready: true });
    while (frames.length) frames.shift()?.(now);
    await vi.advanceTimersByTimeAsync(0);
  }

  async function setup() {
    // Each shot starts from Year, so a test opening Month more than once draws Year again first.
    if (!area.querySelector('.year-track')) year();
    const visit = {};
    const aperture = new YearAperture(
      {
        root: () => root,
        name: () => name,
        days: () => [],
        layer: newGapLayer,
        stable: () => 'white',
        density: () => density,
      },
      owner,
    );
    aperture.drawn({ into: false, date: first, visit, ready: true });
    frames.shift()!(now);
    await vi.advanceTimersByTimeAsync(0);
    const open = () =>
      aperture.request({ into: true, date: first, visit, name, deadline: 120 }, true);
    const month = (
      scrollTop = 0,
      form = 'month-container',
      style = 'visibility:visible',
      text = 'Mon Tue Wed Thu Fri Sat Sun',
    ) => {
      area.innerHTML = `<div class="${form}"><div class="month-weekdays"
        style="${style}">${text}</div></div>`;
      area.scrollTop = scrollTop;
      aperture.drawn({ into: true, date: first, visit, ready: true });
    };
    return { aperture, open, month, visit };
  }

  it('puts the Month body behind the Year groups and releases both on a visible update', async () => {
    const { aperture, open, month } = await setup();
    open();
    expect(area.style.opacity).toBe(VEILED);
    month();
    const layer = card.querySelector<HTMLElement>('.gap-copies')!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    play();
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

  // WebKit restyles everything under an element whose opacity becomes exactly 0, which cost a dense
  // Planner about 40 ms of the tap, so the veil stays a hair above it and under one level of ink.
  it('veils the area at a near-zero opacity, never exactly 0', async () => {
    const { aperture, open, month } = await setup();
    open();
    const veiled = Number(area.style.opacity);
    expect([area.style.opacity !== '', veiled > 0, veiled * 255 < 0.5]).toEqual([true, true, true]);
    month();
    play();
    expect(Number(area.style.opacity)).toBe(veiled);
    aperture.end();
    expect(area.style.opacity).toBe('');
  });

  it('releases a copy once the native scroll position actually moves', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    play();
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
    play();
    const layer = card.querySelector('.gap-copies');
    const played = animate.mock.results.map(({ value }) => value);
    now = 110;
    aperture.request({ into: false, date: first, visit, deadline: 230 }, true);
    area.replaceChildren(track);
    aperture.drawn({ into: false, date: first, visit, ready: true });
    expect(card.querySelector('.gap-copies')).toBe(layer);
    expect(animate).toHaveBeenCalledTimes(4);
    for (const effect of played) expect(effect.reverse).toHaveBeenCalledTimes(1);
    for (const done of finish.slice(0, -1)) done();
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
    finish[finish.length - 1]();
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  // Lit's styleMap writes a bar's style as one string on its first render and through CSSOM after
  // that, so a bar updated before the tap reads its same declarations with other spacing than the
  // Year Back draws afresh, and in another order wherever it mixes physical and logical insets,
  // which CSSOM moves to the end (`setLikeCssom`). The bars declare what a Planner's do.
  const planned = (width: number, color = '#1e88e5') =>
    styleMap(barStyle(color, '1.5px', 12, width, 4));
  const drawBar = (width: number, color?: string) => {
    const month = area.querySelector('.year-month')!;
    const slot =
      month.querySelector<HTMLElement>('.bar-slot') ??
      month.appendChild(Object.assign(document.createElement('span'), { className: 'bar-slot' }));
    render(html`<span class="year-bar" style=${planned(width, color)}></span>`, slot);
  };

  it('moves a declaration as Chromium and WebKit do, where happy-dom alone would not', () => {
    const declarations: Array<[string, string]> = [
      ['--c', '#1e88e5'],
      ['bottom', '1.5px'],
      ['inset-inline-start', '281px'],
      ['width', '58px'],
      ['padding-inline', '4px'],
    ];
    const twice = (each: Array<[string, string]>) => {
      const { style } = document.createElement('span');
      for (const [name, value] of [...each, ...each]) style.setProperty(name, value);
      return style.cssText;
    };
    const restore = setLikeCssom();
    try {
      // Measured in Chromium and WebKit: both read the same two styles exactly so.
      expect(twice(declarations)).toBe(
        '--c: #1e88e5; width: 58px; padding-inline: 4px; bottom: 1.5px; inset-inline-start: 281px;',
      );
      declarations[1] = ['inset-block-end', '1.5px'];
      expect(twice(declarations)).toBe(
        '--c: #1e88e5; inset-block-end: 1.5px; inset-inline-start: 281px; width: 58px; padding-inline: 4px;',
      );
    } finally {
      restore();
    }
  });

  it('reverses onto a fresh Year whose bars read their unchanged styles differently', async () => {
    const restore = setLikeCssom();
    try {
      year();
      drawBar(40);
      const { aperture, open, month, visit } = await setup();
      drawBar(58);
      const updated = area.querySelector('.year-bar')!.getAttribute('style');
      open();
      month();
      play();
      const layer = card.querySelector('.gap-copies');
      now = 110;
      aperture.request({ into: false, date: first, visit, deadline: 230 }, true);
      year();
      drawBar(58);
      expect(area.querySelector('.year-bar')!.getAttribute('style')).not.toBe(updated);
      aperture.drawn({ into: false, date: first, visit, ready: true });
      expect(aperture.runs).toBe(true);
      expect(card.querySelector('.gap-copies')).toBe(layer);
    } finally {
      restore();
    }
  });

  it('still falls back to a fresh Year whose bars changed what they declare', async () => {
    year();
    drawBar(40);
    const { aperture, open, month, visit } = await setup();
    open();
    month();
    play();
    now = 110;
    aperture.request({ into: false, date: first, visit, deadline: 230 }, true);
    year();
    drawBar(40, '#e53935');
    aperture.drawn({ into: false, date: first, visit, ready: true });
    expect(aperture.runs).toBe(false);
  });

  /** Opens a Month scrolled to 40, goes Back to Year, and Forward again to the Month given. */
  async function backAndForward(
    scrollTop: number,
    form?: string,
    style?: string,
    text?: string,
    turn?: () => void,
  ) {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    open();
    month(40);
    play();
    now = 50;
    aperture.request({ into: false, date: first, visit, deadline: 170 }, true);
    area.replaceChildren(track);
    area.scrollTop = 0;
    aperture.drawn({ into: false, date: first, visit, ready: true });
    expect(aperture.runs).toBe(true);
    now = 80;
    aperture.request({ into: true, date: first, visit, name, deadline: 200 }, true);
    turn?.();
    month(scrollTop, form, style, text);
    return aperture;
  }

  it('hands a reversed shot back to a Month that looks as it was captured', async () => {
    const aperture = await backAndForward(40);
    expect(aperture.runs).toBe(true);
    expect(area.style.opacity).toBe(VEILED);
  });

  it('falls back to the live Month when it comes back painted differently at the same size', async () => {
    const aperture = await backAndForward(40, undefined, 'visibility:visible;color:red');
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  // After a reversal the copy on screen is the Month captured on the way in; the one captured as
  // the shot is handed back is never attached. The native view settles its clips as it draws (the
  // edge fade comes back a few frames late), so each clip it takes, at the turn and after, is laid
  // on the attached copy, and one the copy can't follow ends the shot.
  const attachedShell = () =>
    card
      .querySelector<HTMLElement>('.gap-copies')!
      .shadowRoot!.querySelector<HTMLElement>('.content-container[data-bare]')!;

  it('lays the clip a reversed Month comes back with on the copy on screen', async () => {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    open();
    month(40);
    play();
    const attached = attachedShell();
    now = 50;
    aperture.request({ into: false, date: first, visit, deadline: 170 }, true);
    area.replaceChildren(track);
    area.scrollTop = 0;
    aperture.drawn({ into: false, date: first, visit, ready: true });
    now = 80;
    aperture.request({ into: true, date: first, visit, name, deadline: 200 }, true);
    area.style.setProperty('clip-path', 'inset(4px)');
    month(40);
    expect(aperture.runs).toBe(true);
    expect(attachedShell()).toBe(attached);
    expect(attached.style.clipPath).toMatch(/inset/);
    area.removeAttribute('style');
  });

  it('lays a clip change after a reversal on the copy on screen, and ends on one it cannot follow', async () => {
    const aperture = await backAndForward(40);
    expect(aperture.runs).toBe(true);
    const attached = attachedShell();
    expect(attached.style.clipPath).not.toMatch(/inset/);
    area.style.setProperty('clip-path', 'inset(4px)');
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
    expect(attached.style.clipPath).toMatch(/inset/);
    area.style.borderTop = '3px solid red';
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    expect(attached.isConnected).toBe(false);
    expect(area.style.opacity).toBe('');
    area.removeAttribute('style');
  });

  it('falls back to the live Month when it comes back saying something else in the same boxes', async () => {
    const aperture = await backAndForward(40, undefined, undefined, 'Mon Tue Wed Thu Fri Sat Sun.');
    expect(aperture.runs).toBe(false);
    expect(card.querySelector('.gap-copies')).toBeNull();
    expect(area.style.opacity).toBe('');
  });

  it.each(['borderRight', 'borderBottom'] as const)(
    'ends a reversed shot on a %s its copy cannot follow',
    async (side) => {
      const aperture = await backAndForward(40);
      expect(aperture.runs).toBe(true);
      area.style[side] = '3px solid red';
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      area.removeAttribute('style');
    },
  );

  // A Year or Month drawn again lays its edge fade a few frames after the rest, so the mask the copy
  // on screen carries stays through the turn and is laid again once the native view has one.
  it('keeps the mask on the copy on screen through a turn the native view has none at', async () => {
    area.style.setProperty('mask-image', 'linear-gradient(#000 0 0)');
    const aperture = await backAndForward(40, undefined, undefined, undefined, () =>
      area.style.removeProperty('mask-image'),
    );
    expect(aperture.runs).toBe(true);
    const attached = attachedShell();
    expect(attached.style.getPropertyValue('mask-image')).toMatch(/#000/);
    area.style.setProperty('mask-image', 'linear-gradient(#111 0 0)');
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
    expect(attached.style.getPropertyValue('mask-image')).toMatch(/#111/);
    area.removeAttribute('style');
  });

  it('falls back when laying the clip on the copy on screen runs past the deadline', async () => {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    open();
    month(40);
    play();
    const attached = attachedShell();
    now = 50;
    aperture.request({ into: false, date: first, visit, deadline: 170 }, true);
    area.replaceChildren(track);
    area.scrollTop = 0;
    aperture.drawn({ into: false, date: first, visit, ready: true });
    now = 80;
    aperture.request({ into: true, date: first, visit, name, deadline: 200 }, true);
    // Only the relay writes the copy on screen: it is where the time runs out.
    const removeProperty = attached.style.removeProperty.bind(attached.style);
    vi.spyOn(attached.style, 'removeProperty').mockImplementation((property) => {
      now = 200;
      return removeProperty(property);
    });
    area.style.setProperty('clip-path', 'inset(4px)');
    const before = animate.mock.calls.length;
    month(40);
    expect(now).toBe(200);
    expect(aperture.runs).toBe(false);
    expect(animate).toHaveBeenCalledTimes(before);
    expect(card.querySelector('.gap-copies')).toBeNull();
    expect(area.style.opacity).toBe('');
    area.removeAttribute('style');
    // One missed deadline is not yet the card's: the next tap still shoots. Missing it again, in
    // a row, is remembered, and the tap after goes straight to Month.
    vi.mocked(attached.style.removeProperty).mockRestore();
    now = 0;
    area.replaceChildren(track);
    await present(aperture, visit);
    open();
    expect([aperture.runs, area.style.opacity]).toEqual([true, VEILED]);
    now = 121;
    month();
    expect(aperture.runs).toBe(false);
    now = 0;
    area.replaceChildren(track);
    await present(aperture, visit);
    open();
    expect([aperture.runs, area.style.opacity]).toEqual([false, '']);
  });

  it('draws the focus ring of the Year label keyboard Back focuses over the veiled area', async () => {
    const { aperture, open, month, visit } = await setup();
    const track = area.firstElementChild!;
    // happy-dom computes no style from a sheet's :focus rule, so the ring the label draws is set on it.
    Object.assign(name.style, {
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineColor: 'rgb(255, 0, 0)',
    });
    open();
    month();
    play();
    for (const done of finish) done();
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    // The Month the shot settled into paints on its own, which lets Back take a shot of it.
    aperture.drawn({ into: true, date: first, visit, ready: true });
    frames.filter(Boolean).forEach((frame) => frame(now));
    frames.length = 0;
    await vi.advanceTimersByTimeAsync(0);
    // happy-dom doesn't match :focus-visible, which a keyboard press gives the label in a browser.
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      return selector === ':focus-visible'
        ? this === root.activeElement
        : matches.call(this, selector);
    });
    now = 500;
    aperture.request({ into: false, date: first, visit, deadline: 620 }, true);
    area.replaceChildren(track);
    name.focus();
    aperture.drawn({ into: false, date: first, visit, ready: true });
    play();
    expect(aperture.runs).toBe(true);
    expect(area.style.opacity).toBe(VEILED);
    const layer = card.querySelector<HTMLElement>('.gap-copies')!;
    const ring = layer.shadowRoot!.lastElementChild as HTMLElement;
    expect(ring.style.outlineColor).toBe('rgb(255, 0, 0)');
    expect(ring.style.outlineWidth).toBe('2px');
    expect(ring.style.outlineStyle).toBe('solid');
    // The label loses focus mid-shot: so does its drawn ring.
    name.blur();
    expect(ring.isConnected).toBe(false);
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
    root.adoptedStyleSheets[0].replaceSync(
      '.month-beside .month-weekdays { color: red } .narrow .month-weekdays { font-size: 20px }',
    );
    for (const change of [
      (weekdays: HTMLElement) => weekdays.classList.add('month-today'),
      (weekdays: HTMLElement) => (weekdays.style.color = 'red'),
      (weekdays: HTMLElement) => weekdays.parentElement!.classList.add('month-beside'),
      (weekdays: HTMLElement) => (weekdays.parentElement!.hidden = true),
      // happy-dom keeps the style it computed below the card through a class on the card, so the
      // narrow form is read here by the box it gives what was captured, as a browser reads it too.
      () => card.classList.add('narrow'),
    ]) {
      const { aperture, open, month } = await setup();
      open();
      month();
      play();
      expect(aperture.runs).toBe(true);
      change(area.querySelector<HTMLElement>('.month-weekdays')!);
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs, String(change)).toBe(false);
      expect(area.style.opacity).toBe('');
      aperture.end();
      card.className = '';
      frames.length = 0;
    }
  });

  it('keeps a shot through a class above the capture that changes none of its paint', async () => {
    root.adoptedStyleSheets[0].replaceSync('.narrow .month-weekdays { font-size: 20px }');
    for (const change of [
      () => card.classList.add('swipe-paging'),
      () => area.classList.add('loading'),
      (weekdays: HTMLElement) => weekdays.parentElement!.classList.add('settled'),
    ]) {
      const { aperture, open, month } = await setup();
      open();
      month();
      play();
      expect(aperture.runs).toBe(true);
      change(area.querySelector<HTMLElement>('.month-weekdays')!);
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs).toBe(true);
      aperture.end();
      card.className = '';
      area.className = 'content-container';
      frames.length = 0;
    }
  });

  it('keeps a shot through changes its capture does not show', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    play();
    const weekdays = area.querySelector<HTMLElement>('.month-weekdays')!;
    weekdays.setAttribute('aria-label', 'Weekdays');
    weekdays.classList.add('month-today');
    weekdays.classList.remove('month-today');
    area.style.setProperty('scroll-padding', '0 16px');
    area.style.opacity = '0';
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(true);
  });

  // The edge fade writes its mask and clip-path on the area as the view settles, so a clip the copy
  // carries changing is laid on the copy again rather than ending the shot; only one the copy can't
  // follow, borders that move what the area holds, ends it.
  it('lays a clip its copy carries on the copy again when it changes', async () => {
    for (const [change, carried] of [
      [
        () => area.style.setProperty('mask-image', 'linear-gradient(#000 0 0)'),
        (shell: HTMLElement) => shell.style.getPropertyValue('mask-image'),
      ],
      // A class that lays a prefixed mask on the area. happy-dom drops a prefixed mask from any
      // stylesheet or style, so the one an engine computes for the class is stood in for here, and
      // read back off the copy through the same stand-in.
      [
        () => {
          const computed = getComputedStyle;
          vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
            const style = computed(element, pseudo);
            if (element !== area) return style;
            return new Proxy(style, {
              get: (target, key) =>
                key === 'getPropertyValue'
                  ? (name: string) =>
                      name === '-webkit-mask-image'
                        ? 'linear-gradient(#000 0 0)'
                        : target.getPropertyValue(name)
                  : Reflect.get(target, key, target),
            });
          });
          area.classList.add('faded');
        },
        () => (area.classList.contains('faded') ? 'linear-gradient(#000 0 0)' : ''),
      ],
      [
        () => area.style.setProperty('clip-path', 'inset(4px)'),
        (shell: HTMLElement) => shell.style.clipPath,
      ],
    ] as const) {
      const { aperture, open, month } = await setup();
      open();
      month();
      play();
      expect(aperture.runs).toBe(true);
      const layer = card.querySelector<HTMLElement>('.gap-copies')!;
      const shell = layer.shadowRoot!.querySelector<HTMLElement>('.content-container[data-bare]')!;
      expect(carried(shell)).not.toMatch(/gradient|inset/);
      change();
      await vi.advanceTimersByTimeAsync(0);
      expect(aperture.runs, String(change)).toBe(true);
      expect(carried(shell), String(change)).toMatch(/gradient|inset/);
      aperture.end();
      vi.mocked(getComputedStyle).mockRestore?.();
      area.removeAttribute('style');
      area.className = 'content-container';
      frames.length = 0;
    }
    const { aperture, open, month } = await setup();
    open();
    month();
    play();
    area.style.borderTop = '3px solid red';
    await vi.advanceTimersByTimeAsync(0);
    expect(aperture.runs).toBe(false);
    area.removeAttribute('style');
  });

  it('does not start playback if the ready endpoint misses its frame deadline', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    expect(aperture.runs).toBe(true);
    now = 121;
    frames.shift()!(now);
    const held = animate.mock.results.map(({ value }) => value);
    expect(
      held.every((effect) => effect.startTime === null && effect.cancel.mock.calls.length),
    ).toBe(true);
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  it('holds the destination at its first keyframe through a frame before starting its clock', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    const held = animate.mock.results.map(({ value }) => value);
    expect(held).toHaveLength(4);
    expect(held.every((effect) => effect.pause.mock.calls.length && effect.currentTime === 0)).toBe(
      true,
    );
    frames.shift()!(now);
    expect(held.every((effect) => effect.startTime === null)).toBe(true);
    expect(frames).toHaveLength(1);
    frames.shift()!(now);
    expect(held.every((effect) => effect.startTime === 0)).toBe(true);
    expect(aperture.runs).toBe(true);
  });

  it('releases the hold when the deadline passes between the held frame and playback', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    const held = animate.mock.results.map(({ value }) => value);
    frames.shift()!(now);
    now = 121;
    frames.shift()!(now);
    expect(
      held.every((effect) => effect.startTime === null && effect.cancel.mock.calls.length),
    ).toBe(true);
    expect(aperture.runs).toBe(false);
    expect(area.style.opacity).toBe('');
  });

  // Checking the endpoint reads layout and styles, which can take the clock past the deadline.
  it('does not start playback when checking the endpoint runs past the deadline', async () => {
    const { aperture, open, month } = await setup();
    open();
    month();
    const held = animate.mock.results.map(({ value }) => value);
    frames.shift()!(now);
    const measure = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      now += 70;
      return measure.call(this);
    });
    frames.shift()!(now);
    expect(now).toBeGreaterThanOrEqual(120);
    expect(
      held.every((effect) => effect.startTime === null && effect.cancel.mock.calls.length),
    ).toBe(true);
    expect(aperture.runs).toBe(false);
  });

  it('reveals the native Month when capturing it runs past the deadline', async () => {
    const { aperture, open, month } = await setup();
    open();
    const measure = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      // The clock passes as the capture reads what it copies.
      if (this.matches('.month-weekdays')) now = 130;
      return measure.call(this);
    });
    month();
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

  describe("the shot as the card's motion owner runs it", () => {
    it('admits a Year route as a year-month ticket that owns the effects it plays', async () => {
      const { open, month } = await setup();
      open();
      const ticket = owner.current!;
      expect([ticket.leg, ticket.state, ticket.source.route, ticket.destination.route]).toEqual([
        'year-month',
        'preparing',
        'year',
        'month',
      ]);
      month();
      play();
      expect([owner.current, ticket.state, ticket.endpointReady]).toEqual([
        ticket,
        'playing',
        true,
      ]);
      for (const done of finish) done();
      await vi.advanceTimersByTimeAsync(0);
      expect([owner.current, ticket.state]).toEqual([null, 'done']);
    });

    it('turns Back during playback into the owner reversing the same effects', async () => {
      const { aperture, open, month, visit } = await setup();
      const track = area.firstElementChild!;
      open();
      month();
      play();
      const forward = owner.current!;
      const played = animate.mock.results.map(({ value }) => value);
      now = 60;
      aperture.request({ into: false, date: first, visit, deadline: 180 }, true);
      const back = owner.current!;
      expect(back).not.toBe(forward);
      expect([back.leg, back.visit, back.state, forward.state]).toEqual([
        'year-month',
        forward.visit,
        'playing',
        'done',
      ]);
      expect(animate).toHaveBeenCalledTimes(4);
      for (const effect of played) {
        expect(effect.reverse).toHaveBeenCalledTimes(1);
        expect(effect.cancel).not.toHaveBeenCalled();
      }
      area.replaceChildren(track);
      aperture.drawn({ into: false, date: first, visit, ready: true });
      expect(back.endpointReady).toBe(true);
      for (const done of finish) done();
      await vi.advanceTimersByTimeAsync(0);
      expect([aperture.runs, owner.current, back.state]).toEqual([false, null, 'done']);
    });

    it('lets a legacy gap or step started during the shot take the card and tear its copies down', async () => {
      const { aperture, open, month } = await setup();
      open();
      month();
      play();
      const ticket = owner.current!;
      const layer = card.querySelector('.gap-copies')!;
      const played = animate.mock.results.map(({ value }) => value);
      owner.wrap(
        () => true,
        () => {},
      );
      expect([ticket.state, ticket.landReason, owner.current?.leg]).toEqual([
        'done',
        undefined,
        'legacy',
      ]);
      expect([aperture.runs, layer.isConnected, area.style.opacity]).toEqual([false, false, '']);
      for (const effect of played) expect(effect.cancel).toHaveBeenCalled();
    });

    it.each([
      ['fails its check', () => (outerHeight -= 20)],
      ['misses the deadline', () => (now = 121)],
    ])('creates no effects for a destination that %s', async (_, spoil) => {
      const { aperture, open, month } = await setup();
      open();
      expect(owner.current?.leg).toBe('year-month');
      spoil();
      month();
      expect(animate).not.toHaveBeenCalled();
      expect([aperture.runs, owner.current, area.style.opacity]).toEqual([false, null, '']);
    });
  });

  describe('a tap whose shot fell back on the deadline', () => {
    const late = (month: () => void) => ((now = 121), month());
    /** Draws Year again, as Back leaves it, and taps the month once more. */
    async function again(aperture: YearAperture, visit: object, open: () => void) {
      now = 0;
      outerHeight = 650;
      year();
      await present(aperture, visit);
      open();
    }
    const straight = () => [aperture().runs, area.style.opacity, owner.current === null];
    let aperture: () => YearAperture;

    it.each([
      ['the native Month came after it', late, 'second'],
      [
        'its first frame came after it',
        (month: () => void) => (month(), (now = 121), frames.shift()!(now)),
        'second',
      ],
      [
        'the native Month never came',
        async () => void (await vi.advanceTimersByTimeAsync(121)),
        'second',
      ],
      [
        'capturing the native Month ran past its budget',
        (month: () => void) => {
          const measure = vi
            .mocked(Element.prototype.getBoundingClientRect)
            .getMockImplementation()!;
          vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (
            this: Element,
          ) {
            // Past the capture's 24 ms and well short of the route's 120.
            if (this.matches('.month-weekdays')) now = 30;
            return measure.call(this);
          });
          month();
        },
        'first',
      ],
      ['the card changed size', (month: () => void) => ((outerHeight -= 20), month()), 'never'],
    ])(
      'takes a later tap straight through where %s, from the %s time on',
      async (_, spoil: (month: () => void) => unknown, from) => {
        const setUp = await setup();
        const { open, month, visit } = setUp;
        aperture = () => setUp.aperture;
        open();
        expect(setUp.aperture.runs).toBe(true);
        await spoil(month);
        expect(setUp.aperture.runs).toBe(false);
        await again(setUp.aperture, visit, open);
        if (from === 'first') {
          expect(straight()).toEqual([false, '', true]);
          return;
        }
        expect(straight()).toEqual([true, VEILED, false]);
        await spoil(month);
        expect(setUp.aperture.runs).toBe(false);
        await again(setUp.aperture, visit, open);
        expect(straight()).toEqual(from === 'second' ? [false, '', true] : [true, VEILED, false]);
      },
    );

    it('forgets a missed deadline once a shot between plays', async () => {
      const setUp = await setup();
      const { open, month, visit } = setUp;
      aperture = () => setUp.aperture;
      open();
      late(month);
      await again(setUp.aperture, visit, open);
      month();
      play();
      expect(animate).toHaveBeenCalled();
      for (const done of finish) done();
      await vi.advanceTimersByTimeAsync(0);
      expect(setUp.aperture.runs).toBe(false);
      await again(setUp.aperture, visit, open);
      late(month);
      await again(setUp.aperture, visit, open);
      // One missed deadline after a shot that played is a first again.
      expect(straight()).toEqual([true, VEILED, false]);
    });

    it('counts two missed deadlines as one only where Year was drawn alike', async () => {
      const setUp = await setup();
      const { open, month, visit } = setUp;
      aperture = () => setUp.aperture;
      open();
      late(month);
      density = 'planner|4';
      await again(setUp.aperture, visit, open);
      expect(straight()).toEqual([true, VEILED, false]);
      late(month);
      await again(setUp.aperture, visit, open);
      // A miss on a Year drawn otherwise is the first for this one.
      expect(straight()).toEqual([true, VEILED, false]);
      late(month);
      await again(setUp.aperture, visit, open);
      expect(straight()).toEqual([false, '', true]);
    });
  });

  describe('a Month Column the port shows in part', () => {
    /**
     * Draws Year's columns with April's days a row each under its name, from the port's top at 50,
     * and counts the days and events the shot copies.
     */
    async function columns(days: number, row: number, events = 0, text = '', lateText = '') {
      const { aperture, open, month: drawMonth } = await setup();
      const rects = new Map<Element, DOMRect>();
      area.innerHTML = '';
      const track = document.createElement('div');
      track.className = 'year-columns';
      const month = document.createElement('section');
      month.className = 'columns-month';
      month.innerHTML = `<div class="columns-name"><button type="button" class="year-month-name"
        ><b>April</b></button></div><div class="columns-days"></div>`;
      const body = month.querySelector<HTMLElement>('.columns-days')!;
      for (let day = 0; day < 31; day += 1) {
        const cell = document.createElement('div');
        cell.className = day < days ? 'columns-day' : 'columns-none';
        cell.textContent = String(day + 1);
        body.append(cell);
        rects.set(cell, new DOMRect(0, 80 + day * row, 120, row));
      }
      const items = document.createElement('div');
      items.className = 'columns-items';
      for (let event = 0; event < events; event += 1) {
        const bar = document.createElement('span');
        bar.className = 'columns-bar';
        bar.textContent = text;
        items.append(bar);
        rects.set(bar, new DOMRect(10, 80 + (event % 18) * row, 20, row));
      }
      // Laid on the 31st, which the port leaves out when rows are 30 tall.
      const late = document.createElement('span');
      late.className = 'columns-bar late';
      late.textContent = lateText;
      items.append(late);
      rects.set(late, new DOMRect(10, 80 + 30 * row, 20, row));
      body.append(items);
      track.append(month);
      area.append(track);
      name = month.querySelector('button')!;
      name.calendarCardYearMonth = first.getTime();
      rects.set(track, new DOMRect(0, 50, 900, 600));
      rects.set(month, new DOMRect(0, 50, 120, 80 + days * row));
      rects.set(month.querySelector('.columns-name')!, new DOMRect(0, 50, 120, 30));
      rects.set(name, new DOMRect(0, 50, 120, 30));
      rects.set(body, new DOMRect(0, 80, 120, 31 * row));
      rects.set(items, new DOMRect(0, 80, 0, 0));
      vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (
        this: Element,
      ) {
        if (this === card) return new DOMRect(0, 0, cardWidth, outerHeight);
        return rects.get(this) ?? new DOMRect(0, 50, 900, 600);
      });
      const copied = { days: 0, events: 0, late: 0 };
      const clone = Node.prototype.cloneNode;
      vi.spyOn(Node.prototype, 'cloneNode').mockImplementation(function (this: Node, deep) {
        if (this instanceof Element && this.matches('.columns-day')) copied.days += 1;
        if (this instanceof Element && this.matches('.columns-bar')) copied.events += 1;
        if (this instanceof Element && this.matches('.late')) copied.late += 1;
        return clone.call(this, deep);
      });
      open();
      return { aperture, copied, drawMonth };
    }

    it('copies every day of a column the port shows whole', async () => {
      const { aperture, copied, drawMonth } = await columns(30, 15);
      expect(aperture.runs).toBe(true);
      expect(copied.days).toBe(30);
      expect(copied.late).toBe(1);
      drawMonth();
      play();
      expect(animate).toHaveBeenCalled();
    });

    it('copies only the days the port shows, however many the month has below it', async () => {
      const counts: number[] = [];
      for (const days of [28, 30, 31]) {
        // The bar off the port holds more text than a copy may, so copying it would refuse the shot.
        const { aperture, copied } = await columns(days, 30, 4, '', 'x'.repeat(70_000));
        expect(aperture.runs).toBe(true);
        expect(copied.events).toBe(4);
        expect(copied.late).toBe(0);
        counts.push(copied.days);
        aperture.end();
        vi.mocked(Node.prototype.cloneNode).mockRestore();
      }
      // Rows from 80 to the port's bottom at 650, 30 apart.
      expect(counts).toEqual([19, 19, 19]);
    });

    it('takes no shot when the ink the port shows is more than a copy may hold', async () => {
      // Four titles of 20,000 characters, past the 64 KB of text a copy may hold.
      const { aperture, copied } = await columns(31, 30, 4, 'x'.repeat(20_000));
      expect(copied.days).toBeLessThanOrEqual(19);
      expect(aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      expect(card.querySelector('.gap-copies')).toBeNull();
    });
  });

  describe('a Planner', () => {
    /** How wide a day is drawn where a Planner's days scroll sideways. */
    const DAY = 40;
    // Read before any test spies on it, so a test drawing two Planners does not wrap its own spy.
    const clone = Node.prototype.cloneNode;

    interface PlannerOptions {
      /** How far the days are scrolled from their start, in pixels. */
      readonly offset?: number;
      readonly rtl?: boolean;
      /** Points April's head at May's row. */
      readonly wrongMonth?: boolean;
      /** Leaves the tap to the test, so it can set the clock up first. */
      readonly noOpen?: boolean;
    }

    /**
     * Draws Year Planner's months from March to July, a row each 60 tall from the dates ruler's
     * bottom at 80, every row holding `cells` days. Where the days scroll sideways, each name
     * stands in a head of its own beside its row, which takes the days through `aria-owns`; the
     * days are DAY wide, scrolled `offset` along a scroller 820 wide, and the ruler's strip holds a
     * date over each, scrolled with them.
     */
    async function planner(sideways: boolean, cells = 3, options: PlannerOptions = {}) {
      const { offset = 0, rtl = false, wrongMonth = false, noOpen = false } = options;
      const { aperture, open, month: drawMonth, visit } = await setup();
      const rects = new Map<Element, DOMRect>();
      area.innerHTML = '';
      const plan = document.createElement('div');
      plan.className = sideways ? 'year-planner sideways' : 'year-planner';
      if (rtl) plan.style.direction = 'rtl';
      // The scroller's left and right, and where the n-th day is drawn along it.
      const lo = rtl ? 0 : 80;
      const hi = lo + 820;
      const dayAt = (n: number) => (rtl ? hi - (n + 1) * DAY + offset : lo + n * DAY - offset);
      const startAt = rtl ? hi - cells * DAY + offset : lo - offset;
      const dates = document.createElement('div');
      dates.className = 'year-dates';
      rects.set(dates, new DOMRect(0, 50, 900, 30));
      const strip = document.createElement('div');
      if (sideways) {
        const corner = document.createElement('span');
        corner.setAttribute('role', 'columnheader');
        rects.set(corner, new DOMRect(rtl ? 820 : 0, 50, 80, 30));
        strip.className = 'year-strip';
        rects.set(strip, new DOMRect(lo, 50, 820, 30));
        const days = document.createElement('div');
        days.className = 'year-strip-days';
        rects.set(days, new DOMRect(startAt, 50, cells * DAY, 30));
        for (let cell = 0; cell < cells; cell += 1) {
          const date = document.createElement('span');
          date.className = 'year-date';
          date.dataset.date = String(cell);
          date.innerHTML = `<b>${cell + 1}</b>`;
          rects.set(date, new DOMRect(dayAt(cell), 50, DAY, 30));
          days.append(date);
        }
        strip.append(days);
        dates.append(corner, strip);
      } else dates.textContent = '1 2 3';
      plan.append(dates);
      const heads = document.createElement('div');
      heads.className = 'year-heads';
      const across = document.createElement('div');
      across.className = 'year-across';
      const months = ['March', 'April', 'May', 'June', 'July'];
      for (const [at, label] of months.entries()) {
        const top = 80 + at * 60;
        const row = document.createElement('div');
        row.className = 'year-month';
        for (let cell = 0; cell < cells; cell += 1) {
          const day = document.createElement('div');
          day.className = 'year-day';
          day.dataset.day = `${at}-${cell}`;
          (day as HTMLElement & { calendarCardMonthCell?: number }).calendarCardMonthCell =
            new Date(2026, 2 + at, 1 + cell).getTime();
          if (sideways) rects.set(day, new DOMRect(dayAt(cell), top, DAY, 60));
          row.append(day);
        }
        const nameOf = document.createElement('div');
        nameOf.className = 'year-name';
        nameOf.innerHTML = `<button type="button" class="year-month-name"><b>${label}</b></button>`;
        const button = nameOf.querySelector('button')!;
        if (label === 'April') {
          name = button;
          name.calendarCardYearMonth = first.getTime();
        }
        if (sideways) {
          row.id = `year-days-${at}`;
          const head = document.createElement('div');
          head.className = 'year-head';
          head.setAttribute('aria-owns', wrongMonth && label === 'April' ? 'year-days-2' : row.id);
          head.append(nameOf);
          heads.append(head);
          rects.set(button, new DOMRect(rtl ? 820 : 0, top, 80, 22));
          rects.set(head, new DOMRect(rtl ? 820 : 0, top, 80, 60));
          rects.set(row, new DOMRect(startAt, top, cells * DAY, 60));
        } else {
          rects.set(button, new DOMRect(0, top, 80, 22));
          row.prepend(nameOf);
          rects.set(row, new DOMRect(0, top, 900, 60));
        }
        across.append(row);
      }
      if (sideways) {
        const beside = document.createElement('div');
        beside.className = 'year-beside';
        beside.append(heads, across);
        plan.append(beside);
        rects.set(across, new DOMRect(lo, 80, 820, 570));
        across.scrollLeft = rtl ? -offset : offset;
        strip.scrollLeft = rtl ? -offset : offset;
      } else {
        plan.append(...across.children);
        rects.set(plan, new DOMRect(0, 50, 900, 600));
      }
      area.append(plan);
      vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (
        this: Element,
      ) {
        if (this === card) return new DOMRect(0, 0, cardWidth, outerHeight);
        return rects.get(this) ?? new DOMRect(0, 50, 900, 600);
      });
      const copied = new Set<string>();
      const copiedDays = new Set<string>();
      const copiedDates = new Set<number>();
      const clock = { step: 0, clones: 0 };
      vi.spyOn(Node.prototype, 'cloneNode').mockImplementation(function (this: Node, deep) {
        clock.clones += 1;
        now += clock.step;
        if (this instanceof HTMLElement && this.matches('.year-day'))
          copiedDays.add(this.dataset.day!);
        if (this instanceof HTMLElement && this.matches('.year-date'))
          copiedDates.add(Number(this.dataset.date));
        if (this instanceof Element && this.matches('.year-head, .year-month, .year-dates'))
          copied.add(
            this.className +
              (this.textContent?.trim() && !this.matches('.year-month, .year-dates')
                ? ` ${this.textContent.trim()}`
                : ''),
          );
        return clone.call(this, deep);
      });
      if (!noOpen) open();
      return {
        aperture,
        open,
        copied,
        copiedDays,
        copiedDates,
        clock,
        drawMonth,
        visit,
        plan,
        rects,
        strip,
        dayAt,
      };
    }

    /** Where a copy in the layer is drawn across the card: its left and its shells' added up. */
    function copiedLeft(selector: string): number | undefined {
      const layer = card.querySelector<HTMLElement>('.gap-copies')!.shadowRoot!;
      const found = layer.querySelector<HTMLElement>(selector);
      if (!found) return undefined;
      let left = 0;
      for (let at: HTMLElement | null = found; at; at = at.parentElement)
        left += parseFloat(at.style.left) || 0;
      return left;
    }

    it('opens a month from its name in a head beside its sideways days, and copies both', async () => {
      const { aperture, copied, drawMonth } = await planner(true);
      expect(aperture.runs).toBe(true);
      expect([...copied].sort()).toEqual([
        'year-dates',
        'year-head April',
        'year-head July',
        'year-head June',
        'year-head March',
        'year-head May',
        'year-month',
      ]);
      drawMonth();
      play();
      expect(animate).toHaveBeenCalled();
    });

    it.each([false, true])(
      'copies the dates where the strip scrolled them, over the days they head (rtl: %s)',
      async (rtl) => {
        const { aperture, dayAt } = await planner(true, 31, { offset: 120, rtl });
        expect(aperture.runs).toBe(true);
        for (const at of [3, 10, 23]) {
          expect(copiedLeft(`.year-date[data-date="${at}"]`)).toBe(dayAt(at));
          // April's days, under the same dates.
          expect(copiedLeft(`.year-day[data-day="1-${at}"]`)).toBe(dayAt(at));
        }
      },
    );

    it('copies only the days and dates the scroller shows', async () => {
      const { aperture, copiedDays, copiedDates } = await planner(true, 31, { offset: 120 });
      expect(aperture.runs).toBe(true);
      // Days 3 to 23 stand inside 80 to 900; 0 to 2 are scrolled out at the start, 24 on past the end.
      const shown = Array.from({ length: 21 }, (_, index) => index + 3);
      expect([...copiedDates].sort((a, b) => a - b)).toEqual(shown);
      for (const at of [0, 1, 2, 3, 4]) {
        const days = [...copiedDays]
          .filter((day) => day.startsWith(`${at}-`))
          .map((day) => Number(day.split('-')[1]))
          .sort((a, b) => a - b);
        expect(days).toEqual(shown);
      }
    });

    it.each(['unchanged', 'dates moved', 'strip scrolled'])(
      'hands a reversed shot back to a Planner only where its ruler is as it was (%s)',
      async (change) => {
        const { aperture, drawMonth, visit, plan, rects, strip } = await planner(true, 31, {
          offset: 120,
        });
        drawMonth();
        play();
        now = 50;
        aperture.request({ into: false, date: first, visit, deadline: 170 }, true);
        area.replaceChildren(plan);
        if (change === 'dates moved')
          for (const date of strip.querySelectorAll('.year-date')) {
            const box = rects.get(date)!;
            rects.set(date, new DOMRect(box.x - DAY, box.y, box.width, box.height));
          }
        if (change === 'strip scrolled') strip.scrollLeft = 120 + DAY;
        aperture.drawn({ into: false, date: first, visit, ready: true });
        expect(aperture.runs).toBe(change === 'unchanged');
      },
    );

    it('gives a copy that takes longer than its budget up, and lets the tap through', async () => {
      const control = await planner(true, 31, { offset: 120, noOpen: true });
      control.open();
      expect(control.aperture.runs).toBe(true);
      expect(area.style.opacity).toBe(VEILED);
      const clones = control.clock.clones;
      // Each element copied takes enough that the copy runs past 24 ms and stays short of 120.
      control.aperture.end();
      const slow = await planner(true, 31, { offset: 120, noOpen: true });
      slow.clock.step = 60 / clones;
      slow.open();
      expect(slow.aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      expect(card.querySelector('.gap-copies')).toBeNull();
      expect(owner.current).toBeNull();
    });

    it.each([
      ['nothing changed', () => {}, false],
      ['the card is another width', () => (cardWidth = 800), true],
      ['Year is drawn more densely', () => (density = 'planner|4'), true],
    ])(
      'takes a later tap straight through once a copy gave up, unless %s',
      async (_, change, shoots) => {
        const { aperture, open, clock, visit } = await planner(true, 31, {
          offset: 120,
          noOpen: true,
        });
        clock.step = 1;
        open();
        expect(aperture.runs).toBe(false);
        clock.step = 0;
        now = 0;
        change();
        await present(aperture, visit);
        const before = clock.clones;
        open();
        expect([aperture.runs, clock.clones > before, area.style.opacity]).toEqual([
          shoots,
          shoots,
          shoots ? VEILED : '',
        ]);
        expect(owner.current === null).toBe(!shoots);
      },
    );

    it('copies again once the card is given another configuration', async () => {
      const { aperture, open, clock, visit } = await planner(true, 31, {
        offset: 120,
        noOpen: true,
      });
      clock.step = 1;
      open();
      clock.step = 0;
      now = 0;
      await present(aperture, visit);
      open();
      expect(aperture.runs).toBe(false);
      aperture.forgetOutcome();
      await present(aperture, visit);
      open();
      expect(aperture.runs).toBe(true);
    });

    it('counts a copy the route deadline cut short, well within its budget, as a missed deadline', async () => {
      const { aperture, open, clock, visit } = await planner(true, 31, {
        offset: 120,
        noOpen: true,
      });
      // Three milliseconds are left of the route's 120 and the copy takes about ten.
      clock.step = 1;
      now = 117;
      open();
      expect(aperture.runs).toBe(false);
      expect(now - 117).toBeLessThan(24);
      clock.step = 0;
      now = 0;
      await present(aperture, visit);
      open();
      // One missed deadline is not the card's, so the next tap copies again.
      expect(aperture.runs).toBe(true);
    });

    /** A card whose copy gave up, so that its taps are taken straight through from then on. */
    async function late() {
      const made = await planner(true, 31, { offset: 120, noOpen: true });
      made.clock.step = 1;
      made.open();
      expect(made.aperture.runs).toBe(false);
      made.clock.step = 0;
      return made;
    }

    /**
     * Taps a month's name after Year has drawn again, with `left` milliseconds to the route's
     * deadline, and says whether the tap copied.
     */
    async function tap(made: Awaited<ReturnType<typeof late>>, left = 120, plays = false) {
      const { aperture, clock, visit, drawMonth } = made;
      await present(aperture, visit);
      const before = clock.clones;
      aperture.request({ into: true, date: first, visit, name, deadline: now + left }, true);
      const shoots = aperture.runs;
      if (shoots && plays) {
        // Month draws and the copy plays, then Year is put back for the next tap.
        const year = Array.from(area.childNodes);
        drawMonth();
        play();
        expect(animate).toHaveBeenCalled();
        aperture.end();
        area.replaceChildren(...year);
      } else if (shoots) aperture.end();
      return [shoots, clock.clones > before];
    }

    it('tries a copy again on the fifth tap a late card would skip', async () => {
      const made = await late();
      const taps: boolean[][] = [];
      for (let i = 0; i < 5; i++) taps.push(await tap(made));
      expect(taps).toEqual([...Array(4).fill([false, false]), [true, true]]);
    });

    it('forgets a late card once a retry plays, and skips again where the retry did not play', async () => {
      const made = await late();
      for (let i = 0; i < 4; i++) await tap(made);
      // The fifth tap retries, and the copy is ended before it plays.
      expect(await tap(made)).toEqual([true, true]);
      expect(await tap(made)).toEqual([false, false]);
      for (let i = 0; i < 3; i++) await tap(made);
      // This retry plays, so the card is no longer late and every tap after it copies.
      expect(await tap(made, 120, true)).toEqual([true, true]);
      expect(await tap(made)).toEqual([true, true]);
      expect(await tap(made)).toEqual([true, true]);
    });

    it('tries a copy again on the first tap 30 seconds after a card was remembered as late', async () => {
      const made = await late();
      const at = now;
      now = at + 29_999;
      expect(await tap(made)).toEqual([false, false]);
      now = at + 30_000;
      expect(await tap(made)).toEqual([true, true]);
    });

    it('skips again at once after a retry that misses, and counts its taps from there', async () => {
      const made = await late();
      for (let i = 0; i < 4; i++) expect(await tap(made)).toEqual([false, false]);
      // The fifth tap retries and misses the route's deadline, which alone would not make a card
      // late: three milliseconds are left and the copy takes about ten.
      made.clock.step = 1;
      expect(await tap(made, 3)).toEqual([false, true]);
      made.clock.step = 0;
      const taps: boolean[][] = [];
      for (let i = 0; i < 5; i++) taps.push(await tap(made));
      expect(taps).toEqual([...Array(4).fill([false, false]), [true, true]]);
    });

    /**
     * Taps a month's name on a late card, the tap skipped, and draws the Month it opens on screen
     * `spare` milliseconds before the route's deadline.
     */
    async function skipped(made: Awaited<ReturnType<typeof late>>, spare: number) {
      const { aperture, visit } = made;
      await present(aperture, visit);
      aperture.request({ into: true, date: first, visit, name, deadline: now + 120 }, true);
      expect(aperture.runs).toBe(false);
      now += 120 - spare;
      aperture.drawn({ into: true, date: first, visit, ready: true });
      while (frames.length) frames.shift()?.(now);
      await vi.advanceTimersByTimeAsync(0);
    }

    it('makes no retry where the Month a skipped tap opened drew too late for the copy to fit', async () => {
      const made = await late();
      // The copy that gave up took the whole budget; Month went on screen 2 ms before the deadline.
      for (let i = 0; i < 4; i++) await skipped(made, 2);
      expect(await tap(made)).toEqual([false, false]);
      // The retry that was not made counts again from here, and is still not made.
      for (let i = 0; i < 4; i++) await skipped(made, 2);
      expect(await tap(made)).toEqual([false, false]);
    });

    it('retries where the Month a skipped tap opened drew with time to spare for the copy', async () => {
      const made = await late();
      // Month drew with room for a copy on the skipped taps, so the fifth tap tries again.
      for (let i = 0; i < 4; i++) await skipped(made, 80);
      expect(await tap(made)).toEqual([true, true]);
    });

    it('weighs a retry against what the last miss cost the same way, not the other', async () => {
      const made = await planner(true, 31, { offset: 120, noOpen: true });
      const { aperture, clock, visit, drawMonth } = made;
      const year = Array.from(area.childNodes);
      // Opening misses its deadline with 20 ms left, its copy of Year taking all 20.
      clock.step = 1;
      now = 100;
      made.open();
      expect(aperture.runs).toBe(false);
      // Back misses too, with 2 ms left, and its copy of Month is far quicker: the card is late.
      drawMonth();
      now = 200;
      while (frames.length) frames.shift()?.(now);
      await vi.advanceTimersByTimeAsync(0);
      aperture.request({ into: false, date: first, visit, deadline: 202 }, true);
      expect(aperture.runs).toBe(false);
      clock.step = 0;
      area.replaceChildren(...year);
      // Month went on screen 10 ms before the deadline: room for Back's copy, not for Year's.
      for (let i = 0; i < 4; i++) await skipped(made, 10);
      expect(await tap(made)).toEqual([false, false]);
    });

    it('lets a retry measure afresh once a miss has held back three of them', async () => {
      const made = await late();
      // Month draws 2 ms before the deadline, too late for the copy that gave up: three retries are
      // held back by what it cost.
      for (let round = 0; round < 3; round++) {
        for (let i = 0; i < 4; i++) await skipped(made, 2);
        expect(await tap(made)).toEqual([false, false]);
      }
      // That cost has held back enough, so the next retry copies and measures again.
      for (let i = 0; i < 4; i++) await skipped(made, 2);
      expect(await tap(made)).toEqual([true, true]);
    });

    it('lets a retry measure afresh once what a miss cost is two minutes old', async () => {
      const made = await late();
      const at = now;
      for (let i = 0; i < 4; i++) await skipped(made, 2);
      expect(await tap(made)).toEqual([false, false]);
      // A retry 30 seconds on, just short of two minutes after the miss, is still held back.
      now = at + 119_999;
      expect(await tap(made)).toEqual([false, false]);
      // The next one comes after the cost has expired, with one veto still to spare, and copies.
      now = at + 150_000;
      expect(await tap(made)).toEqual([true, true]);
    });

    it('weighs no retry against what a miss cost at another width', async () => {
      const made = await planner(true, 31, { offset: 120, noOpen: true });
      const { aperture, clock, visit, drawMonth } = made;
      const year = Array.from(area.childNodes);
      // At 900 px, opening misses its deadline with 20 ms left, its copy of Year taking all 20.
      clock.step = 1;
      now = 100;
      made.open();
      expect(aperture.runs).toBe(false);
      // The card narrows, and there Back's copy of Month runs past its budget: the card is late.
      cardWidth = 800;
      drawMonth();
      now = 200;
      while (frames.length) frames.shift()?.(now);
      await vi.advanceTimersByTimeAsync(0);
      clock.step = 30;
      aperture.request({ into: false, date: first, visit, deadline: 320 }, true);
      expect(aperture.runs).toBe(false);
      clock.step = 0;
      area.replaceChildren(...year);
      // Month goes on screen 10 ms before the deadline, less than opening cost at 900 px, which
      // says nothing of what it costs at 800.
      for (let i = 0; i < 4; i++) await skipped(made, 10);
      expect(await tap(made)).toEqual([true, true]);
    });

    it('takes no shot where the row a head takes holds another month', async () => {
      const control = await planner(true);
      expect(control.aperture.runs).toBe(true);
      control.aperture.end();
      const { aperture } = await planner(true, 3, { wrongMonth: true });
      expect(aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      expect(card.querySelector('.gap-copies')).toBeNull();
    });

    it('copies a wide Planner of ten rows of about 150 elements each', async () => {
      // Five rows of 300 here stand for the ten of 150 a 1160 px card with three profiles shows.
      const { aperture, drawMonth } = await planner(false, 296);
      expect(aperture.runs).toBe(true);
      drawMonth();
      play();
      expect(animate).toHaveBeenCalled();
    });

    it('takes no shot when a Planner shows more elements than a copy may hold', async () => {
      const { aperture } = await planner(false, 520);
      expect(aperture.runs).toBe(false);
      expect(area.style.opacity).toBe('');
      expect(card.querySelector('.gap-copies')).toBeNull();
    });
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

  it('lands natively on a batch of restyles too dense to read before paint', () => {
    const bars = Array.from({ length: 60 }, () => {
      const bar = document.createElement('span');
      bar.setAttribute('style', '--year-color: rgb(30, 136, 229); width: 58px;');
      shown.append(bar);
      return bar;
    });
    const batch = bars.map((bar) =>
      attribute(bar, 'style', '--year-color:rgb(30, 136, 229);width:58px'),
    );
    expect(changesInk(batch, inked())).toBe(false);
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1));
    try {
      expect(changesInk(batch, inked())).toBe(true);
    } finally {
      now.mockRestore();
      for (const bar of bars) bar.remove();
    }
  });

  it('lands natively when the last style read runs past the budget', () => {
    const bar = document.createElement('span');
    bar.setAttribute('style', '--year-color: rgb(30, 136, 229); width: 58px;');
    shown.append(bar);
    const batch = [attribute(bar, 'style', '--year-color:rgb(30, 136, 229);width:58px')];
    expect(changesInk(batch, inked())).toBe(false);
    const endpoint = inked();
    // Time passes only while the style is read, as it is parsed into the batch's shared cache.
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const set = Map.prototype.set;
    const parse = vi.spyOn(Map.prototype, 'set').mockImplementation(function (
      this: Map<unknown, unknown>,
      key,
      value,
    ) {
      if (typeof key === 'string') clock += 10;
      return set.call(this, key, value);
    });
    try {
      expect(changesInk(batch, endpoint)).toBe(true);
    } finally {
      parse.mockRestore();
      now.mockRestore();
      bar.remove();
    }
  });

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

  it('holds a new class or style on what was captured, and one above it only once it repaints or moves the capture', () => {
    shown.className = 'today';
    expect(changesInk([attribute(shown, 'class', '')], inked())).toBe(true);
    expect(changesInk([attribute(shown.firstElementChild!, 'style', null)], inked())).toBe(false);
    shown.firstElementChild!.setAttribute('style', 'color: red');
    expect(changesInk([attribute(shown.firstElementChild!, 'style', null)], inked())).toBe(true);
    // A batch that writes a style back to its declarations through CSSOM reads differently only.
    shown.firstElementChild!.setAttribute('style', 'width: 40px; color: red;');
    expect(
      changesInk([attribute(shown.firstElementChild!, 'style', 'width:40px;color:red')], inked()),
    ).toBe(false);
    expect(
      changesInk([attribute(shown.firstElementChild!, 'style', 'width:41px;color:red')], inked()),
    ).toBe(true);
    track.className = 'beside';
    expect(changesInk([attribute(track, 'class', '')], inked())).toBe(false);
    expect(changesInk([attribute(track, 'class', '')], { ...inked(), repainted: () => true })).toBe(
      true,
    );
    boxes.set(shown, new DOMRect(0, 120, 400, 100));
    expect(changesInk([attribute(track, 'class', '')], inked())).toBe(true);
    boxes.set(shown, new DOMRect(0, 100, 400, 100));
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

describe('sameContent', () => {
  // A record is the element's name and its CONTENT_ATTRIBUTES: class, style, hidden, src, icon, href, d.
  const record = (style: string, cls = 'year-bar') =>
    ['span', cls, style, '', '', '', '', ''].join('\u0001');
  const updated = '--year-color: #1e88e5; width: 58px; padding-inline: 4px;';
  const fresh = '--year-color:#1e88e5;width:58px;padding-inline:4px';

  it('reads a style by its declarations, and nothing else that way', () => {
    expect(sameContent(record(updated), record(fresh))).toBe(true);
    expect(sameContent(record(updated), record(fresh.replace('58px', '59px')))).toBe(false);
    expect(sameContent(record(updated, 'year-bar on'), record(fresh))).toBe(false);
    expect(sameContent(['April', record(updated)].join('\u0000'), record(fresh))).toBe(false);
    expect(sameContent('April', 'May')).toBe(false);
  });

  it('never reorders declarations, since their order decides which wins', () => {
    for (const [one, two] of [
      [
        'margin-left: 10px; margin-inline-start: 20px;',
        'margin-inline-start:20px;margin-left:10px',
      ],
      [
        'border: 1px solid red; border-top-color: blue;',
        'border-top-color:blue;border:1px solid red',
      ],
      // Two that never override each other cut too: no list of properties says which can.
      ['width: 1px; height: 2px;', 'height:2px;width:1px'],
    ])
      expect(sameContent(record(one), record(two))).toBe(false);
  });

  it('stops comparing once its time is up', () => {
    const many = (style: string) =>
      Array.from({ length: 40 }, (_, at) => record(`${style.replace('58', String(at))}`)).join(
        '\u0000',
      );
    const [held, drawn] = [many(updated), many(fresh)];
    expect(sameContent(held, drawn)).toBe(true);
    expect(sameContent(held, drawn, performance.now() - 1)).toBe(false);
  });

  it('reads no escaped separator in a style as CSS', () => {
    const escaped = (style: string) => record(`font-family: A\u00040,monospace;${style}`);
    expect(sameContent(escaped(' width: 1px;'), escaped('width:1px'))).toBe(false);
  });

  it('never reads text as an element', () => {
    // Text holding the separators and an element's record, copied, compares only as text.
    const captured = (inside: string) => {
      const copy = new ApertureCopy(Infinity);
      const holder = document.createElement('div');
      holder.textContent = `trip\u0000${inside}`;
      copy.copy(holder);
      return copy.content(0);
    };
    expect(sameContent(captured(record('width: 58px;')), captured(record('width:58px')))).toBe(
      false,
    );
    expect(sameContent(captured(record('width: 58px;')), captured(record('width: 58px;')))).toBe(
      true,
    );
  });

  it('holds each piece of a Year to its own records', () => {
    const a = [record(updated), 'April'].join('\u0000');
    const b = [record(fresh), 'April'].join('\u0000');
    expect(sameContent(`${a}\u0002May`, `${b}\u0002May`)).toBe(true);
    expect(sameContent(`${a}\u0002May`, `${record(fresh)}\u0002April\u0000May`)).toBe(false);
  });
});
