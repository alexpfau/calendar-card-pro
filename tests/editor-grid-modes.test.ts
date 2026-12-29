/**
 * Grid's modes in the editor (backlog item 764): the bar over its topics, which mode it opens in,
 * which viewers can pick and whether they can turn lanes on and off. What each mode's page reads and
 * writes is held to the card in `editor-one-mode.test.ts`; this is what the pages say, above all where
 * a count of one day leaves nothing to pick and where a setting is one mode's or both modes'.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EditorElement,
  besidePreview,
  changeField,
  editLayout,
  factsOf,
  goOverview,
  goPage,
  lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  searchFor,
  valueOf,
} from './helpers/editor-host';
import { layoutModes } from '../src/config/v8/resolve';
import type { FieldId } from '../src/rendering/editor/field-index';
import { seenIn, toViews, yamlLine } from '../src/rendering/editor/layout-lines';
import type { Route } from '../src/rendering/editor/navigation';
import { PICK_PARTS } from '../src/rendering/editor/pick';
import type { PickedPart } from '../src/rendering/editor/views/pick';

type Raw = Record<string, unknown>;

const START = 'layout:time_grid.start' as FieldId;
const MODES = 'layout:time_grid.modes' as FieldId;
const SWITCH = 'layout:time_grid.lanes_switch' as FieldId;
const HEIGHT = 'layout:time_grid.hour_height' as FieldId;
const DAYS = 'content:days_to_show' as FieldId;
const LANES = 'layout:lanes' as FieldId;
const LANE = 'layout:min_lane_width' as FieldId;
const FIT = 'layout:narrow_fit' as FieldId;
const WIDTH = 'layout:time_grid.min_day_width' as FieldId;
const FULL_START = 'actions:overlay.mode' as FieldId;

const ONE_DAY = 'Days To Show is 1, so Grid is always one day';

const card = (time_grid?: Raw, rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: ['calendar.ben'] },
  ],
  view: 'time_grid',
  ...(time_grid && { time_grid }),
  ...rest,
});

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const focus = (key: string) => `[data-focus="${CSS.escape(key)}"]`;
const setting = (id: FieldId) => `[data-setting="${CSS.escape(id)}"]`;

async function press(editor: EditorElement, selector: string): Promise<void> {
  const target = $(editor, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await editor.updateComplete;
}

/** Grid's page for a setting, turned to a mode. */
async function on(config: Raw, id: FieldId, mode?: 'day' | 'days'): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, 'grid');
  await openPageOf(editor, id);
  if (mode) await press(editor, focus(`mode:${mode}`));
  return editor;
}

const bar = (editor: EditorElement) =>
  [...editor.shadowRoot!.querySelectorAll('.mode-choice')].map(
    (choice) => text(choice) + (choice.getAttribute('aria-pressed') === 'true' ? ' *' : ''),
  );

/** Each checkbox of Viewers Can Pick: its mode, whether it is checked, and why it is kept. */
async function boxes(editor: EditorElement): Promise<unknown[]> {
  const head = $(editor, `button[data-field="${CSS.escape(MODES)}"]`);
  if (head) await press(editor, `button[data-field="${CSS.escape(MODES)}"]`);
  return [
    ...$(editor, setting(MODES))!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
  ].map((box) => [box.dataset.value, box.checked, box.getAttribute('aria-label')]);
}

/** The modes Opens In has to choose from. */
const choices = (editor: EditorElement, id: FieldId) =>
  [
    ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
      `[data-field="${CSS.escape(id)}"] input[type="radio"]`,
    ),
  ].map(({ value }) => value);

afterEach(() => document.body.replaceChildren());

describe('the bar', () => {
  it('writes for all of Grid, or for the mode it is turned to', async () => {
    const editor = await on(card({ hour_height: '52px', day: { hour_height: '64px' } }), HEIGHT);
    expect(bar(editor)).toEqual(['All of Grid *', 'Day (1)', 'Several Days']);
    expect(valueOf(editor, HEIGHT)).toBe('52px');
    expect(text($(editor, setting(HEIGHT)))).toContain('Day: 64px');
    await changeField(editor, HEIGHT, '50px');
    expect(lastConfig(editor)!.time_grid).toEqual({
      hour_height: '50px',
      day: { hour_height: '64px' },
    });
    await press(editor, focus('mode:days'));
    expect(factsOf(editor, HEIGHT)).toEqual(['From Grid']);
    await changeField(editor, HEIGHT, '40px');
    expect(lastConfig(editor)!.time_grid).toEqual({
      hour_height: '50px',
      day: { hour_height: '64px' },
      days: { hour_height: '40px' },
    });
    expect(text(lineOf(editor, HEIGHT))).toContain('Reset to 50px, as in Grid');
  });

  it('shows a card that opens in Day what all of Grid has, too', async () => {
    const editor = await on(card({ mode: 'day', day: { hour_height: '64px' } }), HEIGHT);
    expect(bar(editor)[0]).toBe('All of Grid *');
    // Several Days has no line, so its hours fit the card, which 48px would say wrongly.
    expect(valueOf(editor, HEIGHT)).toBeUndefined();
    await changeField(editor, HEIGHT, '50px');
    expect(lastConfig(editor)!.time_grid).toEqual({
      mode: 'day',
      day: { hour_height: '64px' },
      hour_height: '50px',
    });
  });

  it('keeps an hour of 48px where the card has a height by itself, which fits others to it', async () => {
    for (const height of [undefined, 'auto']) {
      const own = height && { card_height: height };
      const editor = await on({ ...card({ hour_height: '52px' }), ...own }, HEIGHT);
      await changeField(editor, HEIGHT, '48px');
      expect(lastConfig(editor)!.time_grid).toEqual(height ? undefined : { hour_height: '48px' });
      document.body.replaceChildren();
    }
  });

  it('says that hours no line sizes fit the card, but where the card grows with them', async () => {
    const says = async (own: Raw) => {
      const editor = await on({ ...card({}), ...own }, HEIGHT);
      const folded = text($(editor, setting(HEIGHT)));
      await changeField(editor, HEIGHT, '52px');
      const reset = text(lineOf(editor, HEIGHT));
      document.body.replaceChildren();
      return [folded.includes('Fit to Card'), reset.includes('Reset (Fit to Card)')];
    };
    for (const own of [
      {},
      { card_height: '600px' },
      { card_height: 'auto', grid_options: { rows: 9 } },
    ]) {
      expect(await says(own)).toEqual([true, true]);
    }
    expect(await says({ views: ['time_grid'] })).toEqual([true, true]);
    expect(await says({ card_height: 'auto' })).toEqual([false, false]);
    // On a phone the card grows with them, but for one that has a height there.
    vi.stubGlobal('innerWidth', 390);
    expect(await says({})).toEqual([false, false]);
    expect(await says({ card_height: '600px' })).toEqual([true, true]);
    vi.unstubAllGlobals();
  });

  it('stores 48px chosen on a card that fits its hours, and takes it back', async () => {
    const editor = await on(card({}), HEIGHT);
    expect(valueOf(editor, HEIGHT)).toBeUndefined();
    await changeField(editor, HEIGHT, '48px');
    expect(lastConfig(editor)!.time_grid).toEqual({ hour_height: '48px' });
    await changeField(editor, HEIGHT, undefined);
    expect(lastConfig(editor)!.time_grid).toBeUndefined();
  });

  it('writes no hour with another of Grid’s settings, on any page', async () => {
    const before = {
      type: 'custom:calendar-card-pro',
      entities: ['calendar.anna'],
      view: 'grid',
      time_grid: { show_now_line: false },
    };
    const axis = 'layout:time_grid.show_axis_labels' as FieldId;
    for (const own of [card({}), before]) {
      for (const place of [undefined, 'mode:day', 'mode:days']) {
        const editor = await on(own, HEIGHT);
        if (place) await press(editor, focus(place));
        await changeField(editor, axis, false);
        const saved = JSON.stringify(lastConfig(editor));
        expect([saved.includes('show_axis_labels'), saved.includes('hour_height')]).toEqual([
          true,
          false,
        ]);
        document.body.replaceChildren();
      }
    }
  });

  it('keeps what one mode reads in one line, on both of its pages', async () => {
    const editor = await on(card({ days: { days_to_show: 5 } }), DAYS);
    expect(bar(editor)).toEqual(['All of Grid *', 'Day', 'Several Days']);
    expect(valueOf(editor, DAYS)).toBe(5);
    expect(factsOf(editor, DAYS)).toEqual(['Set', 'Several Days']);
    await changeField(editor, DAYS, 4);
    expect(lastConfig(editor)!.time_grid).toEqual({ days: { days_to_show: 4 } });
    await press(editor, focus('mode:days'));
    expect([valueOf(editor, DAYS), factsOf(editor, DAYS)]).toEqual([4, ['Set']]);
    await press(editor, focus('mode:day'));
    expect($(editor, setting(DAYS))).toBeNull();

    const other = await on(card({ days_to_show: 5 }), DAYS, 'days');
    await changeField(other, DAYS, 6);
    expect(lastConfig(other)!.time_grid).toEqual({ days_to_show: 6 });
  });

  it('has how a Grid fits its width on the page of both modes alone, as both go by it', async () => {
    const editor = await on(card({ days: { min_day_width: 120 } }), WIDTH);
    expect(factsOf(editor, WIDTH)).toEqual(['Set']);
    expect($(editor, setting(FIT))).not.toBeNull();
    expect($(editor, '.width-table')).not.toBeNull();
    for (const mode of ['day', 'days']) {
      await press(editor, focus(`mode:${mode}`));
      expect([mode, $(editor, setting(WIDTH)), $(editor, setting(FIT))]).toEqual([
        mode,
        null,
        null,
      ]);
      expect($(editor, '.width-table')).toBeNull();
    }
  });

  it('says what Day takes for a lane where no line does, and names no one value on Reset', async () => {
    const toolbar = { show: true };
    const editor = await on(card({ lanes: true }, { toolbar }), LANE);
    expect(factsOf(editor, LANE)).toEqual(['Day Default: 64px']);
    await press(editor, focus('mode:day'));
    expect(text($(editor, setting(LANE)))).toContain('64px');
    await press(editor, focus('mode:all'));
    await changeField(editor, LANE, 70);
    expect(text(lineOf(editor, LANE))).toMatch(/Reset$/);
    await press(editor, focus(`reset:${LANE}`));
    expect(lastConfig(editor)!.time_grid).toEqual({ lanes: true });
  });
});

describe('Opens In and Viewers Can Pick', () => {
  it('write Grid’s mode and modes, and leave full size as it was', async () => {
    const overlay = { time_grid: { mode: 'days' } };
    const editor = await on(card(undefined, { overlay }), START);
    expect(valueOf(editor, START)).toBe('days');
    expect(await boxes(editor)).toEqual([
      ['day', true, null],
      ['days', true, 'Several Days, Opens In'],
    ]);
    await changeField(editor, START, 'day');
    expect([lastConfig(editor)!.time_grid, lastConfig(editor)!.overlay]).toEqual([
      { mode: 'day' },
      overlay,
    ]);
    await changeField(editor, MODES, ['day']);
    expect(lastConfig(editor)!.time_grid).toEqual({ mode: 'day', modes: ['day'] });
    // Full size took the card's list until now, and goes on opening in the mode written for it.
    expect(lastConfig(editor)!.overlay).toEqual({
      time_grid: { mode: 'days', modes: ['day', 'days'] },
    });
    await press(editor, focus(`reset:${MODES}`));
    await press(editor, focus(`reset:${START}`));
    expect(lastConfig(editor)!.time_grid).toBeUndefined();
  });

  it.each<[string, Raw]>([
    ['the card', card({ mode: 'days', modes: ['day', 'days'] }, { days_to_show: 1 })],
    ['Grid', card({ mode: 'days', days_to_show: 1 })],
    ['Several Days', card({ mode: 'days', days: { days_to_show: 1 } })],
    ['the card, with no line for Grid', card(undefined, { days_to_show: 1 })],
  ])('leave Day alone with one day to show, counted for %s', async (_, config) => {
    const editor = await on(config, START);
    expect(layoutModes(config, 'time_grid').offered).toEqual(['day']);
    expect([valueOf(editor, START), choices(editor, START)]).toEqual(['day', ['day']]);
    expect(factsOf(editor, START)).toContain(ONE_DAY);
    expect(await boxes(editor)).toEqual([['day', true, 'Day, Opens In']]);

    await changeField(editor, DAYS, 3);
    const saved = lastConfig(editor)!;
    expect(layoutModes(saved, 'time_grid').offered).toEqual(['day', 'days']);
    expect(factsOf(editor, START)).not.toContain(ONE_DAY);
    expect(valueOf(editor, START)).toBe(layoutModes(saved, 'time_grid').opens);
    expect(await boxes(editor)).toHaveLength(2);
    // No other line moved.
    const { time_grid = {}, ...rest } = saved as { time_grid?: Raw };
    const before = (config.time_grid ?? {}) as Raw;
    expect([rest, time_grid.mode, time_grid.modes]).toEqual([
      Object.fromEntries(Object.entries(config).filter(([key]) => key !== 'time_grid')),
      before.mode,
      before.modes,
    ]);
  });

  it('says the same at full size', async () => {
    const editor = await mountEditor(card(undefined, { overlay: { days_to_show: 1 } }));
    await openPageOf(editor, FULL_START);
    expect(factsOf(editor, FULL_START)).toContain(ONE_DAY);
  });
});

describe('Viewers Can Turn Lanes On & Off', () => {
  it('writes only that viewers can’t, and Calendar Lanes says so', async () => {
    const editor = await on(card({ lanes: true }), LANES);
    expect(factsOf(editor, LANES)).toEqual(['Set']);
    await openPageOf(editor, SWITCH);
    expect(valueOf(editor, SWITCH)).toBe(true);
    await changeField(editor, SWITCH, false);
    expect(lastConfig(editor)!.time_grid).toEqual({ lanes: true, lanes_switch: false });
    await openPageOf(editor, LANES);
    expect(factsOf(editor, LANES)).toEqual(['Set', 'Viewers can’t change it']);
    await openPageOf(editor, SWITCH);
    await changeField(editor, SWITCH, true);
    expect(lastConfig(editor)!.time_grid).toEqual({ lanes: true });
  });

  it.each(['agenda', 'grid'])(
    'holds in every layout, and each one’s Calendar Lanes says so: %s',
    async (layout) => {
      const editor = await mountEditor(card({ lanes_switch: false }, { view: layout }));
      await editLayout(editor, layout);
      await goPage(editor, 'opening');
      expect(factsOf(editor, LANES)).toContain('Viewers can’t change it');
    },
  );

  it('stands for the layout, so no mode’s page has it', async () => {
    const editor = await on(card({ lanes_switch: true }), SWITCH);
    await changeField(editor, 'card:title' as FieldId, 'Home');
    expect(lastConfig(editor)!.time_grid).toEqual({ lanes_switch: true });
    await editLayout(editor, 'grid');
    await goPage(editor, 'opening');
    await press(editor, focus('mode:day'));
    expect([$(editor, setting(SWITCH)), $(editor, setting(START))]).toEqual([null, null]);
  });
});

describe('elsewhere in the editor', () => {
  it('names no option as ignored for what a page says of a layout’s modes', async () => {
    const editor = await mountEditor(
      card(
        { mode: 'day', modes: ['day'], lanes_switch: false },
        { agenda: { mode: 'summary', modes: ['summary'] } },
      ),
    );
    expect($(editor, focus('notices'))).toBeNull();
    // One that is misplaced still is, by its own name.
    const other = await mountEditor(card({ mode: 'day', columns: 2 }));
    await press(other, focus('notices'));
    expect(text($(other, '[data-misplaced]'))).toContain('time_grid.columns');
  });

  it.each<[string, Raw, string]>([
    ['for all of Grid', { day_separator_width: '1px' }, 'time_grid.day_separator_width'],
    [
      'for its mode',
      { days: { day_separator_width: '1px' } },
      'time_grid.days.day_separator_width',
    ],
    ['nowhere yet', {}, 'time_grid.day_separator_width'],
  ])('names a line of one mode where the YAML has it, %s', (_, time_grid, yaml) => {
    const form = toViews(card(time_grid));
    for (const seen of [{ layout: 'time_grid' }, { layout: 'time_grid', mode: 'days' }] as const) {
      expect(yamlLine(seenIn(form, seen), ['time_grid', 'day_separator_width']).join('.')).toBe(
        yaml,
      );
    }
  });

  it('lists a mode’s own line in Stored Settings by its mode', async () => {
    const editor = await mountEditor(
      card({ mode: 'day', hour_height: '50px', day: { hour_height: '60px' } }),
    );
    await press(editor, focus('more:audit'));
    const row = (path: string) => text($(editor, `[data-audit="${path}"]`));
    expect(row('time_grid.mode')).toContain('Opens In');
    expect(row('time_grid.hour_height')).toContain('Height Per Hour50px');
    expect(row('time_grid.day.hour_height')).toContain('Height Per Hour in Day');
  });

  it('says one day where a count leaves no other, not Several Days', async () => {
    const editor = await mountEditor(card({ mode: 'days' }, { days_to_show: 1 }));
    await besidePreview(editor);
    await press(editor, focus('more:audit'));
    expect(text($(editor, '[data-audit="time_grid.mode"]'))).toContain('Several Days');
    expect(text($(editor, '[data-audit="time_grid.mode"]'))).not.toContain('From YAML');
    expect(text($(editor, '[data-audit="time_grid.mode"]'))).toContain(
      'With one day to show, Grid opens in Day',
    );
    await goOverview(editor);
    await editLayout(editor, 'grid');
    await openPageOf(editor, DAYS);
    await press(editor, focus('mode:days'));
    expect(text($(editor, '.scope-preview-text'))).toBe(ONE_DAY);
    await press(editor, focus('mode:day'));
    expect($(editor, '.scope-preview-text')).toBeNull();
  });

  it('resets what Grid says for all of it and again for Several Days, and nothing else', async () => {
    const hidden: Raw = {
      mode: 'day',
      day_separator_width: '7px',
      days: { day_separator_width: '3px' },
    };
    const editor = await mountEditor(card(hidden));
    await press(editor, focus('more:audit'));
    expect(text($(editor, '[data-audit="time_grid.day_separator_width"]'))).toContain(
      'Several Days Has Its Own: 3px',
    );
    await press(editor, focus('reset-all:grid'));
    expect(lastConfig(editor)).not.toHaveProperty('time_grid');
    await press(editor, focus('undo'));
    expect(lastConfig(editor)!.time_grid).toEqual(hidden);

    const counted: Raw = {
      mode: 'days',
      days_to_show: 1,
      days: { days_to_show: 3, mine: 1 },
      own: 2,
    };
    const other = await mountEditor(card(counted));
    await press(other, focus('more:audit'));
    await press(other, focus('reset-all:grid'));
    expect(lastConfig(other)!.time_grid).toEqual({ days: { mine: 1 }, own: 2 });
  });

  it('shows on Reset what the line had hidden, as the card then draws it', async () => {
    const id = 'separators:day_separator_width' as FieldId;
    const editor = await on(
      card({ day_separator_width: '7px', days: { day_separator_width: '3px' } }),
      id,
    );
    const reset = lineOf(editor, id)!.querySelector('button')!;
    reset.click();
    await editor.updateComplete;
    expect(lastConfig(editor)!.time_grid).toEqual({ day_separator_width: '7px' });
    expect(valueOf(editor, id)).toBe('7px');
  });

  it('names the modes written for viewers where one day leaves them no pick', async () => {
    const said = async (modes: string[], days_to_show = 1) => {
      const editor = await mountEditor(card({ days_to_show, modes }));
      await press(editor, focus('more:audit'));
      return text($(editor, '[data-audit="time_grid.modes"]'));
    };
    const why = 'With one day to show, Grid opens in Day';
    expect(await said(['days'])).toBe(`Viewers Can PickSeveral Days ${why}`);
    expect(await said(['day', 'days'])).toBe(`Viewers Can PickDay, Several Days ${why}`);
    expect(await said(['day'])).not.toContain(why);
    expect(await said(['days'], 4)).not.toContain(why);
  });

  it('keeps Viewers Can Pick open, and its checkbox in focus, once every mode is checked', async () => {
    for (const [only, other] of [
      ['day', 'days'],
      ['days', 'day'],
    ]) {
      const editor = await on(card({ mode: only, modes: [only] }), MODES);
      const box = () => $(editor, `${setting(MODES)} input[data-value="${other}"]`)!;
      box().focus();
      await press(editor, `${setting(MODES)} input[data-value="${other}"]`);
      expect(lastConfig(editor)!.time_grid).not.toHaveProperty('modes');
      expect(box()).not.toBeNull();
      expect(editor.shadowRoot!.activeElement).toBe(box());
    }
  });

  it('says at which widths it fits its days by the lines Several Days has of its own', async () => {
    const said = async (lines: Raw, mode?: 'day' | 'days') => {
      const editor = await on(card(lines), HEIGHT, mode);
      return [...editor.shadowRoot!.querySelectorAll('table')].map(text);
    };
    const days = { min_day_width: '115px', axis_width: '185px' };
    const own = await said({ days_to_show: 5, days });
    expect(own).toHaveLength(2);
    expect(own).toEqual(await said({ days_to_show: 5, ...days }));
    expect(own).not.toEqual(await said({ days_to_show: 5, days: { min_day_width: '115px' } }));
    // Opening in Day draws one day, but how many fit is still said for Several Days.
    expect((await said({ mode: 'day', days_to_show: 5, days })).pop()).toBe(own[1]);
    expect(await said({ mode: 'day', modes: ['day'], days_to_show: 5 })).toHaveLength(0);
  });

  it('says at which widths a narrow card’s own mode fits, below its width alone', async () => {
    const grid = async (time_grid: Raw, narrow?: Raw) => {
      const editor = await on(
        card(
          { days_to_show: 5, ...time_grid },
          { toolbar: { show: true }, ...(narrow && { narrow }) },
        ),
        HEIGHT,
      );
      const [head, ...rows] = [...editor.shadowRoot!.querySelectorAll('.fit-summary tr')];
      const at = [...head.children].findIndex((cell) => text(cell) === 'Grid');
      return rows.map((row) => text(row.children[at]));
    };
    const days = await grid({});
    const day = await grid({ mode: 'day', modes: ['day', 'days'] }, { view: 'agenda' });
    expect(day).not.toEqual(days);
    const [phone, column, wide, wider] = await grid({}, { view: 'time_grid', mode: 'day' });
    expect([phone, column, wide, wider]).toEqual([day[0], day[1], days[2], days[3]]);
    const other = await grid({ mode: 'day' }, { view: 'time_grid', mode: 'days', below: 1000 });
    expect(other).toEqual([days[0], days[1], days[2], day[3]]);
    expect(await grid({}, { mode: 'day' })).toEqual(days);
  });

  it.each([
    ['time_grid.day.start_time', 'time_grid.day.start_time'],
    ['time_grid.days.start_time', 'time_grid.days.start_time'],
    ['time_grid.day.min_day_width', 'time_grid.days.min_day_width'],
  ])('finds %s first, by the line it writes', async (query, path) => {
    const editor = await mountEditor(
      card({
        mode: 'days',
        day: { start_time: '08:00' },
        days: { start_time: '09:00', min_day_width: 140 },
      }),
      { yaml: true },
    );
    await goOverview(editor);
    await searchFor(editor, query);
    const paths = [...text($(editor, '.results')).matchAll(/YAML: ([a-z_.]+)/g)].map(
      ([, at]) => at,
    );
    expect(paths[0]).toBe(path);
    expect(paths).not.toContain('time_grid.day.start');
  });

  it.each([
    ['time_grid.day.hour_height', 'day'],
    ['time_grid.days.min_day_width', undefined],
    ['time_grid.hour_height', undefined],
  ])('opens %s, searched for, where it is changed', async (path, mode) => {
    const editor = await mountEditor(card());
    await goOverview(editor);
    await searchFor(editor, path);
    const result = editor.shadowRoot!.querySelector<HTMLElement>('.results [data-focus^="result"]');
    expect(result, path).not.toBeNull();
    result!.click();
    await editor.updateComplete;
    const { route } = (editor as unknown as { _nav: { route: Route } })._nav;
    expect(route).toMatchObject({ kind: 'page', page: 'size_spacing', scope: 'grid' });
    expect((route as { mode?: string }).mode).toBe(mode);
  });

  it.each<[string, 'day' | 'days', Raw, string | undefined]>([
    ['Day’s own', 'day', { mode: 'day', day: { event_font_size: '20px' } }, 'day'],
    ['Several Days’ own', 'days', { days: { event_font_size: '20px' } }, 'days'],
    ['another mode’s', 'days', { day: { event_font_size: '20px' } }, undefined],
    ['no mode’s', 'day', { mode: 'day', event_font_size: '20px' }, undefined],
    // The preview's own mode button, a narrow start or a count of one day may draw the other mode.
    ['Day’s, picked in the preview', 'day', { day: { event_font_size: '20px' } }, 'day'],
    [
      'Several Days’, picked there',
      'days',
      { mode: 'day', days: { event_font_size: '9px' } },
      'days',
    ],
  ])('opens a title picked in the mode whose size it is: %s', async (_, shown, lines, mode) => {
    const editor = await mountEditor(card(lines));
    const route = await pickTitle(editor, shown);
    expect(route).toMatchObject({ kind: 'page', page: 'events', scope: 'grid' });
    expect(route.mode).toBe(mode);
  });

  it('opens a title in the mode drawn, not the one edited, where the two differ', async () => {
    const day = { event_font_size: '18px' };
    const editor = await on(card({ day, days: { event_font_size: '11px' } }), HEIGHT, 'days');
    expect((await pickTitle(editor, 'days')).mode).toBe('days');
    expect((await pickTitle(editor, 'day')).mode).toBe('day');
    await changeField(editor, 'events:event_font_size' as FieldId, '25px');
    expect(lastConfig(editor)!.time_grid).toEqual({
      day: { event_font_size: '25px' },
      days: { event_font_size: '11px' },
    });
  });

  /** Picks an event's title in a preview that draws a mode, as the card's configuration says it. */
  async function pickTitle(editor: EditorElement, shown: 'day' | 'days') {
    const config = { time_grid: shown === 'day' ? { days_to_show: 1 } : {} };
    const host = Object.assign(document.createElement('div'), { effectiveView: 'grid', config });
    const drawn = host.attachShadow({ mode: 'open' });
    drawn.innerHTML = '<div class="grid-day-plane"></div><p></p>';
    const part = PICK_PARTS.find(
      ([, target]) =>
        'page' in target && target.page === 'events' && target.heading === 'heading_title',
    )!;
    (editor as unknown as { _pickPart(part: PickedPart): void })._pickPart({
      element: drawn.querySelector('p')!,
      target: part[1],
    });
    await editor.updateComplete;
    return (editor as unknown as { _nav: { route: Route } })._nav.route as Route & {
      mode?: string;
    };
  }
});
