/**
 * What people type rather than what a setting is called (backlog item 764): small words don't count
 * unless a name holds them, numbers and stretches of the day neither.
 */
import { describe, expect, it } from 'vitest';

import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { highlight, search } from '../src/rendering/editor/search';
import { isHours, tellingWords } from '../src/rendering/editor/small-words';

const config = {
  ...Config.DEFAULT_CONFIG,
  entities: ['calendar.anna'],
} as unknown as Types.Config;
const labels = (query: string, language = 'en') =>
  search(searchIndex(config, { workspace: 'grid', language }), query, language).map(
    ({ entry }) => entry.label,
  );

describe('small words', () => {
  it('find what the same words find without them', () => {
    expect(labels('font size of the day')).toEqual(labels('font size day'));
    expect(labels('font size of the day')).toContain('Weekday Font Size');
    expect(labels('Schriftgröße von dem Tag', 'de')).toEqual(labels('Schriftgröße Tag', 'de'));
    expect(labels('Schriftgröße von dem Tag', 'de').length).toBeGreaterThan(0);
  });

  it('count while a name holds them, so nothing else is listed', () => {
    expect(labels('opens in').length).toBeLessThan(labels('opens').length);
    expect(labels('opens in')[0]).toBe('Opens In');
  });

  it('are all a query is, when it is nothing else', () => {
    expect(tellingWords(['of', 'the'], 'en')).toEqual(['of', 'the']);
    expect(tellingWords(['to', 'dos', 'under', 'the', 'day'], 'en')).toEqual([
      'to',
      'dos',
      'under',
      'day',
    ]);
  });

  it('are not marked in a result they did not find', () => {
    expect(highlight('Weather Font Size', 'size of the font')).toEqual([
      [8, 12],
      [13, 17],
    ]);
  });
});

describe('a number', () => {
  it('doesn’t count beside a word', () => {
    expect(labels('back to today after 5 minutes')[0]).toBe('Return After');
  });

  it.each([
    '8 to 18',
    '8-18',
    '8:00 – 18:00',
    'from 7 am to 9 pm',
    '8 bis 18 Uhr',
    '8時から18時',
    '8시부터 18시까지',
    'de 8 a 18',
  ])('in %s is a stretch of the day, Grid’s first and last hour', (query) => {
    expect(isHours(query)).toBe(true);
    expect(labels(query)).toEqual(['First Hour', 'Last Hour']);
  });

  it.each(['14 days', '3 columns', '5', '2026-12-26', '30 to 45'])('in %s is none', (query) =>
    expect(isHours(query)).toBe(false),
  );
});
