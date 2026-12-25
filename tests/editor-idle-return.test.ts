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
      'Appears once Return After is a minute or more: What Returns, On Which Devices.',
    );
    await changeField(editor, MINUTES, 5);
    expect(stored(editor)).toEqual({ minutes: 5 });
    expect(setting(editor, DEVICES)).not.toBeNull();
    // Nothing yet: the card reads it as no return.
    expect(readIdleReturn(stored(editor))).toBe('devices');
    expect(valueOf(editor, DEVICES)).toBeUndefined();
    expect(lines(editor)).toEqual([UNPICKED, PHONES]);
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
    await type('wall');
    expect(stored(editor)).toBeUndefined();
    await type(USER);
    expect(stored(editor)).toEqual({ minutes: 5, devices: [USER] });
    expect(typeof readIdleReturn(stored(editor))).toBe('object');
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

  it('is counted in Stored Settings', async () => {
    const editor = await mountEditor(card({ minutes: 5, devices: [USER, WIDE] }));
    await press(editor, '[data-focus="more:audit"]');
    const row = (path: string) => text(root(editor).querySelector(`[data-audit="${path}"]`));
    expect(row('idle_return.minutes')).toContain('5 min');
    expect(row('idle_return.devices')).toContain('2 conditions');
  });
});
