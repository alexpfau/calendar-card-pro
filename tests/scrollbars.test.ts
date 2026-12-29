/**
 * Scrollbars and touch screens.
 *
 * A finger scrolls what it touches and has no use for a bar, so nothing in the card that scrolls
 * sideways draws one on a touch screen. The events area gives a mouse a thin one while it is over the
 * days, and a touch screen keeps `:hover` on what was tapped last: without a query around that rule, a
 * tap on an event or an arrow left the bar on for every scroll after it.
 *
 * Every stylesheet of the card is read from its source, the editor's aside, so a scroller added later
 * is held to this too.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';

const SRC = join(process.cwd(), 'src');
/** The media a mouse has to itself, and the media of a touch screen. */
const MOUSE = '@media (hover: hover) and (pointer: fine)';
const TOUCH = '@media (hover: none), (pointer: coarse)';

const rules: Declaration[] = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts') && !file.startsWith(join('rendering', 'editor')))
  .flatMap((file) => [...readFileSync(join(SRC, file), 'utf8').matchAll(/\bcss`([^`]*)`/g)])
  .flatMap(([, text]) => declarations(text.replace(/\$\{[^}]*\}/g, '')));

/** The classes of the element a selector ends on. */
const classesOf = (selector: string): string[] =>
  (selector.replace(/::[\w-]+$/, '').match(/[^\s>+~]+$/)?.[0] ?? '').match(/\.[\w-]+/g) ?? [];

const scrollers = rules
  .filter(
    ({ property, value }) =>
      (property === 'overflow-x' && /^(auto|scroll)$/.test(value)) ||
      (property === 'overflow' && /^(auto|scroll)\b/.test(value)),
  )
  .flatMap(({ selectors }) => selectors);

/** Whether a rule that holds on every touch screen says so for the element a selector ends on. */
const saidOf = (scroller: string, property: string, value: string, pseudo: string): boolean =>
  rules.some(
    (rule) =>
      rule.property === property &&
      rule.value === value &&
      rule.at.every((at) => at === TOUCH) &&
      rule.selectors.some((selector) => {
        const named = classesOf(selector);
        return (
          selector.endsWith(pseudo) &&
          named.length > 0 &&
          named.every((name) => classesOf(scroller).includes(name))
        );
      }),
  );

describe('scrollbars', () => {
  it('finds what scrolls sideways', () => {
    // The denominator: the last class of each, so one that is no longer read shows here.
    expect([...new Set(scrollers.map((one) => classesOf(one).join('')))].sort()).toEqual([
      '.columns-track',
      '.content-container',
      '.picker-grid',
      '.todo-add-pickers',
      '.todo-sb-switcher',
      '.toolbar-legend.scrolls',
      '.year-across',
    ]);
  });

  it.each([...new Set(scrollers)])('draws none on a touch screen in %s', (scroller) => {
    expect(saidOf(scroller, 'scrollbar-width', 'none', '')).toBe(true);
    // Safari before 18.2 knows no scrollbar-width.
    expect(saidOf(scroller, 'display', 'none', '::-webkit-scrollbar')).toBe(true);
  });

  it('gives one back to a mouse alone', () => {
    const back = rules.filter(
      ({ property, value }) => property === 'scrollbar-width' && value !== 'none',
    );

    expect(back.map(({ at, selectors, value }) => ({ at, selectors, value }))).toEqual([
      { at: [MOUSE], selectors: ['.content-container:hover'], value: 'thin' },
    ]);
  });
});
