# Actions & Interactions

Calendar Card Pro lets you add, open and change events from the dashboard. With the toolbar shown, a button in the card's header adds an event, and so does a tap on a day with `day_tap_action: add-event`; a tap on an event opens it in the card's popover, where you can edit or delete it. Further down are links in events, your own tap and hold actions, and a compact card that expands when tapped.

Whether a calendar's events can be added, changed or deleted is decided by the integration it comes from, not by the card: a Local Calendar allows all three, a subscribed holiday feed none. See [What Each Integration Allows](#what-each-integration-allows).

::: tip Nothing Opens While You Edit
In the card editor's preview, and on a dashboard in edit mode, the add button is still drawn, so you see the layout the card will have, but pressing it opens nothing, events are not tap targets, and a tap on a day adds nothing. Trying out a configuration or arranging a dashboard cannot open a popover that saves a real event. The card's own `tap_action` and `hold_action` work there as always, except `add-event`, `reset`, `overlay` and `back`, which do nothing and offer no tap or hold.
:::

## ➕ Add Event Button

The card can carry a button for adding events, so a new appointment goes in from the dashboard rather than from the Calendar panel. Show the [header toolbar](/features/header-toolbar) and the button is in it, at the start of its top row after the calendar filter, whenever one of the card's calendars [accepts new events](#what-each-integration-allows):

```yaml
type: custom:calendar-card-pro
title: Family
profiles:
  - calendars:
      - calendar.anna
  - calendars:
      - calendar.holidays
toolbar:
  show: true
```

The button is `toolbar → add_event`, on by default once the toolbar is shown; set it to `false` for a toolbar without it. It is a plus icon with Home Assistant's own "Add event" as its tooltip and its name for screen readers, and it opens the [event popover](#the-event-popover) on a new, empty event, ready for a title. On a card with [to-do lists](/features/todos#adding-events-to-dos) it adds a to-do too.

- **Without the toolbar** there is no button. To add events from a card without one, set
  [`day_tap_action: add-event`](#tapping-a-day-to-add-an-event), as before v7.0; a card's
  [to-do lists](/features/todos#the-to-dos-view) add from their own cards and pages.
- **Adding.** Type a title and press **Add**, or Return. Before that you can change anything a saved event lets you change, the times, All day and Repeat included; see [Editing & Deleting Events](#editing-deleting-events). **Add** without a title keeps the popover open and asks for one, so a date or calendar you picked is not lost.
- **Not confirmed yet.** If the connection drops after you press **Add**, Home Assistant might already have saved the event. Close the popover and check the calendar once it reconnects before adding it again.
- **Not adding.** Press **Cancel** or Escape, press Back, or press outside the popover, and nothing is added, whatever you typed.
- **The calendar** is a picker offering this card's calendars that accept new events, and only those; a calendar its [visibility conditions](/features/core-settings#showing-a-calendar-under-conditions) hide is left out while they hide it. It starts on the first of them in `profiles`, `calendar.anna` above, passing over any the [calendar filter](/features/header-toolbar#showing-hiding-calendars) is hiding, so hiding a calendar never opens a new event in it, though it stays in the picker. If the filter hides all of them, the first is chosen anyway. Check more calendars in it to [add the event to each of them](#adding-to-several-calendars). On a card with only one, the popover names it.
- **The time** is on the hour, for an hour: today at the current hour when the days on screen include today, and otherwise 9:00 on the first of them, so a card looking at next week, or paged to it, does not suggest today. A month starts it on the day it opens with, its `start_date`, or today for Tomorrow, Start of Week or no `start_date`, and paged to another month on today where the month its heading names holds it, and otherwise on its 1st, never a day of the month before that its first week shows.

::: tip Pressing the Button Is Not a Tap on the Card
The button does not trigger the card's `tap_action` or `hold_action`, so it can sit on a card that expands or navigates when tapped. Keyboard users keep the card's own `tap_action` too: Tab to the card itself and press Enter, as [beside tappable events](#where-you-can-tap).
:::

::: warning Hidden With the Card
`hide_when_empty` still hides the whole card when there is nothing to show on the days it opens with, button included. Leave it off on a card you rely on for adding events.
:::

::: details More About the Add Button

- The days on screen count whether or not the card draws a row for today: a collapsed compact card that shows only the days before it, or an empty today that `show_empty_days: false` leaves out, still suggests today.
- Where Home Assistant has no words for "Add event" in your language, screen readers hear it in English and the button shows no tooltip.

:::

### Adding to Several Calendars

Check more than one calendar in the new event's **Calendar** picker to add the same event to each of them, as for a parents' evening both parents go to. The picker stays open while you check calendars, and the row then names them all:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.anna
  - calendars:
      - calendar.ben
filter_duplicates: true # The copies show as one event
toolbar:
  show: true
```

- **One tap stays one calendar.** The picker opens with one calendar checked, chosen as [above](#add-event-button), so **Add** writes to that one alone unless you check another. A press on a checked calendar takes it off again; the last one stays checked. To pick another single calendar, check it and then take the first off.
- **One copy per calendar.** Each calendar gets an event of its own, with the same title, times, location, notes and repeat, so each person's own calendar app shows it.
- **Shown once.** With [`filter_duplicates`](/features/filtering#filtering-duplicate-events) on, copies that [match](/features/filtering#filtering-duplicate-events) are drawn as one event that names every calendar, though a timed event keeps a row in each [lane](/features/lanes#shared-events) that holds a copy. Its details name the calendars too, and a press on one opens that calendar's copy, which you change or delete there as that calendar [allows](#what-each-integration-allows). A copy you change so it no longer matches gets a row of its own; one you delete leaves the event to the calendars that still hold it.
- **If a calendar refuses it,** the copies that were added stay, and the popover stays open on the calendars that refused it, saying why. **Add** then tries those alone again. The calendars it was added to stay checked in the picker and can't be picked again, so no calendar gets the event twice.

::: details More About Adding to Several Calendars

- A copy in a [private calendar](/features/core-settings#keeping-a-calendar-private) is drawn as its own Private event, beside the copy everyone can read, since an event the card shows as Private never merges with one it does not.
- If the connection drops while adding, the popover says **Not confirmed yet** and names the calendars that did not answer, as for [one calendar](#add-event-button). They are refreshed with the calendars it was added to and can't be picked again in that popover; check them once it reconnects.
- An event that already exists keeps a picker of one calendar: changing it there [moves the event](#moving-to-another-calendar).

:::

## 🔎 Opening a Day

A tap on a day opens that day large, inside the card: its hours, its all-day events and to-dos, and everything on it, with one press to come back. Every card does this unless you give a tap on a day, or on the card, something else to do. To turn it off:

```yaml
type: custom:calendar-card-pro
view: month
profiles:
  - calendars:
      - calendar.anna
day_tap_action:
  action: none
```

- **What opens a day.** In a wide month, the whole day, its number and its empty part alike. In the other layouts the day's date: in List the date beside the events, in Columns and Grid the day's header, and on a narrow month the selected day's name over its list, or a tap on the day already selected, so a double tap on any day opens it too. An event and a "+N more" keep their own tap.
- **What it shows.** The whole day, as [grid view](/features/grid-view) draws one: events that are over too, and as many hours as the day's events need. What the calendar filter hides stays hidden. Where a profile names a [lane](/features/lanes), or a layout draws lanes, the day is in lanes wherever two have room; the others are a swipe away.
- **Where you are.** The heading names the day. A tap on it picks another date, and ‹ and ›, or a swipe, turn a day at a time. Over lanes that scroll, a swipe on the hours moves the lanes instead.
- **The way back** is a button named for the layout you came from, such as **← Month**. It stands before the mode button and ‹ and ›. On a phone it takes the mode button's place, and on the narrowest ones it stands over the heading. Escape, the browser's or phone's Back and the marked layout in the switcher do the same. The layout comes back on the page of the day you saw last, so from December 31 one day on, **← Month** shows January.

The card keeps its height, and the hours scroll inside it, so nothing around it moves. A card taller than the screen shows the day on one screen. Nothing is remembered: a reload, another layout or a change to the card ends the day. Go to another page with a day open, and Back brings you to that day again, while a link to the page shows the layout.

Every "+N more" opens the [Day Panel](/features/month-view#the-day-panel) instead, a quick look without leaving the layout, which ends in **Open Day**. To have a tap on a day open the panel too, set `day_tap_action` to `day-panel`. The panel also opens in place of the day, and without **Open Day**, on a card whose height leaves no room for one.

::: details More About Opening a Day

- With `day_tap_action: add-event`, or one of Home Assistant's actions, that action runs on the day instead; with `add-event` the date still [opens the day](#where-you-can-tap-a-day).
- A card with a `tap_action` that does something keeps it on its days too; a `hold_action` alone changes nothing. To open days there all the same, write `day_tap_action: open-day` (or `day-panel`); a tap anywhere else on the card still runs `tap_action`.
- On a day, a tap on an hour does nothing by itself; with `add-event` it adds there. The [add button](#add-event-button) starts a new event on the day shown. Where the toolbar has none and a press on the day adds, Tab finds an add button on the opened day, seen only while the keyboard is on it.
- The day opens an hour before now for today, and just before the first timed event for any other day.
- In Grid, the days' dates are one stop for Tab, and ← and → go from one to the next.
- All-day events and to-dos take up to a third of the day's height, more or fewer rows than `allday_band_max_rows` says; a "+N more" counts the rest.
- Lanes follow the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s **Lanes** switch once a viewer used it, else `time_grid → day → lanes` or `time_grid → lanes` where you write one, and otherwise appear where the card names lanes. On a phone, where the way back takes that button's place, the switch is in Grid's own mode menu and holds for an opened day too.
- On a card without a toolbar, the way back stands at the end of the title's line, or over the day's date on a narrow card.
- In the [full-size overlay](#opening-the-card-full-size) the day opens inside the overlay whatever the card's `tap_action` does, a tap on an hour adds an event, and Escape closes the day first. Opened from an open day, the overlay shows that day.
- **Back** closes one thing at a time: an event's details first, then the day, then the page. However many days you turned, it is one step. Forward opens the day again after Back; after **← Month**, and at full size, it does nothing.
- On a dashboard that also shows a web page, as with Home Assistant's webpage card, the browser counts that page's steps with its own. The card never takes one of those back, so after **← Month** one press of Back may do nothing there.
- At full size, Back closes the day first from Home Assistant 2027.1 on. Before that it closes the day and full size together; **← Month** and Escape close the day alone.
- Home Assistant draws the page anew after it lost its connection, as when a phone was asleep, and the card then shows its layout without the day.
- Nothing opens while the card is being edited.

:::

## 📆 Tapping a Day to Add an Event

A tap on a day can add an event on it, so a new event starts on the right day without picking a date. Set `day_tap_action` to `add-event`, and a tap where a day shows no event opens a new event on that day in the [event popover](#the-event-popover).

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_list_tap_add.mp4#t=0.001" width="740" height="769" loop muted playsinline controls preload="auto" aria-label="Two days of a family's list on a tablet: a tap on Thursday's date opens the popover there with a new event on Thursday at 10:00, Plumber is typed as the title, and Add saves it between the trash collection and Grandma time"></video><br>

A tap beside Thursday's date opens a new event that day, and Add saves it.

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.anna
  - calendars:
      - calendar.holidays
day_tap_action:
  action: add-event
```

Without it a tap on a day [opens the day](#opening-a-day). It can also
[run one of Home Assistant's own actions](#running-another-action-from-a-day), such as your
own script, with the day you tapped filled in. With `none`, a tap on a day is a tap on the card and
runs `tap_action`, or nothing where the card has none. The card's other own actions read as `none`. The
visual editor's Day Tap Action dropdown, on the **Taps & Refresh** page, offers Open Day, Open Day
Panel, Add Event, Nothing and Home Assistant's actions. On a card whose Card Tap Action is set it
reads **Same as Card Tap Action, Else Open Day** until you choose, since that tap then runs on a day
too, wherever it does something. Like the add button, adding needs a calendar that
[accepts new events](#what-each-integration-allows), and on a card with
[to-do lists](/features/todos#adding-events-to-dos) a tap on a day can add a to-do too, or a to-do
alone where no calendar takes new events.

### Where You Can Tap a Day

Wherever a day shows no event, in every layout:

- **List view:** beside the day's date, its "No events" line, and the space between its events.
- **Column view:** the day's header, and the empty space under its events.
- **[Grid view](/features/grid-view):** any empty point of the time grid, which adds at that
  quarter hour; the day's header; and the empty part of the all-day band above it, which adds an
  all-day event. In the grid you can also [draw the event](#drawing-an-event-in-grid-view).
- **[Month view](/features/month-view):** the empty part of a wide month's day, and on a narrow
  month, where a tap on a day selects it, the line beside the day's name over its list and the
  "No events" line of a day without any. A press
  between or under the list's rows runs nothing, not even `tap_action`, so a tap that just misses a
  row never opens a new event. The day's name at the top of the
  [Day Panel](/features/month-view#the-day-panel) adds too.
- **[Year view](/features/year-view#looking-closer):** a press on one of its small days opens the day,
  where you add as in Grid view, and Space lists it, with the day's name to add on. The list of dates has a button for each day instead.

**The date itself opens the day.** With `add-event`, a tap on the date, or on a wide month's number,
[opens the day](#opening-a-day) inside the card, and a tap anywhere around it adds an event. It is
the same with [lanes](/features/lanes), and where a grid of several days has room for one. On a day
that is open already, as in Grid's **Day**, the date adds like the rest of its header. With one of
Home Assistant's actions the date runs that action like the rest of the day.

A tap on an event is never the day's: the tap is the event's unless its `event_tap_action` is
`none`, and the card's then. Nor do a grid's `+N` block, which stands for several events, the week numbers,
the separators between days, the grid's time axis, the title or the
[header toolbar](/features/header-toolbar): a tap on the title still runs
`tap_action`, and the toolbar's controls keep their own.

A tap has to stay put. A press that moves is a scroll, or a
[swipe](/features/header-toolbar#paging-through-dates), and runs nothing; a hold on a day runs
`hold_action`, except in a grid's time area and all-day band, where Add Event
[draws a new event](#drawing-an-event-in-grid-view).

### Which Day, Hour & Calendar

The new event starts on the day you tapped: today at the current hour, and any other day at 9:00,
as the add button does. In
grid view a tap in the time grid starts at the quarter hour you tapped instead, rounded down,
whatever `slot_minutes` the grid draws its lines at, and a tap in the all-day band adds an
all-day event on that day. A timed one lasts an hour. That is only a starting point: the popover
lets you change the start, the end and All day before you add it.

The calendar is the one [the add button](#add-event-button) would preselect: the first in
`profiles` that accepts new events and that the calendar filter shows through an entry its visibility conditions leave visible. With
[calendar lanes](/features/lanes#adding-moving-events) on, a tap in a lane preselects that
lane's calendar instead.

### Drawing an Event in Grid View

In [grid view](/features/grid-view), `day_tap_action: add-event` also lets you draw a new event,
as in a calendar app: hold an empty spot, drag to set its start and end, and let go to give it a
title. There is no option of its own.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_draw.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A finger holds an empty spot on Wednesday at 14:15 until a New event block appears, drags its end down to 15:30 and lets go; the popover opens beside the block, Playground is typed as the title and Add saves it"></video><br>

- **On a phone or tablet,** hold an empty spot of the time grid for half a second, until a block
  appears, then drag. The page does not scroll while you do.
- **With a mouse,** press and drag at once.

The block starts as an hour from the quarter hour you pressed. Drag down to move its end, up to
move its start, or sideways to run it across days, in quarter-hour steps. It looks as the event
will once saved, in its calendar's colors. Let go and the popover opens beside it with those
times, ready for a title; the block follows what you change there. Escape throws it away, while
you draw or once the popover is open, and so do Cancel, Back and a press outside the popover.

**All-day events** are drawn the same way in the all-day band, sideways for several days. The
band is there whenever the days shown hold an all-day event. On other days, tap the time grid
and switch on **All day** in the popover instead.

A hold on an empty spot of the grid draws even where the card has a `hold_action`. A hold
anywhere else, on an event included, still runs that action.

::: details More About Drawing

- The block is titled New event, in the calendar the popover will offer, with that calendar's
  colors, accent bar, text and time. It takes the title as you type it, moves when you change
  the times, and takes on the calendar you pick. After a save it stays until the card shows the
  real event a moment later. A tap in the grid, or on a day's date above it, shows what it adds
  the same way, unless its time is outside the [hours the grid
  shows](/features/grid-view#choosing-the-hours-the-card-shows).
- On a touch screen, a second finger on the screen also throws a block away, and so does the
  card turning to other days while you draw.
- A finger held or tapped just beside an event, even a few pixels from its edge, draws or adds
  where it is. Only a finger on an event moves it.
- An all-day block is a banner across its days, beside the all-day events or in a row of its own
  below them. Switching on All day for a tapped event opens the band for one row, which closes
  again if you switch All day off or cancel.
- Nothing is drawn while the card is being edited.

:::

### From the Keyboard

Each day's date in list, column and grid view is a button: Tab to it and press Enter or Space. With
`add-event` it opens the day, as a tap on it does, and [the add button](#add-event-button) then adds
on that day; with another action it is named by its date and runs it. A month is one stop whose arrow
keys move between days. On a wide month Enter does what a tap that opens a day does, the card's own
`tap_action` included, and Space lists the day in the [Day Panel](/features/month-view#the-day-panel),
where the day's name adds. On a narrow month both select the day. [A year](/features/year-view#looking-closer)
is one stop in the same way, where Enter always opens the day.

### Running Another Action From a Day

`day_tap_action` also takes Home Assistant's own actions, such as `perform-action`, `navigate` and
`url`, so a tap on a day can run your own script or open your own popup for that day. Write a
field's name in braces, and the card fills in the day you tapped before Home Assistant runs the
action:

```yaml
day_tap_action:
  action: perform-action
  perform_action: script.add_shift
  data:
    date: '{date}'
```

| Placeholder | What it holds                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `{date}`    | The day you tapped, such as `2026-12-01`                                                                                                        |
| `{start}`   | In grid view's time grid, the quarter hour you tapped, with its offset, such as `2026-12-01T10:00:00+01:00`. Anywhere else the day, as `{date}` |
| `{end}`     | An hour after `{start}` in the time grid. Anywhere else the day after, as calendars store an all-day event's end                                |
| `{all_day}` | `false` for a tap in the time grid, `true` anywhere else                                                                                        |

To open a view of the day you tapped, navigate there with the date in the URL, and give the card
on that view [`start_date: url`](/features/start-date-offset#starting-on-the-day-in-the-page-url):

```yaml
day_tap_action:
  action: navigate
  navigation_path: /family-calendar/day?date={date}
```

It runs from [the same places](#where-you-can-tap-a-day) Add Event does, the keyboard included,
and the times are the ones Add Event would start a new event with there. They can only ever be
dates and times, so they fill anywhere in the action, percent-encoded in `url_path` and
`navigation_path`. A name in braces that is not one of these, such as `{title}`, stays as you wrote
it. YAML reads a value that starts with a brace as something else, so quote it. `more-info` opens
the first calendar on the card, unless the action names an `entity` of its own.

::: details More About Running Another Action

- A hold on a day runs `hold_action`, in grid view too: only Add Event draws a new event.
- It needs no calendar that accepts new events; only adding does.
- The [full-size overlay](#opening-the-card-full-size) runs the same action on its days, unless
  its `overlay:` block sets a `day_tap_action` of its own.
- A `url` action runs only where its address names no scheme, or names `http` or `https`.
- Nothing runs while the card is being edited, and the days are not buttons there.

:::

## 🗒️ Tapping an Event

A tap on an event acts on that event instead of on the whole card: it opens the event in the card's [event popover](#the-event-popover), right beside it, with its times, its location, its full description and, for a repeating event, how it repeats. That is what `event_tap_action` does by default, as `details`, in every layout.

`event_tap_action` also takes Home Assistant's own actions, which can [use the tapped event's fields](#using-the-events-fields-in-an-action), such as a `url` built from its title. Set to `none`, events are not tap targets, and a tap on one is a tap on the card that runs `tap_action`. The card's own actions, `expand`, `refresh`, `add-event`, `reset`, `overlay` and `back`, are about the whole card or the page, so on an event they read as `none` too. In the visual editor, the Event Tap Action dropdown on the **Taps & Refresh** page offers Show Event Details, Nothing and Home Assistant's actions.

::: warning Changed In v6
In v6 a tap on an event opens its details by default, in every layout. Before v6 `event_tap_action` defaulted to `none`: a tap on an event was a tap on the card and ran `tap_action`, [`open_links`](#links-in-events) drew links in event rows, and grid view [dragged events](#dragging-in-grid-view) only where you had set `details`. Nothing picked in the visual editor before v6 was not stored, so those cards open details too. To keep a card as it was, add:

```yaml
event_tap_action:
  action: none
```

In the visual editor, set Event Tap Action to Nothing on the **Taps & Refresh** page.
:::

### Event Details

The popover shows the whole event, whichever part of it you tapped: a multi-day event the card draws across several days opens with its real start and end. Where the event's calendar allows it, you can also change the event right there and delete it; [Editing & Deleting Events](#editing-deleting-events) covers how, and when.

Use **×** to close Details, or **Back** to return to the Day Panel when you opened Details from there. Both discard unsaved changes.

The title, location and description read as they do on the card, with the calendar's [text replacement](/features/filtering#text-replacement) applied, so a title you masked or reworded stays that way, and a [private calendar's](/features/core-settings#keeping-a-calendar-private) read Private. A [birthday age](/features/event-content#birthday-ages-anniversary-counts) the card appends is not part of the title there.

An event [`filter_duplicates`](/features/filtering#filtering-duplicate-events) merged from several calendars names every one of them, each with its own color. Under `merge_locations` the popover lists every copy's location, each as its own calendar shows it, so a private calendar's reads Private. Such an event is [read-only](#when-the-card-leaves-them-out) as a whole: press a calendar it names to open that calendar's own copy, which you can change or delete as that calendar allows.

::: warning What the Popover Reveals
Two things go further than the card itself:

- **The location and the description show**, even where `show_location: false` or `show_description: false` hides them from the rows, set on the card, a layout or the calendar itself, and in grid view, which leaves locations off its blocks. A location shows in full, with any country `remove_location_country` takes off the rows, and the times show whatever `show_time` says.
- **Editing a field shows it as the calendar stores it**, because that is what a save writes. Tap into a masked title and the real one appears.

Where a calendar's events must stay private, set [`private: true`](/features/core-settings#keeping-a-calendar-private) on that calendar: its events read Private in the popover too, and cannot be edited there. To open no popover at all, set `event_tap_action: none`.
:::

::: warning Changed In v6
Before v6, a calendar's `show_location: false` and `show_description: false`, **Never Show** in the visual editor, kept that field out of the popover too. Since v6 they hide it in the event rows only, and the popover still shows it. To keep a calendar's text off the card, use [`private: true`](/features/core-settings#keeping-a-calendar-private). See [Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).
:::

### Where You Can Tap

While events open, every event is a tap target, in every layout: a list row, a column event, a grid block or all-day banner, and a month's line or bar. In list view the whole colored block answers, not only its text.

Two things on the card are not events, so a tap on them is a tap on the card: the "No events" line of an empty day, and a grid `+N` block, which stands for several events. [Raise `max_simultaneous_events`](/features/grid-view#how-many-fit-side-by-side) to tap those one by one.

Keyboard users reach each event with Tab and open it with Enter or Space, and screen readers announce each event as a button, named with [whose it is](/features/people#telling-profiles-apart-without-avatars) and described by its day, so two events with the same title can be told apart.

::: tip A Tap on an Event Is Not a Tap on the Card
Tapping an event opens it and does **not** run the card's `tap_action`, which still runs for a tap anywhere else on the card, such as the title or a day's date, though never for one on a [header toolbar](/features/header-toolbar) control: the space between the toolbar's controls is the card's. With a `day_tap_action` you write yourself, a tap on a day runs that instead, which leaves the title. A hold is the card's: holding an event runs `hold_action`, exactly as holding anywhere else does, unless you [give events a hold of their own](#holding-an-event). In list view events fill most of the card, so if you also use `tap_action: expand`, tap a day's date or the card title to expand it, or set `event_tap_action: none` and [hold an event](#holding-an-event) to open it.
:::

::: details The Card's Own Tap From the Keyboard
While its events are buttons, the card no longer announces itself as one. Its `tap_action` moves to a button of its own instead, the first stop in the card's Tab order: focused, it rings the card, and Enter or Space runs the `tap_action`, so a card whose `tap_action` is `expand` still expands from the keyboard. Screen readers announce it by the action's name where the card has a button for that action (Refresh, Reset, Back, and Add event, which reads Add or Add to-do where it [adds to-dos](/features/todos#adding-events-to-dos)), and by the card's title otherwise, or its first calendar's name where it has no title. For `expand`, they also say whether the card is expanded. The same holds while the [header toolbar](/features/header-toolbar) or a link in an event is shown. A card with nothing inside it to press, such as one showing only "No events", stays a button itself.
:::

::: details The Card's Own Hold From the Keyboard
A card with a `hold_action` has a button for it near the start of its Tab order, seen only while the keyboard is on it: **Open full size** for `overlay`, and so on. It is left out where `tap_action` does the same, or where the toolbar has a button for it.
:::

### Holding an Event

`event_hold_action` does for a hold on an event what `event_tap_action` does for a tap. Set to
`details`, holding an event opens it, so with `event_tap_action: none` a tap on it can keep doing
what a tap does anywhere else on the card. On a list card that expands when tapped, a tap expands
it and a hold on an event shows that event:

```yaml
tap_action:
  action: expand
event_tap_action:
  action: none
event_hold_action:
  action: details
```

It takes the same actions as `event_tap_action`: `details`, or one of Home Assistant's actions
with the [held event's fields](#using-the-events-fields-in-an-action). Left at `none`, the
default, a hold on an event is a hold on the card and runs `hold_action`. With the two together,
an event answers a tap with `event_tap_action` and a hold with `event_hold_action`. The visual
editor's Event Hold Action dropdown offers what its Event Tap Action dropdown does.

An event that has either is a button for keyboard users and screen readers. Enter or Space on it
runs its tap action, or its hold action when its tap action is `none`. Shift+Enter runs what a hold
on the event runs, in the Day Panel too.

In Month's [Day Panel](/features/month-view#the-day-panel), a hold on an event does what it does
on the card: it runs `event_hold_action`, or the card's `hold_action` where that is `none`, above
the panel, which stays, as it does for a tap. One that takes you elsewhere, `navigate`, `url`,
`overlay` or `back`, closes the panel first. Where neither does anything, a hold there is a tap. A finger that moves while it
holds is scrolling the panel, and holds nothing.

### Using the Event's Fields in an Action

Home Assistant's own actions in `event_tap_action` and `event_hold_action`, such as `url`,
`navigate` and `perform-action`, can use the event you pressed. Write a field's name in braces,
and the card fills it in before Home Assistant runs the action:

```yaml
event_tap_action:
  action: url
  url_path: https://www.google.com/search?q={title}
```

| Placeholder     | What it holds                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `{title}`       | The event's title, with the calendar's [text replacement](/features/filtering#text-replacement) applied                             |
| `{start}`       | When it starts: a date and time with its offset, such as `2026-11-03T17:00:00+01:00`, or a date, such as `2026-11-03`, when all-day |
| `{end}`         | When it ends, written the same way. An all-day event ends on the day after its last day, as calendars store it                      |
| `{all_day}`     | `true` for an all-day event, `false` for any other                                                                                  |
| `{location}`    | Its location, with the text replacement applied                                                                                     |
| `{description}` | Its description as plain text, with any markup removed and the text replacement applied                                             |
| `{calendar}`    | The entity ID of its calendar, such as `calendar.anna`                                                                              |

The fields describe the whole event, whichever day of a multi-day event you pressed, and they are
filled even where the card does not show them: a grid that leaves locations out, or a card with
`show_description` off, still fills `{location}` and `{description}`. A
[private calendar's](/features/core-settings#keeping-a-calendar-private) event fills `{title}`,
`{location}` and `{description}` as its popover shows them, with Private. A name in braces that
is not one of these stays as you wrote it.

::: warning An Event's Text Is Not Yours
Whoever writes an event writes its title, location and description, and on a shared calendar, a
subscribed feed or a calendar that accepts invitations, that can be anyone. So `{title}`,
`{location}` and `{description}` only fill places where text cannot change what the action
does: anything under `data` or `service_data`, a confirmation's `text`, and the part of a
`url_path` or `navigation_path` after its `?` or `#`. An action that puts one anywhere else, such
as `perform_action`, a `target`, an `entity`, or the host or path of a URL, does not run at all.
`{start}`, `{end}`, `{all_day}` and `{calendar}` can only ever be dates, `true` or `false`, and
your own calendar's ID, so they fill anywhere.
:::

In `url_path` and `navigation_path` each field is percent-encoded, so a title with spaces, an
ampersand or a slash stays a single search term and cannot add a parameter of its own. Everywhere
else, a field goes in as plain text. A `url` action with a field in it runs only where its address
names no scheme, such as `/events?q={title}`, or names `http` or `https`. YAML reads a value that starts with a
brace as something else, so quote it:

```yaml
event_hold_action:
  action: perform-action
  perform_action: script.announce_event
  data:
    title: '{title}'
    starts: '{start}'
    calendar: '{calendar}'
```

`more-info` opens the calendar of the event you pressed, rather than the card's first, unless the
action names an `entity` of its own. In the visual editor, the URL, path and data fields of the
Event Tap Action and Event Hold Action dropdowns take field names in braces as YAML does.

## ✏️ Editing & Deleting Events

The popover that opens an event is also where you change it, wherever its calendar [allows it](#what-each-integration-allows). There is no Edit button: each part of the event is edited where it is shown, and the change is saved when you press **Save**.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_popover_edit.mp4#t=0.001" width="840" height="812" loop muted playsinline controls preload="auto" aria-label="A tap on Grandpa visits on Saturday opens the popover beside it; a tap on its date line opens All day, the start, the end and Repeat, a tap on the start date opens the date picker, Thursday the 22nd is chosen, and Save moves the event to Thursday at the same time"></video><br>

Tap the date line, tap the start date, choose another day, and save: the event moves there and keeps its time.

- **Title.** Tap it to type. A long title wraps onto more lines as you type, so all of it stays in sight; it is still one line of words, so a line break you paste in becomes a space.
- **Notes.** Tap them to edit them. A tap on a link in them follows the link instead.
- **Date & time.** The date line says **Today**, **Tomorrow** or the day, with its year when that is not this one, then the times. Tap it to open the start and the end, All day and Repeat, and the date range at the foot of what opens, with its arrow pointing up, to fold it again; folding saves nothing. Start, End, and the date a repeat ends on use your Home Assistant profile's date format. Tap a date, or press Enter or Space, to choose it in the card's date picker rather than typing it. Cancel or Escape closes just the picker. You can still type times. Moving the start moves the end with it. Changing the start date of a timed event keeps its length on the local clock, even across a daylight saving change.
- **Calendar.** Tap it to [move the event to another calendar](#moving-to-another-calendar).
- **Location.** Tap it to type.

Repeat offers what Home Assistant's own event editor offers: daily, weekly on the weekdays you pick, monthly on a day of the month or on an nth or last weekday, and yearly, ending never, after a number of occurrences, or on a date. A repeat rule outside that set, which another calendar app may have written, is shown as written and kept unless you pick another.

### Saving & Discarding

The popover saves once, with **Save**, which appears at the bottom right beside **Cancel** once you have changed something. Return in the title saves too. A part you only looked at, or tapped into without changing, writes nothing.

- **Discarding.** Every other way of closing the popover throws every change away: **Cancel**, Escape on a keyboard, Back, a press outside it, and its [Close button](#keyboard-screen-readers) for keyboard users.
- **While saving,** the popover takes no input and stays open, even for Back, and it closes by itself once Home Assistant has saved the change. The card then [shows the change at once](#changes-appear-at-once).
- **A repeating event.** For one occurrence, **Save**, or Return in the title, asks once whether the change covers **Only this event** or **This and all future events**. Neither is chosen for you, and nothing is saved until you choose one and press **Save** again. **Cancel**, Escape or Back goes back to editing. As in Home Assistant's own editor, a change to how the event repeats takes effect only for This and all future events. Moving a repeating event to another day moves its repeat with it, so a weekly event on its own weekday, or a monthly one on its own date or weekday, stays on the day you moved it to.
- **A refused change.** If Home Assistant refuses it, because the title is empty, the times do not make a valid event, such as an end before the start, or the calendar reports an error of its own, the popover stays open and says why. Nothing you changed is lost.

::: warning Changed in v6
Before v6, closing the popover with Back, a press outside it or its Close button saved what you had changed, and added a new event that had a title. Since v6 only **Save**, **Add** or Return in the title writes anything. See [What Else Changes on an Existing Card](/guide/upgrading#what-else-changes-on-an-existing-card).
:::

### Dragging in Grid View

In [grid view](/features/grid-view#moving-events-by-drag) you can also drag a timed event that starts and ends on one day to another time or day, wherever the popover [could change it](#what-each-integration-allows), with a mouse at once or after holding it on a touch screen. An all-day event, or one that runs past midnight, changes in the popover only. `allow_event_edit: false` turns dragging off along with editing.

- **A single event** is saved when you let go. Home Assistant's notification at the foot of the screen then says where it went, such as "Moved to 13:45", with the weekday where it moved to another day, and offers **Undo** for eight seconds, which puts the event back at its old times.
- **A repeating event** opens the popover at its new times instead, to ask which occurrences move, and nothing is written until you choose and press **Save**. A series the calendar returns whole has no occurrences to choose between, so it shows **Save** alone. Cancel, Escape, Back or a press outside it throws the move away. It gets no notification.

### Moving to Another Calendar

Tap the calendar to pick another, and the event moves there when you save, with anything else you changed. The picker offers this card's other calendars that [accept new events](#what-each-integration-allows). The card moves an event by adding it to the new calendar and then deleting it from its own, so moving needs the event's own calendar to allow both changing and deleting it, and both [`allow_event_edit` and `allow_event_delete`](#narrowing-what-the-popover-offers) left on.

A repeating event asks which occurrences you mean. **Only this event** moves that occurrence alone, as a single event. **This and all future events** moves the series from that occurrence on. It is offered only where the series can move whole: not for a series that ends after a number of occurrences, whose count would start again in the new calendar, so set its end to a date first, in the same popover; and not for an occurrence you changed on its own. There, **Only this event** is the one answer left, and pressing it saves the move at once.

Only what the popover shows moves: the title, times, location, description and repeat. Anything else a calendar keeps about an event, such as a tentative status, guests or reminders, stays behind with the copy that is deleted.

::: warning Moving a Series Brings Back What You Changed in It
Home Assistant cannot carry an occurrence you deleted from a series, or one you changed on its own, over to another calendar. Moving the series brings each of them back in the new calendar as a plain occurrence, on its usual day and with the series' title and times. Delete or change them again there.
:::

A failure between adding and deleting leaves the event in both calendars rather than in neither. The popover then says why, and offers nothing more to save.

### Deleting

**Delete** sits at the bottom of the popover that `details` opens, wherever the event's calendar [allows deleting](#what-each-integration-allows) and [`allow_event_delete`](#narrowing-what-the-popover-offers), on by default, is left on; the card also leaves it out [in a few cases](#when-the-card-leaves-them-out). It asks you to confirm, and for a repeating event to choose **Only this event** or **This and all future events** before **Delete** works; **Cancel** keeps the event. Once confirmed, the event is deleted from its calendar, and the card cannot bring it back.

### What Each Integration Allows

Whether a calendar's events can be added, changed or deleted at all is decided by the integration it comes from, not by the card, which offers only what the calendar declares to Home Assistant. For the calendar integrations that ship with Home Assistant:

| Integration                                            | Add | Edit | Delete |
| ------------------------------------------------------ | --- | ---- | ------ |
| Local Calendar                                         | Yes | Yes  | Yes    |
| Google Calendar                                        | Yes | No   | Yes    |
| CalDAV, iCloud included                                | Yes | No   | No     |
| Read-only calendars, such as a subscribed holiday feed | No  | No   | No     |

- **Local Calendar** does all three, repeating events included, which makes it a good calendar to try the popover's editing with.
- **Google Calendar** deletes one occurrence of a repeating event or every occurrence from it onward, but Home Assistant's Google integration cannot change an event. A Google calendar you can only read, or one added to Home Assistant with read-only access, offers nothing.
- **Other integrations**, custom ones included, offer whatever they declare.

**Adding** needs a calendar on the card that accepts new events: its integration allows adding, it is not [failing to load](/features/performance#when-a-calendar-fails-to-load), and its [visibility conditions](/features/core-settings#showing-a-calendar-under-conditions) show it. A calendar the [calendar filter](/features/header-toolbar#showing-hiding-calendars) hides still counts and can be picked. That holds for the [add button](#add-event-button), a [tap on a day](#tapping-a-day-to-add-an-event), [drawing in the grid](#drawing-an-event-in-grid-view) and the [`add-event` action](#adding-an-event-from-a-tap-or-hold) alike.

**Changing** an event needs a calendar that allows changing, and so do [dragging it](#dragging-in-grid-view) and [moving it to another calendar](#moving-to-another-calendar). **Delete** needs one that allows deleting, and so does moving.

::: tip Changing & Deleting CalDAV Events
The custom integration [CalDAV Complete](https://github.com/ivenos/ha_caldav) connects CalDAV calendars with adding, changing and deleting events, repeating ones included, so the card offers all three as it does for a Local Calendar. Its calendars are entities of their own, beside any from the built-in CalDAV integration, so the card needs those under its `profiles`. It is not part of Home Assistant or of this card; how to install and set it up is described in its repository.
:::

::: details When No Calendar Accepts New Events
On a card without a calendar that accepts new events, the add button is not drawn even with the toolbar shown, a tap on a day with `day_tap_action: add-event` opens the day by its date and is a tap on the card beside it, and `add-event` as a tap or hold of the card does nothing and is not offered. Where one of the card's [to-do lists](/features/todos#adding-events-to-dos) can take a to-do, all three add a to-do instead; a toolbar button of your own that runs `add-event` still adds events only. A calendar failing to load is left out of the new event's calendar picker; where it is the card's only one, the button returns once it loads again.
:::

::: details Checking What a Calendar Declares
Find the calendar in **Settings → Tools → States** (**Developer Tools** before Home Assistant 2026.8, in the sidebar before 2026.2) and read its `supported_features` attribute: 1 is adding, 2 deleting and 4 changing, added together, so 7 is all three, 3 adding and deleting, and 1 adding alone. A calendar without the attribute declares none of them. CalDAV Complete declares all three only for a calendar you can write to; a calendar you can only read, or one under its own read-only option, declares none.
:::

### Narrowing What the Popover Offers

`allow_event_edit` and `allow_event_delete` take editing or Delete away on one card, for a dashboard where events should be read but not changed, such as a wall tablet in the hall. With `allow_event_edit: false` every part of the popover is plain text, and with `allow_event_delete: false` it has no Delete. Both are on by default, and neither can offer what the integration does not:

```yaml
allow_event_edit: false
allow_event_delete: false
```

The visual editor shows the two switches only while Event Tap Action or Event Hold Action is Show Event Details, because with Nothing for both there is no popover for them to narrow.

On a card with to-do lists, `allow_edit` and `allow_delete` under `todos` narrow a to-do's details the same way; see [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).

One calendar's events can be hidden in the popover too: [`private: true`](/features/core-settings#keeping-a-calendar-private) on the calendar shows each of its events as Private, in the popover as on the card. The popover still opens, read-only, with no map, no editing and no Delete. `show_location` and `show_description` only tidy the rows, wherever they are set, and the popover still shows what they leave out, since it is where you go to read it.

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        private: true # Private on the card and in the popover, and read-only
```

### When the Card Leaves Them Out

The details still open, but the card makes the event read-only and leaves out Delete where changing it would go wrong, whatever the two options say:

- **A row merged by [`filter_duplicates`](/features/filtering#filtering-duplicate-events).** The event exists in more than one calendar, so editing it as one row is ambiguous, and deleting one copy brings the row straight back from the other. Each calendar's own copy opens from the row's details instead, by a press on the calendar's name, and is changed or deleted there.
- **An event from a calendar that is [failing to load](/features/performance#when-a-calendar-fails-to-load).** The card is drawing it from its cache, which can be up to a day old, and saving an edit would write those old values over the calendar's current ones.
- **An event without an identifier.** Home Assistant finds the event to change by its unique ID, and some calendars do not send one.
- **Editing only, an event its calendar stores without an end.** The popover shows it ending where it starts, and saving a change would write that end into the calendar.
- **An event of a [private calendar](/features/core-settings#keeping-a-calendar-private).** Editing a field would show what the calendar stores, and Delete would act on an event nobody can read.

## 💬 The Event Popover

An event's details and a new event both open in the card's own popover: from an event whose [`event_tap_action` or `event_hold_action`](#tapping-an-event) is `details`, from the [add button](#add-event-button), and from a [tap on a day](#tapping-a-day-to-add-an-event) or an [`add-event` action](#adding-an-event-from-a-tap-or-hold). It shows:

- the title, after the [avatars](/features/people#avatars-before-a-title) its row draws before it, and, under a hairline in the same tile, the event's description as its **Notes**, with its web addresses as [links](#links), beside a bar in the color of the event's calendar;
- the date and the times, or All day, and for a repeating event how it repeats, in words;
- the calendar's name, with its color: its [`name`](/features/core-settings#naming-a-calendar-in-the-card) on the card where it has one, else Home Assistant's, and the same for each calendar it can move to, or for each calendar a [merged duplicate](#event-details) came from;
- the location, with a [map or a pin](#maps-locations).

That is the order a [to-do's details](/features/todos#checking-off-editing) take, the calendar in the place of the list, so the add form keeps its rows in place when it switches between Event and To-do. The title and notes read **Title** and **Notes** in the card's language, as a to-do's do; Home Assistant stores them as the event's summary and description. A new event's empty title reads **Add event**, as a new to-do's reads **Add to-do**.

On a wide screen it opens beside the event you pressed, with its arrow pointing at it, to the right where there is room and to the left otherwise. It opens beside the event's whole row, its colored bar included: in Columns, Grid and Month, and in the Day List and the Day Panel. In List, whose rows run the card's full width, it opens beside the end of the event's text, or beside its whole row under `event_background_opacity`. Where nothing fits beside a row, it opens beside its text, on whichever side of the text has room. In a list that scrolls, it opens beside the part of the row you can see, below any day or weekday headers that stay at the top, and in the middle of the screen where none of the row can be seen. A to-do's details open the same way an event's do in the same place. A tap on a day, or on an empty slot of the grid, opens it right where you tapped, and the add button opens it below the button. On a screen narrower than 600 pixels it rises from the bottom as a sheet.

When it grows while open, as when **Cancel** and **Save** or **Add** appear or the date opens, it stays on screen, moving up only as far as it has to. An on-screen keyboard pushes it up above the keys. On a page you have zoomed into with two fingers, it opens inside the part of the page you see and stays in it as you zoom; as a sheet, it rises to the foot of that part. Where there is too little room for all of it, its content scrolls and the row of buttons stays in sight at its foot.

While it is open, the page behind it does not scroll. It is light or dark as your Home Assistant theme is, and with reduced motion turned on in your system it appears and disappears without moving.

### Words & Language

Nearly every word in the popover is Home Assistant's own, from its calendar translations, so the popover follows the language of your Home Assistant profile rather than the card's `language` option, as the add button's tooltip does. The date fields and a repeat's weekday names follow that language too, and times follow the card's 12- or 24-hour format, `time_24h`.

The exceptions are the card's own words, which follow the card's `language`, as the add form's to-do half does: **Title**, **Notes** and **Add event**, the date line, and a [private calendar's](/features/core-settings#keeping-a-calendar-private) Private, which [`replace_with`](/features/filtering#hiding-what-an-event-is-about) can put a word of your own in place of. The notification after [dragging an event](#dragging-in-grid-view) is the card's own too, and follows its `language`.

The card's `language` reaches only the card's own words. Wherever the card uses Home Assistant's, such as Search, Today and Close, they stay in the language of your Home Assistant profile.

### Minute Steps

`minute_step` sets how far the minutes move in the popover's start and end times, and in a [to-do's](/features/todos#adding-from-a-list) due time. Where the browser's time picker follows it, the picker's minute column offers only the minutes on a step, so picking 18:45 takes a few flicks rather than forty-five.

```yaml
minute_step: 15
```

| Option        | Type   | Default | Description                                                                                                |
| ------------- | ------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `minute_step` | number | `5`     | Minutes per step of the time fields in the event popover and the to-do forms: `1`, `5`, `10`, `15` or `30` |

- Any minute can still be typed. A time off the step, such as an event already at 18:47, keeps its
  field to single minutes until it is back on a step, so it shows and saves as it is. A field keeps
  the step it had while you type in it, and takes the new one once you leave it.
- It does not reach the editor's own time settings, such as a calendar's `starts_after`.
- On a computer, the time pickers of Firefox, and of Chrome and Edge from version 156, follow it.
  In Chrome and Edge the arrow keys move the minutes by a step too, in older versions as well, so
  a kiosk browser built on an older Chrome steps by it only with the arrow keys.
- The time wheels on an iPhone or an iPad, and the pickers on Android, always show every minute,
  in the browser and in the Home Assistant app alike. So does Safari on a Mac, which has no picker,
  only the typed field.
- `1` offers every minute, as the card did before 7.0. Anything other than the five values above
  reads as `5`.

### Maps & Locations

When an event you open has a location the card can place, the popover draws a small OpenStreetMap map under it, with a marker on the spot. The map has no option. A location the card cannot place gets a small pin beside it instead. Pressing the map or the pin opens a Google Maps search for the location. A [merged duplicate's](#event-details) location that lists several places gets neither.

The card places two kinds of location:

- **A zone.** When the location names one of your Home Assistant zones, the map shows the whole zone, zoomed so that its circle spans the map's width. Nothing leaves your home to find it. A zone matches by its name, or by the name in its entity ID with underscores read as spaces, ignoring case and spacing: `Swim Club` finds a zone named Swim Club, or one whose entity ID is `zone.swim_club`.
- **A town or a city.** A short place name, such as `Rosenheim`, `Paris` or `Springfield, Illinois`, is looked up in [Open-Meteo](https://open-meteo.com)'s free geocoding service, which needs no account or key. A street address, a house number, a postal code, an email address or a web address is never sent, and gets the pin. So does a place the lookup does not find, or a lookup that fails.

The map needs Home Assistant 2026.10 or later; on an older version the popover shows the pin.

::: info What Leaves Your Home
Your browser sends a town or city name straight to Open-Meteo, which sees your public IP address with it; Open-Meteo states that it deletes those addresses after 90 days. The lookup runs only when you open an event in the popover, and never for an event of a [private calendar](/features/core-settings#keeping-a-calendar-private); event rows, the card editor and typing a location never send anything. The map tiles come through Home Assistant, so your browser asks no map server for them.
:::

::: details How Long a Lookup Is Kept
Each name is kept in your browser's local storage once looked up: a place found for 30 days, a name that found nothing for 7, and one whose lookup failed for an hour. Within that time, opening the same event again sends nothing. The browser keeps the 300 names looked up most recently, and one that keeps no local storage asks again each time.
:::

::: details Which Places Are Found

- A zone's radius in Home Assistant sets the zoom: a zone drawn around a city shows the city, and
  one drawn around a house shows its street.
- Only a name of two to 60 characters, with at most four words and one comma for its country or
  region, is looked up; anything with a digit, `@`, `/` or `:` in it is never sent. Only a town
  or a city of exactly that name counts, accents aside, never a district, a park or a mountain.
- Near home, meaning in your home's country, within 100 km of it, or in the country or region
  named after the comma, a town needs 5,000 people; anywhere else a city needs a million, or
  100,000 for a capital. Your home's country and position are the ones set in Home Assistant.
  Ordinary words that name some tiny place, such as `School`, `Park` and `Beach`, therefore find
  nothing, and a smaller town far away needs its country: `Salzburg, Austria`.
- Where several places pass, one within 100 km of home comes first, else the one Open-Meteo ranks
  first, usually the largest: `Paris` is the French capital unless you live near Paris, Texas.
- Names are asked for in your Home Assistant language, then in your home country's, then in
  English. A home in Germany finds `Köln`, `Cologne` and `München` alike; one in the United States
  or France finds `Cologne`, not `Köln`.

:::

### Links

Web addresses in the description are links, and so are those in a location you cannot edit; each opens in a new tab. A link a calendar wrote into a description as HTML keeps its words. Only `http` and `https` addresses become links, and anything else stays text. A press on a link follows it, and does not start editing.

### Keyboard & Screen Readers

The popover is a modal dialog, named by the event's title. It opens with focus on that title, so no field starts editing until you choose one. A new event added with a mouse or the keyboard opens in its title field instead, ready for you to type; one added by touch or pen does not, so a phone raises no keyboard until you tap the title. Letters you type in the popover stay in it rather than reaching Home Assistant's keyboard shortcuts. Tab moves through its fields, links and buttons. The notes stay readable text with working links, and an Edit button, shown once Tab reaches it, starts editing them. A question, such as which occurrences you mean, takes focus onto its choices, also where the popover opens on one, as after you drop an occurrence of a series in Grid, and Escape there goes back to editing, or after a drop throws the move away and closes the popover; anywhere else Escape throws the changes away and closes the popover. Pressing outside also discards changes and closes it. In the new event form, the Close button appears once Tab reaches it. Once the popover closes, Home Assistant gives focus back to where it was.

### Changes Appear at Once

After a save or a delete the card fetches its events again straight away, and every other Calendar Card Pro card on the same page that shows the changed calendar refreshes too, rather than waiting for its next `refresh_interval`. A card showing only other calendars, such as a holiday feed, stays as it is. Cards that are not on the page load the changed calendar again when they next appear (see [Performance & Caching](/features/performance#loading-refreshing)).

## 🔗 Links in Events

A web address in an event's location or description, such as a video call or a booking page, can
be a link you tap. Set `open_links` to `true`, and every `http` or `https` address in a row
becomes one, opening in a new tab:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.anna
show_description: true
event_tap_action:
  action: none
open_links: true
```

- **Only where an event does nothing of its own.** Links are drawn while `event_tap_action` and
  `event_hold_action` are both `none`, or one of the card's own actions, which on an event are
  nothing too. `event_hold_action` is `none` by default and `event_tap_action` is `details`, so a
  card with links sets `event_tap_action: none`. With either set to `details`, the links are in
  the [popover](#links) instead. In the visual editor, Open Links in Events sits under Event Hold
  Action, shown while both event actions are Nothing.
- **In list and column view, and in Month's day list.** A month's [day list](/features/month-view#the-day-list)
  and its panel of one day link the addresses in locations; they draw no descriptions. Grid blocks
  draw no links; a grid card draws them only when it falls back to a list. See
  [Options That Do Nothing in Grid View](/features/grid-view#options-that-do-nothing-in-grid-view).
- **Apart from the card's actions.** A tap on a link follows it rather than running the card's
  `tap_action`, and a hold on it is the browser's, never `hold_action`, so a card that expands
  when tapped still expands from anywhere but its links.
- **Web addresses only.** Anything else stays text, and so does a location that is not a web
  address. A link a calendar wrote into a description as HTML, as Google Calendar does, keeps its
  words; where the calendar's [text replacement](/features/filtering#text-replacement) or a
  [birthday marker](/features/event-content#birthday-ages-anniversary-counts) rewrote the
  description, only the addresses written out in it are links.

::: details Links From the Keyboard & Swipes
Keyboard users reach each link with Tab and follow it with Enter; a link that `location_max_lines`
or `description_max_lines` cut off shows its whole field while it has focus. A swipe can still
start on a link to [page through dates](/features/header-toolbar#paging-through-dates).
:::

## 👆 Custom Tap & Hold Actions

`tap_action` and `hold_action` run an action when the card is tapped or held: any standard Home Assistant action, such as going to another view or opening a web page, or one of the card's own.

```yaml
# Navigate to another view on tap
tap_action:
  action: navigate
  navigation_path: /lovelace/calendar

# Open a URL on long press
hold_action:
  action: url
  url_path: https://calendar.google.com
```

### Available Actions

Calendar Card Pro handles six actions itself — `expand`, `refresh`, `add-event`, `reset`, `overlay` and `back` — and forwards **everything else to Home Assistant's own action handler**. That means any action Home Assistant supports works here, including ones added after this page was written.

The commonly used ones:

| Action Type                       | Description                                                                  | Additional Parameters                                                                |
| --------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `expand`                          | Toggle between compact and full calendar view                                | None                                                                                 |
| `refresh`                         | Load the events again now                                                    | None                                                                                 |
| `add-event`                       | Add an event on the day you pressed                                          | None                                                                                 |
| `reset`                           | Undo this device's choices, as the reset button does                         | None                                                                                 |
| `overlay`                         | Open the card full size over the dashboard, on the day pressed               | None; the card's `overlay` option sets how it opens                                  |
| `back`                            | Go back to the page before this one, as Home Assistant's own back arrow does | `navigation_path` (optional, YAML only): where to go when no page is behind this one |
| `more-info`                       | Open the Home Assistant entity dialog                                        | `entity` (optional): which entity; see below                                         |
| `navigate`                        | Go to another Lovelace view                                                  | `navigation_path: /lovelace/view`                                                    |
| `url`                             | Open external URL or internal page                                           | `url_path: https://example.com`                                                      |
| `perform-action` / `call-service` | Call any Home Assistant action (service)                                     | `perform_action: domain.service`, `data`, `target`                                   |
| `toggle`                          | Toggle the target entity                                                     | None                                                                                 |
| `assist`                          | Open the Assist dialog                                                       | None                                                                                 |
| `fire-dom-event`                  | Fire a DOM event (used by browser_mod and others)                            | Any additional keys are passed through                                               |
| `none`                            | Disable the action                                                           | None                                                                                 |

::: tip Both Action Names Work
Home Assistant renamed `call-service` to `perform-action` in 2024.8. Both names still work; `perform-action` is preferred for new configurations. The same goes for its keys: the older `service` and `service_data` still work in place of `perform_action` and `data`.
:::

::: info Tap & Hold Act on the Whole Card
`tap_action` and `hold_action` belong to the card, not to the event under your finger. So `more-info` opens the dialog of the **first** calendar in `profiles` that its [visibility conditions](/features/core-settings#showing-a-calendar-under-conditions) show, whichever event you tapped. Name the entity on the action to open a different one:

```yaml
tap_action:
  action: more-info
  entity: calendar.family
```

To act on the event you tapped instead, use [`event_tap_action`](#tapping-an-event): its `more-info` opens the calendar of that event, and its other actions can [use the event's title and times](#using-the-events-fields-in-an-action).
:::

::: tip The Editor Lists These; YAML Accepts More
The visual editor's Card Tap Action and Card Hold Action dropdowns, on **Taps & Refresh**, offer `expand`, `refresh`, `add-event`, `reset`, `overlay` and `back` alongside Home Assistant's standard actions, and its Event Tap Action and Event Hold Action dropdowns offer `details` instead. An action Home Assistant adds in a future release may not appear there straight away; it still works if you write it in YAML, exactly as `fire-dom-event` always has.
:::

Because these are forwarded, the parameters are Home Assistant's own — see the [Home Assistant actions documentation](https://www.home-assistant.io/dashboards/actions/) for the full list.

::: details Ripple, Wash & Haptics

- A tap or hold on the card shows Home Assistant's own ripple, in the card's `accent_color`, or your theme's primary color where that is `home-assistant`.
- A tap on an event, or on a day that adds one, shows a wash over what you pressed instead, and the ripple stays still for the whole press, including the moment the popover opens.
- Everything washes under the pointer and a press in its own color: an event in its calendar's, a to-do in its list's, and a day, a "+N more" or a toolbar control in the card's accent. A narrow month's day draws a faint gray tile in the shape of today's tile instead, at once. The color is mixed a little toward the theme's text color, so a very light or very dark calendar still shows, and is a step stronger on an event with a background tint under `event_background_opacity` and on a dark theme. A press on a wide Month's day, a Grid hour or a lane's part of a day washes under the to-dos on it, so it stays as faint as it always was, and their circles still stand out.
- A day's wash fills the space the card's lines give the day, behind its date, and moves nothing: with lanes in List and Columns, from the line before the day to the line after it and from rule to rule; in Grid, from line to line, standing on the line under the dates; elsewhere, a tile with the events' rounded corners that keeps clear of them.
- A wash comes and goes in 15 ms, the time Home Assistant's own hover takes, so it stays on whatever is under the pointer however fast it moves, and at once where the device asks for reduced motion. In forced colors, such as Windows' high contrast, where no wash is drawn, the pointer draws a dashed outline and a press a double one.
- Haptic feedback comes from Home Assistant, which adds it for some of the actions it runs, such as `toggle` and `perform-action`, on devices that support it; `expand`, `refresh`, `reset`, `back` and `details` have none.
- `hover_highlight: false` and `press_animation: false` turn the washes and the ripple off; see [Hover & Press Feedback](#hover-press-feedback).

:::

### Refreshing From a Tap or Hold

`refresh` loads the card's events again now, as the toolbar's
[refresh button](/features/header-toolbar#refreshing-the-events) does, rather than at the next
`refresh_interval`. On a wall tablet a hold is a good place for it, out of the way of everyday
taps:

```yaml
hold_action:
  action: refresh
```

It asks Home Assistant for every calendar on the card, even when the events it holds are recent.
The small spinner in the card's corner turns, then gives way to a green check for a moment, or a
red alert where a calendar could not be loaded; on a card that has the refresh button, the button
shows it instead. A second tap or hold does nothing until that is over.

### Adding an Event From a Tap or Hold

`add-event` opens a new event in the [event popover](#the-event-popover), as the
[add button](#add-event-button) does, and starts it on the day you pressed. On a wall tablet, a
hold is a good place for it:

```yaml
hold_action:
  action: add-event
```

A hold on an event starts it on the event's day, and one anywhere without a day, such as the
title, on the date the add button uses. Otherwise the day, the hour and the calendar follow
[the rules for tapping a day](#which-day-hour-calendar), the grid's quarter hour and all-day band
included. It needs a calendar that [accepts new events](#what-each-integration-allows), or a
[to-do list](/features/todos#adding-events-to-dos), where it can add a to-do too, or a to-do alone.

To add with a tap on a day while a tap elsewhere on the card does something else, use
[`day_tap_action`](#tapping-a-day-to-add-an-event) instead.

### Resetting From a Tap or Hold

`reset` does what the toolbar's [reset button](/features/header-toolbar#resetting-the-card)
does: it brings back the days the card opens with, its configured `view` and every calendar,
collapses a compact card, and forgets the layout and calendars this device chose. It works with
or without the button, so a card shared on a wall tablet can keep its toolbar short and still be
put back with a hold:

```yaml
hold_action:
  action: reset
```

Where the card already shows how it is set up, it does nothing. It is an action only on a card
with something it could undo: a toolbar with the date navigation, the layout switcher or the
calendar filter, or an `expand` action. On any other card, the card offers no tap or hold for it.
On a card that has the reset button, the button shows its check after a reset, as after a press.

### Opening the Card Full Size

`overlay` opens the card full size over the dashboard: in Grid on a week with the toolbar, so a
small list on a wall tablet opens onto seven days, and Month is one press away on the layout
switcher.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_overlay.png" alt="A wall tablet whose two-day Family list has opened full size over the dimmed dashboard: Grid on a week from Wednesday, October 21 to Tuesday, October 27, each event in its calendar's color with the family's faces, the layout switcher with Grid selected, and a red Close button at the end of the top row"><br>

```yaml
tap_action:
  action: overlay
```

| Option                   | Type   | Default | Description                                                                         |
| ------------------------ | ------ | ------- | ----------------------------------------------------------------------------------- |
| `overlay`                | object | -       | Options for the card the overlay shows, over the card's own, its size aside         |
| `overlay → view`         | string | `grid`  | The layout it opens in: `list`, `column`, `grid` or `month`; `view` for the overlay |
| `overlay → days_to_show` | number | `7`     | The days it shows in List, Columns and Grid, whatever the card shows                |
| `overlay → size`         | string | `panel` | `panel` over the dimmed dashboard, or `screen` for the whole screen, edge to edge   |

- **It opens on the day you pressed,** where the press was on a day, and otherwise where the card
  is. Paged a month ahead, it opens a month ahead, as the layout switcher keeps your place, and on
  the full month in Month. A list or grid you scrolled inside the card shows what was at its top
  first, and is where you left it when you close full size. Calendars hidden with the
  [calendar filter](/features/header-toolbar#showing-hiding-calendars) stay hidden in it. With
  fewer than seven days and a `start_date` relative to the week, such as `start_of_week`, it opens
  on that week's days instead of starting on the one you pressed.
- **It shows a week** in List, Columns and Grid: seven days, whatever the card shows. Where
  Columns or Grid has no room for seven, as on a phone, it draws as many as fit and the arrows
  page by those, as on [a narrow Grid card](/features/grid-view#fitting-narrow-cards). Month
  draws its weeks. Set `days_to_show` under `overlay` for another count, or under
  `overlay → time_grid` for Grid alone.
- **It is the same card.** Its calendars, title, colors and every other option come along; its
  height, its day count and its [compact limits](/features/list-view#compact-mode-event-limits)
  do not, since it fills the overlay. Nor does an [`event_tap_action`](#tapping-an-event) or a
  [`day_tap_action`](#tapping-a-day-to-add-an-event) that leaves the tap to the card's own tap,
  such as `none` on a card whose every tap opens it full size: there a tap on an event opens it,
  and a tap on a day opens the day. Set any option for it under `overlay`, `none` included, which it
  takes over the card's own:

  ```yaml
  overlay:
    view: month
    toolbar:
      search: false
  ```

- **Close it** with the red Close button at the end of its toolbar, Back, Escape, or a tap
  outside it where the dashboard shows around it. It keeps Close however its toolbar is set.
  Escape closes one thing at a time: a menu or an event's details, then an opened day, then full size.
- **Inside, it works as the card does.** Events open, the Day Panel, search and adding an event
  all work, each closing before the overlay does on Back. `back` closes the overlay, and
  `overlay` does nothing there.
- **A tap on a day [opens the day](#opening-a-day) there too,** inside the overlay, and a tap on one
  of Grid's hours or on its all-day row adds an event, as does
  [drawing one across the hours](#drawing-an-event-in-grid-view). The card's own `tap_action` is for
  the small card: a tap on a day never runs it here. Where the card's own `day_tap_action` adds an
  event, opens the Day Panel or runs one of
  [Home Assistant's actions](#running-another-action-from-a-day), it does so there as well.
- **To change that,** set either under `overlay`. A `tap_action` there runs on a day in place of
  opening it, and the hours still add. `day_tap_action: add-event` adds by a tap on a day's empty
  space, as before v8. With `day_tap_action: none`, a tap on a day and on an hour is a tap on the
  card, which runs `tap_action`, the card's own included; for neither to do anything, set both to
  `none`.
- **A narrow month reads on.** Where the full-size card draws Month's
  [narrow form](/features/month-view#the-narrow-month), as on a phone, the list under it goes on day
  after day, the month follows it, and a button folds the month to one week. See
  [Reading On Under the Month](/features/month-view#reading-on-under-the-month), also for one day at a
  time.
- **It is solid under any theme.** Where a theme makes its cards see-through, full size stands on
  the theme's page color, so the dashboard behind it does not show through.
- **It remembers its own layout.** Each device opens it again in the layout last picked there, drawn
  the way it was left, with its number of days and its lanes, also after a reload. A day you press
  opens it as `overlay` sets it up instead. Its own
  [reset button](/features/header-toolbar#resetting-the-card), or the card's, clears that.
- **Nothing else chosen in it is kept.** A calendar hidden there, or the sidebar opened, lasts until
  it closes, which its filter menu says. The card it opened from stays as it was.
- **Its size** is the whole screen on a phone, below 600 pixels wide or 500 tall, and otherwise
  92% of the screen, up to 1600 pixels wide, and never under 720 pixels where the screen is that
  wide, so a card that showed the To-dos sidebar keeps it, and no narrower than the card it opened from
  when that showed the sidebar docked. On a phone it keeps clear of the home indicator at
  the bottom of the screen, and a month's list scrolls under it. `size: screen` under `overlay`
  draws it as on a phone on every screen: the whole screen, edge to edge, over Home Assistant's
  sidebar and header, with no corners or margin. The browser's own bars stay, and Close, Back and
  Escape close it as before.

The toolbar's own [Open Full Size button](/features/header-toolbar#opening-the-card-full-size)
opens it too, as can a [button of your own](/features/header-toolbar#your-own-buttons). The
Example Story [Small Card, Big Picture](/guide/small-card-big-picture) is a card built around both.
The visual editor offers it as Open Full Size, and what it opens with on the
[**Full-Size Settings**](/features/editor#full-size-settings) page of its overview: the layout, its
modes, the days and the toolbar with each of its controls, and whatever else `overlay` holds, each line with
Remove. While the card is being edited, it opens
nothing.

::: details If the Overlay Looks Different From the Card
The overlay is drawn over the whole of Home Assistant, as the event popover is, so a theme set on
one dashboard view rather than for all of Home Assistant does not reach it.
:::

### Going Back From a Tap or Hold

`back` goes back to the page you came from, as the arrow in Home Assistant's own header does. On
a view opened from another dashboard, a tap returns there:

```yaml
tap_action:
  action: back
```

It goes back only to a page Home Assistant itself opened this one from. Where there is none, as
in a new tab, a bookmark, the first page a wall tablet shows, or the Home Assistant app opened
straight on this view, it shows the first view of this dashboard instead, in place of the page
you are on. Give it a `navigation_path` to go somewhere else then:

```yaml
hold_action:
  action: back
  navigation_path: /lovelace/home
```

`back` never leaves Home Assistant and never goes back to its login page. The visual editor
offers it as Go Back; `navigation_path` is YAML only. A
[button of your own](/features/header-toolbar#your-own-buttons) in the toolbar can run it too.

::: details If Back Always Shows This Dashboard
The card tells a page Home Assistant opened from a new tab or a bookmark by a mark Home Assistant
sets, which is not a documented interface, so a future release could change it. If it does,
`back` always shows this dashboard rather than going back, and still never leaves Home Assistant.
:::

## 🖱️ Hover & Press Feedback

The card answers the pointer the way Home Assistant's own cards do, such as the tile card: an event, a to-do, a day or a button is shaded while the mouse is over it, and shaded more while it is pressed. `hover_highlight` and `press_animation` turn either off on every device, for a dashboard where that feedback looks out of place beside other cards, or for a touch screen that reports a mouse.

```yaml
hover_highlight: false
press_animation: false
```

| Option            | Type    | Default | Description                                                                                         |
| ----------------- | ------- | ------- | --------------------------------------------------------------------------------------------------- |
| `hover_highlight` | boolean | `true`  | Shade what is under the mouse                                                                       |
| `press_animation` | boolean | `true`  | Shade what is pressed, a checkbox giving way under it, and the ripple on a card with a `tap_action` |

- The card already holds back on some devices without either option. A phone or a tablet never shows the hover highlight, since the card draws it only for a pointer that can hover, and where the device asks for reduced motion, a wash appears at once rather than fading in and a checkbox's circle no longer grows. The two options go further: set to `false`, each turns its feedback off on every device, a computer with a mouse included.
- Each works on its own: with `hover_highlight: false` alone, a press still shades what it lands on.
- A tap still does everything it did: it opens events, adds them and checks off to-dos. Only the shading goes.
- The keyboard's focus ring always shows, since it is how the keyboard is followed rather than feedback to the pointer.
- Both apply to the whole card, in every layout, and to what it opens: an event's or a to-do's details, a day's panel and search. In the visual editor they are on **Taps & Refresh**.
- Some touch screens, such as touch laptops and some wall panels, report a pointer that can hover, so the card draws the highlight there, and a tap can leave its shading behind until the next one; `hover_highlight: false` stops that.

::: details What Stays

- A To-dos row's (i) still appears under the mouse, since it is how a mouse opens a to-do's details, and so does the events area's scrollbar in Firefox.
- A hold still shows its circle once the hold has taken, so you know you can let go; with `press_animation: false` it appears at full size and goes at once, rather than growing and fading.
- Motion that is not an answer to a press stays: the To-dos view sliding in, a panel opening, a checked-off to-do leaving its list, and a dragged row or the sidebar's edge while a finger holds it. The device's reduced-motion setting stills those.

:::

## 🔄 Expandable Calendar Card

A list card can open short and show more when tapped. With a
[`compact_events_to_show`](/features/list-view#compact-mode-event-limits) limit, the card
shows that many events, and `tap_action: expand` lets users toggle between them and the full set:

```yaml
list:
  # Limit events in compact mode
  compact_events_to_show: 5

# Enable expand/collapse with tap
tap_action:
  action: expand
# Expand on a tap on an event too, instead of opening it
event_tap_action:
  action: none
```

Nothing on the card marks that events were held back, so a compact card looks the same as one with nothing more to show. Without `event_tap_action: none`, a tap on an event opens it and the card expands from its title, a day's date and the space between events; [`event_hold_action: details`](#holding-an-event) still opens an event on a hold.

A compact card can also keep a height of its own, `compact_card_height`, and grow to the card's own height once expanded, with or without an event limit; see [Compact & Expanded Heights](/features/list-view#compact-expanded-heights).

::: warning List View Only
The whole compact family is inert while the card is rendering as column or grid —
`compact_events_to_show`, its per-calendar form, `compact_days_to_show`,
`compact_events_complete_days`, the two compact heights, and the `expand` action that drives
them. Wherever nothing can fold, in any layout but List or in a List without compact limits or
a compact height of its own, `expand` counts as no
action: no pointer cursor, ripple, hold circle or Tab stop, as with `add-event`, `reset`,
`overlay` and `back` where they cannot run. A column or grid card that falls back to a list on a narrow screen
still expands.

Column density is controlled by [showing fewer columns on narrow cards](/features/column-view#showing-fewer-columns-on-narrow-cards), which trades columns for fit without dropping events. Grid density is controlled by [`time_grid` day-width options](/features/grid-view#fitting-narrow-cards) the same way — including the default `min_days_fallback: list`, which does switch a too-narrow grid card to the list layout, where compact caps and `expand` apply again.
:::

With both card-wide and per-calendar limits:

- In compact mode, both are enforced.
- In expanded mode, **every** compact limit is removed — the card-wide caps **and** each calendar's own `compact_events_to_show`. What remains is the ordinary `days_to_show` window.
- The expand/collapse state persists until manually toggled, the page is reloaded, or the toolbar's [reset button](/features/header-toolbar#resetting-the-card) is pressed.

```yaml
profiles:
  - calendars:
      - calendar.family # No limit for family calendar
  - calendars:
      - entity: calendar.work
        compact_events_to_show: 2
        # At most 2 work events while compact
  - calendars:
      - entity: calendar.holidays
        compact_events_to_show: 1
        # At most 1 holiday event while compact
list:
  compact_events_to_show: 4
  # Show at most 4 events total in compact mode

tap_action:
  action: expand
```

In compact mode, you'll see at most 4 events total, with work showing at most 2 and holidays showing at most 1.
In expanded mode after tapping, those caps are all gone: every family, work and holiday event inside `days_to_show` is visible.

Tap, hold, day and event actions, `allow_event_edit`, `allow_event_delete`, `minute_step`, `open_links`, `hover_highlight` and `press_animation` are listed under [Actions in the configuration reference](/reference/configuration#actions), and the add button under [Header](/reference/configuration#header).
