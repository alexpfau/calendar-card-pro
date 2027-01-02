---
title: Rendering & Views
---

# Rendering & Views

This page is for contributors changing how events look, how one of the four layouts arranges them,
how grid view measures and fits its blocks, or where a card's to-dos are drawn among them. The rule
that matters most is on the overview: the views share one pipeline and differ only in arrangement
([Four Views, One Agenda](/architecture#four-views-one-agenda)). For the map of the whole card,
start at the [architecture overview](/architecture).

## 🧱 Shared Pipeline

A change meant for every view goes into the shared modules, or earlier into processing, never into
each renderer.

**A measurement never depends on what it decided.** The card draws, measures and draws again where the
measurement changed what fits. One read off the rows it just let in can undo itself in the next draw,
and Lit runs those draws without a pause. So the card stops at `DRAWS_PER_FRAME` of them: past that it
draws once a frame and logs one warning (`_drawsWithoutEnd`). A page then flickers rather than hangs;
the warning names a fault to fix.

- **`render.ts`** draws the card shell (title, toolbar, states, errors, the ripple) and the list
  view, one table row per event, and exposes the other two renderers to the main component's view
  dispatch.
- **`column.ts`** lays the same leaves out as side-by-side day tracks, adding per-column headers
  and gutter separators.
  Where `agenda.day_cards.arrange` asks for two rows, it draws two of its grids one under the other,
  each with tracks for the longer one. A fit then says so (`ColumnFit.rows`), its `columns` still the
  days drawn. `ViewConfig.stacksDays` allows it by the configuration and the card's host alone, never by
  how tall the days come out.
- **`grid.ts`** draws the hour gutter, the timed columns, the all-day band and the now line, joining
  each all-day event's columns into one banner and placing blocks from `utils/grid.ts`. A timed
  event a full day or longer is a banner too (`multiday_banners`): grouping stamps its days
  `_gridBanner`, and the band draws its times at its ends.
- **`month.ts`** draws six week rows of seven days: Grid's banner as a bar across each all-day or
  multi-day event's days, and each timed event as one line. Which line each takes, and what a day
  hides behind "+N more", is `utils/month-layout.ts`, from the lines the card measures fit under a
  date. In a grid whose days hold three lines or fewer, `monthLastLines` ends a busy day's last line
  with its next item and "+N", one form for the whole grid; a bar that found no line there goes on as
  pieces. A calendar's `day_tint` takes its all-day events out of those lines (`utils/month-tints.ts`):
  each is a wash behind its days (`renderTint`), and each day's cell draws the line at its own foot
  (`tintFoot`), over whatever color the day has and under its focus ring. Which wash and which line a
  range has goes by the day, not by the range (`tintStretches`, Year's too), so what several
  leave no line on the day they meet has one again after it. Only such a card's weeks
  are stacking contexts, with the washes at the bottom and the cells over them. A range's name is the
  event's own bar without fill, placed last (`tintNames`) on lines that neither the week's events
  nor its to-dos hold, which the to-do file says (`TodoLeaves.monthHolds`). A range without room for
  its name is kept apart from what the layout hides (`MonthWeek.unnamed`), and the first "+N" of its
  days counts it, the to-dos' own included. Below `month → min_day_width` a day, it draws the narrow form instead: each day a number
  and a capsule of one segment per event, which grows to six and then narrows them, and under the
  weeks the selected day's list. A day's list,
  there and in the panel "+N more" opens (`day-panel.ts`), is List's rows from one day model,
  `utils/month-day.ts`, which groups the card's filtered source events rather than the grid's
  display copies, so the capsules, the list and the panel agree. The rows are drawn with
  `MonthDay.monthRowsConfig`, which puts each time beside its title; the panel fits those titles
  itself, since the card's title fitting stops at its own shadow root. Under the weeks the list
  takes the room the weeks leave, every part of a row kept to one line there. The card stages the
  day's real rows and its "+N more" out of sight beside the list (`renderListStaging`), measures
  them and the room (`MonthListFit.measureMonthList`), and draws as many rows as fit with "+N more" for the
  rest (`utils/month-list-fit.ts`, `MonthController.syncMonthListFit`); until it has, the list draws "+N more"
  alone. A narrow month with no height under a cap grows with its list instead
  (`monthNarrowGrows`). A month is one height
  before anything is drawn: a Sections dashboard's slot, which it fills (`utils/sections.ts`), or
  the `card_height` and `card_max_height` it resolves to, from `month:` or the top level
  (`ViewConfig.resolveCardSize`), which the card writes on `ha-card` (`monthCardStyle`). Unset,
  both are the same pair, taller where the
  configuration asks for a toolbar (`Config.asksForToolbar`), read from the configuration alone
  because Home Assistant asks for the rows again only when it changes. The six wide weeks share
  what the header leaves, each at
  least a date and one line, floors the card measures from the probes and writes on the month
  (`measureMonthFloors`); below them the content scrolls.
- **Month's modes.** `ViewConfig.monthMode` is the mode asked for and `MonthController.drawnMode` the
  one drawn; `modeFits` says what a mode lacks, width or height. The Day List is the narrow form at
  every width, so `monthNarrow` asks for either. Full Month in a height a host sets is judged by the
  events area it could take (`utils/events-room.ts`), never by the height drawn. Where what the small
  weeks leave cannot hold a row of the list and "+N more", `_syncShortSlot` draws the weeks alone, as
  many whole ones as fit, and a press on a day opens the Day Panel unless the author gave it something
  else to do (`pressNarrowDay`, the card's `_monthCellPress`). Both are judged
  again by `syncMonthHeights` whenever the card's box changes, since a slot that only grows taller
  updates nothing. A small month reads the Day List's lines, whichever mode it stands in for
  (`ViewConfig.smallMonthConfig`), on the weeks that mode shows.
- **`month-days.ts`** is the Day List beside the weeks (`MonthController.listsBeside`) or under
  them (`listsUnder`). The list leads: a reader's scroll makes the day at its top the selected one, and
  only a day chosen or a page turned moves the list. A day read is marked on the weeks' cells
  directly, by places measured once per layout. Days added, filled or taken away above the reader
  take their height from an empty lead over the first day (`LEAD_PX`), so nothing on screen moves and
  no script scrolls the list, which would stop a finger's momentum. A fling into the lead reads the day
  that far back, which is drawn right there; at rest the lead is made as tall as it was.
  Only the days near those in view have boxes. Safari walks every box and layer on the page for each step of
  a scroll, and on an iPhone also collects them all as places to touch, as Home Assistant listens for that on
  the whole page: with three months of days it heard of a scroll three times a second. A day further off keeps
  the height it was laid out at, to the fraction, and draws nothing in it on a screen (`MonthDays.restFar`, `data-rests`), from the end of an
  update on, once what measures titles has. It has its boxes back before a scroll, a jump, a key or focus comes
  to it (`_ready`), its titles measured then (`fitDays`). What changed in it meanwhile is measured with the draw
  that changes it, and all days are where the list's width changed or a day in reach is another height by itself. A
  height nobody told of is put right as the day gets its boxes, out of sight, by the lead over the first day.
  A month's draw is the other thing a scroll has no time for, so another month's days, and events that
  come for days nobody is about to see, are drawn once it rests (`MonthRun.readOn`). Its name and which days stand back
  change some frames later, once the weeks have set out, without a draw (`MonthController._nameRead`), as for a turn, and the next draw sets those days by the month it drew them for, since Lit leaves a class it believes is there: a flung list runs out for two or three
  seconds on an iPhone, and the heading named the month before for all of that.
- **`tile-trace.ts`** is what a scroll through days leaves on the weeks. Each day it goes past lights up and
  shrinks again, those between two scrolls the card heard of included, in the order they are passed. A tile grows for
  as long as the scroll is on its day and turns from there, as a phone's calendar has it: a day on for a tenth of a second
  comes to about 90% of its size, one on for a fiftieth to about half. As it turns it shows in full at once, however
  small. Every day takes the same time to grow, the one come to as well, since nobody knows whether the scroll stays on it:
  grown in less time, each day of a fling was nearly full as the next one came. Of days that go by faster than the screen has
  frames, 60 a second, only some light up. A turn drops those still to come, and a hidden page all of it, as an effect stands
  still there.
  Where the card or a key takes the list there (`MonthDays.leaps`), no day between lights up. A day pressed is
  marked at once, and the card draws four frames later, for the last of two presses: Safari shows nothing of a motion a
  draw comes before it has taken over.

  **A tile has one effect, which holds its whole course**, and what comes next is written into that (`setKeyframes`), by
  the clock it has. Safari drops an effect under another one that sets the same properties at its first and last keyframe,
  even while that one still waits for its `delay`, and shows the stylesheet's value until it begins. A shrink that waited
  over a growth so had every day go dark and light up twice. Anywhere else too, an effect that waits over another needs
  `fill: 'both'` or `'backwards'`. Safari on a phone does so and the iOS 27.2 simulator does not: there, the setting
  `WebKitExperimentalThreadedTimeBasedAnimationsEnabled` has to be switched on first.

- **`month-run.ts`** is what that list and its weeks have in common: which weeks are in view and
  drawn, and which three months the list holds. How the weeks follow the day read is decided from
  numbers alone in `utils/month-follow.ts`, where every number of the rule is (`FOLLOW`).
  `month-track.ts` is the weeks' box, years of weeks of one height with 20 of them drawn, those out of view hidden from
  a screen reader (`veilWeeks`): a move sets
  its scroll position once, on a whole week, and slides the weeks there. Where the weeks follow the list's scroll,
  that slide sets out as late as the last ones were on the screen (`utils/lateness.ts`), three frames at the least, and
  the one it takes over from comes on until then. Where that had not set out yet, its moment stays, so weeks that go by faster than a wait never stand still: begun at once, it had covered more than
  half a row in its first picture on a page busy with a fling. A key, a press and a hand are answered at once. It snaps by no CSS, since the
  weeks drawn are exchanged under what the browser snapped to. A hand scrolls the box as the browser
  does it (`MonthRun.runTop`, `browsedMonth`): the day read and the page stay, the heading and the
  days that stand back go by the month most of the days in view are in (`Paging.monthInView`), and the weeks go back to
  where they waited. The way back stands under the last
  week's marks, measured after every draw, or takes that week's place where they reach down to it
  (`_makeRoom`). `months-held.ts` loads the months
  beside the page as the pages they are, from the page store, follows them live, and drops them with
  the list. Two are asked for ahead of a reader, however fast, and the month
  rested on at once, with at most four others on their way. Each day is drawn from one load, so nothing two loads hold is drawn twice. The card draws
  as another month is read and as one's events come. At rest the month read becomes the card's page
  (`PagesController.adoptPage`), so home, the add button, a refresh and live updates are the reader's.
  Where the card turns no pages or a Full Month dashboard list sits under the weeks without the
  to-do sidebar having put it there (`_runsOn`), the list ends with the page's six weeks. On the
  dashboard this lets scrolling pass to the page without loading the next month. Only to turn does such a
  list run on (`_passes`), from the press until the month it turned to is the card's page: it slides as one
  that always does, and then ends with that page, with nothing moved (`_endAtPage`). `MonthDays` is told all
  along that it ends there, as its place is kept another way where it doesn't.
- **The same list under the weeks** (`MonthController.listsUnder`)
  runs on at full size, in a height the card was given (`_isGiven`), and on a card that is wide itself
  (`_wideUnder`) and as tall as the list beside them asks (`_underFitsIn`), so an open to-do sidebar changes where the list stands and not what it does. The card keeps its height with it: Full Month's own where
  that only waits for the lists to close (`keepsHeight`), else what the screen leaves. As they close, the month turns to the day
  read (`_keepReading`), and weeks that scroll stand on its week before its events are there (`_backOn`). Where the author
  has one day at a time, that day scrolls under the weeks of such a card as it does beside them (`_dayScrolls`), as long as
  the weeks leave it a row; "+N more" is a narrow card's. On a phone (`utils/media.ts` › `isPhone`) neither list runs on but at full size, and the
  one day stands under the weeks at every width, so a finger scrolls the page (`_leavesToPage`). A folding iPhone names its
  outer screen unfolded too, so a window larger than its screen goes by its own width. `onPhoneChange` tells a card whose own box
  stays as the window around it becomes a phone's. The editor's preview of full size says that it is one
  (`setPreviewFullSize`). It is drawn by the same three modules: a run knows how many weeks it shows, six or the one being read
  (`MonthRun.foldRun`), and every rule takes that number. There the box is as tall as its weeks, which
  are as tall as their days and measured once for a width and a font (`weekPx`). `_syncUnder` reads the
  room the card's own height leaves, never what is drawn: whether all six weeks leave the list a row,
  and a few, decides whether they can be shown and how the card opens; what a viewer pressed wins while
  it fits. The button and the way back stand in the line of the day's name, which leaves them room, so
  neither takes a row from the list. A press slides the box and its weeks together
  (`MonthTrack.growTrack`).
- **`weeks-run.ts`** has the weeks of a wide month scroll (`MonthController.weeksScroll`, where
  `EventsRoom` finds the height), on the same track. The week on top leads: the heading and the arrows
  go by it (`weekOnTop`), and at rest it is made the card's page. The page may come later than the
  weeks, so everything a viewer does goes by those in view: `PagesController.pageRange` answers with them
  (`MonthController.weeksOver`), and so do Add, the date picker and a switch of the layout. The week on
  top is kept by its date (`Paging.KeptDay`), as are those of the small month beside or over a running list,
  so another first weekday or time zone, and a card taken off the page
  and put back, leave it where it is; editing takes the weeks home, page or not. They scroll only where
  every week of a page fits with its dates and a line (`_weeksFitIn`), so the days named are the days
  shown. A hand never waits for events: at most 14 weeks are drawn, each whole from one load,
  the page's own or one `months-held.ts` holds (`heldWeeks`). Those loads are counted from where the card
  opens, at least eight weeks each, so they stay the same however the reader moves. At rest as many weeks
  as are in view are loaded before and after them, and twice as many the way a reader goes. 32 pixels of the box
  show the weeks before and after, split anew once the week the card opens with has left the top
  (`WEEKS_DRAWN`), and the fades cover no more.
  A draw is the whole card's, so while the weeks scroll there is one only for weeks not drawn yet, or for
  events of some that are (`differs`). Another month is named in the title's words alone
  (`MonthController._nameWeeks`), the fades take their new split where they are (`keepEdges`), and the
  toolbar's dates and the card's page follow at rest.
- **No day of those weeks is asked for twice.** A page of weeks starts where a reader rests, so its load
  overlaps others. `joinLoad` asks only for the days no load holds or is about to
  (`EventUtils.missingDays`) and makes the page's entry of the rest (`joinHeldDays`), as old as its
  oldest part. The page store lets such an entry go first, since it can be made again. Loads are joined
  only where they say the same of every event two of them should hold; else the page is asked for
  whole. And none is relied on from before a write, a refresh or a change its calendars told of
  (`readingOf`): a page turned to is drawn from it while it is asked for again, weeks scrolled to wait.
  Loads are held for the time zone they were asked in (`keyOf`, `coming`), and those still on their way as
  it changes are waited for no more.
- **A card's own number of weeks under a list that runs on** is the running month with that many weeks
  (`MonthRun.setWeeks`), none of whose days stand back. Its page is the weeks in view, or folded the
  page the week read is in, and its months are held by loads long enough for them.
- **`card-size.ts`** sizes the whole card in every layout. `card_height` and `card_max_height`,
  from a layout's block or the top level (`ViewConfig.resolveCardSize`), are written on `ha-card`,
  a flex column, and the events area takes what the header leaves (`FILL_CARD`), as it does in a
  Sections slot: List scrolls in it, Columns leave room under their days, Grid compresses its
  hours down to `UI.GRID_MIN_HOUR_HEIGHT` an hour and scrolls below that (`fillsCard`), and Month
  writes its own (`monthCardStyle`). `height` and `max_height` still size the events area alone,
  and a `card_height` that is a length sets `height` aside.
- **`utils/default-height.ts`** is the height of a card nobody gave one, by its settings and never
  by a day's events: a month's rows of a Sections dashboard where a viewer can reach Month
  (`shown.ts` › `reachableModes`), else ten, or the same in pixels where a dashboard has no rows.
  Day Cards alone, or a Grid alone whose hours are set, are as tall as what they show; beside others,
  such a Grid scrolls through its hours (`keepsHours`). It is Month's own on a card that opens in
  Month, the screen's in a panel view, and none on a phone (`media.ts` › `isPhone`), under `scroll: off`
  or in a list with a limit. Only a missing `card_height` asks for it: `auto` is a line like any other, and
  the upgrade writes it into every older card without a height (`config/v8/migrate.ts` ›
  `keepHeight`). `withDefaultHeight` writes the height into the configuration the card draws from, once
  a viewer's picks are in it (`ModesController.settleShown`), so whatever asks whether the card has a
  height finds one. `getGridOptions` answers from the author's configuration alone, and
  `DefaultHeightController` keeps that answer: Home Assistant lays the card out by it until it asks
  again, which the card has it do as a window is dragged across a phone's width.
- **`grid-controller.ts`** and **`month-controller.ts`** are those views' parts of the card element:
  Grid's fitting passes, its cascade threshold and its now line's clock; Month's form, its line
  capacity and list fit, the selected day and the focus among its cells. The card calls them in
  `updated`, from its resize observer and on disconnect, in an order that matters: Grid's fit before
  what is pinned, Month's capacity before its list. They ask for a render only where a measurement
  came out differently.
- **`lanes-controller.ts`** and **`scroll-controller.ts`** are what several layouts share of the card
  element. The first works out which lanes a day draws, whether List draws them beside or under one
  another at this width, and their names; the second runs the events area as it scrolls: days that
  scroll sideways, the rows pinned over a scrolling body and whether the area is a tab stop.
  A Grid gutter that isn't in plain pixels, such as a percentage or a variable, is resolved there once, in
  pixels, for every box of the grid: WebKit loses a percentage on the way into a subgrid, and days that
  slide would take it of all of them. A hidden measurement track is kept and observed for it, so theme
  changes reach the grid even when the visible boxes keep their size.
- **`leaves.ts`** holds the axis-agnostic pieces: the date block, the event body, weather badges,
  the today indicator and the accent bar.
- **`presentation.ts`** computes everything about an event that does not depend on layout: ended,
  running (`isEventCurrentlyRunning`), the "Now" label, accent colors and the parts its body draws.
- **`styles.ts`** puts the card's one stylesheet together (`PIECES`, joined as `cardStyles`) and holds the rules every
  view shares and the dynamic style properties. Each view's own rules are in `styles/`: `list.ts`,
  `column.ts`, `lanes.ts` (List and Columns), `grid.ts` and `month.ts`, and `day-press.ts` for a day
  that answers a tap in any of them. The order of `PIECES` is the cascade, and a
  view may have several: List's day table and date column come before the shared rules for what a day
  draws, which refine them, and each view's main piece comes after. A new piece needs its place
  chosen. A selector with `:has()` never shares a list with one that does without: Chrome before 105 drops
  the whole rule for it, so each has a rule of its own. Nor does a `*` stand behind one: Chromium keeps
  one list for the whole card of what stands behind any `:has()`, and a single `*` in it has whole days
  styled anew in every view. `tests/has-selector-lists.test.ts` holds both. **`accent-text.ts`** pairs each
  color the `accent` sentinel governs with its custom property and imports no CSS, so the editor can
  read it.

`event_gap` is decided once (`hasEventGap`) and drawn per view: a spacer row in list and in a
month's day list (`renderEventGapRow`), `row-gap` in column, nothing in grid.

## 🎨 From Calendar to Row

What a row shows is resolved on the display copy, one module per step; `_source` is never changed
(see [Event Data Flow](/architecture-data#event-data-flow)).

- **Matching.** `processEvents` stamps `_matchedConfig`, the calendar entry an event matched, and
  per-calendar options are read from that stamp, not from the live configuration.
- **Names.** `utils/calendar-names.ts` is the one resolver wherever the card names a calendar:
  the first non-blank `name`, else Home Assistant's `friendly_name`, else the entity id.
- **Colors, icons and pictures.** `utils/entity-colors.ts` defines the `home-assistant` and
  `accent` sentinels and fetches registry colors once per page, only for a card that uses them.
  Icons and person pictures come from entity state on `hass`, with no fetch.
- **Text.** `text-replace.ts` applies `replace_pattern` for display only; `event-age.ts` turns a
  `YEAR=` marker or per-calendar `year_pattern` / `year_field` into an age; `format.ts` formats dates, times and locations; `links.ts` returns
  text and link pieces, never markup, and links only `http` and `https`.
- **Weather.** `weather.ts` matches forecasts to events; `weather-i18n.ts` words conditions in the
  card's language, not the user's. Each view's weather is resolved with the rest of its
  configuration (`resolveViewWeather` in `config/view.ts`), so a renderer reads `config.weather`
  and draws per layout without knowing it; the card subscribes once to every forecast the views
  it can show need (`weatherForecastTypes`), so switching views never subscribes again.

## 🧩 Stable DOM & Accessibility

The event markup is held stable because card-mod rules and the snapshot tests depend on it. The
accent stripe is the one structural exception: an `.event-accent-bar` element, the first child of
every list and column event and every timed grid event, painted from
`--calendar-card-event-accent-bar-color` (see
[Card & Event Classes](/features/class-names#card-event-classes)). An intentional markup change means
reading the snapshot diff and committing it, never `vitest -u`.

- **Tap targets.** `activation.ts` marks a tappable event with a Lit property
  (`calendarCardEventTap`) that leaves no trace in the markup. List view puts `role="button"` on a
  `div.event-button` inside the cell, never on the `<td>`. Empty-day rows and the grid's `+N` block
  are never targets, and nothing is added while neither event action runs anything.
- **Day names.** Each event button is described by its day's header (`aria-describedby`,
  `dayLabelId`), so identical events on different days are announced apart.
- **Whose it is** (backlog item 783). `utils/label-names.ts` › `eventOwners` says whose an event is:
  its calendar's profile, the calendar too where the profile holds several, each contributor of a
  merged row. `announce` turns that and the labels into the names an event is announced with, and is
  the one place that decides what says them. Where the faces and labels drawn say exactly those, they
  are left to. Otherwise `contentParts.hiddenLabelNames` says all of them in text nothing shows
  (`.label-name`), and faces and labels are decoration, so nothing is read twice or out of order. A
  Month line or a banner that draws a face, a tag or a picture always says them there (`lineNames`),
  since those give way to the title on a narrow line. To-dos say it in their controls' names
  (`todos/people.ts` › `ownerNames`).
- **Grid names.** `grid-accessibility.ts` names timed events independently of visual clipping and
  hides the visual subtree from the accessibility tree. The faces and pictures in it carry no name
  of their own (`silent`): Chromium reads such a name even inside a hidden subtree.
- **Pictures** (backlog item 698). Every `<img>` the card and its editor draw comes from
  `picture.ts` › `renderPicture`: labels, lane heads, to-do list labels, the all-day pill, a
  picture today indicator, an event's map tiles, and the editor's rows and layout pictures. Each
  one carries `decoding="sync"`. Left to choose, WebKit may decode a still picture over 500 KB
  decoded (a 512 × 512 person picture is 1 MB) asynchronously and paint nothing in its place
  meanwhile. One route there is a new `<img>` first painted into a compositing layer's first
  paint, which a fade or slide can create. In Safari, a lane's face painted blank that way for 40
  to 85 ms on each layout switch while its ring and name painted at once. The attribute makes the
  browser decode as it paints; Chromium decodes while rastering and is unchanged by it.
  `tests/picture-surfaces.test.ts` scans the TypeScript syntax tree for image tags in strings
  and templates, image creation calls regardless of tag casing, and `Image` constructors,
  including `window.Image`, `globalThis.Image`, and `self.Image`, outside that template.
  A clone of a drawn picture keeps the attribute. Page and destination changes animate only the
  live incoming block, headings and pictures included.

::: warning Grid Structure Observers
The card's mutation observers take any element added to or removed from the card for a change in
the grid's structure, and refit every block. Draw transient state, such as a press wash, a search
ring or a surface reading, through attributes, template-bound classes or custom properties, never
by adding an element from `updated()`.
:::

## 🛌 Cards Far Out of the Window

Safari goes through every box and layer on the page for each step of any scroll, whatever scrolls, and a dashboard with
a dozen of these cards scrolled at 11 to 14 steps a second on an iPad. Nothing but having no boxes takes a card out of
that; one with `content-visibility: hidden` costs what it did. Chromium puts all of a page's layers together anew for a
scroll in a card, 260 ms for seventeen cards. So in those two a card more than a window and a half out of view
rests (`far-cards.ts`, `data-rests` on its `ha-card`): its body is `display: none`, its height a fixed one, and its
heading and toolbar stay. Firefox scrolls such a page as well as a short one, and has none at rest.

- **It is never seen that way.** The scroll itself wakes what it leads to, in the event the browser tells of it in and
  so before that frame is painted: what is within a window and a quarter, and what 600 ms more at that speed would
  bring there. Giving a card its boxes back takes 20 to 50 ms, so it is one a step, and more only where they are in view
  by the next. An `IntersectionObserver` does the same for what moves without a scroll; a browser without one has no card rest.
- **Nothing measures it.** A draw wakes the card first (`performUpdate`), and so do another size of its own, a font that
  has loaded, leaving the page and going back to its start by itself (`idle_return`). Every `ResizeObserver` is made by `watchSizes` (`utils/rests.ts`, and `todos/rests.ts`
  for the to-do file), which says nothing of an element at rest. It tells the size once the element has its boxes
  back where that is another, or the card's text is in another font by then (`data-rests-anew`): to measure all of a card
  again was half of what it took to wake it.
- **What measures it later waits.** A fit asked for in a draw, or by a theme, a font or a picture, runs in a later frame,
  and a card at rest by then has no sizes to give: every title would be blank. So it is asked for through `measureSoon`
  (in the same two files), which waits for the boxes where they are gone: the card says on its `ha-card` that they are
  back (`BOXED`). Only what was asked for is measured then, and seldom anything, as a card rests no sooner than 400 ms
  after its last draw. Its name for a screen reader is in a shadow root of its own, as the title scroll hears every
  text in the card's.
- **The time passes it by.** A clock, a countdown, a now line and an event that begins or ends ask for a draw with
  `_passTime` or `putsOff`, which a card at rest puts off: all of them waking, drawing and resting again had Safari's
  page stand for 200 ms at each full minute. They catch up while nobody scrolls, be it the page or a list
  in a card (`Page._catchUpIdle`): one card every second and a half, those left over from the minute before first, then
  the nearest. It wakes, draws and rests in a task each, and a finger between the first two stops the second. One that a scroll wakes before that
  draws in a step that wakes no card (`Page._catchUpAhead`), else in the pause after it (`Page._wakeOn`), with a jump at
  once, and always before it is seen. The draw sets their timers again, but for the now line's, which goes on and only
  notes the day, and the clock's, which waits for midnight meanwhile (`_tickClock`). Another day, events that arrive, a
  theme and a configuration still draw it where it is.
- **It is as it was.** The scroll positions in it are kept, as Safari has some of them back short of where they were. Its
  height is measured again after the window has another, as a card's height may go by that, and a card as wide as what is
  in it never rests.
- **Somebody goes through the page.** Tab and a search by the keyboard wake every card for five minutes. So does a scroll
  that no finger, pointer, wheel or key made and that none goes on from (`Page._wasAlone`), until the next one by hand: a
  screen reader has what it comes to scrolled into view, and no press of its own is heard. Until the first such scroll it is
  among the cards near the window, which are whole. Whatever order it goes in, a card at rest has its heading and, at its
  end, an element of its name to come to (`FarCard.prepare`), and that scroll brings the card back before the next step. A dashboard being edited has none at rest, nor has one
  being printed.
- **It costs little.** Whoever flicks down a page once mostly does again, so the pause after a scroll brings back the next
  three and a half windows that way (`Page._wakeOn`), and cards rest only once the last of those is awake and a second and a half has passed, so that a page
  comes to a stand-still however many it has.
  They rest one at a time, the furthest first, or two windows behind in a scroll that goes on slowly, never ahead of it. A
  page with one card has no listener, timer or observer for it, and full size takes no part.

## 🌫️ The One Fade

`edge-fade.ts` fades everything that scrolls inside the card at the edges where more waits. A region
is its scroller with the `fadeEdges` directive on it; `todos.js` takes the same directive through its
kit (`fade`). Give a new scroller the directive rather than a mask of its own, and list what stays in
place over it.

- **A mask, on content alone.** The content pales and nothing behind it changes, so a scroller never
  has a background, border or shadow of its own. A menu's rows scroll inside its frame
  (`.legend-menu-list` and its kin), the event popover's and date picker's content inside the glass
  (`.panel-body`), the rail's inside its panel (`.todo-rail-scroll`).
- **Pins.** What stays in place is read by the region's `pins`: the rows `syncHeadPin` pins and List's
  dates or the hour axis (`ScrollController.areaPins`), a popover's foot, a sidebar tile's title. The
  gradient is clear over them. Whatever moves a pin outside the region's own size asks for a fresh
  reading (`measureEdges`). A scroll bar beside the content has a layer of its own and never fades.
- **No size is read while scrolling.** A resize observer measures the region and its children after
  layout; each render observes the region again, which reports it in the same frame. A scroll reads
  its position, compares it with the last, and writes only while an end is within a fade's length.
  The mask is written on the element, never as a custom property, which every descendant would
  inherit and be restyled for.
- **Focus.** The region's scroll padding is the pins, the fade and 4 px for a ring, so what takes focus
  or is scrolled into view lands clear. An item too tall for the room between both fades shortens
  them and the padding while a key holds it, and the region scrolls it between them itself. Code that
  scrolls a region itself keeps the same distance, and says so (`follows`) where a scroll from the
  region would stop its own, as a page of Year's months on its way.
- **Whole columns.** A region that rests on whole columns says how much room lies before the first one
  in view (`lead`) and after the last (`trail`): the fade covers that and none of the column.
- **What scrolls sideways ends where the card's room at its side begins**, as the toolbar and every row do.
  Column List's area stops there. Day Cards' and the Planner's take some of it in, for a wash or a dot past the
  last day, and say how much (`cut` before what stays, `cutEnd`): nothing shows in it but at rest at that end.
  The region is clipped there as well as masked, since a mask leaves what it hides to be pressed; its scroll
  bars stay whole. Year's Month Columns alone use that room, for a glimpse of the months on either side.
- **A focus ring at the end.** While a key has something focused, Column List's fade reaches no further than
  the room after its last whole column (`trailFocused`), so the ring of an event there stays whole. What
  takes focus is kept clear by that same room from the start, as a browser scrolls for it before `focusin`.
- **Something held.** A mask pales whatever is drawn in the region, on top or not, so Grid draws no
  fade while a press moves or draws an event (`holdEdges`).
- **A line instead.** Under forced colors, more contrast or less transparency, `.edge-line`, one box
  after the scroller, draws dashed borders on the same edges. It is the one element drawn outside
  Lit, added once per region and then only restyled, since a node added to the card refits Grid.
- **Whole rows.** A region that comes to rest on rows whose first line has to stay whole keeps some of
  the row before (`before`): the fade at its top covers only that, and the rest lands under it.
- **What it says.** `aria-description` on the region, or on the named element around it (`says`), is
  written as it is measured and once a scroll has settled. A region without a role is a named group
  while it has something to say.
- **Left out:** text fields of several lines, which scroll inside a tile of their own; a fade there
  would pale the line being typed and the field around it.

While something of a region has scrolled past its top, the region carries `data-scrolled-under`, and
while something has scrolled past its start, `data-scrolled-beside`. The rule under the day's name
over a narrow month's list shows by the first, so a list at rest has none. Give another line under a
fixed heading the same attribute rather than a scroll listener of its own.

### The Ground Under Pinned Rows

What stays while the events area scrolls has to hide what passes under it, and a theme made for a
wallpaper makes the card's background see-through. So everything pinned stands on one opaque color
(`styles/pinned.ts`): the one the card is painted in, over the theme's `--primary-background-color`
where that is see-through, as the menus are (`surface.ts`).

- **Read off the card, once.** The scroller reads `ha-card`'s painted background as something first
  scrolls under what stays, and writes it as `--calendar-card-ground` (`edge-fade.ts`): a card-mod rule
  counts as a theme does, and a gradient or an image counts as clear. It reads again when the card
  redraws and once `ha-card` has faded into another color, and never on a scroll.
- **Only while something is under it.** The two attributes above switch it on, so a see-through card at
  rest shows no solid strip. They count from the first pixel, where a fade allows one. In the list
  beside a small month, `month-days.ts` marks the one day whose name stays over its rows.
- **A new pinned box** paints `PINNED_GROUND` and is added to the rule that sets
  `--calendar-card-pinned-ground`. What it draws around itself, as a date's tail, inherits it.
- **A button over what scrolls** needs a ground under its tint too, as the toolbar's fills are
  see-through. "Show week" and the way back stand beside the list under the month, so that list's
  `ground` has the color written on the box around both. One over rows at rest as well, as "Show all"
  under List in columns and the way back over a wide month's weeks, is opaque by itself, in
  CSS alone: the card's background over the page's color over black or white, whichever the theme's text can be
  read on. A new one joins the three in `styles/pinned.ts`.
- **Two pixels past a row a fade begins at** (`PINNED_REACH`). The row's foot and the mask's edge are
  each rounded to the screen's pixels, up to two apart, and what scrolls would show unfaded between
  them. A new pinned row with a fade under it takes this too, and tells the fade its height with
  `ownSize`, never `offsetHeight`, which rounds. Where several rows could stand at that edge, as
  the months' names in Dates can, it isn't the row's: a strip of its own stays at the edge
  (`.year-list::before`), so the other names cover no focus ring of the row under them.
- **Full size** takes such a color on the window itself (`layWindow`) and hands it on as
  `--calendar-card-ground-under`, which the card's own ground then lies over, so nothing stands out
  inside it. An opaque theme's window is left to the stylesheet.

## 📰 Column List

`agenda.mode: column_list` runs List's days in columns. `rendering/list-columns-controller.ts`
measures the days where they stand, `utils/list-columns.ts` decides on those heights alone what goes
where, and `rendering/list-columns.ts` draws it, List's own rows throughout (`renderDay`). In List a
card makes a controller only where its menu could offer Column List, and it measures nothing but whether
the columns fit. A viewer's pick of either, and a card too narrow or too low for the columns, change the
mode in the configuration drawn ([Mode Menu](/architecture-toolbar#mode-menu)); the controller goes on
with one column, so the row read stays where it was.

The columns come in two kinds. Kept to pages (`scroll: off`, a limit, `skip_first_events`,
`latest_first`, no date navigation) they hold the card's page. All others scroll on without an end, which has
[its own section](#columns-without-an-end); what follows holds for both but where it says so.

- **One flat run.** `.list-columns` holds the days in reading order with a `.list-break` between
  columns, which takes a whole line of the flex box, so a day wraps where the plan says and never
  where it happens to fit. Reading order, Tab order and DOM order are therefore one, and a day keeps
  its elements from one plan to another and between one column and several. A day that is divided
  carries the run it draws (`EventsByDay._part`).
- **On a page, each column is filled to its end** (`utils/list-columns.ts` › `arrange`), and a day goes on in the
  next. `arrange` goes over every place a column could end and takes what costs least (`COST`): first
  no date left with one item of a day that has more, then, where the columns scroll, as few of them as
  it takes, then as few items as can be that stand in a column without the rest of their day; among
  equals the first columns are the fullest. So a column may end early to keep a day of three whole.
  Filling one column after the other can't do this: a height with room for one item more may leave the
  next one alone, or need a column more. A self-sizing card takes the lowest height that costs no more
  than the greatest it may have, so it grows by an item where that keeps a day whole. Columns left
  without anything give their width to the others (`_work`).
- **One answer to whether they fit** (`columns-fit.ts` › `ColumnsFit`), which the menu's row, the
  card's form and the columns all go by. Columns need the one wide line and a floor under the height
  the events area _could_ have (`utils/events-room.ts`): the height the card is given or wrote, else a
  month's default and the screen's. Both have a band to stay in. Only the width, that height, the
  configuration, full size and the viewer's choice may change the answer, never a drawing: a quiet
  week cannot take the form away, and the row that the menu's own button brings is counted whether
  or not it is there. **Nothing the columns draw may feed what they are measured by**, so the list
  also counts as one width, whatever its columns take (`_write`).
  The room is read by `form-room.ts` › `FormRoom`, which Day Cards' floor uses too
  (`day-cards-fit.ts` › `DayCardsFit`).
- **The way back is exact, and the way on goes by the row being read** (`reading-place.ts` ›
  `ReadingPlace`). Each layout and mode keeps where it stood last (`_stands`): its page, what was
  selected, by identity, and how far it was scrolled, with the size it had then. `standAgain` returns it
  there to the pixel, until somebody scrolls, turns the page or selects a day anywhere, which clears
  them all. Year and the Day List put themselves back, once nobody sends them to a day. A layout nobody
  has been in yet goes by the row.
- **A place is given back only where what stood there still does** (`_isUnchanged`): the item at the top
  and the row are marked with how far into the days they are. The same height says nothing, since
  midnight moves a page counted from today on, and an event can go from before the row to after it.
  Otherwise the row goes back to where it stood under the top, or its day to the top, on a page that
  holds the day (`_openStand`). Newer events that come in just after are held to the same (`settle`).
- **The row is one for the card**: the uppermost item wholly in sight where somebody scrolled the
  events area, the earliest day's where several are level. It is told by its calendar, owner, uid and
  occurrence (`utils/event-key.ts`), or by a to-do's list and uid. In sight is what neither the rows
  that stay at the top, as measured, nor the fade under them cover (`covered`). They are measured only
  once the layout is drawn, so `settle` places it once more then. WebKit would move the area on by their
  height as they begin to stay, so it is kept from anchoring the scroll for a second (`_holdStill`).
- **Whose scroll it was** decides whether anybody went anywhere (`_scrolled`). A hand on the area makes
  it a reader's. A scroll that comes with another size of the days is the browser's, as when the
  calendar filter hides some of them, and the row stays, or its day while anything is left of it.
- `hold` notes the place before the days are drawn another way, with what has focus, and `give` brings
  it back once they stand. A switch asks for it itself (`SwitcherController.redraw`); the sidebar and
  To-do, which build the events area anew, are told apart before each draw (`beforeDraw`). A return to
  the start ends it all (`forget`).
- List's columns, the Day List, one day's hours in Grid and the Planner scroll by themselves. Each says
  what was read there (`wentTo`, `hours`), and the first three show an item read elsewhere
  (`columnFirst`, `bringItem`). `GridRoom.placeHours` runs before `give`, and the Day List is placed
  after it, so its item waits for that (`_itemToBring`). The day read in the Day List is the one its
  weeks go back to from wherever they were browsed to, and so the one another layout opens at.
- **Measured before the paint.** `sync` runs in the card's `updated`. A row is as tall in any column
  as in another, so one reading at the columns' width is enough. Where the plan differs from what was
  drawn, the days are drawn once more in the same frame. A width measured before is not laid out
  again until a row at the current one changes.
- **A date at the top stands level with its first event's title,** by a box over it (`date-level.ts`,
  `.date-level`) set in the event's and the weekday's own font sizes, so the browser resolves whatever a
  font size can be. A List and its lanes draw it where `date_vertical_alignment` is `top` (`dates-on-top`
  on the card), Column List always, which reads its height as part of the date's. The events start at the
  top there too, and a day whose date is the taller has its room below them. A Summary's number stands in
  the middle of its first line: the table's row brings the two level by an empty box in the middle of each.
- **Two plans, in this order.** All of it in the columns in view (`planInView`), or as many columns as
  it takes, scrolling sideways (`planScrolling`).
- **Sizes are written on elements**, never as custom properties, which every row would inherit and
  be restyled for.
- **The events area scrolls**, as it does for lanes, snapping to columns. The place is the first row
  of the first column in view and the item with focus, held across every plan (`_hold`, `_settle`) and
  said even for the first column, since WebKit follows a snap point of its own as they move. A row is
  named by its day's date and by what it draws (`dayKey`, `dayRowKey`), never by its place or by the
  day's `timestamp`, which is its first event's and moves as another comes in before it. As the
  columns become one and are columns again, the row read stands as far down the screen as it did
  (`_left`), and the page keeps the row it opened at and the way back (`_kept`). A menu open then
  closes before the page scrolls (`_scrollPage`), since it would go off the screen and leave the
  dashboard locked under it.
- **Paging** starts the next page at the first day not wholly in view (`nextPageStart`), or inside a
  day taller than a page, and keeps the way back (`turnColumns`). Where a page opens inside a day is
  held by the day, never as an offset alone, since home is another day after midnight. What
  counts from a window's first day, a limit or `skip_first_events`, would count anew from a page
  started inside it, and a list that puts the latest day first reads back in time. There
  (`_readsWholeWindows`) › draws the same page again from the first day not wholly read: the days as
  grouped and limited, cut before that row (`draw`), and turns the window once its end is in view. A
  day too tall for a page goes on in the same way everywhere, so ‹ has one way back. A page counts as
  arrived only once every calendar has answered; one press waits for that. `tests/list-columns-card.test.ts`
  › "reading on" compares what random cards show stop by stop with what one column shows. A layout switch carries the first item in
  view, whose column stands first again on the way back (`columnFirst`).
- **A day opened over it** (`opened-day.ts`) takes the list off the page, so the columns let go of the
  events area and hand it back unscrolled. The card asks `stands` for the height they had, and the way
  back places nothing until they stand again (`unsettled`). A date that goes on opens its day too, for
  a pointer alone. A date in a column cut off at the edge opens its day from there, and Back leads to the
  columns as they stood (`revealDay`): neither the press nor the focus that comes back slides them
  (`stay`), and the date keeps that focus. Where it no longer stands where it did (`standsAt`), as in
  another width, and for a day turned to meanwhile that its page holds (`PagesController.holds`), the
  date is brought into view by no more columns than it takes; any other day comes first.

### Columns Without an End

`rendering/list-run.ts` › `ListRun` numbers the columns, all one width, and stands them on the same track the
weeks use (`month-track.ts` › `MonthTrack`, told by a `TrackLine` that this one runs sideways, from the right in
a right-to-left language). The scroll position is a column's number times that width, so nothing drawn is ever
measured for it, and it is written by a move of the card's alone, never under a finger.

- **Every column is as wide as the others,** whatever the card's width: `column_width`, larger where the reader's text
  is (`utils/text-zoom.ts` › `textLengthIn`), and no wider than the card. `columnsIn` counts those that stand whole,
  which ‹ and › turn by. What is left beside them shows as much of the next as it holds, under the one fade. The mode
  has a line of its own, `COLUMNS_LINE`: one column and about a third of the next.
- **Filled outward from one row** (`utils/columns-flow.ts`): downward after it, upward before it. The day the
  card opens on starts a column whichever way it is come to. A column before the reader is drawn once it is full;
  one after may be drawn while more is on its way, since nothing in view moves as it fills.
- **The start is a place, not a day with an event** (`_bareStart`). While nothing from there on is known, its column
  holds the note and stands first, so no order of answers opens the card elsewhere. Until a reader moves, what comes
  in fills the columns from it.
- **What is in view stays.** The two ways to fill cut a day at different rows, so columns that stood on the page
  are kept while they hold what there is and still fit (`_keepInView`), and only those around them are filled anew. Those
  right before them are kept on the same terms, so a reader who turns back finds the columns as they were.
- **So does a long way back.** Where each column in view began is remembered by the row the next one began with
  (`_seen`, for the last few hundred), so days let go of meanwhile are cut again as they were read. It holds only
  while they still fill that column right up to the next one (`_cutAsSeen`). Where they don't, it is filled upward.
- **From right to left, the track's end stays while a hand has it** (`ListColumnsController._endOf`). Chromium counts
  the scroll position from that end then, so an end moved for days that came in would take the reader along. It is
  laid some columns past the last one for that, as long as more may come. What says where it is (`.list-reach`) stands
  beside the columns: in them it would slide along as they come to rest, and take the end with it.
- **Heights are kept by the day,** and only a part that was never read, or draws something else, is measured. The
  columns around those in view are drawn once the browser has painted, and a view on its way has come in.
- **The days** (`rendering/list-days.ts` › `ListDays`) are the card's page and loads on either side
  (`months-held.ts` › `MonthsHeld`), grouped together. What is known is asked per calendar: a day has what the load
  that heard from it last says, so an event another load failed for is never lost, and a page read before never
  covers what came since. Days the page leaves that no other load holds become one of the loads (`_keepLeft`), as
  more is only ever asked for past the outermost of them, never in a gap between. The loads are laid from the start
  on, by what two screens take and never by `days_to_show`, which only decides what the card's own page asks for, as every layout shares it.
- **The search ends by the dates alone** (`_lastBefore`): where nothing comes for longer than a year after the last
  event, wherever a load happened to reach. The end says how far it looked, or which calendar failed among those days
  (`_unheard`).
- **What is held has a bound,** however far a reader goes: three screens on either side, or a year where those hold
  fewer days, and one load more (`_farthest`). That is up to eight loads. The heights go with their days. A refresh
  asks for the load being read first and for the others two at a time. The subscriptions are those of the loads, opened
  again after a refresh or a write closed them (`MonthsHeld._follow`).
- **Tab stays in view.** What stands in the columns around it is taken out of the tab order and hidden from a screen
  reader (`ListColumnsController._veil`). Focus in a column that left goes to the first item in view at rest.
- **The card's page follows at rest** (`PagesController.adoptPage`), so everything that goes by the page goes by
  the first day in view. Home from before a refresh or a write is due and asked for again there, while
  the days go by what each calendar said last (`ListDays._loadOf`): what was stored of it is older than they are, and
  stays so where that request fails.
- **Loaded later, one day?** Only the controller imports `ListRun`, where it makes one, and nothing else imports
  `ListDays`, so no other card needs either for its first draw. Keep it so.

## 📐 Grid Geometry & Fitting

Grid view splits pure geometry from browser measurement, so the arithmetic is testable without a
layout engine.

- **`utils/grid.ts`** places events on the hour axis, lays out overlaps (cascaded or in lanes) and
  spans banners. It knows no pixels and takes the current instant as an input.
- **Calendar lanes** (`lanes`) divide each day evenly among `utils/lanes.ts`'s lanes, which say
  which entry draws where and import nothing that formats. `renderDayBody` lays each lane out
  alone, as though it were the day, and maps it into its slice (`intoLane`); `rendering/lanes.ts`
  resolves each lane's name, label and accent, and which of a day's events go into it
  (`eventsByLane`). With lanes on, `groupEventsByDay` merges duplicates only within a lane
  (`drawsInLane`), and the fit counts a grid day as wide as its lanes (`ViewConfig.laneFit`).
  Whom the device leaves out, or `lane: others` does until it chooses (`_shown.lanesShown`), shares
  one lane at the end: `laneDrawnFor` is the one place that maps a lane's key to the lane drawn, and
  `laneUniverse` puts theirs together. While that lane is hidden, `LanesController.othersHidden` says
  whom the card leaves out with the filter's. `lane: false` gives its entries `NO_LANE`, which no
  lane takes, so their events are what `eventsByLane` calls `rest`; Grid has the timed ones in its
  band (`_gridBanner`), and a copy somebody with a lane holds too stands in that lane alone.
  Lanes never send Grid to the list: one day holds them all and scrolls sideways
  (`ViewConfig.dayLanesScrollPx`), as an opened day does, with its date and the
  axis held in place over them (`.lanes-across`, `ScrollController._holdDayHead`) and out of the
  sideways fade (`FadePins.still`).
  `LanesController.namedLanes` names the lanes under each date (`NamedLanes`, `renderNamedDay`),
  and hands each event and to-do what its lane's header shows, to leave out. A busy column's "+N more" has the band's last row to itself, so no bar over
  several days is cut for one (`layoutBand`). `GridRoom` (`rendering/grid-room.ts`) holds the band to a third of a
  height that is given, for Grid and an opened day alike, though not under a hand moving an event. It also says where the hours open (`placeHours`), after
  every update and once the rows over them are pinned; then it
  keeps the minute at the area's top, so the hour stays though the band, the area or the page changes. One day's named lanes
  divide the all-day band as well (`bandLanes`): `layoutBand` and the to-dos' `planGridBand` take the
  lanes as their columns in place of the days, an event several lanes hold spans neighbors
  (`overLanes`), and each header counts its own lists' overdue to-dos (`TodoGridParts.laneMarks`).
  A lane whose every calendar failed says so in its header, through `LanesController.tellFailures`
  and `Render.renderLaneFailure` in List and Columns alike, and the notice at the card's foot leaves
  out what a lane told (`toldInLanes`). A header drawn once more, over Day Cards' second row, says it
  without the status, so a screen reader is told once. The name is the heading profile's
  (`headingProfile` in `lanes.ts`), never one the viewer's conditions hide (`isHiddenProfile`).
  Where another profile's calendar is what failed there (`LaneHead.holdsOthers`), the notice stays at
  the foot, which names the calendar. Grid says it in the lane's hours, on the first day, where the
  words fit whole and cover no timed to-do of the lane (`LanesController.settleNotes`); elsewhere the
  lane is shaded alone, and the foot says it.
  List view draws them as a grid of a date column and a column per lane, its days subgrids across
  it (`renderLaneMatrix`), fitted to the width side by side, scrolling, or not at all
  (`ViewConfig.resolveListLaneMode`, held against the mode drawn last and reading the date column
  as the card measured it, `LanesController.measureListDateColumn`). The List header draws one divider across
  the lane names and the horizontally pinned date corner; the corner supplies the background
  but does not draw its own divider. Column view draws a lane track
  and a subgrid row per lane in each day column, the track reserved by the fit
  (`dayColumnViewOverheadPx`). Where that leaves no room for two days, each lane's name takes a row of
  its own over its cells and one or two days are fitted without the track (`namesOverDays`,
  `ColumnFit.namesOver`), by the width alone, so the number of days asked for never moves the names.
  Where its events area scrolls, its whole band stays at the top, as
  List's row of names does: the band, its week numbers and its corners stick, and the day headers
  stick under the week numbers by that row's height, which the card measures from the grid's first
  track and writes on the area (`ScrollController._applyHeadPin`, `PINNED_WEEK_ROW_HEIGHT_PROPERTY`). A browser without subgrid draws neither with lanes
  (`Lanes.lanesOn`).
- **`grid-cascade-threshold.ts` and `grid-overflow-strip.ts`** turn post-render measurements into
  the inputs it needs: the cascade threshold in minutes, and the column's size and fonts
  (`measureOverlapScale`). From those and each event's own data, `grid-overlaps.ts` says how wide the
  `+N` strip is and what an event needs to show any of its title, below which a group draws fewer lanes
  (`readableLanes`). 🚨 Never read any of that off the blocks drawn: which are drawn is decided with it,
  so one hidden for want of room would change the answer, and the card would hide and show it without
  end. Drawing, "+N", search and `drawsMore` all read the one layout (`layoutDayBlocks`), and
  `OverlapFocus` moves the keyboard's focus between an event and the count it joins, else to the day's
  date. A font size only the page can resolve, such as `1.5rem` or a variable, is watched by
  `font-probe.ts`, text nobody sees in the card, so another size measures the day again.
- **`grid-time-fit.ts`** picks each block's time row from a fixed ladder and never truncates a
  clock reading.
- **`grid-title-fit.ts`** fits labels and titles after the grid's disclosure pass, in batched,
  bounded reads and writes, and compares text by line boxes rather than the font's content area.
  A private event's lock gives way to a title without room beside it, so `leadEm` doesn't count it.
  Two of a title's lines come before the start time, any more after it (`linesBesideTime`).
- **`content-box.ts`** is how both read a box that cuts its text at its inline edges. Each such
  box keeps room there for marks and letters that lean past it, 0.125em rounded up to a whole
  pixel, padding given back by a negative margin, so its border box is wider than its text's
  space. A width is read as `clientWidth` less the padding, the whole pixels the fits were tuned
  against, which the whole-pixel room leaves exactly as it was. The title scroll reads it the same
  way, and the time beside the title (`title-fit.ts`) takes the padding off itself.
- **`title-words.ts`** splits grid titles so they wrap only at spaces.

## 📝 Agenda's Summary

A Summary is List with one cell a day in place of its event rows (`rendering/summary.ts`), so its
days, order, separators, paging and to-dos are List's. The mode is a flag in List's block,
`mode: summary`, which `config/v8/runtime.ts` writes with what the mode leaves out, and
`ViewConfig.summaryLines` reads: undefined for a List, else the most lines a day takes.

- **What it takes without a line** is in `SUMMARY_DEFAULTS` (`config/v8/runtime.ts`): a smaller number and no month in
  the date. Any line, the whole card's too, goes before it. How a month is marked
  (`MONTH_MARK`) is List's and Column List's too; `quiet_months` says that no width is written, for a week's line then
  goes before the month's.
- **Its days are List's and those that are over.** `_summaryGrouped` counts what each day's panel
  lists (`MonthDay.monthDayLists`) and what List still has on; a day where nothing is, which List
  leaves out, joins the others (`utils/summary-days.ts`) and reads "2 ended". An event
  that stands once counts on its first day in view alone, though the panel lists it on each.
- **An event over several days stands on the first of them with room for it** (`standOnce`,
  `SummaryController._giveDays`), as `split_multiday_events` decides for List. Its first day in view,
  where List has it, holds its snippet whether or not it is drawn there, and beside it how it reads on a later day,
  both hidden and measured with the rest. Every pass works the days out from those widths alone,
  whichever day an event is drawn on. Where one is given another, the card groups once more before
  anything is painted, and the next pass finds the same. One from another day takes only room left there.
  A day that isn't drawn has nothing on it. Only where days scroll on may it be one further out than those
  drawn by now, which is taken for as full as it was when it last was (`_stood`).
- **Every snippet is rendered, and the width hides some.** `SummaryController` lays the days out
  after a render and before anything is painted, once more for a new width and once fonts have
  loaded. A snippet is measured once for as long as what it says and the card's fonts stay the same,
  and a line once for each width, so a render that changes no day reads the card's width alone
  (`_known`, `_laid`, `_lengths`). It writes `hidden`, a cut title's `max-width`, the margin that ends a line and "+N"'s
  words straight to the DOM, never through the template, so a resize renders nothing.
- **`utils/summary-fit.ts` decides**, from measured widths alone: as many of the day's items as the
  lines hold, in the day's order; among the ways to hold that many, the fewest cut titles, then the
  least taken off them. `planDay` is pure, so a rule is tested without a card.
- **"+N"** is what the lines have no room for and what is over (`_summaryEnded`), which List leaves out.
  What a calendar's limit or `skip_first_events` takes away is in neither, though the day's panel lists it.
- **Today's overdue mark** is List's entry (`TodoLeaves.dated`), drawn on the line before "+N" rather
  than on the date. Its width is one of the plan's inputs (`DayRoom.mark`), so events fold before it
  does. It ends the day's last line, where "+N" would stand, or has "+N" after it. Its rules ship in `todos.js`, so a card without lists carries none of them.
- **Who gets a place first** is `placesOf` (`rendering/summary.ts`): a birthday, then the
  appointment that is on or comes next, then the day's order. It decides what is drawn, never where, so a
  day's lines read in List's order, but for what runs for more than a week, which stands last and only
  takes room left over (`DayRoom.last`). A birthday is told by its year (`_yearKnown`), a yearly
  `rrule` or Google's Birthdays calendar, never by its title. What has the focus keeps its place
  before all of them, or hands the focus to "+N" where the line has room for nothing.
- **Under 12em beside the date** the date moves above its items (`data-stacked`). A day with
  no room for a title gives up its trips' days, then its times (`data-bare`). Today's mark stands
  before "+N" beside the date there, or on the items' last line where the date leaves too little
  (`data-on-line`).

### How a Scroll Comes to Rest

`rendering/landing.ts` hears every list of days, weeks and columns scroll: Summary, the Day List and the weeks beside it, a
page of List, a year's Dates, Weeks, Column List and Grid's days. What scrolls sideways comes to rest on the start of a day, a
week or a column; what scrolls up and down rests wherever the browser ends it (backlog item 1077). Month Columns, whose
months the browser snaps itself, need none of it, and the Planner's months rest where a scroll ends too. Grid's hours, lanes
sideways, the to-do lists and panels stay where they are left.

- **What scrolls up and down is only watched** (`Landing`'s `observes`): Summary, List, a year's Dates, the Day List, the
  weeks beside it and Weeks. A finger's, a wheel's, a trackpad's or the keys' scroll ends where the browser ends it, a day or
  a week cut or not, and the card writes nothing for it. Weeks at rest have the one mostly in view as the card's page
  (`MonthTrack`'s `stays`). The card moves such a box for two things alone. A **reveal**, a day selected, Today, ‹ and ›, a
  search or a first draw, goes to its row. An **adjust**, another height or width, new events or a page drawn anew, keeps
  where somebody left it: the week and how far into it (`MonthTrack._anchor`), or the Planner's month and how far into it,
  scaled where a month is laid out at another size (`year/columns-track.ts` › `Track._anchor`). During a finger's movement it writes at most
  once, and only where something above that place moved.
- **Where** is the view's to say for what moves sideways (`rests`). It moves by days, weeks or columns and always rests on
  one, so the first in view is never cut.
- **A finger's movement is carried on** where it is brought to a start. `Landing` reads its speed as it dies down, and takes over as soon as its own slide
  goes on at that speed, so nothing stops first and none is cut short: it rests on what is nearest to where it would have
  ended. An iPhone's and an iPad's goes twice as far as others' (`MOMENTUM`), and only a real finger shows that, neither
  of the test browsers. A box can't be scrolled for some frames then (`_brake`): that is what ends a browser's own movement,
  which it would add to wherever the box is put; an iPhone or an iPad may put such a box back at its start, so `_brake`
  puts it back where it was. The speed read is that of the last frames, counted from where the finger came down and
  read again as it lifts, so a page that tells of a scroll only once, before the lift or after it, still has a speed.
  After a finger stood a while, it is counted from a frame before the box moved again, not from where it stood. What it lost meanwhile is
  taken off, and close to the middle between two rests it waits for a clearer reading. A list that springs back from its end is left alone.
- **No slide takes longer than `LANDING.most`**, however slowly a hand let go or however far it carries: a slide that runs on
  for seconds reads as the card's own doing. It sets off at the hand's speed and eases in (`glide.ts` › `carried`).
- **Anything else is waited for:** a wheel, a trackpad, keys and a finger that stood, whose last way still counts. A
  quarter of the way to the next one is enough to go on to it (`LANDING.lean`).
- **What is drawn may change on the way.** A rest is asked for again at every frame (`Rest`, `glide`), so days that come in
  above move it along. Weeks and columns stand on a track and slide by a transform instead (`MonthTrack.moveTo`).
- **A hand ends it where it is seen.** A track's box stands at the end of its way from the start, so `MonthTrack._catch`
  puts it where the weeks are drawn, and the hand goes on from there. Lifted without a move, it comes to rest from there
  too (`Landing.takenOver`). WebKit drops a wheel's notch that comes in a frame the card scrolled in: `keepNotch` waits some
  frames for it and scrolls it then, apart from any that came after it, unless a finger or a press comes first. With reduced motion a scroll rests at once.
- **A timer is no proof of rest.** On a busy page it may come before the scrolls there were in the meantime are told of,
  so `Landing` looks where the box stands, and waits once more where it has moved or the timer came late.

### A Page Higher Than Its Room

Wherever List or Summary keeps to pages, ‹ and › show the rest of a page before they turn it, and coming back shows its
end first. `rendering/page-steps.ts` › `PageSteps` decides that, and only where something other than the days sets the
card's height (`_isBound`): any other card turns at once, as it always did. A year's Dates have a height they never
grow past, written or not, so theirs always count as bound.

- **How far a step goes** is `utils/day-steps.ts`'s, by heights alone: on to the first day not wholly in view, back so
  that what was cut off or hidden above comes whole. A day taller than the room goes on by its rows, clear of the fade,
  and always by a good part of the room, however low the card.
- **What scrolls it** is `rendering/step-scroll.ts`, which reads the days at each press. A press during a scroll goes on from where that ends. It scrolls frame by frame (`rendering/glide.ts`), since
  a browser's own smooth scroll can't be ended for good: Chromium went on with it in the page drawn next, and after Today.
  A year's Dates use the same.
- **A step aims at a day, or a place in a tall one, never at a pixel.** Under way and at rest it is held there until
  somebody scrolls (`StepScroll.keep`): a card made wider, another mode or an event gone above it moves the day, and the
  list goes with it. What is then in view is said again. Focus that goes into the days ends a step under way.
- **Presses made while a page is on its way wait for it,** one after another, since what it holds is not known before.
  That goes for every card with a height, those whose pages fit it too: whether the next one does isn't known either.
- **What a step brought into view is what is said,** by the days drawn and clear, in Dates by the
  rows wholly in view, and what another layout goes on from
  (`ReadingPlace.stepped`). The heading's month stays the page's.

### A List or a Summary That Scrolls On

In a height it is given a List or a Summary fills it with days and scrolls on without an end (`scroll`), or
keeps its pages: with `off`, without a set height, and with what counts from a page's first day
(`DaysRun.runs`, `_isLimited`). A compact limit on the days counts even where a page has no more of them, as every load
would be cut to it. A `card_max_height` is no set height: the card would always be as tall as it.

**On a phone they end with the card** (`DaysRun._ends`), but at full size and in a panel it fills: days without an end would
keep every finger from the dashboard around it. Drawn are the days from one on (`_span`) until they fill the height, and no
fewer than a page has (`_lookIn`). How many that takes is only known once some are laid out, so `_fillUp` goes on from
there, and once they do fill it, none is dropped any more: where the way back takes a line, the last day would go from
under a reader. Until somebody goes anywhere they may get fewer, as a card opens with the calendar that answers first and
the others make its days taller. ‹ and › scroll through what is out of view, then change the days at once, without a slide (`_turnOver`): on,
to begin with the first that wasn't wholly in view, and back, so that the last one before them is (`_standBack`). A card of
another size, as on a phone that was turned, is filled anew. What fills it counts down to where the day being read stands
(`MonthDays.fills`), so that day stays where it is as others get lower, though the browser moves a list that is too short
for a moment up (`_isCut`). The days begin with the one asked for, which may have nothing on
it (`_span.day`): an event that comes for today has to show.

**A turn is undone by the one the other way** (`_trail`), on any screen: how many days fit is another number counted from
their other end, so where each came from is kept until somebody scrolls or presses Today. On a phone that is kept
with the last day drawn (`Span.upTo`), as a place far down needs all the days under it that it had. Such a place counts as
long as its day has as many events, it lies the way that was pressed and nothing that came in between would be in view
neither there nor here (`MonthDays.passesOver`, `reaches`); else the days in view decide.

**A day taller than the card is gone through by its rows,** a Summary's by its entries (`MonthDays._turnThrough`). All
other days of a Summary are turned whole.

**Lanes scroll on as one matrix** (`laneFrame`): the run is the grid with the lanes' tracks, and each day a part that takes
them by `subgrid`, so the rules for a page's days hold for these as well. The names stay at the top, and everything that
places a day counts from under them (`DayParts.over`, `MonthDays._roomIn`). While a turn has only the days that go and come
seen, the names and the lines between the lanes go on standing (`data-turns`). What opens from a day in them has to find
the tracks past the part's own subgrid (`relay-layer.ts` › `tracksOf`).

**One draws the list.** Column List has it while its columns stand or have the room (`ListColumnsController.columnsStand`),
and else the days one under another, whose width goes on being judged for columns (`_yield`).

`rendering/days-run.ts` › `DaysRun` answers the same calls as Column List's columns, so the card and the pages
ask whichever of the two runs (`_endless`), and it owns little beside what it joins:

- **The days are `ListDays`,** the page and the loads around it, as the columns have them, with the same bounds.
  Loads begin where the page ends, so no day is followed twice, and what a page leaves joins them (`_keepLeft`). Each
  is of the days it was asked for: a `start_date` of today says another day past midnight or in another time zone
  (`LoadedWindow.range`). Days added beside others are listed from where no event runs over the seam (`clearOf`), as the
  first row of one speaks for the rest, and all of them anew where one runs over every day there was.
- **What scrolls them is `MonthDays`,** the Day List's. It keeps the day being read where it is as days come and go
  above it by the room it leaves over the first, never by a scroll of its own, which would stop a finger's momentum.
  `DayParts` says what differs from a month's days: which elements they are, no pinned names, and that the room is
  written on the elements themselves. A property the days inherit would have all of them styled again at every change.
- **What stays is the day itself,** not the rule over it (`Laid.bodies`), which the day before may bring. The day the
  card opens on keeps the rule it opened with, whatever comes in before it. What parts it from the day before, a line or
  a month the heading named, comes in with that day and stands between the two (`ledRule`).
- **A wheel is told of late in Safari.** The list may have moved before its `scroll` comes, and as days come in above just
  then, the card moves it as well: what is said after that is still the reader's (`_hearLater`), and a notch dropped for it is
  made up for (`_keepWheel`).
- **A hidden card stands nowhere,** as on a dashboard's tab turned away from. It has no height then, and the place it is to
  come back to is left as it was, whatever is told meanwhile (`_hidden`, `even`). Nor is anything measured that goes by the
  days in view, as what Tab and a screen reader find (`isHidden`): shown again, the card is drawn once more.
- **The browser moves a list too,** and that is no scroll of the reader's: one that became shorter, or taller itself, is
  moved up to its new end. `_isCut` tells it from a hand by whether a size changed, and the place is taken again. So that
  it can be, the last thing drawn leaves the day read enough room to stand at the top (`_fill`). A test layout for
  this has to clamp as a browser does (`tests/helpers/summary-run-layout.ts`).
- **No scroll reaches what isn't loaded.** The room above is what the days known but not drawn there take, by the height
  of those drawn (`_above`), with a line saying "Loading" in view while it shows, cut to that room. A bound set once the scroll had come too far
  would be too late in Safari, which scrolls before the page hears of it. Past the first day known the days go along (`_bound`).
- **Drawn are the days in view,** and one and a half views on either side once the browser has painted (`afterPaint`). The
  heights are the browser's, so nothing is measured beforehand; how many a taller card holds is told from those drawn
  (`holds`). List's days are about six times as tall as a Summary's, so it begins with fewer (`IN_VIEW`), and as one may
  be as tall as ten others, how far those drawn reach is checked in pixels too (`_isShort`).
- **Nothing beside the page is asked for before somebody comes,** as a pointer or focus does (`_wake`), but for days that
  are to be in view. A card nobody touches asks for no more than one that keeps pages where that page fills it; one
  that isn't full asks on until it is, which on a calendar of few events may take several requests.
- **A day of List's may be taller than the card.** ‹ and › go through it by its rows (`MonthDays._turnThrough`), a scroll in
  it stays where it was left, and that row is what another layout or an opened day comes back to (`into`). Entries that
  come in over the ones being read, as from a calendar that answers late, don't carry these away:
  the first wholly in view before the draw stands where it stood after it (`_wholeIn`, `_whereSeen`), else the next that
  is left, else the day. At the day's own start that stays. An entry is known by the event it draws
  (`calendarCardEvent`), since a press may open none. While a scroll is on its way nothing is held, but one of the card's
  own counts as there once it is, not once it has settled.
- **Without the toolbar's arrows a button leads back** (`wayBack`), while the card isn't where it opens, in a line of its
  own under the days: anything it stood over might be pressed. A card too low for both keeps pages, whether or not the
  line stands there (`_least`), and the focus it had goes to the days (`_keepFocus`).
  A quiet calendar's view may span years, so the loads ahead are bounded by days too (`RUN_LOADS.quiet`).
- **Tab goes through the days that were in view as it came** (`_tabs`), then on past them. Each it brings into view would
  otherwise bring the next. The set is made anew once focus has left the days or was scrolled out of view, and as a
  reader scrolls (`_follows`): by wheel, finger, scroll bar or keys, until focus next moves. Of a day of List's partly in
  view only the rows that are count, for Tab, a screen reader and Enter (`rowsOf`, `inView`); what has focus stays.
- **A calendar that failed for days past the page** is named in the notice as soon as something of such a day can be
  read (`lastReadable`, `failedInView`), and a refresh that was asked for is judged by the same calendars, once the days in
  view have their answers (`awaitsInView`). An event kept from before is not deleted here, by the load it came from
  (`hasFailed`). The notice takes room from the days, so the day it is about may go from view, and the notice with it, and
  so on without an end: a day seen counts until another is first (`ListDays.failedIn`).
- **Something else in the days' place,** as that every calendar is hidden, has the run let go of the area (`rest`). It
  keeps the day read and comes back to it.
- **The fade over the days grows with the one that is cut** (`edge-fade.ts` › `offRest`), so a day that rests at the top
  has none, and the card opens as a page does.
- **A day is what a page draws** (`renderDay`), with its own rule before it. Which lines an event over several days may
  stand on is worked out over all the days known, whether or not they are drawn (`SummaryController.places`), and goes
  with the days (`keepPlaces`).
- **A scroll costs what it brings.** Where only the days drawn have changed (`requestMove`), those that stay are left
  alone (`_parts`, `noChange`), and a load groups the days it adds, handing on the others as the objects they were
  (`ListDays`, `standOnce`), so that they are neither drawn nor fitted again.
- **One thing at most waits for its days** (`_wish`): turns by ‹ and › that no load reaches yet, or Home or End, whose
  day is known only once its month is. What was asked for last goes before it, whatever that is: another key or turn,
  Today, a day picked, another layout, a scroll by hand. All of them go through `_goes`.
- **A page still to come is part of it.** What is asked for while a date picked loads counts from that date, so it
  remembers the page asked for then (`_due`) and waits for it. A scroll by hand takes the page back (`stayOnPage`).
- **Only a hand ends a slide on its way** (`_hand`). Focus that goes into the days or another width stops the browser's
  scroll as well, and the days are put where it was going once that rests. A key pressed meanwhile counts from there.
  A wheel stops the slide itself, as browsers ignore one until it has ended. Chromium adds a last step of a slide under way
  to a position written meanwhile, so one is checked with the next scroll event (`_aim`).
- **Only the run says where the days stand.** Days that come in, a size that changes and a redraw keep the day read
  where it is. `ReadingPlace`, which gives a place back in every other layout, scrolls the events area through one
  function that leaves it to the run (`_put`): what is written over it would read as a hand's.
- **An opened day turns no page behind it** (`OpenedDayController.revealDay`). It may need one loaded, but the way back
  leads to the page and the place the Summary had. A day turned to that wasn't in view (`stoodOver`) goes to the top.
- **Never scrolled under a finger, but at a start it can't go past.** A finger that reached the first day known has the
  browser say nothing more of it, so once earlier days are in, the card gives it room to go on (`_keepPlace`, `even`).
- **A height of nothing,** such as a percentage in a card that grows, has no room for a day, and the card keeps its
  pages there. As the card changes its size, whether there is room by then is measured without drawing (`_refuse`),
  in a panel by what the panel leaves, since pages are as tall as their days there.

## ⏭️ Now & Next

Two lines between the header and the days, outside what scrolls (`now_next`). `_nowNext` decides
whether they stand there: today has to be among the days drawn, or be the day opened, and Month never
draws them.

- **`utils/now-next.ts` decides what is on and what comes next**, from today's list and the later
  days'. Both come from `MonthDay.monthDayLists` under the view's own configuration, so the lines
  name what the days below draw, duplicates and private titles included. The later days are asked
  only once today has nothing left to begin. An event `Dates.reachesFullDay` calls a full day, asked
  of the whole event rather than of one day's part, is never on.
- **Now is drawn only while something is on.** Otherwise Next stands alone, with a word of its own
  (`upNext`) where the language's `comingNext` says "after that", and names a calendar that failed
  after its event, as that one may hold what is on. With nothing to come either, nothing is drawn, and
  the failure is the card's notice's to say.
- **`rendering/now-next.ts` draws them from the card's configuration**, not the view's, so they keep
  their size and colors as the layout changes.
- **Each line has one color**, inherited from its word and its `dd`: `--calendar-card-now-ink` for Now,
  the card's event color for Next. Nothing in a line sets another but a face, a label's icon and the
  count, a button; so an event here takes neither its calendar's title color nor the accent text
  properties a row gets.
- **Their size is CSS alone**: container units against the lines' own width, between 1.2 times the
  event font and the size asked for.
- **One line or two is measured** by `NowNextController.fit`, after every draw and resize and before
  the paint, so neither is ever seen for the other. The tile is laid out once as wide as its content
  (`data-one-line="measured"`) and compared with its room. Two lines become one with 8px to spare, and
  one becomes two as soon as anything would be cut. Until the answer is laid out the lines keep the
  height they had: a tile that is shorter for a moment would move days scrolled to their end.
  The same measurement notes which line fits whole on its own (`data-whole`), where a label in words
  isn't cut. The tile and its first word are watched as well, since a font that loads late changes
  neither the card's size nor its state.
- **No timer of their own.** They change with the boundary timer (`nextEventBoundary`), and in Grid
  with it beside the now line's minute, for an event that begins and ends within one
  (`_wantsNowBoundary`).
- **`NowNextController` keeps what a draw would lose.** Focus stays with its event, wherever that is
  named next, else goes to what stands in its place, else to the card. Where the card's height is
  set and two events one under the other would leave the days too little, one is named and the
  others are counted. That is judged from what the lines and the days take together, which the
  answer doesn't change.
- **The header's binding holds both** (`above` in `rendering/render.ts`), so the lines come and go
  with paging while the toolbar keeps its elements and the focus. A card without the option hands it
  `undefined` and draws the nodes it always did.
- **A Summary leaves out of its first places what the lines already name** (`placesOf`'s
  `shownAbove`).

## 🔎 An Opened Day

`OpenedDayController` (`opened-day.ts`) lays one day of Grid over the view it was opened from. That
view stays behind it with its page, its fit and its choice: while a day is open `effectiveView` is
Grid and `effectiveConfig` the day's, and `_layoutView` and `_layoutConfig` are the view behind,
which the pages, the switcher, the sidebar's room and the filter's fold go on reading. The day is
state on the card and nowhere else.

- **Its configuration** (`dayConfig`) is the card's own for Grid with one day, its ended events shown
  and its hours stretched to its first and last event. It is remembered per configuration, day and
  events, so a render reads one object.
- **Loading.** A day inside the window the page behind has loaded needs no request
  (`PagesController.loadCovers`). Past it, the page of the view behind that holds the day is asked
  for, so the way back waits for nothing. A day that page leaves out, as a working week does a
  Saturday, has the page before it loaded further rather than turned to (`goToDay`, `loadThrough`), so
  the view behind is found as it was. The day drawn lags the one asked for until its events are
  in (`settleDay`), as a page does. A day opened outside the events held, as a far one from Year
  is, has nothing to lag behind: its week, heading and hours are drawn at once, undimmed, with whatever the
  year holds of it (`_drawAhead`, as for a month opened from there), and the card's loading words are heard
  rather than seen (`dayLoads`, backlog items 1058 and 1113). It never says that it is empty before it
  knows. The year holds nothing of a calendar written to or changed live until it has answered again
  (`WideEvents.current`). Each calendar's answer replaces what was drawn ahead of it, the others keep theirs
  (`_withDrawnAhead`). It waits until the day or month has come in, fades in there, and no hour moves for it: the minute the day opened at is kept (`beginReading`), and rows that come over the hours cover what
  was under them (`GridRoom.placeHours`).
- **The whole day in Grid.** On every card but a phone's, unless `scroll: off`, Grid draws midnight to midnight
  (`ViewConfig.wholeDay`, `Config._gridWholeDay`). `ViewConfig.gridHours` alone says which hours are set and which are
  drawn, so whatever draws, measures, finds or drops something agrees. An hour's size comes from the set hours: in a
  given height the card measures it (`GridRoom.fitHours`, `--calendar-card-grid-hour`), leaving room for one row of
  the band whatever is in it; without one, a negative margin takes the other hours out of what sizes the area. The first draw of
  new days holds only events near the hours in view (`GridRoom.drawsFirst`), the rest right after it is painted. A new grid's
  hours stay out of the first layout until its dates are measured (`_sizeHours`): every event inherits what comes of that, and
  would be styled twice. `GridPast`
  (`rendering/grid-past.ts`) counts what is out of view from the days' data, not from what is drawn, and keeps the title of an
  event that began earlier in sight, both on scroll alone, without a render. To-dos due outside the set hours stay
  counted in the band.
- **The days slide sideways**, one or several of them and an opened one alike, wherever the card can turn them and they fit
  it side by side (`GridRun.may` in `rendering/grid-run.ts`). Days or lanes wider than the card (`daysScroll`),
  `scroll: 'off'` and `show_empty_days: false` keep pages. A working week cut short by the card's width slides too, and its
  pages are all as long as the card has days (`PagesController._evenWeeks`, `even` in `utils/paging.ts`), so the last ends
  with the week by showing a day again, and is cut again where the card grows past it (`PagesController.openAgain`). They
  are cut by whether the days slide as configured (`GridRun.isMeantTo`), so they stay the same while days wider than the
  card scroll through a page, a day is open or the card is edited. Whether they slide comes from the configuration and the
  width alone, as pages may start on any day where it is yes. The grid has columns for five screens of days and a week, as an
  arrow leads one day of a working week over its weekend, and about three screens are drawn, so one that comes or goes moves
  no other (`GridStrip`). What they are filled from is the page and loads on either side (`GridDays`), and a day is drawn
  again only where what it says changed (`saysOf`).
- **They rest by layout and move by a transform** (`GridTrack`). At rest the strip begins as many days before the area's
  start as are drawn before the one in view, by a margin, and nothing is scrolled sideways, so nothing of the browser's can
  move them: what an iPhone tells of a scroll is some 50 to 100 ms old, and a card that brakes one puts the days back by
  that much. On their way each piece of a day (`PARTS`) is shifted, on a layer of its own for that long. The hour axis and
  the rows over the hours stay, and the days pass under them, which takes the ground of both at rest as well
  (`FadePins.beside`): days beside those in view lie there.
- **A finger takes them along pixel by pixel,** heard by the card itself (`touch-action: pan-y pinch-zoom`), and the browser
  scrolls the hours alone. What it does is decided as it lifts (`rendering/swipe.ts` › `swipeTo`), by its own path of the
  last moments. It counts only where it went more across than up or down. One that another joined, or that the browser took
  away (`touchcancel`), turns no page: the days rest on the nearest one. A hand that stood rests on the nearest day, a
  quarter of the way on enough to go on. One that moves goes on a day past where it lifted, two when quicker
  (`SWIPE.further`), and a whole page when quicker still (`SWIPE.page`) or once it has dragged half the days; a single day
  goes one on or back, whatever the length, and where the hand stood once it was dragged by `SWIPE.dayShare` of it, counted
  from where the finger came down. A wheel or a trackpad moves them too, and they rest once nothing more comes.
- **One motion takes them on from there** (`GridTrack._go`), setting off as fast as the finger went and at rest about a quarter of a second later (`swipeMs`). The browser plays it by itself, whatever
  the page is busy with. So the card draws what the days come to meanwhile, two frames after they set off (`SETS_OUT`), and
  between two frames: WebKit takes over what is set off within one only with the next, which a long draw holds up. What
  such a draw adds joins the motion by its start time. Each is given one at once: Safari on a phone has a motion
  without one stand for another frame of the page's, and then leap to where it should be. Under a press that holds an event nothing is drawn until they rest, as
  it reads its day by where the days lie.
- **On their way they are bent, never stopped** (`GridTrack._bend`, `slide-path.ts`). Where a browser shows a motion by now is
  nothing a page can tell: Safari's `currentTime` is that of the last frame the page drew, and what the page does is seen
  only with its next one, up to 60 ms later. Stopped or begun anew, the days would jump back by what they went meanwhile.
  So the same motion gets new keyframes: another swipe, an arrow or a key has it go on from where it is by the clock,
  as fast as it is. A finger that comes down doesn't slow it either. The days come to where they were going, and it moves
  them on top of that, from its first pixel on (`Slide.by`). What slowed them would be seen late as well, and so as a jump.
- **A bend waits for the page** (`GridTrack._lag`). It reaches the screen once the page is through with what it draws, and
  the days would leap to where they should be by then. So they go on as they went for as long as the page took to show the
  slide before, or left a finger unheard.
- **A finger is as fast as its own times say** (`finger-pace.ts`), not as the page hears of it. After a silence it stood
  as long as the page drew in time with nothing heard. A late frame says nothing: a move waits to be heard over as many as
  three of them in a row. Where the page was too busy, the points the browser kept of the way tell
  (`getCoalescedEvents`), and without any the finger went all along, which is the slower of the two: a day too few is better
  than one too many.
- **However fast the days go, all in view is drawn.** From where they are to where they come to (`GridTrack.span`) is drawn
  in one, and only what the page has by now counts (`GridRun._there`), not what the card was asked to draw. A hand takes
  them no farther than that (`reach`). Once more days are there, they go on from where the last one drawn held them, and
  not from where the finger is by then. ‹, › and a swipe wait for the days on the way, and a page far away is set beside
  the one in view in the draw that has it (`_leads`). Only a way that would leave the columns has the strip laid anew while
  they slide (`rebase`), which moves the keyframes by as much: Safari before 27 has the new layout on the screen a frame of
  the page's before them, and the days stand elsewhere for that long. What a series of swipes
  leaves drawn, more than a screen too many, goes in one draw once the days stood for a second (`_tidy`). Where such
  a series takes them so far that the day they last rested on is no longer drawn, those in view count by where they are
  (`_firstIn`).
- **The hours move with the room over them** (`hours-shift.ts`). A day with all-day events may need rows the one before had
  none of. They are laid out in that one draw, and the grid as a whole then moves from where the hours stood to where they
  stand, in the time the days have left, while the dates and the rows move against it: a browser doesn't reliably play two
  motions on one element, and every piece of a day has one already. They set off as that draw is about to be seen (`SEEN`), and where they
  are on their way already they go on from there. An entry rides in and out with its day, under the
  dates and the hour axis. What grows with its content, as a card on a phone may, gets its new height at once.
- **The first picture is a page's.** The strip takes its place once that is painted, with the days on either side in one draw
  (`GridRun.fill`), never while a hand, a move or a press is on it. Each draw is the whole card's, so a day at a time held a page
  of cards up for seconds. After a turn or a swipe the next page is in the draw it lands with. ‹ and › set off once the days on their way are drawn. Day Cards a
  finger lets go of set off at once, as far as they are drawn, and are bent on to their day with the next draw (`upTo` in
  `GridTrack.goTo`). Their day is the goal all the while: a tap leaves it, and another swipe counts from it. Each piece of them has its layer
  with that draw (`isDue` in `GridTrack.lay`), or Safari would still be at it with the slide well under way.
- **The first day they come to becomes the card's page** as they set off for it (`adoptPage`), once its events are at hand, and
  an opened day is the one open from then on (`OpenedDayController.slidTo`). Until then the page is the
  one before, and what is drawn by the page goes by it. The all-day band has the rows the days in view need, and keeps
  them under a finger: one that comes in with more of them says "+N more" until it is on its way to rest. In lanes each day drawn has a
  band of its own over them (`.grid-band-lanes`).
- **An arrow says the dates it leads to, a finger doesn't** (`adoptPage`'s `asked`), and a finger leaves the hours where they
  are (`GridRoom.stay`). The week over a single day marks the one they go to as they set off (`daysSetOff`), and one of another week takes that week along (`dayBetween`, `dayGoes`). What is
  beside the days in view stays out of reach of Tab, screen readers and whatever looks for a day by its place (`veil.ts` › `seenIn`).
- **Nothing scrolls the area sideways** (`GridTrack.keep`). A browser does so by itself to what has focus, and WebKit while a mouse
  holds an event past its edge, so the area is put back at once, and `follow` does before it reads a day, or the event would
  be written on another. Whatever else places the area asks `gridSlides` first.
- **Height.** A card that grows with its events keeps the height it had, at least what the all-day
  band and four hours need (`_growToLeast`) and at most the screen's (`_bringOnScreen`). A card a
  slot or `card_height` holds too low for a day (`hasRoomForDay`) opens the Day Panel instead. The band
  takes a third of the area and leaves the hours 48 px, in rows as tall as the tallest it has held that day (`GridRoom.fitBand`).
  Where a height leaves less than two hours under the dates and one row of it, Grid draws both on one
  line (`GridRoom.fitHead`, `Config._gridLow`), told from what they took at full height for these days at
  this width, so what the one line changes never brings them back.
- **The week over it** (`week-row.ts`) stands over an opened day and over Grid's own where it is set to one, the days of
  which can be turned (`_weekDay`). Over lanes, whose heads its dates would read as, it is one gray tray with steps of its
  own (`.over-lanes`). It is a part of its own, drawn
  before `.content-container` after each update (`_drawWeek`): outside the area that scrolls, so it stays while
  days turn under it, and a card that never shows one keeps its nodes. Its marks are Month's (`day-marks.ts`), from Month's
  configuration. Grid's own day (`_gridDay`) is named in the heading as an opened one is, so it draws no date of its own, whether
  or not the week has room, and what a date's header says besides is drawn where that was (`_datedByHeading`). Its dates are buttons, so a press there is theirs, as a link's in a row is, and arms the card for nothing. A card held to a height, or grown to its cap, has to leave the days 160 px under it
  (`LEAST_ROOM`), or the row goes, before any hour does: told from what both take together and what the cap still leaves,
  so going never brings it back, and heard as the days change their size (`WeekRowController._fit`). What the card has
  loaded says each day it holds. The other days of the week, as where Month is not offered, are asked for by themselves,
  nothing waits for them, and one that holds nothing says so only where every calendar answered. A calendar that did not
  answer the card for a day is drawn as it answered the week. At another width the row is drawn once to be measured.
- **Day Cards slide as Grid's days do**, on the same run and the same track (`GridRun._isCards`), drawn by `column.ts` into the
  same strip. They keep pages with `scroll: 'off'`, without their empty days, in two rows (`_columnDaysConfig` in the card) and
  while they are wider than it. Four things are their own:
  - **Nothing is drawn beside them until a finger comes down**, then a day on either side and two more at a time before it gets to
    them (`CARDS_BESIDE`, `CARDS_MORE`): a day there holds all its events, each laid out as text. As the finger lifts, the slide sets
    off over what is there, and the rest is drawn once it is on its way. Each day is drawn anew only where what it says changed.
  - **The card is as high as the days in view** (`GridRun._stretch`). One beside them has `data-beside` and no say in it
    (`contain: size`), nor in the height of a lane. Under a finger nothing changes. Once it lifts, the days that come count as well as
    those that go, and those alone once they stand and no finger is on them, so for a swipe the card grows at most once and is lower
    at most once.
  - **Lanes** stay as they do while crammed days scroll. The band and the lines between them are as wide as what is in view
    (`--calendar-card-slides-width`), since the strip is wider than the card.
  - **What is beside them is hidden at rest**, where it would show in the card's room at its sides, which they slide through.
- **That week slides as the days do** (`week-slide.ts`), on a track of the same kind (`GridTrack`) on which a place is a week.
  From a touch until it rests, three weeks are drawn over the row's own dates (`WeekPage`), each one layer that is moved and
  faded by one motion; the row's buttons stay under them for focus and a screen reader, and the weekdays over the
  numbers stand still. On a wide card, where they are beside the numbers, they go along. At rest nothing of it is there.
  - **A finger or a wheel on the week** moves the week alone. Left for another one, it goes on by itself, and the day turns
    by one page to the same weekday (`GridRun.turnWeeks`): the day in view keeps its place and its date until it is out
    of view (`_kept`), and every other place is numbered from the day turned to. That day is drawn once the browser has
    the week's motion, and its events are asked for as the finger comes down. Days that don't slide come in as a page does.
  - **The lift draws nothing**, so that the picture which starts the slide is a cheap one: under a hand each week has
    its day marked from the touch on (`WeekSlide._markOf`), and the new day is drawn two pictures later, whatever
    draws the card before (`GridRun._holds`). One more draw of the row held the week for about 100 ms on a full
    dashboard, as Lit writes every inline style of its dates anew.
  - **While a finger pulls the next week in, the day waits** (`GridRunHost.weekIsPulled`), and goes to the last one alone.
    Drawn in between, it held up the pull, for a day on its way out already. A finger that moves nothing lets it be drawn, and
    one that comes down as the weeks arrive has them as they are, without the row being drawn in between.
  - **A day pulled the other way after that** goes by what is in view as the finger comes down (`GridRun._settles`).
    While more than a tenth of the day the week was turned from is, that one is next to the new day, and a pull back undoes
    the turn, so that no day in view changes and all of them follow at once. With less of it, the day before or after the
    new one takes its place, as it does under a finger that rests until the new day has come. A touch also draws the two
    days beside the one it finds where they are not drawn yet, as what is not drawn holds the finger.
  - **A day that goes over the week's edge**, by a finger, a wheel or an arrow, takes the week along, as far and as fast by its
    own width. One that comes in with no slide of its own has the week slide in beside it (`arrives`).
  - **A click after such a swipe** opens no date, nor does one that only stopped the week.
- **A view and what opens under it give way to one another by a relay** (`relay.ts`): a year and its month, and any
  view and its day, in both directions, Grid's own change between several days and one included. The view one goes
  deeper from lies over the one it opens and parts at what was pressed. On the way back it closes over it. Every way in and
  out of a day runs through `_open` and `_leave` (`opened-day.ts`), which ask for it.
  - **Where a view parts** (`relay-parts.ts` › `openingOf`). A view says one thing alone: the band that opens, the row or
    the column of the day or the month pressed. The rest is told by where things stand, the same for every view: what lies
    before the band goes one way, what lies after it the other, and what reaches over it stays and fades. So a new view
    joins by the selector of its days (`BLOCKS`), and of what stays at its edges (`NAMES`).

    | The view has                                          | It parts     | What opens under it         |
    | ----------------------------------------------------- | ------------ | --------------------------- |
    | rows: Month, Planner, Dates, List, Summary            | up and down  | rises as the opening grows  |
    | columns: Month Columns, Day Cards, Column List, Grid  | to the sides | stands still                |
    | nothing on the screen for that day, as after a search | nowhere      | stands still under the fade |

    A column of Grid or of Day Cards stays in its place and gives way to the day there. Any other goes with the rows
    before it, or to its nearer side. A list beside a month's weeks goes out at its own side, as one piece.

  - **Several days of Grid and one** show the same hours in the same place, as far as they are as tall in both. The hour
    somebody scrolled to stays at the top, in and back (`GridRoom.keepHour`, `standAt`). What is left between the two, by
    the dates over the several days or a shorter hour on a narrow card, the day's hours go within the same clock
    (`_alignHours`). Both are drawn by one template, so the one that comes is keyed anew (`Relay.lifted`): Lit would
    otherwise draw it into the elements the relay has taken.
  - **What must not move.** What a list measures its days from, and what a scroll comes to rest by, stay where they are
    (`HOLDERS`, `STOPS`): WebKit scrolls after a snap point that is moved by a transform. Whatever else measures while
    pieces are on their way does it at rest (`Relay.atRest`), as a list of dates does.
  - **Hours near their end.** Whenever WebKit lays out a card with a height of its own, it takes the events area for taller on the
    way and scrolls it back from its end by up to what else the card holds, 40 px with a week over a day. So every step that
    puts something in the card or takes it out gives the area its place back before a frame shows it (`Relay._inPlace`).
  - **A page that scrolls.** A day opened far down a long list has the dashboard scroll the card's top into view in the same
    draw. What leaves keeps its place on the screen (`LeavingLayer.shift`), and what is out of sight takes no part.
  - **One progress.** Everything goes by one curve and one clock (`relay-motions.ts`), and only how far each part goes
    differs. What lies underneath is one sheet and is never faded: it rises by the whole opening as that grows, so it
    looks as if it had been there all along. Under columns that part to the sides it stands still. What parts above it has the
    card's own ground behind it and fades on the way in; on the way back it covers the sheet with a hard edge from the
    first frame on. That is the card's ground, closing in from both edges (`_closeGround`) before what comes to lie on
    it is drawn, as a sheet may have next to no way to go until then, and going on with it once it is. What comes
    carries that ground too, as two layers are never quite in step. Where one sees through the card there is no ground
    to cover with, and the sheet is cut at those edges instead (`LeavingLayer.cuts`), or fades where they were not
    known in time (`_fadeSheet`), out of a day reached another way.
  - **Leave.** `opened-day.ts` and `opened-month.ts` ask for it (`Relay.begin`) before they change what the card draws.
    The pieces on the screen set out in the next frame, and the draw waits for that one frame and nothing else
    (`Relay.held`, from `scheduleUpdate`). Each step reads all it has to before it writes, or the browser lays the card
    out once more.
  - **Draw.** Right before the card's elements change (`Relay.lift`, from `render`) the pieces in sight are taken out of
    them, into a layer over the card or, on the way back, under it (`relay-layer.ts`): the elements themselves, which
    costs a browser less than copies, in one group for each way there is to go. The layer is a shadow root of its own
    with the card's stylesheets, so nothing the card looks for in itself is found there, and it is inert. What shares the
    tracks of a grid around it, as lanes do, gets them written out (`tracksOf`), since out of that grid it has none.
    Nothing that was out of view shows on the way. A piece that stands across an edge of what scrolls is cut there as far as
    it moves, by a `clip-path` read with its place (`Relay._cutsOf`), before the draw and again as it comes back. In the
    layer a copy of every frame that cuts goes with what was in it, and cuts and fades it where it did (`Plan.cutting`).
    Anything scrolled is taken apart (`isScrolled`), since an element out of the page forgets where it was scrolled to.
    The cut is a style of the piece, which no clock plays. An effect stops
    for good in WebKit once its element is in another place, so each is made anew there in the same task.
  - **A slow draw.** Until the view that comes is drawn there is nothing under what leaves. So that slows down all
    along, and never comes further than a fifth of the way, or about a quarter from the sides, however long
    the draw takes (`waiting`): the first of a card takes longest. How long it took last time only says how fast it sets out. With the draw everything is played
    anew, from where it is by then and at its own pace (`goingOn`, `Motions.goOn`), and once more where the card draws
    again. What fades with the draw begins to only then. So nothing that plays is changed while the page is busy, and nothing is refused.
  - **No effect is told when it began.** The browser says so itself, with the frame that first shows it. WebKit takes over
    an effect as it ticks the page's animations, which it skips in a frame right after another, but never for one that is
    still pending. It also begins late by as long as that frame takes to paint (`startsLate`), so the end waits as long.
  - **What both views draw** goes from where the one has it to where the other does (`_carry`, `_goOn`): each date of the
    week by its day, the weekdays, each name by its own middle since a wide month has it at its column's end, the title where
    it says the same, and ‹ ⌂ ›. A week of Month is the same week over the
    day and crosses over as one. Any other view's date is handed over at once and passes over what still leaves (`_hand`),
    and the rest of the week comes last. The way back, the mode button and a day's
    facts belong to one view, and what stood there is gone before anything else shows. A day's all-day row comes last
    and goes first.
  - **Less to draw.** A small month whose Day List runs on draws only the days that can be in sight until it is in
    (`daysNear`), and the rest once that is painted. The list keeps its place as days come in above it. A far day can
    only rest without boxes (`MonthDays.restFar`) once it was laid out and its height is known, which is what this
    first draw has no time for, so the two follow one another. Grid's hours
    out of sight and the days beside those in view wait as well (`CalendarCardPro._drawUnseen`).
    So do Agenda's days and columns beside those in view, unless a reader goes on before that, and what Dates
    says of itself once more (`CalendarCardPro._onceIn`). Column List keeps its size and the heights it
    measured under a day opened over it, and is drawn once as that closes (`ListColumnsController.release`).
  - **A card drawn at a scale** shows what it draws at once (`Relay._staysStill`): what is taken out of it is laid out in the
    card's pixels and measured in the screen's.
  - **Ending it.** A configuration, an edit, another width, a hidden page, less motion asked for, the card leaving or a view nobody
    asked the relay for ends it with what the card draws (`Relay.stop`). Back before the draw brings the pieces home from
    where they are painted. Back after it has the view that left come home from its layer, and the card draws it right there.
  - **It always ends.** A step that fails, or a draw of the card's own that does, ends it too, and what was taken out for
    that draw goes back to wherever it is still wanted (`Relay._safely`, `CalendarCardPro.performUpdate`). No step has longer than
    three seconds (`Relay._limit`), so a display that shows no frame, as a wall tablet asleep, doesn't keep what waits.
  - **Quiet meanwhile.** News nobody pressed for, another `hass`, events that arrived or the clock, waits until the view
    is in (`Relay.settled`, `CalendarCardPro._bringsNews`); whatever a press asks for is drawn at once. What measures
    during a move does so with every piece at rest (`Relay.atRest`), or weeks on their way in would read as weeks that
    have to scroll. A step through the browser's history past Month, from the day to Year or back, moves nothing.
- **The keyboard.** Focus goes to the heading, and back to the day on the view behind. Escape is one
  layer: a menu, a picker or a dialog takes it first, then the day, then the full-size dialog, which
  asks the card for one before it closes (`leaveOpenedDay`). With focus on nothing, one listener on
  the window leaves the day opened last on the page.
- **The browser's Back** closes the day by an entry of its own in the browser's history; see
  [An Opened Day & the Browser's Back](/architecture-interaction#an-opened-day-the-browsers-back).

**The way back** (`way-back.ts`) is one button for the day and for a month opened out of Year, named after
where it leads: Month by the month its heading names there, Year by the year, any other layout by its own
name. In Month the page and the name come from one calculation (`_backInMonth`): the page the day was opened on
while that holds the day, else the one asked for since, else another of the day's own month. Among weeks a page
is headed by the last day of its top week (`Paging.weeksMonth`), so a day opened on December 29 can lead back to
January. Turned to a narrower month, the button leaves the widest one's room free before it, so a long title
beside it breaks its lines alike. The card always draws it in the heading's row, before the mode button, and measures what it takes
(`_wayBackRoom`) and what else the row holds (`_openedRow`). `heading-fit.ts` › `openedStep` then says
what gives way: the name of the month it leads to, which is then short, the date's long form, the filter's chips, which scroll or fold in what is left, the
week number and the forecast, the mode button, whose place the button takes, the spacing, and last the
button's words, which leaves its arrow. All of it is told from one figure, the room the shortest date
and the controls leave over (`over`), so nothing is given out twice: the date takes a longer form only
where the chips fit whole beside it, and the week number and the forecast have what the date and the
chips leave. Every step is decided by the widest day there can be (`probeWidth`), without the year a
day of another year has, and by the most any day said since one was opened, so turning from day to day
never moves the button or changes it. Where not even the arrow fits, the controls stand under the date.
A day too wide for that line goes on in a second, and every day then keeps two (`doubled`), so turning
doesn't move them up or down either. Without a toolbar the button stands at the end of the title's line,
as its arrow where its words would wrap the title (`_syncTitleRoom`).

**A month opened out of Year** (`opened-month.ts`) is a visit, not a pick: Month is drawn through
`_viewChoice` without being remembered, so a reload finds the year. It holds the choice, the page and
the scroll place it was opened from, and has a level of its own in the browser's history, under a
day opened in it. History traversal tells both visits where it ends, so a jump between Day and Year
does not present or focus the Month it passes through. The week with the month's 1st is on top of it,
among Weeks too, whose other pages are counted from home. The month pressed is drawn at once, before Month has loaded it, since the
page Month was on is one nobody there has seen (`_drawAhead`): with every event the year holds of its days
(`YearEvents.heldIn`), and with nothing said of a day without any until Month's own answer is in, since a
calendar may send a year fewer days than it was asked for. Its own events then take their place. Picking Year in the switcher goes back, picking Month stays, and any other layout,
a reset, To-do or editing ends it. A card whose height nobody gave keeps the one the year had, 632px at the
least, so that each day has room for three events (`monthSize`), and a day opened there keeps it on,
up to what a low screen has room for. It goes by the window as it is, so a turned tablet has the height the
month would open at there, and in a panel view it is the panel's.

**A view joins** by what its days carry, so the controller knows no view by name:

1. A day slot (`activation.ts` › `daySlot`) on the day, and on what names it either a button
   (`calendarCardDayAdd`) or a grid's cell (`calendarCardMonthCell`). A press then reaches
   `pressDay`, which any other control may call itself.
2. The same two properties are how `revealDay` finds a day on the way back, to bring it into view and
   focus it. A view that leaves the day out gives the last day before it.

## 🎞️ Scrolling Titles

`title-motion.ts` holds the pure timing and `title-motion-controller.ts` the per-card cohort, in
which the longest visible trip sets a common period. Movement and offscreen pausing are native CSS,
a whole-timeline `linear()` curve per moving span with one shared `CSSAnimation.startTime`, and
there is no per-frame JavaScript. A changed trajectory is admitted at a surviving member's native
iteration boundary, read from the engine's progress, since rounded clocks disagree at exact
rollovers. Reduced motion, disabled scrolling and disconnecting retire the effects.

## ☑️ To-dos on Calendar Days

A card with calendars and lists draws its lists' dated to-dos on the calendar's days, in every
layout, without moving an event. `todos.js` composes them into the drawn days after grouping and
draws them through leaves the layouts call; a day without to-dos, and every day before `todos.js`
arrives, takes the renderer's own path, untouched.

- **Which to-dos.** `todos/project.ts` › `projectTodos` takes a to-do whose list shows on calendar
  days (`show_in_calendar`), is available and is not hidden by the filter, with a dated due, and
  that is open, or completed while `todos.show_completed` is on, or held in its cancel window. It
  stands on its due's local calendar day.
- **Composing.** `composeTodoDays` (`composeDays`) adds a `todos` member to each day holding
  to-dos, and a day of to-dos alone inside the page drawn; while a compact List is collapsed, no
  later than the last day grouping drew. It never removes, reorders or changes an event day, and
  drops only the synthesized empty-day row, so "No events" never stands beside a to-do; a List or
  Columns day gaining only the overdue entry, which its date draws, keeps it. On a laned layout
  (`TodoCalendar.lanes`) a list whose lane isn't drawn is left off every day first, its effective lane read
  through `Session.laneOf`, its profile's included. A collapsed compact List then spends its
  budget on to-do rows as on events, in the order drawn (`budgetDays`, `TodoCalendar.compact`): the
  one place composing draws fewer events than grouping kept, never more, since grouping spent the
  same budget on events alone.
- **The merge.** `mergeDay` keeps the events in their sequence and places each to-do by time: a
  date-only to-do with the day's all-day events and after them, a timed one at its minute and after
  any event of the same minute. `event_order: latest_first` reverses the time order and not the
  ties, so an event still comes first on one.
- **The seam.** The layouts reach the leaves through `rendering/todo-seam.ts` (`TodoLeaves`): each
  renderer asks `todoLeaves` or `todoLeavesOf` at a binding it already has and hands over its own
  event rows, which the leaves place among the to-dos and never draw themselves.
- **List & Columns.** Every to-do of a day is drawn, as every event is, and no "+N more": their days
  grow to hold them (backlog item 524), and a folded compact List's budget is the only limit
  (`budgetDays`). In lanes, a list's to-dos go in its lane (`todos/config.ts` › `listLane`,
  `splitByLane`); one without a lane goes in a row over them (`lane-shared`), and across the day in Grid
  (`todos/grid-plan.ts` › `planAcross`); one whose lane isn't drawn is drawn and counted nowhere. The
  day's own row under the lanes holds only the events of calendars in no lane. A to-do row
  takes an event row's metrics, and its time the day's time options (`TodoCalendar.time`), written
  by the card's own `formatTime` (`TodoKit.formatTime`) into the event's own time row, `.time` and
  `.time-actual` around Home Assistant's clock icon, so the card's time rules lay it out. Every
  drawn to-do time, here and on the other surfaces, also goes through the card's
  `isolateClockReadings` (`TodoKit.isolateClockReadings`, `todos/text.ts` › `laidOut`), so a
  12-hour reading reads whole beside right-to-left words; what is announced stays plain. The Day
  Panel's and the Day List's rows (`renderMonthDayRows`, the leaves' `day-rows`) are the same rows in
  `.month-day-table`, their time options those rows' own (`TodoRows.time`), the time beside the
  title.
- **The day line.** `config/day-line.ts` decides it per card and layout from the configuration as
  written (`drawsDayLine`), only on a card with lists. What it brings where the top level writes
  nothing, List's date on top and a tinted card's 4px `event_gap`, is laid over the merged
  configuration before any layout resolves (`rootDefaults`), so a layout's block wins as over any
  top-level value and the editor shows and strips the same values (`Value.toStoredConfig`). A
  layout drawing it marks its configuration (`withDayLine`), the today indicator then measured
  within the date where its position is unwritten (`_dayLine.anchorToday`, a `.day-anchor` box).
  The card marks `ha-card` with `.day-line`, and the Day Panel's rows and the narrow month's Day
  List, its staged copy too, where List would draw it, whichever layout opened the panel
  (`MonthController.monthDayLine`, `DayPanelSource.dayLine`, `MonthNarrow.todoRows`). The to-do
  stylesheet draws the line as segments in pseudo-elements: an event's `::before` spans only the gap
  above it, since its bar is the line on its own height, and a to-do row's `::before` and `::after`
  reach from the gap to its ring and from its ring to the row's end (`.todo-item-last` ends it),
  meeting it, and stepping back 5px from a ring with keyboard focus. No measuring: the ring is the
  segments' CSS anchor (`--todo-day-ring`), so the line meets it alike above and below whatever the
  font's metrics, `--day-line-ring-gap` its gap, and where anchors are not read the ring's em box
  stands in; every other length is the bar's inset and width. WebKit leaves it to the page to move what
  holds an anchor, and a busy page lets it stand and then jump, so what slides, a page that arrives and
  one that springs back go without the anchors for as long as they move (`utils/moving.ts`). They have to be
  gone from the layout before the motion starts, and
  `tests/sheet-slide.test.ts` names every file that animates something. The leaves hand each event row where it starts
  or ends a run of events (`EventRun`), which a tinted event rounds there. Where the layout tints
  its events the card adds `.day-stems` beside `.day-line`, and `.events-tinted`, which every card
  whose List or Columns events are tinted carries; on a Month
  day's rows always `.day-stems`, with `.events-tinted` where Month tints
  (`DayLine.dayRowsClasses`, `DayPanelSource.tinted` for the panel's rows). Under `.day-stems`
  the line keeps out of the events and their gaps: a to-do's `::before`
  draws only after another to-do, and its `::after` is a stem from its ring, meeting it, that ends
  in its own row, the bar's inset above the row's end, so it never reads `event_gap`. Without a
  time line, a text ending within half an em of its ring (`--todo-day-text`), one line, pushes
  that end past the ring and leaves it bare. A to-do row whose time line ends it moves the card's
  ink shift, 0.13em of the room above its title, under the time line (`--todo-ink-shift`), as an
  event row does, at most half its padding. List and Columns dates are headings while the line is
  drawn (`dayLineDate`, `renderSharedDayHeader`). While the lists put anything on the calendar's
  days (`TodoRuntime.projects`), a Month day's rows put every ring and bar on one axis of their
  own, half a ring in from the rows' start edge, and every title 13px past it, line or no line,
  on every day alike (`_todoAxis`, `.day-axis`, `--todo-day-axis`). The boxes on the axis are in
  the rows' own font, where `event_font_size` as written is no length (a percentage there is of a
  width, a keyword nothing), so the card writes it on the rows converted to one
  (`DayLine.eventSizeLength`, `--todo-day-event-size`), and the stems, in the event font, take
  half their own em; `tests/font-size-fold.test.ts` holds the to-do stylesheet to reading font
  sizes only as font sizes, through any property that carries one. Lists that put nothing there
  leave the rows as a card without lists draws them (`todo-projection-goldens.test.ts`). The card
  adds the class rather than the stylesheet reading the panel's rows, since the panel's element is
  every card's and keeps the to-do stylesheet once a card with lists has attached it, which a card
  whose days take to-dos does for every panel it opens (`DayPanelSource.axis`). The Day Panel's
  styles are Month's whichever layout opened it.
  An overdue row draws no mark: its title takes the overdue ink (`styles.ts`) and its time line is
  any row's (`meta`), as Month's lines and Grid's pills draw it (decision A33); today's
  count is the pill on a List or Columns date, drawn in the Day Panel's head before its close
  button (`DayPanelSource.head`) and beside the Day List's header (`TodoLeaves.beside`).
- **Month.** After laying out events, `monthWeeks` may free the first timed track for an earlier
  timed to-do, without taking any track from a bar or a continuing line. To-dos take the free
  tracks (`planMonthDay`, `freeTracks`), the overdue entry first on today, and what they cannot
  hold joins the day's own "+N more", else a "+N more" on the last free track, else the mark on its
  date row. A narrow day's to-dos are segments of its capsule in their lists' colors, in the Day
  List's order (`TodoLeaves.narrow`), and the Day List fits events first, then to-dos, under one
  "+N more", with today's overdue entry beside its header (`TodoLeaves.beside`). The Day Panel lists every to-do of its day (`todosOn`).
- **Grid.** `grid-plan.ts` plans the band, pure, and `grid.ts` draws and measures. Date-only to-dos are pills in the
  all-day band, in rows no banner holds in their column, opening rows up to `allday_band_max_rows`
  as one more all-day event would (`planGridBand`). A pill keeps a banner's height, shorter than a
  marker's 24 px target, so the band never grows for to-dos; a mouse click on its ring checks it
  off, and a tap opens its details. Timed ones are one-line markers at their due minute, and the
  card lays them out with the day's events in one pass (`layoutDayBlocks` in `rendering/grid.ts`):
  the leaves hand it each one's minute, lane and height (`TodoLeaves.gridMarks`), a marker counts as
  an event as long as it is tall, and the card hands back each one's place, or the `+N` strip that
  counts it (`TodoGridInput.spots`). In the cascade a marker hosts nothing and ends where the next
  block beside it starts (`CascadeOptions.onTop`), since it is drawn in a layer over the blocks; one
  over an event gets that layer's ground from the card (`renderMarkGround`). Where sharing the width
  would leave an event too little for its title, the events are laid out without the to-dos, which lie
  over their end as circles, and the events' text keeps clear of those (`circledLayout`). A short event is laid
  out as tall as its floor draws it where that meets a marker, and as long as it lasts elsewhere, so
  a day without to-dos is laid out as on a card without lists. Heights are pixels and the layout is
  in minutes, so `measure` in `todos/grid.ts` reads a marker's height at each list's scale, an hour
  rule's thickness and the hours' height off the page, from one unseen probe each, and asks for
  another draw where they differ from what was assumed. A marker's top edge is an event's at the same
  minute (`placeAtMinute`): the same rule-aware clearance, under a block ending at its minute as a
  touching block's, and its top composed as `.grid-event` composes a block's (`grid-block.ts`),
  written on a wrapper in the event blocks' font so a length in `em` resolves as theirs does. A
  to-do whose list has no lane lies across them all where none of them holds anything then, else it is a
  pill in the band (`DayBlocks.lifted`). One outside the set hours, however far the hours scroll, and a
  date-only one the band has no row for, is
  counted in the day's "+N more" in the band (`planGridBand`), which the card draws counting the
  banners it has no row for too (`layoutBand` in `rendering/grid.ts`), on the day's lowest free row
  or on its last, which the card keeps for it as Month keeps a day's last line, a banner there
  counted on each day it spans. A day that needs its last row while a banner holds it asks the card
  to keep it (`TodoGridParts.reserve`), and the band is laid out again. Today's overdue entry, where
  the band has no row for it, sits after today's date, whose line keeps room for it at its end so
  the weather truncates rather than run under it; only where the number and the month alone leave
  none does it take a second line.
- **Grid's refits.** Every to-do part is drawn after one of the grid's own, in a layer of its own,
  and the grid refits its events for its to-dos only when what it draws of them moved
  (`TodoRuntime.gridMoved`): an item added, removed or moved, or the day headers' second line. A
  check-off or a pending state is a class and refits nothing.
- **The overdue entry.** Today carries one entry while a shown list holds an overdue to-do,
  counted whether or not its list shows on calendar days (`overdueCount`). List and Columns draw it
  on the date, as "⊙ N" whose name keeps its words. `TodoLeaves.dated` hands back the entry alone,
  `nothing` on any other day, and the card draws it in a part that already follows the date: List's
  after its today indicator, Columns' after the header's rule (`renderSharedDayHeader`'s `after`).
  So its coming and going replaces nothing of the date, a focused add button included, and a card
  without lists, or whose lists put nothing on a day, draws what it drew. Month, Grid and the Day
  Panel draw it in the day. The Day List draws it after its header, as a sibling rather than around
  it, for the same reason (backlog item 507): `TodoLeaves.beside` hands it back, and the card draws
  it before the rows' box through a directive on the list (`besideHeader` in `rendering/month.ts`),
  which adds no part, and so no node, to a list it has drawn nothing beside. While it shows, the
  list lays the header and the entry out as a grid, and since no box holds the two to wrap them,
  `todos.js` measures the entry as it draws, in its language and the card's fonts, and marks it
  `data-under` where it and the name at its least do not share the line (`placeBeside`): as it is
  drawn, before the browser paints it, and on the next frame after a resize, never from the
  ResizeObserver's own callback. Wherever it is drawn, it is a button that opens Overdue's peek
  (`todos/peek.ts`, backlog item 602): the Day Panel a sidebar block's "+N more" opens, at the
  entry, its rows the sidebar's Overdue section's. In an open Day Panel's head it turns that
  panel's body to the peek instead (`DayPanelHandle.open`), a back button drawn above the head
  through a directive on the panel (`beforeHead`), which adds no node until a page is turned;
  Escape and the browser's Back turn the page back before they close the panel (`_closeInside`), without
  an entry of its own: the panel stays, and the page goes
  [forward onto the panel's](/architecture-interaction#a-dialog-the-browsers-back). While the peek is open, the entry keeps its place at its
  last count (`entryHolds` in `calendar.ts`), so the peek keeps its anchor through the last
  check-off, as the sidebar keeps a block's "+N more" line. Its line keeps its place while a
  check-off can still be taken back (`CalendarDay.entryPlace`), so no press moves a line under the
  pointer.

## 🗂️ The Sidebar & the To-dos View

`todos.js` draws both into regions the card lays out before it arrives (`Render.TodoStructure`):
the sidebar in a dock at the card's inline start, the To-dos view in the events area's place, as
the card's whole body.

- **Docking.** The sidebar docks beside every layout and mode of a card with calendars, from `DOCK_MIN_WIDTH`
  (`todo-config.ts` › `dockFits`), so ◧ never goes as another is picked. The layout the card asks for is
  fitted to the calendar column's width (`calendarWidth`), where Columns and Grid may draw fewer days, and
  never turn into List for the lists' sake: where the card without them has room for such a layout, it holds
  its fewest days there and scrolls sideways, as under `cramp` (`config/beside-lists.ts` ›
  `besideListsConfig`, which marks the configuration it is fitted against, `ViewConfig.holdsDays`). Such a day
  takes `min_day_width`, but at most four fifths of the room, so part of the next one shows
  (`crammedDayWidth`); one day alone takes what there is, and Grid's lanes scroll. A card too narrow for the
  layout by itself falls back as ever, the lists open or not. The whole card's fit and the one beside the
  lists each keep their own history (`_fits`), so the margin that holds a number of days never carries from
  one to the other: ◧ gives back the days that stood there. Their page and scroll come back with them until
  somebody scrolls, turns the page or selects a day (`ReadingPlace.standAsLists`). A day opened in place never
  moves the dock, which asks the layout behind (`_sidebarLayout`). Every width rule of the layouts then
  applies to the calendar column unchanged. Whether it shows is the device's choice where ◧ is drawn, else
  `todos.sidebar`, whose `auto` keeps a Month card under 1,000 px closed, and keeps Columns or Grid closed
  where a fresh fit of the calendar column draws fewer than `AUTO_DOCK_MIN_DAYS` days, or fewer than a shorter
  range's, or crams them (`sidebarOpens`, `beside-lists.ts` › `keepsDays`), or where a day of Grid has half of
  its lanes whole or fewer (`cramsBesideLists`), beside hours as wide as their font is drawn
  (`_gridTimeFontPx`); `DOCK_HYSTERESIS` holds that line (backlog item 663). The editor's At Common Card
  Widths asks the same rules for a card first opened (`freshCalendarWidth`).
- **Blocks.** `sidebar-model.ts` builds a block per shown list in Lists mode, each list's open
  to-dos overdue first, then by due date, then undated in the list's own order, or Overdue, Today and Coming Up through a week ahead in Today mode, with
  a status row where a block has nothing to draw.
- **Fill.** No fixed cap: `sidebar.ts` measures the scroller and a hidden probe of each kind of
  header and row with a `ResizeObserver`, never the rows it plans, and `fill.ts` shares the room.
  Both modes share it max-min fairly, each list or Today section keeping at least
  `todos.sidebar_min_rows` (`fillLists`); where the minimums do not fit, it scrolls. Each cut
  block reserves the measured overflow line (`fillWithMore`) in both densities and pointer
  modes: at least 28 px, or more if the label needs it. Only the label and its padding respond
  to a press. A block cut short by one item shows it instead where the available space allows
  (`showLoneRows`).
  Below `TWO_LINE_BELOW` pixels of title room, every row takes two lines.
- **List Switcher.** `list-switcher.ts` draws a choice per Lists-mode block, by the block's key
  (`list:` or `profile:`), and scrolls through the kit's `strip`, the filter chips'
  `chip-strip.ts`. A block shown alone draws every row, so the fill counts nothing for it. Its
  header is read but not seen, and what the header held at its end stands beside the tabs, and the way
  it led, into the list's own page, ends the block. A profile's block shown alone is planned as a
  `list:` block per list (`freshBlocks`), so drags, holds and focus treat each as any list's. Each is
  a tile under a sticky title, and `syncTiles` marks, from the scroll position, the title that needs a
  ground and which of the lines naming a list with something overdue further down shows. The key is
  a device choice (`TodoChoice.sidebarList`), held by the card as the mode is, and absent for All.
- **Fit.** The probes measure each part at its density's least size (`todos.sidebar_density`,
  `density.ts`), so the fill counts as many rows as fit at the least, and `fill.ts` › `fit` shares
  what is left out to the rows, headers and gaps it drew, in whole pixels
  written as custom properties (`--todo-sb-give-*`). Only drawn blocks and rows read them, never a
  probe, and the scroller's height does not depend on its content, so a fit can never change the
  reading it was made from. Every part takes the same share of its density's growth budget,
  rounded down to whole pixels. The rounding remainder stays below the last block, so a part
  never loses growth as the same rows gain room. The last block's bottom margin keeps the pixels
  formerly added to headers and feet, preserving the scroll extent on fractional measurements.
  The panel (`.todo-sb::before`) still reaches the foot.
  The fit is held with the plan, and eases (`todo-sb-ease`) only when the lists changed under the
  same reading. Item count changes reuse the existing reading and can replace the plan without
  waiting out a tap's quiet window. A successful sidebar Add releases its own hold before the
  form's closing animation.
  A sidebar made again for the card, on the way back from the To-dos view, after a reset or a
  reconnect, starts from the card's last reading and draws its plan in its first frame. One closed and
  opened again stands where it was scrolled to as well (`lastSpots`). A card's
  first sidebar takes its reading before its first frame is painted: at once where it is laid out,
  else as the observer first reports it, which comes after layout and before the paint and
  corrects a reading taken at once where the layout reads otherwise, as on a scaled card; later
  readings wait for the next frame, together. When the viewer presses ◧, `playLeft` in
  `todos/slide.ts` fades the sidebar in as it slides open and out as it slides closed.
- **Docked.** The sidebar's heading starts at the top of the dock, level with the calendar
  column's, and its blocks the density's room under it, in every layout, so the scroller keeps all
  the room the heading leaves. The lanes' band beside it takes the blocks' corners, which the card
  writes on the dock (`--todo-dock-radius`, `_syncDockRadius`); its top is not the first block's.
- **Held still.** During a press, keyboard focus, an open popover, a drag, or a check-off in flight,
  blocks keep their rows by key, and a row that leaves keeps a placeholder of its height. A plain
  release lets a pending count change refit as soon as the sidebar is free. A check-off, drag, peek,
  or pointer cancellation (such as a touch scroll) protects slots for `HOLD_IDLE_MS`; plain
  interactions do not extend that protection. A saved Add can refit through that window unless a
  checked-off row is still kept in its slot. Reorders and moves still draw at once: a reorder sorts
  its block's run (`resort`), and a row dropped onto another list (`row-drag.ts` › `project`) leaves its block
  without a placeholder, the next hidden row taking its slot, and stands in the other list's block
  where that list will draw it until its move ends, when each block draws what its list holds
  (`land`, `settleLanding`). The end undoes only what its own drop changed, since another drop may
  have changed the same blocks since: a block cut short goes back to the number of slots it drew
  before the drop, by its list's order then, and a move that takes up a copy an earlier one left
  (`move.ts` › `reuse`) draws that copy as the move rather than a stand-in beside it.
- **The To-dos view** (`view.ts`) draws a rail of Today, Scheduled, All and Completed above My
  Lists beside a pane on a card `RAIL_MIN_WIDTH` wide with a body `RAIL_MIN_HEIGHT` tall; elsewhere,
  or with the rail closed, one pane whose title opens the same choices through the card's menu
  controller. Destinations and lists mount `PAGE_ROWS` rows at a time. Each list card on the All
  board holds at least `todos.all_min_rows` (`BOARD_FLOOR` unless set) and a **+N more**, or every row where one more would show them
  all; on a card whose height is its own (`TodoHost.fillsHeight`, which the card also writes as the
  view's flex basis `1 1 0`) the cards
  fill it (`board-plan.ts`): one grid row gets the pane's height, several share it max-min fairly
  where every floor fits, each row counted at its probe's height, and every list takes one grid row
  wherever its card keeps `ONE_ROW_MIN`. The plan is held as the sidebar's is, and `FOLD_IDLE_MS`
  after the last press it is made again. Today is drawn in sections (`today.ts`): Overdue for
  earlier days, Any Time, then the periods split at 12:00 and 17:00 on the wall clock, a time
  earlier today kept in its period. Each section but Overdue ends with a section add row
  (`add-row.ts` › `section`), which starts a period's to-do at `presetAt` on the list the card's
  section rows last chose (`remembered`), and the view draws Today again at each full hour
  (`watchHours`). A container query on `.todo-today` lays the sections out as one column or a
  column per period. A card with calendars holds its height across a switch
  between the bodies (`_todoHold`). The rail and the pane scroll on their own and hand a scroll that reaches
  either end on to the page, as the card's events do, but in the overlay, whose page stays put. The
  selected tile or list is raised as the sidebar's shown mode and the layout switcher's selected view
  are, so the accent's wash under the pointer is never taken for it.
- **One row.** The sidebar, the To-dos view and the List and Columns days draw one row (`row.ts`):
  the ring in a check cell, 40 px in the sidebar and the To-dos view and 26 px in the days, then a
  details button over the rest; a read-only item is one button. In the sidebar and the To-dos view
  the row washes under the pointer and takes the keyboard's ring as a List view event does. On a card
  whose events are untinted (no `events-tinted` class), List's and Columns' days start the row's
  wash and ring 8 px before the events' edge, or past a larger ring by 1 px, where an event's wash
  and rings start on every card (the card's stylesheet, backlog item 870): the wash on a layer of
  its own rather than its hit area (the cell's in List, its content's in Columns), so the date
  beside it keeps its presses, and a List event's search ring on its button's ring layer, so the
  wash keeps its reach under it. In a lane on a card without to-dos on its days the reach is what
  keeps the wash 4 px from the line, so no lane moves; with them, the lane starts later instead. In
  Columns the reach stops 4 px short of the line before a day (the lane rule, or without lanes the
  day separator drawn before it), down to none, so Columns' fit is unchanged. A to-do's wash still
  reaches as far as its ring needs, up to the line, and where the ring meets the line it is washed
  and ringed as on base. Without lanes the card writes each ruled day's room on the day. With or
  without lanes, a gutter or rule given as a percentage, which the stylesheet reads against another
  box, leaves no room, so those washes are drawn as on base, a lane's to-do no further than the
  line. A List date's wash stops 2 px short of the reach. A tinted card keeps the washes it had. The
  To-dos view's rows also draw an ⓘ for a fine pointer that hovers, in no column of their own: the
  faces slide inward and the ⓘ fades in over the row's end, by a transform, an opacity and a mask
  the rows carry at rest too, so a hover lays nothing out (DESIGN A35, `tests/todo-info-slide.test.ts`);
  `row.ts` › `holdInfo` keeps a pointer come to rest on a face from landing on the ⓘ, and the
  slide's hovers are among `pointer-feedback.ts` › `REVEALS`. Each
  to-do declares its washes from its list's color by the card's own formula (OWN-COLOR WASHES in
  `styles.ts`), because a custom property holding `var()` resolves where it is declared, and one
  inherited from the card would be the card's accent; `tests/hover-harmony.test.ts` holds the two
  formulas equal. The Day Panel draws its rows in a root of its own, which `todo-styles.ts` never
  reaches, so `todos.js` gives `.day-panel-rows` the card's washes, held to them by value in
  `tests/todo-seams.test.ts`. A list's ring takes its own color, or the next of an automatic palette of
  theme colors kept clear of the card's calendars (`colors.ts` › `listColors`).
- **Motion** (backlog item 459). In the sidebar's scroller and the To-dos view's pane, a block that
  left (a row, or the section, fold or line that went with it) is put back where it sat as an
  inert copy, out of every query the surfaces make, then fades and closes its room; a block that
  arrived opens its room and fades in (`motion.ts` › `createRowMotion`). Both change the room the
  rows take, so what follows them moves by layout. Rows are noted by structure before each draw and
  nothing is measured unless something left or arrived. A surface skips a draw that changes its
  pane, mode or measurements, and a pointer's press on a row that moves is ignored until it stops,
  where the keyboard's, a click whose `detail` is 0, lands on the focused control. `◧` reaches
  `todos.js` through `TodoRuntime.slideLeft`, called before the change: the
  sidebar or the rail slides with what stands beside it, each part of the heading row by its own
  offset so the date navigation stays put (`slide.ts`). None of it plays
  where the system asks for less motion, and a card without lists never calls it. A list's add row
  is a grid, which the rows' motion leaves to the grid, so it glides its own room open and closed
  as its form opens and closes, laid out as it ends and clipped meanwhile (`add-row.ts` ›
  `updated`); where it stood is read only on a draw that opens or closes it. A layout, sidebar
  mode or To-dos destination change uses the card's page arrival (`utils/switch-motion.ts`),
  passed to `todos.js` through the kit. The To-dos view settles its panes from its body's height before
  its first paint, since the height it knew may be another layout's. One animation moves the arriving block; no outgoing
  copy is retained. The To-dos rail and title menu use their controls' rendered positions:
  different rows slide vertically, and tiles in one row slide horizontally. A change with no
  comparable controls fades in place.
- **Motion on calendar days** (backlog item 556). The same row motion runs over the `.todo-cell`
  blocks of List, Columns and a narrow month's Day List (`calendar.ts` › `playDays`). A day's rows
  draw in the card's update, so they are noted at the end of each one (`TodoCalendar.updated`)
  and played at the next, only where the layout, days, filter, lanes, Day List day and lists'
  loading have held for `MOUNT_QUIET_MS`, so a list's first to-dos never play however late they
  come; a narrow month fits its Day List in a second pass, which that quiet start absorbs. A table
  row cannot be drawn shorter than its content, so `motion.ts` closes and opens a `tr` through its
  cells and what they hold; while copies stand in a table, the day's date cell (`.date-column`),
  which spans its rows, is shown once, in the first copy holding one, spanning every row after it
  (`fitSpans`), and Lit's own is put back as the last copy goes (`restoreSpans`). A row of the
  same title in place of one that left moves nothing, as elsewhere, but two titles cannot overlap
  to cross-fade, so one closes and the other opens. An event-gap row leaves with its row. Focus
  that left with a row is handed down its chain before the rows play, since the copy put back
  holds the control that had it; where the chain ends on a List day's date or add button, which a
  copy of the day's first row hides, the rows draw at once (`RowMotion.settle`). The inert copy a
  narrow month measures its Day List by never moves, so its fit reads the rows as drawn. The Day
  Panel draws in an update of its own, and a wide month's lines and Grid hold no rows, so all three
  change at once.
