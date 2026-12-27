# List

A List sets one day under another, each day's events beside its date. It shows everything about an event
and fits a card of any width, so it is what the card opens in, and what [Day Cards](/features/column-view)
and [Grid](/features/grid-view) turn into where they have no room.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_1_basic_native.png" alt="A list card: three days, each date in a column on the left with its events beside it" width="600"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
days_to_show: 5
```

Days without events are left out unless `show_empty_days` is on. An event over several days stands once, on
its first day, unless [`split_multiday_events`](/features/multi-day-events) is on. On a card with
[to-do lists](/features/todos#on-calendar-days), a day's to-dos stand among its events.

List is one of [Agenda's modes](/features/agenda). What only a List reads goes in `agenda:`, or in
`list:` inside it.

## 📰 List in Columns

On a card at least 594 pixels wide, `columns` runs the days side by side, as a newspaper runs its text:
down one column and on at the top of the next. It suits a wall tablet, where one column leaves most of
the card empty and the end of the week below the screen. The columns scroll sideways without an end, through
the coming days and back through the past ones.

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
agenda:
  list:
    columns: auto
```

| Option                               | Type             | Default                | Description                                                                                                           |
| ------------------------------------ | ---------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `agenda → list → columns`            | string or number | -                      | `auto` for as many as the card is wide enough for, or `2`, `3` or `4` for that many at most. `1`, or no line, for one |
| `agenda → list → scroll`             | string           | `auto`                 | `auto` scrolls on without an end. `off` shows the days of `days_to_show`, page by page                                |
| `agenda → list → narrow_card_height` | string           | inherits `card_height` | The card's height while the List has one column. `auto` lets it be as tall as its events                              |

In the visual editor, pick **List in Columns** under **Opens In**, on Agenda's How It Opens, for a card that
opens this way. It writes `auto`; how many stand side by side at most is **Columns Side by Side**, on
Agenda's Size & Spacing. A new card starts with `auto`. Viewers pick **List in Columns** or **List** in the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s menu, also on a card without the
line. A written `columns: 1` takes List in Columns away.

- **Every column is filled to its end.** A day that isn't through there goes on at the top of the next,
  under its date again, in gray. Its first two events stay with its date, and a column ends a little
  early rather than leave the day's last event on its own.
- **The day the card opens on starts a column,** and later days follow. Swipe, scroll or use the arrows to go
  on, and **Today** to come back. The heading names the month you are in.
- **The card is as tall as a month,** 760 pixels with the toolbar, or as the screen where that is lower. It
  keeps that height however much there is to show, unless you write a
  [`card_height`](/features/layout-appearance#card-dimensions-scrolling) of your own.
- **Where nothing comes for a year,** a line says how far the card looked, such as "No events found until
  December 2027". With `show_empty_days` the days go on. If a calendar couldn't be loaded there, the line names it
  instead, with **Retry**.
- **`auto` keeps columns from 250 to 400 pixels wide:** two on a tablet held upright, three or more on a
  wider card.

### A Fixed Number of Days

Columns that scroll on don't use `days_to_show`. The plain List still does, on a narrow card too. To see that many
days and no more, turn the scrolling off:

```yaml
days_to_show: 5
agenda:
  list:
    columns: auto
    scroll: 'off'
```

The card is then as low as its events allow. Where they need more columns than are in view, a line at the foot says
so, such as "Fri continues ›", and the arrows turn to the first day you haven't seen in full.

A card with any compact limit, `skip_first_events` or `latest_first` shows its days this way too, and so does one without
the toolbar's [date navigation](/features/header-toolbar#paging-through-dates).

### When the List Keeps One Column

With `columns: auto` too, a List has one column in a few cases.

- **The card is narrower than 594 pixels.** Once a resize made it narrower, the columns come back at 622.
- **It is too low,** with less than about 320 pixels for its events.
- **It draws [lanes](#a-column-per-profile),** which already set people side by side. A viewer who picks List in
  Columns has the columns without them.

A phone therefore shows a plain List. For a card that fills a wall tablet and is as tall as its events on a
phone:

```yaml
agenda:
  list:
    columns: auto
    card_height: calc(100dvh - var(--header-height, 56px))
    narrow_card_height: auto
```

::: details Keys, Long Events & the To-do Sidebar

- **With the keyboard,** ← and → scroll by a column while the columns have focus. Home goes back to where the card
  opens, and End to the last column loaded. Tab goes through the events in view, and then on to what follows the days.
- **An event taller than a column** is cut at its foot. **Show all** opens its details.
- **Dates stand at the top** of their day, whatever `date_vertical_alignment` says.
- **An event over several days** stands on the day it began, and once more where the card opens while it runs.
- **Page by page with compact limits, `skip_first_events` or `latest_first`,** › shows the rest of the page
  before it turns to the next.
- **The [to-do sidebar](/features/todos#the-sidebar)** opens by itself only where the List keeps its columns
  beside it.

:::

## 🏊 A Column per Profile

With `lanes: true`, each [profile](/features/people#one-lane-per-profile) has a column beside the dates,
under its avatar and name, so each day reads across and each person down:

```yaml
lanes: true
profiles:
  - person: person.anna
    calendars:
      - calendar.anna
  - person: person.ben
    calendars:
      - calendar.ben
```

Where they don't all fit, they scroll sideways under the dates. See
[Calendar Lanes](/features/lanes#a-column-per-lane-in-a-list).

## 📊 Compact Mode & Event Limits

A compact List shows only the first few events or days until someone expands it. Set a limit, and an
[`expand` action](/features/actions#expandable-calendar-card) to go from one to the other:

```yaml
days_to_show: 7
agenda:
  compact_events_to_show: 5
tap_action:
  action: expand
```

| Option                                  | Type    | Default | Description                                                                                                                  |
| --------------------------------------- | ------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `agenda → compact_events_to_show`       | number  | -       | Most events while compact, all calendars together. `0` shows none until the card is expanded                                 |
| `agenda → compact_days_to_show`         | number  | -       | Most days while compact: days with events, or dates in a row where `show_empty_days` is on. It counts first. `0` is no limit |
| `agenda → compact_events_complete_days` | boolean | `false` | Once a day is started, show all of it, past the limit of events                                                              |

Day Cards, Grid and Summary ignore these. A card that turns into a List on a phone reads them there.

### Entity-Level vs. Global Event Limits

One calendar can have a limit of its own, so a busy one doesn't crowd out the rest:

```yaml
profiles:
  - calendars:
      - calendar.family
  - calendars:
      - entity: calendar.work
        compact_events_to_show: 2
```

Each calendar's limit counts first, then the card's, which counts what is left of all calendars together, in
the List's order. An event over several days counts once, or on each day with
[`split_multiday_events`](/features/multi-day-events): a school break can then fill the limit. Expanded, no
limit counts. A day a limit has emptied doesn't make room for a later one, and a limit that is no number, or below 0, is none.
In quotes, `'5'` is a number too.

### Preserving Complete Days

With a limit of 5, four events today and six tomorrow, the card shows today's four and one of tomorrow's. With
`compact_events_complete_days: true` it shows all ten. A day the limit doesn't reach stays hidden, and so does what a calendar's own limit left out.

### With To-do Lists

To-dos count as events do, in the order their day shows them, and a day of to-dos alone counts as a day. The
overdue count and a day's "+N more" count nothing. `skip_first_events` leaves out events alone.

### Compact & Expanded Heights

A compact card can have a height of its own, and fill the screen once expanded:

```yaml
card_height: calc(100dvh - var(--header-height, 56px)) # expanded
agenda:
  compact_events_to_show: 4
  compact_card_height: 300px
tap_action:
  action: expand
```

| Option                             | Type   | Default                    | Description                                                        |
| ---------------------------------- | ------ | -------------------------- | ------------------------------------------------------------------ |
| `agenda → compact_card_height`     | string | inherits `card_height`     | The card's height while compact. `auto` is its events' own         |
| `agenda → compact_card_max_height` | string | inherits `card_max_height` | The tallest it is while compact; it grows with its events up to it |

A height alone is enough to fold the card: it then shows every event and scrolls. In the visual editor both are
under **Compact Mode**, on Agenda's Size & Spacing.

::: details Where the Compact Heights Change Nothing

- With rows set in a Sections dashboard's Layout tab, the card keeps their height.
- Beside a fixed `card_height`, `compact_card_max_height` alone is how tall the compact card is. Add
  `compact_card_height: auto` to let it fit its events.
- At full size.

:::

### Continuing a List on a Second Card

`skip_first_events` leaves the first events out, so a second card can go on where a first one stops:

```yaml
type: vertical-stack
cards:
  - type: custom:calendar-card-pro
    config_version: 8
    title: Now
    profiles:
      - calendars:
          - calendar.anna
    agenda:
      compact_events_to_show: 1
  - type: custom:calendar-card-pro
    config_version: 8
    title: Later
    profiles:
      - calendars:
          - calendar.anna
    agenda:
      skip_first_events: 1
```

| Option                       | Type   | Default | Description                                                        |
| ---------------------------- | ------ | ------- | ------------------------------------------------------------------ |
| `agenda → skip_first_events` | number | -       | Events left off the top, counted after every filter, also expanded |

Give both cards the same calendars, dates and filters, and skip as many events as the first one shows. An event
over several days counts as it does for the limits. A day it empties leaves the card.

::: details When the Second Card Doesn't Continue Exactly

- `compact_events_complete_days` can make the first card show more than its limit, and `compact_days_to_show`
  fewer. Skip the number it really shows.
- Expanding the second card lifts its calendars' own limits, so it may repeat an event.
- With nothing left, the second card says so on the day the list would go on from.
  [`hide_when_empty`](/features/event-content#hiding-the-card-when-empty) hides it instead.

:::

## 🔃 Event Order

`event_order: latest_first` puts the most recent day and event at the top, for a calendar used as a log, such as
visitors or a camera's detections:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.visitors
start_date: today-29
days_to_show: 30
show_past_events: true
agenda:
  event_order: latest_first
  compact_events_to_show: 5
```

| Option                 | Type   | Default          | Description                        |
| ---------------------- | ------ | ---------------- | ---------------------------------- |
| `agenda → event_order` | string | `earliest_first` | `earliest_first` or `latest_first` |

- **It changes the order, not the days.** Start in the past and turn on `show_past_events`, as above, or the log is
  empty.
- **Every limit keeps the most recent** events and days. "No upcoming events" stands on the last day.
- **Within a day,** all-day events come last.
- **List and Summary read it.** Day Cards and Grid go on forward in time.

`show_countdown: true` adds how long ago, such as "13 days ago". The [House Log](/guide/house-log) story is a
whole card built this way.

**→ [Agenda in the configuration reference](/reference/configuration#agenda)** — every option of a List.
