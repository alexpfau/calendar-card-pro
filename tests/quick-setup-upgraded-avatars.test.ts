/**
 * Quick Setup on a card the profile upgrade read (backlog item 895): the upgrade gives each older
 * calendar `show_avatar: false` to keep the look it had, and a story built on that card must not
 * carry the line, or a story of several profiles draws initials before every profile's events but
 * that one's. A card already written at version 7 is left as written: there the line may be the
 * user's, and nothing tells the two apart.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { type StoryEvent, mountStory, shadow } from './story-card';
import * as Profiles from '../src/rendering/editor/profiles';
import {
  buildQuickSetupConfig,
  initialAnswers,
  upgradeAvatarCalendars,
  withPeople,
} from '../src/rendering/editor/quick-setup';
import { withCalendars } from '../src/rendering/editor/quick-setup-people';

/** An older one-calendar card, as a card added before profiles stores it. */
const OLDER = { type: 'custom:calendar-card-pro-dev', entities: ['calendar.family'] };
/** The same card written at version 7, its calendar hiding its initials. */
const WRITTEN = {
  type: 'custom:calendar-card-pro-dev',
  config_version: 7,
  profiles: [{ calendars: [{ entity: 'calendar.family', show_avatar: false }] }],
};
const CALENDARS = ['calendar.family', 'calendar.anna', 'calendar.ben'];

/** Home Assistant with a name for each, which a new profile's id is made of. */
const HOME = {
  states: Object.fromEntries(
    ['Family', 'Anna', 'Ben'].map((name) => [
      `calendar.${name.toLowerCase()}`,
      { attributes: { friendly_name: name } },
    ]),
  ),
} as never;

/** Family Hub on Family, Anna and Ben, built as the editor builds it, as the YAML holds it. */
function hub(card: Record<string, unknown>): Record<string, unknown> {
  const opened = Profiles.open(card);
  const found = initialAnswers(opened.working, 'family_hub', {});
  const answers = withPeople(found, withCalendars(found.members, CALENDARS));
  const upgradeAvatars = upgradeAvatarCalendars(card);
  return Profiles.toNested(
    buildQuickSetupConfig(opened.working, answers, { upgradeAvatars, hass: HOME }),
  );
}

/** One timed event per calendar, this morning. */
const PAYLOAD: Record<string, StoryEvent[]> = Object.fromEntries(
  CALENDARS.map((id, index) => [
    id,
    [
      {
        summary: `${id.slice('calendar.'.length)} plan`,
        uid: id,
        start: { dateTime: `2026-06-17T${String(8 + 2 * index).padStart(2, '0')}:00:00Z` },
        end: { dateTime: `2026-06-17T${String(9 + 2 * index).padStart(2, '0')}:00:00Z` },
      },
    ],
  ]),
);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Quick Setup on a card the profile upgrade read', () => {
  it('leaves the upgrade’s show_avatar: false behind', () => {
    expect(hub(OLDER).profiles).toEqual([
      { id: 'family', color: '#ff6c92', calendars: ['calendar.family'] },
      { id: 'anna', color: '#03a9f4', calendars: ['calendar.anna'] },
      { id: 'ben', color: '#66bb6a', calendars: ['calendar.ben'] },
    ]);
  });

  it('draws every profile’s disc in the story it builds', async () => {
    const card = await mountStory(hub(OLDER), { payload: PAYLOAD });
    const events = [...shadow(card).querySelectorAll('.grid-event:not(.grid-event-overflow)')];
    expect(events).toHaveLength(3);
    for (const event of events) {
      expect(event.querySelector('.summary > .ccp-avatar'), event.textContent!).not.toBeNull();
    }
  });

  it('keeps a line written under profiles beside older calendars', () => {
    // Upgraded as a whole, for its older `entities`; Family's line under `profiles:` is the user's.
    const mixed = {
      type: 'custom:calendar-card-pro-dev',
      config_version: 7,
      profiles: [{ calendars: [{ entity: 'calendar.family', show_avatar: false }] }],
      entities: ['calendar.anna'],
    };
    expect(upgradeAvatarCalendars(mixed)).toEqual(new Set(['calendar.anna']));
    const profiles = hub(mixed).profiles as Array<{ calendars: unknown[] }>;
    expect(profiles.flatMap((profile) => profile.calendars)).toEqual([
      { entity: 'calendar.family', show_avatar: false },
      'calendar.anna',
      'calendar.ben',
    ]);
  });

  it('keeps the line on a card already written at version 7', () => {
    expect((hub(WRITTEN).profiles as Array<{ calendars: unknown[] }>)[0].calendars).toEqual([
      { entity: 'calendar.family', show_avatar: false },
    ]);
  });
});
