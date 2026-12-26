/**
 * Now & Next on the real card (backlog item 785): where its lines stand, what they say as the day
 * goes on, and what a press on them does. What is on and what comes next is
 * `now-next.dst.test.ts`'s. Every name is invented; it is Monday, March 16, 2026, 10:00.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type DayEvents, cardWithDays, startDays, stopDays } from './helpers/opened-day-card';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

beforeEach(startDays);
afterEach(stopDays);

type Card = Awaited<ReturnType<typeof cardWithDays>>;

const DAY: DayEvents = [
  [16, 9, 11, 'Client call'],
  [16, 12.5, 13, 'Lunch'],
  [17, 8, 9, 'School'],
  [18, 9, 10, 'Standup'],
];

const MARKS = /[\u2066-\u2069\u200e\u200f]/g;
const textOf = (node: Element) =>
  (node.textContent ?? '').replace(MARKS, '').replace(/\s+/g, ' ').trim();

/** The lines, each as its word and what follows it; null where none are drawn. */
function lines({ root }: Card): string[] | null {
  const strip = root.querySelector('.now-next');
  if (!strip) return null;
  const part = (each: Element) =>
    each.matches('.event')
      ? [...each.children].map(textOf).filter(Boolean).join(' ')
      : textOf(each);
  const said = [...strip.querySelectorAll('dd')].map((dd) =>
    [...dd.querySelectorAll('.event, .now-next-text, button')].map(part).join(' | '),
  );
  return [...strip.querySelectorAll('dt')].map((dt, at) => `${textOf(dt)}: ${said[at]}`);
}

/** The card's own style rules, each on one line. */
const rules = ({ root }: Card) =>
  [...root.adoptedStyleSheets]
    .flatMap((sheet: CSSStyleSheet) => [...sheet.cssRules])
    .map(({ cssText }) => cssText.replace(/\s+/g, ' '));

const mount = (over: Record<string, unknown> = {}, events = DAY) =>
  cardWithDays({ view: 'list', now_next: true, ...over }, 900, events);

/** Moves the clock on, with nothing pushed by Home Assistant. */
async function pass(card: Card, minutes: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(minutes * 60_000);
  await card.settle();
}

/** Loads again with some calendars failing. */
async function fail(card: Card, ...ids: string[]): Promise<void> {
  const { hass } = card.element;
  const answer = hass.callApi;
  for (const id of ids) {
    const name = id.replace('calendar.', '').replace(/^./, (letter) => letter.toUpperCase());
    hass.states[id] = { entity_id: id, state: 'off', attributes: { friendly_name: name } };
  }
  hass.callApi = (method: string, path: string) =>
    ids.some((id) => path.includes(id)) ? Promise.reject(new Error('down')) : answer(method, path);
  await card.element.updateEvents(true);
  await card.settle();
}

describe('Now & Next', () => {
  it.each([
    ['list', { view: 'agenda' }],
    ['column', { view: 'agenda', agenda: { mode: 'day_cards' } }],
    ['list', { view: 'agenda', agenda: { mode: 'summary' } }],
    ['grid', { view: 'time_grid' }],
  ])('says what is on and what comes next above today: %s %o', async (view, over) => {
    const card = await mount(over);
    expect(card.element.effectiveView).toBe(view);
    expect(lines(card)).toEqual(['Now: Client call until 11:00', 'Next: 12:30 Lunch']);
    // Above the days, and outside what scrolls.
    expect(card.root.querySelector('.content-container .now-next')).toBeNull();
    expect(card.root.querySelector('.header-container > :last-child')?.className).toBe('now-next');
  });

  it('is drawn nowhere else: without the option, in Month, and on a page without today', async () => {
    expect(lines(await mount({ now_next: undefined }))).toBeNull();
    expect(lines(await mount({ view: 'month' }))).toBeNull();
    const card = await mount();
    const button = card.root.querySelector<HTMLElement>('.date-navigation-segment:last-child')!;
    button.focus();
    await card.clickOn(button);
    expect(lines(card)).toBeNull();
    // The header's controls stay the elements they are, so the arrow keeps its focus.
    expect(card.root.activeElement).toBe(button);
    expect(card.root.contains(button)).toBe(true);
  });

  it.each([{ view: 'agenda' }, { view: 'time_grid' }])(
    'changes as events begin and end, by the clock alone: %o',
    async (over) => {
      const card = await mount(over, [
        [16, 9, 10.25, 'Client call'],
        [16, 10.5, 10.75, 'Lunch'],
        DAY[2],
      ]);
      expect(lines(card)?.[0]).toBe('Now: Client call until 10:15');
      await pass(card, 16);
      expect(lines(card)).toEqual(['Next: 10:30 Lunch']);
      await pass(card, 15);
      expect(lines(card)).toEqual(['Now: Lunch until 10:45', 'Next: Tomorrow 8:00 School']);
      await pass(card, 15);
      expect(lines(card)).toEqual(['Next: Tomorrow 8:00 School']);
    },
  );

  it('names an event that begins and ends within a minute, beside the now line as well', async () => {
    const second = 1 / 3600;
    const card = await mount({ view: 'time_grid' }, [
      [16, 10 + 5 * second, 10 + 40 * second, 'Doorbell'],
      DAY[1],
    ]);
    expect(lines(card)).toEqual(['Next: 10:00 Doorbell']);
    await pass(card, 10 / 60);
    expect(lines(card)?.[0]).toBe('Now: Doorbell until 10:00');
    await pass(card, 32 / 60);
    expect(lines(card)).toEqual(['Next: 12:30 Lunch']);
  });

  describe('keeps the focus', () => {
    const stops = ({ root }: Card) => [
      ...root.querySelectorAll<HTMLElement>('.now-next :is(.event, button)'),
    ];
    const focused = ({ root }: Card) => root.activeElement;

    it('on an event as only the count beside it goes', async () => {
      const card = await mount({}, [
        [16, 8, 12, 'Delivery'],
        [16, 9, 12, 'Client call'],
        [16, 9.5, 10.25, 'Physio'],
        DAY[1],
      ]);
      expect(lines(card)?.[0]).toContain('+1 now');
      const second = stops(card)[1];
      second.focus();
      await pass(card, 16);
      expect(lines(card)?.[0]).not.toContain('now |');
      expect(stops(card)[1]).toBe(second);
      expect(focused(card)).toBe(second);
    });

    it.each([true, false])(
      'off an event that is over, never on one alike, ids: %s',
      async (ids) => {
        const card = await mount({ filter_duplicates: false }, [
          [16, 9, 10.25, 'Standup'],
          [16, 9, 12, 'Standup'],
          DAY[1],
        ]);
        if (!ids) {
          const { hass } = card.element;
          const answer = hass.callApi;
          hass.callApi = async (...asked: unknown[]) =>
            (await answer(...asked)).map((event: object) => ({ ...event, uid: undefined }));
          await card.element.updateEvents(true);
          await card.settle();
        }
        const [first, second] = stops(card);
        first.focus();
        await pass(card, 16);
        expect(lines(card)?.[0]).toBe('Now: Standup until 12:00');
        expect(first.isConnected).toBe(false);
        // What stands in its place, by a move of its own.
        expect(stops(card)[0]).toBe(second);
        expect(focused(card)).toBe(second);
      },
    );

    it('on the next event as it begins', async () => {
      const card = await mount({}, [
        [16, 9, 10.25, 'Client call'],
        [16, 9, 12, 'Physio'],
        [16, 10.25, 10.75, 'Lunch'],
        DAY[2],
      ]);
      stops(card)[2].focus();
      await pass(card, 16);
      expect(focused(card)).toBe(stops(card)[1]);
      expect(focused(card)?.textContent).toContain('Lunch');
    });

    it('on the card where nothing takes its place', async () => {
      const card = await mount({}, [[16, 9, 10.25, 'Client call']]);
      stops(card)[0].focus();
      await pass(card, 16);
      expect(lines(card)).toBeNull();
      expect(focused(card)?.localName).toBe('ha-card');
    });
  });

  it('names one event where two would leave a low card’s days too little', async () => {
    // 28 px a line: two events one under the other take 96 with their margins, one takes 66.
    let given = 250;
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(350);
    const heights = (self: HTMLElement) => {
      const items = self.ownerDocument && self.querySelectorAll('.now-next-item').length;
      return 28 * (items + 1);
    };
    const offset = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.matches('.now-next') ? heights(this) : this.matches('dt') ? 28 : 0;
      });
    const client = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        const strip = this.closest('.calendar-card-pro')?.querySelector<HTMLElement>('.now-next');
        return this.matches('.content-container') && strip ? given - heights(strip) : 0;
      });
    // One under the other, unless the card is wide.
    const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      const items = [...(this.parentElement?.children ?? [])];
      return width() > 800 ? 0 : 28 * items.indexOf(this);
    });
    const two: DayEvents = [DAY[0], [16, 9.5, 12, 'Physio'], DAY[1]];
    const said = async (over: Record<string, unknown>) => lines(await mount(over, two))?.[0];
    try {
      expect(await said({ card_height: '400px' })).toBe(
        'Now: Client call until 11:00 | Physio until 12:00',
      );
      given = 180;
      expect(await said({ card_height: '300px' })).toBe('Now: Client call until 11:00 | +1 now');
      // A card that grows with its events has no room to run out of.
      expect(await said({})).toBe('Now: Client call until 11:00 | Physio until 12:00');
      // Nor does naming one give anything where both have one line.
      width.mockReturnValue(900);
      expect(await said({ card_height: '300px' })).toBe(
        'Now: Client call until 11:00 | Physio until 12:00',
      );
    } finally {
      width.mockRestore();
      top.mockRestore();
      offset.mockRestore();
      client.mockRestore();
    }
  });

  describe('stands on one line where all of it fits whole', () => {
    /** A character is 10px at first, and the tile as wide as its room but while it is measured. */
    let character = 10;
    let room = 0;
    /** What the lines were each time their height was read: how they stood, and the height held. */
    let read: Array<[string | null, string]> = [];
    const of = (node: Element) => node.closest<HTMLElement>('.now-next')!;
    const taken = (node: Element) => textOf(node).length * character;

    beforeEach(() => {
      read = [];
      character = 10;
      const { getBoundingClientRect } = Element.prototype;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        if (this.matches('.now-next-line, .now-next dt')) return { width: taken(this) } as DOMRect;
        if (!this.matches('.now-next > dl')) return getBoundingClientRect.call(this);
        const width = of(this).dataset.oneLine === 'measured' ? taken(this) : room;
        return { width } as DOMRect;
      });
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.matches('.now-next > dl') ? room : 0;
      });
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (!this.matches('.now-next')) return 0;
        read.push([this.getAttribute('data-one-line'), this.style.height]);
        return 79;
      });
    });
    afterEach(() => vi.restoreAllMocks());

    const strip = ({ root }: Card) => root.querySelector<HTMLElement>('.now-next')!;
    const oneLine = (card: Card) => strip(card).getAttribute('data-one-line');
    const at = async (card: Card, width: number) => {
      room = width;
      card.element.requestUpdate();
      await card.settle();
      return oneLine(card);
    };

    it.each([
      ['one event on', DAY],
      ['two on', [DAY[0], [16, 9.5, 12, 'Physio'], DAY[1]] as DayEvents],
    ])(
      'with 8px to spare to become one, and until something would be cut: %s',
      async (_, events) => {
        const card = await mount({}, events);
        const all = taken(strip(card));
        expect(await at(card, all + 7)).toBeNull();
        expect(await at(card, all + 8)).toBe('');
        expect(await at(card, all)).toBe('');
        expect(await at(card, all - 1)).toBeNull();
        expect(await at(card, all + 7)).toBeNull();
      },
    );

    it('holds what it was as an event ends and another of its length begins', async () => {
      const card = await mount({}, [
        [16, 9, 10.25, 'Physio'],
        [16, 10.25, 11.5, 'Garden'],
        [16, 11.5, 12, 'Dinner'],
      ]);
      const all = taken(strip(card));
      await at(card, all + 8);
      await at(card, all + 2);
      await pass(card, 16);
      expect(lines(card)?.[0]).toBe('Now: Garden until 11:30');
      expect(oneLine(card)).toBe('');
    });

    it('is laid out again for a font that loads late, which draws nothing', async () => {
      const card = await mount();
      expect(await at(card, taken(strip(card)) + 20)).toBe('');
      const draws = vi.spyOn(card.element, 'updated');
      for (const [px, stands] of [
        [12, null],
        [8, ''],
      ] as const) {
        character = px;
        card.resized(strip(card).querySelector('dt')!);
        vi.advanceTimersToNextFrame();
        expect(oneLine(card)).toBe(stands);
      }
      expect(draws).not.toHaveBeenCalled();
    });

    it('cuts a label in words only on a line that doesn’t fit whole', async () => {
      const card = await mount({
        entities: [{ entity: 'calendar.anna', label: 'School calendar' }],
      });
      const whole = () =>
        [...strip(card).querySelectorAll('.now-next-line')].map((line) =>
          line.hasAttribute('data-whole'),
        );
      // "Now" is as wide as "Next" beside it where the two stand one under the other.
      const [now, next] = [...strip(card).querySelectorAll('.now-next-line')].map(taken);
      expect(now + 10).toBeGreaterThan(next);
      await at(card, now + 11);
      expect(whole()).toEqual([true, true]);
      await at(card, now + 10);
      expect(whole()).toEqual([false, true]);
      const capped = rules(card).filter((rule) => /now-next-label .*max-width: 6em/.test(rule));
      expect(capped).toHaveLength(1);
      expect(capped[0]).toMatch(
        /^\.now-next:not\(\[data-one-line\]\) \.now-next-line:not\(\[data-whole\]\)/,
      );
    });

    it('has Next, alone, under its word where both don’t fit beside each other', async () => {
      let below = 0;
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.matches('.now-next dd') ? below : 0;
      });
      const card = await mount({}, [DAY[1]]);
      const line = strip(card).querySelector('.now-next-line')!;
      expect(line.hasAttribute('data-above')).toBe(false);
      below = 32;
      await at(card, 300);
      expect(line.hasAttribute('data-above')).toBe(true);
    });

    it('has nothing to join where only one of them is said', async () => {
      const card = await mount({}, [DAY[0]]);
      expect(await at(card, 5000)).toBeNull();
    });

    it('keeps its height until it is laid out anew, so days scrolled to their end stay', async () => {
      const card = await mount();
      for (const [width, stands] of [
        [5000, ''],
        [100, null],
      ] as const) {
        read = [];
        await at(card, width);
        expect(read[read.length - 1]).toEqual([stands, '79px']);
        expect(strip(card).style.height).toBe('');
      }
    });
  });

  it('names two events in progress and counts the rest, whose count opens today', async () => {
    const card = await mount({}, [
      [16, 8, 12, 'Delivery window'],
      [16, 9, 11, 'Client call'],
      [16, 9.5, 11, 'Piano tuner'],
      [16, 9.5, 10.5, 'Physio'],
    ]);
    expect(lines(card)?.[0]).toBe(
      'Now: Delivery window until 12:00 | Client call until 11:00 | +2 now',
    );
    const more = card.root.querySelector<HTMLElement>('.now-next .summary-more')!;
    expect(more.getAttribute('aria-label')).toBe('+2 now, Monday, March 16');
    await card.clickOn(more);
    expect(card.dialogs()).toHaveLength(1);
    expect(card.dialogs()[0].title).toBe('Monday, March 16, 2026');
  });

  it('has nothing to come where no more is loaded, and is gone once nothing is on either', async () => {
    const card = await mount({}, [DAY[0]]);
    expect(lines(card)).toEqual(['Now: Client call until 11:00']);
    await pass(card, 61);
    expect(lines(card)).toBeNull();
  });

  it('says what comes next in a word of its own where nothing is on', async () => {
    const card = await mount({ language: 'de' }, [
      [16, 10.5, 10.75, 'Mittagessen'],
      [17, 8, 9, 'Schule'],
    ]);
    expect(lines(card)).toEqual(['Als Nächstes: 10:30 Mittagessen']);
    const spoken = card.root.querySelector('.now-next .event')?.getAttribute('aria-label');
    expect(spoken?.replace(MARKS, '')).toMatch(/^Als Nächstes, 10:30/);
    await pass(card, 31);
    expect(lines(card)).toEqual(['Jetzt: Mittagessen bis 10:45', 'Danach: Morgen 8:00 Schule']);
    await pass(card, 15);
    expect(lines(card)).toEqual(['Als Nächstes: Morgen 8:00 Schule']);
  });

  it('opens an event as a press on it does elsewhere, and is plain text where none does', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', label: 'Anna' }] });
    const [now, next] = card.root.querySelectorAll<HTMLElement>('.now-next-event');
    expect(now.getAttribute('role')).toBe('button');
    const spoken = [now, next].map((event) => event.getAttribute('aria-label')!.replace(MARKS, ''));
    expect(spoken).toEqual(['Now, Client call, until 11:00, Anna', 'Next, 12:30, Lunch, Anna']);
    await card.clickOn(next);
    expect(card.dialogs()).toHaveLength(1);
    expect(JSON.stringify(card.dialogs()[0])).toContain('Lunch');

    const inert = await mount({ event_tap_action: { action: 'none' } });
    const event = inert.root.querySelector('.now-next-event')!;
    expect([event.getAttribute('role'), event.getAttribute('tabindex')]).toEqual([null, null]);
  });

  it('reads a private event as the card says it', async () => {
    const card = await mount({ entities: [{ entity: 'calendar.anna', private: true }] });
    expect(lines(card)?.[0]).toBe('Now: Private until 11:00');
    expect(card.root.querySelector('.now-next')!.innerHTML).not.toContain('Client call');
  });

  describe('while a calendar could not be loaded', () => {
    const entities = ['calendar.anna', 'calendar.ben', 'calendar.family', 'calendar.bins'];
    const later: DayEvents = [DAY[1]];

    it('names it after what comes next while nothing is on', async () => {
      const card = await mount({ entities }, later);
      expect(lines(card)).toEqual(['Next: 12:30 Lunch']);
      await fail(card, 'calendar.ben');
      expect(lines(card)).toEqual(['Next: 12:30 Lunch | Ben unavailable']);
      await fail(card, 'calendar.ben', 'calendar.family');
      expect(lines(card)).toEqual(['Next: 12:30 Lunch | Ben, Family unavailable']);
      await fail(card, 'calendar.ben', 'calendar.family', 'calendar.bins');
      expect(lines(card)).toEqual(['Next: 12:30 Lunch | Ben, Family +1 unavailable']);
    });

    it('cuts a name too long for the tile, and leaves it whole to be read out', async () => {
      const name = 'Donaudampfschifffahrtssicherheitsbesprechung';
      const card = await mount(
        { entities: ['calendar.anna', { entity: 'calendar.ben', name }] },
        later,
      );
      await fail(card, 'calendar.ben');
      const title = card.root.querySelector('.now-next-failed .now-next-title')!;
      expect(title.textContent).toBe(name);
      const rule = (selector: string) =>
        rules(card).find((text) => text.startsWith(`${selector} {`)) ?? '';
      // It may be narrower than its words, all the way up to what is as wide as the tile.
      expect(rule('.now-next-failed')).toContain('min-width: 0');
      expect(rule('.now-next .now-next-title')).toMatch(/min-width: 0;.*text-overflow: ellipsis/);
    });

    it('leaves naming it to the card’s notice where nothing is to come', async () => {
      const card = await mount({ entities }, []);
      await fail(card, 'calendar.ben');
      expect(lines(card)).toBeNull();
      expect(card.root.querySelector('.fetch-error')?.textContent).toContain('Ben');
    });

    it('names only what is on while something is', async () => {
      const card = await mount({ entities: entities.slice(0, 2) });
      await fail(card, 'calendar.ben');
      expect(lines(card)?.[0]).toContain('Client call until 11:00');
      expect(lines(card)?.[1]).toBe('Next: 12:30 Lunch');
    });

    it('names none the filter hides', async () => {
      const card = await mount({ entities: entities.slice(0, 2) }, later);
      await fail(card, 'calendar.ben');
      const filter = card.element._calendarFilter;
      filter.toggleCalendar(filter.filterIds[1]);
      await card.settle();
      expect(lines(card)).toEqual(['Next: 12:30 Lunch']);
    });
  });

  it('stands over an opened day only while that is today', async () => {
    const card = await mount({ view: 'agenda' });
    await card.pressDate(17);
    expect(card.day()).toBe('2026-03-17');
    expect(lines(card)).toBeNull();
    await card.click('.day-way-back');
    await card.pressDate(16);
    expect(card.day()).toBe('2026-03-16');
    expect(lines(card)).toEqual(['Now: Client call until 11:00', 'Next: 12:30 Lunch']);
  });

  it('leaves the place a Summary keeps to what comes next', async () => {
    const placed = async (now_next: boolean) => {
      const card = await mount({ view: 'agenda', now_next, agenda: { mode: 'summary' } });
      const line = card.root.querySelector<
        HTMLElement & { calendarCardSummary: { order: { first: number[] } } }
      >('.summary-line')!;
      const [at] = line.calendarCardSummary.order.first;
      return textOf(line.querySelectorAll('.summary-snippet .month-line-title')[at]);
    };
    expect(await placed(false)).toBe('Client call');
    expect(await placed(true)).toBe('Lunch');
  });

  it.each([
    ['colors of the card’s own', { event_color: '#112233', time_color: '#445566' }, '#112233'],
    ['each calendar’s color', { event_color: 'accent', time_color: 'accent' }, undefined],
  ])('gives Now one color and Next another, whatever else is colored: %s', async (_, over, ink) => {
    const entities = [{ entity: 'calendar.anna', color: '#ff0000', accent_color: '#00ff00' }];
    const card = await mount({ entities, ...over }, [
      [16, 9, 11, 'Client call'],
      [16, 9, 10.5, 'Standup'],
      [16, 9, 12, 'Workshop'],
      [16, 12.5, 13, 'Lunch'],
    ]);
    const strip = card.root.querySelector<HTMLElement>('.now-next')!;
    const colored = [...card.root.adoptedStyleSheets]
      .flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[])
      .filter(({ style }) => style?.color);
    /** Which colors the rules and the elements themselves give each part of the lines. */
    const colors = (within: string) =>
      [...strip.querySelectorAll<HTMLElement>(within)]
        .flatMap((each) => [
          each.style.color,
          ...colored
            .filter(({ selectorText }) => each.matches(selectorText))
            .map(({ style }) => style.color),
        ])
        .filter(Boolean);
    const now = 'var(--calendar-card-now-ink)';
    expect(colors('dt.now-next-now, dt.now-next-now + dd')).toEqual([now, now]);
    expect(colors('dt.now-next-now *, dt.now-next-now + dd :not(button)')).toEqual([]);
    expect(colors('dt:not(.now-next-now), dt:not(.now-next-now) + dd, .now-next-line')).toEqual([]);
    expect(colors('dt:not(.now-next-now) *, dt:not(.now-next-now) + dd *')).toEqual([]);
    // The count is a button in the color of every "+N", which reads whatever `now_color` is.
    expect(colors('.summary-more')).toEqual(['var(--primary-text-color)']);
    expect(colors('dl')).toEqual(['var(--calendar-card-color-event)']);
    expect(strip.style.getPropertyValue('--calendar-card-color-event')).toBe(
      ink ?? 'var(--primary-text-color)',
    );
  });

  it('draws a private event’s lock in the color of its line', async () => {
    const card = await mount({
      entities: [{ entity: 'calendar.anna', private: true, color: '#ff0000' }],
      event_color: 'accent',
    });
    const locks = [...card.root.querySelectorAll('.now-next .private-lock')];
    expect(locks.map((lock) => lock.getAttribute('style'))).toEqual([null, null]);
  });

  it('writes its size from the card’s event text, or as the card says', async () => {
    const sizes = (card: Card) => {
      const { style } = card.root.querySelector<HTMLElement>('.now-next')!;
      return ['--now-next-size', '--now-next-least'].map((name) => style.getPropertyValue(name));
    };
    expect(sizes(await mount())).toEqual(['21px', '16.8px']);
    // Grid's own event text is smaller, and the lines stay as they are.
    expect(sizes(await mount({ view: 'time_grid' }))).toEqual(['21px', '16.8px']);

    const own = async (now_next_font_size: string) =>
      (await mount({ now_next_font_size })).root
        .querySelector<HTMLElement>('ha-card')!
        .style.getPropertyValue('--calendar-card-font-size-now-next');
    expect(await own('2em')).toBe('2em');
    expect(await own('150%')).toBe('1.5em');
    expect(await own('big')).toBe('');
  });
});
