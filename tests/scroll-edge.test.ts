import { describe, expect, it } from 'vitest';

import { pullsPastEdge, scrollEdges } from '../src/interaction/scroll-edge';

/**
 * The sideways scrollers a press starts in, and whether a fresh swipe pulls past all of them
 * (`scroll-edge.ts`). The card has one on any path today, the events area while its days or a
 * list's lanes scroll (`swipe-paging.test.ts`); the rule takes every owner on the path, nested
 * ones included, innermost first.
 */

function scroller(direction: 'ltr' | 'rtl', range: number): HTMLElement {
  const element = document.createElement('div');
  element.style.overflowX = 'auto';
  element.style.direction = direction;
  Object.defineProperties(element, {
    clientWidth: { value: 300 },
    scrollWidth: { value: 300 + range },
  });
  return element;
}

/** A card holding `outer` holding `inner` holding the point pressed, and the edges a press reads. */
function press(outer: HTMLElement, inner: HTMLElement) {
  const card = document.createElement('div');
  const target = document.createElement('span');
  inner.append(target);
  outer.append(inner);
  card.append(outer);
  document.body.replaceChildren(card);
  let edges: ReturnType<typeof scrollEdges> = [];
  card.addEventListener('pointerdown', (ev) => {
    edges = scrollEdges(ev as PointerEvent);
  });
  target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
  return edges;
}

describe('a swipe past nested sideways scrollers', () => {
  it('reads every owner inside the card, innermost first', () => {
    const outer = scroller('ltr', 100);
    const inner = scroller('ltr', 50);
    expect(press(outer, inner).map(({ element }) => element)).toEqual([inner, outer]);
  });

  it('pages only where every owner started and stays at the edge pulled past', () => {
    const outer = scroller('ltr', 100);
    const inner = scroller('ltr', 50);
    // A swipe to the left (dx < 0) pulls past the end edge.
    outer.scrollLeft = 100;
    inner.scrollLeft = 20;
    expect(pullsPastEdge(press(outer, inner), -40)).toBe(false);
    inner.scrollLeft = 50;
    const edges = press(outer, inner);
    expect(pullsPastEdge(edges, -40)).toBe(true);
    expect(pullsPastEdge(edges, 40)).toBe(false);
    outer.scrollLeft = 60;
    expect(pullsPastEdge(edges, -40)).toBe(false);
  });

  it('takes right to left in physical directions, a one-pixel range included', () => {
    const outer = scroller('rtl', 100);
    const inner = scroller('rtl', 1);
    // A swipe to the right (dx > 0) pulls past the left edge, a negative offset right to left.
    outer.scrollLeft = -100;
    inner.scrollLeft = 0;
    expect(pullsPastEdge(press(outer, inner), 40)).toBe(false);
    inner.scrollLeft = -1;
    outer.scrollLeft = -50;
    expect(pullsPastEdge(press(outer, inner), 40)).toBe(false);
    outer.scrollLeft = -100;
    expect(pullsPastEdge(press(outer, inner), 40)).toBe(true);
  });

  it('counts an owner whose content fits as resting at both edges', () => {
    const outer = scroller('ltr', 0);
    const inner = scroller('ltr', 0);
    const edges = press(outer, inner);
    expect(pullsPastEdge(edges, 40)).toBe(true);
    expect(pullsPastEdge(edges, -40)).toBe(true);
  });
});
