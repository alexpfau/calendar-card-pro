/**
 * The no-change proof for to-dos: a card without a to-do list renders and behaves exactly as it
 * did before to-dos existed.
 *
 * Its records were written on the tree before any to-do code landed, and every later change must
 * reproduce them exactly. Each case mounts the real card under every configuration that holds no
 * valid to-do list, from no `todo_lists` at all to a `todos:` block, a `view: todos` or a switcher
 * naming To-dos with no list beside them, and records two things (`tests/helpers/zero-impact.ts`):
 * the whole document, one node to a line with only Lit's random marker numbers masked, and the
 * activity, from what was read from `hass` to every storage call and its bytes. A variant whose
 * record equals another's is written once and named beside it.
 *
 * A case that mounts a card with lists first really loads `todos.js`, through the real loader,
 * before its own configuration drops them. While the to-do surfaces landed one at a time, each case
 * also ran with none of them on, against the same records.
 *
 * A record that differs is a stop, not something to update: the change has altered a card that
 * has no lists. Never run `vitest -u` on this file, and never delete a record to make it pass.
 * The editor's Add To-do List button, beside Add Calendar on every card (spec §18.1), was for a
 * while the one approved difference, left out before comparing. Backlog item 821 (D9) then put
 * one Add in place of both on every card, which the editor records take: the overview's Add
 * Calendar button became `data-focus="add"` with the text "Add", and nothing else in any record
 * moved, so the leave-out is gone and a test below holds the overview to one Add. The editor
 * activity record drops one `states` read and one key enumeration
 * per variant: the card picker's calendar is no longer looked up for an already-configured card.
 * The editor's switcher line is pinned function by function in
 * `tests/editor-switcher-todos.test.ts`. One record was taken later, on purpose: Full-Size
 * Settings with size lines in `overlay:`, which backlog item 608 marks Not in Use on every card;
 * its block at the end of this file says what it differed in on the tree before. One record was
 * taken again later: Taps & Refresh gained Minute Steps (`minute_step`, issue #1123), which steps
 * the event popover's time fields on every card, and the page differs from before in that setting's
 * row alone, inserted whole after Allow Deleting Events.
 * The card-wide Grid gap and Columns phrase fixes (backlog items 684 and 632) update only the
 * adopted eager stylesheet fingerprint in these records. Their DOM and activity remain exact;
 * the countdown wrapper's five markup changes are pinned in column-dom-snapshot instead.
 * The single divider in the laned List header (backlog item 706) changes only that fingerprint.
 * The view switcher's touch-action rule (backlog item 715) also changes only that fingerprint.
 * So does the calendar name kept for screen readers when labels are hidden (backlog item 737).
 * So does the narrow month's selected mark taking today's tile's continuous corners (backlog item
 * 716), which also brings back the tile's own squircle rules that backlog item 714 had dropped.
 * The contrast fixes of backlog item 596 update the fingerprints of the card's, the Day Panel's,
 * the event popover's and the editor's stylesheets, and take the inline secondary ink off another
 * month's weekend numbers in the narrow month, four of them in `month-narrow-day-list`, which now
 * step back by that month's fade alone; `tests/month-ink.test.ts` holds what they read.
 * Columns' laned band staying whole at the top of a scrolling area (backlog item 729) also changes
 * only the card's fingerprint.
 * List's scrolling lanes cutting both axes rather than the inline one alone (backlog item 730) also
 * changes only the card's fingerprint.
 * The second line of a named group's row in the calendar filter (backlog item 735) also changes
 * only the card's fingerprint; no card here has a group, so no row draws it.
 * Each calendar entry page also gained an Ages & Anniversaries group (`year_field` and
 * `year_pattern`, backlog item 736, issue #1275), inserted whole between Text Replacement and
 * Multi-Day Events; `editor-calendar-0.txt` and `editor-calendar-1.txt` differ in that section
 * alone, and every card record and other editor page is unchanged.
 * One focus ring color that clears 3:1 on every ground (backlog item 732) changes only the
 * fingerprints of the card's stylesheet and of the popover shell's, which sets that color for its own.
 * Washing everything in its own color (backlog item 732) changes the card's fingerprint again, the
 * popover shell's in the event popover and the Day Panel (a dark disc's share), and the Day Panel's
 * own (its title's fade and forced-colors outlines), and adds two reads to every card's activity,
 * `themes` and `themes.darkMode`, which the card takes to raise its washes' shares in a dark theme.
 * A tinted card's inline style writes its events' shares in place of the two currentColor washes it
 * wrote before, and a Grid or Month banner writes its calendar's accent as the color its washes are
 * in (`--calendar-card-state-color`). No other DOM changes.
 * The card's activity record leaves out what remembering calendar-subscription support across page
 * loads reads, once per connection, on every card (`withoutLiveSupport`).
 * Aligning visible Wide Month labels at the row's start changes only the card's stylesheet
 * fingerprint; these fixtures have no visible labels on Month bars.
 * A filter menu's row washing in its calendar's or its list's color (backlog item 756) changes only
 * the card's fingerprint; the search panel's results washing in theirs is in a sheet no record reads.
 * The solid red pill on the event popover's Delete question (backlog item 758) changes only the
 * event popover's fingerprint, in `event-popover-open`.
 * Grid's now indicator (backlog item 798) reaches every grid card, so its records were taken again:
 * the card's stylesheet fingerprint, and in `grid`, `detached-and-reattached` and `overlay-open`
 * the grid container's two new properties (its gap and the indicator's color), the axis's class
 * and the time's place on it, the pill and the sizer's pill-wide reading inside the axis, the faint
 * line before the day bodies, and the now line's timer, a timeout armed to the next minute where
 * an interval ran. The Now Color and Now Line helpers changed their words in the editor records.
 * Nothing else moved. Its pill then moved into the card's padding, which changed the card's
 * stylesheet fingerprint again, and in `grid`, `detached-and-reattached` and `overlay-open`, whose
 * window opens today: the pill sits in an anchor that places it, the sizer's reading in a span of
 * its own, and today's line, which now starts at the pill, carries a class saying so and no dot.
 * Its color then became the card's now ink, as a list row's "Now" is drawn, in place of a red of
 * Grid's own: the card's stylesheet fingerprint changed again, `grid`, `detached-and-reattached`
 * and `overlay-open` write the card's now_color on the grid container where they wrote the red,
 * and the Now Color helper changed its words in the editor records. Nothing else moved.
 * The pill then left the axis for a track of its own over the axis's cell, since Safari cut it at
 * the axis's start once the axis took a layer: the card's stylesheet fingerprint changed again, and
 * in `grid`, `detached-and-reattached` and `overlay-open` the pill's anchor moved, unchanged, from
 * the end of the axis into that track, the grid container's next child. Nothing else moved.
 *
 * Chips that do not all fit while three do scroll rather than fold since v7.2, the one change a
 * card without lists takes from it: the card's stylesheet fingerprint changed in every record,
 * and nothing else in them moved, since happy-dom measures every chip at nothing and a strip is
 * offered only on chips it can measure. `legend-chips-scrolling` was taken later, on purpose, to
 * pin that card: five chips that need 420px of the 344px chips that fit have, three of which fit
 * the strip (`chipsScroll`). Recorded on the tree before, it differs in exactly these: the card's
 * fingerprint; the filter button, which was there folded, named "Calendar filter, 5 calendars"
 * where it was "My calendars"; the heading row's `chips-shown chips-scroll`; the five chips in
 * their strip, `.toolbar-legend.scrolls`, where nothing was; and one read fewer of each
 * calendar's state and of `localize`, since a folded card's frame pass asks the legend whether
 * it may unfold and a strip already drawn asks nothing.
 *
 * The filter's button, folded, then took the name it had beside a strip, "Calendar filter, 2
 * calendars" where it was "My calendars", since folded it shows none of what it lists. That is the
 * one line that moved, in every record whose card draws the button folded, its title left as it
 * was; nothing else in them moved.
 *
 * Profiles' avatars (backlog item 821) moved three things and nothing else. The profiles'
 * stylesheet is adopted only by a card that draws an avatar or a tag, so every record whose card
 * draws neither lost its `#adopted 9112` line. Each chip draws its profile's avatar (DESIGN-FINAL
 * §5: chips draw the avatar), the neutral disc with the initial in it, where it drew
 * `.legend-chip-initial`, in `legend-chips`, `legend-chips-folded`, `legend-chips-scrolling` and
 * `legend-menu-open`, which also carry the new sheet's fingerprint. And `locale` and
 * `locale.first_weekday` are read two to four times fewer, since the face no longer resolves a
 * label to find its initial, while `themes.darkMode` is read once more per render of a card that
 * draws an avatar, which its letters' contrast reads.
 *
 * The event popover's fields in a to-do's order (backlog item 827) moved, in `event-popover-open`
 * alone, the read-only Dentist event's title into a tile of its own beside the bar, the time out
 * of that group into a tile after it, and its location from before the calendar to after it; the
 * event popover's and the Day Panel's stylesheet fingerprints changed with them, for the tile, its
 * tentative badge's inset and text on a filled primary following the theme's
 * `--text-primary-color`. Nothing else moved.
 *
 * A faced chip's ring, dimmed face and hairline, and an avatar's centered icon and its glyph chosen as
 * APCA reads the disc, change two fingerprints and nothing else: the profiles' sheet in
 * `legend-chips`, `legend-chips-scrolling`, `choices-then-reset` and `todo-key-stored`, and the
 * avatar sheet in every editor record that draws one.
 *
 * The paired List date's marker clearance (issue #155) changes only the card's stylesheet
 * fingerprint; these fixtures have no paired date beside a marker.
 *
 * The card's one dropdown (backlog item 843) changes two fingerprints and nothing else: the event
 * popover's in `event-popover-open`, which holds the menu's look in place of the browser select's
 * and gives every field tile one height, and the shared cells' sheet in `day-panel-open`, which
 * drops the select laid over a row. The read-only Dentist event draws no choice.
 *
 * Aligning List lanes' countdown with Columns (backlog item 841) changes only the card's
 * stylesheet fingerprint; these fixtures leave `show_countdown` off.
 *
 * An untinted List or Columns event's washes and rings starting before its edge on every card,
 * as they did on a card whose to-dos stand on its days (backlog item 870, with 866 and 867),
 * change only the card's stylesheet fingerprint, in every record and in the rebuilt one
 * (`reconfigured-from-a-list`) by hand. The rules moved from `todos.js` into the card's sheet;
 * `events-tinted`, which a tinted List or Columns card now carries whether or not the day line
 * is drawn, is on no card here, since none tints its events.
 *
 * The line naming the calendars a first load still waits for (backlog item 837), and List lanes'
 * lines starting a pixel up under the band's rule, change only the card's stylesheet fingerprint.
 * The line is drawn hidden and empty while a load is out, which no record holds, and these
 * fixtures' calendars answer long before the animation that would reveal it; it arms no timer and
 * reads nothing of `hass` until then. A card whose calendar answered beside one that failed now
 * draws its days beside the notice; no fixture here has a failing calendar.
 *
 * A lane header's picture and initials without their ring in the lane's color, and the header
 * without the padding that held it (DESIGN A47), change only the card's stylesheet fingerprint, in
 * every record and in the rebuilt one (`reconfigured-from-a-list`) by hand. The laned records'
 * headers draw a name and its initials, whose box and place in the DOM are as they were.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 *
 * Every profile has a color (DESIGN A22). The cards here write `entities: [calendar.anna,
 * calendar.ben]` and no color, so Anna, the first profile without one, takes the card's accent and
 * draws byte for byte as before, and Ben takes the swatch most distinct from it outside the lists'
 * palette, red: his events' accent bars, banners, month lines and marks, and his filter row, chip
 * and menu row, move from the card's accent to `var(--red-color)`, and the faces drawn neutral take
 * their profile's color. Storage keys move with the configuration, whose upgrade now writes both
 * colors. The editor records show the same upgrade: the profile page's Color reads "Automatic ·
 * Home Assistant's primary color" where it read "None", its hint no longer says a profile without
 * a color stays neutral, a swatch of one's own follows Home
 * Assistant's, Own Color reads "Same as Anna", and the editor's sheet fingerprint changes with that
 * swatch's rules. Ben's `#64b5f6` draws there as a swatch of its own, checked, where a line said it
 * was kept from YAML, and the editor reads each calendar's name and Home Assistant's color names
 * once more, for those words.
 *
 * A calendar's page offers no chip, lane or Who Sees It (DESIGN A28): its record loses the Lane's
 * gate line and the Who Sees It heading with its line to Days of the Week, Name comes before Own
 * Color, and Private closes Name & Look. The YAML box for a profile's conditions, now the only one
 * the editor draws or warms, names its heading (`titleKey`), and the editor's sheet fingerprint
 * changes with Own Color's field fill, the raised dark dialog, a phone's one-column row menu and
 * All Calendars & Lists' counts.
 *
 * A profile's page then draws its own settings first, Calendar Filter & Lane and Who Sees It before
 * Calendars & Lists (DESIGN §8): the profile records move those two sections up, unchanged.
 *
 * Every menu takes one look (DESIGN A37): the check first and tinted, no fill on the chosen row,
 * one frame. That changes the card's stylesheet fingerprint in every record, the event popover's
 * in `event-popover-open`, and the profiles' sheet's in every record that adopts it, which also
 * gives initials on Grid's and Month's tinted blocks the chips' fixed-tone disc (A38). The
 * collapsed switcher's menu reads as a list of options, `role="option"` and `aria-selected` where
 * its rows were toggles, in `switcher-collapsed` and `overlay-open`, and the start group's as a
 * menu of items, in `toolbar-folded-own-buttons`. `reconfigured-from-a-list` carries the card's
 * and the profiles' new fingerprints by hand, as it is compared through `beyondRebuild`.
 *
 * The filter's menu draws checks (DESIGN A41): its dialog is `legend-menu checks` and each
 * profile's name a `legend-menu-name`, in every record that draws the menu, and the card's
 * stylesheet fingerprint changes with the names' bold and the colors kept behind their switch,
 * FILTER_MENU_COLORED_NAMES, which no record turns on. `reconfigured-from-a-list` takes both by
 * hand.
 *
 * The setup line on a card holding no calendar and no list (backlog item 896) changes only the
 * card's stylesheet fingerprint, with its rule, in every record and in `reconfigured-from-a-list`
 * by hand. Every card here holds calendars, so none draws the line.
 *
 * The hue wheel of the swatch of a color of one's own, sized to its border box so it no longer
 * repeats under the swatch's translucent border, changes only the editor's stylesheet fingerprint,
 * in every editor record.
 *
 * The ring system (DESIGN A42, backlog item 868) puts a profile's color on its avatar as a ring,
 * and takes the colored names and their switch away. That changes four sheets and nothing drawn:
 * the card's fingerprint, smaller by the colored names' rules; the profiles' sheet's, with the
 * filter menu's ringed faces; the editor's, with All Calendars & Lists restyled; and every editor
 * record adopts one sheet more, the ring on the editor's profile lists. `reconfigured-from-a-list`
 * takes the card's and the profiles' by hand.
 *
 * The ring then became one 1px line in the profile's color on every kind (DESIGN A46), with no gap
 * round a picture and no second edge. That changes three fingerprints and nothing drawn: the
 * profiles' sheet's in every record that adopts it, `reconfigured-from-a-list` included, the
 * editor's, without the ring widths its lists set, and the editor's ring sheet's.
 *
 * Forced colors' outline on the selected layout tab and on the filter's dot, a lane's initials in
 * a wide script and the filter menu's width beside a profile's chevron (DESIGN A45 and A46) change
 * the card's stylesheet fingerprint in every record, `reconfigured-from-a-list` by hand, and the
 * 4 px between an editor page's title and its subtitle the editor's in every editor record. No
 * line but a fingerprint moved.
 *
 * A profile's row in the filter menu, its chevron button and its split moved from the to-do seams'
 * sheet into the profiles' (backlog item 889), since a card without lists draws them too. That
 * changes the profiles' sheet's fingerprint in every record that adopts it,
 * `reconfigured-from-a-list` included; no card here holds a profile of two calendars, so nothing
 * drawn moved.
 *
 * That chevron's ink fallback and its hairline in forced colors, and Only's corners by logical
 * side (backlog item 893), change the profiles' sheet's fingerprint again, in the same records and
 * in no other line; so does cutting a profile's name in the menu after two lines.
 *
 * Forced colors' dots and chip states (backlog item 874) change four fingerprints and nothing
 * drawn: the card's, for the chips' edges, and the profiles', for Only's dot, in every
 * record that adopts them, `reconfigured-from-a-list` by hand; the event popover's, for a
 * calendar's dot, in `event-popover-open`; and the editor's, for its swatches, dots and chosen
 * chip, in every editor record.
 *
 * Profile Custom colors (backlog item 905) add the Custom row after the swatches in both profile
 * editor records. Ben's authored custom color opens its field; Anna's Automatic leaves it closed.
 * The open form reads the steady feed's locale, localize and themes; only those reads change
 * in editor activity. The card records and other editor places stay unchanged.
 *
 * The toolbar's date panel (backlog item 887) replaces the hidden date input. The changed records
 * remove that input and its activity, add the heading's dialog affordance, and update the
 * card stylesheet fingerprint for the shared Month day marks.
 *
 * Stopping the refresh arrow when the load ends changes only the card's stylesheet fingerprint,
 * including in `reconfigured-from-a-list`.
 * Hiding the empty-day notice when no shown calendar answered on a card with to-dos changes that
 * fingerprint again, without changing the DOM or activity recorded here.
 * The shared disabled footer style (backlog item 926) changes only the event popover's
 * stylesheet fingerprint in `event-popover-open`.
 * The size a repeating event's choices state for iOS (backlog item 929) changes only that
 * fingerprint again.
 *
 * An event's time row says its day as a to-do's due does (backlog item 932): on purpose, for every
 * card. `event-popover-open` alone moves: the row reads "Today," and "15:00 – 16:00" where it read
 * "Jun 17, 2026  15:00 –" and "16:00", opening it reads whether hours have two digits, which reads
 * the locale once more, each drawing reads which way the dashboard runs, and the open popover holds a
 * timer for midnight, when Today is another
 * day, which it clears as it closes.
 *
 * An open editor's labels, its switch's row and its Start and End's shared columns, the location's
 * place in its tile and the closed row's chevron right to left (backlog item 934) change only the
 * event popover's stylesheet fingerprint.
 *
 * The one fade (backlog items 765 and 860) changes these, and nothing else. Every record's card
 * stylesheet fingerprint, and the event popover's and the Day Panel's where they are drawn. In
 * `event-popover-open`, one element: the content stands in `.panel-body`, which scrolls inside the
 * panel's glass. And in every activity record, a resize observer for each scroller drawn, the
 * events area, the chips' box and each menu's rows, watching it and what it draws directly
 * (`Region._watch`), before the observers those records already held, which are numbered after
 * them. happy-dom lays nothing out, so no scroller here has anywhere to scroll: no mask, no
 * description and no listener is in any record. `reconfigured-from-a-list` takes the fingerprint
 * by hand.
 *
 * v8 keeps a device's choices in one entry of its own (`utils/card-memory.ts`), where v7 had two
 * stores, and reads v7's while it has nothing on the card: the storage lines name them, and
 * `choices-then-reset` and `todo-key-stored` show what is written, each choice beside the setting it
 * was made against. A key Full Size never read, such as `overlay.todos`, no longer makes it another
 * card, so those variants record what the plain card does. No line of any card's DOM moved.
 * `reconfigured-from-a-list` takes its two blocks by hand.
 *
 * Month's modes (backlog item 775) change every record's card stylesheet fingerprint, and in the
 * narrow month alone its DOM: a 1st names its month, "Jun 1", and the weeks' template stands less
 * deep in the source, which moves the whitespace beside a week number. Its weekend dates lose their
 * inline secondary ink, as only another month's days step back, and each day of a trip says which
 * one it is, there and in the Day Panel, where it read "All day". The wide month draws four
 * lines a day here, so no day ends in "+N", and its DOM is what it was. The Day
 * List beside the weeks adds two markers around the small month's own list. `reconfigured-from-a-list`
 * takes the fingerprint by hand.
 *
 * A day's tap opens the day by default (backlog item 772). Each date List, Columns and Grid draw is
 * a button named for what it does and its day, with the id its events are described by on the date
 * inside it; Grid's and the Day List's name carry the arrow that says so; a wide month's cells no
 * longer announce a dialog, which a press on them no longer opens; and full size takes the card's
 * own default where it assumed `add-event`. The locale is read less, each card asking less often
 * what a day is called. The editor warms the new default's action beside the others.
 * `reconfigured-from-a-list` takes the same lines by hand.
 *
 * The switcher's v8 entries and the mode button (backlog item 763), on purpose, on every card with
 * a toolbar. The switcher offers Agenda, Grid and Month, by v8's names in `data-view`, where it
 * offered List, Columns, Grid and Month, so a menu row's observer goes too. Beside the date stand
 * the mode button, its menu of the entry's modes (for Agenda, List and Day Cards) and the hidden
 * copies its forms are measured on, and the heading measures the date's shorter forms. The
 * remembered choices are read more often, from the one store there was, and the card's stylesheet
 * fingerprint changes. A card without a toolbar takes the fingerprint alone, and none asks for
 * another day of events. `reconfigured-from-a-list` is merged: its old record, with what the card
 * that had lists changed in between the two trees.
 *
 * The marks of a date that opens its day then stood clear of the weather and of the header's top edge:
 * the stylesheet's fingerprint alone moves.
 *
 * List's days in columns (backlog item 768) change the card's stylesheet fingerprint in every record
 * and nothing else: a list without the option draws, reads and watches what it did.
 * The closed outline of a list's first date (backlog item 772) changes only the card's stylesheet
 * fingerprint, in `reconfigured-from-a-list` by hand.
 *
 * What a card's configuration gets wrong is reported once it has drawn, not in `setConfig`. Every
 * card record takes one timer of 0 ms by `CalendarCardPro.updated` for each configuration, which
 * renumbers the timers after it, `reconfigured-from-a-list` by hand. Nothing drawn moved.
 *
 * The editor then gained List's Columns Side by Side and Height in One Column, under a heading of
 * their own on List's Size & Spacing, which every workspace's search finds. The hidden warm-up form
 * meets List's group before the toolbar's, so its nodes come in another order.
 *
 * Grid's lanes that scroll under one day (backlog item 773) change the card's stylesheet
 * fingerprint, in `reconfigured-from-a-list` by hand, and the line under Minimum Lane Width, which
 * the search records hold. Nothing drawn moved.
 *
 * An opened full size hears the page change under it (backlog item 772), one listener more in
 * `overlay-open`, taken away as it leaves the page. No card without a day open adds one.
 *
 * Year then joined what a switcher offers where its author wrote no list (backlog item 777): one
 * segment more in every record that draws one, `reconfigured-from-a-list` by hand, one row more in
 * its folded menu for that menu's observer, and, where the wider switcher leaves the row no room, the
 * add button in the row's menu. In the editor it is one checkbox more under View Switcher offers. The
 * variant whose list names To-dos writes it as v8's `views`, since a list in v7's words has no Year.
 *
 * The names under Grid's dates then change that fingerprint again, `reconfigured-from-a-list` by
 * hand, and Lane Headers is found by every workspace's search.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type CardRecord,
  TODO_TRACES,
  byTodos,
  callerOf,
  cardModules,
  difference,
  todoWork,
} from './helpers/no-list-control';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import {
  type Activity,
  Recorder,
  callerInSrc,
  deliverWidth,
  serializeDocument,
  serializeNodes,
  settle,
} from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG, type DayPanelSource } from '../src/rendering/day-panel';
import { CalendarCardProEditor } from '../src/rendering/editor/element';
import { adoptTodoSeams } from '../src/rendering/todo-styles';
import { LINGER } from '../src/todos/store';
import * as EventUtils from '../src/utils/events';
import { LIVE_SUPPORT_STORAGE_KEY } from '../src/utils/live-calendars';
import * as Loader from '../src/utils/todos-loader';
import { configFingerprint } from '../src/utils/view-choice';
import '../src/calendar-card-pro';

// The card's import of todos.js goes through the real loader to the real module; only the fetch
// is replaced, by the module the build would have written.
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const NOW = new Date('2026-06-17T10:00:00Z');
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const FAMILY = 'calendar.family';

interface RawEvent {
  calendar: string;
  summary: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  location?: string;
}

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

/** Two calendars, a busy Thursday for Month's "+N more", and an all-day stretch. */
const EVENTS: RawEvent[] = [
  timed(ANNA, 'Standup', '2026-06-17', '08:00', '08:15'),
  { ...timed(ANNA, 'Dentist', '2026-06-17', '15:00', '16:00'), location: 'Main Street 1' },
  timed(BEN, 'Football', '2026-06-17', '18:00', '19:30'),
  timed(ANNA, 'Review', '2026-06-18', '09:00', '10:00'),
  timed(ANNA, 'Lunch with David', '2026-06-18', '12:00', '13:00'),
  timed(BEN, 'Swimming', '2026-06-18', '16:00', '17:00'),
  timed(BEN, 'Piano', '2026-06-18', '17:30', '18:15'),
  timed(ANNA, 'Book club', '2026-06-18', '19:00', '21:00'),
  { calendar: BEN, summary: 'Camp', start: { date: '2026-06-19' }, end: { date: '2026-06-22' } },
  timed(ANNA, 'Haircut', '2026-06-24', '11:00', '11:30'),
];

/** The words the card borrows from Home Assistant; anything else falls back to its own. */
const STRINGS: Record<string, string> = {
  'ui.common.reset': 'Reset',
  'ui.common.refresh': 'Refresh',
  'ui.common.previous': 'Previous',
  'ui.common.next': 'Next',
  'ui.common.close': 'Close',
  'ui.components.calendar.my_calendars': 'My calendars',
  'ui.components.calendar.event.add': 'Add event',
};

/** What listens to the fake connection, by event, so a case can lose it and get it back. */
const onConnection = new Map<string, Set<() => void>>();

/**
 * A Home Assistant for the card, every call and message written to the recorder. The connection
 * refuses the calendar subscription as Home Assistant before 2026.5 does, so the card polls
 * (AGENTS.md), and refuses `todo/item/subscribe` the same way: no case here is about to-dos.
 */
function fakeHass(recorder: Recorder): Types.Hass {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, supported_features: 7 },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  const send = (label: string, message: unknown) =>
    recorder.message(`${label} ${JSON.stringify(message)}`);
  return recorder.recordHass({
    states: {
      [ANNA]: state(ANNA, 'Anna'),
      [BEN]: state(BEN, 'Ben'),
      [FAMILY]: state(FAMILY, 'Family'),
      'todo.chores': { ...state('todo.chores', 'Chores'), state: '2' },
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language: 'en',
    config: { country: 'DE', time_zone: 'UTC', version: '2026.6.0' },
    themes: { darkMode: false },
    user: { id: 'u-anna', is_admin: true },
    entities: {},
    devices: {},
    areas: {},
    connection: {
      subscribeMessage: (_callback: unknown, message: { type: string }) => {
        send('subscribeMessage', message);
        return message.type === 'calendar/event/subscribe' || message.type === 'todo/item/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => send('unsubscribe', message));
      },
      subscribeEvents: (_callback: unknown, type: string) => {
        send('subscribeEvents', type);
        return Promise.resolve(() => send('unsubscribeEvents', type));
      },
      sendMessagePromise: (message: unknown) => {
        send('sendMessagePromise', message);
        return Promise.resolve({});
      },
      addEventListener: (type: string, listener: () => void) => {
        send('connection.addEventListener', type);
        onConnection.set(type, (onConnection.get(type) ?? new Set()).add(listener));
      },
      removeEventListener: (type: string, listener: () => void) => {
        send('connection.removeEventListener', type);
        onConnection.get(type)?.delete(listener);
      },
    },
    callWS: (message: unknown) => {
      send('callWS', message);
      return Promise.resolve({});
    },
    callService: (domain: string, service: string, data: unknown) => {
      send('callService', [domain, service, data]);
      return Promise.resolve({});
    },
    callApi: (method: string, path: string) => {
      send('callApi', [method, path]);
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path) ?? [];
      if (!id) return Promise.resolve([]);
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      const at = (when: { dateTime?: string; date?: string }) =>
        Date.parse(when.dateTime ?? `${when.date}T00:00:00Z`);
      return Promise.resolve(
        EVENTS.filter(
          (event) => event.calendar === id && at(event.start) < to && at(event.end) > from,
        ).map(({ calendar: _calendar, ...event }) => structuredClone(event)),
      );
    },
    localize: (key: string) => STRINGS[key] ?? '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  }) as unknown as Types.Hass;
}

/** One case: a card, the width it is laid out at, and what is done to it once drawn. */
interface Case {
  readonly name: string;
  readonly config: Record<string, unknown>;
  readonly width: number;
  /** Lays the card out as a browser would where happy-dom cannot; returns its undoing. */
  readonly layout?: (width: number) => () => void;
  /**
   * What a viewer does once it is drawn. Each step notes what it pressed, or that nothing
   * matched, which is a variant's honest answer where it draws another layout (`view: todos`).
   */
  readonly act?: (card: CardUnderTest, notes: string[]) => Promise<void>;
  /**
   * A card with a to-do list mounted, drawn and removed before this one, unrecorded, with ten
   * seconds after it for whatever it leaves running to finish.
   */
  readonly afterListCard?: boolean;
  /** The configuration this card is mounted with first, unrecorded, before its own replaces it. */
  readonly reconfiguredFrom?: Record<string, unknown>;
  /** What storage holds beyond the full legacy map. */
  readonly storage?: Record<string, string>;
  /** When it is mounted, where that is not {@link NOW}. */
  readonly from?: Date;
  /** How often it walks every state of `hass` for calendars; the control takes any other as to-dos'. */
  readonly walks?: number;
}

interface CardUnderTest extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

/** Every element the card drew whose text includes `words`, among those taking a press. */
function pressable(card: CardUnderTest, words: string): HTMLElement[] {
  return [...root(card).querySelectorAll<HTMLElement>('[role="button"], button')].filter(
    (element) => element.textContent?.includes(words),
  );
}

/** Lets a step's renders, frames and short timers run, the way a second of real time would. */
async function play(card: CardUnderTest | null, ms = 1000): Promise<void> {
  const elements = [
    card,
    ...document.body.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*'),
  ];
  await settle(elements);
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements, 1);
  }
  await settle(elements);
}

/** Opens the first event button showing `summary`, as a mouse does. */
async function openEvent(card: CardUnderTest, summary: string, notes: string[]): Promise<void> {
  const button = pressable(card, summary)[0];
  notes.push(button ? `pressed the event ${summary}` : `no event showing ${summary}`);
  button?.click();
  await play(card);
}

const TOOLBAR = { show: true };

/** Own toolbar buttons, enough to fold some away on a narrow card. */
const OWN_BUTTONS = [
  { icon: 'mdi:arrow-left', name: 'Back', tap_action: { action: 'back' } },
  {
    icon: 'mdi:view-dashboard-outline',
    name: 'Main dashboard',
    tap_action: { action: 'navigate', navigation_path: '/lovelace/0' },
  },
  { icon: 'mdi:lamp', name: 'Hall lamp', entity: 'light.hall', tap_action: { action: 'toggle' } },
  { icon: 'mdi:weather-partly-cloudy', tap_action: { action: 'more-info' } },
];

/** Presses the first element matching `selector` in the card. */
async function press(card: CardUnderTest, selector: string, notes: string[]): Promise<void> {
  const element = root(card).querySelector<HTMLElement>(selector);
  notes.push(element ? `pressed ${selector}` : `nothing matched ${selector}`);
  element?.click();
  await play(card);
}

/**
 * A heading row whose legend chips need 500px of the room it leaves them, as the browser would
 * lay it out; every other element measures as happy-dom measures it, nothing.
 *
 * @returns Removes the stand-in
 */
function chipsTooWide(width: number): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const box = (left: number, right: number) =>
    ({
      x: left,
      y: 0,
      left,
      top: 0,
      right,
      bottom: 40,
      width: right - left,
      height: 40,
    }) as DOMRect;
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.localName === 'calendar-card-pro-dev') return box(0, width);
    if (!this.closest('.toolbar-heading')) return real.call(this);
    const classes = this.classList;
    if (classes.contains('toolbar-heading')) return box(0, width);
    if (classes.contains('toolbar-month') || classes.contains('toolbar-month-probe')) {
      return box(0, 20);
    }
    if (classes.contains('toolbar-legend')) return box(20, width);
    if (classes.contains('legend-chips')) return box(20, 520);
    return real.call(this);
  });
  return () => spy.mockRestore();
}

/**
 * A heading row whose five legend chips, 80px each and 5px apart, need 420px of the 344px it leaves
 * chips that fit, while the strip's 324px holds three of them and their gaps, 250px: the one card
 * whose chips scroll rather than fold since v7.2. Laid out as `chipsTooWide`, with each chip
 * measured and the stylesheet's gaps, as the browser would.
 *
 * @returns Removes the stand-in
 */
function chipsScroll(width: number): () => void {
  const real = HTMLElement.prototype.getBoundingClientRect;
  const box = (left: number, right: number) =>
    ({
      x: left,
      y: 0,
      left,
      top: 0,
      right,
      bottom: 40,
      width: right - left,
      height: 40,
    }) as DOMRect;
  const rect = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.localName === 'calendar-card-pro-dev') return box(0, width);
      if (!this.closest('.toolbar-heading')) return real.call(this);
      const classes = this.classList;
      if (classes.contains('toolbar-heading')) return box(0, width);
      if (classes.contains('toolbar-month') || classes.contains('toolbar-month-probe')) {
        return box(0, 20);
      }
      if (classes.contains('toolbar-legend')) return box(20, width);
      if (classes.contains('legend-chips')) return box(20, 440);
      if (classes.contains('legend-chip')) return box(0, 80);
      return real.call(this);
    });
  const realStyle = window.getComputedStyle.bind(window);
  const style = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const computed = realStyle(element, pseudo);
    const classes = (element as HTMLElement).classList;
    if (classes?.contains('toolbar-heading')) {
      const gap = classes.contains('chips-scroll') ? '16px' : '8px';
      return { ...computed, columnGap: gap } as CSSStyleDeclaration;
    }
    if (classes?.contains('legend-chips')) {
      return { ...computed, columnGap: '5px' } as CSSStyleDeclaration;
    }
    if (classes?.contains('toolbar-legend')) {
      const strip = classes.contains('scrolls');
      return {
        ...computed,
        paddingLeft: '4px',
        paddingRight: '4px',
        marginLeft: '-4px',
        marginRight: strip ? '0px' : '-4px',
      } as CSSStyleDeclaration;
    }
    return computed;
  });
  return () => {
    rect.mockRestore();
    style.mockRestore();
  };
}

/**
 * Home Assistant's dialog manager, as far as `show-dialog` goes: each dialog made once, handed
 * `hass` and shown, and attached to the document so the record holds it.
 */
function dialogManager(recorder: Recorder): () => void {
  const made = new Map<string, HTMLElement & { hass?: unknown; showDialog(p: unknown): void }>();
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    recorder.message(`show-dialog ${detail.dialogTag}`);
    if (!customElements.get(detail.dialogTag)) return;
    let dialog = made.get(detail.dialogTag);
    if (!dialog) {
      dialog = document.createElement(detail.dialogTag) as never;
      made.set(detail.dialogTag, dialog!);
    }
    dialog!.hass = (event.target as CardUnderTest).hass;
    dialog!.showDialog(detail.dialogParams);
    if (!dialog!.isConnected) document.body.appendChild(dialog!);
  };
  document.addEventListener('show-dialog', listener);
  return () => document.removeEventListener('show-dialog', listener);
}

/** Every card the proof is taken on. */
const CASES: ReadonlyArray<Case> = [
  { name: 'list-toolbar-off', config: { view: 'list', days_to_show: 3 }, width: 400 },
  {
    name: 'list-toolbar-default',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
  },
  { name: 'columns', config: { view: 'column', days_to_show: 3, toolbar: TOOLBAR }, width: 900 },
  { name: 'list-lanes', config: { view: 'list', days_to_show: 3, lanes: true }, width: 800 },
  { name: 'column-lanes', config: { view: 'column', days_to_show: 3, lanes: true }, width: 900 },
  { name: 'grid', config: { view: 'grid', days_to_show: 3, toolbar: TOOLBAR }, width: 900 },
  { name: 'month-wide', config: { view: 'month', toolbar: TOOLBAR }, width: 900 },
  { name: 'month-narrow-day-list', config: { view: 'month', toolbar: TOOLBAR }, width: 360 },
  {
    name: 'day-panel-open',
    config: { view: 'month', toolbar: TOOLBAR },
    width: 900,
    act: (card, notes) => press(card, '.month-more', notes),
  },
  {
    name: 'event-popover-open',
    config: {
      view: 'list',
      days_to_show: 3,
      toolbar: TOOLBAR,
      event_tap_action: { action: 'details' },
    },
    width: 800,
    act: (card, notes) => openEvent(card, 'Dentist', notes),
    // For the calendars it can write to (`event-map.ts`).
    walks: 1,
  },
  {
    name: 'overlay-open',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, overlay: true } },
    width: 800,
    act: (card, notes) => press(card, '.overlay-button', notes),
  },
  {
    name: 'toolbar-folded-own-buttons',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, buttons: OWN_BUTTONS } },
    width: 378,
  },
  {
    name: 'switcher-collapsed',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 300,
  },
  {
    name: 'legend-menu-open',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'menu' } },
    width: 800,
    act: (card, notes) => press(card, '.legend-button', notes),
  },
  {
    name: 'legend-chips',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'chips' } },
    width: 900,
  },
  {
    name: 'legend-chips-folded',
    config: {
      view: 'list',
      days_to_show: 3,
      title: 'Family',
      toolbar: {
        show: true,
        legend: 'chips',
        refresh: true,
        navigation: false,
        reset: false,
        view_switcher: false,
      },
    },
    width: 380,
    layout: chipsTooWide,
  },
  {
    // Chips that do not all fit while three do: they scroll beside the filter button.
    name: 'legend-chips-scrolling',
    config: {
      view: 'list',
      days_to_show: 3,
      title: 'Family',
      entities: [ANNA, BEN, FAMILY, 'calendar.leo', 'calendar.mia'],
      toolbar: {
        show: true,
        legend: 'chips',
        refresh: true,
        navigation: false,
        reset: false,
        view_switcher: false,
      },
    },
    width: 380,
    layout: chipsScroll,
  },
  {
    // A viewer's choices, then Reset: what is stored, and that the legacy map keeps its bytes.
    name: 'choices-then-reset',
    config: {
      view: 'list',
      days_to_show: 3,
      toolbar: { show: true, legend: 'chips', reset: true },
    },
    width: 900,
    act: async (card, notes) => {
      await press(card, '.view-switcher [data-view="month"]', notes);
      await press(card, '.legend-chips [data-calendar="profile:ben"]', notes);
      await press(card, '.reset-button', notes);
    },
  },
  {
    // Whatever a card with lists leaves on the page, this card neither sees nor shares.
    name: 'after-a-list-card',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    afterListCard: true,
  },
  {
    // A card that had a list and lost it in an edit is a card without lists from then on.
    name: 'reconfigured-from-a-list',
    config: { view: 'month', toolbar: TOOLBAR },
    width: 900,
    reconfiguredFrom: {
      view: 'month',
      toolbar: TOOLBAR,
      todo_lists: ['todo.chores'],
      todos: { sidebar: 'open' },
    },
  },
  {
    name: 'detached-and-reattached',
    config: { view: 'grid', days_to_show: 3, toolbar: TOOLBAR },
    width: 900,
    act: async (card, notes) => {
      const parent = card.parentNode!;
      card.remove();
      await play(null);
      parent.appendChild(card);
      deliverWidth(card, 900);
      await play(card);
      notes.push('detached and reattached');
    },
  },
  {
    // A to-do card on this device stored choices under the to-do key; this card never reads it.
    name: 'todo-key-stored',
    config: { view: 'list', days_to_show: 3, toolbar: { show: true, legend: 'chips' } },
    width: 900,
    storage: {
      calendar_card_pro_todo_choice: JSON.stringify({
        version: 1,
        choices: { abc123: { surface: 'todos', sidebarOpen: true, hiddenLists: ['todo.chores'] } },
      }),
    },
    act: (card, notes) => press(card, '.legend-chips [data-calendar="profile:ben"]', notes),
  },
];

/**
 * Every configuration without a valid to-do list (spec §21). Each is laid over the case's own,
 * a toolbar member into the case's toolbar.
 */
const VARIANTS: ReadonlyArray<
  readonly [string, (config: Record<string, unknown>) => Record<string, unknown>]
> = [
  ['no key', (config) => config],
  ['todo_lists: []', (config) => ({ ...config, todo_lists: [] })],
  ['todo_lists: null', (config) => ({ ...config, todo_lists: null })],
  ['todo_lists: [calendar.family]', (config) => ({ ...config, todo_lists: [FAMILY] })],
  ['todo_lists: [{ name }]', (config) => ({ ...config, todo_lists: [{ name: 'x' }] })],
  ['todos: block', (config) => ({ ...config, todos: { show_completed: false } })],
  [
    'toolbar.todos',
    (config) => ({ ...config, toolbar: { ...(config.toolbar as object), todos: true } }),
  ],
  ['overlay.todo_lists', (config) => ({ ...config, overlay: { todo_lists: ['todo.chores'] } })],
  ['overlay.todos', (config) => ({ ...config, overlay: { todos: { allow_delete: false } } })],
  ['overlay.toolbar.todos', (config) => ({ ...config, overlay: { toolbar: { todos: true } } })],
  ['view: todos', (config) => ({ ...config, view: 'todos' })],
  [
    'switcher names todos',
    // In v8's words: a list in v7's could name every layout but Year.
    (config) => ({ ...config, views: ['agenda', 'time_grid', 'month', 'year', 'todos'] }),
  ],
  [
    'todos: policy and lock',
    (config) => ({
      ...config,
      todos: { sidebar: 'open', sidebar_mode: 'today', allow_edit: false },
    }),
  ],
];

/** Storage as a device that has used fifty other cards finds it: the legacy map, full. */
function seededStorage(): Record<string, string> {
  const choices: Record<string, unknown> = {};
  for (let at = 0; at < 50; at += 1) {
    const fingerprint = configFingerprint({
      type: 'custom:calendar-card-pro',
      entities: [`calendar.other_${at}`],
    });
    choices[fingerprint] = {
      view: at % 2 === 0 ? 'month' : 'list',
      hidden: at % 5 === 0 ? [`calendar.other_${at}`] : undefined,
    };
  }
  return { calendar_card_pro_view_choice: JSON.stringify({ version: 1, choices }) };
}

/**
 * Waits for every load of `todos.js` asked for so far, and what the card does once it lands, so a
 * card with lists mounted unrecorded is done with it before anything is recorded again; a slow
 * machine would otherwise land it inside the next record.
 */
async function settleLoads(card: CardUnderTest | null): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card, 0);
}

/**
 * Mounts one case under one variant, acts on it, removes it, and returns its record: the
 * document while drawn, then the activity from mounting to removal.
 */
async function record(
  entry: Case,
  variant: (config: Record<string, unknown>) => Record<string, unknown>,
): Promise<CardRecord> {
  const recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(entry.from ?? NOW);
  EventUtils.clearPageStore();
  onConnection.clear();
  recorder.install({ ...seededStorage(), ...entry.storage });
  const stopDialogs = dialogManager(recorder);
  const stopLayout = entry.layout?.(entry.width);
  const full = (config: Record<string, unknown>) => ({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    ...config,
  });
  try {
    if (entry.afterListCard) {
      recorder.pause();
      const sibling = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      sibling.setConfig(full({ ...entry.config, todo_lists: ['todo.chores'] }));
      sibling.hass = fakeHass(recorder);
      document.body.appendChild(sibling);
      await play(sibling);
      await settleLoads(sibling);
      sibling.remove();
      await play(null, 10_000);
      document.body.replaceChildren();
      recorder.resume();
    }
    let loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    if (entry.reconfiguredFrom) {
      recorder.pause();
      card.setConfig(full(entry.reconfiguredFrom));
      card.hass = fakeHass(recorder);
      document.body.appendChild(card);
      await play(card, 0);
      deliverWidth(card, entry.width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
      await settleLoads(card);
      recorder.resume();
      loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
      card.setConfig(full(variant(entry.config)));
      await play(card);
    } else {
      card.setConfig(full(variant(entry.config)));
      card.hass = fakeHass(recorder);
      document.body.appendChild(card);
      await play(card, 0);
      deliverWidth(card, entry.width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
    }
    const notes: string[] = [];
    if (entry.act) await entry.act(card, notes);
    const dom = [...notes.map((note) => `#act ${note}`), serializeDocument()].join('\n');
    card.remove();
    await play(null);
    document.body.replaceChildren();
    await play(null, 0);
    const loads = vi.mocked(Loader.loadTodos).mock.calls.length - loadsBefore;
    return {
      dom,
      activity: withoutLiveSupport(recorder.activity()),
      loads,
      elementListeners: [...recorder.elementListeners],
      session: [...recorder.sessionCalls],
    };
  } finally {
    stopLayout?.();
    stopDialogs();
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

/** Each case's records so far, by its variants' names, which its record and its control share. */
const taken = new Map<Case, Promise<Map<string, CardRecord>>>();

/**
 * What each variant of a case does, taken once.
 *
 * @param entry - The case
 * @returns The variants' records, in order
 */
function recordsOf(entry: Case): Promise<Map<string, CardRecord>> {
  const take = async () => {
    const records = new Map<string, CardRecord>();
    for (const [name, variant] of VARIANTS) records.set(name, await record(entry, variant));
    return records;
  };
  const records = taken.get(entry) ?? take();
  taken.set(entry, records);
  return records;
}

/**
 * Every variant's record for a case. Each distinct document and each distinct activity is
 * written once, and every variant names the two it produced.
 */
async function recordAll(entry: Case): Promise<string> {
  const doms: string[] = [];
  const activities: string[] = [];
  const index: string[] = [];
  const intern = (list: string[], text: string) => {
    const at = list.indexOf(text);
    if (at !== -1) return at + 1;
    list.push(text);
    return list.length;
  };
  for (const [name, { dom, activity: done }] of await recordsOf(entry)) {
    const activity = JSON.stringify(done, null, 2);
    // The case itself must reach what it acts on; only another layout may miss it.
    if (name === 'no key') expect(dom).not.toMatch(/^#act (nothing matched|no event)/m);
    index.push(`${name}: dom ${intern(doms, dom)}, activity ${intern(activities, activity)}`);
  }
  return [
    `# ${entry.name}`,
    ...index,
    ...doms.map((text, at) => `## dom ${at + 1}\n${text}`),
    ...activities.map((text, at) => `## activity ${at + 1}\n${text}`),
    '',
  ].join('\n');
}

/** What the page's first card did, which the control reads. */
let first: CardRecord;

beforeAll(async () => {
  // A first card warms what the module keeps for the page, so no record depends on being first.
  first = await record(CASES[0], (config) => config);
}, 120_000);

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/**
 * The one case allowed to differ: `reconfigured-from-a-list`, a card whose
 * lists really loaded before its configuration dropped them. A card with lists draws them in a
 * template of its own, so dropping the last list rebuilds the card's DOM once. That is approved,
 * and reversible should a later landing draw lists inside the plain template; every card that
 * never had lists stays byte for byte as recorded.
 *
 * Its record is compared, unchanged, after a rule that allows the rebuild and nothing more:
 *
 * 1. Each style attribute is read as its declarations, sorted. A fresh element writes its styles
 *    in Lit's order and spacing; one updated in place is written back by the CSSOM.
 * 2. Each resize observer is named by the functions that make and stop it rather than by number,
 *    and one stop, make and observe of the head-pin observer and of the month probes' observer
 *    is dropped: the rebuild stops the observers watching the old elements and makes new ones
 *    for the new elements.
 * 3. Each activity record may hold the card letting go of the lists it had, once each and nothing
 *    more, since a card that drops its lists must release their leases or leak their
 *    subscriptions: the list's 5 s linger timer (`releaseList`), the day-boundary timer stopped
 *    with the store's last consumer (`armBoundary`), and the store's `visibilitychange` listener
 *    removed with it. The timers after the linger's are numbered as though it were absent. That
 *    the release then finishes, with nothing of the lists left, is proved apart below.
 * 3a. Likewise, once each, the sidebar it drew letting go of what it held: its measuring observer
 *    disconnected (`sidebar.ts` › `dispose`), and the input-modality listeners it started removed
 *    (`Session.stopModality`). A card that drops its lists with the sidebar open must, or it leaks
 *    them. Activity records that are then byte for byte the same, once rules 2 and 3 have
 *    named each observer by its role, taken out the release and numbered the timers in order, are
 *    one record (`activitiesOnce`): `todos.js` arriving at another moment while the card was set
 *    up numbers the observers apart. Nothing else is ignored, and two records one line apart stay
 *    two, which fails.
 * 4. Three declarations may differ, each exactly once, because happy-dom's CSSOM gets the
 *    in-place path the record took wrong where a browser does not. Measured in this suite, and in
 *    Chromium and WebKit, where a card reconfigured in place, one rebuilt and a fresh one hold the
 *    same declarations and computed styles for all three:
 *    - Lit clears a property it never wrote with `style.opacity = null`, which happy-dom writes
 *      as `opacity: null`;
 *    - happy-dom keeps `height: 760px` when Lit clears it with `style.height = null`;
 *    - happy-dom drops a `color-mix()` background once it writes a style back in place.
 *
 * 5. The one fade's observers (`edge-fade.ts`) are left out: each scroller drawn has one of its own,
 *    so the rebuild makes them again with it. Every other record holds them line for line.
 *
 * Anything else, an element, a text node, a declaration or an observer, fails it.
 */
const REBUILT_ONCE = 'reconfigured-from-a-list';

/** A resize observer's role, by the functions that make and stop it. */
const OBSERVER_ROLES: Readonly<Record<string, string>> = {
  syncHeadPin: 'head pin',
  stopHeadPinObserver: 'head pin',
  watchMonthProbes: 'month probes',
  stopMonthProbes: 'month probes',
};

/** The observers the rebuild makes again, once each. */
const REMADE = ['head pin', 'month probes'];

/** The card letting go of the lists it had: once each in every activity record. */
const RELEASE = [
  /^\s*"#\d+ setTimeout\(5000\) by releaseList @ src\/todos\/store\.ts",?$/,
  /^\s*"clearTimeout\((?:#\d+|unknown)\) by armBoundary @ src\/todos\/store\.ts",?$/,
  /^\s*"document remove visibilitychange by Object\.release @ src\/todos\/store\.ts",?$/,
  /^\s*"ResizeObserver #\d+ disconnect by Object\.dispose @ src\/todos\/sidebar\.ts",?$/,
  /^\s*"document remove keydown true by Session\.stopModality @ src\/todos\/checkoff\.ts",?$/,
  /^\s*"document remove pointerdown true by Session\.stopModality @ src\/todos\/checkoff\.ts",?$/,
];

/**
 * A record without the release's lines, once each in every activity record, its timers numbered
 * again in order of scheduling, and each line without the comma a removed neighbor leaves.
 *
 * @param text - A record
 * @returns The record, or why the release is not as the rule allows
 */
function withoutRelease(text: string): { lines: string[] } | { error: string } {
  const lines: string[] = [];
  let counts: number[] | undefined;
  const sections: number[][] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      counts = line.startsWith('## activity') ? RELEASE.map(() => 0) : undefined;
      if (counts) sections.push(counts);
    }
    const which = RELEASE.findIndex((pattern) => pattern.test(line));
    if (which === -1) {
      lines.push(line);
      continue;
    }
    if (!counts) return { error: `a release line outside an activity record: ${line}` };
    counts[which] += 1;
  }
  const off = sections.find((each) => each.some((count) => count !== 1));
  if (off) return { error: `release lines ${off}` };
  return { lines: renumberTimers(lines) };
}

/**
 * A record's lines with each activity record's timers numbered in order of scheduling, and no
 * closing comma on an activity line. The record's DOM is left exactly as it is.
 *
 * @param lines - The record's lines
 * @returns The lines
 */
function renumberTimers(lines: readonly string[]): string[] {
  let numbers: Map<string, number> | undefined;
  return lines.map((line) => {
    if (line.startsWith('## ')) numbers = line.startsWith('## activity') ? new Map() : undefined;
    if (!numbers) return line;
    const timer =
      /"(?:#(\d+) (?:setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\(|(?:clearTimeout|clearInterval|cancelAnimationFrame|cancelIdleCallback)\(#(\d+)\))/.exec(
        line,
      );
    const id = timer?.[1] ?? timer?.[2];
    let renamed = line;
    if (id !== undefined) {
      if (!numbers.has(id)) numbers.set(id, numbers.size);
      renamed = line.replace(`#${id}`, `#${numbers.get(id)}`);
    }
    return renamed.replace(/,$/, '');
  });
}

/** The declarations happy-dom's in-place path records otherwise: property, recorded, rebuilt. */
const HAPPY_DOM_IN_PLACE: ReadonlyArray<readonly [string, string | undefined, string | undefined]> =
  [
    ['opacity', 'null', undefined],
    ['height', '760px', undefined],
    // Ben's bar, in his Automatic color, the card's second profile's (DESIGN A22).
    ['background-color', undefined, 'color-mix(in srgb, var(--red-color) 20%, transparent)'],
  ];

const OBSERVER_LINE = /ResizeObserver #\d+ (?:created|observe|disconnect).* by \w+\.(\w+) @/;
const STYLE = / style="([^"]*)"/g;

/**
 * A record's lines with each observer of a known role named by it, and without the fade's.
 *
 * @param text - A record
 * @returns Its lines
 */
const namedObservers = (text: string) =>
  text
    .split('\n')
    .filter((line) => !line.includes('@ src/rendering/edge-fade.ts'))
    .map((line) => {
      const role = OBSERVER_ROLES[OBSERVER_LINE.exec(line)?.[1] ?? ''];
      // The comma after a list's line, which the last has not, says nothing of the observer.
      const bare = line.includes('"ResizeObserver #') ? line.replace(/,$/, '') : line;
      return role ? bare.replace(/#\d+/, `[${role}]`) : bare;
    });

/**
 * A record's lines with each activity record written once: equal records merged, and every
 * variant's line naming the one it now has.
 *
 * @param lines - A record's lines
 * @returns Its lines
 */
function activitiesOnce(lines: readonly string[]): string[] {
  const sections: string[][] = [];
  const head: string[] = [];
  for (const line of lines) {
    if (line.startsWith('## ')) sections.push([line]);
    else if (sections.length) sections[sections.length - 1].push(line);
    else head.push(line);
  }
  const bodies: string[] = [];
  const number = new Map<string, number>();
  for (const section of sections) {
    const at = /^## activity (\d+)$/.exec(section[0])?.[1];
    if (at === undefined) continue;
    const body = section.slice(1).join('\n');
    if (!bodies.includes(body)) bodies.push(body);
    number.set(at, bodies.indexOf(body) + 1);
  }
  return [
    ...head.map((line) =>
      line.replace(/, activity (\d+)$/, (_whole, at: string) => `, activity ${number.get(at)}`),
    ),
    ...sections.filter((section) => !section[0].startsWith('## activity')).flat(),
    ...bodies.flatMap((body, at) => [`## activity ${at + 1}`, ...body.split('\n')]),
  ];
}

/**
 * A record with one variant pointed at a copy of its activity record in which one line other
 * than an observer's differs: a delay one millisecond longer.
 *
 * @param lines - A record's lines
 * @param variant - The variant
 * @returns The record's lines
 */
function apartByOneLine(lines: readonly string[], variant: string): string[] {
  const at = lines.findIndex((line) => line.startsWith(`${variant}: `));
  const number = /, activity (\d+)$/.exec(lines[at])![1];
  const start = lines.indexOf(`## activity ${number}`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  const section = lines.slice(start + 1, end === -1 ? undefined : end);
  const changed = section.findIndex((line) =>
    /"#\d+ setTimeout\((\d+)\) by CalendarCard/.test(line),
  );
  expect(changed).toBeGreaterThan(-1);
  const copy = section.map((line, index) =>
    index === changed
      ? line.replace(/setTimeout\((\d+)\)/, (_w, ms: string) => `setTimeout(${Number(ms) + 1})`)
      : line,
  );
  const last = Math.max(...lines.map((line) => Number(/^## activity (\d+)$/.exec(line)?.[1] ?? 0)));
  return [
    ...lines.map((line, index) =>
      index === at ? line.replace(/, activity \d+$/, `, activity ${last + 1}`) : line,
    ),
    `## activity ${last + 1}`,
    ...copy,
  ];
}

/**
 * A style attribute's declarations.
 *
 * @param css - Its text
 * @returns Each property's value
 */
function declarations(css: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const declaration of css.split(';')) {
    const at = declaration.indexOf(':');
    if (at > 0) found.set(declaration.slice(0, at).trim(), declaration.slice(at + 1).trim());
  }
  return found;
}

/**
 * How a rebuilt record differs from its record beyond the rebuild, as the rule above reads it.
 *
 * @param rebuilt - The record taken of the card that had lists
 * @param recorded - The record as written
 * @returns Where it differs beyond the rule, or null where it does not
 */
function beyondRebuild(rebuilt: string, recorded: string): string | null {
  const released = withoutRelease(rebuilt);
  if ('error' in released) return released.error;
  const ours = activitiesOnce(namedObservers(released.lines.join('\n')));
  const kept: string[] = [];
  const remade: string[] = [];
  for (let at = 0; at < ours.length; at += 1) {
    const role = /ResizeObserver \[([^\]]+)\] disconnect/.exec(ours[at])?.[1];
    if (role && ours[at + 1]?.includes(`ResizeObserver [${role}] created`)) {
      remade.push(role);
      at += 1;
      while (ours[at + 1]?.includes(`ResizeObserver [${role}] observe`)) at += 1;
      continue;
    }
    kept.push(ours[at]);
  }
  if ([...remade].sort().join() !== REMADE.join()) return `observers made again: ${remade}`;
  const theirs = namedObservers(renumberTimers(recorded.split('\n')).join('\n'));
  if (kept.length !== theirs.length) return `${kept.length} lines, not ${theirs.length}`;
  const used = HAPPY_DOM_IN_PLACE.map(() => 0);
  for (const [line, mine] of kept.entries()) {
    const written = theirs[line];
    if (mine === written) continue;
    if (mine.replace(STYLE, '') !== written.replace(STYLE, '')) return `line ${line + 1}`;
    const styles = [...mine.matchAll(STYLE)].map((match) => declarations(match[1]));
    const writtenStyles = [...written.matchAll(STYLE)].map((match) => declarations(match[1]));
    for (const [index, style] of styles.entries()) {
      const other = writtenStyles[index];
      for (const property of new Set([...style.keys(), ...other.keys()])) {
        if (style.get(property) === other.get(property)) continue;
        const quirk = HAPPY_DOM_IN_PLACE.findIndex(
          ([name, before, after]) =>
            name === property && before === other.get(property) && after === style.get(property),
        );
        if (quirk === -1) return `line ${line + 1}: ${property}`;
        used[quirk] += 1;
      }
    }
  }
  return used.every((count) => count === 1) ? null : `happy-dom differences used ${used}`;
}

describe('a card without a to-do list', () => {
  for (const entry of CASES) {
    // Thirteen mounts each, so a machine busy with other runs needs more than the default.
    it(`records the same: ${entry.name}`, { timeout: 120_000 }, async () => {
      const load = vi.mocked(Loader.loadTodos);
      const before = load.mock.results.length;
      const path = `./__snapshots__/todo-zero-impact/${entry.name}.txt`;
      const text = await recordAll(entry);
      if (entry.name === REBUILT_ONCE) {
        const recorded = readFileSync(new URL(path, import.meta.url), 'utf8');
        expect(text, 'the rebuild is gone: compare this case strictly').not.toBe(recorded);
        expect(beyondRebuild(text, recorded)).toBeNull();
        // The rule rejects anything else: an element, a text node, a declaration, an observer.
        const lines = text.split('\n');
        const card = lines.findIndex((line) => line.includes('<ha-card'));
        const words = lines.findIndex((line, at) => at > card && /^\s+"[^"]+"$/.test(line));
        const planted = [
          [...lines.slice(0, card + 1), '<span class="planted"></span>', ...lines.slice(card + 1)],
          lines.map((line, at) => (at === words ? line.replace(/"$/, ' planted"') : line)),
          lines.map((line, at) =>
            at === card ? line.replace('style="', 'style="color:red;') : line,
          ),
          lines.flatMap((line) =>
            line.includes('ResizeObserver #0 disconnect')
              ? ['"ResizeObserver #9 created by ScrollController.syncHeadPin @ x",', line]
              : [line],
          ),
          // A second linger timer, where the release allows one per record.
          lines.flatMap((line) =>
            RELEASE[0].test(line) ? [line, line.replace(/#\d+/, '#99')] : [line],
          ),
          // A second removal of the sidebar's modality listener, where it is allowed once.
          lines.flatMap((line) => (RELEASE[4].test(line) ? [line, line] : [line])),
          // Two variants one line apart beyond their observers' numbers, which are never merged.
          apartByOneLine(lines, 'todo_lists: []'),
        ];
        for (const change of planted)
          expect(beyondRebuild(change.join('\n'), recorded)).not.toBeNull();
      } else {
        await expect(text).toMatchFileSnapshot(path);
      }
      const loaded = load.mock.results.slice(before);
      if (entry.afterListCard || entry.reconfiguredFrom) {
        // The card with lists before it really had the runtime, so its leaving is what is proved.
        expect(loaded.length).toBeGreaterThan(0);
        for (const result of loaded) await expect(result.value).resolves.toHaveProperty('store');
      } else {
        expect(loaded).toEqual([]);
      }
    });
  }
});

type Lay = (config: Record<string, unknown>) => Record<string, unknown>;

/** The laid-out times a wall display goes through with nobody at it, which no record above holds. */
const UNATTENDED: ReadonlyArray<Case> = [
  {
    name: 'past-midnight',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    from: new Date('2026-06-17T23:59:50Z'),
    act: async (card, notes) => {
      await play(card, 15_000);
      notes.push(`now ${new Date().toISOString()}`);
    },
  },
  {
    // An hour goes by, the tab is hidden and shown, and Home Assistant restarts.
    name: 'an-hour-later',
    config: { view: 'list', days_to_show: 3, toolbar: TOOLBAR },
    width: 800,
    act: async (card, notes) => {
      for (let minute = 0; minute < 60; minute += 1) {
        vi.advanceTimersByTime(60_000);
        await settle([card], 1);
      }
      for (const state of ['hidden', 'visible']) {
        const tab = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state as never);
        const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(state === 'hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        await play(card);
        tab.mockRestore();
        hidden.mockRestore();
      }
      for (const event of ['disconnected', 'ready']) {
        const listeners = [...(onConnection.get(event) ?? [])];
        for (const listener of listeners) listener();
        await play(card);
      }
      notes.push('an hour, a hidden tab and a restart');
    },
  },
];

/**
 * A variant's card without its to-do options, where that is not the case's own card: the two have to
 * differ in to-do options alone, or a default that changes tells them apart. A layout named `todos`
 * names none on a card without lists, which then opens in the default one or in List; a list of layouts
 * asks for each by itself; and an empty block is still a block.
 */
const WITHOUT_TODOS: Readonly<Record<string, ReadonlyArray<Lay>>> = {
  'toolbar.todos': [(config) => ({ ...config, toolbar: { ...(config.toolbar as object) } })],
  'overlay.todo_lists': [(config) => ({ ...config, overlay: {} })],
  'overlay.todos': [(config) => ({ ...config, overlay: {} })],
  'overlay.toolbar.todos': [(config) => ({ ...config, overlay: { toolbar: {} } })],
  'view: todos': [
    ({ view: _view, ...config }) => config,
    (config) => ({ ...config, view: 'list' }),
  ],
  'switcher names todos': [
    (config) => ({ ...config, views: ['agenda', 'time_grid', 'month', 'year'] }),
  ],
};

/**
 * Every kind of to-do option a card with profiles takes, at once, and the same blocks without them.
 * Its lists stand in its profiles, so a `todo_lists:` of its own is an older card's key: it has the
 * card upgraded as it is read, which looks its choices up under the older name as well.
 */
const everyTodoOption: Lay = (config) => ({
  ...config,
  todos: { sidebar: 'open', sidebar_mode: 'today', show_completed: true, view_in: 'full_size' },
  toolbar: { ...(config.toolbar as object), todos: true },
  overlay: { todo_lists: ['todo.chores'], todos: { sidebar: 'open' }, toolbar: { todos: true } },
});
const everyBlockEmpty: Lay = (config) => ({
  ...config,
  toolbar: { ...(config.toolbar as object) },
  overlay: { toolbar: {} },
});

/** Shapes of a card without lists that hold its calendars and people as profiles. */
const PROFILES: ReadonlyArray<readonly [string, unknown[]]> = [
  ['one profile', [{ id: 'anna', name: 'Team TODO', calendars: [ANNA, BEN] }]],
  [
    'someone who holds nothing',
    [
      { id: 'anna', calendars: [ANNA, BEN] },
      { id: 'leo', person: 'person.leo' },
    ],
  ],
];
const inProfiles =
  (profiles: unknown[]): Lay =>
  (config) => ({ ...config, entities: undefined, config_version: 7, profiles });

/**
 * The control that outlives the records above (`tests/helpers/no-list-control.ts`): once a release
 * changes how every card draws, the records say what changed, and this goes on saying that none of
 * it is to-do work. It compares the cards of one build with each other and stores nothing.
 */
describe('a card without a to-do list, against the same build', () => {
  const seeded = new Set(
    Object.keys(
      (JSON.parse(seededStorage().calendar_card_pro_view_choice) as { choices: object }).choices,
    ),
  );
  /** The seams' style sheet, as a document's record names one. */
  const seams = () => {
    const host = document.body.appendChild(document.createElement('div'));
    adoptTodoSeams(host.attachShadow({ mode: 'open' }));
    const [, name] = /#adopted (.+)/.exec(serializeNodes([host]))!;
    host.remove();
    return name;
  };
  const plain: Lay = (config) => config;

  /**
   * What the control has against one case, in words: to-do work in any card, and a card that differs
   * from the one without its to-do options. That one is mounted only where the card differs from the
   * case's own as well, since a card that is the plain one reacted to nothing.
   */
  async function against(entry: Case, records: Map<string, CardRecord>): Promise<string[]> {
    const sheet = seams();
    const found: string[] = [];
    const work = (name: string, each: CardRecord) =>
      found.push(...todoWork(each, sheet, entry).map((line) => `${name}: ${line}`));
    const compare = async (
      name: string,
      own: CardRecord,
      each: CardRecord,
      without: ReadonlyArray<Lay> = [],
    ) => {
      work(name, each);
      let apart = difference(own, each, seeded);
      for (const like of without) {
        if (apart) apart = difference(await record(entry, like), each, seeded);
      }
      if (apart) found.push(`${name}: ${apart}`);
    };
    const card = records.get('no key')!;
    for (const [name, each] of records) await compare(name, card, each, WITHOUT_TODOS[name]);
    for (const [name, profiles] of PROFILES) {
      const own = inProfiles(profiles);
      const held = await record(entry, own);
      work(name, held);
      await compare(
        `${name}, every to-do option`,
        held,
        await record(entry, (config) => own(everyTodoOption(config))),
        [(config) => own(everyBlockEmpty(config))],
      );
    }
    return found;
  }

  for (const each of [...CASES.filter(({ name }) => name !== REBUILT_ONCE), ...UNATTENDED]) {
    it(`does no to-do work: ${each.name}`, { timeout: 120_000 }, async () => {
      expect(await against(each, await recordsOf(each))).toEqual([]);
    });
  }

  it('does no to-do work as the first card on the page', () => {
    expect(todoWork(first, seams())).toEqual([]);
  });

  it(
    'does no more once its last list is gone than let go of it',
    { timeout: 120_000 },
    async () => {
      const records = await recordsOf(CASES.find(({ name }) => name === REBUILT_ONCE)!);
      const sheet = seams();
      for (const [name, each] of records) {
        const work = todoWork(each, sheet).map((line) => line.replace(/^an? \w+: (.*)$/, '"$1"'));
        // Each line of the release once, as the rule at its record allows, and nothing beside them.
        expect(
          work.filter((line) => !RELEASE.some((allowed) => allowed.test(line))),
          name,
        ).toEqual([]);
        expect(
          RELEASE.map((allowed) => work.filter((line) => allowed.test(line)).length),
          name,
        ).toEqual(RELEASE.map(() => 1));
      }
    },
  );

  /**
   * What the card's own file loads of `src/todos/`, all of it data and small helpers it shares with
   * `todos.js`: ids, colors, a label's parts, who a lane is for, whether two names are one,
   * the kit's version, the sidebar's width. A module more here is one every dashboard loads, so add it only where it holds no to-do
   * work; and an import by a URL more is a way round the loader the ledger counts.
   */
  it('loads nothing of the to-dos’ but what the card shares with them', () => {
    expect(cardModules(process.cwd())).toEqual({
      todos: [
        'src/todos/avatar.ts',
        'src/todos/colors.ts',
        'src/todos/id.ts',
        'src/todos/kit.ts',
        'src/todos/label-parts.ts',
        'src/todos/lane-owners.ts',
        // Compares two names, so an event's and a to-do's name says whose it is once. Pure functions.
        'src/todos/names.ts',
        'src/todos/sidebar-width.ts',
      ],
      byUrl: [
        'src/calendar-card-pro.ts',
        'src/translations/language-file.ts',
        // What a press opens, on every card (`dialogs.js`), and Year where it is opened (`year.js`).
        'src/utils/kit-file.ts',
        'src/utils/todos-loader.ts',
        'src/utils/zone-loader.ts',
      ],
    });
  });

  it('would see a module of the to-dos’ however it is reached', () => {
    const root = mkdtempSync(join(tmpdir(), 'no-list-control-'));
    const files = {
      'calendar-card-pro.ts': `import type { A } from './todos/types';
        import { type B } from './todos/types-too'; export * from './neutral';
        export const later = () => import('./todos/later');`,
      'neutral.ts': `import './todos'; export const load = (url: string) => import(url);`,
      'todos/index.ts': `import { type C, d } from './store';`,
      'todos/store.ts': '',
      'todos/later.ts': '',
      'todos/types.ts': '',
      'todos/types-too.ts': '',
    };
    try {
      for (const [name, text] of Object.entries(files)) {
        const path = join(root, 'src', name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      }
      expect(cardModules(root)).toEqual({
        todos: ['src/todos/index.ts', 'src/todos/later.ts', 'src/todos/store.ts'],
        byUrl: ['src/neutral.ts'],
      });
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  /**
   * Callers a list card brings that work for more than to-dos: the hold on the first draw, which a
   * language's and a time zone's file take too, and Grid watching the size of the blocks it draws
   * again, whichever function and class does that.
   */
  const SHARED =
    /^(?:\(anonymous\)|release) @ src\/calendar-card-pro\.ts$|\b_(?:un)?observe\w* @ src\/(?!todos)/;
  const callers = ({ activity, elementListeners }: CardRecord) =>
    [...activity.timers, ...activity.observers, ...activity.listeners, ...elementListeners].filter(
      callerOf,
    );

  it('would see a list’s work, all but a request, by the function that does it', async () => {
    const sheet = seams();
    const kinds = new Set<string>();
    for (const name of ['list-toolbar-default', 'month-wide', 'grid']) {
      const entry = CASES.find((each) => each.name === name)!;
      const card = await record(entry, plain);
      const withList = await record(entry, (config) => ({
        ...config,
        todo_lists: ['todo.chores'],
      }));
      const work = todoWork(withList, sheet);
      for (const kind of TODO_TRACES) {
        if (work.some((line) => line.startsWith(`${kind}: `))) kinds.add(kind);
      }
      // Whatever else a list brings is named for what it does, or the ledger would miss it.
      const had = new Set(callers(card).map(callerOf));
      const unnamed = callers(withList)
        .filter((line) => !byTodos(line))
        .map((line) => callerOf(line)!)
        .filter((caller) => !had.has(caller) && !SHARED.test(caller));
      expect(
        [...new Set(unnamed)],
        `${name}: name it for what it does, or add it to TODO_CALLERS or SHARED`,
      ).toEqual([]);
    }
    // `todos.js` is fetched by an import, which the loads count; a fetch is planted below.
    expect(TODO_TRACES.filter((kind) => !kinds.has(kind))).toEqual(['a request']);
  }, 60_000);

  // With what these tests turn on and off written out, so no default is theirs.
  const list = CASES.find(({ name }) => name === 'list-toolbar-default')!;
  const entry: Case = { ...list, config: { ...list.config, show_location: true } };
  type Card = HTMLElement & {
    hass: Types.Hass;
    setConfig(config: Record<string, unknown>): void;
    updated(...args: unknown[]): void;
    _loadTodos(): void;
  };
  const prototype = () => customElements.get('calendar-card-pro-dev')!.prototype as Card;
  /** Has every card do something more once it is first drawn. */
  const plant = (stray: (card: Card) => unknown) => {
    const { updated } = prototype();
    const planted = new WeakSet<Card>();
    vi.spyOn(prototype(), 'updated').mockImplementation(function (this: Card, ...args) {
      updated.apply(this, args);
      if (planted.has(this)) return;
      planted.add(this);
      stray(this);
    });
  };
  const subscribe = ({ hass }: Card) =>
    hass
      .connection!.subscribeMessage(() => {}, {
        type: 'todo/item/subscribe',
        entity_id: 'todo.chores',
      })
      .catch(() => {});
  const [midnight, later] = UNATTENDED;

  // None is planted under a to-do's name or in a to-do's file, so the boundaries alone find them:
  // that is how a function that was renamed or moved is still found.
  it.each<[string, (typeof TODO_TRACES)[number], (card: Card) => unknown, Case?]>([
    ['a subscription', 'a message', subscribe],
    ['a service', 'a message', ({ hass }) => hass.callService('todo', 'get_items', {})],
    ['a fetch', 'a request', () => fetch('/hacsfiles/calendar-card-pro/todos.js').catch(() => {})],
    ['a load', 'loads todos.js', (card) => card._loadTodos()],
    ['a load’s timer', 'a timer', (card) => card._loadTodos()],
    ['a list read by its id', 'a read of hass', ({ hass }) => hass.states['todo.chores']],
    [
      'a walk for lists',
      'a read of hass',
      ({ hass }) => Object.keys(hass.states).filter((id) => id.startsWith('todo.')),
    ],
    ['a list asked for', 'a read of hass', ({ hass }) => 'todo.chores' in hass.states],
    ['a read key', 'storage', () => localStorage.getItem('calendar_card_pro_todo_choice')],
    ['a session’s key', 'storage', () => sessionStorage.setItem('calendar_card_pro_todo', '1')],
    [
      'a list under a neutral key',
      'storage',
      () => localStorage.setItem('seen', '{"todo.chores":1}'),
    ],
    ['a class', 'an element', (card) => card.classList.add('todos-shown')],
    [
      'an empty wrapper',
      'an element',
      (card) =>
        card.shadowRoot!.appendChild(document.createElement('div')).setAttribute('id', 'todos'),
    ],
    ['the seams’ sheet', 'a style sheet', (card) => adoptTodoSeams(card.shadowRoot!)],
    [
      'a neutral timer that subscribes at midnight',
      'a message',
      (card) => setTimeout(() => subscribe(card), 11_000),
      midnight,
    ],
    [
      'a neutral timer that subscribes much later',
      'a message',
      (card) => setTimeout(() => subscribe(card), 30 * 60_000),
      later,
    ],
    [
      'a subscription once Home Assistant is back',
      'a message',
      (card) => card.hass.connection!.addEventListener!('ready', () => subscribe(card)),
      later,
    ],
    [
      'a subscription once the tab is shown',
      'a message',
      (card) =>
        document.addEventListener('visibilitychange', () => document.hidden || subscribe(card), {
          once: false,
        }),
      later,
    ],
  ])('finds stray to-do work every card does alike: %s', async (_name, kind, stray, at = entry) => {
    const sheet = seams();
    plant(stray);
    const card = await record(at, plain);
    const named = await record(at, (config) => ({ ...config, todo_lists: [] }));
    await settleLoads(null);
    expect(todoWork(card, sheet).filter((line) => line.startsWith(`${kind}: `))).not.toEqual([]);
    // Alike on both, so comparing them says nothing: that is what the ledger is for.
    expect(todoWork(named, sheet)).toEqual(todoWork(card, sheet));
  });

  /** Changes the configuration of every card on its way in. */
  const rewrite = (change: Lay) => {
    const { setConfig } = prototype();
    return vi.spyOn(prototype(), 'setConfig').mockImplementation(function (this: Card, config) {
      setConfig.call(this, change(config));
    });
  };

  it('finds a card that reacts to a to-do line and names no to-do', async () => {
    rewrite((config) => (config.todos ? { ...config, show_location: false } : config));
    const card = await record(entry, plain);
    const named = await record(entry, (config) => ({ ...config, todos: { sidebar: 'open' } }));
    expect(todoWork(named, seams())).toEqual([]);
    expect(difference(card, named, seeded)).toMatch(/^line \d+: /);
  });

  it('finds an unmarked wrapper drawn for a to-do line, which every card alike would hide', async () => {
    const wrap = (card: Card) => card.shadowRoot!.appendChild(document.createElement('div'));
    let named = false;
    plant((card) => named && wrap(card));
    const card = await record(entry, plain);
    named = true;
    const other = await record(entry, (config) => ({ ...config, todos: { sidebar: 'open' } }));
    expect(todoWork(other, seams())).toEqual([]);
    expect(difference(card, other, seeded)).toMatch(/^line \d+: /);
    // Drawn on both, it is out of the control's reach: no line of either is a to-do's.
    expect(difference(await record(entry, plain), other, seeded)).toBeUndefined();
  });

  it('hears a listener the card adds to an element, which its records leave out', async () => {
    const grid = CASES.find(({ name }) => name === 'grid')!;
    const { elementListeners } = await record(grid, plain);
    expect(elementListeners).toContainEqual(expect.stringMatching(/ add \w+ by .+ @ src\//));
  });

  it('takes nothing a card says for a to-do', async () => {
    plant((card) => {
      const button = card.shadowRoot!.appendChild(document.createElement('button'));
      button.setAttribute('aria-label', 'Team TODO');
      button.setAttribute('title', 'todo');
      button.setAttribute('data-calendar', 'profile:team-todo');
      button.textContent = 'TODO';
    });
    const card = await record(entry, (config) => ({ ...config, title: 'Team TODO' }));
    expect(card.dom).toContain('aria-label="Team TODO"');
    expect(todoWork(card, seams())).toEqual([]);
  });

  /** Every variant of a case, taken again under what a test changed. */
  const takenNow = async (each: Case) => {
    const records = new Map<string, CardRecord>();
    for (const [name, variant] of VARIANTS) records.set(name, await record(each, variant));
    return records;
  };

  it.each<[string, Lay, Lay]>([
    [
      'locations',
      (config) => ({ show_location: true, ...config }),
      (config) => ({ show_location: false, ...config }),
    ],
    [
      'the switcher’s layouts',
      (config) => ({
        ...config,
        toolbar: {
          view_switcher_layouts: ['list', 'column', 'grid', 'month'],
          ...(config.toolbar as object),
        },
      }),
      (config) => ({
        ...config,
        toolbar: {
          view_switcher_layouts: ['list', 'column', 'month'],
          ...(config.toolbar as object),
        },
      }),
    ],
    [
      'the layout',
      (config) => ({ view: 'list', ...config }),
      (config) => ({ view: 'month', ...config }),
    ],
  ])(
    'stays usable once a default changes for every card: %s',
    { timeout: 120_000 },
    async (_name, was, is) => {
      // The case as someone writes it who leaves each of these to its default.
      const [withoutLayout] = WITHOUT_TODOS['view: todos'];
      const each: Case = { ...list, config: withoutLayout(list.config) };
      const earlier = rewrite(was);
      const before = await record(each, plain);
      earlier.mockRestore();
      rewrite(is);
      const records = await takenNow(each);
      // The records above would all be new ones; the control has nothing to say about it.
      expect(difference(before, records.get('no key')!, seeded)).toBeDefined();
      expect(await against(each, records)).toEqual([]);
    },
  );
});

/**
 * What `src/todos/` holds from the moment this is called: its timers still pending, and its
 * listeners on the document and the window. The card's own code schedules no to-do timer, so
 * this is everything to-dos can leave running.
 *
 * @returns The two, and a way to stop watching
 */
function watchTodos() {
  const timers = new Map<unknown, string>();
  const listeners: Array<{ target: string; type: string; listener: unknown; caller: string }> = [];
  const restores: Array<() => void> = [];
  const ours = (caller: string) => caller.includes('@ src/todos/');
  // Every resize observer, what it watches, and whether `src/todos/` made it; a width is
  // delivered to those watching an element, as the dashboard would.
  const observers = new Set<{
    callback: (entries: unknown[], observer: unknown) => void;
    watching: Set<unknown>;
    caller: string;
    self: unknown;
  }>();
  for (const scope of [...new Set([globalThis, window])] as Array<Record<string, unknown>>) {
    const Real = scope.ResizeObserver;
    scope.ResizeObserver = class {
      private readonly watching = new Set<unknown>();
      constructor(callback: (entries: unknown[], observer: unknown) => void) {
        observers.add({ callback, watching: this.watching, caller: callerInSrc(), self: this });
      }
      observe(target: Element) {
        this.watching.add(target);
      }
      unobserve(target: Element) {
        this.watching.delete(target);
      }
      disconnect() {
        this.watching.clear();
      }
    };
    restores.push(() => {
      scope.ResizeObserver = Real;
    });
  }
  for (const scope of [...new Set([globalThis, window])] as Array<Record<string, unknown>>) {
    for (const [schedule, clear] of [
      ['setTimeout', 'clearTimeout'],
      ['setInterval', 'clearInterval'],
      ['requestAnimationFrame', 'cancelAnimationFrame'],
    ] as const) {
      const realSchedule = scope[schedule] as (...args: unknown[]) => unknown;
      const realClear = scope[clear] as (...args: unknown[]) => unknown;
      scope[schedule] = function (this: unknown, callback: unknown, ...rest: unknown[]) {
        const caller = callerInSrc();
        if (!ours(caller) || typeof callback !== 'function')
          return realSchedule.call(this, callback, ...rest);
        let id: unknown;
        const fired = (...args: unknown[]) => {
          if (schedule !== 'setInterval') timers.delete(id);
          return (callback as (...a: unknown[]) => unknown)(...args);
        };
        id = realSchedule.call(this, fired, ...rest);
        timers.set(id, `${schedule} by ${caller}`);
        return id;
      };
      scope[clear] = function (this: unknown, id: unknown) {
        timers.delete(id);
        return realClear.call(this, id);
      };
      restores.push(() => {
        scope[schedule] = realSchedule;
        scope[clear] = realClear;
      });
    }
  }
  for (const [name, target] of [
    ['document', document],
    ['window', window],
  ] as const) {
    const add = target.addEventListener;
    const remove = target.removeEventListener;
    target.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      const caller = callerInSrc();
      if (ours(caller)) listeners.push({ target: name, type: args[0], listener: args[1], caller });
      return add.apply(this, args);
    } as typeof add;
    target.removeEventListener = function (this: EventTarget, ...args: Parameters<typeof remove>) {
      const at = listeners.findIndex(
        (each) => each.target === name && each.type === args[0] && each.listener === args[1],
      );
      if (at !== -1) listeners.splice(at, 1);
      return remove.apply(this, args);
    } as typeof remove;
    restores.push(() => {
      target.addEventListener = add;
      target.removeEventListener = remove;
    });
  }
  return {
    timers: () => [...timers.values()],
    listeners: () => listeners.map(({ target, type, caller }) => `${target} ${type} by ${caller}`),
    observers: () =>
      [...observers]
        .filter(({ watching, caller }) => watching.size > 0 && ours(caller))
        .map(({ caller }) => `ResizeObserver by ${caller}`),
    deliverWidth: (element: Element, width: number, height = 600) => {
      for (const { callback, watching, self } of observers) {
        if (!watching.has(element)) continue;
        const box = [{ inlineSize: width, blockSize: height }];
        callback(
          [
            {
              target: element,
              contentRect: { width, height, top: 0, left: 0, right: width, bottom: height },
              borderBoxSize: box,
              contentBoxSize: box,
            },
          ],
          self,
        );
      }
    },
    stop: () => restores.reverse().forEach((restore) => restore()),
  };
}

/**
 * The Day Panel's day line (`DayPanelSource.dayLine`) on a card without lists: none, and nothing of
 * Home Assistant read to say so. A card without lists opens the panel from Grid's "+N more", which
 * these cards' events never fill, so it is opened as that "+N more" opens it, through the card's
 * own opener; List and Columns, which draw no "+N more" (backlog item 524), the same way. Month's
 * is the record `day-panel-open`.
 */
describe('the Day Panel’s day line on a card without lists', () => {
  it.each([
    // With the toolbar's layouts, Month among them, so the card's own configuration reads the
    // first weekday each time it is asked for (`effectiveConfig`), as the records' cards do.
    ['grid', { view: 'grid', days_to_show: 3, toolbar: TOOLBAR }, 900],
    ['list', { view: 'list', days_to_show: 3, toolbar: TOOLBAR }, 800],
    ['column', { view: 'column', days_to_show: 3, toolbar: TOOLBAR }, 900],
  ])('draws none, and reads nothing to say so, opened from %s', async (_view, config, width) => {
    const recorder = new Recorder();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    EventUtils.clearPageStore();
    recorder.install(seededStorage());
    const stopDialogs = dialogManager(recorder);
    try {
      const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
      card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA, BEN], ...config });
      card.hass = fakeHass(recorder);
      document.body.appendChild(card);
      await play(card, 0);
      deliverWidth(card, width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
      const opener = card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void };
      opener._openDayPanel(new Date(2026, 5, 18), card.shadowRoot!.querySelector('ha-card')!);
      await play(card);
      const panel = document.body.querySelector<HTMLElement>(DAY_PANEL_TAG)!;
      expect(panel.shadowRoot!.querySelector('.day-panel-rows')).not.toBeNull();
      expect(panel.shadowRoot!.querySelector('.day-line')).toBeNull();
      // The panel asks each time it draws; the answer reads nothing, so it adds no read to those
      // the card made before it had a day line to answer for.
      const source = (panel as unknown as { _params: { source: DayPanelSource } })._params.source;
      recorder.hassReads.clear();
      expect(source.dayLine?.()).toBe(false);
      expect(Object.fromEntries(recorder.hassReads)).toEqual({});
      card.remove();
      await play(null);
    } finally {
      stopDialogs();
      document.body.replaceChildren();
      recorder.uninstall();
      vi.useRealTimers();
    }
  });
});

describe('a card that dropped its lists', () => {
  it('lets go of every one once the linger ends', { timeout: 60_000 }, async () => {
    const entry = CASES.find((each) => each.name === REBUILT_ONCE)!;
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    EventUtils.clearPageStore();
    const watch = watchTodos();
    const todo = fakeTodoHass({ lists: { 'todo.chores': '1' } });
    // The calendar side keeps a `ready` listener per connection for good (live-calendars.ts), so
    // the connection's listeners are told apart by who added them.
    const addedBy = new Map<unknown, string>();
    const addOn = todo.connection.addEventListener;
    todo.connection.addEventListener = (type, listener) => {
      addedBy.set(listener, callerInSrc());
      addOn(type, listener);
    };
    const onConnection = () =>
      [...todo.listeners.ready, ...todo.listeners.disconnected]
        .map((listener) => addedBy.get(listener) ?? '')
        .filter((caller) => caller.includes('@ src/todos/'));
    const calendar = (id: string, name: string) => ({
      entity_id: id,
      state: 'off',
      attributes: { friendly_name: name },
      last_changed: '2026-06-17T08:00:00Z',
      last_updated: '2026-06-17T08:00:00Z',
    });
    const hass = {
      ...todo.hass,
      states: { ...todo.hass.states, [ANNA]: calendar(ANNA, 'Anna'), [BEN]: calendar(BEN, 'Ben') },
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      language: 'en',
      config: { country: 'DE', time_zone: 'UTC', version: '2026.11.0' },
      themes: { darkMode: false },
      user: { id: 'u-anna', is_admin: true },
      entities: {},
      devices: {},
      areas: {},
      callApi: () => Promise.resolve([]),
      localize: (key: string) => STRINGS[key] ?? '',
      formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
    } as unknown as Types.Hass;
    const full = (config: Record<string, unknown>) => ({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, BEN],
      ...config,
    });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    try {
      card.setConfig(full(entry.reconfiguredFrom!));
      card.hass = hass;
      document.body.appendChild(card);
      await play(card, 0);
      watch.deliverWidth(card, entry.width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await play(card);
      await settleLoads(card);
      todo.push('todo.chores', [pushed('w1', 'Water the plants')]);
      await play(card);
      // The list is really held: subscribed, watched for the connection and the tab, timed.
      expect(todo.live('todo.chores')).toHaveLength(1);
      expect(onConnection().length).toBeGreaterThan(0);
      expect(watch.listeners()).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^document visibilitychange by .* @ src\/todos\/store\.ts$/),
        ]),
      );
      expect(watch.timers().length).toBeGreaterThan(0);
      // Its sidebar is drawn: measured by an observer, and watching how input arrives (spec §6.6).
      expect(watch.observers()).toEqual([
        expect.stringMatching(/^ResizeObserver by .* @ src\/todos\/sidebar\.ts$/),
      ]);
      expect(watch.listeners()).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^document keydown by .* @ src\/todos\/checkoff\.ts$/),
          expect.stringMatching(/^document pointerdown by .* @ src\/todos\/checkoff\.ts$/),
        ]),
      );

      card.setConfig(full(entry.config));
      await play(card);
      // Released, and lingering: the release has started and not yet finished.
      expect(watch.timers()).toContain('setTimeout by releaseList @ src/todos/store.ts');
      expect(todo.live('todo.chores')).toHaveLength(1);

      await play(card, LINGER + 1000);
      expect(watch.timers()).toEqual([]);
      expect(watch.listeners()).toEqual([]);
      expect(watch.observers()).toEqual([]);
      expect(todo.live('todo.chores')).toEqual([]);
      expect(onConnection()).toEqual([]);
    } finally {
      card.remove();
      await play(null, 0);
      watch.stop();
      document.body.replaceChildren();
      vi.useRealTimers();
    }
  });
});

/**
 * A card's activity without what `live-calendars.ts` reads, once per connection, to find whether
 * this browser remembers that Home Assistant pushes calendar changes: `hass.auth` and
 * `hass.config.version` (one read of `config` with it), and one `getItem` of its key. Every card
 * reads them, with lists or without, and the records were taken before. Each is left out once and
 * only where it was read exactly once, so a second read, or a write of the key, still differs.
 *
 * @param activity - The record
 * @returns The record without those reads
 */
function withoutLiveSupport(activity: Activity): Activity {
  const reads = { ...activity.hassReads };
  if (reads.auth === 1 && reads['config.version'] === 1 && reads.config > 0) {
    delete reads.auth;
    delete reads['config.version'];
    reads.config -= 1;
  }
  const storage = [...activity.storage];
  const read = `getItem ${LIVE_SUPPORT_STORAGE_KEY}`;
  if (storage.filter((call) => call === read).length === 1)
    storage.splice(storage.indexOf(read), 1);
  return { ...activity, hassReads: reads, storage };
}

/** The card the editor is opened on, before each variant is laid over it. */
const EDITOR_CONFIG = {
  type: 'custom:calendar-card-pro',
  entities: [ANNA, { entity: BEN, accent_color: '#64b5f6' }],
  view: 'list',
  title: 'Family',
  toolbar: { show: true },
};

/** The editor's tag here, its own so no other test's is reused. */
const EDITOR_TAG = 'calendar-card-pro-zero-impact-editor';

/** The editor, as the proof drives it. */
interface EditorUnderTest extends HTMLElement {
  hass: Types.Hass;
  setConfig(config: unknown): void;
  readonly updateComplete: Promise<unknown>;
}

/** Presses one of the editor's own controls, named by its `data-focus`. */
async function pressEditor(editor: EditorUnderTest, focus: string): Promise<boolean> {
  const control = editor.shadowRoot?.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
  control?.click();
  await play(null, 100);
  return control !== null && control !== undefined;
}

/** Back to the overview, as a user goes: Back until there is none. */
async function editorOverview(editor: EditorUnderTest): Promise<void> {
  for (let guard = 0; guard < 4; guard += 1) {
    if (!(await pressEditor(editor, 'back-top'))) return;
  }
}

/** The `data-focus` keys of the rows drawn now that start with `prefix`. */
function rows(editor: EditorUnderTest, prefix: string): string[] {
  return [...(editor.shadowRoot?.querySelectorAll(`[data-focus^="${prefix}"]`) ?? [])].map((row) =>
    row.getAttribute('data-focus')!,
  );
}

/**
 * Every place the editor shows for one configuration: its overview, every page its overview
 * lists, the starting layout's page and each topic page under it, and each calendar's page, as a
 * user reaches them. Each place's record is the document while it shows.
 */
async function recordEditor(
  variant: (config: Record<string, unknown>) => Record<string, unknown>,
): Promise<{ places: Map<string, string>; activity: string; record: CardRecord }> {
  const recorder = new Recorder();
  const loadsBefore = vi.mocked(Loader.loadTodos).mock.calls.length;
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  recorder.install(seededStorage());
  const places = new Map<string, string>();
  const take = (place: string) =>
    places.set(place, serializeDocument({ 'ha-form': ['schema', 'data'] }));
  try {
    if (!customElements.get(EDITOR_TAG)) {
      customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});
    }
    const editor = document.createElement(EDITOR_TAG) as unknown as EditorUnderTest;
    editor.hass = fakeHass(recorder);
    editor.setConfig(variant(structuredClone(EDITOR_CONFIG)));
    document.body.appendChild(editor);
    await play(null);
    take('overview');
    for (const row of rows(editor, 'nav:')) {
      await pressEditor(editor, row);
      take(`page ${row.slice('nav:'.length)}`);
      await editorOverview(editor);
    }
    for (const layout of rows(editor, 'layout:').slice(0, 1)) {
      await pressEditor(editor, layout);
      take(`layout ${layout.slice('layout:'.length)}`);
      for (const topic of rows(editor, 'nav:')) {
        await pressEditor(editor, topic);
        take(`layout ${layout.slice('layout:'.length)} / ${topic.slice('nav:'.length)}`);
        await editorOverview(editor);
        await pressEditor(editor, layout);
      }
      await editorOverview(editor);
    }
    // Each profile's page, and each calendar entry's from it, as the landing reaches them.
    for (const row of rows(editor, 'profile-row:')) {
      await pressEditor(editor, row);
      take(`profile ${row.slice('profile-row:'.length)}`);
      for (const child of rows(editor, 'child:entry:')) {
        await pressEditor(editor, child);
        take(`calendar ${child.slice('child:entry:'.length)}`);
        await editorOverview(editor);
        await pressEditor(editor, row);
      }
      await editorOverview(editor);
    }
    // A few edits, as a user makes them, so what the editor writes is recorded too: the title, and
    // the toolbar off and on again, which the toolbar's minimization answers.
    editor.addEventListener('config-changed', (event) =>
      recorder.message(
        `config-changed ${JSON.stringify((event as CustomEvent<{ config: unknown }>).detail.config)}`,
      ),
    );
    await pressEditor(editor, 'nav:card_header');
    const forms = () => [
      ...(editor.shadowRoot?.querySelectorAll<HTMLElement & { data?: Record<string, unknown> }>(
        'ha-form',
      ) ?? []),
    ];
    const edit = async (key: string, next: (data: Record<string, unknown>) => unknown) => {
      const form = forms().find((candidate) => candidate.data && key in candidate.data);
      recorder.message(form ? `edit ${key}` : `no form edits ${key}`);
      form?.dispatchEvent(
        new CustomEvent('value-changed', {
          detail: { value: { ...form.data, [key]: next(form.data!) } },
          bubbles: true,
          composed: true,
        }),
      );
      await play(null, 100);
    };
    await edit('title', () => 'Family calendar');
    await edit('toolbar', (data) => ({ ...(data.toolbar as object), show: false }));
    await edit('toolbar', (data) => ({ ...(data.toolbar as object), show: true }));
    take('page card_header, after edits');
    await editorOverview(editor);
    editor.remove();
    await play(null);
    const activity = recorder.activity();
    return {
      places,
      activity: JSON.stringify(activity, null, 2),
      record: {
        // Its pages name to-dos on purpose, and what it writes is the configuration it was given.
        dom: '',
        activity: {
          ...activity,
          messages: activity.messages.filter((line) => !/^(?:config-changed|edit) /.test(line)),
        },
        loads: vi.mocked(Loader.loadTodos).mock.calls.length - loadsBefore,
        elementListeners: [...recorder.elementListeners],
        session: [...recorder.sessionCalls],
      },
    };
  } finally {
    document.body.replaceChildren();
    recorder.uninstall();
    vi.useRealTimers();
  }
}

/** Each variant's editor, recorded once for its record and its control. */
const edited = new Map<string, ReturnType<typeof recordEditor>>();

/**
 * What the editor shows and does for one variant.
 *
 * @param name - The variant's
 * @returns Its record
 */
function editorOf(name: string): ReturnType<typeof recordEditor> {
  const taking = edited.get(name) ?? recordEditor(VARIANTS.find(([each]) => each === name)![1]);
  edited.set(name, taking);
  return taking;
}

describe('the reads remembering calendar-subscription support', () => {
  const base: Activity = {
    hassReads: { auth: 1, config: 3, 'config.version': 1, language: 2 },
    messages: [],
    requests: [],
    timers: [],
    observers: [],
    listeners: [],
    storage: ['getItem cache_data_x', `getItem ${LIVE_SUPPORT_STORAGE_KEY}`],
    storageAfter: {},
  };

  it('are left out once each, and only they', () => {
    expect(withoutLiveSupport(base)).toEqual({
      ...base,
      hassReads: { config: 2, language: 2 },
      storage: ['getItem cache_data_x'],
    });
    // Planted: a second read, or a write of the key, still differs from the record.
    const twice = { ...base, storage: [...base.storage, `getItem ${LIVE_SUPPORT_STORAGE_KEY}`] };
    expect(withoutLiveSupport(twice).storage).toEqual(twice.storage);
    const written = {
      ...base,
      storage: [...base.storage, `setItem ${LIVE_SUPPORT_STORAGE_KEY} x`],
    };
    expect(withoutLiveSupport(written).storage).toContain(`setItem ${LIVE_SUPPORT_STORAGE_KEY} x`);
    const reread = { ...base, hassReads: { ...base.hassReads, auth: 2 } };
    expect(withoutLiveSupport(reread).hassReads).toEqual(reread.hassReads);
  });
});

describe('the editor’s one Add', () => {
  it('is the only add button on the overview of a card without lists', async () => {
    if (!customElements.get(EDITOR_TAG)) {
      customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});
    }
    const editor = document.createElement(EDITOR_TAG) as unknown as EditorUnderTest;
    editor.hass = fakeHass(new Recorder());
    editor.setConfig(structuredClone(EDITOR_CONFIG));
    document.body.appendChild(editor);
    await editor.updateComplete;
    try {
      const adds = [...editor.shadowRoot!.querySelectorAll('.add-action')];
      expect(adds.map((add) => [add.getAttribute('data-focus'), add.textContent?.trim()])).toEqual([
        ['add', 'Add'],
      ]);
      expect(adds[0].closest('[data-heading="calendars"]')).not.toBeNull();
      const dom = serializeDocument({ 'ha-form': ['schema', 'data'] });
      expect(dom).not.toContain('add-todo-list');
    } finally {
      editor.remove();
      document.body.replaceChildren();
    }
  });
});

describe('the editor, for a card without a to-do list', () => {
  it('records the same in every place it shows', { timeout: 300_000 }, async () => {
    const byPlace = new Map<string, Map<string, string[]>>();
    const activities = new Map<string, string[]>();
    for (const [name] of VARIANTS) {
      const { places, activity } = await editorOf(name);
      for (const [place, dom] of places) {
        const variants = byPlace.get(place) ?? new Map<string, string[]>();
        variants.set(dom, [...(variants.get(dom) ?? []), name]);
        byPlace.set(place, variants);
      }
      activities.set(activity, [...(activities.get(activity) ?? []), name]);
    }
    expect(byPlace.size).toBeGreaterThan(10);
    for (const [place, variants] of byPlace) {
      const doms = [...variants];
      const text = [
        `# editor: ${place}`,
        ...doms.map(([, names], at) => `dom ${at + 1}: ${names.join(', ')}`),
        ...doms.map(([dom], at) => `## dom ${at + 1}\n${dom}`),
        '',
      ].join('\n');
      await expect(text).toMatchFileSnapshot(
        `./__snapshots__/todo-zero-impact/editor-${place.replace(/[^a-z0-9]+/gi, '-')}.txt`,
      );
    }
    const activityText = [
      '# editor: activity',
      ...[...activities].map(([, names], at) => `activity ${at + 1}: ${names.join(', ')}`),
      ...[...activities].map(([text], at) => `## activity ${at + 1}\n${text}`),
      '',
    ].join('\n');
    await expect(activityText).toMatchFileSnapshot(
      './__snapshots__/todo-zero-impact/editor-activity.txt',
    );
  });
});

describe('the editor, for a card without a to-do list, against the same build', () => {
  it('does no to-do work, whatever the card names', { timeout: 300_000 }, async () => {
    for (const [name] of VARIANTS) {
      expect(todoWork((await editorOf(name)).record, ''), name).toEqual([]);
    }
  });

  it('finds an editor that asks for a list', { timeout: 120_000 }, async () => {
    const { updated } = CalendarCardProEditor.prototype as unknown as {
      updated(...args: unknown[]): void;
    };
    let asked = false;
    vi.spyOn(
      CalendarCardProEditor.prototype as unknown as { updated(...args: unknown[]): void },
      'updated',
    ).mockImplementation(function (this: { hass: Types.Hass }, ...args) {
      updated.apply(this, args);
      if (!asked) void this.hass.callWS?.({ type: 'todo/item/list', entity_id: 'todo.chores' });
      asked = true;
    });
    const { record: work } = await recordEditor((config) => config);
    expect(todoWork(work, '')).toEqual([expect.stringMatching(/^a message: callWS /)]);
  });
});

/** Size lines in `overlay:`, at its top and in a layout's block, which the full-size card drops. */
const OVERLAY_SIZES = { card_height: '400px', time_grid: { max_height: '600px' } };

describe('the editor, for a card without a to-do list whose overlay: sets a size', () => {
  // The one record here not taken before to-dos existed: added with backlog item 608, which marks
  // such a line Not in Use on every card, so the change it makes to a card without lists is on
  // file. Recorded on feature/v7.0 before that change, the page differed from this record in the
  // two Not in Use tags and in the page note `editor-page-full-size.txt` holds, and nothing else.
  it('records Full-Size Settings', { timeout: 120_000 }, async () => {
    const { places } = await recordEditor((config) => ({ ...config, overlay: OVERLAY_SIZES }));
    const page = places.get('page full_size');
    expect(page, 'Full-Size Settings is a page of the overview').toBeDefined();
    await expect(
      ['# editor: page full_size, overlay: sets a size', page, ''].join('\n'),
    ).toMatchFileSnapshot(
      './__snapshots__/todo-zero-impact/editor-page-full-size-overlay-size.txt',
    );
  });
});
