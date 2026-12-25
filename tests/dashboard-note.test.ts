/**
 * Reading what v7.3 noted of a dashboard's cards (`src/utils/dashboard-note.ts`).
 *
 * v7.3 reduced each configuration before it wrote it down, and v8.0 reduces one the same way before
 * the two are compared, so the two have to agree to the letter. What v7.3's own code made of the
 * card below is written out here. What a device gets of it is in `choices-survive-edit.test.ts`.
 */

import { describe, expect, it } from 'vitest';

import { migrate } from '../src/config/v8/migrate';
import { outlineOf } from '../src/utils/card-pairing';
import { reduced } from '../src/utils/dashboard-note';

const CARD = {
  config_version: 7,
  view: 'month',
  title: "{{ states('input_text.code') }}",
  days_to_show: 5,
  height: '300px',
  tap_action: { action: 'url', url_path: 'https://home.example/?token=s3cret' },
  double_tap_action: { action: 'script.open_door', data: { code: 4711 } },
  profiles: [
    {
      name: 'Code 4711',
      calendars: [{ entity: 'calendar.b', lane: 'k3y=1' }],
      visibility: [{ condition: 'state', entity: 'input_text.code', state: '471' }],
    },
    {
      id: 'anna_2',
      name: 'alice',
      avatar: 'calendar.jpg?token=s3cret',
      calendars: ['calendar.a', 'calendar.a?token=s3cret'],
      rules: [{ words: 'therapy', match: 'start', label: ['private'] }],
    },
  ],
  card_mod: { style: { 'a[href*="key=k3y"]': 'ha-card { color: red }' } },
};

/** By v7.3's own code. */
const NOTED = {
  config_version: 7,
  view: 'month',
  title: '~5bt6fyx',
  days_to_show: 5,
  height: '300px',
  tap_action: {
    action: 'url',
  },
  double_tap_action: {},
  profiles: [
    {
      name: '~nerd76b',
      calendars: [
        {
          entity: 'calendar.b',
          lane: '~hpd5xd7',
        },
      ],
      id: 'code_4711',
    },
    {
      id: 'anna_2',
      name: '~lkqif07',
      avatar: '~bwieksr',
      calendars: ['calendar.a', '~7v6lhop'],
      rules: [
        {
          words: '~3hak1x9',
          match: 'start',
          label: ['~tyk4dd9'],
        },
      ],
    },
  ],
  card_mod: {
    style: {
      '~16kdkym': '~f2l1ruo',
    },
  },
};

describe('a configuration reduced', () => {
  it('is what v7.3 made of it, and stays so', () => {
    expect(reduced(CARD)).toEqual(NOTED);
    expect(reduced(NOTED)).toEqual(NOTED);
  });

  it('gives the outline of the card itself, which says of an action and a condition no more', () => {
    const lines = (config: object) =>
      outlineOf(migrate(config as never))
        .lines.match(/.{6}/g)!
        .sort();
    expect(lines(NOTED)).toEqual(lines(CARD));
    const url = { action: 'url', url_path: 'https://home.example/?token=another' };
    expect(lines({ ...CARD, tap_action: url })).toEqual(lines(CARD));
    expect(lines({ ...CARD, title: 'Hall' })).not.toEqual(lines(CARD));
  });
});
