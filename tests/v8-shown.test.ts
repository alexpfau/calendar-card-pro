/**
 * What a device's picks make of a configuration (`src/config/v8/shown.ts`), over the table of modes
 * (`src/config/v8/modes.ts`): the views' blocks, the most days drawn, and what is loaded so a pick
 * fetches nothing. On the mounted card: `tests/mode-menu.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { LAYOUT_NAMES, modesOf } from '../src/config/v8/layouts';
import { upgrade } from '../src/config/v8/migrate';
import {
  LAYOUT_OF,
  MODES,
  type ModeRow,
  PICKABLE,
  choiceRow,
  modeRow,
  offeredModes,
  openingMode,
} from '../src/config/v8/modes';
import { toRuntime } from '../src/config/v8/runtime';
import { type Picks, modeIn, readPicks, shownConfig } from '../src/config/v8/shown';
import * as ViewConfig from '../src/config/view';
import en from '../src/translations/languages/en.json';

type Raw = Record<string, unknown>;

function shown(raw: Raw, picks: Picks = {}, more: { starts?: Raw[]; narrowMonth?: boolean } = {}) {
  const config = upgrade({
    entities: ['calendar.anna'],
    toolbar: { show: true },
    ...raw,
  } as never).config as Raw;
  const card = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Raw,
    toRuntime(config) as Raw,
  ) as unknown as Types.Config;
  return { card, result: shownConfig({ card, config, picks, ...more }) };
}
const daysIn = (config: Types.Config, view: Types.EffectiveView) =>
  ViewConfig.resolveViewOption(config, 'days_to_show', view);

describe('the table of modes', () => {
  it('holds what viewers can pick today', () => {
    const table = Object.entries(MODES as Record<string, ModeRow>).map(([mode, row]) => [
      mode,
      row.layout,
      en[row.name as keyof typeof en],
      en[row.line as keyof typeof en],
      row.count && [row.count.least, row.count.most],
    ]);
    expect(table).toEqual([
      ['list', 'agenda', 'List', 'Events in order', undefined],
      ['day_cards', 'agenda', 'Day Cards', 'A column per day', [1, undefined]],
      ['summary', 'agenda', 'Summary', 'Each day in short lines', undefined],
      ['day', 'time_grid', 'Day', 'One day, hour by hour', undefined],
      ['days', 'time_grid', 'Several Days', 'Days side by side', [2, undefined]],
      ['full_month', 'month', 'Full Month', 'The whole month', undefined],
      ['weeks', 'month', 'Weeks', 'The coming weeks', [1, 6]],
      ['day_list', 'month', 'Day List', 'A small month and its days', undefined],
      ['planner', 'year', 'Planner', 'A row per month', undefined],
      ['month_columns', 'year', 'Month Columns', 'Months side by side', [1, 12]],
      ['dates', 'year', 'Dates', 'A list of dates', undefined],
    ]);
  });

  it('gives every mode a pictogram of its own', () => {
    const rows = [...Object.values(MODES as Record<string, ModeRow>), choiceRow('list_columns')];
    const drawn = rows.flatMap((row) =>
      [row.pictogram, row.lanes].flatMap((one) => (one ? [JSON.stringify(one)] : [])),
    );
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('lists them in the one order there is, List in Columns under List', () => {
    expect(Object.keys(MODES)).toEqual(PICKABLE);
    expect(PICKABLE).toEqual(LAYOUT_NAMES.flatMap(modesOf));
    const { name, line, layout } = choiceRow('list_columns');
    expect([layout, en[name as keyof typeof en], en[line as keyof typeof en]]).toEqual([
      'agenda',
      'List in Columns',
      'Runs on, column by column',
    ]);
  });

  it('offers what the author leaves', () => {
    expect(offeredModes({}, 'month')).toEqual(['full_month', 'weeks', 'day_list']);
    expect(offeredModes({ month: { mode: 'weeks', modes: ['weeks'] } }, 'month')).toEqual([
      'weeks',
    ]);
    expect(offeredModes({}, 'agenda')).toEqual(['list', 'day_cards', 'summary']);
    // A narrow card draws a year as Dates by itself; anywhere else its author has to name them.
    const inYear = (year: Record<string, unknown>) => offeredModes({ year }, 'year');
    const wide = ['planner', 'month_columns'];
    expect([inYear({}), inYear({ mode: 'month_columns' })]).toEqual([wide, wide]);
    expect(inYear({ mode: 'dates' })).toEqual([...wide, 'dates']);
    expect(inYear({ modes: ['dates', 'planner'] })).toEqual(['planner', 'dates']);
    expect(inYear({ mode: 'dates', modes: ['dates'] })).toEqual(['dates']);
    expect(offeredModes({ time_grid: { modes: ['day'] } }, 'time_grid')).toContain('day');
  });

  it('opens a layout in the mode its author names', () => {
    expect(openingMode({ agenda: { mode: 'summary' } }, 'agenda')).toBe('summary');
    expect(openingMode({ month: { mode: 'day_list' } }, 'month')).toBe('day_list');
    const columns = { mode: 'month_columns', modes: ['month_columns'] };
    expect(openingMode({ year: columns }, 'year')).toBe('month_columns');
    expect(openingMode({ year: { mode: 'dates' } }, 'year')).toBe('dates');
    expect(LAYOUT_OF.column).toEqual({ layout: 'agenda', mode: 'day_cards' });
  });
});

describe('a card with picks', () => {
  it('is the author’s own object where nobody can pick anything', () => {
    const { card, result } = shown({ toolbar: { show: false } }, { modes: { time_grid: 'day' } });
    expect(result).toBe(card);
  });

  it('draws one of several days on Day, and pages by it', () => {
    const { result } = shown({ view: 'grid', days_to_show: 5 }, { modes: { time_grid: 'day' } });
    expect(daysIn(result, 'grid')).toBe(5);
    expect(result._shown!.atMost).toEqual({ grid: 1 });
  });

  it('caps fewer days than the author’s, and makes more of them longer', () => {
    const fewer = shown({ view: 'grid', days_to_show: 5 }, { counts: { days: 3 } }).result;
    expect([daysIn(fewer, 'grid'), fewer._shown!.atMost]).toEqual([5, { grid: 3 }]);
    const more = shown({ view: 'grid', days_to_show: 5 }, { counts: { days: 9 } }).result;
    expect([daysIn(more, 'grid'), more._shown!.atMost]).toEqual([9, { grid: 9 }]);
    expect(daysIn(more, 'column')).toBe(5);
    expect(ViewConfig.loadedDaysToShow(more)).toBe(9);
  });

  it('sets lanes over a mode’s own line', () => {
    const raw = {
      config_version: 8,
      view: 'time_grid',
      time_grid: { days: { lanes: true }, day: { lanes: true } },
    };
    const lanes = (picks: Picks) =>
      ViewConfig.resolveViewOption(shown(raw, picks).result, 'lanes', 'grid');
    const day = { modes: { time_grid: 'day' } } as const;
    expect([lanes({}), lanes({ lanes: { days: false } })]).toEqual([true, false]);
    expect(lanes({ ...day, lanes: { days: false } })).toBe(true);
    expect(lanes({ ...day, lanes: { day: false } })).toBe(false);
  });

  it('keeps the weeks of a card set to them while Month is narrow', () => {
    const raw = { view: 'month', month: { start: 'week', weeks: 2 } };
    const picks: Picks = { modes: { month: 'full_month' }, counts: { weeks: 4 } };
    const start = (narrowMonth: boolean) => {
      const { result } = shown(raw, picks, { narrowMonth });
      return [ViewConfig.resolveMonthOption(result, 'start'), ViewConfig.monthWeekRows(result)];
    };
    expect(start(true)).toEqual(['week', 4]);
    expect(start(false)[0]).toBe('month');
  });

  it('draws the List or its Summary as picked, and leaves the author’s beside Day Cards', () => {
    const lines = (agenda: Raw, mode?: 'list' | 'summary' | 'day_cards') => {
      const { card, result } = shown({ agenda }, mode ? { modes: { agenda: mode } } : {});
      const blocks = [result.column, card.column];
      expect(blocks[0]).toEqual(blocks[1]);
      return ViewConfig.summaryLines(result);
    };
    const three = { summary: { lines: 3 } };
    expect(lines(three)).toBeUndefined();
    expect(lines(three, 'summary')).toBe(3);
    expect(lines(three, 'day_cards')).toBeUndefined();
    expect(lines({ ...three, mode: 'summary' })).toBe(3);
    expect(lines({ ...three, mode: 'summary' }, 'list')).toBeUndefined();
    expect(lines({ ...three, mode: 'summary' }, 'day_cards')).toBe(3);
  });

  it('loads as far as the longer of the List and its Summary, whichever is drawn', () => {
    const days = (agenda: Raw, picks: Picks = {}) => {
      const { result } = shown({ days_to_show: 5, agenda }, picks);
      return [daysIn(result, 'list'), ViewConfig.loadedDaysToShow(result)];
    };
    const longer = { summary: { days_to_show: 14 } };
    expect(days(longer)).toEqual([5, 14]);
    expect(days(longer, { modes: { agenda: 'summary' } })).toEqual([14, 14]);
    expect(days({ list: { days_to_show: 9 }, mode: 'summary' })).toEqual([5, 9]);
    // Nobody can pick it there.
    expect(days({ ...longer, modes: ['list'] })).toEqual([5, 5]);
  });

  it('loads for every mode it offers from the start', () => {
    const raw = { view: 'list', days_to_show: 2, column: { days_to_show: 9 } };
    const only = { toolbar: { show: true, view_switcher: false, mode_button: true } };
    expect(ViewConfig.loadedDaysToShow(shown({ ...raw, ...only }).result)).toBe(9);
    // Without the button the card stays in the mode it opens in.
    const alone = { toolbar: { show: true, view_switcher: false } };
    expect(ViewConfig.loadedDaysToShow(shown({ ...raw, ...alone }).result)).toBe(2);
    const bare = shown({ ...raw, toolbar: { show: false } });
    expect(ViewConfig.loadedDaysToShow(bare.result)).toBe(2);
  });
});

describe('stored picks', () => {
  it('keep only what names a mode and a number it takes', () => {
    expect(
      readPicks({
        modes: { agenda: 'day_cards', time_grid: 'weeks', month: 'planner', year: 'planner' },
        counts: { days: 31, day_cards: 32, weeks: 7, list: 2 },
        lanes: { days: false, list: 'on', month: true },
      }),
    ).toEqual({
      modes: { agenda: 'day_cards', year: 'planner' },
      counts: { days: 31 },
      lanes: { days: false },
    });
    for (const junk of [undefined, null, 'day', [], {}, { modes: [] }, { counts: { days: '3' } }]) {
      expect(readPicks(junk)).toBeUndefined();
    }
    expect(modeRow('weeks').count!.most).toBe(6);
  });

  it('give way where the author no longer offers the mode', () => {
    const picks: Picks = { modes: { agenda: 'day_cards' } };
    expect(modeIn({}, 'agenda', picks)).toBe('day_cards');
    expect(modeIn({ agenda: { modes: ['list'] } }, 'agenda', picks)).toBe('list');
  });
});

describe('who has a lane of their own', () => {
  const lanes = (others: string[], picks: Picks = {}, show = true) => {
    const { card } = shown({ toolbar: { show } });
    const profiles = { profiles: [], lists: {}, firstSource: {}, others };
    const result = shownConfig({
      card: { ...card, _profiles: profiles } as Types.Config,
      config: { config_version: 8, toolbar: { show } },
      picks,
    });
    return result._shown?.lanesShown;
  };

  it('is the author’s start but for what this device chose', () => {
    expect(lanes([])).toBeUndefined();
    expect(lanes(['bins'])).toEqual({ without: ['bins'], others: true });
    expect(lanes(['bins'], { who: { own: { bins: true } } })).toBeUndefined();
    const own = { bins: true, mia: false, anna: false };
    expect(lanes(['bins', 'post'], { who: { own, others: false } })).toEqual({
      without: ['anna', 'mia', 'post'],
      others: false,
    });
  });

  it('is the author’s on a card without the menu, whatever was chosen before', () => {
    expect(lanes(['bins'], { who: { own: { mia: false }, others: false } }, false)).toEqual({
      without: ['bins'],
      others: true,
    });
  });

  it('is read from a store as it can be', () => {
    expect(readPicks({ who: { own: { anna: false, ben: 'no' }, others: 'x' } })).toEqual({
      who: { own: { anna: false } },
    });
    expect(readPicks({ who: { own: [], others: true } })).toBeUndefined();
  });
});
