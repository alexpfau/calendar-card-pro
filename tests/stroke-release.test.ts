/**
 * What a finger came down on goes dark once it is a stroke (`interaction/stroke-release.ts`): a browser keeps
 * `:active` for as long as the finger is down, and Safari at times for longer.
 */
import { readFileSync, readdirSync } from 'node:fs';

import { css } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { PRESSED, WASHES, releasesStroke } from '../src/interaction/stroke-release';
import { STANDS_FOR_MORE } from '../src/rendering/activation';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';
import { yearStyles } from '../src/year/styles';

afterEach(() => document.body.replaceChildren());

/** A card with an event in a row of its list, and a finger on it. */
function draw() {
  const card = document.createElement('div');
  card.innerHTML =
    '<div class="content-container"><table><tr><td><div class="event-button"><b></b></div></td></tr></table></div>';
  document.body.append(card);
  card.addEventListener('pointerdown', releasesStroke);
  const on = card.querySelector('b')!;
  const send = (type: string, x = 100, more: PointerEventInit = {}) =>
    on.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        bubbles: true,
        composed: true,
        clientX: x,
        clientY: 50,
        ...more,
      }),
    );
  const unwashed = () =>
    [...card.querySelectorAll<HTMLElement>('*')]
      .filter(({ style }) => style.getPropertyValue('--calendar-card-wash-pressed') !== '')
      .map((each) => each.className || each.localName);
  return { card, send, unwashed };
}

describe('a finger on an event', () => {
  it('has the event lit until it has moved too far for a tap', () => {
    const { send, unwashed } = draw();
    send('pointerdown');
    send('pointermove', 107);
    expect(unwashed()).toEqual([]);
    send('pointermove', 109);
    // The row's cell as well, which draws the wash in a list.
    expect(unwashed()).toEqual(['td', 'event-button']);
  });

  it('leaves it dark as it lifts, and lets it light up again with the next press', () => {
    const { card, send, unwashed } = draw();
    const was = card.innerHTML;
    send('pointerdown');
    send('pointermove', 60);
    send('pointerup', 40);
    expect(unwashed()).toHaveLength(2);
    send('pointerdown');
    expect(unwashed()).toEqual([]);
    expect(card.innerHTML).toBe(was);
  });

  it('lets it light up again for a key pressed on it', () => {
    const { card, send, unwashed } = draw();
    send('pointerdown');
    send('pointermove', 60);
    send('pointerup', 40);
    expect(unwashed()).toHaveLength(2);
    card.querySelector('b')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(unwashed()).toEqual([]);
  });

  it('lets go of it as the browser scrolls, and not for another finger', () => {
    const { send, unwashed } = draw();
    send('pointerdown');
    send('pointerdown', 200, { pointerId: 2, isPrimary: false });
    send('pointermove', 300, { pointerId: 2, isPrimary: false });
    expect(unwashed()).toEqual([]);
    send('pointercancel');
    expect(unwashed()).toHaveLength(2);
  });

  it('hears nothing once it lifted, or for a mouse, which presses what it leaves no longer', () => {
    const { send, unwashed } = draw();
    send('pointerdown');
    send('pointerup');
    send('pointermove', 300);
    send('pointerdown', 100, { pointerType: 'mouse' });
    send('pointermove', 300, { pointerType: 'mouse' });
    expect(unwashed()).toEqual([]);
  });
});

it('knows every color a press washes the days with', () => {
  const known = WASHES.map(([name]) => name);
  const read = new Set<string>();
  for (const text of [cardStyles, todoStyles(css), yearStyles].map(({ cssText }) => cssText)) {
    for (const { selectors, value } of declarations(text)) {
      if (!selectors.some((each) => each.includes(':active'))) continue;
      for (const [, name] of value.matchAll(/var\(\s*(--[\w-]*pressed[\w-]*)/g)) read.add(name);
    }
  }
  // The toolbar's own, which no finger swipes over.
  expect([...read].filter((name) => !known.includes(name))).toEqual([
    '--calendar-card-toolbar-step-pressed',
  ]);
  expect(known.filter((name) => !read.has(name))).toEqual([]);
});

/** Drawn as buttons, which their selectors don't say; a date is one where a press opens its day. */
const BUTTONS = [
  '.day',
  '.day-way-back',
  '.legend-menu-row',
  '.mode-auto',
  '.mode-step',
  '.month-fold',
  '.todo-add-row',
  '.todo-add-to',
  '.todo-more',
  '.todo-overdue-toggle',
  '.todo-picker',
  '.todo-title-menu',
];

it('reaches every one of them where it is set: on what it lets go of, or on something around that', () => {
  const known = new Set<string>(WASHES.map(([name]) => name));
  const beyond = new Set<string>();
  for (const text of [cardStyles, todoStyles(css), yearStyles].map(({ cssText }) => cssText)) {
    for (const { selectors, property } of declarations(text)) {
      if (!known.has(property)) continue;
      for (const selector of selectors) {
        // What the rule is about: the last of the selector, without what it has to be like.
        const last = selector
          .replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, '')
          .split(/[\s>+~]+/)
          .pop()!;
        const [name, pseudo] = [last.replace(/:.*/, ''), /::[\w-]+/.exec(last)];
        const isButton = BUTTONS.some((each) => name.split(/(?=[.[])/)[0] === each);
        const tag = isButton ? 'button' : (/^[\w-]+/.exec(name)?.[0] ?? 'div');
        const element = document.createElement(tag);
        element.className = [...name.matchAll(/\.([\w-]+)/g)].map(([, each]) => each).join(' ');
        if (pseudo || !element.matches(PRESSED)) beyond.add(last);
      }
    }
  }
  expect([...beyond].sort()).toEqual([
    // Around what is pressed.
    '.calendars-hidden',
    '.card-toolbar',
    '.day-panel-head',
    '.day-panel-open',
    '.day-panel-rows',
    '.fetch-error',
    '.lane-failed',
    '.now-next',
    '.week-row.over-lanes',
    '.week-tray',
    'ha-card',
  ]);
});

it('hears a finger on every button that stands for events or days, and keeps no other’s', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((name) =>
    name.endsWith('.ts'),
  );
  const hears = files.flatMap((name) => {
    const text = readFileSync(`src/${name}`, 'utf8');
    return [...text.matchAll(/@pointerdown=\$\{keepsMouse\}/g)].map(({ index }) => {
      // The start of its element, which names its class first.
      const element = text
        .slice(Math.max(0, index - 900), index)
        .split(/<(?:button|span|div)\b/)
        .pop()!;
      return /[a-z]+(?:-[a-z]+)+/.exec(element.slice(element.indexOf('class=') + 6))![0];
    });
  });
  const named = STANDS_FOR_MORE.split(', ').map((selector) => selector.slice(1));
  expect([...new Set(hears)].sort()).toEqual(named.sort());
});
