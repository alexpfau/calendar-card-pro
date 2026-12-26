# List View

List is the card's default layout: one day under another, each day's events beside its date, as
far ahead as `days_to_show` reaches. It suits a narrow card and a quick look at what is coming,
and it is the layout Columns and Grid fall back to on a card too narrow for them.

## 📋 The List Layout

A card with no `view` is a list, so the smallest card is one:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_1_basic_native.png" alt="A list card: three days, each date in a column on the left with its events beside it" width="600"><br>

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
```

`view: list` says the same thing, and is what the [layout switcher](/features/header-toolbar#switching-between-layouts)
writes when someone picks List. The options only List reads go in its own `list:` block:

- the compact limits and [the order of the list](#event-order), on this page;
- [`skip_first_events`](#continuing-a-list-on-a-second-card), which continues one list on a second card;
- [`date_vertical_alignment`](/features/layout-appearance#spacing-alignment),
  [`today_indicator_position`](/features/layout-appearance#today-indicator) and the
  [month's name on its rule](/features/layout-appearance#naming-the-month-on-its-rule);
- [`lanes_fallback`](#a-column-per-profile), what a list drawing lanes does once they no
  longer fit.

[`columns`](#list-in-columns) and `narrow_card_height` go in the block v8 gives List, `agenda → list`.

Every other option is shared with the other layouts; see [Choose a Layout](/features/layouts).
On a card with [to-do lists](/features/todos#on-calendar-days), a day's dated to-dos sit among its
events, every one of them.

## 📰 List in Columns

On a card at least 594 pixels wide, `columns` runs the days of a list side by side, as a newspaper
runs its text, instead of down one long column. It is still the list: the same rows in the same
order, read down one column and on at the top of the next. It suits a wall tablet or a wide
dashboard, where one column leaves most of the card empty and the end of the week below the screen.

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

| Option                               | Type             | Default                | Description                                                                                                                                 |
| ------------------------------------ | ---------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `agenda → list → columns`            | string or number | -                      | `auto` for as many columns as the card is wide enough for, or `2`, `3` or `4` for that many at most. `1`, or no line, keeps the list in one |
| `agenda → list → narrow_card_height` | string           | inherits `card_height` | The card's height while the list has one column, whatever `columns` says. `auto` lets the card be as tall as its events                     |

In the visual editor it is **Columns Side by Side**, on Agenda's Size & Spacing. Cards you add from Home
Assistant's card picker, or set up with Quick Setup, start with `auto`.

Viewers can turn the columns on and off for their own device, with the switch **List in Columns** in
[the mode menu](/features/header-toolbar#choosing-how-a-layout-is-drawn). It is there on a card
without the line too, where it draws `auto`, and never draws more columns than you allow. A written
`columns: 1`, **Always one column** in the editor, takes the switch away.

- **Every column is filled to its end**, and a day that isn't through there goes on at the top of the
  next, under its date again, in gray and with a bent line leading to it. A day never leaves its date
  with fewer than two events, or its only one.
- **A card as tall as its events is as low as they allow**, its columns about even. With a height of
  your own the first column fills first, so a quiet week may stand in one.
- **When more days wait than fit side by side, the columns scroll sideways.** The start of the next
  column shows at the card's edge, and a line at the foot, such as "Fri continues ›", says when the
  last day in view goes on there.
- **The arrows turn by what you have read.** › opens at the first day you have not seen in full,
  and ‹ goes back to where you were. The home button brings you back to today's first column, and
  a date picked in the calendar puts that day's column first.
- **`auto` keeps columns from 250 to 400 pixels wide**: two on a tablet held upright, three or more
  on a wider card.

The card is as tall as its tallest column, and at most about as tall as a
[month](/features/month-view) or the screen, whichever is less. Set
[`card_height`](/features/layout-appearance#card-dimensions-scrolling) for a height of your own.
A Sections dashboard's rows and a Panel view give the card theirs, and the columns fill it.

### When the List Keeps One Column

- **The card is narrower than 594 pixels.** One that a resize made narrower gets its columns back
  from 622.
- **The card is too low**, with less than about 320 pixels for its events.
- **The list draws [lanes](#a-column-per-profile)**, which already set people side by side.

A phone therefore shows the list you know. `narrow_card_height` is for a card that hangs on the wall
and opens on a phone too: here the tablet fills its screen, and the phone's card is as tall as its
events:

```yaml
agenda:
  list:
    columns: auto
    card_height: calc(100dvh - var(--header-height, 56px))
    narrow_card_height: auto
```

::: details Keys, Long Events & the To-do Sidebar

- **A tap on a date [opens its day](/features/actions#opening-a-day)** where `day_tap_action` says so,
  on the gray date that goes on as well. The way back brings that day's column into view.
- **With the keyboard**, ← and → scroll by a column while the columns have focus, Home and End go to
  the first and the last, and Enter goes to the first event in view. Tab goes through the events in
  reading order, and the columns follow. If they scroll away the event that has focus, the first one
  in view takes it.
- **An event taller than a column**, such as one with a very long description, is cut at the
  column's foot. **Show all** under it opens its details.
- **Dates stand at the top of their day** in columns, whatever
  [`date_vertical_alignment`](/features/layout-appearance#spacing-alignment) says.
- **With [compact limits](#compact-mode-event-limits),
  [`skip_first_events`](#continuing-a-list-on-a-second-card) or
  [`event_order: latest_first`](#event-order)**, which work on the page as a whole, › shows the rest
  of the page before it turns to the next one. You see the same events as in one column.
- **The [to-do sidebar](/features/todos)** opens by itself only where the list keeps its columns
  beside it. Its button opens it at any time.

:::

## 🏊 A Column per Profile

`lanes: true` gives each [profile](/features/people#one-lane-per-profile) a column beside the
dates, under a header with its avatar and name, so each day reads across and each person down:

```yaml
view: list
lanes: true
profiles:
  - person: person.anna
    calendars:
      - calendar.anna
  - person: person.ben
    calendars:
      - calendar.ben
```

On a card too narrow for every column at `min_lane_width`, 112px by default, the columns scroll
sideways under the dates; `list: { lanes_fallback: list }` draws the plain list there instead.
See [Calendar Lanes](/features/lanes) for sharing a column between profiles, and for turning
lanes on in some layouts only.

## 📊 Compact Mode & Event Limits

Compact mode keeps a list card short: it shows only the first few events or days, or holds the
card at a height of its own, until someone expands it to everything in `days_to_show`. Set an
event or day limit, or a [compact height](#compact-expanded-heights), and the card starts
compact; an [`expand` tap or hold action](/features/actions#expandable-calendar-card) lets
people switch between the two. Without either, nothing can fold, and the card offers no tap or
hold for `expand`.

```yaml
# Total days to fetch from API and display when expanded
days_to_show: 7

list:
  # Event limit for compact mode
  compact_events_to_show: 5

  # Day limit in compact mode
  compact_days_to_show: 2 # Fewer days to display in compact mode

  # Ensure complete days are shown
  compact_events_complete_days: true # Never cut off a day's events mid-day
```

::: warning Compact Mode Applies to List View Only
`compact_events_to_show`, its per-calendar form, `compact_days_to_show`,
`compact_events_complete_days`, `compact_card_height` and `compact_card_max_height` are read in
list view and ignored in column and grid view.

They need not be removed: a card set to `view: column` or `view: grid` renders as a list
whenever it is too narrow for even `min_days_to_show` under the default
`min_days_fallback: list`, and they all apply again the moment it does. To control how much
a side-by-side view shows while it stays side-by-side, use
[`min_days_to_show` and `min_days_fallback`](/features/column-view#showing-fewer-columns-on-narrow-cards)
for column view, or the matching
[`time_grid` day-width options](/features/grid-view#fitting-narrow-cards) for grid.
:::

::: details Accepted Limit Values

- Numeric limits follow the same rules inside `list:` as at the top level.
- Quoted values such as `compact_events_to_show: '5'` still limit the card and can be
  expanded.
- Blank, negative or nonnumeric limits mean no limit.
- `compact_events_to_show: 0` is valid and holds every event back until the card is
  expanded. A day limit below `1` means no day limit.

:::

### Entity-Level vs. Global Event Limits

`compact_events_to_show` caps the whole card, and each calendar can carry its own as well.
Neither has a default: unset, there is no cap.

```yaml
profiles:
  - calendars:
      - entity: calendar.family # No cap of its own
  - calendars:
      - entity: calendar.work
        compact_events_to_show: 2 # At most 2 work events, from the top of the list
```

- **Each calendar's cap comes first.** A calendar keeps its events from the top of the list, up
  to its own limit: its earliest by default, its most recent with
  [`latest_first`](#event-order). The cap belongs to the calendar's entry under its profile, so a
  calendar listed twice has one per entry. A calendar with no cap of its own keeps all of its events at this step.
- **The card's cap comes second.** It counts the events left from every calendar together, in
  date and time order with each day's all-day events first, so a calendar without a cap of
  its own still counts toward it.
- **A long event counts once,** as it stands once. With
  [`split_multiday_events: true`](/features/multi-day-events) it counts on each of its days, so a
  school break can fill the limit.
- **Expanded,** every cap is lifted, each calendar's own included, and the card shows
  everything in `days_to_show`.

### Controlling Days in Compact Mode

`compact_days_to_show` limits the compact card to its first few days. It has no default:
unset, the compact card covers all of `days_to_show`, and a value larger than `days_to_show`
changes nothing.

```yaml
days_to_show: 7 # Show 7 days when expanded
list:
  compact_days_to_show: 2 # Show only the next 2 days with events in compact mode
```

Which days count depends on [`show_empty_days`](/reference/configuration#core-settings):

- **Off, the list default,** it counts days that have events, so `2` shows the next two days
  with something on, however far apart they are.
- **On,** it counts dates from the first day of the card, empty ones included.

The day limit applies first, and the event limits then count only within those days.

::: details A Day a Calendar's Cap Empties
With `show_empty_days` off, a day whose only events a calendar's own cap held back drops out,
and no later day takes its place, so the compact card can show fewer days than
`compact_days_to_show` names.
:::

### Preserving Complete Days

`compact_events_complete_days`, `false` by default, stops the card's event limit from cutting
a day off part-way: once the limit reaches a day, every event of that day is shown, even past
the limit. It does nothing without `compact_events_to_show`.

```yaml
list:
  compact_events_to_show: 5
  compact_events_complete_days: true
```

With a limit of 5, a first day of four events and a second day of six:

- off, the card shows the four and the first event of the second day: five in all;
- on, it shows both days in full: ten.

A day the limit never reaches stays hidden, so if the first day alone held five events, the
second would not appear at all. Complete days stretch only the card's own limit: the card
still shows no more days than `compact_days_to_show`, and events a calendar's own cap held
back stay hidden.

### With To-do Lists

On a card with [to-do lists](/features/todos#on-calendar-days), the compact limits count a day's
to-dos as they count its events, so a folded card stays as short with to-dos as without.

```yaml
profiles:
  - todo_lists:
      - todo.chores
list:
  compact_events_to_show: 6 # six rows in all, events and to-dos together
```

- `compact_events_to_show` counts each to-do row in the order the day draws it, among its events,
  and stops where the limit does. The overdue count on today's date and a day's **+N more** count
  nothing, and a day the limit cuts off part-way draws no **+N more**: the rest is behind the card's
  expand control, as cut events are.
- `compact_events_complete_days` draws a started day whole, its to-dos included.
- `compact_days_to_show` counts a day of to-dos alone as a day. A folded card adds such a day no
  later than the last day its events reach.
- `compact_events_to_show: 0` holds to-dos back with the events until the card is expanded.
- `skip_first_events` skips events only: a day's to-dos stay on it, on both cards.

### Compact & Expanded Heights

`compact_card_height` gives a list card a height of its own while it is compact, so it can sit
at a fixed size above other cards and fill the screen once expanded. `compact_card_max_height`
caps the compact card instead, which then grows with its events up to the cap.

```yaml
card_height: calc(100dvh - var(--header-height, 56px)) # expanded: the screen under the header
list:
  compact_events_to_show: 4
  compact_card_height: 300px # compact: the cards below stay where they are
tap_action:
  action: expand
```

| Option                           | Type   | Default                    | Description                                                               |
| -------------------------------- | ------ | -------------------------- | ------------------------------------------------------------------------- |
| `list → compact_card_height`     | string | inherits `card_height`     | The whole card's height while it is compact; `auto` is its events' own    |
| `list → compact_card_max_height` | string | inherits `card_max_height` | The tallest the card is while it is compact; it clamps the compact height |

- **Unset, each follows the card's own**, [`card_height` and `card_max_height`](/features/layout-appearance#card-dimensions-scrolling),
  so a card that sets neither keeps one height in both states. An explicit `auto` or `none`
  keeps the card's own out: `compact_card_height: auto` beside a fixed `card_height` lets the
  compact card fit its events.
- **A height alone is enough to fold.** Without `compact_events_to_show` or
  `compact_days_to_show`, the compact card shows every event and scrolls them inside its height,
  and `expand` switches to the card's own height. Where both come to the same height, `expand`
  does nothing, as on a card without limits.
- **They take what `card_height` takes**: any CSS length, a viewport unit such as `dvh`, or a
  `calc()`. A bare number is read in pixels.
- **In the visual editor** they are **Compact Height** and **Compact Maximum Height**, under
  **Compact Mode** on Agenda's Size & Spacing.

::: details Where the Compact Heights Change Nothing

- **A Sections dashboard's rows**, set in its Layout tab, keep the card at the rows' height,
  compact or expanded, as they do over `card_height`. Leave the rows at `auto` for the card to
  change height.
- **A cap alone beside a fixed `card_height`** draws the compact card at the cap, however few
  its events; add `compact_card_height: auto` to let it fit them.
- **The [full-size overlay](/features/actions#opening-the-card-full-size)** fills its dialog and
  takes neither.

:::

### Continuing a List on a Second Card

`skip_first_events` leaves the first events off a list, so a second card can carry on where a
first one stops: a small card showing what is on now, and a card under it with what comes
later.

```yaml
type: vertical-stack
cards:
  - type: custom:calendar-card-pro
    title: Now
    profiles:
      - calendars:
          - calendar.anna
    list:
      compact_events_to_show: 1
  - type: custom:calendar-card-pro
    title: Later
    profiles:
      - calendars:
          - calendar.anna
    list:
      skip_first_events: 1
```

| Option                     | Type   | Default | Description                                                |
| -------------------------- | ------ | ------- | ---------------------------------------------------------- |
| `list → skip_first_events` | number | -       | Events left off the top of the list; unset leaves none off |

- **Same calendars, same count.** The second card continues exactly when it shows the same
  calendars, dates and filters as the first, including `filter_duplicates` and each
  calendar's own cap, and skips as many events as the first card's `compact_events_to_show`.
- **It counts what the card would show,** in the list's order, after every filter. A
  multi-day event counts once, or once for each of its days with `split_multiday_events: true`, as
  the event limit counts it. In [latest-first order](#event-order) it leaves off the most recent events.
- **It holds when the card is expanded,** so expanding the second card never brings the first
  card's events back. The card's own day and event limits count from the first event left.
- **A day it empties leaves the card.** With `show_empty_days` or `show_empty_today` the days
  start where the list goes on, so the second card never repeats a day the first one covered.

::: details When the Second Card Does Not Continue Exactly

- `compact_events_complete_days` can make the first card show more events than its limit, and
  a `compact_days_to_show` it reaches first can make it show fewer. Set `skip_first_events` to
  the number the first card actually shows.
- Expanding the second card lifts its calendars' own caps, so with a cap set it can show
  events the first card already shows.
- A second card with nothing left shows its notice on the day the list would go on from, held
  within the card's dates. [`hide_when_empty`](/reference/configuration#core-settings) hides
  it instead.

:::

### Benefits of These Controls

Together, these keep a dashboard card short: a few days, a cap on any calendar that would
crowd out the rest, a card-wide limit that never cuts its last day off part-way, a compact
height that keeps the cards below in place, and the full range one expand away.

## 🔃 Event Order

`event_order: latest_first` turns a list card upside down, with the most recent day and event
at the top. It is for a calendar used as a log, such as visitors arriving or a camera's
detections, where the newest entry is the one that matters.

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.visitors
start_date: today-29
days_to_show: 30
show_past_events: true
list:
  event_order: latest_first
  compact_events_to_show: 5
```

| Option               | Type   | Default          | Description                                                                 |
| -------------------- | ------ | ---------------- | --------------------------------------------------------------------------- |
| `list → event_order` | string | `earliest_first` | `earliest_first`, or `latest_first` for the most recent day and event first |

- **It changes the order, not the dates.** The card covers the days `start_date` and
  `days_to_show` name, so a log's window starts in the past: `today-29` with 30 days is the
  last 30 days up to today. [`show_past_events`](/reference/configuration#event-column) keeps
  the entries that have ended, and `past_event_opacity: 100` stops dimming them.
- **Every limit keeps from the top.** `compact_events_to_show` keeps the most recent events,
  `compact_days_to_show` the most recent days with events, and a calendar's own cap its most
  recent events. Expanded, the card shows every entry, still latest first.
- **Within a day,** the latest event comes first and all-day events come last, so a limit of
  one keeps today's latest entry rather than an all-day event.
- **List view only.** Column and grid view keep time running forward, and the option applies
  again whenever they fall back to a list on a narrow card. The visual editor offers it on List's
  **Which Events** page.
- **Today and paging stay as they are.** The today indicator still marks today, and the
  [date navigation](/features/header-toolbar#paging-through-dates) still moves back and
  forward in time.
- **How long ago,** such as "13 days ago", shows on each entry with `show_countdown: true`; see
  [Counting Up From Past Events](/features/event-content#counting-up-from-past-events). The
  [House Log](/guide/house-log) story is a complete card built this way.

::: details Empty Days in a Latest-First List
With `show_empty_days` the days run from the window's last day back. A card with nothing to
show puts its notice on the window's last day, at the top, and `show_empty_today` keeps today
wherever it falls.
:::

**→ [List-Only Options in the configuration reference](/reference/configuration#list-only-options)** — `event_order` beside the compact limits.
