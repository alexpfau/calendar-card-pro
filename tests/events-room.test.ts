/**
 * How tall the events area could be (`utils/events-room.ts`), which decides whether a form that
 * scrolls inside the card is drawn: read from the height a card is given, wrote or may take, never
 * from what it draws. happy-dom lays nothing out, so the sizes are the test's.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  EventsRoom,
  GivenUp,
  hasRoom,
  roomHeight,
  screenCap,
  unusedUnder,
} from '../src/utils/events-room';

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const sized = (element: HTMLElement, sizes: { offsetWidth?: number; offsetHeight?: number }) => {
  for (const [name, value] of Object.entries(sizes)) {
    Object.defineProperty(element, name, { value, configurable: true });
  }
  return element;
};

/** A card of 400px, 300 of them its events area with 12px of padding. */
function laidOut() {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const card = sized(document.createElement('div'), { offsetHeight: 400 });
  const area = sized(document.createElement('div'), { offsetWidth: 600, offsetHeight: 300 });
  area.style.paddingBottom = '12px';
  card.append(area);
  root.append(card);
  document.body.append(host);
  return { root, card, area };
}

describe('the length to measure', () => {
  it('is a month’s default height, or what the screen leaves', () => {
    expect(screenCap(true)).toBe('min(760px, 100svh - var(--calendar-card-screen-chrome, 72px))');
    expect(screenCap(false)).toBe('min(632px, 100svh - var(--calendar-card-screen-chrome, 72px))');
  });

  it('is what the author wrote before that, capped by what they allow', () => {
    expect(roomHeight({ height: 'auto', max: 'none' }, true)).toBe(screenCap(true));
    expect(roomHeight({ height: '500px', max: 'none' }, true)).toBe('500px');
    expect(roomHeight({ height: '500px', max: '30em' }, true)).toBe('min(500px, 30em)');
    expect(roomHeight({ height: 'auto', max: '400px' }, false)).toBe(
      `min(${screenCap(false)}, 400px)`,
    );
  });
});

describe('the floor', () => {
  it('is 320px to enter and 304 to stay', () => {
    expect([319, 320].map((px) => hasRoom(px, false))).toEqual([false, true]);
    expect([303, 304].map((px) => hasRoom(px, true))).toEqual([false, true]);
  });
});

describe('a form given up', () => {
  const card = {};
  const at = [card, 900] as const;

  it('comes back only once the other form reads more than it did', () => {
    const form = new GivenUp();
    expect(form.settle(true, true, 330, at, 'a')).toBe(true);
    expect(form.settle(false, true, 300, at, 'a')).toBe(false);
    const reads = [300, 280, 300, 325, 325].map((px) => form.settle(px >= 320, false, px, at, 'a'));
    expect(reads).toEqual([false, false, false, true, false]);
  });

  it('is tried a few times at most where each form reads itself, whatever they read', () => {
    const form = new GivenUp();
    // What the form that took over reads moves about; the one given up never has the room.
    const other = [270, 399, 295, 399, 270, 295, 399, 330, 399];
    let drawn = true;
    let tries = 0;
    for (let turn = 0; turn < 200; turn += 1) {
      drawn = form.settle(!drawn, drawn, drawn ? 1 : other[turn % other.length], at, 'a');
      if (drawn) tries += 1;
    }
    expect(tries).toBeLessThan(4);
  });

  it('is judged anew at another width, with another configuration or in another font', () => {
    const change = (given: ReadonlyArray<unknown>, look: string) => {
      const form = new GivenUp();
      form.settle(false, true, 300, at, 'large');
      expect(form.settle(true, false, 400, at, 'a')).toBe(false);
      return form.settle(true, false, 400, given, look);
    };
    expect(change(at, 'a')).toBe(false);
    expect(change([card, 901], 'a')).toBe(true);
    expect(change([{}, 900], 'a')).toBe(true);
    expect(change(at, 'b')).toBe(true);
  });
});

describe('the room', () => {
  it('is the height less everything on the card but the events area’s content', () => {
    const { root, card, area } = laidOut();
    const room = new EventsRoom(
      () => root,
      () => undefined,
    );
    // Of the card's 400px, 288 are content.
    expect(room.read(card, area, null)).toBe(288);
    room.read(card, area, '700px');
    sized(root.querySelector<HTMLElement>('[data-length]')!, { offsetHeight: 700 });
    expect(room.read(card, area, '700px')).toBe(588);
    room.release();
    expect(root.querySelector('[data-length]')).toBeNull();
  });

  it.each(['30%', '200px', 'calc(50% - 20px)'])(
    'counts what a cap of %s on the area leaves empty under it',
    (maxHeight) => {
      const card = document.createElement('ha-card');
      const area = document.createElement('div');
      card.append(area);
      vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({
        height: 700,
        bottom: 700,
      } as DOMRect);
      vi.spyOn(area, 'getBoundingClientRect').mockReturnValue({ bottom: 300 } as DOMRect);
      Object.defineProperty(card, 'offsetHeight', { value: 700 });
      document.body.append(card);
      expect(unusedUnder(area, card, true)).toBe(0);
      // Stretched by a neighbor or the box around it, with no cap on the area at all.
      expect(unusedUnder(area, card)).toBe(400);
      area.style.maxHeight = maxHeight;
      expect(unusedUnder(area, card, true)).toBe(400);
      card.remove();
    },
  );

  it('is unknown where nothing is laid out', () => {
    const { root, card, area } = laidOut();
    const room = new EventsRoom(
      () => root,
      () => undefined,
    );
    sized(area, { offsetWidth: 0 });
    expect(room.read(card, area, null)).toBeNull();
  });

  it('is measured on one hidden element, which hears the screen change it', () => {
    const heard: Array<() => void> = [];
    const watched: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(changed: () => void) {
          heard.push(changed);
        }
        observe = (element: Element) => watched.push(element);
        disconnect = () => undefined;
      },
    );
    const { root, card, area } = laidOut();
    const changed = vi.fn();
    const room = new EventsRoom(() => root, changed);
    room.read(card, area, '700px');
    room.read(card, area, '60vh');
    expect(watched).toHaveLength(1);
    expect(root.querySelectorAll('[data-length]')).toHaveLength(1);
    expect(watched[0].getAttribute('aria-hidden')).toBe('true');
    expect((watched[0] as HTMLElement).style.position).toBe('fixed');
    heard[0]();
    expect(changed).toHaveBeenCalledOnce();
  });
});
