/**
 * A card far out of the window (`far-cards.test.ts`) as the card itself: what measures its body waits
 * until that has its boxes again, or has it woken first (backlog item 1090).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  type CardUnderTest,
  REST,
  lab,
  list,
  mount,
  seen,
  setUpLab,
  settle,
} from './helpers/month-run-lab';
import type { FarCard } from '../src/rendering/far-cards';
import { cardStyles } from '../src/rendering/styles';
import { measureSoon as measureTodosSoon, watchSizes as watchTodoSizes } from '../src/todos/rests';
import { ANEW, BOXED, RESTS, hasBoxes, measureSoon, watchSizes } from '../src/utils/rests';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

setUpLab();

/** What the page's observers watch, each told of a size as a browser would. */
let watched: Array<{ heard: (sizes: unknown[], by: unknown) => void; targets: Set<Element> }> = [];

const tell = (inside: Node, width: number, height: number) => {
  for (const { heard, targets } of watched) {
    const sizes = [...targets]
      .filter((target) => inside.contains(target) && !target.closest('.header-container'))
      .map((target) => ({
        target,
        contentRect: { width, height },
        borderBoxSize: [{ inlineSize: width, blockSize: height }],
      }));
    if (sizes.length > 0) heard(sizes, undefined);
  }
};

beforeEach(() => {
  watched = [];
  vi.stubGlobal('CSS', { ...CSS, supports: (name: string) => name !== '-moz-appearance' });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  setYearImporter(() => Promise.resolve(YearFile as never));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly _mine = { heard: (() => undefined) as never, targets: new Set<Element>() };
      constructor(heard: never) {
        this._mine.heard = heard;
        watched.push(this._mine);
        lab.widths.push((width) =>
          (heard as (sizes: unknown[]) => void)([
            { target: document.body, contentRect: { width } },
          ]),
        );
      }
      observe(target: Element): void {
        this._mine.targets.add(target);
      }
      unobserve(target: Element): void {
        this._mine.targets.delete(target);
      }
      disconnect(): void {
        this._mine.targets.clear();
      }
    },
  );
});

const frameOf = (card: CardUnderTest) => card.shadowRoot!.querySelector<HTMLElement>('ha-card')!;
const rests = (card: CardUnderTest) => frameOf(card).hasAttribute(RESTS);

/** Another card comes and goes, so the page is looked over. */
const looks = (card: CardUnderTest) => {
  const far = (card as unknown as { _far: FarCard })._far;
  far.leave();
  far.join();
};

/** A card well below the window, with another in it. */
const far = async (rest: Record<string, unknown> = {}, width = 900) => {
  const given = { card_height: '760px', ...rest };
  await mount({}, width, given);
  const card = await mount({}, width, given);
  await settle(card, REST);
  vi.spyOn(card, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 9000, width, 760),
  );
  frameOf(card).style.height = '760px';
  looks(card);
  return card;
};

/** The card's markup but for what says that it rests. */
const markup = (card: CardUnderTest) => {
  const copy = card.shadowRoot!.cloneNode(true) as ShadowRoot;
  const frame = copy.querySelector<HTMLElement>('ha-card')!;
  frame.removeAttribute(RESTS);
  frame.style.removeProperty('--calendar-card-rest-height');
  return [...copy.children]
    .filter((each) => each.localName !== 'span')
    .map((each) => each.outerHTML)
    .join('');
};

describe('a card far out of the window', () => {
  const agenda = (mode: string) => ({ view: 'agenda', agenda: { mode } });

  it.each([
    ['Day List', {}],
    ['Weeks', { view: 'month', month: { mode: 'weeks' } }],
    ['Full Month', { view: 'month', month: { mode: 'full_month' } }],
    ['List', agenda('list')],
    ['Summary', agenda('summary')],
    ['Column List', agenda('column_list')],
    ['several days', { view: 'time_grid', time_grid: { days_to_show: 3 } }],
    ['the Planner', { view: 'year', year: { mode: 'planner' } }],
  ])('goes by no size of a body without boxes in %s', async (_name, rest) => {
    const card = await far(rest);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    const was = markup(card);
    const draws = vi.spyOn(card as unknown as { updated(): void }, 'updated');
    lab.hidden = true;
    tell(frameOf(card), 0, 0);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    expect(draws).not.toHaveBeenCalled();
    expect(markup(card)).toBe(was);
    lab.hidden = false;
  });

  it('has its boxes before it draws, and gives them up again after', async () => {
    const card = await far();
    await settle(card, 1000);
    const at = [...seen(card).slice(1), list(card).scrollTop];
    const inDraw: boolean[] = [];
    const element = card as unknown as { render(): unknown; updated(...args: unknown[]): void };
    for (const name of ['render', 'updated'] as const) {
      const real = element[name] as (...args: unknown[]) => unknown;
      element[name] = function (this: unknown, ...args: unknown[]) {
        inDraw.push(rests(card));
        return real.apply(this, args);
      };
    }
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card);
    expect(inDraw.length).toBeGreaterThan(1);
    expect(inDraw).not.toContain(true);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    expect([...seen(card).slice(1), list(card).scrollTop]).toEqual(at);
  });

  it('has what a draw measures in the frames after before it rests, whatever was due before', async () => {
    const card = await far();
    await settle(card, 1000);
    for (const wait of [300, 300]) {
      card.requestUpdate();
      await settle(card, wait);
      expect(rests(card)).toBe(false);
    }
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
  });

  it.each([
    ['a countdown', { view: 'agenda', agenda: { mode: 'list' }, show_countdown: true }],
    ['the now line', { view: 'time_grid', time_grid: { mode: 'days' } }],
    ['an event that begins', { view: 'agenda', agenda: { mode: 'list' } }],
  ])('lets the time of %s pass, and draws it once as it is there again', async (_of, rest) => {
    // Two minutes before the day's event.
    vi.setSystemTime(new Date('2026-11-18T11:58:00Z'));
    const card = await far(rest);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    const draws = vi.spyOn(card as unknown as { updated(): void }, 'updated');
    // A finger on the page keeps it from drawing in between.
    window.dispatchEvent(Object.assign(new Event('touchstart'), { touches: [1] }));
    await settle(card, 4 * 60_000);
    expect(rests(card)).toBe(true);
    expect(draws).not.toHaveBeenCalled();
    window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
    vi.mocked(card.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 900, 760));
    (card as unknown as { _far: FarCard })._far.wake();
    await settle(card, 10);
    expect(draws).toHaveBeenCalled();
    // And the time goes on from there.
    draws.mockClear();
    await settle(card, 3_600_000);
    expect(draws).toHaveBeenCalled();
  });

  it.each([
    ['one that counts down by the minute', true],
    ['one that waits for midnight alone', false],
  ])(
    'is drawn as the day turns, without loading, whatever keeps it back: %s',
    async (_of, ticks) => {
      vi.setSystemTime(new Date('2026-11-18T23:57:30Z'));
      const card = await far({
        view: 'agenda',
        agenda: { mode: 'list' },
        start_date: '2026-11-18',
      });
      Object.assign(card, { _drawsMovingClockText: () => ticks });
      card.requestUpdate();
      await settle(card, 1000);
      expect(rests(card)).toBe(true);
      window.dispatchEvent(Object.assign(new Event('touchstart'), { touches: [1] }));
      const draws = vi.spyOn(card as unknown as { updated(): void }, 'updated');
      const loads = vi.spyOn(card as unknown as { updateEvents(): Promise<void> }, 'updateEvents');
      const putOff = vi.spyOn((card as unknown as { _far: FarCard })._far, 'putsOff');
      await settle(card, Date.parse('2026-11-19T00:00:00Z') - Date.now());
      expect(draws).not.toHaveBeenCalled();
      expect(putOff).toHaveBeenCalledTimes(ticks ? 1 : 0);
      await settle(card, 2000);
      expect(draws).toHaveBeenCalled();
      expect(loads).not.toHaveBeenCalled();
      window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
    },
  );

  it('comes to rest while Home Assistant goes on telling of what it does not draw', async () => {
    const card = await far();
    const draws = vi.spyOn(card as unknown as { updated(): void }, 'updated');
    for (let news = 0; news < 20; news++) {
      const lamp = { entity_id: 'light.lamp', state: String(news), attributes: {} };
      card.hass = {
        ...card.hass,
        states: { ...card.hass.states, 'light.lamp': lamp },
      } as unknown as typeof card.hass;
      await settle(card, 100);
    }
    expect(draws).not.toHaveBeenCalled();
    expect(rests(card)).toBe(true);
  });

  it('is measured anew as the theme changes, which its height may go by', async () => {
    const card = await far();
    await settle(card, 1000);
    const height = () => frameOf(card).style.getPropertyValue('--calendar-card-rest-height');
    expect(height()).toContain('760px');
    const { getComputedStyle } = window;
    window.getComputedStyle = (each) =>
      each === frameOf(card)
        ? Object.create(frameOf(card).style, { height: { value: '820px' } })
        : getComputedStyle(each);
    card.hass = { ...card.hass!, themes: { darkMode: true } } as typeof card.hass;
    await settle(card);
    expect(rests(card)).toBe(false);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    expect(height()).toContain('820px');
  });

  it('ends with its name for a screen reader, after the card itself', async () => {
    await mount();
    const drawn = await mount();
    expect([...drawn.shadowRoot!.children].map((each) => each.localName)).toContain('span');
    const card = await far();
    await settle(card, 1000);
    const end = [...card.shadowRoot!.children].find((each) => each.localName === 'span')!;
    expect(end.hasAttribute('hidden')).toBe(false);
    expect(end.shadowRoot!.textContent).toMatch(/^Month/);
    expect(frameOf(card).compareDocumentPosition(end)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('keeps its boxes while the dashboard is edited', async () => {
    const card = await far();
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    (card as unknown as { preview: boolean }).preview = true;
    await settle(card, 2000);
    expect(rests(card)).toBe(false);
  });

  it('keeps its boxes with focus in it', async () => {
    const card = await far();
    const button = card.shadowRoot!.querySelector('button');
    Object.assign(card, { _focusedInCard: () => button });
    await settle(card, 2000);
    expect(rests(card)).toBe(false);
  });

  it('has them before it goes back to its start by itself', async () => {
    const card = await far({ idle_return: { minutes: 1, devices: 'all' } });
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    const element = card as unknown as { _returnToStart(...args: unknown[]): void };
    const returned: boolean[] = [];
    const real = element._returnToStart;
    element._returnToStart = function (...args) {
      returned.push(rests(card));
      real.apply(this, args);
    };
    await settle(card, 90_000);
    expect(returned).toEqual([false]);
    expect(rests(card)).toBe(true);
  });

  it('has them before it goes by another size of its own, and by none it had already', async () => {
    const card = await far();
    await settle(card, 1000);
    const measures = vi.spyOn(
      card as unknown as { _fitMonthLineLabels(): void },
      '_fitMonthLineLabels',
    );
    tell(card, 900, 760);
    expect(rests(card)).toBe(true);
    expect(measures).not.toHaveBeenCalled();
    vi.mocked(card.getBoundingClientRect).mockReturnValue(new DOMRect(0, 9000, 700, 760));
    measures.mockImplementation(() => expect(rests(card)).toBe(false));
    tell(card, 700, 760);
    expect(measures).toHaveBeenCalled();
  });

  it('has them before it measures its text in a font that has loaded', async () => {
    const fonts = Object.assign(new EventTarget(), { ready: new Promise(() => undefined) });
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    const weeks = { view: 'month', month: { mode: 'full_month' }, card_height: '760px' };
    const card = await mount({}, 900, weeks);
    await settle(card, REST);
    await mount({}, 900, weeks);
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 9000, 900, 760));
    frameOf(card).style.height = '760px';
    looks(card);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    const month = (card as unknown as { _month: { fitWeekdays(): void } })._month;
    const inMeasure: boolean[] = [];
    vi.spyOn(month, 'fitWeekdays').mockImplementation(() => void inMeasure.push(rests(card)));
    fonts.dispatchEvent(new Event('loadingdone'));
    expect(inMeasure).toEqual([false]);
    delete (document as { fonts?: unknown }).fonts;
  });

  it('has them back as it leaves the page, and rests where it is put next', async () => {
    const card = await far();
    await settle(card, 1000);
    card.remove();
    expect(rests(card)).toBe(false);
    document.body.prepend(card);
    await settle(card, 2000);
    expect(rests(card)).toBe(true);
  });
});

describe('what measures a card later than in its draw', () => {
  const titles = { scroll_long_titles: true, title_max_lines: 1 };
  const grid = (mode: string) => ({ view: 'time_grid', time_grid: { mode } });
  const agenda = (mode: string, rest = {}) => ({ view: 'agenda', agenda: { mode, ...rest } });

  /** A font that is loading, and what has it arrive. */
  const fontOnItsWay = () => {
    let arrive = () => {};
    const ready = new Promise<void>((resolve) => (arrive = resolve));
    const fonts = Object.assign(new EventTarget(), { ready, status: 'loading' });
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    return () => {
      fonts.status = 'loaded';
      arrive();
    };
  };

  /** Notes what in a card's body is asked for its size or style, by whether it had boxes then. */
  const readsOf = (card: CardUnderTest) => {
    const reads = { awake: 0, resting: [] as string[] };
    const note = (item: Element) => {
      const body = item.closest('ha-card > :not(.header-container)');
      if (!body || body.parentElement !== frameOf(card)) return;
      if (rests(card)) reads.resting.push(item.className);
      else reads.awake++;
    };
    const { getComputedStyle } = window;
    window.getComputedStyle = (item, ...rest) => {
      note(item);
      return getComputedStyle(item, ...rest);
    };
    for (const name of ['getBoundingClientRect', 'getClientRects'] as const) {
      const real = (vi.isMockFunction(Element.prototype[name])
        ? vi.mocked(Element.prototype[name]).getMockImplementation()!
        : Element.prototype[name]) as unknown as () => never;
      vi.spyOn(Element.prototype, name).mockImplementation(function (this: Element) {
        note(this);
        return real.call(this);
      });
    }
    for (const name of ['offsetWidth', 'offsetHeight', 'clientHeight'] as const) {
      const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)!;
      Object.defineProperty(HTMLElement.prototype, name, {
        configurable: true,
        get(this: HTMLElement) {
          note(this);
          return real.get!.call(this) as number;
        },
      });
    }
    return reads;
  };

  afterEach(() => {
    document.documentElement.removeAttribute('class');
    delete (document as { fonts?: unknown }).fonts;
  });

  const theme = () => void (document.documentElement.className = 'dark');
  /** WebKit tells of one by its promise alone, which wakes no card. */
  const font = (arrive: () => void) => arrive();

  it.each([
    ['Grid, several days', grid('days'), theme],
    ['Grid, one day', grid('day'), theme],
    ['List, titles that scroll', agenda('list', titles), theme],
    ['List, titles cut after two lines', agenda('list', { title_max_lines: 2 }), theme],
    ['Summary', agenda('summary'), font],
  ])('waits for its boxes in %s, and does it then', async (_name, rest, ask) => {
    const arrive = fontOnItsWay();
    const card = await far(rest);
    await settle(card, 1000);
    const reads = readsOf(card);
    /** How much of its body is measured as it wakes, and in the frames after. */
    const wakes = async () => {
      expect(rests(card)).toBe(true);
      reads.awake = 0;
      (card as unknown as { _far: FarCard })._far.wake();
      await settle(card, 50);
      return reads.awake;
    };
    const unasked = await wakes();
    looks(card);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    reads.resting = [];

    ask(arrive);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    expect(reads.resting).toEqual([]);
    expect(await wakes()).toBeGreaterThan(unasked);
  });

  it.each([
    ['its weekdays, as a font arrives', 'fitWeekdays', {}],
    [
      'a list that grows, in a window of another height',
      'syncMonthListFit',
      { card_height: 'auto', card_max_height: '90vh' },
    ],
  ] as const)('waits for its boxes in a narrow month for %s', async (_name, pass, rest) => {
    const arrive = fontOnItsWay();
    const real = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      return this.matches('.month-weekday') ? new DOMRect(0, 0, 40, 20) : real.call(this);
    });
    const card = await far({ view: 'month', month: { mode: 'full_month' }, ...rest }, 300);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    const { _far, _month } = card as unknown as {
      _far: FarCard;
      _month: Record<typeof pass, () => void>;
    };
    const resting: boolean[] = [];
    const fit = _month[pass];
    vi.spyOn(_month, pass).mockImplementation(function (this: unknown) {
      resting.push(rests(card));
      fit.call(this);
    });
    arrive();
    window.dispatchEvent(new Event('resize'));
    await settle(card);
    expect(resting).toEqual([]);
    _far.wake();
    expect(resting).toEqual([false]);
  });

  it('fits the titles of Grid again as it wakes with its text in another font', async () => {
    const card = await far(grid('days'));
    tell(frameOf(card), 300, 40);
    await settle(card, 1000);
    expect(rests(card)).toBe(true);
    tell(frameOf(card), 0, 0);
    const { _far, _grid } = card as unknown as {
      _far: FarCard;
      _grid: { applyGridDisclosureSafety(): void };
    };
    const fits = vi.spyOn(_grid, 'applyGridDisclosureSafety');
    _far.wake();
    tell(frameOf(card), 300, 40);
    await settle(card, 50);
    expect(fits).not.toHaveBeenCalled();

    looks(card);
    await settle(card, 2000);
    expect(rests(card)).toBe(true);
    tell(frameOf(card), 0, 0);
    fits.mockClear();
    frameOf(card).querySelector<HTMLElement>('.event-title')!.style.letterSpacing = '2px';
    _far.wake();
    tell(frameOf(card), 300, 40);
    await settle(card, 50);
    expect(fits).toHaveBeenCalled();
  });

  it('asks for a frame of its own only where a far card keeps nothing it measures in it', () => {
    const src = join(process.cwd(), 'src');
    const asks = (readdirSync(src, { recursive: true }) as string[])
      .map((file) => file.split('\\').join('/'))
      .filter((file) => file.endsWith('.ts') && !file.startsWith('rendering/editor/'))
      .filter((file) => readFileSync(join(src, file), 'utf8').includes('requestAnimationFrame('));
    // One that fits something to its size goes through `measureSoon`. These move what somebody looks at,
    // draw the card, which wakes it, are of a panel over the page, or keep nothing where there is no size.
    expect(asks.sort()).toEqual([
      'calendar-card-pro.ts',
      'rendering/day-panel.ts',
      'rendering/edge-scroll.ts',
      'rendering/filter-controller.ts',
      'rendering/finger-pace.ts',
      'rendering/glide.ts',
      'rendering/grid-controller.ts',
      'rendering/grid-run.ts',
      'rendering/hours-shift.ts',
      'rendering/landing.ts',
      'rendering/notice.ts',
      'rendering/opened-day.ts',
      'rendering/opened-month.ts',
      'rendering/overlay.ts',
      'rendering/reading-place.ts',
      'rendering/reading-trace.ts',
      'rendering/relay.ts',
      'rendering/slide-path.ts',
      'rendering/visit-fence.ts',
      'todos/drag.ts',
      'todos/resize.ts',
      'todos/rests.ts',
      'todos/sidebar.ts',
      'todos/slide.ts',
      'todos/view.ts',
      'utils/after-paint.ts',
      'utils/lateness.ts',
      'utils/rests.ts',
      'utils/switch-motion.ts',
      'utils/title-motion-controller.ts',
      'year/dates.ts',
      'year/still.ts',
    ]);
  });

  it.each([
    ['the card', measureSoon],
    ['the to-do file', measureTodosSoon],
  ])('is dropped or done once, in %s', (_name, soon) => {
    const root = document.createElement('div');
    const frame = document.createElement('ha-card');
    root.append(frame);
    const measure = vi.fn();
    // A frame is up to 31 ms here, as the page's clock was set back.
    const pass = (ms = 40) => vi.advanceTimersByTime(ms);
    const wakes = () => {
      frame.removeAttribute(RESTS);
      frame.dispatchEvent(new Event(BOXED));
    };

    soon(root, measure);
    pass();
    expect(measure).toHaveBeenCalledTimes(1);

    soon(root, measure)();
    pass();
    expect(measure).toHaveBeenCalledTimes(1);

    // Come to rest before the frame, and again before the one after it woke.
    soon(root, measure);
    frame.setAttribute(RESTS, '');
    pass(500);
    wakes();
    frame.setAttribute(RESTS, '');
    pass(500);
    expect(measure).toHaveBeenCalledTimes(1);
    wakes();
    pass();
    wakes();
    pass();
    expect(measure).toHaveBeenCalledTimes(2);

    frame.setAttribute(RESTS, '');
    const drop = soon(root, measure);
    pass();
    drop();
    wakes();
    pass();
    expect(measure).toHaveBeenCalledTimes(2);
  });
});

describe('what hears sizes', () => {
  /** The panels over the page, which are no part of a card's body. */
  const OVER_THE_PAGE = ['rendering/popover-shell.ts', 'rendering/day-panel.ts'];

  it('is made in one place, so that nothing in a card measures it without its boxes', () => {
    const src = join(process.cwd(), 'src');
    const makes = (readdirSync(src, { recursive: true }) as string[])
      .map((file) => file.split('\\').join('/'))
      .filter((file) => file.endsWith('.ts') && !file.startsWith('rendering/editor/'))
      .filter((file) => readFileSync(join(src, file), 'utf8').includes('new ResizeObserver('));
    expect(makes.sort()).toEqual([...OVER_THE_PAGE, 'todos/rests.ts', 'utils/rests.ts'].sort());
  });

  it.each([
    ['the card', watchSizes],
    ['the to-do file', watchTodoSizes],
  ])('says nothing of what rests, in %s', (_name, watch) => {
    const heard = vi.fn();
    watch(heard);
    const [awake, resting, inside] = ['div', 'div', 'div'].map((each) =>
      document.createElement(each),
    );
    resting.append(inside);
    const { heard: told } = watched[watched.length - 1];
    const size = (target: Element, width: number, height = 20) => ({
      target,
      contentRect: { width, height },
      borderBoxSize: [{ inlineSize: width, blockSize: height }],
    });
    /** What it tells of these sizes. */
    const tells = (...sizes: unknown[]) => {
      heard.mockClear();
      told(sizes, undefined);
      return heard.mock.calls.map(([news]) => news as unknown[]);
    };
    const wide = size(inside, 300);
    expect(tells(wide)).toEqual([[wide]]);
    resting.setAttribute(RESTS, '');
    expect(tells(size(inside, 0, 0), size(resting, 300))).toEqual([]);
    expect(tells(size(inside, 0, 0), size(awake, 50))).toEqual([[size(awake, 50)]]);
    // Back at the size it had, it has no news, and at another it has.
    resting.removeAttribute(RESTS);
    expect(tells(wide)).toEqual([]);
    expect(tells(wide)).toEqual([[wide]]);
    resting.setAttribute(RESTS, '');
    tells(size(inside, 0, 0));
    resting.removeAttribute(RESTS);
    expect(tells(size(inside, 300, 21))).toEqual([[size(inside, 300, 21)]]);
    // Nor is the same size the same where its text is in another font.
    resting.setAttribute(RESTS, '');
    tells(size(inside, 0, 0));
    resting.removeAttribute(RESTS);
    resting.setAttribute(ANEW, '');
    expect(tells(size(inside, 300, 21))).toEqual([[size(inside, 300, 21)]]);
  });
});

describe('a card at rest', () => {
  it('still hears the sizes of its heading, which keeps its boxes', () => {
    const [frame, head, title] = ['ha-card', 'div', 'span'].map((each) =>
      document.createElement(each),
    );
    frame.setAttribute(RESTS, '');
    head.className = 'header-container';
    head.append(title);
    frame.append(head);
    expect([frame, head, title].map(hasBoxes)).toEqual([false, true, true]);
  });
});

describe('the stylesheet of a card at rest', () => {
  const rules = declarations(cardStyles.cssText).filter(({ selectors }) =>
    selectors.some((selector) => selector.startsWith(`ha-card[${RESTS}]`)),
  );

  it('takes the boxes of all but the heading, over any rule that lays a body out', () => {
    expect(rules.map(({ selectors, property, value }) => [selectors[0], property, value])).toEqual([
      [`ha-card[${RESTS}]`, 'height', 'var(--calendar-card-rest-height) !important'],
      [`ha-card[${RESTS}]`, 'min-height', '0 !important'],
      [`ha-card[${RESTS}]`, 'max-height', 'none !important'],
      [`ha-card[${RESTS}] > :not(.header-container)`, 'display', 'none !important'],
    ]);
  });

  it('is for a screen alone, so a page printed has every card whole', () => {
    for (const { at } of rules) expect(at).toEqual(['@media screen']);
  });
});
