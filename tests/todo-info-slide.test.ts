/**
 * A To-dos view row's (i) under a fine pointer (DESIGN A35): no column kept for it at rest, the
 * faces sliding inward and the (i) fading in on hover. Read from the stylesheet as written, since
 * what it promises is how the slide is drawn: only under a fine pointer that hovers, only by
 * values that lay nothing out, and kept whole when `hover_highlight` is off. `holdInfo` keeps a
 * pointer that came to rest on a face from finding itself on the (i).
 */

import { css } from 'lit';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { REVEALS, selectorWords } from '../src/rendering/pointer-feedback';
import { holdInfo, stillOnBlur } from '../src/todos/row';
import { todoStyles } from '../src/todos/styles';
import { followTitleLine } from '../src/todos/title-line';

const all = declarations(todoStyles(css).cssText);
const FINE = '@media (hover: hover) and (pointer: fine) and (forced-colors: none)';
const inFine = (at: readonly string[]) => at.some((each) => each.startsWith(FINE));
/** The slide's parts: the faces that move, the (i) that fades, the body that fades under them. */
const PARTS = /\.todo-view-surface .*> (\.todo-faces|\.todo-info|\.todo-body)$/;
const moving = all.filter((each) => each.selectors.some((selector) => PARTS.test(selector)));

/** A declaration's value under the fine pointer, for a selector written as given. */
const fine = (selector: string, property: string) =>
  all.find(
    (each) => inFine(each.at) && each.selectors.includes(selector) && each.property === property,
  )?.value;

describe('the (i)’s slide (DESIGN A35)', () => {
  it('reaches only a fine pointer that hovers, outside forced colors, in a browser that can tell a row’s direction', () => {
    const drawn = moving.filter((each) =>
      /^(transform|transition|opacity|pointer-events|position|(-webkit-)?mask.*)$/.test(
        each.property,
      ),
    );
    expect(drawn.length).toBeGreaterThan(10);
    for (const each of drawn) {
      expect(inFine(each.at), `${each.selectors.join(', ')} { ${each.property} }`).toBe(true);
      expect(each.at[0]).toBe('@supports selector(:dir(ltr)) and selector(:has(*))');
    }
  });

  it('lays nothing out on hover: the faces and the body carry their transform and mask at rest', () => {
    const faces = '.todo-view-surface .todo-row > .todo-faces-hold > .todo-faces';
    expect(fine(faces, 'transform')).toBe('translateX(0)');
    expect(fine('.todo-view-surface .todo-row > .todo-body', 'mask')).toMatch(
      /^var\(--todo-fade\) no-repeat left top/,
    );
    // Hovered or focused, only values change, of properties that need no layout.
    const hovered = all.filter(
      (each) =>
        inFine(each.at) &&
        each.selectors.some((selector) => /:(hover|focus-within)/.test(selector)) &&
        !each.at.some((at) => at.includes('prefers-reduced-motion')),
    );
    expect(hovered.length).toBeGreaterThan(0);
    expect([...new Set(hovered.map((each) => each.property))].sort()).toEqual([
      '-webkit-mask-position',
      'mask-position',
      'opacity',
      'pointer-events',
      'transform',
      'transition',
      'transition-delay',
      'visibility',
    ]);
  });

  it('slides the faces to where the (i)’s column would put them, in either direction', () => {
    const column = all.find(
      (each) =>
        each.at.length === 1 &&
        each.at[0] === '@media (hover: hover)' &&
        each.selectors.includes('.todo-view-surface .todo-row > .todo-info') &&
        each.property === 'inline-size',
    )?.value;
    const rest = fine('.todo-view-surface .todo-row > .todo-faces-hold', 'padding-inline-end');
    const slide = Number.parseFloat(column!) - Number.parseFloat(rest!);
    expect(slide).toBe(28);
    expect(
      fine('.todo-view-surface .todo-row:hover > .todo-faces-hold > .todo-faces', 'transform'),
    ).toBe(`translateX(-${slide}px)`);
    expect(
      fine(
        '.todo-view-surface .todo-row:dir(rtl):hover > .todo-faces-hold > .todo-faces',
        'transform',
      ),
    ).toBe(`translateX(${slide}px)`);
    // The (i) over the row's end, as wide as the column it no longer has.
    expect(fine('.todo-view-surface .todo-row > .todo-info', 'position')).toBe('absolute');
    expect(fine('.todo-view-surface .todo-row > .todo-info', 'inset-inline-end')).toBe('0');
  });

  it('keeps every hover of the slide when hover_highlight is off', () => {
    const kept = new Set(REVEALS.map(selectorWords));
    const hovers = all
      .filter((each) => inFine(each.at))
      .flatMap((each) => each.selectors)
      .filter((selector) => selector.includes(':hover'));
    expect(hovers.length).toBeGreaterThan(0);
    expect(hovers.filter((selector) => !kept.has(selectorWords(selector)))).toEqual([]);
  });

  it('moves nothing for reduced motion or the keyboard’s focus', () => {
    const still = all.filter(
      (each) => inFine(each.at) && each.property === 'transition' && each.value === 'none',
    );
    expect(still.some((each) => each.at.some((at) => at.includes('prefers-reduced-motion')))).toBe(
      true,
    );
    expect(
      still
        .filter((each) => !each.at.some((at) => at.includes('prefers-reduced-motion')))
        .flatMap((each) => each.selectors)
        .sort(),
    ).toEqual([
      '.todo-view-surface .todo-row:focus-within:not(:hover) > .todo-faces-hold > .todo-faces',
      '.todo-view-surface .todo-row:focus-within:not(:hover) > .todo-info',
      '.todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-faces-hold > .todo-faces',
      '.todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-info',
    ]);
  });

  it('asks nothing of the whole view, which every hover would match again across its rows', () => {
    const anchored = all
      .filter((each) => inFine(each.at))
      .flatMap((each) => each.selectors)
      .filter((selector) => /^\.todo-view-surface[^ ]*:has\(/.test(selector));
    expect(anchored).toEqual([]);
  });

  it('starts a title, notes or a source’s name reading against the row clear of the fade', () => {
    const against = all.filter(
      (each) => inFine(each.at) && each.property === 'padding-inline-start',
    );
    expect(against.flatMap((each) => each.selectors).sort()).toEqual([
      '.todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text .todo-source-name:dir(rtl)',
      '.todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text > .todo-notes:dir(rtl)',
      '.todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text > .todo-title:dir(rtl)',
      '.todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text .todo-source-name:dir(ltr)',
      '.todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text > .todo-notes:dir(ltr)',
      '.todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text > .todo-title:dir(ltr)',
    ]);
    // As far in as the fade reaches, less the body's own end padding.
    expect(against[0].value).toBe('calc(var(--todo-fade-end) - 8px)');
  });
});

describe('the fade beside the (i)', () => {
  it('ends with the title’s line, where the (i) stands on it', () => {
    const at = '@supports (grid-template-rows: subgrid) and (not (-moz-appearance: none))';
    const body = '.todo-view-surface .todo-row > .todo-body';
    const beside = all.filter(
      (each) => inFine(each.at) && each.at.includes(at) && each.selectors.includes(body),
    );
    const layers = beside.find((each) => each.property === 'mask')!.value.split(/,\s*(?=var\(--)/);
    expect(layers).toHaveLength(2);
    // The second keeps all below the line; not measured yet, there is nothing below it.
    expect(layers[1]).toMatch(/^var\(--todo-below\) no-repeat left top \/ 100% 100%$/);
    const below = beside.find((each) => each.property === '--todo-below')!.value;
    expect(below.replace(/\s+/g, '')).toBe(
      'linear-gradient(transparentvar(--todo-fade-until,100%),#000var(--todo-fade-until,100%))',
    );
  });

  /** The page's layout, and what of it is watched. */
  function page() {
    const watched = new Map<Element, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private _own = new Set<Element>();
        constructor(private readonly _told: () => void) {}
        observe(element: Element) {
          this._own.add(element);
          watched.set(element, this._told);
        }
        disconnect() {
          for (const element of this._own) watched.delete(element);
          this._own.clear();
        }
      },
    );
    const media = vi.spyOn(window, 'matchMedia');
    media.mockReturnValue({ matches: true } as MediaQueryList);
    onTestFinished(() => {
      document.body.replaceChildren();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });
    const rowAt = (end: number) => {
      const row = document.createElement('div');
      row.innerHTML =
        '<button class="todo-body"><span class="todo-text"><span class="todo-title">Water</span></span></button>';
      document.body.append(row);
      const [body, title] = ['.todo-body', '.todo-title'].map((part) =>
        row.querySelector<HTMLElement>(part)!,
      );
      const place = (element: Element, top: number, height: number) =>
        vi
          .spyOn(element, 'getBoundingClientRect')
          .mockReturnValue(new DOMRect(0, top, 100, height));
      place(body, 200.4, 80);
      const lineEnds = (at: number) => place(title, 200.4 + at - 16, 16);
      lineEnds(end);
      for (const type of ['pointerenter', 'focusin']) row.addEventListener(type, followTitleLine);
      const say = (type: string, init: FocusEventInit = {}) =>
        row.dispatchEvent(
          type.startsWith('focus') ? new FocusEvent(type, init) : new PointerEvent(type),
        );
      return {
        row,
        body,
        lineEnds,
        say,
        until: () => body.style.getPropertyValue('--todo-fade-until'),
        parts: () => [...watched.keys()].filter((each) => row.contains(each)).length,
      };
    };
    /** Lays the page out: whatever is watched is told, once for each observer. */
    const layOut = () => new Set(watched.values()).forEach((told) => told());
    return { media, rowAt, layOut };
  }

  it('follows where that line ends while the pointer or the focus is on the row, and no longer', () => {
    const { rowAt, layOut } = page();
    const { say, until, parts, lineEnds, body, row } = rowAt(30);
    for (const [into, out] of [
      ['pointerenter', 'pointerleave'],
      ['focusin', 'focusout'],
    ]) {
      say(into);
      layOut();
      expect(until(), into).toBe('30px');
      // Notes arrive, and the title moves up in a row as tall as before.
      lineEnds(23);
      layOut();
      expect(until(), into).toBe('23px');
      const written = vi.spyOn(body.style, 'setProperty');
      layOut();
      expect(written, 'nothing changed').not.toHaveBeenCalled();
      expect(parts()).toBe(3);
      say(out);
      expect(parts(), out).toBe(0);
      lineEnds(30);
    }
    // Under the pointer and with the focus, it is followed until both have left.
    say('pointerenter');
    say('focusin');
    say('focusout', { relatedTarget: row.querySelector('.todo-text') });
    say('focusout');
    expect(parts()).toBe(3);
    say('pointerleave');
    expect(parts()).toBe(0);
  });

  it('follows two rows at most, and lets go of one taken away or drawn anew', () => {
    const { rowAt, layOut } = page();
    const [focused, hovered, next] = [rowAt(30), rowAt(23), rowAt(48)];
    focused.say('focusin');
    hovered.say('pointerenter');
    layOut();
    expect([focused.until(), hovered.until(), next.parts()]).toEqual(['30px', '23px', 0]);
    hovered.row.remove();
    next.say('pointerenter');
    expect([hovered.parts(), next.parts()]).toEqual([0, 3]);
    // Its title in a line of its own, as beside a source's name.
    const title = document.createElement('span');
    title.className = 'todo-title';
    vi.spyOn(title, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 210.4, 100, 16));
    next.row.querySelector('.todo-title')!.replaceWith(title);
    layOut();
    layOut();
    expect(next.until()).toBe('26px');
    focused.row.remove();
    layOut();
    expect([focused.parts(), next.parts()]).toEqual([0, 3]);
  });

  it('reads nothing on a touch screen, where no row’s end changes', () => {
    const { media, rowAt } = page();
    media.mockReturnValue({ matches: false } as MediaQueryList);
    const { say, parts } = rowAt(30);
    say('pointerenter');
    say('focusin');
    expect(parts()).toBe(0);
  });
});

describe('holdInfo', () => {
  /** A row with faces at its end and a body beside them. */
  function rowWithFaces() {
    const row = document.createElement('div');
    row.innerHTML = '<button class="todo-body"></button><span class="todo-faces-hold"></span>';
    document.body.replaceChildren(row);
    const hold = row.querySelector('.todo-faces-hold')!;
    hold.addEventListener('pointerenter', holdInfo as EventListener);
    return { row, hold, body: row.querySelector('.todo-body')! };
  }
  const pointer = (
    type: string,
    x: number,
    init: Partial<{ relatedTarget: Element | null; pointerType: string; buttons: number }> = {},
  ) =>
    new PointerEvent(type, {
      clientX: x,
      clientY: 10,
      buttons: init.buttons ?? 0,
      pointerType: init.pointerType ?? 'mouse',
      relatedTarget: init.relatedTarget ?? null,
    });

  it('holds the (i) for a pointer come onto the faces from outside the row until it moves', () => {
    const { row, hold } = rowWithFaces();
    hold.dispatchEvent(pointer('pointerenter', 100));
    expect(row.hasAttribute('data-info-held')).toBe(true);
    row.dispatchEvent(pointer('pointermove', 103));
    expect(row.hasAttribute('data-info-held')).toBe(true);
    row.dispatchEvent(pointer('pointermove', 104));
    expect(row.hasAttribute('data-info-held')).toBe(false);
    // Released, a later move holds nothing again.
    row.dispatchEvent(pointer('pointermove', 100));
    expect(row.hasAttribute('data-info-held')).toBe(false);
  });

  it('keeps holding through a press, wherever it drifts, so the press lands where it began', () => {
    const { row, hold } = rowWithFaces();
    hold.dispatchEvent(pointer('pointerenter', 100));
    row.dispatchEvent(pointer('pointermove', 110, { buttons: 1 }));
    expect(row.hasAttribute('data-info-held')).toBe(true);
    row.dispatchEvent(pointer('pointermove', 110));
    expect(row.hasAttribute('data-info-held')).toBe(false);
  });

  it('lets go when the pointer leaves the row', () => {
    const { row, hold } = rowWithFaces();
    hold.dispatchEvent(pointer('pointerenter', 100));
    row.dispatchEvent(pointer('pointerleave', 100));
    expect(row.hasAttribute('data-info-held')).toBe(false);
  });

  it('holds nothing for a pointer moving on from the row’s body, or for a touch', () => {
    const { row, hold, body } = rowWithFaces();
    hold.dispatchEvent(pointer('pointerenter', 100, { relatedTarget: body }));
    expect(row.hasAttribute('data-info-held')).toBe(false);
    hold.dispatchEvent(pointer('pointerenter', 100, { pointerType: 'touch' }));
    expect(row.hasAttribute('data-info-held')).toBe(false);
  });
});

describe('stillOnBlur', () => {
  afterEach(() => vi.restoreAllMocks());
  /** A screen whose pointer hovers finely, or a touch screen. */
  const screen = (fine: boolean) =>
    vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query) => ({ matches: fine, media: query }) as MediaQueryList);
  /** A row the keyboard can leave, its body and a control outside it. */
  function rowWithBody() {
    screen(true);
    const row = document.createElement('div');
    row.innerHTML = '<button class="todo-body"></button><button class="todo-info"></button>';
    const outside = document.createElement('button');
    document.body.replaceChildren(row, outside);
    row.addEventListener('focusout', stillOnBlur as EventListener);
    return {
      row,
      body: row.querySelector('.todo-body')!,
      info: row.querySelector('.todo-info')!,
      outside,
    };
  }
  const leave = (from: Element, to: Element | null) =>
    from.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));

  it('takes the (i) away without motion when the focus leaves a row the pointer is not over', () => {
    const { row, body, outside } = rowWithBody();
    leave(body, outside);
    expect(row.hasAttribute('data-info-still')).toBe(true);
    // The pointer's next arrival slides again.
    row.dispatchEvent(new PointerEvent('pointerenter'));
    expect(row.hasAttribute('data-info-still')).toBe(false);
  });

  it('does nothing on a touch screen, which slides nothing', () => {
    const { row, body, outside } = rowWithBody();
    screen(false);
    leave(body, outside);
    expect(row.hasAttribute('data-info-still')).toBe(false);
  });

  it('leaves the slide alone while the focus moves within the row', () => {
    const { row, body, info } = rowWithBody();
    leave(body, info);
    expect(row.hasAttribute('data-info-still')).toBe(false);
  });
});
