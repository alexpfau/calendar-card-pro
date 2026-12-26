# Grid View

Grid view places the days side by side on an hour axis, so an event sits at the time it
starts and is as tall as it is long. It is the same agenda the other layouts show,
measured against a clock instead of listed.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub.png" alt="A family's week in grid view beside a to-do panel: the panel's Today and Lists tabs list Anna's, Ben's, the household's and the shopping to-dos with their due dates, three of them overdue in orange; the toolbar holds a layout switcher with List, Columns, Grid, Month and To-dos and a chip each for Anna, Ben, Leo, the family, the trash pickup and the household; each person's events are in their own color with their face in front of the title, shared plans in gold, to-dos as ringed pills in the all-day strip and among the hours, an overdue badge on today's date, and a forecast in each date header"><br>

The [Family Hub](/guide/family-calendar) story: a fully configured grid card on a wall tablet. The YAML below is all it takes to switch a card to grid.

Set it with `view`. The default, `list`, stacks each day above the next.

```yaml
view: grid
days_to_show: 3
```

In the visual editor, [Start & Layout Switcher](/features/editor#where-the-card-opens) chooses the
layout the card opens in. Open the **Grid** row under **Layouts** to
configure Grid's own settings on its topic pages, without changing the card: its hours under
**Which Events → Hours**, its hour height, hour labels and lines on **Size & Spacing**, its
weekend and today shading on **Days**, and its now line and overlapping events on **Event
Appearance**.

::: tip Start With Three Days
Seven columns need a wide card to stay readable. Three is a good default on a dashboard
column, and a single day makes a compact "what's left of today" card.
:::

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_3day.png" alt="A narrow three-day grid card showing one calendar in a single accent color"><br>

Three days on a dashboard column, from one calendar. Every event keeps a single accent
color, and the lanes stay wide enough for each block to show its title and its time.
[Today & Tomorrow by the Hour](/guide/family-calendar#today-tomorrow-by-the-hour) shows two days by the hour on anything from a
phone to a kitchen tablet.

Grid view reads its colors from the active theme, so an unstyled card follows light and dark
mode without any configuration. The axis, the hour lines and the weekend tint all come from
theme variables; see [Theming](/features/theming) for the ones you can override.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_theme_light.png" alt="Grid view on the default Home Assistant theme in light mode"><br>

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_theme_dark.png" alt="Grid view on the default Home Assistant theme in dark mode"><br>

## 🗓️ One Day or Several

Grid draws several days side by side, or one day hour by hour. `time_grid → mode` says which it opens in:

```yaml
view: time_grid
time_grid:
  mode: day
```

| Option                     | Type    | Default | Description                                                                                                                          |
| -------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `time_grid → mode`         | string  | `days`  | `day`: one day by the hour. `days`: as many as `days_to_show` says, or as fit                                                        |
| `time_grid → modes`        | list    | both    | The modes viewers can pick. Where the list leaves `mode` out, Grid opens in its first                                                |
| `time_grid → lanes_switch` | boolean | `true`  | Let viewers turn [lanes](/features/lanes) on and off, and choose who has one, in the mode button's menu, once the card has two lanes |

In the visual editor these are **Opens In**, **Viewers Can Pick** and **Lanes On and Off**, under
**Modes** at the top of Grid's Which Events.

- **Viewers go from one to the other** with the
  [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) beside the date, which each
  device remembers.
- **A [pressed day](/features/actions#opening-a-day) still opens by the hour** where `modes` leaves
  `day` out.
- **Each mode can look different.** Write an option under `time_grid → day` or `time_grid → days`, or
  pick the mode in the bar at the top of [Grid's pages](/features/editor#one-mode-at-a-time).
- **With `days_to_show: 1`** Grid is always one day, whatever `mode` says.

## 🕒 Choosing the Hours the Card Shows

`start_time` and `end_time` set the hours the axis draws, `07:00` to `22:00` by default.
Both are `HH:mm`, so a window can start at half past, and `end_time` also accepts `24:00`,
midnight at the end of the day rather than the start of it:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
view: grid
days_to_show: 3
time_grid:
  start_time: '06:30'
  end_time: '20:00'
```

In the visual editor, open **Grid → Which Events → Hours**. Set **First Hour** and **Last Hour**
to the minute, or choose **End of Day (24:00)** for the last hour. Choose it again to return to the
previous clock time. Clear a clock and leave the field to use its default.

- An event partly outside the window is drawn clipped, with a subtle dashed mark on the side
  it runs past. Its accent bar, otherwise rounded at both ends, runs on square to the block's
  edge on that side, so the event reads as carrying on past the visible hours. An event
  entirely outside the window is not drawn at all, so the window decides what the card shows,
  not only how it looks.
- These are the grid's hours, the same for every calendar. To leave out one calendar's events
  that start outside some hours, in every layout, use
  [`starts_after` and `starts_before`](/features/filtering#showing-events-that-start-at-certain-hours).
- A timed event that runs across more than one day but lasts less than a full day, such as a
  night shift, gets one block per day column; a longer one is
  [one banner above the hours](#long-timed-events-as-banners) instead. The block where it
  starts shows its start and end time, with how many days later the end falls, and
  its countdown: a late match from `22:05` to `01:35` reads `22:05 - 1:35 (+1)`, and with
  `show_end_time: false` just `22:05`. With
  [`show_duration`](/features/event-content#event-duration) the event's whole length follows,
  `22:05 - 1:35 (+1) (3 hr, 30 min)`. The others show neither, even when the event began
  before the card's first day, and with `show_duration` only the length,
  `(3 hr, 30 min total)`; weather, location and description rows can still appear on
  each. An event that runs until the midnight after it starts needs no count, so `22:00` to
  `00:00` is one block reading `22:00 - 0:00`.
- An event with no duration, such as a reminder, or one shorter than a minute still gets a
  block at its start time, with a minimum height, so a very short event looks taller than it
  lasts. That height is too little for a time row, so a reminder shows as any block that short
  does (see [Short Timed Titles](#short-timed-titles)), and its time is where it sits on the
  axis.

::: warning A Bad Time Resets Both Bounds
If either value cannot be read as `HH:mm`, the card falls back to `07:00`–`22:00` for both.
The same happens when `end_time` is not after `start_time`, so a window that wraps past
midnight, `20:00` to `08:00`, is a fallback rather than an overnight view. It also happens
for a value of the wrong type, such as `start_time: 8`: a number is not read as an hour. An
omitted bound is different: it uses its own default and keeps the other valid bound.
The visual editor shows a malformed value as editable text so you can see and correct it.
:::

::: details Short, Touching & Multi-Day Events

- Near the end of the axis, a minimum-height block moves up just enough to stay inside the
  visible hours rather than disappearing below them; its time text is unchanged.
- Two reminders at exactly the same time sit side by side. Reminders close together but not
  at the same time can still overlap, because the minimum height covers more of the axis than
  separates them.
- Two events that touch, one ending at 12:30 and the one below it starting at 12:30, are
  separated by a single line, so the handover does not read as time passing between them.
  Even with `hour_line_width: 0`, two touching events from one calendar still read as two.
- A day a continuing event runs through is not empty: `show_empty_days: false` keeps its
  column, for timed and all-day events alike.
- A calendar's [`days_of_week`](/features/filtering#showing-a-calendar-on-weekdays-only)
  filter judges each day an event covers on its own, so an event that starts on an excluded
  day can still appear on a later one.

:::

### Events in the Repeated DST Hour

When clocks go back, an event can end at the same or an earlier clock time than it started.
Grid draws it from its start for as long as it really lasts, so it stays visible: from 01:45
before the change to 01:15 after is 30 minutes, and it fills 01:45–02:15 on the axis, which
shows each clock time once. Clipping and overlaps follow the block as drawn. Its time text and
progress bar still follow its real times, and a day of 23 or 25 hours still fills one day
column. Nothing needs configuring.

## 📏 How Tall an Hour Is

`hour_height` sets how tall one hour of the axis is, `48px` by default, and with it the
natural height of the events area: one hour times the hours shown. It is a CSS
length, so `4em` works too and tracks your font size.

```yaml
time_grid:
  hour_height: 64px
```

A fixed height overrides it: a `card_height`, a fixed `height` or rows set in a Sections
dashboard fit the hours into the room left under the day headers and the all-day band.

```yaml
view: grid
card_height: 600px
```

- **An hour is never shorter than `24px`**, or `hour_height` where that is smaller, so an hour-long
  event keeps a line of its title. Below that, the events area scrolls.
- **The all-day band takes at most a third of the events area**, or two rows where those need more, and leaves the
  hours two of them. It has one row at least, and never more than
  [`allday_band_max_rows`](#all-day-events) rows. Its last row counts what has no room, and the band
  never scrolls on its own. The day headers stay at the top while the hours scroll, and the band
  with them while the two take at most two thirds of the events area; past that the band scrolls
  under the headers. See [Height in Grid View](/features/layout-appearance#height-in-grid-view).
- **A low card keeps two hours in view.** Where less is left of them, each date takes one line, such as
  "Mon 16", and the all-day band gives way to a count beside the date, which opens the Day Panel. Week
  numbers and the dates' weather are left out there too.
- **One day opens where it is worth reading.** Where its hours scroll, today opens an hour before now
  and moves on with the time, and any other day opens at its first event. Once you scroll, the hours
  stay where you put them until you turn to another day, also through another layout. Coming from a
  layout you scrolled, they open at the event you were reading there. Several days open at `start_time`.
- **`card_height` counts the title and the toolbar**; `height` sizes the events area alone, and
  the header comes on top of it.

**→ [Height in Grid View](/features/layout-appearance#height-in-grid-view)** — the whole card's height, and how a cap scrolls instead.

## 📐 Ruling the Axis

`slot_minutes` sets how finely the axis is ruled: a line every `15`, `20`, `30` or `60`
minutes, `60` by default. Choose a finer setting when you schedule in quarter hours. An hour
stays the same height whichever you pick, and the hour lines still read stronger than the
ones between them, so the eye finds the hour.

```yaml
time_grid:
  slot_minutes: 15
```

`axis_width` sets the width of the label gutter. The default, `max-content`, fits the widest
visible label with fixed padding on both sides. The only other value is a pixel length, and a
bare number is read as pixels, so `axis_width: 56` and `axis_width: 56px` are the same. Any
other length falls back to `max-content`, and the card logs a warning naming the value it
ignored.

```yaml
time_grid:
  axis_width: 56px
```

`show_axis_labels: false` removes the labels and keeps the lines, which is useful on a narrow
card where the lines are enough. Labels are on by default.

```yaml
time_grid:
  show_axis_labels: false
```

### How Often the Axis Is Labeled

`axis_label_minutes` sets how often the time gutter names a time: every `30`, `60`, `120` or
`180` minutes, `60` by default. At a small `hour_height` sixteen hour labels crowd each other,
and a label every two hours is the way out:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_hours.png" alt="A grid card with a custom day window, half-hour slots and two-hourly axis labels"><br>

A custom window with half-hour slots and a label every two hours. Narrowing the window and
thinning the labels keeps a long day readable without making the card taller.

```yaml
time_grid:
  hour_height: 24px
  axis_label_minutes: 120
```

- Labels and lines are separate: [`slot_minutes`](#ruling-the-axis) sets how often a line is
  drawn and `axis_label_minutes` how often one is named, so a half-hourly label can sit where
  there is no line.
- Below the hour every label carries minutes: `12:00`, `12:30`, `13:00`, or in 12-hour format
  `12:00 PM`, `12:30 PM`. Those are wider, and the default `max-content` gutter grows to fit them.
- Labels and lines both count from midnight, as a clock does, not from the top of the window: a
  window starting at `06:30` is labeled `7`, `8`, `9` every hour and `6:30`, `7:00`, `7:30` every
  half hour, and one starting at `07:00` is labeled `8`, `10`, `12` every two hours.
- The window's end is labeled only when it falls on the label cadence, and ruled only when it
  falls on the line cadence. A window ending at `24:00` is labeled as midnight, at every cadence.
- Labels never make the card taller: the gutter is clipped at the foot of the time body.

::: details Labels and Lines at the Window's End

With hourly lines and hourly labels, `end_time: 21:00` gets both a label and a line, and
`21:30` gets neither. `21:30` at `slot_minutes: 30` gets the line without a label, and `21:30`
at `axis_label_minutes: 30` gets the label. Where the closing line is drawn, a block running to
the foot of the window ends against it.

:::

### Grid Lines

A grid draws four kinds of line, each with its own options. Three start in a light gray,
`var(--divider-color)` at 75%. The one under the date row, like Month's under its weekday names,
is drawn stronger, in the theme's text color at 18%. A color you set is drawn exactly as
written.

| Rule                                                  | Option                                                      | Default |
| ----------------------------------------------------- | ----------------------------------------------------------- | ------- |
| Vertical, between day columns                         | `day_separator_width` / `day_separator_color`               | `1px`   |
| Horizontal, between the date row and the all-day band | `day_header_separator_width` / `day_header_separator_color` | `1px`   |
| Horizontal, under the all-day band                    | `allday_band_line_width` / `allday_band_line_color`         | `2px`   |
| Horizontal, across the time body                      | `hour_line_width` / `hour_line_color`                       | `1px`   |

```yaml
time_grid:
  day_separator_width: '1px'
  hour_line_color: var(--divider-color)
  allday_band_line_width: '3px'
  week_separator_width: '2px'
  month_separator_width: '3px'
```

- **Between day columns,** `day_separator_*` runs from under the date row to the foot of the
  grid. Grid view draws it by default, and the card-level value is left to the list and column
  layouts, so set it inside `time_grid:`. `day_separator_width: 0` removes these lines and
  nothing else.
- **Under the date row,** `day_header_separator_*` is one line across all the day columns. It is
  drawn only when there is an all-day band to close off: when the days shown hold an all-day
  event, or while you [add one in the grid](/features/actions#drawing-an-event-in-grid-view).
  Without a band, the line under the band takes its place.
- **Under the all-day band,** `allday_band_line_*` is a heavier line of its own.
- **Across the time body,** `hour_line_*` rules every hour and every `slot_minutes` step between,
  at the same width, and the closing line at `end_time` where the cadence lands there.
  `hour_line_width: 0` removes them all.

The date row, the week numbers and the weekend tint are not affected by these options.

::: warning Changed in v6
Grid's lines are stronger than in v5, which drew all four in `var(--divider-color)` at 50%. To
keep the v5 look, set the four colors in `time_grid:`. See
[What Else Changes on an Existing Card](/guide/upgrading#what-else-changes-on-an-existing-card).

```yaml
time_grid:
  day_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
  day_header_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
  allday_band_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
  hour_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
```

:::

::: details More About Grid Lines

- The day lines cross the all-day band, and a banner over several days paints over them. Month
  lines win over week lines, and week lines over day lines.
- The date-row line crosses the gaps between day columns and begins and ends where the hour
  lines do.
- Where a `slot_minutes` line falls on an hour, the two coincide and the hour reads a shade
  heavier.

:::

## 🟢 The Now Line

A green pill on the hour axis shows the current time, and a line runs from it at that height:
faintly across every day, and solid across today, with a dot where today's column begins. Where
today is the first day and the pill is drawn, its line starts at the pill, with no dot. So you see
the time and how far through the day you are from across the room. `show_now_line` turns it on
and off; it is on by default.

```yaml
time_grid:
  show_now_line: true
  now_color: 'var(--error-color)' # Your theme's red instead of the card's green
```

- The pill reads the time as the card writes it, `14:50`, or `2:50` with a 12-hour clock, where
  the hour labels beside it already say AM or PM. The hour label it covers is hidden while it
  does.
- Both lines are thin and run over everything in the hours, the text of events and to-dos
  included, so they never break where events overlap. The faint one is mostly transparent, so what
  it crosses stays easy to read. Only an event you drag is drawn over them, and a press on a line
  reaches the event under it.
- Nothing is drawn while the days shown do not include today, or the current time falls outside
  the hours shown.
- The pill takes no room of its own: it sits in the card's padding beside the hour labels, and
  the days stay where the labels put them. Only where that padding is too narrow, under a larger
  `time_font_size` or with the days scrolling sideways, does the axis widen for it, the same with
  or without today shown, so paging never moves the days.
- A fixed [`axis_width`](#ruling-the-axis) too narrow for the whole pill, 44px at the default
  label size, or `show_axis_labels: false`, keeps the lines and draws no pill.
- The line moves on as each minute begins. At the first and last minutes shown the pill stays
  inside the hours, so it can stand a little off its line.

### Coloring the Now Line

The pill, both lines and the dot take `now_color`, the green list and column view give an event
under way. Set at the top level, it colors every layout; set in `time_grid:`, grid view alone.

```yaml
now_color: '#0b8043' # Grid view and the other layouts
time_grid:
  now_color: 'var(--error-color)' # Or grid view alone
```

- The color is drawn as list view draws "Now": mixed toward your theme's text color, a shade
  darker on a light theme and lighter on a dark one, so the lines stand off the card in both.
  The pill writes the time in your theme's background color, so it stays readable on a
  transparent card too. The default emerald comes out `#007745` on a light theme and `#58ecb1` on
  a dark one, and the time on it reads at 5.4:1 and 12.6:1.
- Any CSS color works. Quote a hex value, as above: YAML reads an unquoted `#` as the start of a
  comment, and the color would be lost.
- In a browser without `color-mix()`, before Safari 16.2, the color cannot be mixed: a
  `now_color` other than the default emerald is drawn as written, so pick one the time reads on,
  and the emerald in your theme's text color.

::: details High Contrast & Forced Colors

With your system's forced colors on, the pill takes the highlight color, and today's line and
dot the text color. The faint line is left out.

:::

## 🔢 Week Numbers

Week numbers label each week in a pill above the date columns, so a long window shows where
one week ends and the next begins. `show_week_numbers` turns them on, numbering weeks `iso` or
`simple`; the default, `null`, shows none.

```yaml
show_week_numbers: iso
show_current_week_number: true
```

- A pill sits above the first visible day and above each day that starts a week, so a window
  that straddles two weeks labels both.
- `show_current_week_number`, `true` by default, labels the first visible week. Set it to
  `false` to hide only that pill, which is usually a partial week; later week boundaries are
  still labeled.
- Every day column has a cell in the week-number row, hidden where no week starts, so the date
  row keeps one height.
- The pills match column view's. How `iso` and `simple` count weeks, and the pill's size and
  colors, are under
  [Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators).

## 🌗 Shading the Weekend

`weekend_background_color` tints the weekend's day columns, so the shape of a week is visible
before you read a date. It is on by default, in a faint mix of the theme's own text color that
darkens a light theme and lightens a dark one:

```yaml
time_grid:
  weekend_background_color: 'rgba(230, 124, 115, 0.12)'
```

- Keep it faint, since event text sits on top of it. `transparent` turns it off.
- It lives in `time_grid:` rather than beside the card-level `weekend_*` text colors. Month view
  takes the same option in `month:`; see
  [Shading the Weekend & Today](/features/month-view#shading-the-weekend-today).
- The tint runs from just under the date row, through the all-day band and down the hours, as
  one continuous column. The date row itself stays clear.
- Which days are shaded comes from the
  [country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only),
  so this is Friday and Saturday in Israel and Sunday alone in India, whatever language Home
  Assistant runs in. With no country set, Home Assistant's language decides instead. The
  [`weekend_*` date colors](/features/layout-appearance#date-column-customization),
  [`days_of_week`](/features/filtering#showing-a-calendar-on-weekdays-only) and a to-do's
  [**This Weekend**](/features/todos#adding-from-a-list) use the same definition.

::: details Where Two Weekend Days Meet
Where two weekend days sit next to each other, the tint also fills the gap between them, so a
Saturday and Sunday read as one block rather than as two stripes. It never spills into the gap
beside a weekday, and a window that shows only one half of a weekend tints only that column.
:::

## 📍 Shading Today

`today_background_color` tints today's column the way the weekend shading tints a weekend's, so
today stands out before you read a single date.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_today.png" alt="A Monday-to-Sunday week in grid view on a Wednesday: Wednesday's column tinted from under the date row to the foot of the hours, a pill reading 12:10 beside the hours with the now line running from it, and Saturday and Sunday in the weekend's own gray"><br>

It is off by default, and any CSS color turns it on:

```yaml
time_grid:
  today_background_color: 'color-mix(in srgb, var(--primary-color) 12%, transparent)'
```

- Keep it faint, since event text sits on top of it. A mix of a theme color, as above, follows
  your theme; a fixed color such as `'rgba(3, 169, 244, 0.12)'` works too. `transparent`, the
  default, turns it off.
- It runs from just under the date row, through the all-day band and down the hours, under the
  hour lines and the events, exactly as the weekend shading does. At midnight it moves to the
  next day's column.
- When today falls on the weekend, today's color replaces the weekend shading on that column
  rather than mixing with it. The rest of the weekend keeps its own shade.
- It lives in `time_grid:`. Month view takes the same option in `month:`.

::: details Today Beside a Weekend Day
The weekend shading fills the gap between two weekend days. With today's tint on and today a
Saturday or a Sunday, the gap between the two stays clear, as it does beside a weekday, so
today reads as a column of its own.
:::

## 📅 All-Day Events

All-day events get a band of their own between the day headers and the hours, and so does a
[timed event a full day or longer](#long-timed-events-as-banners). A multi-day event is **one
banner spanning its days**, not a chip repeated in each. `allday_band_max_rows` caps how many
rows the band may grow to, `3` by default:

```yaml
time_grid:
  allday_band_max_rows: 3
```

- A banner for an event that starts before the first column or ends after the last one carries
  a small arrow on that side and is squared off there, so a week-long holiday reads as
  continuing past the card's edge. An end where the event really starts or finishes is
  rounded into a full pill.
- All-day banners show the calendar's
  [label](/features/core-settings#available-options-for-entity-configuration-objects) and the
  title, filled with the calendar's color and with no accent bar. A picture is held to the
  height of the line, whatever `label_image_size` says. The title takes the calendar's own
  [`color`](/features/core-settings#available-options-for-entity-configuration-objects) where
  one is set, and the card's `event_color` where it is not. A banner sits on a tint of the
  accent, so the calendar's `color` is mixed toward your theme's text color to stay readable
  there; a calendar without one keeps today's look. Banners follow background opacity and
  past-event dimming, but time badges, location, description, event weather, countdowns and
  progress bars stay out of the band. A timed banner adds its start and end times and nothing
  else. With
  [`show_duration`](/features/event-content#event-duration) either kind adds the event's length
  after its title, "Weekend away (3 days)", as a total where the banner shows only some of the
  event's days, cut off at the card's edge or with days left out of it, "(5 days total)".
- Where not all of a day's banners fit, its last row is **+N more** alone, which counts the banners
  it cannot show and opens the day's panel, so a week of long events cannot push the hours
  off the bottom of the card. A banner is drawn only where every day it spans has room for it, so
  one crossing such a day is counted on each of its days, as Month counts a bar. Positive
  fractional caps round down to whole rows, with a minimum of one. A
  [search](/features/header-toolbar#searching-the-card) pick it counts opens that day's panel, with
  the event rung there.
- A [to-do](/features/todos#on-calendar-days) with a date alone takes a row of the band its
  day's all-day events leave free, and one with a time is a marker at its time. One you are
  [adding](/features/todos#adding-events-to-dos) from a press in the grid is drawn the same way
  while the form shows it, if it is due on a day the grid shows.

::: details Filters & Duplicate Calendars

- A per-calendar weekday/weekend filter can leave gaps in a banner. The banner joins adjacent
  visible columns where that event qualifies, but never crosses an excluded column that another
  calendar keeps visible. Its arrows still refer to the original event.
- With [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events), only
  eligible calendar copies contribute on each date. If those contributors change, the banner
  separates into runs, so a shared-event color does not extend into dates where only one
  calendar qualifies.

:::

### Long Timed Events as Banners

A timed event that lasts a full day or longer, such as an on-call week from Monday 10:00 to
Friday 16:00, is drawn as one banner in the all-day band rather than as a block filling every
day's hours, so the hours stay clear for appointments. It keeps its times: the start is written
at the banner's start, the end at its end, and the popover shows both.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_week_medium.png" alt="A grid card showing Monday to Friday: a conference from Thursday 07:00 to Friday 16:00 drawn as one banner in the all-day band, 7:00 at its start and 16:00 at its end, with Thursday's and Friday's appointments in the hours below it"><br>

A two-day conference above the hours, its times at its ends.

`multiday_banners` turns this off:

```yaml
time_grid:
  multiday_banners: false
```

| Option             | Type    | Default | Description                                                                                                                                                                                    |
| ------------------ | ------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `multiday_banners` | boolean | `true`  | Draw a timed event a full day or longer as one banner above the hours, its times at its ends. Grid and month view only, so it belongs in `time_grid:` or `month:`; a calendar's own value wins |

- **A full day or longer** means the event ends at least two dates after it starts, or on the
  next date at or after the clock time it started at: Monday 10:00 to Tuesday 10:00 is a banner,
  Monday 10:00 to Tuesday 9:59 is not, and Monday 10:00 to Wednesday 9:00 is. A night shift
  from 22:00 to 06:00 stays in the hours, and so does an event from midnight to midnight, which
  takes up a single date.
- **The banner covers every day the event takes up time on**, the first and the last included.
  An end at midnight does not count the day that midnight opens, and like a start at midnight it
  draws no time.
- **A time is drawn only at an end the card shows.** An event running past the first or last day
  shown carries the same arrow as an all-day banner on that side. On a narrow banner the
  event's length gives way first, then the end time, then the start time, so the title stays. `show_time: false` draws no
  times and `show_end_time: false` only the start.
- **Per calendar:** set `multiday_banners` on a calendar to keep its long events in the hours,
  or to draw them as banners on a card that turned them off. To choose by title, list the
  calendar twice with opposite filters:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        allowlist: Shift
        multiday_banners: false # long shifts stay in the hours
      - entity: calendar.work
        blocklist: Shift # everything else follows the card
```

- A banner cannot be [dragged](#moving-events-by-drag); change its times in the popover.

::: details Clock Changes, Duplicates & Past Days

- Lengths are read on the wall clock, so a day the clocks change counts as a full day whatever
  its length: noon to noon across the 23-hour spring day is a banner, while 11:30 across the
  25-hour autumn day is not, though it is more than 24 hours after noon.
- With past events hidden, a banner keeps its earlier days until the whole event has ended, as
  an all-day banner does.
- With `filter_duplicates`, an event two calendars carry is drawn the way the calendar listed
  first draws it, on every day: never a banner on some days and blocks on others.
- A timed banner counts against `allday_band_max_rows` like any other, and draws its title and
  times only: no progress bar, countdown, location, description or weather.

:::

## 🏊 A Lane per Profile

`lanes: true` gives each [profile](/features/people#one-lane-per-profile) a fixed slice of every
day, named under every date, so a profile's events stay in one place whatever the others hold. Set in `time_grid:`, it draws lanes in grid view alone:

```yaml
view: grid
lanes: true
```

Events that overlap within one profile share its slice, as the next section describes. See
[Calendar Lanes](/features/lanes) for sharing a lane between profiles, telling lanes apart and
how narrow a lane may be.

## 🔀 Overlapping Events

When events overlap, one that starts well inside a longer one is drawn on top of it, slightly
indented, the way macOS and Google Calendar draw a day. A school morning or a day-long trip no
longer halves the width of everything that happens during it.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_overlaps.png" alt="A grid card with overlapping events stacked: on Wednesday two events that start together share the width and a third is drawn on top of one of them; on Thursday three errands are drawn on top of a day-long conference"><br>

On Wednesday, QA Window and Sprint Review start together and share the width, and Client Call,
half an hour later, is drawn on top of Sprint Review. On Thursday the errands sit on top of the
conference, a little indented, so its title stays readable above them and its edge beside them.
The conference runs from Thursday morning into Friday, so by default it would be a
[banner above the hours](#long-timed-events-as-banners); this card sets
`multiday_banners: false` to keep it in the hours.

The event drawn on top keeps nearly the whole column, and the longer one stays visible along its
leading edge. Events that start together are drawn side by side instead, because both need the
same rows at the top for their titles. The longer one comes first, and once the shorter one is
over, the longer one has the full width again for anything that starts inside it later. This is
the default, `overlap_layout: cascade`.

### When an Event Is Drawn on Top

On a card at the default size, "well inside" means at least half an hour below the longer
event's top. Closer than that, the two go side by side. An event that starts before the
visible hours counts from where it is drawn, the top of the axis, not from its real start.
None of this needs configuring.

::: details When Half an Hour Is Not Enough
With a shorter hour or larger event text, the card asks for more, so the longer event keeps
room for its title above: fifty minutes at a `30px` hour, or with `20px` event text. On a card
squeezed so far that no title would fit above anything, every overlap goes side by side.
:::

### Nothing Is Drawn Under Another Event

A longer event's text keeps to the part of it nothing covers: the rows above the first event
drawn over it, and the width beside any event that started with it. Within that part it shows
what fits in the usual order, the title first, then the time, then location and the rest, so
a long event with something starting half an hour in keeps its title, and its time once the
gap is large enough for both. When two events overlap, neither one's text is ever printed
underneath the other.

- A faint outline in its own calendar's color runs around a block drawn on top, so two events
  from the same calendar stay apart.
- A reminder or a very short event is drawn taller than it lasts, so on a compressed axis an
  event starting soon after it, without overlapping it, can still cover its lower edge. This
  happens in either layout; a larger [`hour_height`](#how-tall-an-hour-is) helps.

::: details Deep Overlaps & Translucent Themes

- A block drawn on top hides the event underneath it but not the grid: the hour lines and the
  weekend shading run through it as through any block, and its color is its own rather than a
  mix with the one beneath.
- If your theme makes the card background translucent, the event underneath shows through
  faintly, just as the dashboard shows through the rest of the card. Its text never does,
  because none is ever placed there.
- Overlaps nest at most three deep. If nesting would ever squeeze a block narrower than the
  column split evenly among one event more than `max_simultaneous_events` allows, which is a
  quarter of it at the default, those events go side by side instead.

:::

### Side by Side Instead

`overlap_layout: columns` splits the column between overlapping events for their whole length,
the way Outlook draws a day. Every overlap then reads as parallel lanes, which makes it easiest
to count how many things happen at once:

```yaml
time_grid:
  overlap_layout: columns
```

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_overlaps_columns.png" alt="The same grid card drawn with overlap_layout: columns, showing three simultaneous events side by side on one day, beside a two-lane conference day"><br>

The same two days side by side. Three events at once share Wednesday's column, and Thursday's
conference, kept in the hours as above, keeps half the width all day. Each lane narrows rather than hiding anything.

### How Many Fit Side by Side

`max_simultaneous_events` caps how many events share the width side by side, `3` by default.
The rest collapse into a narrow `+N` strip at the column's edge, which says how many it stands
for, lists their titles on hover and opens the day's panel when pressed, so nothing is hidden
without being counted:

```yaml
time_grid:
  max_simultaneous_events: 3
```

- Raise it if you routinely have four or five things at once and would rather see them all
  narrow; lower it to keep blocks readable.
- Where a column is too narrow for that many titles, fewer are drawn, from the first event on, and the
  rest join the strip. A wider column shows them again.
- It counts only events drawn beside each other, so in the default layout an event drawn on
  top of another is never collapsed into the strip.
- A strip only gathers hidden events that overlap one another. Three separate errands hidden
  beside a long conference get a `+1` each, at their own times, rather than one `+3` stretched
  across the hours between them.
- Positive fractional caps round down to whole lanes, with a minimum of one, just like the
  all-day row cap.

::: details How Wide the Strip Is
The events that are drawn share the rest of the width, so at a cap of `1` the first event keeps
all of the column but the strip. The strip widens with a larger `time_font_size`, and never
takes more than a quarter of the space it sits in, unless the count needs more. In a very narrow
column the count is drawn smaller, so it never reaches into the next day.
:::

### What a Block Shows

A block shows what fits, in a fixed order: the title first, then the time, then location and
the other details, from the same event content as list and column view. Its height comes from
the event's length and its width from how the overlap layout shares the column, so a long
meeting in a busy lane can be tall enough for a time and far too narrow for one. Whatever does
not fit is left out whole, never cut part way.

- A title needs room for one full line, the time for a full title line plus a full time line,
  and location for one more line. A location or description longer than the room left stops at
  the last line that fits, ending in "…".
- A long title takes two lines, then the time takes one, and the title goes on with the lines that
  are left. It stops at the last line that fits whole, ending in "…" when more follows.
  `title_max_lines` above `0` stops it sooner; grid draws at most three title lines however high
  you set it, and fewer on a short block. A scrolling title
  ([`scroll_long_titles`](/features/event-content#scrolling-long-titles)) stays on one line and
  moves instead.
- Event weather gets its own row under the time, as in column view, and the progress bar its
  own row under the title. A countdown trails the time; in a lane too narrow for it, the
  countdown gives way, not the time. Every block keeps its countdown, so
  `show_countdown: once_per_day` reads here as `true` does.
  [Time left](/features/event-content#time-left-on-a-running-event) trails the time the same
  way, on the block under way; a later block of an event that runs past midnight, which draws
  no time, shows it alone.
- Calendar labels, whether text, emoji, icon, picture or merged, sit before the title on its
  first line. That line counts toward the title's line limit, and the labels stay still while a
  scrolling title moves.
- All-day banners remain title-only.

::: details Time Rows, Narrow Lanes, Countdowns & Other Scripts

- A time row too narrow for its block gives things up in order: first the clock icon, then the
  end time moves onto a second line if the block is tall enough, then the end time goes, since
  the block's bottom edge already shows it, and only then the row. On an event running past
  midnight the end and its day count move and go together. It never shows a cut time:
  `10:00 - 1…` on a meeting ending at 12:00 would read as one o'clock, so the card shows a bare
  `10:00`, or nothing.
- Titles wrap only between words. A word wider than its block is cut short with "…", so
  "Quarterly review" reads "Quarte… review" rather than "Quarte rly review" over three lines. A
  hyphenated word can still wrap after its hyphen. A text label beside a wrapping title follows
  the same rule: in a narrow lane "David" reads "Da…" where it read "Davi" and "d", and "Anna
  Workshop" reads "Anna" and "Works…", with the title below. A label whose words all fit a line
  wraps as before, between its words or after a hyphen.
- Event weather's words can wrap beneath the temperature, between words only. Where a word is
  wider than the block, the row leaves out the condition's words, then the UV index, and keeps
  the icon and the temperature; only where the temperature does not fit either is the row left
  out. A countdown's words continue on the next line where the block has room. A finished block
  [counts up](/features/event-content#counting-up-from-past-events) in the same place, and the
  block that starts an overnight event counts from the event's end.
- A block left showing nothing but its title keeps it centered only while the title nearly
  fills the block; a tall, narrow one keeps it at the top.
- Larger `time_font_size` values add room between the title and the time. In a tight block
  that extra spacing gives way before a line of content does.
- If your theme or `event_font_size` makes a detail row taller than its block, the card hides
  the optional detail rows rather than showing one partly clipped.
- A countdown's dot stays at the end of the time's line, and the clock icon stays wherever it
  fits beside the time. Where the block has no room for the countdown's extra line, the clock
  gives way first and then the end time, so the countdown can follow the time on its line.
  Where its dot cannot follow even the start time, or its words are wider than the block, the
  block draws its time exactly as it would with `show_countdown: false`; where no time leaves
  room for its words on their line and the block has no line to spare, it draws the time on one
  line, without the countdown.
- A first word wider than the room the labels leave is cut short on their line, so in a narrow
  lane "Birthday lunch" beside a picture reads "Birth…" with "lunch" below it, rather than
  leaving the picture on a line of its own. Wrapped lines start at the block's edge, under the
  labels, rather than indented to line up with the title as in list and column view.
- Titles in Chinese, Japanese and other scripts written without spaces wrap between
  characters. Titles in Thai and its neighbors wrap between the words the browser finds, and
  titles containing a right-to-left script such as Hebrew or Arabic wrap as the browser
  decides. In both, only the first word is a word of its own, cut short like any other, and
  the title starts beside the labels the same way.

:::

### Short Timed Titles

A small block does not have to lose its title just because it cannot hold the usual padding:
when no complete first label/title line would fit, grid fits a smaller one instead. There is no
option for it and no adjustable minimum. Large text on a compact axis, as here, is where it
shows:

```yaml
view: grid
profiles:
  - calendars:
      - entity: calendar.anna
        label: Anna
        show_avatar: false
  - calendars:
      - entity: calendar.ben
        label: 'mdi:calendar'
        show_avatar: false
time_grid:
  event_font_size: 20px
  hour_height: 48px
  title_max_lines: 2
```

- Grid first tries the title on one centered line at your configured font size.
- If that still does not fit, it shrinks the title and its labels together to the largest size
  that fits, never below `10px` for the title or any text or emoji label.
  Every calendar label stays, merged labels included, and text, emoji, icons and pictures keep
  their relative sizes, colors, order and proportions.
- A fitted title that is too long scrolls with `scroll_long_titles: true`, like any other
  title, and ends in "…" without it. It is the block's only line, so the time and other
  details are left out. Normal text returns when more room becomes available.
- Some blocks still cannot show a useful line: large labels, unusually tall line spacing or a
  very narrow lane can leave no room for the labels plus meaningful title text. Grid then leaves
  the block visually empty rather than showing a label or "…" alone, so a quarter-hour event is
  not guaranteed to show text at every card height or font. In a
  [lane](/features/lanes#telling-lanes-apart) it shows its label alone instead where that fits,
  unless the lane's header under the date already does.
- Screen readers still get each timed event's full information, even where its block shows
  little or none of it, beginning with
  [whose it is](/features/people#telling-profiles-apart-without-avatars).

::: details More About Fitted Titles

- A text part that is already smaller is neither enlarged nor reduced further, and can stop the
  whole group from shrinking; grid never sizes the labels and the title apart to get around it.
- Whenever the usual first line fits, wrapping, line limits, detail rows and scrolling are
  unchanged. A later line that does not fit is left out, with the line before it ending in "…",
  and never makes the font shrink.
- When the block's height leaves out every detail row but the usual title fits, grid centers that
  title without shrinking it or forcing two fitting lines onto one. A tall title-only event whose
  details were turned off or absent keeps its usual alignment.
- Overflowing timed titles, fitted ones included, join the card's
  [shared forward starts](/features/event-content#scrolling-long-titles). Blank blocks, all-day
  banners and `+N` strips never join, and labels and pictures stay still.
- The screen-reader text follows the card's language, describes continuations by the event's
  original times, and leaves out details you turned off. It adds no event action or keyboard
  tab stop; [`event_tap_action`](/features/actions#tapping-an-event), unless it is `none`, adds
  both. All-day banners and `+N` strips are outside this fallback.

:::

::: tip Keep Detail Rows Short
Grid blocks have less room than list rows. If you show location and description in the
grid, cap the optional detail rows to one or two lines so the title stays readable. Grid
hides locations by default, so turn them on inside `time_grid:`:

```yaml
show_description: true
time_grid:
  show_location: true
  location_max_lines: 1
  description_max_lines: 2
```

:::

## ✋ Moving Events by Drag

In grid view you can move a timed event to another time or day by dragging its block, as in
Calendar on macOS. It works wherever a tap or a hold opens the event in the
[event popover](/features/actions#the-event-popover), as a tap does by default, and the popover
can change it; there is no option of its own, and
[`allow_event_edit: false`](/features/actions#narrowing-what-the-popover-offers) turns it off
along with editing.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_drag.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A family's week in grid view on a tablet: a finger holds Bike repair on Friday at 16:30 until it lifts, drags it to Saturday at 11:00, lets go, and later drags it back, with Home Assistant's Undo notice after each move"></video><br>

Hold the event until it lifts, drag it to another day and time, and let go: it is saved there at once. The second drag puts it back.

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
view: grid
```

- **With a mouse,** press on the event and drag at once. A click that does not move still opens
  the popover.
- **On a phone or tablet,** hold the event for half a second, until it lifts, then drag. The page
  does not scroll while you do. Only a finger on the event lifts it, not one held just beside it.

A long press let go before the event has moved, by mouse or finger, does what it does in the other
layouts: the event's hold action, such as opening the popover under `event_hold_action: details`,
else the card's `hold_action`, and with neither, what a tap does.

The event follows the pointer in quarter hours, keeping its length and the minute it starts at
within its quarter, so one at 10:10 moves to 10:25 or 9:55. Drag sideways to move it to another
of the days shown. It stays on the day you drop it on: an event that would run past midnight
stops where it still ends by then. If the destination day is too short to fit the whole event,
letting go puts it back without saving. While you drag, it is drawn where it would go, with its new
times; let go, and it is saved there at once. Let go where it started, or press Escape, and
nothing changes. If the hours move under your finger meanwhile, as when a new all-day event needs a
row, the drag ends without saving anything; drag the event again.

Once a move is saved, a notification at the bottom of the screen says where the event went, such
as "Moved to 13:45", with the weekday when it moved to another day, and offers **Undo** for 8
seconds. Undo puts the event back as it was. Only a single event gets the notification; a
repeating one asks first, as below.

A repeating event opens the popover at its new times when you let go, and moves its repeat with it
as a change of times in the popover does. One occurrence of a series asks whether the move is for
**Only this event** or for **This and all future events**, and **Save** waits until you choose; a
series the calendar returns whole shows **Save** alone. **Cancel** puts it back.

If Home Assistant refuses the change, the event goes back where it was, and Home Assistant shows
why at the bottom of the screen.

A drag moves an event only where the popover could change it: on a calendar whose integration
[can edit events](/features/actions#what-each-integration-allows), such as a Local Calendar, and
not with [`allow_event_edit: false`](/features/actions#narrowing-what-the-popover-offers) or for
an event the popover would show [read-only](/features/actions#when-the-card-leaves-them-out). It
moves timed events that start and end on the same day. A drag cannot:

- move an all-day event, or one running into another day (change those in the popover);
- take an event past the days shown, or to another calendar;
- change an event's length;
- move anything while the card is being edited.

::: details Other Ways a Drag Is Canceled
Touching the screen with a second finger also leaves the event where it was, and so does the
card turning to other days while you drag.
:::

## 📱 Fitting Narrow Cards

When a card is too narrow for all its days, grid view sheds day columns one at a time rather
than all at once, so the card stays useful as it narrows. It works as
[column view's fallback](/features/column-view#showing-fewer-columns-on-narrow-cards) does, with options
of its own inside `time_grid:`.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_week_medium.png" alt="A seven-day grid card at a narrower width, showing five of its days"><br>

A seven-day card given room for five.

```yaml
view: grid
days_to_show: 5
time_grid:
  min_day_width: 100
  min_days_to_show: 1
  min_days_fallback: list
```

- `min_day_width`, `100` by default, is the narrowest a day column may be, in pixels, before the
  card sheds a day. Column view's default is `140`.
- `min_days_to_show` defaults to `1`, with or without date navigation (Columns' default is one,
  and only with it), so a narrow five-day grid
  becomes a one-day view of today, with its now line.
- `min_days_fallback` decides what happens when even `min_days_to_show` does not fit:
  - `list`, the default, switches to the list layout. Lanes alone never do that: one day
    [shows them all, scrolling sideways](/features/lanes#how-narrow-a-lane-may-be).
  - `cramp` keeps the grid: each day keeps `min_day_width`, or what its
    [lanes](/features/lanes#how-narrow-a-lane-may-be) need where that is more, and the days
    scroll sideways while the hours stay at the start. A touch swipe scrolls the days, and a
    fresh swipe past a settled scroll edge
    [turns the page](/features/header-toolbar#paging-through-dates). If the days fit without
    sideways scrolling, swipe either way to page. The arrows still page. Every new page opens at
    its first day. A switch to another layout that scrolls its days starts there too, unless you
    scrolled: then it shows [what you were reading](/features/header-toolbar#switching-between-layouts).
- The days that stay always include today, and they move on at midnight.
- Beside a docked [to-do sidebar](/features/todos#the-sidebar), the days fit the room left beside
  it, so the grid may show fewer of them there. Where it would switch to the list layout or cram
  its days, the sidebar stays out. One day with [lanes](/features/lanes) scrolls sideways to
  those that don't fit beside it: the sidebar opens by itself while more than half of the lanes, and two
  at least, stay whole, and by its button while two do. A day opened from another layout leaves the
  sidebar as it was.

In the visual editor these sit under **Narrow Cards** on Grid's Size & Spacing, with the same
**When Too Narrow** choices as
[column view's](/features/column-view#setting-it-in-the-visual-editor). Grid's **Keep the days,
scroll sideways** also writes `min_days_to_show` at the number of days shown, since Grid would
otherwise drop days down to one before scrolling them, unless a lower **Down To** is already set,
which stays.

::: warning Dropped Days Are Not Marked
The card does not draw a marker saying days before or after the visible ones were hidden. If
seeing the whole range matters more than the minimum column width, set both options, using your
day count:

```yaml
time_grid:
  min_days_to_show: 7
  min_days_fallback: cramp
```

`cramp` alone still sheds days down to one before it scrolls them.
:::

::: details Which Days Stay & How Wide a Card Must Be

- At the default spacing and content-sized axis, three grid days need 383px before hysteresis, or 399px when the card opens on the grid, is switched to it or is reset to it.
  A grid already drawing three keeps them while the card narrows to 367px.
- The days that stay start at today and run forward, reaching back to earlier days only when
  the range ends before the columns are full. A `start_of_week` grid two columns wide on a
  Wednesday shows Wednesday and Thursday, not Monday and Tuesday.
- A range that lies entirely ahead keeps its first days, and one that lies entirely behind
  keeps its last.

:::

## 🎨 Overriding Options in Grid View

A block on a time axis is much smaller than a full-width row, so a value tuned for the
list layout is often wrong in it. The `time_grid:` block holds the values that apply only when
the card renders as a grid, exactly like `column:` does for the column layout:

```yaml
view: grid
show_description: true
time_grid:
  show_description: false
  title_max_lines: 2
```

Anything the block does not mention keeps its top-level value, except for the fourteen
options listed below. In the visual editor, open Grid under **Layouts** to edit these values
directly without changing the card.

Options that decide which events the card loads, such as `start_date` and `profiles`, are
card-wide and ignored inside `time_grid:`, and so are others that act on the card as a whole,
such as the actions and the `toolbar`; see
[Options That Cannot Be Overridden](/features/column-view#options-that-cannot-be-overridden).
`days_to_show` is the exception, so a grid can show one week while the list shows two:

```yaml
days_to_show: 14
time_grid:
  days_to_show: 7
```

See [Showing a Different Number of Days in Each Layout](/features/layouts#showing-a-different-number-of-days-in-each-layout).

### A Full Week Without Dimming

Grid shows finished events by default, but dims their contents to 60%, just like List
and Column. Use `past_event_opacity: 100` inside `time_grid:` to retain full-strength
contents throughout the week without changing the other views:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
view: grid
start_date: start_of_week
first_day_of_week: monday
days_to_show: 7
time_grid:
  min_days_to_show: 7
  show_now_line: true
  past_event_opacity: 100
```

This applies to timed-event contents and all-day banner titles, not their background
fills or accent bars. The now line is independent: hiding it or pointing `start_date` at
another week does not change opacity. If the card is too narrow and falls back to List,
List's opacity applies instead. See [Past Events Display](/features/event-content#past-events-display)
for fractional percentages, clear-to-inherit behavior, and why zero is not a visibility
switch.

## 🔀 Options That Start From a Different Default

Fifteen shared options do not inherit their top-level value in grid view. **Default** is
the top-level default, and **Grid Default** is what grid view uses instead:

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

In YAML written for an earlier version, with `time_grid:` and no `config_version: 8`, these defaults
take precedence even when you explicitly set a different top-level value. For example, `event_background_opacity: 5` at the top level does not change Grid's tint,
and top-level `show_past_events: false` does not hide finished events in Grid. Set the
Grid values in the block:

```yaml
view: grid
event_background_opacity: 5
show_past_events: false
time_grid:
  event_background_opacity: 5
  show_past_events: false
```

On a card the visual editor has saved in v8's format, a top-level value takes precedence over these
defaults instead, and Grid reads it unless `time_grid:` holds a value of its own; see
[Switching an Existing Card to Grid](/features/editor#switching-an-existing-card-to-grid).

Set any of them inside `time_grid:` to change it back. Three are worth knowing:

- `show_location` is off, but a [tap on a block](/features/actions#tapping-an-event) opens the
  event's details, location included.
- `day_spacing` is the gap between day columns here, rather than the space between days.
- The five event text colors start at `accent`, so a block's text is drawn in its own
  calendar's color.

**→ [Event Text in Calendar Colors](/features/event-content#event-text-in-calendar-colors)** — the option values, and what is deliberately left out of them.

Grid also accepts the same day-header spacing option as column view:

```yaml
time_grid:
  day_header_gap: 12px
```

`day_header_separator_width` and `day_header_separator_color` are accepted here too, but
they draw one line across all the day columns rather than one in each day's header as in
column view; see [Grid Lines](#grid-lines) above.

## 🚫 Options That Do Nothing in Grid View

These options have no effect while the card renders as a grid, and the visual editor leaves
them out of Grid's pages; Open Links, a whole-card setting on Taps & Refresh, says **Not in
Grid** instead. Stored values are kept for the layouts they apply to.

| Options                                                                                                                            | In Grid View                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `split_multiday_events`                                                                                                            | Grid splits on its own: an all-day event, or a timed one a full day or longer, is one banner across its admitted columns, and a shorter timed event one block for each day it touches |
| `empty_day_text`, `empty_day_color`                                                                                                | There are no placeholder rows. `show_empty_days` still decides whether empty days get a column, and with it off, `show_empty_today` keeps today's                                     |
| `show_now_indicator`                                                                                                               | The [now line](#the-now-line) already runs through the event under way; list and column view show the [label](/features/event-content#the-now-indicator) instead                      |
| `compact_events_to_show`, `compact_days_to_show`, `compact_events_complete_days`, `compact_card_height`, `compact_card_max_height` | List-only, so they do nothing in column view either. They apply again if `min_days_fallback: list` drops the card to the list layout                                                  |
| `date_vertical_alignment`, `today_indicator_position`                                                                              | List-only: they describe the list layout's date cell                                                                                                                                  |
| `event_order`, `skip_first_events`                                                                                                 | List-only: the grid keeps time running forward and draws every day whatever its events                                                                                                |
| `month_separator_label`, `month_separator_label_color`, `month_separator_label_font_size`                                          | List-only: a month rule between two day columns is a vertical line in a gap with no room for words                                                                                    |
| `allday_badge`, `allday_badge_style`, `allday_badge_color`                                                                         | All-day events are banners with their own shape, and timed blocks never draw an all-day badge                                                                                         |
| `show_single_allday_time`, `show_multiday_allday_time`, `show_location_allday`, `show_description_allday`, `show_countdown_allday` | All-day events are [title-only banners](#all-day-events), with no time, location, description or countdown to switch                                                                  |
| `time_position`                                                                                                                    | A block lays out its own rows, so there is no title row for the time to join; list and column view move it [beside the title](/features/event-content#time-beside-the-title)          |
| `time_max_lines`                                                                                                                   | Grid fits each time row to its block, as [What a Block Shows](#what-a-block-shows) describes. Title, location and description line limits still apply                                 |
| `event_spacing`, `event_gap`                                                                                                       | A grid block sets its own padding and is placed by its time. `day_spacing` still sets the gap between day columns                                                                     |
| `open_links`                                                                                                                       | Location and description stay text in a block; [Links in Events](/features/actions#links-in-events) has the list and column behavior                                                  |
| `lanes_fallback`                                                                                                                   | A grid too narrow for its lanes shows fewer days, as [How Narrow a Lane May Be](/features/lanes#how-narrow-a-lane-may-be) describes; the plain list is a list's fallback              |
| `lane_separator_width`, `lane_separator_color`                                                                                     | A grid's lanes are slices of each day's hours, named under every date, with no line between them; see [Lines Between Lanes](/features/lanes#lines-between-lanes)                      |
| `day_line`                                                                                                                         | A block sits on its hours, with no run of rows for the [day line](/features/todos#the-day-line) to join; List and Columns draw it                                                     |

To edit any of these, open a layout they apply to under
**Layouts**, which leaves the card's layout as it is (the all-day badge controls are in **Layout
Defaults** too); see [Options for the Selected View](/features/editor#options-for-the-selected-view).
A calendar's own compact limit and multi-day splitting are on its page under **Calendars**,
which holds the options of every layout the card can show and says which layouts each applies
to, such as **Only in List**.

The other detail-row options still shape timed blocks but never reach the all-day band:
`show_progress_bar`, the grid's `weather → position: event`, per-calendar `label`, `label_type`,
`label_icon_color`, `label_image_size` and the title and weather line limits. `show_time` reaches it only to decide
whether a [timed banner](#long-timed-events-as-banners) draws its times.

**→ [Options With No Effect in Grid View](/reference/configuration#options-with-no-effect-in-grid-view)** — the same options in the configuration reference.
**→ [Grid-Only Options in the configuration reference](/reference/configuration#grid-only-options)** — full option table.
