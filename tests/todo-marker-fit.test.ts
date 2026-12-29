/**
 * What a Grid marker gives up for a title that scrolls (backlog item 1041, `todos/marker-fit.ts`):
 * nothing it draws or takes a press with may leave its day or its lane, and its title keeps two
 * letters' room. A browser's layout is stated: each part at its own width, 4px apart, the label
 * shrinking and the title growing as the stylesheet has them.
 */

import { css } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { YIELDS, fitMarkers } from '../src/todos/marker-fit';
import { todoStyles } from '../src/todos/styles';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const FONT = 12;
const PADDING = 4;
const GAP = 4;

interface Parts {
  /** The marker's width, its padding in it. */
  room: number;
  title?: number;
  label?: number;
  priority?: number;
  /** A collapsed marker, its count 60px as "· +1 more" and 15px as "+1". */
  count?: boolean;
  rtl?: boolean;
  /** Whether its title scrolls; one that stands still is fitted only where it needs it. */
  scrolls?: boolean;
  /** A transform's scale around it. */
  scale?: number;
}

/** A marker laid out at a width, and where everything it draws ends, past its padding or not. */
function marker({
  room,
  title = 200,
  label,
  priority,
  count,
  rtl,
  scale = 1,
  scrolls = true,
}: Parts) {
  const layer = document.createElement('div');
  layer.innerHTML = `<button class="todo-grid-marker${scrolls ? ' todo-grid-scrolls' : ''}" style="padding: 0 ${PADDING}px"><span class="todo-line-ring"></span>${
    label
      ? `<span class="todo-grid-label"><span class="todo-label" style="font-size: ${FONT}px"></span></span>`
      : ''
  }${priority ? '<span class="todo-priority"></span>' : ''}<span class="todo-grid-title" style="font-size: ${FONT}px">Call the electrician</span>${
    count ? '<span class="todo-grid-extra"></span>' : ''
  }</button>`;
  document.body.append(layer);
  const button = layer.querySelector<HTMLElement>('button')!;
  const gives = (what: string) => (button.getAttribute(YIELDS) ?? '').split(' ').includes(what);
  /** Each part and its width, the title last given what is left, down to two letters' room. */
  const laid = () => {
    const start = Math.min(2 * FONT, title);
    const fixed = [
      { part: '.todo-line-ring', width: 13 },
      ...(priority && !gives('priority') ? [{ part: '.todo-priority', width: priority }] : []),
      ...(count && !gives('more')
        ? [{ part: '.todo-grid-extra', width: gives('count') ? 15 : 60 }]
        : []),
    ];
    const labeled = label !== undefined && !gives('label');
    const gaps = (fixed.length + (labeled ? 1 : 0)) * GAP;
    const free = room - 2 * PADDING - gaps - fixed.reduce((sum, { width }) => sum + width, 0);
    // Unfitted, the label keeps its width and the title has what is left.
    const kept = gives('fit') ? start : 0;
    const words = labeled ? Math.max(0, Math.min(label, free - kept)) : 0;
    const width = Math.min(title, Math.max(kept, free - words));
    const order = ['.todo-line-ring', '.todo-grid-label', '.todo-priority', '.todo-grid-title'];
    const all = [
      ...fixed,
      ...(labeled ? [{ part: '.todo-grid-label', width: words }] : []),
      { part: '.todo-grid-title', width },
    ].sort((a, b) => ((order.indexOf(a.part) + 9) % 9) - ((order.indexOf(b.part) + 9) % 9));
    let at = PADDING;
    return all.map(({ part, width: wide }) => {
      const left = at;
      at += wide + GAP;
      return { part, left, right: left + wide };
    });
  };
  const rect = (left: number, right: number) =>
    rtl
      ? new DOMRect((room - right) * scale, 0, (right - left) * scale, 20)
      : new DOMRect(left * scale, 0, (right - left) * scale, 20);
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(rect(0, room));
  vi.spyOn(button, 'offsetWidth', 'get').mockReturnValue(room);
  for (const part of button.children) {
    vi.spyOn(part, 'getBoundingClientRect').mockImplementation(() => {
      const found = laid().find(({ part: name }) => part.matches(name));
      return found ? rect(found.left, found.right) : new DOMRect();
    });
  }
  for (const box of button.querySelectorAll<HTMLElement>('.todo-grid-label, .todo-label')) {
    const shown = () => {
      const found = laid().find(({ part }) => part === '.todo-grid-label');
      return found ? found.right - found.left : 0;
    };
    const words = box.matches('.todo-label');
    vi.spyOn(box, 'offsetWidth', 'get').mockImplementation(shown);
    vi.spyOn(box, 'clientWidth', 'get').mockImplementation(shown);
    vi.spyOn(box, 'scrollWidth', 'get').mockImplementation(() =>
      gives('label') ? 0 : words ? label! : shown(),
    );
  }
  const heading = button.querySelector<HTMLElement>('.todo-grid-title')!;
  vi.spyOn(heading, 'clientWidth', 'get').mockImplementation(() => {
    const { left, right } = laid().find(({ part }) => part === '.todo-grid-title')!;
    return right - left;
  });
  vi.spyOn(heading, 'scrollWidth', 'get').mockReturnValue(title);
  return {
    layer,
    yields: () => button.getAttribute(YIELDS),
    end: () => Math.max(...laid().map(({ right }) => right)),
    title: () => {
      const { left, right } = laid().find(({ part }) => part === '.todo-grid-title')!;
      return right - left;
    },
  };
}

describe('a Grid marker fitted to its title', () => {
  it.each([false, true])(
    'gives up its long count, label, count and priority in that order, rtl %s',
    (rtl) => {
      const at = (room: number, parts: Omit<Parts, 'room'>) => {
        const made = marker({ room, rtl, ...parts });
        fitMarkers([made.layer]);
        return made.yields();
      };
      const several = { label: 40, count: true };
      // Ring 13, title 24, "· +1 more" 60 and two letters of the label's words 24, with the gaps.
      expect(at(200, several)).toBe('fit');
      expect(at(141, several)).toBe('fit');
      expect(at(140, several)).toBe('fit count');
      expect(at(96, several)).toBe('fit count');
      expect(at(95, several)).toBe('fit count label');
      expect(at(68, several)).toBe('fit count label');
      expect(at(67, several)).toBe('fit count label more');
      expect(at(49, several)).toBe('fit count label more');
      expect(at(48, several)).toBe('count none');
      const high = { priority: 14 };
      expect(at(67, high)).toBe('fit');
      expect(at(66, high)).toBe('fit count label more priority');
      expect(at(48, high)).toBe('count none');
    },
  );

  it('keeps every part inside itself and its title’s start, at every width it has room at', () => {
    for (const parts of [
      {},
      { label: 40 },
      { priority: 14 },
      { label: 160, priority: 14 },
      { label: 40, count: true },
      { title: 15, label: 160, priority: 14 },
    ]) {
      for (let room = 20; room <= 260; room++) {
        const made = marker({ room, ...parts });
        fitMarkers([made.layer]);
        const said = `${JSON.stringify(parts)} at ${room}`;
        if (made.yields() === 'count none') {
          // Not even the ring and a title's start: cut at its edge by the stylesheet (below).
          expect(room, said).toBeLessThan(
            2 * PADDING + 13 + GAP + Math.min(24, 'title' in parts ? 15 : 24),
          );
        } else {
          expect(made.end(), said).toBeLessThanOrEqual(room - PADDING + 0.5);
          expect(made.title(), said).toBeGreaterThanOrEqual(
            Math.min(24, 'title' in parts ? 15 : 24),
          );
        }
        made.layer.remove();
      }
    }
  });

  it('decides the same under a transform, and takes back what it gave up once it has room', () => {
    const scaled = marker({ room: 140, label: 40, count: true, scale: 0.1 });
    fitMarkers([scaled.layer]);
    expect(scaled.yields()).toBe('fit count');
    const wide = marker({ room: 200, label: 40 });
    wide.layer.querySelector('button')!.setAttribute(YIELDS, 'fit count label more priority');
    fitMarkers([wide.layer]);
    expect(wide.yields()).toBe('fit');
  });

  it('says when a title came to stand still, or may move again, and only then', () => {
    const made = marker({ room: 48 });
    expect(fitMarkers([made.layer])).toBe(true);
    expect(made.yields()).toBe('count none');
    expect(fitMarkers([made.layer])).toBe(false);
    const button = made.layer.querySelector('button')!;
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 90, 20));
    vi.spyOn(button, 'offsetWidth', 'get').mockReturnValue(90);
    expect(fitMarkers([made.layer])).toBe(true);
    expect(made.yields()).toBe('fit');
  });

  it('leaves a title that stands still as it is where the marker has room today', () => {
    const at = (room: number, parts: Omit<Parts, 'room'>) => {
      const made = marker({ room, scrolls: false, ...parts });
      const told = fitMarkers([made.layer]);
      expect(told).toBe(false);
      return made.yields();
    };
    // A letter and "…" are 16.8px of 12px text here: ring 13, label 40, title 17 and the gaps.
    expect(at(86, { label: 40 })).toBeNull();
    expect(at(85, { label: 40 })).toBe('fit');
    // The whole of a shorter title is enough, and a wide one is never touched.
    expect(at(79, { label: 40, title: 10 })).toBeNull();
    expect(at(200, { label: 40, priority: 14, count: true })).toBeNull();
    // Its words take all of it, its count runs over, and its ring alone leaves no title.
    expect(at(120, { label: 160 })).toBe('fit');
    expect(at(80, { count: true })).toBe('fit count');
    expect(at(48, {})).toBeNull();
    expect(at(41, {})).toBe('count none');
  });

  it('is cut at its edge where nothing fits, its title still', () => {
    const of = (selector: string) =>
      declarations(todoStyles(css).cssText)
        .filter(({ selectors }) => selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    // Clipped content takes no press past the edge either.
    expect(of(".todo-grid-marker[data-yields~='none']")).toEqual([
      'overflow: hidden',
      'overflow-x: clip',
      'overflow-y: visible',
    ]);
    expect(of(".todo-grid-marker[data-yields~='none'] .event-title-scroll")).toContain(
      'animation: none !important',
    );
    for (const [what, part] of [
      ['label', '> .todo-grid-label'],
      ['more', '> .todo-grid-extra'],
      ['priority', '> .todo-priority'],
      ['count', '.todo-grid-more'],
    ]) {
      expect(of(`.todo-grid-marker[data-yields~='${what}'] ${part}`)).toEqual(['display: none']);
    }
  });
});
