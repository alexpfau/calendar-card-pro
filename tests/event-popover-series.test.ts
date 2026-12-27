import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type * as Types from '../src/config/types';
import { type PopoverParams, partsWindow } from '../src/interaction/popover-model';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { fetchEvents } from '../src/utils/events';
import * as Live from '../src/utils/live-calendars';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/engine';

/**
 * What saving a change to this and all future events asks Home Assistant first, and what it then
 * writes or says. Saves as the question's answer does, whatever the question looks like.
 */

const WEEKLY = {
  summary: 'Swim',
  dtstart: '2026-11-03T16:00:00+00:00',
  dtend: '2026-11-03T17:00:00+00:00',
  description: 'Bring goggles',
  location: 'Riverside Pool',
  uid: 'u-swim',
  rrule: 'FREQ=WEEKLY;BYDAY=TU',
  recurrence_id: '20261103T160000',
};
const BEN = { id: 'calendar.ben', name: 'Ben', color: 'rgb(51, 102, 204)' };
const ANNA = { id: 'calendar.anna', name: 'Anna', color: 'rgb(204, 51, 102)' };

/** An occurrence as Home Assistant's calendars answer with it. */
const row = (day: string, rrule: string | null = WEEKLY.rrule, uid = WEEKLY.uid) => ({
  uid,
  rrule,
  summary: 'Swim',
  recurrence_id: `${day.replace(/-/g, '')}T160000`,
  start: { dateTime: `${day}T16:00:00+00:00` },
  end: { dateTime: `${day}T17:00:00+00:00` },
});

type Draft = Record<string, unknown> & { times: { start: Date; end: Date } };
type Popover = HTMLElement & {
  hass?: Types.Hass;
  showDialog(params: PopoverParams): void;
  closeDialog(): boolean;
  readonly updateComplete: Promise<boolean>;
  _draft: Draft;
  _update(changes: object): void;
  _requestClose(mode: 'save', range?: string): boolean;
};

/** Opens an event's details; `answer` is what its calendar says once it is saved. */
async function open(
  answer: (path: string) => unknown,
  entry: Partial<PopoverParams['entry']> = {},
  params: Partial<PopoverParams> = {},
) {
  const callWS = vi.fn(async (message: Record<string, unknown>) => {
    if (message.type === 'map_tiles/access_token') throw { code: 'unknown_command' };
  });
  const callApi = vi.fn(async (_method: string, path: string) => answer(path));
  const updated = vi.fn();
  const closed = vi.fn();
  const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
  el.hass = { states: {}, callWS, callApi, localize: () => '' } as unknown as Types.Hass;
  el.addEventListener('dialog-closed', closed);
  el.showDialog({
    mode: 'event',
    calendarId: BEN.id,
    entry: { ...WEEKLY, ...entry },
    canEdit: true,
    canDelete: true,
    color: BEN.color,
    calendars: [BEN, ANNA],
    language: 'en',
    hour24: true,
    dark: false,
    updated,
    ...params,
  } as PopoverParams);
  document.body.append(el);
  onTestFinished(() => el.remove());
  await el.updateComplete;
  const save = async (range: string | undefined = 'THISANDFUTURE', changes = {}) => {
    el._update({ summary: 'Swim lesson', ...changes });
    await el.updateComplete;
    el._requestClose('save', range);
    await el.updateComplete;
  };
  const writes = () =>
    callWS.mock.calls
      .map(([message]) => message)
      .filter(({ type }) => String(type).startsWith('calendar/event/'));
  const said = () => el.shadowRoot!.querySelector('[role="alert"]')?.textContent?.trim();
  /** The question asked before anything is written, and its answers' buttons. */
  const question = () => el.shadowRoot!.querySelector('.ask b')?.textContent?.trim();
  const answers = () => [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.ask button')];
  return { el, callApi, callWS, updated, closed, save, writes, said, question, answers };
}

const CHANGED = 'This series was changed elsewhere. This change wasn’t saved.';
const UNCHECKED = 'This series couldn’t be checked, so nothing was saved. Please try again.';
const UNCHECKED_ONE = 'This event couldn’t be checked. This change wasn’t saved. Please try again.';
const BOUND =
  'Changing future events from this date could remove other dates. Choose Only this event.';
// Changed there from a later day on: the series ends its rule before that day.
const ENDED = 'FREQ=WEEKLY;UNTIL=20261116T160000;BYDAY=TU';

const moved = (days: number) => ({
  times: {
    allDay: false,
    start: new Date(Date.UTC(2026, 10, 3 + days, 16)),
    end: new Date(Date.UTC(2026, 10, 3 + days, 17)),
  },
});
/** What each change writes for this and all future events. */
const changes: Array<[string, object, object[]]> = [
  ['its title', {}, [{ type: 'calendar/event/update', event: { rrule: WEEKLY.rrule } }]],
  [
    'its rule',
    { repeat: { kind: 'custom', raw: 'FREQ=DAILY;BYHOUR=16' } },
    [{ type: 'calendar/event/update', event: { rrule: 'FREQ=DAILY;BYHOUR=16' } }],
  ],
  [
    'its day',
    moved(1),
    [{ type: 'calendar/event/update', event: { dtstart: '2026-11-04T16:00:00Z' } }],
  ],
  [
    'its calendar',
    { calendarId: ANNA.id },
    [
      { type: 'calendar/event/create', event: { rrule: WEEKLY.rrule } },
      { type: 'calendar/event/delete', recurrence_range: 'THISANDFUTURE' },
    ],
  ],
];

describe('a series that may have been changed elsewhere', () => {
  it.each(changes)('writes %s as ever where it stands unchanged', async (_, change, sent) => {
    // Rows named alike, one of them the event.
    const popover = await open(() => [
      row('2026-11-03', 'FREQ=DAILY', 'u-other'),
      row('2026-11-03'),
    ]);
    await popover.save('THISANDFUTURE', change);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toMatchObject(sent);
    expect(popover.writes()).toHaveLength(sent.length);
    expect(popover.callApi).toHaveBeenCalledTimes(1);
  });

  it.each(changes)('writes nothing of %s where it ends earlier now', async (_, change) => {
    const popover = await open(() => [row('2026-11-03', ENDED), row('2026-11-10', ENDED)]);
    for (let times = 0; times < 2; times++) {
      await popover.save('THISANDFUTURE', change);
      await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
    }
    expect(popover.writes()).toEqual([]);
    expect(popover.closed).not.toHaveBeenCalled();
    // The card reads the calendar again, so the event opens as it is now.
    expect(popover.updated).toHaveBeenCalledWith(BEN.id);
    // One occurrence writes over nobody's change of the series.
    await popover.save('');
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes().length).toBeGreaterThan(0);
  });

  it.each([
    ['has no rule any more', [row('2026-11-03', null)]],
    ['is no longer there', [row('2026-11-10')]],
    ['is gone with all others', []],
  ])('writes nothing where the event %s', async (_what, rows) => {
    const popover = await open(() => rows);
    await popover.save();
    await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
    expect(popover.writes()).toEqual([]);
  });

  it('asks for a series its integration names as a whole, too', async () => {
    const rows = [{ ...row('2026-11-03', ENDED), recurrence_id: null }];
    const popover = await open(() => rows, { recurrence_id: undefined });
    await popover.save(undefined);
    await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
    expect(popover.writes()).toEqual([]);
  });

  it.each(changes)(
    'writes nothing of %s without an answer, and saves once there is one',
    async (_, change) => {
      let fails = true;
      const popover = await open(() => {
        if (fails) throw new Error('offline');
        return [row('2026-11-03')];
      });
      await popover.save('THISANDFUTURE', change);
      await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED));
      expect(popover.writes()).toEqual([]);
      expect(popover.updated).not.toHaveBeenCalled();
      fails = false;
      await popover.save('THISANDFUTURE', change);
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes().length).toBeGreaterThan(0);
    },
  );

  it.each<[string, object, string | undefined, string]>([
    ['a series', {}, 'THISANDFUTURE', UNCHECKED],
    ['one occurrence', {}, '', UNCHECKED_ONE],
    ['a single event', { rrule: undefined, recurrence_id: undefined }, undefined, UNCHECKED_ONE],
  ])(
    'waits fifteen seconds for an answer about %s, and never writes on a later one',
    async (_what, entry, range, said) => {
      let answer!: (rows: unknown) => void;
      const popover = await open(() => new Promise((resolve) => (answer = resolve)), entry);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      onTestFinished(() => void vi.useRealTimers());
      await popover.save(range as string);
      await vi.advanceTimersByTimeAsync(14900);
      expect(popover.said()).toBeUndefined();
      await vi.advanceTimersByTimeAsync(200);
      expect(popover.said()).toBe(said);
      answer([row('2026-11-03')]);
      await vi.advanceTimersByTimeAsync(100);
      expect(popover.writes()).toEqual([]);
    },
  );

  it('writes nothing once the time zone changed while it waited, and closes', async () => {
    let answer!: (rows: unknown) => void;
    const popover = await open(() => new Promise((resolve) => (answer = resolve)));
    await popover.save();
    onTestFinished(() => Zone.use(undefined));
    Zone.use(createZoneEngine('Pacific/Honolulu')!);
    expect(popover.closed).not.toHaveBeenCalled();
    answer([row('2026-11-03')]);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toEqual([]);
  });

  it('writes nothing once the event was hidden while it waited, and closes', async () => {
    let answer!: (rows: unknown) => void;
    let hide!: () => void;
    const popover = await open(
      () => new Promise((resolve) => (answer = resolve)),
      {},
      {
        watch: (close) => {
          hide = close;
          return () => undefined;
        },
      },
    );
    await popover.save();
    hide();
    answer([row('2026-11-03')]);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toEqual([]);
  });
});

describe('a series changed on some of its days earlier', () => {
  // As Local Calendar answers for nine Tuesdays, read off `ical` 14.3.1 after each change.
  const DAYS = ['11-03', '11-10', '11-17', '11-24', '12-01', '12-08', '12-15', '12-22', '12-29'];
  const NINE = 'FREQ=WEEKLY;COUNT=9;BYDAY=TU';
  const FIRST = 'FREQ=WEEKLY;UNTIL=20261130T160000;BYDAY=TU';
  const LATER = 'FREQ=WEEKLY;COUNT=5;BYDAY=TU';
  type Rule = (index: number) => string | null;
  const split: Rule = (index) => (index < 4 ? FIRST : LATER);
  const alone =
    (rule: Rule, day: number): Rule =>
    (index) =>
      index === day ? null : rule(index);
  const nine: Rule = () => NINE;
  const calendar = (rule: Rule) => DAYS.map((day, index) => row(`2026-${day}`, rule(index)));
  const on = (rule: Rule, index: number) => ({
    dtstart: `2026-${DAYS[index]}T16:00:00+00:00`,
    dtend: `2026-${DAYS[index]}T17:00:00+00:00`,
    rrule: rule(index) ?? undefined,
    recurrence_id: `2026${DAYS[index].replace('-', '')}T160000`,
  });

  /** From which days all future events can't be changed, of each series. */
  const series: Array<[string, Rule, number[]]> = [
    ['never changed', nine, []],
    ['changed from the fifth day on', split, [0, 4]],
    ['with the third day changed alone', alone(nine, 2), [0, 2]],
    ['with a day of its later part changed alone', alone(split, 5), [0, 4, 5]],
    // The second day may be the first of a part, for all its rows say.
    ['with its first day changed alone', alone(nine, 0), [0, 1]],
    ['whose integration names no rule', () => null, []],
  ];

  it.each(
    series.flatMap(([what, rule, days]) =>
      DAYS.map((day, index) => [what, day, rule, index, days.includes(index)] as const),
    ),
  )('%s: from %s', async (_what, _day, rule, index, bound) => {
    // Another series of the same calendar, with a rule of its own.
    const rows = [row('2026-11-05', 'FREQ=DAILY', 'u-piano'), ...calendar(rule)];
    const popover = await open(() => rows, on(rule, index));
    await popover.save();
    if (bound) {
      await vi.waitFor(() => expect(popover.said()).toBe(BOUND));
      expect(popover.writes()).toEqual([]);
      expect(popover.updated).not.toHaveBeenCalled();
      await popover.save('');
    }
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toHaveLength(1);
    expect(popover.writes()[0]).toMatchObject({ recurrence_range: bound ? '' : 'THISANDFUTURE' });
  });

  describe('moved to another calendar', () => {
    const DOUBLES =
      'Moving future events could double a date or lose a change. Choose Only this event.';
    const OPEN = 'FREQ=WEEKLY;BYDAY=TU';
    const ENDS = 'FREQ=WEEKLY;UNTIL=20261229T160000;BYDAY=TU';
    const LAST: Rule = (index) => (index < 4 ? FIRST : ENDS);
    const every =
      (rule: string): Rule =>
      () =>
        rule;
    /** Its third day, moved alone to another. */
    const strayed = (rule: Rule, day: string) =>
      calendar(rule).map((each, index) =>
        index === 2 ? { ...each, ...row(day, null), recurrence_id: each.recurrence_id } : each,
      );

    /** From which days all future events can't be moved, as both calendars held them after on `ical`. */
    it.each<[string, Rule, Array<ReturnType<typeof row>>, refused: number[], moved: number[]]>([
      ['never changed', every(ENDS), calendar(every(ENDS)), [], [0, 4, 8]],
      ['changed from the fifth day on', LAST, calendar(LAST), [], [0, 3, 4, 8]],
      ['with its third day changed alone', alone(every(ENDS), 2), [], [0, 1], [3, 8]],
      ['without an end', alone(every(OPEN), 2), [], [0, 1], [3, 8]],
      ['with its last day changed alone', alone(every(ENDS), 8), [], [0, 7], []],
      ['with a day of its later part changed alone', alone(LAST, 6), [], [4, 5], [0, 3, 7]],
      ['with the first day of that part changed alone', alone(LAST, 4), [], [], [0, 3, 5]],
      ['with that day moved before it', every(ENDS), strayed(every(ENDS), '2026-11-04'), [1], [3]],
      ['with that day moved after it', every(ENDS), strayed(every(ENDS), '2026-12-09'), [1], [3]],
      [
        'that ends in UTC, a day later there',
        alone(every('FREQ=WEEKLY;UNTIL=20261130T230000Z;BYDAY=TU'), 4),
        [],
        [0],
        [5],
      ],
    ])('%s', async (_what, rule, given, refused, moved) => {
      const rows = given.length > 0 ? given : calendar(rule);
      for (const index of [...refused, ...moved]) {
        document.body.replaceChildren();
        const popover = await open(() => rows, on(rule, index));
        await popover.save('THISANDFUTURE', { calendarId: ANNA.id });
        if (refused.includes(index)) {
          await vi.waitFor(() => expect(popover.said()).toBe(DOUBLES));
          expect(popover.writes()).toEqual([]);
          await popover.save('', { calendarId: ANNA.id });
        }
        await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
        expect(popover.writes()).toMatchObject([
          { type: 'calendar/event/create' },
          {
            type: 'calendar/event/delete',
            recurrence_range: refused.includes(index) ? '' : 'THISANDFUTURE',
          },
        ]);
        popover.el.remove();
      }
    });

    it.each([
      ['its end moved past a day changed alone there', 'FREQ=WEEKLY;UNTIL=20261229T160000Z', true],
      ['its end moved, but not that far', 'FREQ=WEEKLY;UNTIL=20261124T160000Z', false],
      ['no end any more', 'FREQ=WEEKLY', true],
    ])('counts the rule it writes as well: with %s', async (_what, raw, refused) => {
      // Its later part begins on the fifth day, and its sixth is changed alone.
      const popover = await open(() => calendar(alone(LAST, 5)), on(LAST, 0));
      await popover.save('THISANDFUTURE', {
        calendarId: ANNA.id,
        repeat: { kind: 'custom', raw },
      });
      if (refused) {
        await vi.waitFor(() => expect(popover.said()).toBe(DOUBLES));
        expect(popover.writes()).toEqual([]);
        return;
      }
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()[0]).toMatchObject({ event: { rrule: raw } });
    });

    it('counts no end written anew for another time, whose day is the same', async () => {
      const popover = await open(() => calendar(alone(LAST, 4)), on(LAST, 0));
      const at = (hour: number) => new Date(Date.UTC(2026, 10, 3, hour));
      await popover.save('THISANDFUTURE', {
        calendarId: ANNA.id,
        times: { allDay: false, start: at(17), end: at(18) },
      });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()[0]).toMatchObject({
        event: { rrule: expect.stringContaining('UNTIL=20261130T') },
      });
    });

    it('moves nothing where the event is gone and only another day has its name', async () => {
      const other = { ...row('2026-11-17', WEEKLY.rrule), recurrence_id: WEEKLY.recurrence_id };
      const popover = await open((path) => {
        const query = new URLSearchParams(path.split('?')[1]);
        return Date.parse(query.get('end')!) > Date.UTC(2026, 10, 17) ? [other] : [];
      });
      await popover.save('THISANDFUTURE', { calendarId: ANNA.id });
      await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
      expect(popover.callApi).toHaveBeenCalledTimes(2);
      expect(popover.writes()).toEqual([]);
    });
  });

  it('reads all it needs in one answer, all-day events too', async () => {
    const date = (day: string) => {
      const next = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
      return { start: { date: day }, end: { date: next } };
    };
    const rows = calendar(split).map((each, index) => ({
      ...each,
      ...date(`2026-${DAYS[index]}`),
    }));
    const entry = { ...on(split, 4), dtstart: '2026-12-01', dtend: '2026-12-02' };
    const popover = await open(() => rows, entry);
    await popover.save();
    await vi.waitFor(() => expect(popover.said()).toBe(BOUND));
    expect(popover.callApi).toHaveBeenCalledTimes(1);
  });

  describe('where an integration answers for 400 days at most', () => {
    const WEEK = 7 * 86400000;
    const asked = (path: string) => {
      const query = new URLSearchParams(path.split('?')[1]);
      return ['start', 'end'].map((name) => Date.parse(query.get(name)!));
    };
    /** Its Tuesdays from two years before the event on, cut as such an integration cuts them. */
    const capped = (path: string, rule: (weeks: number) => string | null) => {
      const [start, end] = asked(path);
      const until = Math.min(end, start + 400 * 86400000);
      return Array.from({ length: 210 }, (_, index) => index - 104).flatMap((weeks) => {
        const at = Date.UTC(2026, 10, 3, 16) + weeks * WEEK;
        const each = row(new Date(at).toISOString().slice(0, 10), rule(weeks));
        return at < until && at + 3600000 > start ? [each] : [];
      });
    };
    const spans = (popover: Awaited<ReturnType<typeof open>>) =>
      popover.callApi.mock.calls.map(([, path]) => {
        const [start, end] = asked(path);
        return Math.round((end - start) / 86400000);
      });

    it('saves a series that never changed', async () => {
      const popover = await open((path) => capped(path, () => WEEKLY.rrule));
      await popover.save();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toHaveLength(1);
      expect(spans(popover)).toEqual([806, 3]);
    });

    it.each<[string, (weeks: number) => string | null, string]>([
      ['its rule is another now', () => ENDED, CHANGED],
      ['it was changed alone since', (weeks) => (weeks ? WEEKLY.rrule : null), CHANGED],
      ['it begins a later part', (weeks) => (weeks < 0 ? ENDED : WEEKLY.rrule), BOUND],
    ])('writes nothing where %s', async (_what, rule, says) => {
      const popover = await open((path) => capped(path, rule));
      await popover.save();
      await vi.waitFor(() => expect(popover.said()).toBe(says));
      expect(popover.writes()).toEqual([]);
    });

    it('writes nothing where the event is in neither answer, or the second fails', async () => {
      let fails = false;
      const popover = await open(() => {
        if (fails && popover.callApi.mock.calls.length % 2 === 0) throw new Error('offline');
        return [row('2026-10-27')];
      });
      await popover.save();
      await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
      expect(popover.callApi).toHaveBeenCalledTimes(2);
      fails = true;
      await popover.save();
      await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED));
      expect(popover.writes()).toEqual([]);
    });

    /** A row at a day's 16:00, its place its own, named as every other day of its series is. */
    const alike = (day: string) => ({
      ...row(day, WEEKLY.rrule),
      recurrence_id: WEEKLY.recurrence_id,
      location: `Room ${day}`,
    });
    /** The rows of a calendar within the days asked for, the long answer cut where given. */
    const held = (path: string, rows: Array<ReturnType<typeof alike>>, cut = Infinity) => {
      const [start, end] = asked(path);
      return rows.filter(({ start: { dateTime } }) => {
        const at = Date.parse(dateTime);
        return at >= start && at < Math.min(end, start + cut * 86400000);
      });
    };

    it.each([
      ['several other days', ['2026-11-04', '2026-11-10', '2026-11-11'], Infinity, false],
      ['last year’s day alone', ['2025-11-03', '2026-11-04'], 400, false],
      ['last year’s day alone, and then the event', ['2025-11-03', '2026-11-03'], 400, true],
      // Moved there, and in both answers.
      ['the event alone, on another day', ['2026-11-04'], Infinity, true],
      // Only in the long answer, where it may as well be another day named as the event was.
      ['another day alone', ['2026-11-17'], Infinity, false],
    ])('tells the event where the long answer holds %s', async (_what, days, cut, writes) => {
      const popover = await open((path) => held(path, days.map(alike), cut), {
        location: undefined,
      });
      await popover.save();
      if (!writes) {
        await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
        expect(popover.writes()).toEqual([]);
        return;
      }
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toMatchObject([
        {
          event: {
            dtstart: `${days[days.length - 1]}T16:00:00Z`,
            location: `Room ${days[days.length - 1]}`,
          },
        },
      ]);
    });

    it('waits fifteen seconds for both answers together', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      onTestFinished(() => void vi.useRealTimers());
      const popover = await open(
        (path) =>
          new Promise((resolve) =>
            setTimeout(() => resolve(capped(path, () => WEEKLY.rrule)), 9000),
          ),
      );
      await popover.save();
      await vi.advanceTimersByTimeAsync(14900);
      expect(popover.said()).toBeUndefined();
      expect(popover.callApi).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(200);
      expect(popover.said()).toBe(UNCHECKED);
      await vi.advanceTimersByTimeAsync(9000);
      expect(popover.writes()).toEqual([]);
    });

    it('asks for the days around the event alone for a series named as a whole', async () => {
      const popover = await open(
        (path) =>
          capped(path, () => WEEKLY.rrule).map((each) => ({ ...each, recurrence_id: null })),
        { recurrence_id: undefined },
      );
      await popover.save(undefined);
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(spans(popover)).toEqual([3]);
    });
  });

  it('names the choice as its button does', async () => {
    const popover = await open(() => calendar(split), on(split, 0), {});
    popover.el.hass = {
      ...popover.el.hass!,
      localize: (key: string) => (key.endsWith('.this_event') ? 'Nur diesen Termin' : ''),
    } as Types.Hass;
    await popover.save();
    await vi.waitFor(() => expect(popover.said()).toContain('Choose Nur diesen Termin.'));
  });

  it.each([
    [undefined, -403, 403],
    ['FREQ=DAILY;COUNT=9', -403, 403],
    ['FREQ=YEARLY;INTERVAL=2', -732, 732],
    ['FREQ=MONTHLY;INTERVAL=18;BYDAY=1TU', -558, 558],
    ['FREQ=YEARLY;INTERVAL=40', -1827, 1827],
    // Past its end, where a part changed earlier goes on.
    ['FREQ=WEEKLY;UNTIL=20261130T160000;BYDAY=TU', -403, 403],
    ['INTERVAL=1;FREQ=WEEKLY;UNTIL=20290101T000000Z', -403, 797],
    ['FREQ=DAILY;UNTIL=20990101', -403, 1827],
  ])('asks for 13 months, or further where %s needs it', (storedRule, back, ahead) => {
    const start = new Date(Date.UTC(2026, 10, 3, 16));
    const end = new Date(Date.UTC(2026, 10, 3, 17));
    const days = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86400000);
    const span = partsWindow({ times: { allDay: false, start, end }, storedRule } as never);
    expect([days(start, span.start), days(end, span.end)]).toEqual([back, ahead]);
  });
});

describe('an event changed elsewhere while its details are open', () => {
  const SINGLE = { rrule: undefined, recurrence_id: undefined };
  const at = (day: string, hour: number) => ({
    start: { dateTime: `2026-${day}T${hour}:00:00+00:00` },
    end: { dateTime: `2026-${day}T${hour + 1}:00:00+00:00` },
  });
  /** The event as its calendar holds it: as it was opened, but for what is given. */
  const stored = (over: object = {}, entry: object = SINGLE) => ({
    ...WEEKLY,
    rrule: null,
    recurrence_id: null,
    ...at('11-03', 16),
    ...entry,
    ...over,
  });
  const time = (hour: number) => ({
    times: {
      allDay: false,
      start: new Date(Date.UTC(2026, 10, 3, hour)),
      end: new Date(Date.UTC(2026, 10, 3, hour + 1)),
    },
  });
  const OPENED = {
    summary: 'Swim',
    description: 'Bring goggles',
    location: 'Riverside Pool',
    dtstart: '2026-11-03T16:00:00Z',
    dtend: '2026-11-03T17:00:00Z',
  };
  type Edit = [what: string, here: object, wrote: object];
  /** Each field changed here, and what is written of it. */
  const here: Edit[] = [
    ['its title', { summary: 'Diving' }, { summary: 'Diving' }],
    ['its notes', { description: 'And a towel' }, { description: 'And a towel' }],
    ['its place', { location: 'Lake' }, { location: 'Lake' }],
    ['its time', time(18), { dtstart: '2026-11-03T18:00:00Z', dtend: '2026-11-03T19:00:00Z' }],
  ];
  /** Each field changed there, as the calendar answers and as it is written. */
  const there: Edit[] = [
    ['its title', { summary: 'Polo' }, { summary: 'Polo' }],
    ['its notes', { description: 'New: cap' }, { description: 'New: cap' }],
    ['its place', { location: null }, { location: '' }],
    [
      'its time',
      at('11-10', 11),
      { dtstart: '2026-11-10T11:00:00Z', dtend: '2026-11-10T12:00:00Z' },
    ],
  ];
  const kinds: Array<[string, object, string | undefined]> = [
    ['a single event', SINGLE, undefined],
    ['one occurrence', { rrule: WEEKLY.rrule, recurrence_id: WEEKLY.recurrence_id }, ''],
    [
      'all future events',
      { rrule: WEEKLY.rrule, recurrence_id: WEEKLY.recurrence_id },
      'THISANDFUTURE',
    ],
  ];
  const pairs = kinds.flatMap((kind) =>
    here.flatMap((mine) =>
      there
        .filter(([what]) => what !== mine[0])
        .map((theirs) => [kind[0], mine[0], theirs[0], kind, mine, theirs] as const),
    ),
  );

  it.each(pairs)(
    'writes %s with %s from here and %s from there',
    async (...[, , , kind, mine, theirs]) => {
      const [, entry, range] = kind;
      const popover = await open(() => [stored(theirs[1], entry)], entry);
      await popover.save(range, { summary: 'Swim', ...mine[1] });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toHaveLength(1);
      expect(popover.writes()[0].event).toMatchObject({ ...OPENED, ...theirs[2], ...mine[2] });
      // A series' day that isn't at its time any more is looked for once more, around that time.
      const again = range === 'THISANDFUTURE' && theirs[0] === 'its time';
      expect(popover.callApi).toHaveBeenCalledTimes(again ? 2 : 1);
    },
  );

  it.each([
    [here[0], there[0], 'Title'],
    [here[1], there[1], 'Notes'],
    [here[2], there[2], 'Location'],
    [here[3], there[3], 'Date and time'],
    [
      [
        'its end',
        { times: { ...time(16).times, end: new Date(Date.UTC(2026, 10, 3, 18)) } },
        { dtend: '2026-11-03T18:00:00Z' },
      ] as Edit,
      ['its end', { end: { dateTime: '2026-11-03T19:00:00+00:00' } }, {}] as Edit,
      'Date and time',
    ],
    [
      [
        'its repeat',
        { repeat: { kind: 'custom', raw: 'FREQ=WEEKLY;BYDAY=TU' } },
        { rrule: 'FREQ=WEEKLY;BYDAY=TU' },
      ] as Edit,
      there[3],
      'Date and time',
    ],
    [
      [
        'title and notes',
        { summary: 'Diving', description: 'And a towel' },
        { summary: 'Diving', description: 'And a towel' },
      ] as Edit,
      ['title and notes', { summary: 'Polo', description: 'New: cap' }, {}] as Edit,
      'Title and Notes',
    ],
  ])(
    'asks about what was changed in both, and then writes it as here: %j',
    async (mine, theirs, names) => {
      const popover = await open(() => [stored(theirs[1])], SINGLE);
      await popover.save(undefined, { summary: 'Swim', ...mine[1] });
      await vi.waitFor(() => expect(popover.question()).toBe(`Also changed elsewhere: ${names}.`));
      expect(popover.answers().map((button) => button.textContent!.trim())).toEqual([
        'Save my version',
        'Cancel',
      ]);
      expect(popover.said()).toBeUndefined();
      expect(popover.writes()).toEqual([]);
      popover.answers()[0].click();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toHaveLength(1);
      expect(popover.writes()[0].event).toMatchObject({ ...OPENED, ...mine[2] });
    },
  );

  it('asks again where something else stands there by the time it is answered', async () => {
    let now = stored({ summary: 'Coffee' });
    const popover = await open(() => [now], SINGLE);
    const asked = async (names: string, reads: number) => {
      await vi.waitFor(() => expect(popover.callApi).toHaveBeenCalledTimes(reads));
      await vi.waitFor(() => expect(popover.question()).toBe(`Also changed elsewhere: ${names}.`));
    };
    await popover.save(undefined, { summary: 'Lunch', location: 'Hall' });
    await asked('Title', 1);
    now = stored({ location: 'Lake' });
    popover.answers()[0].click();
    await asked('Location', 2);
    // What was answered about the title was about the last question.
    now = stored({ summary: 'Coffee', location: 'Lake' });
    popover.answers()[0].click();
    await asked('Title and Location', 3);
    now = stored({ summary: 'Coffee', location: 'Lake', description: 'New: cap' });
    popover.answers()[0].click();
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toHaveLength(1);
    expect(popover.writes()[0].event).toMatchObject({
      summary: 'Lunch',
      location: 'Hall',
      description: 'New: cap',
    });
  });

  it('forgets an answer not given: Cancel goes back, and Save asks once more', async () => {
    const popover = await open(() => [stored({ summary: 'Coffee' })], SINGLE);
    for (let times = 0; times < 2; times++) {
      await popover.save(undefined, { summary: 'Lunch' });
      await vi.waitFor(() => expect(popover.answers()).toHaveLength(2));
      popover.answers()[1].click();
      await popover.el.updateComplete;
      expect(popover.question()).toBeUndefined();
    }
    expect(popover.writes()).toEqual([]);
    expect(popover.closed).not.toHaveBeenCalled();
  });

  it('takes no Return held since the save for an answer', async () => {
    const popover = await open(() => [stored({ summary: 'Coffee' })], SINGLE);
    const key = (target: Element, repeat: boolean) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    popover.el._update({ summary: 'Lunch' });
    await popover.el.updateComplete;
    const title = popover.el.shadowRoot!.querySelector('textarea.title')!;
    expect(key(title, true)).toBe(true);
    await popover.el.updateComplete;
    expect(popover.callApi).not.toHaveBeenCalled();
    key(title, false);
    await vi.waitFor(() => expect(popover.answers()).toHaveLength(2));
    expect(popover.answers().map((button) => [key(button, true), key(button, false)])).toEqual([
      [true, false],
      [true, false],
    ]);
    // Return alone goes back rather than over someone's change.
    expect(popover.el.shadowRoot!.activeElement).toBe(popover.answers()[1]);
  });

  describe('where the card hears of it while the calendar is read', () => {
    const days = (from: string, until: string) => ({ start: new Date(from), end: new Date(until) });
    const DAY = days('2026-11-03T00:00:00Z', '2026-11-04T00:00:00Z');
    const LATER = days('2026-12-20T00:00:00Z', '2026-12-21T00:00:00Z');
    const WEEK = days('2026-11-23T00:00:00Z', '2026-11-30T00:00:00Z');
    const LATER_WEEKS = days('2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z');
    /** What a card showing that day is pushed: the event as it is now, or none there any more. */
    const pushed = (over: object | null) =>
      over
        ? [stored(over)].map(({ start, end, ...rest }) => ({
            ...rest,
            start: start.dateTime,
            end: end.dateTime,
            all_day: false,
          }))
        : [];

    /** Saves another place, the calendar's first answer being older than what is pushed meanwhile. */
    async function saveWhilePushed(over: object | null, then: () => unknown) {
      let push = (_message: unknown) => {};
      const connection = {
        connected: true,
        addEventListener: () => {},
        subscribeMessage: async (callback: typeof push) => {
          push = callback;
          return () => {};
        },
      };
      let reads = 0;
      const popover = await open(async () => {
        if (++reads > 1) return then();
        push({ events: pushed(over) });
        return [stored()];
      }, SINGLE);
      popover.el.hass = { ...popover.el.hass, connection } as unknown as Types.Hass;
      const release = Live.hold(popover.el.hass, BEN.id, DAY)!;
      onTestFinished(() => release(0));
      push({ events: pushed({}) });
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      return popover;
    }

    it.each(there.filter(([what]) => what !== 'its place'))(
      'reads it once more, and keeps %s from there',
      async (_, over, wrote) => {
        const popover = await saveWhilePushed(over, () => [stored(over)]);
        await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
        expect(popover.callApi).toHaveBeenCalledTimes(2);
        expect(popover.writes()).toHaveLength(1);
        expect(popover.writes()[0].event).toMatchObject({ ...OPENED, location: 'Lake', ...wrote });
      },
    );

    it.each([
      ['has another title', { summary: 'Polo' }],
      ['repeats', { rrule: 'FREQ=DAILY' }],
      ['is gone', null],
    ])('writes nothing where it %s and the second read fails, and saves later', async (_, over) => {
      let answers = false;
      const popover = await saveWhilePushed(over, () => {
        if (!answers) throw new Error('offline');
        return [stored({ summary: 'Polo' })];
      });
      await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED_ONE));
      expect(popover.writes()).toEqual([]);
      expect(popover.el._draft.location).toBe('Lake');
      answers = true;
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()[0].event).toMatchObject({ summary: 'Polo', location: 'Lake' });
    });

    it.each([
      ['repeats by then', { rrule: 'FREQ=DAILY' }],
      ['is gone by then', null],
    ])('writes nothing where it %s', async (_, over) => {
      const popover = await saveWhilePushed(over, () => (over ? [stored(over)] : []));
      await vi.waitFor(() => expect(popover.said()).toContain('changed or deleted elsewhere'));
      expect(popover.writes()).toEqual([]);
    });

    /** Has a card load or be pushed what is given, for some days or those of the read under way. */
    const hears = (events: object[], window: string | typeof DAY = DAY) => {
      const query = typeof window === 'string' && new URLSearchParams(window.split('?')[1]);
      Live.announceArrival(BEN.id, {
        window: query
          ? { start: new Date(query.get('start')!), end: new Date(query.get('end')!) }
          : (window as typeof DAY),
        events: events as Types.CalendarEventData[],
      });
    };
    const POLO = stored({ summary: 'Polo' });

    it.each<[string, (path: string) => void]>([
      [
        "an older load of another card's after a push",
        () => [[POLO], [stored()]].forEach((e) => hears(e)),
      ],
      ['the same days as the read', (path) => hears([POLO], path)],
      ['other days it was moved to', () => hears([stored(at('12-20', 10))], LATER)],
    ])('minds %s', async (_, meanwhile) => {
      let reads = 0;
      const popover = await open((path) => {
        if (++reads > 1) return [POLO];
        meanwhile(path);
        return [stored()];
      }, SINGLE);
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(reads).toBe(2);
      expect(popover.writes()[0].event).toMatchObject({ summary: 'Polo', location: 'Lake' });
    });

    it.each([
      ['answers', true],
      ['fails', false],
    ])(
      'never moves a series as one event after an older load, whose second read %s',
      async (_, ok) => {
        const daily = [3, 4, 5].map((day) => row(`2026-11-0${day}`, 'FREQ=DAILY;COUNT=3'));
        let reads = 0;
        const popover = await open(() => {
          if (++reads > 1 && !ok) throw new Error('offline');
          if (reads === 1) hears([stored()]);
          return daily;
        }, SINGLE);
        await popover.save(undefined, { summary: 'Swim', calendarId: ANNA.id });
        await vi.waitFor(() =>
          expect(popover.said()).toMatch(/couldn’t be checked|changed or deleted/),
        );
        expect(popover.writes()).toEqual([]);
      },
    );

    it("hears of it from another card's load as well", async () => {
      let reads = 0;
      const popover = await open(async (path) => {
        if (path.includes('start=2026-11-03') || ++reads > 1) return [POLO];
        await fetchEvents(popover.el.hass!, [{ entity: BEN.id }], DAY);
        return [stored()];
      }, SINGLE);
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(reads).toBe(2);
      expect(popover.writes()[0].event).toMatchObject({ summary: 'Polo', location: 'Lake' });
    });

    it('writes nothing on a press after a refusal whose read fails, nor on a first one', async () => {
      const daily = [3, 4, 5].map((day) => row(`2026-11-0${day}`, 'FREQ=DAILY;COUNT=3'));
      for (const first of [true, false]) {
        let answers = first;
        let reads = 0;
        const popover = await open(() => {
          reads++;
          if (!answers) {
            hears(daily.slice(0, 2), LATER_WEEKS);
            throw new Error('offline');
          }
          answers = false;
          hears([stored()]);
          return daily;
        }, SINGLE);
        const save = () => popover.save(undefined, { summary: 'Swim', calendarId: ANNA.id });
        for (const count of first ? [2, 3] : [1, 2]) {
          await save();
          await vi.waitFor(() => expect(reads).toBe(count));
          await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED_ONE));
          expect(popover.writes()).toEqual([]);
        }
        popover.el.remove();
      }
    });

    it.each([
      ['title', {}],
      ['calendar', { calendarId: ANNA.id }],
    ])('minds a part split off elsewhere before it writes a new %s', async (_, change) => {
      const days = ['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24'];
      const split = days.map((day) =>
        day < '2026-11-24' ? row(day, ENDED) : { ...row(day), summary: 'Coffee' },
      );
      let reads = 0;
      const popover = await open(() => {
        if (++reads > 1) return split;
        hears([split[3]], WEEK);
        return days.map((day) => row(day));
      });
      await popover.save('THISANDFUTURE', change);
      await vi.waitFor(() => expect(popover.said()).toBe(CHANGED));
      expect(reads).toBe(2);
      expect(popover.writes()).toEqual([]);
    });

    it('asks once about a series whose other days are only said for days not read', async () => {
      const popover = await open(() => {
        hears([row('2031-12-02')], days('2031-12-01T00:00:00Z', '2031-12-08T00:00:00Z'));
        return [row('2026-11-03'), row('2026-11-10')];
      });
      await popover.save();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.callApi).toHaveBeenCalledTimes(1);
    });

    it("minds only the occurrence saved, not its series' other days", async () => {
      const [, entry, range] = kinds[1];
      const popover = await open(() => {
        hears([stored({}, entry), row('2026-11-10', null)], LATER_WEEKS);
        return [stored({}, entry), row('2026-11-10')];
      }, entry);
      await popover.save(range, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.callApi).toHaveBeenCalledTimes(1);
    });

    /** Answers a long read for its first 400 days alone, as some integrations do. */
    const capped = (path: string, rows: ReturnType<typeof row>[]) => {
      const query = new URLSearchParams(path.split('?')[1]);
      const [from, until] = ['start', 'end'].map((name) => Date.parse(query.get(name)!));
      const last = Math.min(until, from + 400 * 86400000);
      return rows.filter(({ start }) => {
        const time = Date.parse(start.dateTime);
        return time >= from && time < last;
      });
    };

    it('reads a long answer without the event only once, and then the short one', async () => {
      const popover = await open((path) => {
        hears([row('2026-11-03')]);
        return capped(path, [row('2026-11-03'), row('2026-11-10')]);
      });
      await popover.save();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.callApi).toHaveBeenCalledTimes(2);
      expect(popover.writes()).toHaveLength(1);
    });

    it.each([
      ['a long answer without the event', true],
      ['an answer that disagrees, read again', false],
    ])('moves no series with a day only heard of as changed alone, during %s', async (_, short) => {
      const days = ['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24'].map((day) => row(day));
      let reads = 0;
      const popover = await open((path) => {
        if (++reads === 1) {
          const now = short ? days[0] : { ...days[0], location: 'Hall' };
          hears([now, { ...row('2026-11-24', null), summary: 'Coffee' }], LATER_WEEKS);
        }
        return short ? capped(path, days) : days;
      });
      await popover.save('THISANDFUTURE', { summary: 'Swim', calendarId: ANNA.id });
      await vi.waitFor(() => expect(popover.said()).toContain('could double a date'));
      expect(reads).toBe(2);
      expect(popover.writes()).toEqual([]);
    });

    it("isn't held up by another event's row that says nothing", async () => {
      const junk = { uid: 'junk', summary: 'Missing start' };
      const popover = await open(() => {
        hears([junk, stored()]);
        return [junk, stored()];
      }, SINGLE);
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toHaveLength(1);
    });

    it('stays usable where reading it fails in any other way', async () => {
      const popover = await open(() => {
        const broken = Object.defineProperty({ uid: WEEKLY.uid }, 'start', {
          get: () => {
            throw new Error('broken');
          },
        });
        hears([broken]);
        return [stored()];
      }, SINGLE);
      await popover.save(undefined, { summary: 'Swim', location: 'Lake' });
      await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED_ONE));
      expect(popover.writes()).toEqual([]);
    });

    it('reads it once where what is pushed says the same', async () => {
      const popover = await saveWhilePushed({}, () => []);
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.callApi).toHaveBeenCalledTimes(1);
    });
  });

  it('asks which occurrences first, and writes those it was asked about', async () => {
    const [, entry] = kinds[1];
    const popover = await open(() => [stored({ summary: 'Coffee' }, entry)], entry);
    await popover.save('THISANDFUTURE', { summary: 'Lunch' });
    await vi.waitFor(() => expect(popover.question()).toBe('Also changed elsewhere: Title.'));
    popover.answers()[0].click();
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toMatchObject([
      { recurrence_range: 'THISANDFUTURE', event: { summary: 'Lunch' } },
    ]);
  });

  it.each([undefined, null, ''])('finds an event whose occurrence reads %j', async (none) => {
    const popover = await open(() => [stored({ location: 'Lake' })], {
      rrule: none,
      recurrence_id: none,
    } as never);
    await popover.save(undefined, { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()[0].event).toMatchObject({ summary: 'Diving', location: 'Lake' });
  });

  it('says nothing where both changed it to the same', async () => {
    const popover = await open(() => [stored({ summary: 'Diving' })], SINGLE);
    await popover.save(undefined, { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()[0].event).toMatchObject({ ...OPENED, summary: 'Diving' });
  });

  it('writes no version of mine without an answer, and asks once more with the next', async () => {
    let answers = true;
    const rows = [stored({ summary: 'Polo', description: 'New: cap' })];
    const popover = await open(() => {
      if (!answers) throw new Error('offline');
      return rows;
    }, SINGLE);
    await popover.save(undefined, { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.answers()).toHaveLength(2));
    answers = false;
    popover.answers()[0].click();
    await vi.waitFor(() => expect(popover.said()).toBe(UNCHECKED_ONE));
    expect(popover.writes()).toEqual([]);
    answers = true;
    await popover.save(undefined, { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.question()).toBe('Also changed elsewhere: Title.'));
  });

  it.each([
    ['is gone', []],
    ['repeats now, with no occurrence named', [stored({ rrule: 'FREQ=DAILY' })]],
    ['has no readable time', [stored({ start: {}, end: {} })]],
  ])('writes nothing where a single event %s, and has the card read again', async (_what, rows) => {
    const popover = await open(() => rows, SINGLE);
    await popover.save(undefined);
    await vi.waitFor(() =>
      expect(popover.said()).toBe(
        'This event was changed or deleted elsewhere. This change wasn’t saved.',
      ),
    );
    expect(popover.writes()).toEqual([]);
    expect(popover.updated).toHaveBeenCalledExactlyOnceWith(BEN.id);
  });

  it('writes an occurrence whose rule went as it was changed alone there', async () => {
    const [, entry] = kinds[1];
    const popover = await open(() => [stored({ rrule: null, location: 'Lake' }, entry)], entry);
    await popover.save('', { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()[0].event).toMatchObject({ summary: 'Diving', location: 'Lake' });
    expect(popover.writes()[0].event).not.toHaveProperty('rrule');
  });

  it('copies an event to another calendar as it stands now', async () => {
    const popover = await open(() => [stored({ description: 'New: cap' })], SINGLE);
    await popover.save(undefined, { calendarId: ANNA.id });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toMatchObject([
      { type: 'calendar/event/create', event: { summary: 'Swim lesson', description: 'New: cap' } },
      { type: 'calendar/event/delete' },
    ]);
  });

  it.each<[string, object, string | undefined]>([
    ['a single event', SINGLE, undefined],
    ['one occurrence', { rrule: WEEKLY.rrule, recurrence_id: WEEKLY.recurrence_id }, ''],
  ])(
    'writes nothing once %s was gone, until an answer holds it again',
    async (_what, entry, range) => {
      let answer: () => unknown[] = () => [];
      const popover = await open(() => answer(), entry);
      const save = () => popover.save(range, { calendarId: ANNA.id });
      const refused = async (reads: number, said: string) => {
        await save();
        await vi.waitFor(() => expect(popover.callApi).toHaveBeenCalledTimes(reads));
        await vi.waitFor(() => expect(popover.said()).toContain(said));
        expect(popover.writes()).toEqual([]);
      };
      await refused(1, 'changed or deleted elsewhere');
      answer = () => {
        throw new Error('offline');
      };
      await refused(2, UNCHECKED_ONE);
      await refused(3, UNCHECKED_ONE);
      answer = () => [stored({}, entry)];
      await save();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toHaveLength(2);
    },
  );

  it.each([
    ['at one time', [stored({ location: 'Lake' }), stored()], false],
    ['at one time, the same in all', [stored(), stored()], true],
    // The day pressed repeats otherwise now, and another still as it did.
    [
      'on several days',
      [stored({ rrule: 'FREQ=DAILY' }), stored({ ...at('11-10', 16), location: 'Lake' })],
      false,
    ],
  ])('takes none for the event where several rows are named alike %s', async (_, rows, writes) => {
    const popover = await open(() => rows, SINGLE);
    await popover.save(undefined, { summary: 'Diving' });
    if (writes) {
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()[0].event).toMatchObject({ ...OPENED, summary: 'Diving' });
      return;
    }
    await vi.waitFor(() => expect(popover.said()).toContain('changed or deleted elsewhere'));
    expect(popover.writes()).toEqual([]);
  });

  it.each([
    ['keeps the spaces of a title taken from there', '  Polo ', 'Swim', '  Polo '],
    ['keeps none typed here around one', 'Swim', ' Diving  ', 'Diving'],
  ])('%s', async (_what, theirs, mine, wrote) => {
    const popover = await open(() => [stored({ summary: theirs })], SINGLE);
    await popover.save(undefined, { summary: mine, location: 'Lake' });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()[0].event).toMatchObject({ summary: wrote, location: 'Lake' });
  });

  it.each([
    ['a timed event', SINGLE],
    ['an all-day event', { ...SINGLE, dtstart: '2026-11-03', dtend: '2026-11-04' }],
  ])('looks for %s through the 31st day either side', async (_what, entry) => {
    const popover = await open(() => [], entry);
    await popover.save(undefined);
    const query = new URLSearchParams(popover.callApi.mock.calls[0][1].split('?')[1]);
    expect(Date.parse(query.get('start')!)).toBeLessThanOrEqual(Date.UTC(2026, 9, 3, 16));
    expect(Date.parse(query.get('end')!)).toBeGreaterThanOrEqual(Date.UTC(2026, 11, 5));
  });

  it.each<[what: string, over: object, wrote: object | undefined]>([
    ['place', { location: 'Lake' }, { ...OPENED, summary: 'Diving', location: 'Lake' }],
    ['time', at('11-04', 9), undefined],
  ])(
    'takes no other day for the event where days are named alike and its %s changed',
    async (_what, over, wrote) => {
      const days = [stored(at('10-27', 16)), stored(over), stored(at('11-10', 16))];
      const popover = await open(() => days, SINGLE);
      await popover.save(undefined, { summary: 'Diving' });
      if (wrote) {
        await vi.waitFor(() => expect(popover.writes()).toHaveLength(1));
        expect(popover.writes()[0].event).toMatchObject(wrote);
        return;
      }
      await vi.waitFor(() => expect(popover.said()).toContain('changed or deleted elsewhere'));
      expect(popover.writes()).toEqual([]);
    },
  );

  it('merges an all-day event by its days', async () => {
    const entry = { ...SINGLE, dtstart: '2026-11-03', dtend: '2026-11-04' };
    const days = { start: { date: '2026-11-05' }, end: { date: '2026-11-07' } };
    const popover = await open(() => [stored(days)], entry);
    await popover.save(undefined, { summary: 'Diving' });
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()[0].event).toMatchObject({
      summary: 'Diving',
      dtstart: '2026-11-05',
      dtend: '2026-11-07',
    });
  });
});

/** Cancel, Escape, Back and a press outside while Save waits for the calendar's answer. */
describe('a save stopped while its calendar is asked', () => {
  const SINGLE = { rrule: undefined, recurrence_id: undefined };
  const single = (over: object = {}) => ({
    ...row('2026-11-03', null),
    recurrence_id: null,
    description: WEEKLY.description,
    location: WEEKLY.location,
    ...over,
  });
  const theirs = () => single({ summary: 'Polo' });
  const settled = async () => {
    for (let turn = 0; turn < 60; turn++) await Promise.resolve();
  };

  /** Opens an event with another title typed, its calendar answering only when told to. */
  async function edited(
    entry: Partial<PopoverParams['entry']> = SINGLE,
    params: Partial<PopoverParams> = {},
  ) {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    onTestFinished(() => {
      if (!vi.isFakeTimers()) return;
      vi.advanceTimersByTime(1000);
      vi.useRealTimers();
    });
    const asked: Array<{ answer: (rows: unknown) => void; fail: (reason: unknown) => void }> = [];
    const popover = await open(
      () => new Promise((answer, fail) => asked.push({ answer, fail })),
      entry,
      params,
    );
    const { el } = popover;
    const root = el.shadowRoot!;
    const dialog = root.querySelector('dialog')!;
    const title = () => root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    const type = async (words: string) => {
      title().focus();
      title().value = words;
      title().dispatchEvent(new Event('input'));
      await el.updateComplete;
    };
    const shown = (name: string) =>
      [...root.querySelectorAll('button')].filter((each) => each.textContent?.trim() === name);
    /** One press of a pointer, or a key's with no count, as a browser sends it. */
    const press = async (target: Element, { detail = 1, clientX = 200, later = 600 } = {}) => {
      const init = { bubbles: true, composed: true, cancelable: true, clientX, clientY: 400 };
      if (detail) {
        for (const kind of ['pointerdown', 'pointerup']) {
          target.dispatchEvent(new PointerEvent(kind, { ...init, isPrimary: true }));
        }
      }
      target.dispatchEvent(new MouseEvent('click', { ...init, detail }));
      await settled();
      vi.advanceTimersByTime(later);
      await settled();
    };
    const button = (name: string) => {
      const [found] = shown(name);
      if (!found) throw new Error(`No button "${name}"`);
      return found;
    };
    const escape = async () => {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      await settled();
    };
    /** Answers which occurrences a repeating event's change covers. */
    const choose = async (name: string) => {
      const labels = [...root.querySelectorAll('.ask label')];
      labels
        .find((label) => label.textContent?.trim() === name)!
        .querySelector('input')!
        .click();
      await settled();
      await press(button('Save'));
    };
    const waits = () => ['.spinner', '.cancel'].every((each) => root.querySelector(each) !== null);
    /** Whether the draft is back as before Save, nothing said, asked or sent. */
    const isBack = () => {
      expect(waits()).toBe(false);
      expect(root.querySelector('.spinner, .ask, [role="alert"], [inert]')).toBeNull();
      expect(title().value).toBe('Diving');
      expect(shown('Save')).toHaveLength(1);
      expect(popover.closed).not.toHaveBeenCalled();
      expect(popover.writes()).toEqual([]);
    };
    await settled();
    await type('Diving');
    vi.advanceTimersByTime(600);
    return {
      ...popover,
      asked,
      root,
      dialog,
      title,
      type,
      button,
      press,
      escape,
      choose,
      waits,
      isBack,
    };
  }
  type Edited = Awaited<ReturnType<typeof edited>>;

  const answers: Array<[string, (asked: Edited['asked'][number]) => void]> = [
    ['the event', ({ answer }) => answer([single()])],
    ['the event changed there too', ({ answer }) => answer([theirs()])],
    ['no such event', ({ answer }) => answer([])],
    ['nothing it can use', ({ fail }) => fail(new Error('offline'))],
  ];

  it.each(answers)('does nothing once its calendar answers with %s', async (_, answer) => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    expect(popover.waits()).toBe(true);
    await popover.press(popover.button('Cancel'));
    popover.isBack();
    answer(popover.asked[0]);
    await settled();
    popover.isBack();
    expect(popover.updated).not.toHaveBeenCalled();
    expect(popover.asked).toHaveLength(1);
    await popover.press(popover.button('Cancel'));
    expect(popover.closed).toHaveBeenCalledTimes(1);
    expect(popover.writes()).toEqual([]);
  });

  const ways: Array<[string, (popover: Edited) => unknown]> = [
    ['Cancel', ({ press, button }) => press(button('Cancel'))],
    ['Cancel by a key', ({ press, button }) => press(button('Cancel'), { detail: 0 })],
    ['Escape', ({ escape }) => escape()],
    ['a press outside', ({ press, dialog }) => press(dialog)],
    ["Home Assistant's Back", ({ el }) => el.closeDialog()],
    ['its own Back', ({ press, root }) => press(root.querySelector('.details-back')!)],
    ['the browser closing it', ({ dialog }) => dialog.close()],
  ];

  it.each(ways)('stops for %s, and closes for the next', async (_, leave) => {
    const popover = await edited(SINGLE, { attach: () => () => undefined });
    popover.button('Save').focus();
    await popover.press(popover.button('Save'));
    await leave(popover);
    await settled();
    popover.isBack();
    expect(popover.dialog.open).toBe(true);
    expect(popover.root.activeElement).not.toBeNull();
    popover.asked[0].answer([single()]);
    await settled();
    popover.isBack();
    await leave(popover);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toEqual([]);
  });

  it('puts the focus back where Save was pressed from', async () => {
    const popover = await edited();
    const { root, title } = popover;
    expect(root.activeElement).toBe(title());
    title().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    await settled();
    expect(popover.waits()).toBe(true);
    title().blur();
    await popover.escape();
    expect(root.activeElement).toBe(title());
  });

  it('leaves the focus on Save after a press outside, which had moved it to the dialog', async () => {
    const popover = await edited();
    popover.button('Save').focus();
    await popover.press(popover.button('Save'));
    popover.dialog.tabIndex = -1;
    popover.dialog.focus();
    expect(popover.root.activeElement).toBe(popover.dialog);
    await popover.press(popover.dialog);
    expect(popover.root.activeElement).toBe(popover.button('Save'));
  });

  it.each([
    ['before', [0, 1]],
    ['after', [1, 0]],
  ])('writes once where it is saved again and answered %s the first', async (_, order) => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    await popover.press(popover.button('Cancel'));
    await popover.type('Polo');
    await popover.press(popover.button('Save'));
    expect(popover.asked).toHaveLength(2);
    // Answered first, the save stopped neither writes nor ends the wait of the one under way.
    popover.asked[order[0]].answer([single()]);
    await settled();
    expect(popover.waits()).toBe(order[0] === 0);
    popover.asked[order[1]].answer([single()]);
    await settled();
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toMatchObject([{ event: { summary: 'Polo' } }]);
  });

  /** Opens another event in the same popover, as Home Assistant does. */
  const openPiano = ({ el, updated }: Edited) =>
    el.showDialog({
      mode: 'event',
      calendarId: ANNA.id,
      entry: { ...WEEKLY, ...SINGLE, summary: 'Piano', uid: 'u-piano' },
      canEdit: true,
      canDelete: true,
      calendars: [ANNA],
      language: 'en',
      hour24: true,
      dark: false,
      updated,
    } as PopoverParams);

  it('stops no save of the event before from the one opened over it', async () => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    openPiano(popover);
    await settled();
    expect(popover.waits()).toBe(false);
    expect(popover.root.querySelector('[inert]')).toBeNull();
    vi.advanceTimersByTime(600);
    await popover.escape();
    expect(popover.closed).toHaveBeenCalledTimes(1);
    popover.asked[0].answer([single()]);
    await settled();
    expect(popover.writes()).toMatchObject([{ uid: WEEKLY.uid, event: { summary: 'Diving' } }]);
  });

  it.each(answers)('leaves the event opened next alone, answered with %s', async (_, answer) => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    await popover.press(popover.button('Cancel'));
    await popover.press(popover.button('Cancel'));
    expect(popover.closed).toHaveBeenCalledTimes(1);
    openPiano(popover);
    await settled();
    await popover.type('Violin');
    vi.advanceTimersByTime(600);
    await popover.press(popover.button('Save'));
    answer(popover.asked[0]);
    await settled();
    expect(popover.waits()).toBe(true);
    expect(popover.title().value).toBe('Violin');
    expect(popover.said()).toBeUndefined();
    expect(popover.question()).toBeUndefined();
    expect(popover.updated).not.toHaveBeenCalled();
    expect(popover.writes()).toEqual([]);
  });

  it('takes no second press meant for Save for one that stops it', async () => {
    const popover = await edited();
    await popover.press(popover.button('Save'), { later: 90 });
    // The second of a quick pair drifts onto Cancel, or off the panel.
    await popover.press(popover.button('Cancel'), { clientX: 164, later: 90 });
    await popover.press(popover.dialog, { clientX: 260, later: 90 });
    expect(popover.waits()).toBe(true);
    expect(popover.asked).toHaveLength(1);
    vi.advanceTimersByTime(600);
    await popover.press(popover.button('Cancel'));
    popover.isBack();
  });

  it('takes no Escape held down for the next', async () => {
    const popover = await edited();
    const escape = (repeat: boolean) => {
      const init = { key: 'Escape', repeat, bubbles: true, composed: true, cancelable: true };
      const ev = new KeyboardEvent('keydown', init);
      popover.title().dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    expect([escape(false), escape(true)]).toEqual([false, true]);
  });

  it('takes no Return held down for a press of Cancel, or of Save again', async () => {
    const popover = await edited();
    const held = (name: string, repeat: boolean) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      popover.button(name).dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    await popover.press(popover.button('Save'), { detail: 0 });
    expect([held('Cancel', true), held('Cancel', false)]).toEqual([true, false]);
    await popover.press(popover.button('Cancel'), { detail: 0 });
    expect([held('Cancel', true), held('Save', true)]).toEqual([true, true]);
  });

  it.each([
    ['Close', {}],
    ['its own Back', { attach: () => () => undefined }],
  ])('takes no Return held down on %s for a second press', async (_, params) => {
    const popover = await edited(SINGLE, params);
    await popover.press(popover.button('Save'));
    const exit = popover.root.querySelector<HTMLElement>('.details-exit')!;
    /** Return as a browser sends it: a keydown, and its click where nothing took it. */
    const enter = async (repeat: boolean) => {
      const init = { key: 'Enter', repeat, bubbles: true, composed: true, cancelable: true };
      if (exit.dispatchEvent(new KeyboardEvent('keydown', init))) exit.click();
      await settled();
      vi.advanceTimersByTime(600);
    };
    await enter(false);
    popover.isBack();
    await enter(true);
    await enter(true);
    popover.isBack();
    await enter(false);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
  });

  it('leaves Return held down in the notes to write its lines', async () => {
    const popover = await edited();
    const init = { key: 'Enter', repeat: true, bubbles: true, cancelable: true };
    const field = document.createElement('textarea');
    popover.dialog.append(field);
    expect(field.dispatchEvent(new KeyboardEvent('keydown', init))).toBe(true);
    field.remove();
  });

  it('puts the focus on Save where a press on it had left it on the dialog', async () => {
    const popover = await edited();
    popover.dialog.tabIndex = -1;
    popover.dialog.focus();
    await popover.press(popover.button('Save'));
    expect(popover.root.activeElement).toBe(popover.dialog);
    await popover.escape();
    expect(popover.root.activeElement).toBe(popover.button('Save'));
  });

  it.each([
    ['Cancel', ({ button }: Edited) => button('Cancel')],
    ['outside', ({ dialog }: Edited) => dialog],
  ])('keeps the draft through a double press on %s', async (_, target) => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    await popover.press(target(popover), { later: 90 });
    await popover.press(target(popover));
    popover.isBack();
  });

  const FUTURE = 'This and all future events';

  /**
   * A press in its two halves, with what happens between them. It is up on what stands there by
   * then, which may be drawn anew, as WebKit has a finger's click.
   */
  type Half = (target: () => Element) => [down: () => void, up: () => void];
  const pointer: Half = (target) => {
    const init = { bubbles: true, composed: true, cancelable: true, isPrimary: true };
    return [
      () => target().dispatchEvent(new PointerEvent('pointerdown', init)),
      () => {
        target().dispatchEvent(new PointerEvent('pointerup', init));
        target().dispatchEvent(new MouseEvent('click', { ...init, detail: 1 }));
      },
    ];
  };
  const space: Half = (target) => {
    const init = { key: ' ', bubbles: true, composed: true, cancelable: true };
    return [
      () => target().dispatchEvent(new KeyboardEvent('keydown', init)),
      () => {
        target().dispatchEvent(new KeyboardEvent('keyup', init));
        target().dispatchEvent(new MouseEvent('click', { ...init, detail: 0 }));
      },
    ];
  };
  const targets: Array<[string, (popover: Edited) => Element]> = [
    ['Cancel', ({ button }) => button('Cancel')],
    ['Close', ({ root }) => root.querySelector('.details-exit:not(.details-back)')!],
    ['its own Back', ({ root }) => root.querySelector('.details-back')!],
    ['the backdrop', ({ dialog }) => dialog],
  ];
  const presses = [
    ...targets.map(([on, target]) => ['a pointer', on, pointer, target] as const),
    ...targets.slice(0, 3).map(([on, target]) => ['Space', on, space, target] as const),
  ];

  describe.each(presses)('%s down on %s', (by, on, half, target) => {
    const attach = on === 'its own Back' ? { attach: () => () => undefined } : {};
    const start = async () => {
      const popover = await edited(SINGLE, attach);
      await popover.press(popover.button('Save'));
      return popover;
    };

    it('does nothing where the read failed before it is up, and a new press closes', async () => {
      const popover = await start();
      const [down, up] = half(() => target(popover));
      down();
      popover.asked[0].fail(new Error('offline'));
      await settled();
      expect(popover.said()).toBe(UNCHECKED_ONE);
      up();
      await settled();
      expect(popover.closed).not.toHaveBeenCalled();
      expect(popover.title().value).toBe('Diving');
      vi.advanceTimersByTime(600);
      const [again, done] = half(() => target(popover));
      again();
      done();
      await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
      expect(popover.writes()).toEqual([]);
    });

    it('stops the save where the calendar is still asked as it is up', async () => {
      const popover = await start();
      const [down, up] = half(() => target(popover));
      down();
      up();
      await settled();
      popover.isBack();
    });

    it('stops no save begun since, and keeps a draft whose write failed under it', async () => {
      const popover = await start();
      const [down, up] = half(() => target(popover));
      down();
      await popover.escape();
      // Saved again by the other of the two, so the press under way stays the last of its kind.
      await popover.press(popover.button('Save'), { detail: by === 'Space' ? 1 : 0, later: 0 });
      expect(popover.asked).toHaveLength(2);
      up();
      await settled();
      expect(popover.waits()).toBe(true);

      vi.advanceTimersByTime(600);
      const [press, release] = half(() => target(popover));
      press();
      popover.callWS.mockRejectedValue({ message: 'Read-only' });
      popover.asked[1].answer([single()]);
      await settled();
      expect(popover.said()).toContain('Read-only');
      release();
      await settled();
      expect(popover.closed).not.toHaveBeenCalled();
      expect(popover.title().value).toBe('Diving');
      expect(popover.writes()).toHaveLength(1);
    });
  });

  /** Space where no click comes of it, each with where it goes down and comes up. */
  const unpressed: Array<[string, (popover: Edited) => void]> = [
    [
      'on the dialog itself, which WebKit focuses',
      ({ dialog }) => {
        const [down] = space(() => dialog);
        down();
        dialog.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
      },
    ],
    [
      'on Cancel, the focus gone before it is up',
      ({ button, root }) => {
        button('Cancel').focus();
        space(() => button('Cancel'))[0]();
        root.querySelector<HTMLElement>('.details-exit')!.focus();
      },
    ],
    [
      'on Cancel, which presses nothing',
      ({ button }) => {
        space(() => button('Cancel'))[0]();
        button('Cancel').dispatchEvent(
          new KeyboardEvent('keyup', { key: ' ', bubbles: true, composed: true }),
        );
        vi.advanceTimersByTime(0);
      },
    ],
  ];

  it.each(unpressed)('takes no later click for that of a Space %s', async (_, press) => {
    const popover = await edited();
    await popover.press(popover.button('Save'));
    press(popover);
    await popover.escape();
    popover.isBack();
    // A click no pointer made, as a screen reader's.
    popover.root.querySelector<HTMLElement>('button.cell.time')!.click();
    await settled();
    expect(popover.root.querySelector('.cell.time.open')).not.toBeNull();

    await popover.press(popover.button('Save'));
    press(popover);
    await popover.escape();
    await popover.press(popover.button('Save'));
    popover.button('Cancel').click();
    await settled();
    popover.isBack();
    popover.asked.forEach(({ answer }) => answer([single()]));
    await settled();
    expect(popover.writes()).toEqual([]);
  });

  it('keeps a draft whose write failed under a press outside, begun while it was written', async () => {
    const popover = await edited();
    let fail!: (reason: unknown) => void;
    await popover.press(popover.button('Save'));
    popover.callWS.mockImplementation(() => new Promise((_, reject) => (fail = reject)));
    popover.asked[0].answer([single()]);
    await settled();
    const [down, up] = pointer(() => popover.dialog);
    down();
    fail({ message: 'Read-only' });
    await settled();
    up();
    await settled();
    expect(popover.closed).not.toHaveBeenCalled();
    expect(popover.title().value).toBe('Diving');
  });

  it.each([
    ['a series, whose long answer lacks it', {}],
    ['one event, whose answer differs from a push', SINGLE],
  ])('starts no read once stopped at any turn after the first: %s', async (_, entry) => {
    const run = async (stopAt: number) => {
      const popover = await edited(entry);
      await popover.press(popover.button('Save'));
      if (entry !== SINGLE) await popover.choose(FUTURE);
      else {
        const window = { start: new Date('2026-11-01'), end: new Date('2026-12-01') };
        Live.announceArrival(BEN.id, { window, events: [theirs()] } as never);
      }
      popover.asked[0].answer(entry === SINGLE ? [single()] : []);
      let turn = 0;
      for (; turn < 60 && popover.asked.length === 1; turn++) {
        if (turn === stopAt) popover.el.closeDialog();
        await Promise.resolve();
      }
      const reads = popover.asked.length;
      popover.el.remove();
      return { turn, reads };
    };
    const { turn, reads } = await run(Infinity);
    expect(reads).toBe(2);
    for (let stopAt = 0; stopAt < turn; stopAt++) {
      expect((await run(stopAt)).reads, `stopped at turn ${stopAt}`).toBe(1);
    }
  });

  /** Every kind of save, up to where it asks the calendar. */
  const kinds: Array<[string, () => Promise<Edited>, unknown, writes: number]> = [
    [
      'one event',
      async () => {
        const popover = await edited();
        await popover.press(popover.button('Save'));
        return popover;
      },
      [single()],
      1,
    ],
    [
      'a series',
      async () => {
        const popover = await edited({});
        await popover.press(popover.button('Save'));
        await popover.choose(FUTURE);
        return popover;
      },
      [row('2026-11-03')],
      1,
    ],
    [
      'a move to another calendar',
      async () => {
        const popover = await edited();
        popover.el._update({ calendarId: ANNA.id });
        await settled();
        await popover.press(popover.button('Save'));
        return popover;
      },
      [single()],
      2,
    ],
    [
      'my version',
      async () => {
        const popover = await edited();
        await popover.press(popover.button('Save'));
        popover.asked.shift()!.answer([theirs()]);
        await settled();
        vi.advanceTimersByTime(600);
        await popover.press(popover.button('Save my version'));
        return popover;
      },
      [theirs()],
      1,
    ],
  ];

  it.each(kinds)('stops %s, which then reads and writes nothing more', async (_, start, rows) => {
    const popover = await start();
    expect(popover.waits()).toBe(true);
    expect(popover.asked).toHaveLength(1);
    await popover.press(popover.button('Cancel'));
    popover.isBack();
    popover.asked[0].answer(rows);
    await settled();
    popover.isBack();
    expect(popover.asked).toHaveLength(1);
  });

  it.each(kinds)('holds %s once its first write is sent', async (_, start, rows, count) => {
    const popover = await start();
    let written!: () => void;
    const write = vi.fn(() => new Promise<void>((resolve) => (written = resolve)));
    popover.el.hass = { ...popover.el.hass, callWS: write } as unknown as Types.Hass;
    // The save took Home Assistant as it was when Save was pressed.
    popover.callWS.mockImplementation(write);
    popover.asked[0].answer(rows);
    await settled();
    expect(write).toHaveBeenCalledTimes(1);
    expect(popover.root.querySelector('.foot')!.children).toHaveLength(1);
    expect(popover.root.querySelector('.foot > .spinner')).not.toBeNull();
    expect(popover.root.querySelector('.panel')!.hasAttribute('inert')).toBe(true);
    await popover.escape();
    await popover.press(popover.dialog);
    expect(popover.el.closeDialog()).toBe(false);
    popover.dialog.close();
    expect(popover.dialog.open).toBe(true);
    expect(popover.closed).not.toHaveBeenCalled();
    for (let done = 0; done < count; done++) {
      written();
      await settled();
    }
    expect(popover.closed).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(count);
  });

  it('keeps Cancel, and the question it was pressed in, where they were', async () => {
    const popover = await edited({});
    await popover.press(popover.button('Save'));
    const cancel = popover.button('Cancel');
    const save = popover.button('Save');
    await popover.choose(FUTURE);
    expect(popover.button('Cancel')).toBe(cancel);
    // Unseen, it still takes its room beside Cancel, and the spinner none.
    expect(popover.button('Save')).toBe(save);
    expect(save.style.visibility).toBe('hidden');
    expect(cancel.style.visibility).toBe('');
    expect(popover.root.querySelector<HTMLElement>('.spinner')!.style.position).toBe('absolute');
    expect(popover.root.querySelector('.ask')!.closest('[inert]')).not.toBeNull();
    expect(cancel.closest('[inert]')).toBeNull();
  });

  it('leaves no timer running and nothing listening', async () => {
    const overhear = Live.overhear;
    let listening = 0;
    const spy = vi.spyOn(Live, 'overhear').mockImplementation((id, listener) => {
      const release = overhear(id, listener);
      listening++;
      return () => {
        listening--;
        release();
      };
    });
    onTestFinished(() => spy.mockRestore());
    const popover = await edited();
    const timers = vi.getTimerCount();
    await popover.press(popover.button('Save'));
    expect(vi.getTimerCount()).toBeGreaterThan(timers);
    expect(listening).toBe(1);
    await popover.escape();
    expect(vi.getTimerCount()).toBe(timers);
    expect(listening).toBe(0);
  });

  it('closes on Cancel once the event was hidden meanwhile, writing nothing', async () => {
    let hide!: () => void;
    const popover = await edited(SINGLE, {
      watch: (close) => {
        hide = close;
        return () => undefined;
      },
    });
    await popover.press(popover.button('Save'));
    hide();
    await settled();
    expect(popover.waits()).toBe(true);
    await popover.press(popover.button('Cancel'));
    expect(popover.closed).toHaveBeenCalledTimes(1);
    popover.asked[0].answer([single()]);
    await settled();
    expect(popover.writes()).toEqual([]);
  });
});
