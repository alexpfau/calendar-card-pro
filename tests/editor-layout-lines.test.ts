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

const CARDS = [
  ...(readCorpus() as Card[]),
  ...(generatedCards({ every: 60 }) as Card[]),
  ...V8_HAND.map((card) => ({ card, from: ['by hand'] })),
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
