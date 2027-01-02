# To-dos

Calendar Card Pro shows Home Assistant's to-do lists beside the calendars. Put each list under a
[profile](/features/people), and a card can hold both: what is planned and what needs doing.

## ☑️ Adding To-do Lists

`todo_lists` under a profile names its lists: a `todo.*` entity ID, or an entry with options of its
own, such as a name or a color. The profile is who or what the list is for, and gives it its chip,
lane, color and avatar.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_todos.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="A family wall card with a lane for each person: a to-do is checked off in the sidebar and shows as done on its day, a new one is added on Thursday, Anna's to-do is dragged into Home's lane, and the card switches to Grid and then to the To-dos view, on Scheduled and then on Home's list"></video><br>

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
      - calendar.family
    todo_lists:
      - todo.chores
      - entity: todo.groceries
        name: Groceries
        show_in_calendar: false
```

- The card shows its lists in profile order, each profile's lists in the order written.
- An entry that names no `todo.*` entity is left out. A list sits under one profile on a card: a
  later profile that names it again leaves it out.
- A card with a list never hides itself with
  [`hide_when_empty`](/features/event-content#hiding-the-card-when-empty), since its lists are
  always something to show. The visual editor holds that switch back on such a card.
- `show_in_calendar: false` keeps a list's dated to-dos off [calendar days](#on-calendar-days),
  for a list such as groceries that has no dates worth showing there.
- `hide_when_empty: true` takes a list off the card while it has no open to-dos, and **+** still
  adds to it. See [Hiding an Empty List](#hiding-an-empty-list).
- A list without `color` takes its profile's, and where the profile has none, one from the card's
  own palette, chosen to stand apart from the calendars' colors and from the other lists' colors.
- A list's circles stay at least 3:1 against what they are drawn on in Home Assistant's default
  light and dark themes, as a control's outline should, at rest and under any wash in another
  color. So they draw its color mixed a little toward the text color: darker on a light theme,
  lighter on a dark one. While you point at or press a circle, it and its row light up in the
  list's own color, and there it keeps at least 2:1: holding 3:1 would take a tint too faint to
  show the list's color. A color you set stays as written on the list's dot, name and lane.
- A list's dot has a thin rim of its color mixed toward the text color, so a white dot shows on a
  light theme and a black or navy one on a dark theme. A list in white, black or a gray is named in
  a shade closer to the text color, so its name stays readable on a card of its own lightness.
- A list carries its profile's [avatar](#showing-whose-list-it-is) and a label of its own, such as
  an icon, in place of its dot.
- A to-do's time is written as the card writes an event's, wherever it shows: in the clock
  `time_24h` sets, with two-digit hours where the layout on screen has
  [`time_two_digit_hours`](/features/event-content#time-location-information) on. A to-do at 8:00
  reads **8:00** on its day, in the sidebar, in the To-dos view and in its details alike.
- In the [visual editor](/features/editor#to-do-lists), a profile's **Add a calendar or list** puts a
  list under it, and each list's page sets its name, color, avatar, label, text size and calendar days.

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

A list draws its profile's avatar, such as Anna's picture, so her chores carry the face her events
do, and a `label` of its own after it, such as a broom for chores. Together they take the list's
dot's place wherever the list is named, and lead each of its to-dos' titles wherever they sit among
events.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
    todo_lists:
      - entity: todo.anna_chores
        label: mdi:broom
  - name: Home
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        show_avatar: false
        label: Household
        label_type: tag
```

| Option                          | Type           | Default              | Description                                                                                                                        |
| ------------------------------- | -------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `todo_lists → show_avatar`      | boolean        | `true`               | Whether its profile's avatar leads the list and its to-dos' titles, before its own label                                           |
| `todo_lists → label`            | string or list | -                    | What stands for the list after the avatar, read as a calendar's [`label`](/features/core-settings#choosing-how-a-label-is-read) is |
| `todo_lists → label_type`       | string         | derived from `label` | Forces how `label` is read: `none`, `text`, `icon`, `image` or `tag`                                                               |
| `todo_lists → label_icon_color` | string         | -                    | The color of an icon label                                                                                                         |

- The avatar, [where the card draws one](/features/people#avatars-before-a-title), is the profile's: its person's picture, else its initials, or the
  picture, icon, emoji or letters its `avatar` writes; see
  [Name, Color & Avatar](/features/people#name-color-avatar).
  `show_avatar: false` leaves it out for this list alone, and hides an assignee's face only where
  that profile alone is assigned.
- `label` takes what a calendar's does: text, a tag, an emoji, an icon such as `mdi:broom`, a
  picture's address, or a list of those, each drawn in turn. `home-assistant` follows the icon Home
  Assistant holds for the profile's first calendar, else for its first list.
- A profile that is one list alone, with no calendar, avatar or person of its own and the list's
  name, draws no avatar before it, since its initials would only repeat the list's name.
- Avatar and label stand in the dot's place in the [sidebar](#the-sidebar)'s headers, on the
  [To-dos view](#the-to-dos-view)'s cards, in its rail, over a list's own page and over
  Completed's groups. A to-do's details and the add form name the list by its dot, as they name a
  calendar.
- They lead a to-do's title on [calendar days](#on-calendar-days) in every layout, completed to-dos
  included. Where rows of several lists share one queue, each row names its list instead: after
  its title in a profile's block, and under it in the sidebar's Today; see
  [A Profile With Several Lists](#a-profile-with-several-lists).
- A picture is drawn round, at the text's height beside a title, or at the profile's
  `avatar_size`.
- On a day without lanes, an assigned to-do's assignees take the avatar's place, one drawn exactly
  as the avatar is and several overlapping; see
  [Assignees & Priority](#assignees-priority).

::: details In a Lane
In List and Columns, a to-do in a [lane](#in-a-profiles-lane) its profile holds alone leaves its
avatar to the lane's header, as an event does, and keeps its own label. In a lane several profiles
share, each to-do keeps its avatar and label. Grid draws no lane header, so its pills and markers
keep both.
:::

### Putting a List With a Calendar

A list under the same profile as a calendar goes with it: Anna's chores take her color, avatar,
lane, chip and Who Sees It, so they stand beside her events and hide with them, with nothing
written twice. A list no one person fits, such as the household's, takes a profile of its own.

```yaml
type: custom:calendar-card-pro
config_version: 7
lanes: true
profiles:
  - name: Anna
    person: person.anna
    color: '#e91e63'
    calendars:
      - calendar.anna
    todo_lists:
      - todo.anna_chores
  - name: Home
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        text_scale: 0.9
```

| Option                    | Type   | Default               | Description                                                                   |
| ------------------------- | ------ | --------------------- | ----------------------------------------------------------------------------- |
| `todo_lists → color`      | string | the profile's `color` | The list's own color for its circles, dot and name; unset, its profile's      |
| `todo_lists → text_scale` | number | `1`                   | How large its to-dos draw on calendar days, as a multiple of the card's sizes |

- **Color:** the profile's `color`, where the list sets none, so Anna's events and to-dos match. A
  calendar's own `color` is that calendar's alone, and a profile written without a color draws an
  [Automatic one](/features/people#name-color-avatar).
- **Avatar:** the profile's, before the list's own label; see
  [Showing Whose List It Is](#showing-whose-list-it-is).
- **Lane:** the profile's [lane](#in-a-profiles-lane), so the to-dos stand among its events.
- **Filter:** the profile's chip in the [filter](#hiding-lists-with-the-filter), so one press shows
  or hides Anna, her events and her to-dos.
- **Who sees it:** the profile's [conditions](#showing-a-list-under-conditions).
- **Text size** is the list's own. `text_scale` sizes its to-dos on calendar days, a wide month
  giving them as many lines as an event at that size, and the calendars' `text_scale` leaves them
  as they are. The sidebar and the To-dos view keep their own sizes.
- A list sits under one profile on a card, and every profile can be assigned its to-dos, whoever's
  list it is; see [Assignees & Priority](#assignees-priority).
- In the visual editor, a list moves to another profile with **Move & Copy**; see
  [A Profile's Lists](/features/people#a-profiles-lists).

### Showing a List Under Conditions

A list shows under its profile's `visibility`: Home Assistant conditions that show the profile's
calendars, lists, chip and lane only while they hold, as for a
[calendar](/features/core-settings#showing-a-calendar-under-conditions), so one card can show each
person their own to-dos.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Anna
    visibility:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a
    calendars:
      - calendar.anna
    todo_lists:
      - todo.anna_chores
  - name: Groceries
    visibility:
      - condition: screen
        media_query: '(min-width: 1024px)'
    todo_lists:
      - todo.groceries
```

| Option                  | Type | Default | Description                                                                                        |
| ----------------------- | ---- | ------- | -------------------------------------------------------------------------------------------------- |
| `profiles → visibility` | list | -       | Home Assistant visibility conditions. Its calendars, lists, chip and lane show only while all hold |

- **A hidden list is off the card** for that viewer: off the calendar's days, the sidebar, the
  [To-dos view](#the-to-dos-view), search, every count, the filter and its lanes, and nothing adds
  to it, checks it off or changes it.
- **A list has no conditions of its own.** To show one list to fewer people than its profile's
  calendars, give it a profile of its own with the conditions it needs.
- A condition that names no entity, such as `state`, reads each calendar and list it is judged
  for: a list's state is its number of open to-dos. A list hidden that way is off **+** as well; to
  hide an empty list and still add to it, use [`hide_when_empty`](#hiding-an-empty-list).
- **Where every list is hidden**, the card has no sidebar, sidebar button or To-dos view for that
  viewer, and a [card of lists alone](#a-card-of-to-do-lists-alone) hides. If keyboard focus was
  in the To-dos view, it moves to the selected layout in the switcher, or to the card itself if
  there is no switcher.
- The conditions take the shapes Home Assistant's own Visibility tab writes, and are judged as a
  calendar's are; while you edit the card every list shows.
- In the visual editor, **Who Sees It** on the profile's page holds them, in Home Assistant's own
  Visibility editor; see [Who Sees a Profile](/features/people#who-sees-a-profile).
- Conditions tidy a shared card and keep nothing private, as
  [for a calendar](/features/core-settings#showing-a-calendar-under-conditions): the card still
  loads the list, so it comes back the moment a condition changes.

### Hiding an Empty List

`hide_when_empty` takes a list off the card while it has no open to-dos, so lists that are often
empty, such as groceries, take no room until there is something on them. **+** and the To-dos view's Completed still offer the
list, and its first new to-do brings it back.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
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
  and a [lane](#in-a-profiles-lane) of lists alone. Today and every count have nothing of it to
  show anyway.
- **The first add brings it back.** Pick it in **+**, add a to-do, and the list returns as soon as
  Home Assistant sends the to-do back. **+** starts on a list the card shows, so pick the empty one
  by name; where every list **+** offers is hidden empty, it starts on the first of them.
- **The [filter](#hiding-lists-with-the-filter) keeps it**, so a list you hid there by hand stays
  hidden and can be shown again, whether or not it is empty.
- **Still loading, failed or unavailable is not empty.** Such a list shows what it always shows
  until Home Assistant sends its to-dos.
- **[Conditions](#showing-a-list-under-conditions) win.** A list its profile's `visibility` hides
  stays off the card for that viewer, **+** included, and an add is checked against them again as
  it is sent.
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
config_version: 7
profiles:
  - name: Family
    calendars:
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

- An open to-do on a past day is never dimmed as a past event is. It stays as bright as any open
  to-do, and its title takes the overdue color, the same in every layout. A checked-off to-do looks
  done on any day: its title fainter, its avatar gray, as a hidden chip's is, and its circle and
  check in a softer shade of its list's color. Sidebar and To-dos view rows show completed to-dos
  the same way. Screen readers still hear an overdue to-do as **Overdue**, and a checked-off one
  as checked or **Completed**.
- A to-do with a date alone comes after the day's all-day events; one with a time sits at that
  time, after an event that starts the same minute. Events never move to make room, and under
  `event_order: latest_first` the to-dos run latest first, as the events do.
- A list's [avatar and label](#showing-whose-list-it-is) lead its to-dos' titles, as they lead a
  calendar's events'. Every layout draws a to-do's title in the weight of its events' titles: a wide
  month's line and a Grid pill or marker as much as a List or Columns row.
- In List and Columns a to-do's row is drawn as an event's row is: as tall as its text, its title
  in the event title's weight and `event_color`, its time on a line of its own after the event's
  clock, in `time_color`. Its time follows `time_24h`, `time_two_digit_hours`, `time_position`,
  `time_max_lines` and `event_icon_vertical_alignment` as an event's does, and `show_time: false`
  leaves it out as it leaves out an event's. A title too long for its row follows
  `title_max_lines`, or keeps to one line and scrolls with
  [`scroll_long_titles`](/features/event-content#scrolling-long-titles), as an event's does. Its
  circle stands where an event's colored bar stands, with room between the circle and the title
  even at larger text sizes. With its time under its title, its text sits in its row as an event's
  sits in its box, so between two events it keeps about as much room above its title as below its
  time. The day's panel and a narrow month's list under its weeks draw their to-dos the same way,
  each to-do's time at the end of its title's line, where those events put theirs.
- In List and Columns, with lanes or without, where events are untinted, the highlight under a
  mouse, a press and the keyboard's focus ring start just before a to-do's circle, however large
  the event font draws it, and before an event's colored bar too, so the circle and the bar sit
  inside them and a day's highlights line up. Every corner of a highlight is round, also where
  events touch. In Columns a highlight stops short of a day separator, and where `day_spacing`
  leaves no room beside a wide one an event's starts at its edge. A to-do's always holds its
  circle, and where the circle itself meets the separator it is drawn as with tinted events. So
  are the highlights of a day after a separator where `day_spacing` or the separator's width is a
  percentage. With `event_background_opacity`
  above 0, highlights stay as they were: a tinted event's is its tinted box, which already holds
  its bar.
- List and Columns show every to-do of a day beside all of its events, as many as the day holds,
  and never a **+N more**: their days grow to fit.
- Month gives to-dos the lines a day's events leave free. What does not fit joins the day's
  **+N more**, which names events and to-dos apart; a day whose events fill its lines exactly gives
  its last line to **+N more**, counting the event it held with the to-dos. In Wide Month, the
  [first open timed to-do can take the first timed line](/features/month-view#bars-lines) if it fits
  on one line, is due earlier, and no line is free. While a check-off or a
  reopen can still be taken back, no line moves: the overdue count keeps its line, empty, when its
  last to-do is checked off, and one a reopen brings back is shown after the date, until Home
  Assistant has the change. Narrower, each to-do adds a segment in its list's color to the bar under its day's
  date, in the order the day's list below the month shows it, as an event adds one in its
  calendar's color; a completed to-do counts while `show_completed` keeps it, and an overdue one
  on the day it was due.
- Grid puts a to-do with a date alone in the all-day band, in a row its all-day events leave free,
  as tall as the band's banners so the band keeps its height, and one with a time at that time,
  lined up with an event starting then. It shares the width with events and other to-dos at that
  time [as events do](/features/grid-view#overlapping-events), within its lane on a card with
  lanes, and shows its circle alone where a narrow day or lane leaves an event's title no room
  beside it. What more than `max_simultaneous_events` leaves out is counted in the narrow **+N** strip
  beside them, which opens the day's panel. A to-do outside the hours Grid shows, or one with a
  date alone the band has no row for, is counted in the day's **+N more** in the all-day band, with
  the all-day events it has no row for, and opens the panel too; it takes the lowest row the day
  leaves free, or its last, as Month's takes a day's last line. Where the band has no row for today's overdue count, Grid puts the count beside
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
  Escape or Home Assistant's Back returns to the day. A to-do timed earlier today stays on today
  and isn't overdue: List and Columns write **9:00 has passed** under its title, Wide Month shows it
  as any to-do with its time after the title, and Grid by where it sits on the hours. Open the row to read the full wording in its
  details.
- On a folded compact List, `compact_events_to_show` counts a day's to-do rows with its events, in
  the order they are drawn, and `compact_days_to_show` counts a day of to-dos alone as a day; see
  [Compact Mode & Event Limits](/features/list-view#compact-mode-event-limits).
- The circle [checks a to-do off](#checking-off-editing), and its title opens its details; in the
  day's panel, both leave the panel open. On Month's and Grid's narrow lines, a mouse click on the
  ring checks the to-do off, and any other press, a finger's on the ring included, opens its
  details, where the ring beside its title checks it off. Where Grid shows the circle alone, a mouse
  opens the to-do from the sidebar or the To-dos view. A list hidden with the
  [filter](#hiding-lists-with-the-filter) leaves the days too.

::: details When a To-do Is Not on Its Day
A to-do shows on a day only with a due date, from a list without `show_in_calendar: false`, on a
day the card shows. A compact card that is folded adds a day for to-dos alone no later than the last
day its events reach, and hides what its limits leave out until it is unfolded. On a card that draws
[lanes](#in-a-profiles-lane), a list in no lane shows on no day. With
`show_completed: false`, a checked to-do stays on its day for the 3 seconds it can be taken back,
then leaves. The overdue count on today covers every list, including those kept off the days.

On lists that store dates, a due at exactly `23:59:59` in the card's
[time zone](/features/start-date-offset#which-time-zone-the-card-uses) is shown as a date without
a time because some lists use that timestamp to mean the whole day.

In Grid, a to-do is counted in its day's **+N more** rather than drawn when its time is outside the
hours Grid shows, or when the all-day band is full for a to-do with a date alone. One at the same
time as more than `max_simultaneous_events` allows is counted in the **+N** strip there, before any
event is. Where the
band's last row is an all-day event's and the day needs it for its **+N more**, that event is
counted there too.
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
config_version: 7
profiles:
  - name: Family
    calendars:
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

### In a Profile's Lane

On a card with [calendar lanes](/features/lanes), each list's dated to-dos stand in its profile's
lane, so Anna's chores stand beside Anna's events, and a list whose profile holds no calendar, such
as the household's, has a lane of its own.

```yaml
type: custom:calendar-card-pro
config_version: 7
lanes: true
profiles:
  - name: Anna
    calendars:
      - calendar.anna
    todo_lists:
      - todo.anna_chores
  - name: Ben
    calendars:
      - calendar.ben
  - name: Household
    avatar: mdi:home
    todo_lists:
      - todo.household
  - name: Shopping
    lane: false
    todo_lists:
      - todo.groceries
```

| Option            | Type            | Default      | Description                                                                                                        |
| ----------------- | --------------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `profiles → lane` | string or false | its own lane | Another profile's `id` to share its lane, a name several profiles share, or `false` to keep its lists out of lanes |

- A lane that holds lists and no calendar, such as Household's, comes after the calendars' lanes.
  Its header shows the profile's avatar and name, and the
  [filter](#hiding-lists-with-the-filter) drops it once it hides each of its lists.
- `lane` naming another profile's `id` puts the profile's calendars and lists in that profile's
  lane, and the same name written on several profiles gives them one lane between them; see
  [One Lane for Several Calendars](/features/lanes#one-lane-for-several-calendars).
- In a lane its profile holds alone, the header carries the avatar and the to-dos leave theirs out.
  In a lane several profiles share, each to-do keeps its own avatar and label, so Ben's to-dos
  there still read as Ben's.
- In List and Columns the list's to-dos sit among that lane's events, by time. In Grid, a to-do
  with a time is drawn in that lane's part of the day; one with a date alone stays in the all-day
  band, which the lanes share.
- `lane: false` keeps the profile's lists out of the lanes, and its calendars in a lane of their
  own. Such a list is on no day while the card draws lanes, and nothing counts it there. It stays in
  the sidebar and the To-dos view, and the overdue count on today's date still counts it. In the
  visual editor, **Show on Calendar Days** says so under its switch, naming the layouts that draw
  lanes. The switch keeps its meaning, so a layout that draws no lanes still shows the list.

With [`day_tap_action: add-event`](/features/actions#tapping-a-day-to-add-an-event), a tap in a
lane of lists alone adds a to-do to its list instead of an event: the add form opens on **To-do**,
on the lane's first list, due on the day tapped. In Grid it is due at the quarter hour tapped on any
list you pick that keeps times. `add-event` in `tap_action` or `hold_action` does the same in the
lane.

- Where several lists share the lane, the form starts on the first one the
  [filter](#hiding-lists-with-the-filter) shows, and its list picker offers the others.
- **Event | To-do** is there where the card can add events too, and switching to **Event** adds
  the event where a tap outside the lanes would. A tap in the lane remembers no mode.
- [Drawing a length](/features/actions#drawing-an-event-in-grid-view) in the lane in Grid opens the
  form on **Event**, and its **To-do** adds to the lane's list, due where the length starts.
- A lane that holds a calendar opens the form a tap opens anywhere else, even one that holds a
  list's to-dos.
- Where none of the lane's lists can take a new to-do, a tap there adds as it would anywhere else.

## 🗂️ The Sidebar

The sidebar sits beside the calendar and shows each list's next to-dos at a glance, so a family
sees what needs doing without leaving the month. It docks at the start of the card wherever the
calendar keeps its layout beside it, from 720 px wide. Columns and Grid may show fewer days there,
as on a narrower card, and a month shows its [narrow form](/features/month-view#the-narrow-month)
where its days would be too narrow beside it, and its wide form again once the sidebar closes.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
      - calendar.family
    todo_lists:
      - todo.chores
      - todo.groceries
view: month
todos:
  sidebar: open
```

| Option                          | Type    | Default | Description                                                                                         |
| ------------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------- |
| `todos → sidebar`               | string  | `auto`  | How it starts where it fits: `auto`, `open` or `closed`                                             |
| `todos → sidebar_mode`          | string  | `lists` | The mode it starts in: `lists` or `today`                                                           |
| `todos → sidebar_min_rows`      | number  | `1`     | The fewest rows each list, or Overdue and Coming Up, keeps before the sidebar scrolls, from 1 to 10 |
| `todos → sidebar_list_switcher` | boolean | `false` | Whether Lists has a row to show one list at a time; see [The List Switcher](#the-list-switcher)     |
| `toolbar → todos`               | boolean | `true`  | The sidebar button, first in the toolbar, which shows or hides the sidebar for each viewer          |

Where the sidebar fits, it starts the same way with or without a toolbar: Automatic (the default)
opens it, except on a Month card under about 1,000 px, and beside Columns or Grid where they would
drop below three days beside it, such as a week of columns under about 760 px; authors can choose
Open or Closed instead. A
toolbar adds the sidebar button, so each viewer can change it, and their device remembers. The
[To-dos view](#the-to-dos-view)'s rail opens and closes with it, as one.

The sidebar and the To-dos view leave room between the check circle and the title at larger text
sizes.

- **Today** shows what is **Overdue** from earlier days, what is due **Today**, and what is
  **Coming Up** in the week ahead, or **Tomorrow** when that is all it holds. A to-do timed earlier
  today stays under Today with **9:00 has passed**, as in the To-dos view. Today mode is offered
  once a list keeps due dates or holds a dated to-do. Where its rows come from two or more lists,
  each names its list under its title, after its due, as in
  [A Profile With Several Lists](#a-profile-with-several-lists).
- **Lists** shows a block for each list, or one for each
  [profile with several lists](#a-profile-with-several-lists), overdue to-dos first, then by due date, then the undated
  ones in the list's own order, each with a short due word such as **Fri**, and its time within the
  week, such as **Tomorrow, 15:00**. In Default, an overdue to-do says its day too, **Overdue, Wed 2**,
  under its title where rows take two lines, and beside it where the title keeps its room; a
  sidebar too narrow for that keeps **Overdue** alone, and so does Compact. In a sidebar too narrow
  for a title to keep about 110 px beside the widest due, list name and faces, every row takes two
  lines, with those on the line under its title; a wider sidebar keeps one line a row.
- Switching between Today and Lists slides the new sidebar content, headings included, in from the
  side of the tab you chose. The tabs stay put. Nothing moves when the system
  asks for less motion or when you open a to-do from a search result.
- On a touchscreen, swipe sideways across the sidebar to switch modes, or, with the
  [List Switcher](#the-list-switcher), to move on through the lists. Swipe up or down to scroll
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

### The List Switcher

With several lists, each gets only a row or two of the sidebar. `sidebar_list_switcher` adds a row of
avatars above them, so one press shows the whole shopping list while the calendar stays beside it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_list_switcher.mp4#t=0.001" width="800" height="389" loop muted playsinline controls preload="auto" aria-label="A wide card with the to-do sidebar beside three days in Columns: under Lists, a row of avatars for All, Anna, Ben, Household and Shopping stands above the lists, each cut to one to-do; a tap on Shopping shows its five to-dos alone and grays the other avatars, a swipe across the sidebar moves to Household's five, and a tap on All brings every list back"></video><br>

Shopping alone, a swipe to Household, and **All** to bring every list back.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
      - calendar.family
  - name: Groceries
    avatar: mdi:cart
    todo_lists:
      - todo.groceries
  - name: Anna
    person: person.anna
    todo_lists:
      - todo.anna_errands
      - todo.anna_school
view: month
todos:
  sidebar: open
  sidebar_list_switcher: true
```

- **All** comes first and shows every list, as the sidebar does without the row. Each list follows
  with its profile's avatar, its name and its number of open to-dos, with an orange dot ahead of the
  number where any is overdue.
- **Press an avatar** to see that list alone, with every to-do in it; a long list scrolls. The
  other avatars gray out, their dots with them, and the list's title makes way for to-dos: its **+** moves up beside
  **Today** and **Lists**. Press the avatar again, or **All**, to bring every list back.
- **An avatar shows one list alone** in the sidebar and leaves the calendar as it is, while a
  [chip](/features/header-toolbar#showing-hiding-calendars) hides a profile on the whole card.
- **Open in To-dos**, after the last to-do, opens the same list in the
  [To-dos view](#the-to-dos-view), on a card that has one.
- **On a touchscreen, a swipe moves one step** along **Today**, **All** and then each list, and back,
  stopping at either end. A swipe on the avatars scrolls them, where there are more than fit.
- **A [profile with several lists](#a-profile-with-several-lists)** has one avatar, which shows each
  of its lists as a tile of its own: see
  [Each List on Its Own](#each-list-on-its-own). Where one profile holds every list, each list has
  its own label or initials instead, since the same face would not tell them apart.
- **Each device remembers the list shown**, as it remembers Today or Lists, and the toolbar's
  [reset button](/features/header-toolbar#resetting-the-card) brings back **All**.
- **Today**, its count and the calendar keep showing every list. A list the
  [filter](#hiding-lists-with-the-filter) hides leaves the row; if it was the one shown, the
  sidebar shows **All** until the list is back.
- The row needs two lists or more to choose from.

### A Profile With Several Lists

Where a profile holds two or more lists and another profile has a list too, the profile's lists
form one block in the sidebar and one group in the To-dos view's rail, so Anna's errands and her
chores read as Anna's, under one header. A card whose one profile holds every list stays a block
per list.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Anna
    person: person.anna
    todo_lists:
      - entity: todo.anna_errands
        name: Errands
      - entity: todo.anna_chores
        name: Chores
        label: mdi:broom
  - name: Home
    todo_lists:
      - todo.groceries
```

- **One header.** It shows the profile's avatar and name, and opens the profile in the
  [To-dos view](#the-to-dos-view) where the card offers one. Its counts add up its lists', **12+** while one of them is
  still loading or failed.
- **One +.** It asks **Which list?**, offering those of the profile's lists that take new to-dos,
  each with its avatar and label, and **Add** waits until one is picked. Where only one takes them,
  - opens on it, and where none does, the header draws no +.
- **One queue.** Dated rows come first, by due, overdue first and oldest first, a date before a
  time. Then each list's undated rows follow in the list's own order, list after list. Each list
  keeps `sidebar_min_rows` of its own rows in view, and **+N more** opens one panel with all the
  profile's to-dos.
- **Each row names its list** right after its title, in small muted text: the list's own label and
  its name, the broom and **Chores** here. In a narrow sidebar the overdue day gives way first,
  then the row takes two lines and names its list in full under its title, after its due. A screen
  reader always hears the list's name.
- **A list that cannot show its to-dos says so by name**, on a line of its own in the block, such
  as **Errands · Unavailable**.
- **Drag** reorders a list's undated rows among themselves, as in a list's own block, and moves a
  to-do dropped on another list's block. One dropped on the profile's block goes to the one list
  of it that can take the to-do, or opens its details to pick which.
- **Shown alone by the List Switcher**, the profile draws
  [a tile per list](#each-list-on-its-own) instead.
- Whether lists group is decided by who may see them, never by the
  [filter](#hiding-lists-with-the-filter) or [`hide_when_empty`](#hiding-an-empty-list), so the
  blocks keep their shape while someone filters.

In the To-dos view, **My Lists** draws such a profile as one row with its avatar, name and counts,
its lists under it and a fold control beside it; folded, it still names the list you are on. The
row opens the profile's overview, a board of its lists, whose **+** asks which list. Its counts
stand at the end of the overview's header, as on every page of the view, never beside the title. A list of the
group opens under the title **Anna · Chores**, Anna's avatar before her name and the broom before
the list's. What is folded is kept while the card is open, not on the device.

Wherever rows of several lists meet, as in the sidebar's Today and the To-dos view's Today,
Scheduled and Completed by date, each row names its list on the line under its title, after its
due and a dot, such as **Fri 4 · Chores**, or on that line alone where the row shows no due. A
title that runs long keeps the row's whole width, and the list's name is cut only where that line
runs out. Where the lists of several profiles meet, the profile's avatar leads the list's name,
Anna's before **Errands**.

### Each List on Its Own

Press a profile with several lists in the [List Switcher](#the-list-switcher), and each of its lists gets a tile,
in the order you set: Anna's errands, then her chores, as her page in the To-dos view shows them.

- **A small gray title** says the list's name, after its own label where it has one, and how many
  to-dos are open. It stays in view while its list scrolls. A list with nothing left says **All
  done** there, and one that is unavailable, read-only or add-only says so too. It keeps its size
  and gray whatever `sidebar_list_name_font_size` and `sidebar_list_name_color` are set to.
- **Overdue to-dos come first in each list**, then the others by due. The lists no longer share one
  order, which **Today** still gives you, and no row needs to name its list.
- **A list with something overdue further down** is named at the foot of the sidebar, such as
  **School ⊙ 1 ↓**, while it is out of view. Press it to go there. Of several, it names the nearest.
- **The + beside Today and Lists** still asks which list, and **Open in To-dos**, under the last
  tile, opens the profile's page.
- **Drag a to-do onto another tile** to move it to that list.
- A list hidden by the filter, or by [`hide_when_empty`](#hiding-an-empty-list), has no tile. A
  profile with one list has no title: its avatar says it.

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
page, and on the sidebar they switch between Today and Lists, or step through the
[List Switcher](#the-list-switcher).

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
config_version: 7
profiles:
  - name: Family
    calendars:
      - calendar.family
    todo_lists:
      - todo.chores
      - todo.groceries
todos:
  sidebar_density: compact
  sidebar_list_name_font_size: 15px
  sidebar_todo_color: var(--primary-text-color)
```

| Option                                | Type   | Default                       | Description                                                                                         |
| ------------------------------------- | ------ | ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `todos → sidebar_density`             | string | `default`                     | `default` or `compact`                                                                              |
| `todos → sidebar_list_name_font_size` | string | from `sidebar_density`        | Each list's name, and Today mode's headings, but not a [tile's title](#each-list-on-its-own)        |
| `todos → sidebar_list_name_color`     | string | each list's own color         | Every list's name but a [tile's title](#each-list-on-its-own); each list's rings keep its own color |
| `todos → sidebar_todo_font_size`      | string | from `sidebar_density`        | A to-do's title, and its ring                                                                       |
| `todos → sidebar_todo_color`          | string | `var(--primary-text-color)`   | An open to-do's title                                                                               |
| `todos → sidebar_secondary_font_size` | string | from `sidebar_density`        | Due words, Today mode's list names, counts and **+N more**                                          |
| `todos → sidebar_secondary_color`     | string | `var(--secondary-text-color)` | The same text                                                                                       |
| `todos → sidebar_row_height`          | string | from `sidebar_density`        | A one-line row's height, at least 24 px                                                             |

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
config_version: 7
profiles:
  - name: Family
    calendars:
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
  [a field after its to-dos](#adding-from-a-list) to add to it, and a
  [profile with several lists](#a-profile-with-several-lists) opens a board of them.
- A to-do's [notes](#notes-under-the-title) show under its title, and on All in a line or two.
- Press a to-do to [edit it where it is](#editing-in-place), and its **ⓘ** for its details.
- Under All, each list's card shows at least its next five to-dos, or all six where it holds six,
  then its own [**Add to-do**](#adding-from-a-list), and **+N more** opens the list for the rest; [`all_min_rows`](#to-dos-per-list-in-all) sets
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
- **+** adds a to-do to the list you are on, asks **Which list?** on a profile's board, or else
  adds to the first list the [filter](#hiding-lists-with-the-filter) shows that takes one, due today
  from Today and tomorrow from Scheduled. Its form opens on To-do, with
  [Event | To-do](#adding-events-to-dos) where a calendar takes new events. It is the toolbar's:
  without a toolbar there is no **+** at the top, and each list adds from the **Add to-do** on its
  card under All and on its page, and from Today's **Add to-do**.
- With a toolbar, the calendar filter is here too, as its button, and it
  [hides lists](#hiding-lists-with-the-filter) here as it does in the calendar. Under
  `legend: chips` the view still draws the button alone, so the chips never crowd its heading: before
  **+** where the calendar draws the button beside the chips or in their place, and after **+**
  where it draws the chips alone. The buttons stay where they are when you switch. While
  [Only](/features/header-toolbar#showing-one-profile-with-only) is on, a line under the heading
  says whom it shows.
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
but Overdue ends with **Add to-do**, so a to-do lands in the part of the day you add it to. A
section long enough to show **+N more** keeps **Add to-do** above it, after the to-dos it shows.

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
  **Add to-do**, wherever a list can add to it, so nothing comes or goes as the clock passes
  12:00 and 17:00.
- If a list can't load, Today names it in both the sidebar and the To-dos view, even when other
  lists still have to-dos to show. The rail leaves the failed list's count blank.
- Morning starts a to-do at 9:00, Afternoon at 12:00 and Tonight at 17:00, and once that time has
  passed, at the next full hour, so a new to-do is never overdue as it lands. A screen reader hears
  the list and the time on **Add to-do** before it opens. Once a part of the day has no full hour
  left, its **Add to-do** asks you to pick a time, which is kept even if it has passed. Any Time's
  adds a to-do due today with no time.
- Open, it shows, in a part of the day, the time, then the list. Press the list to choose another; a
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
config_version: 7
profiles:
  - name: Home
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
config_version: 7
profiles:
  - name: Home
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
config_version: 7
profiles:
  - name: Home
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

**Add to-do** follows the to-dos shown on a list's page in the To-dos view, and on its card under
All, so a to-do goes on the list in one line with no form to open. Where the list shows **+N more**, **Add
to-do** stays above it, right after the to-dos shown; a list with none shows it above **All done**. Press it and it opens under the title: a **Notes** line, then a line of
pills, **Add Date** first, which opens a menu of days, with **Cancel** and **Add** at its end.

- After the date and time come **Priority** and **Assigned to**, where the list
  [takes them](#assignees-priority), in the order the details use. A pill with nothing chosen is
  its icon alone, apart from **Add Date**; once something is chosen it says what: the day, the
  time, **High**, or the assignee's avatar and name, or several assignees' avatars. Whoever it is
  assigned to also shows at the end of the title, as on the to-do's row.
- When the pills don't fit, they stay on one line and scroll sideways; the side with more pills
  fades out. Moving through them with **Tab** brings each into view.
- The date menu offers **Today**, **Tomorrow**, **This Weekend** and **Next Week**, each with its
  date, then **Pick a Date…** for any other. **No date** takes the date away again.
- Once a day is set, **Add Time**, a clock until a time is picked, opens the times **Morning**, **Noon**, **Afternoon**,
  **Evening** and **Night** (9:00, 12:00, 15:00, 18:00 and 21:00, in the card's clock), and
  **Pick a Time…**.
- **Pick a Date…** opens the card's calendar picker on the chosen date, or on today with no date
  selected. Pick a day to set the draft's date. **Cancel** or **Escape** returns to the date
  button without changing the draft.
- **Pick a Time…** opens the card's [time picker](/features/actions#choosing-a-time). It starts at the
  time already chosen or the next full hour still on that day, else the current hour, and offers the
  minutes [`minute_step`](/features/actions#minute-steps) sets; so does the time in a to-do's details.
  **Done** takes the time as it stands. **Cancel**, **Escape** or a press outside before you changed
  anything keeps what you had before.
- It offers only what the list keeps: notes where it keeps them, a date where it keeps dates, and a
  time where it keeps times. A list that keeps a date only with a time opens the times as soon as a
  day is picked. A shopping list that keeps titles alone shows **Cancel**, **Add** and its **ⓘ**.
- **Add** adds it and closes the field back into **Add to-do**. **Return** in the title adds it and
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
- With a mouse, an **ⓘ** also shows at the end of a to-do you point at, and opens its details; the
  faces of whom the to-do is for move aside to make room for it. It stands level with the faces,
  beside the title's first line, or in Firefox at the row's middle. On a touch screen, press the
  to-do, then the **ⓘ** of the row it opens.

### Editing in Place

Press a to-do in the To-dos view to edit it where it is, as you add one: its title, its notes, its
date and time, its priority and whom it is assigned to, with no form to open and nothing to save. The row opens with the cursor where you
pressed, in the title or the notes, and the date's menu opens when you press its date.

- The pills use the list's accent. An overdue date keeps the overdue word's color and
  uses the overdue accent for its fill and open-menu ring, in the add row too.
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
config_version: 7
profiles:
  - name: Family
    calendars:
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
config_version: 7
profiles:
  - name: Family
    calendars:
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

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_add_todo.png" alt="A wide grid beside the to-do sidebar with the add form open on To-do next to Thursday: Buy flowers, due tomorrow at 9:00 on Anna's list, with Priority and Assigned to below, and the same to-do already drawn on Thursday at 9 with Anna's face"><br>

Thursday pressed at 9:00 in Grid, then **To-do**: the to-do stands on its day while you type.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
      - calendar.family
    todo_lists:
      - todo.chores
toolbar:
  show: true
day_tap_action:
  action: add-event
```

- **+** is named **Add** where it adds both, **Add event** where no list takes a new to-do, and
  **Add to-do** where no calendar takes a new event; then it opens the to-do form alone.
- With `day_tap_action: add-event`, a pressed day opens the same form in every layout, as do the Day
  List's header and the Day Panel's **+**. So does a press on the card with `add-event` in
  `tap_action` or `hold_action`.
- In Grid, a pressed hour dates the to-do too: press Thursday at 16:00, switch to **To-do**, and it
  is due then, on a list that keeps times. A press on a day's date or in the all-day band gives it
  the day alone. [Drawing a length](/features/actions#drawing-an-event-in-grid-view) offers both
  too: the to-do is due where the length starts, and the length waits on **Event**.
- While that form shows **To-do**, the grid draws the to-do on its day, at its time if it has one,
  wherever it would draw it once added, and moves it as you change its date, time or list. With no
  due date, or due on a day the grid does not show, there is nothing to draw.
- Switching keeps the title, the notes and a day you chose: the event's start day becomes the
  to-do's due day, and back. Each keeps the rest of its form, such as the event's times and the
  to-do's time.
- The form opens on **Event** the first time, then on whichever you last added with on this
  device. When both can be added, a press in Grid opens it on **Event**, except a tap in a
  [lane of lists alone](#in-a-profiles-lane), and changes nothing about what **+** opens on. From
  the [To-dos view](#the-to-dos-view) it opens on **To-do**.
- A new to-do goes on the first list the filter shows that keeps dates. From **+** it starts with
  no due date, so a to-do with only a title takes one press; from a pressed day it is due that
  day. Pick another list the filter shows in the form; one that cannot keep a
  date, notes or a time says so, and keeps them in the form for a list that can. With every list
  hidden, the form adds events alone.
- Turning on **Time**, here or in a to-do's details, starts it at the next full hour where that is
  still on the to-do's due day, and otherwise at the current hour, as an event's time does when
  **All day** turns off. A list that requires a time has no switch; its time starts the same way.
- A date or a time switched on and left empty says **Required**, and **Add** or **Save** waits for
  it to be filled or switched off, so emptying one never removes the due by accident.

::: details Where Only Events Are Added
A toolbar button of your own that runs `add-event` adds an event only. While the card is edited,
nothing adds. In the
[full-size card](/features/header-toolbar#opening-the-card-full-size), the form opens on the mode
the card it came from would open on, Grid's days aside, and what you add with there is not
remembered.
:::

## ✅ Checking Off & Editing

Press a to-do's circle to check it off, and press it again within 3 seconds to take that back:
only then is it sent to Home Assistant. A completed to-do has a check inside its circle, and its title,
avatar and circle fade. A checked to-do stays where it is until the list has been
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
- A to-do's details read top to bottom as Reminders does. The title and the notes share one tile,
  the list's color down its side, with the ring that checks the to-do off on the title's first line.
  Then comes the due, as one tile that says its day and time as an event's does, such as
  **Tomorrow, 13:00**, then **List**, with the list's dot and name, then
  [**Priority** and **Assigned to**](#assignees-priority) where the list takes them, each a tile
  of its own that leads with an icon, its name at the start and its value at the end. **Delete**
  stays at the foot. The add form takes the same order, without the ring.
- A web address in the notes is a link, which opens in a new tab. Press anywhere beside it to edit the
  notes; with the keyboard, press the **Edit** button that shows once **Tab** reaches it.
- A due already set, from a pressed day or in Details, is that one tile: press it to change the
  date or the time, and press the due at the foot of what opens to fold it again; folding saves
  nothing. It opens by itself where a list requires a time that is missing or that the form
  started for you. On a read-only list it only says the due. In the add form without one, turn on **Due date**. The date opens the same
  calendar picker as an event's. The date field follows your Home Assistant profile's date
  format. Picking a day changes only the draft; **Add** or **Save** writes it. Time is still a
  separate field, and you can turn **Due date** off to leave the to-do undated.
- In a to-do's details, the ring beside its title checks it off or reopens it, with the same 3
  seconds to take that back. Where the list records when it was completed, a line under the title
  and notes says when, such as **Completed today, 9:12**.
- In the [To-dos view](#the-to-dos-view), a list's checked to-dos fold under **Completed**.
  **Clear**, at the end of that row and of each list's name on the Completed page, deletes them
  all, folded or not, after asking. It counts them as it goes, such as **Removed 3 of 7**.
  Leaving the page dismisses the confirmation or result, but a removal already in progress
  keeps running.
- A check-off still waiting when the card goes away, such as on a switch of dashboard view, is sent
  at once.
- A repeating reminder in iCloud, or on a CalDAV server such as Nextcloud, ends when you check it
  off here or anywhere else in Home Assistant, which completes the whole series instead of moving
  it to its next date.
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
  In Grid, [no to-do can be dragged](#to-another-day-in-grid) to another day.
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

A to-do can be assigned to one or more of the card's profiles, so a household or a small team sees
who is doing what, and given a priority. Every profile can be assigned to-dos, in profile order, whoever's
list they are on, and both turn on by themselves once the card has two or more profiles and a list
that keeps notes; see [Assigning To-dos](/features/people#assigning-to-dos).

```yaml
todos:
  assignees: false # never assign to-dos on this card
  priority: true # low, medium or high on every list that keeps notes
```

| Option              | Type    | Default          | Description                                                                                                                       |
| ------------------- | ------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `todos → assignees` | boolean | `true`           | Whether to-dos can be assigned to the card's profiles, on a card with two or more and lists that keep notes; `false` turns it off |
| `todos → priority`  | boolean | from `assignees` | Whether to-dos take a priority, low, medium or high, on every list that keeps notes; unset, on wherever the card assigns          |

- **Priority** and **Assigned to** are rows in a to-do's details and in the add form, in that
  order after **List**, each opening a menu, and pills in the
  [add row](#adding-from-a-list) and a [to-do edited in place](#editing-in-place). Assigned to offers **None**, a line, then every profile with its avatar and name, in
  profile order; Priority offers **None**, a line, then **Low**, **Medium** and **High**. Closed,
  each row shows its value: one assignee's avatar and name, several assignees' avatars, or
  **None**. **Save** writes them with the rest of the details.
- **A to-do can go to several profiles.** In **Assigned to**, a press on a profile checks or
  unchecks it and the menu stays open for the next; **Escape**, **Tab** or a press outside closes
  it. **None** takes everyone off and closes it. Several assignees show as their avatars,
  overlapping, up to three and then "+N"; their names are in the row's tooltip and in what a
  screen reader hears.
- **One check-off is for everyone on it.** A to-do has one status in Home Assistant, so checking
  off a to-do assigned to Anna and Ben checks it off for both. Give each their own to-do where
  each has to do it.
- **Assigned to** shows on a list that keeps notes, on a card with two or more profiles, and offers
  every profile, one that is a single list included. A card of two plain lists, each its own
  profile, therefore offers **Assigned to** with both, though it draws no filter and so no Only.
  **Priority** shows on every list that keeps notes while it is on. In the add form's **Which
  list?**, both appear once a list is picked.
- Outside the details, a to-do nobody is assigned is **Not assigned**: in the filter's
  [Only](/features/header-toolbar#showing-one-profile-with-only) and in what a screen reader hears
  for its row.
- Both are kept as one line at the end of the to-do's notes, such as
  `CCP-META/1: assignee=anna,ben; priority=high`, `anna` and `ben` being the profiles' `id`s, in the
  order they were picked. Every card reads that
  line and hides it, whether or not it assigns, and writes it back as it was whenever the to-do's
  title, due date or notes change. Other apps that show notes show it as text.
- A name in that line that no profile on the card has is passed over: no face and no notice. A
  to-do whose line names no profile on the card reads as not assigned. It stays in the line on every write, so a card that knows it
  keeps reading it.
- A list that keeps no notes takes neither. Moving a to-do to one says so before **Save**:
  **Assigned to and Priority won't carry over to Groceries.** A move between two lists that keep
  notes carries them.
- A profile's `id` is what the line names, so renaming or reordering profiles in YAML that write no
  `id` of their own can move their to-dos to another profile, or to nobody; see
  [Adding a Profile](/features/people#adding-a-profile).

Where a to-do lives stays its list's to say; who does it is shown as round faces, each the
assignee's avatar, several overlapping with nothing drawn between them, up to three and then "+N":

- **Where several lists meet**, the sidebar's Today and the To-dos view's Today, Scheduled and
  Completed by date, faces sit at the row's end, after the list named after the title.
- **Under one list or one profile's block**, the sidebar's Lists, a list's own page and All's
  cards, faces sit at the end of an assigned to-do's row, before the due of a sidebar row of one
  line, or first on the line under the title of a sidebar row of two. At a row's end they stand
  beside the title's first line.
- **On calendar days without lanes**, the assignees' avatars take the list's avatar's place before
  the title, each at the same size and in the same circle, so a to-do on Anna's list assigned to
  Anna looks the same as one assigned to nobody. Among several, the list's own profile is drawn as
  anyone else where its list draws no avatar there. The list's own label follows them. The list's
  avatar comes back once nobody is assigned.
- **In lanes**, the faces follow the title, apart from a to-do given only to its list's own
  profile, which looks as one assigned to nobody.
- `show_avatar: false` on a list hides its profile's avatar, and an assignee's face only where
  that profile alone is assigned, so the to-do looks as one assigned to nobody.

Priority shows as one to three marks before the title, `!` low to `!!!` high, in a blue that
`--calendar-card-todo-priority-color` overrides.

::: details Older Assignee Names
Builds before profiles wrote a Home Assistant person in the line, such as `assignee=person.anna`.
The card reads that as the first profile, in profile order, whose `person` is `person.anna`, and
writes that profile's `id` in its place only when someone changes the to-do's **Assigned to**.
:::

::: details When Another App Edits the Notes
A line of notes added below it in another app is fine: the card reads the last line in that shape
wherever it stands, unless that line names a priority the card does not know and an earlier line in that shape does not, and writes it back at the end. Deleting the line there unassigns the to-do and
clears its priority. Where the part an edit changes was changed elsewhere in the meantime, the card
stops rather than overwrite it, and says it was not saved. A change that would make the
notes longer than the list's integration keeps, 8,192 characters for Google Tasks, is not sent.
:::

## 🧩 What Each List Can Do

What a list takes is up to its integration: Local To-do takes everything, while a shopping list may
keep no dates or notes. The card offers only what the list takes, so nothing is typed into a field
the list would throw away.

```yaml
profiles:
  - todo_lists:
      - todo.chores # Local To-do: dates, times and notes
  - todo_lists:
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

To move a to-do to another list, pick that list in the **List** row of its details, then
**Save**, or [drag it onto the list](#drag-drop) in the To-dos view. The card adds the to-do to
the new list, and deletes it from the old one only once the new list shows the copy. It works
between any two lists whose integrations can add and delete.

- The copy keeps the title, the due date and time, and the notes, as far as the new list keeps
  them: a list without times keeps the day, and one without dates or notes drops them. Before
  **Save**, the details say what the new list won't keep. Other changes made at the same time go
  to the copy.
- Its [assignees and priority](#assignees-priority) go with it to a list that keeps notes. To a list
  that keeps none, the details say before **Save** that they won't carry over.
- Details Home Assistant doesn't show, such as a service's own subtasks or priority, may not carry
  over.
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
- On the calendar, only Grid drags, to [another day or time](#to-another-day-in-grid). List, Columns
  and Month don't.
- If Home Assistant refuses a new order, the to-do goes back and the card says why: under the
  title in the To-dos view, under the lists in the sidebar. Nothing on screen animates, whatever the system's reduced motion setting.
  :::

### To Another Day in Grid

In [Grid](/features/grid-view), drag a to-do to another day, or to another time if it has one, and
its due date changes with it: what wasn't done today is tomorrow's with one drag. A to-do without a
time stays without one. A message says where it went and offers **Undo**. See
[Moving To-dos by Drag](/features/grid-view#moving-to-dos-by-drag).

## 🔎 Searching To-dos

The toolbar's [search](/features/header-toolbar#searching-the-card) finds to-dos as well as events,
by their title and their notes, so a household can check whether milk is already on a list before
adding it. A pick opens the to-do's details, where it can be checked off, edited or moved.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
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
  Each shows its list's name and a ring in its color, and before its title its assignees' faces,
  or its list's avatar while nobody is assigned, as on a calendar day.
- A list the [filter](#hiding-lists-with-the-filter) hides is not searched. **In the To-dos view**
  the magnifier finds what it finds in a layout, events and to-dos alike. Picking an event there
  returns the card to the layout last shown, or the one it starts on, at that event's day, with
  the event ringed. A card of to-do lists alone finds its to-dos.
- **Checked to-dos are found where the card shows them:** in its To-dos view's **Completed**, or on
  their days with `show_completed`. A card with neither finds open to-dos only.
- Picking a to-do closes search and highlights and focuses its row, without opening details.
  The card goes to its list in the To-dos view if offered, then falls back to the sidebar's Lists
  mode, or to the calendar day that shows it. A day that holds it only behind **+N more**, or
  in Grid in a **+N** strip among the hours, opens its Day Panel with the to-do highlighted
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

The toolbar's [calendar filter](/features/header-toolbar#showing-hiding-calendars) has a chip for
each profile, and a list shares its profile's chip, so each viewer can hide a profile's to-dos from
the card on their device, such as the groceries on a wall tablet, and one press shows or hides Anna,
her events and her to-dos.

```yaml
toolbar:
  show: true
  legend: chips
```

- Every profile, those of lists alone included, takes its place in the order written, on the chips
  and in the menu under its one heading, **Profiles**. As a chip without an avatar, a profile of
  lists alone carries a small ring that tells it from a calendar's. One that holds a single list
  is that list's switch. **Not assigned**, on a card that assigns to-dos, stands on its own after
  the profiles.
- **A profile with calendars and lists** has one chip. A press hides the profile, its events and
  its to-dos, and another shows them all again; one partly shown is shown in full. The chip's tint
  follows its events. Its avatar is dimmed while they are partly shown, whichever part is hidden,
  and gray while they are hidden. A chip without an avatar (`avatar: none`) carries a ring
  instead: open while they show in full, half filled ◐ while partly shown, and gray while hidden.
- **One without the other** is in the filter's menu: the chevron beside a profile opens each of its
  calendars and lists by name, **Calendar** for a calendar and **To-dos** for a list named as the
  profile is, and each hides on its own. Two calendars, or two lists, of one name read Home
  Assistant's names for them instead, else their entity ids, so no two rows read alike. It opens by itself while the profile is partly shown,
  unless it was folded there, and its check becomes a dash. On a card with such a chip, the filter's
  button stays beside the chips, so the menu is one press away at every width.
- Hiding a list takes it out of the calendar's days, the sidebar and the
  [To-dos view](#the-to-dos-view), and out of every count, the sidebar button's overdue dot among
  them. Search leaves it out, and **+**, a day's add and a to-do's **Move** don't offer it.
- **On a card that [assigns to-dos](#assignees-priority), each to-do follows its assignees too.** A
  to-do shows while its list's chip is on and nobody is assigned it, or one of its assignees' chips
  is on: Ben's chip off hides _Take out recycling_, assigned to him alone, wherever it is, and keeps
  _Buy batteries_, which names Anna too, with Ben's face still on it. The Café's chip off hides its
  whole list, assigned to-dos included, and a list the chips emptied reads as filtered, not done.
- [Only](/features/header-toolbar#showing-one-profile-with-only), in the filter's menu, shows one
  profile's to-dos on every list, or every to-do nobody is assigned.
- With every list hidden, the sidebar and the To-dos view say so, and **Show Lists** brings them
  all back while hidden calendars stay hidden.
- A list that [hides while empty](#hiding-an-empty-list) keeps its place here, empty or not.
- **Show all**, **Hide all** and the toolbar's reset cover the lists as well.

::: details Profiles Left Out or Starting Hidden

- A profile [left out of the filter](/features/header-toolbar#leaving-a-calendar-out-of-the-filter)
  takes its lists with it: they have no chip, and show unless
  [Only](/features/header-toolbar#showing-one-profile-with-only) shows another profile alone.
- A profile that [starts hidden](/features/header-toolbar#starting-a-calendar-hidden) starts with
  its calendars and its lists hidden.
- A profile its [conditions](#showing-a-list-under-conditions) hide from this viewer has no chip,
  and the filter cannot bring its lists back.

:::

## 🖥️ Opening the Card Full Size

A card with lists opens [full size](/features/actions#opening-the-card-full-size) with its lists as
it shows them: on the To-dos view where it shows that, with its sidebar open where it is, and the
same lists hidden.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Family
    calendars:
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

A card whose profiles hold lists and no calendars shows its lists alone, such as a shopping card.

```yaml
type: custom:calendar-card-pro
title: Shopping
config_version: 7
profiles:
  - name: Groceries
    todo_lists:
      - todo.groceries
```

Without a toolbar, each list adds from **Add to-do** on its card under All and on its page, and the
card draws no row above the lists unless it has a title. With a toolbar, **+** adds an item and its
magnifier [searches the lists](#searching-to-dos).

Where each profile holds one list and links no Home Assistant person, the card draws no calendar
filter. With a profile that holds two lists, links a person or holds none, someone to assign
to-dos to, a toolbar draws the filter and
[Only](/features/header-toolbar#showing-one-profile-with-only) with it.

To start one from a list, pick it under **By entity** in Home Assistant's **Add Card** and choose
**To-dos** (Home Assistant 2026.6 and later). See
[Adding the Card to Your Dashboard](/guide/usage#adding-the-card-to-your-dashboard).

**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — every to-do option.
