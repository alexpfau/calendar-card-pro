/**
 * Return to Start on Taps & Refresh (`idle_return`): after how many minutes, what of the card, and
 * on which devices.
 *
 * What it must never do is name a device for its author: a phone that shows a wall's card would then
 * start over in somebody's hand. So On Which Devices starts unpicked and says so, and Only Some
 * writes nothing until it holds a condition. Home Assistant's condition editor cannot be unregistered
 * once defined, so the tests without it come first.
 */
import { LitElement } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  goPage,
  lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  stateWordOf,
  valueOf,
} from './helpers/editor-host';
import { readIdleReturn } from '../src/config/idle-return';
import type { FieldId } from '../src/rendering/editor/field-index';

const MINUTES = 'actions:idle_return.minutes' as FieldId;
const PARTS = 'actions:idle_return.to' as FieldId;
const DEVICES = 'actions:idle_return.devices' as FieldId;
const EDITOR = 'ha-card-conditions-editor';

const USER = { condition: 'user', users: ['8a1c'] };
const WIDE = { condition: 'screen', media_query: '(min-width: 1000px)' };

const card = (idle?: unknown, rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  ...rest,
  ...(idle === undefined ? {} : { idle_return: idle }),
});

async function on(idle?: unknown, id: FieldId = MINUTES): Promise<EditorElement> {
  const editor = await mountEditor(card(idle));
  await goPage(editor, 'taps_refresh');
  await openPageOf(editor, id);
  return editor;
}
const root = (editor: EditorElement) => editor.shadowRoot!;
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const heading = (editor: EditorElement) =>
  root(editor).querySelector('[data-heading="heading.idle_return"]')!;
const setting = (editor: EditorElement, id: FieldId) =>
  root(editor).querySelector<HTMLElement>(`[data-setting="${CSS.escape(id)}"]`);
/** The lines under an answer, its helper and its facts left out. */
const lines = (editor: EditorElement) =>
  [...setting(editor, DEVICES)!.querySelectorAll('.qualifier > .hint')].map(text);
const stored = (editor: EditorElement) => lastConfig(editor)?.idle_return;
const conditions = (editor: EditorElement) =>
  root(editor).querySelector<HTMLElement & { conditions: unknown }>(EDITOR);
const setConfig = (editor: EditorElement, idle: unknown) =>
  (editor as unknown as { setConfig(config: unknown): void }).setConfig(card(idle));
const press = async (editor: EditorElement, selector: string) => {
  root(editor).querySelector<HTMLElement>(selector)!.click();
  await editor.updateComplete;
};

const UNPICKED = 'Nothing starts over until you pick one.';
const PHONES = 'With Every Device, phones that show this card go back to the start too.';
const EMPTY = 'Nothing starts over until you add a condition.';

afterEach(() => document.body.replaceChildren());

describe('Return to Start', () => {
  it('is off, and asks for the rest once there are minutes', async () => {
    const editor = await mountEditor(card());
    await goPage(editor, 'taps_refresh');
    const folded = root(editor).querySelector(`button[data-field="${MINUTES}"]`)!;
    expect(text(folded)).toBe('Return AfterOff');
    expect(text(heading(editor))).toContain(
      'Appears once Return After is a whole number of minutes, at least 1: What Returns, On Which Devices.',
    );
    await changeField(editor, MINUTES, 5);
    expect(stored(editor)).toEqual({ minutes: 5 });
    expect(setting(editor, DEVICES)).not.toBeNull();
    // Nothing yet: the card reads it as no return.
    expect(readIdleReturn(stored(editor))).toBe('devices');
    expect(valueOf(editor, DEVICES)).toBeUndefined();
    expect(lines(editor)).toEqual([UNPICKED, PHONES]);
  });

  it('says at the minutes that no device is chosen, with the press that chooses every one', async () => {
    const editor = await on({ minutes: 5 });
    const at = () => text(setting(editor, MINUTES)!.querySelector('[role="status"]'));
    expect(at()).toBe('Nothing starts over yet: no device is chosen. Every Device');
    const every = '[data-focus="idle-return-every"]';
    expect(root(editor).querySelector(every)!.getAttribute('aria-label')).toBe(
      'On Which Devices: Every Device',
    );
    await press(editor, every);
    await editor.updateComplete;
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    expect(at()).toBe('');
    expect(root(editor).activeElement?.getAttribute('data-field')).toBe(DEVICES);
    await press(editor, '[data-focus="undo"]');
    expect(at()).toContain('no device is chosen');
    // Conditions are a device's as well, met here or not.
    setConfig(editor, { minutes: 5, devices: [USER] });
    await editor.updateComplete;
    expect(at()).toBe('');
  });

  it.each([0, 2.5])(
    'asks for nothing more at %s minutes, which the card goes by never',
    async (n) => {
      const editor = await on({ minutes: n });
      expect(setting(editor, DEVICES)).toBeNull();
    },
  );

  it('writes Every Device, and goes on saying what that means for phones', async () => {
    const editor = await on({ minutes: 5 }, DEVICES);
    await changeField(editor, DEVICES, 'all');
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    expect(lines(editor)).toEqual([PHONES]);
    await press(editor, '[data-focus="undo"]');
    expect(stored(editor)).toEqual({ minutes: 5 });
    expect([valueOf(editor, DEVICES), lines(editor)]).toEqual([undefined, [UNPICKED, PHONES]]);
  });

  it('returns all three until one is left out, and one at least', async () => {
    const editor = await on({ minutes: 5, devices: 'all' }, PARTS);
    const folded = root(editor).querySelector(`button[data-field="${PARTS}"]`);
    if (folded) (folded as HTMLElement).click();
    await editor.updateComplete;
    expect(valueOf(editor, PARTS)).toEqual(['view', 'today', 'calendars']);
    await changeField(editor, PARTS, ['today', 'calendars']);
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all', to: ['today', 'calendars'] });
    await changeField(editor, PARTS, ['today']);
    const last = setting(editor, PARTS)!.querySelector<HTMLInputElement>('[data-value="today"]')!;
    expect(last.getAttribute('aria-label')).toBe('Date, One Has to Return');
    last.click();
    await editor.updateComplete;
    expect((stored(editor) as { to: unknown }).to).toEqual(['today']);
    await changeField(editor, PARTS, ['view', 'today', 'calendars']);
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
  });

  it('shows one part written as a word, and keeps a written line through another edit', async () => {
    const editor = await on({ minutes: 5, to: 'today', devices: 'all' }, PARTS);
    expect(valueOf(editor, PARTS)).toEqual(['today']);
    const every = ['view', 'today', 'calendars'];
    const written = await on({ minutes: 5, to: every, devices: 'all' });
    await changeField(written, MINUTES, 10);
    expect(stored(written)).toEqual({ minutes: 10, to: every, devices: 'all' });
  });

  it('goes with its last line, and says what it leaves behind without minutes', async () => {
    const editor = await on({ minutes: 5 });
    await press(editor, `[data-focus="reset:${MINUTES}"]`);
    expect(lastConfig(editor)).not.toHaveProperty('idle_return');
    const left = await on({ minutes: 5, devices: 'all' });
    await press(left, `[data-focus="reset:${MINUTES}"]`);
    expect(stored(left)).toEqual({ devices: 'all' });
    expect(text(heading(left))).toContain('Stored but not in use: On Which Devices (Every Device)');
  });

  it('names a word it does not know, and picks neither for it', async () => {
    const editor = await on({ minutes: 5, devices: 'wall' }, DEVICES);
    expect(valueOf(editor, DEVICES)).toBeUndefined();
    expect(lines(editor)).toEqual(['wall (From YAML)', UNPICKED, PHONES]);
  });

  it('keeps an entry it does not know as one of its parts is checked or cleared', async () => {
    const editor = await on({ minutes: 5, devices: 'all', to: ['today', 'future'] }, PARTS);
    const to = () => (stored(editor) as { to?: unknown }).to;
    const check = (part: string) => press(editor, `[data-field="${PARTS}"] [data-value="${part}"]`);
    expect(text(setting(editor, PARTS))).toContain('future (From YAML)');
    await check('view');
    expect(to()).toEqual(['today', 'future', 'view']);
    await check('calendars');
    // All three, and still no list the card would read the same without.
    expect(to()).toEqual(['today', 'future', 'view', 'calendars']);
    await check('today');
    expect(to()).toEqual(['future', 'view', 'calendars']);
  });

  it.each([[[]], [['future']]])('says that nothing goes back for `to: %j`', async (to) => {
    const editor = await on({ minutes: 5, devices: 'all', to }, PARTS);
    expect(readIdleReturn({ minutes: 5, devices: 'all', to })).toBe('to');
    const parts = setting(editor, PARTS)!;
    expect(text(parts)).toContain('Nothing goes back until you check one.');
    // No device goes back, so nothing is said of phones.
    expect(lines(editor)).toEqual([]);
    await press(editor, `[data-field="${PARTS}"] [data-value="view"]`);
    expect(text(parts)).not.toContain('Nothing goes back');
    expect(lines(editor)).toEqual([PHONES]);
  });

  it('keeps focus and stays open as an answer changes what is drawn', async () => {
    const editor = await on({ minutes: 5, to: ['today', 'calendars'], devices: 'all' }, PARTS);
    const input = (id: FieldId, value: string) =>
      root(editor).querySelector<HTMLInputElement>(`[data-field="${id}"] [data-value="${value}"]`);
    // The line goes, since it says what the card does without one; the setting stays.
    const view = input(PARTS, 'view')!;
    view.click();
    await editor.updateComplete;
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    expect(input(PARTS, 'view')).toBe(view);
    const some = input(DEVICES, 'some')!;
    some.click();
    await editor.updateComplete;
    expect(root(editor).querySelector('[data-focus="idle-return-devices"]')).not.toBeNull();
    expect(input(DEVICES, 'some')).toBe(some);
  });

  it('describes the answers by what they mean now', async () => {
    const editor = await on({ minutes: 5 }, DEVICES);
    const described = () =>
      root(editor)
        .querySelector(`fieldset[data-field="${DEVICES}"]`)!
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => text(root(editor).getElementById(id)));
    expect(described().slice(-2)).toEqual([UNPICKED, PHONES]);
    await changeField(editor, DEVICES, 'all');
    expect(described().slice(-1)).toEqual([PHONES]);
    expect(described()).not.toContain(UNPICKED);
  });

  it('reads `devices: some` as the YAML it is, not as Only Some', async () => {
    const editor = await on({ minutes: 5, devices: 'some' }, DEVICES);
    expect(readIdleReturn({ minutes: 5, devices: 'some' })).toBe('devices');
    expect(valueOf(editor, DEVICES)).toBeUndefined();
    expect(lines(editor)).toEqual(['some (From YAML)', UNPICKED, PHONES]);
    const audit = await mountEditor(card({ minutes: 5, devices: 'some' }));
    await press(audit, '[data-focus="more:audit"]');
    expect(text(root(audit).querySelector('[data-audit="idle_return.devices"]'))).toContain(
      'some (From YAML)',
    );
  });

  it('is on a card with lists alone too', async () => {
    const editor = await mountEditor({
      ...card({ minutes: 5 }),
      profiles: [{ id: 'anna', todo_lists: ['todo.anna'] }],
    });
    await goPage(editor, 'taps_refresh');
    expect(setting(editor, DEVICES)).not.toBeNull();
  });
});

describe('Only Some', () => {
  it('writes nothing until it holds a condition, typed as YAML where Home Assistant has no editor', async () => {
    const editor = await on({ minutes: 5 }, DEVICES);
    await changeField(editor, DEVICES, 'some');
    expect([valueOf(editor, DEVICES), lines(editor)]).toEqual(['some', [EMPTY]]);
    expect(stored(editor)).toBeUndefined();
    expect(stateWordOf(editor, DEVICES)).not.toContain('Set');
    const box = root(editor).querySelector('[data-focus="idle-return-devices"] ha-form')!;
    const type = async (devices: unknown) => {
      box.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { devices } } }));
      await editor.updateComplete;
    };
    // What names no condition asks nothing, at any depth.
    const nothing = ['wall', {}, [{}], [USER, {}], { condition: '  ' }, { alias: 'Wall' }];
    for (const devices of [...nothing, { condition: 'or', conditions: [USER, {}] }]) {
      await type(devices);
      expect(stored(editor), JSON.stringify(devices)).toBeUndefined();
    }
    expect(lines(editor)).toEqual([EMPTY]);
    // As a dashboard wrote a state before conditions had a kind, which the card still reads.
    await type({ entity: 'input_boolean.wall', state: 'on' });
    expect(stored(editor)).toEqual({
      minutes: 5,
      devices: [{ entity: 'input_boolean.wall', state: 'on' }],
    });
    await type(USER);
    expect(stored(editor)).toEqual({ minutes: 5, devices: [USER] });
    expect(typeof readIdleReturn(stored(editor))).toBe('object');
  });

  it('says so where its conditions leave no device out, phones included', async () => {
    const all =
      'These conditions leave no device out, so every device goes back to the start, phones included.';
    const off = { ...USER, enabled: false };
    for (const devices of [
      [off],
      { condition: 'and', conditions: [] },
      [{ condition: 'or', conditions: [USER, { condition: 'and' }] }],
      [{ condition: 'not', conditions: [{ condition: 'not', conditions: [off] }] }],
    ]) {
      const editor = await on({ minutes: 5, devices }, DEVICES);
      expect([valueOf(editor, DEVICES), lines(editor)], JSON.stringify(devices)).toEqual([
        'some',
        [all],
      ]);
    }
    // One that restricts, and one only Home Assistant can judge. A YAML box marks neither.
    for (const devices of [
      [off, WIDE],
      [{ condition: 'or', conditions: [] }],
      [{ condition: 'and', enabled: '{{ false }}' }],
    ]) {
      const editor = await on({ minutes: 5, devices }, DEVICES);
      expect(lines(editor), JSON.stringify(devices)).toEqual([]);
    }
  });

  it('hears nothing from a YAML box drawn before another choice', async () => {
    const editor = await on({ minutes: 5 }, DEVICES);
    await changeField(editor, DEVICES, 'some');
    const box = root(editor).querySelector('[data-focus="idle-return-devices"] ha-form')!;
    const type = () =>
      box.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { devices: USER } } }));
    await changeField(editor, DEVICES, 'all');
    type();
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    // Back to neither, which holds as little as Only Some did when the box was drawn.
    await press(editor, '[data-focus="undo"]');
    await changeField(editor, DEVICES, 'all');
    await press(editor, `[data-focus="reset:${DEVICES}"]`);
    type();
    expect(stored(editor)).toEqual({ minutes: 5 });

    // The same box, with other conditions on their way to it.
    const other = await on({ minutes: 5, devices: [WIDE] }, DEVICES);
    const shown = root(other).querySelector('[data-focus="idle-return-devices"] ha-form')!;
    setConfig(other, { minutes: 5, devices: [{ condition: 'user', users: ['b2d4'] }] });
    shown.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { devices: [USER] } } }),
    );
    expect(stored(other)).toBeUndefined();
  });

  it('hands Home Assistant’s editor the conditions, and stays picked as the last one goes', async () => {
    customElements.define(
      EDITOR,
      class extends LitElement {
        static override properties = {
          hass: { attribute: false },
          conditions: { attribute: false },
        };
      },
    );
    const editor = await on({ minutes: 5, devices: [USER] }, DEVICES);
    expect(conditions(editor)!.conditions).toEqual([USER]);
    expect(lines(editor)).toEqual([
      'Home Assistant marks a condition that isn’t met on the device you are editing on. The wall may differ.',
    ]);
    const send = async (value: unknown) => {
      conditions(editor)!.dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
      await editor.updateComplete;
    };
    const next = [USER, WIDE];
    await send(next);
    expect(stored(editor)).toEqual({ minutes: 5, devices: next });
    // The very list it sent, so the condition open in it stays open.
    expect(conditions(editor)!.conditions).toBe(next);
    await send([]);
    expect(stored(editor)).toEqual({ minutes: 5 });
    expect([valueOf(editor, DEVICES), lines(editor)]).toEqual(['some', [EMPTY]]);
  });

  it('gives its conditions back after Every Device, and leaves neither picked on Reset', async () => {
    const editor = await on({ minutes: 5, devices: [USER, WIDE] }, DEVICES);
    expect(text(lineOf(editor, DEVICES))).toContain('Reset');
    await changeField(editor, DEVICES, 'all');
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    expect(conditions(editor)).toBeNull();
    await changeField(editor, DEVICES, 'some');
    expect(stored(editor)).toEqual({ minutes: 5, devices: [USER, WIDE] });
    await press(editor, `[data-focus="reset:${DEVICES}"]`);
    expect(stored(editor)).toEqual({ minutes: 5 });
    expect([valueOf(editor, DEVICES), lines(editor)]).toEqual([undefined, [UNPICKED, PHONES]]);
  });

  it('brings back no conditions a reset or a newer list has replaced', async () => {
    const editor = await on({ minutes: 5, devices: [USER] }, DEVICES);
    await changeField(editor, DEVICES, 'all');
    await press(editor, '[data-focus="undo"]');
    const send = async (value: unknown) => {
      conditions(editor)!.dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
      await editor.updateComplete;
    };
    await send([WIDE]);
    await press(editor, `[data-focus="reset:${DEVICES}"]`);
    await changeField(editor, DEVICES, 'some');
    expect([stored(editor), conditions(editor)!.conditions]).toEqual([{ minutes: 5 }, []]);

    const reset = await on({ minutes: 5, devices: [USER] }, DEVICES);
    await changeField(reset, DEVICES, 'all');
    await press(reset, `[data-focus="reset:${DEVICES}"]`);
    await changeField(reset, DEVICES, 'some');
    expect([stored(reset), conditions(reset)!.conditions]).toEqual([{ minutes: 5 }, []]);
  });

  it('takes the answer back with the step that made it', async () => {
    const editor = await on({ minutes: 5 }, DEVICES);
    await changeField(editor, DEVICES, 'all');
    await changeField(editor, MINUTES, 6);
    await changeField(editor, DEVICES, 'some');
    expect(valueOf(editor, DEVICES)).toBe('some');
    await press(editor, '[data-focus="undo"]');
    expect(valueOf(editor, DEVICES)).toBe('all');
    await press(editor, '[data-focus="redo"]');
    expect(valueOf(editor, DEVICES)).toBe('some');
    for (let n = 0; n < 3; n++) await press(editor, '[data-focus="undo"]');
    expect([stored(editor), valueOf(editor, DEVICES)]).toEqual([{ minutes: 5 }, undefined]);

    // Back at Every Device, the conditions it replaced are there to bring back again.
    const again = await on({ minutes: 5, devices: [USER] }, DEVICES);
    await changeField(again, DEVICES, 'all');
    await changeField(again, DEVICES, 'some');
    await press(again, '[data-focus="undo"]');
    await changeField(again, DEVICES, 'some');
    expect(stored(again)).toEqual({ minutes: 5, devices: [USER] });

    // The last condition cleared, taken back, then reset: neither answer.
    const cleared = await on({ minutes: 5, devices: [USER] }, DEVICES);
    conditions(cleared)!.dispatchEvent(new CustomEvent('value-changed', { detail: { value: [] } }));
    await cleared.updateComplete;
    await press(cleared, '[data-focus="undo"]');
    await press(cleared, `[data-focus="reset:${DEVICES}"]`);
    expect([stored(cleared), valueOf(cleared, DEVICES)]).toEqual([{ minutes: 5 }, undefined]);
  });

  it('hears nothing from an editor drawn before a later choice, a reset or an outside change', async () => {
    const late = (element: Element) =>
      element.dispatchEvent(new CustomEvent('value-changed', { detail: { value: [WIDE] } }));
    const editor = await on({ minutes: 5, devices: [USER] }, DEVICES);
    const old = conditions(editor)!;
    await changeField(editor, DEVICES, 'all');
    late(old);
    expect(stored(editor)).toEqual({ minutes: 5, devices: 'all' });
    await press(editor, `[data-focus="reset:${DEVICES}"]`);
    late(old);
    expect(stored(editor)).toEqual({ minutes: 5 });

    const outside = await on({ minutes: 5, devices: [USER] }, DEVICES);
    const before = conditions(outside)!;
    setConfig(outside, { minutes: 9, devices: 'all' });
    late(before);
    await outside.updateComplete;
    expect(stored(outside)).toBeUndefined();

    // The same editor, with other conditions on their way to it.
    const other = await on({ minutes: 5, devices: [USER] }, DEVICES);
    const shown = conditions(other)!;
    setConfig(other, { minutes: 5, devices: [{ condition: 'user', users: ['b2d4'] }] });
    late(shown);
    expect(stored(other)).toBeUndefined();

    // Two changes in a row before the editor is drawn again are both its own.
    const quick = await on({ minutes: 5, devices: [USER] }, DEVICES);
    const live = conditions(quick)!;
    late(live);
    live.dispatchEvent(new CustomEvent('value-changed', { detail: { value: [WIDE, USER] } }));
    expect(stored(quick)).toEqual({ minutes: 5, devices: [WIDE, USER] });
  });

  it('offers Return After, not Change Here, in Stored Settings while there are no minutes', async () => {
    const editor = await mountEditor(card({ devices: 'all', to: ['today'] }));
    await press(editor, '[data-focus="more:audit"]');
    for (const path of ['idle_return.devices', 'idle_return.to']) {
      const row = () => root(editor).querySelector<HTMLElement>(`[data-audit="${path}"]`)!;
      expect(text(row())).toContain('Not in Use until Return After is a whole number of minutes');
      await press(editor, `[data-focus="${CSS.escape(`more:audit:${path}`)}"]`);
      const names = [...row().querySelectorAll('button')].slice(1).map(text);
      expect(names, path).toEqual(['Go to Return After', 'Reset']);
    }
    const go = [...root(editor).querySelectorAll<HTMLElement>('[data-audit] button')].find(
      (button) => text(button) === 'Go to Return After',
    )!;
    go.click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(setting(editor, MINUTES)).not.toBeNull();
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('is counted in Stored Settings', async () => {
    const editor = await mountEditor(card({ minutes: 5, devices: [USER, WIDE] }));
    await press(editor, '[data-focus="more:audit"]');
    const row = (path: string) => text(root(editor).querySelector(`[data-audit="${path}"]`));
    expect(row('idle_return.minutes')).toContain('5 min');
    expect(row('idle_return.devices')).toContain('2 conditions');
  });
});
