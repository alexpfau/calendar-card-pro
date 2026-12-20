/**
 * The gap under a to-do list's name in a narrow sidebar (backlog item 742): the counts and the +
 * stay on the name's line while the name leaves room, and otherwise wrap onto a line of their own
 * about 5px under it, rather than into a row the height of a tap target.
 *
 * happy-dom does no layout, so the rules are read from the stylesheet, as `todo-dock-line.test.ts`
 * reads its own, and pinned by value. What the rules measure was checked in Chromium and WebKit at
 * 180, 200 and 220px, with a mouse and under touch emulation; the numbers are in the pull request.
 * Every name is invented.
 */

import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { todoStyles } from '../src/todos/styles';

const sheet: Declaration[] = declarations(todoStyles(css).cssText).filter(
  (decl) => !decl.at.length,
);

/** The values a property takes under a selector, in cascade order. */
const value = (selector: string, property: string): string[] =>
  sheet
    .filter((decl) => decl.selectors.includes(selector) && decl.property === property)
    .map((decl) => decl.value);

const NARROW = '.todo-sidebar[data-narrow]';
const LIST = `${NARROW} .todo-sb-block[data-block-key^='list:']`;
const HEAD = `${LIST} > .todo-sb-head[data-list-head]`;
const HEADING = `${NARROW} .todo-sb-head[data-list-head] > .todo-sb-heading`;
const ROUTE = `${LIST} .todo-sb-head .todo-route`;
const HIT_AREA = `${LIST} .todo-sb-head button.todo-route::after`;
const PROBE_ROUTE = `${NARROW} .todo-sb-measure .todo-sb-head[data-list-head] .todo-route`;
const PROBE_HEAD = `${NARROW} .todo-sb-measure .todo-sb-head[data-list-head]`;
const ADD = `${LIST} > .todo-sb-head > .todo-add-to`;
const LAST_NAME = `${NARROW} .todo-sb-head[data-can-add] > .todo-sb-heading > .todo-route:not(:has(~ .todo-counts))`;
const PILL = `${LIST} .todo-sb-head button.todo-route::before`;
const COUNTS = `${NARROW} .todo-sb-head[data-list-head] .todo-counts`;
const COUNTS_END = `${NARROW} .todo-sb-head[data-can-add] .todo-counts`;

describe('a narrow sidebar’s list header', () => {
  it('wraps its counts under the name in a line of their own, with no row of a tap target’s height', () => {
    // The old rules made the heading a two-row grid whose second row was at least --todo-sb-head
    // tall, with the route that tall as well, which put a 32px (44px under touch) cushion between
    // the name and its counts. A wrapping flex line has neither.
    expect(value(HEADING, 'display')).toEqual([]);
    expect(value(HEADING, 'grid-template-rows')).toEqual([]);
    expect(value(HEADING, 'flex-wrap')).toEqual(['wrap']);
    expect(value(HEADING, 'row-gap')).toEqual(['1px']);
    expect(value(ROUTE, 'min-block-size')).toEqual(['0']);
    expect(value(ROUTE, 'padding-block')).toEqual(['0']);
    expect(value(COUNTS, 'min-block-size')).toEqual(['20px']);
  });

  it('keeps the header’s least height by padding it, so a wrapped header outgrows it', () => {
    expect(value(HEAD, 'padding-block')).toEqual(['calc((var(--todo-sb-head) - 20px) / 2)']);
    expect(value(HEAD, 'box-sizing')).toEqual(['border-box']);
  });

  it('draws the probe at its tallest, the name over the counts', () => {
    // The fill reserves what the probe measures, so it must wrap its counts under a name that takes
    // two lines; a probe that stayed inline would reserve a line too little for every wrapped list.
    expect(value(PROBE_ROUTE, 'flex-basis')).toEqual(['100%']);
    expect(value(PROBE_ROUTE, 'min-block-size')).toEqual(['2.4em']);
    expect(value(PROBE_HEAD, 'padding-block')).toEqual(['calc((var(--todo-sb-head) - 20px) / 2)']);
  });

  it('keeps the + at the header’s block end, clear of the name', () => {
    expect(value(ADD, 'position')).toEqual(['absolute']);
    expect(value(ADD, 'inset-block-end')).toEqual(['0']);
    // The + wins where it overlaps the name's tap target, so it keeps its top when the counts wrap.
    expect(value(ADD, 'z-index')).toEqual(['2']);
    // The counts stop short of the +, and a name with no counts beside it does too.
    expect(value(COUNTS_END, 'margin-inline-end')).toEqual(['var(--todo-sb-head)']);
    // Counted from the markup, not from position: an unreachable view puts a hidden span after the
    // name, so :last-child would miss it and the name would run across the +.
    expect(value(LAST_NAME, 'max-inline-size')).toEqual(['calc(100% - var(--todo-sb-head))']);
    expect(value(ROUTE, 'box-sizing')).toEqual(['border-box']);
  });

  it('keeps the name’s tap target as tall as a header, and its pill around the text only', () => {
    // Without the pill's own height the target would shrink to the text; the ::after puts back
    // what the removed min-block-size gave. The pill stays 24px for one line and grows with a name
    // that takes two, so the hover wash and the focus ring never cut through the text.
    expect(value(HIT_AREA, 'position')).toEqual(['absolute']);
    expect(value(HIT_AREA, 'inset-block')).toEqual([
      'min(0px, calc(50% - var(--todo-sb-head) / 2))',
    ]);
    expect(value(HIT_AREA, 'inset-inline')).toEqual(['0']);
    expect(value(HIT_AREA, 'z-index')).toEqual(['-1']);
    expect(value(PILL, 'inset-block')).toEqual(['min(0px, calc(50% - 12px))']);
    expect(value(ROUTE, 'z-index')).toEqual(['1']);
  });
});
