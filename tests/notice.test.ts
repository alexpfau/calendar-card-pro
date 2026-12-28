import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { noticeOf, withPopovers } from './helpers/popover-api';
import {
  type Box,
  type CardNotice,
  type Notice,
  type NoticeHost,
  placeNotice,
  showNotice,
} from '../src/rendering/notice';
import en from '../src/translations/languages/en.json';
import { deepActiveElement } from '../src/utils/focus';
import { noticeTime } from '../src/utils/notice-time';

/**
 * The card's messages (`rendering/notice.ts`, backlog item 993). What a layout decides, the place and
 * what covers it, is read from boxes given here; only a browser draws it.
 */

const UNDO = vi.fn();
const MOVED: Notice = {
  text: 'Moved to 11:00',
  action: { text: 'Undo', run: UNDO },
  event: { title: 'Dentist', color: 'red' },
  about: 'dentist',
};
const LINE: Notice = { text: 'Lists open · Close lists to return to Grid' };

function host() {
  const card = document.createElement('div');
  card.attachShadow({ mode: 'open' }).innerHTML = '<button class="in-card"></button>';
  document.body.append(card);
  const told: Array<[Notice, number]> = [];
  const made = {
    card,
    dark: false,
    language: 'en',
    allows: () => true,
    told,
    tell: (notice: Notice, left: number) => {
      told.push([notice, left]);
      if (card.isConnected) showNotice(made, notice, left);
    },
    takeFocus: () => card.shadowRoot!.querySelector<HTMLElement>('.in-card')!.focus(),
  };
  return made;
}

const element = (of: NoticeHost) =>
  of.card.shadowRoot!.querySelector<CardNotice>('calendar-card-pro-dev-notice')!;
/** Lets an element of the page lie over a part of the message, as the browser would answer. */
function coverable(on: ReturnType<typeof host>) {
  const over: { element?: Element; at: (x: number, y: number) => boolean } = { at: () => true };
  vi.spyOn(document, 'elementFromPoint').mockImplementation((x, y) =>
    over.element && over.at(x, y) ? over.element : on.card,
  );
  Object.assign(on.card.shadowRoot!, { elementFromPoint: () => element(on) });
  return over;
}
const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
};
const key = (name: string, more: KeyboardEventInit = {}) => {
  const ev = new KeyboardEvent('keydown', { key: name, cancelable: true, bubbles: true, ...more });
  window.dispatchEvent(ev);
  return ev;
};

beforeEach(() => {
  vi.useFakeTimers();
  withPopovers();
  UNDO.mockClear();
});
afterEach(async () => {
  // Whatever stands ends with its test.
  for (let i = 0; i < 3; i += 1) await pass(10_000);
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('where a message stands', () => {
  const box = (left: number, top: number, width: number, height: number): Box => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  const TABLET = box(0, 56, 1200, 744);
  const PHONE = box(0, 56, 390, 754);
  const SIZE = { width: 280, height: 60 };
  /** As wide as its room where that is narrow. */
  const measure = (room: number, narrow: boolean) =>
    narrow ? { width: Math.min(440, room), height: SIZE.height } : SIZE;

  it.each<[string, { screen: Box; card: Box; event?: Box }, { left: number; top: number }]>([
    [
      'in the middle of its card’s foot',
      { screen: TABLET, card: box(100, 100, 500, 500) },
      { left: 210, top: 528 },
    ],
    ['across a narrow card', { screen: PHONE, card: box(8, 80, 374, 560) }, { left: 16, top: 572 }],
    [
      'at the foot of what is in sight of a card that runs on below the screen',
      { screen: TABLET, card: box(100, 100, 500, 2000) },
      { left: 210, top: 728 },
    ],
    [
      'where it stood, for an event elsewhere',
      { screen: TABLET, card: box(100, 100, 900, 600), event: box(400, 300, 120, 60) },
      { left: 410, top: 628 },
    ],
    [
      'beside the event it would cover, on the nearer side',
      { screen: TABLET, card: box(100, 100, 900, 600), event: box(400, 620, 120, 60) },
      { left: 530, top: 628 },
    ],
    [
      'on the other side where the nearer has no room',
      { screen: TABLET, card: box(100, 100, 700, 600), event: box(480, 620, 250, 60) },
      { left: 190, top: 628 },
    ],
    [
      'at the foot of the screen where neither side has room',
      { screen: PHONE, card: box(8, 80, 374, 560), event: box(200, 580, 150, 40) },
      { left: 12, top: 738 },
    ],
    [
      'above the event where that is at the foot of the screen, too',
      { screen: PHONE, card: box(0, 56, 390, 754), event: box(200, 740, 150, 40) },
      { left: 12, top: 670 },
    ],
    [
      'at the foot of the screen, in line with it, for a card too low to hold it',
      { screen: TABLET, card: box(700, 100, 400, 75) },
      { left: 760, top: 728 },
    ],
    [
      'in a card just high enough for it',
      { screen: TABLET, card: box(100, 100, 500, 84) },
      { left: 210, top: 112 },
    ],
    [
      'there for a card scrolled nearly out of sight',
      { screen: TABLET, card: box(100, -420, 500, 500) },
      { left: 210, top: 728 },
    ],
    [
      'inside the screen for a card at its side',
      { screen: TABLET, card: box(1080, 100, 120, 500) },
      { left: 908, top: 728 },
    ],
  ])('stands %s', (_where, ground, at) => {
    expect(placeNotice(ground, measure)).toEqual(at);
  });

  // 200% text on a narrow phone: 202 px of the card were in sight, and the message was 349 px high.
  it('never begins above the screen, however high it is', () => {
    const screen = box(0, 56, 320, 512);
    const high = (room: number) => ({ width: room, height: 349 });
    expect(placeNotice({ screen, card: box(0, -400, 320, 658) }, high)).toEqual({
      left: 12,
      top: 207,
    });
    const low = box(0, 56, 568, 264);
    expect(placeNotice({ screen: low, card: box(0, 56, 568, 900) }, high).top).toBe(64);
  });
});

describe('how long it stands', () => {
  it('stands 8 seconds with a button, and 4 to 8 by its length without', () => {
    expect(noticeTime(MOVED)).toBe(8000);
    expect(noticeTime({ text: 'Not saved' })).toBe(4000);
    expect(noticeTime({ text: en.eventUnchecked })).toBeGreaterThan(4500);
    expect(noticeTime({ text: en.eventUnchecked })).toBeLessThan(8000);
    expect(noticeTime({ text: en.eventUnchecked.repeat(3) })).toBe(8000);
    // A sign of Japanese takes as long as two letters.
    expect(noticeTime({ text: '確認'.repeat(25) })).toBe(7000);
  });

  it('goes by itself', async () => {
    const on = host();
    expect(showNotice(on, MOVED, 8000)).toBe(true);
    await pass(7900);
    expect(noticeOf(on.card)).toMatchObject({ title: 'Dentist', text: 'Moved to 11:00' });
    await pass(400);
    expect(noticeOf(on.card)).toBeUndefined();
    expect(UNDO).not.toHaveBeenCalled();
  });

  it.each([
    ['the pointer', 'pointerenter', 'pointerleave'],
    ['focus', 'focusin', 'focusout'],
  ])('waits while %s is on it, and stands 2 seconds more at least', async (_by, on, off) => {
    const { card } = host();
    showNotice({ ...host(), card }, MOVED, 8000);
    await pass(7500);
    noticeOf(card)!.panel.dispatchEvent(new Event(on));
    await pass(30_000);
    noticeOf(card)!.panel.dispatchEvent(new Event(off));
    await pass(1900);
    expect(noticeOf(card)).toBeDefined();
    await pass(400);
    expect(noticeOf(card)).toBeUndefined();
  });
});

describe('one at a time', () => {
  it('gives way to a line, and its Undo comes back once that has gone', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    await pass(1000);
    showNotice(on, LINE, 4000);
    expect(noticeOf(on.card)).toMatchObject({ text: LINE.text, button: null });
    await pass(4300);
    expect(noticeOf(on.card)?.text).toBe('Moved to 11:00');
    const { button } = noticeOf(on.card)!;
    button!.click();
    button!.click();
    expect(UNDO).toHaveBeenCalledOnce();
    // For what was left of its time.
    expect(on.told).toEqual([[MOVED, expect.closeTo(7000, -2)]]);
  });

  it('comes back from another card’s line, and through a second one', async () => {
    const [one, other] = [host(), host()];
    showNotice(one, MOVED, 8000);
    showNotice(other, LINE, 4000);
    await pass(300);
    expect(noticeOf(one.card)).toBeUndefined();
    showNotice(other, { text: 'Another' }, 4000);
    await pass(4300);
    expect(noticeOf(other.card)).toBeUndefined();
    expect(noticeOf(one.card)?.button?.textContent?.trim()).toBe('Undo');
  });

  it('does not where the line is about the same event, or another Undo took its place', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    showNotice(on, { text: en.eventGone, failed: true, about: 'dentist' }, 4000);
    expect(noticeOf(on.card)?.failed).toBe(true);
    await pass(4300);
    expect(noticeOf(on.card)).toBeUndefined();
    showNotice(on, MOVED, 8000);
    showNotice(on, { ...MOVED, text: 'Moved to 12:00', about: 'lunch' }, 8000);
    await pass(8300);
    expect([noticeOf(on.card), on.told]).toEqual([undefined, []]);
  });

  /** A line said only while it is true, as what opening the lists took. */
  const whileTrue = () => {
    const is = { true: true };
    return { is, line: { ...LINE, holds: () => is.true } };
  };
  /** A card that asks a line whether it is true, as the real one does. */
  const asking = () => {
    const on = host();
    const { tell } = on;
    on.tell = (notice, left) => {
      if (notice.holds?.() !== false) tell(notice, left);
    };
    return on;
  };

  it.each<[string, Notice]>([
    ['an Undo', MOVED],
    ['what didn’t work', { text: en.eventGone, failed: true, about: 'dentist' }],
  ])('lets %s go before a line that can wait', async (_what, first) => {
    const [on, other] = [asking(), host()];
    showNotice(other, first, 4000);
    await pass(500);
    expect(showNotice(on, whileTrue().line, 4000)).toBe(true);
    await pass(3000);
    expect([noticeOf(other.card)?.text, noticeOf(on.card)]).toEqual([first.text, undefined]);
    await pass(1000);
    expect([noticeOf(other.card), noticeOf(on.card)?.text]).toEqual([undefined, LINE.text]);
    // And takes its place from it.
    showNotice(other, first, 4000);
    await pass(300);
    expect([noticeOf(other.card)?.text, noticeOf(on.card)]).toEqual([first.text, undefined]);
    await pass(4300);
    expect([noticeOf(other.card), noticeOf(on.card)]).toEqual([undefined, undefined]);
  });

  it('lets an Undo that made way go before it as well', async () => {
    const on = asking();
    showNotice(on, MOVED, 8000);
    showNotice(on, { text: 'Another' }, 4000);
    showNotice(on, whileTrue().line, 4000);
    expect(noticeOf(on.card)?.text).toBe('Another');
    await pass(4300);
    expect(noticeOf(on.card)?.text).toBe('Moved to 11:00');
    await pass(8000);
    expect(noticeOf(on.card)?.text).toBe(LINE.text);
  });

  it('never says a line that is no longer true once its turn comes', async () => {
    const on = asking();
    const { is, line } = whileTrue();
    showNotice(on, MOVED, 4000);
    showNotice(on, line, 4000);
    is.true = false;
    await pass(4300);
    expect(noticeOf(on.card)).toBeUndefined();
    showNotice(on, LINE, 4000);
    await pass(4300);
    expect(noticeOf(on.card)).toBeUndefined();
  });
});

describe('the keyboard and a screen reader', () => {
  it('is told once, without the focus moving, and not again as it comes back', async () => {
    const on = host();
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    showNotice(on, { ...MOVED }, 8000);
    // An empty region first: its words are what a screen reader hears.
    expect(noticeOf(on.card)?.said).toBe('');
    await pass(100);
    expect(noticeOf(on.card)?.said).toBe('Dentist. Moved to 11:00. Undo');
    expect(document.activeElement).toBe(field);
    showNotice(on, LINE, 4000);
    await pass(4300);
    expect(noticeOf(on.card)).toMatchObject({ text: 'Moved to 11:00', said: '' });
  });

  it('is told as it comes back where a line took its place before it was', async () => {
    const [one, other] = [host(), host()];
    showNotice(one, { ...MOVED }, 8000);
    await pass(10);
    showNotice(other, LINE, 4000);
    await pass(4350);
    expect(noticeOf(one.card)?.said).toBe('Dentist. Moved to 11:00. Undo');
  });

  it('is told once nothing keeps it from being heard', async () => {
    const on = host();
    const over = coverable(on);
    over.element = document.body.appendChild(document.createElement('dialog'));
    showNotice(on, { ...MOVED }, 8000);
    await pass(500);
    expect(element(on).shadowRoot!.querySelector('[role="status"]')!.textContent!.trim()).toBe('');
    over.element = undefined;
    await pass(300);
    expect(noticeOf(on.card)?.said).toBe('Dentist. Moved to 11:00. Undo');

    // Nor where something opens just before it would be told.
    showNotice(on, { ...MOVED }, 8000);
    await pass(20);
    over.element = document.body.appendChild(document.createElement('dialog'));
    await pass(40);
    expect(noticeOf(on.card)?.said).toBe('');
  });

  it('is told in the card’s language, the event’s name on its own', async () => {
    const on = { ...host(), language: 'de' };
    showNotice(on, { ...MOVED, text: 'Verschoben auf 11:00' }, 8000);
    await pass(100);
    const status = element(on).shadowRoot!.querySelector('[role="status"]')!;
    expect([status.getAttribute('lang'), status.querySelector('bdi')?.textContent]).toEqual([
      'de',
      'Dentist',
    ]);
  });

  it('is pressed by Enter once, whatever has focus while the key is held on', () => {
    const on = host();
    const inCard = on.card.shadowRoot!.querySelector<HTMLElement>('.in-card')!;
    const enter = (at: Element, repeat: boolean) => {
      const ev = new KeyboardEvent('keydown', {
        key: 'Enter',
        cancelable: true,
        bubbles: true,
        composed: true,
        repeat,
      });
      at.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    inCard.focus();
    showNotice(on, MOVED, 8000);
    key('Tab');
    const { button } = noticeOf(on.card)!;
    // Held down since before Tab: it was never pressed here.
    expect(enter(button!, true)).toBe(true);
    expect(enter(button!, false)).toBe(false);
    button!.click();
    expect([UNDO.mock.calls.length, deepActiveElement()]).toEqual([1, inCard]);
    expect(enter(inCard, true)).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    expect(enter(inCard, false)).toBe(false);
  });

  it('takes the first Tab from the card to its button, and gives the next ones back', () => {
    const on = host();
    const inCard = on.card.shadowRoot!.querySelector<HTMLElement>('.in-card')!;
    inCard.focus();
    showNotice(on, MOVED, 8000);
    const { button } = noticeOf(on.card)!;
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(deepActiveElement()).toBe(button);
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(deepActiveElement()).toBe(inCard);
    expect(key('Tab').defaultPrevented).toBe(false);
  });

  it('leaves a Tab elsewhere on the page alone', () => {
    const on = host();
    document.body.appendChild(document.createElement('input')).focus();
    showNotice(on, MOVED, 8000);
    expect(key('Tab').defaultPrevented).toBe(false);
  });

  it('goes on Escape from its button alone, which nothing else hears', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    expect(key('Escape').defaultPrevented).toBe(false);
    expect(noticeOf(on.card)).toBeDefined();
    key('Tab');
    const ev = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
      bubbles: true,
      composed: true,
    });
    noticeOf(on.card)!.button!.dispatchEvent(ev);
    document.removeEventListener('keydown', heard);
    expect([ev.defaultPrevented, heard.mock.calls.length]).toEqual([true, 0]);
    await pass(300);
    expect(noticeOf(on.card)).toBeUndefined();
    // The card's, since the drag before it left focus nowhere.
    expect(deepActiveElement()?.className).toBe('in-card');
  });
});

describe('what a press is for', () => {
  const point = (at: Element, type: string) =>
    at.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true }));
  const click = (at: Element, detail: number) =>
    at.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
  const CHOIR = vi.fn();
  const NEXT: Notice = { ...MOVED, about: 'choir', action: { text: 'Undo', run: CHOIR } };
  beforeEach(() => void CHOIR.mockClear());

  it('is the message it began on, not one that took its place under it', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    const first = noticeOf(on.card)!.button!;
    point(first, 'pointerdown');
    showNotice(on, NEXT, 8000);
    const { button } = noticeOf(on.card)!;
    expect(button).not.toBe(first);
    point(button!, 'pointerup');
    click(button!, 1);
    // Nor by anything that still holds the button it took away.
    click(first, 0);
    expect([UNDO.mock.calls.length, CHOIR.mock.calls.length]).toEqual([0, 0]);
    point(button!, 'pointerdown');
    point(button!, 'pointerup');
    click(button!, 1);
    expect([UNDO.mock.calls.length, CHOIR.mock.calls.length]).toEqual([0, 1]);
  });

  it('is what lay there before the message came', () => {
    const on = host();
    point(on.card, 'pointerdown');
    showNotice(on, MOVED, 8000);
    const { button } = noticeOf(on.card)!;
    point(button!, 'pointerup');
    click(button!, 1);
    expect(UNDO).not.toHaveBeenCalled();
  });

  it.each([
    ['a key, right after a pointer was elsewhere', 0, 0],
    ['a screen reader, which may count it as a click', 1, 600],
  ])('works by %s', async (_by, detail, later) => {
    const on = host();
    point(on.card, 'pointerdown');
    point(on.card, 'pointerup');
    showNotice(on, MOVED, 8000);
    await pass(later);
    click(noticeOf(on.card)!.button!, detail);
    expect(UNDO).toHaveBeenCalledOnce();
  });
});

describe('what the card allows', () => {
  it('goes at once where the card no longer does, and no press on it works', async () => {
    const on = host();
    let allowed = true;
    on.allows = () => allowed;
    showNotice(on, { ...MOVED }, 8000);
    const { button } = noticeOf(on.card)!;
    allowed = false;
    button!.click();
    expect([UNDO.mock.calls.length, noticeOf(on.card)]).toEqual([0, undefined]);

    allowed = true;
    showNotice(on, { ...MOVED }, 8000);
    allowed = false;
    await pass(20);
    expect([noticeOf(on.card), on.told]).toEqual([undefined, []]);
    await pass(100);
    expect(element(on).shadowRoot!.textContent).not.toContain('Dentist');
  });
});

describe('what is over it, and where its card goes', () => {
  it('steps aside for what covers it, its time held, and comes back', async () => {
    const on = host();
    const over = coverable(on);
    showNotice(on, MOVED, 8000);
    await pass(1000);
    expect(element(on).hasAttribute('aside')).toBe(false);
    over.element = document.body.appendChild(document.createElement('dialog'));
    await pass(300);
    expect(element(on).hasAttribute('aside')).toBe(true);
    // A Tab is the dialog's then.
    expect(key('Tab').defaultPrevented).toBe(false);
    await pass(60_000);
    over.element = undefined;
    await pass(300);
    expect(element(on).hasAttribute('aside')).toBe(false);
    await pass(6000);
    expect(noticeOf(on.card)).toBeDefined();
  });

  it('steps aside for what covers its button alone, which gives its focus back', async () => {
    const on = host();
    const inCard = on.card.shadowRoot!.querySelector<HTMLElement>('.in-card')!;
    inCard.focus();
    const over = coverable(on);
    showNotice(on, MOVED, 8000);
    const { button } = noticeOf(on.card)!;
    vi.spyOn(button!, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 0, 80, 36));
    over.at = (x) => x > 250;
    over.element = document.body.appendChild(document.createElement('div'));
    // Seen before the next look, so the Tab is not taken either.
    expect(key('Tab').defaultPrevented).toBe(false);
    expect(element(on).hasAttribute('aside')).toBe(true);
    over.element = undefined;
    await pass(200);
    key('Tab');
    expect(deepActiveElement()).toBe(button);
    over.element = document.body.appendChild(document.createElement('div'));
    button!.click();
    await pass(200);
    expect([UNDO.mock.calls.length, deepActiveElement()]).toEqual([0, inCard]);
  });

  it('steps aside for what covers its event’s name, but not for words out of its own sight', async () => {
    const on = host();
    const over = coverable(on);
    showNotice(on, MOVED, 8000);
    const { panel } = noticeOf(on.card)!;
    const place = (selector: string, ...box: [number, number, number, number]) =>
      vi
        .spyOn(panel.querySelector(selector)!, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(...box));
    place('#words', 100, 0, 200, 40);
    place('b bdi', 100, 0, 60, 20);
    over.at = (_x, y) => y === 10;
    over.element = document.body.appendChild(document.createElement('div'));
    await pass(200);
    expect(element(on).hasAttribute('aside')).toBe(true);
    // Scrolled up, where the page behind the message is.
    over.at = (_x, y) => y < 0;
    place('b bdi', 100, -60, 60, 20);
    await pass(200);
    expect(element(on).hasAttribute('aside')).toBe(false);
  });

  it('is handed on with what is left of its time where its card leaves the page', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    await pass(3000);
    on.card.remove();
    await pass(100);
    expect(on.told).toEqual([[MOVED, expect.closeTo(5000, -2)]]);
  });

  it('is one of one still where another card says it on, as the opener of full size does', async () => {
    const [opener, full] = [host(), host()];
    full.tell = (notice, left) => showNotice(opener, notice, left);
    showNotice(full, MOVED, 8000);
    showNotice(full, LINE, 4000);
    full.card.remove();
    await pass(100);
    expect(noticeOf(opener.card)?.text).toBe(LINE.text);
    // Its Undo, which made way for the line, comes there as well, and gives way again.
    await pass(4300);
    expect(noticeOf(opener.card)?.text).toBe('Moved to 11:00');
    const other = host();
    showNotice(other, { text: 'Another' }, 4000);
    await pass(300);
    expect([noticeOf(opener.card), noticeOf(other.card)?.text]).toEqual([undefined, 'Another']);
  });

  it('stays where the page only moves its card', async () => {
    const on = host();
    showNotice(on, MOVED, 8000);
    document.body.appendChild(document.createElement('section')).append(on.card);
    await pass(100);
    expect([on.told, noticeOf(on.card)?.text]).toEqual([[], 'Moved to 11:00']);
  });

  it('runs on there, though what held it was left behind', async () => {
    const on = host();
    on.card.shadowRoot!.querySelector<HTMLElement>('.in-card')!.focus();
    showNotice(on, MOVED, 8000);
    key('Tab');
    const { panel } = noticeOf(on.card)!;
    panel.dispatchEvent(new Event('focusin'));
    panel.dispatchEvent(new Event('pointerenter'));
    await pass(20_000);
    // WebKit says nothing of either as an element is moved.
    const move = document.body.appendChild(document.createElement('section'));
    panel.addEventListener('focusout', (ev) => ev.stopImmediatePropagation(), true);
    move.append(on.card);
    (deepActiveElement() as HTMLElement | null)?.blur();
    await pass(6000);
    expect(noticeOf(on.card)).toBeDefined();
    await pass(2500);
    expect(noticeOf(on.card)).toBeUndefined();
  });

  it('is not drawn in a browser without popovers', () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    const on = host();
    expect(showNotice(on, MOVED, 8000)).toBe(false);
    expect(on.card.shadowRoot!.childElementCount).toBe(1);
  });
});
