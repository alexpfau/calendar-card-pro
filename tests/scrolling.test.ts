/**
 * `scroll`, one setting for whether what a view shows goes on past its days: which modes read it,
 * which line decides, and that it counts on a card in v7's lines but for one in its `list`.
 */
import { describe, expect, it } from 'vitest';

import { configure, migrate } from './helpers/v8-candidate';
import { ANNA, type Raw } from './helpers/v8-cards';
import {
  LAYOUTS,
  LAYOUT_NAMES,
  type Place,
  appliesToMode,
  modesOf,
  viewOf,
} from '../src/config/v8/layouts';
import { composeFullSize } from '../src/config/v8/overlay';
import { toRuntime, yearOptions } from '../src/config/v8/runtime';
import { resolveEffectiveConfig, scrollsOn, wholeDay } from '../src/config/view';

const PLACES: ReadonlyArray<Place> = LAYOUT_NAMES.flatMap((layout) =>
  modesOf(layout).map((mode) => ({ layout, mode })),
);
const nameOf = ({ layout, mode }: Place) => `${layout}.${mode}`;

/** A card opening in a mode, with `scroll` on the card, the layout and the mode, as far as given. */
const cardIn = ({ layout, mode }: Place, [card, all, own]: ReadonlyArray<unknown>): Raw => ({
  ...ANNA,
  config_version: 8,
  view: layout,
  ...(card !== undefined && { scroll: card }),
  [layout]: {
    mode,
    ...(all !== undefined && { scroll: all }),
    ...(own !== undefined && { [mode]: { scroll: own } }),
  },
});

/** Whether the mode a card opens in goes on, as the view that draws it asks. */
const goesOn = (card: Raw, place: Place): boolean =>
  place.layout === 'year'
    ? yearOptions(card, place.mode).scrolls
    : place.layout === 'time_grid'
      ? wholeDay(resolveEffectiveConfig(configure(toRuntime(card)).merged, 'grid'), false)
          ._gridWholeDay === true
      : scrollsOn(configure(toRuntime(card)).merged, viewOf(place)!);

describe('scroll', () => {
  const READERS = [
    'agenda.list',
    'agenda.column_list',
    'agenda.day_cards',
    'agenda.summary',
    // Its hours, not its days.
    'time_grid.day',
    'time_grid.days',
    'month.weeks',
    'month.day_list',
    'year.planner',
  ];

  it('is read by the modes whose days, weeks or months can go on, and by no other', () => {
    expect(PLACES.filter((place) => appliesToMode('scroll', place)).map(nameOf)).toEqual(READERS);
  });

  const readers = PLACES.filter((place) => READERS.includes(nameOf(place)));

  it.each(readers.map((place) => [nameOf(place), place] as const))(
    '%s takes the nearest line, whatever stands further out',
    (_name, place) => {
      const answer = (...lines: unknown[]) => goesOn(cardIn(place, lines), place);
      expect(answer()).toBe(true);
      expect(answer('off')).toBe(false);
      expect(answer(undefined, 'off')).toBe(false);
      expect(answer(undefined, undefined, 'off')).toBe(false);
      expect(answer('off', 'auto')).toBe(true);
      expect(answer('auto', 'off')).toBe(false);
      expect(answer('off', 'off', 'auto')).toBe(true);
      expect(answer('auto', 'auto', 'off')).toBe(false);
      // YAML reads a bare `off` as false, and a word it doesn't know says nothing.
      expect([answer(false), answer(undefined, false), answer('auto', 'auto', false)]).toEqual([
        false,
        false,
        false,
      ]);
      expect([answer('on'), answer('sometimes'), answer(null)]).toEqual([true, true, true]);
    },
  );

  it('is no answer for any other mode of Agenda and Grid', () => {
    for (const layout of ['agenda', 'time_grid'] as const) {
      for (const mode of modesOf(layout)) {
        const place = { layout, mode };
        if (READERS.includes(nameOf(place))) continue;
        expect([nameOf(place), goesOn(cardIn(place, ['auto', 'auto', 'auto']), place)]).toEqual([
          nameOf(place),
          false,
        ]);
      }
    }
  });

  it('leaves Month Columns and Dates as they are, which it says nothing of', () => {
    for (const mode of ['month_columns', 'dates'] as const) {
      const place = { layout: 'year', mode } as const;
      expect(goesOn(cardIn(place, ['off', 'off', 'off']), place)).toBe(true);
    }
  });

  it('is Column List’s from List, before Agenda’s', () => {
    const place = { layout: 'agenda', mode: 'column_list' } as const;
    const card = (agenda: Raw): Raw => ({
      ...ANNA,
      config_version: 8,
      agenda: { mode: 'column_list', ...agenda },
    });
    expect(LAYOUTS.agenda.modes.column_list.like).toBe('list');
    expect(goesOn(card({ scroll: 'auto', list: { scroll: 'off' } }), place)).toBe(false);
    const own = { scroll: 'off', list: { scroll: 'off' }, column_list: { scroll: 'auto' } };
    expect(goesOn(card(own), place)).toBe(true);
  });

  it('is full size’s from the card, unless full size says otherwise', () => {
    const place = { layout: 'agenda', mode: 'list' } as const;
    const full = (overlay: Raw) =>
      composeFullSize({
        ...cardIn(place, ['off']),
        overlay: { view: 'agenda', ...overlay },
      });
    expect(goesOn(full({}), place)).toBe(false);
    expect(goesOn(full({ scroll: 'auto' }), place)).toBe(true);
    expect(goesOn(full({ agenda: { scroll: 'auto' } }), place)).toBe(true);
  });

  it.each([
    ['says 7', { config_version: 7 }],
    ['says no version', {}],
  ])(
    'counts on a card in v7’s lines that %s, as the upgrade notes have it added',
    (_name, version) => {
      // In a height, in a layout of v7's and with a block of v7's, which make it one of its cards.
      const old = (view: string, more: Raw = {}): Raw => ({
        ...ANNA,
        ...version,
        view,
        card_height: '600px',
        list: { event_gap: '4px' },
        ...more,
      });
      const list = { layout: 'agenda', mode: 'list' } as const;
      const summary = { layout: 'agenda', mode: 'summary' } as const;
      const weeks = { layout: 'month', mode: 'weeks' } as const;
      const drawn = (card: Raw, place: Place) => {
        const now = migrate(card);
        const block = { ...(now[place.layout] as Raw | undefined), mode: place.mode };
        return goesOn({ ...now, view: place.layout, [place.layout]: block }, place);
      };
      const all = (more: Raw) => [
        drawn(old('list', more), list),
        drawn(old('list', more), summary),
        drawn(old('month', more), weeks),
      ];
      expect(all({})).toEqual([true, true, true]);
      expect(all({ scroll: 'off' })).toEqual([false, false, false]);
      expect(all({ month: { scroll: 'off' } })).toEqual([true, true, false]);
      // And at full size alone.
      const full = migrate(old('list', { overlay: { view: 'list', scroll: 'off' } }));
      expect(goesOn(full, list)).toBe(true);
      expect(goesOn(composeFullSize(full), list)).toBe(false);
    },
  );

  it('stays asleep where a card from before v8 holds it in its list', () => {
    const list = { scroll: 'off', event_gap: '4px' };
    const old = { ...ANNA, config_version: 7, view: 'list', list, overlay: { view: 'list', list } };
    const now = migrate(old);
    expect(JSON.stringify(now)).toContain('event_gap');
    expect(JSON.stringify(now)).not.toContain('scroll');
    expect(goesOn(now, { layout: 'agenda', mode: 'list' })).toBe(true);
  });
});
