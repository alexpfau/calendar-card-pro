/**
 * Search finds a setting by the words people use for it (backlog item 316).
 *
 * The editor's search matches what a setting shows, its YAML key and its dropdown's options, so a
 * user's own word for it found nothing: "12h" (forum, "For family acceptance I need to have
 * 12H"), "hide past events" (forum, "I cannot find hide past events"), and the words of issue
 * titles such as "Sort events newest first" and "Exclude post based on words". A setting now
 * carries an `.aliases` string of such words, searched like its label and translated where a
 * language's words differ.
 *
 * The full search (backlog item 307) adds the same kind of words where users' own missed: "week
 * numbers" (forum, "how to add the week numbers in the week view") with German's "Wochennummern",
 * "all-day events" (forum, "show all-day events in a different accent color than the timed
 * events") with German's "Ganztagsereignisse", and "full width" (forum, "expand this card to take
 * full width of the section"), which is a job of Home Assistant's Layout tab. A page carries the
 * titles of the panels whose settings it took, on its title key: Layout and Separators on Size &
 * Spacing, Actions & Refresh on Taps & Refresh.
 *
 * Three things are pinned. The families by value against `strings.ts`, so an alias string that
 * appears or disappears fails here. Each family's words finding its setting, page or tab as a
 * jump-list row, on the card or on a calendar. And each language searching its own words where it
 * has them and the English ones where it has none.
 */
import { describe, expect, it } from 'vitest';

import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { parseFieldId } from '../src/rendering/editor/field-index';
import { search } from '../src/rendering/editor/search';
import { EDITOR_STRINGS } from '../src/rendering/editor/strings';
import { EDITOR_LANGUAGE_STRINGS } from '../src/rendering/editor/translations';

interface Family {
  /** The setting, as its form names it; a page's id; a Home Assistant tab. */
  field: string;
  /** Where it is set: on the card, or in one calendar's form; or a page, a tab, or a block of the
   * overview's own. */
  scope: 'card' | 'calendar' | 'page' | 'ha-tab' | 'overview' | 'todo-list' | 'profile';
  /** Users' words for it, none of which its label, helper or key contains. */
  queries: ReadonlyArray<string>;
  /** Searched on a card with to-do lists, its toolbar shown, which alone builds the setting. */
  todos?: true;
}

/** Every alias string, by key, with the setting it must find. */
const FAMILIES: Readonly<Record<string, Family>> = {
  'toolbar.size.aliases': {
    field: 'size',
    scope: 'card',
    queries: ['bigger buttons', 'larger buttons'],
  },
  'entity.text_scale.aliases': {
    field: 'text_scale',
    scope: 'calendar',
    queries: ['text size', 'bigger text'],
  },
  // Who Sees It is a profile's (backlog item 821, DESIGN A28): its words find the profile's own
  // setting.
  'profiles.who_sees_it.aliases': {
    field: 'visibility',
    scope: 'profile',
    queries: ['conditions', 'specific users', 'visitors'],
  },
  // School breaks and holidays are what it is for, and its label names neither.
  'entity.day_tint.aliases': {
    field: 'day_tint',
    scope: 'calendar',
    queries: ['school holidays', 'day tint', 'highlight days'],
  },
  // The words for what the switch does, which its label, one adjective, leaves out.
  'entity.private.aliases': {
    field: 'private',
    scope: 'calendar',
    queries: ['privacy', 'hide titles', 'confidential', 'busy'],
  },
  'entity.blocklist.aliases': { field: 'blocklist', scope: 'calendar', queries: ['exclude'] },
  'entity.allowlist.aliases': { field: 'allowlist', scope: 'calendar', queries: ['include only'] },
  'entity.filter_match.aliases': {
    field: 'filter_match',
    scope: 'calendar',
    queries: ['whole word', 'starts with'],
  },
  'entity.year_pattern.aliases': {
    field: 'year_pattern',
    scope: 'calendar',
    queries: ['birthday', 'birth year'],
  },
  'days_to_show.aliases': {
    field: 'days_to_show',
    scope: 'card',
    queries: ['future weeks', 'weeks ahead'],
  },
  'scroll.aliases': {
    field: 'scroll',
    scope: 'card',
    queries: ['scroll through dates', 'fill the card', 'only today', 'list in columns'],
  },
  'month.scroll.aliases': {
    field: 'scroll',
    scope: 'card',
    queries: ['endless'],
  },
  'start_date_mode.aliases': { field: 'start_date_mode', scope: 'card', queries: ['tomorrow'] },
  // The words of the request for Month's coming weeks (#239): "the next weeks", "4 weeks".
  'list.start.aliases': {
    field: 'start',
    scope: 'card',
    queries: ['day cards', 'snippet', 'side by side'],
  },
  'list.modes.aliases': { field: 'modes', scope: 'card', queries: ['mode menu', 'allowed modes'] },
  'list.lines.aliases': { field: 'lines', scope: 'card', queries: ['snippet', 'summary lines'] },
  'month.start.aliases': {
    field: 'start',
    scope: 'card',
    queries: ['next weeks', 'rolling', 'four weeks', 'first week', 'mini month'],
  },
  'month.modes.aliases': { field: 'modes', scope: 'card', queries: ['mode menu', 'allowed modes'] },
  'time_grid.start.aliases': {
    field: 'start',
    scope: 'card',
    queries: ['one day', 'day view', 'week view'],
  },
  'time_grid.scroll.aliases': {
    field: 'scroll',
    scope: 'card',
    queries: ['whole day', 'midnight', 'early events'],
  },
  'time_grid.modes.aliases': {
    field: 'modes',
    scope: 'card',
    queries: ['mode menu', 'allowed modes'],
  },
  'time_grid.lanes_switch.aliases': {
    field: 'lanes_switch',
    scope: 'card',
    queries: ['lock lanes', 'toggle lanes'],
  },
  'now_next.aliases': {
    field: 'now_next',
    scope: 'card',
    queries: ['happening now', 'upcoming', 'at a glance'],
  },
  // What people with a shared screen look for, who don't know the setting's own name.
  'idle_return.minutes.aliases': {
    field: 'minutes',
    scope: 'card',
    queries: [
      'kiosk',
      'inactivity',
      'wall tablet',
      'timeout',
      'minutes',
      'five minutes',
      'visitors',
    ],
  },
  // The names the choice's two options had before When Too Narrow stood over them.
  'narrow_fit.aliases': {
    field: 'narrow_fit',
    scope: 'card',
    queries: ['fewest day columns', 'column density'],
  },
  'next_day_mode.aliases': {
    field: 'next_day_mode',
    scope: 'card',
    queries: ['rollover', 'roll over', 'day over'],
  },
  'event_order.aliases': { field: 'event_order', scope: 'card', queries: ['newest first', 'sort'] },
  'compact_events_to_show.aliases': {
    field: 'compact_events_to_show',
    scope: 'card',
    queries: ['max events', 'limit events'],
  },
  'show_past_events.aliases': { field: 'show_past_events', scope: 'card', queries: ['hide past'] },
  'first_day_of_week.aliases': {
    field: 'first_day_of_week',
    scope: 'card',
    queries: ['week start'],
  },
  'time_format.aliases': { field: 'time_format', scope: 'card', queries: ['12h', 'AM/PM'] },
  // The issue's own words for it (#155), and the calendars its label does not name.
  'secondary_calendar_mode.aliases': {
    field: 'secondary_calendar_mode',
    scope: 'card',
    queries: ['alternate calendar', 'Jewish', 'Islamic', 'lunar'],
  },
  'event_type.aliases': { field: 'event_type', scope: 'card', queries: ['all-day events'] },
  'lanes.aliases': { field: 'lanes', scope: 'card', queries: ['column per person', 'swimlanes'] },
  'column.arrange.aliases': {
    field: 'arrange',
    scope: 'card',
    queries: ['second row', 'whole week'],
  },
  'list.column_width.aliases': {
    field: 'column_width',
    scope: 'card',
    queries: ['two columns', 'list in columns'],
  },
  'minute_step.aliases': {
    field: 'minute_step',
    scope: 'card',
    queries: ['time step'],
  },
  'event_tap_action.aliases': {
    field: 'event_tap_action',
    scope: 'card',
    queries: ['open event', 'tapping'],
  },
  'week_number_mode.aliases': {
    field: 'week_number_mode',
    scope: 'card',
    queries: ['week numbers'],
  },
  'week_separator_label.aliases': {
    field: 'week_separator_label',
    scope: 'card',
    queries: ['week range', 'week heading', 'week header', 'week start'],
  },
  'search.ha_tab.layout.aliases': { field: 'layout', scope: 'ha-tab', queries: ['full width'] },
  'page.size_spacing.aliases': {
    field: 'size_spacing',
    scope: 'page',
    queries: ['Layout', 'Separators', 'separator'],
  },
  'page.opening.aliases': {
    field: 'opening',
    scope: 'page',
    queries: ['time range', 'modes', 'lanes', 'weeks', 'scrolling'],
  },
  'page.which_events.aliases': { field: 'which_events', scope: 'page', queries: ['content'] },
  'panel.events.aliases': {
    field: 'events',
    scope: 'page',
    queries: ['Events'],
  },
  // Days' name until the Grid's shading joined it.
  'panel.day_header.aliases': {
    field: 'day_header',
    scope: 'page',
    queries: ['Day Header'],
  },
  'page.taps_refresh.aliases': {
    field: 'taps_refresh',
    scope: 'page',
    queries: ['Actions & Refresh'],
  },
  // The YAML's own word for what the editor calls Full Size, the name of the toolbar chip and the
  // action that open it, and what people call it elsewhere.
  'overlay.size.aliases': {
    field: 'size',
    scope: 'card',
    queries: ['full screen', 'kiosk'],
  },
  'page.full_size.aliases': {
    field: 'full_size',
    scope: 'page',
    queries: ['overlay', 'Open Full Size', 'fullscreen', 'expand'],
  },
  // What people call a narrow card, and what its width is called elsewhere.
  'page.start.aliases': {
    field: 'start',
    scope: 'page',
    queries: ['phone', 'mobile', 'small screen'],
  },
  'page.year.aliases': {
    field: 'year',
    scope: 'page',
    queries: ['annual', 'twelve months', 'wall planner'],
  },
  'year.sources.aliases': { field: 'sources', scope: 'card', queries: ['birthdays', 'trips'] },
  'year.start.aliases': { field: 'start', scope: 'card', queries: ['list of dates'] },
  'year.modes.aliases': { field: 'modes', scope: 'card', queries: ['mode menu', 'allowed modes'] },
  'year.scrolling.aliases': {
    field: 'scrolling',
    scope: 'card',
    queries: ['endless', 'whole year'],
  },
  'year.months.aliases': { field: 'months', scope: 'card', queries: ['how many months'] },
  'year.start_month.aliases': {
    field: 'start_month',
    scope: 'card',
    queries: ['school year', 'fiscal year'],
  },
  'narrow.view.aliases': { field: 'view', scope: 'card', queries: ['phone layout'] },
  'narrow.below.aliases': { field: 'below', scope: 'card', queries: ['breakpoint'] },
  // Starting Layout's name before v6.
  'view.aliases': { field: 'starting_layout', scope: 'card', queries: ['card displays'] },
  // The control's own name, which the label of the setting that qualifies it inflects. English
  // finds it through the key as well, which holds the same words; Swedish, Norwegian, Italian,
  // Polish, Lithuanian and Latvian need words of their own (`aliases in each editor language`).
  'toolbar.view_switcher.aliases': {
    field: 'view_switcher',
    scope: 'card',
    queries: ['view switcher', 'switch views'],
  },
  'toolbar.view_switcher_layouts.aliases': {
    field: 'view_switcher_layouts',
    scope: 'card',
    queries: ['layout switcher'],
  },
  // On a card with to-do lists alone, whose fields only such a card builds (spec §18.8).
  'page.todos.aliases': {
    field: 'todos',
    scope: 'page',
    queries: ['reminders', 'checklist', 'errands'],
    todos: true,
  },
  'todos.sidebar.aliases': {
    field: 'sidebar',
    scope: 'card',
    queries: ['side panel', 'glance'],
    todos: true,
  },
  'todos.sidebar_mode.aliases': {
    field: 'sidebar_mode',
    scope: 'card',
    queries: ['starting mode'],
    todos: true,
  },
  'todos.sidebar_list_switcher.aliases': {
    field: 'sidebar_list_switcher',
    scope: 'card',
    queries: ['one list', 'avatars', 'swipe'],
    todos: true,
  },
  'todos.sidebar_min_rows.aliases': {
    field: 'sidebar_min_rows',
    scope: 'card',
    queries: ['items per list', 'how many'],
    todos: true,
  },
  'todos.all_min_rows.aliases': {
    field: 'all_min_rows',
    scope: 'card',
    queries: ['max items', 'limit'],
    todos: true,
  },
  'todos.view_in.aliases': {
    field: 'view_in',
    scope: 'card',
    queries: ['small card', 'compact card'],
    todos: true,
  },
  'todos.sidebar_density.aliases': {
    field: 'sidebar_density',
    scope: 'card',
    queries: ['zoom', 'dense'],
    todos: true,
  },
  'todos.sidebar_row_height.aliases': {
    field: 'sidebar_row_height',
    scope: 'card',
    queries: ['tap target', 'touch target'],
    todos: true,
  },
  'todos.show_completed.aliases': {
    field: 'show_completed',
    scope: 'card',
    queries: ['finished', 'checked'],
    todos: true,
  },
  'time_grid.start_time.aliases': {
    field: 'start_time',
    scope: 'card',
    queries: ['start hour', 'opening hours'],
  },
  'time_grid.end_time.aliases': {
    field: 'end_time',
    scope: 'card',
    queries: ['end hour', 'opening hours'],
  },
  'profiles.lane.aliases': { field: 'lane', scope: 'profile', queries: ['column for a person'] },
  'todo_list.show_in_calendar.aliases': {
    field: 'show_in_calendar',
    scope: 'calendar',
    queries: ['to-dos under', 'to-dos under the calendar'],
    todos: true,
  },
  'todos.show_notes.aliases': {
    field: 'show_notes',
    scope: 'card',
    queries: ['description', 'details'],
    todos: true,
  },
  'todos.allow_edit.aliases': {
    field: 'allow_edit',
    scope: 'card',
    queries: ['kiosk', 'read only'],
    todos: true,
  },
  'todos.allow_delete.aliases': {
    field: 'allow_delete',
    scope: 'card',
    queries: ['wall tablet', 'lock'],
    todos: true,
  },
  // A list's page, by the words people call a list: found under its name.
  'todo_list.page.aliases': {
    field: 'todo.chores',
    scope: 'todo-list',
    queries: ['shopping list', 'groceries'],
    todos: true,
  },
  'toolbar.todos.aliases': {
    field: 'todos',
    scope: 'card',
    queries: ['dock'],
    todos: true,
  },
};

/** A card with a calendar and a to-do list, its toolbar shown: what a to-do family is searched on. */
const TODO_CARD = {
  entities: ['calendar.anna'],
  todo_lists: ['todo.chores'],
  toolbar: { show: true },
};

/**
 * The settings a search lists on the card, in the List workspace, and on its one calendar, and
 * the pages and Home Assistant's tabs it lists.
 */
function rows(language: string, query: string, todos = false): Record<Family['scope'], string[]> {
  const config = {
    ...Config.DEFAULT_CONFIG,
    ...(todos ? TODO_CARD : { entities: ['calendar.anna'] }),
  } as Types.Config;
  const found = {
    card: [],
    calendar: [],
    page: [],
    'ha-tab': [],
    overview: [],
    'todo-list': [],
    profile: [],
  } as Record<Family['scope'], string[]>;
  for (const { entry } of search(searchIndex(config, { workspace: 'list', language }), query)) {
    const { target } = entry;
    if (target.kind === 'page') found.page.push(target.page);
    else if (target.kind === 'ha-tab') found['ha-tab'].push(target.tab);
    else if (target.kind === 'overview') found.overview.push(target.block);
    else if (target.kind === 'todo-list') found['todo-list'].push(entry.label);
    else if (target.kind === 'split' || target.kind === 'rules') continue;
    else if (target.kind === 'profile') {
      // A profile's own setting, by the key its row writes; its page's row, by its name.
      if (target.focus !== undefined) found.profile.push(entry.yamlPath.split('.').pop()!);
    } else {
      found[target.kind === 'field' ? 'card' : 'calendar'].push(parseFieldId(target.id).name);
    }
  }
  return found;
}

/** What a search lists on the calendar. */
function calendarHits(language: string, query: string): string[] {
  return rows(language, query).calendar;
}

function hits(language: string, query: string, scope: Family['scope'], todos = false): string[] {
  return rows(language, query, todos)[scope];
}

describe('the alias families', () => {
  it('are pinned by value against the strings', () => {
    const defined = Object.keys(EDITOR_STRINGS)
      .filter((key) => key.endsWith('.aliases'))
      .sort();
    expect(defined).toEqual(Object.keys(FAMILIES).sort());
  });

  describe.each(Object.entries(FAMILIES))('%s', (_key, family) => {
    it.each(family.queries)('finds the setting by "%s"', (query) => {
      expect(hits('en', query, family.scope, family.todos)).toContain(family.field);
      // A card without lists finds none of the to-do settings by them (spec §21).
      if (family.todos) expect(hits('en', query, family.scope)).not.toContain(family.field);
    });
  });

  it('lend a calendar’s own limit the card’s words, which it has none of its own for', () => {
    expect(EDITOR_STRINGS['entity.compact_events_to_show.aliases']).toBeUndefined();
    expect(calendarHits('en', 'max events')).toContain('compact_events_to_show');
  });

  it('forgive a typo or two where nothing matches as typed', () => {
    expect(hits('en', 'fomt size', 'card')).toContain('event_font_size');
    expect(hits('en', 'seperators', 'card')).toContain('day_separator_width');
    expect(hits('en', 'bacground', 'card').length).toBeGreaterThan(0);
    // Bounded: two typos in a short word find nothing.
    expect(Object.values(rows('en', 'fpmt sixe')).flat()).toEqual([]);
  });

  it('control: a word no alias holds still finds nothing', () => {
    expect(Object.values(rows('en', 'zebra')).flat()).toEqual([]);
  });

  it('control: the retired titles find nothing without the words on the pages', () => {
    // Removing a page's words takes its old title with it: "Actions & Refresh" then finds no
    // page, so the row above is the words working, not the title matching anyway.
    const words = EDITOR_STRINGS['page.taps_refresh.aliases'];
    try {
      delete (EDITOR_STRINGS as Record<string, string>)['page.taps_refresh.aliases'];
      expect(hits('en', 'Actions & Refresh', 'page')).toEqual([]);
    } finally {
      (EDITOR_STRINGS as Record<string, string>)['page.taps_refresh.aliases'] = words;
    }
  });
});

describe('aliases in each editor language', () => {
  const LANGUAGES = Object.keys(EDITOR_LANGUAGE_STRINGS).filter((code) => code !== 'en-gb');

  /** The first word in an alias list. */
  const firstWord = (aliases: string): string => aliases.split(',')[0].trim();

  it('are written where a language’s words differ', () => {
    const translated = LANGUAGES.flatMap((code) =>
      Object.keys(FAMILIES).filter((key) => EDITOR_LANGUAGE_STRINGS[code][key] !== undefined),
    );
    // The denominator: translated aliases exist, so the next test can tell the two apart.
    expect(translated.length).toBeGreaterThan(0);
  });

  it('find Layouts in Switcher by the Layout Switcher’s own name where the label does not', () => {
    // Swedish names the control "Layoutväljare" and the setting "Layouter i väljaren". The card's own
    // is found through its page and heading as well, the full-size card's by the Swedish words alone.
    // English, German and a few others find it through the label or the key, so carry no words of
    // their own.
    const strings = EDITOR_LANGUAGE_STRINGS.sv as Record<string, string>;
    const key = 'toolbar.view_switcher_layouts.aliases';
    const words = strings[key];
    const found = () =>
      [...hits('sv', 'Layoutväljare', 'card')].filter((each) => each === 'view_switcher_layouts');
    try {
      delete strings[key];
      expect(found()).toHaveLength(1);
    } finally {
      strings[key] = words;
    }
    expect(found()).toHaveLength(2);
  });

  it('find what German users call the settings where the labels say otherwise', () => {
    // The words ia-final §6 names, which the German labels ("Nummerierung", "Nur ganztägige
    // Termine") do not hold: without their German aliases each finds nothing.
    expect(hits('de', 'Wochennummern', 'card')).toContain('week_number_mode');
    expect(hits('de', 'Ganztagsereignisse', 'card')).toContain('event_type');
    expect(hits('de', 'Ganztagsereignisse', 'calendar')).toContain('event_type');
    expect(hits('en', 'Wochennummern', 'card')).toEqual([]);
  });

  it('put a setting an alias names exactly ahead of the settings whose labels start with it', () => {
    // Wochennummern-Schriftgröße and the week number colors start with the word; the alias
    // names Numbering itself.
    expect(hits('de', 'Wochennummern', 'card')[0]).toBe('week_number_mode');
    expect(hits('de', 'kw', 'card')[0]).toBe('week_number_mode');
  });

  // A share of the families each: one language's search over all of them came near a test's limit.
  const SHARES = 4;
  it.each(
    LANGUAGES.flatMap((code) =>
      Array.from({ length: SHARES }, (_, share) => [code, share + 1] as const),
    ),
  )(
    '%s searches its own words, and the English ones where it has none (%i of 4)',
    (code, share) => {
      const families = Object.entries(FAMILIES).filter((_, at) => at % SHARES === share - 1);
      expect(families.length).toBeGreaterThan(0);
      for (const [key, family] of families) {
        const own = EDITOR_LANGUAGE_STRINGS[code][key];
        const words = own ?? EDITOR_STRINGS[key];
        expect(
          hits(code, firstWord(words), family.scope, family.todos),
          `${code} ${key}`,
        ).toContain(family.field);
      }
    },
  );
});

// Opens In was called First Week until v8, and its choices by the week they started on.
describe('the names Month’s start had before v8', () => {
  it.each(
    Object.entries({
      en: ['first week'],
      de: ['Erste Woche', 'Woche des Startdatums'],
      es: ['Primera semana', 'Semana de la fecha de inicio'],
      et: ['Esimene nädal', 'Alguskuupäeva nädal'],
      eu: ['Lehen astea', 'Hasiera-dataren astea'],
      it: ['Prima settimana', 'Settimana della data di inizio'],
      ja: ['最初の週', '開始日の週'],
      ko: ['첫 주', '시작일이 있는 주'],
      lt: ['Pirmoji savaitė', 'Pradžios datos savaitė'],
      lv: ['Pirmā nedēļa', 'Sākuma datuma nedēļa'],
      nb: ['Første uke', 'Uken med startdatoen'],
      pl: ['Pierwszy tydzień', 'Tydzień daty początkowej'],
      sk: ['Prvý týždeň', 'Týždeň počiatočného dátumu'],
      sv: ['Första veckan', 'Veckan med startdatumet'],
    }),
  )('find Opens In in %s', (language, words) => {
    for (const word of words) expect(hits(language, word, 'card')).toContain('start');
  });
});

// Day Cards was called Columns until v8, by each language's word for it (backlog item 790).
describe('the names layouts had before v8', () => {
  const COLUMNS: Readonly<Record<string, string>> = {
    en: 'Columns',
    de: 'Spalten',
    es: 'Columnas',
    et: 'Veerud',
    eu: 'Zutabeak',
    it: 'Colonne',
    ja: '列',
    ko: '열',
    lt: 'Stulpeliai',
    lv: 'Kolonnas',
    nb: 'Kolonner',
    pl: 'Kolumny',
    sk: 'Stĺpce',
    sv: 'Kolumner',
  };

  it('are known for every language the editor is translated into', () => {
    const translated = Object.keys(EDITOR_LANGUAGE_STRINGS).filter((code) => code !== 'en-gb');
    expect(Object.keys(COLUMNS).sort()).toEqual(['en', ...translated].sort());
  });

  it.each(Object.entries(COLUMNS))('find Starting Layout in %s', (language, word) => {
    expect(hits(language, word, 'card')).toContain('starting_layout');
  });
});
