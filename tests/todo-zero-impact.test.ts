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
 * The cases run in `todo-zero-impact-cards-<n>.test.ts` (`tests/helpers/zero-impact-cards.ts`) and the
 * editor in `todo-zero-impact-editor.test.ts`, as the records of all of them at once filled a test
 * process's heap. This file holds what the proof rests on: that every case runs, that the control
 * finds what it should, and what a card lets go of.
 *
 * A record that differs is a stop, not something to update: the change has altered a card that
 * has no lists. Never run `vitest -u` on these files, and never delete a record to make it pass.
 * The editor's Add To-do List button, beside Add Calendar on every card (spec §18.1), was for a
 * while the one approved difference, left out before comparing. Backlog item 821 (D9) then put
 * one Add in place of both on every card, which the editor records take: the overview's Add
 * Calendar button became `data-focus="add"` with the text "Add", and nothing else in any record
 * moved, so the leave-out is gone and a test beside its records holds the overview to one Add. The editor
 * activity record drops one `states` read and one key enumeration
 * per variant: the card picker's calendar is no longer looked up for an already-configured card.
 * The editor's switcher line is pinned function by function in
 * `tests/editor-switcher-todos.test.ts`. One record was taken later, on purpose: Full-Size
 * Settings with size lines in `overlay:`, which backlog item 608 marks Not in Use on every card;
 * its block at the end of `todo-zero-impact-editor.test.ts` says what it differed in on the tree before. One record was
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
 * A dialog of the card's having its own step in the browser's history moves, in the three cases
 * that open one, activity alone: `event-popover-open`, `day-panel-open` and `overlay-open` step
 * back over it as it closes, one timer set and cleared again, and full size no longer listens for
 * `location-changed` itself, as the history does so once for every dialog on the page. Those
 * listeners are the page's rather than a card's, so they are there before the first card is
 * recorded (`useCards`). A panel playing its way out also listens until it is gone for its page
 * being left, which cuts that short: two listeners added and removed again, in `day-panel-open`.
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
 * The line saying that a moved series brings back its deleted dates (backlog item 985) changes only
 * that fingerprint again.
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
 *
 * So do one day's all-day items in their lanes, `reconfigured-from-a-list` by hand. Nothing else moved.
 *
 * The editor then has a page more, Narrow Start (backlog item 788): its row under Layouts in
 * `editor-overview`, a record of its own, and in `editor-activity` what one page more reads and
 * observes. No other page's record changed.
 *
 * Now & Next's tile and its one line (backlog item 785) change only the card's stylesheet
 * fingerprint: no card here turns the option on.
 *
 * One page for Agenda in the editor (backlog item 764) moves editor records alone, each compared with
 * the one before it. The overview has one Agenda row where it had List's and Day Cards'. Each switcher
 * line has one Agenda box where it had two. A calendar's page says "Only in Agenda" where it said "List
 * and Day Cards". `editor-layout-list-*` became `editor-layout-agenda-*`: the page is named Agenda, and
 * holds the bar with its line, the fields only Day Cards reads, Agenda's modes with Lines per Day, the
 * marks saying which modes read a setting, and one link fewer among Also for. Search has three rows
 * more, those modes' settings. In `editor-activity` the bar follows the window's size while its page is
 * open. Now & Next's help in `editor-page-card-header*` lost its "Two lines", and
 * `editor-page-narrow-cards` offers Agenda where it had List and Day Cards. Nothing in a card's own
 * record moved.
 *
 * Year's page in the editor (backlog item 777) moves editor records alone. `editor-overview` has a row
 * more under Layouts, and the page a record of its own. Search has its page and its eight settings, and
 * Year among Starting Layout's words. A calendar's Shade Its Days says "Only in Month and Year" where it
 * said Month, and `editor-activity` has what one page more reads and observes. Nothing in a card's own
 * record moved.
 *
 * Then Year's page says which modes read Months Side by Side and Trips Stacked per Month, and a calendar's
 * countdown that it reaches Year (`editor-calendar-*`, `editor-search`).
 *
 * Full size's Layout by layout (backlog item 764) moves editor records alone. `editor-page-full-size*`
 * offer Agenda and Year where they had List and Day Cards, with Opens In and Viewers Can Pick below for
 * the layout chosen, Search has those two settings, and `editor-activity` one draw more. Nothing in a
 * card's own record moved.
 *
 * On Full-Size Settings, Days To Show's help names Agenda once rather than two of its modes, and search
 * no longer finds the layout full size opens in by the line of another (backlog item 764).
 *
 * What the card opens in then took a page of its own, Start & Layout Switcher (backlog item 764), which
 * moves editor records alone. `editor-page-start` is new and `editor-page-narrow-cards`, whose settings
 * it holds, is gone. `editor-overview` has a section leading to it over the layouts, whose rows lost
 * their radio and say what the card does with each. `editor-page-card-header*` have a row leading to
 * Layouts in Switcher where its checkboxes stood, so a switcher that names To-dos no longer draws that
 * page otherwise and its second record went with them. The rest moved by the editor's stylesheet, and
 * `editor-activity` by what the pages read and observe. Nothing in a card's own record moved.
 *
 * Who has a lane of their own (backlog item 970) changes the card's stylesheet fingerprint in every
 * record. The mode button's class is bound, since it carries a dot while somebody is hidden, so its
 * attributes stand in another order; its menu has a binding more, for the lanes, which draws nothing
 * here; and it asks for the layout on screen once more a draw, which reads the locale. The two profile
 * pages have In Others in their lane's choice. `reconfigured-from-a-list` takes all but the last by hand.
 *
 * A heading around each day's date, a named region around the days and Skip to events before them came
 * next (backlog item 784), moving no other line. What a card says of itself then moves names and live
 * regions alone: a month's day is named with what it holds after its count, in
 * `reconfigured-from-a-list` by hand, which reads each calendar's name once more; a small month's list
 * has an empty status after it; a pressed chip says "Hidden: Ben" for as long as it is hidden, and the
 * filter's status says it once. Dates that change by themselves are kept from a screen reader for a
 * second, so the one card here whose edit changes them, `reconfigured-from-a-list` with `view: todos`,
 * sets a timer and is drawn once more after it.
 *
 * Text a device draws larger than asked then moves the stylesheet's fingerprint: List's column of
 * dates is as wide as its number is drawn, and a small month's weekdays go to fewer letters.
 * `month-narrow-day-list` watches the weekdays' row, one observer more.
 *
 * List in Columns becoming a row of the mode menu, and Summary the last of Agenda's modes (backlog
 * item 990), move the menu's Summary row under Day Cards, take out the switch for columns, which none
 * of these cards drew, and add the line "Needs a wider card: List in Columns", since nothing is laid
 * out here. `data-switch` is a static attribute since, so it comes earlier, and the language's locale
 * is read a few times less. In the editor the same lines stand in another order, in Agenda's bar and
 * its lists of modes, the line under it and the search index's words.
 *
 * The overview's rows then say what each is for and no longer what is set (backlog item 1001), which
 * moves editor records alone. `editor-overview` loses the line under each layout and has what the pages
 * hold in the rows of Start & Layout Switcher and Full-Size Settings. The rest moved by the editor's
 * stylesheet.
 *
 * An event's title, notes and place then run in their own direction (backlog item 935), which moves
 * `event-popover-open` alone: `dir` on its title and its place, and the popover's fingerprint, for the
 * box its notes stand in and the spaces a date format of one's own may hold (921).
 *
 * List's columns that scroll on without an end (backlog item 989) change the card's stylesheet
 * fingerprint alone in every card's record. The editor's page of List's sizes has their setting, Scroll
 * Through Dates, and the search one row more for it in each workspace.
 *
 * Column List becoming a mode (backlog item 1013) changes one line of the cards' records: the menu says
 * that it needs a wider card, where that was List in Columns. The editor's bar on Agenda's topics and its
 * lists of modes have it, How It Opens a section for its two settings, which leave the page of sizes with
 * the height in one column, and a setting that List and Day Cards read says that it reads it too.
 *
 * No scrollbar on a touch screen (backlog item 1043) changes the card's stylesheet fingerprint alone in
 * every card's record.
 *
 * A month's name in gray with a hairline beside it, where no line is written (backlog item 1036), was
 * taken on purpose. No card's record changed. In `editor-layout-agenda-size-spacing` the three rows of
 * the rule's width and color and the name's color say so, with Day Cards' own beside the first two, and
 * Month Name its line; `editor-search` finds those values, and `editor-activity` reads the language
 * twice more for them.
 *
 * Months named without a line, and Agenda's Week Dates and Weekend Shading (backlog item 1036), were
 * taken on purpose. The cards' records changed in the card's stylesheet fingerprint alone, since none
 * of them reaches another month; a card that does has the name, which `month-separator-label.test.ts`
 * holds. In the editor, `editor-layout-agenda-day-header` gained the row of Weekend Shading,
 * `editor-layout-agenda-size-spacing` that of Week Dates, and the three rows of a month's name in
 * place of the line that said they appear once a month's rule is drawn, while the rule's own two rows
 * lost Summary's default, which is Agenda's now; `editor-activity` watches the size of two controls
 * more; and `editor-search` has the two new rows and the month's name under its new words.
 *
 * Grid's days that slide (backlog item 1051) were taken on purpose. Every card's record changed in the
 * stylesheet's fingerprint, and in `grid`, `detached-and-reattached` and `overlay-open` each draw reads the
 * first weekday once more, as Grid asks whether its days may slide. None of them does here: happy-dom gives
 * the days no width.
 *
 * Every ring of a profile's or a list's color in the List Switcher's tint, as wide as a checkbox's on a
 * large face and thinner on a small one (backlog item 1056), changes two fingerprints and nothing
 * drawn: the profiles' sheet's in every record that adopts it, `reconfigured-from-a-list` by hand,
 * and the editor's ring sheet's in every editor record.
 *
 * Grid's layout for browsers without subgrids (#1826) is a block of rules under
 * `@supports not (grid-template-columns: subgrid)`, which happy-dom and every browser with subgrids
 * leave unread. It changes only the card's stylesheet fingerprint, in every record; nothing drawn
 * or done moved.
 * A day the week over a single day leaves out no longer fades while it is the open one (backlog item
 * 1086), which changes only the card's stylesheet fingerprint, in every record.
 *
 * Dates nobody asked for are heard again without a draw (backlog item 1091), so the variant of
 * `reconfigured-from-a-list` whose configuration change moves the heading's dates draws once less: by
 * hand, about half its `hass` reads and the timers that draw set again are gone, and with it an
 * `opacity: null` happy-dom writes on a second draw. Every other record is as it was.
 *
 * The selected day's tile, the days of the Day List without boxes and a 1st's month beside its tile
 * (backlog items 1084, 1089 and 1099) change the card's stylesheet fingerprint in every record. A 1st of a
 * narrow month is its number alone, so `month-narrow-day-list` lost the two months and the two reads of
 * the language that named them, and the search says "Wide Month" beside the five settings of a date's
 * month.
 *
 * The tray around a week over lanes, drawn whole (backlog item 1117), changes the card's stylesheet
 * fingerprint in every record, `reconfigured-from-a-list` by hand, and no other line:
 * no card here opens a day over lanes.
 *
 * The weekdays over the middle of an opened day's dates (backlog item 1122) and the way back without its
 * line (backlog item 1121) change only that fingerprint.
 * What a press in Grid holds being ringed in its own color and saying when it starts (backlog item
 * 1161) changes only the card's stylesheet fingerprint, including in `reconfigured-from-a-list`: no
 * record here holds a press. So does an event's text that keeps clear of a to-do's circle in a narrow
 * lane (backlog item 1160), which takes a to-do.
 */

import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { expectedShardFiles, shardFiles } from './helpers/file-shards';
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
import { type Activity, Recorder, callerInSrc, deliverWidth } from './helpers/zero-impact';
import {
  ANNA,
  BEN,
  CARDS_PREFIX,
  CARDS_SHARDS,
  CASES,
  type CardUnderTest,
  type Case,
  type Lay,
  NOW,
  REBUILT_ONCE,
  STRINGS,
  TOOLBAR,
  UNATTENDED,
  VARIANTS,
  WITHOUT_TODOS,
  against,
  casesOf,
  dialogManager,
  fakeHass,
  plain,
  play,
  record,
  seams,
  seeded,
  seededStorage,
  settleLoads,
  useCards,
  withoutLiveSupport,
} from './helpers/zero-impact-cards';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG, type DayPanelSource } from '../src/rendering/day-panel';
import { adoptTodoSeams } from '../src/rendering/todo-styles';
import { LINGER } from '../src/todos/store';
import * as EventUtils from '../src/utils/events';
import { LIVE_SUPPORT_STORAGE_KEY } from '../src/utils/live-calendars';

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

const first = useCards();

describe('a card without a to-do list', () => {
  it('is recorded for every case, in shard files that take each once', () => {
    // The proof itself runs in `todo-zero-impact-cards-<n>.test.ts` (`helpers/zero-impact-cards.ts` ›
    // `cardsShard`): the records of every case at once filled a test process's heap.
    expect(shardFiles(CARDS_PREFIX)).toEqual(expectedShardFiles(CARDS_PREFIX, CARDS_SHARDS));
    const taken = Array.from({ length: CARDS_SHARDS }, (_, at) => casesOf(at + 1)).flat();
    const names = (cases: ReadonlyArray<{ name: string }>) => cases.map(({ name }) => name).sort();
    expect(names(taken)).toEqual(names([...CASES, ...UNATTENDED]));
    expect(new Set(names(taken)).size).toBe(taken.length);
    // Every card's record on file is a case's; the editor's are `todo-zero-impact-editor.test.ts`'s.
    const onFile = readdirSync(join(process.cwd(), 'tests/__snapshots__/todo-zero-impact'))
      .filter((name) => !name.startsWith('editor-'))
      .map((name) => ({ name: name.replace(/\.txt$/, '') }));
    expect(names(CASES)).toEqual(names(onFile));
  });
});

describe('a card without a to-do list, against the same build', () => {
  it('does no to-do work as the first card on the page', () => {
    expect(todoWork(first(), seams())).toEqual([]);
  });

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
   * language's and a time zone's file take too, Grid watching the size of the blocks it draws
   * again, whichever function and class does that, and the place being read, held while the sidebar
   * comes in as it is through every change of view.
   */
  const SHARED =
    /^(?:\(anonymous\)|release) @ src\/calendar-card-pro\.ts$|\b_(?:un)?observe\w* @ src\/(?!todos)|^ReadingPlace\.(?:hold|_mark|_holdStill) @ /;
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
