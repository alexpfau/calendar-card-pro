/**
 * A calendar's label on Grid's banners (backlog item 486): ahead of the title, inside it, as a
 * Month line and a timed block draw it, every kind of label and a merged duplicate's several.
 * Month's bars are these banners; `month-dom.test.ts` checks a bar draws one in a card.
 */
import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { NO_LANE } from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { resolveEffectiveConfig } from '../src/config/view';
import { renderGridGroupedEvents } from '../src/rendering/grid';
import { cardStyles } from '../src/rendering/styles';
import { groupEventsByDay } from '../src/utils/events';

const hass = {
  states: {
    'calendar.anna': { attributes: { friendly_name: 'Anna' } },
    'calendar.ben': { attributes: { friendly_name: 'Ben' } },
    'person.anna': { attributes: { friendly_name: 'Anna', entity_picture: '/anna.png' } },
  },
} as unknown as Types.Hass;

/** An all-day event over the first two days the card shows. */
const holiday: Types.CalendarEventData = {
  _entityId: 'calendar.anna',
  summary: 'Holiday',
  start: { date: '2026-06-17' },
  end: { date: '2026-06-19' },
};

/** A timed event over two days, which multiday_banners draws as a banner. */
const conference: Types.CalendarEventData = {
  _entityId: 'calendar.anna',
  summary: 'Conference',
  start: { dateTime: '2026-06-17T09:00:00Z' },
  end: { dateTime: '2026-06-18T17:00:00Z' },
};

/** Grid's banners for the events, the first calendar entry given. */
function banners(
  anna: Partial<Types.EntityConfig>,
  events: Types.CalendarEventData[] = [holiday],
  options: Partial<Types.Config> = {},
): HTMLElement[] {
  const config = buildConfig({
    entities: [
      { entity: 'calendar.anna', ...anna },
      { entity: 'calendar.ben', label: '🚲' },
    ],
    view: 'grid',
    days_to_show: 3,
    time_24h: true,
    ...options,
  });
  const prepared = events.map((event) => ({
    ...event,
    _matchedConfig: config.entities.find(
      (entry): entry is Types.EntityConfig =>
        typeof entry === 'object' && entry.entity === event._entityId,
    ),
  }));
  const container = document.createElement('div');
  render(
    renderGridGroupedEvents(
      groupEventsByDay(prepared, config, false, 'en', 'grid'),
      resolveEffectiveConfig(config, 'grid'),
      'en',
      undefined,
      hass,
      FROZEN_NOW,
    ),
    container,
  );
  return [...container.querySelectorAll<HTMLElement>('.grid-banner')];
}

const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

/** The label run leading a banner's title, as its parts' tags and classes. */
function lead(banner: HTMLElement): string[] {
  const title = banner.querySelector('.grid-banner-title')!;
  const label = title.firstElementChild;
  expect(label?.className).toBe('grid-banner-label');
  return [...label!.children].map((part) => `${part.localName}.${part.className}`);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});
afterEach(() => vi.useRealTimers());

describe('a timed banner’s start in a narrow day (backlog item 970)', () => {
  /** The selectors a narrow banner hides its start by. */
  const hidden = [
    ...cardStyles.cssText.matchAll(
      /@container calendar-card-grid-banner \(width < \d+em\) \{\s*([^{]*\.grid-banner-time) \{\s*display: none/g,
    ),
  ].map(([, selector]) => selector);
  const hides = (banner: HTMLElement) =>
    hidden.some((selector) => banner.querySelector(selector) !== null);

  it('stays on an event shorter than a day, which would read as all-day without it', () => {
    expect(hidden).toHaveLength(2);
    const climbing = {
      ...conference,
      summary: 'Climbing',
      start: { dateTime: '2026-06-17T20:00:00' },
      end: { dateTime: '2026-06-17T21:30:00' },
    };
    for (const time_format of ['12', '24'] as const) {
      const over = { lanes: true, time_format, time_grid: { multiday_banners: true } };
      const [short] = banners({ lane: NO_LANE }, [climbing], over as Partial<Types.Config>);
      expect(text(short.querySelector('.grid-banner-time'))).toMatch(/8:00|20:00/);
      expect(hides(short)).toBe(false);
      const [long] = banners({ lane: NO_LANE }, [conference], over as Partial<Types.Config>);
      expect(hides(long)).toBe(true);
    }
  });
});

describe('a banner’s label (backlog item 486)', () => {
  it('leads the title with each kind of label, inside it', () => {
    const [emoji] = banners({ label: '🏖️' });
    expect(lead(emoji)).toEqual(['span.calendar-label label-emoji']);
    // Whose it is and its label's words are said ahead of it, so the label drawn is decoration.
    expect(text(emoji)).toBe('\u2068Anna\u2069, \u2068🏖️\u2069, 🏖️ Holiday');
    expect(emoji.querySelector('.calendar-label')?.getAttribute('aria-hidden')).toBe('true');

    const [words] = banners({ label: 'Anna' });
    expect(lead(words)).toEqual(['span.calendar-label']);

    const [icon] = banners({ label: 'mdi:beach', label_icon_color: 'red' });
    expect(lead(icon)).toEqual(['ha-icon.label-icon']);
    const glyph = icon.querySelector('ha-icon')!;
    expect(glyph.getAttribute('icon')).toBe('mdi:beach');
    expect(glyph.getAttribute('style')).toBe('color: red;');

    const [picture] = banners({ label: 'person.anna' });
    expect(lead(picture)).toEqual(['img.label-image']);
    expect(picture.querySelector('img')!.getAttribute('src')).toBe('/anna.png');
    // The picture gives way to the title on a narrow bar, so the text beside it says the name.
    expect(picture.querySelector('img')!.getAttribute('aria-hidden')).toBe('true');
    expect(text(picture.querySelector('.label-name'))).toBe('\u2068Anna\u2069,');
  });

  it('draws none where the calendar has no label, or its shape is none', () => {
    for (const anna of [{}, { label: 'Anna', label_type: 'none' as const }]) {
      const [banner] = banners(anna);
      expect(banner.querySelector('.grid-banner-label')).toBeNull();
      expect(text(banner.querySelector('.grid-banner-title'))).toBe('Holiday');
    }
  });

  it('leads a timed banner’s title, between its times', () => {
    const [banner] = banners({ label: '🎤' }, [conference], {
      time_grid: { multiday_banners: true },
    } as Partial<Types.Config>);
    expect(banner.classList.contains('grid-banner-timed')).toBe(true);
    expect(lead(banner)).toEqual(['span.calendar-label label-emoji']);
    const content = banner.querySelector('.grid-banner-content')!;
    expect([...content.children].map((part) => part.className.replace('grid-banner-', ''))).toEqual(
      ['time', 'title', 'time grid-banner-time-end'],
    );
  });

  it('puts a private event’s lock between the label and Private', () => {
    const [banner] = banners({ label: '🏖️', private: true });
    const title = banner.querySelector('.grid-banner-title')!;
    expect([...title.children].map((part) => part.className)).toEqual([
      'grid-banner-label',
      'label-icon private-lock',
    ]);
    expect(text(title)).toBe('🏖️ Private');
  });

  it('draws every calendar’s label on a merged duplicate', () => {
    const [banner] = banners({ label: '🏖️' }, [
      {
        ...holiday,
        _mergedFrom: [
          { entityId: 'calendar.anna', config: { entity: 'calendar.anna', label: '🏖️' } },
          { entityId: 'calendar.ben', config: { entity: 'calendar.ben', label: '🚲' } },
        ],
      } as Types.CalendarEventData,
    ]);
    // A space after each, so a banner named by its text reads them as words of their own.
    expect(banner.querySelector('.grid-banner-label')?.textContent).toBe('🏖️ 🚲 ');
  });

  it('holds a picture to the line, inline, so a narrow banner cuts it with an ellipsis', () => {
    const sheet = cardStyles.cssText;
    const rule = (selector: string) =>
      new RegExp(`${selector.replace(/[\\^$.*+?()[\]{}|>:]/g, '\\$&')} \\{([^}]*)\\}`)
        .exec(sheet)?.[1]
        .replace(/\s+/g, ' ')
        .trim();
    // No display of its own: an inline-flex box is atomic, and a long label then clipped whole.
    expect(rule('.grid-banner-label')).toBe('--calendar-card-label-image-size: 1em;');
    expect(rule('.grid-banner-label > *')).toBe('margin-inline-end: 0;');
  });

  it('centers a picture and an icon on the title’s capitals, inside its line', () => {
    // Backlog item 496: vertical-align: middle centers on half the x-height, a tenth of the text
    // low. Half the cap height less half the part's 1em centers it on the capitals instead, the
    // em stand-in first for an engine without the cap unit.
    const rules = declarations(cardStyles.cssText);
    const of = (selector: string) =>
      rules
        .filter(({ at, selectors }) => at.length === 0 && selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    const centered = ['vertical-align: -0.15em', 'vertical-align: calc(0.5cap - 0.5em)'];
    expect(of('.grid-banner-label > .label-image')).toEqual(centered);
    // The icon a box of the same 1em, its inner icon a block, so the one rule fits it.
    expect(of('.grid-banner-label > .label-icon')).toEqual([
      ...centered,
      'display: inline-block',
      '--ha-icon-display: block',
    ]);
    // Emoji and words are text of the line, centered as its letters are.
    expect(of('.grid-banner-label > .calendar-label')).toEqual([]);
  });
});
