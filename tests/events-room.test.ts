/**
 * How tall the events area could be (`utils/events-room.ts`), which decides whether a form that
 * scrolls inside the card is drawn: read from the height a card is given, wrote or may take, never
 * from what it draws. happy-dom lays nothing out, so the sizes are the test's.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EventsRoom, hasRoom, roomHeight, screenCap } from '../src/utils/events-room';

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
    expect(screenCap(true)).toBe('min(760px, 100svh - 72px)');
    expect(screenCap(false)).toBe('min(632px, 100svh - 72px)');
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
