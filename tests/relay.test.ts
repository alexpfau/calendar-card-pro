/** How Year, Month and Day give way to one another (`relay.ts`, backlog item 1083). */
import { html, nothing, render } from 'lit';
import { Directive, directive } from 'lit/directive.js';
import { repeat } from 'lit/directives/repeat.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { TIMING } from '../src/config/constants';
import { type Move, Relay, type RelayHost } from '../src/rendering/relay';
import { LeavingLayer, planOf } from '../src/rendering/relay-layer';
import { fades, paced } from '../src/rendering/relay-motions';
import { type View, monthNameIn, openingOf } from '../src/rendering/relay-parts';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** An effect as a browser gives it, going only as far as the test says. */
class Effect {
  playState: AnimationPlayState = 'running';
  currentTime: number | null = 0;
  private _start: number | null = null;
  get startTime(): number | null {
    return this._start;
  }
  /** Plays again with this, as in a browser, even where it was canceled. */
  set startTime(at: number | null) {
    this._start = at;
    // It goes by that again, no longer by where it was put.
    if (at !== null) this.currentTime = 0;
    if (at !== null && this.playState === 'idle') this.playState = 'running';
  }
  finish!: () => void;
  readonly finished = new Promise<void>((resolve) => {
    this.finish = () => {
      this.playState = 'finished';
      resolve();
    };
  });
  readonly effect: { getTiming(): { duration: number } };
  constructor(
    readonly on: HTMLElement,
    readonly frames: Keyframe[],
    { duration }: { duration: number },
  ) {
    this.effect = { getTiming: () => ({ duration }) };
  }
  play = () => void (this.playState = 'running');
  pause = () => void (this.playState = 'paused');
  cancel = () => {
    this._start = null;
    this.playState = 'idle';
  };
  /** What it changes, and from where to where. */
  get property(): 'transform' | 'opacity' {
    return 'transform' in this.frames[0] ? 'transform' : 'opacity';
  }
  get way(): unknown[] {
    return this.frames.map((frame) => frame[this.property]);
  }
  /** What it is so long after it began, by the last step before that. */
  at(passed: number): unknown {
    const share = passed / this.effect.getTiming().duration;
    return this.way[this.frames.filter(({ offset }) => offset! <= share + 1e-9).length - 1];
  }
}

let effects: Effect[];
const live = () => effects.filter(({ playState }) => playState !== 'idle');
/** What plays on something, on the card or in what stands over it. */
const of = (selector: string, property = 'transform', isOver = false) =>
  live().filter(
    (each) =>
      each.on.matches(selector) &&
      each.property === property &&
      (each.on.getRootNode() instanceof ShadowRoot &&
        (each.on.getRootNode() as ShadowRoot).host.className === 'relay-layer') === isOver,
  );

const DAY = new Date(2027, 1, 10);
const INTO: Move = { over: 'month', under: 'day', into: true, date: DAY };
const BACK: Move = { over: 'month', under: 'day', into: false, date: DAY };

/** Where an element is: `left top width height`, in the card's own pixels. */
const box = (at: string) => `data-box="${at}"`;
const HEADING = `<div class="toolbar-heading">
  <span class="toolbar-month-slot"><bdi class="toolbar-month-text">February 2027</bdi></span>
  <button class="day-way-back" ${box('300 10 80 24')}></button></div>`;

function date(day: Date, left: number, top: number): string {
  const key = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
  return `<div class="month-day" aria-selected="false" data-at="${day.getTime()}"
      ${box(`${left} ${top} 50 100`)}></div>
    <div class="month-date" ${box(`${left} ${top} 50 20`)}><span class="day"
      ${box(`${left + 30} ${top} 20 20`)}><span class="day-tile" data-day="${key}"></span></span></div>`;
}

/** Three weeks from Feb 1, each 100 px high under 20 px of weekdays. */
const MONTH = `${HEADING}<div class="content-container" ${box('0 50 350 320')}>
  <div class="month-container" ${box('0 50 350 320')}>
    <div class="month-weekdays" ${box('0 50 350 20')}></div>
    ${[0, 1, 2]
      .map(
        (week) => `<div class="month-week" id="week-${week}" ${box(`0 ${70 + week * 100} 350 100`)}>
        ${[0, 1, 2, 3, 4, 5, 6].map((at) => date(new Date(2027, 1, 1 + week * 7 + at), at * 50, 70 + week * 100)).join('')}
        <div class="event" ${box(`0 ${95 + week * 100} 50 15`)}></div></div>`,
      )
      .join('')}
  </div></div>`;

const GRID = `${HEADING}<div class="week-row" ${box('0 70 350 40')}>${[8, 9, 10, 11, 12, 13, 14]
  .map(
    (day, at) => `<button class="week-day" data-day="2027-02-${String(day).padStart(2, '0')}"
      ${box(`${at * 50} 70 50 40`)}><span class="day" ${box(`${at * 50 + 15} 72 20 20`)}></span></button>`,
  )
  .join('')}</div>
  <div class="content-container" ${box('0 110 350 260')}>
    <div class="grid-container" ${box('0 110 350 600')}></div></div>`;

/** A year's months beside one another from Jan, each 100 px wide, of which three and a half show. */
const columns = (isRtl = false) => `${HEADING}
  <div class="content-container" ${box('0 50 350 320')}>
    <div class="year" style="direction: ${isRtl ? 'rtl' : 'ltr'}" ${box('0 50 350 320')}>
    ${[0, 1, 2, 3]
      .map(
        (at) => `<div class="columns-month" id="column-${at}"
          ${box(`${isRtl ? 250 - at * 100 : at * 100} 50 100 320`)}>
          <button class="year-month-name" data-month="${new Date(2027, at, 1).getTime()}"></button>
        </div>`,
      )
      .join('')}</div></div>`;

describe('a relay', () => {
  let root: ShadowRoot;
  let card: HTMLElement;
  let relay: Relay;
  let frames: FrameRequestCallback[];
  let calm: boolean;
  let hidden: boolean;
  let editing: boolean;
  const asked: RelayHost = {
    root: () => root,
    isBeingEdited: () => editing,
  };
  const layers = () => card.querySelectorAll('.relay-layer').length;

  /** What the relay puts in the card: what it took out of it, and the ground that closes in. */
  const isRelays = (each: Element) => ['relay-layer', ''].includes(each.className);
  /** What covers a view that leaves: the ground that closes in over it, and what stands still on it. */
  const grounds = () =>
    [
      ...card.querySelectorAll<HTMLElement>('ha-card > div:not([class]) > div'),
      ...[...card.querySelectorAll('.relay-layer')].flatMap((layer) => [
        ...layer.shadowRoot!.querySelectorAll<HTMLElement>('div:not([data-bare])'),
      ]),
    ].filter(({ style }) => style.background !== '' && style.background !== 'none');
  /** Gives the card a ground nobody sees through. */
  const makeSolid = () => {
    card.style.backgroundColor = 'rgb(255, 255, 255)';
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(350);
  };
  /** Draws a view, as the card does, which takes what is not the card's own with it. */
  /** By how long the page was busy, in which no timer runs. */
  let busy = 0;
  const draw = (view: string, again = false, lasts = 0) => {
    relay.drawing();
    relay.lift();
    busy += lasts;
    if (view) {
      const own = [...card.children].filter((each) => !isRelays(each));
      for (const each of own) each.remove();
      // As Lit does, after what was put first in the card and before what was put last.
      const last = [...card.children].pop();
      if (last && relay['_move'] && !relay['_move'].into) last.insertAdjacentHTML('afterend', view);
      else card.insertAdjacentHTML('afterbegin', view);
      for (const cell of card.querySelectorAll<HTMLElement>('[data-at]')) {
        Object.assign(cell, { calendarCardMonthCell: Number(cell.dataset.at) });
      }
      for (const name of card.querySelectorAll<HTMLElement>('[data-month]')) {
        Object.assign(name, { calendarCardYearMonth: Number(name.dataset.month) });
      }
      for (const day of card.querySelectorAll<HTMLElement>('[data-of]')) {
        const timestamp = new Date(2027, 1, Number(day.dataset.of)).getTime();
        Object.assign(day, { calendarCardDaySlot: { kind: 'day', timestamp } });
      }
    }
    relay.drawn(again);
  };
  /** The browser's next frame, and what is done between that and the one after. */
  const frame = async () => {
    // What nobody said when it began does so with the frame that first shows it.
    for (const each of live())
      if (each.playState === 'running') each.startTime ??= performance.now();
    for (const run of frames.splice(0)) run(performance.now());
    await vi.advanceTimersByTimeAsync(0);
  };
  /** How long the next draw is held, looking every few milliseconds. */
  const heldFor = async (most = 2000) => {
    for (let at = 0; at <= most; at += 4) {
      if (!relay.held) return at;
      if (at % 16 === 0) await frame();
      await vi.advanceTimersByTimeAsync(4);
    }
    return Infinity;
  };
  /** Takes the card from Month to Day, until that shows. */
  const enter = async (took = 0) => {
    relay.begin(INTO);
    await heldFor();
    await vi.advanceTimersByTimeAsync(took);
    draw(GRID);
    await frame();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    [effects, frames, calm, hidden, editing] = [[], [], false, false, false];
    const passed = performance.now.bind(performance);
    busy = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => passed() + busy);
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('matchMedia', () => ({ matches: calm, addEventListener: () => {} }));
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const [left, top, width, height] = ((this as HTMLElement).dataset.box ?? '0 0 0 0')
        .split(' ')
        .map(Number);
      return new DOMRect(left, top, width, height);
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    HTMLElement.prototype.animate = function (
      this: HTMLElement,
      frames: Keyframe[],
      timing: { duration: number },
    ) {
      const effect = new Effect(this, frames, timing);
      effects.push(effect);
      return effect as unknown as Animation;
    } as unknown as typeof HTMLElement.prototype.animate;
    const host = document.createElement('div');
    document.body.append(host);
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<ha-card data-box="0 0 350 400"></ha-card>';
    card = root.querySelector('ha-card')!;
    relay = new Relay(asked);
    draw(MONTH);
  });

  afterEach(() => {
    relay.stop();
    root.host.remove();
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** The first value of what plays, and where it goes: what leaves before the draw stops well before that. */
  const ends = (each: Effect) => {
    const left = relay['_left'].map(({ layer }) => layer.motions);
    const way = [relay['_motions'], relay['_closing'], ...left]
      .map((motions) => motions['_ways'].get(each as unknown as Animation))
      .find((found) => found);
    return [each.way[0], way?.at(1) ?? each.way[each.way.length - 1]];
  };
  const px = (value: unknown) => Number(/(-?[\d.e-]+)px\)?$/.exec(String(value))?.[1]);

  it('parts the month under the week pressed: that one up under the weekdays with those before it, the rest down', () => {
    relay.begin(INTO);
    expect(ends(of('#week-1')[0])[1]).toBe('translateY(-100px)');
    expect(ends(of('#week-0')[0])[1]).toBe('translateY(-100px)');
    // Its foot is at 270 of an area down to 370.
    expect(ends(of('#week-2')[0])[1]).toBe('translateY(100px)');
  });

  it('has the day stand still where what it came out of before is no longer there', async () => {
    const away = () => of('.grid-container').map(ends);
    await enter();
    expect(away()).toHaveLength(1);
    relay.stop();
    draw(MONTH.replace(/2027-02-(?=0[89]|1[0-4])/g, '2026-02-').replace(/data-at="\d+"/g, ''));
    relay.begin(INTO);
    await heldFor();
    draw(GRID);
    expect(away()).toEqual([]);
  });

  /** Two weeks over a list of 100 px that is scrolled past its first day, all but a pixel of it. */
  const overList = (rows: number, scroller = 'month-days') =>
    MONTH.split(box('0 50 350 320'))
      .join(box('0 50 350 220'))
      .replace(
        /class="content-container" data-box="[^"]*">/,
        `class="content-container" ${box('0 50 350 320')} style="overflow-x: hidden; overflow-y: auto">
          <div class="month-under" ${box('0 50 350 320')}>`,
      )
      .replace(
        /<\/div>\s*<\/div>$/,
        `</div><div class="month-foot" ${box('0 270 350 30')}></div>
          <div class="month-side" ${box('0 270 350 100')}>
            <div class="${scroller}" ${box('0 270 350 100')}
              style="overflow-x: hidden; overflow-y: auto; mask-image: linear-gradient(#000, #0000)">
              <div class="past" id="past" ${box('0 130 350 141')}>${'<i></i>'.repeat(rows)}</div>
              <div class="read" id="read" ${box('0 271 350 300')}>
                <div class="month-day-list-heading" ${box('0 271 350 30')}></div>${'<i></i>'.repeat(rows)}</div>
            </div></div></div></div>`,
      );

  it.each([
    ['a list that runs on', 'month-days', 150],
    [
      'one day’s few rows, which go to their start once they are out of the page',
      'month-day-list-rows',
      2,
    ],
  ])('cuts %s where it did as it leaves, with its fade', async (_what, scroller, rows) => {
    draw(overList(rows, scroller));
    card.querySelector(`.${scroller}`)!.scrollTop = 140;
    await enter();
    const layer = card.querySelector('.relay-layer')!.shadowRoot!;
    const shell = layer.querySelector<HTMLElement>(`.${scroller}`)!;
    const { overflow, top, height } = shell.style;
    expect([shell.dataset.bare, overflow, top, height]).toEqual(['', 'hidden', '0px', '100px']);
    const fade = ['mask', 'mask-image'].map((name) => shell.style.getPropertyValue(name));
    expect(fade).toEqual(['', 'linear-gradient(#000, #0000)']);
    // Each day where it was painted, by the list's own edge.
    const days = [...shell.querySelectorAll<HTMLElement>('.past, .read')];
    const drawn = days.filter(({ style }) => style.display !== 'none');
    expect(drawn.map(({ style }) => style.top)).toEqual(['-140px', '1px']);
  });

  describe('shows nothing on the way that was out of view', () => {
    const SCROLLS = 'style="overflow-x: hidden; overflow-y: auto"';
    /** Days of a list, the first and the one pressed across an edge of what scrolls them. */
    const LIST = `${HEADING}<div class="content-container" ${box('0 50 350 320')} ${SCROLLS}>
      ${[-30, 90, 290, 490]
        .map(
          (top, at) => `<table class="day-table" id="day-${8 + at}" data-of="${8 + at}"
            ${box(`0 ${top} 350 ${at === 0 ? 120 : 200}`)}></table>`,
        )
        .join('')}</div>`;
    /** Weeks that scroll in a part of the month, which is no piece itself: the last is cut in half. */
    const WEEKS = MONTH.replace('50 350 320">', `50 350 320" ${SCROLLS}>`).replace(
      /(<div class="month-week" id="week-0"[^]*)<\/div><\/div>$/,
      `<div class="month-weeks" ${box('0 70 350 250')} ${SCROLLS}>$1</div></div></div>`,
    );

    const boxed = (el: Element | null) => el?.closest<HTMLElement>('[data-box]');
    /** What shows of an element, from its own top, with all that plays a share of its way out. */
    const shown = (el: HTMLElement, share: number): [number, number] | null => {
      const isOut = el.getRootNode() !== root;
      // Out of the card it is where its style says, and in it where it is drawn.
      const heightOf = (each: HTMLElement) =>
        isOut ? parseFloat(each.style.height) : each.getBoundingClientRect().height;
      let [from, to, top] = [0, heightOf(el), 0];
      for (let each: HTMLElement | null = el; each && each !== card; each = each.parentElement) {
        const { style } = each;
        if (style.display === 'none') return null;
        const own = each.getBoundingClientRect();
        const cuts = /hidden|auto/.test(style.overflow || style.overflowY);
        const inset = /inset\((.*)\)/.exec(style.clipPath)?.[1].split(' ').map(parseFloat);
        const [over, , under = over] = inset ?? [cuts && each !== el ? 0 : -Infinity];
        from = Math.max(from, over - top);
        if (under > -Infinity) to = Math.min(to, heightOf(each) - under - top);
        const stands = isOut
          ? parseFloat(style.top) || 0
          : each.dataset.box
            ? own.top - boxed(each.parentElement)!.getBoundingClientRect().top
            : 0;
        const goes = live()
          .filter(({ on, property }) => on === each && property === 'transform')
          .flatMap(({ way }) => way.map(px))
          .sort((a, b) => Math.abs(b) - Math.abs(a))[0];
        top += stands + share * (goes ?? 0);
      }
      return to - from > 1 ? [from, to] : null;
    };
    const pieces = () =>
      [card, ...[...card.querySelectorAll('.relay-layer')].map(({ shadowRoot }) => shadowRoot!)]
        .flatMap((each) => [...each.querySelectorAll<HTMLElement>('[id][data-box]')])
        .filter(({ dataset }) => dataset.bare === undefined);

    it.each<[string, () => string, Move, string[]]>([
      ['a day across the foot of a list', () => LIST, { ...INTO, over: 'agenda' }, ['day-10 0-80']],
      [
        'a week cut by what scrolls the weeks',
        () => WEEKS,
        { ...INTO, date: new Date(2027, 1, 17) },
        ['week-2 0-50'],
      ],
      ['the day before the one a list is scrolled to', () => overList(150), INTO, ['read 0-99']],
    ])('%s', async (_what, view, move, cut) => {
      const show = () => {
        draw(view());
        const list = card.querySelector('.month-days');
        if (list) list.scrollTop = 140;
      };
      relay.stop();
      show();
      const rest = new Map(pieces().map((el) => [el.id, shown(el, 0)]));
      const parts = [...rest].map(([id, part]) => `${id} ${part?.map(Math.round).join('-')}`);
      expect(parts).toEqual(expect.arrayContaining(cut));
      const revealed = () =>
        pieces().flatMap((el) => {
          const [was, now] = [rest.get(el.id) ?? [0, 0], shown(el, 0.5)];
          const isMore = now && (now[0] < was[0] - 1 || now[1] > was[1] + 1);
          return isMore ? [`${el.id} ${now.join('-')}`] : [];
        });
      const moving = () => live().filter(({ property }) => property === 'transform').length;

      relay.begin(move);
      expect([moving() > 0, revealed()]).toEqual([true, []]);
      // Turned around before the draw, from where they are painted by then.
      const styles = window.getComputedStyle.bind(window);
      const halfway = vi.spyOn(window, 'getComputedStyle').mockImplementation((each) => {
        const goes = px((each as HTMLElement).style.transform) / 2;
        return goes
          ? ({ transform: `matrix(1, 0, 0, 1, 0, ${goes})`, opacity: '1' } as CSSStyleDeclaration)
          : styles(each);
      });
      relay.begin({ ...move, into: false });
      halfway.mockRestore();
      expect([moving() > 0, revealed()]).toEqual([true, []]);
      relay.stop();

      relay.begin(move);
      await heldFor();
      draw(GRID);
      await frame();
      expect([layers(), moving() > 0, revealed()]).toEqual([1, true, []]);
      relay.stop();

      relay.begin({ ...move, into: false });
      await heldFor();
      show();
      expect([moving() > 0, revealed()]).toEqual([true, []]);
      relay.stop();
      expect(pieces().filter(({ style }) => style.clipPath !== '')).toEqual([]);
    });
  });

  it('leaves weeks where they are that are scrolled out of sight, over a list under the month', () => {
    const weeks = MONTH.split(box('0 50 350 320'))
      .join(box('0 50 350 220'))
      .replace(
        /class="content-container" data-box="[^"]*"/,
        `class="content-container" ${box('0 50 350 320')}`,
      )
      .replace(
        /<\/div>\s*<\/div>$/,
        `</div><div class="month-foot" id="list" ${box('0 270 350 100')}></div></div>`,
      );
    draw(weeks);
    relay.begin({ ...INTO, date: new Date(2027, 1, 3) });
    expect(ends(of('#week-1')[0])[1]).toBe('translateY(200px)');
    expect(ends(of('#list')[0])[1]).toBe('translateY(200px)');
    // At 270 and on, where the month's own frame ends.
    expect(of('#week-2')).toEqual([]);
  });

  it.each([
    ['after', '350 50 250 320', 0, 'translateX(250px)'],
    ['before', '0 50 250 320', 250, 'translateX(-250px)'],
  ])('sends a list that stands %s its weeks out at its own side', (_side, at, by, goes) => {
    const moved = MONTH.replace(
      /data-box="(\d+)/g,
      (_all, left) => `data-box="${Number(left) + by}`,
    );
    const [head, body] = moved.split('<div class="month-container"');
    draw(
      `${head.replace(/data-box="\d+ 50 350 320">\s*$/, box('0 50 600 320') + '>')}<div class="month-side" id="list" ${box(at)}></div><div class="month-container"${body}`,
    );
    relay.begin(INTO);
    expect(of('#list').map(ends)).toEqual([[expect.any(String), goes]]);
    expect(ends(of('#week-2')[0])[1]).toBe('translateY(100px)');
  });

  it.each([0, 40, 400])(
    'moves something in its first frame, and no more than a little until the day is there, after %d ms last time',
    (took) => {
      relay['_took'].day = took;
      relay.begin(INTO);
      const [week] = of('#week-2');
      const at = (passed: number) => px(week.at(passed));
      expect(at(0)).toBeGreaterThan(0.5);
      // It is seen to go on, all along.
      expect(at(took / 2)).toBeGreaterThan(at(0) - 0.001);
      expect(at(took)).toBeLessThan(20);
      // However much longer it takes this time, as with the first of a card: no day is there to be uncovered.
      for (const late of [200, 800, 3000]) expect(at(took + late)).toBeLessThan(21);
      // A straight line between two steps has to look round.
      const { duration } = week.effect.getTiming();
      // Over by itself WebKit would show what it is styled as, which is where it goes.
      expect(duration).toBeGreaterThan(took + 8000);
      const [last, ...before] = week.frames.map(({ offset }) => offset! * duration).reverse();
      expect(last).toBe(duration);
      before
        .slice(1)
        .forEach((each, step) => expect(before[step] - each).toBeLessThanOrEqual(24.1));
    },
  );

  it.each([0, 20, 100, 450, 3000])(
    'goes on from where it is as the day is there, however busy the page was: %d ms',
    async (lasts) => {
      relay['_took'].day = 100;
      relay.begin(INTO);
      const [week] = of('#week-2');
      await heldFor();
      const began = week.startTime!;
      draw(GRID, false, lasts);
      const stands = px(week.at(performance.now() - began));
      const layer = card.querySelector('.relay-layer')!.shadowRoot!;
      const over = (property: string) =>
        live().find(
          (each) =>
            layer.contains(each.on) &&
            each.property === property &&
            each.on.matches('#week-2, :has(#week-2)'),
        )!;
      const goes = over('transform');
      expect(Math.abs(px(goes.way[0]) - stands)).toBeLessThan(2);
      expect(px(goes.way[goes.way.length - 1])).toBe(100);
      // Nothing of it had faded until then.
      expect(ends(over('opacity'))).toEqual(['1', '0']);
      // At its own pace from there, and no longer than a move that waits for nothing.
      expect(goes.effect.getTiming().duration).toBeLessThanOrEqual(500);
      // Drawn again once that was seen, it goes on fading from what it shows.
      await frame();
      relay['_phase'] = 'waiting';
      await vi.advanceTimersByTimeAsync(150);
      const shows = over('opacity');
      const [least, most] = [shows.at(175), shows.at(150)].map(Number);
      draw(GRID);
      const now = Number(over('opacity').way[0]);
      expect([now >= least, now <= most, most < 1]).toEqual([true, true, true]);
    },
  );

  it('has what left go on with what comes where the card draws again before a frame, and that took long', async () => {
    relay['_took'].day = 400;
    relay.begin(INTO);
    await heldFor();
    draw(GRID);
    const gone = () => {
      const [, , after] = overDay();
      // The weeks after the one pressed go down by 100, and the hours come up by 160.
      return [px(after.way[0]) / 100, 1 - px(of('.grid-container')[0].way[0]) / 160];
    };
    const first = gone();
    expect(first[0]).toBeCloseTo(first[1], 2);
    await vi.advanceTimersByTimeAsync(300);
    draw(GRID);
    const again = gone();
    expect(again[0]).toBeGreaterThan(first[0] + 0.02);
    expect(again[0]).toBeCloseTo(again[1], 2);
  });

  it('goes on from there once more where the card draws again after that was seen', async () => {
    await enter();
    const was = of('.grid-container')[0];
    await vi.advanceTimersByTimeAsync(0);
    relay['_phase'] = 'waiting';
    await vi.advanceTimersByTimeAsync(150);
    draw(GRID);
    const now = of('.grid-container')[0];
    expect(now).not.toBe(was);
    // Between two steps of it, and not back where it began.
    expect(px(now.way[0])).toBeLessThanOrEqual(px(was.at(150)));
    expect(px(now.way[0])).toBeGreaterThanOrEqual(px(was.at(175)));
    expect(px(was.at(150))).toBeLessThan(0.9 * px(was.way[0]));
  });

  it('writes every value out, one property an effect, all by one clock', async () => {
    await enter();
    const all = live();
    expect(all.length).toBeGreaterThan(10);
    for (const { frames: keys, property, startTime, effect } of all) {
      expect([keys[0].offset, keys[keys.length - 1].offset]).toEqual([0, 1]);
      const other = property === 'transform' ? 'opacity' : 'transform';
      for (const key of keys) {
        expect(String(key[property])).not.toMatch(/undefined|NaN/);
        expect(key).not.toHaveProperty(other);
      }
      expect([startTime, effect.getTiming()]).toEqual([
        all[0].startTime,
        all[0].effect.getTiming(),
      ]);
    }
  });

  it('tells no effect when it began, before the draw or with it', async () => {
    relay.begin(INTO);
    // Told so they would not be pending, and WebKit might take them over only once the page is at rest.
    expect(live().length).toBeGreaterThan(3);
    for (const { startTime } of live()) expect(startTime).toBeNull();
    await heldFor();
    draw(GRID);
    expect(live().length).toBeGreaterThan(3);
    for (const { startTime } of live()) expect(startTime).toBeNull();
    await frame();
    relay.begin(BACK);
    for (const { startTime } of overDay()) expect(startTime).toBeNull();
    await heldFor();
    draw(MONTH);
    for (const { startTime } of live()) expect(startTime).toBeNull();
  });

  it.each([
    ['as much later as the browser took to paint, in WebKit', true, 80],
    ['with the last of its effects, in any other', false, 0],
  ])('ends %s', async (_name, isWebKit, late) => {
    if (isWebKit) vi.stubGlobal('GestureEvent', class {});
    relay.begin(INTO);
    await heldFor();
    draw(GRID);
    for (const each of live()) each.startTime ??= performance.now();
    for (const run of frames.splice(0)) run(performance.now());
    // The frame that first shows the day.
    busy += 80;
    await vi.advanceTimersByTimeAsync(0);
    for (const each of live()) each.finish();
    await vi.advanceTimersByTimeAsync(0);
    if (late > 0) {
      await vi.advanceTimersByTimeAsync(late - 1);
      expect(layers()).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
    }
    expect(layers()).toBe(0);
  });

  it('keeps no effect that another took the place of', async () => {
    const motions = relay['_motions'];
    const element = document.createElement('div');
    for (let at = 0; at < 3; at += 1) {
      motions.play(element, 'opacity', fades(0, 1), paced(100));
    }
    expect(motions.all).toHaveLength(1);
    expect(motions['_ways']).toBeInstanceOf(WeakMap);
  });

  it('measures at rest before the browser has begun anything, too', () => {
    relay.begin(INTO);
    relay.begin(BACK);
    const [week] = of('#week-2');
    relay.atRest(() => expect(week.currentTime).toBe(week.effect.getTiming().duration));
    expect([week.startTime, week.currentTime, week.playState]).toEqual([null, 0, 'running']);
  });

  it('is styled as where it goes, for a browser that lets go of an effect that is over', () => {
    relay.begin(INTO);
    const [week] = of('#week-2');
    expect(week.on.style.transform).toBe('translateY(100px)');
  });

  it('never fades the day, which lies under the weeks as one sheet', async () => {
    await enter(300);
    expect(of('.grid-container', 'opacity')).toEqual([]);
    expect(of('.content-container', 'opacity')).toEqual([]);
    const [hours] = of('.grid-container');
    // From where the month parted, 270, up to the top of the hours at 110.
    expect(ends(hours)).toEqual(
      ['translateY(0px)', 'translateY(0px)'].map((_, at) =>
        at ? 'translateY(0px)' : hours.way[0],
      ),
    );
    expect(px(hours.way[0])).toBeLessThanOrEqual(160);
    // By less than a fifth, though the draw took long.
    expect(px(hours.way[0])).toBeGreaterThan(0.8 * 160);
  });

  /** What moves over the day: each side of the month as one, with the card's ground behind it. */
  const overDay = () => {
    const layer = card.querySelector('.relay-layer')!.shadowRoot!;
    return live().filter((each) => layer.contains(each.on) && each.property === 'transform');
  };

  it('takes the weeks out of the card for the draw, as few groups that go on from where they were', async () => {
    relay.begin(INTO);
    await heldFor();
    const week = card.querySelector<HTMLElement>('#week-2')!;
    draw(GRID);
    const layer = card.querySelector<HTMLElement>('.relay-layer')!;
    expect(layer.inert).toBe(true);
    expect(layer.shadowRoot!.contains(week)).toBe(true);
    // The weeks before, the one pressed, those after.
    expect(overDay().map((each) => ends(each)[1])).toEqual([
      'translateY(-100px)',
      'translateY(-100px)',
      'translateY(100px)',
    ]);
    expect(root.querySelector('.month-week')).toBeNull();
  });

  it('fades the weeks on the way in only once the day is under them', async () => {
    relay.begin(INTO);
    expect(of('.month-week', 'opacity')).toEqual([]);
    await heldFor();
    draw(GRID);
    const layer = card.querySelector('.relay-layer')!.shadowRoot!;
    const fading = live().filter(
      ({ on, property }) =>
        layer.contains(on) &&
        property === 'opacity' &&
        (on.matches('.month-week') || on.querySelector('.month-week')),
    );
    expect(fading.length).toBeGreaterThanOrEqual(3);
    // From full strength, however far they have gone by then.
    for (const each of fading) expect(ends(each)).toEqual(['1', '0']);
  });

  it('puts it all back where the card draws the same view after all', async () => {
    const before = card.innerHTML;
    relay.begin(INTO);
    await heldFor();
    draw('');
    expect(card.innerHTML).toBe(before);
    expect([relay.runs, live(), layers()]).toEqual([false, [], 0]);
  });

  it('has the tray behind a day’s weekdays go as it is asked to, before the month’s cover it', async () => {
    const tray = GRID.replace(
      '</div>\n  <div class="content-container"',
      `<div class="week-tray" ${box('0 44 350 66')}></div></div>\n  <div class="content-container"`,
    );
    relay.begin(INTO);
    await heldFor();
    draw(tray);
    // It comes with the row that holds it.
    expect(card.querySelector('.week-row > .week-tray')).not.toBeNull();
    expect(of('.week-row', 'opacity')).toHaveLength(1);
    expect(of('.week-tray', 'opacity')).toEqual([]);
    relay.stop();
    relay.begin(BACK);
    const way = of('.week-tray', 'opacity')[0].way;
    expect(Number(way[way.length - 1])).toBeLessThan(Number(way[0]) - 0.1);
    await heldFor();
    draw(MONTH);
    expect(ends(of('.week-tray', 'opacity', true)[0])[1]).toBe('0');
    relay.stop();
    // And it comes back where the day is turned to again before that draw.
    draw(tray);
    relay.begin(BACK);
    const upper = card.querySelector('.week-tray')!;
    const styles = window.getComputedStyle.bind(window);
    const half = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((each) =>
        each === upper ? ({ opacity: '0.49' } as CSSStyleDeclaration) : styles(each),
      );
    relay.begin(INTO);
    half.mockRestore();
    expect(ends(of('.week-tray', 'opacity')[0])).toEqual(['0.49', '1']);
    relay.stop();
  });

  it('has what stood in the heading gone before anything else shows there', async () => {
    relay.begin(INTO);
    const goes = of('.day-way-back', 'opacity')[0];
    expect(ends(goes)[1]).toBe('0');
    expect(Number(ends(goes)[0])).toBeGreaterThan(0.5);
    await heldFor();
    draw(GRID);
    const comes = of('.day-way-back', 'opacity')[0];
    const left = card.querySelector('.relay-layer')!.shadowRoot!;
    const copy = live().find(
      (each) =>
        each.property === 'opacity' &&
        left.contains(each.on) &&
        each.on.querySelector('.day-way-back'),
    )!;
    copy.way.forEach((shown, at) => {
      if (Number(shown) > 0) expect(Number(comes.way[at])).toBe(0);
    });
  });

  it.each([
    ['stands where it names the same month, said in full or not', false],
    ['goes and comes with a move to another month', true],
  ])('has a heading that %s', async (_what, renames) => {
    const title = () => of('.toolbar-month-slot', 'opacity').map((each) => ends(each)[1]);
    // As a narrow List draws it: short, with the name in full for a screen reader.
    draw(MONTH.replace('February 2027', 'Feb 2027<span class="label-name">February 2027</span>'));
    relay.begin({ ...INTO, renames });
    expect(title()).toEqual(renames ? ['0'] : []);
    await heldFor();
    draw(GRID.replace('February 2027', renames ? 'Mar 2027' : 'Feb 2027'));
    expect(title()).toEqual(renames ? ['1'] : []);
  });

  describe('holds the next draw', () => {
    it('until the browser had a frame, however long the last took', async () => {
      relay['_took'].day = 900;
      relay.begin(INTO);
      const held = await heldFor();
      expect(held).toBeGreaterThan(0);
      expect(held).toBeLessThan(40);
    });

    it('not for good where the browser gives no frame', async () => {
      relay.begin(INTO);
      let isFree = false;
      void relay.held!.then(() => (isFree = true));
      await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
      expect([relay.held, isFree]).toEqual([null, true]);
    });

    it('no more once something ends it', async () => {
      relay.begin(INTO);
      let isFree = false;
      void relay.held!.then(() => (isFree = true));
      relay.stop();
      await Promise.resolve();
      expect([relay.held, isFree, relay.runs, live()]).toEqual([null, true, false, []]);
      expect(card.querySelector('.month-week')!.hasAttribute('style')).toBe(false);
    });
  });

  it.each([
    ['less motion is asked for', () => (calm = true)],
    ['the page is hidden', () => (hidden = true)],
    ['the card is edited', () => (editing = true)],
  ])('moves and holds nothing where %s', (_name, set) => {
    set();
    relay.begin(INTO);
    expect([relay.held, relay.settled, relay.runs, effects]).toEqual([null, null, false, []]);
  });

  it('doesn’t play on a card drawn at a scale, where nothing would be in its place', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(437);
    relay.begin(INTO);
    expect([relay.runs, live()]).toEqual([false, []]);
  });

  it('ends at once where the page is hidden meanwhile', async () => {
    await enter();
    expect(layers()).toBe(1);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect([relay.held, relay.runs, live(), layers()]).toEqual([null, false, [], 0]);
  });

  it('shows the card’s ground where a draw takes longer than the last, and joins in when it is there', async () => {
    relay['_took'].day = 60;
    relay.begin(INTO);
    await heldFor();
    await vi.advanceTimersByTimeAsync(1600);
    // Nothing refused, nothing ended, and where the weeks go is how they are styled.
    expect([relay.runs, card.querySelector<HTMLElement>('#week-2')!.style.transform]).toEqual([
      true,
      'translateY(100px)',
    ]);
    draw(GRID);
    const [hours] = of('.grid-container');
    expect(ends(hours)[1]).toBe('translateY(0px)');
    expect(of('.grid-container', 'opacity')).toEqual([]);
    await frame();
    for (const each of live()) each.finish();
    await vi.advanceTimersByTimeAsync(0);
    await frame();
    expect([relay.runs, live(), layers()]).toEqual([false, [], 0]);
  });

  it('sets out on a first visit as fast as the card’s longest draw has it, and comes no further', () => {
    relay['_longest'] = 200;
    relay.begin(INTO);
    // No draw of a day to go by yet.
    const [week] = of('#week-2');
    expect(px(week.at(200))).toBeGreaterThan(11);
    expect(px(week.at(200))).toBeLessThan(13);
    expect(px(week.at(2000))).toBeLessThan(21);
  });

  it('shows nothing between two passes of a draw', async () => {
    relay.begin(INTO);
    await heldFor();
    draw(GRID, true);
    expect(of('.content-container', 'opacity')[0].way).toEqual([0, 0]);
    draw(GRID);
    expect(of('.content-container', 'opacity')).toEqual([]);
    expect(of('.grid-container')).toHaveLength(1);
  });

  it('has each date go from where its month has it to where the week over the day does', async () => {
    await enter();
    const dates = of('.week-day > .day');
    expect(dates).toHaveLength(7);
    for (const each of dates) {
      const [from, to] = ends(each);
      expect(to).toBe('translate(0px, 0px)');
      // From the corner of its cell at 170 to the middle of its day at 72.
      const [, x, y] = /translate\((.*)px, (.*)px\)/.exec(String(from))!.map(Number);
      expect(x).toBeGreaterThan(14);
      expect(y).toBeGreaterThan(95);
      expect(y).toBeLessThanOrEqual(98);
    }
  });

  it.each([
    ['near their end, where WebKit scrolls them back as it lays out the card', 228],
    ['anywhere else', 60],
  ])('keeps the hours where they stand, %s', async (_where, stands) => {
    relay.begin(INTO);
    await heldFor();
    draw(GRID);
    const area = card.querySelector<HTMLElement>('.content-container')!;
    let [top, children] = [stands, card.childElementCount];
    const own = (name: string, get: () => number, set?: (to: number) => void) =>
      Object.defineProperty(area, name, { configurable: true, get, set });
    own('clientHeight', () => 372);
    own('scrollHeight', () => 600);
    own(
      'scrollTop',
      () => {
        // By the 40 px of the week over them, whenever something came into the card or went.
        if (card.childElementCount !== children) top = Math.min(top, 600 - 372 - 40);
        children = card.childElementCount;
        return top;
      },
      (to) => (top = to),
    );
    await frame();
    for (const each of live()) each.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect([layers(), area.scrollTop]).toEqual([0, stands]);
    await frame();
    expect([relay.runs, area.scrollTop]).toEqual([false, stands]);
  });

  it('leaves nothing behind', async () => {
    await enter();
    // A date of a view that is gone, with all it stood in.
    relay['_handed'] = [document.createElement('span')];
    relay['_sources'] = new Map([['2027-02-10', document.createElement('span')]]);
    relay['_headed'] = new Map([[document.createElement('span'), 1]]);
    for (const each of live()) each.finish();
    await vi.advanceTimersByTimeAsync(0);
    await frame();
    expect([relay.runs, relay.settled, live(), layers()]).toEqual([false, null, [], 0]);
    expect([relay['_handed'], [...relay['_sources']], [...relay['_headed']]]).toEqual([[], [], []]);
    expect(card.querySelector('[style]')).toBeNull();
  });

  describe('on the way back', () => {
    it('has the frame of weeks that scroll reach down to where the last of them come from', async () => {
      // The third week ends past the frame's foot, over a list, and a fourth is out of view.
      const scrolls = MONTH.replace(
        /(<div class="month-week" id="week-0")/,
        `<div class="month-track" ${box('0 70 350 260')}>$1`,
      ).replace(
        /<\/div><\/div>$/,
        `<div class="month-week" id="week-3" ${box('0 370 350 100')}></div></div></div>
          <div class="month-foot" ${box('0 330 350 40')}></div></div>`,
      );
      const written = () => {
        const { paddingBottom, marginBottom } =
          card.querySelector<HTMLElement>('.month-track')!.style;
        const weeks = [...card.querySelectorAll<HTMLElement>('.month-week')];
        return [paddingBottom, marginBottom, ...weeks.map(({ style }) => style.visibility)];
      };
      draw(scrolls);
      relay.begin(INTO);
      expect(written()).toEqual(['', '', '', '', '', '']);
      await heldFor();
      draw(GRID);
      await frame();
      relay.stop();
      relay.begin(BACK);
      await heldFor();
      draw(scrolls);
      // The area ends at 370. What stands in the frame keeps its place.
      expect(written()).toEqual(['40px', '-40px', '', '', '', 'hidden']);
      expect(px(of('#week-2')[0].way[0])).toBeGreaterThan(0);
      relay.stop();
      expect(written()).toEqual(['', '', '', '', '', '']);
    });

    it('closes the weeks over the day at full strength, each from as far as it went', async () => {
      await enter();
      relay.stop();
      relay.begin(BACK);
      await heldFor();
      draw(MONTH);
      expect(of('#week-0', 'opacity')).toEqual([]);
      expect(of('#week-2', 'opacity')).toEqual([]);
      expect(ends(of('#week-2')[0])[1]).toBe('translateY(0px)');
      expect(px(of('#week-2')[0].way[0])).toBeGreaterThan(90);
      expect(px(of('#week-0')[0].way[0])).toBeLessThan(-90);
      // The day lies under them, first in the card.
      expect(card.firstElementChild!.className).toBe('relay-layer');
      // Only the week that was there all along crosses over.
      expect(of('#week-1', 'opacity')).toHaveLength(1);
    });

    it.each([
      // Hours from 110 to 370, over which the weeks met at 270, or at 170 and so right at their top.
      ['the second week', DAY, [-160, 100]],
      ['the first week, where the day itself has no way to go', new Date(2027, 1, 3), [-60, 200]],
    ])('has its ground close in before the draw, over a day of %s', async (_week, date, goes) => {
      makeSolid();
      relay.begin({ ...INTO, date });
      await heldFor();
      draw(GRID);
      relay.stop();
      const before = effects.length;
      relay.begin({ ...BACK, date });
      const strips = effects.slice(before).filter(({ on }) => on.style.background !== '');
      expect(strips.map((each) => ends(each)[1])).toEqual(['translateY(0px)', 'translateY(0px)']);
      strips.forEach((each, at) => {
        expect(px(each.way[0]) / goes[at]).toBeGreaterThan(0.93);
        expect(px(each.way[0]) / goes[at]).toBeLessThan(1);
      });
      // The weeks come to lie on it: it goes on by the same edges, in step with them, and nothing else
      // covers the day, however often the card draws before a frame.
      await heldFor();
      draw(MONTH);
      draw(MONTH);
      const goesOn = live().filter(({ on }) => grounds().includes(on));
      goesOn.forEach((each, at) => {
        expect(ends(each)[1]).toBe('translateY(0px)');
        expect(px(each.way[0]) / goes[at]).toBeGreaterThan(0.9);
        expect(px(each.way[0]) / goes[at]).toBeLessThanOrEqual(px(strips[at].way[0]) / goes[at]);
      });
      expect(grounds()).toHaveLength(2);
      expect(goesOn[1].effect.getTiming()).toEqual(of('#week-2')[0].effect.getTiming());
      // And under each week that comes, which is never quite in step with that.
      const color = (week: string) =>
        card.querySelector<HTMLElement>(week)!.style.getPropertyValue('background-color');
      expect(color('#week-2')).toBe('rgb(255, 255, 255)');
      // Over the day, and under the weeks.
      expect([...card.children].map(({ className }) => className).slice(0, 2)).toEqual([
        'relay-layer',
        '',
      ]);
      relay.stop();
      expect(color('#week-2')).toBe('');
      expect([...card.children].filter(({ className }) => className === '')).toEqual([]);
    });

    it('has the list’s heading come with it, under the button that stands over it', async () => {
      makeSolid();
      draw(overList(150));
      await enter();
      relay.stop();
      relay.begin(BACK);
      await heldFor();
      draw(overList(150));
      // What lies over that heading has no ground there, which the list under it has.
      const heading = card.querySelector('.month-day-list-heading')!;
      const { top, bottom } = heading.getBoundingClientRect();
      const color = (each: HTMLElement) => each.style.getPropertyValue('background-color');
      const over = [...card.querySelectorAll<HTMLElement>('.month-under > *')].filter((each) => {
        const own = each.getBoundingClientRect();
        return !each.contains(heading) && own.top < bottom && own.bottom > top;
      });
      expect(over.map((each) => [each.className, color(each)])).toEqual([['month-foot', '']]);
      expect(color(heading.closest<HTMLElement>('.month-side')!)).toBe('rgb(255, 255, 255)');
    });

    it('has it close in from where it is by then, over a day reached another way', async () => {
      makeSolid();
      draw(GRID);
      relay['_splits'].clear();
      relay.begin(BACK);
      expect(grounds()).toEqual([]);
      await heldFor();
      draw(MONTH);
      const strips = live().filter(({ on }) => grounds().includes(on));
      expect(strips.map((each) => ends(each)[1])).toEqual(['translateY(0px)', 'translateY(0px)']);
      expect(px(strips[0].way[0]) / -160).toBeGreaterThan(0.93);
      expect([...card.children].map(({ className }) => className).slice(0, 2)).toEqual([
        'relay-layer',
        '',
      ]);
      // By the same clock as the weeks on it.
      expect(strips[1].way.map(px)).toEqual(of('#week-2')[0].way.map(px));
    });

    it('has the day fade where one sees through the card and it could not be cut in time', async () => {
      draw(GRID);
      relay['_splits'].clear();
      relay['_took'].month = 250;
      relay.begin(BACK);
      await heldFor();
      const day = () =>
        live().filter(
          ({ on, property }) => property === 'opacity' && on.querySelector('.grid-container'),
        );
      relay.lift();
      const layer = card.querySelector('.relay-layer')!.shadowRoot!;
      expect(layer.querySelector('.grid-container')).not.toBeNull();
      expect(day()).toEqual([]);
      await vi.advanceTimersByTimeAsync(250);
      draw(MONTH);
      const [fading] = day();
      const at = (passed: number) => Number(fading.at(passed));
      expect([at(0), at(fading.effect.getTiming().duration)]).toEqual([1, 0]);
      expect(at(150)).toBeLessThan(0.9);
      expect(at(310)).toBeLessThan(0.1);
    });

    it('has none fade where it was', async () => {
      await enter();
      relay.stop();
      relay.begin(BACK);
      await heldFor();
      draw(MONTH);
      const fading = live().filter(
        ({ on, property }) => property === 'opacity' && on.querySelector('.grid-container'),
      );
      expect(fading).toEqual([]);
    });
  });

  /** Has the browser paint something elsewhere than where it rests. */
  const paint = (element: Element, transform: string, opacity: string) => {
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((each) =>
      each === element ? ({ transform, opacity } as CSSStyleDeclaration) : real(each),
    );
  };

  it('brings its pieces home on Back before the draw, which then moves nothing', async () => {
    relay.begin(INTO);
    const day = card.querySelectorAll('.month-day')[9];
    expect(day.getAttribute('aria-selected')).toBe('true');
    await vi.advanceTimersByTimeAsync(50);
    const [week] = of('#week-1');
    paint(week.on, 'matrix(1, 0, 0, 1, 0, -40)', '1');
    relay.begin(BACK);
    // From where it is painted, neither from its place nor from where it went.
    expect(of('#week-1').map(ends)).toEqual([['translate(0px, -40px)', 'translate(0px, 0px)']]);
    expect(week.on.hasAttribute('style')).toBe(false);
    expect(day.getAttribute('aria-selected')).toBe('false');
    expect(await heldFor()).toBeLessThan(40);
    const before = effects.length;
    draw('');
    expect(effects).toHaveLength(before);
    for (const each of live()) each.finish();
    await vi.advanceTimersByTimeAsync(0);
    await frame();
    expect([relay.runs, live(), layers()]).toEqual([false, [], 0]);
  });

  it('turns around on Back after the draw, the weeks from where they are painted', async () => {
    await enter();
    const month = card.querySelector('.relay-layer')!;
    const lower = overDay()[2].on;
    paint(lower, 'matrix(1, 0, 0, 1, 0, 60)', '0.4');
    relay.begin(BACK);
    const [comes] = live().filter((each) => each.on === lower && each.property === 'transform');
    // From there, less what the first frame shows of the way.
    expect(px(comes.way[0])).toBeGreaterThan(57);
    expect(px(comes.way[0])).toBeLessThanOrEqual(60);
    expect(ends(comes)[1]).toBe('translate(0px, 0px)');
    const [shows] = live().filter((each) => each.on === lower && each.property === 'opacity');
    expect(Number(ends(shows)[0])).toBeCloseTo(0.4, 0);
    expect(ends(shows)[1]).toBe('1');
    await heldFor();
    draw(MONTH);
    // The card's own from there on.
    expect(month.isConnected).toBe(false);
    expect(of('#week-2', 'opacity')).toEqual([]);
    expect(layers()).toBe(1);
  });

  it('has what comes home go on with what is drawn in its place, by one clock', async () => {
    await enter();
    const comesHome = overDay().map(({ on }) => on);
    relay.begin(BACK);
    await heldFor();
    await vi.advanceTimersByTimeAsync(300);
    relay.lift();
    const home = live().filter(({ on }) => comesHome.includes(on));
    expect(home.length).toBeGreaterThan(0);
    draw(MONTH);
    const { duration } = of('#week-2')[0].effect.getTiming();
    for (const each of live().filter(({ on }) => comesHome.includes(on))) {
      expect(each.effect.getTiming().duration).toBe(duration);
    }
    expect(duration).toBeLessThanOrEqual(500);
  });

  it('has a week that is at the top already stay there', () => {
    relay.begin({ ...INTO, date: new Date(2027, 1, 3) });
    const [week] = of('#week-0');
    expect(new Set(week.way.map(px))).toEqual(new Set([0]));
    expect(week.on.style.transform).toBe('translateY(0px)');
  });

  describe('turned around on the way back', () => {
    const goBack = async () => {
      await enter();
      relay.stop();
      relay.begin(BACK);
      await heldFor();
    };

    it('lays its ground once, however often the card draws before a frame', async () => {
      makeSolid();
      await goBack();
      draw(MONTH);
      const once = grounds().length;
      expect(once).toBeGreaterThan(0);
      draw(MONTH);
      expect(grounds()).toHaveLength(once);
      // The day comes home, with nothing closing over it any more.
      const day = card.querySelector('.relay-layer')!;
      await frame();
      relay.begin(INTO);
      expect(day.isConnected).toBe(true);
      expect(grounds()).toEqual([]);
    });

    it.each([true, false])(
      'has the weeks carry the ground then too, if the card has one: %s',
      async (isSolid) => {
        if (isSolid) makeSolid();
        await enter();
        relay.begin(BACK);
        await heldFor();
        draw(MONTH);
        for (const week of ['#week-0', '#week-2']) {
          const { style } = card.querySelector<HTMLElement>(week)!;
          expect(style.getPropertyValue('background-color')).toBe(
            isSolid ? 'rgb(255, 255, 255)' : '',
          );
        }
      },
    );

    it('opens the edges the day is cut at again on a card one sees through', async () => {
      await goBack();
      draw(MONTH);
      const layer = card.querySelector('.relay-layer')!.shadowRoot!;
      const boxes = [...layer.querySelectorAll<HTMLElement>('div')].filter(
        (each) => each.style.overflow === 'hidden' && live().some(({ on }) => on === each),
      );
      expect(boxes).toHaveLength(2);
      await frame();
      relay.begin(INTO);
      for (const each of boxes) {
        const [way] = live().filter(({ on }) => on === each);
        expect(ends(way)[1]).toBe('translate(0px, 0px)');
      }
    });
  });

  it('ends where the card draws another view than the one it left for', async () => {
    relay.begin(INTO);
    await heldFor();
    draw(`${HEADING}<div class="content-container"><div class="year"></div></div>`);
    expect([relay.runs, relay.settled, live(), layers()]).toEqual([false, null, [], 0]);
  });

  it('measures with every piece in its place, and has them go on from where they were', async () => {
    await enter();
    const moving = of('.grid-container')[0];
    const began = moving.startTime;
    let measured: number | null = null;
    relay.atRest(() => (measured = moving.currentTime));
    expect(measured).toBe(moving.effect.getTiming().duration);
    expect(moving.startTime).toBe(began);
  });

  describe.each([
    // The month pressed parts on its nearer side: Feb with those before it, wherever that is.
    ['left to right', false, { left: -200, right: 150 }, ['#column-0', '#column-1']],
    ['right to left', true, { left: -150, right: 200 }, ['#column-2', '#column-3']],
  ])('with a year in columns, %s', (_name, isRtl, goes, onLeft) => {
    const IN: Move = { over: 'year', under: 'month', into: true, date: DAY };
    const OUT: Move = { ...IN, into: false };
    const all = ['#column-0', '#column-1', '#column-2', '#column-3'];

    it('parts it to the sides, with the month under it standing still', async () => {
      draw(columns(isRtl));
      relay.begin(IN);
      for (const each of all) {
        const x = onLeft.includes(each) ? goes.left : goes.right;
        expect([each, ends(of(each)[0])[1]]).toEqual([each, `translateX(${x}px)`]);
      }
      await heldFor();
      draw(MONTH);
      expect(overDay().map((each) => ends(each)[1])).toEqual([
        `translateX(${goes.left}px)`,
        `translateX(${goes.right}px)`,
      ]);
      expect(of('.month-container')).toEqual([]);
    });

    it('closes it from the sides again, its ground from the first frame on', async () => {
      makeSolid();
      draw(columns(isRtl));
      relay.begin(IN);
      await heldFor();
      draw(MONTH);
      relay.stop();
      const before = effects.length;
      relay.begin(OUT);
      const strips = effects.slice(before).filter(({ on }) => on.style.background !== '');
      expect(strips.map((each) => ends(each)[1])).toEqual(['translateX(0px)', 'translateX(0px)']);
      const away = (each: Effect) => Number(/\((-?[\d.e-]+)px/.exec(String(each.way[0]))![1]);
      const near = (each: Effect, x: number) => {
        // As far as it went, but for what the first frame shows of the way.
        expect(away(each) / x).toBeGreaterThan(0.93);
        expect(away(each) / x).toBeLessThanOrEqual(1);
      };
      near(strips[0], goes.left);
      near(strips[1], goes.right);
      await heldFor();
      draw(columns(isRtl));
      for (const each of all) {
        near(of(each)[0], onLeft.includes(each) ? goes.left : goes.right);
        expect(ends(of(each)[0])[1]).toBe('translateX(0px)');
      }
      relay.stop();
      // However long the draw takes, its ground is seen to come in until then: about a sixth of its way, and no more than a quarter.
      relay['_took'].year = 400;
      draw(MONTH);
      relay.begin(OUT);
      const [strip] = effects.filter(
        ({ on, playState }) => on.style.background && playState === 'running',
      );
      const late = Number(/\((-?[\d.e-]+)px/.exec(String(strip.at(400)))![1]);
      expect(1 - late / goes.left).toBeGreaterThan(0.15);
      const most = Number(/\((-?[\d.e-]+)px/.exec(String(strip.at(5000)))![1]);
      expect(1 - most / goes.left).toBeLessThan(0.27);
      relay.stop();
      // Nor is there anything left of its ground.
      const bare = [...card.children].filter(({ className }) => className === '');
      expect([live(), layers(), bare]).toEqual([[], 0, []]);
    });
  });

  describe('reads all it has to before it writes, so that the browser lays the card out once', () => {
    /** What is read of the layout or the style once something on the card was written. */
    const readsAfterWriting = (run: () => void): string[] => {
      const reads: string[] = [];
      let wrote = false;
      // However it was written: by then there is a record of it.
      const records = new MutationObserver(() => {});
      const roots = [
        root,
        ...[...card.querySelectorAll('.relay-layer')].map((el) => el.shadowRoot!),
      ];
      for (const each of roots) {
        records.observe(each, { subtree: true, childList: true, attributes: true });
      }
      const undo: Array<() => void> = [];
      const wrap = (from: object, name: string, before: () => void) => {
        let on = from;
        while (!Object.getOwnPropertyDescriptor(on, name)) on = Object.getPrototypeOf(on) as object;
        const was = Object.getOwnPropertyDescriptor(on, name)!;
        const noted = (real: (...args: unknown[]) => unknown) =>
          function (this: unknown, ...args: unknown[]) {
            before();
            return real.apply(this, args);
          };
        Object.defineProperty(on, name, {
          ...was,
          ...(was.value ? { value: noted(was.value) } : { get: noted(was.get!) }),
        });
        undo.push(() => Object.defineProperty(on, name, was));
      };
      const look = () => void (wrote ||= records.takeRecords().length > 0);
      const reading = (name: string) => () => {
        look();
        if (wrote) reads.push(name);
      };
      wrap(window, 'getComputedStyle', reading('getComputedStyle'));
      for (const name of ['getBoundingClientRect', 'getClientRects']) {
        wrap(Element.prototype, name, reading(name));
      }
      for (const of of ['client', 'offset', 'scroll']) {
        for (const side of ['Left', 'Top', 'Width', 'Height']) {
          wrap(HTMLElement.prototype, `${of}${side}`, reading(`${of}${side}`));
        }
      }
      wrap(HTMLElement.prototype, 'animate', () => void (wrote = true));
      try {
        run();
        look();
      } finally {
        for (const each of undo) each();
        records.disconnect();
      }
      expect(wrote).toBe(true);
      return reads;
    };
    /** Draws a view, and looks at what follows on that. */
    const readsOnceDrawn = (view: string): string[] => {
      let reads: string[] | null = null;
      const drawn = relay.drawn.bind(relay);
      relay.drawn = (again) => void (reads = readsAfterWriting(() => drawn(again)));
      draw(view);
      Reflect.deleteProperty(relay, 'drawn');
      return reads!;
    };
    const ways: ReadonlyArray<readonly [string, string, string, Move]> = [
      ['a day', MONTH, GRID, INTO],
      ['a month', columns(), MONTH, { over: 'year', under: 'month', into: true, date: DAY }],
    ];

    it.each(ways)('into %s and back', async (_name, from, to, move) => {
      makeSolid();
      draw(from);
      for (const [each, view] of [
        [move, to],
        [{ ...move, into: false }, from],
      ] as const) {
        expect(readsAfterWriting(() => relay.begin(each))).toEqual([]);
        await heldFor();
        expect(readsAfterWriting(() => relay.lift())).toEqual([]);
        expect(readsOnceDrawn(view)).toEqual([]);
        relay.stop();
      }
    });

    it.each(ways)('into %s, turned around before it is drawn', async (_name, from, _to, move) => {
      makeSolid();
      draw(from);
      relay.begin(move);
      await frame();
      expect(readsAfterWriting(() => relay.begin({ ...move, into: false }))).toEqual([]);
    });

    it.each(ways)('into %s, turned around as it comes in, twice', async (_name, from, to, move) => {
      makeSolid();
      draw(from);
      relay.begin(move);
      await heldFor();
      draw(to);
      await frame();
      for (const [each, view] of [
        [{ ...move, into: false }, from],
        [move, to],
      ] as const) {
        expect(readsAfterWriting(() => relay.begin(each))).toEqual([]);
        await heldFor();
        expect(readsAfterWriting(() => relay.lift())).toEqual([]);
        expect(readsOnceDrawn(view)).toEqual([]);
        await frame();
      }
    });
  });

  describe('takes each weekday from its column’s end to the middle of its date', () => {
    const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    /** A band of them, each name so far from its column's start, and 20 px wide. */
    const band = (className: string, top: number, from: number) =>
      `<div class="month-weekdays ${className}" ${box(`0 ${top} 350 20`)}>${NAMES.map(
        (name, at) => `<div class="month-weekday" data-ink="${at * 50 + from}">${name}</div>`,
      ).join('')}</div>`;
    const month = MONTH.replace(/<div class="month-weekdays".*?<\/div>/, band('', 50, 25));
    const grid = GRID.replace('<div class="week-row"', `${band('week-band', 50, 15)}$&`);
    /** How far from its place each comes, and where it ends. */
    const names = () =>
      of('.month-weekday').map(({ way }) => [
        Number(/\((-?[\d.]+)px/.exec(String(way[0]))![1]),
        way[way.length - 1],
      ]);

    beforeEach(() => {
      // How far to the side something is, and how large: at its end while it is put there to be measured.
      const aside = (on: Element): [number, number] => {
        const moves = live().find((each) => each.on === on && each.property === 'transform');
        const passed = moves?.currentTime || performance.now() - (moves?.startTime ?? 0);
        const at = String(moves?.at(passed));
        const [x, scale] = [/\((-?[\d.]+)px/, /scale\((-?[\d.]+)\)/].map(
          (each) => each.exec(at)?.[1],
        );
        return [Number(x ?? 0), Number(scale ?? 1)];
      };
      vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
        const cell = this.startContainer as HTMLElement;
        return new DOMRect(Number(cell.dataset.ink ?? 0) + aside(cell)[0], 50, 20, 20);
      });
      const styleOf = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((on) => {
        if (!on.matches('.month-weekday, .week-day > .day, .month-date .day')) return styleOf(on);
        const [x, scale] = aside(on);
        const transform = `matrix(${scale}, 0, 0, ${scale}, ${x}, 0)`;
        return { transform, opacity: '1', fontSize: '16px' } as CSSStyleDeclaration;
      });
      draw(month);
    });

    it.each([
      ['in', INTO, month, grid, 10],
      ['back', BACK, grid, month, -10],
    ] as const)('on the way %s', async (_way, move, from, to, by) => {
      draw(from);
      relay.begin(move);
      await heldFor();
      draw(to);
      expect(names()).toEqual(NAMES.map(() => [by, 'translate(0px, 0px)']));
      relay.stop();
      expect(names()).toEqual([]);
    });

    it.each([0, 20, 400, 3000])(
      'from where it stood as the view was drawn, with its date: after %i ms',
      async (lasts) => {
        relay.begin(INTO);
        await heldFor();
        draw(grid, false, lasts);
        const xs = (selector: string) =>
          of(selector)[0].way.map((each) => Number(/\((-?[\d.]+)px/.exec(String(each))![1]));
        const [name, date] = [xs('.month-weekday'), xs('.week-day > .day')];
        // None of either was to be seen to the side before that: all of it is still to come.
        expect([name[0], date[0]]).toEqual([10, 15]);
        // And then each is as much of its way along as the other, to the end.
        name.forEach((x, at) => expect(x / 10).toBeCloseTo(date[at] / 15, 5));
        expect(name.slice(-2)).toEqual([expect.closeTo(0, 0), 0]);
      },
    );

    it('while up and down their row keeps step with the dates, which would run into them', async () => {
      // As where the heading takes a line more over a day.
      const lower = grid.replace('0 50 350 20', '0 80 350 20').replace(/ 72 20 20/g, ' 102 20 20');
      relay.begin(INTO);
      await heldFor();
      draw(lower, false, 400);
      const y = (selector: string) =>
        Number(/, (-?[\d.]+)px/.exec(String(of(selector)[0].way[0]))![1]);
      const left = [y('.month-weekdays') / (50 - 80), y('.week-day > .day') / (180 - 112)];
      expect(left[0]).toBeCloseTo(left[1], 5);
      expect(left[0]).toBeLessThan(0.99);
    });

    it.each([
      ['in', INTO, month, grid, 1],
      ['back', BACK, grid, month, -1],
    ] as const)(
      'with its date from where both are as the move on the way %s turns around, and not before the draw',
      async (_way, move, from, to, way) => {
        draw(from);
        relay.begin(move);
        await heldFor();
        draw(to);
        await frame();
        await vi.advanceTimersByTimeAsync(250);
        const dates = move.into ? '.week-day > .day' : '#week-1 .month-date .day';
        const x = (each: Effect, at: number) =>
          Number(/\((-?[\d.]+)px/.exec(String(each.way[at]))![1]);
        const seen = (selector: string) => {
          const [each] = of(selector);
          return Number(
            /\((-?[\d.]+)px/.exec(String(each.at(performance.now() - each.startTime!)))![1],
          );
        };
        const [name, date] = [seen('.month-weekday'), seen(dates)];
        expect([Math.sign(name), Math.sign(date)]).toEqual([way, way]);
        relay.begin({ ...move, into: !move.into });
        // They wait there for the draw.
        for (const each of [of('.month-weekday')[0], of(dates)[0]]) {
          expect(each.way[0]).toBe(each.way[each.way.length - 1]);
        }
        expect(x(of('.month-weekday')[0], 0)).toBeCloseTo(name, 5);
        expect(x(of(dates)[0], 0)).toBeCloseTo(date, 5);
        // The view that comes home would show its own where they end.
        const others = move.into ? '#week-1 .month-date .day' : '.week-day > .day';
        const home = card.querySelector('.relay-layer')!.shadowRoot!;
        const hidden = [...home.querySelectorAll<HTMLElement>(others)];
        expect(hidden.map(({ style }) => style.visibility)).toEqual(NAMES.map(() => 'hidden'));
        await heldFor();
        draw(from);
        // Drawn again at the other end, each is just as far from that as it was seen to be.
        expect(x(of('.month-weekday')[0], 0)).toBeCloseTo(name - way * 10, 5);
        expect(x(of(others)[0], 0)).toBeCloseTo(date - way * 15, 5);
        // And what still leaves stays where it was seen.
        const [left] = of(dates, 'transform', true);
        expect([x(left, 0), x(left, left.way.length - 1)]).toEqual([
          expect.closeTo(date, 5),
          expect.closeTo(date, 5),
        ]);
      },
    );

    it.each([
      ['in', INTO, month, grid],
      ['back', BACK, grid, month],
    ] as const)(
      'from where it is painted each time a move on the way %s is turned around before the draw',
      async (_way, move, from, to) => {
        const other = { ...move, into: !move.into };
        const dates = move.into ? '.week-day > .day' : '#week-1 .month-date .day';
        /** How far to the side a name and its date are painted now. */
        const painted = () =>
          ['.month-weekday', dates].map((selector) => {
            const [each] = of(selector);
            const at = each.at(performance.now() - (each.startTime ?? performance.now()));
            return Number(/\((-?[\d.]+)px/.exec(String(at))![1]);
          });
        draw(from);
        relay.begin(move);
        await heldFor();
        draw(to);
        await frame();
        await vi.advanceTimersByTimeAsync(200);
        // There and back before anything is drawn, and there again while it is on its way home.
        for (const [next, waits] of [
          [other, 20],
          [move, 60],
          [other, 20],
          [move, 60],
          [other, 20],
        ] as const) {
          const before = painted();
          expect(Math.min(...before.map(Math.abs))).toBeGreaterThan(0.5);
          relay.begin(next);
          painted().forEach((x, at) => expect(x).toBeCloseTo(before[at], 5));
          await frame();
          await vi.advanceTimersByTimeAsync(waits);
        }
        // And from there it goes on as the other view is drawn.
        const [name, date] = painted();
        await heldFor();
        draw(from);
        const others = move.into ? '#week-1 .month-date .day' : '.week-day > .day';
        const first = (selector: string) =>
          Number(/\((-?[\d.]+)px/.exec(String(of(selector)[0].way[0]))![1]);
        const way = move.into ? 1 : -1;
        expect(first('.month-weekday')).toBeCloseTo(name - way * 10, 5);
        expect(first(others)).toBeCloseTo(date - way * 15, 5);
      },
    );

    it('and leaves it where it stood in the middle before', async () => {
      const narrow = month.replace(/data-ink="(\d+)"/g, (_all, ink) => `data-ink="${ink - 10}"`);
      draw(narrow);
      relay.begin(INTO);
      await heldFor();
      draw(grid);
      expect(names()).toEqual([]);
    });
  });

  describe('is over in the end', () => {
    const rests = () => [relay.runs, relay.settled, relay.held, live(), layers()];
    const over = [false, null, null, [], 0];

    it('where the browser never says that an effect is over', async () => {
      await enter();
      let isSettled = false;
      void relay.settled!.then(() => (isSettled = true));
      await vi.advanceTimersByTimeAsync(2 * TIMING.RELAY_LOST);
      expect([...rests(), isSettled]).toEqual([...over, true]);
    });

    it('where the display is off and no frame ever comes', async () => {
      relay.begin(INTO);
      const { settled } = relay;
      let isSettled = false;
      void settled!.then(() => (isSettled = true));
      await vi.advanceTimersByTimeAsync(TIMING.FRAME_WAIT);
      expect(relay.held).toBeNull();
      draw(GRID);
      expect(relay.runs).toBe(true);
      await vi.advanceTimersByTimeAsync(2 * TIMING.RELAY_LOST + 2 * TIMING.FIRST_FRAME_WAIT);
      expect([...rests(), isSettled]).toEqual([...over, true]);
      expect(card.querySelector('.grid-container')).not.toBeNull();
      expect(card.querySelector('[style]')).toBeNull();
    });

    it('where the draw it waits for never comes', async () => {
      relay.begin(INTO);
      await vi.advanceTimersByTimeAsync(2 * TIMING.RELAY_LOST);
      expect(rests()).toEqual(over);
      expect(card.querySelector('.month-week')!.hasAttribute('style')).toBe(false);
    });

    it('where a press turned it around', async () => {
      relay.begin(INTO);
      relay.begin(BACK);
      await vi.advanceTimersByTimeAsync(2 * TIMING.RELAY_LOST);
      expect(rests()).toEqual(over);
    });

    it('with nothing that plays again, where a draw ended it', async () => {
      await enter();
      relay.atRest(() => relay.stop());
      expect(rests()).toEqual(over);
    });
  });

  describe('shows what the card draws where a step of it fails', () => {
    /** Has the browser refuse every effect after so many more. */
    const refuse = (after: number) => {
      const real = HTMLElement.prototype.animate;
      let left = after;
      HTMLElement.prototype.animate = function (...args) {
        if (left-- <= 0) throw new Error('refused');
        return real.apply(this, args);
      };
      return () => (HTMLElement.prototype.animate = real);
    };
    const rests = () => [relay.runs, relay.settled, relay.held, live(), layers()];
    const over = [false, null, null, [], 0];

    it.each([0, 3])('as it sets out, after %i effects', (after) => {
      const before = card.innerHTML;
      refuse(after);
      relay.begin(INTO);
      expect(rests()).toEqual(over);
      expect(card.innerHTML).toBe(before);
    });

    it.each([0, 3])('as it takes the weeks out, after %i effects', async (after) => {
      const before = card.innerHTML;
      relay.begin(INTO);
      await heldFor();
      const undo = refuse(after);
      relay.lift();
      undo();
      expect(rests()).toEqual(over);
      expect(card.innerHTML).toBe(before);
    });

    it('as it takes them out, halfway through', async () => {
      const before = card.innerHTML;
      relay.begin(INTO);
      await heldFor();
      const real = Element.prototype.replaceWith;
      let left = 1;
      vi.spyOn(Element.prototype, 'replaceWith').mockImplementation(function (
        this: Element,
        ...on
      ) {
        if (left-- <= 0) throw new Error('refused');
        real.apply(this, on);
      });
      relay.lift();
      expect(rests()).toEqual(over);
      expect(card.innerHTML).toBe(before);
    });

    it.each([0, 3])('as the day comes in, after %i effects', async (after) => {
      relay.begin(INTO);
      await heldFor();
      relay.lift();
      const undo = refuse(after);
      draw(GRID);
      undo();
      expect(rests()).toEqual(over);
      expect(card.querySelector('.grid-container')).not.toBeNull();
      expect(card.querySelector('[style]')).toBeNull();
    });
  });

  describe('with a draw of Lit’s over what it took out', () => {
    /** Throws while it draws, where asked to. */
    const orFail = directive(
      class extends Directive {
        render(fails: boolean) {
          if (fails) throw new Error('no such thing');
          return nothing;
        }
      },
    );
    const month = (word = '', fails = false) =>
      html`<div class="content-container" data-box="0 50 350 320">
        <div class="month-container" data-box="0 50 350 320">
          <div class="month-weekdays" data-box="0 50 350 20"></div>
          ${repeat(
            [0, 1, 2],
            (week) => week,
            (week) =>
              html`<div
                class="month-week"
                id="week-${week}"
                data-box="0 ${70 + week * 100} 350 100"
              >
                ${[0, 1, 2, 3, 4, 5, 6].map((at) => {
                  const day = `2027-02-${String(1 + week * 7 + at).padStart(2, '0')}`;
                  const top = 70 + week * 100;
                  return html`<div class="month-day" data-day=${day}></div>
                    <div class="month-date" data-box="${at * 50} ${top} 50 20">
                      <span class="day" data-box="${at * 50 + 30} ${top} 20 20"
                        ><span class="day-tile" data-day=${day}>${word}</span></span
                      >
                    </div>`;
                })}
                ${orFail(fails && week === 1)}
              </div>`,
          )}
        </div>
      </div>`;
    const day = (fails = false) =>
      html`<div class="content-container" data-box="0 110 350 260">
        ${orFail(fails)}
        <div class="grid-container" data-box="0 110 350 600"></div>
      </div>`;
    /** Whether the draw found the weeks taken out of the card. */
    let lifted = false;
    const show = (view: unknown) => {
      relay.drawing();
      relay.lift();
      lifted = weeks().length < 3;
      render(
        // Ends in text of its own, as the card's does: Lit clears up to the next node it knows.
        html`<ha-card data-box="0 0 350 400">
          <div class="toolbar-heading"></div>
          ${view}
        </ha-card>`,
        root,
      );
      card = root.querySelector('ha-card')!;
      relay.drawn(false);
    };
    /** What is on the card but Lit's own marks. */
    const drawn = () => card.innerHTML.replace(/<!--.*?-->/g, '');
    const weeks = () => [...card.querySelectorAll('.month-week')];

    beforeEach(() => {
      root.innerHTML = '';
      show(month());
    });

    it('shows each view as it is drawn at rest, there and back', async () => {
      const [asMonth] = [drawn()];
      relay.begin(INTO);
      await heldFor();
      show(day());
      expect(layers()).toBe(1);
      relay.stop();
      expect(weeks()).toEqual([]);
      relay.begin(BACK);
      await heldFor();
      show(month());
      expect(layers()).toBe(1);
      relay.stop();
      expect(drawn()).toBe(asMonth);
    });

    it.each([
      ['parted', INTO],
      // All of it goes as one, and then there is no month on the card for a while.
      ['left whole, with nothing of the day in it', { ...INTO, date: new Date(2027, 4, 3) }],
    ])('has the very same weeks where it draws the month after all, %s', async (_how, move) => {
      const before = weeks();
      relay.begin(move);
      await heldFor();
      show(month('new'));
      expect(lifted).toBe(true);
      expect(weeks()).toEqual(before);
      expect(weeks().every((each, at) => each === before[at])).toBe(true);
      expect(card.querySelectorAll('.day-tile')[20].textContent).toBe('new');
      expect([relay.runs, live(), layers()]).toEqual([false, [], 0]);
    });

    it.each([
      ['the day', () => day(true)],
      ['the month', () => month('', true)],
    ])('has its weeks where drawing %s fails, and draws again', async (_view, view) => {
      const asMonth = drawn();
      relay.begin(INTO);
      await heldFor();
      expect(() => show(view())).toThrow('no such thing');
      expect(lifted).toBe(true);
      // As the card does with whatever it can't draw.
      relay.stop();
      expect([relay.runs, live(), layers()]).toEqual([false, [], 0]);
      show(month());
      expect(drawn()).toBe(asMonth);
      show(day());
      expect(weeks()).toEqual([]);
    });
  });
});

describe('a view that parts for a day', () => {
  let area: HTMLElement;
  const WEDNESDAY = new Date(2027, 1, 10);
  /** The area at 0, 100, 400 × 400, with what a view draws, each day of it stamped. */
  const draw = (html: string) => {
    area.innerHTML = html;
    for (const el of area.querySelectorAll<HTMLElement>('[data-of]')) {
      const day = new Date(2027, 1, Number(el.dataset.of)).getTime();
      Object.assign(el, { calendarCardDaySlot: { kind: 'day', timestamp: day } });
    }
  };
  const port = { left: 0, top: 100, right: 400, bottom: 500 };
  const open = (view: View, pressed?: string) => {
    const opens = openingOf(
      area,
      port,
      view,
      WEDNESDAY,
      false,
      pressed ? area.querySelector(pressed)! : undefined,
    )!;
    const names = (els: readonly HTMLElement[]) => els.map(({ id }) => id).join(' ');
    const { before, within, after, across } = opens;
    return {
      ...opens,
      parts: [before, within, after, across].map(names),
      band: [opens.from, opens.to],
    };
  };

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const [left, top, width, height] = ((this as HTMLElement).dataset.box ?? '0 0 0 0')
        .split(' ')
        .map(Number);
      return new DOMRect(left, top, width, height);
    });
    area = document.createElement('div');
    area.dataset.box = '0 100 400 400';
    document.body.append(area);
  });
  afterEach(() => {
    area.remove();
    vi.restoreAllMocks();
  });

  const LIST = `<div ${box('0 0 400 800')} id="run">${[8, 9, 10, 11, 12]
    .map(
      (day, at) => `<div class="days-part" id="part-${day}" ${box(`0 ${at * 100} 400 100`)}>
        <table class="day-table" id="day-${day}" data-of="${day}" ${box(`0 ${at * 100} 400 100`)}><tbody><tr>
          <td class="date-column"><button></button></td></tr></tbody></table></div>`,
    )
    .join('')}</div>`;

  it('in rows: what is over the day, the day, what is under it, and none of it out of sight', () => {
    draw(LIST);
    const { isSideways, band, parts } = open('agenda');
    expect([isSideways, band]).toEqual([false, [200, 300]]);
    // The boxes around the days stay where they are, which the list measures its days from.
    expect(parts).toEqual(['day-9', 'day-10', 'day-11 day-12', '']);
  });

  it('in columns: the columns to either side, and what lies over all of them stays', () => {
    draw(`<div class="column-grid" id="grid" ${box('0 100 400 300')}>
      <span class="lane-rule" id="rule" ${box('0 200 400 1')}></span>
      ${[9, 10, 11]
        .map(
          (day, at) =>
            `<div class="day-column" id="day-${day}" data-of="${day}" ${box(`${at * 130} 100 120 300`)}></div>`,
        )
        .join('')}</div>`);
    const { isSideways, band, parts, goesOn } = open('agenda');
    expect([isSideways, band, goesOn]).toEqual([true, [130, 250], true]);
    expect(parts).toEqual(['day-9', 'day-10', 'day-11', 'rule']);
  });

  it('in several days of Grid: beside its hours and under its dates, which are no part of it', () => {
    const column = (day: number, left: number) =>
      `<div class="grid-day-body" id="hours-${day}" ${box(`${left} 150 120 600`)}></div>`;
    draw(`<div class="grid-container" ${box('0 100 400 700')}>
      <div class="grid-head" ${box('40 100 360 50')}>${[9, 10, 11]
        .map(
          (day, at) => `<div class="grid-day-header" id="date-${day}" data-of="${day}"
            ${box(`${40 + at * 120} 100 120 50`)}></div>`,
        )
        .join('')}</div>
      <div class="grid-axis" id="axis" ${box('0 150 40 600')}></div>
      <div class="event" id="trip" ${box('40 160 240 20')}><b id="words" ${box('40 160 60 20')}></b></div>
      ${column(9, 40)}${column(10, 160)}${column(11, 280)}</div>`);
    const { clip, band, parts, heads } = open('days');
    expect(clip).toEqual({ left: 40, top: 150, right: 400, bottom: 500 });
    expect(band).toEqual([160, 280]);
    // An event over two days is never taken apart.
    expect(parts).toEqual(['hours-9', 'hours-10', 'hours-11', 'trip']);
    expect(heads.map(({ id }) => id)).toEqual(['date-9', 'date-10', 'date-11']);
  });

  it('in a list that goes on in columns: at the nearer edge of the part pressed', () => {
    const part = (id: string, day: number, left: number, top: number) =>
      `<div class="list-part" ${box(`${left} ${top} 180 200`)}><table class="day-table" id="${id}" data-of="${day}"
        ${box(`${left} ${top} 180 200`)}><tbody><tr><td class="date"></td></tr></tbody></table></div>`;
    draw(`<div class="list-columns" ${box('0 100 400 400')}>${part('nine', 9, 0, 100)}${part('ten', 10, 0, 300)}
      ${part('again', 10, 200, 100)}${part('eleven', 11, 200, 300)}</div>`);
    expect(open('agenda').band).toEqual([180, 180]);
    const { band, parts } = open('agenda', '#again .date');
    expect(band).toEqual([200, 200]);
    expect(parts).toEqual(['nine ten', '', 'again eleven', '']);
  });

  it('as rows where that list has one column', () => {
    draw(`<div class="list-columns" ${box('0 100 400 400')}><div class="list-part" ${box('0 100 400 100')}>
      <table class="day-table" id="ten" data-of="10" ${box('0 100 400 100')}></table></div></div>`);
    expect(open('agenda').isSideways).toBe(false);
  });

  it('leaves where a scroll comes to rest alone, which a browser would scroll after', () => {
    draw(`<div class="year"><div class="columns-stops" ${box('0 100 400 400')}><i id="stop" ${box('0 100 100 400')}></i></div>
      ${LIST}</div>`);
    expect(open('agenda').parts.join(' ')).not.toContain('stop');
  });

  it('parts a year for a day at its month, but a list of dates at the day alone', () => {
    const year = (month: string, more = '') => `<div class="year" ${box('0 100 400 400')}>
      <section class="${month}" id="feb" ${box('0 250 400 100')}><h3 class="year-month-name"></h3>${more}</section></div>`;
    const named = (html: string, as: number | string) => {
      draw(html);
      for (const el of area.querySelectorAll('.year-month-name, .year-dates-month')) {
        Object.assign(el, { calendarCardYearMonth: as });
      }
    };
    const opening = () => openingOf(area, port, 'year', WEDNESDAY, false)?.block.id;
    const first = new Date(2027, 1, 1).getTime();
    named(year('year-month'), first);
    expect(opening()).toBe('feb');
    // Nothing of the month stands for a day that is not in it, or is scrolled away.
    named(year('year-dates-month').replace('year-month-name', 'year-dates-name'), '2027-2');
    expect(opening()).toBeUndefined();
    expect(openingOf(area, port, 'year', WEDNESDAY, true)?.block.id).toBe('feb');
    const row = `<div class="year-item" id="day" ${box('0 300 400 40')}><button class="year-item-day" data-of="10" ${box('0 300 60 40')}></button></div>`;
    named(year('year-dates-month', row).replace('year-month-name', 'year-dates-name'), '2027-2');
    expect(opening()).toBe('day');
  });

  it('parts nowhere where the day is out of sight', () => {
    draw(LIST.replace('data-of="10"', 'data-of="20"'));
    expect(openingOf(area, port, 'agenda', WEDNESDAY, false)).toBeUndefined();
    draw(LIST.replace(/ 200 400 100/g, ' 900 400 100'));
    expect(openingOf(area, port, 'agenda', WEDNESDAY, false)).toBeUndefined();
  });
});

describe('what is taken out of a grid', () => {
  it.each([
    [
      'the columns of a row of lanes',
      { gridTemplateColumns: '[dates] 57px 120px 120px', columnGap: '9px' },
      { gridTemplateColumns: 'subgrid [] []', gridColumnStart: '1' },
      ['57px 120px 120px', '9px', '', ''],
    ],
    [
      'the rows of a day from where it starts',
      { gridTemplateRows: '0px 56px 168px 123px', rowGap: 'normal' },
      { gridTemplateRows: 'subgrid [] []', gridRowStart: '2' },
      ['', '', '56px 168px 123px', 'normal'],
    ],
    ['nothing of its own', {}, { gridTemplateColumns: '40px 40px' }, ['', '', '', '']],
  ])('keeps %s', (_what, grid, own, kept) => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<ha-card><div id="grid"><div id="part"></div></div></ha-card>`;
    const [card, around, part] = ['ha-card', '#grid', '#part'].map((each) =>
      root.querySelector<HTMLElement>(each)!,
    );
    const box = { left: 0, top: 0, right: 300, bottom: 200, width: 300, height: 200 } as DOMRect;
    for (const el of [card, around, part]) el.getBoundingClientRect = () => box;
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) =>
      el === part || el === around ? ((el === part ? own : grid) as never) : real(el),
    );
    new LeavingLayer(planOf(card, [{ els: [part] }], [])!, root, '', false);
    const { gridTemplateColumns, columnGap, gridTemplateRows, rowGap } = part.style;
    expect([gridTemplateColumns, columnGap, gridTemplateRows, rowGap]).toEqual(kept);
    vi.restoreAllMocks();
    host.remove();
  });

  it('keeps the tracks of the grid that has any where the one around it shares them too', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<ha-card><div id="run"><div id="day"><div id="part"></div></div></div></ha-card>`;
    const [card, run, day, part] = ['ha-card', '#run', '#day', '#part'].map((each) =>
      root.querySelector<HTMLElement>(each)!,
    );
    const box = { left: 0, top: 0, right: 300, bottom: 200, width: 300, height: 200 } as DOMRect;
    for (const el of [card, run, day, part]) el.getBoundingClientRect = () => box;
    const styles = new Map<Element, object>([
      [run, { gridTemplateColumns: '[dates] 57px 120px 110px', columnGap: '9px' }],
      [day, { gridTemplateColumns: 'subgrid [] []', gridColumnStart: '1' }],
      [part, { gridTemplateColumns: 'subgrid []', gridColumnStart: '2' }],
    ]);
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (el) => (styles.get(el) ?? real(el)) as CSSStyleDeclaration,
    );
    new LeavingLayer(planOf(card, [{ els: [part] }], [])!, root, '', false);
    expect([part.style.gridTemplateColumns, part.style.columnGap]).toEqual(['120px 110px', '9px']);
    vi.restoreAllMocks();
    host.remove();
  });
});

describe('a card on its way to another view', () => {
  beforeEach(() => {
    startDays();
    setYearImporter((async () => ({
      STAMP: 'YEAR_STAMP',
      install: () => YearFile,
    })) as unknown as Parameters<typeof setYearImporter>[0]);
  });
  afterEach(() => stopDays());

  it('draws what somebody asks for at once, and news once the view is in', async () => {
    const card = await cardWithDays({ view: 'month' });
    let settle!: () => void;
    card.element._relay.settled = new Promise<void>((resolve) => (settle = resolve));
    const drew = vi.spyOn(card.element, 'render');
    const news = () => {
      card.element.events = [...card.element.events];
    };
    news();
    await vi.advanceTimersByTimeAsync(50);
    expect(drew).not.toHaveBeenCalled();
    card.element.requestUpdate();
    await card.settle();
    expect(drew).toHaveBeenCalled();
    drew.mockClear();
    news();
    await vi.advanceTimersByTimeAsync(50);
    expect(drew).not.toHaveBeenCalled();
    card.element._relay.settled = null;
    settle();
    await card.settle();
    expect(drew).toHaveBeenCalled();
  });

  it('takes back what it took out where the draw fails', async () => {
    const card = await cardWithDays({ view: 'month' });
    const stop = vi.spyOn(card.element._relay, 'stop');
    vi.spyOn(card.element, 'render').mockImplementation(() => {
      throw new Error('no such thing');
    });
    card.element.requestUpdate();
    expect(() => card.element.performUpdate()).toThrow('no such thing');
    expect(stop).toHaveBeenCalled();
  });

  it.each([
    ['as the card gets another width', 500, true],
    ['not for a scroll bar that comes with a day', 885, false],
  ])('ends %s', async (_when, px, ends) => {
    const card = await cardWithDays({ view: 'month' });
    const stop = vi.spyOn(card.element._relay, 'stop');
    for (const target of [card.element, card.root.querySelector('ha-card')!]) {
      card.resized(target, px);
    }
    expect(stop.mock.calls.length > 0).toBe(ends);
  });

  it.each(['planner', 'dates', 'columns'])('finds a month’s name in a year of %s', async (mode) => {
    const card = await cardWithDays({
      view: 'year',
      views: ['month', 'year'],
      year: { mode },
      month: { mode: 'full_month', modes: ['full_month'] },
    });
    const year = card.root.querySelector<HTMLElement>('.year')!;
    const name = monthNameIn(year, new Date(2026, 2, 9));
    expect(name?.textContent).toContain('Mar');
    expect(
      name?.closest('.year-month, .year-head, .columns-month, .year-dates-month'),
    ).not.toBeNull();
  });
});
