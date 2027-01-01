/**
 * The heading row of Month and of an opened day, a grid whose first line is the card's title: with or
 * without one, the month stands at its start and the controls beside it, level with its capitals, as in
 * every other heading row (backlog item 1093).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { ANNA, type Card, home, mount } from './helpers/dock-month';
import { cardStyles } from '../src/rendering/styles';

const RULES = declarations(cardStyles.cssText).filter(({ at }) => at.length === 0);

/** What the stylesheet gives an element, by its last rule: those read here never lose to an earlier one. */
function styleOf(element: Element, property: string): string | undefined {
  const values = RULES.filter(
    (rule) =>
      rule.property === property &&
      rule.selectors.some((selector) => !selector.includes('::') && element.matches(selector)),
  ).map(({ value }) => value);
  return values[values.length - 1];
}

/** The row's items, each with the line of the grid and the column it falls in. */
function cells(card: Card): Map<string, [line: number, column: number]> {
  const row = card.shadowRoot!.querySelector('.toolbar-heading')!;
  const columns = 2;
  expect(styleOf(row, 'grid-template-columns')).toBe('minmax(0, 1fr) auto');
  const items = [...row.children].flatMap((child) =>
    styleOf(child, 'display') === 'contents' ? [...child.children] : [child],
  );
  const placed = new Map<string, [number, number]>();
  let [line, column] = [0, 0];
  for (const item of items) {
    const isWhole = styleOf(item, 'grid-column') === '1 / -1';
    if (column === columns || (isWhole && column > 0)) [line, column] = [line + 1, 0];
    placed.set(item.classList[0], [line, column]);
    column += isWhole ? columns : 1;
  }
  return placed;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the heading row under a shared title', () => {
  it.each([
    ['Month', { view: 'month' }],
    ["Grid's Day", { view: 'grid', days_to_show: 1 }],
  ])('has the month at its start and the controls beside it in %s', async (_, layout) => {
    for (const title of [undefined, 'Family']) {
      const card = await mount({ ...layout, title, toolbar: { show: true } }, home());
      const row = card.shadowRoot!.querySelector('.toolbar-heading')!;
      expect(row.matches('.shared-title-row')).toBe(true);
      expect([...cells(card)]).toEqual([
        [title ? 'card-header' : 'card-header-placeholder', [0, 0]],
        ['toolbar-title', [1, 0]],
        ['toolbar-heading-end', [1, 1]],
      ]);
      // Nothing between the title and the month, nor over the month without one.
      expect(styleOf(row, 'row-gap')).toBe('0');
      // The box the controls are leveled by stands on the month's baseline.
      const cap = card.shadowRoot!.querySelector('.toolbar-month-text > .toolbar-month-cap')!;
      expect(styleOf(cap.parentElement!, 'align-items')).toBe('baseline');
      card.remove();
    }
  });

  it('keeps the controls level with the month where only the way back goes under it', () => {
    const under = RULES.filter(
      ({ property, value, selectors }) =>
        property === 'margin-block-end' &&
        value === '0' &&
        selectors.some((selector) => selector.endsWith('> .toolbar-heading-end')),
    ).flatMap(({ selectors }) => selectors);
    expect(under).toEqual(['.toolbar-heading.wraps:not(.shared-title-row) > .toolbar-heading-end']);
  });

  it('leaves the month its full width beside the chips, which take what remains', async () => {
    const card = await mount(
      { view: 'month', toolbar: { show: true, legend: 'chips' }, entities: [ANNA, 'calendar.ben'] },
      home(),
    );
    const row = card.shadowRoot!.querySelector('.toolbar-heading.chips-shown')!;
    expect(styleOf(row, 'grid-template-columns')).toBe(
      'minmax(max-content, 1fr) minmax(0, auto) auto',
    );
    // All of them stand before the controls, which no month moves: no room is kept for another.
    expect(row.querySelector('.toolbar-title')!.hasAttribute('style')).toBe(false);
  });
});
