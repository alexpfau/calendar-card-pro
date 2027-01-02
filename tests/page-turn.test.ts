/**
 * A page turned (backlog item 1137): what goes and what comes on one sheet, which slides by all of the page
 * and is laid out as at rest before and after. What both pages hold is there once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { movedBy } from './helpers/arrivals';
import { PageTurn } from '../src/rendering/page-turn';
import { SheetSlide, TURN } from '../src/rendering/sheet-slide';

const ROW = 50;

interface Played {
  readonly el: HTMLElement;
  frames: Keyframe[];
  fill?: string;
  duration?: unknown;
  bends: number;
  onfinish: (() => void) | null;
  canceled: boolean;
}
let played: Played[] = [];
let rested: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  vi.useFakeTimers();
  played = [];
  rested = vi.fn();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, ROW * [...(this.parentElement?.children ?? [])].indexOf(this), 300, ROW);
  });
  vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(function (
    this: HTMLElement,
    frames: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    const one: Played = {
      el: this,
      frames: frames as Keyframe[],
      fill: (options as KeyframeAnimationOptions).fill,
      duration: (options as KeyframeAnimationOptions).duration,
      bends: 0,
      onfinish: null,
      canceled: false,
    };
    played.push(one);
    return Object.assign(one, {
      startTime: 0,
      cancel: () => (one.canceled = true),
      effect: {
        setKeyframes: (next: Keyframe[]) => ((one.frames = next), (one.bends += 1)),
        updateTiming: () => undefined,
      },
    }) as unknown as Animation;
  });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Lets the frame pass that what moves is painted in. */
const begins = () => vi.advanceTimersByTimeAsync(60);

describe('a page that turns', () => {
  /** A card whose pane holds the weeks named, each drawn anew unless it was there. */
  function card(...names: string[]) {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<style>.week { color: red }</style><div class="grid"><div class="month-pane"><div class="month-sheet"></div></div></div>';
    const sheet = root.querySelector<HTMLElement>('.month-sheet')!;
    const draw = (weeks: string[]) => {
      const had = new Map([...sheet.children].map((el) => [(el as HTMLElement).dataset.key, el]));
      for (const [name, el] of had) if (name && !weeks.includes(name)) el.remove();
      sheet.replaceChildren(
        ...weeks.map((name) => {
          const el = had.get(name) ?? document.createElement('div');
          el.className = 'week';
          (el as HTMLElement).dataset.key = name;
          return el;
        }),
      );
    };
    draw(names);
    const turn = new PageTurn(
      () => root.querySelector('.month-pane'),
      (pane) => [...pane.querySelectorAll<HTMLElement>('.month-sheet > .week')],
      (week) => week.dataset.key ?? null,
      rested,
    );
    const to = (way: -1 | 1, ...weeks: string[]) => {
      turn.take(new Set(weeks))?.();
      draw(weeks);
      turn.go(way);
    };
    const gone = () =>
      [...root.querySelectorAll<HTMLElement>('.month-pane > .month-gone')].map((holder) => ({
        to: String(
          played.find(({ el }) => el === holder)?.frames.slice(-1)[0].transform ??
            holder.style.transform,
        ),
        inert: holder.inert,
        hidden: holder.getAttribute('aria-hidden'),
        weeks: [...holder.shadowRoot!.querySelectorAll<HTMLElement>('.week')].map(
          (week) => `${week.dataset.key}@${week.style.top}`,
        ),
        sheets: holder.shadowRoot!.querySelectorAll('style').length,
      }));
    return { root, sheet, turn, to, gone };
  }

  it('slides by the weeks between, with the one both hold there once, and is as at rest after', async () => {
    const { root, sheet, to, gone } = card('a', 'b', 'c');
    const shared = sheet.children[2];
    to(1, 'c', 'd', 'e');
    // Painted where it stood before anything moves.
    expect(sheet.style.transform).toBe('translateY(100px)');
    expect(sheet.children[0]).toBe(shared);
    expect(gone()).toEqual([
      { to: 'translateY(0px)', inert: true, hidden: 'true', weeks: ['a@0px', 'b@50px'], sheets: 1 },
    ]);
    // Nothing the card looks for in itself finds what goes.
    expect(root.querySelectorAll('.week')).toHaveLength(3);
    expect(played).toEqual([]);
    await begins();
    expect(played.map(({ el, frames }) => [el.className, movedBy(frames).by])).toEqual([
      ['month-sheet', 100],
      ['month-gone', 100],
    ]);
    expect(rested).not.toHaveBeenCalled();
    played[0].onfinish!();
    expect(rested).toHaveBeenCalledOnce();
    expect(gone()).toEqual([]);
    expect([sheet, sheet.parentElement!].map((el) => el.getAttributeNames())).toEqual([
      ['class'],
      ['class'],
    ]);
  });

  it('goes down to the page before, and by all of it where they share nothing', async () => {
    const before = card('c', 'd', 'e');
    before.to(-1, 'a', 'b', 'c');
    await begins();
    const apart = card('a', 'b');
    apart.to(1, 'c', 'd', 'e');
    await begins();
    const back = card('c', 'd');
    back.to(-1, '1', '2', '3');
    await begins();
    const sheets = played.filter(({ el }) => el.className === 'month-sheet');
    expect(sheets.map(({ frames }) => movedBy(frames).by)).toEqual([-100, 100, -150]);
  });

  it('bends on for another page, and back for the one it came from, as one slide', async () => {
    const { sheet, to, gone } = card('a', 'b', 'c');
    to(1, 'c', 'd', 'e');
    await begins();
    to(1, 'e', 'f', 'g');
    // Each where it stood on the way, and to where that is once it is over.
    expect(gone().map(({ to: end, weeks }) => [end, weeks])).toEqual([
      ['translateY(-200px)', ['a@0px', 'b@50px']],
      ['translateY(-100px)', ['c@0px', 'd@50px']],
    ]);
    expect(sheet.style.marginBlockStart).toBe('100px');
    to(-1, 'c', 'd', 'e');
    expect(played.filter(({ el }) => el === sheet).map(({ bends }) => bends)).toEqual([2]);
    // By one page in all from where it set off.
    expect(movedBy(played[0].frames).by).toBe(100);
    expect(sheet.style.marginBlockStart).toBe('0px');
  });

  it('keeps every page that is still to pass, and none that has', async () => {
    const { to, gone } = card('a');
    const weeks = () => gone().map((page) => page.weeks.map((week) => week[0]).join());
    for (const name of ['b', 'c', 'd', 'e', 'f']) to(1, name);
    // However many were asked for before the first of them could be seen to go.
    expect(weeks()).toEqual(['a', 'b', 'c', 'd', 'e']);
    await begins();
    await vi.advanceTimersByTimeAsync(300);
    to(1, 'g');
    expect(weeks()).toEqual(['e', 'f']);
  });

  it('takes 320 ms', async () => {
    card('a').to(1, 'b');
    await begins();
    expect(played.map(({ duration }) => duration)).toEqual([320, 320]);
  });

  it('goes without the card’s stylesheets where a browser adopts none', async () => {
    const { root, to, gone } = card('a');
    Object.defineProperty(root, 'adoptedStyleSheets', { value: undefined });
    to(1, 'b');
    expect(gone()[0].sheets).toBe(1);
    await begins();
    expect(played).toHaveLength(2);
  });

  it('is there by the clock where the browser never says it is over', async () => {
    card('a', 'b').to(1, 'b', 'c');
    await begins();
    await vi.advanceTimersByTimeAsync(TURN.ms);
    expect(rested).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(rested).toHaveBeenCalledOnce();
  });

  it('ends where it is before it was seen to begin', async () => {
    const { turn, to, gone } = card('a', 'b');
    to(1, 'b', 'c');
    turn.end();
    await begins();
    expect([played, gone(), turn.runs]).toEqual([[], [], false]);
  });
});

describe('a slide of several things', () => {
  it('is there as well on a page nobody sees, where no frame comes', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const slide = new SheetSlide(rested);
    slide.add(document.createElement('div'));
    slide.go(100);
    await vi.advanceTimersByTimeAsync(2100);
    expect(rested).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('says what it still passes, which one turned back goes on through for a while', async () => {
    const slide = new SheetSlide(rested);
    slide.add(document.body.appendChild(document.createElement('div')));
    slide.go(1000);
    await begins();
    await vi.advanceTimersByTimeAsync(120);
    slide.go(-1000);
    const [[least, most], [, shows]] = [slide.passes, slide.shows];
    expect([slide.way, least]).toEqual([0, 0]);
    // Past what is on screen by the next frames, and no farther than it was to go.
    expect(most).toBeGreaterThanOrEqual(shows);
    expect(most).toBeGreaterThan(300);
    expect(most).toBeLessThan(1000);
    slide.end();
  });

  it('sets off as soon where it is asked to go on before it did, and all the way then', async () => {
    const slide = new SheetSlide(rested);
    slide.add(document.body.appendChild(document.createElement('div')));
    slide.go(100);
    for (let more = 0; more < 4; more += 1) {
      await vi.advanceTimersByTimeAsync(12);
      slide.go(100);
    }
    await vi.advanceTimersByTimeAsync(12);
    expect(played.map(({ frames }) => frames[frames.length - 1].transform)).toEqual([
      'translateY(-500px)',
    ]);
    slide.end();
  });

  it('has what joins it later go by the same clock, from where it stands on the sheet', async () => {
    const slide = new SheetSlide(rested);
    const [one, two] = ['one', 'two'].map(() =>
      document.body.appendChild(document.createElement('div')),
    );
    slide.add(one);
    slide.go(100);
    await begins();
    const began = (played[0] as unknown as Animation).startTime;
    expect(began).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(50);
    slide.add(two, 300);
    slide.go(100);
    expect(played.map(({ el }) => el)).toEqual([one, two]);
    expect((played[1] as unknown as Animation).startTime).toBe(began);
    const last = ({ frames }: Played) => frames[frames.length - 1].transform;
    expect(played.map(last)).toEqual(['translateY(-200px)', 'translateY(100px)']);
    slide.end();
    expect(played.map(({ canceled }) => canceled)).toEqual([true, true]);
    expect([one.style.transform, two.style.transform]).toEqual(['', '']);
  });

  // A frame may have a time from before it began: what the style says would be the end of the way, seen for one frame.
  it('never shows where it goes before it is there', async () => {
    const slide = new SheetSlide(rested);
    const sheet = document.body.appendChild(document.createElement('div'));
    slide.add(sheet);
    slide.go(100);
    await begins();
    expect([played[0].fill, sheet.style.transform]).toEqual(['both', 'translateY(0px)']);
    slide.end();
  });

  it('is there at once where the browser plays nothing', () => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: undefined });
    const slide = new SheetSlide(rested);
    slide.add(document.createElement('div'));
    slide.go(100);
    expect(rested).toHaveBeenCalledOnce();
  });
});
