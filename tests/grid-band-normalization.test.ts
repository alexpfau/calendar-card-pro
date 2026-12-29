import { type TemplateResult, render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FROZEN_NOW } from './fixtures';
import {
  changeField,
  formOf,
  goPage,
  lastConfig,
  mountEditor,
  openPanels,
  reportsOf,
  valueOf,
} from './helpers/editor-host';
import type * as Types from '../src/config/types';
import * as Logger from '../src/utils/logger';

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: unknown;
  events: Types.CalendarEventData[];
  isInitialLoad: boolean;
  render(): TemplateResult;
}

function draw(raw: Record<string, unknown>): { first: string; last: string } {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    view: 'grid',
    scroll: 'off',
    entities: ['calendar.anna'],
    days_to_show: 1,
    start_date: '2026-06-17',
    time_24h: true,
    ...raw,
  });
  card.hass = { states: {}, locale: { language: 'en' } };
  card.events = [];
  card.isInitialLoad = false;
  const container = document.createElement('div');
  render(card.render(), container);
  // A 12-hour label is drawn inside invisible bidi isolates (grid-dom.test.ts pins them);
  // this reads the wording.
  const labels = [...container.querySelectorAll('.grid-axis-label')].map((label) =>
    label.textContent!.trim().replace(/[\u2068\u2069]/g, ''),
  );
  expect(labels.length).toBeGreaterThan(1);
  return { first: labels[0], last: labels.slice(-1)[0]! };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('joint band validation after card normalization', () => {
  it.each([
    { start_time: 8, end_time: '19:00' },
    { start_time: '08:00', end_time: 19 },
    { start_time: 0, end_time: '19:00' },
    { start_time: null, end_time: '19:00' },
    { start_time: true, end_time: '19:00' },
    { start_time: ['08:00'], end_time: '19:00' },
    { start_time: {}, end_time: '19:00' },
    { start_time: 'bad', end_time: '19:00' },
    { start_time: '08:00', end_time: 'bad' },
    { start_time: '19:00', end_time: '08:00' },
  ])('defaults both invalid supplied bounds: %j', (time_grid) => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    expect(draw({ time_grid })).toEqual({ first: '7', last: '22' });
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/time_grid.*07:00.*22:00/));
  });

  it.each([
    { time_grid: {}, first: '7', last: '22' },
    { time_grid: { end_time: '19:00' }, first: '7', last: '19' },
    { time_grid: { start_time: '08:00' }, first: '8', last: '22' },
    { time_grid: { start_time: undefined, end_time: '19:00' }, first: '7', last: '19' },
    { time_grid: { start_time: '08:00', end_time: '19:00' }, first: '8', last: '19' },
    { time_grid: { start_time: '08:00', end_time: '24:00' }, first: '8', last: '0' },
  ])('keeps valid or omitted bounds: $first-$last', ({ time_grid, first, last }) => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    expect(draw({ time_grid })).toEqual({ first, last });
    expect(warn).not.toHaveBeenCalled();
  });
});

it.each([
  { start_time: 8, end_time: '19:00' },
  { start_time: '08:00', end_time: 19 },
  { start_time: ['08:00'], end_time: '19:00' },
  { start_time: '08:00', end_time: '19:00 ' },
])(
  'retains an invalid band through editor projection and an unrelated save: %j',
  async (time_grid) => {
    vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const editor = await mountEditor({
      config_version: 5,
      view: 'grid',
      scroll: 'off',
      entities: ['calendar.anna'],
      time_grid,
    });
    // A closed panel mounts no form: open every panel, as this reads Layout and Card & Header.
    await openPanels(editor);
    const reports: Record<string, unknown>[] = [];
    editor.addEventListener('config-changed', (event) =>
      reports.push((event as CustomEvent<{ config: Record<string, unknown> }>).detail.config),
    );
    expect(formOf(editor, 'layout:time_grid.start_time')).toBeDefined();
    const axis = valueOf(editor, 'layout:time_grid');
    const invalidKey = time_grid.start_time === '08:00' ? 'end_time' : 'start_time';
    expect(formOf(editor, `layout:time_grid.${invalidKey}`)?.schema).toMatchObject([
      { name: 'time_grid', schema: [{ name: invalidKey, selector: { text: { type: 'text' } } }] },
    ]);
    const authored = time_grid[invalidKey];
    expect(axis).toHaveProperty(
      invalidKey,
      Array.isArray(authored) ? JSON.stringify(authored) : String(authored),
    );
    expect(draw({ time_grid: axis })).toEqual({ first: '7', last: '22' });
    await changeField(editor, 'card:title', 'Keep invalid bounds visible');
    expect(reports).toHaveLength(1);
    expect(reports[0].time_grid).toEqual(time_grid);
    expect(draw(reports[0])).toEqual({ first: '7', last: '22' });
    await changeField(
      editor,
      `layout:time_grid.${invalidKey}`,
      invalidKey === 'start_time' ? '08:00' : '19:00',
    );
    expect(reports).toHaveLength(2);
    expect(draw(reports[1])).toEqual({ first: '8', last: '19' });
  },
  // Mounts the editor and opens every panel: about a second alone, past 5 s under CI load.
  30_000,
);

it('toggles End of Day and its clock without moving focus or converting a reversed pair', async () => {
  vi.spyOn(Logger, 'warn').mockImplementation(() => {});
  const editor = await mountEditor({
    config_version: 5,
    view: 'grid',
    scroll: 'off',
    entities: ['calendar.anna'],
    time_grid: { start_time: '19:00', end_time: '08:30' },
  });
  await goPage(editor, 'opening');
  const lastHour = 'layout:time_grid.end_time';
  const field = editor.shadowRoot!.querySelector(`[data-field="${lastHour}"]`)!;
  const midnight = field.querySelector<HTMLButtonElement>('[aria-pressed]')!;
  expect(field.textContent).toContain('End of Day (24:00)');
  expect(formOf(editor, lastHour)?.schema).toMatchObject([
    { name: 'time_grid', schema: [{ name: 'end_time', selector: { text: { type: 'time' } } }] },
  ]);
  expect(reportsOf(editor)).toHaveLength(0);
  midnight.focus();
  midnight.click();
  await editor.updateComplete;
  expect(reportsOf(editor)).toHaveLength(1);
  expect(midnight.getAttribute('aria-pressed')).toBe('true');
  expect(field.querySelector('ha-form')).toBeNull();
  expect(editor.shadowRoot!.activeElement).toBe(midnight);
  const endOfDay = lastConfig(editor)!;
  expect(endOfDay.time_grid).toEqual({ start_time: '19:00', end_time: '24:00' });
  expect(draw(endOfDay)).toEqual({ first: '19', last: '0' });
  midnight.click();
  await editor.updateComplete;
  expect(midnight.getAttribute('aria-pressed')).toBe('false');
  expect(field.querySelector('ha-form')).not.toBeNull();
  expect(editor.shadowRoot!.activeElement).toBe(midnight);
  const restored = lastConfig(editor)!;
  expect(restored.time_grid).toEqual({ start_time: '19:00', end_time: '08:30' });
  expect(draw(restored)).toEqual({ first: '7', last: '22' });
  await changeField(editor, lastHour, '23:45');
  midnight.click();
  await editor.updateComplete;
  const undo = editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus="undo"]');
  expect(undo).not.toBeNull();
  for (let step = 0; step < 3; step++) {
    undo!.click();
    await editor.updateComplete;
  }
  expect(lastConfig(editor)?.time_grid).toEqual({ start_time: '19:00', end_time: '24:00' });
  expect(field.querySelector('ha-form')).toBeNull();
  midnight.click();
  await editor.updateComplete;
  expect(lastConfig(editor)?.time_grid).toEqual({ start_time: '19:00', end_time: '08:30' });
});

it('returns from an authored End of Day to the default end clock', async () => {
  const editor = await mountEditor({
    config_version: 5,
    view: 'grid',
    scroll: 'off',
    entities: ['calendar.anna'],
    time_grid: { start_time: '08:00', end_time: '24:00' },
  });
  await goPage(editor, 'opening');
  const last = editor.shadowRoot!.querySelector('[data-field="layout:time_grid.end_time"]')!;
  expect(last.querySelector('ha-form')).toBeNull();
  last.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.click();
  await editor.updateComplete;
  expect(lastConfig(editor)?.time_grid).toEqual({ start_time: '08:00' });
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('end_time', '22:00');
});

it('holds a focused empty clock, ignores 24:00 in the first clock, and removes only on blur', async () => {
  const editor = await mountEditor({
    config_version: 5,
    view: 'grid',
    scroll: 'off',
    entities: ['calendar.anna'],
    time_grid: { start_time: '08:30', end_time: '23:30' },
  });
  await goPage(editor, 'opening');
  const id = 'layout:time_grid.start_time';
  const form = formOf(editor, id)!;
  form.tabIndex = 0;
  form.focus();
  await changeField(editor, id, '24:00');
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('start_time', '08:30');
  await changeField(editor, id, '');
  expect(editor.shadowRoot!.activeElement).toBe(form);
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('start_time', '');
  expect(reportsOf(editor)).toHaveLength(0);
  await changeField(editor, id, '08:45');
  form.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  await editor.updateComplete;
  expect(lastConfig(editor)?.time_grid).toEqual({ start_time: '08:45', end_time: '23:30' });
  await changeField(editor, id, '');
  expect(reportsOf(editor)).toHaveLength(1);
  form.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  await editor.updateComplete;
  expect(lastConfig(editor)?.time_grid).toEqual({ end_time: '23:30' });
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('start_time', '07:00');
  editor.shadowRoot!.querySelector<HTMLButtonElement>('[data-focus="undo"]')!.click();
  await editor.updateComplete;
  expect(lastConfig(editor)?.time_grid).toEqual({ start_time: '08:45', end_time: '23:30' });
});

it('shows the stored clock again after leaving an empty input without focusout', async () => {
  const editor = await mountEditor({
    config_version: 5,
    view: 'grid',
    scroll: 'off',
    entities: ['calendar.anna'],
    time_grid: { start_time: '08:00' },
  });
  await goPage(editor, 'opening');
  const id = 'layout:time_grid.start_time';
  const form = formOf(editor, id)!;
  const focusout = vi.fn();
  form.addEventListener('focusout', focusout);
  form.tabIndex = 0;
  form.focus();
  await changeField(editor, id, '');
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('start_time', '');
  await goPage(editor, 'card_header');
  expect(form.isConnected).toBe(false);
  expect(focusout).not.toHaveBeenCalled();
  await goPage(editor, 'opening');
  expect(valueOf(editor, 'layout:time_grid')).toHaveProperty('start_time', '08:00');
  expect(reportsOf(editor)).toHaveLength(0);
});
