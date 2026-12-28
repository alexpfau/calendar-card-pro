/**
 * What scrolls up and down in a card on a dashboard hands the scroll on at its end, so the page moves
 * under a finger that goes on. At full size the page is dimmed and stays where it is.
 *
 * Read from the stylesheets, every rule of them, so a region added later is held to it as well.
 */
import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';
import { columnsStyles } from '../src/year/columns-styles';
import { datesStyles } from '../src/year/dates-styles';
import { yearStyles } from '../src/year/styles';

const FULL_SIZE = ':host([in-overlay])';

/** A Summary while more days come: it has no end yet, and lets go where it has one. */
const WHILE_IT_GOES_ON = '.content-container[data-goes-on]';

/** Open over the page, which stays put under them, or drawn at full size alone. */
const OVER_THE_PAGE = [
  '.legend-menu-list',
  '.custom-menu-list',
  '.layout-menu-list',
  '.todo-menu .todo-menu-choices',
];

const rules = [cardStyles, todoStyles(css), yearStyles, datesStyles, columnsStyles].flatMap(
  (sheet) => declarations(sheet.cssText),
);

/** Whether a rule keeps a scroll up or down inside its box. A second word is the one for up and down. */
const keeps = ({ property, value }: Declaration): boolean =>
  /^overscroll-behavior(-y|-block)?$/.test(property) && !/(^| )auto$/.test(value);

describe('a scroll that reaches its end', () => {
  it('goes on to the page from every box of a card on a dashboard', () => {
    const kept = rules
      .filter(keeps)
      .flatMap(({ selectors }) => selectors)
      .filter((selector) => !selector.startsWith(FULL_SIZE));
    expect(kept.sort()).toEqual([...OVER_THE_PAGE, WHILE_IT_GOES_ON].sort());
  });

  it.each([
    '.month-container:not(.month-tall) > .month-weeks',
    '.month-track',
    '.month-days',
    '.month-day-list-rows.scrolls',
    '.year-track',
    '.todo-rail-scroll',
    '.todo-pane-body',
  ])('stays in %s at full size', (box) => {
    const held = rules
      .filter(keeps)
      .flatMap(({ selectors }) => selectors)
      .filter((selector) => selector.startsWith(FULL_SIZE));
    expect(held.some((selector) => selector.includes(box))).toBe(true);
  });
});
