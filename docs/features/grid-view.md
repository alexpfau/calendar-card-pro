# Grid

Grid sets the days on an hour axis, so an event stands at the time it starts and is as tall as it is long. You see
when there is time, and what overlaps.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_3day.png" alt="A narrow three-day grid card showing one calendar in a single accent color"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
view: time_grid
days_to_show: 3
```

It is called Grid everywhere, and `time_grid` in the YAML.

## 🗓️ One Day or Several

Grid has two ways to be drawn, and viewers can switch between them.

| Mode         | `mode` | Good for                                                              |
| ------------ | ------ | --------------------------------------------------------------------- |
| Day          | `day`  | One day hour by hour, with a place for each person: a phone, a wall   |
| Several Days | `days` | Days side by side: three on a dashboard column, a week on a wide card |

| Option                     | Type    | Default | Description                                                                                                                                                          |
| -------------------------- | ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time_grid → mode`         | string  | `days`  | The one Grid opens in. With `days_to_show: 1`, or no room for two days, it is one day                                                                                |
| `time_grid → modes`        | list    | all     | The ones viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). Where the list leaves `mode` out, Grid opens in its first |
| `time_grid → lanes_switch` | boolean | `true`  | Let viewers turn [lanes](/features/lanes) on and off, and [choose who has one](/features/header-toolbar#choosing-who-has-a-lane), in every layout                    |

In the visual editor these are under **Modes**, on Grid's **How It Opens**. A
[pressed day](/features/actions#opening-a-day) opens by the hour even where `modes` leaves `day` out.
Day opens from that date's visible column. Back closes it into the column for the day you last viewed, when that
column is fully in view.

Day opens on today, or, where the card's own days leave today out, on the nearest of them: the first while they are all
ahead, the last once they are all over.

A single day is named in the heading, "Tuesday, December 29", with its year where that is another one and there is room. Over it
stand the seven dates of its week, each with a mark for every event and to-do on it. A press shows that day, and a swipe across
the dates pulls in the next week or the one before. In [lanes](/features/lanes) the dates stand on a gray strip of their own, over the names.

A value for one mode goes in its block:

```yaml
time_grid:
  hour_height: 44px
  day:
    hour_height: 60px
```

::: details When the Week Is Not Drawn
On a card whose height leaves the day less than 160 px under it. Without the toolbar's arrows, or where the card shows the same
single day of every week, the day has its large date instead, and the heading names the month. A card that starts with the week
and shows part of it, as a working week does, has the other dates faded.
:::

## 🕒 Choosing the Hours the Card Shows

```yaml
time_grid:
  start_time: '06:30'
  end_time: '20:00'
```

| Option                   | Type   | Default | Description                                            |
| ------------------------ | ------ | ------- | ------------------------------------------------------ |
| `time_grid → start_time` | string | `07:00` | First hour shown, as `HH:mm`                           |
| `time_grid → end_time`   | string | `22:00` | Last hour shown; `24:00` for midnight at the day's end |
| `time_grid → scroll`     | string | `auto`  | `auto` scrolls to the rest of the day, `off` doesn't   |

A wide card opens on these hours, and the rest of the day is a scroll away, up to midnight and down to midnight. Where
something lies out of view, a small count says so at the top or the foot of its day: "1 earlier", "2 later". Press it to
go there.

- **The hours stay where you put them** as you turn to other days. **Today** brings `start_time` back, and so does
  [returning to the start](/features/header-toolbar#returning-to-the-start-by-itself).
- **The days slide sideways** under a finger or a trackpad, as far as you like, and come to rest on a day: several of them,
  or a single one with its week. ‹ and › still turn a whole page, on a card that
  [starts with the week](/features/start-date-offset) to where the next or the last one starts.
- **On a phone** the card shows these hours alone and your finger scrolls the page. The counts are there too, and a press
  opens the day.
- **An event that began earlier** keeps its title at the top while you see the rest of it.
- **An event past midnight** has a block on each day: "22:05 - 1:35 (+1)" on the first.

To show these hours alone on every card:

```yaml
time_grid:
  scroll: 'off'
```

An event partly outside them is then cut there, with a dashed edge. In the visual editor this is **Outside These Hours**,
on Grid's **How It Opens**.

::: details When Days Don't Slide
A swipe turns a page instead with `scroll: 'off'` or `show_empty_days: false`. Where a day's lanes or the days themselves
are wider than the card, it scrolls through those. A working week slides on through its weekend, which the arrows leave
out. On a card too narrow for all its days, the arrows' last page ends with the week, showing a day again: Thursday and
Friday where it shows two.
:::

::: warning A Bad Time Resets Both
Quote the times. Where the card can't read one, or the end isn't after the start, both go back to their defaults.
Hours that run past midnight aren't possible.
:::

::: details Short Events & Clock Changes

- An event without a length, such as a reminder, has a small block at its time, taller than it lasts.
- When the clocks go back, an event is drawn from its start for as long as it really lasts: one from
  1:45 to 1:15 an hour later takes the half hour from 1:45 to 2:15. Its times read as on the clock.
- To leave out one calendar's events by the hour, in every layout, use
  [`starts_after` and `starts_before`](/features/filtering#showing-events-that-start-at-certain-hours).

:::

### Going On to the Next Day

From the last hour until midnight a wall tablet has today in half of the card, though its hours are over. Have Grid start
with tomorrow by then:

```yaml
time_grid:
  end_time: '22:00'
  next_day_at: end_time
```

| Option                    | Type   | Default    | Description                                                                                  |
| ------------------------- | ------ | ---------- | -------------------------------------------------------------------------------------------- |
| `time_grid → next_day_at` | string | `midnight` | When it does: `midnight`, `end_time` for after the last hour, or a time in quotes, `'21:00'` |

Two days, Monday and Tuesday, are Tuesday and Wednesday from 22:00 on, and midnight changes nothing more. In the visual
editor it is **Go to the Next Day**, under **Hours** on Grid's How It Opens.

- **The arrows and the home button** lead where they will after midnight. Today is one press on ‹ away.
- **While somebody is at the card, it waits:** until nobody has touched it for a minute and nothing is open above it, at most
  until midnight.
- **The other layouts stay on today,** so Agenda still lists what is on at 23:00.
- **A set time can come before the last hour.** With `'18:00'`, a dinner at 19:00 is one press on ‹ away. A time that
  isn't after `start_time` counts as midnight.

::: details Start Dates, Turned Pages & Opened Days

- A card that starts with [today or tomorrow](/features/start-date-offset) goes on by a day. One that starts with
  the week goes on to the next on the week's last evening. A fixed date stays.
- Days you turned to stay, and so does a day you opened. A card that
  [returns to its start](/features/header-toolbar#returning-to-the-start-by-itself) goes to the days it starts with by
  then.
- With hours until `24:00`, `end_time` is midnight.

:::

## 📏 How Tall an Hour Is

`hour_height` sets how tall each hour is. What doesn't fit the card scrolls, and room left over stays free:

```yaml
time_grid:
  hour_height: 64px
```

Without it, a card on a tablet or a computer fits its hours into
[the height it has by itself](/features/layout-appearance#without-a-height). On a phone, and anywhere with
`card_height: auto`, the card grows with its hours instead, each `48px` by default. So does a card that shows nothing but
Grid, once you set an `hour_height`.

In a height you gave it, a `card_height` or rows on a Sections dashboard, the card always fits its hours, whatever
`hour_height` says:

```yaml
view: time_grid
card_height: 600px
```

- **An hour is never lower than 24 pixels,** or your `hour_height` if that is less. Below that, the hours scroll, and the dates stay at the top.
- **All-day events take a third of the room at most,** or two rows.
- **One day whose hours are much taller than the card** opens where it is worth reading: today an hour before now, moving
  on with the time, and any other day at its first event. Any other card opens at `start_time`.
- **The hour you scrolled to stays** when you open one of several days, and when you go back to them.
- **All-day events never change how tall an hour is** on a card that scrolls through the day. There is room for one row of
  them; with more, the last hour is a short scroll away.
- **A low card keeps two hours in view.** Its dates then take one line, and a count beside each stands for its all-day
  events.

See [Height in Grid](/features/layout-appearance#height-in-grid).

## 📅 All-Day Events

They stand over the hours, one banner for all the days an event covers. `allday_band_max_rows` says how many rows
there may be:

```yaml
time_grid:
  allday_band_max_rows: 5
```

| Option                             | Type   | Default | Description                                                                             |
| ---------------------------------- | ------ | ------- | --------------------------------------------------------------------------------------- |
| `time_grid → allday_band_max_rows` | number | `3`     | Most rows. Where a day has more, its last one is "+2 more", which opens the day's panel |

- **An arrow** at a banner's end says that the event goes on past the days shown.
- **A banner** shows a label and a title, and with [`show_duration`](/features/event-content#event-duration) how long it is.
- **A [to-do](/features/todos#on-calendar-days)** without a time takes a row there too.
- **On one day with [lanes](/features/lanes),** each lane has its own.
- **Bins that are out by noon** need no rows for the rest of the day. All-day events over by their calendar's
  [`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day) are dimmed, and two or more on a day fold
  into one line, such as "+4 more", under what is still on. A press opens the day's panel with them.

::: details When They Fold

- A single one keeps its row, unless one still on has none.
- They stay folded on that day, for the rest of the week and later.
- The line stands under every banner of its day, or in a free row above one where the band has none left.
- The band gets lower once nobody has touched the card for a minute and nothing is open over it, and only as far as the
  fullest day lets it.
- An event over several days keeps its row, and so does one of a calendar without a time.

:::

### Long Timed Events as Banners

An event of a full day or longer, such as an on-call week from Monday 10:00 to Friday 16:00, is a banner too, its times
at its ends, so the hours stay clear.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_week_medium.png" alt="A grid card showing Monday to Friday: a conference from Thursday 07:00 to Friday 16:00 drawn as one banner in the all-day band, 7:00 at its start and 16:00 at its end, with Thursday's and Friday's appointments in the hours below it"><br>

`multiday_banners: false` draws it in the hours of each day instead, for the card, for Grid or for one calendar:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        allowlist: Shift
        multiday_banners: false # long shifts stay in the hours
      - entity: calendar.work
        blocklist: Shift
```

::: details What Counts as a Full Day

- Monday 10:00 to Tuesday 10:00 is a banner, Monday 10:00 to Tuesday 9:59 isn't, and neither is a night shift from
  22:00 to 06:00. It goes by the clock, so a day the clocks change counts as one.
- A narrow banner leaves out the length first, then the end time, then the start, so the title stays.
- A calendar listed twice with opposite filters, as above, keeps some of its long events in the hours.
- With past events hidden, a banner keeps its earlier days until the whole event has ended.

:::

## 🔀 Overlapping Events

An event that starts well inside a longer one is drawn on top of it, a little indented. Events that start together
stand side by side.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_overlaps.png" alt="A grid card with overlapping events stacked: on Wednesday two events that start together share the width and a third is drawn on top of one of them; on Thursday three errands are drawn on top of a day-long conference"><br>

| Option                                | Type   | Default   | Description                                                                                       |
| ------------------------------------- | ------ | --------- | ------------------------------------------------------------------------------------------------- |
| `time_grid → overlap_layout`          | string | `cascade` | `cascade`, as above, or `columns`, always side by side                                            |
| `time_grid → max_simultaneous_events` | number | `3`       | Most events side by side. The rest is a "+2" at the edge, and a press on it opens the day's panel |

Where a day is too narrow for that many titles, fewer are drawn and the rest is counted. A longer event's text keeps to
the part nothing covers.

A [to-do](/features/todos#on-calendar-days) with a time shares the width as an event would. Where there isn't room for
all, to-dos are counted before any event is. Where a day or a lane is too narrow for both, the event keeps its title,
and the to-do is its circle alone at the event's end. A tap on that opens it; a mouse click checks it off, so with a
mouse open it from the sidebar or the To-dos view.

### Side by Side Instead

```yaml
time_grid:
  overlap_layout: columns
```

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_overlaps_columns.png" alt="The same grid card drawn with overlap_layout: columns, showing three simultaneous events side by side on one day, beside a two-lane conference day"><br>

Each event then keeps its share of the day for its whole length.

::: details When an Event Is Drawn on Top
It has to start at least half an hour below the longer one's top, or more where the hours are low or the text is
large, so that the longer one's title stays readable. Overlaps go three deep at most; past that, events stand side by
side.
:::

### What a Block Shows

What fits, in this order: the title, the time, then location and the rest. A short event shows up to two lines of its
title, then when it starts, then more of the title if there is room. What doesn't fit is left out whole, and a press on the event shows it all.

- **Where even one line doesn't fit,** the title is drawn smaller, down to 10 pixels.
- **A narrow block** leaves out the clock icon first, then the end time. It never shows half a time.
- **Titles** wrap as far as the block goes. `title_max_lines` stops them sooner.
- **Location and description** are off in Grid. If you turn them on, keep them short:

```yaml
time_grid:
  show_location: true
  location_max_lines: 1
```

## 🟢 The Now Line

A pill beside the hours says the time, and a line runs from it, faint across the days and solid across today. Turn it
off, or give it a color:

```yaml
time_grid:
  now_color: 'var(--error-color)'
```

| Option                      | Type    | Default   | Description                                                                                                                     |
| --------------------------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `time_grid → show_now_line` | boolean | `true`    | Draw it                                                                                                                         |
| `now_color`                 | string  | `#34d399` | Its color, a shade darker on a light theme and lighter on a dark one. At the top level it colors what is on now in every layout |

It is there while today is on screen, during the hours the card shows. An `axis_width` too narrow for the pill, or `show_axis_labels: false`, leaves the line alone.

## 📐 Ruling the Axis

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_hours.png" alt="A grid card with a custom day window, half-hour slots and two-hourly axis labels"><br>

More lines, and fewer names, for a long day on a low card:

```yaml
time_grid:
  hour_height: 24px
  slot_minutes: 30
  axis_label_minutes: 120
```

| Option                           | Type    | Default       | Description                                                       |
| -------------------------------- | ------- | ------------- | ----------------------------------------------------------------- |
| `time_grid → slot_minutes`       | number  | `60`          | Minutes between the lines: `15`, `20`, `30` or `60`               |
| `time_grid → axis_label_minutes` | number  | `60`          | Minutes between the times beside them: `30`, `60`, `120` or `180` |
| `time_grid → show_axis_labels`   | boolean | `true`        | Show those times                                                  |
| `time_grid → axis_width`         | string  | `max-content` | Room for them: as wide as the widest, or a length in pixels       |

### Grid Lines

Grid has four kinds of lines, each with a width and a color. `0px` takes one away.

| Line                     | Its width and color                                        | Width |
| ------------------------ | ---------------------------------------------------------- | ----- |
| Between the days         | `day_separator_width`, `day_separator_color`               | `1px` |
| Under the dates          | `day_header_separator_width`, `day_header_separator_color` | `1px` |
| Under the all-day events | `allday_band_line_width`, `allday_band_line_color`         | `2px` |
| Across the hours         | `hour_line_width`, `hour_line_color`                       | `1px` |

They all go in `time_grid:`, and `0px` removes one:

```yaml
time_grid:
  day_separator_width: 0px
  hour_line_color: var(--divider-color)
```

## 🌗 Shading the Weekend

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_today.png" alt="A Monday-to-Sunday week in grid view on a Wednesday: Wednesday's column tinted from under the date row to the foot of the hours, a pill reading 12:10 beside the hours with the now line running from it, and Saturday and Sunday in the weekend's own gray"><br>

Weekends have a light tint. Today can have one too:

```yaml
time_grid:
  weekend_background_color: 'rgba(230, 124, 115, 0.12)'
  today_background_color: 'color-mix(in srgb, var(--primary-color) 12%, transparent)'
```

Keep both faint, since text stands on them. `transparent` turns one off. On a weekend, today's goes before the weekend's.
Which days are the weekend follows the
[country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only).

## 🏊 A Lane per Profile

With `lanes: true`, each [profile](/features/people#one-lane-per-profile) has a slice of every day, named under the date:

```yaml
view: time_grid
time_grid:
  lanes: true
```

On a phone, one day shows every lane, and you swipe to the ones without room. See
[Calendar Lanes](/features/lanes#a-slice-per-lane-in-grid).

## 📱 Fitting Narrow Cards

A card too narrow for all its days shows fewer, down to one, and the arrows or a swipe turn to the rest. It shows today and what follows, and days
before today only where too few follow. If all your days are still ahead, it shows the first, and if they are all over, the
last. Nothing else says that days are missing, so turn the [toolbar](/features/header-toolbar) on.

| Option                                 | Type   | Default | Description                                                                             |
| -------------------------------------- | ------ | ------- | --------------------------------------------------------------------------------------- |
| `time_grid → days → min_day_width`     | number | `100`   | Narrowest a day may be, in pixels, before the card shows fewer                          |
| `time_grid → days → min_days_to_show`  | number | `1`     | Fewest days it may show. Below that, `min_days_fallback` decides                        |
| `time_grid → days → min_days_fallback` | string | `list`  | `list` draws a [List](/features/list-view), `cramp` keeps the days and scrolls sideways |

To keep a week and scroll through it on a phone, set both:

```yaml
view: time_grid
days_to_show: 7
time_grid:
  days:
    min_days_to_show: 7
    min_days_fallback: cramp
```

In the visual editor they are **When Too Narrow**, under **Narrow Cards** on Grid's Size & Spacing.

::: details How Wide a Card Must Be

- At the default spacing, three grid days need 383px before hysteresis, or 399px where the card just opened on Grid or was
  switched to it. A grid already showing three keeps them down to 367px.
- Beside the [to-do sidebar](/features/todos#the-sidebar), the days fit what is left. Where the card alone has room for
  `min_days_to_show`, Grid keeps that many and scrolls sideways rather than turn into a List. Where it has none,
  `min_days_fallback` decides, with the sidebar open or closed.

:::

## ✋ Moving Events by Drag

Take a timed event and move it to another time or day:

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_drag.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A family's week in grid view on a tablet: a finger holds Bike repair on Friday at 16:30 until it lifts, drags it to Saturday at 11:00, lets go, and later drags it back, with a message offering Undo after each move"></video><br>

- **With a mouse,** press and drag. **With a finger,** hold the event for half a second until it lifts, then drag.
- **It moves in quarter hours** and is saved when you let go. A message in the card says where it went and offers **Undo**
  for 8 seconds, and as long as the pointer is on it. The Tab key goes straight to it.
- **A repeating event** opens its details first, which ask whether to move this one or all that follow.
- **While you drag,** it is outlined in its own color. One too short for its times says when it starts after its title,
  such as "Dentist · 13:15".
- **To leave it where it was,** drag it off the card, well below the last hour, or over the [to-do sidebar](/features/todos#the-sidebar), and let go; the
  block is back in its place as you leave the days. Escape, a second finger, or letting go where it started changes nothing
  either. Just past the edge still counts.
- **To reach an hour out of view,** hold the event at the top or the foot of the hours. They move on until midnight.
- **To reach another day,** hold the event at the side edge of the days, or past it. Where the days slide, they move on a
  day at a time, and back the same way at the hours.
- **If the hours move under your finger,** as when a new all-day event needs a row, the drag ends and nothing is saved. Drag the event again.
- **An event changed elsewhere meanwhile** keeps what was changed there; only its time is moved. If its time was changed there too, or it is gone, it goes back and a message says so. So it does where its calendar doesn't answer within five seconds: nothing is saved, and you can try again.

It works wherever the card can [change the event](/features/actions#editing-deleting-events).
`allow_event_edit: false` turns it off. All-day events and ones that run into another day are changed in their details.
To draw a new event, see [Drawing an Event](/features/actions#drawing-an-event-in-grid).

## ✅ Moving To-dos by Drag

What didn't get done today is tomorrow's with one drag. A card with [to-do lists](/features/todos) lets you take a to-do in
Grid as you take an event:

- **With a mouse,** press and drag. **With a finger,** hold the to-do for half a second until it lifts, then drag.
- **A to-do with a time** stands among the hours. It moves in quarter hours and from day to day, and shows its new time
  after its title while you drag.
- **A to-do with only a date** stands in the row above the hours. Let it go over another day, at whatever hour: it gets that
  day and stays without a time.
- **Its new due date is saved when you let go.** A message in the card says where it went and offers **Undo**.
- **To leave it where it was,** let it go off the card or where it started, or press Escape, as with an event. Hours and days
  out of view are reached [the same way](#moving-events-by-drag) too.

A tap still opens the to-do, and a click on its circle still checks it off.

::: details When a To-do Can't Be Dragged

- Its list has to let due dates be changed, and times for a to-do with a time; see
  [What Each List Can Do](/features/todos#what-each-list-can-do). With
  [`allow_edit: false`](/features/todos#locking-a-wall-tablet) no to-do can be dragged.
- Checked-off to-dos, today's count of overdue ones, and to-dos counted in a **+1** or **+1 more** stay where they are. Open one of
  those from there and change its date in its details.
- If someone else changes its due date or checks it off while you drag, or Home Assistant refuses the new one, the to-do
  goes back and the message says why.
  :::

## 🔢 Week Numbers

`show_week_numbers: iso` puts a number over the first day shown and over each day that starts a week. Day draws none,
so its date takes no row of its own. See
[Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators).

## 🎨 Options That Start From a Different Default

Fifteen shared options start from a default of Grid's own, since a block has less room than a row:

| Option                     | Type    | Default                       | Grid Default                  |
| -------------------------- | ------- | ----------------------------- | ----------------------------- |
| `event_background_opacity` | number  | `0`                           | `20`                          |
| `show_empty_days`          | boolean | `false`                       | `true`                        |
| `show_location`            | boolean | `true`                        | `false`                       |
| `show_past_events`         | boolean | `false`                       | `true`                        |
| `day_separator_width`      | string  | _unset_                       | `1px`                         |
| `day_separator_color`      | string  | `var(--secondary-text-color)` | `var(--divider-color)` at 75% |
| `day_spacing`              | string  | `10px`                        | `1px`                         |
| `event_font_size`          | string  | `14px`                        | `12px`                        |
| `event_color`              | string  | `var(--primary-text-color)`   | `accent`                      |
| `time_color`               | string  | `var(--secondary-text-color)` | `accent`                      |
| `location_color`           | string  | `var(--secondary-text-color)` | `accent`                      |
| `description_color`        | string  | `var(--secondary-text-color)` | `accent`                      |
| `progress_bar_color`       | string  | `var(--secondary-text-color)` | `accent`                      |
| `progress_bar_width`       | string  | _per placement_               | `100%`                        |
| `min_lane_width`           | number  | `112`                         | `56`                          |

They hold only where you write nothing: a line for the whole card reaches Grid too. To keep Grid's, or to have another
one there, write it in the block:

```yaml
event_font_size: 16px
time_grid:
  event_font_size: 12px
  past_event_opacity: 100 # what is over stays as it was
```

**→ [Grid in the configuration reference](/reference/configuration#grid)** — every option, and
[what Grid leaves out](/reference/configuration#in-grid).
