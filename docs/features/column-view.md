# Day Cards

Day Cards set the days side by side, a column each, so you can compare them across the week. They were
called Columns before v8.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_column_complete.png" alt="Days side by side, each with its events under its date, with countdowns, a progress bar and weather"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
view: agenda
days_to_show: 5
agenda:
  mode: day_cards
```

Every day stands there, also one without events, and an event over several days is on each of them, "Day 2 of
3". To change that, set `show_empty_days: false` or `split_multiday_events: false`. On a card with
[to-do lists](/features/todos#on-calendar-days), a day's to-dos stand among its events.

Day Cards are one of [Agenda's modes](/features/agenda). A value for them alone goes in `day_cards:`:

```yaml
agenda:
  day_cards:
    show_location: false
    event_font_size: 12px
```

## 📱 Showing Fewer Columns on Narrow Cards

A card too narrow for all its days shows fewer, and the toolbar's
[arrows](/features/header-toolbar#paging-through-dates) or a swipe turn to the rest. It shows today and what follows, and days
before today only where too few follow. If all your days are still ahead, it shows the first, and if they are all over, the
last. A phone shows one or two. Nothing else says that
days are missing, so turn the toolbar on.

| Option                                   | Type   | Default | Description                                                                                                    |
| ---------------------------------------- | ------ | ------- | -------------------------------------------------------------------------------------------------------------- |
| `agenda → day_cards → min_day_width`     | number | `140`   | Narrowest a day may be, in pixels, before the card shows fewer                                                 |
| `agenda → day_cards → min_days_to_show`  | number | `1`     | Fewest days it may show. Below that, `min_days_fallback` decides                                               |
| `agenda → day_cards → min_days_fallback` | string | `list`  | `list` draws a [List](/features/list-view), and `cramp` keeps the days at `min_day_width` and scrolls sideways |

**Without the toolbar's arrows** nobody could reach the days left out, so the card keeps them all or draws a
List. `min_days_to_show` lets it show fewer there too.

To keep a week together or see a List instead, ask for all its days:

```yaml
days_to_show: 7
agenda:
  mode: day_cards
  day_cards:
    min_days_to_show: 7
```

The List shows its own number of days, `agenda → list → days_to_show` or the one it shares.

### When Even the Fewest Columns Will Not Fit

With `min_days_fallback: cramp`, the days keep their width and scroll sideways, for a phone where a week to
swipe through beats a long List:

```yaml
agenda:
  mode: day_cards
  day_cards:
    min_days_to_show: 2
    min_days_fallback: cramp
```

### Setting It in the Visual Editor

On Agenda's Size & Spacing, under **Narrow Cards**, **When Too Narrow** offers **Show fewer days, then a
list**, **Show a list** and **Keep the days, scroll sideways**, with **Down To** for the fewest days.
**At Common Card Widths** says what each width draws.

## 👆 Swiping Through the Days

The days follow your finger sideways and rest on any day. A short swipe goes on by a day or two, and a fast one, or one
across half the card, by as many days as you see, as ‹ and › do. Two fingers on a trackpad move them as well. The names of
[lanes](#a-row-per-profile) stay where they are. This takes the toolbar's
[arrows](/features/header-toolbar#paging-through-dates), which are on by default.

To turn page by page instead, set [`scroll`](/features/layout-appearance#scrolling-on), for Day Cards alone or the whole card:

```yaml
agenda:
  mode: day_cards
  day_cards:
    scroll: 'off'
```

In the visual editor it is **After These Days** on **How It Opens**. Pages also stay with `show_empty_days: false`, with
[two rows of days](#two-rows-of-days), and with `min_days_fallback: cramp` where the days are wider than the card.

A card that [grows with its events](/features/layout-appearance#without-a-height) is as tall as the days in view. It gets
taller as your finger lifts, and lower once the days rest.

## 📚 Two Rows of Days

With `arrange: two_rows` the days that don't fit go into a second row, so a tablet shows the whole week
without turning a page:

```yaml
view: agenda
days_to_show: 7
agenda:
  mode: day_cards
  day_cards:
    arrange: two_rows
```

At 960 pixels, where one row has room for six days, that is a row of four and one of three.

| Option                         | Type   | Default | Description                                                              |
| ------------------------------ | ------ | ------- | ------------------------------------------------------------------------ |
| `agenda → day_cards → arrange` | string | `strip` | `strip` keeps one row. `two_rows` takes a second where the days need one |

In the visual editor it is **Rows of Days**, on Agenda's Size & Spacing under **Narrow Cards**.

::: details More About Two Rows

- **Only a card that grows with its events has them,** so on a tablet or a computer one with `card_height: auto`, or one
  that shows [nothing but Day Cards](/features/layout-appearance#without-a-height). With a height or a
  maximum, rows on a Sections dashboard, or at full size, there is one row.
- **The arrows turn by both rows.** `min_days_to_show` counts the days of both.
- **With [lanes](#a-row-per-profile)** each row of days has its own names.

:::

## 📏 Cards Too Low for Day Cards

A card with very few rows on a Sections dashboard has no room under its dates, so it shows a List there and
turns back once it is taller. With a toolbar, a card with room for one or two days needs five rows, and a wider
one four. The [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s menu says "Needs a taller
card: Day Cards".

::: details When Exactly

- Under the title and the toolbar, one or two days need 160 pixels, and three or more 120. Day Cards stay down to
  144 and 104.
- It holds for rows on a Sections dashboard, [full size](/features/actions#opening-the-card-full-size), and a
  panel view with a `card_height`. A card that grows, or has a `card_height` elsewhere, keeps Day Cards.

:::

## 🏊 A Row per Profile

With `lanes: true`, each [profile](/features/people#one-lane-per-profile) has a row across the days, named at its
start, or over it on a phone:

```yaml
agenda:
  mode: day_cards
  lanes: true
```

See [Calendar Lanes](/features/lanes#a-row-per-lane-in-day-cards).

## 📊 Progress Bar & Countdown

A [countdown](/features/event-content#countdown-display) follows the time, "09:30 – 11:00 · in 2 days", and moves
under it where the day is too narrow for both. A [progress bar](/features/event-content#progress-bar-display) has a
row of its own under the title, 80% of the day wide. To change that for Day Cards alone:

```yaml
show_progress_bar: true
agenda:
  day_cards:
    progress_bar_width: 100%
```

[`time_position: title`](/features/event-content#time-beside-the-title) sets the time beside the title. A day is
often too narrow for both, so it suits a List better.

## 📐 Spacing Options for Day Cards Alone

Between days, Day Cards have a gap and a line of their own.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_column_styling.png" alt="Days side by side with a wide rule in the primary color under each date, and events tinted in their calendars' colors"><br>

A thicker rule under each date, and more room below it:

```yaml
agenda:
  mode: day_cards
  day_cards:
    day_spacing: 16px
    day_header_gap: 12px
    day_header_separator_width: 2px
    day_header_separator_color: var(--primary-color)
```

| Option                                            | Type   | Default                                                          | Description                                       |
| ------------------------------------------------- | ------ | ---------------------------------------------------------------- | ------------------------------------------------- |
| `agenda → day_cards → day_header_gap`             | string | `8px`                                                            | Space between a date and its first event          |
| `agenda → day_cards → day_header_separator_width` | string | `0px`                                                            | Thickness of a rule in that space; `0px` for none |
| `agenda → day_cards → day_header_separator_color` | string | `color-mix(in srgb, var(--primary-text-color) 18%, transparent)` | Its color                                         |

[`day_spacing`](/reference/configuration#heights-spacing-colors) is the room between two days, `10px` unless you
change it, and [`event_gap`](/features/layout-appearance#gaps-between-events) sets the events of a day apart. For
card-mod, a day is `.day-column` here; see [Day Container Classes](/features/class-names#day-container-classes).

**→ [Agenda in the configuration reference](/reference/configuration#agenda)** — every option of Day Cards, and
[what they leave out](/reference/configuration#in-day-cards).
