/**
 * The Bin Day story's card, mounted, doing what its page says.
 *
 * `docs/guide/bin-day.md` splits one waste-collection feed into four blocks so the card answers
 * "which bin goes out tonight?". Its promises: each block's `allowlist` keeps one bin and its
 * `compact_events_to_show: 1` leaves only that bin's next pickup, nearest first, a month ahead
 * so a monthly bin still shows; `replace_pattern` strips the feed's prefix while the event the
 * popover opens on keeps it; the bin's name sits in a pill of its color with "tomorrow" where "All day" would be,
 * once on a day two bins go out together;
 * `allday_expires_at: '10:00'` has today's pickup gone at 10:00 on its day, without waiting for
 * a refresh; and with
 * no pickups there is no card. Nothing ran this card before this file.
 *
 * Every row here comes from one calendar, so which block claimed a row is read off its icon.
 *
 * Runs in the UTC project: the fixture is all-day dates and the clock is set in UTC, so the
 * 10:00 expiry is 10:00 local. `allday_expires_at` at the local clock in other zones is pinned in
 * `local-day-filters.dst.test.ts`.
 */
import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { spyOnPopovers } from './popover-spy';
import {
  type StoryCard,
  type StoryEvent,
  type StoryHass,
  dropFromBlocks,
  dropOption,
  listRows,
  mountStory,
  readStoryCard,
  rowTitled,
  settle,
  storyGuide,
  tap,
  withOptions,
} from './story-card';

vi.mock('../src/utils/logger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/logger')>()),
  debug: vi.fn(),
  info: vi.fn(),
}));

const { config: CARD, entities: BLOCKS } = readStoryCard('bin-day');

/** Wednesday 17 June 2026, early, before the truck. */
const MORNING = new Date('2026-06-17T08:00:00.000Z');

/** A one-day pickup, titled the way the feed titles it. */
function pickup(bin: string, date: string): StoryEvent {
  const end = new Date(`${date}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return { summary: `🗑️ ${bin}`, start: { date }, end: { date: end.toISOString().slice(0, 10) } };
}

/**
 * Trash weekly from today, recycling fortnightly from tomorrow, organic weekly from Friday,
 * paper monthly with its next pickup 23 days out and the one after past the month. Glass is a
 * bin the page's blocks do not name.
 */
const FEED: StoryHass = {
  payload: {
    'calendar.trash_pickup': [
      pickup('Trash', '2026-06-17'),
      pickup('Trash', '2026-06-24'),
      pickup('Trash', '2026-07-01'),
      pickup('Recycling', '2026-06-18'),
      pickup('Recycling', '2026-07-02'),
      pickup('Organic', '2026-06-19'),
      pickup('Organic', '2026-06-26'),
      pickup('Paper', '2026-07-10'),
      pickup('Paper', '2026-08-07'),
      pickup('Glass', '2026-06-22'),
    ],
  },
};

const ICON: Record<string, string> = {
  Trash: 'mdi:trash-can',
  Recycling: 'mdi:recycle',
  Organic: 'mdi:leaf',
  Paper: 'mdi:newspaper-variant-outline',
};

/** Each row as `date title icon`. */
const drawn = (card: StoryCard) =>
  listRows(card).map((row) => `${row.date} ${row.title} ${row.labels.join(' ')}`);

const NEXT_PICKUPS = [
  'Jun 17 Trash mdi:trash-can',
  'Jun 18 Recycling mdi:recycle',
  'Jun 19 Organic mdi:leaf',
  'Jul 10 Paper mdi:newspaper-variant-outline',
];

describe('the Bin Day card behaves as its page describes', () => {
  let popovers: ReturnType<typeof spyOnPopovers>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(MORNING);
    popovers = spyOnPopovers();
  });

  afterEach(() => {
    popovers.stop();
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reads the card off the page: one calendar in four blocks, one bin each', () => {
    expect(BLOCKS.map((b) => [b.entity, b.allowlist, b.label])).toEqual(
      ['Trash', 'Recycling', 'Paper', 'Organic'].map((bin) => [
        'calendar.trash_pickup',
        bin,
        ICON[bin],
      ]),
    );
    for (const block of BLOCKS) {
      expect(block).toMatchObject({
        replace_pattern: '🗑️ ',
        allday_expires_at: '10:00',
        compact_events_to_show: 1,
      });
    }
    expect(CARD).toMatchObject({
      days_to_show: 42,
      show_countdown: 'once_per_day',
      show_single_allday_time: false,
      allday_badge: 'title',
      allday_badge_style: 'tinted',
      hide_when_empty: true,
    });
  });

  it("shows each bin's next pickup only, nearest first, six weeks ahead", async () => {
    const card = await mountStory(CARD, FEED);
    expect(drawn(card)).toEqual(NEXT_PICKUPS);

    // Controls. Without the per-block limit every pickup in the month is drawn, so the one each
    // above is the limit, counted per block rather than per calendar. Without the Organic
    // block's allowlist that block claims the whole feed and draws its first pickup, today's
    // trash, under the leaf, so the bins above are kept apart by the allowlists. Glass is in
    // the feed and in no block, and is never drawn. A list with no limit and a height would scroll on.
    const every = await mountStory(
      { ...dropFromBlocks(CARD, 'compact_events_to_show'), card_height: 'auto' },
      FEED,
    );
    expect(drawn(every)).toEqual([
      'Jun 17 Trash mdi:trash-can',
      'Jun 18 Recycling mdi:recycle',
      'Jun 19 Organic mdi:leaf',
      'Jun 24 Trash mdi:trash-can',
      'Jun 26 Organic mdi:leaf',
      'Jul 1 Trash mdi:trash-can',
      'Jul 2 Recycling mdi:recycle',
      'Jul 10 Paper mdi:newspaper-variant-outline',
    ]);

    const unsorted = await mountStory(
      dropFromBlocks(CARD, 'allowlist', (b) => b.allowlist === 'Organic'),
      FEED,
    );
    expect(drawn(unsorted)).toContain('Jun 17 Trash mdi:leaf');

    // "Six weeks ahead, so a monthly bin still shows": two weeks would lose the paper.
    const fortnight = await mountStory(withOptions(CARD, { days_to_show: 14 }), FEED);
    expect(drawn(fortnight)).toEqual(NEXT_PICKUPS.slice(0, 3));
  });

  it('keeps each bin when an edit changes the card but no block, as the editor preview does', async () => {
    // A new title leaves the dates and every block as they were, so the card draws the events it
    // already holds, which carry the blocks they were matched with rather than the new ones.
    const requests: string[] = [];
    const card = await mountStory(CARD, { ...FEED, requests });
    expect(drawn(card)).toEqual(NEXT_PICKUPS);

    card.setConfig(withOptions(CARD, { title: 'Bins' }));
    await settle(card);
    expect(drawn(card)).toEqual(NEXT_PICKUPS);
    // The denominator: drawn from the events already held, not fetched again.
    expect(requests).toHaveLength(1);
  });

  it("keeps a monthly bin on the card once today's pickup is retired", async () => {
    // "Six weeks ahead, so a monthly bin still shows once today's is gone": a paper pickup on
    // the first Wednesday of each month is 35 days from today's once the truck has been.
    expect(readFileSync(storyGuide('bin-day'), 'utf8')).toContain(
      "Six weeks ahead, so a monthly bin still shows once today's is gone",
    );
    vi.setSystemTime(new Date('2026-06-17T11:00:00.000Z'));
    const monthly: StoryHass = {
      payload: {
        'calendar.trash_pickup': [pickup('Paper', '2026-06-17'), pickup('Paper', '2026-07-22')],
      },
    };

    const card = await mountStory(CARD, monthly);
    expect(drawn(card)).toEqual(['Jul 22 Paper mdi:newspaper-variant-outline']);

    // Control: a month ahead, which the card once showed, has no paper pickup left after 10:00.
    const month = await mountStory(withOptions(CARD, { days_to_show: 31 }), monthly);
    expect(drawn(month).filter((row) => row.includes('Paper'))).toEqual([]);
  });

  it("strips the feed's prefix on the card and keeps it in the event the popover opens", async () => {
    const card = await mountStory(CARD, FEED);
    expect(listRows(card).map((row) => row.title)).toEqual([
      'Trash',
      'Recycling',
      'Organic',
      'Paper',
    ]);

    // "A tap shows the entry as the feed stores it, prefix included."
    await tap(card, rowTitled(card, 'Recycling').target);
    expect(popovers.opened).toHaveBeenCalledTimes(1);
    expect(popovers.opened.mock.calls[0][0].entry?.summary).toBe('🗑️ Recycling');

    // Control: without `replace_pattern` the card draws the feed's titles as they come.
    const raw = await mountStory(dropFromBlocks(CARD, 'replace_pattern'), FEED);
    expect(listRows(raw).map((row) => row.title)).toEqual([
      '🗑️ Trash',
      '🗑️ Recycling',
      '🗑️ Organic',
      '🗑️ Paper',
    ]);
  });

  it('puts each name in a pill of its color, with "tomorrow" where "All day" would be', async () => {
    const card = await mountStory(CARD, FEED);
    const pills = listRows(card).map((row) => [
      row.title,
      row.pill,
      row.element.querySelector('.allday-title-pill')?.classList.contains('allday-pill-tinted'),
    ]);
    expect(pills).toEqual([
      ['Trash', '#78909c', true],
      ['Recycling', '#f9a825', true],
      ['Organic', '#43a047', true],
      ['Paper', '#1e88e5', true],
    ]);
    // Each bin's icon sits in a circle at the start of its pill, with nothing before the pill.
    const iconInPill = (row: { element: HTMLElement }) => [
      row.element
        .querySelector('.allday-title-pill .pill-label-icon ha-icon')
        ?.getAttribute('icon'),
      row.element.querySelectorAll('.summary > :is(.calendar-label, .label-icon, .label-image)')
        .length,
    ];
    expect(listRows(card).map(iconInPill)).toEqual(
      ['Trash', 'Recycling', 'Organic', 'Paper'].map((bin) => [ICON[bin], 0]),
    );
    // Today's pickup has begun and has nothing to count down to, so it has no time at all; the
    // others carry their countdown alone, at the end of the pill's line (`time_position: title`).
    const aside = (row: { element: HTMLElement }) =>
      row.element.querySelector('.title-aside .time-countdown') !== null;
    expect(listRows(card).map((row) => [row.title, row.time, row.countdown, aside(row)])).toEqual([
      ['Trash', null, null, false],
      ['Recycling', null, 'tomorrow', true],
      ['Organic', null, 'in 2 days', true],
      ['Paper', null, 'in 23 days', true],
    ]);
    // Control: without `time_position: title` the countdown takes a line of its own.
    const below = await mountStory(dropOption(CARD, 'time_position'), FEED);
    expect([rowTitled(below, 'Recycling').countdown, aside(rowTitled(below, 'Recycling'))]).toEqual(
      ['tomorrow', false],
    );

    // Controls: without `allday_badge` there is no pill; without `show_single_allday_time:
    // false` "All day" is back beside "tomorrow".
    const plain = await mountStory(dropOption(CARD, 'allday_badge'), FEED);
    expect(listRows(plain).map((row) => row.pill)).toEqual([null, null, null, null]);
    expect(listRows(plain).map(iconInPill)).toEqual([
      [undefined, 1],
      [undefined, 1],
      [undefined, 1],
      [undefined, 1],
    ]);
    const wordy = await mountStory(dropOption(CARD, 'show_single_allday_time'), FEED);
    const recycling = rowTitled(wordy, 'Recycling');
    expect(recycling.time?.startsWith('All day')).toBe(true);
    expect(recycling.countdown).toBe('tomorrow');
  });

  it('says "tomorrow" once on a day two bins go out together', async () => {
    // "Once on a day two bins go out together": organic moves onto recycling's day.
    const shared: StoryHass = {
      payload: {
        'calendar.trash_pickup': [
          pickup('Trash', '2026-06-24'),
          pickup('Recycling', '2026-06-18'),
          pickup('Organic', '2026-06-18'),
          pickup('Paper', '2026-07-10'),
        ],
      },
    };
    const card = await mountStory(CARD, shared);
    expect(listRows(card).map((row) => [row.date, row.title, row.countdown])).toEqual([
      ['Jun 18', 'Organic', 'tomorrow'],
      ['Jun 18', 'Recycling', null],
      ['Jun 24', 'Trash', 'in 7 days'],
      ['Jul 10', 'Paper', 'in 23 days'],
    ]);

    // Control: with `show_countdown: true` both bins on that day say "tomorrow".
    const every = await mountStory(withOptions(CARD, { show_countdown: true }), shared);
    expect(listRows(every).map((row) => row.countdown)).toEqual([
      'tomorrow',
      'tomorrow',
      'in 7 days',
      'in 23 days',
    ]);
  });

  it("retires today's pickup at 10:00, without waiting for a refresh", async () => {
    // "Gone at 10:00 on its day." Mounted at 09:45, the card's own refresh is not due until
    // 10:15. Still there a second before 10:00; gone a moment after, the card repainting a
    // second past the boundary on its own clock, with the feed asked only once.
    const trashDate = (card: StoryCard) =>
      listRows(card).find((row) => row.title === 'Trash')?.date;
    vi.setSystemTime(new Date('2026-06-17T09:45:00.000Z'));

    const requests: string[] = [];
    const card = await mountStory(CARD, { ...FEED, requests });
    expect(trashDate(card)).toBe('Jun 17');
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000 - 1000);
    await settle(card);
    expect(new Date().toISOString()).toBe('2026-06-17T09:59:59.000Z');
    expect(trashDate(card)).toBe('Jun 17');
    await vi.advanceTimersByTimeAsync(3000);
    await settle(card);
    expect(new Date().toISOString()).toBe('2026-06-17T10:00:02.000Z');
    expect(requests).toHaveLength(1);
    expect(drawn(card)).toEqual([
      'Jun 18 Recycling mdi:recycle',
      'Jun 19 Organic mdi:leaf',
      'Jun 24 Trash mdi:trash-can',
      'Jul 10 Paper mdi:newspaper-variant-outline',
    ]);
    // The denominator for "asked only once": the refresh does come, at 10:15, and is counted.
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    await settle(card);
    expect(requests).toHaveLength(2);

    // Control: the trash block without `allday_expires_at`, over the same span, keeps today's
    // pickup until midnight.
    document.body.innerHTML = '';
    vi.setSystemTime(new Date('2026-06-17T09:45:00.000Z'));
    const midnight = await mountStory(
      dropFromBlocks(CARD, 'allday_expires_at', (b) => b.allowlist === 'Trash'),
      FEED,
    );
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000 + 2000);
    await settle(midnight);
    expect(trashDate(midnight)).toBe('Jun 17');
  });

  it('hides the card when no bin has a pickup', async () => {
    // "No pickups, no card." The feed below holds only glass, which no block takes.
    const glassOnly: StoryHass = {
      payload: { 'calendar.trash_pickup': [pickup('Glass', '2026-06-22')] },
    };
    const card = await mountStory(CARD, glassOnly);
    expect([card.hidden, card.style.display]).toEqual([true, 'none']);

    // Controls: the same card with pickups is shown, and the same empty feed without
    // `hide_when_empty` leaves the card on the dashboard.
    expect((await mountStory(CARD, FEED)).hidden).toBe(false);
    expect((await mountStory(dropOption(CARD, 'hide_when_empty'), glassOnly)).hidden).toBe(false);
  });
});
