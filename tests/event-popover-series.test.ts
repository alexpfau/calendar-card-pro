import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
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
  readonly updateComplete: Promise<boolean>;
  _draft: Draft;
  _update(changes: object): void;
  _requestClose(mode: 'save', range?: string): boolean;
};

/** Opens an event's details; `answer` is what its calendar says once it is saved. */
async function open(
  answer: () => unknown,
  entry: Partial<PopoverParams['entry']> = {},
  params: Partial<PopoverParams> = {},
) {
  const callWS = vi.fn(async (message: Record<string, unknown>) => {
    if (message.type === 'map_tiles/access_token') throw { code: 'unknown_command' };
  });
  const callApi = vi.fn(async (_method: string, _path: string) => answer());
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
  return { el, callApi, updated, closed, save, writes, said };
}

const CHANGED = 'This series was changed elsewhere. This change wasn’t saved.';
const UNCHECKED = 'This series couldn’t be checked, so nothing was saved. Please try again.';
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
    // One occurrence writes over nobody's change.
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

  it.each([
    ['one occurrence', {}, ''],
    ['a single event', { rrule: undefined, recurrence_id: undefined }, undefined],
  ])('asks nothing for %s', async (_what, entry, range) => {
    const popover = await open(() => [], entry);
    await popover.save(range as string);
    await vi.waitFor(() => expect(popover.closed).toHaveBeenCalledTimes(1));
    expect(popover.writes()).toHaveLength(1);
    expect(popover.callApi).not.toHaveBeenCalled();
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

  it('waits fifteen seconds for an answer, and never writes on a later one', async () => {
    let answer!: (rows: unknown) => void;
    const popover = await open(() => new Promise((resolve) => (answer = resolve)));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => void vi.useRealTimers());
    await popover.save();
    await vi.advanceTimersByTimeAsync(14900);
    expect(popover.said()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(popover.said()).toBe(UNCHECKED);
    answer([row('2026-11-03')]);
    await vi.advanceTimersByTimeAsync(100);
    expect(popover.writes()).toEqual([]);
  });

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
