/**
 * Who has a lane of their own (backlog item 970): the lane everybody else shares, which a viewer or
 * `lane: others` puts them in, and none at all under `lane: false`. The menu that chooses is
 * `mode-menu.test.ts`.
 */
import { nothing, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { flattenProfiles } from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { upgrade } from '../src/config/v8/migrate';
import {
  eventsByLane,
  laneHeads,
  laneOfEvent,
  renderGridLaneHeader,
  renderLaneHeader,
} from '../src/rendering/lanes';
import { listLaneDrawn } from '../src/todos/config';
import * as EventUtils from '../src/utils/events';
import * as Lanes from '../src/utils/lanes';

type Raw = Record<string, unknown>;

const person = (id: string, over: Raw = {}): Raw => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  calendars: [`calendar.${id}`],
  ...over,
});

/** A card with lanes of these profiles, some left out by the device. */
function card(
  profiles: Raw[],
  lanesShown?: Types.LanesShown,
  over: Partial<Types.Config> = {},
): Types.Config {
  const flat = flattenProfiles(profiles, undefined);
  return buildConfig({
    lanes: true,
    filter_duplicates: false,
    ...over,
    entities: flat.entities,
    todo_lists: flat.todo_lists,
    _profiles: flat.projection,
    ...(lanesShown && { _shown: { lanesShown } }),
  } as Partial<Types.Config>);
}

const FOUR = [person('anna'), person('bins'), person('ben'), person('holidays')];
const out = (others = true): Types.LanesShown => ({
  without: ['profile:bins', 'profile:holidays'],
  others,
});
const keysOf = (config: Types.Config, view: Types.EffectiveView = 'grid') =>
  Lanes.laneUniverse(config, view).map(({ key }) => key);

describe('the lane everybody without one of their own shares', () => {
  it('comes last with all of theirs, and goes where they are hidden', () => {
    expect(keysOf(card(FOUR))).toEqual([
      'profile:anna',
      'profile:bins',
      'profile:ben',
      'profile:holidays',
    ]);
    const lanes = Lanes.laneUniverse(card(FOUR, out()), 'list');
    expect(lanes.map(({ key }) => key)).toEqual(['profile:anna', 'profile:ben', Lanes.OTHERS_LANE]);
    expect(lanes[2].entityIds).toEqual(['calendar.bins', 'calendar.holidays']);
    expect(keysOf(card(FOUR, out(false)))).toEqual(['profile:anna', 'profile:ben']);
    // Nobody left out is on this card, or none that a layout draws.
    expect(keysOf(card(FOUR, { without: ['profile:gone'], others: true }))).toHaveLength(4);
  });

  it('has several people’s avatar in no one’s color, and each event in it still says whose it is', () => {
    const config = card(FOUR, out(), { language: 'de' });
    const heads = laneHeads(Lanes.laneUniverse(config, 'grid'), config);
    expect(heads[2]).toMatchObject({ name: 'Andere', labels: [] });
    // Of no profile, whose rows would leave theirs to the header.
    expect(heads[2].avatar).toEqual({
      data: { shape: { kind: 'icon', icon: 'mdi:account-group' }, name: 'Andere' },
    });
    expect(laneOfEvent(heads[2], 2).avatarProfile).toBeUndefined();

    const header = document.createElement('div');
    for (const drawn of [renderLaneHeader(heads[2], 2), renderGridLaneHeader(heads[2], nothing)]) {
      render(drawn, header);
      const face = header.querySelector('.lane-label > .ccp-avatar.ccp-avatar-neutral')!;
      expect(face.querySelector('ha-icon')!.getAttribute('icon')).toBe('mdi:account-group');
      // For the eye alone: a screen reader hears the name, as ever.
      expect(face.closest('.lane-label')!.getAttribute('aria-hidden')).toBe('true');
      expect(header.textContent!.trim()).toBe('Andere');
      render(nothing, header);
    }
  });

  it('leaves the author’s own profile of that name its own avatar', () => {
    const own = [person('others', { avatar: 'mdi:star' }), person('anna'), person('ben')];
    const config = card(own);
    const [head] = laneHeads(Lanes.laneUniverse(config, 'grid'), config);
    expect(head.avatar?.data.shape).toEqual({ kind: 'icon', icon: 'mdi:star' });
  });

  it('takes the to-dos of those in it, a list’s own lane among them', () => {
    const profiles = [
      person('anna'),
      person('ben'),
      { id: 'house', name: 'House', todo_lists: ['todo.house'] },
    ];
    const config = card(profiles, { without: ['profile:house'], others: true });
    const [, , others] = Lanes.laneUniverse(config, 'grid');
    expect(others).toMatchObject({ key: Lanes.OTHERS_LANE, lists: ['todo.house'] });
    // `todos.js` repeats the rule, as it can't import it.
    expect(listLaneDrawn('profile:house', config)).toBe(Lanes.OTHERS_LANE);
    expect(listLaneDrawn('profile:anna', config)).toBe('profile:anna');
    expect(listLaneDrawn(undefined, config)).toBeUndefined();
  });

  it('is where `lane: others` starts a profile, which keeps a lane to be given', () => {
    const flat = flattenProfiles(
      [person('anna'), person('bins', { lane: 'others' }), person('mia', { lane: 'bins' })],
      undefined,
    );
    expect(flat.projection.others).toEqual(['profile:bins']);
    expect(flat.entities.map(({ lane }) => lane)).toEqual([
      'profile:anna',
      'profile:bins',
      'profile:bins',
    ]);
    // A profile of that id is whose lane it names.
    const named = flattenProfiles(
      [person('others'), person('bins', { lane: 'others' })],
      undefined,
    );
    expect(named.projection.others).toBeUndefined();
    expect(named.entities[1].lane).toBe('profile:others');
  });
});

describe('two lanes, which always stay', () => {
  const lanes = ['anna', 'ben', 'cleo', 'dan'];
  it.each([
    ['two of their own', ['cleo', 'dan'], false, ['cleo', 'dan']],
    ['one beside the others’', ['ben', 'cleo', 'dan'], true, ['ben', 'cleo', 'dan']],
    ['one, the others’ hidden', ['ben', 'cleo', 'dan'], false, ['cleo', 'dan']],
    ['none beside the others’', ['anna', 'ben', 'cleo', 'dan'], true, ['ben', 'cleo', 'dan']],
    ['none at all', ['anna', 'ben', 'cleo', 'dan'], false, ['cleo', 'dan']],
    [
      'one, with somebody who has gone',
      ['ben', 'cleo', 'dan', 'eva'],
      false,
      ['cleo', 'dan', 'eva'],
    ],
  ])('gives the first left out theirs back where it leaves %s', (_name, without, others, left) => {
    expect(Lanes.keepTwoLanes({ without, others }, lanes)).toEqual({ without: left, others });
  });

  it('leaves nobody out where there are two lanes at most, or as chosen where nobody says', () => {
    const chosen = { without: ['ben'], others: false };
    expect(Lanes.keepTwoLanes(chosen, ['anna', 'ben'])).toBeUndefined();
    expect(Lanes.keepTwoLanes(chosen, [])).toBe(chosen);
  });
});

describe('a lane somebody names as the card names its own', () => {
  it.each(['lane:others', 'lane:none', 'others:lane'])('%s is a lane as any other', (lane) => {
    const profiles = [person('anna', { lane }), person('ben'), person('cleo'), person('dan')];
    const config = card(profiles, { without: ['profile:cleo', 'profile:dan'], others: false });
    expect(keysOf(config)).toEqual([lane, 'profile:ben']);
    expect(keysOf(card(profiles, { without: [lane], others: true }))).toEqual([
      'profile:ben',
      'profile:cleo',
      'profile:dan',
      Lanes.OTHERS_LANE,
    ]);
  });
});

describe('a profile without a lane (`lane: false`)', () => {
  afterEach(() => vi.useRealTimers());

  const FAMILY = [person('anna'), person('ben'), person('family', { lane: false })];
  const dinner = (id: string, from = '18:00', to = '20:00') => ({
    summary: 'Dinner',
    start: { dateTime: `2026-06-17T${from}:00` },
    end: { dateTime: `2026-06-17T${to}:00` },
    _entityId: `calendar.${id}`,
  });
  const day = (config: Types.Config, view: Types.EffectiveView, ...ids: string[]) => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
    const events = ids.map((id) => ({
      ...dinner(id),
      _matchedConfig: config.entities.find(
        (entry) => typeof entry !== 'string' && entry.entity === `calendar.${id}`,
      ) as Types.EntityConfig,
    })) as Types.CalendarEventData[];
    return EventUtils.groupEventsByDay(events, config, false, 'en', view)[0];
  };

  it('has none among the lanes, and its events in none of them', () => {
    const config = card(FAMILY);
    expect(keysOf(config)).toEqual(['profile:anna', 'profile:ben']);
    const heads = laneHeads(Lanes.laneUniverse(config, 'list'), config);
    const { lanes, rest } = eventsByLane(
      day(config, 'list', 'anna', 'family').events,
      heads,
      config,
    );
    expect(lanes.map((events) => events.length)).toEqual([1, 0]);
    expect(rest.map(({ _entityId }) => _entityId)).toEqual(['calendar.family']);
  });

  it('has a timed event in Grid’s band while it draws lanes, and in the hours without', () => {
    const banner = (config: Types.Config) =>
      day(config, 'grid', 'family').events[0]._gridBanner === true;
    expect(banner(card(FAMILY))).toBe(true);
    expect(banner(card(FAMILY, undefined, { lanes: false }))).toBe(false);
  });

  it('leaves an event somebody with a lane has too in that lane, as both of theirs', () => {
    for (const view of ['grid', 'list', 'column'] as const) {
      const config = card(FAMILY, undefined, { filter_duplicates: true });
      // Listed first, it would be the copy kept.
      const reversed = card([FAMILY[2], FAMILY[0], FAMILY[1]], undefined, {
        filter_duplicates: true,
      });
      for (const each of [config, reversed]) {
        const { events } = day(each, view, 'family', 'anna');
        expect(events.map((event) => Lanes.eventLaneKey(event, each))).toEqual(['profile:anna']);
        expect(events[0]._mergedFrom?.map(({ entityId }) => entityId)).toEqual([
          'calendar.anna',
          'calendar.family',
        ]);
      }
    }
  });

  it('keeps its calendars’ lane on a card from before v8, whose lists alone it left out', () => {
    const lanesOf = (config: Raw) => {
      const { profiles } = upgrade(config).config as { profiles: Raw[] };
      return profiles.map(({ lane }) => lane);
    };
    const profiles = [
      person('anna', { lane: false, todo_lists: ['todo.anna'] }),
      { id: 'shop', name: 'Shop', lane: false, todo_lists: ['todo.shop'] },
    ];
    expect(lanesOf({ config_version: 7, view: 'grid', lanes: true, profiles })).toEqual([
      undefined,
      false,
    ]);
    expect(lanesOf({ config_version: 8, view: 'time_grid', lanes: true, profiles })).toEqual([
      false,
      false,
    ]);
  });
});
