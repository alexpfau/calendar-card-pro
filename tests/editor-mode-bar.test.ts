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
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { universeIndex } from '../src/rendering/editor/universe';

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
    for (const layout of ['list', 'grid', 'shared'] as const) {
      await editLayout(editor, layout);
      await goPage(editor, 'size_spacing');
      expect([layout, $(editor, '.mode-bar')]).toEqual([layout, null]);
    }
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
        for (const page of ['which_events', 'day_header', 'events', 'size_spacing', 'weather']) {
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
    expect(text($(editor, '.mode-only'))).toBe("Only What's Set Here");
    await press(editor, focus('mode-only'));
    expect($$(editor, '[data-setting]')).toEqual([]);
    expect(text($(editor, '.mode-none'))).toBe('Nothing on this page is set for Weeks alone.');
    await press(editor, focus('mode:day_list'));
    expect(text($(editor, '.mode-only'))).toBe("Only What's Set Here (1)");
    expect($$(editor, '[data-setting]').map((each) => each.dataset.setting)).toEqual([GAP]);
    // It goes with the page.
    await press(editor, focus('mode:all'));
    await press(editor, focus('mode:day_list'));
    expect($$(editor, '[data-setting]').length).toBeGreaterThan(5);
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
    // The mode the card opens in is the card as it opens.
    await press(editor, focus('mode:full_month'));
    expect(asked.mock.lastCall![0]).toBeUndefined();
    expect(lastConfig(editor)).toBeUndefined();
  });
});

describe('the bar in a dialog whose pane never scrolls', () => {
  // Home Assistant's dialog below 900px: a pane that could scroll and never does, in one that does.
  const HEIGHT = 48;
  let scrolled = 0;

  async function inDialog(pane: string): Promise<{ bar: HTMLElement; scroll(to: number): void }> {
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
