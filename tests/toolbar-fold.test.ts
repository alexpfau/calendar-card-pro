/**
 * Which of the action row's start controls the row draws and which fold into its menu: the
 * planner (`utils/toolbar-fold.ts`), pure, at every threshold.
 *
 * Every width here is a card width, as the card hands it over, and every threshold is checked
 * just below it, at it and just above it, since an arithmetic slip of a pixel moves a whole
 * control. How the card plans at render and corrects a row that still wraps is pinned in
 * `toolbar-buttons.test.ts`; the widths the arithmetic rests on are reconciled with the
 * stylesheet in `stylesheet.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import * as Constants from '../src/config/constants';
import {
  type ActionRow,
  type EndControl,
  type StartControl,
  cardWidthFor,
  chipStripPlan,
  collapseBelow,
  fitRoomFromStrip,
  groupWidth,
  narrowestStartIcons,
  planRow,
  planStartGroup,
  stripRoom,
  switcherLabelWidth,
  switcherWidth,
} from '../src/utils/toolbar-fold';

const FILTER: StartControl = { kind: 'filter' };
const ADD: StartControl = { kind: 'add' };
const button = (index: number): StartControl => ({ kind: 'button', index });
const buttons = (count: number): StartControl[] =>
  Array.from({ length: count }, (_unused, index) => button(index));

/**
 * A list card's row as a shown toolbar draws it with four buttons and three layouts on its
 * switcher: the filter folded into its button, add, the four, the switcher, and refresh.
 */
const ROW: ActionRow = {
  start: [FILTER, ADD, ...buttons(4)],
  end: ['refresh'],
  views: 3,
  insetPx: Constants.UI.TOOLBAR_ROW_INSET.list,
};

const withEnd = (end: EndControl[], row: ActionRow = ROW): ActionRow => ({ ...row, end });

/** How many controls a plan draws, and how many it folds, at a card width. */
function shape(row: ActionRow, cardPx: number, atLeast?: number): [number, number] {
  const plan = planStartGroup(row, cardPx, atLeast);
  return [plan.visible.length, plan.overflow.length];
}

/** The shapes at one pixel below, at and one pixel above a width. */
const around = (row: ActionRow, cardPx: number) =>
  [cardPx - 1, cardPx, cardPx + 1].map((width) => shape(row, width));

describe('the widths the plan rests on', () => {
  it('takes each icon and a gap between two, and nothing for none', () => {
    expect(Constants.UI.TOOLBAR_COMMAND_WIDTH).toBe(36);
    expect(Constants.UI.TOOLBAR_COMMAND_GAP).toBe(8);
    expect([0, 1, 2, 5].map(groupWidth)).toEqual([0, 36, 80, 212]);
  });

  it('takes the switcher as its pictograms on their track, and nothing without views', () => {
    expect([0, 2, 3].map(switcherWidth)).toEqual([0, 74, 108]);
  });

  it('names every layout in words from 316px, and each one left out gives back its segment', () => {
    expect(switcherLabelWidth(['agenda', 'time_grid', 'month', 'year'])).toBe(316);
    // Year's word, 29px, and its segment's padding, 2 × 14px.
    expect(switcherLabelWidth(['agenda', 'time_grid', 'month'])).toBe(259);
    // Month's word, 41px, and its segment's padding, 2 × 14px.
    expect(switcherLabelWidth(['agenda', 'time_grid'])).toBe(190);
    // Grid's, 26px, with its padding.
    expect(switcherLabelWidth(['agenda', 'month'])).toBe(205);
    // To-do's, 36px, joins with its own.
    expect(switcherLabelWidth(['agenda', 'time_grid', 'month'], true)).toBe(323);
    expect(Constants.UI.TOOLBAR_SWITCHER_WORD_WIDTH).toEqual({
      agenda: 49,
      time_grid: 26,
      month: 41,
      year: 29,
    });
  });

  it('stands the row 34px in from the card in every view', () => {
    expect(Constants.UI.TOOLBAR_ROW_INSET).toEqual({ list: 34, column: 34, grid: 34, month: 34 });
  });

  it('adds the inset, both groups, the switcher and the gaps between the three', () => {
    // 34 + (2 × 36 + 8) + 8 + 108 + 8 + 36: the filter and the menu button beside refresh.
    expect(cardWidthFor(ROW, 2)).toBe(274);
    // Without a switcher one gap stands between the two groups.
    expect(cardWidthFor({ ...ROW, views: 0 }, 2)).toBe(34 + 80 + 8 + 36);
    // Empty groups are still drawn, so their gaps still count.
    expect(cardWidthFor({ ...ROW, start: [], end: [] }, 0)).toBe(34 + 8 + 108 + 8);
  });

  it('needs 274px for the narrowest row beside refresh, 318px beside two and 362px beside three', () => {
    // The filter and the menu button, the switcher, and the end group: the three real cases, the
    // search control counted wherever it is drawn.
    expect(cardWidthFor(withEnd(['refresh']), 2)).toBe(274);
    expect(cardWidthFor(withEnd(['refresh', 'search']), 2)).toBe(318);
    expect(cardWidthFor(withEnd(['reset', 'refresh', 'search']), 2)).toBe(362);
  });
});

describe('planning the start group', () => {
  it('draws every control while they all fit, from 450px for six beside refresh', () => {
    expect(cardWidthFor(ROW, 6)).toBe(450);
    expect(around(ROW, 450)).toEqual([
      [4, 2],
      [6, 0],
      [6, 0],
    ]);
    expect(planStartGroup(ROW, 784)).toEqual({ visible: ROW.start, overflow: [] });
  });

  it('folds from the end, a control more at each threshold, never fewer than two', () => {
    // Four controls and the menu button from 406px, three from 362, two from 318, one from 274.
    expect(around(ROW, 406)).toEqual([
      [3, 3],
      [4, 2],
      [4, 2],
    ]);
    expect(around(ROW, 362)).toEqual([
      [2, 4],
      [3, 3],
      [3, 3],
    ]);
    expect(around(ROW, 318)).toEqual([
      [1, 5],
      [2, 4],
      [2, 4],
    ]);
    expect(around(ROW, 274)).toEqual([
      [1, 5],
      [1, 5],
      [1, 5],
    ]);
  });

  it('draws the widths of the harness sweep as the arithmetic says', () => {
    const widths = [274, 302, 318, 344, 359, 362, 377, 414, 784];
    expect(widths.map((width) => shape(ROW, width))).toEqual([
      [1, 5],
      [1, 5],
      [2, 4],
      [2, 4],
      [2, 4],
      [3, 3],
      [3, 3],
      [4, 2],
      [6, 0],
    ]);
  });

  it('never folds exactly one control, at any width', () => {
    for (const row of [ROW, { ...ROW, start: [FILTER, ADD, button(0)] }, withEnd([])]) {
      for (let width = 120; width <= 600; width += 0.5) {
        expect(planStartGroup(row, width).overflow).not.toHaveLength(1);
      }
    }
  });

  it('folds the last buttons first, then the earlier ones, then add, and keeps their order', () => {
    expect(planStartGroup(ROW, 406).overflow).toEqual([button(2), button(3)]);
    expect(planStartGroup(ROW, 362).overflow).toEqual([button(1), button(2), button(3)]);
    expect(planStartGroup(ROW, 318).overflow).toEqual(buttons(4));
    expect(planStartGroup(ROW, 274)).toEqual({ visible: [FILTER], overflow: [ADD, ...buttons(4)] });
  });

  it('keeps the filter and the menu button however narrow the card, the end group wrapping', () => {
    expect(planStartGroup(ROW, 120)).toEqual({ visible: [FILTER], overflow: [ADD, ...buttons(4)] });
  });

  it('keeps the first control there is with the filter off: add, or else the first button', () => {
    const noFilter: ActionRow = { ...ROW, start: [ADD, ...buttons(4)] };
    expect(planStartGroup(noFilter, 120)).toEqual({ visible: [ADD], overflow: buttons(4) });

    const buttonsOnly: ActionRow = { ...ROW, start: buttons(4) };
    expect(planStartGroup(buttonsOnly, 120)).toEqual({
      visible: [button(0)],
      overflow: [button(1), button(2), button(3)],
    });
  });

  it('folds add after every button, and only buttons with add off', () => {
    const noAdd: ActionRow = { ...ROW, start: [FILTER, ...buttons(4)] };
    // Five controls: all from 406px, three and the menu from 362, two from 318, the filter from 274.
    expect(around(noAdd, 406)).toEqual([
      [3, 2],
      [5, 0],
      [5, 0],
    ]);
    expect(planStartGroup(noAdd, 300)).toEqual({ visible: [FILTER], overflow: buttons(4) });
    expect(planStartGroup(ROW, 318).visible).toEqual([FILTER, ADD]);
  });

  it('gives the start group the switcher’s room where there is none', () => {
    // 116px more: the switcher's 108 and the gap beside it.
    const noSwitcher: ActionRow = { ...ROW, views: 0 };
    expect(cardWidthFor(noSwitcher, 6)).toBe(450 - 116);
    expect(around(noSwitcher, 334)).toEqual([
      [4, 2],
      [6, 0],
      [6, 0],
    ]);
    // At 302px the switcher's row draws the filter alone; without it, four and the menu fit.
    expect(shape(noSwitcher, 302)).toEqual([4, 2]);
    expect(shape(ROW, 302)).toEqual([1, 5]);
  });

  it('counts every control of the end group, a search control included', () => {
    // 44px each: an icon and its gap. At 344px refresh leaves room for two and the menu, two
    // controls for one and the menu, and three for the narrowest row, which then wraps.
    expect(shape(withEnd(['refresh']), 344)).toEqual([2, 4]);
    expect(shape(withEnd(['refresh', 'search']), 344)).toEqual([1, 5]);
    expect(shape(withEnd(['reset', 'refresh', 'search']), 344)).toEqual([1, 5]);
    expect(around(withEnd(['reset', 'refresh']), 362)).toEqual([
      [1, 5],
      [2, 4],
      [2, 4],
    ]);
    expect(around(withEnd(['reset', 'refresh', 'search']), 406)).toEqual([
      [1, 5],
      [2, 4],
      [2, 4],
    ]);
  });

  it('never folds a row of one or two controls, since a menu would hold one', () => {
    for (const start of [[], [FILTER], [FILTER, ADD], [ADD, button(0)], [button(0), button(1)]]) {
      const row = { ...ROW, start };
      expect(planStartGroup(row, 100)).toEqual({ visible: start, overflow: [] });
    }
  });

  it('folds two of three together, and brings them back together', () => {
    const three: ActionRow = { ...ROW, start: [FILTER, ADD, button(0)] };
    expect(cardWidthFor(three, 3)).toBe(318);
    expect(around(three, 318)).toEqual([
      [1, 2],
      [3, 0],
      [3, 0],
    ]);
  });

  it('leaves the row it is given as it was, and splits it in two without loss', () => {
    const before = structuredClone(ROW);
    for (const width of [120, 300, 362, 784]) {
      const plan = planStartGroup(ROW, width);
      expect([...plan.visible, ...plan.overflow]).toEqual(ROW.start);
    }
    expect(ROW).toEqual(before);
  });
});

describe('folding more than the width calls for', () => {
  it('folds at least as many as asked, never fewer than the width does', () => {
    expect(shape(ROW, 406, 3)).toEqual([3, 3]);
    expect(shape(ROW, 362, 2)).toEqual([3, 3]);
    expect(shape(ROW, 362, 0)).toEqual([3, 3]);
  });

  it('turns a request for one into two where nothing folded', () => {
    expect(shape(ROW, 784, 1)).toEqual([4, 2]);
    expect(shape(ROW, 784, 2)).toEqual([4, 2]);
  });

  it('never folds the first control, however many are asked for', () => {
    expect(planStartGroup(ROW, 784, 99)).toEqual({
      visible: [FILTER],
      overflow: [ADD, ...buttons(4)],
    });
    expect(planStartGroup({ ...ROW, start: [FILTER, ADD] }, 784, 5).overflow).toEqual([]);
  });
});

/**
 * The reported card: the calendar filter folded into its button, add, four layouts, and reset,
 * refresh and search. Two start controls are too few for a menu, so before the switcher could
 * collapse, the row wrapped below 396px, on a phone.
 */
const REPORTED: ActionRow = {
  start: [FILTER, ADD],
  end: ['reset', 'refresh', 'search'],
  views: 4,
  insetPx: Constants.UI.TOOLBAR_ROW_INSET.month,
};

describe('collapsing the switcher', () => {
  it('collapses the reported card below 396px, where its row would wrap', () => {
    // 34 + (2 × 36 + 8) + 8 + (4 × 34 + 6) + 8 + (3 × 36 + 2 × 8).
    expect(collapseBelow(REPORTED)).toBe(396);
    expect([395, 396, 397].map((width) => planRow(REPORTED, width).collapsed)).toEqual([
      true,
      false,
      false,
    ]);
    // Nothing in the start group can fold, so the plan is the whole group either way.
    expect(planRow(REPORTED, 320)).toEqual({
      visible: [FILTER, ADD],
      overflow: [],
      collapsed: true,
    });
  });

  it('collapses only once every start control that can fold has', () => {
    // The fixture's row: the start group is at its narrowest, the filter and the menu, from
    // 274px down, and only there does the switcher collapse.
    expect(collapseBelow(ROW)).toBe(274);
    expect(planRow(ROW, 318)).toEqual({ ...planStartGroup(ROW, 318), collapsed: false });
    expect(planRow(ROW, 274).collapsed).toBe(false);
    expect(planRow(ROW, 273)).toEqual({
      visible: [FILTER],
      overflow: [ADD, ...buttons(4)],
      collapsed: true,
    });
  });

  it('keeps the start group at its narrowest while collapsed, so nothing comes back', () => {
    // At 200px, the pill's 82px saved would leave the start group room for three icons again.
    // It stays folded, so the row only ever loses controls as the card narrows.
    let before = Infinity;
    for (let width = 520; width >= 160; width -= 1) {
      const plan = planRow(ROW, width);
      const drawn =
        plan.visible.length + (plan.overflow.length > 0 ? 1 : 0) + (plan.collapsed ? 0 : 1);
      expect(drawn, `${width}px`).toBeLessThanOrEqual(before);
      before = drawn;
      if (plan.collapsed) expect(plan.visible).toEqual([FILTER]);
    }
  });

  it('measures the start group at its narrowest by what it can fold', () => {
    expect(narrowestStartIcons(ROW)).toBe(2);
    expect(narrowestStartIcons(REPORTED)).toBe(2);
    expect(narrowestStartIcons({ ...ROW, start: [ADD] })).toBe(1);
    expect(narrowestStartIcons({ ...ROW, start: [] })).toBe(0);
  });

  it.each<[string, number, number, EndControl[], number]>([
    // Start icons at their narrowest, layouts, end group: the width from which the segments stay.
    ['nothing at the start, four layouts, all three', 0, 4, ['reset', 'refresh', 'search'], 316],
    ['add, three layouts, refresh and search', 1, 3, ['refresh', 'search'], 274],
    ['filter and add, four layouts, refresh', 2, 4, ['refresh'], 308],
    ['filter and add, four layouts, refresh and search', 2, 4, ['refresh', 'search'], 352],
    ['filter and add, two layouts, all three', 2, 2, ['reset', 'refresh', 'search'], 328],
  ])('collapses below the measured wrap: %s', (_name, startIcons, views, end, from) => {
    const start = [FILTER, ADD].slice(0, startIcons);
    const row: ActionRow = { start, end, views, insetPx: 34 };
    // Each width is where the dev bundle's row, swept 1px at a time in Chromium, first fitted on
    // one line with every segment drawn.
    expect(collapseBelow(row)).toBe(from);
    expect(planRow(row, from - 1).collapsed).toBe(true);
    expect(planRow(row, from).collapsed).toBe(false);
  });

  it('never collapses a row with no switcher', () => {
    const none: ActionRow = { ...REPORTED, views: 0 };
    expect(collapseBelow(none)).toBe(0);
    expect(planRow(none, 100).collapsed).toBe(false);
    expect(planRow(none, 100, { atLeast: 0, collapse: true }).collapsed).toBe(false);
  });

  it('collapses where asked at any width, the start group at its narrowest', () => {
    expect(planRow(REPORTED, 784, { atLeast: 0, collapse: true }).collapsed).toBe(true);
    expect(planRow(ROW, 784, { atLeast: 5, collapse: true })).toEqual({
      visible: [FILTER],
      overflow: [ADD, ...buttons(4)],
      collapsed: true,
    });
    // A request to fold start controls alone collapses nothing.
    expect(planRow(ROW, 784, { atLeast: 3, collapse: false })).toEqual({
      ...planStartGroup(ROW, 784, 3),
      collapsed: false,
    });
  });
});

describe("the legend's chips: fit, scroll or fold", () => {
  // Anna, Ben and Leo as Chromium draws them, 5px apart: three complete chips need 197.34375px
  // of strip. The fades mask its ends and take none of it.
  const THREE = [68.140625, 60.140625, 59.0625];
  const MINIMUM = 68.140625 + 60.140625 + 59.0625 + 2 * 5;
  const measure = (fitRoomPx: number, neededPx = 900, firstChipsPx = THREE) => ({
    neededPx,
    fitRoomPx,
    firstChipsPx,
    chipGapPx: 5,
  });

  it('gives a strip the room chips that fit have, less its wider gaps and its end gutter', () => {
    // 16px either side where chips that fit stand 8px, and 4px kept for a focus ring.
    expect(stripRoom(500)).toBe(500 - 2 * 8 - 4);
    expect(fitRoomFromStrip(stripRoom(500))).toBe(500);
  });

  it('draws chips that fit as they are, to half a pixel', () => {
    expect(chipStripPlan(measure(400, 400.5))).toEqual({ mode: 'fit', shortPx: 0 });
    expect(chipStripPlan(measure(400, 400.6)).mode).not.toBe('fit');
  });

  it('scrolls while three complete chips fit the strip, and folds below', () => {
    const exact = fitRoomFromStrip(MINIMUM);
    expect(chipStripPlan(measure(exact))).toEqual({ mode: 'scroll', shortPx: 0 });
    expect(chipStripPlan(measure(exact - 0.25))).toEqual({ mode: 'fold', shortPx: 0.25 });
  });

  it('scrolls the chips of a card with people at tablet width, its fades charged nothing', () => {
    // Two cards' first three chips with their faces, as Chromium drew them beside a docked sidebar
    // on a 960px card, Only's control taking its room first: 247px for chips that fit, 227px of
    // strip, and three chips with their gaps in 205px and 214px. Charging both 16px fades too
    // asked for 237px and 246px, and neither card drew a chip.
    const row = { fitRoomPx: 247.015625, chipGapPx: 5 };
    const cafe = { ...row, neededPx: 417.421875, firstChipsPx: [72.015625, 62.140625, 61.0625] };
    const many = { ...row, neededPx: 884.203125, firstChipsPx: [72.015625, 70.140625, 62.140625] };
    expect(chipStripPlan(cafe)).toEqual({ mode: 'scroll', shortPx: 0 });
    expect(chipStripPlan(many)).toEqual({ mode: 'scroll', shortPx: 0 });
  });

  it('measures the first three chips, so long names fold where short ones scroll', () => {
    const room = fitRoomFromStrip(MINIMUM) + 10;
    expect(chipStripPlan(measure(room)).mode).toBe('scroll');
    expect(chipStripPlan(measure(room, 900, [160, 170, 150])).mode).toBe('fold');
    // Only the first three count: a long fourth changes nothing.
    expect(chipStripPlan(measure(room, 900, [...THREE, 400])).mode).toBe('scroll');
  });

  it('never scrolls fewer than three chips, nor chips it cannot measure', () => {
    for (const firstChipsPx of [THREE.slice(0, 2), [68, 0, 59], []]) {
      // Short by the chips' own width less the room, as a fold always was.
      expect(chipStripPlan(measure(300, 400, firstChipsPx))).toEqual({
        mode: 'fold',
        shortPx: 100,
      });
    }
  });

  it('reopens at whichever comes first, the chips all fitting or the strip', () => {
    // Folded 20px short of the strip and 600px short of every chip: the strip decides.
    const room = fitRoomFromStrip(MINIMUM) - 20;
    expect(chipStripPlan(measure(room))).toEqual({ mode: 'fold', shortPx: 20 });
    // Folded 5px short of every chip: nothing to scroll for, so they all fit first.
    expect(chipStripPlan(measure(300, 305, [200, 200, 200]))).toEqual({
      mode: 'fold',
      shortPx: 5,
    });
  });
});
