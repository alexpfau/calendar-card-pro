---
title: Toolbar & Navigation
---

# Toolbar & Navigation

This page is for contributors changing the header toolbar: the date navigation, the layout switcher,
the calendar filter, the menus, refresh, reset and a card's to-do controls. No control writes the
card's configuration. Most
change only what this device shows, while add and the configuration's own buttons run actions (a
new event, or any Home Assistant action), so this page is mostly about which state each control
owns. Users'
documentation is [Header Toolbar](/features/header-toolbar); the map of the whole
card is the [architecture overview](/architecture).

## 🧰 Structure

`renderHeaderToolbar` in `rendering/toolbar.ts` draws the bar and `renderMainCardStructure` places
it.

- **One reader.** `resolveToolbar` in `config/config.ts` alone reads `toolbar:`, member by member,
  so a malformed value reads as that member's default. `show` defaults off; inside a shown bar every
  control defaults on except `reset` and `overlay`. Each control needs a `toolbar → key` row in the
  reference, which `check:docs` reconciles with the defaults.
- **No control, no DOM.** Without an available control the header renders byte for byte as it does
  without a toolbar. Keep its single child binding: a second one, even rendering nothing, adds a Lit
  marker and moves the snapshots.
- **Two rows.** `.header-container.has-toolbar` holds the action row
  (`.card-toolbar.toolbar-actions`: `.toolbar-start`, the switcher, `.toolbar-end`), drawn only
  while it holds a control, then the heading row (`.card-toolbar.toolbar-heading`). The title moves
  into the heading row as a label over the month, so `.header-container > h1.card-header` no longer
  reaches it; the descendant selector does either way.

## 🎛️ Controls

- **Native buttons.** Every control is a `<button>` styled from theme variables, never an `ha-*`
  element; the `--calendar-card-toolbar-*` properties are declared on `.card-toolbar`.
- **No card gesture.** Controls stop `pointerdown` and `click` (`stopCardGesture`) but never
  `keydown`, which Home Assistant's shortcuts need. The rows stop nothing and stay the card's for
  tap, hold, ripple and swipe. Every control is inert while the card is edited.
- **44px targets.** Each control answers a 44px-tall press through an invisible `::before` box that
  never overlaps a neighbor's. The month is the exception: its target reaches only 2px up and 10px
  down, about 41px at the default title size, so the title keeps its line for the card's tap.
- **Large controls.** `toolbar.size: large` puts `large-controls` on the heading row, which draws
  the arrows, home and the chips 32px, with the action row's 8px gaps and 20px icons, each
  reaching 4px across as the action row's do and 6px up and down to keep the 44px height. Nothing reads the size but the stylesheet and the fit signatures, so the month's
  form and the chips' fold are measured again after a change of size.
- **The card stops being a button.** While the render draws a control or a tappable event
  (`_hostsControls`), `ha-card` drops `role="button"`, because a button may not contain another, and
  `tap_action` moves to an invisible native button drawn first (`TapControl`).
- **The configuration's own buttons.** `resolveToolbar` keeps a `toolbar → buttons` entry only
  where `isToolbarButton` accepts it, warning once about each one left out
  (`undrawableToolbarButtons`). A press runs `handleButtonAction`, which forwards Home Assistant's
  actions with the button's `entity`, else the first calendar.

::: warning The Editor Keeps Undrawable Buttons
The editor reads `toolbar → buttons` as written, never through `resolveToolbar`
(`rendering/editor/buttons.ts`): an entry the card cannot draw yet, such as one whose icon was just
cleared, is one somebody is still filling in. Reading the resolved list there deletes it on the
next edit.
:::

## 📅 Month & Paging

The heading row names the page and pages through dates. Paging changes the window asked for, never
the configuration.

- **The month.** `monthHeading` in `utils/paging.ts` names the month of the page's first day through
  `Intl`; the exact dates (`rangeLabel`) are its tooltip and a polite live region. Every month keeps
  the room of the widest, so paging never moves a control. Grid's own day (`_gridDay`) is named instead, as an
  opened one is (`dayHeadingParts`), keeping the room of the widest with a year. Its year goes before the mode
  button gives up anything (`heading-fit.ts` › `DAY_STEPS`), so turning into another year changes no control.
- **Measured, never oscillating.** `_syncHeadingMiddle` centers the arrows and chips on the month's
  capitals, and `_syncMonthFit` switches to the short month form below a measured width. Neither
  reads anything it sets, and neither changes the card's height.
- **The date picker.** The heading opens `rendering/date-picker.ts` in the same anchored panel
  shell as Search, including inside Full Size. It shares Month's week rows, weekday labels, keyboard
  movement, week numbers and day marks, and the toolbar's month names. Browsing stays in the panel;
  choosing a date uses the usual paging path. The heading selection is separate from the page's
  resize anchor: while the page holds it, it marks Wide Month and travels to another layout.
  Full Size in Month can carry both the page and the chosen day. Start, End, and Repeat Until in
  the event form and Due in the to-do form use the same date field, with the heading's first
  weekday, week numbers, and Today color. The inline to-do row's Pick a Date also opens that
  calendar. A pick changes only the draft. The time fields beside them open `rendering/time-picker.ts`. Both
  pickers are a `PickerShell` (`rendering/picker-shell.ts`): one code for the sheet, the anchor, the
  focus and the ring, which only a key brings. The time picker keeps a draft of its own until it
  closes, so a form never sees half a time; what an end means for its day is `endAt` in
  `interaction/event-times.ts`. A picker opened in an
  earlier time zone cannot apply a date. If a server update redraws an inline row in another
  section, its picker closes and focus returns to the replacement date pill. For one second after
  opening, a pointer click on a day or Today is
  ignored only within the opener's bounds plus 4px; choices elsewhere and keyboard choices are
  available immediately. A pointer click that closes the picker starts the shell's 500ms press
  guard (`_guardRepeatPress` in `popover-shell.ts`) at that click's viewport coordinates. A
  press starting within 4px for a mouse or 12px for touch stays guarded through its click,
  even if it ends later. During the same window, the guard also blocks presses starting on
  the closing picker, or on the underlying form's backdrop or any button that writes or
  dismisses the form, at any distance. Once the picker leaves
  the modal layer (after its 180ms closing animation, or at once with reduced motion), other
  presses work outside the radius, including ones ending inside it. Within the same 500ms a click
  is also judged by its own target, since WebKit can send a tap's click to a button beside where
  the finger landed. The guard does not cancel native touch scrolling or keyboard and assistive
  clicks.
- **The page.** `rendering/pages-controller.ts` keeps it for the card. A page is a fixed first day (`PagesController.pageRequested`, null at home), fetched with
  `start_date` replaced by it and `show_past_events` forced on. List, Columns and Grid start on
  it; Month draws the weeks of the month holding it. Arrows and swipes step by the days on screen
  (`pageSpan`), except where a week-relative `start_date` shows fewer than seven days
  (`pagesByWeek`): those walk each week's window by the days drawn, cutting its last page short (Grid's
  days, where they slide, end it with the window instead),
  and leap the days between (`weekPageStep`), and home, the picker and a layout switch open the
  window's page holding their day (`homeWeekPage`, `weekPageStart`), as a change of width or of
  first weekday cuts the page again (`_refitPage`, `_firstWeekdayMoved`). The heading answers at
  once; the days stay those of `PagesController.pageShown`, dimmed, until the new page's events land, and the
  request generation discards the responses of pages passed by. Home's days are worked out at a moment
  of tomorrow once Grid has gone on to the next day (`NextDayController.momentForDays`), so home, the
  arrows and the picker are what they will be after midnight. Storage is under
  [What the Browser Stores](/architecture-data#what-the-browser-stores).
- **List's columns** turn by what was read rather than by the page's days
  (`ListColumnsController.turnColumns`; see [Column List](/architecture-rendering#column-list)).
- **A month's pages.** Arrows, swipes, the picker and Page Up and Page Down step whole months, from
  the month the heading names, each keyed by its 1st.
- **Arriving.** A page a swipe over Day Cards asked for slides in `UI.SWIPE_ARRIVAL_OFFSET` from the side the
  finger came from; one the arrows, Home, the picker or any other swipe asked for slides in the shorter
  `UI.STEP_ARRIVAL_OFFSET` (`PagesController.slidePage`), from the inline end going forward in time and the
  inline start going back, crammed days that take no swipe included. Either starts at
  `UI.ARRIVAL_OPACITY`, so the days are never blank for a frame, and plays once the page is drawn
  (`SwipeController.syncSwipeArrival`); a page asked for since takes it with it. Starting it cancels the dim's
  opacity transition (`.page-pending`), which Chromium and WebKit otherwise ran on after the dim's
  class had gone, so the days flashed dim as the arrival ended. Keyboard paging slides nothing. Month
  comes in by none of this.
- **A month turns by all of it** (backlog item 1137), as if somebody had scrolled there quickly: up to the next one
  and down to the one before, its weeks and its days as one sheet, whatever turns it (‹ and ›, a swipe, a key, Home
  or the picker), in `TURN.ms`. `SheetSlide` (`sheet-slide.ts`) plays it by the browser's own animation, so a card busy
  drawing what comes holds nothing up. It sets off once the next frame was shown, since Safari's clock runs while it
  paints new layers, which cost the first 40% of the way, and on a busy page all of it. What moves is put there for good only once it is over, in one
  go with the transforms' end, so a finger may scroll meanwhile. Another turn bends the same effects on
  (`slide-path.ts`): one that is stopped or replaced jumps back in Safari, and two on one property of an element are
  never to be.
  - **Where the month runs on** (`MonthController.turnTo`) the day it goes to is read at once, as after a scroll, and
    the page follows as it is over. The list goes the weeks' way, also where that day lies the other way in it, as one
    read on past the page or weeks browsed away: what is in view leaves as a copy then, and the day comes in right
    beside it (`MonthDays.turnTo`). The weeks between are drawn for as long as it takes (`MonthRun.keepTurn`, up to
    `FOLLOW.turns` weeks), or the weeks it leaves right beside those it goes to, where that is farther. The list
    slides by the days in view, those it leaves and those it comes to right behind (`MonthDays.turnTo`). Events that
    come meanwhile make days taller: what is seen stays where it is on its way, and the days after it stay right
    under it, moved by their boxes rather than by the slide (`_hold`).
  - **Where one page is drawn** (`page-turn.ts`) what goes is taken out of the card before the next page is drawn,
    the elements themselves, into an inert root beside them, and goes along on a layer of its own: Safari draws one for all
    of them anew once it is too tall, and shows nothing meanwhile. A week both pages hold is drawn once. At rest the pane and the sheet have no boxes (`display: contents`): whatever reads what an area lays out
    asks `boxesIn`.
  - **What is at hand is there from the first frame.** The page is drawn before its events are in
    (`PagesController._drawAhead`), with what the one before holds of it, and no day is called free until they are.
    The page a turn leads to next is loaded as an arrow is pressed, as a stroke goes its way and once a turn is over
    (`readAhead`). Events that come while it slides are drawn into it. Only a list that runs on has them wait for
    its end or for another turn, as they change how tall its days are.
  - **List and Summary that scroll on** slide to where ‹, ›, a swipe or Today leads by the same turn
    (`MonthDays.slideTo`), and read the day there as after any scroll. A hand that takes them meanwhile scrolls on top.
- **Motion goes the way the view scrolls,** and from the side the goal lies on. Where the card scrolls up and down
  (`scrollsDown`: every Month, List and Summary that scroll on or through a page, and
  Year's Dates by `YearController._arrive`), what is asked for comes from below or above. Everything else turns
  sideways, which alone right to left mirrors. The side is told by where the page asked for starts and what is on
  screen now, never by a page asked for in between. Days that scroll on are often put somewhere without the page
  being another, and say so (`DaysRun.takePut`). Weeks that scroll and are turned more than `FOLLOW.turns` weeks on
  slide out as one, with those they go to right beside them (`MonthTrack.takeLeaving`), and a turn that comes
  meanwhile bends that slide on, its weeks behind the ones still coming in. The month's name comes in once, as it
  is asked for.
  A swipe turns as an arrow does (`SwipeController.swipeEnded` › `turnByArrow`), but over Day Cards, which keep the
  finger's side. Search and a return to the start slide nothing.
- **A step deeper or back out.** What is opened inside the card, a day over any view or a month out of
  Year, comes up in the opening the view behind it parts for at what was pressed, and that closes over it on the
  way back (`Relay`; see [An Opened Day](/architecture-rendering#an-opened-day)). Every pair of a
  mode of Year and one of Month is walked beside the switcher's (`tests/helpers/view-motion.ts`).
- **From the first painted frame.** Every arrival is held at its first frame until
  that has been painted and counts from there (`switch-motion.ts` › `fromFirstFrame`). In WebKit a
  motion's clock runs while its view is still laid out and painted, so a view that takes 130 ms for that
  spent most of its 220 ms unseen, and a slower one appeared at rest. Give a new motion over a fresh draw the same start.
- **A view switch carries the date in view** (`PagesController.dateInView`, `PagesController.openOnDate` in `SwitcherController.chooseLayout`): a
  month's selected day, else its own (today where it holds today, else its 1st), or the other
  views' page's first day, in time order even for a list read latest first, so those three switch
  among themselves on the same days. Month opens that day's month with the day selected and as
  its tab stop; the others open the page starting that day. Where somebody has scrolled the days, the
  row read goes instead (`ReadingPlace`, `_openOnRead`): a view other than Month then stays on the page
  it was read on where that holds the day, so a list scrolled a little takes today off no other view,
  and a day or a page asked for in the same task wins over it (`aim`). Year has no page: it shows the
  day carried (`YearController.yearToDay`), and gives one only where somebody scrolled or turned it
  (`yearDayRead`). From home with nothing selected the
  next view opens on its own home; a carry that lands on a view's home is kept for the next
  switch (`PagesController.carriedDay`), as Month keeps it as its selection, so a round trip comes back to it,
  and any page, Home or Reset lets go of it. A carried day is a date, never today's token, so it
  stays put at midnight as the page it came from does. A page's load holds the weeks of the
  month its day falls in (`loadConfig`), so carrying a page's day lands on that same load
  wherever the next view's days lie in those weeks.
- **Nothing remembers a page.** A reload, a configuration change and the start of editing bring the
  card home.
- **Hiding leaves a way back.** `hide_when_empty` acts only at home and only while the legend hides
  no calendar (`_applyVisibility`): a card that hid itself on an empty page, or after its legend
  emptied it, would take the only way back with it.

## 🔀 Layout Switcher

The switcher (`rendering/switcher-controller.ts`) offers layouts, and To-do beside them: Agenda, Grid,
Month and Year, each a `View` of `config/v8/types.ts`. List and Columns are two modes of Agenda, so
`LAYOUT_OF` (`config/v8/modes.ts`) maps the views to entries, and a press on an entry draws the mode
this device last had it in. Which view that is, and everything about modes, is
[the mode menu's](#mode-menu).

There are three views at once: the configured `view`, the requested view (`requestedView`, the
device's choice, else `view`) and the effective view the width fit makes of it (`_effectiveView`).

- **No fetch.** The window's start is identical across views (`FETCH_TIME_KEYS`) and the load spans
  the longest of them (`loadedDaysToShow`), with Month's weeks added where it is reachable
  (`ViewConfig.loadConfig`), so each view draws its range out of one load.
- **Which layouts.** Two options: `toolbar → view_switcher` turns the switcher on or off, and
  `toolbar → view_switcher_layouts` lists the layouts it offers, all of `DRAWN_VIEWS` by default.
  `resolveToolbar` reads them as `viewSwitcher` and `switcherViews`, and `switcherOffers` adds
  `view` and answers none where that comes to fewer than two, as one layout draws no switcher. A
  layout left off the list leaves the load too, which is how a card avoids Month's six weeks. Year is
  never part of that load: it asks for its own events once it is drawn.
  Neither option ever writes the other: the list never turns the switcher off.
- **Kept across an edit.** The layout and its mode are two choices of the device
  (`utils/device-choices.ts` › `rememberView`), each forgotten when the author changes the setting it
  answers to and by no other edit; see [Choices Across an Edit](/architecture-data#choices-across-an-edit).
- **What it offers.** Every layout `switcherOffers` names, pressable at any width, with the
  layout drawn marked (`effectiveView`): a pick the card is too narrow for draws the list, and Agenda
  is marked, so the bar never says one layout over another (backlog item 663). The pick is held
  (`requestedView`) and drawn once there is room, so a switcher never strands a layout and a phone
  always has the way back from Month. Where Agenda is not offered, the pick stays marked, as nothing
  else could be. Reset counts a held pick whatever it draws (`_viewChoiceShows`).
- **A pick uses the page turn.** What is new moves `UI.STEP_ARRIVAL_OFFSET` from its button's side,
  starting at `UI.ARRIVAL_OPACITY` over `TIMING.SWIPE_ARRIVAL`; from the collapsed switcher's menu,
  from the side its button would be on (`entrySide`). A mode's pick and Reset fade in place,
  told by the mode on screen (`ModesController.modeDrawn`), since the configuration may stay the same.
- **What is new** is told by comparing, in one place for every change, a step included
  (`SwipeController._arriving`): all that stands under the toolbar's row where another element took its
  place, as to or from To-do or as the lists beside the calendar come or go, else the days alone.
  What is the same words in the same place stands still, which is the card's title over the heading: it
  starts on the same pixel in every layout and in To-do, so what moves there moves around it
  (`_pieces`), and only a title that starts somewhere else, as over a column beside the lists and then
  over the whole card, comes with its heading. A draw before the first frame can still change that, as
  To-do's rail does on a card too low for it, and begins the motion again (`syncPieces`).
  A pick the width still draws as List animates nothing. Reset fades in only what it draws anew: the
  other body, or the days on
  another layout or page, never the calendars it only shows again.
- **What a pick draws.** The days a fresh load draws at that width. The band a view on screen
  keeps admits only the view, at its floor, where a fresh load would fall back to the list; it
  never adds a day. Reset refits `view` by the same rule.
- **Words or pictograms.** The words show from `UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH` plus the
  commands' widths, which `stylesheet.test.ts` reconciles; `_syncToolbarLabelFit` only ever drops
  them.
- **Collapsed.** On a narrow card the switcher is one 60px button (`renderCollapsedSwitcher`):
  the pictogram of `ViewSwitcher.selected`, the layout drawn, and the month's caret, named
  "Layout: Month" from the card strings `layout` and `layoutCurrent`. Its menu is a `listbox`
  of options, the layout drawn `aria-selected`, since it picks one value, while the full-width
  segments stay toggles with `aria-pressed`. The arrows, Home and End move focus through it
  (`moveInLayoutMenu`), as they do through the start group's menu, a `menu` of items
  (`moveInStartMenu`), and the to-do view's Sort by, a `listbox` too; the filter's holds
  checkboxes and two actions. A key's pick focuses the button again. Every menu shares one frame
  (`menu-look.ts`); the menus that pick a value, the switcher's, Sort by's, the add row's and the
  choice menus, mark it as the choice menu does, a check first, tinted toward the primary color,
  and the start group's rows mark nothing. The filter keeps its checkboxes. Where a width swaps the forms while one holds focus, the other takes
  it (`_handFocusAcrossSwitcher`).
- **While editing**, the switcher shows `view` and ignores presses, and a width measured then never
  overwrites the dashboard's fit.

## 🗓️ Mode Menu

How a layout is drawn, how many days or weeks of it, and its lanes, chosen beside the date
(backlog item 763).

- **One table.** `config/v8/modes.ts` › `MODES` has a row per mode: its layout, its name and line,
  how it is counted and within what limits, and its pictogram, with lanes too. **A new mode joins by a row there**, its strings, and its view in
  `layouts.ts`; the menu, the button, the count, what is kept and what is loaded follow. A mode
  without a row is read and kept, and offered to nobody. The order is that of `layouts.ts` ›
  `LAYOUTS`, which the editor's pages and lists go by as well; the upgrade has one of its own, since
  devices' choices are kept under what it writes.
- **Column List without the room is List.** `ModesController.settleShown` puts List in its place
  (`ShownFrom.oneColumn`), so the card draws from List's own lines, its lanes and its height among them,
  and the menu checks List and says what Column List waits for. `ViewConfig.isColumnList` therefore says
  whether columns are drawn, and `asksColumnList` whether they are asked for.
- **Whether it fits** is asked of Column List as it would be drawn, a sidebar that opens by itself
  already out of their way (`CalendarCardPro._columnsWidth`). While Agenda draws Day Cards or its
  Summary the height is judged only as the menu opens (`ListColumnsController.look`), by Column List's own `height` and
  `max_height` rather than that mode's (`lengthIn`), so every mode's menu says the same. A percentage
  is one of the card's height where that is given, by a Sections slot, a panel or `card_height`, and
  counts for nothing on a card as high as its days. Whatever is drawn in the end is what is said aloud
  (`ModesController.sayRange`).
- **List, Column List and Summary are one view,** `list`, whose block says which of them it draws. So a pick between
  them changes the configuration and not the view: `SwitcherController.chooseLayout` takes the mode
  as well, and `ModesController._drawnMode` reads it back from `ViewConfig.summaryLines` and
  `ViewConfig.isColumnList`.
- **Picks are configuration.** `config/v8/shown.ts` lays what a device picked over the author's
  configuration in v8's shape, before `toRuntime` makes the views' blocks of it, so everything
  downstream reads a card as if its author had written the pick. The card's `config` is that result
  (`ModesController.settleShown`); the author's stays with the controller. A card nobody can pick
  anything on gets its own object back.
- **The button comes with the switcher** (`resolveToolbar` › `modeButton`, `toolbar.mode_button`).
  Without it `ModesController.keepsPicks` is false: stored picks are not read, a layout a device
  picked opens in the author's mode, and only the modes the layouts open in are loaded for.
- **Open to-do lists take no mode away.** The menu offers what fits beside them (`ModesController._draws`) and
  what would fit with them closed (`_drawsAlone`), asked of the card's own width: `MonthController.modeFitsAlone`,
  `ColumnsFit.fitsAlone`, and Grid and Day Cards fitted anew. Those two hold their days beside the lists, so
  they are of the first kind wherever the card has room for them. A pick of the second kind closes the lists in the
  same step as `◧` would (`_closeLists`), says so to a screen reader and hands focus on to the mode button, drawn anew
  over the whole card (`_handFocusToMode`); one that fits beside them leaves them open.
  The Lanes switch goes by the same two questions (`_lanesFit`, `_lanesFitAlone`), and an opened day's in
  `OpenedDayController` (`_lanesFit`, `lanesNeedLists`), by the `min_lane_width` of Grid's Day.
  A layout added here answers both. Where the lists have no `◧`, only the first kind is offered.
- **What Month draws** is Month's to say: `MonthController.drawnMode`, and `modeFits` for what a mode
  lacks, width or height, which the menu's last lines name.
- **What a configuration can't say** goes along as `_shown`: the views a pick can reach and the days
  and weeks to load for them, so a pick fetches nothing, Weeks from a
  whole month aside, and the most days a view draws at once.
  Fewer days than the author's are the author's days with fewer in view, as on a narrow card, and
  Day is one of them; more days are a longer `days_to_show`.
- **Kept** as choices of the device (`utils/device-choices.ts`), each on its own: `mode.` and a
  layout, `count.` and a mode for the number asked for, never the number drawn, and `lanes.` and a mode. A mode
  equal to the author's is not kept, but in Grid. While the card is edited picks go to the preview's own set,
  which is kept nowhere. See
  [Choices Across an Edit](/architecture-data#choices-across-an-edit).
- **`narrow`** starts a card narrower than its `below` elsewhere, once, at the first width measured
  (`decideStart`). A device's own pick wins, and is then kept even where it is the author's view.
- **The first frame** already names the right mode: a card with a toolbar takes its first width before
  it draws, or as a hidden one is shown (`_drawsAtFirstWidth`), and the settled width after it. The
  first earns no hysteresis. A card with `narrow` loads until its width has settled, since that says
  which layout it starts in (`ModesController.startOpen`).
- **More or fewer days** are loaded once, a moment after the last press
  (`PagesController.loadPageSoon`), and as a whole: an event over the end of the days held would
  otherwise be drawn as it was.
- **Lanes belong to a mode,** so Day can have them and Several Days not. Several Days never comes to one
  day for them: `ModesController._severalAs` says whether there is room for two in lanes
  (`ViewConfig.leavesOneDay`), counted before the filter and at the width Grid is fitted to, beside a
  sidebar or not. If not, a card that was asked for Several Days, or offers no Day, draws them without.
  One left to its author keeps drawing its one day in lanes, on the configuration it always had, and
  the menu calls it Day; its Lanes switch changes the lanes and nothing else. In Grid a press on a mode
  is kept even where it is the author's own, since it says that Several Days were asked for. No width
  stores anything. Until v8's first betas Grid had one switch, `lanes`, which is read for both modes and
  becomes two as one of them is pressed (`splitLanes`).
- **Lanes alone bring no button** (`_offersLanesAlone`), but on a card whose author wrote `lanes`, never one
  written for an older version, and wherever the device chose something about them.
- **Lanes and the filter.** Grid's days are fitted to the lanes the filter leaves
  (`LanesController.gridLanesFitted`), counted anew once its menu closes, and at once after a chip.
- **Over an opened day** (`opened-day.ts`) the switcher and the modes read the view behind it
  (`_layoutHost`), and the menu holds Lanes alone. The day's name comes first there: without room for
  both on one line the button goes.
- **The row's width** is shared by `utils/heading-fit.ts`: the date takes its short month first, then
  the button drops "· Lanes" and then its name for the mode's pictogram, and the date's year goes last; below that
  the controls stand under the date. Beside the pictogram the row's spacing closes up by `HEADING_TIGHT`.
  The year's widest month decides every step but the last, so paging moves no control; each month keeps
  its year as long as it fits itself. A resize looks out for the same widths the drawing uses
  (`_headingFits`). Without the button the date gives way alone, by the same steps. Every form is drawn once out of sight and measured
  (`_syncMonthFit`).
- **The menu** is one of the toolbar's (`menu.ts`), a `menu` of `menuitemradio` rows, a group with
  Auto, fewer and more, and `menuitemcheckbox` switches. A press keeps it open unless it holds modes
  alone, and an item at its end is `aria-disabled` and keeps focus. A press is announced once with
  the new range (`sayRange`), inside the open menu as well, since a modal one silences the page.

## 🏷️ Calendar Filter

The filter (`legend`) changes what is drawn, never what is loaded.

Its part of the card element is `rendering/filter-controller.ts` (`FilterController`, the card's
`_calendarFilter`): what this device hides, what Only shows, their memory, and whether the chips
fit. `rendering/legend.ts` draws what it describes. A member named below without a file is the
controller's.

- **Display only.** `_shownEvents` is `events` without the hidden calendars, a set replaced rather
  than mutated. Grouping, counts and the now-boundary timer read it; the cache, the page store, the
  request identity and the failure notice stay on `events`, so a press fetches nothing.
- **Synced.** Cards on one page follow `LEGEND_CHANGED_EVENT`, other tabs the `storage` event
  (`handleStorageChanged`). The switcher's view is not synced, and each choice is stored by its own
  name, so a press on the filter never writes a layout.
- **Only what it lists can hide.** A stored set and an announced one pass through
  `legendCalendarIds`, which leaves out a calendar with `show_in_legend: false`, and a press comes
  only from a chip or row it drew, or from the menu's Show all and Hide all, which act on that same
  list (`setAllCalendars`). A calendar with no chip therefore can never be hidden, whatever a
  device remembers, and a legend left with no calendar is no legend (`wantsLegend`).
- **Drawn from two things to hide.** `filterLegend` counts the calendars and lists this viewer's
  filter holds (`Legend.legendItems`), not profiles, and gives none for a single one, unless it is
  hidden or starts so. The device's choice is therefore read on a card of one calendar as well
  (`wantsLegend`), and `offersFilter` is the same count by configuration, for Reset. The menu that
  shows the last hidden one keeps its button until it closes, and `handFocusFromChips` then hands
  focus on. Fewer than two chips are always `folded`, and one profile's menu lists its members
  directly (`directRows` in `legend.ts`), which `hiddenNames` names alike.
- **Nothing stored is the configured start.** A device that has chosen nothing hides the
  calendars `startHiddenCalendarIds` names (`hidden_by_default`). Only what differs from the start is
  stored, one choice for each key, `hidden` or `shown` (`rememberFilter`), so a profile added later
  starts as its author wrote it, and one whose start is edited loses its own choice alone. Every
  reader passes the start in (`_startHidden`).
- **Chips fit, scroll or fold by measurement.** `syncLegendFit` reads the chips after a render
  and asks `ToolbarFold.chipStripPlan`: chips that fit are drawn as always; chips that overflow
  while the first three and their gaps fit the strip scroll in it (`_legendStrip`,
  `chip-strip.ts`), its fade charged nothing since it masks its ends rather than take room from
  it; below that they fold into the `menu` button, never inside a resize, since a fold can change
  the card's height. Unfolding needs `UI.LEGEND_UNFOLD_MARGIN` of room past
  whichever form comes back first, so the two cannot alternate. The plan reasons from the room
  chips that fit have (`fitRoomFromStrip` converts a strip's), so drawing the strip, with its
  wider gaps, never changes the answer. The month's name always stands in full beside them. Month and a
  day draw theirs in a grid (`.shared-title-row`), whose first column is never narrower than the name;
  beside a strip it keeps the widest month's room, and that of all an opened day may say beside it
  (`_titleRoom`), so paging moves no chip: the widest forecast the card holds, week number and second
  date, which `facts-probe.ts` draws out of sight to be measured once. A forecast that comes in may.
  A day opened again, and its month gone back to, are drawn in the form their chips had
  (`_legendStrips`, `_legendFoldBefore`), which spares most of them a second draw; another theme
  forgets those forms. The picker's arrow after the name counts as the name's. Beside
  the way back, the chips have all the row leaves as drawn (`_openedChipsRoom`). The fold and the strip are judged by `Legend.legendItems`,
  in `filterLegend()` and `syncLegendFit` alike: two readings of the chips that disagreed would fold
  and unfold them on every render.
- **The strip is the chips' own box.** `.toolbar-legend.scrolls` scrolls, so a card moving between
  chips that fit and a strip keeps every chip element and its focus. Its listeners (wheel, mouse
  drag, keyboard focus) are bound only while it scrolls, so chips that fit listen for what they
  always did. It fades as every region does (`edge-fade.ts`), told it does not scroll (`off`)
  while the chips fit.
- **A profile's chip holds its calendars and lists.** A list under a profile is one of its chip's
  `parts`, not a chip of its own (`_profileChip`); pressing it, or its menu row, hides or shows them
  together (`showCalendars`), and each id is stored where it always was. Its split
  lives in the menu, so `drawsFilterButton` keeps the button beside chips that hold one, and the
  toolbar, the row's label signature and `legendMenuMayStayOpen` all ask it, never `folded`.
- **Only is a selection of its own (backlog item 823).** `_only` holds a chip's key, or
  `ViewChoice.ONLY_UNASSIGNED` for Not assigned, beside `hiddenCalendars`, which it never
  changes; it is a choice of its own, `only`, written with the chips' in one go, travels in
  `LEGEND_CHANGED_EVENT` and the overlay's frame, and Reset forgets it. It exists on every
  card with two or more profiles (`wantsOnly`, backlog item 782), its buttons only where the menu
  lists two or offers Not assigned, and `onlyActive`
  drops a choice the card no longer offers. While it is on, `activeHiddenCalendars` is
  `_onlyHidden`: every unit, list and profile but the chip's members (`_chipMembers`: its key and
  the lists under its profile), listed or not, so a calendar left out of the filter hides too.
  `drawnHidden` gives back every list when Only shows a profile or Not assigned on a card that
  assigns (`_onlyReadsLists`), since their rows are then filtered one by one, and lanes and
  `TodoHost.hiddenLists` read it.
  Its buttons in the menu and the line under the heading are drawn by `legend.ts`
  (`renderLegendButton`, `renderOnlyLine`), styled by `identity-styles.ts`, which every card that
  offers it adopts.
- **The button marks what this device hides (backlog item 782).** Its dot (`.filtered`) and the words
  after its name come from one answer: whom Only shows, else `Legend.hiddenNames` less what the
  configuration starts hidden (`startsHidden`), so a card that starts a calendar hidden is not marked
  for it (`Legend.filterState`). Beside chips the button says it without the dot.
- **Only's button beside chips** is drawn where it saves a press (`LegendOnly.besideChips`): on a card
  with lists, else from three chips on. A card without lists where fewer than two
  profiles hold a calendar offers no Only at all.
- **A press says what it did** in the menu's status while the menu is open, its dialog making the rest
  inert, and else in the card's own (`renderLegendStatus`), below the toolbar's rows.
- **An emptied body says why.** Where every entry the visibility conditions show is hidden by the
  filter (`hidesEveryCalendar`), the card draws `Render.renderCalendarsHidden` in place of the days,
  ahead of the empty day and of a failure's bare notice, unless the days hold a to-do of a list
  shown. Its Show all, like Only's ×, goes with the press, so `noteLegendFocus` hands its focus to
  the filter's button. The Day Panel of a day whose events the filter hides draws the same
  (`_filterEmptied`), saying who is hidden where not everyone is.
- **To-dos follow their profiles.** `TodoHost.peopleFilter` hands `todos.js` the ids of the
  profiles whose chips are off (off only while everything the chip holds is), and under Only the
  profile's own lists (`whole`) and the profile, or Not assigned. `Session.filtered()` applies one
  predicate to the rows (`todos/only.ts` › `rowShown`): under Only a profile, a to-do assigned to
  it on any list shown, or one on its own lists that no profile the card recognizes was given;
  under Not assigned, every to-do no recognized profile was given. `Session.emptied()` names the
  lists it emptied, which the display leaves out as it does a hidden list. Nothing reads a row's
  assignees on a list that does not assign. A profile that holds nothing gets a chip
  (`sourcelessPeople`) on a card whose lists take assignees.

## 📋 Menus

The filter's menu, the start group's overflow menu, the mode menu and the collapsed switcher's menu
of layouts are modal `<dialog>` elements run by one controller, `rendering/menu.ts`, each its own `MenuKind`. `showModal()` puts them in the top layer, past `ha-card`'s
`overflow: hidden`.

- **Opening.** A menu grows out of its button's edge, under the button's middle, from
  `MENU_GROW_FROM` over `MENU_GROW_MS` (`grow`): a Web Animation of its transform alone, so it is
  opaque from the first frame and never writes the dialog's style. `positionMenu`, which runs after
  every update, divides what it measures by the scale it reads (`scaleOf`), as a grow may still be
  playing. A menu closes at once, and nothing grows where the system asks for less motion.
- **Every close goes through `closeMenu`**, and the card closes a menu before anything takes its
  button away: in `willUpdate`, in `_applyVisibility`, on a change of width and on disconnect.
- **Opaque surfaces.** Both read their colors off hidden stand-ins (`surfaceColor` in
  `rendering/surface.ts`) and hand them over in a custom property, never writing the element's own
  background, so a card-mod rule on it still wins. They differ under an opaque theme:
  - `paintMenu` always sets `--calendar-card-legend-menu-surface`: the see-through background laid
    over the page color, or under an opaque theme the menu's own color back, because a theme may
    write its card background as a shorthand that is no background color.
  - `paintSelectedView` sets `--calendar-card-toolbar-selected-surface` only where the selected
    segment is see-through, or its color is no background color, so an opaque theme's switcher is
    exactly what the stylesheet paints.

## 📏 Narrow Cards

As the card narrows the bar gives way in a fixed order, keeping one line per row:

1. The switcher's words become pictograms.
2. The start group folds into a three-dot menu from its end, the configuration's buttons first, then
   add. The filter never folds, which the menu has no row for, nor anything before it, nor, while ◧
   leads, the control after it (`pinnedCount`), and a menu never holds one control.
3. The switcher collapses into one button, once the start group is at its narrowest
   (`collapseBelow`): 396px for the filter, add, four entries and all three end controls. The
   start group then stays at its narrowest, so nothing comes back as the card narrows.
4. The end group never folds. Too narrow, it wraps onto its own line: below 226px beside refresh,
   270px beside two, 314px beside all three, with the filter and the menu button.

`planRow` in `utils/toolbar-fold.ts` plans from the card's width alone, with `UI` constants the
stylesheet tests reconcile, at render, from the width the resize observer reported, with no
hysteresis: every plan is one 36px line, so none moves the width it was made for.
`_syncToolbarLabels` compares the whole plan, the switcher's form included, so crossing a threshold
renders even where nothing else moved. A card not measured yet draws the narrowest row, the
switcher collapsed. Crossing a threshold can log a resize-observer loop error, which Home
Assistant's frontend discards, so only a page outside it, such as a test harness, shows one. Where
the row still overflows, `_syncStartFoldFit` folds one more step, a control and then the switcher,
never fewer.

Focus follows a folding control both ways: a control that folds while it has focus hands it to the
menu button (`_handFocusToMenu`), and the menu button, where a new width unfolds the menu and so
takes it away, hands it to the first control the menu showed (`_handFocusFromMenu`).

## 🔄 Refresh & Reset

- **Refresh.** The button and the `refresh` action both go through `_requestRefresh`, which ignores
  a press while a load runs. The guard stays out of `refreshEvents`, which a write must be able to
  force. `_refreshPhase` shows a refresh someone asked for even when it is instant.
- **Reset** undoes this device's choices (`_differsFromConfiguration`): the page, the switcher's
  choice, the hidden calendars, and an expansion where compact limits show it, never while the card
  is edited. A press
  (`_resetToConfiguration`) forgets the stored choice in one write, refits `view` first because
  home's days follow the view on screen, then goes home. With nothing to undo the button is hidden
  with `visibility`, keeping its room. Its name, `ui.common.reset`, exists from Home Assistant
  2026.2; older versions get an English name for assistive technology (`UNLOCALIZED_RESET_NAME`).
- **`idle_return`** is the same in parts (`_bringBack`), on the devices its author names, once nobody
  touched the card for long enough. `config/idle-return.ts` reads it and assumes nothing: without
  devices that make sense, none returns. `IdleReturnController` says when. It has listeners and a timer
  only on a card that can return, and reads the clock as a page wakes, whose timers stood still. Each
  choice a device keeps goes with one part or with none (`device-choices.ts` › `PARTS`), so a new row of
  the table has to say which.
- **What is open above the card** is told by the dialogs themselves (`utils/open-dialogs.ts`), since Home
  Assistant makes their elements. Each says whether it holds words somebody typed.
- **A reload** is a card new to this page on a dashboard still in the state the page first saw, so
  neither an edit nor a view opened again is one. What was chosen is left out before the first draw
  (`leaveOut`) and forgotten once the dashboard is settled, since a card may only be told by then that
  it is a preview.

## 🔍 Search Button

The magnifier (`renderSearchButton`) is drawn only with the date navigation, since a pick pages the
card. The panel is under [Search](/architecture-interaction#search).

## ☑️ To-do Controls

A card with to-do lists adds three things to the toolbar: ◧, the To-dos entry in the switcher, and
its lists in the filter. A card without lists draws none of them, and its toolbar is exactly as the
sections above describe.

### The Sidebar Button

◧ (`renderTodosButton`) opens and closes the left column: the sidebar beside the calendar and the
rail beside the To-dos view, one state for both, stored as the to-do choice's `sidebarOpen`
(`_toggleLeft`). The calendar body draws it on a card with calendars wherever the sidebar docks, which
is beside every layout from `DOCK_MIN_WIDTH`, and `toolbar → todos` keeps it (`_drawsTodosButton`),
pressed while the sidebar shows. In the
To-dos body it toggles the rail, where the rail fits (`railButton`).

**One dot for overdue to-dos.** While a shown list holds one and neither the sidebar nor the To-dos
view is open, one control carries the filter's dot and adds the count to its name
(`TodoChrome.overdueText`): whatever opens the to-dos, which is ◧ where it is drawn and the
switcher's To-do otherwise. `CalendarCardPro._overdueOn` alone decides that, and each of the two asks
it. To-do is one segment however it is drawn (`renderSegment`): a word, a pictogram, beside the
folded switcher's pill, and in the minimal switcher with or without a toolbar. The dot is drawn out
of the flow, so the switcher folds, and turns its words into pictograms, where it does without it.

- **First, and pinned.** It leads the start group (`startControls`), and while it does the planner
  pins two controls rather than one (`utils/toolbar-fold.ts` › `pinnedCount`), so the folded
  filter after it, which the menu has no row for, never folds away. The add button comes after the
  filter, in both bodies. The group draws each control by a key of its own (`renderStartGroup`),
  so ◧ coming or going as the card crosses `DOCK_MIN_WIDTH` leaves the controls after it, and focus
  on them, where they were. + turning into its room, where a body has nothing to add to, keeps +'s
  place, empty, and adds the room at the end. Were + and its room to trade places, Lit would move
  a lone button of the configuration's own to make the swap, and a moved element loses focus.
- **Its room kept.** Where the calendar body draws no ◧ but the To-dos view may, from
  `DOCK_MIN_WIDTH` on a card whose To-dos view is reachable, the row keeps its room (`todosSlot`,
  `ActionRow.spacerPx`), never pinned, folded or focused, so switching bodies leaves the switcher in place.
- **One plan for both bodies.** The To-dos body keeps the calendar body's controls and fold plan
  (`_todosBodyToolbar`), the filter included, since it hides lists there too. The To-dos body
  draws the filter as its button whatever `legend` says, never the chips, which crowded its
  heading (backlog item 708, `foldedLegend` and `drawsLegendChips` in `toolbar.ts`). A card whose
  To-dos view is reachable has lists beside its calendars, so it offers Only, or one of its
  profiles holds both and has a split: either way the calendar body draws the button beside the
  chips too, before +, and both bodies plan the same start group. The chips
  are measured and folded on the calendar's heading row alone (`FilterController.syncLegendFit`), a frame after
  the card returns to it; a switch of bodies never folds or unfolds them. Focus on a chip that
  folds goes to the filter's button, and focus on the button when they unfold goes back to that
  chip, else the first (`FilterController.handFocusFromChips`). The magnifier finds events and to-dos, as in a
  layout, the heading row holds the title, and + adds a to-do to a list the filter shows (`todoAdd`,
  `TodoChrome.shownCanAdd`). A card that has no calendar to write to keeps +'s room in the calendar
  body (`addSlot`) for the To-dos view's +, as the To-dos body keeps it while the filter hides every
  list that could take one; the room reads every list (`TodoChrome.canAdd`), so the filter never
  moves the switcher. Every such room, ◧'s or +'s, goes at the start group's end, after the menu button
  (`renderStartGroup`), where it reads as the space before the switcher rather than a gap between
  two buttons or before the first. The group keeps its width, so the switcher stays where it is; the configuration's
  own buttons and the menu button after the room, and the filter after ◧'s, close up by one place, which a gap would
  otherwise hold.
- **One width for the action row.** The action row spans the card above a docked sidebar too, so
  both bodies plan it at the card's width (`_syncToolbarLabels`), whatever the sidebar does. ◧, the
  rail, and a layout whose sidebar opens where another's stays closed never change the switcher's
  form. The heading row sits in the calendar column, so the month's short form is fitted to that
  column's width instead (`_calendarBodyWidth`, `_monthFormShort`), as are the filter's chips.

### The To-dos Entry

To-dos is a sibling of the layouts, not a fifth layout: a switcher entry is a layout or `todos`
(`SwitcherEntry`). `switcherEntries` in `config/config.ts` puts it after the layouts a card with
calendars offers, where To-dos is reachable (`TodoSetup.reachable`: the YAML writes no
`view_switcher_layouts`, writes one naming `todos`, or writes `view: todos`). Choosing it switches
the card's body (`_showTodos`) and stores `surface` in the to-do choice; the requested layout and
the view choice stay as they were, so a layout chosen from the To-dos view brings the calendar back
and is then chosen as ever. `view: todos` starts the card on To-dos over the layout
`returnLayout` names. A card of lists alone offers no entries, since its body is the To-dos view
alone, with no month, dates or filter; its magnifier finds the lists' to-dos.

- **Collapsed.** A collapsed switcher that offers To-dos is split (`renderSplitSwitcher`): the
  layout pill, naming the layout underneath, and the To-dos segment on one track. On the calendar
  the pill opens the menu, which lists the layouts alone; while To-dos shows, its first press
  returns to the layout instead and names no popup.
- **The minimal switcher.** A card with calendars whose toolbar draws no switcher of its own still
  needs a way into To-dos, so it draws `_minimalSwitcher`: the layout underneath and To-dos. With a
  toolbar it takes the switcher's place; without one it sits at the end of the title row
  (`renderTitleRow`), with the overlay's Close. That row holds no +: without a toolbar the card adds
  events only through `day_tap_action: add-event`, as before it had lists, and each list adds from
  its own card under All, its page and Today's sections (#1352). Its layout segment
  returns to the calendar and changes no layout, so it has no menu and never collapses
  (`ViewSwitcher.fixed`, `ActionRow.fixed`).

### Lists in the Filter

The filter offers a card's lists after its calendars (`config/todo-config.ts` › `filterableIds`); a
list also named under `entities:` is offered once, as a list. The chips, and the menu's rows, follow
the order the profiles are written (`FilterController.filterLegend`, A23): the menu then holds one section, **Profiles**,
a list no profile holds in a second, and Not assigned in a third with no heading. A list's chip and
row carry the `todo-list` class: an 8px ring in the chip's start padding
(`rendering/todo-styles.ts`), and the lists' heading as its description (`listsName`).

A profile holding two or more calendars and lists opens in the menu to each of them: its row, the
chevron button that opens it and its split are styled by the profiles' sheet
(`rendering/identity-styles.ts`), which a card without lists adopts too. A calendar of a
profile holding several is hidden on its own by a key of its own, `source:<profile>/<calendar>`
(`config/profiles.ts` › `sourceKey`), stored with the calendars. The hidden set is held one way
only (`collapseSources`): a profile whose every calendar is hidden holds its `profile:` key, so Only,
lanes and the to-dos' people read it as before. Every reader of an entry's hidden state goes
through `entryFiltered`. Names and colors come from `todos.js` (`TodoChrome.lists`), the automatic palette
included. Two calendars or two lists of one profile that share a name are told apart by
`utils/calendar-names.ts` › `distinctNames`. A profile its viewer's conditions leave one calendar of
several, and no list, keeps that calendar's `source:` key but draws as a profile of one calendar,
with no chevron (`rendering/legend.ts` › `sole`). The chevron's ink, the secondary text color, is
tested on the menu and under its press wash as a check is (`menu.ts` › `paintMenu`), and takes the
menu's text color where it would not hold 3:1. A profile's name is cut after two lines, and
`paintMenu` gives a row whose name is cut its full name as a tooltip, since only the open menu has
layout to tell, and the name `dir="auto"`, so its ellipsis ends it in either reading direction.

The hidden set holds calendars and lists alike, but each half is stored under its own key, the
lists' in the to-do choice's `hiddenLists`. A hidden list leaves the calendar's days, the sidebar,
◧'s dot, the overlay, search, the add form's and Move's list choices (`TodoHost.hiddenLists`), an
open peek, which closes once it holds nothing the filter shows (`TodoHost.closePeek`), and
the To-dos view, which draws from `Session.shown()`, the model without the hidden lists, and keeps
its Today and Scheduled tiles by every list, as the sidebar's Today is. Show all, Hide all and
Reset act on both halves. An open add form or details hear a change of the hidden set from any
card or tab (`TodoRuntime.filtered`): the add form keeps a list chosen before it was hidden and
takes no new pick of one.
