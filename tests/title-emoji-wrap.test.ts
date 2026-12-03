/**
 * A title's emoji wraps with the word before it, in list and column view.
 *
 * Browsers break at the space before an emoji, so on a narrow card "Birthday party for Ben 🎉"
 * left the 🎉 alone on a second line. The card ties each emoji to the word before it with a
 * no-break space (`keepEmojiWithWord`); the title reads the same and the search finds the same
 * words, since only what is drawn changes. Grid wraps between words it draws as units of its own
 * and keeps the space. The wrap itself needs a layout engine, so that half was measured in
 * Chromium and WebKit; this file pins the markup that measurement was run against.
 */

import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { renderColumnGroupedEvents } from '../src/rendering/column';
import * as Render from '../src/rendering/render';
import * as EventUtils from '../src/utils/events';

const TITLES = ['Birthday party for Ben 🎉', 'Swim lesson'];

function titles(view: 'list' | 'column'): string[] {
  const cfg = buildConfig({ entities: ['calendar.anna'], days_to_show: 1 });
  const events: Types.CalendarEventData[] = TITLES.map((summary, index) => ({
    summary,
    start: { dateTime: `2026-06-17T${10 + index}:00:00Z` },
    end: { dateTime: `2026-06-17T${10 + index}:30:00Z` },
    _entityId: 'calendar.anna',
    _matchedConfig: cfg.entities[0] as Types.EntityConfig,
  }));
  const days = EventUtils.groupEventsByDay(events, cfg, false, 'en', view);
  const container = document.createElement('div');
  litRender(
    view === 'list'
      ? Render.renderGroupedEvents(days, cfg, 'en')
      : renderColumnGroupedEvents(days, cfg, 'en'),
    container,
  );
  return Array.from(container.querySelectorAll('.event-title')).map((title) =>
    (title.textContent ?? '').trim(),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('an emoji ending a list or column title', () => {
  for (const view of ['list', 'column'] as const) {
    it(`is tied to the word before it in ${view} view, and a title without one is untouched`, () => {
      expect(titles(view)).toEqual(['Birthday party for Ben\u00A0🎉', 'Swim lesson']);
    });
  }
});
