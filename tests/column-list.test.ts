import { describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { migrate } from '../src/config/v8/migrate';
import { composeFullSize } from '../src/config/v8/overlay';
import { layoutModes, narrowStart, nearest } from '../src/config/v8/resolve';
import { toRuntime, viewBlock } from '../src/config/v8/runtime';
import { readPicks } from '../src/config/v8/shown';
import * as ViewConfig from '../src/config/view';

type Raw = Record<string, unknown>;
const V8 = { config_version: 8 };
const read = (card: Raw) => migrate({ ...V8, ...card }) as Raw;
const agenda = (card: Raw) => read(card).agenda;
const runtime = (card: Raw) => toRuntime(read(card)) as unknown as Types.Config;
const PLACE = { layout: 'agenda', mode: 'column_list' } as const;
/** The gray name of a month and the hairline beside it. */
const QUIET = {
  quiet_months: true,
  ...ViewConfig.QUIET_MONTH_RULE,
  month_separator_label_color: ViewConfig.QUIET_MONTH_NAME,
};

describe('Column List', () => {
  it('is List’s view, marked in its block', () => {
    const card = runtime({ agenda: { mode: 'column_list', column_list: { scroll: 'off' } } });
    expect([card.view, card.list]).toEqual([
      undefined,
      { mode: 'column_list', scroll: 'off', lanes: false, ...QUIET },
    ]);
    expect(ViewConfig.isColumnList(card)).toBe(true);
    for (const mode of ['list', 'summary']) {
      expect(ViewConfig.isColumnList(runtime({ agenda: { mode } }))).toBe(false);
    }
  });

  it('takes List’s own lines before all of Agenda’s, and none of its lanes', () => {
    const card = {
      event_gap: '1px',
      day_spacing: '1px',
      agenda: {
        event_gap: '2px',
        weather: { position: 'date' },
        list: { event_gap: '3px', title_max_lines: 2, lanes: true, weather: { position: 'event' } },
        column_list: { title_max_lines: 1 },
      },
    };
    const at = (key: string) => nearest(card, PLACE, key);
    expect(at('title_max_lines')).toEqual({ value: 1, from: 'mode' });
    expect(at('event_gap')).toEqual({ value: '3px', from: 'like' });
    expect(at('weather')).toEqual({ value: { position: 'event' }, from: 'like' });
    expect(at('day_spacing')).toEqual({ value: '1px', from: 'card' });
    expect(at('lanes')).toBeUndefined();
    expect(viewBlock(card, 'list', PLACE)).toMatchObject({ event_gap: '3px', lanes: false });
    // List and Summary take nothing of its.
    const theirs = (mode: 'list' | 'summary') =>
      nearest(
        { agenda: { column_list: { event_gap: '9px' } } },
        { layout: 'agenda', mode },
        'event_gap',
      );
    expect([theirs('list'), theirs('summary')]).toEqual([undefined, undefined]);
  });

  it('has a width in any length, and its own where none is one', () => {
    const width = (column_width: unknown) =>
      ViewConfig.columnListWidth(
        runtime({ agenda: { mode: 'column_list', column_list: { column_width } } }),
      );
    expect([width('20em'), width('300px'), width(300), width('300')]).toEqual([
      '20em',
      '300px',
      '300px',
      '300px',
    ]);
    for (const none of [undefined, null, 'auto', '50%', -3, {}]) {
      expect([none, width(none)]).toEqual([none, ViewConfig.COLUMN_LIST_WIDTH]);
    }
  });
});

describe('a card from before Column List was a mode', () => {
  it.each([
    [{ list: { columns: 'auto' } }, { mode: 'column_list' }],
    [
      { mode: 'list', list: { columns: 3, scroll: 'off', event_gap: '1px' } },
      { mode: 'column_list', list: { scroll: 'off', event_gap: '1px' } },
    ],
    // Picked in the menu, it was a row under List's.
    [
      { mode: 'day_cards', modes: ['day_cards', 'list'], list: { columns: '2' } },
      { mode: 'day_cards', modes: ['list', 'column_list', 'day_cards'] },
    ],
    // Lanes stood before the columns.
    [{ list: { columns: 2, lanes: true } }, { list: { lanes: true } }],
    [{ list: { columns: 1 } }, { modes: ['list', 'day_cards', 'summary'] }],
    [{ modes: ['list', 'summary'], list: { columns: 1 } }, { modes: ['list', 'summary'] }],
    [{ list: { columns: 'many' } }, {}],
    [
      { card_height: '600px', list: { columns: 'auto', narrow_card_height: 'auto' } },
      {
        mode: 'column_list',
        card_height: '600px',
        list: { card_height: 'auto' },
        column_list: { card_height: '600px' },
      },
    ],
    // One written for one column alone left the columns the height they have by themselves.
    [
      { list: { columns: 2, narrow_card_height: '210px' } },
      {
        mode: 'column_list',
        list: { card_height: '210px' },
        column_list: { card_height: 'auto' },
      },
    ],
    [{ list: { narrow_card_height: '210px' } }, {}],
    // What it opened in is the first of its modes where the one named isn't among them.
    [
      { mode: 'summary', modes: ['list', 'day_cards'], list: { columns: 2 } },
      { mode: 'column_list', modes: ['list', 'column_list', 'day_cards'] },
    ],
  ])('%j is read as %j', (was, now) => expect(agenda({ agenda: was })).toEqual(now));

  it('is the same object where it holds none of them, or was read once', () => {
    const card = { ...V8, agenda: { mode: 'column_list', list: { event_gap: '1px' } } };
    expect(migrate(card)).toBe(card);
    const once = migrate({ ...V8, agenda: { list: { columns: 'auto' } } });
    expect(migrate(once)).toBe(once);
  });

  it.each([
    [{ list: { columns: 'auto' } }, undefined, 'column_list'],
    [{ list: { columns: 'auto' } }, { mode: 'list' }, 'column_list'],
    [{ list: { columns: 'auto' } }, { list: { columns: null } }, 'list'],
    [{ list: { columns: 'auto' } }, { list: { columns: 1 } }, 'list'],
    [{}, { list: { columns: 2 } }, 'column_list'],
    [{ mode: 'summary' }, { list: { columns: 2 } }, 'summary'],
  ])('opens full size as it did: %j under %j in %s', (card, full, opens) => {
    const config = read({
      agenda: card,
      overlay: { view: 'agenda', ...(full && { agenda: full }) },
    });
    expect(layoutModes(composeFullSize(config), 'agenda').opens).toBe(opens);
  });

  it.each([
    // The card's own `columns: 1` left Column List out, which full size's took back.
    [{ list: { columns: 1 } }, { list: { columns: 2 } }, 'column_list', true],
    [
      { modes: ['list', 'summary'] },
      { mode: 'list', list: { columns: 2 } },
      'column_list',
      ['list', 'column_list', 'summary'],
    ],
    [
      { list: { columns: 2 } },
      { modes: ['list', 'summary'] },
      'column_list',
      ['list', 'column_list', 'summary'],
    ],
    [
      { modes: ['list', 'summary'], list: { columns: 2 } },
      { list: { columns: 1 } },
      'list',
      ['list', 'summary'],
    ],
  ])('offers at full size what it did: %j under %j', (card, full, opens, offered) => {
    const config = read({ agenda: card, overlay: { view: 'agenda', agenda: full } });
    const every = ['list', 'column_list', 'day_cards', 'summary'];
    expect(layoutModes(composeFullSize(config), 'agenda')).toEqual({
      opens,
      offered: offered === true ? every : offered,
    });
  });

  it.each([
    [{ mode: 'day_cards', list: { columns: 'auto' } }, 'column_list'],
    [{ mode: 'list', list: { columns: 2 } }, 'column_list'],
    [{ mode: 'day_cards', list: { columns: 2, lanes: true } }, 'list'],
    [{ mode: 'day_cards', list: { columns: 1 } }, 'list'],
  ])('starts a narrow card in List as it did: %j in %s', (agenda, mode) => {
    const config = read({ agenda, narrow: { view: 'agenda', mode: 'list', below: 1100 } });
    expect(layoutModes(narrowStart(config).config, 'agenda').opens).toBe(mode);
  });

  it('is no choice of a device’s any more', () => {
    expect(readPicks({ columns: 'picked' })).toBeUndefined();
    const modes = { agenda: 'column_list' };
    expect(readPicks({ columns: true, modes })).toEqual({ modes });
  });

  it('wakes nothing of an older card', () => {
    const list = { columns: 3, scroll: 'off', narrow_card_height: '1px', event_gap: '9px' };
    const card = migrate({ entities: ['calendar.anna'], list }) as Raw;
    expect(card.agenda).toEqual({ list: { event_gap: '9px' } });
  });
});
