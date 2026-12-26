/**
 * The Example Stories Quick Setup starts from (backlog item 188).
 *
 * Each is the card-wide part of one Example Story in the docs: its YAML without `type`,
 * `config_version` and `entities`, which belong to the card being set up rather than to the
 * story. Each calendar's colors survive as a palette, given in order to the user's calendars
 * that have no color of their own. Its names, labels and lanes do not: they name the story's people.
 *
 * The shared-plan color (`duplicate_accent_color`) goes last in a palette, behind at least four
 * others. On the story's page it is the Family calendar's; on someone else's calendars nothing says
 * which one is the family's, and a fourth calendar in gold would read as a plan they share. A page
 * with fewer than four other colors continues with the Family Hub's, whose family it shows: Now &
 * Next's fourth calendar is the Hub's purple, not its gold.
 *
 * Simple Agenda comes first: not a story but the card Usage's Your First Card documents, for
 * someone who wants a short list of the next few days and nothing more.
 *
 * Only the stories that work without per-calendar filters are here, and Today & Tomorrow,
 * now a variation of the Family Hub's card, is not one of them. Bin Day splits one
 * calendar four ways by words in event titles, and Hallway Agenda separates work events by a tag
 * in their descriptions; neither can be guessed for someone else's calendars.
 *
 * 🚨 These are copies of the docs, and `tests/quick-setup-stories.test.ts` reconciles each one,
 * shell and palette, against the first YAML block on its page. Edit both, or that test fails.
 *
 * Free of Lit and the DOM, like every editor module but the element and its styles.
 */

import { toViews } from './layout-lines';
import { simpleAgenda } from '../../config/starter-recipes';
import { LAYOUT_NAMES } from '../../config/v8/layouts';
import type { Mode } from '../../config/v8/types';
import { isConfigBlock } from '../../utils/helpers';

/** A story's id, which is also the stem of its editor strings: `quick_setup.story.<id>`. */
export type StoryId =
  | 'simple_agenda'
  | 'family_hub'
  | 'team_and_todos'
  | 'year_on_the_wall'
  | 'small_card_big_picture'
  | 'now_and_next'
  | 'birthdays_and_holidays'
  | 'house_log';

/** One story Quick Setup can start from. */
export interface Story {
  readonly id: StoryId;
  /** Its page on the docs site, from the site's root, with the heading its card is under where
   * the page holds more than one. */
  readonly page: string;
  /** Each calendar's accent color in the story, in the order its calendars are listed, but the
   * shared-plan color last. */
  readonly palette: ReadonlyArray<string>;
  /** Whether it is for a screen several people share, which has questions of its own. */
  readonly shared: boolean;
  /** Who it asks for in place of its calendars alone: those of a home, or a team at work. */
  readonly people?: 'home' | 'team';
  /** What a mode of Agenda's own block holds where the card is set to open in it, in place of the story's. */
  readonly startingIn?: Partial<Readonly<Record<Mode, Readonly<Record<string, unknown>>>>>;
  /** A fresh copy of the story's card-wide options and its layouts, as its page's YAML has them. */
  yaml(): Record<string, unknown>;
  /**
   * The same as the editor's pages hold it (`layout-lines.ts` › `toViews`), fresh too.
   *
   * @param weather - Whether the card has weather to show: without it no layout has a forecast
   */
  shell(weather?: boolean): Record<string, unknown>;
}

/**
 * A story's options and layouts as the editor's pages hold them (`layout-lines.ts` › `toViews`).
 *
 * @param yaml - The same in the YAML's words, taken over
 * @param weather - Whether the card has weather to show: without it no layout has a forecast
 * @returns The working form
 */
export function shellOf(yaml: Record<string, unknown>, weather = true): Record<string, unknown> {
  for (const layout of weather ? [] : LAYOUT_NAMES) {
    const block = yaml[layout];
    if (isConfigBlock(block)) delete block.weather;
  }
  return toViews(yaml);
}

/**
 * Builds a story whose shell is copied fresh on every call, so nothing a caller does to one
 * configuration can reach the next.
 *
 * @param id - Story id
 * @param page - Docs page
 * @param palette - Calendar colors, in order
 * @param yaml - The story's card-wide options and its layouts, in the YAML's words
 * @param more - Whether it is for a shared screen, and what a mode holds where the card opens in it
 * @returns The story
 */
function story(
  id: StoryId,
  page: string,
  palette: ReadonlyArray<string>,
  yaml: Readonly<Record<string, unknown>>,
  more: Partial<Pick<Story, 'shared' | 'people' | 'startingIn'>> = {},
): Story {
  const copy = () => structuredClone(yaml) as Record<string, unknown>;
  const shell = (weather = true) => shellOf(copy(), weather);
  return { id, page, palette, shared: false, ...more, yaml: copy, shell };
}

/** The eight starting points, in the order Quick Setup offers them. */
export const STORIES: ReadonlyArray<Story> = [
  // Not an Example Story: the card Usage starts everyone with, for a plain list of the next days.
  story('simple_agenda', '/guide/usage#your-first-card', [], simpleAgenda()),
  story(
    'family_hub',
    '/guide/family-calendar',
    ['#ff6c92', '#03a9f4', '#66bb6a', '#b388ff', '#ffb74d'],
    {
      title: 'Family',
      view: 'time_grid',
      days_to_show: 7,
      event_gap: '4px',
      filter_duplicates: true,
      duplicate_accent_color: '#ffb74d',
      weather_entity: 'weather.home',
      toolbar: { show: true, legend: 'chips', reset: true },
      now_next: true,
      // A person per lane in Day Cards, and in List where four fit; a phone keeps the plain list.
      agenda: {
        lanes: true,
        lanes_fallback: 'list',
        event_background_opacity: 15,
        weather: { position: 'date' },
        list: { days_to_show: 3 },
        day_cards: {
          min_days_to_show: 3,
          show_past_events: true,
          past_event_opacity: 40,
          show_location: false,
          event_spacing: '2px',
        },
      },
      time_grid: {
        start_time: '07:00',
        end_time: '22:00',
        hour_height: '36px',
        weather: { position: 'date' },
      },
      month: { mode: 'weeks' },
    },
    // A wall that opens in List is read in order: the whole week in columns, which a lane per person
    // would take the place of.
    { shared: true, people: 'home', startingIn: { list: { columns: 'auto', lanes: false } } },
  ),
  story(
    'team_and_todos',
    '/guide/coffee-shop',
    ['#3949ab', '#00897b', '#c2185b', '#795548'],
    {
      days_to_show: 5,
      toolbar: { show: true, legend: 'chips', reset: true },
      agenda: {
        mode: 'day_cards',
        list: { days_to_show: 3 },
        day_cards: { lanes: true },
      },
      todos: { sidebar_mode: 'today' },
    },
    { shared: true, people: 'team' },
  ),
  story(
    'year_on_the_wall',
    '/guide/year-on-the-wall',
    ['#03a9f4', '#f06292', '#b388ff', '#26a69a', '#ffb74d'],
    {
      title: 'Our Year',
      view: 'year',
      toolbar: { show: true, reset: true },
      // A wall shows the year at one glance: the Planner's roomy rows would scroll past nine months.
      year: { mode: 'planner', planner: { scroll: 'off' } },
    },
    { shared: true },
  ),
  story(
    'small_card_big_picture',
    '/guide/small-card-big-picture',
    ['#ff6c92', '#03a9f4', '#66bb6a', '#b388ff', '#ffb74d'],
    {
      title: 'Family',
      days_to_show: 3,
      event_gap: '4px',
      filter_duplicates: true,
      duplicate_accent_color: '#ffb74d',
      // A tap anywhere but an event opens the card full size, as the toolbar's button does.
      tap_action: { action: 'overlay' },
      toolbar: {
        show: true,
        legend: false,
        add_event: false,
        refresh: false,
        search: false,
        overlay: true,
      },
      overlay: { view: 'month', toolbar: { legend: 'chips', add_event: true, search: true } },
      agenda: { list: { columns: 'auto' } },
      // The four weeks from this one, in the column and full size.
      month: { mode: 'weeks' },
    },
  ),
  story(
    'now_and_next',
    '/guide/now-and-next',
    ['#ff6c92', '#03a9f4', '#66bb6a', '#b388ff', '#ffb74d'],
    {
      days_to_show: 2,
      filter_duplicates: true,
      duplicate_accent_color: '#ffb74d',
      show_empty_today: true,
      show_countdown: 'once_per_day',
      show_time_left: true,
      show_location: false,
      show_end_time: false,
      event_gap: '4px',
      // A tap anywhere expands the card, events included, and a hold opens an event.
      tap_action: { action: 'expand' },
      event_tap_action: { action: 'none' },
      event_hold_action: { action: 'details' },
      agenda: { compact_events_to_show: 4, list: { columns: 'auto' } },
    },
  ),
  story('birthdays_and_holidays', '/guide/birthdays-and-holidays', ['#f06292', '#26a69a'], {
    title: 'Coming Up',
    days_to_show: 60,
    show_countdown: true,
    countdown_exact_days: true,
    show_single_allday_time: false,
    show_month: false,
    month_separator_width: '1px',
    day_spacing: '4px',
    event_gap: '4px',
    vertical_line_width: '4px',
    tap_action: { action: 'overlay' },
    toolbar: { show: true, legend: false, add_event: false, refresh: false, view_switcher: false },
    overlay: { view: 'month' },
    agenda: { list: { columns: 'auto', month_separator_label: true } },
  }),
  story('house_log', '/guide/house-log', ['#8d6e63'], {
    title: 'House Log',
    start_date: 'today-29',
    days_to_show: 30,
    show_past_events: true,
    past_event_opacity: 100,
    show_countdown: true,
    show_time: false,
    time_position: 'title',
    agenda: { list: { columns: 'auto', event_order: 'latest_first' } },
  }),
];

/**
 * The story with an id.
 *
 * @param id - Story id
 * @returns The story
 */
export function storyById(id: StoryId): Story {
  return STORIES.find((candidate) => candidate.id === id) ?? STORIES[0];
}

/** The docs site, where each story's page explains every line of its card. */
export const DOCS_SITE = 'https://calendar-card-pro.alexpfau.com';
