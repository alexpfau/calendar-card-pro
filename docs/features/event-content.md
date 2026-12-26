# Event Content & Display

These options control what each event actually shows — its title, times, location, description, countdown and progress — and how the card behaves on days that have no events at all. It is also where [birthday ages and anniversary counts](/features/event-content#birthday-ages-anniversary-counts) live, which need no configuration at all.

## 📅 Calendar Events Display

These options set how event titles look and what the card shows on a day with no events:

```yaml
# Event title appearance
event_font_size: '14px'
event_color: 'var(--primary-text-color)'

# Empty days display
show_empty_days: true # Show days with no events
empty_day_text: 'Leftovers' # Replaces "No events" on any empty day
empty_day_color: 'var(--secondary-text-color)' # Color for "No events" text

# Or remove the card entirely when there is nothing to show
hide_when_empty: true
```

Font sizes on this page take a CSS length such as `14px` or `1.2em`, a percentage or a keyword
such as `large`, and icon sizes take a length only; a size the card cannot read falls back to
`14px` for the title and every icon, and `12px` for the time, location and description text. A
calendar's icon or picture [label](/features/core-settings#choosing-how-a-label-is-read) is sized
from `event_font_size`, whatever form it takes.

With `show_empty_days: true`, a day without events shows a "No events" message instead of being
left out, which keeps a long range evenly laid out.

::: details Sizes the Card Accepts

These rules hold for the font and icon size options on this page.

- **Font sizes** (`event_font_size`, `time_font_size`, `location_font_size`,
  `description_font_size`) take a length such as `14px` or `1.2em`, a percentage such as
  `120%`, a keyword such as `large`, or an expression such as `calc()` that works out to one.
- **Icon sizes** (`time_icon_size`, `location_icon_size`, `description_icon_size`) take a CSS
  length such as `14px`, `1em` or `0.875rem`, or a `calc()` that works out to one. A
  percentage or a keyword such as `large` falls back to `14px`; for an icon that follows the
  text around it, use `em`: `1.2em` rather than `120%`. A `var()` is passed on as written.
- A space before the unit is closed up, so `14 px` reads as `14px`. A size the card cannot
  read, such as a negative size, a misspelled unit or a word that is not a size, falls back to
  the default: `14px` for the title and every icon, `12px` for the time, location and
  description text.

:::

### Showing Today When It Is Empty

`show_empty_today` keeps today on the card when it has nothing scheduled, while every other
empty day stays hidden, so a free today still reads as free instead of vanishing.

```yaml
show_empty_days: false
show_empty_today: true
```

- Today gets the same "No events" message as any other empty day, including a custom
  `empty_day_text`.
- It is added beside the days that already qualified, so it never pushes an event day off a
  card whose `days_to_show` is full, and on a collapsed card it takes no
  `compact_days_to_show` slot.
- With `show_past_events: false`, a today whose events have all ended counts as empty and gets
  the row.
- Today has to fall inside the card's date window: a card that starts next week gains no row
  for it.
- While `show_empty_days` is on, the option changes nothing, because today is already shown.
  The editor offers it only while empty days are hidden.

Column and grid view show every day by default, so there the option changes something only once
empty days are turned off for that view as well:

```yaml
column:
  show_empty_days: false
  show_empty_today: true
```

::: details Today on a Collapsed Card

When the compact limits of a collapsed card leave out today's events, today gets no row at all
rather than being called free, because expanding the card shows those events.

:::

### Custom Empty-Day Text

`empty_day_text` replaces the "No events" message with your own words on every day the card
shows as empty. A meal-plan calendar reads far better with "Leftovers":

```yaml
days_to_show: 7
show_empty_days: true
empty_day_text: 'Leftovers'
```

- It applies wherever an empty day appears: a gap in a planned week, a range with nothing
  scheduled, or the single row the card shows when `show_empty_days` is off and there is
  nothing at all to display.
- The default message is prefixed with a ✓; your own text is not.
- While a calendar [can't be loaded](/features/performance#when-a-calendar-fails-to-load), an empty
  day says that the calendars that loaded have no events, instead of either.
- Your text is shown exactly as written, never translated or trimmed. Leave the option out, or
  set it empty, to bring back the translated default.
- It changes the wording only. Whether an empty day appears at all, and how many, is up to
  `show_empty_days` and [`show_empty_today`](#showing-today-when-it-is-empty).
- `empty_day_color` sets the message's color.

::: details More About the Empty-Day Text

- The single row of a card with nothing to show sits on the date its range is measured from,
  which is today only when [`start_date`](/features/start-date-offset) resolves to today: a
  card pointed at last week shows last week's date there.
- Your text is never migrated, so a message that happens to match an older default stays as
  you typed it, and a message of only spaces counts as your wording rather than as none.

:::

### Hiding the Card When Empty

`hide_when_empty: true` removes the card from the dashboard while the layout on screen has no
event to show on the days it opens with, after its filters, and the cards around it close the
gap. It comes back on its own as soon as an event shows up.

```yaml
hide_when_empty: true
```

- While you edit the dashboard the card always stays visible, so you can still select and
  configure it.
- Hiding wins over every empty-day placeholder: a card showing nothing but `show_empty_days`
  rows, a `show_empty_today` row or your `empty_day_text` still hides. To keep your own wording
  on screen, leave `hide_when_empty` off.
- Events count across the card's whole date range, after past-event and per-calendar filters,
  so finished events keep the card while `show_past_events` shows them. Events the card does
  not draw still count, so it stays visible when they fall outside grid view's hours, on days a
  narrow layout drops, or beyond a compact limit.
- In [Month](/features/month-view), events count from the day the month opens on, the start
  date or today, to the end of its weeks. An event earlier in the month does not keep the
  card, even though the month shows it.
- With `show_past_events: false`, the card goes once its last event has finished, without
  waiting for another calendar fetch.
- The card stays visible while a calendar cannot be reached, so an outage never empties it.
  It also stays while it is paged away from its own days or the calendar filter hides a
  calendar. _When the Card Stays Visible Anyway_, below, lists every case.

::: details When the Card Stays Visible Anyway

- A card the [date navigation](/features/header-toolbar#paging-through-dates) has paged away
  from its own days stays, so its arrows can bring it back.
- A card with a calendar hidden by the
  [calendar filter](/features/header-toolbar#showing-hiding-calendars) stays, with its filter.
- A card with a [to-do list](/features/todos) never hides: its lists are always something to
  show, and a card of lists alone has no events to count.
- The card hides for the layout on screen, even where another layout it can switch to, with
  [more days](/features/layouts#showing-a-different-number-of-days-in-each-layout), would draw an
  event. A layout picked with the
  [layout switcher](/features/header-toolbar#switching-between-layouts) is the exception: while it
  is on screen, events in the card's own layout keep the card too, so the switcher back to it
  stays.
- Compact mode limits never hide it: a card limited to zero events with
  `compact_events_to_show: 0` stays visible so it can still be expanded.
- A configuration error, such as a missing calendar entity, stays visible so the problem is not
  hidden silently.
- A calendar that cannot be reached is not an empty one, so the card never vanishes during an
  outage. It names the calendar in a "Couldn't load: …" line and keeps showing that calendar's
  last loaded events for up to 24 hours, or shows only that line when there is nothing to fall
  back on. See [When a Calendar Fails to Load](/features/performance#when-a-calendar-fails-to-load).
- A calendar [shown under conditions](/features/core-settings#showing-a-calendar-under-conditions)
  that hides from the person looking counts for nothing: neither its events nor a failure to load
  it keeps the card.

:::

::: details When a Finished Card Goes

With `show_past_events: false`, a card goes as its last timed event ends, or as its last
all-day event expires, at midnight or at its
[`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day) time. In
grid view with its now line on, it goes within the minute.

:::

## 🏷️ The All-Day Badge

By default an all-day event says so in words, on the same line as the clock icon. The all-day
badge draws that fact as a rounded pill in the calendar accent color instead, the way most
calendar apps do.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_allday_badge_title_v5.png" alt="The all-day pill wrapped around the event title, in each calendar's own color" width="600"><br>

Three options describe it — **where** the pill goes, **which** shape draws it, and in **which
color**:

```yaml
allday_badge: title # off, title or time
allday_badge_style: subtle # subtle, outline, tinted or filled
allday_badge_color: accent # accent, text, or any CSS color
```

All three are card-level, so a card shows pills for every calendar on it or for none. The pill is
drawn in List and Columns. Grid draws an all-day event as a banner holding its label and title alone, and
Month writes _All day_ in a row's time, so neither draws a pill; see
[Options That Do Nothing in Month View](/features/month-view#options-that-do-nothing-in-month-view).

### Where The Pill Goes

`allday_badge` names where the pill goes:

| Value   | What it does                                                                     |
| ------- | -------------------------------------------------------------------------------- |
| `off`   | The default. All-day events say so in plain words                                |
| `title` | The pill wraps the event title, the way Google Calendar and Apple Calendar do it |
| `time`  | The pill replaces the words on the time row, beside the clock icon               |

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_allday_badge.png" alt="The all-day pill on the time row, beside the clock icon" width="600"><br>

Above is `time`, and the image at the top of this section is `title`. They are two example
cards, with different events and themes. The `title` card also sets
[`show_single_allday_time: false`](#hiding-the-time-row), so the pill is the whole statement
instead of repeating _All day_ underneath it.

### Which Shape Draws It

`allday_badge_style` picks one of four shapes, from quietest to loudest, and all four work at
either position:

| Value     | What it draws                                  |
| --------- | ---------------------------------------------- |
| `subtle`  | A gentle wash, with no outline                 |
| `outline` | An outline only, with no fill                  |
| `tinted`  | Both — a gentle wash inside a matching outline |
| `filled`  | A solid pill                                   |

`subtle` is the default and applies as soon as `allday_badge` names a position. An outline is in
the pill's exact color. The words in it are in a shade of that color that stays easy to read on the
card, darker on a light theme and lighter on a dark one, in every shape but `filled`, whose words are
black or white.

### Which Color It Is Drawn In

The shape says how much weight the pill carries; `allday_badge_color` says whose color it
carries. Any of the four shapes can be had in any of these:

| Value       | Where the color comes from                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `accent`    | The default. Each calendar's own accent, so events stay told apart at a glance                    |
| `text`      | The color the row already uses — the time color on the time row, the **title** color on the title |
| A CSS color | One color for every event, whatever the calendar. `#ff6c92`, `tomato`, `var(--my-token)`          |

- With `accent`, a calendar's own accent, its `color` or its profile's, is followed, even when
  that is a theme variable. A custom color can be a theme variable too.
- `text` takes the color of whatever the pill wraps: [`time_color`](/reference/configuration#event-column)
  on the time row, the event title's color on the title. That makes it the quietest choice at
  either position: the pill reads as the text that was already there, in a capsule.

::: warning `color` And `event_color` Are Separate
On a calendar under a [profile](/features/people), `color` sets its events' **accent**: the
pill, the accent bar and the row tint. `event_color` sets their **title**. A calendar that sets
only `event_color` keeps its profile's color as its accent, so its pill can end up in a color that
relates to nothing else on the row. Set both to the same value when you are coloring calendars
apart, or use `allday_badge_color: text`, which takes no accent at all. On a card written before
profiles, the same pair in `entities` is `accent_color` for the accent and `color` for the title.
:::

::: tip Which Pair To Pick
`subtle` in `accent` is the default and suits most dashboards. Reach for `outline` when
[`event_background_opacity`](/reference/configuration#event-column) is high, since an outline
has no fill to blend into the tinted row behind it. `allday_badge_color: text` is the one to
pick when the pill should stay out of the way entirely, or when a calendar's accent does not
sit well under its title. `filled` is the loud one, for when a color should read as a solid
chip.
:::

### Which Events Get One

This follows a single rule at both positions: the event has to occupy the whole of the day it
is drawn on. A timed meeting running from Wednesday evening to Monday morning does not, and
keeps its usual times. But when
[`split_multiday_events`](/features/multi-day-events) is on, that meeting's middle days
_are_ whole days, and those rows get a pill while its first and last days keep their times.

### What The Two Positions Do Differently

- At `time`, the pill replaces the _All day_ words and anything after them stays as ordinary
  text, so a multi-day all-day event reads as the pill and then its end date, or, split, on a later day
  which of its days it is.
- At `title`, the time row stays exactly as it would be with no badge, so it still says how long
  a multi-day event runs.
- A title pill is always a single line. A title too long for the space ends in an ellipsis
  inside the pill; it does not wrap, and it does not follow
  [`title_max_lines`](/reference/configuration#event-column), which still applies to every
  other event.
- Both pills size themselves from the text they wrap: the time pill from `time_font_size`, the
  title pill from `event_font_size`, whatever unit you write it in.

### A Calendar's Label Inside The Pill

At `title`, a calendar's [`label`](/features/core-settings#choosing-how-a-label-is-read) moves
inside the pill, ahead of the title, so the pill carries the whole event:

```yaml
allday_badge: title
profiles:
  - calendars:
      - entity: calendar.trash_pickup
        label: mdi:trash-can
```

- An icon sits in a circle at the start of the pill, drawn in the pill's own two colors, so it
  reads as clearly as the title in every shape and color. `label_icon_color` does not apply
  there.
- A picture, a person's face included, is cropped to the same circle, at the pill's height
  rather than [`label_image_size`](/features/core-settings#sizing-a-picture-label).
- An emoji leads the title as its first character, and words are set a step bolder than the
  title, so _Leo:_ reads as a name rather than as the title's first word.
- A [label of several parts](/features/core-settings#combining-a-picture-an-icon-text) keeps the
  order it is written in, and a
  [merged row](/features/filtering#labeling-coloring-shared-events) draws every calendar's
  label. A private event's lock follows the label.

Every other row keeps its label before the title: timed events, and all-day events at `off` or
`time`. The pill is one line, so in a narrow column a long text label leaves the title less room,
and the title ends in "…" first.

::: tip Pair `title` With show_single_allday_time
Setting `show_single_allday_time: false` hides the time row of single-day all-day events, which
at `title` leaves the pilled title alone on its row. Multi-day all-day events keep their row,
so their end date still shows. At `time` the same option hides the pill too, along with the
row it sits on.
:::

### Hiding Calendar Labels

`show_labels` turns on or off what leads each event's title: its
[profile's avatar](/features/people#avatars-before-a-title) and its calendar's own label. It is on
in every layout, Month included, so a card shows the same avatars and labels it always has until
you switch it off. Set it to `false` on the card to hide them everywhere, or inside one layout's
block to hide them in that layout alone:

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Anna
    person: person.anna # her picture leads her events
    calendars:
      - calendar.anna
  - name: Family
    avatar: mdi:home
    calendars:
      - entity: calendar.family
        label: School # a text label after the avatar, on school events only
        allowlist: school
      - entity: calendar.family
        blocklist: school
month:
  show_labels: false
```

That card keeps Anna's picture, the house and the School label in List, Columns and Grid and
drops all three from Month. Grid's block is `time_grid:`, so `time_grid: { show_labels: false }` hides them there.

The switch also hides the list labels beside to-dos on calendar days, and their profiles'
avatars; a to-do's [assignees](/features/people#assigning-to-dos) keep their faces, unless it is
given only to its list's own profile, when it looks as one given to nobody. Screen readers
still identify the list for individual to-dos, and the switch does not change labels in the
sidebar or the To-dos view. The
Day Panel follows Month's setting even when it opens from another layout.

| Option        | Type    | Default | Description                                                                                          |
| ------------- | ------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `show_labels` | boolean | `true`  | Show profiles' avatars and calendar and to-do list labels on calendar days, in text, icon or picture |

- It hides the label wherever it is drawn: before a title, inside a
  [title pill](#a-calendars-label-inside-the-pill), on an all-day banner in Grid, and on a
  merged row, which loses every calendar's label.
- A calendar's name stays everywhere else it is shown: in the
  [Calendar Filter](/features/header-toolbar#showing-hiding-calendars), in search and in Event Details.
- A screen reader still hears [whose each event is](/features/people#telling-profiles-apart-without-avatars),
  in every layout, and the words of a label that is hidden.
- It does not change the headers of a [lane](/features/lanes), which are headings rather
  than labels.
- The calendar's own [`label`](/features/core-settings#choosing-how-a-label-is-read) settings
  are untouched, so turning `show_labels` back on restores each label as configured.

::: tip Visual Editor
**Calendar Labels** is the first chip in Visible Event Parts, on the Events page of each layout.
:::

**→ [Event Column](/reference/configuration#event-column)** — `show_labels` is listed there with the other options for what an event shows.

### Hiding The Time Row

An all-day event's time row is two different things depending on how long the event runs, so
it takes two options:

| Option                      | Type    | Default | Description                                                                                                                    |
| --------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `show_single_allday_time`   | boolean | `true`  | The time row on all-day events occupying one day, which reads just "All day"                                                   |
| `show_multiday_allday_time` | boolean | `true`  | The time row on all-day events spanning several days: "All day, until Monday, Jun 29", or "Day 2 of 3" on a day of a split one |

Turn only the first off to keep the end date on the events that have one, or both off for an
event reduced to a pill. A timed event spanning several days is touched by neither, on any of its
[days](/features/multi-day-events).

For a title pill with no supporting rows, keep the location and description options on for
timed events but turn them off for all-day events:

```yaml
allday_badge: title
show_single_allday_time: false
show_multiday_allday_time: false
show_location_allday: false
show_description_allday: false
```

`show_location_allday` and `show_description_allday` apply to every all-day event, multi-day
ones included.

## ⏱️ Time & Location Information

These options decide whether each event shows its time and location, and how they look:

```yaml
# Time display options
show_time: true # Show event start/end times
show_single_allday_time: false # Hide time for single-day all-day events
show_multiday_allday_time: false # ...and for multi-day ones, which show an end date
time_24h: false # Use 12-hour format (AM/PM)
time_two_digit_hours: false # Use 2 digits in hours
show_end_time: true # Show event end time
show_duration: false # Show how long each event lasts
time_font_size: '12px'
time_color: 'var(--secondary-text-color)'
time_icon_size: '14px'

# Location display options
show_location: true
show_location_allday: true # Show locations for all-day events too
remove_location_country: true # Remove country names from addresses
location_font_size: '12px'
location_color: 'var(--secondary-text-color)'
location_icon_size: '14px'
```

- An event that starts and ends in the same minute, such as a reminder, shows its time once:
  `9:41` rather than `9:41 - 9:41`, whatever `show_end_time` says. An event that runs into a
  later minute keeps its range.
- With a 12-hour clock, a language with a day period of its own writes it as your browser
  does, on whichever side of the time it goes: `11:00 ص` in Arabic, `9:05 em` in Swedish,
  `du. 9:05` in Hungarian, `午前11:00` in Japanese. A language that writes AM and PM keeps them,
  and so does grid view's hour axis in every language.
- `show_location_allday: false` hides locations on all-day events only. Timed events keep
  theirs as long as `show_location` is on.
- The font and icon sizes take the forms described under
  [Calendar Events Display](#calendar-events-display), and fall back to `12px` for the text and
  `14px` for the icons.

::: details Events With a Missing or Broken End

A timed event that arrives with no end, or with an end before its start, is shown at its start
time in every view. Home Assistant should always send a valid end, so this only happens with an
integration or calendar file that gets it wrong. An all-day event whose end is missing or not
after its start has no time to fall back on and is not shown.

:::

### Event Duration

`show_duration` adds how long each event lasts after its time, so a half-hour call reads
"16:00 - 16:30 (30 min)" and a long weekend away "(3 days)". It is off by default:

```yaml
show_duration: true
```

- **Shorter than a day, it is the time that passes**: "(45 min)", "(1 hr, 45 min)". A night
  when the clocks go forward reads an hour shorter than its clock times suggest, because it is.
- **From a full day, it is days and the clock time left over**: "(1 day, 8 hr)". Noon to noon
  the next day is "(1 day)", even across a change of clocks, and so is a timed event from
  midnight to midnight.
- **An all-day event counts its days**: "(1 day)", "(3 days)".
- **An event drawn on several days shows its whole length on each of them, marked as a
  total where the row shows part of it.** Split into a row per day, a night shift reads
  "20:30, ends tomorrow at 4:30 (8 hr)" on its first day, which shows the whole event, and
  "Until 4:30 (8 hr total)" on the next; the second day of a long weekend away reads "Day 2 of 3
  (3 days total)". Column view's days and grid view's later blocks read the same way. A row that shows
  the whole event has no "total".
- **An event that starts and ends in the same minute, such as a reminder, shows none.**
- **It follows the time wherever the time goes**: after the start alone with
  `show_end_time: false`, beside the title with
  [`time_position: title`](#time-beside-the-title), and hidden with the time under
  `show_time: false`.
- **In grid view the end time goes before the duration** when a block is too narrow for both:
  "13:15 (1 hr, 45 min)". The block where an overnight event starts carries the length after its
  end, "22:05 - 1:35 (+1) (3 hr, 30 min)", and the blocks after it "(3 hr, 30 min total)".
  [Banners](/features/grid-view) show it after their title, "Weekend away (3 days)", and leave it
  out first where the banner is too narrow.
- **The words are the browser's own for the card's language.** Swedish, Norwegian and Estonian
  count days in their word for a full 24 hours: "1 dygn, 8 tim", "1 døgn, 8 t", "1 ööpäev, 8 t".

Each layout can set it on its own:

```yaml
show_duration: true
time_grid:
  show_duration: false # the block's height already says it
```

### Time Beside the Title

`time_position: title` moves an event's time from its own row to the end of the title's line,
on every row that has a time or a countdown to show. A long title wraps across the whole row,
and the time ends its last line, or takes a line of its own where that line has no room left.
On a wide card that saves a row per event:

```yaml
time_position: title # below, the default, keeps the time under the title
```

- **The time comes without its clock**: the time or the all-day words, an
  [all-day badge on the time](#where-the-pill-goes), and the green "Now" of an event under way.
- **A [countdown](#countdown-display) follows the time after a dot**, "14:00 - 16:00 · in 4
  hours". With
  [`show_time: false`](#time-location-information) the countdown alone sits beside the title.
- **Everything else stays below the title**, in its order: the
  [progress bar](#progress-bar-display) on a row of its own, column view's weather row, the
  location and the description.
- **[`title_max_lines`](#limiting-lines-per-field) caps the title.** One that needs more lines
  ends in "…" on the last of them, with the time at the end of that line, so
  `title_max_lines: 1` keeps every title and its time on one even line.
- **[`scroll_long_titles`](#scrolling-long-titles) keeps the title on one line beside the time
  and scrolls it.**

Each layout can set it on its own, and so can the line limit:

```yaml
list:
  time_position: title # beside the title in the list layout
  title_max_lines: 2 # a longer title ends in "…" on its second line, the time after it
column:
  time_position: below # the columns stay as they are
```

[Month view](/features/month-view#the-day-list) always lists a day this way, whatever
`time_position` says.

::: warning One Line Needs a Wide Event Row
With `title_max_lines: 1` or `scroll_long_titles`, the time takes its width from the title's
line. Use them on list cards about 360px wide or day columns about 280px wide, or wider; event
weather, 12-hour or multi-day times, all-day badges, larger fonts and long text labels each need
more. On a narrower row the title can shrink to a few characters, so let it wrap there.
:::

::: details More About the Time Beside the Title

- In list view a [weather badge on the title](/features/weather#weather-display-positions)
  comes before the time, set off by the same dot: "14° · 14:00 - 16:00".
- Calendar labels come before the title. The time sits on the title's baseline, and the title's
  lines stop where the time ends, as far from the card's edge as every other time, so the two
  never overlap.
- With the operating system's reduce-motion setting on, a `scroll_long_titles` title beside the
  time ends in "…" rather than scrolling.
- A row with neither a time nor a countdown to show, such as an empty day or a running event
  with `show_time: false` and no countdown, keeps the layout it has below the title. In list
  view the progress bar of such a running event still moves to a row of its own, 80% of the
  event's width unless `progress_bar_width` says otherwise.
- Where the time is too wide to leave a capped title any room beside it, as a time with a
  countdown can be in a narrow column, a longer title ends in "…" across the whole row and the
  time takes a line of its own below it. A title within the limit there keeps every line.
- A time larger than the title, set with [`time_font_size`](#time-location-information), takes
  a line of its own at the end of every title: beside the title it would push the line's
  baseline down.
- A capped or one-line title that runs against the dashboard's direction, such as a Hebrew
  title on an English dashboard, keeps its beginning and ends in "…" at its own end, as it does
  below the time. The time stays at the dashboard's end of the row.
- An [all-day badge on the time](#where-the-pill-goes) with a countdown after it wraps as it
  does in column view, the countdown under the pill, and on a narrow row the pill is shortened
  with "…".
- On one line, a text label sits in the title's room, so a long one wraps beside the title and
  leaves less of it to read, in a narrow column only a letter. An icon, an emoji or a picture
  takes the least room. Beside a text label that wraps, the title sits on the label's first
  line, level with the time.
- In a column too narrow for a countdown word, that word breaks, as it does below the title.
- On one line, some times run to two or three lines even at the widths in the warning. Below
  them, with those extras, a time can take several more, and some titles keep less than a
  character.

:::

### Removing Country Names

`remove_location_country` strips country names from event locations, so a domestic address
reads as just its street and city. It is `false` by default and takes three forms:

```yaml
remove_location_country: true # built-in country detection
# remove_location_country: false # the default: keep every country
# remove_location_country: 'USA|United States|Canada' # only the countries named
```

The third form is a regular expression, matched against the end of the location whatever the
case. `|` separates the alternatives, so only the countries it names are removed and foreign
addresses keep theirs. A pattern that is not a valid regular expression leaves every location
unchanged. If you live in the USA but often have events abroad, you could use:

```yaml
remove_location_country: 'USA|United States|U.S.A.|U.S.'
```

This keeps "Paris, France" intact while domestic addresses shrink to just city and state.

### The Location Icon

Locations carry a map marker, and Microsoft Teams meetings carry the Teams icon instead, with
nothing to configure. The card recognizes the text Teams writes into an event's location,
including its translations such as `Microsoft Teams-Besprechung` or `Réunion Microsoft Teams`,
and a `teams.microsoft.com` join link stored there in place of a phrase. Teams is the only
service recognized this way.

The per-calendar `location_icon` sets the icon for one calendar's events, and takes precedence
over the detection:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        location_icon: mdi:office-building # every location on this calendar
  - calendars:
      - calendar.family # keeps the marker, and the Teams icon where it applies
```

- There is no card-wide version. To give part of one calendar its own icon, pair it with
  [`filter_field`](/features/filtering#giving-teams-meetings-their-own-icon).
- To turn the Teams icon off, name the marker: `location_icon: mdi:map-marker-outline` puts that
  calendar back on the plain marker for every event.
- `location_icon_size` sizes whichever icon ends up being drawn.
- The detection reads the location as the card draws it, not as your calendar sent it, so
  [rewriting a location](/features/filtering#replacing-a-location-that-is-a-meeting-url) can
  take the Teams icon away or give it to an event that never had it. `location_icon` settles it
  on any calendar where that matters.

## 📝 Event Description Display

`show_description` shows each event's description below its title, in list, column and grid
view. Month draws no description in its rows and leaves it to the event details; see
[Options That Do Nothing in Month View](/features/month-view#options-that-do-nothing-in-month-view).

```yaml
# Description display options
show_description: true
show_description_allday: true # Show descriptions for all-day events too
description_max_lines: 3 # Limit to 3 lines (0 = unlimited)
description_font_size: '12px'
description_color: 'var(--secondary-text-color)'
description_icon_size: '14px'
```

`show_description_allday: false` hides descriptions on all-day events only; it pairs with a
title pill as shown under [Hiding the Time Row](#hiding-the-time-row).
`description_font_size` and `description_icon_size` take the same sizes as the time and
location, and fall back to `12px` and `14px`.

Descriptions are automatically processed:

- **HTML tags** are stripped for clean, readable text — only real markup, so prose such as `temp < 5 and pressure > 3` is left as written
- **HTML entities** (e.g., `&amp;`, `&lt;`) are decoded to their proper characters
- **Line clamping** truncates long descriptions with `...` when `description_max_lines` is set

You can also control description visibility per calendar entity:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        show_description: true # Show descriptions for work events
  - calendars:
      - entity: calendar.personal
        show_description: false # No description in this calendar's rows
```

::: warning Changed in v6
A calendar's `show_description: false` and `show_location: false` keep those fields out of its
rows only. The event details still show them. To keep what a
calendar's events say off the card, use
[`private: true`](/features/core-settings#keeping-a-calendar-private). See
[Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).
:::

## 🎂 Birthday Ages & Anniversary Counts

Put **`YEAR=1976`** anywhere in an event's description and the card appends the age to its
title, recounted every year. It counts anniversaries the same way, and needs no option:

```text
Anna's Birthday  →  Anna's Birthday (50)
```

The marker goes in the birthday you already have, which normally repeats every year, and each
occurrence counts from its own year: the 2026 occurrence of a 1976 birthday is `(50)`, and the
2027 one is `(51)`, without anyone touching the card again. A wedding in 2005 shows `(21)` in 2026. The number stands on its own without saying what it counts, which is what lets one marker
serve both. A split occurrence that runs across New Year keeps the count of the year it starts
in on every day.

The [Birthdays & Holidays](/guide/birthdays-and-holidays) story builds a whole card around it, and the [Family Hub](/guide/family-calendar#a-birthday-that-counts-itself) shows it on a grid card, where the age rides along in an all-day banner that has room for nothing but the title.

### Writing the Marker

`YEAR=1976` and `YEAR:1996` both work, in any capitalization, anywhere in the description — on a line of its own, or at the end of a sentence you already wrote.

Two rules matter, and both exist to keep the card from finding a marker in a description that never meant to carry one:

- **No spaces around the `=` or the `:`.** `YEAR=1976` counts; `YEAR = 1976` does not. This is what separates a marker from ordinary writing — a sentence such as `Academic Year: 2025` puts a space after its colon, and without this rule the card would read that as a birth year and start numbering a school calendar.
- **The marker stands as its own word.** `Born YEAR=1996` counts; `BIRTHYEAR=1996` does not, and neither does a `?year=1976` sitting inside a link.

The year is always four digits, so `YEAR=197` and `YEAR=19766` are both ignored.

| You write             | The card shows |
| --------------------- | -------------- |
| `YEAR=1976`           | `(50)` in 2026 |
| `YEAR:1996`           | `(30)` in 2026 |
| `Born YEAR=1996`      | `(30)` in 2026 |
| `YEAR = 1976`         | nothing        |
| `Academic Year: 2025` | nothing        |
| `BIRTHYEAR=1996`      | nothing        |

::: tip Nothing Showing Up?
The card only ever counts **upward**. A year that matches the event's own year, or one still in the future, shows nothing at all rather than `(0)` or a negative number — so a `YEAR=2026` on an event in 2026 looks exactly like a marker that was not recognized. Check the year first, then the spacing around the separator.
:::

### What the Description Shows

The marker never appears on your card. With `show_description: true`, a description of `Born YEAR=1996 in Bristol` is drawn as **Born in Bristol**, and a description containing nothing but the marker leaves no description line at all.

Filtering still sees it: [`blocklist` and `allowlist`](/features/filtering#matching-the-location-or-description-instead) read the event exactly as your calendar delivered it, so a `filter_field: description` pattern can match the raw `YEAR=1976` and filter a birthday calendar on its markers.

The count sits at the end of the title, so on a narrow card it is the first thing to be cut when [`title_max_lines`](#limiting-lines-per-field) truncates a long one.

::: info Always On, and How to Turn It Off
`YEAR=` needs no option. To keep a year from being counted, write it differently: `Born in 1976`, or `YEAR - 1976`, are both invisible to the card.
:::

### Reading Birth Years From a Read-Only Calendar

For a read-only contact calendar where you cannot add `YEAR=` — such as a CalDAV birthday subscription from mailbox.org or Nextcloud — set `year_pattern` on that calendar entry to read the four-digit year from its own format, and `year_field` when the provider puts the year in the title instead of the description.

**Birth date in the description** (for example mailbox.org / Open-Xchange, which delivers `DESCRIPTION: * 21 Dec 1944`):

```yaml
profiles:
  - calendars:
      - entity: calendar.birthdays
        year_pattern: '^\*\s*\d{1,2}[\s.-]+\S+?[\s.-]+(\d{4})\b'
```

**Birth year in the title** (for example Nextcloud, which has no description and delivers `SUMMARY: 🎂 Anna (1996)` or `Anna (*1996)`):

```yaml
profiles:
  - calendars:
      - entity: calendar.contact_birthdays
        year_field: title
        year_pattern: '\(\*?(\d{4})\)\s*$'
        replace_pattern: '\s*\(\*?\d{4}\)\s*$' # Optional: remove the raw year once the age is appended
```

| Option         | Type   | Default       | Description                                                                                             |
| -------------- | ------ | ------------- | ------------------------------------------------------------------------------------------------------- |
| `year_field`   | string | `description` | Where `year_pattern` looks for the year: `description` or `title`. Ignored when `year_pattern` is unset |
| `year_pattern` | string | `-`           | Case-insensitive regular expression whose first capturing group `(...)` matches the four-digit year     |

::: tip Year Pattern in the Visual Editor
On a calendar's page, under Ages & Anniversaries, **Year Pattern** reads **Default (YEAR=…)** until you choose **Custom**. Custom shows the **Custom Year Pattern** field, and **Read Year From** appears below it, set to Description until you open it and pick Event title. Choosing Default again removes both options from the YAML. A calendar entry that already has `year_pattern` opens on Custom.
:::

- **Wrap the year in parentheses.** The card reads the first capturing group and requires the captured text to be exactly four digits — a group that captures `96` or `19966` is ignored (use boundaries such as `\b` or `\)` if you write `(\d{4})` so it does not match inside a longer number), and a pattern without a capturing group logs a warning and does nothing.
- **Read-only extraction.** Unlike `YEAR=`, text matched by `year_pattern` is never removed from the description, so `show_description: true` and the event popover keep the full birth date as the provider wrote it.
- **Runs before text replacement.** When `year_field: title` is paired with [`replace_pattern`](/features/filtering#text-replacement), the card reads the birth year from the original title first, strips the matched suffix, and appends the age (`🎂 Anna (1996)` → `🎂 Anna (30)`).
- **Falls back to `YEAR=`.** If an event on the same calendar does not match `year_pattern`, the card still checks its description for a `YEAR=` marker. When both are present on one event, `year_pattern` wins for the count and `YEAR=` is still stripped from the description.
- **Privacy holds.** A [`private: true`](/features/core-settings#keeping-a-calendar-private) calendar or a title replaced as a whole with `replace_with` never shows an age.

::: details Nextcloud Popover, Search & Edge Cases

- **Popover and search with `replace_pattern`.** The [event popover](/features/actions#event-details) and event actions apply `replace_pattern` without appending the age, so stripping `(1996)` from a Nextcloud title shows `🎂 Anna` in the popover (neither year nor age), and card search matches `30` rather than `1996`. Leave `replace_pattern` off if you prefer to keep the birth year visible in the popover and searchable (`🎂 Anna (1996) (30)` on the card).
- **Contacts without a birth year.** Events that do not match `year_pattern` simply render without an age. On a Nextcloud calendar, if a contact has no birth year and the contact's own name ends in a four-digit year in parentheses, an end-anchored pattern cannot tell it apart from a birth year.
- **HTML descriptions.** Tags are stripped and HTML entities (such as `&nbsp;`) are decoded before `year_pattern` runs on a description, even when `show_description` is `false`.
- **Same or future year.** A matched `year_pattern` whose year is the event's own year or later suppresses the age (showing nothing rather than `(0)` or a negative number) and does not fall back to `YEAR=`.
- **Invalid patterns.** A syntax error or missing capturing group logs a single warning in the browser console and skips `year_pattern` extraction; any `YEAR=` markers or `replace_pattern` rules on the same calendar still run as usual.

:::

## ✂️ Limiting Lines Per Field

Long titles, times, locations and descriptions can each be capped to a fixed number of lines, after which the text is truncated with `...`. Each field has its own option, and `0`, the default, means unlimited (no clamp):

```yaml
title_max_lines: 1 # Keep every event title to a single line
time_max_lines: 1 # Keep the time on one line
location_max_lines: 2 # Allow locations up to two lines
description_max_lines: 3 # Allow descriptions up to three lines
```

- Each option is a line count, not a toggle: `1` shows one line then an ellipsis, `2` shows two
  lines, and so on.
- A calendar label stays inline before the title and shares its line limit, merged-calendar
  labels included.
- With the [time beside the title](#time-beside-the-title), a shortened title's last line ends
  in "…" with the time after it, so `title_max_lines: 1` keeps a title and its time on one
  line.
- All four work in list and column view. Grid follows the title, location and description
  limits too, but fits its time row to each block itself, as
  [What a Block Shows](/features/grid-view#what-a-block-shows) describes, so `time_max_lines`
  does nothing there.
- Month ignores all four: its lines and a narrow month's day list keep each field to one line,
  and the panel **+N more** opens shows it in full. See
  [Options That Do Nothing in Month View](/features/month-view#options-that-do-nothing-in-month-view).

Each option can be overridden inside a `list:` or `column:` block to clamp differently per view, and the title, location and description limits inside a `time_grid:` block too:

```yaml
title_max_lines: 0 # Unlimited in list view
column:
  title_max_lines: 1 # But single-line in the denser column view
```

::: details More About Line Limits

- A clamped title that runs against the dashboard's direction, such as an English title on a
  Hebrew dashboard, keeps its beginning and ends in "…" at its own end, with its label leading
  it: "Anna: Quarterly planning…" on a right-to-left dashboard. A title that is not clamped
  stays as it is.
- Marks that Thai, Vietnamese, Arabic and other scripts stack above or below a line are drawn
  whole: "สิ้นสุดพรุ่งนี้" keeps its tone marks, and "Ể" its hook. So is a mark or letter that
  leans past the first or last letter of a field, such as a tone mark past a time's last letter
  or the hook of a "j" at the edge of a word in grid view. There are three exceptions. In
  browsers older than Chrome 125 or Safari 17, or where a font size option names a CSS variable,
  a mark leaning far past a cut field, such as a title cut beside its time, can be clipped. A
  mark below the last line of a field with a limit can meet the cut, even where the text fits.
  And in grid view the top edge of a block can trim the tip of the highest marks on its first
  line.
- Where a title's last line would end in a hyphen and then "…", as "appoint-…", the title is
  laid out without automatic hyphens and ends "appoint…" or on the word before. Every other
  title keeps its hyphens.
- In grid view a title also stops at the last line its block shows whole, ending in "…" when
  more follows. A block too short for a complete first label and title line uses the
  [short timed title fallback](/features/grid-view#short-timed-titles) instead: one line that
  keeps every label. A later line that does not fit never triggers it.

:::

## ↔️ Scrolling Long Titles

A long event title normally wraps onto a second line and makes the row taller. Turn on `scroll_long_titles` and a title too wide for the space is kept to one line and scrolls sideways instead, so the whole of it can still be read on a narrow card. It is off by default:

```yaml
scroll_long_titles: true
```

- Only titles that genuinely overflow move; one that already fits stays still. Empty-day
  messages and grid's all-day banners stay static.
- The title is always one line while scrolling is on, so it replaces
  [`title_max_lines`](#limiting-lines-per-field). Reach for `title_max_lines` instead when you
  would rather a long title wrap to a fixed number of lines and truncate.
- Calendar labels stay put beside the scrolling title.
- A title moves in its reading direction: a left-to-right title moves left, and a right-to-left
  one moves right, to reveal its ending. One that runs against the dashboard's direction, such
  as a Hebrew title on an English dashboard, starts from its own beginning and, with reduce
  motion on, ends in "…" at its own end.
- With the operating system's **reduce motion** setting on, nothing moves and the title is a
  static, truncated line.
- With [`time_position: title`](#time-beside-the-title), a title beside the time stays on one
  line and scrolls this way too; with `scroll_long_titles` off, it wraps.

It is set for the whole card rather than per calendar, but it can be set per view. Titles wrap
the most in the narrow columns of the [grid layout](/features/grid-view), so a common setup is to
scroll only there and leave the wider list wrapping:

```yaml
scroll_long_titles: false # Wrap in the roomy list view
time_grid:
  scroll_long_titles: true # Scroll in the narrow grid columns
```

::: details More About Scrolling

- A short label keeps its single-line width while the labels leave room for useful title text;
  longer or merged labels wrap when they need the space. In a narrow grid block whose text
  labels leave no useful room beside them, the title takes a line of its own below the labels
  and scrolls there, and a label word too wide for its line ends in "…". A label
  and the title beside it share one vertical center, whether the label is text, an emoji, an
  icon, a picture, or several of those merged together.
- Visible titles on a card scroll as a group: they start each pass together, and each then
  waits at its beginning until the longest visible title has finished, so one very long title
  sets how often the shorter ones repeat.
- A browser without the animation support this needs scrolls each title on its own, with no
  shared start.
- Turning `scroll_long_titles` off, or turning reduce motion on, stops the movement at once.
  When the whole card is scrolled off screen its titles pause in place, and they resume when it
  comes back.
- A grid block too short for its normal title uses the
  [short timed title fallback](/features/grid-view#short-timed-titles): one line, smaller if it
  has to be, that scrolls like any other title and keeps every label still beside it. A block
  too short even for that line shows no text.

:::

## ⏳ Countdown Display

`show_countdown` shows how long remains until each upcoming event starts, such as "in 20
minutes" or "tomorrow", in list, column and grid view. An event that has ended
[counts up](#counting-up-from-past-events) instead, such as "13 days ago". Month draws no
countdown; see
[Options That Do Nothing in Month View](/features/month-view#options-that-do-nothing-in-month-view).

```yaml
# Enable countdown display for events
show_countdown: true
```

It follows the same local calendar dates as the day headers:

| When the Event Starts | Countdown                                                     |
| --------------------- | ------------------------------------------------------------- |
| Later today           | A clock countdown, such as "in 20 minutes" or "in 5 hours"    |
| Tomorrow, at any time | "tomorrow"                                                    |
| On a later date       | Date-based relative text, such as "in 3 days" or "in a month" |

- On September 8, a timed event on September 11 at 08:00 reads **in 3 days**, and one on
  September 12 at 12:00 reads **in 4 days**, all day long. Both decrease when the local date
  changes; neither the current time nor the event's start time affects them.
- **Tomorrow names a date, not a duration.** At 23:50, an event starting at 00:10 reads
  "tomorrow"; at midnight it changes to "in 10 minutes." The event's start time still says
  when, so with event times hidden, "tomorrow" alone does not say how soon after midnight.
- Today's timed events always count in clock units, never in days, however long the wait.
- Distant dates read naturally: "in a month" for an event 30 days away, "in a year" for one 365
  days away. [`countdown_exact_days`](#counting-in-days) counts them in days instead.
- The wording follows the card's language, and the date comparison stays correct across
  daylight-saving changes.
- A countdown disappears once its event has started, so today's all-day events have none.
  Once the event has ended it [counts up](#counting-up-from-past-events). While it runs,
  [`show_time_left`](#time-left-on-a-running-event) can say how long it has left.

In list view it ends the time row, or takes a line of its own where the time leaves it no room
(with [lanes](/features/lanes#lines-between-lanes) on, it follows the time after a dot as in
column view).
In grid view it trails the time on a timed block tall enough to show one, and all-day banners
carry none. Column view places it as described under
[Progress Bar & Countdown](/features/column-view#progress-bar-countdown).

All-day events are included by default and follow the same date-based rule. If you only want countdowns on events with an actual start time, turn them off separately:

```yaml
show_countdown: true
show_countdown_allday: false # Timed events only
```

An event over several days counts to its start. Where List shows it
[on each of its days](/features/multi-day-events), the first row alone counts down, and the later
ones say which day they are. In Columns each day counts to itself: a holiday starting tomorrow
reads "tomorrow", "in 2 days", "in 3 days" across its columns, whether or not it has a start time.
A row already under way has no countdown. With the [progress bar](#progress-bar-display) on, no
day of an event that has started counts down to itself.

::: details Long Countdowns on a Narrow Card

In list view, a phrase wider than the whole row, as a long Finnish one can be on a narrow card,
wraps between its words rather than run past the card's edge.

:::

### Counting Up From Past Events

With `show_countdown` on, an event that has ended shows how long ago it was, such as "13 days
ago": the countdown read backward. It suits a calendar kept as a log, such as when the lawn was
last mowed or the water filter changed:

```yaml
show_countdown: true
show_past_events: true # Keep finished events on the card
```

| When the Event Ended   | Count-Up                                                         |
| ---------------------- | ---------------------------------------------------------------- |
| Earlier today          | A clock count-up, such as "40 minutes ago" or "5 hours ago"      |
| Yesterday, at any time | "yesterday"                                                      |
| On an earlier date     | Date-based relative text, such as "13 days ago" or "a month ago" |

- It counts from the event's end, between calendar dates as the countdown does: a trip that
  ended on Sunday reads "yesterday" all Monday. An event ending at midnight belongs to the day
  before, so at 0:05 it reads "yesterday" rather than "5 minutes ago".
- It shows where the card keeps finished events: in grid view by default, and in list and
  column view with `show_past_events: true`. Month keeps them but draws no count-up.
- The countdown's other options apply to it too. `show_countdown_allday: false` leaves out
  finished all-day events, [`countdown_max_days`](#countdown-range) keeps it to events that
  ended within that many days, [`countdown_exact_days`](#counting-in-days) reads "1 day ago"
  for yesterday, and [`once_per_day`](#repeated-countdowns) leaves out one that repeats the one
  above it.
- An event under way has neither a countdown nor a count-up; its place is
  [time left's](#time-left-on-a-running-event). A count-up dims with its event
  ([`past_event_opacity`](#past-events-display)).
- With the [progress bar](#progress-bar-display) on, an event a day or longer keeps its
  [day counter](/features/multi-day-events#day-counter) after it ends, such as "Day 1 of 3",
  rather than counting up.
- For a log with the newest entry first, see [Event Order](/features/list-view#event-order),
  and the [House Log](/guide/house-log) story for a complete card.
- In the visual editor it comes with the **Countdown** part on the **Event Appearance** page.

### Countdown Range

`countdown_max_days` shows a countdown only for events starting within that many days, so a
countdown appears as an event draws near rather than months ahead. `0` keeps countdowns to
today's events, `7` to the week ahead. A [count-up](#counting-up-from-past-events) follows the
same limit backward, so `7` also keeps one on events that ended in the past week:

```yaml
show_countdown: true
countdown_max_days: 7
```

| Option               | Type   | Default | Description                                                                                                                                                    |
| -------------------- | ------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `countdown_max_days` | number | -       | Show a countdown only for events starting within this many calendar days, and a count-up only for events that ended within as many; unset, every event has one |

- Days are counted between calendar dates, as the countdown counts them. With `7`, an event
  reading "in 7 days" keeps its countdown and one a day later has none until the next midnight.
  An event reading "7 days ago" keeps its count-up until that midnight.
- Left unset, every upcoming event counts down, and every finished one up.
- Each view can set its own, in `list:`, `column:` or `time_grid:`. A view's limit replaces the
  card's, and a view left blank uses the card's:

```yaml
show_countdown: true
countdown_max_days: 7 # A week ahead in list and grid view
column:
  countdown_max_days: 0 # Today's events only in column view
```

::: details No Limit in One View

A blank `countdown_max_days` in a view uses the card's limit. To lift the limit in one view
alone, give that view a number larger than any wait it will show, such as `3650`. Its
`days_to_show` is not enough on its own: a card that starts later than today, or is paged
ahead, shows dates further off than that.

:::

### Repeated Countdowns

`show_countdown: once_per_day` counts down once for a day of events that all read the same, as
on a day two bins go out together: the first event keeps its countdown, and one that reads the
same as the countdown above it is left out. A day of finished events
[counts up](#counting-up-from-past-events) once in the same way.

```yaml
show_countdown: once_per_day
```

| Value          | Countdowns                                                                        |
| -------------- | --------------------------------------------------------------------------------- |
| `false`        | None                                                                              |
| `true`         | On every event still to come or ended                                             |
| `once_per_day` | On every event still to come or ended, leaving out one that repeats the one above |

- Countdowns later today always show, since two that read "in 5 hours" can name different
  times, and so do count-ups earlier today.
- Under [`event_order: latest_first`](/features/list-view#event-order) the first drawn is
  the latest event, which keeps its count-up.
- A countdown that differs still shows, and an event without one, such as an all-day event with
  `show_countdown_allday: false` or one showing the
  [day counter](/features/multi-day-events#day-counter) in its place, is passed over.
- It applies in list and column view. In grid view every timed block keeps its countdown, as
  with `true`.
- In the visual editor it is **Leave Out Repeated Countdowns**, under Countdown & Progress.

### Counting in Days

`countdown_exact_days` counts every date after today in days, so an event 30 days away reads
"in 30 days" rather than "in a month", one 400 days away "in 400 days" rather than "in a year",
and one tomorrow "in 1 day". A [count-up](#counting-up-from-past-events) counts the same way,
"40 days ago" and "1 day ago" for yesterday. It suits a card where the number itself matters,
such as the days left until a trip:

```yaml
show_countdown: true
countdown_exact_days: true
```

| Option                 | Type    | Default | Description                                                                                                                       |
| ---------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `countdown_exact_days` | boolean | `false` | Count every date other than today in days, "in 1 day" for tomorrow and "1 day ago" for yesterday, rather than in months and years |

- Later today reads as it does without it, such as "in 20 minutes" or "in 5 hours".
- Tomorrow counts by its date, as "tomorrow" does: an event at 00:10 reads "in 1 day" all
  evening, and "in 10 minutes" from midnight.
- Each view can set its own, in `list:`, `column:` or `time_grid:`.

::: details Wording in Other Languages

The days are worded by the browser's own date formatting, as the default "tomorrow" is. In
some languages that reads a little differently from the default countdown for the same wait:
Spanish "dentro de 3 días" rather than "en 3 días", Norwegian "om 3 døgn" rather than "om 3
dager". Where the browser has no wording for the card's language, the days read in English, as
"tomorrow" does there: Chromium has none for Icelandic.

In Croatian, Lithuanian and Chinese the default countdown is worded by the browser too, and so is
every count of 2 or more in Icelandic, Latvian, Romanian and Serbian, so there both read alike.

:::

### Time Left on a Running Event

`show_time_left` shows how long an event that has started has left, such as "47 min left", in
the place a countdown takes, which an event under way never uses. With countdowns on as well, an
event reads "in 2 hours" before it starts, "47 min left" while it runs and, where past events
are shown, "5 minutes ago" once it has ended:

```yaml
show_time_left: true
show_progress_bar: true # Optional: the bar follows the time left
```

| Option           | Type    | Default | Description                                                                                     |
| ---------------- | ------- | ------- | ----------------------------------------------------------------------------------------------- |
| `show_time_left` | boolean | `false` | Show how long an event under way has left, such as "47 min left", in list, column and grid view |

- It counts to the end of the whole event. At 23:00, a late shift until 2:00 reads "3 hr left" on
  the row for its first day, though that row ends at midnight.
- Under a day it counts the minutes still to pass, rounded up, so the last minute reads "1 min
  left". A day or longer reads in days and hours, such as "2 days, 3 hr left".
- In list view it ends the time row, and the progress bar follows it on the same line; on a
  narrow card the two move to a line of their own together. In column and grid view, and with
  [the time beside the title](#time-beside-the-title), it follows the time after a dot, and the
  bar keeps its own row.
- With the progress bar on, an event a day or longer names its
  [day](/features/multi-day-events#day-counter) in that place instead, as it does in place of
  the bar.
- It needs no countdown, and [`once_per_day`](#repeated-countdowns) never leaves it out.
- It changes every minute on its own. Grid shows it on the block under way, the one the now line
  runs through, so an overnight event shows it on its second block after midnight; month view
  draws none.
- The duration is in your browser's words, as for [Event Duration](#event-duration), inside a
  short phrase in the card's language: "noch 47 Min." in German, "47 min kvar" in Swedish.
- Each view can set its own, in `list:`, `column:` or `time_grid:`. In the visual editor it is
  the **Time Left** part on the **Event Appearance** page.

::: details Across a Clock Change

Under a day, time left counts the time that will pass. On the night the clocks go forward it is
an hour less than the clock readings suggest, and on the night they go back an hour more, though
it never reads more than "1 day left" there: it keeps that until less than 24 hours remain. From
a full day on it counts on the clock, as [Event Duration](#event-duration) does, so an event
ending at noon two days from now reads "2 days left" at noon today either way.

:::

### Countdowns for One Calendar

A calendar can set its own countdown options, so a calendar of bin days counts down while the
rest of the card does not, or a calendar of birthdays leaves countdowns out on a card that shows
them. Each option set on a calendar replaces the card's, and its view block's, for that
calendar's events:

```yaml
show_countdown: false # No countdowns on the card...
profiles:
  - calendars:
      - entity: calendar.bins
        show_countdown: once_per_day # ...except to bin days, once a day
        countdown_max_days: 7
  - calendars:
      - calendar.anna
```

| Option                  | Type              | Default    | Description                                                                            |
| ----------------------- | ----------------- | ---------- | -------------------------------------------------------------------------------------- |
| `show_countdown`        | boolean or string | the card's | This calendar's countdowns: `true`, `false` or `once_per_day`                          |
| `countdown_max_days`    | number            | the card's | This calendar's [countdown range](#countdown-range), in calendar days                  |
| `show_countdown_allday` | boolean           | the card's | Whether this calendar's all-day events count down too                                  |
| `countdown_exact_days`  | boolean           | the card's | Whether this calendar's countdowns [count in days only](#counting-in-days)             |
| `show_time_left`        | boolean           | the card's | Whether this calendar's running events show [time left](#time-left-on-a-running-event) |

- A calendar's own value wins over its view block's, which wins over the card's. With
  `column: { show_countdown: false }`, a calendar set to `true` still counts down in column view.
- A calendar's `countdown_max_days` replaces the card's, in either direction. To count down to
  everything on a card limited to a week, give the calendar a number larger than any wait it
  will show, such as `3650`.
- `once_per_day` on a calendar leaves out its own countdowns that repeat the one above them,
  whichever calendar that one belongs to. A calendar set to `true` keeps every one of its own.
- A calendar [listed twice](/features/filtering#separating-all-day-from-timed-events) can count down on one entry
  and not the other, such as on its timed events and not its all-day ones.
- Month view draws no countdown and no time left, whatever a calendar says.
- In the visual editor they are under **Visible Event Parts** on the calendar's page:
  **Event Countdowns**, then what a countdown does while the calendar shows them, then
  **Time Left**.

## 🕒 Past Events Display

`show_past_events` keeps events that have already ended on the card, dimmed so what is still
ahead stands out. List and column view hide them by default; grid and month view show them. The Family
Hub's [Columns picture](/guide/family-calendar#see-it) shows a morning's finished events
dimmed this way.

```yaml
show_past_events: true # Show events that have already ended
```

When enabled, finished event contents use 60% opacity in every view. Set
`past_event_opacity` to any number from **0 to 100**, including fractions, to change that
strength. `100` removes the built-in dimming; `1` means 1%, not full strength.

```yaml
show_past_events: true
past_event_opacity: 75.5
time_grid:
  past_event_opacity: 100 # Keep finished events at full strength in Grid
```

- The top-level value is shared, and `list:`, `column:` and `time_grid:` can each override it;
  there is no different grid default. Clearing the option, with a blank or `null`, returns a
  view to the shared value, or the top level to 60.
- Only the contents dim: titles, labels, pictures, icons and the detail rows still shown.
  Backgrounds and accent bars stay as they are, and colors do not change underneath. To restyle
  the dimming, see [Past Event Opacity](/features/theming#past-event-opacity).
- In a month's days a time in its default color is already a step back, so it dims less than its
  title: by the value divided by 0.7, so `60` draws it at 86%, `30` at 43%, and `70` or more
  leaves it whole. On a day the weekend or today shading tints, it is divided by 0.68, so `60`
  draws it at 88% and it stays readable on the tint. A `time_color` you set dims with the title.
- An event becomes past after its displayed end, not when it starts. Today's all-day events
  stay at full strength until the next local midnight.
- In list and column view an empty-day notice dims too, once its whole local date has ended:
  today's stays at full strength from midnight to midnight, and future days never dim. That
  holds with `show_past_events: false` as well, because a past day whose events were hidden can
  still show a notice.

::: warning Transparent Is Not Hidden
`past_event_opacity: 0` makes contents transparent but keeps event boxes, counts, actions,
and configured accessible names. To remove finished events, use `show_past_events: false`
in the relevant view instead. Dimming does not restore filtered events, countdowns, or
progress bars.
:::

In the [editor](/features/editor), find **Past Event Opacity** under **Which Events → Past
Events**, in every layout.

::: details More About Past Events

- Invalid values are ignored rather than clamped or treated as zero.
- Finished events keep the `.past-event` class, so theme or card-mod styles that target it keep
  working alongside `past_event_opacity`.
- Split rows dim by their own end, and grid's all-day banners by the original event's end; a
  banner dims its title, continuation marks included. Grid's
  [now line](/features/grid-view#the-now-line) is independent of dimming.
- Grid shows an empty day as an empty column rather than a notice, so it has nothing to dim.

:::

**→ [Event Column in the configuration reference](/reference/configuration#event-column)**

## 🟢 The Now Indicator

In list and column view, an event that is happening right now has its clock filled in and "Now ·"
in front of its time, and its time line turns green. It is on by default, needs no
configuration, and takes nothing away: the event keeps its color and its accent bar, and its
title, location and description keep theirs.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_today_indicator.png" alt="A list card with an event under way: its clock filled in, Now and a dot before its time, the time in green and a progress bar beside it, between an all-day event and two events still to come" width="600"><br>

```yaml
show_now_indicator: false # Turn it off
now_color: '#ef4444' # Mark it in red instead
```

- Only timed events shorter than a [full day](/features/multi-day-events#day-counter) are
  marked, so a night shift is and a three-day trip is not: on a long event "Now" would be true,
  in green, on every one of its days. With the [progress bar](#progress-bar-display) on, a long
  event says which of its days it is on instead. Split across days, as column view does by
  default, a shorter event is marked on whichever of its rows is under way.
- The mark lives on the time line, so nothing is marked while that line is hidden: with
  `show_time: false`, card-wide or on that calendar, a running event looks like any other. With
  [`time_position: title`](#time-beside-the-title) the time has no clock, so "Now ·" and the
  green alone mark the event.
- The word comes from your browser in the card's language, "Jetzt" in German or "Maintenant" in
  French, so it needs no translation.
- `now_color`, emerald by default, is mixed toward your theme's text color so it stays readable
  as text: a darker green on a light theme, a lighter one on a dark theme.
- The mark appears and disappears the moment an event starts or ends, without waiting for Home
  Assistant to send anything. With `show_past_events` off, a finished event leaves the card on
  time the same way.
- In [month view](/features/month-view), a day's list marks an event under way as a list row
  does, and a line in the weeks writes its time in `now_color`.
- Grid view draws no mark: its [now line](/features/grid-view#the-now-line) already runs through
  the block that is under way, in the same mixed `now_color`; set `now_color` in the `time_grid`
  block to give grid view a color of its own.

`show_now_indicator` can differ per view, like any other
[per-view option](/features/layouts#per-view-options). To keep the mark in list view and
drop it from columns:

```yaml
column:
  show_now_indicator: false
```

::: details When "Now" Shows in English

The word comes from your browser. Chromium, as tested, carries no Icelandic or Norwegian
Nynorsk. With Home Assistant in a language Chromium does carry, a Nynorsk card asks for Bokmål
instead and shows "Nå", and an Icelandic card shows "Now", in English whatever language the
browser itself is in. Home Assistant set to Icelandic or Nynorsk brings its own data for that
language, and the card loads its own language alongside it, so every card keeps its words. The
countdown's "tomorrow" and hours, and the month and "Today" in the toolbar, come from the
browser the same way. [Language](#language) has the whole rule.

:::

`show_now_indicator` and `now_color` are listed under
[Event Column in the configuration reference](/reference/configuration#event-column).

## ⏭️ Now & Next

Now & Next answers above the days what is on now and what comes next, large enough to read from
across the room. It is off by default, and turned on for the whole card with `now_next`:

```yaml
now_next: true
```

It stands on a tile between the header and the days, in Agenda and in Grid, wherever the days shown
include today. Page to next week and it is gone; come back and it is there again. Month doesn't draw
it. Now and Next share one line where the card is wide enough to say both without cutting anything.

**Now** is there only while something is on, and says until when: "Client call · until 11:00", with the
avatar of whoever it belongs to. Two events at once are both named, side by side where the card is
wide enough, else one under the other. With more, "+2 now" opens today in the
[Day Panel](/features/month-view#the-day-panel). A narrow card with a low height of its own names
one and counts the others, so its days keep some room.

**Next** is the next event to begin, "10:30 · Project review". Once today has none left, it is the
first one of the days after, with its day: "Tomorrow · 16:00 · Piano". While nothing is on, it stands
alone, and names a calendar that didn't load after it, as "Ben unavailable".

A press on either event does what a press on it below does. Hidden calendars, private titles and
events you filter out are treated as in the days below.

- **All-day events are never Now,** and neither is any event of a full day or longer. During a trip
  only what comes next is said. A long event that has a starting time can be Next.
- **The size** is 1.5 times `event_font_size` where the card has room for it, and less on a phone,
  though always a little larger than the events. `now_next_font_size` sets another. A long title is
  cut, a time never is: under large text on a narrow card it moves below the title. A tile without
  room for "Next" and its event side by side puts the word above it.
- **In a [summary](/features/summary-view)** the lines have already said what is on, so today's row
  keeps its place for what comes next.
- **Now and Next each have one color.** Everything about Now, the word, its events and their times, is
  in the green of a running event, which is [`now_color`](#the-now-indicator), and everything about
  Next in the card's `event_color`. The title color of a single calendar and `time_color` don't show
  here, so that the two stay apart; the avatar says whose it is. With `event_color: accent`, Next is
  in your theme's text color.

| Option               | Type    | Default                 | Description                                                                 |
| -------------------- | ------- | ----------------------- | --------------------------------------------------------------------------- |
| `now_next`           | boolean | `false`                 | Say above the days what is on now and what comes next, wherever today shows |
| `now_next_font_size` | string  | 1.5 × `event_font_size` | The size of both lines where the card has room for it                       |

In the visual editor, both are on **Card & Header**, under **Now & Next**. They are listed under
[Header in the configuration reference](/reference/configuration#header).

## 🎨 Event Text in Calendar Colors

Write `accent` into any of the card's event-text color options and that text is drawn in
**each event's own calendar color** rather than in one color for the whole card.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_agenda.png" alt="A three-day family agenda whose timed events have titles in their calendars' colors, pink, green, gray and gold, each a readable shade of the accent bar beside it, and whose all-day titles sit in filled pills of those colors" width="600"><br>

The [Hallway Agenda](/guide/one-calendar-many-purposes) sets `event_color: accent`, so each timed
event's title takes its calendar's color; its all-day titles sit in filled pills of that color,
drawn in a contrasting one. Here only the time follows the calendar; the title keeps
`event_color`:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - entity: calendar.work
        color: '#E8A33D'
  - calendars:
      - entity: calendar.personal
        color: '#7B1FA2'
time_color: accent
```

`accent` is a value each of five options accepts on its own, so setting it on one tints one
thing and leaves the rest alone. The five are everything inside the event box:
`event_color` (the title), `time_color`, `location_color`, `description_color`, and
`progress_bar_color` (the bar and its track).

- The text is not the raw accent but a readable mix of it: the four text options take the
  accent mixed toward `--primary-text-color`, which darkens a pale accent on a light theme and
  lightens a dark one on a dark theme, and the hue you chose survives either way. The progress
  bar takes the accent at full strength.
- Grid view starts all five at `accent`; list and column view accept it when you set it. See
  [Grid Options That Start From a Different Default](/features/grid-view#options-that-start-from-a-different-default).
- The event weather badge follows the title: left unset, it takes the accent wherever
  `event_color` is `accent`. See [`weather → event → color`](/features/weather#weather-configuration-options).
- Three things never follow a calendar. An **empty day's** _No events_ notice keeps
  `empty_day_color`, the grid's **`+N` overflow block** stays in the theme's secondary text
  color, and the badge in the **day header** belongs to the day, not to any calendar on it.

::: tip Visual Editor
**Event Appearance → Accent** opens with **Use Calendar Colors For Event Text**, which sets all five at
once. Switching it off returns all five to their standard colors rather than to anything set
before.
:::

::: details More About Calendar-Colored Text

- The editor's switch is not stored on its own: it is on exactly when all five options are
  `accent`, so it stays true to the configuration when you edit one of them by hand or in YAML.
- Nothing else about the text changes. The secondary rows are not dimmed further, and the title
  keeps its weight, `font-weight: 500` against normal. Finished events still use the shared
  [past-content opacity](#past-events-display), applied after their colors resolve.
- Give `weather → event → color` a color of its own and that color wins; write `accent` into it and
  the weather badge follows the calendar in any view, whatever the title does.
- The mix lifts contrast more in light themes than in dark ones.

:::

**→ [Event Column](/reference/configuration#event-column)** — every option named above.

## 🌈 Weekend Day Styling

Weekend days can have their own date colors, so the weekend stands out at a glance. Which days
those are follows the [country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only),
or its language when no country is set: Saturday and Sunday in most countries, Friday and
Saturday in others.

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.personal
  - calendars:
      - calendar.work
weekend_weekday_color: '#E67C73'
weekend_day_color: '#E67C73'
weekend_month_color: '#E67C73'
```

| Option                  | Type   | Default                  | Description                                            |
| ----------------------- | ------ | ------------------------ | ------------------------------------------------------ |
| `weekend_weekday_color` | string | inherits `weekday_color` | Text color of the weekday name, such as "Sat" or "Sun" |
| `weekend_day_color`     | string | inherits `day_color`     | Text color of the day number                           |
| `weekend_month_color`   | string | inherits `month_color`   | Text color of the month name                           |

- They color the date in every layout: the date column in list view, the day header in
  column and grid view, and the weekday names and dates in month view.
- Left unset, each takes the ordinary color it is named after, so you can set only the ones you
  want.
- They apply to the whole card. Written inside a `list:`, `column:` or `time_grid:` block they
  are ignored, so set them at the top level.
- When today falls on a weekend, the `today_*` colors win where they are set; see
  [Date Column Customization](/features/layout-appearance#date-column-customization).
- To tint the whole weekend column in grid view, see
  [Shading the Weekend](/features/grid-view#shading-the-weekend).

## 🌐 Language

`language` sets the language the card writes in. Unset, or set to one the card does not speak,
the card follows your Home Assistant profile, and falls back to English where it does not speak
that either.

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
language: de
```

| Option     | Type   | Default                   | Description                                             |
| ---------- | ------ | ------------------------- | ------------------------------------------------------- |
| `language` | string | Home Assistant's, or `en` | A language code, such as `de`, `nb`, `zh-cn` or `en-gb` |

- In the editor, **Language** is under **Whole Card → Events, Weather & Language → Format &
  Language**. It is one dropdown: **Follow Home Assistant**, then each language the card speaks,
  by its own name and code.
- Home Assistant set to Chinese, which it names `zh-Hans` and `zh-Hant`, shows the card in
  Simplified (`zh-cn`) or Traditional (`zh-tw`) Chinese. `language` takes either form.
- The card's own translations write the weekday and month names in each day's date, the weekday
  names over a month's columns, and words such as "No events".
- Your browser writes the rest in the card's language, so it needs no translation: "Now",
  "Today" and the month in the toolbar, countdowns such as "tomorrow" and "in 3 hours", event
  durations, a month's first day, and the date a multi-day event ends on, as in "until Friday,
  19 Jun".
- Where your browser has no data for that language, Nynorsk reads in Bokmål and any other
  language in English, as the card's own words do. Chromium 151 has no date or relative-time
  data for Basque, Icelandic, or Nynorsk. The date a multi-day event ends on and a month's first
  day are written from the card's own month names instead, so they stay in the card's language.
- The event popover follows your Home Assistant profile's language instead, since its words are
  Home Assistant's own; see [Words & Language](/features/actions#words-language). So do the
  other words the card borrows from Home Assistant, whatever `language` says: the names of
  buttons such as Search, Close, Previous, Next and Refresh, and "Today" in search results.

::: details When Home Assistant Itself Is in Icelandic or Nynorsk

Where the browser has no data for the language Home Assistant starts in, Home Assistant replaces
the browser's date formatting with its own, holding that language alone, and every card on the
dashboard writes through it. The card loads its own language into it from Home Assistant, the
same way Home Assistant loads its own, and redraws once it has: a German card shows "Jetzt",
not "Núna". Until then, or if Home Assistant cannot serve the file, the card shows what it
showed before.

:::

## 📊 Progress Bar Display

`show_progress_bar` draws a bar on an event that is running now, filled to show how much of the
event has already passed. An event a day or longer says which of its days it is on instead, such
as "Day 3 of 5": see [Day Counter](/features/multi-day-events#day-counter). List, column and grid
view draw it; month view draws neither.

```yaml
show_progress_bar: true
```

A bar shows only while an event runs, and a [countdown](#countdown-display) only before it
starts or, [counting up](#counting-up-from-past-events), after it ends, so no event ever shows
both. [Time left](#time-left-on-a-running-event) does show while an event runs, and in list view
the bar follows it on the time row.

You can customize the appearance of the progress bars:

```yaml
show_progress_bar: true
progress_bar_color: '#03a9f4'
progress_bar_height: '10px'
progress_bar_width: '80px'
```

- `progress_bar_color` is `var(--secondary-text-color)` by default, and takes
  [`accent`](#event-text-in-calendar-colors) for each event's own calendar color.
- `progress_bar_height` ships as `0.75em`, three quarters of the time text, so the bar follows
  `time_font_size` whichever form that takes. A height you set in `em` is measured against the
  time text too, wherever the bar is drawn.
- `progress_bar_width` has no shipped default in list and column view. Left unset, the bar
  sizes itself to where it is drawn:

| Layout                                                                                          | Where the bar is drawn | Width when unset         |
| ----------------------------------------------------------------------------------------------- | ---------------------- | ------------------------ |
| List                                                                                            | On the time row        | `60px`                   |
| List, with [`lanes: true`](/features/lanes) or [`time_position: title`](#time-beside-the-title) | On a row of its own    | 80% of the event's width |
| [Column](/features/column-view#progress-bar-countdown)                                          | On a row of its own    | 80% of the column width  |
| Grid                                                                                            | Across the block       | `100%`                   |

A top-level `progress_bar_width` replaces the list and column widths alike, and a
[column exception](/features/column-view#overriding-options-in-column-view) gives the two views
different ones:

```yaml
show_progress_bar: true
progress_bar_width: '80px' # list view
column:
  progress_bar_width: '100%' # column view only
```

Grid view draws the bar at `100%` of the block, in the block's accent color, whatever the
top-level `progress_bar_width` and `progress_bar_color` say, until a `time_grid:` block sets its
own. See [Options That Start From a Different Default](/features/grid-view#options-that-start-from-a-different-default).

An event running past midnight fills its bar over the whole event. Split across days by
[`split_multiday_events`](/features/multi-day-events), as it is by default in column view, it
draws the bar on today's row only, so the bar keeps growing from one day's row to the next instead of starting again at midnight. In
list and column view that is an event shorter than a day, such as a night shift, since one a day
or longer draws its [day counter](/features/multi-day-events#day-counter) instead. Grid view
keeps the bar on each day's block.

Most options on this page are event column options — see [Event Column in the configuration reference](/reference/configuration#event-column). Two groups sit elsewhere: the empty-day options and `language` are card-wide and belong to [Core Settings](/reference/configuration#core-settings), and `location_icon` is per calendar, listed under [Per-Entity Options](/reference/configuration#per-entity-options).
