/**
 * What slides is moved by the browser itself (`sheet-slide.ts`, backlog item 1168). WebKit leaves it to the
 * page to move what holds a CSS anchor, and a busy page then lets it stand and jump. Nothing in a page tells
 * who moves something, so what keeps the browser from it is looked for here.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { Motions, fades, paced } from '../src/rendering/relay-motions';
import { SheetSlide } from '../src/rendering/sheet-slide';
import { movesBy } from '../src/utils/moving';

const SWITCH = '--calendar-card-moving-anchor';

const sourcesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((each) =>
    each.isDirectory()
      ? sourcesIn(join(dir, each.name))
      : each.name.endsWith('.ts')
        ? [join(dir, each.name)]
        : [],
  );

const day = (inner: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = inner;
  document.body.append(el);
  return el;
};

const TODO = '<table><tr><td class="event todo-cell"></td></tr></table>';

/** Everything that plays an animation, by what it does for the anchors in it. */
const MOVERS: Readonly<Record<string, string>> = {
  'calendar-card-pro.ts': 'a mark that lights up, where it is',
  'rendering/grid-track.ts': 'Grid, which has no day line',
  'rendering/hours-shift.ts': 'Grid, which has no day line',
  'rendering/menu.ts': 'a menu',
  'rendering/month-track.ts': 'movesBy',
  'rendering/notice.ts': 'a message',
  'rendering/overlay.ts': 'full size, which opens once it is drawn',
  'rendering/popover-shell.ts': 'the Day Panel, which opens once it is drawn',
  'rendering/relay-motions.ts': 'dropAnchors',
  'rendering/relay.ts': 'a veil, which goes nowhere',
  'rendering/sheet-slide.ts': 'dropAnchors',
  'rendering/swipe-controller.ts': 'movesBy',
  'rendering/tile-trace.ts': 'a day’s tile',
  'rendering/toolbar.ts': 'the toolbar’s title',
  'todos/add-row.ts': 'a row that is written in',
  'todos/motion.ts': 'the rows themselves',
  'todos/slide.ts': 'the to-dos’ own lists, which have no day line',
  'utils/switch-motion.ts': 'movesBy',
};

describe('anchors in what slides', () => {
  afterEach(() => document.body.replaceChildren());

  it('are all given by a name a slide can take away', () => {
    const names = sourcesIn('src').flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/anchor-name:\s*([^;]+);/g)].map(([, name]) => name),
    );
    expect(names.length).toBeGreaterThan(2);
    for (const name of names) expect(name).toMatch(new RegExp(`^var\\(${SWITCH}, --[a-z-]+\\)$`));
  });

  it('are thought of wherever something is moved', () => {
    const moving = sourcesIn('src').flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      return /\.animate\??\.?\(/.test(text) ? [[file.replace(/^src\//, ''), text] as const] : [];
    });
    expect(moving.map(([file]) => file).sort()).toEqual(Object.keys(MOVERS).sort());
    for (const [file, text] of moving) {
      const [name] = /^(movesBy|dropAnchors)$/.exec(MOVERS[file]) ?? [];
      if (name) expect(text, file).toContain(`${name}(`);
    }
  });

  it('are gone from the first and back at the end', () => {
    const [one, other] = [day(TODO), day(TODO)];
    const slide = new SheetSlide(() => undefined);
    slide.add(one);
    slide.add(other, 300);
    for (const el of [one, other]) expect(el.style.getPropertyValue(SWITCH)).toBe('none');
    slide.drop(other);
    expect(other.hasAttribute('style')).toBe(false);
    slide.end();
    expect(one.hasAttribute('style')).toBe(false);
  });

  it('are gone from a page on its way out too, which has a root of its own', () => {
    const gone = day('');
    gone.attachShadow({ mode: 'open' }).innerHTML = TODO;
    new SheetSlide(() => undefined).add(gone);
    expect(gone.style.getPropertyValue(SWITCH)).toBe('none');
  });

  it('cost nothing where there are none', () => {
    const weeks = day('<div class="month-day"></div>');
    new SheetSlide(() => undefined).add(weeks);
    expect(weeks.style.getPropertyValue(SWITCH)).toBe('');
  });

  it('stay away while another motion takes over, and are back after the last', async () => {
    const el = day(TODO);
    const play = () => {
      let [ends, stops]: Array<() => void> = [];
      const finished = new Promise<void>((resolve, reject) => ([ends, stops] = [resolve, reject]));
      movesBy(el, { finished } as unknown as Animation);
      return { ends: ends!, stops: stops! };
    };
    const [first, last] = [play(), play()];
    first.stops();
    await new Promise((resolve) => setTimeout(resolve));
    expect(el.style.getPropertyValue(SWITCH)).toBe('none');
    last.ends();
    await new Promise((resolve) => setTimeout(resolve));
    expect(el.hasAttribute('style')).toBe(false);
  });

  it('are gone while a view gives way to another', () => {
    const [one, other] = [day(TODO), day(TODO)];
    for (const el of [one, other]) el.animate = () => ({ cancel: () => undefined }) as Animation;
    const motions = new Motions();
    for (const el of [one, other]) {
      motions.play(el, 'transform', { at: () => 'none' }, paced(100));
      motions.play(el, 'opacity', fades(1, 0), paced(100));
      expect(el.style.getPropertyValue(SWITCH)).toBe('none');
    }
    motions.drop(one);
    expect([one, other].map((el) => el.hasAttribute('style'))).toEqual([false, true]);
    motions.cancel();
    expect(other.hasAttribute('style')).toBe(false);
  });
});
