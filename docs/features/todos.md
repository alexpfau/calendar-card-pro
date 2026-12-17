# To-dos

Calendar Card Pro shows Home Assistant's to-do lists beside the calendars. Name the lists under
`todo_lists`, and a card can hold both: what is planned and what needs doing.

## ☑️ Adding To-do Lists

`todo_lists` names the lists, in the order the card shows them: a `todo.*` entity ID, or an
entry with options of its own, such as a name or a color.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_todos.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="A family wall card with a lane for each person: a to-do is checked off in the sidebar and shows as done on its day, a new one is added on Thursday, Anna's to-do is dragged into Home's lane, and the card switches to Grid and then to the To-dos view"></video><br>

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - entity: todo.groceries
    name: Groceries
    show_in_calendar: false
```

- An entry that names no `todo.*` entity is left out, with a warning in the browser's console. A
  list named twice is read from its first entry.
- A `todo.*` entity under `entities` is not read there, since a to-do list is not a calendar. The
  visual editor says so and offers **Move to To-do Lists**.
- A `todo_lists` that is not a list, such as one entry written without its leading `-`, reads as
  no list at all, and the visual editor says so.
- A card with a list never hides itself with
  [`hide_when_empty`](/features/event-content#hiding-the-card-when-empty), since its lists are
  always something to show. The visual editor holds that switch back on such a card.
- `show_in_calendar: false` keeps a list's dated to-dos off [calendar days](#on-calendar-days),
  for a list such as groceries that has no dates worth showing there.
- `hide_when_empty: true` takes a list off the card while it has no open to-dos, and **+** still
  adds to it. See [Hiding an Empty List](#hiding-an-empty-list).
- A list without `color` takes one from the card's own palette, chosen to stand apart from the
  calendars' colors and from the other lists' colors.
- A list's circles stay at least 3:1 against what they are drawn on in Home Assistant's default
  light and dark themes, as a control's outline should, at rest and under any wash in another
  color. So they draw its color mixed a little toward the text color: darker on a light theme,
  lighter on a dark one. While you point at or press a circle, it and its row light up in the
  list's own color, and there it keeps at least 2:1: holding 3:1 would take a tint too faint to
  show the list's color. A color you set stays as written on the list's dot, name and lane.
- A list's dot has a thin rim of its color mixed toward the text color, so a white dot shows on a
  light theme and a black or navy one on a dark theme. A list in white, black or a gray is named in
  a shade closer to the text color, so its name stays readable on a card of its own lightness.
- A list can carry a [label](#showing-whose-list-it-is), such as a person's picture, in place of
  its dot, or [take its calendar's](#linking-a-list-to-a-calendar).
- A to-do's time is written as the card writes an event's, wherever it shows: in the clock
  `time_24h` sets, with two-digit hours where the layout on screen has
  [`time_two_digit_hours`](/features/event-content#time-location-information) on. A to-do at 8:00
  reads **8:00** on its day, in the sidebar, in the To-dos view and in its details alike.
- In the [visual editor](/features/editor#to-do-lists), **Add** writes these entries, and each list's page sets its name, color, label, calendar days and lane.

::: details Home Assistant Versions
To-do lists show from Home Assistant 2023.12 and can be changed from 2024.1. Before 2023.12 a list
says **Needs Home Assistant 2023.12 or later** in place of its to-dos; from 2023.12 until 2024.1 the lists show
read only, and the sidebar and the To-dos view say once that changing them needs 2024.1. Where the
card cannot read Home Assistant's version, it shows the lists read only.
:::

::: details When To-do Lists Do Not Load
If the card's to-do module fails to load or has not arrived after 10 seconds, the card shows
**Couldn't load: To-do lists**. If the module arrives later, the lists replace the notice.
:::

### Showing Whose List It Is

`label` gives a list the mark a calendar's label gives its events, so Anna's chores carry the same
picture as Anna's events. It takes the list's dot's place wherever the list is named, and leads each
of its to-dos' titles wherever they sit among events or other lists' to-dos.

```yaml
type: custom:calendar-card-pro
entities:
  - entity: calendar.anna
    label: person.anna
todo_lists:
  - entity: todo.anna_chores
    label: person.anna
  - entity: todo.household
    label: home-assistant
```

| Option                          | Type           | Default              | Description                                                                                                       |
| ------------------------------- | -------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `todo_lists → label`            | string or list | -                    | What stands for the list, read as a calendar's [`label`](/features/core-settings#choosing-how-a-label-is-read) is |
| `todo_lists → label_type`       | string         | derived from `label` | Forces how `label` is read: `none`, `text`, `icon` or `image`                                                     |
| `todo_lists → label_icon_color` | string         | -                    | The color of an icon label                                                                                        |

- `label` takes what a calendar's does: text or an emoji, an icon such as `mdi:broom`, a picture's
  address, a person such as `person.anna`, or a list of those, each drawn in turn.
- `home-assistant` follows the icon Home Assistant holds for the list itself. A list with no icon
  there keeps its dot.
- The label stands in the dot's place in the [sidebar](#the-sidebar)'s headers, on the
  [To-dos view](#the-to-dos-view)'s cards, in its rail, over a list's own page and over
  Completed's groups. A to-do's details and the add form name the list by its dot, as they name a
  calendar.
- It leads a to-do's title on [calendar days](#on-calendar-days) in every layout. In the rows of
  the sidebar's Today and the To-dos view's Today and Scheduled, where several lists meet, it leads
  the line under the title, beside the list's name, so every title starts in one column. A list's
  own rows under its header carry none.
- A picture is drawn at the text's height beside a title, and round in a header.
- A list that [belongs to](/features/people#lists-that-belong-to-someone) a person, or to a shared
  space with a look, draws in their mark and color instead, and keeps its own `label` for when it
  leaves. On a card that [assigns to-dos](#assignees-priority), the rows where several lists meet
  name the list without its mark, since faces say who.

::: details In a Calendar's Lane
In List and Columns, a to-do in a [lane](#in-a-calendars-lane) leaves out its label where the lane's
header shows the same one, as an event does there; a list labeled otherwise keeps its own. Grid
draws no lane header, so its pills and markers keep every label. Where Grid draws two or more lists'
to-dos as one marker, such as **Feed the cat · +1 more**, the marker carries no label.
:::

### Linking a List to a Calendar

`link_calendar` ties a list to a calendar on the card, so a person's list takes the label and color
of their calendar without writing them twice, and stands in that calendar's lane. It is the first
choice for a list that belongs to someone; a list no calendar fits, such as the household's, takes
a [lane of its own](#in-a-calendars-lane) instead.

```yaml
type: custom:calendar-card-pro
entities:
  - entity: calendar.anna
    label: person.anna
    accent_color: '#e91e63'
lanes: true
todo_lists:
  - entity: todo.anna_chores
    link_calendar: calendar.anna
```

| Option                       | Type   | Default | Description                                                                                                                                                             |
| ---------------------------- | ------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `todo_lists → link_calendar` | string | -       | A calendar on the card whose label, color and lane the list takes where it sets none, whose text size its to-dos on calendar days take, and whose filter chip it shares |

- **Label:** the calendar's `label`, with its `label_type` and `label_icon_color`, wherever the list
  writes neither a `label` nor a `label_type` of its own. `home-assistant` there means the
  calendar's icon. The list's own `label_icon_color` still tints an icon it takes. A `label_type`
  on the list ends the inheritance: `none` draws none, and a shape with no `label` yet draws none
  until it has one.
- **Color:** the color the calendar's events draw in, where it is the calendar's own: its
  `accent_color`, or the color Home Assistant holds for it where the calendar or the card follows
  Home Assistant. A list's own `color` wins; a calendar with no color of its own leaves the list
  its palette color.
- A linked list follows changes to the calendar's [templated colors](/features/title-templates#dynamic-calendar-colors)
  where it inherits them. While a template has no usable color, the same fallbacks apply as when
  the calendar leaves that color unset.
- **Lane:** the calendar's [lane](#in-a-calendars-lane), where the list writes no `lane`. A `lane`
  written beside `link_calendar` takes the place of the calendar's, as the list's own label and
  color take the place of the calendar's. One naming that same lane, by its name or the calendar's
  ID, changes nothing, and the visual editor says the name isn't needed.
- **Text size:** the calendar's [`text_scale`](/features/core-settings#scaling-one-calendars-text),
  for the list's to-dos on calendar days, so they are drawn at the size of the events around them.
  A wide month gives one set larger as many lines as an event at that scale. The sidebar and the
  To-dos view keep their own sizes, and a list linked to no calendar keeps the card's.
- **Filter:** the calendar's chip in the [filter](#hiding-lists-with-the-filter), which the list
  shares rather than drawing one of its own, so one press shows or hides the person.
- A calendar the card does not show links nothing, with a warning in the browser's console. The
  visual editor's **Calendar** offers only the card's calendars, and a note under it says when one
  written in YAML links nothing.
- In the [visual editor](/features/editor#to-do-lists) it is **Belongs To** on the list's page,
  offered once the card has a calendar: **A calendar** asks for the **Calendar** to follow, **A lane
  of its own** for a lane's name, and **Neither** for nothing. Each choice writes only its own
  option and takes the other off. The page's label settings then show the calendar's label:
  changing one gives the list a label of its own, and **None** writes `label_type: none`.
- **Who sees it:** the calendar's [conditions](#showing-a-list-under-conditions), where the list
  sets none of its own.

### Showing a List Under Conditions

`visibility` shows a list only while Home Assistant conditions hold, as it does for a
[calendar](/features/core-settings#showing-a-calendar-under-conditions), so one card can show each
person their own to-dos. A list that [belongs to a calendar](#linking-a-list-to-a-calendar) and
sets none follows that calendar's conditions.

```yaml
type: custom:calendar-card-pro
entities:
  - entity: calendar.anna
    visibility:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a
todo_lists:
  - entity: todo.anna_chores
    link_calendar: calendar.anna
  - entity: todo.groceries
    visibility:
      - condition: screen
        media_query: '(min-width: 1024px)'
```

| Option                    | Type | Default | Description                                                                                                                                             |
| ------------------------- | ---- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `todo_lists → visibility` | list | -       | Home Assistant visibility conditions. The list shows only while all of them hold; unset, it follows the calendar `link_calendar` names, or always shows |

- **A hidden list is off the card** for that viewer: off the calendar's days, the sidebar, the
  [To-dos view](#the-to-dos-view), search, every count, the filter and its lanes, and nothing adds
  to it, checks it off or changes it.
- **Its own conditions replace its calendar's.** A list linked to Anna's calendar but given a
  `screen` condition shows wherever the screen is wide, whoever is signed in.
- A list linked to a calendar follows it only where every entry of that calendar is hidden, as the
  card does for the calendar itself.
- A condition that names no entity, such as `state`, reads the list: its state is its number of
  open to-dos. A list hidden that way is off **+** as well; to hide an empty list and still add
  to it, use [`hide_when_empty`](#hiding-an-empty-list).
- **Where every list is hidden**, the card has no sidebar, sidebar button or To-dos view for that
  viewer, and a [card of lists alone](#a-card-of-to-do-lists-alone) hides. If keyboard focus was
  in the To-dos view, it moves to the selected layout in the switcher, or to the card itself if
  there is no switcher.
- The conditions take the shapes Home Assistant's own Visibility tab writes, and are judged as a
  calendar's are; while you edit the card every list shows.
- In the [visual editor](/features/editor#to-do-lists), **Who Sees It** on the list's page holds
  them, in Home Assistant's own Visibility editor.
- Conditions tidy a shared card and keep nothing private, as
  [for a calendar](/features/core-settings#showing-a-calendar-under-conditions): the card still
  loads the list, so it comes back the moment a condition changes.

### Hiding an Empty List

`hide_when_empty` takes a list off the card while it has no open to-dos, so lists that are often
empty, such as groceries, take no room until there is something on them. **+** and the To-dos view's Completed still offer the
list, and its first new to-do brings it back.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - entity: todo.groceries
    hide_when_empty: true
```

| Option                         | Type    | Default | Description                                                                                                  |
| ------------------------------ | ------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `todo_lists → hide_when_empty` | boolean | `false` | Whether the list leaves the card while it has no open to-dos. **+**, the filter and Completed still offer it |

- **Empty means no open to-dos.** Its completed ones stay in the
  [To-dos view's](#the-to-dos-view) Completed, where you can still find or remove them. They leave
  calendar days under `show_completed` and [search](#searching-to-dos).
- **Off the card** means the sidebar, the To-dos view's All and its list of lists, calendar days,
  and a [lane](#in-a-calendars-lane) of the list's own. Today and every count have nothing of it to
  show anyway.
- **The first add brings it back.** Pick it in **+**, add a to-do, and the list returns as soon as
  Home Assistant sends the to-do back. **+** starts on a list the card shows, so pick the empty one
  by name; where every list **+** offers is hidden empty, it starts on the first of them.
- **The [filter](#hiding-lists-with-the-filter) keeps it**, so a list you hid there by hand stays
  hidden and can be shown again, whether or not it is empty.
- **Still loading, failed or unavailable is not empty.** Such a list shows what it always shows
  until Home Assistant sends its to-dos.
- **[Conditions](#showing-a-list-under-conditions) win.** A list its `visibility` hides stays off
  the card for that viewer, **+** included, and an add is checked against them again as it is sent.
- In the [visual editor](/features/editor#to-do-lists) it is **Hide When Empty** under **Where It
  Appears** on the list's page.

::: details When the Last To-do Is Checked Off

Checking off a list's last to-do does not take the list away under your finger. It stays while the
check-off can still be undone, and in the To-dos view until the checked row folds away, then leaves
once Home Assistant says the to-do is done. Where every list on the card hides while empty and is
empty, the sidebar and the To-dos view say **All done**.

:::

## 📅 On Calendar Days

A to-do with a due date shows on its day among the day's events, in List, Columns, Grid and Month
and in the day's panel, so a day shows what is planned and what needs doing together. Each to-do
keeps its list's color and its circle, ready to check off.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
view: list
todos:
  show_completed: false
```

| Option                          | Type    | Default | Description                                             |
| ------------------------------- | ------- | ------- | ------------------------------------------------------- |
| `todo_lists → show_in_calendar` | boolean | `true`  | Whether the list's dated to-dos appear on calendar days |
| `todos → show_completed`        | boolean | `true`  | Whether completed to-dos stay on their day, dimmed      |

- A to-do with a date alone comes after the day's all-day events; one with a time sits at that
  time, after an event that starts the same minute. Events never move to make room, and under
  `event_order: latest_first` the to-dos run latest first, as the events do.
- A list's [label](#showing-whose-list-it-is) leads its to-dos' titles, as a calendar's label leads
  its events'. Every layout draws a to-do's title in the weight of its events' titles: a wide
  month's line and a Grid pill or marker as much as a List or Columns row.
- In List and Columns a to-do's row is drawn as an event's row is: as tall as its text, its title
  in the event title's weight and `event_color`, its time on a line of its own after the event's
  clock, in `time_color`. Its time follows `time_24h`, `time_two_digit_hours`, `time_position`,
  `time_max_lines` and `event_icon_vertical_alignment` as an event's does, and `show_time: false`
  leaves it out as it leaves out an event's. An overdue to-do's time line reads **⊙ 8:00** in the
  overdue color, the mark in the clock's place, or the mark alone without a time, which stands at the
  end of the title's first line, where a time beside the title would; screen readers
  still hear **Overdue**. Its circle stands where an event's colored bar stands. With its time under its title, its text sits in its row as an event's sits
  in its box, so between two events it keeps about as much room above its title as below its
  time. The day's panel and a narrow month's list under its weeks draw their to-dos the same way,
  each to-do's time at the end of its title's line, where those events put theirs.
- List and Columns show every to-do of a day beside all of its events, as many as the day holds,
  and never a **+N more**: their days grow to fit.
- Month gives to-dos the lines a day's events leave free. What does not fit joins the day's
  **+N more**, which names events and to-dos apart; a day whose events fill its lines exactly gives
  its last line to **+N more**, counting the event it held with the to-dos. In Wide Month, the
  [first timed to-do can take the first timed line](/features/month-view#bars-lines) if it's due
  earlier and no line is free. While a check-off or a
  reopen can still be taken back, no line moves: the overdue count keeps its line, empty, when its
  last to-do is checked off, and one a reopen brings back is shown after the date, until Home
  Assistant has the change. Narrower, each to-do adds a segment in its list's color to the bar under its day's
  date, in the order the day's list below the month shows it, as an event adds one in its
  calendar's color; a completed to-do counts while `show_completed` keeps it, and an overdue one
  on the day it was due.
- Grid puts a to-do with a date alone in the all-day band, in a row its all-day events leave free,
  as tall as the band's banners so the band keeps its height, and one with a time at that time,
  wherever no event is drawn, lined up with an event starting then and with its lane's events.
  To-dos that would touch are drawn
  as one, such as **Feed the cat · +1 more**. What Grid cannot draw is counted in the day's
  **+N more** in the all-day band, with the all-day events the band has no row for, and opens the
  day's panel; it takes the lowest row the day leaves free, or its last, as Month's takes a day's
  last line. Where the band has no row for today's overdue count, Grid puts the count beside
  today's day number, above the month when shown. Checking off the last overdue to-do empties
  today's band row for it, and the row keeps its height until a to-do on a day Grid shows is added,
  removed or moved, so Grid's events never shift for a check-off. A count a reopen brings back is
  shown in the date header until Home Assistant has the change.
- While any list holds a to-do overdue from an earlier day, today carries a count of them, such as
  **⊙ 2** under today's date in List, and beside the day number in Columns. In Grid and Columns
  headers, the icon and localized count move below the date if the badge cannot fit beside the
  number. Weather does not push the badge sideways. Where the badge shares the weather's
  horizontal space, it sits above the weather, even when the month label is hidden. Wide Month
  and Grid's all-day band can show **2 overdue** at the top of today.
  The day's panel shows it as **⊙ 2** beside today's title, and a narrow month's list under its
  weeks beside the selected day's, as **Today · ⊙ 2** on another day. It opens a panel at the count
  with every overdue to-do, oldest first, as the sidebar's **+N more** opens its section: check one
  off there, or press it for its details. The badge keeps counting a checked to-do until Home
  Assistant confirms it. If the last overdue to-do is checked off, the badge stays in place until
  the panel closes. The panel's name opens Today in the [To-dos view](#the-to-dos-view), where the
  card offers it.
  In the day's panel, the count turns that panel to the overdue to-dos, and **Back** above them,
  Escape or Home Assistant's Back returns to the day. A to-do timed earlier today stays on today,
  with **9:00 has passed** instead of an overdue mark. The narrow lines in Wide Month and Grid use
  a clock icon for that status. Open the row to read the full wording in its details.
- On a folded compact List, `compact_events_to_show` counts a day's to-do rows with its events, in
  the order they are drawn, and `compact_days_to_show` counts a day of to-dos alone as a day; see
  [Compact Mode & Event Limits](/features/list-view#compact-mode-event-limits).
- The circle [checks a to-do off](#checking-off-editing), and its title opens its details; in the
  day's panel, both leave the panel open. On Month's and Grid's narrow lines, a mouse click on the
  ring checks the to-do off, and any other press, a finger's on the ring included, opens its
  details, where the ring beside its title checks it off. A list hidden with the
  [filter](#hiding-lists-with-the-filter) leaves the days too.

::: details When a To-do Is Not on Its Day
A to-do shows on a day only with a due date, from a list without `show_in_calendar: false`, on a
day the card shows. A compact card that is folded adds a day for to-dos alone no later than the last
day its events reach, and hides what its limits leave out until it is unfolded. On a card that draws
[lanes](#in-a-calendars-lane), a list in no lane shows on no day. With
`show_completed: false`, a checked to-do stays on its day for the 3 seconds it can be taken back,
then leaves. The overdue count on today covers every list, including those kept off the days.

In Grid, a to-do is counted in its day's **+N more** rather than drawn when its time is outside the
hours Grid shows, when an event is drawn there, or when the all-day band is full for a to-do with a
date alone. Its time decides where it goes; Grid never moves it, and moves an event only into the
day's **+N more**, where the band's last row is an all-day event's and the day needs it for one.
:::

::: details When a To-do Shows Twice
Some integrations, such as Todoist and Habitica, put their tasks on a calendar as well as in a
to-do list, so a card with both may show such a to-do twice on its day: once as an event, once as
a to-do. `show_in_calendar: false` on the list leaves those days to the calendar's events, while
the sidebar and the To-dos view still hold the list. The
[visual editor](/features/editor#to-do-lists) says when a list and a calendar on the card come from
one such integration, which means they may overlap, and offers **Hide From Calendar**, which writes
that line.
:::

### The Day Line

On a card with to-do lists, List and Columns draw a light line through each day's events and
to-dos, on the events' accent bars, so a day reads as one piece and its to-dos' circles sit on the
same line as its events' bars. `day_line` is `auto` by default, which draws it wherever a list
shows on calendar days.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
view: list
column:
  day_line: false
```

| Option     | Type              | Default | Description                                                                                         |
| ---------- | ----------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `day_line` | string or boolean | `auto`  | `auto` draws it while a list shows on calendar days, `true` on any card with lists, `false` nowhere |

- On untinted events, the line runs from a day's first row to its last, across the gaps between
  them, and breaks between days. It never covers an event's bar and meets each circle's edge,
  above and below alike, stepping back from a circle with keyboard focus to clear its focus ring.
  Nothing is drawn behind a circle, so a transparent card shows through. **+N more**, the overdue
  count on the date and a day's **No events** get none.
- Where `event_background_opacity` tints the events, the line keeps out of their boxes and the
  gaps between them, as their bars do. Each circle carries it below as a stem with a rounded end,
  and two to-dos in a row share one line from circle to circle. A stem ends 4px above the end of
  its row, where a bar ends in its box, beside the to-do's last line, whether that holds its time
  or the end of a title that wraps. A to-do of one line with no time stands as a bare circle. A
  stem ends there whatever `event_gap` is.
- The day's panel and a narrow month's list under its weeks show a single day, so they draw only
  those stems, tinted or not: no line joins an event, and each event keeps its own bar in its
  calendar's color. While the lists put to-dos on any calendar day, their circles and bars stand
  on one line down the rows of every day, the circles' edge in line with the day's title, and
  every title starts at one place, whether the line is drawn or not. Lists that put nothing on a
  day leave both drawn as on a card without lists.
- It is as wide as the bars, `vertical_line_width`, so `none` hides it with them. Its color is
  `--calendar-card-day-line-color`; see [To-do Colors](/features/theming#to-do-colors).
- Set it at the top level, or in `list:` or `column:` for one layout; a layout's own value wins.
  Grid and Month draw no line in their own days. The day's panel and a narrow month's list draw it
  as List would, from the `list:` block or the top level, never `month:` or `column:`, whichever
  layout opened the panel. A card without lists never draws it, whatever `day_line` says.
- While it is drawn, List puts each date at the top of its day and the today indicator beside the
  date's number, and a card whose top-level `event_background_opacity` tints its events sets them
  4px apart, to-dos with them. Each applies only where nothing is written: a
  `date_vertical_alignment`, `today_indicator_position` or `event_gap` you set, at the top level or
  in a layout's block, wins, `event_gap: 0px` included. The visual editor shows these values as
  the card draws them.

::: details The Day Line and Assistive Technology
The line is decoration, which screen readers never announce. While it is drawn, each List date
and each Columns date is a heading, so a screen reader can move from day to day; a Columns date
that is itself the day's add button stays a button. In forced-colors mode, such as Windows' contrast
themes, the line is left out and the circles keep their outlines.
:::

### In a Calendar's Lane

On a card with [calendar lanes](/features/lanes), each list's dated to-dos stand in one lane: a
person's list in that person's calendar's lane, so Anna's chores stand beside Anna's events, and a
list no calendar fits in a lane of its own. A list
[linked to a calendar](#linking-a-list-to-a-calendar) takes that calendar's lane; `lane` names one
of its own.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.anna
  - calendar.ben
lanes: true
todo_lists:
  - entity: todo.anna_chores
    link_calendar: calendar.anna
  - entity: todo.household
    lane: Household
```

| Option              | Type   | Default | Description                                                                                                |
| ------------------- | ------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `todo_lists → lane` | string | -       | The lane the list's to-dos are drawn in: a lane of its own by name, or a calendar's lane by its name or ID |

- A name no calendar's lane carries, such as `Household`, gives the list a lane of its own, after
  the calendars' lanes, so to-dos that belong to no one person need no calendar to stand in for
  them. Its header shows that name, the [label](#showing-whose-list-it-is) of its first list with
  one, and the color of its first list. Lists naming the same name share the lane, and the
  [filter](#hiding-lists-with-the-filter) drops it once it hides each of them.
- `lane` also takes a calendar's lane, by the lane's name as a calendar's own `lane` writes it or
  by the calendar's entity ID, for a list that stands there but keeps its own label and color.
  Beside `link_calendar`, it takes the place of that calendar's lane.
- A calendar's ID the card does not show names no lane, with a warning in the browser's console.
- In the [visual editor](/features/editor#to-do-lists), **Belongs To**'s **A lane of its own** on
  the list's page asks for **Lane Name**, once a layout draws lanes. A lane written as a calendar's
  says under its name whose it is.
- In List and Columns the list's to-dos sit among that lane's events, by time. In Grid, a to-do
  with a time is drawn in that lane's part of the day; one with a date alone stays in the all-day
  band, which the lanes share.
- A list without a lane, from `lane` or from the calendar it [links](#linking-a-list-to-a-calendar),
  or whose lane is not shown, is on no day while the card draws lanes, and nothing counts it there.
  It stays in the sidebar and the To-dos view, and the overdue count on today's date still counts
  it. Give it a lane to see it on the days. In the visual editor, **Show on Calendar Days** says
  so under its switch, naming the layouts that draw lanes: **Needs a lane to show in Grid**. The switch
  keeps its meaning, so a layout that draws no lanes still shows the list.

With [`day_tap_action: add-event`](/features/actions#tapping-a-day-to-add-an-event), a tap in a
list's own lane adds a to-do to that list instead of an event: the add form opens on **To-do**,
on the lane's first list, due on the day tapped. In Grid it is due at the quarter hour tapped on any
list you pick that keeps times, and it adds a to-do there even where no calendar takes new events.
`add-event` in `tap_action` or `hold_action` does the same in the lane, even on a card where no
calendar takes new events and the action adds nothing anywhere else.

- Where several lists share the lane, the form starts on the first one the
  [filter](#hiding-lists-with-the-filter) shows, and its list picker offers the others.
- **Event | To-do** is there where the card can add events too, and switching to **Event** adds
  the event where a tap outside the lanes would. A tap in the lane remembers no mode.
- A calendar's lane still adds an event, even one that holds a list's to-dos.
- Where none of the lane's lists can take a new to-do, a tap there adds as it would anywhere else.

## 🗂️ The Sidebar

The sidebar sits beside the calendar and shows each list's next to-dos at a glance, so a family
sees what needs doing without leaving the month. It docks at the start of the card wherever the
calendar keeps its layout beside it, from 720 px wide. Columns and Grid may show fewer days there,
as on a narrower card, and a month shows its [narrow form](/features/month-view#the-narrow-month)
where its days would be too narrow beside it, and its wide form again once the sidebar closes.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - todo.groceries
view: month
todos:
  sidebar: open
```

| Option                     | Type    | Default | Description                                                                                         |
| -------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------- |
| `todos → sidebar`          | string  | `auto`  | How it starts where it fits: `auto`, `open` or `closed`                                             |
| `todos → sidebar_mode`     | string  | `lists` | The mode it starts in: `lists` or `today`                                                           |
| `todos → sidebar_min_rows` | number  | `1`     | The fewest rows each list, or Overdue and Coming Up, keeps before the sidebar scrolls, from 1 to 10 |
| `toolbar → todos`          | boolean | `true`  | The sidebar button, first in the toolbar, which shows or hides the sidebar for each viewer          |

Where the sidebar fits, it starts the same way with or without a toolbar: Automatic (the default)
opens it, except on a Month card under about 1,000 px, and beside Columns or Grid where they would
drop below three days beside it, such as a week of columns under about 760 px; authors can choose
Open or Closed instead. A
toolbar adds the sidebar button, so each viewer can change it, and their device remembers. The
[To-dos view](#the-to-dos-view)'s rail opens and closes with it, as one.

- **Today** shows what is **Overdue** from earlier days, what is due **Today**, and what is
  **Coming Up** in the week ahead, or **Tomorrow** when that is all it holds. A to-do timed earlier
  today stays under Today with **9:00 has passed**, as in the To-dos view. Today mode is offered
  once a list keeps due dates or holds a dated to-do.
- **Lists** shows a block for each list, overdue to-dos first, then by due date, then the undated
  ones in the list's own order, each with a short due word such as **Fri**, and its time within the
  week, such as **Tomorrow, 15:00**. In Default, an overdue to-do says its day too, **Overdue, Wed 2**,
  under its title where rows take two lines, and beside it where the title keeps its room; a
  sidebar too narrow for that keeps **Overdue** alone, and so does Compact.
- Switching between Today and Lists slides the new sidebar content, headings included, in from the
  side of the tab you chose. The tabs stay put. Nothing moves when the system
  asks for less motion or when you open a to-do from a search result.
- On a touchscreen, swipe sideways across the sidebar to switch modes. Swipe up or down to scroll
  the list, or hold a to-do in Lists mode before dragging it.
- Its top is level with the top of the calendar beside it, its Today and Lists tabs first, and
  its first list, or Today's first section, just under them. Its shaded panel always runs on to
  the bottom of the card.
- Rows fill the room the sidebar has, with no fixed number. In Lists mode each list keeps at least
  `sidebar_min_rows` of them, a short one takes only what it holds, and the longer ones share the
  rest. In Today mode, **Today** always shows every to-do due today, however short the card;
  **Overdue** and **Coming Up** each keep at least `sidebar_min_rows` and share the rest. One that
  shows fewer than it holds says **+N more** under its rows, and a list's header counts its overdue
  and open to-dos, **⊙ 1 · 6**. The line takes at least 28 px on touchscreens and desktops,
  growing if the label needs more room. Only the label and its padding are tappable. Where a
  **+1 more** would hide only one to-do, the to-do shows instead wherever it fits.
- The sidebar scrolls only where those minimums, and all of Today, don't fit. Overdue stays first,
  so on a short card Today may then sit below it, a scroll away. The sidebar's bottom edge fades
  while more rows are below and clears when you reach the end.
- **+N more** opens a panel beside the sidebar with every to-do the list or section holds, as a
  day's **+N more** opens its day: check one off there, or press it for its details. A to-do
  checked off there leaves the panel and the sidebar together once Home Assistant has saved it,
  and the next to-do takes its place in the sidebar; one completed elsewhere leaves both at once.
  The panel's name opens the list, or Today or Scheduled, in the To-dos view, where the card
  offers it.
- Its text follows the card's own `event_font_size` and `time_font_size` in every layout, a
  little smaller as its [density](#density-text) sets it: a size set for one layout, such as
  Grid's smaller titles, stays in that layout's calendar. In the visual editor these are Event Font
  Size and Time Font Size in Layout Defaults, and, on a card with lists alone, **To-do Text** on
  Card & Header.
- A list's header and a Today heading open the [To-dos view](#the-to-dos-view) on that list, on
  Today or on Scheduled; the **+** beside a list's header adds to it.
- In Lists mode, [drag a to-do](#drag-drop) up or down to reorder its list, or onto another list's
  block to move it there.
- While you check something off, keep a finger on the sidebar, use the keyboard in it or have a
  to-do's details open, the sidebar keeps the rows in place. Saving from **+** refits the list as
  the form closes, so **+N more** can appear right away. Other changes to a block's item count
  refit it as soon as the sidebar is free, without waiting for a resize. After a check-off, drag,
  peek, or touch scroll, the sidebar can keep its slots for 5 seconds to give you time to finish.
- The viewer's mode is remembered on their device, as the sidebar's open or closed state is when
  the toolbar draws its button. It stays as chosen while the card is open, through the To-dos view
  and a change of layout, in the full-size card too, which remembers nothing after it closes.

### Sidebar Width

`sidebar_width` sets a starting width for both the sidebar and the To-dos view's list rail.
Leave it unset for **Automatic**, which scales from 256 to 320 px with the card.

```yaml
todos:
  sidebar_width: 340
```

Set any whole number from 180 to 440, in pixels, in YAML or under **To-dos → Text & Spacing → Sidebar Width**.
The card narrows either pane when necessary to leave room for the calendar or task list.

With a mouse or trackpad, drag the sidebar's edge, where the pointer turns into a resize cursor.
On a touchscreen, press and hold the edge until it takes your theme's accent color, then drag. With
a keyboard, focus the edge and use the arrow keys; hold Shift for a larger step, or use Home and End
to reach the limits. To restore the card's default width, double-click the edge or press Enter
while the edge is focused. On a touchscreen, hold the edge and follow the arrow until the width
snaps back to **Automatic** or **Card default**. The toolbar's
[Reset](/features/header-toolbar#resetting-the-card) also restores the width. Resizing
never changes YAML or another device, and swipes keep their meaning: on the calendar they turn the
page, and on the sidebar they switch between Today and Lists.

::: details Narrow Cards, Full Size & Saving Edits
The edge can only be dragged where two panes fit and the width can change. A saved width is
narrowed to fit without being forgotten. Switching layouts keeps the edge in place when both have
room for that width. In Full Size, the card starts with the dashboard's preference, but changes
there last only until you close it. Editing the card's configuration starts it at the card's
default again.
:::

### Density & Text

`sidebar_density` sets every size in the sidebar and the To-dos view's list rail: `default` for a
roomy sidebar, or `compact` for smaller text on tighter rows when the lists hold many to-dos. In
both, the rows, headers and gaps grow into whatever room the lists leave.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - todo.groceries
todos:
  sidebar_density: compact
  sidebar_list_name_font_size: 15px
  sidebar_todo_color: var(--primary-text-color)
```

| Option                                | Type   | Default                       | Description                                                |
| ------------------------------------- | ------ | ----------------------------- | ---------------------------------------------------------- |
| `todos → sidebar_density`             | string | `default`                     | `default` or `compact`                                     |
| `todos → sidebar_list_name_font_size` | string | from `sidebar_density`        | Each list's name, and Today mode's headings                |
| `todos → sidebar_list_name_color`     | string | each list's own color         | Every list's name; each list's rings keep its own color    |
| `todos → sidebar_todo_font_size`      | string | from `sidebar_density`        | A to-do's title, and its ring                              |
| `todos → sidebar_todo_color`          | string | `var(--primary-text-color)`   | An open to-do's title                                      |
| `todos → sidebar_secondary_font_size` | string | from `sidebar_density`        | Due words, Today mode's list names, counts and **+N more** |
| `todos → sidebar_secondary_color`     | string | `var(--secondary-text-color)` | The same text                                              |
| `todos → sidebar_row_height`          | string | from `sidebar_density`        | A one-line row's height, at least 24 px                    |

- **Default** draws titles 1 px under `event_font_size` and due words 1 px under
  `time_font_size`, list names at 15 px, one-line rows from 32 px and list headers from 32 px, and
  keeps each list's content 4 px further in from its card's edges, and a little more under its last
  row. **Compact** draws titles and due words at 90%, list names at 13.5 px, rows from 28 px and
  its Today and Lists tabs smaller, on the same cards without that inner padding. A keyword size
  such as `large`, or a `var()`, is drawn as written.
- Rows, headings, and gaps can grow when there is room. Each has a fixed limit for its density,
  so adding to-dos or making the card shorter does not raise those limits. Any room beyond
  them stays under the last list. The number of rows shown is based on the minimum sizes.
- The sizes and colors take any CSS length or color; a bare number is pixels. Each one set
  replaces its one part of either density.
- `sidebar_row_height` fixes the rows at that height whatever the room, and Today mode's two-line
  rows at it plus 6 px, or 4 in `compact`. Headers, gaps and the panel still fit the room.
- The list rail takes the density, the list names and the secondary text; to-do titles and rows
  are the sidebar's alone.
- A list name color replaces each list's own on its name. Overdue words and counts keep
  `--calendar-card-todo-overdue`, and a done to-do keeps `--calendar-card-todo-completed-ink`.

::: details When the Spacing Changes
The sidebar keeps its spacing while it holds its rows. When it refits for a change in item count,
it eases into the new spacing unless the device asks for reduced motion. A new card size takes
effect at once.
:::

::: details Where the Sidebar Does Not Show
It needs a card at least 720 px wide, and a calendar that keeps its layout beside it: Columns or
Grid that would switch to the list layout or cram their days leave it out, and its button with it.
Opening and closing it refits the days Columns and Grid show, and switches a month between its
wide and narrow form where its days need it.
In the editor's preview it starts as configured and does nothing when pressed.
:::

## 📋 The To-dos View

The To-dos view takes the calendar's place in the card, for working through the lists. Press
**To-dos** in the view switcher, and press a layout to go back. `view: todos` starts the card there.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - todo.groceries
view: todos
```

- **Today** shows what is overdue and what is due today, [in sections](#today-in-sections),
  **Scheduled** every dated to-do [by day, then by month](#scheduled-completed-in-sections), those
  from earlier days first under **Overdue**, **All** each list as a card of its next to-dos, and
  **Completed** what was checked off, newest first. A list under **My Lists** opens on its own, with
  [a field at the top](#adding-from-a-list) to add to it.
- A to-do's [notes](#notes-under-the-title) show under its title, and on All in a line or two.
- Press a to-do to [edit it where it is](#editing-in-place), and its **ⓘ** for its details.
- Under All, each list's card shows at least its next five to-dos, or all six where it holds six,
  and **+N more** opens the list for the rest; [`all_min_rows`](#to-dos-per-list-in-all) sets
  how many. Where the card has a height of its own, such as a
  `card_height`, a Sections dashboard's or the card opened full size, the lists' cards grow to fill
  it, and sit side by side wherever each keeps 240 px. While you work in the view nothing moves;
  the cards are laid out again 5 s after.
- Today and Scheduled appear once a list can keep due dates, or holds a to-do that has one.
- On a card at least 720 px wide, and tall enough, the destinations sit in a rail beside the to-dos,
  where the sidebar sits beside the calendar. The rail and the sidebar are open or closed together,
  so the toolbar's sidebar button shows or hides both. Narrower, they move into a menu under the
  title.
- The four tiles fill the rail's width, two per row. The rows are equally tall, and opening the
  card full size does not change the tiles' line height.
- The tile or list you are on is shaded in its own color, a tile in its icon's (Today blue,
  Scheduled red, All blue-gray, Completed gray) and a list in the list's, with its name in bold. A
  tile or list under the pointer takes a fainter shade of the same color.
- Where the toolbar draws no view switcher, the card draws a small one of its own: the layout and
  **To-dos**, at the end of the title's line without a toolbar, or in the switcher's place with one.
- On a narrow card the layouts fold into one button beside **To-dos**, and whichever of the two is
  showing is drawn selected. From the To-dos view, a press on it returns to the layout; on the
  calendar, it opens the list of layouts.
- **+** adds a to-do to the list you are on, or else to the first list the
  [filter](#hiding-lists-with-the-filter) shows that takes one, due today from Today and tomorrow
  from Scheduled. Its form opens on To-do, with
  [Event | To-do](#adding-events-to-dos) where a calendar takes new events. It is the toolbar's:
  without a toolbar there is no **+** at the top, and each list adds from the **+** on its card
  under All, the field on its page and Today's **Add item**.
- With a toolbar, the calendar filter is here too, as its button, and it
  [hides lists](#hiding-lists-with-the-filter) here as it does in the calendar. Under
  `legend: chips` the view still draws the button alone, so the chips never crowd its heading: before
  **+** where the calendar draws the button beside the chips or in their place, and after **+**
  where it draws the chips alone. The buttons stay where they are when you switch.
- With a toolbar, the title is the small label over the view's heading, beside the rail, as it sits
  over the month beside the sidebar.
- The rail and the to-dos scroll on their own. A scroll that reaches the end goes on to the
  dashboard, except on the card opened full size.
- The first time, the view opens on All. After that it opens where you last chose, on this device.
- The card keeps its height when it switches, so nothing below it moves.
- Drag a to-do to [reorder a list, or onto another list](#drag-drop) to move it.

### Today in Sections

Today splits the day: **Overdue** for to-dos from earlier days, **Any Time** for those due today
with no time, then **Morning**, **Afternoon** from 12:00 and **Tonight** from 17:00. Each section
but Overdue ends with **Add item**, so a to-do lands in the part of the day you add it to.

- Where today holds to-dos of its own, Overdue starts with its first three and **Show N more
  overdue**, so the day's own sections are on the first screen; **Show less** folds it again. It
  stays as you left it while you work on Today, whatever you check off. With nothing due today,
  or opened from the sidebar's Overdue, it starts unfolded.
- A to-do timed earlier today stays in time order in its part of the day, with **9:00 has passed**.
  It counts as overdue only from the start of the next local day, just like a date-only to-do.
  Under Overdue, a to-do shows its day alone, such as **Mon 23**, or its month and day from another
  month, such as **Nov 25**.
- With about 960 px (60rem) of room beside the rail at the default text size, Overdue and Any Time
  share the first column and each part of the day gets one. Narrower, the sections sit in one
  column. Any Time and every part of the day show on every width, empty or not, each with its
  **Add item**, wherever a list can add to it, so nothing comes or goes as the clock passes
  12:00 and 17:00.
- If a list can't load, Today names it in both the sidebar and the To-dos view, even when other
  lists still have to-dos to show. The rail leaves the failed list's count blank.
- Morning starts a to-do at 9:00, Afternoon at 12:00 and Tonight at 17:00, and once that time has
  passed, at the next full hour, so a new to-do is never overdue as it lands. A screen reader hears
  the list and the time on **Add item** before it opens. Once a part of the day has no full hour
  left, its **Add item** asks you to pick a time, which is kept even if it has passed. Any Time's
  adds a to-do due today with no time.
- Open, it shows the list and, in a part of the day, the time. Press the list to choose another; a
  list that can't keep what the section needs is shown with the reason, and can't be chosen. Every
  section starts on the list you chose last, where it can take the section's to-dos, until the page
  reloads.
- The **ⓘ** carries what you typed into the full form, where any day, time or list can be chosen.

::: details When a Time Passes While You Type
What you typed stays. If the time it starts at passes, or its list stops keeping times, the field
says so and **Add** asks you to choose a time or a list first: nothing is added at a past time or to
another list unless you choose it. A time you pick yourself is yours, even one already passed.
:::

### Scheduled & Completed in Sections

Scheduled shows each of the next seven days on its own, then the rest of the month, each month and,
beyond next year, each year. Completed shows what you checked off, newest first: today's, then the
previous 7 days, the previous 30 days, each month and each year.

- In Scheduled, a day of the coming week is headed by its name and its date, such as **Today Dec 5**,
  **Tomorrow Dec 6** or **Monday Dec 7**, and a day with nothing on it is left out.
- After the week, **Later This Month** holds the rest of the current month. Where the week already
  runs into the next month, the rest goes under that month instead. Months follow, such as
  **December** or **January 2027**, through next year, then a section per year.
- In Completed, **Today Dec 5** holds what you checked off today. **Previous 7 Days** holds the seven
  days before it and **Previous 30 Days** the days before those, back to 30 days ago, so a day is
  only ever in one of them. Months follow, such as **October** or **December 2025**, since last
  year, then a section per year.
- Inside every section but a single day's, each day has a small heading, such as **Wed, Dec 16**, so
  a to-do says only its list and, where it has one, its time.
- Many to-do services don't say when something was checked off. Local To-do, Google Tasks, iCloud
  and CalDAV do, on recent Home Assistant versions; Todoist, Shopping List, Bring and others don't.
  Completed puts what has no time last, under **No Completion Date**. Where no list says when, it
  shows a group per list, as it always has, each with its own **Clear**.
- **Remove completed items** at the top of Completed opens one line per list, with how many it
  holds and its **Clear**. Clear removes every completed to-do of that list, whatever section each
  is in, after you confirm.

### To-dos Per List in All

`all_min_rows` sets how many to-dos each list's card shows under **All** before **+N more**, so
the view can be a short "next tasks" tile beside other cards.

```yaml
type: custom:calendar-card-pro
todo_lists:
  - todo.chores
  - todo.groceries
view: todos
todos:
  all_min_rows: 3
```

| Option                 | Type   | Default | Description                                                                          |
| ---------------------- | ------ | ------- | ------------------------------------------------------------------------------------ |
| `todos → all_min_rows` | number | `5`     | The fewest to-dos each list's card shows under All, from 1 to 10, before **+N more** |

- A list that holds just one more than that shows it too, rather than **+1 more**: with `3`, a
  list of four shows all four.
- It is a minimum. Where the card has a height of its own, such as a `card_height`, a Sections
  dashboard's or the card opened full size, the lists' cards still grow to fill it. On a card whose
  height is its content, each card shows exactly that many.
- **+N more** opens the list's own page, with every to-do. Today, Scheduled, a list's page and the
  sidebar are not affected; the sidebar has `sidebar_min_rows` of its own.
- In the visual editor it is **To-dos Per List**, under **To-dos → To-dos View**.

### Sorting a List

Open a list and use **Sort by** in its header to change the order of its open to-dos. Set
`todos.default_sort` to choose where each list starts.

```yaml
type: custom:calendar-card-pro
todo_lists:
  - todo.chores
view: todos
todos:
  default_sort: alphabetical
```

| Option                 | Type   | Default    | Description                             |
| ---------------------- | ------ | ---------- | --------------------------------------- |
| `todos → default_sort` | string | `due_date` | `due_date`, `alphabetical`, or `custom` |

- **Due date** shows the earliest due dates first, followed by to-dos without a due date in
  the list's own order.
- **Alphabetical** sorts by title in the card's language, puts numbers in natural order
  (2 before 10), and puts untitled to-dos last.
- **Custom order** shows the order saved in Home Assistant. On lists that support reordering,
  drag open to-dos with or without a due date to change that order. A list without this support
  doesn't offer it in the menu and uses Due date when Custom order is the default.

The card remembers your choice per list on this browser. Choosing an order doesn't change
the list in Home Assistant, its Completed fold, or the order used on other card surfaces.
The card's **Reset** control returns the lists to their starting orders.
Full Size starts with the same choice, but changing it there doesn't save it to the browser.

### Notes Under the Title

A to-do's notes show under its title in the To-dos view, in the same small text as its list and
due, which follow on the next line. Line breaks are kept, so a short checklist in the notes reads as
one.

```yaml
type: custom:calendar-card-pro
todo_lists:
  - todo.chores
view: todos
todos:
  show_notes: false
```

| Option               | Type    | Default | Description                                                     |
| -------------------- | ------- | ------- | --------------------------------------------------------------- |
| `todos → show_notes` | boolean | `true`  | Whether a to-do's notes show under its title, up to eight lines |

- Notes longer than eight lines end in **…** on the eighth. Press the to-do to read them whole as
  you [edit it](#editing-in-place), or its **ⓘ** to read them in its details, where links work.
- They show on Today, Scheduled, Completed and each list's own page. All's list cards show their
  first two lines, each cut to one line, and **…** where more follow. The sidebar and calendar days
  keep to one line per to-do, so they fit as many as they do now.
- On a shared wall tablet, `show_notes: false` keeps notes in each to-do's details, out of view.

### Adding From a List

A list's page in the To-dos view starts with **Add item**, so a to-do goes on the list in one line
with no form to open. Press it and it opens under the title: a **Notes** line, then **Add Date**,
which opens a menu of days, and **Cancel** and **Add** at the end of that line.

- The date menu offers **Today**, **Tomorrow**, **This Weekend** and **Next Week**, each with its
  date, then **Pick a Date…** for any other. **No date** takes the date away again.
- Once a day is set, **Add Time** opens the times **Morning**, **Noon**, **Afternoon**,
  **Evening** and **Night** (9:00, 12:00, 15:00, 18:00 and 21:00, in the card's clock), and
  **Pick a Time…**.
- **Pick a Date…** and **Pick a Time…** open your browser's own field in the button's place, set to
  the date or time already chosen, so you only change what differs. Without one, the date starts
  at today, and the time at the next full hour still on that day, else the current hour.
  The time's minutes move in steps of 5, as [`minute_step`](/features/actions#minute-steps) sets,
  in the browsers whose picker follows it; so does the time in a to-do's details.
- What you type or pick there counts once you press **Return** or move on, so 09:30 is never taken
  as 09:03 halfway through. **Return** and **Add** also take the field as it opened. Moving on
  without changing it keeps what you had before. Some browsers hand over a pick from their own
  calendar at once.
- It offers only what the list keeps: notes where it keeps them, a date where it keeps dates, and a
  time where it keeps times. A list that keeps a date only with a time opens the times as soon as a
  day is picked. A shopping list that keeps titles alone shows **Cancel**, **Add** and its **ⓘ**.
- **Add** adds it and closes the field back into **Add item**. **Return** in the title adds it and
  keeps the field open, empty, for the next one. In the notes, **Return** starts a new line and
  **Ctrl+Return** (**⌘+Return** on a Mac) adds, as **Add** does.
- **Cancel** throws away what you typed and closes the field. **Escape** first clears what was
  typed, then closes the field.
- What you typed stays when you press somewhere else, until you add it or cancel it. It stays while
  you look at another list or layout, and when you close the card opened full size.
- **This Weekend** is the next day of the weekend, or today on a weekend, and **Next Week** the
  first day of next week, as the card's
  [`first_day_of_week`](/reference/configuration#week-numbers-horizontal-separators) counts weeks.
  The weekend is the one the calendar shades: it follows the
  [country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only), or its
  language when no country is set, so it is Friday and Saturday in Israel and Sunday alone in
  India. The card's `language` only words the date.
- The **ⓘ** at the end of the title opens the full form with everything typed, for another list.
- With a mouse, an **ⓘ** also shows at the end of a to-do you point at, and opens its details. On a
  touch screen, press the to-do, then the **ⓘ** of the row it opens.

### Editing in Place

Press a to-do in the To-dos view to edit it where it is, as you add one: its title, its notes and
its date and time, with no form to open and nothing to save. The row opens with the cursor where you
pressed, in the title or the notes, and the date's menu opens when you press its date.

- Leaving the row saves what you changed: press anywhere else, another to-do, **Return** in the
  title or **Ctrl+Return** (**⌘+Return** on a Mac) anywhere, or switch to another list. On a touch
  screen, **Done** at the end of the date line saves too. **Return** in the notes starts a new line.
- **Escape** throws away what you changed and closes the row.
- The row offers what the list keeps, as the [add row](#adding-from-a-list) does: a shopping list
  that keeps titles alone opens its title alone.
- A title left empty is not saved: the to-do keeps its title, and the rest of what you changed is
  saved. The card tells a screen reader so.
- The **ⓘ** at the end of the title opens the to-do's details with what you changed, still unsaved,
  to move it to another list or delete it. **Save** or **Cancel** there decides.
- Pressing the circle of a row you changed saves first, then checks the to-do off once the change
  is saved.
- The row shows what you changed at once. **Saving…** shows under it when Home Assistant takes a
  moment, and **Not saved** with the reason where it refused; press the to-do to try again with what
  you typed.
- Completed to-dos, a [read-only list's](#what-each-list-can-do) and those on a
  [locked card](#locking-a-wall-tablet) open their details instead. The sidebar and the calendar's
  days open details, as they always have.

### Without a To-dos View

A card whose `view_switcher_layouts` leaves out `todos` keeps its to-dos on calendar days and in
the sidebar, and has no To-dos view: reminders on the calendar, and nothing more.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
toolbar:
  show: true
  view_switcher_layouts:
    - list
    - month
```

| Option                            | Type | Default                               | Description                                                                                  |
| --------------------------------- | ---- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `toolbar → view_switcher_layouts` | list | `['list', 'column', 'grid', 'month']` | The layouts the switcher offers; on a card with lists, To-dos too, unless written without it |

- The view switcher offers the layouts alone, and without a toolbar the card draws no small
  switcher.
- The sidebar's headers and headings open nothing. Today's overdue count still opens its panel of
  overdue to-dos, whose name then opens nothing either.
- A to-do without a due date shows only in the sidebar, so a card too narrow for one does not
  show it at all. The [visual editor](/features/editor#to-do-lists) says so, and offers **Add
  To-dos to Switcher**.
- `view: todos` gives the card its To-dos view whatever the list says, and starts it there.

### The To-dos View Full Size Only

`todos → view_in: full_size` keeps the To-dos view for the card opened
[full size](#opening-the-card-full-size), so a small card on a dashboard offers no To-dos in its
switcher and draws no small switcher for it, while the full-size card has every to-do surface.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
todos:
  view_in: full_size
tap_action:
  action: overlay
```

| Option            | Type   | Default | Description                                                                                       |
| ----------------- | ------ | ------- | ------------------------------------------------------------------------------------------------- |
| `todos → view_in` | string | `card`  | Where the To-dos view is offered: `card`, on the card and full size; `full_size`, full size alone |

- The card keeps its to-dos on its days and in its sidebar, as a card
  [without a To-dos view](#without-a-to-dos-view) does, and `view: todos` starts it on its layout.
- The full-size card offers To-dos whatever the card's own `view_switcher_layouts` lists, unless
  `overlay → toolbar → view_switcher_layouts` leaves it out.
- Without a way to open the card full size, such as a `tap_action` or the toolbar's
  [full-size button](/features/header-toolbar#opening-the-card-full-size), the card has no To-dos view.
- A card of lists alone is its To-dos view, so the option does nothing there.
- In the [visual editor](/features/editor#the-to-dos-page) it is **Offered On** under **To-dos
  View** on the To-dos page, and Full-Size Settings shows it as **To-dos View** beside its own
  layout switcher. The editor says so where the card ends up with no To-dos view at all, since
  nothing opens it full size or the full-size switcher leaves To-dos out.

## ➕ Adding Events & To-dos

On a card with to-do lists, **+** adds a to-do as well as an event. Where the card can add both, its
form opens with **Event | To-do** at the top, so a new to-do goes in from the same place as a new
appointment.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
toolbar:
  show: true
day_tap_action:
  action: add-event
```

- **+** is named **Add** where it adds both, **Add event** where no list takes a new to-do, and
  **Add item** where no calendar takes a new event; then it opens the to-do form alone.
- With `day_tap_action: add-event`, a pressed day opens the same form, as do the Day List's header
  and the Day Panel's **+**.
- Switching keeps the title, the notes and a day you chose: the event's start day becomes the
  to-do's due day, and back. Each keeps the rest of its form, such as the event's times and the
  to-do's time.
- The form opens on **Event** the first time, then on whichever you last added with on this
  device. From the [To-dos view](#the-to-dos-view) it opens on **To-do**.
- A new to-do goes on the first list the filter shows that keeps dates, due on the day: today from
  **+**, or the day pressed. Pick another list the filter shows in the form; one that cannot keep a
  date, notes or a time says so, and keeps them in the form for a list that can. With every list
  hidden, the form adds events alone.
- Turning on **Time**, here or in a to-do's details, starts it at the next full hour where that is
  still on the to-do's due day, and otherwise at the current hour, as an event's time does when
  **All day** turns off. A list that requires a time has no switch; its time starts the same way.
- A date or a time switched on and left empty says **Required**, and **Add** or **Save** waits for
  it to be filled or switched off, so emptying one never removes the due by accident.

::: details Where Only Events Are Added
In Grid, a press in the time area or the all-day band and drawing an event add events only, as do
`add-event` in `tap_action`, `hold_action` or a toolbar button of your own. A press in a
[list's own lane](#in-a-calendars-lane) adds a to-do instead, but drawing there still adds an
event. While the card is edited, nothing adds. In the
[full-size card](/features/header-toolbar#opening-the-card-full-size), the form opens on the mode
the card it came from would open on, and what you add with there is not remembered.
:::

## ✅ Checking Off & Editing

Press a to-do's circle to check it off, and press it again within 3 seconds to take that back:
only then is it sent to Home Assistant. A completed to-do has a check inside its circle; an overdue
mark is a bullseye. A checked to-do stays where it is until the list has been
left alone for 5 seconds, then moves to Completed. Press a to-do's title for its details, to
rename it, give it notes or a due date, check it off or reopen it, or delete it. In the To-dos view,
a press [edits it in place](#editing-in-place), and its **ⓘ** opens its details.

- What a to-do's details offer depends on [what its list can do](#what-each-list-can-do), and
  the [lock](#locking-a-wall-tablet) narrows it further.
- With a mouse, every circle you can check off lights up in its list's color when you point at
  it, a disc that grows in behind it, in every layout, the sidebar, the To-dos view and a to-do's
  details. The row under it washes in the same color. Only a checked circle holds a check. A
  read-only list's circles don't light up.
- On a dense Month or Grid line, click the circle to check off the to-do. A tap with a finger or
  pen opens Details instead.
- A to-do's details open where [an event's](/features/actions#the-event-popover) would in the same
  place: beside the to-do's whole row, its circle included, in the sidebar, a peek, the To-dos
  view, the Day Panel and every layout but List; in List beside the end of its title, or beside its
  whole row where List's events are tinted. In a wide month, **Enter** or **Space** opens a
  focused to-do's details or the panel for a focused overdue entry or mark.
- Use **×** to close Details, or **Back** to return to the Day Panel when you opened Details
  from there. When Details opens, **Tab** goes to that button first. Unsaved changes are discarded
  when you exit this way.
- In a to-do's details, the ring beside its title checks it off or reopens it, with the same 3
  seconds to take that back. Where the list records when it was completed, pointing at the ring
  says when.
- In the [To-dos view](#the-to-dos-view), a list's checked to-dos fold under **Completed**.
  **Clear**, at the end of that row and of each list's name on the Completed page, deletes them
  all, folded or not, after asking. It counts them as it goes, such as **Removed 3 of 7**.
  Leaving the page dismisses the confirmation or result, but a removal already in progress
  keeps running.
- A check-off still waiting when the card goes away, such as on a switch of dashboard view, is sent
  at once.
- Nothing jumps. A to-do that moves to Completed fades where it stood, then the to-dos below glide
  up into its place; a new one opens its own room, and so does a list's add row as it opens and
  closes. To-dos on the calendar's days do the same in List, Columns and a narrow month's day
  list, while the Day Panel, Grid and a wide month change at once. **◧** slides the sidebar or the
  rail in and out, fading it and the calendar chips as the calendar or list beside it shifts,
  while the arrows stay where they are;
  a month that switches between its wide and narrow form as it does fades the new form in as it
  slides. Switching destinations in the To-dos view brings in the whole pane, including its
  headings and list pictures. A tile beside the selected one slides in from its side. A tile or
  list above or below the current choice slides in from the top or bottom, respectively.
  Choices without a relative position fade in place. With reduced motion on, every
  change happens at once instead.

::: details When a Change Does Not Save
**Not saved** says why a change was not made, and **Not confirmed yet** means Home Assistant did not
confirm it within 15 seconds: it took the change and the list has not shown it since, or it has not
answered. Neither is retried. While the keyboard stays on a checked circle, it can be taken back
for up to 30 seconds.

- A to-do's row says so under its title. On a wide month's line or a Grid pill or marker, the
  title turns the error color, and the words are in its tooltip.
- A refused check-off in a Day Panel is announced there, even if you pressed Back from its
  Overdue page. If you close the panel, the card announces the refusal once the panel is gone.
- A change or an add made in a to-do's details or the add form says so there while it is open, and
  is announced to screen readers once it has closed.
- A check-off still waiting when the connection to Home Assistant drops and comes back, or when the
  list reloads, is not sent and says **Not saved**. So is a change made after the connection comes
  back but before the list has caught up.
- A repeating Todoist or Habitica to-do that comes back open with a later due date after a
  check-off was checked off: the list moved it to its next date.
- **Clear** adds **Not confirmed yet** to its count while a to-do it deleted is still on the list.
  :::

## 🔒 Locking a Wall Tablet

`allow_edit` and `allow_delete` under `todos` keep a card's to-dos from being changed or deleted,
for a wall tablet where everyone checks things off but nobody should rename or remove them by
accident.

```yaml
todos:
  allow_edit: false
  allow_delete: false
```

| Option                 | Type    | Default | Description                                                          |
| ---------------------- | ------- | ------- | -------------------------------------------------------------------- |
| `todos → allow_edit`   | boolean | `true`  | Whether a to-do can be renamed, dated or noted                       |
| `todos → allow_delete` | boolean | `true`  | Whether a to-do can be deleted, or a list's completed to-dos removed |

- Checking off, reopening and adding stay available either way.
- With `allow_edit: false`, a to-do's details show its title, due date and notes as plain text.
  With `allow_delete: false`, they offer no **Delete**, and a list offers no **Clear** for its
  completed to-dos. Either keeps a to-do from [moving to another list](#moving-a-to-do).
- The lock is read when a change is sent, so changing it applies at once, even to details already
  open.
- The [full-size card](#opening-the-card-full-size) keeps the card's lock, and nothing under
  `overlay` loosens it.

::: details The Lock Is Not Access Control
The lock is part of the card's configuration: anyone who can edit the dashboard can turn it off,
and Home Assistant's own To-do lists panel, other cards and automations still change the lists. A
value other than `true` or `false` reads as `true`, with a warning in the browser's console, and
the visual editor says so.
:::

## 👥 Assignees & Priority

A to-do on a shared list can be assigned to the card's
[people](/features/people#assigning-to-dos), so a household or a small team sees who is doing
what, and any to-do can take a priority. Assigning turns itself on once the card has a person and a
shared list that keeps notes, and priority turns on with it; `priority` turns it on or off by
itself.

```yaml
todos:
  assignees: false # never assign to-dos on this card
  priority: true # low, medium or high on every list that keeps notes
```

| Option              | Type    | Default          | Description                                                                                                              |
| ------------------- | ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `todos → assignees` | boolean | `true`           | Whether to-dos on shared lists can be assigned, once the card has a person; `false` turns it off                         |
| `todos → priority`  | boolean | from `assignees` | Whether to-dos take a priority, low, medium or high, on every list that keeps notes; unset, on wherever the card assigns |

- Only a shared list takes assignees. A person's own list is hers alone, so its to-dos are never
  assigned to someone else.
- Both are kept as one line at the end of the to-do's notes, such as
  `CCP-META/1: assignee=person.anna,person.ben; priority=high`. The card hides that line and keeps
  it whenever the to-do's title, due date or notes change. Other apps that show notes show it as
  text, and any card with either option on reads the same line.
- A list that keeps no notes takes neither, and a to-do moved to one loses both.
- With both off, the card reads no such line: it shows as part of the notes, as in other apps.
- Pick people and a priority in a to-do's details: **Assigned to** offers Nobody and each person,
  **Priority** None, Low, Medium and High. Save writes them with the rest of the details.
- Someone the notes name whom the card can't name, neither one of its people nor a Home Assistant
  person, gets no face: the to-do reads as nobody's, under Only's **Not assigned** too. The details
  list them as Unknown, so they can be taken off.

Where a to-do lives stays its list's to say; who does it is shown as round faces, a picture or an
initial, up to three and then "+N":

- **Where several lists meet**, the sidebar's Today and the To-dos view's Today, Scheduled and
  Completed by date, faces sit at the row's end. A person's own to-dos show her face; a shared
  to-do nobody is assigned shows none.
- **Under one list**, the sidebar's Lists and a list's own page, a person's list shows no faces, its
  header already says whose it is, and a shared list shows them on assigned to-dos only.
- **On calendar days without lanes**, an assigned shared to-do's faces take its list's mark before
  the title, outlined in its ring color; the mark comes back once nobody is assigned. Month shows
  one face and "+N".
- **In lanes**, the faces follow the title.

Priority shows as one to three marks before the title, `!` low to `!!!` high, in a blue that
`--calendar-card-todo-priority-color` overrides.

::: details When Another App Edits the Notes
A line of notes added below it in another app is fine: the card reads the last line in that shape
wherever it stands, and writes it back at the end. Deleting the line there unassigns the to-do and
clears its priority. Where the part an edit changes was changed elsewhere in the meantime, the card
stops rather than overwrite it, and says it was not saved. A change that would make the
notes longer than the list's integration keeps, 8,192 characters for Google Tasks, is not sent.
:::

## 🧩 What Each List Can Do

What a list takes is up to its integration: Local To-do takes everything, while a shopping list may
keep no dates or notes. The card offers only what the list takes, so nothing is typed into a field
the list would throw away.

```yaml
todo_lists:
  - todo.chores # Local To-do: dates, times and notes
  - todo.shopping_list # titles alone
```

| The list takes                | What the card offers                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| New items                     | **+**, a list's add row and the add form; a list that takes new items but no changes says **Add only** |
| Changes                       | The circle, [editing in place](#editing-in-place), and renaming in a to-do's details                   |
| Deleting                      | **Delete** in a to-do's details, and **Clear** for completed to-dos                                    |
| Reordering                    | [Dragging](#drag-drop) a to-do among the list's to-dos without a due date                              |
| Due dates, or dates and times | A due date in the add row, the add form and the details, and a time where the list keeps one           |
| Notes                         | **Notes** in the add row, a row edited in place, the add form and the details                          |

- A list that takes none of them shows its to-dos read only, with a thinner circle and **Read
  only** beside its name.
- What a to-do brings with it is always shown, even where the list cannot change it, such as a
  due date on a list that takes none.
- A list's page in the [visual editor](/features/editor#to-do-lists) lists what it takes, under
  **What This List Can Do**.

::: details When a List Is Unavailable
A list Home Assistant reports as unavailable leaves the calendar days, Today, Scheduled and every
count, and the add form leaves it out. The sidebar's Lists mode, All and the list's own page keep
what it last showed, read only, its name marked **Unavailable**. It comes back as it is once Home
Assistant has it again.
:::

::: details Checking What a List Declares
Find the list in **Settings → Tools → States** and read its `supported_features` attribute: 1 is
adding, 2 deleting, 4 changing, 8 reordering, which [dragging](#drag-drop) uses, 16 due dates, 32
due dates with a time and 64 notes, added together, so 127 is everything Local To-do takes. A list
without the attribute declares none of them.
:::

::: details When a Change Arrives Late
A change made in another app reaches Home Assistant as often as the list's integration asks for
it, which for some cloud services is every few minutes or less often. Until then the card shows the
list as Home Assistant last had it, and a change made on the card may read
[**Not confirmed yet**](#checking-off-editing).
:::

## 🔀 Moving a To-do

To move a to-do to another list, pick that list under **To-do list** in its details, then
**Save**, or [drag it onto the list](#drag-drop) in the To-dos view. The card adds the to-do to
the new list, and deletes it from the old one only once the new list shows the copy. It works
between any two lists whose integrations can add and delete.

- The copy keeps the title, the due date and time, and the notes, as far as the new list keeps
  them: a list without times keeps the day, and one without dates or notes drops them. Before
  **Save**, the details say what the new list won't keep. Other changes made at the same time go
  to the copy.
- Details Home Assistant doesn't show, such as subtasks or priority, may not carry over.
- Only open to-dos move; a checked one says to reopen it first. Moving needs both `allow_edit` and
  `allow_delete`, and with either off a to-do's list is plain text.
- Closing the details doesn't stop a move, and the card says how it ended.
- On Todoist and Habitica, the details warn that the list may stop repeating the to-do.

::: details When a Move Stops Partway
Each step is checked before the next, and nothing is retried. Where a step can't be confirmed, the
card keeps the original, so the worst case is a copy beside it.

- **Couldn't move it. Nothing changed.** No copy was added and nothing was deleted: the to-do was
  busy or was edited elsewhere first, Home Assistant refused the copy and says why, the new list
  was still taking an earlier to-do, or the lists or the card changed first. A list counts as
  still taking a to-do added from a card on the page until the connection that added it shows that
  to-do or Home Assistant refuses it. On a list that renames what it's given, or once the page's
  connection to Home Assistant has been replaced, that can last until the page is reloaded.
- **… didn't confirm a copy.** The new list didn't show exactly one matching to-do within 15
  seconds. A copy may still appear there later, beside the original.
- **… changed during the move.** The copy changed or went, or a second matching to-do appeared.
- **It changed in … during the move.** The original was edited meanwhile, even if the edit was
  then undone, so the card kept it.
- **It's no longer in ….** The original went before the card deleted it.
- **A copy was added to … Nothing was deleted from ….** The card stopped before deleting.
- **Removing it from … wasn't confirmed.** The delete was sent, and the old list hasn't shown it
  gone, or showed it back.

Where a copy was added and the original kept, moving the original to that list again uses the copy,
if it's still there unchanged, rather than adding another. The card remembers the copy until the
page is reloaded or its connection to Home Assistant is replaced.

Home Assistant gives an added to-do no ID the card can match, and removes a to-do by its ID or by
its title. So another app or device acting in the same instant can still get in the way: a to-do
with the same title, date and notes added elsewhere can be taken for the copy, an edit made to the
original as it's deleted is lost with it, another to-do can be removed in its place, and a copy
deleted elsewhere as the original is deleted still reads as moved. The card's checks make these
unlikely, not impossible.
:::

::: details Integrations Tested

- **Local To-do**, in Home Assistant 2026.11.3: ten moves between three lists, in every
  direction, each with the copy shown within a tenth of a second. Dates, times and notes arrived
  unchanged, and titles were never rewritten.
- Other integrations weren't tested. A list that shows new to-dos slowly ends its moves with
  **didn't confirm a copy** and the original kept; whether a repeating Todoist or Habitica to-do
  keeps repeating after its original is deleted wasn't checked.
  :::

## ✋ Drag & Drop

In the [To-dos view](#the-to-dos-view) and the [sidebar](#the-sidebar)'s Lists mode, drag a to-do
up or down to put a list in your own order, or onto another list to move it there.

- **Reorder** on a list's page, on its card under **All**, or in its block in the sidebar. A line
  shows where the to-do will land. Under **Custom order** on the list's page you can reorder any
  open to-do; under **Due date**, **All**, and in the sidebar, you can reorder only undated to-dos.
  **Alphabetical** doesn't allow reordering within the list. Home Assistant saves the new custom
  order, so it is available on every device.
- **Move** by dropping a to-do on a list under **My Lists**, on another list's card under **All**,
  or on another list's block in the sidebar. The list is highlighted while the to-do is over it. If
  that list keeps everything the to-do has, it [moves](#moving-a-to-do) at once: it leaves its own
  list and shows in the new one straight away, dimmed until the move is done, and if the move stops
  partway, each list shows what it holds again and the card says why. If it would lose a due date, a
  time or notes, or the to-do repeats, its details open with that list chosen, to check before
  **Save**.
- **With a mouse**, press a to-do's title and drag it. **On a touch screen**, hold it for half a
  second until it lifts, then drag; a finger that moves straight away scrolls as usual. Near the
  top or bottom of the list or the sidebar, it scrolls.
- **With a keyboard**, press **Alt+↑** or **Alt+↓** on a to-do to pick it up. The arrow keys move
  it, **Home** and **End** take it to either end, **Space** or **Enter** drops it, and **Escape**
  puts it back. A screen reader says where it is at each step. To move a to-do to another list
  from the keyboard, use its details.

::: details When a To-do Won't Drag

- A list reorders only where its integration supports it (Local To-do and the Shopping List do).
  [Its `supported_features`](#what-each-list-can-do) includes 8 where it does. A list that doesn't
  keeps its order, and its to-dos can still be dropped on another list.
- Reordering needs `allow_edit`, and moving needs `allow_edit` and `allow_delete`
  ([Locking a Wall Tablet](#locking-a-wall-tablet)).
- Checked to-dos don't drag. Today and Scheduled keep date order, so their to-dos can only be
  dropped on a list in the rail.
- The sidebar's Today mode keeps date order and shows no lists to drop on, so nothing drags there.
  In Lists mode, a list that shows **+N more** reorders among the to-dos it shows.
- If a list's order changes on another device while the sidebar holds still, its to-dos stay where
  they are until the sidebar fills its room again, and a drop among them goes back.
- The calendar's layouts don't drag.
- If Home Assistant refuses a new order, the to-do goes back and the card says why: under the
  title in the To-dos view, under the lists in the sidebar. Nothing on screen animates, whatever the system's reduced motion setting.
  :::

## 🔎 Searching To-dos

The toolbar's [search](/features/header-toolbar#searching-the-card) finds to-dos as well as events,
by their title and their notes, so a household can check whether milk is already on a list before
adding it. A pick opens the to-do's details, where it can be checked off, edited or moved.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - todo.groceries
toolbar:
  show: true
```

| Option             | Type    | Default | Description                                                                                                    |
| ------------------ | ------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| `toolbar → search` | boolean | `true`  | The magnifier, which finds events and to-dos; on a card with a calendar, `navigation: false` takes it away too |

- **Open to-dos with a due date** are listed among the upcoming events by when they are due, the
  overdue ones first with their due in red. Undated ones follow under **No date**, in each list's
  order, and checked ones come last under **Completed**, dimmed.
  Each shows its list's name and a ring in its color.
- A list the [filter](#hiding-lists-with-the-filter) hides is not searched. **In the To-dos view**
  the magnifier finds what it finds in a layout, events and to-dos alike. Picking an event there
  returns the card to the layout last shown, or the one it starts on, at that event's day, with
  the event ringed. A card of to-do lists alone finds its to-dos.
- **Checked to-dos are found where the card shows them:** in its To-dos view's **Completed**, or on
  their days with `show_completed`. A card with neither finds open to-dos only.
- Picking a to-do closes search and highlights and focuses its row, without opening details.
  The card goes to its list in the To-dos view if offered, then falls back to the sidebar's Lists
  mode, or to the calendar day that shows it. A day that holds it only behind **+N more**, or
  in Grid inside a marker that gathers several, opens its Day Panel with the to-do highlighted
  there. A completed result is revealed in the list too. Pressing or typing anything before it
  appears lets the pick go, so focus stays where you put it.
  The sidebar returns to its usual rows when the highlight ends or you open search again.
  One that can't appear in any of these places leaves focus on the search button. One deleted
  elsewhere in the meantime is announced as no longer available.
- Checked to-dos are listed by when they were checked, where Home Assistant says, from 2025.12;
  the others follow in their lists' order.
- A list's name is shown, never searched: "groceries" finds a to-do that says groceries, not
  every to-do on the Groceries list.

## 🙈 Hiding Lists With the Filter

The toolbar's [calendar filter](/features/header-toolbar#showing-hiding-calendars) lists the to-do
lists after the calendars, so each viewer can hide a list from the card on their device, such as
groceries on a wall tablet. A list that [belongs to a calendar](#linking-a-list-to-a-calendar)
shares that calendar's chip instead, so each person is one chip.

```yaml
toolbar:
  show: true
  legend: chips
```

- In the menu the lists have a heading of their own, **To-do lists**; as chips, a list's chip
  carries a small ring that tells it from a calendar.
- **A person's chip**, a calendar with the lists linked to it, carries the ring too. A press hides
  the person, their events and their to-dos, and another shows them all again; one partly shown is
  shown in full. The chip's tint follows their events. Its ring is open while they show in full,
  half filled ◐ while they are partly shown, whichever part is hidden, and gray while they are
  hidden.
- **One without the other** is in the filter's menu: the button beside a person opens their
  **Calendar** and each of their lists by name, **To-dos** for a list named as the person is. It
  opens by itself while the person is partly shown, and their checkbox carries a dash. On a card
  with a person's chip, the filter's button stays beside the chips, so the menu is one press away
  at every width.
- Hiding a list takes it out of the calendar's days, the sidebar and the
  [To-dos view](#the-to-dos-view), and out of every count, the sidebar button's overdue dot among
  them. Search leaves it out, and **+**, a day's add and a to-do's **Move** don't offer it.
- **On a card that [assigns to-dos](#assignees-priority), each to-do follows its people too.** A
  to-do on a shared list shows while that list's chip is on and nobody is assigned it, or one of
  its assignees' chips is on: Ben's chip off hides _Take out recycling_, his alone, and keeps
  _Buy batteries_, which Anna has too, with Ben's face still on it. A shared space's chip off hides
  its whole list, assigned to-dos included, and a list the people's chips emptied reads as
  filtered, not done. [Only](/features/header-toolbar#showing-one-person-with-only) shows one
  person's to-dos on every list.
- With every list hidden, the sidebar and the To-dos view say so, and **Show Lists** brings them
  all back while hidden calendars stay hidden.
- A list that [hides while empty](#hiding-an-empty-list) keeps its place here, empty or not.
- **Show all**, **Hide all** and the toolbar's reset cover the lists as well.

::: details When a List Keeps a Chip of Its Own

- A list linked to a calendar with no chip here, one
  [left out of the filter](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) or one its
  visibility conditions hide from this viewer, keeps a chip of its own, and so does a list in a
  calendar's lane through `lane` alone.
- A calendar that [starts hidden](/features/header-toolbar#starting-a-calendar-hidden) hides only
  its events at first: its person starts partly shown, their to-dos on the days.
- Each calendar and list is still hidden on its own, so a device keeps what it hid before a list
  was linked, its person drawn partly shown.

:::

## 🖥️ Opening the Card Full Size

A card with lists opens [full size](/features/actions#opening-the-card-full-size) with its lists as
it shows them: on the To-dos view where it shows that, with its sidebar open where it is, and the
same lists hidden.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
tap_action:
  action: overlay
```

- Its lists and `todos:`, locks included, are the card's own. `todo_lists` and `todos` under
  `overlay` change nothing there, so the full-size card adds no list and allows nothing the card
  does not. Its sidebar button is its toolbar's, as its other controls are: `overlay → toolbar →
todos` turns it off or on there.
- `overlay → view` names a layout. `todos`, or anything else, opens Grid with a warning in the
  browser's console; it starts on To-dos only where the card shows them.
- It offers To-dos where the card does, or where `todos → view_in: full_size` keeps the view for it,
  unless `overlay → toolbar → view_switcher_layouts` says otherwise.
- Its sidebar docks where the full-size card has room for one, which on a phone, where it fills the
  screen, it has not.
- A check-off made there is the card's, and nothing chosen there is kept. Its add form opens on the
  mode the card's would open on.

## 🛒 A Card of To-do Lists Alone

A card with lists and no `entities` shows its lists alone, such as a shopping card.

```yaml
type: custom:calendar-card-pro
title: Shopping
todo_lists:
  - entity: todo.groceries
    name: Groceries
```

Without a toolbar, each list adds from the **+** on its card and the field on its page, and the
card draws no row above the lists unless it has a title. With a toolbar, **+** adds an item and its
magnifier [searches the lists](#searching-to-dos).

**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — every to-do option.
