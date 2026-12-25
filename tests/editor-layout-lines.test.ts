/**
 * v8's layouts as the editor's pages hold them (`layout-lines.ts`): what the YAML writes comes back
 * as it was where nobody changed it, and a change moves its own line alone.
 */
import { describe, expect, it } from 'vitest';

import { V8_HAND } from './helpers/editor-v8-cards';
import type { Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import { generatedCards } from '../scripts/v7-oracle/generated.mjs';
import { migrate } from '../src/config/v8/migrate';
import { shapeOf } from '../src/config/v8/shape';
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
