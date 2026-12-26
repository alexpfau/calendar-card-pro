# Split Multi-Day Events

In a List, a trip or a school break stands once, on its first day in view, and says how long it goes on: "All day, until
Friday, Jan 1". Split, it stands on every day it covers, so none of them looks free.

```yaml
split_multiday_events: true # default: false, and true in Day Cards
```

One calendar can differ from the rest:

```yaml
split_multiday_events: true
profiles:
  - calendars:
      - calendar.family
      - entity: calendar.work
        split_multiday_events: false # one row for the whole event
```

The option is for Agenda: a List, a [Summary](/features/summary-view#events-over-several-days) and
[Day Cards](/features/column-view), which split unless you say otherwise. Grid and Month draw a long event as one bar
across its days.

## ✂️ How Each Day Is Shown

A split event of a full day or longer, in a List:

| Day                                        | Its row                                               |
| ------------------------------------------ | ----------------------------------------------------- |
| The day it begins                          | "16:00 until Sunday, Dec 13 at 17:00", with its place |
| The first day in view, if it began earlier | "Until Friday, Jan 8 · day 3 of 14", with its place   |
| Each later day                             | A short row: the title, and "Day 4 of 14"             |
| Its last day, where it has a time          | "Until 17:00 · day 3 of 3"                            |

In Day Cards every day has the full row. A shorter event that passes midnight, such as a party until 1:30, has a row on
both days.

### Limits Count Every Day

Each day of a split event counts, so a card limited to
[five events](/features/list-view#compact-mode-event-limits) can fill up with a school break.

::: details Countdown, Progress & Past Days

- In a List, only the first row counts down. In Day Cards each day counts to itself.
- `show_time_left` and a progress bar are for the whole event. The bar stands on today's row, where "Day 3 of 5" doesn't take
  its place, and the time left on the first row of a List and on today's of Day Cards.
- With `show_past_events: false`, each day goes once it is over.
- `show_multiday_allday_time: false` leaves "Day 4 of 14" out on all-day events.

:::

## 🔢 Day Counter

With the [progress bar](/features/event-content#progress-bar-display) on, a long event that stands once says how far along
it is, "Day 12 of 45", as a bar would hardly move:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_day_counter.png" alt="A list card in dark mode on a phone: a daycare closure over today and tomorrow reads Day 1 of 2 at the end of its time line, while the parcel collection under way below it fills its progress bar with five minutes left" width="386"><br>

```yaml
show_progress_bar: true
```

A countdown comes first, until the event has begun.

### Which Events Count Their Days

Those of a full day or longer, over two dates or more. A night from 22:00 to 06:00 doesn't, and Monday 18:00 to Wednesday
10:00 is three days. An event that ends at midnight doesn't count the day that begins there.

## 📅 Grid & Month

Neither splits a long event: it is one bar over its days.

- **An all-day event,** and a timed one of a full day or longer, is one bar.
  [`multiday_banners: false`](/features/grid-view#long-timed-events-as-banners) draws the timed ones on each day instead.
- **A shorter one,** such as a night shift, stands on each day it touches.
- **Month's lists** say "Day 2 of 3" on each day.

**→ [Days & Events in the configuration reference](/reference/configuration#days-events)**
