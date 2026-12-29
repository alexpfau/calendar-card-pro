/**
 * What a press in Grid writes, or opens the form with, is what was on screen as it was let go: over
 * every way it can come to that, for an event moved, one drawn over hours and one drawn over days. The
 * pointer rests or drags, the hours or the page scroll under it, the card is carried off and back, the
 * drawing's own banner opens a row and closes it, and the release comes where the pointer was, beside
 * it, somewhere new, or off the calendar.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type { EventTimes } from '../src/interaction/event-times';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** The card under test, whose private members these tests read by name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Card = any;
type Place = readonly [x: number, y: number];

const ANNA = 'calendar.anna';
const DENTIST = {
  summary: 'Dentist',
  start: { dateTime: '2026-06-17T14:00:00Z' },
  end: { dateTime: '2026-06-17T15:00:00Z' },
  uid: 'uid-dentist',
};
const FAIR = { summary: 'Fair', start: { date: '2026-06-19' }, end: { date: '2026-06-20' } };

/** Day columns 100 px wide from x = 50, their hours from y = 80, a pixel a minute from 07:00. */
const X = (column: number) => 100 + column * 100;
const Y = (hour: number, minute = 0) => 80 + hour * 60 + minute - 7 * 60;
const CARD = { left: 40, top: 0, right: 360, bottom: 990 };
const OFF: Place = [500, Y(12, 5)];

/** The row a drawing's banner takes over the hours. */
const ROW = 23;

/**
 * Scrolls the page and the hours, and says where that leaves everything.
 *
 * @param card - The card
 * @param fitted - How high its hours are where they share a height of their own with that row, which
 *   then takes from them what it pushes them down by; else 900 px, whatever stands over them
 * @param room - How much of the events area is left under the hours, which the card is then higher by
 */
function layOut(card: Card, fitted?: number, room?: number, whole = false) {
  // The whole day is 1,440 px, scrolled so that 07:00 is where the first set hour otherwise is.
  const opened = whole ? 7 * 60 : 0;
  const root: ShadowRoot = card.shadowRoot;
  const area = root.querySelector('.content-container')!;
  const page = document.documentElement;
  page.scrollTop = 0;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const up = page.scrollTop;
    if (this === card || this.localName === 'ha-card') {
      return new DOMRect(CARD.left, CARD.top - up, 320, 990 + (room ?? 0));
    }
    if (this === area && (whole || room !== undefined)) {
      return new DOMRect(40, -up, 320, 980 + (room ?? 0));
    }
    const { classList } = this;
    if (classList.contains('grid-day-header')) {
      const header = [...root.querySelectorAll('.grid-day-header')].indexOf(this);
      return new DOMRect(50 + header * 100, -up, 100, 40);
    }
    if (!classList.contains('grid-day-body')) return new DOMRect();
    const day = [...root.querySelectorAll('.grid-day-body')].indexOf(this);
    // A drawing's banner has a row of its own, which pushes the hours down.
    const row = root.querySelector('.grid-allday-band > .grid-new-event') ? ROW : 0;
    const height = whole ? 1440 : fitted === undefined ? 900 : fitted - row;
    return new DOMRect(50 + day * 100, 80 + row - up - area.scrollTop, 100, height);
  });
  return {
    page: (to: number) => {
      page.scrollTop = to;
      document.dispatchEvent(new Event('scroll'));
    },
    hours: (to: number) => {
      area.scrollTop = opened + to;
      area.dispatchEvent(new Event('scroll'));
    },
    isOff: ([x, y]: Place, slip: number) =>
      x < CARD.left - slip ||
      x > CARD.right + slip ||
      y < CARD.top - page.scrollTop - slip ||
      y > CARD.bottom - page.scrollTop + slip,
  };
}
type Laid = ReturnType<typeof layOut>;

/** What each press is on, and where: the event, an empty hour, or the row over the hours. */
const PRESSES = {
  'an event moved': { on: '.grid-event', at: [X(0), Y(14, 35)] },
  'an event drawn': { on: '.grid-day-plane', at: [X(0), Y(10, 5)] },
  'days drawn': { on: '.grid-allday-band', at: [X(0), 60] },
} satisfies Record<string, { on: string; at: Place }>;
type Press = keyof typeof PRESSES;

/** Where the pointer goes before it is let go. Into the next day, a drawing becomes a banner. */
const WAYS: Record<string, ReadonlyArray<Place>> = {
  'resting where it went down': [],
  'dragged along the day': [[X(0), Y(12, 5)]],
  'dragged into the next day': [[X(1), Y(12, 5)]],
  'dragged there and back under a day': [
    [X(1), Y(12, 5)],
    [X(0), Y(13, 5)],
  ],
  'dragged off the calendar': [[X(1), Y(12, 5)], OFF],
  'dragged off and back': [OFF, [X(1), Y(12, 5)]],
};

/** What scrolls once it is there. */
const SCROLLS: Record<string, (laid: Laid) => void> = {
  'nothing scrolled': () => {},
  'the hours scrolled': (laid) => laid.hours(70),
  'the page scrolled': (laid) => laid.page(70),
  'the page carried it off': (laid) => laid.page(2000),
  'the page carried it off and back': (laid) => {
    laid.page(2000);
    laid.page(70);
  },
  'the page carried it off and home': (laid) => {
    laid.page(2000);
    laid.page(0);
  },
};

/** Where it is let go, from where it was. */
const RELEASES: Record<string, (was: Place) => Place> = {
  'where it was': (was) => was,
  'a pixel on': ([x, y]) => [x + 1, y + 1],
  'somewhere new': () => [X(2), Y(16, 5)],
  'off the calendar': () => OFF,
};

/** A card to press on over and over, whose presses end in a note of what they would have done. */
async function mount(
  kind: Press,
  fitted?: number,
  room?: number,
  config: object = {},
  whole = false,
) {
  const card: Card = document.createElement('calendar-card-pro-dev');
  card.setConfig({
    entities: [ANNA],
    days_to_show: 3,
    show_empty_days: true,
    view: 'grid',
    event_tap_action: { action: 'details' },
    day_tap_action: { action: 'add-event' },
    scroll: whole ? 'auto' : 'off',
    ...config,
  });
  const events = kind === 'days drawn' ? [DENTIST, FAIR] : [DENTIST];
  card.hass = {
    states: { [ANNA]: { entity_id: ANNA, state: 'off', attributes: { supported_features: 7 } } },
    locale: { language: 'en', time_format: '24' },
    callApi: async () => events,
    callService: vi.fn(),
    callWS: vi.fn(),
    localize: () => '',
  } as unknown as Types.Hass;
  document.body.append(card);
  for (let turn = 0; turn < 3; turn++) await vi.advanceTimersByTimeAsync(0);
  await card.updateComplete;
  const laid = layOut(card, fitted, room, whole);
  let came: unknown[] = [];
  // Each writes or opens the times it is handed, which `grid-move.test.ts` and `grid-draw-add.test.ts`
  // follow to Home Assistant and the form.
  vi.spyOn(card._edits, 'dropMove').mockImplementation((...args) => {
    came.push(span((args[1] as { times: EventTimes }).times));
  });
  vi.spyOn(card, '_openCreateEventDialog').mockImplementation((...args) => {
    came.push(span(args[0] as EventTimes));
  });
  vi.spyOn(card, '_openEventDetails').mockImplementation(() => {
    came.push('the details');
  });

  const { on, at } = PRESSES[kind];
  return async (way: string, scroll: string, pointerType: string) => {
    laid.page(0);
    laid.hours(0);
    came = [];
    const target = card.shadowRoot.querySelector(on);
    const send = (type: string, [clientX, clientY]: Place) =>
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
          pointerId: 1,
          button: 0,
          isPrimary: true,
          pointerType,
          clientX,
          clientY,
        }),
      );
    send('pointerdown', at);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    let place: Place = at;
    for (const next of WAYS[way]) {
      send('pointermove', (place = next));
      await card.updateComplete;
    }
    SCROLLS[scroll](laid);
    await card.updateComplete;
    return {
      place,
      isOff: (where: Place) => laid.isOff(where, pointerType === 'mouse' ? 12 : 24),
      move: async (to: Place) => {
        send('pointermove', to);
        await card.updateComplete;
      },
      /** What the grid shows: the times of the block it draws, or nothing. */
      shown: () =>
        card.shadowRoot.querySelector('.grid-new-event') ? span(card._edits.newShown.times) : null,
      /** The words it prints: a banner's, or those of its piece of each day. */
      printed: () =>
        [...card.shadowRoot.querySelectorAll('.grid-new-event > .event')].map((block) =>
          block.textContent
            .replace(/[\u2066-\u2069]/g, '')
            .replace(/\s+/g, ' ')
            .trim(),
        ),
      /** Lets it go, and says what came of it. */
      release: async (to: Place) => {
        send('pointerup', to);
        await card.updateComplete;
        expect(card.shadowRoot.querySelector('.grid-new-event')).toBeNull();
        return came;
      },
      /** Throws the press away, for one that was only looked at. */
      cancel: async () => {
        send('pointercancel', place);
        await card.updateComplete;
      },
    };
  };
}

const span = ({ start, end }: EventTimes) => [start.getTime(), end.getTime()];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.documentElement.scrollTop = 0;
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const HOLDS = (
  [
    ['an event moved', 'mouse'],
    ['an event moved', 'touch'],
    ['an event drawn', 'mouse'],
    ['days drawn', 'mouse'],
  ] as const
).flatMap(([kind, pointer]) =>
  ([false, true] as const).map(
    (whole) => [kind, pointer, whole ? 'the whole day' : 'its hours', whole] as const,
  ),
);

it.each(HOLDS)(
  'comes to what was shown: %s, with a %s, where the grid draws %s',
  { timeout: 60_000 },
  async (kind, pointerType, _name, whole) => {
    const press = await mount(kind, undefined, undefined, {}, whole);
    const origin = [Date.parse(DENTIST.start.dateTime), Date.parse(DENTIST.end.dateTime)];
    const held = await press('resting where it went down', 'nothing scrolled', pointerType);
    const untouched = held.shown();
    await held.cancel();
    let written = 0;
    for (const way of Object.keys(WAYS)) {
      for (const scroll of Object.keys(SCROLLS)) {
        for (const [release, to] of Object.entries(RELEASES)) {
          const name = `${way}, ${scroll}, let go ${release}`;
          let run = await press(way, scroll, pointerType);
          const at = to(run.place);
          let shown = run.shown();
          if (release === 'somewhere new') {
            // Which is what a move there would have shown.
            await run.move(at);
            shown = run.shown();
            await run.cancel();
            run = await press(way, scroll, pointerType);
          }
          const isOff = run.isOff(at);
          const came = await run.release(at);
          // Resting, it is the hold it was, wherever the days have gone meanwhile.
          const isHold = WAYS[way].length === 0 && release !== 'somewhere new';
          if (isOff) expect(came, name).toEqual([]);
          else if (isHold) {
            expect(shown, name).toEqual(untouched);
            expect(came, name).toEqual(kind === 'an event moved' ? ['the details'] : [untouched]);
          } else if (kind === 'an event moved' && String(shown) === String(origin)) {
            expect(came, name).toEqual([]);
          } else {
            expect(shown, name).not.toBeNull();
            expect(came, name).toEqual([shown]);
            written += 1;
          }
        }
      }
    }
    // Most presses do come to something, or none of this says anything.
    expect(written).toBeGreaterThan(50);
  },
);

it('prints the times the pointer is on where the banner’s row takes from the hours, too', async () => {
  // Two minutes a pixel from 07:00 at 80, so the press at 265 is on 13:10, in the slot from 13:00.
  const press = await mount('an event drawn', 450);
  const run = await press('resting where it went down', 'nothing scrolled', 'mouse');
  const at = async (y: number) => {
    await run.move([X(1), y]);
    return run.printed();
  };
  // 12:46 the next day ends a full day on, which is a banner; 12:44, a pixel up, is short of one.
  const banner = ['13:00 New event 13:00'];
  expect(await at(253)).toEqual(banner);
  expect(await at(252)).toEqual(['New event 13:00 - 12:45 (+1)', 'New event']);
  expect(await at(253)).toEqual(banner);
  // 13:46 and 13:44, both under the banner's row.
  expect(await at(283)).toEqual(['13:00 New event 14:00']);
  expect(await at(282)).toEqual(['13:00 New event 13:45']);
  expect(await run.release([X(1), 282])).toEqual([
    [Date.parse('2026-06-17T13:00:00Z'), Date.parse('2026-06-18T13:45:00Z')],
  ]);
});

/** Under the last hour, which ends at 980. */
const UNDER = 980;

it.each<[string, Press, string, object]>([
  ['an event', 'an event moved', 'mouse', {}],
  ['an event under a finger', 'an event moved', 'touch', {}],
  ['a new event', 'an event drawn', 'mouse', {}],
  ['a new event over days', 'days drawn', 'mouse', {}],
  ['an event in its lane', 'an event moved', 'mouse', { time_grid: { lanes: true } }],
  ['a new event in a lane', 'an event drawn', 'mouse', { time_grid: { lanes: true } }],
])(
  'writes nothing from the free room under the hours: %s',
  async (_name, kind, pointer, config) => {
    // The banner of days drawn pushes the hours down by its row.
    const under = UNDER + (kind === 'days drawn' ? ROW : 0);
    const slip = pointer === 'mouse' ? 12 : 24;
    const press = await mount(kind, undefined, 300, config);
    const pull = async (...ways: ReadonlyArray<Place>) => {
      const run = await press('resting where it went down', 'nothing scrolled', pointer);
      for (const to of ways) await run.move(to);
      const shown = run.shown();
      return { shown, came: await run.release(ways[ways.length - 1]) };
    };
    const below: Place = [X(1), under + slip + 1];
    const origin = [Date.parse(DENTIST.start.dateTime), Date.parse(DENTIST.end.dateTime)];
    for (const to of [below, [X(1), under + 251] as Place]) {
      // An event is drawn where it was taken from, and a new one not at all.
      expect(await pull(to)).toEqual({
        shown: kind === 'an event moved' ? origin : null,
        came: [],
      });
    }
    // A slip past the last hour is still on it, and so is a way back.
    for (const ways of [[[X(1), under + slip]], [below, [X(1), Y(12, 5)]]] as Place[][]) {
      const { shown, came } = await pull(...ways);
      expect(shown).not.toBeNull();
      expect(came).toEqual([shown]);
    }
  },
);

it('lets go on the last hour at the foot of hours that fill their area', async () => {
  const press = await mount('an event moved', undefined, 5);
  const run = await press('resting where it went down', 'nothing scrolled', 'mouse');
  await run.move([X(1), UNDER + 25]);
  expect(await run.release([X(1), UNDER + 25])).toHaveLength(1);
});
