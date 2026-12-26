/**
 * v8's layouts as the editor's pages hold them (`layout-lines.ts`): what the YAML writes comes back
 * as it was where nobody changed it, and a change moves its own line alone.
 */
import { describe, expect, it } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import { ANNA, type Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';
import { migrate } from '../src/config/v8/migrate';
import { shapeOf } from '../src/config/v8/shape';
import { otherLines, yamlLine } from '../src/rendering/editor/layout-lines';
import { toNested, toWorking } from '../src/rendering/editor/profiles';

const BASE: Raw = {
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
};
const START = { view: 'agenda', agenda: { mode: 'day_cards' } };
/** Every way to write a narrow card's start, those that do nothing or have no page among them. */
const NARROW: Raw[] = [
  { view: 'agenda' },
  { view: 'agenda', mode: 'list', below: 700 },
  { mode: 'day_cards', view: 'agenda' },
  { view: 'agenda', mode: 'summary' },
  { view: 'month', mode: 'weeks' },
  { view: 'time_grid', mode: 'day' },
  { view: 'todos' },
  { view: 'year' },
  { below: 500 },
  {},
].map((narrow) => ({ ...BASE, ...START, narrow }));

const CARDS = [
  ...(readCorpus() as Card[]),
  ...(generatedCards({ every: 60 }) as Card[]),
  ...[...V8_HAND, ...NARROW].map((card) => ({ card, from: ['by hand'] })),
].filter(({ card }) => shapeOf(card as Raw) !== 'future');

/** The configuration as `profiles.ts` reads and writes it, without the layouts: ids and children. */
const profilesOf = (config: Raw) => toNested(toWorking({ ...config })).profiles;

describe('a configuration nobody changed', () => {
  it('comes back from the pages as the YAML writes it', { timeout: 120_000 }, () => {
    expect(CARDS.length).toBeGreaterThan(5000);
    for (const { card } of CARDS) {
      const config = migrate(card as Raw);
      const back = toNested(toWorking(config));
      const expected = { ...config, ...('profiles' in back && { profiles: profilesOf(config) }) };
      expect([card, back]).toEqual([card, expected]);
    }
  });
});

describe('where a narrow card opens', () => {
  const shown = (config: Raw) => toWorking({ ...BASE, ...config }).narrow;
  /** The configuration after its page picked something for `narrow`. */
  const picked = (config: Raw, change: Raw) => {
    const working = toWorking({ ...BASE, ...config });
    const { narrow } = working;
    const next = { ...(narrow as Raw), ...change };
    const written = toNested({
      ...working,
      narrow: Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)),
    });
    delete written.profiles;
    delete written.config_version;
    return written;
  };

  it('is the layout by its page’s name, and its mode as written', () => {
    const list = { view: 'agenda', mode: 'list', below: 700 };
    expect(shown({ ...START, narrow: list })).toEqual(list);
    expect(shown({ ...START, narrow: { view: 'agenda' } })).toEqual({ view: 'agenda' });
    const several = { mode: 'days' };
    expect(shown({ narrow: { view: 'time_grid', ...several } })).toEqual({
      view: 'grid',
      ...several,
    });
    // One the layout has not has no choice there.
    expect(shown({ narrow: { view: 'agenda', mode: 'weeks' } })).toEqual({ view: 'agenda' });
  });

  it('is written as the layout and its mode, and nothing for none', () => {
    expect(picked(START, { view: 'agenda', mode: 'list' })).toEqual({
      ...START,
      narrow: { view: 'agenda', mode: 'list' },
    });
    expect(picked(START, { view: 'grid' })).toEqual({ ...START, narrow: { view: 'time_grid' } });
    const month = { ...START, narrow: { view: 'month', mode: 'weeks', below: 700 } };
    expect(picked(month, { mode: 'day_list' })).toEqual({
      ...START,
      narrow: { view: 'month', mode: 'day_list', below: 700 },
    });
    expect(picked(month, { view: undefined })).toEqual(START);
  });

  it('drops the mode of the layout before it', () => {
    const month = { ...START, narrow: { view: 'month', mode: 'weeks', below: 700 } };
    expect(picked(month, { view: 'grid' })).toEqual({
      ...START,
      narrow: { view: 'time_grid', below: 700 },
    });
    expect(picked(month, { view: 'agenda' })).toEqual({
      ...START,
      narrow: { view: 'agenda', below: 700 },
    });
  });

  it('leaves every list as it is, though none names it', () => {
    const few = {
      view: 'time_grid',
      views: ['time_grid', 'agenda'],
      agenda: { modes: ['day_cards'] },
      overlay: { views: ['month', 'agenda'] },
    };
    expect(picked(few, { view: 'agenda', mode: 'list' })).toEqual({
      ...few,
      narrow: { view: 'agenda', mode: 'list' },
    });
    expect(picked(few, { view: 'month' })).toEqual({ ...few, narrow: { view: 'month' } });
  });
});

// One day for the whole card is a Grid's Day, whose lines its page shows: they are Day's, not Grid's.
describe('a Grid that draws one day because the whole card shows one', () => {
  const card = {
    ...ANNA,
    days_to_show: 1,
    time_grid: { show_month: false, day: { show_time: false }, days: { event_gap: '9px' } },
    overlay: { time_grid: { day: { time_color: 'red' } } },
    config_version: 8,
  };
  const pages = toWorking(card);

  it('leaves the line of its Day where it is', () => {
    expect(pages.time_grid).toEqual({ show_month: false, show_time: false });
    expect(toNested(pages)).toEqual({ ...card, profiles: profilesOf(card) });
  });

  it('does as the card shows more days from then on', () => {
    expect(toNested({ ...pages, days_to_show: 3 })).toEqual({
      ...card,
      days_to_show: 3,
      profiles: profilesOf(card),
    });
  });

  it('changes it where it stands, and names it there', () => {
    const changed = toNested({ ...pages, time_grid: { show_month: false, show_time: true } });
    expect(changed.time_grid).toEqual({ ...card.time_grid, day: { show_time: true } });
    expect(yamlLine(pages, ['time_grid', 'show_time'])).toEqual(['time_grid', 'day', 'show_time']);
    expect(otherLines(pages).map(({ path }) => path.slice(1).join('.'))).toEqual([
      'time_grid.days.event_gap',
    ]);
  });
});
