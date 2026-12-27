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
    told,
    tell: (notice: Notice, left: number) => {
      told.push([notice, left]);
      if (card.isConnected) showNotice(made, notice, left, true);
    },
    takeFocus: () => card.shadowRoot!.querySelector<HTMLElement>('.in-card')!.focus(),
  };
  return made;
}

const element = (of: NoticeHost) =>
  of.card.shadowRoot!.querySelector<CardNotice>('calendar-card-pro-dev-notice')!;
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
      { screen: TABLET, card: box(700, 100, 400, 150) },
      { left: 760, top: 728 },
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
});

describe('the keyboard and a screen reader', () => {
  it('is told once, without the focus moving, and not again as it comes back', async () => {
    const on = host();
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    showNotice(on, MOVED, 8000);
    // An empty region first: its words are what a screen reader hears.
    expect(noticeOf(on.card)?.said).toBe('');
    await pass(100);
    expect(noticeOf(on.card)?.said).toBe('Dentist. Moved to 11:00. Undo');
    expect(document.activeElement).toBe(field);
    showNotice(on, LINE, 4000);
    await pass(4300);
    expect(noticeOf(on.card)).toMatchObject({ text: 'Moved to 11:00', said: '' });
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

describe('what is over it, and where its card goes', () => {
  it('steps aside for what covers it, its time held, and comes back', async () => {
    const on = host();
    let over: Element | null = null;
    vi.spyOn(document, 'elementFromPoint').mockImplementation(() => over ?? on.card);
    Object.assign(on.card.shadowRoot!, { elementFromPoint: () => element(on) });
    showNotice(on, MOVED, 8000);
    await pass(1000);
    expect(element(on).hasAttribute('aside')).toBe(false);
    over = document.body.appendChild(document.createElement('dialog'));
    await pass(300);
    expect(element(on).hasAttribute('aside')).toBe(true);
    // A Tab is the dialog's then.
    expect(key('Tab').defaultPrevented).toBe(false);
    await pass(60_000);
    over = null;
    await pass(300);
    expect(element(on).hasAttribute('aside')).toBe(false);
    await pass(6000);
    expect(noticeOf(on.card)).toBeDefined();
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
    full.tell = (notice, left) => showNotice(opener, notice, left, true);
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

  it('is not drawn in a browser without popovers', () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    const on = host();
    expect(showNotice(on, MOVED, 8000)).toBe(false);
    expect(on.card.shadowRoot!.childElementCount).toBe(1);
  });
});
