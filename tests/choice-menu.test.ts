/**
 * The one dropdown every popover choice opens (`src/rendering/choice-menu.ts`, backlog item 843):
 * a button and a listbox menu opened through the card's menu controller, in place of the
 * browser's select list. Where it is placed, how it is named, and the keys it answers.
 */

import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { type ChoiceOption, renderChoice, typedOption } from '../src/rendering/choice-menu';
import { monthlyChoices } from '../src/rendering/event-popover';
import { closeMenus, placeMenu } from '../src/rendering/menu';

const VIEWPORT = { width: 400, height: 800 };
const MENU = { width: 200, height: 300 };
/** A field row 300px wide, from 50 to 350. */
const ROW = { left: 50, right: 350, top: 100, bottom: 144 };

const OPTIONS: readonly ChoiceOption[] = [
  { key: '', label: 'None' },
  { key: 'anna', label: 'Anna', lineBefore: true },
  { key: 'ben', label: 'Ben', selected: true },
  { key: 'bea', label: 'Bea', disabled: true },
  { key: 'bruno', label: 'Bruno' },
  { key: 'mia', label: 'Mia' },
];

/** Draws a choice into a fresh root on the page, and what was picked. */
function draw(options: readonly ChoiceOption[] = OPTIONS, multiple = false) {
  const picked = vi.fn();
  const host = document.createElement('div');
  document.body.append(host);
  render(
    html`<div class="row">
      ${renderChoice({
        id: 'people-menu',
        name: 'Assigned to',
        options,
        pick: picked,
        align: 'end',
        ...(multiple && { multiple }),
        trigger: {
          className: 'cell field',
          label: 'Assigned to, Ben',
          content: html`Ben`,
          ...(multiple && { title: 'Assigned to, Ben' }),
        },
      })}
    </div>`,
    host,
  );
  const choice = () => choiceAt(host, '.row')!;
  const key = (name: string, target: Element = host.ownerDocument.activeElement!) => {
    const ev = new KeyboardEvent('keydown', {
      key: name,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    target.dispatchEvent(ev);
    return ev;
  };
  const focused = () => (document.activeElement as HTMLElement | null)?.dataset.key;
  return { host, picked, choice, key, focused };
}

afterEach(() => {
  closeMenus(document.body);
  document.body.replaceChildren();
});

describe('where the menu goes', () => {
  it('lines its end up with a field row’s end, whichever way the card reads', () => {
    expect(placeMenu(ROW, MENU, VIEWPORT, false, 'end').left).toBe(150);
    expect(placeMenu(ROW, MENU, VIEWPORT, true, 'end').left).toBe(50);
    // The start, as the toolbar's menus are, stays the default.
    expect(placeMenu(ROW, MENU, VIEWPORT, false).left).toBe(50);
    expect(placeMenu(ROW, MENU, VIEWPORT, true).left).toBe(150);
  });

  it('stays inside the viewport at either edge', () => {
    const near = { left: 4, right: 104, top: 100, bottom: 144 };
    expect(placeMenu(near, MENU, VIEWPORT, false, 'end').left).toBe(8);
    expect(placeMenu({ ...ROW, left: 300, right: 396 }, MENU, VIEWPORT, true, 'end').left).toBe(
      192,
    );
  });
});

describe('the menu', () => {
  it('is a listbox named for its field, each option saying whether it is held', () => {
    const { choice } = draw();
    const { trigger, menu, options } = choice();
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-label')).toBe('Assigned to, Ben');
    const list = menu.querySelector('[role="listbox"]')!;
    expect(list.id).toBe(trigger.getAttribute('aria-controls'));
    expect(list.getAttribute('aria-label')).toBe('Assigned to');
    expect(list.hasAttribute('aria-multiselectable')).toBe(false);
    expect(
      options.map((o) => [
        o.getAttribute('role'),
        o.dataset.key,
        o.getAttribute('aria-selected'),
        o.getAttribute('aria-disabled'),
      ]),
    ).toEqual([
      ['option', '', 'false', null],
      ['option', 'anna', 'false', null],
      ['option', 'ben', 'true', null],
      ['option', 'bea', 'false', 'true'],
      ['option', 'bruno', 'false', null],
      ['option', 'mia', 'false', null],
    ]);
    // The line after None is no option, and hidden from the listbox.
    const line = options[1].previousElementSibling!;
    expect([line.className, line.getAttribute('aria-hidden')]).toEqual([
      'choice-menu-line',
      'true',
    ]);
    // The one held is checked.
    expect(options[2].querySelector('.choice-check svg')).not.toBeNull();
    expect(options[1].querySelector('.choice-check svg')).toBeNull();
  });

  it('says it holds several where several are held', () => {
    const { choice } = draw(
      OPTIONS.map((o) => ({ ...o, selected: o.key === 'anna' || o.key === 'ben' })),
    );
    expect(
      choice().menu.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable'),
    ).toBe('true');
  });

  it('opens from a key on the option held, and moves among the options it can pick', () => {
    const { choice, key, focused } = draw();
    choice().trigger.focus();
    expect(key('ArrowDown', choice().trigger).defaultPrevented).toBe(true);
    expect(choice().menu.open).toBe(true);
    expect(choice().trigger.getAttribute('aria-expanded')).toBe('true');
    expect(focused()).toBe('ben');
    // Bea cannot be picked, so the arrows pass her by.
    key('ArrowDown');
    expect(focused()).toBe('bruno');
    key('ArrowUp');
    expect(focused()).toBe('ben');
    key('End');
    expect(focused()).toBe('mia');
    // Round from the last to the first.
    key('ArrowDown');
    expect(focused()).toBe('');
    key('Home');
    expect(focused()).toBe('');
    key('ArrowUp');
    expect(focused()).toBe('mia');
  });

  it('moves to an option by the first letters typed, the same letter again to the next', () => {
    let now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const { choice, key, focused } = draw();
      choice().trigger.focus();
      key('ArrowDown', choice().trigger);
      expect(focused()).toBe('ben');
      key('m');
      expect(focused()).toBe('mia');
      // A pause starts a new search.
      now += 2000;
      key('b');
      expect(focused()).toBe('ben');
      key('b');
      expect(focused()).toBe('bruno');
      now += 2000;
      key('b');
      expect(focused()).toBe('ben');
      key('r');
      expect(focused()).toBe('bruno');
    } finally {
      clock.mockRestore();
    }
  });

  it('lets Space pick or toggle immediately after type-ahead and resets type-ahead on arrow navigation', () => {
    const now = 1_000_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const { choice, key, focused } = draw(
        OPTIONS.map((o) => ({ ...o, selected: o.key === 'ben' })),
        true,
      );
      choice().trigger.focus();
      key('ArrowDown', choice().trigger);
      key('a');
      expect(focused()).toBe('anna');
      // Space right after typing a letter must not be swallowed by type-ahead.
      const space = key(' ');
      expect(space.defaultPrevented).toBe(false);
      // Typing again starts a fresh search, not "a b".
      key('b');
      expect(focused()).toBe('ben');
      // Arrow navigation clears the type-ahead buffer too.
      key('ArrowDown');
      expect(focused()).toBe('bruno');
      key('m');
      expect(focused()).toBe('mia');
      expect(key(' ').defaultPrevented).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it('picks with a press, closes, and hands the key back', () => {
    const { choice, picked } = draw();
    choice().trigger.click();
    choice().options[1].click();
    expect(picked).toHaveBeenCalledWith('anna');
    expect(choice().menu.open).toBe(false);
  });

  it('changes nothing when the option held alone is picked again, as a select fires no change', () => {
    const { choice, picked } = draw();
    choice().trigger.click();
    choice().options[2].click();
    expect(picked).not.toHaveBeenCalled();
    expect(choice().menu.open).toBe(false);
  });

  it('keeps one of several held when it is picked', () => {
    const { choice, picked } = draw(
      OPTIONS.map((o) => ({ ...o, selected: o.key === 'anna' || o.key === 'ben' })),
    );
    choice().trigger.click();
    choice().options[2].click();
    expect(picked).toHaveBeenCalledWith('ben');
  });

  it('picks nothing it cannot pick', () => {
    const { choice, picked } = draw();
    choice().trigger.click();
    choice().options[3].click();
    expect(picked).not.toHaveBeenCalled();
    expect(choice().menu.open).toBe(true);
  });

  it('closes on Escape and on Tab, keeping both from what is around it, focus on its button', () => {
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    try {
      for (const name of ['Escape', 'Tab']) {
        const { choice, key, picked, host } = draw();
        choice().trigger.focus();
        key('ArrowDown', choice().trigger);
        const ev = key(name);
        expect([name, ev.defaultPrevented]).toEqual([name, true]);
        expect(choice().menu.open).toBe(false);
        expect(document.activeElement).toBe(choice().trigger);
        expect(picked).not.toHaveBeenCalled();
        host.remove();
      }
      expect(outside).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', outside);
    }
  });

  it('leaves focus on its button after a key’s pick', () => {
    const { choice, key, picked } = draw();
    choice().trigger.focus();
    key('ArrowDown', choice().trigger);
    key('ArrowDown');
    (document.activeElement as HTMLElement).click();
    expect(picked).toHaveBeenCalledWith('bruno');
    expect(document.activeElement).toBe(choice().trigger);
  });

  it('opens nothing from a button that is disabled', () => {
    const picked = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);
    render(
      renderChoice({
        id: 'list-menu',
        name: 'List',
        options: OPTIONS,
        pick: picked,
        trigger: { className: 'cell', content: html`Chores`, disabled: true },
      }),
      host,
    );
    const { trigger, menu } = choiceAt(host, 'button')!;
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(menu.open).toBe(false);
  });
});

describe('a choice of several (backlog item 849)', () => {
  const several = (held: readonly string[] = ['ben']) =>
    draw(
      OPTIONS.map((o) => ({
        ...o,
        selected: held.length ? held.includes(o.key) : o.key === '',
        ...(o.key === '' && { closes: true }),
      })),
      true,
    );

  it('says it takes several, even while it holds one, and gives its button a tooltip', () => {
    const { choice } = several();
    expect(
      choice().menu.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable'),
    ).toBe('true');
    expect(choice().trigger.getAttribute('title')).toBe('Assigned to, Ben');
  });

  it('toggles with a press and stays open, focus on the option pressed', () => {
    const { choice, picked, focused } = several();
    choice().trigger.click();
    choice().options[1].click();
    expect(picked).toHaveBeenLastCalledWith('anna');
    expect(choice().menu.open).toBe(true);
    expect(focused()).toBe('anna');
    // The option held, pressed again, is handed back too, to be taken off.
    choice().options[2].click();
    expect(picked).toHaveBeenLastCalledWith('ben');
    expect(choice().menu.open).toBe(true);
  });

  it('toggles with a key and stays open, focus where it was', () => {
    const { choice, key, picked, focused } = several();
    choice().trigger.focus();
    key('ArrowDown', choice().trigger);
    expect(focused()).toBe('ben');
    key('ArrowDown');
    (document.activeElement as HTMLElement).click();
    expect(picked).toHaveBeenCalledWith('bruno');
    expect(choice().menu.open).toBe(true);
    expect(focused()).toBe('bruno');
    key('Escape');
    expect(choice().menu.open).toBe(false);
    expect(document.activeElement).toBe(choice().trigger);
  });

  it('picks an option that closes it and closes, and changes nothing where it is already held', () => {
    const { choice, picked } = several();
    choice().trigger.click();
    choice().options[0].click();
    expect(picked).toHaveBeenCalledWith('');
    expect(choice().menu.open).toBe(false);
    const empty = several([]);
    empty.choice().trigger.click();
    empty.choice().options[0].click();
    expect(empty.picked).not.toHaveBeenCalled();
    expect(empty.choice().menu.open).toBe(false);
  });
});

describe('a monthly repeat’s options', () => {
  const PRESETS = ['Monthly on day 14', 'Monthly on the second Monday'];
  const read = (options: readonly ChoiceOption[]) =>
    options.map((o) => `${o.selected ? '*' : ''}${o.key}:${o.label}`);

  it('checks the preset the rule holds', () => {
    expect(read(monthlyChoices(PRESETS, 1, PRESETS[1]))).toEqual([
      '0:Monthly on day 14',
      '*1:Monthly on the second Monday',
    ]);
  });

  it('reads a rule that names no mode as its start’s day, the first preset', () => {
    expect(read(monthlyChoices(PRESETS, -1, undefined))).toEqual([
      '*0:Monthly on day 14',
      '1:Monthly on the second Monday',
    ]);
  });

  it('shows a mode none of the presets is first, as it is', () => {
    expect(read(monthlyChoices(PRESETS, -1, 'Monthly on the last Friday'))).toEqual([
      '*:Monthly on the last Friday',
      '0:Monthly on day 14',
      '1:Monthly on the second Monday',
    ]);
  });
});

describe('typing to an option', () => {
  const options = ['Anna', 'Ben', 'Bruno', 'Mia'].map((label) => {
    const option = document.createElement('button');
    option.dataset.label = label;
    return option;
  });
  const at = (text: string, from: number) =>
    options.indexOf(typedOption(options, from, text) as HTMLButtonElement);

  it('finds the next option beginning with a letter, round from the end', () => {
    expect(at('b', 0)).toBe(1);
    expect(at('b', 1)).toBe(2);
    expect(at('b', 2)).toBe(1);
    expect(at('a', 3)).toBe(0);
  });

  it('keeps the option focused while a longer start still fits it', () => {
    expect(at('br', 2)).toBe(2);
    expect(at('be', 2)).toBe(1);
    // The same letter typed twice cycles as one letter does.
    expect(at('bb', 1)).toBe(2);
    expect(at('z', 1)).toBe(-1);
  });
});
