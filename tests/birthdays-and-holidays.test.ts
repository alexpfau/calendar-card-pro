/**
 * The Birthdays & Holidays story's card, mounted, doing what its page says.
 *
 * `docs/guide/birthdays-and-holidays.md` prints a two-month list for "whose birthday is next,
 * how old they turn, and when the next break starts and ends", and promises it with nothing set
 * up on the card beyond the page's yaml: `YEAR=1990` in a description adds the age to the title
 * and counts up each year, every event still to come carries a countdown in days, a one-day event has no
 * "All day" line while a holiday of several days still says when it ends, two months are shown
 * with empty days hidden, a rule marks where a month ends, and a tap opens the entry as the
 * calendar stores it. Nothing ran this card before this file.
 *
 * The age is the one promise with no option behind it, so its control is a fixture: the same
 * birthday without the marker.
 *
 * Runs in the UTC project: the fixture is all-day dates and `FROZEN_NOW`, so every countdown
 * and window edge is fixed. All-day parsing and countdown day arithmetic across zones are
 * pinned in `all-day-parse.dst.test.ts` and `countdown-calendar-days.dst.test.ts`.
 */
import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { LIST_ALONE } from './helpers/pick-view';
import { spyOnPopovers } from './popover-spy';
import {
  type StoryEvent,
  type StoryHass,
  dropOption,
  listRows,
  mountStory,
  readStoryCard,
  rowTitled,
  shadow,
  storyGuide,
  tap,
  text,
  titles,
  withOptions,
} from './story-card';

vi.mock('../src/utils/logger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/logger')>()),
  debug: vi.fn(),
  info: vi.fn(),
}));

const PAGE = 'birthdays-and-holidays';
const { config: CARD, entities: BLOCKS } = readStoryCard(PAGE);

/** An all-day event from `first` through `last`, both inclusive. */
function allDay(summary: string, first: string, last = first, description?: string): StoryEvent {
  const end = new Date(`${last}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return {
    summary,
    start: { date: first },
    end: { date: end.toISOString().slice(0, 10) },
    ...(description ? { description } : {}),
  };
}

/**
 * From Wednesday 17 June 2026: a fair under way since yesterday, three birthdays with the marker
 * and one without, a one-day bank holiday and a summer break of twelve days. Clara's birthday
 * falls on the last of the sixty days and Tom's on the day after it.
 */
const BIRTHDAYS = [
  allDay('Mia', '2026-06-20', undefined, 'YEAR=1990'),
  allDay('Mia', '2027-06-20', undefined, 'YEAR=1990'),
  allDay('Noah', '2026-07-02'),
  allDay('Clara', '2026-08-15', undefined, 'YEAR=2019'),
  allDay('Tom', '2026-08-16', undefined, 'YEAR=1985'),
];
const SEASON: StoryHass = {
  payload: {
    'calendar.birthdays': BIRTHDAYS,
    'calendar.holidays': [
      allDay('Midsummer fair', '2026-06-16', '2026-06-18'),
      allDay('Bank holiday', '2026-06-29'),
      allDay('Summer break', '2026-07-20', '2026-07-31'),
    ],
  },
};

const DRAWN = ['Midsummer fair', 'Mia (36)', 'Bank holiday', 'Noah', 'Summer break', 'Clara (7)'];

describe('the Birthdays & Holidays card behaves as its page describes', () => {
  let popovers: ReturnType<typeof spyOnPopovers>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(FROZEN_NOW);
    popovers = spyOnPopovers();
  });

  afterEach(() => {
    popovers.stop();
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reads the card off the page, with the options the page teaches', () => {
    expect(BLOCKS.map((b) => [b.entity, b.label, b.accent_color])).toEqual([
      ['calendar.birthdays', '🎂', '#f06292'],
      ['calendar.holidays', '🎉', '#26a69a'],
    ]);
    expect(CARD).toMatchObject({
      days_to_show: 60,
      show_countdown: true,
      countdown_exact_days: true,
      show_single_allday_time: false,
      show_month: false,
      month_separator_width: '1px',
      toolbar: {
        show: true,
        legend: false,
        add_event: false,
        refresh: false,
        view_switcher: false,
      },
    });
    // Its rules name their months by default.
    expect(CARD.agenda).toEqual({ mode: 'column_list' });
    // A tap opens the entry by default, which the page relies on rather than writing it out.
    expect(CARD).not.toHaveProperty('event_tap_action');
  });

  it('adds the age from YEAR= to the title, and counts it up a year later', async () => {
    // "The card adds the age to the title, (36) in 2026, and counts up by itself every year."
    const page = readFileSync(storyGuide(PAGE), 'utf8');
    expect(page).toContain('`YEAR=1990`');
    expect(page).toContain('`(36)` in 2026');

    const card = await mountStory(CARD, SEASON);
    expect(titles(card)).toEqual(DRAWN);
    expect(rowTitled(card, 'Mia (36)').labels).toEqual(['🎂']);

    vi.setSystemTime(new Date('2027-06-17T10:00:00.000Z'));
    const nextYear = await mountStory(CARD, SEASON);
    expect(titles(nextYear)).toContain('Mia (37)');

    // Control: the same birthday without the marker. Noah above has none either; this is Mia's
    // own event, so the age above is the description and nothing else about her.
    vi.setSystemTime(FROZEN_NOW);
    const unmarked: StoryHass = {
      payload: { 'calendar.birthdays': [allDay('Mia', '2026-06-20')] },
    };
    expect(titles(await mountStory(CARD, unmarked))).toEqual(['Mia']);
  });

  it('opens the entry as the calendar stores it, without the age', async () => {
    // "A tap opens the entry as the calendar stores it, so the dialog shows the title without
    // the age." The row it was tapped on does carry the age, so its absence below is the
    // popover's.
    const card = await mountStory(CARD, SEASON);
    await tap(card, rowTitled(card, 'Mia (36)').target);
    expect(popovers.opened).toHaveBeenCalledTimes(1);
    const { calendarId, entry } = popovers.opened.mock.calls[0][0];
    expect([calendarId, entry?.summary, entry?.description]).toEqual([
      'calendar.birthdays',
      'Mia',
      'YEAR=1990',
    ]);
  });

  it('counts down to every event still to come in days, and not to one under way', async () => {
    const card = await mountStory(CARD, SEASON);
    expect(listRows(card).map((row) => [row.title, row.countdown])).toEqual([
      ['Midsummer fair', null],
      ['Mia (36)', 'in 3 days'],
      ['Bank holiday', 'in 12 days'],
      ['Noah', 'in 15 days'],
      ['Summer break', 'in 33 days'],
      ['Clara (7)', 'in 59 days'],
    ]);

    // Controls: `countdown_exact_days` out, and the waits past 25 days round to months again;
    // `show_countdown` out, and no row counts down.
    const rounded = await mountStory(dropOption(CARD, 'countdown_exact_days'), SEASON);
    expect(listRows(rounded).map((row) => row.countdown)).toEqual([
      null,
      'in 3 days',
      'in 12 days',
      'in 15 days',
      'in a month',
      'in 2 months',
    ]);
    const quiet = await mountStory(dropOption(CARD, 'show_countdown'), SEASON);
    expect(listRows(quiet).map((row) => row.countdown)).toEqual(Array(DRAWN.length).fill(null));
  });

  it('drops "All day" under a one-day event and keeps when a longer holiday ends', async () => {
    // The words on each row's time line: none under a one-day event, the end under a longer
    // one. A line holding only its countdown and no line at all both say nothing here, so the
    // two read alike; what a one-day row must not say is "All day".
    const card = await mountStory(CARD, SEASON);
    expect(listRows(card).map((row) => [row.title, row.time || null])).toEqual([
      ['Midsummer fair', 'All day, ends tomorrow'],
      ['Mia (36)', null],
      ['Bank holiday', null],
      ['Noah', null],
      ['Summer break', 'All day, until Friday, Jul 31'],
      ['Clara (7)', null],
    ]);

    // Control: `show_single_allday_time` out, and every one-day event says "All day" again.
    const wordy = await mountStory(dropOption(CARD, 'show_single_allday_time'), SEASON);
    expect(listRows(wordy).map((row) => row.time)).toEqual([
      'All day, ends tomorrow',
      'All day',
      'All day',
      'All day',
      'All day, until Friday, Jul 31',
      'All day',
    ]);
  });

  it('shows sixty days ahead, and only the days with something on them', async () => {
    // "Two months ahead; days with nothing on them stay hidden." Clara is on day sixty, Tom on
    // day sixty-one.
    const card = await mountStory(CARD, SEASON);
    expect(listRows(card).map((row) => row.day)).toEqual([17, 20, 29, 2, 20, 15]);
    expect(shadow(card).querySelectorAll('table.day-table')).toHaveLength(6);

    // Controls. A sixty-first day brings Tom in, so the window is what kept him out; and empty
    // days switched on fill all sixty, so their absence above is the default the page relies on.
    // One as tall as its days ends with the last of them.
    const longer = await mountStory(
      withOptions(CARD, { days_to_show: 61, card_height: 'auto' }),
      SEASON,
    );
    expect(titles(longer)).toEqual([...DRAWN, 'Tom (41)']);
    const filled = await mountStory(
      withOptions(CARD, { show_empty_days: true, card_height: 'auto' }),
      SEASON,
    );
    expect(shadow(filled).querySelectorAll('table.day-table')).toHaveLength(60);
  });

  it('names the month on each rule instead of under every date', async () => {
    // "The month's name on each rule, in place of the month on every date": the label on each
    // rule, and whether any date still prints a month.
    const rules = (card: Awaited<ReturnType<typeof mountStory>>) =>
      [...shadow(card).querySelectorAll('.month-separator')].map((rule) =>
        text(rule.querySelector('.month-separator-label')),
      );
    const datedMonths = (card: Awaited<ReturnType<typeof mountStory>>) =>
      [...shadow(card).querySelectorAll('.date-column .month')].map((month) => text(month));

    const card = await mountStory(CARD, SEASON);
    expect(rules(card)).toEqual(['Jul 2026', 'Aug 2026']);
    expect(datedMonths(card)).toEqual([]);
    // The first month has no rule of its own; the toolbar right above names it.
    expect(text(shadow(card).querySelector('.toolbar-month-button'))).toContain('June');
    // Controls. Without the toolbar the first month's rule heads the list and names it, and so it
    // does when the toolbar names the page's first day's month, June, above days of July. (Days that
    // scroll on have the toolbar name the month of the first one in view instead.)
    expect(rules(await mountStory(dropOption(CARD, 'toolbar'), SEASON))).toEqual([
      'Jun 2026',
      'Jul 2026',
      'Aug 2026',
    ]);
    // A toolbar left with no control is not drawn, and has no month heading either.
    const bare = await mountStory(
      withOptions(CARD, {
        toolbar: { ...(CARD.toolbar as object), navigation: false, search: false },
      }),
      SEASON,
    );
    expect(shadow(bare).querySelector('.toolbar-month')).toBeNull();
    expect(rules(bare)).toEqual(['Jun 2026', 'Jul 2026', 'Aug 2026']);
    const july = await mountStory(
      withOptions(CARD, { start_date: '2026-06-30', card_height: 'auto' }),
      SEASON,
    );
    expect(text(shadow(july).querySelector('.toolbar-month-button'))).toContain('June');
    expect(rules(july)).toEqual(['Jul 2026', 'Aug 2026']);

    // Controls. With `month_separator_label: false` the rules stay and say nothing; without
    // `show_month: false` every date carries its month again; without `month_separator_width`
    // the names stand alone.
    expect(
      rules(await mountStory(withOptions(CARD, { month_separator_label: false }), SEASON)),
    ).toEqual([null, null]);
    expect(datedMonths(await mountStory(dropOption(CARD, 'show_month'), SEASON))).toEqual([
      'Jun',
      'Jun',
      'Jun',
      'Jul',
      'Jul',
      'Aug',
    ]);
    const ruleless = await mountStory(dropOption(CARD, 'month_separator_width'), SEASON);
    expect(rules(ruleless)).toEqual(['Jul 2026', 'Aug 2026']);
    // Beside a gray name, not one in the page's own line's color.
    const name = shadow(ruleless).querySelector<HTMLElement>('.month-separator-label')!;
    expect(name.style.color).toBe('var(--secondary-text-color)');
  });

  it('carries a toolbar for its search, with only the arrows search comes with', async () => {
    // "The toolbar is there for its magnifier … the arrows and a swipe page through the days
    // too … Every other toolbar control is turned off." Every button outside the events, by
    // its name. The card's own tap, which opens it full size, is a control of the card's rather
    // than the toolbar's, and is checked on its own below.
    const controls = (card: Awaited<ReturnType<typeof mountStory>>) =>
      [...shadow(card).querySelectorAll('button, [role="button"]')]
        .filter((el) => !el.closest('.event, .grid-event, .event-tappable'))
        .filter((el) => !el.matches('.card-tap-control, ha-card'))
        .map((el) => el.getAttribute('aria-label') || el.className);
    // The birthdays calendar accepts new events, so the toolbar's defaults would draw Add and
    // the page's `add_event: false` is what keeps it off.
    const writable: StoryHass = {
      ...SEASON,
      states: {
        'calendar.birthdays': {
          entity_id: 'calendar.birthdays',
          state: 'off',
          attributes: { friendly_name: 'Birthdays', supported_features: 7 },
        },
      },
    };
    expect(controls(await mountStory({ ...CARD, ...LIST_ALONE }, writable))).toEqual([
      'Skip to events, Coming Up',
      'Search',
      'toolbar-month-button',
      'Previous',
      'Today',
      'Next',
    ]);

    // Controls. The toolbar with its defaults draws the filter, add, the switcher and refresh too,
    // so the list above can tell what the page turned off; without it there is nothing. The
    // filter's closed menu holds Show all, unavailable with every calendar shown, and Hide all;
    // folded, its button counts what it lists. Each of the card's two profiles has its Only.
    // Not measured, the card draws the switcher collapsed: its button, then its closed menu's
    // rows, one per layout.
    expect(
      controls(await mountStory(withOptions(CARD, { toolbar: { show: true } }), writable)),
    ).toEqual([
      'Skip to events, Coming Up',
      'Calendar filter, 2 calendars',
      'legend-menu-action unavailable',
      'legend-menu-action',
      'Show only Birthdays',
      'Show only calendar.holidays',
      'Add event',
      'Layout: Agenda',
      'layout-menu-row selected',
      'layout-menu-row',
      'layout-menu-row',
      'layout-menu-row',
      'Refresh',
      'Search',
      'toolbar-month-button',
      'Mode: List',
      'layout-menu-row selected',
      'layout-menu-row',
      'layout-menu-row',
      // Lanes, off, for the card's two profiles.
      'custom-menu-row mode-switch',
      'Previous',
      'Today',
      'Next',
    ]);
    expect(controls(await mountStory(dropOption(CARD, 'toolbar'), writable))).toEqual([]);

    // The tap that opens it full size, first in the card's Tab order; without `tap_action` there
    // is none, so it is the page's line.
    const tapControl = (card: Awaited<ReturnType<typeof mountStory>>) =>
      shadow(card).querySelector('.card-tap-control')?.getAttribute('aria-label') ?? null;
    expect(tapControl(await mountStory(CARD, writable))).toBe('Open full size');
    expect(tapControl(await mountStory(dropOption(CARD, 'tap_action'), writable))).toBeNull();
  });
});
