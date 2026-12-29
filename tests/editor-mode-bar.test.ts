/**
 * One mode at a time (backlog item 764): the bar at the top of Month's topics says which mode an
 * edit is for, and turns the page to that mode alone. What each mode's page reads and writes is held
 * to the card in `editor-one-mode.test.ts`; this is the editor around it: the bar, the words, links,
 * search, Stored Settings, Undo and what the preview is asked to draw.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type EditorElement,
  changeField,
  editLayout,
  goOverview,
  goPage,
  lastConfig,
  mountEditor,
  openPageOf,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';
import { modeNameKey, placesIn, readsField } from '../src/rendering/editor/modes';
import type { Route } from '../src/rendering/editor/navigation';
import { PICK_PARTS } from '../src/rendering/editor/pick';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { universeIndex } from '../src/rendering/editor/universe';
import type { PickedPart } from '../src/rendering/editor/views/pick';

const GAP = 'layout:event_gap' as FieldId;
const SIZE = 'events:event_font_size' as FieldId;
const CELL = 'layout:month.cell_event_font_size' as FieldId;

const card = (month: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  view: 'month',
  month,
  ...rest,
});

const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const $$ = (editor: EditorElement, selector: string) => [
  ...editor.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (node: Element | null | undefined) =>
  (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const focus = (key: string) => `[data-focus="${CSS.escape(key)}"]`;
const routeOf = (editor: EditorElement) =>
  (editor as unknown as { _nav: { route: Route } })._nav.route;
const setting = (id: FieldId) => `[data-setting="${CSS.escape(id)}"]`;

async function press(editor: EditorElement, selector: string): Promise<void> {
  const target = $(editor, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await editor.updateComplete;
}

/** Month's page for a setting, turned to a mode. */
async function on(config: unknown, id: FieldId, mode?: string): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await editLayout(editor, 'month');
  await openPageOf(editor, id);
  if (mode) await press(editor, focus(`mode:${mode}`));
  return editor;
}

/** Changes a setting on the page and in the mode open, unfolding it first as a user would. */
async function change(editor: EditorElement, id: FieldId, value: unknown): Promise<void> {
  const head = $(editor, `button[data-field="${CSS.escape(id)}"]`);
  if (head) {
    head.click();
    await editor.updateComplete;
  }
  const { route } = (editor as unknown as { _nav: { route: Route } })._nav;
  await changeField(editor, id, value);
  expect(routeOf(editor)).toEqual(route);
}

/** The bar: each choice's words, the chosen one marked. */
const bar = (editor: EditorElement) =>
  $$(editor, '.mode-choice').map(
    (each) => `${text(each)}${each.getAttribute('aria-pressed') === 'true' ? ' *' : ''}`,
  );

afterEach(() => document.body.replaceChildren());

describe('the bar', () => {
  it('stands on Month’s topics, on All each time one is opened, and on no other page', async () => {
    const editor = await on(card({ day_list: { event_gap: '10px', weather: {} } }), GAP);
    expect(bar(editor)).toEqual(['All of Month *', 'Full Month', 'Weeks', 'Day List (1)']);
    expect(text($(editor, '.page-title'))).toBe('Size & Spacing');
    await press(editor, focus('mode:day_list'));
    expect(bar(editor)).toEqual(['All of Month', 'Full Month', 'Weeks', 'Day List (1) *']);
    expect(text($(editor, '.page-title'))).toBe('Size & Spacing · Day List');
    expect($(editor, '.mode-bar')!.classList.contains('one')).toBe(true);
    // Up to Month's page and down again: every page opens on All.
    await press(editor, focus('back-top'));
    expect(routeOf(editor)).toEqual({ kind: 'layout', layout: 'month' });
    await goPage(editor, 'size_spacing');
    expect(bar(editor)[0]).toBe('All of Month *');
    await editLayout(editor, 'grid');
    await goPage(editor, 'size_spacing');
    expect(bar(editor)).toEqual(['All of Grid *', 'Day', 'Several Days']);
    await editLayout(editor, 'shared');
    await goPage(editor, 'size_spacing');
    expect($(editor, '.mode-bar')).toBeNull();
  });

  it('keeps the press’s focus, and writes nothing', async () => {
    const editor = await on(card(), GAP);
    const choice = $(editor, focus('mode:weeks'))!;
    choice.focus();
    choice.click();
    await editor.updateComplete;
    expect(editor.shadowRoot!.activeElement).toBe($(editor, focus('mode:weeks')));
    expect(choice.isConnected).toBe(true);
    expect(lastConfig(editor)).toBeUndefined();
  });
});

describe('one mode’s page', () => {
  it(
    'draws what the mode can hold a value for, and nothing else',
    { timeout: 60_000 },
    async () => {
      const fields = universeIndex('en', 'month').fields;
      for (const place of placesIn('month')) {
        const editor = await on(card({}, { weather: { entity: 'weather.home' } }), GAP, place.mode);
        const drawn = new Set<string>();
        for (const page of [
          'opening',
          'which_events',
          'day_header',
          'events',
          'size_spacing',
          'weather',
        ]) {
          await press(editor, focus('back-top'));
          await goPage(editor, page as never);
          await press(editor, focus(`mode:${place.mode}`));
          await unfoldAll(editor);
          for (const each of $$(editor, '[data-field]')) drawn.add(each.dataset.field!);
        }
        for (const id of drawn) {
          expect([place.mode, id, readsField(fields.get(id as FieldId)!, place)]).toEqual([
            place.mode,
            id,
            true,
          ]);
        }
        // What only the other modes read is on none of its pages.
        expect([place.mode, drawn.has(CELL)]).toEqual([place.mode, place.mode !== 'day_list']);
        expect(drawn.has('layout:month.start')).toBe(false);
        expect(drawn.has('content:start_date_mode')).toBe(false);
        expect(drawn.has(GAP)).toBe(true);
      }
    },
  );

  it('edits the mode’s own line, says so, and resets it to its layout’s', async () => {
    const month = { event_gap: '6px', weeks: { event_gap: '3px' } };
    const editor = await on(card({ ...month, event_gap: '8px' }), GAP, 'day_list');
    // Taken from Month: folded, its value and whose it is on the row.
    expect(text($(editor, setting(GAP)))).toContain('8px');
    expect(text($(editor, setting(GAP)))).toContain('From Month');
    await change(editor, GAP, '10px');
    expect(lastConfig(editor)!.month).toEqual({
      event_gap: '8px',
      weeks: { event_gap: '3px' },
      day_list: { event_gap: '10px' },
    });
    expect(bar(editor)).toEqual(['All of Month', 'Full Month', 'Weeks (1)', 'Day List (1) *']);
    expect(text($(editor, setting(GAP)))).toContain('Set for Day List');
    expect(text($(editor, setting(GAP)))).toContain('Reset to 8px, as in Month');
    await press(editor, focus(`reset:${GAP}`));
    expect(lastConfig(editor)!.month).toEqual({
      event_gap: '8px',
      weeks: { event_gap: '3px' },
    });
    expect(valueOf(editor, GAP)).toBe('8px');
    expect(bar(editor)[3]).toBe('Day List *');
  });

  it('says where the YAML writes the mode what Month says anyway, which stays as Month changes', async () => {
    const editor = await on(card({ event_gap: '8px', day_list: { event_gap: '8px' } }), GAP);
    expect(bar(editor)[3]).toBe('Day List (1)');
    await press(editor, focus('mode:day_list'));
    expect(text($(editor, setting(GAP)))).toContain('Set for Day List · same as Month');
    await press(editor, focus('mode:all'));
    await change(editor, GAP, '4px');
    expect(lastConfig(editor)!.month).toEqual({
      event_gap: '4px',
      day_list: { event_gap: '8px' },
    });
  });

  it('names the whole card’s line where Month has none', async () => {
    const editor = await on(card({}, { event_font_size: '17px' }), SIZE, 'weeks');
    await change(editor, SIZE, '12px');
    expect(text($(editor, setting(SIZE)))).toContain('Reset to 17px, as in Layout Defaults');
    // An edit on All leaves the mode's own line, and says it doesn't reach that mode.
    await press(editor, focus('mode:all'));
    await change(editor, SIZE, '20px');
    expect(lastConfig(editor)!.month).toEqual({
      event_font_size: '20px',
      weeks: { event_font_size: '12px' },
    });
    expect(text($(editor, setting(SIZE)))).toContain('Weeks: 12px');
  });

  it('writes an event’s part for the mode, with a Reset for its parts alone', async () => {
    const id = 'events:show_location' as FieldId;
    const editor = await on(card({ show_location: true }), id, 'weeks');
    await press(editor, `.chip[data-field="${id}"]`);
    expect(lastConfig(editor)!.month).toEqual({
      show_location: true,
      weeks: { show_location: false },
    });
    expect(text($(editor, '.chip-source'))).toContain('Set for Weeks: Location (Off)');
    await press(editor, focus('reset-chips:parts'));
    expect(lastConfig(editor)!.month).toEqual({ show_location: true });
  });

  it('writes a late change of a form to the mode it was drawn for', async () => {
    const editor = await on(card(), SIZE, 'day_list');
    await unfoldAll(editor);
    const form = $(editor, `.field[data-field="${SIZE}"] ha-form`)!;
    const { data } = form as unknown as { data: Record<string, unknown> };
    await press(editor, focus('mode:weeks'));
    form.dispatchEvent(
      new CustomEvent('value-changed', { detail: { value: { ...data, event_font_size: '19px' } } }),
    );
    await editor.updateComplete;
    expect(lastConfig(editor)!.month).toEqual({ day_list: { event_font_size: '19px' } });
  });

  it('hides what the mode takes from Month while only what differs is asked for', async () => {
    const editor = await on(
      card({ event_gap: '8px', day_list: { event_gap: '2px' } }),
      GAP,
      'weeks',
    );
    expect(text($(editor, '.mode-only'))).toBe("Show Only What's Set Here");
    await press(editor, focus('mode-only'));
    expect($$(editor, '[data-setting]')).toEqual([]);
    expect(text($(editor, '.mode-none'))).toBe('Nothing on this page is set for Weeks alone.');
    await press(editor, focus('mode:day_list'));
    expect(text($(editor, '.mode-only'))).toBe("Show Only What's Set Here (1)");
    expect($$(editor, '[data-setting]').map((each) => each.dataset.setting)).toEqual([GAP]);
    // It goes with the page.
    await press(editor, focus('mode:all'));
    await press(editor, focus('mode:day_list'));
    expect($$(editor, '[data-setting]').length).toBeGreaterThan(5);
  });
});

describe('a line the mode writes empty', () => {
  const NUMBERS = 'day_header:week_number_mode' as FieldId;

  it('is its own: None over Month’s week numbers, with a Reset and its word', async () => {
    const editor = await on(card({ show_week_numbers: 'iso' }), NUMBERS, 'weeks');
    await change(editor, NUMBERS, 'none');
    expect(lastConfig(editor)!.month).toEqual({
      show_week_numbers: 'iso',
      weeks: { show_week_numbers: null },
    });
    expect(bar(editor)[2]).toBe('Weeks (1) *');
    const row = () => text($(editor, setting(NUMBERS)));
    expect(row()).toContain('Set for Weeks');
    expect(row()).toMatch(/Reset to ISO.*, as in Month/);
    await press(editor, focus('mode-only'));
    expect($$(editor, '[data-setting]').map((each) => each.dataset.setting)).toEqual([NUMBERS]);
    await press(editor, focus('mode:all'));
    expect(row()).toContain('Weeks: None');
    await press(editor, focus('mode:weeks'));
    await press(editor, focus(`reset:${NUMBERS}`));
    expect(lastConfig(editor)!.month).toEqual({ show_week_numbers: 'iso' });
  });

  it.each([
    ['nothing', null],
    ['an empty text', ''],
  ])('counts one written by hand as %s, and takes it out', async (_, value) => {
    const editor = await on(card({ event_gap: '8px', day_list: { event_gap: value } }), GAP);
    expect(bar(editor)[3]).toBe('Day List (1)');
    await press(editor, focus('mode:day_list'));
    expect(text($(editor, setting(GAP)))).toContain('Set for Day List');
    await press(editor, focus(`reset:${GAP}`));
    expect(lastConfig(editor)!.month).toEqual({ event_gap: '8px' });
  });
});

describe('a mode’s own forecast', () => {
  const SHOW = 'weather:weather.position' as FieldId;
  const weather = { position: 'event', event: { show_temp: false } };
  const home = { weather_entity: 'weather.home' };
  const row = (editor: EditorElement) => text($(editor, setting(SHOW)));

  it.each<[string, unknown]>([
    ['its last line', { position: 'none' }],
    ['an empty one', null],
  ])('is reset to Month’s as the save leaves it, by %s', async (_, own) => {
    const editor = await on(card({ weather, weeks: { weather: own } }, home), SHOW, 'weeks');
    expect(bar(editor)[2]).toBe('Weeks (1) *');
    expect(row(editor)).toContain('Set for Weeks');
    expect(row(editor)).not.toContain('same as Month');
    expect(row(editor)).toMatch(/Reset to (?!Nowhere).*, as in Month/);
    await press(editor, focus(`reset:${SHOW}`));
    expect(lastConfig(editor)!.month).toEqual({ weather });
    expect(valueOf(editor, SHOW)).toBe('event');
  });

  it('is reset to nowhere while the mode writes another line of it', async () => {
    const own = { position: 'event', event: { show_temp: true } };
    const editor = await on(card({ weather, weeks: { weather: own } }, home), SHOW, 'weeks');
    expect(row(editor)).toContain('Reset (Nowhere)');
    await press(editor, focus(`reset:${SHOW}`));
    expect(valueOf(editor, SHOW)).toBe('none');
  });
});

it('offers Weeks Shown in Weeks and in All alone', async () => {
  const id = 'layout:month.weeks' as FieldId;
  const editor = await on(card({ weeks: { count: 2 } }), 'layout:month.start' as FieldId);
  const drawn = async (mode: string) => {
    await press(editor, focus(`mode:${mode}`));
    return $(editor, setting(id)) !== null;
  };
  expect([await drawn('all'), await drawn('full_month'), await drawn('day_list')]).toEqual([
    true,
    false,
    false,
  ]);
  expect(await drawn('weeks')).toBe(true);
  await change(editor, id, 3);
  expect(lastConfig(editor)!.month).toEqual({ weeks: { count: 3 } });
});

it('draws only the parts the mode sets while only those are asked for', async () => {
  const id = 'events:show_location' as FieldId;
  const month = { show_time: false, day_list: { show_location: true } };
  const editor = await on(card(month), id, 'day_list');
  expect($$(editor, '.chip[data-field]').length).toBeGreaterThan(3);
  await press(editor, focus('mode-only'));
  expect($$(editor, '.chip[data-field]').map((each) => each.dataset.field)).toEqual([id]);
});

describe('a part picked while one mode is edited', () => {
  const START: Record<string, string> = { weeks: 'week', day_list: 'day_list' };
  const pick = async (
    editor: EditorElement,
    selector: string,
    small: boolean,
    shown = (routeOf(editor) as { mode?: string }).mode!,
  ) => {
    // What the preview's card draws, in the words it goes by: the mode its button may have picked.
    const config = { month: START[shown] ? { start: START[shown] } : {} };
    const host = Object.assign(document.createElement('div'), { effectiveView: 'month', config });
    const drawn = host.attachShadow({ mode: 'open' });
    // As the card draws it: a small month, and its list after it.
    drawn.innerHTML = `<div class="month-container${small ? ' month-narrow' : ''}"></div><p></p>`;
    const element = drawn.querySelector('p')!;
    const target = PICK_PARTS.find(([selectors]) => selectors.split(', ').includes(selector))![1];
    (editor as unknown as { _pickPart(part: PickedPart): void })._pickPart({ element, target });
    await editor.updateComplete;
    await editor.updateComplete;
    return (routeOf(editor) as { mode?: string }).mode ?? 'all';
  };

  it('opens in the mode the preview draws, not the one edited, where it has the value', async () => {
    const editor = await on(card({ full_month: { event_font_size: '20px' } }), GAP, 'weeks');
    expect(await pick(editor, '.event', false, 'full_month')).toBe('all');
    await press(editor, focus('mode:weeks'));
    expect(await pick(editor, '.event-title:not(.todo-title-text)', false, 'full_month')).toBe(
      'full_month',
    );
  });

  it.each<[string, string, boolean, string, string]>([
    // A small month is the Day List's, whichever mode gave way to it.
    ['weeks', '.event', true, 'day_list', 'layout:month.weeks'],
    ['weeks', '.event', false, 'weeks', ''],
    ['full_month', '.month-day-list-rows', true, 'day_list', 'layout:month.narrow_card_height'],
    // What made it small is the mode's own; the Day List has no say in it.
    ['weeks', '.month-narrow-marks', true, 'weeks', 'layout:month.min_day_width'],
    ['day_list', '.month-narrow-marks', true, 'all', 'layout:month.min_day_width'],
  ])('in %s, %s (small: %s) opens in %s', async (mode, selector, small, wanted, field) => {
    const editor = await on(card({ weeks: { count: 2 } }), GAP, mode);
    expect(await pick(editor, selector, small)).toBe(wanted);
    if (field.includes('width') || field.includes('height')) {
      expect($(editor, `[data-field="${CSS.escape(field)}"]`)).not.toBeNull();
    }
    if (wanted !== mode) {
      const name = { day_list: 'in Day List.', all: 'in All of Month.' }[wanted];
      expect(text($(editor, '.live-region'))).toContain(name);
    }
  });
});

describe('ways to a mode’s own value', () => {
  const month = { event_gap: '6px', day_list: { event_gap: '10px' } };
  const inDayList = { kind: 'page', page: 'size_spacing', scope: 'month', mode: 'day_list' };

  it('is the link under the setting, whose Back returns to the page as it was', async () => {
    const editor = await on(card(month), GAP);
    await press(editor, focus('mode-own:month.day_list.event_gap'));
    expect(routeOf(editor)).toEqual(inDayList);
    expect(valueOf(editor, GAP)).toBe('10px');
    await press(editor, focus('back-top'));
    expect(routeOf(editor)).toEqual({ kind: 'page', page: 'size_spacing', scope: 'month' });
    await press(editor, focus('back-top'));
    expect(routeOf(editor)).toEqual({ kind: 'layout', layout: 'month' });
  });

  it('is counted on Month’s page over all topics, a link to Stored Settings, which opens it', async () => {
    const editor = await on(
      card({ day_list: { event_gap: '10px', event_font_size: '18px' }, weeks: { count: 2 } }),
      GAP,
    );
    await press(editor, focus('back-top'));
    expect(text($(editor, '.layout-links'))).toBe('Set for one mode: Day List (2)');
    await press(editor, focus('set-apart:day_list'));
    expect(routeOf(editor)).toEqual({ kind: 'audit' });
    const row = '[data-audit="month.day_list.event_gap"]';
    await press(editor, `${row} button`);
    await press(editor, `${row} [data-focus$=":open"]`);
    expect(routeOf(editor)).toEqual(inDayList);
  });

  it('is a search result of its own, which opens that mode, and the setting’s opens All', async () => {
    const editor = await mountEditor(card(month));
    await changeField(editor, 'filter:search' as FieldId, 'event gap');
    const own = $(editor, focus(`result:${GAP}@day_list`))!;
    expect(text(own)).toContain('Day List: 10px');
    expect(text(own)).toContain('Set for Day List');
    own.click();
    await editor.updateComplete;
    expect(routeOf(editor)).toEqual(inDayList);
    await press(editor, focus('return'));
    await press(editor, focus(`result:${GAP}`));
    expect(routeOf(editor)).toEqual({ kind: 'page', page: 'size_spacing', scope: 'month' });
  });

  it('lands on the stored line of a value not in use, which the result says', async () => {
    const id = 'events:location_font_size' as FieldId;
    const month = { weeks: { show_location: false, location_font_size: '21px' } };
    const editor = await mountEditor(card(month));
    await changeField(editor, 'filter:search' as FieldId, 'location font');
    const own = $(editor, focus(`result:${id}@weeks`))!;
    expect(text(own)).toContain('Not in Use · Needs Show Location');
    own.click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(routeOf(editor)).toEqual({ ...inDayList, page: 'events', mode: 'weeks' });
    expect(editor.shadowRoot!.activeElement).toBe($(editor, focus(`reset:${id}`)));
  });

  it('is one result for a height and the maximum that waits behind it', async () => {
    const month = { weeks: { card_height: '410px', card_max_height: '500px' } };
    const editor = await mountEditor(card(month));
    await changeField(editor, 'filter:search' as FieldId, 'card height');
    const own = $$(editor, '[data-focus$="@weeks"]');
    expect(own.map(text)).toEqual([expect.stringContaining('Weeks: 410px')]);
    own[0].click();
    await editor.updateComplete;
    await editor.updateComplete;
    expect(valueOf(editor, 'layout:fixed_height' as FieldId)).toBe('410px');
    expect(bar(editor)[2]).toBe('Weeks (1) *');
  });

  it('is where Undo goes, with the bar on the mode', async () => {
    const editor = await on(card(), GAP, 'weeks');
    await change(editor, GAP, '9px');
    await press(editor, focus('mode:all'));
    await press(editor, focus('undo'));
    expect(routeOf(editor)).toEqual({ ...inDayList, mode: 'weeks' });
    expect(lastConfig(editor)!.month).toEqual({});
    expect(text($(editor, '.live-region'))).toContain('Showing Size & Spacing in Weeks.');
  });
});

describe('the preview', () => {
  it('is asked for Month in the mode edited, whatever a narrow card starts in', async () => {
    const narrow = { view: 'agenda', mode: 'list' };
    const editor = await on(card({ mode: 'full_month' }, { narrow }), GAP);
    const { _scopePreview: preview } = editor as unknown as {
      _scopePreview: { sync(want?: unknown): void };
    };
    const asked = vi.spyOn(preview, 'sync');
    await press(editor, focus('mode:day_list'));
    const want = asked.mock.lastCall![0] as { view: string; config: Record<string, unknown> };
    expect(want.view).toBe('month');
    expect(want.config).toMatchObject({ month: { start: 'day_list' } });
    expect(want.config).not.toHaveProperty('narrow');
    // The mode the card opens in too, which a narrow preview would open elsewhere.
    await press(editor, focus('mode:full_month'));
    const opened = asked.mock.lastCall![0] as { config: Record<string, unknown> };
    expect(opened.config).toMatchObject({ month: { start: 'month' } });
    expect(opened.config).not.toHaveProperty('narrow');
    expect(text($(editor, '.page'))).not.toContain('The card opens in Full Month');
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('is asked for the layout whose page is open, whatever a narrow card starts in', async () => {
    const editor = await on(card({}, { narrow: { view: 'agenda', mode: 'list' } }), GAP);
    const want = (
      editor as unknown as { _previewedScope(): { view: string; config: object } | undefined }
    )._previewedScope();
    expect(want).toMatchObject({ view: 'month' });
    expect(want!.config).not.toHaveProperty('narrow');
    expect(text($(editor, '.page'))).not.toContain('The card opens in');
    await goOverview(editor);
    expect((editor as unknown as { _previewedScope(): unknown })._previewedScope()).toBeUndefined();
  });

  it('is the card as it opens in the mode it opens in, where a narrow card does as well', async () => {
    const editor = await on(card({ mode: 'weeks' }), GAP, 'day_list');
    const { _scopePreview: preview } = editor as unknown as {
      _scopePreview: { sync(want?: unknown): void };
    };
    const asked = vi.spyOn(preview, 'sync');
    await press(editor, focus('mode:weeks'));
    expect(asked.mock.lastCall![0]).toBeUndefined();
  });
});

describe('the bar in a dialog whose pane never scrolls', () => {
  // Home Assistant's dialog below 900px: a pane that could scroll and never does, in one that does.
  const HEIGHT = 48;
  let scrolled = 0;

  async function inDialog(pane: string): Promise<{
    bar: HTMLElement;
    body: HTMLElement;
    scroll(to: number): void;
  }> {
    const editor = await on(card(), GAP, 'weeks');
    const body = document.createElement('div');
    body.style.overflowY = 'auto';
    const inner = document.createElement('div');
    inner.style.overflowY = pane;
    Object.defineProperties(body, {
      scrollHeight: { value: 3000 },
      clientHeight: { value: 600 },
    });
    const bar = $(editor, '.mode-bar')!;
    const at = (top: number, height: number) => () => new DOMRect(20, top, 360, height);
    body.getBoundingClientRect = at(100, 600);
    bar.getBoundingClientRect = at(0, HEIGHT);
    bar.parentElement!.getBoundingClientRect = () => at(300 - scrolled, HEIGHT)();
    bar.parentElement!.parentElement!.getBoundingClientRect = () => at(200 - scrolled, 2000)();
    scrolled = 0;
    inner.append(editor);
    body.append(inner);
    document.body.append(body);
    (editor as unknown as { requestUpdate(): void }).requestUpdate();
    await editor.updateComplete;
    return {
      bar,
      body,
      scroll: (to) => {
        scrolled = to;
        body.dispatchEvent(new Event('scroll'));
      },
    };
  }

  it('is held at the top while its page is under it, and its place keeps its height', async () => {
    const { bar, scroll } = await inDialog('auto');
    const pinned = () => bar.classList.contains('pinned');
    scroll(199);
    expect(pinned()).toBe(false);
    scroll(201);
    expect(pinned()).toBe(true);
    expect([bar.style.top, bar.style.width]).toEqual(['100px', '360px']);
    expect(bar.parentElement!.style.height).toBe(`${HEIGHT}px`);
    // Past the page's end, over what follows it.
    scroll(2060);
    expect(pinned()).toBe(false);
    expect(bar.parentElement!.style.height).toBe('');
  });

  it('is pinned anew as the dialog moves or its choices wrap otherwise', async () => {
    const { bar, body, scroll } = await inDialog('auto');
    scroll(201);
    body.getBoundingClientRect = () => new DOMRect(20, 170, 360, 600);
    bar.getBoundingClientRect = () => new DOMRect(20, 0, 360, 74);
    window.dispatchEvent(new Event('resize'));
    expect(bar.style.top).toBe('170px');
    expect(bar.parentElement!.style.height).toBe('74px');
  });

  it('is left to the stylesheet where what could scroll does', async () => {
    const { bar, scroll } = await inDialog('visible');
    scroll(201);
    expect(bar.classList.contains('pinned')).toBe(false);
  });
});

it('names every mode as the card’s menu does', () => {
  expect(placesIn('month').map((place) => EDITOR_STRINGS[modeNameKey(place) as never])).toEqual([
    'Full Month',
    'Weeks',
    'Day List',
  ]);
});

describe('what fits at which widths', () => {
  const said = async (config: Record<string, unknown>, layout: 'month' | 'column', id: string) => {
    const editor = await mountEditor(config);
    await editLayout(editor, layout);
    await openPageOf(editor, id as FieldId);
    const tables = $$(editor, 'table').map(text);
    expect(tables.length).toBeGreaterThan(0);
    return tables;
  };

  it('is said on the page of all of a layout by the lines the mode it opens in has of its own', async () => {
    const months = (month: Record<string, unknown>) =>
      said(card(month), 'month', 'layout:month.min_day_width');
    const width = { min_day_width: '120px' };
    expect(await months({ full_month: width })).toEqual(await months(width));
    expect(await months({ mode: 'weeks', weeks: width })).toEqual(
      await months({ mode: 'weeks', ...width }),
    );
    expect(await months({ mode: 'weeks', full_month: width })).toEqual(
      await months({ mode: 'weeks' }),
    );
    expect(await months(width)).not.toEqual(await months({}));

    const agendas = (agenda: Record<string, unknown>) =>
      said(card({}, { view: 'agenda', agenda }), 'column', 'layout:column.min_day_width');
    const cards = { mode: 'day_cards', days_to_show: 5 };
    const gap = { day_spacing: '60px' };
    expect(await agendas({ ...cards, day_cards: gap })).toEqual(
      await agendas({ ...cards, ...gap }),
    );
    expect(await agendas({ ...cards, ...gap })).not.toEqual(await agendas(cards));
  });
});
