---
title: Interaction & Event Writes
---

# Interaction & Event Writes

This page is for contributors changing what a press does, the actions the card runs, the event
popover, calendar writes, search, or how to-do lists are checked off and written. The short form of
the gesture rules is on the overview ([Gesture Model](/architecture#gesture-model)); this page holds
the detail. For the map of the whole card, start at the [architecture overview](/architecture).

## 👆 Gesture Model in Detail

The recognizer lives in the card's pointer handlers (`_handlePointerDown`, `_handlePointerMove`,
`_handlePointerUp`). A change there has to keep these rules.

- **Targets are read at pointer-down**, because the pointer capture taken there retargets every
  later event, the derived `click` included. Views mark their days with a property no markup shows
  (`DaySlot` in `rendering/activation.ts`); space that is no day's element takes the day whose
  column holds the pointer (`findDayHit`), and a time slot is the quarter hour under it
  (`minuteAt`).
- **Touch adjustment.** Chromium hands a finger's pointer-down to a tap target near the finger,
  at the finger's own position, and an empty grid slot is never one, since the card hears its
  presses on `ha-card`. So in a grid a touch on an event the finger is not on (`_pressPath`,
  `elementUnder`) is read from what lies under the finger where a tap on a day adds and that is
  a slot or another event, and draws or adds there; its derived click is owed by the event it
  was handed to (`_pointerHandedTo`). Otherwise the browser's event stands for a tap or a hold,
  but never lifts it. A mouse or a pen is read as it comes.
- **Arming.** A press arms only when it could end in something: an action that resolves, or a touch
  or pen press on a card that swipes (`SwipeController.swipeAvailable`), away from the screen's edges. Anything
  else is left to the browser, so turning an action on changes nothing elsewhere. `add-event`
  resolves only where the card can add (`_canAddEvents`).
- **Endings.** A hold needs the pointer within `UI.POINTER_MOVE_TOLERANCE` for
  `TIMING.HOLD_THRESHOLD`; movement before it rules out both tap and hold, and a mostly sideways
  touch or pen swipe of `UI.SWIPE_MIN_DISTANCE` pages through `PagesController.turnPage`.
- **Who runs it.** The card hears every pointer and key and decides what a press is. A press that may
  be a swipe is then followed by `rendering/swipe-controller.ts`, one that draws or moves an event by
  `rendering/grid-edits-controller.ts`.
- **Links.** Only an event with no tap or hold of its own draws links in its row (`rowLinksOn`). A
  press that begins on one arms nothing (`startsOnRowLink`), so the browser's click reaches the
  link.
- **Place.** The card's own `add-event` adds on the day under the press, events walked past
  (`_addContextAt`).
- **Keys and editing.** Enter acts on keydown and Space on keyup, without repeats. A key held on is heard by
  nothing focus came to since, on the card or in its dialogs (`utils/held-key.ts`). Shift+Enter
  holds an event, and one with a hold and no tap of its own runs its hold from the keys alone (`_activate`).
  While a tap on a day adds, each day's date or header is a button named by Home Assistant's "Add
  event". In Home Assistant's `preview` and `editMode`, events are not tap targets and the
  functions that open the popover refuse.
- **A month's grid.** `role="grid"`, a row of column headers, and six rows of seven, or one for each week shown in the mode Weeks,
  `role="gridcell"` days, each named for the day and its events' count (`monthCellName`), one of
  them the tab stop (`MonthController.monthTabStop`: the day the keys or a tap last moved to, else the narrow
  selection, else today, else the header month's 1st, or the page's first day in the mode Weeks). The arrows move a day or a week, mirrored
  reading right to left, Home and End to the week's ends, Page Up and Page Down to the month either
  side of the one the heading names, always paging, since the rows draw days of both; a day off
  the rows pages there where the card pages, and focus follows once the page is drawn
  (`MonthController.syncMonthFocus`). Enter or Space opens a wide day's panel, or selects a narrow day. A wide
  day's bars, lines and "+N more" are out of the Tab order and owned by its cell (`aria-owns`),
  since the panel lists them. Enter and Space open details or the Overdue peek when a wide
  Month to-do control already has focus. Alt, Ctrl, and Meta combinations are left to Home
  Assistant, as they are on the cells.

### Movement & Drags

- **Pans.** Vertical pans are the browser's. Sideways pans are the card's while it swipes,
  declared by `touch-action: pan-y pinch-zoom` on the card and again on its body and everything in
  it, since a scroll container does not honor a restriction it only inherits. List lanes and
  crammed Columns or Grid that scroll sideways keep native touch behavior. The pager can take the first
  clear outward move of a new contact only when all horizontal scroll owners below the card
  were already at that edge and are still there (`scroll-edge.ts`, `_touchMove`). A scroll
  container whose days fit counts as resting at both edges. A contact that starts away from an
  edge, or while it is bouncing past one, cannot page. Over one day whose lanes scroll nothing pages
  from the lanes at all (`SwipeController.swipesFrom`): the day's date, a band its lanes share and the
  card's heading do, under `swipe-head`. Days of Grid that slide follow a finger by themselves (`GridTrack`), so there the pager has
  the heading alone (`SwipeController.headSwipeAvailable`), and a swipe over it leads where an arrow does. The swipe's motion runs through the Web
  Animations API, so the grid's structure observers see nothing.
- **Only Day Cards and Grid follow a finger sideways.** Everything else turns as its arrows do
  (`SwipeController.turnsAlone`), most of it [up and down](/architecture-toolbar#month-paging), so nothing of it is
  the finger's to take along. A clear flick, `UI.SWIPE_MIN_DISTANCE` within `TIMING.FLICK`, turns it at once, a slower one as
  it lifts, until which it may be taken back, and a touch turns once (`SwipeController._flicks`). One that goes up or
  down first is the scroll's for the rest of the touch.
- **What a finger came down on goes dark once it is a stroke.** A browser keeps `:active` for as long as the finger is
  down, and no script ends it, so an event would stay lit through the page it turns. Once the finger has moved
  `UI.POINTER_MOVE_TOLERANCE`, or the browser scrolls, the item draws its press in no color until the next press or key
  (`interaction/stroke-release.ts`).
- **A lift may never come.** Safari takes a finger away without `pointerup` or `pointercancel`, as where a long press
  began to select text, and the card answers one press at a time. The next press tells: a pointer is its kind's first only
  while no other of it is down, and a touch names every finger there is. Whatever else was down then is sent the cancel it
  never got, before the new press gets anywhere (`interaction/lost-lift.ts`, one watcher for the page). Safari sends
  the lost finger's `touchend` right before the next comes down, and calls that one a second finger all the same, so the
  watcher has its events say that it is the first.
- **A swipe may begin on a button that stands for events or days,** as "+N more", a pill of Year or a month's name
  there (`Activation.STANDS_FOR_MORE`). Such a button keeps a mouse's press to itself and not a finger's
  (`keepsMouse`), so the stroke turns the page and a tap still opens what it opens.
- **Full Month turns for a finger up or down as well.** Where the card
  scrolls on its own (`MonthController.swipesDown`: a height of its own, full size or a panel view;
  on a phone only a height its author gave it, a `card_height` or a Sections slot's `rows`), and its
  weeks fit their area (`MonthController.syncWeeksOverflow`, read again whenever a font or a theme
  moves the month's floors; else a finger scrolls them into view),
  a vertical swipe on the weeks turns it too, so `swipe-down` declares `touch-action: pinch-zoom` on
  `.month-container` and the browser pans nothing there; the heading and toolbar keep `pan-y`.
  A stroke is one axis: it pages only once it is half again as long on its axis as across it
  (`UI.SWIPE_MIN_SLOPE_RATIO`), so a slanted one does nothing. Once it has gone `UI.SWIPE_AXIS_LOCK`, it keeps the axis it took to the lift, and a card
  that stops turning up or down under the finger, as a narrowed one drawing the Day List, doesn't for
  the rest of the stroke. A card that grows with the page keeps vertical pans for the page.
- **Drawing.** With `day_tap_action: add-event` and a calendar that takes new events
  (`GridEditsController.drawsNewEvents`), a hold on an empty grid slot, or a mouse dragged
  there, draws a new event (`GridEditsController.startDraft`), and the popover opens on it at release; Escape, a second
  contact or a render showing other days (`GridEditsController.draftStillShown`) throws it away. Only such a card binds
  a non-passive `touchmove` (`_touchMove`) for drawing, which refuses the scroll while a finger draws.
- **Moving.** Where the popover could change an event (`GridEditsController.movesEvents`, `GridEditsController.moveFrom`), a timed grid
  block on one day moves by mouse drag at once, or by finger after the hold. A single event is
  written on release (`GridEditsController._writeMove`); a repeating one opens the popover to ask which occurrences
  move (`GridEditsController.dropMove`). Escape puts it back. Off the calendar by more than a slip
  (`GridMove.isOffCalendar`: 12px for a mouse, 24px for a finger or a pen), past the card's edges, below the last hour where
  room is left under it (`_hoursEnd`) or over the docked to-do sidebar, its block is drawn where it was taken from, and letting go there writes nothing. A new event's block goes
  there, and letting go throws it away. What a release writes is what was
  shown (`GridEditsController.follow`): the pointer is read again only where it moved or the card did, and a scroll under a
  dragging pointer moves the block along as it happens. Only the pointer's own movement makes a drag, so a hold that stays
  put is the hold it was, whatever scrolls by, and carried off the calendar it ends in nothing. Hours are read
  without the room the drawing's own banner takes while it is drawn (`_hoursOf`), or it would push its own end; a scroll by
  which the browser takes that push back is the banner's too (`_takeAnchored`). Lifted and let go before it left its span
  (`heldMove.left`), the press runs the event's hold, else the card's, else the tap, as on an event
  that cannot move (`liftedForNothing`). Its derived click is owed by `clickOwner`, the event a
  touch was handed to where it was read from under the finger.
- **A press ends where its ground moved.** An hour is told by where it lies. So a press that may draw
  or move remembers the days in view and where they and their hours stand (`GridEditsController.pressBegan`),
  whatever is scrolled and whatever days a draw adds beside them (`_bodiesShown`), and ends once any of it differs as it lifts, moves or lets go
  (`draftStillShown`): nothing is written, and neither its tap nor its form runs (`_dropPress`). So
  does a press whose capturing element left the page. The band keeps its rows and the hours their
  scroll while a press is held (`GridRoom.released`), so fewer updates move anything.
- **Held at an edge, a drag scrolls the hours** (`rendering/edge-scroll.ts`) until midnight, and the place it leaves them at is
  kept as a hand's (`GridRoom.handled`). The pointer counts only on the hours in view (`GridEditsController._onHours`): over the
  dates it stands for the first of them, so nothing lands on an hour out of sight.
- **Held at the side, a drag moves the days on** a day at a time where they slide (`edge-scroll.ts` › `sideOf`,
  `SideStep`; `GridRun.step`): past the last day in view, or over the hour axis back, and off the card beside the days,
  where letting go still writes nothing. A finger's step goes ahead once the next day is drawn, without waiting for a lift
  the held event never gives, and that finger stays the press's through its lift (`GridTrack.pressed`): lifting it is
  no swipe, so the days stay on the day its steps reached. A step changes the page and the days under the press, which would end it
  (`draftStillShown`), so a press that stepped takes them as its own (`GridEditsController._rebaseOnStep`): only where its
  days moved sideways by whole columns, and the card and each day's width stayed where they were. Where the days it came to
  need more or fewer rows over the hours, which moves those, what it moves keeps its time (`_keepTime`).
  What it carries stays under the finger meanwhile: it lies in a day that slides away, so a motion of its own takes it the
  other way as far and as fast, over the day that comes in (`GridTrack.carryHeld`).
- **Moving a to-do** (backlog item 1129) is the same press with another load (`TodoDrag`). `todos.js` says at
  pointer-down whether the pill or marker pressed may move and hands over how it is drawn, opened and saved
  (`TodoRuntime.gridMove`, `grid.ts` › `lift`); the controller lifts, follows, paints and reports it (`moveTodoFrom`),
  at the edges too: without a time it turns days and leaves the hours alone. A to-do's press is its own (`todo-target`),
  so it is captured only once lifted, and its derived click is then kept from the whole card (`_refuseClickOf`). One
  with a time that stands in the band for want of room keeps that time until the pointer is on the hours. A drop sends
  its due alone (`grid-move.ts` › `sendDue`), refused if the due moved since the press. While that write is under way
  every surface draws the new due (`WriteRequest.due`, `TodoOps.dueShown`), so the block needs no stay after the drop.
  The message about it (`Notice.movedTodo`) goes once the card that says it no longer shows the to-do or may not change
  it (`TodoRuntime.offersMove`); its Undo writes through the card that opened a full size closed since.
- **Still ground.** A press reads days and hours off the page, so nothing it draws may move them (`_groundMoved` ends it
  otherwise). What a press draws takes no part in a day's layout, so the events and the to-dos keep their places while it
  is drawn, and the scale they are laid out by stays (backlog item 1128).
- **The block** is drawn by the grid's own renderers from the event run through `processEvents`
  and `groupEventsByDay` (`GridEditsController._newEventByDay`), so it looks like the real event, inside an element the
  structure observer skips (`NEW_EVENT_HOST_CLASS`). While a press holds it, and a to-do's marker or pill alike, that
  element carries `data-lifted`, by which the stylesheet rings it in its own color and floats it over the now line, and the
  start time as a CSS string (`_sayStart`), drawn after the title of a to-do and of a block its fit left no time row
  (`carried-time.ts`). After a save it stays until the save's own
  refresh brings the real event (`GridEditsController.newArrived`).

### Clicks & Focus

- **Derived clicks.** A `click` naming an event is assistive technology activating it, unless it is
  the one a browser derives from the gesture that just ended, which `_derivedClick` swallows.
- **Ghost clicks.** The card refuses the `touchend` of a finger that opened the popover
  (`_swallowTouchEnd`), and for a moment after a touch or pen opened it the popover swallows clicks
  that arrive before its own first pointer-down (`_ghostGuard`), and gives back the focus they bring
  (`_ghostFocus`). A click without a pointer, a key's or a screen reader's, goes through at once, and
  what it focuses keeps the focus.
- **Focus.** A pointer press that runs something leaves no focus in the card
  (`_releasePressFocus`), so Home Assistant's focus restore does not ring it.
- **Events stop nothing**, so Home Assistant's edit-mode drag works on them as anywhere.

## 🎬 Actions

- **Card actions.** `handleAction` in `actions.ts` runs `tap_action` and `hold_action`: the card's
  own `expand`, `refresh`, `add-event`, `reset`, `overlay` and `back` through callbacks handed in
  per press, and everything else through `fireHassAction`, with the card's first calendar as the
  entity.
- **The overlay.** `overlay` dispatches `show-dialog` for `rendering/overlay.ts`, a dialog holding a
  second card built from `config/v8/overlay.ts` › `composeFullSize` and opened on `PagesController.dateInView`,
  or on the row being read where somebody scrolled the card (`ReadingPlace.row`, `arrive`), by `openOn`. That card carries `overlayFrame`: it fills the dialog as a Sections slot would
  (`_holdsSectionsSlot`), draws Close, closes the overlay for `back`, and keeps
  `_configFingerprint` and `_choosing` null, so it neither reads nor writes the card's own device
  choices. The layouts, modes and numbers picked in it are remembered apart, as full size's of the
  card that opened it (`_layoutsOf`), and read as it opens but over a pressed day. Everything else
  chosen in it ends with it, which its filter menu says (`filterScopeFullSize`). Its config takes the
  `overlay` action out, so it never opens another. The dialog's guard on the page behind hears the
  paging keys after the card (`_pagingKeysFirst`), or Month's arrows would be refused. The dialog
  hands the card its width before the card's first render (`fitToWidth`, from `_position`), since
  the card is drawn in plain view as the dialog grows: waiting out `WIDTH_SETTLE_DELAY`, as a
  dashboard's card does, drew a phone's Grid on its configured days for six frames first. A narrow
  month's list there lists every row and scrolls them (`MonthController._monthListScrolls`), with no staged copy
  and no fit, since nothing outside the overlay scrolls for it to fight. A full-screen overlay pads the device's safe areas
  but the foot, which it hands the card as `--calendar-card-safe-area-bottom`: the card, marked
  `in-overlay`, keeps the larger of its own foot room and the home indicator's, and a scrolling
  list runs under the indicator with that room inside its scroll.
- **Event actions** never reach `handleAction`. `eventActionKind` reads one as `details`, a Home
  Assistant action, or nothing (the card's own actions act on the whole card, so they count as
  nothing here). `_runEventAction` opens the popover or forwards the filled action under the
  event's own calendar.
- **Day taps.** `dayActionKind` reads `day_tap_action` as `open`, `panel`, `add`, a Home Assistant
  action, or nothing, as `eventActionKind` reads an event's. `dayPresses` (`day-press.ts`) turns that
  into what a press does on a day's date, on its empty space and on an hour, in one order for every
  view: the author's own action, the card's tap, then the day itself; an action that adds leaves the
  date to the day. `_runDayPress` runs the answer through one path, from a
  press, a day's button or the day panel's title: `_addEventAt` opens the popover on a new event,
  as the add button does, a Home Assistant action is forwarded filled under the first calendar
  the card shows (`handleDayAction`), and `OpenedDayController.pressDay` opens the day. Only `add`
  draws in a grid, and only where a calendar takes new events (`GridEditsController.drawsNewEvents`).
  A day's button is named by what it does (`_dayAddButtons`): as + is named, by the day it opens, or
  by its date alone.

`eventFields` reads the event from `_source`, not the row, with the calendar's text replacement
applied, and `fillEventAction` fills `{title}`, `{start}` and the rest into the action's strings.
`dayFields` takes the span `add-event` would open with where the press landed
(`newEventTimesOn`), and `fillDayAction` fills `{date}`, `{start}`, `{end}` and `{all_day}`. Both
fill through `actionFiller` (`action-fill.ts`), which holds the rules below; a day has no free
text, so its fields fill anywhere.

::: warning Event Text Is Untrusted
Whoever wrote the event chose its title, location and description, so they fill only the payload
(`FREE_TEXT_FIELDS`: `data`, `service_data`, a confirmation's `text`, a URL's or path's query or
fragment). An
action placing one anywhere else is refused, since there it could pick the service, the target or
the host; percent-encoding guards none of that. A filled `url` that is not http or https is refused
too.
:::

The ripple is an `<ha-ripple>` in the card; a press on an event or a day marks `ha-card`
(`data-own-press`) to mute it. The ripple ends a press on the `touchend` or `click` that follows the
lift, and a render under the press, such as a swipe paging to days already loaded, can take away the
node those events are sent to; `ripple-release.ts` then sends `ha-card` the `touchend` itself.
`feedback.ts` draws the hold indicator and records where a press was (`PressOrigin`), for the
popover to open at.

### Motion Ownership

`SwipeController` owns one `MotionOwner` per card. A swipe, a page or a change of view takes a
ticket before it paints, and whatever begins next ends the one before with all it holds.
Timers and effect completions act only on their own ticket. A swipe's ticket clears its body's offset
when another motion takes over. Days and weeks that slide are on tracks of their own (`GridTrack`).

A view and the day or the month opened under it give way to one another by the
[relay](/architecture-rendering#an-opened-day), which has no ticket: it ends whatever the owner holds as it
begins (`SwipeController.retire`), and moves other elements than a page or a swipe does.

## ↩️ An Opened Day & the Browser's Back

`day-history.ts` holds one `DayHistory` per page. An opened day adds one entry to the browser's
history, at the same address, and that entry is the truth: wherever the browser lands, each card
shows the day the entry, or one under it, stands for, or none. A card hands it a `HistoryDay`: whether
it is on the page, how its day is shown again and how it is hidden. A dialog of the card's is a level
like a day's; what differs for it is [below](#a-dialog-the-browsers-back).

- **An entry is added on the press alone,** never while a Back is answered. A browser takes one
  added unasked for a trap and skips it, and the next Back leaves the dashboard. Where a dialog
  closes by the same press, the Day Panel's Open Day above all, the entry waits for that dialog's own
  step back (`_settled`).
- **The card draws first.** `leaveDay` closes the day and then steps back over its entry; it never
  waits for the browser, which may not answer.
- **An entry whose day is gone is stepped over** as the browser comes to it, or shortly after its
  card alone left the page (`_lookAgain`, `_prune`): Home Assistant changes the address before it
  takes a page away, and sets a hidden page aside and brings it back. A page can't delete an entry,
  so Forward stays lit and does nothing; with more ahead it goes on past the entry, on its second
  press where the browser doesn't say which way it went (no Navigation API).
- **Only an entry of the card's own is stepped off** (`markHere`). A script may add one with a copy of
  the page's state, the card's mark with it. Such a copy has another path, or the browser calls it
  something else (the Navigation API's `key`), and is left alone, its address and state as they were.
  So does one after a reload. A browser that names a restored tab's entries anew leaves the card's own
  standing with them.
- **No step without proof that it is the card's own** (`_isProven`). The page shares its history with
  every frame on it, a web page card's above all, and hears nothing of a frame's steps, so
  `history.go(-1)` may take one of those back. An entry keeps how long the history was when it was
  added. Where the history is still that long, or the page's own entries ahead make up the rest, no
  frame has added a step over it. The second proof holds in Chromium alone: WebKit goes on listing an
  entry a frame's step has replaced. A full history no longer grows, so there, and where neither
  proof holds, only a drawn page without a frame will do. In doubt the entry stays, and one Back does
  nothing. Dialogs are held to the same: no frame is pressed under one, but a script may take it a step
  on. WebKit gives the old length for a few milliseconds where a script asks for it as an entry is
  added, so there the place is noted a moment later (`_notePlace`). Where another page was navigated to
  right after an entry (`_next`), coming back to it from that page needs no more proof: the browser is
  on the entry itself then. A frame inside a closed shadow root can't be seen.
- **At most eleven entries for days on top of each other** (`MOST_UNDER`), since a browser drops a
  page's oldest entries for new ones. Past that the top entry stands for the day opened last, and
  the day it stood for has none.
- **The browser is heard only in a tab that has had an entry,** which `sessionStorage` notes, since a
  reload on another view leaves entries behind it (`resume`).
- **`from` on the entry is the page itself,** so the back arrow of a subview opened from a bookmark
  closes the day rather than leaving. What was written into the address while the day was open is
  kept on the way back (`_keepSearch`), as Home Assistant does for its dialogs: before anything on the page
  reads it in WebKit, which asks a window's capturing listeners first, and in the order the listeners came
  in Chromium. On the browser's own Back that needs the Navigation API.
- **A page swapped for another** by the card's own `navigate` with `navigation_replace`, or left by
  its `back` action, waits until every day open on it is stepped back over (`leaving`). A swap by anything else leaves the entry,
  and one later Back shows the dashboard once more.
- **Cards are held weakly,** since a wall tablet's dashboard is rebuilt for weeks.

`tests/day-history.test.ts` runs these against a stand-in for the browser's history, which fails a
test that adds an entry while a Back is answered, and which counts a frame's steps as a browser does.

### A Dialog & the Browser's Back

The shell every dialog shares (`popover-shell.ts`) hands each opening of one to `DayHistory` as a level
(`modal`), and the card asks Home Assistant's dialog manager for no entry of its own
(`addHistory: false`). So a Back closes what is open from the inside out, an entry each: a popover, the
Day Panel under it, a day of the card in full size, full size, a day opened on the page. A date or time picker
opened from the card itself, as by a to-do's row, is a level too; one inside a form is that form's to close
(`PickerParams.inForm`).

- **A dialog may stay as it is asked,** having closed something inside it: a question, a save that waits
  for the calendar, a field's date picker, a menu, a page of the Day Panel, or nothing while a write is under way. The page then
  goes forward onto the entry just left (`_closeAbove`). None is added, and none of the browser's own
  functions is replaced.
- **A level is an opening, not an element.** Home Assistant keeps one element per kind of dialog, and
  another card may open its own event in it. An answer meant for the first closes nothing then.
- **It never stays over another page.** Where the browser itself went to one, by a jump over several
  entries or two Backs in a tenth of a second, the dialog closes whatever it holds (`_leaveBehind`), at
  once rather than playing its way out over the other page (`_isLeft`). One already playing it is cut
  short.
- **What was changed and not saved is gone with it,** as with Cancel, without a notice. **A save already
  pressed was asked for:** its check goes on and the write follows, once, and only a failure is said, in
  Home Assistant's own notice (`_abandon`, [`save-answers.ts`](#what-is-said-of-a-save-left-behind)). A Back on the same page stops a save that
  is still being checked, and the draft is there again.
- **A page navigated to asks first** (`location-changed`), as Home Assistant asks its own dialogs, of
  which it knows none here. Where one stays, the address is put back before anything is drawn.
- **Pressed again before the page is on that entry,** the browser lands further back. That is the next
  Back, which has one thing to close, not two (`_landed`). Chromium may drop a Back pressed while its own
  step forward is slow, on an overloaded device say. The page hears nothing of it, and the dialog is
  open on its entry still.
- **Over a dialog of Home Assistant's own** the card's has the manager's entry, since Home Assistant steps
  back from the entry of any dialog it comes to. It is only watched for another page. Home Assistant's
  dialog over the card's needs nothing: it has an entry over theirs.

What asks which (`Asked`): a Back closes what is open inside first (`_closeInside`), a page navigated to
doesn't wait for a menu or a turned page, and a page already gone closes everything. `tests/dialog-back.test.ts` holds
this with the real dialogs against a stand-in for Home Assistant's dialog manager
(`tests/helpers/fake-dialog-manager.ts`).

#### What Is Said of a Save Left Behind

`SaveAnswers` (`interaction/save-answers.ts`) keeps what the calendars answer to one save or delete. While the
popover is open it says nothing: the popover shows the outcome itself. Once it was left with its page:

- **A save that worked is silent,** and so is a draft that was never saved.
- **A refusal is said as it comes,** whatever another calendar still takes.
- **A calendar that doesn't answer** in fifteen seconds (`ANSWER_WAIT`), the time the check before a save has, or
  whose connection dropped, is said to be not confirmed. It may hold the event, so nothing is written again.
- **Each notice says all that is known:** which calendars refused and why, which aren't confirmed, and which
  have a new event that went to several.
- **A save has one notice,** by an `id` of its own, and an answer that comes late corrects it. Where nothing is
  left to warn of, it says which calendars have the event, or goes where a change has no such word. Home
  Assistant 2026.5 shows one notice at a time, whatever its id, so before 2026.12 good news never replaces a
  notice that came after the save's own. A save that never warned stays silent.

## 🪟 The Event Popover

Viewing, adding, editing, moving and deleting events all happen in the card's own popover
(`rendering/event-popover.ts`), which writes through Home Assistant's calendar WebSocket commands
and borrows nothing from its frontend beyond the public dialog contract.

- **The contract.** The card fires `show-dialog` with the popover's tag
  (`calendar-card-pro-event-popover`, `calendar-card-pro-dev-event-popover` in the dev build), and
  Home Assistant's dialog manager creates it. `showDialog` arrives before the element is attached,
  so `showModal()` runs in `updated()`. `closeDialog()` returns a plain boolean; `false` keeps the
  popover open. Home Assistant asks it only for a dialog it holds an entry for.
- **Saving.** Changes are a draft (`popover-model.ts`) written only by Save, Add for a new event,
  or Return in the title. Every other close throws the draft away: Cancel, Escape, Back
  (`_hide`), Close, and a press that starts and ends on the backdrop. A write in progress
  makes the panel `inert` and refuses every close.
- **Repeating events.** Save and Delete stay disabled until a scope is picked. They use the
  same faded footer style as disabled Add and Save in a to-do popover, without a hover or press
  highlight.
- **Text.** Fields show the card's display text until edited, then the stored text, which is what a
  save writes.
- **Placement.** Beside a pressed event's or to-do's row (`detailsBox`), at a pressed day's point,
  below the add button, or as a sheet on a narrow viewport. A row is the whole row, its accent bar
  or check ring included, except in List, whose rows run the card's width: there an untinted row
  ends where its words do (`eventBox`), and a to-do follows the layout's events. A to-do's row is
  `.todo-row`, which reaches past its cell on a calendar day. Both boxes are cut to what its
  scrolling list and the viewport leave in sight (`inSight`), stopping at the first element fixed
  in place; the card's events area is cut below its pinned rows (`--calendar-card-pinned-head-height`),
  except for a row inside them. Where none of a row is in sight there is no anchor, and the panel
  opens centered. A side is taken only where the whole panel is on screen there (`placeBeside`).
  Where no side of a row has room, the panel opens beside its visible words, measured
  across the row whatever was pressed in it, on either side (`PopoverAnchor.words`). It grows out
  of the point its arrow names, the middle of what is seen of the row, at its edge.
- **Words.** All from `hass.localize`, with English fallbacks, so the card ships no translations
  for it.
- **Moving between calendars.** With no move command in Home Assistant, the popover adds to the new
  calendar, then deletes from the old, so a failure leaves the event in both, never in neither. A
  series moves whole only where `seriesMovable` allows.

::: warning A Reused Popover Ignores Old Writes
The element can be reused for another event, so each `showDialog` starts a new open (`_openId`). A
save, move or delete checks it when it finishes: one that finishes after the popover was opened for
another event still refreshes the calendar it wrote to, but neither closes nor changes the new
one. Any new asynchronous step in the popover needs the same check.
:::

`popover-shell.ts` (`PopoverShell`) holds what the popover, the search panel and the day panel share
(`day-panel.ts`, a wide month's "+N more" or Enter on its day: a day's List rows, where a press on a
row runs what a tap on the event runs on the card, above the panel, which stays; only an action
that leaves, a page, a link, full size or Back, closes it first; `actionLeaves`, backlog item 604),
including a scroll guard on the window (`_guardScroll`), which Chromium needs because it scrolls
the page under a modal's backdrop, and placement by inline position alone (`inset: auto`), which
right-to-left pages need. The guard leaves a move or a key to any open `<dialog>` in its path other than its own
(`_scrollsPanel`): Home Assistant mounts every dialog beside the others, and everything below the
topmost modal is inert, so that dialog is one opened above, a panel over the overlay or Home
Assistant's own, which then scrolls and holds the page itself.

On a pinch-zoomed page (backlog item 859), the panels and the menus are placed inside the part in
sight, the visual viewport, rather than the window (`pinch-zoom.ts` › `readViewport`). They are
placed in the layout viewport's pixels, where `position: fixed` places, so the placing functions
take a frame with a left and a top (`frameOf`, `placeMenu`'s viewport), and `keepAcross` keeps an
open panel across it as `keepInView` keeps it down. A press is measured in client coordinates,
which Chrome measures from the layout viewport and WebKit's source from the visual viewport, so
the layout viewport's corner is found in them from the window's scroll and the visual viewport's
page position (`layoutOrigin`) and subtracted (`inLayout`, `_anchorInLayout`); a menu's button is
measured and compared the same way (`buttonBox`), and a row's box is cut to the part in sight in
its own coordinates (`feedback.ts` › `inSight`). A press held while the page pans or scrolls is
moved by the window's scroll since it was measured (`_anchorNow`), which is also what the Day
Panel hands on to what opens in its place. WebKit reports the visual viewport through
`innerWidth` and `innerHeight` while pinched, and with every step of a pinch, so a panel opened
then asks a media query whether it is a sheet (`layoutNarrowerThan`), and a panel keeps its form,
and its width goes unread, until the page is at rest again. A sheet keeps its width and stands at
the foot of what is in sight, as on a keyboard, but without `.lifted`: it is drawn at the screen's
foot all the same (`_lifted`). The search panel stands free in what is in sight where neither side
of its magnifier has room (`hangFrom`). A panel is placed afresh as a pinch starts and as it ends,
and an open menu follows the visual viewport, and a window resize, while the page is zoomed; a
scroll of the page itself still closes it. Below a scale of `PINCHED_ABOVE` nothing of this is
read, and every placement is the window's as before.

## ✏️ Building & Writing Events

The `interaction/` modules decide what the popover is handed and what it writes, and none touches
the DOM. `calendar-writes.ts` alone sends writes, called by the popover and, for a single dragged
event, by `event-moves.ts` (`moveEvent`). Every write then goes through
[After a Write](/architecture-data#after-a-write).

- **`event-details.ts`** builds the popover's entry from `_source`, never from the row, whose text
  is display text and whose interval may be one day of a split event. It allows editing and Delete
  only with the feature bit, a `uid`, the `allow_event_*` options, a row that is no
  `filter_duplicates` merge, and a calendar not failing to load. Editing also needs an end the
  calendar stores (`storedEnd`). A merge keeps each calendar's own copy on its `_mergedFrom`
  entry (`MergedCalendar.copy`), and the card hands the popover a `copy` opener that builds that
  copy's own details, judged by these same rules, which the popover opens in place.
- **`add-event.ts`** lists the writable calendars, without failing ones; none means no button. A new
  event lasts an hour: from the current hour for the add button, or the window's first day when
  today is outside it (`newEventDate`), from that hour on a pressed day, or from the quarter hour
  pressed in a grid (`newEventTimesOn`). The first writable calendar the legend shows through an entry no visibility condition hides
  (`_addEventHiddenIds`) is preselected, or the first writable one when it hides them all (`preselectedCalendarId`).
  The new event's Calendar is a choice of several (`Draft.alsoIn`, `toggleCalendar`): the popover
  writes one copy to each, all at once, and on a partial failure keeps the form on the calendars
  that refused, since Home Assistant returns no identifier that would let a retry skip a copy
  already written.
- **`calendar-writes.ts`** reads feature bits as Home Assistant's Calendar panel does
  (`calendarSupports`) and writes timed events as UTC instants, because Home Assistant requires
  start and end in one zone, which two offsets around a clock change are not.
- **`read-events.ts`** reads an event's calendar once before it is written over, since the entry
  may be older than what stands there. `findEvent` tells the event by its identifiers and its time,
  never by what changed. The popover merges the draft with it field by field (`overNow`), asks
  where both changed one, and refuses a series that repeats otherwise now or would lose dates
  (`_asItStands`, `losesDays`). A drag writes its times alone over it. Without an answer
  nothing is written. Until the popover writes, Cancel stops the read (`_leaveNow`), and its answer
  does nothing.
- **`popover-model.ts`** builds, checks (`draftProblem`) and writes (`eventWrite`) the draft. A
  repeat rule left alone is written back exactly as stored.
- **`rrule.ts`** reads only the rules Home Assistant's own editor offers. Any other rule is kept
  verbatim, because rewording it would change the days it repeats on.
- **`calendar-changes.ts`** announces a write on `window`, naming the calendar, with the write's
  generation. The event name must never contain `calendar-card-pro-dev`, which the production build
  rewrites.
- **`event-map.ts`** resolves a location to a Home Assistant zone first, else to an Open-Meteo place
  accepted only by the strict rules of `pickPlace`, and draws tiles from Home Assistant's own proxy,
  which exists from Home Assistant 2026.10.

## 💬 Messages

Every message of the card's goes through `CalendarCardPro._notify`: where a dragged event went, with
Undo, why a change wasn't saved, where it can't be dropped, what opening the lists changed, and a file
that couldn't be loaded. `rendering/notice.ts` draws it, in `dialogs.js`.

- **In the card, and no dialog.** Its element, `calendar-card-pro-notice`, is in the card's shadow root
  and lifted over the page as a popover (`popover="manual"`). A modal dialog makes everything outside it
  inert, so at full size Home Assistant's notification was seen and its Undo couldn't be pressed. It adds
  nothing to the history, and a Back doesn't meet it.
- **Home Assistant's notification stands in** while `dialogs.js` is missing or not there yet, in a browser
  without popovers (Safari before 17), and for a card that has left the page. What is left of a message's
  time goes along. A message from full size goes to the card that opened it (`OverlayFrame.tell`).
- **Its place** (`placeNotice`) is the foot of what is in sight of its card. Where it would cover the
  event it is about (`GridEditsController.whereabouts`), it stands beside it. Without room there, or in a
  card too low or too narrow for its measured size, it stands at the foot of the screen, or above the
  event. On a screen lower than itself, its words scroll and its button stays. The event is looked for in
  the card that says it, which after full size is the opener. While it stands, it follows the page and
  the card frame by frame.
- **What opens over it** is asked of the browser (`elementFromPoint`), ten times a second, so Home
  Assistant's dialogs and other cards' count too: all over the event's name, the words and the button, as
  far as they are in sight. It is out of sight, of focus and of any press meanwhile, and its time stands
  still.
- **A press is for the message it began on.** Each has a button of its own, and a click whose pointer went
  down on anything else does nothing, so neither a message that comes under a finger nor one that takes
  another's place is pressed. A click without a pointer, a key's or a screen reader's, always counts. Enter
  held down on it presses nothing after it (`followKey`).
- **It names an event for as long as the card does** (`GridEditsController.offersMove`): once its calendar
  is private, filtered out, hidden by a condition, off the card or not to be changed any more, the message
  goes at once, and one still waiting for its answer or its turn is never said. Its Undo works for as long
  as it is offered, however long that is (`event-moves.ts`).
- **One on the page.** The next takes its place. An Undo returns once a line without a button has gone,
  unless the line is about the same event (`Notice.about`), whose Undo is void then.
- **Its time** (`utils/notice-time.ts`) is 8 seconds with a button and 4 to 8 by its length without. It
  waits while the pointer or the focus is on it.
- **By keyboard,** the first Tab in the card goes to its button, once for a message, and the next one goes
  on from where focus was. Escape puts it away without reaching the dialog around it.
- **For a screen reader,** a `role="status"` region holds the event, the words and the button's, written
  after the region was empty, so it is told once and focus stays. Under a dialog, or where another took its
  place first, it is told as it comes back. The region is in the card's language, and the event's name is
  an element of its own. The words drawn are hidden from it, and describe the button.

## 🔍 Search

Search is a panel on the popover's shell (`rendering/search-panel.ts`) over a load of its own,
owned by the card's `SearchSession`.

- **The load** covers a year back and a year ahead (`searchWindow`) over plain REST, so no live
  subscription is leased or disturbed. It lives in memory and is reused while the window, the
  calendars, the write generation, real changes (`eventChanges`) and the refresh interval hold. A
  write or live change while the panel is open supersedes it once; typing never fetches.
- **Rows** come from the card's own `processEvents` and `groupEventsByDay` for the view on screen
  (`searchGroupingConfig`), so filters, duplicates and replacements are the card's.
- **A pick** pages through the date picker's path (`PagesController.goToPickedDate`) and rings the event through a class
  render binds (`_searchRing`), never an element added in `updated()`. A month decides where once
  it knows what it discloses: a narrow month selects the day and rings the row in its list, once
  the list has been fitted in a render after the pick, a wide one rings the bar or line where it
  draws one (`monthDrawsRing`), and otherwise opens the day's panel, once the search panel has
  gone, with the row rung and focused. A ring whose row a later fit leaves out of the list goes to
  the panel the same way. Where the page holds the event nowhere, `_showLeftOut` has its day loaded,
  opens it inside the card, and the ring goes on there; where that hides it behind a "+N", or the
  card has no room for a day, the day's panel takes it. Neither opens for an event the card does not
  hold: focus goes to its calendar's own Retry where that failed. A row merged from several calendars answers to
  each one's copy (`isRingTarget`). A press, a key or focus moved out of the card lets a waiting pick
  go (`interaction/pick-watch.ts`), so nothing opens over what the user went on to.
- **To-dos** come from `todos.js` as finished rows (`TodoRuntime.searchTodos`), folded and headed
  through the kit's `search` functions, so the card only matches them with its events
  (`findRows` › `SearchRow.todo`): open dated ones among the upcoming events, then the undated and
  the checked ones in groups of their own. `todos.js` keeps the same rows while what the panel would
  draw of them is unchanged, so the card, asking after each of its updates, tells a change from a
  redraw by identity (`_syncSearchBody`, `todosChanged`). After the panel closes, a pick reveals
  the row in its To-dos view list, in the sidebar's Lists mode or on its calendar day
  (`TodoRuntime.revealSearchTodo`), then rings and focuses it once drawn. Grid tells a to-do it has
  not measured yet from one no day it draws has (`GridParts.holder`): the latter's day is opened for
  it (`openDayFor`, which leaves focus to the to-do), or its panel on a card too low for one, once
  the day's events are in, which may take the to-do's place. A to-do
  no calendar day holds (`CalendarParts.holds`) opens its details. The five seconds a reveal has
  count from when the page is loaded (`TodoHost.settled`). A row deleted meanwhile is announced as
  unavailable. Both bodies search alike (backlog item 673): an event picked in the
  To-dos view returns the card to its layout before paging (`_pickSearchResult`). Only a card of
  lists alone loads no events (`SearchHost.todosOnly`).
- **Closing.** The panel closes before anything takes its magnifier away.

## ☑️ To-do Writes

Every to-do write from every card on the page, the overlay's included, goes through one coordinator
per connection (`todos/ops.ts` › `TodoOps`), held in the store beside the lists it writes to.
`writes.ts` builds the edits, deletes and adds the surfaces send, and `checkoff.ts` holds each
check-off for its cancel window first.

- **Reservations.** A write gets an operation id and a reservation on its item when it starts,
  before any wait. A competing write on a reserved item ends `busy` at once and is never queued. An
  add has no uid until a snapshot shows one, so it reserves nothing; a later snapshot attributes
  the new item to it by title: to the add whose every sent field it has, otherwise in send order.
  The copy an add row draws goes on Home Assistant's answer, or, before it, only when the item is
  the add's by every field, as it stands at that draw, and drawn above the row; an item given by its title alone, or
  as the one new item, may be another's.
- **Gates.** They run when a write starts, again after its wait, and immediately before it is
  sent: the connection open, the list available, writes allowed (`canWrite`), the list's current
  lease having a snapshot, pushed or read, the uid present exactly once and no item titled with it,
  since Home Assistant finds an item by uid or by title, and every feature bit the write needs. The
  starting session adds its own (`Session.gate`): the same connection as at the start, the card not
  being edited, the list still configured, and the lock. A failed gate sends nothing and says why.
- **Only what changed.** A write calls `todo.update_item`, `todo.remove_item` or `todo.add_item`
  with only the changed fields, a due through the one key its shape takes, and a delete names one
  uid (`editWrite`, `deleteWrite`, `addData`).
- **Expected values.** A sent write is `acknowledged` once Home Assistant's result arrives, and
  `confirmed` only once a snapshot received after the send, under the same lease, shows the values
  it expects (`WriteRequest.confirms`), in either order of arrival. An error is `rejected`; no
  result within `SEND_TIMEOUT` is `unknown`; an acknowledged write no snapshot confirms within
  `CONFIRM_TIMEOUT` is `unconfirmed`, the latest snapshot wins, and the surface says it is not
  confirmed yet.
- **Nothing is retried**, an unknown outcome least of all. A connection change or a list's new
  lease ends every reservation it touches: a waiting write is canceled, one in flight ends unknown
  and an acknowledged one unconfirmed.
- **Remove Completed Items** (`clearCompleted`) freezes its candidates when the confirmation opens,
  keeps on confirm only those the latest snapshot still shows completed, holds them all
  (`TodoOps.reserve`) and checks each again right before its own call. A refusal is recorded and
  the run goes on; an unknown outcome stops it.

### Check-Off

A press on a to-do's ring shows the new state at once and holds the write for a cancel window
(`checkoff.ts` › `Checkoffs`, the ledger). There is one intent per item and connection, shared by
every surface and card that draws the item, so a press in the overlay and one on its opener act on
the same intent.

- **The window.** `TODO_GRACE_MS` after the press, held open while its checkbox keeps keyboard
  focus, up to `TODO_GRACE_MAX_MS`. Keyboard focus means the checkbox is the focused element and
  the last input was a key (`trackModality`, which listens to `keydown` and `pointerdown` in the
  capture phase); `:focus-visible` is not used, since it can stay true after programmatic focus. A
  tap's focus holds nothing.
- **Cancel.** A second press within the window takes it back and sends nothing. The write itself
  starts at the press, with the window as its wait, so its reservation blocks every competing write
  meanwhile; a snapshot showing the item gone, or already as the press would leave it, ends it
  quietly.
- **Flush.** A held intent belongs to the card that made it. When that card goes, its runtime
  release sends its held check-offs at once (`TodoStore.flush`), and `pagehide` or a hidden tab
  sends every one. Closing the overlay, the Day Panel or a popover, or switching the card's body,
  sends nothing. The overlay's card owns no check-offs (`TodoHost.ownsCheckoffs`): its presses are
  its opener's. A card that moves to another connection drops its held ones unsent.
- **Rows stay put.** A row shows the intent's target at once, in its counts too (`buildModel`). The
  To-dos view keeps a checked row in place, dimmed, until its write has settled and the pane has
  been quiet for `FOLD_IDLE_MS`; the sidebar holds its rows still while a viewer works in it; and a
  press on a row that moved within the last `MOVED_GUARD_MS` is ignored. When a focused to-do
  leaves, focus goes to the nearest to-do control drawn beside it, else down a chain that ends at
  the card (`Session.focusTarget`). A row drawn in the place of the one that left, as one from
  behind a "+N more", counts as the next. In a narrow month's Day List the chain runs before the
  card's own place for a row the list took away ("+N more", else the day's cell), which keeps
  what the chain leaves: an event's row, and a list that now lists another day. One that leaves
  under its details, moved or deleted there, is handed on the same way once they close, since the
  details can give focus back only to a row still drawn, and neither can Home Assistant's dialog
  manager.
- **Rings on dense lines.** A Month line, a Grid pill or a Grid marker is one target for a finger,
  so a press there opens the to-do's details; a mouse click on its ring checks it off instead
  (`ring.ts` › `ringClicked`), on a hit area clipped to the line (`ringBox`), so it never reaches a
  neighbor.

### The Lock

`todos.allow_edit` and `todos.allow_delete` lock editing and deleting on every list of the card;
checking off and adding are never locked. The model reads the lock for what it draws
(`ListModel.can`), and `Session.gate` reads it again before every send, so a rename typed before
the lock closed, a delete confirmed before it, or a Remove Completed Items run under way is refused.
The overlay's to-do model uses the opener's lists and locks. When the opener's to-do module has
not loaded, the overlay resolves them from the opener's configuration.

## 📝 The To-do Popover

A to-do's details and the to-do add form are sessions of the card's own popover, never a dialog of
their own. `todos/popover.ts` makes them (`itemSession`, `addSession`) as `TodoPopoverSession`s
(`interaction/popover-model.ts`). `rendering/event-popover.ts` frames, places and closes them as it
does an event, draws a session's content in place of an event's (`_renderTodo`) and disposes it on
close; the session draws with the popover's own cells and buttons, adopts the to-do stylesheet into
the popover's root (`attach`), keeps its draft and talks to the coordinator. Nothing on the event
path changes.

- **From a To-dos row.** The row's info button stays visible while its details are open. From the
  inline editor, the view carries the draft without saving and measures the closed row after
  redraw, before the closing glide changes its height. It uses the row's info button where
  available and its body otherwise.
- **Links in a row's notes.** A web address in the notes the To-dos view draws is the card's own row link
  (`.event-link`), whatever `open_links` says, which is an event's. A link may not stand in a button, so
  such a row's body is a box, still `.todo-body`, with its button (`.todo-press`) under the text
  (`row.ts` › `rowTemplate`); every other row keeps its button and its markup. A press on the link
  is no press on the row: `row-body.ts` › `bodyAt` says so to the click, the drag and the keys that
  move a row, and `ROW_BUTTON` finds what of either body holds focus.
- **Gated fields.** Every input follows the list's live feature bits and the lock: a field the lock
  withholds is plain text, one the list cannot write says "Read only", and an item that vanishes
  while its details are open says so.
- **Notes.** Notes that can be edited are drawn as text with its links until pressed, then as their
  field until it loses focus, as an event's description is. Left during a press, the field stays
  until that press ends, so nothing moves under it. Either way they are scrolled to the same place, and
  a press puts the caret where it fell, by the way its words run there (`caretOffset`).
- **List selection.** The Add and Move pickers keep the draft's list when availability changes.
  `listPicker` keys options by list and sets the native select's value after the options update,
  so the shown choice is also the destination the form writes to. An unavailable choice stays
  visible, but blocks the write until it recovers or the viewer picks another list. Add also
  stays disabled while "Which list?" has no choice selected.
- **Above the Day Panel.** Details opened from the Day Panel stack above it and close with it
  (`TodoRuntime.panelClosed`). An event's details and the add form opened from it do the same
  (backlog item 604): the card runs the press with the panel's `DayPanelStack` at hand
  (`_runAbove`), the popover it opens hands the panel its close (`PopoverParams.attach`), the row
  stays marked with the hover wash while they are open, and a row that leaves, deleted or moved,
  hands focus to the row now in its place, the one before it, then Close. A write only starts the
  refresh, so the row can leave well after its details closed and focus went back to it; the panel
  keeps watching it each time it draws until it leaves or focus moves elsewhere (`_handOff`). It
  knows the row by its event's identity as search names it (`ringTargetOf`), since every draw of
  the card builds each row's event anew.
  Closing the panel closes them as Back does, throwing away what changed; a write under way
  finishes first.

### The Shared Add Form

Where a card can add both, its +, a pressed day and its own `add-event` on tap or hold open one form
for an event or a to-do (`todos/add.ts` › `sharedAdd`, drawn by the popover's `_renderShared`). The
card decides what a press opens (`_addEventAt`, `AddForm`): an `add-event` toolbar button of the
author's own adds events only, and where the card can add to-dos alone, the to-do form opens by
itself. In Grid's time area the to-do takes the time pressed on each list chosen that keeps times
(`AddSeed.time`). A length drawn in Grid opens the form on its event, as a press there does, with
the to-do due where the length starts; the length is the event half's alone. While the form shows
its to-do half, the "New event" block leaves the grid (`PopoverParams.modeShown`) and the to-do
stands there instead (`TodoPopoverSession.preview`, backlog item 930). It is no drawing of its own:
the draft joins its list's rows as Grid's days are composed (`Session.previewed`, `calendar.ts` ›
`withPreview`), so it is placed, gathered, counted and colored as the saved one will be. Home
Assistant answers an Add before or after the list's snapshot holds the new to-do, so there is a
short hand-over: the draft outlives the closed form until a snapshot shows the real one, told by the
add's uid or by a new to-do of its title (`landed` in `addSession`), and at the latest until the add
is given up as unconfirmed (`CONFIRM_TIMEOUT`, 15 seconds). A press in a list's own lane, by
`day_tap_action` or the card's `add-event` action, opens it in To-do mode on that lane's lists
(`_addTodoInLane`, `laneList`) and remembers no mode; so does a hold in Grid lifted there without
moving. A length drawn there opens on Event, its to-do half on that lane's lists (`laneTodoLists`).
The card's own `add-event` runs wherever either can be added (`_addsOnDay`), and the control
standing in for it is named as a day's button is (`_tapControl`).

- **The list.** A press on the calendar adds to the first list that can take a to-do, is shown by
  the filter and keeps dates, else the first that can take one (`calendarList`). A pressed day
  seeds that day; + seeds today.
- **The switch.** Event | To-do switches between two halves of one dialog. The title and notes go
  across, and the day only where the viewer changed it (`TodoPopoverSession.carry`). Each half
  remembers whether its date row is open.
- **The date row.** An event's time and a to-do's due are one kind of row while closed (backlog item
  932): the same rules (`.time`, `.when`) and the same words, `utils/paging.ts` › `dayTime`, which
  the to-dos reach through their kit. A due is closed wherever it is already set, except where the
  form started a time itself because the list requires one (`requireTime`), so nobody's to-do is
  added at a time they never saw. An open one folds from its foot (`button.done`), a due only once it
  can be saved. The words keep the card language's direction between its marks (`languageMark`). The popover redraws at midnight, when Today and Tomorrow move on.
- **What people write.** A title, notes and a place run in their own direction (`dir="auto"`), an event's as a
  to-do's; an empty field holds the card's words and runs as the panel does.
- **The mode.** Event the first time; after that, the mode of this device's last successful Add
  (the to-do choice's `add`), remembered only where the form opened in the remembered mode with the
  switch drawn. A press in Grid opens on Event and remembers nothing, since a pressed hour is where
  an appointment goes and Grid often hangs on a shared wall; + and the Day Panel's + keep the last
  mode there too. The To-dos view's + opens in To-do mode and remembers nothing, and the overlay
  opens in its opener's mode, its Grid's presses aside, and remembers nothing.
