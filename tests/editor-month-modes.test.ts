/**
 * Month's modes in the editor (backlog item 775): its pages show and edit the line all of them
 * share, a line written for one mode is said beside its setting and in Stored Settings, each with a
 * Remove of its own, and Viewers Can Pick writes `month → modes`.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  stateWordOf,
  valueOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';

const SCROLL = 'layout:month.scroll' as FieldId;
const MODES = 'layout:month.modes' as FieldId;
const START = 'layout:month.start' as FieldId;
const GAP = 'layout:event_gap' as FieldId;

const card = (month: Record<string, unknown>, rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  view: 'month',
  month,
  ...rest,
});

/** Month's page for a setting. */
async function on(config: unknown, id: FieldId): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, 'month');
  await openPageOf(editor, id);
  return editor;
}

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const setting = (editor: EditorElement, id: FieldId) =>
  $(editor, `[data-setting="${CSS.escape(id)}"]`)!;
/** What the modes have for themselves of a setting, as said under it. */
const notes = (editor: EditorElement, id: FieldId) =>
  [...setting(editor, id).querySelectorAll('.field-note')].map(text);

async function press(editor: EditorElement, selector: string): Promise<void> {
  $(editor, selector)!.click();
  await editor.updateComplete;
}

/** Each checkbox of Viewers Can Pick: its mode, whether it is checked, and whether it is kept. */
const boxes = (editor: EditorElement) =>
  [...setting(editor, MODES).querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(
    (box) => [box.dataset.value, box.checked, box.getAttribute('aria-label')],
  );

afterEach(() => document.body.replaceChildren());

describe('a setting of Month’s', () => {
  it.each(['full_month', 'weeks', 'day_list'])(
    'shows and edits the line its modes share, opening in %s',
    async (mode) => {
      const month = {
        mode,
        scroll: 'on',
        weeks: { scroll: 'auto', event_gap: '3px' },
        day_list: { scroll: 'off', event_gap: '10px' },
      };
      const editor = await on(card(month), SCROLL);
      expect(valueOf(editor, SCROLL)).toBe('on');
      expect(notes(editor, SCROLL)).toEqual([
        'Weeks Has Its Own: Automatic Remove',
        'Day List Has Its Own: Off Remove',
      ]);
      await changeField(editor, SCROLL, 'auto');
      expect(valueOf(editor, SCROLL)).toBe('auto');
      const rest = { mode, weeks: month.weeks, day_list: month.day_list };
      expect(lastConfig(editor)!.month).toEqual(rest);

      await openPageOf(editor, GAP);
      expect([valueOf(editor, GAP), stateWordOf(editor, GAP)]).toEqual(['6px', 'Default']);
      await changeField(editor, GAP, '11px');
      expect(lastConfig(editor)!.month).toEqual({ ...rest, event_gap: '11px' });
      expect(valueOf(editor, GAP)).toBe('11px');
    },
  );

  it('says on Reset where it goes, and takes its own line alone', async () => {
    const editor = await on(card({ scroll: 'off', day_list: { scroll: 'on' } }), SCROLL);
    expect(text(lineOf(editor, SCROLL))).toContain('Reset (Automatic)');
    await press(editor, `[data-focus="reset:${SCROLL}"]`);
    expect(valueOf(editor, SCROLL)).toBe('auto');
    expect(lastConfig(editor)!.month).toEqual({ day_list: { scroll: 'on' } });
  });

  it('takes a mode’s own line with its Remove, which one Undo puts back', async () => {
    const month = { scroll: 'on', day_list: { scroll: 'off', event_gap: '10px' } };
    const editor = await on(card(month), SCROLL);
    const remove = setting(editor, SCROLL).querySelector('.field-note button')!;
    expect(remove.getAttribute('aria-label')).toBe('Remove Scroll Through Dates in Day List');
    await press(editor, '[data-focus="remove-mode:month.day_list.scroll"]');
    expect(lastConfig(editor)!.month).toEqual({ scroll: 'on', day_list: { event_gap: '10px' } });
    expect(notes(editor, SCROLL)).toEqual([]);
    await press(editor, '[data-focus="undo"]');
    expect(lastConfig(editor)!.month).toEqual(month);
  });

  it('names a mode’s own part of an event under the chips', async () => {
    const editor = await on(
      card({ weeks: { show_location: false } }),
      'events:show_location' as FieldId,
    );
    const note = $(editor, '[data-focus="remove-mode:month.weeks.show_location"]')!;
    expect(text(note.closest('.field-note'))).toBe('Show Location in Weeks: Off Remove');
  });

  it('leaves the lines full size has for a mode when Month opens in another', async () => {
    const overlay = { view: 'month', month: { day_list: { show_location: false } } };
    const editor = await on(card({}, { month: undefined, overlay }), START);
    await changeField(editor, START, 'day_list');
    expect([lastConfig(editor)!.month, lastConfig(editor)!.overlay]).toEqual([
      { mode: 'day_list' },
      overlay,
    ]);
  });
});

describe('Stored Settings', () => {
  it('lists a mode’s own line under Month, by its mode, with Remove alone', async () => {
    const editor = await mountEditor(
      card({ scroll: 'on', day_list: { scroll: 'off', weather: { position: 'event' } } }),
    );
    await press(editor, '[data-focus="more:audit"]');
    const row = (path: string) => $(editor, `[data-audit="${path}"]`);
    expect(
      row('month.day_list.scroll')!.closest<HTMLElement>('.audit-group')!.dataset.heading,
    ).toBe('audit:month');
    expect(text(row('month.day_list.scroll'))).toContain('Scroll Through Dates in Day List');
    expect(row('month.day_list.weather.position')).not.toBeNull();
    await press(editor, '[data-audit="month.day_list.scroll"] button');
    const strip = [...row('month.day_list.scroll')!.querySelectorAll('[data-focus^="strip:"]')];
    expect(strip.map(text)).toEqual(['Remove']);
    (strip[0] as HTMLElement).click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.month).toEqual({
      scroll: 'on',
      day_list: { weather: { position: 'event' } },
    });
  });

  it('says nothing of a mode nobody wrote where a list alone says what Month opens in', async () => {
    const editor = await mountEditor(card({ modes: ['day_list'] }));
    await press(editor, '[data-focus="more:audit"]');
    expect($(editor, '[data-audit="month.mode"]')).toBeNull();
    expect(text($(editor, '[data-audit="month.modes"]'))).toContain('Day List');
    await openPageOf(editor, START);
    expect(valueOf(editor, START)).toBe('day_list');
    expect(lineOf(editor, START)).toBeNull();
  });
});

describe('Viewers Can Pick', () => {
  it('checks what the menu offers, and keeps the mode Month opens in', async () => {
    const editor = await on(card({ modes: ['full_month', 'day_list'] }), MODES);
    expect(boxes(editor)).toEqual([
      ['month', true, 'Full Month, Opens In'],
      ['week', false, null],
      ['day_list', true, null],
    ]);
    await press(editor, `[data-setting="${MODES}"] input[data-value="month"]`);
    expect(boxes(editor)[0][1]).toBe(true);
    await changeField(editor, MODES, ['month']);
    expect(lastConfig(editor)!.month).toEqual({ modes: ['full_month'] });
    expect(text(lineOf(editor, MODES))).toContain('Reset (All Modes)');
    // Every mode again is what nothing written says.
    await changeField(editor, MODES, ['month', 'week', 'day_list']);
    expect(lastConfig(editor)!.month).toBeUndefined();
  });

  it('offers the mode Month is set to open in, and Reset offers every one', async () => {
    const editor = await on(card({ modes: ['full_month'] }), START);
    await changeField(editor, START, 'week');
    expect(lastConfig(editor)!.month).toEqual({ mode: 'weeks', modes: ['full_month', 'weeks'] });
    expect(boxes(editor).map(([, checked]) => checked)).toEqual([true, true, false]);
    await press(editor, `[data-focus="reset:${MODES}"]`);
    expect(lastConfig(editor)!.month).toEqual({ mode: 'weeks' });
  });
});
