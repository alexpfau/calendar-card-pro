/**
 * Year's page in the editor (backlog items 777, 764): a start like any other layout's, one page of
 * settings for all of Year or for one of its modes, and every line of `year:` it has no setting for as
 * it was written.
 */
import { afterEach, describe, expect, it } from 'vitest';

import {
  type EditorElement,
  changeField,
  factsOf,
  goEntry,
  goOverview,
  goPage,
  lastConfig,
  lineOf,
  mountEditor,
  openPageOf,
  resultRows,
  savedAs,
  searchFor,
  unfoldAll,
  valueOf,
} from './helpers/editor-host';
import { openingMode } from '../src/config/v8/modes';
import { yearOptions } from '../src/config/v8/runtime';
import type { Mode } from '../src/config/v8/types';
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
const bar = (editor: EditorElement) =>
  [...editor.shadowRoot!.querySelectorAll('.mode-choice')].map(
    (choice) => text(choice) + (choice.getAttribute('aria-pressed') === 'true' ? ' *' : ''),
  );
const ofMode = async (config: Raw, mode: string): Promise<EditorElement> => {
  const editor = await yearPage(config);
  await press(editor, `[data-focus="mode:${mode}"]`);
  await unfoldAll(editor);
  return editor;
};
/** The settings a page draws, by their names in the working form. */
const drawnOn = (editor: EditorElement) => [
  ...new Set(
    [...editor.shadowRoot!.querySelectorAll('[data-setting^="card:year."]')].map((each) =>
      each.getAttribute('data-setting')!.slice('card:year.'.length),
    ),
  ),
];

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

  it('names the mode that has a value of its own, and leads to the setting there', async () => {
    const editor = await yearPage(card({ year: dates }));
    const links = () =>
      [...editor.shadowRoot!.querySelectorAll('.mode-own button')].map((each) => text(each));
    expect(links()).toEqual(['Dates: calendar.ben', 'Dates: September']);
    await press(editor, '[data-focus="mode-own:year.dates.start_month"]');
    expect(text($(editor, '.page-title'))).toBe('Year · Dates');
    expect(valueOf(editor, field('start_month'))).toBe('9');
    expect(lastConfig(editor)).toBeUndefined();
    await press(editor, '[data-focus="back-top"]');
    expect(text($(editor, '.page-title'))).toBe('Year');
  });

  it('says nothing of a line its mode does not read', async () => {
    const editor = await yearPage(card({ year: { dates: { max_rows: 3 } } }));
    expect($(editor, '.mode-own')).toBeNull();
    expect(bar(editor)).toEqual(['All of Year *', 'Planner', 'Month Columns', 'Dates']);
  });

  it('has what a narrow card opens in, whatever the list offers', async () => {
    const months = '[data-field="card:year.months"]';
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
    const SCROLL = field('scrolling');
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

  it.each<[string, Raw]>([
    ['the Planner’s', { planner: { scroll: null } }],
    ['Year’s', { scroll: null }],
  ])('shows what %s empty line for it comes to, and leaves it there', async (_name, year) => {
    const editor = await yearPage(card({ scroll: 'off', year }));
    expect(valueOf(editor, field('scrolling'))).toBe('auto');
    await changeField(editor, field('start_month'), 'january');
    expect(lastConfig(editor)).toMatchObject({ scroll: 'off', year });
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

describe('one mode of Year', () => {
  it.each([
    ['planner', ['sources', 'scrolling', 'start_month', 'max_rows']],
    ['month_columns', ['sources', 'months', 'start_month', 'max_rows']],
    ['dates', ['sources', 'start_month', 'countdown', 'countdown_allday']],
  ])('%s has what it reads, whoever can pick it', async (mode, settings) => {
    const other = mode === 'dates' ? 'planner' : 'dates';
    const editor = await ofMode(card({ year: { mode: other, modes: [other] } }), mode);
    expect(drawnOn(editor)).toEqual(settings);
    expect(editor.shadowRoot!.querySelector('.setting-gated')).toBeNull();
  });

  it.each<[string, string, unknown, Raw]>([
    ['planner', 'start_month', 'january', { planner: { start_month: 'january' } }],
    ['planner', 'max_rows', 'all', { planner: { max_rows: 0 } }],
    ['planner', 'scrolling', 'off', { planner: { scroll: 'off' } }],
    ['month_columns', 'max_rows', '6', { month_columns: { max_rows: 6 } }],
    ['month_columns', 'months', '3', { month_columns: { months: 3 } }],
    ['dates', 'start_month', '9', { dates: { start_month: 9 } }],
    // What Dates alone draws is one line, on its page and on the page of all of Year.
    ['dates', 'countdown', true, { show_countdown: true }],
  ])('%s: %s is a line of that mode, which Reset takes out', async (mode, name, value, own) => {
    const year = { sources: ['ben'], start_month: 4, max_rows: 3, glitter: 1 };
    const merged = (over: Raw): Raw => ({ ...year, ...over });
    const editor = await ofMode(card({ year }), mode);
    await changeField(editor, field(name), value);
    expect(lastConfig(editor)).toEqual(card({ year: merged(own) }));
    expect(yearOptions(lastConfig(editor)!, mode as Mode)).toMatchObject(
      yearOptions(card({ year: merged(own) }), mode as Mode),
    );
    expect(valueOf(editor, field(name))).toBe(value);

    const again = await ofMode(card({ year: merged(own) }), mode);
    expect(lastConfig(again)).toBeUndefined();
    await press(again, `[data-focus="reset:${field(name)}"]`);
    expect(lastConfig(again)).toEqual(card({ year }));
  });

  it('shows what it takes from all of Year, says so, and names it on Reset', async () => {
    const editor = await ofMode(card({ year: { start_month: 4 } }), 'dates');
    const line = field('start_month');
    expect([valueOf(editor, line), factsOf(editor, line)]).toEqual(['4', ['From Year']]);
    await changeField(editor, line, '9');
    expect(factsOf(editor, line)[0]).toBe('Set for Dates');
    expect(text(lineOf(editor, line))).toContain('Reset to April, as in Year');
    expect(bar(editor)).toEqual(['All of Year', 'Planner', 'Month Columns', 'Dates (1) *']);
    // The page of all of them goes on editing its own line.
    await press(editor, '[data-focus="mode:all"]');
    expect(valueOf(editor, line)).toBe('4');
    await changeField(editor, line, '5');
    expect(lastConfig(editor)!.year).toEqual({ start_month: 5, dates: { start_month: 9 } });
  });

  it('changes the countdown where it stands, on both pages', async () => {
    const year = { show_countdown: true, dates: { show_countdown: false } };
    const editor = await yearPage(card({ year }));
    expect(valueOf(editor, field('countdown'))).toBe(false);
    await changeField(editor, field('countdown_allday'), false);
    await changeField(editor, field('countdown'), true);
    expect(lastConfig(editor)!.year).toEqual({
      show_countdown: true,
      show_countdown_allday: false,
      dates: { show_countdown: true },
    });
    // The line Dates' own overrules is said on Stored Settings alone.
    await press(editor, '[data-focus="back-top"]');
    await press(editor, '[data-focus="more:audit"]');
    expect(text($(editor, '[data-audit="year.show_countdown"]'))).toContain('Dates Has Its Own');
  });

  it('can show every calendar where Year leaves some out', async () => {
    const editor = await ofMode(card({ year: { sources: ['ben'] } }), 'dates');
    const box = (id: string) => `[data-field="${field('sources')}"] input[value="${id}"]`;
    expect($(editor, box('calendar.anna'))!.matches(':checked')).toBe(false);
    await press(editor, box('calendar.anna'));
    expect(text(lineOf(editor, field('sources')))).toContain('Reset to calendar.ben, as in Year');
    await press(editor, box('calendar.work'));
    expect(lastConfig(editor)!.year).toEqual({ sources: ['ben'], dates: { sources: [] } });
    expect(yearOptions(lastConfig(editor)!, 'dates').sources).toEqual([]);
    expect($(editor, box('calendar.work'))!.matches(':checked')).toBe(true);
    // Where Year leaves none out, no list says the same.
    const every = await ofMode(card({ year: { dates: { sources: ['anna'] } } }), 'dates');
    expect(text(lineOf(every, field('sources')))).toContain('Reset (Every calendar)');
    await press(every, box('calendar.ben'));
    expect(lastConfig(every)).toEqual(card());
  });

  it('is drawn by the preview, and says what a narrow card opens in instead', async () => {
    const editor = await ofMode(card({ view: 'year' }), 'month_columns');
    const wanted = () =>
      (editor as unknown as { _previewedScope(): { config: Raw } | undefined })._previewedScope()
        ?.config;
    expect(openingMode(savedAs(wanted()!), 'year')).toBe('month_columns');
    await press(editor, '[data-focus="mode:planner"]');
    expect(wanted()).toBeUndefined();
    expect(text($(editor, '.page'))).toContain(
      'A narrow card opens in Dates instead, with the settings of Dates, until someone picks Planner.',
    );
  });

  it('stands under the line saying the switcher leaves Year out, and leaves other starts to All', async () => {
    const editor = await ofMode(
      card({ views: ['agenda', 'month'], narrow: { view: 'year', mode: 'dates' } }),
      'planner',
    );
    const other = '[data-focus="xlink:other-start:start"]';
    expect($(editor, other)).toBeNull();
    await press(editor, '[data-focus="mode:all"]');
    expect(text($(editor, other)!.closest('p'))).toContain('Dates');

    const toolbar = { show: true, view_switcher: true };
    const left = await ofMode(card({ toolbar, views: ['agenda', 'month'] }), 'planner');
    const line = $(left, '[data-focus="xlink:offer"]')!;
    const bar = $(left, '.mode-bar')!;
    expect(line.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is found by its value, and Reset This Page takes its lines alone', async () => {
    const year = { start_month: 4, dates: { start_month: 9, sources: ['ben'] } };
    const editor = await mountEditor(card({ year }));
    await searchFor(editor, 'year.dates.start_month');
    const row = resultRows(editor).find(({ key }) => key.endsWith('@dates'))!;
    await press(editor, `[data-focus="${CSS.escape(row.key)}"]`);
    expect(text($(editor, '.page-title'))).toBe('Year · Dates');
    await press(editor, '[data-focus="reset-page"]');
    expect(lastConfig(editor)).toEqual(card({ year: { start_month: 4 } }));
  });
});

describe('Year on Stored Settings', () => {
  it('has a mode’s own line under its name, which changes and opens there', async () => {
    const year = { start_month: 4, dates: { start_month: 9, max_rows: 3 } };
    const editor = await mountEditor(card({ year }));
    await press(editor, '[data-focus="more:audit"]');
    const own = '[data-audit="year.dates.start_month"]';
    expect(text($(editor, own))).toBe('First Month in DatesSeptember');
    // Dates stacks no trips, so nothing in the editor stands for that line.
    const kept = $(editor, '[data-heading="audit:kept"]');
    expect(text(kept)).toContain('year.dates.max_rows');
    expect(text(kept)).not.toContain('start_month');
    await press(editor, '[data-focus="more:audit:year.dates.start_month"]');
    const strip = [...editor.shadowRoot!.querySelectorAll<HTMLElement>(`${own} .strip button`)];
    strip.find((button) => /^Change/.test(text(button)))!.click();
    await editor.updateComplete;
    await changeField(editor, field('start_month'), '2');
    expect(lastConfig(editor)!.year).toEqual({ ...year, dates: { start_month: 2, max_rows: 3 } });
  });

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
