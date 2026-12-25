# Split Multi-Day Events

A trip, a school break or an on-call week stands on every day it covers, so none of its days reads
as free. Later days take a short row that says which day it is: "Day 2 of 3". This is
`split_multiday_events`, on by default in list and column view. Turn it off for the whole card or
for one calendar to show each event once, on its first day in view:

```yaml
# For all calendars
split_multiday_events: true # the default

# For one calendar
profiles:
  - calendars:
      - entity: calendar.family # follows the card
  - calendars:
      - entity: calendar.work
        split_multiday_events: false # one row for the whole event
```

Grid and Month ignore it and place multi-day events themselves, and the agenda's
[summary](/features/summary-view) always has them on every day.

## ✂️ How Each Day Is Shown

For an event a [full day or longer](#which-events-count-their-days), List draws:

| Day                                             | What its row says                               | Example                               |
| ----------------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| The day it begins                               | The whole event, with its location and details  | "16:00 until Sunday, Dec 13 at 17:00" |
| The first day in view of one that began earlier | Its real end and the day, with the same details | "Until Friday, Jan 8 · day 3 of 14"   |
| Every later day                                 | A short row: the title and the day              | "Day 4 of 14"                         |
| The last day of an event with an end time       | The same, with the time it ends                 | "Until 17:00 · day 3 of 3"            |

- **Short rows** keep the calendar's avatar or label and leave out the location, the description and
  the countdown. A tap on any day opens the whole event.
- **Columns** draw every day in full, and so do Month's Day List and Day Panel. A whole day reads
  "Day 2 of 3" there in place of "All day", and the last day of an event with an end time "Until
  17:00 · day 3 of 3".
- **`show_end_time: false`** leaves the end off the day the event begins, "16:00". The rows after it
  still say how long the event goes on.
- **The day stands where the time stands**: under the title, or beside it with
  [`time_position: title`](/features/event-content#time-beside-the-title). `show_time: false` hides
  both, but with the [progress bar](#day-counter) on, the day still stands where the bar would be.
- **An event under a day that passes midnight**, such as a party from 20:00 to 1:30, has a row on
  each of its two days, both with its location: "20:00, ends tomorrow at 1:30", then "Until 1:30".

### Limits Count Every Day

Each day an event covers counts as one event toward
[`compact_events_to_show`](/features/list-view#compact-mode-event-limits), a calendar's own limit
and [`skip_first_events`](/features/list-view#continuing-a-list-on-a-second-card). During a school
break, a card that shows five events can fill with days of the break. To keep the limit for real
events, show long events once:

```yaml
list:
  compact_events_to_show: 5
  split_multiday_events: false
```

On a card written in v8's format, `list:` stands inside `agenda:`.

::: details Options That Read Each Day on Its Own

- With `show_past_events: false`, each day goes once it is over, and the first day left names the
  event's end.
- A [countdown](/features/event-content#countdown-display) stands on the event's first row in List,
  and on every row to come in Columns, each counting to its own day.
- A [progress bar](/features/event-content#progress-bar-display) measures the whole event and
  is drawn on today's row, so it keeps growing from one day to the next. An event a day or longer
  shows its day instead.
- [Time left](/features/event-content#time-left-on-a-running-event) stands on the event's first row
  in List, and on today's in Columns.
- The middle days of a timed event are whole days, so they get an
  [all-day badge](/features/event-content#which-events-get-one), and the day follows it.
- [`show_multiday_allday_time: false`](/features/event-content#hiding-the-time-row) hides the time
  row, and the day in it, on every day of an all-day event. The days of a timed event keep theirs.
- An event ending exactly at midnight has no row on the date that midnight opens.

:::

## 🔢 Day Counter

Each day of a split event names itself. With the
[progress bar](/features/event-content#progress-bar-display) on, an event you keep in one row does
too, in place of its bar: "Day 12 of 45", so a course or a vacation shows how far along it is.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_day_counter.png" alt="A list card in dark mode on a phone: a daycare closure over today and tomorrow reads Day 1 of 2 at the end of its time line, while the parcel collection under way below it fills its progress bar with five minutes left" width="386"><br>

A daycare closure over two days reads "Day 1 of 2"; the shorter event under way keeps its bar.

There the counter goes where the countdown and the bar go:

```yaml
split_multiday_events: false
show_progress_bar: true
```

| Option              | Type    | Default | Description                                                                                                           |
| ------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| `show_progress_bar` | boolean | `false` | Show a progress bar on events under way. In list and column view, an event a day or longer shows "Day 2 of 3" instead |

- **Which day a row names.** The day it is drawn on. Left unsplit, a row names the day it stands
  under, so a course that began before the card's first day reads "Day 12 of 45" there.
- **The countdown comes first.** Before an event starts, an unsplit row with a
  [countdown](/features/event-content#countdown-display) keeps it, and the counter takes over
  once the event is under way. A row with no countdown to show, because it is off, the event
  is beyond [`countdown_max_days`](/features/event-content#countdown-range), or `once_per_day`
  left a repeat out, names its day from the start. After the event ends, the counter stays where
  a [count-up](/features/event-content#counting-up-from-past-events) would go.
- **In place of the bar.** A bar barely moves over a long event, so these events draw the
  counter instead, all-day ones included, which never had a bar. Shorter events keep theirs.
  [Time left](/features/event-content#time-left-on-a-running-event) gives way to the counter in
  the same way while the bar is on.
- **No Now mark.** These events are never marked
  [Now](/features/event-content#the-now-indicator), on any row and with the bar on or off, and
  their time is not drawn green: on a 45-day course "Now" would be true every day. A night shift
  shorter than a day keeps its mark.

### Which Events Count Their Days

An all-day event over two or more dates, and a timed event at least a full day long that takes up
two or more dates: it ends at least two dates after it starts, or on the next date no earlier than
its start time. An end at 0:00 takes up none of the date it opens, so a single day from midnight to
midnight takes up one date and counts none, like a night from 22:00 to 06:00. Days are calendar
dates, so Monday 18:00 to Wednesday 10:00 runs three days.

::: details Midnight, Later Windows, Grid & Month

- A timed event ending at 0:00 does not count the date that midnight opens: Nov 1 0:00 to Dec 16
  0:00 is 45 days. Where the clocks go back at midnight, an event ending at the second 0:00 takes
  up an hour of that date and counts it.
- When the card's window starts after the event does, through `start_date` or the toolbar, an
  unsplit row names the window's first day, such as "Day 19 of 45".
- [Grid view](/features/grid-view) draws no counter, since its all-day banners already span
  their days, and its blocks keep their progress bars.
- [Month view](/features/month-view) draws no progress bar, and names an event's day only in its
  Day List and Day Panel; see
  [Options That Do Nothing in Month View](/features/month-view#options-that-do-nothing-in-month-view).
- On an unsplit row the counter takes the countdown's place, including
  [beside the title](/features/event-content#time-beside-the-title), and its look. A theme can
  tell the two apart by the counter's `day-counter` class. On a day of a split event it is part of
  the time.

:::

## 🧭 Column & Grid View

In the [column layout](/features/column-view) this option does not take your top-level value, so
setting `split_multiday_events: false` at the top level changes the list layout only. To keep
multi-day events whole in columns too, say so in the block:

```yaml
split_multiday_events: false
column:
  split_multiday_events: false
```

A card written in v8's format takes the nearest line instead: at the top level or in `agenda:`, the
option covers both, and in `agenda → list` or `agenda → day_cards` that one alone.

The per-calendar form works in the column layout too, so a single calendar can keep its events
whole while the rest of the card splits:

```yaml
profiles:
  - calendars:
      - entity: calendar.anna
        split_multiday_events: false
```

[Grid view](/features/grid-view) ignores the option and places multi-day events itself: an
all-day event, or a timed one a full day or longer, is one banner across its days (see
[Long Timed Events as Banners](/features/grid-view#long-timed-events-as-banners)), and a shorter
timed event gets a block on every day it touches. A
day's part of an event still shows when the event's first day is left off the card, by a
weekday or weekend filter or because empty days are hidden. See
[Options That Do Nothing in Grid View](/features/grid-view#options-that-do-nothing-in-grid-view).

## 📅 Month View

[Month view](/features/month-view) ignores `split_multiday_events` too. An all-day event over
several days is one [bar](/features/month-view#bars-lines) across them, starting again at the
start of each week it continues into. A timed event a full day or longer is a bar as well, while
`multiday_banners` is on, as it is by default; turn it off and the event has a line on each day
instead:

```yaml
month:
  multiday_banners: false
```

A shorter timed event, such as a night shift, has a line on each day it touches. The day's list
and the panel show a multi-day event on every day it covers, and with `show_past_events: false` a
bar keeps its earlier days there until the whole event is past. `multiday_banners` applies to Grid's
banners too, and a calendar's own value wins over the card's.

This page covers `split_multiday_events`, in [Core Settings in the configuration reference](/reference/configuration#core-settings), and the day counter on unsplit events, which `show_progress_bar` turns on, in [Event Column](/reference/configuration#event-column).
