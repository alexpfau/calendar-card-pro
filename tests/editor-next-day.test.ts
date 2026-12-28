/**
 * Go to the Next Day on Grid's How It Opens (backlog item 1029): one option drawn as a choice of
 * three and, for the last, a time. What the option does is held to the card in
 * `grid-next-day.dst.test.ts`; this is what the page says and writes.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  lastConfig,
  mountEditor,
  openPageOf,
  pressReset,
  valueOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';

type Raw = Record<string, unknown>;

const WHEN = 'layout:next_day_mode' as FieldId;
const TIME = 'layout:next_day_time' as FieldId;

async function onGrid(time_grid: Raw = {}, mode?: 'day' | 'days'): Promise<EditorElement> {
  const editor = await mountEditor({
    type: 'custom:calendar-card-pro',
    config_version: 8,
    profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    view: 'time_grid',
    time_grid,
  });
  await editLayout(editor, 'grid');
  await openPageOf(editor, WHEN);
  if (mode) {
    editor.shadowRoot!.querySelector<HTMLElement>(`[data-focus="mode:${mode}"]`)!.click();
    await editor.updateComplete;
  }
  return editor;
}

const grid = (editor: EditorElement) => (lastConfig(editor) as { time_grid?: Raw }).time_grid;
const hasTime = (editor: EditorElement) =>
  editor.shadowRoot!.querySelector(`[data-setting="${CSS.escape(TIME)}"]`) !== null;

afterEach(() => document.body.replaceChildren());

describe('Go to the Next Day', () => {
  it.each([
    [undefined, 'midnight'],
    ['midnight', 'midnight'],
    ['end_time', 'end_time'],
    ['21:00', 'time'],
    ['evening', 'midnight'],
  ])('reads %j as %s', async (next_day_at, choice) => {
    const editor = await onGrid(next_day_at === undefined ? {} : { next_day_at });
    expect(valueOf(editor, WHEN)).toBe(choice);
    expect(hasTime(editor)).toBe(choice === 'time');
  });

  it('writes each choice, and nothing for midnight', async () => {
    const editor = await onGrid({ end_time: '20:00' });
    await changeField(editor, WHEN, 'end_time');
    expect(grid(editor)).toEqual({ end_time: '20:00', next_day_at: 'end_time' });
    // A time starts at the last hour, so choosing it moves nothing yet.
    await changeField(editor, WHEN, 'time');
    expect(grid(editor)).toEqual({ end_time: '20:00', next_day_at: '20:00' });
    expect(valueOf(editor, TIME)).toBe('20:00');
    await changeField(editor, WHEN, 'midnight');
    expect(grid(editor)).toEqual({ end_time: '20:00' });
  });

  it('starts at 21:00 where the hours run until midnight, which is no other time', async () => {
    const editor = await onGrid({ end_time: '24:00' });
    await changeField(editor, WHEN, 'time');
    expect(grid(editor)?.next_day_at).toBe('21:00');
  });

  it('keeps its time, and the field, while the time is emptied for another', async () => {
    const editor = await onGrid({ next_day_at: '21:00' });
    await changeField(editor, TIME, '');
    expect(valueOf(editor, WHEN)).toBe('time');
    expect(valueOf(editor, TIME)).toBe('');
    await changeField(editor, TIME, '19:30');
    expect(grid(editor)).toEqual({ next_day_at: '19:30' });
  });

  it('writes for one mode where the page is turned to it', async () => {
    const editor = await onGrid({ next_day_at: '21:00' }, 'day');
    // Closed there, since Day has no line of its own yet.
    editor.shadowRoot!.querySelector<HTMLElement>(`button[data-field="${WHEN}"]`)!.click();
    await editor.updateComplete;
    await changeField(editor, WHEN, 'end_time');
    expect(grid(editor)).toEqual({ next_day_at: '21:00', day: { next_day_at: 'end_time' } });
  });

  it.each<['day' | 'days', Raw, Raw]>([
    ['day', { next_day_at: '21:00' }, { next_day_at: '21:00' }],
    ['days', { next_day_at: 'end_time' }, { next_day_at: 'end_time' }],
    ['day', { next_day_at: '21:00', day: { next_day_at: '18:00' } }, { next_day_at: '21:00' }],
    ['days', { next_day_at: '21:00', days: { next_day_at: '18:00' } }, { next_day_at: '21:00' }],
  ])('writes midnight for %s under a Grid that goes on earlier, %j', async (mode, from, grids) => {
    const editor = await onGrid(from, mode);
    if (!(mode in from)) {
      editor.shadowRoot!.querySelector<HTMLElement>(`button[data-field="${WHEN}"]`)!.click();
      await editor.updateComplete;
    }
    await changeField(editor, WHEN, 'midnight');
    const saved = grid(editor)!;
    expect(saved).toEqual({ ...grids, [mode]: { next_day_at: 'midnight' } });
    expect(valueOf(editor, WHEN)).toBe('midnight');
    expect(hasTime(editor)).toBe(false);

    document.body.replaceChildren();
    const again = await onGrid(saved, mode);
    expect(valueOf(again, WHEN)).toBe('midnight');
    // Reset is what takes the line away.
    await pressReset(again, WHEN);
    expect(grid(again)).toEqual(grids);
  });

  it('writes nothing for midnight in a mode where Grid says nothing else', async () => {
    const editor = await onGrid({ day: { next_day_at: '18:00' } }, 'day');
    await changeField(editor, WHEN, 'midnight');
    expect(grid(editor)).toBeUndefined();
  });

  it('leaves a mode its own time where all of Grid goes back to midnight', async () => {
    const editor = await onGrid({ next_day_at: '21:00', day: { next_day_at: '18:00' } });
    await changeField(editor, WHEN, 'midnight');
    expect(grid(editor)).toEqual({ day: { next_day_at: '18:00' } });
  });
});
