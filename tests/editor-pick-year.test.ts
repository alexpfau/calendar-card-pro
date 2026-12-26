/**
 * Pick From Preview over Year (backlog item 777), whose file the card fetches: what Year draws is
 * mapped part by part (`src/rendering/editor/pick.ts`), as `editor-pick-map.test.ts` holds the other
 * layouts to it, in each of its modes.
 */
import { expect, it, vi } from 'vitest';

import { mountYear, withYearCards } from './helpers/year-card';
import { PAGES } from '../src/rendering/editor/pages';
import { PICK_CATCH_ALLS, PICK_PARTS } from '../src/rendering/editor/pick';
import { partOn, sourceOf } from '../src/rendering/editor/views/pick';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

withYearCards();

const pathOf = (element: Element): Element[] => {
  const path: Element[] = [];
  for (let node: Node | null = element; node instanceof Element; node = node.parentNode) {
    path.push(node);
  }
  return path;
};
const OF_YEAR = PICK_PARTS.filter(
  ([, target]) => 'source' in target || ('page' in target && target.page === 'year'),
);

it.each([
  ['on a dashboard', false],
  ['in the editor’s preview', true],
])('leads from every part of Year to its page or its event’s calendar, %s', async (_, preview) => {
  const matched = new Set<string>();
  const stray: string[] = [];
  const from: Record<string, Set<string | undefined>> = {};
  for (const mode of ['planner', 'month_columns', 'dates']) {
    const card = await mountYear(mode, { preview });
    const root = card.shadowRoot!;
    for (const [selectors] of OF_YEAR) {
      for (const each of selectors.split(', ')) if (root.querySelector(each)) matched.add(each);
    }
    from[mode] = new Set();
    for (const element of root.querySelectorAll('.year-planner *, .year-columns *, .year-list *')) {
      if (element.children.length > 0 || element.closest('svg, style')) continue;
      const part = partOn(pathOf(element), card);
      const name = `${mode}: ${[element.localName, ...element.classList].join('.')}`;
      const isYears = part && OF_YEAR.some(([, target]) => target === part.target);
      if (!isYears || PICK_CATCH_ALLS.has(part.element.className)) stray.push(name);
      else if ('source' in part.target) from[mode].add(sourceOf(part.element));
    }
    card.remove();
  }
  expect(stray).toEqual([]);
  const all = OF_YEAR.flatMap(([selectors]) => selectors.split(', '));
  expect(all.filter((each) => !matched.has(each))).toEqual([]);
  for (const mode of Object.keys(from)) {
    expect([...from[mode]], mode).toEqual(
      expect.arrayContaining(['calendar.anna', 'calendar.ben']),
    );
  }
});

it('names headings and settings Year’s page has', () => {
  const page = PAGES.find(({ id }) => id === 'year')!;
  for (const [selector, target] of OF_YEAR) {
    if (!('page' in target)) continue;
    const heading = page.headings.find(({ key }) => key === target.heading);
    expect(heading, selector).toBeDefined();
    if (target.field) expect(heading!.fields.map(([id]) => id)).toContain(target.field);
  }
});
