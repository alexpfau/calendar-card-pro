/**
 * A card far out of the window (`far-cards.test.ts`) as the card itself: what measures its body waits
 * until that has its boxes again, or has it woken first (backlog item 1090).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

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
import { watchSizes as watchTodoSizes } from '../src/todos/rests';
import { ANEW, RESTS, hasBoxes, watchSizes } from '../src/utils/rests';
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
const far = async (rest: Record<string, unknown> = {}) => {
  const given = { card_height: '760px', ...rest };
  await mount({}, 900, given);
  const card = await mount({}, 900, given);
  await settle(card, REST);
  vi.spyOn(card, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 9000, 900, 760));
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
    expect(end.textContent).toMatch(/^Month/);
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
