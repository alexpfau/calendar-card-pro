# Layout & Appearance

How tall the card is, how far things stand apart, and how dates, week numbers and today look. What an event shows is under
[Event Content](/features/event-content).

Nearly all of these can differ [per layout](/features/layouts#per-view-options).

## 📐 Card Dimensions & Scrolling

On a tablet, a wall or a computer a card has [one height by itself](#without-a-height), 12 rows for most, and on a phone it
is as tall as its days. `card_height` sets the height of the whole card, title and toolbar included. What doesn't fit
scrolls inside it, and at its end the scroll goes on to the page. At full size, the page behind stays where it is.

```yaml
card_height: 600px
```

| Option                    | Type   | Default                      | Description                                                                        |
| ------------------------- | ------ | ---------------------------- | ---------------------------------------------------------------------------------- |
| `card_height`             | string | [12 rows](#without-a-height) | The whole card. `auto` is as tall as its events, and for Month a height of its own |
| `card_max_height`         | string | `none`                       | The most it may grow to                                                            |
| `height`                  | string | `auto`                       | [The days alone](#the-events-area), without title and toolbar                      |
| `max_height`              | string | `none`                       | The most they may grow to                                                          |
| `additional_card_spacing` | string | `0px`                        | More room at the card's top and bottom                                             |

Any CSS length does, such as `600px`, `40rem`, `80dvh` or a `calc()`, and a number alone is pixels. A percentage or
`fit-content` doesn't, and counts as `auto`, or as `none` for a maximum.

- **On a Sections dashboard,** the rows chosen in the dashboard's **Layout** tab win over all of these. Its slider ends at
  8 rows. For a taller card, set **Card Height**.
- **In a height, the days [scroll on](#scrolling-on)** past `days_to_show`. Under a maximum alone the card stays as tall as
  those days.
- **A list that unfolds** has [heights of its own](/features/list-view#compact-expanded-heights).

In the visual editor it is **Card Height**, on **Size & Spacing**.

### Without a Height

A card you gave no height has one height in every layout, so it holds still as you switch. It is what the tallest layout
it offers needs:

| Where                             | How tall                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------- |
| On a tablet, a wall or a computer | 12 rows on a Sections dashboard, and as tall as those elsewhere, `760px`         |
| There, without Month              | 10 rows, or `632px`, as is a card without the toolbar                            |
| On a phone                        | As tall as its days                                                              |
| A card that opens in Month        | [Month's own height](/features/month-view#how-tall-the-month-is), on a phone too |
| In a panel view                   | As tall as the screen                                                            |

**A card with one kind of view** can be as tall as that needs. One that shows nothing but Day Cards is as tall as its
events, and one that shows nothing but Grid, with an `hour_height`, as tall as its hours. Where a viewer can switch, to
To-do or by [how a narrow card opens](/features/header-toolbar#starting-another-way-on-a-narrow-card) too, both keep to the height above.

**A calendar with few events** leaves part of that empty. To have the card as tall as its days on every screen, choose
**Fit content** as its **Card Height**, or turn on **Fit height to content** in the dashboard's Layout tab:

```yaml
card_height: auto
```

With `scroll: off` the card ends with its days as well.

**On a low screen,** such as a wall display of 1024 × 600 pixels, 12 rows are taller than the screen. 7 rows fit:

```yaml
grid_options:
  rows: 7
```

::: details More About Cards Without a Height

- **An opened day and a month's list stay on the screen,** so on a low one they can be a little lower than the rest, where
  the dashboard has no rows.
- **A phone** is a screen less than 600 pixels on its shorter side, held upright or on its side, or a window less than
  600 pixels wide. A narrow card on a tablet is on no phone. A folding phone counts by the screen you have open.
- **A list that unfolds** is as tall as what it shows, before and after.
- **A height or a maximum of your own** goes before all this, when it is one for the layout the card opens in.
- **Cards from before v8** stay as tall as they were. The upgrade says `card_height: auto` for them.

:::

### A Height per Layout

The same events are much lower side by side than under each other:

```yaml
card_max_height: 600px
agenda:
  day_cards:
    card_max_height: 320px
```

**On a Sections dashboard,** the card keeps the rows of the layout it opens in. While that layout has its rows by itself, a
height for another layout does nothing there.

### Height in Day Cards

Day Cards are as tall as the fullest day. The dates stay at the top while the events scroll. On a card with few rows, they
[turn into a List](/features/column-view#cards-too-low-for-day-cards).

### Height in Grid

With a height you gave it, Grid fits its hours to the room, so a taller card has taller hours. An hour is never lower than
24 pixels, or your `hour_height` if that is less. The hours it fits are the ones from `start_time` to `end_time`; the
[rest of the day](/features/grid-view#choosing-the-hours-the-card-shows) is a scroll away. In the height a card has by itself, an
hour is just as tall as your `hour_height`: more of them scroll, and fewer leave the rest of the card free. See [How Tall an Hour Is](/features/grid-view#how-tall-an-hour-is).

### The Events Area

`height` and `max_height` are for the days alone, so title and toolbar come on top. Where a layout has a `card_height`, that
wins. Month has only `card_height`. The visual editor shows these two only where a card already has them.

### Where More Waits

What scrolls fades out at the edge where there is more.

## 📜 Scrolling On

A card with a height fills it with days and scrolls on. A new card [has one by itself](#without-a-height), except on a
phone. One that fits its content is as tall as the days you choose.

```yaml
days_to_show: 7
card_height: 600px
```

To end with the days you chose, turn it off. This card shows today and no more:

```yaml
days_to_show: 1
card_height: 400px
scroll: 'off'
```

| Option   | Type   | Default | Description                                                                                                                       |
| -------- | ------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `scroll` | string | `auto`  | `auto` goes on past `days_to_show`, back and forward, without an end. `off` stops there; what doesn't fit still scrolls into view |

In the visual editor it is **After These Days**, right under **Days To Show** on **How It Opens**.

- **What counts as a height:** the one a card [has by itself](#without-a-height), a `card_height`, a `height` for
  [the events area](#the-events-area), rows chosen in the **Layout** tab of a Sections dashboard, and full size. A maximum
  doesn't, and a [Column List](/features/column-list) always has one.
- **‹, › and a swipe** go on from what is in view, so no day is skipped. **Today** comes back. A List or a Summary without
  the toolbar shows a small **Today** button once you have scrolled away.
- **On a phone** a list goes on only until the card is full, and never ends before `days_to_show`. Then your finger scrolls
  the page. ‹ and › show the days before and after, with none left out, and either undoes the other. At full size, and in a panel view the card
  fills, it goes on without an end there too.

It may differ by layout or mode, and the nearest line wins:

```yaml
scroll: 'off' # every layout
agenda:
  summary:
    scroll: auto # but Agenda's Summary
```

::: details What It Does in Each Layout

- **List, Column List and Summary** go on through the days. With `event_order: latest_first`, `skip_first_events` or a
  compact limit, the card's or a calendar's and however high, they keep pages, as these count from a page's first day. So does a Column
  List without the toolbar's [date navigation](/features/header-toolbar#paging-through-dates). A List with
  [lanes](/features/lanes) goes on as one without.
- **[Month](/features/month-view)**: Weeks go on through the weeks, and the Day List through the days. Full Month turns by month.
- **[Year](/features/year-view#all-twelve-months-at-once)**: the Planner goes on through the months; `off` shows one year at a
  time. Month Columns and Dates don't use it.
- **[Grid](/features/grid-view#choosing-the-hours-the-card-shows)** scrolls through the hours of its days, from midnight to
  midnight; `off` shows those from `start_time` to `end_time` alone. ‹ and › turn to the next days either way.
- **[Day Cards](/features/column-view#swiping-through-the-days)** go on sideways, with a height or without. They follow your
  finger from day to day; `off` turns page by page.

:::

## 🎨 Visual Styling & Colors

```yaml
background_color: 'var(--ha-card-background)'
event_background_opacity: 15
vertical_line_width: 3px
```

| Option                     | Type   | Default                    | Description                                                                         |
| -------------------------- | ------ | -------------------------- | ----------------------------------------------------------------------------------- |
| `background_color`         | string | your theme's               | The card's background                                                               |
| `event_background_opacity` | number | `0`, and `20` in Grid      | How strongly an event is tinted in its calendar's color, `0` to `100`               |
| `vertical_line_width`      | string | `2px`, and `3px` in Month  | The bar beside an event; `0px` for none                                             |
| `accent_color`             | string | your theme's primary color | The color of a calendar that has none. `home-assistant` takes each one's from there |

A color may be `#ff6c92`, `rgba(255, 0, 0, 0.5)`, `tomato` or a theme variable such as `var(--primary-color)`. Colors for
people are [on their profile](/features/people#name-color-avatar).

## 📏 Spacing & Alignment

How far things stand apart, and where the date stands beside its events.

| Option                          | Type   | Default               | Description                                                                        |
| ------------------------------- | ------ | --------------------- | ---------------------------------------------------------------------------------- |
| `day_spacing`                   | string | `10px`, `1px` in Grid | Between two days                                                                   |
| `event_gap`                     | string | `0px`, `6px` in Month | Between two events                                                                 |
| `event_spacing`                 | string | `4px`                 | Above and below the text of an event                                               |
| `date_vertical_alignment`       | string | `middle`              | In a List and a Summary: the date at the `top`, `middle` or `bottom` of its events |
| `event_icon_vertical_alignment` | string | `top`                 | Where an icon stands beside text of several lines: `top`, `middle` or `bottom`     |

At the `top`, the weekday stands level with the title of the day's first event.

### Gaps Between Events

In a List, events touch, so a day reads as one block. With `event_gap` each stands apart, with a bar of its own:

```yaml
agenda:
  list:
    event_gap: 6px
    event_background_opacity: 15
    day_separator_width: 1px # keeps the days apart
```

Grid places events by their time and has no use for it.

## 📅 Week Numbers & Visual Separators

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_4_week_numbers_v5.png" alt="Week Numbers" width="600"><br>

```yaml
show_week_numbers: iso
week_separator_width: 1px
month_separator_width: 2px
```

- **`iso`** counts as calendars in most of Europe do: week 1 has the year's first Thursday. **`simple`** counts from
  January 1.
- **`show_current_week_number: false`** leaves out the number of the first week shown, which has often begun already.
- **Lines** between days, weeks and months have a `width`, `0px` by default but `1px` between Grid's days and beside a month's name, and a `color` each: `day_separator_`,
  `week_separator_` and `month_separator_`. Where two would meet, a month's
  goes before a week's, and that before a day's; the thin line a month's name has by itself
  gives way to a week's. In a List they lie between the
  days, and in Day Cards and Grid they stand.
- **The week begins** on the day set in your Home Assistant profile. `first_day_of_week: monday` or `sunday` changes it for
  this card.

Colors and sizes are in the [reference](/reference/configuration#week-numbers-separators).

### Week Dates

Head each week with its dates, such as "Jan 4 – 10", and a thin line after them. In Agenda, one line of YAML does it, or
**Week Dates** on Agenda's **Size & Spacing** page:

```yaml
agenda:
  week_separator_label: true
```

It helps most in a calendar with few events, where a week without any is missing from the list and the dates show it.

- **The line** has the color of the theme's dividers. `week_separator_width` and `week_separator_color` change it, and a
  width of `0px` leaves the dates alone.
- **A month's name goes** while weeks have their dates, which name the month already. `month_separator_label: true` brings
  it back.
- **With `show_week_numbers`** the number stands before the dates, in the same row.
- **The year** is named in the week it begins in, "Dec 28 – Jan 3, 2027".
- **In Day Cards** the dates stand over the week's days, and the line stands between two weeks.

### Naming the Month on Its Rule

A List and its columns name each month where it begins, "Jan 2027" in gray with a thin line beside it. So does a
[Summary](/features/summary-view#where-a-month-begins). The first day shown has no name over it, as its month is the
current one. Where it isn't, as with a `start_date` in March, the name stands there too, unless the toolbar or the dates
say it.

- **`month_separator_width`** and **`month_separator_color`** change the line, each on its own. A width of `0px` leaves
  the name alone.
- **Where a week with a line begins on the same day**, the week's line stands beside the name, unless you write a width
  for the month's.
- **`show_month: false`** takes the month out of every date, as the name says it.

`agenda → month_separator_label: false` turns the name off, and with it the line, unless you write its width.
`month_separator_label_color` and `month_separator_label_font_size`
style it. Day Cards have the month in every date and no name over it.

### Week Numbers in Day Cards

In Day Cards and Grid, the number stands over the day its week begins with, and over the first day shown.

### Separators in Day Cards

Between days side by side, a thin line is easily lost. Give it more there:

```yaml
day_separator_width: 1px
agenda:
  day_cards:
    day_separator_width: 2px
```

## 📆 Date Column Customization

A date has three parts, each with a size and a color: `weekday_`, `day_` and `month_`, with `font_size` and `color`.
Weekends and today can have their own colors:

```yaml
day_font_size: 32px
weekend_day_color: '#e67c73'
today_day_color: '#03a9f4'
```

- **Colors** are the whole card's. A weekend without one of its own takes the ordinary one, and today the weekend's or the
  ordinary one. On the [date tile](#the-date-tile) today's number has a shade of the tile's.
- **`show_month: false`** leaves the month out, as a Summary does by default.
- **`agenda → weekend_background_color`** puts a round background behind a weekend's dates. There is none until you set one,
  for example `color-mix(in srgb, var(--primary-text-color) 9%, transparent)` for a quiet gray. Grid and Month shade
  the [whole day](/features/grid-view#shading-the-weekend) instead.
- **For all your cards,** set them [in your theme](/features/theming#date-colors-from-your-theme).

### A Second Calendar

Each date a second time, small, in another calendar:

```yaml
secondary_calendar: hebrew
```

It takes `hebrew`, `islamic-umalqura`, `islamic-civil`, `persian`, `chinese` or `dangi`. In a small month it stands over the
day's list. The Hebrew date is that of the daytime and doesn't change at sunset, and where a month begins with the sighting of
the moon, the Islamic ones can be a day off.

### Today & Past Days

Make today stand out in a week that began on Monday:

```yaml
start_date: start_of_week
days_to_show: 7
today_date_scale: 1.25
past_date_opacity: 55
```

| Option                                            | Type             | Default   | Description                                            |
| ------------------------------------------------- | ---------------- | --------- | ------------------------------------------------------ |
| `today_date_scale`, `past_date_scale`             | number           | `1`       | Size of the date: `1.25` is a quarter larger           |
| `today_date_font_weight`, `past_date_font_weight` | string or number | `default` | `light`, `regular`, `medium`, `bold`, or `1` to `1000` |
| `past_date_opacity`                               | number           | `100`     | How strong past dates are, `0` to `100`                |

## 🌟 Today Indicator

Today's number stands on a soft tile in your theme's color. Choose another mark, or none:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_today_indicator.png" alt="A three-day list card with today's date on a tinted tile, a progress bar on the event under way and countdowns on the events still to come" width="600"><br>

```yaml
today_indicator: pulse
today_indicator_color: '#e67c73'
today_indicator_size: 10px
```

| `today_indicator`                | What it draws                                    |
| -------------------------------- | ------------------------------------------------ |
| `tile`                           | The tile. The default, and the only one in Month |
| `dot`, `pulse`, `glow`           | A dot, one that pulses, one that glows           |
| `mdi:star`                       | An icon                                          |
| `🎯`, `/local/today.png`, a word | An emoji, a picture or text                      |
| `false`                          | Nothing                                          |

`today_indicator_color` colors the tile, the dots and icons, and with them week numbers and week lines that have no color of
their own.

### The Date Tile

It is as large as the date. A wide Month fills it, with the number in white, and darkens a light color and makes a
see-through one opaque for that. `today_day_color` colors the number.

### Placing an Indicator

In a List, `today_indicator_position` moves any mark but the tile within the date: `'15% 50%'`, the default, is beside its
outer edge, and `'85% 15%'` the far top corner. `today_indicator_size` is `6px`, so raise it for a word.

**→ In the configuration reference:** [Heights, Spacing & Colors](/reference/configuration#heights-spacing-colors),
[Week Numbers & Separators](/reference/configuration#week-numbers-separators) and [Dates](/reference/configuration#dates).
