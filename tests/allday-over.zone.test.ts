/**
 * When an all-day event is over by its calendar's `allday_expires_at`, on the card's clock (backlog
 * item 1035): the set time of its last day in the zone the card draws in, whichever zone the browser
 * is in and whether or not the clocks change that day. 02:30 is there because some of these days have
 * none, and others two. Each pair of zones runs as `helpers/zone-pairs.ts` describes. Names are
 * invented.
 */
import { describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { ANCHORS, SERVER_ZONES, differential } from './helpers/zone-pairs';
import type * as Types from '../src/config/types';

const DAY = 86_400_000;
const BINS = 'calendar.bins';

const dayOf = (anchor: string, days: number) =>
  new Date(Date.parse(`${anchor.slice(0, 10)}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

describe.each(SERVER_ZONES)('server zone %s', (server) => {
  it('is over at the set time of its last day, as in a browser in that zone', async () => {
    const { expected, actual } = await differential(server, async () => {
      const Events = await import('../src/utils/events');
      const Presentation = await import('../src/rendering/presentation');
      const out: string[] = [];
      vi.useFakeTimers();
      try {
        for (const anchor of ANCHORS) {
          for (const time of ['02:30', '10:00']) {
            const config = buildConfig({
              entities: [{ entity: BINS, allday_expires_at: time }] as never,
              show_past_events: true,
            });
            for (const [from, days] of [
              [0, 1],
              [-1, 2],
              [-2, 4],
            ]) {
              const event: Types.CalendarEventData = {
                summary: 'Glass',
                start: { date: dayOf(anchor, from) },
                end: { date: dayOf(anchor, from + days) },
                _entityId: BINS,
                _matchedConfig: config.entities[0] as Types.EntityConfig,
              };
              const over = Events.allDayOverAt(event, config).getTime();
              const pastAt = (at: number) => {
                vi.setSystemTime(at);
                return Presentation.isEventPast(event, config);
              };
              expect([pastAt(over - 1), pastAt(over)]).toEqual([false, true]);
              // The card's timer is set for that moment.
              expect(Events.nextEventBoundary([event], over - 60_000, config)).toBe(over);
              const clock = new Intl.DateTimeFormat('en-CA', {
                timeZone: server,
                dateStyle: 'short',
                timeStyle: 'short',
                hourCycle: 'h23',
              }).format(over);
              if (time === '10:00') expect(clock).toBe(`${dayOf(anchor, from + days - 1)}, 10:00`);
              out.push(`${anchor} ${time} ${days} ${over} ${clock}`);
            }
          }
        }
      } finally {
        vi.useRealTimers();
      }
      return out;
    });
    expect(actual).toEqual(expected);
  });
});
