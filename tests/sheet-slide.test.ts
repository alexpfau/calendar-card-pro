/**
 * What slides is moved by the browser itself (`sheet-slide.ts`, backlog item 1168). WebKit leaves it to the
 * page to move what holds a CSS anchor, and a busy page then lets it stand and jump. Nothing in a page tells
 * who moves something, so what keeps the browser from it is looked for here.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { SheetSlide } from '../src/rendering/sheet-slide';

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

describe('anchors in what slides', () => {
  afterEach(() => document.body.replaceChildren());

  it('are all given by a name a slide can take away', () => {
    const names = sourcesIn('src').flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/anchor-name:\s*([^;]+);/g)].map(([, name]) => name),
    );
    expect(names.length).toBeGreaterThan(2);
    for (const name of names) expect(name).toMatch(new RegExp(`^var\\(${SWITCH}, --[a-z-]+\\)$`));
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
});
