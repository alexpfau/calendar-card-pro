import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { preselectedCalendarId } from '../src/interaction/add-event';
import { laneAt } from '../src/rendering/activation';
import * as LaneRender from '../src/rendering/lanes';
import { cardStyles } from '../src/rendering/styles';
import { listLane } from '../src/todos/config';
import { todoStyles } from '../src/todos/styles';
import * as EventUtils from '../src/utils/events';
import * as GridUtils from '../src/utils/grid';
import * as Lanes from '../src/utils/lanes';

/**
 * Calendar lanes (backlog items 334 and 25): which lane an entry draws into, in what order, which
 * a layout draws, and how they reach the fit, the duplicates and a new event's calendar. Grid's
 * geometry is `grid-lanes.test.ts`; List's and Columns' markup is `list-column-lanes.test.ts`.
 */

const ANNA = 'calendar.anna';
const ANNA_WORK = 'calendar.anna_work';
const BEN = 'calendar.ben';

const entries = (...items: Array<string | Types.EntityConfig>) => Config.normalizeEntities(items);

describe('a lane', () => {
  it('is the entry’s calendar, or the lane its `lane` names, trimmed', () => {
    const [plain, named, blank] = entries(
      ANNA,
      { entity: ANNA_WORK, lane: '  Anna ' },
      { entity: BEN, lane: '   ' },
    );
    expect(Lanes.laneKey(plain)).toBe(ANNA);
    expect(Lanes.laneKey(named)).toBe('Anna');
    // Blank is no lane: normalization drops it, and the entry keeps its calendar's.
    expect(blank.lane).toBeUndefined();
    expect(Lanes.laneKey(blank)).toBe(BEN);
    expect(Lanes.laneKey(BEN)).toBe(BEN);
  });

  it('groups the calendars that share a `lane`, in the order the editor writes them', () => {
    // Written interleaved: the editor groups a calendar's entries whenever it edits the list, so
    // the lanes must come out in that grouped order already, or an unrelated edit moves them.
    const lanes = Lanes.buildLanes(
      entries(
        { entity: ANNA, lane: 'Anna', allowlist: 'work' },
        BEN,
        { entity: ANNA, lane: 'Kids', allowlist: 'school' },
        { entity: ANNA_WORK, lane: 'Anna' },
      ),
    );
    expect(lanes.map((lane) => [lane.key, lane.entityIds])).toEqual([
      ['Anna', [ANNA, ANNA_WORK]],
      ['Kids', [ANNA]],
      [BEN, [BEN]],
    ]);
    // The order the editor's regrouping writes leaves them where they were.
    const regrouped = Lanes.canonicalEntries(
      entries(
        { entity: ANNA, lane: 'Anna', allowlist: 'work' },
        BEN,
        { entity: ANNA, lane: 'Kids', allowlist: 'school' },
        { entity: ANNA_WORK, lane: 'Anna' },
      ),
    );
    expect(Lanes.buildLanes(regrouped).map((lane) => lane.key)).toEqual(['Anna', 'Kids', BEN]);
  });

  it('reads an event’s lane off the entry that admitted it', () => {
    const [entry] = entries({ entity: ANNA, lane: 'Anna' });
    expect(Lanes.eventLaneKey({ _entityId: ANNA, _matchedConfig: entry }, {})).toBe('Anna');
    expect(Lanes.eventLaneKey({ _entityId: BEN }, {})).toBe(BEN);
  });
});

describe('the lanes a layout draws', () => {
  it('are none unless the layout can draw them and `lanes` is on for it', () => {
    const keys = (config: Types.Config, view: Types.EffectiveView) =>
      Lanes.laneUniverse(ViewConfig.resolveEffectiveConfig(config, view), view).map(
        (lane) => lane.key,
      );
    const config = buildConfig({ entities: [ANNA, BEN] });
    for (const view of ViewConfig.VIEWS) expect(keys(config, view), view).toEqual([]);
    const on = buildConfig({ entities: [ANNA, BEN], lanes: true });
    for (const view of ['list', 'column', 'grid'] as const) {
      expect(keys(on, view), view).toEqual([ANNA, BEN]);
    }
    // A month's day has no room to divide, whatever the card or its block says.
    expect(keys(on, 'month')).toEqual([]);
    const monthBlock = buildConfig({
      entities: [ANNA, BEN],
      month: { lanes: true },
    } as Partial<Types.Config>);
    expect(keys(monthBlock, 'month')).toEqual([]);
  });

  it('are none in List or Columns in a browser without subgrids, which those lanes are drawn with', async () => {
    vi.resetModules();
    vi.stubGlobal('CSS', { supports: () => false });
    try {
      const Fresh = await import('../src/utils/lanes');
      expect(Fresh.lanesOn({ lanes: true }, 'list')).toBe(false);
      expect(Fresh.lanesOn({ lanes: true }, 'column')).toBe(false);
      // Grid's days need subgrids whatever `lanes` says, so its lanes are not the ones to drop.
      expect(Fresh.lanesOn({ lanes: true }, 'grid')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
    expect(Lanes.lanesOn({ lanes: true }, 'list')).toBe(true);
  });

  it('are each layout’s own: lanes in List, none in Columns, Grid’s own, Month untouched', () => {
    const keys = (config: Types.Config, view: Types.EffectiveView) =>
      Lanes.laneUniverse(ViewConfig.resolveEffectiveConfig(config, view), view).length;
    const mixed = buildConfig({
      entities: [ANNA, BEN],
      list: { lanes: true },
      column: { lanes: false },
      time_grid: { lanes: true },
    } as Partial<Types.Config>);
    expect(ViewConfig.VIEWS.map((view) => keys(mixed, view))).toEqual([2, 0, 2, 0]);
    // And the other way round: on for the card, off in one layout's block.
    const most = buildConfig({
      entities: [ANNA, BEN],
      lanes: true,
      list: { lanes: false },
    } as Partial<Types.Config>);
    expect(ViewConfig.VIEWS.map((view) => keys(most, view))).toEqual([0, 2, 2, 0]);
  });

  it('leave out in Grid a calendar that keeps only all-day events, which the band shows', () => {
    const config = buildConfig({
      lanes: true,
      entities: [ANNA, { entity: 'calendar.holidays', event_type: 'all_day' }, BEN],
    });
    expect(Lanes.laneUniverse(config, 'grid').map((lane) => lane.key)).toEqual([ANNA, BEN]);
    // Every entry keeps only all-day events: no lane at all, so the grid draws as without lanes.
    const allDay = buildConfig({ lanes: true, event_type: 'all_day', entities: [ANNA, BEN] });
    expect(Lanes.laneUniverse(allDay, 'grid')).toEqual([]);
    // List and Columns draw all-day events in their lanes, so such a calendar keeps its own.
    for (const view of ['list', 'column'] as const) {
      expect(Lanes.laneUniverse(config, view).map((lane) => lane.key)).toEqual([
        ANNA,
        'calendar.holidays',
        BEN,
      ]);
    }
  });

  it('drop a lane only once the calendar filter hides every calendar in it', () => {
    const universe = Lanes.buildLanes(
      entries({ entity: ANNA, lane: 'Anna' }, { entity: ANNA_WORK, lane: 'Anna' }, BEN),
    );
    expect(Lanes.shownLanes(universe, new Set([ANNA])).map((lane) => lane.key)).toEqual([
      'Anna',
      BEN,
    ]);
    expect(Lanes.shownLanes(universe, new Set([ANNA, ANNA_WORK])).map((lane) => lane.key)).toEqual([
      BEN,
    ]);
  });

  it('are scoped in the editor’s tables exactly where the card draws them', () => {
    expect([...Lanes.LANE_VIEWS].sort()).toEqual(['column', 'grid', 'list']);
    expect([...ViewConfig.VIEW_SCOPE.lanes].sort()).toEqual([...Lanes.LANE_VIEWS].sort());
    expect([...ViewConfig.ENTITY_VIEW_SCOPE.lane].sort()).toEqual([...Lanes.LANE_VIEWS].sort());
    // A width decides List's lanes and Grid's days; Columns' lanes are rows. Only List falls
    // back from its lanes.
    expect([...ViewConfig.VIEW_SCOPE.min_lane_width].sort()).toEqual(['grid', 'list']);
    expect([...ViewConfig.VIEW_SCOPE.lanes_fallback]).toEqual(['list']);
  });
});

describe('a lane of a list’s own (backlog item 494)', () => {
  const HOME = 'todo.household';
  const SHOP = 'todo.groceries';
  const CHORES = 'todo.chores';
  const keys = (lanes: ReadonlyArray<Lanes.Lane>) =>
    lanes.map((lane) => [lane.key, lane.entityIds, lane.lists]);

  it('is a name no calendar draws in, shared by the lists naming it, after the calendars’ lanes', () => {
    const calendars = entries({ entity: ANNA, lane: 'Parents' }, BEN);
    const lists = [
      { entity: HOME, lane: ' Household ' },
      SHOP,
      { entity: CHORES, lane: 'Household' },
      { entity: 'todo.garden', lane: 'Garden' },
    ];
    expect(keys(Lanes.listLanes(lists, calendars))).toEqual([
      ['Household', [], [HOME, CHORES]],
      ['Garden', [], ['todo.garden']],
    ]);
    const config = buildConfig({ lanes: true, entities: calendars, todo_lists: lists });
    expect(
      Lanes.laneUniverse(ViewConfig.resolveEffectiveConfig(config, 'list'), 'list').map(
        (lane) => lane.key,
      ),
    ).toEqual(['Parents', BEN, 'Household', 'Garden']);
  });

  it('is none where the name is a calendar’s lane or a calendar, or the list stays off the days', () => {
    const calendars = entries({ entity: ANNA, lane: 'Parents' }, BEN);
    expect(
      Lanes.listLanes(
        [
          { entity: HOME, lane: 'Parents' },
          { entity: SHOP, lane: BEN },
          { entity: CHORES, lane: ANNA },
          // A calendar's id the card does not hold names that calendar, never a lane of its own.
          { entity: 'todo.a', lane: 'calendar.nobody' },
          { entity: 'todo.b', lane: 'Garden', show_in_calendar: false },
          { entity: 'todo.c', lane: '   ' },
          { entity: 'todo.d', link_calendar: BEN },
          'not a list',
          { entity: HOME, lane: 'Second entry of a list, ignored' },
        ],
        calendars,
      ),
    ).toEqual([]);
    expect(Lanes.listLanes(undefined, calendars)).toEqual([]);
    expect(Lanes.listLanes('todo.x', calendars)).toEqual([]);
  });

  it('is dropped once the filter hides each of its lists', () => {
    const universe = [
      ...Lanes.buildLanes(entries(BEN)),
      ...Lanes.listLanes(
        [
          { entity: HOME, lane: 'Household' },
          { entity: CHORES, lane: 'Household' },
        ],
        entries(BEN),
      ),
    ];
    expect(Lanes.shownLanes(universe, new Set([HOME])).map((lane) => lane.key)).toEqual([
      BEN,
      'Household',
    ]);
    expect(Lanes.shownLanes(universe, new Set([HOME, CHORES])).map((lane) => lane.key)).toEqual([
      BEN,
    ]);
  });

  it('takes its room in the fit, as a calendar’s does', () => {
    const config = buildConfig({
      view: 'grid',
      entities: [ANNA, BEN],
      lanes: true,
      todo_lists: [{ entity: HOME, lane: 'Household' }],
    });
    expect(ViewConfig.laneFit(config, 'grid')).toEqual({ count: 3, width: 56 });
  });

  it('is the lane `todos.js` draws the list’s to-dos in, by the same rule', () => {
    // `todos.js` cannot import the card's rule, so it keeps its own (`listLane`): the two must
    // agree on every list that shows on calendar days, or a lane is drawn that nothing fills.
    const calendars = entries({ entity: ANNA, lane: 'Parents' }, BEN, { entity: ANNA_WORK });
    const names = ['Household', 'Parents', BEN, ANNA, ANNA_WORK, 'calendar.nobody', 'Garden'];
    const lists = names.map((lane, at) => ({ entity: `todo.list_${at}`, lane }));
    const own = new Map(
      Lanes.listLanes(lists, calendars).flatMap((lane) => lane.lists!.map((id) => [id, lane.key])),
    );
    const calendarLanes = new Set(Lanes.buildLanes(calendars).map((lane) => lane.key));
    for (const list of lists) {
      const drawn = listLane(list.lane, calendars);
      expect(own.get(list.entity), list.lane).toBe(
        drawn === undefined || calendarLanes.has(drawn) ? undefined : drawn,
      );
    }
    expect([...own.values()]).toEqual(['Household', 'Garden']);
  });

  it('is headed by its name, its first labeled list’s label and its first list’s color', () => {
    const [lane] = Lanes.listLanes(
      [
        { entity: SHOP, lane: 'Household' },
        { entity: HOME, lane: 'Household' },
      ],
      [],
    );
    const config = buildConfig({ entities: [] });
    // Before `todos.js` is here: its name, and its initial in a neutral ring.
    expect(LaneRender.laneHeads([lane], config, null)).toEqual([
      {
        key: 'Household',
        entityIds: [],
        name: 'Household',
        initials: 'H',
        labels: [],
        accent: 'var(--secondary-text-color)',
      },
    ]);
    const lists: LaneRender.LaneLists = new Map([
      [SHOP, { id: SHOP, name: 'Groceries', color: '#ff9800' }],
      [
        HOME,
        {
          id: HOME,
          name: 'Household',
          color: '#8d6e63',
          label: { members: { label: '🧹' }, entity: HOME },
        },
      ],
    ]);
    const [head] = LaneRender.laneHeads([lane], config, null, lists);
    expect(head.name).toBe('Household');
    expect(head.labels.map((label) => label.value)).toEqual(['🧹']);
    expect(head.accent).toBe('#ff9800');
  });
});

describe('the rule between two days beside lanes', () => {
  const rule = (day_separator_width: string | undefined, lanes: boolean) =>
    ViewConfig.daySeparatorRule({ day_separator_width, day_separator_color: 'red' }, lanes);

  it('is the quiet rule where the card sets none, beside lanes alone', () => {
    expect(Config.DEFAULT_CONFIG.day_separator_width).toBeUndefined();
    expect(rule(undefined, true)).toBe(ViewConfig.LANE_DAY_RULE);
    expect(rule(undefined, false)).toBeNull();
  });

  it('is the card’s own where it sets one, and none at zero in any unit', () => {
    for (const lanes of [true, false]) {
      expect(rule('2px', lanes)).toEqual({ width: '2px', color: 'red' });
      expect(rule('0.1em', lanes)).toEqual({ width: '0.1em', color: 'red' });
      for (const zero of ['0', '0px', '0em']) expect(rule(zero, lanes)).toBeNull();
    }
  });

  it('reads a blank value as unset, as the editor leaves one cleared', () => {
    const blank = { ...buildConfig({ lanes: true }), day_separator_width: null };
    Config.normalizeLengthOptions(blank as unknown as Types.Config);
    expect(blank.day_separator_width).toBeUndefined();
    expect(ViewConfig.daySeparatorRule(blank as unknown as Types.Config, true)).toBe(
      ViewConfig.LANE_DAY_RULE,
    );
  });
});

describe('fitting a grid that draws lanes', () => {
  const people = [ANNA, BEN, 'calendar.clara', 'calendar.david'];

  it('needs each lane’s width in every day, and nothing more without lanes', () => {
    // Three plain days at the default spacing, as the grid docs give it: 383px.
    const plain = buildConfig({ view: 'grid', days_to_show: 7, entities: people });
    expect(ViewConfig.computeColumnThresholdPxFor(plain, 3, 'grid')).toBe(383);
    // Four lanes of 56px make a day 224px, wider than its own 100px: seven days at 1,655px.
    const lanes = buildConfig({ view: 'grid', days_to_show: 7, entities: people, lanes: true });
    expect(ViewConfig.laneFit(lanes, 'grid')).toEqual({ count: 4, width: 56 });
    expect(ViewConfig.computeColumnThresholdPxFor(lanes, 7, 'grid')).toBe(1655);
    // A card opening on it pays half the hysteresis band on top, 16px, as every fit does.
    expect(ViewConfig.resolveColumnFit('grid', lanes, 1671, null)).toEqual({
      view: 'grid',
      columns: 7,
    });
    expect(ViewConfig.resolveColumnFit('grid', lanes, 1670, null).columns).toBe(6);
    // One already drawing seven keeps them down to the threshold less the half band.
    const seven = { view: 'grid' as const, columns: 7 };
    expect(ViewConfig.resolveColumnFit('grid', lanes, 1639, seven).columns).toBe(7);
  });

  it('never falls back to the list for its lanes: one day is drawn, and they scroll', () => {
    const eight = Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`);
    const card = (time_grid: Types.TimeGridOverrides = {}, days_to_show = 7) =>
      buildConfig({ view: 'grid', days_to_show, entities: eight, lanes: true, time_grid });
    const fit = (config: Types.Config, width: number, previous: ViewConfig.ColumnFit | null) =>
      ViewConfig.resolveColumnFit('grid', config, width, previous);
    const day = { view: 'grid', columns: 1 };
    const list = { view: 'list', columns: 0 };

    // Eight lanes of 56px make a day 448px, which this phone has no room for.
    expect(fit(card(), 366, null)).toEqual(day);
    expect(fit(card({}, 1), 366, null)).toEqual(day);
    // A card with no room for a day without lanes either still draws the list, by the same line
    // and the same band as a grid without lanes.
    const plain = ViewConfig.computeColumnThresholdPxFor(
      buildConfig({ view: 'grid', entities: eight }),
      1,
      'grid',
    );
    expect(fit(card(), plain + 16, null)).toEqual(day);
    expect(fit(card(), plain + 15, null)).toEqual(list);
    expect(fit(card(), plain - 16, day as ViewConfig.ColumnFit)).toEqual(day);
    expect(fit(card(), plain - 17, day as ViewConfig.ColumnFit)).toEqual(list);
    // An author's own fallback for days stays as it was.
    expect(fit(card({ min_days_to_show: 2 }), 366, null)).toEqual(list);
    expect(fit(card({ min_days_to_show: 2, min_days_fallback: 'cramp' }), 366, null)).toEqual({
      view: 'grid',
      columns: 2,
    });
    // Beside a sidebar such a day keeps no form of its own.
    expect(ViewConfig.columnFitCrams('grid', card(), 366, day as ViewConfig.ColumnFit)).toBe(true);
    expect(ViewConfig.columnFitCrams('grid', card(), 608, day as ViewConfig.ColumnFit)).toBe(false);
  });

  it('draws every lane of one day 64px wide or an author’s width, the last in view cut', () => {
    const card = (time_grid: Types.TimeGridOverrides = {}) =>
      buildConfig({ view: 'grid', entities: people, lanes: true, time_grid });
    const drawn = (width: number | null, lanes: number, config = card()) =>
      ViewConfig.dayLanesScrollPx(config, width, lanes);
    // The hour axis, the gutter and the card's padding leave a day the rest.
    const beside = ViewConfig.computeColumnThresholdPxFor(card(), 1, 'grid') - 4 * 56;

    expect(drawn(beside + 4 * 64, 4)).toBe(0);
    expect(drawn(beside + 4 * 64 - 1, 4)).toBeGreaterThan(4 * 64 - 1);
    expect(drawn(null, 4)).toBe(0);
    expect(drawn(beside + 40, 1)).toBe(0);
    for (const [room, lanes] of [
      [283, 5],
      [283, 8],
      [320, 15],
      [448, 8],
    ]) {
      const lane = drawn(beside + room, lanes) / lanes;
      expect(lane).toBeGreaterThanOrEqual(64);
      // Never a whole number of lanes, which would look like all of them.
      expect((room / lane) % 1).toBeCloseTo(0.4, 1);
    }
    // Two whole ones wherever there is room for two, however little of the third is left.
    for (const [room, wide] of [
      [360, 180],
      [417, 180],
      [431, 180],
    ]) {
      const lane = drawn(beside + room, 4, card({ min_lane_width: wide })) / 4;
      expect(lane).toBeGreaterThanOrEqual(wide);
      expect(Math.floor(room / lane + 0.01)).toBe(2);
    }
    // v7's 40px, which such a card has written for it, while they fit; once they scroll, 64px too.
    expect(drawn(beside + 160, 4, card({ min_lane_width: 40 }))).toBe(0);
    expect(drawn(beside + 159, 4, card({ min_lane_width: 40 }))).toBeGreaterThanOrEqual(4 * 64);
    expect(ViewConfig.dayLanesScrollPx(card({ min_lane_width: 40 }), beside + 160, 4, true)).toBe(
      drawn(beside + 160, 4),
    );
    expect(drawn(beside + 160, 4)).toBeGreaterThan(4 * 64 - 1);
    expect(drawn(beside + 150, 4, card({ min_lane_width: 30 }))).toBe(0);
    expect(drawn(beside + 390, 4, card({ min_lane_width: 100 }))).toBeGreaterThanOrEqual(400);

    expect(ViewConfig.dayHoldsLanes(card(), beside + 128)).toBe(true);
    expect(ViewConfig.dayHoldsLanes(card(), beside + 127)).toBe(false);
    expect(ViewConfig.dayHoldsLanes(card(), null)).toBe(true);
  });

  it('reads the grid’s own `lanes` and `min_lane_width` over the card’s', () => {
    const own = buildConfig({
      view: 'grid',
      entities: people,
      time_grid: { lanes: true, min_lane_width: 50 },
    });
    expect(ViewConfig.laneFit(own, 'grid')).toEqual({ count: 4, width: 50 });
    const off = buildConfig({
      view: 'grid',
      entities: people,
      lanes: true,
      time_grid: { lanes: false },
    });
    expect(ViewConfig.laneFit(off, 'grid')).toBeNull();
    // One lane of 56px is narrower than the day itself: the day's own width decides.
    const one = buildConfig({ view: 'grid', entities: [ANNA], lanes: true });
    expect(ViewConfig.computeColumnThresholdPxFor(one, 3, 'grid')).toBe(383);
  });

  it('counts the lanes of the entries it is handed, so a hidden one takes no room', () => {
    const config = buildConfig({ view: 'grid', entities: people, lanes: true });
    const shownToBen = { ...config, entities: config.entities.slice(0, 3) };
    expect(ViewConfig.laneFit(shownToBen, 'grid')).toEqual({ count: 3, width: 56 });
  });

  it('keeps Grid’s own 56px whatever the card says, which sizes List’s lanes', () => {
    const card = buildConfig({ view: 'grid', entities: people, lanes: true, min_lane_width: 60 });
    expect(ViewConfig.laneFit(card, 'grid')).toEqual({ count: 4, width: 56 });
    expect(ViewConfig.laneFit(card, 'list')).toEqual({ count: 4, width: 60 });
    expect(ViewConfig.laneFit(buildConfig({ entities: people, lanes: true }), 'list')).toEqual({
      count: 4,
      width: 112,
    });
  });

  it('takes a layout’s blank `min_lane_width`, as the editor leaves one cleared, as unset', () => {
    // Grid keeps its own 56px rather than List's 112px, and List takes the card's.
    for (const blank of [null, '']) {
      const card = buildConfig({
        view: 'grid',
        entities: people,
        lanes: true,
        min_lane_width: 120,
        time_grid: { min_lane_width: blank },
        list: { min_lane_width: blank },
      } as unknown as Partial<Types.Config>);
      expect(ViewConfig.laneFit(card, 'grid')).toEqual({ count: 4, width: 56 });
      expect(ViewConfig.resolveEffectiveConfig(card, 'grid').min_lane_width).toBe(56);
      expect(ViewConfig.laneFit(card, 'list')).toEqual({ count: 4, width: 120 });
    }
  });
});

describe('fitting a list that draws lanes', () => {
  const people = [ANNA, BEN, 'calendar.clara', 'calendar.david'];
  const lanes = buildConfig({ entities: people, lanes: true, days_to_show: 5 });

  it('needs the dates and each lane at its width, with the gaps between them', () => {
    // The card's 24px, the dates at 26px × 1.75 with 16px before them, 8px between them and the
    // line in the next 12px gap, four lanes of 112px and three more gaps.
    expect(ViewConfig.listLaneThresholdPx(lanes, { count: 4, width: 112 })).toBe(584);
    // A larger today widens the date column for every day, and so the threshold.
    const today = buildConfig({ entities: people, lanes: true, today_date_scale: 2 });
    expect(ViewConfig.listLaneThresholdPx(today, { count: 4, width: 112 })).toBe(629.5);
  });

  it('draws them side by side, else scrolling, with the hysteresis every fit has', () => {
    // A fresh card pays half the band to enter.
    expect(ViewConfig.resolveListLaneMode(lanes, 600, null)).toBe('matrix');
    expect(ViewConfig.resolveListLaneMode(lanes, 599, null)).toBe('scroll');
    // One drawing them side by side keeps them down to half the band below.
    expect(ViewConfig.resolveListLaneMode(lanes, 568, 'matrix')).toBe('matrix');
    expect(ViewConfig.resolveListLaneMode(lanes, 567, 'matrix')).toBe('scroll');
    // One scrolling regains them only at the entering width.
    expect(ViewConfig.resolveListLaneMode(lanes, 599, 'scroll')).toBe('scroll');
    expect(ViewConfig.resolveListLaneMode(lanes, 600, 'scroll')).toBe('matrix');
    // Before the first measurement, side by side, as a day-column view draws every day.
    expect(ViewConfig.resolveListLaneMode(lanes, null, null)).toBe('matrix');
  });

  it('reads the date column’s width the card measured in place of its estimate', () => {
    // A day number in `em` reads at the shipped 26px, 45.5px wide; the card measures what it drew.
    const em = buildConfig({ entities: people, lanes: true, day_font_size: '3em' });
    expect(ViewConfig.listLaneThresholdPx(em, { count: 4, width: 112 })).toBe(584);
    // The room beside the dates stands beside it as beside the estimate.
    expect(ViewConfig.listLaneThresholdPx(em, { count: 4, width: 112 }, 148)).toBe(686.5);
    // A measurement of the shipped size gives the estimate's own threshold.
    expect(ViewConfig.listLaneThresholdPx(lanes, { count: 4, width: 112 }, 45.5)).toBe(584);
    expect(ViewConfig.resolveListLaneMode(em, 640, null)).toBe('matrix');
    expect(ViewConfig.resolveListLaneMode(em, 640, null, 148)).toBe('scroll');
    // Nothing measured, as in a DOM that lays nothing out, leaves the estimate.
    expect(ViewConfig.resolveListLaneMode(em, 640, null, 0)).toBe('matrix');
  });

  it('gives way to the plain list under `lanes_fallback: list`, and to nothing without lanes', () => {
    const plain = buildConfig({
      entities: people,
      list: { lanes: true, lanes_fallback: 'list' },
    } as Partial<Types.Config>);
    expect(ViewConfig.resolveListLaneMode(plain, 390, null)).toBe('list');
    expect(ViewConfig.resolveListLaneMode(plain, 1280, null)).toBe('matrix');
    expect(ViewConfig.resolveListLaneMode(buildConfig({ entities: people }), 390, null)).toBeNull();
    // Columns' lanes off leaves List's on: each layout's own.
    const columnsOff = buildConfig({
      entities: people,
      lanes: true,
      column: { lanes: false },
    } as Partial<Types.Config>);
    expect(ViewConfig.resolveListLaneMode(columnsOff, 390, null)).toBe('scroll');
  });

  it('says how in the fit summary, for List and for a layout falling back to it', () => {
    expect(ViewConfig.fitAtWidth(lanes, 'list', 390)).toEqual({
      kind: 'days',
      days: 5,
      lanes: 'scroll',
    });
    expect(ViewConfig.fitAtWidth(lanes, 'list', 1280)).toEqual({
      kind: 'days',
      days: 5,
      lanes: 'matrix',
    });
    // Columns too narrow for two days falls back to the list, which scrolls its lanes there.
    expect(ViewConfig.fitAtWidth(lanes, 'column', 300)).toEqual({
      kind: 'list',
      days: 5,
      lanes: 'scroll',
    });
    expect(ViewConfig.fitAtWidth(buildConfig({ entities: people }), 'list', 390)).toEqual({
      kind: 'days',
      days: 3,
    });
  });
});

describe('fitting columns that draw lanes', () => {
  const people = [ANNA, BEN, 'calendar.clara'];

  it('reserves the track naming the lanes and its gutter, and nothing per lane', () => {
    const plain = buildConfig({ view: 'column', days_to_show: 7, entities: people });
    const lanes = buildConfig({ view: 'column', days_to_show: 7, entities: people, lanes: true });
    expect(ViewConfig.laneFit(lanes, 'column')).toEqual({ count: 3, width: 112 });
    // One or two days do without the track, the names standing over them.
    for (const [days, track] of [
      [1, 0],
      [2, 0],
      [3, 72 + 10],
      [7, 72 + 10],
    ]) {
      expect(
        ViewConfig.computeColumnThresholdPxFor(lanes, days, 'column') -
          ViewConfig.computeColumnThresholdPxFor(plain, days, 'column'),
      ).toBe(track);
    }
    // Three columns at the default 140px: 554px with the track, 472px without.
    expect(ViewConfig.computeColumnThresholdPxFor(plain, 3, 'column')).toBe(472);
    expect(ViewConfig.computeColumnThresholdPxFor(lanes, 3, 'column')).toBe(554);
  });
});

describe('adding in a lane', () => {
  it('starts in the lane’s first writable, shown calendar, else where any press would', () => {
    const writable = [ANNA, BEN, ANNA_WORK];
    expect(preselectedCalendarId(writable, new Set())).toBe(ANNA);
    expect(preselectedCalendarId(writable, new Set(), [BEN])).toBe(BEN);
    expect(preselectedCalendarId(writable, new Set([ANNA]), [ANNA, ANNA_WORK])).toBe(ANNA_WORK);
    // A lane holding no writable calendar starts the event as a press anywhere else does.
    expect(preselectedCalendarId(writable, new Set(), ['calendar.holidays'])).toBe(ANNA);
  });

  it('finds the lane under the pointer from the inline start, right to left too', () => {
    const rect = { left: 100, width: 300 };
    const lanes = [ANNA, BEN, 'calendar.clara'];
    expect(laneAt(rect, 101, lanes, false)).toBe(ANNA);
    expect(laneAt(rect, 250, lanes, false)).toBe(BEN);
    expect(laneAt(rect, 399, lanes, false)).toBe('calendar.clara');
    expect(laneAt(rect, 101, lanes, true)).toBe('calendar.clara');
    // Held to the area at its edges, as a drag that leaves it is.
    expect(laneAt(rect, 50, lanes, false)).toBe(ANNA);
    expect(laneAt(rect, 500, lanes, false)).toBe('calendar.clara');
    expect(laneAt(rect, 200, [], false)).toBeUndefined();
  });
});

describe('a lane’s slice of the day', () => {
  it('maps a whole day’s position into the slice, keeping the end of one at the start of the next', () => {
    expect(GridUtils.intoLane(0, 0, 4)).toBe(0);
    expect(GridUtils.intoLane(100, 0, 4)).toBe(25);
    expect(GridUtils.intoLane(50, 2, 4)).toBe(62.5);
    expect(GridUtils.intoLane(100, 1, 3)).toBe(GridUtils.intoLane(0, 2, 3));
  });

  it('never makes blocks touching in time in neighboring slices touch', () => {
    const band = GridUtils.resolveBand('07:00', '22:00');
    const blocks = [
      {
        startMin: 600,
        endMin: 660,
        x0Pct: GridUtils.intoLane(0, 0, 2),
        x1Pct: GridUtils.intoLane(100, 0, 2),
      },
      {
        startMin: 660,
        endMin: 720,
        x0Pct: GridUtils.intoLane(0, 1, 2),
        x1Pct: GridUtils.intoLane(100, 1, 2),
      },
    ];
    const edges = GridUtils.resolveBlockEdges(blocks, band, 60);
    expect(edges.map((edge) => [edge.touchedAbove, edge.touchedBelow])).toEqual([
      [false, false],
      [false, false],
    ]);
  });
});

describe('duplicates while a grid draws lanes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const at = (hour: number) => new Date(2026, 5, 17, hour).toISOString();
  const copy = (entry: Types.EntityConfig, summary: string, from: number, to: number) => ({
    summary,
    start: { dateTime: at(from) },
    end: { dateTime: at(to) },
    _entityId: entry.entity,
    _matchedConfig: entry,
  });
  const holiday = (entry: Types.EntityConfig) => ({
    summary: 'School Holiday',
    start: { date: '2026-06-17' },
    end: { date: '2026-06-18' },
    _entityId: entry.entity,
    _matchedConfig: entry,
  });

  function grouped(lanes: boolean): Types.CalendarEventData[] {
    const config = buildConfig({
      view: 'grid',
      days_to_show: 1,
      filter_duplicates: true,
      lanes,
      entities: [{ entity: ANNA, lane: 'Anna' }, { entity: ANNA_WORK, lane: 'Anna' }, BEN],
    });
    const [anna, annaWork, ben] = config.entities as Types.EntityConfig[];
    const events = [
      copy(anna, 'Dinner', 18, 19),
      copy(annaWork, 'Dinner', 18, 19),
      copy(ben, 'Dinner', 18, 19),
      holiday(anna),
      holiday(ben),
    ];
    const [day] = EventUtils.groupEventsByDay(events, config, false, 'en', 'grid');
    return day.events;
  }

  it('merge only within a lane, so a shared dinner is drawn in each lane holding it', () => {
    const drawn = grouped(true)
      .filter((event) => event.summary === 'Dinner')
      .map((event) => [Lanes.eventLaneKey(event, {}), event._mergedFrom?.map((m) => m.entityId)]);
    expect(drawn).toEqual([
      ['Anna', [ANNA, ANNA_WORK]],
      [BEN, undefined],
    ]);
  });

  it('merge what every lane shares, the all-day band, as they always have', () => {
    expect(grouped(true).filter((event) => event.summary === 'School Holiday')).toHaveLength(1);
  });

  it('merge across calendars as before while the grid draws no lanes', () => {
    const drawn = grouped(false).filter((event) => event.summary === 'Dinner');
    expect(drawn).toHaveLength(1);
    expect(drawn[0]._mergedFrom?.map((m) => m.entityId)).toEqual([ANNA, ANNA_WORK, BEN]);
  });
});

describe('the room a lane keeps for a to-do’s ring (backlog items 619 and 699)', () => {
  const todoDays = { dayLine: { list: true, column: true }, scale: 1 };
  const room = (extra: Record<string, unknown>, view: Types.EffectiveView = 'list') =>
    ViewConfig.laneStartRoomPx(
      { ...buildConfig({ lanes: true, entities: [ANNA, BEN] }), ...extra } as Types.Config,
      view,
    );

  it('adds 4px for the wash after accounting for the ring’s clearance', () => {
    // A ring is 1.15em of the event font, 16.1px at the default 14px, centered on the bar's axis,
    // so it reaches 7.05px past an untinted bar's edge on the day line: 8 - 7.05 = 0.95px short of
    // the line, 0.55px short of the 1.5px it keeps.
    expect(room({ _todoDays: todoDays })).toBeCloseTo(4.55, 10);
    expect(room({ _todoDays: todoDays, vertical_line_width: '4px' })).toBe(4);
    expect(room({ _todoDays: todoDays, event_font_size: '20px' })).toBeCloseTo(8, 10);
    // A tinted event holds its bar 4px in, so only the wash needs more room.
    expect(room({ _todoDays: todoDays, event_background_opacity: 15 })).toBe(4);
    // Without the line, the ring stands in the middle of a 26px check cell that starts 8px early.
    const noLine = { dayLine: { list: false, column: false }, scale: 1 };
    expect(room({ _todoDays: noLine })).toBe(4);
    expect(room({ _todoDays: noLine, event_font_size: '40px' }, 'column')).toBeCloseTo(15.5, 10);
    // A size the fits cannot read as pixels is read at the shipped one, as every fit does.
    expect(room({ _todoDays: todoDays, event_font_size: '1.1em' })).toBeCloseTo(4.55, 10);
    // A line wide enough to bring an event nearer than the wash's reach takes the rest, so the
    // wash keeps 4px from it (backlog item 864): 8 + 4 - (8 - (10 - 1) / 2).
    expect(
      room({ _todoDays: noLine, event_font_size: '12px', lane_separator_width: '10px' }),
    ).toBeCloseTo(8.5, 10);
    // A tinted List keeps the room it always had there: its washes are as they were.
    expect(
      room({
        _todoDays: noLine,
        event_font_size: '12px',
        lane_separator_width: '10px',
        event_background_opacity: 15,
      }),
    ).toBe(4);
    // Columns keeps the room it always had there, and so fits the days it always did: its wash
    // starts 8px before an event's edge, as before.
    const columns = { _todoDays: noLine, event_font_size: '12px', day_separator_width: '10px' };
    expect(room(columns, 'column')).toBe(4);
    const base = buildConfig({ lanes: true, entities: [ANNA, BEN], ...columns });
    const width = (days: number) =>
      ViewConfig.computeColumnThresholdPxFor({ ...base } as Types.Config, days, 'column') -
      ViewConfig.computeColumnThresholdPxFor(
        buildConfig({
          lanes: true,
          entities: [ANNA, BEN],
          event_font_size: '12px',
          day_separator_width: '10px',
        }),
        days,
        'column',
      );
    expect([1, 2, 3].map(width)).toEqual([4, 8, 12]);
  });

  it('grows with a wider line, a larger linked text_scale and a narrower gap, and shrinks with a wider one', () => {
    // A line wider than 1px takes half its excess from the ring's clearance.
    expect(room({ _todoDays: todoDays, lane_separator_width: '5px' })).toBeCloseTo(6.55, 10);
    // `calc()` of a pixel length reads as that length; another unit as the shipped 1px.
    expect(room({ _todoDays: todoDays, lane_separator_width: 'calc(9px)' })).toBeCloseTo(8.55, 10);
    expect(room({ _todoDays: todoDays, lane_separator_width: '0.5em' })).toBeCloseTo(4.55, 10);
    // The rail before the first lane stays 1px where the rule between lanes is none.
    expect(room({ _todoDays: todoDays, lane_separator_width: '0px' })).toBeCloseTo(4.55, 10);
    // Columns' widest rule: a day's, a week's or a month's.
    expect(room({ _todoDays: todoDays, day_separator_width: '5px' }, 'column')).toBeCloseTo(
      6.55,
      10,
    );
    expect(room({ _todoDays: todoDays, week_separator_width: '5px' }, 'column')).toBeCloseTo(
      6.55,
      10,
    );
    expect(room({ _todoDays: todoDays, month_separator_width: '5px' }, 'column')).toBeCloseTo(
      6.55,
      10,
    );
    // A ring drawn at 1.25 the size reaches 2.0125px further.
    expect(room({ _todoDays: { ...todoDays, scale: 1.25 } })).toBeCloseTo(4.55 + 2.0125, 10);
    expect(room({ _todoDays: { ...todoDays, scale: 1.25 } }, 'column')).toBeCloseTo(6.5625, 10);
    // Columns' gap is day_spacing: past 17px the events already stand further than the ring needs.
    expect(room({ _todoDays: todoDays, day_spacing: '24px' }, 'column')).toBe(4);
    expect(
      room({ _todoDays: todoDays, day_spacing: '24px', event_font_size: '40px' }, 'column'),
    ).toBeCloseTo(4 + 0.575 * 40 - 1 + 1.5 - 11.5, 10);
  });

  /** A length in the stylesheet's own arithmetic, with the given custom properties substituted. */
  const evaluate = (value: string, sizes: Record<string, string>) => {
    let text = value;
    for (const [name, size] of Object.entries(sizes)) {
      text = text.replace(new RegExp(`var\\(\\s*${name}\\s*(?:,[^)]+)?\\)`, 'g'), size);
    }
    const arithmetic = text
      .replace(/px/g, '')
      .replace(/calc\(/g, '(')
      .replace(/max\(/g, 'Math.max(')
      .replace(/min\(/g, 'Math.min(');
    // Nothing but numbers and arithmetic is left to run.
    expect(arithmetic.replace(/Math\.m(ax|in)/g, '')).toMatch(/^[\d\s.+\-*/(),]+$/);
    return Function(`return ${arithmetic}`)() as number;
  };

  it('is none where no to-do stands in a lane: a card that never stamps it, and Grid and Month', () => {
    expect(room({})).toBe(0);
    expect(room({ _todoDays: todoDays }, 'grid')).toBe(0);
    expect(room({ _todoDays: todoDays }, 'month')).toBe(0);
  });

  it('widens a list’s narrowest lane by it, and a Columns day only where Columns draws lanes', () => {
    const lanes = buildConfig({ lanes: true, entities: [ANNA, BEN] });
    const stamped = { ...lanes, _todoDays: todoDays } as Types.Config;
    expect(ViewConfig.laneFit(lanes, 'list')).toEqual({ count: 2, width: 112 });
    expect(ViewConfig.laneFit(stamped, 'list')!.width).toBeCloseTo(116.55, 10);
    expect(
      ViewConfig.listLaneThresholdPx(stamped, ViewConfig.laneFit(stamped, 'list')!, 40) -
        ViewConfig.listLaneThresholdPx(lanes, ViewConfig.laneFit(lanes, 'list')!, 40),
    ).toBeCloseTo(2 * 4.55, 10);
    // Grid's slices take no room: its lanes are labeled blocks, with no line or ring beside them.
    expect(ViewConfig.laneFit(stamped, 'grid')).toEqual(ViewConfig.laneFit(lanes, 'grid'));
    const columns = (config: Types.Config) =>
      ViewConfig.computeColumnThresholdPxFor(config, 3, 'column');
    expect(columns(stamped) - columns(lanes)).toBeCloseTo(3 * 4.55, 10);
    const plain = buildConfig({ entities: [ANNA, BEN] });
    expect(columns({ ...plain, _todoDays: todoDays } as Types.Config)).toBe(columns(plain));
  });

  /** The room's declaration for a layout, with and without the day line. */
  const sheetRoom = (list: boolean, dayLine: boolean, tinted = false) => {
    const layout = list ? '.lane-matrix' : '.column-grid.with-lanes';
    const selector = `.todo-days${dayLine ? '.day-line' : ''} ${layout}`;
    const sheet = declarations(todoStyles(css).cssText);
    const ring = sheet.find(
      (decl) =>
        decl.property === '--calendar-card-todo-lane-start-room' &&
        decl.selectors.includes(selector),
    )!.value;
    const of = (property: string, at: string) =>
      sheet.find((decl) => decl.property === property && decl.selectors.includes(at))!.value;
    // An untinted List's room keeps its wash 4px from the line too (backlog item 864).
    const room =
      list && !tinted ? '.todo-days:not(.events-tinted) .lane-matrix' : `.todo-days ${layout}`;
    return of('--calendar-card-lane-start-room', room)
      .replace('var(--calendar-card-todo-lane-start-room)', ring)
      .replace('var(--calendar-card-wash-reach)', () =>
        of('--todo-day-ring-reach', '.todo-days').replace('var(--todo-day-ring-need)', () =>
          of('--todo-day-ring-need', '.todo-days').replace(
            /var\(\s*--todo-day-ring-offset\s*\)/,
            () => of('--todo-day-ring-offset', `.todo-days${dayLine ? '.day-line' : ''}`),
          ),
        ),
      )
      .replace('var(--todo-day-lane-away)', () =>
        of('--todo-day-lane-away', `.todo-days ${layout}`),
      );
  };

  /** Every custom property the room's declaration reads, for one combination of settings. */
  const properties = (setting: {
    event: string;
    bar: string;
    tint: number;
    rule: string;
    gap: string;
    scale: number;
  }) => ({
    '--todo-day-event-size': setting.event,
    '--todo-day-ring-scale': String(setting.scale),
    '--calendar-card-line-width-vertical': setting.bar,
    '--calendar-card-event-accent-bar-inset': setting.tint ? '4px' : '0px',
    '--calendar-card-lane-separator-width': setting.rule,
    // The rail is 1px wide where the rules are none.
    '--todo-day-rule-width': `max(1px, ${setting.rule})`,
    '--calendar-card-lane-gap': setting.gap,
    '--calendar-card-column-gap': setting.gap,
  });

  const SETTINGS = [
    { event: '14px', bar: '2px', tint: 0, rule: '1px', gap: '12px', scale: 1 },
    { event: '14px', bar: '4px', tint: 0, rule: '1px', gap: '12px', scale: 1 },
    { event: '14px', bar: '3px', tint: 15, rule: '1px', gap: '12px', scale: 1 },
    { event: '20px', bar: '4px', tint: 0, rule: '1px', gap: '12px', scale: 1 },
    { event: '14px', bar: '2px', tint: 0, rule: '5px', gap: '12px', scale: 1 },
    { event: '16px', bar: '2px', tint: 15, rule: '9px', gap: '12px', scale: 1 },
    { event: '14px', bar: '2px', tint: 0, rule: '1px', gap: '12px', scale: 1.25 },
    { event: '14px', bar: '2px', tint: 15, rule: '5px', gap: '12px', scale: 1.5 },
    { event: '18px', bar: '2px', tint: 0, rule: '1px', gap: '24px', scale: 1 },
    { event: '14px', bar: '2px', tint: 0, rule: '3px', gap: '10px', scale: 1.25 },
    { event: '14px', bar: '2px', tint: 0, rule: '0px', gap: '12px', scale: 1 },
    { event: '12px', bar: '2px', tint: 0, rule: '10px', gap: '12px', scale: 1 },
    { event: '28px', bar: '2px', tint: 0, rule: '1px', gap: '12px', scale: 1 },
    { event: '12px', bar: '2px', tint: 15, rule: '7px', gap: '8px', scale: 1 },
  ] as const;

  it('is the room the to-do stylesheet sets, read off the same sizes', () => {
    // Two derivations: the stylesheet's own formula, evaluated here at given sizes, and the fits'
    // pixels. A change to either alone fails.
    for (const setting of SETTINGS) {
      const sizes = properties(setting);
      const extra = {
        event_font_size: setting.event,
        vertical_line_width: setting.bar,
        event_background_opacity: setting.tint,
        lane_separator_width: setting.rule,
        day_separator_width: setting.rule,
        day_spacing: setting.gap,
      };
      for (const dayLine of [true, false]) {
        const days = { dayLine: { list: dayLine, column: dayLine }, scale: setting.scale };
        // Columns' gap is day_spacing and List's is the lanes' fixed 12px.
        const listSizes = { ...sizes, '--calendar-card-lane-gap': '12px' };
        expect(
          evaluate(sheetRoom(true, dayLine, setting.tint > 0), listSizes),
          JSON.stringify(setting),
        ).toBeCloseTo(room({ ...extra, _todoDays: days }), 10);
        expect(evaluate(sheetRoom(false, dayLine), sizes), JSON.stringify(setting)).toBeCloseTo(
          room({ ...extra, _todoDays: days }, 'column'),
          10,
        );
      }
    }
  });

  it('keeps the original ring clearance plus 4px for the wash, and the wash 4px from the line', () => {
    // The padding the card's own sheet gives a lane's cell in List, and a day's in Columns, with
    // the room the to-do sheet sets substituted. A line stands in the middle of the gap, so an
    // event is `padding + (gap - rule) / 2` from its edge on either side.
    const layout = declarations(cardStyles.cssText);
    const padding = (selector: string) => {
      const value = layout.find(
        (decl) =>
          decl.property === 'padding-inline' &&
          decl.selectors.some((entry) => entry.startsWith(selector)) &&
          decl.value.includes('--calendar-card-lane-start-room'),
      )!.value;
      // Two top-level lengths: the start's and the end's.
      const parts: string[] = [];
      let depth = 0;
      let from = 0;
      for (let i = 0; i < value.length; i++) {
        if (value[i] === '(') depth++;
        else if (value[i] === ')') depth--;
        else if (value[i] === ' ' && depth === 0) {
          parts.push(value.slice(from, i));
          from = i + 1;
        }
      }
      parts.push(value.slice(from));
      return parts;
    };
    const layouts = [
      { list: true, selector: '.lane-matrix > .lane-day > .lane-cell' },
      { list: false, selector: '.column-grid.with-lanes > .day-column > .column-lanes' },
    ];
    for (const { list, selector } of layouts) {
      const [start, end] = padding(selector);
      for (const setting of SETTINGS) {
        for (const dayLine of [true, false]) {
          // List's lane gap is fixed at 12px; Columns' is day_spacing.
          const gap = list ? '12px' : setting.gap;
          const sizes = { ...properties(setting), '--calendar-card-lane-gap': gap };
          const label = `${list ? 'List' : 'Columns'} ${JSON.stringify(setting)} line ${dayLine}`;
          const room = evaluate(sheetRoom(list, dayLine, setting.tint > 0), sizes);
          const vars = {
            ...sizes,
            '--calendar-card-lane-start-room': `${room}px`,
            '--calendar-card-column-gap': gap,
          };
          // The rail before the first lane is 1px wide where the rule between lanes is none.
          const half = (parseFloat(gap) - Math.max(1, parseFloat(setting.rule))) / 2;
          const before = evaluate(start, vars) + half;
          const after = evaluate(end, vars) + half;
          // The ring reaches past the event's start edge by half its size, less the bar's own half
          // and its inset (without the day line, less the 5px its check cell's middle stands past
          // the bar), and stands that far nearer the line.
          const ring = 0.575 * parseFloat(setting.event) * setting.scale;
          const reach = dayLine
            ? ring - (setting.tint ? 4 : 0) - parseFloat(setting.bar) / 2
            : ring - 5;
          const clearance = before - Math.max(0, reach);
          expect(clearance, label).toBeGreaterThanOrEqual(5.5 - 1e-9);
          expect(before - after, label).toBeCloseTo(room, 10);
          // The wash starts 8px before an event's edge, or where a larger ring needs it, the ring
          // never starting before its row, 13px before its center (backlog item 864).
          const center = dayLine ? (setting.tint ? 4 : 0) + parseFloat(setting.bar) / 2 : 5;
          const wash = Math.max(8, Math.min(ring, 13) - center + 1);
          // An untinted List's alone; Columns' fit, and a tinted List's, stay as they were.
          const washed = list && !setting.tint;
          if (washed) expect(before - wash, label).toBeGreaterThanOrEqual(4 - 1e-9);
          // Past 4px, the room is what the ring, or there the wash, needs, and no more.
          if (room > 4) {
            const needs = washed ? Math.min(clearance - 5.5, before - wash - 4) : clearance - 5.5;
            expect(needs, label).toBeCloseTo(0, 10);
          }
          // Where the default ring needs no more than a pixel, that is all it adds to the gutter.
          if (setting.rule === '1px' && setting.scale === 1 && reach <= 8.5)
            expect(before - after, label).toBeLessThanOrEqual(5);
        }
      }
    }
  });
});
