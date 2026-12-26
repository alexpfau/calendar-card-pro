/**
 * Year's page in the editor (backlog item 777): a start like any other layout's, one page of settings
 * with one value each for the card, and every line of `year:` it has no setting for as it was written.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  goEntry,
  goOverview,
  goPage,
  lastConfig,
  mountEditor,
  openPageOf,
  resultRows,
  searchFor,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import type { FieldId } from '../src/rendering/editor/field-index';
import {
  showsEverything,
  sourceEntries,
  sourcesAfter,
  yearCalendars,
} from '../src/rendering/editor/schemas/year';

type Raw = Record<string, unknown>;
const card = (rest: Raw = {}): Raw => ({
  type: 'custom:calendar-card-pro',
  config_version: 8,
  card_id: 'anna',
  profiles: [
    { id: 'anna', name: 'Anna', calendars: ['calendar.anna', 'calendar.work'] },
    { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
  ],
  ...rest,
});
const field = (name: string) => `card:year.${name}` as FieldId;
const $ = (editor: EditorElement, selector: string) =>
  editor.shadowRoot!.querySelector<HTMLElement>(selector);
const text = (node: Element | null) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function press(editor: EditorElement, selector: string): Promise<void> {
  const target = $(editor, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await editor.updateComplete;
}
async function yearPage(config: Raw): Promise<EditorElement> {
  const editor = await mountEditor(config);
  await goPage(editor, 'year');
  await unfoldAll(editor);
  return editor;
}

afterEach(() => document.body.replaceChildren());

const START = 'card:starting_layout' as FieldId;

describe('Year under Layouts', () => {
  it('is a start like the others, and its row opens its page', async () => {
    const editor = await mountEditor(card({ view: 'month', year: { mode: 'dates' } }));
    await changeField(editor, START, 'year');
    expect(lastConfig(editor)).toEqual(card({ view: 'year', year: { mode: 'dates' } }));
    await goOverview(editor);
    await press(editor, '[data-focus="nav:year"]');
    expect(text($(editor, '.page-title'))).toBe('Year');
    await press(editor, '[data-focus="back-top"]');
    await changeField(editor, START, 'agenda');
    expect(lastConfig(editor)).toEqual(card({ year: { mode: 'dates' } }));
  });

  it('is chosen where the card starts in it, and every other page stays the layout’s own', async () => {
    const editor = await mountEditor(card({ view: 'year' }));
    await openPageOf(editor, START);
    expect(valueOf(editor, START)).toBe('year');
    await changeField(editor, 'card:title' as FieldId, 'Home');
    expect(lastConfig(editor)).toEqual(card({ view: 'year', title: 'Home' }));
  });

  it('draws the preview in Year while its page is open, unless the card opens so', async () => {
    const wanted = (editor: EditorElement) =>
      (editor as unknown as { _previewedScope(): { view?: string } | undefined })._previewedScope()
        ?.view;
    expect(wanted(await yearPage(card()))).toBe('year');
    expect(wanted(await yearPage(card({ view: 'year' })))).toBeUndefined();
    // A card that starts in Year shows Agenda while Agenda's page is open, and only then.
    const editor = await mountEditor(card({ view: 'year' }));
    expect(wanted(editor)).toBeUndefined();
    await press(editor, '[data-focus="layout:agenda"]');
    expect(wanted(editor)).toBe('list');
  });
});

describe('a setting of Year', () => {
  it.each<[string, unknown, Raw]>([
    ['start', 'dates', { mode: 'dates' }],
    ['start', 'month_columns', { mode: 'month_columns' }],
    ['months', '3', { month_columns: { months: 3 } }],
    ['months', '12', { month_columns: { months: 12 } }],
    ['start_month', 'january', { start_month: 'january' }],
    ['start_month', '9', { start_month: 9 }],
    ['max_rows', '6', { max_rows: 6 }],
    ['max_rows', 'all', { max_rows: 0 }],
    ['countdown', true, { show_countdown: true }],
    ['countdown_allday', false, { show_countdown_allday: false }],
  ])(
    '%s at %s is one line, which the page reads back and Reset takes out',
    async (name, value, year) => {
      const editor = await yearPage(card());
      const before = valueOf(editor, field(name));
      await changeField(editor, field(name), value);
      expect(lastConfig(editor)).toEqual(card({ year }));

      const again = await yearPage(card({ year }));
      expect(lastConfig(again)).toBeUndefined();
      expect(valueOf(again, field(name))).toBe(value);
      await press(again, `[data-focus="reset:${field(name)}"]`);
      expect(lastConfig(again)).toEqual(card());
      // What the page showed without the line is written nowhere.
      const back = await yearPage(card({ year }));
      await changeField(back, field(name), before);
      expect(lastConfig(back)).toEqual(card());
    },
  );

  it('leaves what no setting has: a mode’s own line, full size’s and an unknown one', async () => {
    const year = {
      mode: 'dates',
      dates: { show_countdown: false },
      planner: { max_rows: 3 },
      month_columns: { months: 2 },
      glitter: 1,
    };
    const overlay = { view: 'year', year: { mode: 'planner', start_month: 4 } };
    const editor = await yearPage(card({ view: 'year', year, overlay }));
    await changeField(editor, field('start_month'), 'january');
    expect(lastConfig(editor)).toEqual(
      card({ view: 'year', year: { ...year, start_month: 'january' }, overlay }),
    );
    await changeField(editor, field('months'), 'auto');
    expect(lastConfig(editor)!.year).toEqual({
      ...{ mode: 'dates', dates: { show_countdown: false }, planner: { max_rows: 3 } },
      ...{ glitter: 1, start_month: 'january' },
    });
  });

  it('is a line of Stored Settings, whose Reset takes out that one alone', async () => {
    const year: Raw = {
      mode: 'dates',
      modes: ['dates', 'month_columns'],
      start_month: 1,
      max_rows: 0,
      sources: ['anna'],
      show_countdown: false,
      month_columns: { months: 3 },
    };
    const config = card({ view: 'year', views: ['agenda', 'year'], year });
    for (const path of [...Object.keys(year).filter((key) => key !== 'month_columns'), 'months']) {
      const editor = await mountEditor(config);
      await press(editor, '[data-focus="more:audit"]');
      const line = path === 'months' ? 'year.month_columns.months' : `year.${path}`;
      const row = `[data-audit="${CSS.escape(line)}"]`;
      expect(text($(editor, row)), line).not.toContain('From YAML');
      await press(editor, `[data-focus="${CSS.escape(`more:audit:${line}`)}"]`);
      const strip = [...editor.shadowRoot!.querySelectorAll<HTMLElement>(`${row} .strip button`)];
      strip.find((button) => /^Reset/.test(text(button)))!.click();
      await editor.updateComplete;
      const gone = path === 'months' ? 'month_columns' : path;
      const left = Object.fromEntries(Object.entries(year).filter(([key]) => key !== gone));
      expect(lastConfig(editor), line).toEqual({ ...config, year: left });
    }
  });

  it('shows the countdowns as the card has them where Year says nothing', async () => {
    const editor = await yearPage(card({ show_countdown: true }));
    expect(valueOf(editor, field('countdown'))).toBe(true);
    await changeField(editor, field('countdown'), false);
    expect(lastConfig(editor)).toEqual(
      card({ show_countdown: true, year: { show_countdown: false } }),
    );
  });

  it('offers the mode a year opens in whatever else is unchecked', async () => {
    const editor = await yearPage(card({ year: { mode: 'dates' } }));
    await changeField(editor, field('modes'), ['dates', 'planner']);
    expect(lastConfig(editor)!.year).toEqual({ mode: 'dates', modes: ['planner', 'dates'] });
    const start = $(editor, `[data-field="${field('modes')}"] input[value="dates"]`)!;
    expect(start.getAttribute('aria-disabled')).toBe('true');
  });

  it('is found by the words people use, and opens its page', async () => {
    const editor = await mountEditor(card());
    await searchFor(editor, 'school year');
    const row = resultRows(editor).find(({ id }) => id === field('start_month'))!;
    expect(row).toBeDefined();
    await press(editor, `[data-focus="${CSS.escape(row.key)}"]`);
    expect(text($(editor, '.page-title'))).toBe('Year');
  });
});

describe('Calendars in Year', () => {
  const entries = sourceEntries([
    { entity: 'calendar.anna', _ownerId: 'anna' },
    { entity: 'calendar.work', _ownerId: 'anna' },
    { entity: 'calendar.ben', _ownerId: 'ben' },
    'calendar.ben',
  ]);

  it('reads a profile as all of its calendars, and no list as every one', () => {
    const all = ['calendar.anna', 'calendar.work', 'calendar.ben'];
    expect(yearCalendars(entries, undefined)).toEqual(all);
    expect(yearCalendars(entries, [])).toEqual(all);
    expect(yearCalendars(entries, ['anna'])).toEqual(['calendar.anna', 'calendar.work']);
    expect(yearCalendars(entries, ['calendar.ben'])).toEqual(['calendar.ben']);
  });

  it('writes the calendars checked, and a profile’s name only while all of its are', () => {
    expect(sourcesAfter(entries, undefined, 'calendar.work')).toEqual([
      'calendar.anna',
      'calendar.ben',
    ]);
    expect(sourcesAfter(entries, ['anna', 'calendar.ben'], 'calendar.work')).toEqual([
      'calendar.ben',
      'calendar.anna',
    ]);
    expect(sourcesAfter(entries, ['ben', 'calendar.anna'], 'calendar.anna')).toEqual(['ben']);
    // A calendar in two profiles, of which the list names one: the other's events stay out.
    const split = [
      { entity: 'calendar.anna', owner: 'anna' },
      { entity: 'calendar.anna', owner: 'ben' },
      { entity: 'calendar.work', owner: 'work' },
    ];
    expect(sourcesAfter(split, ['anna'], 'calendar.work')).toEqual(['anna', 'calendar.work']);
    expect(showsEverything(split, ['anna', 'calendar.work'])).toBe(false);
    expect(sourcesAfter(split, ['calendar.anna'], 'calendar.work')).toBeUndefined();
    // Every calendar is what no list says, but for a name only the author knows.
    expect(sourcesAfter(entries, ['anna'], 'calendar.ben')).toBeUndefined();
    expect(sourcesAfter(entries, ['anna', 'calendar.gone'], 'calendar.ben')).toEqual([
      'anna',
      'calendar.gone',
      'calendar.ben',
    ]);
  });

  it('is a checkbox per calendar, the last one checked staying', async () => {
    const editor = await yearPage(card());
    const boxes = () =>
      [
        ...editor.shadowRoot!.querySelectorAll<HTMLInputElement>(
          `[data-field="${field('sources')}"] input`,
        ),
      ].map((box) => [box.value, box.checked, box.getAttribute('aria-disabled')]);
    expect(boxes()).toEqual([
      ['calendar.anna', true, null],
      ['calendar.work', true, null],
      ['calendar.ben', true, null],
    ]);
    await press(editor, `[data-field="${field('sources')}"] input[value="calendar.work"]`);
    expect(lastConfig(editor)!.year).toEqual({ sources: ['calendar.anna', 'calendar.ben'] });
    await press(editor, `[data-field="${field('sources')}"] input[value="calendar.ben"]`);
    expect(boxes()[0]).toEqual(['calendar.anna', true, 'true']);
    const before = lastConfig(editor);
    await press(editor, `[data-field="${field('sources')}"] input[value="calendar.anna"]`);
    expect(lastConfig(editor)).toEqual(before);
  });
});

it('offers Shade Its Days on a calendar of a card that shows Year alone', async () => {
  const editor = await mountEditor(card({ view: 'year', views: ['year'] }));
  await searchFor(editor, 'Shade Its Days');
  expect(resultRows(editor).some(({ id }) => id === 'calendar:day_tint')).toBe(true);
});

describe('what the page says beside a setting', () => {
  const dates = {
    mode: 'dates',
    dates: { show_countdown: false, sources: ['ben'], start_month: 9 },
  };

  it('names the mode that has a value of its own, and leads to its line', async () => {
    const editor = await yearPage(card({ year: dates }));
    const links = () =>
      [...editor.shadowRoot!.querySelectorAll('.mode-own button')].map((each) => text(each));
    expect(links()).toEqual(['Dates: ben', 'Dates: September', 'Dates: Off']);
    await press(editor, '[data-focus="mode-own:year.dates.start_month"]');
    expect(text($(editor, '.page-title'))).toBe('Stored Settings');
    expect(text($(editor, '[data-audit="year.dates.start_month"]'))).toContain('9');
    expect(lastConfig(editor)).toBeUndefined();
  });

  it('says nothing of a mode viewers cannot pick, or of a line it does not read', async () => {
    const editor = await yearPage(
      card({ year: { ...dates, mode: 'planner', modes: ['planner'], dates: { max_rows: 3 } } }),
    );
    expect($(editor, '.mode-own')).toBeNull();
    expect($(await yearPage(card({ year: { dates: { max_rows: 3 } } })), '.mode-own')).toBeNull();
  });

  it('names Dates’ lines where only the Planner is offered: a narrow card draws Dates for it', async () => {
    const editor = await yearPage(
      card({ year: { modes: ['planner'], dates: { start_month: 9, show_countdown: false } } }),
    );
    const links = [...editor.shadowRoot!.querySelectorAll('.mode-own button')].map(text);
    expect(links).toEqual(['Dates: September', 'Dates: Off']);
    const without = await yearPage(
      card({ year: { modes: ['month_columns'], dates: { start_month: 9 } } }),
    );
    expect($(without, '.mode-own')).toBeNull();
  });

  it('counts what a narrow card opens in as reached, whatever the list offers', async () => {
    const months = '[data-field="card:year.months"]';
    const narrow = (mode: string, rest: Raw = {}) =>
      yearPage(
        card({ narrow: { view: 'year', mode }, year: { modes: ['month_columns'], ...rest } }),
      );
    const own = async (mode: string) =>
      [
        ...(await narrow(mode, { dates: { start_month: 9 } })).shadowRoot!.querySelectorAll(
          '.mode-own button',
        ),
      ].map(text);
    expect(await own('planner')).toEqual(['Dates: September']);
    expect(await own('dates')).toEqual(['Dates: September']);
    expect(await own('month_columns')).toEqual([]);
    const only = (mode: string) =>
      yearPage(card({ narrow: { view: 'year', mode }, year: { modes: ['planner'] } }));
    expect($(await only('month_columns'), `.setting-gated${months}`)).toBeNull();
    expect($(await only('month_columns'), months)).not.toBeNull();
    expect($(await only('dates'), `.setting-gated${months}`)).not.toBeNull();
  });

  it('names the modes that read a setting not all of them do', async () => {
    const editor = await yearPage(card());
    const facts = [...editor.shadowRoot!.querySelectorAll('.fact-layout')].map((each) =>
      text(each),
    );
    expect(facts).toEqual([
      'Planner',
      'Only in Month Columns. Year opens in Planner.',
      'Planner · Month Columns',
    ]);
  });

  it('writes whether the Planner scrolls under it, and shows it while viewers can pick the Planner', async () => {
    const SCROLL = field('scroll');
    const editor = await yearPage(card());
    await changeField(editor, SCROLL, 'off');
    expect(lastConfig(editor)).toEqual(card({ year: { planner: { scroll: 'off' } } }));
    await changeField(editor, SCROLL, 'auto');
    expect(lastConfig(editor)).toEqual(card());
    // A stored `on` is what nothing says, and stays as written.
    const on = await yearPage(card({ year: { planner: { scroll: 'on' } } }));
    expect(valueOf(on, SCROLL)).toBe('auto');
    const dates = await yearPage(card({ year: { mode: 'dates', modes: ['dates'] } }));
    expect(text($(dates, `.setting-gated[data-field="${SCROLL}"]`))).toBe(
      'Scroll Through Months Appears once viewers can pick Planner.',
    );
  });

  it('offers Months Side by Side while viewers can pick Month Columns', async () => {
    const editor = await yearPage(card({ year: { mode: 'dates', modes: ['dates'] } }));
    expect(text($(editor, '.setting-gated[data-field="card:year.months"]'))).toBe(
      'Months Side by Side Appears once viewers can pick Month Columns.',
    );
    // A count stored all the same is there to take out.
    const stored = await yearPage(
      card({ year: { mode: 'dates', modes: ['dates'], month_columns: { months: 7 } } }),
    );
    await press(stored, '[data-focus="reset:card:year.months"]');
    expect(lastConfig(stored)).toEqual(card({ year: { mode: 'dates', modes: ['dates'] } }));
  });
});

describe('Year on Stored Settings', () => {
  const row = async (config: Raw, line: string) => {
    const editor = await mountEditor(config);
    await goOverview(editor);
    await press(editor, '[data-focus="more:audit"]');
    return text($(editor, `[data-audit="${line}"]`));
  };
  it('names the start, and a mode the menu leaves out', async () => {
    expect(await row(card({ view: 'year' }), 'view')).toContain('Year');
    const said = await row(card({ year: { mode: 'dates', modes: ['planner'] } }), 'year.mode');
    expect(said).toContain('Dates');
    expect(said).not.toContain('Same as the Default');
  });
});

describe('a calendar’s countdown, which Year’s Dates draws', () => {
  it('is offered on a card with Month and Year alone, and says so beside Agenda', async () => {
    const open = async (views: string[]) => {
      const editor = await mountEditor(
        card({ view: views[0], views, toolbar: { show: true, view_switcher: true } }),
      );
      await goOverview(editor);
      await goEntry(editor, (editor as unknown as { _entryKeys: number[] })._entryKeys[0]);
      return editor;
    };
    const both = await open(['month', 'year']);
    expect(text($(both, '.page'))).toContain('Event Countdowns');
    const three = await open(['agenda', 'month', 'year']);
    expect(text($(three, '.page'))).toContain('Only in Agenda and Year');
  });
});
