/**
 * Opening a card in the editor (backlog item 790): every older card opens in v8's shape without a
 * word and without a write, the first change someone makes sends the whole card in that shape, and
 * a card written by a newer version is left alone. What the first save writes, over every card
 * there is, is `editor-saves-v8.test.ts`'s.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { FROZEN_NOW } from './fixtures';
import {
  type EditorElement,
  type MountedEditor,
  changeField,
  editLayout,
  emitChange,
  entry,
  fakeHass,
  formOf,
  formsOf,
  goPage,
  mountEditor,
  openPageOf,
  openPanels,
  pressReset,
  reportsOf,
  resetButton,
  valueOf,
} from './helpers/editor-host';
import { V8_HAND } from './helpers/editor-v8-cards';
import type { Raw } from './helpers/v8-cards';
import type { Card } from '../scripts/v7-oracle/comparison.mjs';
import { readCorpus } from '../scripts/v7-oracle/corpus.mjs';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { shapeOf } from '../src/config/v8/shape';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { EDITOR_LANGUAGE_STRINGS } from '../src/rendering/editor/translations/index';
import { groupEventsByDay } from '../src/utils/events';

/** A configuration version newer than the editor's. */
const FUTURE = Config.CURRENT_CONFIG_VERSION + 1;

/** The profile an older card's one calendar opens as: drawn as it was, with no avatar. */
const ANNA = [
  {
    id: 'anna',
    color: 'var(--primary-color, #03a9f4)',
    calendars: [{ entity: 'calendar.anna', show_avatar: false }],
  },
];

/**
 * Mounts the editor over an older card's one calendar and the lines given.
 *
 * @param config - The configuration
 * @returns The editor and what it reported since it was created
 */
async function mount(config: Raw) {
  const calendars = 'profiles' in config ? {} : { entities: ['calendar.anna'] };
  const editor = await mountEditor({ ...calendars, ...config });
  await openPanels(editor);
  return { editor, reports: reportsOf(editor) };
}

const text = (editor: MountedEditor) => editor.shadowRoot!.textContent!.replace(/\s+/g, ' ').trim();

/** The message a version the editor cannot edit puts in its place. */
const blocker = (editor: MountedEditor) =>
  editor.shadowRoot!.querySelector<HTMLElement>('[data-config-migration]');

/** Freezes a configuration through, as Home Assistant may hand one over. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(frozen);
  return Object.freeze(value);
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('opening a card', () => {
  it('sends nothing, whatever shape the card is in, and closing it neither', async () => {
    const cards = (readCorpus() as Card[]).map(({ card }) => card as Raw);
    const some = [...cards.filter((_, at) => at % 60 === 0), ...V8_HAND];
    expect(some.length).toBeGreaterThan(70);
    for (const card of some) {
      const written = JSON.stringify(card);
      const editor = await mountEditor(frozen(structuredClone(card)));
      expect([written, reportsOf(editor)]).toEqual([written, []]);
      editor.remove();
      expect([written, reportsOf(editor)]).toEqual([written, []]);
    }
  }, 120_000);

  it.each([
    ['none', {}],
    ['version 4', { config_version: 4 }],
    ['version 6', { config_version: 6 }],
    ['a version written as text', { config_version: '7' }],
    ['a version that is no whole number', { config_version: 5.5 }],
  ])('says nothing of the shape an older card is in, with %s', async (_name, version) => {
    const { editor, reports } = await mount({
      ...version,
      event_font_size: '18px',
      today_indicator_position: 'left',
    });
    expect(blocker(editor)).toBeNull();
    expect(text(editor)).not.toMatch(/upgraded|older configuration|now appl/i);
    expect(editor.shadowRoot!.querySelector('[data-status-bar]')).toBeNull();
    expect(reports).toEqual([]);

    await changeField(editor, 'card:title', 'Family');
    expect(reports).toEqual([
      {
        config_version: 8,
        profiles: ANNA,
        title: 'Family',
        event_font_size: '18px',
        // Grid's own size stood over the card's in version 7.
        time_grid: { event_font_size: '12px' },
        today_indicator_position: 'left',
        // Without a height it was as tall as what it shows.
        card_height: 'auto',
      },
    ]);
  });

  it('writes nothing for a form that sends what it holds', async () => {
    const { editor, reports } = await mount({ view: 'column', event_font_size: '18px' });
    for (const form of [
      formOf(editor, 'card:title')!,
      formOf(editor, 'calendar:name', entry(0))!,
    ]) {
      emitChange(form, {});
      await editor.updateComplete;
    }
    expect(reports).toEqual([]);
  });

  it('shows a line only List reads as List’s, wherever it stands, and the first change can take it out', async () => {
    const { editor, reports } = await mount({ date_vertical_alignment: 'top' });
    expect(valueOf(editor, 'day_header:date_vertical_alignment')).toBe('top');
    await changeField(editor, 'day_header:date_vertical_alignment', undefined);
    expect(reports).toEqual([{ config_version: 8, profiles: ANNA, card_height: 'auto' }]);
  });

  it('opens a card fresh from the card picker as it stands', async () => {
    const stub = Config.getStubConfig({ 'calendar.anna': { state: 'off' } });
    expect(shapeOf(stub as Raw)).toBe('v8');
    const editor = await mountEditor(stub);
    expect(blocker(editor)).toBeNull();
    expect(formsOf(editor).length).toBeGreaterThan(0);
    expect(reportsOf(editor)).toEqual([]);
  });
});

describe('a card written by a newer version', () => {
  it.each(['en', ...Object.keys(EDITOR_LANGUAGE_STRINGS)])(
    'says so in %s and offers nothing to change',
    async (language) => {
      const expected = (key: string) =>
        EDITOR_LANGUAGE_STRINGS[language]?.[key] ?? EDITOR_STRINGS[key];
      const { editor, reports } = await mount({ language, config_version: FUTURE });
      expect(blocker(editor)!.textContent).toContain(expected('config_migration.future_title'));
      expect(blocker(editor)!.textContent).toContain(
        expected('config_migration.future_message')
          .replace('{current}', String(Config.CURRENT_CONFIG_VERSION))
          .replace('{version}', String(FUTURE)),
      );
      expect(formsOf(editor)).toHaveLength(0);
      expect(reports).toEqual([]);
    },
  );

  it('takes no late change from a form or a Reset drawn before', async () => {
    const { editor, reports } = await mount({
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      agenda: { list: { event_font_size: '18px' } },
    });
    const titleForm = formOf(editor, 'card:title')!;
    const entityForm = formOf(editor, 'calendar:name', entry(0))!;
    const reset = (await resetButton(editor, 'event_font_size'))!;

    editor.setConfig({ entities: ['calendar.anna'], config_version: FUTURE });
    await editor.updateComplete;
    emitChange(titleForm, { 'card:title': 'Delayed edit' });
    emitChange(entityForm, { 'calendar:name': 'Delayed calendar edit' });
    reset.click();
    await editor.updateComplete;
    expect(reports).toEqual([]);
    expect(blocker(editor)).not.toBeNull();
  });
});

describe('calendars whose details show what the card hides', () => {
  const OLD = {
    entities: [{ entity: 'calendar.anna', show_location: false }, 'calendar.ben'],
    show_countdown: true,
  };
  const line = (editor: MountedEditor) =>
    editor.shadowRoot!.querySelector<HTMLElement>('[data-status-bar]');
  const open = (config: Raw) =>
    mountEditor(config, {
      hass: fakeHass({ states: { 'calendar.anna': {}, 'calendar.ben': {} } }),
    });

  it('are named as the card opens, before anything is saved', async () => {
    const editor = await open(OLD);
    expect(line(editor)!.querySelectorAll('[data-upgrade-private]')).toHaveLength(1);
    expect(line(editor)!.textContent).toMatch(/hides event locations/);
    expect(reportsOf(editor)).toEqual([]);

    line(editor)!.querySelector<HTMLElement>('[data-focus^="upgrade-private-"]')!.click();
    await editor.updateComplete;
    const [saved, ...more] = reportsOf(editor);
    expect(more).toEqual([]);
    expect(saved).toMatchObject({
      config_version: 8,
      profiles: [
        { calendars: [{ entity: 'calendar.anna', show_location: false, private: true }] },
        {},
      ],
    });
  });

  it('are not named again once a version that had told it saved the card', async () => {
    for (const config_version of [6, 7]) {
      expect(line(await open({ ...OLD, config_version }))).toBeNull();
    }
    const editor = await open(OLD);
    await changeField(editor, 'card:title', 'Family');
    expect(line(await open(reportsOf(editor)[0] as Raw))).toBeNull();
  });
});

describe('what reaches the editor while it is open', () => {
  const OLD: Raw = { entities: ['calendar.anna'], view: 'grid', list: { event_gap: '4px' } };

  it('another editor’s save on the same card, which the next change here goes on from', async () => {
    const here = await mountEditor(structuredClone(OLD));
    const there = await mountEditor(structuredClone(OLD));
    await changeField(there, 'card:title', 'Theirs');
    here.setConfig(structuredClone(reportsOf(there)[0]));
    await here.updateComplete;
    expect(reportsOf(here)).toEqual([]);
    await changeField(here, 'content:days_to_show', 5);
    expect(reportsOf(here)).toEqual([
      { ...(reportsOf(there)[0] as Raw), time_grid: { days_to_show: 5 } },
    ]);
  });

  it('an older shape put back in Home Assistant’s code editor', async () => {
    const editor = await mountEditor(structuredClone(OLD));
    await changeField(editor, 'card:title', 'Mine');
    editor.setConfig({ ...OLD, column: { event_gap: '6px' } });
    await editor.updateComplete;
    expect(reportsOf(editor)).toHaveLength(1);
    await changeField(editor, 'card:title', 'Next');
    expect(reportsOf(editor)[1]).toEqual({
      config_version: 8,
      profiles: ANNA,
      title: 'Next',
      view: 'time_grid',
      agenda: { list: { event_gap: '4px' }, day_cards: { event_gap: '6px' } },
      card_height: 'auto',
    });
  });

  it('its own saves handed back as copies, frozen through', async () => {
    const editor = await mountEditor(frozen(structuredClone(OLD)));
    editor.addEventListener('config-changed', (event) => {
      const { config } = (event as CustomEvent<{ config: Raw }>).detail;
      editor.setConfig(frozen(structuredClone(config)));
    });
    await changeField(editor, 'card:title', 'One');
    await changeField(editor, 'content:days_to_show', 5);
    await editLayout(editor, 'list');
    await changeField(editor, 'layout:day_spacing', '3px');
    expect(reportsOf(editor)).toHaveLength(3);
    expect(reportsOf(editor)[2]).toEqual({
      config_version: 8,
      profiles: ANNA,
      title: 'One',
      view: 'time_grid',
      time_grid: { days_to_show: 5 },
      agenda: { list: { event_gap: '4px', day_spacing: '3px' } },
      card_height: 'auto',
    });
  });

  it('the next card of a stack, whose editor Home Assistant hands on from tab to tab', async () => {
    const stack: Raw[] = [
      structuredClone(OLD),
      { entities: ['calendar.anna'], view: 'column', column: { event_gap: '7px' } },
    ];
    const other = structuredClone(stack[1]);
    let tab = 0;
    const editor = await mountEditor(stack[tab]);
    editor.addEventListener('config-changed', (event) => {
      stack[tab] = (event as CustomEvent<{ config: Raw }>).detail.config;
      editor.setConfig(stack[tab]);
    });
    const show = async (at: number) => {
      tab = at;
      editor.setConfig(stack[at]);
      await editor.updateComplete;
    };
    await show(1);
    await show(0);
    expect(reportsOf(editor)).toEqual([]);

    await changeField(editor, 'card:title', 'First');
    expect(stack[1]).toEqual(other);
    await show(1);
    await changeField(editor, 'card:title', 'Second');
    expect(stack).toEqual([
      {
        config_version: 8,
        profiles: ANNA,
        card_height: 'auto',
        title: 'First',
        view: 'time_grid',
        agenda: { list: { event_gap: '4px' } },
      },
      {
        config_version: 8,
        profiles: ANNA,
        card_height: 'auto',
        title: 'Second',
        view: 'agenda',
        agenda: { mode: 'day_cards', day_cards: { event_gap: '7px' } },
      },
    ]);
  });

  it('a copy without a key another tool keeps from every editor, on every hand-over', async () => {
    // card-mod reads its own key off the card and hands the editor a configuration without it,
    // then puts it back on what the editor sends.
    const editor = await mountEditor(structuredClone(OLD));
    const kept: Raw[] = [];
    editor.addEventListener('config-changed', (event) => {
      const { config } = (event as CustomEvent<{ config: Raw }>).detail;
      kept.push({ ...config, card_mod: { style: 'ha-card {}' } });
      editor.setConfig(structuredClone(config));
    });
    await changeField(editor, 'card:title', 'One');
    await changeField(editor, 'card:title', 'Two');
    expect(kept).toHaveLength(2);
    expect(kept[1]).toEqual({ ...kept[0], title: 'Two' });
  });
});

describe('a line for all of Agenda', () => {
  const CARD: Raw = {
    config_version: 8,
    profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    agenda: { event_font_size: '20px' },
  };

  it('shows on List’s and Day Cards’ pages, and a change on one leaves the other', async () => {
    const { editor, reports } = await mount(CARD);
    for (const layout of ['list', 'column'] as const) {
      await editLayout(editor, layout);
      await openPageOf(editor, 'events:event_font_size');
      expect(valueOf(editor, 'events:event_font_size')).toBe('20px');
      expect(text(editor)).toContain(EDITOR_STRINGS['state.from_agenda']);
    }
    await changeField(editor, 'events:event_font_size', '24px');
    expect(reports).toEqual([
      { ...CARD, agenda: { event_font_size: '20px', day_cards: { event_font_size: '24px' } } },
    ]);
    await editLayout(editor, 'list');
    expect(valueOf(editor, 'events:event_font_size')).toBe('20px');
    // The page's Reset gives the layout back what Agenda says.
    await editLayout(editor, 'column');
    await pressReset(editor, 'events:event_font_size');
    expect(reports[1]).toEqual(CARD);
    expect(valueOf(editor, 'events:event_font_size')).toBe('20px');
  });
});

describe('a long event on every day it covers', () => {
  const SPLIT = 'content:split_multiday_events';
  const CARD: Raw = {
    config_version: 8,
    profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
  };

  it('is off in List until it is turned on, and Reset turns it off again', async () => {
    const { editor, reports } = await mount(CARD);
    await editLayout(editor, 'list');
    await openPageOf(editor, SPLIT);
    expect(valueOf(editor, SPLIT)).toBe(false);
    await changeField(editor, SPLIT, true);
    expect(reports).toEqual([{ ...CARD, agenda: { list: { split_multiday_events: true } } }]);
    await pressReset(editor, SPLIT);
    expect(reports[1]).toEqual(CARD);
    expect(valueOf(editor, SPLIT)).toBe(false);
  });

  it.each<[string, Raw]>([
    ['for the card', { split_multiday_events: true }],
    ['for the card, off', { split_multiday_events: false }],
    ['for Agenda', { agenda: { split_multiday_events: true } }],
    ['for List', { agenda: { list: { split_multiday_events: true } } }],
    [
      'for Day Cards, which start from it',
      { agenda: { day_cards: { split_multiday_events: true } } },
    ],
  ])('keeps the line written %s as another setting changes', async (_, lines) => {
    const { editor, reports } = await mount({ ...CARD, ...lines });
    await editLayout(editor, 'agenda');
    await changeField(editor, 'events:event_font_size', '24px');
    const [{ agenda, ...saved }] = reports as Raw[];
    const { event_font_size, ...own } = agenda as Raw;
    expect(event_font_size).toBe('24px');
    expect({ ...saved, ...(Object.keys(own).length > 0 && { agenda: own }) }).toEqual({
      ...CARD,
      ...lines,
    });
  });
});

describe('a line that covers another', () => {
  const PROFILES = [{ id: 'anna', calendars: ['calendar.anna'] }];

  /** One of Grid's topics, for Day by itself. */
  async function inDay(editor: EditorElement, page: string): Promise<void> {
    await goPage(editor, page);
    editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="mode:day"]')!.click();
    await editor.updateComplete;
  }

  it('stays where it is set to the built-in default, and goes where nothing is behind it', async () => {
    const card: Raw = {
      config_version: 8,
      profiles: PROFILES,
      view: 'time_grid',
      time_grid: { mode: 'day', hour_height: '66px', day: { hour_height: '55px' } },
    };
    const { editor, reports } = await mount(card);
    await editLayout(editor, 'grid');
    const height = 'layout:time_grid.hour_height';
    await inDay(editor, 'size_spacing');
    await changeField(editor, height, '48px');
    expect(reports[0]).toEqual({
      ...card,
      time_grid: { mode: 'day', hour_height: '66px', day: { hour_height: '48px' } },
    });
    expect(valueOf(editor, height)).toBe('48px');

    const alone = await mount({
      ...card,
      card_height: 'auto',
      time_grid: { hour_height: '66px' },
    });
    await editLayout(alone.editor, 'grid');
    await changeField(alone.editor, height, '48px');
    expect(alone.reports[0]).not.toHaveProperty('time_grid');
  });

  it('is what Month’s modes share beside one mode’s own, whose reading stays out of the YAML', async () => {
    const card: Raw = {
      config_version: 8,
      profiles: PROFILES,
      view: 'month',
      event_gap: '9px',
      month: { full_month: { event_gap: '4px' }, day_list: { cell_event_font_size: '10px' } },
    };
    const { editor, reports } = await mount(card);
    await editLayout(editor, 'month');
    await changeField(editor, 'layout:event_gap', '3px');
    expect(reports).toEqual([{ ...card, month: { ...card.month, event_gap: '3px' } }]);
  });

  it('keeps a mode’s forecast off over the layout’s', async () => {
    const card: Raw = {
      config_version: 8,
      profiles: PROFILES,
      weather_entity: 'weather.home',
      view: 'time_grid',
      time_grid: {
        mode: 'day',
        weather: { position: 'date' },
        day: { weather: { position: 'event' } },
      },
    };
    const { editor, reports } = await mount(card);
    await editLayout(editor, 'grid');
    await inDay(editor, 'weather');
    await changeField(editor, 'weather:weather.position', 'none');
    expect((reports[0] as Raw).time_grid).toEqual({
      ...card.time_grid,
      day: { weather: { position: 'none' } },
    });
    expect(valueOf(editor, 'weather:weather.position')).toBe('none');
  });

  it('stays an empty line where the day line’s gap shows for it', async () => {
    const card: Raw = {
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'], todo_lists: ['todo.anna'] }],
      event_gap: null,
      event_background_opacity: 20,
      show_week_numbers: '',
    };
    const { editor, reports } = await mount(card);
    await changeField(editor, 'card:title', 'Family');
    expect(reports).toEqual([{ ...card, title: 'Family' }]);
  });
});

describe('full size’s switcher where the card offers List alone', () => {
  it('shows Agenda checked, and a change to another layout leaves its one mode alone', async () => {
    const layouts = 'actions:overlay.toolbar.view_switcher_layouts';
    const card: Raw = {
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      toolbar: { show: true },
      agenda: { modes: ['list'] },
    };
    const { editor, reports } = await mount(card);
    expect(valueOf(editor, layouts)).toEqual(['agenda', 'grid', 'month', 'year']);
    await changeField(editor, layouts, ['agenda', 'grid', 'year']);
    expect(reports).toEqual([{ ...card, overlay: { views: ['agenda', 'time_grid', 'year'] } }]);
    expect(valueOf(editor, layouts)).toEqual(['agenda', 'grid', 'year']);
    await changeField(editor, layouts, ['grid', 'year']);
    await changeField(editor, layouts, ['agenda', 'grid', 'year']);
    expect(reports[reports.length - 1]).toEqual(reports[0]);
  });
});

describe('Layouts in Switcher and the list as written', () => {
  const LAYOUTS = [
    { surface: 'the card', field: 'card:toolbar.view_switcher_layouts', page: 'start' },
    {
      surface: 'full size',
      field: 'actions:overlay.toolbar.view_switcher_layouts',
      page: 'full_size',
    },
  ] as const;
  const CASES = LAYOUTS.flatMap((each) => [
    { ...each, lists: false, held: 'no lists' },
    { ...each, lists: true, held: 'lists' },
  ]);

  /** The card with these lines for one surface, open at its checkboxes. */
  async function open(lines: Raw, { surface, field, page, lists }: (typeof CASES)[number]) {
    const card: Raw = {
      config_version: 8,
      profiles: [
        { id: 'anna', calendars: ['calendar.anna'], ...(lists && { todo_lists: ['todo.anna'] }) },
      ],
      toolbar: { show: true },
      ...(surface === 'the card' ? lines : { overlay: lines }),
    };
    const { editor, reports } = await mount(card);
    await goPage(editor, page);
    const boxes = () => [
      ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(`[data-field="${field}"] input`),
    ];
    const read = () =>
      boxes()
        .filter((box) => box.checked)
        .map((box) => {
          const kept = box.getAttribute('aria-disabled') === 'true';
          return `${box.dataset.value}${kept ? ' kept' : ''}`;
        });
    const press = async (layout: string) => {
      boxes()
        .find((box) => box.dataset.value === layout)!
        .click();
      await editor.updateComplete;
    };
    /** `views` of the surface, as last reported. */
    const views = () => {
      const last = reports[reports.length - 1];
      return (surface === 'the card' ? last : ((last.overlay ?? {}) as Raw)).views;
    };
    return { read, press, views, reports };
  }

  it.each(CASES)('keeps Year checked where $surface opens in it, with $held', async (which) => {
    const { read, press, views, reports } = await open(
      { view: 'year', views: ['year', 'time_grid', 'month'] },
      which,
    );
    // List, which the pages edit such a card as, is not offered and not kept.
    expect(read()).toEqual(['grid', 'month', 'year kept']);
    await press('year');
    expect(reports).toEqual([]);
    await press('month');
    expect(new Set(views() as string[])).toEqual(new Set(['time_grid', 'year']));
    expect(read()).toEqual(['grid kept', 'year kept']);
  });

  it.each(CASES)('keeps a member it does not know on $surface, with $held', async (which) => {
    const every = ['agenda', 'time_grid', 'month', 'year', ...(which.lists ? ['todos'] : [])];
    const { press, views } = await open({ views: [...every, 'week_wall'] }, which);
    await press('year');
    expect(views()).toEqual(expect.arrayContaining(['week_wall', 'agenda']));
    expect(views()).not.toContain('year');
    await press('year');
    expect(views()).toEqual(expect.arrayContaining([...every, 'week_wall']));
  });
});

describe('a compact card after its first save', () => {
  it.each([
    { key: 'compact_events_to_show', limit: 2 },
    { key: 'compact_days_to_show', limit: 1 },
  ])('expands as before, with $key', async ({ key, limit }) => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
    const raw = { days_to_show: 3, [key]: limit, tap_action: { action: 'expand' } };
    const { editor, reports } = await mount(raw);
    await changeField(editor, 'card:title', 'Compact calendar');
    const saved = reports[0] as Raw;
    expect(saved).toMatchObject({ config_version: 8, [key]: limit });
    // happy-dom's `ShadowRoot.activeElement` throws while focus sits in another shadow root, so
    // focus leaves the editor before the cards mount.
    (editor.shadowRoot!.activeElement as HTMLElement | null)?.blur();

    const events: Types.CalendarEventData[] = [17, 18, 19].map((day) => ({
      summary: `Appointment ${day}`,
      start: { date: `2026-06-${day}` },
      end: { date: `2026-06-${day + 1}` },
      _entityId: 'calendar.anna',
    }));
    for (const config of [{ ...raw, entities: ['calendar.anna'] }, saved]) {
      const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
        config: Types.Config;
        isExpanded: boolean;
        setConfig(config: Raw): void;
        handleAction(action: Types.ActionConfig): void;
      };
      card.setConfig(config);
      document.body.appendChild(card);
      const count = () =>
        groupEventsByDay(events, card.config, card.isExpanded, 'en', 'list').flatMap(
          (day) => day.events,
        ).length;
      expect(count()).toBe(limit);
      card.handleAction(card.config.tap_action!);
      expect(count()).toBe(3);
      card.handleAction(card.config.tap_action!);
      expect(count()).toBe(limit);
    }
  });
});
