---
title: Architecture
---

# Calendar Card Pro Architecture

This page is for contributors. It maps the source tree, states the rules that hold across the
whole card, and sends you to the page that covers the part you are about to change. Four
companion pages hold the detail: [Data Loading & Caching](/architecture-data),
[Rendering & Views](/architecture-rendering),
[Interaction & Event Writes](/architecture-interaction) and
[Toolbar & Navigation](/architecture-toolbar). The traps, the gates and the release process are
in [AGENTS.md](https://github.com/alexpfau/calendar-card-pro/blob/dev/AGENTS.md); read it before a
structural change.

## 🗺️ Where to Start

Find the change you are making, open the files named, and read the page beside them.

| To change                                               | Start with                                                                                                                                                                                                                         | Read                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| What is fetched, cached, refreshed or pushed live       | `utils/events.ts`, `utils/live-calendars.ts`, `calendar-card-pro.ts`                                                                                                                                                               | [Data Loading & Caching](/architecture-data)                                                         |
| How events are filtered, deduplicated or split          | `utils/events.ts`                                                                                                                                                                                                                  | [Event Data Flow](/architecture-data#event-data-flow)                                                |
| How an event looks in every view                        | `rendering/presentation.ts`, `rendering/leaves.ts`                                                                                                                                                                                 | [Rendering & Views](/architecture-rendering)                                                         |
| One layout only                                         | `rendering/render.ts`, `rendering/column.ts`, `rendering/grid.ts` or `rendering/month.ts`, its styles in `rendering/styles/`, and `rendering/grid-controller.ts` or `rendering/month-controller.ts` for what it measures and keeps | [Rendering & Views](/architecture-rendering)                                                         |
| What a tap, hold, swipe or drag does                    | `calendar-card-pro.ts`, `rendering/swipe-controller.ts`, `rendering/grid-edits-controller.ts`, `interaction/actions.ts`, `interaction/grid-draft.ts`, `interaction/grid-move.ts`                                                   | [Gesture Model](#gesture-model), then [Interaction & Event Writes](/architecture-interaction)        |
| Adding, editing, moving or deleting events              | `rendering/event-popover.ts`, `interaction/popover-model.ts`, `interaction/event-details.ts`, `interaction/calendar-writes.ts`, `interaction/grid-move.ts`, and `rendering/grid-edits-controller.ts` for a dragged event           | [Interaction & Event Writes](/architecture-interaction)                                              |
| The toolbar, paging, layout switcher or calendar filter | `rendering/pages-controller.ts`, `rendering/toolbar.ts`, `rendering/switcher-controller.ts`, `rendering/modes-controller.ts`, `rendering/filter-controller.ts`, `rendering/legend.ts`, `utils/paging.ts`                           | [Toolbar & Navigation](/architecture-toolbar)                                                        |
| A configuration option or the editor                    | `config/`, `rendering/editor/`, then the module that reads the option                                                                                                                                                              | [Configuration Layers](#configuration-layers-editor-adoption), [Adding an Option](#adding-an-option) |
| To-do lists: their loading, writes or surfaces          | `todos/`, `config/todo-config.ts`, `utils/todos-loader.ts`                                                                                                                                                                         | [The To-do File](#the-to-do-file), [To-do Lists](#to-do-lists)                                       |
| Translations                                            | `translations/` for the card, `rendering/editor/translations/` for the editor                                                                                                                                                      | [Adding Translations](/contributing#adding-translations)                                             |

## 🗂️ Directory Structure

Every source area and top-level module, with what it owns; the editor's schemas and views and the
language files are summarized. Tests live in `tests/`, the build and documentation gates in
`scripts/`, and these pages in `docs/`.

```text
src/
├── calendar-card-pro.ts          # Main entry point and component class
├── config/                       # Configuration-related code
│   ├── config.ts                 # DEFAULT_CONFIG and config helpers
│   ├── constants.ts              # Application constants and defaults
│   ├── idle-return.ts            # Reads `idle_return`; assumes nothing an author didn't write
│   ├── todo-config.ts            # What a card knows of its lists before `todos.js`; the dock
│   ├── types.ts                  # TypeScript interface definitions
│   ├── v8/                       # v8's configuration: shape, upgrade, which value wins, and the modes
│   ├── view.ts                   # View blocks, defaults, density, fallback, the load window
│   └── views.ts                  # The views, in order, free of imports
├── interaction/                  # User interaction handling
│   ├── actions.ts                # Runs the card's tap and hold actions
│   ├── add-event.ts              # Add button: writable calendars, label, new-event times
│   ├── back.ts                   # Where the `back` action goes
│   ├── calendar-changes.ts       # Page-wide announcement after a write
│   ├── calendar-writes.ts        # Feature bits; the create, update and delete commands
│   ├── event-action-kind.ts      # What an event action amounts to, for card and editor
│   ├── day-history.ts            # The browser's Back: an entry for each opened day and dialog
│   ├── event-actions.ts          # Event actions: the event's fields, filling them in
│   ├── event-details.ts          # An event's popover entry, display text and permissions
│   ├── event-map.ts              # Zone and place lookup, map tiles under a location
│   ├── event-times.ts            # An event's span, as edited and as stored
│   ├── feedback.ts               # Hold indicator (the ripple is drawn by render.ts)
│   ├── grid-draft.ts             # A new event drawn by drag in a grid
│   ├── grid-move.ts              # Moving an event by drag in a grid
│   ├── lost-lift.ts              # Ends a press whose lift never comes, with the next one
│   ├── popover-model.ts          # The popover's draft: built, compared, checked, written
│   ├── pick-watch.ts             # Lets a search's pick go once the user turns to something else
│   ├── ripple-release.ts         # Ends the ripple's press where its own end never arrives
│   ├── rrule.ts                  # Home Assistant's repeat rules: read, written, worded
│   ├── save-answers.ts           # What is said of a save whose popover was left behind
│   ├── search-session.ts         # A search's rows, and the panel open on it
│   └── wide-events.ts            # Whole calendars over a long window, for a search and for Year
├── rendering/                    # UI rendering code
│   ├── editor/                   # Schema-driven configuration editor (its own bundle)
│   │   ├── index.ts              # Build entry and public surface of the editor
│   │   ├── element.ts            # The Lit element: overview, pages and the forms they mediate
│   │   ├── views/                # Overview and page templates; focus, scroll and Escape helpers
│   │   ├── pages.ts              # Page registry: each built field's page, heading and appearance
│   │   ├── panels.ts             # Builder registry and schema walking
│   │   ├── schemas/              # One field builder per section, plus their shared vocabulary
│   │   ├── field-index.ts        # Every built field, by a stable id
│   │   ├── universe.ts           # Every field a workspace can build, gated or not
│   │   ├── plan.ts               # The shown set: live fields, folded settings and gate lines
│   │   ├── shown.ts              # The shown set in words: value sources, what Reset leaves
│   │   ├── gates.ts              # Why a field is withheld, and the setting that opens it
│   │   ├── filter.ts             # Withholds the fields a layout ignores
│   │   ├── search.ts             # The search's index, matching and ranking
│   │   ├── navigation.ts         # The overview, the pages and the way back
│   │   ├── summary.ts            # A value in words, for search, Stored Settings and rows
│   │   ├── announce.ts           # The editor's one live region
│   │   ├── history.ts            # Undo and Redo snapshots
│   │   ├── reset.ts              # One reset path for every destination
│   │   ├── audit.ts              # Stored Settings
│   │   ├── misplaced.ts          # Moves an option the card ignores to where it works
│   │   ├── deprecated.ts         # Removed options a card still holds, and their replacements
│   │   ├── prefs.ts              # Show YAML Option Names
│   │   ├── held-back.ts          # What a card keeps private or filtered, for a calendar's next place
│   │   ├── quick-setup.ts        # Quick Setup's answers and the configuration they build
│   │   ├── quick-setup-people.ts # Who uses the card: its members as profiles, and back
│   │   ├── quick-setup-review.ts # What its review lists: each setting's page, and the YAML
│   │   ├── stories.ts            # The Example Stories Quick Setup starts from
│   │   ├── preview.ts            # Configurations previewed before a change is made
│   │   ├── calendar-list.ts      # Entries grouped by calendar, and the list's operations
│   │   ├── card-id.ts            # The id a card gets with its first change
│   │   ├── split.ts              # Split This Calendar: when an entry can split, and what it writes
│   │   ├── split-review.ts       # Where an entry's upcoming events land after a split
│   │   ├── calendar-days.ts      # The card's week and clock rules, as Split's review reads them
│   │   ├── todos.ts              # What the editor shows a card with lists, decided once
│   │   ├── todo-list.ts          # The To-do Lists block: entries, keys and their operations
│   │   ├── todo-yaml.ts          # What adding the first list and removing the last write
│   │   ├── word-lists.ts         # blocklist and allowlist read as words, and written back
│   │   ├── reorder.ts            # Keyboard and pointer reordering as data
│   │   ├── chips.ts              # Toggle chips: the event parts and the toolbar's controls
│   │   ├── chip-labels.ts        # Each chip's label
│   │   ├── colors.ts             # The composed color control's data
│   │   ├── ha-form.ts            # Home Assistant's schema shape, and the element each node needs
│   │   ├── layout-lines.ts       # v8's blocks per layout and mode as the pages' block per view, and back
│   │   ├── one-mode.ts           # A write in one mode of a layout, through that lens
│   │   ├── value.ts              # Serialization and authored-value retention
│   │   ├── entities.ts           # Per-calendar schema and form helpers
│   │   ├── buttons.ts            # Write path for the toolbar's own buttons
│   │   ├── exceptions.ts         # Removes stored view overrides for Reset controls
│   │   ├── subforms.ts           # Reusable schema fragments
│   │   ├── workspace.ts          # The editing scope: Layout Defaults (`shared`) or one of the four layouts
│   │   ├── routing.ts            # Scope projections and scope-captured writes
│   │   ├── write-frames.ts       # What each write belongs to, and the part of a change it writes
│   │   ├── normalize.ts          # Comparable root and nested form values
│   │   ├── synthetic.ts          # UI-only fields, and values invalid while typed
│   │   ├── localize.ts           # The string hooks `ha-form` calls
│   │   ├── hass-localize.ts      # Names the card's own actions in HA's action editor
│   │   ├── hass-key.ts           # Which hass each form is handed and redraws it; selectors drawn by value
│   │   ├── strings.ts            # English editor strings
│   │   ├── version.ts            # Build-stamped version the editor reports
│   │   ├── translations/         # The same keys per language, partial by design
│   │   └── styles.ts             # Editor chassis CSS
│   ├── render.ts                 # Card shell and the list view
│   ├── card-size.ts              # The whole card's height in every layout
│   ├── toolbar.ts                # Header toolbar and its controls
│   ├── filter-controller.ts      # The calendar filter's part of the card: what it hides, its memory
│   ├── legend.ts                 # The calendar filter: its chips, its button and menu
│   ├── chip-strip.ts             # The filter's chips scrolling sideways: wheel, drag, focus
│   ├── edge-fade.ts              # The one fade of everything that scrolls inside the card
│   ├── menu.ts                   # The toolbar's menus: placed, painted, opened and closed
│   ├── surface.ts                # Opaque menus, switcher and pinned ground under see-through themes
│   ├── way-back.ts               # The way back from a day or month opened in the card, and Escape
│   ├── view-pictograms.ts        # The picture of each view, for editor and toolbar
│   ├── activation.ts             # Marks rendered events and days as tap targets
│   ├── picker-shell.ts           # What the date and time pickers share, and how a field opens one
│   ├── time-picker.ts            # The time picker of every form
│   ├── event-popover.ts          # The event popover: details, editing in place, new events
│   ├── popover-shell.ts          # The popover's shell: opening, placing, its look, closing
│   ├── pinch-zoom.ts             # The part of a pinch-zoomed page in sight, for placing
│   ├── search-panel.ts           # The search panel: its field, its results, the keyboard
│   ├── notice.ts                 # The card's messages, Undo after a drag above all, and their place
│   ├── day-panel.ts              # The day panel a month's "+N more" opens: List's rows
│   ├── opened-day.ts             # A day opened inside the card: Grid laid over the view behind it
│   ├── week-row.ts               # The week over a single day
│   ├── week-slide.ts             # That week sliding to another, by itself or with its day
│   ├── day-marks.ts              # What a day holds as a capsule of colors, in Month and that week
│   ├── opened-month.ts           # A month opened out of Year: a visit, with the year behind it
│   ├── motion-ticket.ts          # One motion of a swipe or a switch at a time
│   ├── far-cards.ts              # Cards far out of the window, without their boxes until somebody is near
│   ├── relay.ts                  # How a view and what opens under it give way to one another
│   ├── relay-parts.ts            # Where each view parts for that, and what of it is on which side
│   ├── relay-layer.ts            # What of a view goes on leaving while the card draws the next
│   ├── relay-motions.ts          # What the relay plays, on one curve and one clock
│   ├── column.ts                 # The column view
│   ├── grid.ts                   # The timed grid and spanning all-day band
│   ├── grid-controller.ts        # Grid's part of the card: fitting its blocks, its scale, its now line's clock
│   ├── grid-run.ts               # Grid's days as they slide sideways: which are drawn, and the page that follows
│   ├── grid-track.ts             # Where they stand, what a finger does with them, and the slide that takes them on
│   ├── slide-path.ts             # The way they go, which is bent while the browser plays it
│   ├── hours-shift.ts            # The hours under them as the room over the hours changes
│   ├── grid-days.ts              # The days they are filled from, beside the card's page
│   ├── grid-edits-controller.ts  # A new event drawn into Grid, and one dragged to another time
│   ├── grid-accessibility.ts     # Full configured names for timed Grid events
│   ├── month.ts                  # The month view: six week rows, bars, lines and "+N more"
│   ├── summary.ts                # Agenda's Summary: a day's snippets and "+N" beside List's date
│   ├── now-next.ts               # Now & Next: the two lines above today's days
│   ├── now-next-controller.ts    # Their focus as events come and go, and how many a low card names
│   ├── event-line.ts             # What a Summary's snippet and Now & Next share: faces, clock, words
│   ├── summary-controller.ts     # What a Summary's lines hold: measures, plans and writes each day
│   ├── month-controller.ts       # Month's part of the card: its form, what fits, the day selected, focus
│   ├── month-days.ts             # The Day List and a Summary as they scroll on: the day read, and its place
│   ├── month-run.ts              # The weeks that follow that list, and the months it holds
│   ├── month-track.ts            # A box of many weeks, or of List's columns, moved by whole ones
│   ├── weeks-run.ts              # Weeks that scroll in a wide month, and where their events come from
│   ├── page-turn.ts              # A month's page turned where it stands still: what goes beside what comes
│   ├── sheet-slide.ts            # The slide a month turns by, which another turn bends on
│   ├── tile-trace.ts             # The tiles of the days a scroll of the Day List goes past
│   ├── months-held.ts            # The months and weeks beside the page: loaded, followed live, let go
│   ├── year-controller.ts        # Year's part of the card: its file, its heading, its turns, its failures
│   ├── date-level.ts             # The room over a date at the top of its day, for List and Column List
│   ├── list-columns.ts           # List's days side by side: its rows in one run, wrapped into columns
│   ├── list-columns-controller.ts # What that needs of the page: measuring, scrolling, paging, the place kept
│   ├── list-run.ts               # Those columns as they scroll on without an end: which row stands where
│   ├── list-days.ts              # The days they are filled from, beside the card's page
│   ├── loaded-days.ts            # What both have in common: which load knows a day, each event once
│   ├── days-run.ts            # Agenda's List and Summary as they scroll on through those days in a set height
│   ├── landing.ts                # How a scroll of days, weeks or columns comes to rest
│   ├── page-steps.ts             # ‹ and › on a page of List or Summary higher than its room
│   ├── glide.ts                  # Scrolls a box somewhere frame by frame, so that it can be ended
│   ├── step-scroll.ts            # How such a list, and a year's dates, are scrolled by what is in view
│   ├── veil.ts                   # What is drawn out of view, taken from Tab and a screen reader
│   ├── reading-place.ts          # The row being read, and focus, kept as the days are drawn another way
│   ├── lanes-controller.ts       # The card's lanes: which are drawn, and how List draws them
│   ├── scroll-controller.ts      # The events area as it scrolls: sideways days, pinned rows, its tab stop
│   ├── swipe-controller.ts       # A swipe to another page, and how a page arrives
│   ├── switcher-controller.ts    # The layout switcher: what it offers and what a press does
│   ├── modes-controller.ts       # How each layout is drawn on this device: mode, days, lanes
│   ├── idle-return-controller.ts # When a card nobody touches goes back to its start
│   ├── next-day-controller.ts    # When Grid starts with the next day, before midnight
│   ├── mode-menu.ts              # The mode button beside the date, and its menu
│   ├── pictogram.ts              # A layout's or a mode's picture, in the toolbar
│   ├── switch-look.ts            # The card's switch, shared by the popover and the mode menu
│   ├── pages-controller.ts       # The page shown, the one asked for, and every way to another
│   ├── leaves.ts                 # Leaf renderers shared across the views
│   ├── picture.ts                # Every <img> the card draws, decoded before it paints
│   ├── presentation.ts           # Layout-independent per-event presentation models
│   ├── accent-text.ts            # The `accent` text sentinel's fields and properties; CSS-free
│   ├── todo-seam.ts              # Where the layouts hand a day's to-dos to `todos.js`
│   ├── todo-styles.ts            # The eager to-do seams' CSS, adopted only with lists
│   ├── styles.ts                 # The card's one stylesheet, put together, and what every view shares
│   └── styles/                   # The pieces of it that belong to one view or one job
│       ├── list.ts               # List: the day table and the date column
│       ├── column.ts             # Columns
│       ├── lanes.ts              # Lanes in List and Columns
│       ├── grid.ts               # Grid, its banners and its now indicator
│       ├── grid-slide.ts         # The axis and the pinned rows over Grid's days as they slide
│       ├── month.ts              # Month, wide and narrow, and its day list
│       ├── mode-menu.ts          # The mode button and its menu
│       ├── summary.ts            # Agenda's Summary: its date, its lines and "+N"
│       ├── now-next.ts           # Now & Next: its size and what a line gives up
│       ├── day-press.ts          # A day that answers a tap: its button and its wash, in every view
│       ├── week-row.ts           # The week over a single day
│       ├── opened-day.ts         # The way back from an opened day, and the marks of a date that opens
│       └── wash.ts               # The washes and the focus ring, as values other sheets write
├── todos/                        # `todos.js`, the third bundle: only a card with lists loads it
│   ├── index.ts                  # Build entry: `install` builds the runtime from the kit
│   ├── kit.ts                    # The contract with the card: the kit, the host, the runtime
│   ├── intl-locales.ts           # The card's `Intl` locale rule, handed over in the kit
│   ├── config.ts                 # Lists and `todos:` resolved, their defaults and warnings
│   ├── store.ts                  # The page's store: subscriptions, leases, snapshots
│   ├── ops.ts                    # The write coordinator: reservations, gates, outcomes
│   ├── writes.ts                 # Edits, deletes, adds and Remove Completed Items as writes
│   ├── checkoff.ts               # Deferred check-offs: the cancel window and its flush
│   ├── version.ts                # The Home Assistant versions reads and writes need
│   ├── names.ts                  # Whether two names are one, and whether words say a name
│   ├── due.ts                    # A due as Home Assistant sends it; overdue, today and soon
│   ├── model.ts                  # One card's lists and rows, derived from the store
│   ├── session.ts                # One host's hold on the store, its model and its gates
│   ├── choice.ts                 # The to-do choice members only `todos.js` reads
│   ├── colors.ts                 # Each list's color, or the automatic palette's
│   ├── project.ts                # Which to-dos stand on which day, among its events
│   ├── calendar.ts               # To-dos on calendar days: the leaves the layouts call
│   ├── grid-move.ts              # Which to-dos Grid can drag, and the due a drop sends
│   ├── grid-plan.ts              # Grid's pills placed in the band, pure
│   ├── grid.ts                   # Grid's pills, markers and overdue entry, measured
│   ├── ring.ts                   # A mouse click on a dense line's ring checks it off
│   ├── row.ts                    # The to-do row every surface draws
│   ├── drag.ts                   # A row lifted by a pointer: its copy, the marks, edge scrolling
│   ├── reorder.ts                # Drag and drop as data: where a drop lands, the order shown
│   ├── row-drag.ts               # A surface's drag: the To-dos view's and the sidebar's alike
│   ├── list-switcher.ts          # The sidebar's row of avatars, one per list
│   ├── sidebar-model.ts          # The sidebar's blocks in Lists and Today mode
│   ├── fill.ts                   # How many rows each sidebar block draws, pure
│   ├── sidebar.ts                # The sidebar, held still while a viewer works in it
│   ├── peek.ts                   # A block's peek: "+N more" and the overdue entry open one
│   ├── motion.ts                 # Rows that leave and arrive, played out in place
│   ├── slide.ts                  # The left column's slide, the new body's fade
│   ├── view.ts                   # The To-dos view: rail, destinations, board and lists
│   ├── add.ts                    # The add form's to-do half, its mode and its switch
│   ├── popover.ts                # The popover's to-do sessions: details, editing, adding
│   ├── text.ts                   # Counts, dues and day names, from `Intl`
│   ├── strings.ts                # The English to-do strings, and the others read from the card's language file
│   ├── styles.ts                 # The to-do surfaces' one stylesheet
│   └── icons.ts                  # Icon paths copied from `@mdi/js`, kept inside the file
├── year/                         # `year.js`: only a card that shows Year loads it
│   ├── index.ts                  # What the file gives the card, and its stamp
│   ├── columns.ts                # Month Columns: months side by side, drawn and brought into view
│   ├── columns-fit.ts            # How many months there are, and how high a day is
│   ├── columns-place.ts          # Where a month's trips, days and shades stand in its column
│   ├── columns-styles.ts         # Its part of Year's stylesheet
│   ├── columns-track.ts          # A track of months: which are in view, turning and scrolling
│   ├── dates.ts                  # Dates: a year as one column, and the reader's place in it
│   ├── dates-rows.ts             # Which rows it has, under which month
│   ├── dates-styles.ts           # Its part of Year's stylesheet
│   ├── events.ts                 # The years a card loads, and what a viewer sees of them
│   ├── faces.ts                  # Whose an event is: a face on every one
│   ├── grid-focus.ts             # The tab stop among a year's days, and what a key does there
│   ├── grid-keys.ts              # Where each key leads from a day or a month's name
│   ├── grid-parts.ts             # What both grids share: day names, month names, what a press opens
│   ├── heading.ts                # A year's name in the toolbar
│   ├── heights.ts                # How high a month is, from the card's room alone
│   ├── holds.ts                  # What each day's list holds, counted after the paint
│   ├── last.ts                   # Something worked out, kept until what it came from changes
│   ├── looks.ts                  # Each calendar's color, faces and icon, read once per draw
│   ├── measure.ts                # The room a year was drawn in, and what its words measure
│   ├── months.ts                 # The twelve months a year holds, as plain numbers
│   ├── place.ts                  # Where a month's trips, marks and icons stand, from measured words
│   ├── plan.ts                   # A year's runs of days, what happens once and what repeats
│   ├── planner.ts                # The Planner: a row per month, a column per date
│   ├── planner-fit.ts            # How large its dates, weekdays and icons are, and in how many letters
│   ├── reading.ts                # Where a reader is in a year alone, found again as it is drawn anew
│   ├── rows.ts                   # The Planner as it scrolls through the years, months under one another
│   ├── sideways.ts               # Where a Planner's days are scrolled, on a card with no room for 31
│   ├── styles.ts                 # Year's stylesheet, adopted once its file is in
│   ├── targets.ts                # Where a press on a mark of the Planner lands
│   ├── track-form.ts             # What the two forms on a track share: where they are, and at rest
│   ├── view.ts                   # What Year keeps: the year on screen, its size, its place
│   └── weekdays.ts               # The longest weekday names that fit a day
├── translations/                 # Localization support
│   ├── dayjs.ts                  # Relative-time localization
│   ├── language-codes.ts         # Card-language codes and language selection, table-free
│   ├── localize.ts               # Translation functions, over the languages the card holds now
│   ├── card-language-files.ts    # Loads a card language's file: its strings and relative times
│   ├── language-file.ts          # What the card's and the editor's language files share
│   ├── relative-grammar.ts       # How each loaded language words a relative time
│   ├── registry.ts               # Every card language's table, for the tests and the gates
│   ├── languages/                # Translation files (41 supported languages)
│   │   ├── en.json               # English translations
│   │   ├── de.json               # German translations
│   │   └── ...                   # Other language files
│   └── todos/                    # To-do strings per card language, shipped in the card's language files
└── utils/                        # Utility functions
    ├── events.ts                 # Calendar event fetching, caching and processing
    ├── live-calendars.ts         # Live calendar changes over `calendar/event/subscribe`
    ├── hass-relevance.ts         # Which `hass` updates can change what the card draws
    ├── grid.ts                   # Pure time-grid geometry, overlap lanes, banner spans
    ├── grid-title-fit.ts         # Browser-measured label/title fitting, separate from geometry
    ├── grid-time-fit.ts          # Picks each grid time row's degradation step
    ├── grid-detail-fit.ts        # How many lines of a block's details fit, from what it measures
    ├── grid-cascade-threshold.ts # Measured cascade threshold, in minutes, for `utils/grid.ts`
    ├── grid-overflow-strip.ts    # Measured `+N` strip width, as a column share
    ├── month-layout.ts           # A month row's lines, and what each day hides behind "+N"
    ├── month-tints.ts            # Days a calendar tints, and where a tint's name stands
    ├── heading-fit.ts            # How the date and the mode button share the heading row
    ├── now-next.ts               # What is on now, and what comes next
    ├── summary-days.ts           # The days of a Summary that List leaves out: those that are over
    ├── summary-fit.ts            # What a Summary day's lines hold, and where a cut title ends
    ├── month-day.ts              # A month day's list and the selected day
    ├── month-follow.ts           # How a small month follows its list: the rule and its numbers
    ├── moving.ts                 # Takes the CSS anchors out of what is moved, so that Safari moves it by itself
    ├── wide-line.ts              # The one width a layout's wide form starts and holds at
    ├── list-columns.ts           # Which day, or part of one, stands in which of List's columns
    ├── columns-flow.ts           # The same for columns without an end, filled either way from a row
    ├── default-height.ts         # How tall a card is that nobody gave a height
    ├── day-steps.ts              # How far ‹ and › go in days higher than their room
    ├── events-room.ts            # How tall the events area could be, whatever it draws now
    ├── rests.ts                  # What rests without boxes, and every size observer, which says nothing of it
    ├── scrolls-heard.ts          # Lets no scroll of something without a box through to the card
    ├── content-box.ts            # A clipping text box's width without its inline room
    ├── typography-watch.ts       # What the fitting passes listen to for a change of type
    ├── font-probe.ts             # Grid's font sizes only the page can resolve, in pixels
    ├── media.ts                  # Media queries, and whether the card is on a phone
    ├── format.ts                 # Date and text formatting
    ├── dates.ts                  # Day arithmetic: midnights, day steps, date keys, full days
    ├── week.ts                   # The home's weekend and first weekday, from HA's settings
    ├── event-age.ts              # Ages & anniversary counts: `YEAR=` markers and `year_pattern` / `year_field`
    ├── event-key.ts              # What tells one event drawn from another
    ├── text-replace.ts           # Per-calendar `replace_pattern` / `replace_with`
    ├── grid-hours.ts             # The hours Grid shows, and when it goes on to the next day
    ├── start-date.ts             # The `start_date` grammar, and the window it opens
    ├── page-scroll.ts            # What an element is scrolled up and down by: the page, or a column of it
    ├── paging.ts                 # Paging through dates: page length, home, the range's name
    ├── held-key.ts               # A key held down is for what it went down on
    ├── helpers.ts                # Generic utilities (color, ID generation)
    ├── entity-colors.ts          # Calendar colors from HA's entity registry, over WebSocket
    ├── hass-command.ts           # One-shot WebSocket requests to Home Assistant
    ├── page-backoff.ts           # How long a failed page-wide read waits to be tried again
    ├── entity-icons.ts           # Calendar icons from entity state, for `label: home-assistant`
    ├── person-pictures.ts        # Person pictures from entity state, for `label: person.*`
    ├── calendar-names.ts         # A calendar's name: `name`, HA's, or its id
    ├── label-names.ts            # Whose an event is, and what its labels say, for a screen reader
    ├── logger.ts                 # Logging system
    ├── open-dialogs.ts           # The dialogs open on the page, by the card that opened each
    ├── templates.ts              # Jinja2 title templates over the HA websocket
    ├── title-motion.ts           # Pure per-title timing and cohort admission state
    ├── title-motion-controller.ts # Visible per-card membership and native clock alignment
    ├── title-words.ts            # Splits grid titles so they wrap only at spaces
    ├── view-choice.ts            # Configuration fingerprints, and the storage choices are kept in
    ├── device-choices.ts         # What a viewer can choose, and the setting each choice answers to
    ├── card-memory.ts            # What a device's viewers chose, kept across an edit
    ├── card-pairing.ts           # Which card on a dashboard is one from before an edit
    ├── dashboard-around.ts       # The dashboard a card stands on, the one reader of `lovelace`
    ├── dashboard-note.ts         # Reads what v7.3 noted of a dashboard's cards, once
    ├── todo-choice.ts            # The to-do choices, and the two the card reads itself
    ├── toolbar-fold.ts           # Which start controls fold into the menu; chips fit, scroll or fold
    ├── search.ts                 # Searching events: the window, folding, matching, order
    ├── editor-url.ts             # Where the editor file lives, relative to the card
    ├── todos-loader.ts           # Loads `todos.js` beside the card, with the card's kit
    ├── kit-file.ts               # Fetches a file that is handed what it shares with the card
    ├── dialogs-loader.ts         # Fetches `dialogs.js` once the card has drawn, or for a press
    ├── year-loader.ts            # Fetches `year.js` when a card first shows Year
    ├── notice-time.ts            # How long a message of the card's stands
    ├── focus.ts                  # Where focus is, through every shadow root
    ├── links.ts                  # Web addresses in an event's text, as link pieces
    ├── weather.ts                # Weather data fetching and processing
    └── weather-i18n.ts           # Condition text in the card's language
```

## 🧭 Four Views, One Agenda

The card renders the same agenda in one of four layouts, and this is the structural fact most
worth holding on to before changing anything under `rendering/`:

- **`view: list`** stacks days vertically, each day a row. It is the default. As Agenda's Column List
  a wide one runs them in columns instead, the same rows in the same order.
- **`view: column`** lays days side by side, one column each.
- **`view: grid`** positions timed events against a shared hour axis, with all-day events in a
  band above it.
- **`view: month`** draws six whole weeks, a row each: all-day and multi-day events as bars across
  their days and timed events as lines, or, where a day is too narrow for titles, a narrow form with the selected
  day's list.

They share the card shell, the event pipeline and the presentation models. `leaves.ts` holds the
shared renderers and `presentation.ts` everything about an event that does not depend on layout;
`render.ts`, `column.ts`, `grid.ts` and `month.ts` only arrange those pieces, Grid adds the pure
geometry in `utils/grid.ts` and Month its occupancy in `utils/month-layout.ts`, which know no
pixels. A behavior meant for every view belongs in the shared path, never once per renderer (see
[Rendering & Views](/architecture-rendering)).

The effective view can change with available width. A narrower Column or Grid card first draws
fewer days, down to `min_days_to_show` (one unless set; Columns keeps every day by default under
`cramp` and where the toolbar has no date navigation), in a window kept as close to today as the configured range
allows (`visibleDayWindowStart`). Below that floor `min_days_fallback` decides: `list` falls back to
List, and `cramp` holds the floor with each day at `min_day_width` (`resolveMinDayWidth`) and
scrolls it sideways (`ScrollController.daysScroll`) in the events area under `ha-card.days-scroll`, Grid's axis and
Columns' lane names sticky at its start and their rows above the days pinned as in any grid. Each
page or layout it draws starts that area at its first day (`ScrollController.syncDaysScrollStart`), and each page
or layout a list draws whose lanes scroll sideways in it starts at its first lane. `config/view.ts` owns this
resolution and its hysteresis, so resizing does not flip layouts back and forth. Month never falls
back: it draws its wide or its narrow form by the one wide line (`utils/wide-line.ts`): wide from
594px of calendar width, on the first draw and through a resize, and once narrow, wide again from 622. Narrow counts only once its narrow form was seen: a card measured under another layout, or laid
out before it shows, starts at 594 as a fresh one does. `month → min_day_width` moves the line for
Month alone (`monthWideLine`). Each layout with a wide form keeps it in a `WideForm` of its own.

Switching layouts at home never fetches, because the load spans every view the card can show: the
longest `days_to_show` from the shared start, and Month's weeks where it is reachable, which
can start before it (`ViewConfig.loadConfig`; see [Layout Switcher](/architecture-toolbar#layout-switcher)).
A switch away from home carries the date in view, and a page's load holds the weeks of the month
its day falls in, or in the mode Weeks the weeks from its own, so that switch lands on the same load wherever the next layout's days lie in
those weeks. A day picked on a narrow month at home, or days running past the weeks, are loaded
as any page is. The editor's
scope is separate again: opening Agenda's page exposes its controls without changing the layout.

## 🧱 Configuration Layers & Editor Adoption

The top level is the shared base. `list:`, `column:`, `time_grid:` and `month:` hold presentation
values for their own views; calendars, fetching, actions and the other card-wide options stay at the top level,
and nothing that decides _which_ events are fetched may differ between views. A shared view option
resolves as explicit view override, then built-in divergent view default, then shared value; List
has no divergent defaults. View-only options use their own block defaults, with a root fallback for
the legacy List-only options.

::: warning One Rule, One Implementation
`resolveEffectiveConfig` applies that order, in bulk, and the card renders through it;
`resolveViewOption` answers one option by reading it, and the editor's minimizer asks
`inheritedViewValue` what a layout takes without its own line, from the same layer. A change to
the rule is a change there. The answer is remembered per configuration object and view, so a
resolved configuration is never changed in place.
:::

- **Scopes.** The scope is the place, not a setting: a layout's page and its topic pages carry
  the layout in their route (`navigation.ts` › `Route`, `routeScope`), and `_workspace` derives
  from the route. **Layout Defaults** (`shared`) writes roots; **List**, **Day Cards**, **Grid** and
  **Month** write their blocks (`workspace.ts`). Whole Card's pages (`pages.ts` ›
  `WHOLE_CARD_PAGES`) edit in the shared scope, and the overview edits in the layout the card
  opens in. A calendar's page belongs to no layout: its options are stored once, on the entry, so
  it is built for every layout the card can show (`field-index.ts` › `entryViews`,
  `entrySchemaAcross`), and an option only some of them apply says so. Its route names a layout
  only where a search result adds one none of them is, for an option only that layout applies
  (`element.ts` › `_entryWorkspace`), and search judges a calendar's fields in that page's context,
  whatever scope it runs in. A whole-card setting a topic also names is drawn
  there as a `copy` or a `reference` (`pages.ts` › `Appearance`), never placed there, so search
  and every walk of where a setting lives read its home alone. A copy carries the field's
  `data-field` and a reference does not, so Pick From Preview, landing on the page a part opens,
  finds a copy there and passes over a reference. `routing.ts` captures
  the destination with each rendered form, so a delayed event cannot write into another scope.
- **Opening & the first save.** `profiles.ts` › `open` is the one way a configuration gets in: it runs
  the card's own upgrade (`config/v8/migrate.ts`), so the editor and the card never disagree about an
  older card, and lays the result out as the editor's working form. Nothing is sent. `toNested` is
  the one way out, and always writes v8's shape, so the first change sends the whole card in it. An
  Undo back to the start sends the configuration as it was handed over, key for key. A version
  newer than the editor's blocks every write.
- **The layouts' lines.** The pages read and write a block per view, as version 7 stored them, and
  `layout-lines.ts` is the lens between those and v8's blocks per layout and mode. The working form
  keeps v8's lines whole beside the pages' blocks, under a key that is never sent, and a write moves
  only the lines a page changed: each back to where it stood, a new one to its page's home. So a
  line of a mode nobody edited, or for Year, survives every save. `drawn()`
  answers what a layout draws, through the card's own rule for which value wins, for every place
  that reads; it is never written from. `tests/editor-layout-lines.test.ts` proves that an unchanged
  card comes back as it was, and `tests/editor-saves-v8.test.ts` that a first save draws the same.
- **One mode's own lines.** `one-mode.ts` runs any page's read or write on the working form as one
  mode sees it (`seenIn`): its view's block holds that mode's lines alone and the rest is inherited,
  so routing, resets and the save's rule need nothing for modes. Seen as all of Agenda, the blocks of
  the two views that draw its modes hold what the modes share. `seenOut` puts the lines back under
  the mode. `modes.ts` says which layouts offer it, by the bar at the top of their topics, and what
  a mode reads; `homeMode` says which mode Agenda's topics open on, where the card says more for the mode
  it opens in than for all of Agenda; the open mode is part of the route, so Back, Undo and a link carry it.
  `tests/editor-one-mode.test.ts` holds it to what the card draws.
- **Authored values.** Authorship is captured from raw input before defaults are merged, and
  `_report` updates the editor's own state before forms reopen or Home Assistant echoes the save.
  `toStoredConfig` takes the stored YAML as its baseline: a value the YAML holds is kept, even at its
  default, unless the write changed it; one a layout would otherwise take from another line, from
  all of Agenda or the whole card, is kept whatever its value (`inheritedLine`); implicit defaults
  stay absent.

::: warning Shared Is Not List
Layout Defaults builds its fields as List (`baseViewForWorkspace`), but its conditional controls
must read the shared value through `resolveWorkspaceOption`, never a `list:` override. Resolving
them as List shows the wrong controls on the shared surface.
:::

::: warning One Authorship Model
Serialization (`toStoredConfig`), the shown set and its per-view words (`plan.ts` › `storedAt`) and
Reset (`reset.ts`) must read authorship the same way, from the stored YAML and the authored root
keys, never from the merged configuration. A write path or label that reads the merged values shows
a kept line as inherited.
:::

See [Per-View Options](/features/layouts#per-view-options) and the
[editor upgrade flow](/features/editor#adopting-the-layout-format) for user-facing examples.

## 📦 One Card, Its Editor & Its Languages

The build emits self-contained files into a flat `dist/`: the card, `calendar-card-pro.js`, one
file per card language, `calendar-card-pro-de.js` and so on, the editor, `editor.js`, one file per
editor language, `editor-de.js` and so on, the to-do file, `todos.js`, the dialogs' file,
`dialogs.js`, Year, `year.js`, and the time-zone file, `zone.js` (each `-dev` suffixed in development builds). The card fetches only the language it is drawn in, and the editor only when
someone opens it, which keeps the editor off every dashboard load; the editor fetches only the
language it is drawn in, only a card with to-do lists fetches `todos.js`, only a card that shows Year
fetches `year.js`, and only a card that shows a time zone other than the browser's fetches `zone.js`. Every card fetches `dialogs.js`, but
only once it has drawn.

No file imports another. The card computes the editor's URL at runtime (`utils/editor-url.ts`),
carrying its own cache-busting query onto it, where neither module graph sees it. A plain dynamic
`import()` would make Rollup emit a shared chunk that the editor imports back from the card, and the
query HACS appends to the card's URL would make the browser load that as a second copy of the card.
The editor finds a language file the same way (`translations/files.ts`), carrying on the query it
was given, and the card finds its language file, `todos.js`, `dialogs.js`, `year.js` and `zone.js` the same way
(`translations/card-language-files.ts`, `utils/todos-loader.ts`, `utils/kit-file.ts`,
`utils/zone-loader.ts`).
`npm run check:bundle` asserts the result after every build.

One thing crosses between them at runtime: the holder of avatar pictures and picture labels
(`rendering/picture.ts` › `holdPicture`, backlog item 850). The browser itself shares a picture between every `<img>` that
draws its address, at any size: Chromium and WebKit asked the server for each once per session, and
Chromium's memory held one copy of each. The holder keeps a reference no view owns, so a view drawn
anew finds the picture still in memory. The card owns the holder, `todos.js` reaches it through the
kit, and the editor through the property `getConfigElement` sets on the element it makes, so a page
holds each address once. A draw only keeps a picture and notes whose it is; what lets it go is
Home Assistant: each card, as it is handed a new state, settles the people its profiles and labels
name (`settlePictures`), and a picture that is no longer its person's, replaced at a new address or
taken away, goes once it is nobody's. A surface still drawing older data therefore cannot undo that.
An editor made without that property holds with its own copy of the module, which costs a second
reference to the same picture and nothing more. A person's picture is asked for at 256 × 256
(`utils/person-pictures.ts` › `personPicture`), the smaller of the two sizes Home Assistant serves an
upload at and still more than the 48 pixels the card draws one at, so every surface asks for the
same address. A panel opened through Home Assistant's dialog manager, the Day Panel, an event's
popover, search and full size, shows once the pictures it has loaded are decoded, or after 120 ms
(`picturesDecoded`), so its first paint draws them.

### Editor Languages

US English lives in `strings.ts` and British English, a delta of a few dozen spellings, is built
into the editor (`translations/held.ts`), as the substitutions from `scripts/en-gb.mjs` that change
a string today, run over the English strings when the editor loads (`britishDerivationSource`). Every other translation is written by the build into a
file of its own (`emitEditorLanguages`): the version, a fingerprint of the English keys and one
value per key, in the order the editor rebuilds its keys in. The editor reads it by position and
refuses a file from another version or for other keys. Opening the editor in German downloads the
editor and German, about half of what it downloaded when every language was inside it; HACS still
stores every file, since it downloads every release asset.

The editor draws nothing until its language has loaded or failed (`_language` in `element.ts`),
because labels, helpers and the search index are kept by language: strings arriving under a
language already drawn would leave them stale. A file that is missing, stale, malformed or never
answers settles the language anyway, and the editor shows it in English, key by key, through
`lookup`. `translations/index.ts` still imports every language, for the tests and the gates; the
editor does not import it.

### Card Languages

The card holds English, which British English shares. Every other card language is written by the
build into a file of its own (`emitCardLanguages`), holding two tables, each a fingerprint of its
English keys and one value per key, `null` where the language gives English's own: the card's
strings, and the to-do strings. Both families share what a language file is and how it is read
(`translations/language-file.ts`). The card reads its table and refuses a file from another version
or for other keys (`card-language-files.ts`); it hands the to-do table to `todos.js` through the
kit, unread, and `todos.js` checks that table against its own keys (`todos/strings.ts`). A file that
is missing, stale or never answers leaves the language in English, key by key.

A dashboard must not draw piecemeal, and a file the card asks for resolves only after the card's
first paint, even from cache, because the dashboard's own work holds the main thread. So the card
holds that paint until the file is in (`_holdFirstPaint`), under the one hold and timeout that
`todos.js` uses (`FIRST_PAINT_HOLD`), and appears once, in its language. It asks as soon as it
knows the language: from `language:` in `setConfig`, else from the first `hass`, even one set
while the draw already waits; the hold waits only for the language last asked for, and never past
the one timeout. A language
changed later, in the configuration or in Home Assistant's profile, keeps the old one drawn until
the new file is in, then draws once (`_adoptLanguage`). `translations/registry.ts` imports every
language, for the tests and the gates; the card does not import it.

### The Dialogs' File

What the card opens over the page is `dialogs.js`, built from `src/dialogs/index.ts`: the event
popover, the Day Panel, search, the date picker and full size, with the shell they share, and the
card's [messages](/architecture-interaction#messages). None of it draws before a press, and it was a tenth of the card's file.

- **Fetched once the card has drawn.** The first card on a page to have drawn its events asks for it
  once the browser is idle (`utils/dialogs-loader.ts` › `fetchWhenIdle`), once per page, so hardly
  any press waits. A preview asks for nothing.
- **A press before that waits** (`CalendarCardPro._withDialogs`), with `aria-busy` on what was
  pressed, and opens once the file is in. Any other press or key lets it go, as does focus moving
  out of the card (`interaction/pick-watch.ts`), and so does the card leaving the page or taking
  another configuration. What was pressed is asked for again as it opens (`again`): an event as the
  calendar holds it by then, and nothing where the card shows it no longer. A press that never opens
  lets go of what it held, such as a to-do's session or Grid's block for a new event. A card opens a
  dialog through `_showDialog` or `_withDialogs` alone.
- **A file that can't be loaded** is said in Home Assistant's own notification, and the next press tries
  again under a URL of its own, since WebKit refuses a module's URL once it failed. After ten seconds
  a press is given up and so is its attempt, though the file is taken whenever it comes. The console
  says why there was none.
- **Nothing of the card in it.** The dialogs' modules import the card's as any module does, and a
  test runs them so. The build leaves those imports out and hands them over as a kit
  (`scripts/file-kits.mjs`, `cardKit` in the loader), Lit first of all. It fails on a name the kit
  lacks or no dialog asks for, on a module of the card's inside `dialogs.js`, and on one of the
  dialogs' inside the card.
- **Both files of one build.** Each carries a stamp of the dialogs' sources, and the card refuses a
  file with another, such as one a manual update left behind.
- **Shortened names.** The dialogs extend Lit's element across two files, so the build keeps their
  shortened members off Lit's own short names, and `check:bundle` runs the built card and opens
  every dialog, since nothing but the built files shows such a clash.

### Year's File

The layout Year is `year.js`, built from `src/year/index.ts`. A card asks for it when it first shows
Year (`utils/year-loader.ts`), once per page, and a card that never does loads nothing for it. It is
built and checked as the dialogs' file is: its modules import the card's, the build hands those over
as a kit, and a stamp ties it to the card it was built with.

Its events are a load of their own as well (`year/events.ts`), one plain request per calendar for
twelve months, in memory only and never part of the card's ordinary load. Search's load is the same
one (`interaction/wide-events.ts`). A year keeps all that its calendars send, though it draws only
what lasts a day or longer: a pressed day lists everything on it, and which events those are changes
with the filter, with conditions and with copies on two calendars, long after the load. What it draws
goes through the card's own grouping (`year/plan.ts`), as Month's does.

`rendering/year-controller.ts` is Year's part of the card element: it loads the file, holds the view the
file gives it, and hands the toolbar the year's heading, ‹ and ›, the date picker and what failed. A
view of the card holds its own days, so Year keeps a page of its own beside the card's, and leaving
Year finds the other layouts where they were.

The view measures the card once it has drawn and draws again only when the width, the text size or the
room changed. A month's height comes from the room alone (`year/heights.ts`), never from its events, so
nothing moves as they arrive, but for a month with trips at the same time, which gets more rows.

A draw goes through three steps, each kept until what it comes from changes: what is drawn where
(`plan.ts`, from the events), where it stands (`place.ts`, from the plan, the sizes and the words'
widths measured on a canvas), and the template (`planner.ts`, under Lit's `guard`). So a state that
changes elsewhere draws none of a year's days again.

Days a calendar shades (`day_tint`) leave the plan's trips and marks before those get their rows
(`utils/month-tints.ts`, as in Month). Their name takes a place once bars and marks have theirs, and
before the names of what repeats. Every size keeps a line's room at the foot then, which no bar covers. The list
of dates asks for the plan without them (`PlanAsk.shades`) and has those events as any other.

A day, a trip and a mark carry the same press targets as the other layouts' (`rendering/activation.ts`),
so the card's own recognizer runs them. A day of the Planner is listed whatever `day_tap_action`
says (`_dayPressOn`), in the Day Panel, which reads the year's events in place of the page's
(`_drawnEvents`). What each list holds is counted by that same reading, a month at a time once the
year is on screen (`year/holds.ts`): a day is named with it, in number and in words (`_countDays`,
`label-names.ts` › `sayHeld`), and a mark opens itself only where it is all its day holds. It is counted
only once every calendar and to-do list has answered, those outside `year.sources` too; until then a
mark lists its day, and a day says that it is loading and what the year draws of it, never that it is
empty.

The months of the Planner and of Month Columns stand on a track of four years (`columns-track.ts`),
which the browser scrolls. Month Columns rest on whole months (`scroll-snap-type`); the Planner's rest wherever a
scroll ends, and keep that place, the month at the top and how far into it, when months are laid out at another size
(`year/columns-track.ts` › `Track._anchor`, backlog item 1077). The track counts
months and is told how far one is from another, so the Planner's may each have a height of their own.
What both do with it is `track-form.ts`: `YearColumns` and `YearRows` are what each draws on it. While
somebody scrolls, nothing in the track is drawn anew, since WebKit snaps at once where anything in a
scroller is laid out, and a month's height stays what it was even as its events arrive (`YearRows._geo`).
Nor is the card, whose every draw is the whole of it: while the months that come into view are drawn
(`TrackForm.isHeld`), the heading's words alone follow them (`toolbar.ts` › `changingWords`), the years they
come near are asked for without a draw, and what those answer waits with everything else for the scroll to rest.
Left for something else, Year keeps what it measured and draws with that as it comes back at the same width
(`TrackForm._look`), once rather than guessed and drawn again. Its template reads nothing from the page: a width
or a canvas font asked for there has WebKit work out the styles of the view that leaves once more (`_heardPx`,
`year/measure.ts`).
The track then stands where it was asked to: it keeps
that as months (`Stop`), the first in view, the last, or one to be shown, so ‹ into a year whose events
are still to come ends with the month before this page whatever they add. A page is what stands whole in
view, and the next one begins right after it. `year.planner.scroll: off` is a year alone, which
grows with its months or shares the room it is given, and finds its place by `reading.ts`.

The Planner is drawn at every width. Where 31 days would be narrower than they are read (`planner-fit.ts` ›
`daysOf`), each takes a width of its own and the days scroll sideways in a scroller of their own, inside the
one that scrolls the months (`planner.ts` › `renderBeside`). One scroller for both ways would let a swipe up
drift sideways in WebKit; of two, a swipe moves one. The months' names stand beside the inner one, each in a
row that takes its days by `aria-owns`. The dates stand at the top of the outer one, so they follow the days
by script. `sideways.ts` holds how far the days are scrolled, as days, and brings one into view. The title of
a trip that runs on past it sticks inside its bar; a browser lays out each such title by itself in every frame
of a scroll, so a shorter trip's doesn't. Which mode Year is in goes by the width of the card, not of the calendar
(`ModesController._yearMode`): a card narrower than the wide line draws Dates in the Planner's place until
its viewer, or `narrow`, asks for the Planner. So a sidebar beside the year changes neither the mode nor the menu.

Month Columns scrolls both ways at any width, in two scrollers as well, so that a swipe turns months or moves
their days and never both. The track is the outer one here: the names stick at the top of the inner one, and
so do those of long trips, whose sticking goes by the nearest scroller around them. A scroller rests on what
is its own alone, so the track has a row of empty stops as wide as the months to rest on (`columns-stops`). iOS hands a finger
that is past the last day to the next scroller up alone, which is the track, and from there to the page only
where that has come to its own end: so the track has a pixel to scroll down too (`YearColumns._handOn`).

A trip's title goes along inside it only where the trip runs on more than three days past it (`place.ts` › `RUNS_ON`),
in the Planner and in Month Columns, and in those only while their days scroll. Safari goes through every sticky box for
each step of any scroll, the page's too: 274 such titles in the months of one card halved the page's frames.

Months side by side are elements of their own, which stick, snap and are drawn by themselves, so the
rows of their table can hold none of them. Thirty-two empty rows beside the track take the dates and
the names out of the months by `aria-owns` (`YearColumns._drawMonths`). What reads a table counts a
row's cells and doesn't go by `aria-colindex`, so every row has a cell for every month that is drawn:
an empty one where the month has no such date, and none at all for months too far away to have days.

### The To-do File

Everything a card with to-do lists draws and keeps its lists with, beyond what it must decide at
once, is `todos.js`, built from `src/todos/index.ts`. Only a card with a valid list asks for it, in
parallel with its calendars' first load, by a URL computed beside its own with its query copied on
(`utils/todos-loader.ts` › `todosModuleUrl`), as the editor's is. HACS stores it like any release
asset; a page fetches it once per URL, however many cards ask (`loadTodos`).

- **Nothing of the card at run time.** The card hands the file a kit (`todos/kit.ts` ›
  `TodoKit`): its own Lit, its logger and menu controller, and a few of its helpers, `intlLocales`
  among them. The file carries no second Lit, and its `Intl` calls fall back as the card's do
  (`todos/intl-locales.ts`, which `tests/intl-fallback.test.ts` holds to the card's own).
  `rollup.config.mjs` › `todosGraph` fails the build if anything outside `src/todos/` and
  `src/translations/todos/` reaches its graph, which is why `todos/icons.ts` copies its icon paths.
  Its strings other than English arrive the same way, in the card's language file, which the card
  has loaded before it first draws (`todoLanguage` in the kit).
- **Version and kit version.** The module exports `VERSION`, the card version it was built with,
  and `KIT_VERSION`, the kit shape it expects. `loadTodos` refuses a module where either differs
  from the card's, rather than warn, since a mismatched kit would draw with another build's Lit. A
  failed or refused load is forgotten, so the next card to ask tries again, and the card says in
  its body that the lists could not be loaded (`_todoSurface`). Any change to the kit's contract
  raises `KIT_VERSION`: `tests/todos-bundle.test.ts` records, for each version (`KIT_SHAPES`), the
  declarations `todos/kit.ts` holds or reaches through a type of the repository's own, as the type
  checker reads them (`tests/helpers/kit-shape.ts`), and fails where they changed under the same
  number. What it hashes is each declaration's tree, its node kinds and names, and not TypeScript's
  printed text of it, so a new TypeScript moves nothing unless it reads a type differently. An
  entry holds readings, each only ever appended: where the toolchain moves the hash with no change
  to the contract, `node scripts/kit-shape.mjs <base>` reads an earlier commit with this tree's
  reader, and the same hash there means a new reading to append. It stops at the types each side takes from outside, the YAML as written and Home
  Assistant's objects (`OUT_OF_CONTRACT`), so a new option raises nothing. Comments, bodies,
  import order, quote style and the words of a strings file are not part of it either.
- **One first draw.** A card with lists waits for the file before it first draws, for at most
  `FIRST_PAINT_HOLD` (`scheduleUpdate`), the same hold its language file joins, so it appears once: its events, its to-dos from the
  to-do cache, and its sidebar and ◧ where they dock, the dock decided from the width the card has
  then (`_beforeFirstPaint`). Its calendars are asked for at once all the same, not after the
  hold. One hold per first draw: a configuration set again during it keeps it, one that drops its
  lists stops waiting for them, and removing the card ends it, as does `todos.js` failing to
  install where nothing else is waited for. A held card never draws for the first time off the
  page (`shouldUpdate`): put back, it waits again for what is still loading, for what is left of
  the one timeout. The file evaluates only once the dashboard's work leaves the main
  thread free, which used to include this card's own first draw, so its lists subscribe before
  the card draws. An English card without lists never waits.
- **One runtime per module.** `install` runs once per loaded `todos.js`, and every card with lists
  that loaded it shares what it returns (`TodoRuntime`): the store, the surfaces, the leaves the
  layouts draw a day's to-dos with, and the stylesheet, adopted into each root that draws them. A
  dev card and a production card on one page load two modules and share none of it.
- **The eager seams.** What a card decides before the file arrives stays in the card and holds
  nothing more: `config/todo-config.ts` (`resolveTodoSetup`: the card's kind, its list ids, whether
  To-dos is reachable, the layout under it and how the sidebar starts, plus the dock's fit),
  `utils/todo-choice.ts` (the choices the card reads itself), `rendering/todo-seam.ts` (the
  interface the layouts call) and `rendering/todo-styles.ts` (the seams' stylesheet,
  `adoptTodoSeams`). The file holds the English to-do strings; the others ship in the card's
  language files (`todos/strings.ts`).
- **Defaults apart.** The to-do options' defaults are `TODO_DEFAULTS` in `todos/config.ts`, never
  `DEFAULT_CONFIG`: merged into every card, they would reorder a YAML holding `todo_lists: []` and
  change what minimizing keeps. `check:docs` reconciles them with the reference as it does
  `DEFAULT_CONFIG`.

::: warning A Card Without Lists Is Unchanged
A card with no valid list gets `NO_TODOS`, a frozen record no other member of which is read, and
nothing of the to-dos runs for it: no load, no stylesheet, no read of the to-do choice.
`tests/todo-zero-impact.test.ts` holds that. For every configuration without a valid list it
records the card's and the editor's DOM, one node to a line, and everything they did, from `hass`
reads to storage bytes, against records taken before any to-do code existed. The editor's Add To-do
List button is the one difference it allows. A diff there means a card without lists changed: fix
the code, never the record.
:::

### Compact Payloads, Readable Sources

`scripts/compact-payloads.mjs` compacts data before compilation in both build variants, leaving the
authored translations, browser requirements and the emitted file layout unchanged.

- **Day.js.** Each card language's file carries the language's Day.js locale, cut to its name and
  its complete relative-time definitions, and the card hands it to Day.js; English is Day.js's own.
  The card uses Day.js for relative time only, and a build-time source guard rejects any other
  Day.js API or plugin, and a locale imported by the source; expanding that surface means
  revisiting the subset.
- **Editor strings.** The sorted English keys are stored once, with one aligned value array per
  language. A missing translation is `null` and an empty string stays empty, so partial
  translations, the British English delta and the fallback order use the same lookup code as
  before. An English-key change invalidates every vector in incremental builds. The key vector
  ships front-coded by dot segment and is rebuilt before the first lookup; the build decodes what
  it emits and fails unless the keys come back exactly. Only English and British English ship
  inside the editor; every other language's vector is its own file (see _Editor Languages_).
- **Editor and to-do templates.** In files under `src/rendering/editor/` and `src/todos/` only, a
  run of ASCII whitespace spanning a line break in an `html` template becomes one space, outside
  quoted attributes and comments. The card's `html` templates keep the whitespace beside their
  text, which its list-view snapshots depend on, and lose only a run inside a tag, between its
  attributes, which never reaches the DOM. The one place the collapse would change what is drawn, such a
  run inside an element a stylesheet in `src/` draws under a preserving `white-space`, or a
  `<textarea>` or `<pre>`, fails the build.
- **Stylesheets.** In every `css` template in `src/`, in all three builds, the comment pass
  (`stripCssComments`) runs first and replaces each comment with one space; the collapse that
  follows keeps any comment it still meets. Then such a run goes beside a brace or semicolon and
  becomes one space elsewhere, and quoted strings are kept. A run beside an interpolation keeps its
  space unless a brace or semicolon is on its other side, since the interpolation may be a value or
  a whole stylesheet. Beyond that a run goes only where nothing can read it: a one-line run beside a
  brace or semicolon that opens or ends a rule or declaration, and a run after a comma in a
  selector list or a declaration's value. Only before a template's first interpolation it cannot
  resolve (a number, or a `css` template holding no comment, in a `const` of the same file or of the
  one it is imported from by name, under a name the file binds nowhere else), once it has opened a rule, inside rules and grouping at-rules (not a
  descriptor block such as `@property`'s),
  outside a custom property's value or an at-rule's prelude, not in a declaration holding `var()`,
  `env()`, `attr()` or `url()`, and not in a template with an escape other than a hex code point in
  a string. After an interpolation it cannot resolve, only the collapse of line breaks above runs,
  as it always has. A stylesheet's whitespace is never drawn, and these leave
  every computed value and every rule's CSSOM text as they were, so this constrains no source.
- **Guards.** The transforms reject duplicate or unknown keys, non-string values, unsupported
  source shapes and unsafe locale initializers. Tests compare unoptimized and compacted output
  across languages, thresholds and the suite's timezones; the source-only translation checks stay
  independent of compaction.

The editor build also tunes terser on its own (`rollup.config.mjs`): less inlining, which gzip
rewards, and renamed private members of the editor element (`editorPrivateMembers`). The renaming
covers the undecorated `private` and `protected` members of `element.ts` and its `@state()`
fields, whose decorator's name string is renamed with them (`keyEditorStates`); the build refuses
to start if any of them appears as a whole string literal in `src/`, since a member read by its
name would break. The card keeps its compression options.

A production card renames its own members as well (`cardPrivateMembers`): every undecorated
`private` or `protected` member whose name starts with `_`, in a class outside the editor, unless
`src/` uses that name where a rename cannot follow (declared public or decorated, a type member,
an object or destructuring key, or read off anything but `this` or `super`). The production to-do
bundle also considers names without an underscore from classes under `src/todos/` that do not
extend a base class. These plain names keep their spelling if they also appear in a string, as
an outcome value can share a name with a private method. The build rejects string reads of
renamed underscore names and template bindings to any renamed name. The dev card and to-do
bundles keep their names readable in Home Assistant. `check:bundle` scans both production
bundles for renamed property names that survived or are still named in a string.

## 🧩 Module Responsibilities

Eight layers, each with one job; a change usually belongs to exactly one of them. The companion
pages hold the module notes for `interaction/`, `rendering/` and most of `utils/`.

1. **`calendar-card-pro.ts`** coordinates the lifecycle, state, gestures, timers and live
   subscriptions. It skips a render whose only change is a `hass` that changed nothing it draws
   (`shouldUpdate`, `utils/hass-relevance.ts`); `tests/hass-relevance.test.ts` reconciles that rule
   with every `hass` read, so a new reader the rule misses fails there. What one view measures,
   keeps and times is in a controller beside its renderer (`rendering/month-controller.ts`,
   `rendering/grid-controller.ts`), and so are the lanes, the scrolling events area, the swipe, the
   edits in Grid, the pages and the calendar filter (`lanes-`, `scroll-`, `swipe-`, `grid-edits-`,
   `pages-` and `filter-controller.ts`). The card makes each once and calls it at its own points of
   the lifecycle. A controller reaches the card only through the interface it declares (`MonthHost`,
   `GridHost`), which `_makeViewHost` implements for all of them.
2. **`config/`** validates and resolves the authored configuration: `DEFAULT_CONFIG`, entity
   normalization, change detection and the `toolbar:` reader in `config.ts`, and view resolution,
   width thresholds and per-view scope (`VIEW_SCOPE`) in `view.ts`. `v8/` holds the configuration of
   the next major version (see [v8's Configuration](#v8s-configuration)).
3. **`utils/events.ts`** fetches, caches and processes events.
4. **`rendering/presentation.ts`** computes layout-independent event state.
5. **`render.ts`, `column.ts` and `grid.ts`** arrange the shared leaves.
6. **`interaction/`** builds actions, drafts and write commands, without touching the DOM.
7. **`rendering/editor/`** is a separate schema-driven application in its own bundle. Its schemas
   name selectors, never Home Assistant input elements, and everything but `element.ts`,
   `styles.ts` and `views/` is free of Lit and the DOM, so the tests and `check:i18n` can import a
   schema.
8. **`todos/`** is `todos.js`, the third bundle, which only a card with to-do lists loads: their
   store, their writes and every surface that draws them (see [To-do Lists](#to-do-lists)).

### v8's Configuration

v8.0's YAML takes the card's shape: a block per layout (`agenda`, `time_grid`, `month`, `year`)
holding a block per mode, and the nearest value written wins. `setConfig` reads every card through
`config/v8/`, an older one upgraded in memory, once per configuration; the card never writes one. The
editor opens a card through the same upgrade and writes v8's shape with the first change.

- **`shape.ts`** tells a v8 card, an older one and one holding lines of both apart, by its keys as
  well as its number. The keys come from `types.ts` › `V8_KEYS`, which `tests/v8-shape.test.ts`
  reconciles with the types themselves.
- **`migrate.ts`** upgrades any older card. `config/migrate.ts` runs first and never changes what it
  returns, since devices keep their choices under its fingerprint.
- **`resolve.ts`** holds the rule for which value wins (`nearest`), and what a card opens in and
  offers. **`overlay.ts`** composes the card opened full size. A default written out is not the same
  as nothing written where an option's default is that nobody wrote it (`emptyMeansNothing`), so
  there an empty line in `overlay` takes the card's away.
- **`runtime.ts`** is the only link to the rest of the card. It turns v8's modes into today's four
  views, handing each view the lines `nearest` finds in the block that view has always read, so
  `setConfig`'s steps and every renderer stay as they are. `layouts.ts` has the table: a mode names
  the view that draws it, and one without a view is read and kept, and drawn by nothing. A new mode
  fills in its own row, and `tests/v8-runtime.test.ts` holds each row to its types, option by option.
- **`report.ts`** warns about what a configuration gets wrong, from its lines as written, `overlay`'s
  among them: what the views read holds neither an unknown name nor the place a value stood in.

`tests/v8-oracle.test.ts` compares the result with v7.3's frozen reader over every card in the
corpus (`scripts/v7-oracle/README.md`), and `tests/v8-by-hand.test.ts` over cards written the way
people write them, with what no card in the docs holds.

### The Editor

The editor opens on an overview and shows each section on a page of its own. The builders in
`schemas/` stay the authority on whether a field exists; the page registry (`pages.ts`) places each
field they build, by its id (`field-index.ts`), on the overview, a section page or a calendar
entry's page, under a heading and with an appearance, and `tests/editor-page-registry.test.ts`
fails on a built field no page places. `plan.ts` decides what a page draws: every field that applies
here (the editor always plans with `showEverySetting`), each under a head row of its own
(`views/shown.ts` › `settingHead`) that holds its name, its value while folded, a chevron and its
ⓘ, outside Home Assistant's field box, and under the name the setting's facts (`shown.ts` ›
`stateFacts`), none of them pressable. Where no value is stored, a folded row still names what
applies (`unset.ts`). Below `NARROW_WIDTH` the editor carries a `narrow` attribute and drops the
value. Home Assistant draws a switch at least 56 px tall
with its label at the top, so `_fitSwitchRows` takes back the part below the label as a
`ResizeObserver` reports each switch row drawn. A field whose plan says only `every`, at its default and not opened this
session, is folded to that head; opening it adds it to the session's added set, which leaving the
page clears. `element.ts` draws that plan and never filters a form itself, and every Reset and
Remove goes through `reset.ts`, from a button in plain view right after the setting's Set. A calendar entry's or a toolbar button's write names its owner by key, never by
place (`write-frames.ts`), so a removal above it cannot hand its form another owner. `hass-key.ts`
skips a `hass` that changes nothing the editor draws, and hands a fresh `hass` only to forms whose
selectors read states (`LIVE_SELECTORS`); every other form gets a steady one.

In `translations/`, `language-codes.ts` imports nothing, so the editor can pick a language without
the translation tables, and `dayjs.ts` owns relative time. `logger.ts` can be raised above errors
at runtime in a released build, so a bug report can carry the output that explains it.

### To-do Lists

`todos.js` is layered like the card, from what the page shares to what one card draws.

- **The store** (`todos/store.ts`) is one per runtime, holding what its cards share by connection,
  list and item: raw snapshots in provider order, availability, freshness, and each connection's
  write coordinator (`ops.ts`) and check-off ledger (`checkoff.ts`). See
  [To-do Lists](/architecture-data#to-do-lists) and
  [To-do Writes](/architecture-interaction#to-do-writes).
- **A session** (`session.ts`) is one host's hold on the store: a card, or its Day Panel, its
  popover or its overlay's card. It holds the host's store consumer and its lists and `todos:`
  block as configured, the overlay's being its opener's, and builds the model (`model.ts` ›
  `buildModel`) on every render: each list's name, color, feature bits, lock and status, each item
  a row with its due flags. Order, names, colors and the filter are derived per card, so two cards
  ordering the same lists differently never disagree.
- **The surfaces** draw from that model: the sidebar and the To-dos view (`createSurface`), the
  to-dos on calendar days (`calendar.ts`, through `rendering/todo-seam.ts`) and the popover's
  to-do sessions (`popover.ts`), all with one row (`row.ts`). See
  [Rendering & Views](/architecture-rendering#to-dos-on-calendar-days).
- **The card** reaches all of it through the host it hands the runtime (`TodoHost`, built by
  `_makeTodoHost`): its `hass`, setup, language, width, root and stored choices, and the calls back
  into the card that open the popover, the Day Panel or the To-dos view. It keeps none of the
  runtime's state.

## 🔀 Data Flow

Events travel one read path, and every write comes back into it through a refresh. To-dos travel
their own, with no cache and no refresh: each list is subscribed while a card holds it, and a write
is confirmed by the snapshot that shows it.

```text
Read   Home Assistant (REST or live push) → stored window or fetch → processEvents
         → groupEventsByDay → buildEventPresentation → List, Column or Grid
Write  gesture, add button or drag → popover draft → calendar/event/* command
         → _refreshAfterWrite → refreshEvents on every card showing the calendar → Read
To-do  todo/item/subscribe per list → store snapshot → Session.model
         → sidebar, To-dos view, composeTodoDays → the layouts' leaves
       check-off, popover or add row → TodoOps reservation and gates → todo.* service
         → a later snapshot confirms it → To-do
```

The read path and the write invalidation are on [Data Loading & Caching](/architecture-data); the
write side is on [Interaction & Event Writes](/architecture-interaction).

## 👆 Gesture Model

One recognizer on `ha-card` decides every press, so a tap, a hold, a swipe and a drag can never
both happen. It reads the target at pointer-down and runs the innermost target's action.

| Target                                               | Tap                | Hold                       |
| ---------------------------------------------------- | ------------------ | -------------------------- |
| An event                                             | `event_tap_action` | `event_hold_action`        |
| An empty slot: a day's empty space, a grid time slot | `day_tap_action`   | draws, in a grid that adds |
| A narrow month's day                                 | selects the day    | `hold_action`              |
| The card: everything else, title and toolbar rows    | `tap_action`       | `hold_action`              |

- **Precedence.** A tap or a hold runs the innermost target's action, else the next target out's.
  An event covers its slot: a press on an event falls through to the card, never to the slot. A
  narrow month's day covers its day too: a tap selects it and runs nothing else, and
  `day_tap_action` is its list's, under the weeks.
- **Not targets.** Toolbar controls and the filter menu keep their presses (`stopCardGesture`), and
  a press that begins on a link in an event row arms nothing.
- **Endings.** Every armed press ends in exactly one way at pointer-up (`_handlePointerUp`):
  **held** runs the hold, or in a grid draws or moves an event; **stayed** is a tap; **moved** is
  neither, but swipes to page by touch, or draws or moves in a grid by mouse; **canceled** does
  nothing.
- **Keys and editing.** Enter and Space activate the focused card, event or day. There is no key
  hold: an event with a hold and no tap of its own is still a button, and the keys run its hold
  (`_activate`). A month is one grid with one tab stop, which the arrows, Home, End and the page
  keys move, paging where they leave its rows; Enter or Space opens a wide day's panel or selects a
  narrow day (`MonthController.handleMonthKeyDown`). While Home Assistant edits the card, nothing that writes to
  a calendar runs, and no swipe.

The full rules are in [Gesture Model in Detail](/architecture-interaction#gesture-model-in-detail).

## 🎯 Design Principles

The rules a change is judged against in review, alongside the shared pipeline described under
[Four Views, One Agenda](#four-views-one-agenda):

- **The source stays the source.** `_source` keeps the event as Home Assistant returned it; display
  text, repaired ends and split days live only on display copies, which no write reads.
- **Pure where it can be.** Geometry, paging, search, toolbar folding, the popover draft and the
  repeat rules touch no DOM; the browser is measured in thin modules beside them.
- **Checked at runtime.** Types do not protect YAML, Home Assistant payloads or stored entries, so
  each is checked where it is read, and a bad value falls back without discarding valid neighbors.
- **Public contracts where Home Assistant renames things.** Editor schemas name selectors, never
  Home Assistant input elements, which it renames without notice; the popover and the search panel
  use only the public dialog contract (`show-dialog`); words come from `hass.localize`, and colors
  from theme variables. The card does render a few Home Assistant elements (`ha-card`, `ha-icon`,
  `ha-ripple`, and `ha-form` and `ha-svg-icon` in the editor), and adding
  another needs a reason.

## 🧹 Maintenance Guidelines

Whatever a component starts (a timer, observer, listener, subscription or animation) it stops on
disconnect; `disconnectedCallback` in `calendar-card-pro.ts` is the list to extend, for what a view's
controller starts as well. Before pushing,
run every gate [AGENTS.md](https://github.com/alexpfau/calendar-card-pro/blob/dev/AGENTS.md) lists.

### Adding an Option

1. Give it a type in `config/types.ts`, a default in `DEFAULT_CONFIG` (a to-do option's in
   `TODO_DEFAULTS`; see [The To-do File](#the-to-do-file)), and a runtime check where it is read.
2. Decide its scope: card-wide, overridable per view, or view-only. An option a view ignores needs
   a `VIEW_SCOPE` entry.
3. Decide when it is read. A fetch-time option must reach the cache key and may not be overridden
   per view (`FETCH_TIME_KEYS`); a processing-time option goes into `PROCESSING_TIME_KEYS`, or a
   card-level change to it renders stale; a render-time option needs nothing.
4. Add a per-calendar option to `normalizeEntities`'s field list, and a new event field to the
   display copy `groupEventsByDay` builds; `tsc` names either one if it is missing. A field the
   display copy leaves out on purpose goes in `LeftOffDisplayCopy`, with its reason.
5. Add the editor field where its scope puts it, not at the end of its section, with its string in
   `strings.ts`; `check:i18n` names every missing key.
6. Add a test that turns it on, since the suite is built from default config, and for a length, one
   at a non-px unit.
7. Add its row to [the reference](/reference/configuration) and a section on its feature page.
