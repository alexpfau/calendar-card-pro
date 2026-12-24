/**
 * How a card finds the dashboard it stands on, and that anything unexpected there means only that
 * it finds none: no error, and one line in the log.
 *
 * The elements stand as Home Assistant 2026.12 builds them. What it hands them is not a public
 * interface, so the second half gives the card everything it might turn into.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DashboardAround } from '../src/utils/dashboard-around';

type Config = Record<string, unknown>;
const TYPE = 'custom:calendar-card-pro';
const own = (title: string): Config => ({ type: TYPE, title, entities: ['calendar.anna'] });

const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null)
    Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};

/** A card in a section of a view, each with a shadow root of its own, the view holding `lovelace`. */
function placed(lovelace: PropertyDescriptor): Element {
  const view = document.createElement('div');
  Object.defineProperty(view, 'lovelace', lovelace);
  const section = document.createElement('div');
  const card = document.createElement('div');
  view.attachShadow({ mode: 'open' }).append(section);
  section.attachShadow({ mode: 'open' }).append(card);
  document.body.append(view);
  return card;
}

let around: (card: Element, config: unknown, now?: number) => DashboardAround | undefined;
let logged: string[];

beforeEach(async () => {
  // What was logged is remembered for the page, so each test gets a page of its own.
  vi.resetModules();
  ({ dashboardAround: around } = await import('../src/utils/dashboard-around'));
  logged = [];
  for (const level of ['info', 'log', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...text) => void logged.push(text.join(' ')));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the dashboard around a card', () => {
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(own);
  const config = freeze({
    views: [
      { sections: [{ cards: [a, { type: 'vertical-stack', cards: [b] }] }] },
      {
        cards: [
          { type: 'conditional', card: c },
          { type: 'markdown', content: TYPE },
        ],
      },
      { cards: [{ type: 'button', tap_action: { data: { content: d } } }] },
      { strategy: { type: 'original-states' } },
    ],
  });
  const lovelace = { config, editMode: false, urlPath: 'wall' };

  it('holds every card of ours, on every view and inside other cards, in order', () => {
    // Home Assistant freezes the configuration, so this is how it always arrives.
    expect(around(placed({ value: lovelace }), a, 7)).toEqual({
      path: 'wall',
      since: 7,
      editing: false,
      cards: [a, b, c, d],
    });
    expect(logged).toEqual([]);
  });

  it('knows a card by what its configuration says, copied or not', () => {
    expect(around(placed({ value: lovelace }), structuredClone(b))?.cards).toHaveLength(4);
  });

  it('says whether someone is editing it', () => {
    const editing = { ...lovelace, editMode: true };
    expect(around(placed({ value: editing }), a)?.editing).toBe(true);
  });

  it('tells the default dashboard, which has no address, from the others', () => {
    const paths = [null, 'wall'].map(
      (urlPath) => around(placed({ value: { ...lovelace, urlPath } }), a)?.path,
    );
    expect(paths).toEqual(['', 'wall']);
  });

  it('says since when the page has had it so, whichever card asks and however often', () => {
    const element = placed({ value: lovelace });
    const since = (now: number, value = lovelace) =>
      around(value === lovelace ? element : placed({ value }), a, now)?.since;
    const editing = { ...lovelace, editMode: true };
    const reread = { ...lovelace, config: structuredClone(config) };
    expect([since(1), since(5), since(6, editing), since(9, reread), since(10)]).toEqual([
      1, 1, 1, 9, 1,
    ]);
  });

  it('takes only cards of its own kind, so a dev build beside a release is another', () => {
    const dev = { ...a, type: `${TYPE}-dev` };
    const both = { ...lovelace, config: { views: [{ cards: [a, dev] }] } };
    expect(around(placed({ value: both }), dev)?.cards).toEqual([dev]);
  });
});

describe('a card that finds none', () => {
  const card = own('A');
  const throwing = {
    get views(): never {
      throw new Error('gone');
    },
  };
  const holding = (config: unknown, more: object = {}): PropertyDescriptor => ({
    value: { config, editMode: false, urlPath: null, ...more },
  });
  const fine = { views: [{ cards: [card] }] };

  it.each<[string, PropertyDescriptor]>([
    ['nothing on any ancestor', { value: undefined }],
    ['no configuration', { value: {} }],
    ['a configuration that is null', holding(null)],
    ['a configuration that is a function', holding(() => ({ views: [] }))],
    ['a configuration that is text', holding('views')],
    ['no views', holding({})],
    ['views that are no list', holding({ views: { 0: { cards: [card] } } })],
    ['views that are functions', holding({ views: [() => ({ cards: [card] })] })],
    ['no view at all', holding({ views: [] })],
    ['views without cards or sections', holding({ views: [{ title: 'One' }, null, 3] })],
    ['a view made by a strategy', holding({ views: [{ strategy: { type: 'x' } }] })],
    ['an address that is no text', holding(fine, { urlPath: 7 })],
    ['no address', holding(fine, { urlPath: undefined })],
    ['an edit mode that is neither on nor off', holding(fine, { editMode: 'yes' })],
    ['no edit mode', holding(fine, { editMode: undefined })],
    ['a getter that throws', holding(throwing)],
    ['`lovelace` itself throwing', { get: () => throwing.views }],
    [
      'a configuration that holds itself',
      (() => {
        const view: Config = {};
        view.self = view;
        return holding({ views: [view] });
      })(),
    ],
  ])('for %s, without an error or a second line in the log', (_what, lovelace) => {
    for (const element of [placed(lovelace), placed(lovelace)]) {
      expect(around(element, card)).toBeUndefined();
      expect(around(element, card)).toBeUndefined();
    }
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('An edit of this card starts every device over');
  });

  it('for a frozen one of another shape too', () => {
    expect(around(placed(holding(freeze({ views: 'none' }))), card)).toBeUndefined();
  });

  it('off the page', () => {
    expect(around(document.createElement('div'), card)).toBeUndefined();
  });

  it('logs a changed Home Assistant even after a pop-up found nothing', () => {
    around(document.createElement('div'), card);
    around(placed(holding({})), card);
    expect(logged).toHaveLength(2);
  });

  it('for a configuration that is none', () => {
    const lovelace = holding({ views: [{ cards: [card] }] });
    for (const config of [undefined, null, 'x', {}]) {
      expect(around(placed(lovelace), config)).toBeUndefined();
    }
  });
});
